# lock-on the ripper 専用のタイル（オリジナル）: 1888年の霧の夜の廃駅・地下・旧市街に要るもの。
# 線路・砂利・ホームの縁・濡れた石畳・水たまり・ガス灯・ポスターの壁・時刻表・鉄の柱・客車・下水・格子・電信機・新聞の束・濡れたレンガ道・割れた窓。
# 使い方: python3 tools/make-tiles.py .   → assets/tilesets/tiles-ripper.png（32×32、8列）と tools/tiles-ripper.json（タイル定義）
import json, os, random, sys
from PIL import Image

P = sys.argv[1] if len(sys.argv) > 1 else "."
T = 32
COLS = 8
rnd = random.Random(1888)

def hexc(h, a=255): h = h.lstrip("#"); return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)
def mix(c1, c2, t): return tuple(round(c1[i] + (c2[i] - c1[i]) * t) for i in range(4))

class Tile:
    def __init__(self): self.im = Image.new("RGBA", (T, T), (0, 0, 0, 0)); self.px = self.im.load()
    def put(self, x, y, c):
        if 0 <= x < T and 0 <= y < T: self.px[x, y] = c
    def rect(self, x0, y0, x1, y1, c):
        for y in range(max(0, y0), min(T, y1 + 1)):
            for x in range(max(0, x0), min(T, x1 + 1)): self.px[x, y] = c
    def noise(self, x0, y0, x1, y1, colors, weights=None):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1): self.put(x, y, rnd.choices(colors, weights)[0])
    def hline(self, x0, x1, y, c): self.rect(x0, y, x1, y, c)
    def vline(self, x, y0, y1, c): self.rect(x, y0, x, y1, c)

STONE = [hexc("#3b3f44"), hexc("#43484e"), hexc("#363a3f")]
STONE_HI, STONE_DK = hexc("#5a6067"), hexc("#25282c")
GRAVEL = [hexc("#4b4844"), hexc("#5a5650"), hexc("#3c3a37"), hexc("#68625a")]
SLEEPER, SLEEPER_HI, SLEEPER_DK = hexc("#4b3526"), hexc("#634732"), hexc("#33241a")
RAIL, RAIL_HI, RAIL_DK = hexc("#7d848c"), hexc("#b8c0c8"), hexc("#4e545b")
BRICK = [hexc("#6b3a2e"), hexc("#74402f"), hexc("#5f3328")]
MORTAR = hexc("#2f2420")
WATER, WATER2, SHEEN = hexc("#1c2632"), hexc("#25313f"), hexc("#5d7189")
IRON, IRON_HI, IRON_DK = hexc("#2c3136"), hexc("#4a535b"), hexc("#1a1d20")
GLASS, GLOW = hexc("#ffd27a"), hexc("#fff1c4")
PAPER, PAPER_DK, INK, RED = hexc("#b9ab8c"), hexc("#958667"), hexc("#3b332a"), hexc("#7b2c22")

def cobbles(t, wet=True):
    t.rect(0, 0, T - 1, T - 1, STONE_DK)
    for row in range(4):
        y0 = row * 8; off = (row % 2) * 4
        for col in range(-1, 5):
            x0 = col * 8 + off
            c = rnd.choice(STONE)
            t.rect(x0 + 1, y0 + 1, x0 + 6, y0 + 6, c)
            t.hline(x0 + 1, x0 + 5, y0 + 1, mix(c, STONE_HI, 0.5))
            if wet and rnd.random() < 0.35: t.put(x0 + 2 + rnd.randrange(3), y0 + 2 + rnd.randrange(3), SHEEN)

def bricks(t, base=BRICK):
    t.rect(0, 0, T - 1, T - 1, MORTAR)
    for row in range(8):
        y0 = row * 4; off = (row % 2) * 4
        for col in range(-1, 5):
            x0 = col * 8 + off
            c = rnd.choice(base)
            t.rect(x0 + 1, y0, x0 + 7, y0 + 2, c)
            t.hline(x0 + 1, x0 + 6, y0, mix(c, hexc("#a26a55"), 0.35))

