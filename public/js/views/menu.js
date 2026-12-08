import { api } from '../api.js';
import { icon } from '../icons.js';
import { addToCart, state, syncCartWithMenu } from '../state.js';
import { emptyState, openModal, skeletonGrid, toast } from '../ui.js';
import { esc, formatDateTime, formatMoney, formatNumber, getImageUrl, statusMeta } from '../utils.js';

const recommendationStates = new WeakMap();

function heroMarkup(total) {
  return `
    <section class="menu-hero">
      <div class="menu-hero-copy">
        <span class="eyebrow">CHEF'S SELECTION · 今日鲜做</span>
        <h1>把寻常日子，<br><span>吃得有滋有味。</span></h1>
        <p>每日清晨备料，灶火现点现做。不赶时间，也不辜负期待，把热腾腾的一餐送到你面前。</p>
        <div class="menu-hero-actions">
          <button class="btn btn-cream" type="button" data-scroll-menu>看看今日菜单 ${icon('arrowRight')}</button>
          <span class="hero-note">${icon('flame')} 每日现备 · 售完即止</span>
        </div>
      </div>
      <div class="menu-hero-visual">
        <img src="/assets/dishes/skewers.jpg" alt="炭烤孜然肉串" />
      </div>
      <div class="hero-dish-chip">
        <span class="hero-chip-icon">${icon('sparkles')}</span>
        <span class="hero-chip-copy"><small>本周主厨推荐</small><strong>炭烤孜然肉串</strong></span>
        <span class="hero-chip-price">¥42</span>
      </div>
    </section>
    <section class="ai-recommend-section" aria-labelledby="ai-recommend-title">
      <div class="ai-recommend-heading">
        <div>
          <span class="eyebrow">PERSONAL PICKS · 智能推荐</span>
          <h2 id="ai-recommend-title">为你推荐</h2>
          <p>根据你的点餐口味，为今天挑几道合心意的菜。</p>
        </div>
        <div class="ai-recommend-actions">
          <span class="ai-recommend-badge">${icon('sparkles')} AI 为你甄选</span>
          <button class="ai-recommend-refresh" type="button" data-ai-refresh aria-label="换一批推荐菜品">
            ${icon('refresh')}<span>换一批</span>
          </button>
        </div>
      </div>
      <div class="ai-recommend-content" data-ai-recommendations aria-live="polite">
        <div class="ai-recommend-loading" role="status"><span class="spinner"></span><span>正在为你挑选菜品…</span></div>
      </div>
    </section>
    <section class="menu-section" id="menu-section">
      <div class="menu-section-head">
        <div>
          <span class="eyebrow">TODAY'S MENU</span>
          <h2>今日菜单</h2>
          <p>每一道都值得慢慢吃，也可以随时带走。</p>
        </div>
        <span class="menu-section-count"><strong data-dish-total>${total || '—'}</strong> 道在售</span>
      </div>
      <div data-menu-content>
        <div class="menu-controls">
          <div class="category-chips">
            ${Array.from({ length: 5 }, () => '<span class="skeleton" style="width:78px;height:36px;border-radius:999px"></span>').join('')}
          </div>
          <div class="menu-tools"><span class="skeleton" style="width:208px;height:37px;border-radius:999px"></span></div>
        </div>
        <div class="menu-result-bar"><span class="skeleton" style="width:130px;height:13px"></span></div>
        <div class="menu-grid">${skeletonGrid(6)}</div>
      </div>
    </section>
  `;
}

function recommendationMarkup(data) {
  if (!data.recommendations.length) {
    return `<p class="ai-recommend-message" role="status">${esc(data.message || 'AI推荐暂时不可用')}</p>`;
  }
  return `
    ${data.historyEmpty ? '<p class="ai-recommend-note">还没有历史订单，为你随机挑选本店热门菜品。</p>' : ''}
    <div class="ai-recommend-grid">
      ${data.recommendations.map((dish) => `
        <a class="ai-recommend-card" href="#/menu?dish=${encodeURIComponent(dish.id)}" aria-label="查看${esc(dish.name)}详情">
          <img class="ai-recommend-image" src="${esc(getImageUrl(dish.image))}" alt="${esc(dish.name)}" loading="lazy" />
          <span class="ai-recommend-copy">
            <strong>${esc(dish.name)}</strong>
            <span class="ai-recommend-reason">${esc(dish.reason)}</span>
            <span class="ai-recommend-price">${formatMoney(dish.priceCents)}</span>
          </span>
          <span class="ai-recommend-arrow" aria-hidden="true">${icon('arrowRight')}</span>
        </a>
      `).join('')}
    </div>
  `;
}

