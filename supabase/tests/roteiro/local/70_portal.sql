-- Migration 488, de verdade: trazer do portal nacional de contratações é cadastrar contrato, e por isso termina a pergunta "Quais contratos estão valendo hoje?" sem mudar a conta. 30 cuida dos contratos. Dados INVENTADOS.
SELECT eu(0); UPDATE ct_contratos SET ativo = false; DELETE FROM roteiro_feitos WHERE passo = 'contratos-vigentes';
SELECT ok(_ct_portal_gravar(jsonb_build_array(
  jsonb_build_object('controle', '1-2-000001/2099', 'numero', '701/2099', 'empresa', 'Café Inventado', 'objeto', 'Café', 'valor', 100, 'inicio', _tarefa_hoje() - 30, 'fim', _tarefa_hoje() + 200),
  jsonb_build_object('controle', '1-2-000002/2099', 'numero', '702/2099', 'empresa', 'Estudo Inventado', 'objeto', 'Estudo', 'valor', 100, 'inicio', _tarefa_hoje() - 400, 'fim', _tarefa_hoje() - 30),
  jsonb_build_object('controle', '1-2-000003/2099', 'numero', '703/2099', 'empresa', 'Apoio Inventado', 'objeto', 'Apoio', 'valor', 100, 'inicio', _tarefa_hoje() - 30, 'fim', _tarefa_hoje() + 200)), false) @> '{"novos": 3}', 'a rotina do portal guarda o que achou');
SELECT ok(passo(30, 'contratos-vigentes')->>'falta' = '1' AND (passo(30, 'contratos-vigentes')->>'lembrar')::boolean, 'achar no portal não é cadastrar: a pergunta continua');
SELECT eu(30); SELECT ok((ct_dados()->>'portal')::int = 2, 'a tela sabe quantos esperam, e o que venceu lá não conta');
SELECT ct_portal_trazer('{"trazer": [{"controle": "1-2-000003/2099", "tipo": "mensal", "terceirizado": true}]}');
SELECT ok(passo(30, 'contratos-vigentes')->>'falta' = '1' AND (SELECT terceirizado FROM ct_contratos WHERE numero = '703/2099' AND ativo), 'trazer só o de terceirização não termina, como já era pela planilha do pessoal');
SELECT eu(30);
-- o que venceu pela data do portal, com a data nova dita pela pessoa, também é contrato valendo
SELECT ct_portal_trazer(jsonb_build_object('trazer', jsonb_build_array(jsonb_build_object('controle', '1-2-000002/2099', 'tipo', 'unica', 'fim', _tarefa_hoje() + 90))));
SELECT ok((passo(30, 'contratos-vigentes')->>'feito')::boolean, 'prorrogado e trazido com a data nova: feito');
DELETE FROM roteiro_feitos WHERE passo = 'contratos-vigentes'; UPDATE ct_contratos SET ativo = false; SELECT ok(passo(30, 'contratos-vigentes')->>'falta' = '1', 'sem nenhum, pergunta de novo');
SELECT eu(30); SELECT ct_portal_trazer('{"trazer": [{"controle": "1-2-000001/2099", "objeto": "Café", "tipo": "consumo"}]}');
SELECT ok((passo(30, 'contratos-vigentes')->>'feito')::boolean, 'trouxe o que está valendo: feito');
SELECT 'TUDO CERTO 7';
