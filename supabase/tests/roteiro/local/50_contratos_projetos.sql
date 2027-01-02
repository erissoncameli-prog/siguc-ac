-- Migration 486, depois das 481 a 484 de verdade. 7 Super Admin · 3 técnico · 15 cuida do Patrimônio · 30 a 32 ver contratos/local/05_apoio.sql. Dados INVENTADOS.
SELECT ok(abertos(7) LIKE '%cuida-contratos chefias%responsavel-projeto contratos-vigentes%', 'as três perguntas novas entram na ordem');
SELECT ok((SELECT count(*) = count(DISTINCT passo) AND count(*) = count(DISTINCT ordem) AND count(*) = 42 FROM _rot_catalogo()), 'catálogo sem repetição, com 42 passos');
SELECT ok(abertos(3) IS NULL OR abertos(3) !~ 'contrat|projeto|servidores', 'técnico não vê nenhuma delas');

-- ── Quem cuida dos contratos ──
SELECT ok(passo(7, 'cuida-contratos')->>'falta' = '1' AND (passo(7, 'cuida-contratos')->>'trava')::boolean AND passo(7, 'contratos-vigentes')->>'espera' = 'cuida-contratos', 'primeiro quem cuida, depois os contratos');
SELECT chefiar(31, 'DILIC'); SELECT ok(passo(7, 'cuida-contratos')->>'falta' = '1' AND passo(31, 'contratos-vigentes') IS NULL, 'a chefia da área não cuida: não conta nem é perguntada');
SELECT eu(7); SELECT ct_cuidador(p(30), true);
SELECT ok((passo(7, 'cuida-contratos')->>'feito')::boolean, 'escolhida a pessoa: feito');
SELECT ok(passo(30, 'contratos-vigentes')->>'falta' = '1' AND (passo(30, 'contratos-vigentes')->>'lembrar')::boolean, 'a pergunta dos contratos vai para quem cuida');
SELECT ok(NOT (passo(7, 'contratos-vigentes')->>'lembrar')::boolean AND passo(7, 'contratos-vigentes')->'gente'->0->>'id' = p(30)::text, 'o Super Admin vê com quem está e não é lembrado');
DELETE FROM roteiro_feitos WHERE passo = 'cuida-contratos'; SELECT ok(passo(30, 'contratos-vigentes')->>'espera' IS NULL, 'quem cuida não precisa esperar o Super Admin abrir o roteiro');
UPDATE usuarios SET ativo = false WHERE id = p(30);
SELECT ok(passo(7, 'cuida-contratos')->>'falta' = '1', 'conta desativada não cuida mais'); UPDATE usuarios SET ativo = true WHERE id = p(30); SELECT passo(7, 'cuida-contratos') IS NOT NULL;

-- ── Contratos que estão valendo ──
DELETE FROM ct_contratos WHERE NOT EXISTS (SELECT 1 FROM terc_contratos t WHERE t.id = ct_contratos.id);
INSERT INTO ct_contratos (numero, empresa, terceirizado, fim) VALUES ('1/2099', 'Limpeza Inventada', true, _tarefa_hoje() + 90);
SELECT ok(passo(30, 'contratos-vigentes')->>'falta' = '1', 'o de terceirização, que chega pela planilha do pessoal, não termina a pergunta');
INSERT INTO ct_contratos (numero, empresa, fim, encerrado_em, ativo) VALUES ('2/2099', 'Vencida Inventada', _tarefa_hoje() - 1, NULL, true), ('3/2099', 'Encerrada Inventada', NULL, _tarefa_hoje(), true), ('4/2099', 'Engano Inventado', _tarefa_hoje() + 90, NULL, false);
SELECT ok(passo(30, 'contratos-vigentes')->>'falta' = '1', 'vencido, encerrado e tirado da lista também não');
UPDATE ct_contratos SET fim = _tarefa_hoje() WHERE numero = '2/2099';
SELECT ok((passo(30, 'contratos-vigentes')->>'feito')::boolean, 'no último dia o contrato ainda vale: feito');

-- ── Quem responde por cada projeto ──
SELECT ok((passo(7, 'responsavel-projeto')->>'falta')::int = (SELECT count(*) FROM projetos_institucionais WHERE itens IS NULL) AND (SELECT count(*) = 2 FROM projetos_institucionais WHERE itens IS NOT NULL), 'Fundo Amazônia e ASL, que têm tela própria, ficam fora');
SELECT eu(7); SELECT prj_salvar('rem', jsonb_build_object('responsavel_id', p(3)));
SELECT ok((passo(7, 'responsavel-projeto')->>'falta')::int = (passo(7, 'responsavel-projeto')->>'total')::int - 1 AND passo(3, 'responsavel-projeto') IS NULL, 'um a menos; quem responde pelo projeto não é perguntado');
SELECT eu(7); SELECT prj_salvar(codigo, '{"situacao":"encerrado"}') FROM projetos_institucionais WHERE itens IS NULL AND responsavel_id IS NULL;
SELECT ok((passo(7, 'responsavel-projeto')->>'feito')::boolean, 'encerrar o projeto também tira ele da conta: feito');

-- ── As antigas ──
SELECT ok(passo(7, 'servidores')->>'quem' = 'pessoal' AND passo(32, 'servidores') IS NULL, 'servidores: ninguém cuida do pessoal ainda, então fica com o Super Admin');
SELECT eu(7); SELECT pessoal_cadastrador(p(32), true); DELETE FROM roteiro_feitos WHERE passo = 'servidores'; UPDATE servidores SET ativo = false;
SELECT ok((passo(32, 'servidores')->>'lembrar')::boolean AND NOT (passo(7, 'servidores')->>'lembrar')::boolean, 'escolhida a pessoa, a pergunta passa para ela');
DELETE FROM roteiro_feitos WHERE passo = 'donos'; UPDATE projetos_institucionais SET ativo = true;
SELECT ok((passo(7, 'donos')->>'total')::int = (SELECT count(DISTINCT projeto) FROM _pat_plano() WHERE comprado) AND (SELECT count(*) FROM projetos_institucionais WHERE ativo) > (passo(7, 'donos')->>'total')::int, 'donos: só projeto que já comprou');
DELETE FROM roteiro_feitos WHERE passo IN ('contratos-monitor', 'acesso-monitor'); DELETE FROM monitores_biodiversidade;
INSERT INTO monitores_biodiversidade (nome_completo, data_fim) VALUES ('Hoje', _tarefa_hoje()), ('Sem data', NULL), ('Vencido', _tarefa_hoje() - 1); INSERT INTO roteiro_feitos (passo, como) VALUES ('contratos-monitor', 'dado');
SELECT ok(passo(7, 'acesso-monitor')->>'falta' = '2' AND passo(7, 'acesso-monitor')->>'total' = '2', 'acesso dos monitores: contrato vencido fica fora');

SELECT ok(NOT has_function_privilege('authenticated', '_rot_conta(text)', 'EXECUTE') AND NOT has_function_privilege('authenticated', '_rot_pode(text,uuid)', 'EXECUTE') AND NOT has_function_privilege('anon', 'roteiro_passos()', 'EXECUTE') AND has_function_privilege('authenticated', 'roteiro_passos()', 'EXECUTE'), 'as permissões não mudaram');
SELECT 'TUDO CERTO 5';
