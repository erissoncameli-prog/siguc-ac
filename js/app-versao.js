// Versão nova nos apps Brigadas, Biomonitor e Qualidade da Água. A Frota tem a dela: js/frota-atualiza.js e js/frota-perfil.js.
// Navegador e iPhone: a versão nova se instala por trás da tela aberta, e daí em diante o navegador não "acha" mais nada para baixar.
//   Quem sabe que a tela ficou para trás é _av.nova. Por isso avIniciar roda na carga da página, antes de qualquer espera.
// Android: quem responde é o site, app por app. Na lista do GitHub os quatro vêm misturados, e a versão procurada podia ficar de fora.
const AV_SITE = 'https://siguc-ac.vercel.app/api/apk-latest'
const _av = { nova: null, trocarJa: false, procurou: 0, tela: null }

const _avNumero = t => (/\d+\.\d+\.\d+/.exec(t || '') || [])[0] || null
function avMaisNova(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number), i = x.findIndex((n, k) => n !== y[k])
  return i >= 0 && x[i] > y[i]
}

// A versão DESTA tela é lida na abertura: depois que a nova se instala por trás, o que está guardado já é da outra.
const _avGuardada = () => 'caches' in window
  ? caches.keys().then(ks => (ks.find(k => k.startsWith(`siguc-${_av.app}-v`)) || '').split('-v')[1] || null).catch(() => null)
  : Promise.resolve(null)
async function _avEscrever() {
  const v = _avNumero(_av.build()) || await _av.tela || await _avGuardada()
  document.getElementById(_av.rotulo).textContent = _av.nome + (v ? ` · versão ${v}` : '') + (_av.nova ? '. Há uma nova' : '')
}

// o = { app, nome, pagina, build(), faixa, botao, rotulo, dizer(texto, 'info'|'success'|'warning'), perguntar({ titulo, texto, ok }) }
function avIniciar(o) {
  Object.assign(_av, o)
  _av.tela = _avGuardada()
  _avEscrever()
  document.getElementById(o.botao).addEventListener('click', avProcurar)
  const faixa = document.getElementById(o.faixa), [usar, depois] = faixa.querySelectorAll('button')
  usar.addEventListener('click', avUsar)
  depois.addEventListener('click', () => { faixa.hidden = true })
  if (window.Capacitor) {
    usar.textContent = 'Baixar'
    const vista = _avNumero(localStorage.getItem('siguc_versao_' + o.app)), aqui = _avNumero(o.build())
    if (vista && aqui && avMaisNova(vista, aqui)) _avMostrar(vista) // já se sabia: avisa mesmo sem sinal
    _avNoSite().catch(() => {})
  } else if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/pwa/sw.js', { scope: o.pagina }).catch(console.warn)
    let tinha = !!navigator.serviceWorker.controller
    _av.procurou = Date.now()
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (tinha && _av.trocarJa) return location.reload()
      if (tinha) _avMostrar('web')
      tinha = true
    })
  }
  // O app passa dias em segundo plano sem abrir de novo, e sem abrir ninguém procura versão.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !navigator.onLine || Date.now() - _av.procurou < 60 * 60e3) return
    _av.procurou = Date.now()
    if (window.Capacitor) _avNoSite().catch(() => {})
    else _avRegistro().then(r => r && r.update()).catch(() => {})
  })
}
const _avRegistro = () => navigator.serviceWorker.getRegistration(_av.pagina)

function _avMostrar(nova) {
  if (_av.nova === nova && nova !== 'web') return // a pessoa já viu esta e tocou em Depois
  _av.nova = nova
  document.getElementById(_av.faixa).hidden = false
  document.getElementById('nav-config')?.classList.add('tem-update')
  _avEscrever()
}
// No navegador a nova já está no aparelho: basta abrir. No Android o site leva ao arquivo mais novo deste app.
function avUsar() {
  if (window.Capacitor) window.open(`${AV_SITE}?app=${_av.app}`, '_blank'); else location.reload()
}

async function _avNoSite() {
  const r = await Promise.race([fetch(`${AV_SITE}?app=${_av.app}&info=1`), new Promise((_, nao) => setTimeout(() => nao(new Error('sem resposta')), 15000))])
  const versao = r.ok && _avNumero((await r.json()).versao), aqui = _avNumero(_av.build())
  if (!versao || !aqui) throw new Error('versão indisponível')
  _av.procurou = Date.now()
  const nova = avMaisNova(versao, aqui)
  if (nova) { localStorage.setItem('siguc_versao_' + _av.app, versao); _avMostrar(versao) }
  return { versao, aqui, nova }
}

// Botão "Verificar atualização". Só diz que está em dia quando conferiu com o servidor e a tela é a da versão instalada.
async function avProcurar() {
  if (!navigator.onLine) return _av.dizer('Sem sinal para procurar atualização.', 'warning')
  _av.dizer('Procurando atualização.', 'info')
  const falhou = () => _av.dizer('Não deu para conferir agora. Tente mais tarde.', 'warning')
  if (window.Capacitor) {
    let r
    try { r = await _avNoSite() } catch (e) { return falhou() }
    if (!r.nova) return _av.dizer(`Você já está na versão mais nova (${r.aqui}).`, 'success')
    if (await _av.perguntar({ titulo: `Versão ${r.versao} disponível`, texto: `Você está na ${r.aqui}. Instale por cima, sem desinstalar: o que você registrou continua guardado.`, ok: 'Baixar' })) avUsar()
    return
  }
  const reg = 'serviceWorker' in navigator ? await _avRegistro().catch(() => null) : null
  if (!reg || _av.nova) return location.reload()
  try { await reg.update() } catch (e) { return falhou() }
  if (_av.nova) return location.reload()
  const vindo = reg.installing || reg.waiting
  if (!vindo || !navigator.serviceWorker.controller) return _av.dizer('Você já está na versão mais nova.', 'success')
  _av.dizer('Baixando a versão nova.', 'info')
  _av.trocarJa = true
  vindo.addEventListener('statechange', () => {
    if (vindo.state !== 'redundant') return
    _av.trocarJa = false
    _av.dizer('Não deu para baixar a versão nova. Tente com sinal melhor.', 'warning')
  })
}
