-- Assuntos dos estudos publicados: é por eles que a página pública mostra os temas com foto.
-- A primeira separação é feita aqui, pelas palavras do título; a partir daí vale o que a equipe marcar em Estudos publicados.
ALTER TABLE pesquisa_estudos ADD COLUMN IF NOT EXISTS assuntos text[] NOT NULL DEFAULT '{}';
ALTER TABLE pesquisa_estudos DROP CONSTRAINT IF EXISTS pesquisa_estudos_assuntos_check;
ALTER TABLE pesquisa_estudos ADD CONSTRAINT pesquisa_estudos_assuntos_check
  CHECK (assuntos <@ ARRAY['mamiferos','aves','repteis','insetos','plantas','bambu','aguas','manejo']);

-- O nome da UC sai antes de procurar: "APA Lago do Amapá" não faz do estudo um estudo de lago.
WITH t AS (SELECT id, regexp_replace(regexp_replace(titulo, '(\yAPA\y|[ÁA]rea de Prote[çc][ãa]o Ambiental)[^,;]*?(Lago do Amap[áa]|Igarap[ée] S[ãa]o Francisco)', '', 'gi'), 'Florestas? Estadua(l|is)( d[oe]s?)? (Antimary|Mogno|Rios?)|planos? de manejo|complexo de Florestas P[úu]blicas', '', 'gi') t
             FROM pesquisa_estudos WHERE assuntos = '{}'),
r(k, x) AS (VALUES
  ('mamiferos', 'mamm|mam[ií]fer|primata|morcego|\ybats?\y|chiropt|\yca[çc]a\y|wildlife'),
  ('aves', '\yaves\y|\ybirds?\y|avifauna'),
  ('repteis', 'anf[ií]b|r[ée]pte|anura|squamata|turtle|testudin'),
  ('insetos', 'lepidopt|abelha|formiga'),
  ('plantas', 'palmeira|arecac|passiflora|pterid|bactris|a[çc]a[ií]|erythrina|croton|\ymogno \(|swietenia|\ycedro|mulateiro|copa[ií]ba|schizolob|sorocea|tetragastris|lianas|flor[ií]stic|fitossoc|plantas|plant commun|macr[óo]fitas|regenera|arb[óo]reo'),
  ('bambu', 'bamb[ou]|guadua'),
  ('aguas', '\ylagos?\y|\ylakes?\y|zoopl|rotifera|cladocer|limnol|\yrio acre\y|[áa]gua\y|triportheus|peixe|arraia|shrimp|hidros|ficofl|sediment|igarap[ée] por|bacia hidrogr[áa]fica|ribeirinhas'),
  ('manejo', 'manej|managed|logging|management|madeir|timber|explora[çc]|lidar|biomass|carbon|dossel|certifica[çc]|gest[ãa]o direta|florestal sustent|florestas p[úu]blicas|invent[áa]rio florestal|dendrometria|diam[ée]trica|production units'))
UPDATE pesquisa_estudos e SET assuntos = a.k FROM (SELECT t.id, array_agg(r.k ORDER BY r.k) k FROM t JOIN r ON t.t ~* r.x GROUP BY t.id) a WHERE a.id = e.id;

CREATE OR REPLACE FUNCTION pesquisa_banco_publico() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'email', (SELECT email FROM pesquisa_acervo_config),
    'ucs', (SELECT jsonb_agg(jsonb_build_object('id', id, 'nome', nome) ORDER BY nome) FROM unidades_conservacao WHERE esfera = 'estadual'),
    'estudos', (SELECT jsonb_agg(jsonb_build_object('id', e.id, 'titulo', e.titulo, 'autores', e.autores, 'ano', e.ano, 'ucs', e.uc_ids, 'link', e.link, 'referencia', e.referencia, 'doi', e.doi, 'acesso', e.acesso, 'assuntos', e.assuntos,
        'pdf', CASE WHEN a.id IS NOT NULL THEN jsonb_build_object('motivo', a.motivo, 'licenca', a.licenca, 'tamanho', a.tamanho, 'capa', a.capa IS NOT NULL) END) ORDER BY e.ano DESC NULLS LAST, e.titulo)
      FROM pesquisa_estudos e LEFT JOIN pesquisa_estudo_arquivos a ON a.estudo_id = e.id AND a.id = _pesq_pdf_publico(e.id) WHERE e.ativo),
    'pesquisas', (SELECT jsonb_agg(jsonb_build_object('id', p.id, 'titulo', p.titulo, 'resumo', p.resumo, 'tipo', p.tipo, 'instituicao', p.pesquisador_instituicao, 'ucs', jsonb_build_array(p.uc_id), 'ano', extract(year FROM p.aap_emitida_em)::int,
        'situacao', CASE WHEN p.etapa = 'encerrada' THEN 'Concluída' WHEN p.etapa = 'relatorios' THEN 'Relatórios em análise' ELSE 'Em andamento' END, 'relatorio', p.relatorio_publico_em IS NOT NULL) ORDER BY p.aap_emitida_em DESC)
      FROM pesquisas p WHERE p.aap_numero IS NOT NULL AND p.etapa IN ('em_campo','relatorios','encerrada') AND p.resultado IN ('autorizada','concluida')))
$$;

-- Igual à da 413, mais os assuntos. Sem a chave 'assuntos' no pedido (tela antiga), fica o que estava.
CREATE OR REPLACE FUNCTION pesq_estudo_salvar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid; v_ucs uuid[]; v_link text := nullif(trim(p->>'link'), ''); v_acesso text := nullif(p->>'acesso', ''); v_doi text; v_ass text[];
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
  SELECT coalesce(array_agg(DISTINCT x ORDER BY x), '{}') INTO v_ass FROM jsonb_array_elements_text(coalesce(p->'assuntos', '[]')) x;
  IF NOT v_ass <@ ARRAY['mamiferos','aves','repteis','insetos','plantas','bambu','aguas','manejo'] THEN RAISE EXCEPTION 'pesquisa: assunto inválido.'; END IF;
  IF nullif(p->>'id', '') IS NOT NULL THEN
    UPDATE pesquisa_estudos SET titulo = trim(p->>'titulo'), autores = trim(p->>'autores'), ano = nullif(p->>'ano', '')::int, uc_ids = v_ucs, link = v_link,
      acesso = CASE WHEN p ? 'acesso' THEN v_acesso WHEN v_link IS NOT DISTINCT FROM link THEN acesso END,
      referencia = CASE WHEN p ? 'referencia' THEN nullif(trim(p->>'referencia'), '') ELSE referencia END, doi = CASE WHEN p ? 'doi' THEN v_doi ELSE doi END,
      assuntos = CASE WHEN p ? 'assuntos' THEN v_ass ELSE assuntos END,
      ativo = coalesce((p->>'ativo')::boolean, true), conferido_por = NULL, conferido_em = NULL, atualizado_em = now()
     WHERE id = (p->>'id')::uuid RETURNING id INTO v;
    IF v IS NULL THEN RAISE EXCEPTION 'pesquisa: estudo não encontrado.'; END IF;
  ELSE
    INSERT INTO pesquisa_estudos (titulo, autores, ano, uc_ids, link, acesso, referencia, doi, assuntos, criado_por)
    VALUES (trim(p->>'titulo'), trim(p->>'autores'), nullif(p->>'ano', '')::int, v_ucs, v_link, v_acesso, nullif(trim(p->>'referencia'), ''), v_doi, v_ass, auth.uid()) RETURNING id INTO v;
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
