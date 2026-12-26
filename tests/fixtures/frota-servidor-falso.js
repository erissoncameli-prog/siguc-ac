// Servidor falso do App Frota: o estado fica no Node, então sobrevive a recarregar a página (como o de verdade).
// Dados inventados. Imita as regras que importam para o uso sem sinal: chegada só depois da saída, leitura
// que não volta, reenvio pelo mesmo uuid sem efeito. Quem manda no comportamento é o teste:
//   srv.rede = false | true        srv.atraso = ms por chamada        srv.recusar[rpc] = 'motivo'
//   srv.perderResposta[rpc] = n    grava, mas a resposta não chega (n vezes)
const path = require('path')
const H = n => new Date(Date.now() + n * 3600e3).toISOString()
const U1 = '00000000-0000-4000-8000-000000000001', U2 = '00000000-0000-4000-8000-000000000002'
const V1 = '10000000-0000-4000-8000-000000000001', V2 = '10000000-0000-4000-8000-000000000002'
const C1 = '20000000-0000-4000-8000-000000000001', C2 = '20000000-0000-4000-8000-000000000002', C3 = '20000000-0000-4000-8000-000000000003'

function criar({ itens = 3 } = {}) {
  const srv = {
    rede: true, atraso: 0, recusar: {}, perderResposta: {}, chamadas: [], usuario: U1,
    usuarios: [{ id: U1, nome_completo: 'João Batista da Silva', email: 'joao@exemplo.invalid', perfil: 'tecnico', ativo: true }, { id: U2, nome_completo: 'Rita Campos', email: 'rita@exemplo.invalid', perfil: 'tecnico', ativo: true }],
    motoristas: [{ id: 'm1', usuario_id: U1, nome: 'João Batista da Silva', ativo: true, status: 'ativo' }, { id: 'm2', usuario_id: U2, nome: 'Rita Campos', ativo: true, status: 'ativo' }],
    veiculos: [
      { id: C1, modelo: 'Hilux 4x4', placa: 'QLX1A23', tipo: 'caminhonete', medidor: 'hodometro', hodometro_km: 48210, horimetro_horas: 0, status: 'disponivel', dedicado_setor: false },
      { id: C2, modelo: 'L200 Triton', placa: 'NAB4C56', tipo: 'caminhonete', medidor: 'hodometro', hodometro_km: 90120, horimetro_horas: 0, status: 'disponivel', dedicado_setor: false },
      { id: C3, modelo: 'Saveiro', placa: 'MZX7D89', tipo: 'carro', medidor: 'hodometro', hodometro_km: 30500, horimetro_horas: 0, status: 'disponivel', dedicado_setor: false }],
    abastecimentos: [], defeitos: [],
    itens: ['Pneus e estepe', 'Freios', 'Luzes e setas'].slice(0, itens).map((n, i) => ({ id: 'k' + i, ordem: i, item: n, descricao: null, tipos_veiculo: null, na_saida: true, na_chegada: false, critico: i === 1 })),
  }
  const viagem = (id, x) => ({ id, status: 'aprovada', motorista_id: 'm1', finalidade: 'Vistoria', solicitante_nome: 'Maria Souza', solicitante_telefone: '(68) 90000-0000', passageiros: 2,
    passageiros_lista: [{ id: 'p1', nome: 'Maria Souza' }, { id: 'p2', nome: 'Carlos Lima', necessidade_especifica: 'Cadeira de rodas' }], ...x })
  srv.viagens = [
    viagem(V1, { destino: 'Parque Chandless', veiculo_id: C1, data_saida_prevista: H(2), data_retorno_prevista: H(30) }),
    viagem(V2, { destino: 'Prefeitura de Xapuri', veiculo_id: C2, data_saida_prevista: H(72), data_retorno_prevista: H(82), passageiros_lista: [] })]
  const veic = id => srv.veiculos.find(v => v.id === id)
  const detalhe = v => { const c = veic(v.veiculo_id); return { ...v, status_efetivo: v.status, veiculo_modelo: c.modelo, veiculo_placa: c.placa, veiculo_tipo: c.tipo, veiculo_medidor: c.medidor, veiculo_hodometro_km: c.hodometro_km, veiculo_horimetro_horas: c.horimetro_horas } }
  const eu = () => srv.motoristas.find(m => m.usuario_id === srv.usuario) || {}
  const erro = m => { throw new Error(m) }

  const RPC = {
    nivel_efetivo: () => srv.nivel || 'sem_acesso',
    frota_veiculos_ativos_abastecimento: () => srv.veiculos,
    frota_manutencoes_motorista: () => [],
    frota_viagem_saida(p) {
      const v = srv.viagens.find(x => x.id === p.p_viagem_id && x.motorista_id === eu().id) || erro('Sem permissão para iniciar esta viagem')
      if (v.saida_uuid === p.p_uuid_cliente) return v
      if (v.status !== 'aprovada') erro('Viagem não encontrada ou não está aprovada')
      if (p.p_medida < veic(v.veiculo_id).hodometro_km) erro(`Leitura informada (${p.p_medida}) é menor que a última registrada para este veículo (${veic(v.veiculo_id).hodometro_km}).`)
      Object.assign(v, { status: 'em_andamento', saida_uuid: p.p_uuid_cliente, checkout_em: p.p_ocorrido_em, km_saida: p.p_medida, inspecao: p.p_inspecao })
      veic(v.veiculo_id).hodometro_km = p.p_medida
      return v
    },
    frota_viagem_chegada(p) {
      const v = srv.viagens.find(x => x.id === p.p_viagem_id && x.motorista_id === eu().id) || erro('Sem permissão para concluir esta viagem')
      if (v.chegada_uuid === p.p_uuid_cliente) return v
      if (v.status !== 'em_andamento') erro('Viagem não encontrada ou não está em andamento')
      Object.assign(v, { status: 'concluida', chegada_uuid: p.p_uuid_cliente, checkin_em: p.p_ocorrido_em, km_chegada: p.p_medida, avarias: p.p_avarias })
      veic(v.veiculo_id).hodometro_km = Math.max(p.p_medida, veic(v.veiculo_id).hodometro_km)
      return v
    },
    frota_viagem_avulsa(p) {
      let v = srv.viagens.find(x => x.id === p.p_uuid_cliente)
      if (v) return v
      v = viagem(p.p_uuid_cliente, { status: 'em_andamento', aberta_direto: true, motorista_id: eu().id, destino: p.p_destino, finalidade: p.p_finalidade, veiculo_id: p.p_veiculo_id, passageiros: null, passageiros_lista: [], solicitante_nome: null,
        data_saida_prevista: p.p_ocorrido_em, data_retorno_prevista: p.p_ocorrido_em, checkout_em: p.p_ocorrido_em, km_saida: p.p_medida })
      srv.viagens.push(v)
      return v
    },
    frota_registrar_abastecimento(p) {
      if (p.p_viagem_id && !srv.viagens.some(v => v.id === p.p_viagem_id)) erro('viola a chave estrangeira da viagem')
      if (!srv.abastecimentos.some(a => a.uuid_cliente === p.p_uuid_cliente)) {
        srv.abastecimentos.push({ id: 'a' + srv.abastecimentos.length, uuid_cliente: p.p_uuid_cliente, status: 'pendente', codigo: 'ABAST-2026-0001', motorista_id: eu().id, veiculo_id: p.p_veiculo_id, viagem_id: p.p_viagem_id, data_hora: p.p_data_hora, litros: p.p_litros, litros_final: p.p_litros, valor_total: p.p_valor_total, valor_final: p.p_valor_total, medida_no_abastecimento: p.p_medida, ...(c => ({ placa: c.placa, modelo: c.modelo, medidor: c.medidor }))(veic(p.p_veiculo_id)) })
      }
      return {}
    },
    frota_reportar_defeito(p) { if (!srv.defeitos.some(d => d.p_uuid_cliente === p.p_uuid_cliente)) srv.defeitos.push(p); return {} },
  }
  const TAB = {
    usuarios: () => srv.usuarios.filter(u => u.id === srv.usuario), frota_motoristas: () => (eu().id ? [eu()] : []),
    vw_frota_viagens_detalhe: () => srv.viagens.filter(v => v.motorista_id === eu().id).map(detalhe),
    vw_frota_abastecimentos_detalhe: () => srv.abastecimentos.filter(a => a.motorista_id === eu().id),
    frota_veiculos: () => srv.veiculos.filter(v => v.status === 'disponivel'), frota_checklist_itens: () => srv.itens,
    frota_config_gps: () => [{ captura_viagens: false, captura_abastecimento: false }],
  }
  const REDE = { data: null, status: 0, error: { message: 'TypeError: Failed to fetch' } }
  srv.atender = async (tipo, nome, args) => {
    if (srv.atraso) await new Promise(r => setTimeout(r, srv.atraso))
    if (!srv.rede) return REDE
    if (tipo === 'tab') return { data: (TAB[nome] || (() => []))(), error: null }
    srv.chamadas.push([nome, args])
    if (srv.recusar[nome]) return { data: null, status: 400, error: { message: srv.recusar[nome], code: 'P0001' } }
    if (!RPC[nome]) return { data: null, error: null }
    try {
      const data = JSON.parse(JSON.stringify(RPC[nome](args)))
      if (srv.perderResposta[nome] > 0) { srv.perderResposta[nome]--; return REDE }
      return { data, error: null }
    } catch (e) { return { data: null, status: 400, error: { message: e.message, code: 'P0001' } } }
  }
  srv.registros = () => srv.chamadas.filter(c => /^frota_(viagem_|registrar_|reportar_)/.test(c[0]))
  srv.viagem = id => srv.viagens.find(v => v.id === id)
  return srv
}

