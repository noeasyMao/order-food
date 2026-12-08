import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword, randomOrderSuffix } from './security.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.dirname(here);
const defaultDataDir = path.join(projectRoot, 'data');
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : defaultDataDir;
export const dbFile = process.env.DB_FILE
  ? path.resolve(process.env.DB_FILE)
  : path.join(dataDir, 'app.db');

fs.mkdirSync(path.dirname(dbFile), { recursive: true });

export const db = new DatabaseSync(dbFile);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

db.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_account ON sessions(account_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS dishes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    price_cents INTEGER NOT NULL CHECK (price_cents > 0),
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    badge TEXT NOT NULL DEFAULT '',
    available INTEGER NOT NULL DEFAULT 1,
    rating REAL NOT NULL DEFAULT 4.8,
    sold_count INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_dishes_category ON dishes(category);
  CREATE INDEX IF NOT EXISTS idx_dishes_available ON dishes(available);

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT NOT NULL UNIQUE,
    user_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
    user_name TEXT NOT NULL,
    user_username TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'preparing', 'delivering', 'completed', 'cancelled')),
    total_cents INTEGER NOT NULL,
    item_count INTEGER NOT NULL,
    recipient TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    order_type TEXT NOT NULL DEFAULT 'delivery'
      CHECK (order_type IN ('delivery', 'dine_in')),
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
  CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
  CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    dish_id INTEGER,
    dish_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    unit_price_cents INTEGER NOT NULL,
    quantity INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

  CREATE TABLE IF NOT EXISTS dish_favorites (
    user_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    dish_id INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, dish_id)
  );
  CREATE INDEX IF NOT EXISTS idx_dish_favorites_dish ON dish_favorites(dish_id);

  CREATE TABLE IF NOT EXISTS dish_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    dish_id INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    user_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, dish_id, order_id)
  );
  CREATE INDEX IF NOT EXISTS idx_dish_reviews_dish ON dish_reviews(dish_id, created_at DESC);
