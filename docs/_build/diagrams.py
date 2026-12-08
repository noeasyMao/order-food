"""Diagram engine + all figures for the 食光里 report (Pillow based)."""
from pathlib import Path
import math

from PIL import Image, ImageChops, ImageDraw, ImageFont

OUT = Path(__file__).parent / "dg"
OUT.mkdir(exist_ok=True)

INK = "#1b2431"
MUTED = "#55637a"
LINE = "#7d8aa0"
GREEN = "#2f6b4f"
GREEN_FILL = "#e9f2ec"
TERRA = "#a9503a"
TERRA_FILL = "#fbece7"
BLUE = "#1f5f8b"
BLUE_FILL = "#e8f1f8"
GOLD = "#8a6a12"
GOLD_FILL = "#fdf5e0"
GREY_FILL = "#f1f4f8"
FONT_DIR = Path("C:/Windows/Fonts")
SS = 2
ANCHOR = {"middle": "mm", "start": "lm", "end": "rm"}


def _blend(fg, bg, alpha):
    f, b = fg.lstrip("#"), bg.lstrip("#")
    fr, fg_, fb = int(f[0:2], 16), int(f[2:4], 16), int(f[4:6], 16)
    br, bg_, bb = int(b[0:2], 16), int(b[2:4], 16), int(b[4:6], 16)
    return "#%02x%02x%02x" % (int(fr * alpha + br * (1 - alpha)),
                              int(fg_ * alpha + bg_ * (1 - alpha)),
                              int(fb * alpha + bb * (1 - alpha)))


