-- Até 01/06 é teste; o que vem depois é viagem de verdade e tem de ficar intacta.
\set corte '2026-06-01 00:00+00'
CREATE FUNCTION t_ok(p boolean, p_nome text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF p IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', p_nome; END IF; RAISE NOTICE 'ok  %', p_nome; END $$;
CREATE FUNCTION t_erro(p_sql text, p_parte text, p_nome text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
  BEGIN EXECUTE p_sql; EXCEPTION WHEN OTHERS THEN PERFORM t_ok(SQLERRM LIKE '%' || p_parte || '%', p_nome || ' [' || left(SQLERRM, 60) || ']'); RETURN; END;
  RAISE EXCEPTION 'FALHOU: % (não recusou)', p_nome; END $$;
-- Retrato de todas as tabelas, sem a cópia: igual antes e depois = nada mudou
CREATE FUNCTION t_retrato() RETURNS text LANGUAGE plpgsql AS $$ DECLARE t text; h text; r text := ''; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('frota_limpeza_copia', 'frota_cadastro_copia', 't_push', 't_guarda') ORDER BY 1 LOOP
    EXECUTE format('SELECT md5(coalesce(string_agg(x::text, ''|'' ORDER BY x::text), '''')) FROM %I x', t) INTO h; r := r || t || ':' || h || E'\n'; END LOOP; RETURN r; END $$;
CREATE FUNCTION u(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT md5(p)::uuid $$;

INSERT INTO frota_motoristas VALUES (u('m1'), 'Motorista A');
INSERT INTO frota_veiculos (id, placa, medidor, hodometro_km, horimetro_horas, status) VALUES (u('v1'), 'TST0001', 'hodometro', 9900, 0, 'em_viagem'), (u('v2'), 'TST0002', 'hodometro', 7000, 0, 'disponivel'), (u('v3'), 'TST0003', 'hodometro', 500, 0, 'em_manutencao'), (u('barco'), 'BARCO', 'horimetro', 0, 1000, 'disponivel');
INSERT INTO frota_veiculo_motoristas VALUES (u('barco'), u('m1')), (u('v1'), u('m1'));
INSERT INTO frota_contratos_combustivel VALUES (u('c1'), 1000);
INSERT INTO frota_viagens (id, destino, status, veiculo_id, motorista_id, km_saida, km_chegada, viagem_pai_id, criado_em) VALUES
  (u('t1'), 'teste', 'concluida', u('v1'), u('m1'), 9000, 9900, NULL, '2026-05-01'), (u('t2'), 'teste filha', 'aprovada', u('v2'), u('m1'), NULL, NULL, u('t1'), '2026-05-02'),
  (u('t3'), 'teste barco', 'recusada', u('barco'), NULL, NULL, NULL, NULL, '2026-05-03'), (u('real'), 'de verdade', 'concluida', u('v2'), u('m1'), 5000, 5100, NULL, '2026-06-10');
INSERT INTO frota_viagem_passageiros VALUES (u('p1'), u('t1'), 'Pessoa', 'dado de saúde'), (u('p2'), u('real'), 'Outra', 'fica');
INSERT INTO frota_abastecimentos (id, veiculo_id, viagem_id, medida_no_abastecimento, valor_total, valor_ajustado, status, contrato_id, criado_em) VALUES
  (u('a1'), u('v1'), u('t1'), 9500, 300, 250, 'validado', u('c1'), '2026-05-01'), (u('a2'), u('v2'), NULL, 7000, 90, NULL, 'pendente', NULL, '2026-05-02'), (u('a3'), u('v2'), u('real'), 5050, 100, NULL, 'validado', u('c1'), '2026-06-10');
INSERT INTO frota_planos_manutencao VALUES (u('pl'), u('v1'), 'óleo', 9000, '2026-05-01', '2026-05-01');
INSERT INTO frota_ordens_servico (id, veiculo_id, plano_id, status, km_veiculo, criado_em) VALUES (u('o1'), u('v1'), u('pl'), 'concluida', 9000, '2026-05-01'), (u('o2'), u('v3'), NULL, 'aberta', 1, '2026-05-02');
UPDATE frota_veiculos SET status = 'em_viagem' WHERE id = u('v1');
INSERT INTO frota_os_itens (id, os_id, quantidade, valor_unitario) VALUES (u('i1'), u('o1'), 2, 50);
INSERT INTO frota_comunicados_manutencao (id, veiculo_id, os_id, viagem_id, criado_em) VALUES (u('k1'), u('v1'), u('o1'), u('t1'), '2026-05-01');
INSERT INTO frota_inspecoes VALUES (u('n1'), u('t1'), u('v1'), u('m1'), u('k1')), (u('n2'), u('real'), u('v2'), u('m1'), NULL);
INSERT INTO frota_inspecao_itens VALUES (u('ni1'), u('n1'), 'pneu'), (u('ni2'), u('n2'), 'pneu');
INSERT INTO notificacoes VALUES (u('s1'), 'frota', jsonb_build_object('subtipo', 'viagem_aprovada', 'viagem_id', u('t1')), '2026-05-01'), (u('s2'), 'frota', jsonb_build_object('subtipo', 'viagem_solicitada', 'viagem_id', u('sumida')), '2026-05-01'),
  (u('s3'), 'frota', jsonb_build_object('subtipo', 'lembrete_viagem', 'viagem_id', u('t2')), '2026-06-09'), (u('s4'), 'frota', jsonb_build_object('subtipo', 'viagem_aprovada', 'viagem_id', u('real')), '2026-06-10'),
  (u('s5'), 'frota', '{"subtipo": "vencimento"}', '2026-05-01'), (u('s6'), 'projeto', jsonb_build_object('subtipo', 'viagem_x'), '2026-05-01');
INSERT INTO notificacoes_historico VALUES (u('h1'), u('s1')), (u('h2'), u('s4'));
TRUNCATE t_push;
CREATE TABLE t_guarda (nome text PRIMARY KEY, v text);
INSERT INTO t_guarda SELECT 'antes', NULL; UPDATE t_guarda SET v = t_retrato() WHERE nome = 'antes';
\set certo '{"viagens": 3, "abastecimentos": 2, "comunicados": 1, "inspecoes": 1, "ordens_servico": 2, "planos": 1, "veiculos": 1}'

SELECT t_ok((_frota_limpar_testes(:'corte', NULL, true, ARRAY[u('barco')]) - 'previa' - 'avisos') = :'certo'::jsonb, 'prévia mostra os números certos');
SELECT t_ok((_frota_limpar_testes(:'corte')->>'avisos')::int = 3, 'prévia conta os avisos de teste, inclusive o de viagem que já não existe');
SELECT t_ok(t_retrato() = (SELECT v FROM t_guarda WHERE nome = 'antes') AND NOT EXISTS (SELECT 1 FROM frota_limpeza_copia), 'prévia não apaga nem copia nada');
SELECT t_erro(format('SELECT _frota_limpar_testes(%L, %L)', :'corte', '{"viagens": 2}'), 'a lista mudou', 'lista diferente da aprovada é recusada');
SELECT t_erro(format('SELECT _frota_limpar_testes(%L, %L, false)', :'corte', :'certo'), 'a lista mudou', 'opção diferente da aprovada é recusada');
BEGIN; UPDATE frota_viagens SET status = 'em_andamento' WHERE id = u('t2');
SELECT t_erro(format('SELECT _frota_limpar_testes(%L, %L, true, ARRAY[u(''barco'')])', :'corte', :'certo'), 'em andamento', 'viagem em andamento segura tudo'); ROLLBACK;
BEGIN; UPDATE frota_abastecimentos SET viagem_id = u('t1') WHERE id = u('a3');
SELECT t_erro(format('SELECT _frota_limpar_testes(%L, %L, true, ARRAY[u(''barco'')])', :'corte', :'certo'), 'foreign key', 'registro novo ligado a um de teste segura tudo'); ROLLBACK;
SELECT t_ok(t_retrato() = (SELECT v FROM t_guarda WHERE nome = 'antes'), 'recusas não mudaram nada');

SELECT t_ok((_frota_limpar_testes(:'corte', :'certo', true, ARRAY[u('barco')], jsonb_build_object(u('v3'), 123))->>'frota_viagens')::int = 3, 'limpeza roda');
SELECT t_ok((SELECT array_agg(id) FROM frota_viagens) = ARRAY[u('real')] AND (SELECT count(*) FROM frota_viagem_passageiros) = 1 AND (SELECT count(*) FROM frota_inspecao_itens) = 1, 'fica só a viagem de verdade, com passageiro e conferência');
SELECT t_ok((SELECT array_agg(id) FROM frota_abastecimentos) = ARRAY[u('a3')] AND (SELECT saldo_atual FROM frota_contratos_combustivel) = 900, 'saldo do contrato volta, menos o abastecimento de verdade');
SELECT t_ok((SELECT count(*) FROM frota_ordens_servico) + (SELECT count(*) FROM frota_planos_manutencao) + (SELECT count(*) FROM frota_comunicados_manutencao) + (SELECT count(*) FROM frota_os_itens) = 0, 'manutenção de teste sai');
SELECT t_ok((SELECT array_agg(id ORDER BY id) FROM notificacoes) = (SELECT array_agg(x ORDER BY x) FROM unnest(ARRAY[u('s4'), u('s5'), u('s6')]) x), 'ficam o aviso da viagem de verdade, o de vencimento e o de outro módulo');
SELECT t_ok((SELECT string_agg(placa || ' ' || hodometro_km || ' ' || status, ', ' ORDER BY placa) FROM frota_veiculos) = 'TST0001 0 disponivel, TST0002 5100 disponivel, TST0003 123 disponivel', 'medidor: zero, última leitura de verdade ou a informada; veículos livres');
SELECT t_ok((SELECT count(*) FROM frota_motoristas) = 1 AND (SELECT count(*) FROM frota_veiculo_motoristas) = 1, 'motoristas ficam');
SELECT t_ok((SELECT ultimo FROM frota_abast_contador) = 3 AND (SELECT ultimo FROM frota_os_contador) = 0, 'numeração segue do que sobrou');
SELECT t_ok(NOT EXISTS (SELECT 1 FROM frota_limpeza_copia WHERE registro::text LIKE '%saúde%'), 'dado de saúde não vai para a cópia');
SELECT t_erro(format('SELECT _frota_limpar_testes(%L, %L)', :'corte', '{"planos": 0, "viagens": 0, "veiculos": 0, "inspecoes": 0, "comunicados": 0, "abastecimentos": 0, "ordens_servico": 0}'), 'já existe uma cópia', 'segunda limpeza não passa por cima da cópia');
SELECT t_ok(NOT has_table_privilege('authenticated', 'frota_limpeza_copia', 'SELECT') AND NOT has_function_privilege('authenticated', '_frota_limpeza_desfazer()', 'EXECUTE')
  AND NOT has_function_privilege('service_role', '_frota_limpar_testes(timestamptz, jsonb, boolean, uuid[], jsonb)', 'EXECUTE'), 'app e mesa não leem a cópia nem chamam as funções');

BEGIN; INSERT INTO frota_ordens_servico (id, veiculo_id, codigo) VALUES (u('nova'), u('v2'), 'OS-2026-0001');
UPDATE frota_limpeza_copia SET registro = registro || '{"codigo": "OS-2026-0001"}' WHERE tabela = 'frota_ordens_servico' AND registro->>'id' = u('o1')::text;
SELECT t_erro('SELECT _frota_limpeza_desfazer()', 'duplicate key', 'volta com código já reutilizado é recusada'); ROLLBACK;
SELECT t_ok(_frota_limpeza_desfazer() IS NOT NULL, 'volta atrás roda');
UPDATE frota_viagem_passageiros SET necessidade_especifica = 'dado de saúde' WHERE id = u('p1');
UPDATE frota_veiculos SET status = 'em_viagem' WHERE id = u('v1'); UPDATE frota_veiculos SET status = 'em_manutencao' WHERE id = u('v3');
SELECT t_ok(t_retrato() = (SELECT v FROM t_guarda WHERE nome = 'antes'), 'depois da volta, todas as tabelas ficam idênticas ao que eram');
SELECT t_ok(NOT EXISTS (SELECT 1 FROM t_push) AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE NOT tgisinternal AND tgenabled = 'D'), 'a volta não reenvia aviso e religa os gatilhos');
SELECT t_erro('SELECT _frota_limpeza_desfazer()', 'não há cópia', 'segunda volta é recusada');
