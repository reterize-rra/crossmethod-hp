import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';

const find = id => document.getElementById(id);
const form = document.querySelector('form');
const fields = form.querySelector('fieldset');
const audience = find('audience');
const status = find('status');
let client;
const pendingKey = 'juniku-notification-request';

async function api(endpoint, body) {
  const {data,error} = await client.functions.invoke('operator-admin-' + endpoint,{body});
  if (error || !data?.success) throw Error();
  return data.data;
}
async function history() {
  const {notificationCampaigns} = await api('query',{action:'publications'});
  const rows = document.createDocumentFragment();
  for (const item of notificationCampaigns) {
    const card = document.createElement('details');
    const summary = document.createElement('summary');
    const target = item.audience_scope === 'all_individuals' ? '全利用者' : item.enterpriseName || '指定企業';
    const label = {published:'公開済み',draft:'未公開',closed:'終了',scheduled:'予約中'}[item.status];
    summary.textContent = [label,target,item.title].join('　');
    const body = document.createElement('p');
    body.textContent = item.body;
    card.append(summary,body);
    rows.append(card);
  }
  find('history').replaceChildren(rows);
}
find('template').onclick = () => {
  if ((find('title').value || find('body').value) && !confirm('入力内容をひな形に置き換えますか？')) return;
  find('title').value = 'JUN-IKUからのお知らせ';
  find('body').value = 'いつもJUN-IKUをご利用いただき、ありがとうございます。\n\n【お知らせ】\n\n【日時】\n\n【お問い合わせ先】';
};
form.onsubmit = async event => {
  event.preventDefault();
  const title = find('title').value.trim(), body = find('body').value.trim();
  if (!title || !body || !audience.value || fields.disabled) return;
  const all = audience.value === 'all';
  const target = audience.selectedOptions[0].textContent;
  find('destination').textContent = '配信先　' + target;
  find('subject').textContent = title;
  find('message').textContent = body;
  form.hidden = true;
  find('review').hidden = false;
  find('edit').onclick = edit;
  find('send').onclick = () => send({title,body,audienceScope:all?'all_individuals':'enterprise',enterpriseId:all?null:audience.value,status:'draft'});
};
function edit() {
  find('review').hidden = true;
  form.hidden = false;
}
async function send(payload) {
  if (fields.disabled || find('review').hidden) return;
  find('send').disabled = find('edit').disabled = true;
  fields.disabled = true;
  try {

    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload)));
    const key = pendingKey + ':' + Array.from(new Uint8Array(digest)).join('-');
    const clientRequestId = sessionStorage.getItem(key) || crypto.randomUUID();
    sessionStorage.setItem(key,clientRequestId);
    const saved = await api('command',{action:'saveNotificationCampaign',clientRequestId,...payload});
    const published = await api('command',{action:'publishNotificationCampaign',campaignId:saved.campaignId});
    if (published.status !== 'published') throw Error();
    sessionStorage.removeItem(key);
    form.reset();
    edit();
    status.textContent = '公開しました。';
    try { await history(); } catch { status.textContent += ' 履歴は再読み込みしてください。'; }
  } catch {
    status.textContent = '公開結果を確認できません。履歴と追加認証を確認してください。';
    await history().catch(()=>{});
  } finally { fields.disabled = find('send').disabled = find('edit').disabled = false; }
};
try {
  const cfg = validateConfig(await (await fetch('../config.json?v=c17d2349190a8a7e',{cache:'no-store'})).json(),new URL('../',location.href).href);
  client = portalClient(cfg.supabaseUrl,cfg.anonKey,{auth:{storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
  let cursor = null;
  do {
    const result = await api('query',{action:'enterprises',contractStatus:'active',limit:100,...cursor});
    for (const company of result.enterprises) audience.add(new Option(company.legalName,company.enterpriseId));
    cursor = result.nextCursor;
  } while (cursor);
  audience.add(new Option('全利用者','all'));
  await history();
  fields.disabled = false;
} catch { status.textContent = '配信情報を取得できません。管理サイトのログイン状態を確認してください。'; }
