import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';
const cfg=validateConfig(await(await fetch('../config.json?v=c17d2349190a8a7e',{cache:'no-store'})).json(),new URL('../',location.href).href);
const panel=document.getElementById('panel'), heading=document.getElementById('title');
const message=document.getElementById('message'), logout=document.getElementById('logout');
const client=portalClient(cfg.supabaseUrl,cfg.anonKey,{auth:{storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
const source=new URLSearchParams(location.hash.slice(1));
const invalidLink=source.size>0 && (source.size!==1||!/^([a-f0-9]{64})$/.test(source.get('token')||''));
let token=invalidLink?null:source.get('token');
if(location.hash)history.replaceState(null,'',location.pathname);
let session,invitationRequest,epoch=0;
function resetAccess(){
  epoch++;invitationRequest=null;
  view('運営メンバー','<button>権限を再確認</button>');
  panel.querySelector('button').onclick=run(route);
}
const role=v=>v?'運営担当＋メンバー管理責任者':'運営担当';
const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function invoke(action,fields={}){
  const generation=epoch;
  const {data,error}=await client.functions.invoke('operator-members',{body:{action,...fields}});
  if(generation!==epoch)throw Error('ログイン状態が変わりました。');
  const status=error?.context?.status??error?.status;
  if(status===401||status===403||error?.code==='42501'||data?.code==='forbidden')resetAccess();
  if(error||!data?.success||!data.data)throw Error('権限・本人確認・招待の状態を確認してください。');
  return data.data;
}
function view(title,html){heading.textContent=title;panel.innerHTML=html;message.textContent='';}
function run(work){
  return async event=>{
    event?.preventDefault();
    const controls=[...panel.querySelectorAll('button')];controls.forEach(b=>b.disabled=true);
    try{await work();}catch(error){message.textContent=error.message||'操作結果を確認できません。';}
    finally{controls.forEach(b=>b.disabled=false);}
  };
}
function login(){
  view('ログイン','<form><label>招待先のメールアドレス<input type="email" name="email" autocomplete="username" required></label><label>パスワード<input type="password" name="password" autocomplete="current-password" required></label><button class="issue">ログイン</button></form><p>初めての方はJUN-IKUで個人登録とメール確認を済ませてから、招待メールを開いてください。</p>');
  if(token){const a=document.createElement('a');a.href='meguri:///operator-invite?token='+token;a.textContent='アプリで招待を開く';panel.append(a);}
  const form=panel.querySelector('form');
  form.onsubmit=run(async()=>{
    const result=await client.auth.signInWithPassword({email:form.elements.email.value.trim(),password:form.elements.password.value});
    if(result.error)throw Error('ログインできませんでした。');
    await route();
  });
}
async function secondFactor(){
  const {data,error}=await client.auth.mfa.listFactors();
  if(error)throw Error('認証方法を取得できません。');
  let factor=data.totp.find(f=>f.status==='verified');
  view('追加認証','<form><div id="setup"></div><label>認証アプリの6桁コード<input name="code" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" required></label><button class="issue">確認する</button></form>');
  if(!factor){
    const enrolled=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'JUN-IKU WEB '+new Date().toISOString()});
    if(enrolled.error)throw Error('認証アプリを登録できません。');
    factor=enrolled.data;
    const img=document.createElement('img');img.src=factor.totp.qr_code;img.alt='認証アプリに登録するQRコード';
    panel.querySelector('#setup').append('認証アプリで読み取ってください。',img);
  }
  const form=panel.querySelector('form');
  form.onsubmit=run(async()=>{
    const result=await client.auth.mfa.challengeAndVerify({factorId:factor.id,code:form.elements.code.value});
    if(result.error)throw Error('認証コードを確認してください。');
    await route();
  });
}
async function roster(){
  const records=await invoke('list');
  view('運営メンバー','<form><label>招待先メールアドレス<input type="email" name="email" required maxlength="254"></label><label>担当権限<select name="role"><option value="operator">運営担当</option><option value="admin">運営担当＋メンバー管理責任者</option></select></label><button class="issue">招待メールを送る</button></form><h2>招待履歴</h2>');
  const status={pending:'招待中',accepted:'参加済み',expired:'期限切れ',revoked:'取消済み'};
  for(const i of records.invitations){
    const row=document.createElement('p');
    row.textContent=i.email+'　'+(status[i.status]||'要確認');
    if(i.status==='pending'&&i.invitationId){
      const cancel=document.createElement('button');
      cancel.type='button';cancel.textContent='招待を取り消す';
      cancel.onclick=run(async()=>{
        if(!confirm(i.email+' 宛ての招待を取り消しますか？'))return;
        const result=await invoke('cancel',{invitationId:i.invitationId});
        if(result.invitationId!==i.invitationId||result.revoked!==true)throw Error('取消結果を確認できません。');
        row.textContent=i.email+'　取消済み';
        message.textContent='招待を取り消しました。';
      });
      row.append(' ',cancel);
    }
    panel.append(row);
  }
  const form=panel.querySelector('form');
  form.onsubmit=run(async()=>{
    const email=form.elements.email.value.trim().toLowerCase(), memberAdmin=form.elements.role.value==='admin';
    if(!invitationRequest||invitationRequest.email!==email||invitationRequest.memberAdmin!==memberAdmin){
      invitationRequest={email,memberAdmin,clientRequestId:crypto.randomUUID(),token:Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')};
    }
    const r=await invoke('invite',invitationRequest);
    if(r.email!==email||r.memberAdmin!==memberAdmin||!r.invitationId)throw Error('発行結果を確認できません。');
    invitationRequest=null;
    view('招待結果','<p>'+safe(email)+'</p><button>一覧に戻る</button>');
    message.textContent=r.deliveryState==='sent'?'招待メールを送信しました。':'メール送信結果を確認中です。招待履歴をご確認ください。';
    panel.querySelector('button').onclick=run(roster);
  });
}
async function route(){
  const current=await client.auth.getSession();
  if(current.error)throw Error('ログイン状態を確認できません。');
  session=current.data.session;logout.hidden=!session;
  if(invalidLink){view('招待リンクを確認してください','<p>招待メールから開き直してください。</p>');return;}
  if(!session){login();return;}
  if(token){
    view('招待を確認','<p>招待を確認しています。</p>');
    let details;
    const generation=epoch;
    try{
      details=await invoke('preview',{token});
    }catch{
      if(epoch!==generation)return;
      view('招待を確認できませんでした','<p>最新の招待メールとログイン中のアカウントをご確認ください。取り消された招待や期限切れの招待は使えません。</p><button>もう一度確認する</button>');
      panel.querySelector('button').onclick=run(route);
      return;
    }
    if(details.email.toLowerCase()!==session.user.email.toLowerCase())throw Error('招待先のアカウントでログインしてください。');
    panel.innerHTML='<p>'+safe(details.email)+'</p><p>'+role(details.memberAdmin)+'</p><button class="issue">招待を承認して参加</button>';
    panel.querySelector('button').onclick=run(async()=>{
      const result=await invoke('accept',{token});
      if(result.accepted!==true||result.userId!==session.user.id)throw Error('参加結果を確認できません。');
      token=null;view('参加が完了しました','<button>追加認証へ進む</button>');panel.querySelector('button').onclick=run(route);
    });return;
  }
  const assurance=await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if(assurance.error)throw Error('追加認証の状態を確認できません。');
  if(assurance.data.currentLevel!=='aal2'){await secondFactor();return;}
  const access=await invoke('access');
  if(access.canManageMembers===true){await roster();return;}
  view('運営メンバー','<p>招待の発行にはメンバー管理責任者の権限が必要です。</p>');
}
logout.onclick=run(async()=>{resetAccess();const {error}=await client.auth.signOut();if(error)throw Error('ログアウトできませんでした。');await route();});
client.auth.onAuthStateChange?.((event,next)=>{
  if(event==='SIGNED_OUT'||(session&&next?.user?.id!==session.user.id)){
    resetAccess();session=null;
    if(!next){logout.hidden=true;login();}
  }
});
window.addEventListener('pagehide',resetAccess);
window.addEventListener('pageshow',event=>{if(event.persisted)run(route)();});
run(route)();
