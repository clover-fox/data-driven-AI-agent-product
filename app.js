/* 问径：研究讨论与本机规则。 */
'use strict';
const DATA = window.RESEARCH_DATA;
const $ = selector => document.querySelector(selector);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const md = value => window.marked && window.DOMPurify ? DOMPurify.sanitize(marked.parse(String(value)), {USE_PROFILES:{html:true}}) : '<p>' + escapeHTML(value).replace(/\n/g,'<br>') + '</p>';
const uid = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const baseFields = ['消费者 ID','支付 ID','门店 ID','支付时间','商品条形码','商品名称','购买件数','标准金额','优惠金额','实收金额','是否礼物','门店位置'];
const sampleDescription = '我有约三年的折扣零售交易记录，规模为千万级 SKU 流水。字段包括消费者 ID、支付 ID、门店、支付时间、商品条形码和名称、购买件数、标准金额、优惠金额、实收金额，另有门店位置。部分消费者 ID 缺失。原始数据不能上传。希望先判断这些字段能支持哪些研究，再结合文献决定从哪里做最小验证。';
const branches = [{id:'space',title:'空间与情境',ids:[1,2,12,13]},{id:'choice',title:'偏好与选择',ids:[3,8,9,10,11]},{id:'price',title:'价格与感受',ids:[4,7]},{id:'observe',title:'观察与识别',ids:[5,6]}];
const answerLabels = {confirmed:'已确认',unmet:'条件不满足',unknown:'尚不确定'};
const decisionLabels = {validate:'进入最小验证',conditions:'补充条件后再议',pause:'暂缓当前路线'};
let state, activeRun = null, toastTimer, modalContext = null, undoAction = null;
function makeState() {
  return {libraryDocs:knowledgeStore.docs,searchScope:"all",schemaVersion:2,step:'data',artifact:'data',visited:['data'],emergedArtifacts:['data'],startBrief:'',dataset:null,dataRevision:0,dataConfirmed:false,crossId:'unknown',focus:null,branch:'all',literatureView:'map',screenView:'checks',round:1,showAllPapers:false,queries:{},searchFilters:{},ideaState:{},criteria:[],events:[],messages:[],mobileView:'chat',work:null,discussion:[],constraints:{observationsOnly:false},expandedBranches:[],queuedRequests:[]};
}
function ideaById(id=state.focus) { return DATA.ideas.find(idea => idea.id === Number(id)); }
function localIdea(id=state.focus) {
  if (!state.ideaState[id]) state.ideaState[id] = {answer:'unknown',clarificationNote:'',dataRevision:state.dataRevision,selectedPapers:[...(ideaById(id)?.literature.paperIds || [])],evidenceRevision:1,ruleRevision:1,ruleMode:'old',customRule:'',reviewChecks:[],reviewedRevision:null,decisionChoice:'conditions',decisionReason:'',decisions:[],proposal:null,proposalHistory:[]};
  return state.ideaState[id];
}
function snapshot(id) { const item=localIdea(id);return {data:item.dataRevision??state.dataRevision,evidence:item.evidenceRevision,rule:item.ruleRevision}; }
function isStale(decision,id) { const now=snapshot(id);return ['data','evidence','rule'].some(key=>decision.snapshot[key]!==now[key]); }
function invalidateDataReviews(ids=DATA.ideas.map(idea=>idea.id)) {
  Object.entries(state.ideaState).forEach(([id,item])=>{if(ids.includes(Number(id))){item.dataRevision=state.dataRevision;item.reviewChecks=[];item.reviewedRevision=null;}});
}
function latestDecision(id=state.focus) { return localIdea(id).decisions.at(-1); }
function currentAnswer(id=state.focus) {
  if (ideaById(id)?.clarification.key==='crossStoreId') return state.crossId;
  const own=localIdea(id).answer;
  if ([1,2,12,13].includes(Number(id)) && state.crossId==='unmet') return 'unmet';
  return own;
}
function normalized(value) { return String(value).replace(/[\s/／、，_-]/g,'').toLowerCase(); }
function hasField(value) {
  const name=normalized(value);
  return (state.dataset?.fields||[]).some(field => normalized(field)===name || (name==='门店编号' && normalized(field)==='门店id'));
}
function logEvent(action,detail,id=state.focus) {
  state.events.push({id:uid(),at:new Date().toISOString(),action,detail,ideaId:id||null,round:state.round});
  $('#record-count').textContent=state.events.length;
}
function toast(text) { clearTimeout(toastTimer);$('#toast').textContent=text;$('#toast').classList.add('visible');toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3500); }
function announce(text) { $('#announcer').textContent=text; }
function button(label,action,extra='',kind='secondary') { return `<button type="button" class="${kind}" data-action="${action}" ${extra}>${escapeHTML(label)}</button>`; }
function messageActions(actions) {
  return actions?.length ? `<div class="message-actions">${actions.map(action=>button(action.label,action.action,(action.id?'data-id="'+action.id+'" ':'')+(action.artifact?'data-artifact="'+escapeHTML(action.artifact)+'"':''),'')).join('')}</div>` : '';
}
function renderMessage(message) {
  const user=message.role==='user';
  const task=message.task?`<details class="task-log ${message.status==='running'?'running':message.status==='paused'?'paused':''}"><summary>任务记录 · ${escapeHTML(message.task.label)}<span>${message.cancelled?'已停止':message.status==='running'?'进行中':message.status==='paused'?'已停止':'已完成'}</span></summary><ol>${message.task.steps.map(item=>`<li>${escapeHTML(item)}</li>`).join('')}</ol>${taskIO(message.task)}</details>`:'';
  return `<article class="message ${message.role}" id="${message.id}"><div class="message-head">${user?'你': '<span class="agent-avatar" aria-hidden="true">✳</span> 问径'}<span>·</span><span>${escapeHTML(message.stage||'研究讨论')}</span><button type="button" class="message-copy" data-action="copy-message" data-message-id="${message.id}" title="复制这条消息" aria-label="复制这条消息">复制</button></div>${task}<div class="message-content ${message.status==='running'?'stream-cursor':''}">${user?escapeHTML(message.text):md(message.text)}</div>${message.status==='done'?messageActions(message.actions):''}</article>`;
}
function scrollChat(force=false) {
  const element=$('#chat-scroll');
  if (force || element.scrollHeight-element.scrollTop-element.clientHeight<180) element.scrollTop=element.scrollHeight;
}
function addMessage(role,text,actions=[],task=null) {
  const message={id:uid(),role,text,actions,task,status:'done',stage:({data:'数据',literature:'文献',screening:'筛选'})[state.step],at:new Date().toISOString()};
  state.messages.push(message);
  $('#messages').insertAdjacentHTML('beforeend',renderMessage(message));
  scrollChat(true);return message;
}
function renderAllMessages() { $('#messages').innerHTML=state.messages.map(renderMessage).join('');scrollChat(true); }
function updateMessage(message) {
  const element=document.getElementById(message.id);
  if(element){
    const content=element.querySelector('.message-content');
    if(content){content.innerHTML=message.role==='user'?escapeHTML(message.text):md(message.text);content.classList.toggle('stream-cursor',message.status==='running');}
    const task=element.querySelector('.task-log');
    if(task&&message.task){
      task.classList.toggle('running',message.status==='running');task.classList.toggle('paused',message.status==='paused');
      task.querySelector('summary').innerHTML='任务记录 · '+escapeHTML(message.task.label)+'<span>'+(message.cancelled?'已停止':message.status==='running'?'进行中':message.status==='paused'?'已停止':'已完成')+'</span>';
      task.querySelector('ol').innerHTML=message.task.steps.map(item=>'<li>'+escapeHTML(item)+'</li>').join('');
    }
    const existingActions=element.querySelector('.message-actions');if(existingActions)existingActions.remove();
    if(message.status==='done'&&message.actions?.length)element.insertAdjacentHTML('beforeend',messageActions(message.actions));
  }
  scrollChat();
}
function runBar() {
  if (!activeRun) { $('#run-bar').hidden=true;return; }
  $('#run-bar').hidden=false;
  $('#run-bar').innerHTML=`<span>${activeRun.paused?'已停止，保留当前回复':'正在整理研究材料…'}</span>${button(activeRun.paused?'继续':'停止',activeRun.paused?'resume':'stop','','') }${button('立即显示','skip-stream','','')}`;
}
function reply(text,{actions=[],task=null,after=null}={}) {
  if (activeRun) { toast('先完成或停止当前回复，再执行新的请求');return false; }
  const message=addMessage('assistant','',[],task);message.status='running';updateMessage(message);
  activeRun={message,full:text,index:0,actions,after,paused:false,timer:null,lastRender:0};
  runBar();tick();return true;
}
function tick() {
  const run=activeRun;if(!run || run.paused)return;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  run.index=Math.min(run.full.length,run.index+(reduced?run.full.length:4));
  run.message.text=run.full.slice(0,run.index);
  if(Date.now()-run.lastRender>=90||run.index>=run.full.length){updateMessage(run.message);run.lastRender=Date.now();}
  if(run.index>=run.full.length){finishRun();return;}
  run.timer=setTimeout(tick,/[\n。！？]$/.test(run.message.text)?150:45);
}
function finishRun() {
  if(!activeRun)return;
  const run=activeRun;clearTimeout(run.timer);
  run.message.text=run.full;run.message.status='done';run.message.actions=run.actions;
  activeRun=null;updateMessage(run.message);runBar();if(run.after)run.after();render();announce('回复已完成');flushQueuedRequests();
}
function stopRun() { if(!activeRun)return;clearTimeout(activeRun.timer);activeRun.paused=true;activeRun.message.status='paused';if(state.work?.status==='running')state.work.status='paused';updateMessage(activeRun.message);runBar();renderTaskBar();logEvent('停止生成','保留未完成的回复'); }
function resumeRun() { if(!activeRun)return;activeRun.paused=false;activeRun.message.status='running';if(state.work?.status==='paused')state.work.status='running';runBar();renderTaskBar();tick(); }
function abandonRun() {
  if(!activeRun)return;
  clearTimeout(activeRun.timer);
  activeRun.message.text+=(activeRun.message.text?'\n\n':'')+'（已停止，后续内容未生成。）';
  activeRun.message.status='done';activeRun.message.actions=[];
  activeRun.message.cancelled=true;
  if(activeRun.message.task)activeRun.message.task={label:activeRun.message.task.label+' · 未完成',steps:['本次回复已停止；可提交新请求。']};
  updateMessage(activeRun.message);activeRun=null;runBar();
}
function canAct() { if(!activeRun)return true;if(activeRun.paused){abandonRun();return true;}toast('这段回复尚未完成，可点“立即显示”后继续操作');return false; }
function openModal(title,html,context=null) {
  modalContext=context;$('#modal-title').textContent=title;$('#modal-body').innerHTML=html;
  if(!$('#modal').open)$('#modal').showModal();
}
function closeModal() { $('#modal').close();modalContext=null; }
function setStep(step) {
  closeKnowledge();
  openArtifact(step==='data'?'data':step==='literature'?'map':'plan');
}
function setMobile(view) {
  state.mobileView=view;$('.workspace').classList.toggle('show-result',view==='result');
  document.querySelectorAll('[data-mobile]').forEach(element=>element.setAttribute('aria-pressed',String(element.dataset.mobile===view)));
  if(view==='result')$('#mobile-result-dot').classList.remove('new');
}
function resultUpdated() { if(state.mobileView!=='result')$('#mobile-result-dot').classList.add('new'); }
function render() {
  if(!state)return;
  $('#project-title').textContent=state.dataset?(state.dataset.kind==='retail-example'?'折扣零售研究 · 第 '+state.round+' 轮':'研究讨论 · 第 '+state.round+' 轮'):state.startBrief?'把想法说清楚':'从任何研究起点开始';
  $('#record-count').textContent=state.events.length;
  renderLibraryChrome();renderWorkspace();renderTaskBar();renderSuggestions();setMobile(state.mobileView);
}
function renderSuggestions() {
  if(!state.dataset&&!state.work){$('#suggestions').innerHTML='';return;}
  const workspaceActions=workspaceSuggestions();
  if(workspaceActions){$('#suggestions').innerHTML=workspaceActions.map(([label,action])=>button(label,action,'','')).join('');return;}
  let actions;
  if(!state.dataset)actions=[['打开折扣零售案例','start-example'],['使用帮助','about']];
  else if(state.step==='data')actions=state.dataConfirmed?[['从数据出发找方向','explore'],['补充数据字段','edit-fields'],['修改已知条件','clarify-data']]:[['确认已知条件','clarify-data'],['校正字段','edit-fields']];
  else if(state.step==='literature')actions=state.focus?[['已有研究怎么处理？','search-papers'],['这些文献有什么不同？','compare'],['结合数据判断下一步','start-screening']]:[['看看全部研究方向','show-map'],['有哪些已有判据？','criteria']];
  else actions=[['先核对变量口径','show-variables'],['还有什么需要确认？','clarify-idea'],['记录这一轮判断','show-decision']];
  $('#suggestions').innerHTML=actions.map(([label,action])=>button(label,action,'','')).join('');
}
function dataView() {
  if(!state.dataset)return `<div class="welcome-art"><p class="art-intro">给出字段和限制，一起判断哪些问题值得继续。</p><div class="example-card"><div class="file-icon" aria-hidden="true">≋</div><h3>从一份折扣零售数据开始</h3><p>三年交易记录。先看清观察边界，再寻找研究方向。</p><div class="meta-row"><span>千万级 SKU 流水</span><span>消费者 × 门店 × 商品</span><span>仅字段说明</span></div>${button('打开案例，开始讨论 ↗','start-example','','primary')}<div class="quiet-note">可直接走完流程，无需准备数据或提示词。</div></div><div class="mini-feature-row"><div><b>先看数据</b><span>明确字段与未知条件</span></div><div><b>再读文献</b><span>形成与检验研究设想</span></div><div><b>留下判断</b><span>确定下一步和停止条件</span></div></div><p class="quiet-note">研究材料根据当前记录整理；原始数据保留在本机。</p></div>`;
  const dataset=state.dataset;
  if(dataset.kind==='custom-note')return `<div class="section-head"><h3>已记录的数据条件 <span class="inline-status">v${state.dataRevision}</span></h3>${button('校正字段','edit-fields','','text-button')}</div><p class="subtle">只列出描述中明确出现的字段；原始说明在左侧对话里。</p><div class="field-tags">${dataset.fields.length?dataset.fields.map(field=>`<span>${escapeHTML(field)}</span>`).join(''):'<span>尚未明确字段</span>'}</div><div class="capability"><b>待确认</b><p>数据的分析单位、时间范围、样本覆盖、缺失机制和目标变量。收到真实数据后才能生成分布图与探索性分析报告。</p></div><p class="quiet-note">当前已记录你的数据说明，尚未对原始记录执行统计分析。</p>`;
  return `<div class="section-head"><h3>数据说明 <span class="inline-status">v${state.dataRevision}</span></h3>${button('校正字段','edit-fields','','text-button')}</div><p class="subtle">根据已提供字段整理；原始描述保留在左侧对话记录中。</p><div class="summary-grid"><div><strong>${dataset.kind==='retail-example'?'约三年':'待核实'}</strong><span>项目时间范围</span></div><div><strong>${dataset.kind==='retail-example'?'SKU 行':'待核实'}</strong><span>原始记录粒度</span></div><div><strong>${dataset.fields.length} 个字段</strong><span>本轮已提供</span></div></div><div class="field-tags">${dataset.fields.map(field=>`<span>${escapeHTML(field)}</span>`).join('')}</div><div class="section-head"><h3>观察边界</h3><small>依据字段说明 · 尚未检查数据</small></div><div class="capability"><b>直接观察</b><p>${hasField('支付时间')?'购买时间、':''}${hasField('门店 ID')?'发生门店、':''}已提供字段中记录的商品和金额。未购买的选项不在流水里。</p></div><div class="capability"><b>需要构造</b><p>按支付 ID 重建购物篮；明确一次购物的定义，再构造连续购买和固定队列。</p></div><div class="capability"><b>仍需核实</b><p>身份识别方式、支付与购物事件的关系、商品可选集。交易变化不能直接命名为心理机制。</p></div><div class="condition-box"><h4>跨店消费者 ID：${answerLabels[state.crossId]}</h4><p>${state.crossId==='confirmed'?'本轮按跨店 ID 一致讨论；仍需在本地检查连接质量和跨店覆盖。':state.crossId==='unmet'?'当前不能追踪同一个人的跨店行为，相关方向会标记为条件不足。':'保留这一项未知；仅在讨论跨店个体轨迹前需要确认。'}</p><button type="button" data-action="clarify-data">修改这一条件</button></div><p class="quiet-note">有字段不等于有合格的研究设计。原始记录数也不等于独立订单数。</p>`;
}
function startDataset(description=sampleDescription,custom=false) {
  if(!canAct())return;
  addMessage('user',description);
  const fields=custom?baseFields.filter(field=>normalized(description).includes(normalized(field))):[...baseFields];
  state.dataset={description,fields,kind:custom?'custom-note':'retail-example'};
  state.dataRevision++;state.dataConfirmed=false;state.step='data';
  logEvent('提交数据说明',custom?'仅记录用户明确提到的字段，待校正':'载入折扣零售字段示例',null);
  render();resultUpdated();
  const crossRelevant=/跨店|门店|会员|消费者 ID/i.test(description)&&/跨店|门店/.test(description);
  reply(custom?'我只记录了描述中明确出现的字段。请先校正数据说明；如果你已有研究方向，也可以直接告诉我想检验什么。'+(crossRelevant?'\n\n你提到门店相关分析，跨店身份连接会影响同一人的轨迹比较。':''):'这份示例记录是 SKU 行。讨论一次购物前，需要核对支付 ID 与购物事件的关系。跨店身份连接只在研究跨店轨迹时才是关键条件。',{task:{label:'整理数据说明',steps:['记录明确提供的字段','标出观察单位和待核实条件']},actions:[{label:'校正字段',action:'edit-fields'}],after:resultUpdated});
}
function clarifyData() {
  if(!state.dataset){toast('先选择示例或描述你的数据');return;}
  openModal('先确认一个数据条件',`<p>消费者 ID 在不同门店，是否能对应到同一个人？</p><p class="subtle">这决定能否比较同一消费者的跨店行为。没有核实过可以保留未知。</p><form id="data-clarify-form"><div class="radio-list">${[['confirmed','已确认：跨店保持一致'],['unmet','不一致：目前不能可靠连接'],['unknown','还不确定，先保留为未知']].map(([value,label])=>`<label><input type="radio" name="crossId" value="${value}" ${state.crossId===value?'checked':''}>${label}</label>`).join('')}</div><div class="modal-actions">${button('稍后确认','close-modal')}<button type="submit" class="primary">记录条件，继续讨论</button></div></form>`);
}
function confirmData(value) {
  if(!canAct())return;
  const changed=state.crossId!==value;
  state.crossId=value;state.dataConfirmed=true;if(changed){state.dataRevision++;invalidateDataReviews([1,2,12,13]);}
  closeModal();addMessage('user','跨店消费者 ID：'+answerLabels[value]+'。按这个条件继续讨论。');
  logEvent('确认数据条件','跨店 ID：'+answerLabels[value],null);render();
  if(state.work?.waiting==='data'){resumeResearchAfterData();return;}
  reply(value==='unmet'?'已记录：当前不能连接同一消费者的跨店记录。跨店心理预算等方向需要先补条件；属性测量、识别机制等方向仍可分别讨论。':value==='confirmed'?'已记录：本轮按跨店 ID 一致讨论。接下来可以结合文献线索展开方向；实际开始分析前，还要检查连接质量和跨店事件覆盖。':'这一项保留为未知。我们可以先展开方向，涉及跨店个体追踪时会再次提醒，不把未知当成已经满足。',{actions:[{label:'从数据出发找研究方向',action:'explore'}]});
}
function editFields() {
  if(!state.dataset){toast('先载入数据说明');return;}
  const names=[...new Set([...baseFields,...DATA.fields.map(field=>typeof field==='string'?field:field.name),...state.dataset.fields])].filter(Boolean);
  openModal('校正本轮可用字段',`<p>只勾选已知能够提供的字段。没有勾选的项目，会在相关方向中标为“尚未提供”。</p><form id="fields-form"><div class="field-edit-grid space">${names.map(name=>`<label><input type="checkbox" name="field" value="${escapeHTML(name)}" ${state.dataset.fields.includes(name)?'checked':''}>${escapeHTML(name)}</label>`).join('')}</div><label class="label" for="extra-field">补充字段名（可选，用顿号分隔）</label><input class="wide-input" id="extra-field" name="extra" type="text" maxlength="300" placeholder="例如：到货时间、缺货标记"><div class="modal-actions">${button('取消','close-modal')}<button type="submit" class="primary">更新字段</button></div></form>`);
}
function saveFields(form) {
  if(!canAct())return;
  const data=new FormData(form),fields=[...data.getAll('field'),...String(data.get('extra')||'').split(/[、,，]/).map(item=>item.trim()).filter(Boolean)];
  if(!fields.length){toast('至少保留一个字段，才能继续讨论');return;}
  const next=[...new Set(fields)];
  if(JSON.stringify(next)!==JSON.stringify(state.dataset.fields)){const changed=state.dataset.fields.filter(field=>!next.includes(field)).concat(next.filter(field=>!state.dataset.fields.includes(field)));state.dataset.fields=next;state.dataRevision++;invalidateDataReviews(ideasUsingFields(changed));logEvent('更新数据字段',next.join('、'),null);}
  closeModal();render();resultUpdated();
  addMessage('user','更新本轮字段：'+next.join('、')+'。');
  reply('字段说明已更新。已有研究判断会保留，但会标记为“需重评”，因为它们依据的是此前的数据条件。',{actions:[{label:state.dataConfirmed?'查看研究方向':'确认数据条件',action:state.dataConfirmed?'explore':'clarify-data'}]});
}
function explore() {
  if(!canAct())return;
  if(!state.dataConfirmed){clarifyData();return;}
  addMessage('user',state.round>1?'带着上一轮留下的条件，再看看有哪些方向可以推进。':'从这些数据出发，结合文献线索，看看可以研究什么。');
  state.step='literature';state.artifact='map';state.literatureView='map';if(!state.visited.includes('literature'))state.visited.push('literature');render();
  logEvent('展开研究方向','整理 13 个候选方向，带入当前数据条件',null);
  reply('可以沿着**空间与情境、偏好与选择、价格与感受、观察与识别**四条线索讨论。\n\n右侧保留了原有的 13 个研究设想。先点开一条你关心的方向，看它需要什么条件，再查已有研究如何定义问题。'+(state.criteria.length?'\n\n上一轮留下的判据也已带回方向图。它们只提示条件，不自动排除研究设想。':''),{task:{label:'组织研究方向',steps:['带入已确认和未知的数据条件','整理已收录文献与研究设想','关联原文与已有判断记录']},after:resultUpdated});
}
function mapView() {
  const displayed=branches.filter(branch=>state.branch==='all'||branch.id===state.branch);
  const focus=ideaById();
  return `${state.criteria.length?`<div class="criterion-banner">已带入 ${state.criteria.length} 条判断记录 · <button type="button" data-action="criteria">查看适用条件</button></div>`:''}<div class="map-root"><strong>消费者 × 门店 × 商品 × 时间</strong><small>第 ${state.round} 轮讨论</small></div><div class="branch-tabs" role="group" aria-label="方向分支">${[{id:'all',title:'全部方向'},...branches].map(branch=>`<button type="button" data-branch="${branch.id}" class="${state.branch===branch.id?'active':''}" aria-pressed="${state.branch===branch.id}">${branch.title}</button>`).join('')}</div><div class="map-grid">${displayed.map(branch=>`<section class="map-group"><h3>${branch.title}</h3>${branch.ids.map(id=>{const idea=ideaById(id),decision=state.ideaState[id]?.decisions?.at(-1);return `<button type="button" class="idea-node ${state.focus===id?'active':''}" data-action="focus-idea" data-id="${id}" aria-pressed="${state.focus===id}"><span class="number">${String(id).padStart(2,'0')}</span><span class="idea-label">${escapeHTML(idea.title)}</span>${state.criteria.some(record=>record.ideaId===id)?'<span class="criterion-dot" role="img" aria-label="有已保存判据">◇</span>':decision?'<span class="saved-dot" role="img" aria-label="已有判断">✓</span>':''}</button>`;}).join('')}</section>`).join('')}</div>${focus?`<div class="selected-preview"><span class="pill">本轮正在讨论 · Idea ${focus.id}</span><h3>${escapeHTML(focus.title)}</h3><p>${escapeHTML(focus.question)}</p>${[1,2,12,13].includes(focus.id)&&state.crossId!=='confirmed'?`<div class="scope-label">跨店 ID ${answerLabels[state.crossId]}，先保留这个限制。</div>`:''}<div class="button-row">${button('已有研究怎么处理这个问题？','search-papers','','primary') }${button('查看原文','source','data-id="'+focus.id+'"','text-button')}</div></div>`:`<div class="scope-label">点开任一方向，查看原文并开始讨论。13 条均有完整的文献、变量与判断分支。</div>`}<p class="quiet-note">方向依据已收录的研究材料整理，具体建议仍需结合数据验证。</p>`;
}
function focusIdea(id) {
  const idea=ideaById(id);if(!idea)return;
  const changed=state.focus!==idea.id;state.focus=idea.id;localIdea();state.artifact='map';state.literatureView='map';expandIdeaBranch(idea.id);render();resultUpdated();
  if(changed)logEvent('查看候选方向',idea.title);
}
function literatureView() { return state.literatureView==='map'?mapView():papersView(); }
function paperIdsForView() {
  const idea=ideaById();if(!idea)return [];
  let papers=state.showAllPapers?DATA.papers:DATA.papers.filter(paper=>idea.literature.paperIds.includes(paper.id));
  const filter=state.searchFilters[idea.id];
  if(filter){const words=filter.toLowerCase().split(/\s+/).filter(word=>word.length>2&&!['and','or','the','not'].includes(word));papers=papers.filter(paper=>words.some(word=>JSON.stringify(paper).toLowerCase().includes(word.replace(/[()"]/g,''))));}
  return papers;
}
function papersView() {return libraryPapersView();}
function legacyPapersView() {
  const idea=ideaById();if(!idea)return mapView();const item=localIdea(),papers=paperIdsForView(),selected=item.selectedPapers.map(id=>paperById(id)).filter(Boolean);
  return `<button class="back-link" type="button" data-action="show-map">← 返回方向图</button><div class="focus-title"><h3>${escapeHTML(idea.title)}</h3>${button('原文','source','data-id="'+idea.id+'"','source-link')}</div><p class="subtle">${escapeHTML(idea.literature.focus)}</p><form class="query-box" id="query-form"><label class="sr-only" for="paper-query">检索本机参考资料</label><input id="paper-query" name="query" type="search" value="${escapeHTML(state.queries[idea.id]||idea.literature.query)}"><button class="secondary" type="submit">查看资料</button></form><div class="scope-label">当前范围：已收录资料集 ${DATA.papers.length} 条 · 未进行实时数据库检索</div><div class="paper-toolbar"><label><input type="checkbox" data-action="all-papers" ${state.showAllPapers?'checked':''}>查看全部已收录资料</label><span class="subtle">本方向参考 ${selected.length} 条</span></div>${state.literatureView==='compare'?compareView(selected):''}${papers.length?papers.map(paper=>paperCard(paper,item.selectedPapers.includes(paper.id))).join(''):`<div class="empty-state"><strong>已收录资料里没有匹配条目</strong>这不说明相关研究不存在。<div class="button-row">${button('恢复建议资料','reset-query')}</div></div>`}<div class="evidence-strip">${escapeHTML(idea.literature.caution)}</div><div class="button-row">${button('比较参考资料 ('+selected.length+')','compare',selected.length<2?'title="至少选择两条资料；可展开全部已收录资料补充"':'') }${button('结合数据判断下一步 →','start-screening','','primary')}</div><p class="quiet-note">仅本地调整参考集合；论文链接需联网。移出资料不会删除原条目。</p>`;
}
function paperCard(paper,selected) {
  return `<article class="paper-card ${selected?'selected':''}"><div class="paper-top"><input type="checkbox" aria-label="将 ${escapeHTML(paper.title)} 纳入本方向参考" data-paper="${paper.id}" ${selected?'checked':''}><div><h4 class="paper-title">${escapeHTML(paper.title)}</h4><div class="paper-meta">${escapeHTML(paper.author||paper.authors||'文档提供的研究线索')}</div><div class="paper-role"><span class="pill">${escapeHTML(paper.role||'相邻研究')}</span><span class="pill amber">${escapeHTML(paper.status||'资料待核验')}</span></div></div></div><details><summary>展开研究内容与适用边界</summary><div class="paper-detail"><p><strong>内容</strong> · ${escapeHTML(paper.summary||paper.scope||'已收录资料尚未提供摘要，需要查看原文。')}</p><p><strong>边界</strong> · ${escapeHTML(paper.boundary||'未核验全文，不能据此确认识别策略或机制成立。')}</p>${paper.url?`<a href="${escapeHTML(paper.url)}" target="_blank" rel="noopener noreferrer">打开论文来源 ↗</a>`:'<span>原文链接待补充</span>'}</div></details></article>`;
}
function compareView(papers) {
  if(papers.length<2)return '<div class="notice">选择至少两条参考资料后，可并排查看它们的差异。</div>';
  const rows=[['研究内容','summary'],['研究范围','scope'],['研究设计','design'],['概念与测量','measurement'],['适用边界','boundary']];
  return `<div class="compare-wrap"><table class="compare-table"><caption class="sr-only">当前参考资料的并列比较</caption><thead><tr><th scope="col">比较项</th>${papers.map(paper=>`<th scope="col">${escapeHTML(paper.title)}</th>`).join('')}</tr></thead><tbody>${rows.map(([label,key])=>`<tr><th scope="row">${label}</th>${papers.map(paper=>`<td>${escapeHTML(paper[key]||'已收录资料未提供，需查全文。')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function searchPapers() {
  if(!canAct())return;if(!state.focus){toast('先点开一条研究方向');setStep('literature');return;}
  const idea=ideaById();state.step='literature';state.artifact='papers';state.literatureView='papers';state.showAllPapers=false;state.searchFilters[idea.id]='';state.queries[idea.id]=idea.literature.query;render();
  addMessage('user','已有研究如何处理“'+idea.title+'”？需要特别注意哪些定义和解释？');
  logEvent('查看文献线索',idea.literature.query);
  reply(idea.literature.priorArt+'\n\n'+idea.literature.caution,{task:{label:'整理本方向的文献线索',steps:['整理检索式与资料范围','整理概念、测量和相邻研究','保留未核验内容与未解决条件']},actions:[{label:'核对这条方向的关键条件',action:'clarify-idea'},{label:'结合数据判断下一步',action:'start-screening'}],after:resultUpdated});
}
function togglePaper(id,checked) {
  if(!canAct()){render();return;}const item=localIdea();const prior=[...item.selectedPapers];
  item.selectedPapers=checked?[...new Set([...prior,id])]:prior.filter(value=>value!==id);item.evidenceRevision++;item.reviewedRevision=null;item.reviewChecks=[];
  undoAction={type:'papers',ideaId:state.focus,value:prior};logEvent(checked?'加入参考资料':'移出参考资料',paperById(id)?.title||id);render();
  const paper=paperById(id);
  addMessage('assistant',(checked?'已加入':'已移出')+'本方向的参考集合：'+(paper?.title||id)+'。这条资料当前的用途是“'+(paper?.role||'待判断')+'”；与参考集合有关的变量建议和既有判断需重新核对。',[{label:'撤销这次调整',action:'undo-paper'}]);resultUpdated();
}
function comparePapers() {
  if(!canAct())return;if(!state.focus){toast('先选择一个方向');return;}
  const item=localIdea();state.step='literature';state.artifact='papers';state.literatureView='compare';
  if(item.selectedPapers.length<2){state.showAllPapers=true;state.queries[state.focus]='';state.searchScope='all';render();toast('先勾选至少两条资料。已展示可选资料。');setMobile('result');return;}
  render();addMessage('user','把当前参考资料的概念、设计和适用边界放在一起比较。');
  reply('右侧已按同一组项目展开比较。重点看**概念测量和研究设计是否真的对应当前问题**。资料没有给出的内容明确留空，不用相邻研究替代直接先例。',{actions:[{label:'结合数据检查方向',action:'start-screening'}],after:resultUpdated});
}
function runQuery(form) {return runUnifiedQuery(form);}
function legacyRunQuery(form) {
  if(!canAct())return;const idea=ideaById();if(!idea)return;
  const query=String(new FormData(form).get('query')||'').trim();state.queries[idea.id]=query;
  state.searchFilters[idea.id]=query===idea.literature.query?'':query;state.showAllPapers=query!==idea.literature.query;
  state.literatureView='papers';render();const count=paperIdsForView().length;
  logEvent('查看已收录资料',query+'；匹配 '+count+' 条');addMessage('user','查看资料：'+query);
  reply('在本地已收录资料集中匹配到 '+count+' 条。结果仅覆盖本机已收录的资料，未查询外部数据库。',{actions:[{label:'恢复本方向建议资料',action:'reset-query'}],after:resultUpdated});
}
function startScreening() {
  if(!canAct())return;if(!state.focus){toast('先选择一条研究方向');return;}
  const idea=ideaById();state.step='screening';state.artifact='plan';state.screenView='checks';if(!state.visited.includes('screening'))state.visited.push('screening');render();
  addMessage('user','结合现有数据和参考资料，这条方向下一步该怎么做？');
  logEvent('检查研究方向','按研究价值、数据条件、竞争解释与最小验证整理');
  reply('先看这条方向最关键的条件：**'+idea.clarification.label+'**\n\n'+idea.nextSteps[0]+'\n\n右侧列出了判断依据和需要补的条件。下一步核对变量口径，再由你决定继续、补条件还是暂缓。',{task:{label:'核对研究条件',steps:['带入当前字段和参考集合','区分可观察现象与理论解释','生成最小验证及停止条件']},actions:[{label:'确认关键条件',action:'clarify-idea'},{label:'先核对变量口径',action:'show-variables'}],after:resultUpdated});
}
function screeningView() {
  const idea=ideaById();if(!idea)return '<div class="empty-state">先在文献阶段选择一条方向。</div>';
  const item=localIdea(),decision=latestDecision();
  const tabs=[['checks','条件检查'],['variables','变量复核'],['decision','本轮安排']];
  return `<div class="focus-title"><h3>${escapeHTML(idea.title)}</h3>${button('原文','source','data-id="'+idea.id+'"','source-link')}</div><div class="subnav">${tabs.map(([view,label])=>`<button type="button" data-screen="${view}" class="${state.screenView===view?'active':''}" aria-pressed="${state.screenView===view}">${label}</button>`).join('')}</div>${decision&&isStale(decision,idea.id)?'<div class="notice">已有判断依据的条件发生了变化，需重评。历史版本仍保留。</div>':''}<div class="evidence-strip">数据 v${state.dataRevision} · 参考集合 v${item.evidenceRevision}（${item.selectedPapers.length} 条） · 口径 v${item.ruleRevision}</div>${state.screenView==='checks'?checksView(idea,item):state.screenView==='variables'?variablesView(idea,item):decisionView(idea,item)}`;
}
function checksView(idea,item) {
  return `<div class="condition-box"><h4>关键条件：${answerLabels[currentAnswer()]}</h4><p>${escapeHTML(idea.clarification.label)}</p>${item.clarificationNote?`<p>补充说明：${escapeHTML(item.clarificationNote)}</p>`:''}<button type="button" data-action="clarify-idea">确认或补充</button></div>${idea.checks.map((check,index)=>`<details class="check-card" ${index===1?'open':''}><summary><span class="number">0${index+1}</span>${escapeHTML(check.label)}</summary><div class="check-content">${escapeHTML(check.text)}</div></details>`).join('')}<div class="section-head"><h3>字段与条件对照</h3>${button('修改字段','edit-fields','','text-button')}</div><ul class="requirement-list">${idea.requirements.map(requirement=>`<li><span>${escapeHTML(requirement.label)}</span><span class="pill ${hasField(requirement.field)?'green':'amber'}">${hasField(requirement.field)?'字段已提供':requirement.status==='known'?'需核对字段':'尚未确认'}</span></li>`).join('')}</ul><div class="section-head"><h3>停止条件</h3></div><p class="subtle">${escapeHTML(idea.stop)}</p><div class="button-row">${button('先核对变量口径 →','show-variables','','primary') }${button('查看参考文献','return-papers')}</div>`;
}
function activeRule(idea,item) { return item.customRule || (item.ruleMode==='old'?idea.variables.oldRule:idea.variables.newRule); }
function variablesView(idea,item) {
  const variable=idea.variables,reviewed=item.reviewedRevision===item.ruleRevision,all=item.reviewChecks.length===variable.validation.length;
  const custom=item.customRule?`<div class="scope-label"><strong>本轮修改：</strong>${escapeHTML(item.customRule)}</div>`:'';
  return `<dl class="variable-meta"><dt>要测的概念</dt><dd>${escapeHTML(variable.concept)}</dd><dt>分析单位</dt><dd>${escapeHTML(variable.unit)}</dd><dt>所需字段</dt><dd>${escapeHTML(variable.fields.join('、'))}</dd></dl>
  <div class="section-head"><h3>比较两种构造口径</h3><span class="pill">当前 v${item.ruleRevision}</span></div>
  <div class="rule-compare"><div class="rule-card ${item.ruleMode==='old'?'chosen':''}"><label><input type="radio" name="rule-mode" value="old" ${item.ruleMode==='old'?'checked':''}>原口径 · 含待核对风险</label><p>${escapeHTML(variable.oldRule)}</p></div><div class="rule-card ${item.ruleMode==='revised'?'chosen':''}"><label><input type="radio" name="rule-mode" value="revised" ${item.ruleMode==='revised'?'checked':''}>候选修订口径</label><p>${escapeHTML(variable.newRule)}</p></div></div>
  ${custom}<div class="button-row">${button('修改当前口径','edit-rule','','text-button')}</div>
  <div class="result-illustration"><h4>解释状态：待解释 <span class="pill amber">待验证假设</span></h4><p>${escapeHTML(item.ruleMode==='old'?variable.illustrationBefore:variable.illustrationAfter)}</p><p>${escapeHTML(variable.risk)}</p></div>
  <div class="section-head"><h3>确认本轮验证计划</h3><small>确认规则，非确认数据通过检验</small></div>
  ${variable.validation.map((check,index)=>`<label class="review-check"><input type="checkbox" data-review-check="${index}" ${item.reviewChecks.includes(index)?'checked':''}>${escapeHTML(check)}</label>`).join('')}
  <div class="button-row">${button(reviewed?'本版口径已确认':'确认本版口径','approve-rule',all?'':'disabled title="请先逐项确认验证计划"','primary') }${button('记录下一步安排 →','show-decision')}</div>
  <p class="quiet-note">修改口径或数据条件后需要重新复核。是否满足真实数据检查，需在本地分析后判断。</p>`;
}
function showVariables() {
  if(!state.focus){toast('先选择研究方向');return;}state.step='screening';state.artifact='variables';state.screenView='variables';render();resultUpdated();
}
function changeRule(mode) {
  if(!canAct()){render();return;}const item=localIdea();if(item.ruleMode===mode&&!item.customRule)return;
  item.ruleMode=mode;item.customRule='';item.ruleRevision++;item.reviewChecks=[];item.reviewedRevision=null;
  logEvent('更改变量口径',mode==='old'?'切换为原口径':'切换为候选修订口径');render();resultUpdated();toast('口径已更新。原复核状态已失效，旧判断需重评。');
}
function editRule() {
  const idea=ideaById(),item=localIdea();openModal('修改当前变量口径',`<form id="rule-form"><p>保留你对聚合、清洗或分析单位的修改。保存会生成新版本，并要求重新复核。</p><label class="label" for="rule-text">当前口径</label><textarea id="rule-text" name="rule" class="wide-input" rows="7" maxlength="3000" required>${escapeHTML(activeRule(idea,item))}</textarea><div class="modal-actions">${button('取消','close-modal')}<button type="submit" class="primary">保存为新版本</button></div></form>`);
}
function saveRule(form) {
  if(!canAct())return;const value=String(new FormData(form).get('rule')||'').trim();if(!value){toast('请保留具体的变量构造规则');return;}
  const item=localIdea();if(value!==activeRule(ideaById(),item)){item.customRule=value;item.ruleRevision++;item.reviewChecks=[];item.reviewedRevision=null;logEvent('保存变量规则新版本',value);}
  closeModal();render();addMessage('user','把本轮变量口径改为：'+value);
  reply('修改已保留为口径 v'+item.ruleRevision+'。此前的复核不再适用于这一版。请重新确认验证计划；结果的解释状态仍为“待解释”。',{actions:[{label:'查看当前口径',action:'show-variables'}]});
}
function approveRule() {
  if(!canAct())return;const idea=ideaById(),item=localIdea();
  if(item.reviewChecks.length!==idea.variables.validation.length){toast('请先逐项确认验证计划');return;}
  item.reviewedRevision=item.ruleRevision;logEvent('确认变量口径','确认 v'+item.ruleRevision+' 的构造规则与检查计划；未执行真实数据检查');render();
  addMessage('user','确认口径 v'+item.ruleRevision+' 及其验证计划。真实数据检查仍待执行。');
  reply('已记录这版口径。现在可以确定下一步安排：先做最小验证、补充条件后再议，或暂缓当前路线。这个选择会和所依据的数据、文献及口径版本一起保存。',{actions:[{label:'记录研究安排',action:'show-decision'}]});
}
function clarifyIdea() {
  const idea=ideaById();if(!idea){toast('先选一条研究方向');return;}const item=localIdea();
  const selected=idea.clarification.key==='crossStoreId'?state.crossId:item.answer;
  openModal('核对这条方向的关键条件',`<p><strong>${escapeHTML(idea.title)}</strong></p><p>${escapeHTML(idea.clarification.label)}</p><form id="idea-clarify-form"><div class="radio-list">${idea.clarification.options.map(option=>`<label><input type="radio" name="answer" value="${option.value}" ${selected===option.value?'checked':''}>${escapeHTML(option.label)}</label>`).join('')}</div><p class="subtle">${escapeHTML(idea.clarification.unknownHint)}</p><label class="label" for="clarification-note">补充说明（可选）</label><textarea class="wide-input" id="clarification-note" name="note" rows="2" maxlength="1000" placeholder="例如：尚未向企业确认，可以先做字段覆盖检查">${escapeHTML(item.clarificationNote)}</textarea><div class="modal-actions">${button('稍后再说','close-modal')}<button type="submit" class="primary">记录并更新判断</button></div></form>`);
}
function saveIdeaClarification(form) {
  if(!canAct())return;const data=new FormData(form),item=localIdea(),idea=ideaById(),answer=String(data.get('answer')||'unknown'),note=String(data.get('note')||'').trim();
  if(item.answer!==answer||item.clarificationNote!==note){item.answer=answer;item.clarificationNote=note;item.evidenceRevision++;item.reviewedRevision=null;item.reviewChecks=[];}
  if(idea.clarification.key==='crossStoreId'&&state.crossId!==answer){state.crossId=answer;state.dataRevision++;invalidateDataReviews([1,2,12,13]);}
  closeModal();logEvent('确认方向条件',answerLabels[answer]+(note?'；'+note:''));render();
  addMessage('user',idea.clarification.label+'\n'+answerLabels[answer]+(note?'。'+note:''));
  reply(answer==='unmet'?'这一关键条件目前不满足。可以记录为“补充条件后再议”，或者暂缓以当前数据推进的路线。它不等于证明研究命题为假。':answer==='confirmed'?'这一条件已按你的确认更新。接下来仍需核对变量定义和构造口径，不能仅凭条件成立就认为理论解释得到了支持。':'这一条件保留为未知。研究安排会明确写出需要核实什么；不用为了推进流程而猜一个答案。',{actions:[{label:'查看变量口径',action:'show-variables'},{label:'记录下一步安排',action:'show-decision'}]});
}
function decisionView(idea,item) {
  const latest=latestDecision(),chosen=item.decisionChoice||'conditions',canValidate=item.reviewedRevision===item.ruleRevision&&currentAnswer()!=='unmet',reason=item.decisionReason||idea.decisionDrafts[chosen];
  return `${latest?planView(idea,latest):''}<form id="decision-form"><div class="section-head"><h3>${latest?'更新这一轮判断':'由你确定下一步'}</h3></div><div class="decision-options">${[['validate','先完成一项最小检查，再决定是否进入分析'],['conditions','明确缺失条件，保留当前方向'],['pause','暂不以当前数据推进，留下理由']].map(([value,description])=>`<label class="decision-option"><input type="radio" name="decision" value="${value}" ${chosen===value?'checked':''} ${value==='validate'&&!canValidate?'disabled':''}><span><strong>${decisionLabels[value]}</strong><small>${value==='validate'&&!canValidate?(currentAnswer()==='unmet'?'关键条件不满足，先补条件或暂缓':'先在变量页确认本版口径'):description}</small></span></label>`).join('')}</div><label class="label" for="decision-reason">判断理由（已预填，可修改）</label><textarea id="decision-reason" name="reason" class="wide-input" rows="3" maxlength="2000" required>${escapeHTML(reason)}</textarea><div class="button-row"><button type="submit" class="primary">保存研究安排</button>${button('回看变量口径','show-variables')}</div></form>`;
}
function planView(idea,decision) {
  const stale=isStale(decision,idea.id);
  return `<article class="plan-card"><div class="plan-top"><span class="eyebrow">研究者判断 · 第 ${decision.version} 版 ${stale?'· 需重评':''}</span><h3>${decisionLabels[decision.choice]}</h3></div><div class="plan-body"><p>${escapeHTML(decision.reason)}</p><h4>下一步</h4><ol>${decision.steps.map(step=>`<li>${escapeHTML(step)}</li>`).join('')}</ol><h4>停止条件</h4><p>${escapeHTML(decision.stop)}</p><h4>所依据的版本</h4><p>数据 v${decision.snapshot.data} · 参考集合 v${decision.snapshot.evidence} · 变量口径 v${decision.snapshot.rule}</p><p class="quiet-note">关键条件：${answerLabels[decision.answer]}。${decision.paperIds.length} 条参考资料。未进行真实数据分析。</p><div class="button-row">${button('查看判断历史','decision-history') }${button('带着判据再讨论 →','new-round')}</div></div></article>`;
}
function saveDecision(form) {
  if(!canAct())return;const data=new FormData(form),choice=String(data.get('decision')||''),reason=String(data.get('reason')||'').trim(),item=localIdea(),idea=ideaById();
  if(!decisionLabels[choice]||!reason){toast('请选择下一步并保留判断理由');return;}
  if(choice==='validate'&&(item.reviewedRevision!==item.ruleRevision||currentAnswer()==='unmet')){toast('请先核对关键条件并确认当前口径');return;}
  const decision={id:uid(),version:item.decisions.length+1,choice,reason,snapshot:snapshot(idea.id),answer:currentAnswer(),paperIds:[...item.selectedPapers],rule:activeRule(idea,item),steps:[...idea.nextSteps],stop:idea.stop,at:new Date().toISOString(),round:state.round};
  item.decisions.push(decision);item.decisionChoice=choice;item.decisionReason=reason;
  if(state.work)state.work.status=scopeIds().every(id=>{const saved=state.ideaState[id]?.decisions.at(-1);return saved&&!isStale(saved,id);})?'complete':'review';
  if(choice!=='validate')state.criteria.push({id:uid(),ideaId:idea.id,decisionId:decision.id,title:idea.title,reason,condition:idea.criterion,answer:decision.answer,snapshot:decision.snapshot,round:state.round,at:decision.at});
  logEvent('保存研究安排',decisionLabels[choice]+'；'+reason);render();
  addMessage('user',decisionLabels[choice]+'。理由：'+reason);
  reply('已保存这次判断，以及它所依据的数据条件、参考资料和变量口径版本。'+(choice==='validate'?'下一步按已确认的计划做最小检查，检查结果回来后再更新判断。':'暂缓或补条件的理由也已进入判据记录，下一轮遇到这条方向时会提醒你核对适用条件。'),{actions:[{label:'带着判据再讨论',action:'new-round'},{label:'导出本轮记录',action:'export'}],after:resultUpdated});
}
function showSource(id) {
  const idea=ideaById(id);if(!idea)return;
  const original=idea.existingText||{};
  const values=Object.entries(original).map(([key,value])=>`<tr><th scope="row">${escapeHTML(key)}</th><td>${escapeHTML(typeof value==='object'?JSON.stringify(value):value)}</td></tr>`).join('');
  openModal('方向原文 · 只读保留',`<p class="subtle">现有网页文字与 Word 原文分别保留。新增建议不会改写这两份来源。</p><details open><summary class="source-heading">Word 原文</summary><h3>${escapeHTML(idea.sourceTitle)}</h3><div class="source-text space">${idea.sourceParagraphs.map(paragraph=>`<p>${escapeHTML(paragraph)}</p>`).join('')}</div></details><details><summary class="source-heading">现有网页文字（逐字段保留）</summary><table class="source-table"><caption class="sr-only">现有网页 idea 内容</caption><tbody>${values}</tbody></table></details>`);
}
function showCriteria() {
  openModal('此前留下的判断条件',state.criteria.length?`<p>这些记录只在相同条件下提醒。字段、文献或规则改变后，需重新评估。</p>${state.criteria.map(record=>`<div class="condition-box"><h4>Idea ${record.ideaId} · ${escapeHTML(record.title)}</h4><p>${escapeHTML(record.reason)}</p><p>适用条件：${escapeHTML(record.condition)}</p><p>第 ${record.round} 轮 · ${JSON.stringify(record.snapshot)===JSON.stringify(snapshot(record.ideaId))?'当前条件版本一致，仍须人工判断':'条件版本已变化，需重评'}</p><button type="button" data-action="reopen-idea" data-id="${record.ideaId}">重新讨论这个方向</button></div>`).join('')}`:'<p>还没有保存的判据。对一条方向记录“补条件”或“暂缓”后，理由会留在这里。</p>');
}
function newRound() {
  if(!canAct())return;if(!state.events.some(event=>event.action==='保存研究安排')){toast('先保存一条研究安排，再开启下一轮');return;}
  state.round++;state.step='literature';state.artifact='map';state.literatureView='map';state.branch='all';closeModal();render();
  if(state.work){state.work={...state.work,id:uid(),goal:'带着已有判据，重新判断本轮方向的适用条件和最小验证安排。',status:'draft',cursor:0,token:state.work.token+1,waiting:null,follow:true,plan:taskStages.map(label=>({label,status:'pending'}))};render();}
  logEvent('开启下一轮讨论','带入 '+state.criteria.length+' 条有条件的判据',null);
  addMessage('user','带着这轮留下的条件，开始下一轮讨论。');
  reply('已开启第 '+state.round+' 轮。方向图保留全部 13 条设想，带菱形标记的方向有此前留下的判据。\n\n如果条件已经改变，可以先校正数据或补充说明，再重新评估这条方向。',{actions:[{label:'查看已有判据',action:'criteria'},{label:'修改数据条件',action:'edit-fields'}],after:resultUpdated});
}
function showHistory() {
  openModal('本轮操作与协作记录',`<p class="subtle">查看本轮操作、条件修改和确认记录。</p><ol class="timeline space">${state.events.slice().reverse().map(event=>`<li><time>${new Date(event.at).toLocaleString('zh-CN',{hour12:false})}</time><b>${escapeHTML(event.action)}</b><div>${escapeHTML(event.detail)}</div></li>`).join('')||'<li>尚未开始操作。</li>'}</ol>`);
}
function decisionHistory() {
  const item=localIdea();openModal('研究判断的版本记录',item.decisions.length?item.decisions.slice().reverse().map(decision=>`<div class="condition-box"><h4>第 ${decision.version} 版 · ${decisionLabels[decision.choice]} ${isStale(decision,state.focus)?'· 需重评':''}</h4><p>${escapeHTML(decision.reason)}</p><p>数据 v${decision.snapshot.data} / 参考 v${decision.snapshot.evidence} / 口径 v${decision.snapshot.rule}</p><details><summary>当时的变量口径</summary><p>${escapeHTML(decision.rule)}</p></details></div>`).join(''):'<p>这个方向还没有保存的研究判断。</p>');
}
function about() {
  openModal('使用帮助',`<p>可以从数据、研究想法、文献或分析结果开始。研究材料可随时查看、编辑、比较和保存。</p><p>当前使用本机规则整理研究条件。自由对话与实时检索需要连接相应服务；论文导入、正文提取和关键词检索在本机完成。</p><p>参考案例中的研究建议仍需验证；保存变量口径不代表统计检验已经完成。</p><p>知识库保留在当前浏览器。可导出 JSON 备份研究记录和已提取的文字，原始 PDF 需单独保留。</p>`);
}
function showExport() {
  openModal('导出与恢复',`<p>下载本轮对话、数据条件、参考集合、变量口径、判断历史与知识库文字。不包含 PDF 附件或原始交易记录。</p><div class="button-row">${button('下载完整记录 JSON','download-json','','primary') }${button('下载研究安排 Markdown','download-summary')}</div><div class="section-head"><h3>恢复研究记录</h3></div><p class="subtle">导入会替换研究会话，并将资料合并到本机知识库。</p><div class="button-row">${button('选择记录文件','import-json')}</div>`);
}
function download(name,content,type) {
  const url=URL.createObjectURL(new Blob([content],{type}));const anchor=document.createElement('a');anchor.href=url;anchor.download=name;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportJSON() {
  if(activeRun){toast('先完成当前回复，再导出完整记录');return;}
  logEvent('导出记录','下载研究记录 JSON',null);
  download('问径-研究记录.json',JSON.stringify({prototype:'wenjing-interactive',version:2,notice:'研究建议尚待验证；资料检索限于本机已收录条目，尚未分析原始交易记录',exportedAt:new Date().toISOString(),state},null,2),'application/json');toast('已下载研究记录');
}
function exportSummary() {
  const lines=['# 问径 · 本轮研究安排','','> 研究建议尚待验证；资料检索限于本机已收录条目，尚未分析原始交易记录。','',state.dataset?'数据说明：'+state.dataset.description:'尚未提交数据说明',''];
  DATA.ideas.forEach(idea=>{const decisions=state.ideaState[idea.id]?.decisions;if(!decisions?.length)return;const decision=decisions.at(-1);lines.push('## '+idea.title,'',decisionLabels[decision.choice]+(isStale(decision,idea.id)?'（条件已变化，需重评）':''),'',decision.reason,'','下一步：',...decision.steps.map((step,index)=>(index+1)+'. '+step),'','停止条件：'+decision.stop,'','变量口径：'+decision.rule,'','参考：',...decision.paperIds.map(id=>{const paper=paperById(id);return paper?'- '+paper.title+(paper.url?' ('+paper.url+')':''):'- 未知资料';}), '');});
  download('问径-研究安排.md',lines.join('\n'),'text/markdown;charset=utf-8');toast('已下载研究安排');
}
function validateImported(payload) {
  if(payload?.prototype!=='wenjing-interactive'||![1,2].includes(payload.version)||![1,2].includes(payload.state?.schemaVersion))throw new Error('请选择问径导出的 JSON 记录');
  const input=payload.state;const importedDocs=validLibraryDocs(input.libraryDocs||[]);if(!['data','literature','screening'].includes(input.step)||!Array.isArray(input.messages)||!Array.isArray(input.events)||!Array.isArray(input.criteria)||!input.ideaState||typeof input.ideaState!=='object')throw new Error('记录结构不完整');
  if(input.messages.length>1000||input.events.length>2000||input.criteria.length>1000)throw new Error('记录条目过多');
  if(input.focus!==null&&!DATA.ideas.some(idea=>idea.id===input.focus))throw new Error('方向编号无效');
  if(!Number.isInteger(input.dataRevision)||input.dataRevision<0||!Number.isInteger(input.round)||input.round<1)throw new Error('版本信息无效');
  if(!['confirmed','unmet','unknown'].includes(input.crossId)||!Array.isArray(input.visited)||input.visited.some(step=>!['data','literature','screening'].includes(step)))throw new Error('数据条件无效');
  if(input.dataset&&(!Array.isArray(input.dataset.fields)||input.dataset.fields.some(field=>typeof field!=='string')||typeof input.dataset.description!=='string'))throw new Error('数据说明无效');
  if(typeof input.dataConfirmed!=='boolean'||!['map','papers','compare'].includes(input.literatureView)||!['checks','variables','decision'].includes(input.screenView)||!['all',...branches.map(branch=>branch.id)].includes(input.branch))throw new Error('页面状态无效');
  for(const name of ['queries','searchFilters'])if(!input[name]||typeof input[name]!=='object'||Object.values(input[name]).some(value=>typeof value!=='string'))throw new Error('检索说明无效');
  const validSnapshot=value=>value&&['data','evidence','rule'].every(key=>Number.isInteger(value[key])&&value[key]>=0);
  input.events.forEach(event=>{if(!event||typeof event.action!=='string'||typeof event.detail!=='string'||!Number.isFinite(Date.parse(event.at)))throw new Error('操作记录无效');});
  const allowedActions=new Set(['explore','clarify-data','edit-fields','about','history','show-map','criteria','search-papers','compare','start-screening','source','show-variables','clarify-idea','show-decision','new-round','export','reset-query','undo-paper','delegate-example','offer-task','start-task','edit-task','pause-task','resume-task','continue-unknown','open-map','open-papers','open-variables','open-plan','accept-proposal','edit-proposal','keep-proposal']);
  input.messages.forEach(message=>{
    if(!['user','assistant'].includes(message.role)||typeof message.text!=='string'||message.text.length>20000||!/^[a-zA-Z0-9_-]+$/.test(message.id))throw new Error('对话记录无效');
    message.status='done';
    message.actions=(Array.isArray(message.actions)?message.actions:[]).filter(action=>allowedActions.has(action.action)&&typeof action.label==='string').map(action=>({label:action.label,action:action.action,id:DATA.ideas.some(idea=>idea.id===Number(action.id))?Number(action.id):undefined,artifact:['data','map','papers','variables','plan'].includes(action.artifact)?action.artifact:undefined}));
    if(message.task&&(!Array.isArray(message.task.steps)||typeof message.task.label!=='string'||message.task.steps.some(step=>typeof step!=='string')))throw new Error('任务记录无效');
    if(message.task&&['input','output','boundary'].some(key=>message.task[key]!==undefined&&typeof message.task[key]!=='string'))throw new Error('任务输入输出无效');
  });
  Object.entries(input.ideaState).forEach(([id,item])=>{
    const idea=DATA.ideas.find(value=>value.id===Number(id));if(!idea||!item||!['confirmed','unmet','unknown'].includes(item.answer)||!['old','revised'].includes(item.ruleMode)||!Array.isArray(item.selectedPapers)||!Array.isArray(item.reviewChecks)||!Array.isArray(item.decisions))throw new Error('方向状态无效');
    if(item.selectedPapers.some(paperId=>!paperById(paperId,importedDocs))||item.reviewChecks.some(index=>!Number.isInteger(index)||index<0||index>=idea.variables.validation.length))throw new Error('参考资料或验证计划无效');
    if(!Number.isInteger(item.ruleRevision)||!Number.isInteger(item.evidenceRevision)||item.ruleRevision<1||item.evidenceRevision<1)throw new Error('方向版本无效');
    if(typeof item.customRule!=='string'||typeof item.clarificationNote!=='string'||typeof item.decisionReason!=='string'||!decisionLabels[item.decisionChoice]||(item.reviewedRevision!==null&&!Number.isInteger(item.reviewedRevision)))throw new Error('方向说明无效');
    item.decisions.forEach(decision=>{if(!decisionLabels[decision.choice]||typeof decision.reason!=='string'||!validSnapshot(decision.snapshot)||!Array.isArray(decision.steps)||decision.steps.some(step=>typeof step!=='string')||!Array.isArray(decision.paperIds)||decision.paperIds.some(paperId=>!paperById(paperId,importedDocs))||typeof decision.stop!=='string'||typeof decision.rule!=='string'||!Number.isInteger(decision.version)||decision.version<1||!Number.isInteger(decision.round)||!['confirmed','unmet','unknown'].includes(decision.answer))throw new Error('判断记录无效');});
  });
  input.criteria.forEach(record=>{if(!DATA.ideas.some(idea=>idea.id===record.ideaId)||!validSnapshot(record.snapshot)||typeof record.reason!=='string'||typeof record.condition!=='string'||typeof record.title!=='string'||!Number.isInteger(record.round))throw new Error('判据记录无效');});
  if(input.step!=='data'&&!input.dataset&&input.artifact!=='papers')throw new Error('缺少研究上下文');
  if(input.step==='screening'&&!input.focus)throw new Error('缺少正在讨论的方向');
  const restored=makeState();for(const key of Object.keys(restored))if(Object.hasOwn(input,key))restored[key]=input[key];
  restored.libraryDocs=validLibraryDocs([...new Map([...knowledgeStore.docs,...importedDocs].map(doc=>[doc.id,doc])).values()]);restored.searchScope=scopeNames[input.searchScope]?input.searchScope:'all';restored.mobileView='chat';return restoreWorkspaceState(restored,payload.version);
}
async function importRecord(file) {
  if(!file)return;if(activeRun){toast('先完成当前回复，再导入记录');return;}if(file.size>25*1024*1024){toast('请选择小于 25MB 的研究记录');return;}
  try{const payload=JSON.parse(await file.text()),restored=validateImported(payload);state=restored;await adoptLibrary(restored.libraryDocs);undoAction=null;closeModal();renderAllMessages();render();logEvent('恢复研究记录','从 JSON 恢复研究讨论',null);toast('已恢复记录');}catch(error){toast('导入失败：'+error.message);}finally{$('#record-file').value='';}
}
function resetApp(confirm=false) {
  if(!confirm){openModal('新建研究讨论？',`<p>当前会话会清空。需要保留判断和对话时，可以先下载记录。</p><div class="modal-actions">${button('取消','close-modal') }${button('先导出','download-json') }${button('重新开始','confirm-reset','','danger-button')}</div>`);return;}
  if(activeRun)clearTimeout(activeRun.timer);activeRun=null;undoAction=null;state=makeState();closeModal();$('#messages').innerHTML='';runBar();render();
  addMessage('assistant','告诉我你已有的数据、想法、文献或分析结果。只说一个模糊现象也可以，我会先帮你把问题说清楚。折扣零售案例可从右侧打开。');
}
function sendText(text) {
  if(!text.trim())return;const value=text.trim();if(routeResearchInput(value)){$('#composer').value='';return;}if(!canAct())return;$('#composer').value='';
  if(!state.dataset){startDataset(value,true);return;}
  if(state.dataset.kind==='custom-note'){
    addMessage('user',value);state.startBrief=value;logEvent('补充研究问题',value,null);
    reply('已把这项说明加入研究上下文。下一步请明确想解释的现象、分析单位，以及至少一个可观察的结果变量；如果你想迁移文献方法，也可上传论文。尚未执行统计分析；方向和结论仍需结合数据核对。');
    return;
  }
  if(/原文|word/i.test(value)&&state.focus){addMessage('user',value);showSource(state.focus);return;}
  if(/变量|口径|清洗|聚合/.test(value)&&state.focus){addMessage('user',value);showVariables();reply('已打开这条方向的变量构造方案。可以比较两种口径、修改规则，并确认下一步需要执行哪些检查。');return;}
  if(/比较|对照/.test(value)&&state.focus){comparePapers();return;}
  if(/文献|已有研究|检索/.test(value)&&state.focus){searchPapers();return;}
  if(/方向|发散|brainstorm/i.test(value)&&state.dataConfirmed){explore();return;}
  if(/判断|筛选|下一步/.test(value)&&state.focus){startScreening();return;}
  addMessage('user',value);logEvent('补充研究说明',value);
  reply('这条补充已保留在本轮记录中。研究条件尚需核对，当前没有新增已完成的分析。\n\n如果它改变了可用字段或研究条件，请通过下方操作更新；对应方向的判断会一起标记为需重评。',{actions:[{label:'更新数据字段',action:'edit-fields'},...(state.focus?[{label:'更新这条方向的条件',action:'clarify-idea'}]:[{label:'确认数据条件',action:'clarify-data'}])]});
}
function handleAction(action,id) {
  if(handleWorkspaceAction(action,id))return;
  const ongoingAllowed=['stop','resume','skip-stream','close-modal','about','history','source','export','reset','confirm-reset','copy-message'];
  if(activeRun&&!ongoingAllowed.includes(action)){if(activeRun.paused)abandonRun();else{toast('先点“立即显示”完成回复，或停止后继续生成');return;}}
  switch(action){
    case 'home':setStep('data');break;
    case 'start-example':startDataset();break;
    case 'clarify-data':clarifyData();break;
    case 'edit-fields':editFields();break;
    case 'explore':explore();break;
    case 'focus-idea':focusIdea(id);break;
    case 'search-papers':searchPapers();break;
    case 'show-map':openArtifact('map');break;
    case 'return-papers':state.literatureView='papers';openArtifact('papers');break;
    case 'source':showSource(id||state.focus);break;
    case 'compare':comparePapers();break;
    case 'reset-query':if(state.focus){state.queries[state.focus]=ideaById().literature.query;state.searchFilters[state.focus]='';state.showAllPapers=false;render();}break;
    case 'start-screening':startScreening();break;
    case 'clarify-idea':clarifyIdea();break;
    case 'show-variables':showVariables();break;
    case 'show-decision':if(state.focus){state.step='screening';state.artifact='plan';state.screenView='decision';render();resultUpdated();}break;
    case 'edit-rule':editRule();break;
    case 'approve-rule':approveRule();break;
    case 'decision-history':decisionHistory();break;
    case 'criteria':showCriteria();break;
    case 'reopen-idea':closeModal();state.step='literature';focusIdea(id);break;
    case 'new-round':newRound();break;
    case 'history':showHistory();break;
    case 'copy-message':{
      const message=state.messages.find(item=>item.id===id);
      if(message)navigator.clipboard.writeText(message.text).then(()=>toast('已复制这条消息')).catch(()=>toast('复制失败，请手动选中文字'));
      break;
    }
    case 'about':about();break;
    case 'stop':stopRun();break;
    case 'resume':resumeRun();break;
    case 'skip-stream':finishRun();break;
    case 'close-modal':closeModal();break;
    case 'export':showExport();break;
    case 'download-json':exportJSON();break;
    case 'download-summary':exportSummary();break;
    case 'import-json':$('#record-file').click();break;
    case 'reset':resetApp();break;
    case 'confirm-reset':resetApp(true);break;
    case 'undo-paper':if(undoAction){const undo=undoAction,item=localIdea(undo.ideaId);item.selectedPapers=undo.value;item.evidenceRevision++;undoAction=null;logEvent('撤销参考集合调整','恢复上一版选择',undo.ideaId);render();toast('已撤销；既有判断仍需按当前版本复核');}else toast('没有可撤销的参考调整');break;
  }
}
document.addEventListener('click',event=>{
  const buttonElement=event.target.closest('button');if(!buttonElement)return;
  if(buttonElement.dataset.artifact){openArtifact(buttonElement.dataset.artifact,Number(buttonElement.dataset.id)||undefined);return;}
  if(buttonElement.dataset.mobile){setMobile(buttonElement.dataset.mobile);return;}
  if(buttonElement.dataset.step){setStep(buttonElement.dataset.step);return;}
  if(buttonElement.dataset.branch){state.branch=buttonElement.dataset.branch;render();return;}
  if(buttonElement.dataset.screen){state.screenView=buttonElement.dataset.screen;render();return;}
  if(['library-all','open-library','close-library','upload-papers','seed-library','view-document','save-source','trash-document','restore-document','search-library-web','clear-source-query','open-original'].includes(buttonElement.dataset.action))return;
  if(buttonElement.dataset.action)handleAction(buttonElement.dataset.action,buttonElement.dataset.messageId||Number(buttonElement.dataset.id)||undefined);
});
document.addEventListener('change',event=>{
  const element=event.target;
  if(element.id==='artifact-idea-select'){state.focus=Number(element.value);localIdea();render();return;}
  if(element.matches('[data-paper]'))togglePaper(element.dataset.paper,element.checked);
  if(element.matches('[data-action="all-papers"]')){state.showAllPapers=element.checked;render();}
  if(element.matches('[name="rule-mode"]'))changeRule(element.value);
  if(element.matches('[data-review-check]')){
    if(!canAct()){render();return;}const item=localIdea(),index=Number(element.dataset.reviewCheck);
    item.reviewChecks=element.checked?[...new Set([...item.reviewChecks,index])]:item.reviewChecks.filter(value=>value!==index);
    if(!element.checked)item.reviewedRevision=null;render();
  }
  if(element.matches('[name="decision"]')){const item=localIdea();item.decisionChoice=element.value;item.decisionReason=ideaById().decisionDrafts[element.value];render();}
});
document.addEventListener('input',event=>{if(event.target.id==='decision-reason')localIdea().decisionReason=event.target.value;});
document.addEventListener('submit',event=>{
  event.preventDefault();const form=event.target;
  if(form.id==='composer-form')sendText($('#composer').value);
  if(form.id==='data-clarify-form')confirmData(String(new FormData(form).get('crossId')));
  if(form.id==='fields-form')saveFields(form);
  if(form.id==='query-form')runQuery(form);
  if(form.id==='idea-clarify-form')saveIdeaClarification(form);
  if(form.id==='rule-form')saveRule(form);
  if(form.id==='decision-form')saveDecision(form);
});
$('#composer').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();sendText(event.target.value);}});
$('#record-file').addEventListener('change',event=>importRecord(event.target.files[0]));
$('#modal').addEventListener('close',()=>{modalContext=null;});
$('#modal').addEventListener('click',event=>{if(event.target===$('#modal')){const bounds=$('#modal').getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)closeModal();}});
