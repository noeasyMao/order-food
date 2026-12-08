# 食光里 · 网上订餐管理系统

一套面向单店餐饮场景的 Web 网上订餐与运营管理系统。系统区分 **普通用户** 与 **管理员** 两类角色，覆盖注册登录、菜单浏览、在线订餐、订单跟踪、菜品维护、用户管理、管理员维护与订单处理等完整业务闭环。

界面采用温暖克制的餐饮品牌视觉，支持桌面端与移动端；订单系统 API 使用 Node.js 内置模块，智能菜品推荐由独立 FastAPI 服务调用本机 Ollama。
![经营概览](./docs/screenshots/dashboard.jpg)

## 功能清单

### 普通用户

- 自主注册账号，注册后自动登录；
- 修改个人昵称、手机号、默认收货地址；
- 上传头像图片或选择预设头像；
- 修改登录密码，并自动注销其他设备的会话；
- 浏览今日菜单，按分类筛选、关键词搜索、按人气/价格排序；
- 查看菜品详情、浏览其他食客评价；本人订单完成后可在“我的订单”提交文字与星级评价；
- 收藏菜品、查看收藏人数，并按收藏数量排序菜单；
- 首页展示结合已完成订单历史的 Ollama 智能菜品推荐；无历史订单时从热门菜品中随机推荐；
- 选择菜品加入餐袋；
- 调整餐袋数量，选择堂食或外送并提交订单；
- 查看本人全部订单及订单进度（待接单 / 制作中 / 配送中 / 已完成 / 已取消）；
- 查看订单详情，删除本人订单记录。

### 管理员

- 登录后台，查看经营概览：今日营业额、订单量、待接单、注册用户、7 日营业趋势、订单状态分布、热销菜品、最新订单；
- 菜品信息新增、修改、删除；
- 按分类、供应状态、关键词筛选菜品；
- 快捷上架 / 下架菜品；
- 订单查询：按状态、订单号/顾客/手机号/菜品关键词、日期范围组合筛选；
- 查看各菜品收藏人数与全店收藏总数，按当前订单筛选条件导出 CSV；
- 处理订单：接单制作、交给配送、确认送达、取消订单、删除记录；
- 查看用户资料、消费数据、进行中订单，删除用户；
- 管理员信息新增、修改、删除；
- 保护机制：不能删除当前登录账号，系统至少保留一名管理员。

### 通用

- Cookie + 数据库会话登录；
- 服务端角色鉴权、参数校验与价格重算；
- 支持堂食与外送两种订单方式，历史订单保留用餐方式快照；
- 密码 scrypt 加盐哈希存储；
- 响应式布局、模态框、抽屉式餐袋、Toast 提示、空状态与骨架屏；
- SQLite 数据持久化，首次启动自动建表与填充演示数据。

## 快速启动

环境要求：**Node.js >= 22.5**（项目使用内置 `node:sqlite`，无需安装任何依赖）。本项目已在 Node.js 24.21.0 下测试。

```bash

npm start

# 或直接
node server.js
```
另一种方式：（两步）

第一步：（两者选其一）

1:需要本地ollama模型-模型自行选择，替换下方名称即可

$env:AI_PROVIDER = "ollama"
$env:OLLAMA_MODEL = "qwen2.5:1.5b"
.\.venv\Scripts\python.exe -m uvicorn ai_service.main:app --host 127.0.0.1 --port 8001

2:调用deepseek-需要API（写入环境变量或者直接写入代码中）

$env:AI_PROVIDER = "deepseek"
.\.venv\Scripts\python.exe -m uvicorn ai_service.main:app --host 127.0.0.1 --port 8001

第二步：

另开一个终端：开启手机端页面-需在同一wifi下

$env:HOST = "0.0.0.0"
$env:PORT = "4173"
npm start


打开 <http://127.0.0.1:4173>。
手机端打开：http://IP地址:4173（IP地址自行查看本机地址）

首次运行会自动创建 `data/app.db` 并写入演示数据。建议使用以下账号体验：

| 角色 | 用户名 | 密码 | 入口 |
| --- | --- | --- | --- |
| 管理员 | `admin` | `admin123` | 登录后进入经营概览 |
| 普通用户 | `user` | `user123` | 登录后进入今日菜单 |

> 演示数据还包含管理员 `manager`，以及顾客 `yutong`、`zhiwei`、`yinuo`，密码分别与对应角色默认密码一致。所有人物、订单与经营数据均为虚构，仅用于展示。

### 可选环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `4173` | HTTP 端口 |
| `HOST` | `127.0.0.1` | 监听地址；局域网访问可设为 `0.0.0.0` |
| `DATA_DIR` | `./data` | 数据目录 |
| `DB_FILE` | `./data/app.db` | 指定数据库文件 |
| `AI_RECOMMENDER_URL` | `http://127.0.0.1:8000/api/ai/recommend` | Node.js 转发到 FastAPI 的内网地址 |





