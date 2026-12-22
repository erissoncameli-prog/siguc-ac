// ── SIGUC · Relatório "CAR na UC" (Gestão › Relatórios) ─────────────
// Executar: npx playwright test tests/car-uc-relatorio.test.js
//
// O QUE ESTE GUARDA TRAVA
// 1. Enquadramento por CATEGORIA e por ZONA sai de regra, não de texto
//    livre: proteção integral = conflito; "Uso Restrito" é proteção
//    (palavra de proteção testada ANTES da de uso).
// 2. O vínculo zona↔UC do arquivo padrão é pelo CÓDIGO da UC: "São
//    Francisco" do arquivo é a APA Igarapé São Francisco, nunca a FLONA
//    homônima. Arquivo padrão tem prioridade sobre camada enviada.
// 3. Só entra no relatório imóvel que se sobrepõe à UC; o que está fora
//    nunca chega à RPC de cadastro — e é essa RPC que grava o log LGPD,
//    então mandar código a mais seria registrar acesso a titular que o
//    relatório nem mostra.
// 4. CPF/CNPJ: a tela, o CSV e o PDF só mostram o que a RPC devolveu
//    (mascarado no servidor). O número inteiro não aparece em lugar
//    nenhum.
// 5. Dados ambientais só são pedidos quando marcados.
//
// Página real com cliente Supabase stubado (mesmo contorno de
// tests/agua-conferencia-filtros.test.js) e o WFS do SICAR respondido
// por page.route — a rede externa é bloqueada nas sessões de teste.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';
const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) {
  test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
}

const caruc = require('../js/car-uc-relatorio.js');
const cmapa = require('../js/car-uc-mapa.js');

// ── Funções puras ─────────────────────────────────────────────────────
test('categoria: proteção integral é conflito; RESEX verificar; APA admitido', () => {
  expect(caruc.carucEnquadrarCategoria({ sigla: 'PARES', grupo: 'protecao_integral' }).nivel).toBe('conflito');
  expect(caruc.carucEnquadrarCategoria({ sigla: 'ESEC' }).nivel).toBe('conflito');
  expect(caruc.carucEnquadrarCategoria({ sigla: 'RESEX', grupo: 'uso_sustentavel' }).nivel).toBe('verificar');
  expect(caruc.carucEnquadrarCategoria({ sigla: 'FLOES' }).nivel).toBe('verificar');
  expect(caruc.carucEnquadrarCategoria({ sigla: 'APA' }).nivel).toBe('admitido');
  expect(caruc.carucEnquadrarCategoria({ sigla: 'ARIE' }).nivel).toBe('admitido');
});

test('zona: código decide; sem código, palavra de proteção vence a de uso', () => {
  expect(caruc.carucEnquadrarZona('ZP', '').nivel).toBe('protecao');
  expect(caruc.carucEnquadrarZona('ZPO', '').nivel).toBe('uso');
  expect(caruc.carucEnquadrarZona('ZOA', '').nivel).toBe('amortecimento');
  expect(caruc.carucEnquadrarZona(null, 'Zona de Uso Restrito').nivel).toBe('protecao');
  expect(caruc.carucEnquadrarZona(null, 'Zona de Uso Moderado').nivel).toBe('uso');
  expect(caruc.carucEnquadrarZona('ZUEP', 'Zona de Uso Extrativista e de Pesca').nivel).toBe('uso');
  expect(caruc.carucEnquadrarZona(null, 'Zona de Proteção').nivel).toBe('protecao');
});

test('zonas do arquivo padrão casam pelo código da UC, nunca pelo nome', () => {
  const arquivo = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'uc_zonas_acre.geojson'), 'utf8'));
  const apa = caruc.carucZonasDaUC({ id: 'a', codigo: 'UC-012' }, arquivo, []);
  const flona = caruc.carucZonasDaUC({ id: 'f', codigo: 'UC-006' }, arquivo, []);
  expect(apa.za.length).toBeGreaterThan(0);     // os ZOA de "São Francisco" são da APA
  expect(flona.zonas.length + flona.za.length).toBe(0);
  const chandless = caruc.carucZonasDaUC({ id: 'c', codigo: 'UC-008' }, arquivo, []);
  expect(chandless.zonas.map(z => z.properties.codigo).sort()).toEqual(expect.arrayContaining(['ZI', 'ZP', 'ZUE', 'ZOT']));
});

test('arquivo padrão tem prioridade sobre camada; camada entra quando não há arquivo', () => {
  const arquivo = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'uc_zonas_acre.geojson'), 'utf8'));
  const quadrado = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] };
  const camadaLib = { nome: 'FE Rio Liberdade - Zoneamento', uc_id: 'lib', geojson: { features: [{ type: 'Feature', geometry: quadrado, properties: { Zona_1: 'Zona de Caça' } }] } };
  const lib = caruc.carucZonasDaUC({ id: 'lib', codigo: 'UC-019' }, arquivo, [camadaLib]);
  expect(lib.fonteZonas).toMatch(/Arquivo/);
  expect(lib.zonas.some(z => z.properties.nome === 'Zona de Caça')).toBe(false);

  const camadaArie = { nome: 'ARIE -  Zoneamento', uc_id: 'arie', geojson: { features: [
    { type: 'Feature', geometry: quadrado, properties: { Zona: 'ZOP', 'Descriçã': 'Proteção', SubZonas: '3.1' } },
  ] } };
  const arie = caruc.carucZonasDaUC({ id: 'arie', codigo: 'UC-021' }, arquivo, [camadaArie]);
  expect(arie.zonas).toHaveLength(1);
  expect(arie.zonas[0].properties).toMatchObject({ codigo: 'ZOP', nome: 'Zona de Proteção', sub: '3.1' });
  expect(arie.fonteZonas).toContain('ARIE - Zoneamento');
});

test('pontos de atenção saem de regra', () => {
  const resex = { sigla: 'RESEX', data_criacao: '1990-03-12' };
  const enq = caruc.carucEnquadrarCategoria(resex);
  const a = caruc.carucAtencoes({ local: 'uc', tipo_imovel: 'IRU', data_inscricao: '2015-05-01', zonas: [], status: 'Ativo', situacao: 'Ativo' }, resex, enq);
  expect(a).toEqual(expect.arrayContaining(['Imóvel particular (IRU) em UC de domínio público', 'Inscrito após a criação da UC']));
  const pct = caruc.carucAtencoes({ local: 'uc', tipo_imovel: 'PCT', data_inscricao: '1989-01-01', zonas: [], status: '', situacao: '' }, resex, enq);
  expect(pct).toEqual([]);
  const za = caruc.carucAtencoes({ local: 'za', tipo_imovel: 'IRU', data_inscricao: '2015-05-01', zonas: [], status: '', situacao: 'Cancelado' }, resex, enq);
  expect(za).toEqual(['CAR cancelado ou suspenso']);   // fora da UC não acusa inscrição/domínio
});

// Os 3 casos medidos em 17/10/2026 numa amostra de 3.000 cancelados do SICAR:
// fora da planilha, na planilha como Ativo sem condição (saía "Ativo" com o
// motivo do cancelamento ao lado) e na planilha com condição preenchida
// (o cancelamento sumia do relatório).
test('situação atual: o SICAR ao vivo vence a planilha e o cancelado traz a data', () => {
  const canc = { status_imovel: 'CA', condicao: 'Cancelado por decisão administrativa', data_atualizacao: '2026-06-30T13:07:56.647Z' }
  expect(caruc.carucSituacaoAtual(null, canc)).toEqual({ status: 'Cancelado', situacao: 'Cancelado por decisão administrativa', data_cancelamento: '2026-06-30' })
  expect(caruc.carucSituacaoAtual({ ind_status: 'AT', condicao_i: null }, canc).status).toBe('Cancelado')
  const comCond = caruc.carucSituacaoAtual({ ind_status: 'AT', condicao_i: 'Em análise' }, canc)
  expect(comCond.status).toBe('Cancelado')
  expect(comCond.situacao).toBe('Cancelado por decisão administrativa')
  // Ativo: sem data de cancelamento, mesmo com data_atualizacao.
  const at = caruc.carucSituacaoAtual({ ind_status: 'AT', condicao_i: 'Em análise' }, { status_imovel: 'AT', condicao: null, data_atualizacao: '2026-06-30T13:07:56Z' })
  expect(at).toEqual({ status: 'Ativo', situacao: 'Em análise', data_cancelamento: null })
  // Sem o WFS (CAR fora do recorte), a planilha segue valendo.
  expect(caruc.carucSituacaoAtual({ ind_status: 'PE', condicao_i: 'Aguardando análise' }, null).status).toBe('Pendente')
  // UTC → dia do Acre (UTC−5): 02h UTC ainda é o dia anterior.
  expect(caruc.carucDataAcre('2026-04-23T02:00:00Z')).toBe('2026-04-22')
  // A coluna entra na exportação.
  const col = caruc.carucColunasExportacao({ opcoes: {} }).find(c => /^Cancelado — última atualização/.test(c.rotulo))
  expect(col.valor({ data_cancelamento: '2026-04-22' })).toBe('22/04/2026')
  expect(col.valor({ data_cancelamento: null })).toBe('')
})