`);

const accountColumns = db.prepare('PRAGMA table_info(accounts)').all();
if (!accountColumns.some((column) => column.name === 'avatar_url')) {
  db.exec("ALTER TABLE accounts ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''");
}
const orderColumns = db.prepare('PRAGMA table_info(orders)').all();
if (!orderColumns.some((column) => column.name === 'order_type')) {
  db.exec("ALTER TABLE orders ADD COLUMN order_type TEXT NOT NULL DEFAULT 'delivery' CHECK (order_type IN ('delivery', 'dine_in'))");
}

const nowIso = () => new Date().toISOString();
const daysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString();

const seedAccounts = [
  {
    username: 'admin',
    password: 'admin123',
    role: 'admin',
    name: '陈屿',
    phone: '13800001111',
    address: '',
    daysAgo: 180
  },
  {
    username: 'manager',
    password: 'admin123',
    role: 'admin',
    name: '苏禾',
    phone: '13800002222',
    address: '',
    daysAgo: 96
  },
  {
    username: 'user',
    password: 'user123',
    role: 'user',
    name: '林小满',
    phone: '13900003333',
    address: '杭州市西湖区文三路 88 号 晴川公寓 3 幢 602',
    daysAgo: 88
  },
  {
    username: 'yutong',
    password: 'user123',
    role: 'user',
    name: '周雨桐',
    phone: '13700004444',
    address: '杭州市拱墅区湖墅南路 36 号 2 单元 1502',
    daysAgo: 42
  },
  {
    username: 'zhiwei',
    password: 'user123',
    role: 'user',
    name: '许知味',
    phone: '13600005555',
    address: '杭州市滨江区江南大道 199 号 星澜府 8 幢 901',
    daysAgo: 23
  },
  {
    username: 'yinuo',
    password: 'user123',
    role: 'user',
    name: '陈一诺',
    phone: '13500006666',
    address: '杭州市上城区望江东路 18 号 云栖里 5 幢 302',
    daysAgo: 9
  }
];

const seedCategories = [
  { name: '招牌热菜', description: '灶火正旺，香气先到', sortOrder: 10 },
  { name: '暖心主食', description: '一碗一碟，踏实落胃', sortOrder: 20 },
  { name: '清爽轻食', description: '轻盈一点，也认真一点', sortOrder: 30 },
  { name: '汤羹', description: '慢慢煨出的温柔', sortOrder: 40 },
  { name: '甜点饮品', description: '给这一餐留一点甜', sortOrder: 50 }
];

const seedDishes = [
  {
    name: '蜜汁炭烤肋排',
    category: '招牌热菜',
    priceCents: 6800,
    description: '慢烤三小时，刷上桂花蜜与黑椒汁。边缘微焦，肉汁被完整锁住。',
    image: '/assets/dishes/beef.jpg',
    badge: '主厨推荐',
    available: 1,
    rating: 4.9,
    soldCount: 328,
    sortOrder: 10
  },
  {
    name: '红烧狮子头',
    category: '招牌热菜',
    priceCents: 4600,
    description: '手打肉圆配清甜时蔬，以老抽与冰糖收出琥珀色浓汁。',
    image: '/assets/dishes/dumplings.jpg',
    badge: '招牌',
    available: 1,
    rating: 4.8,
    soldCount: 256,
    sortOrder: 20
  },
  {
    name: '炭烤孜然肉串',
    category: '招牌热菜',
    priceCents: 4200,
    description: '孜然与辣椒面在炭火上翻出香气，外焦里嫩，配一口冰饮刚好。',
    image: '/assets/dishes/skewers.jpg',
    badge: '人气',
    available: 1,
    rating: 4.8,
    soldCount: 412,
    sortOrder: 30
  },
  {
    name: '黑椒牛肉拼盘',
    category: '招牌热菜',
    priceCents: 5800,
    description: '厚切牛肉配烤时蔬与黑椒酱汁，一人食也足够丰盛。',
    image: '/assets/dishes/meatball.jpg',
    badge: '',
    available: 0,
    rating: 4.7,
    soldCount: 147,
    sortOrder: 40
  },
  {
    name: '柠檬鸡丝炒饭',
    category: '暖心主食',
    priceCents: 3200,
    description: '粒粒分明的香米，拌入手撕鸡丝、青柠皮与一点点小米辣。',
    image: '/assets/dishes/gongbao.jpg',
    badge: '清新',
    available: 1,
    rating: 4.7,
    soldCount: 189,
    sortOrder: 50
  },
  {
    name: '黄金虾仁炒饭',
    category: '暖心主食',
    priceCents: 3200,
    description: '现剥虾仁、土鸡蛋与隔夜香米同炒，锅气十足，简单却满足。',
    image: '/assets/dishes/friedrice.jpg',
    badge: '',
    available: 1,
    rating: 4.8,
    soldCount: 301,
    sortOrder: 60
  },
  {
    name: '豚骨叉烧拉面',
    category: '暖心主食',
    priceCents: 3800,
    description: '十二小时豚骨高汤，配炙烤叉烧、溏心蛋与爽脆笋干。',
    image: '/assets/dishes/noodles.jpg',
    badge: '暖胃',
    available: 1,
    rating: 4.9,
    soldCount: 367,
    sortOrder: 70
  },
  {
    name: '鲜肉灌汤蒸饺',
    category: '暖心主食',
    priceCents: 2600,
    description: '薄透面皮包住鲜肉与清汤，现蒸上桌，先咬小口再喝汤。',
    image: '/assets/dishes/wonton.jpg',
    badge: '',
    available: 1,
    rating: 4.7,
    soldCount: 224,
    sortOrder: 80
  },
  {
    name: '缤纷田园沙拉',
    category: '清爽轻食',
    priceCents: 2800,
    description: '当季蔬果与烤南瓜，淋上蜂蜜油醋汁，清脆、酸甜、没有负担。',
    image: '/assets/dishes/broccoli.jpg',
    badge: '轻负担',
    available: 1,
    rating: 4.6,
    soldCount: 118,
    sortOrder: 90
  },
  {
    name: '牛油果藜麦能量碗',
    category: '清爽轻食',
    priceCents: 3600,
    description: '藜麦、牛油果、鹰嘴豆与樱桃番茄，一碗装下今日份好状态。',
    image: '/assets/dishes/vegetables.jpg',
    badge: '',
    available: 1,
    rating: 4.7,
    soldCount: 96,
    sortOrder: 100
  },
  {
    name: '意式番茄浓汤',
    category: '汤羹',
    priceCents: 2200,
    description: '熟成番茄慢熬成沙，点一勺淡奶油与罗勒，酸甜温润。',
    image: '/assets/dishes/tomatosoup.jpg',
    badge: '',
    available: 1,
    rating: 4.7,
    soldCount: 205,
    sortOrder: 110
  },
  {
    name: '番茄菌菇炖汤',
    category: '汤羹',
    priceCents: 2600,
    description: '六种菌菇与番茄同炖，汤色清亮，鲜味一层一层铺开。',
    image: '/assets/dishes/chickensoup.jpg',
    badge: '慢炖',
    available: 1,
    rating: 4.8,
    soldCount: 173,
    sortOrder: 120
  },
  {
    name: '莓果芝士蛋糕',
    category: '甜点饮品',
    priceCents: 2800,
    description: '绵密芝士夹着酸甜莓果，冷藏后入口像一小片粉色的云。',
    image: '/assets/dishes/dessert.jpg',
    badge: '新品',
    available: 1,
    rating: 4.9,
    soldCount: 88,
    sortOrder: 130
  },
  {
    name: '焦糖香草圣代',
    category: '甜点饮品',
    priceCents: 2000,
    description: '香草冰淇淋淋上现熬焦糖，撒一点海盐，甜得刚刚好。',
    image: '/assets/dishes/pudding.jpg',
    badge: '',
    available: 1,
    rating: 4.7,
    soldCount: 142,
    sortOrder: 140
  },
  {
    name: '青柠薄荷气泡水',
    category: '甜点饮品',
    priceCents: 1600,
    description: '现挤青柠汁、手拍薄荷与细密气泡，清爽得像一阵风。',
    image: '/assets/dishes/sparkling.jpg',
    badge: '',
    available: 1,
    rating: 4.8,
    soldCount: 231,
    sortOrder: 150
  },
  {
    name: '洛神花特调',
    category: '甜点饮品',
    priceCents: 1800,
    description: '洛神花、陈皮与冰糖冷萃，酸甜明亮，收尾有一点点花香。',
    image: '/assets/dishes/plumdrink.jpg',
    badge: '',
    available: 1,
    rating: 4.7,
    soldCount: 167,
    sortOrder: 160
  },
  {
    name: '葱油鸡腿饭',
    category: '暖心主食',
    priceCents: 3600,
    description: '鸡腿煎至外皮金黄，淋上葱油酱汁，配一碗热腾腾的米饭。',
    image: '/assets/dishes/beef.jpg',
    badge: '暖心推荐',
    available: 1,
    rating: 4.8,
    soldCount: 0,
    sortOrder: 170
  },
  {
    name: '黑松露蘑菇意面',
    category: '暖心主食',
    priceCents: 4200,
    description: '奶油蘑菇酱裹住弹牙意面，点缀黑松露香气，浓郁而不腻。',
    image: '/assets/dishes/noodles.jpg',
    badge: '新品',
    available: 1,
    rating: 4.8,
    soldCount: 0,
    sortOrder: 180
  },
  {
    name: '香煎三文鱼沙拉',
    category: '清爽轻食',
    priceCents: 4800,
    description: '香煎三文鱼搭配鲜脆时蔬与柠檬油醋汁，清爽又满足。',
    image: '/assets/dishes/broccoli.jpg',
    badge: '轻食',
    available: 1,
    rating: 4.9,
    soldCount: 0,
    sortOrder: 190
  },
  {
    name: '柚香脆皮豆腐',
    category: '清爽轻食',
    priceCents: 2600,
    description: '外酥里嫩的豆腐配上清新柚子酱，酸甜开胃。',
    image: '/assets/dishes/vegetables.jpg',
    badge: '',
    available: 1,
    rating: 4.7,
    soldCount: 0,
    sortOrder: 200
  },
  {
    name: '酸菜牛肉粉',
    category: '暖心主食',
    priceCents: 3400,
    description: '牛骨汤底鲜香醇厚，酸菜爽脆解腻，配上滑溜米粉。',
    image: '/assets/dishes/gongbao.jpg',
    badge: '人气',
    available: 1,
    rating: 4.8,
    soldCount: 0,
    sortOrder: 210
  },
  {
    name: '鲜虾云吞面',
    category: '暖心主食',
    priceCents: 3200,
    description: '鲜虾猪肉云吞配细面与清鲜高汤，每一口都热乎妥帖。',
    image: '/assets/dishes/wonton.jpg',
    badge: '',
    available: 1,
    rating: 4.8,
    soldCount: 0,
    sortOrder: 220
  },
  {
    name: '紫菜蛋花汤',
    category: '汤羹',
    priceCents: 1400,
    description: '紫菜与蛋花在清汤中轻轻舒展，简单鲜美，暖胃刚好。',
    image: '/assets/dishes/chickensoup.jpg',
    badge: '',
    available: 1,
    rating: 4.6,
    soldCount: 0,
    sortOrder: 230
  },
  {
    name: '南瓜浓汤',
    category: '汤羹',
    priceCents: 1800,
    description: '南瓜慢煮打成细腻浓汤，带着自然清甜与淡淡奶香。',
    image: '/assets/dishes/tomatosoup.jpg',
    badge: '',
    available: 1,
    rating: 4.7,
    soldCount: 0,
    sortOrder: 240
  },
  {
    name: '桂花酒酿小圆子',
    category: '甜点饮品',
    priceCents: 2200,
    description: '软糯小圆子浸在温润酒酿里，撒上桂花，清甜暖心。',
    image: '/assets/dishes/pudding.jpg',
    badge: '手作甜品',
    available: 1,
    rating: 4.8,
    soldCount: 0,
    sortOrder: 250
  },
  {
    name: '杨枝甘露',
    category: '甜点饮品',
    priceCents: 2400,
    description: '芒果与西柚果肉配上椰奶西米，清凉酸甜，果香十足。',
    image: '/assets/dishes/plumdrink.jpg',
    badge: '清爽',
    available: 1,
    rating: 4.9,
    soldCount: 0,
    sortOrder: 260
  }
];

function seedDatabase() {
  db.exec('BEGIN');
  try {
    const insertAccount = db.prepare(`
      INSERT INTO accounts (username, password_hash, role, name, phone, address, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const accountMap = new Map();
    for (const account of seedAccounts) {
      const createdAt = daysAgo(account.daysAgo);
      const result = insertAccount.run(
        account.username,
        hashPassword(account.password),
        account.role,
        account.name,
        account.phone,
        account.address,
        createdAt,
        nowIso()
      );
      accountMap.set(account.username, { ...account, id: Number(result.lastInsertRowid), createdAt });
    }

    const insertCategory = db.prepare(
      'INSERT INTO categories (name, description, sort_order) VALUES (?, ?, ?)'
    );
    for (const category of seedCategories) {
      insertCategory.run(category.name, category.description, category.sortOrder);
    }

    const insertDish = db.prepare(`
      INSERT INTO dishes
        (name, category, price_cents, description, image_url, badge, available, rating, sold_count, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const dishMap = new Map();
    const now = nowIso();
    for (const dish of seedDishes) {
      const result = insertDish.run(
        dish.name,
        dish.category,
        dish.priceCents,
        dish.description,
        dish.image,
        dish.badge,
        dish.available,
        dish.rating,
        dish.soldCount,
        dish.sortOrder,
        now,
        now
      );
      dishMap.set(dish.name, { ...dish, id: Number(result.lastInsertRowid) });
    }

    const insertOrder = db.prepare(`
      INSERT INTO orders
        (order_no, user_id, user_name, user_username, status, total_cents, item_count,
         recipient, phone, address, note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertItem = db.prepare(`
      INSERT INTO order_items
        (order_id, dish_id, dish_name, category, image_url, unit_price_cents, quantity)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const seedOrders = [
      {
        username: 'yutong',
        hoursAgo: 0.65,
        status: 'preparing',
        items: [['豚骨叉烧拉面', 1], ['青柠薄荷气泡水', 1]],
        note: '拉面请多加一份笋干，谢谢。'
      },
      {
        username: 'zhiwei',
        hoursAgo: 0.18,
        status: 'pending',
        items: [['柠檬鸡丝炒饭', 1], ['青柠薄荷气泡水', 1]],
        note: '不要香菜，谢谢。'
      },
      {
        username: 'zhiwei',
        hoursAgo: 2.1,
        status: 'delivering',
        items: [['蜜汁炭烤肋排', 1], ['黄金虾仁炒饭', 1], ['意式番茄浓汤', 1]],
        note: ''
      },
      {
        username: 'yinuo',
        hoursAgo: 0.35,
        status: 'completed',
        items: [['缤纷田园沙拉', 1], ['番茄菌菇炖汤', 1]],
        note: '不要香菜。'
      },
      {
        username: 'user',
        hoursAgo: 1.7,
        status: 'pending',
        items: [['炭烤孜然肉串', 1], ['意式番茄浓汤', 1], ['青柠薄荷气泡水', 1]],
        note: '送到前台即可。'
      },
      {
        username: 'user',
        hoursAgo: 26,
        status: 'completed',
        items: [['黄金虾仁炒饭', 1], ['番茄菌菇炖汤', 1]],
        note: ''
      },
      {
        username: 'user',
        hoursAgo: 76,
        status: 'completed',
        items: [['鲜肉灌汤蒸饺', 1], ['莓果芝士蛋糕', 1], ['青柠薄荷气泡水', 1]],
        note: '餐具一份。'
      },
      {
        username: 'yutong',
        hoursAgo: 51,
        status: 'completed',
        items: [['牛油果藜麦能量碗', 1], ['洛神花特调', 1]],
        note: ''
      },
      {
        username: 'zhiwei',
        hoursAgo: 128,
        status: 'cancelled',
        items: [['红烧狮子头', 1], ['柠檬鸡丝炒饭', 1]],
        note: '临时有事，申请取消。'
      },
      {
        username: 'yinuo',
        hoursAgo: 7.2,
        status: 'completed',
        items: [['炭烤孜然肉串', 1], ['柠檬鸡丝炒饭', 1], ['焦糖香草圣代', 1]],
        note: ''
      },
      {
        username: 'user',
        hoursAgo: 98,
        status: 'completed',
        items: [['豚骨叉烧拉面', 1], ['缤纷田园沙拉', 1]],
        note: ''
      }
    ];

    for (const order of seedOrders) {
      const account = accountMap.get(order.username);
      const items = order.items.map(([name, quantity]) => {
        const dish = dishMap.get(name);
        return { ...dish, quantity };
      });
      const totalCents = items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
      const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
      const createdAt = new Date(Date.now() - order.hoursAgo * 3600 * 1000).toISOString();
      const orderNo = `SG${createdAt.slice(0, 10).replaceAll('-', '')}${randomOrderSuffix(5)}`;
      const result = insertOrder.run(
        orderNo,
        account.id,
        account.name,
        account.username,
        order.status,
        totalCents,
        itemCount,
        account.name,
        account.phone,
        account.address,
        order.note,
        createdAt,
        createdAt
      );
      const orderId = Number(result.lastInsertRowid);
      for (const item of items) {
        insertItem.run(
          orderId,
          item.id,
          item.name,
          item.category,
          item.image,
          item.priceCents,
          item.quantity
        );
      }
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const accountCount = Number(db.prepare('SELECT COUNT(*) AS count FROM accounts').get().count);
if (accountCount === 0) {
  seedDatabase();
}

const insertMissingDish = db.prepare(`
  INSERT INTO dishes
    (name, category, price_cents, description, image_url, badge, available, rating, sold_count, sort_order, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
for (const dish of seedDishes.slice(16)) {
  const exists = db.prepare('SELECT id FROM dishes WHERE name = ?').get(dish.name);
  if (exists) continue;
  const timestamp = nowIso();
  insertMissingDish.run(
    dish.name,
    dish.category,
    dish.priceCents,
    dish.description,
    dish.image,
    dish.badge,
    dish.available,
    dish.rating,
    dish.soldCount,
    dish.sortOrder,
    timestamp,
    timestamp
  );
}

export { nowIso };
