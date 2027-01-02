-- Migration 487, de verdade: o contrato de combustível é o mesmo na Frota e em Contratos. 6 cuida da Frota · 7 Super Admin · 30 cuida dos contratos · 32 cuida do pessoal. Dados INVENTADOS.
-- Um aviso do combustível que tenha saído antes da 487 (o caminho antigo): a rotina tem de tirar do sino
SELECT chefiar(6, 'SETLOG') WHERE nivel_efetivo(p(6), 'frota')::text <> 'editar'; UPDATE usuarios SET perfil = 'tecnico', ativo = true WHERE id = p(6);
INSERT INTO notificacoes (tipo, status, titulo, mensagem, destinatario_id, meta) VALUES ('sistema', 'gerada', 'Termina em breve: contrato de combustível', 'x', p(6), '{"modulo": "renovacao", "subtipo": "renova_contrato", "ref": "renova:contrato:antigo"}');
DELETE FROM roteiro_feitos WHERE passo IN ('contrato', 'contratos-vigentes'); INSERT INTO roteiro_feitos (passo, como) VALUES ('fonte', 'dado') ON CONFLICT DO NOTHING;

-- ── Contratos que estão valendo: o de combustível não termina a pergunta ──
UPDATE ct_contratos SET ativo = false WHERE NOT combustivel AND NOT terceirizado;
SELECT ok((SELECT count(*) = 2 FROM ct_contratos WHERE combustivel AND ativo AND fim > _tarefa_hoje()) AND passo(30, 'contratos-vigentes')->>'falta' = '1', 'os que já estavam na Frota entram em Contratos, e a pergunta continua');
SELECT ok((passo(6, 'contrato')->>'feito')::boolean, 'a pergunta da Frota continua valendo para eles');

-- ── Cadastrado pela pergunta da Frota ──
UPDATE ct_contratos SET ativo = false WHERE combustivel; DELETE FROM frota_abastecimentos; DELETE FROM frota_contratos_combustivel; DELETE FROM roteiro_feitos WHERE passo = 'contrato';
SELECT ok(passo(6, 'contrato')->>'falta' = '1' AND (passo(6, 'contrato')->>'lembrar')::boolean, 'sem nenhum, pergunta de novo a quem cuida da Frota');
SELECT eu(6); INSERT INTO frota_contratos_combustivel (numero, fornecedor, fonte_recurso_id, vigencia_inicio, vigencia_fim, valor_global, usado_antes) VALUES ('7/2099', 'Posto Inventado', md5('fonte')::uuid, _tarefa_hoje() - 30, _tarefa_hoje() + 20, 1000, 200);
SELECT ok((passo(6, 'contrato')->>'feito')::boolean AND (SELECT combustivel FROM ct_contratos WHERE numero = '7/2099' AND ativo) AND passo(30, 'contratos-vigentes')->>'falta' = '1', 'a resposta da Frota termina a da Frota, não a de quem cuida dos contratos');

-- ── Cadastrado em Contratos: quem cuida da Frota não é perguntado pelo que já existe ──
DELETE FROM roteiro_feitos WHERE passo = 'contrato'; UPDATE ct_contratos SET ativo = false WHERE combustivel; SELECT ok(passo(6, 'contrato')->>'falta' = '1', 'tirado da lista em Contratos, a Frota fica sem contrato');
SELECT eu(30); SELECT ct_salvar(NULL, jsonb_build_object('numero', '8/2099', 'empresa', 'Posto Novo Inventado', 'combustivel', true, 'inicio', _tarefa_hoje() - 30, 'fim', _tarefa_hoje() + 20));
SELECT ok((passo(6, 'contrato')->>'feito')::boolean AND passo(30, 'contratos-vigentes')->>'falta' = '1', 'dito em Contratos, a pergunta da Frota termina, e a outra continua');
SELECT eu(30); SELECT ct_salvar(NULL, jsonb_build_object('numero', '9/2099', 'empresa', 'Papelaria Inventada', 'tipo', 'consumo', 'inicio', _tarefa_hoje() - 30, 'fim', _tarefa_hoje() + 200));
SELECT ok((passo(30, 'contratos-vigentes')->>'feito')::boolean, 'com um contrato comum valendo: feito');

-- ── O que vence: um aviso, não dois ──
SELECT eu(0); SELECT renovacoes_rotina(); SELECT ct_rotina();
SELECT ok(NOT EXISTS (SELECT 1 FROM notificacoes WHERE meta->>'subtipo' = 'renova_contrato' AND status <> 'resolvida'), 'o aviso antigo do combustível sai do sino e não volta');
SELECT ok((SELECT count(*) = 1 FROM notificacoes n JOIN ct_contratos c ON c.id::text = n.meta->>'contrato_id' WHERE n.destinatario_id = p(6) AND n.meta->>'subtipo' = 'ct_fim' AND c.numero = '8/2099'), 'quem avisa a Frota agora é a rotina dos Contratos, uma vez');
SELECT ok((SELECT count(*) > 0 FROM _renova_itens(_tarefa_hoje())) AND NOT EXISTS (SELECT 1 FROM _renova_itens(_tarefa_hoje()) WHERE item = 'contrato'), 'os outros avisos do que vence continuam');
SELECT ok(NOT has_function_privilege('authenticated', '_rot_conta(text)', 'EXECUTE') AND NOT has_function_privilege('authenticated', '_renova_itens(date)', 'EXECUTE'), 'as permissões não mudaram');
SELECT 'TUDO CERTO 6';
