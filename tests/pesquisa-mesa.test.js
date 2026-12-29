// ── Pesquisas, mesa da SEMA (migrations 400 a 400c) ──
// Executar: npx playwright test tests/pesquisa-mesa.test.js   (servidor estático na raiz, porta 5500)
// A regra é do banco (supabase/tests/pesquisa/local/rodar.sh); aqui é o que a tela mostra e o que ela manda.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const JSZip = require('jszip')
const textosRuins = require('./fixtures/contraste.js')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const SHA = crypto.createHash('sha256').update('conteudo').digest('hex')
const NOME_MAU = `a'"><img src=x onerror="window.__invadiu=1">.pdf`
const mais = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA')

const P = (id, etapa, extra) => ({ id, numero: 'PESQ/SEMA-AC/2026/' + id, titulo: 'Pesquisa ' + id, tipo: 'fauna', etapa, uc_id: 'uc1', uc: 'Parque de Teste', pesquisador: 'Pessoa Pesquisadora', instituicao: 'Universidade', vez: null, rodada: 1, ...extra })
const PAINEL = [
  P('0011', 'submetida', { titulo: 'Aves de sub-bosque em floresta com bambu no interior do parque', prazo: mais(9), vez: [{ nome: 'Pessoa de Teste', tarefa: 'Conferir os documentos', eu: true }] }),
  P('0010', 'submetida', { prazo: mais(4), com_pesquisador: true }),
  P('0009', 'pareceres', { prazo: mais(-3), vez: [{ nome: 'Fulano', tarefa: 'Parecer da UC' }, { nome: 'Beltrano', tarefa: 'Parecer da biodiversidade' }] }),
  P('0008', 'decisao', { prazo: mais(12), vez: [{ nome: 'Direção', tarefa: 'Decidir' }] }),
  P('0007', 'termos', { prazo: mais(6), com_pesquisador: true }), P('0006', 'em_campo', { suspensa: true }), P('0005', 'relatorios', { inadimplente: true, prazo: mais(-8), com_pesquisador: true }),
  P('0004', 'encerrada', { resultado: 'concluida' }), P('0003', 'arquivada', { resultado: 'negada' }),
]
const doc = (id, tipo, nome, situacao, extra) => ({ id, tipo, tipo_nome: nome, nome: tipo + '.pdf', situacao, versao: 1, nivel: 'interno', tamanho: 340000, criado_em: '2026-12-10T12:00:00Z', sha256: SHA, caminho: 'p/' + tipo + '.pdf', ...extra })
const ficha = (etapa, { pesquisa, ...extra } = {}, posso = {}) => ({
  pesquisa: { id: '0011', numero_processo: 'PESQ/SEMA-AC/2026/0011', titulo: 'Aves de sub-bosque em floresta com bambu', etapa, rodada: 1, resumo: 'Resumo do projeto.', pesquisador_nome: 'Pessoa Pesquisadora', data_inicio_prevista: '2027-02-01', data_fim_prevista: '2027-08-31', coleta_biologica: true, prazo_etapa: mais(9), ...pesquisa },
  uc: { nome: 'Parque de Teste' }, ve_pessoal: true, vez: [{ nome: 'Pessoa de Teste', tarefa: 'Conferir', eu: true }], posso, pareceristas: { uc: 'Fulano', biodiversidade: 'Beltrano' },
  exigidos: [{ tipo: 'oficio', nome: 'Ofício', situacao: 'aceito' }, { tipo: 'formulario', nome: 'Formulário de solicitação', situacao: 'enviado' }, { tipo: 'sisbio', nome: 'Licença SISBIO', situacao: 'falta', base: 'art. 6º' }],
  documentos: [doc('d1', 'oficio', 'Ofício', 'aceito'), doc('d2', 'formulario', 'Formulário de solicitação', 'enviado', { nome: NOME_MAU, nivel: 'pessoal' }), doc('d0', 'proposta', 'Projeto de pesquisa', 'substituido')],
  equipe: [{ nome: 'Integrante Um', funcao: 'mestrando', instituicao: 'Universidade' }], pareceres: [], decisoes: [], relatorios: [], historico: [{ de: null, para: 'submetida', texto: 'Pedido enviado.', em: '2026-12-10T12:00:00Z' }], ...extra,
})

async function abrir(page, detalhe, { largura = 1366, tema = 'claro', resposta = {}, arquivo = 'conteudo', id = '', painel = PAINEL } = {}) {
  await page.setViewportSize({ width: largura, height: 860 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'supabase-falso.js') })
  await page.addInitScript(([painel, detalhe, tema, resposta, arquivo]) => {
    localStorage.setItem('siguc_tema', tema)
    window.__rpc = []
    const base = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(base(...a), { get(o, k) {
      if (k === 'rpc') return (fn, args) => {
        window.__rpc.push([fn, args])
        if (fn === 'pesq_painel') return Promise.resolve({ data: painel, error: null })
        if (fn === 'pesq_detalhe') return Promise.resolve({ data: detalhe, error: null })
        if (fn === 'pesq_campo') return Promise.resolve({ data: detalhe?.campo || null, error: null })
        if (fn in resposta) return Promise.resolve(resposta[fn])
        return o.rpc(fn, args)
      }
      if (k === 'storage') return { from: () => ({ download: async () => ({ data: new Blob([arquivo], { type: 'application/pdf' }), error: null }), getPublicUrl: () => ({ data: { publicUrl: '' } }), createSignedUrl: async () => ({ data: { signedUrl: '' } }), createSignedUrls: async l => ({ data: l.map(path => ({ path, signedUrl: `${location.origin}/pwa/icons/icon-pesquisa-192.png?${path.split('/')[1]}` })) }) }) }
      return o[k]
    } })
  }, [painel, detalhe, tema, resposta, arquivo])
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  await page.goto(`${BASE}/pages/pesquisas.html${id}`)
  await expect(page.locator('#ps')).toBeVisible()
  return erros
}
const chamadas = (page, fn) => page.evaluate(f => window.__rpc.filter(c => c[0] === f).map(c => c[1]), fn)
const foto = (page, nome) => process.env.PESQ_FOTOS ? page.screenshot({ path: `${process.env.PESQ_FOTOS}/${nome}.png` }) : null

