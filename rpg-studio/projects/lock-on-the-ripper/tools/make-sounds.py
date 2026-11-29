# lock-on the ripper の環境音・効果音（オリジナル。数式で合成する）:
#   amb-rain   霧雨の夜の雨音（10秒・つなぎ目なしで繰り返す）
#   amb-under  地下の低いうなりと水滴（10秒・繰り返す）
#   sfx-bell   遠くの教会の鐘（1時間ごとに鳴る）
#   sfx-heart  心臓の鼓動2回（ロックオンが上がったとき）
#   sfx-thud   背後から殴られる鈍い音（霧の影）
# 使い方: python3 tools/make-sounds.py .   → assets/audio/{ambient,sfx}/*.wav
import os, sys, wave
import numpy as np

P = sys.argv[1] if len(sys.argv) > 1 else "."
SR = 22050
rng = np.random.default_rng(1888)

def save(rel, x):
    x = np.clip(x, -1, 1)
    path = os.path.join(P, rel); os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32000).astype("<i2").tobytes())
    print("wrote", rel, f"{os.path.getsize(path) // 1024}KB")

def onepole_lp(x, a):  # simple low-pass
    y = np.empty_like(x); acc = 0.0
    for i in range(len(x)): acc += a * (x[i] - acc); y[i] = acc
    return y

def loopable(x, fade=1.0):
    """crossfade the end into the start so the loop has no seam"""
    n = int(SR * fade)
    head, tail = x[:n].copy(), x[-n:].copy()
    ramp = np.linspace(0, 1, n)
    x = x[:-n].copy()
    x[:n] = head * ramp + tail * (1 - ramp)
    return x

# 雨: brown-ish noise for the hiss + many tiny drops
dur = 11.0
n = int(SR * dur)
white = rng.standard_normal(n)
hiss = white - onepole_lp(white, 0.08)          # high-passed: the rain hiss
body = onepole_lp(white, 0.02) * 2.5           # low rumble of rain on roofs
rain = hiss * 0.16 + body * 0.18
for _ in range(1400):                           # drops
    at = rng.integers(0, n - 400); f = rng.uniform(1800, 5200); length = rng.integers(60, 220)
    t = np.arange(length) / SR
    rain[at:at + length] += np.sin(2 * np.pi * f * t) * np.exp(-t * 90) * rng.uniform(0.02, 0.07)
swell = 0.85 + 0.15 * np.sin(np.linspace(0, 2 * np.pi * 2, n))
save("assets/audio/ambient/amb-rain.wav", loopable(rain * swell) * 0.9)

# 地下: low hum + slow drips with a little echo
n = int(SR * dur)
t = np.arange(n) / SR
hum = (np.sin(2 * np.pi * 55 * t) * 0.05 + np.sin(2 * np.pi * 82.5 * t) * 0.025) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.13 * t))
air = onepole_lp(rng.standard_normal(n), 0.01) * 0.35
under = hum + air
for at_s in (0.7, 2.9, 4.1, 6.6, 8.2, 9.4):
    at = int(at_s * SR); f = rng.uniform(900, 1500); length = int(0.25 * SR)
    tt = np.arange(length) / SR
    drop = np.sin(2 * np.pi * (f + 900 * np.exp(-tt * 30)) * tt) * np.exp(-tt * 22) * 0.18
    for k, (delay, gain) in enumerate(((0, 1.0), (0.11, 0.35), (0.23, 0.15))):
        s = at + int(delay * SR)
        if s + length < n: under[s:s + length] += drop * gain
save("assets/audio/ambient/amb-under.wav", loopable(under))

# 鐘: inharmonic partials, long decay, struck from far away (soft attack)
d = 4.0; t = np.arange(int(SR * d)) / SR
f0 = 196.0
bell = np.zeros_like(t)
for ratio, amp, decay in ((0.5, 0.35, 0.9), (1.0, 1.0, 1.4), (1.19, 0.45, 2.2), (1.56, 0.4, 2.6), (2.0, 0.3, 3.2), (2.66, 0.2, 4.5), (3.01, 0.12, 5.5)):
    bell += amp * np.sin(2 * np.pi * f0 * ratio * t) * np.exp(-t * decay / 2.2)
bell *= np.minimum(1, t / 0.01) * 0.22
bell = onepole_lp(bell, 0.35)
save("assets/audio/sfx/sfx-bell.wav", bell)

# 鼓動: two low thumps
d = 1.1; t = np.arange(int(SR * d)) / SR
heart = np.zeros_like(t)
for start, gain in ((0.0, 1.0), (0.28, 0.75)):
    s = int(start * SR); tt = t[: len(t) - s]
    heart[s:] += gain * np.sin(2 * np.pi * (48 + 30 * np.exp(-tt * 25)) * tt) * np.exp(-tt * 14)
save("assets/audio/sfx/sfx-heart.wav", heart * 0.85)

# 鈍い一撃
d = 0.6; t = np.arange(int(SR * d)) / SR
thud = np.sin(2 * np.pi * (70 + 60 * np.exp(-t * 30)) * t) * np.exp(-t * 9) * 0.8
thud += onepole_lp(rng.standard_normal(len(t)), 0.15) * np.exp(-t * 25) * 0.6
save("assets/audio/sfx/sfx-thud.wav", thud)
