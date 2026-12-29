-- The shared catalog contains song metadata only. Practice and corrections stay private.
begin;
set local lock_timeout='5s';

alter table public.gq_settings drop constraint gq_settings_weights_check;
alter table public.gq_settings alter column weights set default '{25,25,20,15,10,5}';
update public.gq_settings set weights=case when weights='{30,25,20,15,10}'::int[]
  then '{25,25,20,15,10,5}'::int[] else weights || 0 end;
alter table public.gq_settings add constraint gq_settings_weights_check check (
  cardinality(weights)=6 and array_length(weights,1)=6 and array_position(weights,null) is null
  and 0<=all(weights) and weights[1]+weights[2]+weights[3]+weights[4]+weights[5]+weights[6]=100);

alter table public.gq_songs
  drop constraint gq_songs_roots_check,
  add column legacy_roots text[] not null default '{}',
  add column is_etude boolean not null default false,
  add column raw_tags text[] not null default '{}' check (cardinality(raw_tags)<=80),
  add column roots_source text not null default 'manual' check(roots_source in ('curated','lastfm','llm','manual')),
  add column analysis_source text not null default 'manual' check(analysis_source in ('curated','llm','manual')),
  add column analysis_state text not null default 'ready' check(analysis_state in ('ready','pending','partial','unanalysed')),
  add column part_difficulty jsonb,
  add column axis_requirements jsonb,
  add column suitability_pct smallint check(suitability_pct between 0 and 100),
  add column standard_pct smallint check(standard_pct between 0 and 100),
  add column tuning text,
  add column updated_at timestamptz not null default now(),
  add constraint curated_only check(not is_etude or (analysis_source='curated' and analysis_state='ready'));

-- Keep all original names, including broad category tags that do not identify a root.
create function public.gq_root_ids() returns text[] language sql immutable set search_path='' as $$
  select array['funk','rnb_soul','blues','jazz_fusion','city_pop','disco_dance','math_rock','post_rock','shoegaze','emo','grunge_alt','indie_rock','punk_hardcore','pop_punk','metal_hardrock','power_pop','garage_rock','acoustic_folk','bossa_latin','reggae_ska']
$$;
revoke all on function public.gq_root_ids() from public,anon,authenticated;
update public.gq_songs s set legacy_roots=roots, is_etude=song_id between 1 and 99,
  analysis_source=case when song_id between 1 and 99 then 'curated' else 'manual' end,
  roots_source=case when song_id between 1 and 99 then 'curated' else 'manual' end,
  roots=array(
    select id from unnest(s.roots) with ordinality as t(label,n)
    cross join lateral unnest(case label
      when 'R&B/フュージョン' then array['rnb_soul','jazz_fusion']
      when 'ブルース/R&R' then array['blues','garage_rock']
      when 'グランジ/オルタナ' then array['grunge_alt']
      when 'ハードロック' then array['metal_hardrock']
      when 'メタル' then array['metal_hardrock']
      when 'パンク' then array['punk_hardcore']
      when 'ファンク' then array['funk']
      when '民謡' then array['acoustic_folk']
      when 'ソウル' then array['rnb_soul']
      when 'ジャズ' then array['jazz_fusion']
      when 'R&B' then array['rnb_soul']
      else array[lower(label)] end) with ordinality as mapped(id,i)
    where id=any(public.gq_root_ids()) group by id order by min(n*10+i) limit 3
  );
alter table public.gq_songs add constraint gq_songs_roots_check check (
  cardinality(roots)<=3 and roots=public.gq_clean_roots(roots) and roots <@ public.gq_root_ids());

-- An admin changing a tag takes precedence over an in-flight provider.
create function public.gq_root_stamp() returns trigger language plpgsql set search_path='' as $$
begin
  new.updated_at:=clock_timestamp();
  if new.roots is distinct from old.roots and new.roots_source=old.roots_source then
    new.roots_source:='manual';
  end if;
  return new;
end $$;
revoke all on function public.gq_root_stamp() from public,anon,authenticated;
create trigger gq_stamp before update on public.gq_songs for each row execute function public.gq_root_stamp();

create table public.gq_analysis_jobs (
  song_id int primary key references public.gq_songs on delete cascade,
  token uuid, lease_until timestamptz, attempted_at timestamptz
);
create table public.gq_analysis_usage (
  actor uuid references auth.users on delete cascade, bucket timestamptz,
  registrations int not null default 0, requests int not null default 0,
  primary key(actor,bucket)
);
alter table public.gq_analysis_jobs enable row level security;
alter table public.gq_analysis_usage enable row level security;
revoke all on public.gq_analysis_jobs,public.gq_analysis_usage from public,anon,authenticated;