const linha = (page, id) => page.locator(`#ps .imt-linha[data-id="${id}"]`)
const fichaDe = page => page.locator('#ps-ficha')

for (const [largura, tema] of [[1366, 'claro'], [1366, 'escuro'], [900, 'claro'], [390, 'claro']]) {
  test(`lista e ficha sem rolar de lado (${largura}px, ${tema})`, async ({ page }) => {
    const erros = await abrir(page, ficha('submetida', {}, { conferir: true, designar_uc: true }), { largura, tema })
    // cada pesquisa num grupo só, na ordem do que é mais urgente; encerradas ficam fora
    expect(await page.locator('#ps .imt-grupo').evaluateAll(l => l.map(g => [g.dataset.grupo, [...g.querySelectorAll('.imt-linha')].map(x => x.dataset.id).join()])))
      .toEqual([['minha', '0011'], ['vencida', '0009'], ['pendencia', '0005,0006'], ['sema', '0008'], ['pesquisador', '0010,0007']])
    await expect(linha(page, '0011')).toContainText('Conferir os documentos')
    await expect(linha(page, '0009')).toContainText('Venceu há 3 dias')
    await expect(linha(page, '0009')).toContainText('Parecer da UC: Fulano; Parecer da biodiversidade: Beltrano')
    const larga = largura === 1366, f = fichaDe(page)
    if (larga) await expect(page.locator('#ps-vaga #ps-ficha')).toBeVisible()
    else { await expect(f).toBeHidden(); await foto(page, `lista-${largura}-${tema}`); await linha(page, '0011').locator('.imt-abre').click() }
    await expect(page.locator('#ps-passo')).toContainText('Falta o pesquisador enviar: Licença SISBIO')
    await expect(page.locator('.imt-btn-ouro')).toHaveCount(1)
    await expect(page.locator('.imt-btn-ouro')).toHaveText('Conferir: Formulário de solicitação')
    await foto(page, `ficha-${largura}-${tema}`)
    // com espaço, os documentos ficam ao lado; sem espaço, vêm primeiro
    const [lado, resto] = await page.evaluate(() => ['.imt-lado', '.imt-resto'].map(s => { const r = document.querySelector('#ps-ficha ' + s).getBoundingClientRect(); return { x: r.left, d: r.right, y: r.top } }))
    if (largura >= 900) { expect(lado.x).toBeGreaterThanOrEqual(resto.d - 1); expect(lado.y).toBeLessThan(resto.y) } else expect(lado.y).toBeLessThan(resto.y)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(await page.evaluate(() => { const c = document.querySelector('#ps-ficha .imt-det-corpo'); return c.scrollWidth - c.clientWidth })).toBeLessThanOrEqual(0)
    expect(await page.evaluate(() => window.__invadiu)).toBeUndefined()
    expect(await textosRuins(page, larga ? '#ps-raiz *, .imt-alto *' : '#ps-ficha *')).toEqual([])
    if (!larga) { await page.keyboard.press('Escape'); await expect(f).toBeHidden(); await expect(linha(page, '0011').locator('.imt-abre')).toBeFocused() }
    expect(erros).toEqual([])
  })
}

test('filtros: o número é o que aparece; agrupar por etapa; encerradas só quando se pede', async ({ page }) => {
  await abrir(page, ficha('submetida'))
  await page.locator('[data-imt="filtros-abrir"]').click()
  for (const o of await page.locator('#ps-filtros [data-imt-op]').evaluateAll(l => l.map(b => ({ k: b.dataset.k, n: +b.querySelector('.imt-n').textContent })))) {
    await page.locator(`#ps-filtros [data-k="${o.k}"]`).click()
    await expect(page.locator('#ps .imt-linha'), o.k).toHaveCount(o.n)
    await page.locator(`#ps-filtros [data-k="${o.k}"]`).click()
  }
  await page.locator('[data-imt-marca="vencida"]').check()
  await expect(page.locator('#ps .imt-linha')).toHaveCount(2)
  await page.locator('[data-imt-marca="vencida"]').uncheck()
  await page.locator('[data-imt-agrupar="etapa"]').click()
  expect(await page.locator('#ps .imt-grupo-h span:first-of-type').allTextContents()).toEqual(['Conferência', 'Pareceres', 'Decisão', 'Termo e autorização', 'Campo e relatórios'])
  await page.getByRole('button', { name: 'Ver as encerradas e arquivadas (2)' }).click()
  await expect(linha(page, '0003')).toContainText('Negada')
  await expect(page.locator('#ps .imt-linha')).toHaveCount(9)
})

test('sem nenhum pedido, a página diz isso e não mostra colunas vazias', async ({ page }) => {
  await abrir(page, null, { painel: [] })
  await expect(page.locator('#ps-grupos')).toContainText('Nenhum pedido de pesquisa ainda')
  await expect(fichaDe(page)).toBeHidden()
  await expect(page.getByRole('button', { name: 'Nova pesquisa' })).toBeVisible()
})

