// ── Pesquisas, mesa da SEMA (migrations 400 a 400c) ──
// Executar: npx playwright test tests/pesquisa-mesa.test.js   (servidor estático na raiz, porta 5500)
// A regra é do banco (supabase/tests/pesquisa/local/rodar.sh); aqui é o que a tela mostra e o que ela manda.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const JSZip = require('jszip')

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

async function abrir(page, detalhe, { largura = 1366, tema = 'claro', resposta = {}, arquivo = 'conteudo', id = '' } = {}) {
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
      if (k === 'storage') return { from: () => ({ download: async () => ({ data: new Blob([arquivo], { type: 'application/pdf' }), error: null }), getPublicUrl: () => ({ data: { publicUrl: '' } }), createSignedUrl: async () => ({ data: { signedUrl: '' } }) }) }
      return o[k]
    } })
  }, [PAINEL, detalhe, tema, resposta, arquivo])
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  await page.goto(`${BASE}/pages/pesquisas.html${id}`)
  await expect(page.locator('#ps-corpo')).toBeVisible()
  return erros
}
const chamadas = (page, fn) => page.evaluate(f => window.__rpc.filter(c => c[0] === f).map(c => c[1]), fn)
const foto = (page, nome) => process.env.PESQ_FOTOS ? page.screenshot({ path: `${process.env.PESQ_FOTOS}/${nome}.png` }) : null

