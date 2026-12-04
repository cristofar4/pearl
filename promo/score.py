"""PEARL film score: an elegant Afro-house groove and its sound design, synthesized from
scratch and locked to the picture.

100 BPM: a bar is 2.4 s, a 16th is 0.15 s, and every scene change lands on a downbeat.
It is built to carry on phone speakers too: the log-drum bass is saturated so its harmonics
are heard where the fundamental is not, and the chords, marimba and percussion live in the mids.
usage: python3 promo/score.py out.wav
"""
import sys
import wave

import numpy as np

SR = 48000
DUR = 36.0
N = int(SR * DUR)
BEAT = 0.6
S16 = BEAT / 4
GRID = 4.8          # first downbeat of the groove (the hero)
SWING = 0.016       # late 16ths, for the shuffle
rng = np.random.default_rng(11)


def bar(i):
    return GRID + i * 4 * BEAT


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


def bell_eq(x, fc, gain_db, octaves=1.0):
    """A broad peak or dip around fc."""
    n = x.shape[-1]
    X = np.fft.rfft(x, axis=-1)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = 10 ** (gain_db / 20 * np.exp(-0.5 * (np.log2(np.maximum(f, 1) / fc) / (octaves / 2)) ** 2))
    return np.fft.irfft(X * g, n, axis=-1)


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
    return np.where(k < peak, (k / peak) ** 2.2, np.exp(-(k - peak) / max(1e-3, (1 - peak) * fall)))


def release(t, dur, r):
    return np.where(t > dur, np.exp(-(t - dur) / r), 1.0)


# ---------------------------------------------------------------- oscillators

TAB = 4096
_p = np.arange(TAB) / TAB
SAW = sum(np.sin(2 * np.pi * k * _p) / k for k in range(1, 29)) * (2 / np.pi)


def osc(table, f, n, ph0=0.0):
    """Wavetable oscillator; f may be a constant or a per-sample array."""
    ph = (ph0 + np.cumsum(np.broadcast_to(np.asarray(f, float), (n,))) / SR) % 1.0
    i = ph * TAB
    i0 = i.astype(int)
    fr = i - i0
    return table[i0] * (1 - fr) + table[(i0 + 1) % TAB] * fr


# ---------------------------------------------------------------- instruments

def rhodes(m, dur, vel=0.8):
    """FM electric piano: a 1:1 body with a decaying index, and a bright 14:1 tine on the attack."""
    f = hz(m)
    n = int((dur + 1.0) * SR)
    t = tt(n)
    idx = (0.8 + 1.8 * vel) * np.exp(-t / 0.4) + 0.25
    body = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t))
    tine = np.sin(2 * np.pi * f * t + (0.5 + 1.5 * vel) * np.exp(-t / 0.012) * np.sin(2 * np.pi * 14 * f * t)) * np.exp(-t / 0.2)
    amp = np.exp(-t / (1.3 + 180 / f)) * release(t, dur, 0.12) * (1 - np.exp(-t / 0.002))
    s = filt(0.75 * body + 0.55 * tine, lo=150, order=1) * amp * vel
    trem = 0.5 + 0.5 * np.sin(2 * np.pi * 4.2 * t)
    return np.vstack([s * (1 - 0.3 * trem), s * (0.7 + 0.3 * trem)])


def strings(midis, dur, att=0.6, rel=1.2, cutoff=2400, seed=0, voices=5):
    """Supersaw ensemble: detuned, drifting saws spread across the stereo field."""
    n = int((dur + rel * 2.5) * SR)
    t = tt(n)
    r = np.random.default_rng(seed)
    out = np.zeros((2, n))
    cents = np.linspace(-13, 13, voices)
    for m in midis:
        for v, c in enumerate(cents):
            drift = 1 + 0.0015 * np.sin(2 * np.pi * (0.21 + 0.07 * v) * t + r.uniform(0, 6))
            x = osc(SAW, hz(m) * 2 ** (c / 1200) * drift, n, r.uniform())
            side = 0.5 + 0.4 * (1 if v % 2 else -1) * (abs(c) / 13)
            out[0] += x * (1 - side)
            out[1] += x * side
    out = filt(out, lo=220, hi=cutoff, order=2) / (len(midis) * voices) * 2.2
    e = np.minimum(1, t / att) ** 1.5 * release(t, dur, rel / 3)
    return out * e


