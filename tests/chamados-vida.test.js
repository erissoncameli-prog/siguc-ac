// ── Chamados de TI, etapa 4: conserto, garantia, dados apagados e equipamento novo (migration 474; js/chamados-vida.js) ──
// Executar: npx playwright test tests/chamados-vida.test.js   (servidor estático na raiz, porta 5500)
// Página REAL, com os casos de "vida" em tests/fixtures/chamados.json. Quem pode o quê, e o que acontece no Patrimônio, é testado no banco (50_vida.sql).
//
// O QUE ESTE TESTE TRAVA
// 1. Mandar para o conserto pede para onde e quando volta, e só registra o equipamento marcado.
// 2. A volta pede como voltou; o estado do bem, só quando ele está no Patrimônio.
// 3. Equipamento novo: em cada passo da entrega, a frase certa e no máximo um botão principal, para a TI e para quem pediu.
// 4. Dados apagados: confirmar é uma escolha, e não se oferece enquanto alguém usa o equipamento.
// 5. "Em conserto" não se marca à mão; do bem do Patrimônio, a TI só diz se está fora de uso.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } })
test.use({ timezoneId: 'America/Rio_Branco' })
process.env.TZ = 'America/Rio_Branco'
const { DADOS, ID, EQ, P, chamados } = require('./fixtures/chamados.js')
const textosRuins = require('./fixtures/contraste.js')
const C = Object.assign(global, require('../js/chamados.js')) && require('../js/chamados.js')
const V = DADOS.vida, AGORA = new Date('2026-12-28T10:00:00-05:00')

const chamadas = (page, nome) => page.evaluate(n => window.__RPC.filter(x => x[0] === n).map(x => x[1]), nome)
const ultima = async (page, nome) => (await chamadas(page, nome)).pop()
const passo = page => page.locator('#chml-passo'), form = page => page.locator('.imt-form').filter({ visible: true })
const clica = (page, a) => page.locator(`.imt-det [data-imt-acao="${a}"]`).filter({ visible: true }).first().click()
const enviar = page => form(page).locator('[data-ok]').click()
const avisou = (page, texto) => expect(page.getByText(texto).last()).toBeVisible()
const abre = async (page, busca, vida = 'escolher', o = {}) => { await chamados(page, { vida, busca, ...o }); await page.locator('.imt-det-topo').filter({ visible: true }).first().waitFor() }
const equip = id => `?equipamento=${id}`

test.describe('regras (sem tela)', () => {
  test('garantia: no último dia ainda vale; 60 dias antes já avisa', () => {
    expect(['2026-12-27', '2026-12-28', '2027-02-26', '2027-02-27'].map(d => C.chmGarantia(d, AGORA).id)).toEqual(['vencida', 'acabando', 'acabando', 'vale'])
    expect(C.chmGarantia(null, AGORA)).toBeNull()
    expect(C.chmGarantia('2027-02-27', AGORA).texto).toBe('Na garantia até 27/02/2027')
  })
  test('entrega: o passo de cada fase, para a TI e para quem pediu', () => {
    const p = (d, eu) => { const x = C.chmPasso(d, eu, AGORA); return [x.acao, x.outra && x.outra.acao] }
    expect(Object.fromEntries(Object.entries(V.entrega).map(([k, d]) => [k, p(d, P(15))]))).toEqual({ escolher: ['entregar', 'parar'], gestor: [undefined, undefined], termo: [undefined, undefined], recusado: ['entregar', undefined], entregue: ['resolver', 'entregar'] })
    expect(p({ ...V.entrega.gestor, gere_bens: true }, P(15))[0]).toBe('termo')   // quem também cuida do patrimônio já segue para lá
    expect(p({ ...V.entrega.escolher, parado: 'peca', parado_texto: 'Compra em andamento' }, P(15))).toEqual(['entregar', 'retomar'])
    expect(p(V.entrega_pessoa.termo, P(4))).toEqual(['meus-bens', undefined])
    expect(C.chmPasso(V.entrega_pessoa.gestor, P(4), AGORA).texto).toBe('Seu equipamento está separado: Notebook Lenovo. Falta o gestor do patrimônio mandar o termo.')
    expect(C.chmOutras(V.entrega.termo, P(15), AGORA).find(o => o.acao === 'entregar').rotulo).toBe('Escolher mais um equipamento')
    expect(C.chmPasso(V.entrega.recusado, P(15), AGORA).texto).toBe('Gilda recusou o termo de Notebook Lenovo: “Veio sem o carregador”')
  })
  test('quem pediu não recebe garantia, conserto nem dados do equipamento', () => {
    for (const d of Object.values(V.entrega_pessoa)) for (const e of d.equipamentos) expect(Object.keys(e).filter(k => ['garantia_ate', 'conserto', 'dados'].includes(k))).toEqual([])
  })
})

