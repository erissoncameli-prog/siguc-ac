// ── SIGUC · Ajuda da tela, telas de mesa das fases 1 a 4: guias percorridos na página REAL ──
// Executar: npx playwright test tests/ajuda-telas.test.js   (servidor estático na raiz, porta 5500)
// AJUDA_FOTOS=<pasta> guarda uma foto de cada passo. O conteúdo (alvo existe, nada clica em salvar) é de tests/ajuda.test.js.
//
// O QUE ESTE TESTE TRAVA
// 1. "Me mostre" de TODO guia das telas de TELAS, em 1366/390 px e claro/escuro: balão inteiro na tela, sem cobrir o que
//    explica, sem rolagem lateral, e o elemento destacado existe onde o passo promete (ver SEM_ALVO).
// 2. Percorrer os guias não grava nada (nenhum insert/update/upsert/delete nem RPC de escrita).
// 3. "Fazer comigo" nas tarefas com formulário: o clique da pessoa leva ao passo seguinte.
// 4. Guia com `requer` some para quem não tem o botão.
// 5. Mapa: Catálogo com um tema aberto volta à lista (antes o clique não fazia nada).
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')
const VENDOR = path.join(__dirname, 'fixtures', 'vendor')
const PAINEL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'painel-ucs-dados.json'), 'utf8'))
const UC = { id: 'uc1', codigo: 'UC-001', nome: 'UC de Teste', categoria: 'FLOE', grupo: 'uso_sustentavel', esfera: 'estadual', status: 'criada', area_ha: 1000, municipios: ['Rio Branco'] }
const TABELAS = {
  unidades_conservacao: [UC],
  municipios_acre: [{ cd_ibge: '1200401', nome: 'Rio Branco' }],
  documentos: [{ id: 'd1', titulo: 'Plano', tipo: 'plano_manejo', uc_id: 'uc1', arquivo_url: 'https://exemplo.invalid/a.pdf', criado_em: '2026-01-01', uc: UC }],
  frota_fontes_recurso: [{ id: 'f1', tipo: 'orcamentaria', codigo: 'FR-1', descricao: 'Fonte de teste', ativo: true }],
  agua_pontos_coleta: [{ id: 'pt1', nome: 'Ponto de teste', rio: 'Rio Acre', municipio: 'Rio Branco', codigo_ana: '1', codigos_alias: [], classe_enquadramento: 'classe_2', ativo: true }],
}
// Telas cujo guia precisa de um item na lista
const { coleta } = require('./fixtures/agua-mesa.js')
const F = require('./fixtures/frota-mesa.js')
const V = require('./fixtures/validacoes.js')
const C = require('./fixtures/cadastros.js')
const FC = require('./fixtures/frota-cadastros.js')
const AC = require('./fixtures/agua-cadastros.js')
const SO = require('./fixtures/socio-mesa.js').tabelas()
const PU = require('./fixtures/pulso.js')
const TF = require('./fixtures/tarefas.js')
const RE = require('./fixtures/reunioes.js')
const CH = require('./fixtures/chamados.js').DADOS
const OR = require('./fixtures/organograma.js')
const PT = require('./fixtures/patrimonio.js').DADOS
const PS = require('./fixtures/pessoal.js').DADOS
const PJ = require('./fixtures/projetos.js').DADOS.gere
const CT = require('./fixtures/contratos.js').DADOS.gere
const RO = require('./fixtures/roteiro.js')
const DEPOIS = { data_saida_prevista: '2099-01-10T12:00:00Z', data_retorno_prevista: '2099-01-12T12:00:00Z' }
const DA_TELA = {
  'frota-tarefas': { notificacoes: [F.aviso('n1', 'viagem_solicitada', { meta: { para: 'chefe', viagem_id: 'a1' } })] },
  'frota-solicitar': { vw_frota_viagens_detalhe: [F.viagem('a1', DEPOIS)] }, 'frota-viagens': { vw_frota_viagens_detalhe: [F.viagem('a1', DEPOIS)] },
  'frota-manutencao': { vw_frota_comunicados_manutencao: [F.comunicado('c1')] }, 'frota-abastecimentos': { vw_frota_abastecimentos_detalhe: [F.abastecimento('b1')] },
  'frota-veiculos': C.porTabela(FC.veiculos), 'frota-contratos': C.porTabela(FC.contratos), 'frota-inspecoes': C.porTabela(FC.inspecoes),
  'agua-pontos': C.porTabela(AC.pontos), 'rh-estacoes': C.porTabela(AC.estacoes), 'usuarios': C.porTabela(C.usuarios), 'unidades': C.porTabela(C.unidades), 'estrutura-organizacional': C.porTabela(C.estrutura),
  'admin-brigadas': C.porTabela(C.brigadas), 'admin-biomonitor': C.porTabela(C.biomonitor), 'biomonitor-bercarios': C.porTabela(C.bercarios),
  'configuracoes': { config_sistema: [{ dados: { tela_inicial: { itens: [{ tipo: 'foto', url: '/data/tela-inicial/sagui-imperador.webp', legenda: 'Sagui', credito: 'Autor' }] } } }] },
  'validacao-campo': { vw_registros_validacao: V.brigadas().registros }, 'biomonitor-validacao': { vw_ninhos_validacao: V.praias().ninhos },
  'biomonitor-equipamentos': { vw_biomonitor_equipamentos_status: V.patrimonio().equip, vw_biomonitor_cautelas_detalhe: V.patrimonio().cautelas },
  'agua-laudos': { vw_agua_coletas_detalhe: [coleta('A', 'Xapuri', '2026-11-10')] },
  'agua-conferencia': { agua_coletas: [coleta('A', 'Xapuri', '2026-03-10', { status: 'quarentena', quarentena_motivo: 'pH fora da escala' })], vw_agua_coletas_detalhe: [coleta('A', 'Xapuri', '2026-03-10', { status: 'quarentena' })] },
}
// Projetos: números inventados (repositório público)
const RPCS = {
  tarefas_lista: TF.COM_REUNIOES.lista, tarefa_detalhe: { __por: 'p_tarefa', ...TF.COM_REUNIOES.detalhes }, tarefa_apoio: TF.DADOS.apoio,
  comunicados_lista: TF.DADOS.comunicados, comunicado_abrir: { __por: 'p_comunicado', ...Object.fromEntries(Object.values(TF.DADOS.comunicados.detalhes).map(d => [d.id, d])) },
  chamados_lista: CH.ti.lista, chamados_painel: CH.painel.desde_2025, chamado_detalhe: { __por: 'p_chamado', ...CH.ti.detalhes }, chamado_apoio: CH.ti.apoio, chamado_equipamentos: CH.equipamentos, chamado_equipamento: { __por: 'p_id', ...CH.equip_detalhes },
  pulso_lista: PU.DADOS.lista, pulso_detalhe: { __por: 'p_ciclo', ...PU.DADOS.detalhes },   // __por: a resposta depende deste argumento
  sino_resumo: { nao_lidas: 1, avisos: [] },   // sem resposta o sino fica escondido, e o passeio pula o passo dele
  reunioes_painel: RE.DADOS.diretora, reunioes_publico: RE.DADOS.publico.tudo,
  organograma_dados: OR.dados({ adm: true }), servidores_lista: [C.semConta('v1', 'Neide Alves', 's3')],
  pessoal_quadro: PS.admin.quadro, pessoal_contratos: PS.admin.contratos, pessoal_relatorio: PS.admin.relatorio, pessoal_ficha: { __por: 'p_id', ...PS.admin.fichas },
  painel_ucs_dados: PAINEL,
  pat_dados: PT.gestora.dados, pat_bem: { __por: 'p_bem', ...PT.gestora.detalhes }, pat_itens: PT.itens, pat_pessoas: PT.pessoas, pat_meus: { ...PT.tecnico.meus, inventarios: PT.inventario.aberto_tecnico_resumo }, pat_inventario: PT.inventario.aberto_tecnico, pat_relacao: PT.relacao['fundo-amazonia'],
  pesq_painel: [{ id: 'p1', numero: 'PESQ/1', titulo: 'Aves', tipo: 'fauna', etapa: 'submetida', uc: UC.nome, uc_id: 'uc1', pesquisador: 'Pessoa', vez: [{ nome: 'Pessoa', tarefa: 'Conferir os documentos', eu: true }] }], minha_posicao: [{ nivel: 'chefe_deuc' }],
  fa_dados: { pode_editar: true, produtos: [{ codigo: 'P1', ordem: 1, nome: 'Produto de teste', area: 'Área A', valor: 10000, fisico_pct: 25 }],
    itens: [{ codigo: '1.1', produto: 'P1', ordem: 1, rubrica: 'Serviços', descricao: 'Serviço de teste', quantidade: 1, unidade: 'un', valor: 10000, situacao: 'nao_iniciado', pago_anterior: 0 }],
    processos: [], empenhos: [], pagamentos: [], importacoes: [], prazos: [], textos: [], evidencias: [] },
  prj_dados: PJ.dados, prj_detalhe: { __por: 'p_codigo', ...PJ.fichas }, prj_contas: PJ.contas,
  ct_dados: CT.dados, ct_detalhe: { __por: 'p_id', ...CT.fichas }, ct_contas: CT.contas, ct_portal_lista: require('./fixtures/contratos.js').DADOS.portal,
  asl_dados: { pode_editar: true, nomes: {}, pendencias: [], anterior: null, planilha: { id: 'a', nome: 'teste.xlsx', enviada_em: '2026-01-01T12:00:00Z', demandas: [
    { c: '0001', nome: 'Demanda de teste', atividade: 'Teste', planejado: 1000, realizado: 100, linha: '1', inicio: '', fim: '', situacao: 'Em andamento', docs: [['TDR', 'N/A']], espera: '', itens: [] }] } },
  socio_catalogo: [SO.cat[0]], socio_meus_departamentos: SO.deps, socio_campanhas_resumo: SO.camps, socio_pessoas_do_departamento: SO.pessoas, socio_campanha_equipe: SO.equipe,
  socio_app_pacote: { municipios: SO.municipios, ucs: SO.ucs }, socio_fichas_lista: SO.fichas.filter(f => !f.treino), socio_ficha_detalhe: { ficha: { ...SO.fichas[1], instrumento_id: 'q1', respostas: {}, linhas: [], alertas: [] }, questionario: { versao: 1, estrutura: SO.estrutura[0].v }, pode_gerir: true, fotos: [], historico: [] },
  socio_indicadores: { minimo: 5, suprimido: true, n_fichas: 2, n_recusas: 0, n_aguardando: 0, por_municipio: [] },
}
const TELAS = {
  'primeiros-cadastros': '#rot-passo .rot-acoes', 'dashboard': '#vg-lista tbody tr', 'unidades': '#unic-grupos .imt-linha', 'pulso': '#pul-grupos .imt-linha', 'tarefas': '#tar-grupos .imt-linha', 'chamados': '#chml-grupos .imt-linha', 'organograma': '.org-foco', 'painel-ucs': '#pucs-ranking',
  'painel-fogo-desmatamento': '.pfd-parecer', 'relatorios': '#caruc-uc option[value="uc1"]', 'pesquisas': '#ps-grupos .imt-linha', 'mapa': '.wg-trilho',
  'frota-tarefas': '#fta-grupos .imt-linha', 'frota-solicitar': '#f-destino', 'frota-viagens': '#fvg-grupos .imt-linha', 'frota-dashboard': '.rank-tabbar',
  'frota-administrar': '.mesa-abas', 'frota-manutencao': '#fmn-grupos .imt-linha', 'frota-abastecimentos': '#fab-grupos .imt-linha', 'frota-contratos': '#fcoc-grupos .imt-linha',
  'frota-veiculos': '#fvei-grupos .imt-linha', 'frota-inspecoes': '#fisf-area > *', 'frota-desempenho': '#tbody-pendentes',
  'validacao-campo': '#vca-grupos .imt-linha', 'relatorios-brigadas': '.rel-tabs', 'admin-brigadas': '#abrb-grupos .imt-linha',
  'biomonitor-validacao': '#bnv-grupos .imt-linha', 'biomonitor-transferencias': '#tl-origem option', 'biomonitor-bercarios': '#ber-grupos .imt-linha', 'biomonitor-equipamentos': '#beqm-grupos .imt-linha',
  'relatorios-biomonitor': '.rel-tabs', 'analise-cientifica-biomonitor': '#acf-aplicar', 'admin-biomonitor': '#bammonitores-grupos .imt-linha',
  'agua-campanha': '#cp-epoca', 'agua-mapa': '#amapa-legenda', 'agua-pontos': '#aptp-grupos .imt-linha', 'agua-laudos': '#lz-grupos .imt-linha', 'agua-conferencia': '#ag-grupos .imt-linha', 'agua-relatorios': '#rl-conteudo',
  'rh-bacias': '#rhb-conteudo', 'rh-estacoes': '#rhee-grupos .imt-linha', 'rh-boletim': '#rhb-lista', 'ar-qualidade': '#arq-lista',
  'socio-questionarios': '#socq-grupos .imt-linha', 'projetos': '.prj-linha', 'fundo-amazonia': '#fam-btn-importar', 'asl': '#asl-enviar',
  'quadro-pessoal': '#pesl-grupos .imt-linha', 'contratos': '#ctr-grupos .imt-linha', 'patrimonio': '#patl-grupos .imt-linha', 'meus-bens': '.pam-termo', 'patrimonio-inventario': '#pcf-itens li',
  'usuarios': '#usr-grupos .imt-linha', 'historico-acessos': '#filter-chips', 'estrutura-organizacional': '#ests-grupos .imt-linha', 'configuracoes': '#pane-privacidade',
  'saude-sistema': '#saude-essenciais > *', 'meus-dados': '#lgpd-md-root',
}
// Passos que prometem um alvo que só existe depois de uma ação da pessoa (resultado do SICAR, ponto no mapa, lista aberta).
const SEM_ALVO = {
  'laudos-lote': ['Confira a lista'],
  'boletim-fazer': ['Data', 'Avisos'],
  'campo-validar': ['Agora é com você'],
  'ninhos-transferir': ['Confira os números', 'Agora é com você'],
  'frota-aprovar': ['Escolha o veículo', 'Escolha o motorista', 'Agora é com você'],
  'frota-validar-abast': ['Escolha o contrato', 'Corrija, se precisar', 'Agora é com você'],
  'fogo-consultar': ['Escolha o nome'], 'ucs-comparar': ['Volte para comparar'],
  'car-gerar': ['Aguarde o resultado', 'Clique nos números', 'Refine a busca', 'Baixe o relatório'],
  'car-redeclarado': ['Olhe o primeiro número', 'Leve para o processo'], 'car-pedido-imac': ['Botão Pedido ao IMAC'],
  'mapa-ocorrencia': ['Marque o lugar', 'Dê um título', 'Tipo e gravidade', 'Conte o que aconteceu', 'Agora é com você'],
  'mapa-alertas': ['Escolha o período', 'Dentro ou fora das UCs', 'Veja o resumo'],
}
// Escondidos no celular pela própria tela do Mapa
const SEM_ALVO_CELULAR = ['Imprimir']