test('documento só pode ser avaliado depois de aberto, e vai com o código do arquivo baixado', async ({ page }) => {
  await abrir(page, ficha('submetida', {}, { conferir: true }), { id: '?pesquisa=0011' })
  await page.locator('.imt-btn-ouro[data-ps-doc="d2"]').click()
  await expect(page.getByRole('radio', { name: 'Recusar' })).toBeDisabled()
  await page.locator('[data-abrir]').click()
  await expect(page.getByRole('radio', { name: 'Recusar' })).toBeEnabled()
  await page.getByRole('radio', { name: 'Recusar' }).check()
  await page.locator('[name=m]').fill('Falta a assinatura')
  await page.locator('[data-ok]').click()
  await expect(page.locator('#ps-ficha .imt-form')).toHaveCount(0)
  expect(await chamadas(page, 'pesq_documento_avaliar')).toEqual([{ p_doc: 'd2', p_aceito: false, p_motivo: 'Falta a assinatura', p_sha256: SHA }])
})

test('arquivo diferente do enviado não pode ser avaliado', async ({ page }) => {
  await abrir(page, ficha('submetida', {}, { conferir: true }), { id: '?pesquisa=0011', arquivo: 'outro' })
  await page.locator('.imt-btn-ouro[data-ps-doc="d2"]').click()
  await expect(page.locator('.imt-form .ps-mal')).toContainText('diferente do que foi enviado')
  await expect(page.locator('[data-ok], [data-aval]')).toHaveCount(0)
})

test('parecer: senha errada mantém a janela e o texto; os botões seguem o que o banco diz', async ({ page }) => {
  const d = ficha('pareceres', { exigidos: [{ tipo: 'oficio', nome: 'Ofício', situacao: 'aceito' }], pareceres: [{ setor: 'biodiversidade', rodada: 1, aberto: false }] }, { parecer_uc: true })
  await abrir(page, d, { id: '?pesquisa=0011', resposta: { pesq_parecer: { data: { ok: false, erro: 'Senha incorreta.' }, error: null } } })
  await expect(page.locator('[data-ps="parecer-bio"]')).toHaveCount(0)
  await expect(page.locator('#ps-ficha')).toContainText('O texto abre quando os dois estiverem prontos')
  await page.locator('[data-ps="parecer-uc"]').click()
  await foto(page, 'parecer')
  for (const s of await page.locator('.ps-crit-form select').all()) await s.selectOption('adequado')
  await page.locator('[name=t]').fill('Parecer com texto suficiente.')
  await page.locator('[name=c]').selectOption('favoravel')
  await page.locator('[name=senha]').fill('x')
  await page.locator('[data-ok]').click()
  await expect(page.locator('.ps-form .ps-erro')).toHaveText('Senha incorreta.')
  await expect(page.locator('[name=t]')).toHaveValue('Parecer com texto suficiente.')
  const [a] = await chamadas(page, 'pesq_parecer')
  expect(a.p.setor).toBe('uc'); expect(Object.keys(a.p.criterios)).toHaveLength(7)
})

test('decisão: condições dos pareceres já vêm escritas e a validade só aparece ao autorizar', async ({ page }) => {
  const par = s => ({ setor: s, rodada: 1, aberto: true, conclusao: 'favoravel_condicoes', criterios: {}, texto: 'Ok', condicionantes: 'Avisar antes de ir a campo.', autor: 'A', criado_em: '2026-12-12T12:00:00Z' })
  await abrir(page, ficha('decisao', { pareceres: [par('uc'), par('biodiversidade')] }, { decidir: true }), { id: '?pesquisa=0011', resposta: { pesq_decidir: { data: { ok: true }, error: null } } })
  await page.locator('[data-ps="decidir"]').click()
  await expect(page.locator('[name=v]')).toBeHidden()
  await page.locator('.ps-form').getByLabel('Autorizar').check()
  await expect(page.locator('[name=c]')).toHaveValue('Avisar antes de ir a campo.')
  await expect(page.locator('[name=v]')).toHaveValue('2027-08-31')
  await page.locator('[name=t]').fill('Atende à norma e aos pareceres.')
  await page.locator('[name=senha]').fill('x')
  await page.locator('[data-ok]').click()
  await expect(page.locator('#ps-ficha .imt-form')).toHaveCount(0)
  expect((await chamadas(page, 'pesq_decidir'))[0].p).toMatchObject({ autoriza: true, validade: '2027-08-31' })
})

test('dossiê traz todos os arquivos, inclusive a versão antiga, com os códigos no índice', async ({ page }) => {
  await abrir(page, ficha('submetida', {}, { conferir: true }), { id: '?pesquisa=0011' })
  const [baixa] = await Promise.all([page.waitForEvent('download'), page.locator('[data-ps="dossie"]').click()])
  const z = await JSZip.loadAsync(fs.readFileSync(await baixa.path()))
  expect(Object.keys(z.files).filter(n => /^documentos\/./.test(n))).toHaveLength(3)
  const indice = await z.file('indice.txt').async('string')
  expect(indice.split(SHA).length - 1).toBe(3)
  expect(await z.file('processo.html').async('string')).toContain('Resumo do projeto.')
  expect((await chamadas(page, 'pesq_dossie_registrar'))[0].p_arquivos).toBe(4)
})

