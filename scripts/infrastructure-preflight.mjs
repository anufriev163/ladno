import {readFile,mkdir,writeFile,appendFile} from 'node:fs/promises';
const origin='https://anufriev163.github.io';
const source=await readFile(new URL('../worker.mjs',import.meta.url),'utf8');
const candidate=source.match(/version:'(cloudflare-v[0-9]+)'/)?.[1]??null;
async function probe(url,html=false){
 try{
  const response=await fetch(url,{headers:{Origin:origin},redirect:'error',signal:AbortSignal.timeout(12000)});
  const result={status:response.status,ok:response.ok};
  if(html){result.html=response.headers.get('content-type')?.includes('text/html')===true;await response.body?.cancel();return result}
  result.cors=response.headers.get('access-control-allow-origin')===origin;
  let data;try{data=await response.json()}catch{return {...result,json:false}}
  return {...result,json:true,version:typeof data?.version==='string'&&/^[a-z0-9.-]{1,48}$/i.test(data.version)?data.version:null,ready:data?.ready===true,staticReady:data?.staticReady===true,structured:data?.capabilities?.includes('structured-recipe-steps')===true,durable:data?.capabilities?.includes('durable-weekly-jobs')===true,generation:data?.capabilities?.includes('generate-recipes')===true};
 }catch{return {unreachable:true}}
}
const [worker,railway,pages]=await Promise.all([
 probe('https://ladno.anufrievdenis1996-4f6.workers.dev/version'),
 probe('https://ladno-production.up.railway.app/version'),
 probe(origin+'/ladno/',true)
]);
const report={checkedAt:new Date().toISOString(),commit:process.env.GITHUB_SHA??null,candidate,worker,railway,pages,
 workerReady:!!(worker.ok&&worker.cors&&worker.ready&&worker.structured&&worker.durable&&worker.generation),
 candidateVersionVisible:!!(candidate&&worker.version===candidate),
 railwayStaticVerified:!!(railway.ok&&railway.staticReady&&!railway.generation&&!railway.ready&&railway.version==='railway-static-v1'),
 pagesReachable:!!(pages.ok&&pages.html)};
await mkdir('artifacts',{recursive:true});
await writeFile('artifacts/infrastructure-preflight.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,'## Read-only infrastructure preflight\n\n```json\n'+JSON.stringify(report,null,2)+'\n```\n\nNo deployments or paid generation. This does not verify staging, secrets, or live recipe quality.\n');
