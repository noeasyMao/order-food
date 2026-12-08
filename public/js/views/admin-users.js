import { api } from '../api.js';
import { icon } from '../icons.js';
import {
  confirmDialog,
  emptyState,
  openModal,
  pageLoading,
  toast
} from '../ui.js';
import {
  avatar,
  esc,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  relativeTime
} from '../utils.js';

function pageHeadMarkup(users) {
  const withOrders = users.filter((user) => user.orderCount > 0).length;
  const active = users.filter((user) => user.activeOrders > 0).length;
  const totalSpent = users.reduce((sum, user) => sum + user.totalSpentCents, 0);
  return `
    <div class="admin-page-head">
      <div>
        <span class="eyebrow">CUSTOMER MANAGEMENT · 食客档案</span>
        <h2>每一位食客，都值得记住</h2>
        <p>查看用户资料与消费记录，维护干净、有序的用户信息。</p>
      </div>
      <div class="admin-page-actions">
        <span class="admin-page-stat"><strong>${users.length}</strong> 位注册用户</span>
      </div>
    </div>
    <div class="admin-mini-stats">
      <div class="mini-stat">
        <span class="mini-stat-icon">${icon('users')}</span>
        <div><span>注册用户</span><strong>${users.length}</strong></div>
      </div>
      <div class="mini-stat">
        <span class="mini-stat-icon is-green">${icon('receipt')}</span>
        <div><span>下过单的食客</span><strong>${withOrders}</strong></div>
      </div>
      <div class="mini-stat">
        <span class="mini-stat-icon is-warm">${icon('clock')}</span>
        <div><span>有进行中订单</span><strong>${active}</strong></div>
      </div>
      <div class="mini-stat">
        <span class="mini-stat-icon is-sand">${icon('wallet')}</span>
        <div><span>用户累计消费</span><strong>${formatMoney(totalSpent)}</strong></div>
      </div>
    </div>
  `;
}

