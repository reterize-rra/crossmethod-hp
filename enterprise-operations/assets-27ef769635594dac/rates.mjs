const month=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
export function label(r){
 return r?.price==null?'料金未設定':r.price===0?'無料利用':r.mode==='fixed'?'月額定額制':'人数単価制';
}
export function merge(r,lines){
 if(r?.price==null)return lines;
 const extras=lines.filter(l=>l.itemCode!=='juniku_base'&&!r.codes.includes(l.itemCode));
 if(!r.price)return extras;
 return [{itemCode:'juniku_base',itemLabel:r.mode==='fixed'?'JUN-IKU 月額利用料':'JUN-IKU 利用料',pricingType:r.mode,quantity:1,unitPriceExTax:r.price,included:true},...extras];
}
export async function rate(client,id,m){
 const {data,error}=await client.rpc('operator_rate',{p_company:id,p_month:m+'-01'});
 if(error||!data)throw Error();
 return data;
}
export function editor(client,id,badge){
 const panel=document.createElement('details');
 panel.innerHTML='<summary>JUN-IKU基本料金</summary><form><label>適用開始月<input name="start" type="month" required></label><label>計算方法<select name="mode"><option value="per_user">人数単価</option><option value="fixed">月額固定</option></select></label><label>基本料金（税抜・円）<input name="price" type="number" min="0" max="999999999" step="1" placeholder="0"></label><strong></strong><button disabled>保存する</button><p role="status"></p></form>';
 const f=panel.querySelector('form'),{start,mode,price}=f.elements,save=f.querySelector('button'),msg=f.querySelector('p');
 let version=0,revision,loaded=false,previousPrice=0;
 start.min=start.value=month();
 const show=()=>f.querySelector('strong').textContent=label({mode:mode.value,price:Number(price.value)});
 mode.onchange=price.oninput=show;
 async function read(){
  const v=++version;
  loaded=false;save.disabled=mode.disabled=price.disabled=true;
  msg.textContent='';price.value='';f.querySelector('strong').textContent='';
  if(!start.checkValidity())return;
  try{
   const r=await rate(client,id,start.value);
   if(v!==version)return;
   previousPrice=r.price||0;revision=r.revision;mode.value=r.mode||'per_user';price.value=r.price??'';
   if(start.value===month())badge.textContent=label(r);
   show();loaded=true;save.disabled=mode.disabled=price.disabled=false;
  }catch{if(v===version)msg.textContent='料金を取得できません。開き直してください。'}
 }
 start.onchange=read;
 f.onsubmit=async e=>{
  e.preventDefault();if(!loaded||save.disabled)return;
  const amount=Number(price.value);
  let effective=start.value,expected=revision;
  if(!amount&&previousPrice&&effective===month()){
   const [y,m]=effective.split('-').map(Number);
   effective=new Date(Date.UTC(y,m,1)).toISOString().slice(0,7);
  }
  if(!amount&&!confirm(effective+'から基本料金を無料にしますか？'))return;
  save.disabled=start.disabled=mode.disabled=price.disabled=true;
  try{
   if(effective!==start.value){
    const next=await rate(client,id,effective);
    if(next.revision!==revision)throw Error();
   }
   const {data,error}=await client.rpc('operator_save_rate',{p_company:id,p_month:effective+'-01',p_mode:mode.value,p_price:amount,p_revision:expected});
   if(error||!data)throw Error();
   start.value=effective;previousPrice=amount;revision=data.revision;if(start.value===month())badge.textContent=label(data);
   msg.textContent=start.value+'から '+label(data)+' として保存しました。';
  }catch{loaded=false;msg.textContent='保存結果を確認できません。台帳と発行済みの月を確認してください。';}
  finally{start.disabled=false;save.disabled=mode.disabled=price.disabled=!loaded;}
 };
 void read();return panel;
}
export function registration(host,usage){
 usage.closest('label').hidden=true;
 const box=document.createElement('fieldset');
 box.id='new-rate';
 box.innerHTML='<legend>JUN-IKU基本料金</legend><label>計算方法<select><option value="per_user">人数単価</option><option value="fixed">月額固定</option></select></label><label>基本料金（税抜・円）<input type="number" min="0" max="999999999" step="1" placeholder="0"></label><strong></strong>';
 const show=()=>{
  const r=newRate(box);
  usage.value=r.p_price?'paid':'trial';
  box.querySelector('strong').textContent=label({mode:r.p_mode,price:r.p_price});
 };
 box.oninput=box.onchange=show;host.append(box);show();
}
export function newRate(box){
 return {p_month:month()+'-01',p_mode:box.querySelector('select').value,p_price:Number(box.querySelector('input').value),p_revision:null};
}