test.describe('conserto', () => {
  test('mandar: o que vai, para onde e quando volta; a garantia é lembrada', async ({ page }) => {
    await abre(page, `?item=${ID(12)}`)
    await clica(page, 'parar')
    await expect(page.locator('#chv-saida')).toBeHidden()
    await page.locator('[name=chm-motivo][value=assistencia]').check()
    await expect(form(page)).toContainText('A garantia acaba em 15/02/2027. Procure antes quem vendeu. O gestor do patrimônio é avisado.')
    await expect(form(page).locator('#chm-rot')).toHaveText('O que precisa ser feito')
    await page.fill('#chm-texto', 'Trocar a bateria')
    await enviar(page); await avisou(page, 'Diga para onde vai.')
    await page.fill('#chv-oficina', 'Loja Exemplo'); await enviar(page); await avisou(page, 'Diga quando deve voltar.')
    await page.fill('#chv-volta', '2026-12-20'); await enviar(page); await avisou(page, 'A volta não pode ser antes da saída.')
    expect(await chamadas(page, 'chamado_acao')).toEqual([])
    await page.fill('#chv-volta', '2027-01-08'); await enviar(page)
    await expect.poll(() => ultima(page, 'chamado_acao')).toEqual({ p_chamado: ID(12), p_acao: 'parar', p: { motivo: 'assistencia', texto: 'Trocar a bateria', equipamentos: [V.ids.garantia], oficina: 'Loja Exemplo', saiu_em: '2026-12-28', previsto_para: '2027-01-08' } })
  })
  test('sem equipamento marcado, ou por outro motivo, nada de conserto vai junto', async ({ page }) => {
    await abre(page, `?item=${ID(12)}`)
    await clica(page, 'parar'); await page.locator('[name=chm-motivo][value=assistencia]').check(); await page.locator('[name=chv-eq]').uncheck()
    await expect(page.locator('#chv-oficina')).toBeHidden(); await page.fill('#chm-texto', 'O técnico vem aqui na quinta'); await enviar(page)
    await expect.poll(() => ultima(page, 'chamado_acao')).toEqual({ p_chamado: ID(12), p_acao: 'parar', p: { motivo: 'assistencia', texto: 'O técnico vem aqui na quinta' } })
    await abre(page, `?item=${ID(12)}`); await clica(page, 'parar'); await page.locator('[name=chm-motivo][value=assistencia]').check(); await page.fill('#chv-oficina', 'Loja Exemplo'); await page.locator('[name=chm-motivo][value=peca]').check()
    await expect(page.locator('#chv-saida')).toBeHidden(); await page.fill('#chm-texto', 'Falta a memória'); await enviar(page)
    await expect.poll(() => ultima(page, 'chamado_acao')).toEqual({ p_chamado: ID(12), p_acao: 'parar', p: { motivo: 'peca', texto: 'Falta a memória' } })
  })
  test('a volta, pela ficha do chamado: diz que atrasou, pede como voltou e em que estado', async ({ page }) => {
    await abre(page, `?item=${ID(13)}`)
    await expect(passo(page)).toContainText('Em Oficina Exemplo desde 14/12/2026. A volta era para 23/12/2026.')
    await clica(page, 'voltou'); await enviar(page); await avisou(page, 'Diga como voltou.')
    await page.locator('[name=chv-res][value=sem_conserto]').check(); await expect(form(page)).toContainText('O equipamento passa a "Fora de uso".')
    await enviar(page); await avisou(page, 'Diga em que estado voltou.'); expect(await chamadas(page, 'chamado_conserto_voltar')).toEqual([])
    await page.selectOption('#chv-condicao', 'ruim'); await page.fill('#chv-custo', '80.5'); await page.fill('#chv-texto', 'Placa queimada'); await enviar(page)
    await expect.poll(() => ultima(page, 'chamado_conserto_voltar')).toEqual({ p_equipamento: V.ids.conserto, p: { resultado: 'sem_conserto', voltou_em: '2026-12-28', condicao: 'ruim', custo: '80.5', texto: 'Placa queimada' } })
  })
  test('a volta, pela ficha do equipamento: o que só a TI tem não pede estado; o chamado é relido depois', async ({ page }) => {
    await abre(page, equip(EQ(5)))
    await expect(page.locator('#chel-passo')).toContainText('Em Assistência Exemplo desde 21/12/2026. A volta é para 08/01/2027.')
    await expect(page.locator('#che-ficha')).toContainText('Consertos (1)')
    await clica(page, 'voltou'); await expect(page.locator('#chv-condicao')).toBeHidden(); await page.locator('[name=chv-res][value=consertado]').check(); await enviar(page)
    await expect.poll(async () => (await ultima(page, 'chamado_conserto_voltar'))?.p.condicao).toBeNull()
    const antes = (await chamadas(page, 'chamados_lista')).length
    await page.locator('#chm-aba-chamados, [data-aba="chamados"], [data-modo="chamados"]').first().click()
    await expect.poll(async () => (await chamadas(page, 'chamados_lista')).length).toBeGreaterThan(antes)
  })
})