推荐模型默认由 Ollama 本地运行。也可在 FastAPI 启动环境设置 `AI_PROVIDER=deepseek`，并确保 `DEEPSEEK_API_KEY` 已设置；DeepSeek 模型默认使用 `deepseek-chat`。切换只影响后端配置，不会在页面显示模型选择或 API Key。修改环境变量后重启 FastAPI。可通过 `AI_PROVIDER=ollama` 切回本地 Ollama，两个 provider 都可分别通过 `OLLAMA_MODEL` / `DEEPSEEK_MODEL` 配置模型名。首页“换一批”会排除上一批菜品再请求推荐，直到可选菜品不足时才允许重复。

Windows PowerShell 示例（使用已配置在环境中的 `DEEPSEEK_API_KEY`，不要把 Key 写进代码或命令）：

```powershell
$env:AI_PROVIDER = "deepseek"
uvicorn ai_service.main:app --host 127.0.0.1 --port 8000
```

推荐服务从已完成订单读取菜品快照名称，伪 SQL 如下：

```sql
SELECT oi.dish_name, SUM(oi.quantity) AS quantity, MAX(o.created_at) AS last_ordered_at
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.id
WHERE o.user_id = :user_id
GROUP BY oi.dish_id, oi.dish_name
ORDER BY last_ordered_at DESC, quantity DESC;
```

历史菜品按当前账号关联的订单明细汇总（使用下单时菜名快照）；上架菜品来自 `dishes` 表的 `available = 1` 记录。没有历史菜品时，从 `sold_count` 排名前十的菜品里随机抽取候选，再交给模型推荐。

## 重新生成演示数据

停止服务后删除数据库文件，再次启动即可重新建表并写入种子数据：

```powershell
Remove-Item .\data\app.db* -Force
npm start
```

## 测试

```bash
npm test
```

`tests/smoke.mjs` 会使用临时数据库和随机端口启动一个独立服务，完成 API 集成检查，结束后自动清理。覆盖：

- 匿名访问与登录态鉴权；
- 普通用户/管理员权限隔离；
- 注册、重复用户名、删除用户后禁止登录；
- 资料修改、密码修改与旧密码失效；
- 菜单可用性、售罄菜品不可下单；
- 服务端订单总价计算、堂食/外送提交校验与订单删除；
- 管理员订单状态/关键词/日期查询；
- 完成订单后评价资格、星级范围、评价可见性与重复评价限制；
- 菜品收藏去重、用户收藏状态、收藏数量与管理员 CSV 导出和表格公式防护；
- 菜品新增、修改、上下架、删除；
- 管理员新增、修改、删除及自我保护；
- 登出后会话失效等。

此外，开发过程中已使用 Chromium 自动化完成两条完整 UI 链路验收：管理员新增/删除菜品、查看与筛选订单、注册/删除用户；用户浏览菜单、加购、返回修改、结算下单、查看详情与删除订单、资料保存、退出登录，以及移动端布局和侧边导航交互。

## 技术方案

| 层次 | 实现 |
| --- | --- |
| 前端 | 原生 HTML / CSS / ES Modules，无构建步骤；自绘 SVG 图标；Hash 路由 + 页面级模块 |
| 后端 | Node.js `node:http`，REST 风格 JSON API |
| 数据库 | Node.js 内置 `node:sqlite`（WAL 模式） |
| 认证 | 随机 256-bit Token，数据库保存 SHA-256 摘要，HttpOnly + SameSite=Lax Cookie |
| 密码 | `crypto.scrypt` + 每账号随机盐，常数时间比较 |
| 安全 | 服务端角色校验、参数化 SQL、CSP、安全响应头、服务端价格重算、登录限流 |
| 图片 | Unsplash 免版权餐饮摄影，本地静态资源；无外链依赖 |

## 项目结构

```
.
├─ server.js                  # HTTP 服务、REST API、静态资源与鉴权
├─ lib/
│  ├─ db.js                   # SQLite 建表、连接与演示数据
│  └─ security.js             # scrypt、Token、订单号
├─ public/
│  ├─ index.html              # 单页入口
│  ├─ styles/                 # 设计令牌、认证、用户端、后台样式
│  ├─ js/
│  │  ├─ app.js               # 路由、登录态与全局交互
│  │  ├─ shell.js             # 侧边栏、顶部栏、购物袋角标
│  │  ├─ cart.js              # 餐袋抽屉与结算流程
│  │  ├─ api.js / state.js    # 请求封装、会话态与本地餐袋
│  │  ├─ ui.js / utils.js     # 弹窗、Toast、格式化工具
│  │  ├─ components/          # 后台订单详情组件
│  │  └─ views/               # 登录、菜单、订单、资料、后台各页面
│  └─ assets/dishes/          # 菜品图片与占位图
├─ tests/smoke.mjs            # 无第三方依赖的 API 集成测试
├─ docs/                      # 设计说明与界面截图
└─ data/                      # 运行时生成 SQLite 数据库
```

