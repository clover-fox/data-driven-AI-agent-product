function normalizeReferenceNote(doc){
  if(doc.kind!=='example'||!/^kb_example_/.test(doc.id))return doc;
  return {...doc,filename:doc.filename==='参考阅读笔记'?'参考阅读笔记':doc.filename,pages:doc.pages.map(p=>({...p,text:p.text.replace(/^【\u6f14\u793a笔记，不是论文原文】/,'【阅读笔记，非论文原文】')}))};
}
/* 问径：本机资料存储、文字提取与检索。 */
const knowledgeStore={docs:[],files:new Map(),open:false,filter:'all',query:'',busy:false,progress:'',storage:'loading',db:null,revision:0};
const collectionNames={unfiled:'未整理',methods:'方法与测量',theory:'理论与机制'};
const scopeNames={all:'联合检索',library:'我的知识库',web:'网络资源'};
let pdfEnginePromise;
function paperById(id,docs=state?.libraryDocs||knowledgeStore.docs){
  return DATA.papers.find(paper=>paper.id===id)||docAsPaper(docs.find(doc=>doc.id===id));
}
function docAsPaper(doc){
  if(!doc)return undefined;
  return {id:doc.linkedPaperId||doc.id,title:doc.title,author:doc.author||doc.filename||'我的知识库',url:doc.url||'',role:'知识库资料',status:doc.kind==='example'?'阅读笔记 · 非论文原文':doc.status==='reference'?'仅有文献信息':'本地导入 · 内容未作学术核验',summary:doc.pages[0]?.text?(doc.kind==='pdf'?'原文开头（未生成摘要）：':'资料内容（未生成摘要）：')+doc.pages[0].text.slice(0,700):undefined||'尚未提取正文。',scope:'上传资料的已提取文字；见命中页码。',design:'尚未逐篇核验研究设计。',measurement:'需结合原文人工核对。',boundary:doc.kind==='example'?'这是阅读笔记摘要，非论文全文。':'能够检索正文不等于已经验证研究结论。'};
}
function validLibraryDocs(docs){
  if(!Array.isArray(docs)||docs.length>60)throw new Error('知识库记录过多或格式无效');
  let characters=0;const seen=new Set();
  for(const doc of docs){
    if(!doc||!/^kb_[a-zA-Z0-9_-]+$/.test(doc.id)||seen.has(doc.id)||typeof doc.title!=='string'||doc.title.length>600||typeof doc.filename!=='string'||typeof doc.author!=='string'||!['pdf','text','example','reference'].includes(doc.kind)||!['indexed','partial','needs-text','failed','reference','reading'].includes(doc.status)||!Array.isArray(doc.pages)||doc.pages.length>160||!Number.isInteger(doc.totalPages)||doc.totalPages<0||!Number.isFinite(doc.size)||doc.size<0)throw new Error('论文条目无效');
    seen.add(doc.id);
    for(const page of doc.pages){if(!Number.isInteger(page.number)||page.number<1||typeof page.text!=='string')throw new Error('论文正文格式无效');characters+=page.text.length;}
    if(doc.url&&!/^https?:\/\//i.test(doc.url))throw new Error('论文链接格式无效');
    if(doc.collection&&!collectionNames[doc.collection])throw new Error('论文分类无效');
    for(const key of ['url','doi','error','fingerprint','at','linkedPaperId'])if(doc[key]!==undefined&&typeof doc[key]!=='string')throw new Error('论文元数据无效');
  }
  if(characters>12000000)throw new Error('知识库文字超过导入上限');
  return docs.map(doc=>normalizeReferenceNote({...doc,trashed:doc.trashed===true,collection:doc.collection||'unfiled'}));
}
function syncLibrary(){
  state.libraryDocs=knowledgeStore.docs;knowledgeStore.revision++;renderLibraryChrome();
  if(knowledgeStore.open)renderLibrary();else if(state.artifact==='papers')render();
}
function openKnowledge(){
  knowledgeStore.open=true;if(state.work)state.work.follow=false;
  renderLibraryChrome();renderLibrary();
}
function closeKnowledge(){knowledgeStore.open=false;renderLibraryChrome();}
function renderLibraryChrome(){
  const count=knowledgeStore.docs.filter(doc=>!doc.trashed).length;
  $('#library-count').textContent=count||'';
  $('#library-panel').hidden=!knowledgeStore.open;$('.workspace').hidden=knowledgeStore.open;
  $('.mobile-tabs').hidden=knowledgeStore.open;
  $('#knowledge-button').setAttribute('aria-pressed',String(knowledgeStore.open));
}
function kbStatus(doc){
  if(doc.kind==='example')return '阅读笔记 · 可检索';
  return ({indexed:'可检索',partial:'部分已索引','needs-text':'未识别出文字',failed:'解析失败',reference:'仅文献信息',reading:'正在提取'})[doc.status]||'待整理';
}
function kbSize(size){return size>1048576?(size/1048576).toFixed(1)+' MB':Math.max(1,Math.round(size/1024))+' KB';}
function kbLiveDocs(){return knowledgeStore.docs.filter(doc=>!doc.trashed);}
function renderLibrary(){
  const all=knowledgeStore.docs,view=all.filter(doc=>knowledgeStore.filter==='trash'?doc.trashed:!doc.trashed&&(knowledgeStore.filter==='all'||doc.collection===knowledgeStore.filter));
  const rows=knowledgeStore.query?view.filter(doc=>scoreDocument(doc,knowledgeStore.query).score>0):view;
  const storeLabel=knowledgeStore.storage==='ready'?'已保存到本机':knowledgeStore.storage==='loading'?'正在读取本机知识库':'本次会话 · 请导出记录保存';
  $('#library-panel').innerHTML=`<aside class="library-sidebar"><div class="library-sidebar-label">个人资料</div>${[['all','全部论文'],...Object.entries(collectionNames),['trash','回收站']].map(([id,label])=>`<button type="button" data-library-filter="${id}" class="${knowledgeStore.filter===id?'active':''}"><span>${escapeHTML(label)}</span><small>${all.filter(doc=>id==='trash'?doc.trashed:!doc.trashed&&(id==='all'||doc.collection===id)).length}</small></button>`).join('')}<p>论文仅保存在这台设备。<br>切换设备可导出记录。</p></aside><section class="library-main" aria-label="我的知识库"><div class="library-heading"><div><span class="eyebrow">LIBRARY</span><h1>我的知识库 <span>${kbLiveDocs().length}</span></h1><p>积累读过的论文，让下一次研究从已有知识开始。</p></div><div class="button-row">${button('返回研究','close-library') }${button('上传论文','upload-papers','','primary')}</div></div><div class="library-toolbar"><form id="library-search-form"><label class="sr-only" for="library-query">在知识库中检索</label><input id="library-query" name="query" type="search" value="${escapeHTML(knowledgeStore.query)}" placeholder="搜索标题、作者或正文关键词"><button type="submit" class="secondary">搜索</button></form><span class="storage-status">${storeLabel}</span></div><div class="upload-drop" id="library-drop"><span class="upload-symbol" aria-hidden="true">↥</span><div><strong>${knowledgeStore.busy?escapeHTML(knowledgeStore.progress):'拖入论文，或选择文件'}</strong><p>PDF、TXT、Markdown · 每个文件最多 20 MB · 在本机提取文字</p></div>${button(knowledgeStore.busy?'正在处理':'选择文件','upload-papers',knowledgeStore.busy?'disabled':'','secondary')}</div>${knowledgeStore.busy?'<div class="parse-progress" role="status">'+escapeHTML(knowledgeStore.progress)+'</div>':''}<div class="library-list-heading"><span>${knowledgeStore.filter==='all'?'全部论文':knowledgeStore.filter==='trash'?'回收站':collectionNames[knowledgeStore.filter]} · ${rows.length}</span>${knowledgeStore.filter!=='trash'?button('检索知识库与网络 →','search-library-web','','text-button'):''}</div>${rows.length?`<ul class="document-list">${rows.map(doc=>documentRow(doc,knowledgeStore.query)).join('')}</ul>`:`<div class="library-empty"><span class="empty-book" aria-hidden="true">▤</span><h2>${knowledgeStore.query?'没有找到匹配的资料':knowledgeStore.filter==='trash'?'回收站为空':'这里放你真正读过的论文'}</h2><p>${knowledgeStore.query?'试试更短的关键词，或切换到联合检索。':'上传后可按页检索，并把命中内容加入研究方向的参考集合。'}</p><div class="button-row">${knowledgeStore.filter==='trash'?button('查看全部论文','library-all'):button('上传第一篇论文','upload-papers','','primary')+button('添加参考阅读笔记','seed-library')}</div><small>阅读笔记与论文原文分别标注。</small></div>`}</section>`;
}
function documentRow(doc,query=''){
  const hit=query?scoreDocument(doc,query):null;
  return `<li class="document-row"><span class="document-icon" aria-hidden="true">${doc.kind==='pdf'?'PDF':doc.kind==='reference'?'REF':'TXT'}</span><div class="document-main"><button type="button" class="document-title" data-action="view-document" data-doc="${doc.id}">${escapeHTML(doc.title)}</button><p>${escapeHTML(doc.author||doc.filename)}${doc.totalPages?' · '+doc.totalPages+' 页':''} · ${collectionNames[doc.collection]||'未整理'}</p>${hit?.excerpt?'<div class="document-excerpt">'+highlightText(hit.excerpt,query)+'</div>':''}</div><span class="document-state ${['failed','needs-text'].includes(doc.status)?'warning':''}">${kbStatus(doc)}</span><span class="document-size">${kbSize(doc.size)}</span><button type="button" class="text-button" data-action="${doc.trashed?'restore-document':'trash-document'}" data-doc="${doc.id}">${doc.trashed?'恢复':'移出'}</button></li>`;
}
function searchTerms(query){
  const clean=String(query).replace(/[()"“”]/g,' ').replace(/\b(?:AND|OR|NOT|the|with)\b/gi,' ');
  return [...new Set(clean.toLowerCase().split(/[\s,;，；]+/).filter(term=>term.length>1))].slice(0,30);
}
function highlightText(text,query){
  const terms=searchTerms(query).sort((a,b)=>b.length-a.length);
  if(!terms.length)return escapeHTML(text);
  const escaped=terms.map(term=>term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const pattern=new RegExp('('+escaped.join('|')+')','ig');
  return String(text).split(pattern).map(part=>terms.includes(part.toLowerCase())?'<mark>'+escapeHTML(part)+'</mark>':escapeHTML(part)).join('');
}
function scoreDocument(doc,query){
  const terms=searchTerms(query),title=(doc.title+' '+doc.author).toLowerCase();
  if(!terms.length)return {score:1,page:doc.pages[0]?.number||null,excerpt:doc.pages[0]?.text.slice(0,230)||''};
  let best={score:0,page:null,excerpt:''};const titleScore=terms.reduce((n,term)=>n+(title.includes(term)?5:0),0);
  for(const page of doc.pages){const lower=page.text.toLowerCase();let score=0,first=-1;for(const term of terms){const index=lower.indexOf(term);if(index>=0){score++;if(first<0||index<first)first=index;}}if(score>best.score){const start=Math.max(0,first-65);best={score,page:page.number,excerpt:(start?'…':'')+page.text.slice(start,start+260)+(page.text.length>start+260?'…':'')};}}
  best.score+=titleScore;
  if(best.score&&!best.excerpt){best.page=doc.pages[0]?.number||null;best.excerpt=doc.pages[0]?.text.slice(0,240)||'标题或作者匹配，当前条目尚无正文。';}
  return best;
}
function normalTitle(title){return String(title).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g,'');}
function retrieveSources(query,scope='all',idea=ideaById()){
  const results=[],terms=searchTerms(query),useSuggested=idea&&query===idea.literature.query;
  if(scope!=='web')for(const doc of kbLiveDocs()){
    if(!['indexed','partial','reference'].includes(doc.status))continue;
    const hit=scoreDocument(doc,query);if(!hit.score)continue;
    results.push({paper:docAsPaper(doc),doc,sources:['library'],...hit,key:doc.doi||normalTitle(doc.title)});
  }
  if(scope!=='library')for(const paper of DATA.papers){
    const corpus=[paper.title,paper.author,paper.summary,paper.scope,paper.role].join(' ').toLowerCase();
    const score=useSuggested?(idea.literature.paperIds.includes(paper.id)?10:0):terms.length?terms.reduce((n,term)=>n+(corpus.includes(term)?1:0),0):1;
    if(!score)continue;
    const doc=kbLiveDocs().find(value=>value.linkedPaperId===paper.id||normalTitle(value.title)===normalTitle(paper.title));
    const duplicate=results.find(row=>row.doc?.id===doc?.id&&doc);
    if(duplicate){duplicate.sources.push('web');duplicate.networkPaper=paper;if(doc.linkedPaperId)duplicate.paper.id=paper.id;continue;}
    results.push({paper,doc:null,sources:['web'],score,page:null,excerpt:paper.summary||paper.scope||'当前已收录资料未提供摘要。',key:normalTitle(paper.title)});
  }
  return results.sort((a,b)=>b.score-a.score);
}
function sourceLabel(row){return row.sources.map(source=>'<span class="source-tag '+source+'">'+(source==='library'?'知识库':'参考资料')+'</span>').join('');}
function libraryPapersView(){
  const idea=ideaById(),id=idea?.id||'global',query=state.queries[id]??idea?.literature.query??'',scope=state.searchScope||'all',rows=retrieveSources(query,scope,idea),item=idea?localIdea():null,selected=item?item.selectedPapers.map(id=>paperById(id)).filter(Boolean):[];
  return `<div class="search-context"><div><h3>${idea?escapeHTML(idea.title):'查找与你研究有关的文献'}</h3><p>${idea?escapeHTML(idea.literature.focus):'同时查找已有论文与网络线索，保留来源和核验边界。'}</p></div>${button('管理知识库','open-library','','text-button')}</div><form class="unified-search" id="query-form"><label class="sr-only" for="paper-query">检索论文</label><input id="paper-query" name="query" type="search" value="${escapeHTML(query)}" placeholder="论文标题、作者或正文关键词"><button type="submit" class="primary">检索</button></form><div class="search-scope" role="group" aria-label="检索范围">${Object.entries(scopeNames).map(([key,label])=>`<button type="button" data-search-scope="${key}" aria-pressed="${scope===key}">${label}</button>`).join('')}<span>检索本机已收录资料</span></div><div class="search-stats"><span>${rows.length} 条结果 · ${rows.filter(row=>row.sources.includes('library')).length} 条来自知识库</span>${item?button('对照已选文献 ('+selected.length+')','compare',selected.length<2?'title="至少选择两条资料"':'','text-button'):''}</div>${state.literatureView==='compare'&&item?compareView(selected):''}<div class="search-results">${rows.map(row=>sourceResult(row,item,query)).join('')||`<div class="library-empty compact"><h3>当前范围内没有找到匹配资料</h3><p>这不代表相关研究不存在。可以缩短关键词、上传论文或扩大检索范围。</p>${button('上传论文','upload-papers')}${button('清空关键词','clear-source-query')}</div>`}</div>${idea?'<div class="search-boundary">'+escapeHTML(idea.literature.caution)+'</div><div class="button-row">'+button('结合数据检查方向 →','start-screening','','primary')+'</div>':''}<p class="quiet-note">按已提取的文字匹配；当前未连接外部文献检索服务。</p>`;
}
function sourceResult(row,item,query){
  const paper=row.paper,selected=item?.selectedPapers.includes(paper.id),local=row.sources.includes('library'),saved=knowledgeStore.docs.some(doc=>!doc.trashed&&doc.linkedPaperId===paper.id);
  return `<article class="source-result ${selected?'is-selected':''}"><div class="source-result-top">${item?`<input type="checkbox" data-paper="${paper.id}" aria-label="将 ${escapeHTML(paper.title)} 纳入本方向参考" ${selected?'checked':''}>`:''}<div><div class="source-badges">${sourceLabel(row)}${paper.role?'<span class="source-tag">'+escapeHTML(paper.role)+'</span>':''}${row.doc?.kind==='example'?'<span class="source-note">阅读笔记 · 非论文原文</span>':''}${row.doc?.status==='reference'?'<span class="source-note">仅文献信息</span>':''}</div><h4>${escapeHTML(paper.title)}</h4><p class="source-meta">${escapeHTML(paper.author||paper.authors||'作者待核验')} · ${escapeHTML(paper.status||'核验状态未知')}</p></div></div><div class="source-excerpt"><span>${local?(row.doc.kind==='pdf'&&row.page?'原文 · 第 '+row.page+' 页':row.doc.kind==='example'?'阅读笔记命中':'已导入内容'):'已收录摘要线索'}</span><p>${highlightText(row.excerpt,query)}</p></div><div class="source-result-actions">${local?`<button type="button" class="text-button" data-action="view-document" data-doc="${row.doc.id}" data-page="${row.page||1}">查看命中位置</button>`:`<button type="button" class="text-button" data-action="save-source" data-paper-id="${paper.id}" ${saved?'disabled':''}>${saved?'已存入知识库':'存入知识库'}</button>`}<details><summary>研究设计、测量与依据边界</summary><p><b>研究设计：</b>${escapeHTML(paper.design||'尚未核验')}</p><p><b>概念与测量：</b>${escapeHTML(paper.measurement||'尚未核验')}</p><p><b>适用边界：</b>${escapeHTML(paper.boundary||'内容尚未做学术核验。')}</p>${paper.url?`<a href="${escapeHTML(paper.url)}" target="_blank" rel="noopener noreferrer">打开论文来源 ↗</a>`:''}</details></div></article>`;
}
function runUnifiedQuery(form){
  const query=String(new FormData(form).get('query')||'').trim(),id=state.focus||'global';
  state.queries[id]=query;state.literatureView='papers';state.artifact='papers';state.step='literature';closeKnowledge();render();
  const results=retrieveSources(query,state.searchScope||'all');
  logEvent('联合检索',scopeNames[state.searchScope||'all']+'；'+query+'；'+results.length+' 条结果',state.focus);
  addMessage('user',scopeNames[state.searchScope||'all']+'：'+(query||'全部资料'));
  addMessage('assistant','找到 '+results.length+' 条资料。知识库结果可以查看命中片段；参考条目来自本机收录资料。纳入参考后，相关方向的判断版本会更新。');
}
function newLibraryDoc(title,kind='text'){
  return {id:'kb_'+uid(),title,filename:title,author:'',kind,status:'reading',pages:[],totalPages:0,size:0,at:new Date().toISOString(),collection:'unfiled',trashed:false,url:'',doi:'',error:''};
}
async function saveLibrary(){
  state.libraryDocs=knowledgeStore.docs;
  if(!knowledgeStore.db)return;
  try{await new Promise((resolve,reject)=>{const tx=knowledgeStore.db.transaction('papers','readwrite'),store=tx.objectStore('papers');for(const doc of knowledgeStore.docs)store.put({...doc,fileBlob:knowledgeStore.files.get(doc.id)||null});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});knowledgeStore.storage='ready';}
  catch{knowledgeStore.storage='memory';toast('本机保存未完成，请导出记录备份');}
  renderLibraryChrome();
}
async function initKnowledge(){
  if(!window.indexedDB){knowledgeStore.storage='memory';renderLibraryChrome();return;}
  try{
    knowledgeStore.db=await new Promise((resolve,reject)=>{const request=indexedDB.open('wenjing-paper-library',1);request.onupgradeneeded=()=>request.result.createObjectStore('papers',{keyPath:'id'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('blocked'));});
    const records=await new Promise((resolve,reject)=>{const request=knowledgeStore.db.transaction('papers').objectStore('papers').getAll();request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    const docs=records.map(record=>{if(record.fileBlob)knowledgeStore.files.set(record.id,record.fileBlob);const {fileBlob,...doc}=record;return doc;});
    const recovered=validLibraryDocs(docs);knowledgeStore.docs=[...new Map([...recovered,...knowledgeStore.docs].map(doc=>[doc.id,doc])).values()];knowledgeStore.storage='ready';syncLibrary();
  }catch{knowledgeStore.storage='memory';renderLibraryChrome();}
}
async function adoptLibrary(docs){knowledgeStore.docs=validLibraryDocs([...new Map([...knowledgeStore.docs,...docs].map(doc=>[doc.id,doc])).values()]);syncLibrary();await saveLibrary();}
async function loadPDFEngine(){
  if(!pdfEnginePromise)pdfEnginePromise=(async()=>{const engine=await import('data:text/javascript;base64,'+$('#pdf-engine').textContent.trim());const worker=atob($('#pdf-worker').textContent.trim());engine.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([worker],{type:'text/javascript'}));return engine;})();
  return pdfEnginePromise;
}
async function addPaperFiles(fileList){
  if(knowledgeStore.busy){toast('当前论文仍在处理，请稍候');return;}
  const files=Array.from(fileList).slice(0,10);if(!files.length)return;
  openKnowledge();knowledgeStore.busy=true;let added=0;
  for(const [index,file] of files.entries()){
    if(knowledgeStore.docs.length>=50){toast('知识库最多保留 50 个文件条目（含回收站），请先导出备份');break;}
    if(!/\.(pdf|txt|md)$/i.test(file.name)){toast(file.name+'：请选择 PDF、TXT 或 Markdown');continue;}
    if(file.size>20*1024*1024){toast(file.name+' 超过 20 MB，未导入');continue;}
    knowledgeStore.progress='正在读取 '+(index+1)+' / '+files.length+' · '+file.name;renderLibrary();
    const doc=newLibraryDoc(file.name.replace(/\.[^.]+$/,''),/\.pdf$/i.test(file.name)?'pdf':'text');doc.filename=file.name;doc.size=file.size;
    try{
      const buffer=await file.arrayBuffer();const hash=window.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))).map(value=>value.toString(16).padStart(2,'0')).join(''):file.name+'_'+file.size+'_'+file.lastModified;
      const duplicate=knowledgeStore.docs.find(value=>value.fingerprint===hash);
      if(duplicate){if(duplicate.trashed){duplicate.trashed=false;toast('已恢复 '+duplicate.title);}else toast('这份文件已在知识库中，未重复导入');continue;}
      doc.fingerprint=hash;knowledgeStore.docs.unshift(doc);knowledgeStore.files.set(doc.id,file);syncLibrary();
      if(doc.kind==='pdf'){
        const engine=await loadPDFEngine(),loading=engine.getDocument({data:new Uint8Array(buffer),isEvalSupported:false,useSystemFonts:true,disableFontFace:true,useWorkerFetch:false});
        const pdf=await loading.promise;
        try{
          doc.totalPages=pdf.numPages;
          const meta=await pdf.getMetadata().catch(()=>null);const title=meta?.info?.Title;
          if(typeof title==='string'&&title.trim()&&!/^(untitled|document)$/i.test(title.trim())&&title.length<500)doc.title=title.trim();
          if(typeof meta?.info?.Author==='string')doc.author=meta.info.Author.slice(0,400);
          let textSize=0;
          for(let page=1;page<=Math.min(pdf.numPages,150);page++){
            knowledgeStore.progress=file.name+' · 正在提取第 '+page+' / '+pdf.numPages+' 页';if(page===1||page%5===0)renderLibrary();
            const source=await pdf.getPage(page),content=await source.getTextContent();
            const text=content.items.map(item=>(item.str||'')+(item.hasEOL?'\n':' ')).join('').replace(/[ \t]+/g,' ').trim();
            doc.pages.push({number:page,text});textSize+=text.length;source.cleanup();if(textSize>800000)break;
          }
          doc.status=doc.pages.some(page=>page.text.trim().length>15)?(doc.pages.length<pdf.numPages?'partial':'indexed'):'needs-text';
          if(doc.status==='needs-text')doc.error='未提取到可检索的正文。这可能是扫描件；当前未连接 OCR，请使用含文字层的 PDF。';
        }finally{await pdf.destroy();}
      }else{
        const text=new TextDecoder().decode(buffer).replace(/\u0000/g,'').slice(0,800000);
        doc.totalPages=1;doc.pages=[{number:1,text}];doc.status=text.trim()?'indexed':'needs-text';
      }
      if(knowledgeStore.docs.reduce((n,d)=>n+d.pages.reduce((v,page)=>v+page.text.length,0),0)>12000000){doc.pages=[];throw new Error('capacity');}
      doc.doi=doc.pages.slice(0,3).map(page=>page.text).join(' ').match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i)?.[0]||'';added++;
      logEvent('论文入库',doc.title+'；'+kbStatus(doc)+'；'+doc.pages.length+' 页',null);
    }catch(error){
      doc.status='failed';doc.error=error?.name==='PasswordException'?'文件需要密码，尚未提取正文。请导入可读取的版本。':'无法读取这份文件，请检查格式或换用含文字层的 PDF。';
      if(!knowledgeStore.docs.some(value=>value.id===doc.id))knowledgeStore.docs.unshift(doc);
    }
    await saveLibrary();syncLibrary();
  }
  knowledgeStore.busy=false;knowledgeStore.progress='';await saveLibrary();syncLibrary();renderLibrary();toast(added?'已导入 '+added+' 份资料':'文件处理完成，请查看各条目的状态');
}
function seedLibrary(){
  if(knowledgeStore.docs.length>47){toast('知识库容量已满，请先导出备份');return;}
  const ids=DATA.ideas.filter(idea=>[1,3,5].includes(idea.id)).map(idea=>idea.literature.paperIds[0]);
  for(const id of ids){const paper=DATA.papers.find(value=>value.id===id);if(knowledgeStore.docs.some(doc=>(doc.id==='kb_example_'+id||doc.linkedPaperId===id)&&!doc.trashed))continue;
    const doc=newLibraryDoc(paper.title,'example');doc.id='kb_example_'+id;doc.author=paper.author||'';doc.filename='参考阅读笔记';doc.status='indexed';doc.totalPages=1;doc.collection='methods';doc.url=paper.url||'';doc.linkedPaperId=id;doc.pages=[{number:1,text:'【阅读笔记，非论文原文】\n'+paper.summary+'\n适用边界：'+paper.boundary}];doc.size=new Blob([doc.pages[0].text]).size;knowledgeStore.docs.push(doc);
  }
  logEvent('载入知识库示例','仅加入明确标注的阅读笔记，不是论文全文',null);syncLibrary();saveLibrary();toast('已加入 3 条阅读笔记');
}
function saveNetworkSource(id){
  if(knowledgeStore.docs.length>=50){toast('知识库容量已满，请先导出备份');return;}
  const paper=DATA.papers.find(value=>value.id===id);if(!paper)return;
  if(knowledgeStore.docs.some(doc=>doc.linkedPaperId===id&&!doc.trashed)){toast('这篇文献已经在知识库中');return;}
  const doc=newLibraryDoc(paper.title,'reference');doc.filename='参考文献信息';doc.author=paper.author||'';doc.url=paper.url||'';doc.status='reference';doc.linkedPaperId=id;doc.pages=[{number:1,text:paper.summary||'暂无摘要'}];doc.size=new Blob([doc.pages[0].text]).size;
  knowledgeStore.docs.unshift(doc);syncLibrary();saveLibrary();logEvent('保存文献线索',paper.title+'；仅文献信息，未取得全文',null);toast('已存入知识库；当前只有文献信息');
}
function viewDocument(id,pageNumber=1){
  const doc=knowledgeStore.docs.find(value=>value.id===id);if(!doc)return;
  const page=doc.pages.find(value=>value.number===Number(pageNumber))||doc.pages[0];
  openModal('论文内容',`<div class="document-reader"><div class="reader-heading"><span class="source-tag library">知识库</span><span class="source-note">${kbStatus(doc)}${doc.kind==='example'?' · 阅读笔记，非原文':''}</span><h3>${escapeHTML(doc.title)}</h3><p>${escapeHTML(doc.author||doc.filename)}</p></div><div class="reader-toolbar"><label for="document-page">查看位置</label><select id="document-page" data-doc="${doc.id}">${doc.pages.length?doc.pages.map(value=>`<option value="${value.number}" ${value.number===page?.number?'selected':''}>${doc.kind==='pdf'?'第 '+value.number+' 页':'内容'}</option>`).join(''):'<option value="1">暂无正文</option>'}</select><span>${doc.status==='partial'?'已提取 '+doc.pages.length+' / '+doc.totalPages+' 页':''}</span></div>${doc.error?'<p class="notice">'+escapeHTML(doc.error)+'</p>':''}<div class="reader-text">${page?escapeHTML(page.text):'暂无可读取的正文。'} </div><div class="reader-footer"><label for="document-collection">归入</label><select id="document-collection" data-doc="${doc.id}">${Object.entries(collectionNames).map(([key,label])=>`<option value="${key}" ${doc.collection===key?'selected':''}>${label}</option>`).join('')}</select>${knowledgeStore.files.has(id)?`<button type="button" class="secondary" data-action="open-original" data-doc="${id}" data-page="${page?.number||1}">打开原文件 ↗</button>`:doc.url?`<a href="${escapeHTML(doc.url)}" target="_blank" rel="noopener noreferrer">查看公开来源 ↗</a>`:''}</div><p class="quiet-note">文字从文件中提取，可能存在断行或顺序偏差；引用前请核对原文件。导出的 JSON 保留文字，不包含 PDF 附件。</p></div>`);
}
function handleLibraryAction(action,target){
  const docId=target.dataset.doc,id=target.dataset.paperId;
  const handlers={
    'library-all':()=>{knowledgeStore.filter='all';knowledgeStore.query='';renderLibrary();},'open-library':openKnowledge,'close-library':closeKnowledge,'upload-papers':()=>{if(knowledgeStore.busy){toast('请等待当前文件处理完成');return;}$('#paper-files').click();},
    'seed-library':seedLibrary,'view-document':()=>viewDocument(docId,Number(target.dataset.page)||1),'save-source':()=>saveNetworkSource(id),
    'trash-document':()=>{const doc=knowledgeStore.docs.find(value=>value.id===docId);if(!doc)return;doc.trashed=true;syncLibrary();saveLibrary();toast('已移入回收站，可随时恢复');},
    'restore-document':()=>{const doc=knowledgeStore.docs.find(value=>value.id===docId);if(!doc)return;doc.trashed=false;syncLibrary();saveLibrary();toast('已恢复论文');},
    'search-library-web':()=>{closeKnowledge();state.searchScope='all';openArtifact('papers');},
    'clear-source-query':()=>{state.queries[state.focus||'global']='';state.showAllPapers=true;render();},
    'open-original':()=>{const blob=knowledgeStore.files.get(docId);if(!blob)return;const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url+(blob.type==='application/pdf'?'#page='+(Number(target.dataset.page)||1):'');anchor.target='_blank';anchor.rel='noopener';document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
  };if(!handlers[action])return false;handlers[action]();return true;
}
document.addEventListener('click',event=>{
  const target=event.target.closest('[data-action],[data-library-filter],[data-search-scope]');if(!target)return;
  if(target.dataset.libraryFilter){knowledgeStore.filter=target.dataset.libraryFilter;renderLibrary();return;}
  if(target.dataset.searchScope){state.searchScope=target.dataset.searchScope;state.literatureView='papers';render();return;}
  handleLibraryAction(target.dataset.action,target);
});
document.addEventListener('change',event=>{
  if(event.target.id==='paper-files'){addPaperFiles(event.target.files);event.target.value='';}
  if(event.target.id==='document-page')viewDocument(event.target.dataset.doc,Number(event.target.value));
  if(event.target.id==='document-collection'){const doc=knowledgeStore.docs.find(value=>value.id===event.target.dataset.doc);if(doc&&collectionNames[event.target.value]){doc.collection=event.target.value;saveLibrary();syncLibrary();}}
});
document.addEventListener('submit',event=>{
  if(event.target.id==='library-search-form'){event.preventDefault();knowledgeStore.query=String(new FormData(event.target).get('query')||'').trim();renderLibrary();}
});
/* 文件拖放采用明确的文件类型判断，嵌套区域以计数保持状态。参考 prompt-kit 的附件交互模式，原生实现。 */
let paperDragDepth=0;
document.addEventListener('dragenter',event=>{if(!Array.from(event.dataTransfer?.types||[]).includes('Files'))return;event.preventDefault();paperDragDepth++;$('#paper-drop-overlay').hidden=false;});
document.addEventListener('dragover',event=>{if(Array.from(event.dataTransfer?.types||[]).includes('Files'))event.preventDefault();});
document.addEventListener('dragleave',event=>{if(paperDragDepth){event.preventDefault();paperDragDepth=Math.max(0,paperDragDepth-1);if(!paperDragDepth)$('#paper-drop-overlay').hidden=true;}});
document.addEventListener('drop',event=>{if(!event.dataTransfer?.files?.length)return;event.preventDefault();paperDragDepth=0;$('#paper-drop-overlay').hidden=true;addPaperFiles(event.dataTransfer.files);});
resetApp(true);
initKnowledge();
