#!/usr/bin/env python3
"""Troca frases da narração sem gravar tudo de novo: cada frase nova entra no mesmo instante da antiga, e o resto da voz e o vídeo não mudam.
Uso: python3 emenda.py voz.mp3 nova.mp3 saida.wav  ini_antiga:fim_antiga=ini_nova:fim_nova:fala_antiga:fala_nova ...
ini/fim = silêncio antes e depois da frase; fala = quando a primeira palavra começa (é ela que fica no mesmo lugar)."""
import sys, subprocess
import numpy as np
R = 44100
def le(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ar', str(R), '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(np.float64)
def nivel(x): x = x[np.abs(x) > 10 ** (-40 / 20)]; return np.sqrt((x ** 2).mean())
def emenda(voz, nova, trocas):
    v = voz.copy(); b = int(.02 * R); rampa = np.linspace(0, 1, b)
    for ia, fa, inn, fn, pa, pn in trocas:
        i, f = int(ia * R), int(fa * R); y = nova[int(inn * R):int(fn * R)].copy(); y[:b] *= rampa; y[-b:] *= rampa[::-1]
        y *= nivel(voz[i:f]) / nivel(y); onde = int((pa - (pn - inn)) * R); sobra = max(0, -onde); onde = max(0, onde)
        if onde + len(y) - sobra > f + b: raise SystemExit(f'a frase nova passa {(onde + len(y) - sobra - f) / R:.2f} s do espaço da antiga')
        if i: v[i - b:i] *= rampa[::-1]
        v[i:f] = 0; v[f:f + b] *= rampa; v[onde:onde + len(y) - sobra] += y[sobra:]
    return v
if __name__ == '__main__':
    trocas = []
    for a in sys.argv[4:]: x, y = a.split('='); ia, fa = map(float, x.split(':')); inn, fn, pa, pn = map(float, y.split(':')); trocas.append((ia, fa, inn, fn, pa, pn))
    v = emenda(le(sys.argv[1]), le(sys.argv[2]), trocas)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'pcm_s24le', sys.argv[3]], input=v.astype(np.float32).tobytes(), check=True)
