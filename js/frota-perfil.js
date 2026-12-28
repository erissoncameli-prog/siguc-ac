// ── App Frota — aba Perfil (igual para os três): envio, avisos, tema, PIN, atualização, sair ──

function renderPerfil() {
  const outros = [..._papeis, 'solicitante'].filter(p => p !== _modoAtivo)
  const emprestado = _modoBase && _modoBase !== _modoAtivo
  const mudou = fmPintar(`<header class="fpf-topo">
      <div class="avatar-foto-wrap" onclick="avatarFotoClicar('fm-foto')" role="button" tabindex="0" aria-label="Ver ou trocar a foto"
        onkeydown="if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); this.click() }"><div class="avatar-foto" data-avatar>${esc(iniciais(fmMeuNome()))}</div></div>
      <div><h1>${esc(fmMeuNome())}</h1><p>${FM_PERFIL_NOME[_modoAtivo]}</p></div>${fmAjudaBt()}</header>
    <div class="fcs-corpo">
      ${_modoAtivo === 'motorista' ? `${fmTL('Para enviar')}<div id="fm-cfg-fila">${fmLn({ icone: 'clock', titulo: 'Conferindo' })}</div>` : ''}
      ${fmTL('Conta')}
      ${outros.length > 1 && !emprestado ? fmLn({ icone: 'swap', titulo: 'Trocar de perfil', acao: 'trocarPerfil()' }) : ''}
      ${_modoAtivo !== 'solicitante' ? fmLn({ icone: 'users', titulo: 'Pedir uma viagem', acao: "entrarModo('solicitante', false)" }) : ''}
      ${fmLn({ icone: 'bell', titulo: 'Avisos', sub: '<span id="fpf-avisos">Do setor de transporte</span>', acao: 'abrirTarefasFrota()' })}
      ${fmLn({ icone: 'shield', titulo: 'Aviso de privacidade', acao: 'lgpdCampoAbrir()' })}
      ${fmLn({ icone: 'user', titulo: 'Meus dados', acao: 'lgpdAbrirMeusDados()' })}
      ${fmTL('Este celular')}
      <div class="fin-ln"><span class="fin-m"><b>Tema</b></span><div class="fpf-tema" role="group" aria-label="Tema">
        ${[['claro', 'Claro'], ['escuro', 'Escuro']].map(([t, n]) => `<button type="button" aria-pressed="${SigucTema.atual() === t}" onclick="fmTrocarTema('${t}')">${n}</button>`).join('')}</div></div>
      <div id="fm-cfg-push">${fmLn({ icone: 'bell', titulo: 'Avisar neste celular', sub: fmSub('Conferindo') })}</div>
      <div id="fm-cfg-lembrete"></div>
      ${fmLn({ icone: 'key', titulo: 'Trocar o PIN', acao: 'alterarPinFrota()' })}
      ${fmLn({ icone: 'qr', titulo: 'Instalar em outro celular', acao: 'abrirInstalarFrota()' })}
      ${fmLn({ icone: 'refresh-cw', titulo: 'Procurar atualização', sub: '<span id="fm-cfg-versao"></span>', acao: 'verificarAtualizacaoFrota()', seta: false })}
      ${fmLn({ icone: 'help', titulo: 'Ajuda', acao: 'guiaAbrirCentral()' })}
      ${fmLn({ icone: 'logout', titulo: 'Sair', acao: 'fazerLogout()', seta: false, cls: 'sair' })}
      <footer class="fpf-pe"><div class="fcs-logos" hidden><img data-logo="gov" alt="Governo do Acre" hidden><img data-logo="sec" alt="Secretaria de Estado do Meio Ambiente" hidden></div>
        Desenvolvido por Erisson Cameli Santiago<br>© ${new Date().getFullYear()}</footer>
    </div>`)
  if (mudou) { fmRegistrarFoto(); fmPintarAvatar(); carregarLogos() }
  renderFilaFrota(); atualizarItemPushConfig(); atualizarItemLembreteConfig(); atualizarVersaoFrota(); fmContarAvisos()
}
function fmTrocarTema(t) { SigucTema.definir(t); renderPerfil() }

