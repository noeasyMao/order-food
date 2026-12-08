import { api } from './api.js';
import { icon } from './icons.js';
import {
  cartCount,
  cartTotal,
  clearCart,
  removeFromCart,
  setCartQuantity,
  state
} from './state.js';
import { inlineAlert, setButtonLoading, toast } from './ui.js';
import { esc, formatMoney, getImageUrl } from './utils.js';

let activeDrawer = null;

function closeActiveDrawer() {
  if (activeDrawer?.close) activeDrawer.close();
}

function cartItemsMarkup() {
  if (!state.cart.length) {
    return `
      <div class="drawer-empty">
        <div class="drawer-empty-icon">${icon('bowl')}</div>
        <h3>餐袋还是空的</h3>
        <p>去今日菜单挑一道喜欢的菜吧，热气腾腾的一餐正等着你。</p>
        <button class="btn btn-dark" type="button" data-cart-browse>去逛逛菜单 ${icon('arrowRight')}</button>
      </div>
    `;
  }

  return `
    <div class="cart-items">
      ${state.cart
        .map(
          (item) => `
            <article class="cart-item" data-cart-item="${item.id}">
              <div class="cart-thumb"><img src="${esc(getImageUrl(item.image))}" alt="${esc(item.name)}" /></div>
              <div class="cart-item-copy">
                <h3>${esc(item.name)}</h3>
                <small>${esc(item.category)} · ${formatMoney(item.priceCents)} / 份</small>
                <div class="qty-stepper" aria-label="${esc(item.name)}数量">
                  <button class="qty-btn" type="button" data-qty-change="-1" data-id="${item.id}" aria-label="减少一份" ${item.quantity <= 1 ? 'disabled' : ''}>${icon('minus')}</button>
                  <span class="qty-value">${item.quantity}</span>
                  <button class="qty-btn" type="button" data-qty-change="1" data-id="${item.id}" aria-label="增加一份" ${item.quantity >= 20 ? 'disabled' : ''}>${icon('plus')}</button>
                </div>
              </div>
              <div class="cart-item-actions">
                <strong class="cart-item-price">${formatMoney(item.priceCents * item.quantity)}</strong>
                <button class="cart-remove" type="button" data-cart-remove="${item.id}" aria-label="从餐袋移除${esc(item.name)}">${icon('trash')}</button>
              </div>
            </article>
          `
        )
        .join('')}
    </div>
    <div class="cart-summary">
      <div class="cart-summary-line"><span>餐品小计</span><strong>${formatMoney(cartTotal())}</strong></div>
      <div class="cart-summary-line"><span>配送费</span><strong>免配送费</strong></div>
      <div class="cart-summary-total"><span>应付合计</span><strong><small>¥</small>${(cartTotal() / 100).toFixed(2).replace('.00', '')}</strong></div>
      <div class="cart-delivery-note">${icon('bowl')} 可选择堂食或外送，提交后商家尽快确认</div>
    </div>
  `;
}

function checkoutMarkup() {
  const user = state.user;
  return `
    <div class="drawer-checkout-heading"><span>02</span><h3>选择用餐方式</h3></div>
    <div class="checkout-summary">
      ${state.cart.map((item) => `<span>${esc(item.name)} <b>× ${item.quantity}</b></span>`).join('')}
      <span>共 ${cartCount()} 份</span>
    </div>
    <form class="checkout-form" id="checkout-form" novalidate>
      <div class="form-alert" id="checkout-error" role="alert"></div>
      <fieldset class="checkout-type">
        <legend>用餐方式</legend>
        <div class="checkout-type-options">
          <label class="checkout-type-option is-selected">
            <input type="radio" name="orderType" value="delivery" checked />
            <span class="checkout-type-option-copy"><strong>外送</strong><small>送餐到家</small></span>
          </label>
          <label class="checkout-type-option">
            <input type="radio" name="orderType" value="dine_in" />
            <span class="checkout-type-option-copy"><strong>堂食</strong><small>到店用餐</small></span>
          </label>
        </div>
      </fieldset>
      <div class="field">
        <label for="checkout-recipient" data-recipient-label>收货人</label>
        <div class="input-shell">
          ${icon('user')}
          <input class="text-input" id="checkout-recipient" name="recipient" type="text" autocomplete="name" maxlength="20" value="${esc(user.name)}" required />
        </div>
      </div>
      <div class="field">
        <label for="checkout-phone">联系电话</label>
        <div class="input-shell">
          ${icon('phone')}
          <input class="text-input" id="checkout-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="11" value="${esc(user.phone)}" required />
        </div>
      </div>
      <div class="field" data-delivery-address>
        <label for="checkout-address">收货地址</label>
        <div class="input-shell">
          ${icon('mapPin')}
          <input class="text-input" id="checkout-address" name="address" type="text" autocomplete="street-address" maxlength="120" minlength="5" value="${esc(user.address)}" placeholder="请填写详细门牌号" required />
        </div>
      </div>
      <div class="field">
        <label for="checkout-note">订单备注 <span class="text-muted" style="font-weight:500">（选填）</span></label>
        <textarea class="textarea-input" id="checkout-note" name="note" maxlength="120" placeholder="口味、餐具或配送小提醒…"></textarea>
      </div>
      <div class="checkout-delivery-note" data-checkout-note>${icon('clock')} 下单后商家会尽快确认，预计 30 分钟内送达。</div>
    </form>
  `;
}

