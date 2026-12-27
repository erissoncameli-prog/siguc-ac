#!/usr/bin/env python3
"""Laudos FICTÍCIOS para os testes da leitura do papel (Qualidade da Água).

O repositório é público: laudo de verdade traz nome, assinatura e registro de pessoas e não
entra aqui. Este script desenha a página no mesmo lugar em que o laboratório imprime (as
posições vêm do gabarito em tests/fixtures/agua-gabarito-quilab.js, medidas no papel) e a
estraga como um scanner de mesa: 200 dpi, página torta, borrão, grão e JPEG. Sem fonte
embutida: o arquivo só tem a imagem, como o que a mesa recebe.

Laboratório, números, valores e pessoas são inventados. Rios e municípios são os do cadastro,
porque o teste confere o lugar.

    python3 -I scripts/laudo_ficticio.py            grava os dois em tests/fixtures/laudos/
"""
import io
import pathlib
import time

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SAIDA = pathlib.Path(__file__).resolve().parent.parent / 'tests/fixtures/laudos'
FONTES = '/usr/share/fonts/truetype/liberation/LiberationSerif-'
L, A, S = 1654, 2338, 2          # A4 a 200 dpi; desenha em dobro e reduz, para a letra sair lisa
DATA = time.gmtime(0)              # data fixa: rodar de novo dá o mesmo arquivo
TINTA, FUNDO_CAB = (62, 62, 66), (221, 232, 240)

QUIMICA = ['Temperatura', 'D.B.O.', 'Nitrogênio Amoniacal', 'Nitrogênio Total', 'Fosforo Total',
           'Sólidos Totais Dissolvidos', 'Sólidos Suspensos', 'Nitrato', 'Ortofosfato Dissolvido',
           'Cloreto', 'Alcalinidade', 'Carbono Orgânico']
UNIDADES = ['ºC', 'mg/l O2', 'mg/l N', 'mg/l N', 'mg/l P', 'mg/l', 'mg/l', 'mg/l N', 'mg/l', 'mg/l Cl-', 'mg/l', 'mg/l']

# O segundo desce alguns pontos, como a folha posta torta no vidro, e tem o ANO impresso errado
# de propósito: é o que o leitor devolvia de um papel real, e não pode travar o lançamento.
LAUDOS = {
    'laudo-ficticio-1': dict(numero='9.001/2025', coleta='15/09/2025', recebimento='15/09/2025', hora='12:00h',
                             lugar='Rio Iquiri/ Senador Guiomard', desce=0, giro=0.12, semente=1,
                             quimica=['25,40', '4,00', '1,20', '2,50', '0,031', '18,60', '0,245', '0,30', '0,07', '5,00', '12,00', '3,00'],
                             micro=['14,00', '6,00']),
    'laudo-ficticio-2': dict(numero='9.002/2025', coleta='24/09/2095', recebimento='24/09/2025', hora='-',
                             lugar='Rio Purus / Santa Rosa', desce=4, giro=-0.1, semente=2,
                             quimica=['27,30', '3,00', '1,60', '4,20', '0,052', '96,00', '0,064', '0,25', '0,90', '7,00', '15,00', '2,40'],
                             micro=['21,00', '4,80']),
}


def fonte(tam, negrito=False):
    return ImageFont.truetype(f"{FONTES}{'Bold' if negrito else 'Regular'}.ttf", round(tam * S))


