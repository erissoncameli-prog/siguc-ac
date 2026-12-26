-- 413: de onde vem cada estudo do acervo e onde ele pode ser lido (etapa 1 do acesso às pesquisas).
-- Três situações: texto completo aberto na fonte, só o resumo na fonte, acesso restrito na fonte. Vazio = não localizado.
-- Quem confirma que a referência e o endereço estão certos é o DEBIO. Mudou o estudo, a confirmação cai.
ALTER TABLE pesquisa_estudos
  ADD COLUMN IF NOT EXISTS referencia text,
  ADD COLUMN IF NOT EXISTS doi text CHECK (doi ~ '^10\.\d{4,9}/\S+$'),
  ADD COLUMN IF NOT EXISTS acesso text CHECK (acesso IN ('aberto','resumo','restrito')),
  ADD COLUMN IF NOT EXISTS conferido_por uuid,
  ADD COLUMN IF NOT EXISTS conferido_em timestamptz;
ALTER TABLE pesquisa_estudos DROP CONSTRAINT IF EXISTS pesquisa_estudos_acesso_link;
ALTER TABLE pesquisa_estudos ADD CONSTRAINT pesquisa_estudos_acesso_link CHECK (acesso IS NULL OR link IS NOT NULL);

-- e-mail que recebe os pedidos de estudo; vazio = a página pública manda pedir ao autor
CREATE TABLE IF NOT EXISTS pesquisa_acervo_config (unico boolean PRIMARY KEY DEFAULT true CHECK (unico), email text CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'), atualizado_por uuid, atualizado_em timestamptz NOT NULL DEFAULT now());
ALTER TABLE pesquisa_acervo_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pesquisa_acervo_config FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION pesquisa_banco_publico() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'email', (SELECT email FROM pesquisa_acervo_config),
    'ucs', (SELECT jsonb_agg(jsonb_build_object('id', id, 'nome', nome) ORDER BY nome) FROM unidades_conservacao WHERE esfera = 'estadual'),
    'estudos', (SELECT jsonb_agg(jsonb_build_object('id', e.id, 'titulo', e.titulo, 'autores', e.autores, 'ano', e.ano, 'ucs', e.uc_ids, 'link', e.link, 'referencia', e.referencia, 'doi', e.doi, 'acesso', e.acesso) ORDER BY e.ano DESC NULLS LAST, e.titulo) FROM pesquisa_estudos e WHERE e.ativo),
    'pesquisas', (SELECT jsonb_agg(jsonb_build_object('id', p.id, 'titulo', p.titulo, 'resumo', p.resumo, 'tipo', p.tipo, 'instituicao', p.pesquisador_instituicao, 'ucs', jsonb_build_array(p.uc_id), 'ano', extract(year FROM p.aap_emitida_em)::int,
        'situacao', CASE WHEN p.etapa = 'encerrada' THEN 'Concluída' WHEN p.etapa = 'relatorios' THEN 'Relatórios em análise' ELSE 'Em andamento' END, 'relatorio', p.relatorio_publico_em IS NOT NULL) ORDER BY p.aap_emitida_em DESC)
      FROM pesquisas p WHERE p.aap_numero IS NOT NULL AND p.etapa IN ('em_campo','relatorios','encerrada') AND p.resultado IN ('autorizada','concluida')))
$$;

CREATE OR REPLACE FUNCTION _pesq_acervo_confirma(p_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = p_uid AND u.ativo AND (u.perfil = 'super_admin' OR _pesq_no_setor(u.id, 'DEBIO')))
$$;
-- o que a pessoa pode fazer no acervo e quais estudos já foram confirmados
CREATE OR REPLACE FUNCTION pesq_acervo_situacao() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('edita', coalesce(_pesq_acervo_pode(auth.uid()), false), 'confirma', coalesce(_pesq_acervo_confirma(auth.uid()), false),
    'confirmados', CASE WHEN _pesq_acervo_pode(auth.uid()) THEN (SELECT coalesce(jsonb_agg(id), '[]') FROM pesquisa_estudos WHERE ativo AND conferido_em IS NOT NULL) ELSE '[]' END)
