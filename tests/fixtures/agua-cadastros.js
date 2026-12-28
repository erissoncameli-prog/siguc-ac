// Pontos e Laboratórios da Água e Plataformas de Coleta com banco falso com memória (tests/fixtures/banco-falso.js). Tudo inventado.
const B = require('./banco-falso.js')
const { dia, em } = B

const ponto = (id, nome, mais = {}) => ({ id, nome, codigo_ana: '1' + String(id.charCodeAt(1)).padStart(7, '0'), codigos_alias: [], municipio: nome, rio: 'Rio Acre', bacia: 'UGRH Acre-Iquiri', geom: { type: 'Point', coordinates: [-67.8, -9.97] }, altitude_m: 130, uc_id: null,
  classe_enquadramento: 'classe_2', coordenada_conferida: false, coordenada_observacao: 'Veio da planilha.', ativo: true, observacoes: null, ...mais })
const gabarito = (id, versao, mais = {}) => ({ id, laboratorio_id: 'l1', versao, ativo: true, ancora_texto: 'LAB UM', campos_identidade: { data_coleta: { top: .1, left: .6, width: .3, height: .02 }, procedencia: { top: .13, left: .1, width: .5, height: .02 } },
  campos: { dbo: { top: .3, left: .7, width: .16, height: .02, casas_decimais: 2 }, cloreto: { top: .33, left: .7, width: .16, height: .02, casas_decimais: 1 } }, ...mais })
const coleta = (id, ponto_id, dias, mais = {}) => ({ id, ponto_id, laboratorio_id: 'l1', equipamento_id: null, ponto_nome: 'Ponto ' + ponto_id, ponto_rio: 'Rio Acre', codigo_ana: '1', data_coleta: dia(dias), hora_coleta: '08:30:00', campanha_nome: 'dez/2026', iqa: 62.4, iqa_faixa: 'Boa', status: 'completo', codigo_amostra: 'COL-2026-00' + id, coletor_nome: 'Pessoa Um', ponto_lat: -9.97, ponto_lng: -67.8, ...mais })

function pontos(page, { nivel = 'editar', mudar = () => {}, ...o } = {}) {
  const tab = {
    pontos: [ponto('p1', 'Cidade A'), ponto('p2', 'Cidade B', { coordenada_conferida: true, codigos_alias: ['99999999'] }), ponto('p3', 'Cidade C', { ativo: false }), ponto('p4', 'Cidade D', { rio: 'Rio Juruá', bacia: null, classe_enquadramento: 'classe_1' })],
    labs: [{ id: 'l1', nome: 'Laboratório Um', cnpj: '11222333000144', responsavel_tecnico: 'Pessoa Dois', registro_conselho: 'CRQ 0', acreditacao: null, email: 'lab@exemplo.invalid', telefone: null, observacoes: null, ativo: true }, { id: 'l2', nome: 'Laboratório Dois', cnpj: null, ativo: true }],
    sondas: [{ id: 's1', nome: 'Sonda 1', marca: 'Marca', modelo: 'M1', numero_serie: 'S-1', data_aquisicao: '2024-02-01', status: 'ativo', observacoes: null }, { id: 's2', nome: 'Sonda 2', marca: null, modelo: null, numero_serie: null, status: 'baixado' }],
    gabaritos: [gabarito('g1', 1)], coletas: [coleta('1', 'p1', -3, { equipamento_id: 's1' }), coleta('2', 'p1', -90, { iqa: null, iqa_faixa: null, status: 'aguardando_lab' }), coleta('3', 'p2', -5)],
    ucs: [{ id: 'uc1', nome: 'UC de Teste' }], limites: [{ classe: 'classe_2' }],
    reservados: [{ codigo: 'COL-2026-0900', reservado_por_nome: 'Pessoa Um', reservado_em: em(-40), expira_em: em(20), dias_desde_reserva: 40 }],
    guias: [{ usuario_id: 'u1', nome: 'Pessoa Um', guia: 'primeiros-passos', concluido_em: em(-4) }, { usuario_id: 'u1', nome: 'Pessoa Um', guia: 'fazer-uma-coleta', concluido_em: em(-2) }],
    nivel: [{ id: 'n', v: nivel }],
  }
  mudar(tab)
  return B.abrir(page, 'agua-pontos', { ...o, tab,
    fontes: { agua_pontos_coleta: 'pontos', agua_laboratorios: 'labs', agua_equipamentos: 'sondas', agua_laudo_templates: 'gabaritos', vw_agua_coletas_detalhe: 'coletas', unidades_conservacao: 'ucs', agua_limites_conama: 'limites' },
    rpc: (T, achar) => {
      const muda = l => a => { const { geom, ...x } = a.p_campos, d = achar(l, a.p_id); Object.assign(d, x); if (geom) { const m = /POINT\((\S+) (\S+)\)/.exec(geom); d.geom = { type: 'Point', coordinates: [+m[1], +m[2]] } } return null }
      return { nivel_efetivo: () => T.nivel[0].v, agua_atualizar_ponto: muda('pontos'), agua_atualizar_laboratorio: muda('labs'), agua_atualizar_equipamento: muda('sondas'), agua_atualizar_laudo_template: muda('gabaritos'),
        agua_codigos_reservados_pendentes: () => T.reservados, capacitacao_relatorio: () => T.guias }
    } })
}

