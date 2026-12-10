// Deterministic, dependency-free frontend build. Keep the deploy artifact
// compatible with GitHub Pages and the existing single-script test harness.
import {lstat,mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');
const parts=[
 'catalog-and-recipes.js',
 'profile-and-storage.js',
 'shopping-and-preferences.js',
 'menu-engine.js',
 'generation.js',
 'views.js',
 'interaction.js'
];
let template=await read('src/shell.html');
const css=await read('src/styles.css');
let js=(await Promise.all(parts.map(name=>read('src/'+name)))).join('');
const staging=process.argv.includes('--staging'),vps=process.argv.includes('--vps');
if(vps&&(staging||process.argv.includes('--check')))throw Error('Choose a single build target');
if(vps){
 js=js.replace('const VPS_MODE=false;','const VPS_MODE=true;');
 js=js.replace(/^const (CLOUD_API|PUBLIC_PRICE_URL)='[^']+';$/gm,'const $1=null;');
}
if(staging){
 const config=await read('wrangler.staging.toml');
 const origin=config.match(/^STAGING_ORIGIN = "(https:\/\/ladno-staging\.[a-z0-9-]+\.workers\.dev)"$/m)?.[1];
 if(!origin||!/^name = "ladno-staging"$/m.test(config))throw Error('Staging must use its dedicated Worker and origin');
 const marker="const STAGING_ORIGIN='';";
 if(js.split(marker).length!==2)throw Error('Missing or duplicated staging origin marker');
 js=js.replace(marker,'const STAGING_ORIGIN='+JSON.stringify(origin)+';');
 // Remove, rather than merely disable, all configured production endpoints.
 for(const name of ['CLOUD_API','PUBLIC_PRICE_URL']){
  const declaration=new RegExp("^const "+name+"='[^']+';$",'gm');
  if([...js.matchAll(declaration)].length!==1)throw Error('Missing or duplicated production endpoint '+name);
  js=js.replace(declaration,'const '+name+'=null;');
 }
 const start='<div id="app">';
 if(template.split(start).length!==2)throw Error('Missing or duplicated app marker');
 template=template.replace('<head>','<head><meta name="robots" content="noindex,nofollow">');
}
for(const token of ['<!-- @STYLES@ -->','<!-- @APP@ -->']){
 if(template.split(token).length!==2)throw Error('Missing or duplicated template marker: '+token);
}
if(/<\/script\s*>/i.test(js)||/<\/style\s*>/i.test(css))throw Error('Unsafe closing tag in source');
new Function(js);
const output=template.replace('<!-- @STYLES@ -->',()=>css).replace('<!-- @APP@ -->',()=>js);
if(staging){
 if(process.argv.includes('--check'))throw Error('Choose either --staging or --check');
 const dest=new URL('.staging-build/',root);
 await mkdir(dest,{recursive:true});
 if(!(await lstat(new URL('.staging-build',root))).isDirectory())throw Error('Staging asset directory must not be a symlink');
 const allowed=new Set(['index.html','catalog-prices.json','demo.html','_headers']);
 if((await readdir(dest,{withFileTypes:true})).some(entry=>!entry.isFile()||!allowed.has(entry.name)))throw Error('Unexpected files in staging asset directory; move them before building');
 await Promise.all([writeFile(new URL('index.html',dest),output),writeFile(new URL('catalog-prices.json',dest),await read('catalog-prices.json')),writeFile(new URL('demo.html',dest),await read('src/staging-demo.html')),writeFile(new URL('_headers',dest),'/*\n  X-Robots-Tag: noindex, nofollow\n')]);
 console.log('Built isolated staging assets in .staging-build');
}else if(vps){
 const dest=new URL('.vps-build/',root);
 await mkdir(dest,{recursive:true});
 if(!(await lstat(new URL('.vps-build',root))).isDirectory())throw Error('VPS asset directory must not be a symlink');
 await Promise.all([writeFile(new URL('index.html',dest),output),...['catalog-prices.json','offline.js'].map(async name=>writeFile(new URL(name,dest),await read(name)))]);
 console.log('Built same-origin VPS assets in .vps-build');
}else if(process.argv.includes('--check')){
 if(await read('index.html')!==output){console.error('index.html is stale. Run npm run build and commit the result.');process.exitCode=1}
 else console.log('Frontend build is byte-for-byte reproducible.');
}else{
 await writeFile(new URL('index.html',root),output);
 console.log('Built index.html from '+parts.length+' JavaScript source files and stylesheet.');
}
