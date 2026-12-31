-- Etapa 3 (migration 480). 3 = DEUC · 5 = CBIO · 8 = DERHQA · 7 = Super Admin · 10 = sem nada a cadastrar.
DELETE FROM cred; DELETE FROM do_setor; DELETE FROM roteiro_adiados; DELETE FROM notificacoes; DELETE FROM roteiro_feitos;
INSERT INTO cred VALUES (p(3), 'brigadas', 'editar'), (p(3), 'pesquisas', 'editar'), (p(5), 'biomonitor', 'editar'), (p(5), 'pesquisas', 'editar'), (p(8), 'bacias', 'editar'), (p(8), 'agua', 'editar');
INSERT INTO do_setor VALUES (p(8), 'bacias'), (p(3), 'DEUC');

-- ── Foto e telefone ─────────────────────────────────────────
SELECT ok(abertos(10) IS NULL, 'com foto e telefone, quem não cadastra nada não vê nada');
UPDATE usuarios SET foto_url = NULL WHERE id IN (p(10), p(7)); UPDATE usuarios SET telefone = ' ' WHERE id = p(10);
SELECT ok(abertos(10) = 'perfil' AND passo(10, 'perfil')->>'falta' = '2' AND passo(7, 'perfil')->>'falta' = '1' AND (passo(10, 'perfil')->>'lembrar')::boolean AND NOT (passo(10, 'perfil')->>'trava')::boolean, 'cada pessoa vê o que falta nela, e nunca trava');
SELECT eu(10); SELECT roteiro_nao_se_aplica('perfil', NULL);
SELECT ok(abertos(10) IS NULL AND passo(10, 'perfil')->>'como' = 'nao_se_aplica' AND passo(7, 'perfil')->>'falta' = '1' AND NOT EXISTS (SELECT 1 FROM roteiro_feitos WHERE passo = 'perfil'), 'quem não quer informar não é mais perguntado; os outros continuam');
SELECT eu(10); SELECT roteiro_reabrir('perfil'); SELECT ok(abertos(10) = 'perfil', 'a própria pessoa volta atrás');
SELECT eu(10); SELECT ok(roteiro_adiar('perfil') = _tarefa_hoje() + 7 AND NOT (passo(10, 'perfil')->>'lembrar')::boolean AND passo(10, 'perfil')->>'adiado' IS NOT NULL, 'e pode deixar para depois');
UPDATE usuarios SET foto_url = 'f', telefone = '68 5555-0100'; SELECT ok(abertos(10) IS NULL, 'preencheu: feito');

-- ── Contrato dos monitores ──────────────────────────────────
DELETE FROM roteiro_feitos; UPDATE monitores_biodiversidade SET usuario_id = NULL, data_fim = CASE nome_completo WHEN 'M1' THEN current_date - 5 ELSE current_date + 20 END;
SELECT ok(passo(5, 'contratos-monitor')->>'falta' = '1' AND passo(5, 'acesso-monitor')->>'espera' = 'contratos-monitor', 'primeiro quem continua, depois o acesso');
UPDATE monitores_biodiversidade SET status = 'encerrado' WHERE nome_completo = 'M1'; SELECT ok((passo(5, 'contratos-monitor')->>'feito')::boolean AND passo(5, 'acesso-monitor')->>'falta' = '1', 'encerrado não precisa de acesso');

