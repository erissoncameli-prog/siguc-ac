#!/bin/sh
# junta.sh <projeto> <som.wav> <saida.mp4> [bitrate máximo, ex.: 6M]: emenda os trechos de <projeto>/tr (30 quadros por segundo), passa a cor para BT.709 e põe o som.
ls "$1"/tr/?????.mp4 | sed "s/.*/file '&'/" > "$1/lista.txt"; M=${4:-6M}
ffmpeg -v error -y -f concat -safe 0 -i "$1/lista.txt" -i "$2" -vf "scale=in_color_matrix=bt601:in_range=tv:out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv" -c:v libx264 -preset medium -crf 20 -maxrate $M -bufsize 12M -profile:v high -pix_fmt yuv420p -g 60 -r 30 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -c:a aac -b:a 192k -ar 48000 -movflags +faststart -shortest "$3"
