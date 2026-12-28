#!/bin/sh
# junta.sh <lista de trechos> <som.wav> <saida.mp4> [logos.png] [tempo.json]: 60 quadros viram 30 com rastro de movimento, cor em BT.709 e som. Acaba quando o som acaba.
# logos.png (python3 logos.py <pasta>) põe as logos no alto, até a assinatura final: é a versão para divulgar; a da página de entrada vai sem elas.
COR="scale=in_color_matrix=bt601:in_range=tv:out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv"
if [ -n "$4" ]; then
  M=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['marca']-.8)" "${5:-$(dirname "$0")/tempo.json}")
  set -- "$1" "$2" "$3" -framerate 30 -loop 1 -i "$4" -filter_complex "[0:v]tblend=all_mode=average,framestep=2[v];[2:v]format=yuva444p,fade=t=in:st=0.4:d=0.7:alpha=1,fade=t=out:st=$M:d=0.35:alpha=1[l];[v][l]overlay=shortest=1:format=yuv444,$COR[s]" -map "[s]" -map 1:a
else set -- "$1" "$2" "$3" -vf "tblend=all_mode=average,framestep=2,$COR"; fi
L=$1 S=$2 O=$3; shift 3
ffmpeg -v error -y -f concat -safe 0 -i "$L" -i "$S" "$@" -c:v libx264 -preset medium -crf 24 -maxrate 3M -bufsize 6M -profile:v high -pix_fmt yuv420p -g 90 -r 30 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -c:a aac -b:a 128k -movflags +faststart -shortest "$O"