async function abrir(page, tela, { largura = 1366, tema = 'claro', usuario = null } = {}) {
  await page.setViewportSize({ width: largura, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.origin === new URL(BASE).origin) return r.continue()
    // Desenho de polígono (CDN): só o bastante para a janela da praia abrir
    if (/leaflet-draw@.*\.js$/.test(u.href)) return r.fulfill({ contentType: 'application/javascript', body:
      "L.Control.Draw = L.Control.extend({ onAdd: () => L.DomUtil.create('div') }); L.Draw = { Event: { CREATED: 'draw:created', EDITED: 'draw:edited', DELETED: 'draw:deleted' } }" })
    const f = /unpkg\.com\/leaflet@1\.9\.4\/dist\/(leaflet\.(?:js|css))$/.exec(u.href)
    if (/chart\.js/.test(u.href)) return r.fulfill({ path: path.join(VENDOR, 'chart-4.5.1.umd.min.js'), contentType: 'application/javascript' })
    if (!f) return r.abort()
    // os plugins do Leaflet também vêm da internet: aqui, versões vazias logo depois dele
    const vazio = '\n;L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create("div") } }); L.markerClusterGroup = () => L.layerGroup();'
    return r.fulfill({ body: fs.readFileSync(path.join(VENDOR, f[1]), 'utf8') + (f[1].endsWith('js') ? vazio : ''), contentType: f[1].endsWith('js') ? 'application/javascript' : 'text/css' })
  })
  if (usuario) await page.addInitScript(u => { window.__USUARIO_TESTE = u }, usuario)
  await page.addInitScript({ path: FALSO })
  await page.addInitScript(([tema, tabelas, rpcs]) => {
    localStorage.setItem('siguc_tema', tema)
    window.__GRAVOU = []
    const base = window.supabase.createClient
    window.supabase.createClient = (...a) => {
      const c = base(...a)
      return new Proxy(c, { get(o, k) {
        if (k === 'rpc') return (fn, args) => {
          if (/salvar|criar|enviar|mudar|remover|excluir|aprovar|despach|importar|chamado_(abrir|acao|comentar|anexar|entregar|conserto_voltar|equipamento_dados)|pat_dados_pedir/.test(fn)) window.__GRAVOU.push(fn)
          if (!(fn in rpcs)) return o.rpc(fn, args)
          const v = rpcs[fn], r = { data: structuredClone(v && v.__por ? v[args[v.__por]] : v), error: null }
          return Object.assign(Promise.resolve(r), { range: async de => de ? { ...r, data: [] } : r })
        }
        if (k === 'from') return t => {
          let n = 0, um = false
          const p = new Proxy(function () {}, { get: (_, m) => {
            if (['insert', 'update', 'upsert', 'delete'].includes(m)) window.__GRAVOU.push(t + '.' + m)
            if (m === 'single' || m === 'maybeSingle') um = true
            if (m === 'then') return (f, g) => Promise.resolve({ data: um ? tabelas[t][0] : n ? [] : tabelas[t], error: null }).then(f, g)
            if (m === 'range') return de => { n = de; return p }      // 2ª página em diante vazia
            return () => p
          } })
          return tabelas[t] ? p : o.from(t)
        }
        return o[k]
      } })
    }
  }, [tema, { ...TABELAS, ...DA_TELA[tela], ...(usuario && { usuarios: [usuario] }) }, tela === 'primeiros-cadastros' ? { ...RPCS, roteiro_passos: RO.rpc(RO.dados(), null, RO.EU).roteiro_passos() } : RPCS])
  await page.goto(`${BASE}/pages/${tela}.html`)
  await page.locator(TELAS[tela]).first().waitFor({ state: 'attached', timeout: 20000 })
  if (tela === 'mapa') await page.waitForFunction(() => typeof _wg !== 'undefined' && _wg.mapa && document.querySelector('[data-moc="nova"]'), null, { timeout: 20000 })
}
const abrirAjuda = async page => { await page.locator('#topbar-guia').click(); await expect(page.locator('#aju-gaveta')).toBeVisible() }
const guia = (page, slug, fazer) => page.locator(`[data-aju-guia="${slug}"]${fazer ? '[data-fazer]' : ':not([data-fazer])'}`)
const titulo = page => page.locator('#guia-raiz .guia-titulo')
const prox = page => page.locator('[data-guia-prox]')
const gravou = page => page.evaluate(() => window.__GRAVOU)

