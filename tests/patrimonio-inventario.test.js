// Patrimônio, etapa 5 (migration 473): inventário. Conferir com a câmera, sem sinal, assinar, regularizar, e a aba do Controle de bens.
// Dados inventados, feitos pelas funções do banco (chave `inventario` de tests/fixtures/patrimonio.json): Tiago preside; 6 está no nome dele; 7 e 12 faltam; 15 já tinha baixa.
// As regras do banco têm teste próprio: supabase/tests/patrimonio/local/50_inventario.sql. PATRIMONIO_SAIDA=<pasta> guarda o PDF.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const { abrir, pedidos, DADOS, BEM } = require('./fixtures/patrimonio.js')
const aparencia = require('./fixtures/aparencia.js')
const P = require('../js/patrimonio.js')
Object.assign(global, P, { imtDataHora: s => s })
const I = require('../js/patrimonio-inventario.js')
const INV = DADOS.inventario, FOTO = 'tests/fixtures/agua-teste.jpg', cod = n => 'SEMA-' + String(n).padStart(6, '0')
const DEP = INV.aberto_tecnico.locais.find(l => l.nome === 'Depósito da sede').id, GAR = INV.aberto_tecnico.locais.find(l => l.nome === 'Garagem').id, ID = INV.aberto_tecnico.id
const UUID = /^[0-9a-f-]{36}$/
const conferir = (page, o = {}) => abrir(page, 'patrimonio-inventario', { quem: 'tecnico', inv: 'aberto', largura: 390, altura: 844, ...o })
const estou = (page, id = DEP) => page.selectOption('#pcf-onde', id)
const digita = async (page, t) => { await page.fill('#pcf-num', t); await page.press('#pcf-num', 'Enter') }
const leituras = async page => (await pedidos(page, 'pat_inventario_conferir')).flatMap(r => r.args.p)
const salvar = page => page.locator('.imt-janela [data-ok]').last().click()
const senha = async (page, s = 'senha-certa') => { await page.fill('#reaut-senha', s); await page.click('#reaut-btn-confirmar') }
const avisou = (page, t) => expect(page.getByText(t).last()).toBeVisible()
const semRede = (page, sim) => page.evaluate(s => { for (const f of ['pat_inventario_conferir', 'pat_inventario_achado']) if (s) window.__ERROS[f] = 'TypeError: Failed to fetch'; else delete window.__ERROS[f] }, sim)
// Uma câmera que mostra o QR do texto que a página puser em window.__QR
const camera = page => page.evaluate(() => {
  const cv = document.createElement('canvas'); cv.width = 960; cv.height = 720
  const cx = cv.getContext('2d')
  setInterval(() => {
    cx.fillStyle = '#ddd'; cx.fillRect(0, 0, 960, 720)
    if (!window.__QR) return
    const q = qrcode(0, 'M'); q.addData(window.__QR); q.make()
    const n = q.getModuleCount(), m = Math.floor(420 / n), x0 = 480 - n * m / 2, y0 = 360 - n * m / 2
    cx.fillStyle = '#fff'; cx.fillRect(x0 - 30, y0 - 30, n * m + 60, n * m + 60); cx.fillStyle = '#111'
    for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (q.isDark(l, c)) cx.fillRect(x0 + c * m, y0 + l * m, m, m)
  }, 60)
  delete window.BarcodeDetector
  window.__FAIXA = cv.captureStream(20)
  navigator.mediaDevices.getUserMedia = async () => window.__FAIXA
})
const mostra = (page, n) => page.evaluate(t => { window.__QR = t }, n && `https://exemplo.invalid/pages/patrimonio.html?bem=${cod(n)}`)

