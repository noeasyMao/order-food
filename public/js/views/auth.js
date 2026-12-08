import { api } from '../api.js';
import { icon } from '../icons.js';
import { inlineAlert } from '../ui.js';

function brandMarkup() {
  return `
    <div class="auth-brand">
      <span class="auth-brand-mark">${icon('bowl')}</span>
      <div>
        <div class="auth-brand-name">食光里</div>
        <div class="auth-brand-sub">SHIGUANGLI KITCHEN</div>
      </div>
    </div>
  `;
}

function loginMarkup() {
  return `
    <div class="auth-tabs" role="tablist" aria-label="账号入口">
      <a class="auth-tab is-active" href="#/login" role="tab" aria-selected="true">登录</a>
      <a class="auth-tab" href="#/register" role="tab" aria-selected="false">注册</a>
    </div>
    <div class="auth-heading">
      <h2>欢迎回来，<br>今天想吃点什么？</h2>
      <p>登录后即可浏览今日菜单、下单点餐，并查看你的每一份订单。</p>
    </div>

    <div class="auth-demo">
      <div class="auth-demo-head">
        <span>DEMO ACCESS · 体验账号</span>
        <span>点击即可填入</span>
      </div>
      <div class="demo-accounts">
        <button type="button" class="demo-account" data-demo-account="admin">
          <span class="demo-account-icon">${icon('shield')}</span>
          <span class="demo-account-copy">
            <strong>管理员体验</strong>
            <small>admin / admin123</small>
          </span>
        </button>
        <button type="button" class="demo-account" data-demo-account="user">
          <span class="demo-account-icon">${icon('user')}</span>
          <span class="demo-account-copy">
            <strong>用户体验</strong>
            <small>user / user123</small>
          </span>
        </button>
      </div>
    </div>

    <form class="auth-form" id="login-form" novalidate>
      <div class="form-alert" id="auth-error" role="alert"></div>
      <div class="field">
        <label for="login-username">用户名</label>
        <div class="input-shell">
          ${icon('user')}
          <input class="text-input" id="login-username" name="username" type="text" autocomplete="username" placeholder="请输入用户名" required />
        </div>
      </div>
      <div class="field">
        <label for="login-password">密码</label>
        <div class="input-shell has-action">
          ${icon('lock')}
          <input class="text-input" id="login-password" name="password" type="password" autocomplete="current-password" placeholder="请输入密码" required />
          <button class="input-action" type="button" data-password-toggle="login-password" aria-label="显示密码">${icon('eye')}</button>
        </div>
      </div>
      <div class="auth-hint-row">
        <span>演示系统已为你准备好完整体验数据</span>
        <span>安全登录 · 数据持久化</span>
      </div>
      <button class="btn btn-dark btn-block auth-submit" type="submit" id="login-submit">
        <span>进入食光里</span>
        ${icon('arrowRight')}
      </button>
    </form>

    <div class="auth-switch">还没有账号？<a href="#/register">注册成为新食客</a></div>
  `;
}

function registerMarkup() {
  return `
    <div class="auth-tabs" role="tablist" aria-label="账号入口">
      <a class="auth-tab" href="#/login" role="tab" aria-selected="false">登录</a>
      <a class="auth-tab is-active" href="#/register" role="tab" aria-selected="true">注册</a>
    </div>
    <div class="auth-heading">
      <h2>认识一下吧，<br>新的食客。</h2>
      <p>创建账号，把喜欢的味道留在这里。带 <span class="text-danger">*</span> 为必填项。</p>
    </div>

    <form class="auth-form" id="register-form" novalidate>
      <div class="form-alert" id="auth-error" role="alert"></div>
      <div class="auth-form-row">
        <div class="field">
          <label for="register-name">怎么称呼你</label>
          <div class="input-shell">
            ${icon('user')}
            <input class="text-input" id="register-name" name="name" type="text" autocomplete="name" placeholder="例如：林小满" maxlength="20" required />
          </div>
        </div>
        <div class="field">
          <label for="register-phone">手机号</label>
          <div class="input-shell">
            ${icon('phone')}
            <input class="text-input" id="register-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="用于配送联系" maxlength="11" required />
          </div>
        </div>
      </div>
      <div class="field">
        <label for="register-username">用户名</label>
        <div class="input-shell">
          ${icon('userPlus')}
          <input class="text-input" id="register-username" name="username" type="text" autocomplete="username" placeholder="3-24 位字母、数字或下划线" maxlength="24" required />
        </div>
        <span class="field-hint">登录时使用，注册后不可修改。</span>
      </div>
      <div class="auth-form-row">
        <div class="field">
          <label for="register-password">密码</label>
          <div class="input-shell has-action">
            ${icon('lock')}
            <input class="text-input" id="register-password" name="password" type="password" autocomplete="new-password" placeholder="至少 6 位" minlength="6" required />
            <button class="input-action" type="button" data-password-toggle="register-password" aria-label="显示密码">${icon('eye')}</button>
          </div>
        </div>
        <div class="field">
          <label for="register-confirm">确认密码</label>
          <div class="input-shell">
            ${icon('key')}
            <input class="text-input" id="register-confirm" name="confirmPassword" type="password" autocomplete="new-password" placeholder="再输入一次" minlength="6" required />
          </div>
        </div>
      </div>
      <div class="field">
        <label for="register-address">常用收货地址（选填）</label>
        <div class="input-shell">
          ${icon('mapPin')}
          <input class="text-input" id="register-address" name="address" type="text" autocomplete="street-address" placeholder="例如：西湖区文三路 88 号 3 幢 602" maxlength="120" />
        </div>
      </div>
      <button class="btn btn-primary btn-block auth-submit" type="submit" id="register-submit">
        <span>创建账号，开始点餐</span>
        ${icon('arrowRight')}
      </button>
      <div class="auth-security-note">
        ${icon('shield')}
        <span>密码将经过 scrypt 加密保存。我们只使用你的手机号与地址完成订单配送。</span>
      </div>
    </form>

    <div class="auth-switch">已经有账号了？<a href="#/login">直接登录</a></div>
  `;
}