test('em campo: responder a ida, conferir coleta e acervo com pacote do SiBBr', async ({ page }) => {
  const campo = { idas: [{ id: 'i1', inicio: '2027-01-20', fim: '2027-01-22', local: 'Trilha norte', atividades: 'Coleta', situacao: 'pedida', quem: ['Pessoa Um'] }], equipe_pendente: [{ id: 'e9', nome: 'Pessoa Nova', funcao: 'bolsista' }],
    credenciais: [{ id: 'c1', numero: 'AAP-01', nome: 'Pessoa Um', funcao: 'responsavel', situacao: 'valida', token: 't' }], coletas: [{ id: 'k1', nome_cientifico: 'Astyanax sp.', material: 'animal', quantidade: 2, unidade: 'exemplar', lat: -9.9, lng: -67.8, coletado_em: '2027-01-20T12:00:00Z', coletor: 'Pessoa Um',
      fotos: [{ caminho: '0011/foto-coleta_u_aa.jpg' }, { caminho: '0011/foto-coleta_u_bb.jpg' }], correcao: { vezes: 2, em: '2027-01-21T12:00:00Z', campos: ['quantidade', 'lat', 'lng'] } }],
    abordagens: [{ em: '2027-01-21T12:00:00Z', regular: true, nome: 'Pessoa Um', por: 'Gestor' }] }
  const acervo = { ucs: [{ id: 'u', nome: 'Parque' }], estudos: [{ id: 'e1', titulo: 'Aves do parque', autores: 'Autora', ano: 2020, ucs: ['u'] }, { id: 'e2', titulo: 'Peixes do lago', autores: 'Autor', ano: 2011, ucs: ['u'], referencia: 'Revista, v. 1', link: 'https://x.org/a', acesso: 'aberto', assuntos: ['aguas'] }], pesquisas: [] }
  await abrir(page, { ...ficha('em_campo', { pesquisa: { aap_numero: 'AAP/1', aap_validade: '2027-08-31' } }, { conferir: true }), campo }, { id: '?pesquisa=0011', resposta: {
    pesquisa_banco_publico: { data: acervo, error: null }, pesq_acervo_situacao: { data: { edita: true, confirma: true, confirmados: ['e2'] }, error: null }, pesq_ocorrencias: { data: [{ occurrenceID: 'x1', scientificName: 'Astyanax\tsp.', decimalLatitude: -9.9 }], error: null } } })
  await expect(page.locator('#ps-passo')).toContainText('ida a campo para responder')
  await foto(page, 'ficha-campo')
  await page.locator('.imt-btn-ouro[data-ps-campo="ida"]').click(); await page.getByRole('radio', { name: /Tem risco/ }).check(); await page.locator('[name=t]').fill('Trecho com corredeira'); await page.locator('[data-ok]').click()
  await expect(page.locator('#ps-ficha .imt-form')).toHaveCount(0)
  expect(await chamadas(page, 'pesq_ida_responder')).toEqual([{ p_ida: 'i1', p_resposta: 'falta_termo', p_texto: 'Trecho com corredeira' }])
  // a foto e o que foi corrigido aparecem na lista e na hora de conferir
  await expect(page.locator('.ps-fotos img')).toHaveCount(2); await expect.poll(() => page.locator('.ps-fotos img').last().evaluate(i => i.naturalWidth)).toBeGreaterThan(0)
  await expect(page.locator('#ps-ficha')).toContainText(/Corrigida 2 vezes, a última em .*: quantidade, ponto/)
  await page.locator('.ps-fotos a').first().click(); await expect(page.locator('.imt-visor')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('.imt-visor')).toHaveCount(0)
  await page.locator('[data-ps-campo="coleta"]').click(); await expect(page.locator('.imt-form .imt-fotos a[href*="foto-coleta_u_bb"]')).toHaveCount(1); await foto(page, 'conferir-coleta'); await page.getByRole('radio', { name: 'Confere', exact: true }).check(); await page.locator('[data-ok]').click()
  await expect(page.locator('#ps-ficha .imt-form')).toHaveCount(0); expect((await chamadas(page, 'pesq_coleta_conferir'))[0].p_confere).toBe(true)
  
  await page.getByRole('button', { name: 'Estudos publicados' }).click(); await expect(page.locator('[data-lista] li')).toHaveCount(2)
  await expect(page.locator('.modal-body')).toContainText('1 espera a confirmação do DEBIO')
  await foto(page, 'acervo')
  await page.getByLabel('Mostrar', { exact: true }).selectOption('falta'); await expect(page.locator('[data-lista] li')).toHaveCount(1)
  await page.locator('[data-conf="e1"]').click(); await expect(page.locator('[data-lista]')).toContainText('Nenhum estudo')
  expect(await chamadas(page, 'pesq_estudo_confirmar')).toEqual([{ p_id: 'e1' }])
  await page.getByLabel('Mostrar', { exact: true }).selectOption(''); await page.locator('[data-ps-estudo="e2"]').click()
  await expect(page.locator('[name=referencia]')).toHaveValue('Revista, v. 1'); await expect(page.getByRole('radio', { name: 'Texto completo aberto' })).toBeChecked()
  await foto(page, 'acervo-editar')
  await expect(page.getByRole('checkbox', { name: 'Lagos e rios' })).toBeChecked(); await page.getByRole('checkbox', { name: 'Insetos' }).check()
  await page.getByRole('radio', { name: 'Só o resumo' }).check(); await page.getByRole('dialog', { name: 'Editar estudo' }).locator('[data-ok]').click()
  await expect.poll(async () => (await chamadas(page, 'pesq_estudo_salvar'))[0]?.p).toMatchObject({ id: 'e2', assuntos: ['insetos', 'aguas'], acesso: 'resumo', referencia: 'Revista, v. 1', link: 'https://x.org/a' })
  await expect(page.locator('[data-ps="dwc"]')).toBeVisible()
  const [zip] = await Promise.all([page.waitForEvent('download'), page.locator('[data-ps="dwc"]').click()])
  const z = await JSZip.loadAsync(fs.readFileSync(await zip.path()))
  expect((await z.file('occurrence.txt').async('string')).split('\n')).toEqual(['occurrenceID\tscientificName\tdecimalLatitude', 'x1\tAstyanax sp.\t-9.9'])
  expect(await z.file('meta.xml').async('string')).toContain('fieldsTerminatedBy="\\t"')
})

