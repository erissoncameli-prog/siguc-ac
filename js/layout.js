// ── SIGUC-AC · Layout compartilhado ───────────────────────────

// Ícones só da mesa. Ficam aqui, e não em js/config.js, porque aquele está nos apps de campo: mudar lá pede versão nova de todos eles.
if (typeof BICON_PATHS !== 'undefined') Object.assign(BICON_PATHS, {
  calendar:     '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  sitemap:      '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="2" y="16" width="6" height="5" rx="1"/><rect x="16" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M5 16v-4h14v4"/>',
  minus:        '<line x1="5" y1="12" x2="19" y2="12"/>',
  lock:         '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  megaphone:    '<path d="M3 11v3a1 1 0 0 0 1 1h3l8 5V5L7 10H4a1 1 0 0 0-1 1z"/><path d="M19 9a4 4 0 0 1 0 7"/>',
});   // o ponto e vírgula é preciso: a linha de baixo começa com parêntese

(function(){
  if (!document.querySelector('link[href*="sidebar.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = '../css/sidebar.css';
    document.head.appendChild(link);
  }
})();

// Barra de progresso de navegação
;(function() {
  const bar = document.createElement('div');
  bar.id = 'siguc-progress-bar';
  window._sigucBar = bar;   // já aqui: a tela pode ficar pronta antes de a barra entrar na página, e aí ela nunca completava
  function _mountBar() {
    if (document.body) {
      document.body.appendChild(bar);
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = '42%'; }));
      setTimeout(() => { bar.style.width = '72%'; }, 460);
    } else {
      document.addEventListener('DOMContentLoaded', _mountBar, { once: true });
    }
  }
  _mountBar();
})();

// ── Menu lateral: cor, trilho e vidro aplicados ANTES do 1º desenho ──────────
// Visual do DIMA (Parte 2 de docs/visual/plano.md); estilos em css/global.css.
// Escolhas só do aparelho: siguc_menu_cor (sem escolha = Verde da marca) e
// siguc_menu_trilho ('1' = recolhido). Cor nova = tokens em global.css + item aqui.
const SIGUC_MENU_CORES = [
  { id: 'verde',    nome: 'Verde da marca (padrão)', amostra: '#2A6139' },
  { id: 'petroleo', nome: 'Petróleo',                amostra: '#0E3A42' },
  { id: 'floresta', nome: 'Floresta noturna',        amostra: '#12241B' },
  { id: 'grafite',  nome: 'Grafite',                 amostra: '#1A1D23' },
  { id: 'musgo',    nome: 'Musgo',                   amostra: '#33423A' },
  { id: 'claro',    nome: 'Claro',                   amostra: '#F6F7F5' },
];
function sigucMenuCorAtual() { return document.documentElement.getAttribute('data-menu-cor') || 'verde'; }
function sigucMenuCor(id) {
  if (!SIGUC_MENU_CORES.some(c => c.id === id)) return;
  const h = document.documentElement;
  if (id === 'verde') h.removeAttribute('data-menu-cor'); else h.setAttribute('data-menu-cor', id);
  try { localStorage.setItem('siguc_menu_cor', id); } catch (e) { /* navegação privada */ }
  document.querySelectorAll('.sb-cor').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cor === id)));
}

// Página embutida numa aba (frota-administrar.html): sem menu.
const _SIGUC_SEM_MENU = new URLSearchParams(location.search).get('embed') === '1';

// Janelas (js/janelas.js): pilha com Esc/Tab/foco nas telas convertidas (body.mesa) e
// sigucConfirmar/sigucAviso em todas. Carregado daqui para nenhuma tela de mesa nascer sem ele.
if (!window.SigucJanelas && !document.querySelector('script[src*="janelas.js"]')) {
  const s = document.createElement('script');
  const base = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/layout\.js(\?.*)?$/, '') : '../js/';
  s.src = base + 'janelas.js';
  (document.head || document.documentElement).appendChild(s);
}

// Sino de avisos no topo (js/sino.js): mesmo motivo — toda tela de mesa ganha o sino sem
// lembrar de carregar nada. Fora do app do Frota e da aba embutida (?embed=1).
if (!_SIGUC_SEM_MENU && !window.SigucSino && !document.querySelector('script[src*="sino.js"]')) {
  const s = document.createElement('script');
  const base = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/layout\.js(\?.*)?$/, '') : '../js/';
  s.src = base + 'sino.js';
  (document.head || document.documentElement).appendChild(s);
}

// Primeiros cadastros (js/roteiro-aviso.js): item do menu e aviso, só enquanto falta algo para a pessoa. ?roteiro=1 = veio de lá;
// lido já aqui porque algumas telas reescrevem o endereço ao abrir.
if (!_SIGUC_SEM_MENU && !window.SigucRoteiro && !document.querySelector('script[src*="roteiro-aviso.js"]')) {
  window._SIGUC_ROTEIRO = new URLSearchParams(location.search).has('roteiro');
  const s = document.createElement('script');
  const base = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/layout\.js(\?.*)?$/, '') : '../js/';
  s.src = base + 'roteiro-aviso.js';
  (document.head || document.documentElement).appendChild(s);
}
// O que js/roteiro-aviso.js guardou da última vez, para o item já nascer certo no menu
function _sigucRoteiroGuardado() {
  try { const c = JSON.parse(localStorage.getItem('siguc_roteiro') || 'null'); return c && appState.usuario && c.uid === appState.usuario.id ? c : null; } catch (e) { return null; }
}

// Ajuda da tela (js/ajuda.js): botão Ajuda, gaveta e guias. ?guia=<slug> é lido já aqui
// porque algumas telas reescrevem o endereço ao abrir.
if (!_SIGUC_SEM_MENU && !window.SigucAjuda && !document.querySelector('script[src$="/ajuda.js"]')) {
  const q = new URLSearchParams(location.search);
  window._SIGUC_GUIA = { slug: q.get('guia'), fazer: q.get('modo') === 'fazer' };
  const s = document.createElement('script');
  const base = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/layout\.js(\?.*)?$/, '') : '../js/';
  s.src = base + 'ajuda.js';
  (document.head || document.documentElement).appendChild(s);
}

