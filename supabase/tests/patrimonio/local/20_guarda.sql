-- Patrimônio, entrega e devolução: senha, quem decide, segregação, avisos, lembretes.
\set ON_ERROR_STOP 1
CREATE FUNCTION termo(k text, bens int[], pessoa int, mais jsonb DEFAULT '{}') RETURNS void LANGUAGE sql AS $$
  INSERT INTO t SELECT k, pat_termo_criar(jsonb_build_object('bens', (SELECT jsonb_agg(bem(x)) FROM unnest(bens) x), 'pessoa', p(pessoa), 'tipo', 'uso') || mais) $$;
CREATE FUNCTION td(k text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN pat_documento('termo', c(k)); END $$;
SELECT eu(3); SELECT recusa('SELECT pat_pessoas()', 'Só o gestor', 'lista de pessoas só para o gestor');
SELECT eu(15); SELECT ok(NOT EXISTS (SELECT 1 FROM jsonb_array_elements(pat_pessoas()) x WHERE x->>'nome' IN ('Bruno Brigadista', 'Dario Saiu')) AND (SELECT x->>'setor' FROM jsonb_array_elements(pat_pessoas()) x WHERE x->>'nome' = 'Tiago Melo') = 'DEUC', 'brigadista e conta desativada não recebem termo');
-- ── o termo ──
SELECT recusa('SELECT termo(''x'', ARRAY[1], 13)', 'quem vai receber', 'brigadista não recebe');
SELECT recusa('SELECT termo(''x'', ARRAY[1], 3, ''{"tipo": "emprestimo"}'')', 'data para devolver', 'empréstimo pede data');
SELECT recusa('SELECT termo(''x'', ARRAY[8], 3)', 'anulado', 'cadastro anulado não se entrega');
SELECT termo('t1', ARRAY[1, 2], 3, jsonb_build_object('local_id', c('dep')));
SELECT ok(f(1)->'termo'->>'codigo' = 'TR-0001' AND f(1)->>'situacao' = 'sem_destino' AND f(1)->'responsavel' = 'null', 'mandar o termo ainda não muda quem está com o bem');
SELECT ok(avisos(3, 'patrimonio_termo') = 1, 'a pessoa é avisada no sino');
SELECT recusa('SELECT termo(''x'', ARRAY[1], 6)', 'esperando aceite', 'bem num termo não entra em outro');
SELECT eu(14); SELECT recusa('SELECT pat_bem_anular(bem(1), ''cadastro com engano'')', 'num termo', 'nem se anula');
-- ── quem decide ──
SELECT eu(6); SELECT recusa('SELECT pat_termo_decidir(c(''t1''), true, NULL, ''x'')', 'de outra pessoa', 'só a pessoa indicada decide'); SELECT ok(td('t1') IS NULL, 'outro colega nem lê o termo');
SELECT eu(15); SELECT recusa('SELECT pat_termo_decidir(c(''t1''), true, NULL, ''x'')', 'de outra pessoa', 'o gestor não aceita pela pessoa');
SELECT eu(3, 'ok'); SELECT ok(jsonb_array_length(pat_meus()->'termos') = 1 AND pat_arquivo_pode(arq(bem(1), 1), 'ler'), 'a pessoa vê o termo e a foto antes de aceitar');
SELECT recusa('SELECT pat_termo_decidir(c(''t1''), true, NULL, ''outro'')', 'mudou depois', 'aceita só o que leu');
SELECT eu(3); SELECT recusa('SELECT pat_termo_decidir(c(''t1''), true, NULL, td(''t1'')->>''hash'')', 'sua senha', 'sem senha não aceita');
SELECT eu(3, 'ok'); SELECT pat_termo_decidir(c('t1'), true, NULL, td('t1')->>'hash');
SELECT ok(f(1)->>'situacao' = 'em_uso' AND f(1)->'responsavel'->>'nome' = 'Tiago Melo' AND f(1)->>'setor' = 'DEUC' AND f(1)->>'local' = 'Depósito' AND f(1)->>'papel' = 'responsavel', 'aceite põe o bem no nome, no setor e no lugar');
SELECT ok(f(1)->>'valor' IS NULL AND f(1)->'entrada'->>'nf_numero' IS NULL AND f(1)->'contas' = 'null' AND (f(2)->'historico')::text NOT LIKE '%R$%', 'quem está com o bem não vê valor nem nota, nem no histórico');
SELECT ok((SELECT uso_desde FROM pat_bens WHERE id = bem(1)) = '2026-05-20', 'aceite não muda o início de uso já informado');
SELECT recusa('SELECT pat_termo_decidir(c(''t1''), false, ''mudei de ideia'', NULL)', 'já foi aceito', 'não decide duas vezes');
SELECT ok((td('t1')->>'integro')::boolean AND td('t1')->>'situacao' = 'aceito', 'termo aceito confere com a impressão digital');
SELECT eu(15); SELECT ok(avisos(15, 'patrimonio_aceite') = 1, 'quem mandou é avisado');
-- ── o setor vê, os outros não ──
SELECT eu(4); SELECT ok(f(1)->>'papel' = 'setor' AND f(1)->>'valor' IS NULL AND f(1)->'historico' = '[]' AND f(1)->'responsavel'->>'nome' = 'Tiago Melo', 'colega do setor vê com quem está, sem valor nem histórico');
SELECT eu(2); SELECT ok(f(1)->>'papel' = 'setor', 'a chefia do setor também'); SELECT eu(1); SELECT ok(f(1)->>'papel' = 'projeto' AND (f(1)->>'valor')::numeric > 0, 'quem abre o Fundo Amazônia vê o bem dele com valor, mesmo em outro setor');
SELECT eu(6); SELECT ok(f(1) IS NULL, 'outro departamento não vê');
-- ── a ficha mudou depois: o termo guarda a cópia ──
SELECT eu(15); SELECT pat_bem_editar(bem(1), '{"descricao": "Notebook renomeado"}', NULL, NULL); SELECT ok(td('t1')->'bens'->0->>'descricao' = 'Notebook 15 polegadas Marca Y' AND (td('t1')->>'integro')::boolean, 'o termo não muda com a ficha');
SELECT recusa('SELECT termo(''x'', ARRAY[1], 6)', 'está com Tiago Melo', 'para passar a outra pessoa, recebe de volta antes');
-- ── recusar e cancelar ──
SELECT termo('t2', ARRAY[4], 6); SELECT eu(6); SELECT recusa('SELECT pat_termo_decidir(c(''t2''), false, '''', NULL)', 'por que', 'recusa pede motivo');
SELECT pat_termo_decidir(c('t2'), false, 'Não recebi este bem', NULL); SELECT eu(15); SELECT ok(f(4)->>'situacao' = 'sem_destino' AND f(4)->'recusa'->>'motivo' = 'Não recebi este bem' AND avisos(15, 'patrimonio_recusa') = 1, 'recusa volta para o gestor, com o motivo');
SELECT termo('t3', ARRAY[4], 6); SELECT pat_termo_cancelar(c('t3'), 'Pessoa errada'); SELECT ok(td('t3')->>'situacao' = 'cancelado' AND f(4)->'termo' = 'null', 'cancelar libera o bem');
SELECT eu(6, 'ok'); SELECT recusa('SELECT pat_termo_decidir(c(''t3''), true, NULL, NULL)', 'cancelado', 'termo cancelado não se aceita');
-- ── empréstimo ──
SELECT eu(15); SELECT termo('t4', ARRAY[4, 5], 6, jsonb_build_object('tipo', 'emprestimo', 'devolver_ate', _pat_hoje() + 3)); SELECT eu(6, 'ok'); SELECT pat_termo_decidir(c('t4'), true, NULL, td('t4')->>'hash');
SELECT ok(f(4)->>'situacao' = 'emprestado' AND (f(4)->>'devolver_ate')::date = _pat_hoje() + 3 AND td('t4')->>'texto' LIKE '%até ' || to_char(_pat_hoje() + 3, 'DD/MM/YYYY') || '%', 'empréstimo guarda o prazo');
SELECT eu(0); SELECT ok(pat_lembretes() = 2 AND avisos(6, 'patrimonio_prazo') = 2 AND pat_lembretes() = 0, 'lembra 3 dias antes, uma vez');
UPDATE pat_bens SET devolver_ate = _pat_hoje() - 1 WHERE id = bem(4); UPDATE pat_bens SET devolver_ate = _pat_hoje() + 10 WHERE id = bem(5); UPDATE notificacoes SET criado_em = criado_em - interval '2 days';
SELECT ok(pat_lembretes() = 1 AND avisos(6, 'patrimonio_prazo') = 3 AND avisos(15, 'patrimonio_atraso') = 1, 'atrasou: avisa a pessoa e o gestor');
-- ── aviso de quem está com o bem ──
SELECT eu(4); SELECT recusa('SELECT pat_pedir(bem(1), ''problema'', ''Tela quebrou'')', 'Só quem está', 'colega não avisa pelo outro');
SELECT eu(3); SELECT pat_pedir(bem(1), 'problema', 'A tela quebrou'); SELECT eu(15); SELECT ok(f(1)->'pedido'->>'texto' = 'A tela quebrou' AND avisos(15, 'patrimonio_pedido') = 1 AND avisos(7, 'patrimonio_pedido') = 1 AND avisos(11, 'patrimonio_pedido') = 0, 'o problema chega a quem cuida do patrimônio');
SELECT pat_pedido_resolver(bem(1), 'Levar à informática'); SELECT ok(f(1)->'pedido' = 'null' AND avisos(3, 'patrimonio_resposta') = 1, 'resposta volta à pessoa');
-- ── devolução ──
CREATE FUNCTION dev(bens int[], cond text DEFAULT 'bom') RETURNS uuid LANGUAGE sql AS $$ SELECT pat_devolver(jsonb_build_object('bens', (SELECT jsonb_agg(jsonb_build_object('id', bem(x), 'condicao', cond)) FROM unnest(bens) x), 'local_id', c('sala'), 'observacao', 'Com carregador')) $$;
SELECT recusa('SELECT dev(ARRAY[1])', 'sua senha', 'devolução pede a senha de quem recebe');
SELECT eu(3, 'ok'); SELECT recusa('SELECT dev(ARRAY[1])', 'Só o gestor', 'quem devolve não registra');
SELECT eu(15, 'ok'); SELECT recusa('SELECT dev(ARRAY[1, 4])', 'uma pessoa por vez', 'um comprovante por pessoa');
SELECT recusa('SELECT dev(ARRAY[7])', 'não está com ninguém', 'bem sem responsável não se devolve'); SELECT recusa('SELECT dev(ARRAY[1], ''ótimo'')', 'em que estado', 'diz o estado em que voltou');
INSERT INTO t SELECT 'd1', dev(ARRAY[1], 'regular');
SELECT ok(f(1)->>'situacao' = 'guardado' AND f(1)->'responsavel' = 'null' AND f(1)->>'condicao' = 'regular' AND f(1)->>'local' = 'Sala 3, sede' AND f(1)->>'setor' IS NULL, 'volta guardado, no estado e no lugar informados');
SELECT ok(td('t1')->>'situacao' = 'aceito' AND td('t1')->'bens'->0->>'devolucao' = 'TD-0001' AND td('t1')->'bens'->1->>'devolucao' IS NULL, 'o termo segue valendo para o que ficou');
SELECT dev(ARRAY[2]); SELECT ok(td('t1')->>'situacao' = 'encerrado' AND (td('t1')->>'integro')::boolean, 'voltou tudo: termo encerrado');
SELECT eu(3); SELECT ok(jsonb_array_length(pat_meus()->'devolvidos') = 2 AND pat_meus()->'bens' = '[]' AND avisos(3, 'patrimonio_devolucao') = 2 AND pat_documento('devolucao', c('d1'))->>'recebido_por' = 'Paula Patrimônio', 'quem devolveu guarda o comprovante');
SELECT ok(f(1) IS NULL, 'e deixa de ver o bem');
SELECT eu(6); SELECT ok(pat_documento('devolucao', c('d1')) IS NULL, 'outro colega não lê o comprovante');
-- ── gestor com bem no próprio nome ──
SELECT eu(15, 'ok'); SELECT termo('t5', ARRAY[7], 15); SELECT pat_termo_decidir(c('t5'), true, NULL, td('t5')->>'hash'); SELECT recusa('SELECT dev(ARRAY[7])', 'não assina a própria', 'gestor não recebe de si mesmo'); SELECT ok(NOT (f(7)->'pode'->>'receber')::boolean, 'e a tela não oferece');
SELECT eu(7, 'ok'); SELECT dev(ARRAY[7]); SELECT ok(f(7)->>'situacao' = 'guardado', 'o Super Admin recebe');
-- ── depois de devolvido, entrega de novo ──
SELECT eu(15); SELECT termo('t6', ARRAY[1], 6); SELECT ok(jsonb_array_length(f(1)->'termos') = 2, 'a ficha guarda todos os termos');
UPDATE pat_termos SET criado_em = now() - interval '3 days' WHERE id = c('t6'); UPDATE notificacoes SET criado_em = criado_em - interval '3 days'; SELECT eu(0); SELECT ok(pat_lembretes() = 2 AND avisos(6, 'patrimonio_termo') = 5, 'termo parado há 3 dias é lembrado, junto com o empréstimo atrasado');
SELECT eu(6); SELECT ok((SELECT x->>'termo_id' FROM jsonb_array_elements(sino_resumo()->'itens') x WHERE x->>'subtipo' = 'patrimonio_termo' LIMIT 1) IS NOT NULL, 'o sino leva ao termo');
SELECT recusa('UPDATE pat_bens SET situacao = ''em_uso'', responsavel_id = NULL WHERE id = bem(1)', 'pat_em_uso_com_responsavel', 'nem o banco aceita bem em uso sem responsável');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
