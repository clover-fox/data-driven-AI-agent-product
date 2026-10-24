'use strict';
const LiveDocuments={
  async parse(file,onProgress=()=>{}){
    if(!/\.(pdf|txt|md|csv)$/i.test(file.name)||file.size>20*1024*1024)throw new Error('请选择20 MB以内的 PDF、TXT、Markdown 或字段说明 CSV。');
    const buffer=await file.arrayBuffer();
    const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))).map(b=>b.toString(16).padStart(2,'0')).join('');
    const doc={id:'kb_'+crypto.randomUUID(),title:file.name.replace(/\.[^.]+$/,''),filename:file.name,author:'',kind:/\.pdf$/i.test(file.name)?'pdf':'text',status:'reading',pages:[],totalPages:0,size:file.size,at:new Date().toISOString(),collection:'unfiled',trashed:false,url:'',doi:'',error:'',tags:[],fingerprint,fileBlob:file};
    if(doc.kind==='pdf'){
      let pdf;
      try{
        const engine=await import('/pdfjs.mjs');engine.GlobalWorkerOptions.workerSrc='/pdfjs-worker.mjs';
        pdf=await engine.getDocument({data:new Uint8Array(buffer),isEvalSupported:false,useSystemFonts:true,disableFontFace:true,useWorkerFetch:false}).promise;doc.totalPages=pdf.numPages;
        const meta=await pdf.getMetadata().catch(()=>null);if(meta?.info?.Title?.trim()&&meta.info.Title.length<500&&!/^(untitled|document)$/i.test(meta.info.Title.trim()))doc.title=meta.info.Title.trim();doc.author=String(meta?.info?.Author||'').slice(0,400);
        let size=0;
        for(let pageNumber=1;pageNumber<=Math.min(pdf.numPages,150);pageNumber++){
          onProgress('正在本机提取 '+file.name+' · '+pageNumber+' / '+pdf.numPages+' 页');
          const page=await pdf.getPage(pageNumber),content=await page.getTextContent();const text=content.items.map(item=>(item.str||'')+(item.hasEOL?'\n':' ')).join('').replace(/[ \t]+/g,' ').trim();page.cleanup();
          const remaining=800000-size;doc.pages.push({number:pageNumber,text:text.slice(0,remaining)});size+=text.length;if(size>=800000)break;
          if(pageNumber%5===0)await new Promise(resolve=>setTimeout(resolve,0));
        }
        doc.status=doc.pages.some(p=>p.text.trim().length>15)?(doc.pages.length<doc.totalPages||size>800000?'partial':'indexed'):'needs-text';
        if(doc.status==='needs-text')doc.error='未提取到可检索文字。扫描件需要先做 OCR；加密文件请先解密。';
      }catch(error){doc.status='failed';doc.error=error.name==='PasswordException'?'文件需要密码，请先解密后重新导入。':'PDF解析失败，请检查文件或改用文字版。';}
      finally{if(pdf)await pdf.destroy().catch(()=>{});}
    }else{
      const text=new TextDecoder().decode(buffer).replace(/\u0000/g,'');
      if(/\.csv$/i.test(file.name)&&text.trim().split(/\r?\n/).length>1)throw new Error('CSV仅接受一行字段名，请将交易明细另存为字段说明后导入。');
      doc.pages=[{number:1,text:text.slice(0,800000)}];doc.totalPages=1;doc.status=text.trim()?(text.length>800000?'partial':'indexed'):'needs-text';
    }
    return doc;
  },
  source(doc){
    let text='',includedPages=0,truncated=false;
    for(const page of doc.pages){const piece=(doc.kind==='pdf'?'[第 '+page.number+' 页]\n':'')+page.text+'\n\n';if(text.length+piece.length>80000){text+=piece.slice(0,80000-text.length);truncated=true;includedPages++;break;}text+=piece;includedPages++;}
    return {id:'Slib_'+doc.id.replace(/[^a-zA-Z0-9_]/g,''),libraryId:doc.id,name:doc.title.slice(0,200),text:(doc.url?'原始来源：'+doc.url+'\n':'')+text,kind:doc.kind,pagesRead:includedPages,totalPages:doc.totalPages,partial:truncated||doc.status==='partial',url:doc.url};
  }
};
