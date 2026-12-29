// ── SIGUC-AC · Mapa das UCs — camadas registradas no catálogo (WebGIS, etapa 0) ──
// Liga cada tema do mapa ao catálogo único (js/mapa-catalogo.js). Nada aqui guarda
// estado: cada definição lê as variáveis do tema (declaradas em pages/mapa.html e nos
// módulos js/mapa-*.js) e chama as funções que o próprio painel do tema chama.
//
// A ordem de registro é a ordem da legenda (a mesma de antes do catálogo). A legenda
// de cada camada só é pedida quando ligada() é verdadeiro. Camada nova no mapa ⇒
// registrar aqui; sem isso ela fica fora da legenda da tela e da impressão.

function mapaCatalogoRegistrar(mapa) {
  const C = MapaCatalogo
  const noMapa = l => !!l && mapa.hasLayer(l)
  const caixa = (id, on) => { const el = document.getElementById(id); if (el) el.checked = !!on; return el }
  const marcados = attr => new Set(Array.from(document.querySelectorAll(`[${attr}]:checked`)).map(e => e.getAttribute(attr)))

  // ── Áreas territoriais ──
  C.registrar({
    id: 'uc', grupo: 'territorio', nome: 'Unidades de Conservação', fonte: 'SEMA/AC e ICMBio',
    ligada: () => !!(_ucAtivo && _ucGeojson),
    ligar: on => { caixa('uc-toggle', on); return toggleUC(on) },
    camadas: () => [_ucLayer],
    legenda: o => uctItensLegenda(o),
  })
  C.registrar({
    id: 'ti', grupo: 'territorio', nome: 'Terras Indígenas', fonte: 'FUNAI',
    ligada: () => !!(_tiAtivo && _tiLayer),
    ligar: on => { caixa('ti-toggle', on); return toggleTI(on) },
    camadas: () => [_tiLayer],
    legenda: () => {
      const linha = document.getElementById('ti-cor-linha')?.value || '#d97706'
      const fundo = document.getElementById('ti-cor-fill')?.value || '#f59e0b'
      return [{ simbolo: 'rect', cor: fundo, opacidade: (_tiOpacity || 0.4), cor_borda: linha, label: 'Terras Indígenas', valor: tiAreaHa(), unidade: 'ha' }]
    },
  })
  C.registrar({
    id: 'pa', grupo: 'territorio', nome: 'Projetos de Assentamento', fonte: 'INCRA',
    ligada: () => typeof paItemLegenda === 'function' && !!paItemLegenda(),
    ligar: on => { caixa('pa-toggle', on); return togglePA(on) },
    camadas: () => [typeof _paLayer !== 'undefined' ? _paLayer : null],
    legenda: () => [paItemLegenda()],
  })
  C.registrar({
    id: 'municipios', grupo: 'referencia', nome: 'Municípios', fonte: 'IBGE',
    ligada: () => !!_munAtivo,
    ligar: on => { caixa('mun-toggle', on); return toggleMunicipios(on) },
    camadas: () => [_munLayer],
    legenda: () => [{ simbolo: 'rect', cor: document.getElementById('mun-cor-linha')?.value || '#6366f1', opacidade: 0, somente_borda: true, label: 'Municípios' }],
  })
  C.registrar({
    id: 'acre', grupo: 'referencia', nome: 'Limite do Acre', fonte: 'IBGE',
    ligada: () => !!_acreAtivo,
    ligar: on => acreToggle(!!on),
    camadas: () => _acreLayers || [],
    legenda: () => [{ simbolo: 'line', cor: _acreEstilo.cor, dash: _acreEstilo.dashArray !== 'none', label: 'Limite Estadual — Acre', curto: 'Limite do Acre' }],
  })

  // ── Alertas, focos e ocorrências ──
  C.registrar({
    id: 'ocorrencias', grupo: 'monitoramento', nome: 'Ocorrências', fonte: 'Sigabio', tipo: 'pontos',
    ligada: () => _ocorrenciasVisiveis().length > 0,
    camadas: () => [clusters],
    legenda: () => {
      const vis = _ocorrenciasVisiveis()
      return ['critica', 'alta', 'media', 'baixa'].filter(s => vis.some(o => o.severidade === s))
        .map(s => ({ simbolo: 'circle', cor: OC_CORES[s], label: 'Ocorrência — ' + s.charAt(0).toUpperCase() + s.slice(1), valor: vis.filter(o => o.severidade === s).length, unidade: 'n' }))
    },
  })
  C.registrar({
    id: 'zonas', grupo: 'territorio', nome: 'Zonas de manejo das UCs', fonte: 'Planos de manejo',
    ligada: () => !!_zonasAtivo,
    ligar: on => { caixa('zonas-toggle', on); return toggleZonas(on) },
    camadas: () => [_zonasLayer],
    legenda: () => {
      // um item por tipo de zona marcado que tenha feições visíveis
      const tipos = marcados('data-zona-tipo')
      const todas = _zonasTodasFeatures()
      const vis = todas.filter(f => {
        const p = f.properties
        if (_zonasFiltroUC !== 'todas' && p.uc_nome !== _zonasFiltroUC) return false
        return tipos.has(p.zona_codigo)
      })
      const it = []
      ;[...new Set(todas.map(f => f.properties.zona_codigo).filter(Boolean))].forEach(cod => {
        if (!tipos.has(cod)) return
        const doCod = vis.filter(f => f.properties.zona_codigo === cod)
        if (!doCod.length) return
        const meta = _zonaMeta(cod, doCod[0]?.properties._corCamada)
        it.push({ simbolo: 'rect', cor: meta.cor, opacidade: _zonasOpacity, dash: true, label: 'Zona — ' + meta.nome })
      })
      return it
    },
  })
  C.registrar({
    id: 'alertas', grupo: 'monitoramento', nome: 'Alertas do DETER', fonte: 'INPE · DETER', tipo: 'pontos',
    ligada: () => !!(_alertasAtivo && _alertasLayer),
    ligar: on => toggleAlertasMapa(!!on),
    camadas: () => [_alertasLayer],
    legenda: () => {
      const vis = _filtrarAlertas()
      return [['desmatamento', 'DETER — Desmatamento', 'Desmatamento'], ['degradacao', 'DETER — Degradação da floresta', 'Degradação da floresta']]
        .map(([t, label, curto]) => ({ simbolo: 'circle', cor: COR_ALERTA_TIPO[t], label, curto, valor: vis.filter(a => a.tipo === t).length, unidade: 'n' })).filter((i, k) => i.valor || !k)
    },
  })

  C.registrar({
    id: 'asv', grupo: 'monitoramento', nome: 'Autorizações de desmate (ASV)', fonte: 'IBAMA · SINAFLOR', tipo: 'pontos',
    ligada: () => asvLigada(),
    ligar: on => asvLigar(!!on),
    camadas: () => [_asv.layer],
    legenda: () => asvItensLegenda(),
  })

  // ── Brigadas e campo ──
  C.registrar({
    id: 'brigadas', grupo: 'campo', nome: 'Registros das brigadas', fonte: 'App Brigadas', tipo: 'pontos',
    ligada: () => !!(_brigadasAtivo && _brigadasMapa.length),
    ligar: on => toggleBrigadasMapa(!!on),
    camadas: () => [_brigadasLayer, _brigadasHeatLayer],
    legenda: () => {
      const it = []
      if (_brigModoExib === 'pontos' || _brigModoExib === 'ambos') {
        [['prevencao', '#12A66A', 'Brigadas — Prevenção'], ['combate', '#EF5B3C', 'Brigadas — Combate'], ['monitoramento', '#3B82C4', 'Brigadas — Monitoramento']].forEach(([nat, cor, label]) => {
          if (_brigadasMapa.some(r => r.natureza === nat) && document.querySelector(`[data-brig-nat="${nat}"]`)?.checked) it.push({ simbolo: 'circle', cor, label })
        })
      }
      if (_brigModoExib === 'mancha' || _brigModoExib === 'ambos') {
        const peso = { densidade: 'densidade', esforco: 'esforço', natureza: 'natureza' }[_brigPesoCalor] || _brigPesoCalor
        it.push({ simbolo: 'rect', cor: '#EF8E3C', opacidade: 0.7, label: 'Mancha de calor — ações (' + peso + ')' })
      }
      return it
    },
  })
  C.registrar({
    id: 'area-evitada', grupo: 'campo', nome: 'Área evitada (queimada)', fonte: 'App Brigadas',
    ligada: () => !!(_aieMapaAtivo && _aieMapaLayer),
    ligar: on => toggleAreasEvitadasMapa(!!on),
    camadas: () => [_aieMapaLayer],
    legenda: () => [{ simbolo: 'rect', cor: '#7C3AED', opacidade: 0.35, label: 'Área evitada (queimada)' }],
  })

  // Focos de calor: liga junto com os alertas (mesma chave do painel).
  C.registrar({
    id: 'focos', grupo: 'monitoramento', nome: 'Focos de calor', fonte: 'NASA FIRMS e INPE · BDQueimadas', tipo: 'pontos',
    ligada: () => !!(_focosNrtAtivo && _focosNrtLayer),
    ligar: on => toggleAlertasMapa(!!on),
    camadas: () => [_focosNrtLayer],
    legenda: () => [['FIRMS', 'Focos — FIRMS/NASA'], ['BDQUEIMADAS', 'Focos — BDQueimadas/INPE']]
      .filter(([f]) => _alertaFiltroLer().focos.has(f) && _focosNrtMapa.some(x => x.fonte === f))
      .map(([f, label]) => ({ simbolo: 'circle', cor: _FOCO_FONTE_COR[f], label, valor: _filtrarFocos().filter(x => x.fonte === f).length, unidade: 'n' })),
  })

  // ── Projetos ──
  C.registrar({
    id: 'projetos', grupo: 'projetos', nome: 'Projetos', fonte: 'Sigabio',
    ligada: () => (typeof pjCamadaLigada === 'function' ? pjCamadaLigada() : !!(_projetosLayer && _projetosLayer.getLayers?.().length)),
    ligar: on => { if (typeof pjCamadaLigar === 'function') pjCamadaLigar(on) },
    camadas: () => [_projetosLayer],
    legenda: () => [{ simbolo: 'rect', cor: '#2563eb', opacidade: 0.16, label: 'Projetos (cor escolhida em cada item)' }],
  })

  // ── CAR e recursos hídricos ──
  C.registrar({
    id: 'car', grupo: 'car', nome: 'CAR — imóveis rurais', fonte: 'SICAR',
    ligada: () => !!_carLayer,
    ligar: on => { caixa('car-toggle', on); return toggleCamadaCAR({ checked: !!on }) },     // vale também com o painel do CAR fechado
    camadas: () => [_carLayer],
    // uma linha por situação, na cor em que o imóvel é desenhado (o painel do CAR troca as cores)
    legenda: () => {
      const n = {}
      _carLayer.eachLayer(l => { const k = _carStatusKey(l.feature?.properties?.condicao); n[k] = (n[k] || 0) + 1 })
      return CAR_SITUACOES.filter(s => n[s.k]).map(({ k, nome: r }) => ({ simbolo: 'rect', cor: _carCor(k), opacidade: _carGlobal.fillOpacity, label: 'CAR — ' + r, valor: n[k], unidade: 'n' }))
    },
  })
  C.registrar({
    id: 'hidro', grupo: 'hidro', nome: 'Estações hidrometeorológicas', fonte: 'ANA e SEMA/AC', tipo: 'pontos',
    ligada: () => !!_hidroLayer,
    ligar: on => { const el = caixa('hidro-toggle', on); if (el) return toggleCamadaHidro(el) },
    camadas: () => [_hidroLayer],
    legenda: () => [{ simbolo: 'circle', cor: '#0891b2', label: 'Estações hidrometeorológicas', valor: _hidroLayer?.getLayers?.().length, unidade: 'n' }],
  })

  // ── Imagens e cobertura vegetal (VEG_LAYERS) ──
  const veg = (k, nome, fonte, legenda) => C.registrar({
    id: 'veg:' + k, grupo: 'imagens', nome, fonte, tipo: 'imagem',
    ligada: () => !!VEG_LAYERS[k]?.layer,
    ligar: on => { caixa(`veg-${k}-chk`, on); return toggleCamadaVeg(k, !!on) },
    camadas: () => [VEG_LAYERS[k]?.layer],
    // opacidade da imagem: a mesma barra do painel Cobertura Vegetal acompanha
    opacidade: {
      ler: () => VEG_LAYERS[k]?.layer?.options?.opacity ?? 0.7,
      gravar: v => {
        const l = VEG_LAYERS[k]?.layer; if (l && l.setOpacity) l.setOpacity(v)
        const r = document.getElementById(`veg-${k}-opacity`); if (r) r.value = Math.round(v * 100)
      },
    },
    legenda,
  })
  veg('mapbiomas', 'MapBiomas', 'MapBiomas', () => [{ simbolo: 'rect', cor: '#16a34a', opacidade: 0.7, label: 'MapBiomas Coleção 11 (2025)' }])
  veg('prodes', 'PRODES anual', 'INPE · TerraBrasilis', () => [{ simbolo: 'rect', cor: '#dc2626', opacidade: 0.7, label: 'PRODES — Desmatamento' }])
  veg('prodes_hist', 'PRODES acumulado', 'INPE · TerraBrasilis', () => [{ simbolo: 'rect', cor: '#b45309', opacidade: 0.7, label: 'PRODES — Acumulado' }])
  veg('hidrografia', 'Hidrografia (IBGE)', 'IBGE', () => [{ simbolo: 'rect', cor: '#2563eb', opacidade: 0.7, label: 'Hidrografia — IBGE (rios/água)' }])
  veg('gibs', 'Imagem do dia (NASA GIBS)', 'NASA · GIBS', () => {
    const sel = document.getElementById('gibs-camada')
    const rot = sel ? GIBS_CAMADAS.find(c => c.id === sel.value)?.label : null
    return [{ simbolo: 'rect', cor: '#6366f1', opacidade: 0.7, label: rot ? 'GIBS — ' + rot : 'GIBS — NASA Earthdata' }]
  })
  veg('planet', 'Planet/NICFI (mensal)', 'Planet', () => {
    const pm = _planetMosaicos?.mosaicos?.find(m => m.name === _planetMosaicoSel)
    return [{ simbolo: 'rect', cor: '#2563eb', opacidade: 0.7, label: 'Planet/NICFI — ' + (pm ? pm.label : 'mosaico') }]
  })
  veg('sentinel', 'Sentinel-2', 'ESA · Copernicus', () => [{ simbolo: 'rect', cor: '#059669', opacidade: 0.7, label: 'Sentinel-2 — ' + _fmtDataBR(_sentinelDataSel) }])

  // ── Meio físico (um registro por tema) ──
  if (typeof MF_TEMAS !== 'undefined') Object.keys(MF_TEMAS).forEach(t => C.registrar({
    id: 'mf:' + t, grupo: 'meio', nome: MF_TEMAS[t].rotulo, fonte: MF_TEMAS[t].fonte || null,
    ligada: () => mfAtivos().includes(t),
    ligar: on => mfAlternar(t, !!on),
    opacidade: { ler: () => mfOpacidade(t), gravar: v => mfDefinirOpacidade(t, v) },
    camadas: () => [_mf.camadas[t]?.layer],
    legenda: () => {
      const c = _mf.camadas[t].camada
      const porClasse = ccfItensLegenda(c, mfOpacidade(t))
      return porClasse || [{ simbolo: 'rect', cor: MF_TEMAS[t].cor, opacidade: mfOpacidade(t), label: MF_TEMAS[t].rotulo }]
    },
  }))

  // ── ZEE (uma fase por vez) e camadas complementares ──
  if (typeof ZEE_CAMADAS !== 'undefined') {
    Object.keys(ZEE_CAMADAS).forEach(k => C.registrar({
      id: 'zee:' + k, grupo: 'zee', nome: ZEE_CAMADAS[k].rotulo || k, titulo: `Zoneamento (${ZEE_CAMADAS[k].curto})`, fonte: 'Governo do Acre · ZEE',
      ligada: () => zeeAtiva() === k,
      ligar: on => zeeAlternar(k, !!on),
      camadas: () => [zeeAtiva() === k ? _zee.layer : null],
      legenda: o => _zeeItensLegendaFase(o),
    }))
    C.registrar({
      id: 'zee:complementares', grupo: 'zee', nome: 'ZEE — camadas complementares', fonte: 'Governo do Acre · ZEE',
      ligada: () => zeeComplementaresAtivas().length > 0,
      camadas: () => Object.values(_zee.comp),
      legenda: () => _zeeItensLegendaComp(),
    })
  }

  // ── Camadas enviadas (camadas_mapa) ──
  C.registrarFamilia('enviadas', () => (camadas || []).map(c => ({
    id: 'cam:' + c.id, grupo: 'enviadas', nome: c.nome || 'Camada sem nome', fonte: 'Enviada ao sistema',
    ligada: () => !!c.visivel,
    ligar: on => toggleCamada(c.id, !!on),
    camadas: () => [c.layer],
    legenda: () => {
      const porClasse = typeof ccfItensLegenda === 'function' ? ccfItensLegenda(c, 0.5) : null
      return porClasse || [{ simbolo: 'rect', cor: c.cor, opacidade: 0.4, dash: true, label: c.nome }]
    },
  })))

  C.observar(mapa)
}
