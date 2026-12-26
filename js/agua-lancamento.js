// ── SIGUC Qualidade da Água — formulário de valores da mesa ───
// Comum a Laudos (prefixo lz) e Conferência (prefixo ag): campos, leitura do que foi digitado,
// alertas e a pergunta antes de fechar. O número em si é de js/agua-campo.js (aLerNumero).

const AGUA_CAMPOS_CAMPO = [
  ['temp_ar', 'Temp. ar (°C)'], ['temp_amostra', 'Temp. amostra (°C)'],
  ['ph', 'pH'], ['od', 'OD (mg/L)'],
  ['turbidez', 'Turbidez (UNT)'], ['condutividade_eletrica', 'Condutividade (µS/cm)'],
]
const AGUA_CAMPOS_LAB = [
  ['dbo', 'DBO (mg/L)'], ['nitrogenio_total', 'Nitrogênio total'], ['nitrogenio_amoniacal', 'Nitrogênio amoniacal'],
  ['nitratos', 'Nitratos'], ['fosforo_total', 'Fósforo total'], ['ortofosfato_dissolvido', 'Ortofosfato dissolvido'],
  ['solidos_dissolvidos_totais', 'Sólidos dissolvidos totais'], ['solidos_suspensao_totais', 'Sólidos em suspensão totais'],
  ['coliformes_termotolerantes', 'Coliformes termotolerantes'], ['coliformes_totais', 'Coliformes totais'],
  ['escherichia_coli', 'Escherichia coli'], ['alcalinidade_total', 'Alcalinidade total'],
  ['carbono_organico_total', 'Carbono orgânico total'], ['cloreto', 'Cloreto'],
  ['condutividade_especifica', 'Condutividade específica'], ['descarga_liquida', 'Descarga líquida'],
]
const AGUA_CAMPOS_TODOS = [...AGUA_CAMPOS_CAMPO, ...AGUA_CAMPOS_LAB]

// Texto do campo → { valor, limite, invalido }. "<1" no laudo quer dizer abaixo do que o método
// enxerga: grava metade do limite na coluna e o limite em `censurados` (migration 248).
function aguaLerValor(txt) {
  const t = String(txt ?? '').trim()
  const n = aLerNumero(t.replace(/^<\s*/, ''))
  if (Number.isNaN(n) || (t.startsWith('<') && !(n > 0))) return { valor: null, limite: null, invalido: true }
  return t.startsWith('<') ? { valor: n / 2, limite: n } : { valor: n, limite: null }
}

// Valor gravado → texto do campo
function aguaValorNoCampo(coleta, campo) {
  const limite = coleta.censurados?.[campo]
  return limite != null ? '<' + aNumeroNoCampo(limite) : aNumeroNoCampo(coleta[campo])
}

function aguaCamposHTML(pfx, campos, coleta, aoMudar) {
  return campos.map(([campo, rotulo]) => `
    <div class="form-group"><label class="form-label" for="${pfx}-f-${campo}">${esc(rotulo)}</label>
      <input class="form-control" id="${pfx}-f-${campo}" type="text" inputmode="decimal" autocomplete="off" value="${esc(aguaValorNoCampo(coleta, campo))}" oninput="${aoMudar}()">
      <div class="form-hint" id="${pfx}-h-${campo}"></div></div>`).join('')
}

// Tudo o que está digitado: { valores, censurados, invalido: rótulo do 1º campo ilegível ou null }
function aguaLerFormulario(pfx) {
  const r = { valores: {}, censurados: {}, invalido: null }
  for (const [campo, rotulo] of AGUA_CAMPOS_TODOS) {
    const l = aguaLerValor(document.getElementById(`${pfx}-f-${campo}`)?.value)
    r.valores[campo] = l.valor
    if (l.limite != null) r.censurados[campo] = l.limite
    if (l.invalido && !r.invalido) r.invalido = { campo, rotulo }
  }
  return r
}

