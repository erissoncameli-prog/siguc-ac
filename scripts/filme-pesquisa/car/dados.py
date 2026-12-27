#!/usr/bin/env python3
"""Dados do vídeo "O CAR nas unidades de conservação". Uso: python3 dados.py <ucs.json do satelite.py> <pasta de saída> [focos.txt: "lon lat,lon lat…"]
Baixa os desenhos públicos do SICAR e os alertas do INPE, conta, confere e grava car.json e numeros.json, em km do filme e SEM número de cadastro.
Conta de cadastro: toca a unidade em 0,01 ha ou mais; "dentro" = imóvel particular (IRU) com metade ou mais da área na unidade; terra pública = Parque e florestas (1 a 6).
Alerta: conta quando toca a unidade em 0,3 ha ou mais (o sistema conta pelo centro do desenho, por isso difere em um ou dois)."""
import json, pathlib, sys, urllib.parse, urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
AQUI = pathlib.Path(__file__).resolve(); sys.path[:0] = [str(AQUI.parents[2]), str(AQUI.parents[1] / 'unidades')]
import car_sicar_foto as sicar, satelite as sa
from pyproj import Geod, Transformer
from shapely import make_valid
from shapely.geometry import Point, shape
from shapely.ops import transform, unary_union
G = Geod(ellps='GRS80'); PARA = sa.pv.PARA.transform; VOLTA = Transformer.from_crs(sa.pv.CRS, 4326, always_xy=True).transform; PUBLICAS = range(1, 7)
ha = lambda s: sum(abs(G.geometry_area_perimeter(p)[0]) for p in getattr(s, 'geoms', [s]) if p.geom_type in ('Polygon', 'MultiPolygon')) / 1e4
# medidos em 27/12/2026: prodes_uc_ano e focos_uc_mes (temporada, FIRMS), com o Rio Liberdade refeito no limite do decreto
PRODES = {2018: 1615, 2019: 1665, 2020: 2082, 2021: 2202, 2022: 4167, 2023: 1413, 2024: 2122, 2025: 1761}
FOCOS = {2018: 1019, 2019: 902, 2020: 1231, 2021: 1251, 2022: 2057, 2023: 1307, 2024: 2252, 2025: 763}
def deter(desde):
    o = []
    while True:
        q = dict(service='WFS', version='2.0.0', request='GetFeature', typeNames='deter-amz:deter_amz', outputFormat='application/json', srsName='EPSG:4674', count=2000, startIndex=len(o), sortBy='view_date', CQL_FILTER=f"uf='AC' AND view_date>='{desde}' AND classname LIKE 'DESMATAMENTO%'")
        with urllib.request.urlopen('https://terrabrasilis.dpi.inpe.br/geoserver/wfs?' + urllib.parse.urlencode(q), timeout=60) as r: j = json.loads(r.read())
        o += j['features']
        if len(j['features']) < 2000: break
    assert len(o) == j['totalFeatures'], 'DETER: veio incompleto'
    return [make_valid(shape(f['geometry'])) for f in {(f['properties']['view_date'], json.dumps(f['geometry'])): f for f in o}.values()]
def aneis(g, tol): return [[round(v / 1000, 3) for c in p.exterior.simplify(tol).coords for v in c] for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area >= 2e4]
def main(ucs, saida, focos=None, desde='2025-12-28'):
    info = json.load(open(ucs)); lim = [make_valid(g) for _, g in sa.limites()]; geo = [make_valid(transform(VOLTA, g)) for g in lim]
    def baixa(i): b = geo[i].bounds; return sicar.baixar_uc(dict(codigo=info[i]['nome'], xmin=b[0], ymin=b[1], xmax=b[2], ymax=b[3]))[0]
    with ThreadPoolExecutor(4) as ex: car = list(ex.map(baixa, range(9))); alertas = ex.submit(deter, desde).result()
    fora, pts, visto, hect = [], [], defaultdict(set), 0
    for i, u in enumerate(lim):
        tol = info[i]['m'] * .6; d = dict(c=[], v=[], o=[], p=[]); cob = []; grupo = 'pública' if i in PUBLICAS else 'admite'
        for cod, im in car[i].items():
            if not im: continue
            s = make_valid(transform(PARA, make_valid(shape(im['geom'])))); x = s.intersection(u)
            if x.area < 100: continue
            t, canc, dentro = im['props']['tipo_imovel'], str(im['props']['status_imovel']).upper().startswith('CA'), x.area >= s.area / 2
            visto[grupo, 'cancelado' if canc else 'válido'].add(cod)   # quem toca duas unidades conta uma vez só
            if not canc and t == 'IRU' and dentro: visto[grupo, 'particular dentro'].add(cod)
            if t == 'AST': continue
            if canc: d['c'] += aneis(x, tol); cob.append(x)
            elif t == 'IRU' and dentro: q = x.representative_point(); d['v'] += aneis(x, tol); d['p'].append([round(q.x / 1000, 3), round(q.y / 1000, 3)])
            else: d['o'] += aneis(x, tol)
        for a in alertas:
            if a.intersects(geo[i]) and (h := ha(x := a.intersection(geo[i]))) >= .3: q = transform(PARA, x.centroid); hect += h; pts.append([round(q.x / 1000, 2), round(q.y / 1000, 2), i])
        fora.append(d); print(f"{info[i]['nome']}: cancelados cobrem {100 * unary_union(cob).area / u.area if cob else 0:.0f}%")
    print({' '.join(k): len(v) for k, v in visto.items()}, f'| {len(pts)} alertas desde {desde}, {hect:.0f} ha'); f = []
    if focos:
        for par in open(focos).read().strip().split(','):
            p = Point(PARA(*map(float, par.split()))); i = min(range(9), key=lambda k: lim[k].distance(p))
            if lim[i].distance(p) < 2000: f.append([round(p.x / 1000, 2), round(p.y / 1000, 2), i])
    json.dump(fora, open(f'{saida}/car.json', 'w'), separators=(',', ':')); json.dump(dict(pontosAlerta=pts, pontosFoco=f, prodes=PRODES, focos=FOCOS), open(f'{saida}/numeros.json', 'w'))
if __name__ == '__main__': main(*sys.argv[1:])
