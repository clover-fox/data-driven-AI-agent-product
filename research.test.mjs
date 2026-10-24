import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {createApp} from './server.mjs';
const R=createRequire(import.meta.url)('./live/research-core.js');
const facts=o=>Object.fromEntries(Object.entries(o).map(([key,value])=>[key,{value,source:'user',quote:'人工构造回归用例，非专家金标准'}]));
const cases=[
 ['描述数据不触发因果方法',{aim:'describe',variation:'random'},'descriptive'],
 ['没有识别来源仅做相关',{aim:'causal',variation:'none'},'descriptive'],
 ['未知识别来源不猜测',{aim:'causal',variation:'unknown'},null],
 ['单期截面不可DID',{aim:'causal',variation:'policy',time:'cross'},'descriptive'],
 ['面板政策可核查DID',{aim:'causal',variation:'policy',time:'panel'},'did'],
 ['重复截面不自动排除DID',{aim:'causal',variation:'policy',time:'repeated'},'did'],
 ['没有时间结构不定DID',{aim:'causal',variation:'policy'},null],
 ['截面阈值可核查RDD',{aim:'causal',variation:'threshold',time:'cross'},'rdd'],
 ['工具变量尚需排他性',{aim:'causal',variation:'instrument'},'iv'],
 ['随机分配核查依从和干扰',{aim:'causal',variation:'random'},'rct'],
 ['可比对照不等于可做合成控制',{aim:'causal',variation:'observed'},'adjustment'],
 ['没有数据只做设计条件',{aim:'causal',variation:'policy',time:'panel',hasData:'no'},'did'],
 ['目标未明不猜因果',{variation:'policy',time:'panel'},null]
];
for(const start of ['A','B','C','D','E'])for(const [name,conditions,key] of cases)test(`研究起点 ${start} · ${name}`,()=>{const d=R.decide(facts({start,...conditions}));assert.equal(d.key,start==='D'?null:key);if(d.key){assert.ok(d.references.length);assert.ok(d.checks.length);assert.ok(d.boundary);}if(conditions.hasData==='no')assert.match(d.blocking.join(''),/尚无数据/);if(start==='D')assert.equal(d.next.field,'construction');});
test('已知条件不重复问，确认只能由研究者操作',()=>{assert.equal(R.nextQuestion(facts({start:'A',question:'同店消费怎样变化',hasData:'yes',aim:'describe'})).field,'confirmed');assert.equal(R.nextQuestion(facts({start:'A',question:'同店消费怎样变化',hasData:'yes',aim:'describe',confirmed:'yes'})),null);const f=R.applyExtraction({},[{field:'confirmed',value:'yes',quote:'我已确认'},{field:'time',value:'panel',quote:'不存在的引用'},{field:'hasData',value:'yes',quote:'我有数据'}],[{role:'user',content:'我已确认，我有数据'}]);assert.deepEqual(Object.keys(f),['hasData']);});
test('更正条件清除旧确认；未知枚举与原型键不进入条件',()=>{const result=R.applyExtraction(facts({time:'panel',confirmed:'yes'}),[{field:'time',value:'cross',quote:'其实只有一期截面'},{field:'__proto__',value:'x',quote:'其实只有一期截面'},{field:'variation',value:'magical',quote:'其实只有一期截面'}],[{role:'user',content:'其实只有一期截面'}]);assert.equal(result.time.value,'cross');assert.equal(result.confirmed,undefined);assert.equal(result.variation,undefined);});
test('CSV真实计算保留整行缺失、引号、常量相关和前导零',()=>{const {report:r}=R.profileCSV('id,x,y,note\r\n001,1,4,"a,b"\r\n002,3,4,"two\nlines"\r\n003,NA,4,ok\r\n,,,\r\n004,5,4,ok');assert.equal(r.rows,5);assert.equal(r.columns[0].numeric,false);assert.equal(r.columns[1].missing,2);assert.equal(r.columns[1].stats.mean,3);assert.equal(r.columns[1].stats.median,3);assert.equal(r.columns[1].histogram.reduce((s,b)=>s+b.count,0),3);assert.equal(r.correlations[0].r,null);assert.equal(r.columns[3].top[0].count,2);assert.equal(r.missingPatterns.length,2);});
test('CSV拒绝重复表头、缺列、坏引号、空文件与超大数值',()=>{for(const text of ['a,a\n1,2','a,b\n1','a,b\n"1,2','a,b','a,b\n1e300,2'])assert.throws(()=>R.profileCSV(text));});
test('分组均值按完整记录计算，不把空值当零',()=>{const {table}=R.profileCSV('wave,group,y\n1,A,2\n1,A,4\n1,A,NA\n2,A,6\n2,B,10');const g=R.groupSummary(table,'y','wave','group');assert.deepEqual(g.rows[0],{time:'1',group:'A',n:2,mean:3});assert.match(g.note,/不能替代/);});
test('服务端条件提取有原话出处，并生成确定的方法边界',async()=>{
 const server=createApp({apiKey:'fixture-no-cost',fetchImpl:async(_,options)=>{const body=JSON.parse(options.body);assert.ok(body.tools.some(t=>t.function.name==='record_research_context'));assert.match(body.messages[1].content,/ruleDecision/);const call={updates:[{field:'start',value:'A',quote:'我有数据'},{field:'question',value:'政策效果',quote:'政策效果'},{field:'aim',value:'causal',quote:'因果影响'},{field:'variation',value:'policy',quote:'有政策和对照组'},{field:'time',value:'cross',quote:'只有一期截面'}]};return new Response('data: '+JSON.stringify({choices:[{delta:{tool_calls:[{index:0,function:{name:'record_research_context',arguments:JSON.stringify(call)}}]},finish_reason:'tool_calls'}]})+'\n\ndata: [DONE]\n\n');}});
 server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
 try{const status=await(await fetch(base+'/api/status')).json();const response=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json','X-Workspace-Token':status.token},body:JSON.stringify({messages:[{role:'user',content:'我有数据，研究政策效果的因果影响，有政策和对照组，但只有一期截面'}],sources:[],materials:[],research:{facts:{}}})});const text=await response.text();assert.match(text,/"type":"research"/);assert.match(text,/不能据此使用 DID/);assert.match(text,/"key":"descriptive"/);assert.match(text,/"type":"done"/);assert.equal((await fetch(base+'/research-core.js')).status,200);}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
