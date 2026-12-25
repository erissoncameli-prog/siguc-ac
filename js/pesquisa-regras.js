// Gestão de Pesquisa: o que a mesa e o portal têm em comum (migrations 399 a 400c).
// Quem decide é o banco (funções pesq_*). Aqui só rótulo, prazo em texto, envio de arquivo e conferência do SHA-256.
const PSQ_ETAPAS = {
  submetida:    { rotulo: 'Conferência',  passo: 2, coluna: 'conferencia', portal: 'Conferência dos documentos' },
  pareceres:    { rotulo: 'Pareceres',    passo: 3, coluna: 'pareceres',   portal: 'Pareceres técnicos' },
  decisao:      { rotulo: 'Decisão',      passo: 4, coluna: 'decisao',     portal: 'Decisão da Diretoria' },
  manifestacao: { rotulo: 'Manifestação', passo: 4, coluna: 'decisao',     portal: 'Negada, aguardando a sua manifestação' },
  termos:       { rotulo: 'Termo e autorização', passo: 5, coluna: 'termos', portal: 'Termo de Compromisso' },
  em_campo:     { rotulo: 'Em campo',     passo: 6, coluna: 'campo',       portal: 'Autorizada, em campo' },
  relatorios:   { rotulo: 'Relatórios',   passo: 7, coluna: 'campo',       portal: 'Relatórios' },
  encerrada:    { rotulo: 'Encerrada',    passo: 8, coluna: 'fechadas',    portal: 'Encerrada' },
  arquivada:    { rotulo: 'Arquivada',    passo: 0, coluna: 'fechadas',    portal: 'Arquivada' },
}
const PSQ_PASSOS = ['Envio', 'Conferência', 'Pareceres', 'Decisão', 'Termo', 'Em campo', 'Relatórios', 'Encerrada']
// etapas do fluxo antigo de 13 passos, que só aparecem no histórico de pedidos anteriores
const PSQ_ETAPAS_ANTIGAS = { triagem: 'Triagem', analise_tecnica: 'Análise técnica', parecer_juridico: 'Parecer da diretoria', aap_emissao: 'Autorização',
  aap_assinatura: 'Emissão da autorização', aap_publicada: 'Autorização entregue', relatorio_parcial: 'Relatório parcial', relatorio_final: 'Relatório final', analise_relatorio: 'Análise do relatório' }
const PSQ_TIPOS = { fauna: 'Fauna', flora: 'Flora', genetica: 'Genética', ecossistema: 'Ecossistema', socioambiental: 'Socioambiental', outro: 'Outro' }
const PSQ_RESULTADO = { autorizada: 'Autorizada', negada: 'Negada', desistencia: 'Desistência', sem_resposta: 'Sem resposta no prazo', cancelada: 'Autorização cancelada', concluida: 'Concluída', teste: 'Pedido de teste' }
const PSQ_SIT_DOC = { falta: 'Falta enviar', enviado: 'Aguardando conferência', aceito: 'Aceito', recusado: 'Recusado', substituido: 'Versão anterior' }
const PSQ_CONCLUSAO = { favoravel: 'Favorável', favoravel_condicoes: 'Favorável com condições', contrario: 'Contrário' }
const PSQ_CRITERIOS = { oportunidade: 'Oportunidade da pesquisa', exequibilidade: 'Viabilidade', originalidade: 'Originalidade', metodos: 'Métodos',
  categoria_uc: 'Combina com a categoria da UC', plano_manejo: 'Combina com o plano de manejo', impactos: 'Impactos na UC' }
const PSQ_NOTAS = { adequado: 'Adequado', ressalva: 'Com ressalva', inadequado: 'Inadequado', nao_se_aplica: 'Não se aplica' }
const PSQ_REL = { final: 'Relatório final', coleta: 'Relatório de coleta', parcial: 'Relatório parcial', complementar: 'Relatório complementar' }
const PSQ_SIT_REL = { pendente: 'A entregar', entregue: 'Em avaliação', aprovado: 'Aprovado', exigencia: 'Devolvido para correção', reprovado: 'Reprovado' }
const PSQ_FUNCOES = { co_orientador: 'Coorientação', pesquisador_colaborador: 'Pesquisador(a) colaborador(a)', mestrando: 'Mestrado', doutorando: 'Doutorado', bolsista: 'Bolsista', tecnico_campo: 'Técnico(a) de campo', estagiario: 'Estágio', auxiliar: 'Auxiliar' }
const PSQ_IDA = { pedida: 'Aguardando a UC', falta_termo: 'Falta o termo de riscos', confirmada: 'Confirmada', recusada: 'Recusada', cancelada: 'Cancelada' }
const PSQ_MATERIAL = { animal: 'Animal', vegetal: 'Planta', fungo: 'Fungo', mineral: 'Mineral', historico: 'Histórico ou arqueológico', outro: 'Outro' }
const PSQ_BUCKET = 'pesquisa-documentos'
const PSQ_TAM_MAX = 20 * 1024 * 1024

