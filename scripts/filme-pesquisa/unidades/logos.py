#!/usr/bin/env python3
"""Logos para fundo escuro. As originais já têm fundo transparente, mas as letras verdes e cinza somem no escuro.
Cada bloco de uma cor só e pouco contraste vira claro; o brasão e a barra amarela ficam como são. Uso: python3 logos.py <pasta de saída>"""
import pathlib, sys
import numpy as np
from PIL import Image, ImageFilter
CLARO = (246, 244, 236); FUNDO = (5, 15, 10); AQUI = pathlib.Path(__file__).resolve().parents[1]
def lum(c): c = np.asarray(c) / 255; c = np.where(c <= .03928, c / 12.92, ((c + .055) / 1.055) ** 2.4); return c @ [.2126, .7152, .0722]
def clara(arq):
    a = np.array(Image.open(arq).convert('RGBA')); cheia = (a[..., 3] > 20).any(0); x = np.flatnonzero(np.diff(np.r_[0, cheia, 0])); a = a[:, x[0]:x[-1]]
    for i, j in ((x[k] - x[0], x[k + 1] - x[0]) for k in range(0, len(x), 2)):
        b = a[:, i:j]; q = b[b[..., 3] > 240][:, :3]; m = np.median(q, 0); igual = (np.abs(q - m).max(1) < 28).mean(); contraste = (lum(m) + .05) / (lum(FUNDO) + .05)
        muda = igual > .8 and contraste < 9; print(arq.name, (i, j), m.astype(int).tolist(), f'cor única {igual:.0%}', f'contraste {contraste:.1f}', '-> claro' if muda else '')
        if muda: b[..., :3] = CLARO
    return Image.fromarray(a)
if __name__ == '__main__':
    s = pathlib.Path(sys.argv[1]); s.mkdir(parents=True, exist_ok=True)
    L = {}
    for de, para in (('logoGoverno.png', 'logo-acre-claro.png'), ('logoSecr.png', 'logo-sema-claro.png')): L[para] = clara(AQUI / de); L[para].save(s / para, optimize=True)
    # as duas no alto, na faixa livre do vídeo, com sombra leve (junta.sh)
    t = Image.new('RGBA', (1500, 1200)); x = 190
    for i, h in zip(L.values(), (112, 66)): i = i.resize((round(i.width * h / i.height), h), Image.LANCZOS); t.paste(i, (x, 94 - h // 2), i); x += i.width + 46
    sombra = Image.new('RGBA', t.size, (5, 15, 10, 0)); sombra.putalpha(t.getchannel('A').filter(ImageFilter.GaussianBlur(9)).point(lambda v: v * 7 // 10)); Image.alpha_composite(sombra, t).save(s / 'logos-topo.png', optimize=True)
