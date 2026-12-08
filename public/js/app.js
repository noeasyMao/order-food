import { api } from './api.js';
import { openCart } from './cart.js';
import { icon } from './icons.js';
import { updateCartBadges, renderShell, updateShellIdentity } from './shell.js';
import { clearUserState, loadCart, state } from './state.js';
import { confirmDialog, emptyState, toast } from './ui.js';
import { esc } from './utils.js';
import { renderAdminAdminsPage } from './views/admin-admins.js';
import { renderAdminDashboard } from './views/admin-dashboard.js';
import { renderAdminDishesPage } from './views/admin-dishes.js';
import { renderAdminOrdersPage } from './views/admin-orders.js';
import { renderAdminUsersPage } from './views/admin-users.js';
import { renderAuth } from './views/auth.js';
import { renderMenuPage } from './views/menu.js';
import { renderOrdersPage } from './views/orders.js';
import { renderProfilePage } from './views/profile.js';

const ROUTES = {
  '/menu': {
    key: 'menu',
    title: '今日菜单',
    eyebrow: 'ORDER FRESH',
    roles: ['user'],
    render: renderMenuPage
  },
  '/orders': {
    key: 'orders',
    title: '我的订单',
    eyebrow: 'MY ORDERS',
    roles: ['user'],
    render: renderOrdersPage
  },
  '/profile': {
    key: 'profile',
    title: '个人资料',
    eyebrow: 'MY ACCOUNT',
    roles: ['user', 'admin'],
    render: renderProfilePage
  },
  '/admin': {
    key: 'admin',
    title: '经营概览',
    eyebrow: 'DAILY OVERVIEW',
    roles: ['admin'],
    render: renderAdminDashboard
  },
  '/admin/dishes': {
    key: 'admin-dishes',
    title: '菜品管理',
    eyebrow: 'MENU MANAGEMENT',
    roles: ['admin'],
    render: renderAdminDishesPage
  },
  '/admin/orders': {
    key: 'admin-orders',
    title: '订单管理',
    eyebrow: 'ORDER MANAGEMENT',
    roles: ['admin'],
    render: renderAdminOrdersPage
  },
  '/admin/users': {
    key: 'admin-users',
    title: '用户管理',
    eyebrow: 'CUSTOMER MANAGEMENT',
    roles: ['admin'],
    render: renderAdminUsersPage
  },
  '/admin/admins': {
    key: 'admin-admins',
    title: '管理员',
    eyebrow: 'TEAM & ACCESS',
    roles: ['admin'],
    render: renderAdminAdminsPage
  }
};

const app = document.getElementById('app');
let routeSequence = 0;
let loggingOut = false;

function currentPath() {
  const raw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  return raw.split('?')[0] || '';
}

function defaultPathFor(account = state.user) {
  return account?.role === 'admin' ? '/admin' : '/menu';
}

function showRouteError(root, error) {
  root.innerHTML = emptyState({
    iconName: 'alert',
    title: '页面暂时没有响应',
    text: error?.message || '请稍后刷新页面再试一次。',
    action: '<button class="btn btn-dark btn-sm" type="button" data-route-retry>重新加载</button>'
  });
  root.querySelector('[data-route-retry]')?.addEventListener('click', () => handleRoute());
}

async function handleAuthenticated(account) {
  state.user = account;
  loadCart();
  updateCartBadges();
  toast(`欢迎回来，${account.name}`, 'success', account.role === 'admin' ? '管理后台已就绪' : '今天也要好好吃饭');
  const target = defaultPathFor(account);
  if (window.location.hash === `#${target}`) {
    await handleRoute();
  } else {
    window.location.hash = `#${target}`;
  }
}

async function handleRoute() {
  const sequence = ++routeSequence;
  const path = currentPath();

  if (!state.user) {
    if (path === '/register') {
      window.scrollTo(0, 0);
      renderAuth(app, { mode: 'register', onAuthenticated: handleAuthenticated });
      return;
    }
    if (path !== '/login') {
      window.history.replaceState(null, '', '#/login');
    }
    window.scrollTo(0, 0);
    renderAuth(app, { mode: 'login', onAuthenticated: handleAuthenticated });
    return;
  }

  if (!path || path === '/' || path === '/login' || path === '/register') {
    const target = defaultPathFor();
    window.history.replaceState(null, '', `#${target}`);
    return handleRoute();
  }

  const route = ROUTES[path];
  if (!route || !route.roles.includes(state.user.role)) {
    const target = defaultPathFor();
    window.history.replaceState(null, '', `#${target}`);
    return handleRoute();
  }

  window.scrollTo(0, 0);
  const content = renderShell(route);
  updateCartBadges();
  if (!content) return;

  try {
    await route.render(content);
    if (sequence !== routeSequence) return;
  } catch (error) {
    if (sequence !== routeSequence) return;
    console.error(error);
    showRouteError(content, error);
  }
}

async function logout() {
  if (loggingOut) return;
  loggingOut = true;
  const confirmed = await confirmDialog({
    title: '确认退出登录？',
    message: '退出后需要重新登录才能继续使用。',
    confirmText: '退出登录',
    cancelText: '继续使用',
    tone: 'neutral'
  });
  if (!confirmed) {
    loggingOut = false;
    return;
  }

  try {
    await api.post('/api/auth/logout', {});
  } catch {
    // A local logout still clears the current session state.
  }
  loggingOut = false;
  clearUserState();
  updateCartBadges();
  window.history.replaceState(null, '', '#/login');
  await handleRoute();
  toast('已安全退出登录', 'info', '下次见');
}

function handleGlobalClick(event) {
  const logoutButton = event.target.closest('[data-action="logout"]');
  if (logoutButton) {
    event.preventDefault();
    logout();
    return;
  }
  const cartButton = event.target.closest('[data-action="open-cart"]');
  if (cartButton) {
    event.preventDefault();
    openCart();
  }
}

function handleImageError(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  if (image.dataset.fallbackApplied === '1') return;
  image.dataset.fallbackApplied = '1';
  image.src = '/assets/dish-placeholder.svg';
}

function handleAuthExpired() {
  if (!state.user) return;
  clearUserState();
  updateCartBadges();
  window.history.replaceState(null, '', '#/login');
  renderAuth(app, { mode: 'login', onAuthenticated: handleAuthenticated });
  toast('登录状态已过期，请重新登录', 'info', '会话已结束');
}

window.addEventListener('hashchange', handleRoute);
window.addEventListener('app:auth-expired', handleAuthExpired);
window.addEventListener('cart:change', updateCartBadges);
document.addEventListener('click', handleGlobalClick);
document.addEventListener('error', handleImageError, true);
window.addEventListener('online', () => toast('网络已恢复', 'info'));

async function boot() {
  try {
    const result = await api.get('/api/auth/me');
    state.user = result.account;
    loadCart();
  } catch {
    state.user = null;
  }
  updateCartBadges();
  await handleRoute();
}

boot();
