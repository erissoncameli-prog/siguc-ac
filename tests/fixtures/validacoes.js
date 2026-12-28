// Dados INVENTADOS das telas de validação e equipamentos (Brigadas e Biomonitor) sobre o banco falso.
const B = require('./banco-falso.js')
const { em, dia, foto } = B

// ── Equipamentos ──
const equipamento = (id, x = {}) => ({ id, codigo: 'BIOEQ-2026-' + id, plaqueta: null, descricao: 'GPS de mão', foto_url: null, status: 'disponivel', observacoes: null, categoria: 'gps', grupo_id: 'g1', grupo_nome: 'Grupo Modelo', marca: 'Marca X', modelo: 'M-1', numero_serie: 'SN' + id, data_aquisicao: '2026-02-10', fornecedor: 'Loja Modelo', especificacoes: { imei: '123' }, cautela_aberta_id: null, com_monitor: null, criado_em: em(-200), ...x })
const cautela = (id, itens, x = {}) => ({ id, status: 'aberta', assinado_em: em(-5), data_prevista_devolucao: dia(10), validado_por: null, validado_em: null, monitor_id: 'm1', monitor_nome: 'Monitora Um', termo_versao: '1.0', itens: itens.map(e => ({ item_id: id + e.id, equipamento_id: e.id, codigo: e.codigo, plaqueta: e.plaqueta, descricao: e.descricao, entregue_em: em(-5), devolvido_em: e.voltou || null })), ...x })
const problema = (id, e, x = {}) => ({ id, equipamento_id: e.id, cautela_id: null, monitor_id: 'm1', monitor_nome: 'Monitora Um', tipo: 'defeito', descricao: 'A tela apagou no segundo dia de campo.', fotos_urls: [foto('p1')], status: 'aberta', validado_em: null, criado_em: em(-1), equipamento_descricao: e.descricao, equipamento_codigo: e.codigo, ...x })
function patrimonio() {
  const gps = equipamento('0001', { status: 'em_cautela', cautela_aberta_id: 'k1', com_monitor: 'Monitora Um', foto_url: foto('gps') })
  const bal = equipamento('0002', { descricao: 'Balança de precisão', categoria: 'equip_medicao', status: 'em_cautela', cautela_aberta_id: 'k1', com_monitor: 'Monitora Um', especificacoes: {} })
  const cam = equipamento('0003', { descricao: 'Câmera à prova d’água', categoria: 'camera', status: 'em_cautela', cautela_aberta_id: 'k2', com_monitor: 'Monitor Dois', plaqueta: '4417' })
  const rad = equipamento('0004', { descricao: 'Rádio portátil', categoria: 'radio_comunicacao', status: 'manutencao' })
  const cad = equipamento('0005', { descricao: 'Cadeira de praia', categoria: 'mobiliario_campo', marca: null, modelo: null })
  const bar = equipamento('0006', { descricao: 'Voadeira de alumínio', categoria: 'embarcacao', status: 'em_cautela', cautela_aberta_id: 'k3', com_monitor: 'Monitor Três' })
  return {
    equip: [gps, bal, cam, rad, cad, bar],
    cautelas: [cautela('k1', [gps, bal]), cautela('k2', [cam], { data_prevista_devolucao: dia(-3), validado_por: B.EU, validado_em: em(-20), assinado_em: em(-21), monitor_id: 'm2', monitor_nome: 'Monitor Dois' }),
      cautela('k3', [bar], { data_prevista_devolucao: dia(6), validado_por: B.EU, validado_em: em(-3), monitor_id: 'm3', monitor_nome: 'Monitor Três' }),
      cautela('k4', [{ ...cad, voltou: em(-40) }], { status: 'devolvida', assinado_em: em(-60), data_prevista_devolucao: dia(-41), monitor_id: 'm2', monitor_nome: 'Monitor Dois' })],
    problemas: [problema('p1', gps), problema('p2', rad, { status: 'resolvida', criado_em: em(-30), validado_em: em(-28), monitor_id: 'm2', monitor_nome: 'Monitor Dois' })],
    grupos: [{ id: 'g1', nome: 'Grupo Modelo', ativo: true }, { id: 'g2', nome: 'Grupo Dois', ativo: true }],
  }
}
const equipamentos = (page, op = {}) => B.abrir(page, 'biomonitor-equipamentos', {
  fontes: { vw_biomonitor_equipamentos_status: 'equip', biomonitor_equipamentos: 'equip', vw_biomonitor_cautelas_detalhe: 'cautelas', vw_biomonitor_ocorrencias_equipamento: 'problemas', grupos_biomonitor: 'grupos' },
  rpc: (T, achar, eu) => ({
    biomonitor_validar_cautela: a => { Object.assign(achar('cautelas', a.p_cautela_id), { validado_por: eu, validado_em: new Date().toISOString(), data_prevista_devolucao: a.p_nova_data_prevista }) },
    biomonitor_devolver_equipamentos: a => {
      const c = achar('cautelas', a.p_cautela_id)
      c.itens.filter(i => a.p_equipamento_ids.includes(i.equipamento_id)).forEach(i => { i.devolvido_em = new Date().toISOString(); const e = achar('equip', i.equipamento_id); Object.assign(e, { status: e.status === 'em_cautela' ? 'disponivel' : e.status, com_monitor: null, cautela_aberta_id: null }) })
      c.status = c.itens.every(i => i.devolvido_em) ? 'devolvida' : 'parcial'
    },
    biomonitor_tratar_ocorrencia_equipamento: a => { const p = achar('problemas', a.p_ocorrencia_id); Object.assign(p, { status: a.p_novo_status, validado_em: new Date().toISOString() }); if (a.p_novo_status_equipamento) achar('equip', p.equipamento_id).status = a.p_novo_status_equipamento },
  }), ...op, tab: { ...patrimonio(), ...op.tab } })

