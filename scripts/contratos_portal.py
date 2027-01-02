#!/usr/bin/env python3
"""Contratos da SEMA no Portal Nacional de Contratações Públicas (PNCP) → tabela ct_portal (migration 488).

Roda toda segunda-feira (.github/workflows/contratos-portal.yml). Só lê o portal e guarda o que achou; quem põe no cadastro é a pessoa,
na tela Contratos, depois de conferir.

O Estado publica com um CNPJ só, e a Secretaria é a unidade 23. A consulta de um ano inteiro passa do prazo do portal: por isso são
janelas de três meses, com repetição, e um pedido por segundo, que é o que ele aceita. Janela que falhar fica dita no banco ("incompleta"); nada do que já estava lá se apaga.

ITENS: o portal não liga item a contrato, só à compra, que pode servir a vários contratos. Os itens só entram quando os que a empresa
ganhou somam exatamente o valor do contrato. Senão ficam de fora: quantidade errada daria saldo errado.

O REGISTRO DO GITHUB É PÚBLICO: aqui só se escreve quantidade, nunca empresa, número ou valor. CPF não é guardado, nem o que vem no
nome do microempreendedor.

  python scripts/contratos_portal.py [--seco]      python scripts/contratos_portal.py --autoteste
"""
import collections
import concurrent.futures as cf
import datetime as dt
import json
import os
import re
import sys
import threading
import time

import requests

REF = os.environ.get('SUPABASE_REF', 'atqtybcsvepdabsvgaly')
CONSULTA = 'https://pncp.gov.br/api/consulta/v1'
COMPRAS = 'https://pncp.gov.br/api/pncp/v1'
CNPJ, UNIDADE = '63606479000124', '23'
DESDE = dt.date(2024, 1, 1)   # antes disso o Estado não publicava lá
MIUDAS = {'a', 'as', 'o', 'os', 'e', 'de', 'da', 'das', 'do', 'dos', 'em', 'na', 'no', 'para', 'por', 'com'}
RITMO = 1.0
_fila, _proximo = threading.Lock(), 0.0
FALHAS = collections.Counter()   # por que a pergunta sobre uma compra não teve resposta: só o tipo do erro, nunca o endereço
SIGLAS = {'me', 'epp', 'mei', 's/a', 's.a', 's.a.', 'sa', 'ti', 'rh', 'bndes'}


def esperar_a_vez():
    """Um pedido por segundo, somando todos: o portal recusa quem pergunta depressa (HTTP 429, visto no primeiro teste)."""
    global _proximo
    with _fila:
        agora = time.monotonic()
        vez = max(agora, _proximo)
        _proximo = vez + RITMO
    time.sleep(vez - agora)


def segurar(segundos):
    """O portal pediu calma: ninguém pergunta antes disso."""
    global _proximo
    with _fila:
        _proximo = max(_proximo, time.monotonic() + segundos)


def pedir(url, tentativas=5, prazo=60, **parametros):
    """JSON do portal. Sem conteúdo (204) ou inexistente (404) é lista vazia; falha de verdade é exceção."""
    erro = ''
    for t in range(tentativas):
        esperar_a_vez()
        try:
            r = requests.get(url, params=parametros, timeout=prazo, headers={'Accept': 'application/json', 'User-Agent': 'consulta-dados-abertos'})
            if r.status_code in (204, 404):
                return None
            if r.status_code == 200:
                return r.json()
            erro = f'HTTP {r.status_code}'
            if r.status_code == 429:
                pediu = r.headers.get('Retry-After') or ''
                segurar(min(int(pediu), 180) if pediu.isdigit() else 20 * (t + 1))
                continue
        except (requests.RequestException, ValueError) as e:
            erro = type(e).__name__
        time.sleep(3 * (t + 1))
    raise RuntimeError(erro)


def janelas(de, ate):
    """Trimestres de `de` até `ate`, o último cortado em `ate`."""
    r = []
    while de <= ate:
        m = (de.month - 1) // 3 * 3 + 4
        prox = dt.date(de.year + (m > 12), m - 12 if m > 12 else m, 1)
        r.append((de, min(prox - dt.timedelta(days=1), ate)))
        de = prox
    return r


def limpo(t, n):
    return re.sub(r'\s+', ' ', str(t or '')).strip()[:n].strip()


def sem_cpf(t):
    return re.sub(r'\s+', ' ', re.sub(r'\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b', '', str(t or ''))).strip(' -')


