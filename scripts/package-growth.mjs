import fs from 'node:fs/promises';
import path from 'node:path';
const out=process.argv[2];
if(!out) throw new Error('Specify an output directory');
await fs.mkdir(out,{recursive:true});
const migrations=['20261226050100_gq_growth.sql','20261226050200_gq_seed.sql','20261230010000_gq_song_roots.sql','20261230020000_gq_library.sql'];
const lines=['begin;'];
for(const f of migrations) {
  const sql=await fs.readFile(path.join('supabase/migrations',f),'utf8');
  // Keep one transaction when packaging a self-contained migration with the bootstrap.
  lines.push(sql.replace(/^begin;\r?$/m,'').replace(/commit;\s*$/,''));
}
lines.push("commit;",
  'select (select count(*) from public.gq_songs) songs, (select count(*) from public.gq_skills) skills,',
  '  (select count(*) from public.gq_edges) edges, (select count(*) from public.gq_song_skills) song_skills;');
await fs.writeFile(path.join(out,'Guitar_Quest_install.sql'),lines.join('\n'));
for(const f of ['song-match.csv','skill-match.csv','growth.md']) await fs.copyFile('data/'+f,path.join(out,f));
