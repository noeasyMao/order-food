import { api, queryString } from '../api.js';
import { openAdminOrderDetail } from '../components/admin-order-detail.js';
import { icon } from '../icons.js';
import { emptyState, pageLoading, setButtonLoading, toast } from '../ui.js';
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

const TABS = [
  { key: 'all', label: '全部订单' },
  { key: 'pending', label: '待接单' },
  { key: 'preparing', label: '制作中' },
  { key: 'delivering', label: '配送中' },
  { key: 'completed', label: '已完成' },
  { key: 'cancelled', label: '已取消' }
];

function initialStatus() {
  const hash = window.location.hash;
  const question = hash.indexOf('?');
  if (question === -1) return 'all';
  const status = new URLSearchParams(hash.slice(question + 1)).get('status') || 'all';
  return TABS.some((tab) => tab.key === status) ? status : 'all';
}

function pageHeadMarkup() {
  return `
    <div class="admin-page-head">
      <div>
        <span class="eyebrow">ORDER MANAGEMENT · 订单流水</span>
        <h2>每一笔订单，都认真对待</h2>
        <p>按条件查找订单，查看配送信息，并推动订单从接单到送达。</p>
      </div>
      <div class="admin-page-actions">
        <button class="btn btn-soft btn-sm" type="button" data-orders-refresh>${icon('refresh')} 刷新订单</button>
        <a class="btn btn-dark btn-sm" data-orders-export href="/api/admin/orders/export.csv">${icon('receipt')} 导出 CSV</a>
      </div>
    </div>
  `;
}

function toolbarMarkup(filters) {
  return `
    <form class="admin-orders-toolbar" id="admin-orders-filters" novalidate>
      <div class="admin-orders-search">
        <div class="input-shell">
          ${icon('search')}
          <input class="text-input" name="q" type="search" value="${esc(filters.q)}" placeholder="订单号 / 顾客 / 手机号 / 菜品" aria-label="搜索订单" />
        </div>
        <button class="btn btn-dark btn-sm" type="submit">${icon('search')} 查询</button>
      </div>
      <div class="admin-date-range">
        <label for="orders-from">${icon('calendar')}<span>从</span></label>
        <input class="text-input" id="orders-from" name="from" type="date" value="${esc(filters.from)}" aria-label="开始日期" />
        <span class="date-separator">—</span>
        <label for="orders-to" class="sr-only">结束日期</label>
        <input class="text-input" id="orders-to" name="to" type="date" value="${esc(filters.to)}" aria-label="结束日期" />
        <button class="btn btn-ghost btn-sm" type="button" data-orders-reset>重置</button>
      </div>
    </form>
  `;
}

function tabsMarkup(counts, active) {
  return `
    <div class="filter-tabs admin-order-tabs" role="tablist" aria-label="按订单状态筛选">
      ${TABS.map(
        (tab) => `
          <button class="filter-tab ${active === tab.key ? 'is-active' : ''}" type="button" data-admin-order-tab="${tab.key}" role="tab" aria-selected="${active === tab.key}">
            ${tab.label}
            <span class="filter-tab-count">${tab.key === 'all' ? counts.all || 0 : counts[tab.key] || 0}</span>
          </button>
        `
      ).join('')}
    </div>
  `;
}

