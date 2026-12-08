import { api } from '../api.js';
import { icon } from '../icons.js';
import {
  confirmDialog,
  emptyState,
  inlineAlert,
  openModal,
  pageLoading,
  setButtonLoading,
  toast
} from '../ui.js';
import {
  esc,
  formatDateTime,
  formatMoney,
  getImageUrl,
  relativeTime,
  statusMeta,
  statusPill
} from '../utils.js';

const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'pending', label: '待接单' },
  { key: 'preparing', label: '制作中' },
  { key: 'delivering', label: '配送中' },
  { key: 'completed', label: '已完成' },
  { key: 'cancelled', label: '已取消' }
];

function orderItemsMarkup(order) {
  const visible = order.items.slice(0, 3);
  const extra = order.items.length - visible.length;
  return `
    <div class="order-items">
      ${visible
        .map(
          (item) => `
            <div class="order-item-line">
              <div class="order-item-thumb"><img src="${esc(getImageUrl(item.image))}" alt="${esc(item.dishName)}" loading="lazy" /></div>
              <div class="order-item-copy">
                <span class="order-item-name">${esc(item.dishName)}<span>× ${item.quantity}</span></span>
                <span class="order-item-subtotal">${formatMoney(item.subtotalCents)}</span>
              </div>
            </div>
          `
        )
        .join('')}
      ${extra > 0 ? `<span class="order-more-items">还有 ${extra} 道菜，查看详情可见</span>` : ''}
    </div>
  `;
}

function orderCardMarkup(order) {
  return `
    <article class="order-card" data-order-card="${order.id}">
      <header class="order-card-head">
        <div class="order-head-main">
          ${statusPill(order.status)}
          <span class="order-no">#${esc(order.orderNo)}</span>
          <span class="order-date">${formatDateTime(order.createdAt)}</span>
        </div>
        <div class="order-head-total">
          <strong>${formatMoney(order.totalCents)}</strong>
          <span>共 ${order.itemCount} 件</span>
        </div>
      </header>
      <div class="order-card-body">
        ${orderItemsMarkup(order)}
        <div class="order-delivery-preview">
          <div class="order-delivery-line">${icon(order.orderType === 'dine_in' ? 'bowl' : 'mapPin')}<span><strong>${order.orderType === 'dine_in' ? '堂食' : '外送'}</strong> · ${esc(order.recipient)}${order.orderType === 'delivery' ? ` · ${esc(order.address)}` : ''}</span></div>
          <div class="order-delivery-line">${icon('phone')}<span>${esc(order.phone)}</span></div>
          ${order.note ? `<div class="order-delivery-note">${icon('message')} ${esc(order.note)}</div>` : ''}
        </div>
      </div>
      <footer class="order-card-foot">
        <span class="order-foot-hint">${icon(order.status === 'cancelled' ? 'xCircle' : 'clock')} ${esc(statusMeta(order.status).hint)}</span>
        <div class="order-actions">
          ${order.status === 'completed' ? `<button class="order-action" type="button" data-order-review-open="${order.id}">${icon('star')} 评价餐品</button>` : ''}
          <button class="order-action" type="button" data-order-open="${order.id}">${icon('receipt')} 查看详情</button>
          <button class="order-action is-danger" type="button" data-order-delete="${order.id}">${icon('trash')} 删除订单</button>
        </div>
      </footer>
    </article>
  `;
}

