import { api } from '../api.js';
import { icon } from '../icons.js';
import { updateShellIdentity } from '../shell.js';
import { state } from '../state.js';
import { inlineAlert, openModal, pageLoading, setButtonLoading, toast } from '../ui.js';
import { avatar, esc, formatDate, roleLabel } from '../utils.js';

const AVATAR_PRESETS = [
  { value: '', label: '默认' },
  { value: 'preset:ramen', label: '拉面' },
  { value: 'preset:cat', label: '猫咪' },
  { value: 'preset:plant', label: '绿植' },
  { value: 'preset:panda', label: '熊猫' },
  { value: 'preset:fox', label: '狐狸' },
  { value: 'preset:star', label: '星星' },
  { value: 'preset:bear', label: '小熊' },
  { value: 'preset:flower', label: '花朵' }
];

function resizeAvatarImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('无法处理这张图片，请换一张试试'));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.84));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('图片无法读取，请换一张试试'));
    };
    image.src = objectUrl;
  });
}

function openAvatarEditor(account, onSaved) {
  let selectedAvatar = account.avatar || '';
  const isImageAvatar = (value) => value.startsWith('data:image/') || value.startsWith('/uploads/avatars/');
  const hasImagePreview = isImageAvatar(selectedAvatar);
  const modal = openModal({
    title: '编辑头像',
    subtitle: '选择预设头像，或上传自己的图片',
    size: 'sm',
    body: `
      <div class="avatar-editor">
        <div class="avatar-editor-preview" data-avatar-preview>${avatar(account.name, 'xl', selectedAvatar)}</div>
        <figure class="avatar-image-preview" data-image-preview ${hasImagePreview ? '' : 'hidden'}>
          <img data-image-preview-image alt="头像图片预览" ${hasImagePreview ? `src="${esc(selectedAvatar)}"` : ''} />
          <figcaption>图片预览 · 上方圆形为头像显示效果</figcaption>
        </figure>
        <div class="avatar-picker-grid">
          ${AVATAR_PRESETS.map(({ value, label }) => `
            <button class="avatar-preset ${value === selectedAvatar ? 'is-selected' : ''}" type="button" data-avatar-preset="${value}" aria-label="${label}">
              <span>${avatar(account.name, '', value)}</span>
              <small>${label}</small>
            </button>
          `).join('')}
        </div>
        <label class="avatar-upload">
          <span class="btn btn-soft">${icon('plus')} 上传头像图片</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" data-avatar-file />
        </label>
        <p class="avatar-editor-hint">支持 JPG、PNG、WebP，原图不超过 8 MB；图片会自动缩放。</p>
        <div class="form-alert" data-avatar-error role="alert"></div>
      </div>
    `,
    footer: `
      <button class="btn btn-ghost" type="button" data-avatar-cancel>取消</button>
      <button class="btn btn-primary" type="button" data-avatar-save disabled>保存头像</button>
    `
  });
  if (!modal) return;

  const preview = modal.layer.querySelector('[data-avatar-preview]');
  const imagePreview = modal.layer.querySelector('[data-image-preview]');
  const imagePreviewImage = modal.layer.querySelector('[data-image-preview-image]');
  const error = modal.layer.querySelector('[data-avatar-error]');
  const saveButton = modal.layer.querySelector('[data-avatar-save]');
  const renderSelection = () => {
    preview.innerHTML = avatar(account.name, 'xl', selectedAvatar);
    imagePreview.hidden = !isImageAvatar(selectedAvatar);
    if (imagePreview.hidden) imagePreviewImage.removeAttribute('src');
    else imagePreviewImage.src = selectedAvatar;
    modal.layer.querySelectorAll('[data-avatar-preset]').forEach((button) => {
      button.classList.toggle('is-selected', button.dataset.avatarPreset === selectedAvatar);
    });
    saveButton.disabled = selectedAvatar === (account.avatar || '');
  };

  modal.layer.querySelectorAll('[data-avatar-preset]').forEach((button) => {
    button.addEventListener('click', () => {
      selectedAvatar = button.dataset.avatarPreset;
      error.innerHTML = '';
      renderSelection();
    });
  });
  modal.layer.querySelector('[data-avatar-cancel]')?.addEventListener('click', modal.close);
  modal.layer.querySelector('[data-avatar-file]')?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    error.innerHTML = '';
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      error.innerHTML = inlineAlert('请选择不超过 8 MB 的 JPG、PNG 或 WebP 图片');
      event.target.value = '';
      return;
    }
    try {
      selectedAvatar = await resizeAvatarImage(file);
      renderSelection();
    } catch (imageError) {
      error.innerHTML = inlineAlert(imageError.message);
    }
    event.target.value = '';
  });
  saveButton?.addEventListener('click', async () => {
    error.innerHTML = '';
    setButtonLoading(saveButton, true, '正在保存…');
    try {
      const result = await api.put('/api/profile/avatar', { avatar: selectedAvatar });
      state.user = result.account;
      updateShellIdentity(result.account);
      modal.close();
      onSaved(result.account);
      toast('头像已更新', 'success');
    } catch (saveError) {
      setButtonLoading(saveButton, false);
      error.innerHTML = inlineAlert(saveError.message);
    }
  });
}

