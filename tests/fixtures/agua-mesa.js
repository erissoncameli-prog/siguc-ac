// Página real da mesa da Água com banco falso que guarda o que recebeu. Usado por agua-mesa-lancamento, agua-campanha-mesa e pelas fotos.
const fs = require('node:fs');
const { camp } = require('./agua-campanha.js');
const sha = t => require('node:crypto').createHash('sha256').update(t).digest('hex');
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';

const PONTOS = [['Assis Brasil', 'Rio Acre', '13438000'], ['Brasiléia', 'Rio Acre', '13459000'], ['Xapuri', 'Rio Acre', '13550001'], ['Rio Branco', 'Rio Acre', '13601000'], ['Porto Acre', 'Rio Acre', '13610001'],
  ['Marechal Thaumaturgo', 'Rio Juruá', '12369000'], ['Porto Walter', 'Rio Juruá', '12389000'], ['Cruzeiro do Sul', 'Rio Juruá', '12500004'], ['Santa Rosa do Purus', 'Rio Purus', '13169900'], ['Manoel Urbano', 'Rio Purus', '13190000'],
  ['Jordão', 'Rio Tarauacá', '12557000'], ['Tarauacá', 'Rio Tarauacá', '12600002'], ['Feijó', 'Rio Envira', '12660000'], ['Mâncio Lima', 'Rio Môa', '12430000'], ['Sena Madureira', 'Rio Iaco', '13408000'],
  ['Senador Guiomard', 'Rio Iquiri', '13770000'], ['Plácido de Castro', 'Rio Abunã', '15324300']].map(([nome, rio, codigo_ana]) => ({ id: 'p-' + nome, nome, rio, codigo_ana, municipio: nome, codigos_alias: [], ativo: true })).reverse();

// coleta como a view devolve; as chaves agua_* são os joins da tela de Conferência
const coleta = (id, ponto, dia, extra = {}) => {
  const p = PONTOS.find(x => x.nome === ponto), k = camp('k-' + dia, dia);
  return { id, ponto_id: p.id, ponto_nome: ponto, ponto_rio: p.rio, ponto_municipio: ponto, codigo_ana: p.codigo_ana, codigo_amostra: 'COL-2026-' + id, ...k, data_coleta: dia, hora_coleta: '08:30:00', coletor_nome: 'Coletor de Teste',
    status: 'aguardando_lab', ph: 6.5, censurados: {}, origem_dados: {}, laboratorio_id: null, laudo_url: null, atualizado_em: '2026-12-26T12:00:00.123456+00:00', conama_violacoes: [], conama_avaliados: 3, conama_limites: 6,
    agua_pontos_coleta: { nome: ponto, codigo_ana: p.codigo_ana, rio: p.rio, bacia: 'Purus', municipio: ponto }, agua_campanhas: { ano: k.campanha_ano, ordem: k.campanha_ordem, mes: k.campanha_mes, nome: k.campanha_nome, rotulo: k.campanha_rotulo }, ...extra };
};

