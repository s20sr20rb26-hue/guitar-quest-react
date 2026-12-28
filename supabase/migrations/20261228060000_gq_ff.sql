-- FF membership is one undirected edge. Only the RPCs below may mutate the graph.
begin;
set local lock_timeout = '5s';
create schema gq_private;
revoke all on schema gq_private from public, anon, authenticated;

alter table public.profiles add column handle text not null unique
  default ('g_' || left(replace(gen_random_uuid()::text,'-',''),12))
  check (handle ~ '^[a-z0-9_]{3,20}$');

create table gq_private.edges (
  lo uuid references public.profiles on delete cascade,
  hi uuid references public.profiles on delete cascade,
  primary key (lo,hi), check (lo < hi)
);
create index ff_by_hi on gq_private.edges(hi);
create table gq_private.requests (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references public.profiles on delete cascade,
  recipient uuid not null references public.profiles on delete cascade,
  via text not null check (via in ('qr','link','handle')),
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  check (sender <> recipient)
);
create unique index ff_pending on gq_private.requests(least(sender,recipient),greatest(sender,recipient))
  where status='pending';
create table gq_private.blocks (
  owner uuid references public.profiles on delete cascade,
  target uuid references public.profiles on delete cascade,
  primary key(owner,target), check(owner <> target)
);
create table gq_private.invites (
  token text primary key default replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''),
  owner uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  revoked boolean not null default false
);
create unique index ff_one_active on gq_private.invites(owner) where not revoked;
alter table gq_private.edges enable row level security;
alter table gq_private.requests enable row level security;
alter table gq_private.blocks enable row level security;
alter table gq_private.invites enable row level security;
revoke all on all tables in schema gq_private from public,anon,authenticated;

-- Only notify each participant that their own data changed, never broadcast the graph.
create table public.gq_ff_signal (
  user_id uuid primary key references public.profiles on delete cascade,
  changed_at timestamptz not null default clock_timestamp()
);
alter table public.gq_ff_signal enable row level security;
revoke all on public.gq_ff_signal from public,anon,authenticated;
grant select on public.gq_ff_signal to authenticated;
create policy my_signal on public.gq_ff_signal for select to authenticated using (user_id=(select auth.uid()));
do $$ begin
  if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables) then
    alter publication supabase_realtime add table public.gq_ff_signal;
  end if;
end $$;

create function gq_private.related(other uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and other is not null and exists(
    select from gq_private.edges where lo=least(auth.uid(),other) and hi=greatest(auth.uid(),other))
$$;
create function gq_private.mini(person public.profiles) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('uid',person.id,'handle',person.handle,'displayName',person.username,'avatarUrl',person.avatar_url)
$$;
create function gq_private.signal(a uuid,b uuid) returns void
language sql set search_path='' as $$
  insert into public.gq_ff_signal(user_id) values(a),(b)
  on conflict (user_id) do update set changed_at=clock_timestamp()
$$;
create function gq_private.status_for(other uuid) returns text
language sql stable set search_path='' as $$
  select case
    when exists(select from gq_private.blocks where (owner=auth.uid() and target=other)
      or (target=auth.uid() and owner=other)) then 'blocked'
    when gq_private.related(other) then 'ff'
    else coalesce((select case when sender=auth.uid() then 'pending_out' else 'pending_in' end
      from gq_private.requests where status='pending' and least(sender,recipient)=least(auth.uid(),other)
      and greatest(sender,recipient)=greatest(auth.uid(),other)),'none') end
$$;

create function public.gq_ff_list() returns jsonb language sql security definer stable set search_path='' as $$
  select jsonb_build_object(
    'me',gq_private.mini(me),
    'friends', coalesce((select jsonb_agg(gq_private.mini(p) order by p.handle)
      from gq_private.edges e join public.profiles p on p.id=case when e.lo=me.id then e.hi else e.lo end
      where me.id in (e.lo,e.hi)), '[]'),
    'requests', coalesce((select jsonb_agg(gq_private.mini(p) || jsonb_build_object(
      'id',r.id,'via',r.via,'incoming',r.recipient=me.id) order by r.created_at desc)
      from gq_private.requests r join public.profiles p on p.id=case when r.sender=me.id then r.recipient else r.sender end
      where r.status='pending' and me.id in (r.sender,r.recipient)), '[]'))
  from public.profiles me where me.id=auth.uid()
$$;
create function public.gq_ff_invite(renew boolean default false) returns text
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); result text;
begin
  perform from public.profiles where id=me for update;
  if not found then raise exception 'Login required'; end if;
  if renew then update gq_private.invites set revoked=true where owner=me and not revoked; end if;
  select token into result from gq_private.invites where owner=me and not revoked;
  if not found then insert into gq_private.invites(owner) values(me) returning token into result; end if;
  return result;
