let active;
export function closeDocument(){
 const previous=active;
 active=null;
 if(!previous)return;
 previous.abort.abort();
 previous.pdf?.destroy().catch(()=>{});
 previous.box.replaceChildren();
 previous.button.disabled=false;
 if(previous.url)URL.revokeObjectURL(previous.url);
}
window.addEventListener('pagehide',closeDocument);
export function documentButtons(host,bill,client,project,current){
 if(!['unpaid','paid'].includes(bill.status))return;
 const box=document.createElement('section');
 box.setAttribute('aria-live','polite');
 for(const kind of bill.status==='paid'?['invoice','receipt']:['invoice']){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=(kind==='invoice'?'請求書':'領収書')+'PDFを開く';
  host.append(button);
  button.onclick=async()=>{
   if(!current())return;
   closeDocument();
   const state={box,button,abort:new AbortController()};
   active=state;
   const valid=()=>active===state&&current()&&host.isConnected;
   button.disabled=true;
   box.textContent='読み込み中…';
   try{
    const {data,error}=await client.functions.invoke('enterprise-registry',{body:{
     action:'billingDocument',enterpriseId:bill.enterpriseId,billingMonthId:bill.billingMonthId,documentKind:kind
    },signal:state.abort.signal});
    if(!valid())return;
    if(error||!data?.success)throw Error();
    const file=data.data;
    if(file.ready===false){box.textContent='PDFを準備中です。少し待ってから開いてください。';return}
    if(file.ready!==true||file.enterpriseId!==bill.enterpriseId||file.billingMonthId!==bill.billingMonthId||
       file.invoiceNumber!==bill.invoiceNumber||file.documentKind!==kind)throw Error();
    const url=new URL(file.signedUrl);
    if(url.protocol!=='https:'||url.origin!==new URL(project).origin||
       !url.pathname.startsWith('/storage/v1/object/sign/enterprise-billing/'))throw Error();
    const response=await fetch(url,{signal:state.abort.signal,redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error();
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength!==file.sizeBytes||new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error();
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
    if(hash!==file.contentSha256)throw Error();
    if(!valid())return;
    state.url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    const save=document.createElement('a'),close=document.createElement('button'),frame=document.createElement('iframe');
    save.href=state.url;save.download=bill.invoiceNumber+'-'+kind+'.pdf';save.textContent='PDFを保存';
    close.type='button';close.textContent='閉じる';close.onclick=()=>{closeDocument();button.focus()};
    frame.title=kind==='invoice'?'請求書PDF':'領収書PDF';frame.src=state.url;
    frame.className='billing-pdf';
    const alternate=document.createElement('button');
    alternate.type='button';
    alternate.textContent='PDFが表示されない場合';
    alternate.onclick=async()=>{
     if(!valid()||alternate.disabled)return;
     alternate.disabled=true;
     const pages=document.createElement('div');
     pages.textContent='表示中…';
     frame.replaceWith(pages);
     try{
      const pdf=await import('./pdfjs/pdf.min.mjs?v=c17d2349190a8a7e');
      if(!valid())return;
      pdf.GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.min.mjs?v=c17d2349190a8a7e',import.meta.url).href;
      state.pdf=pdf.getDocument({data:bytes.slice(0),isEvalSupported:false,disableFontFace:false,cMapPacked:true,cMapUrl:new URL('./pdfjs/cmaps/',import.meta.url).href,standardFontDataUrl:new URL('./pdfjs/standard_fonts/',import.meta.url).href});
      const doc=await state.pdf.promise;
      pages.replaceChildren();
      for(let i=1;i<=doc.numPages&&valid();i++){
       const page=await doc.getPage(i);
       if(!valid())return;
       const viewport=page.getViewport({scale:2});
       const canvas=document.createElement('canvas');
       canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
       canvas.style.width='100%';
       await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
       if(!valid())return;
       canvas.setAttribute('role','img');
       canvas.setAttribute('aria-label',(await page.getTextContent()).items.map(item=>item.str).join(' '));
       pages.append(canvas);
      }
      alternate.hidden=true;
     }catch{
      if(!valid())return;
      pages.replaceWith(frame);
      alternate.textContent='再表示を試すか、PDFを保存してください';
      alternate.disabled=false;
     }
    };
    const payment=document.createElement('strong');
    payment.textContent=bill.status==='paid'?'台帳上は入金済みです。':'台帳上は未入金です。';
    const note=document.createElement('p');
    note.append(payment);
    if(kind==='invoice'&&bill.status==='paid')note.append(' 請求書の「未入金」は発行時点の表示です。再度のお支払いは不要です。');
    box.replaceChildren(note,save,close,alternate,frame);
    alternate.click();
    box.scrollIntoView({block:'nearest'});
   }catch{if(valid())box.textContent='PDFを開けませんでした。台帳を更新してもう一度お試しください。'}
   finally{if(active===state)button.disabled=false}
  };
 }
 host.append(box);
 host.addEventListener('toggle',()=>{if(!host.open&&active?.box===box)closeDocument()});
}
