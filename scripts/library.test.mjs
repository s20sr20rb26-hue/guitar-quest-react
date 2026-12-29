import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate, topThree, readinessFactor, experienceEntries } from '../src/lib/ability.ts';
import { catalog, recommendations, modes } from '../src/lib/growth.ts';
import { latestMeters } from '../src/lib/challenge.ts';
import { mapTags, rootIds, axes } from '../supabase/functions/_shared/genres.ts';
import { analyze, validate } from '../supabase/functions/analyze-song/pipeline.ts';

const meters=(remember,fingers,listen)=>({remember,fingers,listen});
const initial={sessions:[],favoriteRoutes:[],completedSongNos:[],livePlans:[],songMetersBySongId:{}};
const song=(id,level,roots,code)=>({song_id:id,title:'Track '+id,artist:'Artist',difficulty:level,genre:'J-POP',
  is_etude:id<=99,roots,aptitude:4,standard_score:5,axis_requirements:{lead:level,chords:level},code});
const songs=[song(1,1,['funk'],'a'),song(2,2,['jazz_fusion'],'b'),song(3,3,['funk'],'b'),
  song(4,6,['funk'],'c'),song(5,6,['grunge_alt'],'c'),song(100,8,['funk'],'a')];
const data={songs,skills:['a','b','c'].map(code=>({code,name:code,category:'演奏技術',group_name:'リードギター'})),
  links:songs.map(s=>({song_id:s.song_id,code:s.code,roles:['主']})),
  edges:[],ratings:[],stats:{},config:{weights:[25,25,20,15,10,5]}};
const list=catalog(data);
const entry=(part='both')=>({songId:'100',addedAt:'2020-01-01',part});
const played={...initial,experiencedSongs:[entry()],livePlans:[{songNos:[100],externalSongs:[]}]};

test('経験履歴移行・練度閾値・重みとパート補正・手動優先',()=>{
  assert.equal(experienceEntries({experiencedSongNos:[1]})[0].part,'both');
  assert.equal(readinessFactor(true),.78);
  assert.equal(readinessFactor(true,meters(0,0,0)),.5);
  assert.equal(readinessFactor(false,meters(0,0,0)),0);
  assert.equal(readinessFactor(false,meters(2,2,1)),0);
  assert.equal(readinessFactor(false,meters(2,2,2)),.4);
  assert.equal(readinessFactor(false,meters(4,4,4)),.8);
  assert.equal(topThree([8,1,1,1,1,1]),4.5);
  assert.equal(topThree([2,6]),.65*6+.35*2);
  const solo=estimate(data,played,list);
  assert.equal(solo.estimatedAxisLevels.lead,6.2);
  const backing=estimate(data,{...played,experiencedSongs:[entry('backing')]},list);
  assert.equal(backing.estimatedAxisLevels.lead,2.5);
  assert.equal(backing.estimatedAxisLevels.chords,6.2);
  assert.equal(estimate(data,{...played,skillLevels:{a:8}},list).estimatedAxisLevels.lead,8);
  const empty=estimate(data,{...initial,songMetersBySongId:{100:meters(0,0,0)}},list);
  assert.equal(empty.beginner,true);
  assert.equal(empty.estimatedAxisLevels.lead,0);
});

test('パート・練度の個人補正と過去のライブ外部曲を引き継ぐ',()=>{
  const latest=latestMeters({},[{songNo:0,songName:'Track 100',artist:'Artist',date:'2026-01-01',meters:meters(3,3,4)}],{},list);
  assert.equal(latest['100'].listen,4);
  const m=latestMeters(latest,[{songNo:100,date:'2026-01-01',meters:meters(0,0,0)}],{100:{meters:meters(5,5,5),at:'2026-03-01'}});
  assert.equal(m[100].fingers,5);
  assert.ok(estimate(data,{...played,songMetersBySongId:m},list).strength.has('a'));
  const correction=catalog(data,{100:{difficulty:4,roots:['blues'],updatedAt:'2026-01-01'}}).at(-1);
  assert.equal(correction.axisRequirements.lead,4);
  assert.deepEqual(correction.roots,['blues']);
  assert.equal(songs.at(-1).difficulty,8);
});

