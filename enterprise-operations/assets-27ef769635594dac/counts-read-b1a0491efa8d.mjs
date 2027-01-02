import {renderSummary} from './summary-0fa5676a11d4.mjs';
function permissionDenied(r) {
  return [401,403].includes(r.status) || r.error?.code === '42501' ||
    (r.error?.code === 'P0001' && r.error.message === 'crossmethod operator permission is required');
}
// Only the latest successful registry read may populate the counters.
export function createCounts(panel, link, render, summary) {
  let revision = 0;
  function clear() {
    ++revision;
    panel.replaceChildren();
    if(summary){summary.textContent='';summary.replaceChildren();}
    link.textContent = 'セミナー申込';
  }
  async function load(client, background=false) {
    if(background) { ++revision; if(summary){summary.textContent='';summary.replaceChildren();} } else clear();
    const expected = revision;
    const current = () => revision === expected;
    async function read(name) {
      try { return await client.rpc(name) || {error:true}; }
      catch { return {error:true}; }
    }
    // Use the inbox count for both labels, even if the dashboard was read earlier.
    const [dashboard, inbox, inquiries] = await Promise.all([
      read('operator_web_dashboard'), read('operator_seminar_unread'), read('operator_intake_unread')
    ]);
    if (!current()) return;
    const denied = [dashboard,inbox,inquiries].some(r =>
      permissionDenied(r));
    const valid = !denied && !inbox.error && Number.isSafeInteger(inbox.data) && inbox.data >= 0;
    if(!valid) link.textContent = 'セミナー申込';
    const data = {
      ...(!denied && !dashboard.error ? dashboard.data : {}),
      inquiries: !denied && !inquiries.error && Number.isSafeInteger(inquiries.data) && inquiries.data >= 0 ? inquiries.data : null,
      seminars: valid ? inbox.data : null
    };
    await render({rpc:async name => name === 'operator_web_dashboard'
      ? {data,error:null} : {error:true}}, panel, current);
    if (current() && valid)
      link.textContent = 'セミナー申込　新着'+inbox.data.toLocaleString('ja-JP')+'件';
    if (!current() || !summary || denied || dashboard.error || !dashboard.data) return;
    const native = globalThis.window?.ReactNativeWebView && globalThis.navigator?.userAgent?.includes('JUNIKUOperator/1');
    const response = await read('operator_registration_summary');
    if (!current()) return;
    const code = response.error?.code;
    if (permissionDenied(response)) {
      clear();
      return;
    }
    if (native && response.error && !response.status && !code) {
      summary.textContent='アプリで登録状況を取得できませんでした。ブラウザ版の運営ホームで確認できます。';
      return;
    }
    if (response.status === 404 || ['PGRST202','42883'].includes(code)) return;
    renderSummary(summary, response.error ? null : response.data);
  }
  return {clear,load};
}

// A cached page can receive both visibilitychange and pageshow on return.
export function refreshOnReturn(win, doc, refresh) {
  let away = doc.hidden;
  function resume() {
    if (!away || doc.hidden) return;
    away = false;
    refresh();
  }
  win.addEventListener('pagehide', () => { away = true; });
  win.addEventListener('pageshow', resume);
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) away = true;
    else resume();
  });
}

// Retry only the failed initial read. Never replay a pending write.
export function resumeFailedRead(doc) {
  const retry = doc.getElementById('retry-initial-read');
  if (!doc.hidden && retry && !retry.disabled) retry.click();
}
