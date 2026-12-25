-- 404: banco de pesquisas para a sociedade (art. 23 da IN SEMAPI nº 1/2021) e ocorrências para o SiBBr (Fase 5).
-- Público: título, UC, instituição, situação e resumo. Relatório só se o pesquisador liberar. Nunca nome, contato ou ponto de coleta.
CREATE TABLE IF NOT EXISTS pesquisa_estudos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL CHECK (length(trim(titulo)) >= 5), autores text NOT NULL, ano int CHECK (ano BETWEEN 1850 AND 2100),
  uc_ids uuid[] NOT NULL DEFAULT '{}', link text CHECK (link IS NULL OR link ~ '^https?://'),
  ativo boolean NOT NULL DEFAULT true, criado_por uuid, criado_em timestamptz NOT NULL DEFAULT now(), atualizado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE pesquisa_estudos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pesquisa_estudos FROM PUBLIC, anon, authenticated;
ALTER TABLE pesquisas ADD COLUMN IF NOT EXISTS relatorio_publico_em timestamptz;

CREATE OR REPLACE FUNCTION pesquisa_banco_publico() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'ucs', (SELECT jsonb_agg(jsonb_build_object('id', id, 'nome', nome) ORDER BY nome) FROM unidades_conservacao WHERE esfera = 'estadual'),
    'estudos', (SELECT jsonb_agg(jsonb_build_object('id', e.id, 'titulo', e.titulo, 'autores', e.autores, 'ano', e.ano, 'ucs', e.uc_ids, 'link', e.link) ORDER BY e.ano DESC NULLS LAST, e.titulo) FROM pesquisa_estudos e WHERE e.ativo),
    'pesquisas', (SELECT jsonb_agg(jsonb_build_object('id', p.id, 'titulo', p.titulo, 'resumo', p.resumo, 'tipo', p.tipo, 'instituicao', p.pesquisador_instituicao, 'ucs', jsonb_build_array(p.uc_id), 'ano', extract(year FROM p.aap_emitida_em)::int,
        'situacao', CASE WHEN p.etapa = 'encerrada' THEN 'Concluída' WHEN p.etapa = 'relatorios' THEN 'Relatórios em análise' ELSE 'Em andamento' END, 'relatorio', p.relatorio_publico_em IS NOT NULL) ORDER BY p.aap_emitida_em DESC)
      FROM pesquisas p WHERE p.aap_numero IS NOT NULL AND p.etapa IN ('em_campo','relatorios','encerrada') AND p.resultado IN ('autorizada','concluida')))
$$;
-- quem libera (e pode voltar atrás) é o pesquisador; só relatório final já aprovado
CREATE OR REPLACE FUNCTION pesq_relatorio_liberar(p_id uuid, p_liberar boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(_pesq_eh_dono(auth.uid(), p_id), false) THEN RAISE EXCEPTION 'pesquisa: só o pesquisador responsável faz isso.'; END IF;
  IF p_liberar AND NOT EXISTS (SELECT 1 FROM pesquisa_relatorios WHERE pesquisa_id = p_id AND tipo = 'final' AND status = 'aprovado') THEN RAISE EXCEPTION 'pesquisa: o relatório final ainda não foi aprovado.'; END IF;
  UPDATE pesquisas SET relatorio_publico_em = CASE WHEN p_liberar THEN coalesce(relatorio_publico_em, now()) END WHERE id = p_id;
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, observacao)
  SELECT id, etapa, etapa, CASE WHEN p_liberar THEN 'O pesquisador liberou o relatório final para consulta pública.' ELSE 'O pesquisador retirou o relatório final da consulta pública.' END FROM pesquisas WHERE id = p_id;
