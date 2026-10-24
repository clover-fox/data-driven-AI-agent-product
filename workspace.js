/* v2 研究任务控制与持续成果。预置分支，全部在本地执行。 */
const artifactInfo={
  data:{title:'数据说明',stage:'data',subtitle:'数据说明'},
  map:{title:'方向图',stage:'literature',subtitle:'研究方向'},
  papers:{title:'文献对照',stage:'literature',subtitle:'文献'},
  variables:{title:'变量方案',stage:'screening',subtitle:'变量方案'},
  plan:{title:'研究安排',stage:'screening',subtitle:'研究安排'}
};
const taskStages=['整理数据条件','展开方向与文献线索','检查可行性与竞争解释','准备变量方案与研究安排'];
let renderedWorkspace={key:null,html:null};
const exampleGoal='根据这份数据说明，展开研究方向，再结合文献判断哪些值得先做。先保留未知条件，遇到会改变判断的问题再问我。';
const aliases={1:['心理预算','预算重置'],2:['情境返回','偏好返回'],3:['属性忠诚','品牌切换'],4:['相对不公平','价格公平'],5:['身份识别','虚假留存','识别机制'],6:['风险信息','语义泛化','产地'],7:['社会日历','补班'],8:['小包装','自控'],9:['信任对象','信任迁移'],10:['场景完成','停止购物'],11:['效期','使用机会'],12:['购物技能','布局'],13:['社会可见','隐私','舍近求远']};
function scopeIds(){return state.discussion.length?[...state.discussion]:DATA.ideas.map(idea=>idea.id);}
function safeWorkspaceHTML(html){return window.DOMPurify?DOMPurify.sanitize(html,{ADD_ATTR:['target']}):html;}
function taskIO(task){
  if(!task.input&&!task.output)return '';
  return `<div class="task-io">${task.input?'<p><b>输入</b> '+escapeHTML(task.input)+'</p>':''}${task.output?'<p><b>产出</b> '+escapeHTML(task.output)+'</p>':''}${task.boundary?'<p class="task-boundary">'+escapeHTML(task.boundary)+'</p>':''}</div>`;
}
function workspaceSuggestions(){
  if(!state.dataset)return [];
  if(state.dataset.kind==='custom-note')return [['校正已提供字段','edit-fields'],['查看文献资料','open-papers']];
  if(state.work?.status==='draft')return [['开始这轮任务','start-task'],['调整任务计划','edit-task']];
  if(state.work?.status==='waiting')return [['保留未知，继续','continue-unknown'],['确认数据条件','clarify-data']];
  if(['running','paused'].includes(state.work?.status))return [['ID 不能跨店连接','say-cross-unmet'],['只比较属性忠诚和身份识别','say-scope'],['先看依据的文献','inspect-papers']];
  return [['ID 不能跨店连接','say-cross-unmet'],['只比较属性忠诚和身份识别','say-scope'],['只讨论能观察的现象','say-observations']];
}
function renderTaskBar(){
  const element=$('#research-task'),work=state.work;
  if(!work){element.hidden=true;return;}
  element.hidden=false;
  const names={draft:'计划待确认',running:'正在推进',waiting:'等待一个关键确认',paused:'已暂停',review:'材料已准备，等待你审阅',complete:'本轮安排已记录'};
  const complete=work.plan.filter(step=>step.status==='done').length;
  element.innerHTML=`<div class="task-topline"><span class="task-dot ${work.status==='running'?'working':''}"></span><strong>本轮任务</strong><span>${names[work.status]||'已记录'}</span>${work.status==='running'?button('暂停','pause-task','','task-mini'):work.status==='paused'?button('继续','resume-task','','task-mini'):work.status==='draft'?button('开始','start-task','','task-mini'):''}</div><details class="task-plan" ${work.status==='draft'?'open':''}><summary><span>${escapeHTML(work.goal)}</span><small>${complete} / 4</small></summary><ol>${work.plan.map((step,index)=>`<li class="${step.status}"><span>${step.status==='done'?'✓':step.status==='running'?'◌':index+1}</span>${escapeHTML(step.label)}<small>${step.status==='done'?'完成':step.status==='running'?'进行中':step.status==='waiting'?'待确认':'待处理'}</small></li>`).join('')}</ol></details><div class="context-chips"><span>数据 v${state.dataRevision}</span><span>跨店 ID：${answerLabels[state.crossId]}</span><span>讨论 ${scopeIds().length} 个方向</span>${state.constraints.observationsOnly?'<span>仅可观察现象</span>':''}${state.queuedRequests.length?'<span>'+state.queuedRequests.length+' 条请求排队中</span>':''}</div>`;
}
function openArtifact(type,id,follow=false){
  if(!artifactInfo[type])return;closeKnowledge();
  if(id&&ideaById(id)){state.focus=Number(id);localIdea();}
  state.artifact=type;state.step=artifactInfo[type].stage;
  state.emergedArtifacts??=['data'];if(!state.emergedArtifacts.includes(type))state.emergedArtifacts.push(type);
  if(!state.visited.includes(state.step))state.visited.push(state.step);
  if(state.work)state.work.follow=follow;
  if(type==='map')state.literatureView='map';
  if(type==='papers'&&state.literatureView==='map')state.literatureView='papers';
  if(type==='variables')state.screenView='variables';
  if(type==='plan'&&state.screenView==='variables')state.screenView='decision';
  render();setMobile('result');
}
function followArtifact(type){
  if(!state.work?.follow)return;
  state.artifact=type;state.step=artifactInfo[type].stage;
  state.emergedArtifacts??=['data'];if(!state.emergedArtifacts.includes(type))state.emergedArtifacts.push(type);
  if(!state.visited.includes(state.step))state.visited.push(state.step);
}
function renderWorkspace(){
  const type=artifactInfo[state.artifact]?state.artifact:'data',info=artifactInfo[type];
  $('#result-eyebrow').textContent=!state.dataset&&type==='data'?'起点':({data:'数据',literature:'文献',screening:'筛选'})[info.stage];
  $('#result-title').textContent=!state.dataset&&type==='data'?'你可以从哪里开始？':info.subtitle;
  $('#tab-data').textContent=state.dataset?'数据说明':'研究起点';
  const pending=pendingProposals().length;
  $('#result-status').textContent=!state.dataset&&type==='data'?'自由输入':type==='variables'?(pending?pending+' 项待审阅':'口径与检查计划'):type==='papers'?'知识库与参考资料':type==='plan'?'研究者作最终判断':'持续保留的研究材料';
  $('#review-count').textContent=pending?'('+pending+')':'';
  const available=new Set(state.emergedArtifacts||['data']);available.add(type);
  document.querySelectorAll('#artifact-tabs [data-artifact]').forEach(tab=>{const selected=tab.dataset.artifact===type;tab.hidden=!available.has(tab.dataset.artifact);tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;});
  $('#artifact').setAttribute('aria-labelledby','tab-'+type);
  let content;
  if(type==='papers')content=(state.focus?ideaSelector():'')+papersView();
  else if(!state.dataset)content=type==='data'?workspaceWelcome():emptyWorkspace(type);
  else if(type==='data')content=dataView();
  else if(type==='map')content=workspaceMap();
  else if(type==='papers')content=state.focus?ideaSelector()+papersView():emptyWorkspace(type);
  else if(type==='variables')content=state.focus?proposalView():emptyWorkspace(type);
  else content=state.focus?researchPlanView():emptyWorkspace(type);
  const key=type+':'+state.focus+':'+state.literatureView;
  if(renderedWorkspace.key!==key||renderedWorkspace.html!==content){$('#artifact').innerHTML=safeWorkspaceHTML(content);renderedWorkspace={key,html:content};}
}
function workspaceWelcome(){
  if(state.startBrief)return `<div class="welcome-art"><p class="art-intro">已开始澄清研究问题。继续在左侧补充研究对象、已有材料或预期结果。</p><div class="example-card"><h3>当前需要的材料</h3><p>数据字段或样本说明、参考文献、已有分析结果，提供其中一项即可。相关材料出现后，右侧会逐步生成对应的工作页。</p></div></div>`;
  return `<div class="welcome-art"><p class="art-intro">可以直接描述研究问题，或从下面选择一个起点。</p><div class="start-list"><button type="button" data-action="start-idea">只有模糊想法 <small>先澄清现象、对象与证据</small></button><button type="button" data-action="start-data-direction">已有数据和方向 <small>先判断数据能否支持</small></button><button type="button" data-action="start-paper-method">已有文献方法 <small>对照自己的数据条件</small></button><button type="button" data-action="start-surprise">结果不符合预期 <small>回看分析单位与替代解释</small></button></div><div class="example-card"><h3>折扣零售研究案例</h3><p>案例材料包含字段、13 个候选方向、文献线索与变量方案。</p>${button('打开研究案例','delegate-example','','primary')}<p class="quiet-note">你也可以直接输入自己的研究问题与数据条件。</p></div></div>`;
}
function emptyWorkspace(type){
  return `<div class="empty-state"><strong>${escapeHTML(artifactInfo[type].title)}会保留在这里</strong><p>开始一轮研究任务后，助手会把整理好的材料放入对应标签。</p><div class="button-row">${button(state.dataset?'准备这轮研究材料':'打开折扣零售案例',state.dataset?'offer-task':'delegate-example','','primary')}</div></div>`;
}
function ideaSelector(){
  return `<div class="material-context"><label for="artifact-idea-select">当前展开</label><select id="artifact-idea-select">${DATA.ideas.map(idea=>`<option value="${idea.id}" ${idea.id===state.focus?'selected':''}>${String(idea.id).padStart(2,'0')} · ${escapeHTML(idea.title)}</option>`).join('')}</select></div>`;
}
function expandIdeaBranch(id){const branch=branches.find(item=>item.ids.includes(Number(id)));if(branch&&!state.expandedBranches.includes(branch.id))state.expandedBranches.push(branch.id);}
function workspaceMap(){
  const ids=scopeIds(),focused=ideaById(),selected=state.discussion.length>0;
  return `${state.criteria.length?'<div class="criterion-banner">带入 '+state.criteria.length+' 条有条件的判据 · '+button('查看','criteria','','text-button')+'</div>':''}<div class="map-root"><strong>数据与文献 → 候选问题</strong><small>4 个主题 · 13 条原有方向</small></div>${selected?'<div class="scope-label">本轮聚焦 '+ids.map(id=>'Idea '+id).join('、')+'。其他方向仍可查看。 '+button('恢复全部方向','scope-all','','text-button')+'</div>':''}<div class="section-head"><h3>研究方向</h3>${button(state.expandedBranches.length===4?'收起主题':'展开全部主题','toggle-branches','','text-button')}</div><div class="branch-tree">${branches.map(branch=>`<details class="branch-detail" data-branch-detail="${branch.id}" ${state.expandedBranches.includes(branch.id)?'open':''}><summary><span>${branch.title}</span><small>${branch.ids.length} 个方向</small></summary><div class="branch-nodes">${branch.ids.map(id=>{const idea=ideaById(id),condition=currentAnswer(id),record=state.ideaState[id]?.decisions?.at(-1);return `<button type="button" class="idea-node ${state.focus===id?'active':''}" data-action="focus-idea" data-id="${id}" aria-pressed="${state.focus===id}"><span class="number">${String(id).padStart(2,'0')}</span><span class="idea-label">${escapeHTML(idea.title)}</span>${selected&&ids.includes(id)?'<span class="pill">本轮</span>':''}${condition==='unmet'?'<span class="pill amber">补条件</span>':record?'<span role="img" aria-label="已有判断">◇</span>':''}</button>`;}).join('')}</div></details>`).join('')}</div>${focused?`<div class="selected-preview"><span class="pill">当前展开 · Idea ${focused.id}</span><h3>${escapeHTML(focused.title)}</h3><p>${escapeHTML(focused.question)}</p><div class="direction-criteria"><div><b>数据条件</b><span>${answerLabels[currentAnswer()]}</span></div><div><b>理论线索</b><span>${escapeHTML(focused.existingText?.theory||'待核验')}</span></div><div><b>最小投入</b><span>${escapeHTML(focused.nextSteps?.[0]||'待讨论')}</span></div><div><b>兴趣</b><span>由研究者判断</span></div></div><div class="button-row">${button('查看文献依据','open-papers','','primary') }${button('原文','source','data-id="'+focused.id+'"','text-button')}</div></div>`:''}${selected?scopeComparison():''}<p class="quiet-note">13 条原有文字与 Word 原文保留；新生成的检查建议单独呈现。</p>`;
}
function scopeComparison(){
  return `<div class="section-head"><h3>本轮对照</h3><small>${state.discussion.length} 个方向</small></div><div class="compare-wrap"><table class="scope-table"><caption class="sr-only">本轮讨论方向的条件和下一步</caption><thead><tr><th scope="col">方向</th><th scope="col">关键条件</th><th scope="col">先做什么</th></tr></thead><tbody>${scopeIds().map(id=>{const idea=ideaById(id);return `<tr><th scope="row">${escapeHTML(idea.title)}</th><td>${answerLabels[currentAnswer(id)]}</td><td>${escapeHTML(idea.nextSteps[0])}</td></tr>`;}).join('')}</tbody></table></div>`;
}
function offerTask(goal=exampleGoal){
  if(activeRun){if(activeRun.paused)abandonRun();else{toast('可以直接输入新的条件来调整正在进行的任务');return;}}
  if(!state.dataset){delegateExample();return;}
  if(state.dataset.kind==='custom-note'){
    state.startBrief=goal;render();
    reply('已记录你的研究目标。请补充研究问题、数据分析单位和关键变量，我可以继续帮你梳理验证条件；当前可先整理字段与验证条件，具体结论需要进一步分析。');
    return;
  }
  state.work={id:uid(),goal,status:'draft',cursor:0,token:0,waiting:null,follow:true,plan:taskStages.map(label=>({label,status:'pending'}))};
  logEvent('准备研究任务',goal,null);render();
  reply('我会按上方的四项计划连续准备材料。数据说明、方向图、文献对照、变量方案和研究安排会保留在右侧。\n\n中途可以直接补充条件，或者指定先比较哪几个方向。最后的研究判断由你确认。',{actions:[{label:'开始这轮任务',action:'start-task'},{label:'调整任务计划',action:'edit-task'}]});
}
function delegateExample(){
  if(activeRun){if(activeRun.paused)abandonRun();else{toast('当前正在推进任务；可先暂停后重新委托');return;}}
  if(!state.dataset){state.dataset={description:sampleDescription,fields:[...baseFields],kind:'retail-example'};state.dataRevision=1;state.dataConfirmed=false;state.artifact='data';state.step='data';}
  addMessage('user',sampleDescription+'\n\n'+exampleGoal);
  offerTask(exampleGoal);
}
function editTask(){
  openModal('调整这一轮要完成的任务',`<form id="task-form"><label class="label" for="task-goal">研究目标</label><textarea id="task-goal" name="goal" class="wide-input" rows="4" maxlength="2000" required>${escapeHTML(state.work?.goal||exampleGoal)}</textarea><p class="subtle">可在下一行指定“只比较属性忠诚和身份识别”等范围。13 个方向始终保留。</p><div class="modal-actions">${button('取消','close-modal')}<button class="primary" type="submit">更新任务计划</button></div></form>`);
}
function beginResearchTask(start=0,follow=true){
  if(!state.work){offerTask();return;}
  if(activeRun){if(activeRun.paused)abandonRun();else return;}
  closeModal();
  state.work.status='running';state.work.waiting=null;state.work.cursor=start;state.work.token++;state.work.follow=follow;
  for(let index=start;index<4;index++)state.work.plan[index].status='pending';
  if(!state.focus)state.focus=scopeIds().includes(5)?5:scopeIds()[0];
  scopeIds().forEach(id=>localIdea(id));
  logEvent(start?'调整后继续任务':'开始研究任务',state.work.goal,null);
  if(!start)addMessage('user','按这个计划开始。遇到关键未知再问我。');
  runResearchStage(start,state.work.token);
}
function stageMaterial(index){
  const ids=scopeIds(),idea=ideaById(),count=new Set(ids.flatMap(id=>localIdea(id).selectedPapers)).size;
  if(index===0)return {artifact:'data',text:'先把观察单位分清：这份记录是 SKU 行，讨论购物篮前需要核对支付 ID 与一次购物的关系。\n\n我已整理字段与观察边界。接下来确认跨店消费者 ID；不知道可以保留未知，然后继续。',input:'字段说明 v'+state.dataRevision+' · '+state.dataset.fields.length+' 个字段',output:'数据说明、分析单位与待核实条件',steps:['区分 SKU 行、支付与购物事件','整理字段能够直接观察的内容','保留缺失机制和跨店连接等未知']};
  if(index===1)return {artifact:'map',text:'已把 13 条原有设想按四个主题组织成方向图。'+(state.discussion.length?'这一轮先聚焦 '+ids.map(id=>ideaById(id).title).join('、')+'。':'全部方向都保留，先展开“'+idea.title+'”方便查看，未替你决定优先方向。')+'\n\n接着对照已收录文献，检查概念、测量方式和替代解释。',input:'数据条件 · '+ids.length+' 个讨论方向 · '+count+' 条不同的已收录资料',output:'方向图与各方向文献入口',steps:['把字段条件带入原有设想','关联概念与相邻研究线索','保留各方向的原文和数据限制']};
  if(index===2)return {artifact:'papers',text:'本轮用到 '+count+' 条不同的已收录资料。它们能帮助界定概念和发现竞争解释；摘要或元数据没有提供的信息继续标为待核验。\n\n'+(state.crossId==='unmet'?'跨店 ID 当前不能连接，相关个体轨迹方向需要补条件。':'跨店连接与各方向的其他条件分别记录，未知不当作满足。')+(state.constraints.observationsOnly?'\n\n已按你的要求，只准备可观察现象的检查，心理机制留待独立验证。':''),input:'本轮字段、'+count+' 条资料及已确认的条件',output:ids.length+' 个方向的条件检查与文献边界',steps:['对照概念、分析单位与测量方式','检查字段支持与关键未知','列出竞争解释和最小验证']};
  return {artifact:'variables',text:'已准备 '+ids.length+' 份变量方案，每份都保留原口径、建议修改和修改理由。右侧可以逐份接受、调整后接受，或保留原方案。\n\n研究安排仍是草稿。接受变量方案只确认构造规则和检查计划，不代表真实数据已经通过检验。',input:'已整理的条件检查与原变量口径',output:ids.length+' 份可审阅的变量方案、下一步与停止条件',steps:['比较原方案与候选方案','标出变量构造和解释边界的变化','准备供研究者选择的研究安排']};
}
function runResearchStage(index,token){
  const work=state.work;if(!work||work.token!==token||work.status!=='running')return;
  work.cursor=index;work.plan[index].status='running';
  const material=stageMaterial(index);
  if(index===1)expandIdeaBranch(state.focus);
  if(index===2){state.showAllPapers=false;state.literatureView='papers';}
  if(index===3)scopeIds().forEach(id=>ensureProposal(id));
  followArtifact(material.artifact);render();resultUpdated();
  reply(material.text,{task:{label:taskStages[index],steps:material.steps,input:material.input,output:material.output,boundary:'依据字段与文献整理 · 统计检查待执行'},after:()=>{
    if(!state.work||state.work.token!==token)return;
    work.plan[index].status='done';
    const crossStoreRelevant=scopeIds().some(id=>[1,2,12,13].includes(id))&&!/仅一家门店|只有一家门店|单一门店/.test(state.dataset?.description||'');
    if(index===0&&!state.dataConfirmed&&crossStoreRelevant){work.status='waiting';work.waiting='data';render();clarifyData();return;}
    if(index===0&&!state.dataConfirmed)state.dataConfirmed=true;
    if(index<3)runResearchStage(index+1,token);else completeResearchTask();
  }});
}
function resumeResearchAfterData(){
  const work=state.work;if(!work)return;
  work.status='running';work.waiting=null;work.plan[0].status='done';work.token++;
  runResearchStage(1,work.token);
}
function completeResearchTask(){
  if(!state.work)return;
  state.work.status='review';state.work.waiting=null;state.work.cursor=4;state.work.plan.forEach(step=>step.status='done');
  logEvent('完成材料准备',scopeIds().length+' 个方向；等待研究者审阅修改',null);render();
  addMessage('assistant','材料已准备好。你可以先查看当前方向的修改，也可以直接说“只比较属性忠诚和身份识别”，缩小这一轮的讨论范围。',[{label:'查看建议修改',action:'open-variables',artifact:'variables'},{label:'查看研究安排草稿',action:'open-plan',artifact:'plan'}]);
}
function pauseResearch(){
  if(activeRun){stopRun();return;}
  if(state.work?.status==='running'){state.work.status='paused';renderTaskBar();}
}
function resumeResearch(){
  if(activeRun?.paused){resumeRun();return;}
  if(state.work?.status==='waiting'){confirmData('unknown');return;}
  if(state.work?.status==='paused'){state.work.status='running';state.work.token++;runResearchStage(Math.min(state.work.cursor,3),state.work.token);}
}
function proposalKey(id){const item=localIdea(id);return JSON.stringify({data:item.dataRevision,evidence:item.evidenceRevision,rule:item.ruleRevision,observations:state.constraints.observationsOnly});}
function proposalDraft(id){
  const idea=ideaById(id),item=localIdea(id);
  const after=idea.variables.newRule;
  return {id:uid(),ideaId:id,status:'pending',key:proposalKey(id),baseRevision:item.ruleRevision,baseText:activeRule(idea,item),proposedText:after,reason:idea.variables.risk,interpretationBefore:idea.variables.illustrationBefore,interpretationAfter:state.constraints.observationsOnly?'仅保留可观察的交易或选择模式；心理机制暂不作判断。':idea.variables.illustrationAfter,at:new Date().toISOString()};
}
function ensureProposal(id){
  const item=localIdea(id);
  if(item.proposal&&item.proposal.key===proposalKey(id))return item.proposal;
  if(item.proposal){item.proposalHistory??=[];item.proposalHistory.push({...item.proposal});}
  item.proposal=proposalDraft(id);return item.proposal;
}
function pendingProposals(){return scopeIds().map(id=>state.ideaState[id]).filter(item=>item?.proposal?.status==='pending');}
function proposalMetadata(id){
  const variable=ideaById(id).variables,item=localIdea(id);
  const history=item.proposalHistory.length?'<details class="validation-details"><summary>此前方案（'+item.proposalHistory.length+' 版）</summary>'+item.proposalHistory.slice().reverse().map(proposal=>'<div class="condition-box"><h4>原口径 v'+proposal.baseRevision+' · '+({pending:'未接受',accepted:'已接受',edited:'修改后接受',kept:'保留原方案'})[proposal.status]+'</h4><p>'+escapeHTML(proposal.proposedText)+'</p></div>').join('')+'</details>':'';
  return '<details class="variable-context"><summary>概念、分析单位与所需字段</summary><dl class="variable-meta"><dt>要测的概念</dt><dd>'+escapeHTML(variable.concept)+'</dd><dt>分析单位</dt><dd>'+escapeHTML(variable.unit)+'</dd><dt>所需字段</dt><dd>'+escapeHTML(variable.fields.join('、'))+'</dd></dl></details>'+history;
}
function proposalView(){
  const idea=ideaById(),item=localIdea(),proposal=item.proposal||proposalDraft(idea.id),stale=proposal.key!==proposalKey(idea.id);
  const names={pending:'待审阅',accepted:'已接受修改',edited:'已修改并接受',kept:'保留原方案 · 风险待处理'};
  return `${ideaSelector()}${proposalMetadata(idea.id)}<div class="focus-title"><h3>${escapeHTML(idea.title)}</h3>${button('原文','source','data-id="'+idea.id+'"','source-link')}</div><div class="proposal-summary"><span class="pill ${proposal.status==='pending'?'amber':'green'}">${stale?'条件已变化，需重新准备':names[proposal.status]}</span><span>2 项核对 · 原口径 v${proposal.baseRevision}</span></div><div class="change-set"><section class="change-row"><h4>01 · 变量构造</h4><div class="diff-panels"><div class="diff-before"><small>原方案</small><p>${escapeHTML(proposal.baseText)}</p></div><div class="diff-after"><small>建议修改</small><p>${escapeHTML(proposal.proposedText)}</p></div></div><p class="change-reason"><strong>为什么改</strong> · ${escapeHTML(proposal.reason)}</p></section><section class="change-row"><h4>02 · 结果的解释边界</h4><div class="diff-panels"><div class="diff-before"><small>原先容易得出的判断</small><p>${escapeHTML(proposal.interpretationBefore)}</p></div><div class="diff-after"><small>修订后保留的判断</small><p>${escapeHTML(proposal.interpretationAfter)}</p></div></div><p class="change-reason">解释状态仍为“待解释”。文献和字段说明不能代替真实数据检查。</p></section></div><div class="source-inline">依据：${item.selectedPapers.length?item.selectedPapers.map(id=>escapeHTML(paperById(id)?.title||id)).join('；'):'本方向尚未选参考资料，文献依据待补充'}。${item.selectedPapers.some(id=>id.startsWith('kb_'))?'新增论文仅纳入参考；相关建议需结合原文复核。':''}${button('查看资料与边界','open-papers','','text-button')}</div>${proposal.status==='pending'&&!stale?`<div class="review-actions">${button('接受此方案','accept-proposal','data-id="'+idea.id+'"','primary') }${button('修改后接受','edit-proposal','data-id="'+idea.id+'"') }${button('保留原方案','keep-proposal','data-id="'+idea.id+'"','text-button')}</div>`:stale?'<div class="button-row">'+button('按当前条件重新准备','refresh-proposal','','primary')+'</div>':`<div class="button-row">${button('记录这一方向的研究安排 →','open-plan','','primary') }${button('继续调整方案','edit-proposal','data-id="'+idea.id+'"')}</div>`}<details class="validation-details"><summary>需要在本地执行的验证检查</summary><ol>${idea.variables.validation.map(check=>'<li>'+escapeHTML(check)+'</li>').join('')}</ol><p>接受方案会记录这份检查计划；不会把检查标记为已执行。</p></details><div class="batch-review"><span>本轮还有 ${pendingProposals().length} 份方案待审阅</span>${pendingProposals().length>1?button('接受全部未处理方案','accept-all-proposals','','text-button'):''}</div>`;
}
function applyProposal(id,text=null){
  const idea=ideaById(id),item=localIdea(id),proposal=ensureProposal(id);
  if(proposal.status!=='pending'&&text===null)return;
  const value=text??proposal.proposedText;
  item.ruleMode='revised';item.customRule=value;item.ruleRevision++;item.reviewChecks=idea.variables.validation.map((_,index)=>index);item.reviewedRevision=item.ruleRevision;
  proposal.status=text===null?'accepted':'edited';proposal.proposedText=value;proposal.acceptedAt=new Date().toISOString();proposal.key=proposalKey(id);
  logEvent(text===null?'接受变量方案':'修改后接受方案',idea.title+'；口径 v'+item.ruleRevision+'；仅确认规则与检查计划',id);
}
function acceptProposal(id=state.focus,all=false){
  if(activeRun&&!activeRun.paused){toast('材料还在整理，可先暂停或等回复完成');return;}if(activeRun?.paused)abandonRun();
  const ids=all?scopeIds().filter(value=>localIdea(value).proposal?.status==='pending'):[id];
  ids.forEach(value=>applyProposal(value));render();resultUpdated();
  addMessage('user',all?'接受本轮 '+ids.length+' 份未处理的变量方案与检查计划。':'接受“'+ideaById(id).title+'”的变量方案与检查计划。');
  reply('修改已写入变量方案，原口径与接受记录仍保留。真实数据的检查状态仍是待执行。\n\n现在可以记录下一步研究安排。',{actions:[{label:'查看研究安排',action:'open-plan',artifact:'plan'}]});
}
function editProposal(id=state.focus){
  const proposal=ensureProposal(id);
  openModal('修改后接受变量方案',`<form id="proposal-form"><input type="hidden" name="ideaId" value="${id}"><p>${escapeHTML(ideaById(id).title)}</p><label class="label" for="proposal-text">候选构造规则</label><textarea class="wide-input" id="proposal-text" name="text" rows="7" maxlength="3000" required>${escapeHTML(proposal.proposedText)}</textarea><div class="modal-actions">${button('取消','close-modal')}<button class="primary" type="submit">保存并接受这一版</button></div></form>`);
}
function saveEditedProposal(form){
  if(activeRun&&!activeRun.paused){toast('请先暂停或完成当前回复');return;}if(activeRun?.paused)abandonRun();
  const data=new FormData(form),id=Number(data.get('ideaId')),text=String(data.get('text')||'').trim();if(!text||!ideaById(id))return;
  ensureProposal(id);applyProposal(id,text);closeModal();render();logEvent('审阅修改','保留修改前后版本',id);
  addMessage('user','调整并接受这条口径：'+text);
  reply('已保存新的口径版本和原方案。数据条件或参考资料变化时，这一版仍会提示重新评估。',{actions:[{label:'查看当前变量方案',action:'open-variables',artifact:'variables',id}]});
}
function keepProposal(id=state.focus){
  const item=localIdea(id),proposal=ensureProposal(id);proposal.status='kept';proposal.key=proposalKey(id);item.reviewedRevision=null;item.reviewChecks=[];
  logEvent('保留原变量方案',ideaById(id).title+'；所提示的风险未被消除',id);render();
  addMessage('assistant','已保留原方案，提示的风险仍留在记录中。可以先补条件或暂缓这条路线。',[{label:'查看研究安排',action:'open-plan',artifact:'plan',id}]);
}
function researchPlanView(){
  const idea=ideaById(),item=localIdea(),ids=scopeIds(),count=ids.filter(id=>state.ideaState[id]?.decisions.length).length;
  const constraint=state.constraints.observationsOnly?'<div class="scope-label">本轮约束：只讨论可观察现象；心理机制留待独立验证。</div>':'';
  const cards=`<details class="plan-overview" ${ids.length<=2?'open':''}><summary>本轮 ${ids.length} 个方向 · 已记录 ${count} 个判断</summary><ul>${ids.map(id=>{const research=ideaById(id),record=state.ideaState[id]?.decisions.at(-1);return `<li><button type="button" data-artifact="plan" data-id="${id}">${escapeHTML(research.title)}</button><span class="pill ${record?'green':'amber'}">${record?(isStale(record,id)?'需重评':decisionLabels[record.choice]):'待研究者判断'}</span></li>`;}).join('')}</ul></details>`;
  return `${ideaSelector()}${cards}${constraint}<div class="focus-title"><h3>${escapeHTML(idea.title)}</h3>${button('原文','source','data-id="'+idea.id+'"','source-link')}</div>${latestDecision()&&isStale(latestDecision(),idea.id)?'<div class="notice">这个方向所依据的条件或方案已变化，原判断需重评。</div>':''}<div class="condition-box"><h4>关键条件：${answerLabels[currentAnswer()]}</h4><p>${escapeHTML(idea.clarification.label)}</p><button type="button" data-action="clarify-idea">确认或补充</button></div><details class="validation-details"><summary>查看本方向的四维检查</summary>${idea.checks.map(check=>'<h4>'+escapeHTML(check.label)+'</h4><p>'+escapeHTML(check.text)+'</p>').join('')}</details>${!item.reviewedRevision?'<div class="scope-label">变量方案尚未接受。你仍可记录“补充条件”或“暂缓”；要进入最小验证，请先审阅变量方案。</div>':''}${decisionView(idea,item)}`;
}
function ideasUsingFields(fields){
  const keys=fields.map(normalized);
  return DATA.ideas.filter(idea=>idea.variables.fields.concat(idea.requirements.map(item=>item.field||'')).some(field=>keys.some(key=>normalized(field).includes(key)||key.includes(normalized(field))))).map(idea=>idea.id);
}
function parseResearchInput(text){
  const intent={};
  if(/只有一家门店|仅一家门店|单一门店/.test(text))intent.crossId='unmet';
  const cross=/跨店|跨门店|不同门店/.test(text)&&/ID|身份|消费者|会员/i.test(text);
  if(cross){
    if(/不确定|尚未确认|还没核实/.test(text))intent.crossId='unknown';
    else if(/不能|无法|不一致|不稳定|匹配不上|不能匹配/.test(text))intent.crossId='unmet';
    else if(/已确认|确认了|能匹配|可以连接|能够连接|保持一致|稳定一致/.test(text))intent.crossId='confirmed';
  }
  if(/只(?:比较|看|讨论)|先比较|聚焦|本轮.*比较/.test(text)){
    const found=[];
    for(const [id,words] of Object.entries(aliases))if(words.some(word=>text.includes(word)))found.push(Number(id));
    for(const match of text.matchAll(/(?:idea|方向)\s*(\d{1,2})/ig))if(ideaById(Number(match[1])))found.push(Number(match[1]));
    if(found.length)intent.scope=[...new Set(found)];
  }
  if(/不讨论心理|不解释心理|不推断心理|不要.*心理机制|先不.*机制|只(?:看|讨论).*可?观察/.test(text))intent.observationsOnly=true;
  if(/恢复.*机制|可以.*讨论.*机制/.test(text))intent.observationsOnly=false;
  if(/(?:有|提供|拿到|包含).*(?:品牌|属性).*(?:主数据|字典)|(?:品牌|属性).*(?:主数据|字典).*(?:有了|可以提供)/.test(text)&&!/没有|无法|不能|尚未/.test(text))intent.addFields=['品牌／属性主数据'];
  if(/没有库存|不含库存|不能提供库存|无法.*库存/.test(text))intent.removeFields=state.dataset?.fields.filter(field=>/库存|可选商品/.test(field))||[];
  return Object.keys(intent).length?intent:null;
}
function applyResearchIntent(intent){
  const affected=new Set(),changes=[];
  if(intent.crossId&&intent.crossId!==state.crossId){const before=state.crossId;state.crossId=intent.crossId;state.dataRevision++;invalidateDataReviews([1,2,12,13]);[1,2,12,13].forEach(id=>affected.add(id));changes.push({label:'跨店消费者 ID',before:answerLabels[before],after:answerLabels[intent.crossId]});}
  if(intent.scope){const before=state.discussion.length?scopeIds().map(id=>ideaById(id).title).join('、'):'全部 13 个方向';state.discussion=intent.scope;if(!intent.scope.includes(state.focus))state.focus=intent.scope[0];changes.push({label:'讨论范围',before,after:intent.scope.map(id=>ideaById(id).title).join('、')});}
  if(typeof intent.observationsOnly==='boolean'&&intent.observationsOnly!==state.constraints.observationsOnly){state.constraints.observationsOnly=intent.observationsOnly;scopeIds().forEach(id=>{localIdea(id).evidenceRevision++;localIdea(id).reviewedRevision=null;localIdea(id).reviewChecks=[];affected.add(id);});changes.push({label:'解释范围',before:intent.observationsOnly?'现象与待验证的机制':'仅可观察现象',after:intent.observationsOnly?'仅可观察现象':'现象与待验证的机制'});}
  const added=(intent.addFields||[]).filter(field=>!state.dataset.fields.includes(field)),removed=(intent.removeFields||[]).filter(field=>state.dataset.fields.includes(field));
  if(added.length||removed.length){state.dataset.fields=state.dataset.fields.filter(field=>!removed.includes(field)).concat(added);state.dataRevision++;const ids=ideasUsingFields(added.concat(removed));invalidateDataReviews(ids);ids.forEach(id=>affected.add(id));changes.push({label:'可用字段',before:removed.length?'已提供 '+removed.join('、'):'尚未提供 '+added.join('、'),after:added.length?'已提供 '+added.join('、'):'不提供 '+removed.join('、')});}
  return {affected:[...affected],changes};
}
function handleSteering(text,intent){
  const running=['running','paused','waiting'].includes(state.work?.status),draft=state.work?.status==='draft',waiting=state.work?.waiting==='data';
  const interruptedStage=state.work?.cursor||0;
  if(activeRun)abandonRun();
  if(state.work)state.work.token++;
  closeModal();addMessage('user',text);
  const update=applyResearchIntent(intent);
  if(state.work?.status==='complete'&&update.affected.length)state.work.status='review';
  if(intent.crossId)state.dataConfirmed=true;
  if(state.work?.status==='waiting')state.work.waiting=null;
  update.affected.forEach(id=>{if(localIdea(id).proposal)ensureProposal(id);});
  const affectedNames=update.affected.map(id=>ideaById(id).title);
  const unaffected=DATA.ideas.filter(idea=>!update.affected.includes(idea.id)&&[3,5].includes(idea.id)).map(idea=>idea.title);
  logEvent('调整研究任务',text+'；受影响方向：'+(affectedNames.join('、')||'讨论范围调整'),null);render();resultUpdated();
  const description=update.changes.length?update.changes.map(change=>'**'+change.label+'**：'+change.before+' → '+change.after).join('\n\n'):'已记录，当前条件与已有设置一致。';
  const impact=affectedNames.length?'\n\n需要重新核对：'+affectedNames.join('、')+'。'+(unaffected.length?' '+unaffected.join('、')+'的既有安排可继续保留。':''):'';
  const continuation=running?()=>{if(waiting&&!state.dataConfirmed){state.work.status='waiting';state.work.waiting='data';clarifyData();return;}let next=Math.min(interruptedStage,intent.scope?1:2);if(state.dataConfirmed&&next===0){state.work.plan[0].status='done';next=1;}beginResearchTask(next,state.work.follow);}:null;
  if(state.work&&running)state.work.status='paused';
  if(!running&&!draft){scopeIds().filter(id=>update.affected.includes(id)||intent.scope).forEach(id=>ensureProposal(id));}
  reply(description+impact+(running?'\n\n我会按新条件继续准备后续材料。':'\n\n右侧材料已更新；原有研究文字和判断历史保留。'),{actions:running?[]:[{label:'查看受影响的方向',action:'open-map',artifact:'map'},{label:'查看变量方案',action:'open-variables',artifact:'variables'}],after:continuation});
}
function routeResearchInput(text){
  if(!state.dataset){
    if(/数据|字段|交易记录|问卷|日志|样本|数据库/.test(text)){
      startDataset(text,true);
      const intent=parseResearchInput(text);if(intent){applyResearchIntent(intent);if(intent.crossId)state.dataConfirmed=true;render();}
    }else startResearchBrief(text);
    return true;
  }
  const intent=parseResearchInput(text);if(intent){handleSteering(text,intent);return true;}
  if(/(?:先停|暂停|等一下)/.test(text)){addMessage('user',text);pauseResearch();if(/文献|依据/.test(text)){openArtifact('papers');addMessage('assistant','任务已暂停。右侧可以查看当前方向的参考资料及适用边界。');}return true;}
  if(/^(?:继续|接着做|继续执行|按计划继续)[。！! ]*$/.test(text)&&state.work){addMessage('user',text);if(state.work.status==='draft')beginResearchTask();else resumeResearch();return true;}
  if(/给我看|查看|先看/.test(text)&&/文献|依据/.test(text)){addMessage('user',text);openArtifact('papers');addMessage('assistant','已打开当前方向的参考资料。摘要核验与未核验全文的条目分别标注。');return true;}
  if(activeRun&&!activeRun.paused){state.queuedRequests.push({text,at:new Date().toISOString()});addMessage('user',text);logEvent('排队补充请求',text,null);renderTaskBar();toast('已排队，完成当前任务后处理；明确的数据条件会立即调整任务');return true;}
  if(/整轮|按计划|帮我.*(?:判断|研究)|准备.*材料/.test(text)){addMessage('user',text);offerTask(text);return true;}
  return false;
}
function startResearchBrief(text){
  if(!canAct())return;
  state.startBrief=text;addMessage('user',text);logEvent('提出研究起点','需要澄清研究问题与证据条件',null);render();
  const method=/文献|论文|方法/.test(text),surprise=/结果|预期|不一致|相反/.test(text),budget=/心理预算/.test(text);
  const guidance=method?'先给我文献标题或上传论文，再说你想借用的是概念定义、测量方法还是识别策略；也请描述自己已有的字段。':surprise?'先说原本预期、实际结果、分析单位和已经做过的检查。我会优先排查变量口径、样本选择和替代解释。':budget?'可以先把“心理预算”拆成可观察的消费约束与需要额外证据的心理机制。你想研究哪类消费场景，已有交易记录、问卷还是实验条件？':'先说一个你观察到的现象、想研究的人群或场景，以及目前能接触到的证据。只说其中一项也可以，我们再把它改写成可检验的问题。';
  reply(guidance+'\n\n如果还没有数据，我可以先帮你列出需要的变量和公开数据检索条件。当前未连接实时数据检索服务。',{actions:[{label:'查看可用的文献入口',action:'open-papers',artifact:'papers'}]});
}
const startPrompts={
  'start-idea':'我有一个模糊的研究想法：',
  'start-data-direction':'我已有数据和研究方向，想判断数据能否支持：',
  'start-paper-method':'我读到一篇文献，想把它的方法用到自己的数据上：',
  'start-surprise':'我已经做过分析，但结果与原先预期不一致：'
};
function seedStartPrompt(action){
  $('#composer').value=startPrompts[action];$('#composer').focus();setMobile('chat');
}
function flushQueuedRequests(){
  if(activeRun||['running','waiting','paused'].includes(state.work?.status)||!state.queuedRequests.length)return;
  const queue=state.queuedRequests.splice(0);queue.forEach(request=>logEvent('保留补充要求',request.text,null));renderTaskBar();
  addMessage('assistant','已保留刚才排队的补充要求：\n\n'+queue.map(request=>'- '+request.text).join('\n')+'\n\n这些补充尚未落实为结构化研究条件。可以通过“校正字段”或“确认关键条件”把它们落实到材料中。',[{label:'校正字段',action:'edit-fields'},{label:'确认当前方向条件',action:'clarify-idea'}]);
}
function handleWorkspaceAction(action,id){
  if(startPrompts[action]){seedStartPrompt(action);return true;}
  const actions={
    'delegate-example':delegateExample,'start-example':delegateExample,'offer-task':()=>offerTask(),'start-task':()=>beginResearchTask(),'edit-task':editTask,
    'pause-task':pauseResearch,'resume-task':resumeResearch,'continue-unknown':()=>confirmData('unknown'),
    'open-map':()=>openArtifact('map'),'open-papers':()=>openArtifact('papers'),'open-variables':()=>openArtifact('variables'),'open-plan':()=>openArtifact('plan'),
    'say-cross-unmet':()=>handleSteering('刚确认了，消费者 ID 不能跨店连接。',{crossId:'unmet'}),
    'say-scope':()=>handleSteering('这一轮只比较属性忠诚和身份识别这两个方向。',{scope:[3,5]}),
    'say-observations':()=>handleSteering('这一轮先不讨论心理机制，只看数据能观察什么。',{observationsOnly:true}),
    'inspect-papers':()=>{openArtifact('papers');addMessage('assistant','已打开当前方向的文献依据。任务继续时会保留你正在查看的材料。');},
    'toggle-branches':()=>{state.expandedBranches=state.expandedBranches.length===4?[]:branches.map(branch=>branch.id);render();},
    'scope-all':()=>handleSteering('恢复全部 13 个方向。',{scope:DATA.ideas.map(idea=>idea.id)}),
    'accept-proposal':()=>acceptProposal(id||state.focus),'accept-all-proposals':()=>acceptProposal(state.focus,true),
    'edit-proposal':()=>editProposal(id||state.focus),'keep-proposal':()=>keepProposal(id||state.focus),
    'refresh-proposal':()=>{ensureProposal(state.focus);render();}
  };
  if(!actions[action])return false;
  actions[action]();return true;
}
function restoreWorkspaceState(restored,version){
  restored.schemaVersion=2;
  if(version===1){restored.artifact=restored.step==='data'?'data':restored.step==='literature'?(restored.literatureView==='map'?'map':'papers'):(restored.screenView==='variables'?'variables':'plan');}
  if(!Array.isArray(restored.emergedArtifacts)||restored.emergedArtifacts.some(type=>!artifactInfo[type]))throw new Error('研究材料导航无效');
  if(!restored.emergedArtifacts.includes(restored.artifact))restored.emergedArtifacts.push(restored.artifact);
  if(!artifactInfo[restored.artifact]||!Array.isArray(restored.discussion)||restored.discussion.some(id=>!DATA.ideas.some(idea=>idea.id===id))||!Array.isArray(restored.expandedBranches)||restored.expandedBranches.some(id=>!branches.some(branch=>branch.id===id))||!restored.constraints||typeof restored.constraints.observationsOnly!=='boolean'||!Array.isArray(restored.queuedRequests))throw new Error('研究任务状态无效');
  for(const request of restored.queuedRequests)if(typeof request.text!=='string'||typeof request.at!=='string')throw new Error('排队请求无效');
  if(restored.work){
    const work=restored.work;
    if(typeof work.goal!=='string'||!['draft','running','waiting','paused','review','complete'].includes(work.status)||!Number.isInteger(work.cursor)||work.cursor<0||work.cursor>4||!Number.isInteger(work.token)||!Array.isArray(work.plan)||work.plan.length!==4||work.plan.some(step=>typeof step.label!=='string'||!['pending','running','done','waiting'].includes(step.status)))throw new Error('任务计划无效');
    if(work.status==='running')work.status='paused';
    work.follow=false;
  }
  for(const item of Object.values(restored.ideaState)){
    item.dataRevision??=restored.dataRevision;item.proposalHistory??=[];item.proposal??=null;
    if(!Number.isInteger(item.dataRevision)||item.dataRevision<0||!Array.isArray(item.proposalHistory))throw new Error('材料版本无效');
    for(const proposal of [item.proposal,...item.proposalHistory].filter(Boolean)){
      if(!['pending','accepted','edited','kept'].includes(proposal.status)||typeof proposal.key!=='string'||!Number.isInteger(proposal.baseRevision)||typeof proposal.baseText!=='string'||typeof proposal.proposedText!=='string'||typeof proposal.reason!=='string'||typeof proposal.interpretationBefore!=='string'||typeof proposal.interpretationAfter!=='string')throw new Error('修改方案无效');
    }
  }
  return restored;
}
document.addEventListener('submit',event=>{
  if(event.target.id==='task-form'){
    event.preventDefault();const goal=String(new FormData(event.target).get('goal')||'').trim();if(!goal)return;
    const intent=parseResearchInput(goal);if(intent)applyResearchIntent(intent);closeModal();addMessage('user','这一轮的任务调整为：'+goal);offerTask(goal);
  }
  if(event.target.id==='proposal-form'){event.preventDefault();saveEditedProposal(event.target);}
});
document.addEventListener('toggle',event=>{
  const id=event.target.dataset?.branchDetail;if(!id)return;
  state.expandedBranches=event.target.open?[...new Set([...state.expandedBranches,id])]:state.expandedBranches.filter(value=>value!==id);
},true);
$('#artifact-tabs').addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const tabs=[...document.querySelectorAll('#artifact-tabs [data-artifact]')],index=tabs.indexOf(event.target);if(index<0)return;
  event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
  tabs[next].focus();openArtifact(tabs[next].dataset.artifact);
});