function profileMarkup(account) {
  const isAdmin = account.role === 'admin';
  return `
    <section class="profile-hero">
      <div class="profile-hero-main">
        <div class="profile-avatar-wrap">
          <span data-profile-avatar>${avatar(account.name, 'xl', account.avatar)}</span>
          <button class="profile-avatar-edit" type="button" data-edit-avatar>${icon('edit')} 编辑头像</button>
        </div>
        <div class="profile-hero-copy">
          <span class="eyebrow">MY PROFILE · 关于我</span>
          <h2 data-profile-name>${esc(account.name)}</h2>
          <p>@${esc(account.username)} · ${roleLabel(account.role)}</p>
          <div class="profile-meta">
            <span>${icon('calendar')} 加入于 ${formatDate(account.createdAt, true)}</span>
            <span>${icon(isAdmin ? 'shield' : 'bowl')} ${isAdmin ? '拥有后台管理权限' : '认真吃饭的食客'}</span>
          </div>
        </div>
      </div>
      <span class="profile-hero-badge">${isAdmin ? '管理员账户' : '食光里会员'}</span>
    </section>

    <div class="profile-grid">
      <section class="profile-card">
        <header class="profile-card-head">
          <div>
            <h3>基本资料</h3>
            <p>这些信息会用于订单配送与联系，请保持准确。</p>
          </div>
          <span class="profile-card-icon">${icon('user')}</span>
        </header>
        <div class="profile-card-body">
          <form class="profile-form" id="profile-form" novalidate>
            <div class="form-alert" id="profile-error" role="alert"></div>
            <div class="form-grid">
              <div class="field">
                <label for="profile-username">登录用户名</label>
                <div class="input-shell">
                  ${icon('lock')}
                  <input class="text-input" id="profile-username" type="text" value="${esc(account.username)}" disabled />
                </div>
                <span class="field-hint">用户名创建后不可修改</span>
              </div>
              <div class="field">
                <label for="profile-name">称呼</label>
                <div class="input-shell">
                  ${icon('user')}
                  <input class="text-input" id="profile-name" name="name" type="text" autocomplete="name" maxlength="20" value="${esc(account.name)}" required />
                </div>
              </div>
              <div class="field">
                <label for="profile-phone">手机号</label>
                <div class="input-shell">
                  ${icon('phone')}
                  <input class="text-input" id="profile-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="11" value="${esc(account.phone)}" required />
                </div>
              </div>
              <div class="field">
                <label for="profile-role">账号身份</label>
                <div class="input-shell">
                  ${icon(isAdmin ? 'shield' : 'user')}
                  <input class="text-input" id="profile-role" type="text" value="${roleLabel(account.role)}" disabled />
                </div>
              </div>
              ${
                isAdmin
                  ? ''
                  : `<div class="field form-span-2">
                      <label for="profile-address">默认收货地址</label>
                      <div class="input-shell">
                        ${icon('mapPin')}
                        <input class="text-input" id="profile-address" name="address" type="text" autocomplete="street-address" maxlength="120" value="${esc(account.address)}" placeholder="点餐时会自动填入，也可以随时修改" />
                      </div>
                      <span class="field-hint">仅用于订单配送，不会展示给其他用户。</span>
                    </div>`
              }
            </div>
            <div class="profile-form-foot">
              <button class="btn btn-dark" type="submit" id="profile-save">${icon('check')} 保存资料</button>
            </div>
          </form>
        </div>
      </section>

      <div class="profile-side">
        <section class="profile-card">
          <header class="profile-card-head">
            <div>
              <h3>账号信息</h3>
              <p>你的账号状态与加入时间。</p>
            </div>
            <span class="profile-card-icon">${icon('clipboard')}</span>
          </header>
          <div class="profile-card-body">
            <div class="account-info-list">
              <div class="account-info-row"><span>账号 ID</span><strong>#${String(account.id).padStart(4, '0')}</strong></div>
              <div class="account-info-row"><span>用户名</span><strong>@${esc(account.username)}</strong></div>
              <div class="account-info-row"><span>身份</span><strong>${roleLabel(account.role)}</strong></div>
              <div class="account-info-row"><span>注册时间</span><strong>${formatDate(account.createdAt, true)}</strong></div>
              <div class="account-info-row"><span>账号状态</span><strong class="text-success">正常使用中</strong></div>
            </div>
            <div class="profile-tip">
              ${icon('info')}
              <span>${isAdmin ? '管理员账号拥有菜品、订单、用户与管理员信息管理权限，请妥善保管登录密码。' : '完善常用地址后，点餐时系统会自动帮你填好，省下一点时间。'}</span>
            </div>
          </div>
        </section>

        <section class="profile-card">
          <header class="profile-card-head">
            <div>
              <h3>安全设置</h3>
              <p>定期更换密码，让账号更安心。</p>
            </div>
            <span class="profile-card-icon">${icon('lock')}</span>
          </header>
          <div class="profile-card-body">
            <form class="password-form" id="password-form" novalidate>
              <div class="form-alert" id="password-error" role="alert"></div>
              <div class="field">
                <label for="current-password">当前密码</label>
                <input class="text-input" id="current-password" name="currentPassword" type="password" autocomplete="current-password" required />
              </div>
              <div class="field">
                <label for="new-password">新密码</label>
                <input class="text-input" id="new-password" name="newPassword" type="password" autocomplete="new-password" minlength="6" placeholder="至少 6 位" required />
              </div>
              <div class="field">
                <label for="confirm-password">确认新密码</label>
                <input class="text-input" id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" minlength="6" required />
              </div>
              <button class="btn btn-soft" type="submit" id="password-save">${icon('key')} 更新密码</button>
              <span class="security-note">${icon('shield')} 更新后，其他设备上的登录会话将自动退出。</span>
            </form>
          </div>
        </section>
      </div>
    </div>
  `;
}