// ── Foto de perfil: a mesma em todos os apps (js/avatar-foto.js) ──
function fmRegistrarFoto() {
  avatarFotoRegistrar('fm-foto', {
    temFoto: () => !!fmMinhaFoto(),
    verFoto: async () => await frotaFotoUrlAssinada(fmMinhaFoto()),
    trocarFoto: () => { const i = document.getElementById('input-foto'); i.value = ''; i.click() },
  })
}
async function trocarFotoFrota(input) {
  const file = input.files[0]
  if (!file) return
  toast('Enviando a foto.')
  try {
    const url = await avatarSincronizarFotoPropria(db, await avatarFotoQuadrada(file, 512))
    // Motorista sem conta vinculada: a função acima não tem o que propagar.
    if (_motorista) { await db.from('frota_motoristas').update({ foto_url: url }).eq('id', _motorista.id); _motorista.foto_url = url }
    _usuario.foto_url = url
    fmPintarAvatar(); fmConfirmou('Foto trocada em todos os seus apps.')
  } catch (e) { toast('A foto não foi enviada. ' + (navigator.onLine ? e.message || '' : 'Tente de novo com internet.'), 'error') }
}

// ── Para enviar: o que espera, o que não foi aceito e por quê ──
const FM_FILA_NOME = { checkout: 'Saída', checkin: 'Chegada', abrir_direta: 'Viagem sem marcar', abastecimento: 'Abastecimento', defeito: 'Aviso de defeito' }
async function renderFilaFrota() {
  const el = document.getElementById('fm-cfg-fila')
  if (!el) return
  const todas = await fOfflineListarAcoes(), itens = todas.filter(a => a.status !== 'confirmado')
  if (!itens.length) { el.innerHTML = fmLn({ icone: 'check', titulo: 'Tudo enviado' }); return }
  el.innerHTML = itens.map(a => {
    const antes = !a.erro && fcpBloqueio(a, todas)
    return fmLn({ icone: a.erro ? 'alert-triangle' : 'clock', titulo: esc(FM_FILA_NOME[a.tipo] || a.tipo), acao: a.erro ? `fmResolverRecusa('${a.uuid_cliente}')` : '',
      sub: fmSub(`Feito ${fcpQuando(fcpQuandoFoi(a))}`) + (a.erro ? fmSub(`Não foi aceito: ${esc(a.erro)}`, 'erro') : antes && antes.erro ? fmSub(`Espera por: ${(FM_FILA_NOME[antes.tipo] || antes.tipo).toLowerCase()}`) : '') })
  }).join('') + `<div class="fm-dupla" style="margin-top:8px"><button type="button" class="fca-sec" id="btn-sync-agora" onclick="sincronizarAgora()">Enviar agora</button>
    <button type="button" class="fca-sec" style="color:var(--ca-erro)" onclick="zerarFilaLocalFrota()">Apagar</button></div>`
}
async function sincronizarAgora() {
  const btn = document.getElementById('btn-sync-agora')
  btn.disabled = true
  const r = await fSyncRodar()
  if (r === 'vazio') toast('Tudo já foi enviado.')
  else if (r === 'sem_conexao') toast('Sem sinal agora. Vai sozinho quando houver.')
  btn.disabled = false
  atualizarBadgePendentesSync(); renderFilaFrota()
}
async function zerarFilaLocalFrota() {
  const total = await fOfflineContarPendentes() + await fOfflineContarFalhas()
  if (!await fmPerguntar({ titulo: 'Apagar o que não foi enviado?', ok: 'Apagar', perigo: true,
    texto: `${total > 1 ? `São ${total} registros que ainda não chegaram` : 'É 1 registro que ainda não chegou'} ao setor de transporte. Não dá para recuperar.` })) return
  await fOfflineZerarFila()
  toast('Registros apagados.')
  await atualizarBadgePendentesSync(); await renderFilaFrota(); fmAtualizarMotorista()
}

