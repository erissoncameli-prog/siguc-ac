-- Pulso da Equipe: quem faz o quê, anonimato, contas e supressão.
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
CREATE FUNCTION tk(x text) RETURNS text LANGUAGE sql AS $$ SELECT token FROM pulso_ciclos WHERE id = c(x) $$;
CREATE FUNCTION resp(x text, ap int, s text, v int, nota int, txt text DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$
  SELECT pulso_publico_responder(tk(x), 'aparelho-de-teste-' || lpad(ap::text, 4, '0'), s, jsonb_build_object('q1', v, 'q2', v, 'q3', v, 'q4', v, 'q5', v, 'q6', nota) || CASE WHEN txt IS NULL THEN '{}' ELSE jsonb_build_object('texto', txt) END) $$;

-- ── portas fechadas ──
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT relname, relrowsecurity FROM pg_class WHERE relname LIKE 'pulso\_%' AND relkind = 'r' LOOP
    PERFORM ok(r.relrowsecurity AND NOT has_table_privilege('anon', r.relname, 'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('authenticated', r.relname, 'SELECT,INSERT,UPDATE,DELETE'), 'tabela fechada: ' || r.relname);
  END LOOP;
  PERFORM ok((SELECT array_agg(proname::text ORDER BY proname) FROM pg_proc WHERE proname LIKE '%pulso%' AND has_function_privilege('anon', oid, 'EXECUTE')) = ARRAY['pulso_publico_ciclo', 'pulso_publico_responder'], 'visitante só executa as duas públicas');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname LIKE '\_pulso\_%' AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'peças internas fechadas a quem entrou');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname LIKE '%pulso%' AND prosecdef AND NOT coalesce(array_to_string(proconfig, ',') LIKE '%search_path%', false)), 'search_path fixo em todas');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name IN ('pulso_respostas', 'pulso_aparelhos') AND (data_type LIKE '%time%' OR data_type = 'date' OR column_name LIKE '%usuario%' OR column_name LIKE '%criado%')), 'resposta sem pessoa, data nem hora');
  PERFORM ok((SELECT count(*) FROM modulos WHERE chave = 'pulso') = 1 AND (SELECT count(*) FROM lgpd_tratamentos WHERE codigo = 'TRAT-027') = 1, 'rodar duas vezes não duplica');
  PERFORM ok(nivel_efetivo(p(5), 'pulso') = 'sem_acesso' AND NOT EXISTS (SELECT 1 FROM perfil_permissoes_padrao WHERE perfil IN ('brigadista', 'pesquisador_externo') AND nivel <> 'sem_acesso'), 'brigadista e pesquisador sem a tela');
END $$;

-- ── criar ──
SELECT eu(5), recusa($$SELECT pulso_criar('Pulso X', true, NULL, NULL, NULL)$$, 'não permite', 'brigadista não cria');
SELECT eu(6), recusa($$SELECT pulso_criar('Pulso X', true, NULL, NULL, NULL)$$, 'não permite', 'visualizador não cria');
SELECT eu(7), recusa($$SELECT pulso_criar('Pulso X', true, NULL, NULL, NULL)$$, 'não permite', 'conta desativada não cria');
SELECT eu(0), recusa($$SELECT pulso_criar('Pulso X', true, NULL, NULL, NULL)$$, 'não permite', 'sem entrar não cria');
SELECT eu(1);
SELECT recusa($$SELECT pulso_criar('  ', true, NULL, NULL, NULL)$$, 'título', 'título vazio');
SELECT recusa($$SELECT pulso_criar('Pulso X', true, 0, NULL, NULL)$$, 'esperadas', 'zero pessoas esperadas');
SELECT recusa($$SELECT pulso_criar('Pulso X', true, NULL, now() - interval '1 hour', NULL)$$, 'já passou', 'prazo no passado');
INSERT INTO t SELECT 'a', pulso_criar('Pulso de dezembro', true, 20, NULL, NULL);
SELECT ok((SELECT array_agg(s->>'chave') FROM pulso_ciclos, jsonb_array_elements(setores) s WHERE id = c('a')) = ARRAY['DEBIO','DERHQA','DEUC','DIMA','SECRETARIA','_brigadas','_monitores','_outro'], 'setores: ativos, sem divisão, sem UC, com o campo');