export async function renderProfilePage(root) {
  document.title = '个人资料 · 食光里';
  root.innerHTML = pageLoading('正在读取你的资料…');

  async function load() {
    try {
      const result = await api.get('/api/auth/me');
      state.user = result.account;
      paint(result.account);
    } catch (error) {
      root.innerHTML = `<div class="form-alert">${icon('alert')}<span>${esc(error.message)}</span></div>`;
    }
  }

  function paint(account) {
    root.innerHTML = profileMarkup(account);
    bind(account);
  }

  function bind(account) {
    root.querySelector('[data-edit-avatar]')?.addEventListener('click', () => {
      openAvatarEditor(account, paint);
    });
    const profileForm = root.querySelector('#profile-form');
    const profileError = root.querySelector('#profile-error');
    const profileSave = root.querySelector('#profile-save');
    profileForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      profileError.innerHTML = '';
      const formData = new FormData(profileForm);
      const name = String(formData.get('name') || '').trim();
      const phone = String(formData.get('phone') || '').trim();
      const address = String(formData.get('address') || '').trim();
      if (!name) {
        profileError.innerHTML = inlineAlert('请填写你的称呼');
        return;
      }
      if (!/^1[3-9]\d{9}$/.test(phone.replace(/[\s-]/g, ''))) {
        profileError.innerHTML = inlineAlert('请输入有效的 11 位手机号');
        return;
      }
      setButtonLoading(profileSave, true, '正在保存…');
      try {
        const result = await api.put('/api/profile', { name, phone, address });
        state.user = result.account;
        updateShellIdentity(result.account);
        toast('个人资料已更新', 'success');
        paint(result.account);
      } catch (error) {
        setButtonLoading(profileSave, false);
        profileError.innerHTML = inlineAlert(error.message);
      }
    });

    const passwordForm = root.querySelector('#password-form');
    const passwordError = root.querySelector('#password-error');
    const passwordSave = root.querySelector('#password-save');
    passwordForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      passwordError.innerHTML = '';
      const formData = new FormData(passwordForm);
      const currentPassword = String(formData.get('currentPassword') || '');
      const newPassword = String(formData.get('newPassword') || '');
      const confirmPassword = String(formData.get('confirmPassword') || '');
      if (!currentPassword) {
        passwordError.innerHTML = inlineAlert('请输入当前密码');
        return;
      }
      if (newPassword.length < 6) {
        passwordError.innerHTML = inlineAlert('新密码至少需要 6 个字符');
        return;
      }
      if (newPassword !== confirmPassword) {
        passwordError.innerHTML = inlineAlert('两次输入的新密码不一致');
        return;
      }
      setButtonLoading(passwordSave, true, '正在更新…');
      try {
        await api.put('/api/profile/password', { currentPassword, newPassword });
        toast('密码已更新，其他设备已退出登录', 'success');
        passwordForm.reset();
      } catch (error) {
        passwordError.innerHTML = inlineAlert(error.message);
      } finally {
        setButtonLoading(passwordSave, false);
      }
    });
  }

  await load();
}
