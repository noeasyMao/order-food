import { icon } from './icons.js';
import { state } from './state.js';
import { avatar, esc, roleLabel, todayLabel } from './utils.js';

export const USER_NAV = [
  { key: 'menu', path: '/menu', label: '今日菜单', icon: 'bowl', hint: 'Fresh today' },
  { key: 'orders', path: '/orders', label: '我的订单', icon: 'receipt', hint: 'My orders' },
  { key: 'profile', path: '/profile', label: '个人资料', icon: 'user', hint: 'My profile' }
];

export const ADMIN_NAV = [
  { key: 'admin', path: '/admin', label: '经营概览', icon: 'grid', hint: 'Overview' },
  { key: 'admin-dishes', path: '/admin/dishes', label: '菜品管理', icon: 'chef', hint: 'Menu' },
  { key: 'admin-orders', path: '/admin/orders', label: '订单管理', icon: 'receipt', hint: 'Orders' },
  { key: 'admin-users', path: '/admin/users', label: '用户管理', icon: 'users', hint: 'Customers' },
  { key: 'admin-admins', path: '/admin/admins', label: '管理员', icon: 'shield', hint: 'Team' }
];

function navMarkup(items, currentKey) {
  return items
    .map(
      (item) => `
        <a class="nav-link ${item.key === currentKey ? 'is-active' : ''}" href="#${item.path}" ${item.key === currentKey ? 'aria-current="page"' : ''}>
          <span class="nav-icon">${icon(item.icon)}</span>
          <span class="nav-copy">
            <span class="nav-label">${esc(item.label)}</span>
            <span class="nav-hint">${esc(item.hint)}</span>
          </span>
          <span class="nav-chevron">${icon('chevronRight')}</span>
        </a>
      `
    )
    .join('');
}

