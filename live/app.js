'use strict';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const md=s=>DOMPurify.sanitize(marked.parse(String(s)),{USE_PROFILES:{html:true},FORBID_TAGS:['img','style','iframe','form','input','button']});
const id=()=>crypto.randomUUID(),storageKey='qiyuan.live.v1';
let sessions=[],current,connection={},running=null,selectedMaterial=null,noticeTimer,editing=false;
function fresh(){return {id:id(),title:'新的研究讨论',messages:[],sources:[],materials:[],draft:'',createdAt:new Date().toISOString()};}
try{const saved=JSON.parse(localStorage.getItem(storageKey));if(saved?.sessions?.length){sessions=saved.sessions;current=sessions.find(s=>s.id===saved.current)||sessions[0];for(const s of sessions)for(const m of s.messages)if(m.pending){m.pending=false;m.error='上次生成已中断。';}}}catch{notice('未能读取浏览器记录，本次将从新讨论开始。');}
if(!current){current=fresh();sessions.push(current);}
function save(){try{localStorage.setItem(storageKey,JSON.stringify({sessions,current:current.id}));}catch{notice('浏览器存储空间不足，请导出讨论备份。');}}
function notice(text){clearTimeout(noticeTimer);$('#notice').textContent=text;noticeTimer=setTimeout(()=>$('#notice').textContent='',4500);}
function renderSidebar(){$('#sessions').innerHTML=[...sessions].reverse().map(s=>`<button data-session="${esc(s.id)}" class="${s===current?'active':''}" title="${esc(s.title)}">${esc(s.title)}</button>`).join('');$('#title').textContent=current.title;}
function renderMessages(){
  $('#welcome').hidden=!!current.messages.length;
  $('#messages').innerHTML=current.messages.map(m=>`<article class="message ${m.role}" data-message="${esc(m.id)}"><div class="label">${m.role==='user'?'你':'✳ 问径'}</div><div class="body">${m.role==='user'?esc(m.content):md(m.content|| (m.pending?'正在回应…':''))}</div>${(m.materialIds||[]).map(materialId=>{const a=current.materials.find(a=>a.id===materialId);if(!a)return '';if(a.kind!=='plan'||current.messages.findLast(item=>item.materialIds?.includes(materialId))?.id!==m.id)return `<button class="material-link" data-material="${esc(a.id)}">▤ ${esc(a.title)} ↗</button>`;return `<div class="plan-card"><strong>${esc(a.title)}</strong><small>${a.adopted?'已采用 · 仍需逐项验证':'计划草案 · 可直接修改'}</small><div class="plan-body">${md(a.body)}</div><div class="actions"><button class="primary" data-adopt="${esc(a.id)}" ${a.adopted||a.stale||running?'disabled':''}>采用计划并继续</button><button data-edit="${esc(a.id)}">修改计划</button></div></div>`;}).join('')}${m.error?`<p class="failure">${esc(m.error)}</p>`:''}${!m.pending?`<div class="message-actions"><button data-copy="${esc(m.id)}">复制</button>${m.role==='assistant'&&m.content?`<button data-save-message="${esc(m.id)}">保存为材料</button>`:''}${m.error?`<button data-retry="${esc(m.id)}">重试本轮</button>`:''}</div>`:''}</article>`).join('');
  $('#branch').disabled=!!running||!current.messages.length;
}
function renderSources(){$('#attachments').innerHTML=current.sources.map(s=>`<span class="attachment"><button data-source="${esc(s.id)}">${esc(s.id)} · ${esc(s.name)}${s.kind==='pdf'?' · '+s.pagesRead+'/'+s.totalPages+'页':''}${s.partial?' · 部分提取':''}</button><button data-remove-source="${esc(s.id)}" aria-label="移除 ${esc(s.name)}" ${running?'disabled':''}>×</button></span>`).join('');}
function renderMaterials(){
  $('#show-materials').hidden=!current.materials.length;$('#material-count').textContent=current.materials.length;
  $('#material-list').innerHTML=current.materials.map(a=>`<button data-material="${esc(a.id)}" class="${a.id===selectedMaterial?'active':''}">${esc(a.title)}</button>`).join('');
  const a=current.materials.find(a=>a.id===selectedMaterial);if(!a){$('#material-view').innerHTML='';return;}
  $('#material-view').innerHTML=`<span class="eyebrow">版本 ${a.revision||1} · ${a.edited?'你已编辑':'待研究者核对'}</span><h2>${esc(a.title)}</h2>${a.stale?'<p class="review-warning">研究条件或引用资料已变化，这份材料需要重新核对。</p>':''}<div class="material-tools">${editing?`<button data-save-edit="${esc(a.id)}">保存修改</button><button id="cancel-edit">取消</button>`:`<button data-edit="${esc(a.id)}">编辑</button><button data-reference="${esc(a.id)}">引用到对话</button><button data-download="${esc(a.id)}">下载</button>`}</div>${editing?`<textarea id="material-editor" aria-label="编辑研究材料">${esc(a.body)}</textarea>`:`<div class="material-body">${md(a.body)}</div>`}${a.evidence?.length?`<section class="evidence"><strong>依据与引用</strong>${a.evidence.map(e=>`<details><summary>${esc(e.claim)} · ${esc(e.sourceId)}</summary><blockquote>${esc(e.quote)}</blockquote><p>${e.verified?'已匹配提供的原文片段；是否足以支持结论仍需判断。':'引文未匹配当前资料，需人工核实。'}</p><button data-source="${esc(e.sourceId)}">查看资料</button></details>`).join('')}</section>`:''}`;
}
function render(){renderSidebar();renderMessages();renderSources();renderMaterials();$('#composer').value=current.draft||'';$('#commands').hidden=!current.draft?.startsWith('/');if(typeof renderResearch==='function')renderResearch();}
function openMaterial(materialId,edit=false){selectedMaterial=materialId;editing=edit;$('#materials').hidden=false;renderMaterials();}
function addMaterial(material,message){
  const old=current.materials.find(a=>a.id===material.id);
  if(!old&&current.materials.length>=20)throw new Error('材料已达20份，请另开讨论。');
  const a={...material,revision:(old?.revision||0)+1,previous:old?{body:old.body,revision:old.revision}:null,stale:false,adopted:false,edited:false};
  if(old)current.materials.splice(current.materials.indexOf(old),1,a);else current.materials.push(a);
  message.materialIds=[...new Set([...(message.materialIds||[]),a.id])];
  selectedMaterial=a.id;renderMaterials();
}
function setRunning(value){running=value;$('#stop').hidden=!value;$('#send').hidden=!!value;$('#attach').disabled=!!value;$('#improve-prompt').disabled=!!value;$('#search-public').disabled=!!value;$('#new-chat').disabled=!!value;renderMessages();renderSources();if(typeof renderResearch==='function')renderResearch();}
async function checkConnection(){try{connection=await (await fetch('/api/status')).json();$('#model-label').textContent=connection.configured?connection.model:'待连接 DeepSeek';$('#connection-dot').textContent=connection.configured?'●':'○';$('#connection-info').textContent=connection.configured?`密钥已配置 · ${connection.model}。尚未通过付费请求验证可用性。`:'尚未配置密钥。可以整理讨论和材料，配置后即可开始真实对话。';}catch{$('#model-label').textContent='本机服务未连接';connection={};}return connection;}
async function send(text,retryMessage=null){
  if(running||!text.trim())return;
  if(editing)return notice('请先保存或取消材料修改，再继续对话。');
  if(!connection.configured){$('#settings-dialog').showModal();return;}
  if(retryMessage){const index=current.messages.findIndex(m=>m.id===retryMessage);if(index<0)return;current.messages.splice(index);}
  else{current.messages.push({id:id(),role:'user',content:text.trim()});if(current.title==='新的研究讨论')current.title=text.trim().slice(0,25);}
  current.draft='';$('#composer').value='';$('#commands').hidden=true;
  const messages=current.messages.filter(m=>m.content).map(m=>({role:m.role,content:m.content+(m.error?'\n[此条回复被中断，不能当作完整结论]':'')}));
  const assistant={id:id(),role:'assistant',content:'',pending:true,materialIds:[]};current.messages.push(assistant);
  const controller=new AbortController();setRunning(controller);renderSidebar();save();
  let done=false,researchRecorded=false;const view=$('#conversation');view.scrollTop=view.scrollHeight;
  try{
    const response=await fetch('/api/chat',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json','X-Workspace-Token':connection.token},body:JSON.stringify({messages,research:typeof researchContext==='function'?researchContext():undefined,sources:current.sources,materials:current.materials.map(({previous,...a})=>a)})});
    if(!response.ok)throw new Error((await response.json()).error||'请求失败。');
    const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
    while(true){const chunk=await reader.read();if(chunk.done)break;buffer+=decoder.decode(chunk.value,{stream:true});let index;
      while((index=buffer.indexOf('\n\n'))>=0){const frame=buffer.slice(0,index);buffer=buffer.slice(index+2);if(!frame.startsWith('data: '))continue;const event=JSON.parse(frame.slice(6));
        if(event.type==='status')$('#run-status').textContent=event.text;
        if(event.type==='delta'){const follow=view.scrollHeight-view.scrollTop-view.clientHeight<160;assistant.content+=event.text;renderMessages();if(follow)view.scrollTop=view.scrollHeight;}
        if(event.type==='research'){acceptResearchEvent(event);researchRecorded=Object.keys(event.facts||{}).length>0;}
        if(event.type==='material')addMaterial(event.material,assistant);
        if(event.type==='error')throw new Error(event.message);
        if(event.type==='done')done=true;
      }
    }
    if(!done)throw new Error('连接中断，已保留生成的内容。');
    if(!assistant.content&&researchRecorded)assistant.content='已根据你提供的信息更新研究档案。你可以查看条件出处和当前方法边界。';
    if(!assistant.content&&!assistant.materialIds.length)throw new Error('模型未返回内容，请重试。');
    if(!assistant.content)assistant.content='材料已整理好，可以查看并修改。';
    $('#run-status').textContent='本轮回复已完成';
  }catch(error){controller.abort();assistant.error=error.name==='AbortError'?'已停止；部分回复已保留。':error.message;$('#run-status').textContent='本轮未完成';}
  finally{assistant.pending=false;setRunning(null);save();renderMaterials();}
}
function download(name,text,type='text/markdown'){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function switchSession(session){if(running)return notice('请先停止当前回复。');if(editing)return notice('请先保存或取消材料修改。');current.draft=$('#composer').value;current=session;selectedMaterial=null;editing=false;$('#materials').hidden=true;$('#run-status').textContent='';$('.sidebar').classList.remove('expanded');$('#history-toggle').setAttribute('aria-expanded','false');save();render();}
$('#composer-form').addEventListener('submit',event=>{event.preventDefault();send($('#composer').value);});
$('#composer').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();send(event.target.value);}});
const commands=[['/计划','请基于我们已有的讨论提出一个简短可修改的研究计划，先等我确认。'],['/比较','请比较当前候选方向的理论意义、数据支持、最小验证工作量，注明不确定的条件。'],['/核对依据','请核对当前建议的文献依据，区分概念定义、测量方法和竞争解释，指出缺少原文支持的判断。']];
$('#commands').innerHTML=commands.map(([name,text],i)=>`<button data-command="${i}">${name} · ${esc(text)}</button>`).join('');
$('#composer').addEventListener('input',()=>{current.draft=$('#composer').value;$('#commands').hidden=!current.draft.startsWith('/');save();});
$('#stop').onclick=()=>running?.abort();
$('#new-chat').onclick=()=>{if(editing)return notice('请先保存或取消材料修改。');const s=fresh();sessions.push(s);switchSession(s);};
$('#branch').onclick=()=>{if(running)return;if(editing)return notice('请先保存或取消材料修改。');const s=structuredClone(current);s.id=id();s.title=current.title+' · 分支';s.parentId=current.id;s.draft='';s.createdAt=new Date().toISOString();sessions.push(s);switchSession(s);notice('已复制当前讨论和材料，后续修改独立保存。');};
$('#history-toggle').onclick=()=>{const expanded=$('.sidebar').classList.toggle('expanded');$('#history-toggle').setAttribute('aria-expanded',String(expanded));};
$('#show-materials').onclick=()=>openMaterial(selectedMaterial||current.materials.at(-1)?.id);
$('#close-materials').onclick=()=>{if(editing)return notice('请先保存或取消编辑。');$('#materials').hidden=true;};
$('#settings').onclick=()=>{$('#settings-dialog').showModal();checkConnection();};
$('#check-connection').onclick=async()=>{await checkConnection();notice(connection.configured?'配置已读取，发送消息时验证连接。':'尚未配置密钥。');};
$('#export').onclick=()=>download(current.title+'.md','# '+current.title+'\n\n'+current.messages.map(m=>'## '+(m.role==='user'?'你':'问径')+'\n\n'+m.content+(m.error?'\n\n[未完成：'+m.error+']':'')).join('\n\n')+'\n\n# 研究材料\n\n'+current.materials.map(a=>'## '+a.title+'\n\n'+a.body+'\n\n'+(a.evidence||[]).map(e=>`依据：${e.sourceId} — ${e.claim}\n> ${e.quote}\n原文匹配：${e.verified?'是':'否'}`).join('\n\n')).join('\n\n'));
$('#attach').onclick=()=>openLiveLibrary();

