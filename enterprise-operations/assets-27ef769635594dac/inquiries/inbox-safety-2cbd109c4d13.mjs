import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';
const panel=document.querySelector('#panel'),status=document.querySelector('#status');
const explain=text=>{status.textContent=text;};
function element(tag,text){const el=document.createElement(tag);el.textContent=text;return el;}
function button(text,open){const el=element('button',text);el.type='button';el.onclick=open;return el;}
let client,owner,epoch=0,kind='contact',readTab=false;
function clear(){epoch++;panel.replaceChildren();explain('');}
function signedOut(){clear();owner=null;explain('運営管理窓口でログインと追加認証を行ってください。');}
function denied(status,error){
 return [401,403].includes(status)||[401,403].includes(error?.context?.status)||
   ['42501','PGRST301','PGRST303'].includes(error?.code);
}
async function query(params,sent=false){
 const current=epoch;
 const {data,error,status}=await client.functions.invoke('operator-admin-query',{body:params});
 if(current===epoch&&denied(status,error)){signedOut();if(sent)explain('返信は送信済みです。管理サイトでログインと追加認証を行ってください。');throw Error();}
 if(error||data?.success!==true)throw Error();return data.data;
}
const reasons={abuse:'嫌がらせ・暴言',privacy:'個人情報',unsafe:'不適切な投稿',other:'その他'};
async function reports(done=false,after='0',resolve=null){
 clear();const current=epoch,requested=Date.now();
 const hide=()=>{
  if(current!==epoch)return;
  clear();
  panel.append(button('‹ お問い合わせへ',()=>list()),button('通報を再読み込み',()=>reports(done)));
 };
 document.addEventListener?.('visibilitychange',()=>{if(document.hidden)hide()},{once:true});
 globalThis.addEventListener?.('pagehide',hide,{once:true});
 panel.append(button('‹ お問い合わせへ',()=>list()),element('h2','シェアルームの通報'));
 for(const [flag,title] of [[false,'未対応'],[true,'対応済み']]){
  const tab=button(title,()=>reports(flag));tab.disabled=flag===done;panel.append(tab);
 }
 try{
  const {data,error,status}=await client.rpc('operator_room_reports',{p_done:done,p_after:after,p_resolve:resolve});
  if(current!==epoch)return;
  if(denied(status,error)){signedOut();return;}
  if(error||!Array.isArray(data?.items))throw Error();
  const items=data.items.slice(0,50);
  const ttl=Math.min(300000,...items.map(r=>Date.parse(r.expires)-Date.parse(data.checked)))-Math.max(0,Date.now()-requested);
  if(!(ttl>0)||document.hidden){hide();return;}
  if(items.length)setTimeout(hide,ttl);
  if(!items.length)panel.append(element('p','このページに通報はありません。'));
  if(resolve)explain('対応済みに変更しました。');
  for(const r of items){
   const card=document.createElement('details');
   card.append(element('summary',(reasons[r.reason]||'その他')+'　SRP-'+r.ref+'　'+new Date(r.created).toLocaleString('ja-JP')));
   card.append(element('p','報告された内容　'+(r.details||'補足なし')),element('p','対象のアカウント　'+(r.subject||'退会済み')),element('p','通報者　'+(r.reporter||'退会済み')),element('p','部屋　'+r.room));
   card.append(element('p','閲覧期限　'+new Date(r.expires).toLocaleString('ja-JP')));
   if(done)card.append(element('p','対応日　'+new Date(r.reviewed).toLocaleString('ja-JP')));
   else card.append(button('対応済みにする',()=>{
    if(current!==epoch)return;
    const confirm=button('対応を完了する',()=>{if(current===epoch)void reports(false,'0',r.ref)});
    card.append(element('p','この通報への対応を完了しますか？'),confirm,button('キャンセル',()=>reports(false,after)));
   }));
   panel.append(card);
  }
  if(data.items.length>50)panel.append(button('次の50件',()=>reports(done,items.at(-1).ref)));
  if(after!=='0')panel.append(button('最初のページへ',()=>reports(done)));
 }catch{if(current===epoch){explain('通報の状態を確認できませんでした。');panel.append(button('再読み込み',()=>reports(done)));}}
}
// Probe past the largest bigint ID. No report content is fetched on the inquiry page.
// Legacy app bridges reject this RPC. Leave existing inquiry tabs available immediately.
async function showReportLink(current,tabs){
 try{
  const {data,error}=await client.rpc('operator_room_reports',{p_after:'9223372036854775807',p_done:false,p_resolve:null});
  if(current!==epoch||error||!Array.isArray(data?.items)||data.items.length||!data.checked||!tabs.isConnected)return;
  panel.insertBefore(button('シェアルームの通報',()=>reports()),tabs);
 }catch{}
}

