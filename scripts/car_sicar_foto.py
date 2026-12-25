#!/usr/bin/env python3
"""
Foto diária do SICAR nas UCs estaduais (migration 376; plano em
docs/car/plano-alerta-car-novo.md, Fase 1).

Roda FORA do banco, de propósito: são ~7.800 polígonos por dia (~6 MB) e
polígono de camada vetorial grande pelo pg_net já reiniciou a produção 3 vezes
(regra dura do CLAUDE.md). Aqui o runner do GitHub baixa o WFS do SICAR, o
banco recebe os imóveis pela API de gerenciamento (mesmo segredo do deploy) e
TODA a regra — o que cai na UC, o que é novo, cancelado, mudou de desenho ou
sumiu — fica em car_sicar_processar() (um lugar só).

Travas:
  - por UC, os códigos distintos baixados têm de ser exatamente o totalFeatures
    do SICAR (a contagem do JSON; a do XML para em 10.000) — senão NADA é
    processado e a execução fica registrada como falha;
  - coordenada fora da caixa do Acre (eixo trocado) derruba a execução;
  - escopo de UCs vem do banco (car_sicar_ucs_monitoradas), nunca do script.

Sem dado pessoal: o WFS público não traz nome nem CPF/CNPJ.

Modos:
  --autoteste   lógica pura com dado sintético, sem rede
  --seco        baixa e mostra o resumo, sem gravar
  (padrão)      baixa, grava e processa

Variáveis: SUPABASE_ACCESS_TOKEN (segredo do repositório), SUPABASE_REF.
"""
import argparse
import json
import os
import sys
import time

import requests

REF = os.environ.get('SUPABASE_REF', 'atqtybcsvepdabsvgaly')
WFS = 'https://geoserver.car.gov.br/geoserver/sicar/wfs'
# O runner do GitHub não conecta direto no SICAR (1ª execução, 20/12/2026: tempo
# esgotado na conexão — o servidor do governo não responde a esses IPs). O banco e
# o proxy do próprio SIGUC na Vercel alcançam; o pedido vai pelo proxy, o mesmo que
# o Mapa das UCs usa. CAR_DIRETO=1 pede direto (ex.: rodar de uma máquina no Brasil).
PROXY = os.environ.get('CAR_PROXY', 'https://siguc-ac.vercel.app/api/car-proxy')
DIRETO = os.environ.get('CAR_DIRETO') == '1'
TIPO = 'sicar:sicar_imoveis_ac'
PAGINA = 1000
UA = {'User-Agent': 'SIGUC-AC/1.0 (SEMA-AC; foto diaria do CAR nas UCs)'}
LOTE_BYTES = 1_200_000
CASAS = 6  # ~0,1 m: o hash do desenho fica estável entre um dia e outro
# Caixa do Acre com folga: coordenada fora disso = eixo trocado ou dado errado.
LON_MIN, LON_MAX, LAT_MIN, LAT_MAX = -75.5, -65.5, -12.5, -6.5
ATRIBUTOS = ['status_imovel', 'condicao', 'tipo_imovel', 'municipio', 'cod_municipio_ibge',
             'area', 'm_fiscal', 'dat_criacao', 'data_atualizacao']


# ── Supabase (API de gerenciamento) ─────────────────────────────────────
def sql(query):
    token = os.environ['SUPABASE_ACCESS_TOKEN']
    r = None
    for tentativa in range(5):
        r = requests.post(f'https://api.supabase.com/v1/projects/{REF}/database/query',
                          headers={'Authorization': f'Bearer {token}'},
                          json={'query': query}, timeout=300)
        if r.status_code < 500 and r.status_code != 429:
            break
        time.sleep(2 ** (tentativa + 1))
    if r.status_code >= 300:
        raise RuntimeError(f'SQL falhou ({r.status_code}): {r.text[:500]}')
    return r.json()


def lit(v):
    if v is None:
        return 'NULL'
    return "'" + str(v).replace("'", "''") + "'"


# ── SICAR ───────────────────────────────────────────────────────────────
def conferir_resposta(r):
    """Erro com a causa que o proxy informou (manutenção, recusa), não só o código HTTP."""
    if r.status_code >= 400:
        try:
            causa = r.json().get('error')
        except Exception:  # noqa: BLE001 — corpo que não é JSON
            causa = None
        if causa:
            raise RuntimeError(causa)
    r.raise_for_status()


