import backend,{stagingPilotOnly} from './worker.mjs';
export {MenuQuota,MenuJob} from './worker.mjs';

const COOKIE='__Host-ladno-beta';
const SESSION_SECONDS=7*24*60*60;
const INVITE=/^[A-Za-z0-9_-]{24}$/;
const DIGEST=/^[a-f0-9]{64}$/;
const SIGNATURE=/^[A-Za-z0-9_-]{43}$/;
const bytes=new TextEncoder();
const base64url=value=>btoa(String.fromCharCode(...new Uint8Array(value))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decode=value=>Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const hex=value=>Array.from(new Uint8Array(value),x=>x.toString(16).padStart(2,'0')).join('');

function secured(response){
 const headers=new Headers(response.headers);
 headers.set('Cache-Control','private, no-store');
 headers.set('X-Robots-Tag','noindex, nofollow');
 headers.set('X-Content-Type-Options','nosniff');
 headers.set('Referrer-Policy','same-origin');
 headers.set('X-Frame-Options','DENY');
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}

function loginPage({status=200,head=false,message=''}={}){
 const html=`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Закрытая бета · Налегке</title>
<style>body{margin:0;padding:24px;color:#182219;background:#f6f7f2;font:17px/1.5 system-ui,sans-serif}main{box-sizing:border-box;max-width:440px;margin:6vh auto;padding:24px;background:white;border:1px solid #d5dacd;border-radius:20px}h1{font-size:30px;line-height:1.15;margin:6px 0 16px}label,button{display:block;font-weight:650}input,button{box-sizing:border-box;width:100%;margin-top:8px;min-height:48px;font:inherit;border:1px solid #7d8a7a;border-radius:10px;padding:8px 12px}button{background:#24482e;color:#fff;cursor:pointer;margin-top:16px}small{display:block;margin-top:16px}[role=alert]{color:#8e251f}</style>
<main><p>налегке</p><h1>Закрытая бета</h1><p>Введите код, который получили от команды.</p>
${message?'<p role="alert">'+message+'</p>':''}<form action="/beta/login" method="post"><label for="invite">Код приглашения</label><input id="invite" name="code" type="password" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" required><button>Войти</button></form>
<small>Нет кода? Попросите его у того, кто пригласил вас.</small></main></html>`;
 return new Response(head?null:html,{status,headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}

function settings(env){
 if(typeof env.BETA_INVITE_DIGESTS!=='string'||env.BETA_INVITE_DIGESTS.length>2080||
    typeof env.BETA_SIGNING_KEY!=='string'||!SIGNATURE.test(env.BETA_SIGNING_KEY))return null;
 const values=env.BETA_INVITE_DIGESTS.trim().split(',');
 if(!values.every(x=>DIGEST.test(x)))return null;
 return {allows:new Set(values),keyMaterial:env.BETA_SIGNING_KEY};
}
const signatureInput=(origin,digest,expires)=>bytes.encode('ladno-beta-v1|'+origin+'|'+digest+'|'+expires);
const keyFor=config=>crypto.subtle.importKey('raw',decode(config.keyMaterial),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const now=()=>Math.floor(Date.now()/1000);
function readCookie(request){
 const matches=(request.headers.get('Cookie')||'').split(';').map(c=>c.trim()).filter(c=>c.startsWith(COOKIE+'='));
 return matches.length===1?matches[0].slice(COOKIE.length+1):'';
}
async function sessionDigest(request,origin,config){
 const token=readCookie(request);
 if(!token||token.length>120)return false;
 const [digest,expires,sig,extra]=token.split('.');
 if(extra!==undefined||!DIGEST.test(digest)||!config.allows.has(digest)||!/^\d{10}$/.test(expires)||
    Number(expires)<=now()||Number(expires)>now()+SESSION_SECONDS||!SIGNATURE.test(sig))return false;
 return await crypto.subtle.verify('HMAC',await keyFor(config),decode(sig),signatureInput(origin,digest,expires))?digest:false;
}
function cookie(token,seconds){
 return COOKIE+'='+token+'; Path=/; Max-Age='+seconds+'; Secure; HttpOnly; SameSite=Strict';
}
function redirect(setCookie){
 return new Response(null,{status:303,headers:{Location:'/', 'Set-Cookie':setCookie}});
}
async function readCode(request){
 if(request.headers.get('Content-Type')?.split(';')[0]!=='application/x-www-form-urlencoded')return '';
 const reader=request.body?.getReader();
 if(!reader)return '';
 let body='',total=0;
 const decoder=new TextDecoder();
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   total+=value.byteLength;
   if(total>128){await reader.cancel();return ''}
   body+=decoder.decode(value,{stream:true});
  }
  const fields=new URLSearchParams(body+decoder.decode());
  return fields.size===1?(fields.get('code')||'').trim():'';
 }finally{reader.releaseLock()}
}

async function route(request,env,ctx){
 const url=new URL(request.url),origin=env.STAGING_ORIGIN;
 if(!/^https:\/\/ladno-staging\.[a-z0-9-]+\.workers\.dev$/.test(origin||'')||url.origin!==origin)return new Response('Not found',{status:404});
 const config=settings(env);
 if(!config||!env.ASSETS)return new Response('Бета пока недоступна.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
 const method=request.method,path=url.pathname;
 const requestOrigin=request.headers.get('Origin');
 if(requestOrigin&&requestOrigin!==origin)return new Response('Forbidden',{status:403});
 if(path==='/beta/login'||path==='/beta/logout'){
  if(method!=='POST')return new Response('Method not allowed',{status:405,headers:{Allow:'POST'}});
  if(requestOrigin!==origin)return new Response('Forbidden',{status:403});
  if(path==='/beta/logout')return redirect(cookie('',0));
  const code=await readCode(request);
  const digest=INVITE.test(code)?hex(await crypto.subtle.digest('SHA-256',bytes.encode(code))):'';
  if(!config.allows.has(digest))return loginPage({status:401,message:'Код не подошёл. Проверьте его и попробуйте снова.'});
  const expires=now()+SESSION_SECONDS;
  const sig=base64url(await crypto.subtle.sign('HMAC',await keyFor(config),signatureInput(origin,digest,expires)));
  return redirect(cookie(digest+'.'+expires+'.'+sig,SESSION_SECONDS));
 }
 const digest=await sessionDigest(request,origin,config);
 if(!digest){
  if((method==='GET'||method==='HEAD')&&path==='/')return loginPage({head:method==='HEAD'});
  return Response.json({code:'BETA_INVITE_REQUIRED'},{status:401});
 }
 if(path.startsWith('/api/')||path==='/version'||path==='/health'){
  const pilot=stagingPilotOnly(env);
  if(pilot||env.STAGING_AI_ENABLED==='true'){
   const owner=env.STAGING_PILOT_INVITE_DIGEST;
   // Generated menus can spend money. An invite to the beta does not authorize either live mode.
   if(!DIGEST.test(owner||'')||owner!==digest){
    if(path.startsWith('/api/jobs/')||path==='/api/menu'||path==='/api/session')return Response.json({code:pilot?'PILOT_OWNER_ONLY':'STAGING_OWNER_ONLY'},{status:403});
    if(path==='/version'||path==='/health')return backend.fetch(request,{...env,STAGING_AI_ENABLED:'false',STAGING_PILOT_ID:undefined},ctx);
   }
  }
  return backend.fetch(request,env,ctx);
 }
 if((method==='GET'||method==='HEAD')&&['/','/index.html','/catalog-prices.json','/demo'].includes(path)){
  const assetUrl=new URL(path==='/'?'/index.html':path==='/demo'?'/demo.html':path,origin);
  const asset=await env.ASSETS.fetch(new Request(assetUrl,{method}));
  if(path!=='/demo')return asset;
  const headers=new Headers(asset.headers);
  headers.set('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  return new Response(asset.body,{status:asset.status,headers});
 }
 return new Response('Not found',{status:404});
}

export default {
 async fetch(request,env,ctx){
  try{return secured(await route(request,env,ctx))}
  catch{return secured(new Response('Бета пока недоступна.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}}))}
 }
};