-- ── quem vê ──
SELECT ok(jsonb_array_length(pulso_lista()) = 1 AND pulso_lista()->0->>'papel' = 'criador', 'quem criou vê');
SELECT eu(4), ok(pulso_lista() = '[]' AND pulso_detalhe(c('a')) IS NULL AND pulso_contagem(c('a')) IS NULL AND pulso_editores_ver(c('a')) IS NULL, 'outro gestor não vê nada');
SELECT recusa($$SELECT pulso_situacao(c('a'), 'encerrar')$$, 'não pode', 'outro gestor não encerra');
SELECT recusa($$SELECT pulso_criar('Cópia', true, NULL, NULL, c('a'))$$, 'não pode copiar', 'outro gestor não copia');
-- quem é do mesmo setor vê, e só vê
SELECT ok(setor_id = (SELECT id FROM unidades_organizacionais WHERE sigla = 'DEUC'), 'o questionário nasce no setor de quem criou') FROM pulso_ciclos WHERE id = c('a');
SELECT eu(8), ok(pulso_lista()->0->>'papel' = 'setor' AND pulso_lista()->0->'do_setor'->>'sigla' = 'DEUC' AND pulso_contagem(c('a')) = 0, 'colega do setor vê');
SELECT eu(6), ok(pulso_lista()->0->>'papel' = 'setor', 'divisão conta como departamento, e o visualizador também vê');
SELECT eu(8), recusa($$SELECT pulso_situacao(c('a'), 'encerrar')$$, 'não pode', 'colega do setor não encerra'), recusa($$SELECT pulso_situacao(c('a'), 'descartar')$$, 'não pode', 'nem descarta');
SELECT recusa($$SELECT pulso_alterar(c('a'), 'Outro nome', true, 20, NULL)$$, 'não pode', 'nem muda o título'), recusa($$SELECT pulso_salvar_perguntas(c('a'), pulso_perguntas_padrao())$$, 'não pode', 'nem as perguntas');
SELECT recusa($$SELECT pulso_salvar_expectativa(c('a'), '{"q1": 3}')$$, 'não pode', 'nem registra expectativa'), recusa($$SELECT pulso_editores_salvar(c('a'), ARRAY[p(9)])$$, 'não pode', 'nem chama gente');
SELECT ok(NOT (pulso_editores_ver(c('a'))->>'pode')::boolean AND pulso_editores_ver(c('a'))->'pessoas' = 'null', 'nem recebe a lista de pessoas');
SELECT eu(9), ok(pulso_lista() = '[]', 'quem não tem setor não vê o de ninguém');
SELECT eu(3), ok(pulso_lista()->0->>'papel' = 'admin', 'super admin vê');
SELECT recusa($$SELECT pulso_alterar(c('a'), 'Outro nome', true, 20, NULL)$$, 'não pode', 'super admin não muda o questionário alheio');
SELECT recusa($$SELECT pulso_salvar_perguntas(c('a'), pulso_perguntas_padrao())$$, 'não pode', 'super admin não muda as perguntas alheias');