// o: { tema, busca, coletas, semRede: nomes de tabela que não respondem, campanhas, arquivos, nivel, gabarito, hoje, historico }
async function abrirMesa(page, pagina, o = {}) {
  await page.route('**/cdn.jsdelivr.net/**', r => r.abort());
  if (o.hoje) await page.clock.setFixedTime(new Date(o.hoje));
  await page.addInitScript(o => {
    localStorage.setItem('siguc_tema', o.tema || 'claro');
    window.loadEnv = () => Promise.resolve({ supabaseUrl: 'http://fake.test', supabaseKey: 'k' });
    const bd = window.__bd = { gravou: [], rpc: [], subiu: [], alertas: [], segurarUpload: null, erros: {}, entrou: 0, semRede: o.semRede || [], historico: o.historico || [] };
    const usuario = { id: 'u', nome_completo: 'Técnica de Teste', email: 't@x.invalid', perfil: 'gestor', ativo: true };
    bd.coletas = o.coletas;
    bd.tabelas = { agua_coletas: bd.coletas, vw_agua_coletas_detalhe: bd.coletas, agua_pontos_coleta: o.pontos, agua_campanhas: o.campanhas || [], agua_laudo_arquivos: o.arquivos || [], usuarios: [usuario],
      agua_laudo_templates: o.gabarito === null ? [] : [{ laboratorio_id: 'lab', ativo: true, versao: 1, campos: {}, campos_identidade: {}, ...o.gabarito }],
      agua_laboratorios: [{ id: 'lab', nome: 'Laboratório Novo', ativo: true }, { id: 'lab-velho', nome: 'Laboratório Antigo', ativo: false }] };
    const consulta = tabela => {
      let linhas = bd.tabelas[tabela] || [];
      const res = () => bd.semRede.includes(tabela) ? { data: null, error: { message: 'Failed to fetch' } } : { data: structuredClone(linhas), error: null };
      const q = new Proxy({}, { get: (_, k) => k === 'then' ? r => Promise.resolve(res()).then(r)
        : k === 'single' || k === 'maybeSingle' ? async () => { const r = res(); return { data: r.data?.[0] ?? null, error: r.error } }
        : k === 'ilike' ? (c, v) => { linhas = linhas.filter(l => String(l[c]).toLowerCase() === v.toLowerCase()); return q }
        : k === 'is' ? (c, v) => { linhas = linhas.filter(l => (l[c] ?? null) === v); return q }
        : k === 'eq' ? (c, v) => { linhas = linhas.filter(l => !(c in l) || l[c] === v); return q } : () => q });
      return q;
    };
    window.supabase = { createClient: () => ({
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }), getUser: async () => ({ data: { user: { id: 'u' } } }), signOut: async () => ({}), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signInWithPassword: async () => { bd.entrou++; return { error: null } } },
      from: consulta,
      rpc: async (nome, args) => {
        if (nome === 'nivel_efetivo') return { data: o.nivel || 'editar', error: null };
        if (nome === 'agua_avaliar_coleta') return bd.alertas === null ? { data: null, error: { message: 'fora do ar' } } : { data: bd.alertas, error: null };
        if (nome === 'agua_coleta_historico') return { data: bd.historico, error: null };
        if (nome.startsWith('agua_') && nome !== 'agua_prazo_preservacao_alertas') {
          bd.rpc.push([nome, args]);
          if (bd.erros[nome]?.length) { const m = bd.erros[nome].shift(); if (m) return { data: null, error: { message: m } } }
          if (nome === 'agua_atualizar_coleta') { bd.gravou.push(args); Object.assign(bd.coletas.find(c => c.id === args.p_id) || {}, args.p_campos, { atualizado_em: new Date().toISOString() }) }
        }
        return { data: null, error: null };
      },
      storage: { from: () => ({
        download: async c => c === 'A/9.pdf' ? { data: null, error: {} } : { data: new Blob([c === 'A/1.pdf' ? 'certo' : 'outro']), error: null },
        upload: async caminho => { bd.subiu.push(caminho); if (bd.segurarUpload) await bd.segurarUpload; return { error: null } },
        getPublicUrl: c => ({ data: { publicUrl: 'http://x/storage/v1/object/public/agua-laudos/' + c } }),
        createSignedUrl: async c => ({ data: { signedUrl: 'http://x/assinado/' + c }, error: null }), createSignedUrls: async l => ({ data: l.map(path => ({ path, signedUrl: 'http://x/assinado/' + path })), error: null }),
      }) },
    }) };
  }, { ...o, hoje: undefined, pontos: PONTOS });
  await page.goto(`${BASE}/pages/${pagina}.html${o.busca || ''}`);
}
const confirmarSenha = async (page, motivo = 'conferido com o laudo do laboratório') => {
  if (await page.locator('#reaut-bloco-senha').isVisible()) await page.fill('#reaut-senha', 'x');
  if (await page.locator('#reaut-bloco-just').isVisible()) await page.fill('#reaut-justificativa', motivo);
  await page.click('#reaut-btn-confirmar');
};
const navegador = fs.existsSync('/opt/pw-browsers/chromium') ? { launchOptions: { executablePath: '/opt/pw-browsers/chromium' } } : {};
module.exports = { PONTOS, coleta, abrirMesa, confirmarSenha, navegador, sha, BASE };