test('6モードの棚分離・復習例外・初心者の難易度・弱点・ライブ・ルーツ',()=>{
  const get=(state,mode)=>recommendations(data,state,list,mode);
  const beginner=get(initial,modes[0]);
  assert.deepEqual(beginner.slice(0,3).map(o=>o.song.difficulty),[1,2,3]);
  for (const mode of modes) {
    const results=get(played,mode);
    assert.ok(results.every(o=>o.score>=0 && o.score<=100));
    if (mode==='復習') assert.ok(results.some(o=>o.song.No===100));
    else assert.ok(results.every(o=>o.song.isEtude));
  }
  assert.ok(!get(initial,'復習').some(o=>o.song.No===100));
  assert.equal(get(played,'ステップアップ')[0].song.No,4);
  assert.ok(get(played,'ライブ対策').some(o=>o.song.No===4));
  const low={...played,songMetersBySongId:{100:meters(3,1,3)}};
  assert.match(get(low,'弱点克服')[0].reason,/指が動く/);
  assert.ok(get(played,'新技術開拓').length);
  assert.ok(get({...played,songMetersBySongId:{100:meters(5,5,5)}},'得意技強化').length);
  assert.ok(recommendations(data,initial,list,modes[0],undefined,false,false,'funk').every(o=>o.song.roots.includes('funk')));
  const score=(changes)=>recommendations(data,played,[{...list[3],...changes}],modes[0])[0].score;
  assert.equal(score({})-score({category:'別'}),5);
  assert.equal(score({})-score({roots:[]}),5);
  assert.equal(score({})-score({standardScore:0}),5);
  assert.equal(score({})-score({etudeSuitability:0}),12);
  const required={...data,links:[...data.links,{song_id:4,code:'a',roles:['必須']}]};
  const requirementScore=state=>recommendations(required,state,catalog(required),modes[0]).find(o=>o.song.No===4).score;
  // Change only prerequisite readiness. At 15/15 the target would be two levels too easy.
  const improved={...played,songMetersBySongId:{100:meters(3,3,3)}};
  assert.equal(estimate(data,low,list).estimatedOverallLevel,estimate(data,improved,list).estimatedOverallLevel);
  assert.ok(requirementScore(low)<requirementScore(improved));
  assert.ok(get({...played,songMetersBySongId:{100:meters(0,0,0)}},modes[0]).find(o=>o.song.No===4).score<score({}));
});

test('20種のタグ辞書・スコア・ノイズ・語境界',()=>{
  assert.equal(rootIds.length,20);
  assert.deepEqual(mapTags(['japanese','j-rock','anime','1990s','JAPAN','seen live','emotional','favorites','spotify']
    .map(name=>({name}))),[]);
  assert.deepEqual(mapTags([{name:'punk',count:1},{name:'funk-rock',count:10},{name:'NEO_SOUL',count:20},
    {name:'pop-punk',count:5},{name:'r&b',count:3}]),['rnb_soul','funk','pop_punk']);
  for(const id of rootIds)assert.deepEqual(mapTags([{name:id}]),[id]);
});

const claim={title:'Track',artist:'Artist',skills:{a:'リード'},rawTags:[],artworkUrl:'never send',album:'ignored'};
const config={openai:'mock',lastfm:'mock'};
const analysis={difficulty:5,partDifficulty:{backing:3,lead:5},axisRequirements:Object.fromEntries(axes.map(k=>[k,3])),
 category:'J-POP',tuning:'standard',skillIds:['a','bad','a'],roots:['fake','funk'],standardScore:75,etudeSuitability:60};