tiles = []  # (name, passable, extra)
def add(name, passable, t, **extra): tiles.append((name, passable, t.im, extra))

# 0 線路（縦）: sleepers across, two rails down
t = Tile(); t.noise(0, 0, T - 1, T - 1, GRAVEL)
for y0 in (2, 12, 22):
    t.rect(3, y0, 28, y0 + 5, SLEEPER); t.hline(3, 28, y0, SLEEPER_HI); t.hline(3, 28, y0 + 5, SLEEPER_DK)
for x in (8, 22):
    t.rect(x, 0, x + 2, T - 1, RAIL); t.vline(x + 1, 0, T - 1, RAIL_HI); t.vline(x + 2, 0, T - 1, RAIL_DK)
add("線路", True, t)
# 1 砂利（バラスト）
t = Tile(); t.noise(0, 0, T - 1, T - 1, GRAVEL, [3, 3, 2, 1]); add("砂利", True, t)
# 2 ホームの縁（右が線路）
t = Tile(); cobbles(t); t.rect(26, 0, T - 1, T - 1, hexc("#2a2d31")); t.rect(24, 0, 25, T - 1, hexc("#b9a24f")); t.vline(24, 0, T - 1, hexc("#d6c16a"))
for y in range(0, T, 4): t.put(29, y + 1, STONE_HI)
add("ホームの縁", True, t)
# 3 濡れた石畳
t = Tile(); cobbles(t); add("濡れた石畳", True, t)
# 4 水たまり
t = Tile(); cobbles(t)
for y in range(8, 26):
    w = int(11 * (1 - ((y - 17) / 9.5) ** 2) ** 0.5)
    t.rect(16 - w - 2, y, 16 + w, y, WATER if y % 3 else WATER2)
for (x, y) in ((10, 12), (11, 12), (18, 18), (19, 18), (20, 18), (14, 22)): t.put(x, y, SHEEN)
add("水たまり", True, t, stepEffect="splash")
# 5 ガス灯
t = Tile(); cobbles(t)
t.rect(15, 10, 16, 30, IRON); t.vline(15, 10, 30, IRON_HI); t.rect(12, 29, 19, 31, IRON_DK)
t.rect(11, 2, 20, 9, IRON); t.rect(12, 3, 19, 8, GLASS); t.rect(14, 4, 17, 7, GLOW); t.rect(10, 1, 21, 1, IRON_DK); t.rect(14, 0, 17, 0, IRON)
add("ガス灯", False, t)
# 6 ポスターの壁
t = Tile(); bricks(t)
t.rect(4, 6, 14, 22, PAPER); t.rect(4, 6, 14, 8, RED);
for y in (11, 13, 15, 17): t.hline(6, 12, y, INK)
t.put(14, 22, (0, 0, 0, 0)); t.rect(12, 20, 14, 22, mix(PAPER_DK, MORTAR, 0.5))
t.rect(18, 4, 27, 16, PAPER_DK); t.hline(19, 26, 7, INK); t.hline(19, 25, 10, INK); t.rect(23, 13, 27, 16, BRICK[0])
add("ポスターの壁", False, t)
# 7 時刻表
t = Tile(); bricks(t)
t.rect(3, 5, 28, 25, hexc("#1d2420")); t.rect(4, 6, 27, 24, hexc("#26302a"))
for y in range(8, 24, 3): t.hline(6, 16, y, hexc("#c9c2a8")); t.hline(19, 25, y, hexc("#c9c2a8") if y % 2 else hexc("#9a937a"))
t.rect(3, 5, 28, 5, hexc("#8a7a4a"))
add("時刻表の壁", False, t)
# 8 鉄の柱
t = Tile(); cobbles(t)
t.rect(11, 0, 20, T - 1, IRON); t.rect(11, 0, 12, T - 1, IRON_HI); t.rect(19, 0, 20, T - 1, IRON_DK)
for y in range(3, T, 7): t.put(14, y, IRON_HI); t.put(17, y, IRON_HI)
t.rect(9, 27, 22, 31, IRON_DK)
add("鉄の柱", False, t)
# 9 客車（屋根）
t = Tile(); t.rect(0, 0, T - 1, T - 1, hexc("#2b2f2c"))
for x in range(0, T, 4): t.vline(x, 0, T - 1, hexc("#3a403b"))
t.rect(0, 0, T - 1, 1, hexc("#1b1e1c")); t.rect(0, 30, T - 1, 31, hexc("#1b1e1c")); t.rect(14, 12, 18, 18, hexc("#4a504b"))
add("客車の屋根", False, t)
# 10 客車（窓・明かり）
t = Tile(); t.rect(0, 0, T - 1, T - 1, hexc("#24352a")); t.rect(0, 0, T - 1, 2, hexc("#3a4a3e")); t.rect(0, 27, T - 1, 31, hexc("#151d17"))
for x0 in (4, 18):
    t.rect(x0, 7, x0 + 9, 20, hexc("#141a17")); t.rect(x0 + 1, 8, x0 + 8, 19, hexc("#d9a650")); t.rect(x0 + 2, 9, x0 + 5, 12, hexc("#f2d08a"))
