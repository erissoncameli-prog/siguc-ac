// Banco falso das telas de mesa da Frota: guarda o que a tela grava, para o teste conferir. Dados inventados.
// Uso: const F = require('./fixtures/frota-mesa.js'); await F.abrir(page, 'frota-viagens', { viagens: [F.viagem('a', {...})] })
const path = require('node:path')
const fs = require('node:fs')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const EU = '00000000-0000-4000-8000-000000000001'
const AGORA = '2026-12-16T10:00:00-05:00'   // quarta-feira, hora do Acre
const em = (dias, hora = 0) => new Date(Date.parse(AGORA) + dias * 864e5 + hora * 36e5).toISOString()
const dia = dias => em(dias).slice(0, 10)

const VEICULOS = [
  { id: 'v1', placa: 'TST1A01', modelo: 'Caminhonete Azul', tipo: 'caminhonete', status: 'disponivel', capacidade_passageiros: 4, medidor: 'hodometro', hodometro_km: 45200, dedicado_setor: false, ativo: true, setor: { sigla: 'DEP', nome: 'Departamento' } },
  { id: 'v2', placa: 'TST2B02', modelo: 'Caminhonete Verde', tipo: 'caminhonete', status: 'disponivel', capacidade_passageiros: 4, medidor: 'hodometro', hodometro_km: 80100, dedicado_setor: false, ativo: true, setor: null },
  { id: 'v3', placa: 'TST3C03', modelo: 'Carro Branco', tipo: 'carro', status: 'disponivel', capacidade_passageiros: 4, medidor: 'hodometro', hodometro_km: 12000, dedicado_setor: true, ativo: true, setor: { sigla: 'GAB', nome: 'Gabinete' } },
  { id: 'v4', placa: 'BARCO01', modelo: 'Voadeira', tipo: 'embarcacao', status: 'em_manutencao', capacidade_passageiros: 6, medidor: 'horimetro', horimetro_horas: 310, dedicado_setor: false, ativo: true, setor: null },
]
const MOTORISTAS = [
  { id: 'm1', nome: 'Motorista Um', cnh_validade: '2028-01-01', status: 'ativo', ativo: true },
  { id: 'm2', nome: 'Motorista Dois', cnh_validade: '2028-01-01', status: 'ativo', ativo: true },
  { id: 'm3', nome: 'Motorista Vencido', cnh_validade: '2025-01-01', status: 'ativo', ativo: true },
]
const FONTE = { tipo: 'orcamentaria', codigo: 'F-1', descricao: 'Fonte de teste' }
const CONTRATOS = [{ id: 'c1', numero: 'CT-01', fornecedor: 'Posto Modelo', ativo: true, frota_fontes_recurso: FONTE }, { id: 'c2', numero: 'CT-02', fornecedor: 'Posto Central', ativo: true, frota_fontes_recurso: { tipo: 'nao_orcamentaria', codigo: 'F-2', descricao: 'Projeto de teste' } }]
const doVeiculo = id => { const v = VEICULOS.find(x => x.id === id) || {}; return { veiculo_id: id || null, placa: v.placa, modelo: v.modelo, medidor: v.medidor, veiculo_placa: v.placa, veiculo_modelo: v.modelo, veiculo_tipo: v.tipo, veiculo_medidor: v.medidor, veiculo_dedicado: v.dedicado_setor } }
const doMotorista = id => { const m = MOTORISTAS.find(x => x.id === id); return { motorista_id: id || null, motorista_nome: m ? m.nome : null, motorista_telefone: m ? '(68) 90000-000' + id.slice(1) : null } }

const viagem = (id, x = {}) => ({ id, solicitante_id: 'p2', solicitante_nome: 'Pessoa Dois', solicitante_telefone: '(68) 90000-0009', setor_sigla: 'DEP', setor_nome: 'Departamento', setor_solicitante_id: 's1',
  destino: 'Sede da UC ' + id, finalidade: 'Vistoria de teste', cidade_origem: 'Rio Branco', cidade_destino: 'Xapuri', intermunicipal: true, passageiros: 2, passageiros_lista: [], data_saida_prevista: em(3), data_retorno_prevista: em(4), status: 'solicitada', criado_em: em(-1),
  ...x, ...doVeiculo(x.veiculo_id), ...doMotorista(x.motorista_id) })