;(function () {
  const h = document.documentElement;
  let trilho = false, cor = null;
  try { trilho = localStorage.getItem('siguc_menu_trilho') === '1'; cor = localStorage.getItem('siguc_menu_cor'); } catch (e) {}
  h.classList.toggle('sb-trilho', trilho);
  if (cor && cor !== 'verde' && SIGUC_MENU_CORES.some(c => c.id === cor)) h.setAttribute('data-menu-cor', cor);
  const temBlur = window.CSS && (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)'));
  const fraco = (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
                (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
                (window.matchMedia && matchMedia('(prefers-reduced-transparency: reduce)').matches) ||
                (navigator.connection && navigator.connection.saveData);
  h.classList.toggle('sb-vidro', !!temBlur && !fraco);
  if (_SIGUC_SEM_MENU) return;
  h.classList.add('sb-sem-anim');

  // Prévia: o menu da tela anterior (mesma aba, mesma pessoa) desenhado já no 1º quadro,
  // para a troca de tela não piscar e a aba poder deslizar. O menu de verdade
  // (gerarLayout) a substitui assim que entra na página.
  let previa = null;
  try {
    const c = JSON.parse(sessionStorage.getItem('siguc_menu_previa') || 'null');
    if (c && c.html && c.uid && c.uid === _sigucUidSessao() && window.innerWidth > 768) {
      const tmp = document.createElement('div');
      tmp.innerHTML = c.html;
      previa = tmp.firstElementChild;
      if (previa) {
        previa.id = 'sidebar-previa';
        previa.setAttribute('aria-hidden', 'true');
        previa.inert = true;
        _sigucMarcarAtivo(previa);
      }
    }
  } catch (e) { previa = null; }

  const liberar = () => requestAnimationFrame(() => requestAnimationFrame(() => h.classList.remove('sb-sem-anim')));
  const pronto = () => !!document.getElementById('sidebar');
  const comBody = fn => {
    if (document.body) return fn();
    const mo = new MutationObserver(() => { if (document.body) { mo.disconnect(); fn(); } });
    mo.observe(h, { childList: true });
  };
  comBody(() => {
    if (previa && !pronto()) document.body.prepend(previa);
    const mo = new MutationObserver(() => {
      if (!pronto()) return;
      mo.disconnect();
      if (previa) previa.remove();
      liberar();
    });
    mo.observe(document.body, { childList: true, subtree: true });
    // página que não desenha o menu (erro, redireciona): a prévia não fica parada na tela
    setTimeout(() => { if (!pronto()) { mo.disconnect(); if (previa) previa.remove(); liberar(); } }, 6000);
  });
})();

// id da pessoa na sessão guardada pelo Supabase (sessionStorage — ver js/config.js):
// só para nunca mostrar a prévia do menu de outra pessoa.
function _sigucUidSessao() {
  try {
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (/^sb-.*-auth-token$/.test(k)) return (JSON.parse(sessionStorage.getItem(k)) || {}).user?.id || null;
    }
  } catch (e) {}
  return null;
}

// marca como ativo o item que aponta para esta página e abre os grupos dele
function _sigucMarcarAtivo(raiz) {
  const arq = location.pathname.split('/').pop() || '';
  const itens = [...raiz.querySelectorAll('a.nav-item[href]')];
  const alvo = itens.find(a => (a.getAttribute('href') || '').split('?')[0].split('/').pop() === arq);
  if (!alvo) return;
  itens.forEach(a => a.classList.remove('ativo'));
  alvo.classList.add('ativo');
  for (let g = alvo.closest('.nav-grupo'); g; g = g.parentElement && g.parentElement.closest('.nav-grupo')) g.classList.add('aberto');
}

function _sigucGuardarMenu() {
  try {
    const sb = document.getElementById('sidebar'); const uid = _sigucUidSessao();
    if (!sb || !uid) return;
    sessionStorage.setItem('siguc_menu_previa', JSON.stringify({ uid, html: sb.outerHTML }));
  } catch (e) {}
}
if (!_SIGUC_SEM_MENU) window.addEventListener('pagehide', _sigucGuardarMenu);

function alternarMenuTrilho() {
  const h = document.documentElement;
  const on = !h.classList.contains('sb-trilho');
  h.classList.toggle('sb-trilho', on);
  try { localStorage.setItem('siguc_menu_trilho', on ? '1' : '0'); } catch (e) {}
  const rot = on ? 'Expandir o menu' : 'Recolher o menu';
  const b = document.getElementById('sb-recolher');
  if (b) { b.setAttribute('aria-label', rot); b.title = rot; b.setAttribute('aria-pressed', String(on)); }
  const m = document.querySelector('.tb-menu-recolher span');
  if (m) m.textContent = on ? 'Expandir o menu lateral' : 'Recolher o menu lateral';
}

// ── Menu da conta (foto no topo) ─────────────────────────────────
function sigucContaAberta() { const m = document.getElementById('tb-menu'); return !!m && !m.hidden; }
function sigucContaFechar(devolverFoco) {
  const m = document.getElementById('tb-menu'); const b = document.getElementById('sidebar-avatar');
  if (!m || m.hidden) return;
  m.hidden = true;
  if (b) { b.setAttribute('aria-expanded', 'false'); if (devolverFoco) b.focus(); }
}
function sigucContaAlternar() {
  const m = document.getElementById('tb-menu'); const b = document.getElementById('sidebar-avatar');
  if (!m) return;
  if (!m.hidden) { sigucContaFechar(true); return; }
  m.hidden = false;
  if (b) b.setAttribute('aria-expanded', 'true');
  const primeiro = m.querySelector('.tb-menu-item');
  if (primeiro) primeiro.focus();
}
document.addEventListener('click', ev => {
  if (!sigucContaAberta()) return;
  if (ev.target.closest && ev.target.closest('.tb-conta-wrap')) return;
  sigucContaFechar(false);
});
document.addEventListener('keydown', ev => {
  if (!sigucContaAberta()) return;
  if (ev.key === 'Escape') { ev.preventDefault(); sigucContaFechar(true); return; }
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {   // setas andam entre os itens do menu
    const itens = [...document.querySelectorAll('#tb-menu .tb-menu-item, #tb-menu .sb-cor')].filter(el => el.offsetParent);
    const i = itens.indexOf(document.activeElement);
    if (!itens.length) return;
    ev.preventDefault();
    const j = ev.key === 'ArrowDown' ? (i + 1) % itens.length : (i - 1 + itens.length) % itens.length;
    itens[j].focus();
  }
});

function _sigucBarCompleta() {
  const bar = window._sigucBar || document.getElementById('siguc-progress-bar');
  if (!bar || bar._concluida) return;
  bar._concluida = true;
  bar.style.transition = 'width 0.18s ease';
  bar.style.width = '100%';
  setTimeout(() => { bar.style.transition = 'width 0.18s ease, opacity 0.32s ease'; bar.style.opacity = '0'; }, 210);
}

function fecharSidebarMobile() {
  document.querySelector('.sidebar')?.classList.remove('aberta');
  document.querySelector('.sidebar-overlay')?.classList.remove('ativo');
}

function gerarLayout(tituloPagina, paginaAtiva) {
  // Modo embutido (?embed=1): usado pelas abas de frota-administrar.html
  // pra mostrar cada página existente dentro de um iframe sem duplicar
  // sidebar/topbar. Sem esse parâmetro, comportamento 100% igual ao de
  // sempre — nenhuma página existente é afetada.
  if (new URLSearchParams(location.search).get('embed') === '1') {
    return `<div class="app-layout app-layout-embed"><div class="main-content"><div class="page-body page-body-embed">`;
  }
  const iconePills = {
    dashboard:    { svg: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>', cor: '#60a5fa', bg: 'rgba(96,165,250,0.22)' },
    mapa:         { svg: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>', cor: '#2dd4bf', bg: 'rgba(45,212,191,0.22)' },
    unidades:     { svg: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>', cor: '#34d399', bg: 'rgba(52,211,153,0.22)' },
    tarefas:      { svg: '<rect x="3" y="4" width="6" height="6" rx="1"/><path d="m3 17 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>', cor: '#a3e635', bg: 'rgba(163,230,53,0.20)' },
    'primeiros-cadastros': { svg: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>', cor: '#facc15', bg: 'rgba(250,204,21,0.20)' },
    reunioes:     { svg: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>', cor: '#7dd3fc', bg: 'rgba(125,211,252,0.20)' },
    chamados:     { svg: '<path d="M3 12v-1a9 9 0 0 1 18 0v1"/><rect x="2" y="12" width="5" height="7" rx="2"/><rect x="17" y="12" width="5" height="7" rx="2"/><path d="M20 19v0a3 3 0 0 1-3 3h-3"/>', cor: '#60a5fa', bg: 'rgba(96,165,250,0.22)' },
    'chamados-abrir': { svg: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8"/><path d="M8 12h8"/>', cor: '#22d3ee', bg: 'rgba(34,211,238,0.22)' },
    patrimonio:   { svg: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>', cor: '#f59e0b', bg: 'rgba(245,158,11,0.22)' },
    'meus-bens':  { svg: '<circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h3"/><rect x="13" y="13" width="8" height="8" rx="1.5"/><path d="M13 16h8"/>', cor: '#f59e0b', bg: 'rgba(245,158,11,0.18)' },
    organograma:  { svg: '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="2" y="16" width="6" height="5" rx="1"/><rect x="16" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M5 16v-4h14v4"/>', cor: '#fb923c', bg: 'rgba(251,146,60,0.22)' },
    'contratos':                { svg: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>', cor: '#f59e0b', bg: 'rgba(245,158,11,0.22)' },
    'quadro-pessoal': { svg: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M17 11l2 2 4-4"/>', cor: '#a78bfa', bg: 'rgba(167,139,250,0.20)' },
    pulso:        { svg: '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M7 10h2.5l1.5-3 2 6 1.5-3H17"/>', cor: '#f472b6', bg: 'rgba(244,114,182,0.22)' },
    ocorrencias:  { svg: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>', cor: '#fb7185', bg: 'rgba(251,113,133,0.22)' },
    documentos:   { svg: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>', cor: '#fbbf24', bg: 'rgba(251,191,36,0.22)' },
    relatorios:   { svg: '<line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/>', cor: '#f97316', bg: 'rgba(249,115,22,0.22)' },
    usuarios:     { svg: '<circle cx="18" cy="15" r="3"/><circle cx="9" cy="7" r="4"/><path d="M10 15H6a4 4 0 0 0-4 4v2"/><path d="m21.7 16.4-.9-.3"/><path d="m15.2 13.9-.9-.3"/><path d="m16.6 18.7.3-.9"/><path d="m19.1 12.2.3-.9"/>', cor: '#e2e8f0', bg: 'rgba(226,232,240,0.15)' },
    configuracoes:          { svg: '<path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>', cor: '#94a3b8', bg: 'rgba(148,163,184,0.18)' },
    'estrutura-organizacional': { svg: '<rect x="2" y="7" width="6" height="4" rx="1"/><rect x="9" y="3" width="6" height="4" rx="1"/><rect x="9" y="11" width="6" height="4" rx="1"/><rect x="16" y="7" width="6" height="4" rx="1"/><path d="M5 11v2h14v-2"/><path d="M12 7V5"/>', cor: '#c4b5fd', bg: 'rgba(196,181,253,0.22)' },
    'saude-sistema':            { svg: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>', cor: '#22d3ee', bg: 'rgba(34,211,238,0.22)' },
    'alertas-ambientais':       { svg: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>', cor: '#fb923c', bg: 'rgba(251,146,60,0.22)' },
    'painel-fogo-desmatamento': { svg: '<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-6"/><path d="M17 7h2v2"/>', cor: '#fdba74', bg: 'rgba(253,186,116,0.22)' },
    'painel-ucs':               { svg: '<rect x="3" y="12" width="4" height="9" rx="1"/><rect x="10" y="7" width="4" height="14" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/>', cor: '#86efac', bg: 'rgba(134,239,172,0.22)' },
    'painel-gestor':            { svg: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/><circle cx="18" cy="5" r="3" fill="currentColor"/>', cor: '#818cf8', bg: 'rgba(129,140,248,0.22)' },
    'pesquisas':                { svg: '<path d="M9 2H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 2v20m0 0h10a2 2 0 0 0 2-2V8M9 22H5a2 2 0 0 1-2-2V8m0 0h18"/>', cor: '#38bdf8', bg: 'rgba(56,189,248,0.22)' },
    'brigadas':                 { svg: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/><line x1="12" y1="16" x2="12" y2="22"/><line x1="9" y1="19" x2="15" y2="19"/>', cor: '#f87171', bg: 'rgba(248,113,113,0.22)' },
    'brigada-app':              { svg: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>', cor: '#fb923c', bg: 'rgba(251,146,60,0.22)' },
    'admin-brigadas':           { svg: '<circle cx="12" cy="8" r="4"/><path d="M6 20v-2a6 6 0 0 1 12 0v2"/><line x1="19" y1="11" x2="19" y2="17"/><line x1="16" y1="14" x2="22" y2="14"/>', cor: '#f87171', bg: 'rgba(248,113,113,0.18)' },
    'validacao-campo':          { svg: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>', cor: '#4ade80', bg: 'rgba(74,222,128,0.22)' },
    'relatorios-brigadas':      { svg: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>', cor: '#f87171', bg: 'rgba(248,113,113,0.18)' },
    'biomonitor-app':           { svg: '<circle cx="12" cy="10" r="3"/><path d="M12 2a8 8 0 0 1 8 8c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 8-8z"/>', cor: '#2A9D6F', bg: 'rgba(42,157,111,0.22)' },
    'biomonitor-validacao':     { svg: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>', cor: '#7ECEE8', bg: 'rgba(126,206,232,0.22)' },
    'biomonitor-transferencias':{ svg: '<path d="M4 7h13"/><path d="m13 3 4 4-4 4"/><path d="M20 17H7"/><path d="m11 21-4-4 4-4"/>', cor: '#8b5cf6', bg: 'rgba(139,92,246,0.18)' },
    'biomonitor-bercarios':     { svg: '<rect x="2" y="7" width="20" height="13" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><line x1="12" y1="12" x2="12" y2="16"/><line x1="10" y1="14" x2="14" y2="14"/>', cor: '#2A9D6F', bg: 'rgba(42,157,111,0.18)' },
    'relatorios-biomonitor':    { svg: '<line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/>', cor: '#1A6B8C', bg: 'rgba(26,107,140,0.22)' },
    'analise-cientifica-biomonitor': { svg: '<path d="M9 2v6l-4 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-4-8V2"/><path d="M8 2h8"/><path d="M7 16h10"/>', cor: '#C9A84C', bg: 'rgba(201,168,76,0.22)' },
    'admin-biomonitor':         { svg: '<path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2z"/><circle cx="7" cy="7" r="1.5"/>', cor: '#1A6B8C', bg: 'rgba(26,107,140,0.18)' },
    'biomonitor-equipamentos':  { svg: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', cor: '#2A9D6F', bg: 'rgba(42,157,111,0.18)' },
    'frota-veiculos':           { svg: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>', cor: '#fbbf24', bg: 'rgba(251,191,36,0.22)' },
    'frota-administrar':        { svg: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>', cor: '#fbbf24', bg: 'rgba(251,191,36,0.22)' },
    'frota-viagens':            { svg: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="m9 16 2 2 4-4"/>', cor: '#60a5fa', bg: 'rgba(96,165,250,0.22)' },
    'frota-solicitar':          { svg: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/><line x1="12" y1="6" x2="12" y2="6.01"/>', cor: '#4ade80', bg: 'rgba(74,222,128,0.22)' },
    'frota-manutencao':         { svg: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>', cor: '#a78bfa', bg: 'rgba(167,139,250,0.22)' },
    'frota-tarefas':            { svg: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 12 2 2 4-4"/>', cor: '#67e8f9', bg: 'rgba(103,232,249,0.22)' },
    'frota-abastecimentos':     { svg: '<line x1="3" y1="22" x2="15" y2="22"/><line x1="4" y1="9" x2="14" y2="9"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2 2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/>', cor: '#f97316', bg: 'rgba(249,115,22,0.22)' },
    'frota-contratos':          { svg: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>', cor: '#38bdf8', bg: 'rgba(56,189,248,0.22)' },
    'frota-inspecoes':          { svg: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>', cor: '#34d399', bg: 'rgba(52,211,153,0.22)' },
    'frota-app':                { svg: '<rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>', cor: '#2dd4bf', bg: 'rgba(45,212,191,0.22)' },
    'agua-app':                 { svg: '<path d="M12 2s7 8.5 7 13a7 7 0 0 1-14 0c0-4.5 7-13 7-13z"/>', cor: '#0284c7', bg: 'rgba(2,132,199,0.22)' },
    'agua-campanha':            { svg: '<path d="M2 8c3 0 3 3 6 3s3-3 6-3 3 3 6 3"/><path d="M2 16c3 0 3 3 6 3s3-3 6-3 3 3 6 3"/>', cor: '#0284c7', bg: 'rgba(2,132,199,0.22)' },
    'agua-mapa':                { svg: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>', cor: '#0ea5e9', bg: 'rgba(14,165,233,0.22)' },
    'agua-pontos':              { svg: '<path d="M12 2s7 8.5 7 13a7 7 0 0 1-14 0c0-4.5 7-13 7-13z"/>', cor: '#38bdf8', bg: 'rgba(56,189,248,0.22)' },
    'agua-laudos':              { svg: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M12 11s2.5 3 2.5 4.7a2.5 2.5 0 0 1-5 0C9.5 14 12 11 12 11z"/>', cor: '#0ea5e9', bg: 'rgba(14,165,233,0.22)' },
    'agua-conferencia':         { svg: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>', cor: '#0891b2', bg: 'rgba(8,145,178,0.22)' },
    'agua-relatorios':          { svg: '<rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>', cor: '#0284c7', bg: 'rgba(2,132,199,0.22)' },
    'rh-estacoes':              { svg: '<path d="M12 2v6"/><circle cx="12" cy="10" r="2"/><path d="M7 21c1.5 0 1.5-1.5 3-1.5s1.5 1.5 3 1.5 1.5-1.5 3-1.5"/><path d="M5 17c1.8 0 1.8-1.5 3.6-1.5S10.4 17 12.2 17s1.8-1.5 3.6-1.5S17.6 17 19.4 17"/><path d="M12 12v2"/>', cor: '#22d3ee', bg: 'rgba(34,211,238,0.22)' },
    'rh-bacias':                { svg: '<path d="M2 6c3 0 3 2 6 2s3-2 6-2 3 2 6 2"/><path d="M2 12c3 0 3 2 6 2s3-2 6-2 3 2 6 2"/><path d="M2 18c3 0 3 2 6 2s3-2 6-2 3 2 6 2"/>', cor: '#0891b2', bg: 'rgba(8,145,178,0.22)' },
    'rh-boletim':               { svg: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18"/><path d="M8 2v4"/><path d="M16 2v4"/><path d="M8 14l2.5 2.5L16 11"/>', cor: '#0e7490', bg: 'rgba(14,116,144,0.22)' },
    'socio-questionarios':      { svg: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6"/><path d="M9 16h4"/>', cor: '#7c3aed', bg: 'rgba(124,58,237,0.20)' },
    'projetos':                 { svg: '<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 12 10 5 10-5"/><path d="m2 17 10 5 10-5"/>', cor: '#60a5fa', bg: 'rgba(96,165,250,0.22)' },
    'fundo-amazonia':           { svg: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6"/>', cor: '#4ade80', bg: 'rgba(74,222,128,0.22)' },
    'asl':                      { svg: '<path d="M3 6h18v12H3z"/><path d="M8 6v12"/><path d="M14 6v12"/>', cor: '#fb923c', bg: 'rgba(251,146,60,0.22)' },
    'ar-qualidade':             { svg: '<path d="M9.6 4.6a2 2 0 1 1 2 3.4H2"/><path d="M12.6 19.4a2 2 0 1 0 2-3.4H2"/><path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/>', cor: '#0369a1', bg: 'rgba(3,105,161,0.22)' },
  };

  function renderPill(id, size) {
    const p = iconePills[id] || { svg: '<circle cx="12" cy="12" r="4"/>', cor: '#94a3b8', bg: 'rgba(148,163,184,0.18)' };
    const px = size || 28;
    return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${px}px;height:${px}px;border-radius:7px;background:${p.bg};flex-shrink:0"><svg width="${Math.round(px*.5)}" height="${Math.round(px*.5)}" viewBox="0 0 24 24" fill="none" stroke="${p.cor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p.svg}</svg></span>`;
  }

  // Cada grupo é um acordeão independente (recolhível/expansível); o
  // `super` opcional agrupa vários grupos sob um rótulo maior — só um
  // divisor visual (não é ele mesmo recolhível), e é o que separa
  // "Diretoria Técnica" de "Administrativo" pedido pelo usuário. Grupos
  // sem `super` (Principal, Sistema) ficam fora dos dois, como blocos
  // fixos no topo e no fim — Principal é transversal a todo perfil, e
  // Sistema é administração DO SOFTWARE, não da SEMA (não confundir com
  // o superbloco "Administrativo", que é área da secretaria).
  const navGroups = [
    {
      id: 'principal', label: 'Principal',
      itens: [
        { id: 'dashboard',           href: '../pages/dashboard.html',           label: t('nav.dashboard') },
        // só aparece enquanto falta algum cadastro para a pessoa (migration 476)
        { id: 'primeiros-cadastros', href: '../pages/primeiros-cadastros.html', label: 'Primeiros cadastros', roteiro: true },
        { id: 'tarefas',             href: '../pages/tarefas.html',             label: 'Tarefas e Reuniões', modulo: 'tarefas' },
        { id: 'pulso',               href: '../pages/pulso.html',               label: 'Pulso da Equipe', modulo: 'pulso' },
        { id: 'organograma',         href: '../pages/organograma.html',         label: 'Organograma', modulo: 'organograma' },
      ]
    },
    {
      // Diagnóstico Socioeconômico (migrations 362*): transversal — cada
      // questionário é de um departamento, de qualquer diretoria. Sem
      // `modulo:`/`perfis:` de propósito: a página é aberta a todos (é
      // onde se consulta o catálogo e se pede acesso); quem decide o que
      // cada um vê é fn_socio_pode_de() no banco, por instrumento.
      id: 'socio', label: 'Diagnóstico Socioeconômico',
      itens: [
        { id: 'socio-questionarios', href: '../pages/socio-questionarios.html', label: 'Questionários' },
      ]
    },
    {
      // Projetos atravessam as diretorias, por isso o grupo fica fora dos
      // superblocos. Todos os projetos (481) é aberto à equipe; Fundo
      // Amazônia (384) e ASL (418), só para quem foi liberado.
      id: 'projetos', label: 'Projetos',
      itens: [
        { id: 'projetos', href: '../pages/projetos.html', label: 'Todos os projetos', modulo: 'projetos' },
        { id: 'fundo-amazonia', href: '../pages/fundo-amazonia.html', label: 'Fundo Amazônia', modulo: 'fundo-amazonia' },
        { id: 'asl', href: '../pages/asl.html', label: 'ASL Fase 2', modulo: 'asl' },
      ]
    },
    {
      // DEUC (até 25/12/2026 o grupo se chamava "Gestão"). Só o RÓTULO
      // mudou: `modulos.grupo` = 'Gestão' no banco é chave das permissões
      // padrão por perfil — trocar lá tiraria acesso em silêncio.
      // O id 'gestao' fica, para a preferência de acordeão já salva valer.
      //
      // `modulo` por ITEM, não no grupo: Brigadas é subgrupo daqui e tem
      // permissão própria — gate no grupo esconderia Brigadas de quem tem
      // acesso a ela sem ser lotado na DEUC. A chave 'monitoramento' é
      // PROXY do departamento (dono DEUC, conferida sem drift; ver
      // docs/acesso-por-organograma.md §3.1): continua ATIVA mesmo sem a
      // tela Monitoramento, e também libera o CAR e as demandas ao IMAC.
      id: 'gestao', label: 'DEUC — Departamento de Unidades de Conservação', super: 'Diretoria Técnica',
      itens: [
        // Vieram de Principal (decisão do dono, 29/12/2026). Sem `modulo` de propósito: quem não é do DEUC continua vendo os dois, e
        // para essa pessoa o grupo aparece só com eles.
        { id: 'mapa',               href: '../pages/mapa.html',               label: t('nav.mapa') },
        { id: 'unidades',           href: '../pages/unidades.html',           label: t('nav.unidades') },
        { id: 'painel-gestor',      href: '../pages/painel-gestor.html',      label: 'Painel do Gestor', modulo: 'monitoramento' },
        { id: 'painel-ucs',         href: '../pages/painel-ucs.html',         label: 'Painel das UCs', modulo: 'monitoramento' },
        // Entrada própria (decisão do dono): cobre o Acre todo e os
        // municípios, não só as UCs — por isso não entra no Painel das UCs.
        { id: 'painel-fogo-desmatamento', href: '../pages/painel-fogo-desmatamento.html', label: 'Fogo e Desmate no Acre', modulo: 'monitoramento' },
        { id: 'relatorios',         href: '../pages/relatorios.html',         label: 'CAR nas UCs', modulo: 'monitoramento' },
        { id: 'pesquisas',          href: '../pages/pesquisas.html',          label: 'Pesquisas', modulo: 'monitoramento' },
      ],
      subgrupos: [
        {
          id: 'brigadas', label: 'Brigadas de Incêndio',
          // 'brigadas' é a chave já convertida e ligada por exige_lotacao
          // (DEUC) nesta sessão — mesmo raciocínio do grupo Gestão acima.
          // Cobre também `brigada-app`, que não tem chave própria no
          // catálogo (link só abre o app de campo).
          modulo: 'brigadas',
          itens: [
            { id: 'brigada-app',         href: '../pages/brigada.html',             label: 'App de Campo', target: '_blank' },
            { id: 'validacao-campo',     href: '../pages/validacao-campo.html',     label: 'Validação de Campo',
              perfis: ['gestor','tecnico','super_admin','biologo'] },
            { id: 'relatorios-brigadas', href: '../pages/relatorios-brigadas.html', label: 'Relatórios' },
            { id: 'admin-brigadas',      href: '../pages/admin-brigadas.html',      label: 'Administrar',
              perfis: ['super_admin','gestor'] },
          ]
        },
      ]
    },
    {
      // O nome do setor no organograma (CBIO). O id do grupo segue `biomonitor`: é a preferência de acordeão salva no aparelho.
      id: 'biomonitor', label: 'Coordenadoria de Biodiversidade', super: 'Diretoria Técnica',
      // modulo: chave em `modulos` (minhas_permissoes/nivel_efetivo) que
      // governa o grupo inteiro — o catálogo não discrimina item por
      // item dentro do Biomonitor (migration 263), então o gate é do
      // grupo, por cima dos arrays `perfis:` de cada item (que continuam
      // valendo, mais restritivo vence). Ver docs/acesso-por-organograma.md
      // §1.4b/§1.5 — só este grupo tem match exato catálogo×sidebar hoje;
      // validacao-campo/admin-brigadas/frota ficam de fora por divergência
      // catálogo×realidade ainda não resolvida.
      modulo: 'biomonitor',
      itens: [
        { id: 'biomonitor-app',        href: '../pages/biomonitor.html',           label: 'App de Campo', target: '_blank' },
        { id: 'biomonitor-validacao',  href: '../pages/biomonitor-validacao.html', label: 'Validação de Ninhos',
          perfis: ['gestor','tecnico','super_admin'] },
        { id: 'biomonitor-transferencias', href: '../pages/biomonitor-transferencias.html', label: 'Transferência em lote',
          perfis: ['gestor','tecnico','super_admin'] },
        { id: 'biomonitor-bercarios',  href: '../pages/biomonitor-bercarios.html', label: 'Berçários',
          perfis: ['gestor','tecnico','super_admin'] },
        { id: 'biomonitor-equipamentos', href: '../pages/biomonitor-equipamentos.html', label: 'Equipamentos',
          perfis: ['gestor','tecnico','super_admin'] },
        { id: 'relatorios-biomonitor', href: '../pages/relatorios-biomonitor.html',label: 'Relatórios' },
        { id: 'analise-cientifica-biomonitor', href: '../pages/analise-cientifica-biomonitor.html', label: 'Relatório Científico',
          perfis: ['gestor','tecnico','super_admin'] },
        { id: 'admin-biomonitor',      href: '../pages/admin-biomonitor.html',     label: 'Administrar',
          perfis: ['super_admin','gestor','tecnico'] },
      ]
    },
    {
      // DERHQA — Departamento de Recursos Hídricos e Qualidade
      // Ambiental. O GRUPO é o departamento (o mesmo dono que
      // `modulo_unidades` já aponta para a chave 'agua' desde a
      // migration 265) e cada tema dele é um SUBGRUPO: Qualidade da
      // Água (o que existe hoje), Bacias Hidrográficas e Qualidade do
      // Ar (previstos — declarados sem item; subgrupo sem item não
      // renderiza, então nada aparece até a primeira página nascer).
      // NÃO virou `super:` de propósito: `super` é a MACROÁREA da SEMA
      // (Diretoria Técnica × Administrativo) e o DERHQA está DENTRO da
      // Diretoria Técnica — além de `super` não ser recolhível, e o
      // departamento precisar continuar sendo um acordeão.
      // Sem `modulo:` no grupo, também de propósito: o gate é por
      // SUBGRUPO ('agua'/'bacias'/'ar'); um gate único aqui esconderia
      // o departamento inteiro de quem tem acesso a Bacias mas não à
      // Água.
      id: 'derhqa', label: 'Recursos Hídricos e Qual. Ambiental', super: 'Diretoria Técnica',
      subgrupos: [
        {
          id: 'agua', label: 'Qualidade da Água',
          // Mesmo padrão do grupo Biomonitor: 'agua' é uma chave só no
          // catálogo cobrindo o subgrupo inteiro (Fase 2), e RLS das
          // tabelas de dono (campanhas/coletas/laboratórios/pontos) já
          // é 100% pode_ver/pode_editar — leitura e escrita concordam,
          // então esconder quando sem_acesso é seguro (diferente do
          // cluster DEUC, onde leitura fica aberta e por isso NÃO
          // ganhou esse gate — ver docs/acesso-por-organograma.md §3.1).
          modulo: 'agua',
          itens: [
            { id: 'agua-app',         href: '../pages/agua-app.html',         label: 'App de Campo', target: '_blank' },
            { id: 'agua-campanha',    href: '../pages/agua-campanha.html',    label: 'Campanha' },
            { id: 'agua-mapa',        href: '../pages/agua-mapa.html',        label: 'Mapa' },
            { id: 'agua-pontos',      href: '../pages/agua-pontos.html',      label: 'Pontos e Laboratórios' },
            { id: 'agua-laudos',      href: '../pages/agua-laudos.html',      label: 'Lançar Laudos' },
            { id: 'agua-conferencia', href: '../pages/agua-conferencia.html', label: 'Conferência' },
            { id: 'agua-relatorios',  href: '../pages/agua-relatorios.html',  label: 'Relatórios' },
          ]
        },
        // 'bacias' entrou na Fase B (migration 304 ativou o módulo).
        // 'ar' entrou na migration 316 (rede PurpleAir/MPAC, PM2.5).
        {
          id: 'bacias', label: 'Bacias Hidrográficas', modulo: 'bacias',
          itens: [
            { id: 'rh-bacias',   href: '../pages/rh-bacias.html',   label: 'Painel das Bacias' },
            { id: 'rh-estacoes', href: '../pages/rh-estacoes.html', label: 'Plataformas de Coleta' },
            { id: 'rh-boletim',  href: '../pages/rh-boletim.html',  label: 'Boletim do Tempo' },
          ]
        },
        {
          id: 'ar', label: 'Qualidade do Ar', modulo: 'ar',
          itens: [
            { id: 'ar-qualidade', href: '../pages/ar-qualidade.html', label: 'Sensores PurpleAir/MPAC' },
          ]
        },
      ]
    },
    {
      id: 'frota', label: 'Frota — Transporte', super: 'Administrativo',
      // Sem filtro no GRUPO — precisa ficar aberto pra quem só tem
      // acesso a Solicitar Viagem/Avisos do transporte (sem `perfis:` próprio,
      // abertos a qualquer perfil: solicitar viagem é dono-do-registro,
      // frota_viag_insert nunca dependeu de organograma nem de perfil).
      // "App Frota" volta a ter filtro de perfil PRÓPRIO (decisão do
      // usuário, 2026-08-16, revertendo a abertura total de antes) —
      // é o app completo (motorista/gestor também), não só solicitar.
      // Agenda de Viagens/Painel/Administrar mantêm seus arrays de
      // `perfis:` (pré-organograma) MAS ganham `modulo: 'frota'` também
      // — os arrays sozinhos não bastam mais: incluem 'tecnico'/'gestor'
      // em geral, sem olhar lotação, então qualquer tecnico (ex.: um
      // lotado na CBIO) ou gestor fora do SETLOG continuava vendo os
      // 3, mesmo já sem `editar`/`visualizar` de verdade na RLS depois
      // que exige_lotacao foi ligado em 'frota' (achado testando com
      // Dima, 2026-08-16). Os dois filtros valem juntos (mais
      // restritivo vence) — quem tem lotação E está no array certo.
      itens: [
        { id: 'frota-app',       href: '../pages/frota-app.html',       label: 'App Frota', target: '_blank',
          perfis: ['super_admin','secretario','diretor','chefe_departamento','gestor','gestor_uc','tecnico','assistente_admin','financeiro','visualizador'] },
        { id: 'frota-tarefas',   href: '../pages/frota-tarefas.html',   label: 'Avisos do transporte' },
        { id: 'frota-solicitar', href: '../pages/frota-solicitar.html', label: 'Solicitar Viagem' },
        { id: 'frota-viagens',   href: '../pages/frota-viagens.html',   label: 'Agenda de Viagens', modulo: 'frota',
          // 'tecnico' entrou por decisão do usuário (2026-08-16): quem é
          // do SETLOG aprova viagem mesmo sendo tecnico, não só gestão.
          // O `modulo: 'frota'` acima é quem impede isso vazar pra
          // tecnico de outro setor — sem lotação no SETLOG, sem_acesso
          // barra antes de chegar no array de perfis.
          perfis: ['super_admin','diretor','chefe_departamento','gestor','assistente_admin','tecnico'] },
        { id: 'frota-dashboard', href: '../pages/frota-dashboard.html', label: 'Painel de Frota', modulo: 'frota',
          perfis: ['super_admin','secretario','diretor','chefe_departamento','gestor','gestor_uc','tecnico','assistente_admin','financeiro'] },
        { id: 'frota-administrar', href: '../pages/frota-administrar.html', label: 'Administrar Frota', modulo: 'frota',
          perfis: ['super_admin','secretario','diretor','chefe_departamento','gestor','gestor_uc','tecnico','assistente_admin','financeiro'] },
      ]
    },
    {
      // Patrimônio (migration 463). Sem `modulo:` de propósito: cada setor vê os bens dele, e quem decide é _pat_papel, no banco. Conta de
      // campo e de pesquisador não entra: nas equipes, quem responde pelo bem é o responsável por ela.
      id: 'ti', label: 'Tecnologia da Informação', super: 'Administrativo',   // toda conta pede; quem atende é decidido no banco (migration 469)
      itens: [
        { id: 'chamados-abrir', href: '../pages/chamados.html?abrir=1', label: 'Solicitar chamado', modulo: 'chamados' },
        { id: 'chamados',       href: '../pages/chamados.html',         label: 'Chamados de TI', modulo: 'chamados' },
      ]
    },
    {
      id: 'patrimonio', label: 'Patrimônio', super: 'Administrativo', menos: ['brigadista', 'pesquisador_externo'],
      itens: [
        { id: 'patrimonio', href: '../pages/patrimonio.html', label: 'Controle de bens' },
        { id: 'meus-bens',  href: '../pages/meus-bens.html',  label: 'Meus bens' },
      ]
    },
    {
      // Contratos (migration 484). Aberto à equipe de mesa: a lista, a vigência e o saldo; o resto é decidido no banco (_ct_papel).
      id: 'contratos-sema', label: 'Contratos', super: 'Administrativo',
      itens: [{ id: 'contratos', href: '../pages/contratos.html', label: 'Todos os contratos', modulo: 'contratos' }]
    },
    {
      // Quadro de pessoal (migration 482). O nível vem do CARGO (pessoal_nivel, em minhas_permissoes): Super Admin, secretário, diretores e quem cuida.
      id: 'pessoal', label: 'Gestão de Pessoas', super: 'Administrativo', modulo: 'pessoal',
      itens: [{ id: 'quadro-pessoal', href: '../pages/quadro-pessoal.html', label: 'Quadro de pessoal' }]
    },
    {
      // Só do Super Admin (decisão do dono, 28/12/2026): as páginas e o banco também recusam os outros (migration 438)
      id: 'sistema', label: 'Sistema',
      perfis: ['super_admin'],
      itens: [
        { id: 'usuarios',                 href: '../pages/usuarios.html',                 label: t('nav.usuarios') },
        { id: 'estrutura-organizacional', href: '../pages/estrutura-organizacional.html', label: 'Estrutura Org.' },
        { id: 'configuracoes',            href: '../pages/configuracoes.html',            label: t('nav.configuracoes') },
        { id: 'saude-sistema',            href: '../pages/saude-sistema.html',            label: 'Saúde do Sistema' },
      ]
    },
  ];

  const u = appState.usuario;

  // Um grupo tem `itens`, `subgrupos` (acordeão aninhado, DERHQA) ou os
  // dois (DEUC: os itens e, abaixo, Brigadas de Incêndio). Daqui pra baixo, tudo que precisa "os links deste
  // grupo" passa por aqui, para os dois formatos responderem igual.
  const itensDoGrupo = g => [...(g.itens || []), ...(g.subgrupos || []).flatMap(s => s.itens)];

  // Grupo da página atual: nasce sempre aberto, sem depender do que foi
  // salvo — chegar numa página e ver o próprio link escondido seria pior
  // do que a barra comprida que este acordeão resolve. Mesma regra vale
  // para o subgrupo, senão o link ficaria escondido um nível abaixo.
  const grupoAtivoId = (navGroups.find(g => itensDoGrupo(g).some(i => i.id === paginaAtiva)) || {}).id || null;
  const subgrupoAtivoId = (navGroups.flatMap(g => g.subgrupos || [])
    .find(s => s.itens.some(i => i.id === paginaAtiva)) || {}).id || null;

  let estadoGrupos = {};
  try { estadoGrupos = JSON.parse(localStorage.getItem('siguc_nav_grupos') || '{}'); } catch (e) { /* localStorage indisponível */ }

  // appState.permissoes vem de minhas_permissoes (nivel_efetivo), fail-open
  // ({} se a consulta falhar — nunca esconde nada por instabilidade de
  // rede). Só aplica a quem declara `modulo` (nem todo item tem
  // correspondência 1:1 com o catálogo — ver comentário no grupo Biomonitor).
  const semAcesso = modulo => !!modulo && !!appState.permissoes && appState.permissoes[modulo] === 'sem_acesso';

  const renderItens = itens => itens
    .filter(item => !item.perfis || (u && item.perfis.includes(u.perfil)))
    .filter(item => !semAcesso(item.modulo))
    .map(item => {
      const ativo   = paginaAtiva === item.id ? ' ativo' : '';
      const target  = item.target ? ` target="${item.target}" rel="noopener"` : '';
      if (item.roteiro) {
        const r = _sigucRoteiroGuardado(), n = r ? r.n : 0;
        return `<a href="${item.href}" class="nav-item${ativo}" title="${esc(item.label)}"${ativo || (r && r.abertos) ? '' : ' hidden'}>${renderPill(item.id, 26)}<span>${item.label} <b class="nav-n"${n ? '' : ' hidden'}>${n || ''}</b></span></a>`;
      }
      return `<a href="${item.href}"${target} class="nav-item${ativo}" title="${esc(item.label)}">${renderPill(item.id, 26)}<span>${item.label}</span></a>`;
    }).join('');

  // Subgrupo: mesmo acordeão do grupo, um nível abaixo (mesma classe
  // .nav-grupo + .nav-subgrupo, mesmo toggleNavGrupo, mesma preferência
  // em siguc_nav_grupos — os ids são únicos entre grupos e subgrupos).
  const renderSubgrupo = sub => {
    if (sub.perfis && u && !sub.perfis.includes(u.perfil)) return '';
    if (semAcesso(sub.modulo)) return '';
    const itensHtml = renderItens(sub.itens);
    if (!itensHtml) return '';
    const aberto = sub.id === subgrupoAtivoId ? true : !!estadoGrupos[sub.id];
    return `<div class="nav-grupo nav-subgrupo${aberto ? ' aberto' : ''}" data-grupo="${sub.id}">
      <button type="button" class="nav-section-toggle" onclick="toggleNavGrupo('${sub.id}')" aria-expanded="${aberto}" title="${esc(sub.label)}" aria-label="${esc(sub.label)}">
        <span class="nav-section">${sub.label}</span>
        <svg class="nav-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
      </button>
      <div class="nav-grupo-corpo"><div class="nav-grupo-corpo-inner">${itensHtml}</div></div>
    </div>`;
  };

  let superAtual;
  const navHtml = navGroups.map(grupo => {
    if (grupo.perfis && u && !grupo.perfis.includes(u.perfil)) return '';
    if (grupo.menos && u && grupo.menos.includes(u.perfil)) return '';
    if (semAcesso(grupo.modulo)) return '';
    const itensHtml = renderItens(grupo.itens || []) + (grupo.subgrupos || []).map(renderSubgrupo).join('');
    if (!itensHtml) return '';

    let prefixo = '';
    if (grupo.super !== superAtual) {
      superAtual = grupo.super;
      if (superAtual) prefixo = `<div class="nav-super">${esc(superAtual)}</div>`;
    }

    const aberto = grupo.id === grupoAtivoId ? true : !!estadoGrupos[grupo.id];
    return `${prefixo}<div class="nav-grupo${aberto ? ' aberto' : ''}" data-grupo="${grupo.id}">
      <button type="button" class="nav-section-toggle" onclick="toggleNavGrupo('${grupo.id}')" aria-expanded="${aberto}" title="${esc(grupo.label)}" aria-label="${esc(grupo.label)}">
        <span class="nav-section">${grupo.label}</span>
        <svg class="nav-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
      </button>
      <div class="nav-grupo-corpo"><div class="nav-grupo-corpo-inner">${itensHtml}</div></div>
    </div>`;
  }).join('');

  const nomeDisplay = u?.nome_completo || 'Usuário';
  const perfilDisplay = t(`perfis.${u?.perfil}`) || u?.perfil || '';
  const avatarInicial = iniciais(nomeDisplay);

  const corAtual = sigucMenuCorAtual();
  const trilho = document.documentElement.classList.contains('sb-trilho');
  const rotRecolher = trilho ? 'Expandir o menu' : 'Recolher o menu';
  const ICM = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  // Seletor Claro | Escuro só nas telas que já entraram no design system (body.mesa,
  // css/mesa.css + js/tema.js no <head>); nas demais o tema não teria efeito.
  const seletorTema = (document.body && document.body.classList.contains('mesa') && window.SigucTema)
    ? SigucTema.seletorHTML() : '';

  return `
<div class="app-layout">
  <div class="sidebar-overlay" onclick="fecharSidebarMobile()"></div>
  <aside class="sidebar" id="sidebar">
    <div class="sidebar-brand">
      <div class="sidebar-brand-logo" role="img" aria-label="Sigabio"></div>
      <div class="sidebar-brand-sub" role="img" aria-label="Gestão Ambiental e Biodiversidade do Acre"></div>
      <button type="button" class="sb-recolher" id="sb-recolher" onclick="alternarMenuTrilho()"
              aria-label="${rotRecolher}" title="${rotRecolher}" aria-pressed="${trilho}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
      </button>
    </div>
    <nav class="sidebar-nav" id="sidebar-nav">${navHtml}</nav>
    <div class="sidebar-footer">
      <button class="btn-sair" onclick="fazerLogout()" title="Sair" aria-label="Sair">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        Sair
      </button>
    </div>
  </aside>
  <div class="main-content">
    <header class="topbar">
      <button class="mobile-menu-btn" onclick="toggleSidebarMobile()" aria-label="Abrir o menu">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
      </button>
      <div class="topbar-tit">
        <div class="topbar-breadcrumb"><span>Sigabio</span><span>›</span><span>${esc(tituloPagina)}</span></div>
        <div class="topbar-title">${esc(tituloPagina)}</div>
      </div>
      <div class="topbar-dir">
        <!-- Entrada única dos guias de introdução (js/guia-app.js). Nasce
             ESCONDIDA e só aparece na página que declarou um catálogo
             (guiaDefinir a revela) — assim as telas de mesa ganham o
             ponto de entrada sem que nenhuma sem conteúdo mostre um botão
             que não faz nada. -->
        <button class="topbar-guia" id="topbar-guia" hidden type="button"
                aria-label="Ajuda e treinamento" title="Ajuda e treinamento">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          <span>Ajuda</span>
        </button>
        ${seletorTema}
        <!-- Sino de avisos (js/sino.js): nasce escondido e aparece quando a leitura dos avisos dá certo. -->
        <div class="tb-sino-wrap" id="tb-sino-wrap" hidden>
          <button type="button" class="tb-sino" id="tb-sino" aria-haspopup="dialog" aria-expanded="false"
                  aria-controls="tb-sino-painel" aria-label="Avisos" title="Avisos">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            <span class="tb-sino-n" id="tb-sino-n" hidden></span>
          </button>
          <div class="tb-sino-painel" id="tb-sino-painel" role="dialog" aria-label="Avisos" hidden></div>
        </div>
        <div class="tb-conta-wrap">
          <!-- id sidebar-avatar/sidebar-nome mantidos: js/perfil.js pinta a foto e o nome por eles -->
          <button type="button" class="tb-avatar" id="sidebar-avatar" onclick="sigucContaAlternar()"
                  aria-haspopup="menu" aria-expanded="false" aria-controls="tb-menu"
                  title="${esc(nomeDisplay)}" aria-label="Menu da conta: ${esc(nomeDisplay)}">${esc(avatarInicial)}</button>
          <div class="tb-menu" id="tb-menu" role="menu" aria-label="Conta" hidden>
            <div class="tb-menu-topo">
              <div class="tb-menu-nome" id="sidebar-nome">${esc(nomeDisplay)}</div>
              <div class="tb-menu-sub">${esc(u?.email || '')}</div>
              <span class="tb-menu-selo" id="sidebar-perfil">${esc(perfilDisplay)}</span>
            </div>
            <div class="tb-menu-lista">
              <button type="button" role="menuitem" class="tb-menu-item" onclick="sigucContaFechar(false);typeof abrirPerfil==='function'&&abrirPerfil()">
                ${ICM('<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>')}Meu perfil
              </button>
              <div class="tb-menu-rot" id="tb-cor-rot">${ICM('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>')}Cor do menu lateral</div>
              <div class="sb-cores" role="group" aria-labelledby="tb-cor-rot">
                ${SIGUC_MENU_CORES.map(c => `<button type="button" class="sb-cor" data-cor="${c.id}" title="${c.nome}" aria-label="${c.nome}"
                  aria-pressed="${corAtual === c.id}" style="background:${c.amostra}" onclick="sigucMenuCor('${c.id}')"></button>`).join('')}
              </div>
              <button type="button" role="menuitem" class="tb-menu-item tb-menu-recolher" onclick="sigucContaFechar(false);alternarMenuTrilho()">
                ${ICM('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path d="m16 15-3-3 3-3"/>')}<span>${trilho ? 'Expandir o menu lateral' : 'Recolher o menu lateral'}</span>
              </button>
            </div>
            <div class="tb-menu-sep"></div>
            <div class="tb-menu-lista">
              <button type="button" role="menuitem" class="tb-menu-item" onclick="fazerLogout()">
                ${ICM('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>')}Sair
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
    <div class="page-body">`;
}

function carregarLogosSidebar() {
  _sigucBarCompleta();
  // Avatar da sidebar: iniciais no HTML, foto quando houver (bucket
  // privado, precisa ser assinada). perfil.js é carregado por
  // carregarUsuario() e pode ainda não ter chegado — o guard cobre.
  if (typeof perfilAtualizarAvatarSidebar === 'function') perfilAtualizarAvatarSidebar();
  // 1ª visita a uma tela já convertida (body.mesa): pergunta Claro ou Escuro (js/tema.js)
  // Não dentro da aba embutida (?embed=1, frota-administrar.html): quem pergunta é a página de fora.
  if (!_SIGUC_SEM_MENU && document.body.classList.contains('mesa') && window.SigucTema && !SigucTema.escolhido()) {
    setTimeout(() => SigucTema.perguntar(), 500);
  }
  // Navegador com troca de tela animada entre páginas (View Transitions, css/global.css):
  // o link segue direto e o menu fica parado enquanto a aba desliza. Sem ela, o conteúdo
  // esmaece antes de sair (como sempre foi).
  const transicao = !!(window.CSS && CSS.supports && CSS.supports('view-transition-name: a') && 'onpagereveal' in window);
  document.querySelectorAll('a.nav-item[href]').forEach(link => {
    if (link._sigucNav) return;
    link._sigucNav = true;
    link.addEventListener('click', function(e) {
      const href = this.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
      if (this.target === '_blank' || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (transicao) { fecharSidebarMobile(); return; }
      e.preventDefault();
      fecharSidebarMobile();
      document.body.classList.add('siguc-saindo');
      setTimeout(() => { window.location.href = href; }, 160);
    });
  });
}

function toggleSidebarMobile() {
  document.getElementById('sidebar')?.classList.toggle('aberta');
  document.querySelector('.sidebar-overlay')?.classList.toggle('ativo');
}

// Acordeão dos grupos da sidebar — abre/fecha e lembra a escolha entre
// páginas (a navegação aqui é sempre load de página inteira, nunca SPA).
function toggleNavGrupo(id) {
  const el = document.querySelector(`.nav-grupo[data-grupo="${id}"]`);
  if (!el) return;
  const aberto = !el.classList.contains('aberto');
  el.classList.toggle('aberto', aberto);
  el.querySelector('.nav-section-toggle')?.setAttribute('aria-expanded', String(aberto));
  let estado = {};
  try { estado = JSON.parse(localStorage.getItem('siguc_nav_grupos') || '{}'); } catch (e) { /* ignora */ }
  estado[id] = aberto;
  try { localStorage.setItem('siguc_nav_grupos', JSON.stringify(estado)); } catch (e) { /* ignora */ }
}

// Sair encerra só esta sessão: a pessoa pode estar com o app de campo aberto no celular.
async function fazerLogout() {
  const u = appState.usuario;
  if (u) {
    try { await db.rpc('registrar_saida_acesso', { p_usuario_id: u.id, p_email: u.email, p_tipo: 'logout' }) } catch {}
  }
  await db.auth.signOut({ scope: 'local' });
  window.location.href = '../index.html';
}

// ── Guard de inatividade de sessão ────────────────────────────

const SessionGuard = {
  _timer: null,
  _avisoTimer: null,
  _avisoEl: null,
  _usuario: null,
  _LIMITE_MS:  30 * 60 * 1000,
  _AVISO_MS:   25 * 60 * 1000,

  init(usuario) {
    this._usuario = usuario;
    this._montarAviso();
    this._resetar();
    ['mousemove','mousedown','keydown','scroll','touchstart','click'].forEach(ev =>
      document.addEventListener(ev, () => this._resetar(), { passive: true })
    );
  },

  _resetar() {
    clearTimeout(this._timer);
    clearTimeout(this._avisoTimer);
    if (this._avisoEl) this._avisoEl.style.display = 'none';
    this._avisoTimer = setTimeout(() => this._mostrarAviso(), this._AVISO_MS);
    this._timer      = setTimeout(() => this._expirar(),      this._LIMITE_MS);
  },

  _montarAviso() {
    if (document.getElementById('session-aviso')) return;
    const el = document.createElement('div');
    el.id = 'session-aviso';
    el.style.cssText = 'display:none;position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);align-items:center;justify-content:center;font-family:"DM Sans",sans-serif';
    el.innerHTML = `
      <div style="background:#fff;border-radius:16px;padding:32px 36px;max-width:360px;width:90%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.3)">
        <div style="width:48px;height:48px;border-radius:50%;background:#FEF3C7;display:flex;align-items:center;justify-content:center;margin:0 auto 16px">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#D97706" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        </div>
        <div style="font-size:16px;font-weight:700;color:#111827;margin-bottom:8px">Sessão prestes a expirar</div>
        <div style="font-size:13px;color:#6B7280;margin-bottom:24px">Por inatividade, sua sessão será encerrada em <strong id="session-countdown">5:00</strong>.</div>
        <button onclick="SessionGuard._resetar()" style="width:100%;height:44px;background:#1F4E2C;color:#fff;border:none;border-radius:10px;font-size:14px;font-weight:600;cursor:pointer">
          Continuar conectado
        </button>
      </div>`;
    document.body.appendChild(el);
    this._avisoEl = el;
  },

  _mostrarAviso() {
    if (!this._avisoEl) return;
    this._avisoEl.style.display = 'flex';
    let restante = (this._LIMITE_MS - this._AVISO_MS) / 1000;
    const ct = document.getElementById('session-countdown');
    const tick = setInterval(() => {
      restante--;
      if (!ct || restante <= 0) { clearInterval(tick); return; }
      const m = Math.floor(restante / 60), s = String(restante % 60).padStart(2, '0');
      ct.textContent = `${m}:${s}`;
    }, 1000);
  },

  async _expirar() {
    const u = this._usuario;
    if (u) {
      try { await db.rpc('registrar_saida_acesso', { p_usuario_id: u.id, p_email: u.email, p_tipo: 'sessao_expirada' }) } catch {}
    }
    await db.auth.signOut({ scope: 'local' });
    window.location.href = '../index.html?motivo=inatividade';
  }
};

// ── Auto-reload quando nova versão do SW ativa ─────────────────
;(function () {
  if (!('serviceWorker' in navigator)) return
  let _jaRecarregou = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (_jaRecarregou) return
    _jaRecarregou = true
    if (typeof toast === 'function') toast('Nova versão disponível — recarregando…', 'info')
    setTimeout(() => window.location.reload(), 1200)
  })
})()
