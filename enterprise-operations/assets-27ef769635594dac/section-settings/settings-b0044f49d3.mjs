import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs';

const panel=document.querySelector('#sections'),status=document.querySelector('#status');
const labels={learning:'研修・学び',life:'暮らし',life_reading:'暮らしを整える読みもの',topic:'TOPIC'};
let client,version=0,saving=false;
async function load(message=''){
 const current=++version;
 panel.replaceChildren();status.textContent='表示設定を確認しています。';
 try{
  const values=Object.fromEntries(await Promise.all(Object.keys(labels).map(async key=>{
   const {data,error}=await client.rpc('topic_section_enabled',key==='topic'?{}:{p_section:key});
   if(error||typeof data!=='boolean')throw Error();
   return [key,data];
  })));
  if(current!==version)return;
  for(const [key,label] of Object.entries(labels)){
   const row=document.createElement('label'),input=document.createElement('input');
   input.type='checkbox';input.checked=values[key];input.addEventListener('change',async()=>{
    if(saving)return;
    saving=true;
    for(const control of panel.querySelectorAll('input'))control.disabled=true;
    const enabled=input.checked;
    try{
     const args=key==='topic'?{p_enabled:enabled}:{p_enabled:enabled,p_section:key,p_request:crypto.randomUUID()};
     const result=await client.rpc('operator_set_topic_section_enabled',args);
     if(result.error||result.data!==enabled)throw Error();
     if(current===version)await load(label+'を'+(enabled?'表示':'非表示')+'にしました。');
    }catch{if(current===version)await load('変更結果を確認できませんでした。現在の設定をご確認ください。');}
    finally{saving=false;}
   });
   row.append(input,document.createTextNode(label));panel.append(row);
  }
  status.textContent=message;
 }catch{
  if(current!==version)return;
  status.textContent='表示設定を取得できませんでした。';
  const retry=document.createElement('button');retry.textContent='再読み込み';retry.onclick=()=>load();panel.replaceChildren(retry);
 }
}
try{
 const cfg=validateConfig(await (await fetch('../config.json',{cache:'no-store'})).json(),new URL('../',location.href).href);
 client=portalClient(cfg.supabaseUrl,cfg.anonKey,{auth:{storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
 client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){version++;panel.replaceChildren();status.textContent='管理サイトでログインしてください。';}});
 await load();
}catch{status.textContent='管理サイトの設定を確認できませんでした。';}