const fixture=(track,artist,log)=>async(url,opts)=>{
  const method=new URL(url).searchParams.get('method');
  log.push(method??'llm');
  if(method)return Response.json({toptags:{tag:(method.startsWith('track')?track:artist).map(name=>({name}))}});
  const request=JSON.parse(opts.body);
  log.push(JSON.parse(request.messages[1].content));
  return Response.json({choices:[{message:{content:JSON.stringify(analysis)}}]});
};
test('曲タグ → アーティスト → LLM、入力制限、スキーマとIDの検証',async()=>{
  for(const [track,artist,steps,roots] of [
    [['post-rock'],[],['track.getTopTags','llm'],['post_rock']],
    [['anime'],['jazz'],['track.getTopTags','artist.getTopTags','llm'],['jazz_fusion']],
    [[],['japan'],['track.getTopTags','artist.getTopTags','llm'],['funk']],
  ]) {
    const log=[];
    const result=await analyze(claim,config,fixture(track,artist,log));
    assert.deepEqual(log,[...steps,{title:'Track',artist:'Artist'}]);
    assert.deepEqual(result.roots,roots);
    assert.deepEqual(result.analysis.skillIds,['a']);
    assert.equal(result.rootsSource,roots[0]==='funk'?'llm':'lastfm');
  }
  assert.equal(validate({...analysis,difficulty:9},claim.skills,true),null);
  assert.equal(validate({...analysis,axisRequirements:{}},claim.skills,true),null);
});
test('API障害時も未分析のまま保存。取得済みのタグは再利用する',async()=>{
  const unavailable=async()=>{throw Error('offline')};
  const result=await analyze(claim,config,unavailable);
  assert.equal(result.analysis,null);
  assert.deepEqual(result.roots,[]);
  const cached=await analyze({...claim,rawTags:['soul']},config,unavailable);
  assert.deepEqual(cached.roots,['rnb_soul']);
  assert.equal(cached.analysis,null);
});

test('分析関数は認証とDBの権限確認を先に行い、キャッシュ済みなら外部に送信しない',async t=>{
  let serve, cached=true;
  const env={SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'test-key',
    SUPABASE_SERVICE_ROLE_KEY:'server-only',OPENAI_API_KEY:'provider-only'};
  globalThis.Deno={env:{get:key=>env[key]},serve:handler=>{serve=handler}};
  t.after(()=>{delete globalThis.Deno});
  await import('../supabase/functions/analyze-song/index.ts');
  const log=[];
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    const path=new URL(url).pathname;
    log.push([path,opts]);
    if (path==='/auth/v1/user') return Response.json({id:'user'});
    if (path.endsWith('gq_analysis_claim')) return Response.json(cached ? null : {...claim,token:'lease'});
    if (path.endsWith('gq_analysis_finish')) return Response.json(true);
    if (path==='/v1/chat/completions') return Response.json({choices:[{message:{content:JSON.stringify(analysis)}}]});
    return Response.error();
  });
  const call=(headers={})=>serve(new Request('https://test.invalid/analyze-song',{
    method:'POST',headers,body:JSON.stringify({songId:101,title:'forged',artist:'forged',requester:'forged'}),
  }));
  assert.equal((await call()).status,401);
  assert.equal(log.length,0);
  const auth={Authorization:'Bearer user-token'};
  assert.equal((await (await call(auth)).json()).state,'cached-or-busy');
  assert.deepEqual(log.map(x=>x[0]),['/auth/v1/user','/rest/v1/rpc/gq_analysis_claim']);
  assert.deepEqual(JSON.parse(log[1][1].body),{sid:101,requester:'user',retry:false});
  cached=false;
  assert.equal((await (await call(auth)).json()).state,'ready');
  const sent=log.find(x=>x[0]==='/v1/chat/completions')[1];
  assert.equal(sent.headers.Authorization,'Bearer provider-only');
  assert.deepEqual(JSON.parse(JSON.parse(sent.body).messages[1].content),{title:claim.title,artist:claim.artist});
  assert.equal(JSON.parse(log.at(-1)[1].body).lease,'lease');
});
