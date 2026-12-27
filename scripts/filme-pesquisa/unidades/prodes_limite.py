#!/usr/bin/env python3
"""Desmatamento do INPE (PRODES) dentro de um limite que não está no banco. Mesma conta do sistema: até 2007 + resíduo + ano a ano, cortando cada
polígono no limite. No limite do mapa da Floresta do Rio Liberdade dá os 4.161,1 ha do banco. Uso: python3 prodes_limite.py <limite.geojson>"""
import json, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pyproj import Geod
from shapely import make_valid
from shapely.geometry import shape
G = Geod(ellps='GRS80'); CAMADAS = {'accumulated_deforestation_2007_biome': 'até 2007', 'residual_biome': 'resíduo', 'yearly_deforestation_biome': None}
def ha(s): return sum(abs(G.geometry_area_perimeter(p)[0]) for p in getattr(s, 'geoms', [s]) if p.geom_type in ('Polygon', 'MultiPolygon')) / 1e4
def baixa(camada, caixa):
    o = []
    while True:
        q = dict(service='WFS', version='1.1.0', request='GetFeature', typeName='prodes-amazon-nb:' + camada, outputFormat='application/json', srsName='EPSG:4674', bbox=','.join(map(str, caixa)) + ',EPSG:4674', maxFeatures=2000, startIndex=len(o), sortBy='uuid')
        for k in range(4):
            try:
                with urllib.request.urlopen('https://terrabrasilis.dpi.inpe.br/geoserver/wfs?' + urllib.parse.urlencode(q), timeout=60) as r: j = json.loads(r.read()); break
            except OSError:
                if k == 3: raise
                time.sleep(3)
        o += j['features']
        if len(j['features']) < 2000: break
    assert len({f['properties']['uuid'] for f in o}) == len(o) == j['totalFeatures'], f'{camada}: veio incompleta'
    return o
if __name__ == '__main__':
    j = json.load(open(sys.argv[1])); u = make_valid(shape(j.get('geometry', j))); t = {}
    with ThreadPoolExecutor(3) as ex: r = dict(zip(CAMADAS, ex.map(lambda c: baixa(c, u.bounds), CAMADAS)))
    for c, fs in r.items():
        for f in fs: k = CAMADAS[c] or f['properties']['year']; t[k] = t.get(k, 0) + ha(make_valid(shape(f['geometry'])).intersection(u))
    for k in sorted(t, key=str): print(f'{k}: {t[k]:.1f} ha')
    print(f'área medida {ha(u):.1f} ha | desmatada {sum(t.values()):.1f} ha')
