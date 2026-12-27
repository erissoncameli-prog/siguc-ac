#!/usr/bin/env python3
"""Legendas a partir do tempo das palavras. Uso: python3 legenda.py <palavras.json> <saida.srt> [começo:fim=deslocamento ...]"""
import sys, json, re
QUEBRA = ('das unidades de conservação', 'e para quem quer', 'e a Lei Geral')  # frases longas: a legenda troca antes destas palavras
def monta(w, maxc=84, quebras=QUEBRA):
    bl, at = [], []
    seq = lambda i, f: [y[0] for y in w[i:i + len(f.split())]] == f.split()
    for i, x in enumerate(w):
        at.append(x); n = w[i + 1] if i + 1 < len(w) else None; txt = ' '.join(y[0] for y in at); fim = x[0][-1] in '.?!:' ; virg = x[0][-1] in ',;'
        pausa = n and n[1] - x[2] > .55
        if not n or fim or pausa or any(seq(i + 1, f) for f in quebras) or (virg and len(txt) > 34 and (n and len(txt) + 24 > 60)) or len(txt) + len(n[0]) + 1 > maxc: bl.append(at); at = []
    # frase curtinha junta com a vizinha quando cabe e não há pausa
    r = []
    for b in bl:
        if r and len(' '.join(y[0] for y in r[-1] + b)) <= 62 and b[0][1] - r[-1][-1][2] < .5 and len(' '.join(y[0] for y in b)) < 24: r[-1] = r[-1] + b
        else: r.append(b)
    return r
def quebra(t, maxl=42):
    if len(t) <= (42 if maxl > 40 else 30): return t
    p = t.split(' '); c = [(abs(len(' '.join(p[:i])) - len(' '.join(p[i:]))) - (9 if p[i - 1][-1] in ',.:;' else 0) + (7 if p[i - 1].lower() in ('a','o','de','da','do','das','dos','e','em','na','no','que','os','as','um','uma','ao','para','com','por','sem','nas','nos','cada','sua','seu') else 0), i) for i in range(1, len(p)) if max(len(' '.join(p[:i])), len(' '.join(p[i:]))) <= maxl]
    i = min(c)[1] if c else len(p) // 2; return ' '.join(p[:i]) + '\n' + ' '.join(p[i:])
def srt(bl, maxl=42):
    f = lambda s: '%02d:%02d:%02d,%03d' % (s // 3600, s % 3600 // 60, s % 60, round(s % 1 * 1000) % 1000); o = []
    for i, b in enumerate(bl): a = b[0][1] - .06; z = b[-1][2] + .35; n = bl[i + 1][0][1] - .1 if i + 1 < len(bl) else 1e9; z = min(max(z, a + 1.1), n); o.append(f"{i + 1}\n{f(a)} --> {f(z)}\n{quebra(' '.join(y[0] for y in b), maxl)}\n")
    return '\n'.join(o)
def recorta(w, cortes): # palavras no tempo da versão curta
    o, s = [], 0.0
    for a, b in cortes:
        q = [[x[0], x[1] - a + s, x[2] - a + s] for x in w if a - .05 <= x[1] < b - .1]; s += b - a
        if q: q[-1][0] = q[-1][0].rstrip(',:') + ('' if q[-1][0][-1] in '.?!' else '.'); o.append(q)
    return o
if __name__ == '__main__':
    w = json.load(open(sys.argv[1])); curta = len(sys.argv) > 3
    bl = [b for q in recorta(w, json.load(open(sys.argv[3]))['cortes']) for b in monta(q, 62, QUEBRA + ('abre a nova',))] if curta else monta(w); open(sys.argv[2], 'w').write(srt(bl, 34 if curta else 42)); print(srt(bl, 34 if curta else 42))
