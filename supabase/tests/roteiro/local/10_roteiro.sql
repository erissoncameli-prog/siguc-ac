CREATE FUNCTION passo(n int, k text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(n); RETURN (SELECT x FROM jsonb_array_elements(roteiro_passos()->'passos') x WHERE x->>'passo' = k); END $$;
CREATE FUNCTION abertos(n int) RETURNS text LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(n); RETURN (SELECT string_agg(x->>'passo', ' ') FROM jsonb_array_elements(roteiro_passos()->'passos') x WHERE NOT (x->>'feito')::boolean); END $$;
CREATE FUNCTION chefiar(n int, s text, d date DEFAULT current_date - 1) RETURNS void LANGUAGE sql AS $$ INSERT INTO cargo_ocupacoes (cargo_id, usuario_id, data_inicio) SELECT c.id, p(n), d FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id WHERE u.sigla = s $$;
CREATE FUNCTION deixar(s text) RETURNS void LANGUAGE sql AS $$ DELETE FROM cargo_ocupacoes o USING cargos c, unidades_organizacionais u WHERE c.id = o.cargo_id AND u.id = c.unidade_org_id AND u.sigla = s $$;

-- ── Quem vê ─────────────────────────────────────────────────
SELECT ok(abertos(7) = 'setor chefia-transporte chefia-ti gestor-patrimonio chefias servidores fonte contrato veiculo motorista licenciamento revisao compras donos vida-util expediente computadores', 'o Super Admin vê os 17 passos, na ordem');
SELECT ok(abertos(3) IS NULL, 'técnico de outro setor não vê passo nenhum');
SELECT ok(abertos(13) IS NULL, 'brigadista também não');
SELECT eu(0); SELECT recusa('SELECT roteiro_passos()', 'Entre de novo', 'sem conta, recusado');
SELECT eu(9); SELECT recusa('SELECT roteiro_passos()', 'Entre de novo', 'conta desativada, recusada');
SELECT ok((SELECT count(*) = 9 FROM _rot_catalogo() WHERE trava), 'nove passos travam o uso');

-- ── Setor ───────────────────────────────────────────────────
SELECT ok((passo(7, 'setor')->>'falta')::int = (SELECT count(*) FROM usuarios u WHERE ativo AND perfil <> 'brigadista' AND NOT EXISTS (SELECT 1 FROM usuario_unidades(u.id))), 'falta setor: a conta é a das contas de mesa ativas');
UPDATE usuario_lotacoes SET data_fim = current_date - 2 WHERE usuario_id = p(3);
SELECT ok((passo(7, 'setor')->>'falta')::int = 1 + (SELECT count(*) FROM usuarios u WHERE ativo AND perfil <> 'brigadista' AND NOT EXISTS (SELECT 1 FROM usuario_unidades(u.id))), 'lotação encerrada volta a faltar');
UPDATE usuario_lotacoes SET data_fim = NULL WHERE usuario_id = p(3);
INSERT INTO usuario_lotacoes (usuario_id, unidade_org_id) SELECT id, md5('DAF')::uuid FROM usuarios u WHERE ativo AND perfil <> 'brigadista' AND NOT EXISTS (SELECT 1 FROM usuario_unidades(u.id));
SELECT ok((passo(7, 'setor')->>'feito')::boolean AND passo(7, 'setor')->>'como' = 'dado', 'todos com setor: feito pelo dado');
DELETE FROM usuario_lotacoes WHERE usuario_id = p(10);
SELECT ok((passo(7, 'setor')->>'feito')::boolean, 'feito uma vez, não volta a perguntar');

-- ── Frota: dono do módulo e ordem dos passos ────────────────
SELECT ok((passo(7, 'fonte')->>'lembrar')::boolean AND passo(7, 'contrato')->>'espera' = 'fonte' AND NOT (passo(7, 'contrato')->>'lembrar')::boolean, 'sem ninguém no transporte, os passos da Frota são do Super Admin; o contrato espera a fonte');
SELECT chefiar(6, 'SETLOG'); UPDATE usuarios SET perfil = 'visualizador' WHERE id = p(6);
SELECT ok(passo(7, 'chefia-transporte')->'aviso'->>'nome' = 'Bia Castro' AND NOT (passo(7, 'chefia-transporte')->>'feito')::boolean, 'chefia com conta que só consulta: avisa quem é e não dá por feito');
UPDATE usuarios SET perfil = 'tecnico' WHERE id = p(6);
SELECT ok((passo(7, 'chefia-transporte')->>'feito')::boolean, 'chefia que pode cadastrar: feito');
SELECT ok(NOT (passo(7, 'fonte')->>'meu')::boolean AND passo(7, 'fonte')->'gente'->0->>'nome' = 'Bia Castro', 'os passos da Frota passam para ela; o Super Admin vê com quem estão');
SELECT ok(abertos(6) = 'fonte contrato veiculo motorista licenciamento revisao' AND (passo(6, 'fonte')->>'meu')::boolean, 'ela vê só os da Frota');
INSERT INTO frota_fontes_recurso (codigo) VALUES ('F1');
SELECT ok(passo(6, 'contrato')->>'espera' IS NULL AND (passo(6, 'contrato')->>'falta')::int = 1, 'com a fonte, o contrato abre');
INSERT INTO frota_contratos_combustivel (numero) VALUES ('1'); INSERT INTO frota_motoristas (nome, status) VALUES ('Zé', 'inativo');
SELECT ok(abertos(6) = 'veiculo motorista licenciamento revisao', 'motorista inativo não conta');
INSERT INTO frota_motoristas (nome) VALUES ('Zeca'); INSERT INTO frota_veiculos (placa, modelo) VALUES ('AAA1A11', 'Hilux'), ('BBB1B11', 'L200');
SELECT ok(passo(6, 'licenciamento')->>'espera' IS NULL AND (passo(6, 'licenciamento')->>'falta')::int = 2, 'com veículo, pergunta o licenciamento de cada um');
INSERT INTO frota_veiculo_documentos (veiculo_id, tipo, data_vencimento) SELECT id, 'crlv', current_date + 90 FROM frota_veiculos WHERE placa = 'AAA1A11';
INSERT INTO frota_veiculo_documentos (veiculo_id, tipo) SELECT id, 'licenciamento' FROM frota_veiculos WHERE placa = 'BBB1B11';
SELECT ok((passo(6, 'licenciamento')->>'falta')::int = 1 AND (passo(6, 'licenciamento')->>'total')::int = 2, 'documento sem a data não conta');
UPDATE frota_veiculos SET status = 'baixado' WHERE placa = 'BBB1B11'; INSERT INTO frota_planos_manutencao (veiculo_id, item) SELECT id, 'Óleo' FROM frota_veiculos WHERE placa = 'AAA1A11';
SELECT ok(abertos(6) IS NULL, 'veículo baixado não conta: ela terminou tudo');
DELETE FROM frota_contratos_combustivel;
SELECT ok(abertos(6) IS NULL, 'contrato apagado depois não reabre o roteiro');

-- ── TI ──────────────────────────────────────────────────────
SELECT chefiar(11, 'DITEC', current_date + 10);
SELECT ok((passo(7, 'chefia-ti')->>'feito')::boolean AND (passo(7, 'expediente')->>'meu')::boolean, 'nomeação que ainda vai começar vale como feita, e até lá o resto é do Super Admin');
SELECT deixar('DITEC'); SELECT chefiar(11, 'DITEC');
SELECT ok(abertos(11) = 'expediente computadores', 'a chefia da TI vê os dela');
SELECT eu(11); SELECT chamado_expediente_salvar('{"manha_ini": "07:30", "manha_fim": "13:30"}');
SELECT ok(abertos(11) = 'computadores', 'conferido o expediente, o passo some');

-- ── Patrimônio ──────────────────────────────────────────────
INSERT INTO cred VALUES (p(15), 'patrimonio', 'editar');
SELECT ok((passo(7, 'gestor-patrimonio')->>'feito')::boolean AND abertos(15) = 'compras donos', 'a gestora credenciada vê compras e donos; a vida útil é da chefia');
SELECT ok((passo(15, 'compras')->>'falta')::int = (SELECT count(*) FROM _pat_plano() WHERE comprado), 'todas as compras sem ficha');
SELECT eu(15); SELECT pat_item_fechar('fundo-amazonia', '1.13', 'Compra que não gera ficha neste teste.');
SELECT ok((passo(15, 'compras')->>'falta')::int = (passo(15, 'compras')->>'total')::int - 1, 'compra marcada como encerrada deixa de faltar');
SELECT chefiar(14, 'DAF');
SELECT ok(abertos(14) = 'compras donos vida-util', 'a chefia da DAF confere a vida útil');
SELECT eu(14); SELECT pat_categoria_salvar(codigo, vida_util_meses, residual_pct, true) FROM pat_categorias;
SELECT ok(abertos(14) = 'compras donos', 'as categorias conferidas: feito');

-- ── Depois, não se aplica, reabrir ──────────────────────────
SELECT eu(15); SELECT ok(roteiro_adiar('donos') = _tarefa_hoje() + 7, 'deixar para depois: 7 dias');
SELECT ok(passo(15, 'donos')->>'adiado' IS NOT NULL AND NOT (passo(15, 'donos')->>'lembrar')::boolean AND (passo(14, 'donos')->>'lembrar')::boolean, 'só para quem adiou');
UPDATE roteiro_adiados SET ate = _tarefa_hoje(); SELECT ok(passo(15, 'donos')->>'adiado' IS NULL, 'no sétimo dia volta a lembrar');
SELECT eu(15); SELECT recusa($$SELECT roteiro_adiar('fonte')$$, 'não é seu', 'não adia o que não é dela');
SELECT recusa($$SELECT roteiro_nao_se_aplica('fonte', 'motivo qualquer')$$, 'não é seu', 'nem diz que não se aplica');
SELECT recusa($$SELECT roteiro_nao_se_aplica('donos', ' a ')$$, 'motivo', 'sem motivo, não aceita');
SELECT recusa($$SELECT roteiro_nao_se_aplica('inventado', 'motivo qualquer')$$, 'não encontrado', 'passo que não existe');
SELECT roteiro_nao_se_aplica('donos', '  Os contratos   já dizem isso. ');
SELECT ok(passo(7, 'donos')->>'como' = 'nao_se_aplica' AND passo(7, 'donos')->>'por' = 'Paula Patrimônio' AND passo(7, 'donos')->>'motivo' = 'Os contratos já dizem isso.', 'não se aplica vale para todos, com motivo e nome');
SELECT ok(EXISTS (SELECT 1 FROM trilha WHERE tabela = 'roteiro_feitos'), 'fica na trilha de auditoria');
SELECT eu(15); SELECT recusa($$SELECT roteiro_reabrir('donos')$$, 'Super Admin', 'só o Super Admin reabre');
SELECT eu(7); SELECT roteiro_reabrir('donos'); SELECT ok((passo(15, 'donos')->>'falta')::int = 2, 'reaberto, volta a perguntar');
SELECT eu(7); SELECT recusa($$SELECT roteiro_reabrir('donos')$$, 'já está aberto', 'reabrir o que está aberto');
SELECT ok((passo(7, 'chefias')->>'falta')::int = (SELECT count(*) FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id WHERE u.sigla NOT IN ('SETLOG', 'DITEC') AND NOT EXISTS (SELECT 1 FROM cargo_ocupacoes o WHERE o.cargo_id = c.id)), 'as demais chefias: sem as duas que têm passo próprio');

-- ── Portas fechadas ─────────────────────────────────────────
SELECT ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_rot\_%' OR proname LIKE 'roteiro\_%') AND has_function_privilege('anon', oid, 'EXECUTE')), 'visitante não executa nada');
SELECT ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE '\_rot\_%' AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'as peças internas não são chamadas de fora');
SELECT ok(NOT has_table_privilege('authenticated', 'roteiro_feitos', 'SELECT') AND NOT has_table_privilege('authenticated', 'roteiro_adiados', 'INSERT'), 'as tabelas só por função');
SELECT ok('roteiro_feitos' = ANY ((SELECT tabelas FROM lgpd_tratamentos WHERE codigo = 'TRAT-001')::text[]), 'está no registro da LGPD');
-- a tela lê esta lista (tests/roteiro.test.js compara com ROT_PASSOS)
SELECT 'TUDO CERTO';
