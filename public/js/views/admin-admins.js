import { api } from '../api.js';
import { icon } from '../icons.js';
import { updateShellIdentity } from '../shell.js';
import { state } from '../state.js';
import {
  confirmDialog,
  emptyState,
  inlineAlert,
  openModal,
  pageLoading,
  setButtonLoading,
  toast
} from '../ui.js';
import { avatar, esc, formatDate, relativeTime } from '../utils.js';

function pageHeadMarkup(admins) {
  return `
    <div class="admin-page-head">
      <div>
        <span class="eyebrow">TEAM & ACCESS · 管理团队</span>
        <h2>一起把这家小店照顾好</h2>
        <p>维护管理员账号与联系方式，合理分配后台管理权限。</p>
      </div>
      <div class="admin-page-actions">
        <span class="admin-page-stat"><strong>${admins.length}</strong> 位管理员</span>
        <button class="btn btn-dark btn-sm" type="button" data-add-admin>${icon('userPlus')} 新增管理员</button>
      </div>
    </div>
    <div class="admin-access-card">
      <div class="admin-access-icon">${icon('shield')}</div>
      <div>
        <strong>管理员拥有完整后台权限</strong>
        <p>可以维护菜品、处理订单、管理用户与其他管理员。请只将账号授予可信赖的伙伴，并定期更新密码。</p>
      </div>
      <span class="admin-access-badge">SECURE ACCESS</span>
    </div>
  `;
}

