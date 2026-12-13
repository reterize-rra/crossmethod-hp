import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';
const list=document.querySelector('#list'),editor=document.querySelector('#editor'),status=document.querySelector('#status');
let client,current;
function button(label,action){
 const b=document.createElement('button');b.textContent=label;b.onclick=action;return b;
}
function edit(row){
 current=row;list.hidden=true;editor.hidden=false;status.textContent='';
 for(const key of ['title','body','url'])editor.elements.namedItem(key).value=row[key]||'';
 for(const box of editor.querySelectorAll('[name=audience]'))box.checked=(row.audiences??[]).includes(box.value);
 editor.elements.published.checked=row.published;
}
async function load(){
 list.replaceChildren();editor.hidden=true;list.hidden=false;
 const {data,error}=await client.rpc('operator_topic_list');
 if(error){status.textContent='記事を取得できませんでした。運営管理窓口でログインと追加認証を確認してください。';return;}
 status.textContent='';
 list.append(button('記事を追加',()=>edit({id:crypto.randomUUID(),published:false})));
 for(const row of data)list.append(button(row.title+'　'+(row.published?'掲載中':'非掲載'),()=>edit(row)));
}
document.querySelector('#cancel').onclick=load;
editor.onsubmit=async event=>{
 event.preventDefault();
 const {title,body,url,published}=editor.elements;
 const audiences=Array.from(editor.querySelectorAll('[name=audience]:checked'),box=>box.value);
 if(published.checked&&!audiences.length){status.textContent='表示対象を選んでください。';return;}
 const link=url.value.trim();
 if(link){const u=new URL(link);if(u.protocol!=='https:'||u.username||u.password){status.textContent='HTTPSのリンクを入力してください。';return;}}
 const buttons=editor.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
 try{
  const {error}=await client.rpc('operator_topic_save',{p_id:current.id,p_title:title.value,p_body:body.value,p_url:link,p_published:published.checked,p_audiences:audiences,p_previous:current.updated_at??null});
  if(error)throw error;await load();
 }catch{status.textContent='保存結果を確認できません。入力内容を控えて一覧を開き直してください。';}
 finally{buttons.forEach(b=>b.disabled=false);}
};
try{
 const cfg=validateConfig(await (await fetch('../config.json?v=c17d2349190a8a7e',{cache:'no-store'})).json(),new URL('../',location.href).href);
 client=portalClient(cfg.supabaseUrl,cfg.anonKey,{auth:{storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
 client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){editor.hidden=true;list.replaceChildren();status.textContent='運営管理窓口でログインしてください。';}});
 await load();
}catch{status.textContent='管理画面を開けませんでした。';}
