-- 458 — Painel de reuniões (29/12/2026, pedido e seis decisões do dono). Plano em docs/tarefas/plano.md.
--
-- Página própria (pages/reunioes.html) sobre o que o Painel de Tarefas já guarda: não há tabela nova, e ninguém preenche nada a mais.
-- QUEM VÊ: cada setor as reuniões dele; a chefia, também as de baixo; o Super Admin, todas. Reunião de outro setor em que a pessoa só foi chamada
--   continua na lista de Tarefas, mas não entra aqui: um pedaço do outro setor pareceria o setor inteiro.
-- GÊNERO, COR E IDADE (reunioes_publico): só a chefia e o Super Admin, e só em totais de 5 respostas ou mais. A resposta de quem não autorizou entra
--   em bloco, com a lista fechada e 5 ou mais delas NAQUELA reunião, como já é na ficha: trocar os filtros não isola ninguém. Cis e trans não
--   saem daqui, só no arquivo da lista.
-- NENHUM NOME sai destas funções: a pessoa vira um número que só vale naquela chamada, para contar presenças e pessoas.
-- LOTAÇÃO: a página da lista passa a sugerir os setores e as instituições já usadas, e "Deuc" ou "Diretoria de Adm e Finanças" contam no setor certo.

-- ── Projeto da reunião ──────────────────────────────────────
-- Projeto novo = mais uma opção nesta lista. A tela desenha daqui.
UPDATE tarefa_tipos SET campos = campos || '[{"chave": "projeto", "rotulo": "Projeto", "tipo": "select", "opcoes": ["ASL Fase 2", "Fundo Amazônia"], "dica": "Para separar o público e o relatório de cada projeto"}]'::jsonb
 WHERE codigo = 'reuniao' AND NOT campos @> '[{"chave": "projeto"}]';

-- Mudar só o projeto não avisa quem foi chamado
DO $mudar$ DECLARE d text := pg_get_functiondef('public.tarefa_editar(uuid,jsonb,text,integer)'::regprocedure); a text := $a$(n.dados - 'pauta' - 'de_fora') <> (t.dados - 'pauta' - 'de_fora')$a$; BEGIN
  IF d LIKE '%- ''projeto'')%' THEN RETURN; END IF;
  IF position(a IN d) = 0 THEN RAISE EXCEPTION '458: tarefa_editar não é a que esta migration conhece'; END IF;
  EXECUTE replace(d, a, $b$(n.dados - 'pauta' - 'de_fora' - 'projeto') <> (t.dados - 'pauta' - 'de_fora' - 'projeto')$b$);
END $mudar$;

-- Reunião já encerrada não se edita; o projeto, sim, sem reabrir nem avisar ninguém. Vazio tira o projeto.
CREATE OR REPLACE FUNCTION reuniao_projeto(p_tarefa uuid, p_projeto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _tarefa_exigir(p_tarefa); v text := nullif(btrim(coalesce(p_projeto, '')), '');
BEGIN
  IF t.tipo <> 'reuniao' THEN RAISE EXCEPTION 'tarefa: Só reunião tem projeto.'; END IF;
  IF NOT _tarefa_edita(t, auth.uid()) THEN RAISE EXCEPTION 'tarefa: Quem muda o projeto é quem organiza a reunião ou a chefia do setor.' USING ERRCODE = '42501'; END IF;
  IF v IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tarefa_tipos, jsonb_array_elements(campos) c WHERE codigo = 'reuniao' AND c->>'chave' = 'projeto' AND c->'opcoes' ? v) THEN RAISE EXCEPTION 'tarefa: Escolha o projeto na lista.'; END IF;
  IF v IS NOT DISTINCT FROM t.dados->>'projeto' THEN RETURN; END IF;
  UPDATE tarefas SET dados = CASE WHEN v IS NULL THEN dados - 'projeto' ELSE dados || jsonb_build_object('projeto', v) END, versao = versao + 1 WHERE id = t.id;
  PERFORM _tarefa_evento(t.id, CASE WHEN v IS NULL THEN 'tirou a reunião do projeto ' || (t.dados->>'projeto') ELSE 'pôs a reunião no projeto ' || v END);
