// ── SIGUC · Avatar clicável — "Ver foto" / "Ajustar posição" / "Trocar foto" ──
//
// Moldura + menu (bottom sheet) + visualizador em tela cheia, ÚNICOS
// para qualquer tela que mostre uma foto de perfil (cadastro de
// usuário na mesa, modal "Meu Perfil", apps de campo) — mesma lição de
// js/frota-consumo.js: nenhuma tela reimplementa isto.
//
// Cada chamador só monta o HTML (`.avatar-foto-wrap`, ver
// css/global.css) com `onclick="avatarFotoClicar('<id>')"` e registra,
// uma vez, o que "ver" e "trocar" significam ali:
//
//   avatarFotoRegistrar('adm-foto', {
//     temFoto:   () => !!algumaCoisa.foto_url,
//     verFoto:   async () => await fotoUrlAssinada(algumaCoisa.foto_url),
//     trocarFoto: () => document.getElementById('meu-input-file').click(),
//     ajustar:    async () => fotoAjustar(await fotoDeUrl(algumaCoisa.foto_url), …),   // opcional: "Ajustar posição"
//   })
//
// Sem foto ainda: tocar já abre direto o seletor de arquivo (não há o
// que visualizar) — mesmo comportamento que brigada.html já usa.

function avatarFotoRegistrar(idBase, cfg) {
  window._avFotoRegistros = window._avFotoRegistros || {}
  window._avFotoRegistros[idBase] = cfg
}

function avatarFotoClicar(idBase) {
  const cfg = window._avFotoRegistros?.[idBase]
  if (!cfg) return
  if (!cfg.temFoto()) { cfg.trocarFoto(); return }
  window._avFotoAtivo = cfg
  _avatarMenuAbrir()
}

function _avatarMenuAbrir() {
  let ov = document.getElementById('avatar-menu-overlay')
  if (!ov) {
    ov = document.createElement('div')
    ov.id = 'avatar-menu-overlay'
    ov.className = 'avatar-menu-overlay'
    ov.innerHTML = `<div class="avatar-menu-card">
      <button class="avatar-menu-item" onclick="_avatarMenuVer()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
        Ver foto em tela cheia
      </button>
      <button class="avatar-menu-item" data-avatar-ajustar onclick="_avatarMenuAjustar()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></svg>
        Ajustar posição
      </button>
      <button class="avatar-menu-item" onclick="_avatarMenuTrocar()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
        Trocar foto
      </button>
      <button class="avatar-menu-item sutil" onclick="_avatarMenuFechar()">Cancelar</button>
    </div>`
    ov.addEventListener('click', e => { if (e.target === ov) _avatarMenuFechar() })
    document.body.appendChild(ov)
  }
  ov.querySelector('[data-avatar-ajustar]').style.display = window._avFotoAtivo.ajustar ? '' : 'none'
  ov.classList.add('aberto')
}

function _avatarMenuFechar() { document.getElementById('avatar-menu-overlay')?.classList.remove('aberto') }

async function _avatarMenuVer() {
  _avatarMenuFechar()
  const cfg = window._avFotoAtivo
  const url = await cfg?.verFoto()
  if (!url) { if (typeof toast === 'function') toast('Foto indisponível agora.', 'error'); return }
  _avatarViewerAbrir(url)
}

function _avatarMenuAjustar() {
  _avatarMenuFechar()
  window._avFotoAtivo?.ajustar?.()
}

function _avatarMenuTrocar() {
  _avatarMenuFechar()
  window._avFotoAtivo?.trocarFoto()
}

function _avatarViewerAbrir(url) {
  let ov = document.getElementById('avatar-viewer-overlay')
  if (!ov) {
    ov = document.createElement('div')
    ov.id = 'avatar-viewer-overlay'
    ov.className = 'avatar-viewer-overlay'
    ov.innerHTML = `<button class="avatar-viewer-fechar" onclick="_avatarViewerFechar()" aria-label="Fechar">✕</button><img id="avatar-viewer-img" alt="Foto de perfil">`
    ov.addEventListener('click', e => { if (e.target === ov) _avatarViewerFechar() })
    document.body.appendChild(ov)
  }
  document.getElementById('avatar-viewer-img').src = url
  ov.classList.add('aberto')
}

function _avatarViewerFechar() {
  document.getElementById('avatar-viewer-overlay')?.classList.remove('aberto')
  const img = document.getElementById('avatar-viewer-img')
  if (img) img.src = ''
}

// Enquadrar, reduzir e guardar a foto: js/foto-ajuste.js (fotoAjustar, fotoGuardarMinha). Nunca cortar no meio aqui de novo.