for (const tela of Object.keys(TELAS)) for (const [largura, tema] of [[1366, 'claro'], [1366, 'escuro'], [390, 'claro'], [390, 'escuro']]) {
  test(`${tela}: todos os guias — ${largura}px ${tema}`, async ({ page }) => {
    test.setTimeout(120000)
    const erros = []
    page.on('pageerror', e => erros.push(e.message))
    await abrir(page, tela, { largura, tema })
    const saida = process.env.AJUDA_FOTOS
    await abrirAjuda(page)
    if (saida) await page.screenshot({ path: `${saida}/${tela}-gaveta-${largura}-${tema}.png` })
    const slugs = await page.evaluate(t => SigucAjuda.conteudo.telas[t].guias.map(g => g.slug), tela)
    for (const slug of slugs) {
      if (!await page.locator('#aju-gaveta').isVisible()) await abrirAjuda(page)
      await guia(page, slug).click()
      const passos = await page.evaluate(([t, s]) => SigucAjuda.conteudo.telas[t].guias.find(g => g.slug === s).passos.map(p => ({ t: p.titulo, alvo: !!p.alvo })), [tela, slug])
      for (let i = 0; i < passos.length; i++) {
        await expect(titulo(page)).toHaveText(passos[i].t, { timeout: 6000 })
        await page.waitForTimeout(230)
        const m = await page.evaluate(() => {
          const p = document.querySelector('.guia-painel').getBoundingClientRect(), s = document.querySelector('.guia-spot')
          const r = s.hidden ? null : s.getBoundingClientRect()
          return { dentro: p.left >= 0 && p.top >= 0 && p.right <= innerWidth && p.bottom <= innerHeight, alvo: !!r,
            cobre: !!r && !(p.right <= r.left || p.left >= r.right || p.bottom <= r.top || p.top >= r.bottom), pequeno: !!r && r.height < innerHeight * .45 }
        })
        const onde = `${slug} · "${passos[i].t}"`
        expect(m.dentro, `${onde} fora da tela`).toBe(true)
        if (m.pequeno) expect.soft(m.cobre, `${onde} cobre o que explica`).toBe(false)
        if (passos[i].alvo && !(SEM_ALVO[slug] || []).includes(passos[i].t) && !(largura < 769 && SEM_ALVO_CELULAR.includes(passos[i].t))) expect.soft(m.alvo, `${onde} não achou o elemento`).toBe(true)
        if (saida) await page.screenshot({ path: `${saida}/${tela}-${slug}-${i}-${largura}-${tema}.png` })
        await prox(page).click()
      }
      await expect(page.locator('#aju-gaveta')).toBeVisible()
    }
    // Rolagem lateral: a ajuda não pode criar uma que a tela não tinha
    await page.keyboard.press('Escape')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura)
    expect(await gravou(page)).toEqual([])
    expect(erros).toEqual([])
  })
}

