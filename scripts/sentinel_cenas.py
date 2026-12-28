#!/usr/bin/env python3
"""Índice das cenas Sentinel-2 que cobrem o Acre (data/sentinel/cenas.json).

Fonte: acervo público da AWS `sentinel-cogs` (Element 84; dados Copernicus
Sentinel-2 L2A, sem chave e sem cota). O servidor (api/_sentinel-cog.js) usa o
índice para saber que cenas existem, com quanta nuvem, sem ler um arquivo de
metadados por cena a cada pedido. O que for mais novo que o índice ele procura
sozinho no acervo; o índice só evita que essa parte cresça.

  python3 scripts/sentinel_cenas.py             atualiza (só lê o que falta)
  python3 scripts/sentinel_cenas.py --do-zero   refaz tudo (~10 min)
  python3 scripts/sentinel_cenas.py --autoteste sem rede

Cada cena vira "AAMMDD" + satélite + sequência, nuvem %, sem imagem %, órbita:
  "180706A1,0,0,39"  →  S2A_<quadro>_20180706_1_L2A, 0% de nuvem, cobre tudo.
Repetida no mesmo dia, satélite e órbita (reprocessamento) = fica a última.
"""
import argparse, concurrent.futures as cf, datetime as dt, json, os, re, time, urllib.error, urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, 'data', 'sentinel', 'cenas.json')
BALDE = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
PREFIXO = 'sentinel-s2-l2a-cogs'
ANO_MIN = 2017
# Quadros MGRS que tocam o Acre, conferidos contra data/acre_estado.geojson (28/12/2026).
COLUNAS = ['STUVWXYZ', 'ABCDEFGH', 'JKLMNPQR']     # zona % 3
LINHAS = 'ABCDEFGHJKLMNPQRSTUV'
CODIGOS = ('18LXQ 18LXR 18LYP 18LYQ 18LYR 18LZP 18LZQ 18LZR 18MXS 18MXT 18MYS 18MZS '
           '19LBJ 19LBK 19LBL 19LCH 19LCJ 19LCK 19LCL 19LDH 19LDJ 19LDK 19LDL 19LEH 19LEJ '
           '19LEK 19LEL 19LFJ 19LFK 19LGJ 19LGK 19MBM 19MCM 19MDM').split()


def canto(codigo):
    """(epsg, x0, y0) do canto noroeste do quadro, na grade do produto (múltiplos de
    60 m contados do equador e do falso leste). Conferido no TIFF dos 34 quadros."""
    zona, faixa, col, lin = int(codigo[:2]), codigo[2], codigo[3], codigo[4]
    leste = (COLUNAS[zona % 3].index(col) + 1) * 100000
    base = (LINHAS.index(lin) - (0 if zona % 2 else 5)) % 20 * 100000
    # norte aproximado do meio da faixa (hemisfério sul): L = 16°S a 8°S, M = 8°S a 0°
    meio = {'L': 8672000, 'M': 9557000}[faixa]
    norte = min((base + k * 2000000 for k in range(6)), key=lambda n: abs(n + 50000 - meio))
    topo = norte + 100000
    return 32700 + zona, leste // 60 * 60, 10000000 - (10000000 - topo) // 60 * 60


def pega(url, tentativas=5):
    for i in range(tentativas):
        try:
            with urllib.request.urlopen(url, timeout=25) as r:
                return r.read()
        except Exception:
            if i == tentativas - 1:
                raise
            time.sleep(1 + 2 * i)


def pasta(codigo, ano, mes):
    return f'{PREFIXO}/{int(codigo[:2])}/{codigo[2]}/{codigo[3:]}/{ano}/{mes}/'


def ler_nome(nome):
    """'S2A_19LFJ_20180706_1_L2A' → ('180706A1', data) ou None."""
    m = re.fullmatch(r'S2([A-D])_\w{5}_20(\d{6})_(\d)_L2A', nome)
    return (m[2] + m[1] + m[3], '20' + m[2]) if m else None


def listar(tarefa):
    codigo, ano, mes = tarefa
    txt = pega(f'{BALDE}?list-type=2&delimiter=/&max-keys=1000&prefix={pasta(codigo, ano, mes)}').decode()
    if '<IsTruncated>true' in txt:
        raise RuntimeError(f'lista cortada em {codigo} {ano}/{mes}')
    return [(codigo, ano, mes, n) for n in re.findall(r'/([^/<]+_L2A)/</Prefix>', txt) if ler_nome(n)]


def orbita(props):
    m = re.search(r'_R(\d{3})_', props.get('s2:product_uri') or '')
    return int(m[1]) if m else 0


def nuvem_vale(props):
    """Cena sem a medição de nuvem (o acervo põe 0% e avisa à parte) fica de fora: em
    03/09/2026 uma dessas, toda coberta, era escolhida como a melhor do ano."""
    return props.get('eo:cloud_cover') is not None and props.get('sentinel:valid_cloud_cover') is not False and orbita(props) > 0