// Aponta o campo ilegível e devolve true se há um.
function aguaAcusarInvalido(pfx, lido) {
  if (!lido.invalido) return false
  toast(`Confira o número em "${lido.invalido.rotulo}". Aceita vírgula e valores como <1.`, 'error')
  document.getElementById(`${pfx}-f-${lido.invalido.campo}`)?.focus()
  return true
}

// alertas === null: a conferência automática não respondeu (é diferente de "nada a conferir").
function aguaPintarAlertas(pfx, alertas, opts) {
  document.getElementById(`${pfx}-alertas`).innerHTML = alertas === null
    ? '<div class="aq-estado alerta" role="status">A conferência automática não respondeu. Compare os valores com o laudo antes de salvar.</div>'
    : aguaAlertasResumoHTML(alertas, opts)
  const { valores, censurados } = aguaLerFormulario(pfx)
  for (const [campo] of AGUA_CAMPOS_TODOS) {
    const hint = document.getElementById(`${pfx}-h-${campo}`)
    if (!hint) continue
    hint.innerHTML = (censurados[campo] != null ? `Abaixo do limite: entra na conta como ${aNumeroNoCampo(valores[campo])}. ` : '')
      + aguaAlertaHintHTML(aguaAlertaDoCampo(alertas, campo))
  }
}

// Pergunta o que for preciso antes de gravar. false = a pessoa voltou para conferir.
async function aguaConfirmarAlertas(alertas, ok) {
  if (alertas === null) {
    return sigucConfirmar({ titulo: 'Valores não conferidos', ok, texto: 'A conferência automática não respondeu, então nenhum valor foi comparado com o histórico do ponto. Você já conferiu com o laudo?' })
  }
  const texto = aguaAlertasTextoConfirmacao(alertas)
  return !texto || sigucConfirmar({ titulo: 'Valores fora do esperado', texto, ok })
}

// Laboratórios ativos, mais o da própria coleta se já foi desativado (senão salvar o apagaria).
function aguaLabsHTML(labs, atualId) {
  return '<option value="">Selecione...</option>' + labs.filter(l => l.ativo || l.id === atualId)
    .map(l => `<option value="${esc(l.id)}"${l.id === atualId ? ' selected' : ''}>${esc(l.nome)}${l.ativo ? '' : ' (inativo)'}</option>`).join('')
}

// Link do laudo anexado, sem sobra do endereço da coleta aberta antes. Devolve se há laudo.
function aguaLigarLaudo(link, url) {
  const ref = url ? fotoRef(url) : null
  link.removeAttribute('href')
  link.removeAttribute('data-foto-privada')
  if (ref) link.setAttribute('data-foto-privada', `${ref.bucket}|${ref.path}`)
  return !!ref
}

// Envia o arquivo do laudo e devolve os campos para gravar junto dos valores.
async function aguaEnviarLaudo(coletaId, arquivo) {
  const ext = arquivo.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'pdf'
  const up = await aComPrazo(aSubirArquivo(db, 'agua-laudos', coletaId, arquivo, ext).catch(erro => ({ erro })), 120000)
  if (!up) throw new Error('O envio do arquivo demorou demais. Tente de novo.')
  if (up.erro) throw up.erro
  return { laudo_url: up.url, laudo_arquivo: { sha256: up.sha256, nome: arquivo.name } }
}

