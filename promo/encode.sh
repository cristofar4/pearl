#!/usr/bin/env bash
# Encode the PEARL film: master the mix to -14 LUFS (two-pass loudnorm) and encode H.264 + AAC.
# usage: promo/encode.sh <frames_dir> <mix.wav> <out.mp4>
set -euo pipefail
frames="$1"; mix="$2"; out="$3"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

# pass 1: measure
stats="$(ffmpeg -hide_banner -nostats -i "$mix" -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')"
val() { printf '%s' "$stats" | python3 -I -c "import json,sys; print(json.load(sys.stdin)['$1'])"; }
# pass 2: apply, linear, so the music keeps its dynamics
ffmpeg -hide_banner -loglevel error -y -i "$mix" \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(val input_i):measured_TP=$(val input_tp):measured_LRA=$(val input_lra):measured_thresh=$(val input_thresh):offset=$(val target_offset):linear=true,aresample=48000" \
  -c:a pcm_s16le "$tmp/master.wav"

ffmpeg -hide_banner -loglevel error -y -framerate 30 -i "$frames/%05d.png" -i "$tmp/master.wav" \
  -c:v libx264 -preset slow -crf 19 -tune grain -profile:v high -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 256k -movflags +faststart -shortest "$out"
echo "wrote $out"
