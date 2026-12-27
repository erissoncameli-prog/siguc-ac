#!/usr/bin/env python3
"""Imagem de satélite de cada unidade estadual, na medida do vídeo das unidades (tela inicial). Usa as rotinas de scripts/pesquisas_voo.py.
Uso: python3 satelite.py <pasta de saída> [guardado.json] [só estas, ex.: 1,3]      (pip install rasterio pyproj shapely scipy pillow; uns 5 minutos)
Sai <pasta>/uc0.webp … uc8.webp e <pasta>/ucs.json: ordem, limite (km) e o quadro de cada imagem, no mesmo sistema de km do filme."""
import concurrent.futures as cf, json, os, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))
import pesquisas_voo as pv
from pyproj import Transformer
from shapely.geometry import box, shape
from shapely.ops import transform
# de oeste para leste, como no filme; o Chandless entra quando a câmera chega ao Purus
ORDEM = ['ARIE Japiim-Pentecoste', 'Floresta Estadual do Rio Liberdade', 'Floresta Estadual do Mogno', 'Floresta Estadual do Rio Gregório', 'Floresta Estadual do Afluente', 'Parque Estadual Chandless',
         'Floresta Estadual do Antimary', 'APA Igarapé São Francisco', 'APA Lago do Amapá']
W, H, CAIXA, FOLGA = 1500, 1200, (640, 440), 1.45   # quadro do vídeo, caixa em que a unidade cabe, quanto a imagem passa do quadro
def limites():
    u = {}
    for f in pv.ler('uc_acre.geojson'):
        if f['properties'].get('esfera') == 'estadual': u[pv.NOME[f['properties']['nome']]] = pv.maior(transform(pv.PARA.transform, shape(f['geometry']).buffer(0)))
    u[ORDEM[1]] = pv.maior(transform(pv.PARA.transform, shape(json.load(open(pathlib.Path(__file__).with_name('liberdade.geojson')))['geometry'])))  # o do decreto de criação, não o do mapa
    return [(n, u[n]) for n in ORDEM]
def main(saida, guardado, so=None):
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter
    from scipy.ndimage import distance_transform_edt as dist
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='3', GDAL_HTTP_TIMEOUT='60')
    os.makedirs(saida, exist_ok=True); volta = Transformer.from_crs(pv.CRS, 4326, always_xy=True); quadros = []; info = []
    for i, (n, g) in enumerate(limites()):
        x0, y0, x1, y1 = g.bounds; m = max((x1 - x0) / CAIXA[0], (y1 - y0) / CAIXA[1])  # metros por ponto do vídeo
        cx, cy, larg, alt = (x0 + x1) / 2, (y0 + y1) / 2, W * m * FOLGA, H * m * FOLGA; lon, lat = volta.transform(cx, cy)
        s = g.simplify(m * .7); info.append({'nome': n, 'm': round(m, 2), 'c': [round(cx / 1000, 3), round(cy / 1000, 3)], 'quadro': [round(larg / 1000, 2), round(alt / 1000, 2)], 'q': [round(v / 1000, 3) for p in s.exterior.coords for v in p]})
        pv.NIVEL[f'uc{i}'] = (lon, lat, larg / 1000, alt / 1000, max(10, m)); quadros.append(box(cx - larg / 2, cy - alt / 2, cx + larg / 2, cy + alt / 2)); print(i, n, f'{m:.0f} m por ponto', len(s.exterior.coords), 'pontos')
    json.dump(info, open(os.path.join(saida, 'ucs.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    if guardado and os.path.exists(guardado): boas, outras = json.load(open(guardado))
    else:
        with cf.ThreadPoolExecutor(5) as ex: r = list(ex.map(pv.cenas, pv.quadriculas()))
        boas, outras = {t: b for t, b, _ in r}, {t: o for t, _, o in r}
        if guardado: json.dump([boas, outras], open(guardado, 'w'))
    polig = transform(pv.PARA.transform, pv.acre()); polig = list(polig.geoms) if polig.geom_type == 'MultiPolygon' else [polig]
    def uma(i):
        n = f'uc{i}'; lon, lat, larg, alt, res = pv.NIVEL[n]; m, ok = pv.mosaico(n, boas if res > 50 else {t: b[:6] for t, b in boas.items()}); h, w = ok.shape; cx, cy = pv.PARA.transform(lon, lat)
        dentro = Image.new('L', (w, h), 0); m2, ok2 = pv.mosaico(n, outras)  # a fresta entre duas órbitas vem de outra passagem, com a divisa esfumada
        p = np.clip((dist(np.pad(ok, 1, constant_values=True))[1:-1, 1:-1] - 8) / 26, 0, 1) if not ok.all() else np.ones(ok.shape); p = np.where(ok2, p, ok * 1.0); m = (m * p + m2 * (1 - p)).astype('uint8'); ok = ok | ok2
        for p in polig: ImageDraw.Draw(dentro).polygon([((x - cx) / res + w / 2, h / 2 - (y - cy) / res) for x, y in p.exterior.coords], fill=255)
        img = Image.fromarray(pv.cor(m)).filter(ImageFilter.UnsharpMask(1.2, 70, 2)); fundo = Image.new('RGB', (w, h), pv.CHAO); fundo.paste(img, (0, 0), dentro.point(lambda v: v or 60))
        y, x = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(x, w - 1 - x) / (w * .13), np.minimum(y, h - 1 - y) / (h * .13)).clip(0, 1); a = (e * e * (3 - 2 * e) * 255) * ok
        img = fundo.convert('RGBA'); img.putalpha(Image.fromarray(a.astype('uint8'))); img.save(os.path.join(saida, n + '.webp'), quality=80, method=4); print(n, (w, h), f'sem imagem: {1 - ok.mean():.1%}', flush=True)
    with cf.ThreadPoolExecutor(3) as ex: list(ex.map(uma, so or range(len(ORDEM))))
    if not so: iguala(saida, info, 8, 7)
def iguala(saida, info, i, j):  # quase sem mata, o Lago do Amapá sai com a cor errada (a rotina calibra pela mata): copia o tom do mesmo lugar na imagem vizinha
    import numpy as np
    from PIL import Image
    a, b = (Image.open(os.path.join(saida, f'uc{k}.webp')).convert('RGBA') for k in (i, j)); A, B = info[i], info[j]; e = b.width / B['quadro'][0]
    cx, cy = (A['c'][0] - B['c'][0]) * e + b.width / 2, b.height / 2 - (A['c'][1] - B['c'][1]) * e; l, h = A['quadro'][0] * e / 2, A['quadro'][1] * e / 2
    ref = np.array(b.crop((int(cx - l), int(cy - h), int(cx + l), int(cy + h))).convert('RGB')); x = np.array(a); q = np.linspace(0, 1, 256)
    for c in range(3): x[..., c] = np.interp(x[..., c], np.quantile(x[..., c], q), np.quantile(ref[..., c], q))
    Image.fromarray(x).save(os.path.join(saida, f'uc{i}.webp'), quality=80, method=4); print(f'uc{i}: tom igualado ao da uc{j}')
if __name__ == '__main__': main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None, [int(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else None)