test('focos no período somam só os anos pedidos', () => {
  expect(caruc.carucFocosNoPeriodo({ 2010: 5, 2012: 3, 2020: 4, 2024: 1 }, 2012, 2020)).toBe(7);
});

test('CSV: BOM, ponto e vírgula, vírgula decimal e CPF só como veio', () => {
  const rel = {
    opcoes: { focos: true, focosDe: 2020, focosAte: 2024 },
    imoveis: [{ cod: 'AC-1', local: 'uc', nome_imovel: 'Sítio; Bom', titular: 'Fulano', documento: '***.456.789-**',
      area_total_ha: 1234.5, area_analise_ha: 10.25, pct_analise: 50, zonas: [], atencoes: [], ambiental: { focos_periodo: 3 } }],
  };
  const csv = caruc.carucCsv(rel);
  expect(csv.charCodeAt(0)).toBe(0xFEFF);
  expect(csv).toContain('"Sítio; Bom"');
  expect(csv).toContain(';1234,50;10,25;50,0;');
  expect(csv).toContain('***.456.789-**');
  expect(csv.split('\r\n')[0]).toContain('Focos 2020–2024');
});

test('enriquecer: grupo de titular, fracionamento só com CPF, homônimo, faixa e divergência', () => {
  const uc = { sigla: 'RESEX', data_criacao: '2000-01-01' };
  const base = { local: 'uc', zonas: [], situacao: 'Ativo', status: 'Ativo', na_planilha: true };
  const im = [
    { ...base, cod: 'A', titular: 'João da Silva', titular_grupo: 1, titular_tipo_doc: 'cpf', titular_cars_estado: 4, modulos: 3, tipo_imovel: 'IRU', pct_analise: 100, area_declarada_ha: 100, area_total_ha: 100, data_inscricao: '2010-01-01' },
    { ...base, cod: 'B', titular: 'JOÃO DA SILVA', titular_grupo: 1, titular_tipo_doc: 'cpf', titular_cars_estado: 4, modulos: 2, tipo_imovel: 'IRU', pct_analise: 5, area_declarada_ha: 100, area_total_ha: 130, data_inscricao: '1999-01-01' },
    { ...base, cod: 'C', titular: 'Joao da Silva', titular_grupo: 2, titular_tipo_doc: 'cpf', titular_cars_estado: 1, modulos: 1, tipo_imovel: 'PCT', pct_analise: 60 },
    { ...base, cod: 'D', titular: 'INCRA', titular_grupo: 3, titular_tipo_doc: 'cnpj', titular_cars_estado: 4030, modulos: 1, tipo_imovel: 'AST', pct_analise: 30 },
    { ...base, cod: 'E', titular: 'INCRA', titular_grupo: 3, titular_tipo_doc: 'cnpj', titular_cars_estado: 4030, modulos: 4, tipo_imovel: 'AST', pct_analise: 30 },
  ];
  caruc.carucEnriquecer(im, uc, caruc.carucEnquadrarCategoria(uc));
  const [A, B, C, D] = im;
  expect(A.titular_cars_relatorio).toBe(2);
  expect(A.fracionamento).toBe(true);          // 3 + 2 > 4, todos ≤ 4, CPF
  expect(D.fracionamento).toBe(false);         // CNPJ (órgão) nunca
  expect(A.homonimo).toBe(true);               // C tem o mesmo nome (sem acento/caixa) e outro grupo
  expect(D.homonimo).toBe(false);              // mesmo nome E mesmo grupo = mesma pessoa, não homônimo
  expect(A.faixa_uc).toBe('Integral (95% ou mais)');
  expect(B.faixa_uc).toBe('Borda (menos de 10%)');
  expect(B.area_divergente).toBe(true);
  expect(A.area_divergente).toBe(false);
  expect(A.inscricao_vs_uc).toBe('depois');
  expect(A.prioridade.nivel).toBe('media');
  expect(A.prioridade.motivos).toEqual(expect.arrayContaining(['imóvel particular em UC de domínio público', 'possível fracionamento']));
  expect(C.prioridade.nivel).toBe('baixa');
});

test('prioridade Alta exige proteção E dano; motivo sempre escrito', () => {
  const pi = caruc.carucEnquadrarCategoria({ sigla: 'PARES' });
  const alta = caruc.carucPrioridade({ local: 'uc', zonas: [], ambiental: { deter_alertas: 2 } }, pi);
  expect(alta).toEqual({ nivel: 'alta', motivos: ['UC de proteção integral', '2 alerta(s) DETER'] });
  const semDano = caruc.carucPrioridade({ local: 'uc', zonas: [] }, pi);
  expect(semDano.nivel).toBe('media');
  const apa = caruc.carucEnquadrarCategoria({ sigla: 'APA' });
  const danoSemProtecao = caruc.carucPrioridade({ local: 'uc', zonas: [], prodes: { pos_marco_ha: 10 } }, apa);
  expect(danoSemProtecao.nivel).toBe('baixa');
});

test('filtros: facetas contam dentro dos outros filtros e descrição sai legível', () => {
  const im = [
    { cod: '1', municipio: 'Xapuri', classe: 'Verde', atencoes: [], zonas: [], prioridade: { nivel: 'baixa' } },
    { cod: '2', municipio: 'Xapuri', classe: 'Vermelho', atencoes: ['Alerta DETER'], zonas: [], prioridade: { nivel: 'alta' } },
    { cod: '3', municipio: 'Brasiléia', classe: 'Vermelho', atencoes: [], zonas: [], prioridade: { nivel: 'media' } },
  ];
  expect(caruc.carucFiltrar(im, { classe: 'Vermelho' }).map(i => i.cod)).toEqual(['2', '3']);
  expect(caruc.carucFiltrar(im, { classe: 'Vermelho', municipio: 'Xapuri' }).map(i => i.cod)).toEqual(['2']);
  const ops = caruc.carucOpcoesFiltro(im, { classe: 'Vermelho' });
  expect(ops.find(o => o.chave === 'municipio').opcoes).toEqual([{ valor: 'Brasiléia', n: 1 }, { valor: 'Xapuri', n: 1 }]);
  // dentro de "Vermelho" não há imóvel Baixa: a opção nem aparece (nunca promete recorte vazio)
  expect(ops.find(o => o.chave === 'prioridade').opcoes.map(o => o.valor)).toEqual(['Alta', 'Média']);
  // sem filtro, a ordem é a da gravidade, não a da contagem
  expect(caruc.carucOpcoesFiltro(im, {}).find(o => o.chave === 'prioridade').opcoes.map(o => o.valor)).toEqual(['Alta', 'Média', 'Baixa']);
  expect(caruc.carucDescreverFiltros({ classe: 'Vermelho' }, ' xapuri ')).toEqual(['Classe SICAR: Vermelho', 'Busca: "xapuri"']);
});

test('agrupar por titular: maior grupo primeiro, sem titular por último, rótulo legível', () => {
  const im = [
    { cod: 'X', titular_grupo: 2, titular: 'Ana', documento: '***.1-**', titular_cars_relatorio: 1, titular_cars_estado: 1, area_analise_ha: 900 },
    { cod: 'S', titular_grupo: null, area_analise_ha: 10 },
    { cod: 'A', titular_grupo: 1, titular: 'Bia', documento: '***.2-**', titular_cars_relatorio: 2, titular_cars_estado: 7, area_analise_ha: 10.5 },
    { cod: 'B', titular_grupo: 1, titular: 'Bia', documento: '***.2-**', titular_cars_relatorio: 2, titular_cars_estado: 7, area_analise_ha: 20 },
  ];
  const g = caruc.carucAgruparPorTitular(im);
  expect(g.map(x => x.grupo)).toEqual([1, 2, null]);            // quantidade vence área
  expect(g[0].imoveis.map(i => i.cod)).toEqual(['B', 'A']);      // dentro do grupo, maior área primeiro
  expect(caruc.carucGrupoRotulo(g[0])).toBe('Titular nº 1 · Bia · ***.2-** · 2 CAR(s) nesta UC · 7 no Acre · 30,50 ha');
  expect(caruc.carucGrupoRotulo(g[2])).toBe('Sem titular identificado na planilha local · 1 imóvel(is)');
  // agrupar reordena, nunca perde nem duplica
  const r = caruc.carucRelFiltrado({ imoveis: im, uc: {} }, {}, '', { agrupar: true });
  expect(r.imoveis.map(i => i.cod)).toEqual(['B', 'A', 'X', 'S']);
  expect(r.filtros).toContain('Agrupado por titular');
});

