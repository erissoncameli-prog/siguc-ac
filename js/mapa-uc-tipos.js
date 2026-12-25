// ── UCs por tipo e nível (Mapa das UCs, seção da guia Áreas Territoriais) ──
// "Colorir por": cada UC (cor individual, como sempre foi) · grupo (PI/US) ·
// categoria · esfera. Cada tipo tem sua cor (editável) e sua caixa de
// mostrar/ocultar. Os filtros se SOMAM: categoria oculta, grupo oculto e
// esfera desligada valem juntos em qualquer modo (ex.: só Florestas
// estaduais). O filtro de esfera continua sendo o de sempre
// (_ucEsfFed/_ucEsfEst/_ucEsfMun em pages/mapa.html).
// Depende de globais da página na hora da chamada: _ucGeojson, _ucCorNome,
// _ucGrupoId, _ucEsf*, toggleUCEsfera, _renderizarUC, _atualizarLegendaMapa,
// renderCamadasHtml, _prefsAgendarSalvamento, AP_CORES (js/mapa-aparencia.js).

const UCT_MODOS = [['uc', 'Cada UC'], ['grupo', 'Grupo'], ['categoria', 'Categoria'], ['esfera', 'Esfera']];
const UCT_GRUPO_NOME = { pi: 'Proteção Integral', us: 'Uso Sustentável' };
const UCT_ESFERAS = ['federal', 'estadual', 'municipal'];
// Paleta das UCs (25/12/2026, medida): cada tipo de unidade tem uma cor; o par federal da mesma
// unidade é o tom claro dela (Parque Nacional, Floresta Nacional). Escolhida para aparecer sobre a
// floresta do satélite e longe das cores do ZEE (js/mapa-zee.js), em visão normal e daltônica
// (tests/mapa-legenda.test.js mede os pares). A cor vem também em `cor` de data/uc_acre.geojson
// (modo "Cada UC"): mudou aqui, muda lá — o teste compara os dois.
const UCT_PADRAO = {
  grupo: { pi: '#EF3E42', us: '#2FB4F0' },
  esfera: { federal: '#9A66F5', estadual: '#2FB4F0', municipal: '#FFF07A' },
  categoria: {
    'Parque Estadual': '#EF3E42', 'Parque Nacional': '#FF9E9E', 'Estação Ecológica': '#D9489B',
    'Floresta Estadual': '#2FB4F0', 'Floresta Nacional': '#BFE6FA', 'Reserva Extrativista': '#A3C93A',
    'Área de Proteção Ambiental': '#FFF07A', 'Área de Relevante Interesse Ecológico': '#9A66F5',
  },
};
const UCT_CICLO = Object.values(UCT_PADRAO.categoria);
const UCT_CURTO = { 'Área de Proteção Ambiental': 'APA', 'Área de Relevante Interesse Ecológico': 'ARIE' };

function _uctLer(chave, padrao) { try { return JSON.parse(localStorage.getItem(chave) || 'null') ?? padrao } catch (e) { return padrao } }
let _uctModo = _uctLer('siguc_uc_colorir', 'uc');
let _uctCores = _uctLer('siguc_uc_cores_tipo', {}) || {};
let _uctOcultos = new Set(_uctLer('siguc_uc_tipo_ocultos', []) || []);
if (!UCT_MODOS.some(m => m[0] === _uctModo)) _uctModo = 'uc';

function _uctEsc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) }

// Valor do tipo de uma UC num modo (grupo → 'pi'|'us', esfera → minúscula)
function uctValor(p, modo) {
  if (modo === 'grupo') return _ucGrupoId(p?.grupo);
  if (modo === 'esfera') return String(p?.esfera || '').toLowerCase() || 'sem esfera';
  if (modo === 'categoria') return String(p?.categoria || '').trim() || 'Sem categoria';
  return p?.nome || '';
}
function uctRotulo(modo, v) {
  if (modo === 'grupo') return UCT_GRUPO_NOME[v] || v;
  if (modo === 'esfera') return v.charAt(0).toUpperCase() + v.slice(1);
  return v;
}

// Cor do tipo: a escolhida, senão a inicial, senão a do ciclo (categoria nova)
function uctCorTipo(modo, v) {
  const esc = _uctCores[modo]?.[v];
  if (esc) return esc;
  const pad = UCT_PADRAO[modo]?.[v];
  if (pad) return pad;
  const lista = uctTipos(modo).map(t => t.valor);
  return UCT_CICLO[Math.max(0, lista.indexOf(v)) % UCT_CICLO.length];
}

