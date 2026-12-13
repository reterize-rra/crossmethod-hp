import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';
const panel=document.querySelector('#panel'), status=document.querySelector('#status');
let client,owner,generation=0;
function el(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
function button(label,action){const node=el('button',label);node.type='button';node.onclick=action;return node;}
function reset(){panel.replaceChildren();status.textContent='';return ++generation;}
function signedOut(){owner=null;reset();status.textContent='運営管理窓口でログインし、追加認証してください。';}
async function checked(current,request){
 let result;
 try{result=await request();}catch(error){result={error};}
 const {status:code,error}=result;
 if([401,403].includes(code)||[401,403].includes(error?.context?.status)||
    ['42501','PGRST301','PGRST303'].includes(error?.code)){
  if(current===generation)signedOut();
  return {error:true};
 }
 return result;
}
window.addEventListener('pagehide',reset);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
async function weeklyOrderSummary(current, target) {
 const {data,error}=await checked(current,()=>client.rpc('operator_food_weekly_orders'));
 if(current!==generation)return;
 const week=data?.week;
 if(error||!week||!Number.isSafeInteger(week.orders)){
  target.append(el('p','週次集計は未取得です。'));return;
 }
 const meals=Number.isSafeInteger(week.meals)?week.meals+'食':'明細確認中';
 target.append(el('p',week.start+' 〜 '+week.end+'（日本時間）'),
  el('p','注文件数 '+week.orders+'件 ／ 注文食数 '+meals),
  el('p','HP '+week.web_orders+'件 ／ アプリ '+week.app_orders+'件'));
}
async function list(archive=false,cursor=null,notice=''){
 const current=reset();
 const summary=el('section','');summary.setAttribute('aria-label','週次の注文実績');
 summary.append(el('h2','週次の注文実績'));
 panel.append(summary);
 void weeklyOrderSummary(current,summary);
 panel.append(button('注文一覧',()=>list()),button('配送済',()=>list(true)),el('h2',archive?'配送済':'注文一覧'));
 const {data,error}=await checked(current,()=>client.rpc('operator_food_web_list',{p_archive:archive,p_before:cursor?.created_at??null,p_id:cursor?.id??null}));
 if(current!==generation)return;
 if(error||!Array.isArray(data)){status.textContent='注文を取得できませんでした。';panel.append(button('再読み込み',()=>list(archive,cursor)));return;}
 status.textContent=notice;
 if(!data.length)panel.append(el('p','0件'));
 for(const row of data)panel.append(button(row.order_number+'　'+row.purchaser_name,()=>detail(row,archive)));
 if(data.length===50)panel.append(button('次の50件',()=>list(archive,data.at(-1))));
}
function contactForm(row, archive) {
 const current = reset();
 const key = 'food-contact:' + owner + ':' + row.id;
 const retry = sessionStorage.getItem(key);
 const request = retry || crypto.randomUUID();
 const form = document.createElement('form');
 const label = el('label', '本文');
 const body = document.createElement('textarea');
 body.required = true;
 body.maxLength = 4000;
 label.append(body);
 const send = el('button', '注文者に送信');
 send.type = 'submit';
 form.append(label, send);
 panel.append(button('‹ 注文詳細', () => detail(row, archive)), el('h2', '業務連絡'), el('p', row.order_number + '　' + row.purchaser_name), form);
 form.onsubmit = async event => {
  event.preventDefault();
  if (send.disabled || !body.value.trim()) return;
  send.disabled = true;
  body.readOnly = true;
  sessionStorage.setItem(key, request);
  try {
   const {data, error} = await checked(current,()=>client.rpc('operator_food_contact', {p_order: row.id, p_request: request, p_body: body.value.trim()}));
   if (error || !data) throw Error();
   if(sessionStorage.getItem(key)===request)sessionStorage.removeItem(key);
   if (current === generation) {
    detail(row, archive);
    status.textContent = '業務連絡を送信しました。';
   }
  } catch {
   if (current === generation) {
    status.textContent = '送信結果を確認できませんでした。同じ本文で再送できます。';
    send.disabled = false;
   }
  }
 };
}
function detail(row,archive){
 const current=reset();
 panel.append(button('‹ 一覧へ',()=>list(archive)),el('h2',row.order_number),el('p',row.purchaser_name+'　'+Number(row.total_amount).toLocaleString('ja-JP')+'円'));
 panel.append(button('業務連絡',()=>contactForm(row,archive)));
 if(archive){panel.append(el('p',row.body||'発送済み'));return;}
 async function run(b,work){
  b.disabled=true;
  try{await work();}catch{if(current===generation){status.textContent='結果を確認できませんでした。一覧を開き直して注文の状態を確認してください。';b.disabled=false;}}
 }
 if(row.fulfillment_status==='cancelled'){panel.append(el('p','取消済み'));return;}
 if(row.payment_status!=='paid'){
  panel.append(el('p',row.payment_status==='pending'?'入金待ち':'入金を確認できません'));
  if(row.payment_method==='bank'&&row.payment_status==='pending'){
   const b=button('入金を確認',()=>run(b,async()=>{
    const {data,error}=await checked(current,()=>client.functions.invoke('operator-admin-command',{body:{action:'confirmFoodBankPayment',orderId:row.id,paidAt:new Date().toISOString(),paymentReference:'WEB入金確認 '+row.order_number}}));
    if(error||data?.data?.orderId!==row.id||data.data.paymentStatus!=='paid')throw Error();
    if(current===generation)detail({...row,payment_status:'paid'},false);
   }));panel.append(b);
  }return;
 }
 panel.append(el('p','入金確認済み'));
 const form=document.createElement('form'),day=document.createElement('input'),slot=document.createElement('select');
 day.type='date';day.required=true;
 day.min=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 for(const v of ['時間指定なし','午前中','14〜16時','16〜18時','18〜20時','19〜21時'])slot.add(new Option(v,v));
 const label=el('label','配送予定日'),time=el('label','時間帯');label.append(day);time.append(slot);
 const send=el('button','納期を連絡する');send.type='submit';form.append(label,time,el('p','配送業者：ヤマト運輸'),send);panel.append(form);
 form.onsubmit=async event=>{
  event.preventDefault();if(send.disabled)return;
  await run(send,async()=>{
   const {data,error}=await checked(current,()=>client.rpc('operator_food_delivery_advice',{p_id:row.id,p_day:day.value,p_slot:slot.value}));
   if(error||data?.orderId!==row.id)throw Error();
   if(current===generation){await list(true,null,'納期を連絡しました。');}
  });
 };
}
try{
 const config=validateConfig(await (await fetch('../config.json?v=c17d2349190a8a7e',{cache:'no-store'})).json(),new URL('../',location.href).href);
 client=portalClient(config.supabaseUrl,config.anonKey,{auth:{persistSession:true,storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
 const {data}=await client.auth.getSession();owner=data.session?.user.id;
 const level=await client.auth.mfa.getAuthenticatorAssuranceLevel();
 if(!owner||level.data?.currentLevel!=='aal2')signedOut();
 else{client.auth.onAuthStateChange((_e,s)=>{if(s?.user.id!==owner)signedOut();});await list();}
}catch{signedOut();}
