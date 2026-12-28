-- 446 · Biomonitor: fotos da temporada postas pela mesa.
-- As do app (445) pertencem a um registro de ninho. A foto da câmera da equipe, no dia da soltura, é da TEMPORADA: não havia onde
-- guardar. Aqui ela ganha etapa, data, lugar e legenda, e entra nos mesmos relatórios por bio_fotos_temporada().
--   · O arquivo fica no bucket PRIVADO biomonitor-fotos, na pasta temporada/, como as do app.
--   · Tabela sem acesso direto: lê-se por bio_fotos_temporada() e grava-se por bio_fotos_mesa_salvar(), só quem edita o módulo.
--   · Excluir marca a linha (com quem e quando) e devolve o caminho para a tela apagar o arquivo.

CREATE TABLE IF NOT EXISTS public.bio_fotos_mesa (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ordem        integer GENERATED ALWAYS AS IDENTITY,
  temporada_id uuid NOT NULL REFERENCES public.temporadas_biomonitor(id),
  etapa        text NOT NULL CHECK (etapa IN ('encontro','transferencia','visita','nascimento','bercario','soltura')),
  data         date NOT NULL,
  lugar        text CHECK (char_length(lugar) <= 120),
  legenda      text CHECK (char_length(legenda) <= 200),
  caminho      text NOT NULL UNIQUE CHECK (caminho ~ '^temporada/[0-9a-f-]{36}\.(jpg|webp|png)$'),
  criado_por   uuid REFERENCES public.usuarios(id),
  criado_em    timestamptz NOT NULL DEFAULT now(),
  excluida_por uuid REFERENCES public.usuarios(id),
  excluida_em  timestamptz
);
COMMENT ON TABLE public.bio_fotos_mesa IS 'Fotos da temporada postas pela mesa nos relatórios do Biomonitor. Arquivo em biomonitor-fotos/temporada/.';
CREATE INDEX IF NOT EXISTS bio_fotos_mesa_temporada_idx ON public.bio_fotos_mesa (temporada_id) WHERE excluida_em IS NULL;
ALTER TABLE public.bio_fotos_mesa ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bio_fotos_mesa FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_trilha_bio_fotos_mesa AFTER INSERT OR UPDATE OR DELETE ON public.bio_fotos_mesa
  FOR EACH ROW EXECUTE FUNCTION public.trilha_auditoria_registrar('id');

-- Põe, corrige e exclui de uma vez: ou tudo, ou nada. p_fotos = [{caminho (nova) | id (já posta), etapa, data, lugar, legenda}].
CREATE OR REPLACE FUNCTION public.bio_fotos_mesa_salvar(p_temporada_id uuid, p_fotos jsonb DEFAULT '[]', p_excluir uuid[] DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE t temporadas_biomonitor%ROWTYPE; f jsonb; v_data date; v_ate date; v_lugar text; v_leg text; v_tirados jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(pode_editar('biomonitor'), false) THEN
    RAISE EXCEPTION 'você não pode pôr fotos no relatório.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO t FROM temporadas_biomonitor WHERE id = p_temporada_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'escolha a temporada das fotos.'; END IF;
  v_ate := LEAST(t.data_fim, (now() AT TIME ZONE 'America/Rio_Branco')::date);

  FOR f IN SELECT value FROM jsonb_array_elements(COALESCE(p_fotos, '[]')) LOOP
    IF COALESCE(f->>'etapa', '') NOT IN ('encontro','transferencia','visita','nascimento','bercario','soltura') THEN RAISE EXCEPTION 'diga de que etapa é cada foto.'; END IF;
    v_data := NULLIF(f->>'data', '')::date; v_lugar := NULLIF(btrim(f->>'lugar'), ''); v_leg := NULLIF(btrim(f->>'legenda'), '');
    IF v_data IS NULL OR v_data < t.data_inicio OR v_data > v_ate THEN
      RAISE EXCEPTION 'a data da foto precisa ficar entre % e %.', to_char(t.data_inicio, 'DD/MM/YYYY'), to_char(v_ate, 'DD/MM/YYYY');
    END IF;
    IF char_length(v_lugar) > 120 OR char_length(v_leg) > 200 THEN RAISE EXCEPTION 'texto comprido demais: até 120 letras no lugar e 200 na legenda.'; END IF;
    IF f ? 'id' THEN
      UPDATE bio_fotos_mesa SET etapa = f->>'etapa', data = v_data, lugar = v_lugar, legenda = v_leg
        WHERE id = (f->>'id')::uuid AND temporada_id = t.id AND excluida_em IS NULL;
      IF NOT FOUND THEN RAISE EXCEPTION 'uma das fotos já foi excluída por outra pessoa. Abra de novo.'; END IF;
    ELSE
      IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'biomonitor-fotos' AND name = f->>'caminho') THEN RAISE EXCEPTION 'o arquivo da foto não chegou. Tente de novo.'; END IF;
      INSERT INTO bio_fotos_mesa (temporada_id, etapa, data, lugar, legenda, caminho, criado_por) VALUES (t.id, f->>'etapa', v_data, v_lugar, v_leg, f->>'caminho', auth.uid());
    END IF;
  END LOOP;

  WITH x AS (
    UPDATE bio_fotos_mesa SET excluida_em = now(), excluida_por = auth.uid()
      WHERE id = ANY (p_excluir) AND temporada_id = t.id AND excluida_em IS NULL RETURNING caminho
  ) SELECT COALESCE(jsonb_agg(caminho), '[]') INTO v_tirados FROM x;
  RETURN jsonb_build_object('excluidos', v_tirados);
