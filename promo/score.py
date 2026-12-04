"""PEARL film score: music and sound design, synthesized from scratch, locked to the picture.

100 BPM, so a bar is 2.4 s and every scene change lands on a downbeat.
usage: python3 promo/score.py out.wav
"""
import sys
import wave

import numpy as np

SR = 48000
DUR = 36.0
N = int(SR * DUR)
BEAT = 0.6
GRID = 4.8          # first downbeat of the groove (the hero)
rng = np.random.default_rng(11)


def tt(n):
    return np.arange(n) / SR


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def pan2(x, p):
    a = (p + 1) * np.pi / 4
    return np.vstack([x * np.cos(a), x * np.sin(a)])


def place(bus, x, at, gain=1.0, pan=0.0):
    """Mix x (mono or stereo) into bus at time `at`."""
    if x.ndim == 1:
        x = pan2(x, pan)
    i = int(round(at * SR))
    if i < 0:
        x = x[:, -i:]
        i = 0
    n = min(x.shape[1], bus.shape[1] - i)
    if n > 0:
        bus[:, i:i + n] += x[:, :n] * gain


def filt(x, lo=None, hi=None, order=2):
    """Zero-phase Butterworth-magnitude filter in the frequency domain."""
    n = x.shape[-1]
    X = np.fft.rfft(x, axis=-1)
    f = np.fft.rfftfreq(n, 1 / SR)
    H = np.ones_like(f)
    if hi:
        H /= np.sqrt(1 + (f / hi) ** (2 * order))
    if lo:
        H /= np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * order))
    return np.fft.irfft(X * H, n, axis=-1)


def noise(n):
    return rng.standard_normal(n)


def swept(dur, f0, f1, width=0.9, seed=None):
    """Noise through a band-pass whose centre glides from f0 to f1 (log), width in octaves."""
    r = np.random.default_rng(seed)
    n = int(dur * SR)
    win, hop = 1024, 256
    w = np.hanning(win)
    fr = np.fft.rfftfreq(win, 1 / SR)
    out = np.zeros(n + win)
    for i in range(0, n, hop):
        k = i / max(1, n)
        fc = f0 * (f1 / f0) ** k
        H = np.exp(-0.5 * (np.log2(np.maximum(fr, 1) / fc) / width) ** 2)
        out[i:i + win] += np.fft.irfft(np.fft.rfft(r.standard_normal(win) * w) * H, win) * w
    return out[:n] / 6


def env_swell(n, peak=0.8, fall=0.25):
    k = np.linspace(0, 1, n)
    e = np.where(k < peak, (k / peak) ** 2.2, np.exp(-(k - peak) / max(1e-3, (1 - peak) * fall)))
    return e


# ---------------------------------------------------------------- instruments

def pad(midis, dur, att=0.9, rel=1.4, bright=1500, seed=0):
    n = int((dur + rel) * SR)
    t = tt(n)
    r = np.random.default_rng(seed)
    out = np.zeros((2, n))
    detune = ([-8, 0, 7], [-5, 3, 10])
    for m in midis:
        f0 = hz(m)
        for ch in range(2):
            for c in detune[ch]:
                f = f0 * 2 ** (c / 1200)
                ph = r.uniform(0, 2 * np.pi)
                kmax = int(min(18, 4200 // f))
                for k in range(1, kmax + 1):
                    a = np.exp(-(k * f) / bright) / k
                    if a < 0.004:
                        break
                    out[ch] += a * np.sin(2 * np.pi * k * f * t + ph * k)
    e = np.minimum(1, t / att) ** 2
    e *= np.where(t > dur, np.exp(-(t - dur) / (rel / 3.5)), 1)
    mov = 1 + 0.12 * np.sin(2 * np.pi * 0.17 * t + seed)
    air = filt(np.vstack([noise(n), noise(n)]), lo=2500, hi=7000) * 0.05
    # the bass owns the low end: keep the pad out of it
    return filt(out / (len(midis) * 3), lo=140, order=2) * e * mov + air * e


def bass(m, dur, vel=1.0):
    f = hz(m)
    n = int((dur + 0.2) * SR)
    t = tt(n)
    s = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2 * f * t) + 0.1 * np.sin(2 * np.pi * 3 * f * t)
    s = np.tanh(1.6 * s) / np.tanh(1.6)
    e = (1 - np.exp(-t / 0.006)) * (0.55 + 0.45 * np.exp(-t / 0.35))
    e *= np.clip(1 - (t - dur) / 0.15, 0, 1)
    return s * e * vel


def kick(vel=1.0):
    n = int(0.55 * SR)
    t = tt(n)
    f = 52 + 120 * np.exp(-t / 0.032)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.3)
    click = filt(noise(n) * np.exp(-t / 0.0025), lo=1800) * 0.25
    return (np.tanh(1.4 * s) + click) * vel


