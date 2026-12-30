// ── SIGUC · Boletim do Tempo: o que a tela calcula sozinha (js/rh-boletim.js) ──
// Executar: npx playwright test tests/rh-boletim.test.js   (servidor estático na raiz, porta 5500)
//
// O QUE ESTE TESTE TRAVA:
// 1. Os focos vêm contados do banco (rh_boletim_focos; quem conta é testado em supabase/tests/focos/local) e a chuva é lida inteira:
//    a API corta em 1.000 linhas sem avisar.
// 2. O texto só promete o período que o SIGUC tem de focos guardados. 3. A fonte escrita, na tela e no PDF, é a contada.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } })
test.use({ timezoneId: 'America/Rio_Branco' })
const B = require('./fixtures/banco-falso.js')

const ctx = vm.createContext({})
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/rh-boletim.js'), 'utf8'), ctx)
const banco = (municipios, desde = '2026-01-01', erro) => ({ rpc: async (nome, p) => {
  expect(nome).toBe('rh_boletim_focos')
  expect(p.p_data).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  return erro ? { data: null, error: { message: erro } } : { data: { desde, municipios }, error: null }
} })
const FEIJO = { municipio: 'Feijó', ano: 1500, mes: 0 }, TARAUACA = { municipio: 'Tarauacá', ano: 1211, mes: 40 }, DIVISA = { municipio: null, ano: 9, mes: 2 }

test('ano e mês somam cada município, e o foco sem município é dito à parte', async () => {
  const r = await ctx.rhBoletimFocos(banco([TARAUACA, FEIJO, DIVISA]), '2026-12-28')
  expect([r.anual.resumo.total, r.mensal.resumo.total]).toEqual([2720, 42])
  expect(r.anual.texto).toContain('total de 2.720 foco(s) de calor no período (01/01 a 28/12/2026), sendo 9 sem município')
  expect(r.anual.texto).toContain('Feijó lidera o ranking com total de 1.500')
  expect(r.mensal.texto).toContain('(01/12 a 28/12/2026)')
  expect(r.mensal.resumo.ranking).toEqual([{ municipio: 'Tarauacá', total: 40 }])     // município sem foco no mês não entra na tabela
})

test('o período começa no primeiro dia guardado; antes dele não é "nenhum foco"', async () => {
  const b = banco([FEIJO], '2026-07-03')
  expect((await ctx.rhBoletimFocos(b, '2026-07-31')).anual.texto).toContain('(03/07 a 31/07/2026)')
  expect((await ctx.rhBoletimFocos(b, '2026-07-31')).mensal.texto).toBe('Nenhum foco de calor registrado no período (03/07 a 31/07/2026).')
  expect((await ctx.rhBoletimFocos(banco([], '2026-07-03'), '2026-06-30')).anual.texto).toContain('Sem dados de focos')
  expect((await ctx.rhBoletimFocos(banco([]), '2025-06-30')).anual.texto).toContain('Sem dados de focos')
})

test('falha na leitura é dita, nunca vira número', async () => {
  expect(await ctx.rhBoletimFocos(banco([], '2026-01-01', 'fora do ar'), '2026-12-28').then(() => 'respondeu', e => e.message)).toBe('fora do ar')
})

test('na tela e no PDF: focos e chuva do mês somam tudo o que há, com a fonte certa escrita', async ({ page }) => {
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  const dado = {
    boletins: [{ id: 'b1', tipo: 'boletim_tempo', numero: null, status: 'rascunho', data_referencia: B.dia(0), criado_em: B.em(0), previsao_regional: [] }],
    estacoes: [{ id: 'e1', nome: 'Ponte de Teste' }], medicoes: Array.from({ length: 1200 }, (_, i) => ({ id: 'm' + i, estacao_id: 'e1', chuva_mm: 1, data_hora: B.em(-i / 1000) })),
  }
  await B.abrir(page, 'rh-boletim', { tab: dado, fontes: { rh_boletins: 'boletins', rh_estacoes: 'estacoes', rh_medicoes: 'medicoes' },
    rpc: () => ({ nivel_efetivo: () => 'editar', rh_relatorio_diario: () => [], rh_boletim_qualidade_ar: () => [], rh_boletim_focos: () => ({ desde: '2026-01-01', municipios: [{ municipio: 'Rio Branco', ano: 36100, mes: 1300 }] }) }) })
  await page.locator('#rhb-lista .rhb-lista-acoes').getByRole('button').first().click()
  await expect(page.locator('#rhb-auto-focos')).toContainText('total de 36.100 foco(s)')
  await expect(page.locator('#rhb-auto-focos')).toContainText('total de 1.300 foco(s)')
  await expect(page.locator('#rhb-auto-focos')).toContainText('Rio Branco lidera')
  await expect(page.locator('#rhb-auto-chuva')).toContainText('Ponte de Teste: 1.200')
  await expect(page.locator('.rhb-bloco', { has: page.locator('#rhb-auto-focos') })).toContainText('Fonte: NASA/FIRMS (satélites NOAA-20 e Aqua; Suomi NPP até 02/11/2026 e Terra até 01/12/2026)')
  // O PDF de verdade, anotando cada parágrafo escrito na seção de focos
  const escrito = await page.evaluate(async () => {
    const tudo = [], titulo = _agpdfTitulo, paragrafo = _agpdfParagrafo
    window._agpdfTitulo = (c, t, ...r) => { tudo.push('# ' + t); return titulo(c, t, ...r) }
    window._agpdfParagrafo = (c, t, ...r) => { tudo.push(t); return paragrafo(c, t, ...r) }
    const f = window._rhbCtxFocos
    const pdf = await rhBoletimMontarPdf({ tipo: 'boletim_tempo', data_referencia: '2026-12-28', previsao_regional: [] }, { focosAnual: f.anual, focosMensal: f.mensal },
      { secretaria: 'Secretaria de Teste', siglaSecr: 'TESTE', diretoria: 'Diretoria de Teste', departamento: 'Departamento de Teste' }, 'TESTE')
    return { arquivo: pdf.output('datauristring').split(',').pop(), paginas: pdf.getNumberOfPages(), focos: tudo.slice(tudo.indexOf('# Focos de calor') + 1) }
  })
  expect(escrito.paginas).toBeGreaterThan(0)
  if (process.env.BOLETIM_SAIDA) fs.writeFileSync(process.env.BOLETIM_SAIDA, Buffer.from(escrito.arquivo, 'base64'))
  expect(escrito.focos[0]).toContain('total de 36.100 foco(s)')
  expect(escrito.focos.at(-1)).toContain('Fonte: NASA/FIRMS')
  expect(escrito.focos.at(-1)).toContain('Terra até 01/12/2026')
  expect(escrito.focos.join(' ')).not.toContain('BDQueimadas')
  expect(erros).toEqual([])
})
