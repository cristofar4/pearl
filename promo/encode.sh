#!/usr/bin/env bash
# Encode the PEARL film: master the mix to -14 LUFS (two-pass loudnorm), grade the picture
# (bloom, halation, filmic curve) and encode H.264 + AAC.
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

# the look: a tight bloom on the highlights, a wide warm halation, a soft filmic curve, warm highlights
look="format=gbrp,split=3[base][h1][h2];\
[h1]colorlevels=rimin=0.58:gimin=0.58:bimin=0.58,gblur=sigma=14[b1];\
[h2]colorlevels=rimin=0.45:gimin=0.45:bimin=0.45,scale=480:270,gblur=sigma=16,scale=1920:1080:flags=bicubic,colorchannelmixer=rr=1:gg=0.6:bb=0.4[b2];\
[base][b1]blend=all_mode=screen:all_opacity=0.3[x];[x][b2]blend=all_mode=screen:all_opacity=0.22[y];\
[y]curves=master='0/0.01 0.3/0.29 0.7/0.72 1/0.98',colorbalance=rh=0.015:gh=0.004:bh=-0.015:pl=1,format=yuv420p[v]"

ffmpeg -hide_banner -loglevel error -y -framerate 30 -i "$frames/%05d.png" -i "$tmp/master.wav" \
  -filter_complex "[0:v]$look" -map "[v]" -map 1:a \
  -c:v libx264 -preset slow -crf 19 -tune grain -profile:v high -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 256k -movflags +faststart -shortest "$out"
echo "wrote $out"