def log_drum(m, dur=0.4, vel=1.0):
    """Amapiano log drum: a knocking downward bend, saturated so its harmonics carry."""
    f = hz(m)
    n = int((dur + 0.3) * SR)
    t = tt(n)
    fr = f * (1 + 0.55 * np.exp(-t / 0.011))
    ph = 2 * np.pi * np.cumsum(fr) / SR
    s = np.tanh(2.4 * (np.sin(ph) + 0.3 * np.sin(2 * ph)))
    knock = filt(noise(n) * np.exp(-t / 0.004), lo=500, hi=2600) * 0.25
    e = (1 - np.exp(-t / 0.0025)) * np.exp(-t / (0.16 + 0.3 * dur)) * release(t, dur, 0.05)
    return (s * e + knock * np.exp(-t / 0.01)) * vel


def kick(vel=1.0):
    n = int(0.42 * SR)
    t = tt(n)
    f = 47 + 130 * np.exp(-t / 0.026) + 50 * np.exp(-t / 0.003)
    s = np.tanh(1.7 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t / 0.21)
    knock = np.sin(2 * np.pi * 165 * t) * np.exp(-t / 0.028) * 0.28     # what a phone speaker hears
    click = filt(noise(n) * np.exp(-t / 0.0016), lo=2200, hi=9000) * 0.3
    return (s + knock + click) * vel


def snare(vel=1.0):
    n = int(0.35 * SR)
    t = tt(n)
    tone = (np.sin(2 * np.pi * 188 * t) + 0.5 * np.sin(2 * np.pi * 332 * t)) * np.exp(-t / 0.045) * 0.5
    nz = filt(noise(n), lo=1600, hi=9500) * np.exp(-t / 0.085)
    return (tone + 0.75 * nz) * vel


def clap(vel=1.0):
    n = int(0.6 * SR)
    t = tt(n)
    e = np.zeros(n)
    for d in (0, 0.009, 0.019, 0.03):
        e += np.where(t >= d, np.exp(-np.maximum(t - d, 0) / 0.0055), 0)
    e += np.where(t > 0.03, np.exp(-(t - 0.03) / 0.11), 0) * 0.5
    return filt(noise(n) * e, lo=1000, hi=6500) * 0.75 * vel


def rim(vel=1.0):
    n = int(0.12 * SR)
    t = tt(n)
    s = np.sin(2 * np.pi * 1650 * t) * np.exp(-t / 0.011) + 0.6 * np.sin(2 * np.pi * 810 * t) * np.exp(-t / 0.022)
    return (0.6 * s + filt(noise(n) * np.exp(-t / 0.0014), lo=3000) * 0.4) * vel


def shaker(vel=1.0, length=0.085):
    n = int((length + 0.03) * SR)
    t = tt(n)
    e = (1 - np.exp(-t / 0.007)) * np.exp(-t / (length / 3))
    return filt(noise(n), lo=5200, hi=12500) * e * vel * 0.6


def hat(open_=False, vel=1.0):
    n = int((0.38 if open_ else 0.06) * SR)
    t = tt(n)
    return filt(noise(n), lo=7400) * np.exp(-t / (0.1 if open_ else 0.013)) * vel * 0.5


def conga(m, vel=1.0, slap=False):
    f = hz(m)
    n = int(0.42 * SR)
    t = tt(n)
    fr = f * (1 + 0.12 * np.exp(-t / 0.02))
    s = np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t / (0.08 if slap else 0.15))
    s += 0.3 * np.sin(2 * np.pi * 2.3 * f * t) * np.exp(-t / 0.035)
    hit = filt(noise(n) * np.exp(-t / 0.003), lo=1000, hi=6000) * (0.5 if slap else 0.18)
    return (s + hit) * vel


