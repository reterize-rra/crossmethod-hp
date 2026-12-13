import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';

const states = {scheduled:'削除予約中',processing:'処理中',completed:'削除完了',cancelled:'取消済み',failed:'処理失敗',legal_hold:'保留中'};
const dates = {requestedAt:'受付日時',cancelUntil:'本人の取消期限',scheduledFor:'実施予定',processingStartedAt:'処理開始',processedAt:'処理完了',cancelledAt:'取消日時'};
const format = new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',dateStyle:'medium',timeStyle:'short'});
const get = id => document.getElementById(id);
const rows = get('rows'), filter = get('filter'), status = get('status'), more = get('more'), retry = get('retry');
let client, cursor, revision = 0;

function card(item) {
  if (typeof item.referenceCode !== 'string' || !Object.hasOwn(states,item.status)) throw Error();
  const article = document.createElement('article');
  const heading = document.createElement('h2');
  heading.textContent = item.referenceCode + '　' + states[item.status];
  article.append(heading);
  for (const [key,label] of Object.entries(dates)) {
    if (!item[key]) continue;
    const line = document.createElement('p');
    line.textContent = label + '　' + format.format(new Date(item[key]));
    article.append(line);
  }
  return article;
}

function clearPrivateRows() {
  revision++;
  cursor = null;
  rows.replaceChildren();
  more.hidden = retry.hidden = true;
  status.textContent = '';
}

async function load(append = false) {
  const current = ++revision;
  if (!append) { cursor = null; rows.replaceChildren(); }
  more.hidden = retry.hidden = true;
  status.textContent = '読み込み中…';
  try {
    const {data,error} = await client.functions.invoke('operator-admin-query',{body:{
      action:'accountDeletions',limit:25,...cursor,...(filter.value ? {status:filter.value} : {}),
    }});
    if (current !== revision) return;
    const page = data?.data;
    if (error || !data?.success || page?.readOnly !== true || !Array.isArray(page.items)) throw Error();
    rows.append(...page.items.map(card));
    cursor = page.nextCursor;
    more.hidden = !cursor;
    status.textContent = rows.childElementCount ? '' : '該当する退会申込はありません。';
  } catch {
    if (current !== revision) return;
    clearPrivateRows();
    status.textContent = '退会申込を取得できませんでした。管理サイトのログイン状態を確認してください。';
    retry.hidden = false;
  }
}
for (const [value,label] of Object.entries(states)) filter.add(new Option(label,value));
try {
  const cfg = validateConfig(await (await fetch('../config.json?v=c17d2349190a8a7e',{cache:'no-store'})).json(),new URL('../',location.href).href);
  client = portalClient(cfg.supabaseUrl,cfg.anonKey,{auth:{storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
  filter.onchange = retry.onclick = () => load();
  more.onclick = () => load(true);
  window.addEventListener('pagehide',clearPrivateRows);
  window.addEventListener('pageshow',event => { if (event.persisted) void load(); });
  let owner;
  client.auth.onAuthStateChange((event,session) => {
    const id = session?.user?.id;
    if (event === 'INITIAL_SESSION') owner = id;
    if (event === 'SIGNED_IN' && id && owner === id) return;
    if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') {
      owner = id;
      clearPrivateRows();
      const version = revision;
      if (event === 'SIGNED_IN') setTimeout(() => { if (revision === version) void load(); },0);
      else status.textContent = '管理サイトにログインしてください。';
    }
  });
  await load();
} catch { status.textContent = '設定を取得できませんでした。ページを開き直してください。'; }

import {watchAccess} from '../access-watch.mjs?v=d447d0e4738a05d9';
watchAccess({
  active:()=>client && (rows.childElementCount || more.hidden===false) ? revision : null,
  read:signal=>client.functions.invoke('operator-admin-query',{body:{action:'accountDeletions',limit:1},signal}),
  denied:()=>{
    clearPrivateRows();
    status.textContent='閲覧権限を確認できないため、退会一覧を閉じました。';
    retry.hidden=false;
  }
});
