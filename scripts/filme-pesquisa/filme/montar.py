#!/usr/bin/env python3
"""Monta o projeto do filme numa pasta de trabalho: imagens, dados, tempo das palavras, bibliotecas e código empacotado.
Uso: python3 montar.py <pasta de saída> <pasta com node_modules (three, gsap, esbuild)> <palavras da transcrição .json>"""
import sys, json, shutil, hashlib, subprocess, pathlib
from PIL import Image, ImageDraw
AQUI = pathlib.Path(__file__).resolve().parent; REPO = AQUI.parents[2]; F = AQUI.parent
S, NM, PAL = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
for d in ('a', 'd'): (S / d).mkdir(parents=True, exist_ok=True)
for f in ('index.html', 'filme.css'): shutil.copy(AQUI / f, S / f)
v = json.load(open(AQUI / 'vertical.json')); shutil.copy(AQUI / 'vertical.css', S / 'vertical.css')
pag = (AQUI / 'index.html').read_text().replace('1920', 'LL').replace('1080', '1920').replace('LL', '1080').replace('href="filme.css">', 'href="filme.css"><link rel="stylesheet" href="vertical.css"><script>window.FORMATO=' + json.dumps(v) + '</script>')
for x in ('id="l1">', 'id="creditos">'): i = pag.index(x); j = pag.index('</p>', i); pag = pag[:i] + pag[i:j].replace('<br>', ' ') + pag[j:]
pag = pag.replace('com o texto completo aberto', 'com o texto<br>completo aberto')
(S / 'vertical.html').write_text(pag.replace('data-duration="164"', f'data-duration="{sum(b - a for a, b in v["cortes"]):.2f}"'))
for f in (REPO / 'data/pesquisas/voo').glob('*.webp'):
    if not f.stem.endswith('-m'): shutil.copy(f, S / 'a' / f.name)
for f in (AQUI / 'a').glob('*'): shutil.copy(f, S / 'a' / f.name)
for f in ('logoGoverno.png', 'logoSecr.png'): shutil.copy(F / f, S / 'a' / f)
shutil.copy(REPO / 'data/pesquisas/voo.json', S / 'd/voo.json'); shutil.copy(AQUI / 'rio.json', S / 'd/rio.json')
pub = json.load(open(F / 'publico.json')); nome = {u['id']: u['nome'] for u in pub['ucs']}
json.dump([{'id': e['id'], 'ano': e['ano'], 'assuntos': e['assuntos'], 'acesso': e['acesso'], 'onde': nome.get((e['ucs'] or [None])[0], '')} for e in pub['estudos']], open(S / 'd/estudos.json', 'w'))
# aparelho sem rede antes da entrada: a tela inicial com o aviso "Offline" da própria plataforma
a = Image.open(S / 'a/app-inicio.jpg').convert('RGB'); b = Image.open(S / 'a/app-offline.jpg').convert('RGB'); q = (760, 60, 1030, 170); a.paste(b.crop(q), q[:2]); a.save(S / 'a/app-semrede.jpg', quality=93)
# o QR do filme leva ao site da SEMA, nunca a uma credencial
qr = subprocess.run(['node', '-e', f"const q=require('{REPO}/js/qrcode-generator.js')(0,'M');q.addData('https://sema.ac.gov.br');q.make();const n=q.getModuleCount();console.log(JSON.stringify([...Array(n)].map((_,r)=>[...Array(n)].map((_,c)=>+q.isDark(r,c)))))"], capture_output=True, text=True).stdout
m = json.loads(qr); n = len(m); c = Image.open(S / 'a/app-credencial.jpg').convert('RGB'); d = ImageDraw.Draw(c); d.rectangle((190, 470, 840, 1112), fill='white'); t = 624 // n; x0 = 203 + (624 - t * n) // 2; y0 = 481 + (624 - t * n) // 2
for r in range(n):
    for k in range(n):
        if m[r][k]: d.rectangle((x0 + k * t, y0 + r * t, x0 + k * t + t - 1, y0 + r * t + t - 1), fill='black')
for f in ('app-credencial', 'app-credencial2'): c.save(S / f'a/{f}.jpg', quality=94)
for f in ('gsap.min.js',): shutil.copy(NM / 'gsap/dist' / f, S / f)
shutil.copy(REPO / 'js/qrcode-generator.js', S / 'qrcode.js')
h = [hashlib.sha256(x.encode()).hexdigest() for x in ('projeto-de-pesquisa, versão enviada', 'projeto-de-pesquisa, versão alterada')]
(S / 'capas.js').write_text((REPO / 'js/pesquisa-capas.js').read_text() + '\n;Object.assign(window,{PCP,PCP_ARTE,pcpAssunto,pcpSorte,pcpUnidade});window.HASHES=' + json.dumps(h))
# palavras da voz no tempo do filme: cada cena tem o seu deslocamento (o mesmo do som, em som.py)
sys.path.insert(0, str(AQUI)); from som import desloca
fala, marca = [], False
for w in json.load(open(PAL)):
    if w['text'].startswith('['): marca = True
    if not marca: k = desloca(w['start']); fala.append([w['text'], round(w['start'] + k, 3), round(w['end'] + k, 3)])
    if w['text'].endswith(']'): marca = False
json.dump(fala, open(S / 'd/palavras.json', 'w'), ensure_ascii=False)
r = subprocess.run(['esbuild', str(AQUI / 'src/filme.js'), '--bundle', '--format=iife', '--minify-syntax', f'--outfile={S}/filme.js', '--log-level=warning'], env={'NODE_PATH': str(NM), 'PATH': f'{NM.resolve()}/.bin:/usr/bin:/bin:/usr/local/bin:/opt/node22/bin'}, capture_output=True, text=True); print(r.stderr or 'ok', len(fala), 'palavras')
