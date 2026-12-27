-- 431 · Fotos e vídeos da tela de entrada, cadastrados em Configurações › Tela inicial
--
-- As imagens da entrada estavam fixas no código (assets/foto1.jpg…), numa pasta que não existe: a tela abria sem foto e sem
-- logo. Agora a lista mora em config_sistema.dados.tela_inicial, que já é lida sem login (é de lá que saem as logos), e os
-- arquivos num bucket público próprio.
--
-- Por que uma função e não o upsert de sempre: a tela de Configurações regrava `dados` inteiro. Aqui só a chave tela_inicial
-- muda, e a lista vai para uma página que todo mundo abre sem senha; por isso o banco confere cada item (endereço só do
-- próprio bucket ou das fotos que vêm com o sistema) e guarda só os campos conhecidos.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('tela-inicial', 'tela-inicial', true, 41943040,
        ARRAY['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public, file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Bucket público serve o arquivo pelo endereço; ninguém precisa de policy para ver. As policies são de quem cadastra.
CREATE POLICY tela_inicial_ler    ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'tela-inicial' AND public.pode_editar('configuracoes'));
CREATE POLICY tela_inicial_enviar ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'tela-inicial' AND public.pode_editar('configuracoes'));
CREATE POLICY tela_inicial_apagar ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'tela-inicial' AND public.pode_editar('configuracoes'));

CREATE OR REPLACE FUNCTION public.tela_inicial_salvar(p_itens jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ok   constant text := '^(https://atqtybcsvepdabsvgaly\.supabase\.co/storage/v1/object/public/tela-inicial/|/data/tela-inicial/)[A-Za-z0-9._-]+$';
  v_item jsonb;
  v_n    int := 0;
  v_novo jsonb := '[]'::jsonb;
  v_res  jsonb;
BEGIN
  IF NOT pode_editar('configuracoes') THEN
    RAISE EXCEPTION 'tela: Só quem edita as Configurações pode mudar a tela inicial.' USING ERRCODE = '42501';
  END IF;
  IF p_itens IS NULL OR jsonb_typeof(p_itens) <> 'array' THEN
    RAISE EXCEPTION 'tela: A lista de fotos e vídeos não chegou inteira.';
  END IF;
  IF jsonb_array_length(p_itens) > 15 THEN
    RAISE EXCEPTION 'tela: São no máximo 15 fotos e vídeos.';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_itens) LOOP
    v_n := v_n + 1;
    IF COALESCE(v_item->>'tipo','') NOT IN ('foto','video') THEN
      RAISE EXCEPTION 'tela: O item % não é foto nem vídeo.', v_n;
    END IF;
    IF COALESCE(v_item->>'url','') !~ v_ok OR (NULLIF(v_item->>'capa','') IS NOT NULL AND v_item->>'capa' !~ v_ok) THEN
      RAISE EXCEPTION 'tela: O arquivo do item % não está guardado no sistema.', v_n;
    END IF;
    IF length(COALESCE(v_item->>'legenda','')) > 120 OR length(COALESCE(v_item->>'credito','')) > 160 THEN
      RAISE EXCEPTION 'tela: O texto do item % está comprido demais.', v_n;
    END IF;
    v_novo := v_novo || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'tipo',    v_item->>'tipo',
      'url',     v_item->>'url',
      'capa',    NULLIF(v_item->>'capa',''),
      'legenda', NULLIF(btrim(v_item->>'legenda'),''),
      'credito', NULLIF(btrim(v_item->>'credito'),''),
      'foco',    CASE WHEN v_item->>'foco' IN ('esquerda','direita','alto','baixo') THEN v_item->>'foco' END)));
  END LOOP;

  UPDATE config_sistema
     SET dados = jsonb_set(COALESCE(dados,'{}'::jsonb), '{tela_inicial}',
                           jsonb_build_object('itens', v_novo, 'atualizado_em', now())),
         atualizado_em = now(), atualizado_por = auth.uid()
   WHERE id = 1
  RETURNING dados->'tela_inicial' INTO v_res;
  IF v_res IS NULL THEN RAISE EXCEPTION 'tela: As configurações do sistema não foram encontradas.'; END IF;
  RETURN v_res;
END $$;

REVOKE ALL ON FUNCTION public.tela_inicial_salvar(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tela_inicial_salvar(jsonb) TO authenticated;
COMMENT ON FUNCTION public.tela_inicial_salvar(jsonb) IS
  'Troca a lista de fotos e vídeos da tela de entrada (config_sistema.dados.tela_inicial). Erro "tela: texto" vai como está para a pessoa.';

-- Começa com as cinco fotos de licença livre escolhidas em 27/12/2026 (arquivos em data/tela-inicial/). O dono troca pela tela.
UPDATE config_sistema SET dados = jsonb_set(dados, '{tela_inicial}', jsonb_build_object('atualizado_em', now(), 'itens', '[
  {"tipo":"foto","url":"/data/tela-inicial/sagui-imperador.webp","legenda":"Sagui-imperador","credito":"Foto: Fábio Olmos / iNaturalist, CC BY 4.0","foco":"esquerda"},
  {"tipo":"foto","url":"/data/tela-inicial/floresta-com-bambu.webp","legenda":"Floresta com bambu","credito":"Foto: Carlos Otávio Gussoni / iNaturalist, CC BY 4.0"},
  {"tipo":"foto","url":"/data/tela-inicial/perereca-kambo.webp","legenda":"Perereca-kambô (Phyllomedusa bicolor)","credito":"Foto: Henrique Nogueira / iNaturalist, CC BY 4.0"},
  {"tipo":"foto","url":"/data/tela-inicial/borboleta-panacea.webp","legenda":"Borboleta (Panacea prola)","credito":"Foto: Fábio Olmos / iNaturalist, CC BY 4.0"},
  {"tipo":"foto","url":"/data/tela-inicial/perereca-dendropsophus.webp","legenda":"Perereca (Dendropsophus pauiniensis)","credito":"Foto: Vinicius Guerra / iNaturalist, CC BY 4.0"}
]'::jsonb))
 WHERE id = 1 AND NOT (COALESCE(dados,'{}'::jsonb) ? 'tela_inicial');