function renderSearchResults(data){
  const results=$('#search-results');results._items=data.results;
  const cards=data.results.map(item=>{
    let url='';try{const parsed=new URL(item.url);if(parsed.protocol==='https:'&&['zenodo.org','doi.org','dataverse.harvard.edu','api.crossref.org'].includes(parsed.hostname))url=parsed.href;}catch{}
    return `<article class="catalogue-result"><div class="catalogue-origin">${esc(item.repository)}${item.date?' · '+esc(item.date):''}</div><h3>${url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(item.title)+'</a>':esc(item.title)}</h3><p class="catalogue-meta">${esc((item.authors||[]).join('、')||'作者信息未提供')}${item.doi?' · DOI '+esc(item.doi):''}</p><p class="catalogue-description">${esc(item.description||'目录没有提供摘要或描述。')}</p><dl><dt>访问</dt><dd>${esc(item.access||'未注明')}</dd><dt>许可</dt><dd>${esc(item.license||'未注明；请打开原始页面核对')}</dd></dl><button data-include-result="${esc(item.id)}" class="result-add">加入本次讨论</button></article>`;
  }).join('');
  const warnings=data.catalogues.map(item=>'<p class="catalogue-error">'+esc(item.repository)+'：'+esc(item.error)+'</p>').join('');
  const empty=!data.results.length&&!data.catalogues.length?'<p>没有找到匹配的目录记录，可以换词继续查找。</p>':'';
  results.innerHTML='<p class="catalogue-summary">'+esc(data.query)+' · '+esc(data.providers.join('、'))+' · '+new Date(data.searchedAt).toLocaleString('zh-CN')+'</p>'+warnings+cards+empty+'<p class="catalogue-notice">'+esc(data.notice)+'</p>';
}

