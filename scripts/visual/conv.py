"""Ajudante da conversão de telas para a mesa (visual do DIMA).

extrair_style(pagina, css, cabecalho): move o 1º <style>…</style> da página para css/<css>.css
cores(texto): troca cores fixas comuns pelos tokens do tema (vale em CSS e em style="")
cabeca(pagina, css_extra): põe theme-color, mesa.css, css da tela e tema.js; body.mesa
"""
import re

import os
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')) + '/'

MAPA = {
    # neutros
    '#ffffff': 'var(--branco)', '#fff': 'var(--branco)', 'white': None,
    '#fafafa': 'var(--cinza-50)', '#f9fafb': 'var(--cinza-50)', '#f8fafc': 'var(--cinza-50)',
    '#f3f4f6': 'var(--cinza-100)', '#f1f5f9': 'var(--cinza-100)', '#f5f5f5': 'var(--cinza-100)',
    '#e5e7eb': 'var(--cinza-200)', '#e2e8f0': 'var(--cinza-200)', '#eee': 'var(--cinza-200)',
    '#d1d5db': 'var(--cinza-300)', '#cbd5e1': 'var(--cinza-300)', '#ddd': 'var(--cinza-300)',
    '#9ca3af': 'var(--cinza-400)', '#94a3b8': 'var(--cinza-400)', '#999': 'var(--cinza-400)',
    '#6b7280': 'var(--cinza-500)', '#64748b': 'var(--cinza-500)', '#888': 'var(--cinza-500)', '#666': 'var(--cinza-500)',
    '#4b5563': 'var(--cinza-600)', '#475569': 'var(--cinza-600)', '#555': 'var(--cinza-600)',
    '#374151': 'var(--cinza-700)', '#334155': 'var(--cinza-700)', '#444': 'var(--cinza-700)',
    '#1f2937': 'var(--cinza-800)', '#1e293b': 'var(--cinza-800)', '#333': 'var(--cinza-800)',
    '#111827': 'var(--cinza-900)', '#0f172a': 'var(--cinza-900)', '#111': 'var(--cinza-900)', '#222': 'var(--cinza-900)',
    # marca
    '#1f4e2c': 'var(--verde)', '#2d6a3f': 'var(--verde-medio)', '#0a1a0f': 'var(--cinza-900)',
    '#52b788': 'var(--verde-claro)', '#40916c': 'var(--verde-medio)', '#2d6a4f': 'var(--verde-medio)', '#1b4332': 'var(--verde)',
    # verdes de estado
    '#f0fdf4': 'var(--verde-bg)', '#dcfce7': 'var(--verde-bg)', '#d1fae5': 'var(--verde-bg)', '#ecfdf5': 'var(--verde-bg)',
    '#bbf7d0': 'var(--borda)', '#a7f3d0': 'var(--borda)', '#86efac': 'var(--borda)',
    '#166534': 'var(--sucesso)', '#065f46': 'var(--sucesso)', '#15803d': 'var(--sucesso)', '#047857': 'var(--sucesso)',
    '#059669': 'var(--sucesso)', '#16a34a': 'var(--sucesso)', '#10b981': 'var(--sucesso)', '#22c55e': 'var(--sucesso)',
    # vermelhos
    '#fef2f2': 'var(--erro-bg)', '#fee2e2': 'var(--erro-bg)', '#fecaca': 'var(--erro-borda)', '#fca5a5': 'var(--erro-borda)',
    '#991b1b': 'var(--erro)', '#b91c1c': 'var(--erro)', '#dc2626': 'var(--erro)', '#ef4444': 'var(--erro)', '#7f1d1d': 'var(--erro)',
    # âmbar
    '#fffbeb': 'var(--aviso-bg)', '#fef3c7': 'var(--aviso-bg)', '#fff7ed': 'var(--aviso-bg)', '#ffedd5': 'var(--aviso-bg)',
    '#fde68a': 'var(--alerta-borda)', '#fed7aa': 'var(--alerta-borda)', '#fcd34d': 'var(--alerta-borda)',
    '#92400e': 'var(--aviso)', '#9a3412': 'var(--aviso)', '#b45309': 'var(--aviso)', '#d97706': 'var(--aviso)',
    '#78350f': 'var(--aviso)', '#c2410c': 'var(--aviso)', '#ea580c': 'var(--aviso)', '#f59e0b': 'var(--aviso)',
    # azuis
    '#eff6ff': 'var(--azul-bg)', '#dbeafe': 'var(--azul-bg)', '#e0f2fe': 'var(--azul-bg)', '#bfdbfe': 'var(--info-borda)',
    '#1d4ed8': 'var(--info)', '#2563eb': 'var(--info)', '#1e40af': 'var(--info)', '#1e3a8a': 'var(--info)', '#0369a1': 'var(--info)',
    '#3b82f6': 'var(--info)',
    # roxo
    '#f5f3ff': 'var(--roxo-bg)', '#ede9fe': 'var(--roxo-bg)', '#7c3aed': 'var(--roxo)', '#6d28d9': 'var(--roxo)', '#5b21b6': 'var(--roxo)',
    # ouro
    '#c9a84c': 'var(--ouro)', '#f0cb6a': 'var(--ouro-claro)',
}
# variável que não existe no global.css (vira transparente)
VARS = {'var(--verde-c)': 'var(--pri-600)', 'var(--t1)': 'var(--txt)'}


