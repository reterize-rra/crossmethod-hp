const cards = [
  ['people','個人利用者','名'],
  ['companies','利用企業','社'],
  ['inquiries','新規問い合わせ','件','inquiries/'],
  ['orders','健康食の未対応注文','件','food/'],
  ['seminars','新着セミナー申込','件','seminars/'],
];
export async function refreshDashboard(client, panel, current) {
  const {data,error} = await client.rpc('operator_web_dashboard');
  if (!current()) return;
  const fragment = document.createDocumentFragment();
  for (const [key,label,unit,path] of cards) {
    const item = document.createElement(path ? 'a' : 'div');
    if (path) item.href = path;
    item.append(label);
    const value = document.createElement('strong');
    value.textContent = !error && Number.isSafeInteger(data?.[key]) ? data[key].toLocaleString('ja-JP') + unit : '—';
    item.append(value);
    fragment.append(item);
  }
  panel.replaceChildren(fragment);
}