## 数据模型

```text
accounts 1 ─── n sessions
accounts 1 ─── n orders 1 ─── n order_items
categories 1 ─── n dishes
accounts n ─── n dishes（dish_favorites）
accounts 1 ─── n dish_reviews ─── 1 dishes
```

- `accounts`：统一账号表，`role` 区分 `admin` / `user`，保存头像路径或预设头像；
- `sessions`：只保存会话 Token 的 SHA-256 摘要，支持过期清理；
- `dishes`：价格以「分」存储，含分类、简介、图片、角标、供应状态、销量；
- `orders`：保存下单用户快照、订单方式、配送信息快照、状态、总价与件数；
- `order_items`：保存菜品名称、分类、图片、成交单价与数量快照，菜品删除不会破坏历史订单；
- `dish_favorites`：每位用户对每道菜最多收藏一次，菜单与后台菜品列表读取实时收藏数；
- `dish_reviews`：保存订单完成后提交的 1–5 星评价；评价对登录用户可见，删除订单不删除已发布评价；
- 删除用户时 `orders.user_id` 置空，但保留 `user_name` / `user_username` 快照。

## 主要 API

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 公开 | 用户注册 |
| POST | `/api/auth/login` | 公开 | 登录 |
| POST | `/api/auth/logout` | 登录 | 登出 |
| GET | `/api/auth/me` | 登录 | 当前账号 |
| PUT | `/api/profile` | 登录 | 修改个人资料 |
| PUT | `/api/profile/password` | 登录 | 修改密码 |
| GET | `/api/categories` | 登录 | 分类及在售数量 |
| GET | `/api/dishes` | 登录 | 菜单列表，支持 `category`、`q`，管理员可加 `all=1` |
| POST | `/api/ai/recommend` | 用户 | 请求体 `{ "user_id": 3 }`；返回三道推荐菜、简短理由及是否无历史订单 |
| GET | `/api/dishes/:id/reviews` | 登录 | 菜品评价、评分汇总、当前用户可评价的已完成订单及已评价订单 ID |
| POST | `/api/dishes/:id/reviews` | 用户 | 对本人已完成订单中的菜品提交星级与文字评价 |
| PUT/DELETE | `/api/dishes/:id/favorite` | 用户 | 收藏 / 取消收藏，返回收藏状态与人数 |
| POST | `/api/dishes` | 管理员 | 新增菜品 |
| PUT | `/api/dishes/:id` | 管理员 | 修改菜品 |
| PATCH | `/api/dishes/:id/availability` | 管理员 | 上下架 |
| DELETE | `/api/dishes/:id` | 管理员 | 删除菜品 |
| GET | `/api/orders` | 登录 | 用户订单 / 管理员全部订单，支持状态、关键词、日期、分页 |
| GET | `/api/admin/orders/export.csv` | 管理员 | 按状态、关键词、日期筛选导出 CSV |
| POST | `/api/orders` | 用户 | 提交订单（服务端校验价格与供应状态） |
| PATCH | `/api/orders/:id/status` | 管理员 | 更新订单状态 |
| DELETE | `/api/orders/:id` | 本人/管理员 | 删除订单记录 |
| GET | `/api/admin/dashboard` | 管理员 | 经营概览数据 |
| GET | `/api/admin/users` | 管理员 | 用户列表 |
| DELETE | `/api/admin/users/:id` | 管理员 | 删除用户 |
| GET/POST | `/api/admin/admins` | 管理员 | 管理员列表 / 新增 |
| PUT/DELETE | `/api/admin/admins/:id` | 管理员 | 修改 / 删除管理员 |

## 设计说明

更完整的需求分析、E-R 关系、表结构、业务流程、接口设计与测试记录见 [docs/课程设计说明.md](docs/课程设计说明.md)。

## 安全与部署提示

当前配置适合本地课程演示：

- 默认通过 HTTP 运行，部署到公网时应置于 HTTPS 反向代理之后，并为会话 Cookie 增加 `Secure`；
- 上线前应修改所有演示账号密码，并移除演示数据；
- 登录失败限流目前保存在进程内存中，生产环境建议使用 Redis 等共享存储；
- 建议定期备份 `data/app.db`；
- 当前应用监听 `127.0.0.1`，如需局域网访问请显式设置 `HOST=0.0.0.0`。

## 图片来源

菜品与登录页摄影图片来自 [Unsplash](https://unsplash.com/)，遵循 [Unsplash License](https://unsplash.com/license)，仅用于本项目界面演示。界面、标识、菜品文案与业务数据均为原创或虚构。