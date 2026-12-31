const cols = [['total','アカウント作成'],['awaiting_email','メール確認待ち'],['awaiting_profile','プロフィール未登録'],['finished','登録完了']];
export function validSummary(value) {
  return ['all','recent'].every(period=>{
    const row=value?.[period];
    return cols.every(([k])=>Number.isSafeInteger(row?.[k]) && row[k]>=0)
      && row.total===row.finished+row.awaiting_profile+row.awaiting_email;
  }) && cols.every(([k])=>value.recent[k]<=value.all[k]);
}
export function renderSummary(container,data) {
  const el=(name,text)=>{const node=document.createElement(name);node.textContent=text;return node;};
  const section=el('section','');
  section.className='registration-summary';
  section.append(el('h2','メール登録の状況'));
  if (!validSummary(data)) {
    section.append(el('p','登録状況を取得できませんでした。'));
  } else {
    const table=el('table',''), head=el('thead',''), body=el('tbody',''), row=el('tr','');
    for(const title of ['登録段階','直近30日','累計']) row.append(el('th',title));
    head.append(row);
    for(const [key,label] of cols){
      const tr=el('tr',''), th=el('th',label);th.scope='row';
      tr.append(th,...['recent','all'].map(k=>el('td',data[k][key].toLocaleString('ja-JP')+'件')));
      body.append(tr);
    }
    table.append(head,body);
    section.append(table,el('p','作成日を基準に、現在残っているメールアカウントの状態を集計。直近30日は今日を含む日本時間です。社内利用を含みます。ダウンロード数とは集計対象が異なります。'));
    const d=data.all;
    const keys=['sent_pending','signed_pending','blocked_pending'];
    if(keys.every(k=>Number.isSafeInteger(d[k]) && d[k]>=0) && d.sent_pending<=d.awaiting_email && d.signed_pending<=d.awaiting_profile && d.blocked_pending<=d.total-d.finished) {
      section.append(el('h3','未完了の内訳（累計）'));
      const list=el('ul','');
      for(const [name,n] of [
        ['メール確認待ち・送信記録あり',d.sent_pending],
        ['メール確認待ち・送信記録なし',d.awaiting_email-d.sent_pending],
        ['確認済み・サインイン記録なし',d.awaiting_profile-d.signed_pending],
        ['サインイン済み・プロフィール未完了',d.signed_pending]
      ])list.append(el('li',name+'　'+n.toLocaleString('ja-JP')+'件'));
      section.append(list,el('p','上記のうち現在の利用停止対象は'+d.blocked_pending+'件です。送信記録はメール到着を保証しません。未完了には手続き中の方も含まれます。'));
    }
    const box=el('details','');
    box.append(el('summary','登録エラーの原因を調べる'));
    box.append(el('p','認証サーバーのログで登録・再送・認証のエラーを原因別に集計します。別タブで期間を選び、Run を押してください。Supabase のログ閲覧権限が必要です。'));
    const query=`select m.path as step,
case
when lower(m.error) like '%rate limit%' then '送信・リクエスト回数制限'
when lower(m.error) like '%expired%' then '期限切れ'
when lower(m.error) like '%already registered%' then '登録済み'
when lower(m.error) like '%weak password%' then 'パスワード強度'
when lower(m.error) like '%invalid email%' then 'メール形式'
when lower(m.error) like '%smtp%' or lower(m.error) like '%sending confirmation%' then 'メール送信処理'
when lower(m.error) like '%database error%' then 'データベース処理'
when lower(m.error) like '%otp%' then '確認コード関連'
else '分類外・原因未特定' end as reason,
count(*) as log_count
from auth_logs cross join unnest(metadata) as m
where m.path in ('/signup','/resend','/verify') and m.error is not null and m.error != ''
group by 1,2 order by 3 desc limit 50`;
    const link=el('a','認証エラーを原因別に集計 ↗');
    link.href='https://supabase.com/dashboard/project/uxsdddejthdpoxghuzca/logs/explorer?q='+encodeURIComponent(query);
    link.target='_blank';link.rel='noopener noreferrer';
    box.append(link,el('p','/signup は登録、/resend は再送、/verify は認証です。集計はログ行数です。認証には登録以外の操作も含まれます。個人との照合は行いません。'));
    box.append(el('p','保存期間外の障害、端末内の中断、プロフィール保存時のエラーはこのログから特定できません。結果が空でもエラーがなかったとは限りません。'));
    section.append(box);
  }
  container.replaceChildren(section);
}