// ── Ninhos ──
const ninho = (n, x = {}) => ({ id: 'n' + n, uuid_cliente: 'uu' + n, numero_ninho: `PT-TR-2026-00${n}`, numero_atual: `PT-TR-2026-00${n}`, praia_id: 'pr1', praia_nome: 'Praia Teste', praia_atual_id: 'pr1', praia_atual_nome: 'Praia Teste',
  especie: 'tracaja', status: 'encontrado', status_validacao: 'pendente', motivo_rejeicao: null, data_encontro: dia(-90 + n), hora_desova: '06:30:00', criado_em: em(-90 + n), qtd_ovos: 21, contagem_ovos_metodo: 'contado', qtd_ovos_estimado_original: null,
  ovos_integros: 20, ovos_descartados: 1, ovos_perdidos_total: 0, ovos_viaveis: 20, descartados_predacao: 0, descartados_natural: 1, descartados_humana: 0, data_nascimento: null, filhotes_vivos: null, filhotes_mortos: null, ovos_nao_nascidos: null, predacao: null,
  lat: -9.12345, lng: -68.54321, localizacao_estimada: false, precisao_gps_m: 4, dist_rio_m: 32, dist_rio_metodo: 'tracker', temperatura_c: 29.5, umidade_pct: 8, profundidade_cm: 18, alerta_campo: null, observacoes: null, foto_urls: [foto('n' + n + 'a'), foto('n' + n + 'b')],
  monitor_id: 'm1', monitor_nome: 'Monitora Um', grupo_id: 'g1', grupo_nome: 'Grupo Modelo', uc_nome: 'UC de Teste', temporada_id: 't26', temporada_nome: 'Temporada 2026/2027', temporada_ano: 2026, temporada_atual: true, ...x })