test('mapa: vista enquadra a bbox sem distorcer e numera os polígonos como a tabela', () => {
  const v = cmapa.carucMapaVista([-70, -10, -69.9, -9.9], 600, 340);
  const [x0, y0] = v.proj(-70, -9.9), [x1, y1] = v.proj(-69.9, -10);
  for (const [x, y] of [[x0, y0], [x1, y1]]) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(600); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(340); }
  // quadrado de 0,1° no Acre fica quase quadrado (Mercator), nunca esticado para 600×340
  expect(Math.abs((x1 - x0) - (y1 - y0)) / (x1 - x0)).toBeLessThan(0.02);
  const g = { grupo: 1, imoveis: [{ cod: 'A', _mapa: quad(-69.99, -9.99, -69.97, -9.97) }, { cod: 'SEM' }, { cod: 'C', _mapa: quad(-69.98, -9.985, -69.96, -9.965) }],
    fora: [{ cod: 'F', _mapa: quad(-68.6, -9.1, -68.58, -9.08) }, { cod: 'G' }] };
  expect(cmapa.carucMapaGrupoTemMapa(g)).toBe(true);
  expect(cmapa.carucMapaGrupoTemMapa({ ...g, imoveis: g.imoveis.slice(0, 2) })).toBe(false);   // 1 polígono só: sem mapa
  const d = cmapa.carucMapaDadosGrupo({ geo: { uc: UC_GEOM, zonas: [] } }, g, null);
  expect(d.cars.map(c => c.rot + c.cod)).toEqual(['1A', '2C']);   // sem polígono não ganha número (a tabela também não)
  expect(d.fora.map(c => c.rot + c.cod)).toEqual(['F1F']);        // F2 (sem polígono) fica só na lista
  const svg = cmapa.carucMapaSVGs(d, cmapa.carucMapaVistas(d), { fundo: 'sem' });
  expect((svg.zoom.match(/<title>\d · /g) || []).length).toBe(2);
  expect(svg.zoom).not.toContain('<image');
  expect(svg.uc).toContain('Área ampliada no 1º quadro');          // a UC inteira marca onde está o zoom
  // o zoom enquadra os CARs, não a UC: o polígono ocupa boa parte do quadro
  // (na escala da UC, um CAR de 50 ha tinha 2–3 px e sumia atrás do número)
  const vz = cmapa.carucMapaVistas(d).zoom;
  const [ax, ay] = vz.proj(-69.99, -9.97), [bx, by] = vz.proj(-69.97, -9.99);
  expect(bx - ax).toBeGreaterThan(80);
  expect(by - ay).toBeGreaterThan(80);
  expect(svg.acre).toContain('F1 · F');
  const sat = cmapa.carucMapaSVGs(d, cmapa.carucMapaVistas(d), { fundo: 'satelite', imagemUC: 'data:image/jpeg;base64,AA', imagemAcre: 'data:image/jpeg;base64,AA' });
  expect(sat.uc).toContain('<image');
});

// ── Página real ───────────────────────────────────────────────────────
const UC = { id: 'uc-teste', codigo: 'UC-999', nome: 'RESEX de Teste', sigla: 'RESEX', categoria: 'RESEX', grupo: 'uso_sustentavel', esfera: 'estadual', area_ha: 12000, data_criacao: '2000-01-01' };
const quad = (x0, y0, x1, y1) => ({ type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });
const UC_GEOM = quad(-70, -10, -69.9, -9.9);
const CAMADAS = [{ nome: 'Teste - Zoneamento', uc_id: UC.id, geojson: { features: [
  { type: 'Feature', geometry: quad(-70, -10, -69.95, -9.9), properties: { zona_codigo: 'ZP', zona_nome: 'Zona Primitiva' } },
  { type: 'Feature', geometry: quad(-69.95, -10, -69.9, -9.9), properties: { zona_codigo: 'ZEX', zona_nome: 'Zona de Extrativismo' } },
] } }];
// AC-C cruza AC-A (≈ 180 ha) e é do MESMO titular (grupo 1): os dois
// têm até 4 MF e somam mais de 4 → possível fracionamento. AC-B tem o
// mesmo NOME de A com outro documento → homônimo a verificar.
const WFS = { type: 'FeatureCollection', totalFeatures: 4, features: [
  { type: 'Feature', geometry: quad(-69.98, -9.985, -69.96, -9.965), properties: { cod_imovel: 'AC-C', condicao: 'Ativo', tipo_imovel: 'IRU', municipio: 'Epitaciolândia', area: 480 } },
  { type: 'Feature', geometry: quad(-69.99, -9.99, -69.97, -9.97), properties: { cod_imovel: 'AC-A', condicao: 'Ativo', tipo_imovel: 'IRU', municipio: 'Xapuri', area: 480 } },
  { type: 'Feature', geometry: quad(-69.92, -9.99, -69.88, -9.97), properties: { cod_imovel: 'AC-B', condicao: 'Ativo', tipo_imovel: 'PCT', municipio: 'Xapuri', area: 960 } },
  { type: 'Feature', geometry: quad(-69.5, -9.5, -69.4, -9.4), properties: { cod_imovel: 'AC-FORA', condicao: 'Ativo', tipo_imovel: 'IRU', municipio: 'Xapuri', area: 100 } },
] };
const CADASTRO = {
  'AC-A': { cod_imovel: 'AC-A', nom_imovel: 'Colocação Alfa', nome_compl: 'Maria Teste', cpf_cnpj_mascarado: '***.456.789-**', num_area_i: 480, num_modulo: 3, nom_munici: 'Xapuri', condicao_i: 'Ativo', nome_class: 'Vermelho', dat_criaca: '2015-06-01', titular_grupo: 1, titular_cars_estado: 5, titular_tipo_doc: 'cpf' },
  'AC-B': { cod_imovel: 'AC-B', nom_imovel: 'Comunidade Beta', nome_compl: 'Maria Teste', cpf_cnpj_mascarado: '**.345.678/****-**', num_area_i: 960, num_modulo: 1, nom_munici: 'Xapuri', condicao_i: 'Ativo', nome_class: 'Verde', dat_criaca: '1999-01-01', titular_grupo: 2, titular_cars_estado: 1, titular_tipo_doc: 'cnpj' },
  'AC-C': { cod_imovel: 'AC-C', nom_imovel: 'Colocação Gama', nome_compl: 'Maria Teste', cpf_cnpj_mascarado: '***.456.789-**', num_area_i: 480, num_modulo: 2.5, nom_munici: 'Epitaciolândia', condicao_i: 'Ativo', nome_class: 'Verde', dat_criaca: '1998-01-01', titular_grupo: 1, titular_cars_estado: 5, titular_tipo_doc: 'cpf' },
};

// CARs do titular nº 1 fora da UC: F1 tem polígono no SICAR, F2 não.
const FORA = [
  { titular_grupo: 1, cod_imovel: 'AC-FORA-1', nom_imovel: 'Sítio Longe', nom_munici: 'Sena Madureira', condicao_i: 'Ativo', ind_status: 'AT', num_area_i: 50 },
  { titular_grupo: 1, cod_imovel: 'AC-FORA-2', nom_imovel: 'Sítio Sem Mapa', nom_munici: 'Feijó', condicao_i: 'Ativo', ind_status: 'AT', num_area_i: 30 },
];
const FORA_GEOM = { 'AC-FORA-1': quad(-68.6, -9.1, -68.58, -9.08) };
// F1 está "Ativo" na planilha local, mas o SICAR ao vivo já diz cancelado —
// o relatório tem de mostrar o SICAR, com a data no fuso do Acre.
const FORA_PROPS = { 'AC-FORA-1': { status_imovel: 'CA', condicao: 'Cancelado por decisão administrativa', data_atualizacao: '2026-04-23T02:00:00Z' } };
// Ladrilho de satélite falso (1×1 verde) com CORS liberado, como a Esri responde.
const TILE_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADgQF/e4nZ2AAAAABJRU5ErkJggg==', 'base64');

