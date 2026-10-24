import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {HtmlValidate} from 'html-validate';

const element=()=>({innerHTML:'',textContent:'',value:'',hidden:false,open:false,scrollTop:0,scrollHeight:0,clientHeight:0,
  classList:{add(){},remove(){},toggle(){}},close(){this.open=false;},showModal(){this.open=true;},
  insertAdjacentHTML(){},addEventListener(){},setAttribute(){},removeAttribute(){},click(){},remove(){},querySelector:()=>element()});
const elements=new Map();
const get=selector=>{if(!elements.has(selector))elements.set(selector,element());return elements.get(selector);};
const document={querySelector:get,querySelectorAll:()=>[],getElementById:get,addEventListener(){},createElement:element,body:{appendChild(){}}};
const context=vm.createContext({window:{matchMedia:()=>({matches:true})},document,console,Date,Math,URL,Blob,setTimeout,clearTimeout,FormData});
vm.runInContext(readFileSync('content.js','utf8'),context);
vm.runInContext(readFileSync('app.js','utf8'),context);
vm.runInContext(readFileSync('workspace.js','utf8'),context);
vm.runInContext(readFileSync('knowledge.js','utf8'),context);
const data=context.window.RESEARCH_DATA;
assert.equal(data.ideas.length,13);
const ids=new Set(data.ideas.map(idea=>idea.id));
assert.equal(ids.size,13);
const oldContext=vm.createContext({});
vm.runInContext(readFileSync('../qiyuan-prototype/dist/data.js','utf8')+'\nglobalThis.originalIdeas={ideas,reserves};',oldContext);
for(const idea of data.ideas){
  const original=oldContext.originalIdeas.ideas.find(value=>value.id===idea.id);
  const reserve=oldContext.originalIdeas.reserves.find(value=>value[0]===idea.id);
  assert.equal(JSON.stringify(idea.existingText),JSON.stringify(original||{title:reserve[1],question:reserve[2]}));
}
const word=spawnSync('python3',['-c',"import json,zipfile,xml.etree.ElementTree as E; z=zipfile.ZipFile('../brainstorm.docx'); r=E.fromstring(z.read('word/document.xml')); ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}; print(json.dumps([''.join(p.itertext()) for p in r.findall('.//w:p',ns)],ensure_ascii=False))"],{encoding:'utf8'});
assert.equal(word.status,0,word.stderr);
const paragraphs=JSON.parse(word.stdout);
for(const idea of data.ideas){
  const start=paragraphs.indexOf(idea.sourceTitle);
  assert.ok(start>=0);
  const end=paragraphs.findIndex((value,index)=>index>start&&(value.startsWith('Idea ')||value.startsWith('六、优先级')));
  assert.deepEqual(JSON.parse(JSON.stringify(idea.sourceParagraphs)),paragraphs.slice(start+1,end));
}
const payload=JSON.parse(readFileSync('QA-session.json','utf8'));
context.payload=payload;
vm.runInContext('state=validateImported(payload)',context);
assert.equal(Object.keys(payload.state.ideaState).length,13);
assert.equal(Object.values(payload.state.ideaState).filter(item=>item.decisions.length).length,13);
for(const idea of data.ideas){
  assert.equal(idea.checks.length,4);
  assert.ok(idea.variables.validation.length>=3);
  assert.ok(idea.sourceParagraphs.length);
  assert.ok(idea.literature.paperIds.every(id=>data.papers.some(paper=>paper.id===id)));
}
const bad=structuredClone(payload);
bad.state.ideaState['1'].decisions[0].snapshot.data='<img src=x onerror=alert(1)>';
context.badPayload=bad;
assert.throws(()=>vm.runInContext('validateImported(badPayload)',context),/判断记录无效/);