-- ── convidados ──
SELECT eu(1), recusa($$SELECT pulso_editores_salvar(c('a'), ARRAY[p(5)])$$, 'acesso ao Pulso', 'brigadista não pode ser convidado');
SELECT recusa($$SELECT pulso_editores_salvar(c('a'), ARRAY[p(7)])$$, 'conta ativa', 'conta desativada não pode ser convidada');
SELECT recusa($$SELECT pulso_editores_salvar(c('a'), ARRAY[p(8),p(9),p(10),p(11),p(12),p(13)])$$, 'no máximo 5', 'seis convidados');
SELECT ok(NOT (SELECT bool_or(x->>'id' IN (p(1)::text, p(5)::text, p(7)::text)) FROM jsonb_array_elements(pulso_editores_ver(c('a'))->'pessoas') x), 'lista de pessoas sem o criador, o brigadista e o desativado');
SELECT pulso_editores_salvar(c('a'), ARRAY[p(1), p(2), p(2)]);
SELECT ok((SELECT count(*) FROM pulso_editores WHERE ativo) = 1 AND (SELECT count(*) FROM notificacoes) = 1, 'convite único, com um aviso');
SELECT eu(2), ok(pulso_lista()->0->>'papel' = 'coeditor' AND sino_resumo()->'itens'->0->>'pulso_id' = c('a')::text, 'convidado vê e o aviso leva ao questionário');
SELECT recusa($$SELECT pulso_editores_salvar(c('a'), ARRAY[p(4)])$$, 'não pode', 'convidado não convida');
SELECT ok(pulso_editores_ver(c('a'))->>'pessoas' IS NULL, 'convidado não recebe a lista de pessoas');
UPDATE usuarios SET ativo = false WHERE id = p(2);
SELECT ok(pulso_lista() = '[]', 'conta desativada deixa de ver');
UPDATE usuarios SET ativo = true WHERE id = p(2);

-- ── perguntas ──
SELECT recusa($$SELECT pulso_salvar_perguntas(c('a'), '[]')$$, 'ao menos uma', 'sem perguntas');
SELECT recusa($$SELECT pulso_salvar_perguntas(c('a'), '[{"chave":"q1","tipo":"escolha","texto":"Qual?","opcoes":["Sim","sim"]}]')$$, 'repetida', 'opção repetida');
SELECT recusa($$SELECT pulso_salvar_perguntas(c('a'), '[{"chave":"q1","tipo":"escala","texto":"Um texto"},{"chave":"q1","tipo":"escala","texto":"Outro texto"}]')$$, 'repetido', 'código repetido');
SELECT recusa($$SELECT pulso_salvar_perguntas(c('a'), '[{"chave":"q1","tipo":"data","texto":"Quando?"}]')$$, 'tipo', 'tipo que não existe');
SELECT recusa($$SELECT pulso_salvar_perguntas(c('a'), (SELECT jsonb_agg(jsonb_build_object('chave','q'||i,'tipo','texto','texto','Pergunta')) FROM generate_series(1,41) i))$$, 'no máximo 40', '41 perguntas');
SELECT pulso_salvar_perguntas(c('a'), pulso_perguntas_padrao());
SELECT pulso_alterar(c('a'), 'Pulso de dezembro de 2026', true, 20, now() + interval '2 days');
SELECT ok(titulo = 'Pulso de dezembro de 2026' AND jsonb_array_length(setores) = 8, 'convidado edita antes da 1ª resposta') FROM pulso_ciclos WHERE id = c('a');
SELECT pulso_salvar_expectativa(c('a'), '{"q1": 4.5, "q3": 2, "q6": 9}');
SELECT ok(valores = '{"q1": 4.5, "q3": 2.0}', 'expectativa só das escalas') FROM pulso_expectativas;
SELECT recusa($$SELECT pulso_salvar_expectativa(c('a'), '{"q1": 6}')$$, 'de 1 a 5', 'expectativa fora da escala');

