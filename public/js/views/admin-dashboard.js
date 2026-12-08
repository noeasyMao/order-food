import { api } from '../api.js';
import { openAdminOrderDetail } from '../components/admin-order-detail.js';
import { icon } from '../icons.js';
import { state } from '../state.js';
import { emptyState, pageLoading, setButtonLoading, toast } from '../ui.js';
import {
  avatar,
  esc,
  formatDateTime,
  formatMoney,
  formatNumber,
  greeting,
  shortMoney,
  statusMeta,
  statusPill,
  todayLabel
} from '../utils.js';

const STATUS_COLORS = {
  pending: '#e3a73b',
  preparing: '#d27a4b',
  delivering: '#668b98',
  completed: '#62866c',
  cancelled: '#b9b1a3'
};

function deltaMarkup(value, suffix = '较昨日') {
  const positive = value >= 0;
  return `<span class="stat-delta ${positive ? 'is-up' : 'is-down'}">${icon(positive ? 'trendUp' : 'trendDown')} ${positive ? '+' : ''}${value}% <small>${suffix}</small></span>`;
}

function statsMarkup(stats) {
  return `
    <div class="stat-grid">
      <article class="stat-card is-featured">
        <div class="stat-card-top">
          <span class="stat-icon">${icon('wallet')}</span>
          <span class="stat-label">今日营业额</span>
          <span class="stat-corner">TODAY</span>
        </div>
        <strong class="stat-value">${formatMoney(stats.todayRevenueCents)}</strong>
        ${deltaMarkup(stats.todayRevenueChange, '较昨日')}
        <div class="stat-foot">累计营业额 <b>${shortMoney(stats.totalRevenueCents)}</b></div>
      </article>
      <article class="stat-card">
        <div class="stat-card-top">
          <span class="stat-icon is-saffron">${icon('receipt')}</span>
          <span class="stat-label">今日订单</span>
          <span class="stat-corner">ORDERS</span>
        </div>
        <strong class="stat-value">${stats.todayOrders}<small> 笔</small></strong>
        ${deltaMarkup(stats.todayOrderChange, '较昨日')}
        <div class="stat-foot">累计订单 <b>${formatNumber(stats.totalOrders)}</b> 笔</div>
      </article>
      <article class="stat-card">
        <div class="stat-card-top">
          <span class="stat-icon is-terracotta">${icon('clock')}</span>
          <span class="stat-label">待接单</span>
          <span class="stat-corner">TO DO</span>
        </div>
        <strong class="stat-value">${stats.pendingOrders}<small> 笔</small></strong>
        <span class="stat-delta ${stats.pendingOrders > 0 ? 'is-warn' : 'is-calm'}">${icon(stats.pendingOrders > 0 ? 'alert' : 'checkCircle')} ${stats.pendingOrders > 0 ? '需要及时处理' : '暂无需处理'}</span>
        <div class="stat-foot"><a class="text-link" href="#/admin/orders?status=pending">去处理订单 ${icon('arrowRight')}</a></div>
      </article>
      <article class="stat-card">
        <div class="stat-card-top">
          <span class="stat-icon is-green">${icon('users')}</span>
          <span class="stat-label">注册用户</span>
          <span class="stat-corner">GUESTS</span>
        </div>
        <strong class="stat-value">${stats.totalUsers}<small> 位</small></strong>
        <span class="stat-delta is-calm">${icon('chef')} 在售菜品 ${stats.availableDishes} / ${stats.totalDishes} 道</span>
        <div class="stat-foot"><a class="text-link" href="#/admin/users">查看用户 ${icon('arrowRight')}</a></div>
      </article>
    </div>
  `;
}

function smoothPath(points) {
  if (!points.length) return '';
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const midX = (previous.x + current.x) / 2;
    path += ` C ${midX} ${previous.y}, ${midX} ${current.y}, ${current.x} ${current.y}`;
  }
  return path;
}