def wfs_pagina(bbox, inicio, sessao=None):
    params = {
        'service': 'WFS', 'version': '1.1.0', 'request': 'GetFeature', 'typeName': TIPO,
        'outputFormat': 'application/json', 'maxFeatures': PAGINA, 'startIndex': inicio,
        # WFS 1.1.0 + BBOX do pedido em lon/lat com o CRS escrito (o BBOX do CQL é lat/lon — ver CLAUDE.md)
        'BBOX': '{:.6f},{:.6f},{:.6f},{:.6f},EPSG:4326'.format(*bbox),
    }
    s = sessao or requests
    url_wfs = requests.Request('GET', WFS, params=params).prepare().url
    erro = None
    for tentativa in range(4):
        try:
            if DIRETO:
                r = s.get(url_wfs, headers=UA, timeout=(30, 150))
            else:
                r = s.get(PROXY, params={'url': url_wfs}, headers=UA, timeout=(30, 150))
            texto = r.text
            if texto.lstrip().startswith('<'):
                raise RuntimeError('SICAR devolveu erro em XML: ' + texto[:300])
            conferir_resposta(r)
            return r.json()
        except Exception as e:  # noqa: BLE001 — repete e, na 4ª, desiste alto
            erro = e
            time.sleep(3 * (tentativa + 1))
    raise RuntimeError(f'SICAR falhou em startIndex={inicio}: {erro}')


def arredondar(coords):
    if isinstance(coords, (int, float)):
        return round(coords, CASAS)
    return [arredondar(c) for c in coords]


def conferir_coordenadas(geom, cod):
    def pontos(c):
        if c and isinstance(c[0], (int, float)):
            yield c
        else:
            for x in c:
                yield from pontos(x)
    for lon, lat, *_ in pontos(geom['coordinates']):
        if not (LON_MIN <= lon <= LON_MAX and LAT_MIN <= lat <= LAT_MAX):
            raise RuntimeError(f'{cod}: coordenada fora do Acre ({lon}, {lat}) — eixo trocado?')


def baixar_uc(uc, buscar=wfs_pagina):
    """Todos os imóveis do retângulo da UC. Devolve (dict cod→feição, total do SICAR, sem geometria)."""
    bbox = (uc['xmin'], uc['ymin'], uc['xmax'], uc['ymax'])
    p0 = buscar(bbox, 0)
    total = p0.get('totalFeatures') or p0.get('numberMatched')
    if not isinstance(total, int):
        raise RuntimeError(f"{uc['codigo']}: o SICAR não informou totalFeatures ({total!r})")
    feicoes = list(p0.get('features') or [])
    for inicio in range(PAGINA, total, PAGINA):
        feicoes.extend(buscar(bbox, inicio).get('features') or [])
    imoveis, sem_geom = {}, 0
    for f in feicoes:
        props = f.get('properties') or {}
        cod = props.get('cod_imovel')
        if not cod:
            continue
        g = f.get('geometry')
        if not g or g.get('type') not in ('Polygon', 'MultiPolygon'):
            sem_geom += 1
            imoveis.setdefault(cod, None)
            continue
        imoveis[cod] = {'props': {k: props.get(k) for k in ATRIBUTOS},
                        'geom': {'type': g['type'], 'coordinates': arredondar(g['coordinates'])}}
    if len(imoveis) != total:
        raise RuntimeError(f"{uc['codigo']}: baixados {len(imoveis)} distintos, o SICAR diz {total} — nada processado")
    for cod, im in imoveis.items():
        if im:
            conferir_coordenadas(im['geom'], cod)
    return imoveis, total, sem_geom


def valores(execucao, cod, im):
    g = json.dumps(im['geom'], separators=(',', ':'))
    p = json.dumps(im['props'], ensure_ascii=False, separators=(',', ':'))
    geom = f"ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON({lit(g)}), 4326)), 3))"
    return f"({lit(execucao)}, {lit(cod)}, {lit(p)}::jsonb, {geom})"


def gravar_staging(execucao, imoveis):
    lote, tam, n = [], 0, 0

    def enviar():
        nonlocal lote, tam, n
        if lote:
            sql('INSERT INTO car_sicar_staging (execucao_id, cod_imovel, props, geom) VALUES ' + ', '.join(lote))
            n += len(lote)
            lote, tam = [], 0
    for cod, im in imoveis.items():
        if not im:
            continue
        v = valores(execucao, cod, im)
        lote.append(v)
        tam += len(v)
        if tam > LOTE_BYTES:
            enviar()
    enviar()
    return n


def limpar_staging(execucao=None):
    onde = f'WHERE execucao_id = {lit(execucao)}' if execucao else ''
    sql(f'DELETE FROM car_sicar_staging_uc {onde}; DELETE FROM car_sicar_staging {onde};')