// Cor de preenchimento de uma UC conforme o modo — ÚNICA definição; todo
// estilo da camada passa por aqui (antes era _ucCorNome direto).
function uctCor(p) {
  if (_uctModo === 'uc') return _ucCorNome(p.nome, p.cor);
  return uctCorTipo(_uctModo, uctValor(p, _uctModo));
}

// Filtro por tipo (grupo e categoria). Esfera fica no filtro de sempre.
function uctVisivel(p) {
  return !_uctOcultos.has('grupo:' + uctValor(p, 'grupo')) && !_uctOcultos.has('categoria:' + uctValor(p, 'categoria'));
}
function _uctEsferaLigada(v) {
  return v === 'federal' ? _ucEsfFed : v === 'estadual' ? _ucEsfEst : v === 'municipal' ? _ucEsfMun : true;
}

// Tipos presentes no arquivo, com contagem (ordem: grupo PI→US, esfera fixa, categoria por nº)
function uctTipos(modo) {
  const cont = new Map();
  (_ucGeojson?.features || []).forEach(f => { const v = uctValor(f.properties, modo); cont.set(v, (cont.get(v) || 0) + 1) });
  let lista = [...cont.entries()].map(([valor, n]) => ({ valor, n }));
  if (modo === 'grupo') lista.sort((a, b) => (a.valor === 'pi' ? -1 : 1) - (b.valor === 'pi' ? -1 : 1));
  else if (modo === 'esfera') lista.sort((a, b) => UCT_ESFERAS.indexOf(a.valor) - UCT_ESFERAS.indexOf(b.valor));
  else lista.sort((a, b) => b.n - a.n || a.valor.localeCompare(b.valor));
  return lista;
}

function _uctSalvar() {
  try {
    localStorage.setItem('siguc_uc_colorir', JSON.stringify(_uctModo));
    localStorage.setItem('siguc_uc_cores_tipo', JSON.stringify(_uctCores));
    localStorage.setItem('siguc_uc_tipo_ocultos', JSON.stringify([..._uctOcultos]));
  } catch (e) { }
  if (typeof _prefsAgendarSalvamento === 'function') _prefsAgendarSalvamento();
}
function _uctRedesenhar() {
  if (typeof _renderizarUC === 'function') _renderizarUC();
  if (typeof _atualizarLegendaMapa === 'function') _atualizarLegendaMapa();
  if (typeof renderCamadasHtml === 'function') renderCamadasHtml();
}

// Bloco "Colorir por" (vai no corpo da seção de UCs)
function uctBlocoHTML() {
  const op = UCT_MODOS.map(([m, r]) => `<button type="button" role="radio" class="uct-op${m === _uctModo ? ' sel' : ''}" aria-checked="${m === _uctModo}" data-uct-modo="${m}">${r}</button>`).join('');
  return `<div class="uct">
    <div class="ap-rot">Colorir por</div>
    <div class="uct-ops" role="radiogroup" aria-label="Colorir as UCs por">${op}</div>
    <div id="uct-lista" class="uct-lista"></div>
  </div>`;
}

// Linhas do modo atual + mostra/esconde a lista por UC
function uctAtualizarPainel() {
  document.querySelectorAll('[data-uct-modo]').forEach(b => { const s = b.dataset.uctModo === _uctModo; b.classList.toggle('sel', s); b.setAttribute('aria-checked', s) });
  const ctrl = document.getElementById('uc-controles');
  if (ctrl && _ucGeojson) ctrl.style.display = _uctModo === 'uc' ? '' : 'none';
  const box = document.getElementById('uct-lista');
  if (!box) return;
  if (_uctModo === 'uc' || !_ucGeojson) { box.innerHTML = ''; return }
  const linhas = uctTipos(_uctModo).map(({ valor, n }) => {
    const chave = _uctModo + ':' + valor;
    const ligado = _uctModo === 'esfera' ? _uctEsferaLigada(valor) : !_uctOcultos.has(chave);
    const cor = uctCorTipo(_uctModo, valor);
    return `<div class="uct-linha${ligado ? '' : ' off'}">
      <label class="uct-chk"><input type="checkbox" data-uct-mostrar="${_uctEsc(chave)}"${ligado ? ' checked' : ''}>
        <span class="uct-nome">${_uctEsc(uctRotulo(_uctModo, valor))}</span></label>
      <span class="uct-n">${n}</span>
      <button type="button" class="uct-cor" style="background:${cor}" data-uct-cor="${_uctEsc(chave)}" title="Mudar a cor" aria-label="Mudar a cor de ${_uctEsc(uctRotulo(_uctModo, valor))}" aria-expanded="false"></button>
    </div>`;
  }).join('');
  // Ocultas uma a uma (modo "Cada UC") continuam valendo — avisa, nunca some sem explicação
  const indiv = [...document.querySelectorAll('[data-uc-nome]')].filter(e => !e.checked).length;
  box.innerHTML = linhas + (indiv ? `<div class="uct-aviso">${indiv} UC${indiv > 1 ? 's' : ''} ocultada${indiv > 1 ? 's' : ''} uma a uma — veja em "Cada UC".</div>` : '');
}