end $$;
create function gq_private.resolve(via text, key_text text) returns uuid
language sql stable set search_path='' as $$
  select case
    when via='handle' and key_text ~ '^[a-z0-9_]{3,20}$' then
      (select id from public.profiles where handle=key_text)
    when via in ('qr','link') and key_text ~ '^[0-9a-f]{64}$' then
      (select owner from gq_private.invites where token=key_text and not revoked) end
$$;
create function public.gq_ff_lookup(via text, key_text text) returns jsonb
language sql stable security definer set search_path='' as $$
  select case when gq_private.status_for(p.id)='blocked' then null else
    gq_private.mini(p) || jsonb_build_object('status',gq_private.status_for(p.id),
      'requestId',(select id from gq_private.requests where recipient=auth.uid() and sender=p.id and status='pending'))
    end
  from public.profiles p where p.id=gq_private.resolve(via,key_text) and auth.uid() is not null
$$;
-- Lock participants in UUID order, then revalidate the preview (including reset/renamed IDs).
create function public.gq_ff_request(via text, key_text text, other uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if me is null or other is null or other=me or gq_private.resolve(via,key_text) is distinct from other
    then raise exception 'Invalid invite'; end if;
  perform from public.profiles where id in (me,other) order by id for update;
  if gq_private.resolve(via,key_text) is distinct from other or gq_private.status_for(other)<>'none'
    then raise exception 'Invalid request'; end if;
  insert into gq_private.requests(sender,recipient,via) values(me,other,via);
  perform gq_private.signal(me,other);
end $$;
create function public.gq_ff_act(action text, other uuid, request_id uuid default null) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); rel text;
begin
  if me is null or other is null or other=me then raise exception 'Invalid participants'; end if;
  perform from public.profiles where id in (me,other) order by id for update;
  rel:=gq_private.status_for(other);
  if action in ('accept','decline','cancel') then
    update gq_private.requests set status=case when action='accept' then 'accepted' else 'declined' end
      where id=request_id and status='pending' and (
        (action in ('accept','decline') and recipient=me and sender=other and rel='pending_in')
        or (action='cancel' and sender=me and recipient=other and rel='pending_out'));
    if not found then raise exception 'Invalid request'; end if;
    if action='accept' then insert into gq_private.edges values(least(me,other),greatest(me,other)); end if;
  elsif (action='remove' and rel='ff') or (action='block' and rel in ('ff','pending_in','pending_out')) then
    delete from gq_private.edges where lo=least(me,other) and hi=greatest(me,other);
    if action='block' then
      insert into gq_private.blocks values(me,other);
      update gq_private.requests set status='declined' where status='pending'
        and least(sender,recipient)=least(me,other) and greatest(sender,recipient)=greatest(me,other);
    end if;
  else raise exception 'Invalid action'; end if;
  perform gq_private.signal(me,other);
end $$;