def nome_empresa(t):
    """Tudo em maiúsculas vira nome de gente ler; nome já escrito com minúsculas fica como está."""
    s = limpo(sem_cpf(t), 160)
    if s != s.upper():
        return s
    def palavra(i, p):
        if i and p in MIUDAS:
            return p
        if p in SIGLAS or '&' in p or (len(p) < 5 and not re.search('[aeiouáéíóúâêôãõ]', p)):
            return p.upper() if p != 'ltda' else 'Ltda'
        return re.sub(r"(^|[-'’(/.])(\w)", lambda m: m[1] + m[2].upper(), p)
    return ' '.join(palavra(i, p) for i, p in enumerate(s.lower().split(' ')))


def numero(x):
    """'CONTRATO Nº 051', 2024 → '051/2024'. Número que já traz o ano fica."""
    s = limpo(x.get('numeroContratoEmpenho'), 60)
    m = re.search(r'(\d{1,9})\s*/\s*(\d{4})', s) or re.search(r'\d{1,9}', s)
    if not m:
        return s[:40] or '?'
    return f'{m[1]}/{m[2]}' if m.re.groups else f"{m[0]}/{x.get('anoContrato')}"


def dia(t):
    return str(t)[:10] if re.match(r'\d{4}-\d{2}-\d{2}', str(t or '')) else None


def origem(h):
    m = limpo(h.get('modalidadeNome'), 60).replace(' - ', ' ').lower().capitalize()
    n = limpo(h.get('numeroCompra'), 50)
    return limpo(f"{m} {n}/{h.get('anoCompra')}" if re.fullmatch(r'\d+', n) else f'{m}, {n}' if n else m, 120) or None


def itens_do_contrato(itens, valor):
    """itens: [(item da compra, resultado da empresa)]. Só vale se somam o valor do contrato; um item só, de uma unidade, não diz nada de novo."""
    if not itens or not valor or abs(sum(float(r.get('valorTotalHomologado') or 0) for _, r in itens) - float(valor)) >= 1:
        return []
    r, nomes = [], {}
    for i, k in itens:
        q, p = float(k.get('quantidadeHomologada') or 0), float(k.get('valorUnitarioHomologado') or 0)
        if q <= 0:
            return []
        d = limpo(i.get('descricao'), 280)
        nomes[d.lower()] = nomes.get(d.lower(), 0) + 1
        if nomes[d.lower()] > 1:   # a compra repete a descrição: o número do item separa um do outro
            d = f"{d} (item {i.get('numeroItem')})"
        r.append({'descricao': d or f"Item {i.get('numeroItem')}", 'unidade': limpo(i.get('unidadeMedida'), 30).lower() or 'unidade', 'quantidade': q, 'preco': p, 'servico': i.get('materialOuServico') == 'S'})
    return [] if len(r) == 1 and r[0]['quantidade'] == 1 else r


def compra(x):
    m = re.fullmatch(r'(\d{14})-\d+-(\d+)/(\d{4})', x.get('numeroControlePncpCompra') or '')
    return (m[1], m[3], int(m[2])) if m else None


def detalhar(x, hoje):
    """Cabeçalho da compra (modalidade, lei) e, só para contrato valendo, os itens que a empresa ganhou."""
    c, h, itens = compra(x), {}, []
    if c:
        try:
            h = pedir(f'{CONSULTA}/orgaos/{c[0]}/compras/{c[1]}/{c[2]}', prazo=20) or {}
            if (dia(x.get('dataVigenciaFim')) or '') >= hoje and float(x.get('valorGlobal') or 0) > 1:
                base = f'{COMPRAS}/orgaos/{c[0]}/compras/{c[1]}/{c[2]}/itens'
                todos = pedir(base, prazo=20, pagina=1, tamanhoPagina=200) or []
                if len(todos) <= 60:   # compra enorme é ata de registro de preços: a soma nunca bate com um contrato só
                    for i in todos:
                        if i.get('temResultado'):
                            for k in pedir(f"{base}/{i['numeroItem']}/resultados", prazo=20) or []:
                                if re.sub(r'\D', '', k.get('niFornecedor') or '') == x.get('niFornecedor'):
                                    itens.append((i, k))
        except RuntimeError as e:
            FALHAS[str(e)] += 1
            return {**linha(x, h, []), 'mudou_la': ''}   # entra do mesmo jeito, sem os itens, e na próxima semana se pergunta de novo
    return linha(x, h, itens)


