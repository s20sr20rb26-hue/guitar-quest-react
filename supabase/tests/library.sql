-- Disposable test database only. Identity sequences can advance across rollbacks.
begin;
insert into auth.users(id,raw_user_meta_data) values
 ('66666666-6666-4666-8666-666666666666','{"username":"ReaderA"}'),
 ('77777777-7777-4777-8777-777777777777','{"username":"ReaderB"}');
select '1..1';
set local role authenticated;
do $test$
declare
  a uuid:='66666666-6666-4666-8666-666666666666';
  b uuid:='77777777-7777-4777-8777-777777777777';
  res jsonb; sid int;
begin
  perform set_config('request.jwt.claim.sub',a::text,true);
  if (select count(*) from public.gq_songs where is_etude and analysis_source='curated' and song_id between 1 and 99)<>99
    then raise exception 'Etude set changed'; end if;
  if has_function_privilege('anon','public.gq_register_song(text,text)','execute')
    or has_function_privilege(current_user,'public.gq_analysis_claim(integer,uuid,boolean)','execute')
    or has_function_privilege(current_user,'public.gq_analysis_finish(integer,uuid,jsonb)','execute')
    or has_table_privilege(current_user,'public.gq_songs','update')
    or has_table_privilege(current_user,'public.gq_analysis_jobs','select')
    then raise exception 'Invalid catalog permissions'; end if;
  res:=public.gq_register_song('  Demo    track  ','Artist');
  sid:=(res->>'id')::int;
  if not (res->>'created')::boolean or not exists(select from public.gq_songs
    where song_id=sid and not is_etude and analysis_state='unanalysed' and cardinality(roots)=0)
    then raise exception 'Registration failed'; end if;
  perform set_config('test.song_id',sid::text,true);
  perform set_config('request.jwt.claim.sub',b::text,true);
  res:=public.gq_register_song('Ｄｅｍｏ track','artist');
  if res is distinct from jsonb_build_object('id',sid,'created',false)
    then raise exception 'Duplicate identity'; end if;
end $test$;
reset role;
set local role service_role;
do $test$
declare
  sid int:=current_setting('test.song_id')::int;
  uid uuid:='66666666-6666-4666-8666-666666666666';
  claim jsonb; lease uuid;
  result jsonb:='{"roots":["funk","bad_root","rnb_soul"],"rootsSource":"lastfm","rawTags":["funk","anime","soul"],
    "analysis":{"difficulty":5,"partDifficulty":{"lead":6,"backing":3},"axisRequirements":{"lead":6,"rhythm":3,"chords":3,"expression":4,"picking":5,"fretting":5},
    "skillIds":["SK101","NO_SUCH_SKILL"],"category":"J-POP","etudeSuitability":77,"standardScore":91,"tuning":"standard"}}';
begin
  if public.gq_analysis_claim(1,uid,true) is not null then raise exception 'Curated song claimed'; end if;
  claim:=public.gq_analysis_claim(sid,uid,false);
  lease:=(claim->>'token')::uuid;
  if lease is null or not (claim->'skills' ? 'SK101') or public.gq_analysis_claim(sid,uid,true) is not null
    then raise exception 'Lease not exclusive'; end if;
  if public.gq_analysis_finish(sid,gen_random_uuid(),result) then raise exception 'Invalid lease'; end if;
  if not public.gq_analysis_finish(sid,lease,result) then raise exception 'Completion failed'; end if;
  if public.gq_analysis_claim(sid,uid,true) is not null then raise exception 'Complete cache re-analyzed'; end if;
end $test$;
reset role;
set local role authenticated;
do $test$
declare sid int:=current_setting('test.song_id')::int;
begin
  if not exists(select from public.gq_songs where song_id=sid and not is_etude and analysis_source='llm'
    and analysis_state='ready' and roots=array['funk','rnb_soul'] and standard_pct=91 and suitability_pct=77)
    or (select count(*) from public.gq_song_skills where song_id=sid)<>1
    then raise exception 'Invalid cache'; end if;
end $test$;
select 'ok 1 - curated shelf, registration, permissions, cross-user cache, lease and validation';
rollback;