async function loadRecommendations(root) {
  const content = root.querySelector('[data-ai-recommendations]');
  if (!content || !state.user?.id) return;
  const button = root.querySelector('[data-ai-refresh]');
  let requestState = recommendationStates.get(root);
  if (!requestState) {
    requestState = { excludedDishIds: new Set(), loading: false, requestId: 0 };
    recommendationStates.set(root, requestState);
  }
  if (requestState.loading) return;

  requestState.loading = true;
  const requestId = ++requestState.requestId;
  if (button) {
    button.disabled = true;
    button.classList.add('is-loading');
    button.innerHTML = `${icon('refresh')}<span>正在推荐…</span>`;
  }
  content.setAttribute('aria-busy', 'true');
  content.innerHTML = '<div class="ai-recommend-loading" role="status"><span class="spinner"></span><span>正在为你挑选菜品…</span></div>';

  try {
    const data = await api.post('/api/ai/recommend', {
      user_id: state.user.id,
      exclude_dish_ids: [...requestState.excludedDishIds]
    });
    if (requestId !== requestState.requestId || !content.isConnected) return;
    content.innerHTML = recommendationMarkup(data);
    for (const dish of data.recommendations) requestState.excludedDishIds.add(dish.id);
  } catch {
    if (requestId !== requestState.requestId || !content.isConnected) return;
    content.innerHTML = recommendationMarkup({
      recommendations: [],
      message: 'AI推荐暂时不可用'
    });
  } finally {
    if (requestId === requestState.requestId) {
      requestState.loading = false;
      content.removeAttribute('aria-busy');
      if (button?.isConnected) {
        button.disabled = false;
        button.classList.remove('is-loading');
        button.innerHTML = `${icon('refresh')}<span>换一批</span>`;
      }
    }
  }
}

function dishCardMarkup(dish) {
  const soldOut = !dish.available;
  return `
    <article class="dish-card ${soldOut ? 'is-sold-out' : ''}" data-dish-open="${dish.id}" tabindex="0" role="button" aria-label="查看${esc(dish.name)}详情">
      <div class="dish-media">
        <img src="${esc(getImageUrl(dish.image))}" alt="${esc(dish.name)}" loading="lazy" />
        ${dish.badge ? `<span class="dish-badge">${esc(dish.badge)}</span>` : ''}
        ${soldOut ? '<span class="dish-badge is-sold-out">今日售罄</span>' : ''}
        <button class="dish-favorite ${dish.isFavorite ? 'is-favorite' : ''}" type="button" data-dish-favorite="${dish.id}" aria-label="${dish.isFavorite ? '取消收藏' : '收藏'}${esc(dish.name)}" aria-pressed="${Boolean(dish.isFavorite)}">
          ${icon('heart')}<span data-favorite-count>${formatNumber(dish.favoriteCount)}</span>
        </button>
        <span class="dish-sold">${icon('bag')} 已售 ${formatNumber(dish.soldCount)}</span>
      </div>
      <div class="dish-body">
        <div class="dish-meta">
          <span class="dish-category">${esc(dish.category)}</span>
          <span class="dish-rating" data-dish-rating="${dish.id}">${icon('star')} ${Number(dish.rating).toFixed(1)} <small>(${formatNumber(dish.reviewCount)}评)</small></span>
        </div>
        <h3 class="dish-name">${esc(dish.name)}</h3>
        <p class="dish-desc">${esc(dish.description || '主厨用心准备，期待与你见面。')}</p>
        <div class="dish-foot">
          <span class="dish-price"><small>¥</small>${formatMoney(dish.priceCents).replace('¥', '')}<span class="dish-unit">/ 份</span></span>
          <button class="dish-add" type="button" data-dish-add="${dish.id}" aria-label="将${esc(dish.name)}加入餐袋" ${soldOut ? 'disabled' : ''}>
            ${icon(soldOut ? 'x' : 'plus')}
          </button>
        </div>
      </div>
    </article>
  `;
}

function reviewListMarkup(reviews) {
  if (!reviews.length) {
    return '<p class="review-empty">还没有评价，完成订单后欢迎分享你的感受。</p>';
  }
  return `<div class="review-list">${reviews.map((review) => `
    <article class="review-item">
      <div class="review-item-head">
        <strong>${esc(review.userName)}</strong>
        <span class="review-stars" aria-label="${review.rating} 星">${'★'.repeat(review.rating)}${'☆'.repeat(5 - review.rating)}</span>
        <time>${esc(formatDateTime(review.createdAt))}</time>
      </div>
      <p>${esc(review.content)}</p>
    </article>
  `).join('')}</div>`;
}