test.describe('regras (sem tela)', () => {
  const d = INV.concluido_gestora, item = (n, l = d) => l.itens.find(x => x.codigo === cod(n))
  test('cada bem cai na parte certa, e em mais de uma quando é o caso', () => {
    const onde = Object.fromEntries(I.pinPartes(d).map(p => [p.id, p.itens.map(x => Number(x.codigo.slice(5)))]))
    expect(onde).toEqual({ nao: [7], apareceu: [11], baixa: [15], pessoa: [1], etiqueta: [1], acesso: [12], mudou: [5], fora: [15], sabe: [8, 9, 13, 14] })
    expect(I.pinIguais(d).map(x => Number(x.codigo.slice(5)))).toEqual([2, 3, 4, 6, 16]); expect(I.pinDif(item(1))).toEqual(['pessoa', 'etiqueta']); expect(I.pinDif(item(5))).toEqual(['lugar', 'estado'])
  })
  test('o que já se sabe onde está não conta como falta', () => {
    expect(I.pinConta(INV.aberto_tecnico.itens)).toEqual({ falta: 6, feito: 4, fora: 1, sabe: 4, total: 14 })
  })
  test('o ponto some da conta quando a ficha é resolvida', () => {
    expect(I.pinAbertas(d)).toBe(6)
    const m = structuredClone(d); item(7, m).oc_aberta = undefined; item(1, m).agora_com = 'outra'; m.achados_sem_ficha[0].codigo = 'SEMA-000099'; m.achados_sem_ficha[0].bem = 'x'; m.achados_sem_ficha[1].fora = 'De um servidor'
    expect(I.pinAbertas(m)).toBe(2)
    item(7, m).oc_aberta = 'extravio'; item(7, m).situacao = 'baixado'; expect(I.pinAbertas(m)).toBe(2)   // foi até a baixa: resolvido
  })
  test('a leitura do aparelho aparece por cima, mas não passa por cima de outra mais nova', () => {
    const a = INV.aberto_tecnico, f = (n, em, mais = {}) => ({ codigo: cod(n), dados: { resultado: 'achado', local_id: GAR, condicao: 'ruim', em, ...mais } })
    const l = I.pinProjetar(a, [f(7, '2026-12-16T10:00:00-05:00'), f(4, '2026-12-01T10:00:00-05:00'), f(99, '2026-12-16T10:00:00-05:00'), { ...f(12, '2026-12-16T10:00:00-05:00'), erro: 'Motivo' }], 'Eu'), v = n => l.find(x => x.codigo === cod(n))
    expect([v(7).achado_nome, v(7).por, v(7).enviando]).toEqual(['Garagem', 'Eu', true]); expect(v(4).achado_nome).toBe('Depósito da sede'); expect(v(99)).toMatchObject({ esperado: false, desconhecido: true }); expect([v(12).erro, v(12).resultado]).toEqual(['Motivo', undefined])
  })
  test('o que cada QR lido faz', () => {
    const m = new Map(INV.aberto_tecnico.itens.map(x => [x.codigo, x])), t = x => I.pinLeitura(x, m, INV.aberto_tecnico.eu).tipo
    expect(['https://x/pages/patrimonio.html?bem=SEMA-000007', 'sema-7', cod(4), cod(6), cod(99), 'https://x/pages/chamado-qr.html?e=a1b2c3d4e5f6', 'COL-2026-0042'].map(t)).toEqual(['ler', 'ler', 'ja', 'seu', 'ler', 'outro', 'outro'])
  })
})

