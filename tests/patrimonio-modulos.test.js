// Patrimônio, etapa 3 (migration 467): o bem e o cadastro dele na Frota, no Biomonitor, nas Brigadas e na Água.
// Dados inventados. As regras do banco têm teste próprio: supabase/tests/patrimonio/local/30_modulos.sql.
const { test, expect } = require('@playwright/test')
const { abrir, pedidos, DADOS, BEM } = require('./fixtures/patrimonio.js')
const aparencia = require('./fixtures/aparencia.js')
const { veiculos } = require('./fixtures/frota-cadastros.js')
const { equipamentos } = require('./fixtures/validacoes.js')
const { brigadas } = require('./fixtures/cadastros.js')
const { pontos } = require('./fixtures/agua-cadastros.js')
const P = require('../js/patrimonio.js')
const avulso = nome => DADOS.gestora.dados.avulsos.find(a => a.nome === nome), idDe = a => `modulo:${a.modulo}:${a.registro}`
const FOTO = 'tests/fixtures/agua-teste.jpg'
const acao = (page, a) => page.locator(`[data-imt-acao="${a}"]`).filter({ visible: true }).first().click()
const salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]').filter({ visible: true }).last().click()
const ficha = page => page.locator('.imt-det').filter({ visible: true }).first()

// O que o banco responde para cada módulo: um cadastro já ligado e o que chegou e falta completar
const chegou = (n, x) => ({ id: 'bem' + n, codigo: 'SEMA-0000' + (30 + n), descricao: 'Bem de teste', marca: 'Marca P', modelo: 'P-1', serie: 'S-' + n, adquirido_em: '2026-11-03', categoria: 'maquinas', entrada: 'nota1', ...x })
const doModulo = (registro, espera, x = {}) => ({ gere: false, edita: true, ligados: { [registro]: { id: 'bem1', codigo: 'SEMA-000021', situacao: 'em_uso', setor: 'DEP', responsavel: 'Rita Responsável', ve: false } }, espera, ...x })
const CARRO = chegou(1, { descricao: 'Caminhonete cabine dupla', categoria: 'veiculos', serie: 'CHASSI-9' })
const GPS = [2, 3, 4].map(n => chegou(n, { descricao: 'GPS de mão', categoria: 'comunicacao' }))
const SOPRO = [5, 6].map(n => chegou(n, { descricao: 'Soprador costal', serie: null }))
const SONDA = chegou(7, { descricao: 'Sonda multiparâmetro' })
const ABRE = {
  'frota-veiculos': (page, o = {}) => veiculos(page, { ...o, tab: { patModulo: doModulo('v1', [CARRO]), ...o.tab } }),
  'biomonitor-equipamentos': (page, o = {}) => equipamentos(page, { ...o, tab: { patModulo: doModulo('0005', GPS), ...o.tab } }),
  'admin-brigadas': (page, o = {}) => brigadas(page, { ...o, tab: { patModulo: doModulo('q2', SOPRO), ...o.tab } }),
  'agua-pontos': (page, { tab, ...o } = {}) => pontos(page, { ...o, mudar: t => { t.patModulo = doModulo('s1', [SONDA]); Object.assign(t, tab) } }),
}