async function abrir(page, destino) {
  page.__tiles = 0;
  await page.route('**/cdn.jsdelivr.net/**', route => route.abort());
  await page.route('**/server.arcgisonline.com/**', route => { page.__tiles++; route.fulfill({ contentType: 'image/png', body: TILE_PNG, headers: { 'Access-Control-Allow-Origin': '*' } }); });
  await page.route('**/api/car-proxy**', route => {
    const alvo = decodeURIComponent(new URL(route.request().url()).searchParams.get('url') || '');
    if (/CQL_FILTER/.test(alvo)) {
      const feats = Object.entries(FORA_GEOM).filter(([c]) => alvo.includes(`'${c}'`))
        .map(([c, g]) => ({ type: 'Feature', geometry: g, properties: { cod_imovel: c, ...(FORA_PROPS[c] || {}) } }));
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: feats }) });
    }
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(WFS) });
  });
  await page.addInitScript(([usuario, uc, ucGeom, camadas, cadastro, fora]) => {
    window.__rpc = [];
    window.loadEnv = () => Promise.resolve({ supabaseUrl: 'http://fake.test', supabaseKey: 'fake-key' });
    const consulta = (tabela) => {
      const f = {};
      const q = {
        select: (c) => { f.select = c; return q }, order: () => q, limit: () => q, in: () => q, is: () => q, or: () => q, gte: () => q,
        eq: (col, val) => { f[col] = val; return q },
        single: async () => {
          if (tabela === 'unidades_conservacao') return { data: { geom: ucGeom }, error: null };
          if (tabela === 'config_sistema') return { data: { dados: {} }, error: null };
          return { data: usuario, error: null };
        },
        maybeSingle: async () => ({ data: usuario, error: null }),
        then: (r) => {
          let data = [];
          if (tabela === 'unidades_conservacao') data = [uc];
          if (tabela === 'camadas_mapa') data = camadas;
          if (tabela === 'car_sicar_analises') data = window.__ANALISES || [];
          if (tabela === 'vw_car_sicar_redeclaracoes_uc') data = window.__REDECL || [];
          if (tabela === 'car_sicar_imovel_uc') data = window.__REDECL ? [{ cod_imovel: 'qualquer' }] : [];
          return Promise.resolve({ data, error: null }).then(r);
        },
      };
      return q;
    };
    window.supabase = {
      createClient: () => ({
        auth: {
          getSession: async () => ({ data: { session: { user: { id: usuario.id } } } }),
          getUser: async () => ({ data: { user: { id: usuario.id } } }),
          signOut: async () => ({}), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        },
        rpc: async (nome, args) => {
          window.__rpc.push({ nome, args });
          if (nome === 'car_relatorio_uc_cadastro') return { data: args.p_cod_imoveis.map(c => cadastro[c]).filter(Boolean), error: null };
          if (nome === 'car_relatorio_uc_fora') return { data: fora, error: null };
          if (nome === 'car_relatorio_uc_ambiental') return { data: args.p_imoveis.map(i => ({ cod_imovel: i.cod, focos_por_ano: { 2019: 9, 2023: 2, 2024: 3 }, focos_total: 14, deter_alertas: i.cod === 'AC-A' ? 1 : 0, deter_ha: i.cod === 'AC-A' ? 2.5 : 0, deter_ultimo: null })), error: null };
          // Embargos (360b): IBAMA vigente sobre o imóvel B (só sobreposição — o
          // IBAMA não traz o CAR) e IMAC desembargado ligado ao C pelo nº do
          // CAR, com polígono longe dele (vínculo só pelo número).
          if (nome === 'car_embargos_busca') return { data: [
            { id: 1, fonte: 'ibama', num_termo: 'TAD123 E', num_auto: null, num_processo: '0200', data_embargo: '2024-05-02', situacao: 'vigente', data_desembargo: null, area_ha: 30, municipio: 'Xapuri', descricao: 'Desmatamento', cod_car: null,
              geojson: JSON.stringify({ type: 'Polygon', coordinates: [[[-69.915, -9.985], [-69.905, -9.985], [-69.905, -9.975], [-69.915, -9.975], [-69.915, -9.985]]] }) },
            { id: 2, fonte: 'imac', num_termo: null, num_auto: 'AI-77', num_processo: null, data_embargo: '2023-03-01', situacao: 'desembargado', data_desembargo: '2025-01-10', area_ha: 5, municipio: 'Epitaciolândia', descricao: 'Queimada', cod_car: 'AC-C',
              geojson: JSON.stringify({ type: 'Point', coordinates: [-69.0, -9.0] }) },
          ], error: null };
          if (nome === 'car_embargos_atualizacao') return { data: [{ fonte: 'imac', executado_em: '2026-10-17T19:27:51Z', ok: true, linhas: 790 }], error: null };
          if (nome === 'gerar_protocolo_relatorio') return { data: 'SIGUC-2026-0001', error: null };
          if (nome === 'nivel_efetivo') return { data: 'editar', error: null };
          return { data: null, error: null };
        },
        from: (tabela) => consulta(tabela),
        storage: { from: () => ({ createSignedUrl: async () => ({ data: null, error: null }) }) },
      }),
    };
  }, [{ id: 'u1', nome_completo: 'Gestora Teste', email: 'g@x.invalid', perfil: 'gestor', ativo: true }, UC, UC_GEOM, CAMADAS, CADASTRO, FORA]);
  // a tela é da mesa: com o tema já escolhido a pergunta da 1ª visita não cobre os cliques
  await page.addInitScript(() => { if (!localStorage.getItem('siguc_tema')) localStorage.setItem('siguc_tema', 'claro') });
  await page.goto(`${BASE}/pages/relatorios.html${destino || '#car'}`);
  await page.locator('#caruc-uc option[value="uc-teste"]').waitFor({ state: 'attached', timeout: 20_000 });
}

// Só linhas de imóvel na UC — cabeçalho de grupo, mapa do titular e a
// lista dos CARs de fora são outras <tr> e não podem entrar na contagem.
const LINHAS = '#caruc-tabela tbody tr.caruc-imovel-tr';

// Linha pelo nº do CAR na 2ª célula — filtrar por texto pegaria também
// a linha que só CITA o código ("Sobrepõe: AC-A").
const linhaCar = (page, cod) => page.locator('#caruc-tabela tbody tr')
  .filter({ has: page.locator('.caruc-cod', { hasText: new RegExp('^' + cod + '$') }) });

async function gerar(page, marcar = []) {
  await page.selectOption('#caruc-uc', 'uc-teste');
  await expect(page.locator('#caruc-gerar')).toBeEnabled();
  for (const id of marcar) await page.check('#' + id);
  await page.click('#caruc-gerar');
  await page.locator('#caruc-tabela tbody tr').first().waitFor({ timeout: 20_000 });
}

test('lista só os imóveis que se sobrepõem à UC, com zonas e atenção', async ({ page }) => {
  await abrir(page);
  await expect(page.locator('#aba-car')).toBeVisible();
  await page.selectOption('#caruc-uc', 'uc-teste');
  await expect(page.locator('#caruc-uc-info')).toContainText('Teste - Zoneamento');
  await expect(page.locator('#caruc-za')).toBeDisabled();   // sem ZA cadastrada, a opção não engana
  await gerar(page);

  const linhas = page.locator(LINHAS);
  await expect(linhas).toHaveCount(3);
  await expect(page.locator('#caruc-tabela')).not.toContainText('AC-FORA');

  const cad = await page.evaluate(() => window.__rpc.filter(r => r.nome === 'car_relatorio_uc_cadastro'));
  expect(cad).toHaveLength(1);
  expect(cad[0].args.p_uc_id).toBe('uc-teste');
  expect(cad[0].args.p_cod_imoveis.sort()).toEqual(['AC-A', 'AC-B', 'AC-C']);   // o de fora nunca gera log LGPD; e vai numa chamada só (o grupo de titular vale por chamada)

  const a = linhaCar(page, 'AC-A');
  await expect(a).toContainText('Zona Primitiva');
  await expect(a).toContainText('Atinge zona de proteção');
  await expect(a).toContainText('Imóvel particular (IRU) em UC de domínio público');
  await expect(a).toContainText('***.456.789-**');
  await expect(a).toContainText('Titular nº 1 · 2 CAR(s) nesta UC · 5 no Acre');
  await expect(a).toContainText('Possível fracionamento');
  await expect(a).toContainText('Sobreposição com outro CAR');
  await expect(a).toContainText(/Sobrepõe: AC-C \(1\d\d,\d ha, mesmo titular\)/);
  await expect(a.locator('.caruc-prio')).toHaveText('Média');   // sem PRODES/DETER no relatório, Alta não existe

  const b = linhaCar(page, 'AC-B');
  await expect(b).toContainText('Zona de Extrativismo');
  await expect(b).toContainText('mesmo nome de outro titular — verificar');
  // metade do imóvel B está fora da UC
  await expect(b.locator('td.num .caruc-nota').first()).toHaveText(/^50(,\d)?% do imóvel$/);

  await expect(page.locator('#caruc-resultado')).toContainText('Uso sustentável');
  const ambiental = await page.evaluate(() => window.__rpc.filter(r => r.nome === 'car_relatorio_uc_ambiental').length);
  expect(ambiental).toBe(0);   // não marcado → não pedido
});

test('ZEE Fase III: classe de cada imóvel (arquivo real), quadro clicável e falha dita como "não conferido"', async ({ page }) => {
  await abrir(page);
  await gerar(page);
  // os três imóveis caem no ZEE (arquivo real data/zee/fase3_gestao.geojson)
  const zee = await page.evaluate(() => _carucRel.imoveis.map(i => [i.cod, (i.zee || []).map(c => c.cod), Math.round((i.zee || []).reduce((s, c) => s + c.ha, 0))]));
  for (const [, cods] of zee) expect(cods.length).toBeGreaterThan(0);
  await expect(linhaCar(page, 'AC-A')).toContainText(/ZEE III: \d/);
  const card = page.locator('.card', { has: page.locator('.card-title', { hasText: 'ZEE Fase III' }) });
  await expect(card).toContainText('sem lei estadual');
  const primeira = card.locator('tbody tr').first();
  const n = Number(await primeira.locator('td.num').first().innerText());
  await primeira.click();
  await expect(page.locator(LINHAS)).toHaveCount(n);
  // coluna da planilha/CSV
  const csv = await page.evaluate(() => carucCsv(_carucRel));
  expect(csv).toContain('ZEE Fase III');
});