function rowsMarkup(orders) {
  if (!orders.length) {
    return `<div class="table-empty">${emptyState({
      iconName: 'receipt',
      title: '没有找到符合条件的订单',
      text: '调整关键词或日期范围后再试试，也可以查看全部订单。',
      action: '<button class="btn btn-soft btn-sm" type="button" data-orders-clear>查看全部订单</button>'
    })}</div>`;
  }
  return `
    <table class="data-table order-admin-table">
      <thead>
        <tr>
          <th>订单</th>
          <th>顾客</th>
          <th>餐品</th>
          <th>金额</th>
          <th>状态</th>
          <th>下单时间</th>
          <th class="align-right">操作</th>
        </tr>
      </thead>
      <tbody>
        ${orders
          .map(
            (order) => `
              <tr class="${order.status === 'pending' ? 'is-highlight' : ''}" data-admin-order="${order.id}">
                <td>
                  <div class="order-number-cell">
                    <strong>#${esc(order.orderNo)}</strong>
                    <span>共 ${order.itemCount} 件餐品</span>
                  </div>
                </td>
                <td>
                  <div class="table-user-cell">
                    ${avatar(order.userName, 'sm')}
                    <div>
                      <strong>${esc(order.recipient)}</strong>
                      <span>${esc(order.phone)}</span>
                    </div>
                  </div>
                </td>
                <td>
                  <div class="order-items-cell">
                    <span class="order-item-mini-thumb"><img src="${esc(getImageUrl(order.items[0]?.image))}" alt="" /></span>
                    <div>
                      <strong>${esc(order.items[0]?.dishName || '—')}${order.items.length > 1 ? ` 等 ${order.items.length} 道` : ''}</strong>
                      <span>${order.orderType === 'dine_in' ? '堂食' : esc(order.address)}</span>
                    </div>
                  </div>
                </td>
                <td><strong class="table-price">${formatMoney(order.totalCents)}</strong></td>
                <td>${statusPill(order.status)}</td>
                <td>
                  <div class="order-time-cell">
                    <strong>${formatDateTime(order.createdAt)}</strong>
                    <span>${relativeTime(order.createdAt)}</span>
                  </div>
                </td>
                <td>
                  <div class="table-actions">
                    <button class="table-action-text" type="button" data-view-order="${order.id}">${order.status === 'pending' ? '处理订单' : '查看详情'}</button>
                  </div>
                </td>
              </tr>
            `
          )
          .join('')}
      </tbody>
    </table>
  `;
}

function paginationMarkup(pagination) {
  if (!pagination || pagination.totalPages <= 1) {
    return `<div class="pagination-simple">共 ${pagination?.total || 0} 笔订单</div>`;
  }
  const current = pagination.page;
  const total = pagination.totalPages;
  const pages = [];
  for (let page = Math.max(1, current - 2); page <= Math.min(total, current + 2); page += 1) {
    pages.push(page);
  }
  return `
    <div class="pagination">
      <span class="pagination-total">共 ${pagination.total} 笔 · 第 ${current} / ${total} 页</span>
      <div class="pagination-controls">
        <button class="pagination-button" type="button" data-orders-page="${current - 1}" ${current <= 1 ? 'disabled' : ''} aria-label="上一页">${icon('chevronLeft')}</button>
        ${pages
          .map(
            (page) => `<button class="pagination-button ${page === current ? 'is-active' : ''}" type="button" data-orders-page="${page}">${page}</button>`
          )
          .join('')}
        <button class="pagination-button" type="button" data-orders-page="${current + 1}" ${current >= total ? 'disabled' : ''} aria-label="下一页">${icon('chevronRight')}</button>
      </div>
    </div>
  `;
}