function rowsMarkup(users) {
  if (!users.length) {
    return `<div class="table-empty">${emptyState({
      iconName: 'users',
      title: '没有找到用户',
      text: '换一个关键词试试，或等待新的食客注册。'
    })}</div>`;
  }
  return `
    <table class="data-table user-table">
      <thead>
        <tr>
          <th>用户</th>
          <th>联系方式</th>
          <th>默认收货地址</th>
          <th>订单</th>
          <th>累计消费</th>
          <th>注册时间</th>
          <th class="align-right">操作</th>
        </tr>
      </thead>
      <tbody>
        ${users
          .map(
            (user) => `
              <tr data-user-row="${user.id}">
                <td>
                  <div class="table-user-cell">
                    ${avatar(user.name, '', user.avatar)}
                    <div>
                      <strong>${esc(user.name)}</strong>
                      <span>@${esc(user.username)} · #${String(user.id).padStart(4, '0')}</span>
                    </div>
                  </div>
                </td>
                <td><span class="table-mono">${esc(user.phone)}</span></td>
                <td><span class="table-address" title="${esc(user.address)}">${esc(user.address || '暂未填写')}</span></td>
                <td>
                  <div class="order-count-cell">
                    <strong>${user.orderCount}</strong>
                    <span>${user.activeOrders ? `${user.activeOrders} 笔进行中` : '笔订单'}</span>
                  </div>
                </td>
                <td><strong class="table-price">${formatMoney(user.totalSpentCents)}</strong></td>
                <td>
                  <div class="order-time-cell">
                    <strong>${formatDate(user.createdAt, true)}</strong>
                    <span>${relativeTime(user.createdAt)}</span>
                  </div>
                </td>
                <td>
                  <div class="table-actions">
                    <button class="table-action" type="button" data-view-user="${user.id}" title="查看用户" aria-label="查看${esc(user.name)}">${icon('eye')}</button>
                    <button class="table-action is-danger" type="button" data-delete-user="${user.id}" title="删除用户" aria-label="删除${esc(user.name)}">${icon('trash')}</button>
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

function userDetailMarkup(user) {
  return `
    <div class="user-detail-hero">
      ${avatar(user.name, 'lg')}
      <div>
        <span class="eyebrow">CUSTOMER PROFILE</span>
        <h3>${esc(user.name)}</h3>
        <p>@${esc(user.username)} · 注册于 ${formatDate(user.createdAt, true)}</p>
      </div>
      <span class="user-status-pill"><span></span>正常用户</span>
    </div>
    <div class="user-stat-grid">
      <div><span>累计订单</span><strong>${user.orderCount}<small> 笔</small></strong></div>
      <div><span>累计消费</span><strong>${formatMoney(user.totalSpentCents)}</strong></div>
      <div><span>进行中</span><strong>${user.activeOrders}<small> 笔</small></strong></div>
    </div>
    <div class="detail-info-grid user-info-grid">
      <div class="detail-info-item"><span>${icon('phone')} 联系电话</span><strong>${esc(user.phone)}</strong></div>
      <div class="detail-info-item"><span>${icon('calendar')} 最近下单</span><strong>${user.lastOrderAt ? formatDateTime(user.lastOrderAt) : '还没有下过单'}</strong></div>
      <div class="detail-info-item is-wide"><span>${icon('mapPin')} 默认收货地址</span><strong>${esc(user.address || '暂未填写收货地址')}</strong></div>
      <div class="detail-info-item"><span>${icon('user')} 用户名</span><strong>@${esc(user.username)}</strong></div>
      <div class="detail-info-item"><span>${icon('shield')} 账号角色</span><strong>普通用户</strong></div>
    </div>
    <div class="admin-warning-note">${icon('alert')} 删除用户后，其历史订单会保留并记录下单人姓名，但该账号将无法再登录。</div>
  `;
}

function openUserDetail(user, onDeleted) {
  const modal = openModal({
    title: '用户详情',
    subtitle: `${user.name} · @${user.username}`,
    size: 'lg',
    body: userDetailMarkup(user),
    footer: `
      <button class="btn btn-danger-soft btn-sm" type="button" data-user-delete>${icon('trash')} 删除该用户</button>
      <div class="modal-foot-actions"><button class="btn btn-ghost btn-sm" type="button" data-user-close>关闭</button></div>
    `
  });
  modal.layer.querySelector('[data-user-close]')?.addEventListener('click', modal.close);
  modal.layer.querySelector('[data-user-delete]')?.addEventListener('click', async () => {
    const confirmed = await confirmDialog({
      title: '删除这位用户？',
      message: `「${user.name}」的账号将被永久删除，无法再登录。历史订单会保留。`,
      confirmText: '确认删除',
      tone: 'danger'
    });
    if (!confirmed) return;
    try {
      await api.delete(`/api/admin/users/${user.id}`);
      modal.close();
      toast('用户已删除', 'success');
      onDeleted?.();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

async function deleteUser(user, onDeleted) {
  const confirmed = await confirmDialog({
    title: '删除这位用户？',
    message: `「${user.name}」将无法再登录，历史订单仍会保留在下单记录中。`,
    confirmText: '删除用户',
    tone: 'danger'
  });
  if (!confirmed) return;
  try {
    await api.delete(`/api/admin/users/${user.id}`);
    toast('用户已删除', 'success');
    onDeleted?.();
  } catch (error) {
    toast(error.message, 'error');
  }
}

export async function renderAdminUsersPage(root) {
  document.title = '用户管理 · 食光里';
  root.innerHTML = pageLoading('正在整理食客档案…');
  let users = [];
  let query = '';
  let orderFilter = 'all';

  async function load() {
    try {
      const result = await api.get('/api/admin/users');
      users = result.users;
      paint();
    } catch (error) {
      root.innerHTML = `<div class="form-alert">${icon('alert')}<span>${esc(error.message)}</span></div>`;
    }
  }

  function filteredUsers() {
    const needle = query.trim().toLowerCase();
    return users.filter((user) => {
      if (orderFilter === 'ordered' && !user.orderCount) return false;
      if (orderFilter === 'active' && !user.activeOrders) return false;
      if (!needle) return true;
      return [user.name, user.username, user.phone, user.address].join(' ').toLowerCase().includes(needle);
    });
  }

  function paint() {
    root.innerHTML = `
      ${pageHeadMarkup(users)}
      <div class="admin-table-shell">
        <div class="admin-toolbar">
          <div class="admin-toolbar-main">
            <div class="input-shell admin-search">
              ${icon('search')}
              <input class="text-input" id="admin-user-search" type="search" placeholder="搜索姓名、用户名、手机号或地址…" aria-label="搜索用户" />
            </div>
            <select class="select-input admin-filter-select" id="admin-user-filter" aria-label="按下单情况筛选">
              <option value="all">全部用户</option>
              <option value="ordered">下过单</option>
              <option value="active">有进行中订单</option>
            </select>
          </div>
          <button class="btn btn-soft btn-sm" type="button" data-users-refresh>${icon('refresh')} 刷新</button>
        </div>
        <div class="table-card">
          <div class="table-card-head">
            <span data-user-result-count>共 ${users.length} 位用户</span>
            <span class="table-card-hint">${icon('shield')} 用户资料仅管理员可见</span>
          </div>
          <div class="table-wrap" data-user-table>${rowsMarkup(filteredUsers())}</div>
        </div>
      </div>
    `;

    root.querySelector('#admin-user-search')?.addEventListener('input', (event) => {
      query = event.target.value;
      renderTable();
    });
    root.querySelector('#admin-user-filter')?.addEventListener('change', (event) => {
      orderFilter = event.target.value;
      renderTable();
    });
    root.querySelector('[data-users-refresh]')?.addEventListener('click', (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      button.innerHTML = '<span class="spinner"></span> 刷新中';
      load().finally(() => {
        if (button.isConnected) {
          button.disabled = false;
          button.innerHTML = `${icon('refresh')} 刷新`;
        }
      });
    });
    renderTable();
  }

  function renderTable() {
    const table = root.querySelector('[data-user-table]');
    if (!table) return;
    const list = filteredUsers();
    table.innerHTML = rowsMarkup(list);
    const count = root.querySelector('[data-user-result-count]');
    if (count) count.textContent = `显示 ${list.length} 位 · 共 ${users.length} 位用户`;
    bindTableEvents();
  }

  function bindTableEvents() {
    root.querySelectorAll('[data-view-user]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const user = users.find((entry) => entry.id === Number(button.dataset.viewUser));
        if (user) openUserDetail(user, () => load());
      });
    });
    root.querySelectorAll('[data-delete-user]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const user = users.find((entry) => entry.id === Number(button.dataset.deleteUser));
        if (user) deleteUser(user, () => load());
      });
    });
    root.querySelectorAll('[data-user-row]').forEach((row) => {
      row.addEventListener('click', (event) => {
        if (event.target.closest('button')) return;
        const user = users.find((entry) => entry.id === Number(row.dataset.userRow));
        if (user) openUserDetail(user, () => load());
      });
    });
  }

  await load();
}
