import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.dirname(here);
const dbFile = path.join(projectRoot, 'data', `smoke-${Date.now()}.db`);
const startedLogs = [];
let aiMockStatus = 200;
let aiMockPayload = { recommendations: [], historyEmpty: false, message: '' };
let aiMockRequest = null;

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = address.port;
      server.close(() => resolve(port));
    });
  });
}

const aiServer = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  aiMockRequest = {
    method: req.method,
    url: req.url,
    body: JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  };
  res.writeHead(aiMockStatus, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(aiMockPayload));
});
await new Promise((resolve) => aiServer.listen(0, '127.0.0.1', resolve));
const aiPort = aiServer.address().port;
const port = await getFreePort();
const base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ['server.js'], {
  cwd: projectRoot,
  env: {
    ...process.env,
    PORT: String(port),
    HOST: '127.0.0.1',
    DB_FILE: dbFile,
    AI_RECOMMENDER_URL: `http://127.0.0.1:${aiPort}/api/ai/recommend`
  },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', (chunk) => startedLogs.push(chunk.toString()));
child.stderr.on('data', (chunk) => startedLogs.push(chunk.toString()));

async function waitForServer() {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Server did not start in time.\n' + startedLogs.join(''));
}

class Client {
  constructor(name) {
    this.name = name;
    this.cookies = new Map();
  }

  cookieHeader() {
    return [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
  }

  storeCookies(response) {
    const values = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [response.headers.get('set-cookie')].filter(Boolean);
    for (const raw of values) {
      const [pair, ...attributes] = raw.split(';');
      const index = pair.indexOf('=');
      if (index === -1) continue;
      const key = pair.slice(0, index);
      const value = pair.slice(index + 1);
      const expired = attributes.some((attribute) => /max-age=0/i.test(attribute.trim()));
      if (!value || expired) this.cookies.delete(key);
      else this.cookies.set(key, value);
    }
  }

  async request(method, endpoint, body) {
    const headers = { Accept: 'application/json' };
    const cookie = this.cookieHeader();
    if (cookie) headers.Cookie = cookie;
    const options = { method, headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const response = await fetch(base + endpoint, options);
    this.storeCookies(response);
    let payload = null;
    const text = await response.text();
    if (text) {
      try { payload = JSON.parse(text); } catch { payload = { raw: text }; }
    }
    return { status: response.status, body: payload, headers: response.headers };
  }

  get(endpoint) { return this.request('GET', endpoint); }
  post(endpoint, body) { return this.request('POST', endpoint, body); }
  put(endpoint, body) { return this.request('PUT', endpoint, body); }
  patch(endpoint, body) { return this.request('PATCH', endpoint, body); }
  delete(endpoint) { return this.request('DELETE', endpoint); }
}

let checks = 0;
function ok(condition, message) {
  assert.ok(condition, message);
  checks += 1;
  console.log('  ✓ ' + message);
}

function expectStatus(result, status, message) {
  assert.equal(result.status, status, `${message} (got ${result.status}: ${JSON.stringify(result.body)})`);
  checks += 1;
  console.log('  ✓ ' + message);
}

const stamp = Date.now().toString(36);
const testUsername = `tester_${stamp}`;
const testAdminUsername = `admin_${stamp}`;

try {
  await waitForServer();
  console.log('\nAPI smoke tests');

  const anonymous = new Client('anonymous');
  const user = new Client('user');
  const admin = new Client('admin');

  expectStatus(await anonymous.get('/api/health'), 200, 'health endpoint responds');
  const homepage = await anonymous.get('/');
  ok(
    /img-src[^;]*\bblob:/.test(homepage.headers.get('content-security-policy') || ''),
    'CSP permits local avatar image previews'
  );
  expectStatus(await anonymous.get('/api/dishes'), 401, 'anonymous cannot read dishes');
  expectStatus(await anonymous.post('/api/ai/recommend', { user_id: 3 }), 401, 'anonymous cannot request AI recommendations');
  expectStatus(await anonymous.get('/api/admin/dashboard'), 401, 'anonymous cannot read dashboard');

  let result = await user.post('/api/auth/login', { username: 'user', password: 'user123' });
  expectStatus(result, 200, 'normal user can log in');
  assert.equal(result.body.data.account.role, 'user');
  checks += 1;
  const userId = result.body.data.account.id;

  result = await user.get('/api/dishes');
  expectStatus(result, 200, 'user can load the menu');
  const availableDishes = result.body.data.dishes;
  ok(availableDishes.length === 25, 'menu returns all available seed dishes');
  ok(availableDishes.every((dish) => dish.available === true), 'menu items are available');
  ok(availableDishes.every((dish) => Number.isInteger(dish.favoriteCount) && dish.isFavorite === false), 'menu includes favorite totals and user state');

  const dishA = availableDishes[0];
  result = await user.post('/api/ai/recommend', { user_id: userId + 1 });
  expectStatus(result, 403, 'user cannot request recommendations for another account');
  aiMockPayload = {
    recommendations: [
      { id: dishA.id, name: dishA.name, priceCents: dishA.priceCents, image: dishA.image, reason: '符合你的口味' },
      { id: availableDishes[1].id, name: availableDishes[1].name, priceCents: availableDishes[1].priceCents, image: availableDishes[1].image, reason: '本店人气菜品' },
      { id: availableDishes[2].id, name: availableDishes[2].name, priceCents: availableDishes[2].priceCents, image: availableDishes[2].image, reason: '适合搭配主食' }
    ],
    historyEmpty: false,
    message: ''
  };
  result = await user.post('/api/ai/recommend', { user_id: userId });
  expectStatus(result, 200, 'logged-in user can request AI recommendations');
  ok(aiMockRequest.url === '/api/ai/recommend' && aiMockRequest.body.user_id === userId, 'recommendation proxy forwards the authenticated user ID to FastAPI');
  result = await user.post('/api/ai/recommend', { user_id: userId, exclude_dish_ids: [dishA.id, 'invalid', -1, dishA.id] });
  expectStatus(result, 200, 'user can request another recommendation batch');
  ok(aiMockRequest.body.exclude_dish_ids.length === 1 && aiMockRequest.body.exclude_dish_ids[0] === dishA.id, 'recommendation proxy forwards unique valid excluded dish IDs only');
  ok(result.body.data.recommendations.length === 3, 'recommendation proxy returns three dishes');
  aiMockStatus = 503;
  aiMockPayload = { detail: 'AI推荐暂时不可用' };
  result = await user.post('/api/ai/recommend', { user_id: userId });
  expectStatus(result, 200, 'AI service failure does not fail the application endpoint');
  ok(result.body.data.message === 'AI推荐暂时不可用', 'AI service failure returns the fallback message');
  aiMockStatus = 200;
  result = await user.put('/api/dishes/' + dishA.id + '/favorite', {});
  expectStatus(result, 200, 'user can favorite a dish');
  ok(result.body.data.isFavorite && result.body.data.favoriteCount === 1, 'favorite response includes updated state and count');
  result = await user.put('/api/dishes/' + dishA.id + '/favorite', {});
  ok(result.body.data.favoriteCount === 1, 'repeating favorite does not duplicate the record');
  result = await user.get('/api/dishes');
  ok(result.body.data.dishes.find((dish) => dish.id === dishA.id).isFavorite, 'menu marks the current user favorite');
  result = await user.delete('/api/dishes/' + dishA.id + '/favorite');
  ok(!result.body.data.isFavorite && result.body.data.favoriteCount === 0, 'user can remove a favorite');
  result = await user.put('/api/dishes/' + dishA.id + '/favorite', {});
  ok(result.body.data.favoriteCount === 1, 'favorite can be added again');
  result = await anonymous.put('/api/dishes/' + dishA.id + '/favorite', {});
  expectStatus(result, 401, 'anonymous cannot favorite a dish');

  result = await user.get('/api/categories');
  expectStatus(result, 200, 'user can load categories');
  ok(result.body.data.categories.length === 5, 'all five categories are returned');

  result = await user.get('/api/admin/dashboard');
  expectStatus(result, 403, 'normal user is denied dashboard access');
  result = await user.post('/api/dishes', { name: 'x', category: '招牌热菜', price: 1 });
  expectStatus(result, 403, 'normal user cannot create dishes');
  result = await user.get('/api/admin/users');
  expectStatus(result, 403, 'normal user cannot list users');

  result = await user.get('/api/orders?pageSize=100');
  expectStatus(result, 200, 'user can read own order history');
  const initialOrderCount = result.body.data.orders.length;
  const ownOrderId = result.body.data.orders[0].id;

  result = await user.put('/api/profile', {
    name: '林小满',
    phone: '13900003333',
    address: '杭州市西湖区文三路 88 号 晴川公寓 3 幢 602'
  });
  expectStatus(result, 200, 'user can update their profile');
  assert.equal(result.body.data.account.name, '林小满');
  checks += 1;

  result = await user.put('/api/profile/avatar', { avatar: 'preset:cat' });
  expectStatus(result, 200, 'user can select a preset avatar');
  assert.equal(result.body.data.account.avatar, 'preset:cat');
  checks += 1;

  const tinyJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAA//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AI9//9k=';
  result = await user.put('/api/profile/avatar', { avatar: tinyJpeg });
  expectStatus(result, 200, 'user can upload an avatar image');
  ok(result.body.data.account.avatar.startsWith('/uploads/avatars/'), 'uploaded avatar is stored as a local image');

  result = await user.put('/api/profile/avatar', { avatar: 'preset:unknown' });
  expectStatus(result, 400, 'unknown avatar presets are rejected');
  result = await user.put('/api/profile/avatar', { avatar: '' });
  expectStatus(result, 200, 'user can remove their custom avatar');
  assert.equal(result.body.data.account.avatar, '');
  checks += 1;

  result = await user.put('/api/profile/password', {
    currentPassword: 'user123',
    newPassword: 'user456'
  });
  expectStatus(result, 200, 'user can change their password');
  result = await user.post('/api/auth/login', { username: 'user', password: 'user456' });
  expectStatus(result, 200, 'new password can be used to log in');
  result = await user.post('/api/auth/login', { username: 'user', password: 'user123' });
  expectStatus(result, 401, 'old password stops working after change');
  result = await user.put('/api/profile/password', {
    currentPassword: 'user456',
    newPassword: 'user123'
  });
  expectStatus(result, 200, 'password can be changed back');
  result = await user.post('/api/auth/login', { username: 'user', password: 'user123' });
  expectStatus(result, 200, 'original password works again');

  result = await user.post('/api/auth/login', { username: 'user', password: 'bad-password' });
  expectStatus(result, 401, 'incorrect password is rejected');

  const dishB = availableDishes[1];
  result = await user.post('/api/orders', {
    items: [
      { dishId: dishA.id, quantity: 2 },
      { dishId: dishB.id, quantity: 1 }
    ],
    recipient: '林小满',
    phone: '13900003333',
    address: '杭州市西湖区文三路 88 号 晴川公寓 3 幢 602',
    note: 'API smoke test order'
  });
  expectStatus(result, 201, 'user can submit an order');
  const newOrder = result.body.data.order;
  ok(newOrder.totalCents === dishA.priceCents * 2 + dishB.priceCents, 'order total is calculated server-side');
  ok(newOrder.status === 'pending', 'new order starts as pending');
  ok(newOrder.orderType === 'delivery', 'omitted order type defaults to delivery');
  ok(newOrder.orderNo.startsWith('SG'), 'order number is generated');
  result = await user.post('/api/dishes/' + dishA.id + '/reviews', {
    orderId: newOrder.id,
    rating: 5,
    content: 'Pending order review'
  });
  expectStatus(result, 403, 'user cannot review before the order is completed');
  result = await user.post('/api/orders', {
    items: [{ dishId: dishA.id, quantity: 1 }],
    orderType: 'dine_in',
    recipient: '林小满',
    phone: '13900003333',
    address: ''
  });
  expectStatus(result, 201, 'user can submit a dine-in order without a delivery address');
  const dineInOrder = result.body.data.order;
  ok(dineInOrder.orderType === 'dine_in' && dineInOrder.address === '', 'dine-in mode is saved without an address');
  result = await user.delete('/api/orders/' + dineInOrder.id);
  expectStatus(result, 200, 'user can delete a dine-in order');

  result = await user.post('/api/orders', {
    items: [{ dishId: dishA.id, quantity: 1 }],
    orderType: 'invalid',
    recipient: '林小满',
    phone: '13900003333',
    address: '杭州市西湖区文三路 88 号'
  });
  expectStatus(result, 400, 'invalid order type is rejected');

  result = await user.post('/api/orders', {
    items: [{ dishId: dishA.id, quantity: 1 }],
    orderType: 'delivery',
    recipient: '林小满',
    phone: '13900003333',
    address: ''
  });
  expectStatus(result, 400, 'delivery orders still require an address');

  result = await user.get('/api/orders?pageSize=100');
  ok(result.body.data.orders.length === initialOrderCount + 1, 'new order appears in user history');

  result = await user.delete('/api/orders/' + newOrder.id);
  expectStatus(result, 200, 'user can delete their own order');
  result = await user.delete('/api/orders/' + ownOrderId);
  expectStatus(result, 200, 'user can delete another own order record');
  result = await user.get('/api/orders?pageSize=100');
  ok(result.body.data.orders.length === initialOrderCount - 1, 'deleted order is removed from history');

  result = await admin.post('/api/auth/login', { username: 'admin', password: 'admin123' });
  expectStatus(result, 200, 'admin can log in');
  assert.equal(result.body.data.account.role, 'admin');
  checks += 1;

  result = await admin.get('/api/admin/dashboard');
  expectStatus(result, 200, 'admin can read dashboard');
  const dashboard = result.body.data;
  ok(dashboard.weekly.length === 7, 'dashboard contains seven days of chart data');
  ok(dashboard.statusCounts.all >= 1, 'dashboard contains order status counts');
  ok(Array.isArray(dashboard.topDishes), 'dashboard returns popular dishes');

  result = await admin.get('/api/dishes?all=1');
  expectStatus(result, 200, 'admin can list all dishes');
  const allDishes = result.body.data.dishes;
  ok(allDishes.length >= 26, 'admin list includes all 26 seed dishes');
  const additionalDishNames = [
    '葱油鸡腿饭',
    '黑松露蘑菇意面',
    '香煎三文鱼沙拉',
    '柚香脆皮豆腐',
    '酸菜牛肉粉',
    '鲜虾云吞面',
    '紫菜蛋花汤',
    '南瓜浓汤',
    '桂花酒酿小圆子',
    '杨枝甘露'
  ];
  ok(
    additionalDishNames.every((name) => allDishes.some((dish) => dish.name === name)),
    'all ten additional seed dishes are available to admins'
  );
  const unavailableDish = allDishes.find((dish) => !dish.available);
  ok(Boolean(unavailableDish), 'sold-out dish is present for admin');

  result = await user.post('/api/orders', {
    items: [{ dishId: unavailableDish.id, quantity: 1 }],
    recipient: '林小满',
    phone: '13900003333',
    address: '杭州市西湖区文三路 88 号 晴川公寓 3 幢 602'
  });
  expectStatus(result, 409, 'sold-out dish cannot be ordered');

  result = await admin.get('/api/orders?pageSize=100');
  expectStatus(result, 200, 'admin can list all orders');
  const allOrders = result.body.data.orders;
  const otherOrder = allOrders.find((order) => order.userUsername !== 'user');
  ok(Boolean(otherOrder), 'admin sees orders from multiple users');
  if (otherOrder) {
    result = await user.delete('/api/orders/' + otherOrder.id);
    expectStatus(result, 403, 'user cannot delete another user\'s order');
  }

  result = await admin.get('/api/orders?status=completed&q=' + encodeURIComponent('林小满'));
  expectStatus(result, 200, 'admin can query orders by status and keyword');
  ok(result.body.data.orders.every((order) => order.status === 'completed'), 'status filter is respected');
  const today = new Date();
  const dateString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  result = await admin.get('/api/orders?from=' + dateString + '&to=' + dateString);
  expectStatus(result, 200, 'admin can query orders by date range');
  ok(result.body.data.orders.length > 0, 'date range returns today orders');

  result = await user.post('/api/orders', {
    items: [{ dishId: dishA.id, quantity: 1 }],
    recipient: '林小满',
    phone: '13900003333',
    address: '杭州市西湖区文三路 88 号 晴川公寓 3 幢 602',
    note: '=SUM(1,1)'
  });
  expectStatus(result, 201, 'user can create an order for review eligibility test');
  const reviewOrder = result.body.data.order;
  result = await admin.patch('/api/orders/' + reviewOrder.id + '/status', { status: 'completed' });
  expectStatus(result, 200, 'admin can mark review test order completed');
  const reviewer = new Client('review reader');
  expectStatus(await reviewer.post('/api/auth/login', { username: 'yutong', password: 'user123' }), 200, 'another user can log in to read reviews');
  result = await user.post('/api/dishes/' + dishA.id + '/reviews', {
    orderId: reviewOrder.id,
    rating: 6,
    content: 'Invalid rating'
  });
  expectStatus(result, 400, 'review rating must be between one and five stars');
  result = await reviewer.post('/api/dishes/' + dishA.id + '/reviews', {
    orderId: reviewOrder.id,
    rating: 5,
    content: 'Not this user’s order'
  });
  expectStatus(result, 403, 'another user cannot review someone else’s completed order');
  result = await user.post('/api/dishes/' + dishA.id + '/reviews', {
    orderId: reviewOrder.id,
    rating: 5,
    content: '味道很好，值得推荐'
  });
  expectStatus(result, 201, 'owner can review a dish from a completed order');
  result = await user.get('/api/dishes/' + dishA.id + '/reviews');
  expectStatus(result, 200, 'reviewer can read their review state');
  ok(result.body.data.reviewedOrderIds.includes(reviewOrder.id), 'review state includes the completed order already reviewed');
  ok(!result.body.data.eligibleOrders.some((order) => order.id === reviewOrder.id), 'reviewed order is no longer eligible for another review');
  result = await user.post('/api/dishes/' + dishA.id + '/reviews', {
    orderId: reviewOrder.id,
    rating: 4,
    content: '重复评价'
  });
  expectStatus(result, 409, 'same order dish cannot be reviewed twice');
  result = await reviewer.get('/api/dishes/' + dishA.id + '/reviews');
  expectStatus(result, 200, 'other users can read dish reviews');
  ok(result.body.data.reviews.some((review) => review.content === '味道很好，值得推荐'), 'review is visible to other users');
  ok(result.body.data.reviewCount >= 1 && result.body.data.rating === 5, 'review count and average rating are returned');
  result = await admin.get('/api/dishes?all=1');
  ok(result.body.data.dishes.find((dish) => dish.id === dishA.id).favoriteCount === 1, 'admin dish list includes favorite totals');
  result = await reviewer.get('/api/admin/orders/export.csv');
  expectStatus(result, 403, 'normal user cannot export orders');
  result = await admin.get('/api/admin/orders/export.csv?status=completed&q=' + encodeURIComponent(reviewOrder.orderNo));
  expectStatus(result, 200, 'admin can export filtered orders as CSV');
  ok((result.headers.get('content-type') || '').includes('text/csv'), 'order export has CSV content type');
  ok(result.body.raw.includes(reviewOrder.orderNo), 'CSV export includes the filtered order');
  ok(result.body.raw.includes("'=SUM(1,1)"), 'CSV export neutralizes spreadsheet formulas');
  result = await user.delete('/api/orders/' + reviewOrder.id);
  expectStatus(result, 200, 'user can delete the order after reviewing');
  result = await reviewer.get('/api/dishes/' + dishA.id + '/reviews');
  ok(result.body.data.reviews.some((review) => review.content === '味道很好，值得推荐'), 'published review remains visible after order deletion');

  result = await admin.get('/api/admin/users');
  expectStatus(result, 200, 'admin can list users');
  ok(result.body.data.users.length >= 4, 'user list contains seeded accounts');

  result = await admin.post('/api/dishes', {
    name: '测试菜品_' + stamp,
    category: '招牌热菜',
    price: 12.34,
    description: 'API smoke test dish',
    badge: '测试',
    image: '/assets/dishes/beef.jpg',
    available: true
  });
  expectStatus(result, 201, 'admin can create a dish');
  const createdDish = result.body.data.dish;
  ok(createdDish.priceCents === 1234, 'dish price is stored in cents');

  result = await admin.put('/api/dishes/' + createdDish.id, {
    name: '测试菜品_更新_' + stamp,
    category: '汤羹',
    price: 23.45,
    description: 'Updated smoke test dish',
    badge: '新品',
    image: '/assets/dishes/broccoli.jpg',
    available: false
  });
  expectStatus(result, 200, 'admin can update a dish');
  assert.equal(result.body.data.dish.category, '汤羹');
  checks += 1;

  result = await admin.patch('/api/dishes/' + createdDish.id + '/availability', { available: true });
  expectStatus(result, 200, 'admin can toggle dish availability');
  ok(result.body.data.dish.available === true, 'dish becomes available');

  result = await admin.post('/api/dishes', {
    name: '',
    category: '招牌热菜',
    price: -1
  });
  expectStatus(result, 400, 'invalid dish payload is rejected');

  result = await admin.delete('/api/dishes/' + createdDish.id);
  expectStatus(result, 200, 'admin can delete a dish');
  result = await admin.get('/api/dishes?all=1');
  ok(!result.body.data.dishes.some((dish) => dish.id === createdDish.id), 'deleted dish is gone');

  result = await admin.post('/api/admin/admins', {
    username: testAdminUsername,
    password: 'admin-test-123',
    name: '测试管理员',
    phone: '18800001111'
  });
  expectStatus(result, 201, 'admin can create another admin');
  const createdAdmin = result.body.data.account;
  const newAdmin = new Client('new admin');
  result = await newAdmin.post('/api/auth/login', { username: testAdminUsername, password: 'admin-test-123' });
  expectStatus(result, 200, 'new admin can log in');
  result = await admin.put('/api/admin/admins/' + createdAdmin.id, {
    username: testAdminUsername + '_v2',
    name: '测试管理员更新',
    phone: '18800002222',
    password: 'admin-test-456'
  });
  expectStatus(result, 200, 'admin can update another admin');
  result = await newAdmin.post('/api/auth/login', { username: testAdminUsername + '_v2', password: 'admin-test-456' });
  expectStatus(result, 200, 'updated admin credentials work');

  result = await admin.delete('/api/admin/admins/' + createdAdmin.id);
  expectStatus(result, 200, 'admin can delete another admin');
  result = await admin.post('/api/auth/login', { username: 'admin', password: 'admin123' });
  expectStatus(result, 200, 'current admin can re-authenticate');
  const currentAdmin = result.body.data.account;
  result = await admin.delete('/api/admin/admins/' + currentAdmin.id);
  expectStatus(result, 400, 'admin cannot delete their own account');

  result = await anonymous.post('/api/auth/register', {
    username: testUsername,
    password: 'tester123',
    name: '测试用户',
    phone: '18800003333',
    address: '杭州市测试路 1 号'
  });
  expectStatus(result, 201, 'public registration creates a user');
  const testUser = result.body.data.account;
  ok(testUser.role === 'user', 'registered account has user role');

  result = await anonymous.post('/api/auth/register', {
    username: testUsername,
    password: 'tester123',
    name: '重复用户',
    phone: '18800004444'
  });
  expectStatus(result, 409, 'duplicate username is rejected');

  result = await admin.get('/api/admin/users?q=' + encodeURIComponent(testUsername));
  expectStatus(result, 200, 'admin can search users');
  ok(result.body.data.users.some((entry) => entry.id === testUser.id), 'new user appears in admin user list');

  result = await admin.delete('/api/admin/users/' + testUser.id);
  expectStatus(result, 200, 'admin can delete a user');
  result = await anonymous.post('/api/auth/login', { username: testUsername, password: 'tester123' });
  expectStatus(result, 401, 'deleted user cannot log in');

  result = await admin.post('/api/auth/logout', {});
  expectStatus(result, 200, 'admin can log out');
  result = await admin.get('/api/admin/dashboard');
  expectStatus(result, 401, 'logged-out admin session is invalid');

  console.log(`\nAll ${checks} checks passed.\n`);
} finally {
  child.kill('SIGTERM');
  aiServer.close();
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 2000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  for (const suffix of ['', '-wal', '-shm']) {
    try { fs.rmSync(dbFile + suffix, { force: true }); } catch { /* ignore */ }
  }
}