test('"Fazer comigo": cadastrar UC, cadastrar pesquisa e criar projeto avançam com a ação da pessoa, sem gravar', async ({ page, context }) => {
  test.setTimeout(90000)
  await abrir(page, 'unidades')
  await abrirAjuda(page); await guia(page, 'uc-cadastrar', true).click()
  await page.locator('[data-cad-novo="unic"]').click()
  await expect(titulo(page)).toHaveText('Nome oficial')
  await page.keyboard.type('Parque')
  await expect(page.locator('#uc-nome')).toHaveValue('Parque')
  await expect(prox(page)).toHaveText('Continuar')
  await page.keyboard.press('Escape')
  await expect(page.locator('#uc-nome')).toBeVisible()          // Esc fechou só o guia
  expect(await gravou(page)).toEqual([])

  const p2 = await context.newPage()
  await abrir(p2, 'pesquisas')
  await abrirAjuda(p2); await guia(p2, 'pesquisa-nova', true).click()
  await p2.locator('[onclick="abrirModalNova()"]').click()
  await expect(titulo(p2)).toHaveText('Título')
  await p2.locator('#modal-nova .modal-close').click()                // desistiu: o guia sai junto
  await expect(p2.locator('#guia-raiz')).toBeHidden()

  const p3 = await context.newPage()
  await abrir(p3, 'mapa')
  await abrirAjuda(p3); await guia(p3, 'mapa-projeto', true).click()
  await p3.locator('.wg-trilho [data-wg="tema:projetos"]').click()
  await expect(titulo(p3)).toHaveText('Comece um novo')
  await p3.locator('[data-pj="novo"]').click()
  await expect(titulo(p3)).toHaveText('Dê um título')
  await expect(p3.locator('#pj-f-titulo')).toBeVisible()
  expect(await gravou(p3)).toEqual([])
})

