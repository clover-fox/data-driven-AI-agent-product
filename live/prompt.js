'use strict';
let promptController=null,promptOwner=null,promptOriginal='';
$('#improve-prompt').onclick=()=>{
  if(running)return notice('请等当前回复结束后再完善提示词。');
  const value=$('#composer').value.trim();if(!value){$('#composer').focus();return notice('先写下想解决的问题，再点击完善提示词。');}
  promptOwner=current.id;promptOriginal=value;$('#prompt-original').value=value;$('#prompt-draft').value='';$('#prompt-state').textContent='原文会保留。你可以生成草稿，再决定是否采用。';$('#prompt-adopt').disabled=true;$('#prompt-generate').disabled=false;$('#prompt-dialog').showModal();
};
$('#prompt-generate').onclick=async()=>{
  if(!connection.configured){$('#prompt-state').textContent='请先在连接设置中配置模型。原始输入已保留。';return;}
  const controller=new AbortController();promptController=controller;$('#prompt-generate').disabled=true;$('#prompt-state').textContent='正在完善表达…';
  try{const response=await fetch('/api/improve-prompt',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json','X-Workspace-Token':connection.token},body:JSON.stringify({draft:promptOriginal,recent:current.messages.slice(-4).map(m=>({role:m.role,content:m.content}))})});const result=await response.json();if(!response.ok)throw new Error(result.error||'生成失败。');if(promptController!==controller)return;$('#prompt-draft').value=result.draft;$('#prompt-adopt').disabled=false;$('#prompt-state').textContent='草稿已生成。请检查事实与约束，可继续编辑后再采用。';$('#prompt-generate').textContent='重新生成';}
  catch(error){if(error.name!=='AbortError')$('#prompt-state').textContent=error.message+' 原始输入已保留。';}
  finally{if(promptController===controller){promptController=null;$('#prompt-generate').disabled=false;}}
};
$('#prompt-adopt').onclick=()=>{const draft=$('#prompt-draft').value.trim();if(!draft)return;if(current.id!==promptOwner)return notice('讨论已切换，请在当前讨论重新完善。');$('#composer').value=draft;current.draft=draft;save();$('#prompt-dialog').close();$('#composer').focus();notice('已填回输入框，可修改后发送。');};
$('#prompt-original-use').onclick=()=>{$('#prompt-dialog').close();};
$('#prompt-dialog').addEventListener('close',()=>{promptController?.abort();promptController=null;});