test('ZEE Fase III indisponível: aviso, nunca "fora do ZEE"', async ({ page }) => {
  await page.route('**/data/zee/fase3_gestao.geojson', r => r.fulfill({ status: 404, body: '' }));
  await abrir(page);
  await gerar(page);
  await expect(page.locator('#caruc-resultado')).toContainText('ZEE Fase III não conferido');
  await expect(page.locator('#caruc-resultado')).not.toContainText(/\d+ imóvel\(is\) fora do ZEE/);
  expect(await page.evaluate(() => _carucRel.imoveis.flatMap(i => CARUC_FILTROS.find(d => d.chave === 'zee').valores(i)))).toEqual(['ZEE não conferido', 'ZEE não conferido', 'ZEE não conferido']);
  expect(await page.evaluate(() => _carucRel.imoveis.every(i => i.zee === undefined))).toBe(true);
});

test('embargos: IBAMA por sobreposição, IMAC pelo nº do CAR, e a fonte sem carga diz isso', async ({ page }) => {
  await abrir(page);
  await gerar(page);
  const busca = await page.evaluate(() => window.__rpc.filter(r => r.nome === 'car_embargos_busca'));
  expect(busca).toHaveLength(1);                                   // uma consulta só, para a UC inteira
  expect(busca[0].args.p_cods.sort()).toEqual(['AC-A', 'AC-B', 'AC-C']);
  const b = linhaCar(page, 'AC-B');
  await expect(b).toContainText('Embargo vigente (IBAMA)');
  await expect(b).toContainText(/Embargo IBAMA termo TAD123 E 02\/05\/2024 · 122,\d\d ha no imóvel — vigente/);
  await expect(b.locator('.caruc-prio')).toHaveText('Média');           // embargo vigente sobe para Média
  const c = linhaCar(page, 'AC-C');
  await expect(c).toContainText('pelo nº do CAR');
  await expect(c).toContainText('desembargado');
  await expect(c).not.toContainText('Embargo vigente');         // encerrado não vira ponto de atenção
  await expect(linhaCar(page, 'AC-A')).not.toContainText('Embargo');
  // De quando é cada fonte — e o IBAMA ainda sem carga é dito, nunca "sem embargo" calado.
  await expect(page.locator('#caruc-resultado')).toContainText('IBAMA: ainda sem carga no sistema');
  await expect(page.locator('#caruc-resultado')).toContainText('IMAC: carga de 17/10/2026');
});

test('dados ambientais entram quando marcados e respeitam o período', async ({ page }) => {
  await abrir(page);
  await page.selectOption('#caruc-focos-de', '2020');
  await page.selectOption('#caruc-focos-ate', '2024');
  await gerar(page, ['caruc-focos', 'caruc-deter']);
  const a = linhaCar(page, 'AC-A');
  await expect(a.locator('td').nth(9)).toHaveText('5');           // 2023 + 2024; 2019 fica fora
  await expect(a).toContainText('Alerta DETER');
  // zona primitiva + alerta DETER = Alta, com o motivo escrito
  await expect(a.locator('.caruc-prio')).toHaveText('Alta');
  await expect(a).toContainText('Zona Primitiva; 1 alerta(s) DETER');
  await expect(page.locator('#caruc-tabela thead')).toContainText('Focos 2020–2024');
});

test('filtros por atributo combinam entre si e com a busca; resumo segue o recorte', async ({ page }) => {
  await abrir(page);
  await gerar(page);
  await page.click('#caruc-btn-filtros');
  await expect(page.locator('#caruc-f-municipio option')).toHaveText(['Todos', 'Xapuri (2)', 'Epitaciolândia (1)']);

  await page.selectOption('#caruc-f-titular', 'Possível fracionamento');
  await expect(page.locator(LINHAS)).toHaveCount(2);
  await expect(page.locator('#caruc-chips')).toContainText('Titular: Possível fracionamento');
  // o contador do botão tem de estar VISÍVEL na mesma linha (regra global de .btn span o jogava para fora)
  await expect(page.locator('#caruc-filtros-n')).toBeVisible();
  await expect(page.locator('#caruc-filtros-n')).toHaveText('1');
  // a cor vem de variável do design system; variável inexistente (--verde-c) deixava o
  // fundo transparente e o número branco invisível — medido, não suposto.
  const cores = await page.evaluate(() => [getComputedStyle(document.getElementById('caruc-filtros-n')).backgroundColor,
    getComputedStyle(document.getElementById('aba-btn-car')).borderBottomColor])
  expect(cores[0]).not.toBe('rgba(0, 0, 0, 0)');
  expect(cores[1]).not.toBe('rgba(0, 0, 0, 0)');
  await expect(page.locator('#caruc-recorte')).toContainText('Filtrado: 2 de 3');
  // facetas: com o titular escolhido, o município conta só dentro do recorte
  await expect(page.locator('#caruc-f-municipio option')).toHaveText(['Todos', 'Epitaciolândia (1)', 'Xapuri (1)']);   // empate: alfabética

  await page.selectOption('#caruc-f-municipio', 'Xapuri');
  await expect(page.locator(LINHAS)).toHaveCount(1);
  await expect(page.locator('.caruc-kpis')).toContainText('Imóveis na UC1');

  await page.fill('#caruc-busca', 'gama');   // contradiz o município: vazio, não "um vence"
  await expect(page.locator('#caruc-tabela tbody')).toContainText('Nenhum imóvel com esses filtros');

  await page.click('.caruc-chip:has-text("Município")');
  await expect(page.locator(LINHAS)).toHaveCount(1);
  await expect(page.locator('#caruc-tabela tbody')).toContainText('AC-C');

  await page.click('#caruc-limpar');
  await expect(page.locator(LINHAS)).toHaveCount(3);
  await expect(page.locator('#caruc-recorte')).toContainText('3 imóveis, sem filtro');
});

test('exportação sai com o recorte filtrado e diz quais filtros', async ({ page }) => {
  await abrir(page);
  await gerar(page);
  await page.click('#caruc-btn-filtros');
  await page.selectOption('#caruc-f-titular', 'Possível fracionamento');

  const [dCsv] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("CSV")')]);
  expect(dCsv.suggestedFilename()).toMatch(/_filtrado\.csv$/);
  const csv = fs.readFileSync(await dCsv.path(), 'utf8');
  expect(csv).toContain('AC-A');
  expect(csv).toContain('AC-C');
  expect(csv).not.toContain('AC-B');
  expect(csv.split('\r\n')[0]).toContain('Titular nº (neste relatório)');
  expect(csv).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);   // nenhum CPF inteiro

  const [dX] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.click('button:has-text("Excel")')]);
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(fs.readFileSync(await dX.path()));
  const strings = await zip.file('xl/sharedStrings.xml').async('string');
  expect(strings).toContain('Titular: Possível fracionamento');
  expect(strings).not.toContain('Comunidade Beta');
});

test('PDF e Excel saem com o CPF mascarado e a relação completa', async ({ page }) => {
  await abrir(page);
  await gerar(page, ['caruc-focos']);

  const [dPdf] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.click('button:has-text("PDF")')]);
  const pdfBuf = fs.readFileSync(await dPdf.path());
  const { PDFParse } = require('pdf-parse');
  const texto = (await new PDFParse({ data: pdfBuf }).getText()).text;
  expect(texto).toContain('RESEX de Teste');
  expect(texto).toContain('AC-A');
  expect(texto).toContain('***.456.789-**');
  expect(texto).toContain('Zona Primitiva');
  expect(texto).not.toContain('AC-FORA');

  const [dX] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.click('button:has-text("Excel")')]);
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(fs.readFileSync(await dX.path()));
  const strings = await zip.file('xl/sharedStrings.xml').async('string');
  expect(strings).toContain('Nº do CAR');
  expect(strings).toContain('Colocação Alfa');
  expect(strings).toContain('**.345.678/****-**');
});