def clap(vel=1.0):
    n = int(0.7 * SR)
    t = tt(n)
    e = np.zeros(n)
    for d in (0, 0.010, 0.021, 0.033):
        e += np.where(t >= d, np.exp(-np.maximum(t - d, 0) / 0.006), 0)
    e += np.where(t > 0.03, np.exp(-(t - 0.03) / 0.13), 0) * 0.55
    return filt(noise(n) * e, lo=900, hi=5200) * 0.7 * vel


def hat(open_=False, vel=1.0):
    n = int((0.4 if open_ else 0.07) * SR)
    t = tt(n)
    return filt(noise(n), lo=7200) * np.exp(-t / (0.11 if open_ else 0.014)) * vel * 0.5


def bell(m, dur=3.0, idx=1.8, ratio=3.5, vel=1.0):
    f = hz(m)
    n = int(dur * SR)
    t = tt(n)
    I = idx * np.exp(-t / 0.22)
    s = np.sin(2 * np.pi * f * t + I * np.sin(2 * np.pi * f * ratio * t))
    s = s * np.exp(-t / 1.1) + 0.25 * np.sin(2 * np.pi * 2.01 * f * t) * np.exp(-t / 0.35)
    return s * (1 - np.exp(-t / 0.0015)) * vel


def pluck(m, dur=1.1, vel=1.0):
    f = hz(m)
    n = int(dur * SR)
    t = tt(n)
    s = np.zeros(n)
    for k in range(1, 12):
        s += np.sin(2 * np.pi * k * f * t) * np.exp(-t * (2.5 + k * 2.2)) / k
    return s * (1 - np.exp(-t / 0.001)) * vel


def boom(vel=1.0, dur=2.6):
    n = int(dur * SR)
    t = tt(n)
    f = 42 + 60 * np.exp(-t / 0.09)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.8)
    crack = filt(noise(n) * np.exp(-t / 0.05), hi=2600) * 0.6
    return (np.tanh(1.8 * s) * 0.9 + crack) * vel


def thump(vel=1.0):
    # a short, tight hit for the camera punch-ins: weight in the low mids, not the sub
    n = int(0.45 * SR)
    t = tt(n)
    f = 68 + 150 * np.exp(-t / 0.018)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.12)
    knock = np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.035) * 0.35
    snap = filt(noise(n) * np.exp(-t / 0.004), lo=1200, hi=7000) * 0.3
    return (np.tanh(1.6 * body) + knock + snap) * vel


def riser(dur, f0=300, f1=6000, vel=1.0, seed=1):
    n = int(dur * SR)
    t = tt(n)
    k = t / dur
    nz = swept(dur, f0, f1, 0.8, seed)
    tone = np.sin(2 * np.pi * np.cumsum(220 * 2 ** (2.5 * k) * (1 + 0.004 * np.sin(2 * np.pi * 6 * t))) / SR) * 0.18
    e = k ** 2.6
    return (nz * 1.4 + tone) * e * vel


def whoosh(dur, f0, f1, peak=0.7, vel=1.0, seed=2):
    nz = swept(dur, f0, f1, 0.7, seed)
    return nz * env_swell(len(nz), peak, 0.3) * 2.2 * vel


def puff(dur=1.6, vel=1.0, seed=3):
    nz = swept(dur, 4200, 700, 1.1, seed)
    n = len(nz)
    t = tt(n)
    return nz * (1 - np.exp(-t / 0.03)) * np.exp(-t / 0.45) * 2.0 * vel


def tick(vel=1.0):
    n = int(0.05 * SR)
    t = tt(n)
    return (np.sin(2 * np.pi * 2400 * t) * np.exp(-t / 0.004) + filt(noise(n), lo=3000) * np.exp(-t / 0.002) * 0.4) * vel


def shimmer(at, bus, count=7, base=86, spread=0.45, vel=0.35, seed=5):
    r = np.random.default_rng(seed)
    pent = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
    for i in range(count):
        m = base + r.choice(pent)
        place(bus, bell(m, 1.6, idx=1.2, ratio=2.0, vel=vel * r.uniform(0.5, 1)), at + r.uniform(0, spread), pan=r.uniform(-0.7, 0.7))


