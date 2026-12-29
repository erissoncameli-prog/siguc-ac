// ── Painel de Tarefas: reuniões, presença por QR Code, agenda, atividades ligadas e comunicados (migrations 450 a 452, 457 e 458) ──
// Executar: npx playwright test tests/tarefas-reunioes.test.js   (servidor estático na raiz, porta 5500)
//
// Páginas REAIS (pages/tarefas.html e pages/presenca.html) com o que as funções do banco devolvem (tests/fixtures/tarefas.json).
// Quem vê, quem gere, hora de abrir e fechar e quem recebe são testados no banco (supabase/tests/tarefas/local/20, 30 e 40).
//
// O QUE ESTE TESTE TRAVA
// 1. O próximo passo da reunião muda com a hora e a resposta; hora sempre do Acre; convite e arquivo do calendário certos.
// 2. Remarcar pede o motivo, corrigir o resto não; a atividade que nasce de outra leva a ligação, a unidade e as pessoas.
// 3. Presença no modelo da SEMA: quem não organiza não vê contato nem botão; cor, idade e gênero de cada um não aparecem na tela; o arquivo não traz
//    contato nem perfil de quem não autorizou; a autorização nunca vem marcada; menor de idade não autoriza sozinho.
// 4. A página do QR não guarda nada no aparelho, não perde o que foi escrito e não carrega a biblioteca do banco.
// 5. Comunicado: escrever salva rascunho, enviar é outro passo; quem falta vem antes; sem permissão não há botão.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const { DADOS, COM_REUNIOES, ID, COM, EU, mesa: abrirMesa, assinar } = require('./fixtures/tarefas.js')
const textosRuins = require('./fixtures/contraste.js')
const T = require('../js/tarefas.js')
const RAIZ = path.join(__dirname, '..'), ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8')

const mesa = (page, o = {}) => abrirMesa(page, { dados: COM_REUNIOES, ...o })
const reuniao = (page, n, o = {}) => mesa(page, { busca: '?item=' + ID(n), ...o })
const com = (page, n, o = {}) => mesa(page, { busca: '?comunicado=' + COM(n), ...o })
const muda = (n, x, base = DADOS.agenda.detalhes[ID(n)]) => ({ ...COM_REUNIOES, detalhes: { ...COM_REUNIOES.detalhes, [ID(n)]: { ...base, ...x } } })
const chamadas = (page, nome) => page.evaluate(n => window.__RPC.filter(x => x[0] === n).map(x => x[1]), nome)
const ultima = async (page, nome) => (await chamadas(page, nome)).pop()
const aviso = (page, texto) => expect(page.locator('body')).toContainText(texto)
const naoRolaDeLado = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
const passo = page => page.locator('#tar-passo'), acao = (page, a) => page.locator(`#tf-ficha [data-imt-acao="${a}"]`), tr = (page, a) => page.locator(`#tf-ficha [data-tr="${a}"]`), salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]')
const cPasso = page => page.locator('#com-passo'), cAcao = (page, a) => page.locator(`#tc-ficha [data-imt-acao="${a}"]`)
const grupos = async (page, id) => (await page.locator(`#${id}-grupos .imt-grupo-h button`).evaluateAll(l => l.map(b => [...b.querySelectorAll('span')].map(x => x.textContent.trim()).filter(Boolean).join(' '))))
const [DIANA, TIAGO, GILDA, BETO, BIA] = [1, 3, 4, 5, 6].map(n => '00000000-0000-0000-0000-00000000000' + n)
const d14 = DADOS.agenda.detalhes[ID(14)], d15 = DADOS.agenda.detalhes[ID(15)], d16 = DADOS.agenda.detalhes[ID(16)]

