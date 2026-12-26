-- Conferências da 416. As funções t_* são as de 10_fechar_banco.sql.
SELECT setval('t_ok', 1, false);
SELECT t_sou(3);
\set A '\'00000000-0000-0000-0001-000000000001\''
\set B '\'00000000-0000-0000-0001-000000000002\''
CREATE FUNCTION t_camp(p_coleta uuid) RETURNS text LANGUAGE sql AS $$ SELECT k.nome || ' ' || k.rotulo || ' ' || k.ordem FROM agua_coletas c JOIN agua_campanhas k ON k.id = c.campanha_id WHERE c.id = p_coleta $$;

-- ── série histórica ──
SELECT t('março e setembro de 2023 viraram campanhas diferentes', (SELECT string_agg(t_camp(id), ' | ' ORDER BY data_coleta) FROM agua_coletas WHERE codigo_amostra IN ('S-286-1', 'S-314-1'))
  = 'mar/2023 13º período, 1ª campanha primeira | set/2023 14º período, 1ª campanha terceira');
SELECT t('nenhum ponto repetido na mesma campanha', NOT EXISTS (SELECT 1 FROM agua_coletas WHERE linha_origem_planilha IS NOT NULL GROUP BY ponto_id, campanha_id HAVING count(*) > 1));
SELECT t('coleta antiga só com medidas de campo é religada e continua completa', EXISTS (SELECT 1 FROM agua_coletas c JOIN agua_campanhas k ON k.id = c.campanha_id
  WHERE c.linha_origem_planilha = 47 AND c.status = 'completo' AND c.dbo IS NULL AND k.periodo = 3 AND k.numero = 1));
SELECT t('a regra do laudo vazio voltou', (SELECT count(*) = 1 AND bool_and(NOT convalidated AND pg_get_constraintdef(oid) LIKE '%descarga_liquida%')
  FROM pg_constraint WHERE conname = 'ck_agua_completo_exige_dado_lab'));
SELECT t('a mudança ficou na trilha, com o motivo', EXISTS (SELECT 1 FROM trilha_auditoria WHERE tabela = 'agua_coletas' AND operacao = 'UPDATE' AND justificativa LIKE 'Migration 416%'));
SELECT t('ordem no tempo é o mês', (SELECT string_agg(nome, ' ' ORDER BY mes) FROM agua_campanhas WHERE ano = 2017) = 'jan/2017 abr/2017 jul/2017 nov/2017');

-- ── a data diz a campanha ──
SELECT t('app: dezembro é a 2ª campanha do 20º período, mesmo que o aparelho diga outra', t_envia(t_p(7, '{"data_coleta": "2026-12-09"}'))->>'situacao' = 'gravada' AND t_camp((t_c(7)).id) = 'dez/2026 20º período, 2ª campanha quarta');
SELECT t('app: não precisa mandar campanha', t_envia(t_p(8, '{"data_coleta": "2027-03-02"}') - 'campanha_ano' - 'campanha_ordem')->>'situacao' = 'gravada' AND t_camp((t_c(8)).id) = 'mar/2027 21º período, 1ª campanha primeira');
SELECT t('app: janeiro ainda é a campanha de dezembro', t_envia(t_p(9, '{"data_coleta": "2027-01-12"}'))->>'situacao' = 'gravada' AND (t_c(9)).campanha_id = (t_c(7)).campanha_id);
SELECT t_sou(1);
SELECT t('app: corrigir a data muda a campanha', t_envia(t_p(7, '{"data_coleta": "2026-09-30", "corrigida": true}'))->>'situacao' = 'corrigida' AND t_camp((t_c(7)).id) LIKE 'set/2026%');
SELECT t('app: sem data é recusado', t_envia(t_p(5) - 'data_coleta')->>'erro' LIKE 'agua: Faltou a data%');
SELECT t_sou(3);
SELECT t('mesa: corrigir a data muda a campanha', t_mesa((t_c(8)).id, '{"data_coleta": "2026-12-20"}') = 'ok:1' AND t_camp((t_c(8)).id) LIKE 'dez/2026%');
SELECT t('mesa: na série da planilha a campanha fica', t_mesa(id, '{"data_coleta": "2023-06-10"}') = 'ok:1' AND t_camp(id) LIKE 'mar/2023%') FROM agua_coletas WHERE codigo_amostra = 'S-286-2';
SELECT t('mesa: outra correção não mexe na campanha', t_mesa(id, '{"ph": 7.5}') = 'ok:1' AND t_camp(id) LIKE 'mar/2024%') FROM agua_coletas WHERE codigo_amostra = 'S-340-1';

