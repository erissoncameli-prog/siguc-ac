#!/usr/bin/env python3
"""Tempo do vídeo do Sigabio. Uso: python3 tempo.py <pasta de saída> [palavras.json]  → tempo.json
Sem a gravação, estima pelo tamanho da fala. Com ela (lista de {text, start, end}), usa o instante real de cada palavra e diz de onde cortar a voz.
O filme tem ALVO segundos: a folga que sobra vai para o respiro das cenas, e cada uma começa na batida da trilha (0,6 s)."""
import json, pathlib, re, sys, unicodedata
ALVO, BATIDA, RITMO = 240.0, .6, 13.4   # segundos, segundos, letras por segundo
AQUI = pathlib.Path(__file__).parent; R = json.load(open(AQUI / 'roteiro.json')); r = lambda v: round(v, 3)
def limpa(s): return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', s.lower()).encode('ascii', 'ignore').decode())
def estima(fala):  # cada palavra com o seu instante, a partir de zero
    t, l = 0.0, []
    for k, pedaco in enumerate(q.strip() for q in fala.split('|')):
        for w in pedaco.split():
            d = (len(w) + 1) / RITMO; l.append([w, t, t + d - .03, k]); t += d + (.34 if w[-1] in '.?!' else .17 if w[-1] in ',:' else 0)
    return l
def real(cenas, palavras):  # alinha a gravação com o texto, palavra por palavra, e para se não bater
    fila, dentro = [], False
    for w in palavras:
        x = w['text'].strip()
        if x.startswith('['): dentro = True
        if x and not dentro and limpa(x): fila.append((limpa(x), w['start'], w['end']))
        if x.endswith(']'): dentro = False
    i, saida = 0, []
    for q in cenas:
        l = []
        for k, pedaco in enumerate(q['fala'].split('|')):
            for w in pedaco.split():
                alvo, junto, a = limpa(w), '', None
                while junto != alvo:
                    if i >= len(fila) or not alvo.startswith(junto + fila[i][0]): sys.exit(f"a voz não bate com o texto em {q['n']}: {w!r} × {fila[i][0] if i < len(fila) else 'fim'}")
                    a = fila[i][1] if a is None else a; junto += fila[i][0]; b = fila[i][2]; i += 1
                l.append([w, a, b, k])
        saida.append(l)
    return saida
def monta(saida, palavras=None):
    C = R['cenas']; falas = real(C, palavras) if palavras else [estima(q['fala']) for q in C]
    dur = [l[-1][2] - l[0][1] for l in falas]; pede = [q['antes'] + d + q['depois'] for q, d in zip(C, dur)]; sobra = ALVO - R['fim_marca'] - sum(pede); peso = [q['depois'] for q in C]
    if sobra < 0: print(f'ATENÇÃO: a fala passa do alvo em {-sobra:.1f} s')
    c, cenas, voz, leg = 0.0, [], [], []
    for q, l, p, k in zip(C, falas, pede, peso):
        f = round((c + p + max(0, sobra) * k / sum(peso)) / BATIDA) * BATIDA; folga = f - c - p; ini = c + q['antes'] + folga * .28; d = ini - l[0][1]
        pal = [[w, r(a + d), r(b + d), n] for w, a, b, n in l]; cenas.append({'n': q['n'], 'titulo': q['titulo'], 'c': r(c), 'f': r(f), 'palavras': pal}); voz.append([r(l[0][1]), r(l[-1][2]), r(ini)])
        for n, txt in enumerate(x.strip() for x in q['fala'].split('|')): w = [x for x in pal if x[3] == n]; leg.append([r(w[0][1] - .06), r(w[-1][2] + .22), txt])
        c = f
    for x, y in zip(leg, leg[1:]): x[1] = min(x[1], y[0])
    T = {'cenas': cenas, 'voz': voz, 'leg': leg, 'marca': r(c), 'dur': r(c + R['fim_marca']), 'real': bool(palavras)}; pathlib.Path(saida).mkdir(parents=True, exist_ok=True); pathlib.Path(saida, 'tempo.json').write_text(json.dumps(T, ensure_ascii=False)); return T
if __name__ == '__main__':
    T = monta(sys.argv[1], json.load(open(sys.argv[2])) if len(sys.argv) > 2 else None); m = lambda s: f'{int(s // 60)}:{int(s % 60):02d}'
    for q in T['cenas']: print(f"{q['titulo']:24} {m(q['c'])} a {m(q['f'])}  {q['f'] - q['c']:5.1f} s, fala {q['palavras'][-1][2] - q['palavras'][0][1]:4.1f} s")
    print('marca', m(T['marca']), 'total', m(T['dur']), '|', sum(len(q['palavras']) for q in T['cenas']), 'palavras,', sum(len(q['fala'].replace(' |', '')) for q in R['cenas']), 'letras')