function rowsMarkup(admins) {
  if (!admins.length) {
    return `<div class="table-empty">${emptyState({
      iconName: 'shield',
      title: '还没有管理员',
      text: '至少需要保留一名管理员来维护系统。'
    })}</div>`;
  }
  return `
    <table class="data-table admin-table">
      <thead>
        <tr>
          <th>管理员</th>
          <th>联系手机</th>
          <th>身份</th>
          <th>加入时间</th>
          <th class="align-right">操作</th>
        </tr>
      </thead>
      <tbody>
        ${admins
          .map(
            (admin) => `
              <tr>
                <td>
                  <div class="table-user-cell">
                    ${avatar(admin.name, '', admin.avatar)}
                    <div>
                      <strong>${esc(admin.name)} ${admin.id === state.user.id ? '<span class="current-account-badge">当前账号</span>' : ''}</strong>
                      <span>@${esc(admin.username)} · #${String(admin.id).padStart(4, '0')}</span>
                    </div>
                  </div>
                </td>
                <td><span class="table-mono">${esc(admin.phone)}</span></td>
                <td><span class="admin-role-badge">${icon('shield')} 管理员</span></td>
                <td>
                  <div class="order-time-cell">
                    <strong>${formatDate(admin.createdAt, true)}</strong>
                    <span>${relativeTime(admin.createdAt)}</span>
                  </div>
                </td>
                <td>
                  <div class="table-actions">
                    <button class="table-action" type="button" data-edit-admin="${admin.id}" title="编辑管理员" aria-label="编辑${esc(admin.name)}">${icon('edit')}</button>
                    <button class="table-action is-danger" type="button" data-delete-admin="${admin.id}" title="${admin.id === state.user.id ? '不能删除当前登录账号' : '删除管理员'}" aria-label="删除${esc(admin.name)}" ${admin.id === state.user.id || admins.length <= 1 ? 'disabled' : ''}>${icon('trash')}</button>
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

function adminFormMarkup(admin = null) {
  const editing = Boolean(admin);
  return `
    <form id="admin-form" class="admin-account-form" novalidate>
      <div class="form-alert" id="admin-form-error" role="alert"></div>
      <div class="form-grid">
        <div class="field">
          <label for="admin-name">姓名</label>
          <div class="input-shell">
            ${icon('user')}
            <input class="text-input" id="admin-name" name="name" type="text" maxlength="20" value="${esc(admin?.name || '')}" placeholder="例如：苏禾" required />
          </div>
        </div>
        <div class="field">
          <label for="admin-phone">联系手机</label>
          <div class="input-shell">
            ${icon('phone')}
            <input class="text-input" id="admin-phone" name="phone" type="tel" inputmode="numeric" maxlength="11" value="${esc(admin?.phone || '')}" placeholder="用于内部联系" required />
          </div>
        </div>
        <div class="field form-span-2">
          <label for="admin-username">登录用户名</label>
          <div class="input-shell">
            ${icon('shield')}
            <input class="text-input" id="admin-username" name="username" type="text" maxlength="24" value="${esc(admin?.username || '')}" placeholder="3-24 位字母、数字或下划线" autocomplete="off" required />
          </div>
          <span class="field-hint">用户名仅支持字母、数字和下划线，不能与已有账号重复。</span>
        </div>
        <div class="field form-span-2">
          <label for="admin-password">${editing ? '重置密码' : '登录密码'}${editing ? '<span class="text-muted" style="font-weight:500">（留空则不修改）</span>' : ''}</label>
          <div class="input-shell has-action">
            ${icon('lock')}
            <input class="text-input" id="admin-password" name="password" type="password" minlength="6" autocomplete="new-password" placeholder="${editing ? '如需修改，请输入至少 6 位新密码' : '至少 6 个字符'}" ${editing ? '' : 'required'} />
            <button class="input-action" type="button" data-admin-password-toggle aria-label="显示密码">${icon('eye')}</button>
          </div>
        </div>
      </div>
      <div class="admin-form-note">
        ${icon('info')}
        <span>新增管理员后，对方即可使用该用户名与密码登录后台。系统始终至少保留一名管理员。</span>
      </div>
    </form>
  `;
}

function openAdminEditor(admin, onSaved) {
  const editing = Boolean(admin);
  const modal = openModal({
    title: editing ? '编辑管理员' : '新增管理员',
    subtitle: editing ? `正在编辑 @${admin.username}` : '为店铺添加一位可信赖的管理伙伴',
    size: 'md',
    body: adminFormMarkup(admin),
    footer: `
      <button class="btn btn-ghost btn-sm" type="button" data-admin-cancel>取消</button>
      <button class="btn btn-primary btn-sm" type="submit" form="admin-form" data-admin-save>${icon('check')} ${editing ? '保存修改' : '创建管理员'}</button>
    `
  });
  const form = modal.layer.querySelector('#admin-form');
  const errorBox = modal.layer.querySelector('#admin-form-error');
  const save = modal.layer.querySelector('[data-admin-save]');
  const passwordInput = modal.layer.querySelector('#admin-password');
  modal.layer.querySelector('[data-admin-cancel]')?.addEventListener('click', modal.close);
  modal.layer.querySelector('[data-admin-password-toggle]')?.addEventListener('click', (event) => {
    const button = event.currentTarget;
    const show = passwordInput.type === 'password';
    passwordInput.type = show ? 'text' : 'password';
    button.innerHTML = icon(show ? 'eyeOff' : 'eye');
    button.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.innerHTML = '';
    const data = new FormData(form);
    const payload = {
      name: String(data.get('name') || '').trim(),
      phone: String(data.get('phone') || '').trim(),
      username: String(data.get('username') || '').trim(),
      password: String(data.get('password') || '')
    };
    if (!payload.name) {
      errorBox.innerHTML = inlineAlert('请填写管理员姓名');
      return;
    }
    if (!/^1[3-9]\d{9}$/.test(payload.phone.replace(/[\s-]/g, ''))) {
      errorBox.innerHTML = inlineAlert('请输入有效的 11 位手机号');
      return;
    }
    if (!/^[A-Za-z0-9_]{3,24}$/.test(payload.username)) {
      errorBox.innerHTML = inlineAlert('用户名需为 3-24 位字母、数字或下划线');
      return;
    }
    if (!editing && payload.password.length < 6) {
      errorBox.innerHTML = inlineAlert('请设置至少 6 位的登录密码');
      return;
    }
    if (editing && payload.password && payload.password.length < 6) {
      errorBox.innerHTML = inlineAlert('新密码至少需要 6 个字符');
      return;
    }
    setButtonLoading(save, true, '正在保存…');
    try {
      const result = editing
        ? await api.put(`/api/admin/admins/${admin.id}`, payload)
        : await api.post('/api/admin/admins', payload);
      if (editing && result.account.id === state.user.id) {
        state.user = result.account;
        updateShellIdentity(result.account);
      }
      modal.close();
      toast(editing ? '管理员信息已更新' : '新管理员已创建', 'success');
      onSaved?.();
    } catch (error) {
      setButtonLoading(save, false);
      errorBox.innerHTML = inlineAlert(error.message);
      errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
}

export async function renderAdminAdminsPage(root) {
  document.title = '管理员 · 食光里';
  root.innerHTML = pageLoading('正在读取管理团队…');
  let admins = [];

  async function load() {
    try {
      const result = await api.get('/api/admin/admins');
      admins = result.admins;
      paint();
    } catch (error) {
      root.innerHTML = `<div class="form-alert">${icon('alert')}<span>${esc(error.message)}</span></div>`;
    }
  }

  function paint() {
    root.innerHTML = `
      ${pageHeadMarkup(admins)}
      <div class="admin-table-shell">
        <div class="table-card">
          <div class="table-card-head">
            <span>管理员列表 · ${admins.length} 位</span>
            <span class="table-card-hint">${icon('lock')} 账号信息仅管理员可见</span>
          </div>
          <div class="table-wrap">${rowsMarkup(admins)}</div>
        </div>
      </div>
    `;

    root.querySelector('[data-add-admin]')?.addEventListener('click', () => openAdminEditor(null, load));
    root.querySelectorAll('[data-edit-admin]').forEach((button) => {
      button.addEventListener('click', () => {
        const admin = admins.find((entry) => entry.id === Number(button.dataset.editAdmin));
        if (admin) openAdminEditor(admin, load);
      });
    });
    root.querySelectorAll('[data-delete-admin]').forEach((button) => {
      button.addEventListener('click', async () => {
        const admin = admins.find((entry) => entry.id === Number(button.dataset.deleteAdmin));
        if (!admin) return;
        const confirmed = await confirmDialog({
          title: '删除这位管理员？',
          message: `「${admin.name}」将失去后台所有权限，且无法再使用该账号登录。`,
          confirmText: '确认删除',
          tone: 'danger'
        });
        if (!confirmed) return;
        try {
          await api.delete(`/api/admin/admins/${admin.id}`);
          toast('管理员已删除', 'success');
          await load();
        } catch (error) {
          toast(error.message, 'error');
        }
      });
    });
  }

  await load();
}