// Cliente Supabase de mentira, que só repassa ao Node. `navigator.onLine` acompanha context.setOffline.
function cliente({ usuario, email }) {
  window.loadEnv = () => Promise.resolve({ supabaseUrl: 'http://supabase.falso', supabaseKey: 'k' })
  const q = tab => {
    const fim = async um => { const r = await window.__srv('tab', tab, null); return r.error ? r : { ...r, data: um ? (r.data[0] || null) : r.data, count: r.data.length } }
    const px = new Proxy(function () {}, { get(_, k) {
      if (k === 'then') return (a, b) => fim(false).then(a, b)
      if (k === 'single' || k === 'maybeSingle') return () => fim(true)
      return () => px
    } })
    return px
  }
  const sessao = { user: { id: usuario, email }, access_token: 't', expires_at: 4102444800 }
  window.supabase = { createClient: () => ({
    from: q, rpc: (f, a) => window.__srv('rpc', f, a || {}),
    auth: { getSession: async () => ({ data: { session: sessao } }), refreshSession: async () => ({ data: { session: sessao }, error: null }), signOut: async () => ({}), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), getUser: async () => ({ data: { user: sessao.user } }) },
    storage: { from: () => ({ getPublicUrl: c => ({ data: { publicUrl: 'https://x.invalid/' + c } }), createSignedUrls: async () => ({ data: [] }), createSignedUrl: async () => ({ data: null }), upload: async () => (await window.__srv('foto', '', null)).error ? { error: { message: 'Failed to fetch' } } : { error: null }, list: async () => ({ data: [] }) }) },
    functions: { invoke: async () => ({ data: null }) }, channel: () => ({ on() { return this }, subscribe() { return this } }),
  }) }
}

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
async function instalar(page, srv) {
  await page.exposeFunction('__srv', (t, n, a) => srv.atender(t, n, a))
  // A página e os arquivos dela vêm sempre (no celular, estão guardados); a "internet" é o servidor falso.
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.hostname === 'supabase.falso') return srv.rede ? r.fulfill({ status: 200, body: '' }) : r.abort()
    return u.hostname === new URL(BASE).hostname ? r.continue() : r.abort()
  })
  await page.addInitScript(cliente, { usuario: srv.usuario, email: 'x@exemplo.invalid' })
  await page.addInitScript(() => { window.__REDE = JSON.parse(sessionStorage.getItem('__rede') || 'true'); Object.defineProperty(navigator, 'onLine', { get: () => window.__REDE }) })
}
async function rede(page, srv, ligada) {
  srv.rede = ligada
  await page.evaluate(l => { window.__REDE = l; sessionStorage.setItem('__rede', l); window.dispatchEvent(new Event(l ? 'online' : 'offline')) }, ligada)
}
async function pin(page) {
  const tela = page.locator('#fm-pin-tela')
  await tela.waitFor({ state: 'visible', timeout: 20000 })
  for (let i = 0; i < 2 && await tela.isVisible(); i++) {
    for (const d of '1234') await page.locator(`.fm-pin-key[data-v="${d}"]`).click()
    await page.waitForTimeout(700)
  }
  await tela.waitFor({ state: 'hidden' })
}
async function entrar(page) { await page.goto(`${BASE}/pages/frota-app.html`); await pin(page) }

module.exports = { criar, instalar, rede, entrar, pin, BASE, V1, V2, C1, C2, C3, U1, U2, H, raiz: path.join(__dirname, '..', '..') }