// ── Avisos do setor de transporte (tabela notificacoes) ──
let _fTarefas = [], _fAvisosNovos = 0
const F_TAR = { viagem_solicitada: ['truck', 'Pedido de viagem'], viagem_aprovada: ['check', 'Viagem aprovada'], viagem_recusada: ['x', 'Viagem recusada'], viagem_direta: ['plus', 'Saída sem viagem marcada'], manutencao: ['wrench', 'Manutenção'] }
const _fAvisosQuery = () => db.from('notificacoes').select('*').eq('destinatario_id', _usuario.id).eq('tipo', 'frota').order('criado_em', { ascending: false }).limit(60)
async function fmContarAvisos() {
  const r = await fmBuscar(_fAvisosQuery)
  if (!r) return
  _fTarefas = r
  // Só os do último mês entram no número: aviso antigo nunca lido o deixaria aceso para sempre.
  _fAvisosNovos = r.filter(x => /^(gerada|enviada)$/.test(x.status) && Date.now() - new Date(x.criado_em) < 30 * 864e5).length
  const el = document.getElementById('fpf-avisos')
  if (el) el.textContent = _fAvisosNovos ? fmPlural(_fAvisosNovos, 'novo', 'novos') : 'Nenhum novo'
  atualizarBadgePendentesSync()
}
let _folhaAvisos = null
async function abrirTarefasFrota() {
  _folhaAvisos = fmFolha({ titulo: 'Avisos', corpo: `<div data-avisos>${fwSkeleton(64)}</div>`, aoFechar: () => { _folhaAvisos = null },
    aoTocar: (a, { ov }) => { if (a.startsWith('n:')) fmAvisoAbrir(a.slice(2)); else if (a === 'antigos') fmPintarAvisos(ov, true) } })
  const ov = _folhaAvisos.ov, r = await fmBuscar(_fAvisosQuery)
  if (r) _fTarefas = r
  if (r || _fTarefas.length) fmPintarAvisos(ov)
  else ov.querySelector('[data-avisos]').innerHTML = '<div class="fin-vazio">Sem sinal para buscar os avisos.</div>'
}
function fmPintarAvisos(ov, todos) {
  const novos = _fTarefas.filter(n => n.status !== 'resolvida'), antigos = _fTarefas.filter(n => n.status === 'resolvida').slice(0, 15)
  const linha = n => `<button type="button" class="fin-ln" data-a="n:${n.id}">${bico((F_TAR[n.meta?.subtipo] || ['bell'])[0])}
    <span class="fin-m"><b>${esc(n.titulo)}</b>${n.status === 'gerada' || n.status === 'enviada' ? fmSub('Novo', 'aviso') : ''}${fmSub(fcpQuando(n.criado_em))}</span>${bico('chevron-right')}</button>`
  ov.querySelector('[data-avisos]').innerHTML = (novos.map(linha).join('') || '<div class="fin-vazio">Nenhum aviso para resolver.</div>')
    + (antigos.length ? todos ? fmTL('Resolvidos') + antigos.map(linha).join('') : '<button type="button" class="fcs-mais" data-a="antigos">Ver os resolvidos</button>' : '')
}
function fmAvisoAbrir(id) {
  const n = _fTarefas.find(x => String(x.id) === id)
  if (!n) return
  const aberto = n.status !== 'resolvida'
  if (aberto && n.status !== 'visualizada') { n.status = 'visualizada'; db.rpc('avancar_notificacao', { p_notificacao_id: n.id, p_novo_status: 'visualizada' }).then(fmContarAvisos, () => {}) }
  fmFolha({
    titulo: n.titulo, corpo: `<p class="fm-texto">${esc(n.mensagem || '')}</p><p class="fm-texto fraco">${fcpQuando(n.criado_em)}</p>`,
    botoes: aberto ? `<button class="btn btn-secondary" data-a="ok">Resolvido</button>${tarefaTemDestinoNoApp(n) ? '<button class="btn btn-primary" data-a="ver">Abrir</button>' : ''}` : '',
    aoTocar: async (a, { fechar }) => {
      fechar()
      if (a === 'ver') { if (_folhaAvisos) _folhaAvisos.fechar(); return rotearNotifFrota(n) }
      const { error } = await db.rpc('avancar_notificacao', { p_notificacao_id: n.id, p_novo_status: 'resolvida' })
      if (error) return toast(error.message || 'Não deu para concluir. Tente de novo.', 'error')
      n.status = 'resolvida'
      if (_folhaAvisos) fmPintarAvisos(_folhaAvisos.ov)
      fmContarAvisos()
    },
  })
}
function tarefaTemDestinoNoApp(n) {
  const st = n.meta?.subtipo, para = n.meta?.para
  if ((st === 'viagem_solicitada' || st === 'viagem_direta' || st === 'manutencao') && _ehGestor) return true
  if (st === 'viagem_aprovada' && para === 'motorista' && _motorista) return true
  if ((st === 'viagem_aprovada' || st === 'viagem_recusada' || st === 'viagem_iniciada' || st === 'viagem_concluida') && para === 'solicitante') return true
  return false
}

