-- QR Code: o que a página sem conta alcança, os limites dela e o que a mesa vê do pedido.
\set ON_ERROR_STOP 1
SELECT ok((SELECT array_agg(proname::text ORDER BY proname) FROM pg_proc WHERE proname ~ '^(_ch_|chamado)' AND has_function_privilege('anon', oid, 'EXECUTE')) = ARRAY['chamado_publico_abrir', 'chamado_publico_agir', 'chamado_publico_equipamento', 'chamado_publico_ver'], 'visitante executa quatro funções, e só elas');
CREATE FUNCTION cod(k text) RETURNS text LANGUAGE sql AS $$ SELECT qr FROM ti_equipamentos WHERE id = c(k) $$;
CREATE TABLE lk (k text PRIMARY KEY, v jsonb);
CREATE FUNCTION pede(k text, codigo text, mais jsonb DEFAULT '{}') RETURNS void LANGUAGE plpgsql AS $$ DECLARE i uuid := gen_random_uuid(); BEGIN
  INSERT INTO lk SELECT k, chamado_publico_abrir(codigo, jsonb_build_object('id', i, 'categoria', 'computador', 'titulo', 'Pedido ' || k, 'impede', 2, 'afeta', 0, 'nome', 'Zélia Visitante', 'contato', '(68) 98888-0001') || mais); INSERT INTO t VALUES (k, i); END $$;
