// ── Fundo Amazônia (pages/fundo-amazonia.html) ───────────────────────
// Executar: python3 -m http.server 5500 (na raiz) e
//           npx playwright test tests/fundo-amazonia.test.js
//
// TODOS os dados aqui são inventados (repositório público): credor, nota,
// valor e item não existem. Nunca trocar por relatório real.
//
// O que trava:
//  • leitura do SICAF: retenção ("*") e "Anul. Consignação" não são pagamento;
//    anulação abate a nota certa; soma que não fecha = erro, nunca parcial;
//  • contas: pago por item vem do empenho; pagamento sem item entra só no
//    total; centavos exatos; pago anterior somado e avisado se duplicar;
//  • tela: abas, filtro, classificar empenho, importar, gravação negada pela
//    RLS (zero linhas) vira erro, quem só consulta não vê botão de editar;
//  • relatório técnico: o .docx sai com os números da emissão, os textos e as
//    fotos do banco; texto vazio ou foto pendente é avisado e fica de fora.
const fs = require('node:fs')
const path = require('node:path')
const JSZip = require('jszip')
const { test, expect } = require('@playwright/test')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')

const RELATORIO = [
  'SICAF - Sistema Integrado de Contabilidade, Administração Financeira e Orçamentária do Estado do Acre',
  'Filtros: Exercício: 2026 Órgão: 720 a 720 Unidade: 000 a 001 Período: 01/01/2026 a 30/06/2026 Código da Despesa: 0 a 999999999999 Fonte: 99990202 a 99990202 Reduzido',
  '10/02/2026 10/02/2026 9900010001/2026 EMPRESA FICTICIA UM LTDA 05/01/2026 9900010801/2026 2026.720.001.11110000 3390370000 99990202 1.000,10',
  'Nota de Empenho: SERVICO INVENTADO PARA TESTE, CONFORME',
  'Módulo: ARFirl38m Página: 1 de 2 Usuário: 0000 - Teste',
  'SICAF - Sistema Integrado de Contabilidade, Administração Financeira e Orçamentária do Estado do Acre',
  'Nota de Empenho: SERVICO INVENTADO PARA TESTE, CONFORME LINHA1.2 AREA',
  '* 999900107 ISS-IMP.S/SERVICOS (CÓD.BARRA) 50,00',
  '15/03/2026 / / 9900010002/2026 EMPRESA 2 FICTICIA SA 06/01/2026 9900010802/2026 2026.720.001.22220000 4490520000 99990202 2.500,00',
  'Nota de Empenho: COMPRA INVENTADA',
  'Anulações de Pagamento do Órgão/Unidade: 720 / 001',
  '16/03/2026 9900010001 9900010002 15/03/2026 -500,00',
  'Anul. Consignação 9900010001 Dt. Anulação 16/03/2026 Valor: 25,00 Dt. Consignação: 16/03/2026',
  'Qtde Pagamentos: 2 Total dos Pagamentos: 3.500,10', 'Qtde Anulações: 1 Total das Anulações: -500,00', 'Total Líquido 3.000,10',
]
const DADOS = {
  pode_editar: true,
  produtos: [
    { codigo: 'P1', ordem: 1, nome: 'Produto de teste', area: 'Área A', valor: 10000, fisico_pct: 25, fisico_data: '2026-06-30', fisico_fonte: 'Relatório de teste' },
    { codigo: 'P2', ordem: 2, nome: 'Outro produto', area: 'Área B', valor: 5000, fisico_pct: null },
  ],
  itens: [
    { codigo: '1.1', produto: 'P1', ordem: 1, rubrica: 'Serviços', descricao: 'Serviço de teste', quantidade: 2, unidade: 'meses', valor: 9000, situacao: 'em_execucao', responsavel: 'Pessoa Um', pago_anterior: 0.2, pago_anterior_ano: 2025 },
    { codigo: '1.2', produto: 'P1', ordem: 2, rubrica: 'Compras', descricao: 'Compra <b>de teste</b>', quantidade: 1, unidade: 'un', valor: 1000, situacao: 'concluido', pago_anterior: 0 },
    { codigo: '2.1', produto: 'P2', ordem: 3, rubrica: 'Compras', descricao: 'Item parado', quantidade: 1, unidade: 'un', valor: 5000, situacao: 'nao_iniciado', pago_anterior: 0 },
  ],
  processos: [{ id: 'proc-1', item: '2.1', assunto: 'Contratação de teste', etapa: 'seplan_ugp', com_quem: 'UGP', desde: '2026-01-01', historico: [] }],
  empenhos: [{ empenho: 'E1', item: '1.1', credor: 'Um' }, { empenho: 'E2', item: '1.2', credor: 'Dois' }, { empenho: 'E3', item: null, credor: 'Três' }],
  pagamentos: [
    { nota: 'N1', data: '2026-02-01', credor: 'Um', empenho: 'E1', fonte: '99990202', valor: 0.1, valor_anulado: 0 },
    { nota: 'N2', data: '2026-03-01', credor: 'Dois', empenho: 'E2', fonte: '99990202', valor: 1500, valor_anulado: 200 },
    { nota: 'N3', data: '2026-03-02', credor: 'Três', empenho: 'E3', fonte: '99990303', valor: 700, valor_anulado: 0 },
  ],
  importacoes: [{ exercicio: 2026, fonte: '99990202', periodo_fim: '2026-06-30' }, { exercicio: 2026, fonte: '99990303', periodo_fim: '2026-05-31' }],
  prazos: [{ id: 'pz-1', titulo: 'Prazo vencido de teste', data: '2026-01-10' }, { id: 'pz-2', titulo: 'Prazo longe', data: '2099-01-01' },
    { id: 'pz-3', titulo: 'Decisão de teste', data: '2099-02-01', tipo: 'encaminhamento', responsavel: 'Setor X' }],
  textos: [
    { id: 'tx-1', secao: 'introducao', produto: null, titulo: null, texto: 'Primeiro parágrafo inventado.\n\nSegundo com **destaque**.\n\n- ponto um\n- ponto dois', ordem: 0, posicao: '2026-01-05' },
    { id: 'tx-2', secao: 'produto', produto: 'P1', titulo: 'O que foi entregue', texto: 'Entrega inventada & conferida.', ordem: 1, posicao: '2026-01-05' },
  ],
  evidencias: [{ id: 'ev-1', texto_id: 'tx-2', legenda: 'Foto de teste', fonte: 'acervo de teste', ordem: 0, fotos: [{ arquivo: 'Fig01.jpg', url: null }, { arquivo: 'fig02.jpg', url: null }] }],
}
const FOTO = fs.readFileSync(path.join(__dirname, '..', 'data', 'logos', 'fundo-amazonia.png'))

