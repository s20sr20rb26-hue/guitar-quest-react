-- Keep the single category and song ID intact. Roots are an ordered set of source genres.
begin;
set local lock_timeout = '5s';

create function public.gq_clean_roots(names text[]) returns text[]
language sql immutable strict set search_path='' as $$
  select array(
    select label from (
      select distinct on (lower(normalize(label, NFKC))) label, pos
      from (
        select trim(regexp_replace(name, '[[:space:]　]+', ' ', 'g')) as label, pos
        from unnest(names) with ordinality as item(name, pos)
      ) cleaned
      where label <> ''
      order by lower(normalize(label, NFKC)), pos
    ) unique_names order by pos
  )
$$;
revoke all on function public.gq_clean_roots(text[]) from public, anon, authenticated;

-- The bootstrap CSV reserves "|" between genres. "/" and "&" are literal parts of names.
alter table public.gq_songs drop constraint gq_songs_roots_check;
alter table public.gq_songs alter column roots type text[]
  using public.gq_clean_roots(string_to_array(roots, '|'));
alter table public.gq_songs add constraint gq_songs_roots_check
  check (cardinality(roots) > 0 and roots = public.gq_clean_roots(roots));

create or replace function public.gq_manage(action text, payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare song int; link record; code_in text; input_roots text[];
begin
  if not exists(select from public.gq_admins where user_id=auth.uid()) then raise exception 'Admin only'; end if;
  if action in ('roots', 'song') then
    case jsonb_typeof(payload->'roots')
    when 'string' then
      -- Older clients still send a single genre as text.
      input_roots := string_to_array(payload->>'roots','|');
    when 'array' then
      if exists (select from jsonb_array_elements(payload->'roots') as elements(item) where jsonb_typeof(item) <> 'string')
        then raise exception 'Invalid root'; end if;
      input_roots := array(select jsonb_array_elements_text(payload->'roots'));
    else raise exception 'Roots required';
    end case;
    input_roots := public.gq_clean_roots(input_roots);
    if cardinality(input_roots) = 0 then raise exception 'Roots required'; end if;
  end if;
  case action
  when 'settings' then
    update public.gq_settings set main_xp=(payload->>'main_xp')::int,learn_xp=(payload->>'learn_xp')::int,
      required_xp=(payload->>'required_xp')::int,stable_count=(payload->>'stable_count')::int,
      weights=array(select jsonb_array_elements_text(payload->'weights')::int),
      rates=array(select jsonb_array_elements_text(payload->'rates')::int) where id=1;
  when 'edge' then
    update public.gq_edges set relation=payload->>'relation',weight=(payload->>'weight')::int,
      is_active=(payload->>'is_active')::boolean where src=payload->>'src' and dst=payload->>'dst';
  when 'override' then
    update public.gq_song_skills set required_level=(payload->>'required_level')::int,
      xp_override=(payload->>'xp_override')::int
      where song_id=(payload->>'song_id')::int and code=payload->>'code'
        and xp_override is not distinct from (payload->>'previous')::int;
    if not found then raise exception 'Stale override'; end if;
  when 'roots' then
    -- Only this column is editable here. A concurrent edit must not be overwritten.
    update public.gq_songs set roots=input_roots
      where song_id=(payload->>'song_id')::int and to_jsonb(roots)=payload->'previous';
    if not found then raise exception 'Stale roots'; end if;
  when 'song' then
    insert into public.gq_songs(title,artist,difficulty,aptitude,standard_score,genre,roots)
      values(trim(payload->>'title'),trim(payload->>'artist'),(payload->>'difficulty')::int,
        (payload->>'aptitude')::int,(payload->>'standard_score')::int,payload->>'genre',input_roots)
      returning song_id into song;
    for link in select * from jsonb_each(payload->'tags') loop
      for code_in in select jsonb_array_elements_text(link.value) loop
        insert into public.gq_song_skills(song_id,code,roles) values(song,code_in,array[link.key])
          on conflict (song_id,code) do update set roles=array(select distinct unnest(gq_song_skills.roles||excluded.roles));
      end loop;
    end loop;
    if not exists(select from public.gq_song_skills where song_id=song and '主'=any(roles))
      then raise exception 'Main skill required'; end if;
  else raise exception 'Unknown action';
  end case;
end $$;

revoke all on function public.gq_manage(text,jsonb) from public, anon;
grant execute on function public.gq_manage(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
