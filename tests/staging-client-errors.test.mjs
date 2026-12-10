import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const src=readFileSync(new URL('../src/generation.js',import.meta.url),'utf8');
const read=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end));
const group=read('const STAGING_LOGIN_MESSAGE=', 'const CLOUD_API=')+read('async function menuSession(', 'function waitForRetry(')+read('async function requestAI(', '// Every chunk is generated')+read('async function durableRequest(', 'async function cancelServerJob(');
const statusFor={BETA_INVITE_REQUIRED:401,STAGING_OWNER_ONLY:403,PILOT_OWNER_ONLY:403};
const build=code=>new Function('status','code',`
 const timedFetch=async ()=>({ok:false,status,json:async()=>({code})});
 const challengeToken=async ()=>'synthetic-token'; let sessionCache=null;
 const buildAIRequest=()=>({catalog:{rice:{}}});
 ${group}
 return {menuSession,requestAI,durableRequest};
`)(statusFor[code],code);
for(const [code,expected] of [
 ['BETA_INVITE_REQUIRED',/Введите код беты снова.*Анкета/],
 ['STAGING_OWNER_ONLY',/только с кодом владельца.*Анкета/],
 ['PILOT_OWNER_ONLY',/только с кодом владельца.*Анкета/]
]){
 test('beta access error is actionable throughout generation: '+code,async()=>{
  const api=build(code);
  const capability={base:'https://staging.invalid',turnstileSiteKey:'synthetic'};
  await assert.rejects(api.menuSession(capability),expected);
  await assert.rejects(api.requestAI('',1000,undefined,{...capability,turnstileSiteKey:''}),expected);
  await assert.rejects(api.durableRequest({base:capability.base,token:'synthetic'},'status',null,capability),err=>err.code===code&&expected.test(err.message));
 });
}
