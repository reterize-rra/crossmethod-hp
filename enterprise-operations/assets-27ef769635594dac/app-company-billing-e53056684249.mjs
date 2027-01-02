import {portalClient} from './portal-client-bb588631a3.mjs';
import {documentButtons,closeDocument} from './documents.mjs?v=c17d2349190a8a7e';
import {editor,rate,merge,registration,newRate} from './rates.mjs?v=c17d2349190a8a7e';
import {refreshDashboard} from './dashboard.mjs?v=c17d2349190a8a7e';
import {monthlyUsage,usageAssignment} from './owner-usage.mjs?v=c17d2349190a8a7e';
import {companyReports} from './company-reports.mjs?v=c17d2349190a8a7e';
import {feeSettings} from './fee-settings.mjs?v=c17d2349190a8a7e';
import {inspect,resolve} from './journal.mjs?v=c17d2349190a8a7e';
import {addBillingLine,readBillingLines} from './billing-lines.mjs?v=c17d2349190a8a7e';
import {Operations} from './operations-billrows.mjs';
import {contracts} from './contracts.mjs?v=c17d2349190a8a7e';
import {adapter,validateConfig} from './sdk-adapter.mjs?v=c17d2349190a8a7e';
const el=id=>document.getElementById(id),node=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n;};
const names={terminateEnterprise:'契約を終了',restoreEnterprise:'契約を再開',reverseBankPayment:'入金記録を訂正',createEnterprise:'企業登録・初期管理者を招待',createEnterpriseInvitation:'登録済み企業の担当者を招待',editEnterprise:'企業情報・支払方法を変更',changeEnterpriseUsage:'試用・有料の切替',saveBillingDraft:'請求明細・金額を入力',issueBilling:'請求書を発行',markBillingPaid:'銀行振込の入金を記録'};
const nativePortal=!!window.ReactNativeWebView && navigator.userAgent.includes('JUNIKUOperator/1');
let project,client,ops,generation=0,requestId=crypto.randomUUID(),sessionIdentity=null,sessionToken=null,viewReady=false;
const feePanel=feeSettings(el,()=>ops,()=>viewReady&&activeView==='fees');
const choices = document.querySelectorAll('[data-action]');
const viewActions = {
 companies:['createEnterprise','editEnterprise','terminateEnterprise','restoreEnterprise'],
 invites:['createEnterpriseInvitation'],
 billing:['saveBillingDraft','issueBilling','markBillingPaid','reverseBankPayment'],
 fees:[],
 settings:[]
};
let activeView='companies';
const pages={company:0,bill:0};
const normalize=value=>String(value??'').normalize('NFKC').trim().toLocaleLowerCase();
function showView(view) {closeDocument();
 activeView=view;
 feePanel.reset();
 el('fee-panel').hidden=view!=='fees';
 if(view==='fees'&&viewReady)void feePanel.read();
 for(const button of document.querySelectorAll('#work-nav button')){
   if(button.dataset.view===view){
     button.setAttribute('aria-current','page');
     el('view-title').textContent=button.textContent;
   }else button.removeAttribute('aria-current');
 }
 for(const button of choices){
   button.hidden=!viewActions[view].includes(button.dataset.action) || (view==='billing' && button.dataset.action!=='saveBillingDraft');
   button.setAttribute('aria-expanded','false');
 }
 el('company-panel').hidden=view!=='companies';
 el('billing-panel').hidden=view!=='billing';el('billing-extras').hidden=view!=='billing';
 el('security-panel').hidden=view!=='settings';
 el('task').hidden=true;
 el('confirm').checked=false;
 el('result').hidden=el('result').dataset.view!==view;
}
for(const button of document.querySelectorAll('#work-nav button')){
 button.onclick=()=>{
   if(ops?.busy){el('notice').textContent='送信中です。完了すると画面が切り替えられます。';return;}
   if(button.dataset.view===activeView)return;
   showView(button.dataset.view);
   if(activeView==='invites')document.querySelector('[data-action="createEnterpriseInvitation"]').click();
 };
}
function pageRows(rows,key,render){
 const size=key==='bill'?100:20;
 const last=Math.max(0,Math.ceil(rows.length/size)-1);
 const page=pages[key]=Math.min(pages[key],last);
 const start=page*size;
 const pager=el(key+'-pages');
 pager.replaceChildren();
 const count=node('span',rows.length?(start+1)+'–'+Math.min(start+size,rows.length)+' 件 ／ 全 '+rows.length.toLocaleString('ja-JP')+' 件':'0 件');
 count.setAttribute('role','status');
 pager.append(count);
 for(const [label,delta] of [['前へ',-1],['次へ',1]]){
   const button=node('button',label);button.type='button';
   button.disabled=page+delta<0||page+delta>last;
   button.onclick=()=>{pages[key]+=delta;render();el(key==='company'?'company-search':'bill-search').scrollIntoView({block:'nearest'});};
   pager.append(button);
 }
 return rows.slice(start,start+size);
}
showView('companies');
for (const button of choices) {
 button.onclick = () => {
   if (ops?.unknown) {
     showView('settings');
     el('security-panel').open=true;
     el('notice').textContent='前の操作が保留中です。「台帳・監査と保留を照合」で結果を確認してください。';
     el('inspect-pending').focus();
     return;
   }
   if (!viewReady || ops.busy) {
     el('notice').textContent=ops.busy?'送信中です。':'台帳を読み込んでいます。表示されない場合は「一覧を更新」を押してください。';
     return;
   }
   const action = button.dataset.action;
   if(action==='issueBilling'){
     el('task').hidden=true;
     el('bill-status').value='draft';pages.bill=0;renderBills();
     el('billing-panel').scrollIntoView({block:'start'});
     return;
   }
   el('notice').textContent='';
   if (el('task').hidden || el('action').value !== action) {
     el('action').value = action;
     el('action').dispatchEvent(new Event('change'));
   }
   for (const choice of choices) choice.setAttribute('aria-expanded',String(choice === button));
   el('task-title').textContent = names[action];
   el('submit').disabled=Boolean(el('field-lines')?.disabled);
   el('submit').textContent = action === 'createEnterprise' ? '企業を登録して招待コードを発行' : names[action];
   el('task').hidden = false;
   el('task-title').focus();
 };
}
const selectionKey=id=>'operator-selection:'+id;
function rememberSelection(){if(!ops.identity||!el('field-billingMonthId'))return;const action=el('action').value;if(action!=='issueBilling'){sessionStorage.removeItem(selectionKey(ops.identity));return;}sessionStorage.setItem(selectionKey(ops.identity),JSON.stringify({action,billingMonthId:el('field-billingMonthId')?.value||null}));}
function restoreSelection(){if(!ops.identity)return;try{const saved=JSON.parse(sessionStorage.getItem(selectionKey(ops.identity))||'null');if(saved?.action==='issueBilling'&&ops.bills.some(b=>b.billingMonthId===saved.billingMonthId)){if(el('action').value!==saved.action)return;fields();el('field-billingMonthId').value=saved.billingMonthId;preferredMethod();}}catch{}el('confirm').checked=false;}

