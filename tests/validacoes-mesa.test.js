// Validação de Campo (Brigadas), Validação de Ninhos e Equipamentos do Biomonitor em colunas.
// Página real + banco falso com memória (tests/fixtures/validacoes.js, dados inventados).
// Executar: npx playwright test tests/validacoes-mesa.test.js   (servidor estático na raiz, porta 5500)
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
test.use({ timezoneId: 'America/Rio_Branco' })
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } })
const V = require('./fixtures/validacoes.js')
const textosRuins = require('./fixtures/contraste.js')
const { dia } = V

const linha = (page, id) => page.locator(`[data-imt-abrir="${id}"]`).first()
const abrirItem = async (page, id) => { await linha(page, id).click(); await expect(page.locator('.imt-det-topo')).toBeVisible() }
const acao = (page, a) => page.locator(`[data-imt-acao="${a}"]`).first()
const ok = page => page.locator('.imt-form [data-ok]')
const toast = (page, t) => expect(page.locator('body > div[style*="z-index: 9999"]', { hasText: t }).first()).toBeVisible()
const args = async (page, fn) => (await V.pedidos(page, fn)).map(r => r.args)
const responder = (page, nome) => page.getByRole('button', { name: nome, exact: true }).last().click()
const grupos = page => page.locator('.imt-grupo-h').evaluateAll(l => l.filter(e => e.getClientRects().length).map(e => e.innerText.replace(/\s+/g, ' ').trim()))
const atual = page => page.locator('[data-imt-abrir][aria-current="true"]').evaluateAll(l => l.filter(e => e.getClientRects().length).map(e => e.dataset.imtAbrir))
test.afterEach(({ page }) => { expect(page.__erros || []).toEqual([]) })

// ── Equipamentos ────────────────────────────────────────────────────
test('equipamentos: a fila separa o que pede decisão, e o número da aba conta só isso', async ({ page }) => {
  await V.equipamentos(page)
  await expect(linha(page, 'o:p1')).toBeVisible()
  expect((await grupos(page)).map(t => t.replace(/ (O monitor|Passou|Dentro).*/, ''))).toEqual(['Problema avisado 1', 'Devolução atrasada 1', 'Cautela para validar 1', 'Com os monitores 1', 'Encerradas 2'])
  await expect(page.locator('#beq-n-movimento')).toHaveText('3')
  await expect(page.locator('#beq-frase')).toHaveText('6 equipamentos · 1 disponível · 4 com monitores · 1 em manutenção')
})

test('equipamentos: validar a cautela manda o prazo ajustado e passa para a seguinte', async ({ page }) => {
  await V.equipamentos(page)
  await abrirItem(page, 'c:k1')
  await acao(page, 'validar').click()
  await page.fill('#beq-prazo', dia(20))
  await ok(page).click()
  await toast(page, 'Cautela validada')
  expect(await args(page, 'biomonitor_validar_cautela')).toEqual([{ p_cautela_id: 'k1', p_nova_data_prevista: dia(20) }])
  await expect(page.locator('#beq-n-movimento')).toHaveText('2')
})

test('equipamentos: a devolução pode ser de uma parte, e nada marcado não grava', async ({ page }) => {
  await V.equipamentos(page)
  await abrirItem(page, 'c:k1')
  await page.locator('.imt-docs [data-imt-acao="devolver"]').click()
  for (const c of await page.locator('.beq-marcar input').all()) await c.uncheck()
  await ok(page).click()
  await toast(page, 'Marque o que voltou')
  expect(await args(page, 'biomonitor_devolver_equipamentos')).toEqual([])
  await page.locator('.beq-marcar input[value="0002"]').check()
  await page.fill('#beq-obs', 'Voltou limpa')
  await ok(page).click()
  await toast(page, 'Devolução registrada')
  expect(await args(page, 'biomonitor_devolver_equipamentos')).toEqual([{ p_cautela_id: 'k1', p_equipamento_ids: ['0002'], p_observacao: 'Voltou limpa' }])
  await expect(page.locator('.imt-linha', { has: linha(page, 'c:k1') })).toContainText('Voltou uma parte')
})

test('equipamentos: problema com o bem ainda na mão do monitor não oferece "Disponível"', async ({ page }) => {
  await V.equipamentos(page)
  await abrirItem(page, 'o:p1')
  await acao(page, 'tratar').click()
  await expect(page.locator('#beq-fica option')).toHaveText(['Continua como está', 'Vai para manutenção', 'Baixar (perda ou extravio confirmado)'])
  await page.selectOption('#beq-fica', 'manutencao')
  await ok(page).click()
  await toast(page, 'Problema resolvido')
  expect(await args(page, 'biomonitor_tratar_ocorrencia_equipamento')).toEqual([{ p_ocorrencia_id: 'p1', p_novo_status: 'resolvida', p_novo_status_equipamento: 'manutencao' }])
})

