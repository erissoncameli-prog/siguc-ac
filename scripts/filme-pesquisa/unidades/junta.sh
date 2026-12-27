#!/bin/sh
# junta.sh <lista de trechos> <som.wav> <saida.mp4> [qualidade, padrão 25]: 60 quadros viram 30 com rastro de movimento, cor em BT.709 e som
ffmpeg -v error -y -f concat -safe 0 -i "$1" -i "$2" -vf "tblend=all_mode=average,framestep=2,scale=in_color_matrix=bt601:in_range=tv:out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv" \
 -c:v libx264 -preset slow -crf "${4:-25}" -maxrate 3M -bufsize 6M -profile:v high -pix_fmt yuv420p -g 90 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -c:a aac -b:a 128k -movflags +faststart -shortest "$3"
