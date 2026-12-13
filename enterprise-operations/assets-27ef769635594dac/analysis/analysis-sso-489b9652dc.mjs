import {portalClient} from '../portal-client-bb588631a3.mjs';
import {validateConfig} from '../config-policy.mjs?v=c17d2349190a8a7e';
const find = id => document.getElementById(id);
const select = find('dimension'), cells = find('cells'), status = find('status'), more = find('more'), retry = find('retry');
let client, revision = 0, cursor = null, publication = null;
async function load(append = false) {
  const version = ++revision;
  more.hidden = retry.hidden = true;
  if (!append) { cells.replaceChildren(); cursor = publication = null; }
  status.textContent = '読み込み中…';
  try {
    const {data,error} = await client.functions.invoke('operator-social-analysis',{body:{dimension:select.value,cursor}});
    if (version !== revision) return;
    const report = data?.analysis;
    if (error || !data?.success || !Array.isArray(report?.cells) ||
        (append && report.publicationId !== publication)) throw Error();
    if (report.status === 'unavailable') { cells.replaceChildren(); cursor = publication = null; status.textContent = '公開できる集計はまだありません。'; return; }
    if (report.status !== 'available' || report.contract !== 'indicator_denominator_v2' || !report.publicationId || report.hasMore !== Boolean(report.nextCursor)) throw Error();
    const page = document.createDocumentFragment();
    for (const cell of report.cells) {
      const card = document.createElement('article'), label = document.createElement('h2');
      label.textContent = cell.label;
      card.append(label);
      for (const [key,title] of [['turnover','働き続けにくさ'],['care','介護との両立'],['treatment','治療との両立']]) {
        const value = cell.indicators[key];
        if (value && (!Number.isSafeInteger(value.denominator) || value.denominator < 20 ||
            !Number.isSafeInteger(value.numerator) || value.numerator < 0 || value.numerator > value.denominator ||
            Math.round(1000 * value.numerator / value.denominator) / 10 !== value.percentage || !Number.isFinite(value.percentage) || value.percentage < 0 || value.percentage > 100)) throw Error();
        const row = document.createElement('p');
        row.textContent = title + '　' + (value ? value.percentage + '%（有効回答 ' + value.denominator + '名）' : '—');
        card.append(row);
      }
      page.append(card);
    }
    cells.append(page);
    publication = report.publicationId; cursor = report.nextCursor;
    more.hidden = !cursor;
    status.textContent = report.periodFrom + ' 〜 ' + report.periodTo + (cells.childElementCount ? '' : '　表示条件を満たす集計はありません。');
  } catch {
    if (version !== revision) return;
    cells.replaceChildren(); cursor = publication = null; more.hidden = true;
    status.textContent = '集計を取得できませんでした。管理サイトのログイン状態を確認してください。'; retry.hidden = false;
  }
}
try {
  const cfg = validateConfig(await (await fetch('../config.json?v=c17d2349190a8a7e',{cache:'no-store'})).json(),new URL('../',location.href).href);
  client = portalClient(cfg.supabaseUrl,cfg.anonKey,{auth:{storage:sessionStorage,storageKey:'enterprise-operations-auth-v1',detectSessionInUrl:false}});
  select.onchange = retry.onclick = () => load();
  more.onclick = () => load(true);
  await load();
} catch { status.textContent = '設定を読み込めませんでした。ページを開き直してください。'; }
