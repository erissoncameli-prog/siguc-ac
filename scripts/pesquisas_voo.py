#!/usr/bin/env python3
"""
Imagens e contornos do voo da página pública de pesquisas (pages/pesquisas-publicas.html).

  pip install rasterio pyproj shapely numpy scipy pillow
  python scripts/pesquisas_voo.py --mapa     só data/pesquisas/voo.json (unidade nova ou limite alterado); usa pyproj e shapely
  python scripts/pesquisas_voo.py            tudo: baixa as cenas e as fotos e refaz data/pesquisas/voo/ (uns 3 minutos)

Satélite: Sentinel-2 L2A (Copernicus, uso livre com crédito), bucket aberto sentinel-cogs, estação seca de 2023 a 2025. Três níveis no
MESMO sistema de coordenadas (km, projeção local), para um encaixar no outro sem emenda: Acre, Parque Chandless e rio Chandless.
Fotos: originais do iNaturalist com licença CC BY, feitas no Acre. Os créditos ficam no rodapé da página.
Cada imagem sai em dois tamanhos: nome.webp (computador) e nome-m.webp (celular).
"""
import concurrent.futures as cf, json, os, re, subprocess, sys, tempfile
from collections import defaultdict
from pyproj import Transformer
from shapely.geometry import box, shape
from shapely.ops import transform

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
SAIDA = os.path.join(RAIZ, 'pesquisas', 'voo')
CRS = '+proj=tmerc +lat_0=-9 +lon_0=-70.3 +k=1 +datum=WGS84 +units=m +no_defs'
PARA = Transformer.from_crs(4326, CRS, always_xy=True)
CHAO = (5, 15, 10)  # o fundo da página
# nome: longitude e latitude do centro, largura e altura (km), metros por pixel
NIVEL = {'acre': (-70.3, -9.13, 840, 470, 320), 'parque': (-70.07, -9.85, 170, 120, 64), 'rio': (-70.07, -9.80, 28, 20, 10)}
LAGO = (.3947, .5828)  # no nível "rio": onde a mata se abre, ao lado de um lago abandonado pelo rio
FOTO = {'mata': ('115573012', 'jpeg', 1900), 'sagui': ('73819007', 'jpg', 1900), 'borboleta': ('218250737', 'jpeg', 1575), 'kambo': ('184317020', 'jpg', 2048)}
# como a unidade se chama no limite (data/uc_acre.geojson) e no cadastro
NOME = {'Chandless': 'Parque Estadual Chandless', 'Lago do Amapá': 'APA Lago do Amapá', 'Igarapé São Francisco': 'APA Igarapé São Francisco', 'Antimary': 'Floresta Estadual do Antimary',
        'Mogno': 'Floresta Estadual do Mogno', 'Rio Liberdade': 'Floresta Estadual do Rio Liberdade', 'Rio Gregório': 'Floresta Estadual do Rio Gregório', 'Japiim-Pentecoste': 'ARIE Japiim-Pentecoste',
        'Aﬂuente do Complexo do Seringal Jurupari': 'Floresta Estadual do Afluente'}


def ler(arq):
    g = json.load(open(os.path.join(RAIZ, arq), encoding='utf-8'))
    return g['features'] if 'features' in g else [g]


def acre():
    return shape(ler('acre_estado.geojson')[0]['geometry']).buffer(0)


def maior(p):
    return max(p.geoms, key=lambda q: q.area) if p.geom_type == 'MultiPolygon' else p


def mapa():
    nivel = {}
    for n, (lon, lat, larg, alt, _) in NIVEL.items():
        x, y = PARA.transform(lon, lat)
        nivel[n] = [round(x / 1000, 3), round(y / 1000, 3), larg, alt]
    ucs = {}
    for f in ler('uc_acre.geojson'):
        p = f['properties']
        if p.get('esfera') != 'estadual':
            continue
        g = maior(transform(PARA.transform, shape(f['geometry']).buffer(0)).simplify(120 if p['nome'] == 'Chandless' else 350))
        c = g.centroid if g.contains(g.centroid) else g.representative_point()
        ucs[NOME[p['nome']]] = [round(c.x / 1000, 1), round(c.y / 1000, 1), [round(v / 1000, 2) for q in g.exterior.coords for v in q]]
    x, y, larg, alt = nivel['rio']
    d = {'nivel': nivel, 'acre': [round(v / 1000, 1) for v in transform(PARA.transform, acre()).bounds],
         'lago': [round(x + (LAGO[0] - .5) * larg, 2), round(y + (.5 - LAGO[1]) * alt, 2)], 'ucs': ucs}
    with open(os.path.join(RAIZ, 'pesquisas', 'voo.json'), 'w', encoding='utf-8') as s:
        json.dump(d, s, ensure_ascii=False, separators=(',', ':'))
    print('voo.json:', len(ucs), 'unidades')


