-- Etapa 2 (migration 479). Roda antes do 10_roteiro.sql mexer nas pessoas. 3 = DEUC · 5 = CBIO · 8 = DERHQA · 12 = Diagnóstico · 7 = Super Admin.
SELECT ok((SELECT count(*) = 39 AND count(*) FILTER (WHERE trava) = 19 FROM _rot_catalogo()), '39 passos, 19 travam o uso');
SELECT ok((SELECT bool_and(d.ordem < c.ordem AND d.quem = c.quem) FROM _rot_catalogo() c JOIN _rot_catalogo() d ON d.passo = c.depende), 'quem espera vem depois, e é das mesmas pessoas');
SELECT ok(array_length(string_to_array(abertos(7), ' '), 1) = 35, 'o Super Admin vê os 35');
SELECT ok((passo(7, 'temporada')->>'meu')::boolean AND (passo(7, 'temporada')->>'lembrar')::boolean, 'sem ninguém no setor, é dele');

-- ── Quem vê ─────────────────────────────────────────────────
INSERT INTO cred VALUES (p(3), 'brigadas', 'editar'), (p(3), 'unidades', 'editar'), (p(3), 'monitoramento', 'editar'), (p(5), 'biomonitor', 'editar'), (p(5), 'bacias', 'editar'), (p(8), 'bacias', 'editar'), (p(8), 'agua', 'editar');
INSERT INTO do_setor VALUES (p(8), 'bacias');
SELECT ok(abertos(3) = 'temporada contratos-brigada chefe-brigada equipe-brigada contato-emergencia acesso-brigada situacao-uc contato-uc plano-manejo modelos-imac', 'DEUC: brigadas, unidades e modelos do IMAC');
SELECT ok(abertos(5) = 'acesso-monitor', 'CBIO: só o Biomonitor. Pode editar as estações, mas não é do setor dono');
SELECT ok(abertos(8) = 'cotas lugar-estacao lugar-ponto campanha-agua', 'DERHQA: estações e água');
SELECT ok(NOT (passo(7, 'temporada')->>'meu')::boolean AND (passo(7, 'temporada')->>'pode')::boolean AND NOT (passo(7, 'cotas')->>'meu')::boolean AND passo(7, 'cotas')->'gente' = jsonb_build_array(jsonb_build_object('id', p(8), 'nome', (SELECT nome_completo FROM usuarios WHERE id = p(8)))), 'com gente no setor, o Super Admin vê com quem está e ainda pode fazer');

-- ── Brigadas: ordem e contas ────────────────────────────────
SELECT ok(passo(3, 'temporada')->>'falta' = '1' AND passo(3, 'temporada')->>'total' = '2', 'temporada que acaba em até 30 dias falta; a de 31 dias não; brigada desativada não conta');
SELECT ok(passo(3, 'contratos-brigada')->>'espera' = 'temporada' AND passo(3, 'equipe-brigada')->>'espera' = 'contratos-brigada' AND passo(3, 'equipe-brigada')->>'falta' IS NULL, 'a ordem: temporada, contratos, o resto');
UPDATE brigadas SET temporada_inicio = current_date + 160, temporada_fim = current_date + 365 WHERE nome = 'Brigada 1';
SELECT ok((passo(3, 'temporada')->>'feito')::boolean AND passo(3, 'contratos-brigada')->>'falta' = '2', 'com a temporada, pergunta dos contratos vencidos; o que vence hoje ainda vale');
UPDATE brigadistas SET data_fim = current_date + 365 WHERE id = md5('p1')::uuid; UPDATE brigadistas SET status = 'encerrado' WHERE id = md5('p2')::uuid;
SELECT ok((passo(3, 'contratos-brigada')->>'feito')::boolean, 'renovou um e encerrou o outro: feito');
SELECT ok(passo(3, 'chefe-brigada')->>'falta' = '2' AND passo(3, 'contato-emergencia')->>'falta' = '3' AND passo(3, 'acesso-brigada')->>'falta' = '3', 'só quem continua ativo');
SELECT ok(passo(3, 'equipe-brigada')->>'falta' = '1' AND passo(3, 'equipe-brigada')->>'total' = '1', 'equipe: só a função Brigadista, em brigada que tem equipe');
UPDATE brigadistas SET contato_emergencia_telefone = '   '; SELECT ok(passo(3, 'contato-emergencia')->>'falta' = '3', 'telefone em branco não vale');
UPDATE brigadistas SET contato_emergencia_telefone = '68 5555-0100', usuario_id = md5('x')::uuid, equipe_id = (SELECT id FROM equipes_brigada LIMIT 1); UPDATE brigadas SET chefe_id = md5('p1')::uuid;
SELECT ok(abertos(3) = 'situacao-uc contato-uc plano-manejo modelos-imac', 'brigadas terminadas');

