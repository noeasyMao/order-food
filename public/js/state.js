import { clamp } from './utils.js';

const CART_PREFIX = 'shiguangli_cart_v1_';

export const state = {
  user: null,
  categories: [],
  cart: []
};

function storageKey() {
  return state.user ? `${CART_PREFIX}${state.user.id}` : null;
}

function emitCartChange() {
  window.dispatchEvent(new CustomEvent('cart:change', { detail: { cart: state.cart } }));
}

export function loadCart() {
  state.cart = [];
  const key = storageKey();
  if (!key) return;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    state.cart = parsed
      .filter((item) => item && Number.isFinite(Number(item.id)) && Number(item.quantity) > 0)
      .map((item) => ({
        id: Number(item.id),
        name: String(item.name || ''),
        category: String(item.category || ''),
        priceCents: Number(item.priceCents || 0),
        image: String(item.image || ''),
        badge: String(item.badge || ''),
        quantity: clamp(Number(item.quantity), 1, 20)
      }));
  } catch {
    state.cart = [];
  }
}

export function saveCart() {
  const key = storageKey();
  if (key) {
    try {
      window.localStorage.setItem(key, JSON.stringify(state.cart));
    } catch {
      // Cart persistence is a convenience; the app still works without storage.
    }
  }
  emitCartChange();
}

export function addToCart(dish, quantity = 1) {
  if (!dish || dish.available === false) return { ok: false, message: '这道菜暂时售罄啦' };
  const existing = state.cart.find((item) => item.id === Number(dish.id));
  if (existing) {
    if (existing.quantity >= 20) return { ok: false, message: '单道菜最多一次点 20 份' };
    existing.quantity = clamp(existing.quantity + quantity, 1, 20);
    existing.priceCents = Number(dish.priceCents);
    existing.name = dish.name;
    existing.image = dish.image;
  } else {
    state.cart.push({
      id: Number(dish.id),
      name: dish.name,
      category: dish.category || '',
      priceCents: Number(dish.priceCents),
      image: dish.image || '',
      badge: dish.badge || '',
      quantity: clamp(quantity, 1, 20)
    });
  }
  saveCart();
  return { ok: true };
}

export function setCartQuantity(dishId, quantity) {
  const id = Number(dishId);
  const next = Number(quantity);
  if (!Number.isFinite(next) || next <= 0) {
    removeFromCart(id);
    return;
  }
  const item = state.cart.find((entry) => entry.id === id);
  if (!item) return;
  item.quantity = clamp(Math.floor(next), 1, 20);
  saveCart();
}

export function removeFromCart(dishId) {
  state.cart = state.cart.filter((item) => item.id !== Number(dishId));
  saveCart();
}

export function clearCart() {
  state.cart = [];
  saveCart();
}

export function syncCartWithMenu(dishes) {
  const byId = new Map(dishes.map((dish) => [Number(dish.id), dish]));
  let changed = false;
  for (const item of state.cart) {
    const dish = byId.get(item.id);
    if (dish) {
      if (item.priceCents !== dish.priceCents || item.name !== dish.name || item.image !== dish.image) {
        item.priceCents = dish.priceCents;
        item.name = dish.name;
        item.image = dish.image;
        item.category = dish.category;
        changed = true;
      }
    }
  }
  if (changed) saveCart();
}

export function cartCount() {
  return state.cart.reduce((sum, item) => sum + item.quantity, 0);
}

export function cartTotal() {
  return state.cart.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
}

export function cartLineCount() {
  return state.cart.length;
}

export function clearUserState() {
  state.user = null;
  state.categories = [];
  state.cart = [];
  emitCartChange();
}

export async function setUser(account) {
  state.user = account;
  loadCart();
}