def marimba(m, vel=0.8, dur=1.4):
    """Tuned bars: a warm fundamental, the bright 4th partial and a short 10th, struck with a mallet."""
    f = hz(m)
    n = int(dur * SR)
    t = tt(n)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t / (0.55 * (440 / f) ** 0.35))
    s += 0.32 * np.sin(2 * np.pi * 3.98 * f * t) * np.exp(-t / 0.07)
    s += 0.1 * np.sin(2 * np.pi * 9.85 * f * t) * np.exp(-t / 0.018)
    mallet = filt(noise(n) * np.exp(-t / 0.0014), lo=900, hi=5000) * 0.07
    return (s + mallet) * (1 - np.exp(-t / 0.0007)) * vel


def pluck(m, dur=1.1, vel=1.0):
    f = hz(m)
    n = int(dur * SR)
    t = tt(n)
    s = np.zeros(n)
    for k in range(1, 12):
        if k * f > 16000:
            break
        s += np.sin(2 * np.pi * k * f * t) * np.exp(-t * (2.5 + k * 2.2)) / k
    return s * (1 - np.exp(-t / 0.001)) * vel


def bell(m, dur=3.0, idx=1.8, ratio=3.5, vel=1.0):
    f = hz(m)
    n = int(dur * SR)
    t = tt(n)
    I = idx * np.exp(-t / 0.22)
    s = np.sin(2 * np.pi * f * t + I * np.sin(2 * np.pi * f * ratio * t))
    s = s * np.exp(-t / 1.1) + 0.25 * np.sin(2 * np.pi * 2.01 * f * t) * np.exp(-t / 0.35)
    return s * (1 - np.exp(-t / 0.0015)) * vel


FORMANTS = {'oo': ((310, 1.0), (870, 0.45), (2250, 0.15)), 'ah': ((730, 1.0), (1100, 0.6), (2450, 0.25)),
            'eh': ((530, 1.0), (1850, 0.5), (2500, 0.3))}