# ── CARs ligados a demandas ao IMAC fora das UCs da foto (migration 388) ─────
def situacao_por_codigo(cods, buscar):
    """Situação de cada CAR pelo código (só atributos, sem polígono). buscar(lote) -> features."""
    saida = []
    for i in range(0, len(cods), 60):
        lote = cods[i:i + 60]
        for f in buscar(lote):
            p = f.get('properties') or {}
            if p.get('cod_imovel') in lote and p.get('status_imovel'):
                saida.append({'cod_imovel': p['cod_imovel'], 'situacao': p['status_imovel'],
                              'tipo_imovel': p.get('tipo_imovel'), 'fonte': 'sicar_wfs_codigo'})
    return saida


def wfs_por_codigos(lote, sessao=None):
    lista = ','.join("'" + c.replace("'", "''") + "'" for c in lote)
    params = {'service': 'WFS', 'version': '1.1.0', 'request': 'GetFeature', 'typeName': TIPO,
              'outputFormat': 'application/json', 'maxFeatures': len(lote),
              'propertyName': 'cod_imovel,status_imovel,tipo_imovel', 'CQL_FILTER': f'cod_imovel IN ({lista})'}
    s = sessao or requests
    url_wfs = requests.Request('GET', WFS, params=params).prepare().url
    if DIRETO:
        r = s.get(url_wfs, headers=UA, timeout=(30, 150))
    else:
        r = s.get(PROXY, params={'url': url_wfs}, headers=UA, timeout=(30, 150))
    conferir_resposta(r)
    return r.json().get('features') or []


def imac_conferir_fora(sessao):
    cods = [r['c'] for r in sql('SELECT imac_car_codigos_fora() AS c') if r.get('c')]
    if not cods:
        return {'codigos': 0}
    sit = situacao_por_codigo(cods, lambda lote: wfs_por_codigos(lote, sessao))
    r = sql(f"SELECT imac_car_situacao_registrar({lit(json.dumps(sit))}::jsonb) AS r")[0]['r']
    return {'codigos': len(cods), 'resultado': r}


# ── Autoteste (sem rede) ────────────────────────────────────────────────
def autoteste():
    def quad(x, y, d=0.001):
        return {'type': 'Polygon', 'coordinates': [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]]}

    def fake(total, repetir=None, sem_geom=None):
        def buscar(_bbox, inicio):
            fs = []
            for i in range(inicio, min(inicio + PAGINA, total)):
                g = None if sem_geom == i else quad(-68.123456789, -9.5)
                fs.append({'properties': {'cod_imovel': f'AC-{i}', 'status_imovel': 'AT', 'nome': 'NÃO PODE'}, 'geometry': g})
            if repetir is not None and inicio == PAGINA:
                fs[0] = {'properties': {'cod_imovel': f'AC-{repetir}'}, 'geometry': quad(-68, -9.5)}
            return {'totalFeatures': total, 'features': fs}
        return buscar
    uc = {'codigo': 'UC-T', 'xmin': -69, 'ymin': -10, 'xmax': -68, 'ymax': -9}
    im, total, sg = baixar_uc(uc, fake(2500))
    assert total == 2500 and len(im) == 2500 and sg == 0
    assert im['AC-3']['geom']['coordinates'][0][0][0] == -68.123457, 'arredonda para 6 casas'
    assert 'nome' not in im['AC-3']['props'], 'só os atributos da lista'
    # página que repete um imóvel (e por isso perde outro) = contagem não fecha = falha alta
    try:
        baixar_uc(uc, fake(2500, repetir=5))
        raise AssertionError('deveria falhar')
    except RuntimeError as e:
        assert 'nada processado' in str(e)
    # imóvel sem geometria conta no total, mas não vai ao banco
    im, total, sg = baixar_uc(uc, fake(1200, sem_geom=7))
    assert sg == 1 and im['AC-7'] is None and len(im) == 1200
    # eixo trocado derruba
    def trocado(_b, _i):
        return {'totalFeatures': 1, 'features': [{'properties': {'cod_imovel': 'X'}, 'geometry': quad(-9.5, -68)}]}
    try:
        baixar_uc(uc, trocado)
        raise AssertionError('deveria falhar')
    except RuntimeError as e:
        assert 'fora do Acre' in str(e)
    v = valores('e', "AC-1'2", {'props': {'municipio': "Feijó d'Água"}, 'geom': quad(-68, -9)})
    assert "AC-1''2" in v and "d''Água" in v and 'ST_GeomFromGeoJSON' in v
    sit = situacao_por_codigo(['AC-A', 'AC-B'], lambda lote: [
        {'properties': {'cod_imovel': 'AC-A', 'status_imovel': 'CA', 'tipo_imovel': 'IRU', 'nome': 'NÃO PODE'}},
        {'properties': {'cod_imovel': 'AC-X', 'status_imovel': 'AT'}}])
    assert sit == [{'cod_imovel': 'AC-A', 'situacao': 'CA', 'tipo_imovel': 'IRU', 'fonte': 'sicar_wfs_codigo'}], sit
    class Resp:
        status_code = 503

        def json(self):
            return {'tipo': 'manutencao', 'error': 'SICAR em manutenção pela Dataprev'}
    try:
        conferir_resposta(Resp())
        raise AssertionError('deveria falhar')
    except RuntimeError as e:
        assert 'manutenção' in str(e)
    print('autoteste ok')