-- ── aparelhos antigos, que gravam direto com a campanha errada ──
CREATE FUNCTION t_antiga() RETURNS text LANGUAGE plpgsql AS $$ BEGIN RETURN (SELECT t_camp(id) || ' ' || ph FROM agua_coletas WHERE uuid_cliente = '00000000-0000-0000-00aa-0000000000b1'); END $$;
SELECT t_sou(1);
SELECT t('antigo: upsert da campanha não dá erro nem muda o nome dela', t_cli('INSERT INTO agua_campanhas (ano, ordem, periodo, numero, mes) VALUES (2026, ''segunda'', 99, 1, ''2026-01-01'') ON CONFLICT (ano, ordem) DO UPDATE SET ano = EXCLUDED.ano') = 'ok:1'
  AND t_n('agua_campanhas WHERE rotulo = ''19º período, 2ª campanha'' AND nome = ''jun/2026''') = 1);
SELECT t('antigo: campanha nova não aceita número inventado', t_cli('INSERT INTO agua_campanhas (ano, ordem, periodo, numero, mes) VALUES (2029, ''terceira'', 99, 2, ''2026-01-01'')') = 'ok:1' AND t_n('agua_campanhas WHERE ano = 2029 AND rotulo = ''26º período, 1ª campanha'' AND nome = ''set/2029''') = 1);
SELECT t('antigo: coleta entra na campanha da data', t_cli('INSERT INTO agua_coletas (uuid_cliente, ponto_id, campanha_id, data_coleta, coletor_id, ph) SELECT ''00000000-0000-0000-00aa-0000000000b1'', ''00000000-0000-0000-0001-000000000001'', id, ''2026-10-02'', auth.uid(), 6 FROM agua_campanhas WHERE ano = 2026 AND ordem = ''segunda''') = 'ok:1'
  AND t_antiga() LIKE 'set/2026%');
SELECT t('antigo: correção não troca a campanha', t_cli('UPDATE agua_coletas SET ph = 6.1, data_coleta = data_coleta, campanha_id = (SELECT id FROM agua_campanhas WHERE ano = 2026 AND ordem = ''segunda'') WHERE uuid_cliente = ''00000000-0000-0000-00aa-0000000000b1''') = 'ok:1'
  AND t_antiga() LIKE 'set/2026%6.1');

-- ── régua por época ──
SELECT t_sou(3);
CREATE FUNCTION t_regua(p uuid, o text) RETURNS text LANGUAGE sql AS $$ SELECT base || ' ' || round(mediana) FROM vw_agua_baseline_ponto WHERE ponto_id = p AND ordem = o::ordem_campanha_agua AND parametro = 'turbidez' $$;
SELECT t('ponto com histórico usa a própria época', t_regua(:A, 'primeira') LIKE 'ponto_campanha 20%' AND t_regua(:A, 'terceira') LIKE 'ponto_campanha 5%');
SELECT t('ponto com pouco histórico usa o rio na mesma época', t_regua(:B, 'primeira') LIKE 'rio_campanha 20%' AND t_regua(:B, 'terceira') LIKE 'rio_campanha 5%');
SELECT t('época sem histórico nenhum cai no ponto inteiro', t_regua(:A, 'quarta') LIKE 'ponto %');
SELECT t('200 em setembro alerta, em março não', agua_avaliar_coleta(:A, 'terceira', '{"turbidez": 200}') @> '[{"parametro": "turbidez", "tipo": "atipico", "base": "ponto_campanha"}]'
  AND agua_avaliar_coleta(:A, 'primeira', '{"turbidez": 200}') = '[]');
UPDATE agua_coletas SET turbidez = 90000, excluido_em = now() WHERE codigo_amostra = 'S-437-1';
SELECT t('coleta excluída não entra na régua', t_n('vw_agua_valores_longos WHERE valor = 90000') = 0);

