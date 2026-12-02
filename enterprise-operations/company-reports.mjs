export function companyReports(client, enterpriseId, project) {
  const panel = document.createElement('details');
  const label = document.createElement('summary');
  const content = document.createElement('div');
  label.textContent = '四半期レポート';
  content.setAttribute('aria-live', 'polite');
  panel.append(label, content);
  let loading = false;
  async function query(body) {
    const {data, error} = await client.functions.invoke('operator-admin-query', {body});
    if (error || !data?.success) throw Error();
    return data.data;
  }
  async function load() {
    if (!panel.open || loading) return;
    loading = true;
    content.textContent = '読み込み中…';
    try {
      const {reports} = await query({action:'analysis', enterpriseId});
      const items = document.createDocumentFragment();
      for (const report of reports) {
        if (report.enterpriseId !== enterpriseId) throw Error();
        const row = document.createElement('p');
        row.textContent = report.periodKey + '　';
        if (report.pdfAvailable) {
          const open = document.createElement('button');
          open.type = 'button';
          open.textContent = 'PDFを開く';
          open.onclick = async () => {
            open.disabled = true;
            try {
              const doc = await query({action:'quarterlyReport', reportId:report.reportId});
              const url = new URL(doc.signedUrl);
              if (doc.enterpriseId !== enterpriseId || doc.reportId !== report.reportId ||
                  url.origin !== new URL(project).origin ||
                  !url.pathname.startsWith('/storage/v1/object/sign/enterprise-reports/')) throw Error();
              if (panel.isConnected && panel.open) location.assign(url.href);
            } catch {
              open.textContent = 'PDFを再取得';
            } finally { open.disabled = false; }
          };
          row.append(open);
        } else row.append('PDF未発行');
        items.append(row);
      }
      content.replaceChildren(items);
      if (!reports.length) content.textContent = '発行済みのレポートはありません。';
    } catch {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'レポートを再取得';
      retry.onclick = load;
      content.replaceChildren(retry);
    } finally { loading = false; }
  }
  panel.ontoggle = load;
  return panel;
}