test.describe('Regras puras', () => {
  const as = h => Date.parse(`2027-01-05T${h}:00-05:00`)   // a reunião 14 é nesse dia, das 9h às 10h30
  const eu = r => ({ ...d14, papel: 'observador', vez: r ? 'marcada' : 'sua', criador: { id: BETO, nome: 'Beto Nunes' }, reuniao: { ...d14.reuniao, participa: true, resposta: r }, presenca: { ...d14.presenca, gere: false } }), aberta = (d, x) => ({ ...d, presenca: { ...d.presenca, estado: 'aberta', ...x } })
  test('próximo passo de quem foi chamado, da resposta ao fim', () => {
    const p = (d, h) => { const x = T.tarPasso(d, EU, as(h)); return [x.acao, x.outra && x.outra.acao] }
    expect(p(eu(null), '07:00')).toEqual(['vou', 'nao_vou'])
    expect(p(eu('vou'), '07:00')).toEqual(['agenda', undefined])
    expect(p(eu('nao_vou'), '07:00')).toEqual(['vou', undefined])
    expect(p(aberta(eu('vou')), '09:10')).toEqual(['assinar', undefined])
    expect(p(aberta(eu(null)), '08:50')).toEqual(['assinar', undefined])
    expect(p(aberta(eu('nao_vou')), '09:10')).toEqual(['vou', undefined])   // não insiste com quem disse que não vai
    expect(p(aberta(eu('vou')), '11:00')).toEqual(['assinar', undefined])
    expect(p(aberta(eu('vou'), { assinei: true }), '11:00')).toEqual([undefined, undefined])
  })
  test('próximo passo de quem organiza', () => {
    const p = (d, h) => { const x = T.tarPasso(d, EU, as(h)); return [x.acao, x.outra && x.outra.acao] }
    expect(p(d14, '07:00')).toEqual(['convite', undefined])
    expect(p(aberta(d14), '09:10')).toEqual(['qr', 'assinar'])
    expect(p(aberta(d14, { assinei: true }), '09:10')).toEqual(['qr', undefined])
    expect(p({ ...aberta(d14), vez: 'sua' }, '10:40')).toEqual(['concluir', 'assinar'])
    expect(T.tarPasso(DADOS.agenda.detalhes[ID(18)], EU, as('11:00'))).toBeNull()
    expect(T.tarPasso(d14, EU, as('07:00')).texto).toBe('1 de 3 pessoas vão, 1 não. Falta 1 responder.')
  })
  test('nunca aparece a mesma ação duas vezes, e só as que valem naquela hora', () => {
    const lista = (d, h) => T.tarOutras(d, EU, true, as(h)).map(x => x.acao)
    expect(lista(d14, '07:00')).toEqual(['editar', 'agenda', 'gerar-tarefa', 'gerar-reuniao', 'link', 'cancelar'])
    expect(lista(aberta(d14), '09:10')).toEqual(['editar', 'agenda', 'convite', 'concluir', 'gerar-tarefa', 'gerar-reuniao', 'link', 'cancelar'])
    expect(lista(eu('vou'), '07:00')).toContain('nao_vou')
    expect(T.tarOutras(d14, EU, false, as('07:00')).map(x => x.acao)).not.toContain('gerar-tarefa')
  })
  test('quando: hoje, amanhã, com ano, e o que já passou', () => {
    const q = (prazo, x = {}) => T.tarPrazoTexto({ tipo: 'reuniao', situacao: 'a_fazer', prazo, reuniao: { hora: '14:00', ate: null }, ...x }, '2026-12-28')
    expect([q('2026-12-28'), q('2026-12-29'), q('2027-01-05', { reuniao: { hora: '09:00', ate: '10:30' } }), q('2026-12-22')]).toEqual(['hoje às 14h', 'amanhã às 14h', '05/01/2027 das 9h às 10h30', 'foi em 22/12'])
    expect([T.tarSit(d14).rotulo, T.tarSit(d15).rotulo, T.tarSit(DADOS.agenda.detalhes[ID(17)]).rotulo, T.tarSit(DADOS.agenda.detalhes[ID(18)]).rotulo]).toEqual(['Marcada', 'Diga se você vai', 'Falta registrar', 'Realizada'])
  })
  test('convite para quem é de fora', () => {
    expect(T.tarConvite(d14)).toBe('Reunião: Planejar a prevenção de fogo de 2027\nQuando: terça, 05/01/2027, das 9h às 10h30 (hora do Acre)\nOnde: Sala de reuniões da SEMA\nPauta:\n1. O que funcionou em 2026\n2. Quem fica em cada UC\n3. Compra de equipamentos')
  })
  test('arquivo do calendário: hora universal, mesmo evento ao remarcar, linhas curtas e texto protegido', () => {
    const ics = T.tarIcs({ ...d14, versao: 7, titulo: 'Fogo; 2027, ' + 'proteção '.repeat(12) }, 0), linhas = ics.split('\r\n')
    expect(ics).toContain(`UID:${d14.id}@sigabio\r\nSEQUENCE:7\r\n`); expect(ics).toContain('DTSTART:20270105T140000Z\r\nDTEND:20270105T153000Z')
    expect(ics.replace(/\r\n /g, '')).toContain('SUMMARY:Fogo\\; 2027\\, proteção'); expect(ics.replace(/\r\n /g, '')).toContain('Pauta:\\n1. O que funcionou em 2026\\n2. Quem')
    expect(linhas.filter(l => Buffer.byteLength(l) > 75)).toEqual([]); expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  })
  test('mês fecha em semanas inteiras, com a reunião antes do prazo', () => {
    const m = T.tarMes('2026-12', DADOS.agenda.lista), dia = m.find(x => x.dia === '2026-12-29')
    expect([m[0].dia, m[m.length - 1].dia, m.length]).toEqual(['2026-11-30', '2027-01-03', 35]); expect(dia.itens.map(x => x.tipo)).toEqual(['reuniao', 'campo'])
    expect([T.tarMesVizinho('2026-12', 1), T.tarMesVizinho('2027-01', -1), T.tarMesNome('2027-03')]).toEqual(['2027-01', '2026-12', 'março de 2027'])
    expect(T.tarMes('2027-02', []).length).toBe(28)
  })
  test('as opções do perfil são as mesmas no banco, na mesa e no celular', () => {
    const pega = js => js.match(/(raca: \['Cor ou raça'[\s\S]*?)\n}/)[1], sql = ler('supabase/migrations/457_presenca_modelo_sema.sql')
    expect(pega(ler('js/tarefas-reuniao.js'))).toBe(pega(ler('js/presenca-assinar.js')))
    const valores = [...pega(ler('js/presenca-assinar.js')).matchAll(/'?(\w+)'?: '/g)].map(x => x[1]); expect(valores.length).toBe(17)
    for (const v of valores) expect(sql).toContain(`'${v}'`)
  })
})

test.describe('Marcar e editar reunião', () => {
  test('grupos, frase e o que espera pela pessoa', async ({ page }) => {
    await mesa(page)
    await expect(page.locator('#tf-frase')).toHaveText('5 tarefas na sua vez (1 vencida), 2 reuniões esperando você e 1 para você aprovar.')
    expect((await grupos(page, 'tar')).slice(0, 3)).toEqual(['Sua vez 7', 'Para você aprovar 1', 'Reuniões marcadas 3'])
    await expect(page.locator('#tf-ficha .imt-det-tit')).toHaveText('Acertar a escala de fim de ano')
  })
  test('manda dia, hora, lugar e participantes; dá para chamar o setor inteiro', async ({ page }) => {
    await mesa(page)
    await page.locator('#tf-acoes [data-tf="nova-reuniao"]').click()
    await expect(page.locator('[data-campo="link"]')).toBeHidden()
    await page.fill('#tf-titulo', 'Escala de fevereiro'); await page.fill('#tf-d-dia', '2027-01-12'); await page.fill('#tf-d-hora', '08:30'); await page.fill('#tf-d-local', 'Sala 2')
    await page.selectOption('#tf-obs-sel', { label: 'Todos de DEBIO' }); await page.selectOption('#tf-obs-sel', TIAGO); await page.fill('#tf-d-pauta', '1. Férias')
    await salvar(page).click(); await aviso(page, 'Reunião marcada.')
    const p = (await ultima(page, 'tarefa_criar')).p, debio = COM_REUNIOES.apoio.pessoas.filter(x => x.setor === 'DEBIO').map(x => x.id)
    expect(debio.length).toBeGreaterThan(1)
    expect({ ...p, observadores: [...p.observadores].sort() }).toEqual({ titulo: 'Escala de fevereiro', tipo: 'reuniao', dados: { dia: '2027-01-12', hora: '08:30', formato: 'Presencial', local: 'Sala 2', pauta: '1. Férias' }, observadores: [...debio, TIAGO].sort(), uc_id: null, assunto_tipo: null, assunto_id: null, restrita: false })
  })
  test('pela internet troca o local pelo link, e o local escrito não vai junto', async ({ page }) => {
    await mesa(page); await page.locator('#tf-acoes [data-tf="nova-reuniao"]').click()
    await page.fill('#tf-d-local', 'Sala 2'); await page.selectOption('#tf-d-formato', 'Pela internet')
    await expect(page.locator('[data-campo="local"]')).toBeHidden(); await page.fill('#tf-d-link', 'https://meet.google.com/abc')
    await salvar(page).click(); await aviso(page, 'Reunião marcada.')
    expect((await ultima(page, 'tarefa_criar')).p.dados).toEqual({ formato: 'Pela internet', link: 'https://meet.google.com/abc' })
  })
  test('reunião não é opção no tipo da tarefa; diligência mostra os campos dela e guarda o que já foi escrito', async ({ page }) => {
    await mesa(page); await page.locator('#tf-acoes [data-tf="nova"]').click()
    expect(await page.locator('#tf-tipo option').evaluateAll(l => l.map(o => o.value))).not.toContain('reuniao')
    await expect(page.locator('#tf-do-tipo [data-campo]')).toHaveCount(0)
    await page.selectOption('#tf-tipo', 'diligencia'); await expect(page.locator('#tf-do-tipo [data-campo]')).toHaveCount(3)
    await page.fill('#tf-titulo', 'Pedir a base'); await page.fill('#tf-d-destinatario', 'INCRA'); await page.selectOption('#tf-resp-sel', TIAGO); await salvar(page).click(); await aviso(page, 'Tarefa criada.')
    expect((await ultima(page, 'tarefa_criar')).p).toMatchObject({ tipo: 'diligencia', dados: { destinatario: 'INCRA' } })
  })
  test('editar: só pede o motivo quando muda o dia ou a hora', async ({ page }) => {
    await reuniao(page, 14); await acao(page, 'editar').click()
    await expect(page.locator('#tf-porque')).toBeHidden(); await page.fill('#tf-d-local', 'Auditório'); await expect(page.locator('#tf-porque')).toBeHidden()
    await page.fill('#tf-d-hora', '14:00'); await expect(page.locator('#tf-porque')).toBeVisible(); await page.fill('#tf-d-hora', '09:00'); await expect(page.locator('#tf-porque')).toBeHidden()
    await page.fill('#tf-d-dia', '2027-01-06'); await page.fill('#tf-motivo', 'A sala estava ocupada'); await salvar(page).click(); await aviso(page, 'Salvo.')
    const x = await ultima(page, 'tarefa_editar')
    expect(x).toMatchObject({ p_tarefa: ID(14), p_motivo: 'A sala estava ocupada', p_versao: d14.versao, p: { tipo: 'reuniao', dados: { dia: '2027-01-06', hora: '09:00', local: 'Auditório', de_fora: 'Corpo de Bombeiros' } } })
    expect([...x.p.observadores].sort()).toEqual([DIANA, TIAGO, GILDA])
  })
})

test.describe('Antes, durante e depois', () => {
  test('responder manda a resposta num clique', async ({ page }) => {
    await reuniao(page, 15); await expect(passo(page)).toContainText('Beto Nunes chamou você. Você vai?')
    await acao(page, 'nao_vou').click(); await aviso(page, 'Beto Nunes foi avisado'); await acao(page, 'vou').click(); await aviso(page, 'Resposta enviada: você vai.')
    expect(await chamadas(page, 'tarefa_responder')).toEqual([{ p_tarefa: ID(15), p_resposta: 'nao_vou' }, { p_tarefa: ID(15), p_resposta: 'vou' }])
    await expect(page.locator('#tf-ficha a', { hasText: 'Abrir a chamada' })).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij')
  })
  test('ficha: quem vai, pauta e quando abre a lista, na hora do Acre', async ({ page }) => {
    await reuniao(page, 14); const f = page.locator('#tf-ficha')
    await expect(f).toContainText('Quem foi chamado (1 vai, 1 não, 1 sem resposta)'); await expect(f).toContainText('Abre em 05/01/2027, às 8h45, 15 minutos antes da reunião.'); await expect(f).toContainText('2. Quem fica em cada UC'); await expect(f).toContainText('Corpo de Bombeiros')
    await expect(page.locator('#tf-ficha [data-tf-form="item"]')).toHaveCount(0)
    const [b] = await Promise.all([page.waitForEvent('download'), acao(page, 'agenda').click()])
    expect(b.suggestedFilename()).toBe('sigabio-planejar-a-prevencao-de-fogo-de-2027.ics')
  })
  test('terminou: escrever o que foi decidido encerra, com arquivo se houver', async ({ page }) => {
    await reuniao(page, 17); await expect(passo(page)).toContainText('A reunião terminou.')
    await acao(page, 'concluir').click(); await page.locator('.imt-form textarea').fill('Cada UC manda a escala.'); await salvar(page).click(); await aviso(page, 'Reunião encerrada.')
    expect(await ultima(page, 'tarefa_situacao')).toMatchObject({ p_tarefa: ID(17), p_acao: 'concluir', p_texto: 'Cada UC manda a escala.' })
  })
  test('realizada: a decisão aparece uma vez só, e as atividades que nasceram dela abrem dali', async ({ page }) => {
    await reuniao(page, 18); const f = page.locator('#tf-ficha')
    expect((await f.textContent()).split('O relatório anual fecha dia 28.').length - 1).toBe(1)
    await expect(f.locator('.tf-lista')).toContainText('T-0019 · Pedir ao INCRA'); await expect(f.locator('.tf-lista')).toContainText('Marcada · 19/01/2027 às 10h')
    await f.locator(`[data-tf-abrir="${ID(19)}"]`).click(); await expect(f.locator('.imt-det-tit')).toHaveText('Pedir ao INCRA a base dos assentamentos')
    await expect(f).toContainText('Ofício 214/2026'); await f.locator(`[data-tf-abrir="${ID(18)}"]`).click(); await expect(f.locator('.imt-det-tit')).toHaveText('Reunião de dezembro da DIMA')
  })
  test('tarefa e próxima reunião nascem ligadas, com unidade, pessoas e lugar', async ({ page }) => {
    await reuniao(page, 14); await acao(page, 'gerar-tarefa').click()
    await expect(page.locator('.imt-janela')).toContainText('Vai ficar ligada à T-0014'); await page.fill('#tf-titulo', 'Comprar abafadores'); await page.selectOption('#tf-resp-sel', GILDA); await salvar(page).click(); await aviso(page, 'Tarefa criada.')
    expect((await ultima(page, 'tarefa_criar')).p).toMatchObject({ titulo: 'Comprar abafadores', origem: ID(14), uc_id: ID(801), tipo: 'geral', observadores: [] })
    await reuniao(page, 14); await acao(page, 'gerar-reuniao').click()
    await expect(page.locator('#tf-d-dia')).toHaveValue(''); await expect(page.locator('#tf-d-local')).toHaveValue('Sala de reuniões da SEMA'); await page.fill('#tf-d-dia', '2027-02-02'); await salvar(page).click(); await aviso(page, 'Reunião marcada.')
    const p = (await ultima(page, 'tarefa_criar')).p; expect(p).toMatchObject({ origem: ID(14), dados: { dia: '2027-02-02', hora: '09:00' } }); expect([...p.observadores].sort()).toEqual([DIANA, TIAGO, GILDA])
  })
  test('reunião sobre uma tarefa chama quem está nela', async ({ page }) => {
    await reuniao(page, 3); await acao(page, 'gerar-reuniao').click(); await expect(page.locator('#tf-titulo')).toHaveValue('Trocar as placas da entrada do Parque Estadual Chandless')
    await page.fill('#tf-d-dia', '2027-01-04'); await page.fill('#tf-d-hora', '10:00'); await page.fill('#tf-d-local', 'DEUC'); await salvar(page).click()
    await expect.poll(async () => (await ultima(page, 'tarefa_criar') || {}).p).toMatchObject({ tipo: 'reuniao', origem: ID(3), observadores: [TIAGO], uc_id: ID(802) })
  })
})

test.describe('Lista de presença na mesa', () => {
  test('QR em tela cheia, com quantos assinaram', async ({ page }) => {
    await reuniao(page, 16); await expect(passo(page)).toContainText('6 pessoas assinaram'); await expect(tr(page, 'qr')).toHaveCount(0)   // já é o botão principal
    await acao(page, 'qr').click(); const q = page.locator('.qrp')
    await expect(q.locator('.qrp-link')).toHaveText(/\/pages\/presenca\.html\?l=exemplo16$/); await expect(q.locator('.qrp-n')).toHaveText('6pessoas já assinaram')
    expect(await textosRuins(page, '.qrp *')).toEqual([]); await q.locator('[data-fechar]').click(); await expect(q).toHaveCount(0)
  })
  test('quem organiza vê contato e autorizações, e o perfil só em totais; a hora é a do Acre', async ({ page }) => {
    await reuniao(page, 16); const f = page.locator('#tf-ficha')
    for (const t of ['Aberta até as 14h.', '6 pessoas assinaram, 5 de fora da lista de chamados', '68 90000-0001', 'Mulheres 1, Homens 2, Não informado 1', '1 resposta de quem não autorizou está fora destes totais', 'incluída por quem organiza', 'Chamados que não assinaram: Gilda Rocha, Pessoa de Teste.']) await expect(f).toContainText(t)
    await expect(f.locator('.tr-assinaturas li', { hasText: 'Francisca' })).toContainText('68 90000-0003 · não autorizou compartilhar'); await expect(f.locator('.tr-assinaturas')).not.toContainText(/Parda|Preta|18 a 29|Mulher/)
  })
  test('cis e trans não aparecem na tela, só no arquivo', async ({ page }) => {
    await reuniao(page, 16, { dados: muda(16, { presenca: { ...d16.presenca, totais: { n: 6, fora: 0, raca: { parda: 6 }, idade: { '30_50': 6 }, genero: { mulher_cis: 2, mulher_trans: 1, homem_trans: 1, outro: 2 } } } }) })
    await expect(page.locator('.tr-perfil')).toContainText('Mulheres 3, Homens 1, Outro 2'); await expect(page.locator('#tf-ficha')).not.toContainText(/\bcis\b|\btrans\b/)
  })
  test('quem só participa vê nome e lotação, sem contato, sem perfil e sem botão de mudar', async ({ page }) => {
    await reuniao(page, 16, { eu: TIAGO, dados: { ...COM_REUNIOES, detalhes: { ...COM_REUNIOES.detalhes, [ID(16)]: DADOS.agenda.participante16 } } }); const f = page.locator('#tf-ficha')
    await expect(f).toContainText('Ana Exemplo da Silva'); await expect(f).toContainText('Colônia de Pescadores'); for (const t of ['68 90000', 'marta@', 'Mulher cis', 'autorizou']) await expect(f).not.toContainText(t)
    for (const a of ['qr', 'incluir', 'baixar', 'encerrar', 'corrigir', 'perguntas', 'branco']) await expect(tr(page, a)).toHaveCount(0)
  })
  test('ninguém respondeu o perfil: não aparece quadro vazio', async ({ page }) => {
    await reuniao(page, 14); await expect(tr(page, 'branco')).toHaveCount(1); await expect(page.locator('.tr-perfil')).toHaveCount(0)
  })
  test('assinar com conta: o que já se sabe vem preenchido, a autorização não', async ({ page }) => {
    await reuniao(page, 16, { dados: muda(16, { presenca: { ...d16.presenca, meu: { email: 'eu@exemplo.invalid', telefone: '68 90000-0002', raca: 'parda', idade: '30_50', genero: 'mulher_cis' } } }) }); await acao(page, 'assinar').click(); const f = page.locator('.imt-form')
    await expect(page.locator('#tr-email')).toHaveValue('eu@exemplo.invalid'); await expect(page.locator('#tr-genero')).toHaveValue('mulher_cis'); await expect(f.locator('input:checked')).toHaveCount(0)
    for (const x of await f.locator('summary').all()) await x.click(); await expect(f).toContainText('financiam, fiscalizam ou são parceiros'); await expect(f).toContainText('fotos e vídeos')
    await page.check('[name="tr-compartilha"][value="true"]'); await page.check('[name="tr-imagem"][value="false"]'); await page.selectOption('#tr-raca', 'nao_disse'); await salvar(page).click(); await aviso(page, 'Presença registrada.')
    expect(await ultima(page, 'presenca_assinar')).toEqual({ p_tarefa: ID(16), p_dados: { email: 'eu@exemplo.invalid', telefone: '68 90000-0002', raca: 'nao_disse', idade: '30_50', genero: 'mulher_cis', compartilha: 'true', autorizacao: 1, imagem: 'false', termo: 1 } })
  })
  test('assinar com conta: menor de idade não vê as autorizações; sem o perfil, só contato e autorização', async ({ page }) => {
    await reuniao(page, 16); await acao(page, 'assinar').click(); await page.selectOption('#tr-raca', 'preta'); await page.selectOption('#tr-genero', 'outro'); await page.selectOption('#tr-idade', 'menos_18')
    await expect(page.locator('#tr-autoriza')).toBeHidden(); await expect(page.locator('#tr-menor')).toBeVisible(); await salvar(page).click(); await aviso(page, 'Presença registrada.')
    expect((await ultima(page, 'presenca_assinar')).p_dados).toEqual({ email: 'carlos@exemplo.invalid', telefone: '68 90000-0002', raca: 'preta', idade: 'menos_18', genero: 'outro' })
    await reuniao(page, 16, { dados: muda(16, { presenca: { ...d16.presenca, perfil: false, imagem: false, totais: null } }) }); await acao(page, 'assinar').click(); await expect(page.locator('.imt-form select')).toHaveCount(0); await expect(page.locator('.imt-form')).not.toContainText('a cor, a idade')
    await page.check('[name="tr-compartilha"][value="false"]'); await salvar(page).click(); await aviso(page, 'Presença registrada.')
    expect((await ultima(page, 'presenca_assinar')).p_dados).toEqual({ email: 'carlos@exemplo.invalid', telefone: '68 90000-0002', compartilha: 'false', autorizacao: 1 })
  })
  test('incluir, corrigir, encerrar e abrir de novo', async ({ page }) => {
    await reuniao(page, 16); await tr(page, 'incluir').click(); await page.fill('#tr-nome', 'Rosa Exemplo'); await page.fill('#tr-de_onde', 'Ramal'); await page.selectOption('#tr-raca', 'indigena'); await salvar(page).click(); await aviso(page, 'Incluída na lista.')
    expect(await ultima(page, 'presenca_incluir')).toEqual({ p_tarefa: ID(16), p_dados: { nome: 'Rosa Exemplo', de_onde: 'Ramal', email: '', telefone: '', compartilha: '', raca: 'indigena', idade: '', genero: '' } })
    const id = n => d16.presenca.lista.find(a => a.nome.startsWith(n)).id, corrigir = n => page.locator(`[data-tr="corrigir"][data-id="${id(n)}"]`).click()
    await corrigir('Francisca'); await expect(page.locator('[name="tr-c"]')).toHaveCount(1); await page.locator('.imt-form [data-cancelar], .imt-form .btn-secondary, .imt-form .btn-ghost').first().click()   // não autorizou nada: só dá para tirar da lista
    for (const x of ['imagem', 'compartilhar']) {
      await corrigir('Ana'); await page.check(`[name="tr-c"][value="${x}"]`); await page.fill('#tr-motivo', 'Pediu por telefone'); await salvar(page).click()
      await expect.poll(() => ultima(page, 'presenca_corrigir')).toEqual({ p_assinatura: id('Ana'), p_acao: x, p_motivo: 'Pediu por telefone' }); await expect(page.locator('.imt-form')).toHaveCount(0)
    }
    await tr(page, 'encerrar').click(); await aviso(page, 'Lista encerrada.'); expect(await ultima(page, 'presenca_lista')).toEqual({ p_tarefa: ID(16), p_acao: 'encerrar' })
    await reuniao(page, 17); await tr(page, 'reabrir').click(); await aviso(page, 'Lista aberta por 2 horas.'); expect(await ultima(page, 'presenca_lista')).toEqual({ p_tarefa: ID(17), p_acao: 'reabrir' })
  })
  test('o perfil já vem ligado; as perguntas se escolhem antes da primeira assinatura', async ({ page }) => {
    await reuniao(page, 14); await tr(page, 'perguntas').click(); await expect(page.locator('#tr-p-perfil')).toBeChecked(); await page.uncheck('#tr-p-perfil'); await page.check('#tr-p-imagem'); await salvar(page).click(); await aviso(page, 'Salvo.')
    expect(await ultima(page, 'presenca_perguntas')).toEqual({ p_tarefa: ID(14), p_perfil: false, p_imagem: true })
    await reuniao(page, 16); await expect(tr(page, 'perguntas')).toHaveCount(0)
  })
  const baixar = async (page, clicar) => { const [b] = await Promise.all([page.waitForEvent('download'), clicar()]); return [b.suggestedFilename(), await b.path()] }
  const texto = async arquivo => { const { PDFParse } = require('pdf-parse'); const p = new PDFParse({ data: fs.readFileSync(arquivo) }), r = await p.getText(); await p.destroy(); return r }
  test('PDF no modelo da SEMA: as nove colunas, uma linha por pessoa, e nada de quem não autorizou', async ({ page }) => {
    await reuniao(page, 16); await tr(page, 'baixar').click(); const [nome, arquivo] = await baixar(page, () => salvar(page).click())
    expect(nome).toBe('sigabio-presenca-oficina-do-plano-de-manejo-da-apa-lago-do-amapa.pdf'); expect(await ultima(page, 'presenca_exportar')).toEqual({ p_tarefa: ID(16), p_formato: 'pdf' })
    const { text, pages } = await texto(arquivo), t = text.replace(/\s+/g, ' '); expect(pages.length).toBe(2)
    for (const x of ['LISTA DE PRESENÇA', 'REUNIÃO: Oficina do plano', 'DATA: 28/12/2026', 'HORÁRIO: das 9h30 às 12h', 'Nome Lotação E-mail Telefone Autorização de compartilhamento de dados Cor/Raça Idade Gênero', 'Cisgênero: pessoa que se identifica', 'assinou às 9h32, pelo celular', 'Página 1 de 2', 'Resumo do público (4 respostas)'.toUpperCase()]) expect(t).toContain(x)
    expect(t).toMatch(/Marta Exemplo.*marta@exemplo\.invalid — Sim Branca 18 a 29 Não informado/); expect(t).toMatch(/Francisca Exemplo.*?não autorizou não autorizou Não não autorizou não autorizou não autorizou/); expect(t).not.toContain('90000-0003')
  })
  test('Excel com as mesmas colunas', async ({ page }) => {
    await reuniao(page, 16); await tr(page, 'baixar').click(); await page.check('[name="tr-f"][value="xlsx"]'); const [nome, arquivo] = await baixar(page, () => salvar(page).click())
    expect(nome).toMatch(/\.xlsx$/); expect(await ultima(page, 'presenca_exportar')).toEqual({ p_tarefa: ID(16), p_formato: 'xlsx' })
    const linhas = await page.evaluate(async b64 => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); return wb.worksheets[0].getSheetValues().slice(1).map(l => l.slice(1)) }, fs.readFileSync(arquivo).toString('base64'))
    expect(linhas[0]).toEqual(['Nº', 'Nome', 'Lotação', 'E-mail', 'Telefone', 'Autorização de compartilhamento de dados', 'Cor/Raça', 'Idade', 'Gênero', 'Assinou', 'Uso de imagem']); expect(linhas.length).toBe(7)
    expect(linhas[1]).toEqual([1, 'Ana Exemplo da Silva', 'Comunidade Lago do Amapá', '—', '68 90000-0001', 'Sim', 'Preta', '30 a 50', 'Mulher cis', 'às 9h32, pelo celular', 'Autorizou']); expect(JSON.stringify(linhas)).not.toContain('90000-0003')
  })
  test('lista em branco: nome, data e hora escritos, texto da autorização em cada folha, e nada de ninguém', async ({ page }) => {
    await reuniao(page, 16); await tr(page, 'branco').click(); await page.selectOption('#tr-folhas', '3'); const [nome, arquivo] = await baixar(page, () => salvar(page).click())
    expect(nome).toBe('sigabio-lista-em-branco-oficina-do-plano-de-manejo-da-apa-lago-do-am.pdf'); expect(await chamadas(page, 'presenca_exportar')).toEqual([])
    const { text, pages } = await texto(arquivo); expect(pages.length).toBe(3); expect(text).not.toMatch(/Ana Exemplo|90000/)
    for (const p of pages) { const t = p.text.replace(/\s+/g, ' '); for (const x of ['REUNIÃO: Oficina do plano', 'Autorizo a SEMA a compartilhar', 'Menor de 18 anos não autoriza sozinho']) expect(t).toContain(x); for (const [x, n] of [['Branca', 9], ['Menos de 18', 9], ['Mulher trans', 9], ['Sim', 9]]) expect(p.text.split(x).length - 1).toBe(n) }
    await reuniao(page, 17); await expect(tr(page, 'branco')).toHaveCount(0)   // já encerrou
  })
})

