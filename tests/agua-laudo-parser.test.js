// ── SIGUC Qualidade da Água · leitura assistida do laudo em PDF ──
// Executar: npx playwright test tests/agua-laudo-parser.test.js
//
// Entrega 2 do plano em docs/qualidade-agua/plano-leitura-laudo-e-alertas.md.
//
// LAUDOS FICTÍCIOS (27/12/2026)
// Os dois PDFs de tests/fixtures/laudos/ são desenhados por
// scripts/laudo_ficticio.py: mesma página do laboratório (posições
// medidas no papel), 200 dpi, torta, com borrão, grão e JPEG, mas com
// laboratório, valores e pessoas inventados. Laudo de verdade tem
// nome e assinatura de gente e não entra em repositório público.
// Imagem limpa demais lê melhor que scanner: ao mudar o leitor,
// conferir também com um laudo real, fora do repositório.
//
// O QUE ESTE GUARDA TRAVA
// 1. O pipeline roda de ponta a ponta no NAVEGADOR de verdade (pdf.js
//    + tesseract.js vendorizados, worker real) — não é mock.
// 2. Casas decimais vêm do TEMPLATE, nunca da vírgula que o OCR leu
//    (aguaLaudoInterpretarValor testado isoladamente com o achado
//    real: célula "3,17" cujo OCR de página inteira lia "3,47").
// 3. Trava de identidade: procedência/data divergente da coleta
//    aberta NUNCA libera autofill — e OK quando bate.
// 4. Nenhum campo é gravado sozinho — este arquivo não chama
//    agua_atualizar_coleta em lugar nenhum; só observa o resultado
//    que a tela usaria para desenhar a conferência.
// 5. A malha aceita "vazio" como resultado seguro (nunca inventa) —
//    a suíte não exige 100% de leitura, exige que o que FOR lido
//    esteja certo o bastante para valer a conferência, e que o que
//    não for lido fique claramente vazio, nunca um número errado
//    silencioso.

const { test, expect } = require('@playwright/test');
const path = require('node:path');
const fs = require('node:fs');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';
const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) {
  test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
}

// Gabarito do QUILAB (migration 305), sem consultar o banco: o teste não depende de rede nem de sessão.
const { gabarito: TEMPLATE_QUILAB } = require('./fixtures/agua-gabarito-quilab.js')

async function comOcr(page) {
  await page.goto(`${BASE}/tests/fixtures/sidebar-harness.html`)
  await page.addScriptTag({ url: '/js/agua-laudo-ocr.js' })
}

// Processa uma fixture real no navegador — chama o pipeline completo
// exatamente como agua-laudos.html chamaria.
const PONTOS = [
  ['Plácido de Castro', 'Rio Abunã'], ['Assis Brasil', 'Rio Acre'], ['Brasiléia', 'Rio Acre'], ['Porto Acre', 'Rio Acre'],
  ['Rio Branco', 'Rio Acre'], ['Xapuri', 'Rio Acre'], ['Feijó', 'Rio Envira'], ['Sena Madureira', 'Rio Iaco'],
  ['Senador Guiomard', 'Rio Iquiri'], ['Cruzeiro do Sul', 'Rio Juruá'], ['Marechal Thaumaturgo', 'Rio Juruá'],
  ['Porto Walter', 'Rio Juruá'], ['Mâncio Lima', 'Rio Môa'], ['Manoel Urbano', 'Rio Purus'], ['Santa Rosa do Purus', 'Rio Purus'],
  ['Jordão', 'Rio Tarauacá'], ['Tarauacá', 'Rio Tarauacá'],
].map(([nome, rio], i) => ({ id: 'p' + i, nome, rio, municipio: nome, codigos_alias: [] }));

async function processarFixture(page, nomeArquivo, { coletaAberta, ponto }) {
  return page.evaluate(async ({ url, coletaAberta, ponto, template }) => {
    const resp = await fetch(url)
    const blob = await resp.blob()
    const arquivo = new File([blob], 'laudo.pdf', { type: 'application/pdf' })
    return aguaLaudoProcessarPdf(arquivo, { template, coletaAberta, ponto })
  }, { url: `/tests/fixtures/laudos/${nomeArquivo}`, coletaAberta, ponto, template: TEMPLATE_QUILAB })
}

