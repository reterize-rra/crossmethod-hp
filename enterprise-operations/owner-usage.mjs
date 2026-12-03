function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function details(title) {
  const panel = element('details');
  panel.append(element('summary', title));
  return panel;
}

function labelled(title, input) {
  const label = element('label', title);
  label.append(input);
  return label;
}

export function usageAssignment(client, companyId) {
  const panel = details('担当者・利用料の設定');
  const content = element('div');
  panel.append(content);
  let loading = false;
  panel.ontoggle = async () => {
    if (!panel.open || loading) return;
    loading = true;
    content.textContent = '読み込み中…';
    try {
      const {data, error} = await client.rpc('operator_usage_assignment', {p_company:companyId});
      if (error) throw error;
      let previous = data.assignment;
      const form = element('form');
      const owner = element('input');
      owner.maxLength = 120;
      owner.value = previous?.owner ?? '';
      form.append(labelled('担当者（自社・代理店）', owner));
      const fees = element('fieldset');
      fees.append(element('legend', 'JUN-IKU利用料に含める項目'));
      const selected = new Set(previous?.codes ?? []);
      const items = new Map(data.items.map(item => [item.code, item.label]));
      for (const code of selected) if (!items.has(code)) items.set(code, code);
      function itemCheckbox(code, name, checked) {
        const check = element('input');
        check.type = 'checkbox';
        check.checked = checked;
        check.value = code;
        return labelled(name, check);
      }
      for (const [code,name] of items) fees.append(itemCheckbox(code,name,selected.has(code)));
      const extra = element('input');
      extra.placeholder = '例：juniku_usage';
      fees.append(labelled('新しい利用料の項目コード（任意）', extra));
      const save = element('button', '保存する');
      const message = element('p');
      message.setAttribute('role','status');
      form.append(fees, save, message);
      form.onsubmit = async event => {
        event.preventDefault();
        if (save.disabled) return;
        const codes = [...fees.querySelectorAll('input:checked')].map(input => input.value);
        codes.push(...extra.value.trim().split(/[\s,、]+/).filter(Boolean));
        if (codes.some(code => !/^[A-Za-z0-9_-]{1,50}$/.test(code))) {
          message.textContent = '項目コードは半角英数字・ハイフン・アンダースコアで入力してください。';
          return;
        }
        save.disabled = true;
        try {
          const {data:saved,error} = await client.rpc('operator_save_usage_assignment', {
            p_company:companyId,p_owner:owner.value.trim(),p_codes:[...new Set(codes)],p_previous:previous
          });
          if (error) throw error;
          previous = saved;
          for (const code of saved.codes) {
            if (!items.has(code)) {
              fees.insertBefore(itemCheckbox(code,code,true),extra.parentElement);
              items.set(code,code);
            }
          }
          extra.value = '';
          message.textContent = '保存しました。';
        } catch {
          message.textContent = '保存結果を確認できません。設定を開き直してください。';
        } finally { save.disabled = false; }
      };
      content.replaceChildren(form);
    } catch { content.textContent = '設定を取得できません。開き直してください。'; }
    finally { loading = false; }
  };
  return panel;
}

export function monthlyUsage(client) {
  const panel = details('担当者別の月次利用料（税込）');
  const month = element('input');
  month.type = 'month';
  const parts = new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).formatToParts(new Date());
  month.value = ['year','month'].map(type => parts.find(part => part.type === type).value).join('-');
  const results = element('div');
  results.setAttribute('aria-live','polite');
  panel.append(labelled('請求月', month), results);
  let generation = 0;
  async function load() {
    const request = ++generation;
    results.replaceChildren();
    if (!panel.open || !month.value) return;
    results.textContent = '読み込み中…';
    try {
      const {data,error} = await client.rpc('operator_monthly_usage',{p_month:month.value+'-01'});
      if (error) throw error;
      if (request !== generation) return;
      results.replaceChildren();
      for (const row of data.totals) {
        results.append(element('p',(row.owner ?? '担当者未設定')+'　'+Number(row.amount).toLocaleString('ja-JP')+'円'));
      }
      if (data.unclassified) results.append(element('p','集計対象が未確定の請求書　'+data.unclassified+'件'));
      if (!data.totals.length && !data.unclassified) results.textContent = 'この月の発行済み請求書はありません。';
    } catch {
      if (request === generation) results.textContent = '集計を取得できません。開き直してください。';
    }
  }
  panel.ontoggle = load;
  month.onchange = load;
  return panel;
}