export function renderShell(route) {
  const app = document.getElementById('app');
  const user = state.user;
  const isAdmin = user.role === 'admin';
  const navItems = isAdmin ? ADMIN_NAV : USER_NAV;
  const currentKey = route.key;
  const adminMode = isAdmin;

  document.title = `${route.title} · 食光里`;
  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar" id="app-sidebar" aria-label="主导航">
        <div class="sidebar-top">
          <a class="sidebar-brand" href="#${isAdmin ? '/admin' : '/menu'}">
            <span class="sidebar-brand-mark">${icon('bowl')}</span>
            <span>
              <span class="sidebar-brand-name">食光里</span>
              <span class="sidebar-brand-sub">SHIGUANGLI KITCHEN</span>
            </span>
          </a>
          <button class="sidebar-close" type="button" data-nav-close aria-label="关闭导航">${icon('x')}</button>
        </div>

        <div class="sidebar-role">
          <span class="role-dot"></span>
          <span>${isAdmin ? '后台管理端' : '食客点餐端'}</span>
          <span class="role-cn">${isAdmin ? 'MANAGEMENT' : 'ORDERING'}</span>
        </div>

        <nav class="sidebar-nav">
          <span class="nav-group-label">${isAdmin ? '工作台' : '我的食光'}</span>
          <div class="nav-list">${navMarkup(navItems, currentKey)}</div>
        </nav>

        <div class="sidebar-quote">
          <span class="sidebar-quote-mark">“</span>
          <p>${isAdmin ? '让每一份期待，都被认真接住。' : '认真吃饭，是生活最温柔的秩序。'}</p>
          <span>食光里 · 每日手记</span>
        </div>

        <div class="sidebar-account">
          <a class="sidebar-user" href="#/profile" aria-label="查看个人资料">
            <span data-shell-avatar>${avatar(user.name, 'sm', user.avatar)}</span>
            <span class="sidebar-user-copy">
              <strong data-shell-name>${esc(user.name)}</strong>
              <small data-shell-role>${roleLabel(user.role)} · @${esc(user.username)}</small>
            </span>
            <span class="sidebar-user-arrow">${icon('chevronRight')}</span>
          </a>
          <button class="sidebar-logout" type="button" data-action="logout" aria-label="退出登录" title="退出登录">${icon('logout')}</button>
        </div>
      </aside>
      <button class="nav-scrim" type="button" data-nav-close aria-label="关闭导航"></button>

      <main class="app-main">
        <header class="topbar">
          <div class="topbar-leading">
            <button class="mobile-nav-toggle" type="button" data-nav-open aria-label="打开导航">${icon('menu')}</button>
            <a class="mobile-brand" href="#${isAdmin ? '/admin' : '/menu'}">
              <span class="mobile-brand-mark">${icon('bowl')}</span>
              <span>食光里</span>
            </a>
            <div class="topbar-heading">
              <span class="topbar-eyebrow">${esc(route.eyebrow || 'SHIGUANGLI')}</span>
              <h1>${esc(route.title)}</h1>
            </div>
          </div>
          <div class="topbar-actions">
            <div class="topbar-today">
              <span class="topbar-date-label">${esc(todayLabel())}</span>
              <span class="topbar-store"><span class="live-dot"></span>${adminMode ? '门店营业中' : '午间点餐时段'}</span>
            </div>
            ${
              isAdmin
                ? '<a class="admin-mode-pill" href="#/admin/users">' + icon('shield') + '管理员</a>'
                : `<button class="topbar-cart" type="button" data-action="open-cart" aria-label="打开餐袋">
                    ${icon('bag')}
                    <span class="topbar-cart-count" data-cart-count>${state.cart.reduce((sum, item) => sum + item.quantity, 0)}</span>
                  </button>`
            }
            <a class="topbar-user" href="#/profile">
              <span data-shell-avatar>${avatar(user.name, '', user.avatar)}</span>
              <span class="topbar-user-copy">
                <strong data-shell-name>${esc(user.name)}</strong>
                <small data-shell-role>${roleLabel(user.role)}</small>
              </span>
              <span class="topbar-user-chevron">${icon('chevronDown')}</span>
            </a>
          </div>
        </header>
        <div class="page-content" id="page-content"></div>
      </main>
    </div>
  `;

  const sidebar = app.querySelector('#app-sidebar');
  const openNav = () => {
    sidebar?.classList.add('is-open');
    document.body.classList.add('nav-open');
  };
  const closeNav = () => {
    sidebar?.classList.remove('is-open');
    document.body.classList.remove('nav-open');
  };
  app.querySelector('[data-nav-open]')?.addEventListener('click', openNav);
  app.querySelectorAll('[data-nav-close]').forEach((button) => button.addEventListener('click', closeNav));
  app.querySelectorAll('.nav-link, .sidebar-brand, .mobile-brand').forEach((link) => {
    link.addEventListener('click', closeNav);
  });
  return app.querySelector('#page-content');
}

export function updateShellIdentity(account) {
  if (!account) return;
  document.querySelectorAll('[data-shell-avatar]').forEach((node) => {
    node.innerHTML = avatar(account.name, node.closest('.sidebar-user') ? 'sm' : '', account.avatar);
  });
  document.querySelectorAll('[data-shell-name]').forEach((node) => {
    node.textContent = account.name;
  });
  document.querySelectorAll('[data-shell-role]').forEach((node) => {
    const isSidebar = node.tagName === 'SMALL' && node.textContent.includes('@');
    node.textContent = isSidebar
      ? `${roleLabel(account.role)} · @${account.username}`
      : roleLabel(account.role);
  });
}

export function updateCartBadges() {
  const count = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  document.querySelectorAll('[data-cart-count]').forEach((node) => {
    node.textContent = String(count);
    node.classList.toggle('is-empty', count === 0);
    node.classList.remove('is-bump');
    void node.offsetWidth;
    node.classList.add('is-bump');
  });
  document.querySelectorAll('[data-action="open-cart"]').forEach((button) => {
    button.setAttribute('aria-label', count ? `打开餐袋，共 ${count} 份` : '打开餐袋，当前为空');
  });
}

window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  document.getElementById('app-sidebar')?.classList.remove('is-open');
  document.body.classList.remove('nav-open');
});

window.addEventListener('resize', () => {
  if (window.innerWidth > 960) {
    document.getElementById('app-sidebar')?.classList.remove('is-open');
    document.body.classList.remove('nav-open');
  }
});
