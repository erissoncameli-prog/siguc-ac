// ── Pesquisa: envio pelo portal, documentos e login do pesquisador (migrations 396 a 400c) ──
// Executar: npx playwright test tests/pesquisa-acesso.test.js   (servidor estático na raiz, porta 5500)
// A regra de quem pode o quê é do banco (supabase/tests/pesquisa/10_controle_de_acesso.sql); aqui é o que a tela faz.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })

// nome de arquivo escolhido pelo pesquisador que, dentro de um onclick, virava código
const NOME_MAU = "a');window.__invadiu=1;('.pdf"

// Cliente com a MESMA limitação do real: a consulta tem .then, mas não tem .catch
async function preparar(page, cfg = {}) {
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript(cfg => {
    window.__chamadas = []
    window._sigucEnvPromise = Promise.resolve({ supabaseUrl: 'http://x', supabaseKey: 'k' })
    window.loadEnv = () => window._sigucEnvPromise
    const sessao = { user: { id: 'u1', email: 'p@x.invalid' }, access_token: 't' }
    const conta = { id: 'c1', nome_completo: 'Pessoa Teste', email: 'p@x.invalid', ativo: true, ...(cfg.conta || {}) }
    window.__args = {}
    const resp = (nome, args) => {
      window.__chamadas.push(nome); window.__args[nome] = args
      if (cfg.erros?.[nome]) return { data: null, error: { message: cfg.erros[nome] } }
      if (nome === 'rpc:pesq_detalhe') return { data: cfg.detalhe || null }
      if (nome === 'rpc:pesq_campo') return { data: cfg.campo || null }
      if (nome === 'rpc:pesq_documento_registrar') return { data: 'doc-novo' }
      if (nome === 'rpc:buscar_pesquisa_por_token') return { data: cfg.pesquisa }
      if (nome === 'rpc:pesq_submeter') return { data: { id: 'p1', numero_processo: 'PESQ/1', token_publico: 'tok' } }
      if (nome === 'from:pesquisadores') return { data: conta }
      return { data: null }
    }
    const consulta = (nome, args) => {
      const q = new Proxy({}, { get: (t, k) => {
        if (k === 'then') return (ok, er) => Promise.resolve({ error: null, ...resp(nome, args) }).then(ok, er)
        if (k === 'catch') return undefined
        if (k === 'update') return v => { window.__args['update:' + nome.slice(5)] = v; return q }
        return () => q
      } })
      return q
    }
    let falhas = cfg.falharEnvio || 0
    window.supabase = { createClient: () => ({
      from: t => consulta('from:' + t), rpc: (f, a) => consulta('rpc:' + f, a),
      auth: {
        getSession: async () => ({ data: { session: cfg.logado === false ? null : sessao } }),
        signInWithPassword: async () => ({ data: sessao, error: null }), signOut: async () => ({}),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      },
      storage: { from: () => ({
        upload: async p => { window.__chamadas.push('upload:' + p); return p.includes('proposta') && falhas-- > 0 ? { error: { message: 'sem internet' } } : { error: null } },
        createSignedUrl: async p => { window.__chamadas.push('assinar:' + p); return { data: { signedUrl: '' } } },
      }) },
    }) }
  }, cfg)
}

const PESQUISA = {
  id: 'p1', numero_processo: 'PESQ/1', titulo: 'Teste', tipo: 'fauna', etapa: 'submetida', historico: [], criado_em: '2026-12-01T12:00:00Z',
  documentos: [{ id: 'd1', tipo: 'proposta', nome_original: NOME_MAU, storage_path: "p1/x');window.__invadiu=1;('", mime_type: 'application/pdf', criado_em: '2026-12-01T12:00:00Z' }],
}

test('acompanhamento sem login mostra o andamento, mas não abre nem recebe documento', async ({ page }) => {
  await preparar(page, { logado: false, pesquisa: PESQUISA })
  await page.goto(`${BASE}/pages/pesquisa-status.html?token=tok`)
  await expect(page.getByText('PESQ/1').first()).toBeVisible()
  await expect(page.locator('[data-doc]')).toHaveCount(0)
  await expect(page.locator('input[type=file]')).toHaveCount(0)
  await expect(page.getByText('entre com a sua conta de pesquisador')).toBeVisible()
})

