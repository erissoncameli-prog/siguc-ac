// Leitura do CSV de ASV do IBAMA (dados abertos), sem rede nem banco — testada em tests/sinaflor-asv.test.js.

type Linha = Record<string, string>

// Colunas sem as quais a carga não vale (nomes já em minúsculas)
const OBRIGATORIAS = ['uf', 'nro_autorizacao', 'nro_registro', 'data_de_emissao', 'data_de_validade', 'area_total_proj', 'situacao']

// CSV com ";" e campos entre aspas (que podem conter ";" e quebra de linha)
function celulas(texto: string): string[][] {
  const linhas: string[][] = []
  let linha: string[] = [], campo = '', aspas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (aspas) {
      if (c !== '"') campo += c
      else if (texto[i + 1] === '"') { campo += '"'; i++ }
      else aspas = false
    } else if (c === '"' && !campo) aspas = true
    else if (c === ';') { linha.push(campo.trim()); campo = '' }
    else if (c === '\n') { linha.push(campo.trim()); linhas.push(linha); linha = []; campo = '' }
    else campo += c
  }
  if (campo || linha.length) { linha.push(campo.trim()); linhas.push(linha) }
  return linhas.filter(l => l.some(Boolean))
}

// Cabeçalho sempre em minúsculas: em 2026 o IBAMA trocou "uf" por "UF" (e pôs BOM no início).
export function parseCSV(texto: string): Linha[] {
  const [cab, ...resto] = celulas(texto.replace(/^\uFEFF/, ''))
  const nomes = (cab ?? []).map(h => h.toLowerCase())
  const faltam = OBRIGATORIAS.filter(c => !nomes.includes(c))
  if (faltam.length) throw new Error(`O arquivo do IBAMA mudou: sem a(s) coluna(s) ${faltam.join(', ')}`)
  return resto.map(v => Object.fromEntries(nomes.map((h, i) => [h, v[i] ?? ''])))
}

// DD/MM/AA ou DD/MM/AAAA → YYYY-MM-DD
function parseData(s: string): string | null {
  if (!s) return null
  const parts = s.split('/')
  if (parts.length !== 3) return null
  const [d, m, y] = parts
  const ano = y.length === 2 ? `20${y}` : y
  return `${ano}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`
}

function parseNum(s: string): number | null {
  if (!s) return null
  const n = parseFloat(s.replace(',', '.'))
  return isNaN(n) ? null : n
}

// ── Mapeia linha CSV → registro sinaflor_asv ──────────────────────────────────

function mapRow(r: Linha): Record<string, unknown> | null {
  // Só importa Acre
  if ((r.uf ?? '').trim().toUpperCase() !== 'AC') return null

  const fonteId = (r.nro_autorizacao || r.nro_registro || '').trim()
  if (!fonteId) return null

  return {
    fonte_id:        fonteId,
    nro_registro:    r.nro_registro || null,
    nro_autorizacao: r.nro_autorizacao || null,
    num_asv:         r.nro_autorizacao || r.nro_registro || null,
    uf:              'AC',
    municipio:       r.municipio || null,
    nome_detentor:   r.nome_detentor || null,
    cpf_cnpj:        r.cpf_cnpj_detentor || null,
    nome_imovel:     r.imovel_rural_vinculado || null,
    cod_imovel:      r.nro_car_imovel_rural || null,
    data_emissao:    parseData(r.data_de_emissao),
    data_validade:   parseData(r.data_de_validade),
    area_ha:         parseNum(r.area_total_proj),
    tipo_supressao:  r.atividade || null,
    finalidade:      r.finalidade_supressao || null,
    bioma:           r.bioma || null,
    orgao_ambiental: r.orgao_ambiental_resp_analise || null,
    situacao:        r.situacao || null,
    status:          _mapSituacao(r.situacao),
    lat:             parseNum(r.latitude_ponto_centr_empreend),
    lon:             parseNum(r.longitude_ponto_centr_empreend),
    atualizado_em:   new Date().toISOString(),
  }
}

function _mapSituacao(s: string): string {
  const v = (s ?? '').toLowerCase()
  if (v.includes('cancelad') || v.includes('indeferid')) return 'cancelada'
  if (v.includes('suspens'))  return 'suspensa'
  if (v.includes('vencid') || v.includes('expirad')) return 'vencida'
  return 'vigente'
}

// Uma linha por AUTORIZAÇÃO: o arquivo repete a mesma autorização para cada responsável técnico, e o
// upsert recusa o lote inteiro quando a chave aparece duas vezes.
export function registrosDoAcre(texto: string): { registros: Record<string, unknown>[]; linhas: number } {
  const doAcre = parseCSV(texto).map(mapRow).filter(r => r !== null)
  if (!doAcre.length) throw new Error('Nenhuma autorização do Acre no arquivo do IBAMA')
  return { registros: [...new Map(doAcre.map(r => [r.fonte_id, r])).values()], linhas: doAcre.length }
}