test('"Fazer comigo" no Mapa: registrar ocorrência vai do ponto no mapa ao formulário, sem salvar', async ({ page }) => {
  await abrir(page, 'mapa')
  await abrirAjuda(page); await guia(page, 'mapa-ocorrencia', true).click()
  await expect(titulo(page)).toHaveText('O que registrar aqui')
  await prox(page).click()
  await page.locator('[data-moc="nova"]').click()
  await expect(titulo(page)).toHaveText('Marque o lugar')
  await expect(page.locator('#pj-barra-desenho')).toBeVisible({ timeout: 10000 })
  const p = [990, 510]                                          // dentro do Acre, longe do balão e da legenda
  await page.mouse.move(p[0] - 5, p[1] - 5); await page.mouse.move(p[0], p[1]); await page.mouse.click(p[0], p[1])
  await expect(page.locator('#moc-titulo')).toBeVisible({ timeout: 10000 })
  await expect(titulo(page)).toHaveText('Marque o lugar')      // mexer no mapa não adianta o guia
  await prox(page).click()
  await expect(titulo(page)).toHaveText('Dê um título')
  await expect(page.locator('.guia-spot')).toBeVisible()
  expect(await gravou(page)).toEqual([])
})

test('"Fazer comigo" no Fogo: escolher Municípios mostra a lista de nomes no passo seguinte', async ({ page }) => {
  await abrir(page, 'painel-fogo-desmatamento')
  await abrirAjuda(page); await guia(page, 'fogo-consultar', true).click()
  await prox(page).click()
  await expect(titulo(page)).toHaveText('Escolha onde')
  await page.locator('#pfd-onde button', { hasText: 'Municípios' }).click()
  await expect(titulo(page)).toHaveText('Escolha o nome')
  await expect(page.locator('.guia-spot')).toBeVisible()
})

