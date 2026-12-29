// ── Pesquisa em campo e consulta pública (migrations 403 e 404) ──
// Executar: npx playwright test tests/pesquisa-campo.test.js --config scripts/visual/pw.config.js   (servidor estático na raiz, porta 5500)
// A regra é do banco (supabase/tests/pesquisa/local/30_campo.sql). Aqui: o app sem internet, o portal e a página pública.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const crypto = require('node:crypto')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const sha = t => crypto.createHash('sha256').update(t).digest('hex')
const dia = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA')
const foto = (page, n) => process.env.PESQ_FOTOS ? page.screenshot({ path: `${process.env.PESQ_FOTOS}/${n}.png`, fullPage: true }) : null

const CRED = [{ id: 'c1', numero: 'AAP/SEMA-AC/2026/0012-01', nome: 'Pessoa Um', funcao: 'responsavel', situacao: 'valida', token: 'tok1' }, { id: 'c2', numero: 'AAP/SEMA-AC/2026/0012-02', nome: 'Bolsista Dois', funcao: 'bolsista', situacao: 'valida', token: 'tok2', equipe_id: 'e2' }]
const PESQ = { id: 'p1', numero: 'PESQ/1', titulo: 'Peixes do igarapé', uc: 'Parque de Teste', instituicao: 'Universidade', responsavel: 'Pessoa Um', aap_numero: 'AAP/SEMA-AC/2026/0012', validade: dia(100), suspensa: false, coleta: true, sisbio: '1-1' }
const IDA = { id: 'i1', inicio: dia(0), fim: dia(2), local: 'Trilha norte', situacao: 'confirmada', participantes: ['c1'] }
const PACOTE = { em: new Date().toISOString(), minhas: [{ ...PESQ, campo: { credenciais: CRED, idas: [IDA] } }],
  confiro: [{ ...PESQ, credenciais: CRED.map(({ token, ...c }) => ({ ...c, resumo: sha(token) })), idas: [{ ...IDA }] }] }