export function renderAuth(app, { mode = 'login', onAuthenticated }) {
  const isRegister = mode === 'register';
  document.title = `${isRegister ? '注册' : '登录'} · 食光里`;
  app.innerHTML = `
    <div class="auth-page">
      <section class="auth-visual" aria-label="食光里品牌介绍">
        <div class="auth-visual-top">
          ${brandMarkup()}
          <span class="auth-season">今日鲜做 · 用心送达</span>
        </div>
        <div class="auth-visual-copy">
          <span class="eyebrow">A TABLE FOR EVERY DAY</span>
          <h1>好好吃饭，<br><span>慢慢生活。</span></h1>
          <p>一间认真对待日常的小厨房。每日新鲜备料，现点现做，把热气腾腾的一餐送到你手上。</p>
          <div class="auth-features">
            <span class="auth-feature">${icon('leaf')} 每日新鲜食材</span>
            <span class="auth-feature">${icon('chef')} 现点现做</span>
            <span class="auth-feature">${icon('truck')} 用心配送</span>
          </div>
        </div>
        <div class="auth-visual-foot">
          <div class="auth-quote">
            <p>“把一日三餐，做成值得期待的小事。”</p>
            <span>食光里 · 主理人手记</span>
          </div>
          <div class="auth-stamp">${icon('bowl')}<span>EST. 2026<br>HANGZHOU</span></div>
        </div>
      </section>

      <section class="auth-panel-wrap">
        <div class="auth-mobile-brand">${brandMarkup()}</div>
        <div class="auth-panel">
          ${isRegister ? registerMarkup() : loginMarkup()}
        </div>
        <footer class="auth-footer">食光里 · 网上订餐管理系统</footer>
      </section>
    </div>
  `;

  const errorBox = app.querySelector('#auth-error');

  function showError(message) {
    if (!errorBox) return;
    errorBox.innerHTML = inlineAlert(message);
    errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  app.querySelectorAll('[data-password-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = app.querySelector(`#${button.dataset.passwordToggle}`);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.innerHTML = icon(show ? 'eyeOff' : 'eye');
      button.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
    });
  });

  app.querySelectorAll('[data-demo-account]').forEach((button) => {
    button.addEventListener('click', () => {
      const role = button.dataset.demoAccount;
      const form = app.querySelector('#login-form');
      if (!form) return;
      form.elements.username.value = role === 'admin' ? 'admin' : 'user';
      form.elements.password.value = role === 'admin' ? 'admin123' : 'user123';
      if (errorBox) errorBox.innerHTML = '';
      form.elements.password.focus();
      form.classList.add('is-filled');
      window.setTimeout(() => form.classList.remove('is-filled'), 420);
    });
  });

  if (isRegister) {
    const form = app.querySelector('#register-form');
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (errorBox) errorBox.innerHTML = '';
      const submit = form.querySelector('#register-submit');
      const data = new FormData(form);
      const password = String(data.get('password') || '');
      const confirmPassword = String(data.get('confirmPassword') || '');
      if (password !== confirmPassword) {
        showError('两次输入的密码不一致，请再检查一下');
        return;
      }
      submit.disabled = true;
      submit.innerHTML = '<span class="spinner"></span><span>正在创建账号…</span>';
      try {
        const result = await api.post('/api/auth/register', {
          name: String(data.get('name') || ''),
          phone: String(data.get('phone') || ''),
          username: String(data.get('username') || ''),
          password,
          address: String(data.get('address') || '')
        });
        await onAuthenticated(result.account);
      } catch (error) {
        showError(error.message);
        submit.disabled = false;
        submit.innerHTML = `<span>创建账号，开始点餐</span>${icon('arrowRight')}`;
      }
    });
  } else {
    const form = app.querySelector('#login-form');
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (errorBox) errorBox.innerHTML = '';
      const submit = form.querySelector('#login-submit');
      const username = form.elements.username.value.trim();
      const password = form.elements.password.value;
      if (!username || !password) {
        showError('请输入用户名和密码');
        return;
      }
      submit.disabled = true;
      submit.innerHTML = '<span class="spinner"></span><span>正在验证…</span>';
      try {
        const result = await api.post('/api/auth/login', { username, password });
        await onAuthenticated(result.account);
      } catch (error) {
        showError(error.message);
        submit.disabled = false;
        submit.innerHTML = `<span>进入食光里</span>${icon('arrowRight')}`;
      }
    });
  }

  window.setTimeout(() => {
    app.querySelector('input[name="username"]')?.focus({ preventScroll: true });
  }, 120);
}
