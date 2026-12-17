// ── SIGUC-AC · Biomonitor — incubação média nunca negativa (migration 371) ──
// Executar: npx playwright test tests/biomonitor-incubacao-media.test.js --trace off
//
// Uma eclosão gravada com nascimento em 21/10/0026 (ano "26") derrubava a
// incubação média da temporada 2026/2027 para -4938 dias em bio_dados_aba,
// bio_relatorio_completo e bio_analise_detalhada. Estes testes travam:
//   1. as três funções usam a MESMA regra (bio_incubacao_dias_valido,
//      20–200 dias) e devolvem quantos intervalos foram ignorados;
//   2. o formulário de eclosão do app recusa ano impossível e data futura
//      e pede confirmação fora de 20–200 dias;
//   3. as três telas mostram os ignorados.
// A conferência contra produção está registrada no cabeçalho da 371
// (antes: -4938 nas três; depois: 65 dias, 0 ignorados).

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const ler = p => fs.readFileSync(path.join(raiz, p), 'utf8');

test('migration 371: regra única de 20–200 dias nas três funções', () => {
  const sql = ler('supabase/migrations/371_biomonitor_incubacao_media_plausivel.sql');
  expect(sql).toMatch(/CASE WHEN p_dias BETWEEN 20 AND 200 THEN p_dias END/);
  for (const fn of ['bio_dados_aba', 'bio_relatorio_completo', 'bio_analise_detalhada']) {
    expect(sql).toContain(`pg_get_functiondef('public.${fn}(`);
  }
  // Uma troca da conta pela regra única em cada função.
  const usos = sql.match(/\$p\$[^$]*bio_incubacao_dias_valido\(e\.data_nascimento - n\.data_encontro\)/g) || [];
  expect(usos.length).toBe(3);
  expect(sql).toContain("'incubacao_ignorados'");
  expect(sql).toContain("'ignorados'");
  // kpis do relatório já usa 98 de 100 argumentos: campo novo vai no || jsonb_build_object
  expect(sql).toMatch(/total_ovos_ninho_perdido\)\(\\s\+\\\) FROM agg a\)/);
});

test('formulário de eclosão confere a data de nascimento', () => {
  const src = ler('js/biomonitor-quelonios.js');
  const m = src.match(/function bioEclosaoConferirData\([\s\S]*?\n}\n/);
  expect(m).not.toBeNull();
  const conferir = new Function(`${m[0]}; return bioEclosaoConferirData`)();
  const hoje = '2026-12-17';

  // O caso real: ano "0026"
  expect(conferir('0026-10-21', '2026-08-16', hoje).erro).toMatch(/Ano 0026/);
  expect(conferir('2027-12-01', '2026-08-16', hoje).erro).toMatch(/futuro/);
  expect(conferir('2026-10-21', '2026-08-16', hoje)).toEqual({ dias: 66 });
  expect(conferir('2026-08-10', '2026-08-16', hoje).aviso).toMatch(/ANTES do encontro/);
  expect(conferir('2026-08-26', '2026-08-16', hoje).aviso).toMatch(/fora do esperado/);
  expect(conferir('2026-10-21', null, hoje)).toEqual({});
  // a confirmação é chamada antes de gravar
  expect(src).toMatch(/const conf = bioEclosaoConferirData\(data, ninho\.data_encontro\)/);
});

test('as três telas mostram os intervalos ignorados', () => {
  expect(ler('pages/relatorios-biomonitor.html')).toContain('k.incubacao_ignorados');
  expect(ler('js/biomonitor-quelonios.js')).toContain('data.incubacao_ignorados');
  expect(ler('js/biomonitor-analise.js')).toContain('inc.ignorados');
});