t.hline(0, T - 1, 23, hexc("#b39a52"))
add("客車の窓", False, t)
# 11 下水の水路
t = Tile(); t.rect(0, 0, T - 1, T - 1, WATER)
for y in range(0, T, 5):
    x = (y * 7) % T; t.hline(x, min(T - 1, x + 6), y, WATER2); t.put((x + 9) % T, y + 2, SHEEN)
t.rect(0, 0, 1, T - 1, STONE_DK); t.rect(30, 0, 31, T - 1, STONE_DK)
add("下水の水路", False, t)
# 12 排水溝の格子
t = Tile(); t.rect(0, 0, T - 1, T - 1, WATER2)
for x in range(2, T, 5): t.rect(x, 0, x + 1, T - 1, IRON); t.vline(x, 0, T - 1, IRON_HI)
t.rect(0, 0, T - 1, 1, IRON_DK); t.rect(0, 30, T - 1, 31, IRON_DK)
add("排水溝の格子", True, t)
# 13 電信機の机
t = Tile(); t.rect(0, 0, T - 1, T - 1, hexc("#2a201a"))
t.rect(2, 10, 29, 27, hexc("#5a3f2a")); t.hline(2, 29, 10, hexc("#7a5a3e")); t.rect(2, 26, 29, 27, hexc("#3a281b"))
t.rect(6, 13, 15, 19, hexc("#8a7a52")); t.rect(8, 11, 13, 13, hexc("#b9a46a")); t.put(10, 10, hexc("#d8c890"))
t.rect(18, 15, 26, 18, hexc("#2c2f33")); t.rect(19, 16, 25, 17, hexc("#a9b0b8")); t.rect(21, 12, 23, 15, hexc("#6b5a3a"))
for i in range(5): t.put(4 + i * 5, 23, PAPER)
add("電信機の机", False, t)
# 14 新聞の束
t = Tile(); t.rect(0, 0, T - 1, T - 1, (0, 0, 0, 0)); cobbles(t, wet=False)
for (x0, y0) in ((3, 6), (14, 4), (8, 17), (19, 16)):
    t.rect(x0, y0, x0 + 10, y0 + 8, PAPER); t.rect(x0, y0 + 7, x0 + 10, y0 + 8, PAPER_DK)
    t.hline(x0 + 1, x0 + 8, y0 + 2, INK); t.hline(x0 + 1, x0 + 6, y0 + 4, INK); t.vline(x0 + 5, y0, y0 + 8, hexc("#6b5a3a"))