test('equipamentos: foi para manutenção ainda com o monitor: não dá para liberar antes da devolução, e ela não apaga a manutenção', async ({ page }) => {
  const tab = V.patrimonio(); tab.equip[0].status = 'manutencao'
  await V.equipamentos(page, { tab, busca: '?item=0001' })
  await expect(page.locator('#beq-equipamentos')).toContainText('ainda está na cautela de Monitora Um')
  await expect(acao(page, 'liberar')).toHaveCount(0)
  await acao(page, 'editar').click()
  await expect(page.locator('#eq-status')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await acao(page, 'ver-cautela').click()
  await page.locator('.imt-docs [data-imt-acao="devolver"]').click()
  await expect(page.locator('.imt-form')).toContainText('já está em manutenção ou baixado continua assim')
  await ok(page).click()
  await toast(page, 'Devolução registrada')
  await expect(page.locator('#beq-frase')).toHaveText('6 equipamentos · 2 disponíveis · 2 com monitores · 2 em manutenção')
  await page.locator('[data-modo="equipamentos"]').click()
  await page.locator('#beq-equipamentos [data-imt-abrir="0001"]').click()
  await expect(acao(page, 'liberar')).toBeVisible()                                // voltou: agora, sim
})

test('equipamentos: editar um que está com monitor não mexe na situação; os outros, sim', async ({ page }) => {
  await V.equipamentos(page, { busca: '?item=0001' })
  await acao(page, 'editar').click()
  await expect(page.locator('#eq-status')).toHaveCount(0)
  await expect(page.locator('#eq-e-imei')).toHaveValue('123')
  await page.fill('#eq-plaqueta', '9001')
  await page.click('#btn-salvar-equip')
  await toast(page, 'Equipamento salvo')
  const [g] = await args(page, 'biomonitor_equipamentos.update')
  expect(g).toMatchObject({ plaqueta: '9001', especificacoes: { imei: '123' } })
  expect('status' in g).toBe(false)
  await expect(page.locator('#beq-ficha-cat')).toContainText('9001')
  await page.locator('#beq-equipamentos [data-imt-abrir="0004"]').click()
  await acao(page, 'editar').click()
  await expect(page.locator('#eq-status')).toHaveValue('manutencao')
})

test('equipamentos: cadastro novo com foto; a segunda tentativa não manda a foto de novo', async ({ page }) => {
  await V.equipamentos(page, { busca: '?ver=equipamentos', falha: { 'biomonitor_equipamentos.insert': 'sem sinal' } })
  await page.locator('[data-beq="novo"]').click()
  await page.click('#btn-salvar-equip')
  await toast(page, 'Diga o que é')
  await page.fill('#eq-descricao', 'Trena'); await page.selectOption('#eq-grupo', 'g1'); await page.selectOption('#eq-categoria', 'gps')
  await page.fill('#eq-e-imei', '77')
  await page.setInputFiles('#eq-foto', __dirname + '/fixtures/agua-teste.jpg')
  await page.click('#btn-salvar-equip')
  await toast(page, 'sem sinal')
  await page.evaluate(() => { delete window.__FALHA['biomonitor_equipamentos.insert'] })
  await page.click('#btn-salvar-equip')
  await toast(page, 'Equipamento salvo')
  expect(await args(page, 'storage.upload')).toHaveLength(1)
  const [g] = await args(page, 'biomonitor_equipamentos.insert')
  expect(g).toMatchObject({ descricao: 'Trena', categoria: 'gps', grupo_id: 'g1', status: 'disponivel', especificacoes: { imei: '77' } })
  expect(g.foto_url).toContain('/biomonitor-fotos/equipamentos/')
  await expect(page.locator('.imt-det-tit').last()).toHaveText('Trena')
})

test('equipamentos: do equipamento para a cautela dele, com o endereço certo para abrir de novo', async ({ page }) => {
  await V.equipamentos(page, { busca: '?ver=equipamentos' })
  await page.locator('#beq-equipamentos [data-imt-abrir="0003"]').click()
  await page.locator('#beq-equipamentos [data-imt-acao="ver-cautela"]').click()
  await expect(page.locator('[data-modo="movimento"]')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => atual(page)).toEqual(['c:k2'])
  await expect.poll(() => page.url()).toContain('item=c%3Ak2')
  expect(page.url()).not.toContain('ver=')
})

test('equipamentos: parte que não carregou é dita na tela', async ({ page }) => {
  await V.equipamentos(page, { falha: { vw_biomonitor_ocorrencias_equipamento: 'sem acesso' } })
  await expect(page.locator('#beq-falha')).toContainText('Os problemas avisados não carregaram')
  await expect(linha(page, 'c:k1')).toBeVisible()
})

// ── Ninhos ──────────────────────────────────────────────────────────
test('ninhos: validar pede confirmação; cancelar não grava, confirmar grava uma vez e abre o seguinte', async ({ page }) => {
  await V.ninhos(page)
  await abrirItem(page, 'n2')
  await acao(page, 'validar').click()
  const j = page.getByRole('alertdialog').or(page.getByRole('dialog', { name: /Validar/ }))
  await expect(j).toContainText('Validar o ninho PT-TR-2026-002?')
  await expect(j).toContainText('Praia: Praia Teste. Ovos: 21.')
  await responder(page, 'Cancelar')
  expect(await args(page, 'ninhos_quelonios.update')).toEqual([])
  await acao(page, 'validar').click()
  await responder(page, 'Validar')
  await toast(page, 'Ninho validado')
  const g = await args(page, 'ninhos_quelonios.update')
  expect(g).toHaveLength(1)
  expect(g[0]).toMatchObject({ status_validacao: 'validado', motivo_rejeicao: null, validado_por: V.EU })
  await expect.poll(() => atual(page)).toEqual(['n3'])
})

test('ninhos: correção e rejeição exigem o motivo; UPDATE recusado pelo acesso não vira "salvo"', async ({ page }) => {
  await V.ninhos(page, { recusa: ['ninhos_quelonios'] })
  await abrirItem(page, 'n2')
  await acao(page, 'em_correcao').click()
  await ok(page).click()
  await toast(page, 'Escreva o que precisa mudar')
  await page.fill('#bnv-motivo', 'Confira os ovos')
  await ok(page).click()
  await toast(page, 'você não pode mudar este registro')
  await expect(page.locator('#bnv-motivo')).toHaveValue('Confira os ovos')
  await responder(page, 'Cancelar')
  await responder(page, 'Descartar')
  await acao(page, 'rejeitado').click()
  await expect(ok(page)).toHaveClass(/btn-danger/)
})

test('ninhos: a ficha junta ovos, visitas, transferência e alerta, e texto de campo não vira HTML', async ({ page }) => {
  await V.ninhos(page)
  await abrirItem(page, 'n1')
  const f = page.locator('.imt-det')
  await expect(f).toContainText('hoje é o nº PB-TR-2026-014')
  await expect(f.locator('.imt-ev')).toHaveCount(3)
  await expect(f).toContainText('Transferido → Praia Berçário')
  await f.locator('.bnv-visita summary').click()
  await expect(f.locator('.bnv-visita')).toContainText('Tela de proteção')
  await expect(f.locator('.imt-fotos figcaption')).toHaveText(['Encontro, 18/09/2026', 'Encontro, 18/09/2026', 'Transferência, 22/09/2026'])
  await abrirItem(page, 'n2')
  await expect(f).toContainText('Areia quente demais')
  await expect(f).toContainText('<b>raiz</b>')
  await abrirItem(page, 'n4')
  await expect(f).toContainText('Pediu correção')
})

test('ninhos: histórico que não carregou é avisado antes da decisão', async ({ page }) => {
  await V.ninhos(page, { falha: { visitas_ninho: 'sem sinal' } })
  await abrirItem(page, 'n1')
  await expect(page.locator('.imt-det')).toContainText('Parte do histórico não carregou')
})

test('ninhos: o ninho levado responde pela praia de origem e pela de hoje, e o número do filtro é o das linhas', async ({ page }) => {
  await V.ninhos(page)
  await page.locator('[data-imt="filtros-abrir"]').click()
  const praia = page.locator('.imt-fac', { hasText: 'Praia' }).locator('select')
  const ops = await praia.locator('option').allTextContents()
  expect(ops.join('|')).toMatch(/Praia Berçário \(?2\)?/)
  expect(ops.join('|')).toMatch(/Praia Teste \(?7\)?/)
  await praia.selectOption({ index: ops.findIndex(o => o.startsWith('Praia Berçário')) })
  await expect(page.locator('.imt-linha')).toHaveCount(2)
})

test('ninhos: o link do relatório abre só os que a contagem não fecha, e a ficha diz a diferença', async ({ page }) => {
  await V.ninhos(page, { busca: '?marca=conta' })
  await expect(page.locator('.imt-linha')).toHaveCount(1)
  await expect(page.locator('.imt-linha')).toContainText('Contagem não fecha')
  await abrirItem(page, 'n6')
  await expect(page.locator('#bnv-ficha')).toContainText('5 ovos contados a mais que a postura')
})

test('ninhos: corrigir o nascimento mostra a conta na hora, grava só depois da confirmação e fica no histórico', async ({ page }) => {
  await V.ninhos(page, { busca: '?item=n6' })
  await expect(acao(page, 'nascimento')).toBeVisible()
  await expect(page.locator('[data-imt-acao="nascimento"]')).toHaveCount(1)   // um botão só, no passo
  await acao(page, 'nascimento').click()
  await expect(page.locator('#bnv-n-conta')).toHaveText('21 ovos menos 1 perdido antes, 25 contados: sobram 5 ovos.')
  await page.fill('#bnv-n-vivos', '')
  await expect(page.locator('#bnv-n-conta')).toContainText('Preencha todos os números')
  await ok(page).click()
  await toast(page, 'Preencha todos os números')
  await page.fill('#bnv-n-vivos', '14')
  await page.fill('#bnv-n-nao_nascidos', '4')
  await expect(page.locator('#bnv-n-conta')).toHaveText('21 ovos menos 1 perdido antes, 19 contados: falta 1 ovo.')
  await ok(page).click()
  await responder(page, 'Cancelar')
  expect(await args(page, 'biomonitor_corrigir_nascimento')).toEqual([])
  await page.fill('#bnv-n-nao_nascidos', '5')
  await expect(page.locator('#bnv-n-conta')).toContainText('a conta fecha')
  await ok(page).click()
  await toast(page, 'Nascimento corrigido')
  expect(await args(page, 'biomonitor_corrigir_nascimento')).toEqual([{ p_ninho_id: 'n6', p_data: dia(-20), p_postura: 21, p_vivos: 14, p_mortos: 1, p_nao_nascidos: 5, p_motivo: 'Ficha de campo',
    p_antes: { data: dia(-20), postura: 21, vivos: 15, mortos: 1, nao_nascidos: 9 } }])
  await expect(page.locator('#bnv-ficha')).toContainText('Vivos: 15 → 14 · Não nasceram: 9 → 5')
  await expect(page.locator('#bnv-ficha')).not.toContainText('a mais que a postura')
  await acao(page, 'nascimento').click()   // continua podendo corrigir, agora pela seção Nascimento
  await ok(page).click()
  await toast(page, 'Nada mudou')
})

test('ninhos: contagem conferida e mantida sai da lista; recusa do banco não perde o que foi digitado', async ({ page }) => {
  await V.ninhos(page, { busca: '?marca=conta', erros: { biomonitor_corrigir_nascimento: 'outra pessoa mudou este ninho agora há pouco.' } })
  await abrirItem(page, 'n6')
  await acao(page, 'nascimento').click()
  await page.fill('#bnv-n-motivo', 'Caderno do monitor')
  await ok(page).click()
  await responder(page, 'Manter')
  await toast(page, 'outra pessoa mudou este ninho')
  await expect(page.locator('#bnv-n-motivo')).toHaveValue('Caderno do monitor')
  await page.evaluate(() => { window.__ERROS = {} })
  await ok(page).click()
  await responder(page, 'Manter')
  await toast(page, 'Contagem conferida')
  await expect(page.locator('.imt-linha')).toHaveCount(0)
})

test('ninhos: quem só vê o Biomonitor não corrige o nascimento', async ({ page }) => {
  await V.ninhos(page, { perfil: 'tecnico', tab: { perms: [{ chave: 'biomonitor', nivel: 'visualizar' }] }, busca: '?item=n6' })
  await expect(page.locator('#bnv-ficha')).toContainText('A contagem do nascimento não fecha')
  await expect(page.locator('[data-imt-acao="nascimento"]')).toHaveCount(0)
})

test('ninhos: posição estimada não vem escrita; trocar a praia avisa e muda o número', async ({ page }) => {
  await V.ninhos(page, { busca: '?item=n8' })
  await acao(page, 'local').click()
  await expect(page.locator('#bnv-lat')).toHaveValue('')
  await expect(page.locator('.imt-form')).toContainText('A posição de hoje é estimada')
  await ok(page).click()
  await toast(page, 'Nada mudou')
  await page.fill('#bnv-lat', '-9.2')
  await ok(page).click()
  await toast(page, 'Preencha a latitude e a longitude')
  await page.fill('#bnv-lat', '')
  await page.selectOption('#bnv-praia', 'pr2')
  await expect(page.locator('#bnv-praia-aviso')).toBeVisible()
  await ok(page).click()
  await responder(page, 'Trocar a praia')
  await toast(page, 'PD-TR-2026-030')
  expect(await args(page, 'biomonitor_corrigir_localizacao_ninho')).toEqual([{ p_ninho_id: 'n8', p_praia_id: 'pr2', p_lat: null, p_lng: null, p_precisao_gps_m: null }])
})

test('ninhos: tirar e pôr foto do encontro; sair sem salvar pergunta', async ({ page }) => {
  await V.ninhos(page)
  await abrirItem(page, 'n2')
  await acao(page, 'fotos').click()
  await page.locator('[data-tirar="0"]').click()
  await linha(page, 'n3').click()
  await responder(page, 'Continuar digitando')
  await page.setInputFiles('#bnv-arq', __dirname + '/fixtures/agua-teste.jpg')
  await expect(page.locator('#bnv-fotos img')).toHaveCount(2)
  await ok(page).click()
  await toast(page, 'Fotos salvas')
  const [g] = await args(page, 'ninhos_quelonios.update')
  expect(Object.keys(g)).toEqual(['foto_urls'])
  expect(g.foto_urls).toHaveLength(2)
  expect(g.foto_urls[1]).toContain('/biomonitor-fotos/ninhos/uu2_mesa_')
})

test('ninhos: técnico muda as fotos mas não reaplica a marca; quem não é da equipe vai para o painel', async ({ page }) => {
  await V.ninhos(page, { perfil: 'tecnico' })
  await abrirItem(page, 'n2')
  await expect(acao(page, 'validar')).toBeVisible()
  await expect(acao(page, 'fotos')).toBeVisible()
  await expect(acao(page, 'marca')).toHaveCount(0)
  await V.ninhos(page, { perfil: 'visualizador' })
  await expect(page).toHaveURL(/dashboard/)
})

// ── Campo ───────────────────────────────────────────────────────────
test('campo: os grupos dizem de quem é a vez, com o corrigido em primeiro', async ({ page }) => {
  await V.campo(page)
  await expect(linha(page, 'r4')).toBeVisible()
  expect((await grupos(page)).map(t => t.replace(/ (O brigadista|Confira|Registro já|Correção).*/, ''))).toEqual(['Voltou corrigido 1', 'Para analisar 3', 'Falta confirmar a espécie 1', 'Com o brigadista 1', 'Validados 2'])
  await expect(page.locator('.imt-pe')).toContainText('Ver os decididos há mais de 3 meses (1)')
  await abrirItem(page, 'r4')
  await expect(page.locator('.imt-passo')).toContainText('Marque o lugar certo no mapa')
  await expect(page.locator('.imt-evs').last()).toContainText('13/12/26, 09:00')       // hora do Acre, sem somar fuso
  await expect(page.locator('.imt-evs').last()).toContainText('Mudou: localização')
})

test('atividade criada na mesa aparece pelo nome do cadastro, na validação e no relatório', async ({ page }) => {
  const registros = [V.registro(1, { atividade: 'ronda_a_noite' }), V.registro(2, { atividade: 'avaliacao_dano' })]
  await V.campo(page, { tab: { registros } })
  await expect(linha(page, 'r1')).toContainText('Ronda à noite')
  await expect(linha(page, 'r2')).toContainText('Avaliação de dano')
  await V.abrir(page, 'relatorios-brigadas', { fontes: { vw_registros_validacao: 'registros', atividades_campo_catalogo: 'atividades' }, tab: { registros, atividades: V.brigadas().atividades } })
  await expect.poll(() => page.evaluate(() => [brigAtividade('ronda_a_noite'), _registros.length])).toEqual(['Ronda à noite', 2])
  const [csv] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportarCSV())])
  expect(fs.readFileSync(await csv.path(), 'utf8')).toMatch(/Ronda à noite[\s\S]*Avaliação de dano/)
})

