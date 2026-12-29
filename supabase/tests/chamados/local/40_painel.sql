-- Painel: o que fica medido em cada chamado, e o que quem atende recebe.
\set ON_ERROR_STOP 1
CREATE FUNCTION med(k text) RETURNS chamados LANGUAGE plpgsql AS $$ DECLARE r chamados; BEGIN SELECT * INTO r FROM chamados WHERE id = c(k); RETURN r; END $$;
CREATE FUNCTION pn(p_de date DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN chamados_painel(p_de); END $$;
CREATE FUNCTION ln(k text, p_de date DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN (SELECT x FROM jsonb_array_elements(pn(p_de)->'chamados') x WHERE x->>'id' = c(k)::text); END $$;
-- volta o relógio do chamado: tudo aconteceu n minutos antes (o expediente do teste é o dia inteiro)
CREATE FUNCTION volta(k text, n int) RETURNS void LANGUAGE sql AS $$ UPDATE chamados SET inicio_em = inicio_em - make_interval(mins => n), prazo_resposta = prazo_resposta - make_interval(mins => n), prazo_solucao = prazo_solucao - make_interval(mins => n), respondido_em = respondido_em - make_interval(mins => n), parado_em = parado_em - make_interval(mins => n) WHERE id = c(k) $$;

-- ── medir ──
SELECT eu(3), abre('m1', '{"impede": 2, "afeta": 0}'), volta('m1', 90), eu(16), faz('m1', 'assumir');
SELECT ok((med('m1')).resposta_min BETWEEN 89 AND 91 AND (med('m1')).resposta_ok, 'respondeu em 90 minutos, dentro das 2 horas da prioridade alta');
SELECT faz('m1', 'comecar'), volta('m1', 60), faz('m1', 'parar', '{"motivo": "peca", "texto": "Falta a fonte"}'), volta('m1', 200), faz('m1', 'retomar');
SELECT faz('m1', 'resolver', txt('Fonte trocada por uma nova.'));
SELECT ok((med('m1')).solucao_min BETWEEN 148 AND 152 AND (med('m1')).solucao_ok, 'resolveu em 150 minutos: o tempo parado não conta');
SELECT ok((med('m1')).resposta_min BETWEEN 89 AND 91, 'a resposta continua a primeira');
SELECT eu(3), faz('m1', 'reabrir', txt('Desligou de novo.'));
SELECT ok((med('m1')).solucao_min IS NULL AND (med('m1')).voltas_min BETWEEN 148 AND 152 AND NOT (med('m1')).atrasou, 'reaberto: guarda o que já levou');
SELECT volta('m1', 30), eu(16), faz('m1', 'resolver', txt('Placa trocada também.'));
SELECT ok((med('m1')).solucao_min BETWEEN 178 AND 182 AND (med('m1')).solucao_ok AND (med('m1')).resposta_min BETWEEN 89 AND 91, 'soma as duas voltas; a resposta é a da primeira');
SELECT eu(3), abre('m2', '{"impede": 2, "afeta": 2}'), volta('m2', 100), eu(16), faz('m2', 'assumir'), volta('m2', 200), faz('m2', 'resolver', txt('Roteador reiniciado.'));
SELECT ok(NOT (med('m2')).resposta_ok AND NOT (med('m2')).solucao_ok, 'crítico: resposta depois de 1 hora e solução depois de 4 são fora do prazo');
SELECT eu(3), faz('m2', 'reabrir', txt('Caiu de novo.')), eu(16), faz('m2', 'resolver', txt('Cabo refeito na hora.'));
SELECT ok(NOT (med('m2')).solucao_ok AND (med('m2')).atrasou, 'uma volta fora do prazo basta: a segunda, rápida, não apaga');
SELECT eu(3), abre('m4'), eu(16), faz('m4', 'assumir'), volta('m4', 40), faz('m4', 'parar', '{"motivo": "assistencia", "texto": "Foi para a loja"}'), volta('m4', 300), faz('m4', 'resolver', txt('Voltou da loja funcionando.'));
SELECT ok((med('m4')).solucao_min BETWEEN 38 AND 42 AND (med('m4')).solucao_ok, 'resolvido ainda parado, sem retomar: o tempo na assistência não conta');
SELECT eu(3), abre('m3'), faz('m3', 'cancelar', txt('Era engano.')), ok((med('m3')).solucao_min IS NULL AND (med('m3')).resposta_min IS NULL, 'cancelado não tem tempo');

-- ── quem recebe ──
SELECT eu(3), recusa('SELECT chamados_painel()', 'Só a TI', 'quem pede não vê o painel'), eu(2), recusa('SELECT chamados_painel()', 'Só a TI', 'nem a chefia de outro setor'), eu(20), recusa('SELECT chamados_painel()', 'Só a TI', 'nem quem só trabalha na DITEC');
SELECT ok(NOT has_function_privilege('anon', 'chamados_painel(date)', 'EXECUTE') AND NOT has_function_privilege('authenticated', '_ch_medir()', 'EXECUTE'), 'visitante não chama');
SELECT eu(16), ok(ln('m1') @> jsonb_build_object('codigo', (SELECT 'TI-' || lpad(numero::text, 4, '0') FROM chamados WHERE id = c('m1')), 'cat', 'computador', 'pri', 'alta', 'setor', 'DEUC', 'quem', p(16), 'reaberto', true, 'situacao', 'resolvido', 'origem', 'conta', 'venceu', false) AND ln('m1')->>'dia' = _tarefa_hoje()::text, 'uma linha por chamado');
SELECT ok(position('Tiago' IN pn()::text) = 0 AND position('Zélia' IN pn()::text) = 0 AND position('contato' IN pn()::text) = 0, 'sem o nome nem o contato de quem pediu');
SELECT ok(jsonb_array_length(pn()->'chamados') = (SELECT count(*) FROM chamados WHERE inicio_em IS NOT NULL) AND ln('novo2') IS NULL AND ln('novo4') IS NULL, 'pedido recusado ou à espera da chefia não chegou à TI');
SELECT ok(pn()->'equipamentos'->c('pc')::text @> '{"descricao": "Desktop Dell completo", "setor": "DEUC"}' AND NOT pn()->'equipamentos'->c('pc')::text ? 'pessoa', 'o equipamento vai com nome e setor, sem com quem está');
SELECT ok(pn()->'pessoas'->>p(16)::text = 'Tina da TI' AND (pn()->>'dia_min')::int > 0 AND pn()->'categorias'->>'rede' = 'Internet e rede', 'nomes de quem atende e dos assuntos');

-- ── o corte por data ──
UPDATE chamados SET criado_em = now() - interval '400 days', resolvido_em = now() - interval '399 days' WHERE id = c('m1'); UPDATE chamados SET criado_em = now() - interval '400 days' WHERE id = c('m2');
SELECT eu(3), abre('velho'); UPDATE chamados SET criado_em = now() - interval '400 days', prazo_resposta = now() - interval '1 day' WHERE id = c('velho');
SELECT eu(16), ok(ln('m1', _tarefa_hoje() - 30) IS NULL AND ln('m1') IS NOT NULL, 'o antigo fica de fora do período, e volta sem o corte');
SELECT ok(ln('m2', _tarefa_hoje() - 30) IS NOT NULL, 'chegou antes e foi resolvido no período: entra');
SELECT ok((ln('velho', _tarefa_hoje() - 30)->>'venceu')::boolean, 'aberto entra sempre, e diz que venceu');
SELECT faz('velho', 'assumir'), faz('velho', 'parar', '{"motivo": "assistencia", "texto": "Foi para a loja"}'); UPDATE chamados SET parado_em = now() - interval '6 days' WHERE id = c('velho');
SELECT ok((ln('velho')->>'parado_dias')::int = 6 AND NOT (ln('velho')->>'venceu')::boolean, 'parado não vence, e diz há quantos dias');

-- ── os que já existiam antes da medida ──
ALTER TABLE chamados DISABLE TRIGGER trg_ch_medir; UPDATE chamados SET resposta_min = NULL, resposta_ok = NULL WHERE id = c('m2'); ALTER TABLE chamados ENABLE TRIGGER trg_ch_medir;
SELECT eu(16), faz('m2', 'reabrir', txt('Mais uma vez.')), ok((med('m2')).resposta_min IS NOT NULL, 'o que faltava medir é medido na próxima mudança');

-- ── adesivo de equipamento com baixa (a 470 mudou estas duas peças em produção; aqui ficam iguais) ──
ALTER TABLE pat_bens DROP CONSTRAINT pat_bens_situacao_check;
CREATE OR REPLACE FUNCTION _ch_equip_vale(e ti_equipamentos) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT e.ativo AND NOT EXISTS (SELECT 1 FROM pat_bens b WHERE b.id = e.bem_id AND b.situacao IN ('anulado', 'baixado')) $$;
SELECT bem('bx', 'Notebook que saiu de uso', 'informatica'), bem('bx2', 'Cadeira quebrada', 'mobiliario'), eu(0);
SELECT ok(chamado_publico_equipamento((SELECT codigo FROM pat_bens WHERE id = c('bx')))->>'estado' = 'ok', 'antes da baixa, o adesivo abre o pedido');
UPDATE ti_equipamentos SET qr = 'abcdef012345' WHERE bem_id = c('bx'); UPDATE pat_bens SET situacao = 'baixado' WHERE id IN (c('bx'), c('bx2'));
SELECT ok(chamado_publico_equipamento((SELECT codigo FROM pat_bens WHERE id = c('bx'))) = '{"estado": "baixado"}' AND chamado_publico_equipamento('ABCDEF012345') = '{"estado": "baixado"}', 'depois da baixa, diz que não está mais em uso, e só isso, pelos dois adesivos');
SELECT ok(chamado_publico_equipamento((SELECT codigo FROM pat_bens WHERE id = c('bx2')))->>'estado' = 'patrimonio' AND chamado_publico_equipamento('abcdef999999')->>'estado' = 'nao_achou' AND chamado_publico_equipamento('')->>'estado' = 'nao_achou', 'móvel com baixa não é da TI; código qualquer não existe');
SELECT recusa($q$SELECT chamado_publico_abrir('abcdef012345', jsonb_build_object('id', gen_random_uuid(), 'categoria', 'computador', 'titulo', 'Não liga', 'impede', 1, 'afeta', 0, 'nome', 'Fulano', 'contato', 'ramal 1'))$q$, 'não encontrado', 'e não se pede por ele');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
