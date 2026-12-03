import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

// Fingerprint deployable code and Worker configuration, excluding diagnostic reports.
export const releaseProviderModel='ds/deepseek-v4.1-flash';
export const releaseFiles=Object.freeze(['worker.mjs','wrangler.toml','index.html','server.mjs','package.json','package-lock.json']);
export async function releaseFingerprint(read=path=>readFile(new URL('../'+path,import.meta.url))){
 const hash=createHash('sha256');
 for(const path of releaseFiles){
  const bytes=Buffer.from(await read(path));
  hash.update(path+'\0'+bytes.length+'\0');hash.update(bytes);
 }
 return hash.digest('hex');
}
export function smokeMatchesRelease(report,expected,fingerprint){
 return !!expected&&/^cloudflare-v[0-9]+$/.test(expected)&&typeof fingerprint==='string'&&/^[a-f0-9]{64}$/.test(fingerprint)&&
 report?.result==='passed'&&report.deployment==='deployed'&&report.version?.version===expected&&report.expectedVersion===expected&&
 report.generation?.model===releaseProviderModel&&report.generation.recipeValid===true&&
 report.generation.reasoningDisabled===true&&report.releaseFingerprint===fingerprint;
}
