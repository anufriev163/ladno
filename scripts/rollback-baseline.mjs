import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

// Use the active deployment, not the most recently uploaded Worker version.
export function rollbackBaseline(response) {
 const d = response?.result?.deployments?.[0];
 const v = d?.versions?.[0];
 if (response?.success !== true || !Array.isArray(response.result?.deployments) ||
     !uuid(d?.id) || d.strategy !== 'percentage' || !Array.isArray(d.versions) ||
     d.versions.length !== 1 || v?.percentage !== 100 || !uuid(v.version_id)) return null;
 return {deploymentId:d.id.toLowerCase(), versionId:v.version_id.toLowerCase()};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 try {
  const snapshot = rollbackBaseline(JSON.parse(readFileSync(0, 'utf8')));
  if (!snapshot) process.exitCode = 1;
  else console.log(JSON.stringify(snapshot));
 } catch { process.exitCode = 1; }
}