// Leva ao lugar do app que o aviso trata. Usado pelos Avisos, pelo push e pelo lembrete do celular.
async function rotearNotifFrota(n) {
  const st = n.meta?.subtipo, para = n.meta?.para, viagem = n.meta?.viagem_id
  const ir = async (modo, aba, abrir) => {
    if (_modoAtivo !== modo) await entrarModo(modo, false)
    fmAba(aba)
    await _abrindoPromessa
    if (viagem && abrir) abrir(viagem)
  }
  if ((st === 'viagem_solicitada' || st === 'viagem_direta') && _ehGestor) return ir('gestor', 'viagens', fgAbrirViagem)
  if (st === 'manutencao' && _ehGestor) return ir('gestor', 'veiculos')
  if ((st === 'lembrete_viagem' || st === 'viagem_aprovada') && para === 'motorista' && _motorista) return ir('motorista', 'viagens', fmDetalheViagem)
  if (/^(lembrete_viagem|viagem_(aprovada|recusada|iniciada|concluida))$/.test(st || '') && para === 'solicitante') return ir('solicitante', 'viagens', fsDetalhe)
  abrirTarefasFrota()
}
async function abrirNotificacaoFrota(id) {
  if (!id || !_usuario) return
  let n = _fTarefas.find(x => x.id === id)
  if (!n) n = await fmBuscar(() => db.from('notificacoes').select('*').eq('id', id).maybeSingle(), 8e3)
  if (!n || !n.id) return abrirTarefasFrota()
  db.rpc('avancar_notificacao', { p_notificacao_id: id, p_novo_status: 'visualizada' }).then(() => {}, () => {})
  await rotearNotifFrota(n)
}

// ── Avisar neste celular: Web Push no navegador; notificação do próprio aparelho no APK (js/frota-notif-local.js) ──
const VAPID_PUBLIC_KEY = 'BNBItDsjrq4XbepGWprx_KtriJrd-AR_Evj_QDPFEl_NRs6PVO4zQQnIO1iCm7nmtnm_VFtXC3Yhwx2GaX1c5ko'

function _urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - base64.length % 4) % 4)
  const base64safe = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64safe)
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)))
}

function ehIOS() {
  return /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}
function ehStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
}