END $$;

-- ── De onde a pessoa é ──────────────────────────────────────
-- A lotação escrita à mão, sem acento, sem "SEMA" na frente e com as abreviaturas por extenso
CREATE OR REPLACE FUNCTION _presenca_lotacao_chave(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT regexp_replace(regexp_replace(regexp_replace(regexp_replace(_presenca_chave(p), '^sema (ac )?(?=.)', ''), '\madm\M', 'administracao', 'g'), '\m(dep|dept|depto|dpto)\M', 'departamento', 'g'), '\mucs?\M(?! \d)', 'unidades de conservacao', 'g')
$$;
-- A sigla do setor; 'SEMA' quando a pessoa só escreveu a Secretaria; vazio para quem é de fora. Com dois setores ("DAF, DEBIO"), vale o primeiro.
CREATE OR REPLACE FUNCTION _presenca_lotacao(p text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH k(chave, o) AS (VALUES (_presenca_lotacao_chave(p), 1), (_presenca_lotacao_chave(split_part(p, ',', 1)), 2)),
  so(chave) AS (SELECT unnest(ARRAY['sema', 'sema ac', 'secretaria de estado do meio ambiente', 'secretaria de estado do meio ambiente do acre', 'secretaria de estado de meio ambiente', 'secretaria do meio ambiente', 'secretaria de meio ambiente']))
  SELECT coalesce((SELECT s.sigla FROM k JOIN unidades_organizacionais u ON k.chave = _presenca_lotacao_chave(u.sigla) OR (k.chave = _presenca_lotacao_chave(u.nome) AND k.chave NOT IN (SELECT chave FROM so))
                     JOIN unidades_organizacionais s ON s.id = _tarefa_setor(u.id) ORDER BY k.o, u.ativo DESC LIMIT 1),
    (SELECT 'SEMA' FROM k WHERE chave IN (SELECT chave FROM so) LIMIT 1))
$$;

-- O que a página oferece enquanto a pessoa escreve: [o que fica escrito, o nome por extenso].
-- Lugar escrito à mão só vira sugestão depois de usado por 3 pessoas: a página é pública, e alguém pode ter escrito ali um nome ou endereço.
CREATE OR REPLACE FUNCTION _presenca_sugestoes() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH base(nome) AS (SELECT unnest(ARRAY['Corpo de Bombeiros', 'Embrapa Acre', 'Funai', 'Ibama', 'ICMBio', 'Ifac', 'IMAC', 'Incra', 'Ministério Público do Acre', 'Ufac'])),
  usadas AS (SELECT mode() WITHIN GROUP (ORDER BY de_onde) AS nome FROM presenca_assinaturas WHERE ativo GROUP BY _presenca_chave(de_onde) HAVING count(DISTINCT coalesce(usuario_id::text, chave)) >= 3 ORDER BY count(*) DESC LIMIT 80),
  fora AS (SELECT nome FROM base UNION ALL SELECT nome FROM usadas u WHERE _presenca_lotacao(nome) IS NULL AND NOT EXISTS (SELECT 1 FROM base b WHERE _presenca_chave(b.nome) = _presenca_chave(u.nome)))
  SELECT (SELECT coalesce(jsonb_agg(jsonb_build_array(sigla, nome) ORDER BY sigla), '[]') FROM unidades_organizacionais WHERE ativo) || (SELECT jsonb_agg(jsonb_build_array(nome, '') ORDER BY _presenca_chave(nome)) FROM fora)
$$;
CREATE OR REPLACE FUNCTION presenca_lotacoes() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$ BEGIN PERFORM _tarefa_eu(); RETURN _presenca_sugestoes(); END $$;

-- A página do QR (457) leva as sugestões junto
DO $mudar$ DECLARE d text := pg_get_functiondef('public.presenca_publica(text)'::regprocedure); a text := $a$'autorizacao', _presenca_autorizacao(),$a$; BEGIN
  IF d LIKE '%_presenca_sugestoes%' THEN RETURN; END IF;
  IF position(a IN d) = 0 THEN RAISE EXCEPTION '458: presenca_publica não é a que esta migration conhece'; END IF;
  EXECUTE replace(d, a, a || $b$ 'lotacoes', _presenca_sugestoes(),$b$);
END $mudar$;

-- ── O painel ────────────────────────────────────────────────
-- As reuniões que entram para esta pessoa, e em quais ela vê o público. É a única conta disso.
CREATE OR REPLACE FUNCTION _reunioes_visiveis(p uuid) RETURNS TABLE (t tarefas, publico boolean, estado text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_alcance uuid[] := _tarefa_alcance(p); v_setores uuid[] := _tarefa_setores(p); v_super boolean := EXISTS (SELECT 1 FROM usuarios WHERE id = p AND ativo AND perfil = 'super_admin');
BEGIN
  RETURN QUERY SELECT x.r, v_super OR (x.papel IN ('criador', 'responsavel', 'chefia') AND _tarefa_do_setor(x.r, v_alcance)),
      CASE WHEN (x.r).situacao = 'cancelada' THEN 'cancelada' WHEN (x.r).situacao = 'concluida' OR now() > _tarefa_reuniao_fim((x.r).dados) THEN 'realizada' ELSE 'marcada' END
    FROM (SELECT r, _tarefa_papel_com(r, p, v_alcance, v_setores, v_super) AS papel FROM tarefas r WHERE r.tipo = 'reuniao') x
   WHERE x.papel IS NOT NULL AND (v_super OR x.papel = 'criador' OR _tarefa_do_setor(x.r, v_alcance || v_setores));
END $$;

-- Uma linha por reunião; as contas de cada filtro são feitas na tela. presencas = [pessoa, de onde (posição em "origens"), foi chamada].
CREATE OR REPLACE FUNCTION reunioes_painel() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := _tarefa_eu(); v_alcance uuid[] := _tarefa_alcance(v); v_setores uuid[] := _tarefa_setores(v); v_super boolean := is_super_admin();
BEGIN
  RETURN (
    WITH r AS MATERIALIZED (SELECT (x.t).*, x.estado, array_remove((x.t).criado_por || _tarefa_participantes((x.t).id), NULL) AS chamados FROM _reunioes_visiveis(v) x),
    a AS MATERIALIZED (SELECT a.tarefa_id, a.usuario_id, coalesce(a.usuario_id::text, a.chave) AS quem, a.de_onde, coalesce(a.usuario_id = ANY (r.chamados), false) AS chamado FROM presenca_assinaturas a JOIN r ON r.id = a.tarefa_id AND r.estado = 'realizada' WHERE a.ativo),
    l AS MATERIALIZED (SELECT z.de_onde, _presenca_lotacao(z.de_onde) AS setor, _presenca_chave(z.de_onde) AS chave FROM (SELECT DISTINCT de_onde FROM a) z),
    -- quem tem conta e não escreveu um setor conta no setor do cadastro
    o AS MATERIALIZED (SELECT a.tarefa_id, a.chamado, dense_rank() OVER (ORDER BY a.quem) AS pessoa, a.de_onde, l.chave, coalesce(l.setor, CASE WHEN a.usuario_id IS NOT NULL THEN coalesce((SELECT sigla FROM unidades_organizacionais WHERE id = (_tarefa_setores(a.usuario_id))[1]), 'SEMA') END) AS setor FROM a JOIN l USING (de_onde)),
    g AS (SELECT coalesce(setor, chave) AS chave, setor IS NOT NULL AS sema, coalesce(max(setor), mode() WITHIN GROUP (ORDER BY de_onde)) AS nome, row_number() OVER (ORDER BY (setor IS NOT NULL) DESC, coalesce(setor, chave)) - 1 AS i FROM o GROUP BY 1, 2),
    p AS (SELECT o.tarefa_id, jsonb_agg(jsonb_build_array(o.pessoa, g.i, o.chamado::int) ORDER BY o.pessoa) AS lista FROM o JOIN g ON g.chave = coalesce(o.setor, o.chave) AND g.sema = (o.setor IS NOT NULL) GROUP BY 1),
    f AS (SELECT f.origem_id, count(*) FILTER (WHERE f.situacao = 'concluida') AS feitas, count(*) FILTER (WHERE f.situacao <> 'concluida') AS abertas, count(*) FILTER (WHERE f.situacao IN ('a_fazer', 'andamento', 'bloqueada') AND f.prazo < _tarefa_hoje()) AS vencidas
            FROM tarefas f JOIN r ON r.id = f.origem_id WHERE f.tipo <> 'reuniao' AND f.situacao <> 'cancelada' AND _tarefa_papel_com(f, v, v_alcance, v_setores, v_super) IS NOT NULL GROUP BY 1)
    SELECT jsonb_build_object('hoje', _tarefa_hoje(), 'cria', coalesce(pode_editar('tarefas'), false), 'super', v_super, 'chefia', cardinality(v_alcance) > 0, 'tem_setor', cardinality(v_setores) > 0,
      'projetos', (SELECT c->'opcoes' FROM tarefa_tipos, jsonb_array_elements(campos) c WHERE codigo = 'reuniao' AND c->>'chave' = 'projeto'),
      'setores', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'sigla', s.sigla, 'nome', s.nome) ORDER BY s.sigla), '[]') FROM unidades_organizacionais s WHERE s.id IN (SELECT setor_id FROM r)),
      'origens', (SELECT coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'sema', sema) ORDER BY i), '[]') FROM g),
      'reunioes', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'codigo', 'T-' || lpad(r.numero::text, greatest(4, length(r.numero::text)), '0'), 'titulo', r.titulo, 'dia', r.dados->>'dia', 'hora', r.dados->>'hora', 'setor', r.setor_id, 'projeto', coalesce(r.dados->>'projeto', ''),
          'restrita', r.restrita, 'estado', r.estado, 'decidida', r.situacao = 'concluida', 'chamados', cardinality(r.chamados),
          'sem_resposta', CASE WHEN r.estado = 'marcada' THEN (SELECT count(*) FROM tarefa_pessoas x WHERE x.tarefa_id = r.id AND x.ativo AND x.papel = 'observador' AND x.resposta IS NULL) ELSE 0 END,
          'feitas', coalesce(f.feitas, 0), 'abertas', coalesce(f.abertas, 0), 'vencidas', coalesce(f.vencidas, 0), 'presencas', coalesce(p.lista, '[]')) ORDER BY r.dados->>'dia' DESC, r.dados->>'hora' DESC, r.numero DESC), '[]')
        FROM r LEFT JOIN p ON p.tarefa_id = r.id LEFT JOIN f ON f.origem_id = r.id)));
