import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {isPublicAddress,validatePublicURL,extractPublicHTML,readPublicLink,improveResearchPrompt} from './research-tools.mjs';

test('link reader blocks internal, mapped, disguised and credential-bearing targets',()=>{
  for(const value of ['http://127.0.0.1','http://2130706433','https://[::1]','https://[::ffff:127.0.0.1]','http://169.254.169.254/latest/meta-data','http://10.0.0.1','https://user:secret@example.org','http://example.org:8000','file:///etc/passwd'])assert.throws(()=>validatePublicURL(value));
  assert.equal(isPublicAddress('192.168.1.1'),false);assert.equal(isPublicAddress('93.184.216.34'),true);assert.equal(validatePublicURL('https://example.org/article#section').href,'https://example.org/article');
});
test('HTML reading extracts article text without script, navigation or fabricated summary',()=>{
  const result=extractPublicHTML('<title>论文 &amp; 方法</title><nav>导航</nav><article><p>真实正文&#12290;</p><script>alert(1)</script><p>第二段</p></article>');assert.equal(result.title,'论文 & 方法');assert.match(result.text,/真实正文。/);assert.doesNotMatch(result.text,/alert|导航/);
});
function requestWith(responseFactory,inspect=()=>{}){return (url,options,callback)=>{inspect(url,options);const req=new EventEmitter();req.end=()=>queueMicrotask(()=>{const response=new PassThrough(),result=responseFactory(url);response.statusCode=result.status||200;response.headers=result.headers||{'content-type':'text/html'};callback(response);response.end(result.body||'');});req.destroy=error=>req.emit('error',error);return req;};}
test('link reader pins validated DNS address and preserves original TLS hostname',async()=>{
  const request=requestWith(()=>({body:'<title>Public</title><article>'+('Actual evidence. '.repeat(12))+'</article>'}),(url,options)=>{assert.equal(url.hostname,'example.org');options.lookup('example.org',{all:true},(error,list)=>{assert.equal(error,null);assert.deepEqual(list,[{address:'93.184.216.34',family:4}]);});});
  const result=await readPublicLink('https://example.org/article',{lookup:async()=>[{address:'93.184.216.34',family:4}],requestHTTPS:request});assert.equal(result.kind,'text');assert.match(result.text,/Actual evidence/);
});
test('redirect to an internal address is rejected before a second request',async()=>{
  let calls=0;await assert.rejects(readPublicLink('https://example.org',{lookup:async()=>[{address:'93.184.216.34',family:4}],requestHTTPS:requestWith(()=>{calls++;return {status:302,headers:{location:'http://127.0.0.1:4318/api/status'}};})}),/不能读取/);assert.equal(calls,1);
});
test('mixed public/private DNS records are rejected',async()=>{
  await assert.rejects(readPublicLink('https://example.org',{lookup:async()=>[{address:'93.184.216.34',family:4},{address:'10.0.0.1',family:4}]}),/受限地址/);
});
test('prompt enhancement returns editable text, limits context and excludes attachments',async()=>{
  const payload={draft:'我有单店交易数据，想研究心理预算',recent:[{role:'user',content:'只看单店'}],sources:[{text:'private-document'}]};
  const result=await improveResearchPrompt(payload,{apiKey:'test-key',model:'mock',endpoint:'https://api.example.org/chat',fetchImpl:async(_url,options)=>{const body=JSON.parse(options.body);assert.equal(body.stream,false);assert.doesNotMatch(options.body,/private-document/);assert.match(options.body,/单店/);return Response.json({choices:[{message:{content:'请先判断单店交易数据能否支持心理预算的测量。'},finish_reason:'stop'}]});}});assert.match(result.draft,/单店交易/);
});