def reverb_ir(dur=3.2, rt=2.4, seed=9):
    r = np.random.default_rng(seed)
    n = int(dur * SR)
    t = tt(n)
    decay = np.exp(-6.9 * t / rt)
    ir = np.vstack([r.standard_normal(n), r.standard_normal(n)]) * decay
    dark = filt(ir, hi=2500)
    k = np.minimum(1, t / dur * 1.6)
    ir = ir * (1 - k) + dark * k
    ir[:, :int(0.018 * SR)] = 0
    for d, g in ((0.021, 0.5), (0.034, 0.35), (0.047, 0.3), (0.061, 0.22)):
        i = int(d * SR)
        ir[0, i] += g
        ir[1, i + 37] += g
    return ir / np.sqrt(np.sum(ir ** 2) / 2)


def convolve(x, ir):
    n = x.shape[1] + ir.shape[1]
    size = 1 << (n - 1).bit_length()
    X = np.fft.rfft(x, size, axis=1)
    Hh = np.fft.rfft(ir, size, axis=1)
    return np.fft.irfft(X * Hh, size, axis=1)[:, :x.shape[1]]


def delay(x, secs, fb=0.4, taps=5, hi=4500):
    out = x.copy()
    cur = x
    for i in range(1, taps + 1):
        cur = filt(cur, hi=hi) * fb
        d = int(secs * i * SR)
        sh = np.zeros_like(x)
        sh[:, d:] = cur[:, :x.shape[1] - d] if d < x.shape[1] else 0
        # ping-pong
        if i % 2:
            sh = sh[::-1]
        out += sh
    return out


# ---------------------------------------------------------------- the arrangement

music = np.zeros((2, N))   # pad, bass, arp: sidechained to the kick
drums = np.zeros((2, N))
bells = np.zeros((2, N))   # bells + plucks, through the delay
sfx = np.zeros((2, N))
send = np.zeros((2, N))    # reverb send

CH = {
    'Bm9': [47, 54, 59, 61, 62], 'Gmaj9': [43, 50, 54, 57, 59], 'Dmaj9': [38, 45, 54, 57, 61, 64],
    'A/C#': [37, 45, 52, 57, 59, 64], 'Bm11': [35, 47, 54, 57, 62, 64], 'Dadd6': [38, 45, 54, 57, 59, 64, 66],
}
BASS = {'Bm9': 35, 'Gmaj9': 31, 'Dmaj9': 38, 'A/C#': 37, 'Bm11': 35, 'Dadd6': 38}
prog = [  # (start, length, chord)
    (0.0, 2.25, 'Bm9'), (2.25, 2.55, 'Gmaj9'),
    (4.8, 2.4, 'Dmaj9'), (7.2, 2.4, 'A/C#'), (9.6, 2.4, 'Bm11'), (12.0, 2.4, 'Gmaj9'),
    (14.4, 2.4, 'Dmaj9'), (16.8, 2.4, 'A/C#'), (19.2, 2.4, 'Bm11'), (21.6, 2.4, 'Gmaj9'),
    (24.0, 2.4, 'Dmaj9'), (26.4, 2.4, 'A/C#'), (28.8, 2.4, 'Gmaj9'), (31.2, 3.6, 'Dadd6'),
]
for i, (st, ln, c) in enumerate(prog):
    bright = 900 if st < 4.8 else (1100 if 21.6 <= st < 24.0 else (2100 if 24.0 <= st < 28.8 else 1600))
    att = 1.6 if st == 0 else 0.35
    p = pad(CH[c], ln + 0.15, att=att, rel=2.6 if st >= 31 else 1.2, bright=bright, seed=i)
    place(music, p, st - 0.05, gain=0.55 if st >= 4.8 else 0.7)
    place(send, p, st - 0.05, gain=0.25)

# bass: root on 1, the "and" of 2, and 3, from the hero to the breakdown, then again from 24.0
pattern = [(0, 0.55), (1.5, 0.35), (2, 0.9), (3.5, 0.3)]
for st, ln, c in prog:
    if st < 4.8 or st >= 28.8:
        continue
    for b, d in pattern:
        tb = st + b * BEAT
        if 22.8 <= tb < 24.0:
            continue
        m = BASS[c] + (12 if (b == 3.5) else 0)
        place(music, bass(m, d * BEAT * 1.6, 0.9 if b == 0 else 0.7), tb, gain=0.36)