# ── Principal ───────────────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--autoteste', action='store_true')
    ap.add_argument('--seco', action='store_true')
    a = ap.parse_args()
    if a.autoteste:
        autoteste()
        return

    ucs = sql('SELECT * FROM car_sicar_ucs_monitoradas()')
    if not ucs:
        raise SystemExit('nenhuma UC monitorada — nada a fazer')
    execucao = None
    if not a.seco:
        # Execução anterior que ficou pela metade não segura nada (só há uma por vez: concurrency do workflow).
        sql("UPDATE car_sicar_execucoes SET situacao = 'falhou', observacao = coalesce(observacao, 'interrompida') "
            "WHERE situacao = 'baixando'")
        limpar_staging()
        execucao = sql("INSERT INTO car_sicar_execucoes (origem) VALUES ('github') RETURNING id")[0]['id']
    try:
        todos, por_uc, sem_geom = {}, [], 0
        sessao = requests.Session()
        for uc in ucs:
            im, total, sg = baixar_uc(uc, lambda b, i: wfs_pagina(b, i, sessao))
            print(f"[{uc['codigo']}] {uc['nome']}: {total} imóveis no retângulo ({sg} sem polígono)")
            por_uc.append({'codigo': uc['codigo'], 'total_sicar': total, 'baixados': len(im), 'sem_poligono': sg})
            sem_geom += sg
            for cod, f in im.items():
                if f or cod not in todos:
                    todos[cod] = f
        com_geom = sum(1 for f in todos.values() if f)
        print(f'Total: {len(todos)} imóveis distintos, {com_geom} com polígono, {sem_geom} sem polígono')
        if a.seco:
            return
        sql(f"UPDATE car_sicar_execucoes SET ucs = {lit(json.dumps(por_uc))}::jsonb WHERE id = {lit(execucao)}")
        n = gravar_staging(execucao, todos)
        print(f'Gravados no staging: {n}')
        r = sql(f'SELECT car_sicar_processar({lit(execucao)}) AS r')[0]['r']
        print('Processado:', json.dumps(r, ensure_ascii=False))
        # Análise dos CARs novos e aviso ao gestor (migration 379), ainda com o
        # staging cheio. Falhar aqui não desfaz a foto: fica anotado na execução.
        try:
            a2 = sql(f'SELECT car_sicar_pos_processar({lit(execucao)}) AS r')[0]['r']
            print('Análise e aviso:', json.dumps(a2, ensure_ascii=False))
        except Exception as e3:  # noqa: BLE001
            print(f'análise/aviso falhou: {e3}', file=sys.stderr)
            sql(f"UPDATE car_sicar_execucoes SET observacao = {lit(('análise/aviso falhou: ' + str(e3))[:500])} "
                f"WHERE id = {lit(execucao)}")
        limpar_staging(execucao)
        # Demandas ao IMAC com CAR fora das UCs da foto: situação pelo código. Falhar aqui não desfaz nada.
        try:
            print('Demandas ao IMAC (fora da foto):', json.dumps(imac_conferir_fora(sessao), ensure_ascii=False))
        except Exception as e4:  # noqa: BLE001
            print(f'conferência das demandas ao IMAC falhou: {e4}', file=sys.stderr)
    except Exception as e:  # noqa: BLE001
        print(f'FALHOU: {e}', file=sys.stderr)
        if execucao:
            try:
                sql(f"UPDATE car_sicar_execucoes SET situacao = 'falhou', concluida_em = now(), "
                    f"observacao = {lit(str(e)[:500])} WHERE id = {lit(execucao)} AND situacao = 'baixando'")
                limpar_staging(execucao)
            except Exception as e2:  # noqa: BLE001
                print(f'não consegui registrar a falha: {e2}', file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
