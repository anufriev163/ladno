// Deterministic, dependency-free frontend build. Keep the deploy artifact
// compatible with GitHub Pages and the existing single-script test harness.
import {readFile,writeFile} from 'node:fs/promises';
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
const template=await read('src/shell.html');
const css=await read('src/styles.css');
const js=(await Promise.all(parts.map(name=>read('src/'+name)))).join('');
for(const token of ['<!-- @STYLES@ -->','<!-- @APP@ -->']){
 if(template.split(token).length!==2)throw Error('Missing or duplicated template marker: '+token);
}
if(/<\/script\s*>/i.test(js)||/<\/style\s*>/i.test(css))throw Error('Unsafe closing tag in source');
new Function(js);
const output=template.replace('<!-- @STYLES@ -->',()=>css).replace('<!-- @APP@ -->',()=>js);
if(process.argv.includes('--check')){
 if(await read('index.html')!==output){console.error('index.html is stale. Run npm run build and commit the result.');process.exitCode=1}
 else console.log('Frontend build is byte-for-byte reproducible.');
}else{
 await writeFile(new URL('index.html',root),output);
 console.log('Built index.html from '+parts.length+' JavaScript source files and stylesheet.');
}
