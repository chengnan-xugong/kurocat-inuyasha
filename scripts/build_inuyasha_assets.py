#!/usr/bin/env python3
"""
Build KuroCat Inuyasha sprite assets from the user's reference images.

For each expression image:
  1) flood-fill background from the border (color-distance based) -> transparent
  2) crop to content bbox
  3) fit into a fixed 340x540 transparent frame, bottom-center anchored (feet align)
For the full-body transparent reference -> neutral.png (same framing).

NOTE: automated background removal is best-effort. It will struggle where the
character color matches the background (silver hair on white, red robe on red).
Swap in hand-cut PNGs with the same filenames to improve quality.
"""
import os
from PIL import Image, ImageFilter, ImageDraw
from collections import deque

SRC = r"D:\deepseek\犬夜叉"
OUT = r"D:\deepseek\kurocat-src\KuroCat-main\src\assets\inuyasha"

FRAME_W, FRAME_H = 340, 540
CONTENT_W, CONTENT_H = 320, 520
MARGIN = 10

# mapping: source file -> output sprite key (expression order per user spec)
MAP = [
    ("全身外观参照.png", "neutral"),
    # idle (no input): scratch ear -> bored -> sleepy -> asleep
    ("无操作表情1.png", "idle_1"),
    ("无操作表情2.jpg", "idle_2"),
    ("无操作表情3.jpg", "idle_3"),
    ("无操作表情4.png", "idle_4"),
    # pet (touched): increasingly shy
    ("被摸表情参考1.jpg", "pet_1"),
    ("被摸表情参考2.png", "pet_2"),
    ("被摸表情参考3.png", "pet_3"),
    ("被摸表情参考4.png", "pet_4"),
    ("被摸表情参照5.jpg", "pet_5"),
    # typing: happy -> increasingly angry
    ("打字表情参考1.jpg", "type_1"),
    ("打字表情参考2.png", "type_2"),
    ("打字表情参考3.png", "type_3"),
    ("打字表情参考4.png", "type_4"),
    ("打字表情参照5.png", "type_5"),
]


def load_rgba(path):
    return Image.open(path).convert("RGBA")


def border_color(img):
    w, h = img.size
    px = img.load()
    from collections import Counter
    cnt = Counter()
    for x in range(w):
        cnt[px[x, 0][:3]] += 1
        cnt[px[x, h - 1][:3]] += 1
    for y in range(h):
        cnt[px[0, y][:3]] += 1
        cnt[px[w - 1, y][:3]] += 1
    return cnt.most_common(1)[0][0]


def dist(a, b):
    return abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(a[2] - b[2])


def remove_background(img, seed_tol=46, spread_tol=22):
    """Flood fill background from the border. Returns RGBA with bg transparent."""
    w, h = img.size
    px = img.load()
    seed = border_color(img)
    # Build a mask in numpy-free pure python (deque BFS)
    bg = [[False] * w for _ in range(h)]
    dq = deque()
    for x in range(w):
        for y in (0, h - 1):
            if dist(px[x, y][:3], seed) <= seed_tol and not bg[y][x]:
                bg[y][x] = True
                dq.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if dist(px[x, y][:3], seed) <= seed_tol and not bg[y][x]:
                bg[y][x] = True
                dq.append((x, y))
    while dq:
        x, y = dq.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx]:
                c = px[nx, ny][:3]
                if dist(c, seed) <= seed_tol or (
                    (x, y) != (-1, -1) and dist(c, px[x, y][:3]) <= spread_tol
                ):
                    bg[ny][nx] = True
                    dq.append((nx, ny))
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    op = out.load()
    for y in range(h):
        for x in range(w):
            if not bg[y][x]:
                op[x, y] = px[x, y]
    return out


def content_bbox(img):
    w, h = img.size
    px = img.load()
    minx, miny, maxx, maxy = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 12:
                if x < minx: minx = x
                if x > maxx: maxx = x
                if y < miny: miny = y
                if y > maxy: maxy = y
    if maxx < minx:
        return None
    return (minx, miny, maxx, maxy)


def fit_frame(img):
    bb = content_bbox(img)
    if bb is None:
        return Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
    minx, miny, maxx, maxy = bb
    crop = img.crop((minx, miny, maxx + 1, maxy + 1))
    cw, ch = crop.size
    scale = min(CONTENT_W / cw, CONTENT_H / ch)
    nw, nh = max(1, int(cw * scale)), max(1, int(ch * scale))
    crop = crop.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
    x = (FRAME_W - nw) // 2
    y = FRAME_H - nh - MARGIN
    canvas.alpha_composite(crop, (x, y))
    return canvas


def main():
    os.makedirs(OUT, exist_ok=True)
    for fname, key in MAP:
        src = os.path.join(SRC, fname)
        if not os.path.exists(src):
            print(f"MISSING {src}")
            continue
        img = load_rgba(src)
        # full-body reference already has transparent bg; others need removal
        if fname == "全身外观参照.png":
            clean = img
        else:
            clean = remove_background(img)
        framed = fit_frame(clean)
        outpath = os.path.join(OUT, f"{key}.png")
        framed.save(outpath)
        bb = content_bbox(clean)
        print(f"{key:10s} <- {fname:22s} size={img.size} content_bbox={bb} -> {outpath}")


if __name__ == "__main__":
    main()