const DETALHE = {
  pesquisa: { ...PESQUISA, complementacao_solicitada: false }, uc: { nome: 'UC' }, eh_pesquisador: true, relatorios: [], decisoes: [], historico: [],
  exigidos: [{ tipo: 'oficio', nome: 'Ofício', situacao: 'recusado' }, { tipo: 'proposta', nome: 'Projeto de pesquisa', situacao: 'aceito' }],
  documentos: [{ id: 'd1', tipo: 'proposta', tipo_nome: 'Projeto de pesquisa', nome: NOME_MAU, situacao: 'aceito', caminho: PESQUISA.documentos[0].storage_path, criado_em: '2026-12-01' }],
}
const abrirStatus = async (page, cfg) => { await preparar(page, { pesquisa: PESQUISA, ...cfg }); await page.goto(`${BASE}/pages/pesquisa-status.html?token=tok`); await expect(page.getByText('PESQ/1').first()).toBeVisible() }
const pdf = nome => ({ name: nome, mimeType: 'application/pdf', buffer: Buffer.from(nome) })

test('acompanhamento com login abre o documento e o nome do arquivo não vira código', async ({ page }) => {
  await abrirStatus(page, { detalhe: DETALHE })
  await page.locator('[data-doc]').click()
  expect(await page.evaluate(() => window.__chamadas.filter(c => c.startsWith('assinar')))).toEqual(['assinar:' + PESQUISA.documentos[0].storage_path])
  expect(await page.evaluate(() => window.__invadiu)).toBeUndefined()
  await expect(page.locator('#ac-acao')).toContainText('Está com a SEMA')
})

test('com login em conta de outra pessoa: só o andamento', async ({ page }) => {
  await abrirStatus(page, { detalhe: null })
  await expect(page.locator('[data-doc], input[type=file]')).toHaveCount(0)
  await expect(page.getByText('não está na sua conta')).toBeVisible()
})

test('pendência: pede só o documento que falta, envia com o código de integridade e responde', async ({ page }) => {
  await abrirStatus(page, { detalhe: { ...DETALHE, pesquisa: { ...DETALHE.pesquisa, complementacao_solicitada: true, complementacao_motivo: 'Refaça o ofício', complementacao_prazo: '2026-12-20' } } })
  await expect(page.locator('#ac-acao input[type=file]')).toHaveCount(1)
  await page.locator('#ac-acao input[type=file]').setInputFiles(pdf('oficio.PDF'))
  await page.locator('#ac-acao [type=submit]').click()
  await expect(page.locator('#toast-pub')).toHaveText('Enviado')
  const a = await page.evaluate(() => window.__args['rpc:pesq_documento_registrar'].p)
  expect(a.tipo).toBe('oficio'); expect(a.sha256).toMatch(/^[0-9a-f]{64}$/); expect(a.caminho).toMatch(/^p1\/oficio_\d+\.pdf$/)
  expect(await page.evaluate(() => window.__chamadas.includes('rpc:pesq_responder_complemento'))).toBe(true)
})

test('relatórios: a declaração da coleção vai antes do relatório final', async ({ page }) => {
  await abrirStatus(page, { detalhe: { ...DETALHE, pesquisa: { ...DETALHE.pesquisa, etapa: 'relatorios', coleta_biologica: true }, relatorios: [{ id: 'r1', tipo: 'final', status: 'pendente', prazo: '2027-01-10' }] } })
  await page.locator('[name="rel:r1"]').setInputFiles(pdf('final.pdf'))
  await page.locator('[name="doc:declaracao_colecao"]').setInputFiles(pdf('decl.pdf'))
  await page.locator('#ac-acao [type=submit]').click()
  await expect(page.locator('#toast-pub')).toHaveText('Enviado')
  const ups = await page.evaluate(() => window.__chamadas.filter(c => c.startsWith('upload:')))
  expect(ups.map(u => u.replace(/_\d+\.pdf/, ''))).toEqual(['upload:p1/declaracao_colecao', 'upload:p1/relatorio_final'])
  expect(await page.evaluate(() => window.__args['rpc:pesq_relatorio_entregar'])).toEqual({ p_rel: 'r1', p_doc: 'doc-novo' })
})