function chartMarkup(weekly) {
  const width = 680;
  const height = 252;
  const padding = { top: 22, right: 18, bottom: 37, left: 48 };
  const innerWidth = width - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;
  const amounts = weekly.map((day) => day.revenue / 100);
  const rawMax = Math.max(...amounts, 100);
  const step = rawMax <= 500 ? 100 : rawMax <= 1500 ? 250 : 500;
  const yMax = Math.ceil(rawMax / step) * step;
  const points = weekly.map((day, index) => ({
    x: padding.left + (weekly.length === 1 ? innerWidth / 2 : (index / (weekly.length - 1)) * innerWidth),
    y: padding.top + innerHeight - (day.revenue / 100 / yMax) * innerHeight,
    ...day
  }));
  const line = smoothPath(points);
  const area = `${line} L ${points[points.length - 1]?.x ?? padding.left} ${padding.top + innerHeight} L ${points[0]?.x ?? padding.left} ${padding.top + innerHeight} Z`;
  const ticks = Array.from({ length: 5 }, (_, index) => {
    const value = yMax - (yMax / 4) * index;
    const y = padding.top + (innerHeight / 4) * index;
    return { value, y };
  });
  return `
    <div class="chart-wrap">
      <svg class="revenue-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="最近七天营业额折线图">
        <defs>
          <linearGradient id="revenueArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#c15b42" stop-opacity="0.24" />
            <stop offset="100%" stop-color="#c15b42" stop-opacity="0" />
          </linearGradient>
        </defs>
        ${ticks
          .map(
            (tick) => `
              <line x1="${padding.left}" y1="${tick.y}" x2="${width - padding.right}" y2="${tick.y}" class="chart-grid" />
              <text x="${padding.left - 11}" y="${tick.y + 3}" text-anchor="end" class="chart-axis">¥${Math.round(tick.value)}</text>
            `
          )
          .join('')}
        <path d="${area}" fill="url(#revenueArea)" />
        <path d="${line}" class="chart-line" />
        ${points
          .map(
            (point, index) => `
              <g class="chart-point-group">
                <circle cx="${point.x}" cy="${point.y}" r="${index === points.length - 1 ? 5 : 3.5}" class="chart-point ${index === points.length - 1 ? 'is-last' : ''}" />
                <circle cx="${point.x}" cy="${point.y}" r="12" fill="transparent">
                  <title>${point.label} · ${formatMoney(point.revenue)} · ${point.orders} 笔</title>
                </circle>
              </g>
              <text x="${point.x}" y="${height - 12}" text-anchor="middle" class="chart-date">${point.weekday} ${point.label}</text>
            `
          )
          .join('')}
      </svg>
    </div>
  `;
}

function statusPanelMarkup(statusCounts) {
  const entries = [
    { key: 'pending', label: '待接单' },
    { key: 'preparing', label: '制作中' },
    { key: 'delivering', label: '配送中' },
    { key: 'completed', label: '已完成' },
    { key: 'cancelled', label: '已取消' }
  ].map((item) => ({ ...item, count: Number(statusCounts[item.key] || 0) }));
  const total = entries.reduce((sum, entry) => sum + entry.count, 0);
  let offset = 0;
  const circles = entries
    .filter((entry) => entry.count > 0)
    .map((entry) => {
      const percent = total ? (entry.count / total) * 100 : 0;
      const html = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${STATUS_COLORS[entry.key]}" stroke-width="5" stroke-dasharray="${Math.max(percent - 0.6, 0.6)} ${100 - Math.max(percent - 0.6, 0.6)}" stroke-dashoffset="${-offset}" transform="rotate(-90 21 21)" />`;
      offset += percent;
      return html;
    })
    .join('');
  return `
    <div class="status-panel-body">
      <div class="donut-wrap">
        <svg viewBox="0 0 42 42" class="donut-svg" role="img" aria-label="订单状态分布">
          <circle cx="21" cy="21" r="15.9155" fill="none" stroke="rgba(29,42,35,.07)" stroke-width="5" />
          ${circles}
        </svg>
        <div class="donut-center"><strong>${total}</strong><span>全部订单</span></div>
      </div>
      <div class="status-legend">
        ${entries
          .map(
            (entry) => `
              <div class="status-legend-item">
                <span class="legend-dot" style="background:${STATUS_COLORS[entry.key]}"></span>
                <span class="legend-label">${entry.label}</span>
                <strong>${entry.count}</strong>
                <span class="legend-pct">${total ? Math.round((entry.count / total) * 100) : 0}%</span>
              </div>
            `
          )
          .join('')}
      </div>
    </div>
  `;
}

function recentOrdersMarkup(orders) {
  if (!orders.length) return emptyState({ iconName: 'receipt', title: '还没有订单', text: '新订单会出现在这里。' });
  return `
    <div class="recent-order-list">
      ${orders
        .map(
          (order) => `
            <button class="recent-order-row" type="button" data-recent-order="${order.id}">
              <span class="recent-order-customer">
                ${avatar(order.userName, 'sm')}
                <span>
                  <strong>${esc(order.userName)}</strong>
                  <small>#${esc(order.orderNo.slice(-8))} · ${formatDateTime(order.createdAt)}</small>
                </span>
              </span>
              <span class="recent-order-items">${esc(order.items.slice(0, 2).map((item) => item.dishName).join('、'))}${order.items.length > 2 ? ' 等' : ''}</span>
              <span class="recent-order-amount">${formatMoney(order.totalCents)}</span>
              ${statusPill(order.status)}
              <span class="recent-order-arrow">${icon('chevronRight')}</span>
            </button>
          `
        )
        .join('')}
    </div>
  `;
}

