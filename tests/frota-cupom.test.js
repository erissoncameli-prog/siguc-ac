// App Frota, menos digitação: QR do cupom, número do painel pela foto e postos usados há pouco. Página real, leitor real
// (js/leitor-foto.js) e fotos desenhadas na hora. A precisão em fotos de verdade foi medida à parte (docs/app-frota.md).
const { test, expect } = require('@playwright/test')
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const F = require('./fixtures/frota-servidor-falso')
const FOTO = require('./fixtures/leitor-fotos')
const C = require('../js/frota-cupom'), L = require('../js/leitor-foto')

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, actionTimeout: 8000 })
test.describe.configure({ timeout: 60000 })

const comDigito = c => { for (let d = 0; d < 10; d++) if (C.fcuChaveOk(c + d)) return c + d }
const agora = new Date(), aamm = String(agora.getFullYear()).slice(2) + String(agora.getMonth() + 1).padStart(2, '0')
const chave = (numero, mes = aamm, cnpj = '12345678000195') => comDigito(`12${mes}${cnpj}65001${String(numero).padStart(9, '0')}187654321`)
const qr = (k, resto = '|2|1|1|AB5E27CEC03B40FCA2F903FB6AC49F239DA2D17D') => `http://www.sefaznet.ac.gov.br/nfce/qrcode?p=${k}${resto}`

async function abrir(page, srv = F.criar(), { leitor = true } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  await F.instalar(page, srv)
  if (!leitor) await page.route('**/js/vendor/leitor/**', r => r.abort())
  await F.entrar(page)
  await page.locator('.fin-heroi').waitFor()
  if (leitor) expect(await page.evaluate(() => leitorFotoBaixar())).toBe(true)
  return { srv, erros }
}
const fotoCupom = (page, texto) => page.evaluate(FOTO.cupom, texto), fotoPainel = (page, total) => page.evaluate(FOTO.painel, total)
const mandar = (page, onde, dataUrl) => page.setInputFiles(onde, { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(dataUrl.split(',')[1], 'base64') })
const abastecer = page => page.getByRole('button', { name: 'Abastecer' }).click()
const numeros = async page => { await page.selectOption('#ab-veiculo', F.C1); await page.fill('#ab-medida', '48300'); await page.fill('#ab-litros', '40'); await page.fill('#ab-preco', '6,50') }
const foto = (page, nome) => process.env.FOTOS ? page.screenshot({ path: `${process.env.FOTOS}/${nome}.png` }) : null
const cupom = page => page.locator('#ab-lido-cupom'), lido = page => page.locator('#ab-lido-painel')

test('QR do cupom sem sinal: diz a nota, põe o posto pelo CNPJ e a nota sobe junto', async ({ page }) => {
  const srv = F.criar(); srv.postos = [{ nome: 'Posto Bandeirante', cnpj: '12345678000195' }]
  const { erros } = await abrir(page, srv)
  await page.evaluate(() => { _fmAjudaEm = 0; return fmPrepararAjuda() })
  await F.rede(page, srv, false)
  await abastecer(page)
  await mandar(page, '#ab-foto-cupom', await fotoCupom(page, qr(chave(10482))))
  await expect(cupom(page)).toContainText('Cupom lido, nota 10482')
  await expect(page.locator('#ab-posto')).toHaveValue('Posto Bandeirante')
  await expect(page.locator('#ab-foto-cupom-preview img')).toBeVisible()
  await expect(cupom(page).locator('.aviso')).toHaveCount(0)
  await numeros(page)
  await cupom(page).scrollIntoViewIfNeeded(); await foto(page, 'cupom')
  await page.locator('#btn-confirmar-abastecimento').click()
  await expect(page.locator('#modal-abastecimento')).toBeHidden()
  expect(srv.abastecimentos.length).toBe(0)
  await F.rede(page, srv, true)
  await expect.poll(() => srv.abastecimentos.length).toBe(1)
  expect(srv.abastecimentos[0]).toMatchObject({ cupom_chave: chave(10482), cupom_qr: qr(chave(10482)), posto_nome: 'Posto Bandeirante' })
  expect(erros).toEqual([])
})