const psqMsg = e => String((e && (e.message || e.error_description)) || e || 'erro').replace(/^pesquisa:\s*/, '').replace(/^./, c => c.toUpperCase())
const psqEtapa = e => (PSQ_ETAPAS[e] || {}).rotulo || PSQ_ETAPAS_ANTIGAS[e] || e || '—'
// data pura ('AAAA-MM-DD') sem passar por fuso: new Date() viraria o dia anterior no Acre
function psqData(v) {
  if (!v) return '—'
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v.split('-').reverse().join('/')
  const d = new Date(v)
  return isNaN(d) ? '—' : d.toLocaleDateString('pt-BR')
}
const psqDataHora = v => v ? new Date(v).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
function psqDias(data, hoje) {
  if (!data) return null
  const [a, m, d] = String(data).slice(0, 10).split('-').map(Number)
  const h = hoje ? new Date(hoje) : new Date()
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(h.getFullYear(), h.getMonth(), h.getDate())) / 864e5)
}
// { txt, cls } do prazo; nulo quando não há prazo correndo
function psqPrazo(data, hoje) {
  const n = psqDias(data, hoje)
  if (n === null) return null
  if (n < 0) return { txt: n === -1 ? 'venceu ontem' : `venceu há ${-n} dias`, cls: 'vencido', dias: n }
  if (n === 0) return { txt: 'vence hoje', cls: 'breve', dias: 0 }
  return { txt: n === 1 ? 'vence amanhã' : `vence em ${n} dias`, cls: n <= 5 ? 'breve' : 'ok', dias: n }
}
const psqTam = b => !b ? '' : b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1).replace('.', ',') + ' MB'

async function psqSha256(blob) {
  const h = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('')
}
// Sobe o arquivo e registra no processo. O código SHA-256 calculado aqui é o que a SEMA confere ao abrir.
async function psqEnviarDoc(cli, pesquisaId, tipo, arquivo, extra) {
  if (!arquivo || !arquivo.size) throw new Error('O arquivo está vazio.')
  if (arquivo.size > PSQ_TAM_MAX) throw new Error('O arquivo passa de 20 MB.')
  const sha = await psqSha256(arquivo)
  const ext = (arquivo.name.match(/\.([a-z0-9]{1,5})$/i)?.[1] || 'bin').toLowerCase()
  const caminho = `${pesquisaId}/${tipo}_${Date.now()}.${ext}`
  const { error: e1 } = await cli.storage.from(PSQ_BUCKET).upload(caminho, arquivo, { contentType: arquivo.type || undefined })
  if (e1) throw new Error('Não foi possível enviar o arquivo: ' + e1.message)
  const { data, error: e2 } = await cli.rpc('pesq_documento_registrar', { p: { pesquisa_id: pesquisaId, tipo, caminho, nome: arquivo.name, sha256: sha, ...extra } })
  if (e2) throw new Error(psqMsg(e2))
  return data
}
// O que o pesquisador precisa fazer agora. Nulo = a vez é da SEMA.
function psqVezPesquisador(d) {
  const p = d.pesquisa
  if (p.complementacao_solicitada) return { titulo: 'Envie o que falta', texto: p.complementacao_motivo || '', prazo: p.complementacao_prazo, acao: 'complemento' }
  if (p.etapa === 'manifestacao') return { titulo: 'O pedido foi negado', texto: 'Você pode se manifestar. A equipe técnica faz um novo parecer e a Diretoria decide de novo.', prazo: p.prazo_etapa, acao: 'manifestar' }
  if (p.etapa === 'termos') {
    const t = (d.exigidos || []).find(x => x.tipo === 'termo_compromisso')
    if (t && t.situacao !== 'falta' && t.situacao !== 'recusado') return null
    return { titulo: 'Falta o Termo de Compromisso', texto: 'A Diretoria autorizou a pesquisa. Envie o termo assinado por toda a equipe e pelo responsável da instituição. Só depois disso a autorização é emitida.', prazo: p.prazo_etapa, acao: 'termo' }
  }
  const rel = (d.relatorios || []).filter(r => r.status === 'pendente' || r.status === 'exigencia')
  if (p.etapa === 'relatorios' && rel.length) return { titulo: rel.length > 1 ? 'Entregue os relatórios' : 'Entregue o ' + PSQ_REL[rel[0].tipo].toLowerCase(), texto: rel.map(r => r.observacoes).filter(Boolean).join(' '), prazo: rel[0].prazo, acao: 'relatorios' }
  if (p.etapa === 'em_campo') return { titulo: 'Boa pesquisa!', texto: 'Quando terminar o campo, informe a data. Os prazos dos relatórios contam a partir dela.', prazo: null, acao: 'campo' }
  return null
}