def pagina(d):
    im = Image.new('RGB', (L * S, A * S), 'white')
    p = ImageDraw.Draw(im)
    dy = d['desce']

    def linha(x0, y0, x1, y1):
        p.line([(x0 * S, (y0 + dy) * S), (x1 * S, (y1 + dy) * S)], fill=(80, 80, 84), width=2 * S)

    def faixa(x0, y0, x1, y1):
        p.rectangle([x0 * S, (y0 + dy) * S, x1 * S, (y1 + dy) * S], fill=FUNDO_CAB)

    def texto(x, y, t, tam=28, negrito=False, meio=False):
        """y = centro da linha, no papel."""
        p.text((x * S, (y + dy) * S), t, font=fonte(tam, negrito), fill=TINTA, anchor='mm' if meio else 'lm')

    def rotulado(x, y, rotulo, valor):
        texto(x, y, rotulo, negrito=True)
        texto(x + p.textlength(rotulo + ' ', font=fonte(28, True)) / S, y, valor)

    # marca d'água: três círculos claros atrás da tabela, como no papel timbrado
    for x, y, r in ((827, 1090, 560), (150, 1390, 260), (1500, 1390, 260)):
        p.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=(232, 233, 246))

    texto(1300, 185, 'LABORATÓRIO FICTÍCIO', 44, True, True)
    texto(827, 300, 'DOCUMENTO DE TESTE, SEM VALOR', 30, False, True)
    texto(824, 395, f"LAUDO ANALITICO Nº {d['numero']}", 46, True, True)

    # identificação
    ys = [441, 498, 592, 636, 680, 725, 769, 813]
    faixa(168, ys[0], 1526, ys[1])
    for y in ys:
        linha(168, y, 1526, y)
    for x in (168, 876, 1526):
        linha(x, ys[0], x, ys[-1])
    texto(522, 459, 'DADOS DO CLIENTE', 30, True, True)
    texto(1201, 462, 'DADOS DA AMOSTRA', 30, True, True)
    for y, (rot, val) in zip((516, 607, 652, 697, 741, 785), (
            ('Razão Social:', 'Cliente de Teste'), ('CPF/CNPJ:', '00.000.000/0000-00'), ('Endereço:', 'Rua de Teste, nº 0'),
            ('Bairro:', 'Centro'), ('Município:', 'Rio Branco - Acre'), ('CEP:', '00.000-000'))):
        rotulado(184, y, rot, val)
    for y, (rot, val) in zip((517, 612, 655, 700, 744, 789), (
            ('Data da Coleta:', d['coleta']), ('Recebimento no laboratório:', d['recebimento']), ('Hora da Coleta:', d['hora']),
            ('Procedência:', d['lugar']), ('Responsável pela coleta:', 'Pessoa de Teste'), ('Chuva nas ultimas 48hs:', 'Não'))):
        rotulado(894, y, rot, val)

    def tabela(titulo, ys, colunas, nomes, unidades, valores):
        faixa(colunas[0], ys[0], colunas[-1], ys[2])
        for y in ys:
            linha(colunas[0], y, colunas[-1], y)
        for i, x in enumerate(colunas):
            linha(x, ys[0] if i in (0, 3) else ys[1], x, ys[-1])
        meio = [(a + b) / 2 for a, b in zip(colunas, colunas[1:])]
        texto(847, (ys[0] + ys[1]) / 2, titulo, 38, True, True)
        for x, t in zip(meio, ('PARÂMETROS', 'UNIDADES', 'RESULTADOS')):
            texto(x, (ys[1] + ys[2]) / 2, t, 31, True, True)
        for i, (n, u, v) in enumerate(zip(nomes, unidades, valores)):
            y = (ys[2 + i] + ys[3 + i]) / 2
            texto(colunas[0] + 12, y, n, 28, True)
            texto(meio[1], y, u, 27, False, True)
            texto(1288, y + 1, v, 28, False, True)

    texto(172, 856, 'METODOLOGIA: texto de teste.', 25)
    tabela('ANÁLISE QUIMICA', [912, 965, 1006, 1046, 1084, 1123, 1161, 1200, 1239, 1277, 1315, 1354, 1392, 1430, 1470],
           [166, 663, 1048, 1523], QUIMICA, UNIDADES, d['quimica'])
    texto(172, 1514, 'METODOLOGIA: texto de teste.', 25)
    tabela('ANÁLISE MICROBIOLÓGICA', [1572, 1624, 1664, 1703, 1741], [164, 738, 1101, 1523],
           ['Coliformes Totais', 'Escherichia coli ou Col. termotolerantes'], ['NMP/100ml'] * 2, d['micro'])
    texto(172, 1808, 'LAUDO: documento inventado para teste automático.', 28)
    return im.resize((L, A), Image.LANCZOS)


def escanear(im, d):
    """Página torta, borrão e grão do scanner."""
    im = im.rotate(d['giro'], Image.BICUBIC, fillcolor='white').filter(ImageFilter.GaussianBlur(0.7))
    a = np.asarray(im).astype(np.float32)
    grao = np.random.default_rng(d['semente']).normal(0, 5, a.shape[:2])[..., None]
    escuro = (255 - a.mean(2, keepdims=True)) / 255      # o papel branco sai limpo; o grão fica na tinta e no fundo impresso
    return Image.fromarray(np.clip(a + grao * (0.15 + 2 * escuro), 0, 255).astype(np.uint8))


if __name__ == '__main__':
    SAIDA.mkdir(parents=True, exist_ok=True)
    for nome, d in LAUDOS.items():
        jpg = io.BytesIO()
        escanear(pagina(d), d).save(jpg, 'JPEG', quality=72)
        jpg.seek(0)
        arq = SAIDA / f'{nome}.pdf'
        Image.open(jpg).save(arq, 'PDF', resolution=200, title='Laudo fictício de teste', quality=72,
                             creationDate=DATA, modDate=DATA)
        print(arq.name, arq.stat().st_size // 1024, 'KB')