function progressMarkup(order) {
  if (order.status === 'cancelled') {
    return `
      <div class="order-cancelled-banner">${icon('xCircle')} 这笔订单已取消，期待下一次为你下厨。</div>
    `;
  }
  const steps = [
    { key: 'pending', label: '已下单' },
    { key: 'preparing', label: '制作中' },
    { key: 'delivering', label: '配送中' },
    { key: 'completed', label: '已完成' }
  ];
  const currentIndex = Math.max(0, steps.findIndex((step) => step.key === order.status));
  return `
    <div class="order-progress">
      ${steps
        .map((step, index) => {
          const done = index < currentIndex;
          const current = index === currentIndex;
          return `
            <div class="order-progress-step ${done ? 'is-done' : ''} ${current ? 'is-current' : ''}">
              <span class="order-progress-dot">${done ? icon('check') : index + 1}</span>
              <span>${step.label}</span>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function detailMarkup(order) {
  return `
    <div class="order-detail-top">
      <div>
        <span class="eyebrow">ORDER DETAIL</span>
        <div class="order-detail-no">#${esc(order.orderNo)}</div>
        <div class="order-detail-time">下单时间 ${formatDateTime(order.createdAt)} · ${relativeTime(order.createdAt)}</div>
      </div>
      ${statusPill(order.status)}
    </div>
    ${progressMarkup(order)}
    <div class="detail-section">
      <div class="detail-section-head"><h4>餐品清单</h4><span>共 ${order.itemCount} 件</span></div>
      <div class="detail-order-items">
        ${order.items
          .map(
            (item) => `
              <div class="detail-order-item">
                <img src="${esc(getImageUrl(item.image))}" alt="${esc(item.dishName)}" />
                <div>
                  <div class="detail-order-item-name">${esc(item.dishName)}</div>
                  <div class="detail-order-item-meta">${esc(item.category)} · ${formatMoney(item.unitPriceCents)} × ${item.quantity}</div>
                  ${order.status === 'completed' && item.dishId ? `<span class="detail-order-review-state" data-order-review-state="${item.dishId}">正在查询评价状态…</span>` : ''}
                </div>
                <div class="detail-order-item-actions">
                  <div class="detail-order-item-price">${formatMoney(item.subtotalCents)}<span>小计</span></div>
                  ${order.status === 'completed' && item.dishId ? `<button class="btn btn-soft btn-xs" type="button" data-order-review data-dish-id="${item.dishId}" data-dish-name="${esc(item.dishName)}" disabled>正在查询…</button>` : ''}
                </div>
              </div>
            `
          )
          .join('')}
      </div>
      <div class="detail-total-row"><span>订单实付</span><strong><small>¥</small>${(order.totalCents / 100).toFixed(2).replace('.00', '')}</strong></div>
    </div>
    <div class="detail-section">
      <div class="detail-section-head"><h4>${order.orderType === 'dine_in' ? '堂食信息' : '配送信息'}</h4><span>${order.orderType === 'dine_in' ? '到店用餐' : '下单时填写'}</span></div>
      <div class="detail-info-grid">
        <div class="detail-info-item">
          <span>${icon('user')} ${order.orderType === 'dine_in' ? '就餐人' : '收货人'}</span>
          <strong>${esc(order.recipient)}</strong>
        </div>
        <div class="detail-info-item">
          <span>${icon('phone')} 联系电话</span>
          <strong>${esc(order.phone)}</strong>
        </div>
        ${order.orderType === 'delivery' ? `<div class="detail-info-item is-wide">
          <span>${icon('mapPin')} 收货地址</span>
          <strong>${esc(order.address)}</strong>
        </div>` : `<div class="detail-info-item is-wide"><span>${icon('bowl')} 用餐方式</span><strong>堂食</strong></div>`}
        ${order.note ? `<div class="detail-info-item is-wide"><span>${icon('message')} 订单备注</span><strong>${esc(order.note)}</strong></div>` : ''}
      </div>
    </div>
  `;
}

function openOrderDetail(order, onDeleted) {
  const modal = openModal({
    title: '订单详情',
    subtitle: statusMeta(order.status).hint,
    size: 'lg',
    body: detailMarkup(order),
    footer: `
      <button class="btn btn-ghost btn-sm" type="button" data-detail-delete>${icon('trash')} 删除订单</button>
      <button class="btn btn-dark btn-sm" type="button" data-detail-close>知道了</button>
    `
  });
  modal.layer.querySelector('[data-detail-close]')?.addEventListener('click', modal.close);
  modal.layer.querySelectorAll('[data-order-review]').forEach((button) => {
    const dishId = Number(button.dataset.dishId);
    const state = modal.layer.querySelector(`[data-order-review-state="${dishId}"]`);
    button.addEventListener('click', () => {
      openOrderReview(order, dishId, button.dataset.dishName, () => {
        button.disabled = true;
        button.textContent = '已评价';
        if (state) state.textContent = '感谢分享，你已评价这道菜';
      });
    });
    api.get(`/api/dishes/${dishId}/reviews`).then((result) => {
      if (!button.isConnected) return;
      const alreadyReviewed = result.reviewedOrderIds.includes(order.id);
      const eligible = result.eligibleOrders.some((eligibleOrder) => eligibleOrder.id === order.id);
      if (alreadyReviewed) {
        button.textContent = '已评价';
        button.disabled = true;
        if (state) state.textContent = '感谢分享，你已评价这道菜';
      } else if (eligible) {
        button.textContent = '评价菜品';
        button.disabled = false;
        if (state) state.textContent = '';
      } else {
        button.textContent = '暂不可评价';
        button.disabled = true;
        if (state) state.textContent = '当前订单不满足评价条件';
      }
    }).catch((error) => {
      if (!button.isConnected) return;
      button.textContent = '评价状态不可用';
      button.disabled = true;
      if (state) state.textContent = `无法读取评价状态：${error.message}`;
    });
  });
  modal.layer.querySelector('[data-detail-delete]')?.addEventListener('click', async () => {
    const confirmed = await confirmDialog({
      title: '删除这笔订单？',
      message: '删除后将无法恢复这条订单记录。若订单仍在制作中，请先联系商家。',
      confirmText: '确认删除',
      tone: 'danger'
    });
    if (!confirmed) return;
    try {
      await api.delete(`/api/orders/${order.id}`);
      modal.close();
      toast('订单记录已删除', 'success');
      onDeleted?.();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

function openOrderReview(order, dishId, dishName, onSubmitted) {
  let rating = 5;
  const formId = `order-review-form-${order.id}-${dishId}`;
  const modal = openModal({
    title: '评价菜品',
    subtitle: `${dishName} · 订单 #${order.orderNo}`,
    size: 'sm',
    body: `
      <form class="review-form order-review-form" id="${formId}" novalidate>
        <div class="review-form-rating">
          <span>你的评分</span>
          <div class="review-rating-picker" role="group" aria-label="选择星级">
            ${[1, 2, 3, 4, 5].map((value) => `<button class="${value <= rating ? 'is-selected' : ''}" type="button" data-review-rating="${value}" aria-label="${value} 星" aria-pressed="${value === rating}">★</button>`).join('')}
          </div>
        </div>
        <textarea class="textarea-input" name="content" maxlength="500" placeholder="写下这道菜给你的感受…" required></textarea>
        <div data-review-error role="alert"></div>
      </form>
    `,
    footer: `
      <button class="btn btn-ghost btn-sm" type="button" data-review-cancel>取消</button>
      <button class="btn btn-primary btn-sm" type="submit" form="${formId}" data-review-submit>发布评价</button>
    `
  });
  const form = modal.layer.querySelector(`#${formId}`);
  const errorBox = form.querySelector('[data-review-error]');
  const submit = modal.layer.querySelector('[data-review-submit]');

  modal.layer.querySelector('[data-review-cancel]')?.addEventListener('click', modal.close);
  modal.layer.querySelectorAll('[data-review-rating]').forEach((button) => {
    button.addEventListener('click', () => {
      rating = Number(button.dataset.reviewRating);
      modal.layer.querySelectorAll('[data-review-rating]').forEach((star) => {
        const selected = Number(star.dataset.reviewRating) <= rating;
        star.classList.toggle('is-selected', selected);
        star.setAttribute('aria-pressed', String(Number(star.dataset.reviewRating) === rating));
      });
    });
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const content = String(new FormData(form).get('content') || '').trim();
    errorBox.innerHTML = '';
    if (!content) {
      errorBox.innerHTML = inlineAlert('请填写评价内容');
      return;
    }
    setButtonLoading(submit, true, '正在发布');
    try {
      await api.post(`/api/dishes/${dishId}/reviews`, {
        orderId: order.id,
        rating,
        content
      });
      modal.close();
      onSubmitted?.();
      toast('评价已发布，其他食客可以在菜单中查看', 'success');
    } catch (error) {
      setButtonLoading(submit, false);
      errorBox.innerHTML = inlineAlert(error.message);
      errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
}

async function deleteOrder(order, onDeleted) {
  const confirmed = await confirmDialog({
    title: '删除这笔订单？',
    message: `订单 #${order.orderNo} 删除后将无法恢复，是否继续？`,
    confirmText: '删除订单',
    tone: 'danger'
  });
  if (!confirmed) return;
  try {
    await api.delete(`/api/orders/${order.id}`);
    toast('订单记录已删除', 'success');
    onDeleted?.();
  } catch (error) {
    toast(error.message, 'error');
  }
}

export async function renderOrdersPage(root) {
  document.title = '我的订单 · 食光里';
  root.innerHTML = `
    <div class="orders-page-head">
      <div>
        <span class="eyebrow">MY ORDERS · 每一餐的记录</span>
        <h2>我的订餐记录</h2>
        <p>从下单到送达，每一份期待都在这里。</p>
      </div>
      <a class="btn btn-soft btn-sm" href="#/menu">${icon('plus')} 再去点餐</a>
    </div>
    <div id="orders-body">${pageLoading('正在整理你的订单…')}</div>
  `;
  const body = root.querySelector('#orders-body');
  let orders = [];
  let counts = { all: 0, pending: 0, preparing: 0, delivering: 0, completed: 0, cancelled: 0 };
  let activeFilter = 'all';

  async function load() {
    try {
      const result = await api.get('/api/orders?pageSize=100');
      orders = result.orders;
      counts = result.counts;
      render();
    } catch (error) {
      body.innerHTML = emptyState({
        iconName: 'alert',
        title: '订单暂时没有加载出来',
        text: error.message,
        action: '<button class="btn btn-dark btn-sm" type="button" data-orders-retry>重新加载</button>'
      });
      body.querySelector('[data-orders-retry]')?.addEventListener('click', load);
    }
  }

  function summaryMarkup() {
    const active = counts.pending + counts.preparing + counts.delivering;
    const spent = orders
      .filter((order) => order.status !== 'cancelled')
      .reduce((sum, order) => sum + order.totalCents, 0);
    return `
      <div class="orders-summary">
        <div class="summary-item">
          <span class="summary-icon">${icon('receipt')}</span>
          <span class="summary-copy"><span>全部订单</span><strong>${counts.all}<small> 笔</small></strong></span>
        </div>
        <div class="summary-item">
          <span class="summary-icon">${icon('clock')}</span>
          <span class="summary-copy"><span>进行中</span><strong>${active}<small> 笔</small></strong></span>
        </div>
        <div class="summary-item">
          <span class="summary-icon">${icon('checkCircle')}</span>
          <span class="summary-copy"><span>已完成</span><strong>${counts.completed}<small> 笔</small></strong></span>
        </div>
        <div class="summary-item">
          <span class="summary-icon">${icon('wallet')}</span>
          <span class="summary-copy"><span>累计消费</span><strong>${formatMoney(spent)}</strong></span>
        </div>
      </div>
    `;
  }

  function render() {
    const visibleOrders = activeFilter === 'all' ? orders : orders.filter((order) => order.status === activeFilter);
    body.innerHTML = `
      ${summaryMarkup()}
      <div class="orders-filter-row">
        <div class="filter-tabs" role="tablist" aria-label="按状态筛选订单">
          ${FILTERS.map(
            (filter) => `
              <button class="filter-tab ${activeFilter === filter.key ? 'is-active' : ''}" type="button" data-order-filter="${filter.key}" role="tab" aria-selected="${activeFilter === filter.key}">
                ${filter.label} <span class="filter-tab-count">${filter.key === 'all' ? counts.all : counts[filter.key] || 0}</span>
              </button>
            `
          ).join('')}
        </div>
        <span class="orders-filter-caption">${icon('refresh')} 状态由商家更新</span>
      </div>
      <div class="order-list" data-order-list>
        ${
          visibleOrders.length
            ? visibleOrders.map(orderCardMarkup).join('')
            : `<div class="orders-empty">${emptyState({
                iconName: activeFilter === 'all' ? 'receipt' : 'clock',
                title: activeFilter === 'all' ? '还没有点过餐' : '这个状态下还没有订单',
                text: activeFilter === 'all' ? '去菜单看看今天的烟火气，给忙碌的自己点一餐。' : '换个状态看看，或去菜单挑一道新菜。',
                action: '<a class="btn btn-dark btn-sm" href="#/menu">去点餐 ' + icon('arrowRight') + '</a>'
              })}</div>`
        }
      </div>
    `;

    body.querySelectorAll('[data-order-filter]').forEach((button) => {
      button.addEventListener('click', () => {
        activeFilter = button.dataset.orderFilter;
        render();
      });
    });

    body.querySelectorAll('[data-order-card]').forEach((card) => {
      card.addEventListener('click', (event) => {
        if (event.target.closest('button')) return;
        const order = orders.find((entry) => entry.id === Number(card.dataset.orderCard));
        if (order) openOrderDetail(order, () => load());
      });
    });

    body.querySelectorAll('[data-order-open]').forEach((button) => {
      button.addEventListener('click', () => {
        const order = orders.find((entry) => entry.id === Number(button.dataset.orderOpen));
        if (order) openOrderDetail(order, () => load());
      });
    });

    body.querySelectorAll('[data-order-review-open]').forEach((button) => {
      button.addEventListener('click', () => {
        const order = orders.find((entry) => entry.id === Number(button.dataset.orderReviewOpen));
        if (order) openOrderDetail(order, () => load());
      });
    });

    body.querySelectorAll('[data-order-delete]').forEach((button) => {
      button.addEventListener('click', () => {
        const order = orders.find((entry) => entry.id === Number(button.dataset.orderDelete));
        if (order) deleteOrder(order, () => load());
      });
    });
  }

  const handleOrdersChanged = () => {
    if (root.isConnected) load();
  };
  window.addEventListener('orders:changed', handleOrdersChanged, { once: true });
  await load();
}