const abastecimento = (id, x = {}) => { const a = { id, codigo: 'ABAST-2026-' + id, data_hora: em(-1), litros: 40, preco_litro: 6.5, valor_total: 260, status: 'pendente', tanque_cheio: true, posto_nome: 'Posto Modelo', medida_no_abastecimento: 45000, combustivel: 'diesel',
  foto_cupom_url: 'http://supabase.falso/storage/v1/object/public/frota-abastecimentos/' + id + '/cupom.jpg', foto_hodometro_url: 'http://supabase.falso/storage/v1/object/public/frota-abastecimentos/' + id + '/hodometro.jpg', motorista_id: 'm1', veiculo_id: 'v1', ...x }
  return { ...a, ...doVeiculo(a.veiculo_id), ...doMotorista(a.motorista_id), litros_final: a.litros_ajustado ?? a.litros, valor_final: a.valor_ajustado ?? a.valor_total } }
const comunicado = (id, x = {}) => ({ id, status: 'pendente', descricao: 'Barulho na suspensão dianteira.', criado_em: em(-1), fotos_urls: [], ...x, ...doVeiculo(x.veiculo_id || 'v1'), ...doMotorista(x.motorista_id || 'm1') })
const ordem = (id, x = {}) => ({ id, codigo: 'OS-2026-' + id, tipo: 'corretiva', descricao: 'Trocar pastilhas', oficina: 'Oficina Modelo', status: 'aberta', data_abertura: dia(-5), data_conclusao: null, custo_mao_obra: 200, custo_pecas: 150, custo_total: 350, criado_em: em(-5), ...x, ...doVeiculo(x.veiculo_id || 'v2') })
const plano = (id, x = {}) => ({ id, item: 'Troca de óleo', intervalo_km: 10000, intervalo_meses: 6, ultima_execucao_km: 40000, ultima_execucao_data: dia(-60), ativo: true, restante_uso: 4800, restante_dias: 120, uso_atual: 45200, ...x, ...doVeiculo(x.veiculo_id || 'v1') })
const aviso = (id, subtipo, x = {}) => ({ id, tipo: 'frota', status: 'enviada', titulo: 'Aviso ' + id, mensagem: 'Texto do aviso ' + id, destinatario_id: EU, criado_em: em(-1), ...x, meta: { subtipo, ...x.meta } })