const notify=code=>{if(code==='stale_identity')return;el('notice').textContent=({login_required:'ログインを確認してください。',mfa_required:'登録済み認証アプリで追加認証してください。',forbidden:'運営権限を確認できません。',operation_pending:'処理中または結果不明のため停止しています。台帳を確認してください。',state_changed:'請求の状態が変わりました。再取得してください。'}[code]||'結果を確認できません。繰り返し実行せず、台帳と操作結果を確認してください。');
 if(code==='mfa_required'){
   if(!el('mfa').hidden){el('code').focus();el('mfa').scrollIntoView({block:'center'});}
   else if(sessionIdentity && el('reauth').onclick)void el('reauth').onclick();
 }
};
function records() {
 const list = el('records');
 list.replaceChildren(monthlyUsage(client));
 const query=normalize(el('company-search').value);
 const status=el('company-status').value;
 const matches=ops.enterprises.filter(c=>(!status||c.contractStatus===status)&&
   [c.legalName,c.enterpriseName,c.enterpriseCode].some(v=>normalize(v).includes(query)));
 for (const company of pageRows(matches,'company',records)) {
   const row = node('article','');
   const identity=node('div','');
   identity.append(node('strong',company.legalName||company.enterpriseName),node('small',company.enterpriseCode||''));
   const contract=node('div','');
   const badge=node('span',({active:'契約中',terminated:'契約終了',deleted:'削除済み'})[company.contractStatus]||'未設定');
   badge.className=company.contractStatus==='active'?'status-active':'status-ended';
   contract.append(badge,node('small',[company.usageType==='paid'?'有料':'試用',company.contractStartedOn].filter(Boolean).join(' · ')));
   const terms=node('div','');
   terms.append(node('span','契約 '+(company.contractedUserCapacity??'—')+'名'),node('small',methodLabel(company.feePaymentMethod)));
   row.append(identity,node('p',[company.industryCategory,company.primaryWorktypeCategory].filter(Boolean).join(' · ')),contract,terms);
   if(company.contractStatus==='active'){
     const edit=node('button','企業情報を編集');edit.type='button';
     edit.onclick=()=>{
       if(!viewReady || ops.busy || ops.unknown)return;
       document.querySelector('[data-action="editEnterprise"]').click();
       el('field-enterpriseId').value=company.enterpriseId;fillProfile();
     };
     row.append(edit,editor(client,company.enterpriseId,contract.querySelector('small')),usageAssignment(client,company.enterpriseId));
   }
   row.append(companyReports(client,company.enterpriseId,project));
   list.append(row);
 }
 if (!matches.length) list.append(node('p','該当する企業はありません。'));
}
function renderBills(){closeDocument();
 const query=el('bill-search').value.trim().toLocaleLowerCase();
 const status=el('bill-status').value;
 const month=el('bill-month').value;
 const ledger=el('bill-records');ledger.replaceChildren();
 const matches=ops.bills.filter(b=>(!month||b.billingMonth?.slice(0,7)===month)&&(!status||b.status===status)&&[b.enterpriseName,b.billingMonth,b.invoiceNumber].some(v=>normalize(v).includes(normalize(query))));
 for(const bill of pageRows(matches,'bill',renderBills)){
   const detail=node('details','');
   detail.append(node('summary',[bill.enterpriseName,bill.billingMonth,bill.invoiceNumber,
     ({draft:'下書き',unpaid:'未入金',paid:'入金済み'})[bill.status]||bill.status,
     Number(bill.totalAmount).toLocaleString('ja-JP')+'円'].filter(Boolean).join(' ／ ')));
   for(const line of bill.lines||[])detail.append(node('p',line.itemLabel+(line.included?'':'（請求対象外）')+' ／ 数量 '+line.quantity+' ／ 税抜 '+Number(line.amountExTax).toLocaleString('ja-JP')+'円'));
   const yen=n=>Number(n).toLocaleString('ja-JP')+'円';
   detail.append(node('p','税抜 '+yen(bill.subtotalExTax??0)+' ／ 税 '+yen(bill.taxAmount??0)+' ／ 合計 '+yen(bill.totalAmount)));
   if(bill.paymentMethod)detail.append(node('p',methodLabel(bill.paymentMethod)));
   let paymentAction;
   const action=bill.paymentMethod==='bank'?({unpaid:'markBillingPaid',paid:'reverseBankPayment'})[bill.status]:null;
   if(action){
     const button=node('button',names[action]);button.type='button';
     button.onclick=()=>{
       if(!viewReady||ops.busy||ops.unknown)return;
       document.querySelector('[data-action="'+action+'"]').click();
       el('field-billingMonthId').value=bill.billingMonthId;
       el('field-billingMonthId').dispatchEvent(new Event('change',{bubbles:true}));
       el('confirm').checked=false;
     };
     if(action==='markBillingPaid'){button.textContent='振込の入金を確認';paymentAction=button;}else detail.append(button);
   }
   documentButtons(detail,bill,client,project,()=>viewReady&&activeView==='billing');
   const row=node('article','');row.className='billing-ledger-row';
   const heading=node('div','');heading.className='billing-ledger-heading';
   const company=ops.enterprises.find(c=>c.enterpriseId===bill.enterpriseId);
   const method=company?.feePaymentMethod;
   heading.append(node('strong',bill.enterpriseName||company?.legalName||'企業名未設定'),
     node('span',bill.billingMonth.slice(0,7)+' ／ 税込 '+yen(bill.totalAmount)));
   if(bill.status==='draft'){
     const issue=node('button','発行');issue.type='button';
     issue.disabled=!['bank','card'].includes(method)||!Number.isSafeInteger(bill.totalAmount)||bill.totalAmount<=0||ops.unknown;
     issue.setAttribute('aria-label',(bill.enterpriseName||'企業')+'の請求書を発行');
     heading.append(issue,node('span',!method?'支払方法の設定が必要':bill.totalAmount<=0?'請求額が0円です':'未発行'));
     issue.onclick=async()=>{
       if(!viewReady||activeView!=='billing'||ops.busy||ops.unknown||issue.disabled)return;
       const g=generation;
       issue.disabled=true;issue.textContent='発行中…';
       try{
         await ops.execute({action:'issueBilling',billingMonthId:bill.billingMonthId,paymentMethod:method,
           displayedVersion:bill.updatedAt,displayedAmount:bill.totalAmount});
         if(g!==generation)return;
         issue.textContent='発行済み';
         await refresh();
       }catch(error){
         if(g!==generation)return;
         if(error.code==='state_changed')await refresh().catch(()=>{});
         if(['login_required','mfa_required','forbidden','invalid_response'].includes(error.code))clearSensitiveView();
         if(g===generation){
           notify(error.code);
           if(viewReady && !ops.unknown && issue.isConnected && error.code!=='state_changed'){
             issue.textContent='発行';issue.disabled=false;
           }
         }
       }
     };
   }else{
     const state=node('div','');
     state.append(node('span',bill.status==='paid'?'領収済み':bill.paymentMethod==='bank'?'振込待ち':'カード決済待ち'));
     if(paymentAction)state.append(paymentAction);
     heading.append(node('span','発行済み'),state);
   }
   detail.querySelector('summary').textContent=bill.invoiceNumber?'明細を見る ／ '+bill.invoiceNumber:'明細を見る';
   row.append(heading,detail);ledger.append(row);
 }
 if(!ledger.childElementCount)ledger.append(node('p','この条件の請求はありません。対象月と請求状態をご確認ください。'));
}
function methodLabel(method){return ({bank:'銀行振込',card:'カード'})[method]||'未設定';}
function fillProfile(){
 const selected=ops.enterprises.find(x=>x.enterpriseId===el('field-enterpriseId').value);
 if(!selected)return;
 for(const key of Object.keys(contracts.editEnterprise)){
   if(key!=='enterpriseId' && key!=='clientRequestId')el('field-'+key).value=String((key==='paymentMethod'?selected.feePaymentMethod:selected[key])??'');
 }
 el('field-enterpriseId').dataset.version=selected.updatedAt;
 el('field-enterpriseId').dataset.revision=String(selected.feePaymentMethodRevision);
}
function billOptions(action){
 if(action==='reverseBankPayment')return ops.bills.filter(b=>b.status==='paid'&&b.paymentMethod==='bank');
 return ops.bills.filter(b=>action==='issueBilling'?b.status==='draft':b.status==='unpaid'&&b.paymentMethod==='bank');
}
function preferredMethod(){
 const bill=ops.bills.find(x=>x.billingMonthId===el('field-billingMonthId').value);
 const company=ops.enterprises.find(x=>x.enterpriseId===bill?.enterpriseId);
 el('field-paymentMethod').value=company?.feePaymentMethod||'';
}
function fields(){el('fields').replaceChildren();el('confirm').checked=false;const schema=contracts[el('action').value];for(const [key,f] of Object.entries(schema)){if(key==='clientRequestId')continue;const label=node('label',f.label),input=document.createElement(f.kind==='enum'||f.kind==='boolean'||['enterpriseId','billingMonthId'].includes(key)?'select':f.kind==='lines'?'fieldset':'input');input.id='field-'+key;input.dataset.kind=f.kind;
 if(f.kind==='lines'){input.append(node('legend','請求明細（人数・税・合計はサーバー計算）'));addBillingLine(input);const add=node('button','明細を追加');add.type='button';add.onclick=()=>addBillingLine(input);input.append(add);label.append(input);el('fields').append(label);continue;}
 if(input.tagName==='SELECT'){const entries=f.kind==='boolean'?[['true','有効'],['false','無効']]:f.kind==='enum'?f.choices.map(x=>[x,key==='inviteKind'?({employee:'従業員',role_holder:'役割担当者',system_admin:'企業管理者'}[x]||x):key==='paymentMethod'?methodLabel(x):key==='usageType'?({trial:'試用',paid:'有料'}[x]||x):key==='entityCode'?({healthy_food:'健康食の販売法人',meguri_usage_fee:'利用料の運営法人'}[x]||x):x]):key==='enterpriseId'?ops.enterprises.filter(x=>x.contractStatus===(el('action').value==='restoreEnterprise'?'terminated':'active')).map(x=>[x.enterpriseId,x.legalName||x.enterpriseName]):billOptions(el('action').value).map(x=>[x.billingMonthId,`${x.enterpriseName||''} ${x.invoiceNumber||'下書き'} ${x.status} ${x.totalAmount}円`]);for(const [v,t] of entries){const o=node('option',t);o.value=v;input.append(o);}}
 else{input.type=key==='billingMonth'?'month':f.kind==='date'?'date':f.kind==='timestamp'?'datetime-local':f.kind==='integer'?'number':key.toLowerCase().includes('email')?'email':'text';if(f.min!==undefined)input.min=f.min;if(f.max!==undefined)input.max=f.max;if(f.maxLength)input.maxLength=f.maxLength;if(f.default!==undefined)input.value=f.default;}
 if(['enterpriseId','billingMonthId'].includes(key)&&input.options.length>20){
   const searchLabel=node('label',key==='enterpriseId'?'対象企業を絞り込む':'対象の請求を絞り込む');
   const search=document.createElement('input');search.type='search';search.placeholder=key==='enterpriseId'?'企業名・企業コード':'企業名・請求番号';
   searchLabel.append(search);el('fields').append(searchLabel);
   const options=Array.from(input.options);
   const companies=new Map(ops.enterprises.map(c=>[c.enterpriseId,c.enterpriseCode]));
   search.oninput=()=>{
     const query=normalize(search.value),previous=input.value;
     input.replaceChildren(...options.filter(o=>normalize(o.textContent+' '+(companies.get(o.value)||'')).includes(query)));
     input.value=previous;
     input.dispatchEvent(new Event('change',{bubbles:true}));
   };
 }
 input.required=!f.optional;label.append(input);
 if(key==='contractedUserCapacity') label.append(node('small','契約上の人数を記録します。招待人数の上限には使いません。'));
 if(key==='usageType'||key==='initialAdminName'||key==='enterpriseId')el('fields').append(node('h3',({usageType:'企業・契約情報',initialAdminName:'初期管理者',enterpriseId:'対象企業'})[key]));
 el('fields').append(label);}
 const action=el('action').value;
 if(action==='createEnterpriseInvitation'){
   const kind=el('field-inviteKind'), name=el('field-recipientName');
   const caption=name.parentElement.firstChild;
   const validateName=()=>{
     name.required=kind.value==='system_admin';
     caption.textContent=name.required?'氏名（企業管理者は必須）':'氏名（任意）';
     name.setCustomValidity(name.required&&!name.value.trim()?'企業管理者の氏名を入力してください。':'');
   };
   kind.addEventListener('change',validateName);
   name.addEventListener('input',validateName);
   validateName();
 }
 if(action==='saveBillingDraft'){
   let seq=0;const loadDraft=async()=>{
     const request=++seq;
     const lines=el('field-lines');
     const bill=ops.bills.find(b=>b.enterpriseId===el('field-enterpriseId').value&&b.billingMonth?.slice(0,7)===el('field-billingMonth').value);
     lines.dataset.version=bill?.updatedAt||'';
     lines.querySelectorAll('[data-billing-line]').forEach(row=>row.remove());
     el('confirm').checked=false;
         lines.disabled=el('submit').disabled=true;
         if(bill&&bill.status!=='draft'){
           el('notice').textContent='この月は発行済みです。';return;
         }
         const id=el('field-enterpriseId').value,m=el('field-billingMonth').value.slice(0,7);
         if(!id||!m)return;
         try{
           const r=await rate(client,id,m);
           if(request!==seq||!lines.isConnected)return;
           const rows=merge(r,bill?.lines||[]);
           for(const line of rows.length?rows:[{}]){
             addBillingLine(lines,line);
             if(line.itemCode==='juniku_base')lines.lastElementChild.disabled=true;
           }
           lines.disabled=el('submit').disabled=false;
           el('notice').textContent=r.price===0?'基本料金は無料です。追加項目のみ請求できます。':'';
         }catch{if(request===seq)el('notice').textContent='料金を取得できません。企業と対象月を再選択してください。';}
       };
   el('field-billingMonth').onchange=loadDraft;
   el('field-enterpriseId').onchange=loadDraft;void loadDraft();
 }
 if(action==='createEnterprise')registration(el('fields'),el('field-usageType'));
 if(action==='editEnterprise'){fillProfile();el('field-enterpriseId').onchange=fillProfile;}
 if(action==='issueBilling'){preferredMethod();el('field-billingMonthId').onchange=preferredMethod;}
 if(action==='createEnterprise')el('field-paymentMethod').selectedIndex=-1;
}
function clearSensitiveView(){closeDocument();
 counts.clear();feePanel.reset();viewReady=false;el('bill-search').value='';el('bill-status').value='';el('bill-records').replaceChildren();el('records').replaceChildren();el('fields').replaceChildren();el('result').replaceChildren();
 el('confirm').checked=false;el('submit').disabled=true;el('action').disabled=true;
 el('pending-result').textContent='';el('resolve-confirm').checked=false;el('resolve-pending').disabled=true;
}
async function refresh(){
 const g=generation;rememberSelection();
 try{
  await ops.refresh();if(g!==generation)return;
  records();renderBills();fields();restoreSelection();viewReady=true;
  void counts.load(client);
  el('submit').disabled=ops.busy||ops.unknown;el('action').disabled=ops.busy||ops.unknown;
 }catch(error){
  if(g===generation&&error.code!=='stale_identity'){
   clearSensitiveView();
  }
  throw error;
 }
}
import {createCounts} from './counts-read-b1a0491efa8d.mjs';
const counts=createCounts(el('dashboard'),el('seminar-link'),refreshDashboard,el('registration-summary'));
import {refreshOnReturn,resumeFailedRead} from './counts-read-b1a0491efa8d.mjs';window.addEventListener('online',()=>resumeFailedRead(document));
refreshOnReturn(window,document,()=>{
 if(viewReady && !el('operations').hidden) void counts.load(client);else resumeFailedRead(document);
});

