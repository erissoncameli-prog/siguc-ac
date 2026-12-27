// Validação de Campo das brigadas em colunas (js/lista-detalhe.js): lista pelo que fazer e a ficha do registro ao lado. Prefixo vca.
// O mapa, o incêndio evitado e os animais ficam em js/validacao-campo-mapa.js, -evitado.js e -fauna.js.

const VCA = { registros: [], tela: null, perfil: '' }

const VCA_PASSOS = {
  voltou:    { rotulo: 'Voltou corrigido',          curto: 'Corrigidos',   dica: 'O brigadista já corrigiu', urgente: true },
  analisar:  { rotulo: 'Para analisar',             curto: 'Para analisar', dica: 'Confira e decida', urgente: true },
  fauna:     { rotulo: 'Falta confirmar a espécie', curto: 'Fauna',        dica: 'Registro já validado', urgente: true },
  correcao:  { rotulo: 'Com o brigadista',          curto: 'Em correção',  dica: 'Correção pedida' },
  validado:  { rotulo: 'Validados',                 curto: 'Validados' },
  rejeitado: { rotulo: 'Rejeitados',                curto: 'Rejeitados' },
}
const VCA_SIT = { aguardando: ['Para analisar', 'alerta'], requer_correcao: ['Em correção', 'info'], validado: ['Validado', 'feito'], rejeitado: ['Rejeitado', 'erro'] }
const VCA_NATUREZA = { prevencao: { rotulo: 'Prevenção' }, combate: { rotulo: 'Combate' }, monitoramento: { rotulo: 'Monitoramento' } }
const VCA_ATIVIDADE = {
  fogo: 'Combate a fogo', educacao_ambiental: 'Educação ambiental', limpeza: 'Limpeza e aceiro', reconhecimento: 'Reconhecimento', plantio: 'Plantio',
  primeiros_socorros: 'Primeiros socorros', queima_controlada: 'Queima controlada', outro: 'Outra atividade',
}
const VCA_ORIGEM = { denuncia_193: 'Denúncia ao 193', informacao_populares: 'Informação de moradores', ronda_brigada: 'Ronda da brigada', outro: 'Outro' }
const VCA_METODO = { estimativa: 'no olho', vertices: 'pontos de GPS', perimetro: 'andando em volta' }
const VCA_SEXO = { masculino: 'Masculino', feminino: 'Feminino', outro: 'Outro' }
const VCA_VEREDITO = { confirmado: 'Confirmado', falso_positivo: 'Alarme falso', nao_localizado: 'Não localizado' }