for (const [largura, tema] of [[1366, 'claro'], [1366, 'escuro'], [390, 'claro']]) {
  test(`quadro e ficha sem rolar de lado (${largura}px, ${tema})`, async ({ page }) => {
    const erros = await abrir(page, ficha('submetida', {}, { conferir: true, designar_uc: true }), { largura, tema })
    await expect(page.locator('.imd-col')).toHaveCount(5)
    await expect(page.locator('.imd-card')).toHaveCount(7)
    await expect(page.locator('.ps-vez.eu')).toHaveCount(1)
    await foto(page, `quadro-${largura}-${tema}`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    await page.locator('[data-ps-abrir="0011"]').click()
    await expect(page.locator('#ps-prox')).toContainText('Falta o pesquisador enviar: Licença SISBIO')
    await foto(page, `ficha-${largura}-${tema}`)
    expect(await page.evaluate(() => { const c = document.querySelector('.imd-ficha-corpo'); return c.scrollWidth - c.clientWidth })).toBeLessThanOrEqual(0)
    expect(await page.evaluate(() => window.__invadiu)).toBeUndefined()
    await page.keyboard.press('Escape')
    await expect(page.locator('#ps-ficha')).toBeHidden()
    expect(erros).toEqual([])
  })
}

test('"hoje" filtra o quadro e encerradas abrem em lista', async ({ page }) => {
  await abrir(page, null)
  await page.locator('[data-ps-rapido="minha"]').click()
  await expect(page.locator('.imd-card')).toHaveCount(1)
  await page.getByRole('button', { name: 'Mostrar tudo' }).click()
  await page.getByRole('button', { name: /Encerradas e arquivadas/ }).click()
  await expect(page.locator('#ps-corpo tbody tr')).toHaveCount(2)
  await expect(page.locator('#ps-corpo')).toContainText('Negada')
})

test('documento só pode ser avaliado depois de aberto, e vai com o código do arquivo baixado', async ({ page }) => {
  await abrir(page, ficha('submetida', {}, { conferir: true }), { id: '?pesquisa=0011' })
  await page.locator('[data-ps-doc="d2"]').click()
  await expect(page.getByRole('radio', { name: 'Recusar' })).toBeDisabled()
  await page.locator('[data-abrir]').click()
  await expect(page.getByRole('radio', { name: 'Recusar' })).toBeEnabled()
  await page.getByRole('radio', { name: 'Recusar' }).check()
  await page.locator('[name=m]').fill('Falta a assinatura')
  await page.locator('[data-ok]').click()
  await expect(page.locator('.modal-overlay')).toHaveCount(0)
  expect(await chamadas(page, 'pesq_documento_avaliar')).toEqual([{ p_doc: 'd2', p_aceito: false, p_motivo: 'Falta a assinatura', p_sha256: SHA }])
})

test('arquivo diferente do enviado não pode ser avaliado', async ({ page }) => {
  await abrir(page, ficha('submetida', {}, { conferir: true }), { id: '?pesquisa=0011', arquivo: 'outro' })
  await page.locator('[data-ps-doc="d2"]').click()
  await expect(page.locator('.modal .ps-mal')).toContainText('diferente do que foi enviado')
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
  await expect(page.locator('.modal-overlay')).toHaveCount(0)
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
    credenciais: [{ id: 'c1', numero: 'AAP-01', nome: 'Pessoa Um', funcao: 'responsavel', situacao: 'valida', token: 't' }], coletas: [{ id: 'k1', nome_cientifico: 'Astyanax sp.', material: 'animal', quantidade: 2, unidade: 'exemplar', lat: -9.9, lng: -67.8, coletado_em: '2027-01-20T12:00:00Z', coletor: 'Pessoa Um' }],
    abordagens: [{ em: '2027-01-21T12:00:00Z', regular: true, nome: 'Pessoa Um', por: 'Gestor' }] }
  const acervo = { ucs: [{ id: 'u', nome: 'Parque' }], estudos: [{ id: 'e1', titulo: 'Aves do parque', autores: 'Autora', ano: 2020, ucs: ['u'] }, { id: 'e2', titulo: 'Peixes do lago', autores: 'Autor', ano: 2011, ucs: ['u'], referencia: 'Revista, v. 1', link: 'https://x.org/a', acesso: 'aberto' }], pesquisas: [] }
  await abrir(page, { ...ficha('em_campo', { pesquisa: { aap_numero: 'AAP/1', aap_validade: '2027-08-31' } }, { conferir: true }), campo }, { id: '?pesquisa=0011', resposta: {
    pesquisa_banco_publico: { data: acervo, error: null }, pesq_acervo_situacao: { data: { edita: true, confirma: true, confirmados: ['e2'] }, error: null }, pesq_ocorrencias: { data: [{ occurrenceID: 'x1', scientificName: 'Astyanax\tsp.', decimalLatitude: -9.9 }], error: null } } })
  await expect(page.locator('#ps-prox')).toContainText('ida a campo para responder')
  await foto(page, 'ficha-campo')
  await page.locator('[data-ps-campo="ida"]').click(); await page.getByRole('radio', { name: /Tem risco/ }).check(); await page.locator('[name=t]').fill('Trecho com corredeira'); await page.locator('[data-ok]').click()
  await expect(page.locator('.modal-overlay')).toHaveCount(0)
  expect(await chamadas(page, 'pesq_ida_responder')).toEqual([{ p_ida: 'i1', p_resposta: 'falta_termo', p_texto: 'Trecho com corredeira' }])
  await page.locator('[data-ps-campo="coleta"]').click(); await page.getByRole('radio', { name: 'Confere', exact: true }).check(); await page.locator('[data-ok]').click()
  await expect(page.locator('.modal-overlay')).toHaveCount(0); expect((await chamadas(page, 'pesq_coleta_conferir'))[0].p_confere).toBe(true)
  await page.keyboard.press('Escape'); await expect(page.locator('#ps-ficha')).toBeHidden()
  await page.getByRole('button', { name: 'Estudos publicados' }).click(); await expect(page.locator('[data-lista] li')).toHaveCount(2)
  await expect(page.locator('.modal-body')).toContainText('1 espera a confirmação do DEBIO')
  await foto(page, 'acervo')
  await page.getByLabel('Só os que faltam confirmar').check(); await expect(page.locator('[data-lista] li')).toHaveCount(1)
  await page.locator('[data-conf="e1"]').click(); await expect(page.locator('[data-lista]')).toContainText('Nenhum estudo')
  expect(await chamadas(page, 'pesq_estudo_confirmar')).toEqual([{ p_id: 'e1' }])
  await page.getByLabel('Só os que faltam confirmar').uncheck(); await page.locator('[data-ps-estudo="e2"]').click()
  await expect(page.locator('[name=referencia]')).toHaveValue('Revista, v. 1'); await expect(page.getByRole('radio', { name: 'Texto completo aberto' })).toBeChecked()
  await foto(page, 'acervo-editar')
  await page.getByRole('radio', { name: 'Só o resumo' }).check(); await page.getByRole('dialog', { name: 'Editar estudo' }).locator('[data-ok]').click()
  await expect.poll(async () => (await chamadas(page, 'pesq_estudo_salvar'))[0]?.p).toMatchObject({ id: 'e2', acesso: 'resumo', referencia: 'Revista, v. 1', link: 'https://x.org/a' })
  await expect(page.locator('[data-ps="dwc"]')).toBeVisible()
  const [zip] = await Promise.all([page.waitForEvent('download'), page.locator('[data-ps="dwc"]').click()])
  const z = await JSZip.loadAsync(fs.readFileSync(await zip.path()))
  expect((await z.file('occurrence.txt').async('string')).split('\n')).toEqual(['occurrenceID\tscientificName\tdecimalLatitude', 'x1\tAstyanax sp.\t-9.9'])
  expect(await z.file('meta.xml').async('string')).toContain('fieldsTerminatedBy="\\t"')
})