add("新聞の束", False, t)
# 15 濡れたレンガ道
t = Tile(); bricks(t, [hexc("#5a3a30"), hexc("#634034"), hexc("#4d322a")])
for _ in range(10): t.put(rnd.randrange(T), rnd.randrange(T), SHEEN)
add("濡れたレンガ道", True, t)
# 16 割れた窓の壁
t = Tile(); bricks(t)
t.rect(7, 5, 24, 24, hexc("#20262c")); t.rect(8, 6, 23, 23, hexc("#0f1418")); t.vline(15, 6, 23, IRON); t.hline(8, 23, 14, IRON)
for (x, y) in ((10, 8), (11, 9), (12, 11), (19, 17), (20, 16), (21, 18)): t.put(x, y, hexc("#7a8a98"))
t.rect(6, 25, 25, 26, hexc("#4a4f55"))
add("割れた窓", False, t)
# 17 辻馬車（黒い箱形の車体と大きな車輪。左の馬に引かれる）
BLACK, BLACK_HI = hexc("#15171a"), hexc("#3a3f46")
t = Tile(); cobbles(t)
t.rect(6, 4, 29, 21, BLACK); t.hline(6, 29, 4, BLACK_HI); t.vline(29, 4, 21, BLACK_HI)
t.rect(10, 7, 19, 14, hexc("#3a2f22")); t.rect(11, 8, 18, 13, GLASS)            # lit window
t.rect(24, 1, 27, 4, BLACK); t.put(25, 2, BLACK_HI)                              # driver's seat
t.hline(0, 6, 15, hexc("#5a4630")); t.hline(0, 6, 16, hexc("#3d2f20"))           # shafts toward the horse
cx, cy, r = 17, 23, 7                                                            # big spoked wheel
for a in range(0, 360, 4):
    import math
    x = cx + round(r * math.cos(math.radians(a))); y = cy + round(r * math.sin(math.radians(a))); t.put(x, y, hexc("#6e5434"))
for a in range(0, 360, 45):
    for k in range(1, r):
        t.put(cx + round(k * math.cos(math.radians(a))), cy + round(k * math.sin(math.radians(a))), hexc("#4f3c26"))