// ── Plataformas de Coleta ──
const estacao = (id, nome, mais = {}) => ({ id, nome, codigo_ana: '1360000' + id.slice(1), codigo_operadora: null, tipo: 'fluviopluviometrica', situacao: 'operante', telemetrica: true, operadora: 'ANA', rio: 'Rio Acre', bacia: 'Purus', municipio: 'Cidade A', lat: -9.97, lng: -67.81,
  cota_atencao_cm: 1200, cota_alerta_cm: 1370, cota_inundacao_cm: 1420, cota_estiagem_alerta_cm: 250, cota_estiagem_alerta_maximo_cm: 200, link_fonte: null, observacoes: null, ativo: true,
  ultima_leitura: em(0, -2), ultima_origem: 'telemetria', nivel_atual_cm: 640, vazao_atual_m3s: null, variacao_24h_cm: -25, chuva_24h: 0, chuva_7d: 18, situacao_cota: 'normal', ...mais })
const semLeitura = { ultima_leitura: null, ultima_origem: null, nivel_atual_cm: null, variacao_24h_cm: null, chuva_24h: null, chuva_7d: null, situacao_cota: null }
const semCota = { cota_atencao_cm: null, cota_alerta_cm: null, cota_inundacao_cm: null, situacao_cota: null }
const rios = () => ({
  estacoes: [estacao('e1', 'Ponte Metálica', { nivel_atual_cm: 1395, variacao_24h_cm: 295, chuva_24h: 50.5, situacao_cota: 'alerta' }), estacao('e2', 'Régua do Iaco', { rio: 'Rio Iaco' }), estacao('e3', 'Cidade C', { ...semCota, rio: 'Rio Juruá', bacia: 'Juruá', cota_estiagem_alerta_cm: null, cota_estiagem_alerta_maximo_cm: null }),
    estacao('e4', 'Xapuri, régua', { ...semLeitura, ...semCota, lat: null, lng: null, rio: null }), estacao('e5', 'Parada há dias', { ultima_leitura: em(-5), situacao_cota: 'alerta' }), estacao('e6', 'Desligada', { ativo: false, ...semLeitura })],
  medicoes: Array.from({ length: 60 }, (_, i) => ({ id: 'm' + i, estacao_id: 'e1', data_hora: em(-20 + i / 3), nivel_cm: 1100 + i * 5, chuva_mm: i % 4 ? 0 : 12.5, vazao_m3s: null, origem: 'telemetria' })),
  dia: [{ rio: 'Rio Acre', bacia: 'Purus', n_estacoes: 1, nivel_medio_cm: 1290, nivel_max_cm: 1395, variacao_cm: 215, chuva_total_mm: 50.5, chuva_max_mm: 50.5, estacoes_em_cota: 1, pior_situacao: 'alerta', detalhe: [{ estacao_id: 'e1', nome: 'Ponte Metálica', situacao: 'alerta' }] },
    { rio: 'Rio Juruá', bacia: 'Juruá', n_estacoes: 1, nivel_medio_cm: 640, nivel_max_cm: 650, variacao_cm: -25, chuva_total_mm: 0, chuva_max_mm: 0, estacoes_em_cota: 0, pior_situacao: null, detalhe: [{ estacao_id: 'e3', nome: 'Cidade C', situacao: null }] }],
})
function estacoes(page, { nivel = 'editar', mudar = () => {}, ...o } = {}) {
  const tab = { ...rios(), nivel: [{ id: 'n', v: nivel }] }
  mudar(tab)
  return B.abrir(page, 'rh-estacoes', { ...o, tab, fontes: { vw_rh_estacoes_detalhe: 'estacoes', rh_estacoes: 'estacoes', rh_medicoes: 'medicoes' },
    rpc: T => ({ nivel_efetivo: () => T.nivel[0].v, rh_relatorio_diario: () => T.dia, rh_registrar_medicoes: a => a.p_medicoes.length, gerar_protocolo_relatorio: () => 'P-1' }) })
}
module.exports = { ...B, pontos, ponto, gabarito, coleta, estacoes, estacao, rios }
