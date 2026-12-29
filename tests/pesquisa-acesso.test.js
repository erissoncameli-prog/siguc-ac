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
    const conta = { id: 'c1', user_id: 'u1', nome_completo: 'Pessoa Teste', email: 'p@x.invalid', ativo: true, ...(cfg.conta || {}) }
    window.__args = {}
    const resp = (nome, args) => {
      window.__chamadas.push(nome); window.__args[nome] = args
      if (cfg.erros?.[nome]) return { data: null, error: { message: cfg.erros[nome] } }
      if (cfg.tabelas?.[nome]) return { data: cfg.tabelas[nome] }
      if (nome === 'rpc:pesq_detalhe') return { data: cfg.detalhe || null }
      if (nome === 'rpc:pesq_campo') return { data: cfg.campo || null }
      if (nome === 'rpc:pesq_documento_registrar') return { data: 'doc-novo' }
      if (nome === 'rpc:buscar_pesquisa_por_token') return { data: cfg.pesquisa }
      if (nome === 'rpc:pesq_submeter') return { data: { id: 'p1', numero_processo: 'PESQ/1', token_publico: 'tok' } }
      if (nome === 'from:pesquisadores') return { data: conta }
      if (nome === 'from:pesquisas') return { data: cfg.pesquisas || [] }
      if (nome === 'from:unidades_conservacao') return { data: [{ id: 'uc1', nome: 'Parque Chandless' }] }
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
    let falhas = sessionStorage.getItem('caiu') ? 0 : cfg.falharEnvio || 0; if (cfg.falharEnvio) sessionStorage.setItem('caiu', '1')   // só na 1ª abertura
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
  coletas: [{ id: 'k', nome_cientifico: '=1+1', material: 'animal', quantidade: 1, unidade: 'exemplar', lat: -9.9, lng: -67.8, coletado_em: '2027-01-20T12:00:00Z', coletor: 'Pessoa', conferida: false }],
  credenciais: [{ id: 'c1', numero: 'AAP-01', nome: 'Pessoa', funcao: 'responsavel', situacao: 'valida', token: 'tok' }, { id: 'c2', numero: 'AAP-02', nome: 'Dois', funcao: 'bolsista', situacao: 'valida', token: 'tok2', equipe_id: 'e2' }] }
const EM_CAMPO = { ...DETALHE, pesquisa: { ...DETALHE.pesquisa, etapa: 'em_campo', aap_numero: 'AAP', aap_validade: '2027-08-31', coleta_biologica: true, pesquisador_nome: 'Pessoa <b>Um</b>' } }

