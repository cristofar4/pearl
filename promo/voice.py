"""Synthesize the voice-over: one WAV per line of voiceover.json, with Kokoro-82M (ONNX).

usage: python promo/voice.py voiceover.json model.onnx voices_dir out_dir
  model.onnx  Kokoro-82M v1.0 ONNX export
  voices_dir  the voice style tables, <name>.bin (raw float32, 510 x 256), as published with v1.0
needs: pip install onnxruntime kokoro-onnx

Each line can set its own "speed"; otherwise the script's top-level "speed" is used.
Writes <id>.wav (24 kHz, 16-bit mono) for promo/mix.py, and prints each line's length
so it can be checked against the cut.
"""
import json
import os
import sys
import tempfile
import wave

import numpy as np
from kokoro_onnx import Kokoro


def main():
    script_path, model, voices_dir, out = sys.argv[1:5]
    script = json.load(open(script_path))
    os.makedirs(out, exist_ok=True)
    name = script['voice']
    table = np.fromfile(os.path.join(voices_dir, name + '.bin'), dtype='<f4').reshape(-1, 1, 256)
    with tempfile.TemporaryDirectory() as tmp:
        voices = os.path.join(tmp, 'voices.npz')
        np.savez(voices, **{name: table})
        tts = Kokoro(model, voices)
        lines = script['lines']
        for i, line in enumerate(lines):
            audio, sr = tts.create(line['text'], voice=name, speed=line.get('speed', script.get('speed', 1.0)), lang=script.get('lang', 'en-us'))
            # a 6 ms fade at each end, so the edit points never click
            f = min(len(audio) // 2, int(0.006 * sr))
            ramp = np.linspace(0, 1, f, endpoint=False)
            audio[:f] *= ramp
            audio[len(audio) - f:] *= ramp[::-1]
            with wave.open(os.path.join(out, line['id'] + '.wav'), 'wb') as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(sr)
                w.writeframes((np.clip(audio, -1, 1) * 32767).astype('<i2').tobytes())
            end = line['at'] + len(audio) / sr
            room = lines[i + 1]['at'] - end if i + 1 < len(lines) else None
            print(f"{line['id']:<12} {len(audio) / sr:5.2f}s  {line['at']:6.2f} -> {end:6.2f}" + (f"  ({room:+.2f}s to next)" if room is not None else ''))


if __name__ == '__main__':
    main()