test('mapa geral da UC: sempre (também sem agrupar), pela prioridade, e vai para o PDF como vetor', async ({ page }) => {
  await abrir(page);
  await gerar(page);
  const geral = page.locator('#caruc-geral svg.fol-quadro');
  await expect(geral).toHaveCount(1, { timeout: 15000 });
  const leg = await page.locator('#caruc-geral-leg').textContent();
  expect(leg).toContain('Limite da UC');
  expect(leg).toMatch(/CAR — prioridade (alta|média|baixa) \(\d+\)/);
  expect(await page.locator('#caruc-geral-ref').textContent()).toContain('SIRGAS 2000');
  const t = await geral.evaluate(svg => [...svg.querySelectorAll('text')].map(x => x.textContent).join(' '));
  expect(t).toMatch(/1:[\d.]+/);                                          // escala numérica
  expect(t).toContain('N');
  await expect(page.locator('#caruc-agrupar')).not.toBeChecked();
  const [dPdf] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.click('button:has-text("PDF")')]);
  const { PDFParse } = require('pdf-parse');
  const texto = (await new PDFParse({ data: fs.readFileSync(await dPdf.path()) }).getText()).text.replace(/\s+/g, ' ');
  expect(texto).toContain('MAPA GERAL DA UC');                           // antes: sem agrupar, o PDF não tinha mapa
  expect(texto).toMatch(/CAR — prioridade (alta|média|baixa)/);
  expect(texto).toContain('Escala 1:');
});

test('celular (390px): filtros abertos e tabela sem rolagem lateral da página', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  await gerar(page, ['caruc-focos', 'caruc-deter']);
  await page.click('#caruc-btn-filtros');
  await expect(page.locator('#caruc-filtros-grid')).toBeVisible();
  const vaza = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(vaza).toBeLessThanOrEqual(0);   // a tabela rola dentro do .table-wrap, nunca a página
  const chip = await page.locator('#caruc-btn-filtros').boundingBox();
  expect(chip.height).toBeGreaterThanOrEqual(24);
  // com o mapa do titular aberto, a página continua sem rolagem lateral
  await page.locator('#caruc-conteudo [data-fk="titular"][data-fv="Mais de um CAR nesta UC"]').first().click();
  await expect(page.locator('.caruc-mapas[data-grupo="1"] svg')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

// ── Resumo clicável (rodada 3) ────────────────────────────────────────
test('todo número clicável do resumo leva exatamente a esse número de imóveis', async ({ page }) => {
  // O quadro "Inscrições por ano e status" (368) somou alvos: mais cliques, mais tempo.
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  await gerar(page, ['caruc-focos', 'caruc-deter']);
  const alvos = await page.locator('#caruc-conteudo [data-fk]:not(.caruc-clic-zero)').evaluateAll(els =>
    els.filter(e => !e.closest('#caruc-tabela')).map(e => ({ fk: e.dataset.fk, fv: e.dataset.fv, n: +e.dataset.n })));
  expect(alvos.length).toBeGreaterThan(8);
  for (const a of alvos) {
    const el = page.locator(`#caruc-conteudo [data-fk="${a.fk}"][data-fv="${a.fv}"]`).first();
    await el.click();
    await expect(page.locator(LINHAS), `${a.fk} = ${a.fv}`).toHaveCount(a.n);
    await expect(page.locator(`#caruc-conteudo [data-fk="${a.fk}"][data-fv="${a.fv}"]`).first()).toHaveAttribute('aria-pressed', 'true');
    // clicar de novo desliga
    await page.locator(`#caruc-conteudo [data-fk="${a.fk}"][data-fv="${a.fv}"]`).first().click();
    await expect(page.locator(LINHAS)).toHaveCount(3);
  }
});

test('clicar em "titulares com mais de um CAR" filtra, rola até a relação e agrupa', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await abrir(page);
  await gerar(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  const topoAntes = await page.locator('#caruc-tabela-card').evaluate(e => e.getBoundingClientRect().top);
  expect(topoAntes).toBeGreaterThan(600);   // a relação começa fora da tela

  await page.locator('#caruc-conteudo [data-fk="titular"][data-fv="Mais de um CAR nesta UC"]').first().click();
  await expect(page.locator(LINHAS)).toHaveCount(2);
  await expect.poll(() => page.locator('#caruc-tabela-card').evaluate(e => e.getBoundingClientRect().top)).toBeLessThan(200);
  await expect(page.locator('#caruc-tabela-titulo')).toBeFocused();
  await expect(page.locator('#caruc-chips')).toContainText('Mais de um CAR nesta UC');

  // agrupamento liga sozinho com esse filtro, com o cabeçalho do titular
  await expect(page.locator('#caruc-agrupar')).toBeChecked();
  await expect(page.locator('#caruc-tabela tr.caruc-grupo-tr')).toHaveCount(1);
  await expect(page.locator('#caruc-tabela tr.caruc-grupo-tr')).toContainText('Titular nº 1 · Maria Teste · ***.456.789-** · 2 CAR(s) nesta UC · 5 no Acre');

  // desmarcar é escolha da pessoa e vale enquanto o filtro estiver lá
  await page.uncheck('#caruc-agrupar');
  await expect(page.locator('#caruc-tabela tr.caruc-grupo-tr')).toHaveCount(0);
  await expect(page.locator(LINHAS)).toHaveCount(2);

  // agrupar sem filtro nenhum: todos os titulares, cada um com seu cabeçalho
  await page.click('#caruc-limpar');
  await expect(page.locator('#caruc-agrupar')).not.toBeChecked();
  await page.check('#caruc-agrupar');
  await expect(page.locator('#caruc-tabela tr.caruc-grupo-tr')).toHaveCount(2);
  await expect(page.locator(LINHAS)).toHaveCount(3);
});

test('teclado: Enter liga o filtro do resumo', async ({ page }) => {
  await abrir(page);
  await gerar(page);
  await page.locator('#caruc-conteudo [data-fk="titular"][data-fv="Possível fracionamento"]').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(LINHAS)).toHaveCount(2);
});

test('exportação segue o filtro do clique e o agrupamento por titular', async ({ page }) => {
  await abrir(page);
  await gerar(page);
  await page.locator('#caruc-conteudo [data-fk="titular"][data-fv="Mais de um CAR nesta UC"]').first().click();
  await expect(page.locator(LINHAS)).toHaveCount(2);

  const [dCsv] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("CSV")')]);
  const csv = fs.readFileSync(await dCsv.path(), 'utf8');
  expect(csv).not.toContain('AC-B');
  expect(csv).toMatch(/AC-[AC][\s\S]*AC-[AC]/);

  const [dPdf] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.click('button:has-text("PDF")')]);
  const { PDFParse } = require('pdf-parse');
  const texto = (await new PDFParse({ data: fs.readFileSync(await dPdf.path()) }).getText()).text;
  expect(texto).toContain('Titular nº 1');
  expect(texto).toContain('Agrupado por titular');
  expect(texto).not.toContain('Comunidade Beta');

  const [dX] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.click('button:has-text("Excel")')]);
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(fs.readFileSync(await dX.path()));
  const wb = await zip.file('xl/workbook.xml').async('string');
  expect(wb).toContain('name="Titulares"');
  const strings = await zip.file('xl/sharedStrings.xml').async('string');
  expect(strings).toContain('Titular: Mais de um CAR nesta UC');
  expect(strings).not.toContain('Comunidade Beta');
});

// ── Mapa por titular (rodada 4) ───────────────────────────────────────
async function agruparMulti(page) {
  await page.locator('#caruc-conteudo [data-fk="titular"][data-fv="Mais de um CAR nesta UC"]').first().click();
  await expect(page.locator('#caruc-agrupar')).toBeChecked();
}

test('mapa do titular: polígonos numerados como as linhas, com satélite e crédito', async ({ page }) => {
  await abrir(page);
  await gerar(page);
  await agruparMulti(page);
  const mapa = page.locator('.caruc-mapas[data-grupo="1"]');
  await expect(mapa.locator('svg')).toHaveCount(2);            // sem CARs de fora pedidos: zoom + UC inteira
  await expect(mapa.locator('svg').first().locator('title')).toHaveText([/^1 · AC-[AC]$/, /^2 · AC-[AC]$/]);
  await expect.poll(() => mapa.locator('svg image').count()).toBe(2);   // satélite entrou nos dois
  expect(page.__tiles).toBeGreaterThan(0);
  // Rodapé único (js/mapa-moldura.js), o mesmo desenho que vai ao PDF:
  // crédito do fundo, referência SIRGAS 2000 e a grade UTM do 1º quadro.
  const rodape = () => page.locator('.caruc-mapa-rodape svg').first().evaluate(el => el.textContent)
  await expect.poll(rodape).toContain('Esri World Imagery')
  expect(await rodape()).toMatch(/Datum SIRGAS 2000 · grade UTM 19S \(EPSG:31979, km\)/)
  expect(await rodape()).toContain('Limite da UC')
  // grade UTM só no quadro ampliado, com rótulos em km; barra de escala nos dois
  await expect(mapa.locator('svg').first().locator('g[aria-hidden="true"] text').first()).toBeAttached()
  await expect(mapa.locator('svg').nth(1).locator('g[aria-hidden="true"]')).toHaveCount(0)
  await expect(mapa.locator('svg g[aria-label^="Escala"]')).toHaveCount(2)
  await expect(mapa.locator('svg g[aria-label="Norte"]')).toHaveCount(2)
  // o nº do polígono é o nº da linha: o 1 é o imóvel de maior área no recorte
  const pinos = await page.locator(LINHAS).evaluateAll(trs => trs.map(tr => [tr.querySelector('.caruc-pino')?.textContent, tr.querySelector('.caruc-cod')?.textContent]));
  const titulos = await mapa.locator('svg').first().locator('title').allTextContents();
  for (const [n, cod] of pinos) expect(titulos).toContain(`${n} · ${cod}`);
  // sem "Agrupar por titular", nenhum mapa
  await page.uncheck('#caruc-agrupar');
  await expect(page.locator('.caruc-mapas')).toHaveCount(0);
});

