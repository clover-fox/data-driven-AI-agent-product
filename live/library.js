function normalizeReferenceNote(doc){
  if(doc.kind!=='example'||!/^kb_example_/.test(doc.id))return doc;
  return {...doc,filename:doc.filename==='示例阅读笔记'?'参考阅读笔记':doc.filename,pages:doc.pages.map(p=>({...p,text:p.text.replace(/^【\u6f14\u793a笔记，不是论文原文】/,'【阅读笔记，非论文原文】')}))};
}
'use strict';
const liveLibrary={docs:[],db:null,storage:'loading',open:false,filter:'all',query:'',selected:new Set(),busy:false,progress:'',tags:[]};
const kbCollections={unfiled:'未整理',methods:'方法与测量',theory:'理论与机制'};
try{liveLibrary.tags=JSON.parse(localStorage.getItem('qiyuan.library.tags.v1')||'[]').filter(x=>typeof x==='string'&&x.length<=40).slice(0,100);}catch{}
function kbNotice(text){notice(text);}
function kbTags(){return [...new Set([...liveLibrary.tags,...liveLibrary.docs.flatMap(d=>d.tags||[])])].sort((a,b)=>a.localeCompare(b,'zh-CN'));}
function kbStatus(doc){return doc.kind==='example'?'阅读笔记 · 非论文原文':({indexed:'可检索',partial:'部分提取',reading:'正在提取',failed:'读取失败','needs-text':'需文字版 / OCR',reference:'仅文献信息'})[doc.status]||'待核对';}
function kbCount(){const count=liveLibrary.docs.filter(d=>!d.trashed).length;$('#kb-count').textContent=count;$('#open-library').setAttribute('aria-label','我的知识库，'+count+'份资料');}
async function persistLibrary(changed=liveLibrary.docs){
  try{localStorage.setItem('qiyuan.library.tags.v1',JSON.stringify(liveLibrary.tags));}catch{}
  if(liveLibrary.db)try{await new Promise((resolve,reject)=>{const tx=liveLibrary.db.transaction('papers','readwrite');for(const doc of changed)tx.objectStore('papers').put(doc);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});liveLibrary.storage='ready';}catch{liveLibrary.storage='memory';kbNotice('本机保存未完成，请导出资料备份。');}
  kbCount();if(liveLibrary.open)renderLiveLibrary();
}
async function initLiveLibrary(){
  try{
    liveLibrary.db=await new Promise((resolve,reject)=>{const request=indexedDB.open('wenjing-paper-library',1);request.onupgradeneeded=()=>request.result.createObjectStore('papers',{keyPath:'id'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('blocked'));});
    liveLibrary.docs=await new Promise((resolve,reject)=>{const request=liveLibrary.db.transaction('papers').objectStore('papers').getAll();request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    liveLibrary.docs=liveLibrary.docs.map(d=>normalizeReferenceNote({...d,tags:Array.isArray(d.tags)?d.tags.filter(t=>typeof t==='string').slice(0,30):[]}));liveLibrary.storage='ready';
  }catch{liveLibrary.storage='memory';}
  kbCount();if(liveLibrary.open)renderLiveLibrary();
}
function openLiveLibrary(){liveLibrary.open=true;liveLibrary.panelWasOpen=!$('#materials').hidden;document.body.classList.add('library-open');$('#live-library').hidden=false;renderLiveLibrary();}
function closeLiveLibrary(){liveLibrary.open=false;document.body.classList.remove('library-open');$('#live-library').hidden=true;}
function kbView(){
  const tokens=liveLibrary.query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return liveLibrary.docs.filter(d=>liveLibrary.filter==='trash'?d.trashed:!d.trashed&&(liveLibrary.filter==='all'||liveLibrary.filter===d.collection||liveLibrary.filter.startsWith('tag:')&&d.tags?.includes(liveLibrary.filter.slice(4)))).filter(d=>!tokens.length||tokens.every(q=>(d.title+' '+d.author+' '+(d.tags||[]).join(' ')+' '+d.pages.map(p=>p.text).join(' ')).toLocaleLowerCase().includes(q))).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
}
function renderLiveLibrary(){
  const view=kbView(),selected=[...liveLibrary.selected],all=liveLibrary.docs,tags=kbTags(),trash=liveLibrary.filter==='trash';
  const filters=[['all','全部论文'],...Object.entries(kbCollections),['trash','回收站']];
  const count=filter=>all.filter(d=>filter==='trash'?d.trashed:!d.trashed&&(filter==='all'||d.collection===filter)).length;
  const label=liveLibrary.filter.startsWith('tag:')?'标签 · '+liveLibrary.filter.slice(4):filters.find(([key])=>key===liveLibrary.filter)?.[1]||'全部论文';
  $('#live-library').innerHTML=`<aside class="kb-sidebar"><span class="kb-caption">个人资料</span>${filters.map(([key,name])=>`<button data-kb-filter="${key}" class="${liveLibrary.filter===key?'active':''}">${name}<small>${count(key)}</small></button>`).join('')}<div class="kb-tag-heading"><span>标签</span><button data-kb="new-tag" aria-label="新建标签">＋</button></div>${tags.length?tags.map(t=>`<button data-kb-filter="tag:${esc(t)}" class="${liveLibrary.filter==='tag:'+t?'active':''}"><span># ${esc(t)}</span><small>${all.filter(d=>!d.trashed&&d.tags?.includes(t)).length}</small></button>`).join(''):'<p class="kb-quiet">创建你自己的研究标签</p>'}<p class="kb-sidebar-note">论文保存在这台设备。<br>只有加入讨论的内容才交给模型。</p><button data-kb="import">导入旧版本记录</button><button data-kb="export">导出知识库</button></aside><div class="kb-main"><div class="kb-heading"><div><span class="eyebrow">LIBRARY</span><h1>我的知识库 <small>${count('all')}</small></h1><p>积累读过的论文，让下一次研究从已有知识开始。</p></div><div class="kb-heading-actions"><button data-kb="back">返回研究</button><button data-kb="link">读取链接</button><button data-kb="upload" class="primary" ${liveLibrary.busy?'disabled':''}>上传论文</button></div></div><div class="kb-searchbar"><form id="kb-search-form"><label class="sr-only" for="kb-query">搜索知识库</label><input id="kb-query" type="search" value="${esc(liveLibrary.query)}" placeholder="搜索标题、作者、标签或正文关键词"><button type="submit">搜索</button></form><span>${liveLibrary.storage==='ready'?'已保存到本机':liveLibrary.storage==='loading'?'正在读取本机知识库':'仅本次可用 · 请导出备份'}</span></div><div class="kb-drop" id="kb-drop"><span class="kb-upload-symbol">↥</span><div><strong>${liveLibrary.busy?esc(liveLibrary.progress):'拖入论文，或选择文件'}</strong><p>PDF、TXT、Markdown、字段说明 CSV · 支持多文件 · 每份最多20 MB · 在本机提取文字</p></div><button data-kb="upload" ${liveLibrary.busy?'disabled':''}>选择文件</button></div>${selected.length?`<div class="kb-batch"><strong>已选 ${selected.length} 份</strong>${trash?'<button data-kb="restore-selected">恢复资料</button>':'<button data-kb="attach-selected" class="primary">加入本次讨论</button><button data-kb="tag-selected">添加标签</button><label>归类 <select id="kb-collection"><option value="">选择分类…</option>'+Object.entries(kbCollections).map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join('')+'</select></label><button data-kb="trash-selected">移入回收站</button>'}<button data-kb="clear-selection">取消选择</button></div>`:''}<div class="kb-list-heading"><label><input id="kb-select-all" type="checkbox" ${view.length&&view.every(d=>liveLibrary.selected.has(d.id))?'checked':''}> ${esc(label)} · ${view.length}</label><button data-kb="search-public">检索公开资料 →</button></div><ul class="kb-list">${view.map(doc=>kbRow(doc)).join('')||`<li class="kb-empty"><h2>${liveLibrary.query?'没有找到匹配资料':trash?'回收站为空':'把真正读过的资料放在这里'}</h2><p>${liveLibrary.query?'试试更短的词，或切换标签与分类。':'上传文件或读取公开链接，再选中需要的资料加入讨论。'}</p></li>`}</ul><p class="kb-footer-note">多选只控制接下来的操作。入库不等于已阅读，加入讨论也不等于论文依据已经充分。</p></div>`;
}
function kbRow(doc){
  const q=liveLibrary.query.toLowerCase(),hit=q?doc.pages.find(p=>p.text.toLowerCase().includes(q)):null;
  const start=hit?Math.max(0,hit.text.toLowerCase().indexOf(q)-50):0;
  return `<li class="kb-row"><input type="checkbox" data-kb-select="${esc(doc.id)}" aria-label="选择 ${esc(doc.title)}" ${liveLibrary.selected.has(doc.id)?'checked':''}><span class="kb-file-icon">${doc.sourceType==='link'?'LINK':doc.kind==='pdf'?'PDF':'TXT'}</span><div class="kb-doc-main"><button class="kb-doc-title" data-kb-view="${esc(doc.id)}">${esc(doc.title)}</button><p>${esc(doc.author||doc.filename)} · ${doc.totalPages||doc.pages.length}页 · ${kbCollections[doc.collection]||'未整理'}</p><div class="kb-doc-tags">${(doc.tags||[]).map(t=>`<button data-kb-filter="tag:${esc(t)}"># ${esc(t)}</button>`).join('')}<button data-kb-tag="${esc(doc.id)}">${doc.tags?.length?'编辑标签':'＋ 标签'}</button></div>${hit?'<div class="kb-excerpt">第 '+hit.number+' 页 · '+esc(hit.text.slice(start,start+200))+'</div>':''}</div><span class="kb-document-status">${kbStatus(doc)}</span><small class="kb-size">${doc.size>1048576?(doc.size/1048576).toFixed(1)+' MB':Math.max(1,Math.round((doc.size||0)/1024))+' KB'}</small><button class="kb-row-action" data-kb-${doc.trashed?'restore':'trash'}="${esc(doc.id)}">${doc.trashed?'恢复':'移出'}</button></li>`;
}
async function kbStoreDocument(doc){
  await libraryReady;
  const duplicate=liveLibrary.docs.find(d=>doc.fingerprint&&d.fingerprint===doc.fingerprint||doc.url&&d.url===doc.url);
  if(duplicate){
    if(doc.url&&doc.url===duplicate.url&&['indexed','partial'].includes(doc.status)&&JSON.stringify(doc.pages)!==JSON.stringify(duplicate.pages)){
      const updated={...doc,id:duplicate.id,tags:duplicate.tags||[],collection:duplicate.collection||'unfiled',trashed:false,revision:(duplicate.revision||1)+1};
      liveLibrary.docs.splice(liveLibrary.docs.indexOf(duplicate),1,updated);invalidateLibrarySources([duplicate.id]);await persistLibrary([updated]);return updated;
    }
    if(duplicate.trashed){duplicate.trashed=false;await persistLibrary([duplicate]);}return duplicate;
  }
  if(liveLibrary.docs.length>=50)throw new Error('知识库最多保留50份资料（含回收站），请先导出备份。');
  const size=liveLibrary.docs.reduce((n,d)=>n+d.pages.reduce((n,p)=>n+p.text.length,0),0)+doc.pages.reduce((n,p)=>n+p.text.length,0);if(size>12000000)throw new Error('知识库文字已达上限，请先导出备份。');
  liveLibrary.docs.unshift(doc);await persistLibrary([doc]);return doc;
}
async function importLiveFiles(files){
  await libraryReady;if(liveLibrary.busy)return kbNotice('请等当前文件处理完成。');liveLibrary.busy=true;
  let added=0;
  try{for(const file of [...files].slice(0,10)){
    liveLibrary.progress='正在本机读取 '+file.name;if(liveLibrary.open)renderLiveLibrary();
    try{const doc=await LiveDocuments.parse(file,text=>{liveLibrary.progress=text;if(liveLibrary.open)renderLiveLibrary();});const stored=await kbStoreDocument(doc);liveLibrary.selected.add(stored.id);added++;}catch(error){kbNotice(error.message);}
  }}finally{liveLibrary.busy=false;liveLibrary.progress='';if(liveLibrary.open)renderLiveLibrary();if(added)kbNotice('已入库 '+added+' 份资料。可多选后加入讨论，或先检查读取状态。');}
}
function attachLibraryDocuments(ids){
  if(running)return kbNotice('请等当前回复结束后再调整讨论资料。');
  const docs=ids.map(docId=>liveLibrary.docs.find(d=>d.id===docId)).filter(d=>d&&!d.trashed),newDocs=docs.filter(d=>!current.sources.some(s=>s.libraryId===d.id));
  if(current.sources.length+newDocs.length>8)return kbNotice('本次讨论最多加入8份资料，请减少选择或移除已有附件。');
  if(docs.some(d=>!['indexed','partial','reference'].includes(d.status)))return kbNotice('所选资料中有尚未读出文字的文件，请取消选择后再加入。');
  for(const doc of newDocs)current.sources.push(LiveDocuments.source(doc));save();renderSources();closeLiveLibrary();kbNotice('已加入本次讨论；你发送下一条消息时才交给模型。');
}
function invalidateLibrarySources(ids){
  for(const session of sessions){const sourceIds=session.sources.filter(s=>ids.includes(s.libraryId)).map(s=>s.id);session.sources=session.sources.filter(s=>!ids.includes(s.libraryId));for(const a of session.materials)if(a.evidence?.some(e=>sourceIds.includes(e.sourceId))||sourceIds.some(id=>a.body.includes(id))){a.stale=true;for(const e of a.evidence||[])if(sourceIds.includes(e.sourceId))e.verified=false;}}
  save();renderSources();renderMaterials();
}
async function trashLibrary(ids,restore=false){
  if(running)return kbNotice('请等当前回复结束后再移出资料。');const docs=liveLibrary.docs.filter(d=>ids.includes(d.id));for(const doc of docs)doc.trashed=!restore;if(!restore)invalidateLibrarySources(ids);liveLibrary.selected.clear();await persistLibrary(docs);kbNotice(restore?'资料已恢复到知识库。':'已移入回收站；相关讨论附件已移除，依赖它的材料需复核。');
}
function kbDialog(title,body){const d=document.createElement('dialog');d.className='kb-dialog';d.innerHTML='<form method="dialog"><button class="dialog-close" aria-label="关闭">×</button></form><h2>'+esc(title)+'</h2>'+body;document.body.append(d);d.onclose=()=>d.remove();d.showModal();return d;}
function editLibraryTags(ids){
  const docs=liveLibrary.docs.filter(d=>ids.includes(d.id)),single=docs.length===1;
  const d=kbDialog(docs.length?'为 '+docs.length+' 份资料'+(single?'编辑':'添加')+'标签':'新建标签',`<p>标签可以跨分类使用，例如“心理预算”“待精读”“方法可迁移”。${docs.length>1?'批量操作会追加标签，已有标签保留。':''}</p><form id="kb-tag-form"><div class="kb-tag-options">${kbTags().map(t=>`<label><input type="checkbox" name="tags" value="${esc(t)}" ${single&&docs[0].tags?.includes(t)?'checked':''}> ${esc(t)}</label>`).join('')}</div><label for="kb-new-tag">新建标签</label><input id="kb-new-tag" maxlength="40" placeholder="输入一个标签名称"><button class="primary" type="submit">${docs.length?'保存标签':'创建标签'}</button></form>`);
  d.querySelector('form#kb-tag-form').onsubmit=async event=>{event.preventDefault();const tag=d.querySelector('#kb-new-tag').value.trim();if(tag.length>40)return;if(tag&&!liveLibrary.tags.includes(tag))liveLibrary.tags.push(tag);const chosen=[...new FormData(event.target).getAll('tags'),...(tag?[tag]:[])];for(const doc of docs)doc.tags=single?[...new Set(chosen)]:[...new Set([...(doc.tags||[]),...chosen])];await persistLibrary(docs);d.close();};
}
function viewLibraryDocument(docId,pageNumber=1){
  const doc=liveLibrary.docs.find(d=>d.id===docId);if(!doc)return;const page=doc.pages.find(p=>p.number===pageNumber)||doc.pages[0];
  const d=kbDialog(doc.title,`<p class="kb-reader-meta">${esc(doc.author||doc.filename)} · ${kbStatus(doc)}${doc.sourceType==='link'?' · '+esc(doc.url):''}</p><div class="kb-reader-toolbar"><label>查看位置 <select id="kb-reader-page">${doc.pages.map(p=>`<option value="${p.number}" ${page?.number===p.number?'selected':''}>第 ${p.number} 页</option>`).join('')||'<option>暂无正文</option>'}</select></label><button id="kb-reader-tags">编辑标签</button>${!doc.trashed?'<button id="kb-reader-attach">加入本次讨论</button>':''}${doc.fileBlob?'<button id="kb-reader-original">打开原文件 ↗</button>':''}</div>${doc.error?'<p class="review-warning">'+esc(doc.error)+'</p>':''}<pre class="source-text" id="kb-reader-text">${esc(page?.text||'没有可读取的正文。')}</pre><p class="kb-reader-note">文字提取可能有断行或顺序误差，引用前请对照原始资料核实。${doc.status==='partial'?'本次只提取了部分内容。':''}</p>`);
  d.querySelector('#kb-reader-page').onchange=event=>{d.querySelector('#kb-reader-text').textContent=doc.pages.find(p=>p.number===Number(event.target.value))?.text||'';};
  d.querySelector('#kb-reader-tags').onclick=()=>{d.close();editLibraryTags([docId]);};
  const attach=d.querySelector('#kb-reader-attach');if(attach)attach.onclick=()=>{attachLibraryDocuments([docId]);d.close();};
  const original=d.querySelector('#kb-reader-original');if(original)original.onclick=()=>{const url=URL.createObjectURL(doc.fileBlob),a=document.createElement('a');a.href=url+(doc.kind==='pdf'?'#page='+d.querySelector('#kb-reader-page').value:'');a.target='_blank';a.rel='noopener';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);};
}
function openLibraryLink(){
  const d=kbDialog('读取公开链接','<p>输入论文或网页的公开链接。服务只访问该网址及其跳转页面，不发送对话或已有论文。需要登录、付费或脚本渲染的正文可能无法读取。</p><form id="kb-link-form"><label for="kb-link-url">公开页面或 PDF 链接</label><input type="url" id="kb-link-url" placeholder="https://…" required maxlength="2048"><button type="submit" class="primary">读取并存入知识库</button><p id="kb-link-status" role="status"></p></form>');
  d.querySelector('#kb-link-form').onsubmit=async event=>{
    event.preventDefault();const button=event.target.querySelector('button'),status=d.querySelector('#kb-link-status'),controller=new AbortController();d.addEventListener('close',()=>controller.abort(),{once:true});button.disabled=true;status.textContent='正在读取公开页面…';
    try{const response=await fetch('/api/read-link',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json','X-Workspace-Token':connection.token},body:JSON.stringify({url:d.querySelector('#kb-link-url').value.trim()})});const result=await response.json();if(!response.ok)throw new Error(result.error||'读取失败。');let doc;
      if(result.kind==='pdf'){status.textContent='已取得PDF，正在本机提取文字…';const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));doc=await LiveDocuments.parse(new File([bytes],/\.pdf$/i.test(result.filename)?result.filename:result.filename+'.pdf',{type:'application/pdf'}),text=>status.textContent=text);doc.url=result.url;doc.sourceType='link';}
      else doc={id:'kb_'+id(),title:result.title,filename:result.url,author:'',kind:'text',status:result.partial?'partial':'indexed',pages:[{number:1,text:result.text}],totalPages:1,size:new Blob([result.text]).size,at:result.fetchedAt,collection:'unfiled',trashed:false,url:result.url,doi:'',error:result.note||'',tags:[],sourceType:'link',fileBlob:null};
      if(controller.signal.aborted)return;const stored=await kbStoreDocument(doc);liveLibrary.selected.add(stored.id);d.close();renderLiveLibrary();kbNotice('已存入知识库，请核对正文后加入讨论。');
    }catch(error){if(error.name!=='AbortError')status.textContent=error.message;}finally{button.disabled=false;}
  };
}
async function addCatalogueResultToLibrary(item){
  const text=`${item.title}\n来源：${item.repository}\n日期：${item.date||'未提供'}\n作者：${(item.authors||[]).join('；')||'未提供'}\nDOI：${item.doi||'未提供'}\n许可：${item.license||'未注明'}\n访问条件：${item.access||'未注明'}\n目录描述：${item.description||'未提供'}\n此条只有目录元数据，不包含全文，也未核实数据下载条件。`;
  const doc=await kbStoreDocument({id:'kb_'+id(),title:item.title.slice(0,500),filename:item.title.slice(0,200),author:(item.authors||[]).join('；'),kind:'reference',status:'reference',pages:[{number:1,text}],totalPages:1,size:new Blob([text]).size,at:new Date().toISOString(),collection:'unfiled',trashed:false,url:item.url,doi:item.doi||'',error:'',tags:[],sourceType:'catalogue',fileBlob:null});
  attachLibraryDocuments([doc.id]);return doc;
}
function exportLiveLibrary(){download('问径-知识库.json',JSON.stringify({schemaVersion:1,libraryDocs:liveLibrary.docs.map(({fileBlob,...doc})=>doc)},null,2),'application/json');kbNotice('已导出文字、标签和分类；原PDF附件请另外保留。');}
$('#open-library').onclick=openLiveLibrary;$('#open-library-header').onclick=openLiveLibrary;
$('#kb-files').onchange=event=>{const files=[...event.target.files];event.target.value='';importLiveFiles(files);};
$('#kb-import').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';if(!file)return;
  try{if(file.size>40000000)throw new Error('记录文件超过40 MB。');const payload=JSON.parse(await file.text()),docs=payload.libraryDocs||payload.state?.libraryDocs;if(!Array.isArray(docs)||docs.length>60)throw new Error('没有找到有效的知识库记录。');
    const imports=[];let chars=0;for(const input of docs){if(typeof input?.title!=='string'||input.title.length>500||!Array.isArray(input.pages)||input.pages.length>160||input.pages.some(p=>!Number.isInteger(p.number)||p.number<1||typeof p.text!=='string'))throw new Error('资料内容格式无效。');chars+=input.pages.reduce((n,p)=>n+p.text.length,0);if(chars>12000000)throw new Error('记录文字超过上限。');imports.push({id:typeof input.id==='string'&&/^kb_[\w-]+$/.test(input.id)?input.id:'kb_'+id(),title:input.title,filename:String(input.filename||input.title).slice(0,600),author:String(input.author||'').slice(0,500),kind:['pdf','text','example','reference'].includes(input.kind)?input.kind:'text',status:['indexed','partial','failed','needs-text','reference'].includes(input.status)?input.status:'indexed',pages:input.pages,totalPages:input.totalPages||input.pages.length,size:Number(input.size)||0,at:input.at||new Date().toISOString(),collection:kbCollections[input.collection]?input.collection:'unfiled',trashed:input.trashed===true,url:/^https?:\/\//i.test(input.url||'')?input.url:'',doi:String(input.doi||''),error:String(input.error||''),tags:Array.isArray(input.tags)?input.tags.filter(t=>typeof t==='string'&&t.length<=40).slice(0,30):[],fingerprint:String(input.fingerprint||''),fileBlob:null});}
    for(const doc of imports)if(!liveLibrary.docs.some(d=>d.id===doc.id))await kbStoreDocument(doc);kbNotice('已合并知识库记录；JSON没有原PDF附件。');
  }catch(error){kbNotice(error.message);}
};
document.addEventListener('submit',event=>{if(event.target.id==='kb-search-form'){event.preventDefault();liveLibrary.query=$('#kb-query').value.trim();liveLibrary.selected.clear();renderLiveLibrary();}});
document.addEventListener('change',async event=>{
  if(event.target.dataset.kbSelect){const key=event.target.dataset.kbSelect;event.target.checked?liveLibrary.selected.add(key):liveLibrary.selected.delete(key);renderLiveLibrary();}
  if(event.target.id==='kb-select-all'){for(const doc of kbView())event.target.checked?liveLibrary.selected.add(doc.id):liveLibrary.selected.delete(doc.id);renderLiveLibrary();}
  if(event.target.id==='kb-collection'&&kbCollections[event.target.value]){const docs=liveLibrary.docs.filter(d=>liveLibrary.selected.has(d.id));for(const doc of docs)doc.collection=event.target.value;await persistLibrary(docs);}
});
document.addEventListener('click',async event=>{
  const b=event.target.closest('button');if(!b)return;
  if(b.dataset.kbFilter){liveLibrary.filter=b.dataset.kbFilter;liveLibrary.selected.clear();renderLiveLibrary();}
  if(b.dataset.kbView)viewLibraryDocument(b.dataset.kbView);
  if(b.dataset.kbTag)editLibraryTags([b.dataset.kbTag]);
  if(b.dataset.kbTrash)await trashLibrary([b.dataset.kbTrash]);if(b.dataset.kbRestore)await trashLibrary([b.dataset.kbRestore],true);
  const actions={'back':closeLiveLibrary,'upload':()=>$('#kb-files').click(),'link':openLibraryLink,'new-tag':()=>editLibraryTags([]),'tag-selected':()=>editLibraryTags([...liveLibrary.selected]),'attach-selected':()=>attachLibraryDocuments([...liveLibrary.selected]),'clear-selection':()=>{liveLibrary.selected.clear();renderLiveLibrary();},'trash-selected':()=>trashLibrary([...liveLibrary.selected]),'restore-selected':()=>trashLibrary([...liveLibrary.selected],true),'search-public':()=>$('#search-public').click(),'export':exportLiveLibrary,'import':()=>$('#kb-import').click()};
  if(actions[b.dataset.kb])await actions[b.dataset.kb]();
});
$('#live-library').addEventListener('dragover',event=>{if([...event.dataTransfer.types].includes('Files')){event.preventDefault();$('#kb-drop')?.classList.add('dragging');}});
$('#live-library').addEventListener('dragleave',()=>$('#kb-drop')?.classList.remove('dragging'));
$('#live-library').addEventListener('drop',event=>{event.preventDefault();$('#kb-drop')?.classList.remove('dragging');if(event.dataTransfer.files.length)importLiveFiles(event.dataTransfer.files);});
const libraryReady=initLiveLibrary();