test('cupom repetido é acusado e só entra se a pessoa confirmar', async ({ page }) => {
  const srv = F.criar(), k = chave(77)
  srv.abastecimentos.push({ id: 'x', uuid_cliente: 'x', status: 'validado', codigo: 'ABAST-2026-0009', motorista_id: 'm2', veiculo_id: F.C2, placa: 'NAB4C56', modelo: 'L200', data_hora: F.H(-26), cupom_chave: k })
  await abrir(page, srv)
  await abastecer(page)
  await mandar(page, '#ab-foto-cupom', await fotoCupom(page, qr(k, '|3|1')))
  await expect(cupom(page).locator('.aviso')).toContainText(/já foi registrado ontem às .*NAB4C56/)   // outro motorista: quem sabe é o servidor
  await numeros(page)
  await foto(page, 'repetido')
  await page.locator('#btn-confirmar-abastecimento').click()
  await page.getByRole('button', { name: 'Registrar mesmo assim' }).waitFor(); await foto(page, 'pergunta')
  await page.getByRole('dialog', { name: 'Cupom repetido' }).getByRole('button', { name: 'Voltar' }).click()
  await expect(page.locator('#modal-abastecimento')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Registrar mesmo assim' })).toHaveCount(0)
  expect(srv.abastecimentos.length).toBe(1)
  await page.locator('#btn-confirmar-abastecimento').click()
  await page.getByRole('button', { name: 'Registrar mesmo assim' }).click()
  await expect.poll(() => srv.abastecimentos.length).toBe(2)
})

test('repetido no próprio celular é acusado sem sinal; nota de outro mês também avisa', async ({ page }) => {
  const srv = F.criar(), k = chave(5, '2501')
  srv.abastecimentos.push({ id: 'x', uuid_cliente: 'x', status: 'pendente', codigo: 'A', motorista_id: 'm1', veiculo_id: F.C2, placa: 'NAB4C56', modelo: 'L200', data_hora: F.H(-50), cupom_chave: k })
  await abrir(page, srv)
  await F.rede(page, srv, false)
  await abastecer(page)
  await mandar(page, '#ab-foto-cupom', await fotoCupom(page, qr(k)))
  await expect(cupom(page).locator('.aviso')).toContainText('já foi registrado')
  await mandar(page, '#ab-foto-cupom', await fotoCupom(page, qr(chave(6, '2501'))))
  await expect(cupom(page).locator('.aviso')).toHaveText('Esta nota é de janeiro de 2025. Confira se é o cupom certo.')
})

test('foto sem QR não atrapalha: pede só o QR, de perto, e guarda a foto do cupom', async ({ page }) => {
  const { srv } = await abrir(page)
  await abastecer(page)
  await mandar(page, '#ab-foto-cupom', await fotoCupom(page, null))
  await expect(cupom(page)).toContainText('O QR da nota não apareceu nesta foto')
  const antes = await page.locator('#ab-foto-cupom-preview img').getAttribute('src')
  const [escolher] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'fotografe só o QR' }).click()])
  await escolher.setFiles({ name: 'q.jpg', mimeType: 'image/jpeg', buffer: Buffer.from((await fotoCupom(page, qr(chave(31)))).split(',')[1], 'base64') })
  await expect(cupom(page)).toContainText('nota 31')
  expect(await page.locator('#ab-foto-cupom-preview img').getAttribute('src')).toBe(antes)
  await page.locator('#modal-abastecimento .modal-close').click(); await abastecer(page)   // fechou sem registrar: a nota volta com o rascunho
  await expect(cupom(page)).toContainText('nota 31')
  await numeros(page); await page.locator('#btn-confirmar-abastecimento').click()
  await expect.poll(() => srv.abastecimentos[0]?.cupom_chave).toBe(chave(31))
})

