const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}

export function formatMoney(cents) {
  const amount = Number(cents || 0) / 100;
  if (Number.isInteger(amount)) return `¥${amount.toLocaleString('zh-CN')}`;
  return `¥${amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatMoneyPlain(cents) {
  return (Number(cents || 0) / 100).toFixed(2);
}

export function shortMoney(cents) {
  const amount = Number(cents || 0) / 100;
  if (amount >= 10000) return `¥${(amount / 10000).toFixed(1)}w`;
  if (amount >= 1000) return `¥${(amount / 1000).toFixed(1)}k`;
  return `¥${Math.round(amount)}`;
}

export function formatNumber(value) {
  return Number(value || 0).toLocaleString('zh-CN');
}

export function pad2(value) {
  return String(value).padStart(2, '0');
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getMonth() + 1}月${date.getDate()}日 ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function formatDate(iso, withYear = false) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const base = `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  return withYear ? base : `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatDateInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatCompactDate(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())}`;
}

export function relativeTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return '刚刚';
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  if (diff < 30 * day) return `${Math.floor(diff / day)} 天前`;
  if (diff < 365 * day) return `${Math.floor(diff / (30 * day))} 个月前`;
  return `${Math.floor(diff / (365 * day))} 年前`;
}

export function todayLabel(date = new Date()) {
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return `${date.getMonth() + 1}月${date.getDate()}日 · ${weekdays[date.getDay()]}`;
}

export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 6) return '夜深了';
  if (hour < 11) return '早上好';
  if (hour < 13) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

export const STATUS_META = {
  pending: { label: '待接单', hint: '厨房正在确认订单' },
  preparing: { label: '制作中', hint: '灶火正旺，请稍候' },
  delivering: { label: '配送中', hint: '骑手正带着香气赶来' },
  completed: { label: '已完成', hint: '希望这一餐让你满意' },
  cancelled: { label: '已取消', hint: '订单已取消' }
};

export function statusMeta(status) {
  return STATUS_META[status] || { label: status, hint: '' };
}

export function statusPill(status, customLabel = '') {
  const meta = statusMeta(status);
  return `<span class="status-pill status-${esc(status)}">${esc(customLabel || meta.label)}</span>`;
}

export function avatarTone(name) {
  const text = String(name || '?');
  let total = 0;
  for (let index = 0; index < text.length; index += 1) {
    total += text.charCodeAt(index);
  }
  return (total % 6) + 1;
}

export function avatarText(name) {
  const text = String(name || '?').trim();
  if (!text) return '?';
  if (/[\u3400-\u9fff]/.test(text)) return text.slice(-1);
  const pieces = text.split(/\s+/).filter(Boolean);
  if (pieces.length > 1) return (pieces[0][0] + pieces[1][0]).toUpperCase();
  return text.slice(0, 2).toUpperCase();
}

const AVATAR_PRESET_GLYPHS = {
  'preset:ramen': '🍜',
  'preset:cat': '🐱',
  'preset:plant': '🌿',
  'preset:panda': '🐼',
  'preset:fox': '🦊',
  'preset:star': '⭐',
  'preset:bear': '🐻',
  'preset:flower': '🌼'
};

export function avatar(name, size = '', avatarValue = '') {
  const sizeClass = size ? `avatar-${size}` : '';
  const imageUrl = /^\/uploads\/avatars\/\d+-[A-Za-z0-9_-]+\.(?:jpg|png|webp)$/.test(avatarValue)
    ? avatarValue
    : /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(avatarValue)
      ? avatarValue
      : '';
  const content = imageUrl
    ? `<img class="avatar-image" src="${esc(imageUrl)}" alt="" />`
    : esc(AVATAR_PRESET_GLYPHS[avatarValue] || avatarText(name));
  return `<span class="avatar av-${avatarTone(name)} ${sizeClass}" aria-hidden="true">${content}</span>`;
}

export function roleLabel(role) {
  return role === 'admin' ? '管理员' : '普通用户';
}

export function pluralItems(count) {
  return `${count} 件商品`;
}

export function escapeAttribute(value) {
  return esc(value);
}

export function debounce(fn, wait = 200) {
  let timer = null;
  return function debounced(...args) {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn.apply(this, args), wait);
  };
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function orderStatusSteps() {
  return [
    { status: 'pending', label: '已下单' },
    { status: 'preparing', label: '制作中' },
    { status: 'delivering', label: '配送中' },
    { status: 'completed', label: '已完成' }
  ];
}

export function getImageUrl(image) {
  return image || '/assets/dish-placeholder.svg';
}