def cores(txt):
    for a, b in VARS.items():
        txt = txt.replace(a, b)
    # texto branco (em botão/faixa colorida) fica branco nos dois temas: protege antes de trocar
    txt = re.sub(r'(?<![-\w])(color\s*:\s*)(#fff(?:fff)?|white)\b', r'\1@@BRANCO@@', txt, flags=re.I)

    def troca(m):
        h = m.group(0).lower()
        return MAPA.get(h) or m.group(0)
    # hex de 3 ou 6 dígitos, fora de ids de url (#abc em href não aparece em CSS/style)
    txt = re.sub(r'#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b', troca, txt)
    # background:#fff já coberto; "background:white"
    txt = re.sub(r'(background(?:-color)?\s*:\s*)white\b', r'\1var(--branco)', txt)
    return txt.replace('@@BRANCO@@', '#fff')


def cores_inline(html):
    """Só dentro de style="..." e de <style>; nunca em atributos SVG (fill/stroke ficam como estão)."""
    html = re.sub(r'style="([^"]*)"', lambda m: 'style="' + cores(m.group(1)) + '"', html)
    html = re.sub(r"style='([^']*)'", lambda m: "style='" + cores(m.group(1)) + "'", html)
    return html


def extrair_style(pagina, css, cabecalho):
    p = ROOT + 'pages/' + pagina + '.html'
    s = open(p, encoding='utf-8').read()
    a = s.index('<style>')
    b = s.index('</style>', a)
    corpo = s[a + len('<style>'):b].strip('\n')
    s = s[:a] + s[b + len('</style>'):].replace('\n\n\n', '\n\n')
    if s[a:a + 1] == '\n':
        s = s[:a] + s[a + 1:]
    open(p, 'w', encoding='utf-8').write(s)
    open(ROOT + 'css/' + css + '.css', 'w', encoding='utf-8').write('/* ' + cabecalho + ' */\n' + cores(corpo) + '\n')


def cabeca(pagina, csss):
    p = ROOT + 'pages/' + pagina + '.html'
    s = open(p, encoding='utf-8').read()
    if 'css/mesa.css' in s:
        return
    s = s.replace('<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">',
                  '<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">\n<meta name="theme-color" content="#F3F5F3">', 1)
    links = '<link rel="stylesheet" href="../css/mesa.css">\n' + ''.join(
        f'<link rel="stylesheet" href="../css/{c}.css">\n' for c in csss) + '<script src="../js/tema.js"></script>\n'
    m = re.search(r'<link rel="stylesheet" href="\.\./css/global\.css">\n', s)
    assert m, 'sem global.css'
    s = s[:m.end()] + links + s[m.end():]
    assert '<body>' in s, 'body com atributos?'
    s = s.replace('<body>', '<body class="mesa">', 1)
    open(p, 'w', encoding='utf-8').write(s)


def em_pagina(pagina, fn):
    p = ROOT + 'pages/' + pagina + '.html'
    s = open(p, encoding='utf-8').read()
    s2 = fn(s)
    open(p, 'w', encoding='utf-8').write(s2)
    return s2


def edit(caminho, trocas):
    """Troca exata de trechos num arquivo do repositório: falha (assert) se algum trecho não existir.
    caminho relativo à raiz; trocas = [(antigo, novo), ...] — troca TODAS as ocorrências de cada um."""
    p = caminho if os.path.isabs(caminho) else ROOT + caminho
    s = open(p, encoding='utf-8').read()
    for a, b in trocas:
        assert s.count(a) >= 1, (caminho, a[:70])
        s = s.replace(a, b)
    open(p, 'w', encoding='utf-8').write(s)