async function abrirApp(page, { pacote = PACOTE, erros = {}, qr = null, busca = '', largura = 390 } = {}) {
  await page.setViewportSize({ width: largura, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.context().grantPermissions(['geolocation'])
  await page.context().setGeolocation({ latitude: -9.975, longitude: -67.81, accuracy: 6 })
  const rede = { on: true }
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.hostname === 'supabase.falso') return rede.on ? r.fulfill({ status: 200, body: '' }) : r.abort()
    return u.origin === new URL(BASE).origin ? r.continue() : r.abort()
  })
  await page.addInitScript(([pacote, erros, qr]) => {
    window.__rpc = []
    window._sigucEnvPromise = Promise.resolve({ supabaseUrl: 'http://supabase.falso', supabaseKey: 'k' }); window.loadEnv = () => window._sigucEnvPromise
    const sessao = { user: { id: 'u1' }, access_token: 't', expires_at: 4102444800 }
    let logado = sessionStorage.getItem('log') === '1'
    const linha = t => ({ select: () => linha(t), eq: () => linha(t), maybeSingle: async () => ({ data: t === 'pesquisadores' ? { nome_completo: 'Pessoa Um', ativo: true } : null }) })
    window.supabase = { createClient: () => ({ from: linha,
      auth: { getSession: async () => ({ data: { session: logado ? sessao : null } }), signInWithPassword: async () => { logado = true; sessionStorage.setItem('log', '1'); return { data: { session: sessao }, error: null } }, signOut: async () => { logado = false; sessionStorage.removeItem('log'); return {} }, onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      storage: { from: b => ({ upload: async (c, blob, o) => { if (window.__semFoto) return { data: null, error: { message: window.__semFoto } }; window.__rpc.push(['subir', { bucket: b, caminho: c, tipo: o.contentType, sha: [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('') }]); return { data: {}, error: null } },
        createSignedUrls: async l => ({ data: l.map(c => ({ signedUrl: `${location.origin}/pwa/icons/icon-pesquisa-192.png?${c.length}` })) }) }) },
      rpc: async (fn, args) => { if (fn === 'pesq_app_dados') return { data: window.__pacote || pacote, error: null }; window.__rpc.push([fn, JSON.parse(JSON.stringify(args))]); if (window.__segura) await window.__segura; return erros[fn] ? { data: null, error: { message: erros[fn] } } : { data: (window.__resposta || {})[fn] ?? 'ok', error: null } } }) }
    if (qr) { window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code'] } async detect() { return [{ rawValue: qr }] } }; navigator.mediaDevices.getUserMedia = async () => new MediaStream() }
  }, [pacote, erros, qr])
  await page.goto(`${BASE}/pages/pesquisa-campo.html${busca}`)
  if (busca) { await expect(page.locator('#login-convite')).toBeVisible(); await foto(page, 'login-convite') } else await expect(page.locator('#login-convite')).toBeHidden()
  await page.locator('#login-email').fill('p@x.invalid'); await page.locator('#login-senha').fill('x'); await page.locator('#btn-login').click()
  await expect(page.locator('#pin-dica')).toContainText('Crie um PIN')
  await pin(page); await expect(page.locator('#pin-dica')).toContainText('de novo'); await pin(page)
  await expect(page.locator('#home-dados, #conf-dados').filter({ hasText: 'Dados de' }).first()).toBeAttached()
  await page.evaluate(() => document.querySelectorAll('.guia-convite [data-guia-fechar], .guia-convite button').forEach(b => /agora|não|fechar/i.test(b.textContent + b.ariaLabel) && b.click()))
  return rede
}
const pin = async page => { for (const n of '1234') await page.locator(`.pin-key[data-v="${n}"]`).click(); }
const chamadas = page => page.evaluate(() => window.__rpc)

test('sem internet: credencial abre, coleta e entrada ficam no aparelho e sobem quando o sinal volta', async ({ page }) => {
  const erros = []; page.on('pageerror', e => erros.push(e.message))
  const rede = await abrirApp(page)
  await foto(page, 'app-inicio')
  rede.on = false
  await page.locator('[data-a="credencial"]').click()
  await expect(page.locator('.pq-sit')).toHaveText('Válida'); await expect(page.locator('.cr-qr svg')).toBeVisible()
  await page.locator('#cr-quem').selectOption('c2'); await expect(page.locator('.cr-nome')).toHaveText('Bolsista Dois')
  await foto(page, 'app-credencial')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.locator('#btn-voltar').click()
  await page.locator('[data-a="entrada"]').click(); await expect(page.locator('[data-a="saida"]')).toBeVisible()
  await page.locator('[data-a="coleta"]').click()
  await expect(page.locator('[name=lat]')).toHaveValue('-9.975')
  await page.locator('#f-coleta [type=submit]').click(); await expect(page.locator('#f-coleta .pq-erro')).toContainText('nome comum')
  await page.locator('[name=nome_cientifico]').fill('Astyanax sp.'); await page.locator('[name=ameacada]').check()
  await foto(page, 'app-coleta')
  await page.locator('#f-coleta [type=submit]').click()
  await expect(page.locator('#badge-fila')).toHaveText('2')
  expect(await chamadas(page)).toEqual([])
  rede.on = true
  await page.locator('[data-tela="tela-fila"]').click(); await page.locator('#btn-enviar-agora').click()
  await expect(page.locator('#fila-sub')).toHaveText('Tudo enviado')
  const c = await chamadas(page)
  expect(c.map(x => x[0])).toEqual(['pesq_ida_marcar', 'pesq_coleta_salvar'])
  expect(c[1][1].p).toMatchObject({ pesquisa_id: 'p1', ida_id: 'i1', lat: -9.975, lng: -67.81, precisao: 6, ameacada: true, coletor: 'Pessoa Um' })
  await page.locator('#btn-enviar-agora').click(); expect(await chamadas(page)).toHaveLength(2)     // enviado não vai de novo
  expect(erros).toEqual([])
})

test('registro recusado pelo banco fica no aparelho com o motivo', async ({ page }) => {
  await abrirApp(page, { erros: { pesq_ida_marcar: 'pesquisa: confira a data e a hora do aparelho.' } })
  await page.locator('[data-a="entrada"]').click()
  await page.locator('[data-tela="tela-fila"]').click()
  await expect(page.locator('#fila-lista .pq-erro')).toHaveText('Confira a data e a hora do aparelho.')
  await expect(page.locator('#fila-sub')).toContainText('1 no aparelho')
})

test('gestor: lê o QR, vê a situação e registra; número digitado também acha', async ({ page }) => {
  await abrirApp(page, { pacote: { ...PACOTE, minhas: null }, qr: 'https://x.invalid/pages/validar-aap.html?c=tok2' })
  await page.locator('#btn-conferir').click(); await page.locator('#cf-cam').click()
  await expect(page.locator('#det .pq-tit').first()).toHaveText('Bolsista Dois')
  await expect(page.locator('#det')).toContainText('Não há ida a campo confirmada para esta pessoa hoje')
  await foto(page, 'app-conferir')
  await page.locator('button[value="0"]').click(); await expect(page.locator('#cf-reg .pq-erro')).toBeVisible()
  await page.locator('[name=obs]').fill('Estava coletando sem licença'); await page.locator('button[value="0"]').click()
  await expect.poll(async () => (await chamadas(page))[0]?.[1].p).toMatchObject({ credencial_id: 'c2', regular: false, lat: -9.975 })
  await page.locator('#btn-conferir').click(); await page.locator('#cf-num').fill('2026/0012-01'); await page.locator('#cf-form [type=submit]').click()
  await expect(page.locator('#det .pq-tit').first()).toHaveText('Pessoa Um')
  await page.locator('#btn-voltar').click(); await page.locator('#btn-conferir').click(); await page.locator('#cf-num').fill('2026/9999-01'); await page.locator('#cf-form [type=submit]').click()
  await expect(page.locator('#cf-erro')).toContainText('não encontrado')
})

test('QR de fora não vale, credencial vence sozinha no aparelho e sair apaga os dados', async ({ page }) => {
  const velho = { ...PACOTE, em: new Date(Date.now() - 5 * 864e5).toISOString(), minhas: [{ ...PACOTE.minhas[0], validade: dia(-1) }] }
  await abrirApp(page, { pacote: velho, qr: 'https://x.invalid/pages/validar-aap.html?c=inventado' })
  await expect(page.locator('#home-aviso')).toContainText('mais de 3 dias')
  await expect(page.locator('.pq-agora')).toContainText('Não vá a campo')
  await page.locator('#nav-conferir').click(); await page.locator('#btn-conferir').click(); await page.locator('#cf-cam').click(); await expect(page.locator('#cf-erro')).toContainText('não encontrada')
  await page.locator('#btn-voltar').click(); await expect(page.locator('#tela-conferir')).toBeVisible(); await page.locator('[data-tela="tela-home"]').click(); await page.locator('[data-a="credencial"]').click(); await expect(page.locator('.pq-sit')).toHaveText('Vencida')
  await page.locator('#btn-voltar').click(); await page.locator('[data-tela="tela-config"]').click(); await page.locator('#btn-sair').click(); await page.locator('#btn-sair').click()
  await expect(page.locator('#tela-login')).toBeVisible()
  expect(await page.evaluate(() => cfg('pacote'))).toBeNull()
})

// ── coleta: foto e correção (453) ──
const retrato = (page, n) => page.screenshot({ type: 'jpeg', quality: 70, clip: { x: 0, y: n * 20, width: 300, height: 200 } })
const anexar = async (page, buf, quantas) => { await page.locator('[data-fonte="gal"]').setInputFiles({ name: 'f.jpg', mimeType: 'image/jpeg', buffer: buf }); await expect(page.locator('#col-fotos li')).toHaveCount(quantas) }
const COLETA = { id: 'k1', uuid_cliente: 'u-1', material: 'animal', nome_cientifico: 'Astyanax sp.', nome_comum: null, quantidade: 2, unidade: 'lote', coletor: 'Pessoa Um', coletado_em: new Date(Date.now() - 36e5).toISOString(), lat: -9.1, lng: -67.1, precisao_m: 4, ameacada: false, observacao: null, conferida: false, conferencia_obs: 'A quantidade não bate', fotos: [{ caminho: 'p1/foto-coleta_u-1_aaaa.jpg' }] }
const comColetas = l => ({ ...PACOTE, confiro: null, minhas: [{ ...PACOTE.minhas[0], campo: { ...PACOTE.minhas[0].campo, coletas: l } }] })
const enviarTudo = async page => { await page.locator('[data-tela="tela-fila"]').click(); await page.locator('#btn-enviar-agora').click() }
const itens = page => page.evaluate(async () => (await fila()).map(x => ({ fn: x.fn, estado: x.estado, dados_ok: !!x.dados_ok, fotos: (x.fotos || []).length, titulo: x.titulo })))

test('foto na coleta: fica no aparelho, vai depois do dado e não se repete', async ({ page }) => {
  const erros = []; page.on('pageerror', e => erros.push(e.message))
  const rede = await abrirApp(page), a = await retrato(page, 1), b = await retrato(page, 9)
  rede.on = false
  await page.locator('[data-a="coleta"]').click(); await page.locator('[name=nome_comum]').fill('Piaba')
  await anexar(page, a, 1); await expect(page.locator('#col-fotos img')).toBeVisible()
  await page.locator('[data-fonte="gal"]').setInputFiles({ name: 'g.jpg', mimeType: 'image/jpeg', buffer: a }); await expect(page.locator('#col-foto-av')).toHaveText('Essa foto já está na coleta.')
  await page.locator('[data-fonte="gal"]').setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nada') }); await expect(page.locator('#col-foto-av')).toBeEmpty()     // sem conseguir abrir, vai o arquivo como veio
  await page.locator('[data-foto-tira="1"]').click(); await anexar(page, b, 2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await foto(page, 'app-coleta-foto')
  await page.locator('#f-coleta [type=submit]').click(); await expect(page.locator('#badge-fila')).toHaveText('1')
  rede.on = true; await page.evaluate(() => { window.__semFoto = 'Failed to fetch' }); await enviarTudo(page)
  await expect(page.locator('#fila-lista .selo')).toHaveText('Faltam 2 fotos')     // sinal fraco: o dado chegou, a foto espera
  expect((await chamadas(page)).map(x => x[0])).toEqual(['pesq_coleta_salvar'])
  await page.evaluate(() => { window.__semFoto = '' }); await page.locator('#btn-enviar-agora').click(); await expect(page.locator('#fila-sub')).toHaveText('Tudo enviado')
  const c = await chamadas(page), uid = c[0][1].p.uuid
  expect(c.map(x => x[0])).toEqual(['pesq_coleta_salvar', 'subir', 'pesq_coleta_foto', 'subir', 'pesq_coleta_foto'])
  for (const i of [1, 3]) { expect(c[i][1]).toMatchObject({ bucket: 'pesquisa-documentos', tipo: 'image/jpeg', caminho: `p1/foto-coleta_${uid}_${c[i][1].sha.slice(0, 16)}.jpg` }); expect(c[i + 1][1].p).toEqual({ uuid: uid, caminho: c[i][1].caminho, sha256: c[i][1].sha }) }
  await page.locator('#btn-enviar-agora').click(); expect(await chamadas(page)).toHaveLength(5)
  const guardadas = () => page.evaluate(() => tx('fotos', 'readonly', s => s.count()))
  expect(await guardadas()).toBe(1); await page.reload(); await expect(page.locator('#pin-dica')).toContainText('Digite seu PIN'); expect(await guardadas()).toBe(0)     // enviada sai na hora; a que foi tirada antes de guardar, ao abrir o app
  expect(erros).toEqual([])
})

test('foto recusada não some com a coleta: fica o motivo e dá para tirar a foto', async ({ page }) => {
  await abrirApp(page, { erros: { pesq_coleta_foto: 'pesquisa: cada coleta leva até 5 fotos.' } })
  await page.locator('[data-a="coleta"]').click(); await page.locator('[name=nome_comum]').fill('Piaba'); await anexar(page, await retrato(page, 1), 1)
  await page.locator('#f-coleta [type=submit]').click(); await page.locator('[data-tela="tela-fila"]').click()
  await expect(page.locator('#fila-lista .pq-erro')).toHaveText('Cada coleta leva até 5 fotos.')
  await page.locator('#fila-lista [data-a="corrigir"]').click(); await page.locator('[data-foto-tira]').click(); await page.locator('#f-coleta [type=submit]').click()
  await expect.poll(() => itens(page)).toEqual([{ fn: 'pesq_coleta_salvar', estado: 'enviado', dados_ok: true, fotos: 0, titulo: 'Coleta: Piaba' }])
})

test('correção do que ainda está no aparelho entra no mesmo registro, mesmo no meio do envio', async ({ page }) => {
  const rede = await abrirApp(page); rede.on = false
  await page.locator('[data-a="coleta"]').click(); await expect(page.locator('[name=lat]')).toHaveValue('-9.975'); await page.locator('[name=nome_comum]').fill('Piaba'); await page.locator('#f-coleta [type=submit]').click()
  await page.locator('[data-a="coletas"]').click(); await expect(page.locator('.pq-coleta .selo')).toHaveText('A enviar')
  await page.locator('[data-a="corrigir"]').click(); await expect(page.locator('[name=nome_comum]')).toHaveValue('Piaba')
  await page.locator('[name=quantidade]').fill('5'); await page.locator('#f-coleta [type=submit]').click(); await expect(page.locator('.pq-coleta')).toHaveCount(1); await expect(page.locator('.pq-coleta')).toContainText('Animal, 5')
  // o servidor demora: a pessoa corrige de novo antes da resposta
  await page.evaluate(() => { window.__segura = new Promise(ok => { window.__solta = ok }) }); rede.on = true
  await page.evaluate(() => { enviar() }); await expect.poll(async () => (await chamadas(page)).length).toBe(1)
  await page.locator('[data-a="corrigir"]').click(); await page.locator('[name=quantidade]').fill('7'); await page.locator('#f-coleta [type=submit]').click(); await expect(page.locator('.pq-coleta')).toContainText('Animal, 7')
  await page.evaluate(() => { window.__segura = null; window.__solta() })
  await expect.poll(async () => (await chamadas(page)).map(x => x[1].p.quantidade)).toEqual([5, 7])
  const [a, b] = (await chamadas(page)).map(x => x[1].p); expect(b.uuid).toBe(a.uuid); expect(b.correcao).toBeTruthy(); expect(b.correcao).not.toBe(a.correcao); expect(b).toMatchObject({ lat: -9.975, precisao: 6 })
  await expect.poll(async () => (await itens(page)).map(x => x.estado)).toEqual(['enviado'])
})

test('correção do que a SEMA já tem: mantém ponto, hora e unidade, tira a foto e trava depois de conferida', async ({ page }) => {
  const boa = { ...COLETA, id: 'k2', uuid_cliente: 'u-2', nome_cientifico: 'Hoplias sp.', conferida: true, conferencia_obs: null, fotos: [] }
  await abrirApp(page, { pacote: comColetas([COLETA, boa]) })
  await expect(page.locator('.pq-alerta')).toContainText('1 coleta precisa de correção')
  await page.locator('[data-a="coletas"]').click(); await foto(page, 'app-coletas')
  await expect(page.locator('.pq-coleta', { hasText: 'Hoplias' })).toContainText('já conferiu'); await expect(page.locator('[data-a="corrigir"]')).toHaveCount(1)
  await expect(page.locator('.pq-coleta', { hasText: 'Astyanax' })).toContainText('A quantidade não bate')
  await page.locator('[data-a="corrigir"]').click(); await expect(page.locator('#col-fotos img')).toBeVisible(); await foto(page, 'app-corrigir')
  await page.waitForTimeout(300); await expect(page.locator('[name=lat]')).toHaveValue('-9.1')     // a posição de agora não entra no lugar da que valia
  await page.locator('[name=quantidade]').fill('3'); await page.locator('[data-foto-tira]').click(); await page.locator('#f-coleta [type=submit]').click()
  await expect.poll(async () => (await chamadas(page))[0]?.[1].p).toMatchObject({ uuid: 'u-1', quantidade: 3, unidade: 'lote', lat: -9.1, precisao: 4, coletado_em: COLETA.coletado_em, fotos_tirar: ['p1/foto-coleta_u-1_aaaa.jpg'], fotos_novas: 0 })
  await expect(page.locator('.pq-coleta', { hasText: 'Astyanax' }).locator('.selo')).toHaveText('Não confere')     // a lista volta a ser a do servidor
})

test('correção recusada: mostra o motivo e dá para descartar', async ({ page }) => {
  await abrirApp(page, { pacote: comColetas([{ ...COLETA, conferida: null }]), erros: { pesq_coleta_salvar: 'pesquisa: a SEMA já conferiu esta coleta.' } })
  await page.locator('[data-a="coletas"]').click(); await page.locator('[data-a="corrigir"]').click(); await page.locator('[name=quantidade]').fill('9'); await page.locator('#f-coleta [type=submit]').click()
  await expect(page.locator('#badge-fila')).toHaveText('1'); await page.locator('#btn-voltar').click(); await page.locator('[data-a="coletas"]').click()
  await expect(page.locator('.pq-coleta .pq-erro')).toHaveText('A SEMA já conferiu esta coleta.'); await expect(page.locator('.pq-coleta')).toContainText('Animal, 9')
  await page.locator('[data-a="descartar"]').click(); await page.locator('[data-a="descartar"]').click()
  await expect(page.locator('.pq-coleta')).toContainText('Animal, 2'); await expect(page.locator('.pq-coleta .selo')).toHaveText('Enviada'); expect(await itens(page)).toEqual([])
})

test('o celular fechou o app para abrir a câmera: o que foi digitado, a foto e o ponto voltam', async ({ page }) => {
  await abrirApp(page)
  await page.locator('[data-a="coleta"]').click(); await expect(page.locator('[name=lat]')).toHaveValue('-9.975')
  await page.locator('[name=nome_comum]').fill('Piaba'); await page.locator('[name=ameacada]').check(); await anexar(page, await retrato(page, 1), 1)
  await page.waitForTimeout(600); await page.context().setGeolocation({ latitude: -10.5, longitude: -68.5, accuracy: 5 })
  await page.reload(); await expect(page.locator('#pin-dica')).toContainText('Digite seu PIN'); await pin(page); await expect(page.locator('#home-dados')).toContainText('Dados de')
  await page.locator('[data-a="coleta"]').click(); await expect(page.locator('.pq-retoma')).toContainText('Continuamos')
  await expect(page.locator('[name=nome_comum]')).toHaveValue('Piaba'); await expect(page.locator('[name=ameacada]')).toBeChecked(); await expect(page.locator('#col-fotos img')).toBeVisible()
  await page.waitForTimeout(400); await expect(page.locator('[name=lat]')).toHaveValue('-9.975'); await foto(page, 'app-retoma')
  await page.locator('#f-coleta [type=submit]').click(); await expect.poll(async () => (await chamadas(page))[0]?.[1].p).toMatchObject({ lat: -9.975, precisao: 6, ameacada: true })
  await page.locator('[data-a="coleta"]').click(); await expect(page.locator('.pq-retoma')).toHaveCount(0); await expect(page.locator('[name=nome_comum]')).toHaveValue(''); await expect(page.locator('[name=lat]')).toHaveValue('-10.5')
  await page.locator('[name=nome_comum]').fill('Outro'); await page.waitForTimeout(600); await page.locator('#btn-voltar').click(); await page.locator('[data-a="coleta"]').click(); await page.locator('#col-zera').click(); await expect(page.locator('[name=nome_comum]')).toHaveValue('')
})

test('tirar da lista: com motivo se a SEMA já tem, direto se ainda está no aparelho', async ({ page }) => {
  const rede = await abrirApp(page, { pacote: comColetas([COLETA]) }); rede.on = false
  await page.locator('[data-a="coleta"]').click(); await expect(page.locator('[name=lat]')).toHaveValue('-9.975'); await page.locator('[name=nome_comum]').fill('Engano'); await page.locator('#f-coleta [type=submit]').click()
  await page.locator('[data-a="coletas"]').click(); await expect(page.locator('.pq-coleta')).toHaveCount(2)
  await page.locator('.pq-coleta', { hasText: 'Engano' }).locator('[data-a="corrigir"]').click(); await page.locator('.pq-tirar summary').click(); await expect(page.locator('#col-motivo')).toHaveCount(0); await page.locator('#col-tirar').click()
  await expect(page.locator('.pq-coleta')).toHaveCount(1); expect(await itens(page)).toEqual([])
  await page.locator('[data-a="corrigir"]').click(); await page.locator('.pq-tirar summary').click(); await page.locator('#col-tirar').click(); await expect(page.locator('.pq-tirar .pq-erro')).toContainText('motivo')
  await page.locator('#col-motivo').fill('Registrei duas vezes'); await page.locator('#col-tirar').click(); await expect(page.locator('.pq-coleta')).toHaveCount(0)
  await page.evaluate(() => { window.__pacote = null }); rede.on = true; await page.locator('#btn-voltar').click(); await enviarTudo(page)
  await expect.poll(() => chamadas(page)).toEqual([['pesq_coleta_retirar', { p_id: 'u-1', p_motivo: 'Registrei duas vezes' }]])
})

test('quem já usava o app não perde o que estava na fila', async ({ page }) => {
  await page.goto(`${BASE}/pwa/manifest-pesquisa.json`)
  await page.evaluate(() => new Promise(ok => { const r = indexedDB.open('siguc_pesquisa_v1', 1); r.onupgradeneeded = () => { r.result.createObjectStore('config'); r.result.createObjectStore('fila', { keyPath: 'uuid' }) }
    r.onsuccess = () => { const t = r.result.transaction('fila', 'readwrite'); t.objectStore('fila').put({ uuid: 'q1', fn: 'pesq_coleta_salvar', args: { p: { uuid: 'v1', pesquisa_id: 'p1', nome_comum: 'Antiga', material: 'animal', quantidade: 1, coletado_em: new Date().toISOString() } }, titulo: 'Coleta: Antiga', estado: 'pendente', dono: 'u1', criado_em: new Date().toISOString() }); t.oncomplete = () => { r.result.close(); ok() } } }))
  await abrirApp(page); await expect.poll(async () => (await chamadas(page)).map(x => x[1].p.nome_comum)).toEqual(['Antiga'])
  await expect.poll(async () => (await itens(page)).map(x => x.estado)).toEqual(['enviado'])
})

// ── cada um vê o que é seu: situação, equipe e convite (455) ──
const DOC = { id: 'p1', papel: 'responsavel', numero: 'PESQ/1', titulo: 'Morcegos da várzea', tipo: 'fauna', uc: 'Parque de Teste', responsavel: 'Ana Souza', instituicao: 'Universidade', etapa: 'em_campo', prazo_etapa: null, resultado: 'autorizada', inicio: dia(-10), fim: dia(80),
  aap_numero: 'AAP/SEMA-AC/2026/0012', validade: dia(100), suspensa: false, coleta: true, sisbio: '1-1', complementacao_solicitada: false, sema: null, exigidos: null, relatorios: null, acompanhar: 'tok-publico',
  equipe: [{ id: 'e1', nome: 'Davi Lima', funcao: 'bolsista', entrou: false, eu: false, aceita: true }, { id: 'e2', nome: 'Eva Reis', funcao: 'mestrando', entrou: true, eu: false, aceita: true }],
  campo: { primeira_ida: dia(8), credenciais: [{ id: 'c1', numero: 'AAP-01', nome: 'Ana Souza', funcao: 'responsavel', situacao: 'valida', token: 't1', minha: true, equipe_id: null }, { id: 'c2', numero: 'AAP-02', nome: 'Davi Lima', funcao: 'bolsista', situacao: 'valida', token: 't2', equipe_id: 'e1' }], idas: null, coletas: null } }
const dados = (minhas, mais) => ({ em: new Date().toISOString(), tem_cpf: true, confere: false, confiro: null, minhas, ...mais })
const EQUIPE = { ...DOC, papel: 'equipe', acompanhar: undefined, equipe: [{ ...DOC.equipe[0], entrou: true, eu: true }, DOC.equipe[1]], campo: { ...DOC.campo, credenciais: [{ ...DOC.campo.credenciais[0], token: null, minha: false }, { ...DOC.campo.credenciais[1], minha: true }] } }

test('situação: diz de quem é a vez em cada etapa, para o responsável e para a equipe', async ({ page }) => {
  await abrirApp(page, { pacote: dados([DOC]) })
  const casos = await page.evaluate(([R, E, d]) => {
    const ida = x => ({ id: 'i1', inicio: d.hoje, fim: d.depois, local: 'Trilha', situacao: 'confirmada', participantes: ['c2'], ...x }), com = (p, x) => ({ ...p, campo: { ...p.campo, ...x } }), v = (p, o) => { const a = agoraDe(p, o); return `${a.de}: ${a.titulo}` }
    const nos2 = (x, o) => [v({ ...R, ...x }, o), v({ ...E, ...x }, o)]
    return {
      pareceres: nos2({ etapa: 'pareceres', sema: ['Dar o parecer da UC'] }), complemento: nos2({ etapa: 'submetida', complementacao_solicitada: true, complementacao_motivo: 'Falta o SISBIO' }),
      termo: nos2({ etapa: 'termos', exigidos: [{ tipo: 'termo_compromisso', situacao: 'falta' }] }), termo_enviado: nos2({ etapa: 'termos', exigidos: [{ tipo: 'termo_compromisso', situacao: 'enviado' }] }), negada: nos2({ etapa: 'manifestacao' }),
      suspensa: nos2({ suspensa: true }), vencida: nos2({ validade: '2020-01-01' }), sem_ida: nos2({}), encerrada: nos2({ etapa: 'encerrada' }), arquivada: nos2({ etapa: 'arquivada', resultado: 'negada' }),
      hoje: [v(com(R, { idas: [ida()] })), v(com(E, { idas: [ida()] }))], outra_pessoa: v(com(E, { idas: [ida({ participantes: ['c1'] })] })), na_uc: v(com(E, { idas: [ida()] }), { m: { i1entrada: d.agora } }), saiu: v(com(R, { idas: [ida({ entrada_em: d.agora, saida_em: d.agora })] })),
      corrigir: v(R, { corrigir: 2 }), pedida: v(com(R, { idas: [ida({ situacao: 'pedida', inicio: d.depois })] })), riscos: v(com(R, { idas: [ida({ situacao: 'falta_termo', inicio: d.depois })] })), confirmada: v(com(R, { idas: [ida({ inicio: d.depois })] })),
      relatorio: nos2({ etapa: 'relatorios', relatorios: [{ tipo: 'coleta', status: 'pendente', prazo: d.depois }] }), entregue: nos2({ etapa: 'relatorios', sema: ['Avaliar o relatório entregue'], relatorios: [{ tipo: 'final', status: 'entregue' }] }),
      nao_aceita: v({ ...E, equipe: [{ ...E.equipe[0], aceita: false }] }), sema: agoraDe({ ...R, etapa: 'pareceres', sema: ['Dar o parecer da biodiversidade', 'Dar o parecer da UC'], prazo_etapa: d.depois }) }
  }, [DOC, EQUIPE, { hoje: dia(0), depois: dia(5), agora: new Date().toISOString() }])
  const br = dia(5).split('-').reverse().join('/')
  expect(casos).toMatchObject({
    pareceres: ['sema: A vez é da SEMA', 'sema: A vez é da SEMA'], complemento: ['voce: Envie o que falta', 'resp: A vez é de Ana'], termo: ['voce: Falta o Termo de Compromisso', 'resp: A vez é de Ana'], termo_enviado: ['sema: A vez é da SEMA', 'sema: A vez é da SEMA'], negada: ['voce: O pedido foi negado', 'resp: A vez é de Ana'],
    suspensa: ['parado: Autorização suspensa', 'parado: Autorização suspensa'], vencida: ['parado: Autorização vencida', 'parado: Autorização vencida'], sem_ida: ['voce: Avise a próxima ida a campo', 'resp: Nenhuma ida marcada para você'], encerrada: ['fim: Pesquisa encerrada', 'fim: Pesquisa encerrada'], arquivada: ['fim: Negada', 'fim: Negada'],
    hoje: ['voce: A ida a campo é hoje', 'voce: A ida a campo é hoje'], outra_pessoa: 'resp: Nenhuma ida marcada para você', na_uc: 'voce: Vocês estão na UC', saiu: 'voce: Avise a próxima ida a campo', corrigir: 'voce: Corrija 2 coletas', pedida: 'sema: A UC vai responder sobre a ida', riscos: 'voce: Falta o Termo de Assunção de Riscos', confirmada: `certo: Ida confirmada: ${br} a ${br}`,
    relatorio: ['voce: Entregue o relatório de coleta', 'resp: A vez é de Ana'], entregue: ['sema: A vez é da SEMA', 'sema: A vez é da SEMA'], nao_aceita: 'sema: Falta a SEMA aceitar você na equipe' })
  expect(casos.sema).toMatchObject({ texto: 'Falta o parecer da biodiversidade. Falta o parecer da UC.', prazoSema: dia(5) })
})

test('início: pedido em análise já aparece, sem botões de campo; o que é para fazer vem primeiro; fechadas ficam recolhidas', async ({ page }) => {
  const analise = { ...DOC, id: 'p2', titulo: 'Aves do lago', etapa: 'pareceres', sema: ['Dar o parecer da UC'], prazo_etapa: dia(20), aap_numero: null, validade: null, campo: null }
  const rede = await abrirApp(page, { pacote: dados([{ ...DOC, id: 'p3', titulo: 'Já terminou', etapa: 'encerrada', campo: null }, analise, DOC]), largura: 320 })
  await expect(page.locator('#home-minhas > article .pq-tit')).toHaveText(['Morcegos da várzea', 'Aves do lago'])
  const c = page.locator('[data-pesq="p2"]'); await expect(c.locator('.pq-passos')).toHaveAttribute('aria-label', 'Etapa 3 de 8: Pareceres'); await expect(c.locator('.pq-agora')).toContainText('Falta o parecer da UC.'); await expect(c.locator('.pq-agora')).toContainText('Prazo da SEMA')
  await expect(c.locator('[data-a]')).toHaveText(['Andamento', 'Equipe'])
  await expect(page.locator('.pq-fechadas article')).toBeHidden(); await page.locator('.pq-fechadas summary').click(); await expect(page.locator('.pq-fechadas article')).toContainText('Já terminou')
  await expect(page.locator('#nav-conferir')).toBeHidden(); await foto(page, 'inicio-320'); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await expect(page.locator('[data-pesq="p1"] [data-portal]')).toHaveAttribute('href', '/pages/pesquisa-status.html?token=tok-publico')
  await c.locator('[data-a="andamento"]').click(); await expect(page.locator('.pq-tempo li')).toHaveCount(8); await expect(page.locator('[aria-current="step"]')).toContainText('Pareceres'); await foto(page, 'andamento')
  await page.locator('#btn-voltar').click(); rede.on = false; await page.context().setOffline(true); await page.locator('[data-pesq="p1"] [data-portal]').click(); await expect(page.locator('#toast-s')).toHaveText('O portal precisa de internet.'); expect(page.context().pages()).toHaveLength(1)
})

test('equipe: só a própria credencial, vê as coletas de todos e corrige só a sua', async ({ page }) => {
  const k = (id, minha, coletor) => ({ ...COLETA, id, uuid_cliente: id, nome_cientifico: 'Espécie ' + id, coletor, minha, fotos: [] })
  await abrirApp(page, { pacote: dados([{ ...EQUIPE, campo: { ...EQUIPE.campo, idas: [{ id: 'i1', inicio: dia(0), fim: dia(1), local: 'Trilha', situacao: 'confirmada', participantes: ['c2'] }], coletas: [k('a', true, 'Davi Lima'), k('b', false, 'Ana Souza')] } }]) })
  const c = page.locator('[data-pesq="p1"]'); await expect(c).toContainText('responsável: Ana Souza'); await expect(c.locator('[data-portal]')).toHaveCount(0); await foto(page, 'equipe-inicio')
  await expect(c.locator('.pq-alerta')).toContainText('1 coleta precisa')     // a da colega não conta para ele
  await c.locator('[data-a="credencial"]').click(); await expect(page.locator('.cr-nome')).toHaveText('Davi Lima'); await expect(page.locator('#cr-quem')).toHaveCount(0); await page.locator('#btn-voltar').click()
  await c.locator('[data-a="entrada"]').click(); await expect(c.locator('.pq-agora')).toContainText('Vocês estão na UC'); await expect(c.locator('.btn-linha .btn').first()).toHaveText('Nova coleta')
  await c.locator('[data-a="coletas"]').click(); await expect(page.locator('.pq-coleta')).toHaveCount(2); await expect(page.locator('[data-a="corrigir"]')).toHaveCount(1); await expect(page.locator('.pq-coleta', { hasText: 'Espécie b' })).toContainText('De Ana Souza. Só quem registrou')
  await page.evaluate(() => telaColeta('p1', 'b')); await expect(page.locator('#toast-s')).toContainText('Só quem registrou'); await page.locator('#btn-voltar').click()
  await c.locator('[data-a="minha-equipe"]').click(); await expect(page.locator('#eq-lista')).toContainText('Davi Lima (você)'); await expect(page.locator('#eq-lista [data-a]')).toHaveCount(0)
})

test('convite: QR e código para a pessoa certa; tirar o acesso pede confirmação; sem sinal avisa', async ({ page }) => {
  const rede = await abrirApp(page, { pacote: dados([DOC]) })
  await page.evaluate(ate => { window.__resposta = { pesq_equipe_convidar: { codigo: 'K7PM2XQA', nome: 'Davi Lima', expira_em: ate } }; delete Navigator.prototype.share; navigator.clipboard.writeText = async t => { window.__copiado = t } }, new Date(Date.now() + 7 * 864e5).toISOString())
  await page.locator('[data-a="minha-equipe"]').click(); await expect(page.locator('#eq-lista')).toContainText('ainda não entrou no app'); await foto(page, 'equipe-lista')
  rede.on = false; await page.locator('[data-a="convidar"]').click(); await expect(page.locator('#toast-s')).toContainText('Precisa de internet'); rede.on = true
  await page.locator('[data-a="convidar"]').click(); await expect(page.locator('.pq-cod')).toHaveText('K7PM-2XQA'); await expect(page.locator('.pq-qr svg')).toBeVisible(); await foto(page, 'convite')
  await page.locator('#cv-enviar').click(); await expect.poll(() => page.evaluate(() => window.__copiado)).toContain('/pages/pesquisa-campo.html?equipe=K7PM2XQA'); expect(await page.evaluate(() => window.__copiado)).toContain('cadastro-pesquisador.html')
  await page.locator('#btn-voltar').click(); await page.locator('[data-a="desligar"]').click(); expect((await chamadas(page)).map(x => x[0])).toEqual(['pesq_equipe_convidar']); await page.locator('[data-a="desligar"]').click()
  await expect.poll(async () => (await chamadas(page)).at(-1)).toEqual(['pesq_equipe_desligar', { p_equipe: 'e2' }])
})

test('entrar na equipe: o convite do link espera a pessoa ter conta; motivo da recusa; CPF só para quem não tem', async ({ page }) => {
  const erros = {}; await abrirApp(page, { pacote: dados(null, { tem_cpf: false }), busca: '?equipe=k7pm2xqa', erros })
  expect(new URL(page.url()).search).toBe('')
  await expect(page.locator('#det-tit')).toHaveText('Entrar numa equipe'); await expect(page.locator('[name=codigo]')).toHaveValue('K7PM-2XQA'); await foto(page, 'entrar')
  await page.locator('#eq-entrar [type=submit]').click(); await expect(page.locator('#eq-entrar .pq-erro')).toHaveText('Confira o CPF.')
  await page.locator('[name=cpf]').fill('333.333.333-33'); await page.evaluate(() => { const r = db.rpc; db.rpc = async (f, a) => f === 'pesq_equipe_entrar' && !window.__ja ? (window.__ja = 1, { data: null, error: { message: 'pesquisa: código errado, já usado ou vencido. Peça outro ao responsável.' } }) : r(f, a) })
  await page.locator('#eq-entrar [type=submit]').click(); await expect(page.locator('#eq-entrar .pq-erro')).toHaveText('Código errado, já usado ou vencido. Peça outro ao responsável.')
  await page.evaluate(p => { window.__pacote = p }, dados([EQUIPE])); await page.locator('#eq-entrar [type=submit]').click()
  await expect(page.locator('[data-pesq="p1"]')).toBeVisible(); expect(await chamadas(page)).toEqual([['pesq_equipe_entrar', { p_codigo: 'K7PM2XQA', p_cpf: '333.333.333-33' }]]); expect(await page.evaluate(() => cfg('convite'))).toBeNull()
  await page.locator('[data-a="entrar-equipe"]').click(); await expect(page.locator('[name=codigo]')).toHaveValue(''); await page.locator('[name=codigo]').fill('ABC'); await page.locator('#eq-entrar [type=submit]').click(); await expect(page.locator('#eq-entrar .pq-erro')).toContainText('8 letras')
})

test('letra e contraste nas telas novas', async ({ page }) => {
  const ruins = require('./fixtures/contraste'); await abrirApp(page, { pacote: dados([DOC, { ...EQUIPE, id: 'p4', suspensa: true }, { ...DOC, id: 'p2', etapa: 'pareceres', sema: ['Dar o parecer da UC'], campo: null }]) })
  expect(await ruins(page, '#home-minhas *')).toEqual([])
  await page.locator('[data-pesq="p1"] [data-a="andamento"]').click(); expect(await ruins(page, '#det *')).toEqual([]); await page.locator('#btn-voltar').click()
  await page.locator('[data-pesq="p1"] [data-a="minha-equipe"]').click(); expect(await ruins(page, '#det *')).toEqual([]); await page.locator('#btn-voltar').click()
  await page.locator('[data-a="entrar-equipe"]').click(); expect(await ruins(page, '#det *')).toEqual([])
})

test('conferir fica em aba própria: só para quem confere, e o gestor sem pesquisa abre direto nela', async ({ page }) => {
  await abrirApp(page, { pacote: dados(null, { confere: true, confiro: PACOTE.confiro }), largura: 320 })
  await expect(page.locator('#tela-conferir')).toBeVisible(); await expect(page.locator('#home-confiro')).toContainText('Peixes do igarapé'); await expect(page.locator('#nav-conferir')).toHaveClass(/ativa/); await foto(page, 'conferir-aba')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const b = await page.locator('.pill-btn:visible').evaluateAll(l => l.map(x => { const r = x.getBoundingClientRect(); return [r.left, r.right, r.height] })); expect(b).toHaveLength(4); b.forEach(([, , h]) => expect(h).toBeGreaterThanOrEqual(44)); for (let i = 1; i < 4; i++) expect(b[i][0]).toBeGreaterThanOrEqual(b[i - 1][1] - 0.5)
  await page.locator('[data-tela="tela-home"]').click(); await expect(page.locator('#home-minhas')).toContainText('Nenhuma pesquisa sua por aqui'); await expect(page.locator('#tela-home')).not.toContainText('Peixes do igarapé')
})

// ── página pública e QR da credencial ──
async function publico(page, pagina, rpcs) {
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript(rpcs => { window.loadEnv = window.loadEnv || (() => Promise.resolve({ supabaseUrl: 'http://x', supabaseKey: 'k' })); window._sigucEnvPromise = Promise.resolve({ supabaseUrl: 'http://x', supabaseKey: 'k' })
    window.supabase = { createClient: () => ({ rpc: async f => ({ data: rpcs[f] ?? null, error: null }), functions: { invoke: async () => ({ data: null }) }, auth: { getSession: async () => ({ data: { session: null } }) }, from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: rpcs.logos ? { dados: { logos: rpcs.logos } } : null }) }) }) }) }) } }, rpcs)
  await page.goto(`${BASE}/pages/${pagina}`)
}
test('consulta pública: busca sem acento, filtro por UC no endereço e texto sempre escapado', async ({ page }) => {
  const erros = []; page.on('pageerror', e => erros.push(e.message))
  await page.setViewportSize({ width: 390, height: 800 })
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: { ucs: [{ id: 'a', nome: 'Antimary' }, { id: 'b', nome: 'Chandless' }],
    estudos: [...Array(35)].map((_, i) => ({ id: 'e' + i, titulo: i ? 'Estudo ' + i : 'Pássaros <img src=x onerror="window.__x=1">', autores: 'Autor', ano: 2000 + (i % 20), ucs: ['a'] })),
    pesquisas: [{ id: 'p', titulo: 'Peixes', resumo: 'Resumo público', instituicao: 'Universidade', ano: 2026, situacao: 'Em andamento', ucs: ['b'], relatorio: true }] } })
  await expect(page.locator('#pp-conta')).toHaveText('36 estudos e pesquisas, 1 com o texto completo aberto'); await expect(page.locator('#pp-lista li')).toHaveCount(30)
  await foto(page, 'publica')
  await page.locator('#pp-mais').click(); await expect(page.locator('#pp-lista li')).toHaveCount(36)
  await page.locator('#pp-q').fill('passaros'); await expect(page.locator('#pp-conta')).toHaveText('1 resultado')
  await page.locator('#pp-q').fill(''); await page.locator('#pp-uc').selectOption('b'); await expect(page.locator('[data-rel]')).toBeVisible()
  expect(page.url()).toContain('uc=b')
  expect(await page.evaluate(() => [window.__x, document.documentElement.scrollWidth <= innerWidth])).toEqual([undefined, true]); expect(erros).toEqual([])
})
test('consulta pública: ler na fonte, pedir o que não está aberto, citação e endereço próprio do estudo', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin })
  await page.setViewportSize({ width: 390, height: 800 })
  const dados = { email: 'acervo@exemplo.org', ucs: [{ id: 'a', nome: 'Antimary' }], pesquisas: [], estudos: [
    { id: 'e1', titulo: 'Aves do parque', autores: 'SILVA, A.', ano: 2020, ucs: ['a'], referencia: 'Biota Neotropica, v. 10, 2020', link: 'https://x.org/1', acesso: 'aberto' },
    { id: 'e2', titulo: 'Estudo fechado', autores: 'SOUZA, B.', ano: 2019, ucs: ['a'], link: 'https://x.org/2', acesso: 'restrito' },
    { id: 'e3', titulo: 'Estudo sem endereço', autores: 'LIMA, C.', ano: 2010, ucs: ['a'], referencia: 'Dissertação (mestrado), UFAC' }] }
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: dados })
  const li = page.locator('#pp-lista li'), abre = async t => { if (await page.locator('#pp-todos').isVisible()) await page.locator('#pp-todos').click(); await page.getByRole('link', { name: t, exact: true }).click(); await expect(li).toHaveCount(1) }
  await foto(page, 'publica-acesso')
  // na lista, um botão por estudo; as outras ações e a explicação ficam na página dele
  await expect(li.nth(0).getByRole('link', { name: 'Ler o estudo' })).toHaveAttribute('href', 'https://x.org/1'); await expect(li.nth(1).getByRole('link', { name: 'Ver na revista' })).toBeVisible(); await expect(li.nth(2).getByRole('link', { name: 'Pedir à SEMA/AC' })).toBeVisible(); await expect(page.locator('[data-cita]')).toHaveCount(0)
  await abre('Aves do parque'); await expect(li).not.toContainText('Pedir'); await li.getByRole('button', { name: 'Copiar citação' }).click(); await expect(li.locator('[data-cita]')).toHaveText('Citação copiada')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('SILVA, A. Aves do parque. Biota Neotropica, v. 10, 2020. Disponível em: https://x.org/1')
  await abre('Estudo fechado'); await expect(li).toContainText('acesso restrito'); await expect(li.getByRole('link', { name: 'Pedir à SEMA/AC' })).toBeVisible()
  await abre('Estudo sem endereço'); await expect(li).toContainText('Não encontramos o texto completo')
  expect(decodeURIComponent(await li.getByRole('link', { name: 'Pedir à SEMA/AC' }).getAttribute('href'))).toContain('LIMA, C. Estudo sem endereço. Dissertação (mestrado), UFAC.')
  await page.locator('#pp-todos').click()
  await page.locator('#pp-tipo').selectOption('aberto'); await expect(page.locator('#pp-lista li')).toHaveCount(1)
  await page.locator('#pp-tipo').selectOption(''); await page.getByRole('link', { name: 'Estudo fechado', exact: true }).click()
  await expect(page.locator('#pp-lista li')).toHaveCount(1); expect(page.url()).toContain('estudo=e2')
  await page.reload(); await expect(page.locator('#pp-lista li')).toHaveCount(1)
  await page.getByRole('button', { name: 'Ver todos' }).click(); await expect(page.locator('#pp-lista li')).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
