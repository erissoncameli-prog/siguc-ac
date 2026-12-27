-- 429 — ASL Fase 2: tema de cada demanda (aba Mapa do recurso)
--
-- A planilha do Monday não traz tema: o agrupamento é da SEMA e fica guardado
-- aqui, pelo código da demanda, para valer também nas próximas planilhas.
-- REPOSITÓRIO PÚBLICO: a separação das demandas reais entra direto no banco.
-- Os temas aceitos são os de ASL_TEMAS (js/asl.js).

ALTER TABLE asl_nomes ALTER COLUMN nome DROP NOT NULL;
ALTER TABLE asl_nomes ADD COLUMN IF NOT EXISTS tema text
  CHECK (tema IN ('restauracao', 'ucs', 'biodiversidade'));

CREATE OR REPLACE FUNCTION asl_dados()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(pode_ver('asl'), false) THEN
    RAISE EXCEPTION 'asl: sem acesso' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'pode_editar', coalesce(pode_editar('asl'), false),
    'planilha',   (SELECT jsonb_build_object('id', p.id, 'nome', p.nome, 'enviada_em', p.enviada_em, 'demandas', p.demandas)
                     FROM asl_planilhas p ORDER BY p.usada_em DESC LIMIT 1),
    'anterior',   (SELECT jsonb_build_object('id', p.id, 'nome', p.nome, 'enviada_em', p.enviada_em)
                     FROM asl_planilhas p ORDER BY p.usada_em DESC OFFSET 1 LIMIT 1),
    'nomes',      (SELECT coalesce(jsonb_object_agg(n.codigo, n.nome), '{}') FROM asl_nomes n WHERE n.nome IS NOT NULL),
    'temas',      (SELECT coalesce(jsonb_object_agg(n.codigo, n.tema), '{}') FROM asl_nomes n WHERE n.tema IS NOT NULL),
    'pendencias', (SELECT coalesce(jsonb_agg(to_jsonb(x) - 'criado_por' - 'excluida_em' ORDER BY x.criado_em), '[]')
                     FROM asl_pendencias x WHERE x.excluida_em IS NULL)
  );
END $$;

-- p_tema NULL = tira o tema.
CREATE OR REPLACE FUNCTION asl_tema_definir(p_codigo text, p_tema text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(pode_editar('asl'), false) THEN
    RAISE EXCEPTION 'asl: sem permissão para mudar o tema' USING ERRCODE = '42501';
  END IF;
  INSERT INTO asl_nomes (codigo, tema) VALUES (p_codigo, p_tema)
  ON CONFLICT (codigo) DO UPDATE SET tema = EXCLUDED.tema;
  RETURN p_tema;
END $$;

REVOKE ALL ON FUNCTION asl_tema_definir(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION asl_tema_definir(text, text) TO authenticated;
