// Bundle the same API and the small read-only assets into one edge worker, without any runtime secrets.
import {readFileSync as read,readdirSync,mkdirSync,writeFileSync} from 'node:fs';
const mime={js:'text/javascript',css:'text/css',html:'text/html; charset=utf-8',svg:'image/svg+xml',json:'application/json',woff2:'font/woff2',txt:'text/plain'};
const assets={};
for(const f of readdirSync('web')){
  if(!mime[f.split('.').at(-1)])throw Error('Unexpected asset '+f);
  assets['/'+f]=[mime[f.split('.').at(-1)],read('web/'+f).toString('base64')];
}
const source=read('web/ledger.js','utf8')+'\n'+read('web/providers.js','utf8').replace(/^import .*\n/,'');
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js',source.replace(/^export /gm,'')+'\nconst assets='+JSON.stringify(assets)+';\n'+`
export default {async fetch(request,env){
 const path=new URL(request.url).pathname;
 if(path.startsWith('/api/'))return api(request,env);
 const asset=assets[path==='/'?'/index.html':path];
 if(!asset)return new Response('Not found',{status:404});
 return new Response(Uint8Array.from(atob(asset[1]),c=>c.charCodeAt(0)),{headers:{'Content-Type':asset[0],'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=60'}});
}};
`);
