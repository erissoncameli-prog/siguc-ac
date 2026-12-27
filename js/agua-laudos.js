// ── SIGUC Qualidade da Água · lançar laudos ───────────────────
// Toda coleta que espera o laudo (status 'aguardando_lab'). A lista, os filtros e a ficha ao lado vêm de js/agua-fila.js. O
// laudo entra de um em um, na ficha, ou em lote (js/agua-lote.js). Aqui ficam a fila desta tela e o leitor do QR da etiqueta.

let _podeEditar = false
const lzDias = c => aguaDiasDesdeColeta(c.data_coleta)

const lzDef = {
  campos: {
    espera: { titulo: 'Há quanto tempo espera', valor: c => lzDias(c) > 30 ? 'atrasada' : lzDias(c) > 15 ? 'atencao' : 'recente', opcoes: {
      atrasada: { rotulo: 'Mais de 30 dias', dica: 'Cobre o laboratório', urgente: true },
      atencao: { rotulo: 'De 16 a 30 dias' },
      recente: { rotulo: 'Até 15 dias' },
    } },
    campanha: { titulo: 'Campanha', todos: 'Todas as campanhas', valor: c => c.campanha_mes, nome: aguaCampanhaTexto, grupo: c => c.campanha_nome, sem: 'Sem campanha', ordem: (a, b) => b.localeCompare(a) },
    rio: { titulo: 'Rio', todos: 'Todos os rios', valor: c => c.ponto_rio, nome: c => c.ponto_rio, sem: 'Não informado' },
  },
  texto: c => [c.ponto_nome, c.ponto_rio, c.codigo_ana, c.codigo_amostra].join(' '),
  ordenar: l => [...l].sort((a, b) => String(a.data_coleta).localeCompare(String(b.data_coleta))),   // a mais antiga primeiro
}

function lzLinha(c) {
  const n = lzDias(c), dia = aguaCampoTexto('data_coleta', c.data_coleta)
  return { nome: `${c.ponto_nome}, ${dia}`, titulo: c.ponto_nome, meta: [c.ponto_rio && esc(c.ponto_rio), dia, c.codigo_amostra && `<span class="imt-prot">${esc(c.codigo_amostra)}</span>`].filter(Boolean).join(' · '),
    sit: n === 0 ? 'Coletada hoje' : `${n} dia${n === 1 ? '' : 's'} esperando`, nivel: n > 30 ? 'erro' : n > 15 ? 'alerta' : 'neutro', extra: esc(aFaltasTexto(c.faltas_motivos)) }
}

function lzAcoes(estreita) {
  const b = (id, acao, icone, texto, cls) => `<button type="button" id="${id}" class="${estreita ? 'imt-cab-b' : 'btn ' + cls}" onclick="${acao}"${estreita ? ` aria-label="${texto}"` : ''}>${bico(icone)}${estreita ? '' : ' ' + texto}</button>`
  return (qrScannerSuportado() ? b('lz-btn-scan', 'lzEscanearQR()', 'camera', 'Escanear QR', 'btn-secondary') : '') + (_podeEditar ? b('lz-btn-lote', 'lzLote()', 'upload', 'Enviar laudos', 'btn-primary') : '')
}

function abrirLaudo(id) { return AQF.tela.abrir(id) }
function lzLote() { return aguaLoteAbrir({ coletas: AQF.lista || [], aoSalvar: () => aguaFilaCarregar() }) }

// A etiqueta do frasco traz só o texto do código. Achou, abre a ficha, esteja a coleta em que situação estiver.
async function lzEscanearQR() {
  const codigo = await qrScannerAbrir({ titulo: 'Escanear etiqueta da amostra' })
  if (!codigo) return
  const { data, error } = await db.from('agua_coletas').select('id, status').eq('codigo_amostra', codigo).is('excluido_em', null).maybeSingle()
  if (error) { toast('Sem resposta do servidor. Tente de novo.', 'error'); return }
  if (!data) { toast(`Código "${codigo}" não encontrado.`, 'error'); return }
  if (data.status !== 'aguardando_lab') toast(`Esta coleta já saiu da fila: ${AGUA_SITUACAO[data.status].toLowerCase()}.`, 'info')
  abrirLaudo(data.id)
}

;(async function () {
  const usuario = await carregarUsuario()
  if (!usuario) { location.href = '../index.html'; return }
  const { data: nivel } = await db.rpc('nivel_efetivo', { p_usuario: usuario.id, p_modulo_chave: 'agua' })
  if (!nivel || nivel === 'sem_acesso') { document.body.innerHTML = '<div class="mesa-sem-acesso">Você não tem acesso ao módulo Qualidade da Água.</div>'; return }
  _podeEditar = nivel === 'editar'
  document.getElementById('app').innerHTML = gerarLayout('Qualidade da Água — Laudos', 'agua-laudos') + '<div class="fade-in" id="lz-raiz"></div></div></div></div>'
  carregarLogosSidebar()
  await aguaFilaMontar(document.getElementById('lz-raiz'), {
    id: 'lz', chave: 'siguc_agua_laudos_tela', nome: 'Esperando laudo', def: lzDef, agrupar: { espera: 'Espera', campanha: 'Campanha', rio: 'Rio' }, linha: lzLinha, topoAcoes: lzAcoes,
    sub: 'Coletas que já vieram do campo e esperam o laudo do laboratório, da mais antiga para a mais nova.',
    textos: { buscar: 'Ponto ou código', buscarRotulo: 'Buscar por ponto, rio ou código', vazia: () => 'Nenhuma coleta esperando laudo. Veja o que falta coletar em <a href="agua-campanha.html">Campanha</a>.' },
    buscar: () => db.from('vw_agua_coletas_detalhe').select('*').eq('status', 'aguardando_lab').order('data_coleta'),
    numeros: (lista, porStatus) => aguaKpisFilaHTML(lista, c => `${c.ponto_nome} (${c.codigo_ana})`, porStatus, 'lz-kpis'),
  })
})()