CREATE FUNCTION link(x text) RETURNS text LANGUAGE sql AS $$ SELECT v->>'acompanhar' FROM lk WHERE k = x $$;
CREATE FUNCTION ve(k text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN chamado_publico_ver(link(k)); END $$;
CREATE FUNCTION age(k text, a text, p jsonb DEFAULT '{}') RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM chamado_publico_agir(link(k), a, p); END $$;
DELETE FROM notificacoes;

-- ── o adesivo ──
SELECT ok((SELECT count(DISTINCT qr) = count(*) AND bool_and(qr ~ '^[0-9a-f]{12}$') FROM ti_equipamentos), 'cada equipamento com o seu código');
SELECT eu(0), ok(chamado_publico_equipamento(cod('achado')) @> '{"estado": "ok", "tipo": "impressora", "numero": "plaqueta 7788", "aberto_em": null}', 'o adesivo diz o que é');
SELECT ok((SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(chamado_publico_equipamento(cod('achado'))) k) = ARRAY['aberto_em', 'categorias', 'estado', 'numero', 'tipo'], 'e nada mais: nem marca, nem setor, nem com quem está');
SELECT ok(NOT chamado_publico_equipamento(cod('achado'))->'categorias' @> '[{"codigo": "novo"}]' AND jsonb_array_length(chamado_publico_equipamento(cod('achado'))->'categorias') = 6, 'equipamento novo não se pede pelo QR');
SELECT ok(chamado_publico_equipamento('7788')->>'estado' = 'nao_achou' AND chamado_publico_equipamento('ABC123')->>'estado' = 'nao_achou' AND chamado_publico_equipamento(NULL)->>'estado' = 'nao_achou' AND chamado_publico_equipamento('''; DROP')->>'estado' = 'nao_achou', 'plaqueta, série e lixo não acham');
SELECT bem('novo1', 'Notebook recém-chegado', 'informatica');
SELECT ok(chamado_publico_equipamento((SELECT lower(codigo) FROM pat_bens WHERE id = c('novo1')))->>'tipo' = 'notebook', 'o adesivo do Patrimônio também serve, até do bem cadastrado agora');
SELECT ok(chamado_publico_equipamento((SELECT codigo FROM pat_bens WHERE id = c('b2')))->>'estado' = 'patrimonio' AND chamado_publico_equipamento((SELECT codigo FROM pat_bens WHERE id = c('b1')))->>'estado' = 'nao_achou', 'mesa não é da TI; bem anulado não existe');

-- ── pedir ──
SELECT pede('visita', cod('achado'), '{"categoria": "impressora", "descricao": " Papel preso. ", "local": "Recepção"}');
SELECT ok((SELECT v->>'codigo' LIKE 'TI-%' AND length(v->>'acompanhar') = 32 FROM lk WHERE k = 'visita'), 'pediu: número e link');
SELECT ok(chamado_publico_abrir('nada', jsonb_build_object('id', c('visita'))) = (SELECT v FROM lk WHERE k = 'visita') AND (SELECT count(*) FROM chamados WHERE origem = 'qr') = 1, 'repetir o envio devolve o mesmo');
SELECT ok(avisos(16, 'chamado_novo') = 1 AND avisos(7, 'chamado_novo') = 0 AND (SELECT mensagem FROM notificacoes WHERE destinatario_id = p(16)) LIKE 'Zélia Visitante, pelo QR Code. Contato: (68) 98888-0001.%', 'quem atende é avisado, com o contato');
SELECT ok(chamado_publico_equipamento(cod('achado'))->>'aberto_em' IS NOT NULL, 'o próximo que ler o adesivo sabe que já há pedido');
SELECT recusa(format($$SELECT pede('x', '%s', '{"nome": "Zélia"}')$$, cod('pc')), 'nome e sobrenome', 'só o primeiro nome'), recusa(format($$SELECT pede('x', '%s', '{"contato": "sem"}')$$, cod('pc')), 'telefone ou ramal', 'sem telefone'), recusa(format($$SELECT pede('x', '%s', '{"categoria": "novo"}')$$, cod('pc')), 'sobre o que', 'equipamento novo não passa'),
  recusa(format($$SELECT pede('x', '%s', '{"titulo": "a"}')$$, cod('pc')), 'acontecendo', 'sem título'), recusa(format($$SELECT pede('x', '%s', '{"impede": null}')$$, cod('pc')), 'impede', 'sem responder'), recusa(format($$SELECT pede('x', '%s', '{"id": null}')$$, cod('pc')), 'Atualize', 'sem número'), recusa($$SELECT pede('x', '7788')$$, 'não encontrado', 'plaqueta não abre');
SELECT pede('v2', cod('achado')), pede('v3', cod('achado')), recusa(format($$SELECT pede('x', '%s')$$, cod('achado')), '3 pedidos abertos', 'no máximo três abertos por equipamento');
BEGIN; INSERT INTO chamados (titulo, categoria, impede, afeta, prioridade, inicio_em, origem, nome, acompanhar) SELECT 'Enxurrada', 'outro', 0, 0, 'baixa', now(), 'qr', 'Nome Qualquer', 'k' || n FROM generate_series(1, 27) n;
SELECT recusa(format($$SELECT pede('x', '%s')$$, cod('pc')), 'muitos pedidos', 'no máximo trinta por hora'); ROLLBACK;

-- ── a mesa ──
SELECT eu(16), ok(d('visita')->'solicitante' = '{"nome": "Zélia Visitante"}' AND d('visita')->>'origem' = 'qr' AND d('visita')->>'contato' = '(68) 98888-0001' AND d('visita')->>'vez' = 'chegou' AND d('visita')->'aberto_por' = 'null' AND d('visita')->>'acompanhar' = link('visita'), 'quem atende vê quem pediu e o link para reenviar');
SELECT ok(d('visita')->'historico'->0 @> '{"autor": "Zélia Visitante", "texto": "abriu o chamado pelo QR Code"}' AND d('visita')->>'prioridade' = 'alta' AND (d('visita')->>'prazo_solucao') IS NOT NULL AND NOT (d('visita')->'pode'->>'confirmar')::boolean, 'com histórico, prioridade e prazo');
-- o equipamento é do DEUC: a chefia do setor vê, sem o link
SELECT pede('dosetor', cod('pc')), eu(2), ok(d('dosetor')->>'papel' = 'chefia' AND d('dosetor')->'acompanhar' = 'null', 'a chefia do setor do equipamento vê, sem o link'), recusa($$SELECT chamado_equipamento_ligar(c('dosetor'), c('pc'), false)$$, 'a TI ou quem pediu', 'e não mexe no equipamento');
SELECT eu(3), ok(d('dosetor') IS NULL, 'o colega do setor, não');

-- ── acompanhar ──
SELECT eu(16), faz('visita', 'assumir'), chamado_comentar(c('visita'), 'Cliente nervoso', true), faz('visita', 'parar', '{"motivo": "pessoa", "texto": "Qual papel é?"}');
SELECT eu(0), ok(ve('visita') @> '{"estado": "ok", "situacao": "analise", "parado": "pessoa", "parado_texto": "Qual papel é?", "atendente": {"nome": "Tina da TI"}, "equipamento": {"tipo": "impressora", "numero": "plaqueta 7788"}}' AND jsonb_array_length(ve('visita')->'mensagens') = 1, 'o link mostra em que pé está');
SELECT ok(position('nervoso' IN ve('visita')::text) = 0 AND position('Zélia' IN ve('visita')::text) = 0 AND position('98888' IN ve('visita')::text) = 0, 'sem a anotação interna, sem o nome e sem o telefone');
SELECT ok(chamado_publico_ver('x')->>'estado' = 'nao_achou' AND chamado_publico_ver(NULL)->>'estado' = 'nao_achou' AND chamado_publico_ver(c('visita')::text)->>'estado' = 'nao_achou', 'só com o link');
UPDATE chamados SET parado_em = now() - interval '3 days' WHERE id = c('visita'); DELETE FROM notificacoes;
SELECT chamados_rotina();
SELECT ok((SELECT mensagem FROM notificacoes WHERE destinatario_id = p(16) AND titulo LIKE 'Sem resposta%') LIKE '%Contato: (68) 98888-0001.', 'três dias sem resposta: avisa quem atende, para ligar');
SELECT recusa($$SELECT age('visita', 'responder', '{"texto": "  "}')$$, 'Escreva a mensagem', 'resposta vazia'), age('visita', 'responder', '{"texto": "Papel comum."}');
SELECT ok(ve('visita')->'parado' = 'null' AND ve('visita')->'mensagens'->1 @> '{"da_ti": false, "texto": "Papel comum.", "autor": null}' AND avisos(16, 'chamado_mensagem') = 1, 'respondeu: volta a contar e quem atende é avisado');
SELECT eu(16), ok((d('visita')->>'espera_resposta')::boolean AND d('visita')->'mensagens'->2 @> '{"da_ti": false, "autor": {"nome": "Zélia Visitante"}}' AND (d('visita')->'mensagens'->1->>'da_ti')::boolean, 'na mesa, a fala é dela e espera resposta');
SELECT eu(0), recusa($$SELECT age('visita', 'confirmar')$$, 'não vale mais', 'não confirma antes da hora'), recusa($$SELECT age('visita', 'assumir')$$, 'não vale mais', 'nem faz o que é da TI'), recusa($$SELECT chamado_publico_agir('x', 'cancelar')$$, 'não vale mais', 'link errado');
SELECT eu(16), faz('visita', 'resolver', txt('Rolo limpo e testado.')), eu(0), recusa($$SELECT age('visita', 'confirmar', '{"nota": 7}')$$, '1 a 5', 'nota fora da escala'), recusa($$SELECT age('visita', 'reabrir', '{"texto": "não"}')$$, 'ainda falta', 'reabrir pede o motivo');
SELECT age('visita', 'reabrir', '{"texto": "Prendeu de novo."}'), ok(ve('visita')->>'situacao' = 'analise' AND avisos(16, 'chamado_reaberto') = 1, 'reaberto volta para quem atendeu');
SELECT eu(16), faz('visita', 'resolver', txt('Rolo trocado por um novo.')), eu(0), age('visita', 'confirmar', '{"nota": 5, "texto": "Obrigada!"}'), ok(ve('visita') @> '{"situacao": "encerrado", "nota": 5}' AND avisos(16, 'chamado_encerrado') = 1, 'confirmado com nota');
SELECT recusa($$SELECT age('visita', 'responder', '{"texto": "oi"}')$$, 'não vale mais', 'encerrado não recebe mensagem');
SELECT age('v2', 'cancelar'), ok(ve('v2') @> '{"situacao": "cancelado"}' AND ve('v2')->'mensagens'->0->>'texto' = 'Não preciso mais.', 'desistiu');
UPDATE chamados SET encerrado_em = now() - interval '31 days' WHERE id = c('visita');
SELECT ok(ve('visita')->>'estado' = 'nao_achou', 'depois de 30 dias, o link não vale mais'), recusa($$SELECT age('visita', 'reabrir', '{"texto": "de novo não"}')$$, 'não vale mais', 'nem para reabrir');
INSERT INTO chamado_mensagens (chamado_id, texto, de_fora) SELECT c('v3'), 'oi', true FROM generate_series(1, 40);
SELECT recusa($$SELECT age('v3', 'responder', '{"texto": "mais uma"}')$$, 'muitas mensagens', 'no máximo quarenta mensagens');
SELECT eu(16), ok(chamado_equipamento_achar(cod('achado'))->>'descricao' = 'Impressora HP' AND NOT chamado_equipamento_achar(cod('achado')) ? 'qr' AND lista('achado')->>'qr' = cod('achado'), 'na mesa, o código do adesivo acha o equipamento');
SELECT recusa($$INSERT INTO chamados (titulo, categoria, impede, afeta, prioridade, origem) VALUES ('Sem nome', 'outro', 0, 0, 'baixa', 'qr')$$, 'chamados_qr_completo', 'pedido sem conta sempre tem nome e link');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
