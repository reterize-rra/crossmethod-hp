export function companyReports(client, enterpriseId, project) {
  const panel = document.createElement('details');
  const label = document.createElement('summary');
  const content = document.createElement('div');
  label.textContent = '四半期レポート';
  content.setAttribute('aria-live', 'polite');
  panel.append(label, content);
  let loading = false;
  async function query(body) {
    const {data, error} = await client.functions.invoke('operator-admin-query', {body});
    if (error || !data?.success) throw Error();
    return data.data;
  }
  async function load() {
    if (!panel.open || loading) return;
    loading = true;
    content.textContent = '読み込み中…';
    try {
      const {reports} = await query({action:'analysis', enterpriseId});
      const items = document.createDocumentFragment();
      for (const report of reports) {
        if (report.enterpriseId !== enterpriseId) throw Error();
        const row = document.createElement('p');
        row.textContent = report.periodKey + '　';
        if (report.pdfAvailable) {
          const open = document.createElement('button');
          open.type = 'button';
          open.textContent = 'PDFを開く';
          open.onclick = async () => {
            open.disabled = true;
            try {
              const doc = await query({action:'quarterlyReport', reportId:report.reportId});
              const url = new URL(doc.signedUrl);
              if (doc.enterpriseId !== enterpriseId || doc.reportId !== report.reportId ||
                  url.origin !== new URL(project).origin ||
                  !url.pathname.startsWith('/storage/v1/object/sign/enterprise-reports/')) throw Error();
              if (panel.isConnected && panel.open && open.isConnected && content.contains(open)) await showReport(panel,open,url,report.periodKey);
            } catch {
              open.textContent = 'PDFを再取得';
            } finally { open.disabled = false; }
          };
          row.append(open);
        } else row.append('PDF未発行');
        items.append(row);
      }
      content.replaceChildren(items);
      if (!reports.length) content.textContent = '発行済みのレポートはありません。';
    } catch {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'レポートを再取得';
      retry.onclick = load;
      content.replaceChildren(retry);
    } finally { loading = false; }
  }
  panel.ontoggle = load;
  return panel;
}

async function showReport(panel,button,url,period){
  const dialog=document.createElement('dialog');
  dialog.className='quarter-reader';
  dialog.setAttribute('aria-label','四半期レポート');
  const bar=document.createElement('div'), status=document.createElement('output');
  const pageBox=document.createElement('div'), save=document.createElement('a');
  function control(label,action){
    const b=document.createElement('button');
    b.type='button'; b.textContent=label; b.onclick=action; return b;
  }
  let task,blobUrl,number=1,disposed=false;
  const abort=new AbortController();
  const prev=control('前へ',()=>render(number-1)),next=control('次へ',()=>render(number+1));
  const close=control('閉じる',dispose);
  prev.disabled=next.disabled=true;
  save.hidden=true;save.textContent='PDFを保存';save.download='JUN-IKU-'+period+'.pdf';
  status.textContent='読み込み中…';
  bar.append(prev,status,next,save,close);dialog.append(bar,pageBox);
  panel.append(dialog);
  const observer=new MutationObserver(()=>{if(!button.isConnected||!dialog.isConnected||!panel.open)dispose()});
  function dispose(){
    if(disposed)return;
    disposed=true;observer.disconnect();window.removeEventListener('pagehide',dispose);
    abort.abort();task?.destroy().catch(()=>{});
    if(blobUrl)URL.revokeObjectURL(blobUrl);
    dialog.close();dialog.remove();
    if(button.isConnected && panel.open){button.disabled=false;button.focus({preventScroll:true});}
  }
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
  window.addEventListener('pagehide',dispose);
  dialog.oncancel=dispose;dialog.showModal();
  async function render(n){
    prev.disabled=next.disabled=true;
    try{
      const pdf=await task.promise,page=await pdf.getPage(n);
      if(disposed)return;
      const viewport=page.getViewport({scale:2}),canvas=document.createElement('canvas');
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
      if(disposed)return;
      canvas.setAttribute('role','img');canvas.setAttribute('aria-label',period+' 四半期レポート '+n+'ページ');
      pageBox.replaceChildren(canvas);pageBox.scrollTop=0;number=n;
      status.textContent=n+' / '+pdf.numPages;
      prev.disabled=n===1;next.disabled=n===pdf.numPages;
      // A failed text extraction must not hide a successfully painted page.
      const text=await page.getTextContent().catch(()=>null);
      if(text && !disposed && canvas.isConnected){
        const label=text.items.map(item=>item.str).filter(Boolean).join(' ');
        if(label)canvas.setAttribute('aria-label',label);
      }
    }catch{if(!disposed){pageBox.replaceChildren();status.textContent='表示できません。PDFを保存してご確認ください。'}}
  }
  try{
    const res=await fetch(url,{signal:abort.signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
    if(!res.ok)throw Error();
    const bytes=new Uint8Array(await res.arrayBuffer());
    if(disposed)return;
    if(new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw Error();
    blobUrl=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    save.href=blobUrl;save.hidden=false;
    const pdf=await import('./pdfjs/pdf.min.mjs');
    if(disposed)return;
    pdf.GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.min.mjs',import.meta.url).href;
    task=pdf.getDocument({data:bytes,isEvalSupported:false,cMapPacked:true,cMapUrl:new URL('./pdfjs/cmaps/',import.meta.url).href,standardFontDataUrl:new URL('./pdfjs/standard_fonts/',import.meta.url).href});
    await render(1);
  }catch{if(!disposed){if(blobUrl)status.textContent='PDFを保存してご確認ください。';else{dispose();throw Error()}}}
}
