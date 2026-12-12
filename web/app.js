import {icon as I} from './icons.js';
import {invoiceGap,amount,valueOf,summarize,identify,csv,localMY,dateMY} from './ledger.js';
const $=s=>document.querySelector(s), main=$('#main'), modal=$('#modal');
const {sample,market:archive}=await (await fetch('snapshot.json')).json();
let market=archive,refreshing=false,live=false,filter='All',page=0,source='',rows=sample,
    current=[],message='',calcCoin='USDC',calcAmount='100',day='',sort='newest',timer;
const token=(c,n=38)=>'<img class="token" src="/'+c.toLowerCase()+'.svg" alt="" width="'+n+'" height="'+n+'">';
const money=(n,sign=false)=>n==null?'Unavailable':(n<0?'−':sign&&n>0?'+':'')+'RM '+(Math.abs(n)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const stamp=(t,opts={})=>new Date(t).toLocaleString('en-GB',{timeZone:'Asia/Kuala_Lumpur',...opts});
const date=t=>stamp(t,{day:'numeric',month:'short',year:'numeric'}), hour=t=>stamp(t,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const fmtTime=t=>date(t)+' · '+hour(t)+' MYT';
const short=v=>v.slice(0,5)+'…'+v.slice(-5);
const qty=r=>amount(r).toLocaleString('en-US',{maximumFractionDigits:9});
const rate=q=>q?'RM '+q[1].toFixed(4):'Unavailable';
const label=(n)=>n>0?'up':n<0?'down':'flat';
const gecko='<a class="source" href="https://www.coingecko.com/en/api/" target="_blank" rel="noreferrer">Price data by CoinGecko</a>';
const btn=(action,content,cls='')=>'<button class="'+cls+'" data-do="'+action+'">'+content+'</button>';
const inputHint='Public wallet address or transaction signature';
const getPage=()=>location.hash==='#calculator'?'calculator':'payments';
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pill=(n)=>'<span class="change '+label(n)+'">'+(n?I(n>0?'TrendingUp':'TrendingDown',15):'')+money(n,true)+'</span>';
const quoteTime=()=>Math.min(...Object.values(market).map(v=>v.at(-1)[0]));
const age=()=>Date.now()-quoteTime();
const caption=()=>'<div class="sync">'+I('Clock3',15)+(live&&age()<3600000?'Latest quotes':'Saved quotes')+' · '+fmtTime(quoteTime())+' '+btn('refresh',I('RefreshCw',15)+'<span class="sr">Refresh quotes</span>','plain iconbtn'+(refreshing?' busy':''))+'</div>';
const updateIcons=()=>document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=I(el.dataset.icon));
const valuation=r=>valueOf(r,market,sample.some(s=>s.sig===r.sig&&s.idx===r.idx)?archive:null);
const selected=()=>rows.map(valuation).filter(r=>filter==='All'||r.coin===filter)
  .sort((a,b)=>sort==='largest'?(b.then??-1)-(a.then??-1):sort==='oldest'?a.time-b.time:b.time-a.time);
const group=()=>'<div class="seg">'+['All','SOL','USDC'].map(c=>'<button data-do="filter" data-value="'+c+'" aria-pressed="'+(c===filter)+'">'+(c==='All'?'All assets':c)+'</button>').join('')+'</div>';
const sectionTitle=()=>'<div class="top"><div><div class="titlerow"><h1>Payments</h1>'+(source?btn('reset',short(source)+' '+I('X',15),'badge'):'<button class="badge" data-do="examples">Example transfers '+I('Info',14)+'</button>')+'</div><p class="muted">'+(source?(identify(source)==='wallet'?'Recent incoming transfers · Last 30 days':'Direct transfers in this transaction'):'See what a Solana payment was worth in ringgit.')+'</p></div>'+btn('lookup',I('Search',18)+'Look up payment','primary')+'</div>';
function hero(items){
  const t=summarize(items);
  return '<section class="hero"><div class="eyebrow">Value when received '+btn('method',I('Info',16),'plain info')+'</div>'+
  '<div class="total">'+(t.n?money(t.then):'—')+'</div><div class="compare"><div><small>Latest value</small><strong>'+(t.n?money(t.now):'—')+'</strong></div><div><small>Difference</small><strong class="'+label(t.delta)+'">'+(t.n?money(t.delta,true):'—')+'</strong></div><div><small>Transfers</small><strong>'+t.n+(t.n!==items.length?' of '+items.length:'')+'</strong></div></div></section>';
}
function render(){
  const tab=getPage();
  document.querySelectorAll('nav a').forEach(a=>a.dataset.page===tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  if(tab==='calculator'){calculator();return;}
  current=selected();
  const pages=Math.max(1,Math.ceil(current.length/5));
  page=Math.min(page,pages-1);
  const cells=current.slice(page*5,page*5+5).map((r,i)=>'<button class="tr" data-do="receipt" data-value="'+(page*5+i)+'" aria-label="Open receipt for '+qty(r)+' '+r.coin+' on '+date(r.time)+'">'+
      '<span class="coin">'+token(r.coin)+'<span><b>'+qty(r)+' '+r.coin+'</b><small>From '+short(r.from)+'</small></span></span>'+
      '<span class="when"><b>'+date(r.time)+'</b><small>'+hour(r.time)+' MYT</small></span>'+
      '<span class="amt"><b>'+money(r.then)+'</b><small class="mobile">'+date(r.time)+'</small></span>'+
      '<span class="today">'+money(r.now)+'</span><span class="diff">'+pill(r.delta)+'</span>'+I('ChevronRight',17)+'</button>').join('');
  main.innerHTML=sectionTitle()+hero(current)+'<div class="strip">'+gecko+caption()+'</div>'+
    (message?'<div class="warn">'+I('Info')+escape(message)+'</div>':'')+
    (current.some(i=>i.past===null)?'<div class="warn">'+I('Clock3')+'Transfers without a nearby quote are excluded from totals.</div>':'')+
    '<section class="panel"><div class="tools"><h2>Transfer history</h2>'+group()+'<div class="actions"><label class="select">'+I('SlidersHorizontal',16)+'<select aria-label="Sort transfers" id="sort">'+[['newest','Newest first'],['oldest','Oldest first'],['largest','Highest value']].map(([id,text])=>'<option value="'+id+'" '+(sort===id?'selected':'')+'>'+text+'</option>').join('')+'</select>'+I('ChevronDown',14)+'</label>'+
    (current.length?btn('export',I('Download',17)+'<span>Export CSV</span>','outline'):'')+'</div></div>'+
    (cells?'<div class="thead"><span>Transfer</span><span class="when">Date received</span><span class="amt">At receipt</span><span class="today">Latest value</span><span class="diff">Change</span></div>'+cells:
      '<div class="empty">'+I('Inbox',32)+'<h3>No matching transfers</h3><p>Try a different asset or look up an individual transaction.</p></div>')+
    (pages>1?'<div class="pager"><span>Showing '+(page*5+1)+'–'+Math.min(current.length,(page+1)*5)+' of '+current.length+'</span><span><button class="outline" aria-label="Previous page" data-do="prev" '+(page===0?'disabled':'')+'>'+I('ChevronLeft',16)+'</button> '+(page+1)+' / '+pages+' <button class="outline" aria-label="Next page" data-do="next" '+(page+1===pages?'disabled':'')+'>'+I('ChevronRight',16)+'</button></span></div>':'')+'</section>'+
    '<p class="fine">'+(source?'Read-only lookup. '+btn('reset','Return to examples','textbtn'):'Examples combine unrelated public transfers. They do not represent your wallet.')+' '+btn('method','About these values','textbtn')+'</p>';
  $('.info').setAttribute('aria-label','How values are calculated');
  $('[data-do=export]')?.setAttribute('aria-label','Export CSV');
  $('#sort').onchange=e=>{sort=e.target.value;page=0;render();};
}
function notify(s){
  clearTimeout(timer);$('#notice').textContent=s;$('#notice').className='show';timer=setTimeout(()=>$('#notice').className='',3400);
}
function openDialog(title,body,type=''){
  modal.className=type;
  modal.innerHTML='<div class="mtop"><h2 id="dialog-title">'+title+'</h2><button class="plain close" data-do="close" aria-label="Close">'+I('X',22)+'</button></div>'+body;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function receipt(r,offline=false){
  const link='https://explorer.solana.com/tx/'+r.sig;
  openDialog('Payment receipt','<div class="receipt-head">'+token(r.coin,48)+'<h3>'+qty(r)+' '+r.coin+'</h3><p>'+fmtTime(r.time)+'</p><span class="confirmed">'+I('CircleCheck',15)+(offline?'Saved example · finalized on Solana':'Finalized on Solana')+'</span></div>'+
  '<div class="ticket"><small>Value when received</small><div>'+money(r.then)+'</div><small>'+(r.past?rate(r.past)+' per '+r.coin+' · '+fmtTime(r.past[0]):'No matching quote available')+'</small></div>'+
  '<div class="line">Latest value <b>'+money(r.now)+'</b></div><div class="line">Change '+pill(r.delta)+'</div>'+
  '<p class="fine">'+rate(r.recent)+' per '+r.coin+' · '+fmtTime(r.recent[0])+'</p>'+
  (r.then==null?'':'<details class="invoice"><summary>Compare with an invoice</summary><div class="line"><label for="invoice">Invoice amount (RM)</label><input type="text" id="invoice" inputmode="decimal" autocomplete="off" placeholder="0.00" maxlength="11"></div><output for="invoice" id="gap" aria-live="polite"></output></details>')+
  [['Sender',r.from],['Recipient',r.to],['Signature',r.sig]].map(([k,v])=>'<div class="line">'+k+'<button class="plain copy" title="'+v+'" data-do="copy" data-value="'+v+'">'+short(v)+' '+I('Copy',15)+'</button><code>'+v+'</code></div>').join('')+
  '<p class="fine">'+gecko+' · Indicative MYR values. The latest value assumes the original amount is unchanged.</p>'+
  '<div class="pair"><a class="outline" href="'+link+'" rel="noreferrer" target="_blank">Solana Explorer '+I('ExternalLink',16)+'</a>'+btn('print',I('Printer',18)+'Print / Save PDF','primary')+'</div>','receipt');
  const input=$('#invoice');
  if(input)input.oninput=()=>{
    const gap=invoiceGap(r.then,input.value.trim());
    $('#gap').textContent=!input.value?'':gap===null?'Enter a positive amount with up to two decimal places.':
      'Invoice '+money(r.then-gap)+' · '+(gap===0?'Matches at receipt':money(Math.abs(gap))+(gap>0?' above':' below')+' at receipt');
  };
}
function lookup(){
  openDialog('Look up payment','<p>Paste a Solana transaction signature for one receipt, or a wallet address to find incoming payments.</p><form id="form"><label for="key">'+inputHint+'</label><textarea id="key" required maxlength="94" rows="3" spellcheck="false" autocomplete="off" placeholder="Paste address or signature" autofocus></textarea>'+
    '<div id="error" role="alert"></div><button class="primary full" type="submit">'+I('Search')+'Find transfers</button></form>'+
    '<div class="exampleline">Try a real transaction '+btn('example',short(sample[0].sig),'textbtn')+'</div>'+
    '<div class="helpnote">'+I('ShieldCheck',20)+'<span>Read-only. Public addresses go to Solana RPC, directly from your browser if the server is busy. Never enter a private key or seed phrase.</span></div>'+
    '<p class="fine">Wallet search checks up to 12 recent transactions over 30 days, including up to three USDC accounts. Use a signature for older transfers.</p>','lookup');
  $('#form').onsubmit=async e=>{
    e.preventDefault();const key=$('#key').value.trim(),err=$('#error'),submit=$('#form [type=submit]');
    const kind=identify(key);
    if(!kind){err.textContent='Enter a valid Solana public address or signature.';return;}
    submit.disabled=true;submit.textContent='Checking Solana…';err.textContent='';
    try{
      let data;
      try{
        const res=await fetch('/api/lookup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key}),signal:AbortSignal.timeout(32000)});
        if(!res.ok)throw Error();
        data=await res.json();
      }catch{
        try{
          const {lookup,makeRpc}=await import('./providers.js');
          data=await lookup(key,makeRpc({}));
        }catch{
        const saved=sample.filter(r=>r.sig===key);
        if(!saved.length)throw Error();
        data={rows:saved,offline:true};
        }
      }
      if(!modal.open||!err.isConnected)return;
      if(!data.rows.length&&!data.checked&&!data.partial&&kind==='signature'){err.textContent='No finalized transaction found. Check the signature and try again.';return;}
      rows=data.rows;source=key;filter='All';sort='newest';page=0;
      message=data.offline?'Showing a saved example. Live lookup is unavailable.':
        data.failed?'This transaction failed. No payment settled.':kind==='wallet'?
        'Checked '+data.checked+' recent transactions. '+(data.partial?'Some requests failed. Results may be incomplete.':data.limited?'Scan limit reached. Use a signature for other transfers.':'Only direct SOL and USDC receipts are included.'):
        'Showing direct SOL and USDC transfers in this transaction.';
      modal.close();if(getPage()!=='payments')history.replaceState(null,'','#payments');render();
      if(rows.length===1&&kind==='signature'){
        receipt(valuation(rows[0]),data.offline);
      }
    }catch{err.textContent='Solana is busy. Try a transaction signature or retry in a minute.';}
    finally{submit.disabled=false;submit.innerHTML=I('Search')+'Find transfers';}
  };
}
function calculator(){
  const data=market[calcCoin], first=dateMY(data[0][0]),last=dateMY(data.at(-1)[0]);
  if(!day||day<first||day>last)day=dateMY(data[Math.floor(data.length*.48)][0]);
  main.innerHTML='<div class="top"><div><h1>Rate calculator</h1><p>Compare a past payment with the latest price in ringgit.</p></div>'+caption()+'</div>'+
   '<section class="calc panel"><div class="controls"><h2>Payment details</h2><label>Asset</label><div class="choice">'+['USDC','SOL'].map(c=>'<button data-do="coin" data-value="'+c+'" aria-pressed="'+(calcCoin===c)+'">'+token(c,26)+c+'</button>').join('')+'</div>'+
   '<label for="amount">Amount in '+calcCoin+'</label><input type="number" step="any" min="0" max="99999999" id="amount" value="'+escape(calcAmount)+'" inputmode="decimal"><label for="date">Date received (MYT)</label>'+
   '<input type="date" id="date" min="'+first+'" max="'+last+'" value="'+day+'"><p class="fine">Uses the last available CoinGecko quote on that date. Look up a transaction for a closer estimate.</p>'+btn('lookup',I('Search')+'Look up payment','outline')+'</div><div id="chart"></div></section>'+
   '<p class="fine">'+gecko+' · '+btn('method','About these values','textbtn')+'</p>';
  $('#amount').oninput=e=>{calcAmount=e.target.value;draw();};
  $('#date').onchange=e=>{day=e.target.value;draw();};draw();
}
function draw(){
  const data=market[calcCoin],chart=$('#chart');
  const idx=data.findLastIndex(p=>dateMY(p[0])===day), p=data[idx],last=data.at(-1);
  if(!p||!calcAmount||!(Number(calcAmount)>0&&Number(calcAmount)<=99999999)){chart.innerHTML='<p>Choose an available date and enter a positive amount up to 99,999,999.</p>';return;}
  const then=Math.round(p[1]*Number(calcAmount)*100),now=Math.round(last[1]*Number(calcAmount)*100);
  const prices=data.map(v=>v[1]),min=Math.min(...prices),range=Math.max(...prices)-min||1;
  const x=v=>8+(v[0]-data[0][0])/(last[0]-data[0][0])*584,y=v=>169-(v[1]-min)*150/range;
  const line='M'+data.map(v=>x(v).toFixed(1)+' '+y(v).toFixed(1)).join(' L');
  chart.innerHTML='<div class="muted">Value on '+date(p[0])+'</div><h2>'+money(then)+'</h2><div class="quote">Latest '+money(now)+' '+pill(now-then)+'</div>'+
    '<div class="chartlabel">'+calcCoin+' / MYR <strong>'+rate(p)+'</strong></div><svg id="curve" viewBox="0 0 600 196" role="img" aria-label="MYR price for one '+calcCoin+' over 30 days">'+
    '<defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#00a17e" stop-opacity=".19"/><stop offset="1" stop-color="#00a17e" stop-opacity="0"/></linearGradient></defs>'+
    '<path d="M8 20H592M8 95H592M8 170H592" stroke="#dbe6e2" stroke-dasharray="4 4" fill="none"/><path d="'+line+'V192H8Z" fill="url(#wash)"/><path d="'+line+'" stroke="#008369" stroke-width="2.6" stroke-linejoin="round" fill="none"/><path d="M'+x(p)+' 4V187" stroke="#51786f" stroke-dasharray="4 4"/><circle cx="'+x(p)+'" cy="'+y(p)+'" r="7" stroke="white" stroke-width="3" fill="#008369"/></svg>'+
    '<div class="axis"><span>'+date(data[0][0])+'</span><span>'+date(last[0])+'</span></div><p class="fine">Select a day on the chart to compare rates. Quote at '+hour(p[0])+' MYT.</p>';
  $('#curve').onclick=e=>{
    const b=e.currentTarget.getBoundingClientRect(),target=(600*(e.clientX-b.left)/b.width-8)/584;
    day=dateMY(data[0][0]+Math.max(0,Math.min(1,target))*(last[0]-data[0][0]));$('#date').value=day;draw();
  };
}
function help(method=false){
  openDialog(method?'About these values':'How Kira works',
  (method?'':'<h3>Start with a public address</h3><p>Use a Solana transaction signature for a single payment or a public wallet address for recent incoming transfers. No connection, signing or private key is needed.</p>')+
  '<h3>Which payments count?</h3><p>Kira lists finalized, direct SOL and native Solana USDC transfers. It skips self-transfers, failed transactions and transfers inside program calls. Amounts are gross transfers, before any separate fees.</p>'+
  '<h3>How are ringgit values calculated?</h3><p>We multiply each amount by the most recent available CoinGecko MYR quote at or before receipt, within two hours. Each value is rounded to sen before totaling. Compare a receipt with an invoice to see the estimated difference at payment time. This estimate cannot establish what the payer owes. Historical quotes typically cover the last 30 days. The built-in examples also retain their original quotes.</p>'+
  '<h3>What does the difference mean?</h3><p>It compares the original amount at receipt and at the latest quoted price. It assumes you still hold the full amount. It excludes trading fees and does not measure realized profit.</p>'+
  '<p class="fine">'+gecko+' · No account or payment details are saved by the app.</p>'+btn('close','Got it','primary full'));
}
async function refresh(user=false){
  if(refreshing)return;
  refreshing=true;
  try{
    let data;
    try{
    const r=await fetch('/api/prices',{signal:AbortSignal.timeout(17000)});
    if(!r.ok)throw Error();
    data=await r.json();
    }catch{data=await (await import("./providers.js")).fetchMarket();}
    for(const c of ['SOL','USDC']) {
      if(!data[c]?.length||data[c].at(-1)[0]<market[c].at(-1)[0])throw Error();
    }
    market=data;live=true;if(user)notify('Prices refreshed');
  }catch{if(user)notify('Live prices unavailable. Keeping saved quotes.');}
  finally{refreshing=false;if(!modal.open)render();}
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-do]');if(!b)return;
 const {do:action,value}=b.dataset;
 switch(action){
  case 'lookup':lookup();break;
  case 'refresh':b.classList.add('busy');await refresh(true);break;
  case 'close':modal.close();break;
  case 'print':window.print();break;
  case 'receipt':receipt(current[+value]);break;
  case 'help':help();break;
  case 'method':help(true);break;
  case 'examples':openDialog('Example transfers','<p>These ten finalized transfers came from different public wallets. They show what a personal record can look like. They are unrelated to your account.</p><p>Open any receipt to verify the transfer in Solana Explorer. To check your own transfers, paste a public address or signature.</p>'+btn('lookup',I('Search')+'Look up payment','primary full'));break;
  case 'coin':calcCoin=value;calculator();break;
  case 'example':$('#key').value=sample[0].sig;$('#key').focus();break;
  case 'copy':try{await navigator.clipboard.writeText(value);b.innerHTML='Copied '+I('Check',16);setTimeout(()=>{b.innerHTML=short(value)+' '+I('Copy',15);},1400);}catch{b.textContent=value;b.style.overflowWrap='anywhere';b.style.userSelect='all';}break;
  case 'reset':source='';rows=sample;message='';filter='All';page=0;sort='newest';render();break;
  case 'prev':case 'next':page+=action==='prev'?-1:1;render();break;
  case 'filter':filter=value;page=0;render();break;
  case 'export':{
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv(current)],{type:'text/csv;charset=utf-8'}));a.download='Kira-'+(source?'receipts':'examples')+'-'+filter+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);notify(current.length+' transfers exported');break;
  }
 }
});
modal.onclose=()=>render();
modal.addEventListener('click',e=>{if(e.target===modal){const b=modal.getBoundingClientRect();if(e.clientY<b.top||e.clientY>b.bottom||e.clientX<b.left||e.clientX>b.right)modal.close();}});
window.onhashchange=()=>{modal.close();render();window.scrollTo(0,0);};
updateIcons();render();refresh();