// PDF mínimo de uma página, com texto de verdade
const pdfDe = linhas => { const c = 'BT /F1 11 Tf 40 760 Td 14 TL ' + linhas.map(l => `(${l.replace(/[()\\]/g, '')}) Tj T*`).join(' ') + ' ET'
  const o = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${c.length} >>\nstream\n${c}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  let t = '%PDF-1.4\n'; const pos = o.map((x, i) => { const p = t.length; t += `${i + 1} 0 obj\n${x}\nendobj\n`; return p }), x = t.length
  return Buffer.from(t + `xref\n0 6\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`, 'latin1') }
const EST = [{ id: 'e1', titulo: 'Comunidades de palmeiras em florestas com bambu', autores: 'A', ano: 2013, ucs: ['u'] }, { id: 'e2', titulo: 'Comunidades de palmeiras em florestas com bambu e sem bambu', autores: 'B', ano: 2014, ucs: ['u'], doi: '10.1/x' }, { id: 'e3', titulo: 'Zooplankton of an oxbow lake in Acre', autores: 'C', ano: 2004, ucs: ['u'] }]
async function acervo(page, situacao, opc = {}) {
  await abrir(page, ficha('em_campo', {}, {}), { ...opc, resposta: { pesquisa_banco_publico: { data: { ucs: [{ id: 'u', nome: 'Parque' }], estudos: EST, pesquisas: [] }, error: null }, pesq_acervo_situacao: { data: { edita: true, confirma: true, admin: false, confirmados: [], licencas: { e2: 'cc-by' }, arquivos: {}, publicacao: null, ...situacao }, error: null }, pesq_arquivo_registrar: { data: 'novo', error: null } } })
  await page.evaluate(() => { const c = db.storage; window.__sobe = []; const f = b => ({ ...c.from(b), createSignedUrls: async l => { window.__cap = (window.__cap || 0) + 1; return { data: l.map(path => ({ path, signedUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=' })) } }, upload: async (n, a) => { window.__sobe.push([b, n, a.size]); return { error: null } } }); Object.defineProperty(window, '__st', { value: { from: f } }); const orig = db; db = new Proxy(orig, { get: (o, k) => k === 'storage' ? window.__st : o[k] }) })
  await page.getByRole('button', { name: 'Estudos publicados' }).click(); await expect(page.locator('[data-lista] li')).toHaveCount(3)
}
test('enviar PDFs: sugere o estudo pelo texto, exige motivo e prova, e só envia o que está pronto', async ({ page }) => {
  await acervo(page, {}); await expect(page.locator('.pac-pub')).toContainText('desligado')
  await page.locator('[data-ps="pdf-enviar"]').click(); const dlg = page.getByRole('dialog', { name: 'Enviar PDFs' })
  await dlg.locator('[data-arqs]').setInputFiles([
    { name: 'a.pdf', mimeType: 'application/pdf', buffer: pdfDe(['COMUNIDADES DE PALMEIRAS EM', 'FLORESTAS COM BAMBU E SEM BAMBU', 'Autora B']) },
    { name: 'scan_01.pdf', mimeType: 'application/pdf', buffer: pdfDe(['-']) }, { name: 'quebrado.pdf', mimeType: 'application/pdf', buffer: Buffer.from('nada') }])
  const it = n => dlg.locator('.pac-item').nth(n)
  await expect(it(2)).toContainText('Não abriu como PDF'); await expect(it(0).locator('[data-c=estudo]')).toHaveValue('e2')
  await expect(it(0)).toContainText('O título do estudo está no arquivo'); await expect(it(0).locator('[data-c=licenca]')).toHaveValue('cc-by'); await expect(it(0).locator('[data-c=prova]')).toHaveValue('https://doi.org/10.1/x')
  await expect(it(1)).toContainText('sem texto para ler'); await expect(it(1).locator('[data-c=estudo]')).toHaveValue('')
  await foto(page, 'pdf-enviar')
  await dlg.locator('[data-ok]').click(); await expect(dlg.locator('.ps-erro')).toContainText('1 enviado'); await expect(dlg.locator('.pac-item').first()).toContainText('Escolha o estudo')
  const [p] = (await chamadas(page, 'pesq_arquivo_registrar')).map(c => c.p); expect(p).toMatchObject({ estudo_id: 'e2', nome: 'a.pdf', motivo: 'licenca', licenca: 'cc-by', prova: 'https://doi.org/10.1/x', autorizacao: '' })
  expect(p.caminho).toMatch(new RegExp('^e2/' + p.sha256 + '-\\d+\\.pdf$')); expect((await page.evaluate(() => window.__sobe)).map(x => x[1].slice(0, 8))).toEqual(['e2/' + p.sha256.slice(0, 5), 'e2/capa-']); expect(p.capa).toMatch(/^e2\/capa-[0-9a-f]{64}-\d+\.jpg$/); expect((await page.evaluate(() => window.__sobe))[1][2]).toBeGreaterThan(500)
  // autorização do autor é obrigatória e sobe junto
  await it(0).locator('[data-c=estudo]').selectOption('e3'); await it(0).locator('[data-c=motivo]').selectOption('autor'); await dlg.locator('[data-ok]').click(); await expect(dlg.locator('.pac-item').first()).toContainText('Anexe a autorização')
  await it(0).locator('[data-c=autorizacao]').setInputFiles({ name: 'carta.png', mimeType: 'image/png', buffer: Buffer.from('x') }); await dlg.locator('[data-ok]').click()
  await expect.poll(async () => (await chamadas(page, 'pesq_arquivo_registrar'))[1]?.p.autorizacao).toMatch(/^e3\/autorizacao-[0-9a-f]{64}-\d+\.png$/)
})
test('sugestão de estudo: título quase igual fica com o mais completo, e na dúvida não sugere', async ({ page }) => {
  await acervo(page, {})
  expect(await page.evaluate(E => [pacSugerir('Comunidades de palmeiras em florestas com bambu Ferreira', 'x.pdf', E), pacSugerir('Comunidades de palmeiras em florestas com bambu e sem bambu', 'x.pdf', E), pacSugerir('texto qualquer sobre palmeiras', 'x.pdf', E), pacSugerir('', 'zooplankton_oxbow_lake_acre.pdf', E)], EST))
    .toEqual([{ id: 'e1', certo: true }, { id: 'e2', certo: true }, null, { id: 'e3', certo: false }])
  expect(await page.evaluate(() => [pacAcharLicenca('see http://creativecommons.org/licenses/by-nc/4.0/'), pacAcharLicenca('under CC BY-NC-ND license'), pacAcharLicenca('todos os direitos reservados')])).toEqual(['cc-by-nc', 'cc-by-nc-nd', null])
})
test('conferir PDF: só confirma depois de abrir e marcar tudo; arquivo diferente não pode; retirar pede motivo', async ({ page }) => {
  const sha = require('crypto').createHash('sha256').update('conteudo').digest('hex'), arq = (x) => ({ id: 'a1', caminho: 'e1/x.pdf', nome: 'x.pdf', tamanho: 5000, sha256: sha, motivo: 'licenca', licenca: 'cc-by', prova: 'https://x.org/l', enviado_por: 'Fulana', enviado_em: '2026-12-26T12:00:00Z', conferido_em: null, publico: false, ...x })
  await acervo(page, { arquivos: { e1: arq(), e2: arq({ id: 'a2', sha256: 'f'.repeat(64) }) } }, { largura: 390 })
  expect(await page.evaluate(() => document.querySelector('.modal-body').scrollWidth <= document.querySelector('.modal-body').clientWidth)).toBe(true); await foto(page, 'pdf-lista-390')
  await page.locator('[data-pdf="e1"]').click(); const dlg = page.getByRole('dialog', { name: 'PDF do estudo' })
  await expect(dlg.locator('[name=a]')).toBeDisabled(); await dlg.locator('[data-ok]').click(); await expect(dlg.locator('.ps-erro')).toContainText('três itens')
  await page.evaluate(() => document.querySelector('[data-abrir]').addEventListener('click', e => e.preventDefault())); await dlg.locator('[data-abrir]').click(); await foto(page, 'pdf-conferir')
  for (const n of 'abc') await dlg.locator(`[name=${n}]`).check()
  await dlg.locator('[data-ok]').click(); await expect.poll(() => chamadas(page, 'pesq_arquivo_confirmar')).toEqual([{ p_id: 'a1', p_sha256: sha }])
  await page.locator('#pac-lista [data-pdf="e2"]').click(); await expect(dlg).toContainText('diferente do que foi enviado'); await expect(dlg.locator('[data-ok]')).toHaveCount(0)
  await dlg.locator('[data-retirar]').click(); const r = page.getByRole('dialog', { name: 'Retirar o PDF' }); await r.locator('[name=t]').fill('O autor pediu'); await r.locator('[data-ok]').click()
  await expect.poll(() => chamadas(page, 'pesq_arquivo_retirar')).toEqual([{ p_id: 'a2', p_motivo: 'O autor pediu' }])
})

test('capas na lista, filtros com e sem PDF, e PDF guardado que recebe a autorização depois', async ({ page }) => {
  const sha = require('crypto').createHash('sha256').update('conteudo').digest('hex'), arq = x => ({ id: 'a1', caminho: 'e1/x.pdf', nome: 'x.pdf', tamanho: 5000, sha256: sha, motivo: 'pendente', capa: 'e1/capa.jpg', enviado_por: 'Fulana', enviado_em: '2026-12-26T12:00:00Z', conferido_em: null, publico: false, ...x })
  await acervo(page, { confirmados: ['e3'], arquivos: { e1: arq(), e2: arq({ id: 'a2', capa: 'e2/capa.jpg', motivo: 'sema' }) } }, { largura: 390 })
  await expect(page.locator('.pac-capa img')).toHaveCount(2); await expect(page.locator('.pac-capa img').first()).toHaveAttribute('src', /^data:/); await foto(page, 'capas-lista-390')
  expect(await page.evaluate(() => document.querySelector('.modal-body').scrollWidth <= document.querySelector('.modal-body').clientWidth)).toBe(true)
  const f = page.getByLabel('Mostrar', { exact: true }), n = page.locator('[data-lista] li')
  await f.selectOption('pdf'); await expect(n).toHaveCount(2); await f.selectOption('sem'); await expect(n).toHaveCount(1); await f.selectOption('espera'); await expect(n).toHaveCount(1)
  await f.selectOption('pend'); await expect(n).toHaveCount(1); await expect(n).toContainText('falta a autorização'); expect(await page.evaluate(() => window.__cap)).toBe(1)
  await page.locator('.pac-capa').click(); const dlg = page.getByRole('dialog', { name: 'PDF do estudo' }); await expect(dlg.locator('[data-ok]')).toHaveCount(0); await expect(dlg).toContainText('Só a equipe')
  await dlg.getByRole('button', { name: 'Registrar autorização' }).click(); const m = page.getByRole('dialog', { name: 'Por que pode ser publicado' })
  await m.locator('[data-ok]').click(); await expect(m.locator('.ps-erro')).toContainText('Diga por que'); await m.locator('[data-c=motivo]').selectOption('autor'); await m.locator('[data-ok]').click(); await expect(m.locator('.ps-erro')).toContainText('Anexe'); await foto(page, 'registrar-autorizacao')
  await m.locator('[data-c=autorizacao]').setInputFiles({ name: 'c.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }); await m.locator('[data-ok]').click()
  await expect.poll(async () => (await chamadas(page, 'pesq_arquivo_motivo'))[0]).toMatchObject({ p_id: 'a1', p: { motivo: 'autor' } }); expect((await chamadas(page, 'pesq_arquivo_motivo'))[0].p.autorizacao).toMatch(/^e1\/autorizacao-/)
})

// ── Autorização dos autores (427). Nomes inventados. ──
const AUT = x => ({ data: { email: 'setor@x.org', texto: { id: 3, assunto: 'Pedido', corpo: 'Corpo {{autor}}', cobranca: 'Lembrete {{estudos}}', criado_em: '2026-12-26T12:00:00Z', validado_em: '2026-12-26T12:00:00Z', parecer: 'Parecer 1/2027', validado_por: 'Fulana' },
  autores: [{ id: 'p1', nome: 'Autora Exemplo Silva', email: 'autora@x.org', origem: '', estudos: ['e1', 'e3'] }], estudos: {}, ...x }, error: null })
const abrirAutores = async (page, aut, sit = {}, opc = {}) => {
  EST[2].autores = 'SILVA, A. E.; OUTRO, B.'
  await abrir(page, ficha('em_campo', {}, {}), { ...opc, id: '?autores=1', resposta: { pesquisa_banco_publico: { data: { ucs: [{ id: 'u', nome: 'Parque' }], estudos: EST, pesquisas: [] }, error: null }, pesq_acervo_situacao: { data: { edita: true, confirma: true, admin: true, confirmados: [], licencas: { e2: 'cc-by' }, arquivos: {}, publicacao: null, ...sit }, error: null },
    pesq_autores_dados: aut, pesq_autor_pedido_texto: { data: { texto_id: 3, validado: !!aut.data.texto.validado_em, para: 'autora@x.org', setor: 'setor@x.org', assunto: 'Pedido', corpo: 'Olá.\n1. Estudo <b>x</b>' }, error: null }, ...Object.fromEntries(['pesq_autor_salvar', 'pesq_autor_pedido_registrar', 'pesq_autor_cobrar', 'pesq_autor_responder', 'pesq_autor_texto_salvar', 'pesq_autor_texto_validar', 'pesq_autor_remover'].map(f => [f, { data: null, error: null }])) } })
  const d = page.getByRole('dialog', { name: 'Autorização dos autores' }); await expect(d).toBeVisible(); return d
}
const cabe = page => page.evaluate(() => [...document.querySelectorAll('.modal-body')].every(b => b.scrollWidth <= b.clientWidth))
test('autores: monta o e-mail com os estudos marcados e só registra quando a pessoa diz que enviou', async ({ page }) => {
  const d = await abrirAutores(page, AUT(), {}, { largura: 390 }); await expect(d).toContainText('2 estudos dependem'); await expect(d).toContainText('2 para pedir'); expect(await cabe(page)).toBe(true); await foto(page, 'autores-390')
  await d.getByRole('button', { name: /^Montar e-mail/ }).click(); const m = page.getByRole('dialog', { name: 'Pedir autorização' })
  await expect(m.locator('[data-corpo]')).toHaveText(/1\. Estudo <b>x<\/b>/); await expect(m.locator('[data-abrir]')).toHaveAttribute('href', 'mailto:autora%40x.org?subject=Pedido'); expect(await cabe(page)).toBe(true); await foto(page, 'autores-email-390')
  await m.locator('[data-est] input[value=e3]').uncheck(); await expect.poll(async () => (await chamadas(page, 'pesq_autor_pedido_texto')).at(-1)).toEqual({ p_autor: 'p1', p_estudos: ['e1'], p_pedido: null })
  expect(await chamadas(page, 'pesq_autor_pedido_registrar')).toEqual([]); await m.locator('[data-ok]').click()
  await expect.poll(async () => (await chamadas(page, 'pesq_autor_pedido_registrar'))[0]).toMatchObject({ p_autor: 'p1', p_estudos: ['e1'], p_texto: 3 })
})
test('autores: texto em rascunho mostra o e-mail mas não deixa copiar nem registrar; administrador registra o parecer; Word sai', async ({ page }) => {
  const a = AUT(); a.data.texto.validado_em = null; a.data.texto.parecer = null
  const d = await abrirAutores(page, a); await expect(d).toContainText('rascunho'); await d.getByRole('button', { name: /^Montar e-mail/ }).click()
  const m = page.getByRole('dialog', { name: 'Pedir autorização' }); await expect(m).toContainText('Só para conferir'); await expect(m.locator('[data-ok], [data-cp], [data-abrir]')).toHaveCount(0); await foto(page, 'autores-rascunho'); await m.locator('.modal-footer button').click()
  await d.getByRole('button', { name: 'Ver o texto' }).click(); const t = page.getByRole('dialog', { name: 'Texto do pedido' }); await expect(t.locator('[name=corpo]')).toHaveValue('Corpo {{autor}}'); await foto(page, 'autores-texto')
  const [w] = await Promise.all([page.waitForEvent('download'), t.locator('[data-word]').click()]); expect(w.suggestedFilename()).toBe('pedido-de-autorizacao-versao-3.docx'); const x = await (await JSZip.loadAsync(fs.readFileSync(await w.path()))).file('word/document.xml').async('string'); expect(x).toContain('rascunho para análise'); expect(x).toContain('Corpo {{autor}}')
  await t.locator('[data-ok]').click(); await expect(t.locator('.ps-erro')).toContainText('Nada mudou')
  await t.locator('[data-val]').click(); const v = page.getByRole('dialog', { name: 'Parecer do Jurídico' }); await v.locator('[name=t]').fill('Parecer 1/2027'); await v.locator('[data-ok]').click(); await expect.poll(() => chamadas(page, 'pesq_autor_texto_validar')).toEqual([{ p_id: 3, p_parecer: 'Parecer 1/2027' }])
})
test('autores: 30 dias sem resposta pede lembrete; resposta exige o anexo e guarda uma cópia por estudo', async ({ page }) => {
  const r = { situacao: 'cobrar', pedido: 'd1', autor: 'p1', enviado_em: '2026-11-01', cobrado_em: null, cobrancas: 0 }
  const d = await abrirAutores(page, AUT({ estudos: { e1: r, e3: { ...r } } }), {}, { tema: 'escuro' }); await page.evaluate(() => { const o = db; db = new Proxy(o, { get: (x, k) => k === 'storage' ? { from: () => ({ upload: async n => { (window.__up ||= []).push(n); return { error: null } } }) } : x[k] }) })
  await d.getByLabel('Mostrar contatos').selectOption('pedir'); await expect(d).toContainText('Nenhum contato nesta situação'); await d.getByLabel('Mostrar contatos').selectOption('cobrar'); await foto(page, 'autores-escuro')
  await d.getByRole('button', { name: /^Lembrar/ }).click(); const l = page.getByRole('dialog', { name: 'Lembrar o autor' }); await l.locator('[data-ok]').click(); await expect.poll(async () => (await chamadas(page, 'pesq_autor_cobrar'))[0]?.p_pedido).toBe('d1')
  await d.getByRole('button', { name: /^Registrar resposta/ }).click(); const m = page.getByRole('dialog', { name: 'Registrar resposta' }); await expect(m.locator('[data-est] input:checked')).toHaveCount(2)
  await m.locator('[data-ok]').click(); await expect(m.locator('.ps-erro')).toContainText('Diga o que'); await m.getByLabel('Autorizou', { exact: true }).check(); await m.locator('[data-ok]').click(); await expect(m.locator('.ps-erro')).toContainText('Anexe'); await foto(page, 'autores-resposta')
  await m.locator('[data-arq]').setInputFiles({ name: 'r.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }); await m.locator('[data-ok]').click()
  await expect.poll(async () => (await chamadas(page, 'pesq_autor_responder'))[0]?.p).toMatchObject({ resposta: 'autorizado', itens: [{ estudo: 'e1' }, { estudo: 'e3' }] })
  expect(await page.evaluate(() => window.__up.map(n => n.replace(/-[0-9a-f]{64}-\d+/, '')))).toEqual(['e1/autorizacao.pdf', 'e3/autorizacao.pdf'])
})
test('autores: incluir contato sugere pelo nome sem marcar sozinho, e a lista principal mostra a situação e filtra', async ({ page }) => {
  const d = await abrirAutores(page, AUT({ autores: [], estudos: { e1: { situacao: 'recusado', respondido_em: '2026-12-20' } } })); await d.getByRole('button', { name: 'Incluir contato' }).click()
  const m = page.getByRole('dialog', { name: 'Incluir contato' }); await m.locator('[name=nome]').fill('Ana Exemplo Silva'); await expect(m.locator('[data-est] label')).toHaveCount(1); await expect(m.locator('[data-est] input')).not.toBeChecked(); await foto(page, 'autores-contato')
  await m.locator('[data-est] input').check(); await m.locator('[name=email]').fill('ana@x.org'); await m.locator('[data-ok]').click(); await expect.poll(async () => (await chamadas(page, 'pesq_autor_salvar'))[0]?.p).toMatchObject({ id: '', nome: 'Ana Exemplo Silva', email: 'ana@x.org', estudos: ['e3'] })
  await d.locator('[data-fechar]').click(); const f = page.getByLabel('Mostrar', { exact: true }), n = page.locator('#pac-lista [data-lista] li')
  await f.selectOption('contato'); await expect(n).toHaveCount(1); await expect(n).toContainText('falta o contato do autor'); await f.selectOption('recusado'); await expect(n).toHaveCount(1); await expect(n).toContainText('Recusado em 20/12/2026')
  expect(await page.evaluate(() => [['Marcus Vinicio Neves d’Oliveira', "OLIVEIRA, M. V. N. d'"], ['Evandro José Linhares Ferreira', 'Hechenberger, S. Ferreira, E. J. L.; Silva, R.'], ['Ana Souza', 'SOUZA, Eliete dos Santos'], ['Souza', 'SOUZA, A.']].map(x => pauMesmo(...x)))).toEqual([true, true, false, false])
})
test('autores: PDF que chega depois usa a autorização já guardada, sem pedir o anexo de novo', async ({ page }) => {
  const d = await abrirAutores(page, AUT({ estudos: { e3: { situacao: 'autorizado', arquivo: 'e3/autorizacao-x.pdf' } } })); await d.locator('[data-fechar]').click()
  expect(await page.evaluate(async () => { document.body.insertAdjacentHTML('beforeend', `<div id="zz">${pacCamposMotivo()}</div>`); const z = document.getElementById('zz'); z.querySelector('[data-c=motivo]').value = 'autor'; let e; try { pacLerMotivo(z, 'e1') } catch (x) { e = x.message } return [e, (await pacLerMotivo(z, 'e3')('e3')).autorizacao] })).toEqual(['Anexe a autorização do autor.', 'e3/autorizacao-x.pdf'])
})