-- ── responder, como visitante ──
SELECT eu(0); SET ROLE anon;
SELECT recusa('SELECT * FROM pulso_respostas', 'permission denied', 'visitante não lê a tabela');
SELECT recusa('SELECT pulso_lista()', 'permission denied', 'visitante não lista');
RESET ROLE;
SELECT ok((pulso_publico_ciclo('nada')->>'encontrado')::boolean = false, 'código que não existe');
SELECT ok(pulso_publico_ciclo(tk('a'))->'do_setor' = '{"sigla": "DEUC", "nome": "Departamento de UCs"}', 'a página diz de que setor é, para a pessoa saber quem vai ver');
SELECT ok(pulso_publico_ciclo(tk('a')) ? 'perguntas' AND NOT pulso_publico_ciclo(tk('a')) ?| ARRAY['id', 'esperados', 'criado_por', 'n'], 'a página recebe só o que mostra');
SELECT recusa($$SELECT resp('a', 1, NULL, 4, 9)$$, 'setor', 'sem setor');
SELECT recusa($$SELECT resp('a', 1, 'VELHO', 4, 9)$$, 'setor', 'setor fora da lista');
SELECT recusa($$SELECT resp('a', 1, 'DEUC', 6, 9)$$, 'não foi entendida', 'escala acima de 5');
SELECT recusa($$SELECT resp('a', 1, 'DEUC', 4, 11)$$, 'não foi entendida', 'nota acima de 10');
SELECT recusa($$SELECT resp('a', 1, 'DEUC', 4, 9, repeat('x', 1001))$$, '1.000 letras', 'comentário comprido demais');
SELECT recusa($$SELECT pulso_publico_responder(tk('a'), 'aparelho-de-teste-0001', 'DEUC', '{"q1":4}')$$, 'obrigatórias', 'faltando obrigatória');
SELECT recusa($$SELECT pulso_publico_responder(tk('a'), 'aparelho-de-teste-0001', 'DEUC', '{"q1":{"a":1},"q2":4,"q3":4,"q4":4,"q5":4,"q6":9}')$$, 'não foi entendida', 'objeto no lugar do número');
SELECT recusa($$SELECT pulso_publico_responder(tk('a'), 'curto', 'DEUC', '{}')$$, 'aparelho', 'aparelho sem código');
SELECT ok((resp('a', 1, 'DEUC', 4, 9, '  Mais reuniões curtas  ')->>'ok')::boolean, 'resposta aceita');
SELECT ok(respostas->>'texto' = 'Mais reuniões curtas' AND setor = 'DEUC', 'comentário aparado') FROM pulso_respostas;
SELECT recusa($$SELECT resp('a', 1, 'DEBIO', 1, 0)$$, 'já respondeu', 'mesmo aparelho de novo');
SELECT ok((pulso_publico_ciclo(tk('a'), 'aparelho-de-teste-0001')->>'ja_respondeu')::boolean AND NOT (pulso_publico_ciclo(tk('a'), 'aparelho-de-teste-0002')->>'ja_respondeu')::boolean, 'a página sabe quem já respondeu');
SELECT ok(count(*) = 1, 'recusa não grava aparelho') FROM pulso_aparelhos;
SELECT eu(1);
SELECT recusa($$SELECT pulso_alterar(c('a'), 'Outro', true, 20, NULL)$$, 'não muda mais', 'configuração trava na 1ª resposta');
SELECT recusa($$SELECT pulso_salvar_perguntas(c('a'), pulso_perguntas_padrao())$$, 'não mudam mais', 'perguntas travam na 1ª resposta');
SELECT recusa($$SELECT pulso_situacao(c('a'), 'descartar')$$, 'não se descarta', 'com resposta não se descarta');

