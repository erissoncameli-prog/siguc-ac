// Pontos e Laboratórios da Água com banco falso com memória (tests/fixtures/banco-falso.js). Tudo inventado.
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
module.exports = { ...B, pontos, ponto, gabarito, coleta }
