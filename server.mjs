import http from 'node:http';
import { readFile } from 'node:fs/promises';

// Railway serves static assets only. The Cloudflare Worker is the sole
// generation backend. Never consume a provider key from this process.
const files=new Map([
 ['/',['index.html','text/html; charset=utf-8']],
 ['/index.html',['index.html','text/html; charset=utf-8']],
 ['/api-check.html',['api-check.html','text/html; charset=utf-8']],
 ['/catalog-prices.json',['catalog-prices.json','application/json; charset=utf-8']],
]);
const origin='https://anufriev163.github.io';
const common={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
function send(res,status,data){
 if(res.destroyed||res.writableEnded)return;
 res.writeHead(status,{...common,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
 res.end(JSON.stringify(data));
}
export function createServer(){
 const server=http.createServer(async(req,res)=>{
  let path;try{path=new URL(req.url,'http://localhost').pathname}catch{return send(res,400,{code:'INVALID_URL'})}
  if(req.headers.origin===origin){
   res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');
   res.setHeader('Access-Control-Allow-Methods','GET, HEAD, OPTIONS');
  }
  if(req.method==='OPTIONS'){res.writeHead(204,common);return res.end()}
  if((path==='/health'||path==='/version')&&req.method==='GET')return send(res,200,{ready:false,staticReady:true,version:'railway-static-v1',api:0,capabilities:[]});
  if(path==='/api/menu'||path.startsWith('/api/jobs/')||path==='/api/session')return send(res,410,{code:'LEGACY_API_DISABLED',error:'Use the protected Cloudflare service'});
  const file=files.get(path);
  if(!file)return send(res,404,{code:'NOT_FOUND'});
  if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return send(res,405,{code:'METHOD_NOT_ALLOWED'})}
  try{
   const content=await readFile(new URL('./'+file[0],import.meta.url));
   res.writeHead(200,{...common,'Content-Type':file[1],'Content-Length':content.length,'Cache-Control':'no-cache'});
   res.end(req.method==='HEAD'?undefined:content);
  }catch{return send(res,503,{code:'STATIC_UNAVAILABLE'})}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;
 return server;
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1])createServer().listen(Number(process.env.PORT)||8080,'0.0.0.0');