test.describe('conferir', () => {
  test('a câmera lê um atrás do outro, sem tocar em nada, e desliga ao pedir', async ({ page }) => {
    await conferir(page); await camera(page)
    await page.click('#pcf-ligar'); await avisou(page, 'Escolha antes onde você está.'); await expect(page.locator('#pcf-cam')).toBeHidden()
    await estou(page); await mostra(page, 7); await page.click('#pcf-ligar'); await expect(page.locator('#pcf-cam')).toBeVisible()
    await expect(page.locator('#pcf-ultimo')).toContainText('Cadeira giratória'); await expect(page.locator('#pcf-ligar')).toHaveText('Desligar a câmera')
    await page.waitForTimeout(600); await mostra(page, 12); await expect(page.locator('#pcf-ultimo')).toContainText('Projetor')
    await mostra(page, 6); await expect(page.locator('#pcf-ultimo')).toContainText('Este bem está no seu nome')
    await mostra(page, null); await expect.poll(async () => (await leituras(page)).map(l => [l.codigo, l.resultado, l.local_id, l.modo])).toEqual([[cod(7), 'achado', DEP, 'qr'], [cod(12), 'achado', DEP, 'qr']])   // o mesmo QR parado na frente conta uma vez
    await page.click('#pcf-ligar'); expect(await page.evaluate(() => window.__FAIXA.getTracks()[0].readyState)).toBe('ended'); await expect(page.locator('#pcf-cam')).toBeHidden()
  })
  test('câmera negada: diz o motivo e o número digitado continua valendo', async ({ page }) => {
    await conferir(page); await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw Object.assign(new Error(), { name: 'NotAllowedError' }) } })
    await estou(page); await page.click('#pcf-ligar'); await avisou(page, /Permissão de câmera negada/); await digita(page, '7'); await expect(page.locator('#pcf-ultimo')).toContainText('Cadeira giratória')
  })
  test('ajustar o estado manda a leitura inteira de novo; desfazer também', async ({ page }) => {
    await conferir(page); await estou(page, GAR); await digita(page, 'SEMA-000016')
    await expect(page.locator('#pcf-ultimo')).toContainText('Em Garagem (no cadastro: Depósito da sede)'); await expect(page.locator('#pcf-topo')).toContainText('9 de 14')
    await page.click('[data-pcf="estado"][data-v="ruim"]'); await expect(page.locator('[data-pcf="estado"][data-v="ruim"]')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await leituras(page)).pop()).toMatchObject({ codigo: cod(16), resultado: 'achado', local_id: GAR, condicao: 'ruim', modo: 'digitado' })
    await page.click('[data-pcf="desfazer"]'); await expect(page.locator('#pcf-topo')).toContainText('8 de 14'); await expect.poll(async () => (await leituras(page)).pop()).toMatchObject({ codigo: cod(16), resultado: null })
  })
  test('já conferido por outra pessoa não é mandado de novo; QR estranho e bem fora da lista', async ({ page }) => {
    await conferir(page); await estou(page); await digita(page, '1'); await expect(page.locator('#pcf-ultimo')).toContainText('Já conferido por Bia Castro'); await expect(page.locator('[data-pcf="estado"]')).toHaveCount(0); await digita(page, 'COL-2026-0042'); await expect(page.locator('#pcf-ultimo')).toContainText('não é de um bem do Patrimônio')
    await digita(page, '10'); await expect(page.locator('#pcf-ultimo')).toContainText('Fora da lista'); await expect.poll(async () => (await leituras(page)).map(l => l.codigo)).toEqual([cod(10)])
    await page.click('[data-pcf="parte"][data-v="fora"]'); await expect(page.locator('#pcf-itens')).toContainText(BEM(10).descricao)   // o nome vem do banco depois do envio
  })
  test('sem sinal: continua lendo, guarda no aparelho e envia quando volta, mesmo tendo fechado a página', async ({ page }) => {
    await conferir(page); await semRede(page, true); await estou(page); await digita(page, '7'); await digita(page, '12')
    await expect(page.locator('#pcf-aviso')).toContainText('Sem sinal. Continue lendo: 2 leituras estão guardadas neste aparelho'); await expect(page.locator('#pcf-topo')).toContainText('10 de 14')
    await page.reload(); await expect(page.locator('#pcf-topo')).toContainText('10 de 14'); await expect(page.locator('#pcf-onde')).toHaveValue(DEP)
    await expect.poll(async () => (await leituras(page)).map(l => l.codigo).sort()).toEqual([cod(7), cod(12)]); await expect(page.locator('#pcf-aviso')).toBeEmpty()
    await page.reload(); await page.waitForTimeout(500); expect(await leituras(page)).toHaveLength(0)   // entrou: não fica guardado
  })
  test('a leitura de uma pessoa não aparece para outra no mesmo celular', async ({ page }) => {
    await conferir(page); await semRede(page, true); await estou(page); await digita(page, '7'); await expect(page.locator('#pcf-aviso')).toContainText('1 leitura está guardada')
    await page.addInitScript(() => { const f = window.setInterval; window.setInterval = f })   // só para reabrir com outra pessoa
    const outra = await page.context().newPage(); await abrir(outra, 'patrimonio-inventario', { quem: 'tecnico', inv: 'aberto', mudar: D => { D.inventario.aberto_tecnico.eu = '00000000-0000-0000-0000-000000000006' } })
    await expect(outra.locator('#pcf-topo')).toContainText('8 de 14'); await outra.waitForTimeout(400); expect(await leituras(outra)).toHaveLength(0)
  })
  test('recusada pelo banco: diz qual e por quê, sem segurar as outras', async ({ page }) => {
    await conferir(page, { mudar: D => { D.recusas = { [cod(7)]: 'Diga em que lugar ele está.' } } }); await estou(page); await digita(page, '7'); await digita(page, '12')
    await expect(page.locator('#pcf-aviso')).toContainText(`1 leitura não entrou:${''}`); await expect(page.locator('#pcf-aviso')).toContainText(`${cod(7)}: Diga em que lugar ele está.`); await expect(page.locator('#pcf-topo')).toContainText('9 de 14')
    await page.click('[data-pcf="tirar-erro"]'); await expect(page.locator('#pcf-aviso')).toBeEmpty()
  })
  test('foi para assinatura enquanto alguém lia: as leituras ficam no aparelho, com o motivo', async ({ page }) => {
    await conferir(page, { erros: { pat_inventario_conferir: 'patrimonio: O INV-0001 já foi para assinatura. Para mudar, peça a quem preside para reabrir.' } }); await estou(page); await digita(page, '7')
    await expect(page.locator('#pcf-aviso')).toContainText('1 leitura está guardada neste aparelho e não entrou. O INV-0001 já foi para assinatura')
    await page.click('[data-pcf="descartar"]'); await page.locator('.modal-overlay').getByRole('button', { name: 'Descartar' }).click(); await expect(page.locator('#pcf-aviso')).toBeEmpty(); await expect(page.locator('#pcf-topo')).toContainText('8 de 14')
  })
  test('pela lista: não encontrado, sem acesso com motivo, com outra pessoa e sem etiqueta', async ({ page }) => {
    await conferir(page); await page.click(`[data-pcf="item"][data-v="${cod(6)}"]`); await avisou(page, /está no seu nome/); await expect(page.locator('.imt-janela')).toHaveCount(0)
    await page.click(`[data-pcf="item"][data-v="${cod(7)}"]`); await page.selectOption('#pci-resultado', 'sem_acesso'); await expect(page.locator('#pci-local_id')).toBeHidden(); await salvar(page); await avisou(page, 'Diga por que não deu para conferir.')
    await page.selectOption('#pci-resultado', 'nao_achado'); await salvar(page); await page.click(`[data-pcf="item"][data-v="${cod(12)}"]`)
    await page.selectOption('#pci-local_id', GAR); await page.fill('#pci-com_outra', 'Vigia da tarde'); await page.check('#pci-sem_etiqueta'); await salvar(page)
    await expect.poll(async () => (await leituras(page)).map(l => [l.codigo, l.resultado, l.local_id, l.com_outra, l.sem_etiqueta, l.modo])).toEqual([[cod(7), 'nao_achado', null, null, false, 'lista'], [cod(12), 'achado', GAR, 'Vigia da tarde', true, 'lista']])
    await page.click('[data-pcf="parte"][data-v="feito"]'); await expect(page.locator(`[data-v="${cod(7)}"]`)).toContainText('Não encontrado')
  })
  test('responder pelos que faltam deixa de fora o que está no próprio nome', async ({ page }) => {
    await conferir(page); await page.click('[data-pcf="faltaram"]'); await expect(page.locator('.imt-janela')).toContainText('Responder por 5 bens'); await expect(page.locator('.imt-janela')).toContainText('1 bem está no seu nome'); await page.selectOption('#pcx-resultado', 'nao_achado'); await salvar(page)
    await expect.poll(async () => (await leituras(page)).map(l => l.resultado)).toEqual(Array(5).fill('nao_achado')); await expect(page.locator('#pcf-topo')).toContainText('13 de 14'); await expect(page.locator('[data-pcf="enviar"]')).toHaveCount(0)
  })
  test('bem sem ficha: vai com foto, e sem sinal espera', async ({ page }) => {
    await conferir(page); await estou(page, GAR); await semRede(page, true); await page.click('[data-pcf="sem-ficha"]'); await page.fill('#pcs-descricao', 'Escada de alumínio'); await page.setInputFiles('[data-pav="foto"] input', FOTO); await salvar(page)
    await expect(page.locator('#pcf-itens')).toContainText('Escada de alumínio'); await expect(page.locator('#pcf-itens')).toContainText('guardado no aparelho'); await semRede(page, false); await page.evaluate(() => dispatchEvent(new Event('online')))
    await expect(page.locator('#pcf-itens')).not.toContainText('guardado no aparelho')
    const [a] = (await pedidos(page, 'pat_inventario_achado')).slice(-1); expect(a.args.p).toMatchObject({ descricao: 'Escada de alumínio', local_id: GAR, foto: expect.stringMatching(new RegExp(`^${ID}/[0-9a-f-]{36}\\.(webp|jpg)$`)) }); expect((await pedidos(page, 'storage.upload')).length).toBe(1)   // a foto não vai duas vezes
  })
  test('lugar que não está na lista é criado na hora', async ({ page }) => {
    await conferir(page); await page.selectOption('#pcf-onde', '__novo'); await page.fill('#pcn-nome', 'Almoxarifado'); await salvar(page); await expect(page.locator('#pcf-onde')).toHaveValue('lugar-novo'); expect((await pedidos(page, 'pat_inventario_lugar'))[0].args).toEqual({ p_inv: ID, p_nome: 'Almoxarifado' })
  })
})

