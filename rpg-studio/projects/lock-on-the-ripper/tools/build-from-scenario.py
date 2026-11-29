# 組み立て用: Scenario Studio の書き出し（source/）から、マップ・会話・イベント・データベース・project.json・テストを作る。
# 注意: 再実行すると、それらのファイルは作り直される（工房の画面で直した内容は上書きされる）。
#       絵・曲は触らない。タイル（tools/make-tiles.py）と音（tools/make-sounds.py）は先に作っておき、ここで tiles.json と assets.json に登録する。
# 使い方: python3 tools/build-from-scenario.py source/lock_on_the_ripper_scenario_studio.json .
"""
lock-on the ripper: builds the game data (maps, dialogues, events, database, project.json, tests) from the creator's
Scenario Studio export. The scenario's facts (who did what, when, the evidence, the endings) come from the export;
this script only decides how they are played: the maps, the lights and weather, the staging, the sounds and the menu.
"""
import json, sys, os

SRC, P = sys.argv[1], sys.argv[2]
S = json.load(open(SRC))['scenario']
EV = {e['id']: e for e in S['evidence']}
END = {e['id']: e for e in S['endings']}
fmt = lambda v: json.dumps(v, ensure_ascii=False, indent=2) + "\n"
def write(rel, v):
    path = os.path.join(P, rel); os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w').write(v if isinstance(v, str) else fmt(v))

# ------------------------------------------------------------------ own tiles and sounds → tiles.json / assets.json
# Codes for the tiles made by tools/make-tiles.py (in the order of tools/tiles-ripper.json).
RIPPER_CODES = "アイウエオカキクケコサシスセソタチツテトナニヌネノ"
RT = json.load(open(os.path.join(P, "tools/tiles-ripper.json")))
assert len(RT["tiles"]) == len(RIPPER_CODES), "tools/make-tiles.py のタイル数と RIPPER_CODES が合いません"
CODE = {t["name"]: RIPPER_CODES[i] for i, t in enumerate(RT["tiles"])}