// Estado real do push, sem tratar exceção como "não inscrito":
// 'ativado' | 'ativavel' | 'bloqueado' | 'ios-instalar' | 'indisponivel'
async function estadoPush() {
  const suportado = ('serviceWorker' in navigator) && ('PushManager' in window) && (typeof Notification !== 'undefined')
  // No iOS o push só existe dentro do app instalado na Tela de Início
  // (iOS 16.4+). Em aba do Safari as APIs nem aparecem.
  if (!suportado) return (ehIOS() && !ehStandalone()) ? 'ios-instalar' : 'indisponivel'
  if (Notification.permission === 'denied') return 'bloqueado'
  try {
    const reg = await navigator.serviceWorker.getRegistration('/pages/frota-app.html')
             || await navigator.serviceWorker.getRegistration()
    if (reg && await reg.pushManager.getSubscription()) return 'ativado'
  } catch (e) { /* segue como ativável */ }
  if (ehIOS() && !ehStandalone()) return 'ios-instalar'
  return 'ativavel'
}
const F_PUSH = {
  ativado: ['Ligado', ''], ativavel: ['Desligado. Toque para ligar', 'ligar'], bloqueado: ['Bloqueado. Libere nas configurações do celular', ''],
  'ios-instalar': ['No iPhone, instale o app na Tela de Início primeiro', 'instalar'], indisponivel: ['Este aparelho não recebe avisos', ''],
}
async function atualizarItemPushConfig() {
  const el = document.getElementById('fm-cfg-push')
  if (!el) return
  const nativo = fmNotifNativaDisponivel(), [texto, acao] = F_PUSH[nativo ? await estadoNotifNativa() : await estadoPush()] || F_PUSH.indisponivel
  el.innerHTML = fmLn({ icone: 'bell', titulo: 'Avisar neste celular', sub: fmSub(texto), acao: acao === 'ligar' ? (nativo ? 'ativarNotifNativa()' : 'ativarPushFrota()') : acao ? 'abrirInstalarFrota()' : '' })
}
// Ativa o push e devolve mensagem clara em cada falha (misto iPhone/Android).
async function ativarPushFrota() {
  if (ehIOS() && !ehStandalone()) {
    toast('No iPhone, instale o app na Tela de Início primeiro (menu Compartilhar → Adicionar à Tela de Início).', 'warning')
    return
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') {
    toast('Este dispositivo não suporta notificações push', 'error'); return
  }
  try {
    const permissao = await Notification.requestPermission()
    if (permissao === 'denied') { toast('Permissão bloqueada. Libere as notificações deste site nas configurações do navegador.', 'error'); return }
    if (permissao !== 'granted') { toast('Ative as notificações para receber avisos das suas viagens.', 'warning'); return }

    const reg = await navigator.serviceWorker.register('/pwa/sw.js', { scope: '/pages/frota-app.html' })
    await navigator.serviceWorker.ready
    let sub = await reg.pushManager.getSubscription()
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: _urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      })
    }
    const json = sub.toJSON()
    const { error } = await db.from('push_subscriptions').upsert({
      usuario_id: _usuario.id,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth_key: json.keys.auth,
      user_agent: navigator.userAgent,
    }, { onConflict: 'usuario_id,endpoint' })
    if (error) { toast('Notificações ativadas no aparelho, mas não foi possível registrar no servidor: ' + (error.message || 'tente de novo'), 'warning') }
    else fmConfirmou('Avisos ligados neste celular.')
  } catch (e) {
    toast('Não foi possível ativar as notificações: ' + (e.message || 'tente novamente'), 'error')
  }
  atualizarItemPushConfig()
}

// Lembrete 2 h, 1 h e 30 min antes da saída: sem linha em frota_notif_preferencias, está ligado (migration 208).
let _lembreteViagemAtivo = null

async function estadoLembreteViagem() {
  if (_lembreteViagemAtivo !== null) return _lembreteViagemAtivo
  try {
    const { data } = await db.from('frota_notif_preferencias')
      .select('lembrete_viagem_ativo').eq('usuario_id', _usuario.id).maybeSingle()
    _lembreteViagemAtivo = data ? data.lembrete_viagem_ativo : true
  } catch (e) {
    _lembreteViagemAtivo = true
  }
  return _lembreteViagemAtivo
}
async function atualizarItemLembreteConfig() {
  const el = document.getElementById('fm-cfg-lembrete')
  if (!el) return
  const ligado = await estadoLembreteViagem()
  el.innerHTML = `<button type="button" class="fin-ln" role="switch" aria-checked="${ligado}" onclick="alternarLembreteViagem()">${bico('clock')}<span class="fin-m"><b>Lembrar antes da viagem</b><span>2 horas, 1 hora e 30 minutos antes</span></span><span class="fpf-chave"></span></button>`
}
async function alternarLembreteViagem() {
  const novo = !(await estadoLembreteViagem())
  try {
    const { error } = await _fComLimite(db.from('frota_notif_preferencias').upsert({ usuario_id: _usuario.id, lembrete_viagem_ativo: novo }, { onConflict: 'usuario_id' }), 12e3)
    if (error) throw error
    _lembreteViagemAtivo = novo; fmVibrar()
  } catch (e) { toast(navigator.onLine ? 'Não deu para salvar. Tente de novo.' : 'Sem sinal para mudar isso agora.', 'error') }
  atualizarItemLembreteConfig()
}

// ── Instalar em outro celular ──
function abrirInstalarFrota() {
  const url = 'https://siguc-ac.vercel.app/pages/instalar-frota.html'
  fmFolha({ titulo: 'Instalar em outro celular',
    corpo: `<p class="fm-texto">Aponte a câmera do outro celular para o código.</p><img src="${gerarQRDataURL(url)}" alt="Código para instalar o app" style="display:block;width:240px;height:240px;margin:0 auto 12px;border-radius:16px;background:#fff">
      <p class="fm-texto fraco" style="text-align:center;overflow-wrap:anywhere">${url}</p>`,
    botoes: `<a class="btn btn-secondary" href="${url}" target="_blank" rel="noopener">Abrir a página aqui</a>` })
}