-- Return the existing identity even for case/width variants and concurrent registrations.
create function public.gq_register_song(song_title text,song_artist text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid(); t text:=btrim(regexp_replace(song_title,'[[:space:]　]+',' ','g'));
  a text:=btrim(regexp_replace(song_artist,'[[:space:]　]+',' ','g')); sid int; calls int;
begin
  if uid is null or coalesce(length(t),0) not between 1 and 160 or coalesce(length(a),0) not between 1 and 160
    then raise exception 'Missing or invalid song'; end if;
  perform pg_advisory_xact_lock(hashtext(lower(normalize(t,NFKC))),hashtext(lower(normalize(a,NFKC))));
  select song_id into sid from public.gq_songs where lower(normalize(title,NFKC))=lower(normalize(t,NFKC))
    and lower(normalize(artist,NFKC))=lower(normalize(a,NFKC)) order by song_id limit 1;
  if found then return jsonb_build_object('id',sid,'created',false); end if;
  insert into public.gq_analysis_usage as u(actor,bucket,registrations) values(uid,date_trunc('hour',now()),1)
    on conflict(actor,bucket) do update set registrations=u.registrations+1 returning registrations into calls;
  if calls>60 then raise exception 'Registration limit'; end if;
  insert into public.gq_songs(title,artist,difficulty,aptitude,standard_score,genre,roots,analysis_state)
    values(t,a,1,1,1,'未分類','{}','unanalysed') returning song_id into sid;
  insert into public.gq_analysis_jobs(song_id) values(sid);
  return jsonb_build_object('id',sid,'created',true);
end $$;
revoke all on function public.gq_register_song(text,text) from public,anon;
grant execute on function public.gq_register_song(text,text) to authenticated;

create function public.gq_analysis_claim(sid int, requester uuid, retry boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  job public.gq_analysis_jobs; song public.gq_songs; calls int; key_id uuid:=gen_random_uuid();
begin
  select * into job from public.gq_analysis_jobs where song_id=sid for update;
  if not found or job.lease_until>now() or (job.attempted_at is not null and
    (not retry or job.attempted_at>now()-interval '45 seconds')) then return null; end if;
  select * into strict song from public.gq_songs where song_id=sid;
  if song.is_etude or song.analysis_state='ready' then return null; end if;
  insert into public.gq_analysis_usage as u(actor,bucket,requests) values(requester,date_trunc('hour',now()),1)
    on conflict(actor,bucket) do update set requests=u.requests+1 returning requests into calls;
  if calls>30 then return null; end if;
  update public.gq_analysis_jobs set token=key_id,attempted_at=now(),lease_until=now()+interval '45 seconds' where song_id=sid;
  update public.gq_songs set analysis_state='pending' where song_id=sid;
  return jsonb_build_object('token',key_id,'title',song.title,'artist',song.artist,'rawTags',song.raw_tags,
    'skills',(select jsonb_object_agg(code,name) from public.gq_skills where is_active and code in (select code from public.gq_aliases)));
end $$;

create function public.gq_analysis_finish(sid int, lease uuid, result jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  analysis jsonb:=nullif(result->'analysis','null'::jsonb);
  new_roots text[]; current_song public.gq_songs; c text; first_skill boolean:=true;
begin
  update public.gq_analysis_jobs set token=null,lease_until=null where song_id=sid and token=lease;
  if not found then return false; end if;
  select * into strict current_song from public.gq_songs where song_id=sid for update;
  if current_song.is_etude or current_song.analysis_state<>'pending' then return false; end if;
  new_roots:=array(select value from jsonb_array_elements_text(result->'roots')
    where value=any(public.gq_root_ids()) limit 3);
  if current_song.roots_source='manual' and cardinality(current_song.roots)>0 then
    new_roots:=current_song.roots;
  end if;
  update public.gq_songs set
    roots=new_roots,
    roots_source=case when current_song.roots_source='manual' and cardinality(current_song.roots)>0
      then 'manual' else result->>'rootsSource' end,
    raw_tags=array(select value from jsonb_array_elements_text(result->'rawTags') limit 80),
    analysis_state=case when analysis is not null then 'ready' when cardinality(new_roots)>0 then 'partial' else 'unanalysed' end,
    analysis_source=case when analysis is not null then 'llm' else 'manual' end,
    genre=coalesce(analysis->>'category',genre), difficulty=coalesce((analysis->>'difficulty')::int,difficulty),
    suitability_pct=(analysis->>'etudeSuitability')::int, standard_pct=(analysis->>'standardScore')::int,
    aptitude=greatest(1,ceil((analysis->>'etudeSuitability')::numeric/20)::int),
    standard_score=greatest(1,ceil((analysis->>'standardScore')::numeric/20)::int),
    axis_requirements=analysis->'axisRequirements', part_difficulty=analysis->'partDifficulty', tuning=analysis->>'tuning'
    where song_id=sid;
  for c in select value from jsonb_array_elements_text(analysis->'skillIds') where value in
      (select code from public.gq_aliases) limit 6 loop
    insert into public.gq_song_skills(song_id,code,roles) values(sid,c,array[case when first_skill then '主' else '習得' end])
      on conflict do nothing;
    first_skill:=false;
  end loop;
  if analysis is not null then delete from public.gq_analysis_jobs where song_id=sid; end if;
  delete from public.gq_analysis_usage where bucket < now()-interval '2 days';
  return true;
end $$;
revoke all on function public.gq_analysis_claim(int,uuid,boolean),public.gq_analysis_finish(int,uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.gq_analysis_claim(int,uuid,boolean),public.gq_analysis_finish(int,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
