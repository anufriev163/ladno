import {createHash,randomBytes} from 'node:crypto';
import {realpath,stat,writeFile} from 'node:fs/promises';
import {relative,isAbsolute,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const [directory,rawCount='10',...extra]=process.argv.slice(2);
if(!directory||!isAbsolute(directory)||!/^([1-9]|1\d|20)$/.test(rawCount)||extra.length){
 console.error('Usage: node scripts/create-beta-invites.mjs /absolute/private/directory [count 1–20]');
 process.exit(1);
}
const root=await realpath(fileURLToPath(new URL('../',import.meta.url)));
const dest=await realpath(directory),fromRepo=relative(root,dest);
const info=await stat(dest);
if(!info.isDirectory()||(fromRepo!=='..'&&!fromRepo.startsWith('../')&&!isAbsolute(fromRepo))||(info.mode&0o077)!==0){
 console.error('Use a directory outside the repository, accessible only to you (chmod 700).');
 process.exit(1);
}
const codes=Array.from({length:Number(rawCount)},()=>randomBytes(18).toString('base64url'));
const secretData={
 BETA_INVITE_DIGESTS:codes.map(code=>createHash('sha256').update(code).digest('hex')).join(','),
 BETA_SIGNING_KEY:randomBytes(32).toString('base64url')
};
await writeFile(join(dest,'staging-secrets.json'),JSON.stringify(secretData,null,2)+'\n',{mode:0o600,flag:'wx'});
await writeFile(join(dest,'invite-codes.txt'),codes.join('\n')+'\n',{mode:0o600,flag:'wx'});
console.log('Wrote separate secret and invitation files. Keep both out of Git and logs.');
