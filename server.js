import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, dbFile } from './lib/db.js';
import {
  hashPassword,
  verifyPassword,
  randomToken,
  randomOrderSuffix,
  sha256
} from './lib/security.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(here, 'public');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const AI_RECOMMENDER_URL = process.env.AI_RECOMMENDER_URL || 'http://127.0.0.1:8001/api/ai/recommend';
const SESSION_COOKIE = 'sg_session';
const SESSION_SECONDS = 7 * 24 * 60 * 60;

const ORDER_STATUSES = ['pending', 'preparing', 'delivering', 'completed', 'cancelled'];
const STATUS_LABELS = {
  pending: '待接单',
  preparing: '制作中',
  delivering: '配送中',
  completed: '已完成',
  cancelled: '已取消'
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' data: blob: https:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'"
  ].join('; ')
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const dummyPasswordHash = hashPassword('this-is-not-a-real-password');

function nowIso() {
  return new Date().toISOString();
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const piece of header.split(';')) {
    const index = piece.indexOf('=');
    if (index === -1) continue;
    const key = piece.slice(0, index).trim();
    const value = piece.slice(index + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  return cookies;
}

function cookieHeader(token, maxAge = SESSION_SECONDS) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendData(res, data = {}, status = 200) {
  sendJson(res, status, { ok: true, data });
}

function sendCsv(res, filename, rows) {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const body = `\uFEFF${csv}`;
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function sendError(res, status, message) {
  sendJson(res, status, { ok: false, message });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '');
    if (!contentType.toLowerCase().includes('application/json')) {
      reject(new HttpError(415, '请求格式不正确，请使用 JSON 提交'));
      return;
    }
    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength > 1_000_000) {
      reject(new HttpError(413, '提交内容过大'));
      return;
    }
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) {
        reject(new HttpError(413, '提交内容过大'));
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new HttpError(400, '提交内容格式不正确'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, '提交内容不是有效的 JSON'));
      }
    });
    req.on('error', () => reject(new HttpError(400, '读取请求失败')));
  });
}

function cleanString(value, field, { min = 1, max = 200, optional = false } = {}) {
  if (value === undefined || value === null) {
    if (optional) return '';
    throw new HttpError(400, `请填写${field}`);
  }
  if (typeof value !== 'string') {
    throw new HttpError(400, `${field}格式不正确`);
  }
  const text = value.trim();
  if (!text) {
    if (optional) return '';
    throw new HttpError(400, `请填写${field}`);
  }
  if (text.length < min) {
    throw new HttpError(400, `${field}至少需要 ${min} 个字符`);
  }
  if (text.length > max) {
    throw new HttpError(400, `${field}不能超过 ${max} 个字符`);
  }
  return text;
}

function validateUsername(value) {
  const username = cleanString(value, '用户名', { min: 3, max: 24 });
  if (!/^[A-Za-z0-9_]+$/.test(username)) {
    throw new HttpError(400, '用户名仅支持 3-24 位字母、数字或下划线');
  }
  return username;
}

function validatePassword(value, field = '密码') {
  if (typeof value !== 'string' || value.length < 6) {
    throw new HttpError(400, `${field}至少需要 6 个字符`);
  }
  if (value.length > 72) {
    throw new HttpError(400, `${field}不能超过 72 个字符`);
  }
  return value;
}

function normalizePhone(value, { required = true } = {}) {
  if (value === undefined || value === null || value === '') {
    if (!required) return '';
    throw new HttpError(400, '请填写手机号');
  }
  if (typeof value !== 'string') throw new HttpError(400, '手机号格式不正确');
  const phone = value.replace(/[\s-]/g, '');
  if (!/^1[3-9]\d{9}$/.test(phone)) {
    throw new HttpError(400, '请输入有效的 11 位手机号');
  }
  return phone;
}

function validateDateString(value, field) {
  if (!value) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `${field}格式应为 YYYY-MM-DD`);
  }
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new HttpError(400, `${field}不是有效日期`);
  }
  return value;
}

function mapAccount(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    username: row.username,
    name: row.name,
    role: row.role,
    phone: row.phone,
    address: row.address,
    avatar: row.avatar_url || '',
    createdAt: row.created_at
  };
}

const AVATAR_PRESETS = new Set([
  'preset:ramen',
  'preset:cat',
  'preset:plant',
  'preset:panda',
  'preset:fox',
  'preset:star',
  'preset:bear',
  'preset:flower'
]);

function parseAvatarImage(dataUrl) {
  if (typeof dataUrl !== 'string') throw new HttpError(400, '请选择有效的头像图片');
  const match = dataUrl.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw new HttpError(400, '头像仅支持 JPEG、PNG 或 WebP 图片');

  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > 512_000 || buffer.toString('base64') !== match[2]) {
    throw new HttpError(400, '头像图片不能超过 500 KB');
  }

  let extension;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    extension = 'jpg';
  } else if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    extension = 'png';
  } else if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    extension = 'webp';
  } else {
    throw new HttpError(400, '头像图片格式无效');
  }
  return { buffer, extension };
}

function storedAvatarPath(avatarUrl) {
  const match = String(avatarUrl || '').match(/^\/uploads\/avatars\/(\d+-[A-Za-z0-9_-]+)\.(jpg|png|webp)$/);
  return match ? path.join(PUBLIC_DIR, 'uploads', 'avatars', `${match[1]}.${match[2]}`) : '';
}

