# 初回の組み立て用: Scenario Studio の書き出し（source/）から、マップ・会話・イベント・データベース・project.json・テストを作る。
# 注意: 再実行すると、それらのファイルは作り直される（工房の画面で直した内容は上書きされる）。絵・曲・タイルは触らない。
# 使い方: python3 tools/build-from-scenario.py source/lock_on_the_ripper_scenario_studio.json .
"""
lock-on the ripper: builds the game data (maps, dialogues, events, database, project.json, tests) from the creator's
Scenario Studio export. Run: python3 -I build_ripper.py <scenario.json> <project dir>
"""
import json, sys, os, copy

SRC, P = sys.argv[1], sys.argv[2]
S = json.load(open(SRC))['scenario']
EV = {e['id']: e for e in S['evidence']}
END = {e['id']: e for e in S['endings']}
fmt = lambda v: json.dumps(v, ensure_ascii=False, indent=2) + "\n"
def write(rel, v):
    path = os.path.join(P, rel); os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w').write(v if isinstance(v, str) else fmt(v))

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
def rows(g): return ["".join(r) for r in g]

# Station 28x17
st = grid(28, 17, '0')
for y in range(17): st[y][0] = '-'
for x in range(0, 4): st[0][x] = '-'; st[16][x] = '-'
st[2][2] = '<'; st[14][2] = '<'
rect(st, 4, 0, 21, 16, '4')
rect(st, 5, 1, 9, 7, 'て'); rect(st, 11, 1, 14, 7, '}'); rect(st, 16, 1, 20, 7, 'α')
rect(st, 5, 9, 9, 15, 'α'); rect(st, 11, 9, 14, 15, 'ち'); rect(st, 16, 9, 20, 15, 'B')
for x in (7, 12, 18): st[0][x] = '&'; st[16][x] = '&'
for (x, y, c) in [(4, 4, '!'), (10, 4, 'か'), (15, 4, 'か'), (7, 8, 'か'), (10, 12, 'か'), (15, 12, 'か'), (21, 12, '!'), (21, 4, '!')]: st[y][x] = c
rect(st, 22, 0, 23, 16, 'A'); rect(st, 24, 0, 25, 16, '+'); rect(st, 26, 0, 26, 16, 'j')
for y in range(17): st[y][27] = '-'
for x in range(22, 28): st[0][x] = '-'; st[16][x] = '-'
for (x, y, c) in [(5, 1, 'ぇ'), (9, 1, '>'), (12, 1, '>'), (13, 1, '>'), (12, 7, '>'), (13, 7, '>'), (17, 1, 'え'), (18, 1, 'え'), (20, 1, 'ρ'),
                  (5, 9, 'ρ'), (6, 9, 'ρ'), (8, 10, 'え'), (5, 15, 'お'), (11, 9, 'ぁ'), (12, 9, 'ぁ'), (13, 9, 'τ'), (14, 9, 'ω'), (11, 15, 'ω'), (14, 15, 'ぁ'),
                  (18, 9, 'σ'), (19, 9, 'σ'), (24, 3, '<'), (24, 13, '<')]:
    st[y][x] = c
st[3][24] = 'A'; st[13][24] = 'A'  # lamps stand on the platform edge instead of the rails
st[3][22] = '<'; st[13][22] = '<'; st[3][24] = '+'; st[13][24] = '+'

# Underground 26x16
ug = grid(26, 16, 'と')
rect(ug, 1, 1, 5, 4, 'ち'); ug[1][2] = 'ぶ'
rect(ug, 6, 2, 15, 3, 'つ')
rect(ug, 16, 1, 23, 6, 'て'); ug[2][23] = 'ま'; ug[3][23] = 'ま'; ug[4][18] = 'に'; ug[4][21] = 'に'
rect(ug, 3, 5, 4, 8, 'つ')
rect(ug, 1, 9, 8, 14, 'ち'); rect(ug, 2, 11, 7, 12, 'k'); ug[11][1] = 'l'; ug[12][8] = 'l'
rect(ug, 9, 11, 10, 11, 'つ'); ug[11][11] = 'へ'
rect(ug, 12, 9, 15, 13, 'ち'); ug[9][14] = 'ぴ'
rect(ug, 16, 11, 17, 11, 'つ')
rect(ug, 18, 9, 23, 14, 'ち'); ug[11][24] = 'ぷ'
rect(ug, 20, 7, 21, 8, 'つ')
for (x, y) in [(3, 0), (10, 1), (19, 0), (12, 14), (21, 15), (0, 11)]: ug[y][x] = 'な'
ug[9][22] = 'ψ'

