(() => {
  const yen = value => value.toLocaleString('ja-JP') + '円';

  async function requestId(payload) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)));
    const fingerprint = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
    const key = 'food-order:' + fingerprint;
    const id = sessionStorage.getItem(key) || crypto.randomUUID();
    sessionStorage.setItem(key, id);
    return {id, key};
  }

  function bind(form, readItems, shipping, formApi) {
    const button = form.querySelector('[type=submit]');
    const status = form.querySelector('[role=status]');
    const receipt = document.getElementById('food-receipt');
    const method = form.elements.paymentMethod;
    let pending = false;
    function label() {
      button.textContent = method.value === 'クレジットカード' ? 'Stripeで支払う' :
        method.value === '口座振込' ? '注文を確定して振込先を表示' : '支払い方法を選択してください';
    }
    method.addEventListener('change', label);
    label();
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (pending) return;
      pending = true;
      button.disabled = true;
      try {
        const items = readItems();
        if (!items.length || items.some(i => !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 99)) {
          throw Error('商品を選び、個数を1〜99個で入力してください。');
        }
        const customer = Object.fromEntries(new FormData(form));
        const subtotal = items.reduce((sum,i) => sum + i.unitPrice * i.quantity, 0);
        const expectedTotal = subtotal + shipping(subtotal);
        const payload = {sourceChannel:'web', orderType:'personal', paymentMethod: method.value === '口座振込' ? 'bank' : 'card',
          purchaser:{name:customer.name.trim(), email:customer.email.trim(), phone:customer.phone.trim(),
            postalCode:customer.postalCode.trim(), address:customer.address.trim()},
          deliverySameAsPurchaser:true, expectedTotal, company:customer.company.trim(), note:customer.message.trim(),
          items:items.map(i => ({product_code:i.code, quantity:i.quantity}))};
        const choice=form.elements.requestedDeliveryTimeWindow;
        if(!choice || !(Date.now()>=Number(form.dataset.checked)&&Date.now()-Number(form.dataset.checked)<900000))throw Error('最新の商品を確認できません。再読み込みしてください。');
        payload.requestedDeliveryTimeWindow=choice.value;
        if(!window.confirm('希望時間帯　'+choice.selectedOptions[0].textContent+'\n合計　'+expectedTotal.toLocaleString('ja-JP')+'円\n注文手続きへ進みますか？'))return;
        const attempt = await requestId(payload);
        status.textContent = '注文を確認しています…';
        const verification = await window.HPFormSecurity.prepare(form, 'food_order', formApi, payload);
        const response = await fetch(formApi, {method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'},
          body:JSON.stringify({action:'checkoutFoodOrder',customer:{email:payload.purchaser.email},order:{...payload,clientRequestId:attempt.id},turnstileToken:verification.turnstileToken})});
        const result = await response.json();
        if (!response.ok || !result.success) throw Error(result.message || '注文結果を確認できませんでした。');
        window.HPFormSecurity.accepted(form);
        const order = result.order;
        if (!order?.order_number || order.total !== expectedTotal) throw Error('注文金額を確認できませんでした。');
        if (payload.paymentMethod === 'card') {
          if (result.idempotentReplay && !result.checkoutUrl && result.settled) {
            sessionStorage.removeItem(attempt.key);
            status.textContent = 'お支払い済みです。注文番号：' + order.order_number;
            return;
          }
          if (!result.checkoutUrl) throw Error('決済画面を開けません。注文番号：' + order.order_number);
          const url = new URL(result.checkoutUrl);
          if (url.origin !== 'https://checkout.stripe.com' || url.username || url.password) throw Error('決済先を確認できませんでした。');
          status.textContent = 'Stripeの決済画面に移動します。';
          location.assign(url.href);
          return;
        }
        const bank = order.bank_account;
        if (!bank || !['bank_name','branch_name','account_type','account_number','account_holder'].every(k => typeof bank[k] === 'string' && bank[k].trim())) {
          throw Error('振込先を取得できませんでした。注文番号：' + order.order_number);
        }
        receipt.querySelector('[data-number]').textContent = order.order_number;
        receipt.querySelector('[data-total]').textContent = yen(order.total);
        receipt.querySelector('[data-bank]').textContent = [bank.bank_name,bank.branch_name,bank.account_type,bank.account_number,bank.account_holder].join('\n');
        form.hidden = true;
        receipt.hidden = false;
        receipt.focus();
        receipt.querySelector('button').onclick = () => {
          sessionStorage.removeItem(attempt.key);
          receipt.hidden = true;
          form.reset();
          form.hidden = false;
          form.querySelector('[data-order-code]')?.dispatchEvent(new Event('input'));
          label();
          status.textContent = '';
        };
      } catch (error) {
        status.textContent = error instanceof TypeError ? '通信を確認して、同じ内容でもう一度お試しください。' : error.message;
      } finally {
        pending = false;
        button.disabled = !(Date.now()>=Number(form.dataset.checked)&&Date.now()-Number(form.dataset.checked)<900000);
      }
    });
  }
  function addQuantityControls(table) {
    for (const input of table.querySelectorAll('[data-order-code]')) {
      const group = document.createElement('div');
      group.className = 'food-quantity';
      input.max = '99';
      input.inputMode = 'numeric';
      input.before(group);
      function arrow(direction, symbol, action) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = symbol;
        button.setAttribute('aria-label', input.getAttribute('aria-label') + 'を' + action);
        button.addEventListener('click', () => {
          if (direction > 0) input.stepUp();
          else input.stepDown();
          input.dispatchEvent(new Event('input', {bubbles: true}));
        });
        return button;
      }
      group.append(arrow(-1, '▼', '減らす'), input, arrow(1, '▲', '増やす'));
    }
  }
  window.FoodCheckout = {bind, addQuantityControls};
})();