export async function renderAdminOrdersPage(root) {
  document.title = '订单管理 · 食光里';
  root.innerHTML = pageLoading('正在整理订单流水…');
  const filters = {
    q: '',
    status: initialStatus(),
    from: '',
    to: '',
    page: 1
  };
  let currentData = { orders: [], counts: {}, pagination: { page: 1, totalPages: 1, total: 0 } };
  let initialized = false;

  function syncHashStatus() {
    const suffix = filters.status !== 'all' ? `?status=${encodeURIComponent(filters.status)}` : '';
    window.history.replaceState(null, '', `#/admin/orders${suffix}`);
  }

  function syncExportLink() {
    const link = root.querySelector('[data-orders-export]');
    if (!link) return;
    link.href = `/api/admin/orders/export.csv${queryString({
      status: filters.status === 'all' ? '' : filters.status,
      q: filters.q,
      from: filters.from,
      to: filters.to
    })}`;
  }

  async function load({ showLoading = true } = {}) {
    if (showLoading) {
      const results = root.querySelector('[data-orders-results]');
      if (results) {
        results.innerHTML = `<div class="admin-table-loading"><span class="spinner"></span><span>正在检索订单…</span></div>`;
      }
    }
    try {
      const result = await api.get(
        `/api/orders${queryString({
          page: filters.page,
          pageSize: 12,
          status: filters.status === 'all' ? '' : filters.status,
          q: filters.q,
          from: filters.from,
          to: filters.to
        })}`
      );
      currentData = result;
      if (result.orders.length === 0 && result.pagination.total > 0 && filters.page > result.pagination.totalPages) {
        filters.page = result.pagination.totalPages;
        return load({ showLoading: false });
      }
      if (!initialized) {
        paintPage();
        initialized = true;
      } else {
        renderResults();
      }
    } catch (error) {
      const results = root.querySelector('[data-orders-results]');
      if (results) {
        results.innerHTML = emptyState({
          iconName: 'alert',
          title: '订单没有加载出来',
          text: error.message,
          action: '<button class="btn btn-dark btn-sm" type="button" data-orders-retry>重新加载</button>'
        });
        results.querySelector('[data-orders-retry]')?.addEventListener('click', () => load());
      } else {
        root.innerHTML = `<div class="form-alert">${icon('alert')}<span>${esc(error.message)}</span></div>`;
      }
    }
  }

  function paintPage() {
    root.innerHTML = `
      ${pageHeadMarkup()}
      <div class="admin-orders-shell">
        ${toolbarMarkup(filters)}
        <div data-orders-results></div>
      </div>
    `;
    const form = root.querySelector('#admin-orders-filters');
    form?.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const nextFrom = String(data.get('from') || '');
      const nextTo = String(data.get('to') || '');
      if (nextFrom && nextTo && nextFrom > nextTo) {
        toast('开始日期不能晚于结束日期', 'error');
        return;
      }
      filters.q = String(data.get('q') || '').trim();
      filters.from = nextFrom;
      filters.to = nextTo;
      filters.page = 1;
      syncExportLink();
      load();
    });
    form?.querySelector('[data-orders-reset]')?.addEventListener('click', () => {
      form.reset();
      filters.q = '';
      filters.from = '';
      filters.to = '';
      filters.page = 1;
      syncExportLink();
      load();
    });
    root.querySelector('[data-orders-refresh]')?.addEventListener('click', (event) => {
      const button = event.currentTarget;
      setButtonLoading(button, true, '刷新中');
      load().finally(() => {
        if (button.isConnected) setButtonLoading(button, false);
      });
    });
    renderResults();
    syncExportLink();
  }

  function renderResults() {
    const results = root.querySelector('[data-orders-results]');
    if (!results) return;
    const { orders, counts, pagination } = currentData;
    results.innerHTML = `
      <div class="admin-order-result-head">
        ${tabsMarkup(counts, filters.status)}
        <span class="admin-result-meta">找到 <strong>${pagination.total}</strong> 笔订单</span>
      </div>
      <div class="table-card">
        <div class="table-card-head">
          <span>订单流水</span>
          <span class="table-card-hint">${icon('refresh')} 数据实时同步</span>
        </div>
        <div class="table-wrap">${rowsMarkup(orders)}</div>
        ${paginationMarkup(pagination)}
      </div>
    `;

    results.querySelectorAll('[data-admin-order-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        filters.status = button.dataset.adminOrderTab;
        filters.page = 1;
        syncHashStatus();
        syncExportLink();
        load();
      });
    });
    results.querySelectorAll('[data-orders-page]').forEach((button) => {
      button.addEventListener('click', () => {
        const page = Number(button.dataset.ordersPage);
        if (!Number.isInteger(page) || page < 1) return;
        filters.page = page;
        load();
      });
    });
    results.querySelector('[data-orders-clear]')?.addEventListener('click', () => {
      filters.status = 'all';
      filters.q = '';
      filters.from = '';
      filters.to = '';
      filters.page = 1;
      syncHashStatus();
      root.querySelector('#admin-orders-filters')?.reset();
      syncExportLink();
      load();
    });
    results.querySelectorAll('[data-admin-order]').forEach((row) => {
      row.addEventListener('click', (event) => {
        if (event.target.closest('button')) {
          const button = event.target.closest('[data-view-order]');
          if (button) openOrder(Number(button.dataset.viewOrder));
          return;
        }
        openOrder(Number(row.dataset.adminOrder));
      });
    });
  }

  function openOrder(orderId) {
    const order = currentData.orders.find((entry) => entry.id === orderId);
    if (!order) return;
    openAdminOrderDetail(order, {
      onUpdated: () => load({ showLoading: false }),
      onDeleted: () => load()
    });
  }

  await load();
}