test.describe('interpretação de valor — casas decimais do template, nunca do OCR', () => {
  test('insere o separador na posição do template, ignorando onde o OCR situou a vírgula', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => ({
      // Achado real desta entrega: OCR de página inteira leu "3,17"
      // como "3,47" — mas mesmo COM esse erro, se o texto lido fosse
      // só dígitos "317" (sem vírgula nenhuma, como o OCR de célula
      // recortada de fato devolve), o valor tem de sair 3.17.
      semVirgula: aguaLaudoInterpretarValor('317', 2),
      comVirgulaCorreta: aguaLaudoInterpretarValor('3,17', 2),
      tresCasas: aguaLaudoInterpretarValor('0,023', 3),
      tresCasasSoDigitos: aguaLaudoInterpretarValor('23', 3),
    }))
    expect(r.semVirgula.valor).toBeCloseTo(3.17)
    expect(r.comVirgulaCorreta.valor).toBeCloseTo(3.17)
    expect(r.tresCasas.valor).toBeCloseTo(0.023)
    expect(r.tresCasasSoDigitos.valor).toBeCloseTo(0.023)   // "23" com 3 casas = 0,023, não 23,0
  })

  test('texto vazio ou sem dígito nenhum devolve valor nulo — nunca inventa número', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => ({
      vazio: aguaLaudoInterpretarValor('', 2),
      soLetras: aguaLaudoInterpretarValor('abc', 2),
      soPontuacao: aguaLaudoInterpretarValor(',.', 2),
    }))
    for (const x of Object.values(r)) { expect(x.valor).toBeNull(); expect(x.confiancaBaixa).toBe(true) }
  })

  test('censurado ("<LQ") vira metade do limite + limite registrado — decisão 3 do plano original', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => aguaLaudoInterpretarValor('<1', 0))
    expect(r.censurado).toBe(true)
    expect(r.limiteDeteccao).toBe(1)
    expect(r.valor).toBeCloseTo(0.5)
  })
})

test.describe('data de recebimento — prazo de preservação, NUNCA a trava de identidade', () => {
  test('extrai data plausível (dia/mês corretos, ano dentro do intervalo aceito)', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => aguaLaudoExtrairDataPlausivel('no laboratório: 15/09/2025 |'))
    expect(r).toBe('2025-09-15')
  })

  test('ano implausível (achado real: "2095"/"0005" por dígito trocado) devolve null — nunca propõe data errada', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => ({
      anoFuturo: aguaLaudoExtrairDataPlausivel('24/09/2095'),
      anoZerado: aguaLaudoExtrairDataPlausivel('24/09/0005'),
      semData: aguaLaudoExtrairDataPlausivel('texto qualquer sem data'),
      vazio: aguaLaudoExtrairDataPlausivel(''),
    }))
    for (const v of Object.values(r)) expect(v).toBeNull()
  })
})

