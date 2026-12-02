import {validateConfig} from '../config-policy.mjs';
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
          location.assign(url.href);
        }catch{warn();}finally{link.disabled=false;}
      };
      row.append('　',link);
    }else row.append('　'+(report.status==='failed'?'発行失敗':'作成中'));
    list.append(row);
  }
  if(!data.reports.length)list.textContent='発行履歴はありません。';
}
form.onsubmit=async event=>{
  event.preventDefault();
  const field=form.elements.year, submit=form.querySelector('button');
  if(submit.disabled)return;
  const year=Number(field.value),key='annual-report:'+identity+':'+year;
  const requestId=sessionStorage.getItem(key)??crypto.randomUUID();
  sessionStorage.setItem(key,requestId);submit.disabled=true;field.disabled=true;status.textContent='PDFを作成中…';
  try{
    await call('juniku-annual-report',{year,requestId});
    await load();sessionStorage.removeItem(key);status.textContent='PDFを発行しました。';
  }catch{warn();}finally{submit.disabled=false;field.disabled=false;}
};
try{
  const cfg=validateConfig(await(await fetch('../config.json',{cache:'no-store'})).json(),new URL('../',location.href).href);
  project=cfg.supabaseUrl;
  client=globalThis.supabase.createClient(project,cfg.anonKey,{auth:{storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
  const user=await client.auth.getUser();if(!user.data.user)throw Error();identity=user.data.user.id;
  const [year,month]=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date()).split('-').map(Number);
  form.elements.year.value=form.elements.year.max=String(year-(month<4?1:0));
  await load();
}catch{warn();}
