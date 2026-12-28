// Painel de Tarefas — rótulos, grupos e frases (puros, sem tela nem banco). Prefixo tar. Migrations 448 e 449.
// De quem é a vez, quem vê e quem pode o quê vêm prontos do banco (_tarefa_vez, _tarefa_papel, tarefa_detalhe.pode): aqui só se escreve.

const TAR_VEZ = {
  sua: { rotulo: 'Sua vez', curto: 'Sua vez' },
  conferir: { rotulo: 'Para você aprovar', curto: 'Aprovar' },
  outro: { rotulo: 'Esperando outra pessoa', curto: 'Esperando' },
  acompanha: { rotulo: 'Você só acompanha', curto: 'Acompanho' },
  geral: { rotulo: 'Outras tarefas', curto: 'Outras' },   // vê por causa do setor, ou por ser Super Admin
  encerrada: { rotulo: 'Encerradas', curto: 'Encerradas' },
}
const TAR_SITUACAO = {
  a_fazer: { rotulo: 'A fazer', nivel: 'neutro' }, andamento: { rotulo: 'Em andamento', nivel: 'info' }, revisao: { rotulo: 'Em revisão', nivel: 'info' },
  bloqueada: { rotulo: 'Bloqueada', nivel: 'alerta' }, concluida: { rotulo: 'Concluída', nivel: 'feito' }, cancelada: { rotulo: 'Cancelada', nivel: 'neutro' },
}
const TAR_QUADRO = ['a_fazer', 'andamento', 'revisao', 'bloqueada']
const TAR_PRAZO = {
  venceu: { rotulo: 'Vencidas', urgente: true }, semana: { rotulo: 'Vencem em até 7 dias' }, depois: { rotulo: 'Vencem depois' }, sem: { rotulo: 'Sem prazo' }, entregue: { rotulo: 'Já entregues' },
}
const TAR_ASSUNTO = {
  imac: { rotulo: 'Demanda ao IMAC', abre: id => `painel-gestor.html?visao=imac&demanda=${id}` }, ocorrencia: { rotulo: 'Ocorrência' },
  pesquisa: { rotulo: 'Pesquisa', abre: id => `pesquisas.html?pesquisa=${id}` }, projeto: { rotulo: 'Projeto do mapa', abre: id => `mapa.html?projeto=${id}` },
}
// O que cada comentário do sistema foi, na conversa
const TAR_CONVERSA = { entrega: 'Enviou para revisão', aprovacao: 'Aprovou', devolucao: 'Devolveu para ajuste', bloqueio: 'Avisou que parou', retomada: 'Retomou', conclusao: 'Concluiu', reabertura: 'Reabriu', cancelamento: 'Cancelou' }

// Ações que pedem texto. O banco confere de novo quem pode e o que é obrigatório.
const TAR_ACAO = {
  entregar: { titulo: 'Enviar para revisão', campo: 'O que foi feito', ok: 'Enviar', certo: 'Enviada para revisão.', arquivos: true },
  concluir: { titulo: 'Concluir a tarefa', campo: 'O que foi feito', ok: 'Concluir', certo: 'Tarefa concluída.', arquivos: true },
  aprovar: { titulo: 'Aprovar a entrega', campo: 'Comentário', opcional: true, ok: 'Aprovar e concluir', certo: 'Aprovada. A tarefa foi concluída.' },
  devolver: { titulo: 'Devolver para ajuste', campo: 'O que falta ajustar', ok: 'Devolver', certo: 'Devolvida para ajuste.' },
  bloquear: { titulo: 'Avisar que a tarefa parou', campo: 'O que está faltando', ok: 'Avisar', certo: 'Quem criou foi avisado.' },
  retomar: { titulo: 'Retomar a tarefa', campo: 'Como se resolveu', opcional: true, ok: 'Retomar', certo: 'Tarefa retomada.' },
  reabrir: { titulo: 'Reabrir a tarefa', campo: 'Por que está reabrindo', ok: 'Reabrir', certo: 'Tarefa reaberta.' },
  cancelar: { titulo: 'Cancelar a tarefa', campo: 'Por que está cancelando', ok: 'Cancelar a tarefa', certo: 'Tarefa cancelada.', perigo: true },
}

const tarQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const tarEncerrada = d => d.vez === 'encerrada'
// Datas como texto AAAA-MM-DD, do computador da pessoa (imtDia): nada de fuso
const tarDias = (dia, hoje) => Math.round((Date.parse(dia + 'T12:00Z') - Date.parse(hoje + 'T12:00Z')) / 864e5)
const tarDia = (dia, hoje) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}${dia.slice(0, 4) === hoje.slice(0, 4) ? '' : '/' + dia.slice(0, 4)}`
const tarFaixa = (d, hoje) => {
  if (d.situacao === 'revisao' || tarEncerrada(d)) return 'entregue'
  if (!d.prazo) return 'sem'
  const n = tarDias(d.prazo, hoje)
  return n < 0 ? 'venceu' : n <= 7 ? 'semana' : 'depois'
}
function tarPrazoTexto(d, hoje) {
  if (tarEncerrada(d)) return `${d.situacao === 'cancelada' ? 'cancelada' : 'concluída'} em ${tarDia(tarLocal(d.encerrado_em), hoje)}`
  if (d.situacao === 'revisao') return `entregue em ${tarDia(tarLocal(d.entregue_em), hoje)}`
  if (!d.prazo) return 'sem prazo'
  const n = tarDias(d.prazo, hoje)
  return n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : `${n < 0 ? 'venceu' : 'vence'} em ${tarDia(d.prazo, hoje)}`
}
// Dia local de um instante (o banco manda em UTC)
const tarLocal = iso => { const d = new Date(iso), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }

const tarNome = (p, eu) => !p ? 'Conta apagada' : p.id === eu ? 'você' : p.nome
const tarNomes = (l, eu) => { const n = l.map(p => tarNome(p, eu)); return n.length < 2 ? n[0] || 'ninguém' : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` }
// Na lista não cabe todo mundo
const tarCurto = (l, eu) => l.length > 2 ? `${tarNome(l[0], eu)} e mais ${l.length - 1}` : tarNomes(l, eu)
const tarMaiuscula = s => s.charAt(0).toUpperCase() + s.slice(1)

// `hoje` entra pela função para o teste escolher o dia
const tarDef = hoje => ({
  campos: {
    vez: { titulo: 'De quem é a vez', valor: d => d.vez, opcoes: TAR_VEZ },
    prazo: { titulo: 'Prazo', valor: d => tarEncerrada(d) ? '' : tarFaixa(d, hoje()), opcoes: TAR_PRAZO },
    situacao: { titulo: 'Situação', valor: d => d.situacao, opcoes: TAR_SITUACAO },
    quem: { titulo: 'Quem faz', todos: 'Qualquer pessoa', valor: d => d.responsaveis.map(p => p.id), nome: (d, v) => d.responsaveis.find(p => p.id === v).nome },
    setor: { titulo: 'Setor', todos: 'Todos', valor: d => d.setor || '', nome: d => d.setor || 'Sem setor', sem: 'Sem setor' },
    uc: { titulo: 'Unidade', todos: 'Todas', valor: d => d.uc_id || '', nome: d => d.uc || '', sem: 'Sem unidade' },
    tipo: { titulo: 'Tipo', todos: 'Todos', valor: d => d.tipo, nome: d => d.tipo_nome },
  },
  marcas: { minhas: { rotulo: 'Só as minhas', vale: d => !['chefia', 'setor', 'super'].includes(d.papel) }, urgente: { rotulo: 'Só as urgentes', vale: d => d.prioridade === 'urgente' }, criei: { rotulo: 'Só as que eu criei', vale: (d, f) => !!d.criador && d.criador.id === f.eu } },
  texto: d => `${d.codigo} ${d.titulo} ${d.criador ? d.criador.nome : ''} ${d.responsaveis.map(p => p.nome).join(' ')} ${d.uc || ''} ${d.tipo_nome}`,
  antiga: tarEncerrada,
  // urgente antes, depois o prazo mais perto; sem prazo no fim; encerradas da mais nova para a mais velha
  ordenar: l => [...l].sort((a, b) => tarEncerrada(a) && tarEncerrada(b) ? Date.parse(b.encerrado_em) - Date.parse(a.encerrado_em)
    : (b.prioridade === 'urgente') - (a.prioridade === 'urgente') || String(a.prazo || '9999').localeCompare(b.prazo || '9999') || Date.parse(a.criado_em) - Date.parse(b.criado_em)),
})