test.describe('assinar e acompanhar', () => {
  test('só com tudo respondido aparece o botão de mandar, que pergunta antes', async ({ page }) => {
    await conferir(page, { mudar: D => { for (const x of D.inventario.aberto_tecnico.itens) if (!x.resultado && !x.ausente) Object.assign(x, { resultado: 'nao_achado', por: 'Bia Castro', em: '2026-12-15T10:00:00-05:00' }) } })
    await expect(page.locator('.imt-btn-ouro').filter({ visible: true })).toHaveText(['Mandar para assinatura']); await page.click('[data-pcf="enviar"]'); const j = page.locator('.modal-overlay'); await expect(j).toContainText('6 bens não encontrados viram ocorrência')
    await j.getByRole('button', { name: 'Mandar para assinatura' }).click(); expect((await pedidos(page, 'pat_inventario_enviar'))[0].args).toEqual({ p_inv: ID })
  })
  test('assina com a senha o que leu; senha errada não assina', async ({ page }) => {
    await conferir(page, { inv: 'assinatura' }); await expect(page.locator('#pcf-ligar')).toHaveCount(0); await expect(page.locator('#pcf-topo')).toContainText('Falta assinar: Tiago Melo, Dora da DAF.')
    await page.click('[data-pcf="assinar"]'); await senha(page, 'errada'); await page.waitForTimeout(300); expect(await pedidos(page, 'pat_inventario_assinar')).toHaveLength(0)
    await senha(page); await expect.poll(async () => (await pedidos(page, 'pat_inventario_assinar'))[0]?.args).toEqual({ p_inv: ID, p_hash: INV.assinatura_tecnico.hash })
  })
  test('quem não está na comissão acompanha sem conferir; o gestor muda, reabre e cancela', async ({ page }) => {
    await abrir(page, 'patrimonio-inventario', { inv: 'aberto' }); await expect(page.locator('#pcf-ligar, button.pcf-item')).toHaveCount(0); await expect(page.locator('#pcf-itens')).toContainText('Projetor')
    await page.click('.pcf-mais summary'); await page.click('[data-pcf="editar"]'); await expect(page.locator('#pi-preside')).toHaveValue(INV.aberto_gestora.comissao[0].id); await page.selectOption('#pi-segunda', INV.aberto_gestora.comissao[0].id); await salvar(page); await avisou(page, /duas vezes na comissão/)
    await page.selectOption('#pi-segunda', INV.aberto_gestora.comissao[1].id); await page.selectOption('#pi-terceira', ''); await page.fill('#pi-prazo', '2027-01-10'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_inventario_editar'))[0]?.args.p).toEqual({ titulo: 'Inventário anual de 2026', prazo: '2027-01-10', ato: 'Portaria Exemplo nº 1/2026', comissao: INV.aberto_gestora.comissao.slice(0, 2).map(c => c.id) })
    await page.click('[data-pcf="cancelar"]'); await page.fill('#pcm-motivo', 'Aberto no setor errado'); await salvar(page); expect((await pedidos(page, 'pat_inventario_cancelar'))[0].args).toEqual({ p_inv: ID, p_motivo: 'Aberto no setor errado' })
  })
  test('concluído: o que falta regularizar, com o caminho de cada um', async ({ page }) => {
    await abrir(page, 'patrimonio-inventario', { inv: 'concluido' }); const r = page.locator('#pcf-resultado'); await expect(r).toContainText('Para regularizar (6)'); await expect(r).toContainText('OC-0006')
    expect(await r.locator('.pcf-mini').first().evaluate(m => Math.round(m.nextElementSibling.getBoundingClientRect().left - m.getBoundingClientRect().right))).toBeLessThan(20)   // o nome fica ao lado da foto
    await expect(r.locator(`a[href="patrimonio.html?item=${BEM(7).id}"]`)).toBeVisible(); await expect(r.locator('a[href^="patrimonio.html?achado="]').first()).toHaveAttribute('href', new RegExp(`&inv=${ID}$`))
    await r.locator('[data-pcf="tem-ficha"]').first().click(); await page.fill('#pcr-codigo', 'cadeira'); await salvar(page); await avisou(page, 'Escreva o número como na etiqueta.'); await page.fill('#pcr-codigo', '4'); await salvar(page)
    await r.locator('[data-pcf="nao-e"]').last().click(); await page.fill('#pcr-fora', 'É de um servidor'); await salvar(page)
    expect((await pedidos(page, 'pat_inventario_achado_resolver')).map(x => [x.args.p_codigo, x.args.p_fora])).toEqual([[cod(4), null], [null, 'É de um servidor']])
  })
  test('quem é da comissão, e não é gestor, lê o resultado sem os botões do gestor', async ({ page }) => {
    await conferir(page, { inv: 'concluido' }); await expect(page.locator('#pcf-resultado a, #pcf-resultado [data-pcf]')).toHaveCount(0); await expect(page.locator('#pcf-resultado')).toContainText('Cafeteira')
  })
  test('resultado mexido depois da assinatura é denunciado', async ({ page }) => {
    await abrir(page, 'patrimonio-inventario', { inv: 'concluido', mudar: D => { D.inventario.concluido_gestora.integro = false } }); await expect(page.locator('#pcf-topo')).toContainText('não confere com o que foi assinado')
  })
  test('fora do acesso: diz e leva a Meus bens', async ({ page }) => { await abrir(page, 'patrimonio-inventario', { quem: 'tecnico', busca: '?inv=x' }); await expect(page.locator('#pcf')).toContainText('você não está na comissão dele') })
})

test.describe('Controle de bens, Meus bens e arquivos', () => {
  test('abrir: o que entra, a comissão e o que vai para o banco', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?ver=inventarios' }); await expect(page.locator('#pat-inventarios')).toContainText('Nenhum inventário ainda'); await page.click('[data-pat="inventario"]')
    await page.selectOption('#pi-escopo', 'local'); await salvar(page); await avisou(page, 'Falta preencher: Lugares.'); await page.locator('#pi-local').getByText('Depósito da sede (10)').click()
    const p = DADOS.pessoas.map(x => x.id); await page.selectOption('#pi-preside', p[1]); await salvar(page); await avisou(page, 'Falta preencher: Segunda pessoa.'); await page.selectOption('#pi-segunda', p[1]); await salvar(page); await avisou(page, /duas vezes na comissão/); await page.selectOption('#pi-segunda', p[0]); await page.fill('#pi-ato', 'Portaria 9'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_inventario_abrir'))[0]?.args.p).toEqual({ id: expect.stringMatching(UUID), titulo: 'Inventário de 2026', escopo: 'local', alvos: [DEP], prazo: '2027-01-15', ato: 'Portaria 9', comissao: [p[1], p[0]], avisar: true })
  })
  test('a aba mostra o andamento e leva à tela; quem só vê o próprio setor não tem a aba', async ({ page }) => {
    await abrir(page, 'patrimonio', { inv: 'aberto', busca: '?ver=inventarios' }); await expect(page.locator('.pin-cartao')).toContainText('8 de 14 bens com resposta'); await expect(page.locator('#pat-n-inventarios')).toHaveText('1'); await expect(page.locator('.pin-cartao a')).toHaveAttribute('href', `patrimonio-inventario.html?inv=${ID}`)
    await abrir(page, 'patrimonio', { quem: 'tecnico' }); await expect(page.locator('[data-modo="inventarios"]')).toHaveCount(0)
  })
  test('o filtro Inventário só existe depois do primeiro, e separa quem nunca foi conferido', async ({ page }) => {
    await abrir(page, 'patrimonio'); expect(await page.evaluate(() => 'inventario' in PAT.tela.def.campos).catch(() => false)).toBe(false)
    const campos = P.patDef(() => '2026-12-16', true).campos.inventario; expect(['2026-01-10', '2025-12-15', null].map(d => campos.valor({ conferido_em: d }))).toEqual(['ano', 'antigo', 'nunca']); expect('inventario' in P.patDef(() => '2026-12-16').campos).toBe(false)
  })
  test('cadastrar o que a comissão achou: já vem preenchido, com a foto, e o banco sabe de onde veio', async ({ page }) => {
    const a = INV.concluido_gestora.achados_sem_ficha[0]; await abrir(page, 'patrimonio', { inv: 'concluido', busca: `?achado=${a.id}&inv=${ID}` })
    await expect(page.locator('#pl-descricao-0')).toHaveValue('Ventilador de coluna cinza'); await expect(page.locator('#pe-local')).toHaveValue('Garagem'); await expect(page.locator('#pe-lida')).toContainText('Achado no inventário INV-0001, em Garagem. Plaqueta antiga nº 88.'); await expect(page.locator('[data-pl="0"] figure img')).toBeVisible()
    await page.selectOption('#pl-categoria-0', 'maquinas'); await page.fill('#pl-valor-0', '80'); await page.fill('#pe-chegada', '2026-01-10'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_entrada'))[0]?.args.p).toMatchObject({ origem: 'sema', linhas: [{ descricao: 'Ventilador de coluna cinza', quantidade: 1, achado: a.id }] })
  })
  test('Meus bens leva a conferir e, depois, a assinar', async ({ page }) => {
    await abrir(page, 'meus-bens', { quem: 'tecnico', inv: 'aberto' }); await expect(page.locator('.pin-cartao a')).toHaveText('Conferir'); await abrir(page, 'meus-bens', { quem: 'tecnico', inv: 'assinatura' }); await expect(page.locator('.pin-cartao a')).toHaveText('Ler e assinar')
  })
  test('o aviso do sino leva ao inventário', async ({ page }) => {
    await abrir(page, 'patrimonio'); expect(await page.evaluate(id => SigucSino.sinoLink({ tipo: 'sistema', subtipo: 'patrimonio_inventario', inventario_id: id }), ID)).toBe(`../pages/patrimonio-inventario.html?inv=${ID}`)
  })
  test('relatório em PDF e planilha', async ({ page }) => {
    await abrir(page, 'patrimonio-inventario', { inv: 'concluido' }); await page.click('.pcf-mais summary'); const baixar = async k => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(`[data-pcf="${k}"]`)]); return fs.readFileSync(await d.path()) }
    const pdf = await baixar('pdf'); if (process.env.PATRIMONIO_SAIDA) fs.writeFileSync(process.env.PATRIMONIO_SAIDA + '/inventario.pdf', pdf)
    const { PDFParse } = require('pdf-parse'), t = (await new PDFParse({ data: pdf }).getText()).text
    for (const x of ['INV-0001, Inventário anual de 2026', 'NÃO ENCONTRADOS (1)', 'Procurado em todas as salas', 'ACHADOS SEM FICHA (2)', 'Portaria Exemplo nº 1/2026', 'Assinou com a senha em 15/12/2026', 'O código de verificação confere']) expect(t).toContain(x)
    expect(t).not.toMatch(/AINDA NÃO VALE|R\$|undefined|null/)
    const X = require('../js/vendor/exceljs-4.4.0.bare.min.js'), wb = new X.Workbook(); await wb.xlsx.load(await baixar('xlsx')); expect(wb.worksheets.map(w => w.name)).toEqual(['Bens', 'Sem ficha', 'Comissão', 'Sobre']); expect(wb.getWorksheet('Bens').rowCount).toBe(16)
  })
  test('antes de concluir, o relatório diz que não vale', async ({ page }) => {
    await conferir(page, { inv: 'assinatura' }); await page.click('.pcf-mais summary'); const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-pcf="pdf"]')]); const { PDFParse } = require('pdf-parse')
    expect((await new PDFParse({ data: fs.readFileSync(await d.path()) }).getText()).text).toContain('AINDA NÃO VALE')
  })
})

