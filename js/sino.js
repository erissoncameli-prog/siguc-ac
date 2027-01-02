// js/sino.js — sino de avisos no topo das telas de mesa (migration 381).
//
// O botão nasce em gerarLayout() (js/layout.js) escondido; este arquivo o
// revela quando há sessão e cuida do resto: número de não lidos, lista,
// marcar como lido e levar à tela certa. Carregado pelo layout.js (como o
// janelas.js), então nenhuma tela de mesa precisa lembrar dele.
//
// Lê só os avisos da PRÓPRIA pessoa (sino_resumo), dos últimos 30 dias.
// Marcar como lido = sino_marcar_lidos (deixa linha em notificacoes_historico,
// como o Painel do Gestor faz ao abrir um aviso). Nada aqui decide acesso:
// o link só leva à tela, que confere a permissão como sempre.
;(function () {
  if (window.SigucSino) return;

  const ATUALIZAR_MS = 2 * 60 * 1000;
  const ICONE_TIPO = {
    frota: 'truck', car: 'map', alerta_ambiental: 'flame', ocorrencia: 'shield',
    alerta_quelonios: 'egg', biomonitor: 'leaf', hidro: 'droplet', sistema: 'bell',
    sla_vencendo: 'clock', escalamento: 'clock', documento_pendente: 'clipboard',
  };
  const ROTULO_TIPO = {
    frota: 'Frota', car: 'CAR na UC', alerta_ambiental: 'Alerta ambiental', ocorrencia: 'Ocorrência',
    alerta_quelonios: 'Quelônios', biomonitor: 'Biomonitor', hidro: 'Recursos hídricos', sistema: 'Sistema',
    sla_vencendo: 'Prazo', escalamento: 'Encaminhado', documento_pendente: 'Documento',
  };

  let _dados = { nao_lidas: 0, itens: [], dias: 30 };
  let _timer = null;
  let _ligado = false;

  const RENOVA = { temporada: 'primeiros-cadastros.html?rever=temporada', 'contratos-brigada': 'primeiros-cadastros.html?rever=contratos-brigada', 'contratos-monitor': 'primeiros-cadastros.html?rever=contratos-monitor',
    'temporada-monitor': 'admin-biomonitor.html?ver=temporadas', contrato: 'frota-contratos.html', substituicao: 'estrutura-organizacional.html', 'campanha-agua': 'agua-campanha.html', inventario: 'patrimonio.html?ver=inventarios',
    'contrato-terceirizado': 'quadro-pessoal.html?ver=contratos', 'prazo-vinculo': 'quadro-pessoal.html?ver=relatorio' };

  // ── Para onde cada aviso leva (função pura; testada em tests/sino.test.js) ──
  function sinoLink(n) {
    if (!n) return null;
    const p = '../pages/';
    const sub = n.subtipo || '';
    if (n.projeto_id) return p + 'mapa.html?projeto=' + encodeURIComponent(n.projeto_id);
    switch (n.tipo) {
      case 'car':
        return n.uc_id ? p + 'relatorios.html?uc=' + encodeURIComponent(n.uc_id) + '&novos=1#car' : p + 'painel-gestor.html?visao=avisos';
      case 'frota':
        if (sub === 'defeito') return p + 'frota-manutencao.html';
        if (n.para === 'solicitante') return p + 'frota-solicitar.html' + (n.viagem_id ? '?item=' + encodeURIComponent(n.viagem_id) : '?ver=minhas');
        if (n.para === 'motorista') return p + 'frota-app.html';
        return p + 'frota-viagens.html' + (n.viagem_id ? '?item=' + encodeURIComponent(n.viagem_id) : '');
      case 'alerta_quelonios': return p + 'relatorios-biomonitor.html';
      case 'biomonitor': return p + 'biomonitor-equipamentos.html';
      case 'hidro': return p + 'rh-estacoes.html';
      case 'alerta_ambiental': return p + 'mapa.html?tema=alertas';
      case 'ocorrencia': return p + 'mapa.html?tema=ocorrencias';
      case 'sla_vencendo': case 'escalamento': case 'documento_pendente': return p + 'painel-gestor.html?visao=avisos';
      case 'sistema':
        if (sub.indexOf('imac_') === 0) return p + 'painel-gestor.html?visao=imac' + (n.demanda_id ? '&demanda=' + encodeURIComponent(n.demanda_id) : '');
        if (sub === 'pulso_convite') return p + 'pulso.html' + (n.pulso_id ? '?item=' + encodeURIComponent(n.pulso_id) : '');
        if (/^(tarefa|reuniao)_/.test(sub) && n.tarefa_id) return p + 'tarefas.html?item=' + encodeURIComponent(n.tarefa_id);
        if (sub === 'reuniao_fora') return p + 'tarefas.html?ver=agenda';   // quem saiu da reunião pode não ter mais acesso a ela
        if (sub.indexOf('comunicado_') === 0 && n.comunicado_id) return p + 'tarefas.html?comunicado=' + encodeURIComponent(n.comunicado_id);
        if (sub === 'chamado_garantia') return p + 'chamados.html?ver=equipamentos&garantia=1';
        if (sub.indexOf('chamado_') === 0) return p + 'chamados.html' + (n.chamado_id ? '?item=' + encodeURIComponent(n.chamado_id) : '');
        if (/^patrimonio_(termo|cancelado|devolucao|resposta|prazo)$/.test(sub)) return p + 'meus-bens.html' + (n.termo_id ? '?termo=' + encodeURIComponent(n.termo_id) : '');
        if (sub === 'patrimonio_inventario') return p + (n.inventario_id ? 'patrimonio-inventario.html?inv=' + encodeURIComponent(n.inventario_id) : 'meus-bens.html');
        if (sub.indexOf('prj_') === 0) return p + 'projetos.html' + (n.projeto_codigo ? '?item=' + encodeURIComponent(n.projeto_codigo) : '');
        if (sub === 'ct_portal') return p + 'contratos.html?portal=1';
        if (sub.indexOf('ct_') === 0) return p + 'contratos.html' + (n.contrato_id ? '?item=' + encodeURIComponent(n.contrato_id) : '');
        if (sub === 'patrimonio_contrato') return p + 'patrimonio.html' + (n.contrato_id ? '?contrato=' + encodeURIComponent(n.contrato_id) : '');
        if (sub.indexOf('patrimonio_') === 0) return p + 'patrimonio.html' + (n.bem_id ? '?item=' + encodeURIComponent(n.bem_id) : '');
        if (sub === 'pesquisa_autores') return p + 'pesquisas.html?autores=1';
        if (sub.indexOf('pesquisa_') === 0) return p + 'pesquisas.html' + (n.pesquisa_id ? '?pesquisa=' + encodeURIComponent(n.pesquisa_id) : '');
        if (sub === 'resposta_solicitacao') return p + 'meus-dados.html';
        if (sub === 'solicitacao_titular' || sub === 'lgpd_revisao_anual') return appState.perfil === 'super_admin' ? p + 'configuracoes.html' : null;   // só ele abre o menu Sistema
        if (sub === 'ficha_devolvida') return p + 'socio-app.html';                 // Socioeconômico: quem corrige é o entrevistador, no app
        if (/^acesso_(pedido|sem_gestor|aprovado|recusado|revogado)$/.test(sub)) return p + 'socio-questionarios.html?ver=pedidos';
        if (sub.indexOf('renova_') === 0) return RENOVA[sub.slice(7)] ? p + RENOVA[sub.slice(7)] : null;   // o que vence todo ano (migration 480)
        if (sub === 'focos_satelite') return appState.perfil === 'super_admin' ? p + 'saude-sistema.html' : null;
        if (sub === 'pessoal_cuida' || sub === 'pessoal_saiu') return p + 'quadro-pessoal.html';
        if (sub === 'credenciamento_vencimento') return appState.perfil === 'super_admin' ? p + 'estrutura-organizacional.html?ver=credenciamentos' : null;
        return null;
      default: return null;
    }
  }

  function sinoQuando(iso, agora) {
    const t = Date.parse(iso);
    if (!t) return '';
    const min = Math.floor(((agora || Date.now()) - t) / 60000);
    if (min < 1) return 'agora';
    if (min < 60) return 'há ' + min + ' min';
    const h = Math.floor(min / 60);
    if (h < 24) return 'há ' + h + ' h';
    const d = Math.floor(h / 24);
    if (d === 1) return 'ontem';
    if (d < 7) return 'há ' + d + ' dias';
    const dt = new Date(t);
    return String(dt.getDate()).padStart(2, '0') + '/' + String(dt.getMonth() + 1).padStart(2, '0');
  }

  function sinoContagem(n) { return n > 99 ? '99+' : String(n); }

  // ── Banco ──
  function _cliente() {
    if (typeof sigucDb === 'function') return sigucDb();
    return (typeof db !== 'undefined' && db) || window.db || null;
  }
  async function _ler() {
    if (typeof _dbReady !== 'undefined') { try { await _dbReady; } catch (e) { /* segue */ } }
    const c = _cliente();
    if (!c || !c.rpc) return null;
    const { data, error } = await c.rpc('sino_resumo', { p_limite: 30 });
    if (error || !data) return null;
    return data;
  }

  // ── Tela ──
  const el = id => document.getElementById(id);
  const _esc = s => (typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const _ic = nome => (typeof bico === 'function' ? bico(nome) : '');

  function _pintarBotao() {
    const b = el('tb-sino'), num = el('tb-sino-n');
    if (!b) return;
    const n = _dados.nao_lidas || 0;
    if (num) { num.hidden = n === 0; num.textContent = sinoContagem(n); }
    b.classList.toggle('tem-novos', n > 0);
    const rot = n === 0 ? 'Avisos: nenhum novo' : n === 1 ? 'Avisos: 1 não lido' : 'Avisos: ' + n + ' não lidos';
    b.setAttribute('aria-label', rot);
    b.title = rot;
  }

  function _itemHTML(n, i) {
    const link = sinoLink(n);
    const ic = ICONE_TIPO[n.tipo] || 'bell';
    return `<li><button type="button" class="tb-sino-item${n.nao_lida ? ' nao-lida' : ''}" data-i="${i}">
      <span class="tb-sino-ic" aria-hidden="true">${_ic(ic)}</span>
      <span class="tb-sino-txt">
        <span class="tb-sino-tit">${_esc(n.titulo || 'Aviso')}</span>
        ${n.mensagem ? `<span class="tb-sino-msg">${_esc(n.mensagem)}</span>` : ''}
        <span class="tb-sino-meta">${_esc(ROTULO_TIPO[n.tipo] || 'Aviso')} · ${_esc(sinoQuando(n.criado_em))}${link ? '' : ' · sem tela ligada'}</span>
      </span>
      ${n.nao_lida ? '<span class="tb-sino-ponto" aria-label="não lido"></span>' : ''}
    </button></li>`;
  }

  function _pintarPainel() {
    const pn = el('tb-sino-painel');
    if (!pn) return;
    const n = _dados.nao_lidas || 0;
    const itens = _dados.itens || [];
    const painelGestor = document.querySelector('a.nav-item[href*="painel-gestor"]');
    pn.innerHTML = `
      <div class="tb-sino-topo">
        <div><div class="tb-sino-h">Avisos</div>
          <div class="tb-sino-sub">${n === 0 ? 'Nenhum aviso novo' : n === 1 ? '1 não lido' : n + ' não lidos'}</div></div>
        ${n > 0 ? '<button type="button" class="tb-sino-todos" id="tb-sino-todos">Marcar todos como lidos</button>' : ''}
      </div>
      ${itens.length
        ? `<ul class="tb-sino-lista">${itens.map(_itemHTML).join('')}</ul>`
        : `<div class="tb-sino-vazio">${_ic('bell')}<p>Nenhum aviso nos últimos ${_dados.dias || 30} dias.</p></div>`}
      <div class="tb-sino-rodape">
        <span>Avisos dos últimos ${_dados.dias || 30} dias.</span>
        ${painelGestor ? '<a href="../pages/painel-gestor.html?visao=avisos">Avisos no Painel do Gestor</a>' : ''}
      </div>`;
  }

  let _assinatura = ''
  async function atualizar() {
    const d = await _ler();
    if (!d) return false;
    const novo = { nao_lidas: d.nao_lidas || 0, itens: d.itens || [], dias: d.dias || 30 };
    const ass = JSON.stringify(novo);
    const mudou = ass !== _assinatura;
    _assinatura = ass;
    _dados = novo;
    const wrap = el('tb-sino-wrap');
    if (wrap) wrap.hidden = false;
    _pintarBotao();
    // Redesenha a lista aberta só se algo mudou, e devolve o foco ao mesmo controle
    // (senão a leitura de fundo tiraria o foco de quem usa o teclado).
    if (aberto() && mudou) {
      const f = document.activeElement;
      const pn = el('tb-sino-painel');
      const chave = f && pn && pn.contains(f) ? (f.id || (f.dataset.i != null ? 'i' + f.dataset.i : '')) : '';
      _pintarPainel();
      if (chave) {
        const alvo = chave.startsWith('i') && !el(chave) ? pn.querySelector('.tb-sino-item[data-i="' + chave.slice(1) + '"]') : el(chave);
        if (alvo) alvo.focus();
      }
    }
    return true;
  }

  function aberto() { const p = el('tb-sino-painel'); return !!p && !p.hidden; }
  function fechar(devolverFoco) {
    const p = el('tb-sino-painel'), b = el('tb-sino');
    if (!p || p.hidden) return;
    p.hidden = true;
    if (b) { b.setAttribute('aria-expanded', 'false'); if (devolverFoco) b.focus(); }
  }
  function abrir() {
    const p = el('tb-sino-painel'), b = el('tb-sino');
    if (!p) return;
    if (typeof sigucContaFechar === 'function') sigucContaFechar(false);
    _pintarPainel();
    p.hidden = false;
    if (b) b.setAttribute('aria-expanded', 'true');
    const prim = p.querySelector('.tb-sino-item, .tb-sino-todos');
    if (prim) prim.focus();
    atualizar();   // traz o que chegou desde a última leitura
  }
  function alternar() { aberto() ? fechar(true) : abrir(); }

  async function _marcar(ids) {
    const c = _cliente();
    if (!c) return;
    const { error } = await c.rpc('sino_marcar_lidos', { p_ids: ids });
    if (error && typeof toast === 'function') toast('Não foi possível marcar o aviso como lido.', 'error');
  }

  async function _clicarItem(i) {
    const n = (_dados.itens || [])[i];
    if (!n) return;
    const link = sinoLink(n);
    if (n.nao_lida) {
      n.nao_lida = false;
      _dados.nao_lidas = Math.max(0, (_dados.nao_lidas || 0) - 1);
      _pintarBotao();
      await _marcar([n.id]);
    }
    if (link) { window.location.href = link; return; }
    _pintarPainel();
  }

  function _ligar() {
    if (_ligado) return;
    const b = el('tb-sino');
    if (!b) return;
    _ligado = true;
    b.addEventListener('click', alternar);
    el('tb-sino-painel').addEventListener('click', async ev => {
      const item = ev.target.closest('.tb-sino-item');
      if (item) { _clicarItem(Number(item.dataset.i)); return; }
      if (ev.target.closest('#tb-sino-todos')) {
        (_dados.itens || []).forEach(n => { n.nao_lida = false; });
        _dados.nao_lidas = 0;
        _pintarBotao(); _pintarPainel();
        await _marcar(null);
        atualizar();
      }
    });
    document.addEventListener('click', ev => {
      if (!aberto()) return;
      // alvo que saiu da página (a lista foi redesenhada pelo próprio clique) não é "clique fora"
      if (ev.target && ev.target.isConnected === false) return;
      if (ev.target.closest && ev.target.closest('.tb-sino-wrap')) return;
      fechar(false);
    });
    document.addEventListener('keydown', ev => {
      if (!aberto()) return;
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fechar(true); return; }
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        const itens = [...el('tb-sino-painel').querySelectorAll('.tb-sino-todos, .tb-sino-item, .tb-sino-rodape a')];
        if (!itens.length) return;
        ev.preventDefault();
        const k = itens.indexOf(document.activeElement);
        const j = ev.key === 'ArrowDown' ? (k + 1) % itens.length : (k - 1 + itens.length) % itens.length;
        itens[j].focus();
      }
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') atualizar(); });
    _timer = setInterval(() => { if (document.visibilityState === 'visible') atualizar(); }, ATUALIZAR_MS);
    atualizar();
  }

  // O layout é injetado depois (dentro do init assíncrono de cada página):
  // espera o botão aparecer.
  function _esperarBotao() {
    if (el('tb-sino')) { _ligar(); return; }
    const obs = new MutationObserver(() => { if (el('tb-sino')) { obs.disconnect(); _ligar(); } });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => obs.disconnect(), 60000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _esperarBotao);
  else _esperarBotao();

  window.SigucSino = { atualizar, abrir, fechar, sinoLink, sinoQuando, sinoContagem };
  if (typeof module !== 'undefined' && module.exports) module.exports = { sinoLink, sinoQuando, sinoContagem };
})();
