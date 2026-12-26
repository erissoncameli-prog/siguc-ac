-- ============================================================
-- 420: capa dos estudos (imagem da primeira página do PDF) e PDF guardado sem autorização (26/12/2026)
-- * capa: JPEG feito no envio. O público só recebe a capa de PDF que já está no site (mesma conta, _pesq_pdf_publico): a primeira página de
--   estudo sem autorização também é parte da obra.
-- * motivo 'pendente': o PDF fica guardado só para DEUC e DEBIO. Não pode ser confirmado nem publicado até alguém registrar o motivo.
-- ============================================================
ALTER TABLE pesquisa_estudo_arquivos ADD COLUMN IF NOT EXISTS capa text;
ALTER TABLE pesquisa_estudo_arquivos DROP CONSTRAINT IF EXISTS pesquisa_estudo_arquivos_motivo_check;
ALTER TABLE pesquisa_estudo_arquivos ADD CONSTRAINT pesquisa_estudo_arquivos_motivo_check CHECK (motivo IN ('licenca','sema','autor','pendente') AND (motivo <> 'pendente' OR conferido_em IS NULL));

CREATE OR REPLACE FUNCTION _pesq_pdf_publico(p_estudo uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.id FROM pesquisa_estudo_arquivos a JOIN pesquisa_estudos e ON e.id = a.estudo_id
   WHERE e.id = p_estudo AND e.ativo AND e.conferido_em IS NOT NULL AND a.conferido_em IS NOT NULL AND a.retirado_em IS NULL AND a.motivo <> 'pendente' AND coalesce((SELECT pdf_ligado FROM pesquisa_acervo_config), false)
$$;
CREATE OR REPLACE FUNCTION pesquisa_acervo_arquivo_pode(p_caminho text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN p_caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/((autorizacao|capa)-)?[0-9a-f]{64}(-\d+)?\.(pdf|jpg|jpeg|png)$'
    THEN coalesce(_pesq_acervo_pode(auth.uid()), false) AND EXISTS (SELECT 1 FROM pesquisa_estudos WHERE id = split_part(p_caminho, '/', 1)::uuid) ELSE false END
$$;
CREATE OR REPLACE FUNCTION pesquisa_estudo_publico_capas(p_ids uuid[]) RETURNS TABLE (estudo uuid, capa text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.estudo_id, a.capa FROM pesquisa_estudo_arquivos a WHERE a.estudo_id = ANY (p_ids[1:60]) AND a.capa IS NOT NULL AND a.id = _pesq_pdf_publico(a.estudo_id)
$$;

-- Por que pode ser publicado: a mesma conferência no envio e quando a autorização chega depois.
CREATE OR REPLACE FUNCTION _pesq_arquivo_motivo(p jsonb, v_est uuid) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_mot text := p->>'motivo'; v_aut text := nullif(p->>'autorizacao', '');
BEGIN
  IF v_mot IS NULL OR v_mot NOT IN ('licenca','sema','autor','pendente') THEN RAISE EXCEPTION 'pesquisa: diga por que este texto pode ser publicado.'; END IF;
  IF v_mot = 'licenca' AND nullif(p->>'licenca', '') IS NULL THEN RAISE EXCEPTION 'pesquisa: escolha a licença.'; END IF;
  IF v_mot = 'licenca' AND coalesce(p->>'prova', '') !~ '^https?://' THEN RAISE EXCEPTION 'pesquisa: informe a página onde a licença está escrita.'; END IF;
  IF v_mot = 'autor' AND v_aut IS NULL THEN RAISE EXCEPTION 'pesquisa: anexe a autorização do autor.'; END IF;
  IF v_aut IS NOT NULL AND (v_aut NOT LIKE v_est || '/autorizacao-%' OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'pesquisa-acervo' AND o.name = v_aut)) THEN RAISE EXCEPTION 'pesquisa: a autorização não chegou. Envie de novo.'; END IF;
END $$;
CREATE OR REPLACE FUNCTION pesq_arquivo_registrar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid; v_est uuid := (p->>'estudo_id')::uuid; v_cam text := p->>'caminho'; v_aut text := nullif(p->>'autorizacao', ''); v_tam bigint; v_mime text; v_outro text; v_mot text := p->>'motivo'; v_capa text := nullif(p->>'capa', '');
BEGIN
  IF NOT coalesce(_pesq_acervo_pode(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: só a equipe do DEUC e do DEBIO cuida do acervo.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pesquisa_estudos WHERE id = v_est AND ativo) THEN RAISE EXCEPTION 'pesquisa: escolha o estudo.'; END IF;
  PERFORM _pesq_arquivo_motivo(p, v_est);
  IF v_cam IS NULL OR v_cam <> v_est || '/' || split_part(v_cam, '/', 2) OR split_part(v_cam, '/', 2) !~ ('^' || coalesce(p->>'sha256', '-') || '(-\d+)?\.pdf$') THEN RAISE EXCEPTION 'pesquisa: caminho do arquivo inválido.'; END IF;
  SELECT (o.metadata->>'size')::bigint, o.metadata->>'mimetype' INTO v_tam, v_mime FROM storage.objects o WHERE o.bucket_id = 'pesquisa-acervo' AND o.name = v_cam;
  IF v_tam IS NULL THEN RAISE EXCEPTION 'pesquisa: o arquivo não chegou. Envie de novo.'; END IF;
  IF v_mime <> 'application/pdf' THEN RAISE EXCEPTION 'pesquisa: o estudo precisa ser um PDF.'; END IF;
  IF v_capa IS NOT NULL AND (v_capa NOT LIKE v_est || '/capa-%' OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'pesquisa-acervo' AND o.name = v_capa AND o.metadata->>'mimetype' = 'image/jpeg')) THEN v_capa := NULL; END IF;
  SELECT e.titulo INTO v_outro FROM pesquisa_estudo_arquivos a JOIN pesquisa_estudos e ON e.id = a.estudo_id WHERE a.sha256 = p->>'sha256' AND a.retirado_em IS NULL AND a.estudo_id <> v_est;
  IF v_outro IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: este mesmo arquivo já está em outro estudo: %', left(v_outro, 120); END IF;
  UPDATE pesquisa_estudo_arquivos SET retirado_em = now(), retirado_por = auth.uid(), retirado_motivo = 'Trocado por outro arquivo' WHERE estudo_id = v_est AND retirado_em IS NULL;
  INSERT INTO pesquisa_estudo_arquivos (estudo_id, caminho, nome, tamanho, sha256, motivo, licenca, prova, autorizacao, capa, enviado_por)
  VALUES (v_est, v_cam, left(coalesce(nullif(trim(p->>'nome'), ''), 'estudo.pdf'), 200), v_tam, p->>'sha256', v_mot, CASE WHEN v_mot = 'licenca' THEN p->>'licenca' END, CASE WHEN v_mot = 'licenca' THEN trim(p->>'prova') END, CASE WHEN v_mot = 'autor' THEN v_aut END, v_capa, auth.uid())
  RETURNING id INTO v;
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION pesq_arquivo_motivo(p_id uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_est uuid; v_mot text := p->>'motivo';
BEGIN
  IF NOT coalesce(_pesq_acervo_pode(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: só a equipe do DEUC e do DEBIO cuida do acervo.'; END IF;
  SELECT estudo_id INTO v_est FROM pesquisa_estudo_arquivos WHERE id = p_id AND retirado_em IS NULL FOR UPDATE;
  IF v_est IS NULL THEN RAISE EXCEPTION 'pesquisa: este arquivo foi trocado ou retirado. Abra a lista de novo.'; END IF;
  PERFORM _pesq_arquivo_motivo(p, v_est);
  UPDATE pesquisa_estudo_arquivos SET motivo = v_mot, licenca = CASE WHEN v_mot = 'licenca' THEN p->>'licenca' END, prova = CASE WHEN v_mot = 'licenca' THEN trim(p->>'prova') END,
    autorizacao = CASE WHEN v_mot = 'autor' THEN p->>'autorizacao' END, conferido_por = NULL, conferido_em = NULL WHERE id = p_id;
END $$;
CREATE OR REPLACE FUNCTION pesq_arquivo_confirmar(p_id uuid, p_sha256 text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a pesquisa_estudo_arquivos%ROWTYPE;
BEGIN
  IF NOT coalesce(_pesq_acervo_confirma(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: quem confirma o estudo é a equipe do DEBIO.'; END IF;
  SELECT * INTO a FROM pesquisa_estudo_arquivos WHERE id = p_id AND retirado_em IS NULL FOR UPDATE;
  IF a.id IS NULL THEN RAISE EXCEPTION 'pesquisa: este arquivo foi trocado ou retirado. Abra a lista de novo.'; END IF;
  IF a.motivo = 'pendente' THEN RAISE EXCEPTION 'pesquisa: falta a autorização. Registre por que este texto pode ser publicado antes de confirmar.'; END IF;
  IF a.sha256 IS DISTINCT FROM p_sha256 THEN RAISE EXCEPTION 'pesquisa: o arquivo guardado é diferente do que foi enviado. Não confirme e avise o administrador.'; END IF;
  UPDATE pesquisa_estudo_arquivos SET conferido_por = auth.uid(), conferido_em = now() WHERE id = p_id;
  UPDATE pesquisa_estudos SET conferido_por = auth.uid(), conferido_em = now() WHERE id = a.estudo_id AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: o estudo saiu da lista.'; END IF;
END $$;
CREATE OR REPLACE FUNCTION pesquisa_banco_publico() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'email', (SELECT email FROM pesquisa_acervo_config),
    'ucs', (SELECT jsonb_agg(jsonb_build_object('id', id, 'nome', nome) ORDER BY nome) FROM unidades_conservacao WHERE esfera = 'estadual'),
    'estudos', (SELECT jsonb_agg(jsonb_build_object('id', e.id, 'titulo', e.titulo, 'autores', e.autores, 'ano', e.ano, 'ucs', e.uc_ids, 'link', e.link, 'referencia', e.referencia, 'doi', e.doi, 'acesso', e.acesso,
        'pdf', CASE WHEN a.id IS NOT NULL THEN jsonb_build_object('motivo', a.motivo, 'licenca', a.licenca, 'tamanho', a.tamanho, 'capa', a.capa IS NOT NULL) END) ORDER BY e.ano DESC NULLS LAST, e.titulo)
      FROM pesquisa_estudos e LEFT JOIN pesquisa_estudo_arquivos a ON a.estudo_id = e.id AND a.id = _pesq_pdf_publico(e.id) WHERE e.ativo),
    'pesquisas', (SELECT jsonb_agg(jsonb_build_object('id', p.id, 'titulo', p.titulo, 'resumo', p.resumo, 'tipo', p.tipo, 'instituicao', p.pesquisador_instituicao, 'ucs', jsonb_build_array(p.uc_id), 'ano', extract(year FROM p.aap_emitida_em)::int,
        'situacao', CASE WHEN p.etapa = 'encerrada' THEN 'Concluída' WHEN p.etapa = 'relatorios' THEN 'Relatórios em análise' ELSE 'Em andamento' END, 'relatorio', p.relatorio_publico_em IS NOT NULL) ORDER BY p.aap_emitida_em DESC)
      FROM pesquisas p WHERE p.aap_numero IS NOT NULL AND p.etapa IN ('em_campo','relatorios','encerrada') AND p.resultado IN ('autorizada','concluida')))
$$;
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pesq\_%' OR proname LIKE 'pesq\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pesq\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION pesquisa_estudo_publico_arquivo(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION pesquisa_estudo_publico_capas(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pesquisa_estudo_publico_arquivo(uuid), pesquisa_estudo_publico_capas(uuid[]) TO service_role;
