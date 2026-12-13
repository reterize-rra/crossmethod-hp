import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';
const panel=document.querySelector('#cases');
const notice=document.querySelector('#status');
let client,owner,accountLabel,revision=0;
const consent={agreed:'同意済み',unset:'同意待ち',refused:'辞退',withdrawn:'同意撤回',unknown:'同意状態を取得できません'};
function element(tag,text){const el=document.createElement(tag);el.textContent=text;return el;}
function button(text,action){const b=element('button',text);b.type='button';b.onclick=action;return b;}
function reset(){panel.replaceChildren();notice.textContent='';return ++revision;}
function signout(){owner=null;accountLabel=null;reset();notice.textContent='運営管理窓口からログインして追加認証を行ってください。';}
async function invoke(name,body,sent=false){
 const frame=revision;
 let result;
 try{result=await client.functions.invoke(name,{body});}catch(error){result={error};}
 if(frame!==revision)throw Error();
 const code=result.error?.context?.status??result.status;
 if(code===401||code===403||result.error?.code==='42501'){signout();notice.textContent=(sent?'送信済みです。':'')+'管理窓口で追加認証し、支援権限と同意状態をご確認ください。';throw Error();}
 if(code===409){changed();throw Error();}
 if(result.error||result.data?.success!==true)throw Error();
 return result.data;
}
async function list(cursor={},previous=[]){
 const frame=reset();notice.textContent='読込み中…';
 try{
  const data=await invoke('safety-console',{action:'list',limit:50,...cursor});
  if(frame!==revision)return;
  if(data.boundary!=='dedicated_safety_role_only'||data.companyDisclosure!==false||data.medicalDiagnosis!==false||!Array.isArray(data.data?.cases))throw Error();
  notice.textContent='';
  const rows=[...previous,...data.data.cases];
  panel.append(element('h2','危険・注意水準の対象者'));
  if(!rows.length)panel.append(element('p','該当するケースはありません。'));
  for(const row of rows){
   const level={red:'危険水準',orange:'注意水準'}[row.riskStatus]??'水準未確認';
   const testLabel=typeof row.thresholdVersion==='string' && row.thresholdVersion.startsWith('運営動作確認 ')?'【動作確認】':'';
   const b=button([testLabel,level,row.displayName||'氏名未登録',row.enterpriseName].filter(Boolean).join('　'),()=>detail(row));
   b.className='case-row';b.dataset.risk=row.riskStatus;panel.append(b);
  }
  const next=data.data.nextCursor;
  if(next?.beforeId&&next.beforeId!==cursor.beforeId)panel.append(button('次の50件',()=>list(next,rows)));
 }catch{if(frame===revision){reset();notice.textContent=(accountLabel?'ログイン中：'+accountLabel+'。':'')+'専用支援には支援権限と10分以内の追加認証が必要です。';panel.append(button('再読み込み',()=>list()));}}
}
function changed(){
 reset();
 panel.append(button('‹ 一覧へ',()=>list()));
 notice.textContent='同意状態や連絡履歴を一覧から確認してください。';
}
window.addEventListener('pagehide',reset);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
async function detail(row,sent=false){
 const frame=reset(),id=row.supportCaseId;
 panel.append(button('‹ 一覧へ',()=>list()),element('h2',row.displayName||'ケース詳細'));
 async function contact(action,fields={}){
  const data=await invoke('safety-case-contact',{action,input:{caseId:id,...fields}},sent&&action!=='send');
  if(data.result?.caseId!==id||!Object.hasOwn(consent,data.result.state))throw Error();
  return data.result;
 }
 try{
  const status=await contact('read');if(frame!==revision)return;
  panel.append(element('p',status.closed?'終了':consent[status.state]));
  const history=element('div','');panel.append(history);
  async function messages(cursor={}){
   const data=await contact('messages',cursor);if(frame!==revision)return;
   if(data.state!==status.state||data.closed===true&&!status.closed||
      (data.revision!=null&&status.revision!=null&&data.revision!==status.revision)){
    changed();return;
   }
   if(!Array.isArray(data.items))throw Error();
   for(const item of data.items)history.append(element('p',item.body));
   if(data.hasMore){const more=button('以前の連絡を見る',async()=>{more.disabled=true;try{await messages({before:data.before,beforeAt:data.beforeAt,beforeId:data.beforeId});more.remove();}catch{if(frame===revision){more.disabled=false;notice.textContent="履歴を読み込めませんでした。もう一度お試しください。";}}});history.append(more);}
  }
  await messages();if(frame!==revision)return;
  if(sent)notice.textContent='送信しました。';
  if(status.closed||status.state!=='agreed')return;
  const input=element('textarea','');input.maxLength=4000;
  const label=element('label','本人へのメッセージ');label.append(input);panel.append(label);
  let operation;
  const send=button('本人に送る',async()=>{
   const body=input.value.trim();if(!body||send.disabled)return;
   operation??=crypto.randomUUID();send.disabled=true;input.readOnly=true;
   try{
    await contact('send',{requestId:operation,revision:status.revision,body});
    if(frame===revision)await detail(row,true);
   }catch{if(frame===revision){send.disabled=false;send.textContent='同じ内容で再送';notice.textContent='送信結果を確認できません。連絡履歴と同意状態をご確認ください。';}}
  });panel.append(send);
 }catch{if(frame===revision){reset();panel.append(button('‹ 一覧へ',()=>list()));notice.textContent=sent?'送信済みです。履歴を読み込めませんでした。一覧から確認してください。':'ケースを取得できません。追加認証と支援権限をご確認ください。';}}
}
try{
 const parent=new URL('../',location.href);
 const config=validateConfig(await (await fetch('../config.json?v=c17d2349190a8a7e',{cache:'no-store'})).json(),parent.href);
 client=portalClient(config.supabaseUrl,config.anonKey,{auth:{persistSession:true,storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
 const {data}=await client.auth.getSession();owner=data.session?.user.id;accountLabel=data.session?.user.email;
 const level=await client.auth.mfa.getAuthenticatorAssuranceLevel();
 if(!owner||level.data?.currentLevel!=='aal2')signout();
 else{client.auth.onAuthStateChange((_event,s)=>{if(s?.user.id!==owner)signout();});await list();}
}catch{signout();}
