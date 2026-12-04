"""Mix the voice-over onto the score: each line placed on its cue, lightly treated,
with the music ducking under the voice.

usage: python3 promo/mix.py score.wav voiceover.json vo_dir out.wav
vo_dir holds one WAV per line, named <id>.wav (any sample rate, mono or stereo).
Lines with no WAV are skipped, so the score alone mixes cleanly too.
"""
import json
import os
import sys
import wave

import numpy as np

SR = 48000


def read(path):
    with wave.open(path) as w:
        sr, ch, sw = w.getframerate(), w.getnchannels(), w.getsampwidth()
        raw = w.readframes(w.getnframes())
    if sw != 2:
        raise SystemExit(f'{path}: expected 16-bit PCM')
    x = np.frombuffer(raw, '<i2').astype(np.float64).reshape(-1, ch).T / 32768
    if sr != SR:  # band-limited resample in the frequency domain
        n = x.shape[1]
        m = int(round(n * SR / sr))
        X = np.fft.rfft(x, axis=1)
        Y = np.zeros((x.shape[0], m // 2 + 1), dtype=complex)
        k = min(X.shape[1], Y.shape[1])
        Y[:, :k] = X[:, :k]
        x = np.fft.irfft(Y, m, axis=1) * (m / n)
    return x


def filt(x, lo=None, hi=None, order=2):
    n = x.shape[-1]
    X = np.fft.rfft(x, axis=-1)
    f = np.fft.rfftfreq(n, 1 / SR)
    H = np.ones_like(f)
    if hi:
        H /= np.sqrt(1 + (f / hi) ** (2 * order))
    if lo:
        H /= np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * order))
    return np.fft.irfft(X * H, n, axis=-1)


def presence(x):
    # gentle lift around 3-5 kHz and a little air, for clarity over the music
    n = x.shape[-1]
    X = np.fft.rfft(x, axis=-1)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = 1 + 0.35 * np.exp(-0.5 * (np.log2(np.maximum(f, 1) / 4000) / 0.6) ** 2) + 0.15 / (1 + (9000 / np.maximum(f, 1)) ** 4)
    return np.fft.irfft(X * g, n, axis=-1)


def level(x, target_rms=0.3):
    voiced = np.abs(x) > 0.02 * np.max(np.abs(x))
    r = np.sqrt(np.mean(x[voiced] ** 2)) if voiced.any() else 1
    return x * (target_rms / max(r, 1e-6))


def follow(e, attack, release):
    out = np.zeros_like(e)
    a, r = np.exp(-1 / (attack * SR)), np.exp(-1 / (release * SR))
    v = 0.0
    # block-wise to keep it quick: the envelope only needs ~1 ms resolution
    step = 48
    for i in range(0, len(e), step):
        x = e[i:i + step].max()
        v = a * v + (1 - a ** step) * x if x > v else r ** step * v + (1 - r ** step) * x
        out[i:i + step] = v
    return out


def main():
    score_path, script_path, vo_dir, out = sys.argv[1:5]
    music = read(score_path)
    if music.shape[0] == 1:
        music = np.vstack([music, music])
    n = music.shape[1]
    script = json.load(open(script_path))
    vo = np.zeros(n)
    placed = 0
    for line in script['lines']:
        p = os.path.join(vo_dir, line['id'] + '.wav')
        if not os.path.exists(p):
            continue
        x = read(p).mean(axis=0)
        x = presence(filt(x, lo=85, order=2))
        x = level(x) * 10 ** (line.get('gain', 0) / 20)   # optional per-line trim, in dB
        i = int(round(line['at'] * SR))
        k = min(len(x), n - i)
        vo[i:i + k] += x[:k]
        placed += 1
    if placed:
        # 2:1 compression on the voice's peaks, then duck the music under it,
        # by about 9 dB, so the voice sits well over the bed
        env = follow(np.abs(vo), 0.004, 0.12)
        gain = np.where(env > 0.36, (0.36 / np.maximum(env, 1e-9)) ** 0.5, 1.0)
        vo *= gain
        duck_env = follow((np.abs(vo) > 0.01).astype(float), 0.06, 0.35)
        music *= 1 - 0.66 * duck_env
        # a small, warm room on the voice
        r = np.random.default_rng(3)
        m = int(0.9 * SR)
        t = np.arange(m) / SR
        ir = r.standard_normal((2, m)) * np.exp(-6.9 * t / 0.7)
        ir = filt(ir, hi=5000)
        ir[:, :int(0.012 * SR)] = 0
        ir /= np.sqrt(np.sum(ir ** 2) / 2)
        size = 1 << (n + m - 1).bit_length()
        wet = np.fft.irfft(np.fft.rfft(vo, size)[None, :] * np.fft.rfft(ir, size, axis=1), size, axis=1)[:, :n]
        voice = np.vstack([vo, vo]) * 0.9 + wet * 0.07
    else:
        voice = np.zeros_like(music)
    mix = music * 0.82 + voice
    mix /= max(1.0, np.max(np.abs(mix)) / 0.95)
    with wave.open(out, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(mix.T, -1, 1) * 32767).astype('<i2').tobytes())
    print(f'wrote {out}: {placed} voice-over line(s) placed')


if __name__ == '__main__':
    main()
