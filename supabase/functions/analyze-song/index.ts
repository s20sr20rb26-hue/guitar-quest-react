import { analyze, type Claim } from './pipeline.ts';

const cors = {
  'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type',
};
const reply = (state:string,status=200)=>Response.json({state},{status,headers:cors});

Deno.serve(async (req:Request) => {
  if (req.method==='OPTIONS') return new Response(null,{headers:cors});
  if (req.method!=='POST') return reply('method',405);
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return reply('unauthorized',401);
  const base = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  try {
    const auth = await fetch(base+'/auth/v1/user',{headers:{Authorization:authorization,apikey:Deno.env.get('SUPABASE_ANON_KEY')!}});
    if (!auth.ok) return reply('unauthorized',401);
    const user = await auth.json();
    if (!user.id || user.is_anonymous) return reply('unauthorized',403);
    const {songId:sid, retry}=await req.json();
    if (!Number.isSafeInteger(sid) || sid<=0) return reply('invalid',400);
    const rpc=async(name:string,args:unknown)=>{
      const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',
        headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(args)});
      if (!r.ok) throw Error('Catalog request failed');
      return r.json();
    };
    // The browser cannot choose the artist, prompt, skill IDs or cache contents here.
    const claim:Claim|null=await rpc('gq_analysis_claim',{sid,requester:user.id,retry:retry===true});
    if (!claim) return reply('cached-or-busy');
    const result=await analyze(claim,{lastfm:Deno.env.get('LASTFM_API_KEY'),
      openai:Deno.env.get('OPENAI_API_KEY'),model:Deno.env.get('OPENAI_MODEL')});
    const saved=await rpc('gq_analysis_finish',{sid,lease:claim.token,result});
    return reply(saved && result.analysis ? 'ready' : 'unanalysed');
  } catch {
    return reply('unavailable',503);
  }
});
