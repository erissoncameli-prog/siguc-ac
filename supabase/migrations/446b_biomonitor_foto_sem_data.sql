-- 446b · Foto sem data conhecida entra sem data (a tela diz "Data não informada"), nunca com uma suposta.
-- Só muda a trava da data em bio_fotos_mesa_salvar(); o resto é a função da 446.
ALTER TABLE public.bio_fotos_mesa ALTER COLUMN data DROP NOT NULL;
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
    IF v_data < t.data_inicio OR v_data > v_ate THEN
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