function removeStoredAvatar(avatarUrl) {
  const filePath = storedAvatarPath(avatarUrl);
  if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

function mapDish(row) {
  return {
    id: Number(row.id),
    name: row.name,
    category: row.category,
    priceCents: Number(row.price_cents),
    price: Number(row.price_cents) / 100,
    description: row.description,
    image: row.image_url,
    badge: row.badge,
    available: Boolean(row.available),
    rating: Number(row.review_rating ?? row.rating),
    reviewCount: Number(row.review_count || 0),
    favoriteCount: Number(row.favorite_count || 0),
    isFavorite: Boolean(row.is_favorite),
    soldCount: Number(row.sold_count),
    sortOrder: Number(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function dishSelectSql(userId = null) {
  const favoriteState = userId === null
    ? '0'
    : `EXISTS (SELECT 1 FROM dish_favorites f WHERE f.dish_id = d.id AND f.user_id = ${Number(userId)})`;
  return `
    SELECT d.*,
           (SELECT COUNT(*) FROM dish_favorites f WHERE f.dish_id = d.id) AS favorite_count,
           (SELECT COUNT(*) FROM dish_reviews r WHERE r.dish_id = d.id) AS review_count,
           (SELECT AVG(r.rating) FROM dish_reviews r WHERE r.dish_id = d.id) AS review_rating,
           ${favoriteState} AS is_favorite
    FROM dishes d
  `;
}

function getDishRow(id, userId = null) {
  return db.prepare(`${dishSelectSql(userId)} WHERE d.id = ?`).get(id);
}

function mapOrderItem(row) {
  return {
    id: Number(row.id),
    dishId: row.dish_id === null ? null : Number(row.dish_id),
    dishName: row.dish_name,
    category: row.category,
    image: row.image_url,
    unitPriceCents: Number(row.unit_price_cents),
    quantity: Number(row.quantity),
    subtotalCents: Number(row.unit_price_cents) * Number(row.quantity)
  };
}

function mapOrder(row, items = []) {
  return {
    id: Number(row.id),
    orderNo: row.order_no,
    userId: row.user_id === null ? null : Number(row.user_id),
    userName: row.user_name,
    userUsername: row.user_username,
    status: row.status,
    statusLabel: STATUS_LABELS[row.status] || row.status,
    totalCents: Number(row.total_cents),
    itemCount: Number(row.item_count),
    recipient: row.recipient,
    phone: row.phone,
    address: row.address,
    orderType: row.order_type || 'delivery',
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items
  };
}

function getItemsForOrders(orderIds) {
  if (!orderIds.length) return new Map();
  const placeholders = orderIds.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`)
    .all(...orderIds);
  const grouped = new Map(orderIds.map((id) => [id, []]));
  for (const row of rows) {
    const list = grouped.get(Number(row.order_id));
    if (list) list.push(mapOrderItem(row));
  }
  return grouped;
}

function hydrateOrders(rows) {
  const ids = rows.map((row) => Number(row.id));
  const itemsMap = getItemsForOrders(ids);
  return rows.map((row) => mapOrder(row, itemsMap.get(Number(row.id)) || []));
}

function getOrderById(id) {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!row) return null;
  return mapOrder(row, getItemsForOrders([Number(row.id)]).get(Number(row.id)) || []);
}

function getCurrentUser(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const tokenHash = sha256(token);
  const row = db
    .prepare(`
      SELECT a.* FROM sessions s
      JOIN accounts a ON a.id = s.account_id
      WHERE s.token_hash = ? AND s.expires_at > ?
    `)
    .get(tokenHash, nowIso());
  if (!row) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return mapAccount(row);
}

function createSession(res, accountId) {
  const token = randomToken(32);
  const tokenHash = sha256(token);
  const createdAt = nowIso();
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  db.prepare(
    'INSERT INTO sessions (token_hash, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, accountId, createdAt, expiresAt);
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(createdAt);
  res.setHeader('Set-Cookie', cookieHeader(token, SESSION_SECONDS));
  return token;
}

function requireAdmin(user) {
  if (user.role !== 'admin') throw new HttpError(403, '你没有访问该功能的权限');
}

const loginAttempts = new Map();
const MAX_LOGIN_ATTEMPTS = 8;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;

function loginAttemptKey(req, username) {
  return `${req.socket.remoteAddress || 'local'}:${String(username).toLowerCase()}`;
}

function ensureLoginAllowed(key) {
  const entry = loginAttempts.get(key);
  if (!entry) return;
  if (entry.resetAt <= Date.now()) {
    loginAttempts.delete(key);
    return;
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    throw new HttpError(429, '登录尝试过于频繁，请 10 分钟后再试');
  }
}

function recordLoginFailure(key) {
  const current = loginAttempts.get(key);
  if (!current || current.resetAt <= Date.now()) {
    loginAttempts.set(key, { count: 1, resetAt: Date.now() + LOGIN_WINDOW_MS });
  } else {
    current.count += 1;
  }
}

function parsePrice(body) {
  const rawPrice = body.priceCents !== undefined ? Number(body.priceCents) / 100 : Number(body.price);
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) {
    throw new HttpError(400, '请输入有效的菜品价格');
  }
  const priceCents = Math.round(rawPrice * 100);
  if (priceCents > 999_900) throw new HttpError(400, '菜品价格不能超过 9999 元');
  return priceCents;
}

function parseDishImage(value) {
  const image = cleanString(value, '菜品图片', { max: 500, optional: true });
  if (!image) return '/assets/dish-placeholder.svg';
  if (!/^(https:\/\/|\/assets\/|\/uploads\/)/i.test(image)) {
    throw new HttpError(400, '菜品图片需为本地图库路径或 HTTPS 地址');
  }
  return image;
}

function availabilityValue(value) {
  return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;
}

function getStatusCounts(baseWhere, baseParams) {
  const rows = db
    .prepare(`SELECT status, COUNT(*) AS count FROM orders o WHERE ${baseWhere} GROUP BY status`)
    .all(...baseParams);
  const counts = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0]));
  for (const row of rows) counts[row.status] = Number(row.count);
  counts.all = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return counts;
}

function getDashboardWeekly() {
  const rows = db
    .prepare(`
      SELECT date(created_at, 'localtime') AS day,
             COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_cents END), 0) AS revenue,
             COUNT(*) AS orders
      FROM orders
      WHERE date(created_at, 'localtime') >= date('now', 'localtime', '-6 days')
      GROUP BY day
      ORDER BY day ASC
    `)
    .all();
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const days = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - offset);
    const key = localDateKey(date);
    const row = byDay.get(key);
    days.push({
      date: key,
      label: `${date.getMonth() + 1}/${date.getDate()}`,
      weekday: ['日', '一', '二', '三', '四', '五', '六'][date.getDay()],
      revenue: Number(row?.revenue || 0),
      orders: Number(row?.orders || 0)
    });
  }
  return days;
}

function percentChange(current, previous) {
  if (!previous) return current ? 100 : 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function isUniqueConstraint(error) {
  return String(error?.message || '').includes('UNIQUE constraint failed');
}

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  const method = req.method || 'GET';

  if (pathname === '/api/health' && method === 'GET') {
    sendData(res, { status: 'ok', time: nowIso() });
    return;
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = await readJsonBody(req);
    const username = cleanString(body.username, '用户名', { min: 1, max: 64 });
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) throw new HttpError(400, '请输入密码');
    const key = loginAttemptKey(req, username);
    ensureLoginAllowed(key);
    const row = db.prepare('SELECT * FROM accounts WHERE username = ?').get(username);
    const valid = verifyPassword(password, row ? row.password_hash : dummyPasswordHash);
    if (!row || !valid) {
      recordLoginFailure(key);
      throw new HttpError(401, '用户名或密码不正确');
    }
    loginAttempts.delete(key);
    createSession(res, Number(row.id));
    sendData(res, { account: mapAccount(row) });
    return;
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    const body = await readJsonBody(req);
    const username = validateUsername(body.username);
    const password = validatePassword(body.password);
    const name = cleanString(body.name, '昵称', { min: 1, max: 20 });
    const phone = normalizePhone(body.phone);
    const address = cleanString(body.address, '收货地址', { max: 120, optional: true });
    const existing = db.prepare('SELECT id FROM accounts WHERE username = ?').get(username);
    if (existing) throw new HttpError(409, '该用户名已被使用，请换一个试试');
    const timestamp = nowIso();
    let accountId;
    try {
      const result = db
        .prepare(`
          INSERT INTO accounts (username, password_hash, role, name, phone, address, created_at, updated_at)
          VALUES (?, ?, 'user', ?, ?, ?, ?, ?)
        `)
        .run(username, hashPassword(password), name, phone, address, timestamp, timestamp);
      accountId = Number(result.lastInsertRowid);
    } catch (error) {
      if (isUniqueConstraint(error)) throw new HttpError(409, '该用户名已被使用，请换一个试试');
      throw error;
    }
    createSession(res, accountId);
    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId);
    sendData(res, { account: mapAccount(account) }, 201);
    return;
  }

  const user = getCurrentUser(req);
  if (!user) throw new HttpError(401, '登录状态已失效，请重新登录');

  if (pathname === '/api/ai/recommend' && method === 'POST') {
    if (user.role !== 'user') throw new HttpError(403, '只有用户账号可以使用菜品推荐');
    const body = await readJsonBody(req);
    if (!Number.isSafeInteger(body.user_id) || body.user_id !== user.id) {
      throw new HttpError(403, '推荐用户与当前登录账号不一致');
    }
    const excludeDishIds = Array.isArray(body.exclude_dish_ids)
      ? [...new Set(body.exclude_dish_ids.filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, 50)
      : [];

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 28_000);
    try {
      const response = await fetch(AI_RECOMMENDER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ user_id: user.id, exclude_dish_ids: excludeDishIds }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`AI recommendation service returned ${response.status}`);
      const result = await response.json();
      if (!Array.isArray(result.recommendations)) {
        throw new Error('AI recommendation service returned an invalid response');
      }
      sendData(res, result);
    } catch (error) {
      console.warn(`[ai-recommend] ${error.message}`);
      sendData(res, {
        recommendations: [],
        historyEmpty: false,
        message: 'AI推荐暂时不可用'
      });
    } finally {
      clearTimeout(timeout);
    }
    return;
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const token = parseCookies(req)[SESSION_COOKIE];
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
    res.setHeader('Set-Cookie', cookieHeader('', 0));
    sendData(res, {});
    return;
  }

  if (pathname === '/api/auth/me' && method === 'GET') {
    sendData(res, { account: user });
    return;
  }

  if (pathname === '/api/profile' && method === 'PUT') {
    const body = await readJsonBody(req);
    const name = cleanString(body.name, '昵称', { min: 1, max: 20 });
    const phone = normalizePhone(body.phone);
    const address = cleanString(body.address, '收货地址', { max: 120, optional: true });
    db.prepare('UPDATE accounts SET name = ?, phone = ?, address = ?, updated_at = ? WHERE id = ?')
      .run(name, phone, address, nowIso(), user.id);
    const updated = db.prepare('SELECT * FROM accounts WHERE id = ?').get(user.id);
    sendData(res, { account: mapAccount(updated) });
    return;
  }

  if (pathname === '/api/profile/avatar' && method === 'PUT') {
    const body = await readJsonBody(req);
    let avatarUrl;
    let newAvatarPath = '';
    if (body.avatar === '') {
      avatarUrl = '';
    } else if (AVATAR_PRESETS.has(body.avatar)) {
      avatarUrl = body.avatar;
    } else {
      const { buffer, extension } = parseAvatarImage(body.avatar);
      const directory = path.join(PUBLIC_DIR, 'uploads', 'avatars');
      fs.mkdirSync(directory, { recursive: true });
      const fileName = `${user.id}-${randomToken(9)}.${extension}`;
      newAvatarPath = path.join(directory, fileName);
      fs.writeFileSync(newAvatarPath, buffer, { flag: 'wx' });
      avatarUrl = `/uploads/avatars/${fileName}`;
    }

    try {
      db.prepare('UPDATE accounts SET avatar_url = ?, updated_at = ? WHERE id = ?')
        .run(avatarUrl, nowIso(), user.id);
    } catch (error) {
      if (newAvatarPath) fs.rmSync(newAvatarPath, { force: true });
      throw error;
    }
    if (user.avatar !== avatarUrl) removeStoredAvatar(user.avatar);
    const updated = db.prepare('SELECT * FROM accounts WHERE id = ?').get(user.id);
    sendData(res, { account: mapAccount(updated) });
    return;
  }

  if (pathname === '/api/profile/password' && method === 'PUT') {
    const body = await readJsonBody(req);
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = validatePassword(body.newPassword, '新密码');
    const row = db.prepare('SELECT * FROM accounts WHERE id = ?').get(user.id);
    if (!verifyPassword(currentPassword, row.password_hash)) {
      throw new HttpError(400, '当前密码不正确');
    }
    const token = parseCookies(req)[SESSION_COOKIE];
    db.prepare('UPDATE accounts SET password_hash = ?, updated_at = ? WHERE id = ?')
      .run(hashPassword(newPassword), nowIso(), user.id);
    if (token) {
      db.prepare('DELETE FROM sessions WHERE account_id = ? AND token_hash != ?')
        .run(user.id, sha256(token));
    }
    sendData(res, { message: '密码已更新' });
    return;
  }

  if (pathname === '/api/categories' && method === 'GET') {
    const categories = db
      .prepare(`
        SELECT c.name, c.description, c.sort_order,
               SUM(CASE WHEN d.available = 1 THEN 1 ELSE 0 END) AS dish_count
        FROM categories c
        LEFT JOIN dishes d ON d.category = c.name
        GROUP BY c.id
        ORDER BY c.sort_order ASC, c.id ASC
      `)
      .all()
      .map((row) => ({
        name: row.name,
        description: row.description,
        sortOrder: Number(row.sort_order),
        dishCount: Number(row.dish_count || 0)
      }));
    sendData(res, { categories });
    return;
  }

  const dishReviewsMatch = pathname.match(/^\/api\/dishes\/(\d+)\/reviews$/);
  if (dishReviewsMatch && method === 'GET') {
    const dishId = Number(dishReviewsMatch[1]);
    const dish = db.prepare('SELECT id FROM dishes WHERE id = ?').get(dishId);
    if (!dish) throw new HttpError(404, '菜品不存在或已被删除');
    const reviews = db.prepare(`
      SELECT id, user_name, rating, content, created_at
      FROM dish_reviews
      WHERE dish_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT 100
    `).all(dishId).map((row) => ({
      id: Number(row.id),
      userName: row.user_name,
      rating: Number(row.rating),
      content: row.content,
      createdAt: row.created_at
    }));
    const reviewSummary = db.prepare(`
      SELECT COUNT(*) AS count, AVG(rating) AS average
      FROM dish_reviews WHERE dish_id = ?
    `).get(dishId);
    const eligibleOrders = user.role === 'user'
      ? db.prepare(`
          SELECT o.id, o.order_no, o.created_at
          FROM orders o
          JOIN order_items oi ON oi.order_id = o.id
          WHERE o.user_id = ? AND o.status = 'completed' AND oi.dish_id = ?
            AND NOT EXISTS (
              SELECT 1 FROM dish_reviews r
              WHERE r.order_id = o.id AND r.dish_id = oi.dish_id AND r.user_id = ?
            )
          ORDER BY o.created_at DESC
        `).all(user.id, dishId, user.id).map((row) => ({
          id: Number(row.id),
          orderNo: row.order_no,
          createdAt: row.created_at
        }))
      : [];
    const reviewedOrderIds = user.role === 'user'
      ? db.prepare(`
          SELECT order_id FROM dish_reviews
          WHERE user_id = ? AND dish_id = ? AND order_id IS NOT NULL
        `).all(user.id, dishId).map((row) => Number(row.order_id))
      : [];
    const baseRating = Number(db.prepare('SELECT rating FROM dishes WHERE id = ?').get(dishId).rating);
    sendData(res, {
      reviews,
      eligibleOrders,
      reviewedOrderIds,
      reviewCount: Number(reviewSummary.count),
      rating: Number(reviewSummary.average ?? baseRating)
    });
    return;
  }

  if (dishReviewsMatch && method === 'POST') {
    if (user.role !== 'user') throw new HttpError(403, '管理员账号不能提交菜品评价');
    const dishId = Number(dishReviewsMatch[1]);
    if (!db.prepare('SELECT id FROM dishes WHERE id = ?').get(dishId)) {
      throw new HttpError(404, '菜品不存在或已被删除');
    }
    const body = await readJsonBody(req);
    const orderId = Number(body.orderId);
    const rating = Number(body.rating);
    const content = cleanString(body.content, '评价内容', { min: 1, max: 500 });
    if (!Number.isInteger(orderId) || orderId <= 0) throw new HttpError(400, '请选择已完成的订单');
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new HttpError(400, '星级需为 1 到 5 星');
    }
    const eligibleOrder = db.prepare(`
      SELECT o.id
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.id = ? AND o.user_id = ? AND o.status = 'completed' AND oi.dish_id = ?
    `).get(orderId, user.id, dishId);
    if (!eligibleOrder) throw new HttpError(403, '只有本人已完成订单中的菜品可以评价');
    const timestamp = nowIso();
    try {
      db.prepare(`
        INSERT INTO dish_reviews (user_id, dish_id, order_id, user_name, rating, content, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(user.id, dishId, orderId, user.name, rating, content, timestamp);
    } catch (error) {
      if (isUniqueConstraint(error)) throw new HttpError(409, '这笔订单中的菜品已经评价过了');
      throw error;
    }
    const review = db.prepare(`
      SELECT id, user_name, rating, content, created_at
      FROM dish_reviews WHERE user_id = ? AND dish_id = ? AND order_id = ?
    `).get(user.id, dishId, orderId);
    sendData(res, {
      review: {
        id: Number(review.id),
        userName: review.user_name,
        rating: Number(review.rating),
        content: review.content,
        createdAt: review.created_at
      }
    }, 201);
    return;
  }

  if (pathname === '/api/dishes' && method === 'GET') {
    const includeAll = user.role === 'admin' && url.searchParams.get('all') === '1';
    const category = (url.searchParams.get('category') || '').trim();
    const q = (url.searchParams.get('q') || '').trim().slice(0, 60);
    const where = [];
    const params = [];
    if (!includeAll) where.push('available = 1');
    if (category && category !== '全部') {
      where.push('category = ?');
      params.push(category);
    }
    if (q) {
      where.push('(name LIKE ? OR description LIKE ? OR badge LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    const sql = `${dishSelectSql(user.role === 'user' ? user.id : null)} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY d.sort_order ASC, d.id ASC`;
    const dishes = db.prepare(sql).all(...params).map(mapDish);
    sendData(res, { dishes });
    return;
  }

  const dishFavoriteMatch = pathname.match(/^\/api\/dishes\/(\d+)\/favorite$/);
  if (dishFavoriteMatch && (method === 'PUT' || method === 'DELETE')) {
    if (user.role !== 'user') throw new HttpError(403, '只有普通用户可以收藏菜品');
    const dishId = Number(dishFavoriteMatch[1]);
    if (!db.prepare('SELECT id FROM dishes WHERE id = ?').get(dishId)) {
      throw new HttpError(404, '菜品不存在或已被删除');
    }
    if (method === 'PUT') {
      db.prepare('INSERT OR IGNORE INTO dish_favorites (user_id, dish_id, created_at) VALUES (?, ?, ?)')
        .run(user.id, dishId, nowIso());
    } else {
      db.prepare('DELETE FROM dish_favorites WHERE user_id = ? AND dish_id = ?').run(user.id, dishId);
    }
    const dish = mapDish(getDishRow(dishId, user.id));
    sendData(res, { isFavorite: dish.isFavorite, favoriteCount: dish.favoriteCount });
    return;
  }

  if (pathname === '/api/dishes' && method === 'POST') {
    requireAdmin(user);
    const body = await readJsonBody(req);
    const name = cleanString(body.name, '菜品名称', { min: 1, max: 40 });
    const category = cleanString(body.category, '菜品分类', { min: 1, max: 30 });
    const description = cleanString(body.description, '菜品介绍', { max: 240, optional: true });
    const badge = cleanString(body.badge, '菜品标签', { max: 8, optional: true });
    const priceCents = parsePrice(body);
    const image = parseDishImage(body.image);
    const available = body.available === undefined ? 1 : availabilityValue(body.available);
    const categoryRow = db.prepare('SELECT name FROM categories WHERE name = ?').get(category);
    if (!categoryRow) throw new HttpError(400, '请选择有效的菜品分类');
    const maxSort = Number(
      db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM dishes').get().max_sort
    );
    const timestamp = nowIso();
    const result = db
      .prepare(`
        INSERT INTO dishes
          (name, category, price_cents, description, image_url, badge, available, rating, sold_count, sort_order, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 4.8, 0, ?, ?, ?)
      `)
      .run(
        name,
        category,
        priceCents,
        description,
        image,
        badge,
        available,
        maxSort + 10,
        timestamp,
        timestamp
      );
    const dish = getDishRow(Number(result.lastInsertRowid));
    sendData(res, { dish: mapDish(dish) }, 201);
    return;
  }

  const dishAvailabilityMatch = pathname.match(/^\/api\/dishes\/(\d+)\/availability$/);
  if (dishAvailabilityMatch && method === 'PATCH') {
    requireAdmin(user);
    const id = Number(dishAvailabilityMatch[1]);
    const body = await readJsonBody(req);
    const existing = db.prepare('SELECT * FROM dishes WHERE id = ?').get(id);
    if (!existing) throw new HttpError(404, '菜品不存在或已被删除');
    const available = availabilityValue(body.available);
    db.prepare('UPDATE dishes SET available = ?, updated_at = ? WHERE id = ?')
      .run(available, nowIso(), id);
    const dish = getDishRow(id);
    sendData(res, { dish: mapDish(dish) });
    return;
  }

  const dishMatch = pathname.match(/^\/api\/dishes\/(\d+)$/);
  if (dishMatch && method === 'PUT') {
    requireAdmin(user);
    const id = Number(dishMatch[1]);
    const existing = db.prepare('SELECT * FROM dishes WHERE id = ?').get(id);
    if (!existing) throw new HttpError(404, '菜品不存在或已被删除');
    const body = await readJsonBody(req);
    const name = cleanString(body.name, '菜品名称', { min: 1, max: 40 });
    const category = cleanString(body.category, '菜品分类', { min: 1, max: 30 });
    const description = cleanString(body.description, '菜品介绍', { max: 240, optional: true });
    const badge = cleanString(body.badge, '菜品标签', { max: 8, optional: true });
    const priceCents = parsePrice(body);
    const image = parseDishImage(body.image);
    const available = body.available === undefined ? existing.available : availabilityValue(body.available);
    const categoryRow = db.prepare('SELECT name FROM categories WHERE name = ?').get(category);
    if (!categoryRow) throw new HttpError(400, '请选择有效的菜品分类');
    db.prepare(`
      UPDATE dishes
      SET name = ?, category = ?, price_cents = ?, description = ?, image_url = ?,
          badge = ?, available = ?, updated_at = ?
      WHERE id = ?
    `).run(name, category, priceCents, description, image, badge, available, nowIso(), id);
    const dish = getDishRow(id);
    sendData(res, { dish: mapDish(dish) });
    return;
  }

  if (dishMatch && method === 'DELETE') {
    requireAdmin(user);
    const id = Number(dishMatch[1]);
    const existing = db.prepare('SELECT id FROM dishes WHERE id = ?').get(id);
    if (!existing) throw new HttpError(404, '菜品不存在或已被删除');
    db.prepare('DELETE FROM dishes WHERE id = ?').run(id);
    sendData(res, { deleted: true });
    return;
  }

  if (pathname === '/api/admin/orders/export.csv' && method === 'GET') {
    requireAdmin(user);
    const status = (url.searchParams.get('status') || '').trim();
    const q = (url.searchParams.get('q') || '').trim().slice(0, 60);
    const from = validateDateString(url.searchParams.get('from') || '', '开始日期');
    const to = validateDateString(url.searchParams.get('to') || '', '结束日期');
    if (from && to && from > to) throw new HttpError(400, '开始日期不能晚于结束日期');
    if (status && !ORDER_STATUSES.includes(status)) throw new HttpError(400, '订单状态不正确');

    const filters = [];
    const params = [];
    if (status) {
      filters.push('o.status = ?');
      params.push(status);
    }
    if (q) {
      const like = `%${q}%`;
      filters.push(`(o.order_no LIKE ? OR o.user_name LIKE ? OR o.user_username LIKE ?
        OR o.recipient LIKE ? OR o.phone LIKE ?
        OR EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.dish_name LIKE ?))`);
      params.push(like, like, like, like, like, like);
    }
    if (from) {
      filters.push("date(o.created_at, 'localtime') >= date(?)");
      params.push(from);
    }
    if (to) {
      filters.push("date(o.created_at, 'localtime') <= date(?)");
      params.push(to);
    }
    const rows = db.prepare(`
      SELECT o.* FROM orders o
      ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
      ORDER BY o.created_at DESC, o.id DESC
    `).all(...params);
    const orders = hydrateOrders(rows);
    const csvRows = [[
      '订单号', '下单人', '用户名', '订单状态', '用餐方式', '收货人/就餐人',
      '联系电话', '收货地址', '餐品明细', '商品件数', '订单金额(元)', '备注', '下单时间'
    ]];
    for (const order of orders) {
      csvRows.push([
        order.orderNo,
        order.userName,
        order.userUsername,
        STATUS_LABELS[order.status] || order.status,
        order.orderType === 'dine_in' ? '堂食' : '外送',
        order.recipient,
        order.phone,
        order.address,
        order.items.map((item) => `${item.dishName} × ${item.quantity}`).join('；'),
        order.itemCount,
        (order.totalCents / 100).toFixed(2),
        order.note,
        order.createdAt
      ]);
    }
    sendCsv(res, `orders-${localDateKey()}.csv`, csvRows);
    return;
  }

  if (pathname === '/api/orders' && method === 'GET') {
    const role = user.role;
    const status = (url.searchParams.get('status') || '').trim();
    const q = (url.searchParams.get('q') || '').trim().slice(0, 60);
    const from = validateDateString(url.searchParams.get('from') || '', '开始日期');
    const to = validateDateString(url.searchParams.get('to') || '', '结束日期');
    if (from && to && from > to) throw new HttpError(400, '开始日期不能晚于结束日期');
    if (status && !ORDER_STATUSES.includes(status)) throw new HttpError(400, '订单状态不正确');
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number.parseInt(url.searchParams.get('pageSize') || '30', 10) || 30)
    );

    const base = [];
    const baseParams = [];
    if (role === 'user') {
      base.push('o.user_id = ?');
      baseParams.push(user.id);
    }
    if (q) {
      const like = `%${q}%`;
      base.push(`(o.order_no LIKE ? OR o.user_name LIKE ? OR o.user_username LIKE ?
        OR o.recipient LIKE ? OR o.phone LIKE ?
        OR EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.dish_name LIKE ?))`);
      baseParams.push(like, like, like, like, like, like);
    }
    if (from) {
      base.push("date(o.created_at, 'localtime') >= date(?)");
      baseParams.push(from);
    }
    if (to) {
      base.push("date(o.created_at, 'localtime') <= date(?)");
      baseParams.push(to);
    }
    const baseWhere = base.length ? base.join(' AND ') : '1 = 1';
    const counts = getStatusCounts(baseWhere, baseParams);

    const filters = [...base];
    const params = [...baseParams];
    if (status) {
      filters.push('o.status = ?');
      params.push(status);
    }
    const where = filters.length ? filters.join(' AND ') : '1 = 1';
    const total = Number(
      db.prepare(`SELECT COUNT(*) AS count FROM orders o WHERE ${where}`).get(...params).count
    );
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const offset = (page - 1) * pageSize;
    const rows = db
      .prepare(`SELECT o.* FROM orders o WHERE ${where} ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?`)
      .all(...params, pageSize, offset);
    const orders = hydrateOrders(rows);
    sendData(res, {
      orders,
      counts,
      pagination: { page, pageSize, total, totalPages }
    });
    return;
  }

  if (pathname === '/api/orders' && method === 'POST') {
    if (user.role !== 'user') throw new HttpError(403, '管理员账号不能提交用户订单');
    const body = await readJsonBody(req);
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new HttpError(400, '餐袋是空的，请先选购菜品');
    }
    if (body.items.length > 20) throw new HttpError(400, '单笔订单最多选择 20 种菜品');
    const quantities = new Map();
    for (const item of body.items) {
      const dishId = Number(item?.dishId ?? item?.id);
      const quantity = Number(item?.quantity);
      if (!Number.isInteger(dishId) || dishId <= 0) throw new HttpError(400, '订单中包含无效菜品');
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        throw new HttpError(400, '单个菜品数量需在 1-20 之间');
      }
      quantities.set(dishId, (quantities.get(dishId) || 0) + quantity);
    }
    const totalQuantity = [...quantities.values()].reduce((sum, quantity) => sum + quantity, 0);
    if (totalQuantity > 40) throw new HttpError(400, '单笔订单菜品总数不能超过 40 份');
    const ids = [...quantities.keys()];
    const placeholders = ids.map(() => '?').join(',');
    const dishRows = db.prepare(`SELECT * FROM dishes WHERE id IN (${placeholders})`).all(...ids);
    if (dishRows.length !== ids.length) throw new HttpError(400, '部分菜品已不存在，请刷新菜单');
    const dishes = new Map(dishRows.map((row) => [Number(row.id), row]));
    for (const row of dishRows) {
      if (!row.available) throw new HttpError(409, `「${row.name}」已售罄，请调整餐袋`);
    }
    const orderType = body.orderType ?? 'delivery';
    if (!['delivery', 'dine_in'].includes(orderType)) {
      throw new HttpError(400, '请选择有效的用餐方式');
    }
    const recipient = cleanString(body.recipient, orderType === 'delivery' ? '收货人' : '就餐人', { min: 1, max: 20 });
    const phone = normalizePhone(body.phone);
    const address = orderType === 'delivery'
      ? cleanString(body.address, '收货地址', { min: 5, max: 120 })
      : '';
    const note = cleanString(body.note, '订单备注', { max: 120, optional: true });
    const items = ids.map((id) => {
      const row = dishes.get(id);
      return {
        dishId: id,
        dishName: row.name,
        category: row.category,
        image: row.image_url,
        unitPriceCents: Number(row.price_cents),
        quantity: quantities.get(id)
      };
    });
    const totalCents = items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const timestamp = nowIso();
    const orderNo = `SG${localDateKey().replaceAll('-', '')}${randomOrderSuffix(7)}`;

    db.exec('BEGIN IMMEDIATE');
    let orderId;
    try {
      const result = db
        .prepare(`
          INSERT INTO orders
            (order_no, user_id, user_name, user_username, status, total_cents, item_count,
             recipient, phone, address, order_type, note, created_at, updated_at)
          VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          orderNo,
          user.id,
          user.name,
          user.username,
          totalCents,
          itemCount,
          recipient,
          phone,
          address,
          orderType,
          note,
          timestamp,
          timestamp
        );
      orderId = Number(result.lastInsertRowid);
      const insertItem = db.prepare(`
        INSERT INTO order_items
          (order_id, dish_id, dish_name, category, image_url, unit_price_cents, quantity)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const bumpSold = db.prepare('UPDATE dishes SET sold_count = sold_count + ? WHERE id = ?');
      for (const item of items) {
        insertItem.run(
          orderId,
          item.dishId,
          item.dishName,
          item.category,
          item.image,
          item.unitPriceCents,
          item.quantity
        );
        bumpSold.run(item.quantity, item.dishId);
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    const order = getOrderById(orderId);
    sendData(res, { order }, 201);
    return;
  }

  const orderStatusMatch = pathname.match(/^\/api\/orders\/(\d+)\/status$/);
  if (orderStatusMatch && method === 'PATCH') {
    requireAdmin(user);
    const id = Number(orderStatusMatch[1]);
    const body = await readJsonBody(req);
    const status = String(body.status || '');
    if (!ORDER_STATUSES.includes(status)) throw new HttpError(400, '订单状态不正确');
    const existing = db.prepare('SELECT id FROM orders WHERE id = ?').get(id);
    if (!existing) throw new HttpError(404, '订单不存在');
    db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, nowIso(), id);
    const order = getOrderById(id);
    sendData(res, { order });
    return;
  }

  const orderMatch = pathname.match(/^\/api\/orders\/(\d+)$/);
  if (orderMatch && method === 'DELETE') {
    const id = Number(orderMatch[1]);
    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!row) throw new HttpError(404, '订单不存在');
    if (user.role !== 'admin' && Number(row.user_id) !== Number(user.id)) {
      throw new HttpError(403, '你只能删除自己的订单');
    }
    db.prepare('DELETE FROM orders WHERE id = ?').run(id);
    sendData(res, { deleted: true });
    return;
  }

  if (pathname === '/api/admin/dashboard' && method === 'GET') {
    requireAdmin(user);
    const today = db
      .prepare(`
        SELECT COUNT(*) AS orders,
               COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_cents ELSE 0 END), 0) AS revenue
        FROM orders
        WHERE date(created_at, 'localtime') = date('now', 'localtime')
      `)
      .get();
    const yesterday = db
      .prepare(`
        SELECT COUNT(*) AS orders,
               COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_cents ELSE 0 END), 0) AS revenue
        FROM orders
        WHERE date(created_at, 'localtime') = date('now', 'localtime', '-1 day')
      `)
      .get();
    const pendingOrders = Number(
      db.prepare("SELECT COUNT(*) AS count FROM orders WHERE status = 'pending'").get().count
    );
    const totalUsers = Number(
      db.prepare("SELECT COUNT(*) AS count FROM accounts WHERE role = 'user'").get().count
    );
    const totalDishes = Number(db.prepare('SELECT COUNT(*) AS count FROM dishes').get().count);
    const availableDishes = Number(
      db.prepare('SELECT COUNT(*) AS count FROM dishes WHERE available = 1').get().count
    );
    const allTime = db
      .prepare(`
        SELECT COUNT(*) AS orders,
               COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_cents ELSE 0 END), 0) AS revenue
        FROM orders
      `)
      .get();
    const statusRows = db
      .prepare('SELECT status, COUNT(*) AS count FROM orders GROUP BY status')
      .all();
    const statusCounts = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0]));
    for (const row of statusRows) statusCounts[row.status] = Number(row.count);
    statusCounts.all = ORDER_STATUSES.reduce((sum, status) => sum + statusCounts[status], 0);
    const topDishes = db
      .prepare(`
        SELECT oi.dish_name, oi.image_url, oi.category, SUM(oi.quantity) AS quantity,
               SUM(oi.quantity * oi.unit_price_cents) AS revenue
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE o.status != 'cancelled'
          AND o.created_at >= datetime('now', '-30 days')
        GROUP BY oi.dish_name, oi.image_url, oi.category
        ORDER BY quantity DESC
        LIMIT 5
      `)
      .all()
      .map((row) => ({
        name: row.dish_name,
        image: row.image_url,
        category: row.category,
        quantity: Number(row.quantity),
        revenueCents: Number(row.revenue)
      }));
    const recentRows = db
      .prepare('SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 6')
      .all();
    const recentOrders = hydrateOrders(recentRows);
    const weekly = getDashboardWeekly();
    sendData(res, {
      stats: {
        todayOrders: Number(today.orders),
        todayRevenueCents: Number(today.revenue),
        todayOrderChange: percentChange(Number(today.orders), Number(yesterday.orders)),
        todayRevenueChange: percentChange(Number(today.revenue), Number(yesterday.revenue)),
        pendingOrders,
        totalUsers,
        totalDishes,
        availableDishes,
        totalOrders: Number(allTime.orders),
        totalRevenueCents: Number(allTime.revenue)
      },
      statusCounts,
      topDishes,
      recentOrders,
      weekly
    });
    return;
  }

  if (pathname === '/api/admin/users' && method === 'GET') {
    requireAdmin(user);
    const q = (url.searchParams.get('q') || '').trim().slice(0, 60);
    const where = ["a.role = 'user'"];
    const params = [];
    if (q) {
      where.push('(a.name LIKE ? OR a.username LIKE ? OR a.phone LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    const rows = db
      .prepare(`
        SELECT a.id, a.username, a.name, a.phone, a.address, a.avatar_url, a.created_at,
               COUNT(o.id) AS order_count,
               COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total_cents ELSE 0 END), 0) AS total_spent,
               SUM(CASE WHEN o.status IN ('pending', 'preparing', 'delivering') THEN 1 ELSE 0 END) AS active_orders,
               MAX(o.created_at) AS last_order_at
        FROM accounts a
        LEFT JOIN orders o ON o.user_id = a.id
        WHERE ${where.join(' AND ')}
        GROUP BY a.id
        ORDER BY a.created_at DESC, a.id DESC
      `)
      .all(...params);
    const users = rows.map((row) => ({
      id: Number(row.id),
      username: row.username,
      name: row.name,
      phone: row.phone,
      address: row.address,
      avatar: row.avatar_url || '',
      createdAt: row.created_at,
      orderCount: Number(row.order_count),
      totalSpentCents: Number(row.total_spent),
      activeOrders: Number(row.active_orders || 0),
      lastOrderAt: row.last_order_at
    }));
    sendData(res, { users });
    return;
  }

  const adminUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
  if (adminUserMatch && method === 'DELETE') {
    requireAdmin(user);
    const id = Number(adminUserMatch[1]);
    const row = db.prepare('SELECT id, role, avatar_url FROM accounts WHERE id = ?').get(id);
    if (!row) throw new HttpError(404, '用户不存在');
    if (row.role !== 'user') throw new HttpError(400, '该账号不是普通用户，无法在此删除');
    db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
    removeStoredAvatar(row.avatar_url);
    sendData(res, { deleted: true });
    return;
  }

  if (pathname === '/api/admin/admins' && method === 'GET') {
    requireAdmin(user);
    const admins = db
      .prepare("SELECT * FROM accounts WHERE role = 'admin' ORDER BY created_at ASC, id ASC")
      .all()
      .map(mapAccount);
    sendData(res, { admins });
    return;
  }

  if (pathname === '/api/admin/admins' && method === 'POST') {
    requireAdmin(user);
    const body = await readJsonBody(req);
    const username = validateUsername(body.username);
    const password = validatePassword(body.password);
    const name = cleanString(body.name, '管理员姓名', { min: 1, max: 20 });
    const phone = normalizePhone(body.phone);
    const existing = db.prepare('SELECT id FROM accounts WHERE username = ?').get(username);
    if (existing) throw new HttpError(409, '该用户名已被使用');
    const timestamp = nowIso();
    let id;
    try {
      const result = db
        .prepare(`
          INSERT INTO accounts (username, password_hash, role, name, phone, address, created_at, updated_at)
          VALUES (?, ?, 'admin', ?, ?, '', ?, ?)
        `)
        .run(username, hashPassword(password), name, phone, timestamp, timestamp);
      id = Number(result.lastInsertRowid);
    } catch (error) {
      if (isUniqueConstraint(error)) throw new HttpError(409, '该用户名已被使用');
      throw error;
    }
    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
    sendData(res, { account: mapAccount(account) }, 201);
    return;
  }

  const adminMatch = pathname.match(/^\/api\/admin\/admins\/(\d+)$/);
  if (adminMatch && method === 'PUT') {
    requireAdmin(user);
    const id = Number(adminMatch[1]);
    const existing = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
    if (!existing || existing.role !== 'admin') throw new HttpError(404, '管理员不存在');
    const body = await readJsonBody(req);
    const username = validateUsername(body.username);
    const name = cleanString(body.name, '管理员姓名', { min: 1, max: 20 });
    const phone = normalizePhone(body.phone);
    const duplicate = db
      .prepare('SELECT id FROM accounts WHERE username = ? AND id != ?')
      .get(username, id);
    if (duplicate) throw new HttpError(409, '该用户名已被使用');
    const password = body.password ? validatePassword(body.password) : '';
    try {
      if (password) {
        db.prepare(`
          UPDATE accounts SET username = ?, name = ?, phone = ?, password_hash = ?, updated_at = ?
          WHERE id = ?
        `).run(username, name, phone, hashPassword(password), nowIso(), id);
      } else {
        db.prepare(`
          UPDATE accounts SET username = ?, name = ?, phone = ?, updated_at = ?
          WHERE id = ?
        `).run(username, name, phone, nowIso(), id);
      }
    } catch (error) {
      if (isUniqueConstraint(error)) throw new HttpError(409, '该用户名已被使用');
      throw error;
    }
    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
    sendData(res, { account: mapAccount(account) });
    return;
  }

  if (adminMatch && method === 'DELETE') {
    requireAdmin(user);
    const id = Number(adminMatch[1]);
    if (id === user.id) throw new HttpError(400, '不能删除当前登录的管理员账号');
    const existing = db.prepare('SELECT id, role, avatar_url FROM accounts WHERE id = ?').get(id);
    if (!existing || existing.role !== 'admin') throw new HttpError(404, '管理员不存在');
    const adminCount = Number(
      db.prepare("SELECT COUNT(*) AS count FROM accounts WHERE role = 'admin'").get().count
    );
    if (adminCount <= 1) throw new HttpError(400, '系统至少需要保留一名管理员');
    db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
    removeStoredAvatar(existing.avatar_url);
    sendData(res, { deleted: true });
    return;
  }

  throw new HttpError(404, '接口不存在');
}

function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendError(res, 405, 'Method Not Allowed');
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    sendError(res, 400, 'Bad Request');
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  const filePath = path.resolve(PUBLIC_DIR, `.${pathname}`);
  const normalizedRoot = PUBLIC_DIR.toLowerCase().endsWith(path.sep)
    ? PUBLIC_DIR.toLowerCase()
    : `${PUBLIC_DIR.toLowerCase()}${path.sep}`;
  if (!filePath.toLowerCase().startsWith(normalizedRoot)) {
    sendError(res, 403, 'Forbidden');
    return;
  }
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.writeHead(404, {
      ...SECURITY_HEADERS,
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>页面不存在</title>
      <body style="font-family:sans-serif;padding:10vh;background:#f7f2e9;color:#1f2a22">
      <h1 style="font-size:42px">404</h1><p>这道菜不在菜单里。</p><a href="/" style="color:#b8503a">回到首页</a></body></html>`);
    return;
  }
  if (!stat.isFile()) {
    sendError(res, 404, 'Not Found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isHtml = ext === '.html';
  const isStylesheet = ext === '.css';
  const isScript = ext === '.js' || ext === '.mjs';
  const cacheControl = isHtml
    ? 'no-store'
    : isStylesheet || isScript
      ? 'no-cache, must-revalidate'
      : 'public, max-age=604800';
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Cache-Control': cacheControl
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
  stream.pipe(res);
}

const server = http.createServer(async (req, res) => {
  const startedAt = Date.now();
  let url;
  try {
    url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  } catch {
    sendError(res, 400, 'Bad Request');
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    try {
      await handleApi(req, res, url);
    } catch (error) {
      if (res.headersSent) {
        res.end();
        return;
      }
      if (error instanceof HttpError) {
        sendError(res, error.status, error.message);
      } else {
        console.error('API error:', error);
        sendError(res, 500, '服务暂时出了点问题，请稍后再试');
      }
    }
    return;
  }

  if (url.pathname === '/api') {
    sendError(res, 404, '接口不存在');
    return;
  }
  serveStatic(req, res, url);
  if (process.env.REQUEST_LOG === '1') {
    console.log(`${req.method} ${url.pathname} ${Date.now() - startedAt}ms`);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  食光里 · 网上订餐管理系统`);
  console.log(`  Local:   http://${HOST}:${PORT}`);
  console.log(`  Database: ${dbFile}\n`);
});

function shutdown() {
  server.close(() => {
    try {
      db.close();
    } catch {
      // Ignore close errors during shutdown.
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
