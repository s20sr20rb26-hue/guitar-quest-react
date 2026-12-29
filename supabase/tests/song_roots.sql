-- Run in a disposable local database with the Guitar Quest seed and roots migration.
begin;
insert into auth.users(id,raw_user_meta_data) values
  ('44444444-4444-4444-8444-444444444444','{"username":"RootsAdmin"}'),
  ('55555555-5555-4555-8555-555555555555','{"username":"RootsUser"}');
insert into public.gq_admins(user_id) values ('44444444-4444-4444-8444-444444444444');
set local role authenticated;

select '1..1';
do $test$
declare
  original jsonb; changed jsonb; edit jsonb; song jsonb; invalid jsonb;
begin
  perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
  select to_jsonb(s) into strict original from public.gq_songs s where song_id=1;
  if jsonb_typeof(original->'roots') <> 'array' or jsonb_array_length(original->'roots') < 1
    then raise exception 'Missing roots after migration'; end if;
  if not exists (select from public.gq_songs where 'R&B/フュージョン'=any(legacy_roots) and roots @> array['rnb_soul','jazz_fusion'])
    then raise exception 'Split compound genre'; end if;
  edit := jsonb_build_object('song_id',1,'previous',original->'roots',
    'roots',jsonb_build_array(' funk ','rnb_soul','ｒｎｂ＿ｓｏｕｌ','funk',''), 'genre','unchanged');
  begin
    perform public.gq_manage('roots',edit);
    raise exception 'Non-admin could edit';
  exception when raise_exception then
    if sqlerrm <> 'Admin only' then raise; end if;
  end;
  begin
    update public.gq_songs set roots=array['Invalid'] where song_id=1;
    if found then raise exception 'Unexpected direct write'; end if;
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
  for invalid in select value from jsonb_array_elements('[[],[" "],[null],[42],{},null]'::jsonb) loop
    begin
      perform public.gq_manage('roots',jsonb_set(edit,'{roots}',invalid));
      raise exception 'Invalid roots accepted';
    exception when raise_exception then
      if sqlerrm not in ('Invalid root','Roots required') then raise; end if;
    end;
  end loop;
  perform public.gq_manage('roots',edit);
  select value into strict changed from jsonb_array_elements(public.gq_snapshot()->'songs')
    where value->>'song_id'='1';
  if changed is distinct from (jsonb_set(original,'{roots}','["funk","rnb_soul"]') || jsonb_build_object('roots_source','manual','updated_at',changed->'updated_at'))
    then raise exception 'Unexpected snapshot or changed unrelated metadata'; end if;
  begin
    perform public.gq_manage('roots',edit);
    raise exception 'Lost concurrent edit';
  exception when raise_exception then
    if sqlerrm <> 'Stale roots' then raise; end if;
  end;
  song := '{"title":"Roots test","artist":"Test","genre":"J-POP","difficulty":3,"aptitude":3,
    "standard_score":3,"roots":["funk","rnb_soul"],"tags":{"主":["SK101"]}}';
  perform public.gq_manage('song',song);
  perform public.gq_manage('song',song || '{"title":"Legacy test","roots":"blues"}'::jsonb);
  if not exists (select from public.gq_songs where title='Roots test' and roots=array['funk','rnb_soul'])
     or not exists (select from public.gq_songs where title='Legacy test' and roots=array['blues'])
    then raise exception 'Song registration failed'; end if;
end $test$;
select 'ok 1 - song roots, metadata, input validation, concurrent edits and access';
rollback;
