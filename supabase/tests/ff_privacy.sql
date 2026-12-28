-- Run after the migrations in a LOCAL Supabase test DB. Everything rolls back.
-- Assertions run as the API role. No service-role reads are used for verification.
begin;
insert into auth.users(id,raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111','{"username":"A"}'),
  ('22222222-2222-4222-8222-222222222222','{"username":"B"}'),
  ('33333333-3333-4333-8333-333333333333','{"username":"C"}');
set local role authenticated;

select '1..1';
do $test$
declare
  a uuid:='11111111-1111-4111-8111-111111111111';
  b uuid:='22222222-2222-4222-8222-222222222222';
  c uuid:='33333333-3333-4333-8333-333333333333';
  ff_id uuid:=gen_random_uuid();
  private_id uuid:=gen_random_uuid();
  sid uuid:=gen_random_uuid();
  req uuid; old_token text; token text; entry jsonb;
begin
  perform set_config('request.jwt.claim.sub',a::text,true);
  if auth.uid() is distinct from a then raise exception 'Missing auth context'; end if;
  update public.profiles set handle='test_gqa' where id=a;
  old_token:=public.gq_ff_invite();
  token:=public.gq_ff_invite(true);
  if token=old_token or length(token)<>64 or token<>public.gq_ff_invite() then raise exception 'QR reset'; end if;
  insert into public.practice_posts(id,user_id,song_name,duration_min) values(private_id,a,'private',10);
  insert into public.practice_posts(id,user_id,song_name,duration_min,visibility) values(ff_id,a,'ff',10,'ff');
  insert into public.post_comments(post_id,user_id,body) values(private_id,a,'private'),(ff_id,a,'visible');
  insert into public.post_likes(post_id,user_id) values(private_id,a),(ff_id,a);
  begin
    update public.practice_posts set visibility='public' where id=ff_id;
    raise exception 'public should be rejected';
  exception when check_violation then null; end;

  entry:=jsonb_build_object('id',sid,'songNo',0,'songName','practice','artist','test','durationMin',20,
    'rating',3,'focus','test','codes','[]'::jsonb,'date',now(),'memo','log only','shared',true,
    'meters','{"remember":0,"fingers":3,"listen":5}'::jsonb);
  perform public.gq_log(entry);
  perform public.gq_log(entry || '{"durationMin":30}', '{}', true);
  if exists(select from public.practice_posts where id=sid)
     or not exists(select from public.gq_practice where id=sid and meters=entry->'meters' and duration_min=30)
    then raise exception 'log isolation'; end if;

  perform set_config('request.jwt.claim.sub',b::text,true);
  update public.profiles set handle='test_gqb' where id=b;
  if (select count(*) from public.profiles)<>1
    or public.gq_ff_lookup('handle','test_gq') is not null
    or public.gq_ff_lookup('handle','test_gq%') is not null
    or public.gq_ff_lookup('qr',old_token) is not null
    or public.gq_ff_lookup('link',token)->>'uid' is distinct from a::text
    or public.gq_ff_lookup('handle','test_gqa')->>'uid' is distinct from a::text
    then raise exception 'exact lookup'; end if;
  begin
    perform public.gq_ff_request('link',old_token,a);
    raise exception 'old invite succeeded';
  exception when raise_exception then if sqlerrm<>'Invalid invite' then raise; end if; end;
  perform public.gq_ff_request('qr',token,a);
  req:=(public.gq_ff_list()->'requests'->0->>'id')::uuid;
  if req is null or exists(select from public.practice_posts where user_id=a) then raise exception 'pending access'; end if;
  begin
    perform public.gq_ff_act('accept',a,req);
    raise exception 'sender approved own request';
  exception when raise_exception then if sqlerrm<>'Invalid request' then raise; end if; end;
  perform public.gq_ff_act('cancel',a,req);
  perform public.gq_ff_request('handle','test_gqa',a);

  perform set_config('request.jwt.claim.sub',a::text,true);
  req:=(public.gq_ff_lookup('handle','test_gqb')->>'requestId')::uuid;
  perform public.gq_ff_act('decline',b,req);
  perform public.gq_ff_request('handle','test_gqb',b);
  perform set_config('request.jwt.claim.sub',b::text,true);
  req:=(public.gq_ff_lookup('link',token)->>'requestId')::uuid;
  perform public.gq_ff_act('accept',a,req);
  if jsonb_array_length(public.gq_ff_list()->'friends')<>1
    or not exists(select from public.practice_posts where id=ff_id)
    or exists(select from public.practice_posts where id=private_id)
    or exists(select from public.gq_practice where id=sid)
    or (select count(*) from public.post_likes where post_id in (ff_id,private_id))<>1
    or (select count(*) from public.post_comments where post_id in (ff_id,private_id))<>1
    then raise exception 'FF read scope'; end if;
  begin
    insert into public.post_likes(post_id,user_id) values(private_id,b);
    raise exception 'private reaction succeeded';
  exception when insufficient_privilege then null; end;
  insert into public.post_comments(post_id,user_id,body) values(ff_id,b,'reply');

  perform set_config('request.jwt.claim.sub',c::text,true);
  if exists(select from public.practice_posts where user_id=a)
    or exists(select from public.post_comments where post_id=ff_id)
    or exists(select from public.post_likes where post_id=ff_id)
    or exists(select from public.gq_ff_signal where user_id<>c)
    then raise exception 'outsider access'; end if;
  begin
    insert into public.post_comments(post_id,user_id,body) values(ff_id,c,'private');
    raise exception 'outsider comment succeeded';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claim.sub',a::text,true);
  if public.gq_ff_lookup('handle','test_gqb')->>'status' is distinct from 'ff'
    then raise exception 'edge not symmetric'; end if;
  perform public.gq_ff_act('remove',b);
  perform set_config('request.jwt.claim.sub',b::text,true);
  if exists(select from public.practice_posts where id=ff_id)
    or exists(select from public.post_comments where post_id=ff_id) then raise exception 'access after remove'; end if;
  perform public.gq_ff_request('link',token,a);
  perform set_config('request.jwt.claim.sub',a::text,true);
  req:=(public.gq_ff_list()->'requests'->0->>'id')::uuid;
  perform public.gq_ff_act('accept',b,req);
  perform public.gq_ff_act('block',b);
  perform public.gq_remove(sid);
  if exists(select from public.gq_practice where id=sid) then raise exception 'delete log'; end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  if exists(select from public.practice_posts where id=ff_id)
    or public.gq_ff_lookup('qr',token) is not null then raise exception 'access after block'; end if;
  begin
    perform public.gq_ff_request('link',token,a);
    raise exception 'blocked request succeeded';
  exception when raise_exception then if sqlerrm<>'Invalid request' then raise; end if; end;
end $test$;
select 'ok 1 - FF, invite reset, post and interaction RLS, private practice';
rollback;
