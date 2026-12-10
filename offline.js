// Cache only the public HTML shell, not API replies, prices or personal data.
const CACHE='nalegke-pages-shell-v1';
const home=new URL('./',self.registration.scope);
const shellPath=url=>url.origin===home.origin&&
 (url.pathname===home.pathname||url.pathname===home.pathname+'index.html');
const validShell=response=>response.status===200&&shellPath(new URL(response.url))&&
 (response.headers.get('content-type')||'').includes('text/html');

self.addEventListener('install',event=>event.waitUntil((async()=>{
 const response=await fetch(home.href,{cache:'reload'});
 if(!validShell(response))throw Error('Offline shell unavailable');
 await (await caches.open(CACHE)).put(home.href,response);
})()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.mode!=='navigate'||request.method!=='GET'||!shellPath(url)||
  [...url.searchParams.keys()].some(key=>key!=='v'))return;
 // Always prefer the current published build when online.
 const refreshed=fetch(request);
 event.waitUntil(refreshed.then(async response=>{
  if(validShell(response)){
   const copy=response.clone();
   await (await caches.open(CACHE)).put(home.href,copy);
  }
 }).catch(()=>{}));
 event.respondWith((async()=>{
  try{
   const response=await refreshed;
   if(response.status<500)return response;
   return await (await caches.open(CACHE)).match(home.href)||response;
  }catch(error){
   const saved=await (await caches.open(CACHE)).match(home.href);
   if(saved)return saved;
   throw error;
  }
 })());
});