def metadados(cena):
    codigo, ano, mes, nome = cena
    try:
        p = json.loads(pega(f'{BALDE}{pasta(codigo, ano, mes)}{nome}/{nome}.json'))['properties']
    except urllib.error.HTTPError as e:
        if e.code in (403, 404):            # pasta sem o arquivo: cena incompleta no acervo
            return codigo, None
        raise
    if not nuvem_vale(p):
        return codigo, None
    nuvem, vazio = p['eo:cloud_cover'], p.get('s2:nodata_pixel_percentage') or 0
    return codigo, f'{ler_nome(nome)[0]},{round(nuvem)},{round(vazio)},{orbita(p)}'


def juntar(cenas):
    """Tira repetida (mesmo dia, satélite e órbita: fica a maior sequência) e ordena."""
    por = {}
    for c in cenas:
        chave, _, _, orb = c.split(',')
        k = (chave[:7], orb)
        if k not in por or por[k] < c:
            por[k] = c
    return sorted(por.values())


def ler_atual():
    try:
        with open(SAIDA, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def montar(do_zero=False, trabalhadores=16):
    hoje = dt.datetime.now(dt.timezone.utc).date()
    atual = None if do_zero else ler_atual()
    quadros = {}
    tarefas = []
    for cod in CODIGOS:
        epsg, x0, y0 = canto(cod)
        velhas = atual['quadros'][cod]['cenas'].split(';') if atual and cod in atual['quadros'] else []
        quadros[cod] = {'epsg': epsg, 'x0': x0, 'y0': y0, 'cenas': [c for c in velhas if c]}
        # relê o mês do índice e o anterior: cena às vezes entra no acervo com atraso
        de = dt.date(ANO_MIN, 1, 1)
        if velhas:
            a = dt.date.fromisoformat(atual['ate'])
            de = (a.replace(day=1) - dt.timedelta(days=1)).replace(day=1)
        m = de
        while m <= hoje:
            tarefas.append((cod, m.year, m.month))
            m = (m.replace(day=28) + dt.timedelta(days=5)).replace(day=1)
    with cf.ThreadPoolExecutor(trabalhadores) as ex:
        achadas = [c for l in ex.map(listar, tarefas) for c in l]
        tem = {cod: {c.split(',')[0] for c in q['cenas']} for cod, q in quadros.items()}
        novas = [c for c in achadas if ler_nome(c[3])[0] not in tem[c[0]]]
        print(f'{len(tarefas)} pastas, {len(achadas)} cenas, {len(novas)} a ler', flush=True)
        for i, (cod, linha) in enumerate(ex.map(metadados, novas), 1):
            if linha:
                quadros[cod]['cenas'].append(linha)
            if i % 2000 == 0:
                print(f'  {i}/{len(novas)}', flush=True)
    for cod, q in quadros.items():
        q['cenas'] = juntar(q['cenas'])
        if not q['cenas']:
            raise RuntimeError(f'quadro {cod} sem nenhuma cena: nada foi gravado')
    total = sum(len(q['cenas']) for q in quadros.values())
    if atual:
        antes = sum(q['cenas'].count(';') + 1 for q in atual['quadros'].values())
        if total < antes:
            raise RuntimeError(f'índice novo menor que o atual ({total} < {antes}): nada foi gravado')
    for q in quadros.values():
        q['cenas'] = ';'.join(q['cenas'])
    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    with open(SAIDA, 'w', encoding='utf-8') as f:
        json.dump({'_fonte': 'Copernicus Sentinel-2 L2A, acervo público sentinel-cogs (Element 84, AWS). Gerado por scripts/sentinel_cenas.py; não editar à mão.',
                   '_formato': 'cena = AAMMDD+satélite+sequência, nuvem %, sem imagem %, órbita',
                   'ate': hoje.isoformat(), 'ano_min': ANO_MIN, 'quadros': quadros}, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'gravado: {total} cenas em {len(quadros)} quadros, {os.path.getsize(SAIDA) // 1024} KB')


def autoteste():
    # cantos conferidos no próprio arquivo TIFF (tag 33922)
    for cod, certo in {'19LFJ': (32719, 600000, 8900020), '18LYQ': (32718, 699960, 9000040), '19LBL': (32719, 199980, 9100000),
                       '18MZS': (32718, 799980, 9200020), '19LDH': (32719, 399960, 8800000)}.items():
        assert canto(cod) == certo, (cod, canto(cod), certo)
    assert ler_nome('S2A_19LFJ_20180706_1_L2A') == ('180706A1', '20180706')
    assert ler_nome('lixo') is None
    assert juntar(['180706A0,3,0,39', '180706A1,1,0,39', '180706B0,9,0,96', '180701A0,2,0,96']) == \
        ['180701A0,2,0,96', '180706A1,1,0,39', '180706B0,9,0,96']
    assert orbita({'s2:product_uri': 'S2A_MSIL2A_20250806T151536_N0511_R096_T19LBL_x.SAFE'}) == 96
    uri = {'s2:product_uri': 'S2B_MSIL2A_20260804T145731_N0511_R082_T18LYR_x.SAFE'}
    assert nuvem_vale({'eo:cloud_cover': 2.1, **uri}) and not nuvem_vale({'eo:cloud_cover': 0.0, 'sentinel:valid_cloud_cover': False})
    print('autoteste ok')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--do-zero', action='store_true')
    ap.add_argument('--autoteste', action='store_true')
    a = ap.parse_args()
    autoteste() if a.autoteste else montar(a.do_zero)