BALDE = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'


def baixa(url, arq=None):
    r = subprocess.run(['curl', '-sf', '-m', '60', *(['-o', arq] if arq else []), url], capture_output=True)
    return r.stdout.decode('utf-8', 'replace')


def quadriculas():  # as de 100 km (MGRS) que tocam o Acre
    cols, linhas, sai = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'], 'ABCDEFGHJKLMNPQRSTUV', []
    for z in (18, 19):
        ida, volta = Transformer.from_crs(4326, 32700 + z, always_xy=True), Transformer.from_crs(32700 + z, 4326, always_xy=True)
        lon = -186 + 6 * z
        p = transform(ida.transform, acre().intersection(box(lon, -20, lon + 6, 0)))
        x0, y0, x1, y1 = (int(v // 1e5) for v in p.bounds)
        for e in range(max(1, x0), min(8, x1) + 1):
            for n in range(y0, y1 + 1):
                if p.intersects(box(e * 1e5, n * 1e5, e * 1e5 + 1e5, n * 1e5 + 1e5)):
                    lat = volta.transform(e * 1e5 + 5e4, n * 1e5 + 5e4)[1]
                    sai.append(f"{z}{'M' if lat > -8 else 'L'}{cols[(z - 1) % 3][e - 1]}{linhas[(n + (5 if z % 2 == 0 else 0)) % 20]}")
    return sai


def cenas(t):  # as de menos nuvem; e, à parte, as de outras órbitas, para completar a faixa que falta
    c = []
    for ano in (2025, 2024, 2023):
        for mes in (6, 7, 8, 9):
            c += re.findall(r'<CommonPrefixes><Prefix>([^<]+)', baixa(f'{BALDE}?list-type=2&delimiter=/&prefix=sentinel-s2-l2a-cogs/{t[:2]}/{t[2]}/{t[3:]}/{ano}/{mes}/'))

    def nota(p):
        try:
            q = json.loads(baixa(BALDE + p + p.strip('/').split('/')[-1] + '.json'))['properties']
            falta = q.get('s2:nodata_pixel_percentage')
            return q.get('eo:cloud_cover', 100), 100 - q.get('sentinel:data_coverage', 100) if falta is None else falta, p
        except Exception:
            return 999, 100, p
    with cf.ThreadPoolExecutor(8) as ex:
        r = [x for x in ex.map(nota, c) if x[0] < 100]
    boas = [x[2] for x in sorted(r, key=lambda x: x[0] + x[1])[:9]]
    faixa = defaultdict(list)
    for x in sorted(x for x in r if x[0] < 30 and 5 < x[1] < 92):
        faixa[round(x[1] / 12)].append(x[2])
    return t, boas, [p for v in faixa.values() for p in v[:2]]


def mosaico(nome, lista):
    """Junta as cenas de cada quadrícula pela mediana, com a cor da mata igualada entre elas. Devolve imagem (3, a, l) e onde há dado."""
    import numpy as np, rasterio
    from rasterio.transform import from_origin
    from rasterio.warp import Resampling, reproject, transform_bounds
    from scipy.ndimage import binary_erosion, distance_transform_edt as dist
    lon, lat, larg, alt, res = NIVEL[nome]
    cx, cy = PARA.transform(lon, lat)
    w, h = int(larg * 1000 / res), int(alt * 1000 / res)
    ext, tr = (cx - larg * 500, cy - alt * 500, cx + larg * 500, cy + alt * 500), from_origin(cx - larg * 500, cy + alt * 500, res, res)

    def pega(a):
        t, p = a
        try:
            with rasterio.open(f'/vsicurl/{BALDE}{p}TCI.tif') as d:
                b = transform_bounds(d.crs, CRS, *d.bounds)
                if b[2] < ext[0] or b[0] > ext[2] or b[3] < ext[1] or b[1] > ext[3]:
                    return None
                f = max(1, int(res // d.res[0]))
                if f > 1:
                    n = (d.height // f, d.width // f)
                    src, st = d.read(out_shape=(3, *n), resampling=Resampling.average), d.transform * d.transform.scale(d.width / n[1], d.height / n[0])
                else:
                    j = rasterio.windows.from_bounds(*transform_bounds(CRS, d.crs, *ext), d.transform).intersection(rasterio.windows.Window(0, 0, d.width, d.height)).round_offsets().round_lengths()
                    src, st = d.read(window=j), d.window_transform(j)
                o = np.zeros((3, h, w), 'float32')
                reproject(src.astype('float32'), o, src_transform=st, src_crs=d.crs, dst_transform=tr, dst_crs=CRS, src_nodata=0, dst_nodata=0, resampling=Resampling.bilinear)
        except Exception as e:
            print('  sem', p, str(e)[:80])
            return None
        v = binary_erosion(o.min(0) > 0, iterations=3 if f > 1 else 1)  # a borda da faixa sai azulada
        if v.sum() < 200:
            return None
        ys, xs = np.where(v)
        q = (ys.min(), ys.max() + 1, xs.min(), xs.max() + 1)
        v, o = v[q[0]:q[1], q[2]:q[3]], (o * v)[:, q[0]:q[1], q[2]:q[3]].copy()
        moda = []
        for b in range(3):  # o tom mais comum da cena é o da mata; igualá-lo tira a névoa e a emenda
            n, e = np.histogram(o[b][v], bins=120, range=(1, 121))
            moda.append(e[np.convolve(n, np.ones(5) / 5, 'same').argmax()])
        nuvem = float((o[2][v] > moda[2] + 45).mean())
        return t, moda[2] + 80 * nuvem, q, v, o - (np.array(moda, 'float32') - np.array([19, 31, 16], 'float32'))[:, None, None]
    with cf.ThreadPoolExecutor(8 if res > 50 else 3) as ex:
        grupos = defaultdict(list)
        for r in ex.map(pega, [(t, p) for t, l in lista.items() for p in l]):
            if r:
                grupos[r[0]].append(r)
    soma, peso = np.zeros((3, h, w), 'float32'), np.zeros((h, w), 'float32')
    for l in grupos.values():
        l = sorted(l, key=lambda r: r[1])[:12 if len(l) < 9 else 5]
        a, b, c, d = min(r[2][0] for r in l), max(r[2][1] for r in l), min(r[2][2] for r in l), max(r[2][3] for r in l)
        pilha = np.full((len(l), 3, b - a, d - c), np.nan, 'float32')
        for i, (_, _, (y0, y1, x0, x1), v, o) in enumerate(l):
            pilha[i, :, y0 - a:y1 - a, x0 - c:x1 - c] = np.where(v[None], o, np.nan)
        v = np.isfinite(pilha[:, 0]).any(0)
        x = np.nan_to_num(np.nanmedian(pilha, 0))
        p = np.minimum(dist(np.pad(v, 1))[1:-1, 1:-1], 9900 / res * .5).astype('float32') + .01  # esfuma a divisa entre quadrículas
        p[~v] = 0
        soma[:, a:b, c:d] += x * p
        peso[a:b, c:d] += p
    ok = peso > 0
    return np.where(ok, soma / np.maximum(peso, 1e-6), 0).clip(0, 255).astype('uint8'), ok


def cor(m):  # realce: mais contraste e verde, sem mudar o que é claro ou escuro
    import numpy as np
    de, ate = np.array([8, 16, 6.])[:, None, None], np.array([112, 118, 104.])[:, None, None]
    y = np.clip((m.astype('float32') - de) / (ate - de), 0, 1) ** .82
    luz = (y * np.array([.3, .55, .15])[:, None, None]).sum(0)
    y = np.clip((luz + (y - luz) * 1.35) * np.array([.92, 1.06, .86])[:, None, None], 0, 1)
    return ((y * y * (3 - 2 * y) * .45 + y * .55) * 255).astype('uint8').transpose(1, 2, 0)


def grava(img, nome, larg, q, larg_m, q_m):
    from PIL import Image
    for suf, l, k in (('', larg, q), ('-m', larg_m, q_m)):
        i = img if img.width <= l else img.resize((l, round(img.height * l / img.width)), Image.LANCZOS)
        arq = os.path.join(SAIDA, nome + suf + '.webp')
        i.save(arq, quality=k, method=6)
        print(f'  {nome}{suf}.webp {i.size} {os.path.getsize(arq) // 1024} KB')


def satelite():
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter
    from scipy.ndimage import binary_dilation, distance_transform_edt as dist
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='3', GDAL_HTTP_TIMEOUT='60')
    with cf.ThreadPoolExecutor(4) as ex:
        r = list(ex.map(cenas, quadriculas()))
    boas, outras = {t: b for t, b, _ in r}, {t: o for t, _, o in r}
    polig = transform(PARA.transform, acre())
    polig = list(polig.geoms) if polig.geom_type == 'MultiPolygon' else [polig]
    for n, (lon, lat, larg, alt, res) in NIVEL.items():
        m, ok = mosaico(n, boas if n != 'rio' else {t: b[:5] for t, b in boas.items()})
        h, w = ok.shape
        cx, cy = PARA.transform(lon, lat)
        dentro = Image.new('L', (w, h), 0)
        for p in polig:
            ImageDraw.Draw(dentro).polygon([((x - cx) / res + w / 2, h / 2 - (y - cy) / res) for x, y in p.exterior.coords], fill=255)
        k = np.array(dentro) > 0
        if n == 'acre':
            m2, ok2 = mosaico(n, outras)
            novo = ~ok & ok2
            m[:, novo] = m2[:, novo]
            ok |= ok2
            # o risco azulado e a fresta que sobram na divisa das órbitas são refeitos pela vizinhança
            i = m.astype('int16')
            azul = (i[2] > i[0] + 9) & (i[2] > 26) & (binary_dilation(~ok & k, iterations=6) | binary_dilation(novo & k, iterations=6))
            ruim = (binary_dilation(((m.sum(0) < 24) | ~ok) & k, iterations=3) | binary_dilation(azul, iterations=4)) & k
            falta = (~ok & k).sum() / k.sum()
            print(f'{n}: {falta:.2%} do estado sem imagem, {ruim.sum()} pontos refeitos')
            if falta > .01:
                sys.exit('Falta imagem em mais de 1% do estado: nada foi gravado.')
            y, x = dist(ruim, return_distances=False, return_indices=True)
            m = m[:, y, x]
        img = Image.fromarray(cor(m)).filter(ImageFilter.UnsharpMask(1.2, 90 if n == 'acre' else 60, 2))
        if n == 'acre':
            img.putalpha(dentro.filter(ImageFilter.GaussianBlur(.8)))
        else:  # borda esfumada: entra por cima do nível anterior sem emenda; fora do Acre, mais escuro
            fundo = Image.new('RGB', (w, h), CHAO)
            fundo.paste(img, (0, 0), dentro.point(lambda v: v or 70))
            y, x = np.mgrid[0:h, 0:w]
            e = np.minimum(np.minimum(x, w - 1 - x) / (w * .16), np.minimum(y, h - 1 - y) / (h * .16)).clip(0, 1)
            img = fundo.convert('RGBA')
            img.putalpha(Image.fromarray((e * e * (3 - 2 * e) * 255).astype('uint8')))
        grava(img, n, *{'acre': (2625, 76, 1500, 70), 'parque': (2656, 66, 1500, 62), 'rio': (2240, 54, 1300, 46)}[n])


def fotos():
    from PIL import Image
    with tempfile.TemporaryDirectory() as tmp:
        for n, (cod, ext, larg) in FOTO.items():
            arq = os.path.join(tmp, n + '.' + ext)
            baixa(f'https://inaturalist-open-data.s3.amazonaws.com/photos/{cod}/original.{ext}', arq)
            grava(Image.open(arq).convert('RGB'), n, larg, 70, 1250, 60)


if __name__ == '__main__':
    os.makedirs(SAIDA, exist_ok=True)
    mapa()
    if '--mapa' not in sys.argv:
        fotos()
        satelite()
