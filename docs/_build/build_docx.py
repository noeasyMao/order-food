"""Build the 说明书 DOCX for 食光里 · 网上订餐管理系统, based on the provided template."""
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "_build"
DG = BUILD / "dg"
SHOTS = ROOT / "docs" / "screenshots"
TEMPLATE = Path(r"C:\Users\sxtyh\Desktop\说明书模板.docx")
OUT = ROOT / "食光里网上订餐管理系统-说明书.docx"

BODY_FONT_EA = "宋体"
HEAD_FONT_EA = "黑体"
LATIN = "Times New Roman"
BODY_PT = 12          # 小四
CAP_PT = 10.5         # 五号
TEXT_W = 14.66        # cm, usable width
MAX_H = 20.0          # cm, max figure height

CHAPTERS = ["一、实训任务与要求", "二、设计内容及方案", "三、算法分析与设计",
            "四、程序设计、调试过程及结果", "五、总结", "六、参考文献",
            "七、详细分工说明", "八、教师答辩意见"]


# ----------------------------------------------------------------- helpers
def set_run(run, size=BODY_PT, bold=False, ea=BODY_FONT_EA, latin=LATIN, color=None):
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.name = latin
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    rfonts.set(qn("w:ascii"), latin)
    rfonts.set(qn("w:hAnsi"), latin)
    rfonts.set(qn("w:eastAsia"), ea)
    if color:
        run.font.color.rgb = RGBColor.from_string(color)


def style_font(style, size, bold=False, ea=BODY_FONT_EA, latin=LATIN, color=None):
    style.font.name = latin
    style.font.size = Pt(size)
    style.font.bold = bold
    if color:
        style.font.color.rgb = RGBColor.from_string(color)
    rpr = style.element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    rfonts.set(qn("w:ascii"), latin)
    rfonts.set(qn("w:hAnsi"), latin)
    rfonts.set(qn("w:eastAsia"), ea)


def no_proof(paragraph):
    ppr = paragraph._p.get_or_add_pPr()
    for tag in ("w:snapToGrid",):
        el = OxmlElement(tag)
        el.set(qn("w:val"), "0")
        ppr.append(el)


def shade(cell, color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), color)
    tcPr.append(shd)


def add_field(paragraph, instr, placeholder="1"):
    pieces = []
    el = OxmlElement("w:fldChar")
    el.set(qn("w:fldCharType"), "begin")
    pieces.append(el)
    el = OxmlElement("w:instrText")
    el.set(qn("xml:space"), "preserve")
    el.text = f" {instr} "
    pieces.append(el)
    el = OxmlElement("w:fldChar")
    el.set(qn("w:fldCharType"), "separate")
    pieces.append(el)
    el = OxmlElement("w:t")
    el.text = placeholder
    pieces.append(el)
    el = OxmlElement("w:fldChar")
    el.set(qn("w:fldCharType"), "end")
    pieces.append(el)
    for piece in pieces:
        run = paragraph.add_run()
        run._r.append(piece)
    return paragraph