-- ── resultado: 5 respostas E encerrado ──
SELECT resp('a', i, 'DEUC', CASE WHEN i = 6 THEN 2 ELSE 4 END, 10) FROM generate_series(2, 6) i;
SELECT ok(pulso_contagem(c('a')) = 6 AND NOT pulso_detalhe(c('a')) ? 'geral' AND pulso_lista()->0->>'indices' IS NULL, 'aberto: só a contagem, mesmo com 6 respostas');
SELECT recusa($$SELECT pulso_exportar(c('a'), 'pdf')$$, 'depois de encerrar', 'aberto não exporta');
SELECT resp('a', 7, 'DEBIO', 1, 0), resp('a', 8, 'DEBIO', 1, 0), resp('a', 9, 'DERHQA', 3, 5);   -- 3 pequenos
SELECT resp('a', i, 'DIMA', 5, 10) FROM generate_series(10, 14) i;                              -- 5 na DIMA
SELECT pulso_situacao(c('a'), 'encerrar');
SELECT recusa($$SELECT pulso_situacao(c('a'), 'encerrar')$$, 'já está encerrado', 'encerrar de novo');
SELECT recusa($$SELECT resp('a', 50, 'DEUC', 4, 9)$$, 'encerrado', 'encerrado não recebe');
SELECT ok(NOT pulso_publico_ciclo(tk('a')) ? 'perguntas', 'encerrado: a página não recebe as perguntas');
SELECT recusa($$SELECT pulso_situacao(c('a'), 'reabrir')$$, 'não reabre', 'com o resultado à vista não reabre');
SELECT recusa($$SELECT pulso_salvar_expectativa(c('a'), '{"q1": 3}')$$, 'antes', 'expectativa só antes do resultado');
-- 14 respostas: 5×4 (DEUC) + 1×2 (DEUC) + 2×1 (DEBIO) + 1×3 (DERHQA) + 5×5 (DIMA) = 52 → média 3,714 → comprometimento 68
SELECT ok(g->>'n' = '14' AND g->'por_pergunta'->'q1'->>'media' = '3.71' AND g->>'comprometimento' = '68' AND g->'por_pergunta'->'q1'->'conta' = '[2, 1, 1, 5, 5]', 'média e comprometimento') FROM (SELECT pulso_detalhe(c('a'))->'geral' g) x;
-- dispersão: raiz(média dos quadrados − média²) = raiz(222/14 − 13,796) = 1,436 → sintonia 28... conferida pela fórmula
SELECT ok((g->>'sintonia')::numeric = round(100 - (SELECT stddev_pop((respostas->>'q1')::int) FROM pulso_respostas WHERE ciclo_id = c('a')) / 2 * 100), 'sintonia') FROM (SELECT pulso_detalhe(c('a'))->'geral' g) x;
-- notas: 9 (1) + 10 (5) + 10 (5) = 11 promotores; 0, 0, 5 = 3 detratores → (11 − 3) ÷ 14 = 57
SELECT ok(g->>'enps' = '57', 'recomendaria') FROM (SELECT pulso_detalhe(c('a'))->'geral' g) x;
-- pequenos somam 3: a DIMA (menor dos grandes, 5) entra com eles; sobra a DEUC
SELECT ok(jsonb_array_length(s) = 2 AND s->0->>'setor' = 'DEUC' AND s->0->>'n' = '6' AND s->1->>'setor' = '_demais' AND s->1->>'n' = '8', 'setor pequeno não sai nem por diferença') FROM (SELECT pulso_detalhe(c('a'))->'por_setor' s) x;
SELECT ok(NOT (s->0->'por_pergunta') ? 'texto' AND NOT (s->0->'por_pergunta'->'q1') ? 'conta' AND s::text NOT LIKE '%DEBIO%', 'setor só com médias') FROM (SELECT pulso_detalhe(c('a'))->'por_setor' s) x;
SELECT ok(d->'textos'->'texto' = '["Mais reuniões curtas"]' AND d->'expectativa'->>'q1' = '4.50' AND d->>'minha_expectativa' IS NULL, 'comentários e expectativa') FROM (SELECT pulso_detalhe(c('a')) d) x;
SELECT ok(pulso_lista()->0->'indices'->>'comprometimento' = '68', 'índices na lista');