END $$;
-- só a Edge Function pesquisa-relatorio-publico chama
CREATE OR REPLACE FUNCTION pesquisa_relatorio_publico_caminho(p_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT d.storage_path FROM pesquisas p JOIN pesquisa_relatorios r ON r.pesquisa_id = p.id AND r.tipo = 'final' AND r.status = 'aprovado' JOIN pesquisa_documentos d ON d.id = r.documento_id
   WHERE p.id = p_id AND p.relatorio_publico_em IS NOT NULL ORDER BY r.avaliado_em DESC NULLS LAST LIMIT 1
$$;

CREATE OR REPLACE FUNCTION _pesq_acervo_pode(p_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = p_uid AND u.ativo AND (u.perfil = 'super_admin' OR _pesq_no_setor(u.id, 'DEUC') OR _pesq_no_setor(u.id, 'DEBIO')))
$$;
CREATE OR REPLACE FUNCTION pesq_acervo_posso() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT coalesce(_pesq_acervo_pode(auth.uid()), false) $$;
CREATE OR REPLACE FUNCTION pesq_estudo_salvar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid; v_ucs uuid[];
BEGIN
  IF NOT coalesce(_pesq_acervo_pode(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: só a equipe do DEUC e do DEBIO cuida do acervo.'; END IF;
  PERFORM _pesq_texto(p->>'titulo', 5, 'o título'); PERFORM _pesq_texto(p->>'autores', 3, 'os autores');
  IF nullif(p->>'link', '') IS NOT NULL AND p->>'link' !~ '^https?://' THEN RAISE EXCEPTION 'pesquisa: o endereço precisa começar com http.'; END IF;
  SELECT array_agg(id) INTO v_ucs FROM unidades_conservacao WHERE id::text IN (SELECT jsonb_array_elements_text(coalesce(p->'ucs', '[]')));
  IF v_ucs IS NULL THEN RAISE EXCEPTION 'pesquisa: escolha pelo menos uma UC.'; END IF;
  IF nullif(p->>'id', '') IS NOT NULL THEN
    UPDATE pesquisa_estudos SET titulo = trim(p->>'titulo'), autores = trim(p->>'autores'), ano = nullif(p->>'ano', '')::int, uc_ids = v_ucs, link = nullif(trim(p->>'link'), ''), ativo = coalesce((p->>'ativo')::boolean, true), atualizado_em = now()
     WHERE id = (p->>'id')::uuid RETURNING id INTO v;
    IF v IS NULL THEN RAISE EXCEPTION 'pesquisa: estudo não encontrado.'; END IF;
  ELSE
    INSERT INTO pesquisa_estudos (titulo, autores, ano, uc_ids, link, criado_por) VALUES (trim(p->>'titulo'), trim(p->>'autores'), nullif(p->>'ano', '')::int, v_ucs, nullif(trim(p->>'link'), ''), auth.uid()) RETURNING id INTO v;
  END IF;
  RETURN v;
END $$;
-- Coletas conferidas, nos termos do Darwin Core. Espécie ameaçada sai com o ponto arredondado para 0,1° (cerca de 11 km), e isso vai escrito.
CREATE OR REPLACE FUNCTION pesq_ocorrencias() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(_pesq_acervo_pode(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: só a equipe do DEUC e do DEBIO exporta as ocorrências.'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'occurrenceID', 'siguc-ac:coleta:' || c.id, 'basisOfRecord', 'PreservedSpecimen', 'catalogNumber', c.tombamento, 'scientificName', c.nome_cientifico, 'vernacularName', c.nome_comum, 'higherClassification', c.taxon,
      'organismQuantity', c.quantidade, 'organismQuantityType', c.unidade, 'recordedBy', c.coletor, 'eventDate', to_char(c.coletado_em AT TIME ZONE 'America/Rio_Branco', 'YYYY-MM-DD"T"HH24:MI:SS') || '-05:00',
      'decimalLatitude', CASE WHEN c.ameacada THEN round(c.lat::numeric, 1) ELSE round(c.lat::numeric, 5) END, 'decimalLongitude', CASE WHEN c.ameacada THEN round(c.lng::numeric, 1) ELSE round(c.lng::numeric, 5) END, 'geodeticDatum', 'EPSG:4326',
      'coordinateUncertaintyInMeters', CASE WHEN c.ameacada THEN 8000 ELSE ceil(c.precisao_m) END, 'dataGeneralizations', CASE WHEN c.ameacada THEN 'Ponto arredondado para 0,1 grau: espécie ameaçada.' END,
      'countryCode', 'BR', 'stateProvince', 'Acre', 'locality', uc.nome, 'datasetName', p.titulo, 'institutionCode', p.pesquisador_instituicao) ORDER BY c.coletado_em)
    FROM pesquisa_coletas c JOIN pesquisas p ON p.id = c.pesquisa_id LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id
   WHERE c.retirada_em IS NULL AND c.conferida AND c.material IN ('animal','vegetal','fungo') AND c.nome_cientifico IS NOT NULL), '[]');
END $$;

DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pesq\_%' OR proname LIKE 'pesq\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pesq\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION pesquisa_banco_publico(), pesquisa_relatorio_publico_caminho(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pesquisa_banco_publico() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION pesquisa_relatorio_publico_caminho(uuid) TO service_role;