test('foto do painel sugere o hodômetro, e o número só entra quando a pessoa toca', async ({ page }) => {
  const { erros } = await abrir(page)
  await page.evaluate(() => { _viagens = []; _viagensBase = { lista: [], salvo_em: null } })
  await abastecer(page)
  await mandar(page, '#ab-foto-hodometro', await fotoPainel(page, '048275'))
  await expect(page.locator('#ab-foto-hodometro-preview img')).toBeVisible()
  await expect(lido(page)).toBeEmpty()                       // sem veículo não há última leitura para comparar
  await page.selectOption('#ab-veiculo', F.C1)
  await expect(lido(page)).toContainText('Na foto: 48.275 km', { timeout: 25000 })
  await expect(page.locator('#ab-medida')).toHaveValue('')
  await foto(page, 'painel')
  await lido(page).getByRole('button', { name: 'Usar' }).click()
  await expect(page.locator('#ab-medida')).toHaveValue('48275')
  await expect(lido(page).locator('.fab-lido')).toHaveClass(/ok/)
  await page.selectOption('#ab-veiculo', F.C2)               // outro veículo: o número não serve para ele
  await expect(lido(page)).toContainText('Não deu para ler o número', { timeout: 25000 })
  expect(erros).toEqual([])
})

test('leitura que ainda andava quando a folha foi reaberta não aparece no registro seguinte', async ({ page }) => {
  await abrir(page)
  await abastecer(page)
  await page.selectOption('#ab-veiculo', F.C1)
  await mandar(page, '#ab-foto-hodometro', await fotoPainel(page, '048275'))
  await expect(lido(page)).toContainText('Lendo o painel')
  await page.evaluate(async () => { await _rascAbast.apagar(); fmEsconderFolha(document.getElementById('modal-abastecimento')); await abrirAbastecimento(null) })
  await expect.poll(() => page.evaluate(() => _lftEspera.size), { timeout: 25000 }).toBe(0)
  await page.waitForTimeout(300)
  await expect(lido(page)).toBeEmpty()
})

