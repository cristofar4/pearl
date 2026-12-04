# PEARL promo film

A 36-second, 1080p, 30 fps promo built as code. The picture is an HTML composition, and every frame is a pure function of time. It reuses the site's real WebGL pearl, nacre and silk shaders. The score and sound design are synthesized from scratch and locked to the cuts.

It is finished the way a camera would see it: real motion blur, punch-ins on the hits, and a graded, blooming image.

| Time | Scene |
| --- | --- |
| 0–4.8 s | Six liquid pearls spiral in and fuse. PEARL rises out of a gold thread, and the pearl runs along the thread to become the logo's sparkle. The camera then zooms through the stem of the P into the next scene. |
| 4.8–9.6 s | "More than makeup." The portrait pulls back into the hero layout, with depth-of-field pearls and satin silk. |
| 9.6–14.4 s | A whip pan with directional motion blur. "Luxury, in every shade": a camera move across the products, and eight shade pearls that drop in on springs. One pearl irises open into the studio. |
| 14.4–19.2 s | "A studio for every look." The look cards rise at three depths and the middle one widens, then a vertical whip. |
| 19.2–24 s | The booking card, with powder bursting off the brush. A pearl cursor clicks "Book Now" and the click blooms into light. |
| 24–28.8 s | The real site on a laptop and a phone, scrolling. SHOP · BOOK · GLOW land on the beat. |
| 28.8–36 s | The end card. The logo assembles over flowing silk, the sparkle flares, and "The Art of Beauty", "Book your session" and the live site's address appear. |

## Build it

```bash
python3 -m http.server 8765                                   # from the repo root
node promo/capture.js                                         # optional: refresh the site screens
node promo/render.js --out /tmp/pearl-frames --workers 3      # 1080 frames, motion-blurred
python3 promo/score.py /tmp/score.wav                         # music + sound design
python promo/voice.py promo/voiceover.json kokoro.onnx voices/ /tmp/vo   # voice-over, one WAV per line
python3 promo/mix.py /tmp/score.wav promo/voiceover.json /tmp/vo /tmp/mix.wav
promo/encode.sh /tmp/pearl-frames /tmp/mix.wav pearl-promo.mp4
```

Preview any moment in a browser with `promo/film.html?t=12.5`. For a quick draft render without motion blur, add `--samples 1`.

## Finishing

- **Motion blur.** Each frame is the average of 4 sub-frames spread across a 180-degree shutter, and 8 on the whips, the zoom-through and the impacts. They are blended in linear light, the way a sensor integrates light, so highlights streak instead of going grey. The grain is fixed per frame, so it stays crisp. On the whips, a directional blur fills the gaps between the sub-frames.
- **Camera.** The whole stage sits on a virtual camera. It punches in on every hit (the thread, the whip landings, the click, SHOP · BOOK · GLOW, the end card and the sparkle), aimed at the action, with a short shake and a little roll. It never shows past the edge of the frame. Each punch has a matching hit in the score.
- **Lens.** On the hardest hits and the fastest moves, a chromatic fringe splits red and blue toward the corners, then settles.
- **Grade.** In the encode: a tight bloom on the highlights, a wide warm halation, a soft filmic curve, and warm highlights.

## Voice-over

`voiceover.json` holds the script and each line's cue in seconds. A line can also set its own `speed` (SHOP · BOOK · GLOW are quicker, to fit the beat) and a `gain` trim in dB.

`voice.py` reads the script and speaks it with Kokoro-82M, an open-weight text-to-speech model. It runs locally on ONNX, using the warm `af_heart` voice. It needs `pip install onnxruntime kokoro-onnx`, the v1.0 ONNX model, and the voice's style table. It writes one WAV per line and prints where each line ends, so you can check it against the cut.

`mix.py` takes one WAV per line from a folder, named `<id>.wav`. It places each line on its cue, cleans and levels it, adds a small room sound, and ducks the music by about 9 dB, so the voice sits 6–9 dB over the bed. Lines without a WAV are skipped, so the film also mixes cleanly as music only.

The WAVs can also come from a voice artist's recording. Keep the `id` names, and the timing follows automatically.

The final mix is mastered to -14 LUFS with a true peak of -1.5 dB, which is the loudness that streaming and social platforms target.