place(music, bass(31, 2.4), 28.8, gain=0.32)
place(music, bass(38, 4.6), 31.2, gain=0.3)

# drums
kicks = []
for bar in np.arange(GRID, 28.8 - 0.01, 2.4):
    for b in (0, 2):
        tb = bar + b * BEAT
        if 22.8 <= tb < 24.0:
            continue
        kicks.append(tb)
        place(drums, kick(1.0 if b == 0 else 0.85), tb, gain=0.7)
    if bar >= 9.6 and not (21.6 <= bar < 24.0):
        place(drums, kick(0.6), bar + 3.5 * BEAT, gain=0.7)
        kicks.append(bar + 3.5 * BEAT)
    for b in (1, 3):
        tb = bar + b * BEAT
        if 22.8 <= tb < 24.0:
            continue
        c = clap(0.9)
        place(drums, c, tb, gain=0.42, pan=0.05)
        place(send, c, tb, gain=0.3)
    if bar >= 7.2:
        sixteenth = bar >= 9.6 and not (19.2 <= bar < 24.0)
        steps = 16 if sixteenth else 8
        for s in range(steps):
            tb = bar + s * (4 * BEAT / steps)
            if 22.8 <= tb < 24.0:
                continue
            accent = 1.0 if s % (steps // 4) == (steps // 8) else 0.55
            place(drums, hat(False, accent), tb + (0.012 if s % 2 else 0), gain=0.46, pan=0.25 if s % 2 else -0.15)
        if bar >= 9.6:
            place(drums, hat(True, 0.6), bar + 3.5 * BEAT, gain=0.25, pan=0.3)

# sidechain: the pad and bass breathe with the kick
side = np.zeros(N)
tN = tt(N)
for k in kicks:
    i = int(k * SR)
    seg_ = tN[:N - i]
    side[i:] = np.maximum(side[i:], np.exp(-seg_ / 0.16) * (1 - np.exp(-seg_ / 0.004)))
music *= 1 - 0.42 * side

# bells: a pearl motif over the hero, an answer in the studio, the logo's arpeggio
motif_hero = [(0, 78), (1.5, 81), (3, 76), (4.5, 74), (6, 71), (7.5, 74), (9, 69)]
for b, m in motif_hero:
    place(bells, bell(m, vel=0.55), GRID + 0.6 + b * BEAT, pan=0.2)
motif_studio = [(0, 81), (1, 78), (2, 76), (4, 74), (5, 76), (6, 78), (7, 81)]
for b, m in motif_studio:
    place(bells, bell(m, vel=0.45), 14.4 + 0.6 + b * BEAT, pan=-0.2)
# the drops of the opening, each with a tiny pitched plink as it appears
for i in range(6):
    place(bells, bell(86 + [0, 4, 7, 11, 14, 16][i], 1.4, idx=1.0, ratio=2.0, vel=0.28), 0.12 + i * 0.07 + 0.1, pan=-0.6 + i * 0.24)
# arp over the site
arp_notes = {'Dmaj9': [62, 66, 69, 73, 76, 73, 69, 66], 'A/C#': [61, 64, 69, 71, 76, 71, 69, 64]}
for bar, c in ((24.0, 'Dmaj9'), (26.4, 'A/C#')):
    seq = arp_notes[c]
    for s in range(16):
        place(bells, pluck(seq[s % 8] + (12 if s >= 8 else 0), vel=0.5 if s % 4 else 0.7), bar + s * BEAT / 4, pan=-0.35 if s % 2 else 0.35, gain=0.55)
# the logo lands letter by letter
for i, m in enumerate([74, 78, 81, 83, 86]):
    place(bells, bell(m, 3.2, vel=0.5), 28.95 + i * 0.09 + 0.38, pan=-0.5 + i * 0.25)

# ---------------------------------------------------------------- sound design

# opening: an airy swell, the impact as PEARL rises, the sparkle
place(sfx, riser(2.2, 200, 3500, 0.5, seed=21), 0.05, pan=0)
place(sfx, boom(1.0), 2.25, gain=0.85)
place(send, boom(0.5), 2.25, gain=0.4)
shimmer(2.27, sfx, count=6, base=84, spread=0.35, vel=0.25, seed=4)
place(sfx, bell(98, 2.4, idx=2.4, ratio=4.0, vel=0.45), 3.15, pan=0.45)
shimmer(3.16, sfx, count=5, base=93, spread=0.3, vel=0.2, seed=8)
# zoom through the P
place(sfx, riser(1.05, 400, 9000, 0.75, seed=22), 3.75, pan=0)
place(sfx, whoosh(0.9, 2000, 300, 0.15, 0.6, seed=23), 4.75)
# whip to the collections (left)
w = whoosh(0.6, 500, 5000, 0.55, 0.9, seed=24)
place(sfx, np.vstack([w * np.linspace(1, 0.3, len(w)), w * np.linspace(0.3, 1, len(w))]), 9.27)
# the shade pearls land
for i in range(8):
    tk = 11.0 + i * 0.075 + 0.13
    place(sfx, bell(88 - i, 0.7, idx=3.0, ratio=1.41, vel=0.22), tk, pan=-0.6 + i * 0.17)
# iris into the studio
place(sfx, riser(0.6, 600, 7000, 0.55, seed=25), 13.85)
place(sfx, whoosh(0.8, 3000, 400, 0.2, 0.45, seed=26), 14.35)
# cards widen
place(sfx, whoosh(0.9, 900, 2500, 0.5, 0.35, seed=27), 16.85)
# whip down to the book card
w = whoosh(0.55, 4500, 600, 0.6, 0.85, seed=28)
place(sfx, w, 18.88, pan=0)
# powder bursts
place(sfx, puff(1.8, 0.75, seed=29), 20.03, pan=0.35)
place(send, puff(1.0, 0.3, seed=30), 20.03, gain=0.4)
# the click, the bloom, the site
place(sfx, tick(0.8), 23.43, pan=-0.3)
place(sfx, puff(1.2, 0.5, seed=31), 23.44, pan=0.3)
place(sfx, riser(0.62, 800, 8000, 0.7, seed=32), 23.45)
shimmer(23.6, sfx, count=8, base=88, spread=0.5, vel=0.22, seed=12)
place(sfx, boom(0.5, 1.6), 24.0, gain=0.6)
# SHOP / BOOK / GLOW
for i, tw in enumerate((24.6, 25.2, 25.8)):
    place(sfx, clap(1.0), tw, gain=0.35, pan=-0.3 + i * 0.3)
    place(sfx, bell(81 + [0, 2, 4][i], 1.2, idx=2.5, ratio=3.0, vel=0.3), tw, pan=-0.3 + i * 0.3)
# the camera punches in on these hits
for at, v in ((10.05, 0.85), (19.62, 0.85), (24.6, 0.5), (25.2, 0.35), (25.8, 0.6)):
    place(sfx, thump(v), at - 0.004, gain=0.5)
# into the end card
place(sfx, riser(0.5, 500, 9000, 0.75, seed=33), 28.32)
place(sfx, boom(1.0, 3.2), 28.8, gain=0.8)
place(send, boom(0.6), 28.8, gain=0.45)
for i in range(5):
    place(sfx, whoosh(0.5, 3500, 700, 0.35, 0.18, seed=40 + i), 28.95 + i * 0.09, pan=-0.6 + i * 0.3)
place(sfx, bell(98, 3.0, idx=2.6, ratio=4.0, vel=0.5), 30.25, pan=0.35)
shimmer(30.26, sfx, count=9, base=91, spread=0.6, vel=0.22, seed=15)
place(sfx, pluck(74, 1.4, 0.4), 31.62, pan=0)
shimmer(33.18, sfx, count=4, base=96, spread=0.25, vel=0.16, seed=17)

# ---------------------------------------------------------------- mix

bells = delay(bells, BEAT * 0.75, fb=0.32, taps=4, hi=3800)
send += bells * 0.45 + sfx * 0.25
ir = reverb_ir()
wet = convolve(send, ir)
mix = music * 0.9 + drums * 0.85 + bells * 0.55 + sfx * 0.8 + wet * 0.32
mix = filt(mix, lo=38, order=3)
# a touch of air on top
mix = mix + filt(mix, lo=7000, order=1) * 0.35
# glue: gentle tape-style saturation, then fade the tail
mix = np.tanh(mix * 1.1) / 1.1
fade_out = np.clip((DUR - 0.15 - tN) / 1.4, 0, 1) ** 1.5
fade_in = np.clip(tN / 0.03, 0, 1)
mix *= fade_out * fade_in
mix /= np.max(np.abs(mix)) / 0.89

out = sys.argv[1] if len(sys.argv) > 1 else 'score.wav'
with wave.open(out, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((np.clip(mix.T, -1, 1) * 32767).astype('<i2').tobytes())
print('wrote', out, f'{DUR:.1f}s')
