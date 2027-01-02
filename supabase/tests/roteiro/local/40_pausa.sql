-- Migration 485: passo pausado. A 485 acabou de rodar duas vezes, depois dos testes das outras.
SELECT ok((SELECT como = 'pausado' AND motivo LIKE 'Toda a gestão%' AND por IS NULL FROM roteiro_feitos WHERE passo = 'chefias') AND (SELECT count(*) = 1 FROM roteiro_feitos WHERE passo = 'chefias'), 'as chefias ficam pausadas, uma vez só');
SELECT ok(passo(7, 'chefias')->>'como' = 'pausado' AND NOT (passo(7, 'chefias')->>'lembrar')::boolean AND passo(7, 'chefias')->>'motivo' LIKE '%portarias.' AND passo(7, 'chefias')->>'falta' IS NULL, 'o Super Admin vê o motivo e não é lembrado');
SELECT ok(passo(7, 'chefia-transporte') IS NOT NULL AND (SELECT coalesce(bool_and(como <> 'pausado'), true) FROM roteiro_feitos WHERE passo <> 'chefias'), 'nada mais foi pausado');
SELECT recusa($$INSERT INTO roteiro_feitos (passo, como) VALUES ('donos', 'pausado')$$, 'roteiro_feitos_motivo', 'pausa sem motivo, recusada');
SELECT recusa($$INSERT INTO roteiro_feitos (passo, como, motivo) VALUES ('donos', 'talvez', 'motivo qualquer')$$, 'roteiro_feitos_como', 'situação inventada, recusada');
SELECT eu(3); SELECT recusa($$SELECT roteiro_reabrir('chefias')$$, 'Só o Super Admin', 'só o Super Admin volta a perguntar');
SELECT eu(7); SELECT roteiro_reabrir('chefias'); SELECT ok(passo(7, 'chefias')->>'como' IS DISTINCT FROM 'pausado' AND (passo(7, 'chefias')->>'feito' = 'true' OR (passo(7, 'chefias')->>'falta')::int > 0), 'voltou a perguntar, com a conta de agora');

-- O sino também se cala, e o que já tinha avisado sai
DELETE FROM notificacoes; DELETE FROM roteiro_feitos WHERE passo = 'temporada'; INSERT INTO roteiro_feitos (passo, como) VALUES ('temporada', 'dado'); UPDATE brigadas SET temporada_fim = current_date + 10;
SELECT renovacoes_rotina(); SELECT ok(avisos(3) LIKE '%temporada%', 'feito: o sino avisa que vai vencer');
UPDATE roteiro_feitos SET como = 'pausado', motivo = 'Espera o edital' WHERE passo = 'temporada'; SELECT renovacoes_rotina(); SELECT ok(avisos(3) NOT LIKE '%temporada%', 'pausado: o aviso sai do sino e não volta');
SELECT ok(NOT has_function_privilege('authenticated', 'renovacoes_rotina()', 'EXECUTE') AND NOT has_table_privilege('authenticated', 'roteiro_feitos', 'SELECT'), 'continua tudo fechado');
SELECT 'TUDO CERTO 4';