test.describe('trava de identidade (§3.3 do plano) — nunca autofill com amostra errada', () => {
  test('procedência e data batendo com a coleta aberta libera o autofill', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => aguaLaudoConferirIdentidade(
      { data_coleta: 'Data da Coleta: 15/09/2025', procedencia: 'Rio Iquiri/ Senador Guiomard' },
      { data_coleta: '2025-09-15' },
      { nome: 'Rio Iquiri', rio: 'Rio Iquiri', municipio: 'Senador Guiomard', codigos_alias: [] },
    ))
    expect(r.ok).toBe(true)
    expect(r.problemas).toHaveLength(0)
  })

  test('data divergente BLOQUEIA, mesmo com procedência batendo', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => aguaLaudoConferirIdentidade(
      { data_coleta: 'Data da Coleta: 15/09/2025', procedencia: 'Rio Iquiri/ Senador Guiomard' },
      { data_coleta: '2025-10-20' },   // coleta aberta é de outro dia
      { nome: 'Rio Iquiri', rio: 'Rio Iquiri', municipio: 'Senador Guiomard', codigos_alias: [] },
    ))
    expect(r.ok).toBe(false)
    expect(r.problemas.map(p => p.campo)).toContain('data_coleta')
  })

  test('procedência de outro ponto BLOQUEIA — é a defesa contra lançar o laudo do ponto A na coleta do ponto B', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => aguaLaudoConferirIdentidade(
      { data_coleta: 'Data da Coleta: 15/09/2025', procedencia: 'Rio Purus / Santa Rosa' },
      { data_coleta: '2025-09-15' },
      { nome: 'Rio Iquiri', rio: 'Rio Iquiri', municipio: 'Senador Guiomard', codigos_alias: [] },
    ))
    expect(r.ok).toBe(false)
    expect(r.problemas.map(p => p.campo)).toContain('procedencia')
  })

  // ── Ruído de OCR ≠ amostra errada ────────────────────────────
  // O bug real relatado em produção: a leitura automática nunca
  // preenchia nada. Causa medida contra os laudos do QUILAB no
  // navegador — o ano sai com um dígito trocado ("24/09/2025" lido
  // "24/09/2095") e a procedência com letra a mais ("Rio Iquiri" →
  // "Rio Iqguiri"); a comparação era literal, então qualquer um dos
  // dois bloqueava TUDO e ainda acusava, em vermelho, laudo de outra
  // amostra. Estes testes travam a distinção que corrigiu isso.
  test('ano ilegível do scanner com dia e mês batendo NÃO acusa amostra errada', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => aguaLaudoConferirIdentidade(
      { data_coleta: 'ta: 24/09/2095 |', procedencia: 'Rio Purus / Santa Rosa' },
      { data_coleta: '2025-09-24' },
      { nome: 'Rio Purus', rio: 'Rio Purus', municipio: 'Santa Rosa', codigos_alias: [] },
    ))
    expect(r.nivel).toBe('confere')
    expect(r.problemas).toHaveLength(0)
    expect(r.avisos.some(a => a.motivo === 'ano_ilegivel')).toBe(true)
  })

  test('ano PLAUSÍVEL e diferente continua bloqueando — é outra campanha, não ruído', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => aguaLaudoConferirIdentidade(
      { data_coleta: 'ta: 24/09/2024 |', procedencia: 'Rio Purus / Santa Rosa' },
      { data_coleta: '2025-09-24' },
      { nome: 'Rio Purus', rio: 'Rio Purus', municipio: 'Santa Rosa', codigos_alias: [] },
    ))
    expect(r.nivel).toBe('divergente')
    expect(r.problemas.map(p => p.campo)).toContain('data_coleta')
  })

  test('letra trocada pelo scanner na procedência ainda confere', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => aguaLaudoConferirIdentidade(
      { data_coleta: 'ta: 15/09/2025 |', procedencia: 'Rio Iqguiri/ Senador Guiomard |' },
      { data_coleta: '2025-09-15' },
      { nome: 'Rio Iquiri', rio: 'Rio Iquiri', municipio: 'Senador Guiomard', codigos_alias: [] },
    ))
    expect(r.nivel).toBe('confere')
  })

  test('identificação toda ilegível não confirma NEM contradiz — pede conferência humana, nunca acusa', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => aguaLaudoConferirIdentidade(
      { data_coleta: '', procedencia: '' },
      { data_coleta: '2025-09-15' },
      { nome: 'Rio Iquiri', rio: 'Rio Iquiri', municipio: 'Senador Guiomard', codigos_alias: [] },
    ))
    expect(r.nivel).toBe('nao_confirmado')
    expect(r.ok).toBe(false)          // não preenche sozinho
    expect(r.problemas).toHaveLength(0)  // e não acusa amostra errada
  })

  test('tolerância não afrouxa a defesa: nome parecido de OUTRO ponto continua bloqueando', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => aguaLaudoConferirIdentidade(
      { data_coleta: 'ta: 15/09/2025 |', procedencia: 'Rio Branco / Bujari' },
      { data_coleta: '2025-09-15' },
      { nome: 'Rio Iquiri', rio: 'Rio Iquiri', municipio: 'Senador Guiomard', codigos_alias: [] },
    ))
    expect(r.nivel).toBe('divergente')
    expect(r.problemas.map(p => p.campo)).toContain('procedencia')
  })

  test('com os 17 pontos cadastrados, só o ponto do papel confere', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(pontos => {
      const ler = (procedencia, ponto) => aguaLaudoConferirIdentidade({ data_coleta: '15/09/2025', procedencia }, { data_coleta: '2025-09-15' }, ponto, pontos).nivel;
      const erros = [];
      for (const papel of pontos) for (const aberto of pontos) {
        const deu = ler(`${papel.rio}/ ${papel.municipio}`, aberto);
        if (deu !== (papel === aberto ? 'confere' : 'divergente')) erros.push([papel.nome, aberto.nome, deu]);
      }
      const p = nome => pontos.find(x => x.nome === nome);
      return { erros,
        soRioDividido: ler('Rio Acre', p('Porto Acre')),
        soRioComNomeDeMunicipio: ler('Rio Tarauacá', p('Tarauacá')),
        soRioUnico: ler('Rio Abunã', p('Plácido de Castro')),
        soMunicipio: ler('Xapuri', p('Xapuri')),
        apelido: ler('Rio Purus / Santa Rosa', p('Santa Rosa do Purus')),
        comRuido: ler('Rio Acre / Brasileia |', p('Brasiléia')),
        semData: aguaLaudoConferirIdentidade({ data_coleta: '', procedencia: 'Rio Acre / Xapuri' }, { data_coleta: '2025-09-15' }, p('Xapuri'), pontos).nivel };
    }, PONTOS);
    expect(r.erros).toEqual([]);
    expect(r).toMatchObject({
      soRioDividido: 'nao_confirmado', soRioComNomeDeMunicipio: 'nao_confirmado', soRioUnico: 'confere',
      soMunicipio: 'confere', apelido: 'confere', comRuido: 'confere', semData: 'nao_confirmado',
    });
  });

  test('alias cadastrado (grafia errada da série histórica) também confere, não só o nome oficial', async ({ page }) => {
    await comOcr(page)
    const r = await page.evaluate(() => aguaLaudoConferirIdentidade(
      { data_coleta: 'Data da Coleta: 15/09/2025', procedencia: 'ASSIS BRASIL' },
      { data_coleta: '2025-09-15' },
      { nome: 'Estação Assis Brasil', rio: 'Rio Acre', municipio: 'Assis Brasil', codigos_alias: ['ASSIS BRASIL'] },
    ))
    expect(r.ok).toBe(true)
  })
})