-- ── exportar ──
SELECT recusa($$SELECT pulso_exportar(c('a'), 'doc')$$, 'Formato', 'formato desconhecido');
SELECT ok(pulso_exportar(c('a'), 'pdf') ? 'geral', 'exporta o que a tela mostra');
SELECT ok(jsonb_array_length(pulso_exportar_lista()) = 1, 'exporta a lista');
SELECT ok(count(*) = 2, 'cada exportação fica registrada') FROM pulso_exportacoes;
SELECT eu(4), recusa($$SELECT pulso_exportar(c('a'), 'pdf')$$, 'não pode', 'outro setor não exporta'), ok(pulso_detalhe(c('a')) IS NULL, 'nem vê o resultado');
SELECT eu(6), ok(pulso_detalhe(c('a')) ? 'geral' AND pulso_detalhe(c('a'))->'textos'->'texto' = '["Mais reuniões curtas"]', 'o setor vê o resultado e os comentários');
SELECT ok(pulso_exportar(c('a'), 'xlsx') ? 'geral', 'e baixa');
SELECT ok(count(*) = 1, 'com registro') FROM pulso_exportacoes WHERE usuario_id = p(6);
-- mudou de setor: deixa de ver o antigo; o questionário fica onde nasceu
UPDATE usuario_lotacoes SET unidade_org_id = (SELECT id FROM unidades_organizacionais WHERE sigla = 'DEBIO') WHERE usuario_id IN (p(1), p(6));
SELECT ok(pulso_detalhe(c('a')) IS NULL, 'quem saiu do setor deixa de ver');
SELECT eu(8), ok(pulso_detalhe(c('a')) ? 'geral', 'quem ficou continua vendo');
SELECT eu(4), ok(pulso_lista() = '[]', 'e o setor novo de quem criou não ganha acesso');
SELECT eu(1), ok(pulso_detalhe(c('a'))->>'papel' = 'criador', 'quem criou não perde');
UPDATE usuario_lotacoes SET unidade_org_id = (SELECT id FROM unidades_organizacionais WHERE sigla = 'DEUC') WHERE usuario_id IN (p(1), p(6));
-- setor que copia as perguntas do colega cria o seu
SELECT eu(8); INSERT INTO t SELECT 'z', pulso_criar('Do colega', true, NULL, NULL, c('a'));
SELECT ok(criado_por = p(8) AND perguntas = (SELECT perguntas FROM pulso_ciclos WHERE id = c('a')), 'colega repete com as mesmas perguntas'), pulso_situacao(c('z'), 'descartar') FROM pulso_ciclos WHERE id = c('z');
-- quem não tem setor: fica com quem criou e o Super Admin
SELECT eu(9); INSERT INTO t SELECT 'y', pulso_criar('Sem setor', true, NULL, NULL, NULL);
SELECT ok(pulso_lista()->0->'do_setor' = 'null' AND pulso_publico_ciclo(tk('y'))->'do_setor' = 'null', 'questionário de quem não tem setor');
SELECT eu(10), ok(pulso_lista() = '[]', 'dois sem setor não se veem');
SELECT eu(9), pulso_situacao(c('y'), 'descartar');
SELECT eu(5), recusa($$SELECT pulso_exportar_lista()$$, 'não permite', 'brigadista não exporta a lista');