class S:
    def __init__(self, w, h, bg="#ffffff"):
        self.w, self.h = w, h
        self.img = Image.new("RGB", (w * SS, h * SS), bg)
        self.d = ImageDraw.Draw(self.img)
        self._fonts = {}

    def font(self, size, weight="400"):
        key = (size, weight)
        if key not in self._fonts:
            name = "msyhbd.ttc" if weight in ("600", "700") else "msyh.ttc"
            self._fonts[key] = ImageFont.truetype(str(FONT_DIR / name), int(round(size * SS)))
        return self._fonts[key]

    def tw(self, s, size):
        return self.d.textlength(str(s), font=self.font(size)) / SS

    def rect(self, x, y, w, h, fill="#ffffff", stroke=LINE, rx=10, sw=1.7, dash=None, op=None):
        X, Y, W, H = x * SS, y * SS, w * SS, h * SS
        SW = max(1, int(sw * SS))
        f = fill
        if f and f != "none" and op is not None:
            f = _blend(fill, "#ffffff", op)
        if f and f != "none" and not dash:
            self.d.rounded_rectangle([X, Y, X + W, Y + H], radius=rx * SS, fill=f,
                                     outline=stroke, width=SW)
        elif f and f != "none":
            self.d.rectangle([X, Y, X + W, Y + H], fill=f)
        if dash:
            self._dash_rect(X, Y, W, H, stroke, SW, dash)
        elif not f or f == "none":
            self.d.rounded_rectangle([X, Y, X + W, Y + H], radius=rx * SS,
                                     outline=stroke, width=SW)

    def _dash_rect(self, X, Y, W, H, color, sw, dash):
        parts = dash.split()
        on, off = float(parts[0]) * SS, float(parts[1]) * SS
        for seg in ((X, Y, X + W, Y), (X + W, Y, X + W, Y + H),
                    (X + W, Y + H, X, Y + H), (X, Y + H, X, Y)):
            self._dash_seg(*seg, color=color, width=sw, on=on, off=off)

    def _dash_seg(self, x1, y1, x2, y2, color, width, on=8, off=6):
        dist = math.hypot(x2 - x1, y2 - y1)
        if dist == 0:
            return
        dx, dy = (x2 - x1) / dist, (y2 - y1) / dist
        pos = 0.0
        while pos < dist:
            end = min(pos + on, dist)
            self.d.line([(x1 + dx * pos, y1 + dy * pos), (x1 + dx * end, y1 + dy * end)],
                        fill=color, width=max(1, int(width)))
            pos = end + off

    def line(self, x1, y1, x2, y2, color=LINE, sw=1.6, dash=None):
        if dash:
            parts = dash.split()
            self._dash_seg(x1 * SS, y1 * SS, x2 * SS, y2 * SS, color, max(1, int(sw * SS)),
                           float(parts[0]) * SS, float(parts[1]) * SS)
        else:
            self.d.line([x1 * SS, y1 * SS, x2 * SS, y2 * SS], fill=color, width=max(1, int(sw * SS)))

    def txt(self, x, y, s, size=21, weight="400", anchor="middle", fill=INK, rot=None, op=1):
        f = self.font(size, weight)
        color = fill if op >= 1 else _blend(fill, "#ffffff", op)
        s = str(s)
        if rot:
            wpx = int(self.d.textlength(s, font=f)) + 40
            hpx = int(size * 2.4 * SS)
            tmp = Image.new("RGBA", (wpx, hpx), (0, 0, 0, 0))
            ImageDraw.Draw(tmp).text((hpx / 2, hpx / 2 - 2), s, font=f, fill=color, anchor="lm")
            tmp = tmp.rotate(rot, expand=True, resample=Image.BICUBIC)
            self.img.paste(tmp, (int(x * SS - tmp.width / 2), int(y * SS - tmp.height / 2)), tmp)
            return
        self.d.text((x * SS, y * SS), s, font=f, fill=color, anchor=ANCHOR[anchor])

    def block(self, cx, cy, lines, size=21, lh=None, weight="400", fill=INK, anchor="middle"):
        lh = lh or size * 1.34
        y0 = cy - (len(lines) - 1) * lh / 2
        for i, l in enumerate(lines):
            self.txt(cx, y0 + i * lh, l, size, weight, anchor, fill)

    def box(self, x, y, w, h, lines, fill="#ffffff", stroke=LINE, size=20, weight="400",
            tcolor=INK, rx=10, sw=1.7, dash=None, lh=None):
        self.rect(x, y, w, h, fill, stroke, rx, sw, dash)
        self.block(x + w / 2, y + h / 2, lines, size, lh, weight, tcolor)

    def arrow(self, pts, color=LINE, dash=None, sw=1.9, label=None, lpos=None,
              lsize=18, both=False):
        P = [(x * SS, y * SS) for x, y in pts]
        SW = max(1, int(sw * SS))
        for i in range(len(P) - 1):
            if dash:
                parts = dash.split()
                self._dash_seg(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], color, SW,
                               float(parts[0]) * SS, float(parts[1]) * SS)
            else:
                self.d.line([P[i], P[i + 1]], fill=color, width=SW, joint="curve")
        self._head(P[-2], P[-1], color, sw)
        if both:
            self._head(P[1], P[0], color, sw)
        if label:
            lx, ly = lpos if lpos else ((pts[0][0] + pts[-1][0]) / 2, (pts[0][1] + pts[-1][1]) / 2)
            half = (self.tw(label, lsize) + 12) / 2
            lx = max(18 + half, min(self.w - 18 - half, lx))
            f = self.font(lsize, "500")
            bb = self.d.textbbox((0, 0), label, font=f, anchor="mm")
            self.d.rectangle([lx * SS - bb[2] / 2 + bb[0] / 2 - 5, ly * SS - bb[3] / 2 + bb[1] / 2 - 4,
                              lx * SS + bb[2] / 2 + bb[0] / 2 + 5, ly * SS + bb[3] / 2 + bb[1] / 2 + 4],
                             fill="#ffffff")
            self.txt(lx, ly, label, lsize, "500", "middle", MUTED)

    def _head(self, p0, p1, color, sw):
        ang = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
        L = min(max(7 * SS, 2.2 * sw * SS), 13 * SS)
        sp = math.radians(25)
        a = (p1[0] - L * math.cos(ang - sp), p1[1] - L * math.sin(ang - sp))
        b = (p1[0] - L * math.cos(ang + sp), p1[1] - L * math.sin(ang + sp))
        self.d.polygon([p1, a, b], fill=color)

    def wrap(self, text, size, maxw):
        out, cur = [], ""
        for ch in str(text):
            if cur and self.tw(cur + ch, size) > maxw:
                out.append(cur)
                cur = ch.lstrip()
            else:
                cur += ch
        if cur:
            out.append(cur)
        return out

    # crow's foot / one-side notation for ERD
    def rel(self, pts, color=TERRA, dash=None, many=True, sw=1.7, label=None, lpos=None, lsize=14):
        P = [(x * SS, y * SS) for x, y in pts]
        SW = max(1, int(sw * SS))
        for i in range(len(P) - 1):
            if dash:
                parts = dash.split()
                self._dash_seg(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], color, SW,
                               float(parts[0]) * SS, float(parts[1]) * SS)
            else:
                self.d.line([P[i], P[i + 1]], fill=color, width=SW, joint="curve")
        (x1, y1), (x2, y2) = pts[-2], pts[-1]
        ang = math.atan2(y2 - y1, x2 - x1)
        d = (math.cos(ang), math.sin(ang))
        p = (math.sin(ang), -math.cos(ang))
        tip = (x2 * SS, y2 * SS)
        if many:
            apex = (tip[0] - d[0] * 12 * SS, tip[1] - d[1] * 12 * SS)
            for side in (-9, 0, 9):
                toe = (tip[0] + p[0] * side * SS, tip[1] + p[1] * side * SS)
                self.d.line([apex, toe], fill=color, width=max(1, int(sw * SS)))
        # one side tick near start
        st = (x1 * SS, y1 * SS)
        c = (st[0] + d[0] * 9 * SS, st[1] + d[1] * 9 * SS)
        self.d.line([(c[0] + p[0] * 7 * SS, c[1] + p[1] * 7 * SS),
                     (c[0] - p[0] * 7 * SS, c[1] - p[1] * 7 * SS)],
                    fill=color, width=max(1, int(sw * SS)))
        if label:
            lx, ly = lpos
            self.txt(lx, ly, label, lsize, "500", "middle", color)

    def note(self, x, y, w, lines, size=16, fill=GOLD_FILL, stroke=GOLD, tcolor="#6b5312"):
        wrapped = []
        for l in lines:
            wrapped.extend(self.wrap(l, size, w - 26))
        h = len(wrapped) * size * 1.62 + 16
        self.rect(x, y, w, h, fill, stroke, 8, 1.4, dash="6 4")
        for i, l in enumerate(wrapped):
            self.txt(x + 12, y + 12 + size * 0.9 + i * size * 1.62, l, size, "400", "start", tcolor)
        return h

    def save(self, name, pad=16):
        bg = Image.new("RGB", self.img.size, "#ffffff")
        box = ImageChops.difference(self.img, bg).getbbox()
        if box:
            p = pad * SS
            box = (max(0, box[0] - p), max(0, box[1] - p),
                   min(self.img.width, box[2] + p), min(self.img.height, box[3] + p))
            self.img = self.img.crop(box)
        path = OUT / name
        self.img.save(path)
        return path


