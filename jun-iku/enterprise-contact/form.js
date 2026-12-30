'use strict';
const endpoint = 'https://uxsdddejthdpoxghuzca.supabase.co/functions/v1/juniku-enterprise-contact';
const publicKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV4c2RkZGVqdGhkcG94Z2h1emNhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc4Nzg2MDQsImV4cCI6MjEwMzQ1NDYwNH0.SU5kJuwRw-uTEhnpKN8Zz0Cxmz9eimDf_HcAWoiftFk';
const form = document.querySelector('#contact');
function hpTopics(form, enterprise=false) {
  const choices=['人材育成に力を入れたい','離職に悩んでいる','採用に課題がある','職場の人間関係を改善したい','管理者の負担を減らしたい','従業員の健康を支えたい','福利厚生を充実させたい','業務の効率化を進めたい','お客様満足度を高めたい','AIを導入したい・AIを学びたい','人事評価制度を整えたい','外部ハラスメント相談窓口を設置したい','研修・セミナーを実施したい','従業員との面談やヒヤリングをして欲しい','社外に気軽に相談やアウトプットができる窓口を設置したい','その他・まだ整理できていない'];
  const el=(tag,text)=>{const n=document.createElement(tag); if(text)n.textContent=text;return n};
  const group=el('fieldset');
  group.className='hp-concerns';
  group.append(el('legend','気になること・お悩み事（複数選択可・任意）'));
  const list=el('div');
  const boxes=choices.map(text=>{
    const item=el('label'), box=el('input');
    box.type='checkbox';
    item.append(box,el('span',text));list.append(item);return box;
  });
  group.append(list);
  const style=el('style',`
  form fieldset.hp-concerns{grid-column:1/-1;padding:0;margin:8px 0;min-width:0;border:0;color:#153e46;container-type:inline-size}
  form .hp-concerns legend{font-size:16px;font-weight:700;line-height:1.6;padding:0;margin:0 0 10px;max-width:100%;white-space:normal}
  form .hp-concerns>div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,248px),1fr));gap:8px}
  form .hp-concerns>div>label{box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:10px 12px;margin:0;border:1px solid #ccdedc;border-radius:10px;min-height:48px;background:#f8fbfa;cursor:pointer;text-align:left}
  form .hp-concerns>div>label span{font-size:14px;line-height:1.5;color:#173f49;font-weight:600;letter-spacing:normal}
  form .hp-concerns>div>label:has(:checked){border-color:#16776b;background:#e4f5f0;box-shadow:inset 0 0 0 1px #16776b}
  form .hp-concerns label:focus-within{outline:2px solid #146b8c;outline-offset:1px}
  form .hp-concerns input[type=checkbox]{appearance:auto;accent-color:#10685e;flex:0 0 19px;width:19px;height:19px;padding:0;margin:0}
  `);
  document.head.append(style);
  let message,phone;
  const mount=()=>{
    const route=form.querySelector('select[name=type]');
    if(route){route.closest('label').style.display='none'}
    message=form.querySelector('textarea[name=message]');
    if(!message)return;
    const anchor=message.closest('label')||message;
    phone=form.querySelector('[name=phone]');
    if(!phone){
      const label=el('label','電話番号（任意）');
      phone=el('input');phone.type='tel';phone.autocomplete='tel';phone.maxLength=32;
      if(!enterprise)phone.name='phone';
      label.append(phone);anchor.before(label);
    }
    anchor.before(group);
  };
  mount();
  function compose(){
    const picked=choices.filter((v,i)=>boxes[i].checked);
    const lines=[];
    if(form.dataset.inquiryRoute==='認定支援相談'&&form.querySelector('#contact-type')?.value!=='認定支援相談')lines.push('相談の入口：認定支援相談');
    if(enterprise&&phone.value.trim())lines.push('電話番号：'+phone.value.trim());
    if(picked.length)lines.push('気になること・お悩み事：',...picked.map(x=>'・'+x));
    if(message.value||!lines.length)lines.push(message.value);
    return lines.join('\n');
  }
  function validate(){
    if(!message||!group.isConnected)return false;
    const length=compose().length;
    const max=message.maxLength>0?message.maxLength:3000;
    message.setCustomValidity(length>max?'選択内容を含めて、あと'+(length-max)+'文字短くしてください。':'');
    return form.reportValidity();
  }
  form.addEventListener('input',()=>message?.setCustomValidity(''));
  form.addEventListener('reset',()=>{delete form.dataset.inquiryRoute;message?.setCustomValidity('')});
  return {mount,compose,validate};
}
const topics=hpTopics(form,true);
const statusText = document.querySelector('#status');
let requestId, previous;
let contactStarted = false;
let contactSucceeded = false;
function trackCorporateContact(name) {
  if (typeof gtag !== 'function') return;
  gtag('event',name,{
    audience:'business',
    page_path:'/jun-iku/enterprise-contact/',
    placement:'enterprise_contact_form',
    send_to:'G-10PPY54528'
  });
}
form.addEventListener('input',() => {
  if (contactStarted) return;
  contactStarted = true;
  trackCorporateContact('juniku_contact_form_start');
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button');
  if (button.disabled || !topics.validate()) return;
  const payload = Object.fromEntries(new FormData(form));
  payload.message = topics.compose();
  payload.consent = form.elements.consent.checked;
  const fields = JSON.stringify(payload);
  if (fields !== previous) { requestId = crypto.randomUUID(); previous = fields; }
  button.disabled = true;
  statusText.textContent = '送信しています…';
  try {
    const response = await fetch(endpoint, {method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer '+publicKey,apikey:publicKey},body:JSON.stringify({...payload,requestId})});
    const result = await response.json();
    if (response.ok && result.code === 'sent') {
      if (!contactSucceeded) {
        contactSucceeded = true;
        trackCorporateContact('juniku_contact_submit_success');
      }
      form.reset(); form.hidden = true;
      const done = document.querySelector('#done'); done.hidden = false; done.focus();
    } else {
      const messages = {limited:'送信回数の上限に達しました。時間をおいてお試しください。', invalid:'メールアドレスと入力内容を確認してください。',pending:'受付結果を確認中です。入力内容を保ったまま、しばらくしてからもう一度ご確認ください。'};
      statusText.textContent = messages[result.code] || '送信結果を確認できませんでした。時間をおいてもう一度お試しください。';
    }
  } catch { statusText.textContent = '通信できませんでした。接続を確認してもう一度お試しください。'; }
  finally { button.disabled = false; }
});