-- ── menos de 5, prazo, reabrir, descartar ──
SELECT eu(1);
INSERT INTO t SELECT 'b', pulso_criar('Sem setor', false, NULL, NULL, c('a'));
SELECT ok(setores = '[]' AND perguntas = (SELECT perguntas FROM pulso_ciclos WHERE id = c('a')), 'copia as perguntas; sem perguntar o setor') FROM pulso_ciclos WHERE id = c('b');
SELECT resp('b', i, 'qualquer', 3, 5) FROM generate_series(1, 4) i;
SELECT ok(count(*) = 4 AND count(setor) = 0, 'setor ignorado quando não se pergunta') FROM pulso_respostas WHERE ciclo_id = c('b');
SELECT pulso_situacao(c('b'), 'encerrar');
SELECT ok(NOT pulso_detalhe(c('b')) ? 'geral' AND NOT pulso_detalhe(c('b')) ? 'textos', '4 respostas: sem resultado');
SELECT pulso_situacao(c('b'), 'reabrir');
SELECT resp('b', 5, NULL, 3, 5);
SELECT ok(NOT pulso_detalhe(c('b')) ? 'geral', 'reaberto com 5: espera encerrar');
UPDATE pulso_ciclos SET fecha_em = now() - interval '1 minute' WHERE id = c('b');
SELECT ok(d ? 'geral' AND d->'por_setor' = '[]' AND NOT (d->>'aberto')::boolean AND d->>'encerrado_em' IS NOT NULL, 'o prazo encerra sozinho e o resultado abre') FROM (SELECT pulso_detalhe(c('b')) d) x;
SELECT recusa($$SELECT resp('b', 6, NULL, 3, 5)$$, 'encerrado', 'depois do prazo não recebe');
INSERT INTO t SELECT 'c', pulso_criar('Por engano', true, NULL, NULL, NULL);
SELECT pulso_situacao(c('c'), 'descartar');
SELECT ok(jsonb_array_length(pulso_lista()) = 2 AND pulso_detalhe(c('c')) IS NULL AND (pulso_publico_ciclo(tk('c'))->>'encontrado')::boolean = false, 'descartado some das telas e do QR');
SELECT recusa($$SELECT pulso_situacao(c('c'), 'reabrir')$$, 'não pode', 'descartado não volta');

-- ── tipos variados: invertida e escolha ──
INSERT INTO t SELECT 'd', pulso_criar('Tipos', true, NULL, NULL, NULL);
SELECT pulso_salvar_perguntas(c('d'), '[{"chave":"e1","tipo":"escala","tema":"Peso","texto":"Estou sobrecarregado.","invertida":true},{"chave":"op","tipo":"escolha","texto":"Prefere o quê?","opcoes":["Manhã","Tarde"]}]');
SELECT pulso_publico_responder(tk('d'), 'aparelho-de-teste-' || lpad(i::text, 4, '0'), (ARRAY['DEUC','DEUC','DEUC','DEUC','DEUC','DEBIO','DEBIO','DEBIO','DEBIO','DEBIO'])[i], jsonb_build_object('e1', 1, 'op', i % 2)) FROM generate_series(1, 10) i;
SELECT recusa($$SELECT pulso_publico_responder(tk('d'), 'aparelho-de-teste-0099', 'DEUC', '{"e1":1,"op":2}')$$, 'não foi entendida', 'opção que não existe');
SELECT pulso_situacao(c('d'), 'encerrar');
SELECT ok(g->>'comprometimento' = '100' AND g->>'enps' IS NULL AND g->'por_pergunta'->'e1'->>'media_ajustada' = '5.00' AND g->'por_pergunta'->'op'->'conta' = '[5, 5]', 'frase negativa conta ao contrário; escolha conta por opção') FROM (SELECT pulso_detalhe(c('d'))->'geral' g) x;
SELECT ok(jsonb_array_length(s) = 2 AND s::text NOT LIKE '%_demais%' AND NOT (s->0->'por_pergunta') ? 'op', 'dois setores de 5: sem "demais"; escolha não sai por setor') FROM (SELECT pulso_detalhe(c('d'))->'por_setor' s) x;

-- ── tirar convidado ──
SELECT pulso_editores_salvar(c('a'), '{}');
SELECT ok(count(*) = 1 AND bool_and(NOT ativo AND removido_por = p(1) AND removido_em IS NOT NULL), 'tirar guarda quem e quando') FROM pulso_editores;
SELECT eu(2), ok(pulso_lista() = '[]', 'quem saiu deixa de ver');
\echo TUDO CERTO