SELECT ok((SELECT array_agg(email) = ARRAY['antigo@b.gov.br'] FROM rh_relatorio_emails) AND (SELECT dados = '{"hidro": {"x": 1}, "logos": {}}' FROM config_sistema) AND (SELECT count(*) = 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-016' AND tabelas = '{notificacoes,rh_relatorio_emails}'), 'os endereços saem do lugar público, e o registro de tratamento diz onde estão'); DELETE FROM rh_relatorio_emails; DELETE FROM roteiro_feitos WHERE passo = 'relatorio-rios';
-- ── Relatório dos rios ──────────────────────────────────────
SELECT ok((passo(8, 'relatorio-rios')->>'oculto')::boolean AND NOT (passo(8, 'relatorio-rios')->>'lembrar')::boolean, 'sem leitura das estações, ninguém é perguntado');
INSERT INTO rh_medicoes VALUES (1); SELECT ok(NOT (passo(8, 'relatorio-rios')->>'oculto')::boolean AND (passo(8, 'relatorio-rios')->>'lembrar')::boolean, 'com leitura, pergunta');
SELECT eu(3); SELECT recusa($$SELECT rh_relatorio_emails_salvar(ARRAY['a@b.gov.br'])$$, 'não é seu', 'só o DERHQA muda'); SELECT recusa($$SELECT rh_relatorio_emails_lista()$$, 'não é seu', 'e só ele lê');
SELECT eu(8); SELECT recusa($$SELECT rh_relatorio_emails_salvar(ARRAY['a@b.gov.br', 'sem arroba'])$$, 'Confira o e-mail: sem arroba', 'endereço errado não entra'); SELECT recusa($$SELECT rh_relatorio_emails_salvar(ARRAY(SELECT 'x' || i || '@b.gov.br' FROM generate_series(1, 21) i))$$, 'no máximo 20', 'no máximo 20');
SELECT rh_relatorio_emails_salvar(ARRAY[' Defesa@B.gov.br ', 'defesa@b.gov.br', '']); SELECT ok(rh_relatorio_emails_lista() = ARRAY['defesa@b.gov.br'] AND (passo(8, 'relatorio-rios')->>'feito')::boolean, 'repetido e vazio saem, e o passo termina');
SELECT eu(8); SELECT rh_relatorio_emails_salvar(ARRAY['outro@b.gov.br']); SELECT ok(rh_relatorio_emails_lista() = ARRAY['outro@b.gov.br'], 'a lista nova troca a antiga');

-- ── Prazos da norma ─────────────────────────────────────────
UPDATE pesquisa_prazos_regras SET conferido = false; DELETE FROM roteiro_feitos WHERE passo = 'prazos-pesquisa';
SELECT ok(passo(3, 'prazos-pesquisa')->>'falta' = '2' AND passo(5, 'prazos-pesquisa') IS NULL, 'quem confere é o DEUC');
SELECT eu(5); SELECT recusa($$SELECT pesq_prazo_conferir('analise', 30, false)$$, 'equipe do DEUC', 'outro setor não muda'); SELECT eu(3); SELECT recusa($$SELECT pesq_prazo_conferir('analise', 0, false)$$, '1 a 365', 'prazo impossível'); SELECT recusa($$SELECT pesq_prazo_conferir('nada', 5, false)$$, 'não encontrado', 'prazo que não existe');
SELECT pesq_prazo_conferir('analise', 45, false); SELECT ok(passo(3, 'prazos-pesquisa')->>'falta' = '1' AND (SELECT dias = 45 AND conferido FROM pesquisa_prazos_regras WHERE chave = 'analise'), 'corrige e confere');
SELECT eu(3); SELECT pesq_prazo_conferir('ida_campo', 5, true); SELECT ok((passo(3, 'prazos-pesquisa')->>'feito')::boolean, 'todos conferidos: feito');

-- ── O que vence todo ano ────────────────────────────────────
CREATE FUNCTION avisos(n int) RETURNS text LANGUAGE sql AS $$ SELECT coalesce(string_agg(replace(meta->>'subtipo', 'renova_', ''), ' ' ORDER BY meta->>'subtipo'), '-') FROM notificacoes WHERE destinatario_id = p(n) AND status <> 'resolvida' AND meta->>'modulo' = 'renovacao' $$;
DELETE FROM agua_campanhas; INSERT INTO agua_campanhas (ano, ordem, data_inicio) SELECT ano, ordem, current_date FROM _agua_campanha_da_data(current_date + 30); DELETE FROM delegacoes_temporarias; UPDATE frota_contratos_combustivel SET vigencia_fim = NULL;
UPDATE brigadas SET temporada_fim = current_date + 30; UPDATE brigadistas SET data_fim = NULL; UPDATE monitores_biodiversidade SET data_fim = NULL; DELETE FROM pat_inventarios;
DELETE FROM roteiro_feitos WHERE passo = 'temporada'; SELECT renovacoes_rotina(); SELECT ok(avisos(3) = '-', 'enquanto o roteiro pergunta, o sino se cala');
INSERT INTO roteiro_feitos (passo, como) VALUES ('temporada', 'dado'), ('contratos-brigada', 'dado'), ('campanha-agua', 'dado'), ('contrato', 'dado') ON CONFLICT DO NOTHING;
SELECT renovacoes_rotina(); SELECT ok(avisos(3) = 'temporada' AND avisos(7) = '-', 'avisa quem cuida; o Super Admin, só se não houver ninguém');
SELECT ok((SELECT titulo = 'Termina em ' || to_char(current_date + 30, 'DD/MM/YYYY') || ': temporada de 2 brigadas' FROM notificacoes WHERE meta->>'subtipo' = 'renova_temporada'), 'um aviso para as duas, com a data');
SELECT ok(renovacoes_rotina() = 0, 'no dia seguinte não repete'); UPDATE notificacoes SET status = 'visualizada'; SELECT ok(renovacoes_rotina() = 0, 'nem depois de lido');
UPDATE brigadas SET temporada_fim = current_date + 31; SELECT renovacoes_rotina(); SELECT ok(avisos(3) = '-', 'renovou: o aviso sai do sino; faltando 31 dias, ainda não avisa');
UPDATE brigadas SET temporada_fim = current_date - 1; SELECT ok(renovacoes_rotina() = 1, 'venceu: um aviso novo'); SELECT ok((SELECT count(*) = 1 FROM notificacoes WHERE titulo LIKE 'Terminou em%'), 'venceu sem renovar: avisa mais uma vez');
UPDATE brigadas SET temporada_fim = current_date - 31; SELECT renovacoes_rotina(); SELECT ok(avisos(3) = '-', 'um mês depois, para de insistir');
UPDATE brigadistas SET data_fim = current_date + 10, status = 'ativo'; UPDATE monitores_biodiversidade SET data_fim = current_date + 10, status = 'ativo';
INSERT INTO temporadas_biomonitor (programa_id, nome, data_fim, is_atual) VALUES (1, 'Q 26/27', current_date + 5, true); DELETE FROM agua_campanhas; DELETE FROM frota_contratos_combustivel; INSERT INTO frota_contratos_combustivel (numero, vigencia_fim) VALUES ('1/26', current_date + 3), ('0/25', current_date - 20);
INSERT INTO delegacoes_temporarias (cargo_id, delegado_id, data_fim) SELECT id, p(3), current_date + 2 FROM cargos LIMIT 1;
SELECT renovacoes_rotina(); SELECT ok(avisos(3) = 'contratos-brigada' AND avisos(5) = 'contratos-monitor temporada-monitor' AND avisos(8) = 'campanha-agua' AND avisos(7) = 'substituicao', 'cada assunto para quem cuida');
SELECT ok((SELECT count(DISTINCT titulo) = 1 AND min(titulo) LIKE 'Termina em %: contrato de combustível 1/26' FROM notificacoes WHERE meta->>'subtipo' = 'renova_contrato'), 'contrato de combustível: só o mais novo');
SELECT ok((SELECT titulo LIKE 'Falta marcar a campanha de coleta de %' FROM notificacoes WHERE meta->>'subtipo' = 'renova_campanha-agua'), 'campanha sem data');
INSERT INTO temporadas_biomonitor (programa_id, nome, data_fim, is_atual) VALUES (1, 'Q 27/28', current_date + 370, false); SELECT renovacoes_rotina(); SELECT ok(avisos(5) = 'contratos-monitor', 'com a próxima temporada cadastrada, não pede');
UPDATE pat_bens SET criado_em = now() - interval '400 days'; SELECT renovacoes_rotina(); SELECT ok((SELECT count(*) = 0 FROM pat_bens) OR EXISTS (SELECT 1 FROM notificacoes WHERE meta->>'subtipo' = 'renova_inventario' AND mensagem = 'Ainda não houve nenhum.'), 'um ano sem inventário');
SELECT ok(NOT has_function_privilege('authenticated', 'renovacoes_rotina()', 'EXECUTE') AND NOT has_function_privilege('anon', 'rh_relatorio_emails_lista()', 'EXECUTE') AND NOT has_table_privilege('authenticated', 'rh_relatorio_emails', 'SELECT') AND has_function_privilege('authenticated', 'pesq_prazo_conferir(text,integer,boolean)', 'EXECUTE'), 'permissões');
SELECT 'TUDO CERTO 3';