function topDishesMarkup(dishes) {
  if (!dishes.length) {
    return emptyState({ iconName: 'chef', title: '还没有热销数据', text: '产生订单后，这里会展示最受欢迎的菜品。' });
  }
  const max = Math.max(...dishes.map((dish) => dish.quantity), 1);
  return `
    <div class="top-dish-list">
      ${dishes
        .map(
          (dish, index) => `
            <div class="top-dish-row">
              <span class="top-dish-rank ${index === 0 ? 'is-first' : ''}">${String(index + 1).padStart(2, '0')}</span>
              <img class="top-dish-img" src="${esc(dish.image || '/assets/dish-placeholder.svg')}" alt="${esc(dish.name)}" />
              <div class="top-dish-copy">
                <div><strong>${esc(dish.name)}</strong><span>${esc(dish.category)}</span></div>
                <div class="top-dish-bar"><span style="width:${(dish.quantity / max) * 100}%"></span></div>
              </div>
              <span class="top-dish-count">${dish.quantity}<small> 份</small></span>
            </div>
          `
        )
        .join('')}
    </div>
  `;
}

export async function renderAdminDashboard(root) {
  document.title = '经营概览 · 食光里';
  root.innerHTML = pageLoading('正在汇总今天的经营数据…');

  async function load(refreshButton = null) {
    if (refreshButton) setButtonLoading(refreshButton, true, '刷新中');
    try {
      const data = await api.get('/api/admin/dashboard');
      paint(data);
    } catch (error) {
      root.innerHTML = emptyState({
        iconName: 'alert',
        title: '经营数据暂时没有加载出来',
        text: error.message,
        action: '<button class="btn btn-dark btn-sm" type="button" data-dashboard-retry>重新加载</button>'
      });
      root.querySelector('[data-dashboard-retry]')?.addEventListener('click', () => load());
    }
  }

  function paint(data) {
    const stats = data.stats;
    const weekRevenue = data.weekly.reduce((sum, day) => sum + day.revenue, 0);
    root.innerHTML = `
      <section class="admin-greeting">
        <div class="admin-greeting-copy">
          <span class="eyebrow">DAILY OVERVIEW · 今日经营</span>
          <h2>${greeting()}，${esc(state.user.name)}。<span>今天也一起把饭做好。</span></h2>
          <p>${todayLabel()} · 门店营业中${stats.pendingOrders ? `，还有 <strong>${stats.pendingOrders} 笔订单</strong>等待处理` : '，所有订单都已妥善处理'}。</p>
        </div>
        <div class="admin-greeting-actions">
          <button class="btn btn-soft btn-sm" type="button" data-dashboard-refresh>${icon('refresh')} 刷新数据</button>
          <a class="btn btn-dark btn-sm" href="#/admin/dishes">${icon('plus')} 新增菜品</a>
        </div>
      </section>

      ${statsMarkup(stats)}

      <div class="dashboard-grid">
        <section class="dashboard-panel chart-panel">
          <header class="panel-head">
            <div>
              <span class="panel-kicker">REVENUE · 营业走势</span>
              <h3>最近 7 天营业额</h3>
            </div>
            <div class="chart-total">
              <span>近 7 天合计</span>
              <strong>${formatMoney(weekRevenue)}</strong>
            </div>
          </header>
          <div class="panel-body">${chartMarkup(data.weekly)}</div>
        </section>

        <section class="dashboard-panel status-panel">
          <header class="panel-head">
            <div>
              <span class="panel-kicker">ORDER STATUS · 订单状态</span>
              <h3>订单流转一览</h3>
            </div>
            <span class="panel-head-icon">${icon('chart')}</span>
          </header>
          <div class="panel-body">${statusPanelMarkup(data.statusCounts)}</div>
        </section>
      </div>

      <div class="dashboard-grid dashboard-grid-lower">
        <section class="dashboard-panel recent-panel">
          <header class="panel-head">
            <div>
              <span class="panel-kicker">RECENT ORDERS · 最新动态</span>
              <h3>最近订单</h3>
            </div>
            <a class="panel-link" href="#/admin/orders">查看全部 ${icon('arrowRight')}</a>
          </header>
          <div class="panel-body panel-body-flush">${recentOrdersMarkup(data.recentOrders)}</div>
        </section>

        <section class="dashboard-panel top-panel">
          <header class="panel-head">
            <div>
              <span class="panel-kicker">POPULAR · 本月人气</span>
              <h3>热销菜品</h3>
            </div>
            <a class="panel-link" href="#/admin/dishes">菜品管理 ${icon('arrowRight')}</a>
          </header>
          <div class="panel-body panel-body-flush">${topDishesMarkup(data.topDishes)}</div>
        </section>
      </div>
    `;

    root.querySelector('[data-dashboard-refresh]')?.addEventListener('click', (event) => {
      load(event.currentTarget);
    });
    root.querySelectorAll('[data-recent-order]').forEach((button) => {
      button.addEventListener('click', () => {
        const order = data.recentOrders.find((entry) => entry.id === Number(button.dataset.recentOrder));
        if (!order) return;
        openAdminOrderDetail(order, {
          onUpdated: () => load(),
          onDeleted: () => load()
        });
      });
    });
  }

  await load();
}