// O voo (js/pesquisas-voo.js): do Acre visto do espaço à lista. Os números saem do banco e cada parada leva a um filtro ou a um estudo.
const RIO = '58a58eb4-e93e-41fd-84a9-4e4bd79cf2a0', PERERECA = 'd63ce5e5-1969-4ec1-a08e-cab9c4f04916'
const VOO = { ucs: [{ id: 'a', nome: 'Floresta Estadual do Antimary' }, { id: 'b', nome: 'Parque Estadual Chandless' }, { id: 'c', nome: 'UC sem desenho no mapa' }], pesquisas: null, estudos: [[RIO, 'Lagos', ['b'], ['aguas']], [PERERECA, 'Sapos', ['b'], ['repteis']], ['e3', 'Primatas', ['a', 'b'], ['mamiferos', 'manejo']], ['e4', 'Cidade', ['c'], []], ['e5', 'Outro lago', ['a'], ['aguas']]]
  .map(([id, titulo, ucs, assuntos], i) => ({ id, titulo, autores: 'Autor', ano: 2015, ucs, assuntos, acesso: i ? 'resumo' : 'aberto', link: 'https://x.org/' + i })) }
const parar = async (page, id, onde = .04) => { await page.evaluate(([id, onde]) => { const e = document.getElementById(id); scrollTo({ top: e.offsetTop + e.offsetHeight * onde, behavior: 'instant' }) }, [id, onde]); await page.waitForTimeout(250) }
const ponto = (page, x, y) => page.evaluate(([x, y]) => { const c = document.getElementById('pv-tela'); return [...c.getContext('2d').getImageData(Math.round(c.width * x), Math.round(c.height * y), 1, 1).data].slice(0, 3) }, [x, y])
const pronto = page => expect(page.locator('#pv')).toHaveAttribute('data-pronto', '7', { timeout: 20000 })