def linha(x, h, itens):
    valor = float(x.get('valorGlobal') or 0)
    parcelas = int(x.get('numeroParcelas') or 1)
    processo = limpo(x.get('processo'), 60)
    pj = x.get('tipoPessoa') == 'PJ' and re.fullmatch(r'\d{14}', x.get('niFornecedor') or '')
    return {
        'controle': x['numeroControlePNCP'], 'numero': numero(x), 'empresa': nome_empresa(x.get('nomeRazaoSocialFornecedor')) or 'Sem nome no portal', 'cnpj': x['niFornecedor'] if pj else None,
        'objeto': limpo(sem_cpf(x.get('objetoContrato')), 1000) or None, 'processo': processo if re.fullmatch(r'\d{4}\.\d{6}\.\d{5}/\d{4}-\d{2}', processo) else None,
        'servico': (x.get('categoriaProcesso') or {}).get('nome') not in ('Compras', None), 'origem': origem(h) if h else None, 'lei': '14133' if '14.133' in ((h.get('amparoLegal') or {}).get('nome') or '') else None,
        'valor': round(valor, 2) if valor > 1 else None,   # acordo sem custo sai no portal com R$ 0,00 ou R$ 0,01
        'valor_mensal': round(float(x.get('valorParcela') or 0), 2) if parcelas > 1 and abs(float(x.get('valorParcela') or 0) * parcelas - valor) < parcelas else None,
        'assinado_em': dia(x.get('dataAssinatura')), 'inicio': dia(x.get('dataVigenciaInicio')), 'fim': dia(x.get('dataVigenciaFim')),
        'mudou_la': str(x.get('dataAtualizacaoGlobal') or x.get('dataAtualizacao') or ''), 'itens': itens_do_contrato(itens, valor),
    }


def sql(q):
    r = None
    for t in range(5):
        r = requests.post(f'https://api.supabase.com/v1/projects/{REF}/database/query', headers={'Authorization': f"Bearer {os.environ['SUPABASE_ACCESS_TOKEN']}"}, json={'query': q}, timeout=120)
        if r.status_code < 500 and r.status_code != 429:
            break
        time.sleep(2 ** (t + 1))
    if r.status_code >= 300:
        raise RuntimeError(f'o banco recusou ({r.status_code})')   # sem o texto: ele pode trazer a linha recusada
    return r.json()


def buscar(hoje):
    """{controle: registro} dos contratos, e quantas janelas falharam. Nota de empenho não é contrato e fica de fora."""
    def uma(j):
        r, pagina = [], 1
        while True:
            d = pedir(f'{CONSULTA}/contratos', dataInicial=j[0].strftime('%Y%m%d'), dataFinal=j[1].strftime('%Y%m%d'), cnpjOrgao=CNPJ, codigoUnidadeAdministrativa=UNIDADE, pagina=pagina, tamanhoPagina=500)
            r += (d or {}).get('data') or []
            if not d or pagina >= int(d.get('totalPaginas') or 1):
                return r
            pagina += 1
    achados, falhas = {}, 0
    with cf.ThreadPoolExecutor(3) as ex:
        for f in cf.as_completed([ex.submit(uma, j) for j in janelas(DESDE, hoje)]):
            try:
                for x in f.result():
                    if str((x.get('unidadeOrgao') or {}).get('codigoUnidade')) == UNIDADE and 'empenho' not in ((x.get('tipoContrato') or {}).get('nome') or '').lower():
                        achados[x['numeroControlePNCP']] = x
            except RuntimeError as e:
                falhas += 1
                print(f'::warning::uma janela de três meses não respondeu ({e})')
    return achados, falhas


