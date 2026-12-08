import { api } from '../api.js';
import { icon } from '../icons.js';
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
import { esc, formatCompactDate, formatMoney, formatNumber, getImageUrl } from '../utils.js';

const GALLERY = [
  { src: '/assets/dishes/beef.jpg', label: '炭烤肋排' },
  { src: '/assets/dishes/dumplings.jpg', label: '狮子头' },
  { src: '/assets/dishes/skewers.jpg', label: '炭烤肉串' },
  { src: '/assets/dishes/meatball.jpg', label: '牛肉拼盘' },
  { src: '/assets/dishes/gongbao.jpg', label: '柠檬炒饭' },
  { src: '/assets/dishes/friedrice.jpg', label: '虾仁炒饭' },
  { src: '/assets/dishes/noodles.jpg', label: '叉烧拉面' },
  { src: '/assets/dishes/wonton.jpg', label: '灌汤蒸饺' },
  { src: '/assets/dishes/broccoli.jpg', label: '田园沙拉' },
  { src: '/assets/dishes/vegetables.jpg', label: '能量碗' },
  { src: '/assets/dishes/tomatosoup.jpg', label: '番茄浓汤' },
  { src: '/assets/dishes/chickensoup.jpg', label: '菌菇炖汤' },
  { src: '/assets/dishes/dessert.jpg', label: '莓果蛋糕' },
  { src: '/assets/dishes/pudding.jpg', label: '焦糖圣代' },
  { src: '/assets/dishes/sparkling.jpg', label: '青柠气泡水' },
  { src: '/assets/dishes/plumdrink.jpg', label: '洛神特调' }
];

function pageHeadMarkup(dishes) {
  const available = dishes.filter((dish) => dish.available).length;
  const favoriteTotal = dishes.reduce((sum, dish) => sum + Number(dish.favoriteCount || 0), 0);
  return `
    <div class="admin-page-head">
      <div>
        <span class="eyebrow">MENU MANAGEMENT · 菜品库</span>
        <h2>厨房的菜单</h2>
        <p>维护菜品信息、价格与供应状态，让每一道菜都清楚明白。</p>
      </div>
      <div class="admin-page-actions">
        <span class="admin-page-stat"><strong data-available-count>${available}</strong> / <span data-total-count>${dishes.length}</span> 道在售</span>
        <button class="btn btn-dark btn-sm" type="button" data-add-dish>${icon('plus')} 新增菜品</button>
      </div>
    </div>
    <div class="admin-mini-stats">
      <div class="mini-stat">
        <span class="mini-stat-icon">${icon('chef')}</span>
        <div><span>菜品总数</span><strong data-mini-total>${dishes.length}</strong></div>
      </div>
      <div class="mini-stat">
        <span class="mini-stat-icon is-green">${icon('leaf')}</span>
        <div><span>正在供应</span><strong data-mini-available>${available}</strong></div>
      </div>
      <div class="mini-stat">
        <span class="mini-stat-icon is-warm">${icon('package')}</span>
        <div><span>暂未上架</span><strong data-mini-hidden>${dishes.length - available}</strong></div>
      </div>
      <div class="mini-stat admin-mini-note">
        ${icon('info')}
        <span>全店累计收藏 <strong>${formatNumber(favoriteTotal)}</strong> 次；删除菜品不会影响历史订单。</span>
      </div>
    </div>
  `;
}

function filterMarkup(dishes) {
  const categories = state.categories.length
    ? state.categories
    : [...new Set(dishes.map((dish) => dish.category))].map((name) => ({ name }));
  return `
    <div class="admin-toolbar">
      <div class="admin-toolbar-main">
        <div class="input-shell admin-search">
          ${icon('search')}
          <input class="text-input" type="search" id="admin-dish-search" placeholder="搜索菜品名称、介绍或标签…" aria-label="搜索菜品" />
        </div>
        <select class="select-input admin-filter-select" id="admin-dish-status" aria-label="按供应状态筛选">
          <option value="all">全部状态</option>
          <option value="available">仅在售</option>
          <option value="unavailable">仅下架</option>
        </select>
      </div>
      <div class="category-chips admin-category-chips" data-dish-categories>
        <button class="chip is-active" type="button" data-dish-category="全部">全部</button>
        ${categories
          .map(
            (category) => `<button class="chip" type="button" data-dish-category="${esc(category.name)}">${esc(category.name)}</button>`
          )
          .join('')}
      </div>
    </div>
  `;
}

