// Cancelamentos observados no SICAR — aba do Painel do Gestor (view vw_imac_cancelamentos_observados, migration 388).
// CAR que a foto diária viu passar a cancelado, com o pedido da SEMA que deu origem (ou sem pedido).
// Lista, filtros e detalhe são da peça comum (js/lista-detalhe.js); rótulos de documento e resposta, de js/imac-demandas.js.

const CAN = { lista: [], tela: null }
const CAN_TIPO = { IRU: { rotulo: 'Imóvel rural' }, AST: { rotulo: 'Assentamento' }, PCT: { rotulo: 'Povos e comunidades tradicionais' } }

const canDef = {
  campos: {
    passo: { titulo: 'Pedido de origem', valor: c => (c.demanda_id ? 'com' : 'sem'), opcoes: {
      com: { rotulo: 'Com pedido da SEMA', curto: 'Com pedido', dica: 'Há demanda ao IMAC' },
      sem: { rotulo: 'Sem pedido da SEMA', curto: 'Sem pedido' },
    } },
    uc: { titulo: 'Unidade de conservação', valor: c => c.uc_id || c.uc_nome, nome: c => c.uc_nome || 'UC', sem: 'Fora das UCs' },
    tipo: { titulo: 'Tipo do cadastro', valor: c => c.tipo_imovel, opcoes: CAN_TIPO },
  },
  marcas: { semResposta: { rotulo: 'Sem resposta do IMAC', vale: c => !!c.demanda_id && !c.resposta_resultado } },
  texto: c => [c.cod_imovel, c.uc_nome, c.municipio, c.protocolo, c.demanda_titulo].join(' '),
}
// "AC-1200500-AAAA…AAAA": o código inteiro fica no detalhe, com Copiar.
const canCodCurto = s => String(s || '').replace(/^(AC-\d{7}-.{4}).+(.{4})$/, '$1…$2')
const canResposta = c => (c.resposta_resultado ? `O IMAC respondeu: ${IMD_RESULTADOS[c.resposta_resultado] || c.resposta_resultado}.` : 'O IMAC ainda não deu resposta oficial.')

async function canMontar(el, acoes) {
  CAN.tela = imtCriar({
    id: 'can', ficha: 'can-ficha', el, acoes, chave: 'siguc_canc_tela', eu: () => appState.usuario && appState.usuario.id, def: canDef, lista: () => CAN.lista, vaziaInteira: true,
    agrupar: { passo: 'Pedido', uc: 'UC' },
    textos: {
      lista: 'Lista de cancelamentos', buscar: 'Buscar CAR, UC, protocolo…', buscarRotulo: 'Buscar cancelamento', detalhe: 'Detalhe do cancelamento', todos: 'Todos',
      semFiltro: 'Nenhum cancelamento com esses filtros.', vazia: () => 'Nenhum cancelamento observado desde o início da foto diária do SICAR (20/12/2026).',
      escolha: 'Escolha um cancelamento na lista.', detalheVazio: '', naoAchou: 'Cancelamento não encontrado.',
    },
    pe: () => '<section class="imt-fac imt-pe-texto"><p>O SICAR não informa o dia do cancelamento. A data é o intervalo entre duas fotos diárias.</p></section>',
    linha: c => ({ nome: c.cod_imovel, titulo: 'CAR em ' + (c.municipio || 'município não informado'),
      meta: `${esc(c.uc_nome || 'Fora das UCs')} · <span class="imt-prot">${esc(canCodCurto(c.cod_imovel))}</span>`,
      sit: `${imdDataBR(c.situacao_desde_min)} a ${imdDataBR(c.situacao_desde)}`, nivel: 'neutro',
      extra: c.demanda_id ? esc(c.protocolo) + (c.resposta_resultado ? '' : ' · sem resposta oficial') : '' }),
    buscar: async id => ({ data: CAN.lista.find(c => c.id === id) }),
    cabeca: c => canCodCurto(c.cod_imovel),
    topo: c => `<header class="imt-det-topo"><h4 class="imt-det-tit">CAR em ${esc(c.municipio || 'município não informado')}</h4>
      <p class="imt-meta">${esc(c.uc_nome || 'Fora das UCs')} · ${esc((CAN_TIPO[c.tipo_imovel] || {}).rotulo || c.tipo_imovel || '')}</p>
      <p class="imt-det-sit">Cancelado entre ${esc(imdDataBR(c.situacao_desde_min))} e ${esc(imdDataBR(c.situacao_desde))}</p></header>`,
    passo: c => c.demanda_id ? { texto: `Há uma demanda da SEMA sobre este CAR. ${canResposta(c)}`, acao: 'demanda', rotulo: 'Abrir a demanda' }
      : { texto: 'Nenhuma demanda da SEMA pediu este cancelamento.' },
    corpo: c => imtSec('Número do CAR', `<p class="imt-desc imt-cod can-cod">${esc(c.cod_imovel)}</p><div class="imt-docs"><button type="button" class="btn btn-xs btn-secondary" data-imt-copiar="${esc(c.cod_imovel)}">${bico('clipboard')} Copiar</button></div>`)
      + (c.demanda_id ? imtSec('Pedido de origem', imtDl([['Protocolo', esc(c.protocolo)], ['Assunto', esc(c.demanda_titulo || '')], ['Documento', esc((IMD_TIPOS[c.tipo_documento] || {}).rotulo || '')],
        ['Enviado em', c.enviado_em ? esc(imdDataBR(c.enviado_em)) : ''], ['Resposta', esc(c.resposta_resultado ? `${IMD_RESULTADOS[c.resposta_resultado] || c.resposta_resultado}${c.resposta_em ? ' em ' + imdDataBR(c.resposta_em) : ''}` : 'Sem resposta oficial')]])) : ''),
    acao: (a, c) => mudarModo('imac', c.demanda_id),
  })
  const { data, error } = await db.from('vw_imac_cancelamentos_observados').select('*').order('situacao_desde', { ascending: false }).limit(1000)
  if (error) { CAN.tela.erro(`Não foi possível carregar os cancelamentos: ${esc(error.message)}`); return }
  CAN.lista = (data || []).map(c => ({ ...c, id: `${c.cod_imovel}|${c.demanda_id || ''}` }))
  CAN.tela.desenhar()
}