$$;
CREATE OR REPLACE FUNCTION pesq_estudo_confirmar(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(_pesq_acervo_confirma(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: quem confirma o estudo é a equipe do DEBIO.'; END IF;
  UPDATE pesquisa_estudos SET conferido_por = auth.uid(), conferido_em = now() WHERE id = p_id AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: estudo não encontrado.'; END IF;
END $$;
CREATE OR REPLACE FUNCTION pesq_acervo_email(p_email text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v text := nullif(trim(p_email), '');
BEGIN
  IF NOT coalesce(_pesq_acervo_confirma(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: quem define o e-mail dos pedidos é a equipe do DEBIO.'; END IF;
  IF v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'pesquisa: confira o e-mail.'; END IF;
  INSERT INTO pesquisa_acervo_config (email, atualizado_por) VALUES (v, auth.uid())
  ON CONFLICT (unico) DO UPDATE SET email = excluded.email, atualizado_por = excluded.atualizado_por, atualizado_em = now();
END $$;

-- campo que a tela não mandou fica como está
CREATE OR REPLACE FUNCTION pesq_estudo_salvar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid; v_ucs uuid[]; v_link text := nullif(trim(p->>'link'), ''); v_acesso text := nullif(p->>'acesso', ''); v_doi text;
BEGIN
  IF NOT coalesce(_pesq_acervo_pode(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: só a equipe do DEUC e do DEBIO cuida do acervo.'; END IF;
  PERFORM _pesq_texto(p->>'titulo', 5, 'o título'); PERFORM _pesq_texto(p->>'autores', 3, 'os autores');
  IF v_link !~ '^https?://' THEN RAISE EXCEPTION 'pesquisa: o endereço precisa começar com http.'; END IF;
  IF v_acesso IS NOT NULL AND v_link IS NULL THEN RAISE EXCEPTION 'pesquisa: informe o endereço onde o estudo pode ser lido.'; END IF;
  IF p ? 'acesso' AND v_acesso IS NULL AND v_link IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: diga o que a pessoa encontra nesse endereço.'; END IF;
  IF v_acesso NOT IN ('aberto','resumo','restrito') THEN RAISE EXCEPTION 'pesquisa: situação do acesso inválida.'; END IF;
  v_doi := nullif(regexp_replace(trim(p->>'doi'), '^(https?://(dx\.)?doi\.org/|doi:\s*)', '', 'i'), '');
  IF v_doi !~ '^10\.\d{4,9}/\S+$' THEN RAISE EXCEPTION 'pesquisa: o DOI começa com 10. e tem uma barra, como 10.1590/abc123.'; END IF;
  SELECT array_agg(id) INTO v_ucs FROM unidades_conservacao WHERE id::text IN (SELECT jsonb_array_elements_text(coalesce(p->'ucs', '[]')));
  IF v_ucs IS NULL THEN RAISE EXCEPTION 'pesquisa: escolha pelo menos uma UC.'; END IF;
  IF nullif(p->>'id', '') IS NOT NULL THEN
    UPDATE pesquisa_estudos SET titulo = trim(p->>'titulo'), autores = trim(p->>'autores'), ano = nullif(p->>'ano', '')::int, uc_ids = v_ucs, link = v_link,
      acesso = CASE WHEN p ? 'acesso' THEN v_acesso WHEN v_link IS NOT DISTINCT FROM link THEN acesso END,
      referencia = CASE WHEN p ? 'referencia' THEN nullif(trim(p->>'referencia'), '') ELSE referencia END, doi = CASE WHEN p ? 'doi' THEN v_doi ELSE doi END,
      ativo = coalesce((p->>'ativo')::boolean, true), conferido_por = NULL, conferido_em = NULL, atualizado_em = now()
     WHERE id = (p->>'id')::uuid RETURNING id INTO v;
    IF v IS NULL THEN RAISE EXCEPTION 'pesquisa: estudo não encontrado.'; END IF;
  ELSE
    INSERT INTO pesquisa_estudos (titulo, autores, ano, uc_ids, link, acesso, referencia, doi, criado_por)
    VALUES (trim(p->>'titulo'), trim(p->>'autores'), nullif(p->>'ano', '')::int, v_ucs, v_link, v_acesso, nullif(trim(p->>'referencia'), ''), v_doi, auth.uid()) RETURNING id INTO v;
  END IF;
  RETURN v;
END $$;

DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pesq\_%' OR proname LIKE 'pesq\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pesq\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