test('em campo: pede a ida com seguro e pessoas; termo, credencial e planilha saem prontos', async ({ page }) => {
  await abrirStatus(page, { detalhe: EM_CAMPO, campo: CAMPO })
  const [termo] = await Promise.all([page.waitForEvent('popup'), page.locator('[data-imp="riscos"]').click()])
  await expect(termo.locator('h1')).toHaveText('Termo de Assunção de Riscos'); expect(await termo.locator('p b').first().textContent()).toBe('Pessoa <b>Um</b>')
  const [cred] = await Promise.all([page.waitForEvent('popup'), page.locator('[data-imp="credenciais"]').click()])
  await expect(cred.locator('.cr-qr svg')).toHaveCount(2)
  await expect(page.locator('#ac-coletas')).toContainText('1 não confere, segundo a SEMA'); await expect(page.locator('#ac-coletas a')).toHaveAttribute('href', 'pesquisa-campo.html')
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

const CONTA = { cpf: '529.982.247-25', rg: '1', telefone: '68 99999-0000', instituicao: 'Universidade', titulacao: 'mestrando', area_formacao: 'ciencias_da_saude' }
async function abrirPedido(page, cfg = {}) {
  await preparar(page, { conta: CONTA, ...cfg }); await page.goto(`${BASE}/pages/pesquisa-publica.html`)
  await expect(page.locator('#conteudo')).toBeVisible()
}
const seguir = page => page.locator('#btn-seguir').click()
async function projeto(page) {
  await page.locator('#in-aceito').check(); await seguir(page)
  await page.locator('#p-titulo').fill('Peixes de lagos de várzea'); await page.locator('#p-resumo').fill('Resumo do projeto. '.repeat(8))
  await page.locator('#p-uc').selectOption('uc1'); await page.locator('#p-tipo').selectOption('fauna')
  await page.locator('#p-inicio').fill('2030-01-10'); await page.locator('#p-fim').fill('2030-06-10'); await page.locator('#p-imagem').check()
}
async function documentos(page, tipos) { for (const t of tipos) await page.locator(`[data-doc="${t}"] input`).setInputFiles(pdf(t + '.PDF')) }

test('envio que cai no meio continua o mesmo pedido, até depois de fechar a página', async ({ page }) => {
  await abrirPedido(page, { falharEnvio: 1 }); await projeto(page); await seguir(page)
  await page.locator('#btn-pessoa').click()
  await page.locator('#m-nome').fill('Pessoa Dois'); await page.locator('#m-cpf').fill('11144477735'); await page.locator('#m-funcao').selectOption('bolsista'); await page.locator('#m-email').fill('d@x.invalid')
  await page.locator('#form-pessoa [type=submit]').click(); await expect(page.locator('#lista-equipe')).toContainText('Pessoa Dois')
  await seguir(page); await seguir(page); await expect(page.locator('#erro-parte')).toHaveText('Falta escolher: Ofício.')
  await documentos(page, ['oficio', 'formulario', 'proposta', 'uso_imagem']); await seguir(page)
  await expect(page.locator('#resumo')).toContainText('Pessoa Dois, Bolsista'); await expect(page.locator('#resumo')).toContainText('10/01/2030')
  await seguir(page); await expect(page.locator('#erro-parte')).toContainText('sem internet')
  const c1 = await page.evaluate(() => window.__chamadas)
  expect(c1.filter(x => x === 'rpc:pesq_submeter')).toHaveLength(1); expect(await page.evaluate(() => window.__args['rpc:pesq_submeter'].p)).toMatchObject({ imagem: true, uc_id: 'uc1', coleta: false })
  // fecha e abre: o que já foi continua feito, e o projeto não pode mais mudar
  page.on('dialog', d => d.accept()); await page.reload(); await expect(page.locator('#retomado-txt')).toContainText('O pedido PESQ/1 já foi registrado')
  await expect(page.locator('[data-doc="oficio"]')).toContainText('Já enviado'); await expect(page.locator('[data-ir="projeto"]')).toBeDisabled()
  await documentos(page, ['proposta', 'uso_imagem']); await seguir(page); await seguir(page)
  await expect(page.locator('#passo-sucesso')).toContainText('PESQ/1')
  const c2 = await page.evaluate(() => window.__chamadas)
  expect(c2.filter(x => /pesq_submeter|inserir_equipe/.test(x))).toEqual([])
  expect(c2.filter(x => x.startsWith('upload:')).map(u => u.replace(/_\d+\./, '.'))).toEqual(['upload:p1/proposta.pdf', 'upload:p1/uso_imagem.pdf'])
  expect(await page.evaluate(() => localStorage.length)).toBe(0)          // enviado: o rascunho, com CPF da equipe, some
})

test('pedido: rascunho volta inteiro, erros aparecem no campo e sair da conta apaga', async ({ page }) => {
  await abrirPedido(page); await seguir(page); await expect(page.locator('#erro-parte')).toContainText('Marque que você leu')
  await projeto(page); await page.locator('#p-titulo').fill('curto'); await page.locator('#p-inicio').fill('2020-01-01'); await seguir(page)
  await expect(page.locator('#e-p-titulo')).toBeVisible(); await expect(page.locator('#p-titulo')).toBeFocused(); await expect(page.locator('#aviso-60')).toContainText('60 dias')
  await page.locator('#p-titulo').fill('Peixes de lagos de várzea'); await expect(page.locator('#rascunho')).toContainText('Rascunho salvo')
  await page.reload(); await expect(page.locator('#p-titulo')).toHaveValue('Peixes de lagos de várzea'); await expect(page.locator('#p-uc')).toHaveValue('uc1'); await expect(page.locator('#p-imagem')).toBeChecked()
  await page.locator('#pt-sair').click(); await expect(page.locator('#toast-pub')).toContainText('será apagado'); await page.locator('#pt-sair').click()
  await page.waitForURL('**/login-pesquisador.html'); expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes('rascunho')))).toEqual([])
})