let checkingCardPayments = false;
function canCheckCardPayments() {
 return viewReady && activeView === 'billing' && !document.hidden &&
   !el('operations').hidden && el('task').hidden && !ops.busy && !ops.unknown &&
   !el('bill-records').querySelector('details[open]') &&
   ops.bills.some(bill => bill.paymentMethod === 'card' && bill.status === 'unpaid');
}
async function checkCardPayments() {
 if (checkingCardPayments || !canCheckCardPayments()) return;
 checkingCardPayments = true;
 const currentGeneration = generation;
 const currentRead = ops.readSequence;
 try {
   const snapshot = new Operations(ops.api);
   snapshot.setIdentity(ops.identity);
   await snapshot.refresh();
   if (generation !== currentGeneration || ops.readSequence !== currentRead || !canCheckCardPayments()) return;
   if (JSON.stringify(snapshot.bills) !== JSON.stringify(ops.bills)) {
     ops.bills = snapshot.bills;
     renderBills();
   }
 } catch (error) {
   if (generation === currentGeneration && ops.readSequence === currentRead &&
       ['login_required','mfa_required','forbidden','invalid_response'].includes(error.code)) {
     clearSensitiveView();
     notify(error.code);
   }
 } finally {
   checkingCardPayments = false;
 }
}
window.setInterval(checkCardPayments, 30000);
document.addEventListener('visibilitychange', checkCardPayments);
window.addEventListener('pageshow', checkCardPayments);
window.addEventListener('online', checkCardPayments);