END $$;

-- O público, já somado e com a trava. p_setor e p_projeto: vazio = todos; '' = sem setor, sem projeto. por_setor não segue p_setor: é a comparação.
CREATE OR REPLACE FUNCTION reunioes_publico(p_de date DEFAULT NULL, p_ate date DEFAULT NULL, p_setor text DEFAULT NULL, p_projeto text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := _tarefa_eu();
BEGIN
  IF NOT (is_super_admin() OR cardinality(_tarefa_alcance(v)) > 0) THEN RETURN NULL; END IF;
  RETURN (
    WITH r AS MATERIALIZED (SELECT (x.t).id, coalesce((x.t).setor_id::text, '') AS setor, l.perfil, _presenca_estado(l, x.t) <> 'aberta' AS fechada, p_setor IS NULL OR coalesce((x.t).setor_id::text, '') = p_setor AS dentro
        FROM _reunioes_visiveis(v) x JOIN presenca_listas l ON l.tarefa_id = (x.t).id
       WHERE x.publico AND x.estado = 'realizada' AND (p_de IS NULL OR (x.t).prazo >= p_de) AND (p_ate IS NULL OR (x.t).prazo <= p_ate) AND (p_projeto IS NULL OR coalesce((x.t).dados->>'projeto', '') = p_projeto)),
    s AS MATERIALIZED (SELECT r.id, r.setor, r.dentro, count(*) AS n, count(*) >= 5 AND r.fechada AS entra FROM r JOIN presenca_perfis p ON p.tarefa_id = r.id GROUP BY 1, 2, 3, r.fechada),
    q AS MATERIALIZED (SELECT y.setor, y.dentro, CASE WHEN y.genero LIKE 'mulher%' THEN 'mulher' WHEN y.genero LIKE 'homem%' THEN 'homem' ELSE y.genero END AS genero, y.raca, y.idade FROM (
        SELECT r.setor, r.dentro, a.genero, a.raca, a.idade FROM r JOIN presenca_assinaturas a ON a.tarefa_id = r.id AND a.ativo AND a.genero IS NOT NULL
        UNION ALL SELECT s.setor, s.dentro, p.genero, p.raca, p.idade FROM s JOIN presenca_perfis p ON p.tarefa_id = s.id WHERE s.entra) y),
    n AS (SELECT count(*) AS n FROM q WHERE dentro)
    SELECT jsonb_build_object('n', n.n, 'fora', (SELECT coalesce(sum(s.n), 0) FROM s WHERE dentro AND NOT entra), 'presencas', (SELECT count(*) FROM r JOIN presenca_assinaturas a ON a.tarefa_id = r.id AND a.ativo WHERE r.dentro), 'sem_pergunta', (SELECT count(*) FROM r WHERE dentro AND NOT perfil))
      || CASE WHEN n.n < 5 THEN '{}' ELSE jsonb_build_object(
        'genero', (SELECT jsonb_object_agg(genero, k) FROM (SELECT genero, count(*) AS k FROM q WHERE dentro GROUP BY 1) z),
        'raca', (SELECT jsonb_object_agg(raca, k) FROM (SELECT raca, count(*) AS k FROM q WHERE dentro GROUP BY 1) z),
        'idade', (SELECT jsonb_object_agg(idade, k) FROM (SELECT idade, count(*) AS k FROM q WHERE dentro GROUP BY 1) z)) END
      || jsonb_build_object('por_setor', (SELECT coalesce(jsonb_agg(jsonb_build_object('setor', z.setor, 'n', z.k) || CASE WHEN z.k < 5 THEN '{}' ELSE jsonb_build_object('genero', (SELECT jsonb_object_agg(w.genero, w.k) FROM (SELECT genero, count(*) AS k FROM q WHERE q.setor = z.setor GROUP BY 1) w)) END ORDER BY z.setor), '[]')
          FROM (SELECT setor, count(*) AS k FROM q GROUP BY 1) z)) FROM n);
END $$;

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname IN ('reuniao_projeto', '_presenca_lotacao_chave', '_presenca_lotacao', '_presenca_sugestoes', 'presenca_lotacoes', '_reunioes_visiveis', 'reunioes_painel', 'reunioes_publico') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION reuniao_projeto(uuid, text), presenca_lotacoes(), reunioes_painel(), reunioes_publico(date, date, text, text) TO authenticated;

-- ── LGPD ────────────────────────────────────────────────────
UPDATE lgpd_tratamentos SET
  compartilhamento = 'Uso interno: nomes e lotação para quem vê a reunião; contato só para quem organiza e a chefia do setor; totais de cor, idade e gênero, para quem organiza (da própria reunião), a chefia e o Super Admin. Arquivo: quem financia, fiscaliza ou é parceiro da atividade, com contato e perfil só de quem autorizou. Operadores: Supabase e Vercel.',
  observacoes = 'Migrations 451, 457 e 458. Nenhuma leitura direta das tabelas. De quem não autorizou, e de menor de 18 anos, o perfil é guardado sem nome, sem hora e sem ligação com a assinatura, e só entra nos totais com a lista fechada e 5 respostas ou mais naquela reunião. O painel de reuniões não traz nome de ninguém e só mostra o público a partir de 5 respostas. Cada download da lista fica no histórico da reunião.'
WHERE codigo = 'TRAT-029';