test('"Sem fundo" desenha só o vetor e não baixa ladrilho nenhum', async ({ page }) => {
  await abrir(page);
  await page.locator('label', { has: page.locator('#caruc-fundo-sem') }).click();
  await gerar(page);
  await agruparMulti(page);
  const mapa = page.locator('.caruc-mapas[data-grupo="1"]');
  await expect(mapa.locator('svg').first().locator('title')).toHaveCount(2);
  await page.waitForTimeout(300);
  await expect(mapa.locator('svg image')).toHaveCount(0);
  expect(page.__tiles).toBe(0);
  await expect.poll(() => page.locator('.caruc-mapa-rodape svg').first().evaluate(el => el.textContent)).toContain('Sem imagem de fundo');
});

test('CARs do mesmo titular fora da UC: só quando pedidos, no mapa do Acre e numa lista à parte', async ({ page }) => {
  await abrir(page);
  await gerar(page);
  expect(await page.evaluate(() => window.__rpc.filter(r => r.nome === 'car_relatorio_uc_fora').length)).toBe(0);   // não marcado → não consulta (nem registra acesso)

  await page.check('#caruc-fora');
  await page.click('#caruc-gerar');
  await page.locator(LINHAS).first().waitFor();
  const rpc = await page.evaluate(() => window.__rpc.filter(r => r.nome === 'car_relatorio_uc_fora'));
  expect(rpc).toHaveLength(1);
  expect(rpc[0].args.p_cod_imoveis.sort()).toEqual(['AC-A', 'AC-B', 'AC-C']);   // a MESMA lista do cadastro: a numeração casa
  await expect(page.locator('#caruc-resultado')).toContainText('1 CAR(s) do mesmo titular fora da UC não vieram do SICAR');

  await agruparMulti(page);
  const mapa = page.locator('.caruc-mapas[data-grupo="1"]');
  await expect(mapa.locator('svg')).toHaveCount(3);            // zoom + UC inteira + Acre
  await expect(mapa.locator('svg').nth(2).locator('title')).toContainText(['F1 · AC-FORA-1']);
  await expect(page.locator('tr.caruc-fora-tr')).toContainText('2 CAR(s)');
  await expect(page.locator('tr.caruc-fora-linha')).toHaveCount(2);
  await expect(page.locator('tr.caruc-fora-linha').nth(1)).toContainText('sem polígono no SICAR');
  await expect(page.locator('tr.caruc-fora-linha').nth(0)).toContainText('Cancelado por decisão administrativa');
  await expect(page.locator('tr.caruc-fora-linha').nth(0)).toContainText('Cancelado · última atualização no SICAR em 22/04/2026');
  await expect(page.locator('tr.caruc-fora-linha').nth(1)).not.toContainText('Cancelado ·');
  // os de fora nunca entram nos totais da UC
  await expect(page.locator(LINHAS)).toHaveCount(2);
  await expect(page.locator('.caruc-kpis')).toContainText('Imóveis na UC2');
});

test('PDF e Excel levam o mapa do titular e os CARs de fora', async ({ page }) => {
  await abrir(page);
  await page.check('#caruc-fora');
  await gerar(page);
  await agruparMulti(page);
  await expect.poll(() => page.locator('.caruc-mapas[data-grupo="1"] svg image').count()).toBe(3);

  const [dPdf] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.click('button:has-text("PDF")')]);
  const buf = fs.readFileSync(await dPdf.path());
  expect((buf.toString('latin1').match(/\/Subtype \/Image/g) || []).length).toBeGreaterThanOrEqual(4);   // os três quadros + o rodapé do mapa
  const { PDFParse } = require('pdf-parse');
  const texto = (await new PDFParse({ data: buf }).getText()).text;
  // tabela de leitura: titular/CPF só no cabeçalho do grupo; texto longo em linha própria
  expect(texto).toContain('Situação / classe');
  expect(texto).not.toContain('CPF/CNPJ (mascarado)');
  expect(texto).toMatch(/Motivo: /);
  expect(texto).toContain('AC-FORA-1');
  expect(texto).toContain('Esri World Imagery');
  expect(texto).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);

  const [dX] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.click('button:has-text("Excel")')]);
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(fs.readFileSync(await dX.path()));
  expect(await zip.file('xl/workbook.xml').async('string')).toContain('name="Fora da UC"');
  expect(await zip.file('xl/sharedStrings.xml').async('string')).toContain('AC-FORA-2');
});

test('PDF sem fundo: mapa entra sem imagem de satélite e sem crédito', async ({ page }) => {
  await abrir(page);
  await page.locator('label', { has: page.locator('#caruc-fundo-sem') }).click();
  await gerar(page);
  await agruparMulti(page);
  const [dPdf] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.click('button:has-text("PDF")')]);
  const buf = fs.readFileSync(await dPdf.path());
  expect((buf.toString('latin1').match(/\/Subtype \/Image/g) || []).length).toBeGreaterThanOrEqual(1);
  const { PDFParse } = require('pdf-parse');
  const texto = (await new PDFParse({ data: buf }).getText()).text;
  expect(texto).toContain('Situação / classe');
  expect(texto).not.toContain('Esri World Imagery');
  expect(page.__tiles).toBe(0);
});

// Aviso de CAR novo (migration 379): a análise vem pronta do banco
// (car_sicar_analises); a tela marca o imóvel, filtra e abre pelo link do aviso.
const ANALISE_B = [{ cod_imovel: 'AC-B', classe: 'alta', relacao: 'mesmo_desenho', titular: 'desconhecido',
  motivos: ['Mesmo desenho do CAR AC-VELHO, cancelado (97% de coincidência).'], criado_em: new Date().toISOString() }];

test('CAR novo da foto diária: marca o imóvel, vira filtro e ponto de atenção', async ({ page }) => {
  await page.addInitScript(a => { window.__ANALISES = a }, ANALISE_B);
  await abrir(page);
  await gerar(page);
  const b = linhaCar(page, 'AC-B');
  await expect(b).toContainText('CAR novo · Chance alta de redeclaração');
  await expect(b).toContainText('Mesmo desenho do CAR AC-VELHO');
  await expect(b).toContainText('Possível redeclaração de CAR cancelado');
  await expect(linhaCar(page, 'AC-A')).not.toContainText('CAR novo');
  const csv = await page.evaluate(() => carucCsv(_carucRel));
  expect(csv).toContain('CAR novo (foto diária)');
  expect(csv).toContain('Chance alta de redeclaração');
});

test('link do aviso abre a UC já gerada e filtrada nos CARs novos', async ({ page }) => {
  await page.addInitScript(a => { window.__ANALISES = a }, ANALISE_B);
  await abrir(page, '?uc=uc-teste&novos=1#car');
  await page.locator(LINHAS).first().waitFor({ timeout: 20_000 });
  await expect(page.locator(LINHAS)).toHaveCount(1);
  await expect(linhaCar(page, 'AC-B')).toBeVisible();
  await expect(page.locator('#caruc-chips')).toContainText('Novo nos últimos 90 dias');
});

// Possível redeclaração no ESTOQUE (migration 386): análise pronta do banco
// (vw_car_sicar_redeclaracoes_uc); o 1º cartão leva à lista e a linha diz qual cancelado.
const QUAD = (x, y, d) => ({ type: 'Polygon', coordinates: [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]] });
const REDECL_B = [{ cod_imovel: 'AC-B', cod_cancelado: 'AC-VELHO', classe: 'alta', relacao: 'mesmo_desenho', titular: 'desconhecido',
  coincidencia: 0.97, cobre_novo: 0.99, cobre_cancelado: 0.98, mesmo_tipo: true, mesmo_municipio: true,
  inscrito_em: '2021-05-10T00:00:00Z', cancelado_inscrito_em: '2016-03-01T00:00:00Z', motivos: ['Mesmo desenho do CAR AC-VELHO, cancelado (97% de coincidência).'],
  geom_imovel: QUAD(-68.5, -10.0, 0.01), geom_cancelado: QUAD(-68.5002, -10.0002, 0.0101) }];