async function modulo(page) {
  await page.setContent('<!doctype html><html><body></body></html>')
  for (const f of ['fundo-amazonia.js', 'fundo-amazonia-sicaf.js']) await page.addScriptTag({ path: path.join(__dirname, '..', 'js', f) })
}

async function abrir(page, { dados = DADOS, hash = '', linhas = 1, erro = null, tema = 'claro' } = {}) {
  await page.route('**/*', r => (new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort()))
  await page.addInitScript({ path: FALSO })
  await page.addInitScript(o => {
    localStorage.setItem('siguc_tema', o.tema)
    window.__gravou = []
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => {
      const c = orig(...a)
      return new Proxy(c, { get(t, k) {
        if (k === 'rpc') return (fn, args) => {
          if (fn === 'fa_dados') return Promise.resolve(o.erro ? { data: null, error: o.erro } : { data: (d => { window.__mudar?.(d); return d })(structuredClone(o.dados)), error: null })
          if (fn === 'fa_importar_sicaf') { window.__gravou.push([fn, args]); return Promise.resolve({ data: { pagamentos: 2, novos: 2, fora_do_relatorio: [] }, error: null }) }
          return t.rpc(fn, args)
        }
        if (k === 'storage') return { from: b => ({
          upload: (p, blob) => { window.__gravou.push(['storage', b, blob.type]); return Promise.resolve({ data: { path: p }, error: null }) },
          getPublicUrl: p => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/${b}/${p}` } }),
          remove: () => Promise.resolve({ error: null }),
          createSignedUrl: () => Promise.resolve({ data: { signedUrl: '../pwa/icons/mascote.png' }, error: null }) }) }
        if (k === 'from') return tab => {
          if (!tab.startsWith('fa_')) return t.from(tab)
          const q = { update(v) { this.v = ['update', v]; return this }, insert(v) { this.v = ['insert', v]; return this }, eq(c2, v) { this.onde = [c2, v]; return this },
            select() { window.__gravou.push([tab, ...this.v, this.onde || null]); return Promise.resolve({ data: Array(o.linhas).fill({}), error: null }) } }
          return q
        }
        return t[k]
      } })
    }
  }, { dados, linhas, erro, tema })
  await page.goto(`${BASE}/pages/fundo-amazonia.html${hash}`)
  await page.locator(erro ? '#fam .mesa-nota' : '#fam-corpo').waitFor({ timeout: 20_000 })
}

test('SICAF: lê pagamentos, anulação, histórico em duas páginas e item citado', async ({ page }) => {
  await modulo(page)
  const r = await page.evaluate(l => famLerSicaf(l), RELATORIO)
  expect(r).toMatchObject({ exercicio: 2026, fonte: '99990202', periodo_fim: '2026-06-30', total_liquido: 3000.1 })
  expect(r.pagamentos).toHaveLength(2)
  expect(r.pagamentos[0]).toMatchObject({ nota: '9900010001/2026', data: '2026-02-10', credor: 'EMPRESA FICTICIA UM LTDA', empenho: '9900010801/2026', valor: 1000.1, valor_anulado: 0, item: '1.2' })
  expect(r.pagamentos[1]).toMatchObject({ credor: 'EMPRESA 2 FICTICIA SA', valor: 2500, valor_anulado: 500, item: null })
})

test('SICAF: relatório incompleto, de outro tipo ou com duas fontes é recusado', async ({ page }) => {
  await modulo(page)
  const erros = await page.evaluate(l => {
    const e = x => { try { famLerSicaf(x); return 'passou' } catch (err) { return err.message } }
    return [e(l.filter(x => !x.includes('9900010001/2026'))), e(['qualquer coisa']), e(l.map(x => x.replace('a 99990202', 'a 99990303'))), e(l.slice(0, -1)), e(l.map(x => x.replace(' 1.000,10', ' 1.000,1')))]
  }, RELATORIO)
  expect(erros[0]).toMatch(/não fechou/)
  expect(erros[1]).toMatch(/não parece ser/)
  expect(erros[2]).toMatch(/mais de uma fonte/)
  expect(erros[3]).toMatch(/total líquido/)
  expect(erros[4]).toMatch(/Não consegui ler/)
})

test('contas: por item, sem item, centavos e alertas', async ({ page }) => {
  await modulo(page)
  const r = await page.evaluate(d => {
    const c = famCalcular(d, '2026-07-01')
    const dobro = structuredClone(d); dobro.importacoes.push({ exercicio: 2025, fonte: '99990202', periodo_fim: '2025-12-31' })
    return { p1: c.produtos[0], p2: c.produtos[1].pago, i: c.itens.map(x => [x.pago, x.saldo]), t: c.total, a: famAlertas(c, d).map(x => `${x.texto}: ${x.detalhe}`), fontes: famFontes(d.importacoes),
      dobro: famAlertas(famCalcular(dobro, '2026-07-01'), dobro).filter(x => /duas vezes/.test(x.detalhe)).length }
  }, DADOS)
  expect(r.i).toEqual([[0.3, 8999.7], [1300, -300], [0, 5000]])
  expect(r.p1.pago).toBe(1300.3)
  expect(r.t).toMatchObject({ orcado: 15000, pago: 2000.3, semItem: 700, saldo: 12999.7 })
  expect(r.fontes.map(f => f.atrasada)).toEqual([false, true])
  expect(r.a).toContain('Prazo vencido de teste: venceu há 172 dias')
  expect(r.a).toContain('Contratação de teste: 181 dias em Análise SEPLAN/UGP')
  expect(r.a).toContain('1 empenho sem item do Plano de Trabalho: fora do pago por produto')
  expect(r.a.some(x => /pago acima do previsto/.test(x))).toBe(true)
  expect(r.dobro).toBe(1)
})

test('tela: painel, abas pelo teclado, filtro por produto e texto escapado', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('.fam-trilho')).toContainText('2.000,30')
  await page.locator('#fam-aba-painel').press('ArrowRight')
  await expect(page.locator('#fam-aba-itens')).toBeFocused()
  await expect(page.locator('.fam-tab tbody tr')).toHaveCount(3)
  await expect(page.locator('.fam-tab')).toContainText('Compra <b>de teste</b>')
  await page.getByRole('button', { name: 'P2', exact: true }).click()
  await expect(page.locator('.fam-tab tbody tr')).toHaveCount(1)
  expect(page.url()).toContain('prod=P2')
})

test('contas do painel: meses, ritmo, prazo final e mapa', async ({ page }) => {
  await modulo(page)
  const r = await page.evaluate(d => {
    d.prazos[1].data = '2026-08-01'
    const c = famCalcular(d, '2026-07-01'), prazo = famPrazoFinal(c), meses = famMeses(c, d)
    const futuro = famCalcular({ ...d, prazos: [d.prazos[1]] }, '2026-07-01')
    const parcial = { ...d, importacoes: [{ exercicio: 2026, fonte: 'x', periodo_fim: '2026-03-14' }] }, cp = famCalcular(parcial, '2026-07-01')
    const m = famArranjo([{ a: 6 }, { a: 3 }, { a: 1 }, { a: 0 }], 400, 200)
    return { prazo: prazo.titulo, meses, vencido: famRitmo(c, meses, prazo), ritmo: famRitmo(futuro, meses, famPrazoFinal(futuro)), parcial: famMeses(cp, parcial), semSicaf: famMeses(famCalcular({ ...d, importacoes: [] }), { ...d, importacoes: [] }),
      areas: m.map(q => Math.round(q.w * q.h)), dentro: m.every(q => q.x >= 0 && q.y >= 0 && q.x + q.w <= 400.01 && q.y + q.h <= 200.01), falta: famFaltaSicaf({ importacoes: [] }, '2026-07-01') }
  }, structuredClone(DADOS))
  expect(r.prazo).toBe('Prazo vencido de teste')
  expect(r.vencido).toBeNull()
  expect(r.meses.map(m => m.valor)).toEqual([0, 0.1, 2000, 0, 0, 0])
  expect(r.ritmo.media).toBeCloseTo(333.35, 2)
  expect(r.ritmo.preciso).toBeCloseTo(12999.7 / (31 / 30.4375), 1)
  expect(r.parcial.map(m => m.parcial)).toEqual([false, false, true])
  expect(r.semSicaf).toEqual([])
  expect(r.areas).toEqual([48000, 24000, 8000])
  expect(r.dentro).toBe(true)
  expect(r.falta).toContain('incompleto')
})

test('painel: abre na gestão, vai para a mesa pelo botão e abre o detalhe', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('.fam-heroi h1')).toContainText('Prazo vencido há')
  await expect(page.locator('.fam-prod')).toHaveCount(2)
  await expect(page.locator('.fam-prod').nth(1)).toContainText('sem informação')
  await page.getByRole('button', { name: 'Mesa de controle', exact: true }).click()
  expect(page.url()).toContain('ver=mesa')
  await expect(page.getByRole('button', { name: 'Visão da gestão' })).toBeFocused()
  await expect(page.locator('.fam-fila')).toContainText('Contratação de teste')
  await expect(page.locator('.fam-alertas')).toContainText('1 empenho sem item')
  await page.locator('.fam-leg button', { hasText: 'Não iniciado' }).click()
  await expect(page.locator('#fam-mapa button')).toHaveCount(1)
  await page.locator('.fam-leg button', { hasText: 'Não iniciado' }).click()
  // uma parada de Tab; as setas percorrem do maior para o menor
  await expect(page.locator('#fam-mapa button[tabindex="0"]')).toHaveCount(1)
  await page.locator('#fam-mapa button').first().focus()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  const gaveta = page.locator('#fam-gaveta')
  await expect(gaveta).toContainText('Compra <b>de teste</b>')
  await expect(gaveta).toContainText('1.300,00')
  await page.keyboard.press('Escape')
  await expect(gaveta).toBeHidden()
  await page.reload()
  await expect(page.locator('#fam-mapa')).toBeVisible()
  await page.getByRole('button', { name: 'P2', exact: true }).click()
  await expect(page.locator('#fam-mapa button')).toHaveCount(1)
  await page.locator('#fam-mapa button').click()
  await page.getByRole('button', { name: 'Editar processo' }).click()
  await expect(page.locator('#fam-janela')).toBeVisible()
  await expect(gaveta).toBeHidden()
})

test('painel: o aviso da gestão leva até "Pede atenção" na mesa', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: /pedem atenção na mesa/ }).click()
  await expect(page.locator('.fam-alertas')).toBeInViewport()
  await page.waitForTimeout(400)
  await expect(page.locator('.fam-alertas')).toBeInViewport()
})

test('painel: sem SICAF avisa e não mostra ritmo; quem só consulta não edita', async ({ page }) => {
  await abrir(page, { dados: { ...DADOS, pode_editar: false, importacoes: [], pagamentos: [], prazos: [DADOS.prazos[1]] } })
  await expect(page.locator('.fam-heroi')).toContainText('está incompleto')
  await expect(page.locator('.fam-heroi h1')).toContainText('para o fim do prazo')
  await expect(page.locator('.fam-meses, .fam-ritmo')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Importar/ })).toHaveCount(0)
  await page.locator('.fam-prod').first().click()
  await expect(page.locator('#fam-gaveta')).toContainText('Serviço de teste')
  await expect(page.locator('#fam-gaveta .btn')).toHaveText(['Fechar'])
})

test('painel: a foto enviada aparece; a que falha deixa o cartão verde', async ({ page }) => {
  const dados = structuredClone(DADOS)
  dados.evidencias[0].fotos = [{ arquivo: 'a.png', url: 'https://x.supabase.co/storage/v1/object/public/fa-evidencias/ev-1/a.png' }]
  await abrir(page, { dados })
  await expect(page.locator('.fam-prod img')).toBeVisible()
  await expect(page.locator('.fam-heroi-foto')).toBeVisible()
  await page.route('**/mascote.png', r => r.abort())
  await page.reload()
  await expect(page.locator('.fam-prod')).toHaveCount(2)
  await page.waitForTimeout(500)
  await expect(page.locator('.fam-prod img')).toBeHidden()
})

test('gravação: classificar empenho, editar item e recusa da RLS', async ({ page }) => {
  await abrir(page, { hash: '#aba=pagamentos' })
  await page.getByLabel('Item do empenho E3').selectOption('2.1')
  await expect.poll(() => page.evaluate(() => window.__gravou)).toEqual([['fa_empenhos', 'update', { item: '2.1' }, ['empenho', 'E3']]])
  await page.locator('#fam-aba-itens').click()
  await page.getByRole('button', { name: /^1\.1 / }).click()
  await page.getByLabel('Responsável').fill('Pessoa Dois')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.locator('#fam-janela')).toHaveCount(0)
  expect((await page.evaluate(() => window.__gravou))[1]).toEqual(['fa_itens', 'update', expect.objectContaining({ responsavel: 'Pessoa Dois' }), ['codigo', '1.1']])
})

test('gravação com zero linhas não é tratada como salva', async ({ page }) => {
  await abrir(page, { hash: '#aba=prazos', linhas: 0 })
  await page.getByRole('button', { name: 'Novo prazo' }).click()
  await page.getByLabel('O que vence').fill('Teste')
  await page.getByLabel('Data', { exact: true }).fill('2027-01-01')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Não foi possível salvar')).toBeVisible()
  await expect(page.locator('#fam-janela')).toHaveCount(1)
  await expect(page.getByLabel('O que vence')).toHaveValue('Teste')
})

test('importar: confirma antes de gravar e só manda item que existe', async ({ page }) => {
  await abrir(page)
  await page.evaluate(l => { window.famLerSicafPdf = async f => ({ ...famLerSicaf(l.map(x => x.replace('LINHA1.2', 'LINHA9.9'))), arquivo: f.name }) }, RELATORIO)
  await page.locator('#fam-arquivo').setInputFiles({ name: 'teste.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') })
  await expect(page.getByText('São 2 pagamentos (2 novos)')).toBeVisible()
  expect(await page.evaluate(() => window.__gravou.length)).toBe(0)
  await page.getByRole('button', { name: 'Importar', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.__gravou.length)).toBe(1)
  const [fn, { p }] = (await page.evaluate(() => window.__gravou))[0]
  expect(fn).toBe('fa_importar_sicaf')
  expect(p.pagamentos.map(x => x.item)).toEqual([null, null])
})

// Emite pela tela e devolve o nome e o XML do Word.
async function emitir(page) {
  await page.getByRole('button', { name: 'Emitir relatório (Word)' }).click()
  await expect(page.getByText('Emitir com estes avisos?')).toBeVisible()
  const [baixado] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Emitir', exact: true }).click()])
  const zip = await JSZip.loadAsync(fs.readFileSync(await baixado.path()))
  const xml = await zip.file('word/document.xml').async('string')
  return { nome: baixado.suggestedFilename(), xml, texto: xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ''), fotos: Object.keys(zip.files).filter(f => /^word\/media\/./.test(f)).length }
}

test('relatório: Word com os números da emissão, textos do banco e foto pendente avisada', async ({ page }) => {
  await abrir(page, { hash: '#aba=relatorio' })
  await expect(page.locator('#fam-corpo')).toContainText('2 fotos ainda não foram enviadas')
  // muda no banco depois de a tela abrir: o arquivo sai com o valor novo
  await page.evaluate(() => { window.__mudar = d => { d.pagamentos[1].valor = 1700 } })
  const r = await emitir(page)
  expect(r.nome).toMatch(/^Relatorio_Tecnico_Fundo_Amazonia_\d{4}-\d\d-\d\d\.docx$/)
  expect(r.texto).toContain('2.200,30')
  expect(r.texto).not.toContain('2.000,30')
  expect(r.texto).toContain('Entrega inventada &amp; conferida.')
  expect(r.texto).toContain('Decisão de teste')
  expect(r.texto).toMatch(/a\) ?ponto um|ponto um;/)
  expect(r.texto).not.toContain('**')
  expect(r.texto).not.toMatch(/undefined|NaN|\[object/)
  expect(r.texto).not.toContain('Foto de teste')
})

test('relatório: envia as fotos pendentes pelo nome do arquivo, sem repetir', async ({ page }) => {
  await abrir(page, { hash: '#aba=relatorio' })
  await page.locator('#fam-fotos').setInputFiles([{ name: 'FIG01.JPG', mimeType: 'image/png', buffer: FOTO }, { name: 'outra.jpg', mimeType: 'image/png', buffer: FOTO }])
  await expect.poll(() => page.evaluate(() => window.__gravou.length)).toBe(2)
  const [subiu, gravou] = await page.evaluate(() => window.__gravou)
  expect(subiu.slice(0, 2)).toEqual(['storage', 'fa-evidencias'])
  expect(subiu[2]).toMatch(/image\/(jpeg|png)/)
  expect(gravou[3]).toEqual(['id', 'ev-1'])
  expect(gravou[2].fotos).toEqual([{ arquivo: 'Fig01.jpg', url: expect.stringContaining('/fa-evidencias/ev-1/') }, { arquivo: 'fig02.jpg', url: null }])
})

test('relatório: a foto enviada entra no Word com a legenda', async ({ page }) => {
  const dados = structuredClone(DADOS)
  dados.evidencias[0].fotos = [{ arquivo: 'a.png', url: 'https://x.supabase.co/storage/v1/object/public/fa-evidencias/ev-1/a.png' }]
  await abrir(page, { dados, hash: '#aba=relatorio' })
  const r = await emitir(page)
  expect(r.texto).toMatch(/Figura 2 – Foto de teste/)
  expect(r.texto).toContain('Fonte: acervo de teste.')
  expect(r.fotos).toBeGreaterThanOrEqual(3)
})

test('relatório: editar um texto grava a posição', async ({ page }) => {
  await abrir(page, { hash: '#aba=relatorio' })
  await page.getByRole('button', { name: 'O que foi entregue' }).click()
  await page.locator('#fam-janela textarea').fill('Texto novo')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.locator('#fam-janela')).toHaveCount(0)
  expect((await page.evaluate(() => window.__gravou))[0]).toEqual(['fa_relatorio_textos', 'update', expect.objectContaining({ texto: 'Texto novo', posicao: expect.stringMatching(/^\d{4}-/) }), ['id', 'tx-2']])
})

test('relatório: quem só consulta emite, mas não edita', async ({ page }) => {
  await abrir(page, { dados: { ...DADOS, pode_editar: false }, hash: '#aba=relatorio' })
  await expect(page.getByRole('button', { name: 'Emitir relatório (Word)' })).toBeVisible()
  await expect(page.locator('#fam .fam-tab-textos button')).toHaveCount(0)
})

test('quem só consulta não edita; quem não tem acesso recebe a explicação', async ({ page }) => {
  await abrir(page, { dados: { ...DADOS, pode_editar: false }, hash: '#aba=pagamentos' })
  await expect(page.getByRole('button', { name: /Importar/ })).toHaveCount(0)
  await expect(page.locator('#fam select')).toHaveCount(0)
})
test('sem acesso', async ({ page }) => {
  await abrir(page, { erro: { code: '42501', message: 'sem acesso' } })
  await expect(page.locator('#fam')).toContainText('não tem acesso')
})

test('celular: nenhuma aba rola de lado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await abrir(page)
  await page.getByRole('button', { name: 'Mesa de controle', exact: true }).click()
  await expect(page.locator('#fam-mapa button')).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'mesa').toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: 'Visão da gestão' }).click()
  for (const a of ['painel', 'itens', 'processos', 'pagamentos', 'prazos', 'relatorio']) {
    await page.locator(`#fam-aba-${a}`).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), a).toBeLessThanOrEqual(0)
  }
})
