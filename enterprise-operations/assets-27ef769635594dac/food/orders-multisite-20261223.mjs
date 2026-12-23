import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';
const panel=document.querySelector('#panel'), status=document.querySelector('#status');
let client,owner,generation=0;
function el(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
function button(label,action){const node=el('button',label);node.type='button';node.onclick=action;return node;}
function reset(){panel.replaceChildren();status.textContent='';return ++generation;}
function signedOut(){owner=null;reset();status.textContent=location.hash.startsWith('#hp-sites-')?'同じタブの「運営ホーム」でログインと追加認証を行い、戻ってこの画面を再読み込みしてください。':'運営管理窓口でログインし、追加認証してください。';}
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
// Mount only in the authenticated operator client. No service-role key in CC.
// read and command are the existing operator session's request functions.
function mountSites(root,parent,read,command){
 const id=parent.orderId,orderNumber=parent.number;
 let pending=false;
 const add=(target,tag,label='')=>{const n=document.createElement(tag);n.textContent=label;target.append(n);return n};
 async function refresh(){
   root.replaceChildren();
   const status=add(root,'p','拠点情報を確認しています…');
   try{
    const g=await read({action:'foodSites',orderId:id});
    if(!g||g.id!==id||!Number.isInteger(g.revision)||g.number!==orderNumber||g.count!==g.sites.length||g.delivery.length!==g.count||g.count<2)throw Error();
    const bank=g.method==='bank';
    if(!bank&&g.method!=='card')throw Error();
    status.textContent=orderNumber+'　'+(g.active?'発送 '+g.sites.filter(s=>['shipped','delivered'].includes(s.phase)).length+' / '+g.count:'処理停止中');
    for(const site of g.sites){
     const dest=g.delivery.find(d=>d.id===site.id);
     if(!dest)throw Error();
     const card=add(root,'fieldset');
     add(card,'legend',site.id+'　'+site.label);
     add(card,'p',[dest.postal,dest.address,dest.name].join('　'));
     add(card,'p',site.items.map(x=>x.name+' × '+x.qty).join(' ／ '));
     if(dest.reference)add(card,'p','メーカー注文番号　'+dest.reference);
     if(site.day)add(card,'p',[site.day,site.slot,site.carrier,site.track].filter(Boolean).join('　'));
     add(card,'p',({waiting:'未手配',ordered:'手配済み',confirmed:'納品予定確定',shipped:'発送済み',delivered:'配達完了'})[site.phase]||'不明');
     if(!g.active)continue;
     const ack=bank&&!g.bankAcknowledged;
     if(ack&&site.id!==1)continue;
     const action=ack?'bank_ack':({waiting:'ordered',ordered:'confirmed',confirmed:'shipped',shipped:'delivered'})[site.phase];
     if(!action){add(card,'p',site.phase==='delivered'?'配達完了':'状態不明');continue}
     const form=add(card,'form'),detail={site:site.label,number:orderNumber};
     function input(k,label,type='text',required=true){
       const n=add(add(form,'label',label+'　'),'input');n.type=type;n.name=k;n.required=required;n.autocomplete='off';n.maxLength=100;
     }
     if(ack){
       input('bossConfirmation','BOSS入金確認の記録番号');
       input('pitReport','ピット報告の記録番号');
     }else if(action==='ordered'){
       input('reference','メーカー注文番号');
       input('repeat','注文番号を再入力');
     }else{
       if(!dest.reference)throw Error();
       detail.reference=dest.reference;
       if(action==='confirmed'){
         input('day','確定納品日','date');const slot=add(add(form,'label','確定時間帯'),'select');slot.name='slot';slot.required=true;
         for(const v of ['','8:00-12:00','14:00-16:00','16:00-18:00','18:00-20:00','19:00-21:00','指定なし'])slot.add(new Option(v||'選択してください',v));input('carrier','配送業者');
       }
       if(action==='shipped'){detail.carrier=site.carrier;input('tracking','実際の追跡番号（発行時のみ）','text',false)}
     }
     if(action!=='ordered'&&!ack)input('proof','メーカー注文番号を履歴から再入力');
     input('checked','メーカー履歴・証跡と照合済み','checkbox');
     const button=add(form,'button',({bank_ack:'入金確認と報告を記録',ordered:'手配済みを記録',confirmed:'納品予定を記録',shipped:'発送済みを記録',delivered:'配達完了を記録'})[action]);
     button.type='submit';
     const info=add(card,'p');
     form.onsubmit=async e=>{
      e.preventDefault();
      if(pending||!root.contains(form)||!form.reportValidity())return;
      const data=Object.fromEntries(new FormData(form));
      if(data.checked!=='on'||(action==='ordered'&&data.repeat!==data.reference)){info.textContent='照合内容が一致しません。';return}
      const evidence=ack?data.bossConfirmation:(data.proof||data.repeat);
      if(!ack&&evidence!==(data.reference||detail.reference)){info.textContent='メーカー注文番号が異なります。';return}
      delete data.proof;delete data.checked;delete data.repeat;if(!data.tracking)delete data.tracking;
      if(!window.confirm([orderNumber,site.label,button.textContent,...Object.values(data),'メーカーへの発注・通知送信は行いません。'].join('\n')))return;
      pending=true;button.disabled=true;
      try{
       const result=await command({action,id,site:site.id,revision:g.revision,checked:true,evidence,detail:{...detail,...data}});
       if(typeof result?.replay!=='boolean')throw Error();
       await refresh();pending=false;
      }catch{
       root.replaceChildren();add(root,'p','結果未確認。再登録せず履歴を確認してください。');
       add(root,'button','再読込のみ').onclick=async()=>{await refresh();pending=false};
      }
     };
    }
   }catch{root.replaceChildren();add(root,'p','注文と拠点を照合できません。処理を停止しました。')}
 }
 return refresh();
}

async function openSites(ref){
 const current=reset();
 const sameUser=owner;
 panel.append(button('‹ アプリ注文一覧',()=>list()),el('h2','HP注文　／　拠点別の発送記録'));
 const root=el('section','');panel.append(root);
 const request=async change=>{
   if(!sameUser||sameUser!==owner||current!==generation)throw Error();
   const {error,data}=await checked(current,()=>client.rpc('operator_hp_sites_v1',{p_ref:ref,p_change:change}));
   if(error||!data||sameUser!==owner||current!==generation)throw Error();
   return data;
 };
 try{
  const g=await request(null);
  if(!g.id||!g.number)throw Error();
  const requested=v=>({'8:00-12:00':'午前中','14:00-16:00':'14時-16時','16:00-18:00':'16時-18時','18:00-20:00':'18時-20時','19:00-21:00':'19時-21時','指定なし':'指定なし'}[v]||'未確認');
  const info=t=>panel.insertBefore(el('p',t),root);
  info('公式HP　'+g.number+'　注文者 '+g.buyer);
  info('支払 '+({paid:'入金済み',pending:'未確認',failed:'失敗'}[g.status]||g.status)+' ／ 対応 '+g.fulfillment);
  if(g.status==='paid'&&g.fulfillment!=='cancelled'){
   const box=el('section',''),note=el('p','新規HP注文のみ。宛先と内容は運営管理画面内で確認してください。');
   let timer,version=0;
   const clear=()=>{version++;clearTimeout(timer);box.replaceChildren();note.textContent='原文は閉じています。'};
   const hide=()=>{if(document.hidden)clear()};
   const open=button('注文者宛の自動返信を確認・発送案内を準備',async()=>{
    if(open.disabled||current!==generation||sameUser!==owner)return;
    clear();const v=version;
    open.disabled=true;note.textContent='注文と送信記録を照合中…';
    try{
     const {data:m,error}=await checked(current,()=>client.rpc('operator_hp_original',{p_ref:ref}));
     if(v!==version||current!==generation||sameUser!==owner||!box.isConnected||document.hidden)return;
     if(error||!m||m.number!==g.number||m.state!=='MAILAPP_RETURNED'||
        ![m.subject,m.recipient,m.body].every(t=>typeof t==='string'&&t.trim().length))throw Error();
     const body=el('pre',m.body);body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:44vh;overflow:auto';
     box.append(el('p','宛先　'+m.recipient),el('p','件名　'+m.subject),body,button('原文を閉じる',clear));
     note.textContent='送信処理の記録です。配達状況は未確認です。2分後に自動で閉じます。';
     const valid=()=>current===generation&&owner===sameUser&&v===version&&box.isConnected&&!document.hidden;
     adviceUI(box,g,m,async(site,action,data)=>{
      if(!valid())throw Error();
      const r=await checked(current,()=>client.rpc('operator_hp_advice',{p_ref:ref,p_site:site,p_action:action,p_data:data}));
      if(!valid()||r.error||!r.data)throw Error();
      return r.data;
     },valid);
     timer=setTimeout(clear,120000);
    }catch{if(v===version)note.textContent='原本を確認できません。再送は行いません。'}
    finally{open.disabled=false}
   });
   panel.insertBefore(open,root);panel.insertBefore(note,root);panel.insertBefore(box,root);
   document.addEventListener('visibilitychange',hide);
   const observer=new MutationObserver(()=>{if(!box.isConnected){clear();document.removeEventListener('visibilitychange',hide);observer.disconnect()}});
   observer.observe(panel,{childList:true});
  }
  if(g.single){
   info('配送先　〒'+g.postal+' '+g.address);
   info('希望時間帯（未確定）　'+requested(g.requested));
   for(const item of g.items)info(item.name+' × '+item.qty);
   info('メーカー履歴と照合してください。ここから発注は行いません。');return;
  }
  for(const site of g.sites)info(site.label+' ／ 希望時間帯（未確定）　'+requested(g.requests?.[site.id]));
  const parent={orderId:g.id,number:g.number};
  panel.insertBefore(el('p','メーカー履歴と各拠点の配送先・商品・数量を照合してから記録してください。発注やメール送信は行いません。'),root);
  if(g.method==='bank'&&g.status==='pending'&&g.fulfillment==='payment_pending'){
    const verify=button('BOSSが一括入金を確認',async()=>{
     if(verify.disabled||current!==generation||owner!==sameUser)return;
     if(!confirm(g.number+'　合計 '+g.total.toLocaleString('ja-JP')+'円 の入金を確認済みですか？ 入金済みに変更し、既存の入金通知処理が動きます。'))return;
     verify.disabled=true;
     const {data,error}=await checked(current,()=>client.functions.invoke('operator-admin-command',{body:{action:'confirmFoodBankPayment',orderId:g.id,paidAt:new Date().toISOString(),paymentReference:'WEB入金確認 '+g.number}}));
     if(current!==generation)return;
     if(error||data?.data?.orderId!==g.id||data.data.paymentStatus!=='paid'){status.textContent='結果未確認。再登録せず入金状態を確認してください。';return}
     await openSites(ref);
    });
    panel.insertBefore(verify,root);
  }
  await mountSites(root,parent,()=>request(null),body=>request(body));
 }catch{if(current===generation)root.textContent='注文または管理者認証を照合できません。登録を停止しました。'}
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
 else{client.auth.onAuthStateChange((_e,s)=>{if(s?.user.id!==owner)signedOut();});
 const match=/^#hp-sites-([0-9a-f]{24})$/.exec(location.hash);
 if(match)await openSites(match[1]);else await list();}
}catch{signedOut();}

function adviceUI(host,g,m,rpc,valid){
 const from='外部相談窓口 <soudan-madoguchi@tsunagari-jp.com>',subject='健康食 発送のご連絡';
 const slots={'8:00-12:00':'午前中','14:00-16:00':'14時-16時','16:00-18:00':'16時-18時','18:00-20:00':'18時-20時','19:00-21:00':'19時-21時','指定なし':'指定なし'};
 if(!g.buyer||!m.body||!m.subject||m.number!==g.number||!/^([^\s<>,;@]+)@[^\s<>,;@]+$/.test(m.recipient))return;
 for(const site of g.single?[{id:1,label:'単拠点'}]:g.sites){
  const dest=g.single?g:g.delivery.find(x=>x.id===site.id);
  if(!dest||!dest.address||!dest.postal)continue;
  const root=el('details',''),title=el('summary','発送案内 ｜ '+site.id+'　'+site.label);
  root.append(title);host.append(root);
  const form=el('form',''),msg=el('p',''),out=el('section','');
  root.append(msg,form,out);
  const field=(key,label,type='text')=>{
   const row=el('label',label+'　'),n=el('input','');n.name=key;n.type=type;n.required=true;n.autocomplete='off';row.style.display='block';row.append(n);form.append(row);return n;
  };
  const maker=field('maker','メーカー履歴の注文番号');
  let busy=false;
  async function run(fn){
   if(busy||!valid())return;
   busy=true;
   try{await fn()}catch{if(valid()){out.replaceChildren();form.hidden=true;msg.textContent='確認を停止しました。再操作せず記録を再確認してください。'}}
   finally{busy=false}
  }
  function outcome(){
   out.replaceChildren();form.hidden=false;
   for(const n of [...form.children].slice(1))n.remove();
   msg.textContent='引継ぎ済み・再作成不可。正式アドレスの送信済みで宛先、注文番号、対象拠点、本文を確認してください。';
   form.onsubmit=e=>e.preventDefault();
   for(const [k,label] of [['sent_checked','送信済みを目視確認'],['failed','失敗を確認'],['unknown','結果不明']]){
    form.append(button(label,()=>run(async()=>{
     if(!maker.value||!confirm(label+' として記録します。再作成はできません。'))return;
     const v=await rpc(site.id,k,{maker:maker.value.trim(),number:g.number,reviewed:true});
     if(v.state!==k)throw Error();
     form.hidden=true;msg.textContent=label+' ／ 再送不可。配達は未確認です。';
    })));
   }
  }
  form.hidden=true;
  root.ontoggle=()=>{if(root.open&&!root.dataset.loaded)run(async()=>{
   const {state}=await rpc(site.id,'status',{});
   root.dataset.loaded='yes';
   if(state==='held')return outcome();
   if(state!=='unchecked'){msg.textContent=({sent_checked:'送信済みを目視確認',failed:'失敗',unknown:'結果不明'}[state]||'未確認')+' ／ 再送不可';return}
   if(!g.single&&(!g.active||!['confirmed','shipped'].includes(site.phase)||site.carrier!=='ヤマト運輸'||!dest.reference)){msg.textContent='メーカーの納品予定確定と配送業者の照合が必要です。';return}
   form.hidden=false;
   field('number','HP注文番号');field('postal','配送先郵便番号');field('address','メーカー履歴の住所');field('recipient','原文の宛先','email');
   field('day','確定納品日','date');
   const slot=el('select','');slot.name='slot';slot.required=true;slot.add(new Option('確定時間帯',''));
   for(const [v,t] of Object.entries(slots))slot.add(new Option(t,v));form.append(slot);
   field('checked','ヤマト運輸・メーカー受付・対象拠点・全明細一致','checkbox');
   if(g.method==='bank')field('bank','BOSSの入金確認・ピット報告済み','checkbox');
   field('unsent','正式メールの送信済み・送信トレイ・下書きに同じ案内なし','checkbox');
   const go=el('button','原文と照合してプレビュー');go.type='submit';form.append(go);
   form.oninput=()=>out.replaceChildren();
   form.onsubmit=e=>{e.preventDefault();run(async()=>{
    const data=Object.fromEntries(new FormData(form));
    Object.assign(data,{checked:data.checked==='on',unsent:data.unsent==='on',bank:data.bank==='on',carrier:'ヤマト運輸'});
    const check=async action=>{
     const r=await rpc(site.id,action,data);
     if(r.state!==action||!['body','subject','number','recipient','capture'].every(k=>r.original[k]===m[k]))throw Error();
    };
    await check('preview');
    const [y,mo,dd]=data.day.split('-');
    const text=[g.buyer+' 様','いつもお世話になります。\n外部相談窓口 運営局です。','この度は、健康食をご注文いただき、誠にありがとうございます。','ご注文いただいた商品の手配が完了いたしましたので、お届け予定をご案内いたします。','注文番号：'+g.number+(g.single?'':'\n対象拠点：'+site.id+'　'+site.label)+'\nお届け予定日：'+y+'年'+Number(mo)+'月'+Number(dd)+'日\nお届け時間帯：'+slots[data.slot]+'\n配送業者：ヤマト運輸','商品がお手元に届くまで、今しばらくお待ちくださいませ。\n日々のお食事を楽しんでいただけましたら幸いです。','外部相談窓口運営局\nhttps://www.tsunagari-jp.com/','---------- 元のメール ----------\n宛先：'+m.recipient+'\n件名：'+m.subject+'\n\n'+m.body.split(/\r?\n/).map(x=>'> '+x).join('\n')].join('\n\n');
    const preview=el('pre',from+'\n'+m.recipient+'\n'+subject+'\n\n'+text);preview.style.whiteSpace='pre-wrap';preview.style.overflowWrap='anywhere';
    const hold=button('BOSS用に引継ぎを記録',()=>run(async()=>{
     if(!hold.isConnected||!confirm('この拠点の案内を1回分確保し、以後の再作成を止めます。送信はMacメールでBOSSが行います。'))return;
     form.hidden=true;await check('hold');outcome();
     out.append(el('p','正式差出人を選び、以下をMacメールに転記します。送信操作はBOSS限定です。'),preview);
    }));
    out.replaceChildren(preview,hold);
   })};
  })};
 }
}