async function list(cursor){
 clear();const current=epoch;
 try{
  const {data:result,error,status}=await client.rpc('operator_intake_unread',{p_kind:kind,p_read_tab:readTab,...cursor});
  if(current!==epoch)return;
  if(denied(status,error)){signedOut();return;}
  if(error||!Array.isArray(result?.items))throw Error();
  for(const [key,name] of [['contact','問い合わせ'],['issue','不具合'],['enterprise','企業利用のご相談']]){
   const b=button(name+'（未読 '+(result.unreadByKind[key]??0)+'件）',()=>{kind=key;void list();});
   b.setAttribute('aria-pressed',String(kind===key));panel.append(b);
  }
  const tabs=element('nav','');tabs.setAttribute('aria-label','既読状態');
  for(const [value,label] of [[false,'未読'],[true,'既読済み']]){
   const b=button(label,()=>{readTab=value;void list();});b.disabled=value===readTab;b.setAttribute('aria-pressed',String(value===readTab));tabs.append(b);
  }
  panel.append(tabs);void showReportLink(current,tabs);
  for(const done of [false,true]){
   panel.append(element('h2',done?'対応済み':'未対応'));
   const rows=result.items.filter(row=>(row.status==='resolved')===done);
   if(!rows.length)panel.append(element('p','0件'));
   for(const row of rows)panel.append(button(row.title+' ／ '+row.referenceCode,()=>detail(row.requestId)));
  }
  if(result.nextCursor)panel.append(button('次の50件',()=>list(result.nextCursor)));
  if(cursor)panel.append(button('最新の一覧へ',()=>list()));
 }catch{if(current===epoch){explain('一覧を取得できませんでした。');panel.append(button('再読み込み',()=>list()));}}
}
async function detail(id,sentId){
 clear();const current=epoch;let saving;panel.append(button('‹ 一覧へ戻る',async()=>{await saving;if(current===epoch)void list();}));
 try{
  const row=await query({action:'intake',requestId:id},Boolean(sentId));
  if(current!==epoch)return;
  if(row.requestId!==id||row.kind!==kind)throw Error();
  panel.append(element('h2',row.title),element('p',row.referenceCode),element('p',row.summary));
  {
   const mark=async()=>{
    const {error,status}=await client.rpc('operator_intake_unread',{p_read:id});
    if(current!==epoch)return;
    if(denied(status,error)){signedOut();return;}
    if(error)throw Error();
    try{localStorage.setItem('juniku-inquiry-read-revision',crypto.randomUUID());}catch{}
   };
   const warning=element('p','既読を保存できませんでした。');
   const retry=button('既読を再試行',async()=>{
    retry.disabled=true;
    try{saving=mark().catch(()=>false);if(await saving===false)throw Error();warning.remove();retry.remove();}catch{retry.disabled=false;}
   });
   saving=mark().catch(()=>{if(current===epoch)panel.append(warning,retry);});
  }
  for(const reply of row.replies)panel.append(element('h3','返信本文'),element('p',reply.body));
  if(sentId)explain(row.replies.some(r=>r.replyId===sentId)?'返信を送信しました。':'返信は送信済みです。一覧から再度ご確認ください。');
  if(row.status==='resolved'){
   const receipt=row.replies.findLast(reply=>reply.operatorUserId===owner);
   if(receipt){
    const check=button('送信結果を確認',async()=>{
     check.disabled=true;
     try{
      const latest=await query({action:'intake',requestId:id},true);
      if(current!==epoch)return;
      if(latest.requestId!==id||latest.kind!==kind||!latest.replies.some(r=>r.replyId===receipt.replyId&&r.operatorUserId===owner&&r.body===receipt.body))throw Error();
      explain('送信済みの返信を確認しました。');
     }catch{if(current===epoch){explain('送信結果を確認できませんでした。');check.disabled=false;}}
    });
    panel.append(check);
   }
   return;
  }
  if(sentId||!row.requesterUserId)return;
  const form=document.createElement('form'), label=element('label','返信本文'),input=document.createElement('textarea'),send=element('button','返信する');
  input.required=true;input.maxLength=8000;label.append(input);form.append(label,send);panel.append(form);
  const operation=crypto.randomUUID();let pending;
  form.onsubmit=async event=>{
   event.preventDefault();if(send.disabled||current!==epoch)return;
   const body=pending??input.value.trim();if(!body){explain('返信本文を入力してください。');return;}
   pending=body;input.readOnly=true;send.disabled=true;explain('送信中…');
   try{
    const auth=await client.auth.getSession();
    if(current!==epoch)return;
    if(auth.data.session?.user.id!==owner){signedOut();return;}
    const {data,error,status}=await client.rpc('operator_finish_contact_reply',{p_request:id,p_operation:operation,p_body:body});
    if(current!==epoch)return;
    if(denied(status,error)){signedOut();return;}
    if(error||data?.requestId!==id||!data.replyId)throw Error();
    await detail(id,data.replyId);
   }catch{if(current===epoch){explain('送信結果を確認できません。同じ返信を再送するか、一覧で確認してください。');send.textContent='同じ返信を再送';}}
   finally{send.disabled=false;}
  };
 }catch{if(current===epoch)explain(sentId?'返信は送信済みですが、詳細を読み込めませんでした。一覧から再度ご確認ください。':'お問い合わせを取得できませんでした。');}
}
try{
 const url=new URL('../',location.href);
 if(location.origin!=='https://www.tsunagari-jp.com'||url.pathname!=='/enterprise-operations/')throw Error();
 const config=validateConfig(await (await fetch('../config.json',{cache:'no-store'})).json(),url.href);
 client=portalClient(config.supabaseUrl,config.anonKey,{auth:{persistSession:true,storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
 const {data}=await client.auth.getSession();owner=data.session?.user.id;
 const {data:level}=await client.auth.mfa.getAuthenticatorAssuranceLevel();
 if(!owner||level?.currentLevel!=='aal2')signedOut();
 else{client.auth.onAuthStateChange((_e,s)=>{if(s?.user.id!==owner)signedOut();});await list();}
}catch{clear();explain('管理サイトを開けませんでした。');}