test.describe('Projeto da reunião e sugestões de lotação (migration 458)', () => {
  test('marcar com projeto; a ficha mostra', async ({ page }) => {
    await mesa(page); await page.locator('[data-tf="nova-reuniao"]').click(); await expect(page.locator('#tf-d-projeto option')).toHaveText(['', 'ASL Fase 2', 'Fundo Amazônia'])
    await page.fill('#tf-titulo', 'Conselho da APA'); await page.fill('#tf-d-dia', '2027-01-04'); await page.fill('#tf-d-hora', '10:00'); await page.fill('#tf-d-local', 'DEUC'); await page.selectOption('#tf-obs-sel', TIAGO); await page.selectOption('#tf-d-projeto', 'ASL Fase 2'); await salvar(page).click()
    await expect.poll(async () => (await ultima(page, 'tarefa_criar') || {}).p).toMatchObject({ dados: { projeto: 'ASL Fase 2' } })
    await reuniao(page, 14, { dados: muda(14, { dados: { ...d14.dados, projeto: 'Fundo Amazônia' } }) }); await expect(page.locator('#tf-ficha .imt-dl')).toContainText('Fundo Amazônia'); await expect(acao(page, 'projeto')).toHaveCount(0)   // aberta: muda em Editar
  })
  test('encerrada: o projeto muda sem reabrir, só para quem cuida da reunião', async ({ page }) => {
    const d18 = DADOS.agenda.detalhes[ID(18)], com18 = x => muda(18, { presenca: { ...d18.presenca, gere: true }, ...x })
    await reuniao(page, 18, { dados: com18() }); await expect(acao(page, 'projeto')).toHaveText(/Pôr num projeto/); await acao(page, 'projeto').click(); await page.selectOption('#tr-projeto', 'ASL Fase 2'); await salvar(page).click(); await aviso(page, 'Salvo.')
    expect(await ultima(page, 'reuniao_projeto')).toEqual({ p_tarefa: ID(18), p_projeto: 'ASL Fase 2' })
    await reuniao(page, 18, { dados: com18({ dados: { ...d18.dados, projeto: 'ASL Fase 2' } }) }); await expect(acao(page, 'projeto')).toHaveText(/Mudar o projeto/)
    await reuniao(page, 18, { dados: muda(18, { presenca: { ...d18.presenca, gere: false } }) }); await expect(acao(page, 'link')).toHaveCount(1); await expect(acao(page, 'projeto')).toHaveCount(0)
  })
  test('o botão do painel Reuniões abre o formulário, uma vez só; quem só vê não abre', async ({ page }) => {
    await mesa(page, { busca: '?nova=reuniao' }); await expect(page.locator('.imt-janela .modal-title')).toHaveText('Nova reunião'); expect(new URL(page.url()).search).toBe('')
    await mesa(page, { busca: '?nova=reuniao', dados: { ...COM_REUNIOES, apoio: { ...DADOS.apoio, cria: false } } }); await expect(page.locator('#tar-grupos .imt-linha').first()).toBeVisible(); await expect(page.locator('.imt-janela')).toHaveCount(0)
  })
  test('lotação com sugestões na ficha e na página do QR; sem elas, escreve-se igual', async ({ page }) => {
    const lugares = [['DEUC', 'Departamento de UCs'], ['Ufac', '']]
    await reuniao(page, 16, { respostas: { presenca_lotacoes: lugares } }); await tr(page, 'incluir').click(); await expect(page.locator('#tr-lugares option')).toHaveCount(2); await expect(page.locator('#tr-de_onde')).toHaveAttribute('list', 'tr-lugares')
    await reuniao(page, 16, { respostas: { presenca_lotacoes: { erro: 'sem rede' } } }); await tr(page, 'incluir').click(); await page.fill('#tr-nome', 'Rosa Exemplo'); await page.fill('#tr-de_onde', 'Ramal'); await salvar(page).click(); await aviso(page, 'Incluída na lista.')
    await page.unrouteAll({ behavior: 'ignoreErrors' }); const p = await page.context().newPage()
    await assinar(p, { lista: { ...DADOS.agenda.publica.aberta, lotacoes: [...lugares, ['<b>x', '"y']] } }); await expect(p.locator('#pr-lugares option')).toHaveCount(3); expect(await p.locator('#pr-lugares option').evaluateAll(l => l.map(o => [o.value, o.textContent]))).toEqual([...lugares, ['<b>x', '"y']]); await expect(p.locator('#pr-de_onde')).toHaveAttribute('list', 'pr-lugares')
  })
})