// Paleta montada com createElement (sem HTML em string)
function _uctPaleta(chave, atual) {
  const box = document.createElement('div');
  box.className = 'uct-paleta'; box.dataset.uctPaleta = chave;
  (typeof AP_CORES !== 'undefined' ? AP_CORES : []).forEach(([c, nome]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ap-cor' + (c.toLowerCase() === String(atual).toLowerCase() ? ' sel' : '');
    b.style.background = c; b.dataset.uctEscolher = c; b.title = nome; b.setAttribute('aria-label', nome);
    box.appendChild(b);
  });
  const lb = document.createElement('label');
  lb.className = 'ap-cor-outra'; lb.title = 'Outra cor…';
  const sp = document.createElement('span'); sp.textContent = 'Outra…';
  const inp = document.createElement('input'); inp.type = 'color'; inp.value = atual; inp.dataset.uctOutra = '';
  lb.append(sp, inp); box.appendChild(lb);
  return box;
}

function _uctDefinirCor(chave, cor) {
  const i = chave.indexOf(':'); const modo = chave.slice(0, i), v = chave.slice(i + 1);
  _uctCores[modo] = { ...(_uctCores[modo] || {}), [v]: cor };
  _uctSalvar();
  _uctRedesenhar();
}

document.addEventListener('click', ev => {
  const t = ev.target.closest && ev.target.closest('[data-uct-modo],[data-uct-cor],[data-uct-escolher]');
  if (!t) return;
  if (t.dataset.uctModo) {
    _uctModo = t.dataset.uctModo; _uctSalvar(); uctAtualizarPainel(); _uctRedesenhar();
  } else if (t.dataset.uctCor) {
    const linha = t.closest('.uct-linha');
    const aberta = linha.nextElementSibling?.classList.contains('uct-paleta');
    document.querySelectorAll('.uct-paleta').forEach(p => p.remove());
    document.querySelectorAll('[data-uct-cor]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    if (!aberta) {
      linha.after(_uctPaleta(t.dataset.uctCor, t.style.background ? _uctHexDe(t.style.background) : '#000000'));
      t.setAttribute('aria-expanded', 'true');
    }
  } else {
    const pal = t.closest('[data-uct-paleta]');
    _uctDefinirCor(pal.dataset.uctPaleta, t.dataset.uctEscolher);
    uctAtualizarPainel();
  }
});
document.addEventListener('input', ev => {
  if (!ev.target.matches || !ev.target.matches('[data-uct-outra]')) return;
  const pal = ev.target.closest('[data-uct-paleta]');
  _uctDefinirCor(pal.dataset.uctPaleta, ev.target.value);
  const btn = pal.previousElementSibling?.querySelector('[data-uct-cor]');
  if (btn) btn.style.background = ev.target.value;
});
document.addEventListener('change', ev => {
  if (!ev.target.matches || !ev.target.matches('[data-uct-mostrar]')) return;
  uctMostrar(ev.target.dataset.uctMostrar, ev.target.checked);
});

// Mostrar/ocultar um tipo ("categoria:Parque Estadual", "esfera:federal"…): caixa do painel de UCs e
// caixa da legenda (js/mapa-legenda.js) passam por aqui.
function uctMostrar(chave, on) {
  const i = chave.indexOf(':'); const modo = chave.slice(0, i), v = chave.slice(i + 1);
  if (modo === 'esfera') {
    // a esfera usa o filtro de sempre: muda a variável e a caixa original, que pode nem estar na página
    if (v === 'federal') _ucEsfFed = on; else if (v === 'estadual') _ucEsfEst = on; else if (v === 'municipal') _ucEsfMun = on;
    const el = document.getElementById('uc-esfera-' + v); if (el) el.checked = on;
    if (typeof toggleUCEsfera === 'function') toggleUCEsfera();
  } else {
    if (on) _uctOcultos.delete(chave); else _uctOcultos.add(chave);
    _uctSalvar(); _uctRedesenhar();
  }
  uctAtualizarPainel();
}

