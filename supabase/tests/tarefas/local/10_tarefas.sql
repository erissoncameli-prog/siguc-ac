-- Painel de Tarefas: quem passa, quem vê, quem aprova, prazo com motivo, histórico, avisos e arquivos.
\set ON_ERROR_STOP 1
CREATE FUNCTION eu(n int) RETURNS void LANGUAGE sql AS $$ SELECT set_config('t.uid', CASE WHEN n = 0 THEN '' ELSE '00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0') END, false) $$;
CREATE FUNCTION p(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
CREATE FUNCTION ok(c boolean, o text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF c IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', o; END IF; RAISE NOTICE 'ok  %', o; END $$;
CREATE FUNCTION recusa(q text, trecho text, o text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE m text; BEGIN
  BEGIN EXECUTE q; EXCEPTION WHEN OTHERS THEN m := SQLERRM; END;
  IF m IS NULL OR m NOT ILIKE '%' || trecho || '%' THEN RAISE EXCEPTION 'FALHOU: % (veio: %)', o, coalesce(m, 'nada, passou'); END IF;
  RAISE NOTICE 'ok  %', o;
END $$;
CREATE TABLE t (k text PRIMARY KEY, id uuid);
CREATE FUNCTION c(x text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM t WHERE k = x $$;
-- cria com o responsável dado e guarda com um apelido
CREATE FUNCTION nova(k text, resp int[], mais jsonb DEFAULT '{}') RETURNS void LANGUAGE sql AS $$
  INSERT INTO t SELECT k, tarefa_criar(jsonb_build_object('titulo', 'Tarefa ' || k, 'tipo', 'geral', 'responsaveis', (SELECT jsonb_agg(p(x) ORDER BY o) FROM unnest(resp) WITH ORDINALITY z(x, o))) || mais) $$;
-- plpgsql de propósito: em SQL a chamada seria embutida e leria o retrato de antes da mudança feita na mesma linha
CREATE FUNCTION d(k text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN tarefa_detalhe(c(k)); END $$;
CREATE FUNCTION vez(k text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN RETURN d(k)->>'vez'; END $$;
CREATE FUNCTION sit(k text) RETURNS text LANGUAGE sql AS $$ SELECT situacao FROM tarefas WHERE id = c(k) $$;
CREATE FUNCTION avisos(n int, s text) RETURNS bigint LANGUAGE sql AS $$ SELECT count(*) FROM notificacoes WHERE destinatario_id = p(n) AND meta->>'subtipo' = s $$;

-- ── portas fechadas ──
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT relname, relrowsecurity FROM pg_class WHERE relname ~ '^tarefa' AND relkind = 'r' LOOP
    PERFORM ok(r.relrowsecurity AND NOT has_table_privilege('anon', r.relname, 'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('authenticated', r.relname, 'SELECT,INSERT,UPDATE,DELETE'), 'tabela fechada: ' || r.relname);
  END LOOP;
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^_?tarefa' AND has_function_privilege('anon', oid, 'EXECUTE')), 'visitante não executa nada');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname LIKE '\_tarefa\_%' AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'peças internas fechadas a quem entrou');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^_?tarefa' AND NOT coalesce(array_to_string(proconfig, ',') LIKE '%search_path%', false)), 'search_path fixo em todas');
  PERFORM ok((SELECT count(*) FROM modulos WHERE chave = 'tarefas') = 1 AND (SELECT count(*) FROM lgpd_tratamentos WHERE codigo = 'TRAT-028') = 1 AND (SELECT count(*) FROM tarefa_tipos) = 10, 'rodar duas vezes não duplica');
  PERFORM ok((SELECT array_agg(perfil::text ORDER BY perfil::text) FROM perfil_permissoes_padrao q JOIN modulos m ON m.id = q.modulo_id WHERE m.chave = 'tarefas' AND q.nivel = 'editar')
    = ARRAY['assistente_admin', 'chefe_departamento', 'diretor', 'financeiro', 'gestor', 'gestor_uc', 'secretario', 'super_admin', 'tecnico'], 'aberto a quem trabalha na mesa');
  PERFORM ok((SELECT array_agg(perfil::text || ' ' || q.nivel ORDER BY perfil::text) FROM perfil_permissoes_padrao q JOIN modulos m ON m.id = q.modulo_id WHERE m.chave = 'tarefas' AND q.nivel <> 'editar')
    = ARRAY['biologo sem_acesso', 'brigadista sem_acesso', 'pesquisador_externo sem_acesso', 'validador_brigada sem_acesso', 'validador_fauna sem_acesso', 'visualizador visualizar'], 'visualizador só vê; campo e gente de fora não entram');
  PERFORM ok((SELECT count(*) FROM perfil_permissoes_padrao q JOIN modulos m ON m.id = q.modulo_id WHERE m.chave = 'pulso' AND q.nivel = 'editar') = 9, 'o Pulso, aos mesmos');
END $$;
SELECT ok(_tarefa_dia_util('2026-12-28') AND NOT _tarefa_dia_util('2026-12-25') AND NOT _tarefa_dia_util('2026-12-27') AND NOT _tarefa_dia_util('2027-03-26') AND _tarefa_dia_util('2027-03-25') AND NOT _tarefa_dia_util('2027-01-01'), 'dia útil: fim de semana, Natal, Sexta-feira Santa');

-- ── quem entra ──
SELECT eu(0), recusa('SELECT tarefas_lista()', 'não inclui', 'sem entrar não lista');
SELECT eu(8), recusa('SELECT tarefas_lista()', 'não inclui', 'sem acesso não lista'), recusa($$SELECT nova('x', '{8}')$$, 'não inclui', 'sem acesso não cria');
SELECT eu(9), recusa('SELECT tarefa_apoio()', 'não inclui', 'conta desativada não entra');

-- ── quem passa para quem ──
SELECT eu(3), nova('eu', '{3}');
SELECT ok(sit('eu') = 'a_fazer' AND d('eu')->>'setor' = 'DEUC', 'técnico cria para si; divisão conta como departamento');
SELECT nova('colega', '{4}'), ok(true, 'técnico passa a colega do mesmo departamento, mesmo de núcleo de UC');
SELECT nova('chefe', '{2}'), ok(true, 'técnico passa ao chefe do próprio setor');
SELECT recusa($$SELECT nova('x', '{6}')$$, 'outro setor', 'técnico não passa para outro setor');
SELECT recusa($$SELECT nova('x', '{1}')$$, 'outro setor', 'técnico não passa para a diretora');
SELECT recusa($$SELECT nova('x', '{3,6}')$$, 'outro setor', 'nem junto com ele mesmo');
SELECT recusa($$SELECT nova('x', '{8}')$$, 'não tem acesso', 'quem não abre o painel não recebe tarefa');
SELECT recusa($$SELECT nova('x', '{9}')$$, 'não tem acesso', 'conta desativada não recebe tarefa');
SELECT eu(4), recusa($$SELECT nova('x', '{6}')$$, 'outro setor', 'gestor de UC não é chefia de setor');
SELECT eu(2), nova('cruzada', '{6}'), ok(d('cruzada')->>'setor' = 'DEBIO', 'chefe passa para outro setor; o setor é o de quem faz');
SELECT eu(1), nova('diretora', '{11}'), ok(true, 'diretora passa para outra diretoria');
SELECT eu(12), nova('subst', '{3}'), ok(true, 'substituta da chefia passa como chefe');
SELECT eu(10), nova('solta', '{10}'), ok(d('solta')->'setor' = 'null', 'sem setor cria para si');
SELECT recusa($$SELECT nova('x', '{3}')$$, 'outro setor', 'sem setor não passa a ninguém');
SELECT eu(7), recusa($$SELECT nova('x', '{3}')$$, 'outro setor', 'Super Admin sem chefia segue a mesma regra');
SELECT eu(3), ok((SELECT array_agg(x->>'nome' ORDER BY x->>'nome') FROM jsonb_array_elements(tarefa_apoio()->'pessoas') x WHERE (x->>'passa')::boolean) = ARRAY['Carlos Lima', 'Gilda Rocha', 'Tiago Melo'], 'a lista da tela segue a mesma regra');
SELECT ok(NOT tarefa_apoio()->'pessoas' @> jsonb_build_array(jsonb_build_object('id', p(8))) AND NOT tarefa_apoio()->'pessoas' @> jsonb_build_array(jsonb_build_object('id', p(9))), 'sem acesso e desativado fora da lista');

SELECT eu(1), nova('dupla', '{3,6}'), ok(d('dupla')->>'setor' = 'DEUC', 'com dois setores, vale o do primeiro');
SELECT eu(5), ok(d('dupla')->>'papel' = 'chefia', 'e o chefe do segundo também vê');

-- ── o que se escreve ──
SELECT recusa($$SELECT tarefa_criar('{"titulo": "ab", "tipo": "geral"}')$$, '3 a 160', 'título curto');
SELECT recusa($$SELECT tarefa_criar('{"titulo": "Sem tipo"}')$$, 'tipo', 'sem tipo');
SELECT recusa($$SELECT tarefa_criar('{"titulo": "Sem gente", "tipo": "geral"}')$$, 'quem vai fazer', 'sem responsável');
SELECT recusa($$SELECT nova('x', '{3}', jsonb_build_object('prazo', current_date - 3))$$, 'já passou', 'prazo no passado');
SELECT recusa($$SELECT nova('x', '{3}', '{"assunto_tipo": "imac", "assunto_id": "00000000-0000-0000-0000-000000000099"}')$$, 'assunto', 'assunto que não existe');
SELECT recusa($$SELECT nova('x', '{3}', '{"subtarefas": ["ok certo", "a"]}')$$, 'subtarefa', 'subtarefa curta');

-- ── quem vê ──
SELECT eu(3), ok(d('cruzada') IS NULL AND d('colega')->>'papel' = 'criador', 'técnico do DEUC não vê a tarefa do DEBIO');
SELECT eu(2), ok(d('eu')->>'papel' = 'chefia' AND d('colega')->>'papel' = 'chefia', 'chefe vê as do setor, sem estar nelas');
SELECT eu(1), ok(d('eu')->>'papel' = 'chefia' AND d('cruzada')->>'papel' = 'chefia', 'diretora vê o que está abaixo');
SELECT eu(5), ok(d('cruzada')->>'papel' = 'chefia' AND d('eu') IS NULL, 'chefe do DEBIO vê a que chegou ao setor dele, e só ela');
SELECT eu(12), ok(d('cruzada')->>'papel' = 'chefia', 'substituta da chefia também vê');
SELECT eu(7), ok(jsonb_array_length(tarefas_lista()) = (SELECT count(*) FROM tarefas) AND d('eu')->>'papel' = 'super' AND vez('eu') = 'geral', 'Super Admin vê todas, separadas das dele');
SELECT ok((SELECT bool_and(NOT v::boolean) FROM jsonb_each_text(d('eu')->'pode') x(k, v)), 'mas ver não é mandar: nenhum botão de mudar');
SELECT recusa($$SELECT tarefa_editar(c('eu'), '{"titulo": "Outro nome"}', NULL, NULL)$$, 'quem criou, quem faz ou a chefia', 'nem muda'), recusa($$SELECT tarefa_situacao(c('eu'), 'cancelar', 'Não precisa mais')$$, 'Quem cancela', 'nem cancela');
SELECT eu(4), ok(d('eu')->>'papel' = 'setor' AND vez('eu') = 'geral' AND d('colega')->>'papel' = 'responsavel', 'colega do setor vê a tarefa alheia, separada das dele');
SELECT ok((SELECT bool_and(NOT v::boolean) FROM jsonb_each_text(d('eu')->'pode') x(k, v)), 'sem botão de mudar'), recusa($$SELECT tarefa_editar(c('eu'), '{"titulo": "Outro nome"}', NULL, NULL)$$, 'quem criou, quem faz ou a chefia', 'e o banco também recusa');
SELECT recusa($$SELECT tarefa_item_salvar(c('eu'), NULL, 'Uma parte a mais', NULL, NULL)$$, 'não pode mudar as subtarefas', 'nem inclui subtarefa');
SELECT ok(d('cruzada') IS NULL AND NOT tarefas_lista() @> jsonb_build_array(jsonb_build_object('setor', 'DEBIO')) AND NOT tarefas_lista() @> jsonb_build_array(jsonb_build_object('setor', 'DAF')), 'e nada de outro setor');
SELECT eu(6), ok(d('eu') IS NULL AND d('dupla')->>'papel' = 'responsavel', 'nem o contrário');
SELECT eu(11), ok(d('diretora')->>'papel' = 'responsavel' AND d('cruzada') IS NULL, 'DAF só vê a do DAF');
SELECT eu(12), ok(d('diretora')->>'papel' = 'setor', 'a colega do DAF vê a do DAF');
SELECT eu(10), ok(jsonb_array_length(tarefas_lista()) = 1, 'sem setor só vê as próprias');
SELECT eu(3), nova('segredo', '{4}', '{"restrita": true}'), nova('segredo2', '{3}', '{"restrita": true}');
SELECT eu(4), ok(d('segredo2') IS NULL, 'restrita: o colega do setor não vê');
SELECT eu(7), ok(d('segredo2')->>'papel' = 'super', 'restrita: o Super Admin vê');
SELECT eu(2), ok(d('segredo') IS NULL, 'restrita: a chefia não vê'), recusa($$SELECT tarefa_comentar(c('segredo'), 'oi')$$, 'fora do seu acesso', 'nem escreve nela');
SELECT eu(4), ok(d('segredo') IS NOT NULL AND NOT (d('segredo')->'pode'->>'restringir')::boolean, 'restrita: quem faz vê, mas não abre para a chefia');
SELECT recusa($$SELECT tarefa_editar(c('segredo'), '{"restrita": false}', NULL, NULL)$$, 'Só quem criou decide', 'só quem criou muda a restrição');
SELECT eu(3), nova('obs', '{4}', jsonb_build_object('observadores', jsonb_build_array(p(6), p(3), p(4), p(6))));
SELECT ok(jsonb_array_length(d('obs')->'observadores') = 1, 'observador: sem repetir, sem quem criou nem quem faz');
SELECT eu(6), ok(d('obs')->>'papel' = 'observador' AND vez('obs') = 'acompanha' AND NOT (d('obs')->'pode'->>'editar')::boolean, 'observador de outro setor vê e só acompanha');
SELECT recusa($$SELECT tarefa_editar(c('obs'), '{"titulo": "Outro nome"}', NULL, NULL)$$, 'quem criou, quem faz ou a chefia', 'observador não muda');

-- ── de quem é a vez, e o caminho todo ──
SELECT eu(2), nova('fluxo', '{3}', jsonb_build_object('prazo', current_date + 10, 'subtarefas', '["Ler o ofício", "Comparar com o SICAR"]'::jsonb, 'observadores', jsonb_build_array(p(4))));
SELECT ok(vez('fluxo') = 'outro' AND avisos(3, 'tarefa_nova') >= 1 AND avisos(4, 'tarefa_observador') = 1 AND avisos(2, 'tarefa_nova') = 1, 'quem criou espera; quem faz e quem acompanha são avisados');
SELECT recusa($$SELECT tarefa_situacao(c('fluxo'), 'comecar')$$, 'quem vai fazer', 'quem criou não começa');
SELECT recusa($$SELECT tarefa_situacao(c('fluxo'), 'entregar', 'pronto mesmo')$$, 'quem fez', 'nem entrega');
SELECT eu(3), ok(vez('fluxo') = 'sua', 'na vez de quem faz'), tarefa_situacao(c('fluxo'), 'comecar');
SELECT ok(sit('fluxo') = 'andamento' AND vez('fluxo') = 'sua', 'começou');
SELECT recusa($$SELECT tarefa_situacao(c('fluxo'), 'comecar')$$, 'situação da tarefa mudou', 'não começa duas vezes');
SELECT recusa($$SELECT tarefa_situacao(c('fluxo'), 'entregar', 'Está pronto')$$, '2 subtarefas', 'com subtarefa aberta não entrega');
SELECT recusa($$SELECT tarefa_situacao(c('fluxo'), 'concluir', 'Está pronto')$$, 'Só quem criou conclui', 'quem faz não conclui sozinho');
SELECT tarefa_item_marcar(id, 'feita') FROM tarefa_itens WHERE tarefa_id = c('fluxo');
SELECT ok((d('fluxo')->>'feitos')::int = 2 AND avisos(3, 'tarefa_subtarefa') = 0, 'subtarefas feitas, sem aviso para quem marcou');
SELECT recusa($$SELECT tarefa_situacao(c('fluxo'), 'entregar', 'ok')$$, 'Conte o que foi feito', 'entrega pede o que foi feito');
SELECT ok(tarefa_situacao(c('fluxo'), 'entregar', 'Comparei os dois e está tudo igual.') IS NOT NULL, 'entregou, com comentário para ligar arquivo');
SELECT ok(vez('fluxo') = 'outro' AND avisos(2, 'tarefa_aprovar') = 1 AND NOT (d('fluxo')->'pode'->>'aprovar')::boolean, 'agora a vez é de quem criou');
SELECT recusa($$SELECT tarefa_situacao(c('fluxo'), 'aprovar')$$, 'Quem aprova é quem criou', 'quem faz não aprova');
SELECT recusa($$SELECT tarefa_editar(c('fluxo'), '{"titulo": "Mudei depois"}', NULL, NULL)$$, 'em revisão', 'entregue não muda');
SELECT recusa($$SELECT tarefa_item_salvar(c('fluxo'), NULL, 'Mais uma parte', NULL, NULL)$$, 'em revisão', 'nem ganha subtarefa');
SELECT eu(1), recusa($$SELECT tarefa_situacao(c('fluxo'), 'aprovar')$$, 'Quem aprova é quem criou', 'chefia acima não aprova no lugar de quem criou');
SELECT eu(2), ok(vez('fluxo') = 'conferir', 'para quem criou, é hora de aprovar'), recusa($$SELECT tarefa_situacao(c('fluxo'), 'devolver', '')$$, 'falta ajustar', 'devolver pede o motivo');
SELECT tarefa_situacao(c('fluxo'), 'devolver', 'Faltou a área de cada um.');
SELECT ok(sit('fluxo') = 'andamento' AND avisos(3, 'tarefa_devolvida') = 1, 'devolvida volta para quem faz, com aviso');
SELECT eu(3), recusa($$SELECT tarefa_situacao(c('fluxo'), 'bloquear', '')$$, 'faltando', 'parar pede o que falta'), tarefa_situacao(c('fluxo'), 'bloquear', 'Preciso da senha do SICAR.');
SELECT ok(vez('fluxo') = 'outro' AND avisos(2, 'tarefa_parada') = 1, 'parada: a vez é de quem criou');
SELECT eu(2), ok(vez('fluxo') = 'sua', 'parada aparece como vez de quem criou'), tarefa_situacao(c('fluxo'), 'retomar', 'Senha enviada.');
SELECT eu(3), ok(vez('fluxo') = 'sua' AND avisos(3, 'tarefa_retomada') = 1, 'retomada volta para quem faz'), tarefa_situacao(c('fluxo'), 'entregar', 'Agora com as áreas.');
SELECT eu(2), tarefa_situacao(c('fluxo'), 'aprovar', NULL);
SELECT ok(sit('fluxo') = 'concluida' AND vez('fluxo') = 'encerrada' AND avisos(3, 'tarefa_concluida') = 1 AND avisos(4, 'tarefa_concluida') = 1 AND avisos(2, 'tarefa_concluida') = 0, 'aprovada: avisa quem fez e quem acompanha');
SELECT recusa($$SELECT tarefa_editar(c('fluxo'), '{"titulo": "Outro título"}', NULL, NULL)$$, 'já foi encerrada', 'encerrada não muda');
SELECT eu(3), recusa($$SELECT tarefa_situacao(c('fluxo'), 'reabrir', 'Lembrei de algo')$$, 'quem criou', 'quem fez não reabre');
SELECT eu(2), tarefa_situacao(c('fluxo'), 'reabrir', 'Surgiu mais um imóvel.');
SELECT ok(sit('fluxo') = 'andamento' AND (SELECT encerrado_em IS NULL AND entregue_em IS NULL FROM tarefas WHERE id = c('fluxo')), 'reaberta');
SELECT ok((SELECT array_agg(e->>'texto') FROM jsonb_array_elements(d('fluxo')->'historico') e)::text LIKE '%reabriu a tarefa%aprovou a entrega%devolveu para ajuste%criou a tarefa%', 'histórico completo, do mais novo ao mais antigo');
SELECT eu(3), recusa($$SELECT tarefa_situacao(c('fluxo'), 'cancelar', 'Não quero mais')$$, 'Quem cancela', 'quem faz não cancela');
SELECT eu(1), tarefa_situacao(c('fluxo'), 'cancelar', 'Mudou a prioridade do setor.'), ok(sit('fluxo') = 'cancelada' AND avisos(2, 'tarefa_cancelada') = 1, 'a chefia cancela, e quem criou é avisado');

-- ── só minha: conclui direto ──
SELECT eu(3), ok((d('eu')->'pode'->>'so_eu')::boolean, 'a tela sabe que é só minha'), tarefa_situacao(c('eu'), 'concluir', 'Feito hoje cedo.'), ok(sit('eu') = 'concluida', 'tarefa só minha conclui direto');
SELECT ok(NOT EXISTS (SELECT 1 FROM notificacoes WHERE (meta->>'tarefa_id')::uuid = c('eu')), 'e não avisa ninguém');

-- ── entrega parada 10 dias úteis, e quem criou saiu ──
SELECT eu(4), tarefa_situacao(c('segredo'), 'entregar', 'Pronto, pode ver.');
SELECT eu(7), ok(vez('segredo') = 'geral' AND NOT (d('segredo')->'pode'->>'aprovar')::boolean, 'Super Admin vê, mas ainda não decide');
UPDATE tarefas SET entregue_em = now() - interval '25 days' WHERE id = c('segredo');
SELECT ok(d('segredo')->>'papel' = 'admin' AND vez('segredo') = 'conferir' AND (d('segredo')->>'espera')::int >= 10, 'depois de 10 dias úteis a decisão passa para o Super Admin'), tarefa_situacao(c('segredo'), 'aprovar', 'Aprovada por falta de resposta.');
SELECT ok(d('segredo')->>'papel' = 'super', 'aprovou e voltou a só ver');
UPDATE usuarios SET ativo = false WHERE id = p(3);
SELECT ok(d('colega')->>'papel' = 'admin', 'quem criou saiu: o Super Admin assume a aprovação');
UPDATE usuarios SET ativo = true WHERE id = p(3);

-- ── mudar: prazo com motivo, versão e quem faz ──
SELECT eu(3), nova('edita', '{4}', jsonb_build_object('prazo', current_date + 5));
SELECT recusa($$SELECT tarefa_editar(c('edita'), jsonb_build_object('prazo', current_date + 9), '', NULL)$$, 'por que o prazo mudou', 'prazo sem motivo');
SELECT recusa($$SELECT tarefa_editar(c('edita'), '{"titulo": "Versão velha"}', NULL, 99)$$, 'enquanto você editava', 'versão velha recusada');
SELECT eu(4), tarefa_editar(c('edita'), jsonb_build_object('prazo', current_date + 9), 'Choveu e a estrada fechou.', 1), ok(avisos(3, 'tarefa_prazo') = 1 AND d('edita')->'historico'->0->>'motivo' LIKE 'Choveu%', 'quem faz muda o prazo com motivo, e quem criou é avisado');
SELECT tarefa_comentar(c('edita'), 'Vou na sexta.'), ok((d('edita')->>'versao')::int = 2 AND avisos(3, 'tarefa_comentario') = 1, 'comentário não derruba quem está editando');
SELECT recusa($$SELECT tarefa_editar(c('edita'), jsonb_build_object('responsaveis', jsonb_build_array(p(4), p(6))), NULL, NULL)$$, 'outro setor', 'ao editar, a regra do setor continua');
SELECT eu(2), tarefa_editar(c('edita'), jsonb_build_object('responsaveis', jsonb_build_array(p(6), p(4)), 'observadores', jsonb_build_array(p(6), p(1))), NULL, NULL);
SELECT ok(d('edita')->>'setor' = 'DEBIO' AND jsonb_array_length(d('edita')->'responsaveis') = 2 AND jsonb_array_length(d('edita')->'observadores') = 1 AND avisos(6, 'tarefa_nova') = 3, 'a chefia passa a outro setor; o setor acompanha e só quem entrou é avisado');
SELECT eu(3), tarefa_editar(c('edita'), jsonb_build_object('responsaveis', jsonb_build_array(p(6), p(4)), 'titulo', 'Tarefa edita'), NULL, NULL), ok(d('edita')->'historico'->0->>'texto' LIKE 'mudou quem faz%', 'quem já estava não é conferido de novo, e gravar igual não vira histórico');
SELECT recusa($$SELECT tarefa_editar(c('edita'), '{"responsaveis": []}', NULL, NULL)$$, 'alguém para fazer', 'não fica sem responsável');
UPDATE tarefas SET prazo = current_date - 4 WHERE id = c('edita');
SELECT tarefa_editar(c('edita'), jsonb_build_object('prazo', current_date - 4, 'titulo', 'Título novo'), NULL, NULL);
SELECT ok((SELECT titulo FROM tarefas WHERE id = c('edita')) = 'Título novo', 'tarefa vencida ainda se edita');

-- ── subtarefa com dono ──
SELECT eu(2), nova('partes', '{3}'), tarefa_item_salvar(c('partes'), NULL, 'Parte do DEBIO', p(6), current_date + 3);
SELECT eu(6), ok(vez('partes') = 'sua' AND d('partes')->>'papel' = 'item' AND avisos(6, 'tarefa_subtarefa') = 1, 'dono da subtarefa vê a tarefa e é avisado');
SELECT recusa($$SELECT tarefa_item_marcar((SELECT id FROM tarefa_itens WHERE tarefa_id = c('partes')), 'tirar')$$, 'outra pessoa', 'mas não tira a subtarefa');
SELECT tarefa_item_marcar((SELECT id FROM tarefa_itens WHERE tarefa_id = c('partes')), 'feita'), ok(vez('partes') = 'outro' AND avisos(3, 'tarefa_subtarefa') = 1, 'feita: avisa quem faz a tarefa');
SELECT eu(3), recusa($$SELECT tarefa_item_salvar(c('partes'), NULL, 'Outra parte', p(6), NULL)$$, 'outro setor', 'técnico não passa subtarefa para outro setor');
SELECT eu(4), recusa($$SELECT tarefa_item_marcar((SELECT id FROM tarefa_itens WHERE tarefa_id = c('partes')), 'desfazer')$$, 'outra pessoa', 'o colega do setor não mexe na subtarefa alheia');
SELECT eu(11), recusa($$SELECT tarefa_item_marcar((SELECT id FROM tarefa_itens WHERE tarefa_id = c('partes')), 'desfazer')$$, 'fora do seu acesso', 'quem não vê a tarefa, menos ainda');

-- ── arquivos ──
CREATE FUNCTION arq(k text, n int) RETURNS text LANGUAGE sql AS $$ SELECT c(k) || '/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.pdf' $$;
SELECT eu(3), recusa($$SELECT tarefa_anexar(c('partes'), arq('partes', 1), 'laudo.pdf')$$, 'não chegou', 'arquivo que não subiu');
SELECT ok(tarefa_arquivo_pode(arq('partes', 1), 'enviar') AND NOT tarefa_arquivo_pode(arq('obs', 1) || '/x', 'enviar'), 'quem vê envia, só na pasta certa');
INSERT INTO storage.objects (bucket_id, name) VALUES ('tarefas-anexos', arq('partes', 1)), ('tarefas-anexos', arq('partes', 2)), ('outro', arq('partes', 3));
SELECT recusa($$SELECT tarefa_anexar(c('partes'), arq('partes', 3), 'x.pdf')$$, 'não chegou', 'arquivo de outro lugar');
INSERT INTO t SELECT 'anexo', tarefa_anexar(c('partes'), arq('partes', 1), 'laudo.pdf');
SELECT eu(4), ok(tarefa_arquivo_pode(arq('partes', 1), 'ler'), 'o colega do setor lê o arquivo'), recusa($$SELECT tarefa_anexo_tirar(c('anexo'))$$, 'quem enviou', 'mas não tira');
SELECT eu(11), ok(NOT tarefa_arquivo_pode(arq('partes', 1), 'ler'), 'outro setor não lê o arquivo'), recusa($$SELECT tarefa_anexar(c('partes'), arq('partes', 2), 'x.pdf')$$, 'fora do seu acesso', 'nem anexa');
SELECT eu(6), ok(tarefa_arquivo_pode(arq('partes', 1), 'ler'), 'quem vê a tarefa lê'), recusa($$SELECT tarefa_anexo_tirar(c('anexo'))$$, 'quem enviou', 'mas não tira arquivo alheio');
SELECT recusa($$SELECT tarefa_anexar(c('partes'), arq('partes', 2), 'x.pdf', (SELECT id FROM tarefa_comentarios LIMIT 1))$$, 'Comentário não encontrado', 'não anexa em comentário alheio');
SELECT eu(3), tarefa_anexo_tirar(c('anexo'));
SELECT ok(d('partes')->'anexos' = '[]' AND NOT tarefa_arquivo_pode(arq('partes', 1), 'ler') AND EXISTS (SELECT 1 FROM storage.objects WHERE name = arq('partes', 1)), 'tirado: some da tarefa e não abre mais, mas não se apaga');

-- ── tipos, assuntos e sino ──
SELECT recusa($$SELECT tarefa_tipo_salvar(NULL, 'Vistoria', true)$$, 'Super Admin', 'técnico não cria tipo');
SELECT eu(7), tarefa_tipo_salvar(NULL, 'Vistoria', true), tarefa_tipo_salvar('compra', 'Compra', false), recusa($$SELECT tarefa_tipo_salvar(NULL, 'vistoria', true)$$, 'Já existe', 'tipo repetido');
SELECT eu(3), recusa($$SELECT nova('x', '{3}', '{"tipo": "compra"}')$$, 'tipo', 'tipo fora de uso não entra em tarefa nova');
INSERT INTO imac_demandas (protocolo, titulo, dono) VALUES ('IMAC-2026-0001', 'CAR no Antimary', p(3)), ('IMAC-2026-0002', 'CAR no Chandless', p(5));
INSERT INTO projetos_analise (titulo) VALUES ('Ramal novo');
GRANT SELECT ON t TO authenticated;
SET ROLE authenticated;
SELECT ok(jsonb_array_length(tarefa_assuntos('imac')) = 1 AND tarefa_assuntos('imac')->0->>'nome' = 'IMAC-2026-0001 · CAR no Antimary' AND tarefa_assuntos('imac', (tarefa_assuntos('projeto')->0->>'id')::uuid) = '[]', 'assunto: cada um só acha o que já pode ver');
SELECT ok(jsonb_array_length(tarefa_assuntos('projeto')) = 1 AND tarefa_assuntos('nada') = '[]', 'assunto por tipo');
RESET ROLE;
SELECT ok(sino_resumo()->'itens' @> jsonb_build_array(jsonb_build_object('subtipo', 'tarefa_devolvida', 'tarefa_id', c('fluxo'))) AND (sino_resumo()->'itens'->0) ? 'pulso_id', 'o aviso do sino leva à tarefa, e o do Pulso continua');
SELECT ok(NOT EXISTS (SELECT 1 FROM notificacoes WHERE destinatario_id = remetente_id OR destinatario_id IN (p(8), p(9))), 'ninguém recebe aviso do que fez, nem quem não abre o painel');
SELECT ok(jsonb_array_length(tarefas_lista()) = (SELECT count(*) FROM tarefas x WHERE _tarefa_papel(x, p(3)) IS NOT NULL), 'a lista traz exatamente o que a pessoa vê');
SELECT ok(bool_and(_tarefa_papel(x, p(n)) IS NOT DISTINCT FROM _tarefa_papel_com(x, p(n), _tarefa_alcance(p(n)), _tarefa_setores(p(n)), n = 7)), 'a conta da lista e a da ficha dão o mesmo papel, para todos') FROM tarefas x, generate_series(1, 12) n WHERE n <> 9;

-- ── restrição e comentário de quem é do setor ──
SELECT eu(3), nova('abre', '{3}', '{"restrita": true}'), tarefa_editar(c('abre'), '{"restrita": false}', NULL, NULL), ok(d('abre')->'historico'->0->>'texto' LIKE '%o setor voltou a ver%', 'o histórico diz quem voltou a ver');
SELECT eu(4), tarefa_comentar(c('abre'), 'Tenho o contato da gráfica.'), ok(avisos(3, 'tarefa_comentario') >= 2, 'o colega comenta, e quem faz é avisado');
UPDATE usuario_lotacoes SET unidade_org_id = (SELECT id FROM unidades_organizacionais WHERE sigla = 'DAF') WHERE usuario_id = p(3);
SELECT ok(d('abre')->>'papel' = 'setor', 'quem faz mudou de setor: a tarefa continua no setor em que nasceu');
SELECT eu(3), ok(d('partes')->>'papel' = 'responsavel' AND d('subst')->>'papel' = 'responsavel', 'e ele não perde o que é dele');
SELECT 'TUDO CERTO';
