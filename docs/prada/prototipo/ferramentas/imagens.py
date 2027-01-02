#!/usr/bin/env python3
"""Recorta as imagens oficiais do protótipo do PRADA e grava em dados/img + dados/imagens.json.

Nunca editar os JPEG nem o JSON à mão: mude aqui e rode de novo (~1 min, precisa de internet).
    pip install rasterio numpy pillow scipy
    python3 ferramentas/imagens.py

Três acervos abertos, sem chave:
  Landsat 5 TM, 17/07/2008 ... gcp-public-data-landsat (Google)   marco legal de 22/07/2008
  Sentinel-2C, 23/08/2026 .... sentinel-cogs (AWS)                situação atual, 10 m
  CBERS-4A WPM, 06/08/2025 ... brazil-eosats (AWS)                situação atual, 2 m, só em volta do exemplo
Tudo em UTM 19 S, com falso norte de 10.000.000 m (o Landsat do USGS vem em UTM norte, com norte negativo).
"""
import json, os, pathlib, shutil
from concurrent.futures import ThreadPoolExecutor as T
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='40', GDAL_HTTP_MAX_RETRY='3', VSI_CACHE='TRUE')
import numpy as np, rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.windows import from_bounds
from scipy import ndimage as nd

AQUI = pathlib.Path(__file__).resolve().parent.parent
REGIAO = (590400, 8879400, 667200, 8913120)    # APAs São Francisco e Lago do Amapá até o entorno do exemplo (múltiplos de 30 m)
EXEMPLO = (646000, 8886200, 650700, 8890800)   # em volta do imóvel inventado
BLOCO = 2048
LANDSAT = 'https://storage.googleapis.com/gcp-public-data-landsat/LT05/01/002/067/LT05_L1TP_002067_20080717_20161030_01_T1/LT05_L1TP_002067_20080717_20161030_01_T1_B%d.TIF'
CBERS = 'https://brazil-eosats.s3.us-west-2.amazonaws.com/CBERS4A/WPM/233/126/CBERS_4A_WPM_20250806_233_126_L4/CBERS_4A_WPM_20250806_233_126_L4_BAND%d.tif'
QUADROS = ('19LFJ', '19LFK', '19LEJ', '19LEK')
sentinel = lambda q, banda: f'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/19/L/{q[3:]}/2026/8/S2C_{q}_20260823_0_L2A/{banda}.tif'


def ler(url, caixa, res):
    with rasterio.open('/vsicurl/' + url) as d:
        x0, y0, x1, y1 = caixa
        if d.crs.to_epsg() == 32619: y0, y1 = y0 - 1e7, y1 - 1e7
        forma = (round((caixa[3] - caixa[1]) / res), round((x1 - x0) / res))
        return d.read(1, window=from_bounds(x0, y0, x1, y1, d.transform), out_shape=forma, resampling=Resampling.cubic, boundless=True, fill_value=0).astype('float32')


def esticar(a, baixo, alto, gama=1.0):
    p, q = np.percentile(a[a > 0], [baixo, alto])
    return (np.clip((a - p) / (q - p), 0, 1) ** gama * 255).astype('uint8')


def mosaico(banda):   # um quadro completa o que o outro não tem
    saida = None
    with T(4) as t:
        for a in t.map(lambda q: ler(sentinel(q, banda), REGIAO, 10), QUADROS): saida = a if saida is None else np.where(saida == 0, a, saida)
    return saida


def gravar(id, a, caixa, res, qualidade, **meta):
    pasta = AQUI / 'dados/img' / id; shutil.rmtree(pasta, ignore_errors=True); pasta.mkdir(parents=True)
    alt, larg = a.shape[:2]
    for j in range(0, alt, BLOCO):
        for i in range(0, larg, BLOCO): Image.fromarray(a[j:j + BLOCO, i:i + BLOCO]).save(pasta / f'{i // BLOCO}_{j // BLOCO}.jpg', quality=qualidade, optimize=True, progressive=True)
    print(id, larg, 'x', alt, f'{sum(f.stat().st_size for f in pasta.iterdir()) / 1e6:.1f} MB')
    return dict(id=id, zona=19, x0=caixa[0], y1=caixa[3], res=res, larg=larg, alt=alt, bloco=BLOCO, **meta)


def main():
    with T(8) as t:
        fl = [t.submit(ler, LANDSAT % b, REGIAO, 15) for b in (5, 4, 3)]
        fs = [t.submit(mosaico, b) for b in ('B04', 'B03', 'B02')]
        fc = [t.submit(ler, CBERS % b, EXEMPLO, 2) for b in (0, 3, 2, 1)]
        L, S, (pan, *C) = [f.result() for f in fl], [f.result() for f in fs], [f.result() for f in fc]
    for nome, a in (('Landsat', L[0]), ('Sentinel-2', S[0]), ('CBERS-4A', pan)):
        if (a == 0).mean() > .001: raise SystemExit(f'{nome}: {(a == 0).mean():.1%} sem imagem. Nada foi gravado.')
    realce = np.clip(pan / np.maximum(nd.uniform_filter(pan, 5), 1), .6, 1.6)   # detalhe de 2 m da pancromática sobre as cores de 8 m
    im = [
        gravar('l5-2008', np.dstack([esticar(x, .5, 99.5) for x in L]), REGIAO, 15, 82, uso='2008', satelite='Landsat 5', sensor='TM', data='2008-07-17', cena='órbita 002, ponto 067, nível L1TP', resolucao=30, composicao='R5 G4 B3 (falsa cor)', fonte='USGS, acervo público Landsat', credito='USGS/NASA Landsat', cadastro='WGS 84, UTM 19 S'),
        gravar('s2-2026', np.dstack([esticar(x, .3, 99.3, .72) for x in S]), REGIAO, 10, 80, uso='atual', satelite='Sentinel-2C', sensor='MSI', data='2026-08-23', cena='quadros 19LEJ, 19LEK, 19LFJ e 19LFK, nível L2A', resolucao=10, composicao='R4 G3 B2 (cor natural)', fonte='ESA/Copernicus, acervo público na AWS', credito='Contém dados Copernicus Sentinel modificados (2026)', cadastro='WGS 84, UTM 19 S'),
        gravar('c4a-2025', np.dstack([esticar(x * realce, .5, 99.3, .85) for x in C]), EXEMPLO, 2, 84, uso='atual', satelite='CBERS-4A', sensor='WPM', data='2025-08-06', cena='órbita 233, ponto 126, nível L4', resolucao=2, composicao='R3 G2 B1 (cor natural), fusão com a banda pancromática', fonte='INPE, acervo público na AWS', credito='INPE, CBERS-4A, CC BY-SA 3.0', cadastro='WGS 84, UTM 19 S'),
    ]
    (AQUI / 'dados/imagens.json').write_text(json.dumps(im, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


if __name__ == '__main__': main()