test.describe('regras (sem tela)', () => {
  test('quem retirou no aplicativo vale sobre "guardado"; ligado e sem responsável pede alguém', () => {
    const gps = BEM(9)
    expect([P.patVez(gps, '2026-12-16'), P.patSit(gps, '2026-12-16').rotulo, P.patHoje(gps.uso)]).toEqual(['sem', 'Com um monitor', 'Mario Monitor, até 21/12/2026'])
    expect(P.patSit({ ...gps, uso: { ...gps.uso, modulo: 'frota' } }, '2026-12-16').rotulo).toBe('Em viagem')
    expect(P.patPasso(DADOS.gestora.detalhes[gps.id], true).texto).toBe('Mario Monitor retirou pelo aplicativo do Biomonitor, até 21/12/2026. Ninguém responde pelo bem.')
  })
  test('linha da nota só casa com cadastro de módulo da mesma quantidade e do mesmo nome', () => {
    const l = P.patLinhasAvulsas(DADOS.gestora.dados.avulsos), casa = (descricao, quantidade) => P.patAvulsoDaLinha({ descricao, quantidade }, l)?.nome
    expect([casa('BARRACA CAMPING 4P', 1), casa('BARRACA CAMPING 4P', 2), casa('SOPRADOR COSTAL 65CC', 3), casa('LANTERNA DE CABECA', 1), casa('MOUSE', 1)]).toEqual(['Barraca de quatro pessoas', undefined, 'Soprador costal', undefined, undefined])
  })
})

