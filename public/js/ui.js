import { icon } from './icons.js';
import { esc } from './utils.js';

const toastRoot = () => document.getElementById('toast-root');
const modalRoot = () => document.getElementById('modal-root');

const TOAST_TITLES = {
  success: '好了',
  error: '出了点小问题',
  info: '温馨提示'
};

const TOAST_ICONS = {
  success: 'checkCircle',
  error: 'alert',
  info: 'info'
};

export function toast(message, type = 'success', title = '') {
  const root = toastRoot();
  if (!root) return;
  const node = document.createElement('div');
  node.className = `toast toast-${type}`;
  node.setAttribute('role', type === 'error' ? 'alert' : 'status');
  node.innerHTML = `
    <span class="toast-icon">${icon(TOAST_ICONS[type] || 'info')}</span>
    <div class="toast-content">
      <strong>${esc(title || TOAST_TITLES[type] || '提示')}</strong>
      <span>${esc(message)}</span>
    </div>
    <button class="toast-close" type="button" aria-label="关闭提示">${icon('x')}</button>
  `;
  const remove = () => {
    if (!node.isConnected) return;
    node.classList.add('is-leaving');
    window.setTimeout(() => node.remove(), 250);
  };
  node.querySelector('.toast-close')?.addEventListener('click', remove);
  root.appendChild(node);
  while (root.children.length > 4) {
    root.firstElementChild?.remove();
  }
  window.setTimeout(remove, 3400);
}

const modalLayers = [];

function updateBodyLock() {
  document.body.classList.toggle('modal-open', modalLayers.length > 0);
}

export function openModal({
  title,
  subtitle = '',
  body = '',
  footer = '',
  size = 'md',
  className = '',
  onClose = null,
  closeOnBackdrop = true
}) {
  const root = modalRoot();
  if (!root) return null;
  const layer = document.createElement('div');
  layer.className = 'modal-layer';
  layer.dataset.stack = String(Math.min(modalLayers.length, 2));
  const sizeClass = ['sm', 'lg', 'xl'].includes(size) ? `modal-${size}` : '';
  const titleId = `modal-title-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  layer.innerHTML = `
    <div class="modal-backdrop" data-modal-backdrop></div>
    <section class="modal-panel ${sizeClass} ${className}" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
      <header class="modal-head">
        <div>
          <h2 id="${titleId}">${esc(title)}</h2>
          ${subtitle ? `<p>${esc(subtitle)}</p>` : ''}
        </div>
        <button class="modal-close" type="button" aria-label="关闭弹窗" data-modal-close>${icon('x')}</button>
      </header>
      <div class="modal-body"></div>
      ${footer ? '<footer class="modal-foot"></footer>' : ''}
    </section>
  `;
  const bodyEl = layer.querySelector('.modal-body');
  if (body instanceof Node) bodyEl.appendChild(body);
  else bodyEl.innerHTML = body;
  const footerEl = layer.querySelector('.modal-foot');
  if (footerEl) footerEl.innerHTML = footer;
  root.appendChild(layer);

  const previousFocus = document.activeElement;
  const entry = { layer, onClose, closed: false };
  modalLayers.push(entry);
  updateBodyLock();

  const close = () => {
    if (entry.closed) return;
    entry.closed = true;
    layer.remove();
    const index = modalLayers.indexOf(entry);
    if (index !== -1) modalLayers.splice(index, 1);
    updateBodyLock();
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
    if (typeof onClose === 'function') onClose();
  };

  layer.querySelector('[data-modal-close]')?.addEventListener('click', close);
  if (closeOnBackdrop) {
    layer.querySelector('[data-modal-backdrop]')?.addEventListener('click', close);
  }

  window.setTimeout(() => {
    const autofocus = layer.querySelector('[autofocus]');
    const focusable = layer.querySelector(
      'input:not([type="hidden"]), select, textarea, button:not([data-modal-close]), [href], [tabindex]:not([tabindex="-1"])'
    );
    (autofocus || focusable || layer.querySelector('[data-modal-close]'))?.focus({ preventScroll: true });
  }, 50);

  return { layer, close, body: bodyEl, footer: footerEl };
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || modalLayers.length === 0) return;
  const top = modalLayers[modalLayers.length - 1];
  if (top?.layer?.querySelector('[data-modal-backdrop]')) {
    event.preventDefault();
    top.layer.querySelector('[data-modal-close]')?.click();
  }
});

export function confirmDialog({
  title = '确认操作',
  message = '',
  confirmText = '确认',
  cancelText = '再想想',
  tone = 'danger'
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      modal.close();
      resolve(value);
    };
    const modal = openModal({
      title,
      size: 'sm',
      body: `
        <div class="confirm-body">
          <span class="confirm-icon ${tone === 'neutral' ? 'is-neutral' : ''}">${icon(tone === 'danger' ? 'alert' : 'info')}</span>
          <div class="confirm-copy">
            <h3>${esc(title)}</h3>
            <p>${esc(message)}</p>
          </div>
        </div>
      `,
      footer: `
        <button type="button" class="btn btn-ghost" data-confirm-cancel>${esc(cancelText)}</button>
        <button type="button" class="btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}" data-confirm-ok>${esc(confirmText)}</button>
      `,
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      }
    });
    modal.layer.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => finish(false));
    modal.layer.querySelector('[data-confirm-ok]')?.addEventListener('click', () => finish(true));
  });
}

export function setButtonLoading(button, loading, loadingText = '请稍候') {
  if (!button) return;
  if (loading) {
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.innerHTML = `<span class="spinner"></span><span>${esc(loadingText)}</span>`;
    button.disabled = true;
    button.classList.add('is-loading');
  } else {
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
    button.disabled = false;
    button.classList.remove('is-loading');
  }
}

export function emptyState({ iconName = 'bowl', title = '这里还是空的', text = '', action = '' } = {}) {
  return `
    <div class="empty-state">
      <div class="empty-illustration">${icon(iconName)}</div>
      <h3>${esc(title)}</h3>
      ${text ? `<p>${esc(text)}</p>` : ''}
      ${action}
    </div>
  `;
}

export function pageLoading(label = '正在准备…') {
  return `<div class="page-loading"><div class="page-loading-inner"><span class="spinner"></span><span>${esc(label)}</span></div></div>`;
}

export function skeletonGrid(count = 6) {
  return Array.from({ length: count }, () => '<div class="skeleton skeleton-card"></div>').join('');
}

export function inlineAlert(message, type = 'error') {
  if (!message) return '';
  return `<div class="form-alert">${icon(type === 'error' ? 'alert' : 'info')}<span>${esc(message)}</span></div>`;
}