function openDishDetail(dish) {
  const modal = openModal({
    title: '菜品详情',
    subtitle: `${dish.category} · 今日鲜做`,
    size: 'lg',
    body: `
      <div class="dish-detail">
        <div class="dish-detail-media">
          <img src="${esc(getImageUrl(dish.image))}" alt="${esc(dish.name)}" />
          ${dish.badge ? `<span class="dish-detail-badge">${esc(dish.badge)}</span>` : ''}
        </div>
        <div class="dish-detail-copy">
          <span class="dish-category">${esc(dish.category)}</span>
          <h3>${esc(dish.name)}</h3>
          <div class="dish-detail-stats">
            <span>${icon('star')} <span data-detail-rating>${Number(dish.rating).toFixed(1)} 分 · ${formatNumber(dish.reviewCount)} 评</span></span>
            <span>${icon('bag')} 已售 ${formatNumber(dish.soldCount)} 份</span>
            <span>${icon('clock')} 约 20 分钟出餐</span>
            <button class="dish-detail-favorite ${dish.isFavorite ? 'is-favorite' : ''}" type="button" data-dish-favorite="${dish.id}" aria-pressed="${Boolean(dish.isFavorite)}">
              ${icon('heart')} <span data-favorite-count>${formatNumber(dish.favoriteCount)}</span> 人收藏
            </button>
          </div>
          <p>${esc(dish.description || '主厨用心准备，期待与你见面。')}</p>
          <div class="dish-detail-notes">
            <span>${icon('leaf')} 每日新鲜备料</span>
            <span>${icon('chef')} 现点现做</span>
            <span>${icon('truck')} 30 分钟内送达</span>
          </div>
          <div class="dish-detail-buy">
            <span class="dish-detail-price"><small>¥</small>${formatMoney(dish.priceCents).replace('¥', '')}</span>
            <button class="btn btn-dark" type="button" data-detail-add ${dish.available ? '' : 'disabled'}>
              ${icon(dish.available ? 'plus' : 'x')} ${dish.available ? '加入餐袋' : '今日售罄'}
            </button>
          </div>
        </div>
        <section class="dish-reviews" data-dish-reviews aria-label="菜品评价">
          <div class="dish-reviews-head"><h4>食客评价</h4><span data-review-count>${formatNumber(dish.reviewCount)} 条</span></div>
          <div class="review-loading">正在读取评价…</div>
        </section>
      </div>
    `
  });
  modal.layer.querySelector('[data-detail-add]')?.addEventListener('click', (event) => {
    const button = event.currentTarget;
    const result = addToCart(dish);
    if (!result.ok) {
      toast(result.message, 'error');
      return;
    }
    button.innerHTML = `${icon('check')} 已加入餐袋`;
    window.setTimeout(() => {
      if (button.isConnected) button.innerHTML = `${icon('plus')} 加入餐袋`;
    }, 1400);
  });
  modal.layer.querySelector('[data-dish-favorite]')?.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleFavorite(dish, event.currentTarget);
  });
  loadDishReviews(modal, dish);
}

async function toggleFavorite(dish, button) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    const result = dish.isFavorite
      ? await api.delete(`/api/dishes/${dish.id}/favorite`)
      : await api.put(`/api/dishes/${dish.id}/favorite`, {});
    dish.isFavorite = result.isFavorite;
    dish.favoriteCount = result.favoriteCount;
    document.querySelectorAll(`[data-dish-favorite="${dish.id}"]`).forEach((favoriteButton) => {
      favoriteButton.classList.toggle('is-favorite', dish.isFavorite);
      favoriteButton.setAttribute('aria-pressed', String(dish.isFavorite));
      favoriteButton.setAttribute('aria-label', `${dish.isFavorite ? '取消收藏' : '收藏'}${dish.name}`);
      const count = favoriteButton.querySelector('[data-favorite-count]');
      if (count) count.textContent = formatNumber(dish.favoriteCount);
      favoriteButton.disabled = false;
    });
    toast(dish.isFavorite ? '已收藏这道菜' : '已取消收藏', 'success');
  } catch (error) {
    button.disabled = false;
    toast(error.message, 'error');
  }
}

