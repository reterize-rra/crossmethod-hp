import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';

const list = document.querySelector('#list');
const form = document.querySelector('#editor');
const status = document.querySelector('#status');
const templates = {
  learning: {title:'今週の学び',summary:'今回のテーマと、仕事や日常で生かせることを紹介します。',body:'今回のテーマ\n\nポイント\n\n今日から試せること\n'},
  life: {title:'暮らしのヒント',summary:'毎日の暮らしに取り入れやすい工夫を紹介します。',body:'こんなときに\n\n取り入れ方\n\n続けるためのヒント\n'}
};
let client, current, requestId, generation = 0, busy = false;
const fields = form.elements;
function button(label, action) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.onclick = action;
  return b;
}
async function api(endpoint, body) {
  const {data,error} = await client.functions.invoke('operator-admin-'+endpoint,{body});
  if (error || !data?.success) throw Error();
  return data.data;
}
function edit(section, row) {
  const entry = row ?? templates[section];
  current = row?.id;
  requestId = crypto.randomUUID();
  fields.section.value = section;
  for (const key of ['title','summary','body','imageUrl','readingMinutes']) fields[key].value = entry[key] ?? '';
  list.hidden = true;
  form.hidden = false;
  status.textContent = '';
}
async function perform(action) {
  if (busy) return;
  busy = true;
  const version = generation;
  for (const el of document.querySelectorAll('button,input,textarea,select')) el.disabled = true;
  try {
    await action();
    if (generation===version) await load();
  } catch {
    if (generation===version) status.textContent = '結果を確認できません。一覧を開き直して状態を確認してください。';
  } finally {
    busy = false;
    for (const el of document.querySelectorAll('button,input,textarea,select')) el.disabled = false;
  }
}
function item(row) {
  const card = document.createElement('article');
  const heading = document.createElement('h3');
  heading.textContent = row.title;
  const meta = document.createElement('p');
  meta.textContent = (row.section==='life'?'暮らし':'学び')+'　'+({draft:'下書き',published:'公開中',retired:'掲載終了'}[row.status]??'');
  const summary = document.createElement('p');
  summary.textContent = row.summary;
  card.append(heading,meta,summary);
  if (row.status==='draft') card.append(button('編集',()=>edit(row.section,row)));
  if (row.status==='draft'||row.status==='published') {
    const publish = row.status==='draft';
    card.append(button(publish?'公開する':'掲載を終了',()=>{
      if (window.confirm('「'+row.title+'」'+(publish?'を公開しますか？':'の掲載を終了しますか？')))
        void perform(()=>api('command',{action:'publishContent',contentId:row.id,publish}));
    }));
  }
  return card;
}
async function load() {
  const version = ++generation;
  form.hidden = true;
  list.hidden = false;
  list.replaceChildren();
  status.textContent = '読み込み中…';
  try {
    const data = await api('query',{action:'publications',limit:200});
    if (version!==generation) return;
    list.append(button('学びの記事を作成',()=>edit('learning')),button('暮らしの記事を作成',()=>edit('life')));
    for (const row of data.contentItems) list.append(item(row));
    status.textContent = data.contentItems.length===200?'新しい順に200件を表示しています。':'';
  } catch {
    if (version===generation) {
      status.textContent = '記事を取得できません。管理サイトでログインと追加認証を確認してください。';
      list.replaceChildren(button('再読み込み',load));
    }
  }
}
form.onsubmit = event=>{
  event.preventDefault();
  const body = {action:'saveContent',clientRequestId:requestId,section:fields.section.value};
  if (current) body.contentId=current;
  for (const key of ['title','summary','body']) body[key]=fields[key].value.trim();
  if (fields.imageUrl.value.trim()) body.imageUrl=fields.imageUrl.value.trim();
  if (fields.readingMinutes.value) body.readingMinutes=Number(fields.readingMinutes.value);
  void perform(()=>api('command',body));
};
document.querySelector('#back').onclick = load;
try {
  const cfg = validateConfig(await (await fetch('../config.json?v=c17d2349190a8a7e',{cache:'no-store'})).json(),new URL('../',location.href).href);
  client = portalClient(cfg.supabaseUrl,cfg.anonKey,{auth:{storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
  client.auth.onAuthStateChange(event=>{
    if (event==='SIGNED_OUT') {
      generation++; form.reset(); form.hidden=true; list.replaceChildren();
      status.textContent='管理サイトでログインしてください。';
    }
  });
  await load();
} catch { status.textContent='設定を取得できません。管理サイトを開き直してください。'; }