function dishRowsMarkup(dishes) {
  if (!dishes.length) {
    return `<div class="table-empty">${emptyState({
      iconName: 'chef',
      title: '没有找到菜品',
      text: '换一个筛选条件，或新增一道拿手好菜。',
      action: '<button class="btn btn-dark btn-sm" type="button" data-empty-add>新增菜品</button>'
    })}</div>`;
  }
  return `
    <table class="data-table dish-table">
      <thead>
        <tr>
          <th>菜品</th>
          <th>分类</th>
          <th>价格</th>
          <th>供应状态</th>
          <th>销量</th>
          <th>收藏</th>
          <th>最近更新</th>
          <th class="align-right">操作</th>
        </tr>
      </thead>
      <tbody>
        ${dishes
          .map(
            (dish) => `
              <tr class="${dish.available ? '' : 'is-muted'}" data-dish-row="${dish.id}">
                <td>
                  <div class="table-dish-cell">
                    <img class="table-thumb" src="${esc(getImageUrl(dish.image))}" alt="${esc(dish.name)}" loading="lazy" />
                    <div class="table-dish-copy">
                      <div class="table-title-line">
                        <strong>${esc(dish.name)}</strong>
                        ${dish.badge ? `<span class="table-badge">${esc(dish.badge)}</span>` : ''}
                      </div>
                      <span>${esc(dish.description || '暂无菜品介绍')}</span>
                    </div>
                  </div>
                </td>
                <td><span class="table-category">${esc(dish.category)}</span></td>
                <td><strong class="table-price">${formatMoney(dish.priceCents)}</strong></td>
                <td>
                  <label class="switch table-switch">
                    <input type="checkbox" ${dish.available ? 'checked' : ''} data-dish-toggle="${dish.id}" aria-label="${dish.available ? '下架' : '上架'}${esc(dish.name)}" />
                    <span class="switch-track"></span>
                    <span class="switch-label">${dish.available ? '在售' : '下架'}</span>
                  </label>
                </td>
                <td><span class="table-muted">${formatNumber(dish.soldCount)} 份</span></td>
                <td><span class="dish-favorite-total">${icon('heart')} ${formatNumber(dish.favoriteCount || 0)} 人收藏</span></td>
                <td><span class="table-muted">${formatCompactDate(dish.updatedAt)}</span></td>
                <td>
                  <div class="table-actions">
                    <button class="table-action" type="button" data-edit-dish="${dish.id}" title="编辑菜品" aria-label="编辑${esc(dish.name)}">${icon('edit')}</button>
                    <button class="table-action is-danger" type="button" data-delete-dish="${dish.id}" title="删除菜品" aria-label="删除${esc(dish.name)}">${icon('trash')}</button>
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

function dishFormMarkup(dish = null) {
  const editing = Boolean(dish);
  const currentImage = dish?.image || '';
  return `
    <form id="dish-form" class="dish-form" novalidate>
      <div class="form-alert" id="dish-form-error" role="alert"></div>
      <div class="form-grid">
        <div class="field">
          <label for="dish-name">菜品名称</label>
          <input class="text-input" id="dish-name" name="name" type="text" maxlength="40" value="${esc(dish?.name || '')}" placeholder="例如：蜜汁炭烤肋排" required />
        </div>
        <div class="field">
          <label for="dish-category">菜品分类</label>
          <select class="select-input" id="dish-category" name="category" required>
            ${state.categories
              .map(
                (category) => `<option value="${esc(category.name)}" ${dish?.category === category.name ? 'selected' : ''}>${esc(category.name)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="field">
          <label for="dish-price">价格（元）</label>
          <input class="text-input" id="dish-price" name="price" type="number" min="0.01" max="9999" step="0.01" value="${dish ? (dish.priceCents / 100).toFixed(2) : ''}" placeholder="0.00" required />
        </div>
        <div class="field">
          <label for="dish-badge">角标文字<span class="text-muted" style="font-weight:500">（选填）</span></label>
          <input class="text-input" id="dish-badge" name="badge" type="text" maxlength="8" value="${esc(dish?.badge || '')}" placeholder="招牌 / 新品 / 人气" />
        </div>
        <div class="field form-span-2">
          <label for="dish-description">菜品介绍</label>
          <textarea class="textarea-input" id="dish-description" name="description" maxlength="240" placeholder="用一两句话介绍食材、口味与做法…">${esc(dish?.description || '')}</textarea>
          <span class="field-hint">最多 240 个字符，会展示在用户端菜单卡片中。</span>
        </div>
      </div>

      <div class="dish-image-field">
        <div class="dish-image-preview">
          <img id="dish-image-preview" src="${esc(getImageUrl(currentImage))}" alt="菜品图片预览" />
          <span>图片预览</span>
        </div>
        <div class="dish-image-control">
          <div class="form-label">菜品图片</div>
          <p class="dish-image-hint">从图库中选择，或填写可访问的图片地址。</p>
          <input class="text-input" id="dish-image-url" name="image" type="text" maxlength="500" value="${esc(currentImage)}" placeholder="https://… 或 /assets/dishes/…" />
          <div class="dish-gallery" role="group" aria-label="从图库选择菜品图片">
            ${GALLERY.map(
              (image) => `
                <button class="gallery-option ${currentImage === image.src ? 'is-selected' : ''}" type="button" data-gallery-image="${esc(image.src)}" title="${esc(image.label)}" aria-label="选择图片：${esc(image.label)}">
                  <img src="${esc(image.src)}" alt="" loading="lazy" />
                  <span>${icon('check')}</span>
                </button>
              `
            ).join('')}
          </div>
        </div>
      </div>

      <div class="dish-availability-row">
        <label class="switch">
          <input type="checkbox" name="available" ${dish ? (dish.available ? 'checked' : '') : 'checked'} />
          <span class="switch-track"></span>
          <span><strong>上架供应</strong><small>关闭后用户端将显示「今日售罄」</small></span>
        </label>
      </div>
    </form>
  `;
}

export async function renderAdminDishesPage(root) {
  document.title = '菜品管理 · 食光里';
  root.innerHTML = pageLoading('正在翻开菜单…');
  let dishesCache = [];
  let activeCategory = '全部';
  let activeStatus = 'all';
  let query = '';

  async function fetchAll() {
    const [dishResult, categoryResult] = await Promise.all([
      api.get('/api/dishes?all=1'),
      api.get('/api/categories')
    ]);
    state.categories = categoryResult.categories;
    dishesCache = dishResult.dishes;
  }

  function paintPage() {
    root.innerHTML = `
      ${pageHeadMarkup(dishesCache)}
      <div class="admin-table-shell">
        ${filterMarkup(dishesCache)}
        <div class="table-card">
          <div class="table-card-head">
            <span data-dish-result-count>正在整理菜品…</span>
            <span class="table-card-hint">${icon('info')} 状态切换会实时同步到用户菜单</span>
          </div>
          <div class="table-wrap" data-dish-table>${dishRowsMarkup(dishesCache)}</div>
        </div>
      </div>
    `;

    root.querySelector('[data-add-dish]')?.addEventListener('click', () => openDishEditor());
    root.querySelector('[data-empty-add]')?.addEventListener('click', () => openDishEditor());
    bindFilterEvents();
    renderTable();
  }

  function bindFilterEvents() {
    const search = root.querySelector('#admin-dish-search');
    search?.addEventListener('input', () => {
      query = search.value;
      renderTable();
    });
    root.querySelector('#admin-dish-status')?.addEventListener('change', (event) => {
      activeStatus = event.target.value;
      renderTable();
    });
    root.querySelectorAll('[data-dish-category]').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeCategory = chip.dataset.dishCategory;
        root.querySelectorAll('[data-dish-category]').forEach((button) => {
          button.classList.toggle('is-active', button === chip);
        });
        renderTable();
      });
    });
  }

  function filteredDishes() {
    const needle = query.trim().toLowerCase();
    return dishesCache.filter((dish) => {
      if (activeCategory !== '全部' && dish.category !== activeCategory) return false;
      if (activeStatus === 'available' && !dish.available) return false;
      if (activeStatus === 'unavailable' && dish.available) return false;
      if (!needle) return true;
      return [dish.name, dish.description, dish.category, dish.badge].join(' ').toLowerCase().includes(needle);
    });
  }

  function renderTable() {
    const list = filteredDishes();
    const container = root.querySelector('[data-dish-table]');
    if (!container) return;
    container.innerHTML = dishRowsMarkup(list);
    const resultCount = root.querySelector('[data-dish-result-count]');
    if (resultCount) resultCount.textContent = `显示 ${list.length} 道 · 共 ${dishesCache.length} 道菜品`;
    updateCounters();
    bindTableEvents();
    container.querySelector('[data-empty-add]')?.addEventListener('click', () => openDishEditor());
  }

  function updateCounters() {
    const available = dishesCache.filter((dish) => dish.available).length;
    root.querySelectorAll('[data-total-count]').forEach((node) => { node.textContent = String(dishesCache.length); });
    root.querySelectorAll('[data-available-count]').forEach((node) => { node.textContent = String(available); });
    const assignments = [
      ['[data-mini-total]', dishesCache.length],
      ['[data-mini-available]', available],
      ['[data-mini-hidden]', dishesCache.length - available]
    ];
    assignments.forEach(([selector, value]) => {
      root.querySelectorAll(selector).forEach((node) => { node.textContent = String(value); });
    });
  }

  function bindTableEvents() {
    root.querySelectorAll('[data-edit-dish]').forEach((button) => {
      button.addEventListener('click', () => {
        const dish = dishesCache.find((entry) => entry.id === Number(button.dataset.editDish));
        if (dish) openDishEditor(dish);
      });
    });
    root.querySelectorAll('[data-delete-dish]').forEach((button) => {
      button.addEventListener('click', () => {
        const dish = dishesCache.find((entry) => entry.id === Number(button.dataset.deleteDish));
        if (dish) deleteDish(dish);
      });
    });
    root.querySelectorAll('[data-dish-toggle]').forEach((input) => {
      input.addEventListener('change', async () => {
        const dish = dishesCache.find((entry) => entry.id === Number(input.dataset.dishToggle));
        if (!dish) return;
        const nextAvailable = input.checked;
        input.disabled = true;
        try {
          const result = await api.patch(`/api/dishes/${dish.id}/availability`, { available: nextAvailable });
          const index = dishesCache.findIndex((entry) => entry.id === dish.id);
          if (index !== -1) dishesCache[index] = result.dish;
          toast(`「${dish.name}」已${nextAvailable ? '上架供应' : '下架'}`, 'success');
          renderTable();
        } catch (error) {
          input.checked = !nextAvailable;
          input.disabled = false;
          toast(error.message, 'error');
        }
      });
    });
  }

  async function deleteDish(dish) {
    const confirmed = await confirmDialog({
      title: '删除这道菜？',
      message: `「${dish.name}」将从菜单中永久移除，历史订单中的餐品记录会保留。`,
      confirmText: '确认删除',
      tone: 'danger'
    });
    if (!confirmed) return;
    try {
      await api.delete(`/api/dishes/${dish.id}`);
      dishesCache = dishesCache.filter((entry) => entry.id !== dish.id);
      toast('菜品已删除', 'success');
      renderTable();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  function openDishEditor(dish = null) {
    const modal = openModal({
      title: dish ? '编辑菜品' : '新增菜品',
      subtitle: dish ? `最后更新于 ${formatCompactDate(dish.updatedAt)}` : '填写菜品信息，加入今日菜单',
      size: 'xl',
      body: dishFormMarkup(dish),
      footer: `
        <button class="btn btn-ghost btn-sm" type="button" data-dish-cancel>取消</button>
        <button class="btn btn-primary btn-sm" type="submit" form="dish-form" data-dish-save>${icon('check')} ${dish ? '保存修改' : '创建菜品'}</button>
      `
    });
    const form = modal.layer.querySelector('#dish-form');
    const errorBox = modal.layer.querySelector('#dish-form-error');
    const imagePreview = modal.layer.querySelector('#dish-image-preview');
    const imageUrlInput = modal.layer.querySelector('#dish-image-url');
    const saveButton = modal.layer.querySelector('[data-dish-save]');

    const updatePreview = (src) => {
      imagePreview.src = src || '/assets/dish-placeholder.svg';
      modal.layer.querySelectorAll('[data-gallery-image]').forEach((button) => {
        button.classList.toggle('is-selected', button.dataset.galleryImage === src);
      });
    };

    imageUrlInput?.addEventListener('input', () => {
      updatePreview(imageUrlInput.value.trim());
    });
    modal.layer.querySelectorAll('[data-gallery-image]').forEach((button) => {
      button.addEventListener('click', () => {
        imageUrlInput.value = button.dataset.galleryImage;
        updatePreview(button.dataset.galleryImage);
      });
    });
    modal.layer.querySelector('[data-dish-cancel]')?.addEventListener('click', modal.close);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorBox.innerHTML = '';
      const data = new FormData(form);
      const payload = {
        name: String(data.get('name') || '').trim(),
        category: String(data.get('category') || ''),
        price: Number(data.get('price')),
        badge: String(data.get('badge') || '').trim(),
        description: String(data.get('description') || '').trim(),
        image: String(data.get('image') || '').trim(),
        available: data.get('available') === 'on'
      };
      if (!payload.name) {
        errorBox.innerHTML = inlineAlert('请填写菜品名称');
        return;
      }
      if (!Number.isFinite(payload.price) || payload.price <= 0) {
        errorBox.innerHTML = inlineAlert('请填写有效的菜品价格');
        return;
      }
      setButtonLoading(saveButton, true, '正在保存…');
      try {
        const result = dish
          ? await api.put(`/api/dishes/${dish.id}`, payload)
          : await api.post('/api/dishes', payload);
        if (dish) {
          const index = dishesCache.findIndex((entry) => entry.id === dish.id);
          if (index !== -1) dishesCache[index] = result.dish;
        } else {
          dishesCache.push(result.dish);
        }
        dishesCache.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
        modal.close();
        toast(dish ? '菜品信息已更新' : '新菜品已加入菜单', 'success');
        renderTable();
        await refreshCategories();
      } catch (error) {
        setButtonLoading(saveButton, false);
        errorBox.innerHTML = inlineAlert(error.message);
        errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }

  async function refreshCategories() {
    try {
      const result = await api.get('/api/categories');
      state.categories = result.categories;
    } catch {
      // A stale category count is harmless; the page will refresh next time.
    }
  }

  try {
    await fetchAll();
    paintPage();
  } catch (error) {
    root.innerHTML = emptyState({
      iconName: 'alert',
      title: '菜单暂时没有加载出来',
      text: error.message,
      action: '<button class="btn btn-dark btn-sm" type="button" data-dishes-retry>重新加载</button>'
    });
    root.querySelector('[data-dishes-retry]')?.addEventListener('click', () => renderAdminDishesPage(root));
  }
}
