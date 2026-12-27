#!/usr/bin/env python3
"""Tempo do vídeo do CAR: põe a voz (uma tomada só) cena por cena e calcula tudo o mais. Uso: python3 tempo.py <pasta de saída> → completa.json e curta.json
Cada cena começa numa batida da trilha (0,6 s, 100 por minuto); a trilha só salta em compasso cheio (2,4 s)."""
import json, math, pathlib, sys
# cena → pedaços da voz [começo, fim] no arquivo original e a folga antes de cada um depois do primeiro
VOZ = {
 'abertura': [(0.02, 9.45)],
 'alertas': [(9.8, 18.02), (18.02, 22.12, 0.22)],
 'prodes': [(22.26, 30.03)],
 'focos': [(30.05, 40.0)],
 'car': [(40.12, 51.13)],
 'cruza': [(149.3, 158.08)],
 'onde': [(51.15, 60.27), (60.27, 67.53, 0.52)],
 'cancelados': [(67.55, 78.1)],
 'validos': [(78.12, 84.62), (84.62, 88.23, 0.14), (88.23, 91.95, 0.22)],
 'todoDia': [(91.99, 97.54), (97.54, 98.66, 0.25), (98.66, 99.97, 0.28), (99.97, 101.15, 0.13)],
 'perguntas': [(101.32, 103.78), (103.78, 105.67, 0.28), (105.67, 106.71, 0.38), (106.71, 109.39, 0.38), (109.39, 110.73, 0.28), (110.73, 112.26, 0.28), (112.26, 113.48, 0.3), (113.48, 115.05, 0.36)],
 'repete': [(115.07, 121.75), (121.75, 126.98, 0.34)],
 'providencia': [(127.0, 130.89), (130.89, 133.3, 0.47), (133.3, 135.54, 0.47), (135.54, 139.45, 0.49)],
 'fecho': [(140.2, 148.13)] }
LEG = [[.2, 3.05, 'Nove unidades de conservação estaduais.'], [3.28, 6.15, 'Um milhão e 400 mil hectares.'], [6.33, 9.45, 'Como a Secretaria do Meio Ambiente vigia tudo isso?'], [9.97, 10.7, 'Do alto.'], [10.95, 14.4, 'Os satélites do INPE apontam os sinais de desmatamento,'], [14.44, 17.9, 'e o sistema mostra em qual unidade cada um está.'], [18.14, 22.1, 'Nos últimos 12 meses, foram 85 alertas.'],
 [22.3, 25.15, 'Em 2025, último ano medido,'], [25.2, 30.0, 'o desmatamento ficou em menos da metade do pico de 2022.'], [30.15, 32.7, 'Os focos de calor chegam todo dia.'], [32.87, 37.44, 'Na temporada de 2025, foram 763.'], [37.48, 39.97, 'É o menor número em oito anos.'], [40.16, 42.08, 'O satélite mostra onde.'], [42.23, 44.57, 'Quem declarou aquela terra está no CAR,'], [44.6, 46.5, 'o Cadastro Ambiental Rural.'], [46.64, 48.7, 'É o próprio declarante que preenche.'], [48.8, 51.1, 'E o CAR não é título de terra.'],
 [51.2, 55.68, 'Nas duas APAs e em Japiim-Pentecoste, o CAR é permitido.'], [55.84, 60.24, 'Ali, a pergunta é se o uso respeita as regras da unidade.'], [60.32, 65.25, 'No Parque Chandless e nas cinco florestas estaduais, a terra é pública.'], [65.4, 67.5, 'Imóvel particular não cabe.'], [67.6, 70.17, 'Mesmo assim, os cadastros chegaram.'], [70.24, 73.45, 'Mais de 1.300 já foram cancelados.'], [73.52, 78.08, 'Só na Floresta do Afluente, eles cobriam 97% da área.'],
 [78.15, 81.88, 'E 76 imóveis particulares continuam válidos,'], [81.92, 84.6, 'com a maior parte dentro de área pública.'], [84.9, 88.24, 'Todos foram inscritos depois que a unidade já existia.'], [88.32, 91.93, '75 deles, de 2025 para cá.'], [92.06, 95.72, 'Por isso o sistema consulta o cadastro nacional todo dia,'], [95.76, 97.54, 'e compara com o dia anterior.'], [97.73, 98.66, 'Entrou um novo?'], [98.72, 99.9, 'Mudou o desenho?'], [100.0, 101.1, 'Foi cancelado?'],
 [101.39, 103.77, 'Depois, examina cada imóvel.'], [103.83, 105.68, 'Quanto está dentro da unidade?'], [105.75, 106.7, 'Em qual zona?'], [106.79, 109.38, 'Houve desmatamento depois de 2008?'], [109.44, 110.7, 'Tinha autorização?'], [110.79, 112.28, 'Teve foco de calor?'], [112.45, 113.4, 'Está embargado?'], [113.59, 115.04, 'Sobrepõe o vizinho?'], [115.12, 117.56, 'E mostra o que passa despercebido:'], [117.6, 121.79, 'o cadastro cancelado que pode ter voltado com outro número.'], [121.9, 126.97, 'Dos 76, 29 têm quase o mesmo desenho de um cancelado.'],
 [127.03, 130.88, 'Cada caso recebe uma prioridade, com o motivo escrito.'], [130.95, 133.28, 'O gestor da unidade é avisado.'], [133.36, 135.6, 'O sistema prepara o pedido ao IMAC,'], [135.64, 139.4, 'e depois confere, no cadastro nacional, se ele foi atendido.'], [140.25, 142.8, 'Satélite e cadastro no mesmo mapa.'], [143.12, 145.28, 'É assim que a Secretaria do Meio Ambiente'], [145.36, 148.12, 'cuida das unidades de conservação estaduais.'],
 [149.5, 151.22, 'Cruzando o satélite com o CAR,'], [151.24, 153.35, 'o Cadastro Ambiental Rural.'], [153.5, 155.6, 'É o próprio declarante que preenche.'], [155.68, 158.07, 'E o CAR não é título de terra.']]
