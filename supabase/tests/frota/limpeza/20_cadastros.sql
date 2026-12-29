-- Limpeza dos cadastros (migration 459). Roda depois do 10_limpeza.sql, com os dados inventados de volta no lugar.
CREATE TABLE frota_fontes_recurso (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), codigo text, criado_em timestamptz DEFAULT now());
ALTER TABLE frota_contratos_combustivel ADD fonte_recurso_id uuid REFERENCES frota_fontes_recurso(id), ADD criado_em timestamptz DEFAULT '2026-05-01';
ALTER TABLE frota_motoristas ADD criado_em timestamptz DEFAULT '2026-05-01';
ALTER TABLE frota_veiculos ADD motorista_padrao_id uuid REFERENCES frota_motoristas(id), ADD criado_em timestamptz DEFAULT '2026-05-01';
\ir ../../../migrations/459_frota_limpeza_cadastros.sql
INSERT INTO frota_fontes_recurso VALUES (u('f1'), 'FONTE', '2026-05-01');
UPDATE frota_contratos_combustivel SET fonte_recurso_id = u('f1');
UPDATE frota_veiculos SET motorista_padrao_id = u('m1') WHERE id = u('v1');
\set corte '2026-06-01 00:00+00'
\set certo '{"veiculos": 4, "motoristas": 1}'

SELECT t_erro(format('SELECT _frota_limpar_cadastros(''{veiculos,motoristas}'', %L, %L)', :'corte', :'certo'), 'foreign key', 'cadastro com viagem ligada é recusado');
SELECT t_ok((SELECT count(*) FROM frota_veiculos) = 4 AND NOT EXISTS (SELECT 1 FROM frota_cadastro_copia), 'recusa não mudou nada nem deixou cópia');

DELETE FROM frota_inspecoes; DELETE FROM frota_comunicados_manutencao; DELETE FROM frota_abastecimentos; DELETE FROM frota_viagens; DELETE FROM frota_ordens_servico;
UPDATE frota_contratos_combustivel SET saldo_atual = 700;
INSERT INTO frota_multas VALUES (u('mu'), u('v2')); INSERT INTO frota_veiculo_documentos VALUES (u('do'), u('v2'));
UPDATE t_guarda SET v = t_retrato();

SELECT t_ok(_frota_limpar_cadastros('{veiculos,motoristas}', :'corte') = '{"veiculos": 4, "motoristas": 1, "previa": true}', 'prévia mostra os números certos');
SELECT t_ok(t_retrato() = (SELECT v FROM t_guarda LIMIT 1), 'prévia não apaga nem copia nada');
SELECT t_erro(format('SELECT _frota_limpar_cadastros(''{veiculos,motoristas}'', %L, ''{"veiculos": 3, "motoristas": 1}'')', :'corte'), 'a lista mudou', 'lista diferente da aprovada é recusada');
SELECT t_erro(format('SELECT _frota_limpar_cadastros(''{usuarios}'', %L)', :'corte'), 'grupo desconhecido', 'grupo fora da lista é recusado');
SELECT t_erro(format('SELECT _frota_limpar_cadastros(''{fontes}'', %L, ''{"fontes": 1}'')', :'corte'), 'foreign key', 'fonte com contrato ligado é recusada');

BEGIN; INSERT INTO frota_veiculos (id, placa, criado_em) VALUES (u('novo'), 'NOVO123', '2026-06-10');
SELECT _frota_limpar_cadastros('{veiculos,motoristas}', :'corte', :'certo');
SELECT t_ok((SELECT array_agg(placa) FROM frota_veiculos) = '{NOVO123}', 'veículo cadastrado depois do corte fica'); ROLLBACK;

SELECT t_ok((_frota_limpar_cadastros('{veiculos,motoristas}', :'corte', :'certo')->>'frota_veiculo_motoristas')::int = 2, 'limpeza roda e conta as autorizações');
SELECT t_ok((SELECT count(*) FROM frota_veiculos) + (SELECT count(*) FROM frota_motoristas) + (SELECT count(*) FROM frota_veiculo_motoristas) + (SELECT count(*) FROM frota_multas)
  + (SELECT count(*) FROM frota_veiculo_documentos) + (SELECT count(*) FROM frota_planos_manutencao) = 0, 'veículos, motoristas e o que depende deles saem');
SELECT t_ok((SELECT count(*) FROM frota_contratos_combustivel) = 1 AND (SELECT count(*) FROM frota_fontes_recurso) = 1, 'contrato e fonte ficam quando não são pedidos');
SELECT _frota_limpar_cadastros('{contratos,fontes}', :'corte', '{"contratos": 1, "fontes": 1}');
SELECT t_ok((SELECT count(*) FROM frota_contratos_combustivel) + (SELECT count(*) FROM frota_fontes_recurso) = 0, 'segunda chamada tira contrato e fonte');
SELECT t_ok(NOT has_table_privilege('authenticated', 'frota_cadastro_copia', 'SELECT') AND NOT has_table_privilege('anon', 'frota_cadastro_copia', 'SELECT')
  AND NOT has_function_privilege('authenticated', '_frota_cadastros_desfazer()', 'EXECUTE') AND NOT has_function_privilege('service_role', '_frota_limpar_cadastros(text[], timestamptz, jsonb)', 'EXECUTE'), 'app e mesa não leem a cópia nem chamam as funções');
SELECT t_ok(_frota_cadastros_desfazer() IS NOT NULL, 'volta atrás roda');
SELECT t_ok(t_retrato() = (SELECT v FROM t_guarda LIMIT 1), 'depois da volta, todas as tabelas ficam idênticas ao que eram');
SELECT t_ok(NOT EXISTS (SELECT 1 FROM pg_trigger WHERE NOT tgisinternal AND tgenabled = 'D'), 'a volta religa os gatilhos');
SELECT t_erro('SELECT _frota_cadastros_desfazer()', 'não há cópia', 'segunda volta é recusada');
