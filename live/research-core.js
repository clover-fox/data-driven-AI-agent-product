/* Shared, inspectable research rules. No model calls; no raw data leaves this module. */
(function(root){
'use strict';
const version='2026-10-17.1';
const refs={handbook:{title:'World Bank · Impact Evaluation in Practice（第4—8章）',url:'https://www.worldbank.org/en/programs/sief-trust-fund/publication/impact-evaluation-in-practice'},trends:{title:'World Bank · Pre-trend testing 的局限',url:'https://blogs.worldbank.org/en/impactevaluations/revisiting-difference-differences-parallel-trends-assumption-part-i-pre-trend'},selection:{title:'Causal Inference and Machine Learning · Selection on Observables',url:'https://www.causalmlbook.com/selection-on-observables.html'},rdd:{title:'World Bank DIME · Regression Discontinuity',url:'https://dimewiki.worldbank.org/Regression_Discontinuity'}};
const methods={
 descriptive:{name:'描述统计 / 关联分析',boundary:'说明分布、差异和关联；当前记录不足以支持因果表述。',checks:[['measurement','核对概念与测量','记录变量计算口径、单位、缺失编码与样本选择。'],['sampling','核对样本边界','说明代表人群、权重与外推范围。']],refs:['handbook']},
 did:{name:'DID / 事件研究（候选）',boundary:'政策和对照组只是候选设计条件。前趋势不显著不能证明平行趋势；需论证反事实趋势、政策选择及同期冲击。',checks:[['parallel','平行趋势依据','比较政策前轨迹与置信区间；记录检验功效和实质性差异，不以 p > 0.05 作为通过标准。'],['timing','政策选择与时点','说明政策如何选择对象、是否存在提前反应及同期干预。'],['composition','样本和口径稳定','检查处理组/对照组的组成、流失和跨期测量变化。'],['staggered','处理时点与估计方法','记录是否错位实施、效果异质性、聚类层级及稳健性方案。']],refs:['handbook','trends']},
 rdd:{name:'回归不连续 RDD（候选）',boundary:'需要真实的分配阈值和阈值两侧观测；只能讨论阈值附近的局部效应。',checks:[['threshold','规则与阈值','记录运行变量、阈值及处理概率是否跳跃。'],['manipulation','操纵与连续性','检查密度、预定协变量、同期规则断点；不以单次检验证明全部假设。'],['bandwidth','带宽与规格','比较合理带宽、局部拟合及稳健推断；区分清晰与模糊断点。']],refs:['rdd']},
 iv:{name:'工具变量 IV（候选）',boundary:'中签、距离或资格不是天然有效的工具。排他性必须依靠研究背景论证，不能由一阶段显著替代。',checks:[['relevance','相关性与弱工具','报告一阶段与适用的弱工具诊断，不能机械使用通用 F 值阈值。'],['exclusion','排他性与独立性','解释工具是否可能直接影响结果、与遗漏混杂相关。'],['estimand','单调性与目标人群','说明识别对象、依从类型及局部效应的适用边界。']],refs:['handbook']},
 rct:{name:'随机分配分析（候选）',boundary:'先核实分配过程；自然发生的分组不能自动视为随机试验。',checks:[['assignment','随机分配依据','保存分配协议、执行记录与基线平衡检查。'],['compliance','依从与流失','报告不依从、失访及 ITT 的估计对象。'],['spillover','干扰与推断','检查溢出、分配层级及相应标准误。']],refs:['handbook']},
 adjustment:{name:'匹配 / 加权 / 双重稳健（待论证）',boundary:'仅在无未观测混杂、重叠性等假设可辩护时讨论因果解释；双重稳健不能消除未观测混杂。合成控制需要另行核对长时间序列和供体池。',checks:[['confounding','无未观测混杂论证','列出处理前混杂变量及遗漏路径，避免控制处理后的变量。'],['overlap','重叠与平衡','检查共同支持、极端权重及调整后协变量平衡。'],['sensitivity','敏感性与模型','明确估计对象与模型设定，评估未观测混杂的敏感性。']],refs:['selection']}
};
const fields={
 start:{label:'研究起点',options:{A:'已有数据和方向',B:'只有模糊想法',C:'迁移文献方法',D:'结果与预期不符',E:'还说不清问题'}},
 question:{label:'一句研究问题'},hasData:{label:'数据是否到手',options:{yes:'已经拿到',no:'还没有',unknown:'尚不确定'}},
 aim:{label:'希望回答什么',options:{describe:'描述 / 相关',causal:'因果影响',unknown:'尚不确定'}},
 variation:{label:'分配或变化的依据',options:{policy:'政策 / 事件 + 处理组与对照组',threshold:'明确分配阈值',instrument:'候选工具变量',random:'已知随机分配',observed:'仅有观测到的可比对照',none:'尚无识别来源',unknown:'尚不确定'}},
 time:{label:'数据时间结构',options:{cross:'仅一期截面',panel:'同一个体多期面板',repeated:'重复截面 / 多波次',unknown:'尚不确定'}},
 construction:{label:'关键变量怎样计算'},confirmed:{label:'研究问题确认',options:{yes:'我已确认',no:'尚未确认'}}
};
const scripts={
 start:{field:'start',text:'你现在最想推进哪件事？'},
 question:{field:'question',text:'用一句话说，你最想解释哪个现象？也可以先加材料，让助手从材料中提取线索。'},
 construction:{field:'construction',text:'先看变量口径：关键结果变量是怎样计算的？请说明公式、单位、缺失处理或已经观察到的分布。'},
 hasData:{field:'hasData',text:'这次准备使用的数据，已经拿到文件了吗？'},
 aim:{field:'aim',text:'你想描述现象和关联，还是判断某个因素的因果影响？'},
 variation:{field:'variation',text:'哪些条件能帮助解释“为什么接受处理”？如果没有或不确定，也可以先保留。'},
 time:{field:'time',text:'这些记录来自同一期，还是包含变化前后的多个时期？'},
 confirmed:{field:'confirmed',text:'这句研究问题是否准确表达了你的意思？'}
};
function cleanFacts(raw={}){const out={};for(const [key,def] of Object.entries(fields)){const value=raw[key]?.value;if(typeof value!=='string'||value.length>2000||def.options&&!Object.hasOwn(def.options,value))continue;out[key]={value,quote:String(raw[key].quote||'').slice(0,2000),source:raw[key].source==='user'?'user':'conversation'};}return out;}
function nextQuestion(facts){const f=cleanFacts(facts),v=k=>f[k]?.value;
 if(!v('start'))return scripts.start;
 if(v('start')==='D'&&!v('construction'))return scripts.construction;
 if(!v('question'))return scripts.question;
 if(!v('hasData'))return scripts.hasData;
 if(!v('aim'))return scripts.aim;
 if(v('aim')==='causal'&&!v('variation'))return scripts.variation;
 if(v('aim')==='causal'&&v('variation')==='policy'&&!v('time'))return scripts.time;
 if(v('confirmed')!=='yes')return scripts.confirmed;
 return null;
}
function decide(facts){const f=cleanFacts(facts),v=k=>f[k]?.value;let key=null,blocking=[];
 if(v('aim')==='describe')key='descriptive';
 else if(v('aim')==='causal'){
  if(v('variation')==='policy'){
   if(v('time')==='cross'){key='descriptive';blocking.push('当前仅一期截面，缺少前后对比，不能据此使用 DID。');}
   else if(['panel','repeated'].includes(v('time')))key='did';
   else blocking.push('DID 候选需要确认政策前后的时间结构。');
  }else key=({threshold:'rdd',instrument:'iv',random:'rct',observed:'adjustment',none:'descriptive'})[v('variation')]||null;
 }
 if(v('start')==='D'&&!v('construction')){key=null;blocking.unshift('结果复盘先核对变量计算口径，再讨论更换模型；不按显著性筛选方案。');}
 if(v('hasData')==='no')blocking.push('尚无数据，以下仅为设计条件；数据体检与实际估计待数据到手后进行。');
 const method=key?methods[key]:null;
 return {version,key,title:method?.name||'研究条件仍待补充',boundary:method?.boundary||'尚不能给出方法适配结论。先补充会改变判断的研究条件。',checks:method?.checks.map(([id,label,task])=>({id:key+'-'+id,label,task}))||[],references:method?.refs.map(id=>refs[id])||[],blocking,next:nextQuestion(f)};
}
function applyExtraction(facts,updates,messages){let next=cleanFacts(facts);if(!Array.isArray(updates)||updates.length>9)throw new Error('研究条件格式无效。');
 for(const u of updates){if(!u||!Object.hasOwn(fields,u.field)||typeof u.value!=='string'||typeof u.quote!=='string'||u.quote.length<2||u.quote.length>2000||!messages.some(m=>m.role==='user'&&m.content.includes(u.quote)))continue;
  if(u.field==='confirmed')continue; // Only the researcher can confirm the question.
  const valid=cleanFacts({[u.field]:{value:u.value,quote:u.quote,source:'conversation'}});if(valid[u.field]){if(next[u.field]?.value!==u.value)delete next.confirmed;next[u.field]=valid[u.field];}
 }return next;
}
function parseCSV(text){
 if(typeof text!=='string'||text.length>12000000)throw new Error('CSV 最多12 MB。');text=text.replace(/^\uFEFF/,'');
 const rows=[];let row=[],cell='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;}
 else if(c==='"'){if(cell||closed)throw new Error('CSV 引号格式无效。');quoted=true;}
 else if(c===','||c==='\n'||c==='\r'){row.push(cell);cell='';closed=false;if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;if(row.length>1||row.some(x=>x!==''))rows.push(row);row=[];}}
 else {if(closed&&!/\s/.test(c))throw new Error('CSV 引号后有未分隔内容。');if(!closed)cell+=c;}
 if(rows.length>50000||row.length>100)throw new Error('当前支持最多50,000行、100列的本机体检。');}
 if(quoted)throw new Error('CSV 存在未闭合引号。');row.push(cell);if(row.length>1||row.some(x=>x!==''))rows.push(row);
 const headers=(rows.shift()||[]).map(x=>x.trim());if(!headers.length||headers.length>100||headers.some(x=>!x||x.length>200)||new Set(headers).size!==headers.length)throw new Error('字段名必须非空、不重复，最多100列，每个名称最多200字。');
 if(!rows.length||rows.length>50000)throw new Error('CSV 需要1至50,000行数据。');if(rows.some(r=>r.length!==headers.length))throw new Error('各行列数不一致，请检查分隔符；当前仅支持逗号分隔 CSV。');return {headers,rows};
}
const missing=x=>/^(?:|NA|N\/A|null|nan)$/i.test(x.trim());
const numeric=x=>/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(x.trim())&&Number.isFinite(Number(x))&&!/^0\d/.test(x.trim());
function quantile(sorted,p){if(!sorted.length)return null;const n=(sorted.length-1)*p,l=Math.floor(n);return sorted[l]+(sorted[Math.ceil(n)]-sorted[l])*(n-l);}
function profileCSV(text,name='数据.csv'){
 const {headers,rows}=parseCSV(text);let patterns=new Map();
 for(const r of rows){const pattern=r.flatMap((x,i)=>missing(x)?[headers[i]]:[]).join('、');if(pattern)patterns.set(pattern,(patterns.get(pattern)||0)+1);}
 const columns=headers.map((name,i)=>{const raw=rows.map(r=>r[i]),valid=raw.filter(x=>!missing(x)),isNum=valid.length>0&&valid.every(numeric),counts=new Map();for(const x of valid)counts.set(x,(counts.get(x)||0)+1);
 const out={name,type:isNum?'数值':'分类 / 文本',valid:valid.length,missing:rows.length-valid.length,missingRate:(rows.length-valid.length)/rows.length,unique:counts.size,top:[...counts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([value,count])=>({value:value.slice(0,100),count})),numeric:isNum};
 if(isNum){const vals=valid.map(Number).sort((a,b)=>a-b);if(vals.some(x=>Math.abs(x)>1e140))throw new Error('数值范围过大，请核对单位或编码后重试。');const min=vals[0],max=vals.at(-1),q1=quantile(vals,.25),q3=quantile(vals,.75);out.stats={min,max,q1,median:quantile(vals,.5),q3,mean:vals.reduce((n,x)=>n+x/vals.length,0)};out.outliers=vals.filter(x=>x<q1-1.5*(q3-q1)||x>q3+1.5*(q3-q1)).length;
 const buckets=Array.from({length:min===max?1:8},(_,j)=>({low:min+(max-min)*j/8,high:min+(max-min)*(j+1)/8,count:0}));for(const x of vals)buckets[min===max?0:Math.min(7,Math.floor((x-min)/(max-min)*8))].count++;out.histogram=buckets;
 }return out;});
 const nums=columns.flatMap((c,i)=>c.numeric?[i]:[]).slice(0,12),correlations=[];
 for(let a=0;a<nums.length;a++)for(let b=a+1;b<nums.length;b++){const x=nums[a],y=nums[b],pairs=rows.filter(r=>!missing(r[x])&&!missing(r[y])).map(r=>[+r[x],+r[y]]),n=pairs.length;let r=null;if(n>=3){const mx=pairs.reduce((s,p)=>s+p[0]/n,0),my=pairs.reduce((s,p)=>s+p[1]/n,0),sx=pairs.reduce((s,p)=>s+(p[0]-mx)**2,0),sy=pairs.reduce((s,p)=>s+(p[1]-my)**2,0);if(sx&&sy)r=pairs.reduce((s,p)=>s+(p[0]-mx)*(p[1]-my),0)/(Math.sqrt(sx)*Math.sqrt(sy));}correlations.push({x:headers[x],y:headers[y],n,r:Number.isFinite(r)?r:null});}
 const report={name,rows:rows.length,columns,missingPatterns:[...patterns.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6),correlations,createdAt:new Date().toISOString(),version};
 return {report,table:{headers,rows}};
}
function groupSummary(table,value,time,group){const vi=table.headers.indexOf(value),ti=table.headers.indexOf(time),gi=table.headers.indexOf(group);if(vi<0||ti<0)throw new Error('请选择结果变量和时间字段。');const bins=new Map();
 for(const row of table.rows){if(missing(row[vi])||missing(row[ti])||!numeric(row[vi])||gi>=0&&missing(row[gi]))continue;const key=JSON.stringify([row[ti],gi<0?'全部样本':row[gi]]);const bin=bins.get(key)||{time:row[ti],group:gi<0?'全部样本':row[gi],n:0,mean:0};bin.n++;bin.mean+=(Number(row[vi])-bin.mean)/bin.n;bins.set(key,bin);if(bins.size>100)throw new Error('时间与分组组合超过100个，请先在数据中整理较粗的波次 / 分组。');}
 return {value,time,group,rows:[...bins.values()].sort((a,b)=>a.time.localeCompare(b.time,'zh-CN',{numeric:true})),note:'仅为完整记录的组内均值；样本组成可能变化，不能替代平行趋势或因果检验。'};
}
const api={version,refs,methods,fields,scripts,cleanFacts,decide,nextQuestion,applyExtraction,parseCSV,profileCSV,groupSummary};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ResearchCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