// Arquivos de laudo desta coleta, do mais novo ao mais antigo, com quem enviou e a impressão digital.
async function aguaMostrarArquivos(caixa, coleta, aindaVale) {
  caixa.innerHTML = ''
  if (!coleta.laudo_url) return
  const r = await aComPrazo(db.from('agua_laudo_arquivos')
    .select('caminho, sha256, tamanho, nome_original, enviado_em, usuarios(nome_completo)')
    .eq('coleta_id', coleta.id).order('enviado_em', { ascending: false }), 15000)
  if (!aindaVale() || !r?.data?.length) return
  const atual = fotoRef(coleta.laudo_url)?.path
  caixa.innerHTML = r.data.map(a => `<div class="aq-arq">
      <a data-foto-privada="agua-laudos|${esc(a.caminho)}" target="_blank" rel="noopener">${esc(a.nome_original || 'Laudo')}</a>
      <span class="badge ${a.caminho === atual ? 'badge-verde' : 'badge-cinza'}">${a.caminho === atual ? 'Atual' : 'Anterior'}</span>
      <span class="aq-arq-det">Enviado${a.usuarios?.nome_completo ? ' por ' + esc(a.usuarios.nome_completo) : ''} em ${new Date(a.enviado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>
      ${a.sha256 ? `<span class="aq-arq-det">Impressão digital <span class="mono" title="${esc(a.sha256)}">${esc(a.sha256.slice(0, 12))}…</span></span>
      <button type="button" class="btn btn-xs btn-secondary" data-caminho="${esc(a.caminho)}" data-sha="${esc(a.sha256)}" onclick="aguaConferirArquivo(this)">Conferir arquivo</button>` : ''}
      <span class="aq-arq-res" role="status"></span></div>`).join('')
  assinarFotos(caixa)
}

// Baixa o arquivo guardado e compara com a impressão digital registrada no envio.
async function aguaConferirArquivo(btn) {
  const res = btn.parentElement.querySelector('.aq-arq-res'), soltar = btnEspera(btn)
  try {
    const r = await aComPrazo(db.storage.from('agua-laudos').download(btn.dataset.caminho), 60000)
    const igual = r?.data ? await aSha256(r.data) === btn.dataset.sha : null
    res.className = 'aq-arq-res ' + (igual === null ? 'aq-alerta-txt' : igual ? 'aq-ok-txt' : 'aq-erro-txt')
    res.textContent = igual === null ? 'Não foi possível baixar o arquivo agora.'
      : igual ? 'É o mesmo arquivo que foi enviado.' : 'O arquivo não é igual ao que foi enviado. Avise a gestão do módulo.'
  } finally { soltar() }
}

// O que está na janela agora, para saber se há algo não salvo.
function aguaRetrato(janela) {
  return JSON.stringify([...janela.querySelectorAll('input, select, textarea')].map(e => e.type === 'file' ? e.files?.[0]?.name || '' : e.value))
}
async function aguaPodeFechar(janela, retrato) {
  return aguaRetrato(janela) === retrato || sigucConfirmar({
    titulo: 'Sair sem salvar?', texto: 'O que você digitou nesta janela será perdido.', ok: 'Sair sem salvar', cancelar: 'Continuar aqui', perigo: true,
  })
}

// Enquanto salva: giro no botão e formulário parado (o que se digitasse agora não iria junto).
function aguaTravarEnquantoSalva(btn) {
  const corpo = btn.closest('.modal').querySelector('.modal-body')
  const soltar = btnEspera(btn)
  corpo.inert = true
  return () => { corpo.inert = false; soltar() }
}

function aguaErroAoSalvar(e) {
  const m = e?.message || ''
  if (m.includes('REAUTH_NECESSARIA')) return 'A confirmação da senha venceu. Salve de novo.'
  if (m.includes('ck_agua_completo_exige_dado_lab')) return 'Preencha ao menos um resultado de laboratório antes de marcar como completa.'
  if (/fetch|network|load failed/i.test(m)) return 'A internet caiu antes de salvar. Os valores continuam aqui; tente de novo.'
  return m || 'Não foi possível salvar.'
}

// Grava pela função do banco. Resposta que não chega não é falha certa: diz isso em vez de "erro".
async function aguaGravarColeta(id, campos, justificativa) {
  const r = await aComPrazo(db.rpc('agua_atualizar_coleta', { p_id: id, p_campos: campos, p_justificativa: justificativa }), 45000)
  if (!r) throw new Error('O servidor não respondeu e não dá para saber se salvou. Atualize a página e veja se a coleta ainda está na lista antes de salvar de novo.')
  if (r.error) throw r.error
}

// O que a coleta de campo não trouxe, e o motivo que a pessoa tocou ao salvar.
function aguaMostrarFaltas(el, coleta) {
  const t = aFaltasTexto(coleta.faltas_motivos)
  el.hidden = !t
  el.textContent = t ? `Informado em campo. ${t}.` : ''
}