const CAMPO = { primeira_ida: '2027-01-04', primeira_ida_alojamento: '2027-01-10', idas: [{ id: 'i1', inicio: '2027-01-20', fim: '2027-01-22', local: 'Trilha', situacao: 'falta_termo', resposta: 'Trecho com corredeira', quem: ['Pessoa'] }], equipe_pendente: null,
  coletas: [{ id: 'k', nome_cientifico: '=1+1', material: 'animal', quantidade: 1, unidade: 'exemplar', lat: -9.9, lng: -67.8, coletado_em: '2027-01-20T12:00:00Z', coletor: 'Pessoa' }],
  credenciais: [{ id: 'c1', numero: 'AAP-01', nome: 'Pessoa', funcao: 'responsavel', situacao: 'valida', token: 'tok' }, { id: 'c2', numero: 'AAP-02', nome: 'Dois', funcao: 'bolsista', situacao: 'valida', token: 'tok2', equipe_id: 'e2' }] }
const EM_CAMPO = { ...DETALHE, pesquisa: { ...DETALHE.pesquisa, etapa: 'em_campo', aap_numero: 'AAP', aap_validade: '2027-08-31', coleta_biologica: true, pesquisador_nome: 'Pessoa <b>Um</b>' } }

test('em campo: pede a ida com seguro e pessoas; termo, credencial e planilha saem prontos', async ({ page }) => {
  await abrirStatus(page, { detalhe: EM_CAMPO, campo: CAMPO })
  const [termo] = await Promise.all([page.waitForEvent('popup'), page.locator('[data-imp="riscos"]').click()])
  await expect(termo.locator('h1')).toHaveText('Termo de Assunção de Riscos'); expect(await termo.locator('p b').first().textContent()).toBe('Pessoa <b>Um</b>')
  const [cred] = await Promise.all([page.waitForEvent('popup'), page.locator('[data-imp="credenciais"]').click()])
  await expect(cred.locator('.cr-qr svg')).toHaveCount(2)
  const [csv] = await Promise.all([page.waitForEvent('download'), page.locator('[data-imp="coletas"]').click()])
  expect(fs.readFileSync(await csv.path(), 'utf8')).toContain(`"'=1+1"`)
  await page.getByText('Pedir uma ida a campo').click()
  const f = page.locator('[data-form="ida"]')
  await f.locator('[name=inicio]').fill('2027-01-20'); await f.locator('[name=fim]').fill('2027-01-21'); await f.locator('[name=local]').fill('Lago'); await f.locator('[name=atividades]').fill('Coleta de peixes')
  await f.locator('[type=submit]').click(); await expect(f.locator('.ac-erro')).toHaveText('Marque quem vai.')
  await f.locator('[value=c2]').check(); await f.locator('[name=seguro]').setInputFiles(pdf('seguro.pdf')); await f.locator('[type=submit]').click()
  await expect(page.locator('#toast-pub')).toHaveText('Enviado')
  expect(await page.evaluate(() => window.__args['rpc:pesq_ida_pedir'].p)).toMatchObject({ participantes: ['c2'], local: 'Lago', alojamento: false })
  // tirar da equipe só no segundo toque
  await page.locator('[data-campo="retirar"]').click(); expect(await page.evaluate(() => window.__chamadas.includes('rpc:pesq_equipe_retirar'))).toBe(false)
  await page.locator('[data-campo="retirar"]').click(); await expect.poll(() => page.evaluate(() => window.__chamadas.includes('rpc:pesq_equipe_retirar'))).toBe(true)
})

test('erro do banco aparece em português, sem o prefixo, e o texto digitado fica', async ({ page }) => {
  await abrirStatus(page, { erros: { 'rpc:pesq_manifestar': 'pesquisa: escreva a sua manifestação (pelo menos 50 letras).' }, detalhe: { ...DETALHE, pesquisa: { ...DETALHE.pesquisa, etapa: 'manifestacao', prazo_etapa: '2027-01-10' } } })
  await page.locator('#ac-acao textarea').fill('curto')
  await page.locator('#ac-acao [type=submit]').click()
  await expect(page.locator('#ac-acao .ac-erro')).toHaveText('Escreva a sua manifestação (pelo menos 50 letras).')
  await expect(page.locator('#ac-acao textarea')).toHaveValue('curto')
})

