// Isolated PostgreSQL. Supply @electric-sql/pglite in a disposable test directory.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { catalog, recommendations, profileItems, toSession } from '../src/lib/growth.ts';
const { PGlite } = createRequire(path.resolve(process.argv[2] ?? '.', 'package.json'))('@electric-sql/pglite');
const db = new PGlite();
const userA = '11111111-1111-4111-8111-111111111111';
const userB = '22222222-2222-4222-8222-222222222222';
const admin = '33333333-3333-4333-8333-333333333333';
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const exec = (sql) => db.exec(sql);
const login = (id) => exec("reset role; set role authenticated; set request.jwt.claim.sub='" + id + "';");
const snap = async () => (await q('select public.gq_snapshot() data'))[0].data;
const manage = (action, payload) => q('select public.gq_manage($1,$2)', [action, JSON.stringify(payload)]);
const log = (entry, stages = {}, edit = false) =>
  q('select public.gq_log($1,$2,$3)', [JSON.stringify(entry), JSON.stringify(stages), edit]);
const rm = (id) => q('select public.gq_remove($1)', [id]);
const folder = 'supabase/migrations/';
async function setup() {
  await exec(`create schema auth; create role authenticated; create role anon; create role service_role;
    create schema storage;
    create table storage.objects(bucket_id text, name text);
    create function storage.foldername(text) returns text[] language sql as $$ select string_to_array($1,'/') $$;
    create table auth.users(id uuid primary key,raw_user_meta_data jsonb,email text);
    create function auth.uid() returns uuid language sql as $$ select current_setting('request.jwt.claim.sub',true)::uuid $$;
    grant usage on schema auth to authenticated,anon;`);
  const social = await fs.readFile(folder + '20260828031000_create_social_timeline.sql', 'utf8');
  await exec(
    social
      .replace('create extension if not exists pgcrypto;', '')
      .replace('alter publication supabase_realtime add table public.practice_posts;', ''),
  );
  const timeline=await fs.readFile(folder+'20260828052000_create_timeline_interactions.sql','utf8');
  await exec(timeline.replace(/alter publication supabase_realtime add table public\.post_\w+;/g,'null;'));
  await exec(`insert into auth.users(id,email) values ('${userA}','a@test'),('${userB}','b@test'),('${admin}','admin@test');
     insert into public.practice_posts(user_id,song_name,duration_min,practiced_at) values('${userA}','existing',20,now());`);
  if (process.env.GQ_INSTALL_SQL) {
    await exec(await fs.readFile(process.env.GQ_INSTALL_SQL,'utf8'));
  } else for (const f of (await fs.readdir(folder)).filter((s) => s.includes('_gq_')).sort()) {
    const sql = await fs.readFile(folder + f, 'utf8');
    await exec(sql);
    if (f.includes('seed')) await exec(sql);
  }
  await exec("insert into public.gq_admins values ('" + admin + "')");
}
const base = {
  songNo: 1,
  songName: 'Deeper Deeper',
  artist: 'ONE OK ROCK',
  date: new Date().toISOString(),
  durationMin: 31,
  memo: 'private',
  focus: 'リフ',
  rating: 3,
  codes: ['SK101', 'SK201', 'SK101'],
};
async function test() {
  await login(userA);
  const data = await snap();
  const songs = catalog(data);
  const state = { completedSongNos: [], favoriteRoutes: [], sessions: [], livePlans: [] };
  const recommend = (g, mode, extra = {}) =>
    recommendations(g, { ...state, sessions: g.history.map(toSession), ...extra }, catalog(g), mode);
  const initial = recommend(data, 'ステップアップ');
  assert(initial.length && initial.every((x) => x.song.Lv <= 3 && x.song.isEtude && x.score <= 100));
  const completedSongNos = [initial[0].song.No];
  assert(!recommend(data, 'ステップアップ', { completedSongNos }).find((x) => x.song.No === completedSongNos[0]));
  assert.equal(recommend(data, '復習', { completedSongNos })[0].song.No, completedSongNos[0]);
  assert.equal(recommend(data, 'ライブ対策', { livePlans: [{ songNos: [1], externalSongs: [] }] })[0].song.No, 1);
  assert.equal(songs[98].曲名, '1999');
  assert.deepEqual(
    [
      data.songs.length,
      data.skills.length,
      data.edges.length,
      data.links.length,
      data.ratings.length,
      data.history.length,
    ],
    [99, 79, 81, 327, 0, 0],
  );
  assert.equal(data.admin, false);
  const a = { ...base, id: crypto.randomUUID() };
  const b = { ...a, id: crypto.randomUUID(), shared: true };
  await log(a, { SK101: 2, SK002: 4 });
  await log(a, { SK101: 4 });
  let d = await snap();
  assert.equal(d.stats.SK101.total_xp, 40);
  assert.equal(d.stats.SK101.practice_minutes, 15.5);
  assert.equal(d.stats.SK002.skill_level, 0);
  assert.equal(d.stats.SK002.total_xp, 30);
  assert.equal(d.ratings.length, 2);
  assert.equal((await q('select * from practice_posts')).length, 1);
  await log(b, { SK101: 3 });
  assert.equal((await snap()).stats.SK101.total_xp, 70);
  await log({ ...b, durationMin: 12, codes: ['SK101'] }, {}, true);
  assert.equal((await snap()).stats.SK101.practice_minutes, 27.5);
  await assert.rejects(log({ ...base, id: crypto.randomUUID(), songNo: 11, codes: [] }, { GQ010: 4 }));
  await assert.rejects(log({ ...base, id: crypto.randomUUID(), codes: ['SK001'] }));
  await assert.rejects(q('update public.gq_checks set stage=4'));
  await assert.rejects(manage('settings', data.config));
  await assert.rejects(q('insert into public.gq_admins values ($1)', [userA]));
  await q('insert into public.gq_showcase(user_id,items) values ($1,$2)', [
    userA,
    JSON.stringify({ 習得楽曲数: '2曲' }),
  ]);
  await login(userB);
  assert.equal((await snap()).ratings.length, 0);
  assert.equal((await snap()).history.length, 0);
  assert.deepEqual((await snap()).showcase, {});
  if (process.env.GQ_INSTALL_SQL) {
    assert.deepEqual((await q('select items from public.gq_showcase'))[0].items, { 習得楽曲数: '2曲' });
  } else assert.equal((await q('select items from public.gq_showcase')).length,0);
  assert.equal((await q('delete from public.gq_showcase returning user_id')).length, 0);
  await assert.rejects(
    q('insert into public.gq_showcase values ($1,$2)', [userB, JSON.stringify({ secret: 'hidden' })]),
  );
  await assert.rejects(log({ ...b, durationMin: 4 }, {}, true));
  assert.equal((await q('select * from public.practice_posts')).length, process.env.GQ_INSTALL_SQL ? 2 : 0);
  await rm(b.id);
  await login(userA);
  await q("update public.gq_showcase set items='{}' where user_id=auth.uid()");
  assert.deepEqual((await snap()).showcase, {});
  assert.equal((await snap()).history.length, 2);
  await rm(b.id);
  assert.equal((await snap()).stats.SK101.total_xp, 40);
  assert.equal((await q('select * from public.practice_posts'))[0].song_name, 'existing');
  await log({ ...a, id: crypto.randomUUID() }, { SK101: 4 });
  await log({ ...a, id: crypto.randomUUID(), songNo: 3, codes: [] }, { SK101: 4 });
  await log({ ...a, id: crypto.randomUUID() }, { SK101: 4 });
  d = await snap();
  assert.equal(d.stats.SK101.skill_level, 2);
  assert.equal(d.stats.SK101.confirmed_level, 1);
  const advanced = recommend(d, 'ステップアップ');
  assert.notDeepEqual(
    advanced.map((v) => v.song.No),
    initial.map((v) => v.song.No),
  );
  assert(recommend(d, '得意技強化').some((x) => x.reason.includes('パワーコード')));
  assert(recommend(d, '弱点克服').some((x) => x.reason.includes('8ビート')));
  assert(recommend(d, '新技術開拓').length);
  assert(profileItems(d, state, songs).得意な技術.includes('パワーコード'));
  assert.equal(d.stats.SK101.total_xp, 200);
  await login(admin);
  await manage('override', { song_id: 1, code: 'SK101', xp_override: 50, required_level: 5 });
  await manage('settings', { ...data.config, main_xp: 110 });
  await manage('song', {
    title: 'Test',
    artist: 'Artist',
    genre: 'J-POP',
    roots: ['funk','rnb_soul'],
    difficulty: 2,
    aptitude: 3,
    standard_score: 4,
    tags: { 主: ['SK101'], 習得: ['SK101'], 必須: ['SK002'] },
  });
  await manage('edge', { ...data.edges[0], relation: 'related', weight: 2 });
  await login(userA);
  d = await snap();
  assert.equal(d.stats.SK101.total_xp, 160);
  assert.equal(d.stats.SK101.skill_level, 5);
  assert.equal(d.links.filter((l) => l.song_id === 100).length, 2);
  await log({ ...a, id: crypto.randomUUID(), songNo: 100, codes: [] }, { SK101: 3 });
  assert.equal((await snap()).stats.SK101.total_xp, 237);
  await log({ ...a, id: crypto.randomUUID(), songNo: 100, codes: [] }, { SK101: 0 });
  assert.equal((await snap()).stats.SK101.total_xp, 160);
  await log({ ...a, id: crypto.randomUUID(), songNo: 11, codes: [] }, { GQ010: 1 });
  const style = (await snap()).stats.GQ010;
  assert.equal(style.skill_level, 0);
  assert.equal(style.total_xp, 7);
  await exec('reset role; set role anon;');
  await assert.rejects(snap());
  await assert.rejects(q('select * from gq_user_song_skills'));
  console.log('Postgres: seed, RLS, idempotence, XP, levels, times, deletion, editing, TL, admin passed');
}
try {
  await setup();
  if (process.argv.includes('--browser')) {
    await login(admin);
    const { browserTest } = await import(pathToFileURL(path.resolve(process.argv[2], 'browser.mjs')));
    await browserTest({ snap, log, rm, manage, q, admin });
  } else if (process.argv.includes('--fixture')) {
    await login(admin);
    console.log(JSON.stringify(await snap()));
  } else {
    await test();
    await exec('reset role;');
    await exec(await fs.readFile('supabase/tests/song_roots.sql','utf8'));
    await exec(await fs.readFile('supabase/tests/library.sql','utf8'));
  }
} catch (e) {
  console.error(e.message, e.detail, e.where, e.position, e.stack?.slice(-430));
  process.exitCode = 1;
} finally {
  await db.close();
}