test('quem não tem o botão não vê o guia; pelo endereço, cai na lista da ajuda', async ({ page }) => {
  const usuario = { id: '00000000-0000-4000-8000-0000000000fd', nome_completo: 'Só Vê', email: 'v@exemplo.invalid', perfil: 'visualizador', ativo: true }
  await abrir(page, 'unidades', { usuario })
  await abrirAjuda(page)
  await expect(page.locator('#aju-gaveta')).toContainText('Encontrar uma UC')
  await expect(page.locator('#aju-gaveta')).not.toContainText('Cadastrar uma UC')
  await page.goto(`${BASE}/pages/unidades.html?guia=uc-cadastrar`)
  await expect(page.locator('#aju-gaveta')).toBeVisible({ timeout: 15000 })
  await expect(page.locator('#guia-raiz .guia-titulo')).toHaveCount(0)
})

test('Administrar Frota: a ajuda acompanha a aba, o guia abre a aba em tela inteira e o link volta para ela', async ({ page }) => {
  await abrir(page, 'frota-administrar')
  await abrirAjuda(page)
  await expect(page.locator('#aju-gaveta')).toContainText('Administrar Frota · Manutenção')
  await expect(guia(page, 'frota-nova-os')).toBeVisible()
  await page.click('#fa-tab-contratos')
  await expect(page.locator('#aju-gaveta')).toContainText('Administrar Frota · Contratos de Combustível')
  await expect(guia(page, 'frota-nova-os')).toHaveCount(0)
  await guia(page, 'frota-contrato', true).click()
  await page.waitForURL(/frota-contratos\.html/)
  await expect(titulo(page)).toHaveText('Abra o contrato', { timeout: 15000 })
  await page.locator('[data-cad-novo="fcoc"]').click()
  await expect(titulo(page)).toHaveText('Número')
  await page.keyboard.press('Escape')
  await page.locator('.imt-janela .modal-close').click()
  await abrirAjuda(page)
  await page.getByRole('link', { name: 'Voltar para Administrar Frota' }).click()
  await expect(page.locator('#fa-tab-contratos')).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('#fa-frame-contratos')).toHaveClass(/ativo/)
  expect(await gravou(page)).toEqual([])
})

test('Mapa: Catálogo com um tema aberto volta para a lista de temas', async ({ page }) => {
  await abrir(page, 'mapa')
  await page.click('.wg-trilho [data-wg="tema:alertas"]')
  await expect(page.locator('#mlb-btn-areas')).toBeHidden()
  await page.click('.wg-trilho [data-wg="catalogo"]')
  await expect(page.locator('#mlb-btn-areas')).toBeVisible()
  await page.click('.wg-trilho [data-wg="catalogo"]')
  await expect(page.locator('#wg-gaveta')).toBeHidden()
})
