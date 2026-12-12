import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {api} from './web/providers.js';
const mime={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',json:'application/json',woff2:'font/woff2',txt:'text/plain'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname.startsWith('/api/')){
      let raw='';
      for await(const part of req){raw+=part;if(raw.length>350){res.writeHead(413).end();return;}}
      const response=await api(new Request(url,{method:req.method,headers:{'content-type':req.headers['content-type']||''},body:raw||undefined}),process.env);
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return;
    }
    const f=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(!/^[\w.-]+$/.test(f)||!mime[f.split('.').at(-1)])throw Error();
    const content=await readFile(new URL('./web/'+f,import.meta.url));
    res.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)],'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});res.end(content);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Kira listening on port '+server.address().port));
