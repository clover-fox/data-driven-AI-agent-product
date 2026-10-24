import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const read=name=>readFileSync(join(root,name),'utf8');
const inlineJS=value=>value.replace(/^[ \t]*\/\/[#@]\s*sourceMappingURL=.*$/gm,'').replace(/<\/script/gi,'<\\/script');
const escapeHTML=value=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const sources={
  '/* APP_CSS */':read('style.css')+'\n'+read('theme.css'),
  '/* MARKED_JS */':inlineJS(read('vendor/marked-18.1.1.umd.js')),
  '/* PURIFY_JS */':inlineJS(read('vendor/purify-3.4.17.min.js')),
  '/* CONTENT_JS */':inlineJS(read('content.js')),
  '/* APP_JS */':inlineJS(read('app.js')),
  '/* WORKSPACE_JS */':inlineJS(read('workspace.js')),
  '/* KNOWLEDGE_JS */':inlineJS(read('knowledge.js')),
  'PDF_ENGINE_BASE64':Buffer.from(inlineJS(read('vendor/pdfjs-5.6.205.min.mjs'))).toString('base64'),
  'PDF_WORKER_BASE64':Buffer.from(inlineJS(read('vendor/pdfjs-worker-5.6.205.min.mjs'))).toString('base64')
};
let html=read('template.html');
for(const [token,value] of Object.entries(sources))html=html.replace(token,()=>value);
const notices=readdirSync(join(root,'vendor')).filter(name=>name.startsWith('LICENSE')).map(name=>name+'\n\n'+read('vendor/'+name)).join('\n\n');
html=html.replace('<!-- THIRD_PARTY_NOTICES -->',()=>'<template id="third-party-notices"><pre>'+escapeHTML(notices)+'</pre></template>');
if(/\/\* (?:APP|CONTENT|MARKED|PURIFY|WORKSPACE)_[A-Z]+ \*\//.test(html))throw new Error('Unreplaced build token');
mkdirSync(join(root,'dist'),{recursive:true});
writeFileSync(join(root,'dist/index.html'),html);
console.log('Built standalone HTML: '+Buffer.byteLength(html)+' bytes');