for (const tema of ['claro', 'escuro']) for (const largura of [1366, 768, 390]) {
  test(`aparência ${tema} ${largura}`, async ({ page }) => {
    test.setTimeout(90000)
    const V = {}
    for (const [k, q, inv, espera] of [['membro', 'tecnico', 'aberto', '.pcf-item'], ['gestor', 'gestora', 'aberto', '.pcf-item'], ['assinar', 'tecnico', 'assinatura', '.pcf-grupo'], ['fim', 'gestora', 'concluido', '.pcf-grupo']]) V[k] = async (p, o) => {
      await abrir(p, 'patrimonio-inventario', { ...o, quem: q, inv, busca: undefined }); await p.locator(espera).first().waitFor(); await p.locator('.pcf details').evaluateAll(l => l.forEach(d => { d.open = true }))
      if (k !== 'membro') return
      await estou(p); await digita(p, '7'); await p.click('[data-pcf="parte"][data-v="novos"]')
      if (largura < 700) expect.soft(await p.locator('.pcf :is(button, select, input, summary, a.btn)').evaluateAll(l => l.filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 43.5).map(e => [e.textContent.trim().slice(0, 30), Math.round(e.getBoundingClientRect().height)])), 'baixo demais para o dedo').toEqual([])
    }
    V.aba = async (p, o) => { await abrir(p, 'patrimonio', { ...o, inv: 'aberto', busca: '?ver=inventarios' }); await p.locator('.pin-cartao').waitFor() }
    await aparencia(page, V, ['membro', 'gestor', 'assinar', 'fim', 'aba'].map(k => [k, 'direto']), { tema, largura, semLista: /direto/ })
  })
}