END $f$;
REVOKE ALL ON FUNCTION public.bio_fotos_mesa_salvar(uuid, jsonb, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bio_fotos_mesa_salvar(uuid, jsonb, uuid[]) TO authenticated;

-- ── A leitura dos relatórios passa a trazer também as da mesa ───────────
CREATE OR REPLACE FUNCTION public.bio_fotos_temporada(
  p_temporada_id uuid DEFAULT NULL, p_programa_id uuid DEFAULT NULL, p_uc_id uuid DEFAULT NULL, p_praia_id uuid DEFAULT NULL,
  p_tipo_localizacao tipo_localizacao_praia DEFAULT NULL, p_ninho_ids uuid[] DEFAULT NULL, p_por_etapa int DEFAULT 60)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(pode_ver('biomonitor'), false) THEN RETURN NULL; END IF;

  WITH base AS (
    SELECT n.id, n.numero_ninho AS numero, n.especie::text AS especie, n.data_encontro, n.foto_urls,
      po.nome AS origem, COALESCE(pa.nome, po.nome) AS atual
    FROM ninhos_quelonios n
    LEFT JOIN praias_monitoramento po ON po.id = n.praia_id
    LEFT JOIN praias_monitoramento pa ON pa.id = n.praia_atual_id
    LEFT JOIN grupos_biomonitor g ON g.id = n.grupo_id
    WHERE (p_ninho_ids IS NULL OR n.id = ANY (p_ninho_ids))
      AND (p_temporada_id IS NULL OR n.temporada_id = p_temporada_id)
      AND (p_programa_id IS NULL OR g.programa_id = p_programa_id)
      AND (p_uc_id IS NULL OR COALESCE(n.uc_id, po.uc_id) = p_uc_id)
      AND (p_praia_id IS NULL OR n.praia_id = p_praia_id OR n.praia_atual_id = p_praia_id)
      AND (p_tipo_localizacao IS NULL OR po.tipo_localizacao = p_tipo_localizacao)
  ), reg AS (
    SELECT 1 AS ord, 'encontro' AS etapa, b.id AS ninho, b.data_encontro AS data, b.origem AS praia, NULL::text AS lugar, NULL::int AS filhotes, b.foto_urls AS fotos
      FROM base b
    UNION ALL
    SELECT 2, 'transferencia', b.id, t.data_transferencia, COALESCE(pd.nome, t.local_destino, b.atual), NULL::text, NULL::int, t.foto_urls
      FROM transferencias_ninho t JOIN base b ON b.id = t.ninho_id LEFT JOIN praias_monitoramento pd ON pd.id = t.praia_destino_id
    UNION ALL
    SELECT 3, 'visita', b.id, vi.data_visita, b.atual, NULL::text, NULL::int, vi.foto_urls
      FROM visitas_ninho vi JOIN base b ON b.id = vi.ninho_id
    UNION ALL
    SELECT 4, 'nascimento', b.id, e.data_nascimento, b.atual, NULL::text, e.filhotes_vivos::int, e.foto_urls
      FROM eclosoes_ninho e JOIN base b ON b.id = e.ninho_id
    UNION ALL
    SELECT 5, 'bercario', b.id, oc.data_ocorrencia, NULL::text, l.bercario_nome, NULL::int, oc.foto_urls
      FROM ocorrencias_bercario oc JOIN lotes_bercario l ON l.id = oc.lote_id AND l.status <> 'cancelado' JOIN base b ON b.id = l.ninho_id
    UNION ALL
    SELECT 6, 'soltura', b.id, s.data_soltura, NULL::text, NULLIF(btrim(s.local_descricao), ''), s.qtd_soltada::int, s.foto_urls
      FROM solturas_filhotes s LEFT JOIN lotes_bercario l ON l.id = s.lote_bercario_id JOIN base b ON b.id = COALESCE(s.ninho_id, l.ninho_id)
      WHERE l.status IS DISTINCT FROM 'cancelado'
  ), foto AS (
    SELECT r.ord, r.etapa, r.data, r.ninho, r.praia, r.lugar, r.filhotes, b.numero, b.especie, u.url, COALESCE(o.metadata->>'eTag', o.name) AS imagem
    FROM reg r
    JOIN base b ON b.id = r.ninho
    CROSS JOIN LATERAL unnest(r.fotos) AS u(url)
    JOIN storage.objects o ON o.bucket_id = 'biomonitor-fotos' AND o.name = substring(u.url FROM '/biomonitor-fotos/([^?#]+)')
  ), unica AS (
    SELECT ord, etapa, data, imagem, min(url) AS url, count(*) AS registros, array_agg(DISTINCT ninho) AS ninhos,
      CASE WHEN count(DISTINCT ninho) = 1 THEN min(numero) END AS numero,
      CASE WHEN count(DISTINCT especie) = 1 THEN min(especie) END AS especie,
      CASE WHEN count(DISTINCT praia) = 1 THEN min(praia) END AS praia,
      CASE WHEN count(DISTINCT lugar) = 1 THEN min(lugar) END AS lugar,
      CASE WHEN count(DISTINCT ninho) = 1 THEN max(filhotes) END AS filhotes
    FROM foto GROUP BY ord, etapa, data, imagem
  ), conta AS (
    SELECT x.*, row_number() OVER (PARTITION BY etapa ORDER BY data, numero, url) AS pos, count(*) OVER (PARTITION BY etapa) AS total FROM unica x
  )
  SELECT jsonb_build_object(
    'fotos', COALESCE(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('etapa', etapa, 'data', data, 'url', url, 'ninho', numero, 'especie', especie, 'praia', praia,
        'lugar', lugar, 'filhotes', filhotes, 'registros', registros, 'ninhos', CASE WHEN p_ninho_ids IS NOT NULL THEN to_jsonb(ninhos) END)) ORDER BY ord, data, numero, url)
      FILTER (WHERE total <= p_por_etapa OR pos * p_por_etapa / total <> (pos - 1) * p_por_etapa / total), '[]'::jsonb),
    'totais', COALESCE(jsonb_object_agg(etapa, total), '{}'::jsonb))
  INTO v FROM conta;

  -- Fotos postas pela mesa: são da temporada, não de um ninho nem de uma praia. Por isso não entram na ficha do ninho nem quando o
  -- relatório está filtrado por UC, praia ou localização. Vêm antes das do app e fora do teto: alguém as escolheu uma a uma.
  IF p_ninho_ids IS NULL AND p_uc_id IS NULL AND p_praia_id IS NULL AND p_tipo_localizacao IS NULL THEN
    WITH mesa AS (
      SELECT m.* FROM bio_fotos_mesa m
      JOIN temporadas_biomonitor t ON t.id = m.temporada_id
      JOIN storage.objects o ON o.bucket_id = 'biomonitor-fotos' AND o.name = m.caminho
      WHERE m.excluida_em IS NULL AND (p_temporada_id IS NULL OR m.temporada_id = p_temporada_id) AND (p_programa_id IS NULL OR t.programa_id = p_programa_id)
    )
    SELECT jsonb_build_object(
      'fotos', COALESCE((SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('etapa', etapa, 'data', data, 'url', '/storage/v1/object/public/biomonitor-fotos/' || caminho,
          'lugar', lugar, 'legenda', legenda, 'registros', 1, 'mesa', id)) ORDER BY data, ordem) FROM mesa), '[]'::jsonb) || (v->'fotos'),
      'totais', COALESCE((SELECT jsonb_object_agg(etapa, n) FROM (
          SELECT etapa, sum(n) AS n FROM (SELECT key AS etapa, value::bigint AS n FROM jsonb_each_text(v->'totais') UNION ALL SELECT etapa, 1 FROM mesa) x GROUP BY etapa) y), '{}'::jsonb))
    INTO v;
  END IF;
  RETURN v;
END $f$;
REVOKE ALL ON FUNCTION public.bio_fotos_temporada(uuid,uuid,uuid,uuid,tipo_localizacao_praia,uuid[],int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bio_fotos_temporada(uuid,uuid,uuid,uuid,tipo_localizacao_praia,uuid[],int) TO authenticated;

-- ROPA: foto de atividade pode mostrar quem participou.
UPDATE public.lgpd_tratamentos SET
  tabelas = tabelas || 'bio_fotos_mesa'::text,
  categorias_titulares = categorias_titulares || 'participantes das atividades de campo fotografados'::text,
  observacoes = observacoes || ' Fotos da temporada postas pela mesa (migration 446): arquivo em bucket privado, sem nome de quem aparece; quem edita o módulo pode excluir a foto e o arquivo.',
  atualizado_em = now()
WHERE codigo = 'TRAT-009' AND NOT ('bio_fotos_mesa' = ANY (tabelas));
