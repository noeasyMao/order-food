"""Find the page of each chapter heading in the rendered pages."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

CHAP = ["一、实训任务与要求", "二、设计内容及方案", "三、算法分析与设计",
        "四、程序设计、调试过程及结果", "五、总结", "六、参考文献",
        "七、详细分工说明", "八、教师答辩意见"]

root = Path(sys.argv[1])


def bands(img, top=90, bottom=400, thresh=110):
    g = np.array(img.convert("L"))
    ink = g < thresh
    rows = ink[top:bottom, 120:1120].sum(axis=1)
    out, start = [], None
    for i, c in enumerate(rows):
        if c >= 3 and start is None:
            start = i
        elif c < 3 and start is not None:
            out.append((top + start, top + i))
            start = None
    if start is not None:
        out.append((top + start, top + bottom))
    return out, ink


pages = sorted(root.glob("page-*.png"))
print("pages:", len(pages))
for i, p in enumerate(pages, 1):
    img = Image.open(p)
    bs, ink = bands(img)
    desc = []
    for (a, b) in bs[:3]:
        sub = ink[a:b, 120:1120]
        cols = np.where(sub.any(axis=0))[0]
        left = int(cols[0]) + 120 if len(cols) else -1
        right = int(cols[-1]) + 120 if len(cols) else -1
        desc.append(f"h={b - a} x={left}-{right}")
    print(f"{i:2d} " + " | ".join(desc))