# trecho da trilha em cada parte (segundo da trilha, múltiplo de 2,4): a subida chega ao tema na 2ª cena; depois calma, passo firme, calma, auge e final
VERSOES = {
 'completa': (['abertura', 'alertas', 'prodes', 'focos', 'car', 'onde', 'cancelados', 'validos', 'todoDia', 'perguntas', 'repete', 'providencia', 'fecho'], {'cancelados': 88.8, 'todoDia': 45.6, 'repete': 76.8, 'providencia': 115.2}, True),
 'curta': (['abertura', 'cruza', 'onde', 'cancelados', 'validos', 'repete', 'providencia', 'fecho'], {'cancelados': 88.8, 'repete': 76.8, 'providencia': 115.2}, False) }
r = lambda v: round(v, 3)
def versao(nomes, saltos, assina):
    c, cenas, voz = 0.0, [], []
    for n in nomes:
        t = c + (.32 if n == 'abertura' else .45)
        for k, (a, b, *g) in enumerate(VOZ[n]): t += g[0] if g else 0; voz.append([a, b, r(t)]); t += b - a
        f = math.ceil((t + (.5 if n != 'fecho' else 1.0)) / .6 - 1e-6) * .6; cenas.append({'n': n, 'c': r(c), 'f': r(f)}); c = f
    ini = {q['n']: q['c'] for q in cenas}; t0 = ini[nomes[1]]; tr = [[0, r(24 - t0)]]
    for n, m in saltos.items(): a, b = tr[-1]; k = round((ini[n] - a - (0 if len(tr) > 1 else t0 % 2.4)) / 2.4); tr.append([r(a + (0 if len(tr) > 1 else t0 % 2.4) + k * 2.4), m])
    marca = c if assina else None; dur = c + 6.0 if assina else c + .6
    P = lambda s: min(voz, key=lambda q: max(q[0] - s, s - q[1], 0)); onde = lambda s: P(s)[2] + s - P(s)[0]; leg = [[onde(a) - .06, onde(b) + .16, s] for a, b, s in LEG if any(q[0] - .05 <= a and b <= q[1] + .15 for q in voz)]; leg.sort()
    for x, y in zip(leg, leg[1:]): x[1] = min(x[1], y[0])
    return {'cenas': cenas, 'voz': voz, 'trilha': tr, 'marca': marca and r(marca), 'dur': r(dur), 'leg': [[r(a), r(b), s] for a, b, s in leg]}
for n, v in VERSOES.items(): d = versao(*v); pathlib.Path(sys.argv[1], n + '.json').write_text(json.dumps(d, ensure_ascii=False)); print(n, d['dur'], d['trilha'], [(q['n'], q['c']) for q in d['cenas']], len(d['leg']))