test.describe('Controle de bens', () => {
  test('cadastro de módulo sem ficha entra na lista; dá para tirar, com motivo, e voltar', async ({ page }) => {
    await abrir(page, 'patrimonio')
    await expect(page.locator('[data-imt-grupo="avulso"]')).toContainText('Nos outros módulos, sem ficha')
    await page.locator('#patl-grupos').getByText('Barraca de quatro pessoas').click()
    await expect(ficha(page)).toContainText('Está no cadastro do Biomonitor e ainda não tem ficha')
    await expect(ficha(page).getByRole('link', { name: 'Abrir no Biomonitor' })).toHaveAttribute('href', `biomonitor-equipamentos.html?item=${avulso('Barraca de quatro pessoas').registro}`)
    await acao(page, 'fora'); await page.fill('#pz-motivo', 'É de outro órgão'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_modulo_fora')).map(x => x.args)).toEqual([{ p_modulo: 'biomonitor', p_registro: avulso('Barraca de quatro pessoas').registro, p_motivo: 'É de outro órgão' }])
    await expect(page.getByText('Lanterna de cabeça')).toHaveCount(0)
    await page.getByRole('button', { name: 'Mostrar 3 com baixa, com cadastro anulado ou fora do patrimônio' }).click()
    await page.getByText('Lanterna de cabeça').click()
    await expect(ficha(page)).toContainText('Fora do patrimônio: "Material de consumo"')
    await acao(page, 'voltar-avulso')
    await expect.poll(async () => (await pedidos(page, 'pat_modulo_fora')).at(-1).args.p_motivo).toBe(null)
  })
  test('ligar a um bem que já tem ficha oferece só os livres', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?item=' + idDe(avulso('Barraca de quatro pessoas')) })
    await acao(page, 'ligar-avulso')
    const ops = await page.locator('#pu-bem option').allTextContents()
    expect([ops.length, ops.some(o => o.includes('SEMA-000009')), ops.some(o => o.includes('SEMA-000010'))]).toEqual([14, false, false])   // o GPS já é do Biomonitor; o 10 foi anulado
    await page.selectOption('#pu-bem', BEM(4).id); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_modulo_ligar')).map(x => x.args)).toEqual([{ p_modulo: 'biomonitor', p_registro: avulso('Barraca de quatro pessoas').registro, p_bens: [BEM(4).id] }])
    expect(page.__erros).toEqual([])
  })
  test('cadastrar a partir do módulo: a linha vem preenchida, a quantidade tem de bater e a ficha sai ligada', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?item=' + idDe(avulso('Soprador costal')) })
    await expect(page.locator('[data-imt-acao="ligar-avulso"]')).toHaveCount(0)   // três unidades numa linha: só cadastrando
    await acao(page, 'cadastrar')
    await expect(page.locator('#pl-registro-0')).toHaveValue(`brigadas:${avulso('Soprador costal').registro}`)
    await expect(page.locator('.pat-ent')).toContainText('As 3 unidades ganham uma ficha cada')
    expect(await page.locator('#pl-descricao-0, #pl-quantidade-0, #pl-valor-0, #pl-categoria-0').evaluateAll(l => l.map(e => e.value))).toEqual(['Soprador costal', '3', '2.700,00', 'maquinas'])
    await page.selectOption('#pe-origem', 'sema'); await page.setInputFiles('#pl-foto-frente-0', FOTO); await page.fill('#pe-local', 'Depósito da sede'); await page.fill('#pe-chegada', '2026-12-01')
    await page.fill('#pl-quantidade-0', '2'); await salvar(page)
    await expect(page.locator('body')).toContainText('o cadastro das Brigadas tem 3 unidades')
    await page.fill('#pl-quantidade-0', '3'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_entrada')).length).toBe(1)
    const [{ args }] = await pedidos(page, 'pat_entrada')
    expect(args.p.linhas[0]).toMatchObject({ quantidade: 3, valor: 2700, registro: { modulo: 'brigadas', id: avulso('Soprador costal').registro } })
  })
  test('a foto que o módulo já tem entra sozinha', async ({ page }) => {
    await abrir(page, 'patrimonio', { mudar: D => { D.gestora.dados.avulsos[0].foto = 'http://supabase.falso/storage/v1/object/public/biomonitor-fotos/equipamentos/x.jpg' }, busca: '?item=' + idDe(avulso('Barraca de quatro pessoas')) })
    await acao(page, 'cadastrar')
    await expect(page.locator('.pat-ent .pat-fotos img')).toHaveCount(1)
    await expect(page.locator('#pe-chegada')).toHaveValue('2026-03-02')
  })
  test('na ficha: onde é usado, com quem está e o que falta completar', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?item=' + BEM(9).id })
    const f = ficha(page)
    for (const s of ['Com um monitor', 'Mario Monitor, até 21/12/2026', 'BIOEQ-2026-0001, Grupo Exemplo', 'retirou pelo aplicativo, ainda não devolveu']) await expect(f).toContainText(s)
    await expect(f).not.toContainText('Guardado em')
    await acao(page, 'desligar-modulo'); await page.fill('#pw-motivo', 'Era outro GPS'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_modulo_desligar')).map(x => x.args.p_motivo)).toEqual(['Era outro GPS'])
    await abrir(page, 'patrimonio', { busca: '?item=' + BEM(8).id })
    await expect(ficha(page)).toContainText('Separado para as Brigadas. Falta completar o cadastro lá.')
    await expect(ficha(page).getByRole('link', { name: 'Completar nas Brigadas' })).toHaveAttribute('href', `admin-brigadas.html?ver=equipamentos&bem=${BEM(8).id}`)
  })
  test('separar: a Frota só aparece para veículo; os iguais vão junto', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?item=' + BEM(4).id })
    await acao(page, 'levar')
    expect(await page.locator('#pv-modulo option').allTextContents()).toEqual(['Escolha…', 'Biomonitor', 'Brigadas', 'Qualidade da Água'])
    await page.selectOption('#pv-modulo', 'brigadas'); await page.locator('#pv-junto input').first().check(); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_bem_destinar')).map(x => [x.args.p_modulo, x.args.p_bens.length])).toEqual([['brigadas', 2]])
  })
  test('quem só consulta não vê os cadastros sem ficha nem os botões; Meus bens diz com quem está', async ({ page }) => {
    await abrir(page, 'patrimonio', { quem: 'fundo' })
    await expect(page.locator('#patl-grupos .imt-linha').first()).toBeVisible()
    await expect(page.locator('[data-imt-grupo="avulso"]')).toHaveCount(0)
    await expect(page.locator('[data-imt-acao="levar"]')).toHaveCount(0)
    await abrir(page, 'meus-bens', { quem: 'tecnico', mudar: D => { D.tecnico.meus.bens[0].uso = { modulo: 'frota', registro: 'v1', nome: 'Marca V', detalhe: 'placa ABC1D23', com: 'Moacir Motorista', ate: '2026-12-20' } } })
    await expect(page.locator('.pam-bem').first()).toContainText('Usado na Frota: Marca V, placa ABC1D23')
    await expect(page.locator('.pam-bem').first()).toContainText('Agora com Moacir Motorista, até 20/12/2026, em viagem')
    expect(page.__erros).toEqual([])
  })
})