// ── Regras (puras) ──────────────────────────────────────────────────
const _vcaCorrigiu = h => !!h && ['correcao_enviada', 'corrigido'].includes(h.acao)
function vcaPasso(r) {
  const s = r.status_validacao
  if (s === 'aguardando') return _vcaCorrigiu((r.historico || []).slice(-1)[0]) ? 'voltou' : 'analisar'
  if (s === 'validado') return r.n_fauna_pendente > 0 ? 'fauna' : 'validado'
  return s === 'requer_correcao' ? 'correcao' : 'rejeitado'
}
const vcaDecidido = r => ['validado', 'rejeitado'].includes(r.status_validacao)
function vcaDuracao(h) {
  if (h == null) return ''
  const min = Math.round(h * 60)
  return [min >= 60 && `${Math.floor(min / 60)} h`, min % 60 && `${min % 60} min`].filter(Boolean).join(' ')
}
// Hora do Acre, em qualquer computador. O histórico do banco já vem na hora do Acre, sem o fuso no texto.
function vcaQuando(s) {
  if (!s) return ''
  s = String(s)
  if (/(Z|[+-]\d\d:?\d\d)$/.test(s)) return new Date(s).toLocaleString('pt-BR', { timeZone: 'America/Rio_Branco', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
  const [d, h = ''] = s.split('T'), [a, m, dd] = d.split('-')
  return `${dd}/${m}/${a.slice(2)}, ${h.slice(0, 5)}`
}
const vcaAtividade = r => r.atividade === 'outro' || !r.atividade ? (VCA_NATUREZA[r.natureza] || {}).rotulo || 'Registro' : VCA_ATIVIDADE[r.atividade] || r.atividade

const vcaDef = {
  campos: {
    passo: { titulo: 'O que fazer', valor: vcaPasso, opcoes: VCA_PASSOS },
    natureza: { titulo: 'Tipo', valor: r => r.natureza, opcoes: VCA_NATUREZA },
    atividade: { titulo: 'Atividade', valor: r => r.atividade, nome: r => VCA_ATIVIDADE[r.atividade] || r.atividade, todos: 'Todas' },
    brigada: { titulo: 'Brigada', valor: r => r.brigada_id, nome: r => r.brigada_nome || 'Sem nome', todos: 'Todas' },
    uc: { titulo: 'UC', valor: r => r.uc_id, nome: r => r.uc_nome || 'Sem nome', sem: 'Fora de UC', todos: 'Todas' },
  },
  marcas: {
    fauna: { rotulo: 'Com espécie a confirmar', vale: r => r.n_fauna_pendente > 0 && r.status_validacao !== 'rejeitado' },
    semgps: { rotulo: 'Sem GPS', vale: r => r.lat == null },
  },
  texto: r => [r.codigo_ocorrencia, r.brigadista_nome, r.brigada_nome, r.uc_nome, r.municipio, vcaAtividade(r), (VCA_NATUREZA[r.natureza] || {}).rotulo, r.descricao].join(' '),
  antiga: r => vcaDecidido(r) && !(r.n_fauna_pendente > 0) && Date.now() - Date.parse(r.validado_em || r.criado_em) > 90 * 864e5,
  // o que espera decisão: o mais antigo primeiro; o que já foi decidido: o mais novo
  ordenar: l => [...l].sort((a, b) => vcaDecidido(a) && vcaDecidido(b) ? Date.parse(b.validado_em || b.criado_em) - Date.parse(a.validado_em || a.criado_em) : Date.parse(a.criado_em) - Date.parse(b.criado_em)),
}

// ── Carga ───────────────────────────────────────────────────────────
async function vcaIniciar() {
  const usuario = await carregarUsuario()
  if (!usuario) { location.href = '../index.html'; return }
  const casca = html => { document.getElementById('app').innerHTML = `${gerarLayout('Validação de Campo', 'validacao-campo')}<div class="fade-in">${html}</div></div></div></div>`; carregarLogosSidebar() }
  if (!['biologo', 'tecnico', 'gestor', 'super_admin'].includes(usuario.perfil)) { casca('<p class="alert alert-danger">Acesso restrito a quem valida os registros das brigadas.</p>'); return }
  VCA.perfil = usuario.perfil
  casca('<div class="imt-alto"><p class="imt-sub" id="vca-frase"></p></div><div id="vca-lista"></div>')
  VCA.tela = imtCriar({
    id: 'vca', ficha: 'vca-ficha', el: document.getElementById('vca-lista'), chave: 'siguc_validacao_campo_tela', eu: () => usuario.id,
    def: vcaDef, lista: () => VCA.registros, fichaLarga: true, vaziaInteira: true, agrupar: { passo: 'O que fazer', brigada: 'Brigada', uc: 'UC' },
    textos: {
      lista: 'Lista de registros', buscar: 'Código, brigada ou UC…', buscarRotulo: 'Buscar registro', detalhe: 'Ficha do registro', todos: 'Todos',
      semFiltro: 'Nenhum registro com esses filtros.', escolha: 'Escolha um registro na lista.', detalheVazio: '', naoAchou: 'Registro não encontrado.',
      vazia: () => 'Nenhum registro ainda. Eles chegam pelo app das brigadas.',
      antigas: (n, aberto) => aberto ? 'Esconder os antigos' : `Ver os decididos há mais de 3 meses (${n})`,
    },
    linha: vcaLinha, buscar: vcaBuscar, cabeca: r => r.codigo_ocorrencia || 'Registro de campo', topo: vcaTopo, passo: vcaProximo, corpo: vcaCorpo, acao: vcaAcao,
    aoDesenhar: ficha => { imtAssinar(ficha); vcmMontar(ficha, VCA.tela.det); vceMontar(ficha, VCA.tela.det) },
    sujo: () => VCM.editado, aoAbrir: id => imtEndereco({ item: id }), aoFechar: () => { vcmDestruir(); imtEndereco({ item: '' }) },
  })
  await vcaCarregar(imtLerEndereco().item)
}
async function vcaCarregar(item) {
  const { data, error } = await imtTudo(() => db.from('vw_registros_validacao').select('*').order('criado_em', { ascending: false }).order('id'))
  if (error) { VCA.tela.erro(`Os registros não carregaram: ${esc(error.message)}`); return }
  VCA.registros = data
  const n = p => data.filter(r => vcaPasso(r) === p).length, comFauna = data.filter(vcaDef.marcas.fauna.vale).length
  document.getElementById('vca-frase').textContent = [imtQtd(n('analisar') + n('voltou'), 'registro para analisar', 'registros para analisar'), `${n('correcao')} em correção`, comFauna && `${comFauna} com espécie a confirmar`, imtQtd(n('validado') + n('fauna'), 'validado', 'validados')].filter(Boolean).join(' · ')
  VCA.tela.desenhar(item)
}
function vcaLinha(r) {
  const p = r.n_fauna_pendente, titulo = vcaAtividade(r), tipo = (VCA_NATUREZA[r.natureza] || {}).rotulo || ''
  return { titulo, meta: esc([r.brigada_nome, r.uc_nome || r.municipio].filter(Boolean).join(' · ') || 'Sem brigada'), sit: tipo === titulo ? '' : tipo, nivel: 'neutro',
    extra: p > 0 && r.status_validacao !== 'rejeitado' ? `<span class="imt-alerta">${imtQtd(p, 'espécie a confirmar', 'espécies a confirmar')}</span>` : esc(vcaQuando(r.data_hora_evento)) }
}

// ── Ficha ───────────────────────────────────────────────────────────
async function vcaBuscar(id) {
  const r = VCA.registros.find(x => x.id === id)
  if (!r) return { data: null }
  if (!VCA.tela.det || VCA.tela.det.id !== id) vcmDestruir()
  const [geo, fauna, gente, areas] = await Promise.all([
    db.rpc('registro_geojson', { p_id: id }), vcbBuscar(id),
    db.from('registro_participantes').select('id,nome,cpf,data_nascimento,sexo').eq('registro_campo_id', id).order('criado_em'),
    db.rpc('listar_areas_evitadas', { p_registro_id: id }),
  ])
  return { data: { ...r, geo: geo.data, fauna: fauna.data || [], faunaErro: !!fauna.error, gente: gente.data || [], genteErro: !!gente.error, areas: areas.data || [], areasErro: !!areas.error } }
}
function vcaTopo(r) {
  const [sit, nivel] = VCA_SIT[r.status_validacao] || [r.status_validacao, 'neutro']
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(vcaAtividade(r))}${r.uc_nome ? ` · ${esc(r.uc_nome)}` : ''}</h4>
    <p class="imt-meta">${esc([(VCA_NATUREZA[r.natureza] || {}).rotulo, vcaQuando(r.data_hora_evento), r.brigada_nome].filter(Boolean).join(' · '))}</p>
    <p class="imt-det-sit imt-${nivel}">${esc(sit)}${r.ocorrencia_id ? ' · virou ocorrência' : ''}</p>${r.descricao ? `<p class="imt-desc">${esc(r.descricao)}</p>` : ''}</header>`
}
function vcaProximo(r) {
  const p = vcaPasso(r)
  if (p === 'voltou') return { texto: `O brigadista corrigiu. O que foi pedido: ${r.motivo_rejeicao || 'sem motivo escrito'}`, acao: 'validar', rotulo: 'Validar' }
  if (p === 'analisar') return { texto: 'Confira o mapa, as fotos e os dados. Se estiver certo, valide.', acao: 'validar', rotulo: 'Validar' }
  if (p === 'fauna') return vcbConfirma() ? { texto: 'O registro já foi validado. Falta dizer se a espécie está certa.', acao: 'animal', rotulo: 'Conferir a espécie' } : { texto: 'O registro já foi validado. Falta o biólogo confirmar a espécie.' }
  if (p === 'correcao') return { texto: `Esperando o brigadista corrigir no app. O que foi pedido: ${r.motivo_rejeicao || 'sem motivo escrito'}` }
  if (p === 'rejeitado') return { texto: `Motivo da rejeição: ${r.motivo_rejeicao || 'sem motivo escrito'}` }
  return null
}

const vcaBtn = (a, r) => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${a}">${r}</button>`
const vcaHora = h => (h || '').slice(0, 5)
function vcaCorpo(r) {
  const s = r.status_validacao, bio = VCA.perfil === 'biologo', ha = v => `${formatNum(v, 2)} ha`
  const horario = [r.hora_inicio || r.hora_fim ? `${vcaHora(r.hora_inicio) || '?'} às ${vcaHora(r.hora_fim) || '?'}` : '', vcaDuracao(r.duracao_horas)].filter(Boolean).join(', ')
  const area = [r.area_estimada_ha != null && `${ha(r.area_estimada_ha)}${VCA_METODO[r.area_metodo] ? ` (${VCA_METODO[r.area_metodo]})` : ''}`, r.area_medida_ha != null && r.area_medida_ha !== r.area_estimada_ha && `medida ${ha(r.area_medida_ha)}`, r.area_validada_ha != null && `validada ${ha(r.area_validada_ha)}`].filter(Boolean).join(' · ')
  const lugar = r.lat == null ? '<span class="imt-alerta">Sem GPS</span>' : `<a class="imt-link" href="https://www.google.com/maps?q=${Number(r.lat)},${Number(r.lng)}" target="_blank" rel="noopener">${Number(r.lat).toFixed(5)}, ${Number(r.lng).toFixed(5)}</a>${r.precisao_gps_m ? ` (±${esc(String(r.precisao_gps_m))} m)` : ''}`
  const pdf = /\.pdf(\?|$)/i.test(r.lista_presenca_url || ''), presenca = !r.lista_presenca_url ? '' : pdf ? `<a class="btn btn-sm btn-secondary" ${_imtFoto(r.lista_presenca_url)} target="_blank" rel="noopener">${bico('download')} Abrir a lista em PDF</a>` : imtFotos([['Lista de presença', r.lista_presenca_url]])
  return `<div class="imt-lado">${vcmHTML(r)}
      ${imtSec('Fotos', imtFotos((r.fotos_urls || []).map((u, i) => [`Foto ${i + 1}`, u])) || '<p class="imt-nota imt-nota-1">O registro veio sem fotos.</p>')}
      <section class="imt-sec"><h4>Incêndio evitado</h4><div id="vce">${vceHTML(r)}</div></section></div>
    <div class="imt-resto">
      ${imtSec('Animais', r.faunaErro ? '<p class="imt-erro imt-nota-1">Os animais não carregaram. Atualize a página antes de decidir.</p>' : vcbHTML(r.fauna))}
      ${imtSec('O registro', imtDl([['Quem registrou', esc(r.brigadista_nome || '')], ['Equipe', esc(r.equipe || '')], ['Município', esc(r.municipio || '')], ['Regional', esc(r.regional || '')], ['Lugar', lugar], ['Acionada por', esc(VCA_ORIGEM[r.origem_acionamento] || '')], ['Horário', esc(horario)], ['Área', esc(area)],
        ['Bombeiros', r.integrada_cbmac ? 'Deram apoio' : ''], ['CIGMA', r.alerta_cigma ? 'Veio de um alerta' : ''], ['Pessoas', r.pessoas_alcancadas ? `${formatNum(r.pessoas_alcancadas, 0)} alcançadas` : ''], ['Decidido por', r.validado_por_nome ? `${esc(r.validado_por_nome)}, ${esc(vcaQuando(r.validado_em))}` : '']]))}
      ${imtSec('Lista de presença', presenca)}${imtSec('Participantes', vcaGenteHTML(r))}
      ${imtSec('Outras ações', `<div class="imt-docs">${(s === 'requer_correcao' || s === 'rejeitado' ? vcaBtn('validar', 'Validar') : '') + (s !== 'requer_correcao' ? vcaBtn('requer_correcao', 'Pedir correção') : '') + (!bio && s !== 'rejeitado' ? vcaBtn('rejeitado', 'Rejeitar') : '')
        + (r.ocorrencia_id ? `<a class="btn btn-sm btn-secondary" href="mapa.html?ocorrencia=${encodeURIComponent(r.ocorrencia_id)}">Ver a ocorrência no mapa</a>` : !bio && s === 'validado' ? vcaBtn('ocorrencia', 'Criar ocorrência') : '')}</div>`)}
      ${imtSec('Histórico', vcaHistHTML(r.historico || []))}</div>`
}
// Nome e CPF de participante ficam fechados até a pessoa pedir para ver
function vcaGenteHTML({ gente, genteErro }) {
  if (genteErro) return '<p class="imt-erro imt-nota-1">Os participantes não carregaram.</p>'
  const cpf = v => { const s = String(v || '').replace(/\D/g, ''); return s.length === 11 ? s.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : v || '—' }
  return gente.length ? `<details class="vca-gente"><summary>Ver ${imtQtd(gente.length, 'participante', 'participantes')}</summary><div class="table-wrap"><table><thead><tr><th>Nome</th><th>CPF</th><th>Nascimento</th><th>Sexo</th></tr></thead>
    <tbody>${gente.map(p => `<tr><td>${esc(p.nome || '—')}</td><td>${esc(cpf(p.cpf))}</td><td>${p.data_nascimento ? esc(formatData(p.data_nascimento)) : '—'}</td><td>${esc(VCA_SEXO[p.sexo] || '—')}</td></tr>`).join('')}</tbody></table></div></details>` : ''
}
function vcaHistHTML(h) {
  if (!h.length) return '<p class="imt-nota imt-nota-1">Nenhuma decisão ainda.</p>'
  const fez = { requer_correcao: 'Pediu correção', validado: 'Validou', rejeitado: 'Rejeitou', aguardando: 'Reenviou' }
  return `<ol class="imt-evs">${h.map(x => `<li class="imt-ev"><div class="imt-ev-quando">${esc([vcaQuando(x.em || x.data), x.usuario_nome || 'Sem identificação'].filter(Boolean).join(' · '))}</div>
    <div class="imt-ev-txt"><b>${esc(_vcaCorrigiu(x) ? 'Corrigiu e reenviou' : fez[x.tipo] || fez[x.acao] || x.tipo || x.acao || 'Mudou o registro')}</b>${x.geom_editada ? ', com o contorno corrigido' : ''}${Array.isArray(x.campos) && x.campos.length ? `<br>Mudou: ${esc(x.campos.join(', '))}` : ''}${x.motivo || x.obs ? `<br>${esc(x.motivo || x.obs)}` : ''}</div></li>`).join('')}</ol>`
}

// ── Ações ───────────────────────────────────────────────────────────
async function vcaAcao(acao, r, botao) {
  const T = VCA.tela
  if (acao === 'animal') { vcbAbrir(r, botao.dataset.id || (r.fauna.find(f => !f.identificacao_confirmada) || {}).id); return }
  if (acao.startsWith('area-')) { vceAcao(acao, r, botao); return }
  if (acao === 'ocorrencia') {
    const j = T.formulario('Criar ocorrência', `${imtRot('vca-titulo', 'Título')}<input class="form-control" id="vca-titulo" placeholder="Ex.: incêndio na margem do ramal">
      ${imtRot('vca-sev', 'Gravidade')}<select class="form-control" id="vca-sev"><option value="baixa">Baixa</option><option value="media" selected>Média</option><option value="alta">Alta</option><option value="critica">Crítica</option></select>
      <p class="imt-nota">Ela aparece no Mapa das UCs, no lugar deste registro.</p>`, 'Criar ocorrência')
    j.ok.addEventListener('click', async () => {
      const titulo = j.el.querySelector('#vca-titulo').value.trim()
      if (!titulo) { toast('Escreva o título da ocorrência.', 'warning'); return }
      if (await imtGravar(j.ok, () => db.rpc('promover_registro_a_ocorrencia', { p_rc_id: r.id, p_titulo: titulo, p_severidade: j.el.querySelector('#vca-sev').value }), 'Ocorrência criada.')) { j.fechar(); vcaCarregar(r.id) }
    })
    return
  }
  // validar | requer_correcao | rejeitado
  const valida = acao === 'validar', rej = acao === 'rejeitado', status = valida ? 'validado' : acao, contorno = VCM.editado ? '<p class="imt-nota">O contorno que você corrigiu no mapa vai junto.</p>' : ''
  const j = valida
    ? T.formulario('Validar o registro', `<fieldset class="vca-veredito"><legend class="imt-rot">O que se confirmou em campo <span class="imt-opc">(opcional)</span></legend>${Object.entries(VCA_VEREDITO).map(([k, t]) => `<label class="imt-check"><input type="radio" name="vca-veredito" value="${k}"> ${t}</label>`).join('')}</fieldset>
        ${imtRot('vca-motivo', 'Observação', true)}<textarea class="form-control" id="vca-motivo" rows="2"></textarea>${contorno}`, 'Validar')
    : T.formulario(rej ? 'Rejeitar o registro' : 'Pedir correção', `${imtRot('vca-motivo', rej ? 'Por quê' : 'O que precisa mudar')}<textarea class="form-control" id="vca-motivo" rows="3"></textarea>
        <p class="imt-nota">${rej ? 'Use para registro que não deve ser usado, como teste ou repetido.' : 'O brigadista lê este texto no app e corrige lá.'}</p>${contorno}`, rej ? 'Rejeitar' : 'Pedir correção', rej)
  j.ok.addEventListener('click', async () => {
    const motivo = j.el.querySelector('#vca-motivo').value.trim(), veredito = j.el.querySelector('[name="vca-veredito"]:checked')
    if (!valida && !motivo) { toast(rej ? 'Escreva o motivo.' : 'Escreva o que precisa mudar.', 'warning'); return }
    if (!await imtGravar(j.ok, () => db.rpc('validar_registro_campo', { p_id: r.id, p_status: status, p_motivo: motivo || null, p_veredito: veredito ? veredito.value : null, p_geom: vcmGeom() }), valida ? 'Registro validado.' : rej ? 'Registro rejeitado.' : 'Correção pedida.')) return
    VCM.editado = false   // o contorno já foi junto
    j.fechar()
    vcaCarregar(imtSeguinte(T, r.id))
  })
}

if (typeof module !== 'undefined') module.exports = { vcaPasso, vcaDuracao, vcaQuando }
