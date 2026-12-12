export const coins = {SOL:'solana',USDC:'usd-coin'};
export const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function identify(text) {
  if (typeof text!=='string'||text.length<32||text.length>88) return null;
  let n=0n;
  for(const c of text) {
    const d=alphabet.indexOf(c);
    if(d<0) return null;
    n=n*58n+BigInt(d);
  }
  const size=(n?Math.ceil(n.toString(2).length/8):0)+text.match(/^1*/)[0].length;
  return size===32?'wallet':size===64?'signature':null;
}

// Count only explicit, successful, top-level system and canonical SPL USDC transfers.
// A net balance delta can include fees, swaps, account rent or many transfers.
export function transfers(tx,wallet='') {
  const sig=tx?.transaction?.signatures?.[0], msg=tx?.transaction?.message, meta=tx?.meta;
  if (!sig||!msg||!meta||meta.err!==null||!tx.blockTime) return [];
  const tokens=new Map();
  for(const b of [...(meta.preTokenBalances||[]),...(meta.postTokenBalances||[])]) {
    const key=msg.accountKeys[b.accountIndex];
    if (key) tokens.set(key.pubkey||key,b);
  }
  const rows=[];
  for(const [idx,ix] of msg.instructions.entries()){
    const p=ix.parsed, f=p?.info;
    if(!f) continue;
    let coin, raw, from=f.source, to=f.destination;
    if (ix.programId==='11111111111111111111111111111111' && p.type==='transfer') {
      coin='SOL';raw=f.lamports;
    } else if (ix.programId==='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' && ['transferChecked','transfer'].includes(p.type)){
      const dest=tokens.get(to),src=tokens.get(from);
      if(!dest?.owner||dest.mint!==mint||src?.mint!==mint||dest.uiTokenAmount?.decimals!==6||!src.owner) continue;
      if(p.type==='transferChecked' && (f.mint!==mint||f.tokenAmount?.decimals!==6)) continue;
      coin='USDC';raw=f.tokenAmount?.amount??f.amount;from=src.owner;to=dest.owner;
    } else continue;
    if(!to||!from||to===from||(wallet&&wallet!==to)||!Number.isSafeInteger(Number(raw))||!(raw>0)) continue;
    rows.push({sig,idx,coin,from,to,units:Number(raw),time:tx.blockTime*1000,slot:tx.slot});
  }
  return rows;
}
export const amount=r=>r.units/(r.coin==='SOL'?1e9:1e6);
export function priceAt(points,time){
  let l=0,h=points.length;
  while(l<h){const m=Math.floor((l+h)/2);if(points[m][0]<=time) l=m+1; else h=m;}
  const point=points[l-1];
  return point&&time-point[0]<=2*3600000?point:null;
}
export function valueOf(row,market,archive) {
  const series=market[row.coin], past=priceAt(series,row.time)??priceAt(archive?.[row.coin]||[],row.time), recent=series.at(-1);
  const price=p=>p?Math.round(amount(row)*p[1]*100):null;
  const then=price(past), now=price(recent);
  return {...row,then,now,past,recent,delta:then==null?null:now-then};
}
export function summarize(items) {
  const matched=items.filter(i=>i.then!=null);
  const then=matched.reduce((n,i)=>n+i.then,0), now=matched.reduce((n,i)=>n+i.now,0);
  return {then,now,delta:now-then,n:matched.length};
}
export const dateMY=ms=>new Date(ms+28800000).toISOString().slice(0,10);
export const localMY=ms=>new Date(ms+28800000).toISOString().slice(0,16).replace('T',' ');
export function csv(items) {
  const out=[['Time (MYT)','Asset','Received','Rate at receipt (MYR)','Quote time (MYT)','Receipt (MYR)','Latest rate (MYR)','Latest time (MYT)','Revalued (MYR)','Difference (MYR)','From','To','Signature','Instruction index','Price source']];
  for(const r of items) out.push([localMY(r.time),r.coin,amount(r).toFixed(r.coin==='SOL'?9:6),r.past?.[1]??'',r.past?localMY(r.past[0]):'',r.then==null?'':(r.then/100).toFixed(2),r.recent[1],localMY(r.recent[0]),(r.now/100).toFixed(2),r.delta==null?'':(r.delta/100).toFixed(2),r.from,r.to,r.sig,r.idx,'https://www.coingecko.com/en/api/']);
  return out.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
}

// Convert a user-entered invoice amount directly to integer sen.
export function invoiceGap(received,text){
  if(received==null||!/^\d{1,8}(?:\.\d{1,2})?$/.test(text)) return null;
  const [rm,sen='']=text.split('.');
  const expected=Number(rm)*100+Number(sen.padEnd(2,'0'));
  return expected>0?received-expected:null;
}