function praias() {
  const bercario = { praia_atual_id: 'pr3', praia_atual_nome: 'Praia Berçário', status: 'transferido' }
  return {
    ninhos: [ninho(1, { ...bercario, numero_atual: 'PB-TR-2026-014' }), ninho(2, { observacoes: 'Ninho perto da <b>raiz</b>.' }), ninho(3, { especie: 'tartaruga', numero_ninho: 'PT-TA-2026-003', qtd_ovos: 96, ovos_integros: 90, ovos_descartados: 6, ovos_viaveis: 90, descartados_natural: 6, contagem_ovos_metodo: 'estimado', monitor_id: 'm2', monitor_nome: 'Monitor Dois', praia_id: 'pr2', praia_nome: 'Praia Dois', praia_atual_nome: 'Praia Dois' }),
      ninho(4, { status_validacao: 'em_correcao', motivo_rejeicao: 'Confira a quantidade de ovos.' }), ninho(5, { status_validacao: 'rejeitado', motivo_rejeicao: 'Registro de teste.', foto_urls: [] }),
      ninho(6, { ...bercario, status: 'soltado', status_validacao: 'validado', data_nascimento: dia(-20), filhotes_vivos: 15, filhotes_mortos: 1, ovos_nao_nascidos: 9 }),
      ninho(7, { status: 'encerrado', status_validacao: 'validado', lat: null, lng: null, foto_urls: [] }), ninho(8, { status_validacao: 'validado', localizacao_estimada: true }),
      ninho(9, { status_validacao: 'validado', numero_ninho: 'PT-TR-2025-009', temporada_id: 't25', temporada_nome: 'Temporada 2025/2026', temporada_atual: false, data_encontro: '2025-08-02' })],
    alertas: [{ id: 'a1', ninho_id: 'n2', parametro: 'temperatura', faixa: 'alta', severidade: 'alta', titulo: 'Areia quente demais', providencia: 'Fazer sombra e medir de novo em dois dias.', status: 'aberto' }],
    transf: [{ ninho_id: 'n1', data_transferencia: dia(-85), hora_transferencia: '08:10:00', praia_destino_nome: 'Praia Berçário', numero_atual: 'PB-TR-2026-014', local_destino: null, foto_urls: [foto('t1')] }],
    visitas: [{ ninho_id: 'n1', data_visita: dia(-60), hora_visita: '09:00:00', status_ninho: 'parcial_predado', temperatura_substrato_c: 30, temperatura_ar_c: 33, umidade: 'seca', predacao_incubacao: 'por_animais', ovos_predados_n: 3, ovos_perdidos_alagamento: 0, ovos_perdidos_erosao: 0, ovos_perdidos_humana: 0, sinal_alagamento: false, intervencao: 'Tela de proteção', observacoes: 'Pegadas em volta.', causa_destruicao: null, foto_urls: [] }],
    lotes: [], solturas: [], praias: [{ id: 'pr1', nome: 'Praia Teste', codigo: 'PT', ativa: true, experimental: false }, { id: 'pr2', nome: 'Praia Dois', codigo: 'PD', ativa: true, experimental: false }, { id: 'pr3', nome: 'Praia Berçário', codigo: 'PB', ativa: true, experimental: true }],
    perms: [],
    contas: [{ ninho_id: 'n6', sem_destino: -5, a_conferir: true }],   // postura 20, contados 25 (o ninho 6 abaixo)
    hist: [{ ninho_id: 'n4', status_de: 'pendente', status_para: 'em_correcao', motivo: 'Confira a quantidade de ovos.', numero_de: null, numero_para: null, usuario_nome: 'Pessoa de Teste', perfil: 'gestor', em: em(-3) }],
  }
}
const ninhos = (page, op = {}) => B.abrir(page, 'biomonitor-validacao', {
  fontes: { vw_ninhos_validacao: 'ninhos', ninhos_quelonios: 'ninhos', vw_alertas_quelonios: 'alertas', vw_transferencias_praia: 'transf', visitas_ninho: 'visitas', lotes_bercario: 'lotes', solturas_filhotes: 'solturas', praias_monitoramento: 'praias', ninhos_validacao_historico: 'hist', vw_ninho_eclosao: 'contas', minhas_permissoes: 'perms' },
  rpc: (T, achar) => ({
    biomonitor_corrigir_nascimento: a => {
      const n = achar('ninhos', a.p_ninho_id), antes = [n.qtd_ovos, n.filhotes_vivos, n.filhotes_mortos, n.ovos_nao_nascidos]
      Object.assign(n, { data_nascimento: a.p_data, ovos_viaveis: n.ovos_viaveis + a.p_postura - n.qtd_ovos, qtd_ovos: a.p_postura, filhotes_vivos: a.p_vivos, filhotes_mortos: a.p_mortos, ovos_nao_nascidos: a.p_nao_nascidos })
      const depois = [n.qtd_ovos, n.filhotes_vivos, n.filhotes_mortos, n.ovos_nao_nascidos], dif = n.ovos_viaveis - a.p_vivos - a.p_mortos - a.p_nao_nascidos
      const mudancas = Object.fromEntries(['postura', 'vivos', 'mortos', 'nao_nascidos'].map((k, i) => [k, [antes[i], depois[i]]]).filter(([, v]) => v[0] !== v[1]))
      T.contas = dif ? [{ ninho_id: n.id, sem_destino: dif, a_conferir: false }] : []
      T.hist.push({ ninho_id: n.id, status_de: 'validado', status_para: 'validado', motivo: a.p_motivo, mudancas, usuario_nome: 'Pessoa de Teste', perfil: 'gestor', em: new Date().toISOString() })
      return { mudancas, sem_destino: dif, conferir_bercario: false }
    },
    biomonitor_corrigir_localizacao_ninho: a => {
      const n = achar('ninhos', a.p_ninho_id), trocou = n.praia_id !== a.p_praia_id, p = achar('praias', a.p_praia_id)
      Object.assign(n, { praia_id: p.id, praia_nome: p.nome, praia_atual_nome: p.nome, ...(a.p_lat != null ? { lat: a.p_lat, lng: a.p_lng, localizacao_estimada: false } : {}), ...(trocou ? { numero_ninho: p.codigo + '-TR-2026-030' } : {}) })
      return n.numero_ninho
    },
  }), ...op, tab: { ...praias(), ...op.tab } })