test.describe('equipamento novo', () => {
  test('escolher entre os livres; o que vai ter baixa não aparece; o botão diz o que vai acontecer', async ({ page }) => {
    await abre(page, `?item=${ID(14)}`)
    await expect(passo(page)).toContainText('Escolha o equipamento que vai para Gilda.')
    await clica(page, 'entregar')
    await expect(page.locator('#chv-livres label')).toHaveText([/Monitor de reserva/, /Notebook Lenovo/, /Notebook Positivo/])   // sem o servidor, que espera a baixa
    await enviar(page); await avisou(page, 'Escolha o equipamento.')
    await page.locator('#chv-livres').getByText('Monitor de reserva').click(); await expect(form(page).locator('[data-ok]')).toHaveText('Entregar este'); await expect(page.locator('#chv-nota')).toContainText('já fica no nome da pessoa')
    await page.locator('#chv-livres').getByText('Notebook Lenovo').click(); await expect(form(page).locator('[data-ok]')).toHaveText('Separar este'); await expect(page.locator('#chv-nota')).toContainText('aceitar com a senha dela')
    await enviar(page); await expect.poll(() => ultima(page, 'chamado_entregar')).toEqual({ p_chamado: ID(14), p_equipamento: V.ids.livre })
  })
  test('muitos livres: procura pelo nome ou pela plaqueta, sem perder a escolha', async ({ page }) => {
    const l = Array.from({ length: 60 }, (_, i) => ({ ...V.equipamentos.equipamentos[0], id: 'x' + i, descricao: `Notebook ${i}`, modelo: null, tombamento: String(3000 + i), livre: true }))
    await abre(page, `?item=${ID(14)}`, 'escolher', { respostas: { chamado_equipamentos: { ...V.equipamentos, equipamentos: l } } })
    await clica(page, 'entregar'); await expect(page.locator('#chv-livres label')).toHaveCount(40); await expect(page.locator('#chv-livres')).toContainText('e mais 20')
    await page.fill('#chv-busca', '3057'); await expect(page.locator('#chv-livres label')).toHaveCount(1); await page.locator('#chv-livres label').click(); await enviar(page)
    await expect.poll(async () => (await ultima(page, 'chamado_entregar')).p_equipamento).toBe('x57')
  })
  test('nenhum livre: diz o que é estar livre e o que fazer', async ({ page }) => {
    await abre(page, `?item=${ID(14)}`, 'escolher', { respostas: { chamado_equipamentos: { ...V.equipamentos, equipamentos: [] } } })
    await clica(page, 'entregar'); await expect(page.locator('body')).toContainText('Nenhum equipamento livre'); await expect(form(page)).toHaveCount(0)
  })
  test('quem pediu aceita em Meus bens; quem cuida do patrimônio vai direto para o termo', async ({ page }) => {
    await abre(page, `?item=${ID(14)}`, 'termo', { quem: 'pessoa', dados: {}, respostas: { chamado_detalhe: { ...V.entrega_pessoa.termo, solicitante: { id: P(3), nome: 'Tiago Melo' } } } })
    await expect(passo(page)).toContainText('Aceite o termo em Meus bens, com a sua senha.'); await clica(page, 'meus-bens'); await page.waitForURL(/meus-bens\.html/)
    const d = { ...V.entrega.gestor, gere_bens: true }
    await abre(page, `?item=${ID(14)}`, 'gestor', { respostas: { chamado_detalhe: d } }); await clica(page, 'termo'); await page.waitForURL(u => u.pathname.endsWith('/patrimonio.html') && u.searchParams.get('item') === d.equipamentos[0].bem_id)
  })
})