test('na saída, o número do painel também vem da câmera', async ({ page }) => {
  const { srv, erros } = await abrir(page, F.criar({ itens: 0 }))
  await page.getByRole('button', { name: 'Iniciar viagem' }).click()
  const et = page.locator('#fm-etapas'), botao = et.getByRole('button', { name: 'Ler pela câmera' })
  expect((await botao.boundingBox()).height).toBeGreaterThanOrEqual(44)
  const img = await fotoPainel(page, '48231')
  const [escolher] = await Promise.all([page.waitForEvent('filechooser'), botao.click()])
  await escolher.setFiles({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(img.split(',')[1], 'base64') })
  await expect(et.locator('.fet-foto')).toContainText('Na foto: 48.231 km', { timeout: 25000 })
  await expect(et.locator('output')).toHaveText('—')
  await foto(page, 'saida')
  await expect(et.getByRole('button', { name: 'Usar' })).toHaveCSS('color', 'rgb(255, 255, 255)')   // .fet button herdava a cor do texto
  await et.getByRole('button', { name: 'Usar' }).click()
  await expect(et.locator('output')).toHaveText('48.231')
  await et.getByRole('button', { name: '1/2', exact: true }).click()
  await et.locator('.fet-pe .fca-pri').click()
  await expect(et).toContainText('48.231 km')
  expect(srv.registros()).toEqual([]); expect(erros).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('sem o leitor no celular, tudo continua como antes', async ({ page }) => {
  const { srv, erros } = await abrir(page, F.criar({ itens: 0 }), { leitor: false })
  await abastecer(page)
  await mandar(page, '#ab-foto-cupom', await fotoCupom(page, qr(chave(1))))
  await expect(page.locator('#ab-foto-cupom-preview img')).toBeVisible()
  await expect(cupom(page)).toBeEmpty()
  await numeros(page); await page.locator('#btn-confirmar-abastecimento').click()
  await expect.poll(() => srv.abastecimentos.length).toBe(1)
  await page.getByRole('button', { name: 'Iniciar viagem' }).click()
  await expect(page.locator('#fm-etapas .fet-tec')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ler pela câmera' })).toHaveCount(0)
  expect(erros).toEqual([])
})

test('postos usados há pouco: os meus primeiro, um toque escolhe e outro desfaz', async ({ page }) => {
  const srv = F.criar(); srv.postos = [{ nome: 'POSTO RIO BRANCO', cnpj: null }, { nome: 'Posto Xapuri', cnpj: null }]
  srv.abastecimentos.push({ id: 'x', uuid_cliente: 'x', status: 'validado', motorista_id: 'm1', veiculo_id: F.C2, placa: 'N', modelo: 'L', data_hora: F.H(-90), posto_nome: 'Posto Rio Branco' })
  await abrir(page, srv)
  await page.evaluate(() => { _fmAjudaEm = 0; return fmPrepararAjuda() })
  await abastecer(page)
  const b = page.locator('#ab-postos button')
  await expect(b).toHaveText(['Posto Rio Branco', 'Posto Xapuri'])
  expect((await b.first().boundingBox()).height).toBeGreaterThanOrEqual(44)
  await b.nth(1).click()
  await expect(page.locator('#ab-posto')).toHaveValue('Posto Xapuri')
  await expect(b.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await foto(page, 'postos')
  await b.nth(1).click()
  await expect(page.locator('#ab-posto')).toHaveValue('')
})

// ── Mesa ──
test('mesa: selo de cupom repetido, nota no detalhe e pergunta antes de pagar duas vezes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 })
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(F.BASE).origin ? r.continue() : r.abort())
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'supabase-falso.js') })
  const k = chave(10482), base = { status: 'pendente', modelo: 'Hilux', placa: 'QLX1A23', motorista_nome: 'João', data_hora: agora.toISOString(), litros: 40, litros_final: 40, valor_total: 260, valor_final: 260, preco_litro: 6.5, medida_no_abastecimento: 48300 }
  await page.addInitScript(linhas => {
    localStorage.setItem('siguc_tema', 'claro'); window.__rpc = []
    const orig = window.supabase.createClient, TAB = { vw_frota_abastecimentos_detalhe: linhas, frota_contratos_combustivel: [{ id: 'c1', numero: '10/2026', fornecedor: 'Posto X' }] }
    window.supabase.createClient = (...a) => new Proxy(orig(...a), { get: (t, p) => p === 'from' ? n => {
      if (!TAB[n]) return t.from(n)
      const q = { then: (ok, er) => Promise.resolve({ data: TAB[n], error: null }).then(ok, er) }; for (const m of ['select', 'eq', 'order', 'limit']) q[m] = () => q; return q
    } : p === 'rpc' ? (f, x) => { window.__rpc.push([f, x]); return t.rpc(f, x) } : t[p] })
  }, [{ ...base, id: 'a1', codigo: 'ABAST-2026-0002', cupom_chave: k, cupom_qr: qr(k), cupom_repetido: 'ABAST-2026-0001, NAB4C56' }, { ...base, id: 'a2', codigo: 'ABAST-2026-0003', cupom_chave: null }])
  await page.goto(`${F.BASE}/pages/frota-abastecimentos.html`)
  const linha = page.locator('#tbody tr', { hasText: 'ABAST-2026-0002' })
  await expect(linha).toContainText('Cupom repetido')
  await expect(page.locator('#tbody tr', { hasText: 'ABAST-2026-0003' })).not.toContainText('Cupom repetido')
  await linha.getByRole('button', { name: 'Ver' }).click()
  await expect(page.locator('#det-corpo')).toContainText('10482, série 1')
  await expect(page.locator('#det-corpo')).toContainText('a mesma nota está em ABAST-2026-0001, NAB4C56')
  await expect(page.getByRole('link', { name: 'Abrir a nota na Sefaz' })).toHaveAttribute('href', qr(k).replace(/\|/g, '|'))
  await foto(page, 'mesa')
  await page.keyboard.press('Escape')
  const validou = () => page.evaluate(() => window.__rpc.filter(c => c[0] === 'frota_validar_abastecimento').map(c => c[1].p_id))
  await linha.getByRole('button', { name: 'Validar' }).click()
  await page.selectOption('#vl-contrato', 'c1'); await page.locator('#btn-confirmar-validar').click()
  await page.getByRole('button', { name: 'Cancelar' }).last().click()
  expect(await validou()).toEqual([])
  await page.locator('#btn-confirmar-validar').click()
  await page.getByRole('button', { name: 'Validar mesmo assim' }).click()
  await expect.poll(validou).toEqual(['a1'])
  await page.fill('#busca', 'nota 10482')
  await expect(page.locator('#tbody tr')).toHaveCount(1)
})