// O próximo passo: uma frase e UM botão. `outra` = segunda saída, em botão comum.
function tarPasso(d, eu) {
  const quem = tarNomes(d.responsaveis, eu), criador = tarNome(d.criador, eu), faltam = d.itens - d.feitos
  // quem disse e o quê: com duas pessoas na tarefa, só uma escreveu
  const ultimo = (tipo, verbo) => { const c = (d.conversa || []).filter(x => x.tipo === tipo).pop(); return c ? `${c.eu ? 'Você' : c.autor} ${verbo}: “${c.texto}”` : '' }
  const minha = (d.subtarefas || []).find(i => !i.feito_em && i.responsavel && i.responsavel.id === eu)
  if (tarEncerrada(d)) return null
  if (d.vez === 'conferir') {
    return { texto: `${ultimo('entrega', 'entregou')}${d.papel === 'admin' ? ` ${d.criador && d.espera >= 10 ? `${d.criador.nome} não respondeu em ${d.espera} dias úteis` : 'Quem criou não está mais no sistema'}, por isso a decisão passou para o Super Admin.` : ''}`,
      acao: 'aprovar', rotulo: 'Aprovar', outra: { acao: 'devolver', rotulo: 'Devolver para ajuste' } }
  }
  if (d.situacao === 'bloqueada') {
    const parou = ultimo('bloqueio', 'parou')
    if (d.vez === 'sua' && !minha) return { texto: d.pode.so_eu ? parou : `${parou} Resolva ou responda, e retome.`, acao: 'retomar', rotulo: 'Retomar' }
    if (d.pode.fazer) return { texto: `Esperando ${criador}. Se já se resolveu, retome.`, acao: 'retomar', rotulo: 'Retomar' }
  }
  if (d.pode.fazer && ['a_fazer', 'andamento'].includes(d.situacao)) {
    if (d.situacao === 'a_fazer') return { texto: d.pode.so_eu ? 'Marque quando começar.' : `Marque quando começar, para ${criador} saber.`, acao: 'comecar', rotulo: 'Começar' }
    if (faltam) return { texto: `${faltam === 1 ? 'Falta 1 subtarefa' : `Faltam ${faltam} subtarefas`} para ${d.pode.so_eu ? 'concluir' : 'enviar'}. Marque cada uma quando terminar.` }
    return d.pode.so_eu ? { texto: 'Terminou? Conte o que foi feito.', acao: 'concluir', rotulo: 'Concluir' } : { texto: `Terminou? Conte o que foi feito, e ${criador} confere.`, acao: 'entregar', rotulo: 'Enviar para revisão' }
  }
  if (minha && d.situacao !== 'revisao') return { texto: `Uma parte é com você: ${minha.texto}`, acao: 'minha-parte', rotulo: 'Marcar como feita' }
  if (d.papel === 'criador') return { texto: `A vez é de ${quem}.`, acao: 'cobrar', rotulo: 'Cobrar por comentário' }
  const porque = { chefia: 'por ser chefia do setor', setor: 'porque é do seu setor', super: 'por ser Super Admin' }[d.papel]
  if (porque) return { texto: `Você vê esta tarefa ${porque}. A vez é de ${d.situacao === 'revisao' || d.situacao === 'bloqueada' ? criador : quem}.` }
  if (d.papel === 'observador') return { texto: 'Você só acompanha. Não precisa fazer nada.' }
  if (d.situacao === 'revisao') return { texto: `Enviada. Agora ${criador} confere.${d.espera >= 3 ? ` Já são ${d.espera} dias úteis.` : ''}`, ...(d.espera >= 3 ? { acao: 'cobrar', rotulo: 'Cobrar por comentário' } : {}) }
  return { texto: `A vez é de ${quem}.` }
}

// O que mais dá para fazer, na ordem em que aparece. Nunca repete o botão do próximo passo.
function tarOutras(d, eu) {
  const passo = tarPasso(d, eu) || {}, ja = [passo.acao, passo.outra && passo.outra.acao], l = [], p = d.pode, viva = ['a_fazer', 'andamento'].includes(d.situacao)
  const por = (acao, icone, rotulo, quando) => { if (quando && !ja.includes(acao)) l.push({ acao, icone, rotulo }) }
  por('editar', 'edit', 'Editar', p.editar)
  por('prazo', 'clock', 'Mudar o prazo', p.editar)
  por('bloquear', 'alert-triangle', 'Avisar que parou', p.fazer && viva)
  por('entregar', 'check', 'Enviar para revisão', p.fazer && !p.so_eu && d.situacao === 'a_fazer' && d.itens === d.feitos)
  por('concluir', 'check', p.so_eu ? 'Concluir' : 'Concluir sem esperar a entrega', p.aprovar && (viva || d.situacao === 'bloqueada') && d.itens === d.feitos)
  por('reabrir', 'refresh-cw', 'Reabrir', tarEncerrada(d) && p.aprovar)
  por('link', 'link', 'Copiar o link', true)
  por('cancelar', 'x', 'Cancelar a tarefa', p.gerir)
  return l
}

// Arquivos aceitos (os mesmos do bucket). O tipo sai do nome: o Windows manda CSV como Excel e KML sem tipo nenhum.
const TAR_MB = 15
const TAR_ARQUIVOS = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', txt: 'text/plain', csv: 'text/csv', zip: 'application/zip', doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', kml: 'application/vnd.google-earth.kml+xml', kmz: 'application/vnd.google-earth.kmz',
}
const tarExt = nome => (String(nome).match(/\.([a-z0-9]{1,5})$/i) || ['', ''])[1].toLowerCase()

if (typeof module !== 'undefined') module.exports = { TAR_VEZ, TAR_SITUACAO, TAR_QUADRO, TAR_ACAO, TAR_ARQUIVOS, tarDef, tarFaixa, tarPrazoTexto, tarPasso, tarOutras, tarNomes, tarCurto, tarExt, tarDia }