# ============================================================ 1 架构图
def architecture():
    s = S(1280, 910)

    s.rect(40, 40, 860, 262, GREEN_FILL, GREEN, 14, 2)
    s.txt(62, 78, "表示层 · 浏览器", 25, "700", "start", GREEN)
    s.txt(62, 106, "原生 HTML5 + CSS3 + ES Modules（无构建步骤）", 17, "400", "start", MUTED)
    for i, lab in enumerate(["登录 / 注册", "菜单与 AI 推荐", "餐袋与结算", "我的订单", "个人资料", "后台管理"]):
        s.box(62 + i * 140, 122, 128, 58, [lab], "#ffffff", GREEN, 19, "500")
    s.line(64, 204, 876, 204, "#b9d3c3", 1.4, "5 5")
    s.txt(62, 234, "Hash 路由 app.js", 19, "400", "start", INK)
    s.txt(288, 234, "请求封装 api.js", 19, "400", "start", INK)
    s.txt(516, 234, "会话与餐袋 state.js", 19, "400", "start", INK)
    s.txt(762, 234, "localStorage", 19, "400", "start", INK)
    s.txt(62, 272, "自绘 SVG 图标 · 响应式布局 · 模态框 / 抽屉 / Toast / 骨架屏 / 空状态", 16, "400", "start", MUTED)

    s.rect(40, 350, 860, 262, BLUE_FILL, BLUE, 14, 2)
    s.txt(62, 388, "应用层 · Node.js HTTP 服务", 25, "700", "start", BLUE)
    s.txt(62, 416, "server.js：node:http 单进程 REST 服务，零第三方运行时依赖", 17, "400", "start", MUTED)
    items = [("静态资源托管", "路径穿越校验"), ("路由分发 handleApi", "统一 JSON 错误"),
             ("会话认证", "Cookie 摘要校验"), ("角色鉴权", "管理员 / 用户边界"),
             ("参数校验与价格重算", "服务端权威"), ("订单事务", "BEGIN / COMMIT"),
             ("经营统计 / CSV 导出", "公式注入防护"), ("安全响应头", "CSP / 限流 / 防嗅探")]
    for i, (a, b) in enumerate(items):
        cx, cy = 62 + (i % 4) * 212, 434 + (i // 4) * 86
        s.rect(cx, cy, 198, 74, "#ffffff", BLUE, 9, 1.5)
        s.txt(cx + 12, cy + 26, a, 18, "600", "start", INK)
        s.txt(cx + 12, cy + 54, b, 16, "400", "start", MUTED)

    s.rect(40, 700, 860, 172, TERRA_FILL, TERRA, 14, 2)
    s.txt(62, 737, "数据层 · SQLite", 25, "700", "start", TERRA)
    s.txt(292, 739, "node:sqlite · WAL 日志 · 外键约束 · 预编译参数化语句", 17, "400", "start", MUTED)
    for i, t in enumerate(["accounts", "sessions", "categories", "dishes",
                           "orders", "order_items", "dish_favorites", "dish_reviews"]):
        s.box(62 + (i % 4) * 212, 762 + (i // 4) * 52, 198, 42, [t], "#ffffff", TERRA, 17, "500")

    s.arrow([(470, 302), (470, 350)], GREEN, sw=2.2, label="HTTP / JSON + Cookie", lpos=(566, 326), lsize=17)
    s.arrow([(470, 612), (470, 700)], TERRA, sw=2.2, label="预编译 SQL · 事务", lpos=(566, 656), lsize=17)

    s.rect(980, 350, 260, 300, GOLD_FILL, GOLD, 14, 2, dash="8 5")
    s.txt(1110, 388, "智能推荐服务", 23, "700", "middle", GOLD)
    s.txt(1110, 414, "FastAPI · ai_service/main.py", 16, "400", "middle", MUTED)
    s.line(1002, 430, 1218, 430, "#d8c07a", 1.3, "5 5")
    for i, t in enumerate(["候选集构造", "提示词编排", "模型调用（25 s 超时）", "结果校验与回退", "只读访问 SQLite"]):
        s.txt(1002, 466 + i * 38, "· " + t, 17, "400", "start", "#5c4a12")
    s.arrow([(900, 470), (980, 470)], GOLD, sw=2.0, both=True)
    s.txt(940, 446, "转发", 15, "500", "middle", MUTED)
    s.arrow([(1110, 650), (1110, 786), (906, 786)], GOLD, sw=1.8, dash="7 5",
            label="只读查询", lpos=(1030, 812), lsize=16)
    s.txt(1000, 816, "（可选组件，未启动不影响主流程）", 15, "400", "start", MUTED)
    return s.save("01-architecture.png")


# ============================================================ 2 顶层 DFD
def dfd_top():
    s = S(1220, 700)

    def entity(x, y, w, h, label, sub):
        s.rect(x, y, w, h, "#ffffff", INK, 4, 2.2)
        s.rect(x + 6, y + 6, w - 12, h - 12, GREY_FILL, LINE, 2, 1.2)
        s.txt(x + w / 2, y + h / 2 - 12, label, 22, "600", "middle", INK)
        s.txt(x + w / 2, y + h / 2 + 18, sub, 16, "400", "middle", MUTED)

    entity(30, 120, 190, 96, "顾客", "普通用户")
    entity(30, 400, 190, 96, "管理员", "后台运营")
    entity(1010, 220, 190, 100, "大模型服务", "Ollama / DeepSeek")

    s.rect(560, 170, 300, 180, GREEN_FILL, GREEN, 90, 2.4)
    s.txt(710, 240, "网上订餐管理系统", 24, "700", "middle", GREEN)
    s.txt(710, 274, "P0", 20, "600", "middle", MUTED)
    s.txt(710, 306, "订单 · 菜单 · 账号 · 统计", 15, "400", "middle", MUTED)

    for code, label, x in [("D1", "账号与会话", 110), ("D2", "菜品与评价", 470), ("D3", "订单与明细", 830)]:
        s.rect(x, 550, 300, 92, "#ffffff", TERRA, 4, 2)
        s.txt(x + 14, 590, code, 19, "700", "start", TERRA)
        s.txt(x + 58, 590, label, 20, "600", "start", INK)
        s.txt(x + 14, 620, "数据存储", 15, "400", "start", MUTED)

    s.arrow([(220, 150), (560, 220)], LINE, sw=2.0, label="注册 / 登录 / 下单 / 评价", lpos=(390, 164), lsize=16)
    s.arrow([(560, 250), (220, 182)], LINE, sw=2.0, label="菜单 / 订单 / 推荐结果", lpos=(390, 236), lsize=16)
    s.arrow([(220, 432), (560, 312)], LINE, sw=2.0, label="菜品与订单维护指令", lpos=(390, 352), lsize=16)
    s.arrow([(560, 340), (220, 464)], LINE, sw=2.0, label="经营统计 / 查询结果", lpos=(390, 424), lsize=16)
    s.arrow([(860, 250), (1010, 258)], GOLD, sw=2.0, both=True, label="提示词 / 推荐结果", lpos=(935, 228), lsize=15)
    s.arrow([(600, 350), (290, 550)], TERRA, sw=1.9, both=True)
    s.arrow([(650, 350), (650, 550)], TERRA, sw=1.9, both=True, label="读写", lpos=(700, 470), lsize=16)
    s.arrow([(750, 350), (900, 550)], TERRA, sw=1.9, both=True)
    return s.save("02-dfd-top.png")


# ============================================================ 3 0 层 DFD
def dfd_level1():
    s = S(1200, 800)

    def entity(x, y, w, h, label, sub):
        s.rect(x, y, w, h, "#ffffff", INK, 4, 2.2)
        s.rect(x + 6, y + 6, w - 12, h - 12, GREY_FILL, LINE, 2, 1.2)
        s.txt(x + w / 2, y + h / 2 - 12, label, 21, "600", "middle", INK)
        s.txt(x + w / 2, y + h / 2 + 18, sub, 15, "400", "middle", MUTED)

    def proc(y, code, label):
        s.rect(330, y, 280, 84, GREEN_FILL, GREEN, 12, 2)
        s.txt(346, y + 26, code, 17, "700", "start", GREEN)
        s.txt(354, y + 60, label, 19, "600", "start", INK)

    def store(y, h, code, label, sub):
        s.rect(800, y, 340, h, "#ffffff", TERRA, 6, 2)
        s.txt(816, y + 30, code, 18, "700", "start", TERRA)
        s.txt(858, y + 30, label, 19, "600", "start", INK)
        for i, t in enumerate(sub):
            s.txt(816, y + 62 + i * 24, t, 14, "400", "start", MUTED)

    entity(30, 110, 170, 90, "顾客", "普通用户")
    entity(30, 600, 170, 90, "管理员", "后台运营")

    proc(60, "P1", "身份认证与会话管理")
    proc(190, "P2", "菜单浏览与智能推荐")
    proc(320, "P3", "订餐结算与下单")
    proc(450, "P4", "订单履约与状态流转")
    proc(580, "P5", "经营统计与数据导出")

    store(40, 124, "D1", "账号与会话", ["accounts / sessions"])
    store(170, 124, "D2", "菜品与评价", ["dishes / categories", "dish_favorites / dish_reviews"])
    store(330, 390, "D3", "订单与明细", ["orders / order_items", "状态：pending → preparing", "→ delivering → completed", "或 cancelled"])

    s.arrow([(200, 138), (330, 102)], LINE, sw=1.9, label="注册 / 登录", lpos=(262, 96), lsize=15)
    s.arrow([(200, 160), (330, 232)], LINE, sw=1.9, label="浏览 / 换一批", lpos=(262, 224), lsize=15)
    s.arrow([(200, 182), (330, 362)], LINE, sw=1.9, label="餐袋与结算", lpos=(268, 300), lsize=15)
    s.arrow([(330, 232), (200, 150)], LINE, sw=1.9, label="菜品 / 推荐", lpos=(262, 174), lsize=15)

    s.arrow([(610, 102), (800, 102)], TERRA, sw=1.9, both=True, label="校验口令 / 写会话", lpos=(705, 82), lsize=15)
    s.arrow([(610, 232), (800, 232)], TERRA, sw=1.9, both=True, label="查询上架菜品", lpos=(705, 212), lsize=15)
    s.arrow([(610, 340), (700, 340), (700, 280), (800, 280)], TERRA, sw=1.7, label="价格 / 供应状态", lpos=(690, 292), lsize=14)
    s.arrow([(610, 362), (800, 386)], TERRA, sw=1.9, both=True, label="写订单 / 明细", lpos=(710, 398), lsize=15)
    s.arrow([(610, 492), (800, 492)], TERRA, sw=1.9, both=True, label="更新订单状态", lpos=(705, 472), lsize=15)
    s.arrow([(610, 622), (800, 622)], TERRA, sw=1.9, both=True, label="聚合统计", lpos=(705, 602), lsize=15)

    s.arrow([(200, 630), (330, 492)], LINE, sw=1.9, label="接单 / 改状态", lpos=(264, 588), lsize=15)
    s.arrow([(200, 660), (330, 622)], LINE, sw=1.9, label="统计 / 导出", lpos=(264, 672), lsize=15)

    s.note(30, 730, 1110, [
        "P2 在用户请求推荐时由应用层向外部大模型服务转发请求（FastAPI → Ollama / DeepSeek），候选集与提示词构造见 3.1 节流程图；",
        "外部模型不直接读写数据库，只接收本店菜单与历史口味摘要，返回候选菜品 ID 与理由，由 P2 校验后再展示。"], size=15)
    return s.save("03-dfd-level1.png")


# ============================================================ 4 ERD
def erd():
    s = S(1340, 800)

    def card(x, y, w, title, rows):
        h = 48 + len(rows) * 24
        s.rect(x, y, w, h, "#ffffff", TERRA, 8, 1.8)
        s.d.rounded_rectangle([x * SS, y * SS, (x + w) * SS, (y + 39) * SS], radius=8 * SS, fill=TERRA_FILL)
        s.d.rectangle([x * SS, (y + 24) * SS, (x + w) * SS, (y + 39) * SS], fill=TERRA_FILL)
        s.rect(x, y, w, h, "none", TERRA, 8, 1.8)
        s.line(x, y + 39, x + w, y + 39, TERRA, 1.4)
        s.txt(x + 12, y + 20, title, 18, "700", "start", TERRA)
        for i, (f, key) in enumerate(rows):
            cy = y + 52 + i * 24
            s.txt(x + 12, cy, f, 15, "400", "start", INK)
            if key:
                s.txt(x + w - 12, cy, key, 13, "700", "end", TERRA if key != "PK" else GREEN)
        return h

    card(15, 40, 250, "accounts 账号", [
        ("id", "PK"), ("username", ""), ("password_hash", ""), ("role", ""),
        ("name", ""), ("phone", ""), ("address", ""), ("avatar_url", "")])
    card(280, 40, 250, "orders 订单", [
        ("id", "PK"), ("order_no", ""), ("user_id", "FK"), ("user_name", ""),
        ("user_username", ""), ("status", ""), ("total_cents", ""), ("item_count", ""),
        ("order_type", ""), ("created_at", "")])
    card(545, 40, 250, "order_items 订单明细", [
        ("id", "PK"), ("order_id", "FK"), ("dish_id", "FK"), ("dish_name", ""),
        ("unit_price_cents", ""), ("quantity", "")])
    card(810, 40, 250, "dishes 菜品", [
        ("id", "PK"), ("name", ""), ("category", ""), ("price_cents", ""),
        ("available", ""), ("sold_count", "")])
    card(1075, 40, 250, "categories 分类", [
        ("id", "PK"), ("name", ""), ("description", ""), ("sort_order", "")])

    card(15, 420, 250, "sessions 会话", [
        ("token_hash", "PK"), ("account_id", "FK"), ("created_at", ""), ("expires_at", "")])
    card(280, 420, 250, "dish_favorites 收藏", [
        ("user_id", "PK/FK"), ("dish_id", "PK/FK"), ("created_at", "")])
    card(545, 420, 250, "dish_reviews 评价", [
        ("id", "PK"), ("user_id", "FK"), ("dish_id", "FK"), ("order_id", "FK"),
        ("rating", ""), ("content", "")])

    s.rel([(265, 130), (280, 130)], TERRA, many=True)
    s.rel([(530, 130), (545, 130)], TERRA, many=True)
    s.rel([(795, 130), (810, 130)], MUTED, dash="6 4", many=True)
    s.rel([(1060, 130), (1075, 130)], TERRA, many=True)
    s.rel([(140, 280), (140, 420)], TERRA, many=True)
    s.rel([(60, 280), (60, 345), (400, 345), (400, 420)], TERRA, many=True)
    s.rel([(110, 280), (110, 372), (680, 372), (680, 420)], TERRA, many=True)
    s.rel([(1030, 232), (1030, 630), (620, 630), (620, 612)], TERRA, many=True)

    s.note(15, 700, 660, [
        "PK 主键 / FK 外键；虚线为逻辑引用：菜品删除后订单明细仍保留名称、分类、图片与成交价快照。",
        "accounts.role 复用同一张账号表区分 admin / user；删除用户时 orders.user_id 置空并保留快照。"], size=14)
    s.note(690, 700, 635, [
        "sessions 只存 Token 的 SHA-256 摘要，7 天过期；",
        "dish_favorites 以 (user_id, dish_id) 联合主键保证每人每菜仅一条收藏记录。"], size=14)
    return s.save("04-erd.png")


# ============================================================ 5 类图
def class_diagram():
    s = S(1280, 840)
    xs = [20, 272, 524, 776, 1028]
    fw = 236

    def cls(x, y, name, stereo, attrs, methods, accent, fill):
        head, row = 46, 21
        h = head + 10 + len(attrs) * row + 12 + len(methods) * row
        s.rect(x, y, fw, h, "#ffffff", accent, 8, 1.8)
        s.d.rounded_rectangle([x * SS, y * SS, (x + fw) * SS, (y + head) * SS], radius=8 * SS, fill=fill)
        s.d.rectangle([x * SS, (y + head - 16) * SS, (x + fw) * SS, (y + head) * SS], fill=fill)
        s.rect(x, y, fw, h, "none", accent, 8, 1.8)
        s.line(x, y + head, x + fw, y + head, accent, 1.4)
        s.txt(x + 10, y + 31, name, 18, "700", "start", accent)
        s.txt(x + fw - 10, y + 15, stereo, 12, "400", "end", MUTED)
        s.line(x, y + head + 6 + len(attrs) * row, x + fw, y + head + 6 + len(attrs) * row, "#c9d2df", 1)
        cy = y + head + 18
        for a in attrs:
            s.txt(x + 10, cy, a, 13, "400", "start", INK)
            cy += row
        cy += 8
        for m in methods:
            s.txt(x + 10, cy, m, 13, "400", "start", "#1f3d5c")
            cy += row

    s.txt(24, 26, "前端模块（public/js，浏览器内运行）", 19, "700", "start", GREEN)
    fy = 56
    cls(xs[0], fy, "Router", "app.js", ["- routes: Map", "- current: String", "- sequence: Number"],
        ["+ start()", "+ handleRoute()", "+ guard(role)", "+ logout()"], GREEN, GREEN_FILL)
    cls(xs[1], fy, "ApiClient", "api.js", ["- base: '/api'", "- inflight: Number"],
        ["+ get(path)", "+ post(path, body)", "+ put(path, body)", "+ patch() / del()"], GREEN, GREEN_FILL)
    cls(xs[2], fy, "StateStore", "state.js", ["- user: Account", "- cart: Array", "- categories: Array"],
        ["+ loadCart()", "+ addItem(dish)", "+ setQty(id, n)", "+ persist()"], GREEN, GREEN_FILL)
    cls(xs[3], fy, "CartDrawer", "cart.js", ["- items: Array", "- step: Number", "- orderType: String"],
        ["+ open()", "+ render()", "+ checkout()", "+ submit()"], GREEN, GREEN_FILL)
    cls(xs[4], fy, "MenuView", "views/menu.js", ["- keyword: String", "- filter: Object", "- recommend: Array"],
        ["+ render()", "+ loadDishes()", "+ renderRecommend()", "+ openDetail()"], GREEN, GREEN_FILL)
    for x in xs[:-1]:
        s.arrow([(x + fw, fy + 165), (x + fw + 14, fy + 165)], GREEN, sw=1.5)

    by = 470
    s.txt(24, 440, "后端模块（Node.js / SQLite，服务端运行）", 19, "700", "start", BLUE)
    cls(xs[0], by, "HttpServer", "server.js", ["- server: http.Server", "- publicDir: Path"],
        ["+ onRequest(req,res)", "+ handleApi(url)", "+ serveStatic()", "+ listen(port)"], BLUE, BLUE_FILL)
    cls(xs[1], by, "AuthService", "鉴权与会话", ["- loginAttempts: Map", "- SESSION_SECONDS", "- SecurityLib"],
        ["+ register(body)", "+ login(req,res)", "+ currentUser(req)", "+ requireAdmin(user)"], BLUE, BLUE_FILL)
    cls(xs[2], by, "OrderService", "订单业务", ["- db: DatabaseSync", "- ORDER_STATUSES", "- MAX_ITEMS: 20"],
        ["+ create(user, body)", "+ list(user, query)", "+ updateStatus(id)", "+ remove(id)"], BLUE, BLUE_FILL)
    cls(xs[3], by, "AiClient", "推荐转发", ["- url: String", "- timeout: 28 s"],
        ["+ recommend(userId)", "+ buildRequest()", "+ fallback()"], BLUE, BLUE_FILL)
    cls(xs[4], by, "Database", "lib/db.js", ["- handle: DatabaseSync", "- dbFile: Path"],
        ["+ prepare(sql)", "+ exec(sql)", "+ migrate()", "+ seed()"], BLUE, BLUE_FILL)
    for x in xs[:-1]:
        s.arrow([(x + fw, by + 150), (x + fw + 14, by + 150)], BLUE, sw=1.5)

    s.arrow([(646, 300), (646, 440)], MUTED, sw=2.0, dash="7 4", both=True,
            label="HTTP / JSON + Cookie", lpos=(790, 372), lsize=17)
    s.txt(24, 790, "→ 依赖 / 调用关系：前端各视图通过 ApiClient 统一访问后端 REST 接口；后端服务共享 Database 与安全工具库。",
          15, "400", "start", MUTED)
    return s.save("05-class.png")


# ============================================================ 6 流程图
def flowchart():
    s = S(1020, 1700)
    cx = 430
    y = 40

    def term(y, text, h=56, w=220):
        s.rect(cx - w / 2, y, w, h, GREEN_FILL, GREEN, h / 2, 1.9)
        s.txt(cx, y + h / 2, text, 20, "600", "middle", GREEN)
        return y + h

    def step(y, lines, h=62, w=470):
        s.rect(cx - w / 2, y, w, h, "#ffffff", BLUE, 9, 1.7)
        s.block(cx, y + h / 2, lines, 17, lh=23, weight="500")
        return y + h

    def dec(y, lines, h=104, w=430):
        s.d.polygon([(cx * SS, y * SS), ((cx + w / 2) * SS, (y + h / 2) * SS),
                     (cx * SS, (y + h) * SS), ((cx - w / 2) * SS, (y + h / 2) * SS)],
                    fill=GOLD_FILL, outline=GOLD, width=4)
        s.block(cx, y + h / 2, lines, 16, lh=22, weight="600", fill="#5c4a12")
        return y + h

    def side(y, lines, w=260, h=78):
        s.rect(730, y, w, h, TERRA_FILL, TERRA, 8, 1.5, dash="6 4")
        s.block(730 + w / 2, y + h / 2, lines, 15, lh=20, weight="500", fill="#7a3a29")

    y = term(y, "开始")
    y += 26
    y = step(y, ["用户进入首页或点击推荐卡片「换一批」"], 62)
    y += 24
    y = step(y, ["前端 POST /api/ai/recommend", "{ user_id, exclude_dish_ids[] }"], 74)
    y += 24
    d1 = dec(y, ["会话有效且角色为用户？", "user_id 与当前账号一致"])
    side(y + 12, ["返回 403", "跳转登录页"])
    s.arrow([(cx + 215, y + 52), (730, y + 52)], TERRA, sw=1.7, label="否", lpos=(660, y + 36), lsize=15)
    s.arrow([(cx, y - 24), (cx, y)], LINE, sw=1.9)
    y = d1 + 26
    s.arrow([(cx, d1), (cx, y)], LINE, sw=1.9, label="是", lpos=(cx + 40, d1 + 16), lsize=15)
    y = step(y, ["Node.js 转发 FastAPI", "（AbortController · 28 s 超时）"], 74)
    y += 24
    y = step(y, ["FastAPI 以只读方式打开 SQLite", "查询历史订单明细与全部上架菜品"], 74)
    y += 24
    d2 = dec(y, ["上架菜品数量 ≥ 3 ？"])
    side(y + 12, ["返回 503", "「AI推荐暂时不可用」"])
    s.arrow([(cx + 215, y + 52), (730, y + 52)], TERRA, sw=1.7, label="否", lpos=(660, y + 36), lsize=15)
    s.arrow([(cx, y - 24), (cx, y)], LINE, sw=1.9)
    y = d2 + 26
    s.arrow([(cx, d2), (cx, y)], LINE, sw=1.9, label="是", lpos=(cx + 40, d2 + 16), lsize=15)
    d3 = dec(y, ["存在历史订单？"])
    yb = y + 130
    s.rect(30, yb, 270, 86, GREEN_FILL, GREEN, 8, 1.6)
    s.block(165, yb + 43, ["候选 = 上架菜品", "（排除上一批已推荐）"], 15, lh=20, weight="500", fill=GREEN)
    s.rect(720, yb, 270, 86, GREEN_FILL, GREEN, 8, 1.6)
    s.block(855, yb + 43, ["候选 = 热门销量 Top10", "随机抽取 ≤ 6 道"], 15, lh=20, weight="500", fill=GREEN)
    s.arrow([(cx - 215, y + 50), (165, y + 50), (165, yb)], LINE, sw=1.8, label="是", lpos=(300, y + 38), lsize=15)
    s.arrow([(cx + 215, y + 50), (855, y + 50), (855, yb)], LINE, sw=1.8, label="否", lpos=(700, y + 38), lsize=15)
    ym = yb + 86 + 40
    s.arrow([(165, yb + 86), (165, ym), (cx, ym)], LINE, sw=1.8)
    s.arrow([(855, yb + 86), (855, ym), (cx, ym)], LINE, sw=1.8)
    s.d.ellipse([(cx - 5) * SS, (ym - 5) * SS, (cx + 5) * SS, (ym + 5) * SS], fill=INK)
    y = ym + 16
    s.arrow([(cx, ym), (cx, y)], LINE, sw=1.9)
    y = step(y, ["构造提示词", "口味历史 + 全部上架菜品 + 本次候选",
                 "只输出 JSON 的格式约束（dish_id 限定）"], 92)
    y += 24
    y = step(y, ["调用模型（Ollama qwen2.5:1.5b / DeepSeek）"], 62)
    y += 24
    d4 = dec(y, ["返回 JSON 合法、3 条候选内、", "去重后恰好 3 道？"], h=112, w=470)
    side(y + 16, ["记录警告日志", "回退 503 提示"])
    s.arrow([(cx + 235, y + 56), (730, y + 56)], TERRA, sw=1.7, label="否", lpos=(660, y + 40), lsize=15)
    s.arrow([(cx, y - 24), (cx, y)], LINE, sw=1.9)
    y = d4 + 26
    s.arrow([(cx, d4), (cx, y)], LINE, sw=1.9, label="是", lpos=(cx + 40, d4 + 16), lsize=15)
    y = step(y, ["返回三道推荐与推荐理由", "{ recommendations[], historyEmpty }"], 74)
    y += 24
    y = step(y, ["前端渲染推荐卡片（失败则显示兜底文案）"], 62)
    y += 24
    s.arrow([(cx, y - 24), (cx, y)], LINE, sw=1.9)
    term(y, "结束", 54, 200)
    return s.save("06-flow-ai.png")


# ============================================================ 7 状态图
def state_diagram():
    s = S(1240, 640)

    def state(x, y, w, h, title, sub, fill, stroke):
        s.rect(x, y, w, h, fill, stroke, 18, 2)
        s.txt(x + w / 2, y + h / 2 - 12, title, 21, "700", "middle", stroke)
        s.txt(x + w / 2, y + h / 2 + 16, sub, 15, "400", "middle", MUTED)

    state(200, 90, 200, 84, "待接单", "pending", GOLD_FILL, GOLD)
    state(470, 90, 200, 84, "制作中", "preparing", BLUE_FILL, BLUE)
    state(740, 90, 200, 84, "配送中", "delivering", BLUE_FILL, BLUE)
    state(1010, 90, 200, 84, "已完成", "completed", GREEN_FILL, GREEN)
    state(470, 300, 200, 84, "已取消", "cancelled", TERRA_FILL, TERRA)

    s.d.ellipse([(68 - 11) * SS, (132 - 11) * SS, (68 + 11) * SS, (132 + 11) * SS], fill=INK)
    s.arrow([(79, 132), (200, 132)], INK, sw=2.0, label="用户提交订单", lpos=(140, 108), lsize=14)
    s.arrow([(400, 132), (470, 132)], GOLD, sw=2.0, label="接单制作", lpos=(435, 108), lsize=13)
    s.arrow([(670, 132), (740, 132)], BLUE, sw=2.0, label="交给配送", lpos=(705, 108), lsize=13)
    s.arrow([(940, 132), (1010, 132)], GREEN, sw=2.0, label="确认送达", lpos=(975, 108), lsize=13)
    s.arrow([(300, 174), (300, 342), (470, 342)], TERRA, sw=1.8,
            label="取消订单（仅待接单 / 制作中）", lpos=(360, 322), lsize=14)
    s.arrow([(570, 174), (570, 300)], TERRA, sw=1.8, label="取消订单", lpos=(615, 226), lsize=14)

    s.d.ellipse([(1110 - 15) * SS, (250 - 15) * SS, (1110 + 15) * SS, (250 + 15) * SS],
                fill="#ffffff", outline=INK, width=4)
    s.d.ellipse([(1110 - 8) * SS, (250 - 8) * SS, (1110 + 8) * SS, (250 + 8) * SS], fill=INK)
    s.arrow([(1110, 174), (1110, 235)], INK, sw=1.8)
    s.txt(1135, 204, "终态", 14, "500", "start", MUTED)

    s.d.ellipse([(570 - 15) * SS, (432 - 15) * SS, (570 + 15) * SS, (432 + 15) * SS],
                fill="#ffffff", outline=INK, width=4)
    s.d.ellipse([(570 - 8) * SS, (432 - 8) * SS, (570 + 8) * SS, (432 + 8) * SS], fill=INK)
    s.arrow([(570, 384), (570, 417)], INK, sw=1.8)

    s.note(30, 500, 580, [
        "状态只能由管理员通过 PATCH /api/orders/:id/status 变更，服务端校验状态枚举值；",
        "前端按当前状态只提供唯一的「下一步」操作，非法跃迁在界面上无处可触发。"], size=15)
    s.note(630, 500, 580, [
        "订单状态与用餐方式保存在 orders 表；堂食订单同样走「配送中 → 已完成」，界面称「出餐」；",
        "删除订单不改变已发布评价（dish_reviews.order_id 置空），取消订单不计入营业额统计。"], size=15)
    return s.save("07-state-order.png")


# ============================================================ 序列图引擎
def sequence(name, W, parts, msgs, note_lines=None):
    top, head_h, row = 30, 62, 46
    body = top + head_h + 46 + len(msgs) * row
    note_h = 0
    if note_lines:
        note_h = len(note_lines) * 15 * 1.62 + 34
    H = int(body + 40 + note_h)
    s = S(W, H)
    n = len(parts)
    margin = 100
    xs = [margin + i * (W - 2 * margin) / (n - 1) for i in range(n)]

    for i, (title, sub) in enumerate(parts):
        w = max(s.tw(title, 19) + 34, s.tw(sub, 14) + 30, 120)
        x = xs[i]
        s.rect(x - w / 2, top, w, head_h, BLUE_FILL if i else GREEN_FILL,
               BLUE if i else GREEN, 8, 1.7)
        s.txt(x, top + 24, title, 18, "700", "middle", BLUE if i else GREEN)
        s.txt(x, top + 46, sub, 13, "400", "middle", MUTED)
        s.line(x, top + head_h, x, H - 24, "#aab6c6", 1.2, "6 6")

    y = top + head_h + 46
    for m in msgs:
        if m[0] == "self":
            _, who, label = m
            x = xs[who]
            s.d.rectangle([x * SS, (y - 14) * SS, (x + 74) * SS, (y + 34) * SS], fill="#ffffff")
            s.arrow([(x, y), (x + 64, y)], MUTED, sw=1.5)
            s.arrow([(x + 64, y), (x + 64, y + 22)], MUTED, sw=1.5)
            s.arrow([(x + 64, y + 22), (x, y + 22)], MUTED, sw=1.5)
            half = s.tw(label, 13) / 2
            if x + 78 + half * 2 > W - 12:
                s.txt(x - 12, y + 11, label, 13, "500", "end", "#3d4a5c")
            else:
                s.txt(x + 78, y + 11, label, 13, "500", "start", "#3d4a5c")
            y += row + 6
            continue
        _, a, b, label = m
        dashed = m[0] == "ret"
        color = MUTED if dashed else LINE
        s.arrow([(xs[a], y), (xs[b], y)], color, sw=1.8, dash="7 5" if dashed else None)
        mid = (xs[a] + xs[b]) / 2
        half = (s.tw(label, 13) + 12) / 2
        mid = max(16 + half, min(W - 16 - half, mid))
        f = s.font(13)
        bb = s.d.textbbox((0, 0), label, font=f, anchor="mm")
        s.d.rectangle([mid * SS - bb[2] / 2 - 5, y * SS - bb[3] / 2 - 5,
                       mid * SS + bb[2] / 2 + 5, y * SS - 4], fill="#ffffff")
        s.txt(mid, y - 13, label, 13, "500", "middle", "#3d4a5c" if dashed else INK)
        y += row

    if note_lines:
        s.note(60, H - note_h - 10, W - 120, note_lines, size=15)
    return s.save(name)


def seq_login():
    parts = [("顾客", "浏览器"), ("登录视图", "views/auth.js"), ("ApiClient", "api.js"),
             ("HttpServer", "server.js"), ("AuthService", "鉴权与会话"), ("SQLite", "data/app.db")]
    msgs = [
        ("call", 0, 1, "输入用户名与密码，点击登录"),
        ("call", 1, 2, "POST /api/auth/login {username, password}"),
        ("call", 2, 3, "fetch JSON（同源自动携带 Cookie）"),
        ("call", 3, 4, "ensureLoginAllowed(IP + 用户名) 限流检查"),
        ("call", 4, 5, "SELECT * FROM accounts WHERE username = ?"),
        ("ret", 5, 4, "账号行 + password_hash（scrypt 盐与摘要）"),
        ("self", 4, "scrypt 派生 + timingSafeEqual 比较"),
        ("call", 4, 5, "INSERT INTO sessions(token_hash, expires_at)"),
        ("ret", 3, 2, "200 {account} + Set-Cookie: HttpOnly / SameSite=Lax"),
        ("ret", 2, 1, "写入登录态，按角色跳转默认首页"),
    ]
    return sequence("08-seq-login.png", 1240, parts, msgs,
                    ["失败分支：口令不匹配时记录一次失败计数（10 分钟内最多 8 次），返回统一错误文案；",
                     "任一接口返回 401，api.js 广播会话过期事件，清理本地状态并回到登录页。"])


def seq_order():
    parts = [("顾客", "浏览器"), ("餐袋抽屉", "cart.js"), ("ApiClient", "api.js"),
             ("HttpServer", "server.js"), ("OrderService", "订单业务"), ("SQLite", "事务")]
    msgs = [
        ("call", 0, 1, "调整数量、选择堂食 / 外送、填写收货信息"),
        ("call", 1, 2, "POST /api/orders"),
        ("call", 2, 3, "{items:[{dishId, quantity}], orderType, recipient, phone, address, note}"),
        ("call", 3, 4, "会话与角色校验，合并同菜品数量"),
        ("call", 4, 5, "SELECT * FROM dishes WHERE id IN (? …)"),
        ("ret", 5, 4, "实时单价、供应状态、名称与图片"),
        ("self", 4, "校验售罄与数量上限，重算总额，生成订单号"),
        ("call", 4, 5, "BEGIN IMMEDIATE"),
        ("call", 4, 5, "INSERT orders → INSERT order_items（快照）→ UPDATE sold_count"),
        ("call", 4, 5, "COMMIT（异常则 ROLLBACK）"),
        ("ret", 3, 2, "201 {order}"),
        ("ret", 1, 0, "清空餐袋，跳转「我的订单」"),
    ]
    return sequence("09-seq-order.png", 1240, parts, msgs,
                    ["价格以服务端数据库为准：前端只提交菜品 ID 与数量，任何客户端改价都不会生效；",
                     "订单号 = SG + 本地日期 + 7 位随机码，唯一索引兜底；菜品删除不影响历史明细。"])


def seq_ai():
    parts = [("顾客", "浏览器"), ("菜单视图", "views/menu.js"), ("HttpServer", "server.js"),
             ("FastAPI", "ai_service"), ("SQLite", "只读连接"), ("模型服务", "Ollama / DeepSeek")]
    msgs = [
        ("call", 0, 1, "打开首页或点击「换一批」"),
        ("call", 1, 2, "POST /api/ai/recommend {user_id, exclude_dish_ids}"),
        ("self", 2, "校验会话、角色为 user、user_id 与账号一致"),
        ("call", 2, 3, "fetch 转发（AbortController，28 s 超时）"),
        ("call", 3, 4, "只读连接查询历史明细与上架菜品"),
        ("ret", 4, 3, "历史菜名、候选菜品（id / 名称 / 分类 / 价格）"),
        ("self", 3, "构造候选集与提示词（无历史则热门随机 6 道）"),
        ("call", 3, 5, "POST /api/generate 或 /chat/completions（25 s 超时）"),
        ("ret", 5, 3, "JSON {recommendations:[{dish_id, reason}]}"),
        ("self", 3, "校验 dish_id 属于候选集、去重，须正好 3 道"),
        ("ret", 3, 2, "200 {recommendations, historyEmpty}（异常 503）"),
        ("ret", 2, 1, "透传推荐数据；失败时返回兜底文案"),
        ("ret", 1, 0, "渲染三道推荐卡片与推荐理由"),
    ]
    return sequence("10-seq-ai.png", 1260, parts, msgs,
                    ["推荐服务为可选组件：未启动、超时或返回非法 JSON 时，网页其余功能不受影响；",
                     "「换一批」把上一批菜品 ID 作为 exclude_dish_ids 传入，候选不足时才允许重复。"])


if __name__ == "__main__":
    for fn in (architecture, dfd_top, dfd_level1, erd, class_diagram, flowchart,
               state_diagram, seq_login, seq_order, seq_ai):
        print(fn())