// ── Regras, sem navegador ──
test('chave da nota: dígito conferido, CNPJ com letras, QR das duas versões e código de barras', () => {
  expect(C.fcuChaveOk('35080599999090910270550010000000015180051273')).toBe(true)   // exemplo da documentação da NF-e
  expect(C.fcuChaveOk('35080599999090910270550010000000015180051274')).toBe(false)
  const k = chave(9, aamm, '12ABC34501DE35')
  expect(C.fcuLer(qr(k, '|3|1'))).toMatchObject({ chave: k, numero: 9, serie: 1, cnpj: '12ABC34501DE35', total: null })
  expect(C.fcuLer(qr(k, '|3|1|24|312.90|1|12345678909|ASSINATURA==')).total).toBe(312.9)   // emitida sem internet
  expect(C.fcuLer(qr(k, '|2|1|24|260.00|6469676573|1|HASH')).total).toBe(260)
  expect(C.fcuLer(k)).toMatchObject({ chave: k, qr: null })
  expect(C.fcuLer('https://exemplo.com/promocao')).toBe(null)
  expect(C.fcuLinkSefaz(qr(k))).toContain('sefaznet.ac.gov.br')
  expect(C.fcuLinkSefaz(`http://sefaz.gov.br.golpe.com/?p=${k}`)).toBe(null)
  expect(C.fcuLinkSefaz('javascript:alert(1)//.gov.br')).toBe(null)
  expect(C.fcuOutroMes({ ano: 2026, mes: 11 }, '2026-12-01T10:00:00')).toBe(false)   // nota de ontem, na virada do mês
  expect(C.fcuOutroMes({ ano: 2026, mes: 11 }, '2026-12-05T10:00:00')).toBe(true)
})

test('qual número do painel é o hodômetro: o que continua a última leitura, e na dúvida nenhum', () => {
  const t = (...x) => x.map(texto => ({ texto, certeza: 0.9, caixa: {} })), v = (...a) => L.lftEscolher(...a)?.valor ?? null
  expect(v(t('km/h', '120', '100120', '1758', '13286'), 13000)).toBe(13286)
  expect(v(t('74000.0mi'), 73500)).toBe(74000)
  expect(v(t('287889'), 28700)).toBe(28788)            // última roda é o décimo
  expect(v(t('1328.6'), 13000)).toBe(13286)            // ponto que era sujeira
  expect(v(t('100120'), 99900)).toBe(null)             // marcas do velocímetro
  expect(v(t('48275', '48290'), 48210)).toBe(null)     // dois que servem
  expect(v(t('48209'), 48210)).toBe(null)
  expect(v(t('48275'), 0)).toBe(null)                  // sem última leitura não arrisca
  expect(v(t('1234.5'), 1230, 'horimetro')).toBe(1234.5)
  expect(v([{ texto: '48275', certeza: 0.4, caixa: {} }], 48210)).toBe(null)
})

test('arquivos do leitor: impressão digital certa, liberados para o app e guardados para uso sem sinal', () => {
  const raiz = path.join(__dirname, '..'), ler = p => fs.readFileSync(path.join(raiz, p), 'utf8'), js = ler('js/leitor-foto.js')
  const pares = [...js.matchAll(/\['([\w.-]+\.gz)', '([0-9a-f]{64})'\]/g)]
  expect(pares.length).toBe(4)
  pares.forEach(([, f, h]) => expect(crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz, 'js/vendor/leitor', f))).digest('hex'), f).toBe(h))
  expect(fs.readdirSync(path.join(raiz, 'js/vendor/leitor')).sort()).toEqual(pares.map(p => p[1]).sort())
  const cab = JSON.parse(ler('vercel.json')).headers.find(h => h.source === '/js/vendor/leitor/(.*)').headers
  expect(cab).toContainEqual({ key: 'Access-Control-Allow-Origin', value: '*' })
  for (const f of ['zxing-3.1.9.reader.js', 'ort-1.18.0.wasm-core.min.js']) { expect(js).toContain(f); expect(ler('pwa/sw.js')).toContain(`/js/vendor/${f}`); expect(ler('app-frota/scripts/build-www.mjs')).toContain(f) }
})