export function openCart() {
  if (!state.user || state.user.role === 'admin') return;
  closeActiveDrawer();
  let step = 1;
  let submitting = false;

  const layer = document.createElement('div');
  layer.className = 'drawer-layer';
  layer.innerHTML = `
    <button class="drawer-backdrop" type="button" data-cart-close aria-label="关闭餐袋"></button>
    <aside class="cart-drawer" role="dialog" aria-modal="true" aria-label="我的餐袋">
      <header class="drawer-head">
        <div>
          <button class="drawer-back" type="button" data-cart-back hidden>${icon('arrowLeft')} 返回餐袋</button>
          <span class="drawer-eyebrow">YOUR ORDER · 我的餐袋</span>
          <div class="drawer-title">
            <h2 data-drawer-title>${step === 2 ? '确认订单信息' : '这一餐，想吃什么？'}</h2>
            <span data-drawer-count>${cartCount()} 份</span>
          </div>
        </div>
        <button class="drawer-close" type="button" data-cart-close aria-label="关闭餐袋">${icon('x')}</button>
      </header>
      <div class="drawer-body" data-drawer-body></div>
      <div data-drawer-foot></div>
    </aside>
  `;
  document.body.appendChild(layer);
  document.body.classList.add('drawer-open');

  const bodyEl = layer.querySelector('[data-drawer-body]');
  const footEl = layer.querySelector('[data-drawer-foot]');
  const titleEl = layer.querySelector('[data-drawer-title]');
  const countEl = layer.querySelector('[data-drawer-count]');
  const previousFocus = document.activeElement;
  let focusedOnce = false;

  function paint() {
    countEl.textContent = `${cartCount()} 份`;
    const backButton = layer.querySelector('[data-cart-back]');
    if (backButton) backButton.hidden = step !== 2;
    if (!state.cart.length && step === 2) step = 1;
    if (step === 1) {
      titleEl.textContent = '这一餐，想吃什么？';
      bodyEl.innerHTML = cartItemsMarkup();
      footEl.innerHTML = state.cart.length
        ? `
          <div class="drawer-foot">
            <div class="drawer-foot-total">
              <span>合计 <small>已免配送费</small></span>
              <strong><small>¥</small>${(cartTotal() / 100).toFixed(2).replace('.00', '')}</strong>
            </div>
            <button class="btn btn-dark btn-block btn-lg" type="button" data-cart-checkout>选择用餐方式 ${icon('arrowRight')}</button>
          </div>
        `
        : '';
    } else {
      titleEl.textContent = '确认订单信息';
      bodyEl.innerHTML = checkoutMarkup();
      footEl.innerHTML = `
        <div class="drawer-foot">
          <div class="drawer-foot-total">
            <span>本单应付 <small>共 ${cartCount()} 份</small></span>
            <strong><small>¥</small>${(cartTotal() / 100).toFixed(2).replace('.00', '')}</strong>
          </div>
          <button class="btn btn-primary btn-block btn-lg" type="submit" form="checkout-form" data-cart-submit>确认下单 ${icon('arrowRight')}</button>
          <p class="drawer-safe-note">${icon('shield')} 提交后可在「我的订单」查看进度</p>
        </div>
      `;
      bindCheckout();
    }
    bindCommon();
    if (!focusedOnce) {
      layer.querySelector('.drawer-close')?.focus({ preventScroll: true });
      focusedOnce = true;
    }
  }

  function bindCommon() {
    layer.querySelectorAll('[data-cart-close]').forEach((button) => button.addEventListener('click', close));
    layer.querySelector('[data-cart-checkout]')?.addEventListener('click', () => {
      if (!state.cart.length) return;
      step = 2;
      paint();
    });
    layer.querySelector('[data-cart-back]')?.addEventListener('click', () => {
      step = 1;
      paint();
    });
    layer.querySelector('[data-cart-browse]')?.addEventListener('click', () => {
      close();
      if (!window.location.hash.startsWith('#/menu')) window.location.hash = '#/menu';
    });
    layer.querySelectorAll('[data-qty-change]').forEach((button) => {
      button.addEventListener('click', () => {
        const item = state.cart.find((entry) => entry.id === Number(button.dataset.id));
        if (!item) return;
        setCartQuantity(item.id, item.quantity + Number(button.dataset.qtyChange));
      });
    });
    layer.querySelectorAll('[data-cart-remove]').forEach((button) => {
      button.addEventListener('click', () => {
        removeFromCart(Number(button.dataset.cartRemove));
      });
    });
  }

  function bindCheckout() {
    const form = layer.querySelector('#checkout-form');
    const errorBox = layer.querySelector('#checkout-error');
    const submit = layer.querySelector('[data-cart-submit]');
    const addressField = form.querySelector('[data-delivery-address]');
    const recipientLabel = form.querySelector('[data-recipient-label]');
    const checkoutNote = form.querySelector('[data-checkout-note]');
    form.querySelectorAll('input[name="orderType"]').forEach((input) => {
      input.addEventListener('change', () => {
        const isDelivery = input.value === 'delivery' && input.checked;
        if (!input.checked) return;
        addressField.hidden = !isDelivery;
        form.elements.address.required = isDelivery;
        recipientLabel.textContent = isDelivery ? '收货人' : '就餐人';
        checkoutNote.innerHTML = `${icon('clock')} ${isDelivery ? '下单后商家会尽快确认，预计 30 分钟内送达。' : '下单后商家会尽快确认，请到店用餐。'}`;
        form.querySelectorAll('.checkout-type-option').forEach((option) => {
          option.classList.toggle('is-selected', option.contains(input));
        });
      });
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (submitting) return;
      errorBox.innerHTML = '';
      const data = new FormData(form);
      const orderType = String(data.get('orderType') || 'delivery');
      const payload = {
        items: state.cart.map((item) => ({ dishId: item.id, quantity: item.quantity })),
        orderType,
        recipient: String(data.get('recipient') || '').trim(),
        phone: String(data.get('phone') || '').trim(),
        address: orderType === 'delivery' ? String(data.get('address') || '').trim() : '',
        note: String(data.get('note') || '').trim()
      };
      if (!payload.recipient) {
        errorBox.innerHTML = inlineAlert(orderType === 'delivery' ? '请填写收货人' : '请填写就餐人');
        return;
      }
      if (!/^1[3-9]\d{9}$/.test(payload.phone.replace(/[\s-]/g, ''))) {
        errorBox.innerHTML = inlineAlert('请输入有效的 11 位手机号');
        return;
      }
      if (orderType === 'delivery' && payload.address.length < 5) {
        errorBox.innerHTML = inlineAlert('请填写至少 5 个字符的详细收货地址');
        return;
      }
      submitting = true;
      setButtonLoading(submit, true, '正在提交订单…');
      try {
        const result = await api.post('/api/orders', payload);
        clearCart();
        close();
        toast(`订单 ${result.order.orderNo} 已提交，厨房正在确认`, 'success', '下单成功');
        if (!window.location.hash.startsWith('#/orders')) {
          window.location.hash = '#/orders';
        } else {
          window.dispatchEvent(new CustomEvent('orders:changed'));
        }
      } catch (error) {
        submitting = false;
        setButtonLoading(submit, false);
        errorBox.innerHTML = inlineAlert(error.message);
        errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }

  function close() {
    if (!layer.isConnected) return;
    layer.remove();
    document.body.classList.remove('drawer-open');
    document.removeEventListener('keydown', onKeydown);
    window.removeEventListener('cart:change', onCartChange);
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
    activeDrawer = null;
  }

  function onKeydown(event) {
    if (event.key === 'Escape' && !document.querySelector('.modal-layer')) {
      close();
    }
  }

  function onCartChange() {
    if (step === 1 && !submitting) paint();
  }

  document.addEventListener('keydown', onKeydown);
  window.addEventListener('cart:change', onCartChange);
  activeDrawer = { close };
  paint();
}