test('envio que cai no meio continua o mesmo pedido, sem abrir outro', async ({ page }) => {
  await preparar(page, { falharEnvio: 1 })
  await page.goto(`${BASE}/pages/pesquisa-publica.html`)
  await page.waitForFunction(() => window.__chamadas.includes('from:unidades_conservacao'))
  const enviar = () => page.evaluate(async () => {
    _formInicio = Date.now() - 200000
    document.getElementById('captcha-resp').value = _captchaResp
    _arquivos.formulario = new File(['a'], 'form.PDF', { type: 'application/pdf' })
    _arquivos.oficio = new File(['o'], 'oficio.pdf', { type: 'application/pdf' })
    _arquivos.proposta = new File(['b'], 'proposta sem extensao', { type: 'application/pdf' })
    document.getElementById('p-imagem').checked = true; atualizarCondicionais()
    _arquivos.uso_imagem = new File(['i'], 'imagem.pdf', { type: 'application/pdf' })
    _equipe = [{ nome_completo: 'A' }]
    await enviarSubmissao()
  })
  await enviar()
  await expect(page.locator('#toast-pub')).toContainText('sem internet')
  await enviar()
  await expect(page.locator('#passo-sucesso')).toBeVisible()
  const c = await page.evaluate(() => window.__chamadas)
  expect(c.filter(x => x === 'rpc:pesq_submeter')).toHaveLength(1)
  expect(c.filter(x => x === 'rpc:inserir_equipe_pesquisa_publica')).toHaveLength(1)
  expect(c.filter(x => x === 'rpc:pesq_documento_registrar')).toHaveLength(4)
  const ups = c.filter(x => x.startsWith('upload:'))
  expect(ups.map(u => u.replace(/_\d+\./, '.'))).toEqual(['oficio.pdf', 'formulario.pdf', 'proposta.bin', 'proposta.bin', 'uso_imagem.pdf'].map(x => 'upload:p1/' + x))
  expect(await page.evaluate(() => window.__args['rpc:pesq_submeter'].p.imagem)).toBe(true)
})

test('login do pesquisador chega ao portal', async ({ page }) => {
  await preparar(page)
  await page.goto(`${BASE}/pages/login-pesquisador.html`)
  if (page.url().includes('login-pesquisador')) {
    await page.evaluate(() => { document.getElementById('inp-email').value = 'p@x.invalid'; document.getElementById('inp-senha').value = 'Senha123'; return fazerLogin() }).catch(() => {})
  }
  await page.waitForURL('**/portal-pesquisador.html')
})

// 26/12/2026: as quatro telas usavam o banco antes de ele existir e paravam em "Carregando…"
for (const [pagina, pronto] of [['portal-pesquisador', 'Marina|Teste|pesquisa'], ['perfil-pesquisador', 'Pessoa Teste'], ['redefinir-senha-pesquisador', 'Nova senha']]) {
  test(`${pagina} abre até o fim, sem erro`, async ({ page }) => {
    const erros = []; page.on('pageerror', e => erros.push(e.message))
    await preparar(page); await page.goto(`${BASE}/pages/${pagina}.html`)
    await expect(page.locator('#loading, #estado-loading').first()).toBeHidden()
    await expect(page.locator('body')).toContainText(new RegExp(pronto)); expect(erros).toEqual([])
  })
}

test('portal sem sessão volta para o login', async ({ page }) => {
  await preparar(page, { logado: false }); await page.goto(`${BASE}/pages/portal-pesquisador.html`)
  await page.waitForURL('**/login-pesquisador.html')
})

test('pedido: o que falta no cadastro pode ser preenchido e volta para o cadastro', async ({ page }) => {
  await preparar(page, { conta: { cpf: '529.982.247-25', instituicao: 'Universidade', titulacao: 'mestrando', area_formacao: 'ciencias_da_saude' } })
  await page.goto(`${BASE}/pages/pesquisa-publica.html`)
  await page.waitForFunction(() => window.__chamadas.includes('from:unidades_conservacao'))
  await page.evaluate(() => { _inScrollado = true; document.getElementById('in-aceito').checked = true; aceitarIN() })
  await expect(page.locator('#p-area-formacao')).toHaveValue('ciencias_da_saude')
  await page.locator('#p-rg').fill('123'); await page.locator('#p-tel').fill('68 99999-0000')
  await page.locator('#passo1 .btn-primary').click()
  await expect(page.locator('#passo2')).toBeVisible()
  expect(await page.evaluate(() => window.__args['update:pesquisadores'])).toEqual({ rg: '123', telefone: '68 99999-0000' })
})
