#!/usr/bin/env python3
"""Confere os endereços dos estudos publicados (página Pesquisas nas UCs do Acre): abre cada um e procura o título.
   python scripts/conferir_links_acervo.py            lê a consulta pública do site
   python scripts/conferir_links_acervo.py --sql ARQ  lê uma migration de carga (antes de aplicar)
Só lê e relata. Sites que barram robô saem como "não abriu daqui", o que não quer dizer endereço errado."""
import concurrent.futures as cf, html, io, re, sys, unicodedata
import requests

UA = {'User-Agent': 'Mozilla/5.0 (compatible; conferencia-de-enderecos/1.0)', 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8'}
TETO = 25_000_000


def palavras(s):
    s = unicodedata.normalize('NFKD', html.unescape(s)).encode('ascii', 'ignore').decode().lower()
    return re.findall(r'[a-z]{4,}', s)


def do_site():
    js = open('js/config.js', encoding='utf-8').read() + open('js/env-loader.js', encoding='utf-8').read()
    url = 'https://siguc-ac.vercel.app'
    env = requests.get(url + '/api/env', timeout=30).json() if 'eyJ' not in js else None
    base = (env or {}).get('supabaseUrl') or 'https://atqtybcsvepdabsvgaly.supabase.co'
    chave = (env or {}).get('supabaseKey') or re.search(r'eyJ[\w.-]+', js)[0]
    d = requests.post(base + '/rest/v1/rpc/pesquisa_banco_publico', headers={'apikey': chave, 'Authorization': 'Bearer ' + chave}, json={}, timeout=60).json()
    return [(e['titulo'], e['link'], e['acesso']) for e in d['estudos'] if e.get('link')]


def do_sql(arq):
    out = []
    for linha in open(arq, encoding='utf-8'):
        c = [x.replace("''", "'") for x in re.findall(r"'((?:[^']|'')*)'", linha)]
        if linha.lstrip().startswith(('(', 'SELECT')) and len(c) >= 4 and c[-2].startswith('http'):
            out.append((c[2] if linha.lstrip().startswith('(') else c[0], c[-2], c[-1]))
    return out


def texto(r, corpo):
    if corpo[:5] == b'%PDF-':
        from pypdf import PdfReader
        pdf = PdfReader(io.BytesIO(corpo)); n = len(pdf.pages)
        t = ' '.join((pdf.pages[i].extract_text() or '') for i in range(min(n, 5)))
        return 'PDF', t
    return 'página', re.sub(r'<(script|style)[\s\S]*?</\1>', ' ', corpo.decode(r.encoding if r.encoding and r.encoding != 'ISO-8859-1' else 'utf-8', 'ignore'))


def conferir(x):
    titulo, link, acesso = x
    try:
        with requests.get(link, headers=UA, timeout=(15, 40), stream=True, allow_redirects=True) as r:
            if r.status_code != 200:
                return ('NAO ABRIU', f'HTTP {r.status_code}', x)
            corpo = b''
            for p in r.iter_content(1 << 16):
                corpo += p
                if len(corpo) > TETO: break
            tipo, t = texto(r, corpo)
    except Exception as e:
        return ('NAO ABRIU', type(e).__name__, x)
    tem, quer = set(palavras(t)), set(palavras(titulo))
    if len(tem) < 15: return ('SEM TEXTO', tipo, x)
    junto = re.sub(r'\W', '', ' '.join(palavras(t)))
    nota = sum(p in tem or p in junto for p in quer) / max(1, len(quer))
    return ('CONFERE' if nota >= .8 else 'DUVIDA', f'{tipo}, {nota:.0%} do titulo', x)


if __name__ == '__main__':
    lista = do_sql(sys.argv[2]) if sys.argv[1:2] == ['--sql'] else do_site()
    with cf.ThreadPoolExecutor(12) as ex: res = sorted(ex.map(conferir, lista), key=lambda r: r[0])
    for s, d, (t, l, a) in res:
        if s != 'CONFERE': print(f'{s:10} {d:24} [{a}] {t[:80]}\n           {l}')
    tot = {}
    for s, *_ in res: tot[s] = tot.get(s, 0) + 1
    print(f'\n{len(res)} endereços:', tot)