test.describe('nas telas dos módulos', () => {
  test('Frota: o que chegou abre o cadastro com marca, modelo e chassi travados', async ({ page }) => {
    await ABRE['frota-veiculos'](page)
    await expect(page.locator('.pmo-espera')).toContainText('Caminhonete cabine dupla Marca P P-1')
    await page.locator('[data-pmo]').click()
    for (const [k, v] of [['marca', 'Marca P'], ['modelo', 'P-1'], ['chassi', 'CHASSI-9']]) { await expect(page.locator(`#vei-${k}`)).toBeDisabled(); await expect(page.locator(`#vei-${k}`)).toHaveValue(v) }
    await expect(page.locator('#vei-tipo')).toHaveValue('caminhonete')
    await page.fill('#vei-placa', 'nov1a23'); await page.fill('#vei-hodometro_km', '12'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'frota_veiculos.insert')).map(x => [x.args.placa, x.args.bem_id, x.args.hodometro_km, x.args.marca])).toEqual([['NOV1A23', 'bem1', 12, undefined]])
  })
  test('Frota: na ficha, o número do bem e quem responde; editar não deixa mudar o que é do bem', async ({ page }) => {
    await ABRE['frota-veiculos'](page, { busca: '?ver=veiculos&item=v1' })
    await expect(ficha(page)).toContainText('SEMA-000021'); await expect(ficha(page)).toContainText('Rita Responsável')
    await expect(ficha(page).getByRole('link', { name: 'Abrir no Patrimônio' })).toHaveCount(0)   // quem não vê o bem não recebe o link
    await acao(page, 'editar')
    await expect(page.locator('#vei-modelo')).toBeDisabled(); await expect(page.locator('#vei-placa')).toBeEnabled()
    await expect(page.locator('#vei-chassi')).toBeEnabled()   // o bem não tem o número: aqui ainda dá para informar
    await expect(page.locator('#vei-modelo-dica')).toHaveText('Vem do Patrimônio. A correção é feita lá.')
  })
  test('Biomonitor: três iguais entram de uma vez, cada um com o próprio bem', async ({ page }) => {
    await ABRE['biomonitor-equipamentos'](page, { busca: '?ver=equipamentos&bem=bem2' })
    await expect(page.locator('.imt-janela')).toContainText('Completar o cadastro no Biomonitor')
    expect(new URL(page.url()).searchParams.get('bem')).toBe(null)
    await expect(page.locator('#eq-plaqueta')).toHaveValue('SEMA-000032'); await expect(page.locator('#eq-plaqueta')).toBeDisabled()
    await expect(page.locator('#eq-categoria')).toHaveValue('gps'); await expect(page.locator('#eq-fornecedor')).toHaveCount(0)
    await page.selectOption('#eq-grupo', 'g1'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'biomonitor_equipamentos.insert')).map(x => x.args.bem_id)).toEqual(['bem2', 'bem3', 'bem4'])
  })
  test('Biomonitor: ligar um cadastro que já existia e desligar o errado', async ({ page }) => {
    await ABRE['biomonitor-equipamentos'](page, { busca: '?item=0004' })
    await expect(ficha(page)).toContainText('Sem ficha no Patrimônio. Quem cadastra é o gestor do patrimônio.')
    await acao(page, 'pmo-ligar'); await page.selectOption('#pmo-bem', 'bem3'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_modulo_ligar')).map(x => x.args)).toEqual([{ p_modulo: 'biomonitor', p_registro: '0004', p_bens: ['bem3'] }])
    await ABRE['biomonitor-equipamentos'](page, { busca: '?item=0005' })
    await acao(page, 'pmo-desligar'); await salvar(page)
    await expect(page.locator('body')).toContainText('Diga por que está desligando')
    await page.fill('#pmo-motivo', 'Trocado com outro'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_modulo_desligar')).map(x => x.args.p_registro)).toEqual(['0005'])
  })
  test('Brigadas: um bem por linha, sem quantidade nem valor', async ({ page }) => {
    await ABRE['admin-brigadas'](page, { busca: '?ver=equipamentos&bem=bem5' })
    await expect(page.locator('#ep-quantidade, #ep-valor_aquisicao')).toHaveCount(0)
    await expect(page.locator('#ep-descricao')).toHaveValue('Soprador costal'); await expect(page.locator('#ep-numero_serie')).toBeEnabled()
    await page.selectOption('#ep-brigada_id', 'b1'); await page.locator('#ep-todos').uncheck(); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'equipamentos_brigada.insert')).map(x => [x.args.bem_id, x.args.brigada_id, 'todos' in x.args])).toEqual([['bem5', 'b1', false]])
    await page.locator('#abre-grupos, .imt').getByText('Abafador').first().click()
    await expect(ficha(page)).toContainText('Sem ficha no Patrimônio'); await expect(page.locator('[data-imt-acao="pmo-ligar"]')).toHaveCount(0)   // seis unidades numa linha
  })
  test('Água: a sonda guarda o próprio nome; o resto vem do bem', async ({ page }) => {
    await ABRE['agua-pontos'](page, { busca: '?ver=sondas' })
    await page.locator('[data-pmo]').click()
    await expect(page.locator('#son-marca')).toBeDisabled(); await page.fill('#son-nome', 'Sonda 9'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'agua_equipamentos.insert')).map(x => [x.args.nome, x.args.bem_id])).toEqual([['Sonda 9', 'bem7']])
  })
  test('sem resposta do Patrimônio, as quatro telas abrem como antes; quem só consulta não vê o que chegou', async ({ page }) => {
    for (const [tela, abre] of Object.entries(ABRE)) {
      await abre(page, { tab: { patModulo: null } })
      await expect(page.locator('.imt-linha, .imt-det-topo').filter({ visible: true }).first(), tela).toBeVisible()
      await expect(page.locator('.pmo-espera'), tela).toHaveCount(0); await expect(page.getByText('Sem ficha no Patrimônio'), tela).toHaveCount(0)
      expect(page.__erros, tela).toEqual([])
    }
    await ABRE['frota-veiculos'](page, { nivel: 'visualizar', tab: { patModulo: doModulo('v1', [CARRO], { edita: false }) }, busca: '?ver=veiculos&item=v1' })
    await expect(ficha(page)).toContainText('SEMA-000021'); await expect(page.locator('.pmo-espera, [data-imt-acao="pmo-desligar"]')).toHaveCount(0)
  })
})

for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390]) {
  test(`aparência ${tema} ${largura}`, async ({ page }) => {
    test.setTimeout(90000)
    const V = { ...ABRE, patrimonio: (p, o) => abrir(p, 'patrimonio', o) }
    await aparencia(page, V, [['patrimonio', '?item=' + BEM(9).id], ['patrimonio', '?item=' + BEM(8).id, 'levar'], ['patrimonio', '?item=' + idDe(avulso('Barraca de quatro pessoas'))], ['patrimonio', '?item=' + idDe(avulso('Soprador costal')), 'cadastrar'],
      ['frota-veiculos', '?ver=veiculos&item=v1', 'editar'], ['biomonitor-equipamentos', '?item=0005', 'pmo-desligar'], ['biomonitor-equipamentos', '?item=0004'], ['admin-brigadas', '?ver=equipamentos&item=q2'], ['agua-pontos', '?ver=sondas&item=s1']], { tema, largura })
  })
}