async function abrir(page, tela, { viagens = [], abastecimentos = [], comunicados = [], ordens = [], planos = [], itens = [], avisos = [], veiculos = VEICULOS, contratos = CONTRATOS, gps = { id: 1, captura_viagens: true, captura_abastecimento: true, atualizado_em: em(-20) },
  nivel = 'editar', sugestao = [], escala = [], livres = null, erros = {}, falha = {}, tema = 'claro', largura = 1366, altura = 860, busca = '' } = {}) {
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.setFixedTime(new Date(AGORA))
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (/foto-falsa/.test(u.href)) return r.fulfill({ path: path.join(__dirname, 'agua-teste.jpg'), contentType: 'image/jpeg' })
    return u.origin === new URL(BASE).origin ? r.continue() : r.abort()
  })
  await page.addInitScript({ path: path.join(__dirname, 'supabase-falso.js') })
  await page.addInitScript(({ tab, nivel, sugestao, escala, livres, erros, falha, tema, EU }) => {
    if (!localStorage.getItem('siguc_tema')) localStorage.setItem('siguc_tema', tema)
    // o mesmo banco para a página e para a aba embutida (iframe)
    let topo = window
    try { if (window.parent !== window && window.parent.__TAB) topo = window.parent } catch (_) { /* fora */ }
    const T = window.__TAB = topo.__TAB || tab, R = window.__RPC = topo.__RPC || []
    window.__FALHA = topo.__FALHA || falha
    const copia = x => x === undefined ? null : JSON.parse(JSON.stringify(x))
    const FONTES = { vw_frota_viagens_detalhe: 'viagens', vw_frota_abastecimentos_detalhe: 'abastecimentos', vw_frota_comunicados_manutencao: 'comunicados', frota_comunicados_manutencao: 'comunicados', vw_frota_os_detalhe: 'ordens', frota_ordens_servico: 'ordens',
      vw_frota_manutencoes_pendentes: 'planos', frota_planos_manutencao: 'planos', frota_os_itens: 'itens', notificacoes: 'avisos', frota_veiculos: 'veiculos', frota_motoristas: 'motoristas', frota_contratos_combustivel: 'contratos', frota_config_gps: 'gps', frota_sugestoes: 'sugestoes',
      vw_frota_viagens_vencidas: 'vencidas', unidades_organizacionais: 'setores', unidades_conservacao: 'ucs' }
    const consulta = nome => {
      const chave = FONTES[nome], filtros = []
      let muda = null, um = false, faixa = null, devolve = false
      const casa = l => l.filter(d => filtros.every(f => f(d)))
      const rodar = () => {
        if (window.__FALHA[nome]) return { data: null, error: { message: window.__FALHA[nome] } }
        const base = T[chave] || (T[chave] = [])
        if (muda) {
          if (window.__FALHA[nome + '.' + muda.tipo]) return { data: null, error: { message: window.__FALHA[nome + '.' + muda.tipo] } }
          R.push({ fn: nome + '.' + muda.tipo, args: copia(muda.v) })
          let saida = []
          if (muda.tipo === 'insert') saida = [].concat(muda.v).map(v => { const x = { id: 'novo' + (base.length + 1), ...v }; const ve = T.veiculos.find(a => a.id === x.veiculo_id); if (ve) Object.assign(x, { placa: ve.placa, modelo: ve.modelo, medidor: ve.medidor }); if (chave === 'ordens') Object.assign(x, { codigo: 'OS-2026-0099', custo_total: v.custo_mao_obra || 0, custo_pecas: 0 }); base.push(x); return x })
          else if (muda.tipo === 'update') { saida = casa(base); saida.forEach(x => Object.assign(x, muda.v)) }
          else { saida = casa(base); T[chave] = base.filter(x => !saida.includes(x)) }
          return { data: devolve ? (um ? copia(saida[0]) || null : copia(saida)) : null, error: null }
        }
        let d = casa(base)
        if (nome === 'vw_frota_manutencoes_pendentes') d = d.filter(x => x.ativo !== false)
        if (faixa) d = d.slice(faixa[0], faixa[1] + 1)
        return { data: um ? copia(d[0]) || null : copia(d), error: null }
      }
      const q = new Proxy({}, { get(_, k) {
        if (k === 'then') return (ok, er) => Promise.resolve(rodar()).then(ok, er)
        if (k === 'eq') return (c, v) => { filtros.push(d => d[c] === undefined ? c !== 'id' : d[c] === v); return q }
        if (k === 'neq') return (c, v) => { filtros.push(d => d[c] !== v); return q }
        if (k === 'gte') return (c, v) => { filtros.push(d => d[c] >= v); return q }
        if (k === 'lte') return (c, v) => { filtros.push(d => d[c] <= v); return q }
        if (k === 'range') return (a, b) => { faixa = [a, b]; return q }
        if (k === 'single' || k === 'maybeSingle') return () => { um = true; return q }
        if (k === 'select') return () => { devolve = true; return q }
        if (['insert', 'update', 'delete'].includes(k)) return v => { muda = { tipo: k, v }; return q }
        return () => q
      } })
      return chave ? q : null
    }
    const achar = (l, id) => T[l].find(x => x.id === id) || {}
    const RPC = {
      nivel_efetivo: () => nivel,
      frota_validar_abastecimento: a => { const x = achar('abastecimentos', a.p_id), c = achar('contratos', a.p_contrato_id); Object.assign(x, { status: 'validado', contrato_id: c.id, contrato_numero: c.numero, contrato_fornecedor: c.fornecedor, fonte_tipo: c.frota_fontes_recurso.tipo, fonte_codigo: c.frota_fontes_recurso.codigo, fonte_descricao: c.frota_fontes_recurso.descricao,
        litros_ajustado: a.p_litros_ajust, valor_ajustado: a.p_valor_ajust, litros_final: a.p_litros_ajust ?? x.litros, valor_final: a.p_valor_ajust ?? x.valor_total, validado_em: new Date().toISOString() }) },
      frota_rejeitar_abastecimento: a => { Object.assign(achar('abastecimentos', a.p_id), { status: 'rejeitado', motivo_rejeicao: a.p_motivo }) },
      frota_recusar_viagem: a => { Object.assign(achar('viagens', a.p_viagem_id), { status: 'recusada', motivo_recusa: a.p_motivo }) },
      frota_cancelar_viagem: a => { Object.assign(achar('viagens', a.p_viagem_id), { status: 'cancelada', motivo_cancelamento: a.p_motivo }) },
      frota_aprovar_viagem: a => { const v = achar('veiculos', a.p_veiculo_id), m = achar('motoristas', a.p_motorista_id); Object.assign(achar('viagens', a.p_viagem_id), { status: 'aprovada', aprovado_em: new Date().toISOString(), veiculo_id: v.id, veiculo_placa: v.placa, veiculo_modelo: v.modelo, motorista_id: m.id, motorista_nome: m.nome }) },
      frota_aprovar_viagem_multipla: a => { Object.assign(achar('viagens', a.p_viagem_id), { status: 'aprovada' }) },
      frota_veiculos_disponiveis: a => livres ? T.veiculos.filter(v => livres.includes(v.id)) : T.veiculos.filter(v => v.status === 'disponivel' && (a.p_incluir_dedicados || !v.dedicado_setor)),
      frota_sugerir_alocacao: () => sugestao, frota_sugerir_motorista_escala: () => escala,
      frota_solicitar_viagem: a => { const id = 'nova'; T.viagens.push({ id, status: 'solicitada', solicitante_id: EU, solicitante_nome: 'Pessoa de Teste', destino: a.p_destino, finalidade: a.p_finalidade, cidade_origem: a.p_cidade_origem, cidade_destino: a.p_cidade_destino, passageiros: a.p_passageiros, passageiros_lista: a.p_lista_pax, data_saida_prevista: a.p_saida, data_retorno_prevista: a.p_retorno, criado_em: new Date().toISOString() }); return { id } },
      frota_registrar_sugestao: () => null,
      avancar_notificacao: a => { Object.assign(achar('avisos', a.p_notificacao_id), { status: a.p_novo_status, resolvido_em: a.p_novo_status === 'resolvida' ? new Date().toISOString() : null }) },
      usuarios_diretorio_buscar: () => [{ id: 'p3', nome_completo: 'Pessoa Três', telefone: '(68) 90000-0003' }],
    }
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(orig(...a), { get: (o, k) => {
      if (k === 'from') return n => consulta(n) || o.from(n)
      if (k === 'rpc') return (fn, args) => { if (!RPC[fn]) return o.rpc(fn, args); if (fn !== 'nivel_efetivo') R.push({ fn, args: copia(args) }); return Promise.resolve(erros[fn] ? { data: null, error: { message: erros[fn] } } : { data: copia(RPC[fn](args || {})), error: null }) }
      if (k === 'storage') return { from: () => ({ createSignedUrls: async ps => ({ data: ps.map(p => ({ path: p, signedUrl: 'http://supabase.falso/foto-falsa/' + p })), error: null }), createSignedUrl: async p => ({ data: { signedUrl: 'http://supabase.falso/foto-falsa/' + p }, error: null }) }) }
      return o[k]
    } })
  }, { tab: { viagens, abastecimentos, comunicados, ordens, planos, itens, avisos, veiculos, contratos, motoristas: MOTORISTAS, gps: gps ? [gps] : [], sugestoes: [], setores: [{ id: 's1', sigla: 'DEP', nome: 'Departamento', ativo: true }], ucs: [{ id: 'u1', codigo: 'UC-1', nome: 'UC de Teste', ativo: true }],
    vencidas: viagens.filter(v => v.status === 'em_andamento' && Date.parse(v.data_retorno_prevista) < Date.parse(AGORA)).map(v => ({ ...v, horas_atraso: (Date.parse(AGORA) - Date.parse(v.data_retorno_prevista)) / 36e5 })) }, nivel, sugestao, escala, livres, erros, falha, tema, EU })
  page.__erros = []
  page.on('pageerror', e => page.__erros.push(e.message))
  await page.goto(`${BASE}/pages/${tela}.html${busca}`)
}
const pedidos = page => page.evaluate(() => window.__RPC)
module.exports = { BASE, EU, AGORA, em, dia, abrir, pedidos, viagem, abastecimento, comunicado, ordem, plano, aviso, VEICULOS, MOTORISTAS, CONTRATOS, FONTE }