test.describe('dados e cadastro', () => {
  test('confirmar que os dados foram apagados, pelo pedido do Patrimônio', async ({ page }) => {
    await abre(page, `?item=${V.apagar}`)
    await expect(passo(page)).toContainText('O Patrimônio vai dar baixa neste equipamento.')
    await clica(page, 'dados'); await enviar(page); await avisou(page, 'Diga o que foi feito.')
    await page.locator('[name=chv-como][value=sem_dados]').check(); await expect(form(page)).toContainText('Por que não há dados')
    await page.locator('[name=chv-como][value=disco]').check(); await page.fill('#chv-texto', 'Disco guardado no cofre'); await enviar(page)
    await expect.poll(() => ultima(page, 'chamado_equipamento_dados')).toEqual({ p_id: EQ(11), p_como: 'disco', p_texto: 'Disco guardado no cofre' })
  })
  test('na ficha: só aparece quando ninguém está usando; confirmado, diz quem e quando', async ({ page }) => {
    await abre(page, equip(V.ids.garantia)); await expect(page.locator('#che-ficha')).not.toContainText('Dados gravados nele')
    await abre(page, equip(EQ(11))); await expect(page.locator('#che-ficha [data-imt-acao="dados"]')).toBeVisible()
    await abre(page, equip(EQ(11)), 'escolher', { respostas: { chamado_equipamento: { ...V.equip_detalhes[EQ(11)], dados: { guarda: true, falta: false, em: '2026-12-22T10:00:00-05:00', por: 'Téo Técnico', como: 'apagado', texto: null } } } })
    await expect(page.locator('#che-ficha')).toContainText('Os dados foram apagados. Téo Técnico confirmou em 22/12/2026.'); await expect(page.locator('#che-ficha [data-imt-acao="dados"]')).toHaveCount(0)
  })
  test('"Em conserto" não se marca à mão; do bem do Patrimônio só se diz se está fora de uso', async ({ page }) => {
    await abre(page, equip(EQ(1))); await clica(page, 'editar'); await expect(page.locator('#che-estado option')).toHaveText(['Em uso', 'Guardado, pronto para usar', 'Fora de uso'])
    await page.fill('#che-garantia_ate', '2027-05-10'); await enviar(page); await expect.poll(async () => (await ultima(page, 'chamado_equipamento_salvar'))?.p.garantia_ate).toBe('2027-05-10')
    await abre(page, equip(V.ids.garantia)); await clica(page, 'editar'); await expect(page.locator('#che-estado option')).toHaveText(['A do Patrimônio', 'Fora de uso']); await expect(page.locator('#che-garantia_ate')).toHaveCount(0)
  })
  test('o aviso de garantia abre a lista já filtrada, e o endereço volta a ficar limpo', async ({ page }) => {
    await chamados(page, { vida: 'escolher', busca: '?ver=equipamentos&garantia=1' })
    await expect(page.locator('#chel .imt-linha')).toHaveCount(1); await expect(page.locator('#chel .imt-linha')).toContainText('Notebook Acer Aspire'); expect(new URL(page.url()).searchParams.has('garantia')).toBe(false)
  })
})

test.describe('aparência', () => {
  const CASOS = [[`?item=${ID(12)}`, 'escolher', 'parar', '[name=chm-motivo][value=assistencia]'], [`?item=${ID(13)}`, 'escolher'], [`?item=${ID(13)}`, 'escolher', 'voltou', '[name=chv-res][value=sem_conserto]'], [`?item=${ID(14)}`, 'escolher', 'entregar', '[name=chv-e]'], [`?item=${ID(14)}`, 'recusado'], [`?item=${ID(14)}`, 'entregue'],
    [`?item=${V.apagar}`, 'escolher', 'dados', '[name=chv-como]'], [equip(V.ids.conserto), 'escolher'], [equip(EQ(11)), 'escolher']]
  for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390, 320]) test(`${tema}, ${largura} px: contraste, letra, toque e largura`, async ({ page }) => {
    test.setTimeout(90000)
    for (const [busca, vida, a, marca] of CASOS) {
      const caso = `${busca} ${vida} ${a || ''}`
      await abre(page, busca, vida, { tema, largura })
      if (a) { await clica(page, a); await page.locator(marca).first().check() }
      await page.waitForTimeout(260)
      expect.soft(await textosRuins(page, ':is(.fade-in, .imt-gaveta, .imt-ov) *:not(:disabled, :disabled *)'), caso).toEqual([])
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${caso} rola de lado`).toBeLessThanOrEqual(0)
      expect.soft(await page.evaluate(() => [...document.querySelectorAll('.imt-det')].filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).length), `${caso}: a ficha rola de lado`).toBe(0)
      if (largura >= 700) continue
      const baixos = await page.locator('.imt-gaveta.aberta :is(button, summary, select, input:not([type=checkbox]):not([type=radio]):not([type=file]), .btn, label.imt-check)').evaluateAll(l => l.filter(e => e.getClientRects().length && !e.closest('#imt-so-leitor') && e.getBoundingClientRect().height < 32).map(e => e.textContent.trim().slice(0, 30)))
      expect.soft(baixos, `${caso}: baixo demais para o dedo`).toEqual([])
    }
  })
})