test.describe('Agenda', () => {
  test('reuniões e prazos do mês; passa de mês, volta para hoje e abre na lista', async ({ page }) => {
    await mesa(page, { busca: '?ver=agenda' }); const a = page.locator('#tf-agenda')
    await expect(a.locator('h3')).toHaveText('Dezembro de 2026'); await expect(a.locator('.hoje')).toContainText('9h30 Oficina do plano de manejo'); await expect(a.locator('.tf-dia-item.reuniao')).toHaveCount(4)
    await expect(a).not.toContainText('Reunir fotos antigas')   // cancelada
    await a.locator('[data-n="1"]').click(); await expect(a.locator('h3')).toHaveText('Janeiro de 2027'); await expect(a).toContainText('9h Planejar a prevenção'); await expect(a.locator('[data-n="1"]')).toBeFocused()
    await a.locator('[data-n="0"]').click(); await expect(a.locator('h3')).toHaveText('Dezembro de 2026')
    await a.locator('.tf-dia-item', { hasText: 'Combinar a soltura' }).click(); await expect(page.locator('#tf-ficha .imt-det-tit')).toHaveText('Combinar a soltura dos filhotes de quelônio')
  })
  test('mês sem nada diz isso; o quadro não mistura reunião', async ({ page }) => {
    await mesa(page, { busca: '?ver=agenda' }); for (let i = 0; i < 4; i++) await page.locator('#tf-agenda [data-n="1"]').click()
    await expect(page.locator('#tf-agenda')).toContainText('Nenhuma reunião ou prazo neste mês.')
    await page.locator('[data-modo="quadro"]').click(); await expect(page.locator('#tf-quadro')).not.toContainText('Combinar a soltura')
  })
})

