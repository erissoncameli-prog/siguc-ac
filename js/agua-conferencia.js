// ── SIGUC Qualidade da Água · conferência ─────────────────────
// Coletas em quarentena: algum valor é duvidoso e alguém precisa comparar com o laudo. A lista, os filtros e a ficha ao lado
// vêm de js/agua-fila.js; aqui fica só o que é desta tela. Lê a TABELA, não a view, por isso tira as excluídas.

// `quarentena_motivo` é frase, com o valor medido no meio, e pode juntar vários achados separados por ' | ' (migration 253).
// O tipo sai de palavra-chave, só para a tela: nada é gravado, e motivo que não casa vira "Outro" e continua à vista.
const AGC_MOTIVO = {
  devolvida: { rotulo: 'Devolvida à conferência',        curto: 'Devolvida',                re: /devolvida à confer/i },
  solidos:   { rotulo: 'Sólidos em suspensão (unidade)', curto: 'Sólidos em suspensão',     re: /sólidos em suspens/i },
  od:        { rotulo: 'OD acima da saturação',          curto: 'OD acima da saturação',    re: /\bOD\b|satura[çc]/i },
  ph:        { rotulo: 'pH fora da escala',              curto: 'pH fora da escala',        re: /\bpH\b/i },
  ano:       { rotulo: 'Ano da campanha não bate',       curto: 'Ano da campanha não bate', re: /ano da campanha/i },
  sem_lab:   { rotulo: 'Laudo sem nenhum resultado',     curto: 'Laudo sem resultado',      re: /sem nenhum resultado/i },
  outro:     { rotulo: 'Outro motivo',                   curto: 'Outro motivo',             re: /./ },
}
const agcSegmentos = c => (c.quarentena_motivo || '').split(' | ').filter(s => s.trim())
// Os tipos desta coleta. Devolvida vale pela coleta toda: o que a pessoa escreveu pode citar qualquer parâmetro.
function agcMotivos(c) {
  const t = agcSegmentos(c).map(s => Object.keys(AGC_MOTIVO).find(k => AGC_MOTIVO[k].re.test(s)))
  return t.includes('devolvida') ? ['devolvida'] : t.length ? [...new Set(t)] : ['outro']
}
const agcPonto = c => c.agua_pontos_coleta || {}, agcCampanha = c => c.agua_campanhas || {}
const agcCampo = (titulo, chave, todos) => ({ titulo, todos, valor: c => agcPonto(c)[chave], nome: c => agcPonto(c)[chave], sem: 'Não informado' })

const agcDef = {
  campos: {
    passo: { titulo: 'Por onde começar', valor: c => agcMotivos(c)[0] === 'devolvida' ? 'devolvida' : c.laudo_url ? 'laudo' : 'papel', opcoes: {
      devolvida: { rotulo: 'Devolvidas por alguém', curto: 'Devolvidas', dica: 'Leia o motivo', urgente: true },
      laudo: { rotulo: 'Com o laudo guardado', curto: 'Com laudo', dica: 'Dá para conferir agora' },
      papel: { rotulo: 'Sem laudo guardado', curto: 'Sem laudo', dica: 'Procure o papel' },
    } },
    motivo: { titulo: 'Tipo de problema', valor: agcMotivos, opcoes: AGC_MOTIVO },
    campanha: { titulo: 'Campanha', todos: 'Todas as campanhas', valor: c => agcCampanha(c).mes, nome: c => `${agcCampanha(c).nome} · ${agcCampanha(c).rotulo}`, grupo: c => agcCampanha(c).nome, sem: 'Sem campanha', ordem: (a, b) => b.localeCompare(a) },
    ano: { titulo: 'Ano', todos: 'Todos os anos', valor: c => String(agcCampanha(c).ano || ''), nome: c => String(agcCampanha(c).ano), ordem: (a, b) => b - a },
    bacia: agcCampo('Bacia', 'bacia', 'Todas as bacias'),
    rio: agcCampo('Rio', 'rio', 'Todos os rios'),
    municipio: agcCampo('Município', 'municipio', 'Todos os municípios'),
    ponto: agcCampo('Ponto', 'nome', 'Todos os pontos'),
  },
  texto: c => [c.linha_origem_planilha, agcPonto(c).nome, agcPonto(c).rio, agcPonto(c).codigo_ana, c.codigo_amostra].join(' '),
  // na ordem da planilha, que é a do papel; as do app, sem linha, vêm depois
  ordenar: l => [...l].sort((a, b) => (a.linha_origem_planilha ?? 1e9) - (b.linha_origem_planilha ?? 1e9) || String(a.data_coleta).localeCompare(String(b.data_coleta))),
}

function agcLinha(c) {
  const p = agcPonto(c), t = agcMotivos(c), dia = aguaCampoTexto('data_coleta', c.data_coleta)
  return { nome: `${p.nome}, ${dia}`, titulo: p.nome || 'Ponto não informado', meta: [p.rio && esc(p.rio), dia, c.codigo_amostra && `<span class="imt-prot">${esc(c.codigo_amostra)}</span>`].filter(Boolean).join(' · '),
    sit: t.length > 1 ? `${t.length} problemas` : AGC_MOTIVO[t[0]].curto, nivel: t.length > 1 || t[0] === 'devolvida' ? 'erro' : 'alerta', extra: c.linha_origem_planilha == null ? '' : `linha ${esc(c.linha_origem_planilha)}` }
}

function abrirAg(id) { return AQF.tela.abrir(id) }

;(async function () {
  const usuario = await carregarUsuario()
  if (!usuario) { location.href = '../index.html'; return }
  const { data: nivel } = await db.rpc('nivel_efetivo', { p_usuario: usuario.id, p_modulo_chave: 'agua' })
  if (nivel !== 'editar') { document.body.innerHTML = '<div class="mesa-sem-acesso">Sem acesso à conferência de Qualidade da Água.</div>'; return }
  document.getElementById('app').innerHTML = gerarLayout('Qualidade da Água — Conferência', 'agua-conferencia') + '<div class="fade-in" id="ag-raiz"></div></div></div></div>'
  carregarLogosSidebar()
  await aguaFilaMontar(document.getElementById('ag-raiz'), {
    id: 'ag', chave: 'siguc_agua_conferencia_tela', nome: 'Em conferência', def: agcDef, agrupar: { campanha: 'Campanha', rio: 'Rio', passo: 'Laudo' }, agruparDe: 'campanha', linha: agcLinha,
    sub: 'Coletas com algum valor duvidoso. Compare com o laudo, corrija e marque como completa. Se a dúvida continuar, deixe em conferência.',
    textos: { buscar: 'Ponto ou código', buscarRotulo: 'Buscar por ponto, rio, código ou linha da planilha', vazia: () => 'Nenhuma coleta esperando conferência.' },
    buscar: () => db.from('agua_coletas').select('*, agua_pontos_coleta(nome,codigo_ana,rio,bacia,municipio), agua_campanhas(ano,ordem,mes,nome,rotulo)')
      .eq('status', 'quarentena').is('excluido_em', null).order('linha_origem_planilha'),
    numeros: (lista, porStatus, total) => aguaKpisQuarentenaHTML(lista, total, c => `${c.linha_origem_planilha == null ? '' : `linha ${c.linha_origem_planilha} · `}${agcPonto(c).nome || ''}`, porStatus, 'ag-kpis'),
  })
})()