async function loadDishReviews(modal, dish) {
  const section = modal.layer.querySelector('[data-dish-reviews]');
  if (!section) return;
  try {
    const data = await api.get(`/api/dishes/${dish.id}/reviews`);
    dish.reviewCount = data.reviewCount;
    dish.rating = data.rating;
    document.querySelectorAll(`[data-dish-rating="${dish.id}"]`).forEach((ratingNode) => {
      ratingNode.innerHTML = `${icon('star')} ${Number(dish.rating).toFixed(1)} <small>(${formatNumber(dish.reviewCount)}评)</small>`;
    });
    section.innerHTML = `
      <div class="dish-reviews-head"><h4>食客评价</h4><span data-review-count>${formatNumber(data.reviewCount)} 条 · 平均 ${Number(data.rating).toFixed(1)} 星</span></div>
      ${reviewListMarkup(data.reviews)}
    `;
  } catch (error) {
    section.innerHTML = `<div class="dish-reviews-head"><h4>食客评价</h4></div><p class="review-empty">${esc(error.message)}</p>`;
  }
}

function renderMenuBody(root, dishes) {
  const content = root.querySelector('[data-menu-content]');
  const totalEl = root.querySelector('[data-dish-total]');
  if (!content) return;
  let activeCategory = '全部';
  let query = '';
  let sort = 'recommended';

  const categories = state.categories.length
    ? state.categories
    : [...new Set(dishes.map((dish) => dish.category))].map((name) => ({ name }));

  const counts = new Map();
  for (const dish of dishes) {
    counts.set(dish.category, (counts.get(dish.category) || 0) + 1);
  }

  content.innerHTML = `
    <div class="menu-controls">
      <div class="category-chips" aria-label="按分类筛选">
        <button class="chip is-active" type="button" data-category="全部">全部 <span class="chip-count">${dishes.length}</span></button>
        ${categories
          .filter((category) => counts.get(category.name))
          .map(
            (category) => `
              <button class="chip" type="button" data-category="${esc(category.name)}">
                ${esc(category.name)} <span class="chip-count">${counts.get(category.name)}</span>
              </button>
            `
          )
          .join('')}
      </div>
      <div class="menu-tools">
        <div class="input-shell menu-search">
          ${icon('search')}
          <input class="text-input" id="dish-search" type="search" placeholder="搜索菜品、口味…" aria-label="搜索菜品" value="" />
        </div>
        <select class="select-input menu-sort" id="dish-sort" aria-label="菜品排序">
          <option value="recommended">主厨推荐</option>
          <option value="popular">人气优先</option>
          <option value="favorites">收藏最多</option>
          <option value="price-asc">价格从低到高</option>
          <option value="price-desc">价格从高到低</option>
        </select>
      </div>
    </div>
    <div class="menu-result-bar">
      <span data-result-text>正在为你准备菜单…</span>
      <span class="active-filter"><span class="active-filter-dot"></span><span data-active-filter>全部菜品</span></span>
    </div>
    <div class="menu-grid" data-menu-grid></div>
  `;

  const grid = content.querySelector('[data-menu-grid]');
  const resultText = content.querySelector('[data-result-text]');
  const activeFilter = content.querySelector('[data-active-filter]');
  const searchInput = content.querySelector('#dish-search');
  const sortSelect = content.querySelector('#dish-sort');

  function filteredDishes() {
    const normalizedQuery = query.trim().toLowerCase();
    let list = dishes.filter((dish) => {
      if (activeCategory !== '全部' && dish.category !== activeCategory) return false;
      if (!normalizedQuery) return true;
      return [dish.name, dish.description, dish.category, dish.badge]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    });
    if (sort === 'popular') list = [...list].sort((a, b) => b.soldCount - a.soldCount);
    if (sort === 'favorites') list = [...list].sort((a, b) => b.favoriteCount - a.favoriteCount);
    if (sort === 'price-asc') list = [...list].sort((a, b) => a.priceCents - b.priceCents);
    if (sort === 'price-desc') list = [...list].sort((a, b) => b.priceCents - a.priceCents);
    return list;
  }

  function updateGrid() {
    const list = filteredDishes();
    grid.innerHTML = list.length
      ? list.map(dishCardMarkup).join('')
      : `<div class="dish-empty">${emptyState({
          iconName: 'search',
          title: '没有找到这道味道',
          text: '换一个关键词，或看看其他分类。',
          action: '<button class="btn btn-soft btn-sm" type="button" data-clear-filters>清空筛选</button>'
        })}</div>`;
    resultText.innerHTML = `找到 <strong>${list.length}</strong> 道菜品`;
    activeFilter.textContent =
      activeCategory === '全部' ? (query ? `搜索“${query}”` : '全部菜品') : activeCategory;
    totalEl.textContent = dishes.length;
  }

  content.querySelectorAll('[data-category]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.category === activeCategory);
    button.addEventListener('click', () => {
      activeCategory = button.dataset.category;
      content.querySelectorAll('[data-category]').forEach((chip) => {
        chip.classList.toggle('is-active', chip === button);
      });
      updateGrid();
    });
  });

  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    updateGrid();
  });

  sortSelect.addEventListener('change', () => {
    sort = sortSelect.value;
    updateGrid();
  });

  content.addEventListener('click', (event) => {
    const clear = event.target.closest('[data-clear-filters]');
    if (clear) {
      activeCategory = '全部';
      query = '';
      sort = 'recommended';
      searchInput.value = '';
      sortSelect.value = 'recommended';
      content.querySelectorAll('[data-category]').forEach((chip) => {
        chip.classList.toggle('is-active', chip.dataset.category === '全部');
      });
      updateGrid();
    }
  });

  updateGrid();
}