revoke all on all functions in schema gq_private from public,anon,authenticated;
grant execute on function gq_private.related(uuid) to authenticated;
revoke all on function public.gq_ff_list(),public.gq_ff_invite(boolean),public.gq_ff_lookup(text,text),
  public.gq_ff_request(text,text,uuid),public.gq_ff_act(text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.gq_ff_list(),public.gq_ff_invite(boolean),public.gq_ff_lookup(text,text),
  public.gq_ff_request(text,text,uuid),public.gq_ff_act(text,uuid,uuid) to authenticated;

drop policy "Authenticated users can view profiles" on public.profiles;
create policy own_or_ff on public.profiles for select to authenticated
  using (id=(select auth.uid()) or gq_private.related(id));
drop policy read_gq on public.gq_showcase;
create policy own_or_ff on public.gq_showcase for select to authenticated
  using (user_id=(select auth.uid()) or gq_private.related(user_id));
drop policy if exists "Public avatar images are readable" on storage.objects;
create policy own_avatar_metadata on storage.objects for select to authenticated
  using (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- Legacy practice cards remain readable by their authors, independent of their logs.
alter table public.practice_posts add column if not exists visibility text;
alter table public.practice_posts alter column visibility set default 'private';
update public.practice_posts set visibility='private' where visibility is distinct from 'private';
alter table public.practice_posts alter column visibility set not null,
  add constraint posts_visibility check (visibility in ('private','ff')),
  add column attachment text check (length(attachment) between 1 and 200);
drop policy "Authenticated users can view practice posts" on public.practice_posts;
create policy visible_posts on public.practice_posts for select to authenticated
  using (user_id=(select auth.uid()) or (visibility='ff' and gq_private.related(user_id)));
drop policy "Authenticated users can view likes" on public.post_likes;
drop policy "Users can add their own like" on public.post_likes;
drop policy "Authenticated users can view comments" on public.post_comments;
drop policy "Users can add their own comment" on public.post_comments;
create policy visible_likes on public.post_likes for select to authenticated
  using (exists(select from public.practice_posts p where p.id=post_id));
create policy visible_comments on public.post_comments for select to authenticated
  using (exists(select from public.practice_posts p where p.id=post_id));
create policy like_visible on public.post_likes for insert to authenticated
  with check (user_id=(select auth.uid()) and exists(select from public.practice_posts p where p.id=post_id));
create policy comment_visible on public.post_comments for insert to authenticated
  with check (user_id=(select auth.uid()) and exists(select from public.practice_posts p where p.id=post_id));

-- Preserve the historical flag for recovery. No active RPC reads it or shares logs.
alter table public.gq_practice rename column shared to legacy_shared;
alter table public.gq_practice add column meters jsonb
  check (meters is null or (jsonb_typeof(meters)='object' and meters ?& array['remember','fingers','listen']
    and meters - array['remember','fingers','listen'] = '{}'::jsonb
    and (meters->'remember')::text ~ '^[0-5]$' and (meters->'fingers')::text ~ '^[0-5]$'
    and (meters->'listen')::text ~ '^[0-5]$'));

create or replace function public.gq_log(entry jsonb, stages jsonb default '{}', editing boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid(); sid uuid:=(entry->>'id')::uuid; song int:=nullif((entry->>'songNo')::int,0);
  codes_in text[]:=array(select distinct jsonb_array_elements_text(entry->'codes'));
  p public.gq_practice; r record; prior int; category_in text;
begin
  if uid is null then raise exception 'Login required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,1));
  if exists(select from unnest(codes_in) as a(code) where not exists(
    select from public.gq_song_skills l where l.song_id=song and l.code=a.code))
    then raise exception 'Unexpected practice skill'; end if;
  if editing then
    update public.gq_practice set duration_min=(entry->>'durationMin')::int, memo=entry->>'memo',
      practiced_at=(entry->>'date')::timestamptz, focus=entry->>'focus',rating=(entry->>'rating')::int,
      section=entry->>'section',part=entry->>'part',codes=codes_in,meters=coalesce(entry->'meters',meters)
      where user_id=uid and id=sid and song_id is not distinct from song returning * into p;
    if not found or stages<>'{}' then raise exception 'Invalid edit'; end if;
    return;
  end if;
  insert into public.gq_practice (user_id,id,song_id,title,artist,duration_min,practiced_at,memo,focus,rating,
    section,part,codes,live_id,external_id,artwork,meters)
  values(uid,sid,song,entry->>'songName',entry->>'artist',(entry->>'durationMin')::int,
    (entry->>'date')::timestamptz,entry->>'memo',entry->>'focus',(entry->>'rating')::int,
    entry->>'section',entry->>'part',codes_in,entry->>'livePlanId',entry->>'externalSongId',
    entry->>'artworkUrl',entry->'meters')
  on conflict (user_id,id) do nothing returning * into p;
  if not found then return; end if;
  for r in select key, value::smallint as stage from jsonb_each_text(stages) loop
    select k.category into category_in from public.gq_song_skills l join public.gq_skills k using(code)
      where l.song_id=song and l.code=r.key and k.is_active;
    if not found or (category_in='スタイル' and r.stage>1) then raise exception 'Invalid assessment'; end if;
    select c.stage into prior from public.gq_checks c where user_id=uid and song_id=song and code=r.key order by seq desc limit 1;
    if coalesce(prior,0)<>r.stage then
      insert into public.gq_checks(user_id,session_id,song_id,code,stage) values(uid,sid,song,r.key,r.stage);
    end if;
  end loop;
end $$;

create or replace function public.gq_remove(sid uuid) returns void language sql security definer set search_path='' as $$
  delete from public.gq_practice where user_id=auth.uid() and id=sid
$$;
commit;