// ── Versão e atualização ──
// No APK, por js/frota-atualiza.js: troca as telas sem baixar o app de novo. No navegador, pelo service worker.
// Versão nova que ainda não é a da tela. 'web' e 'pronta' entram num toque; 'apk' precisa ser baixada.
let _fWebNova = false, _fTrocarJa = false
const fmNova = () => _fWebNova ? { estado: 'web' } : ['pronta', 'apk'].includes(fatNova()?.estado) ? fatNova() : null
function fmUsarNova() {
  const r = fmNova()
  if (!r) return
  return r.estado === 'apk' ? fOferecerApk(r) : r.estado === 'web' ? location.reload() : fatUsar()
}
function fmMostrarNova() {
  const el = document.querySelector('.fm-nova'), r = fmNova()
  if (!el) return
  el.hidden = !r
  el.innerHTML = r ? `<button type="button" onclick="fmUsarNova()">${bico('refresh-cw')} ${r.estado === 'apk' ? 'Versão nova do app. Toque para baixar.' : 'Versão nova pronta. Toque para usar.'}</button>` : ''
}
// A versão DESTA tela, lida na abertura: depois que a nova se instala por trás, o que está guardado no aparelho já é da outra.
const fVersaoGuardada = async () => {
  if (fEhAppNativoFrota() || !('caches' in window)) return null
  try { const c = (await caches.keys()).find(k => k.startsWith('siguc-frota-v')); return c ? `v${c.split('-v').pop()}` : null } catch (e) { return null }
}
const _fVersaoDaTela = fVersaoGuardada()
async function atualizarVersaoFrota() {
  const el = document.getElementById('fm-cfg-versao')
  if (!el) return
  const v = window.FROTA_BUILD || await _fVersaoDaTela || await fVersaoGuardada()
  const nova = { web: '. Há uma nova pronta para usar', pronta: '. A nova entra na próxima vez que você abrir', apk: '. Há uma nova para baixar' }[fmNova()?.estado] || ''
  el.textContent = v ? `Versão ${String(v).replace(/^v/, '').replace(' (app)', '')}${nova}` : ''
}
async function verificarAtualizacaoFrota() {
  if (!navigator.onLine) return toast('Sem sinal para procurar atualização.')
  toast('Procurando atualização.')
  return fEhAppNativoFrota() ? verificarUpdateAndroidFrota() : verificarUpdateWebFrota()
}
async function verificarUpdateAndroidFrota() {
  const r = await fatProcurar(true)
  if (!r) return toast('Não deu para conferir agora. Tente mais tarde.')
  if (r.estado === 'em-dia') return toast(`Você já está na versão mais nova (${r.versao}).`)
  if (r.estado === 'apk') return fOferecerApk(r)
  if (await fmPerguntar({ titulo: `Versão ${r.versao} pronta`, ok: 'Usar agora', cancelar: 'Depois', texto: 'O app abre de novo e pede o seu PIN. O que você registrou continua guardado.' })) fatUsar()
}
async function fOferecerApk({ versao, apk }) {
  if (await fmPerguntar({ titulo: `Versão ${versao}`, ok: 'Baixar', cancelar: 'Depois', texto: 'Esta versão precisa ser instalada de novo, por cima da atual. O que você registrou continua guardado.' }))
    window.open(apk || 'https://siguc-ac.vercel.app/api/apk-latest?app=frota', '_blank')
}
// Chamada por js/frota-atualiza.js. Versão que precisa de APK abre a pergunta uma vez só, e nunca por cima do que a pessoa está fazendo.
// A faixa do alto continua até a pessoa instalar.
function fatMudou(r, manual) {
  atualizarVersaoFrota(); fmMostrarNova()
  if (manual || r.estado !== 'apk' || !_modoAtivo || !fmLivre() || !document.getElementById('fm-pin-tela').hidden || fatLer().oferecida === r.versao) return
  fatGuardar({ oferecida: r.versao }); fOferecerApk(r)
}
async function verificarUpdateWebFrota() {
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/pages/frota-app.html').catch(() => null) : null
  if (!reg || _fWebNova) return location.reload() // a nova já se instalou por trás: só falta abrir
  try { await reg.update() } catch (e) { return toast('Não deu para conferir agora. Tente mais tarde.') }
  const vindo = reg.installing || reg.waiting
  if (_fWebNova) return location.reload()
  if (!vindo || !navigator.serviceWorker.controller) return toast('Você já está na versão mais nova.')
  toast('Baixando a versão nova.')
  _fTrocarJa = true
  vindo.addEventListener('statechange', () => { if (vindo.state === 'redundant') { _fTrocarJa = false; toast('Não deu para baixar a versão nova. Tente com sinal melhor.') } })
}