class Report:
    def __init__(self):
        self.doc = Document(str(TEMPLATE))
        self.fig_no = {}
        self.tab_no = 0
        self.h1_count = 0
        self._clean_template()
        self._setup_styles()

    # -- template surgery -------------------------------------------------
    def _clean_template(self):
        body = self.doc.element.body
        children = list(body.iterchildren())
        start = None
        for i, el in enumerate(children):
            if el.tag.endswith("}p"):
                texts = "".join(t.text or "" for t in el.iter(qn("w:t")))
                if "目 录" in texts:
                    start = i
                    break
        if start is not None:
            for el in children[start:]:
                if el.tag.endswith("}sectPr"):
                    continue
                body.remove(el)
        # 清掉模板遗留的分节符，只保留正文末尾的 sectPr
        for para in list(body.findall(qn("w:p"))):
            pPr = para.find(qn("w:pPr"))
            if pPr is None:
                continue
            sp = pPr.find(qn("w:sectPr"))
            if sp is not None:
                pPr.remove(sp)
        self._fix_cover()

    def _fix_cover(self):
        """Compress the template cover so the whole table fits on page 1."""
        paras = self.doc.paragraphs[:14]
        # 0,1 空段：压到极小
        for i in (0, 1):
            p = paras[i]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = Pt(8)
            for run in p.runs:
                run.font.size = Pt(2)
        # 3,4 标题
        for i in (3, 4):
            paras[i].paragraph_format.space_before = Pt(10)
            paras[i].paragraph_format.space_after = Pt(0)
            paras[i].paragraph_format.line_spacing = 1.45
        # 5,6,7 空段：留一个很小的
        for i in (5, 6):
            el = paras[i]._element
            el.getparent().remove(el)
        p7 = paras[7]
        p7.paragraph_format.line_spacing = Pt(64)
        p7.paragraph_format.space_before = Pt(0)
        # 表后空段 9,10 删除，11,12 压小
        for i in (9, 10):
            el = paras[i]._element
            el.getparent().remove(el)
        for i in (11, 12):
            p = paras[i]
            p.paragraph_format.line_spacing = Pt(8)
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
        date_p = paras[13]
        date_p.paragraph_format.space_before = Pt(16)

        table = self.doc.tables[0]
        table.autofit = False
        labels = ["学　院：", "专　业：", "班　级：", "学生姓名：",
                  "学生学号：", "设计题目：", "起迄日期：", "指导教师："]
        widths = [Cm(4.4), Cm(10.2)]
        for idx, row in enumerate(table.rows):
            trPr = row._tr.get_or_add_trPr()
            for old in trPr.findall(qn("w:trHeight")):
                trPr.remove(old)
            h = OxmlElement("w:trHeight")
            h.set(qn("w:val"), "700")
            h.set(qn("w:hRule"), "atLeast")
            trPr.append(h)
            for i, cell in enumerate(row.cells):
                cell.width = widths[i]
            para = row.cells[0].paragraphs[0]
            for run in list(para.runs):
                run._element.getparent().remove(run._element)
            para.alignment = WD_ALIGN_PARAGRAPH.CENTER
            run = para.add_run(labels[idx])
            set_run(run, size=16, bold=True)
            row.cells[1].paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        for i, w in enumerate(widths):
            for cell in table.columns[i].cells:
                cell.width = w
        # 表格整体宽度
        tblPr = table._tbl.tblPr
        for old in tblPr.findall(qn("w:tblW")):
            tblPr.remove(old)
        tw = OxmlElement("w:tblW")
        tw.set(qn("w:w"), str(int(sum([4.4, 10.2]) * 567)))
        tw.set(qn("w:type"), "dxa")
        tblPr.append(tw)

    def _setup_styles(self):
        normal = self.doc.styles["Normal"]
        style_font(normal, BODY_PT)
        pf = normal.paragraph_format
        pf.line_spacing = 1.5
        pf.space_before = Pt(0)
        pf.space_after = Pt(0)

        specs = [("Heading 1", 15, 18, 8), ("Heading 2", 13, 12, 6), ("Heading 3", 12, 8, 4)]
        for name, size, before, after in specs:
            try:
                st = self.doc.styles[name]
            except KeyError:
                st = self.doc.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
                st.base_style = self.doc.styles["Normal"]
                st.quick_style = True
            level = int(name[-1])
            ppr = st.element.get_or_add_pPr()
            for old in ppr.findall(qn("w:outlineLvl")):
                ppr.remove(old)
            ol = OxmlElement("w:outlineLvl")
            ol.set(qn("w:val"), str(level - 1))
            ppr.append(ol)
            style_font(st, size, bold=True, ea=HEAD_FONT_EA, color="000000")
            st.font.italic = False
            st.paragraph_format.space_before = Pt(before)
            st.paragraph_format.space_after = Pt(after)
            st.paragraph_format.line_spacing = 1.5
            st.paragraph_format.keep_with_next = True
            st.paragraph_format.first_line_indent = Cm(0)

        body = self.doc.styles.add_style("正文段落", 1)
        body.base_style = self.doc.styles["Normal"]
        style_font(body, BODY_PT)
        body.paragraph_format.first_line_indent = Cm(0.85)
        body.paragraph_format.line_spacing = 1.5
        body.paragraph_format.space_before = Pt(0)
        body.paragraph_format.space_after = Pt(2)
        body.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

        cap = self.doc.styles.add_style("图表题", 1)
        cap.base_style = self.doc.styles["Normal"]
        style_font(cap, CAP_PT, ea=BODY_FONT_EA)
        cap.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
        cap.paragraph_format.first_line_indent = Cm(0)
        cap.paragraph_format.line_spacing = 1.2
        cap.paragraph_format.space_before = Pt(3)
        cap.paragraph_format.space_after = Pt(8)

        code = self.doc.styles.add_style("代码清单", 1)
        code.base_style = self.doc.styles["Normal"]
        style_font(code, 9, latin="Consolas", ea="宋体")
        code.paragraph_format.first_line_indent = Cm(0)
        code.paragraph_format.left_indent = Cm(0.6)
        code.paragraph_format.line_spacing = 1.0
        code.paragraph_format.space_before = Pt(2)
        code.paragraph_format.space_after = Pt(2)

        cell = self.doc.styles.add_style("表格文字", 1)
        cell.base_style = self.doc.styles["Normal"]
        style_font(cell, CAP_PT)
        cell.paragraph_format.first_line_indent = Cm(0)
        cell.paragraph_format.line_spacing = 1.0
        cell.paragraph_format.space_before = Pt(1)
        cell.paragraph_format.space_after = Pt(1)

    # -- building blocks --------------------------------------------------
    def h1(self, text):
        p = self.doc.add_paragraph(text, style="Heading 1")
        self.h1_count += 1
        if self.h1_count > 1:
            p.paragraph_format.page_break_before = True
        return p

    def h2(self, text):
        return self.doc.add_paragraph(text, style="Heading 2")

    def h3(self, text):
        return self.doc.add_paragraph(text, style="Heading 3")

    def p(self, text, indent=True, bold=False, size=BODY_PT, align=None):
        para = self.doc.add_paragraph(style="正文段落")
        if not indent:
            para.paragraph_format.first_line_indent = Cm(0)
        if align is not None:
            para.alignment = align
        # support **bold** segments
        parts = text.split("**")
        for i, seg in enumerate(parts):
            if not seg:
                continue
            run = para.add_run(seg)
            set_run(run, size=size, bold=bold or (i % 2 == 1))
        return para

    def bullet(self, text, level=0):
        para = self.doc.add_paragraph(style="正文段落")
        para.paragraph_format.first_line_indent = Cm(0)
        para.paragraph_format.left_indent = Cm(0.85 + level * 0.6)
        para.paragraph_format.space_after = Pt(2)
        parts = text.split("**")
        for i, seg in enumerate(parts):
            if not seg:
                continue
            run = para.add_run(seg)
            set_run(run, bold=(i % 2 == 1))
        return para

    def caption(self, text):
        para = self.doc.add_paragraph(style="图表题")
        run = para.add_run(text)
        set_run(run, size=CAP_PT)
        return para

    def figure(self, path, caption, max_w=TEXT_W, max_h=MAX_H):
        path = Path(path)
        with Image.open(path) as im:
            w, h = im.size
        scale = min(max_w / w, max_h / h)
        width_cm = w * scale
        para = self.doc.add_paragraph()
        para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        para.paragraph_format.first_line_indent = Cm(0)
        para.paragraph_format.space_before = Pt(6)
        para.paragraph_format.space_after = Pt(2)
        para.paragraph_format.keep_with_next = True
        para.add_run().add_picture(str(path), width=Cm(width_cm))
        self.caption(caption)

    def code(self, lines):
        for line in lines:
            para = self.doc.add_paragraph(style="代码清单")
            run = para.add_run(line if line else " ")
            set_run(run, size=9, latin="Consolas")

    def table(self, caption, headers, rows, widths=None, size=CAP_PT, header_bg="E7EFE9"):
        self.tab_no += 1
        cap = self.doc.add_paragraph(style="图表题")
        cap.paragraph_format.keep_with_next = True
        cap.paragraph_format.space_before = Pt(8)
        cap.paragraph_format.space_after = Pt(3)
        run = cap.add_run(caption)
        set_run(run, size=CAP_PT)

        table = self.doc.add_table(rows=1, cols=len(headers))
        table.style = "Table Grid"
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = False
        if widths:
            for i, wcm in enumerate(widths):
                for cell in table.columns[i].cells:
                    cell.width = Cm(wcm)
        hdr = table.rows[0]
        trPr = hdr._tr.get_or_add_trPr()
        th = OxmlElement("w:tblHeader")
        th.set(qn("w:val"), "true")
        trPr.append(th)
        for i, text in enumerate(headers):
            cell = hdr.cells[i]
            cell.text = ""
            para = cell.paragraphs[0]
            para.style = self.doc.styles["表格文字"]
            para.alignment = WD_ALIGN_PARAGRAPH.CENTER
            run = para.add_run(text)
            set_run(run, size=size, bold=True)
            shade(cell, header_bg)
        for row in rows:
            new_row = table.add_row()
            trPr = new_row._tr.get_or_add_trPr()
            cs = OxmlElement("w:cantSplit")
            trPr.append(cs)
            cells = new_row.cells
            for i, text in enumerate(row):
                if widths:
                    cells[i].width = Cm(widths[i])
                cells[i].text = ""
                para = cells[i].paragraphs[0]
                para.style = self.doc.styles["表格文字"]
                para.alignment = WD_ALIGN_PARAGRAPH.CENTER if (i == 0 and len(text) <= 8) else WD_ALIGN_PARAGRAPH.LEFT
                run = para.add_run(str(text))
                set_run(run, size=size)
        if widths:
            grid = table._tbl.tblGrid
            for i, gc in enumerate(grid.findall(qn("w:gridCol"))):
                if i < len(widths):
                    gc.set(qn("w:w"), str(int(widths[i] * 567)))
            tblPr = table._tbl.tblPr
            for old in tblPr.findall(qn("w:tblW")):
                tblPr.remove(old)
            tw = OxmlElement("w:tblW")
            tw.set(qn("w:w"), str(int(sum(widths) * 567)))
            tw.set(qn("w:type"), "dxa")
            tblPr.append(tw)
            for old in tblPr.findall(qn("w:tblLayout")):
                tblPr.remove(old)
            layout = OxmlElement("w:tblLayout")
            layout.set(qn("w:type"), "fixed")
            tblPr.append(layout)
        self.doc.add_paragraph().paragraph_format.space_after = Pt(2)
        return table

    def repack_section_breaks(self):
        """Move section breaks into the preceding paragraph instead of a trailing empty one."""
        body = self.doc.element.body
        for para in list(body.findall(qn("w:p"))):
            pPr = para.find(qn("w:pPr"))
            if pPr is None:
                continue
            sp = pPr.find(qn("w:sectPr"))
            if sp is None:
                continue
            text = "".join(t.text or "" for t in para.iter(qn("w:t")))
            if text.strip() or para.find(".//" + qn("w:drawing")) is not None:
                continue
            prev = para.getprevious()
            if prev is None or not prev.tag.endswith("}p"):
                continue
            prev_pPr = prev.find(qn("w:pPr"))
            if prev_pPr is None:
                prev_pPr = OxmlElement("w:pPr")
                prev.insert(0, prev_pPr)
            pPr.remove(sp)
            prev_pPr.append(sp)
            body.remove(para)

    def page_break(self):
        para = self.doc.add_paragraph()
        run = para.add_run()
        run.add_break(6)  # WD_BREAK.PAGE