const validator=new HtmlValidate({extends:['html-validate:recommended']});
let errors=0,warnings=0;
async function check(name,html){
  const report=await validator.validateString(html,name);
  errors+=report.errorCount;warnings+=report.warningCount;
  if(report.errorCount||report.warningCount)console.log(name,report.results.flatMap(result=>result.messages).map(message=>({rule:message.ruleId,line:message.line,message:message.message})));
}
await check('standalone.html',readFileSync('dist/index.html','utf8'));
const shell=fragment=>'<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>问径交互检查</title></head><body><main><h1>研究工作区</h1><section aria-label="当前成果"><h2>研究成果</h2>'+fragment+'</section></main></body></html>';
for(const idea of data.ideas){
  context.ideaId=idea.id;
  vm.runInContext("state.focus=ideaId;state.step='literature';state.literatureView='papers';state.showAllPapers=true",context);
  await check('idea-'+idea.id+'-papers.html',shell(vm.runInContext('papersView()',context)));
  vm.runInContext("state.literatureView='compare'",context);
  await check('idea-'+idea.id+'-compare.html',shell(vm.runInContext('papersView()',context)));
  for(const view of ['checks','variables','decision']){
    context.nextView=view;
    vm.runInContext("state.step='screening';state.screenView=nextView",context);
    await check('idea-'+idea.id+'-'+view+'.html',shell(vm.runInContext('screeningView()',context)));
  }
}
await check('direction-map.html',shell(vm.runInContext('mapView()',context)));
await check('data-summary.html',shell(vm.runInContext('dataView()',context)));
for(const expression of ['clarifyData()','clarifyIdea()','editRule()','showSource(state.focus)','showExport()','showHistory()']){
  vm.runInContext(expression,context);
  await check('modal-'+expression+'.html',shell(get('#modal-body').innerHTML));
}
vm.runInContext('resetApp(true);delegateExample();beginResearchTask();confirmData("unknown")',context);
assert.equal(vm.runInContext('state.work.status',context),'review');
assert.equal(vm.runInContext('pendingProposals().length',context),13);
assert.equal(vm.runInContext('state.work.plan.filter(step=>step.status==="done").length',context),4);
for(const idea of data.ideas){
  context.ideaId=idea.id;
  vm.runInContext('state.focus=ideaId',context);
  await check('idea-'+idea.id+'-proposal.html',shell(vm.runInContext('proposalView()',context)));
  await check('idea-'+idea.id+'-research-plan.html',shell(vm.runInContext('researchPlanView()',context)));
}
await check('workspace-map.html',shell(vm.runInContext('workspaceMap()',context)));
await check('workspace-task.html',shell(get('#research-task').innerHTML));
for(const expression of ['editTask()','editProposal()']){
  vm.runInContext(expression,context);
  await check('v2-modal-'+expression+'.html',shell(get('#modal-body').innerHTML));
}
vm.runInContext('state.focus=3;applyProposal(3);state.focus=5;applyProposal(5);state.focus=1;applyProposal(1);',context);
context.FormData=class {constructor(value){this.value=value;}get(key){return this.value[key];}};
vm.runInContext('state.focus=3;saveDecision({decision:"conditions",reason:"QA保留独立条件"});state.focus=1;saveDecision({decision:"conditions",reason:"QA跨店待核实"});handleSteering("ID不能跨店连接",{crossId:"unmet"})',context);
assert.equal(vm.runInContext('isStale(latestDecision(1),1)',context),true);
assert.equal(vm.runInContext('isStale(latestDecision(3),3)',context),false);
assert.equal(vm.runInContext('localIdea(5).reviewedRevision===localIdea(5).ruleRevision',context),true);
vm.runInContext('handleSteering("只比较属性忠诚和身份识别",{scope:[3,5]})',context);
assert.equal(vm.runInContext('scopeIds().join(",")',context),'3,5');
assert.equal(vm.runInContext('pendingProposals().length',context),0);
assert.equal(vm.runInContext('parseResearchInput("先不讨论心理机制").observationsOnly',context),true);
vm.runInContext('handleSteering("只讨论可观察现象",{observationsOnly:true});state.focus=3',context);
assert.equal(vm.runInContext('localIdea().reviewedRevision',context),null);
assert.ok(vm.runInContext('localIdea().proposal.interpretationAfter',context).includes('心理机制暂不作判断'));
vm.runInContext('globalThis.roundTrip={prototype:"wenjing-interactive",version:2,state:JSON.parse(JSON.stringify(state))};state=validateImported(roundTrip)',context);
assert.equal(vm.runInContext('state.schemaVersion',context),2);
assert.equal(vm.runInContext('state.discussion.join(",")',context),'3,5');
context.browserV2=JSON.parse(readFileSync('QA-session-v2.json','utf8'));
vm.runInContext('state=validateImported(browserV2)',context);
assert.equal(vm.runInContext('Object.values(state.ideaState).filter(item=>item.decisions.length).length',context),13);
vm.runInContext('resetApp(true);delegateExample();beginResearchTask()',context);
assert.equal(vm.runInContext('state.work.status',context),'waiting');
vm.runInContext('state.work.follow=false;state.artifact="papers";handleSteering("消费者 ID 不能跨店连接",{crossId:"unmet"})',context);
assert.equal(vm.runInContext('state.artifact',context),'papers');
assert.equal(vm.runInContext('state.work.plan.every(step=>step.status==="done")',context),true);
vm.runInContext('state.focus=1;saveDecision({decision:"conditions",reason:"缺少跨店条件"});newRound()',context);
assert.equal(vm.runInContext('state.work.status',context),'draft');
assert.equal(vm.runInContext('state.criteria.length',context),1);
vm.runInContext('state=validateImported(payload);state.focus=1',context);
vm.runInContext('state.focus=1;localIdea().reviewedRevision=localIdea().ruleRevision;localIdea().reviewChecks=[0,1,2];changeRule("old")',context);
assert.equal(vm.runInContext('localIdea().reviewedRevision',context),null);
assert.equal(vm.runInContext('localIdea().reviewChecks.length',context),0);
vm.runInContext('localIdea().reviewedRevision=localIdea().ruleRevision;confirmData("confirmed")',context);
assert.equal(vm.runInContext('localIdea().reviewedRevision',context),null);
assert.equal(vm.runInContext('currentAnswer(1)',context),'confirmed');
context.FormData=class {constructor(value){this.value=value;}get(key){return this.value[key];}};
vm.runInContext('saveIdeaClarification({answer:"unmet",note:"QA确认跨店连接暂不满足"})',context);
assert.equal(vm.runInContext('state.crossId',context),'unmet');
assert.equal(vm.runInContext('currentAnswer(2)',context),'unmet');
const html=readFileSync('dist/index.html','utf8');
assert.ok(!/<script[^>]+src=/i.test(html));
assert.ok(!/<link[^>]+rel=["']stylesheet/i.test(html));
assert.ok(!/sourceMappingURL=/.test(html));
console.log(JSON.stringify({ideas:13,legacyBrowserFlows:13,originalText:'unchanged',htmlChecks:104,delegatedTask:'passed',selectiveInvalidation:'passed',v2RoundTrip:'passed',errors,warnings,externalRuntimeAssets:0}));
context.browserV3=JSON.parse(readFileSync('QA-session-v3.json','utf8'));
assert.equal(vm.runInContext('validateImported(browserV3).libraryDocs.length',context),4);
// v3: local retrieval boundaries, source union, imported references and HTML fragments.
vm.runInContext(`knowledgeStore.docs=[];state=makeState();seedLibrary();`,context);
await check('library-with-documents',vm.runInContext('renderLibrary();document.querySelector("#library-panel").innerHTML',context));
assert.equal(vm.runInContext('knowledgeStore.docs.length',context),3);
assert.ok(vm.runInContext('retrieveSources("", "all").some(row=>row.sources.length===2)',context));
assert.ok(vm.runInContext('retrieveSources("", "web").every(row=>row.sources.length===1&&row.sources[0]==="web")',context));
assert.ok(vm.runInContext('retrieveSources("", "library").every(row=>row.sources.length===1&&row.sources[0]==="library")',context));
vm.runInContext(`var fixture=newLibraryDoc('Local QA');fixture.status='indexed';fixture.totalPages=2;fixture.pages=[{number:1,text:'Purchase records'},{number:2,text:'Anonymous denominator and retention'}];knowledgeStore.docs.push(fixture);syncLibrary();`,context);
assert.equal(vm.runInContext('retrieveSources("denominator","library")[0].page',context),2);
assert.equal(vm.runInContext('retrieveSources("absent_unique_term_993","all").length',context),0);
assert.equal(vm.runInContext('highlightText("<script>alert(1)</script>","script").includes("<script>")',context),false);
for(const scope of ['all','web','library']){context.testScope=scope;vm.runInContext('state.searchScope=testScope',context);await check('search-'+scope,vm.runInContext('libraryPapersView()',context));}
vm.runInContext('viewDocument(fixture.id,2)',context);await check('document-reader',vm.runInContext('document.querySelector("#modal-body").innerHTML',context));
vm.runInContext('fixture.trashed=true;knowledgeStore.filter="trash";renderLibrary()',context);await check('library-trash',vm.runInContext('document.querySelector("#library-panel").innerHTML',context));
assert.equal(vm.runInContext('retrieveSources("denominator","library").length',context),0);
vm.runInContext('fixture.trashed=false;state.focus=5;state.dataset={fields:["ID"],description:"QA"};localIdea().selectedPapers.push(fixture.id);state.step="literature";state.artifact="papers";',context);
assert.ok(vm.runInContext('validateImported(JSON.parse(JSON.stringify({prototype:"wenjing-interactive",version:2,state}))).ideaState[5].selectedPapers.includes(fixture.id)',context));
vm.runInContext('state=makeState();state.step="literature";state.artifact="papers"',context);
assert.equal(vm.runInContext('validateImported(JSON.parse(JSON.stringify({prototype:"wenjing-interactive",version:2,state}))).artifact',context),'papers');
vm.runInContext('knowledgeStore.docs=[];state=makeState();renderLibrary()',context);await check('library-empty',vm.runInContext('document.querySelector("#library-panel").innerHTML',context));
console.log(JSON.stringify({v3KnowledgeRetrieval:'passed',pageLocation:'passed',sourceFilters:'passed',deduplication:'passed',libraryRoundTrip:'passed',v3HTMLFragments:7,errors,warnings}));

if(errors||warnings)process.exitCode=1;