test.describe('Comunicados', () => {
  test('o que falta confirmar vem primeiro e conta na aba', async ({ page }) => {
    await mesa(page, { busca: '?ver=comunicados' }); await expect(page.locator('#tf-n-comunicados')).toHaveText('1')
    expect(await grupos(page, 'com')).toEqual(['Falta a sua ciência 1', 'Ainda não enviados 2', 'Enviados por você 1', 'Você já confirmou 2'])
    await expect(page.locator('#tc-ficha')).toContainText('regime de plantão'); await cAcao(page, 'ciente').click(); await aviso(page, 'Ciência registrada.'); expect(await ultima(page, 'comunicado_ciente')).toEqual({ p_comunicado: COM(1) })
  })
  test('escrever salva o rascunho com arquivo; enviar é outro passo', async ({ page }) => {
    await mesa(page, { busca: '?ver=comunicados' }); await page.locator('[data-tc="novo"]').click()
    await page.fill('#tc-titulo', 'Vistoria'); await page.fill('#tc-texto', 'Na sexta, no pátio.'); await page.setInputFiles('#tc-arq', { name: 'escala.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(20, 'a') })
    await salvar(page).click(); await aviso(page, 'Rascunho salvo. Confira e envie.')
    expect((await ultima(page, 'comunicado_salvar'))).toEqual({ p_comunicado: null, p: { titulo: 'Vistoria', texto: 'Na sexta, no pátio.', todos: false, setores: [DADOS.comunicados.setores[0].id], pessoas: [] } })
    expect(await ultima(page, 'comunicado_anexar')).toMatchObject({ p_comunicado: COM(3), p_nome: 'escala.pdf' }); expect(await chamadas(page, 'comunicado_enviar')).toEqual([])
    await expect(cPasso(page)).toContainText('Vai para 2 pessoas, e depois de enviado não muda.'); await cAcao(page, 'enviar').click(); await aviso(page, 'Comunicado enviado.'); expect(await ultima(page, 'comunicado_enviar')).toEqual({ p_comunicado: COM(3), p_quando: null })
  })
  test('para pessoas: só aparecem as que o banco deixa', async ({ page }) => {
    await mesa(page, { busca: '?ver=comunicados' }); await page.locator('[data-tc="novo"]').click(); await page.check('[name="tc-para"][value="pessoas"]')
    expect((await page.locator('#tc-pessoas-sel option').evaluateAll(l => l.map(o => o.value))).filter(v => v && !v.startsWith('setor:')).sort()).toEqual(DADOS.comunicados.pessoas.filter(id => id !== EU && DADOS.apoio.pessoas.some(p => p.id === id)).sort())   // sem mim e sem quem não usa o painel
    await page.fill('#tc-titulo', 'Vistoria'); await page.fill('#tc-texto', 'Na sexta.'); await page.selectOption('#tc-pessoas-sel', TIAGO); await salvar(page).click(); await aviso(page, 'Rascunho salvo.')
    expect((await ultima(page, 'comunicado_salvar')).p).toMatchObject({ todos: false, setores: [], pessoas: [TIAGO] })
  })
  test('agendar manda a hora do Acre; agendado mostra quando sai e dá para desmarcar', async ({ page }) => {
    await com(page, 3); await cAcao(page, 'agendar').click(); await page.fill('#tc-dia', '2027-01-04'); await page.fill('#tc-hora', '07:30'); await salvar(page).click(); await aviso(page, 'Envio agendado.')
    expect(await ultima(page, 'comunicado_enviar')).toEqual({ p_comunicado: COM(3), p_quando: '2027-01-04T07:30:00-05:00' })
    await com(page, 4); await expect(cPasso(page)).toContainText('Sai em 04/01/27'); await cAcao(page, 'voltar').click(); await aviso(page, 'O envio foi desmarcado.'); expect(await ultima(page, 'comunicado_mudar')).toEqual({ p_comunicado: COM(4), p_acao: 'voltar' })
  })
  test('quem enviou vê quem falta primeiro e lembra; dentro de uma hora não repete', async ({ page }) => {
    await com(page, 2); await expect(page.locator('#tc-ficha')).toContainText('De você para o setor DEUC'); await expect(page.locator('.tr-pessoas li').first()).toHaveText(/Gilda Rocha\s*Não abriu/)
    await cAcao(page, 'lembrar').click(); await aviso(page, 'Lembrete enviado no sino.')
    const d2 = DADOS.comunicados.detalhes[2]
    await com(page, 2, { dados: { ...COM_REUNIOES, comunicados: { ...DADOS.comunicados, detalhes: { ...DADOS.comunicados.detalhes, 2: { ...d2, lembrado_em: '2026-12-28T14:40:00Z' } } } } }); await expect(cPasso(page)).toContainText('O último lembrete saiu às 9h40'); await expect(cAcao(page, 'lembrar')).toHaveCount(0)
  })
  test('corrigir cria outro ligado ao primeiro; o corrigido avisa e leva ao novo', async ({ page }) => {
    await com(page, 2); await expect(cAcao(page, 'editar')).toHaveCount(0); await cAcao(page, 'retificar').click(); await expect(page.locator('#tc-titulo')).toHaveValue('Novo modelo de relatório de campo'); await salvar(page).click(); await aviso(page, 'Rascunho salvo.')
    expect((await ultima(page, 'comunicado_salvar')).p.retifica).toBe(COM(2))
    await com(page, 5); await page.locator('.tc-corrigido button').click(); await expect(page.locator('#tc-ficha .imt-det-tit')).toHaveText('Prazo das diárias (corrigido)')
  })
  test('descartar pergunta antes', async ({ page }) => {
    await com(page, 3); await cAcao(page, 'descartar').click(); await expect(page.locator('body')).toContainText('Descartar este comunicado?'); expect(await chamadas(page, 'comunicado_mudar')).toEqual([])
    await page.getByRole('button', { name: 'Descartar', exact: true }).last().click(); await aviso(page, 'Comunicado descartado.')
  })
  test('quem não pode enviar não vê o botão; texto com código não vira código', async ({ page }) => {
    const mal = '<img src=x onerror="window.__mal=1">', um = { ...DADOS.comunicados.detalhes[1], titulo: mal, texto: mal, autor: mal }
    await com(page, 1, { dados: { ...COM_REUNIOES, comunicados: { ...DADOS.comunicados, envia: false, setores: [], pessoas: [], lista: [{ ...DADOS.comunicados.lista[0], titulo: mal, autor: mal }], detalhes: { 1: um } } } })
    await expect(page.locator('#tc-ficha .tc-texto')).toHaveText(mal); await expect(page.locator('[data-tc="novo"]')).toHaveCount(0); expect(await page.evaluate(() => window.__mal)).toBeUndefined()
  })
})

test.describe('Página do QR', () => {
  const chip = (page, nome, valor) => page.locator(`.pr-chips label:has([name="${nome}"][value="${valor}"])`)   // toca no botão, como o dedo
  const preencher = async (page, nome = 'Ana Exemplo Lima') => { await page.fill('#pr-nome', nome); await page.fill('#pr-de_onde', 'Comunidade do Lago') }, botao = page => page.getByRole('button', { name: 'Assinar presença' })
  const assinou = pedidos => pedidos.find(p => p[0] === 'presenca_publica_assinar')[1], simples = { ...DADOS.agenda.publica.aberta, perfil: false, imagem: false, termo: null }
  test('assina com perfil, autorização e imagem, e o aparelho serve para outra pessoa, sem nada do anterior', async ({ page }) => {
    const pedidos = await assinar(page); await expect(page.locator('h1')).toHaveText('Oficina do plano de manejo da APA Lago do Amapá'); await expect(page.locator('input:checked')).toHaveCount(0)
    await preencher(page); await page.fill('#pr-telefone', '(68) 90000-0009'); for (const [n, v] of [['raca', 'preta'], ['idade', 'mais_50'], ['genero', 'mulher_cis'], ['compartilha', 'true'], ['imagem', 'false']]) await chip(page, n, v).click()
    await botao(page).click(); await expect(page.locator('h1')).toHaveText('Presença registrada')
    expect(assinou(pedidos)).toEqual({ p_token: 'exemplo16', p_dados: { nome: 'Ana Exemplo Lima', de_onde: 'Comunidade do Lago', email: '', telefone: '(68) 90000-0009', raca: 'preta', idade: 'mais_50', genero: 'mulher_cis', compartilha: 'true', autorizacao: 1, imagem: 'false', termo: 1 } })
    await page.getByRole('button', { name: 'Assinar por outra pessoa' }).click(); await expect(page.locator('#pr-nome')).toHaveValue(''); await expect(page.locator('input:checked')).toHaveCount(0)
    expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k !== 'siguc_tema'))).toEqual([])
  })
  test('menor de idade: as autorizações somem e não vão; mudou a idade, voltam', async ({ page }) => {
    const pedidos = await assinar(page); await preencher(page, 'Pedro Exemplo Lima'); await chip(page, 'compartilha', 'true').click(); await chip(page, 'raca', 'parda').click(); await chip(page, 'genero', 'homem_cis').click(); await chip(page, 'idade', 'menos_18').click()
    await expect(page.locator('#pr-autoriza')).toBeHidden(); await expect(page.locator('#pr-menor')).toBeVisible(); await chip(page, 'idade', '18_29').click(); await expect(page.locator('#pr-autoriza')).toBeVisible(); await expect(page.locator('#pr-menor')).toBeHidden()
    await chip(page, 'idade', 'menos_18').click(); await botao(page).click(); await expect(page.locator('h1')).toHaveText('Presença registrada')
    expect(assinou(pedidos).p_dados).toEqual({ nome: 'Pedro Exemplo Lima', de_onde: 'Comunidade do Lago', email: '', telefone: '', raca: 'parda', idade: 'menos_18', genero: 'homem_cis' })
  })
  test('sem o perfil são quatro campos e a autorização; a página diz quem vê o quê', async ({ page }) => {
    const pedidos = await assinar(page, { lista: simples }); await expect(page.locator('.pr-campo input')).toHaveCount(4); await expect(page.locator('fieldset')).toHaveCount(1); await expect(page.locator('.pr-nao')).toHaveText('Com “Não”, a sua presença vale do mesmo jeito.')
    await expect(page.locator('.pr-aviso')).toHaveText('Seu nome e a lotação ficam no registro da reunião. E-mail e telefone, só quem organiza e a chefia do setor veem. Para fora da SEMA, só vão se você autorizar.')   // é o que _presenca_resumo e presenca_exportar fazem
    await preencher(page); await chip(page, 'compartilha', 'false').click(); await botao(page).click(); await expect(page.locator('h1')).toHaveText('Presença registrada'); expect(assinou(pedidos).p_dados).toEqual({ nome: 'Ana Exemplo Lima', de_onde: 'Comunidade do Lago', email: '', telefone: '', compartilha: 'false', autorizacao: 1 })
  })
  test('diz o que falta, na ordem, e põe o cursor lá', async ({ page }) => {
    const pedidos = await assinar(page), b = botao(page), erro = page.locator('#pr-erro'), falta = async (t, foco) => { await b.click(); await expect(erro).toContainText(t); await expect(page.locator(foco).first()).toBeFocused() }
    await falta('Escreva seu nome e sobrenome.', '#pr-nome'); await page.fill('#pr-nome', 'Ana'); await falta('Escreva seu nome e sobrenome.', '#pr-nome'); await page.fill('#pr-nome', 'Ana Lima'); await falta('Escreva a sua lotação', '#pr-de_onde'); await page.fill('#pr-de_onde', 'SEMA')
    await page.fill('#pr-email', 'ana.lima'); await falta('Confira o e-mail', '#pr-email'); await page.fill('#pr-email', ''); await page.fill('#pr-telefone', '9999'); await falta('Confira o telefone', '#pr-telefone'); await page.fill('#pr-telefone', '')
    for (const [n, v, t] of [['raca', 'nao_disse', 'Falta responder: cor ou raça'], ['idade', '30_50', 'Falta responder: idade'], ['genero', 'outro', 'Falta responder: gênero'], ['compartilha', 'false', 'compartilhar os seus dados'], ['imagem', 'false', 'uso da sua imagem']]) { await falta(t, `[name=${n}]`); await chip(page, n, v).click() }
    expect(pedidos.filter(p => p[0] !== 'presenca_publica' && p[0] !== 'config_sistema')).toEqual([])
  })
  test('sem conexão ou recusado, o que foi escrito continua', async ({ page }) => {
    let x = 'sem rede'; await assinar(page, { lista: simples, enviar: () => x }); await preencher(page); await chip(page, 'compartilha', 'true').click(); const b = botao(page)
    await b.click(); await expect(page.locator('#pr-erro')).toContainText('Sem conexão agora'); await expect(page.locator('#pr-nome')).toHaveValue('Ana Exemplo Lima'); await expect(page.locator('[name=compartilha][value=true]')).toBeChecked()
    x = { status: 400, corpo: { code: 'P0001', message: 'tarefa: Já há uma presença com esse nome. Se é outra pessoa, escreva o nome completo.', hint: 'ja_assinou' } }; await b.click(); await expect(page.locator('#pr-erro')).toHaveText('Já há uma presença com esse nome. Se é outra pessoa, escreva o nome completo.')
  })
  test('antes da hora, encerrada, endereço errado e sem internet', async ({ page }) => {
    for (const [lista, titulo, texto] of [[DADOS.agenda.publica.antes, 'A lista ainda não abriu', 'A lista abre às 08:45'], [DADOS.agenda.publica.encerrada, 'A lista já foi encerrada', 'pode incluir o seu nome'], [{ estado: 'nao_achou' }, 'Lista não encontrada', 'outra vez'], ['sem rede', 'Sem conexão', 'tente de novo']]) {
      await page.unrouteAll({ behavior: 'ignoreErrors' }); await assinar(page, { lista }); await expect(page.locator('h1')).toHaveText(titulo); await expect(page.locator('#pr')).toContainText(texto)
    }
  })
  test('título e termo com código não viram código; a página não carrega a biblioteca do banco', async ({ page }) => {
    const mal = '<img src=x onerror="window.__mal=1">'; await assinar(page, { lista: { ...DADOS.agenda.publica.aberta, titulo: mal, local: mal, termo: { versao: 1, texto: mal }, autorizacao: { versao: 1, texto: mal } } }); await expect(page.locator('h1')).toHaveText(mal); expect(await page.evaluate(() => window.__mal)).toBeUndefined()
    const html = ler('pages/presenca.html'); expect(html).not.toMatch(/supabase-js|observability|queryLogger/); expect(html).toMatch(/name="referrer" content="no-referrer"/)
  })
  for (const tema of ['claro', 'escuro']) for (const largura of [320, 390, 1280]) test(`celular ${largura} ${tema}: letra, contraste, toque e nada de lado`, async ({ page }) => {
    await assinar(page, { tema, largura }); for (const x of await page.locator('summary').all()) await x.click(); await chip(page, 'raca', 'parda').click(); await chip(page, 'compartilha', 'false').click()
    expect(await textosRuins(page, 'body *')).toEqual([]); await naoRolaDeLado(page)
    expect(await page.locator('button:visible, input:visible, summary:visible, .pr-chips span:visible').evaluateAll(l => l.filter(b => b.getBoundingClientRect().height < 44).map(b => b.outerHTML.slice(0, 60)))).toEqual([])
    await page.getByRole('button', { name: 'Assinar presença' }).click(); expect(await textosRuins(page, 'body *')).toEqual([])
  })
})