-- ── CONAMA ──
INSERT INTO agua_coletas (id, ponto_id, data_coleta, ph, od, dbo, turbidez, fosforo_total, coliformes_termotolerantes, status, codigo_amostra, censurados) VALUES
  ('00000000-0000-0000-0006-000000000001', :A, '2028-03-01', 7, 6, 2, 50, 0.025, 0.5, 'completo', 'K1', '{"coliformes_termotolerantes": 1}'),
  ('00000000-0000-0000-0006-000000000002', :A, '2028-06-01', 7, 6, 2, NULL, NULL, NULL, 'completo', 'K2', '{}'),
  ('00000000-0000-0000-0006-000000000003', :A, '2028-09-01', 5, 6, 2, NULL, NULL, NULL, 'completo', 'K3', '{}');
CREATE FUNCTION t_conama(cod text) RETURNS text LANGUAGE sql AS $$ SELECT concat_ws(' ', COALESCE(conama_conforme::text, 'nulo'), conama_avaliados, conama_limites, cardinality(conama_violacoes)) FROM vw_agua_coletas_detalhe WHERE codigo_amostra = cod $$;
SELECT t('conforme só com os seis medidos', t_conama('K1') = 'true 6 6 0');
SELECT t('faltando parâmetro é parcial, não conforme', t_conama('K2') = 'nulo 3 6 0');
SELECT t('violação vale mesmo com parâmetro faltando', t_conama('K3') = 'false 3 6 1');
INSERT INTO agua_pontos_coleta (id, nome, classe_enquadramento) VALUES ('00000000-0000-0000-0001-000000000003', 'Ponto classe 1', 'classe_1');
INSERT INTO agua_coletas (ponto_id, data_coleta, ph, codigo_amostra) VALUES ('00000000-0000-0000-0001-000000000003', '2028-03-01', 7, 'K4');
SELECT t('classe sem limites: sem violação e sem total', t_conama('K4') = 'nulo 0');

-- ── painel público ──
CREATE FUNCTION t_anon(p_sql text) RETURNS text LANGUAGE plpgsql AS $$ DECLARE r text; m text; BEGIN
  SET LOCAL ROLE anon; EXECUTE p_sql INTO r; RESET ROLE; RETURN r; EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS m = MESSAGE_TEXT; RESET ROLE; RETURN m; END $$;
SELECT t('visitante vê a campanha, a avaliação e o "menor que"', t_anon('SELECT concat_ws('' '', campanha_nome, campanha_rotulo, conama_avaliados, conama_limites, censurados) FROM agua_publico_coletas() WHERE censurados <> ''{}''')
  = 'mar/2028 23º período, 1ª campanha 6 6 {"coliformes_termotolerantes": 1}');
SELECT t('painel público e mesa dizem o mesmo', (SELECT count(*) FROM agua_publico_coletas()) = (SELECT count(*) FROM vw_agua_coletas_detalhe)
  AND NOT EXISTS (SELECT iqa, iqa_faixa, conama_violacoes, campanha_mes FROM agua_publico_coletas() EXCEPT ALL SELECT iqa, iqa_faixa, conama_violacoes, campanha_mes FROM vw_agua_coletas_detalhe));
SELECT t('visitante não lê tabela nem função de dentro', t_anon('SELECT count(*)::text FROM agua_campanhas') LIKE 'permission denied%' AND t_anon('SELECT count(*)::text FROM vw_agua_coletas_detalhe') LIKE 'permission denied%'
  AND NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.proname IN ('_agua_campanha_da_data', 'agua_coletas_campanha', 'agua_campanhas_identificar', 'agua_conama_avaliados') AND has_function_privilege('anon', p.oid, 'EXECUTE')));
-- os dias que o rodar.sh compara com o app
INSERT INTO agua_campanhas (ano, ordem) SELECT a, o FROM generate_series(2025, 2028) a, unnest(enum_range(NULL::ordem_campanha_agua)) o ON CONFLICT DO NOTHING;
SELECT (currval('t_ok') - 1) || ' conferências da 416 passaram';
