// ── SIGUC · Boletim do Tempo: o que a tela calcula sozinha (js/rh-boletim.js) ──
// Executar: npx playwright test tests/rh-boletim.test.js   (servidor estático na raiz, porta 5500)
//
// O QUE ESTE TESTE TRAVA:
// 1. Focos e chuva são lidos inteiros: a API corta em 1.000 linhas sem avisar, e o boletim saía com número menor.
// 2. O dia é o do Acre. 3. O texto só promete o período que o SIGUC tem de focos guardados.
// 4. Só o FIRMS conta: o BDQueimadas da mesma tabela vê o mesmo fogo. A fonte escrita, na tela e no PDF, é a contada.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } })
test.use({ timezoneId: 'America/Rio_Branco' })
const B = require('./fixtures/banco-falso.js')

// O arquivo da tela rodando no Node, com um banco que filtra, ordena e corta em 1.000 como a API
const ctx = vm.createContext({ geoMunicipioEm: lat => lat < -9 ? 'Município Um' : 'Município Dois' })
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/rh-boletim.js'), 'utf8'), ctx)
const banco = (focos, erro) => ({ from: () => {
  let l = [...focos]
  const t = x => Date.parse(x), q = {
    select: () => q, eq: (c, v) => (l = l.filter(x => x[c] === v), q), gte: (c, v) => (l = l.filter(x => t(x[c]) >= t(v)), q), lte: (c, v) => (l = l.filter(x => t(x[c]) <= t(v)), q),
    order: c => (c === 'data_hora' && l.sort((a, b) => t(a[c]) - t(b[c])), q), limit: n => (l = l.slice(0, n), q), range: (a, b) => (l = l.slice(a, b + 1), q),
    then: (ok, er) => Promise.resolve(erro ? { data: null, error: { message: erro } } : { data: l.slice(0, 1000).map(x => ({ ...x })), error: null }).then(ok, er),
  }
  return q
} })
const foco = (data_hora, lat = -10, fonte = 'FIRMS') => ({ data_hora, lat, lon: -68, fonte })
const muitos = (n, quando, lat) => Array.from({ length: n }, () => foco(quando, lat))

test('mais de 1.000 focos: conta todos, no ano e no mês, e o município certo lidera', async () => {
  const r = await ctx.rhBoletimFocos(banco([...muitos(1500, '2026-09-10T12:00:00Z'), ...muitos(1211, '2026-12-05T12:00:00Z', -8), foco('2025-08-01T12:00:00Z')]), '2026-12-28')
  expect([r.anual.resumo.total, r.mensal.resumo.total]).toEqual([2711, 1211])
  expect(r.anual.texto).toContain('total de 2.711 foco(s) de calor no período (01/01 a 28/12/2026)')
  expect(r.anual.texto).toContain('Município Um lidera o ranking com total de 1.500')
  expect(r.mensal.texto).toContain('(01/12 a 28/12/2026)')
})

test('o período começa no primeiro dia que o SIGUC tem, na hora do Acre', async () => {
  const b = banco([foco('2026-07-03T05:42:00Z'), foco('2026-07-20T12:00:00Z')])
  expect((await ctx.rhBoletimFocos(b, '2026-07-31')).anual.texto).toContain('(03/07 a 31/07/2026)')
  expect((await ctx.rhBoletimFocos(b, '2026-07-31')).mensal.texto).toContain('(03/07 a 31/07/2026)')
  expect((await ctx.rhBoletimFocos(b, '2026-08-31')).mensal.texto).toBe('Nenhum foco de calor registrado no período (01/08 a 31/08/2026).')
  expect((await ctx.rhBoletimFocos(b, '2026-06-30')).anual.texto).toContain('Sem dados de focos')     // antes da coleta: não é "nenhum foco"
  expect((await ctx.rhBoletimFocos(banco([]), '2026-06-30')).anual.texto).toContain('Sem dados de focos')
})

test('foco às 23h do último dia conta; o da madrugada seguinte, não', async () => {
  const r = await ctx.rhBoletimFocos(banco([foco('2026-01-01T12:00:00Z'), foco('2026-12-29T04:00:00Z'), foco('2026-12-29T05:30:00Z')]), '2026-12-28')
  expect(r.mensal.resumo.total).toBe(1)
})

test('BDQueimadas não soma com o FIRMS nem antecipa o começo do período', async () => {
  const bdq = (quando, n) => Array.from({ length: n }, () => foco(quando, -8, 'BDQUEIMADAS'))
  const r = await ctx.rhBoletimFocos(banco([...bdq('2026-06-01T12:00:00Z', 5), ...muitos(3, '2026-07-10T12:00:00Z'), ...bdq('2026-07-10T12:00:00Z', 7)]), '2026-07-31')
  expect([r.anual.resumo.total, r.mensal.resumo.total]).toEqual([3, 3])
  expect(r.anual.resumo.ranking).toEqual([{ municipio: 'Município Um', total: 3 }])
  expect(r.anual.texto).toContain('(10/07 a 31/07/2026)')
})

test('falha na leitura é dita, nunca vira número', async () => {
  expect(await ctx.rhBoletimFocos(banco([foco('2026-01-01T12:00:00Z')], 'fora do ar'), '2026-12-28').then(() => 'respondeu', e => e.message)).toBe('fora do ar')
})

test('na tela e no PDF: focos e chuva do mês somam tudo o que há, com a fonte certa escrita', async ({ page }) => {
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  const dado = {
    boletins: [{ id: 'b1', tipo: 'boletim_tempo', numero: null, status: 'rascunho', data_referencia: B.dia(0), criado_em: B.em(0), previsao_regional: [] }],
    focos: Array.from({ length: 1340 }, (_, i) => ({ id: 'f' + i, fonte: i < 1300 ? 'FIRMS' : 'BDQUEIMADAS', lat: -9.97, lon: -67.8, data_hora: B.em(-i / 1000) })),
    estacoes: [{ id: 'e1', nome: 'Ponte de Teste' }], medicoes: Array.from({ length: 1200 }, (_, i) => ({ id: 'm' + i, estacao_id: 'e1', chuva_mm: 1, data_hora: B.em(-i / 1000) })),
  }
  await B.abrir(page, 'rh-boletim', { tab: dado, fontes: { rh_boletins: 'boletins', focos_calor: 'focos', rh_estacoes: 'estacoes', rh_medicoes: 'medicoes' },
    rpc: () => ({ nivel_efetivo: () => 'editar', rh_relatorio_diario: () => [], rh_boletim_qualidade_ar: () => [] }) })
  await page.locator('#rhb-lista .rhb-lista-acoes').getByRole('button').first().click()
  await expect(page.locator('#rhb-auto-focos')).toContainText('total de 1.300 foco(s)')
  await expect(page.locator('#rhb-auto-focos')).toContainText('Rio Branco lidera')
  await expect(page.locator('#rhb-auto-chuva')).toContainText('Ponte de Teste: 1.200')
  await expect(page.locator('.rhb-bloco', { has: page.locator('#rhb-auto-focos') })).toContainText('Fonte: NASA/FIRMS (satélites NOAA-20, Suomi NPP, Terra e Aqua)')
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
  expect(escrito.focos[0]).toContain('total de 1.300 foco(s)')
  expect(escrito.focos.at(-1)).toContain('Fonte: NASA/FIRMS')
  expect(escrito.focos.join(' ')).not.toContain('BDQueimadas')
  expect(erros).toEqual([])
})