test('consulta pública: o voo mostra os números do banco e cada parada escolhe a lista', async ({ page }) => {
  const erros = []; page.on('pageerror', e => erros.push(e.message)); await page.setViewportSize({ width: 1280, height: 800 })
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: VOO }); const li = page.locator('#pp-lista li'); await pronto(page)
  await expect(page.locator('#pv-total')).toHaveText('5 estudos em três unidades estaduais'); await expect(page.locator('#pv-num')).toHaveText('5'); await expect(page.locator('#pv-abertos')).toHaveText('1 com o texto completo aberto')
  // parada sem o estudo dela na lista fica sem a frase e sem o botão; assunto sem estudo, também
  await expect(page.locator('#v-rio a')).toHaveText(['Ver este estudo', 'Lagos e rios: 2 estudos']); await expect(page.locator('#v-mamiferos [data-so]')).toBeHidden(); await expect(page.locator('#v-mamiferos p')).toBeHidden(); await expect(page.locator('#v-mamiferos [data-as]')).toHaveText('Mamíferos: 1 estudo'); await expect(page.locator('#v-borboletas a').last()).toBeHidden()
  await parar(page, 'v-unidades'); await expect(page.locator('#pv-rot button')).toHaveText(['3Chandless', '2Antimary'])   // só unidade com contorno conhecido, da que tem mais para a que tem menos
  await page.locator('#pv-rot button').nth(1).click(); await expect(li).toHaveCount(2); await expect(page.locator('#pp-uc')).toHaveValue('a'); await expect(page.locator('#pp-titulo')).toBeFocused(); await expect(page.locator('#pp-titulo')).toBeInViewport(); expect(page.url()).toContain('uc=a')
  // o título e a busca não ficam atrás da cena, que ainda está presa na tela
  expect(await page.locator('#pp-q').evaluate(e => { const r = e.getBoundingClientRect(); return document.elementFromPoint(r.x + 40, r.y + r.height / 2) === e })).toBe(true)
  await parar(page, 'v-rio'); await page.getByRole('link', { name: 'Lagos e rios: 2 estudos' }).click(); await expect(li).toHaveCount(2); await expect(page.locator('#pp-uc')).toHaveValue(''); await expect(page.locator('#pp-temas [aria-pressed=true]')).toHaveText('Lagos e rios2'); expect(page.url()).toContain('assunto=aguas')
  await page.reload(); await expect(li).toHaveCount(2); await expect(page.locator('#pp-titulo')).toHaveText('Lagos e rios'); await page.locator('#pp-limpar').click(); await expect(li).toHaveCount(5); await expect(page.locator('#pp-limpar')).toBeHidden()
  await parar(page, 'v-pererecas'); await page.locator('#v-pererecas').getByRole('link', { name: 'Ver este estudo' }).click(); await expect(li).toHaveCount(1); await expect(li).toContainText('Sapos'); await expect(page.locator('#pv')).toBeHidden(); expect(page.url()).toContain('estudo=d63ce5e5')
  await page.locator('#pp-todos').click(); await expect(li).toHaveCount(5); await expect(page.locator('#pv')).toBeVisible(); await expect(page.locator('#pp-titulo')).toBeInViewport()
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await page.locator('#pv-q').fill('mamíferos'); await page.locator('#pv-q').press('Enter'); await expect(li).toHaveCount(1); await expect(page.locator('#pp-q')).toHaveValue('mamíferos'); await expect(page.locator('#pp-titulo')).toBeInViewport()
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await page.locator('.pt-atalho').click(); await expect(page.locator('#pp-titulo')).toBeInViewport(); await expect(page.locator('.pt-atalho')).toBeHidden()
  expect(erros).toEqual([])
})
for (const [w, h] of [[390, 800], [1280, 800], [1920, 1300]]) test(`consulta pública: cada parada do voo tem imagem e texto inteiro na tela (${w} px)`, async ({ page }) => {
  const erros = [], pedidos = []; page.on('pageerror', e => erros.push(e.message)); page.on('request', r => pedidos.push(r.url())); await page.setViewportSize({ width: w, height: h })
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: VOO }); await pronto(page)
  expect(pedidos.filter(u => /voo\/.*\.webp/.test(u)).every(u => /-m\.webp$/.test(u) === (w === 390))).toBe(true)   // celular baixa a versão leve
  const vistos = new Set()
  for (const id of ['v-acre', 'v-unidades', 'v-chandless', 'v-rio', 'v-mata', 'v-mamiferos', 'v-borboletas', 'v-pererecas', 'v-acervo']) {
    await parar(page, id); const t = page.locator(`#${id} .pv-t > div`)
    await expect.poll(() => t.evaluate(e => { const r = e.getBoundingClientRect(); return [getComputedStyle(e).opacity, r.top >= 60, r.bottom <= innerHeight, r.left >= 0 && r.right <= innerWidth] }), id).toEqual(['1', true, true, true])   // a câmera chega um instante depois da rolagem
    if (id !== 'v-acervo') { const p = await Promise.all([[.5, .2], [.62, .34], [.4, .3]].map(([x, y]) => ponto(page, x, y))); expect(p.some(c => Math.max(...c) > 22), id + ' ' + p.join(' | ')).toBe(true); vistos.add(p.join()) }   // não é só o fundo
  }
  expect(vistos.size).toBeGreaterThanOrEqual(7)
  // a pupila fecha a cena: no fim da última foto a tela está no fundo escuro
  await parar(page, 'v-pererecas', .97); await expect.poll(() => ponto(page, .5, .5)).toEqual([5, 15, 10])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0); expect(erros).toEqual([])
})
test('consulta pública: menos movimento deixa cada cena parada; link de estudo ou de filtro não baixa o voo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.setViewportSize({ width: 1280, height: 800 })
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: VOO }); await pronto(page)
  const cena = async o => { await parar(page, 'v-mamiferos', o); return JSON.stringify([await ponto(page, .4, .3), await ponto(page, .6, .5)]) }
  expect(await cena(.1)).toBe(await cena(.4)); expect(await page.locator('#v-mamiferos').evaluate(e => e.offsetHeight)).toBe(800)
  const pedidos = []; page.on('request', r => pedidos.push(r.url()))
  for (const q of ['?estudo=e3', '?assunto=aguas']) { await page.goto(`${BASE}/pages/pesquisas-publicas.html${q}`); await expect(page.locator('#pp-lista li')).toHaveCount(q.includes('e3') ? 1 : 2); await page.waitForTimeout(400) }
  expect(pedidos.filter(u => /voo\/.*\.webp/.test(u))).toEqual([])
})
test('consulta pública: logos das Configurações no alto e no rodapé, sem a margem vazia do arquivo e sem baixar de novo', async ({ page }) => {
  // 400 x 400 com o desenho só no meio (200 x 100): a margem tem de sair, senão as duas ficam de tamanhos diferentes
  await page.goto(`${BASE}/tests/fixtures/estilos-harness.html`)
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#0a7a3a'; g.fillRect(100, 150, 200, 100); return c.toDataURL().split(',')[1] }), 'base64'), pedidos = []
  await publico(page, 'pesquisa-status.html', {}).catch(() => {}); await page.unrouteAll(); await page.evaluate(() => localStorage.clear())
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: VOO, logos: { governo_url: 'https://logos.falso/a.png', secretaria_url: 'https://logos.falso/b.png' } })
  await page.route('https://logos.falso/**', r => { pedidos.push(r.request().url()); return r.fulfill({ body: png, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }) }); await page.evaluate(() => localStorage.clear()); await page.reload()
  const alto = page.locator('.pt-placa img'); await expect(alto).toHaveCount(2); await expect(page.locator('.pt-logos img')).toHaveCount(2)
  await expect(alto.first()).toHaveAttribute('alt', 'Governo do Acre'); await expect(alto.last()).toHaveAttribute('alt', 'SEMA/AC')
  expect(await alto.first().evaluate(async i => { await i.decode(); return [Math.round(i.naturalWidth / i.naturalHeight * 10) / 10, Math.round(i.offsetWidth / i.offsetHeight * 10) / 10] })).toEqual([2, 2])
  expect(pedidos.length).toBe(2); await page.reload(); await expect(alto).toHaveCount(2); expect(pedidos.length).toBe(2)   // a versão pequena ficou no aparelho
  for (const w of [360, 768, 1280]) { await page.setViewportSize({ width: w, height: 800 }); const r = await page.evaluate(() => { const q = s => { const e = document.querySelector(s); return e?.checkVisibility() ? e.getBoundingClientRect() : null }, a = q('.pt-placa'), b = q('.pt-atalho'); return [a.right < b.left, b.right <= innerWidth, a.top === 0 && b.top < 24] }); expect(r, String(w)).toEqual([true, true, true]) }
  // com conta aberta o topo também cabe no celular, no voo e na lista
  await page.setViewportSize({ width: 360, height: 760 }); await page.evaluate(() => ptTopo(true)); await expect(alto).toHaveCount(2)
  const cabe = () => page.evaluate(() => [...document.querySelectorAll('.pt-topo :is(a, button)')].filter(e => e.checkVisibility({ visibilityProperty: true })).every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth }))
  expect(await cabe()).toBe(true); await page.locator('.pt-atalho').click(); await expect(page.locator('#pt-sair')).toBeVisible(); expect(await cabe()).toBe(true)
  expect(await page.evaluate(() => document.querySelector('.pt-topo').getBoundingClientRect().bottom < document.getElementById('pp-titulo').getBoundingClientRect().top)).toBe(true)
})
test('consulta pública: capa ilustrada muda por estudo, é sempre a mesma, e a verdadeira vence', async ({ page }) => {
  const erros = [], pedidos = []; page.on('pageerror', e => erros.push(e.message)); page.on('request', r => pedidos.push(r.url()))
  const e = (id, assuntos, x) => ({ id, titulo: 'Título <i>' + id + '</i>', autores: 'SOUZA, B.; LIMA, C.', ano: 2015, ucs: ['a'], assuntos, ...x }), temas = ['manejo', 'aguas', 'plantas', 'bambu', 'aves', 'repteis', 'mamiferos', 'insetos']
  const dados = { ucs: [{ id: 'a', nome: 'Floresta Estadual do Antimary' }], pesquisas: [], estudos: [...temas.flatMap(t => [e(t + '1', [t]), e(t + '2', [t])]), e('nada', []), e('pdf', ['aves'], { pdf: { motivo: 'sema', tamanho: 9e5, capa: true } })] }
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: dados }); await expect(page.locator('#pp-lista .pcp path').first()).toBeAttached()
  const li = page.locator('#pp-lista li'), arte = () => page.locator('.pp-ilus svg').evaluateAll(l => l.map(s => s.innerHTML))
  await expect(li).toHaveCount(18); await expect(page.locator('.pp-ilus')).toHaveCount(17); await expect(li.filter({ hasText: 'Título <i>pdf</i>' }).locator('button.pp-capa img')).toHaveCount(1)   // PDF liberado: capa de verdade
  const a1 = await arte(); expect(new Set(a1).size).toBe(17); expect(a1.join('')).not.toMatch(/NaN|undefined/)
  await expect(li.filter({ hasText: 'Título <i>nada</i>' }).locator('.pcp em')).toHaveText('Antimary'); await expect(li.filter({ hasText: 'Título <i>nada</i>' }).locator('.pcp path')).toHaveCount(5)   // sem assunto: contorno da unidade
  expect(pedidos.filter(u => /\.webp/.test(u) && !/data\/pesquisas\//.test(u))).toEqual([])
  await page.reload(); await expect(page.locator('#pp-lista .pcp path').first()).toBeAttached(); await expect(li).toHaveCount(18); expect(await arte()).toEqual(a1)
  await expect(li.first().getByRole('link')).toHaveCount(1); await expect(li.first().locator('a.pp-capa')).toHaveAttribute('tabindex', '-1')   // decorativa: uma parada só por estudo
  await page.locator('a.pp-capa').first().click(); await expect(li).toHaveCount(1); expect(page.url()).toContain('estudo='); await expect(page.locator('.pcp-g b')).toContainText('Título <i>'); await expect(page.locator('.pcp-g small')).toHaveText('SOUZA, B.; LIMA, C.')
  for (const w of [360, 700, 1280]) { await page.setViewportSize({ width: w, height: 800 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0) }
  expect(erros).toEqual([])
})
test('consulta pública: ler o PDF na página, aumentar a letra e baixar', async ({ page }) => {
  const erros = []; page.on('pageerror', e => erros.push(e.message)); await page.setViewportSize({ width: 390, height: 800 })
  const pg = n => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Contents 9 0 R /Resources << >> >>`, N = 6, cont = '0 0 0 rg 0 0 300 400 re f'
  const o = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${[...Array(N)].map((_, i) => i + 3 + ' 0 R').join(' ')}] /Count ${N} >>`, ...[...Array(N)].map(pg), `<< /Length ${cont.length} >>\nstream\n${cont}\nendstream`]
  let t = '%PDF-1.4\n'; const pos = o.map((x, i) => { const p = t.length; t += `${i + 1} 0 obj\n${x}\nendobj\n`; return p }), xr = t.length
  t += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer << /Size ${o.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: { ucs: [{ id: 'a', nome: 'Antimary' }], pesquisas: [], estudos: [{ id: 'e1', titulo: 'Estudo <b>x</b>', autores: 'A', ano: 2020, ucs: ['a'], link: 'https://x.org/1', acesso: 'resumo', pdf: { motivo: 'licenca', licenca: 'cc-by', tamanho: 2097152, capa: true } }, { id: 'e2', titulo: 'Sem PDF', autores: 'B', ano: 2019, ucs: ['a'], pdf: null }] } })
  await page.route('**/falso.pdf', r => r.fulfill({ contentType: 'application/pdf', body: Buffer.from(t, 'latin1') }))
  await page.evaluate(() => { window.__inv = []; const f = { invoke: async (n, a) => { window.__inv.push([n, a.body]); if (a.body.capas) return { data: { capas: { e1: 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=' } } }; return { data: { url: '/falso.pdf', baixar: '/falso.pdf?download' } } } }; db = new Proxy(db, { get: (o, k) => k === 'functions' ? f : o[k] }) })
  await page.locator('#pp-q').fill('x'); await page.locator('#pp-q').fill('')
  await expect(page.locator('button.pp-capa')).toHaveCount(1); await expect(page.locator('button.pp-capa img')).toHaveAttribute('src', /^data:/); await foto(page, 'publico-capa'); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(await page.evaluate(() => window.__inv.splice(0).filter(x => x[1].capas).at(-1))).toEqual(['pesquisa-relatorio-publico', { capas: ['e1'] }])
  await page.locator('button.pp-capa').click(); await expect(page.locator('dialog.lp')).toBeVisible(); await page.keyboard.press('Escape'); await page.evaluate(() => { window.__inv.length = 0 })
  await page.locator('#pp-q').fill('Estudo <b>x')
  await page.locator('.pp-tit a').click(); await expect(page.locator('#pp-lista li')).toContainText('Licença CC BY'); await expect(page.locator('#pp-lista li')).not.toContainText('Não encontramos'); await expect(page.locator('[data-baixar]')).toContainText('2,0 MB')
  await page.locator('#pp-todos').click(); await page.locator('#pp-tipo').selectOption('aberto'); await page.getByRole('button', { name: 'Ler aqui', exact: true }).click()
  const lp = page.locator('dialog.lp'); await expect(lp.locator('.lp-pag')).toHaveText('1 de 6'); await expect(lp.locator('.lp-tit')).toHaveText('Estudo <b>x</b>'); await expect(lp.locator('canvas').first()).toBeVisible()
  expect(await page.evaluate(() => window.__inv)).toEqual([['pesquisa-relatorio-publico', { estudo: 'e1' }]])
  await expect.poll(() => lp.locator('canvas').first().evaluate(c => [...c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data])).toEqual([0, 0, 0, 255])
  expect(await lp.locator('canvas').count()).toBeLessThan(6); expect(await lp.locator('[data-fechar]').evaluate(b => getComputedStyle(b).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)'); await foto(page, 'leitor')
  await lp.locator('.lp-corpo').evaluate(c => c.scrollTo(0, c.scrollHeight)); await expect(lp.locator('.lp-pag')).toHaveText(/[56] de 6/); await expect(lp.locator('.lp-folha').last().locator('canvas')).toBeVisible(); await expect(lp.locator('.lp-folha').first().locator('canvas')).toHaveCount(0)
  const w = await lp.locator('.lp-folha').first().evaluate(f => f.offsetWidth); await lp.locator('[data-z="1"]').click(); expect(await lp.locator('.lp-folha').first().evaluate(f => f.offsetWidth)).toBeGreaterThan(w)
  await page.keyboard.press('Escape'); await expect(lp).toHaveCount(0); await expect(page.locator('.pp-acoes [data-ler]')).toBeFocused(); expect(erros).toEqual([])
})
test('QR da credencial: situação em destaque e validade no dia certo', async ({ page }) => {
  await publico(page, 'validar-aap.html?c=tok', { buscar_credencial_por_token: { nome: 'Pessoa Um', situacao: 'suspensa', titulo: 'Peixes', uc: 'Parque', aap_numero: 'AAP', validade: '2027-08-31', numero: 'AAP-01', coleta: false } })
  await expect(page.locator('.status-badge')).toHaveText('Credencial suspensa'); await expect(page.locator('#conteudo')).toContainText('31/08/2027')
})