test.describe('Conforto da tela', () => {
  const TELAS = [['?item=' + ID(16)], ['?item=' + ID(16), p => acao(p, 'assinar').click()], ['?item=' + ID(14), p => acao(p, 'editar').click()], ['?item=' + ID(18)], ['?ver=agenda'], ['?comunicado=' + COM(2)], ['?comunicado=' + COM(3), p => cAcao(p, 'editar').click()], ['?comunicado=' + COM(1)]]
  for (const tema of ['claro', 'escuro']) for (const largura of [320, 390, 768, 1366]) test(`${largura} ${tema}: contraste, letra, toque e nada de lado`, async ({ page }) => {
    for (const [busca, faz] of TELAS) {
      await page.unrouteAll({ behavior: 'ignoreErrors' }); await mesa(page, { tema, largura, busca })
      await expect(page.locator(busca.includes('agenda') ? '.tf-dia-item' : busca.includes('comunicado') ? '#tc-ficha .imt-det-tit' : '#tf-ficha .imt-det-tit').first()).toBeVisible()
      if (faz) await faz(page)
      const nome = busca + (faz || '')
      expect(await textosRuins(page, '.fade-in *, #tf-ficha *, #tc-ficha *, .imt-janela *'), nome).toEqual([]); await naoRolaDeLado(page)
      const minimo = largura < 700 ? 40 : 24
      expect(await page.locator('#tf-ficha button:visible, #tc-ficha button:visible, .imt-janela button:visible, #tf-agenda button:visible').evaluateAll((l, m) => l.filter(b => !b.matches('.tf-ligacao') && b.getBoundingClientRect().height < m).map(b => `${b.textContent || b.ariaLabel} ${b.getBoundingClientRect().height}`), minimo), nome).toEqual([])
    }
  })
})