export async function renderMenuPage(root) {
  document.title = '今日菜单 · 食光里';
  root.innerHTML = heroMarkup();
  root.querySelector('[data-ai-refresh]')?.addEventListener('click', () => {
    void loadRecommendations(root);
  });
  void loadRecommendations(root);
  const scrollButton = root.querySelector('[data-scroll-menu]');
  scrollButton?.addEventListener('click', () => {
    root.querySelector('#menu-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  try {
    const [dishResult, categoryResult] = await Promise.all([
      api.get('/api/dishes'),
      api.get('/api/categories')
    ]);
    state.categories = categoryResult.categories;
    const dishes = dishResult.dishes;
    state.dishes = dishes;
    syncCartWithMenu(dishes);
    root.querySelector('[data-dish-total]').textContent = String(dishes.length);
    renderMenuBody(root, dishes);
    const query = window.location.hash.split('?')[1] || '';
    const selectedDishId = Number(new URLSearchParams(query).get('dish'));
    if (Number.isSafeInteger(selectedDishId) && selectedDishId > 0) {
      const selectedDish = dishes.find((dish) => dish.id === selectedDishId);
      if (selectedDish) openDishDetail(selectedDish);
    }

    root.addEventListener('click', (event) => {
      const favoriteButton = event.target.closest('[data-dish-favorite]');
      if (favoriteButton) {
        event.stopPropagation();
        const dish = dishes.find((entry) => entry.id === Number(favoriteButton.dataset.dishFavorite));
        if (dish) toggleFavorite(dish, favoriteButton);
        return;
      }
      const addButton = event.target.closest('[data-dish-add]');
      if (addButton) {
        event.stopPropagation();
        const dish = dishes.find((entry) => entry.id === Number(addButton.dataset.dishAdd));
        if (!dish) return;
        const result = addToCart(dish);
        if (!result.ok) {
          toast(result.message, 'error');
          return;
        }
        addButton.classList.add('is-added');
        addButton.innerHTML = icon('check');
        window.setTimeout(() => {
          if (addButton.isConnected) {
            addButton.classList.remove('is-added');
            addButton.innerHTML = icon('plus');
          }
        }, 750);
        toast(`${dish.name} 已放入餐袋`, 'success', '添菜成功');
        return;
      }
      const card = event.target.closest('[data-dish-open]');
      if (card) {
        const dish = dishes.find((entry) => entry.id === Number(card.dataset.dishOpen));
        if (dish) openDishDetail(dish);
      }
    });

    root.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const card = event.target.closest('[data-dish-open]');
      if (!card || event.target.closest('button')) return;
      event.preventDefault();
      const dish = dishes.find((entry) => entry.id === Number(card.dataset.dishOpen));
      if (dish) openDishDetail(dish);
    });
  } catch (error) {
    const content = root.querySelector('[data-menu-content]');
    if (content) {
      content.innerHTML = `<div class="dish-empty">${emptyState({
        iconName: 'alert',
        title: '菜单暂时没有端上来',
        text: error.message,
        action: '<button class="btn btn-dark btn-sm" type="button" data-menu-retry>重新加载</button>'
      })}</div>`;
      content.querySelector('[data-menu-retry]')?.addEventListener('click', () => renderMenuPage(root));
    }
  }
}