def voice(m, dur, vowel='oo', vel=0.6, att=0.08):
    """A sung vowel: a breathy harmonic source with vibrato, shaped by three formants."""
    f = hz(m)
    n = int((dur + 0.4) * SR)
    t = tt(n)
    vib = 1 + 0.007 * np.sin(2 * np.pi * 5.3 * t) * np.minimum(1, t / 0.35)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    src = np.zeros(n)
    for k in range(1, int(5500 // f) + 1):
        src += np.sin(k * ph) / k ** 1.2
    src += noise(n) * 0.04
    X = np.fft.rfft(src)
    fr = np.fft.rfftfreq(n, 1 / SR)
    H = sum(a * np.exp(-0.5 * ((fr - fc) / (fc * 0.09)) ** 2) for fc, a in FORMANTS[vowel])
    s = np.fft.irfft(X * H, n)
    e = np.minimum(1, t / att) * release(t, dur, 0.12)
    return s * e * vel / np.max(np.abs(s) + 1e-9)


def boom(vel=1.0, dur=2.6):
    n = int(dur * SR)
    t = tt(n)
    f = 44 + 70 * np.exp(-t / 0.08)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.7)
    body = np.sin(2 * np.pi * 120 * t) * np.exp(-t / 0.09) * 0.35
    crack = filt(noise(n) * np.exp(-t / 0.05), hi=3200) * 0.6
    return (np.tanh(1.8 * s) * 0.85 + body + crack) * vel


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
    return (nz * 1.4 + tone) * k ** 2.6 * vel


def whoosh(dur, f0, f1, peak=0.7, vel=1.0, seed=2):
    nz = swept(dur, f0, f1, 0.7, seed)
    return nz * env_swell(len(nz), peak, 0.3) * 2.2 * vel


def puff(dur=1.6, vel=1.0, seed=3):
    nz = swept(dur, 4200, 700, 1.1, seed)
    t = tt(len(nz))
    return nz * (1 - np.exp(-t / 0.03)) * np.exp(-t / 0.45) * 2.0 * vel


def tick(vel=1.0):
    n = int(0.05 * SR)
    t = tt(n)
    return (np.sin(2 * np.pi * 2400 * t) * np.exp(-t / 0.004) + filt(noise(n), lo=3000) * np.exp(-t / 0.002) * 0.4) * vel


def reverse_swell(midis, dur, seed=0):
    """A chord played backwards: it breathes in toward the downbeat."""
    x = strings(midis, dur * 0.6, att=0.01, rel=dur * 0.5, cutoff=3500, seed=seed)[:, :int(dur * SR)]
    return x[:, ::-1] * np.linspace(0, 1, x.shape[1]) ** 1.5


def shimmer(at, bus, count=7, base=86, spread=0.45, vel=0.35, seed=5):
    r = np.random.default_rng(seed)
    pent = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
    for i in range(count):
        m = base + r.choice(pent)
        place(bus, bell(m, 1.6, idx=1.2, ratio=2.0, vel=vel * r.uniform(0.5, 1)), at + r.uniform(0, spread), pan=r.uniform(-0.7, 0.7))


# ---------------------------------------------------------------- space

def reverb_ir(dur=3.2, rt=2.4, seed=9):
    r = np.random.default_rng(seed)
    n = int(dur * SR)
    t = tt(n)
    ir = np.vstack([r.standard_normal(n), r.standard_normal(n)]) * np.exp(-6.9 * t / rt)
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
    return np.fft.irfft(np.fft.rfft(x, size, axis=1) * np.fft.rfft(ir, size, axis=1), size, axis=1)[:, :x.shape[1]]


def delay(x, secs, fb=0.4, taps=5, hi=4500):
    out = x.copy()
    cur = x
    for i in range(1, taps + 1):
        cur = filt(cur, hi=hi) * fb
        d = int(secs * i * SR)
        sh = np.zeros_like(x)
        if d < x.shape[1]:
            sh[:, d:] = cur[:, :x.shape[1] - d]
        out += sh[::-1] if i % 2 else sh     # ping-pong
    return out


def follow(e, attack, release_, step=48):
    out = np.zeros_like(e)
    a, r = np.exp(-step / (attack * SR)), np.exp(-step / (release_ * SR))
    v = 0.0
    for i in range(0, len(e), step):
        x = e[i:i + step].max()
        v = a * v + (1 - a) * x if x > v else r * v + (1 - r) * x
        out[i:i + step] = v
    return out


def compress(x, thresh, ratio, attack=0.01, release_=0.15):
    env = follow(np.abs(x).max(axis=0), attack, release_)
    g = np.where(env > thresh, (thresh / np.maximum(env, 1e-9)) ** (1 - 1 / ratio), 1.0)
    return x * g


# ---------------------------------------------------------------- the arrangement

keys_ = np.zeros((2, N))    # rhodes + strings + voice: sidechained to the kick
bass = np.zeros((2, N))     # log drum: sidechained harder
drums = np.zeros((2, N))
perc = np.zeros((2, N))     # shaker, rim, congas, hats
lead = np.zeros((2, N))     # marimba + plucks + bells, through the delay
sfx = np.zeros((2, N))
send = np.zeros((2, N))     # reverb send

CH = {   # rhodes voicings in the mids; the root goes to the bass
    'Bm9': [54, 57, 61, 62, 66], 'Gmaj9': [54, 57, 59, 62, 66], 'Dmaj9': [54, 57, 61, 64, 66],
    'A/C#': [52, 57, 59, 61, 64], 'Bm11': [54, 57, 59, 62, 64], 'Dadd6': [54, 57, 59, 62, 64, 66],
}
ROOT = {'Bm9': 47, 'Gmaj9': 43, 'Dmaj9': 50, 'A/C#': 49, 'Bm11': 47, 'Dadd6': 50}
FIFTH = {'Bm9': 54, 'Gmaj9': 50, 'Dmaj9': 45, 'A/C#': 52, 'Bm11': 54, 'Dadd6': 45}
prog = [  # (start, length, chord)
    (0.0, 2.25, 'Bm9'), (2.25, 2.55, 'Gmaj9'),
    (4.8, 2.4, 'Dmaj9'), (7.2, 2.4, 'A/C#'), (9.6, 2.4, 'Bm11'), (12.0, 2.4, 'Gmaj9'),
    (14.4, 2.4, 'Dmaj9'), (16.8, 2.4, 'A/C#'), (19.2, 2.4, 'Bm11'), (21.6, 2.4, 'Gmaj9'),
    (24.0, 2.4, 'Dmaj9'), (26.4, 2.4, 'A/C#'), (28.8, 2.4, 'Gmaj9'), (31.2, 4.8, 'Dadd6'),
]
BREAK = (21.6, 24.0)      # the breakdown before the drop
DROP = (24.0, 28.8)


def in_break(t):
    return BREAK[0] <= t < BREAK[1]


# strings under everything: dark in the intro, open in the drop, a long swell on the end card
for i, (st, ln, c) in enumerate(prog):
    cut = 1900 if st < 4.8 else (2400 if in_break(st) else (6500 if DROP[0] <= st < DROP[1] else (5200 if st >= 28.8 else 4200)))
    s = strings(CH[c] + [CH[c][0] - 12], ln + 0.1, att=1.8 if st == 0 else (1.0 if st >= 28.8 else 0.35), rel=2.8 if st >= 31 else 1.0, cutoff=cut, seed=i)
    place(keys_, s, st - 0.04, gain=0.4 if st >= 4.8 else 0.55)
    place(send, s, st - 0.04, gain=0.22)

# rhodes: syncopated comping from the hero on; held chords on the impacts and the end card
COMP = [(0, 0.5, 0.85), (3, 0.3, 0.6), (6, 0.45, 0.75), (10, 0.3, 0.6), (12, 0.65, 0.7)]
for st, ln, c in prog:
    if st < 4.8 or st >= 28.8:
        continue
    for step, d, v in COMP:
        tb = st + step * S16
        if in_break(st) and tb >= 22.8:
            continue
        for m in CH[c]:
            place(keys_, rhodes(m, d, v), tb + (0.004 * (m % 3)), gain=0.17)
for at, c, d in ((2.25, 'Gmaj9', 2.2), (28.8, 'Gmaj9', 2.3), (31.2, 'Dadd6', 4.2)):
    for m in CH[c]:
        place(keys_, rhodes(m, d, 0.9), at + 0.006 * (m % 4), gain=0.22)
        place(send, rhodes(m, d, 0.9), at, gain=0.08)

# the log drum: knocking with the kick, a fifth and an octave for the swing
LOGS = [(0, 'r', 0.5, 1.0), (6, 'r', 0.25, 0.75), (8, 'o', 0.3, 0.85), (11, 'f', 0.2, 0.7), (14, 'r', 0.3, 0.8)]
for st, ln, c in prog:
    if st < 4.8 or st >= 28.8:
        continue
    for step, kind, d, v in LOGS:
        tb = st + step * S16
        if in_break(st) and tb >= 22.8:
            continue
        if st < 9.6 and step in (11, 14):
            continue        # lighter under the first line of voice-over
        m = {'r': ROOT[c], 'o': ROOT[c] + 12, 'f': FIFTH[c]}[kind]
        place(bass, log_drum(m, d, v), tb)
place(bass, log_drum(ROOT['Gmaj9'], 1.6, 1.0), 28.8, gain=0.9)
place(bass, log_drum(ROOT['Dadd6'], 2.4, 0.8), 31.2, gain=0.8)

# drums
kicks = []
for b in range(10):
    st = bar(b)
    drop = DROP[0] <= st < DROP[1]
    if in_break(st):
        continue
    steps = (0, 4, 8, 12) if drop else ((0, 8, 14) if b >= 2 else (0, 8))
    for s in steps:
        tb = st + s * S16
        place(drums, kick(1.0 if s in (0, 8) else 0.8), tb, gain=0.62)
        kicks.append(tb)
    if b >= 2:
        for s in (4, 12):
            tb = st + s * S16
            place(drums, snare(0.75), tb, gain=0.46)
            place(drums, clap(0.9), tb + 0.004, gain=0.48, pan=0.06)
            place(send, clap(0.9), tb, gain=0.25)

# the breakdown: a rim roll that speeds up into the click, then the drop
roll = [22.2 + 1.2 * (1 - (1 - k) ** 1.6) for k in np.linspace(0, 1, 14, endpoint=False)]
for i, tb in enumerate(roll):
    if tb < 23.4:
        place(perc, rim(0.35 + 0.5 * i / len(roll)), tb, gain=0.4, pan=-0.2 + 0.4 * (i % 2))

# percussion: 16th shakers with swing, the clave on rim, congas from the collections on
CLAVE = (0, 3, 6, 10, 12)
CONGA = [(2, 64, False), (5, 57, False), (7, 64, True), (9, 57, False), (13, 53, False), (15, 64, True)]
for b in range(10):
    st = bar(b)
    for s in range(16):
        tb = st + s * S16 + (SWING if s % 2 else 0)
        if tb < 4.8 or (in_break(st) and tb >= 22.8):
            continue
        acc = 1.0 if s % 4 == 2 else (0.7 if s % 2 == 0 else 0.45)
        place(perc, shaker(acc), tb, gain=0.62, pan=0.3)
    if st >= 4.8 and not (in_break(st) and st >= 22.8):
        for s in CLAVE:
            tb = st + s * S16
            if not (in_break(st) and tb >= 22.8):
                place(perc, rim(0.7), tb, gain=0.34, pan=-0.3)
    if st >= 9.6 and not in_break(st):
        for s, m, slap in CONGA:
            place(perc, conga(m, 0.8 if slap else 0.65, slap), st + s * S16 + (SWING if s % 2 else 0), gain=0.34, pan=-0.45 + 0.9 * ((m - 53) / 11))
    if st >= 9.6 and not in_break(st):
        for s in (2, 6, 10, 14):
            place(perc, hat(open_=st >= DROP[0] and st < DROP[1], vel=0.6), st + s * S16, gain=0.46, pan=0.15)

# sidechain: the keys and bass breathe with the kick
side = np.zeros(N)
tN = tt(N)
for k in kicks:
    i = int(k * SR)
    seg_ = tN[:N - i]
    side[i:] = np.maximum(side[i:], np.exp(-seg_ / 0.15) * (1 - np.exp(-seg_ / 0.004)))
keys_ *= 1 - 0.35 * side
bass *= 1 - 0.5 * side

# the marimba hook: two bars that answer each other; held back under the first line of voice-over
HOOK = [[(0, 78), (3, 81), (6, 83), (8, 81), (10, 78), (12, 76), (14, 74)],
        [(0, 76), (3, 78), (6, 81), (10, 78), (12, 74), (14, 71)]]
ANSWER = [[(0, 83), (2, 81), (4, 78), (7, 81), (8, 83), (11, 86), (12, 83), (14, 81)],
          [(0, 78), (3, 76), (6, 74), (8, 76), (11, 78), (14, 73)]]
ORDER = {1: HOOK[0], 2: HOOK[0], 3: HOOK[1], 4: ANSWER[0], 5: ANSWER[1], 6: HOOK[0], 8: HOOK[0], 9: HOOK[1]}
for b, phrase in ORDER.items():
    st = bar(b)
    for s, m in phrase:
        tb = st + s * S16 + (SWING if s % 2 else 0)
        v = 0.75 if s % 4 == 0 else 0.6
        place(lead, marimba(m, v), tb, gain=0.4, pan=-0.15)
        if DROP[0] <= st < DROP[1]:
            place(lead, pluck(m + 12, 0.8, v * 0.6), tb, gain=0.24, pan=0.35)
        elif b >= 2:
            place(lead, pluck(m + 12, 0.6, v * 0.5), tb, gain=0.1, pan=0.4)
# a sung "ooh" answers in the studio, and lifts the drop
for at, m, d, vow in ((15.6, 74, 0.9, 'oo'), (16.5, 73, 0.5, 'oo'), (18.0, 76, 0.9, 'oo'), (18.6, 78, 0.5, 'ah'),
                      (24.0, 78, 1.1, 'ah'), (26.4, 76, 1.1, 'ah'), (27.6, 81, 0.9, 'oo')):
    place(keys_, voice(m, d, vow, 0.5), at, gain=0.26, pan=0.2)
    place(keys_, voice(m - 5, d, vow, 0.4), at + 0.01, gain=0.18, pan=-0.25)
    place(send, voice(m, d, vow, 0.5), at, gain=0.2)

# the opening drops, each with a tiny pitched plink as it appears
for i in range(6):
    place(lead, marimba(86 + [0, 4, 7, 11, 14, 16][i] - 12, 0.4, 1.0), 0.22 + i * 0.07, pan=-0.6 + i * 0.24, gain=0.5)
# the shade pearls land
for i in range(8):
    place(lead, marimba(88 - i * 2 - 12, 0.32, 0.7), 11.0 + i * 0.075 + 0.13, pan=-0.6 + i * 0.17, gain=0.45)
# the logo lands letter by letter
for i, m in enumerate([74, 78, 81, 83, 86]):
    place(lead, bell(m, 3.2, vel=0.45), 28.95 + i * 0.09 + 0.38, pan=-0.5 + i * 0.25, gain=0.8)
    place(lead, marimba(m, 0.5, 1.6), 28.95 + i * 0.09 + 0.38, pan=-0.5 + i * 0.25, gain=0.5)
# an end-card pulse: shaker and rim keep a heartbeat under the logo, then let go
for b in (10, 11):
    st = bar(b)
    for s in range(0, 16, 2):
        tb = st + s * S16
        fade = 1 - (tb - 28.8) / 5.2
        if tb > 28.9 and fade > 0:
            place(perc, shaker(0.7 if s % 4 == 2 else 0.45), tb, gain=0.34 * fade, pan=0.3)
    if st == bar(10):
        for s in (8, 14):
            place(perc, rim(0.5), st + s * S16, gain=0.25, pan=-0.25)

# ---------------------------------------------------------------- sound design

# opening: an airy swell, the impact as PEARL rises, the sparkle
place(sfx, riser(2.2, 200, 3500, 0.45, seed=21), 0.05)
place(sfx, reverse_swell(CH['Gmaj9'], 1.2, seed=3), 2.25 - 1.2, gain=0.5)
place(sfx, boom(1.0), 2.25, gain=0.8)
place(send, boom(0.5), 2.25, gain=0.35)
shimmer(2.27, sfx, count=6, base=84, spread=0.35, vel=0.25, seed=4)
place(sfx, bell(98, 2.4, idx=2.4, ratio=4.0, vel=0.42), 3.15, pan=0.45)
shimmer(3.16, sfx, count=5, base=93, spread=0.3, vel=0.2, seed=8)
# a rim roll builds into the hero, under the zoom through the P
for i, tb in enumerate([4.2 + 0.6 * (1 - (1 - k) ** 1.8) for k in np.linspace(0, 1, 10, endpoint=False)]):
    place(perc, rim(0.25 + 0.45 * i / 10), tb, gain=0.35, pan=0.2 - 0.4 * (i % 2))
place(sfx, riser(1.05, 400, 9000, 0.7, seed=22), 3.75)
place(sfx, whoosh(0.9, 2000, 300, 0.15, 0.6, seed=23), 4.75)
place(sfx, boom(0.45, 1.4), 4.8, gain=0.5)
# whip to the collections (left)
w = whoosh(0.6, 500, 5000, 0.55, 0.9, seed=24)
place(sfx, np.vstack([w * np.linspace(1, 0.3, len(w)), w * np.linspace(0.3, 1, len(w))]), 9.27)
place(sfx, reverse_swell(CH['Bm11'], 0.8, seed=5), 9.6 - 0.8, gain=0.35)
# iris into the studio
place(sfx, riser(0.6, 600, 7000, 0.5, seed=25), 13.85)
place(sfx, whoosh(0.8, 3000, 400, 0.2, 0.45, seed=26), 14.35)
# cards widen
place(sfx, whoosh(0.9, 900, 2500, 0.5, 0.35, seed=27), 16.85)
# whip down to the book card
place(sfx, whoosh(0.55, 4500, 600, 0.6, 0.85, seed=28), 18.88)
# powder bursts
place(sfx, puff(1.8, 0.7, seed=29), 20.03, pan=0.35)
place(send, puff(1.0, 0.3, seed=30), 20.03, gain=0.4)
# the cut-in before the click
place(sfx, thump(0.5), 21.6, gain=0.45)
# the click, the bloom, the drop
place(sfx, reverse_swell(CH['Dmaj9'], 0.9, seed=7), 23.44 - 0.9, gain=0.3)
place(sfx, tick(0.8), 23.43, pan=-0.3)
place(sfx, puff(1.2, 0.5, seed=31), 23.44, pan=0.3)
place(sfx, riser(0.6, 800, 9000, 0.75, seed=32), 23.42)
shimmer(23.6, sfx, count=8, base=88, spread=0.4, vel=0.2, seed=12)
place(sfx, boom(0.75, 1.8), 24.0, gain=0.7)
place(send, boom(0.4), 24.0, gain=0.3)
# SHOP / BOOK / GLOW: a chord stab on each word
for i, tw in enumerate((24.6, 25.2, 25.8)):
    place(sfx, clap(1.0), tw, gain=0.3, pan=-0.3 + i * 0.3)
    place(sfx, thump(0.5 + 0.1 * i), tw - 0.004, gain=0.45)
    for m in CH['Dmaj9'][1:]:
        place(lead, rhodes(m + 12, 0.25, 0.95), tw, gain=0.12, pan=-0.3 + i * 0.3)
# the camera punches in on these hits
for at, v in ((10.05, 0.85), (19.62, 0.85), (7.2, 0.5)):
    place(sfx, thump(v), at - 0.004, gain=0.5)
# zoom into the end card
place(sfx, riser(0.5, 500, 9000, 0.75, seed=33), 28.32)
place(sfx, whoosh(0.7, 1200, 6000, 0.7, 0.6, seed=34), 28.2)
place(sfx, boom(1.0, 3.2), 28.8, gain=0.8)
place(send, boom(0.6), 28.8, gain=0.4)
for i in range(5):
    place(sfx, whoosh(0.5, 3500, 700, 0.35, 0.16, seed=40 + i), 28.95 + i * 0.09, pan=-0.6 + i * 0.3)
place(sfx, bell(98, 3.0, idx=2.6, ratio=4.0, vel=0.45), 30.25, pan=0.35)
shimmer(30.26, sfx, count=9, base=91, spread=0.6, vel=0.2, seed=15)
place(lead, pluck(74, 1.4, 0.4), 31.62)
shimmer(33.18, sfx, count=4, base=96, spread=0.25, vel=0.15, seed=17)

# ---------------------------------------------------------------- mix

lead = delay(lead, BEAT * 0.75, fb=0.3, taps=4, hi=4200)
if len(sys.argv) > 2:   # optional: write each bus to a folder, for balancing
    import os
    os.makedirs(sys.argv[2], exist_ok=True)
    for name, bus in (('keys', keys_), ('bass', bass), ('drums', drums), ('perc', perc), ('lead', lead), ('sfx', sfx)):
        with wave.open(os.path.join(sys.argv[2], name + '.wav'), 'wb') as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((np.clip(bus.T / max(1, np.abs(bus).max()), -1, 1) * 32767).astype('<i2').tobytes())
send += lead * 0.4 + sfx * 0.22 + perc * 0.1
wet = convolve(send, reverb_ir())
drums = np.tanh(drums * 1.3) / 1.3                       # a little drive on the drum bus
bass = filt(bass, lo=34, order=3)
mix = keys_ * 0.95 + bass * 0.5 + drums * 0.85 + perc * 0.8 + lead * 0.75 + sfx * 0.75 + wet * 0.3
mix = filt(mix, lo=32, order=3)
mix = bell_eq(mix, 450, -3.0, 1.6)                       # clear the box, so the voice has room
mix = bell_eq(mix, 3500, 2.0, 1.6)                       # presence
mix = mix + filt(mix, lo=8000, order=1) * 0.45           # air
mix = compress(mix, 0.5, 2.0, 0.008, 0.18)              # glue
mix = np.tanh(mix * 1.15) / 1.15
fade_out = np.clip((DUR - 0.15 - tN) / 1.6, 0, 1) ** 1.5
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