test('campo: validar com veredito e observação; motivo obrigatório para correção', async ({ page }) => {
  await V.campo(page)
  await abrirItem(page, 'r3')
  await acao(page, 'requer_correcao').click()
  await ok(page).click()
  await toast(page, 'Escreva o que precisa mudar')
  await page.locator('[data-imt="cancelar-form"]').click()
  await acao(page, 'validar').click()
  await page.getByLabel('Confirmado', { exact: true }).check()
  await page.fill('#vca-motivo', 'Conferido no satélite')
  await ok(page).click()
  await toast(page, 'Registro validado')
  expect(await args(page, 'validar_registro_campo')).toEqual([{ p_id: 'r3', p_status: 'validado', p_motivo: 'Conferido no satélite', p_veredito: 'confirmado', p_geom: null }])
  await expect.poll(() => atual(page)).toEqual(['r2'])
})

test('campo: a imagem da NASA abre no dia do registro, com o satélite que respondeu', async ({ page }) => {
  await V.campo(page)
  const pedidos = []
  await page.route('**/gibs.earthdata.nasa.gov/**', r => { const u = r.request().url(); pedidos.push(u); return /NOAA20/.test(u) ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' }) })
  await abrirItem(page, 'r3')
  await page.locator('.vcm-mais summary').click()
  await expect(page.locator('#vcm-nasa-dia')).toHaveValue('2026-12-13')
  await page.getByLabel('O que o satélite viu no dia (NASA)').check()
  await expect(page.locator('#vcm-nasa-aviso')).toHaveText('Satélite NOAA-21.')       // o primeiro não tinha imagem
  expect(pedidos.at(-1)).toContain('LAYERS=VIIRS_NOAA21_Thermal_Anomalies_375m_All')
  expect(pedidos.at(-1)).toContain('TIME=2026-12-13')
  await page.getByLabel('O que o satélite viu no dia (NASA)').uncheck()
  await expect(page.locator('#vcm-nasa-aviso')).toHaveText('')
})

test('campo: contorno corrigido vai com a decisão, e sair antes dela pergunta', async ({ page }) => {
  await V.campo(page)
  await abrirItem(page, 'r3')
  await expect(page.locator('#vcm-focos')).toHaveText(/2 focos de calor/)
  await expect(page.locator('[data-vcm="desfazer"]')).toBeHidden()
  await page.locator('[data-vcm="editar"]').click()
  const ponto = page.locator('.leaflet-editing-icon').first(), c = await ponto.boundingBox()
  await page.mouse.move(c.x + 4, c.y + 4); await page.mouse.down(); await page.mouse.move(c.x + 34, c.y - 26, { steps: 5 }); await page.mouse.up()
  await expect(page.locator('#vcm-area')).toContainText('Contorno corrigido')
  await linha(page, 'r2').click()
  await responder(page, 'Continuar digitando')
  await acao(page, 'validar').click()                                             // agir no mesmo registro não pergunta nada
  await expect(page.locator('.imt-form')).toContainText('O contorno que você corrigiu no mapa vai junto')
  await ok(page).click()
  await toast(page, 'Registro validado')
  const [g] = await args(page, 'validar_registro_campo')
  expect(g.p_geom.type).toBe('Polygon')
  await expect.poll(() => atual(page)).toEqual(['r2'])                             // e não pergunta de novo depois de gravar
})

test('campo: desfazer o contorno volta ao que veio do app', async ({ page }) => {
  await V.campo(page)
  await abrirItem(page, 'r3')
  await page.locator('[data-vcm="editar"]').click()
  const c = await page.locator('.leaflet-editing-icon').first().boundingBox()
  await page.mouse.move(c.x + 4, c.y + 4); await page.mouse.down(); await page.mouse.move(c.x + 34, c.y + 24, { steps: 5 }); await page.mouse.up()
  await page.locator('[data-vcm="desfazer"]').click()
  await expect(page.locator('#vcm-area')).toHaveText('Área estimada 3 ha · medida no app 2,8 ha')
  await expect(page.locator('.leaflet-editing-icon')).toHaveCount(0)
  await linha(page, 'r2').click()
  await expect.poll(() => atual(page)).toEqual(['r2'])
})

test('campo: o mapa abre em tela cheia por cima de tudo, também na gaveta, e o Esc volta só um passo', async ({ page }) => {
  await V.campo(page, { largura: 390, altura: 844 })
  await linha(page, 'r3').click()
  await page.locator('[data-vcm="cheia"]').click()
  const m = await page.locator('#vcm').evaluate(e => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(195, 300); return { x: r.x, y: r.y, w: r.width, h: r.height, pai: e.parentElement.tagName, porCima: e.contains(t), fundo: getComputedStyle(e).backgroundColor } })
  expect(m).toMatchObject({ x: 0, y: 0, w: 390, h: 844, pai: 'BODY', porCima: true })
  expect(m.fundo).not.toMatch(/rgba/)
  expect(await page.evaluate(() => VCM.mapa.getSize().y)).toBeGreaterThan(400)      // o mapa acompanhou o tamanho novo
  await page.keyboard.press('Escape')
  await expect(page.locator('.imt-det #vcm')).toHaveCount(1)
  await expect(page.locator('.imt-gaveta.aberta')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('.imt-gaveta.aberta')).toHaveCount(0)
})

test('campo: o vento da sugestão é o da hora do fogo, no Acre', async ({ page }) => {
  await V.campo(page)
  // Fonte de vento falsa: a direção é a hora de Londres × 10. Como a verdadeira, responde na hora pedida (timezone).
  await page.route('**/api/geo?svc=meteo*', r => {
    const local = new URL(r.request().url()).searchParams.get('timezone') === 'auto', time = [], dir = [], vel = []
    for (let h = 0; h < 96; h++) {
      const t = new Date(Date.UTC(2026, 11, 12, h))
      time.push(new Date(t - (local ? 5 * 36e5 : 0)).toISOString().slice(0, 16)); dir.push(t.getUTCHours() * 10); vel.push(8)
    }
    return r.fulfill({ json: { hourly: { time, wind_direction_10m: dir, wind_speed_10m: vel } } })
  })
  await abrirItem(page, 'r3')                                                      // fogo em 13/12 às 10h do Acre = 15h de Londres
  await acao(page, 'area-sugerir').click()
  await expect(page.locator('.imt-form')).toContainText('o contorno é aproximado')
  expect((await args(page, 'sugerir_area_evitada'))[0]).toMatchObject({ p_vento_dir_graus: 150, p_vento_kmh: 8 })
})

test('campo: área evitada sugerida, ajustada, salva e excluída sem perder a posição do mapa', async ({ page }) => {
  await V.campo(page)
  await abrirItem(page, 'r3')
  await expect(page.locator('#vce')).toContainText('43,5 ha protegidos')
  await acao(page, 'area-sugerir').click()
  await expect(page.locator('.imt-form')).toContainText('o contorno é aproximado')
  await page.fill('#vce-desc', 'Lado do igarapé')
  await linha(page, 'r2').click()
  await responder(page, 'Continuar digitando')
  await ok(page).click()
  await toast(page, 'Área salva')
  const [g] = await args(page, 'salvar_area_evitada')
  expect(g).toMatchObject({ p_registro_id: 'r3', p_descricao: 'Lado do igarapé', p_id: null, p_metodo: 'sugerido' })
  await expect(page.locator('.vce-areas li')).toHaveCount(2)
  await expect(page.locator('.leaflet-editing-icon')).toHaveCount(0)               // o desenho solto saiu do mapa
  await page.locator('[data-imt-acao="area-editar"]').first().click()
  await expect(page.locator('#vce-desc')).toHaveValue('Margem do igarapé')
  await ok(page).click()
  await toast(page, 'Área salva')
  expect((await args(page, 'salvar_area_evitada'))[1]).toMatchObject({ p_id: 'ar1', p_metodo: 'manual', p_memoria: null })
  await page.locator('[data-imt-acao="area-excluir"]').first().click()
  await responder(page, 'Excluir')
  await toast(page, 'Área excluída')
  await expect(page.locator('.vce-areas li')).toHaveCount(1)
})

test('campo: desenhar área e cancelar não deixa lápis nem desenho no mapa', async ({ page }) => {
  await V.campo(page)
  await abrirItem(page, 'r3')
  await acao(page, 'area-desenhar').click()
  await ok(page).click()
  await toast(page, 'Desenhe a área no mapa')
  const b = await page.locator('#vcm-mapa').boundingBox()
  for (const [x, y] of [[60, 60], [160, 60], [160, 160], [60, 60]]) { await page.mouse.click(b.x + x, b.y + y); await page.waitForTimeout(120) }   // a ferramenta ignora toques colados
  await expect(page.locator('#vce-area')).toContainText(/Área: .+ ha/)
  await responder(page, 'Cancelar')
  await responder(page, 'Descartar')
  await expect(page.locator('.leaflet-editing-icon')).toHaveCount(0)
  expect(await args(page, 'salvar_area_evitada')).toEqual([])
})

test('campo: conferir a espécie pelo catálogo grava o vínculo e quem confirmou; técnico só corrige', async ({ page }) => {
  await V.campo(page)
  await abrirItem(page, 'r6')
  await expect(page.locator('.imt-passo')).toContainText('Falta dizer se a espécie está certa')
  await acao(page, 'animal').click()
  await page.fill('#vcb-cientifico', 'boa')
  await page.locator('#vcb-achados button').click()
  await expect(page.locator('#vcb-cientifico')).toHaveValue('Boa constrictor')
  await ok(page).click()
  await toast(page, 'Espécie confirmada')
  expect((await args(page, 'registro_fauna.update'))[0]).toMatchObject({ especie_id: 'e2', nome_cientifico: 'Boa constrictor', classe: 'reptil', quantidade: 1, identificacao_confirmada: true, identificado_por: V.EU })
  await V.campo(page, { perfil: 'tecnico' })
  await abrirItem(page, 'r6')
  await expect(page.locator('.imt-passo')).toContainText('Falta o biólogo confirmar')
  await acao(page, 'animal').click()
  await expect(page.locator('#vcb-confirma')).toHaveCount(0)
  await page.fill('#vcb-quantidade', '2')
  await ok(page).click()
  await toast(page, 'Dados do animal salvos')
  expect('identificacao_confirmada' in (await args(page, 'registro_fauna.update'))[0]).toBe(false)
})

test('campo: criar ocorrência só em registro validado; biólogo não rejeita nem cria', async ({ page }) => {
  await V.campo(page)
  await abrirItem(page, 'r3')
  await expect(acao(page, 'ocorrencia')).toHaveCount(0)
  await abrirItem(page, 'r8')
  await expect(page.locator('.imt-det a[href="mapa.html?ocorrencia=oc1"]')).toBeVisible()
  await abrirItem(page, 'r7')
  await acao(page, 'ocorrencia').click()
  await ok(page).click()
  await toast(page, 'Escreva o título')
  await page.fill('#vca-titulo', 'Fogo no ramal'); await page.selectOption('#vca-sev', 'alta')
  await ok(page).click()
  await toast(page, 'Ocorrência criada')
  expect(await args(page, 'promover_registro_a_ocorrencia')).toEqual([{ p_rc_id: 'r7', p_titulo: 'Fogo no ramal', p_severidade: 'alta' }])
  await expect(page.locator('.imt-det a[href="mapa.html?ocorrencia=oc9"]')).toBeVisible()
  await V.campo(page, { perfil: 'biologo' })
  await abrirItem(page, 'r8')
  await expect(page.locator('[data-imt-acao="rejeitado"], [data-imt-acao="ocorrencia"]')).toHaveCount(0)
  await expect(acao(page, 'requer_correcao')).toBeVisible()
})

test('campo: nome e CPF de participante só aparecem a pedido; sem GPS a ficha diz; outro perfil não entra', async ({ page }) => {
  await V.campo(page)
  await abrirItem(page, 'r7')
  await expect(page.locator('.vca-gente td').first()).toBeHidden()
  await page.locator('.vca-gente summary').click()
  await expect(page.locator('.vca-gente td').first()).toHaveText('Participante Um')
  await abrirItem(page, 'r1')
  await expect(page.locator('.imt-det')).toContainText('veio sem GPS')
  await expect(page.locator('#vcm-mapa')).toHaveCount(0)
  await V.campo(page, { perfil: 'visualizador' })
  await expect(page.locator('.alert')).toContainText('Acesso restrito')
})

// ── As três ─────────────────────────────────────────────────────────
test('o visor de fotos passa de uma para outra e devolve o foco', async ({ page }) => {
  await V.ninhos(page)
  await abrirItem(page, 'n1')
  await page.locator('.imt-fotos a').nth(1).click()
  const visor = page.locator('.imt-visor')
  await expect(visor).toContainText('2 de 3')
  await page.keyboard.press('ArrowRight')
  await expect(visor.locator('.modal-title')).toHaveText('Transferência, 22/09/2026')
  await page.keyboard.press('Escape')
  await expect(visor).toHaveCount(0)
  await expect(page.locator('.imt-fotos a').nth(1)).toBeFocused()
})

test('o número de cada filtro é o das linhas depois do clique, nas três telas', async ({ page }) => {
  for (const [abrir, busca] of [[V.campo], [V.ninhos], [V.equipamentos], [V.equipamentos, '?ver=equipamentos']]) {
    await abrir(page, { busca: busca || '' })
    await page.locator('.imt-linha:visible').first().waitFor()
    const erro = await page.evaluate(async () => {
      const raiz = [...document.querySelectorAll('.imt')].find(e => e.offsetParent), ruins = []
      const abrirF = raiz.querySelector('[data-imt="filtros-abrir"]')
      if (abrirF && abrirF.offsetParent) abrirF.click()
      for (const op of [...raiz.querySelectorAll('.imt-op')].map(b => [b.dataset.imtOp, b.dataset.v])) {
        const bt = () => raiz.querySelector(`.imt-op[data-imt-op="${op[0]}"][data-v="${CSS.escape(op[1])}"]`), n = parseInt(bt().querySelector('.imt-n').textContent, 10)
        bt().click()
        const linhas = raiz.querySelectorAll('.imt-linha').length
        if (linhas !== n) ruins.push(`${op.join('=')}: diz ${n}, mostra ${linhas}`)
        bt().click()
      }
      return ruins
    })
    expect(erro).toEqual([])
  }
})

const CASOS = [['campo', 'r3', 'validar'], ['campo', 'r3', 'area-sugerir'], ['campo', 'r7', null], ['campo', 'r6', 'animal'], ['ninhos', 'n1', 'local'], ['ninhos', 'n6', 'nascimento'], ['ninhos', 'n2', 'fotos'], ['ninhos', 'n6', 'rejeitado'], ['equipamentos', 'c:k1', 'validar'], ['equipamentos', 'o:p1', 'tratar'], ['equipamentos', '0001', 'editar']]
for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390, 320]) {
  test(`letra, contraste, largura e alvo de toque nas três telas — ${largura}px ${tema}`, async ({ page }) => {
    test.setTimeout(120000)
    for (const [tela, item, a] of CASOS) {
      await V[tela](page, { tema, largura, busca: `?item=${item}` })
      if (largura < 700) await page.locator('.imt-gaveta.aberta').waitFor(); else await page.locator('.imt-det-topo').last().waitFor()
      if (a) { await page.locator(`[data-imt-acao="${a}"]`).first().click(); await expect(page.locator('.imt-form [data-ok], .imt-janela [data-ok]').first()).toBeVisible() }
      await page.waitForTimeout(250)
      expect.soft(await textosRuins(page, ':is(.fade-in, .imt-gaveta, .imt-ov) *:not(.sidebar-avatar):not(.leaflet-container *)'), `${tela} ${item} ${a}`).toEqual([])
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${tela} rola de lado`).toBeLessThanOrEqual(0)
      if (largura >= 700) continue
      const baixos = await page.locator(':is(.imt-gaveta.aberta, .imt-janela) :is(button, summary, select, input:not([type=checkbox]):not([type=radio]):not([type=file]), .btn)').evaluateAll(l => l.filter(e => e.getClientRects().length && !e.closest('.leaflet-container, .imt-evs')).map(e => [e.textContent.trim().slice(0, 24) || e.id, Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 38))
      expect.soft(baixos, `${tela} ${item} ${a}: baixo demais para o dedo`).toEqual([])
    }
  })
}