def avg_color(index):
    try:
        from PIL import Image
        im = Image.open(os.path.join(P, "assets/tilesets/tiles-ripper.png")).convert("RGB")
        cols = RT["columns"]; x0, y0 = (index % cols) * 32, (index // cols) * 32
        px = [im.getpixel((x, y)) for y in range(y0, y0 + 32, 2) for x in range(x0, x0 + 32, 2)]
        return "#%02x%02x%02x" % tuple(sum(p[i] for p in px) // len(px) for i in range(3))
    except Exception:
        return "#444444"

tiles_doc = json.load(open(os.path.join(P, "tiles.json")))
tiles_doc["tiles"] = [t for t in tiles_doc["tiles"] if t.get("atlas") != "tiles-ripper"]
for i, t in enumerate(RT["tiles"]):
    d = {"code": RIPPER_CODES[i], "name": t["name"], "atlas": "tiles-ripper", "index": t["index"], "passable": t["passable"], "color": avg_color(t["index"])}
    if t.get("stepEffect"): d["stepEffect"] = t["stepEffect"]
    tiles_doc["tiles"].append(d)
write("tiles.json", tiles_doc)
PASS = {t["code"]: bool(t.get("passable")) for t in tiles_doc["tiles"]}

assets_doc = json.load(open(os.path.join(P, "assets.json")))
def own_asset(aid, rel, kind, tool, notes, **extra):
    path = os.path.join(P, rel)
    if not os.path.exists(path): raise SystemExit(f"{rel} がありません。先に {tool} を実行してください")
    mime = {"png": "image/png", "wav": "audio/wav"}[rel.rsplit(".", 1)[1]]
    entry = {"id": aid, "path": rel, "kind": kind, "mimeType": mime, "bytes": os.path.getsize(path), "source": "自作（このプロジェクトの道具で生成）",
             "license": "プロジェクト内素材（オリジナル生成）", "origin": "original", "creditRequired": False, "redistributable": True,
             "notes": notes, "generator": {"tool": tool}, **extra}
    assets_doc["assets"] = [a for a in assets_doc["assets"] if a["id"] != aid] + [entry]
own_asset("tiles-ripper", "assets/tilesets/tiles-ripper.png", "tileset", "tools/make-tiles.py", "線路・ホーム・濡れた石畳・ガス灯・客車・下水・電信機・辻馬車など、この作品専用のタイル",
          tileWidth=32, tileHeight=32, columns=RT["columns"], rows=RT["rows"])
own_asset("amb-rain", "assets/audio/ambient/amb-rain.wav", "bgm", "tools/make-sounds.py", "霧雨の夜の雨音（つなぎ目なしで繰り返す）", loop=True, initialVolume=0.55)
own_asset("amb-under", "assets/audio/ambient/amb-under.wav", "bgm", "tools/make-sounds.py", "地下の低いうなりと水滴（繰り返す）", loop=True, initialVolume=0.8)
own_asset("sfx-bell", "assets/audio/sfx/sfx-bell.wav", "sfx", "tools/make-sounds.py", "遠くの教会の鐘（1時間ごと）", loop=False)
own_asset("sfx-heart", "assets/audio/sfx/sfx-heart.wav", "sfx", "tools/make-sounds.py", "心臓の鼓動（ロックオンが上がったとき）", loop=False)
own_asset("sfx-thud", "assets/audio/sfx/sfx-thud.wav", "sfx", "tools/make-sounds.py", "背後からの鈍い一撃（霧の影）", loop=False)
write("assets.json", assets_doc)

# ------------------------------------------------------------------ clues (証拠手帳)
def ev_id(n): return f"ev{n:02d}"
CLUES = {}   # id -> (name, content, interpretation)
for e in S['evidence']:
    n = int(e['id'].split('-')[1])
    CLUES[ev_id(n)] = (e['name'], e['fields']['content'], e['fields']['interpretation'])
EXTRA = {
    "henry-estimate": ("ヘンリーの所見", "遺体の体温と血の乾き方は、時計が示す23時47分より前の死亡を示している。", "時計の時刻は、そのまま信じられない。"),
    "henry-confession": ("ヘンリーの告白", "1878年、上司の命令で死体検案記録の時刻を書き直した。死因を偽ったのではなく、記録の辻褄を合わせるためだった。", "過去の記録は、権力の都合で整えられていた。"),
    "silas-key": ("サイラスの見立て", "電信キーは故障ではない。後から誰かが力ずくで折った折れ方だ。", "送信を止め、時刻をごまかす細工。"),
    "eleanor-memo": ("古い編集メモ", "トーマスが見せた編集部のメモ。「リッパー事件は一人の犯人によるものではない」。", "新聞社の中にも、真相に気づいていた者がいた。"),
    "iris-letter-hint": ("姉の遺品の手紙", "アイリスの姉の手紙には、病院の会計帳簿と「別々の男たち」という言葉が記されていた。", "過去の事件は、一人の仕業ではないかもしれない。"),
}
CLUES.update(EXTRA)
def clue_name(c): return CLUES[c][0]

# ------------------------------------------------------------------ helpers for effects
def msg(text, speaker=None, face=None, who=None):
    m = {"type": "message", "text": text}
    if speaker: m["speaker"] = speaker
    if who: m["portrait"] = f"face-{who}"; m["face"] = face or 0
    return m
def me(text, face=0): return msg(text, "アーサー", face, "arthur")
def narr(text): return msg(text)
def add_clue(c): return {"type": "addToSet", "set": "clues", "value": c}
def has(c): return {"set": "clues", "has": c}
def flag(f, v=True): return {"type": "setFlag", "flag": f, "value": v}
def sfx(s): return {"type": "playSfx", "sound": s}
def fade_out(ms=600, color="#000000"): return {"type": "fadeScreen", "to": "color", "color": color, "ms": ms}
def fade_in(ms=900): return {"type": "fadeScreen", "to": "clear", "ms": ms}
def cam(x, y, zoom=1.5, ms=1200): return {"type": "camera", "focus": {"x": x, "y": y}, "zoom": zoom, "ms": ms}
def cam_back(ms=900): return {"type": "camera", "focus": "player", "zoom": 1, "ms": ms}
def shake(power=4, ms=450): return {"type": "camera", "shake": {"power": power, "ms": ms}}
def emote(target, icon): return {"type": "emote", "target": target, "icon": icon}
def spend(minutes): return [{"type": "setVar", "var": "remain", "value": minutes, "op": "sub"}, {"type": "event", "event": "check-dawn"}]
def lockon(n=1): return [{"type": "setVar", "var": "lockon", "value": n, "op": "add"}, {"type": "event", "event": "lockon-warn"}]
def found(c):
    name, content, interp = CLUES[c]
    return [add_clue(c), narr(f"【{name}】{content}"), me(f"……{interp}")]

NAMES = {"arthur": "アーサー", "eleanor": "エレノア", "henry": "ヘンリー", "victor": "ヴィクター", "silas": "サイラス", "iris": "アイリス", "thomas": "トーマス"}
FULL = {c['id'].replace('character-', '').split('-')[0]: c for c in S['characters']}

# ------------------------------------------------------------------ maps
def grid(w, h, fill): return [[fill] * w for _ in range(h)]
def rect(g, x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1): g[y][x] = c
def put(g, cells, c):
    for (x, y) in cells: g[y][x] = c
def rows(g): return ["".join(r) for r in g]

# tile codes used below (own tiles by name, library tiles by their code in tiles.json)
RAIL, GRAVEL, EDGE, WET, PUDDLE, LAMP = CODE["線路"], CODE["砂利"], CODE["ホームの縁"], CODE["濡れた石畳"], CODE["水たまり"], CODE["ガス灯"]
POSTER, TIMETABLE, PILLAR, CAR_ROOF, CAR_WIN = CODE["ポスターの壁"], CODE["時刻表の壁"], CODE["鉄の柱"], CODE["客車の屋根"], CODE["客車の窓"]
SEWER, GRATE, TELEGRAPH, PAPERS, BRICKROAD, BROKEN = CODE["下水の水路"], CODE["排水溝の格子"], CODE["電信機の机"], CODE["新聞の束"], CODE["濡れたレンガ道"], CODE["割れた窓"]
CAB, HORSE, CHECKER, SLABS, FIRE, TICKET = CODE["辻馬車"], CODE["馬"], CODE["タイルの床"], CODE["ホームの床"], CODE["暖炉"], CODE["切符売り場"]
PLANKS, WALLTOP = CODE["床板"], CODE["壁の上端"]
WALL, WIN_DARK, WIN_LIT, DOOR_OUT, DOOR_IN, FENCE = '4', '&', '%', '!', 'か', '-'
WOOD, DARKWOOD, STONEFLOOR, BENCH, CLOCK, DESK, SHELF = '}', 'α', 'て', '>', 'ぇ', 'え', 'ρ'
CRATE, BARREL, CUPBOARD, STAIRS_DOWN, POT = 'ぁ', 'ω', 'τ', 'お', 'ψ'
UG_WALL, UG_FLOOR, CAVE, TORCH, COLUMN, IRONBOX, STAIRS_UP, IRONDOOR, BARS, BARS_OPEN, LEVER = 'と', 'ち', 'つ', 'な', 'に', 'ぴ', 'ぶ', 'ぷ', 'へ', 'べ', 'ま'

# --- Station 38x22: forecourt (x0-7) | station building (x8-27) | platform (x28-31) | tracks (x32-37)
#   building: 正面入口ホール / 待合室 / 電信室 on top, a corridor, then 地下階段 / 物置 / 駅長室.
#   駅長室's back door opens onto the platform — the body lies between it and the rails (駅長室と線路脇の境界).
SW, SH = 38, 22
st = grid(SW, SH, WET)
rect(st, 0, 0, 7, 0, FENCE); rect(st, 0, SH - 1, 7, SH - 1, FENCE)
put(st, [(2, 4), (6, 2), (5, 14), (3, 17), (6, 19), (1, 7)], PUDDLE)
put(st, [(4, 2), (4, 19), (6, 8)], LAMP)
st[16][6] = BENCH
CAB_ST = (2, 11); st[11][1] = HORSE; st[11][2] = CAB
rect(st, 8, 1, 27, 20, WALL)
rect(st, 9, 2, 13, 8, CHECKER)            # 正面入口ホール
rect(st, 15, 2, 21, 8, PLANKS)            # 待合室
rect(st, 23, 2, 26, 8, PLANKS)            # 電信室
rect(st, 14, 2, 14, 8, WALLTOP); rect(st, 22, 2, 22, 8, WALLTOP); rect(st, 13, 13, 13, 19, WALLTOP); rect(st, 20, 13, 20, 19, WALLTOP)  # partitions seen from above
rect(st, 9, 10, 26, 11, CHECKER)          # 廊下
rect(st, 9, 13, 12, 19, STONEFLOOR)       # 地下階段
rect(st, 14, 13, 19, 19, DARKWOOD)        # 物置
rect(st, 21, 13, 26, 19, PLANKS)          # 駅長室
put(st, [(8, 5)], DOOR_OUT)                                   # front door
put(st, [(14, 5), (22, 5), (11, 9), (18, 9), (24, 9), (10, 12), (16, 12), (24, 12)], DOOR_IN)
put(st, [(27, 10), (27, 17)], DOOR_OUT)                       # corridor → platform, 駅長室 → platform
put(st, [(10, 1), (11, 1)], TICKET)                           # ticket windows in the hall's back wall
put(st, [(16, 1), (20, 1)], WIN_LIT); st[1][18] = FIRE        # waiting room: lit windows and the fire
put(st, [(24, 1), (25, 1)], WIN_DARK)
put(st, [(10, 20), (17, 20), (23, 20)], WIN_DARK)
put(st, [(27, 3), (27, 19)], TIMETABLE); put(st, [(27, 7), (27, 14)], POSTER)
# furniture
put(st, [(9, 2)], CLOCK); put(st, [(13, 8)], BENCH)
put(st, [(16, 4), (17, 4), (19, 4), (20, 4), (16, 6), (17, 6), (19, 6), (20, 6)], BENCH); st[2][21] = CLOCK
put(st, [(23, 2), (24, 2), (25, 2)], TELEGRAPH); put(st, [(26, 5), (26, 6), (26, 7)], SHELF); st[8][23] = PAPERS
put(st, [(15, 13)], CUPBOARD); put(st, [(18, 13), (19, 13), (14, 17)], CRATE); put(st, [(14, 19), (19, 19), (19, 18)], BARREL)
put(st, [(21, 13), (22, 13)], SHELF); put(st, [(23, 15), (24, 15)], DESK); st[13][26] = CLOCK; st[19][26] = IRONBOX
st[18][9] = STAIRS_DOWN; st[13][12] = POT
# platform and tracks
rect(st, 28, 0, 30, SH - 1, SLABS); rect(st, 31, 0, 31, SH - 1, EDGE)
rect(st, 28, 0, 31, 0, FENCE); rect(st, 28, SH - 1, 31, SH - 1, FENCE)
put(st, [(28, 3), (28, 13)], LAMP); put(st, [(30, 3), (30, 8), (30, 13)], PILLAR)
rect(st, 32, 0, 32, SH - 1, RAIL); rect(st, 33, 0, 33, SH - 1, GRAVEL); rect(st, 34, 0, 34, SH - 1, RAIL); rect(st, 35, 0, 36, SH - 1, GRAVEL)
rect(st, 37, 0, 37, SH - 1, FENCE)
rect(st, 34, 2, 35, 8, CAR_ROOF); rect(st, 34, 9, 35, 9, CAR_WIN)   # an abandoned carriage on the far track
put(st, [(36, 6), (33, 16)], PUDDLE)
STATION_STAIRS = (9, 18)
PLATFORM_HATCH = (29, 20)

# --- Underground 30x20: stairs landing → maintenance passage → machine room; drain → hidden vault → emergency exit
UW, UH = 30, 20
ug = grid(UW, UH, UG_WALL)
rect(ug, 1, 2, 5, 5, UG_FLOOR); ug[1][2] = STAIRS_UP                 # 地下階段
rect(ug, 6, 2, 17, 3, CAVE)                                           # 保守通路
rect(ug, 18, 2, 26, 7, STONEFLOOR)                                    # 機械室
put(ug, [(20, 3), (20, 6), (24, 3), (24, 6)], COLUMN); put(ug, [(27, 3), (27, 4)], LEVER); ug[1][22] = TORCH
rect(ug, 3, 6, 4, 9, CAVE)                                            # down to the drain
rect(ug, 1, 10, 10, 17, UG_FLOOR)                                     # 排水路
rect(ug, 1, 14, 10, 15, SEWER); put(ug, [(3, 14), (3, 15), (8, 14), (8, 15)], GRATE)
rect(ug, 11, 13, 11, 13, CAVE); ug[13][12] = BARS                     # passage to the vault, its bars
rect(ug, 13, 11, 17, 16, UG_FLOOR)                                    # 隠し保管庫
put(ug, [(13, 11), (17, 11)], IRONBOX); put(ug, [(13, 16), (17, 16)], POT)
rect(ug, 18, 13, 19, 13, CAVE)                                        # vault → exit
rect(ug, 20, 10, 27, 17, UG_FLOOR)                                    # 非常口の区画
rect(ug, 23, 8, 24, 9, CAVE)                                          # exit ↔ machine room
ug[13][28] = IRONDOOR
put(ug, [(4, 1), (9, 1), (14, 1), (1, 9), (6, 9), (11, 10), (15, 10), (21, 9), (26, 9), (0, 12), (22, 18), (14, 17)], TORCH)
UG_STAIRS = (2, 1)
UG_EXIT = (28, 13)
VAULT_BARS = (12, 13)
SHADOW_AT = (15, 3)

# --- Old town 32x20: a wet street between two rows of buildings, the cab at the west end
OW, OH = 32, 20
ot = grid(OW, OH, WET)
rect(ot, 0, 6, OW - 1, 6, SLABS); rect(ot, 0, 13, OW - 1, 13, SLABS)
for (x0, x1, door, lit) in [(1, 9, 5, True), (11, 20, 15, True), (22, 30, 26, False)]:
    rect(ot, x0, 0, x1, 5, WALL); ot[5][door] = DOOR_OUT
    for x in range(x0 + 1, x1, 2):
        if x != door: ot[3][x] = WIN_LIT if lit and (x // 2) % 2 == 0 else WIN_DARK
for (x0, x1, door, kind) in [(1, 9, 5, "lit"), (11, 20, 15, "lit"), (22, 30, 26, "broken")]:
    rect(ot, x0, 14, x1, 19, WALL); ot[14][door] = DOOR_OUT
    for x in range(x0 + 1, x1, 2):
        if x != door: ot[16][x] = BROKEN if kind == "broken" else (WIN_LIT if (x // 2) % 2 == 1 else WIN_DARK)
put(ot, [(0, y) for y in range(0, 20)], WALL); put(ot, [(OW - 1, y) for y in range(0, 20)], WALL)
put(ot, [(0, y) for y in range(7, 13)], FENCE); put(ot, [(OW - 1, y) for y in range(7, 13)], FENCE)
put(ot, [(10, 6), (21, 6), (10, 13), (21, 13)], LAMP)
put(ot, [(2, 6), (8, 6)], PAPERS)
put(ot, [(7, 9), (13, 11), (18, 8), (24, 10), (28, 8), (16, 12)], PUDDLE)
CAB_OT = (2, 9); ot[9][1] = HORSE; ot[9][2] = CAB

# ------------------------------------------------------------------ investigation spots
# id, map, x, y, label, clue ids, intro text, extra effects
SPOTS = [
    ("A01", "station", 9, 6, "入口の泥と赤い封筒", ["ev01", "ev26"], "正面入口。濡れた床に、いくつもの靴跡。招待状の赤い封筒も落ちている。", lockon(1)),
    ("A02", "station", 18, 7, "待合室の脅迫状", ["ev02"], "待合室のベンチの下に、署名のない紙。「原本を送れば、家族の名も消える」。", []),
    ("A03a", "station", 23, 2, "電信機", ["ev05", "ev06"], "電信室。折れた電信キーと、途中で途切れた送信記録。", []),
    ("A03b", "station", 26, 6, "記録棚", ["ev08", "ev27"], "記録棚には駅の運行記録簿と、予備電池の交換記録がある。", []),
    ("A04", "station", 23, 15, "駅長室の机と鍵", ["ev07"], "駅長室。鍵と運行記録の保管場所だ。鍵穴に新しい傷がある。", []),
    ("A05a", "station", 15, 13, "工具棚", ["ev12"], "物置の工具棚。黄銅製の整備工具が一本、棚から外れている。", []),
    ("A05b", "station", 18, 13, "古い鍵束の箱", ["ev11", "ev32"], "木箱の底に、古い鍵束。慈善病院と旧電信局の刻印がある。", [sfx("sfx-item"), {"type": "giveItem", "item": "old-keys"}, narr("古い鍵束を持っていくことにした。")]),
    ("A06a", "station", 30, 17, "トーマスの遺体", ["ev03", "ev33", "ev24", "ev34"], "駅長室の裏口と線路のあいだ。トーマス・グレイが横たわっている。懐中時計は23時47分で止まっていた。", lockon(1)),
    ("A06b", "station", 33, 19, "線路脇の茂み", ["ev04"], "線路脇の砂利の陰に、血のついた手袋が押し込まれていた。", lockon(1)),
    ("B01", "underground", 4, 3, "階段の泥", ["ev31"], "地下階段。灰白色の石粉と泥に、はっきりした靴底の模様。", []),
    ("B02", "underground", 11, 1, "通路の釘", ["ev25"], "保守通路。壁の釘に、黒い布の繊維が引っかかっている。", lockon(1)),
    ("B03", "underground", 27, 4, "電源切替レバー", ["ev13"], "機械室。電源切替レバーの位置が、記録と食い違っている。", []),
    ("B04", "underground", 6, 14, "排水路の紙片", ["ev14"], "排水路。流れの淀みに、濡れた紙片が引っかかっている。", []),
    ("B05", "underground", 15, 12, "鉄の保管箱", ["ev10", "ev23", "ev35"], "隠し保管庫。鉄の箱の二重底に、古い紙束が隠されていた。", [
        sfx("sfx-item"), {"type": "giveItem", "item": "edward-original"}, narr("——エドワード・ベルの原本告発状だ。"),
        narr("原本は資金流用を告発していた。記録の矛盾は、エドワードを犯人にするための後付けだった。"), *lockon(2)]),
    ("B06", "underground", 28, 12, "非常口の鍵", ["ev16"], "非常口の脇に、鍵が掛けてある。鍵の溝に新しい石粉。", []),
    ("C01", "oldtown", 5, 5, "新聞社資料庫", ["ev09", "ev17"], "新聞社の資料庫。焼け残った新聞と、未掲載記事の校正刷り。", []),
    ("C02", "oldtown", 15, 5, "慈善病院の会計室", ["ev18"], "慈善病院の会計室。寄付台帳の数字を追う。", []),
    ("C03", "oldtown", 26, 5, "警察記録庫", ["ev15"], "警察記録庫。当時の捜査に使われた黒革の手帳がある。", []),
    ("C04", "oldtown", 5, 14, "医療記録室", ["ev20"], "医療記録室。1878年の検案書の束。", []),
    ("C05", "oldtown", 15, 14, "旧電信局", ["ev21", "ev28"], "旧電信局。古い暗号表と、未送信の送信票が残っていた。", []),
    ("C06", "oldtown", 26, 14, "モーガン家の旧宅", ["ev22"], "モーガン家の旧宅。アイリスの姉が残した手紙が、引き出しにしまわれていた。", []),
]
SPOT_COST = 15

def spot_entity(sid, x, y, label, event):
    """Sparkles until examined; then an evidence placard (the body stays visible under its sheet)."""
    body = sid == "A06a"
    first = {"when": {"not": {"done": event}}, "marker": "sparkle", "solid": True, "trigger": "action", "event": event, "effects": [], "behavior": {"type": "still"}}
    if body: first["sprite"] = "chr-body"
    return {"id": f"spot-{sid.lower()}", "name": label, "x": x, "y": y, "states": [
        first, {"sprite": "chr-body" if body else "chr-tag", "marker": "none", "solid": True, "trigger": "action", "event": event, "effects": [], "behavior": {"type": "still"}},
    ]}

events = []
def event(eid, label, effects, **kw):
    e = {"id": eid, "label": label, "effects": effects, "otherwise": [], "once": False, "afterDone": []}
    e.update(kw); events.append(e); return eid

maps = {"station": {"title": "ブラックベル廃駅", "grid": st, "bgm": "song-station", "ambient": "amb-rain"},
        "underground": {"title": "地下通路と機械区画", "grid": ug, "bgm": "song-underground", "ambient": "amb-under"},
        "oldtown": {"title": "旧市街の記録", "grid": ot, "bgm": "song-oldtown", "ambient": "amb-rain"}}
for m in maps.values(): m.update(npcs=[], portals=[], interactables=[], entities=[], regions=[])

for (sid, mid, x, y, label, clues, intro, extra) in SPOTS:
    eid = f"spot-{sid.lower()}"
    eff = [narr(intro)]
    for c in clues: eff += found(c)
    eff += extra + spend(SPOT_COST)
    event(eid, label, eff, once=True, afterDone=[narr(f"{label}は、もう調べた。（見つけた証拠はメニューの「証拠手帳」で見返せる）")])
    maps[mid]["entities"].append(spot_entity(sid, x, y, label, eid))

# The vault bars (B05) open with the old key ring
event("vault-bars", "隠し保管庫の鉄格子", [narr("古い鍵束の一本が、錆びた錠前にはまった。"), sfx("sfx-door"), shake(2, 300), narr("鉄格子が軋みながら開いた。"), flag("vault-open")],
      when={"item": "old-keys"},
      otherwise=[narr("鉄格子に錠がかかっている。古い鍵が要りそうだ。")])
bx, by = VAULT_BARS
maps["underground"]["interactables"].append({"id": "bars", "x": bx, "y": by, "label": "鉄格子", "event": "vault-bars", "trigger": "action", "solid": False, "marker": "none", "visibleWhen": {"not": {"flag": "vault-open"}}})
maps["underground"].setdefault("overlays", []).append({"when": {"flag": "vault-open"}, "cells": [{"x": bx, "y": by, "w": 1, "h": 1, "code": BARS_OPEN}]})

# Arthur's own bag: the unregistered police record (his secret → END07)
event("own-bag", "自分の鞄", [
    narr("自分の鞄。底に、トーマスから預かった現場メモが入っている。"),
    me("……上層部の圧力を恐れて、私はこれを正式な記録に登録しなかった。", 3),
    *found("ev19"), flag("arthur-record"),
], once=True, afterDone=[me("トーマスの現場メモ。……私が登録しなかった記録だ。", 3)])
maps["station"]["entities"].append(spot_entity("bag", 12, 3, "自分の鞄", "own-bag"))

# Stairs and the emergency exit
sx, sy = STATION_STAIRS; ux, uy = UG_STAIRS; ex, ey = UG_EXIT; hx, hy = PLATFORM_HATCH
maps["station"]["portals"].append({"id": "to-underground", "x": sx, "y": sy, "targetMapId": "underground", "targetX": ux, "targetY": uy + 1, "facing": "down"})
maps["underground"]["portals"].append({"id": "to-station", "x": ux, "y": uy, "targetMapId": "station", "targetX": sx + 1, "targetY": sy, "facing": "right"})
maps["underground"]["portals"].append({"id": "emergency-exit", "x": ex, "y": ey, "targetMapId": "station", "targetX": hx, "targetY": hy, "facing": "up"})

# Carriage between the station and the old town (20 minutes each way). You get off right beside the cab.
cx, cy = CAB_ST; tx, ty = CAB_OT
def ride(text, mapId, x, y):
    return [narr(text), fade_out(500), {"type": "setVar", "var": "remain", "value": 20, "op": "sub"}, {"type": "teleport", "mapId": mapId, "x": x, "y": y, "facing": "right"},
            fade_in(700), {"type": "event", "event": "check-dawn"}]
event("carriage-to-town", "辻馬車（旧市街へ）", ride("辻馬車で、霧の旧市街へ向かう。（20分）", "oldtown", tx + 1, ty))
event("carriage-to-station", "辻馬車（廃駅へ）", ride("辻馬車で、ブラックベル廃駅へ戻る。（20分）", "station", cx + 1, cy))
maps["station"]["interactables"].append({"id": "carriage", "x": cx, "y": cy, "label": "辻馬車", "event": "carriage-to-town", "trigger": "action", "solid": True, "marker": "sign"})
maps["oldtown"]["interactables"].append({"id": "carriage", "x": tx, "y": ty, "label": "辻馬車", "event": "carriage-to-station", "trigger": "action", "solid": True, "marker": "sign"})

# ------------------------------------------------------------------ time, bells, dawn, lock-on
# remain 300 = 23:52 → 0 = 4:52 (dawn). The church bell rings on the hour.
BELLS = [(292, "……遠くで、教会の鐘が鳴りはじめた。午前0時。日付が変わった。"),
         (232, "……鐘がひとつ。午前1時。霧が、また濃くなった。"),
         (172, "……鐘がふたつ。午前2時。夜は、まだ深い。"),
         (112, "……鐘がみっつ。午前3時。夜明けまで、あと2時間ほど。"),
         (52, "……鐘がよっつ。午前4時。雨が弱まってきた。東の空が、わずかに白い。")]
FLAG_BELLS = [f"bell-{i}" for i in range(len(BELLS))]
event("check-dawn", "時の鐘と夜明けの確認", [
    *[{"type": "if", "when": {"all": [{"var": "remain", "op": "<=", "value": at}, {"var": "remain", "op": ">", "value": 0}, {"not": {"flag": f"bell-{i}"}}]},
       "then": [flag(f"bell-{i}"), sfx("sfx-bell"), narr(text)]} for i, (at, text) in enumerate(BELLS)],
    {"type": "if", "when": {"var": "remain", "op": "<=", "value": 0}, "then": [{"type": "event", "event": "dawn"}]},
])
event("dawn", "夜明け", [
    {"type": "playAmbient", "sound": None},
    narr("東の空が白みはじめた。ヤードの馬車の音が、霧の向こうから近づいてくる。"),
    narr("サイラスが皆を待合室に集めた。——時間切れだ。今ある証拠で、推理するしかない。"),
    {"type": "event", "event": "gathering"},
], once=True)
event("lockon-warn", "ロックオン", [
    sfx("sfx-heart"), shake(3, 500), emote("player", "！"),
    narr("……背中に、誰かの視線が突き刺さった気がした。（ロックオン +）"),
    {"type": "if", "when": {"all": [{"var": "lockon", "op": ">=", "value": 3}, {"not": {"flag": "shadow-warned"}}]}, "then": [
        flag("shadow-warned"), me("見られている。……地下では、背後に気をつけた方がいい。", 4)]},
    {"type": "if", "when": {"all": [{"var": "lockon", "op": ">=", "value": 5}, {"not": {"flag": "lockon-max"}}]}, "then": [
        flag("lockon-max"), sfx("sfx-heart"), me("……完全に目をつけられた。原本を持ったまま人の集まる場へ出るのは危ない。信頼できる誰かに預けよう。", 3)]},
])

# The shadow in the underground (lock-on ≥ 3): steals the original if it was not entrusted
SHADOW_HIT = [
    sfx("sfx-thud"), shake(10, 600), fade_out(250),
    narr("背後から、何かで殴りつけられた——！"),
    {"type": "if", "when": {"all": [{"item": "edward-original"}, {"not": {"flag": "original-safe"}}]}, "then": [
        {"type": "takeItem", "item": "edward-original"}, flag("original-stolen"), narr("……気がつくと、原本が消えていた。"), me("やられた……！ 誰かに預けておくべきだった……", 3)],
     "else": [narr("……気がつくと、影は消えていた。"), me("大事な物は手元にない。……預けておいて正解だった。", 4)]},
    {"type": "setVar", "var": "remain", "value": 30, "op": "sub"}, {"type": "markDone", "id": "shadow-hit"},
    {"type": "teleport", "mapId": "underground", "x": ux, "y": uy + 1, "facing": "down"}, fade_in(1200), {"type": "event", "event": "check-dawn"},
]
shx, shy = SHADOW_AT
maps["underground"]["entities"].append({"id": "shadow", "name": "霧の影", "x": shx, "y": shy, "states": [
    {"when": {"all": [{"var": "lockon", "op": ">=", "value": 3}, {"not": {"done": "shadow-hit"}}]}, "sprite": "chr-shadow", "marker": "none", "solid": True, "trigger": "touch",
     "effects": SHADOW_HIT, "behavior": {"type": "chase", "range": 5, "every": 1}},
]})

# ------------------------------------------------------------------ people
dialogues = []
def dlg(did, who, lines, **kw):
    d = {"id": did, "speaker": FULL[who]['name'] if who in FULL else who, "portrait": f"face-{who}", "lines": lines, "effects": [], "choices": []}
    d.update(kw); dialogues.append(d); return did
def say(who, text, face=0): return msg(text, FULL[who]['name'], face, who)
def choice(cid, label, effects, when=None):
    c = {"id": cid, "label": label, "effects": effects, "once": False}
    if when: c["when"] = when
    return c
BYE = choice("bye", "（話を終える）", [])
ENTRUST = lambda who: choice("entrust", "原本を預ける", [flag("original-safe"), flag(f"entrusted-{who}"), say(who, "……預かる。命に代えても守る。", 0), me("頼む。", 1)],
                              when={"all": [{"item": "edward-original"}, {"not": {"flag": "original-safe"}}]})

TESTIMONY = {}
NPC_AT = {}
# where everyone stands once they are gathered in the waiting room (for the gathering scene)
GATHERED_AT = {"silas": (18, 3, "down"), "victor": (21, 3, "left"), "eleanor": (15, 3, "right"), "henry": (21, 7, "left"), "iris": (15, 7, "right")}
def person(who, mid, x, y, facing, first_lines, first_clue, testimony_text, topics, menu_line):
    TESTIMONY[who] = f"{FULL[who]['name']}：{testimony_text}"
    first = dlg(f"{who}-first", who, first_lines, effects=[
        {"type": "addToSet", "set": "testimony", "value": who}, flag(f"talked-{who}"), *([*found(first_clue)] if first_clue else []), *spend(10)])
    menu = dlg(f"{who}-menu", who, [menu_line], choices=[*topics, BYE])
    NPC_AT[who] = (mid, x, y)
    maps[mid]["npcs"].append({"id": who, "name": FULL[who]['name'], "x": x, "y": y, "facing": facing, "sprite": f"chr-{who}",
                              "dialogues": [{"when": {"flag": f"talked-{who}"}, "dialogue": menu}, {"dialogue": first}], "visibleWhen": {"not": {"flag": "gathered"}}})
    gx, gy, gf = GATHERED_AT[who]
    maps[mid]["npcs"].append({"id": f"{who}-gathered", "name": FULL[who]['name'], "x": gx, "y": gy, "facing": gf, "sprite": f"chr-{who}",
                              "dialogues": [{"dialogue": menu}], "visibleWhen": {"flag": "gathered"}})

person("victor", "station", 10, 3, "down",
       [{"text": "警部。……ひどい夜だ。", "face": 0}, {"text": "私は23時20分から40分まで、正面入口で馬車を待っていた。駅舎の奥には入っていないよ。", "face": 0}, {"text": "地下？ さあ、そんなものがあったかね。", "face": 1}],
       None, "23時20分〜40分、正面入口で馬車を待っていた（と主張）。地下の話になると話題を変える。",
       [choice("card", "トーマスとの約束について", [me("トーマスの名刺に「23:28、駅長室。ヴィクターに原本を見せる」とある。"), say("victor", "彼が勝手に書いたのだろう。私は知らないね。", 1), *lockon(1), flag("asked-victor-card")], when={"all": [has("ev24"), {"not": {"flag": "asked-victor-card"}}]}),
        choice("dust", "靴の石粉について", [me("あなたの靴底に、地下にしかない石粉がついている。"), say("victor", "雨の夜だ。どこでも粉くらいつくさ。", 2), *lockon(1), flag("asked-victor-dust")], when={"all": [has("ev26"), {"not": {"flag": "asked-victor-dust"}}]}),
        choice("tunnel", "地下通路について", [say("victor", "……警部。夜道には、気をつけたまえ。", 1), *lockon(1), flag("asked-victor-tunnel")], when={"all": [{"any": [has("ev25"), has("ev31")]}, {"not": {"flag": "asked-victor-tunnel"}}]})],
       "まだ何か、警部？")
person("eleanor", "station", 16, 3, "down",
       [{"text": "アーサー警部。23時15分ごろ、ここでメモを整理して、それから電信室へ行ったわ。", "face": 0}, {"text": "トーマスさんに、古い編集メモを見せられたの。", "face": 3}],
       "eleanor-memo", "23時15分ごろ待合室でメモを整理し、その後電信室へ向かった。",
       [choice("source", "差し止めの記録について聞く", [say("eleanor", "……新聞社は1878年、エドワード・ベルの告発記事を載せなかった。広告主と有力者の圧力でね。", 3),
             say("eleanor", "写しはあるわ。でも、情報をくれた人を危険にさらすわけにはいかない。", 0),
             {"type": "choice", "prompt": "エレノアは情報源を気にしている。", "options": [
                 {"id": "promise", "label": "情報源は必ず守る、と約束する", "effects": [flag("eleanor-trust"), say("eleanor", "……信じるわ。これが、差し止めの記録の写し。", 1), *found("ev17")]},
                 {"id": "later", "label": "今はやめておく", "effects": [say("eleanor", "そう。気が変わったら言って。", 0)]}]},
             flag("asked-eleanor-source")], when={"not": {"flag": "asked-eleanor-source"}}),
        choice("funding", "ヴィクターと新聞社の関係", [say("eleanor", "アシュフォード家は、うちの新聞社の最大の出資者よ。……記事を止められる側の人間。", 2), flag("asked-eleanor-funding")], when={"not": {"flag": "asked-eleanor-funding"}}),
        ENTRUST("eleanor")],
       "何か分かった？")
person("henry", "station", 21, 5, "left",
       [{"text": "……23時10分から30分まで、ここでトーマスと口論していた。それきりで、遺体は見ていない。", "face": 3}, {"text": "だが医者として言わせてくれ。体温と血の乾き方からして、時計の時刻より前に亡くなっている。", "face": 0}],
       "henry-estimate", "23時10分〜30分、待合室でトーマスと口論。その後は遺体を見ていない。",
       [choice("record", "1878年の検案記録の訂正について", [me("医療記録室で見た。1878年の検案書の時刻が、後から訂正されている。"),
             say("henry", "……私だ。上司の命令で、時刻を書き直した。死因を偽ったのではない。記録の辻褄を合わせるためだった。", 3),
             say("henry", "それが、誰かを犯人に仕立てるのに使われたのなら……私も同罪だ。", 3), *found("henry-confession"), flag("henry-confessed")],
             when={"all": [has("ev20"), {"not": {"flag": "henry-confessed"}}]})],
       "ほかに聞きたいことは？")
person("silas", "station", 25, 3, "up",
       [{"text": "23時18分から36分まで、ここで送信装置を直していた。トーマスさんの原本を、今夜のうちに送るはずだったんです。", "face": 3}, {"text": "警部、あの電信キーの折れ方……あれは故障じゃない。", "face": 2}],
       "silas-key", "23時18分〜36分、電信室で送信装置を修理していた。会合の企画者。",
       [choice("father", "父エドワードのことを聞く", [say("silas", "父は慈善病院の金の流れを告発した。なのに『リッパー』にされて、拘束されたまま死んだ。", 3),
             say("silas", "……今夜、父の原本を世に出すつもりだった。トーマスさんを殺したのは、僕じゃない。", 2), flag("asked-silas-father")], when={"not": {"flag": "asked-silas-father"}}),
        ENTRUST("silas"),
        choice("gather", "皆を集めて、推理を始める", [{"type": "choice", "prompt": "まだ調べ残しがあっても、ここで推理を始めますか？（夜明けを待たずに）", "options": [
            {"id": "start", "label": "始める", "effects": [{"type": "event", "event": "gathering"}]},
            {"id": "wait", "label": "まだ調べる", "effects": []}]}])],
       "警部、何か分かりましたか。")
person("iris", "station", 11, 16, "left",
       [{"text": "23時25分から38分まで、地下階段のあたりにいたわ。……銃声みたいな音を聞いた。", "face": 0}, {"text": "姉の手紙のこと、話しておくわ。", "face": 3}],
       "iris-letter-hint", "23時25分〜38分、地下階段の付近。銃声のような音を聞いた。",
       [choice("pistol", "銃声について", [say("iris", "……これのこと？ 身を守るために持っているだけ。撃ってはいないわ。", 2), *found("ev29"),
             narr("銃声に聞こえたのは、駅の蒸気弁の破裂音だったらしい。"), flag("asked-iris-pistol")], when={"not": {"flag": "asked-iris-pistol"}}),
        choice("sister", "姉さんのことを聞く", [say("iris", "姉は慈善病院で死んだ。記録では『リッパーの犠牲者』。……でも姉は、別々の男たちのことを書いていた。", 3),
             say("iris", "法廷で裁かれるのを待つか、この手で終わらせるか……まだ決めていないの。", 2), flag("iris-trust")], when={"not": {"flag": "iris-trust"}})],
       "……何？")

# ------------------------------------------------------------------ gathering, deductions, final choice
def ev_list(ids): return [{"id": c, "label": clue_name(c), "text": CLUES[c][1], "when": has(c)} for c in ids]
CASE1_EVIDENCE = ["ev26", "ev25", "ev31", "ev24", "ev03", "ev33", "henry-estimate", "ev12", "ev04", "ev27", "ev05", "ev06", "silas-key", "ev29", "ev01", "ev02", "ev07", "ev08"]
VIC = {"speaker": "ヴィクター", "portrait": "face-victor"}
CASE1 = {
    "title": "第二討論：トーマス・グレイ殺害", "intro": "ヴィクターの証言に、矛盾する証拠を突きつけよう。証拠が足りなければ、崩せない証言もある。（やめると推理は失敗になる）",
    "evidence": ev_list(CASE1_EVIDENCE),
    "statements": [
        {**VIC, "face": 0, "brokenFace": 4, "text": "23時20分から40分まで、私は正面入口で馬車を待っていた。駅舎の奥にも、地下にも入っていない。", "contradiction": "ev26", "press": "雨の夜に馬車を待つのは、紳士のたしなみだよ。", "broken": "……靴の粉、だと？ 雨の日には、どこでも粉くらい……"},
        {**VIC, "face": 1, "brokenFace": 2, "text": "トーマス君とは今夜、言葉も交わしていない。会う約束など、あるはずがない。", "contradiction": "ev24", "press": "彼とは古い知り合いだが、それだけだ。", "broken": "……走り書き一枚で、私を疑うのかね。"},
        {**VIC, "face": 1, "brokenFace": 4, "text": "彼の時計は23時47分で止まっていた。その時刻、私は皆と入口にいた。私には無理だよ。", "contradiction": "ev03", "press": "時計は嘘をつかない。そうだろう？", "broken": "……針が、後から合わせられていた……？"},
        {**VIC, "face": 0, "brokenFace": 2, "text": "凶器など見つかっていない。銃声を聞いた者もいる。アイリス嬢は拳銃を持っているそうじゃないか。", "contradiction": "ev12", "press": "銃声の話は、私が言い出したわけではないがね。", "broken": "……黄銅の工具、か。"},
        {**VIC, "face": 2, "brokenFace": 3, "text": "電信室？ 私は一度も入っていない。機械が壊れたのは、サイラス君の手入れが悪いせいだろう。", "contradiction": "ev27", "press": "機械のことは、技師に聞きたまえ。", "broken": "…………。"},
    ],
    "question": {"prompt": "トーマス・グレイを殺したのは、誰か。", "options": [
        {"id": "victor", "label": "ヴィクター・アシュフォード"}, {"id": "silas", "label": "サイラス・ベル"}, {"id": "henry", "label": "ヘンリー・ブラックウッド"},
        {"id": "iris", "label": "アイリス・モーガン"}, {"id": "eleanor", "label": "エレノア・リード"}], "answer": "victor"},
    "lives": 3,
    "onWin": [flag("culprit-proven"), shake(5, 500), me("……ヴィクター・アシュフォード。トーマスを殺したのは、あなたですね。", 2),
              say("victor", "……ずいぶん集めたものだね、警部。", 2), narr("23時28分、駅長室。原本を見せに来たトーマスを、ヴィクターは黄銅の工具で殴った。時計の針を進め、電信キーを折り、記録を抜いて——『リッパー』の霧に紛れようとした。"),
              {"type": "event", "event": "past-offer"}],
    "onLose": [flag("debate1-failed"), narr("推理は行き詰まった。疑いの目は、会合を企画したサイラスへと向かっていく……"), say("silas", "……待ってください。僕は……！", 4), {"type": "event", "event": "past-offer"}],
}
CASE2_EVIDENCE = ["ev22", "ev15", "ev18", "ev17", "ev09", "ev23", "ev35", "ev20", "henry-confession", "ev21", "ev28", "ev10", "eleanor-memo", "iris-letter-hint", "ev34"]
CASE2 = {
    "title": "1878年の記録：リッパーは一人か", "intro": "公式記録の一文ずつに、それを崩す証拠を突きつけよう。",
    "evidence": ev_list(CASE2_EVIDENCE),
    "statements": [
        {"speaker": "1878年の公式記録", "text": "ブラックベルの連続殺人は、すべて同じ手口による一人の犯行である。", "contradiction": "ev22", "press": "（記録には、犯行の手口がひとまとめに書かれている）", "broken": "（犠牲者自身が、別々の手口を書き残していた）"},
        {"speaker": "1878年の公式記録", "text": "慈善病院の会計に、不正はなかった。", "contradiction": "ev18", "press": "（監査の署名は、アシュフォード家の顧問のものだ）", "broken": "（寄付金は、アシュフォード家の関連口座へ流れていた）"},
        {"speaker": "1878年の公式記録", "text": "新聞は、事件を公正に報じた。", "contradiction": "ev17", "press": "（当時の記事は、どれも同じ言い回しだ）", "broken": "（告発記事は、圧力で差し止められていた）"},
        {"speaker": "1878年の公式記録", "text": "エドワード・ベルの告発状なるものは存在しない。息子の作り話である。", "contradiction": "ev23", "press": "（記録は、告発状に一言も触れていない）", "broken": "（原本の署名は、当時の勤務簿と一致した）"},
        {"speaker": "1878年の公式記録", "text": "検案記録の死亡時刻に、誤りはない。", "contradiction": "ev20", "press": "（訂正の理由欄は、空白のままだ）", "broken": "（時刻は後から書き直されていた）"},
    ],
    "question": {"prompt": "エドワード・ベルとは、何者だったのか。", "options": [
        {"id": "ripper", "label": "連続殺人犯「リッパー」本人"}, {"id": "accomplice", "label": "犯人の共犯者"}, {"id": "accuser", "label": "病院の不正を告発した人"}, {"id": "bystander", "label": "事件と無関係の人"}], "answer": "accuser"},
    "lives": 3,
    "onWin": [flag("past-proven"), add_clue("ev36"), narr("記録は嘘をついていた。「リッパー」は、いくつもの事件と誤認を束ねた呼び名だった。"),
              say("silas", "父さんは……犯人じゃなかった。", 3), {"type": "event", "event": "final"}],
    "onLose": [flag("past-failed"), narr("1878年の記録は、まだ崩せない。……証拠が足りなかった。"), {"type": "event", "event": "final"}],
}

event("gathering", "皆を集める", [
    fade_out(700),
    flag("gathered"),
    narr("待合室に、六人がそろった。霧雨が窓を叩いている。"),
    {"type": "teleport", "mapId": "station", "x": 18, "y": 8, "facing": "up"},
    {"type": "playBgm", "music": "song-debate"},
    fade_in(1200),
    cam(18, 5, 1.6, 1400),
    {"type": "if", "when": {"all": [{"var": "lockon", "op": ">=", "value": 5}, {"item": "edward-original"}, {"not": {"flag": "original-safe"}}]}, "then": [
        sfx("sfx-heart"), {"type": "takeItem", "item": "edward-original"}, flag("original-stolen"), narr("……人が集まる混乱の隙に、鞄の中の原本が消えていた。"), emote("player", "！"), me("しまった……！ 狙われていたのか。", 4)]},
    emote("victor-gathered", "…"),
    say("victor", "こんな夜更けに、まだ続けるのかね、警部。", 1),
    emote("silas-gathered", "！"),
    say("silas", "警部。……始めてください。", 0),
    cam_back(600),
    {"type": "startScene", "system": "deduce", "scene": "case", "args": CASE1},
], once=True)
event("past-offer", "1878年の記録へ", [
    {"type": "choice", "prompt": "トーマスの事件だけでなく、1878年の「リッパー」の記録にも踏み込むか？", "options": [
        {"id": "past", "label": "1878年の記録を問い直す", "effects": [{"type": "startScene", "system": "deduce", "scene": "case", "args": CASE2}]},
        {"id": "stop", "label": "今夜はここまでにする", "effects": [{"type": "event", "event": "final"}]}]}])

def ending_option(oid, eid, label, when, epilogue, bgm="song-ending"):
    o = {"id": oid, "label": label, "effects": [{"type": "playBgm", "music": bgm}, {"type": "playAmbient", "sound": None}, *epilogue, {"type": "ending", "ending": eid}]}
    if when: o["when"] = when
    return o
E = lambda n: f"ending-{n:02d}"
DAYBREAK = narr("霧の向こうで、夜が明けていく。")
FINAL_OPTIONS = [
    ending_option("end01", E(1), "二つの事件を明らかにし、すべてを公表する", {"all": [{"flag": "culprit-proven"}, {"flag": "past-proven"}, {"item": "edward-original"}]},
                  [narr("原本は電信で、新聞社と裁判所と警察監察部へ送られた。"), say("silas", "……送信、完了しました。", 1), say("eleanor", "書くわ。トーマスさんの名前も、エドワードさんの名前も。", 1), DAYBREAK]),
    ending_option("end02", E(2), "ヴィクターを警察に引き渡す", {"flag": "culprit-proven"}, [narr("夜明けとともに、ヴィクターはヤードの馬車に乗せられた。"), say("victor", "……霧は、また立ちこめるさ。", 0), DAYBREAK]),
    ending_option("end03", E(3), "犯人は告発するが、原本の公開は保留する", {"all": [{"flag": "culprit-proven"}, {"item": "edward-original"}]}, [me("原本は、時が来るまで安全な場所に。", 3), DAYBREAK]),
    ending_option("end04", E(4), "エドワードの名誉回復を優先する", {"all": [{"flag": "past-proven"}, {"item": "edward-original"}]}, [say("silas", "……父さん。やっと、名前が戻ったよ。", 3), DAYBREAK]),
    ending_option("end05", E(5), "情報源を守り、確かめた事実だけを公表する", {"all": [{"flag": "eleanor-trust"}, {"any": [{"flag": "past-proven"}, has("ev17")]}]}, [say("eleanor", "全部は書けない。でも、書ける事実は全部書く。", 0), DAYBREAK]),
    ending_option("end06", E(6), "アイリスの復讐を止めない", {"all": [{"flag": "iris-trust"}, {"flag": "culprit-proven"}]}, [say("iris", "……姉さんの名前を、あいつに聞かせてやる。", 2), shake(6, 500)], "song-sorrow"),
    ending_option("end07", E(7), "自分が記録を隠していたことを告白する", {"flag": "arthur-record"}, [me("トーマスから預かった記録を、私は登録しなかった。……その責任を取る。", 3), DAYBREAK]),
    ending_option("end08", E(8), "サイラスを犯人と断定する", None, [narr("会合を企画した男が、すべての黒幕に仕立てられていく。"), say("silas", "……僕じゃない。僕じゃないんだ……！", 2)], "song-sorrow"),
    ending_option("end09s", E(9), "（原本は奪われた。霧の中へ——）", {"flag": "original-stolen"}, [sfx("sfx-heart"), narr("原本も、鍵も、霧の中へ消えた。")], "song-sorrow"),
    ending_option("end09", E(9), "原本を破棄して、逃げ道を作る", {"all": [{"item": "edward-original"}, {"not": {"flag": "original-stolen"}}]}, [narr("原本は暖炉の火にくべられた。")], "song-sorrow"),
    ending_option("end10", E(10), "全員で沈黙を選ぶ", None, [narr("誰も、何も言わなかった。")], "song-sorrow"),
]
event("final", "最終選択：真実を誰に渡すか", [
    cam(18, 4, 1.3, 1200),
    narr("証拠は出そろった。……真実を知ることと、公表することは同じではない。"),
    me("誰の名を、歴史に残す？", 0),
    narr("（集めた証拠と推理の結果で、選べる結末が変わる）"),
    cam_back(400),
    {"type": "choice", "prompt": "最終選択：真実を誰に渡すか", "options": FINAL_OPTIONS},
], once=True)

# ------------------------------------------------------------------ light, weather, dawn sky
NIGHT = {"var": "remain", "op": ">", "value": 40}
DAWN_SKY = [
    {"color": "#0a1230", "opacity": 0.32, "when": {"var": "remain", "op": ">", "value": 120}},
    {"color": "#1e2444", "opacity": 0.26, "when": {"all": [{"var": "remain", "op": "<=", "value": 120}, {"var": "remain", "op": ">", "value": 40}]}},
    {"color": "#6a5878", "opacity": 0.22, "when": {"var": "remain", "op": "<=", "value": 40}},
]
LOCKED_ON = {"color": "#5a0808", "opacity": 0.14, "when": {"var": "lockon", "op": ">=", "value": 4}}
GAS = {"radius": 3.6, "color": "#ffc46a", "flicker": True}
LIGHTS = {
    "station": {"darkness": 0.62, "player": {"radius": 3.4, "color": "#ffcf8a", "flicker": True},
                "tiles": {LAMP: GAS, FIRE: {"radius": 4.5, "color": "#ff8a3a", "flicker": True}, WIN_LIT: {"radius": 1.6, "color": "#ffd27a", "flicker": False},
                          TICKET: {"radius": 1.2, "color": "#ffdf9a", "flicker": False}, CAR_WIN: {"radius": 1.3, "color": "#ffd27a", "flicker": True}},
                "markers": True, "when": NIGHT},
    "underground": {"darkness": 0.92, "color": "#020305", "player": {"radius": 3.0, "color": "#ffbf7a", "flicker": True},
                    "tiles": {TORCH: {"radius": 2.7, "color": "#ff8a3a", "flicker": True}, LEVER: {"radius": 1.0, "color": "#7ad0ff", "flicker": True}}, "markers": True},
    "oldtown": {"darkness": 0.58, "player": {"radius": 3.2, "color": "#ffcf8a", "flicker": True},
                "tiles": {LAMP: GAS, WIN_LIT: {"radius": 1.8, "color": "#ffd27a", "flicker": False}}, "markers": True, "when": NIGHT},
}
REGIONS = {
    "station": [{"id": "forecourt", "label": "駅前（屋外）", "x": 0, "y": 0, "w": 8, "h": SH}, {"id": "tracks", "label": "線路（屋外）", "x": 31, "y": 0, "w": SW - 31, "h": SH},
                {"id": "platform", "label": "ホーム（屋根の下）", "x": 28, "y": 0, "w": 3, "h": SH}],
    "underground": [],
    "oldtown": [{"id": "street", "label": "通り（屋外）", "x": 0, "y": 6, "w": OW, "h": 8}],
}
WEATHER = {
    "station": [{"kind": "rain", "intensity": 0.55, "wind": 0.2, "region": "forecourt", "when": NIGHT}, {"kind": "rain", "intensity": 0.6, "wind": 0.2, "region": "tracks", "when": NIGHT},
                {"kind": "fog", "intensity": 0.55, "wind": 0.1, "region": "tracks"}, {"kind": "fog", "intensity": 0.5, "wind": 0.1, "region": "forecourt", "when": {"not": NIGHT}}],
    "underground": [],
    "oldtown": [{"kind": "rain", "intensity": 0.6, "wind": 0.25, "region": "street", "when": NIGHT}, {"kind": "fog", "intensity": 0.45, "wind": 0.1, "region": "street"}],
}

# ------------------------------------------------------------------ write maps
def map_json(mid):
    m = maps[mid]; g = m["grid"]
    out = {"formatVersion": 2, "id": mid, "title": m["title"], "width": len(g[0]), "height": len(g), "rows": rows(g),
           "npcs": m["npcs"], "portals": m["portals"], "interactables": m["interactables"], "entities": m["entities"], "regions": REGIONS[mid],
           "bgm": m["bgm"], "ambient": m["ambient"]}
    if m.get("overlays"): out["overlays"] = m["overlays"]
    out["tints"] = ([*DAWN_SKY, LOCKED_ON] if mid != "underground" else [{"color": "#04060c", "opacity": 0.2}, LOCKED_ON])
    out["light"] = LIGHTS[mid]
    if WEATHER[mid]: out["weather"] = WEATHER[mid]
    return out
for mid in maps: write(f"maps/{mid}.json", map_json(mid))
if os.path.exists(os.path.join(P, "maps/start.json")): os.remove(os.path.join(P, "maps/start.json"))
if os.path.exists(os.path.join(P, "tests/start.scenario.json")): os.remove(os.path.join(P, "tests/start.scenario.json"))

write("dialogues/dialogues.json", {"formatVersion": 2, "dialogues": dialogues})
write("events/events.json", {"formatVersion": 2, "events": events})
db = json.load(open(os.path.join(P, "database.json")))
db["items"] = [
    {"id": "old-keys", "name": "古い鍵束", "description": "慈善病院と旧電信局の刻印がある鍵束。地下の扉にも合うらしい。", "key": True},
    {"id": "edward-original", "name": "エドワードの原本告発状", "description": "1878年、慈善病院の資金流用と検案記録の改ざんを告発した原本。", "key": True},
]
write("database.json", db)

# ------------------------------------------------------------------ project.json
pj = json.load(open(os.path.join(P, "project.json")))
FLAGS = ["vault-open", "arthur-record", "shadow-warned", "lockon-max", "original-stolen", "original-safe", "entrusted-eleanor", "entrusted-silas", "eleanor-trust", "iris-trust",
         "henry-confessed", "culprit-proven", "debate1-failed", "past-proven", "past-failed", "gathered",
         "asked-victor-card", "asked-victor-dust", "asked-victor-tunnel", "asked-eleanor-source", "asked-eleanor-funding", "asked-silas-father", "asked-iris-pistol",
         *[f"talked-{w}" for w in ["victor", "eleanor", "henry", "silas", "iris"]], *FLAG_BELLS]
START = (12, 5)
BODY = next((x, y) for (sid, _m, x, y, *_r) in SPOTS if sid == "A06a")
pj.update({
    "title": "lock-on the ripper",
    "start": {"mapId": "station", "x": START[0], "y": START[1], "facing": "down"},
    "player": {"name": "アーサー", "sprite": "chr-arthur", "stats": {"maxHp": 20, "attack": 3, "defense": 1}, "abilities": [], "items": {}, "traits": []},
    "flags": {f: {"initial": False} for f in FLAGS},
    "variables": {
        "remain": {"initial": 300, "min": 0, "label": "時刻", "hud": True, "hudStyle": {"kind": "clock", "start": "23:52", "countdown": True, "untilLabel": "夜明け"},
                   "description": "夜明けまでの残り（分）。調べる15分・初めて話を聞く10分・辻馬車20分。0になると夜明け（4時52分）"},
        "lockon": {"initial": 0, "min": 0, "max": 5, "label": "ロックオン", "hud": True, "hudStyle": {"kind": "pips", "max": 5, "on": "●", "off": "○"},
                   "description": "核心に近づくほど上がる。3で地下に影が現れ、5のまま集まると原本を狙われる"},
    },
    "sets": {
        "clues": {"label": "証拠手帳", "show": True, "entries": {c: f"{v[0]}：{v[1]}" for c, v in CLUES.items()}},
        "testimony": {"label": "証言メモ", "show": True, "entries": TESTIMONY},
    },
    "endings": {E(n): {"title": END[f"ending-record-{n:02d}"]["name"], "text": END[f"ending-record-{n:02d}"]["description"]} for n in range(1, 11)},
    "hud": {"hp": False},
    "menu": {"order": ["set:clues", "set:testimony", "items", "records"],
             "hidden": ["party", "skills", "traits", "jobs", "passives", "abilities", "commands", "verbs"],
             "labels": {"items": "持ち物"}},
    "intro": [
        fade_out(0),
        {"type": "playAmbient", "sound": "amb-rain"},
        narr("1888年10月、霧雨の夜。"),
        narr("ロンドンの片隅、ブラックベル地区の廃駅に、六人が集められた。"),
        {"type": "playBgm", "music": "song-station"},
        cam(24, 4, 1.6, 0),
        fade_in(1800),
        narr("招集者は電信技師サイラス・ベル。十年前、「切り裂き魔（リッパー）」の名を着せられて死んだエドワード・ベルの息子だ。"),
        emote("silas", "…"),
        narr("彼は今夜、父の告発状の原本を公開すると告げた。"),
        cam(18, 5, 1.4, 1600),
        narr("新聞記者エレノア。医師ヘンリー。慈善病院の後援者に連なる貴族ヴィクター。そして、過去の犠牲者の妹アイリス。"),
        sfx("sfx-heart"),
        narr("——だが、23時52分。"),
        cam(BODY[0], BODY[1], 2.0, 2200),
        shake(4, 600),
        narr("会合の中心人物トーマス・グレイが、駅長室の裏、線路脇で死んでいるのが見つかった。"),
        cam(START[0], START[1], 1.5, 1600),
        emote("player", "！"),
        me("私はアーサー・グレイ。この地区の警部だ。ヤードの応援が着くのは夜明け。……それまでに、この夜の真実をつかむ。", 0),
        cam_back(800),
        narr("【遊び方】光っている所を調べると証拠が手に入る（15分）。人に話を聞くと証言が取れる（初めては10分）。駅前の辻馬車で旧市街の記録も調べられる（20分）。"),
        narr("【遊び方】左上に「時刻」と「ロックオン」。核心に近づくほど、犯人の目が向く。大事な物は、信頼できる人に預けること。"),
        narr("【遊び方】証拠と証言はメニューの「証拠手帳」「証言メモ」で見返せる。準備ができたら、電信室のサイラスに「皆を集める」と伝えよう。夜明け（4時52分）が来ても、推理が始まる。"),
    ],
    "maps": [{"id": mid, "path": f"maps/{mid}.json", "title": maps[mid]["title"]} for mid in maps],
    "modules": {"deduce": {}},
    "titleScreen": {"enabled": True, "subtitle": "霧の廃駅と、二つのリッパー", "background": "title-art"},
    "credits": [
        "原作シナリオ: lock-on the ripper（作者）",
        "ゲーム化: RPGシステム工房（1人用の調査ゲームに組み替え）",
        "人物の絵・顔グラフィック・タイトルの一枚絵: ChatGPT（画像生成）",
        "駅・線路・下水・旧市街のタイル、雨音・鐘・鼓動の音: この作品のために作ったオリジナル（tools/make-tiles.py・tools/make-sounds.py）",
        "そのほかのタイル・効果音・曲: RPGシステム工房の内蔵素材・おまかせ作曲（オリジナル）",
    ],
})
write("project.json", pj)

# ------------------------------------------------------------------ scenario tests
def solid_cells(mid):
    m = maps[mid]; s = set()
    for n in m["npcs"]:
        if n.get("visibleWhen") != {"flag": "gathered"}: s.add((n["x"], n["y"]))
    for e in m["entities"]:
        if e["id"] != "shadow": s.add((e["x"], e["y"]))
    for i in m["interactables"]:
        if i.get("solid"): s.add((i["x"], i["y"]))
    return s
def visit(mid, x, y):
    """walk next to (x, y) and face it"""
    g = maps[mid]["grid"]; solid = solid_cells(mid)
    for (dx, dy, face) in [(0, 1, "up"), (-1, 0, "right"), (1, 0, "left"), (0, -1, "down")]:
        ax, ay = x + dx, y + dy
        if 0 <= ay < len(g) and 0 <= ax < len(g[0]) and PASS.get(g[ay][ax]) and (ax, ay) not in solid and not any(p["x"] == ax and p["y"] == ay for p in maps[mid]["portals"]):
            return [{"walkTo": {"x": ax, "y": ay}}, {"face": face}, {"interact": True}, {"advance": "all"}]
    raise SystemExit(f"no approach to {mid} {x},{y}")
SPOT_AT = {sid: (mid, x, y) for (sid, mid, x, y, *_r) in SPOTS}
def spot(sid): return visit(*SPOT_AT[sid])
def talk(who): return visit(*NPC_AT[who])
def present(case, collected, statement_index, clue):
    shown = [e["id"] for e in case["evidence"] if e["id"] in collected]
    return [{"sceneInput": {"custom": {"cursor": statement_index, "evidence": shown.index(clue)}}}, {"sceneInput": {"custom": {"present": True}}}]
def take_cab(mid):
    x, y = CAB_ST if mid == "station" else CAB_OT
    return [{"walkTo": {"x": x + 1, "y": y}}, {"face": "left"}, {"interact": True}, {"advance": "all"}]

collected = set()
def took(sid): collected.update(next(s for s in SPOTS if s[0] == sid)[5])
true_steps = [{"advance": "all"}]
for sid in ["A01", "A06a", "A05a", "A03b", "A05b"]: true_steps += spot(sid); took(sid)
true_steps += [{"expect": {"items": {"old-keys": 1}, "vars": {"lockon": 2}}}]
true_steps += [{"walkTo": {"x": STATION_STAIRS[0], "y": STATION_STAIRS[1]}}, {"expect": {"mapId": "underground"}}]
true_steps += visit("underground", *VAULT_BARS) + [{"expect": {"flags": {"vault-open": True}}}]
true_steps += spot("B05"); took("B05")
true_steps += [{"expect": {"items": {"edward-original": 1}, "vars": {"lockon": 4}}}, {"advance": "all"}]
true_steps += [{"walkTo": {"x": UG_EXIT[0], "y": UG_EXIT[1]}}, {"expect": {"mapId": "station", "at": {"x": PLATFORM_HATCH[0], "y": PLATFORM_HATCH[1]}}}]
# entrust the original to Silas (first talk, then the menu)
true_steps += talk("silas"); collected.add("silas-key")
true_steps += talk("silas")[:3] + [{"advance": "all"}, {"choose": "entrust"}, {"advance": "all"}, {"expect": {"flags": {"original-safe": True}}}]
# old town
true_steps += take_cab("station") + [{"expect": {"mapId": "oldtown"}}]
for sid in ["C06", "C02", "C01", "C04"]: true_steps += spot(sid); took(sid)
true_steps += take_cab("oldtown") + [{"expect": {"mapId": "station"}}]
true_steps += talk("silas")[:3] + [{"advance": "all"}, {"choose": "gather"}, {"advance": "all"}, {"choose": "start"}, {"advance": "all"},
                                   {"expect": {"scene": "custom", "flags": {"gathered": True}, "mapId": "station", "at": {"x": 18, "y": 8}}}]
for i, st_ in enumerate(CASE1["statements"]): true_steps += present(CASE1, collected, i, st_["contradiction"])
true_steps += [{"sceneInput": {"custom": {"answer": "victor"}}}, {"advance": "all"}, {"expect": {"flags": {"culprit-proven": True}}}, {"choose": "past"}, {"advance": "all"}]
for i, st_ in enumerate(CASE2["statements"]): true_steps += present(CASE2, collected, i, st_["contradiction"])
true_steps += [{"sceneInput": {"custom": {"answer": "accuser"}}}, {"advance": "all"}, {"expect": {"flags": {"past-proven": True}, "sets": {"clues": ["ev36"]}}}]
true_steps += [{"choose": "end01"}, {"advance": "all"}, {"expect": {"scene": "ending", "sets": {"endings": [E(1)]}}}]
write("tests/true-route.scenario.json", {"name": "真相ルート: 物証で殺人犯を崩し、1878年の記録も覆し、原本を守ってすべてを公表する（END01）", "seed": 1, "steps": true_steps})

wrong = [{"advance": "all"}] + talk("silas") + talk("silas")[:3] + [{"advance": "all"}, {"choose": "gather"}, {"advance": "all"}, {"choose": "start"}, {"advance": "all"},
         {"expect": {"scene": "custom"}}, {"sceneInput": "cancel"}, {"advance": "all"}, {"expect": {"flags": {"debate1-failed": True}}},
         {"choose": "stop"}, {"advance": "all"}, {"choose": "end08"}, {"advance": "all"}, {"expect": {"scene": "ending", "sets": {"endings": [E(8)]}}}]
write("tests/wrong-accusation.scenario.json", {"name": "証拠なしで推理を始めると崩せず、サイラスを犯人と断定する結末（END08）へ", "seed": 1, "steps": wrong})

# dawn: ride the cab back and forth (20 minutes each); the bells ring on the hour, then dawn starts the deduction
dawn = [{"advance": "all"}, {"walkTo": {"x": CAB_ST[0] + 1, "y": CAB_ST[1]}}]
for i in range(15):
    dawn += [{"face": "left"}, {"interact": True}, {"advance": "all"}]
    if i == 0: dawn += [{"expect": {"flags": {"bell-0": True}, "vars": {"remain": 280}}}]
dawn += [{"expect": {"vars": {"remain": 0}, "scene": "custom", "flags": {"bell-4": True, "gathered": True}}}]
write("tests/dawn.scenario.json", {"name": "持ち時間: 辻馬車で往復を続けると、毎時の鐘が鳴り、夜が明けてそのまま推理が始まる", "seed": 1, "steps": dawn})
print("ok", len(events), "events", len(dialogues), "dialogues", len(CLUES), "clues")

# lock-on: the original is not entrusted; the shadow (lock-on 3) catches Arthur in the underground and takes it
lock = [{"advance": "all"}] + spot("A05b") + spot("A01") + [{"walkTo": {"x": STATION_STAIRS[0], "y": STATION_STAIRS[1]}}] + visit("underground", *VAULT_BARS) + spot("B05")
lock += [{"expect": {"vars": {"lockon": 3}, "items": {"edward-original": 1}}}, {"advance": "all"}, {"walkTo": {"x": SHADOW_AT[0] - 1, "y": SHADOW_AT[1]}}, {"move": "right"}, {"advance": "all"},
         {"expect": {"flags": {"original-stolen": True}, "items": {"edward-original": 0}, "done": ["shadow-hit"], "mapId": "underground", "at": {"x": UG_STAIRS[0], "y": UG_STAIRS[1] + 1}}}]
write("tests/lock-on.scenario.json", {"name": "ロックオン: 原本を預けずに地下を歩くと、霧の影に襲われて原本を奪われる", "seed": 1, "steps": lock})
own = [{"advance": "all"}] + visit("station", 12, 3) + [{"expect": {"flags": {"arthur-record": True}, "sets": {"clues": ["ev19"]}, "vars": {"remain": 300}}}]
write("tests/own-record.scenario.json", {"name": "自分の鞄: 警部が登録しなかった記録を出すと、告白の結末（END07）が選べるようになる（時間はかからない）", "seed": 1, "steps": own})
print("tests ok")