// ── Registros das brigadas ──
const quadrado = (lng, lat, d) => ({ type: 'Polygon', coordinates: [[[lng, lat], [lng + d, lat], [lng + d, lat + d], [lng, lat + d], [lng, lat]]] })
const registro = (n, x = {}) => ({ id: 'r' + n, codigo_ocorrencia: `BRG-2026-000${n}`, natureza: 'combate', atividade: 'fogo', equipe: 'Equipe A', duracao_horas: 2.5, hora_inicio: '13:00:00', hora_fim: '15:30:00', origem_acionamento: 'ronda_brigada', status_validacao: 'aguardando',
  motivo_rejeicao: null, historico: [], fotos_urls: [foto('r' + n + 'a'), foto('r' + n + 'b')], data_hora_evento: em(-n), criado_em: em(-n), validado_em: null, descricao: 'Fogo em capim perto do ramal.', area_estimada_ha: 3, area_metodo: 'perimetro', area_medida_ha: 2.8, area_validada_ha: null,
  pessoas_alcancadas: null, precisao_gps_m: 6, alerta_cigma: false, integrada_cbmac: true, ocorrencia_id: null, lista_presenca_url: null, uc_id: 'u1', uc_nome: 'UC de Teste', brigada_id: 'b1', brigada_nome: 'Brigada Modelo', brigadista_nome: 'Brigadista Um', regional: 'purus', municipio: 'Cidade Teste',
  lat: -9.5, lng: -69.5, validado_por_nome: null, n_fauna: 0, n_fauna_pendente: 0, ...x })