$('#search-public').onclick=()=>{if(running)return notice('请等本轮回复结束后再检索。');$('#search-query').value='';$('#search-state').textContent='';$('#search-results').innerHTML='';$('#search-dialog').showModal();};
$('#search-form').addEventListener('submit',async event=>{
  event.preventDefault();const query=$('#search-query').value.trim(),mode=$('#search-mode').value;if(query.length<2)return;
  const button=$('#search-submit');button.disabled=true;$('#search-state').textContent='正在查询所选公开目录…';$('#search-results').innerHTML='';
  try{const response=await fetch('/api/search',{method:'POST',headers:{'Content-Type':'application/json','X-Workspace-Token':connection.token},body:JSON.stringify({query,mode})});const data=await response.json();if(!response.ok)throw new Error(data.error||'检索失败。');renderSearchResults(data);$('#search-state').textContent=`收到 ${data.results.length} 条目录记录。`;}
  catch(error){$('#search-state').textContent=error.message;}
  finally{button.disabled=false;}
});
document.addEventListener('click',async event=>{
  const b=event.target.closest('button');if(!b)return;
  if(b.dataset.session)switchSession(sessions.find(s=>s.id===b.dataset.session));
  if(b.dataset.starter){$('#composer').value=b.dataset.starter;current.draft=b.dataset.starter;$('#composer').focus();save();}
  if(b.dataset.command!==undefined){$('#composer').value=commands[Number(b.dataset.command)][1];current.draft=$('#composer').value;$('#commands').hidden=true;$('#composer').focus();save();}
  if(b.dataset.copy){const m=current.messages.find(m=>m.id===b.dataset.copy);try{await navigator.clipboard.writeText(m.content);notice('已复制');}catch{notice('复制失败，请选中文字复制。');}}
  if(b.dataset.retry){const index=current.messages.findIndex(m=>m.id===b.dataset.retry);if(index!==current.messages.length-1)return notice('仅能重试最后一轮，较早内容可以在分支中继续。');send(current.messages[index-1]?.content||'',b.dataset.retry);}
  if(b.dataset.material){if(editing)return notice('请先保存或取消编辑。');openMaterial(b.dataset.material);}
  if(b.dataset.edit){if(running)return notice('请等本轮回复结束后再修改材料。');if(editing)return notice('请先保存或取消当前修改。');openMaterial(b.dataset.edit,true);}
  if(b.dataset.saveEdit){const a=current.materials.find(a=>a.id===b.dataset.saveEdit),body=$('#material-editor').value;if(!body.trim()||body.length>20000)return notice('材料不能为空，最多20,000字。');a.previous={body:a.body,revision:a.revision};a.body=body;a.revision++;a.edited=true;a.adopted=false;editing=false;save();renderMaterials();renderMessages();}
  if(b.id==='cancel-edit'){editing=false;renderMaterials();}
  if(b.dataset.adopt){const a=current.materials.find(a=>a.id===b.dataset.adopt);if(a.stale)return notice('请先重新核对计划中的研究条件。');if(!connection.configured){$('#settings-dialog').showModal();return;}a.adopted=true;save();await send('我采用以下计划，请从当前可执行的一项开始；需要外部数据或工具的步骤请明确待办，不要假装完成。\n\n'+a.body);}
  if(b.dataset.reference){const a=current.materials.find(a=>a.id===b.dataset.reference),selection=window.getSelection()?.toString().trim();$('#composer').value=`关于「${a.title}」v${a.revision}：\n${selection||a.body.slice(0,2000)}\n\n我想进一步讨论：`;current.draft=$('#composer').value;save();$('#composer').focus();}
  if(b.dataset.download){const a=current.materials.find(a=>a.id===b.dataset.download);download(a.title+'.md','# '+a.title+'\n\n'+a.body+'\n\n'+(a.evidence||[]).map(e=>`依据：${e.sourceId} — ${e.claim}\n> ${e.quote}`).join('\n\n'));}
  if(b.dataset.saveMessage){if(running||editing)return notice('请先结束当前回复或材料编辑。');if(current.materials.length>=20)return notice('材料已达20份，请另开讨论。');const m=current.messages.find(m=>m.id===b.dataset.saveMessage);addMaterial({id:'note-'+id(),kind:'note',title:'讨论摘记 '+(current.materials.length+1),body:m.content,evidence:[]},m);save();renderMessages();openMaterial(selectedMaterial,true);}
  if(b.dataset.removeSource){if(running)return;const sourceId=b.dataset.removeSource;current.sources=current.sources.filter(s=>s.id!==sourceId);for(const a of current.materials){if(a.evidence?.some(e=>e.sourceId===sourceId)||a.body.includes(sourceId)){a.stale=true;for(const e of a.evidence||[])if(e.sourceId===sourceId)e.verified=false;}}save();renderSources();renderMaterials();}
  if(b.dataset.source){const s=current.sources.find(s=>s.id===b.dataset.source);if(!s)return notice('这份资料已移出当前讨论。');const d=document.createElement('dialog');d.innerHTML=`<form method="dialog"><button class="dialog-close" aria-label="关闭">×</button></form><h2>${esc(s.name)}</h2><small>${esc(s.id)} · ${s.text.length.toLocaleString()}字</small><pre class="source-text">${esc(s.text)}</pre>`;document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();}
  if(b.dataset.includeResult){
    if(current.sources.length>=8)return notice('每个讨论最多添加8份资料。');
    const item=$('#search-results')._items?.find(x=>x.id===b.dataset.includeResult);if(!item)return;
    try{await addCatalogueResultToLibrary(item);b.disabled=true;b.textContent='已存入知识库并加入讨论';}catch(error){notice(error.message);}
  }

});
render();checkConnection();
