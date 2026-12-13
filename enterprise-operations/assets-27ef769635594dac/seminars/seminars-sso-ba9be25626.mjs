import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';
const panel=document.querySelector('#panel'), status=document.querySelector('#status');
const base=new URL('./',location.href);
const key=new URL(location.href).searchParams.get('apply');
let client, revision=0;
function node(tag,value=''){const e=document.createElement(tag);e.textContent=value;return e;}
function clear(){panel.replaceChildren();status.textContent='';}
function button(label,action){
 const b=node('button',label);b.type='button';b.onclick=()=>run(b,action);panel.append(b);
}
async function run(b,action){
 if(b.disabled||!b.isConnected)return;const current=++revision;b.disabled=true;status.textContent='';
 try{await action();}catch{if(current===revision)status.textContent='処理結果を確認できません。通信状態を確認してもう一度お試しください。';}
 finally{b.disabled=false;}
}
async function rpc(name,args){
 const current=revision;
 const {data,error,status:http}=await client.rpc(name,args);
 if(http===401||http===403||['42501','PGRST301','PGRST303'].includes(error?.code)){
  if(key===null&&current===revision){
   revision++;
   clear();
   status.textContent='運営権限を確認できません。管理サイトで再認証してください。';
  }
  throw error||Error();
 }
 if(error)throw error;
 return data;
}
function input(form,label,type,limit,required=true){
 const wrap=node('label',label),field=node(type==='textarea'?'textarea':'input');
 if(type!=='textarea')field.type=type;
 field.required=required;if(limit)field.maxLength=limit;wrap.append(field);form.append(wrap);return field;
}
function submit(form,label,action){
 const b=node('button',label);form.append(b);form.onsubmit=e=>{e.preventDefault();run(b,action);};
}
async function participant(){
 const title=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(key)?await rpc('seminar_registration_title',{p_key:key}):null;
 clear();if(!title){panel.append(node('p','現在、この講座の申し込みは受け付けていません。'));return;}
 panel.append(node('h2',title));const form=node('form');panel.append(form);
 const name=input(form,'氏名','text',100),company=input(form,'企業名（任意）','text',150,false),email=input(form,'メールアドレス','email',254);
 form.append(node('p','入力内容は、JUN-IKUがこの講座の受付・運営連絡に使用します。'));
 submit(form,'申し込む',async()=>{
  await rpc('submit_seminar_registration',{p_key:key,p_name:name.value,p_company:company.value,p_email:email.value});
  clear();panel.append(node('h2','申し込みを受け付けました'),node('p',title));
 });
}
async function command(body){
 const current=revision;
 const {data,error}=await client.functions.invoke('operator-admin-command',{body});
 if(current!==revision)throw Error();
 if(error||!data?.data?.seminarId)throw Error();return data.data;
}
function compose(){
 clear();button('‹ 研修・セミナー',home);const form=node('form');panel.append(form);
 const select=node('select');for(const text of ['JUN-IKU主催','外部主催'])select.add(new Option(text,text));
 const mode=node('label','主催区分');mode.append(select);form.append(mode);
 const title=input(form,'講座名','text',200),start=input(form,'開催日時（日本時間）','datetime-local'),format=input(form,'開催形式','text',100);
 const organizer=input(form,'主催者','text',200),url=input(form,'主催者の申込URL','url',2000,false);
 const body=input(form,'内容','textarea',4000);body.value='研修の内容\n\n対象者\n\n参加方法';
 function change(){const external=select.selectedIndex===1;organizer.readOnly=!external;organizer.value=external?'':'JUN-IKU';url.parentElement.hidden=!external;url.required=external;}
 select.onchange=change;change();
 const id=crypto.randomUUID();
 submit(form,'下書きを保存',async()=>{
  if(select.selectedIndex===1&&new URL(url.value).protocol!=='https:'){status.textContent='HTTPSの申込URLを入力してください。';return;}
  await command({action:'saveSeminar',clientRequestId:id,title:title.value,startsAt:new Date(start.value+':00+09:00').toISOString(),organizer:organizer.value,formatLabel:format.value,body:body.value,externalApplicationUrl:select.selectedIndex===1?url.value:base.href+'?apply='+id});await home();
 });
}
async function inbox(cursor,previous=[]){
 const current=revision;
 const rows=await rpc('operator_seminar_inbox',{p_before:cursor?.received_at??null,p_id:cursor?.id??null});
 if(current!==revision)return;
 clear();button('‹ 研修・セミナー',home);panel.append(node('h2','セミナー申込'));
 if(previous.length)button('前の50件',()=>inbox(previous.at(-1),previous.slice(0,-1)));
 if(!rows.length)panel.append(node('p','申込はありません'));
 for(const row of rows)button(row.title+' ／ '+row.name+(row.seen_at?'':'　新着'),async()=>{
  const opening=revision;
  const detail=await rpc('operator_seminar_open',{p_id:row.id});
  if(opening!==revision)return;
  clear();button('‹ 受信箱',()=>inbox(cursor,previous));
  panel.append(node('h2',detail.title));for(const field of [detail.name,detail.company,detail.email].filter(Boolean))panel.append(node('p',field));
 });
 if(rows.length===50){
  const {received_at,id}=rows.at(-1);
  button('次の50件',()=>inbox({received_at,id},[...previous,cursor]));
  const next=panel.lastElementChild;
  // Keep navigation available if the optional look-ahead fails.
  try{
   const more=await rpc('operator_seminar_inbox',{p_before:received_at,p_id:id});
   if(current===revision&&!more.length)next.remove();
  }catch{}
 }
}
async function home(){
 const current=revision;
 const [count,rows]=await Promise.all([rpc('operator_seminar_unread'),rpc('operator_seminar_summary')]);
 if(current!==revision)return;
 clear();button('セミナー申込　新着'+count+'件',()=>inbox());button('研修・セミナーを登録',compose);
 for(const row of rows){
  panel.append(node('h2',row.title),node('p',new Date(row.starts_at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+'　'+({draft:'下書き',published:'公開中',closed:'掲載終了'}[row.status]??row.status)));
  if(['draft','published'].includes(row.status)){
   const publish=row.status==='draft';button(publish?'この講座を公開':'掲載を終了',async()=>{await command({action:publish?'publishSeminar':'closeSeminar',seminarId:row.id});await home();});
  }
 }
}
try {
 const cfg=validateConfig(await (await fetch('../config.json?v=c17d2349190a8a7e',{cache:'no-store'})).json(),new URL('../',base).href);
 client=portalClient(cfg.supabaseUrl,cfg.anonKey,{auth:key===null?{storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}:{persistSession:false,detectSessionInUrl:false}});
 if(key!==null)await participant();else{
  document.querySelector('#back').hidden=false;
  const {data}=await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if(data?.currentLevel!=='aal2')throw Error();
  const {data:identity}=await client.auth.getUser();
  const owner=identity.user?.id;
  if(!owner)throw Error();
  client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||session?.user?.id!==owner){revision++;clear();status.textContent='ログインしてください。';}});
  await home();
 }
}catch{clear();status.textContent=key===null?'運営管理窓口でログイン・追加認証してから開いてください。':'受付情報を取得できませんでした。もう一度開いてください。';}

// Do not restore an earlier applicant's details from browser history.
if(key===null){
 window.addEventListener('pagehide',()=>{revision++;clear();});
 window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
}