if ('serviceWorker' in navigator && !fEhAppNativoFrota()) {
  navigator.serviceWorker.register('/pwa/sw.js', { scope: '/pages/frota-app.html' }).catch(() => {})
  navigator.serviceWorker.addEventListener('message', ev => {
    if (!ev.data || ev.data.type !== 'NOTIF_OPEN') return
    if (_usuario && _modoAtivo) abrirNotificacaoFrota(ev.data.notif)
    else _deepLinkNotif = ev.data.notif
  })
  // Versão nova instalada com o app aberto: troca quando ele sai da frente, nunca no meio de um registro.
  let tinha = !!navigator.serviceWorker.controller, procurou = Date.now()
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (tinha) { _fWebNova = true; if (_fTrocarJa) return location.reload(); fmMostrarNova(); atualizarVersaoFrota() }
    tinha = true
  })
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { if (_fWebNova && fmLivre()) location.reload(); return }
    // No iPhone o app fica dias em segundo plano sem abrir de novo, e sem abrir o navegador não procura versão.
    if (!navigator.onLine || Date.now() - procurou < 60 * 60e3) return
    procurou = Date.now()
    try { await (await navigator.serviceWorker.getRegistration('/pages/frota-app.html'))?.update() } catch (e) { /* tenta na próxima volta */ }
  })
}

// ── Logos do Governo e da SEMA (abertura e Perfil), em branco sobre o verde ──
function _aplicarLogos(c) { ['gov', 'sec'].forEach(k => { if (c?.[k]) document.querySelectorAll(`[data-logo="${k}"]`).forEach(i => { i.src = c[k]; i.hidden = i.parentNode.hidden = false }) }) }
let _logosPedidas = false
async function carregarLogos() {
  try {
    _aplicarLogos(await fOfflineGetConfig('logos_cache_v2'))
    await _frotaReady
    if (_logosPedidas || !db || !_usuario || !navigator.onLine) return
    _logosPedidas = true
    const { data } = await db.from('config_sistema').select('dados').eq('id', 1).single()
    const logos = data?.dados?.logos
    if (!logos) return
    const baixar = async url => { if (!url) return null; const r = await fetch(url); return r.ok ? await r.blob() : null }
    const texto = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob) })
    const preparar = async (branca, colorida) => {
      const oficial = await baixar(branca)
      if (oficial) return texto(oficial)
      const cor = await baixar(colorida)
      return cor ? texto(await logoParaBranco(cor)) : null
    }
    const novo = { gov: await preparar(logos.governo_branca_url, logos.governo_url), sec: await preparar(logos.secretaria_branca_url, logos.secretaria_url) }
    if (novo.gov || novo.sec) { await fOfflineSetConfig('logos_cache_v2', novo); _aplicarLogos(novo) }
  } catch (e) { console.warn('[frota] logos', e) }
}
// Fundo claro vira transparente e o desenho, silhueta branca com alfa proporcional à tinta do ponto.
async function logoParaBranco(blob) {
  const img = new Image()
  const url = URL.createObjectURL(blob)
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
  const c = document.createElement('canvas')
  c.width = img.naturalWidth; c.height = img.naturalHeight
  const ctx = c.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const d = ctx.getImageData(0, 0, c.width, c.height)
  const p = d.data
  for (let i = 0; i < p.length; i += 4) {
    const lum = (p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114) / 255
    const tinta = (1 - lum) * (p[i + 3] / 255)
    p[i] = p[i + 1] = p[i + 2] = 255
    p[i + 3] = Math.round(255 * Math.min(1, tinta * 1.25))
  }
  ctx.putImageData(d, 0, 0)
  URL.revokeObjectURL(url)
  return new Promise(res => c.toBlob(b => res(b), 'image/png'))
}