test('redeclaração no estoque: frase direta, mesmo regra nos dois caminhos', () => {
  const f = caruc.carucRedeclFrase(REDECL_B[0]);
  expect(f).toBe('Pode redeclarar o CAR AC-VELHO, cancelado: 97% do mesmo desenho; mesmo tipo, mesmo município, inscrito 5 ano(s) depois do cancelado.');
  expect(caruc.carucRedeclFrase({ ...REDECL_B[0], relacao: 'parte_de_outro', coincidencia: 0.3, cobre_novo: 0.8, cobre_cancelado: 0.3, mesmo_municipio: false, titular: 'outro' }))
    .toMatch(/^80% da área fica dentro do CAR AC-VELHO, cancelado; mesmo tipo, município diferente, outro titular no cadastro local/);
  expect(caruc.carucRedeclClasse({ redecl: { classe: 'media' } })).toBe('media');
  expect(caruc.carucRedeclClasse({ novo: { classe: 'alta' } })).toBe('alta');
  expect(caruc.carucRedeclClasse({ novo: { classe: 'baixa' } })).toBe(null);
  const svg = caruc.carucRedeclMapaSVG(REDECL_B[0]);
  expect((svg.match(/<path /g) || []).length).toBe(2);
  expect(svg).toContain('stroke-dasharray');
});

test('redeclaração no estoque: cartão no topo filtra, a linha mostra o cancelado e os dois desenhos', async ({ page }) => {
  await page.addInitScript(r => { window.__REDECL = r }, REDECL_B);
  await abrir(page);
  await gerar(page);
  const card = page.locator('.kpi-card', { hasText: 'Possível redeclaração de CAR cancelado' });
  await expect(card).toContainText('1');
  await expect(card).toContainText('1 com chance alta');
  const b = linhaCar(page, 'AC-B');
  await expect(b).toContainText('Possível redeclaração · Chance alta');
  await expect(b).toContainText('Pode redeclarar o CAR AC-VELHO, cancelado: 97% do mesmo desenho');
  await expect(b).toContainText('Possível redeclaração de CAR cancelado');   // ponto de atenção
  await b.locator('summary', { hasText: 'Ver os dois desenhos' }).click();
  await expect(b.locator('svg.caruc-redecl-svg path')).toHaveCount(2);
  await expect(linhaCar(page, 'AC-A')).not.toContainText('Possível redeclaração');
  await card.click();
  await expect(page.locator(LINHAS)).toHaveCount(1);
  await expect(page.locator('#caruc-chips')).toContainText('Com indício de redeclaração');
  const csv = await page.evaluate(() => carucCsv(_carucRel));
  expect(csv).toContain('CAR cancelado de desenho parecido');
  expect(csv).toContain('AC-VELHO');
});

test('redeclaração: UC fora da foto diária diz "não analisado", nunca "sem indício"', async ({ page }) => {
  await abrir(page);
  await gerar(page);
  const card = page.locator('.kpi-card', { hasText: 'Possível redeclaração de CAR cancelado' });
  await expect(card).toContainText('—');
  await expect(card).toContainText('só nas UCs estaduais');
  await expect(page.locator('#caruc-btn-redecl')).toHaveCount(0);
  const v = await page.evaluate(() => CARUC_FILTROS.find(f => f.chave === 'redecl').valores(_carucRel.imoveis[0]));
  expect(v).toEqual(['Não analisado (UC fora da foto diária)']);
});

test('PDF das redeclarações: botão só com caso, lista inteira (sem os filtros) e ficha com o desenho', async ({ page }) => {
  const r = [{ ...REDECL_B[0], situacao: 'AT', tipo_imovel: 'IRU', municipio: 'Sena Madureira', area_ha: 120.5,
    area_na_uc_ha: 118.2, pct_imovel_na_uc: 98.1, tipo_cancelado: 'IRU', area_cancelado_ha: 121.3, calculado_em: '2026-12-22T10:00:00Z' }];
  await page.addInitScript(x => { window.__REDECL = x }, r);
  await abrir(page);
  await gerar(page);
  const btn = page.locator('#caruc-btn-redecl');
  await expect(btn).toContainText('PDF das redeclarações (1)');
  // um filtro que esconde o AC-B na tela não tira o caso do documento
  await page.evaluate(() => { _carucBusca = 'AC-A'; carucAtualizar() });
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), btn.click()]);
  expect(d.suggestedFilename()).toMatch(/^redeclaracao-car_resex-de-teste_\d{4}-\d{2}-\d{2}\.pdf$/);
  const buf = fs.readFileSync(await d.path());
  const { PDFParse } = require('pdf-parse');
  const texto = (await new PDFParse({ data: buf }).getText()).text.replace(/\s+/g, ' ');
  expect(texto).toContain('Possível redeclaração de CAR cancelado');
  expect(texto).toContain('RESEX de Teste');
  expect(texto).toContain('Pode redeclarar o CAR AC-VELHO, cancelado: 97% do mesmo desenho');
  expect(texto).toContain('Chance alta');
  expect(texto).toContain('Imóvel rural (IRU)');
  expect(texto).toContain('121,30 ha');
  expect(texto).toContain('98,1% do imóvel');
  expect(texto).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);   // nenhum CPF
  expect(buf.toString('latin1')).toMatch(/\/Subtype\s*\/Image/);   // o desenho dos dois CARs
});

test('link do Painel das UCs (?redecl=1) abre a lista de possíveis redeclarações', async ({ page }) => {
  await page.addInitScript(r => { window.__REDECL = r }, REDECL_B);
  await abrir(page, '?uc=uc-teste&redecl=1#car');
  await page.locator(LINHAS).first().waitFor({ timeout: 20_000 });
  await expect(page.locator(LINHAS)).toHaveCount(1);
  await expect(linhaCar(page, 'AC-B')).toBeVisible();
});

test('Inscrito entre: período fechado, aberto, sem data e atalhos', () => {
  const v = caruc.carucPeriodoValor('2026-07-01', '2026-12-21');
  expect(v).toBe('2026-07-01|2026-12-21');
  expect(caruc.carucPeriodoValor('2026-12-21', '2026-07-01')).toBe(v); // datas trocadas viram a ordem certa
  expect(caruc.carucPeriodoTexto(v)).toBe('01/07/2026 a 21/12/2026');
  expect(caruc.carucPeriodoTexto('2026-07-01|')).toBe('a partir de 01/07/2026');
  expect(caruc.carucNoPeriodo({ data_inscricao: '2026-07-01' }, v)).toBe(true);
  expect(caruc.carucNoPeriodo({ data_inscricao: '2026-12-21' }, v)).toBe(true);
  expect(caruc.carucNoPeriodo({ data_inscricao: '2026-06-30' }, v)).toBe(false);
  expect(caruc.carucNoPeriodo({ data_inscricao: null }, v)).toBe(false);
  expect(caruc.carucPeriodoAtalho('ano', '2026-12-21')).toBe('2026-01-01|2026-12-21');
  expect(caruc.carucPeriodoAtalho('6m', '2026-12-21')).toBe('2026-06-21|2026-12-21');
  expect(caruc.carucPeriodoAtalho('mes', '2026-12-21')).toBe('2026-11-22|2026-12-21');
  const filtrados = caruc.carucFiltrar([{ cod: 'X', data_inscricao: '2026-08-10' }, { cod: 'Y', data_inscricao: '2020-01-01' }], { inscrito: v }, '');
  expect(filtrados.map(i => i.cod)).toEqual(['X']);
  expect(caruc.carucDescreverFiltros({ inscrito: v }, '')).toEqual(['Inscrito entre: 01/07/2026 a 21/12/2026']);
});

test('Inscrito entre na tela: recorta a relação, vira chip, vai para a exportação e abre pelo link', async ({ page }) => {
  await abrir(page);
  await gerar(page);
  const total = await page.locator(LINHAS).count();
  await page.fill('#caruc-per-de', '2010-01-01');
  await page.dispatchEvent('#caruc-per-de', 'change');
  await expect(page.locator(LINHAS)).toHaveCount(1);
  await expect(linhaCar(page, 'AC-A')).toBeVisible();
  await expect(page.locator('#caruc-chips')).toContainText('Inscrito entre: a partir de 01/01/2010');
  const rel = await page.evaluate(() => { const r = _carucRelAtual(); return { filtros: r.filtros, n: r.imoveis.length } });
  expect(rel.filtros).toContain('Inscrito entre: a partir de 01/01/2010'); // PDF e Excel escrevem rel.filtros
  expect(rel.n).toBe(1);
  await page.locator('#caruc-chips .caruc-chip').first().click();
  await expect(page.locator(LINHAS)).toHaveCount(total);
  await expect(page.locator('#caruc-per-de')).toHaveValue('');

  const p2 = await page.context().newPage();
  await abrir(p2, '?uc=uc-teste&inscrito_de=2015-06-01&inscrito_ate=2015-06-01#car');
  await p2.locator(LINHAS).first().waitFor({ timeout: 20_000 });
  await expect(p2.locator(LINHAS)).toHaveCount(1);
  await expect(p2.locator('#caruc-per-ate')).toHaveValue('2015-06-01');
  await expect(p2.locator('#caruc-per-atalhos [aria-pressed="true"]')).toHaveCount(0);
});