function _uctHexDe(rgb) {
  const m = String(rgb).match(/\d+/g); if (!m) return rgb;
  return '#' + m.slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join('');
}

// Área oficial da UC (uc_detalhes; o geojson é a reserva), em ha
function uctAreaHa(p) { return parseFloat((typeof _ucDetalhes !== 'undefined' && _ucDetalhes[p?.nome] || {}).area_ha) || parseFloat(p?.area_ha) || 0 }

// Itens da legenda, com a cor que está no mapa, o nº de UCs e a área. "Cada UC" agrupa por categoria
// (é a cor de fábrica); UC com cor trocada à mão ganha a própria linha. `ocultas` traz também os tipos
// desmarcados (ligado: false), para a legenda da tela poder ligá-los de volta; sem ela, só o desenhado.
function uctItensLegenda({ ocultas = false } = {}) {
  if (!_ucGeojson) return [];
  const modo = _uctModo === 'uc' ? 'categoria' : _uctModo;
  const nomes = new Set(Array.from(document.querySelectorAll('[data-uc-nome]:checked')).map(e => e.dataset.ucNome));
  const linhas = new Map();
  _ucGeojson.features.forEach(({ properties: p }) => {
    const esf = _uctEsferaLigada(uctValor(p, 'esfera'));
    if ((!esf && modo !== 'esfera') || (nomes.size && !nomes.has(p.nome))) return;
    const v = uctValor(p, modo), visivel = esf && uctVisivel(p);
    const propria = _uctModo === 'uc' && String(uctCor(p)).toLowerCase() !== String(p.cor || '').toLowerCase();
    const k = propria ? 'uc:' + p.nome : modo + ':' + v;
    const l = linhas.get(k) || { k, v, propria, pi: uctValor(p, 'grupo') === 'pi', cor: uctCor(p), n: 0, ha: 0, vis: 0, haVis: 0 };
    l.n++; l.ha += uctAreaHa(p);
    if (visivel) { l.vis++; l.haVis += uctAreaHa(p) }
    linhas.set(k, l);
  });
  return [...linhas.values()].filter(l => ocultas || l.vis)
    .sort((a, b) => (modo === 'categoria' ? b.pi - a.pi : 0) || b.ha - a.ha)
    .map(l => {
      const nome = l.propria ? l.v : uctRotulo(modo, l.v), n = l.vis || l.n;
      return {
        simbolo: 'rect', cor: l.cor, opacidade: _ucOpacity, label: 'UC — ' + nome,
        curto: l.propria ? l.k.slice(3) : (UCT_CURTO[nome] || nome), titulo: `${nome}: ${n} UC${n === 1 ? '' : 's'}`,
        valor: l.vis ? l.haVis : l.ha, unidade: 'ha', chave: l.k, ligado: l.vis > 0,
        alternar: l.propria ? null : on => {
          // tipo escondido por outro filtro (ex.: o grupo dele está oculto): ligar tira os dois
          if (on && modo === 'categoria') _uctOcultos.delete('grupo:' + (l.pi ? 'pi' : 'us'));
          uctMostrar(l.k, on);
        },
      };
    });
}

// Preferências na nuvem (preferencias_mapa.dados)
function uctPrefsCapturar() { return { modo: _uctModo, cores: _uctCores, ocultos: [..._uctOcultos] } }
function uctPrefsAplicar(d) {
  if (!d || typeof d !== 'object') return;
  if (UCT_MODOS.some(m => m[0] === d.modo)) _uctModo = d.modo;
  if (d.cores && typeof d.cores === 'object') _uctCores = d.cores;
  if (Array.isArray(d.ocultos)) _uctOcultos = new Set(d.ocultos);
  try {
    localStorage.setItem('siguc_uc_colorir', JSON.stringify(_uctModo));
    localStorage.setItem('siguc_uc_cores_tipo', JSON.stringify(_uctCores));
    localStorage.setItem('siguc_uc_tipo_ocultos', JSON.stringify([..._uctOcultos]));
  } catch (e) { }
}
