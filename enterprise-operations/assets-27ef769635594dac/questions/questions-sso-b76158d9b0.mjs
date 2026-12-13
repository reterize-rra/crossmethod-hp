import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';

const byId = id => document.getElementById(id);
const list = byId('questions'), prompt = byId('prompt'), status = byId('status');
const testMode = new URLSearchParams(location.search).get('mode') === 'check';
const testVersion = '12c5821a-d0f8-47fd-9488-eb4a9b33afd7';
if (testMode) document.querySelector('h1').textContent = '設問マスター（動作確認用）';
let client, current, versionId, cursor;
function busy(value) {
  list.disabled = value || !list.length;
  prompt.disabled = byId('save').disabled = value || !current;
  byId('refresh').disabled = byId('more').disabled = value;
}
async function run(action) {
  busy(true);
  try { await action(); }
  catch { status.textContent = '取得・保存を確認できませんでした。再読み込みしてください。'; }
  finally { busy(false); }
}
async function call(name, body) {
  const {data,error} = await client.functions.invoke(name,{body});
  if (error || !data?.success) throw Error();
  return data;
}
function show(row) {
  current = row;
  prompt.value = row.prompt;
  list.selectedOptions[0].textContent = row.prompt;
  status.textContent = testMode ? (row.publicationStatus === 'pending' ? '採点準備中' : '適用済み（第' + row.revision + '版）') : row.publicationStatus === 'pending' ? '採点準備中（旧版を配布中）' : '配布中';
}
async function read() {
  current = null;
  prompt.value = '';
  const {result} = await call('operator-management-master',{kind:'questions',action:'read',input:{id:list.value,versionId}});
  show(result);
}
async function page() {
  const {master} = await call('operator-master',{kind:'questions',cursor,...(testMode ? {versionId:testVersion} : {})});
  versionId = master.versionId;
  for (const item of master.items) list.add(new Option(item.prompt,item.id));
  cursor = master.nextCursor;
  byId('more').hidden = !cursor;
  if (!current && list.length) await read();
  if (!list.length) status.textContent = '設問はありません。';
}
list.onchange = () => run(read);
byId('refresh').onclick = () => run(list.length ? read : page);
byId('more').onclick = () => run(page);
document.querySelector('form').onsubmit = event => {
  event.preventDefault();
  if (!current || byId('save').disabled) return;
  const input = {id:current.id,versionId,revision:current.revision,choices:current.choices,prompt:prompt.value.trim(),requestId:crypto.randomUUID()};
  run(async () => {
    const {result} = await call('operator-management-master',{kind:'questions',action:'save',input});
    show(result);
  });
};
await run(async () => {
  const cfg = validateConfig(await (await fetch('../config.json?v=c17d2349190a8a7e',{cache:'no-store'})).json(),new URL('../',location.href).href);
  client = portalClient(cfg.supabaseUrl,cfg.anonKey,{auth:{storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
  cursor = null;
  await page();
});

const team = byId('team');
const scenes = byId('scenes');
const sceneTitles = {
  first_reassurance:'最初の安心感', listening:'話を聞く', explanation:'説明',
  safety:'安全', hospitality:'おもてなし', journey:'利用の流れ',
  value:'価値', continuity:'継続'
};
let readNumber = 0;
team.ontoggle = async () => {
  const request = ++readNumber;
  scenes.replaceChildren();
  if (!team.open) return;
  scenes.textContent = '読み込み中…';
  try {
    const {data,error} = await client.rpc('operator_scenario_catalog');
    if (request !== readNumber) return;
    if (error || !Array.isArray(data)) throw Error();
    const groups = new Map();
    for (const row of data) {
      const key = row.engine_version + '/' + row.experience_id;
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(row);
    }
    const fragment = document.createDocumentFragment();
    for (const rows of groups.values()) {
      const {experience_id,engine_version} = rows[0];
      const section = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = (sceneTitles[experience_id] ?? experience_id) + '（' + rows.length + '件）';
      const version = document.createElement('small');
      version.textContent = engine_version;
      const items = document.createElement('ol');
      for (const row of rows) {
        const item = document.createElement('li');
        item.textContent = row.prompt;
        items.append(item);
      }
      section.append(title,version,items);
      fragment.append(section);
    }
    scenes.replaceChildren(data.length ? fragment : '登録された場面はありません。');
  } catch {
    if (request === readNumber) scenes.textContent = '場面を取得できませんでした。閉じて開き直してください。';
  }
};
