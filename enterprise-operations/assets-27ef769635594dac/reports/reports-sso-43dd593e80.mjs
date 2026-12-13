import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';
const form=document.querySelector('#issue'), list=document.querySelector('#reports'), status=document.querySelector('#status');
let client,identity,project;
async function call(name,body){
  const result=await client.functions.invoke(name,{body});
  if(result.error||!result.data?.success)throw Error();
  return result.data.data;
}
function warn(){status.textContent='結果を確認できません。管理窓口で認証を確認してから、もう一度お試しください。';}
async function load(){
  const data=await call('operator-admin-query',{action:'administrativeReports',limit:200});
  if(!Array.isArray(data.reports))throw Error();
  list.replaceChildren();
  form.hidden=false;
  for(const report of data.reports){
    const row=document.createElement('p');
    row.textContent=report.fiscalYear+'年度　'+({anonymous:'匿名集計報告書',workplace:'職場環境改善の実施報告',stress:'ストレスチェック実施結果'}[report.purposeCode]??'行政提出用レポート');
    if(report.downloadAvailable){
      const link=document.createElement('button');link.textContent='PDFを開く';
      link.onclick=async()=>{
        link.disabled=true;
        try{
          const doc=await call('operator-admin-query',{action:'administrativeReport',requestId:report.requestId});
          const url=new URL(doc.signedUrl);
          if(doc.requestId!==report.requestId || url.origin!==project || !url.pathname.startsWith('/storage/v1/object/sign/administrative-reports/'))throw Error();
          await showReport(url,report.fiscalYear);
        }catch{warn();}finally{link.disabled=false;}
      };
      row.append('　',link);
    }else row.append('　'+(report.status==='failed'?'発行失敗':'作成中'));
    list.append(row);
  }
  if(!data.reports.length)list.textContent='発行履歴はありません。';
}
const issue=form.querySelector('[type=submit]'), approve=form.querySelector('#approve'),
 refresh=form.querySelector('#refresh'), preview=form.querySelector('#preview'), yearField=form.elements.year;
let revision;
function clearReview(){
 revision=null;issue.disabled=true;approve.hidden=true;preview.replaceChildren();
}
yearField.oninput=clearReview;
refresh.onclick=()=>review();
approve.onclick=()=>{
 if(revision && confirm(yearField.value+'年度の集計内容を承認しますか？'))review(revision);
};
async function review(expected=null){
 clearReview();
 if(!yearField.reportValidity())return;
 yearField.disabled=refresh.disabled=true;
 try{
  const {data,error}=await client.rpc('operator_annual_review',{y:Number(yearField.value),expected});
  if(error||!data?.revision||!Array.isArray(data.rows))throw Error();
  const heading=document.createElement('h2');
  preview.append(heading);
  if(!data.rows.length){heading.textContent='公開できる集計はありません';return;}
  heading.textContent=data.approved?'承認済み':'下書き';
  for(const row of data.rows){
   const card=document.createElement('article'),title=document.createElement('strong'),value=document.createElement('p');
   const unit=row.unit==='meter'?'%':'点';
   const axes={gender:'性別',age:'年代',region:'地域',industry:'業種',worktype:'働き方',size:'企業規模',region_age_gender:'地域・年代・性別'};
   title.textContent=[axes[row.axis]??row.axis,row.category,row.title].join(' ／ ');
   value.textContent=row.result+unit+'　'+row.n+'人　前年度 '+(row.previous_result==null?'ー':row.previous_result+unit);
   card.append(title,value);preview.append(card);
  }
  revision=data.revision;approve.hidden=data.approved;issue.disabled=!data.approved;
 }catch{preview.textContent='集計を再確認してください。承認・発行は保留中です。';}
 finally{yearField.disabled=refresh.disabled=false;}
}
form.onsubmit=async event=>{
  event.preventDefault();
  const field=form.elements.year, submit=issue;
  if(submit.disabled)return;
  const year=Number(field.value),key='annual-report:'+identity+':'+year;
  const requestId=sessionStorage.getItem(key)??crypto.randomUUID();
  sessionStorage.setItem(key,requestId);refresh.disabled=true;submit.disabled=true;field.disabled=true;status.textContent='PDFを作成中…';
  try{
    await call('juniku-annual-report',{year,requestId});
    await load();sessionStorage.removeItem(key);status.textContent='PDFを発行しました。';
  }catch{warn();}finally{refresh.disabled=false;field.disabled=false;await review();}
};
try{
  const cfg=validateConfig(await(await fetch('../config.json?v=c17d2349190a8a7e',{cache:'no-store'})).json(),new URL('../',location.href).href);
  project=cfg.supabaseUrl;
  client=portalClient(project,cfg.anonKey,{auth:{storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
  const user=await client.auth.getUser();if(!user.data.user)throw Error();identity=user.data.user.id;
  const [year,month]=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date()).split('-').map(Number);
  form.elements.year.value=form.elements.year.max=String(year-(month<4?1:0));
  await load();await review();
}catch{warn();}

let closeReader=()=>{};
async function showReport(url,year){
 closeReader();
 const panel=document.querySelector('#reader'), abort=new AbortController();
 let blobUrl,task,closed=false;
 const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;};
 closeReader=()=>{
  closed=true;abort.abort();task?.destroy();
  if(blobUrl)URL.revokeObjectURL(blobUrl);
  panel.replaceChildren();panel.hidden=true;
 };
 const note=document.createElement('p'),save=document.createElement('a'),canvas=document.createElement('canvas');
 const prev=button('前へ',()=>draw(page-1)),next=button('次へ',()=>draw(page+1));
 let pdf,page=1;
 prev.hidden=next.hidden=save.hidden=true;
 canvas.hidden=true;canvas.style.width='100%';canvas.style.height='auto';
 note.setAttribute('role','status');note.textContent='PDFを読み込んでいます…';
 panel.replaceChildren(button('閉じる',closeReader),'　',save,note,prev,next,canvas);
 panel.hidden=false;panel.scrollIntoView({block:'start'});
 try{
  const res=await fetch(url,{signal:abort.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error();
  const data=new Uint8Array(await res.arrayBuffer());
  if(closed)return;
  if(String.fromCharCode(...data.slice(0,5))!=='%PDF-')throw Error();
  blobUrl=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));
  save.href=blobUrl;save.download=year+'年度_匿名集計報告書.pdf';save.textContent='PDFを保存';save.hidden=false;
  const lib=await import('./pdfjs/pdf.min.mjs?v=c17d2349190a8a7e');
  if(closed)return;
  lib.GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.min.mjs?v=c17d2349190a8a7e',import.meta.url).href;
  task=lib.getDocument({data,isEvalSupported:false});
  pdf=await task.promise;
  if(!closed)await draw(1);
 }catch{
  if(!closed)note.textContent=blobUrl?'プレビューを表示できません。PDFを保存して開いてください。':'PDFを取得できませんでした。発行履歴から開き直してください。';
 }
 async function draw(n){
  prev.disabled=next.disabled=true;
  try{
   const sheet=await pdf.getPage(n);
   if(closed)return;
   const viewport=sheet.getViewport({scale:1440/sheet.getViewport({scale:1}).width});
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   await sheet.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
   page=n;canvas.hidden=false;note.textContent=n+' / '+pdf.numPages+' ページ';
   prev.hidden=next.hidden=pdf.numPages===1;
   prev.disabled=n===1;next.disabled=n===pdf.numPages;
  }catch{canvas.hidden=true;note.textContent='PDFを保存して開いてください。';}
 }
}
window.addEventListener('pagehide',()=>closeReader());