# ----------------------------------------------------------------- body
def build():
    r = Report()
    doc = r.doc

    # ---------- 目录 ----------
    # 删除封面日期之后的空段落，改用段前分页，避免出现空白页
    date_p = doc.paragraphs[9] if doc.paragraphs[9].text.strip() else None
    for para in doc.paragraphs:
        if para.text.strip() == "2026 年 11 月":
            date_p = para
    idx = list(doc.element.body).index(date_p._p)
    for el in list(doc.element.body)[idx + 1:]:
        if el.tag.endswith("}p") and not "".join(t.text or "" for t in el.iter(qn("w:t"))).strip():
            doc.element.body.remove(el)
    foot = doc.sections[0].footer
    foot.is_linked_to_previous = False
    for para in foot.paragraphs:
        for run in list(para.runs):
            run._element.getparent().remove(run._element)
    toc_title = doc.add_paragraph()
    toc_title.paragraph_format.page_break_before = True
    toc_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    toc_title.paragraph_format.space_before = Pt(6)
    toc_title.paragraph_format.space_after = Pt(18)
    run = toc_title.add_run("目  录")
    set_run(run, size=22, bold=True, ea="新宋体", latin="新宋体")

    entries = []
    toc_json = BUILD / "toc.json"
    if toc_json.exists():
        import json
        entries = json.loads(toc_json.read_text(encoding="utf-8"))
    if not entries:
        entries = [[t, 0] for t in CHAPTERS]
    for title, page in entries:
        para = doc.add_paragraph()
        para.paragraph_format.first_line_indent = Cm(0)
        para.paragraph_format.line_spacing = 1.5
        para.paragraph_format.space_before = Pt(0)
        para.paragraph_format.space_after = Pt(0)
        tabs = para.paragraph_format.tab_stops
        tabs.add_tab_stop(Cm(14.5), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
        run = para.add_run(title)
        set_run(run, size=12)
        run = para.add_run("\t" + (str(page) if page else "—"))
        set_run(run, size=12)

    # ---------- 正文 ----------
    body = doc.add_section(WD_SECTION.NEW_PAGE)
    sectPr = body._sectPr
    pg = OxmlElement("w:pgNumType")
    pg.set(qn("w:start"), "1")
    sectPr.append(pg)
    body.footer.is_linked_to_previous = False
    fp = body.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fp.paragraph_format.first_line_indent = Cm(0)
    frun = fp.add_run("— ")
    set_run(frun, size=9)
    add_field(fp, "PAGE", "1")
    frun2 = fp.add_run(" —")
    set_run(frun2, size=9)

    # ================= 一 =================
    r.h1("一、实训任务与要求")

    r.h2("1.1 实训背景")
    r.p("餐饮门店在午晚高峰往往同时面对堂食、电话与即时通讯工具等多个订餐来源。缺少统一的信息化平台时，"
        "菜品价格与供应状态容易过时，订单分散在不同渠道，顾客无法自助查询进度，经营者也难以沉淀可分析的业务数据。"
        "随着浏览器端能力与轻量服务端技术的成熟，一套无需安装客户端、打开网页即可点餐的系统，成为小型餐饮门店最现实的选择。")
    r.p("本实训以单店餐饮为背景，设计并实现“食光里”网上订餐管理系统。系统以在线菜单为入口，"
        "把菜品维护、用户注册、餐袋下单、订单履约与经营数据汇总到同一平台，形成从“顾客选餐”到“商家履约”的完整业务闭环；"
        "在此基础上引入由本地大模型驱动的智能菜品推荐，探索 Web 系统与生成式人工智能结合的实现方式。")

    r.h2("1.2 实训目的")
    r.p("本次实训要求综合运用 Web 前端、HTTP 服务端、关系型数据库与信息安全等方面的知识，完成一个可运行、可演示、可测试的完整系统。具体目标如下：")
    for item in [
        "（1）掌握基于 HTTP 的 REST 风格接口设计方法，理解请求、响应、状态码、Cookie 与幂等性等基本概念；",
        "（2）掌握关系型数据建模方法，能够根据业务实体设计表结构、主外键约束与索引，并用事务保证数据一致性；",
        "（3）掌握会话认证、口令加盐哈希、角色鉴权、参数化查询等常用安全措施，理解常见 Web 攻击的成因与防御；",
        "（4）掌握原生前端工程的组织方式，能够实现路由、状态管理、组件化视图与响应式布局；",
        "（5）能够调用本地大模型服务完成一项真实的智能功能，并处理好超时、异常与降级；",
        "（6）能够编写自动化测试并对系统进行端到端验收，具备定位与修复缺陷的工程能力。",
    ]:
        r.bullet(item)

    r.h2("1.3 实训任务")
    r.p("系统面向普通顾客与门店管理员两类角色。顾客端完成注册登录、浏览菜单、收藏与评价、加入餐袋、提交订单与跟踪订单；"
        "管理端完成菜品维护、订单处理、用户管理、管理员管理与经营概览。主要功能需求见表 1-1。")
    r.table("表 1-1  功能需求清单",
            ["编号", "功能模块", "具体要求"],
            [["F01", "用户注册", "顾客自主注册，用户名唯一且大小写不敏感，注册成功后自动登录"],
             ["F02", "登录与登出", "支持 Cookie 会话登录，登出后服务端会话立即失效"],
             ["F03", "个人资料", "修改昵称、手机号、默认收货地址，上传自定义头像或选择预设头像"],
             ["F04", "密码管理", "校验原密码后修改登录密码，并注销该账号的其他设备会话"],
             ["F05", "菜单浏览", "按分类筛选、关键词搜索、按人气或价格排序，查看菜品详情与其他食客评价"],
             ["F06", "收藏与评价", "收藏 / 取消收藏菜品并统计收藏人数；对已完成订单中的菜品提交 1—5 星评价"],
             ["F07", "智能推荐", "首页根据已完成订单的口味历史推荐三道菜品并附推荐理由，无历史时从热门菜品中随机推荐"],
             ["F08", "餐袋与下单", "调整数量、选择堂食或外送、填写配送信息，服务端重算金额后生成订单"],
             ["F09", "我的订单", "查看本人全部订单与进度，查看订单详情并删除本人订单记录"],
             ["F10", "菜品管理", "管理员新增、修改、删除菜品，快捷上下架，按分类与供应状态筛选"],
             ["F11", "订单管理", "按状态、关键词、日期范围组合查询订单，接单、配送、完成、取消与删除"],
             ["F12", "用户与管理员管理", "查看用户消费数据并删除用户；新增、修改、删除管理员，且不能删除当前登录账号"],
             ["F13", "经营概览", "今日营业额、订单量、待接单数、注册用户数、7 日趋势、状态分布、热销菜品与最新订单"],
             ["F14", "数据导出", "按当前订单筛选条件导出 CSV，含各菜品收藏人数与全店收藏总数"]],
            widths=[1.5, 3.0, 10.1])

    r.h2("1.4 非功能要求")
    r.p("除功能需求外，系统还需要满足以下非功能要求：")
    for item in [
        "**安全性：** 口令不得明文存储；会话令牌在数据库中只保存摘要；所有写接口校验登录态与角色；全部 SQL 使用参数化语句；"
        "页面响应包含内容安全策略（CSP）、X-Frame-Options、X-Content-Type-Options 等安全响应头；登录失败需限流。",
        "**一致性：** 订单金额以服务端读取的实时价格为准，前端提交的任何金额字段都不被信任；订单与明细在同一事务中写入。",
        "**易用性：** 全中文界面，操作有即时反馈（加载态、空状态、Toast、二次确认），兼容 390px 宽度移动设备。",
        "**可维护性：** 前后端按职责拆分模块，不引入第三方运行时依赖，提供可一键运行的接口测试。",
        "**可靠性：** SQLite 使用 WAL 日志与外键约束；首次启动自动建表、自动迁移并写入演示数据。",
    ]:
        r.bullet(item)

    r.h2("1.5 开发与运行环境")
    r.p("系统采用无构建步骤的原生技术栈，安装 Node.js 后执行 npm start 即可运行；智能推荐为可选组件，"
        "需要额外的 Python 环境与本地大模型。具体环境见表 1-2。")
    r.table("表 1-2  开发与运行环境",
            ["项目", "配置说明"],
            [["操作系统", "Windows 11（亦可在 macOS / Linux 下运行）"],
             ["服务端运行时", "Node.js 24.21.0，要求不低于 22.5（需内置 node:sqlite 模块）"],
             ["数据库", "SQLite，通过 Node.js 内置 node:sqlite 访问，启用 WAL 与外键约束"],
             ["前端技术", "原生 HTML5 / CSS3 / ES Modules，无打包工具，自绘 SVG 图标"],
             ["推荐服务", "Python 3.10+、FastAPI、httpx、Pydantic；Ollama 本地模型 qwen2.5:1.5b（可切换 DeepSeek）"],
             ["测试工具", "tests/smoke.mjs 接口集成测试、tests/test_ai_recommend.py 推荐服务测试"],
             ["浏览器", "Chromium 157（桌面 1440×1000 与移动 390×844 两种视口验收）"],
             ["默认端口", "Node.js 4173；FastAPI 8000；Ollama 11434"]],
            widths=[3.6, 11.0])

    # ================= 二 =================
    r.h1("二、设计内容及方案")

    r.h2("2.1 总体设计思路")
    r.p("系统按“表示层—应用层—数据层”三层结构组织，并把智能推荐拆分为独立的可选服务。总体设计遵循四条原则：")
    for item in [
        "**服务端权威：** 金额、状态、权限等关键判断全部在服务端完成，前端只负责采集输入与呈现结果；",
        "**快照留存：** 订单保存用户、配送与菜品名称、分类、图片、成交价快照，菜品改价或删除后历史订单依旧完整可读；",
        "**单一入口：** 前端所有请求经 api.js 统一封装，后端所有接口经 handleApi 统一分发，便于集中做鉴权、校验与错误处理；",
        "**可选增强：** 智能推荐、头像上传等能力失败时不影响浏览、下单、履约等主流程。",
    ]:
        r.bullet(item)

    r.h2("2.2 系统总体架构")
    r.p("系统整体架构如图 2-1 所示。浏览器端是单页应用，由 Hash 路由驱动六个页面级视图；所有数据交互通过统一的请求封装发往 "
        "Node.js HTTP 服务。服务端承担静态资源托管、REST 接口分发、会话认证、角色鉴权、参数校验、订单事务与统计计算，"
        "并通过 node:sqlite 访问数据库文件。智能推荐被拆成独立的 FastAPI 服务：Node.js 在验证会话后把请求转发给它，"
        "它再以只读方式打开同一个数据库文件、调用本地或云端大模型，把结果返回给 Node.js。")
    r.figure(DG / "01-architecture.png", "图 2-1  系统总体架构图")
    r.p("这样分层的直接收益是职责清晰：浏览器只管呈现与交互，Node.js 只管业务规则与安全边界，SQLite 只管持久化，"
        "推荐服务则可以独立重启、独立替换模型，甚至在未部署时让系统自动降级为无推荐模式。")

    r.h2("2.3 技术选型")
    r.p("技术选型以“课程设计可完整演示、可离线运行、可解释原理”为第一原则，具体见表 2-1。")
    r.table("表 2-1  技术选型与理由",
            ["层次", "选用技术", "选型理由"],
            [["前端", "原生 HTML / CSS / ES Modules", "无需 Node 构建链，浏览器直接执行，便于讲解模块加载与 DOM 渲染原理"],
             ["前端", "Hash 路由 + 页面级视图模块", "不依赖服务端重写规则，静态托管下也能正确刷新与前进后退"],
             ["服务端", "Node.js node:http", "零第三方依赖，直接暴露 HTTP 请求处理过程，便于理解路由与响应"],
             ["数据库", "node:sqlite（WAL 模式）", "Node 22.5+ 内置，免装原生驱动；WAL 提升并发读性能，支持事务与外键"],
             ["认证", "随机 Token + SHA-256 摘要 + HttpOnly Cookie", "令牌泄露风险可控，数据库泄露也无法直接复用会话"],
             ["口令", "crypto.scrypt + 随机盐", "scrypt 为内存硬算法，抗 GPU 暴力破解，且为 Node 内置"],
             ["推荐", "FastAPI + Ollama / DeepSeek", "Python 侧生态便于调用大模型；服务独立，故障不影响主流程"],
             ["图表", "服务端聚合 + 前端 SVG 绘制", "避免引入图表库，7 日趋势与状态分布均为轻量自绘"]],
            widths=[2.2, 5.4, 7.0])

    r.h2("2.4 功能模块划分")
    r.p("系统按角色划分为顾客端与管理端两大功能区，代码上按“基础设施 / 组件 / 页面”三类模块组织，具体见表 2-2。")
    r.table("表 2-2  功能模块划分",
            ["模块", "主要文件", "职责说明"],
            [["启动与路由", "app.js", "应用启动、登录态恢复、Hash 路由分发、路由守卫、全局登出"],
             ["请求封装", "api.js", "统一 JSON 请求、错误提示、401 会话过期广播、查询串构造"],
             ["状态管理", "state.js", "当前账号、分类缓存、餐袋数据及 localStorage 持久化"],
             ["界面骨架", "shell.js", "侧边导航、顶部栏、角色菜单、购物袋角标"],
             ["通用组件", "ui.js / utils.js", "Toast、模态框、确认框、空状态、按钮 Loading、日期与金额格式化"],
             ["认证页面", "views/auth.js", "登录与注册表单、字段即时校验、错误提示"],
             ["菜单页面", "views/menu.js", "今日菜单、分类筛选、搜索排序、菜品详情、收藏、评价与 AI 推荐卡片"],
             ["餐袋与结算", "cart.js", "抽屉式餐袋、数量调整、堂食 / 外送选择、下单提交"],
             ["订单页面", "views/orders.js", "本人订单列表、状态筛选、订单详情、删除订单"],
             ["资料页面", "views/profile.js", "资料修改、头像上传与预设头像、密码修改"],
             ["后台页面", "views/admin-*.js", "经营概览、菜品管理、订单管理、用户管理、管理员管理"],
             ["订单处理组件", "components/admin-order-detail.js", "后台订单详情弹窗与状态流转操作"]],
            widths=[2.8, 4.6, 7.2])

    r.h2("2.5 角色与权限设计")
    r.p("系统只用一张 accounts 表保存账号，通过 role 字段区分 admin 与 user，避免两套登录逻辑。"
        "前端路由守卫与服务端接口鉴权同时生效：即使手动输入管理员路由也会被重定向，即使绕过页面直接请求后台接口也会返回 403。"
        "权限矩阵见表 2-3。")
    r.table("表 2-3  角色与权限矩阵",
            ["角色", "可访问页面", "可调用接口", "说明"],
            [["匿名访客", "#/login、#/register", "注册、登录、健康检查", "不可读取菜单、订单与后台数据"],
             ["普通顾客", "#/menu、#/orders、#/profile", "菜单查询、下单、评价、收藏、本人订单", "只能读写属于自己的订单与资料"],
             ["管理员", "#/admin 及其子页、#/profile", "菜品、订单、用户、管理员管理与导出", "不能提交顾客订单，不能删除当前登录账号"]],
            widths=[2.4, 4.4, 5.2, 4.6])

    r.h2("2.6 页面路由设计")
    r.p("前端采用 Hash 路由，路由表集中声明每个页面允许的角色，渲染前先做守卫判断。路由与页面模块的对应关系见表 2-4。")
    r.table("表 2-4  页面路由与角色",
            ["路由", "页面", "允许角色", "主要接口"],
            [["#/login、#/register", "登录、注册", "匿名", "/api/auth/login、/api/auth/register"],
             ["#/menu", "今日菜单", "顾客", "/api/dishes、/api/categories、/api/ai/recommend"],
             ["#/orders", "我的订单", "顾客", "/api/orders、/api/orders/:id"],
             ["#/profile", "个人资料", "顾客、管理员", "/api/profile、/api/profile/password"],
             ["#/admin", "经营概览", "管理员", "/api/admin/dashboard"],
             ["#/admin/dishes", "菜品管理", "管理员", "/api/dishes"],
             ["#/admin/orders", "订单管理", "管理员", "/api/orders、/api/admin/orders/export.csv"],
             ["#/admin/users", "用户管理", "管理员", "/api/admin/users"],
             ["#/admin/admins", "管理员管理", "管理员", "/api/admin/admins"]],
            widths=[4.6, 3.2, 3.0, 5.8])

    r.h2("2.7 数据流设计")
    r.p("图 2-2 为顶层数据流图，描述系统与外部实体之间的关系：顾客提交注册、登录、下单与评价请求，得到菜单、订单状态与推荐结果；"
        "管理员下达菜品与订单维护指令，得到经营统计与查询结果；系统在需要推荐时与大模型服务交换提示词与推荐结果；"
        "三类数据存储分别承载账号会话、菜品评价与订单明细。")
    r.figure(DG / "02-dfd-top.png", "图 2-2  顶层数据流图", max_h=16.5)
    r.p("图 2-3 对顶层加工做进一步分解，得到五个主要加工与三个数据存储。P1 完成身份认证与会话管理；P2 完成菜单浏览与智能推荐；"
        "P3 完成餐袋结算与下单；P4 完成订单履约与状态流转；P5 完成经营统计与数据导出。"
        "可以看出，订单主表 D3 是连接顾客操作与商家履约的核心数据存储，菜品表 D2 同时被浏览、下单与统计三条数据流使用。")
    r.figure(DG / "03-dfd-level1.png", "图 2-3  0 层数据流图", max_h=16.5)

    r.h2("2.8 数据库设计")
    r.p("数据库共设计七张业务表。账号表统一存放管理员与顾客；会话表只保存令牌摘要；菜品按分类名称逻辑关联分类表；"
        "订单与订单明细为主从结构，明细保存下单时的菜品快照；收藏表以联合主键保证幂等；评价表以用户、菜品、订单三元组唯一约束防止重复评价。"
        "实体关系如图 2-4 所示。")
    r.figure(DG / "04-erd.png", "图 2-4  数据库 E-R 图", max_h=15.5)
    r.p("各表字段设计如下。价格一律以“分”为单位用整数存储，避免浮点运算误差；时间统一以 UTC ISO 字符串保存，展示时再转换为本地时间。")

    r.h3("2.8.1 账号表 accounts")
    r.table("表 2-5  accounts 表结构",
            ["字段", "类型", "说明"],
            [["id", "INTEGER", "主键，自增"],
             ["username", "TEXT", "登录名，唯一且大小写不敏感（COLLATE NOCASE）"],
             ["password_hash", "TEXT", "scrypt 口令摘要，格式为 scrypt:盐:哈希"],
             ["role", "TEXT", "角色，取值 admin / user，带 CHECK 约束"],
             ["name", "TEXT", "昵称或管理员姓名"],
             ["phone", "TEXT", "手机号"],
             ["address", "TEXT", "默认收货地址"],
             ["avatar_url", "TEXT", "自定义头像路径或预设头像标识"],
             ["created_at / updated_at", "TEXT", "创建、更新时间"]],
            widths=[4.6, 2.8, 7.2])

    r.h3("2.8.2 会话表 sessions 与分类表 categories")
    r.table("表 2-6  sessions 表结构",
            ["字段", "类型", "说明"],
            [["token_hash", "TEXT", "主键，会话令牌的 SHA-256 摘要"],
             ["account_id", "INTEGER", "外键 → accounts(id)，级联删除"],
             ["created_at", "TEXT", "会话创建时间"],
             ["expires_at", "TEXT", "过期时间，默认 7 天"]],
            widths=[4.6, 2.8, 7.2])
    r.table("表 2-7  categories 表结构",
            ["字段", "类型", "说明"],
            [["id", "INTEGER", "主键，自增"],
             ["name", "TEXT", "分类名称，唯一"],
             ["description", "TEXT", "分类说明"],
             ["sort_order", "INTEGER", "菜单中的展示顺序"]],
            widths=[4.6, 2.8, 7.2])

    r.h3("2.8.3 菜品表 dishes 与收藏、评价表")
    r.table("表 2-8  dishes 表结构",
            ["字段", "类型", "说明"],
            [["id", "INTEGER", "主键，自增"],
             ["name / category", "TEXT", "菜品名称、所属分类名称"],
             ["price_cents", "INTEGER", "单价（分），CHECK 约束必须大于 0"],
             ["description / image_url / badge", "TEXT", "菜品介绍、图片路径、角标文案"],
             ["available", "INTEGER", "1 在售 / 0 下架"],
             ["rating / sold_count", "REAL / INTEGER", "展示评分、累计销量"],
             ["sort_order", "INTEGER", "菜单排序权重"],
             ["created_at / updated_at", "TEXT", "创建、更新时间"]],
            widths=[4.6, 2.8, 7.2])
    r.table("表 2-9  dish_favorites 与 dish_reviews 表结构",
            ["表名", "字段", "说明"],
            [["dish_favorites", "user_id, dish_id", "联合主键，保证每位用户对每道菜只有一条收藏记录"],
             ["dish_favorites", "created_at", "收藏时间，用于“最近收藏”排序"],
             ["dish_reviews", "id, user_id, dish_id", "主键与用户、菜品外键"],
             ["dish_reviews", "order_id", "关联订单，订单删除时置空，评价保留"],
             ["dish_reviews", "rating, content", "1—5 星评分与文字内容，评分带 CHECK 约束"],
             ["dish_reviews", "UNIQUE(user_id, dish_id, order_id)", "防止同一订单重复评价同一菜品"]],
            widths=[4.2, 4.6, 5.8])

    r.h3("2.8.4 订单表 orders 与明细表 order_items")
    r.table("表 2-10  orders 表结构",
            ["字段", "类型", "说明"],
            [["id", "INTEGER", "主键，自增"],
             ["order_no", "TEXT", "唯一订单号，格式 SG + 本地日期 + 7 位随机码"],
             ["user_id", "INTEGER", "外键 → accounts(id)，删除用户时置空"],
             ["user_name / user_username", "TEXT", "下单人姓名与登录名快照"],
             ["status", "TEXT", "pending / preparing / delivering / completed / cancelled"],
             ["total_cents / item_count", "INTEGER", "服务端计算的总金额（分）与总件数"],
             ["recipient / phone / address", "TEXT", "联系人与配送信息快照，堂食地址为空"],
             ["order_type", "TEXT", "delivery 外送 / dine_in 堂食"],
             ["note", "TEXT", "顾客备注"],
             ["created_at / updated_at", "TEXT", "下单与状态更新时间"]],
            widths=[5.0, 2.6, 7.0])
    r.table("表 2-11  order_items 表结构",
            ["字段", "类型", "说明"],
            [["id", "INTEGER", "主键，自增"],
             ["order_id", "INTEGER", "外键 → orders(id)，级联删除"],
             ["dish_id", "INTEGER", "菜品逻辑引用，不设级联，菜品删除后仍保留"],
             ["dish_name / category / image_url", "TEXT", "下单时的菜品名称、分类与图片快照"],
             ["unit_price_cents / quantity", "INTEGER", "成交单价（分）与数量"]],
            widths=[5.0, 2.6, 7.0])
    r.p("设计上还有三点约定：其一，账号表、会话表、订单表分别对 account_id、expires_at、user_id、status、created_at 建立索引，"
        "支撑后台的状态与日期组合查询；其二，菜品分类采用名称逻辑关联而不设外键，删除分类不会连带删除菜品；"
        "其三，删除用户时只把 orders.user_id 置空，依靠快照字段保持历史订单可读。")

    r.h2("2.9 类图设计")
    r.p("系统没有使用面向对象框架，但代码组织上仍呈现清晰的“类—职责”关系。图 2-5 按前端模块与后端模块两个分区给出主要类及其依赖："
        "前端 Router 负责路由与守卫，ApiClient 收敛所有网络请求，StateStore 管理会话与餐袋，各视图通过 ApiClient 访问后端；"
        "后端 HttpServer 是唯一入口，向下依赖 AuthService 与 OrderService 等业务对象，业务对象共享 Database 与安全工具库。")
    r.figure(DG / "05-class.png", "图 2-5  系统类图", max_h=15.5)

    r.h2("2.10 接口设计")
    r.p("后端提供 REST 风格 JSON 接口，统一返回 { ok, data } 结构，错误返回 { ok: false, error } 并配合恰当的 HTTP 状态码。"
        "主要接口见表 2-12。")
    r.table("表 2-12  主要接口清单",
            ["方法", "路径", "权限", "说明"],
            [["POST", "/api/auth/register", "公开", "用户注册，成功后自动建立会话"],
             ["POST", "/api/auth/login", "公开", "登录，返回账号信息并写入 HttpOnly Cookie"],
             ["POST", "/api/auth/logout", "登录", "登出并删除服务端会话"],
             ["GET", "/api/auth/me", "登录", "获取当前登录账号"],
             ["PUT", "/api/profile", "登录", "修改昵称、手机号、默认地址"],
             ["PUT", "/api/profile/password", "登录", "校验原密码后修改密码并注销其他会话"],
             ["GET", "/api/categories", "登录", "分类列表及在售菜品数量"],
             ["GET", "/api/dishes", "登录", "菜单列表，支持分类、关键词，管理员可加 all=1"],
             ["POST", "/api/ai/recommend", "顾客", "请求智能推荐，返回三道菜品与理由"],
             ["GET", "/api/dishes/:id/reviews", "登录", "菜品评价、评分汇总与可评价订单"],
             ["POST", "/api/dishes/:id/reviews", "顾客", "对已完成订单中的菜品提交评价"],
             ["PUT/DELETE", "/api/dishes/:id/favorite", "顾客", "收藏 / 取消收藏"],
             ["POST", "/api/dishes", "管理员", "新增菜品"],
             ["PUT", "/api/dishes/:id", "管理员", "修改菜品"],
             ["PATCH", "/api/dishes/:id/availability", "管理员", "上架 / 下架"],
             ["DELETE", "/api/dishes/:id", "管理员", "删除菜品"],
             ["GET", "/api/orders", "登录", "顾客查本人订单，管理员查全部订单，支持组合筛选与分页"],
             ["POST", "/api/orders", "顾客", "提交订单，服务端校验价格与供应状态"],
             ["PATCH", "/api/orders/:id/status", "管理员", "更新订单状态"],
             ["DELETE", "/api/orders/:id", "本人/管理员", "删除订单记录"],
             ["GET", "/api/admin/orders/export.csv", "管理员", "按筛选条件导出 CSV"],
             ["GET", "/api/admin/dashboard", "管理员", "经营概览数据"],
             ["GET", "/api/admin/users", "管理员", "用户列表与消费统计"],
             ["DELETE", "/api/admin/users/:id", "管理员", "删除用户，历史订单保留快照"],
             ["GET/POST", "/api/admin/admins", "管理员", "管理员列表 / 新增"],
             ["PUT/DELETE", "/api/admin/admins/:id", "管理员", "修改 / 删除管理员"]],
            widths=[2.4, 6.0, 2.4, 5.4], size=9.5)

    # ================= 三 =================
    r.h1("三、算法分析与设计")

    r.h2("3.1 智能菜品推荐算法")
    r.h3("3.1.1 问题分析")
    r.p("推荐的目标不是训练一个推荐模型，而是在已有订单数据的基础上，让大模型从当天在售菜品中挑出三道最可能符合顾客口味的菜，"
        "并给出简短理由。这一目标可以拆成三个子问题：从哪里得到顾客的口味偏好、把哪些候选菜品交给模型、如何保证模型输出可用。")
    r.p("系统把这三个子问题分别交给数据库、服务端代码与结果校验层处理：口味偏好来自该顾客已完成订单的菜品名称快照；"
        "候选集由 SQLite 中 available = 1 的菜品构造；模型输出则通过 JSON Schema 约束加服务端二次校验保证格式与合法性。")

    r.h3("3.1.2 候选集构造策略")
    r.p("推荐请求携带当前用户 ID 与上一批已推荐的菜品 ID 列表（exclude_dish_ids，最多 50 个）。服务端据此分两种情形构造候选集：")
    r.bullet("**有历史订单：** 候选集取全部上架菜品中排除上一批之后的集合；若排除后不足三道，则退回全部上架菜品，保证仍能凑满三道。")
    r.bullet("**无历史订单：** 取销量最高的前 10 道菜，从中随机抽取至多 6 道作为候选，既保证推荐给新顾客的是热门菜，又让“换一批”有变化。")
    r.p("两种情形都把候选集显式写进提示词，并在结果校验时把候选集当作白名单：模型返回的 dish_id 若不在白名单内，一律丢弃。"
        "这一设计把“模型可能编造菜品”的风险限制在可控范围内。")

    r.h3("3.1.3 提示词构造")
    r.p("提示词由四段组成：角色与任务说明、顾客历史菜品、本店全部上架菜品、本次候选菜品，最后附加严格的输出格式约束："
        "只输出一个 JSON 对象，形如 {\"recommendations\":[{\"dish_id\":菜品ID,\"reason\":\"20字以内理由\"}]}。"
        "对本地 Ollama 模型，调用时额外传入 format 参数声明 JSON Schema，把推荐数组固定为 3 项；"
        "对 DeepSeek 则使用 response_format = json_object 并配合系统提示约束。")
    r.p("提示词中的菜品信息只包含 id、名称、分类、价格与销量，不包含图片等无关字段，既减少 token 消耗，也降低模型被无关信息干扰的概率。")

    r.h3("3.1.4 结果校验与降级")
    r.p("模型输出并不总是可信。服务端在返回前依次执行四步校验：解析 JSON 是否为对象；recommendations 是否为数组；"
        "逐条检查 dish_id 是否为整数、是否属于候选白名单、是否重复；去重后是否恰好剩三条。任一步失败即返回 503，"
        "由前端展示“AI推荐暂时不可用”的兜底文案。完整流程见图 3-1。")
    r.figure(DG / "06-flow-ai.png", "图 3-1  智能菜品推荐算法流程图", max_h=21.5)
    r.p("此外还有两层超时保护：Node.js 侧用 AbortController 设定 28 秒超时，FastAPI 侧用 httpx 设定 25 秒超时，"
        "确保模型卡死时请求不会无限悬挂；数据库以只读 URI 的方式打开，推荐服务在物理上无法修改业务数据。")

    r.h2("3.2 口令哈希与会话令牌算法")
    r.p("口令使用 Node.js 内置 crypto.scrypt 加盐哈希。注册时为每个账号生成 16 字节随机盐，派生出 64 字节密钥，"
        "以 scrypt:盐:哈希 的形式存库；校验时用同一盐重新派生并使用 crypto.timingSafeEqual 做常数时间比较，避免通过响应时间侧信道推断口令。"
        "登录接口在用户名不存在时仍会对一个固定的假哈希执行一次校验，使“用户不存在”与“口令错误”的耗时接近，减少账号枚举风险。")
    r.p("会话令牌为 32 字节随机数（base64url 编码，约 256 位熵）。数据库只保存令牌的 SHA-256 摘要，"
        "即使数据库文件泄露也无法反推出可用的 Cookie；Cookie 设置为 HttpOnly + SameSite=Lax + 7 天有效期，"
        "前端脚本无法读取，跨站请求默认不携带。修改密码时会保留当前会话、删除该账号的其他会话，实现“改密即踢下线”。")

    r.h2("3.3 订单金额重算与事务一致性算法")
    r.p("下单是系统中唯一需要多表写入的操作，也是最需要保证一致性的地方。算法步骤如下：")
    for i, item in enumerate([
        "校验登录态与角色，管理员账号不允许提交顾客订单；",
        "校验订单明细结构：菜品数量 1—20、单笔最多 20 种菜品、总件数不超过 40；合并重复菜品后得到菜品 ID 集合；",
        "按 ID 集合查询菜品，若数量不匹配说明菜品已被删除，直接拒绝；逐条校验 available，售罄则返回 409；",
        "校验用餐方式：外送必须填写 5—120 字的收货地址，堂食则忽略地址；手机号统一做格式规范化；",
        "以数据库中的实时单价重算总价与总件数，生成 SG + 日期 + 7 位随机码的订单号；",
        "开启 BEGIN IMMEDIATE 事务，依次写入订单主表、逐条写入明细快照并累加菜品销量，成功则 COMMIT，异常则 ROLLBACK；",
        "返回完整订单对象，前端据此清空餐袋并跳转到订单页。",
    ], 1):
        r.bullet(f"（{i}）{item}")
    r.p("把“重算金额”与“写库”放在同一请求内，并且只信任数据库中的价格，可以从根本上杜绝客户端改价；"
        "把订单、明细、销量放在同一事务内，则保证任何一步失败都不会留下半张订单。")

    r.h2("3.4 订单状态机设计")
    r.p("订单状态是典型的有限状态机。系统定义五个状态：待接单 pending、制作中 preparing、配送中 delivering、已完成 completed、已取消 cancelled。"
        "合法迁移只有四条主链与两条取消链：待接单→制作中→配送中→已完成，以及待接单或制作中→已取消；已完成与已取消为终态。"
        "状态变更只能由管理员通过 PATCH 接口发起，服务端校验状态枚举值，前端则按当前状态只渲染唯一的“下一步”按钮，"
        "从界面上消除了非法跃迁的可能。状态迁移关系见图 3-2。")
    r.figure(DG / "07-state-order.png", "图 3-2  订单生命周期状态图", max_h=13.0)

    r.h2("3.5 登录失败限流算法")
    r.p("为防止暴力破解，系统在进程内维护一个“IP + 用户名”到失败记录的映射。每次登录先检查该键在最近 10 分钟内的失败次数，"
        "达到 8 次即直接拒绝并提示稍后再试；校验失败则写入一条时间戳，校验成功则清除该键。"
        "由于记录只保留最近窗口内的条目，内存占用与在线用户规模同阶，实现简单且无需额外中间件；"
        "生产环境可替换为 Redis 等共享存储以支持多实例部署。")

    r.h2("3.6 收藏与评价的一致性约束")
    r.p("收藏采用“先查后写 + 联合主键”的双重保证：PUT 与 DELETE 语义明确，重复收藏由 (user_id, dish_id) 主键冲突兜底，"
        "因此网络重试不会产生重复数据；菜单与后台菜品列表通过子查询实时统计收藏人数，并按收藏数支持排序。")
    r.p("评价的约束更严格：只有本人已完成订单中出现的菜品才能被评价，评分必须是 1—5 的整数，"
        "同一订单对同一菜品只能评价一次（唯一索引保证）。评价内容对登录用户可见，删除订单只把 order_id 置空而不删除评价，"
        "既保留了社区内容的连续性，又避免了“删单刷评”的漏洞。")

    r.h2("3.7 后台组合查询、分页与导出")
    r.p("后台订单查询支持状态、关键词（订单号 / 顾客 / 手机号 / 菜品名）、起止日期四类条件的任意组合。实现上把条件拼装为 WHERE 子句与参数数组，"
        "关键词通过多列 LIKE 命中订单主表与明细表，日期按本地日期边界换算为 UTC 时间比较；查询结果按创建时间倒序分页，每页 12 条，"
        "状态页签的数量统计复用同一套条件。")
    r.p("CSV 导出复用相同筛选条件，并在写出时对以 =、+、-、@ 开头的单元格前置单引号，防止在 Excel 中被当作公式执行，"
        "这是导出功能常见却容易被忽略的安全细节。")

    # ================= 四 =================
    r.h1("四、程序设计、调试过程及结果")

    r.h2("4.1 工程结构")
    r.p("项目采用扁平化目录组织，前后端与推荐服务并列，便于分别启动与演示。主要结构如下：")
    r.code([
        ".",
        "├─ server.js                  HTTP 服务、REST 路由、静态资源与鉴权",
        "├─ lib/",
        "│  ├─ db.js                   建表、迁移、连接与演示数据",
        "│  └─ security.js             scrypt 口令、会话令牌、订单号生成",
        "├─ public/",
        "│  ├─ index.html              单页入口",
        "│  ├─ styles/                 设计令牌、认证、用户端与后台样式",
        "│  ├─ js/                     app / api / state / shell / cart / ui ...",
        "│  │  ├─ views/               登录、菜单、订单、资料与后台各页面",
        "│  │  └─ components/          后台订单详情组件",
        "│  └─ assets/dishes/          菜品图片与占位图",
        "├─ ai_service/",
        "│  ├─ main.py                 FastAPI 推荐服务",
        "│  └─ requirements.txt",
        "├─ tests/",
        "│  ├─ smoke.mjs               无第三方依赖的接口集成测试",
        "│  └─ test_ai_recommend.py    推荐服务测试",
        "├─ docs/                      设计说明与界面截图",
        "└─ data/                      运行时生成的 SQLite 数据库",
    ])

    r.h2("4.2 关键业务流程时序")
    r.h3("4.2.1 登录与会话建立")
    r.p("登录流程的关键在于“口令校验”与“会话签发”两步分离：AuthService 先用参数化查询取出口令摘要，再以常数时间比较校验，"
        "通过后才生成随机令牌、把摘要写入会话表，最后通过 Set-Cookie 下发原始令牌。时序见图 4-1。")
    r.figure(DG / "08-seq-login.png", "图 4-1  登录与会话建立时序图", max_h=16.0)

    r.h3("4.2.2 餐袋结算与下单")
    r.p("下单时序体现了“前端只提交 ID 与数量、服务端重算金额”的设计：ApiClient 发送的请求体不含任何金额字段，"
        "OrderService 重新查询菜品、校验供应状态、计算总价，再在事务中完成三张表的写入。时序见图 4-2。")
    r.figure(DG / "09-seq-order.png", "图 4-2  提交订单时序图", max_h=16.5)

    r.h3("4.2.3 智能推荐请求")
    r.p("推荐请求横跨三个进程：浏览器、Node.js 与 FastAPI。Node.js 只做会话与身份一致性校验后转发，"
        "FastAPI 负责候选集构造、模型调用与结果校验，模型服务则可能是本机 Ollama 或云端 DeepSeek。"
        "任一环节超时或异常，都收敛为前端的一张兜底卡片，不影响菜单与下单。时序见图 4-3。")
    r.figure(DG / "10-seq-ai.png", "图 4-3  智能推荐时序图", max_h=16.5)

    r.h2("4.3 关键实现说明")
    r.h3("4.3.1 统一的请求分发与错误处理")
    r.p("服务端所有接口集中在 handleApi 中按“路径 + 方法”分发，业务异常统一抛出带状态码的 HttpError，"
        "由最外层捕获后转换为标准 JSON 错误；未预料的异常只记录日志并返回 500，不把内部堆栈暴露给客户端。"
        "这种集中式错误处理让每个接口的实现只需关注正常路径。")
    r.code([
        "function sendError(res, status, message) {",
        "  sendJson(res, status, { ok: false, error: message });",
        "}",
        "",
        "// 分发入口：先认证，后鉴权，再进入具体接口",
        "const user = getCurrentUser(req);",
        "if (pathname.startsWith('/api/')) {",
        "  await handleApi(req, res, url, user);",
        "}",
    ])
    r.h3("4.3.2 参数化查询与静态资源防穿越")
    r.p("所有涉及外部输入的 SQL 都使用预编译语句与占位符，杜绝拼接；动态 IN 列表通过按数量生成占位符实现。"
        "静态资源在解析路径后会强制校验最终路径位于 public 目录内，防止 ../ 穿越读取任意文件。")
    r.code([
        "const placeholders = ids.map(() => '?').join(',');",
        "const dishRows = db.prepare(",
        "  `SELECT * FROM dishes WHERE id IN (${placeholders})`",
        ").all(...ids);",
        "",
        "const target = path.resolve(PUBLIC_DIR, '.' + pathname);",
        "if (!target.startsWith(PUBLIC_DIR + path.sep)) {",
        "  return sendError(res, 403, '非法资源路径');",
        "}",
    ])
    r.h3("4.3.3 安全响应头与内容安全策略")
    r.p("每个响应都附加一组安全头：CSP 限制脚本与图片来源，X-Frame-Options 阻止页面被嵌套，"
        "X-Content-Type-Options 禁止浏览器猜测类型，Referrer-Policy 限制来源信息外泄。"
        "这些响应头与前端统一的 HTML 转义共同构成对 XSS 与点击劫持的防线。")

    r.h2("4.4 调试过程与问题解决")
    r.p("开发过程中遇到的问题主要集中在跨进程通信、数据库迁移与前端状态同步三方面，主要问题及处理见表 4-1。")
    r.table("表 4-1  主要调试问题与解决过程",
            ["序号", "问题现象", "原因分析", "解决方式"],
            [["1", "首次运行报错找不到 data/app.db", "数据库文件与目录尚未创建", "在 db.js 中先递归创建目录再打开连接，并集中执行建表语句"],
             ["2", "旧库升级后订单缺少用餐方式", "表结构变更未同步历史数据", "启动时读取 PRAGMA table_info，按需 ALTER TABLE 并设默认值 delivery"],
             ["3", "推荐卡片长期空白", "FastAPI 未启动时请求超时后无兜底", "Node.js 捕获异常返回空推荐与提示文案，前端渲染兜底卡片"],
             ["4", "“换一批”总是重复同样三道菜", "模型在相同提示词下输出稳定", "把上一批菜品 ID 作为 exclude_dish_ids 传入，并在服务端过滤"],
             ["5", "订单金额与前端显示不一致", "前端曾参与价格计算", "改为前端只传 ID 与数量，服务端以数据库价格重算"],
             ["6", "导出 CSV 在 Excel 中变成公式", "单元格以 = 开头被识别为公式", "导出时对危险起始字符前置单引号"],
             ["7", "修改密码后其他设备仍在线", "会话未按账号批量清理", "改密后保留当前会话、删除该账号其余会话"],
             ["8", "移动端出现横向滚动条", "固定宽度容器超出视口", "统一改用弹性布局与 max-width，图片设置 max-width:100%"]],
            widths=[1.2, 4.4, 4.6, 4.4], size=9.5)

    r.h2("4.5 测试与验收")
    r.h3("4.5.1 接口自动化测试")
    r.p("项目自带零依赖的接口集成测试 tests/smoke.mjs。测试会用临时数据库与随机空闲端口启动一个独立服务实例，"
        "顺序执行全部断言，结束后自动清理，不污染开发数据。当前共 89 项断言，最近一次运行全部通过。覆盖范围见表 4-2。")
    r.table("表 4-2  自动化测试覆盖范围",
            ["测试分组", "主要断言内容"],
            [["匿名与鉴权", "健康检查可用；未登录访问菜单与后台接口被拒绝"],
             ["登录与会话", "正确口令登录成功、错误口令失败；新口令生效、旧口令失效；登出后会话失效"],
             ["权限隔离", "顾客访问后台接口返回 403，不能新增菜品"],
             ["资料与密码", "修改昵称、手机号、地址；修改密码后旧口令不可登录"],
             ["订单创建", "金额由服务端计算、订单号生成、初始状态为 pending、堂食可无地址、外送地址必填、非法用餐方式被拒、售罄菜品不可下单"],
             ["订单查询", "顾客只能看到本人订单；管理员可按状态、关键词、日期范围查询"],
             ["订单删除", "本人可删除、他人不可删除"],
             ["菜品管理", "新增、改价、改分类、上下架、删除；非法价格与空名称被拒"],
             ["用户与管理员", "用户搜索与删除、删除后无法登录；管理员新增、改密、删除；不能删除自己"],
             ["收藏与评价", "收藏幂等、收藏人数统计、评价资格与星级范围、重复评价被拒、管理员 CSV 导出"]],
            widths=[3.4, 11.2])

    r.h3("4.5.2 推荐服务测试与界面验收")
    r.p("推荐服务另有 Python 测试，覆盖参数校验、候选集构造、结果过滤与异常降级；当模型返回少于三道或包含非法 ID 时，"
        "服务应返回 503 而不是错误数据。界面层使用 Chromium 在 1440×1000 与 390×844 两种视口完成端到端验收，"
        "包括管理员新增与删除菜品、筛选并处理订单、新增管理员，顾客加购、结算、下单、查看详情、删除订单、修改资料、退出登录，"
        "以及新用户注册与移动端导航等 11 条链路，过程中无页面脚本错误。")

    r.h2("4.6 运行结果")
    r.p("系统启动后访问 http://127.0.0.1:4173 即进入登录页，界面以奶油纸色、深森林绿与陶土红构成的餐饮品牌视觉呈现。"
        "主要界面运行效果如下。")
    r.figure(SHOTS / "login.jpg", "图 4-4  登录页面", max_w=12.5, max_h=9.0)
    r.figure(SHOTS / "menu.jpg", "图 4-5  今日菜单与智能推荐", max_w=12.5, max_h=9.0)
    r.figure(SHOTS / "dashboard.jpg", "图 4-6  经营概览", max_w=12.5, max_h=9.2)
    r.figure(SHOTS / "admin-orders.jpg", "图 4-7  后台订单管理与筛选", max_w=12.5, max_h=9.2)
    r.figure(SHOTS / "order-processing.jpg", "图 4-8  订单处理弹窗", max_w=12.5, max_h=9.0)
    r.figure(SHOTS / "mobile-menu.jpg", "图 4-9  移动端菜单", max_w=6.4, max_h=13.5)

    # ================= 五 =================
    r.h1("五、总结")

    r.h2("5.1 完成情况")
    r.p("本次实训完成了一套可运行、可演示、可测试的网上订餐管理系统：实现了顾客注册登录、菜单浏览、收藏评价、餐袋下单、"
        "订单跟踪，以及管理员的菜品、订单、用户、管理员管理与经营概览，共 14 项功能需求全部落地；"
        "配套的接口集成测试共 89 项断言全部通过，界面在桌面与移动两种视口下完成端到端验收。"
        "在此基础上完成的智能菜品推荐，把大模型能力接入真实业务流程，并实现了超时控制、结果校验与降级兜底。")

    r.h2("5.2 主要特色")
    for item in [
        "**服务端权威的金额计算：** 前端只提交菜品 ID 与数量，服务端按数据库价格重算，从机制上杜绝改价下单。",
        "**快照式的历史订单：** 订单保存用户、配送与菜品快照，菜品改价、下架、删除甚至用户注销都不会破坏历史数据。",
        "**双重的权限边界：** 前端路由守卫与服务端接口鉴权同时生效，越权访问在两层都会失败。",
        "**可降级的智能推荐：** 推荐服务独立部署、只读访问数据库，任一环节故障都不影响主流程，体现“增强功能不拖垮主功能”的工程取舍。",
        "**零依赖的技术选型：** 仅凭 Node.js 内置模块即可运行，便于在离线环境复现与讲解原理。",
    ]:
        r.bullet(item)

    r.h2("5.3 不足与改进方向")
    r.p("系统仍有改进空间：一是未接入在线支付与退款，订单金额仍为“下单即确认”的模拟交易；二是菜品没有规格与库存概念，"
        "无法表达份量、辣度与实时余量；三是登录限流保存在进程内存，多实例部署时失效；四是推荐依赖单个模型的输出质量，"
        "尚缺少基于协同过滤的离线召回作为补充。后续可以从支付对接、库存扣减、订单实时推送（SSE / WebSocket）、"
        "多门店与操作审计日志等方向继续扩展。")

    # ================= 六 =================
    r.h1("六、参考文献")
    refs = [
        "[1] 刘增杰, 张晨光. Node.js 实战[M]. 北京: 清华大学出版社, 2021.",
        "[2] 李东, 王振. Web 前端开发技术: HTML5、CSS3、JavaScript[M]. 3版. 北京: 人民邮电出版社, 2022.",
        "[3] 王珊, 萨师煊. 数据库系统概论[M]. 5版. 北京: 高等教育出版社, 2014.",
        "[4] 张峰, 陈磊. 基于 REST 架构的 Web 服务设计与实现[J]. 计算机应用与软件, 2020, 37(8): 45-51.",
        "[5] 陈晓红, 刘洋. Web 应用系统中的会话安全机制研究[J]. 信息安全研究, 2021, 7(3): 262-269.",
        "[6] 李航. 统计学习方法[M]. 2版. 北京: 清华大学出版社, 2019.",
        "[7] Fielding R T. Architectural Styles and the Design of Network-based Software Architectures[D]. Irvine: University of California, 2000.",
        "[8] OWASP Foundation. OWASP Top 10:2021 — The Ten Most Critical Web Application Security Risks[EB/OL]. https://owasp.org/Top10/, 2021.",
        "[9] Node.js Documentation. node:sqlite — SQLite module[EB/OL]. https://nodejs.org/api/sqlite.html, 2025.",
        "[10] FastAPI Documentation[EB/OL]. https://fastapi.tiangolo.com/, 2025.",
    ]
    for ref in refs:
        para = r.p(ref, indent=False)
        para.paragraph_format.left_indent = Cm(0.85)
        para.paragraph_format.first_line_indent = Cm(-0.85)

    # ================= 七 =================
    r.h1("七、详细分工说明")
    r.p("本项目由三名成员共同完成，按“后端与数据、前端与交互、后台与智能推荐”三个方向分工，并在关键节点交叉评审。"
        "具体分工与工作量占比见表 7-1。")
    r.table("表 7-1  项目分工说明",
            ["姓名", "学号", "主要工作", "占比"],
            [["郝宇凡", "Z2513020208",
              "服务端架构与 REST 接口；数据库设计与迁移；会话认证、角色鉴权、口令与限流；订单事务与金额重算；接口自动化测试",
              "35%"],
             ["黄思宇", "Z2513020209",
              "前端框架与 Hash 路由；菜单、餐袋、订单、资料页面；设计令牌与响应式布局；移动端导航与交互细节；界面验收",
              "35%"],
             ["刘君塞", "Z2513020217",
              "后台经营概览与图表；菜品、订单、用户、管理员管理页面；订单处理组件；FastAPI 推荐服务与模型联调；文档与演示",
              "30%"]],
            widths=[2.2, 3.4, 7.6, 1.6])
    r.p("此外，需求分析、数据库 E-R 设计、接口约定与最终文档由三人共同讨论确定；各模块完成后互相进行代码走查与联调测试。")

    # ================= 八 =================
    r.h1("八、教师答辩意见")
    r.table("表 8-1  教师答辩意见",
            ["项目", "内容"],
            [["答辩记录", "\n\n\n\n"],
             ["提问与回答", "\n\n\n\n"],
             ["成绩评定", "\n\n"],
             ["指导教师签名", "\n\n"],
             ["日期", "\n\n"]],
            widths=[3.0, 11.6])

    # 更新域标记，让 Word 打开时刷新目录与页码
    r.repack_section_breaks()
    # 去掉模板的文档网格，否则每行会被拉到网格高度
    for sect in doc.sections:
        for grid in sect._sectPr.findall(qn("w:docGrid")):
            sect._sectPr.remove(grid)
    # 目录为静态生成，页脚使用 PAGE 域，无需 updateFields 提示
    settings = doc.settings.element
    for old in settings.findall(qn("w:updateFields")):
        settings.remove(old)

    doc.core_properties.title = "食光里 · 网上订餐管理系统说明书"
    doc.core_properties.author = "郝宇凡、黄思宇、刘君塞"
    doc.core_properties.subject = "Web 系统开发综合实训"
    doc.save(str(OUT))
    print("saved:", OUT)
    return OUT


if __name__ == "__main__":
    build()
