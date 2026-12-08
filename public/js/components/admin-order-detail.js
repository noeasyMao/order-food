import { api } from '../api.js';
import { icon } from '../icons.js';
import { confirmDialog, openModal, setButtonLoading, toast } from '../ui.js';
import {
  avatar,
  esc,
  formatDateTime,
  formatMoney,
  getImageUrl,
  relativeTime,
  statusMeta,
  statusPill
} from '../utils.js';

const NEXT_ACTION = {
  pending: { status: 'preparing', label: '接单并开始制作', icon: 'chef' },
  preparing: { status: 'delivering', label: '交给配送员', icon: 'truck' },
  delivering: { status: 'completed', label: '确认已送达', icon: 'checkCircle' }
};

function progressMarkup(order) {
  if (order.status === 'cancelled') {
    return `<div class="order-cancelled-banner">${icon('xCircle')} 该订单已取消，不再进入制作流程。</div>`;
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
  const next = NEXT_ACTION[order.status];
  const canCancel = order.status === 'pending' || order.status === 'preparing';
  return {
    body: `
      <div class="admin-order-top">
        <div>
          <span class="eyebrow">ORDER MANAGEMENT</span>
          <div class="admin-order-number">#${esc(order.orderNo)}</div>
          <div class="admin-order-time">下单于 ${formatDateTime(order.createdAt)} · ${relativeTime(order.createdAt)}</div>
        </div>
        <div class="admin-order-total">
          <span>订单金额</span>
          <strong>${formatMoney(order.totalCents)}</strong>
        </div>
      </div>
      ${progressMarkup(order)}
      <div class="admin-order-customer">
        <div class="admin-order-customer-main">
          ${avatar(order.userName)}
          <div>
            <strong>${esc(order.userName)}</strong>
            <span>@${esc(order.userUsername)} · ${order.userId ? '注册用户' : '用户已注销'}</span>
          </div>
        </div>
        ${statusPill(order.status)}
      </div>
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
                  </div>
                  <div class="detail-order-item-price">${formatMoney(item.subtotalCents)}<span>小计</span></div>
                </div>
              `
            )
            .join('')}
        </div>
        <div class="detail-total-row"><span>订单合计</span><strong><small>¥</small>${(order.totalCents / 100).toFixed(2).replace('.00', '')}</strong></div>
      </div>
      <div class="detail-section">
        <div class="detail-section-head"><h4>${order.orderType === 'dine_in' ? '堂食与联系' : '配送与联系'}</h4><span>用户下单信息</span></div>
        <div class="detail-info-grid">
          <div class="detail-info-item"><span>${icon('user')} ${order.orderType === 'dine_in' ? '就餐人' : '收货人'}</span><strong>${esc(order.recipient)}</strong></div>
          <div class="detail-info-item"><span>${icon('phone')} 联系电话</span><strong><a class="text-link" href="tel:${esc(order.phone)}">${esc(order.phone)}</a></strong></div>
          ${order.orderType === 'delivery' ? `<div class="detail-info-item is-wide"><span>${icon('mapPin')} 收货地址</span><strong>${esc(order.address)}</strong></div>` : `<div class="detail-info-item is-wide"><span>${icon('bowl')} 用餐方式</span><strong>堂食</strong></div>`}
          <div class="detail-info-item"><span>${icon('calendar')} 最近更新</span><strong>${formatDateTime(order.updatedAt)}</strong></div>
          <div class="detail-info-item"><span>${icon('bag')} 餐品件数</span><strong>${order.itemCount} 件</strong></div>
        </div>
      </div>
      ${order.note ? `<div class="detail-section"><div class="detail-section-head"><h4>订单备注</h4></div><div class="detail-note">${icon('message')} ${esc(order.note)}</div></div>` : ''}
    `,
    footer: `
      <button class="btn btn-ghost btn-sm admin-order-delete" type="button" data-admin-delete>${icon('trash')} 删除记录</button>
      <div class="modal-foot-actions">
        <button class="btn btn-ghost btn-sm" type="button" data-admin-close>关闭</button>
        ${canCancel ? `<button class="btn btn-danger-soft btn-sm" type="button" data-admin-cancel>${icon('xCircle')} 取消订单</button>` : ''}
        ${next ? `<button class="btn btn-dark btn-sm" type="button" data-admin-next data-status="${next.status}">${icon(next.icon)} ${next.label}</button>` : ''}
      </div>
    `
  };
}

export function openAdminOrderDetail(order, { onUpdated, onDeleted } = {}) {
  const content = detailMarkup(order);
  const modal = openModal({
    title: '订单处理',
    subtitle: `#${order.orderNo} · ${statusMeta(order.status).label}`,
    size: 'lg',
    body: content.body,
    footer: content.footer
  });

  modal.layer.querySelector('[data-admin-close]')?.addEventListener('click', modal.close);

  async function updateStatus(nextStatus, button) {
    setButtonLoading(button, true, '正在更新…');
    try {
      await api.patch(`/api/orders/${order.id}/status`, { status: nextStatus });
      modal.close();
      toast(nextStatus === 'cancelled' ? '订单已取消' : '订单状态已更新', 'success');
      onUpdated?.();
    } catch (error) {
      setButtonLoading(button, false);
      toast(error.message, 'error');
    }
  }

  modal.layer.querySelector('[data-admin-next]')?.addEventListener('click', (event) => {
    updateStatus(event.currentTarget.dataset.status, event.currentTarget);
  });

  modal.layer.querySelector('[data-admin-cancel]')?.addEventListener('click', async (event) => {
    const confirmed = await confirmDialog({
      title: '取消这笔订单？',
      message: '取消后订单将标记为「已取消」，并停止后续制作与配送流程。',
      confirmText: '取消订单',
      cancelText: '保留订单',
      tone: 'danger'
    });
    if (confirmed) updateStatus('cancelled', event.currentTarget);
  });

  modal.layer.querySelector('[data-admin-delete]')?.addEventListener('click', async () => {
    const confirmed = await confirmDialog({
      title: '删除订单记录？',
      message: '删除后无法恢复。如订单仍在进行中，建议先取消并联系顾客说明情况。',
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

  return modal;
}