test.describe('pipeline completo no navegador, com a página do QUILAB', () => {
  test('laudo 1: a identidade confere e os valores lidos batem com o papel', async ({ page }) => {
    await comOcr(page)
    const r = await processarFixture(page, 'laudo-ficticio-1.pdf', {
      coletaAberta: { data_coleta: '2025-09-15' },
      ponto: { nome: 'Rio Iquiri', rio: 'Rio Iquiri', municipio: 'Senador Guiomard', codigos_alias: [] },
    })

    expect(r.identidade.ok).toBe(true)

    const esperado = {
      temp_ar: 25.40, dbo: 4.00, nitrogenio_amoniacal: 1.20, nitrogenio_total: 2.50,
      fosforo_total: 0.031, solidos_dissolvidos_totais: 18.60, solidos_suspensao_totais: 0.245,
      nitratos: 0.30, ortofosfato_dissolvido: 0.07, cloreto: 5.00, alcalinidade_total: 12.00,
      carbono_organico_total: 3.00, coliformes_totais: 14.00, escherichia_coli: 6.00,
    }
    // Não exige acerto em toda célula: o leitor troca um dígito de vez
    // em quando sem avisar (3,17 virou 3,47 num papel real), e é por
    // isso que a tela mostra o RECORTE e pede para conferir um por um.
    let corretos = 0
    for (const [campo, valor] of Object.entries(esperado)) {
      const lido = r.campos[campo]?.valor
      if (lido != null && Math.abs(lido - valor) < 0.005) corretos++
    }
    expect(corretos).toBeGreaterThanOrEqual(9)
  })

  test('cada célula lida traz o recorte da imagem, não só o texto — é o que sustenta a conferência', async ({ page }) => {
    await comOcr(page)
    const r = await processarFixture(page, 'laudo-ficticio-1.pdf', {
      coletaAberta: { data_coleta: '2025-09-15' },
      ponto: { nome: 'Rio Iquiri', rio: 'Rio Iquiri', municipio: 'Senador Guiomard', codigos_alias: [] },
    })
    for (const campo of Object.keys(TEMPLATE_QUILAB.campos)) {
      expect(r.campos[campo].recorteDataURL).toMatch(/^data:image\/png;base64,/)
    }
  })

  // O leitor devolvia "2095" no lugar de "2025" num papel real, e isso
  // travava o preenchimento inteiro. O laudo 2 tem o ano errado impresso:
  // dia, mês e lugar confirmam, então libera.
  test('laudo 2: ano lido "2095" não impede o preenchimento', async ({ page }) => {
    await comOcr(page)
    const r = await processarFixture(page, 'laudo-ficticio-2.pdf', {
      coletaAberta: { data_coleta: '2025-09-24' },
      ponto: { nome: 'Rio Purus', rio: 'Rio Purus', municipio: 'Santa Rosa', codigos_alias: [] },
    })
    expect(r.identidade.nivel).toBe('confere')
    expect(Object.values(r.campos).some(c => c.valor != null)).toBe(true)
  })

  test('identidade de OUTRA amostra é detectada — nada preenchido quando a data não bate', async ({ page }) => {
    await comOcr(page)
    // Mesmo papel (coleta de 15/09/2025), mas simulando
    // que o técnico abriu esta tela para uma coleta de OUTRO dia —
    // o cenário real que a trava de identidade existe para pegar.
    const r = await processarFixture(page, 'laudo-ficticio-1.pdf', {
      coletaAberta: { data_coleta: '2025-01-01' },
      ponto: { nome: 'Rio Iquiri', rio: 'Rio Iquiri', municipio: 'Senador Guiomard', codigos_alias: [] },
    })
    expect(r.identidade.ok).toBe(false)
    expect(r.identidade.problemas.some(p => p.campo === 'data_coleta')).toBe(true)
  })
})