t.put(cx, cy, BLACK_HI)
add("辻馬車", False, t)
# 18 馬（左向き。濡れた石畳の上）
t = Tile(); cobbles(t)
HORSE, HORSE_HI, HORSE_DK = hexc("#4a3222"), hexc("#6b4a32"), hexc("#2e1f15")
t.rect(9, 10, 27, 19, HORSE); t.hline(9, 27, 10, HORSE_HI)                       # body
t.rect(4, 4, 10, 12, HORSE); t.rect(1, 5, 5, 9, HORSE); t.put(2, 6, HORSE_DK)    # neck and head
t.rect(5, 2, 9, 5, HORSE_DK)                                                     # mane
for x in (10, 13, 23, 26): t.rect(x, 19, x + 1, 28, HORSE_DK)                    # legs
t.rect(27, 11, 29, 20, HORSE_DK)                                                 # tail
t.rect(12, 12, 21, 13, hexc("#1d1d1d")); t.put(16, 14, hexc("#8a7a4a"))          # harness
add("馬", False, t)
# 19 タイルの床（駅舎のすり減った市松模様）
t = Tile()
for y in range(0, T, 8):
    for x in range(0, T, 8):
        c = hexc("#8c8573") if (x // 8 + y // 8) % 2 == 0 else hexc("#3b3a36")
        t.rect(x, y, x + 7, y + 7, c)
        if rnd.random() < 0.4: t.put(x + rnd.randrange(8), y + rnd.randrange(8), mix(c, hexc("#20201e"), 0.4))
for y in range(0, T, 8): t.hline(0, T - 1, y, hexc("#2b2a27"))
for x in range(0, T, 8): t.vline(x, 0, T - 1, hexc("#2b2a27"))
add("タイルの床", True, t)
# 20 ホームの床（大きな石板）
t = Tile(); t.rect(0, 0, T - 1, T - 1, hexc("#2c2f33"))
for (x0, y0, x1, y1) in ((1, 1, 15, 14), (17, 1, 30, 14), (1, 16, 22, 30), (24, 16, 30, 30)):
    c = rnd.choice(STONE); t.rect(x0, y0, x1, y1, c); t.hline(x0, x1, y0, mix(c, STONE_HI, 0.5))
for _ in range(6): t.put(rnd.randrange(T), rnd.randrange(T), SHEEN)
add("ホームの床", True, t)
# 21 暖炉（待合室。火が入っている）
t = Tile(); bricks(t)
t.rect(5, 10, 26, 30, hexc("#2a1d17")); t.rect(3, 7, 28, 10, hexc("#5b5550")); t.hline(3, 28, 7, hexc("#7c756e"))
t.rect(8, 14, 23, 30, hexc("#120b08"))
for (x, y, c) in ((12, 26, "#ff8a2a"), (13, 25, "#ffb347"), (15, 24, "#ffd27a"), (16, 23, "#fff1c4"), (18, 25, "#ffb347"), (19, 26, "#ff8a2a"),
                  (14, 27, "#ff6a1a"), (17, 27, "#ff6a1a"), (15, 26, "#ffcf7a"), (16, 26, "#ffcf7a")):
    t.rect(x, y, x, 29, hexc(c))
t.rect(9, 29, 22, 30, hexc("#3a2a1a"))
add("暖炉", False, t)
# 22 切符売り場の窓口
t = Tile(); t.rect(0, 0, T - 1, T - 1, hexc("#4b3526"))
t.rect(0, 0, T - 1, 3, hexc("#634732")); t.rect(4, 6, 27, 22, hexc("#1d1712")); t.rect(5, 7, 26, 21, hexc("#5f5a3a"))
for x in range(8, 26, 4): t.vline(x, 7, 21, hexc("#2b2a24"))
t.rect(0, 23, T - 1, 26, hexc("#7a5a3a")); t.rect(10, 9, 21, 12, hexc("#c9b98a")); t.hline(11, 20, 10, INK)
add("切符売り場", False, t)
# 23 床板（駅舎の中。長い板を横に張った暗いクルミ色）
t = Tile(); t.rect(0, 0, T - 1, T - 1, hexc("#1f1611"))
for row in range(4):
    y0 = row * 8; off = (row * 11) % 32
    for start in (off - 32, off):
        c = rnd.choice([hexc("#4a3324"), hexc("#533a29"), hexc("#43301f")])
        t.rect(max(0, start), y0, min(T - 1, start + 30), y0 + 6, c)
        t.hline(max(0, start), min(T - 1, start + 30), y0, mix(c, hexc("#7a5a40"), 0.35))
        for x in range(max(0, start) + 3, min(T - 1, start + 30), 9): t.put(x, y0 + 3, mix(c, hexc("#1a120c"), 0.5))
    t.vline(off % 32, y0, y0 + 6, hexc("#1f1611"))
add("床板", True, t)
# 24 壁の上端（駅舎の仕切り壁を上から見たところ。縦に並べると一続きの壁になる）
t = Tile(); t.noise(0, 0, T - 1, T - 1, [hexc("#2a2320"), hexc("#2e2723"), hexc("#26201d")])
t.rect(0, 0, 2, T - 1, hexc("#4d4038")); t.rect(T - 3, 0, T - 1, T - 1, hexc("#3a302a")); t.vline(3, 0, T - 1, hexc("#1a1512"))
add("壁の上端", False, t)

rows = (len(tiles) + COLS - 1) // COLS
atlas = Image.new("RGBA", (COLS * T, rows * T), (0, 0, 0, 0))
for i, (_, _, im, _) in enumerate(tiles): atlas.paste(im, ((i % COLS) * T, (i // COLS) * T))
os.makedirs(os.path.join(P, "assets/tilesets"), exist_ok=True)
atlas.save(os.path.join(P, "assets/tilesets/tiles-ripper.png"))
defs = [{"name": n, "passable": p, "index": i, **extra} for i, (n, p, _, extra) in enumerate(tiles)]
json.dump({"columns": COLS, "rows": rows, "tiles": defs}, open(os.path.join(P, "tools/tiles-ripper.json"), "w"), ensure_ascii=False, indent=1)
atlas.resize((COLS * T * 4, rows * T * 4), Image.NEAREST).save(os.path.join(P, "tools/tiles-ripper-preview.png"))
print(f"OK {len(tiles)} tiles → assets/tilesets/tiles-ripper.png")