function offerRecovery(g){const retry=node('button','もう一度読み込む');retry.id='retry-initial-read';retry.type='button';retry.onclick=async()=>{if(retry.disabled||g!==generation)return;retry.disabled=true;try{const r=await client.auth.getSession();if(g!==generation)return;if(r.error)throw r.error;await sessionChanged(r.data.session);}catch{if(g===generation)el('notice').prepend('通信状態をご確認ください。');}finally{retry.disabled=false;}};el('notice').append(retry);} async function sessionChanged(session){closeDocument();const id=session?.user?.id||null,token=session?.access_token||null;if(id&&id===sessionIdentity&&token===sessionToken&&!el('operations').hidden)return;if(id!==sessionIdentity){
   pages.company=0;pages.bill=0;
   for(const key of ['company-search','company-status','bill-search','bill-status'])el(key).value='';
   showView('companies');
 }counts.clear();feePanel.reset();sessionIdentity=id;sessionToken=token;viewReady=false;const g=++generation;ops.setIdentity(session?.user?.id||null);el('task').hidden=true;for(const button of choices)button.setAttribute('aria-expanded','false');el('login').hidden=!!session||nativePortal;el('logout').hidden=!session;el('mfa').hidden=true;el('operations').hidden=true;el('records').replaceChildren();el('fields').replaceChildren();el('result').textContent='';el('pending-result').textContent='';el('resolve-confirm').checked=false;el('resolve-pending').disabled=true;el('notice').textContent='';if(!session){
 if(nativePortal)el('notice').textContent='アプリの認証を確認できませんでした。アプリに戻り、管理サイトを開き直してください。';
 return;
}try{const a=await client.auth.mfa.getAuthenticatorAssuranceLevel();if(g!==generation)return;if(a.error)throw Error();if(a.data.currentLevel!=='aal2'){const fs=await client.auth.mfa.listFactors();if(g!==generation)return;el('factor').replaceChildren();for(const f of fs.data.totp.filter(x=>x.status==='verified')){const o=node('option',f.friendly_name||'認証アプリ');o.value=f.id;el('factor').append(o);}el('mfa').hidden=false;notify('mfa_required');return;}await refresh();if(g===generation){el('operations').hidden=false;if(activeView==='fees')void feePanel.read();}}catch(e){if(g===generation){notify(e.code||'read_failed');if(!el('operations').hidden||!el('login').hidden)return;if(el('notice').textContent.includes('結果を確認できません'))el('notice').textContent='管理画面を読み込めませんでした。';offerRecovery(g);}}}
try{
 const entryUrl=new URL(window.location.href);
 if(entryUrl.hash==='#portal-home')entryUrl.hash='';
 if(entryUrl.searchParams.size===1 && /^[a-f0-9]{7,40}$/i.test(entryUrl.searchParams.get('v')??''))entryUrl.search='';
 if(entryUrl.href!==window.location.href)window.history.replaceState(null,'',entryUrl.href);
 const r=await fetch('config.json?v=c17d2349190a8a7e',{cache:'no-store'});const cfg=validateConfig(await r.json());project=cfg.supabaseUrl;client=portalClient(cfg.supabaseUrl,cfg.anonKey,{auth:{persistSession:true,storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});for(let i=0;i<sessionStorage.length;i++){const key=sessionStorage.key(i);if(key?.startsWith('operator-pending:')&&!localStorage.getItem(key))localStorage.setItem(key,sessionStorage.getItem(key));}ops=new Operations(adapter(client,cfg.supabaseUrl),localStorage);for(const [v,t] of Object.entries(names)){const o=node('option',t);o.value=v;el('action').append(o);}client.auth.onAuthStateChange((event,session)=>{if(event==='TOKEN_REFRESHED'&&session?.user?.id===ops.identity)return;setTimeout(()=>void sessionChanged(session),0);});await sessionChanged((await client.auth.getSession()).data.session);
 el('login-form').onsubmit=async e=>{e.preventDefault();const password=el('password').value;el('password').value='';const r=await client.auth.signInWithPassword({email:el('email').value,password});if(r.error)notify('login_required');};
 el('mfa-form').onsubmit=async e=>{e.preventDefault();const code=el('code').value;el('code').value='';const r=await client.auth.mfa.challengeAndVerify({factorId:el('factor').value,code});if(r.error)notify('mfa_required');};
 let checkedOperation=null;
 const resolveButton=el('resolve-pending'),inspectButton=el('inspect-pending'),confirmBox=el('resolve-confirm'),status=el('pending-result');
 confirmBox.onchange=()=>{resolveButton.disabled=!checkedOperation||!confirmBox.checked;};
 async function reconcilePending(close){
   const g=generation;
   const key='operator-pending:'+ops.identity;
   const pending=ops.journal.getItem(key);
   if(close&&(!confirmBox.checked||!pending||pending!==checkedOperation))return;
   checkedOperation=null;
   inspectButton.disabled=resolveButton.disabled=confirmBox.disabled=true;
   status.textContent=close?'この操作の最終結果を確認しています…':'台帳と操作結果を照合しています…';
   try{
     if(!pending){status.textContent='確認が必要な保留操作はありません。';return;}
     const proof=close?await resolve(ops,true):await inspect(ops);
     if(g!==generation)return;
     status.textContent=({executed:'実行済みです。台帳を確認してください。',rejected_before_write:'追加認証の段階で停止し、変更はありませんでした。',unconfirmed:'サーバーに完了記録がありません。下のチェックを入れて「確認した保留を解決」を押してください。',closed:'未実行で終了しました。',unresolved:'結果を特定できません。保留を維持します。'})[proof.state];
     if(!close&&proof.state!=='unresolved')checkedOperation=pending;
     if(close){
       el('notice').textContent=status.textContent;
       try{await refresh();}catch(error){if(g===generation)el('notice').textContent+=' 台帳を再読み込みしてください。';}
     }
   }catch{
     if(g===generation)status.textContent='照合できませんでした。保留はそのままです。「台帳・監査と保留を照合」から確認してください。';
   }finally{
     inspectButton.disabled=confirmBox.disabled=false;
     confirmBox.checked=false;
     resolveButton.disabled=true;
   }
 }
 inspectButton.onclick=()=>reconcilePending(false);
 resolveButton.onclick=()=>reconcilePending(true);
 let loadingFactorsFor=null;
 el('reauth').onclick=async()=>{
   const g=generation;
   if(!sessionIdentity || loadingFactorsFor===g)return;
   loadingFactorsFor=g;
   try{
     const fs=await client.auth.mfa.listFactors();
     if(g!==generation)return;
     if(fs.error)throw Error();
     const verified=fs.data.totp.filter(x=>x.status==='verified');
     el('factor').replaceChildren();
     el('code').value='';
     if(!verified.length){
       el('mfa').hidden=true;
       el('notice').textContent='登録済みの認証アプリが見つかりません。管理者にご確認ください。';
       return;
     }
     for(const f of verified){const o=node('option',f.friendly_name||'認証アプリ');o.value=f.id;el('factor').append(o);}
     el('mfa').hidden=false;
     notify('mfa_required');
   }catch{
     if(g!==generation)return;
     el('notice').textContent='追加認証を読み込めませんでした。';
     const retry=node('button','追加認証を開く');
     retry.type='button';
     retry.onclick=()=>el('reauth').onclick();
     el('notice').append(retry);
   }finally{if(loadingFactorsFor===g)loadingFactorsFor=null;}
 };
 el('company-search').oninput=()=>{pages.company=0;if(viewReady)records();};el('company-status').onchange=el('company-search').oninput;
 el('bill-search').oninput=()=>{pages.bill=0;if(viewReady)renderBills();};el('bill-status').onchange=el('bill-search').oninput;el('bill-month').onchange=el('bill-search').oninput;
 el('fields').oninput=()=>{el('confirm').checked=false;};el('fields').onchange=()=>{el('confirm').checked=false;rememberSelection();};
 el('action').onchange=()=>{if(ops.busy||ops.unknown)return;requestId=crypto.randomUUID();fields();rememberSelection();};el('refresh').onclick=()=>activeView==='fees'?feePanel.read():refresh().catch(e=>{if(e.code==='stale_identity'||viewReady||!sessionIdentity)return;el('operations').hidden=true;notify(e.code);if(e.code==='request_failed'||!navigator.onLine)el('notice').textContent='一覧を読み込めませんでした。通信が戻ると自動で再読み込みします。';offerRecovery(generation);});
 el('command').onsubmit=async e=>{e.preventDefault();if(el('submit').disabled||!el('confirm').checked)return;const body={action:el('action').value};for(const [key,f] of Object.entries(contracts[body.action])){if(key==='clientRequestId'){body[key]=requestId;continue;}if(f.kind==='lines'){body[key]=readBillingLines(el('field-'+key));continue;}let v=el('field-'+key).value;if(v===''&&f.optional)continue;body[key]=key==='billingMonth'?v+'-01':f.kind==='boolean'?v==='true':f.kind==='integer'?Number(v):f.kind==='timestamp'?new Date(v).toISOString():v;}if(body.action==='saveBillingDraft')body.expectedUpdatedAt=el('field-lines').dataset.version||null;if(body.action==='editEnterprise'){body.expectedUpdatedAt=el('field-enterpriseId').dataset.version;body.expectedRevision=Number(el('field-enterpriseId').dataset.revision);}
 const g=generation;el('submit').disabled=true;el('action').disabled=true;el('refresh').disabled=true;el('notice').textContent='送信中です…';try{const initial=body.action==='createEnterprise'?newRate(el('new-rate')):null;
     const receipt=await ops.execute(body);if(g!==generation)return;el('confirm').checked=false;el('notice').textContent='';el('result').dataset.view=activeView;el('result').hidden=false;el('result').replaceChildren(node('p','操作を受け付けました。最新の台帳を確認してください。'));if(initial){
       try{
         if(!receipt?.enterpriseId)throw Error();
         const saved=await client.rpc('operator_save_rate',{p_company:receipt.enterpriseId,...initial});
         if(saved.error||!saved.data)throw Error();
       }catch{
         if(g===generation)el('result').append(node('strong','企業は登録済みです。再登録せず、企業台帳で基本料金を確認してください。'));
       }
       if(g!==generation)return;
     }
     const invitation=receipt?.initialAdministratorInvitation || (receipt?.inviteCode?receipt:null);if(invitation){const label=node('label','招待コード（担当者が確認済みの相手へ安全に案内）'),v=document.createElement('input');v.readOnly=true;v.value=invitation.inviteCode;label.append(v);el('result').append(label,node('p','外部メールは自動送信していません。招待の有効期限：'+invitation.expiresAt));}el('task').hidden=true;for(const button of choices)button.setAttribute('aria-expanded','false');requestId=crypto.randomUUID();await refresh();}catch(e){if(g===generation){if(['login_required','mfa_required','forbidden','invalid_response'].includes(e.code))clearSensitiveView();notify(e.code);}}finally{if(g===generation){el('submit').disabled=!viewReady||ops.busy||ops.unknown;el('action').disabled=!viewReady||ops.busy||ops.unknown;el('refresh').disabled=ops.busy;}}};
 el('logout').onclick=async()=>{if(ops.identity)sessionStorage.removeItem(selectionKey(ops.identity));await sessionChanged(null);try{await client.auth.signOut({scope:'local'});}finally{sessionStorage.removeItem('enterprise-operations-auth-v1');el('email').value='';el('password').value='';el('code').value='';el('factor').replaceChildren();}};
}catch{
 el('login-form').querySelector('button').disabled=true;
 const notice=el('notice');
 notice.textContent='管理サイトを読み込めませんでした。';
 const link=node('a','運営ホームを開き直す');link.href='https://www.tsunagari-jp.com/enterprise-operations/';
 notice.append(' ',link);
}

import {watchAccess} from './access-watch.mjs?v=d447d0e4738a05d9';
watchAccess({
  active:()=>viewReady && !el('operations').hidden ? generation : null,
  read:signal=>client.functions.invoke('enterprise-registry',{body:{action:'enterprises',limit:1},signal}),
  allowed:()=>void counts.load(client,true),
  denied:status=>{
    ++generation;
    ops.setIdentity(null);
    clearSensitiveView();
    el('operations').hidden=true;
    el('task').hidden=true;
    el('notice').textContent=status===403
      ? '運営権限がありません。管理者にご確認ください。'
      : '閲覧権限を確認できないため、台帳を閉じました。';
    offerRecovery(generation);
  }
});

window.addEventListener('storage',event=>{if(event.key==='juniku-inquiry-read-revision' && viewReady && !el('operations').hidden)void counts.load(client,true);});