-- ── Biomonitor, estações e água ─────────────────────────────
SELECT ok(passo(5, 'acesso-monitor')->>'falta' = '1' AND passo(5, 'acesso-monitor')->>'total' = '2', 'monitor encerrado não conta');
UPDATE monitores_biodiversidade SET usuario_id = md5('y')::uuid; SELECT ok(abertos(5) IS NULL, 'todos com acesso: feito');
SELECT ok(passo(8, 'cotas')->>'falta' = '2' AND passo(8, 'lugar-estacao')->>'falta' = '3', 'estação que só mede chuva não tem cota, mas tem lugar');
UPDATE rh_estacoes SET cota_alerta_cm = 1200, geom = 'x' WHERE tipo <> 'pluviometrica';
SELECT ok((passo(8, 'cotas')->>'feito')::boolean AND passo(8, 'lugar-estacao')->>'falta' = '1', 'uma das três cotas já serve');
UPDATE rh_estacoes SET geom = 'x'; UPDATE agua_pontos_coleta SET coordenada_conferida = true WHERE nome = 'P1';
SELECT ok(passo(8, 'lugar-ponto')->>'falta' = '1' AND passo(8, 'campanha-agua')->>'falta' = '1', 'ponto a conferir; campanha sem data não serve');
UPDATE agua_pontos_coleta SET coordenada_conferida = true; INSERT INTO agua_campanhas (ano, data_inicio) VALUES (2027, current_date + 60);
SELECT ok(abertos(8) IS NULL, 'DERHQA terminou');

-- ── Unidades e modelos ──────────────────────────────────────
SELECT ok(passo(3, 'situacao-uc')->>'falta' = '2' AND passo(3, 'contato-uc')->>'falta' = '2' AND passo(3, 'plano-manejo')->>'falta' = '1', 'só as estaduais');
UPDATE unidades_conservacao SET status = 'regularizada' WHERE nome = 'U1'; SELECT ok((passo(3, 'situacao-uc')->>'feito')::boolean, 'alguém disse a situação de verdade: feito');
UPDATE unidades_conservacao SET telefone_contato = '68 3333-0000' WHERE nome = 'U1'; UPDATE unidades_conservacao SET email_contato = 'x@ac.gov.br' WHERE nome = 'U2'; UPDATE unidades_conservacao SET plano_manejo_ano = 2010 WHERE nome = 'U1';
SELECT ok(abertos(3) = 'modelos-imac' AND passo(3, 'modelos-imac')->>'falta' = '2' AND passo(3, 'modelos-imac')->>'total' = '2', 'telefone ou e-mail; no modelo, vale a versão mais nova');
UPDATE car_fundamentacao_modelos SET situacao = 'validado'; SELECT ok(abertos(3) IS NULL, 'modelos validados: o DEUC terminou');

-- ── Diagnóstico: nem o Super Admin faz ──────────────────────
SELECT ok((passo(7, 'questionario')->>'meu')::boolean AND NOT (passo(7, 'questionario')->>'pode')::boolean AND passo(7, 'questionario')->'gente' = '[]', 'sem ninguém que cuide, o Super Admin é lembrado, mas não preenche');
INSERT INTO socio_instrumentos (codigo, gestor) VALUES ('REC', p(12));
SELECT ok(abertos(12) = 'questionario campanha-socio aplicadores' AND passo(12, 'campanha-socio')->>'espera' = 'questionario', 'quem gere o questionário vê os três, em ordem');
SELECT ok(NOT (passo(7, 'questionario')->>'meu')::boolean AND NOT (passo(7, 'questionario')->>'pode')::boolean AND jsonb_array_length(passo(7, 'questionario')->'gente') = 1, 'o Super Admin só acompanha');
SELECT eu(7); SELECT ok(roteiro_adiar('questionario') = _tarefa_hoje() + 7, 'e pode adiar');
INSERT INTO socio_questionarios (instrumento_id, status) SELECT id, 'rascunho' FROM socio_instrumentos; SELECT ok(passo(12, 'questionario')->>'falta' = '1', 'rascunho não basta');
UPDATE socio_questionarios SET status = 'publicado'; SELECT ok(passo(12, 'campanha-socio')->>'falta' = '1', 'publicado: pede a campanha');
INSERT INTO socio_campanhas (instrumento_id) SELECT id FROM socio_instrumentos; SELECT ok(passo(12, 'aplicadores')->>'falta' = '1', 'com campanha: pede quem aplica');
INSERT INTO socio_campanha_aplicadores SELECT id, p(12) FROM socio_campanhas; SELECT ok(abertos(12) IS NULL, 'Diagnóstico pronto');
SELECT eu(3); SELECT recusa($$SELECT roteiro_adiar('questionario')$$, 'não é seu', 'quem não é do assunto não mexe');
-- deixa como estava para o 10_roteiro.sql
DELETE FROM cred; DELETE FROM do_setor; DELETE FROM roteiro_adiados;
SELECT ok(abertos(7) = 'setor chefia-transporte chefia-ti gestor-patrimonio chefias servidores fonte contrato veiculo motorista licenciamento revisao compras donos vida-util expediente computadores', 'restam os 17 da etapa 1');
