import {coins, mint, identify, transfers} from './ledger.js';
const cache=new Map();
async function cached(key,ttl,load){
  const old=cache.get(key);
  if(old && old.until>Date.now())return old.value;
  const value=load();
  cache.set(key,{value,until:Date.now()+ttl});
  try{return await value;}catch(e){cache.delete(key);throw e;}
}
async function read(url, options={}) {
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),11500);
  const r=await fetch(url,{...options,signal:ctrl.signal,redirect:'error'}).finally(()=>clearTimeout(timer));
  if(!r.ok) throw new Error('Provider unavailable');
  const json=await r.json();
  if(json.error) throw new Error('Unavailable');
  return json;
}
export async function fetchMarket(env={}) {
  const pro=env.COINGECKO_PRO_API_KEY, demo=env.COINGECKO_DEMO_API_KEY;
  const headers=pro?{'x-cg-pro-api-key':pro}:demo?{'x-cg-demo-api-key':demo}:{};
  async function prices(path){
    const root='https://'+(pro?'pro-api':'api')+'.coingecko.com/api/v3/';
    return read(root+path,{headers});
  }
  const history=await Promise.all(Object.entries(coins).map(async([symbol,id])=>{
    const chart=await cached(id,900000,async()=>{
      const {prices:rows}=await prices('coins/'+id+'/market_chart?vs_currency=myr&days=30');
      if(!Array.isArray(rows)||rows.length<2) throw Error('Missing price history');
      return rows.filter(([t,p])=>Number.isFinite(t)&&Number.isFinite(p)&&p>0);
    });
    return [symbol,chart];
  }));
  const spot=await cached('spot',120000,()=>prices('simple/price?ids=solana,usd-coin&vs_currencies=myr&include_last_updated_at=true')).catch(()=>null);
  return Object.fromEntries(history.map(([coin,rows])=>{
    const s=spot?.[coins[coin]];
    if(s?.last_updated_at*1000>rows.at(-1)[0]&&s.myr>0) return [coin,[...rows,[s.last_updated_at*1000,s.myr]]];
    return [coin,rows];
  }));
}

export function makeRpc(env){
  const url=env.SOLANA_RPC_URL||'https://solana-rpc.publicnode.com';
  return async (method,...params)=>(await read(url,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})})).result;
}
export async function lookup(key,rpc){
  const kind=identify(key);
  if(!kind)throw Error('Bad address');
  const tx=s=>rpc('getTransaction',s,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:1});
  if(kind==='signature'){
    const t=await tx(key);
    if(!t||t.transaction.signatures[0]!==key) return {missing:true,rows:[]};
    return {rows:transfers(t),checked:1,failed:!!t.meta?.err};
  }
  const since=Date.now()/1000-30*86400;
  let partial=false,limited=false;
  const sources=[key];
  try {
    const accounts=(await rpc('getTokenAccountsByOwner',key,{mint},{encoding:'jsonParsed',commitment:'finalized'})).value;
    sources.push(...accounts.slice(0,3).map(a=>a.pubkey));
    if(accounts.length>3)limited=true;
  }catch{partial=true;}
  let ok=0;
  const lists=await Promise.all(sources.map(async a=>{
    try {
      const page=await rpc('getSignaturesForAddress',a,{limit:16,commitment:'finalized'});
      if(page.length===16)limited=true;
      ok++;return page;
    }catch{partial=true;return [];}
  }));
  if(!ok)throw Error('Lookup unavailable');
  const all=[...new Set(lists.flat().filter(t=>!t.err&&t.blockTime>=since)
    .sort((a,b)=>b.blockTime-a.blockTime).map(x=>x.signature))];
  if(all.length>12)limited=true;
  const rows=[];
  let checked=0;
  for(let i=0;i<Math.min(12,all.length);i+=3){
    await Promise.all(all.slice(i,i+3).map(async s=>{
      try{const t=await tx(s);if(!t){partial=true;return;} rows.push(...transfers(t,key));checked++;}
      catch{partial=true;}
    }));
  }
  if(all.length&&!checked)throw Error('Transactions unavailable');
  return {rows:rows.sort((a,b)=>b.time-a.time),checked,partial,limited};
}
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function api(request,env){
  const path=new URL(request.url).pathname;
  try {
    if(path==='/api/prices'&&request.method==='GET')return json(await fetchMarket(env));
    if(path==='/api/lookup'&&request.method==='POST'){
      if(!request.headers.get('content-type')?.startsWith('application/json')||Number(request.headers.get('content-length'))>350)return json({error:'Invalid request.'},400);
      const body=await request.text();
      if(body.length>350)return json({error:'Invalid request.'},400);
      let key;
      try{key=JSON.parse(body)?.key;}catch{}
      if(!identify(key))return json({error:'Enter a public wallet address or transaction signature.'},400);
      return json(await lookup(key,makeRpc(env)));
    }
    return json({error:'Unknown request.'},404);
  } catch{return json({error:'The public data service is busy. Please retry in a minute.'},503);}
}
