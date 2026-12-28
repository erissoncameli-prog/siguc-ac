// Dados INVENTADOS, no formato e no tamanho de bio_relatorio_completo (41 praias, nomes compridos), para os testes de impressão.
const nomes = ['do Espinheiro/Açaí', 'da Curva Grande de Baixo', 'do Porto Luiz', 'da Onça de Cima', 'Berçário Modelo 01', 'do Temporal', 'da Samaúma', 'do Balseiro']
const praias = Array.from({ length: 41 }, (_, i) => ({
  praia_id: 'p' + i, praia_nome: `Praia ${nomes[i % 8]} ${i + 1}`, praia_codigo: 'PRTEMP' + (i + 1), uc_nome: null, uc_sigla: null, ninhos_total: 14 + i, eclodidos: i % 5, perdidos: i % 3, filhotes_vivos: 60 + i * 3,
  taxa_eclosao_pct: i % 5 ? 64.3 : null, media_ovos: 21.4, dist_rio_media_m: 32.5, comprimento_m: 850, densidade_ninhos_km: 12.4, ninhos_recebidos: i % 4, com_predacao: i % 2 }))
const esp = ['tracaja', 'tartaruga', 'pitiU']
module.exports = {
  por_uc: null, por_ano: [{ ano: 2026, ninhos: 568, filhotes: 2189, eclodidos: 147, taxa_eclosao_pct: 66.9 }],
  por_mes: [6, 7, 8, 9, 10].map(m => ({ mes: `2026-${String(m).padStart(2, '0')}`, ninhos: 80 + m, filhotes: m * 30, eclodidos: m, media_ovos: 21.5 })),
  por_praia: praias,
  por_especie: esp.map((e, i) => ({ especie: e, total: 500 >> i, eclodidos: 120 >> i, perdidos: 9 >> i, transferidos: 400 >> i, filhotes_vivos: 2000 >> i, filhotes_mortos: 100 >> i, ovos_nao_nascidos: 700 >> i, filhotes_anomalia: 3 >> i,
    media_ovos_postura: 21.5, taxa_eclosao_pct: 66.9, eficiencia_pct: 62.1, incubacao_media_dias: 62, incubacao_ignorados: 1, dist_rio_media_m: 30.2, temp_media_c: 30.1 })),
  por_monitor: Array.from({ length: 12 }, (_, i) => ({ monitor_id: 'm' + i, monitor_nome: `Monitora de Nome Bastante Comprido ${i + 1}`, grupo_nome: 'Grupo Modelo do Alto Rio', ninhos: 40 + i, eclodidos: 10 + i, filhotes_vivos: 150 + i, taxa_eclosao_pct: 66.1 })),
  predacao_fases: { incubacao: 10, eclosao: 2, soltura: 0 }, anomalia_por_tipo: [{ tipo: 'casco', n_eclosoes: 2 }], ocorrencias_tipos: null,
  biometria_serie: [1, 2, 3].map(i => ({ data: `2026-1${i > 2 ? 2 : i - 1}-05`, comp_medio: 4 + i / 5, peso_medio: 15 + i, n_amostrados: 20 })),
  ganho_por_bercario: esp.slice(0, 2).map(e => ({ especie: e, bercario_nome: 'Berçário de Nome Comprido 01', n_comp: 12, n_peso: 12, delta_comp: 0.8, delta_peso: 4.2 })),
  descartes_por_causa: ['predacao', 'natural', 'humana'].map((causa, i) => ({ causa, qtd: 200 - i * 60 })), descartes_por_etapa: ['registro', 'visita'].map((etapa, i) => ({ etapa, qtd: 26 + i * 200 })),
  crescimento_por_especie: esp.slice(0, 2).flatMap(e => [1, 2, 3].map(i => ({ especie: e, data: `2026-1${i - 1}-10`, comp_medio: 4 + i / 4, peso_medio: 14 + i }))),
  taxa_soltura_por_especie: esp.slice(0, 2).map(e => ({ especie: e, entrada: 1000, soltos: 980, taxa_pct: 98 })),
  taxa_soltura_por_bercario: [0, 1, 2, 3].map(i => ({ especie: esp[i % 2], bercario_nome: 'Berçário de Nome Comprido 0' + (i + 1), entrada: 500, soltos: 490, taxa_pct: 98 })),
  bercario_soltos_por_especie: esp.map(e => ({ especie: e, total: 700, direto_rio: 40, via_bercario: 660 })), ninhos_destruidos_por_causa: [{ causa: 'predacao', n: 12 }],
}