const animal = (id, r, x = {}) => ({ id, registro_campo_id: r, classe: 'mamifero', quantidade: 1, condicao: 'ferido', tipo_evento: 'resgate', causa_aparente: 'incendio', destinacao: 'encaminhado_cetas', faixa_etaria: 'adulto', sexo: 'indeterminado', nome_popular: 'Preguiça', nome_cientifico: null, identificacao_confirmada: false, ameacada: false, especie_id: null, observacoes: null, fotos_urls: [foto(id)], especie: null, ...x })
function brigadas() {
  const monit = { natureza: 'monitoramento', atividade: 'outro', brigada_id: 'b2', brigada_nome: 'Brigada Dois', integrada_cbmac: false, area_estimada_ha: null, area_medida_ha: null, descricao: null }
  return {
    registros: [registro(3, { n_fauna: 1, n_fauna_pendente: 1 }), registro(2, monit), registro(1, { ...monit, uc_id: null, uc_nome: null, lat: null, lng: null, fotos_urls: [] }),
      registro(4, { motivo_rejeicao: 'Marque o lugar certo no mapa.', historico: [{ data: '2026-12-13T09:00:00', acao: 'requer_correcao', usuario_nome: 'Pessoa de Teste', perfil: 'gestor', obs: 'Marque o lugar certo no mapa.' }, { em: em(-1), acao: 'correcao_enviada', usuario_nome: 'Brigadista Um', campos: ['localização'] }] }),
      registro(5, { status_validacao: 'requer_correcao', motivo_rejeicao: 'Faltou a foto da área.' }), registro(6, { status_validacao: 'validado', validado_em: em(-2), validado_por_nome: 'Pessoa de Teste', n_fauna: 1, n_fauna_pendente: 1 }),
      registro(7, { status_validacao: 'validado', validado_em: em(-5), validado_por_nome: 'Pessoa de Teste', natureza: 'prevencao', atividade: 'educacao_ambiental', lista_presenca_url: foto('lista'), pessoas_alcancadas: 12, integrada_cbmac: false }),
      registro(8, { status_validacao: 'validado', validado_em: em(-6), validado_por_nome: 'Pessoa de Teste', ocorrencia_id: 'oc1' }), registro(9, { status_validacao: 'rejeitado', motivo_rejeicao: 'Registro de teste.', validado_em: em(-200), criado_em: em(-210) })],
    fauna: [animal('f1', 'r3'), animal('f2', 'r6', { nome_popular: 'Jiboia', classe: 'reptil', condicao: 'integro' })],
    gente: [{ id: 'g1', registro_campo_id: 'r7', nome: 'Participante Um', cpf: '00000000000', data_nascimento: '1990-01-01', sexo: 'feminino' }],
    especies: [{ id: 'e1', nome_cientifico: 'Bradypus variegatus', nomes_populares: ['Preguiça-comum'], classe: 'mamifero', ameacada: false, ativo: true }, { id: 'e2', nome_cientifico: 'Boa constrictor', nomes_populares: ['Jiboia'], classe: 'reptil', ameacada: false, ativo: true }],
    areas: [{ id: 'ar1', registro_id: 'r3', geom: quadrado(-69.51, -9.51, .006), area_ha: 43.5, descricao: 'Margem do igarapé', metodo: 'manual', criado_por_nome: 'Pessoa de Teste' }],
    perimetros: [{ id: 'r3', g: quadrado(-69.502, -9.502, .003) }],
    atividades: [{ id: 'a1', slug: 'fogo', label: 'Combate a fogo', ativo: true }, { id: 'a2', slug: 'ronda_a_noite', label: 'Ronda à noite', ativo: false }],
  }
}
const campo = (page, op = {}) => B.abrir(page, 'validacao-campo', {
  fontes: { vw_registros_validacao: 'registros', registro_fauna: 'fauna', registro_participantes: 'gente', especies_fauna: 'especies', atividades_campo_catalogo: 'atividades' },
  rpc: (T, achar) => ({
    registro_geojson: a => { const r = achar('registros', a.p_id), p = achar('perimetros', a.p_id); return { ponto: r.lat == null ? null : { type: 'Point', coordinates: [r.lng, r.lat] }, perimetro: p.g || null, perimetro_validado: p.v || null, area_estimada_ha: r.area_estimada_ha, area_medida_ha: r.area_medida_ha, area_validada_ha: r.area_validada_ha } },
    focos_proximos_registro: a => a.p_registro_id === 'r3' ? { total: 2, focos: [{ lat: -9.501, lon: -69.503, fonte: 'FIRMS', data: '2026-12-13', dist_m: 340 }, { lat: -9.498, lon: -69.499, fonte: 'FIRMS', data: '2026-12-14', dist_m: 250 }] } : { total: 0, focos: [] },
    listar_areas_evitadas: a => T.areas.filter(x => x.registro_id === a.p_registro_id),
    impacto_fauna_evitado: a => ({ observado: { total_individuos: T.fauna.filter(f => f.registro_campo_id === a.p_registro_id).length, n_especies: 1, n_ameacadas: 0, n_resgatados: 1 }, estimado: { total_min: a.p_area_ha ? 100 : 0, total_max: a.p_area_ha ? 260 : 0, por_grupo: [{ grupo: 'ave', ind_min: 100, ind_max: 260 }], fonte: 'Densidade de referência' } }),
    validar_registro_campo: a => { const r = achar('registros', a.p_id); Object.assign(r, { status_validacao: a.p_status, validado_em: new Date().toISOString(), motivo_rejeicao: a.p_status === 'validado' ? r.motivo_rejeicao : a.p_motivo }) },
    promover_registro_a_ocorrencia: a => { achar('registros', a.p_rc_id).ocorrencia_id = 'oc9' },
    sugerir_area_evitada: () => ({ geom: { type: 'Polygon', coordinates: [[[-69.52, -9.52], [-69.49, -9.52], [-69.49, -9.49], [-69.52, -9.49], [-69.52, -9.52]]] }, area_ha: 1090, raio_m: 800, memoria: { usou_vento: false, usou_relevo: false, usou_hidro: false, usou_combustivel: false } }),
    salvar_area_evitada: a => { const x = a.p_id && T.areas.find(y => y.id === a.p_id), d = { geom: a.p_geom, descricao: a.p_descricao, metodo: a.p_metodo, area_ha: 12 }; if (x) Object.assign(x, d); else T.areas.push({ id: 'ar' + (T.areas.length + 1), registro_id: a.p_registro_id, criado_por_nome: 'Pessoa de Teste', ...d }) },
    excluir_area_evitada: a => { T.areas = T.areas.filter(x => x.id !== a.p_id) },
  }), ...op, tab: { ...brigadas(), ...op.tab } })

module.exports = { ...B, equipamento, cautela, problema, patrimonio, equipamentos, ninho, praias, ninhos, registro, animal, brigadas, campo }
