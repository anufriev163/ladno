import {readFile,appendFile} from 'node:fs/promises';
const report=JSON.parse(await readFile(process.argv[2],'utf8'));
if(report.error||!report.metadata?.vulnerabilities||!report.vulnerabilities)throw Error('npm audit did not return a valid report');
const rows=Object.entries(report.vulnerabilities).map(([name,v])=>({name,severity:v.severity,direct:v.isDirect===true,range:v.range,fix:typeof v.fixAvailable==='object'?{name:v.fixAvailable.name,version:v.fixAvailable.version,major:v.fixAvailable.isSemVerMajor===true}:v.fixAvailable===true,advisories:(v.via||[]).filter(a=>typeof a==='object').map(a=>({title:a.title,url:a.url,severity:a.severity}))}));
const summary={counts:report.metadata.vulnerabilities,packages:rows};
console.log(JSON.stringify(summary,null,2));
if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,'## Resolved CI tooling audit\n\n```json\n'+JSON.stringify(summary,null,2)+'\n```\n');