def principal(seco):
    hoje = dt.datetime.now(dt.timezone(dt.timedelta(hours=-5))).date()
    achados, falhas = buscar(hoje)
    print(f'{len(achados)} contratos no portal; {falhas} janelas sem resposta')
    if not achados:
        if not seco:
            sql("SELECT _ct_portal_gravar('[]'::jsonb, true)")
        raise SystemExit('Nada veio do portal: nada foi mudado.')
    ja = {} if seco else {l['controle']: l['mudou_la'] for l in sql('SELECT controle, mudou_la FROM ct_portal')}
    # só se pergunta de novo sobre o que é novo, mudou lá ou ainda vale e está sem itens
    novos = [x for k, x in achados.items() if ja.get(k) != str(x.get('dataAtualizacaoGlobal') or x.get('dataAtualizacao') or '')]
    with cf.ThreadPoolExecutor(4) as ex:
        linhas = list(ex.map(lambda x: detalhar(x, hoje.isoformat()), novos))
    valendo = [l for l in linhas if (l['fim'] or '') >= hoje.isoformat()]
    print(f"{len(linhas)} novos ou mudados; {len(valendo)} valendo pela data do portal; {sum(1 for l in valendo if l['itens'])} com itens que fecham com o valor")
    if FALHAS:
        print('::warning::compras sem resposta do portal (entram sem itens, e na próxima semana se pergunta de novo):', dict(FALHAS))
    if seco:
        return
    corpo = json.dumps(linhas, ensure_ascii=False)
    if '$pncp$' in corpo:
        raise SystemExit('texto inesperado no portal: nada foi gravado')
    r = sql(f"SELECT _ct_portal_gravar($pncp${corpo}$pncp$::jsonb, {'true' if falhas else 'false'}) AS r")
    print('gravado:', json.dumps(r[0]['r'], ensure_ascii=False))


def autoteste():
    def confere(c, o):
        if not c:
            raise SystemExit('FALHOU: ' + o)
        print('ok  ' + o)
    j = janelas(dt.date(2024, 1, 1), dt.date(2025, 2, 10))
    confere([(a.isoformat(), b.isoformat()) for a, b in j][-2:] == [('2024-10-01', '2024-12-31'), ('2025-01-01', '2025-02-10')] and len(j) == 5, 'janelas de três meses, a última até hoje')
    global RITMO
    RITMO, t0 = 0.05, time.monotonic()
    with cf.ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda _: esperar_a_vez(), range(6)))
    segurar(0.2)
    esperar_a_vez()
    confere(0.4 <= time.monotonic() - t0 < 1.5, 'um pedido por vez, e todos esperam quando o portal pede calma')
    confere(numero({'numeroContratoEmpenho': 'CONTRATO Nº 051', 'anoContrato': 2024}) == '051/2024' and numero({'numeroContratoEmpenho': '12 / 2025', 'anoContrato': 2026}) == '12/2025', 'número com o ano')
    confere(nome_empresa('EMPRESA EXEMPLO DE ÁGUA LTDA') == 'Empresa Exemplo de Água Ltda' and nome_empresa('FULANO DE TAL 12345678909') == 'Fulano de Tal' and nome_empresa('Posto do Zé Ltda') == 'Posto do Zé Ltda', 'nome legível, sem o CPF do microempreendedor')
    x = {'numeroControlePNCP': '1', 'numeroContratoEmpenho': '7', 'anoContrato': 2026, 'tipoPessoa': 'PF', 'niFornecedor': '12345678909', 'nomeRazaoSocialFornecedor': 'FULANO', 'valorGlobal': 1200, 'numeroParcelas': 12, 'valorParcela': 100, 'processo': '99', 'dataVigenciaFim': '2027-01-01'}
    l = linha(x, {'modalidadeNome': 'Pregão - Eletrônico', 'numeroCompra': '90', 'anoCompra': 2026, 'amparoLegal': {'nome': 'Lei 14.133/2021, Art. 28, I'}}, [])
    confere(l['cnpj'] is None and '12345678909' not in json.dumps(l), 'CPF de pessoa física não é guardado')
    confere(l['valor_mensal'] == 100 and l['origem'] == 'Pregão eletrônico 90/2026' and l['lei'] == '14133' and l['processo'] is None, 'parcela, origem e lei; processo fora do formato do SEI fica vazio')
    confere(linha({**x, 'valorGlobal': 0.01}, {}, [])['valor'] is None, 'acordo sem custo não tem valor')
    def it(n, q, p, d='Coleta de água'):
        return {'numeroItem': n, 'descricao': d, 'unidadeMedida': 'UNIDADE', 'materialOuServico': 'S'}, {'quantidadeHomologada': q, 'valorUnitarioHomologado': p, 'valorTotalHomologado': q * p}
    confere([i['descricao'] for i in itens_do_contrato([it(1, 2, 50), it(2, 3, 10)], 130)] == ['Coleta de água', 'Coleta de água (item 2)'], 'itens que fecham com o valor entram; descrição repetida ganha o número')
    confere(itens_do_contrato([it(1, 2, 50)], 90) == [] and itens_do_contrato([it(1, 1, 90)], 90) == [], 'soma diferente ou uma unidade só: sem itens')


if __name__ == '__main__':
    autoteste() if '--autoteste' in sys.argv else principal('--seco' in sys.argv)