# Old town 26x16
ot = grid(26, 16, '2')
for y in range(16): ot[y][0] = '-'; ot[y][25] = '-'
for (x0, x1, door) in [(1, 7, 4), (9, 16, 12), (18, 24, 21)]:
    rect(ot, x0, 0, x1, 4, '4'); rect(ot, x0, 11, x1, 15, '4')
    for x in range(x0 + 1, x1, 2): ot[2][x] = '%'; ot[13][x] = '%'
    ot[4][door] = '!'; ot[11][door] = '!'
for (x, y) in [(8, 5), (17, 5), (8, 10), (17, 10)]: ot[y][x] = '<'
ot[7][13] = '='  # fountain

# ------------------------------------------------------------------ investigation spots
# id, map, x, y, label, clue ids, intro text, extra effects
SPOTS = [
    ("A01", "station", 5, 6, "入口の泥と赤い封筒", ["ev01", "ev26"], "正面入口。濡れた床に、いくつもの靴跡。招待状の赤い封筒も落ちている。", lockon(1)),
    ("A02", "station", 14, 6, "待合室の脅迫状", ["ev02"], "待合室のベンチの下に、署名のない紙。「原本を送れば、家族の名も消える」。", []),
    ("A03a", "station", 17, 1, "電信機", ["ev05", "ev06"], "電信室。折れた電信キーと、途中で途切れた送信記録。", []),
    ("A03b", "station", 20, 1, "記録棚", ["ev08", "ev27"], "記録棚には駅の運行記録簿と、予備電池の交換記録がある。", []),
    ("A04", "station", 8, 10, "駅長室の机と鍵", ["ev07"], "駅長室。鍵と運行記録の保管場所だ。鍵穴に新しい傷がある。", []),
    ("A05a", "station", 13, 9, "工具棚", ["ev12"], "物置の工具棚。黄銅製の整備工具が一本、棚から外れている。", []),
    ("A05b", "station", 12, 9, "古い鍵束の箱", ["ev11", "ev32"], "木箱の底に、古い鍵束。慈善病院と旧電信局の刻印がある。", [{"type": "giveItem", "item": "old-keys"}, narr("古い鍵束を持っていくことにした。")]),
    ("A06a", "station", 23, 12, "トーマスの遺体", ["ev03", "ev33", "ev24", "ev34"], "線路脇。トーマス・グレイが横たわっている。懐中時計は23時47分で止まっていた。", lockon(1)),
    ("A06b", "station", 26, 13, "線路脇の茂み", ["ev04"], "線路脇の砂利の陰に、血のついた手袋が押し込まれていた。", lockon(1)),
    ("B01", "underground", 5, 1, "階段の泥", ["ev31"], "地下階段。灰白色の石粉と泥に、はっきりした靴底の模様。", []),
    ("B02", "underground", 11, 2, "通路の釘", ["ev25"], "保守通路。壁の釘に、黒い布の繊維が引っかかっている。", lockon(1)),
    ("B03", "underground", 23, 2, "電源切替レバー", ["ev13"], "機械室。電源切替レバーの位置が、記録と食い違っている。", []),
    ("B04", "underground", 2, 13, "排水路の紙片", ["ev14"], "排水路。流れの淀みに、濡れた紙片が引っかかっている。", []),
    ("B05", "underground", 14, 9, "鉄の保管箱", ["ev10", "ev23", "ev35"], "隠し保管庫。鉄の箱の二重底に、古い紙束が隠されていた。", [{"type": "giveItem", "item": "edward-original"}, narr("——エドワード・ベルの原本告発状だ。"), narr("原本は資金流用を告発していた。記録の矛盾は、エドワードを犯人にするための後付けだった。"), *lockon(2)]),
    ("B06", "underground", 22, 10, "非常口の鍵", ["ev16"], "非常口の脇に、鍵が掛けてある。鍵の溝に新しい石粉。", []),
    ("C01", "oldtown", 4, 4, "新聞社資料庫", ["ev09", "ev17"], "新聞社の資料庫。焼け残った新聞と、未掲載記事の校正刷り。", []),
    ("C02", "oldtown", 12, 4, "慈善病院の会計室", ["ev18"], "慈善病院の会計室。寄付台帳の数字を追う。", []),
    ("C03", "oldtown", 21, 4, "警察記録庫", ["ev15"], "警察記録庫。当時の捜査に使われた黒革の手帳がある。", []),
    ("C04", "oldtown", 4, 11, "医療記録室", ["ev20"], "医療記録室。1878年の検案書の束。", []),
    ("C05", "oldtown", 12, 11, "旧電信局", ["ev21", "ev28"], "旧電信局。古い暗号表と、未送信の送信票が残っていた。", []),
    ("C06", "oldtown", 21, 11, "モーガン家の旧宅", ["ev22"], "モーガン家の旧宅。アイリスの姉が残した手紙が、引き出しにしまわれていた。", []),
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

maps = {"station": {"title": "ブラックベル廃駅", "grid": st, "bgm": "song-station"},
        "underground": {"title": "地下通路と機械区画", "grid": ug, "bgm": "song-underground"},
        "oldtown": {"title": "旧市街の記録", "grid": ot, "bgm": "song-oldtown"}}
for m in maps.values(): m.update(npcs=[], portals=[], interactables=[], entities=[], regions=[])

for (sid, mid, x, y, label, clues, intro, extra) in SPOTS:
    eid = f"spot-{sid.lower()}"
    eff = [narr(intro)]
    for c in clues: eff += found(c)
    eff += extra + spend(SPOT_COST)
    event(eid, label, eff, once=True, afterDone=[narr(f"{label}は、もう調べた。（見つけた証拠はメニューの「証拠手帳」で見返せる）")])
    maps[mid]["entities"].append(spot_entity(sid, x, y, label, eid))

# The vault bars (B05) open with the old key ring
event("vault-bars", "隠し保管庫の鉄格子", [narr("古い鍵束の一本が、錆びた錠前にはまった。"), narr("鉄格子が軋みながら開いた。"), flag("vault-open")],
      when={"item": "old-keys"},
      otherwise=[narr("鉄格子に錠がかかっている。古い鍵が要りそうだ。")])
maps["underground"]["interactables"].append({"id": "bars", "x": 11, "y": 11, "label": "鉄格子", "event": "vault-bars", "trigger": "action", "solid": False, "marker": "none", "visibleWhen": {"not": {"flag": "vault-open"}}})
maps["underground"].setdefault("overlays", []).append({"when": {"flag": "vault-open"}, "cells": [{"x": 11, "y": 11, "w": 1, "h": 1, "code": "べ"}]})

# Arthur's own bag: the unregistered police record (his secret → END07)
event("own-bag", "自分の鞄", [
    narr("自分の鞄。底に、トーマスから預かった現場メモが入っている。"),
    me("……上層部の圧力を恐れて、私はこれを正式な記録に登録しなかった。", 3),
    *found("ev19"), flag("arthur-record"),
], once=True, afterDone=[me("トーマスの現場メモ。……私が登録しなかった記録だ。", 3)])
maps["station"]["entities"].append(spot_entity("bag", 9, 6, "自分の鞄", "own-bag"))

# Stairs and the emergency exit
maps["station"]["portals"].append({"id": "to-underground", "x": 5, "y": 15, "targetMapId": "underground", "targetX": 2, "targetY": 2, "facing": "down"})
maps["underground"]["portals"].append({"id": "to-station", "x": 2, "y": 1, "targetMapId": "station", "targetX": 6, "targetY": 15, "facing": "right"})
maps["underground"]["portals"].append({"id": "emergency-exit", "x": 24, "y": 11, "targetMapId": "station", "targetX": 22, "targetY": 14, "facing": "up"})

# Carriage between the station and the old town (20 minutes each way)
event("carriage-to-town", "辻馬車（旧市街へ）", [narr("辻馬車で、霧の旧市街へ向かう。（20分）"), {"type": "setVar", "var": "remain", "value": 20, "op": "sub"}, {"type": "teleport", "mapId": "oldtown", "x": 2, "y": 8, "facing": "right"}, {"type": "event", "event": "check-dawn"}])
event("carriage-to-station", "辻馬車（廃駅へ）", [narr("辻馬車で、ブラックベル廃駅へ戻る。（20分）"), {"type": "setVar", "var": "remain", "value": 20, "op": "sub"}, {"type": "teleport", "mapId": "station", "x": 2, "y": 8, "facing": "right"}, {"type": "event", "event": "check-dawn"}])
maps["station"]["interactables"].append({"id": "carriage", "x": 1, "y": 8, "label": "辻馬車", "event": "carriage-to-town", "trigger": "action", "solid": True, "marker": "sign"})
maps["oldtown"]["interactables"].append({"id": "carriage", "x": 1, "y": 8, "label": "辻馬車", "event": "carriage-to-station", "trigger": "action", "solid": True, "marker": "sign"})

# ------------------------------------------------------------------ time, dawn, lock-on
event("check-dawn", "夜明けの確認", [{"type": "if", "when": {"var": "remain", "op": "<=", "value": 0}, "then": [{"type": "event", "event": "dawn"}]}])
event("dawn", "夜明け", [
    narr("東の空が白みはじめた。ヤードの馬車の音が、霧の向こうから近づいてくる。"),
    narr("サイラスが皆を待合室に集めた。——時間切れだ。今ある証拠で、推理するしかない。"),
    {"type": "event", "event": "gathering"},
], once=True)
event("lockon-warn", "ロックオン", [narr("……背中に、誰かの視線が突き刺さった気がした。（ロックオン +）"),
    {"type": "if", "when": {"all": [{"var": "lockon", "op": ">=", "value": 3}, {"not": {"flag": "shadow-warned"}}]}, "then": [flag("shadow-warned"), me("見られている。……地下では、背後に気をつけた方がいい。", 4)]}])

# The shadow in the underground (lock-on ≥ 3): steals the original if it was not entrusted
SHADOW_HIT = [
    narr("背後から、何かで殴りつけられた——！"),
    {"type": "if", "when": {"all": [{"item": "edward-original"}, {"not": {"flag": "original-safe"}}]}, "then": [
        {"type": "takeItem", "item": "edward-original"}, flag("original-stolen"), narr("……気がつくと、原本が消えていた。"), me("やられた……！ 誰かに預けておくべきだった……", 3)],
     "else": [narr("……気がつくと、影は消えていた。"), me("大事な物は手元にない。……預けておいて正解だった。", 4)]},
    {"type": "setVar", "var": "remain", "value": 30, "op": "sub"}, {"type": "markDone", "id": "shadow-hit"},
    {"type": "teleport", "mapId": "underground", "x": 2, "y": 2, "facing": "down"}, {"type": "event", "event": "check-dawn"},
]
maps["underground"]["entities"].append({"id": "shadow", "name": "霧の影", "x": 13, "y": 3, "states": [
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
def person(who, mid, x, y, facing, first_lines, first_clue, testimony_text, topics, menu_line):
    TESTIMONY[who] = f"{FULL[who]['name']}：{testimony_text}"
    first = dlg(f"{who}-first", who, first_lines, effects=[
        {"type": "addToSet", "set": "testimony", "value": who}, flag(f"talked-{who}"), *([*found(first_clue)] if first_clue else []), *spend(10)])
    menu = dlg(f"{who}-menu", who, [menu_line], choices=[*topics, BYE])
    maps[mid]["npcs"].append({"id": who, "name": FULL[who]['name'], "x": x, "y": y, "facing": facing, "sprite": f"chr-{who}",
                              "dialogues": [{"when": {"flag": f"talked-{who}"}, "dialogue": menu}, {"dialogue": first}]})

person("victor", "station", 7, 2, "down",
       [{"text": "警部。……ひどい夜だ。", "face": 0}, {"text": "私は23時20分から40分まで、正面入口で馬車を待っていた。駅舎の奥には入っていないよ。", "face": 0}, {"text": "地下？ さあ、そんなものがあったかね。", "face": 1}],
       None, "23時20分〜40分、正面入口で馬車を待っていた（と主張）。地下の話になると話題を変える。",
       [choice("card", "トーマスとの約束について", [me("トーマスの名刺に「23:28、駅長室。ヴィクターに原本を見せる」とある。"), say("victor", "彼が勝手に書いたのだろう。私は知らないね。", 1), *lockon(1), flag("asked-victor-card")], when={"all": [has("ev24"), {"not": {"flag": "asked-victor-card"}}]}),
        choice("dust", "靴の石粉について", [me("あなたの靴底に、地下にしかない石粉がついている。"), say("victor", "雨の夜だ。どこでも粉くらいつくさ。", 2), *lockon(1), flag("asked-victor-dust")], when={"all": [has("ev26"), {"not": {"flag": "asked-victor-dust"}}]}),
        choice("tunnel", "地下通路について", [say("victor", "……警部。夜道には、気をつけたまえ。", 1), *lockon(1), flag("asked-victor-tunnel")], when={"all": [{"any": [has("ev25"), has("ev31")]}, {"not": {"flag": "asked-victor-tunnel"}}]})],
       "まだ何か、警部？")
person("eleanor", "station", 12, 3, "down",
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
person("henry", "station", 13, 5, "up",
       [{"text": "……23時10分から30分まで、ここでトーマスと口論していた。それきりで、遺体は見ていない。", "face": 3}, {"text": "だが医者として言わせてくれ。体温と血の乾き方からして、時計の時刻より前に亡くなっている。", "face": 0}],
       "henry-estimate", "23時10分〜30分、待合室でトーマスと口論。その後は遺体を見ていない。",
       [choice("record", "1878年の検案記録の訂正について", [me("医療記録室で見た。1878年の検案書の時刻が、後から訂正されている。"),
             say("henry", "……私だ。上司の命令で、時刻を書き直した。死因を偽ったのではない。記録の辻褄を合わせるためだった。", 3),
             say("henry", "それが、誰かを犯人に仕立てるのに使われたのなら……私も同罪だ。", 3), *found("henry-confession"), flag("henry-confessed")],
             when={"all": [has("ev20"), {"not": {"flag": "henry-confessed"}}]})],
       "ほかに聞きたいことは？")
person("silas", "station", 18, 4, "down",
       [{"text": "23時18分から36分まで、ここで送信装置を直していた。トーマスさんの原本を、今夜のうちに送るはずだったんです。", "face": 3}, {"text": "警部、あの電信キーの折れ方……あれは故障じゃない。", "face": 2}],
       "silas-key", "23時18分〜36分、電信室で送信装置を修理していた。会合の企画者。",
       [choice("father", "父エドワードのことを聞く", [say("silas", "父は慈善病院の金の流れを告発した。なのに『リッパー』にされて、拘束されたまま死んだ。", 3),
             say("silas", "……今夜、父の原本を世に出すつもりだった。トーマスさんを殺したのは、僕じゃない。", 2), flag("asked-silas-father")], when={"not": {"flag": "asked-silas-father"}}),
        ENTRUST("silas"),
        choice("gather", "皆を集めて、推理を始める", [{"type": "choice", "prompt": "まだ調べ残しがあっても、ここで推理を始めますか？（夜明けを待たずに）", "options": [
            {"id": "start", "label": "始める", "effects": [{"type": "event", "event": "gathering"}]},
            {"id": "wait", "label": "まだ調べる", "effects": []}]}])],
       "警部、何か分かりましたか。")
person("iris", "station", 7, 14, "up",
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
CASE1 = {
    "title": "第二討論：トーマス・グレイ殺害", "intro": "ヴィクターの証言に、矛盾する証拠を突きつけよう。証拠が足りなければ、崩せない証言もある。（やめると推理は失敗になる）",
    "evidence": ev_list(CASE1_EVIDENCE),
    "statements": [
        {"speaker": "ヴィクター", "text": "23時20分から40分まで、私は正面入口で馬車を待っていた。駅舎の奥にも、地下にも入っていない。", "contradiction": "ev26", "press": "雨の夜に馬車を待つのは、紳士のたしなみだよ。", "broken": "……靴の粉、だと？ 雨の日には、どこでも粉くらい……"},
        {"speaker": "ヴィクター", "text": "トーマス君とは今夜、言葉も交わしていない。会う約束など、あるはずがない。", "contradiction": "ev24", "press": "彼とは古い知り合いだが、それだけだ。", "broken": "……走り書き一枚で、私を疑うのかね。"},
        {"speaker": "ヴィクター", "text": "彼の時計は23時47分で止まっていた。その時刻、私は皆と入口にいた。私には無理だよ。", "contradiction": "ev03", "press": "時計は嘘をつかない。そうだろう？", "broken": "……針が、後から合わせられていた……？"},
        {"speaker": "ヴィクター", "text": "凶器など見つかっていない。銃声を聞いた者もいる。アイリス嬢は拳銃を持っているそうじゃないか。", "contradiction": "ev12", "press": "銃声の話は、私が言い出したわけではないがね。", "broken": "……黄銅の工具、か。"},
        {"speaker": "ヴィクター", "text": "電信室？ 私は一度も入っていない。機械が壊れたのは、サイラス君の手入れが悪いせいだろう。", "contradiction": "ev27", "press": "機械のことは、技師に聞きたまえ。", "broken": "…………。"},
    ],
    "question": {"prompt": "トーマス・グレイを殺したのは、誰か。", "options": [
        {"id": "victor", "label": "ヴィクター・アシュフォード"}, {"id": "silas", "label": "サイラス・ベル"}, {"id": "henry", "label": "ヘンリー・ブラックウッド"},
        {"id": "iris", "label": "アイリス・モーガン"}, {"id": "eleanor", "label": "エレノア・リード"}], "answer": "victor"},
    "lives": 3,
    "onWin": [flag("culprit-proven"), me("……ヴィクター・アシュフォード。トーマスを殺したのは、あなたですね。", 2),
              say("victor", "……ずいぶん集めたものだね、警部。", 2), narr("23時28分、駅長室。原本を見せに来たトーマスを、ヴィクターは黄銅の工具で殴った。時計の針を進め、電信キーを折り、記録を抜いて——『リッパー』の霧に紛れようとした。"),
              {"type": "event", "event": "past-offer"}],
    "onLose": [flag("debate1-failed"), narr("推理は行き詰まった。疑いの目は、会合を企画したサイラスへと向かっていく……"), {"type": "event", "event": "past-offer"}],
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
    {"type": "playBgm", "music": "song-debate"},
    narr("待合室に、六人がそろった。霧雨が窓を叩いている。"),
    {"type": "if", "when": {"all": [{"var": "lockon", "op": ">=", "value": 5}, {"item": "edward-original"}, {"not": {"flag": "original-safe"}}]}, "then": [
        {"type": "takeItem", "item": "edward-original"}, flag("original-stolen"), narr("……人が集まる混乱の隙に、鞄の中の原本が消えていた。"), me("しまった……！ 狙われていたのか。", 4)]},
    say("silas", "警部。……始めてください。", 0),
    {"type": "startScene", "system": "deduce", "scene": "case", "args": CASE1},
], once=True)
event("past-offer", "1878年の記録へ", [
    {"type": "choice", "prompt": "トーマスの事件だけでなく、1878年の「リッパー」の記録にも踏み込むか？", "options": [
        {"id": "past", "label": "1878年の記録を問い直す", "effects": [{"type": "startScene", "system": "deduce", "scene": "case", "args": CASE2}]},
        {"id": "stop", "label": "今夜はここまでにする", "effects": [{"type": "event", "event": "final"}]}]}])

def ending_option(oid, eid, label, when, epilogue, bgm="song-ending"):
    o = {"id": oid, "label": label, "effects": [{"type": "playBgm", "music": bgm}, *epilogue, {"type": "ending", "ending": eid}]}
    if when: o["when"] = when
    return o
E = lambda n: f"ending-{n:02d}"
FINAL_OPTIONS = [
    ending_option("end01", E(1), "二つの事件を明らかにし、すべてを公表する", {"all": [{"flag": "culprit-proven"}, {"flag": "past-proven"}, {"item": "edward-original"}]},
                  [narr("原本は電信で、新聞社と裁判所と警察監察部へ送られた。"), say("eleanor", "書くわ。トーマスさんの名前も、エドワードさんの名前も。", 1)]),
    ending_option("end02", E(2), "ヴィクターを警察に引き渡す", {"flag": "culprit-proven"}, [narr("夜明けとともに、ヴィクターはヤードの馬車に乗せられた。")]),
    ending_option("end03", E(3), "犯人は告発するが、原本の公開は保留する", {"all": [{"flag": "culprit-proven"}, {"item": "edward-original"}]}, [me("原本は、時が来るまで安全な場所に。", 3)]),
    ending_option("end04", E(4), "エドワードの名誉回復を優先する", {"all": [{"flag": "past-proven"}, {"item": "edward-original"}]}, [say("silas", "……父さん。やっと、名前が戻ったよ。", 3)]),
    ending_option("end05", E(5), "情報源を守り、確かめた事実だけを公表する", {"all": [{"flag": "eleanor-trust"}, {"any": [{"flag": "past-proven"}, has("ev17")]}]}, [say("eleanor", "全部は書けない。でも、書ける事実は全部書く。", 0)]),
    ending_option("end06", E(6), "アイリスの復讐を止めない", {"all": [{"flag": "iris-trust"}, {"flag": "culprit-proven"}]}, [say("iris", "……姉さんの名前を、あいつに聞かせてやる。", 2)], "song-sorrow"),
    ending_option("end07", E(7), "自分が記録を隠していたことを告白する", {"flag": "arthur-record"}, [me("トーマスから預かった記録を、私は登録しなかった。……その責任を取る。", 3)]),
    ending_option("end08", E(8), "サイラスを犯人と断定する", None, [narr("会合を企画した男が、すべての黒幕に仕立てられていく。"), say("silas", "……僕じゃない。僕じゃないんだ……！", 2)], "song-sorrow"),
    ending_option("end09s", E(9), "（原本は奪われた。霧の中へ——）", {"flag": "original-stolen"}, [narr("原本も、鍵も、霧の中へ消えた。")], "song-sorrow"),
    ending_option("end09", E(9), "原本を破棄して、逃げ道を作る", {"all": [{"item": "edward-original"}, {"not": {"flag": "original-stolen"}}]}, [narr("原本は暖炉の火にくべられた。")], "song-sorrow"),
    ending_option("end10", E(10), "全員で沈黙を選ぶ", None, [narr("誰も、何も言わなかった。")], "song-sorrow"),
]
event("final", "最終選択：真実を誰に渡すか", [
    narr("証拠は出そろった。……真実を知ることと、公表することは同じではない。"),
    me("誰の名を、歴史に残す？", 0),
    narr("（集めた証拠と推理の結果で、選べる結末が変わる）"),
    {"type": "choice", "prompt": "最終選択：真実を誰に渡すか", "options": FINAL_OPTIONS},
], once=True)

# ------------------------------------------------------------------ write maps
def map_json(mid):
    m = maps[mid]; g = m["grid"]
    out = {"formatVersion": 2, "id": mid, "title": m["title"], "width": len(g[0]), "height": len(g), "rows": rows(g),
           "npcs": m["npcs"], "portals": m["portals"], "interactables": m["interactables"], "entities": m["entities"], "regions": [], "bgm": m["bgm"]}
    if m.get("overlays"): out["overlays"] = m["overlays"]
    night = {"color": "#10162a", "opacity": 0.45}
    out["tints"] = ([{**night, "when": {"var": "remain", "op": ">", "value": 60}}, {"color": "#4a3a5e", "opacity": 0.3, "when": {"var": "remain", "op": "<=", "value": 60}}]
                    if mid != "underground" else [{"color": "#080a12", "opacity": 0.4}])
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
FLAGS = ["vault-open", "arthur-record", "shadow-warned", "original-stolen", "original-safe", "entrusted-eleanor", "entrusted-silas", "eleanor-trust", "iris-trust",
         "henry-confessed", "culprit-proven", "debate1-failed", "past-proven", "past-failed",
         "asked-victor-card", "asked-victor-dust", "asked-victor-tunnel", "asked-eleanor-source", "asked-eleanor-funding", "asked-silas-father", "asked-iris-pistol",
         *[f"talked-{w}" for w in ["victor", "eleanor", "henry", "silas", "iris"]]]
pj.update({
    "title": "lock-on the ripper",
    "start": {"mapId": "station", "x": 5, "y": 4, "facing": "right"},
    "player": {"name": "アーサー", "sprite": "chr-arthur", "stats": {"maxHp": 20, "attack": 3, "defense": 1}, "abilities": [], "items": {}, "traits": []},
    "flags": {f: {"initial": False} for f in FLAGS},
    "variables": {
        "remain": {"initial": 300, "min": 0, "label": "夜明けまで（分）", "hud": True, "description": "調べる15分・初めて話を聞く10分・辻馬車20分。0になると夜明け"},
        "lockon": {"initial": 0, "min": 0, "max": 5, "label": "ロックオン", "hud": True, "description": "核心に近づくほど上がる。3で地下に影が現れ、5のまま集まると原本を狙われる"},
    },
    "sets": {
        "clues": {"label": "証拠手帳", "show": True, "entries": {c: f"{v[0]}：{v[1]}" for c, v in CLUES.items()}},
        "testimony": {"label": "証言メモ", "show": True, "entries": TESTIMONY},
    },
    "endings": {E(n): {"title": END[f"ending-record-{n:02d}"]["name"], "text": END[f"ending-record-{n:02d}"]["description"]} for n in range(1, 11)},
    "intro": [
        {"type": "playBgm", "music": "song-station"},
        narr("1888年10月、霧雨の夜。ロンドンの片隅、ブラックベル地区の廃駅に、六人が集められた。"),
        narr("招集者は電信技師サイラス・ベル。十年前、「切り裂き魔（リッパー）」の名を着せられて死んだエドワード・ベルの息子だ。"),
        narr("彼は今夜、父の告発状の原本を公開すると告げた。——だが23時52分。会合の中心人物トーマス・グレイが、線路脇で死んでいるのが見つかった。"),
        me("私はアーサー・グレイ。この地区の警部だ。ヤードの応援が着くのは夜明け。……それまでに、この夜の真実をつかむ。", 0),
        narr("【遊び方】光っている所を調べると証拠が手に入る（15分）。人に話を聞くと証言が取れる（初めては10分）。辻馬車で旧市街の記録も調べられる（20分）。"),
        narr("【遊び方】画面の隅に「夜明けまで」と「ロックオン」。核心に近づくほど、犯人の目が向く。大事な物は、信頼できる人に預けること。"),
        narr("【遊び方】証拠と証言はメニューの「証拠手帳」「証言メモ」で見返せる。準備ができたら、電信室のサイラスに「皆を集める」と伝えよう。夜明けが来ても、推理が始まる。"),
    ],
    "maps": [{"id": mid, "path": f"maps/{mid}.json", "title": maps[mid]["title"]} for mid in maps],
    "modules": {"deduce": {}},
    "titleScreen": {"enabled": True, "subtitle": "霧の廃駅と、二つのリッパー", "background": "title-art"},
    "credits": [
        "原作シナリオ: lock-on the ripper（作者）",
        "ゲーム化: RPGシステム工房（1人用の調査ゲームに組み替え）",
        "人物の絵・顔グラフィック・タイトルの一枚絵: ChatGPT（画像生成）",
        "タイル・効果音・曲: RPGシステム工房の内蔵素材・おまかせ作曲（オリジナル）",
    ],
})
write("project.json", pj)

# ------------------------------------------------------------------ scenario tests
PASS = {}
TILES = json.load(open(os.path.join(P, "tiles.json")))["tiles"]
for t in TILES: PASS[t["code"]] = bool(t.get("passable"))
def solid_cells(mid):
    m = maps[mid]; s = set()
    for n in m["npcs"]: s.add((n["x"], n["y"]))
    for e in m["entities"]: s.add((e["x"], e["y"]))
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
NPC_AT = {n["id"]: ("station", n["x"], n["y"]) for n in maps["station"]["npcs"]}
def spot(sid): return visit(*SPOT_AT[sid])
def talk(who): return visit(*NPC_AT[who])
def present(case, collected, statement_index, clue):
    shown = [e["id"] for e in case["evidence"] if e["id"] in collected]
    return [{"sceneInput": {"custom": {"cursor": statement_index, "evidence": shown.index(clue)}}}, {"sceneInput": {"custom": {"present": True}}}]

collected = set()
def took(sid): collected.update(next(s for s in SPOTS if s[0] == sid)[5])
true_steps = [{"advance": "all"}]
for sid in ["A01", "A06a", "A05a", "A03b", "A05b"]: true_steps += spot(sid); took(sid)
true_steps += [{"expect": {"items": {"old-keys": 1}, "vars": {"lockon": 2}}}]
true_steps += [{"walkTo": {"x": 5, "y": 15}}, {"expect": {"mapId": "underground"}}]
true_steps += visit("underground", 11, 11) + [{"expect": {"flags": {"vault-open": True}}}]
true_steps += spot("B05"); took("B05")
true_steps += [{"expect": {"items": {"edward-original": 1}, "vars": {"lockon": 4}}}, {"advance": "all"}]
true_steps += [{"walkTo": {"x": 24, "y": 11}}, {"expect": {"mapId": "station"}}]
# entrust the original to Silas (first talk, then the menu)
true_steps += talk("silas"); collected.add("silas-key")
true_steps += talk("silas")[:3] + [{"advance": "all"}, {"choose": "entrust"}, {"advance": "all"}, {"expect": {"flags": {"original-safe": True}}}]
# old town
true_steps += [{"walkTo": {"x": 2, "y": 8}}, {"face": "left"}, {"interact": True}, {"advance": "all"}, {"expect": {"mapId": "oldtown"}}]
for sid in ["C06", "C02", "C01", "C04"]: true_steps += spot(sid); took(sid)
true_steps += [{"walkTo": {"x": 2, "y": 8}}, {"face": "left"}, {"interact": True}, {"advance": "all"}, {"expect": {"mapId": "station"}}]
true_steps += talk("silas")[:3] + [{"advance": "all"}, {"choose": "gather"}, {"advance": "all"}, {"choose": "start"}, {"advance": "all"}, {"expect": {"scene": "custom"}}]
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

dawn = [{"advance": "all"}, {"walkTo": {"x": 2, "y": 8}}]
for i in range(15):
    dawn += [{"face": "left"}, {"interact": True}, {"advance": "all"}]
dawn += [{"expect": {"vars": {"remain": 0}, "scene": "custom"}}]
write("tests/dawn.scenario.json", {"name": "持ち時間: 辻馬車で往復を続けると夜が明け、そのまま推理が始まる", "seed": 1, "steps": dawn})
print("ok", len(events), "events", len(dialogues), "dialogues", len(CLUES), "clues")

# lock-on: the original is not entrusted; the shadow (lock-on 3) catches Arthur in the underground and takes it
lock = [{"advance": "all"}] + spot("A05b") + spot("A01") + [{"walkTo": {"x": 5, "y": 15}}] + visit("underground", 11, 11) + spot("B05")
lock += [{"expect": {"vars": {"lockon": 3}, "items": {"edward-original": 1}}}, {"advance": "all"}, {"walkTo": {"x": 12, "y": 3}}, {"move": "right"}, {"advance": "all"},
         {"expect": {"flags": {"original-stolen": True}, "items": {"edward-original": 0}, "done": ["shadow-hit"], "mapId": "underground", "at": {"x": 2, "y": 2}}}]
write("tests/lock-on.scenario.json", {"name": "ロックオン: 原本を預けずに地下を歩くと、霧の影に襲われて原本を奪われる", "seed": 1, "steps": lock})
own = [{"advance": "all"}] + visit("station", 9, 6) + [{"expect": {"flags": {"arthur-record": True}, "sets": {"clues": ["ev19"]}, "vars": {"remain": 300}}}]
write("tests/own-record.scenario.json", {"name": "自分の鞄: 警部が登録しなかった記録を出すと、告白の結末（END07）が選べるようになる（時間はかからない）", "seed": 1, "steps": own})
print("tests ok")
