'use strict';
const {url,anon}=window.junIkuConfig;
const client=window.supabase.createClient(url,anon,{auth:{persistSession:false,detectSessionInUrl:false}});
const el=id=>document.getElementById(id);
let factorId, busy=false;
function clearSecret(){el('connection').value='';el('issued').hidden=true;}
function run(fn){return async event=>{
  event.preventDefault();
  if(busy)return;
  busy=true;el('status').textContent='';
  try{await fn();}catch{el('status').textContent='処理を確認できません。ログイン状態と連携状況を確認してください。';}
  finally{busy=false;}
};}
async function manage(action){
  const {data,error}=await client.rpc('manage_bs_calendar_key',{action});
  if(error)throw error;
  el('expiry').textContent=data.expires?'有効期限 '+new Date(data.expires).toLocaleString('ja-JP'):'書き込みキーは未発行です。';
  el('issue').textContent=data.expires?'書き込みキーを再発行':'書き込みキーを発行';
  el('revoke').disabled=!data.expires;
  return data;
}
async function openManager(){
  await manage('status');el('factor').hidden=true;el('manage').hidden=false;
}
el('login').onsubmit=run(async()=>{
  const {data,error}=await client.auth.signInWithPassword({email:el('email').value,password:el('password').value});
  el('password').value='';if(error)throw error;
  el('account').textContent=data.user.email;
  el('login').hidden=true;el('logout').hidden=false;
  const factors=await client.auth.mfa.listFactors();if(factors.error)throw factors.error;
  factorId=factors.data.totp[0]?.id;
  if(factorId)el('factor').hidden=false;else await openManager();
});
el('factor').onsubmit=run(async()=>{
  const {error}=await client.auth.mfa.challengeAndVerify({factorId,code:el('code').value});
  el('code').value='';if(error)throw error;await openManager();
});
el('issue').onclick=run(async()=>{
  if(!el('revoke').disabled&&!confirm('以前の書き込みキーを失効させて再発行しますか？'))return;
  clearSecret();const {token}=await manage('issue');
  el('connection').value=JSON.stringify({url:url+'/functions/v1/calendar-write',headers:{
    Authorization:'Bearer '+anon,'X-JUN-IKU-Write-Key':token,'Content-Type':'application/json'}},null,2);
  el('issued').hidden=false;
});
el('copy').onclick=run(async()=>{await navigator.clipboard.writeText(el('connection').value);el('status').textContent='コピーしました。';});
el('revoke').onclick=run(async()=>{if(!confirm('BUSINESS STRATEGYの書き込み連携を解除しますか？'))return;clearSecret();await manage('revoke');});
el('logout').onclick=run(async()=>{clearSecret();await client.auth.signOut({scope:'local'});location.reload();});
window.addEventListener('pagehide',clearSecret);