const LINHA = { id: 'p1', titulo: 'Primatas <img src=x onerror="window.__invadiu=1">', numero_processo: 'PESQ/1', token_publico: 'tok', criado_em: '2026-12-01', unidades_conservacao: { nome: 'Parque' } }
test('portal: abre no que falta fazer; termo já enviado não é cobrado de novo', async ({ page }) => {
  await preparar(page, { detalhe: DETALHE, pesquisas: [
    { ...LINHA, etapa: 'submetida', complementacao_solicitada: true, complementacao_motivo: 'Refaça o ofício', complementacao_prazo: '2030-01-10' },
    { ...LINHA, id: 'p2', etapa: 'pareceres' }, { ...LINHA, id: 'p3', etapa: 'encerrada', resultado: 'concluida' }] })
  await page.goto(`${BASE}/pages/portal-pesquisador.html`)
  await expect(page.locator('#bv-titulo')).toHaveText('Falta 1 coisa sua'); await expect(page.locator('#pendencias')).toContainText('Refaça o ofício')
  await expect(page.locator('#pendencias a')).toHaveAttribute('href', 'pesquisa-status.html?token=tok')
  await expect(page.locator('#lista-pesquisas li')).toHaveCount(3); await expect(page.locator('#lista-pesquisas')).toContainText('Com a SEMA: pareceres')
  expect(await page.evaluate(() => window.__invadiu)).toBeUndefined()
})
test('portal: termo enviado e aguardando a SEMA não vira pendência', async ({ page }) => {
  await preparar(page, { pesquisas: [{ ...LINHA, etapa: 'termos' }], detalhe: { pesquisa: { etapa: 'termos' }, exigidos: [{ tipo: 'termo_compromisso', situacao: 'enviado' }] } })
  await page.goto(`${BASE}/pages/portal-pesquisador.html`); await expect(page.locator('#bv-titulo')).toHaveText('Nada pendente com você')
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
for (const [pagina, pronto] of [['portal-pesquisador', 'Olá, Pessoa'], ['perfil-pesquisador', 'Identificação'], ['redefinir-senha-pesquisador', 'Nova senha']]) {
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
  await abrirPedido(page, { conta: { ...CONTA, rg: null, telefone: null } }); await projeto(page)
  await seguir(page); await expect(page.locator('#e-f-rg')).toBeVisible()
  await expect(page.locator('#f-instituicao')).toBeHidden()
  await page.locator('#f-rg').fill('123'); await page.locator('#f-telefone').fill('68 99999-0000'); await seguir(page)
  await expect(page.locator('[data-parte="equipe"]')).toBeVisible()
  expect(await page.evaluate(() => window.__args['update:pesquisadores'])).toEqual({ rg: '123', telefone: '68 99999-0000' })
})

// Padrão visual: tokens do sistema, sem emoji, letra de 13 px ou mais, sem rolagem de lado, nos dois temas
// ── Política de Privacidade da Área do Pesquisador (migration 422): o texto testado é o da própria migration ──
// com as trocas da 454 (versão 1.1) e da 456 (versão 1.2) já feitas
const migra = f => fs.readFileSync(path.join(__dirname, '../supabase/migrations', f), 'utf8')
const TEXTO = ['454_pesquisa_privacidade_foto.sql', '456_pesquisa_privacidade_equipe.sql'].reduce((texto, f) => [...migra(f).split('-- política da área do pesquisador')[1].matchAll(/troca\(t, '([^']+)', ((?:'[^']*'|E'(?:\\n)+'|[\s|])+)\);/g)]
  .reduce((t, [, de, para]) => { if (!t.includes(de)) throw new Error(f + ' não acha: ' + de); return t.replaceAll(de, [...para.matchAll(/(E?)'([^']*)'/g)].map(m => m[1] ? m[2].replaceAll('\\n', '\n') : m[2]).join('')) }, texto), migra('422_politica_privacidade_pesquisador.sql').split('$md$')[1])
const SEC = { nome: 'Secretaria', email: 'secretaria@x.invalid', telefone: '(68) 0000-0000', endereco: 'Rua Um' }
const POLITICA = { 'from:vw_lgpd_documentos_vigentes': { tipo: 'politica_pesquisa', titulo: 'Política', versao: '1.0', vigente_desde: '2026-12-26', conteudo_md: TEXTO, hash_sha256: 'a'.repeat(64) }, 'from:config_sistema': { dados: { secretaria: SEC } } }
test.describe(() => {
  test.use({ timezoneId: 'America/Rio_Branco' })   // é no fuso do Acre que uma data pura voltaria um dia
  test('política: abre sem conta, com índice, contato e a data certa', async ({ page }) => {
    await preparar(page, { logado: false, tabelas: POLITICA }); await page.goto(`${BASE}/pages/privacidade-pesquisador.html`)
    await expect(page.locator('#pv-versao')).toHaveText('Versão 1.0, em vigor desde 26/12/2026.')   // data pura não volta um dia
    const partes = TEXTO.match(/^## /gm).length
    await expect(page.locator('#pv-indice a')).toHaveCount(partes + 1)
    await page.locator('#pv-indice a', { hasText: 'Seus direitos' }).click(); await expect(page.locator('#pv-texto h2', { hasText: 'Seus direitos' })).toBeInViewport()
    await expect(page.locator('#contato')).toContainText('ainda não foi designado'); await expect(page.locator('#contato a[href="mailto:secretaria@x.invalid"]')).toBeVisible()
    // nada do Markdown sobra na tela, e todo link de dentro leva a uma página e a um ponto que existem
    await expect(page.locator('#pv-texto')).not.toContainText(/\*\*|\]\(|\|---/)
    for (const h of await page.locator('#pv-texto a, #contato a').evaluateAll(as => as.map(a => a.getAttribute('href')))) {
      if (/^(https|mailto):/.test(h)) continue
      const [arq, ponto] = h.split('#'), html = fs.readFileSync(path.join(__dirname, '../pages', path.basename(arq)), 'utf8')
      if (ponto) expect(html, h).toContain(`id="${ponto}"`)
    }
  })
})
test('política: com Encarregado designado, o contato é o dele; sem o texto, a página diz o que fazer', async ({ page }) => {
  await preparar(page, { logado: false, tabelas: { ...POLITICA, 'from:config_sistema': { dados: { secretaria: SEC, encarregado: { nome: 'Pessoa <b>X</b>', email: 'encarregado@x.invalid', portaria: 'Portaria 1' } } } } })
  await page.goto(`${BASE}/pages/privacidade-pesquisador.html#contato`)
  await expect(page.locator('#contato')).toContainText('Pessoa <b>X</b>'); await expect(page.locator('#contato')).toBeInViewport()
  await expect(page.locator('#contato')).toContainText('encarregado@x.invalid'); await expect(page.locator('#contato')).not.toContainText('ainda não foi designado')
  const outra = await page.context().newPage(); await preparar(outra, { logado: false }); await outra.goto(`${BASE}/pages/privacidade-pesquisador.html`)
  await expect(outra.locator('#pv-versao')).toContainText('Recarregue a página'); await expect(outra.locator('#contato')).toBeHidden()
})
test('política: diz a verdade sobre o que o sistema mostra, e as páginas do pesquisador levam a ela', () => {
  const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
  for (const f of ['js/portal.js', 'pages/cadastro-pesquisador.html', 'pages/perfil-pesquisador.html', 'pages/pesquisa-publica.html', 'pages/pesquisa-campo.html']) expect(ler(f), f).toContain('privacidade-pesquisador.html')
  // o app de campo guarda foto da coleta e a versão anterior de uma corrigida (453): o texto diz isso, e o aviso do portal também
  for (const t of [TEXTO, migra('454_pesquisa_privacidade_foto.sql').split('-- política da área')[0]]) { expect(t).toMatch(/foto da coleta/i); expect(t).toMatch(/guarda também a versão anterior/) }
  // a equipe entra no app com a própria conta e vê ponto e foto (455)
  for (const t of [TEXTO, migra('456_pesquisa_privacidade_equipe.sql').split('-- política da área')[0]]) expect(t).toMatch(/da equipe[^.]*coletas, com quem registrou, o ponto e as fotos/)
  expect(TEXTO).toContain('para a equipe da pesquisa no aplicativo de campo'); expect(TEXTO.match(/só vale para o CPF que está no pedido/g)).toHaveLength(1)
  expect(TEXTO).not.toContain('SIGUC')
  // serviço de fora chamado pelas páginas tem de estar no texto
  const fora = { 'viacep.com.br': 'ViaCEP', 'fonts.googleapis.com': 'Google Fonts', 'cdn.jsdelivr.net': 'jsDelivr' }
  const codigo = [...PAGINAS.map(p => `pages/${p}.html`), 'pages/pesquisa-campo.html', ...fs.readdirSync(path.join(__dirname, '../js')).filter(f => /^(portal|pesquisa|env-loader)/.test(f)).map(f => 'js/' + f)].map(ler).join('\n')
  const achados = new Set([...codigo.matchAll(/(?:src|href)="https:\/\/([^/"]+)|fetch\([`'"]https:\/\/([^/`'"$]+)/g)].map(m => m[1] || m[2]).filter(h => !/w3\.org|\.gov\.br$|doi\.org|lattes/.test(h)))
  for (const h of achados) expect(TEXTO, `serviço ${h} sem explicação na política`).toContain(fora[h] || h)
  expect([...achados]).toEqual(expect.arrayContaining(['viacep.com.br', 'cdn.jsdelivr.net']))
})

const PAGINAS = ['login-pesquisador', 'cadastro-pesquisador', 'portal-pesquisador', 'perfil-pesquisador', 'pesquisa-publica', 'pesquisa-status', 'pesquisas-publicas', 'validar-aap', 'redefinir-senha-pesquisador', 'privacidade-pesquisador']
for (const pagina of PAGINAS) test(`${pagina}: padrão do sistema a 360 px, claro e escuro`, async ({ page }) => {
  const html = fs.readFileSync(path.join(__dirname, '../pages', pagina + '.html'), 'utf8')
  expect(html).not.toMatch(/<style|#[0-9a-f]{6}\b(?<!#F3F5F3)|[\u{1F300}-\u{1FAFF}]/iu)
  await page.setViewportSize({ width: 360, height: 760 }); await page.emulateMedia({ reducedMotion: 'reduce' })   // sem medir cor no meio da transição
  await preparar(page, { logado: !/login|cadastro/.test(pagina), conta: CONTA, pesquisas: [{ ...LINHA, etapa: 'em_campo', aap_numero: 'AAP-1', aap_validade: '2030-01-01' }], pesquisa: PESQUISA, detalhe: DETALHE, tabelas: POLITICA })
  await page.goto(`${BASE}/pages/${pagina}.html${pagina === 'pesquisa-status' ? '?token=tok' : ''}`); await page.waitForTimeout(700)
  for (const tema of ['claro', 'escuro']) {
    const r = await page.evaluate(t => {
      SigucTema.definir(t)
      const rgb = c => { const k = document.createElement('canvas').getContext('2d'); k.fillStyle = c; k.fillRect(0, 0, 1, 1); return [...k.getImageData(0, 0, 1, 1).data] }
      const lum = ([a, b, c]) => { const f = x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4 }; return .2126 * f(a) + .7152 * f(b) + .0722 * f(c) }
      const ruins = []
      for (const el of document.querySelectorAll('.portal *')) {
        const texto = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (!texto || !el.checkVisibility() || el.closest('.mesa-tema, :disabled, option')) continue
        const s = getComputedStyle(el); let f = el, fundo; while (f && (!fundo || fundo[3] < 255)) { fundo = rgb(getComputedStyle(f).backgroundColor); f = f.parentElement }
        const [a, b] = [lum(rgb(s.color)), lum(fundo)].sort((x, y) => y - x), c = (a + .05) / (b + .05)
        if (c < 4.5 || parseFloat(s.fontSize) < 13) ruins.push(`${el.textContent.trim().slice(0, 40)}: ${c.toFixed(1)} ${s.fontSize}`)
      }
      return { ruins, sobra: document.documentElement.scrollWidth - innerWidth }
    }, tema)
    expect(r, tema).toEqual({ ruins: [], sobra: 0 })
  }
})
