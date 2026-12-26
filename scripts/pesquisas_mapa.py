#!/usr/bin/env python3
"""Mapa da página Pesquisas nas UCs do Acre: contorno do estado e UCs estaduais, já em coordenadas de tela.
Gera data/pesquisas/mapa.json a partir de data/acre_estado.geojson e data/uc_acre.geojson (precisa de shapely).
Mudou o limite de uma UC, ou entrou UC nova: rodar de novo. A chave é o nome da UC no cadastro."""
import json, math
from shapely.geometry import shape

NOMES = {'Antimary': 'Floresta Estadual do Antimary', 'Igarapé São Francisco': 'APA Igarapé São Francisco', 'Lago do Amapá': 'APA Lago do Amapá',
         'Chandless': 'Parque Estadual Chandless', 'Mogno': 'Floresta Estadual do Mogno', 'Rio Gregório': 'Floresta Estadual do Rio Gregório',
         'Rio Liberdade': 'Floresta Estadual do Rio Liberdade', 'Japiim-Pentecoste': 'ARIE Japiim-Pentecoste', 'Aﬂuente do Complexo do Seringal Jurupari': 'Floresta Estadual do Afluente'}
LARGURA = 760
g = json.load(open('data/acre_estado.geojson'))
acre = shape((g['features'][0] if 'features' in g else g).get('geometry', g))
x0, y0, x1, y1 = acre.bounds
kx = math.cos(math.radians((y0 + y1) / 2)); s = LARGURA / ((x1 - x0) * kx)
ponto = lambda x, y: (round((x - x0) * kx * s, 1), round((y1 - y) * s, 1))

def caminho(geo, tolerancia):
    geo = geo.simplify(tolerancia)
    return ''.join('M' + 'L'.join('%s %s' % ponto(x, y) for x, y in p.exterior.coords) + 'Z' for p in getattr(geo, 'geoms', [geo]) if p.area > 1e-4)

ucs = {}
for f in json.load(open('data/uc_acre.geojson'))['features']:
    if f['properties']['esfera'] != 'estadual': continue
    geo = shape(f['geometry']); x, y = ponto(geo.centroid.x, geo.centroid.y)
    ucs[NOMES[f['properties']['nome']]] = {'d': caminho(geo, .004), 'x': x, 'y': y}
json.dump({'altura': round((y1 - y0) * s), 'acre': caminho(acre, .012), 'ucs': ucs}, open('data/pesquisas/mapa.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(ucs), 'UCs')
