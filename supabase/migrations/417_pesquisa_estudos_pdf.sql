-- 417: PDF dos estudos no próprio site (etapa 2 do acesso às pesquisas).
-- O arquivo só chega ao público com TUDO isto: motivo de liberação registrado, DEBIO confirmou o arquivo e o estudo, ninguém retirou, e a
-- publicação ligada por um administrador depois do aval do Jurídico (nasce desligada). A conta é _pesq_pdf_publico, em um lugar só.
CREATE TABLE IF NOT EXISTS pesquisa_estudo_arquivos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estudo_id uuid NOT NULL REFERENCES pesquisa_estudos(id),
  caminho text NOT NULL UNIQUE, nome text NOT NULL, tamanho bigint NOT NULL, sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  motivo text NOT NULL CHECK (motivo IN ('licenca','sema','autor')),
  licenca text CHECK (licenca IN ('cc0','cc-by','cc-by-sa','cc-by-nc','cc-by-nc-sa','cc-by-nd','cc-by-nc-nd','dominio-publico')),
  prova text CHECK (prova ~ '^https?://'), autorizacao text,
  enviado_por uuid NOT NULL, enviado_em timestamptz NOT NULL DEFAULT now(),
  conferido_por uuid, conferido_em timestamptz,
  retirado_por uuid, retirado_em timestamptz, retirado_motivo text,
  CHECK (motivo <> 'licenca' OR (licenca IS NOT NULL AND prova IS NOT NULL)), CHECK (motivo <> 'autor' OR autorizacao IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS pesquisa_estudo_arquivos_um ON pesquisa_estudo_arquivos (estudo_id) WHERE retirado_em IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS pesquisa_estudo_arquivos_sha ON pesquisa_estudo_arquivos (sha256) WHERE retirado_em IS NULL;
ALTER TABLE pesquisa_estudo_arquivos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pesquisa_estudo_arquivos FROM PUBLIC, anon, authenticated;
ALTER TABLE pesquisa_acervo_config ADD COLUMN IF NOT EXISTS pdf_ligado boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS pdf_aval text, ADD COLUMN IF NOT EXISTS pdf_por uuid, ADD COLUMN IF NOT EXISTS pdf_em timestamptz;
-- licença que a própria fonte declara (OpenAlex); ajuda a saber por onde começar, não libera nada
ALTER TABLE pesquisa_estudos ADD COLUMN IF NOT EXISTS licenca text;
UPDATE pesquisa_estudos e SET licenca = v.l FROM (VALUES
  ('10.1590/s1676-06032010000400033', 'cc-by-nc'),
  ('10.34062/afs.v1i1.1274', 'cc-by'),
  ('10.15560/12.1.1826', 'cc-by'),
  ('10.1590/0102-33062019abb0159', 'cc-by'),
  ('10.1590/1676-0611-bn-2020-1079', 'cc-by'),
  ('10.26848/rbgf.v6.2.p170-183', 'cc-by'),
  ('10.37885/220408638', 'cc-by-nc-nd'),
  ('10.1590/s0034-71081999000400016', 'cc-by-nc'),
  ('10.1590/s0034-71081999000400017', 'cc-by-nc'),
  ('10.1590/s0101-81752004000200002', 'cc-by-nc'),
  ('10.5902/1980509839027', 'cc-by-nc'),
  ('10.12741/2675-9276.v3.e026', 'cc-by'),
  ('10.47946/rnera.v0i19.1813', 'cc-by'),
  ('10.1177/194008291200500306', 'cc-by'),
  ('10.1590/s1806-66902014000300022', 'cc-by-nc'),
  ('10.1590/0074-0276130243', 'cc-by-nc'),
  ('10.1590/01047760201420041693', 'cc-by'),
  ('10.5380/dma.v35i0.41514', 'cc-by'),
  ('10.7554/elife.21394', 'cc-by'),
  ('10.1016/j.rse.2016.10.026', 'cc-by'),
  ('Alometria de Árvores e Biomassa Florestal na Amazônia Sul-Ocidental', 'cc-by-nc-nd'),
  ('10.1590/1806-90882017000300013', 'cc-by'),
  ('A certificação florestal como instrumento de promoção da segurança do trabalhador na exploração florestal: estudo de caso da Floresta Estadual do Antimary-FEA', 'cc-by-nc-nd'),
  ('Áreas alteradas e aspectos econômicos da restauração ecológica sob a ótica do custeio baseado na atividade na floresta estadual do Antimary – FEA', 'cc-by-nc-nd'),
  ('10.5194/bg-15-3377-2018', 'cc-by'),
  ('Alteração da cobertura florestal e biomassa em área de manejo florestal no Estado do Acre integrando dados de campo e sensores remotos', 'cc-by-nc-nd'),
  ('10.34062/afs.v6i3.7655', 'cc-by'),
  ('10.1038/s41597-019-0196-1', 'cc-by'),
  ('10.5539/jas.v11n11p172', 'cc-by'),
  ('10.1088/1748-9326/ab195e', 'cc-by'),
  ('10.3390/rs12111754', 'cc-by'),
  ('10.11137/2020_3_260_268', 'cc-by'),
  ('10.15560/17.2.311', 'cc-by'),
  ('10.3390/f12040481', 'cc-by'),
  ('10.1590/1806-908820210000031', 'cc-by'),
  ('10.37885/230212116', 'cc-by-nc-nd'),
  ('Viabilidade da prática de observação de aves em unidades de conservação na Amazônia: um estudo de caso na Área de Relevante Interesse Ecológico (ARIE) Japiim-Pentecoste, município de Mâncio Lima, Acre', 'cc-by-nc-nd')
) v(c, l) WHERE e.ativo AND e.licenca IS NULL AND (e.doi = v.c OR e.titulo = v.c);

CREATE OR REPLACE FUNCTION _pesq_pdf_publico(p_estudo uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.id FROM pesquisa_estudo_arquivos a JOIN pesquisa_estudos e ON e.id = a.estudo_id
   WHERE e.id = p_estudo AND e.ativo AND e.conferido_em IS NOT NULL AND a.conferido_em IS NOT NULL AND a.retirado_em IS NULL AND coalesce((SELECT pdf_ligado FROM pesquisa_acervo_config), false)
$$;
-- só a Edge Function pesquisa-relatorio-publico chama
CREATE OR REPLACE FUNCTION pesquisa_estudo_publico_arquivo(p_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('caminho', caminho, 'nome', nome) FROM pesquisa_estudo_arquivos WHERE id = _pesq_pdf_publico(p_id)
$$;
-- caminho = <estudo>/<impressão digital>.pdf | <estudo>/autorizacao-<impressão digital>.<ext>. Só a equipe do DEUC e do DEBIO envia e lê.
CREATE OR REPLACE FUNCTION pesquisa_acervo_arquivo_pode(p_caminho text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN p_caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(autorizacao-)?[0-9a-f]{64}(-\d+)?\.(pdf|jpg|jpeg|png)$'
    THEN coalesce(_pesq_acervo_pode(auth.uid()), false) AND EXISTS (SELECT 1 FROM pesquisa_estudos WHERE id = split_part(p_caminho, '/', 1)::uuid) ELSE false END
$$;
REVOKE ALL ON FUNCTION pesquisa_acervo_arquivo_pode(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pesquisa_acervo_arquivo_pode(text) TO authenticated;

CREATE OR REPLACE FUNCTION pesq_arquivo_registrar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid; v_est uuid := (p->>'estudo_id')::uuid; v_cam text := p->>'caminho'; v_aut text := nullif(p->>'autorizacao', ''); v_tam bigint; v_mime text; v_outro text; v_mot text := p->>'motivo';
BEGIN
  IF NOT coalesce(_pesq_acervo_pode(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: só a equipe do DEUC e do DEBIO cuida do acervo.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pesquisa_estudos WHERE id = v_est AND ativo) THEN RAISE EXCEPTION 'pesquisa: escolha o estudo.'; END IF;
  IF v_mot IS NULL OR v_mot NOT IN ('licenca','sema','autor') THEN RAISE EXCEPTION 'pesquisa: diga por que este texto pode ser publicado.'; END IF;
  IF v_mot = 'licenca' AND nullif(p->>'licenca', '') IS NULL THEN RAISE EXCEPTION 'pesquisa: escolha a licença.'; END IF;
  IF v_mot = 'licenca' AND coalesce(p->>'prova', '') !~ '^https?://' THEN RAISE EXCEPTION 'pesquisa: informe a página onde a licença está escrita.'; END IF;
  IF v_mot = 'autor' AND v_aut IS NULL THEN RAISE EXCEPTION 'pesquisa: anexe a autorização do autor.'; END IF;
  IF v_cam IS NULL OR v_cam <> v_est || '/' || split_part(v_cam, '/', 2) OR split_part(v_cam, '/', 2) !~ ('^' || coalesce(p->>'sha256', '-') || '(-\d+)?\.pdf$') THEN RAISE EXCEPTION 'pesquisa: caminho do arquivo inválido.'; END IF;
  SELECT (o.metadata->>'size')::bigint, o.metadata->>'mimetype' INTO v_tam, v_mime FROM storage.objects o WHERE o.bucket_id = 'pesquisa-acervo' AND o.name = v_cam;
  IF v_tam IS NULL THEN RAISE EXCEPTION 'pesquisa: o arquivo não chegou. Envie de novo.'; END IF;
  IF v_mime <> 'application/pdf' THEN RAISE EXCEPTION 'pesquisa: o estudo precisa ser um PDF.'; END IF;
  IF v_aut IS NOT NULL AND (v_aut NOT LIKE v_est || '/autorizacao-%' OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'pesquisa-acervo' AND o.name = v_aut)) THEN RAISE EXCEPTION 'pesquisa: a autorização não chegou. Envie de novo.'; END IF;
  SELECT e.titulo INTO v_outro FROM pesquisa_estudo_arquivos a JOIN pesquisa_estudos e ON e.id = a.estudo_id WHERE a.sha256 = p->>'sha256' AND a.retirado_em IS NULL AND a.estudo_id <> v_est;
  IF v_outro IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: este mesmo arquivo já está em outro estudo: %', left(v_outro, 120); END IF;
  UPDATE pesquisa_estudo_arquivos SET retirado_em = now(), retirado_por = auth.uid(), retirado_motivo = 'Trocado por outro arquivo' WHERE estudo_id = v_est AND retirado_em IS NULL;
  INSERT INTO pesquisa_estudo_arquivos (estudo_id, caminho, nome, tamanho, sha256, motivo, licenca, prova, autorizacao, enviado_por)
  VALUES (v_est, v_cam, left(coalesce(nullif(trim(p->>'nome'), ''), 'estudo.pdf'), 200), v_tam, p->>'sha256', v_mot, CASE WHEN v_mot = 'licenca' THEN p->>'licenca' END, CASE WHEN v_mot = 'licenca' THEN trim(p->>'prova') END, CASE WHEN v_mot = 'autor' THEN v_aut END, auth.uid())
  RETURNING id INTO v;
  RETURN v;
END $$;
-- confirma o arquivo e o estudo: é o mesmo olhar. O código do arquivo baixado prova que se abriu o que está guardado.
CREATE OR REPLACE FUNCTION pesq_arquivo_confirmar(p_id uuid, p_sha256 text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a pesquisa_estudo_arquivos%ROWTYPE;
BEGIN
  IF NOT coalesce(_pesq_acervo_confirma(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: quem confirma o estudo é a equipe do DEBIO.'; END IF;
  SELECT * INTO a FROM pesquisa_estudo_arquivos WHERE id = p_id AND retirado_em IS NULL FOR UPDATE;
  IF a.id IS NULL THEN RAISE EXCEPTION 'pesquisa: este arquivo foi trocado ou retirado. Abra a lista de novo.'; END IF;
  IF a.sha256 IS DISTINCT FROM p_sha256 THEN RAISE EXCEPTION 'pesquisa: o arquivo guardado é diferente do que foi enviado. Não confirme e avise o administrador.'; END IF;
  UPDATE pesquisa_estudo_arquivos SET conferido_por = auth.uid(), conferido_em = now() WHERE id = p_id;
  UPDATE pesquisa_estudos SET conferido_por = auth.uid(), conferido_em = now() WHERE id = a.estudo_id AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: o estudo saiu da lista.'; END IF;
END $$;
CREATE OR REPLACE FUNCTION pesq_arquivo_retirar(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(_pesq_acervo_pode(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: só a equipe do DEUC e do DEBIO cuida do acervo.'; END IF;
  PERFORM _pesq_texto(p_motivo, 5, 'o motivo');
  UPDATE pesquisa_estudo_arquivos SET retirado_em = now(), retirado_por = auth.uid(), retirado_motivo = trim(p_motivo) WHERE id = p_id AND retirado_em IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: este arquivo já tinha sido retirado.'; END IF;
END $$;
CREATE OR REPLACE FUNCTION pesq_acervo_publicar(p_ligar boolean, p_aval text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid() AND ativo AND perfil = 'super_admin') THEN RAISE EXCEPTION 'pesquisa: só o administrador liga ou desliga a publicação dos PDFs.'; END IF;
  PERFORM _pesq_texto(p_aval, 10, CASE WHEN p_ligar THEN 'o parecer do Jurídico' ELSE 'o motivo' END);
  INSERT INTO pesquisa_acervo_config (pdf_ligado, pdf_aval, pdf_por, pdf_em) VALUES (p_ligar, trim(p_aval), auth.uid(), now())
  ON CONFLICT (unico) DO UPDATE SET pdf_ligado = excluded.pdf_ligado, pdf_aval = excluded.pdf_aval, pdf_por = excluded.pdf_por, pdf_em = excluded.pdf_em;
END $$;

CREATE OR REPLACE FUNCTION pesq_acervo_situacao() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('edita', coalesce(_pesq_acervo_pode(auth.uid()), false), 'confirma', coalesce(_pesq_acervo_confirma(auth.uid()), false),
    'admin', EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid() AND ativo AND perfil = 'super_admin'))
  || CASE WHEN _pesq_acervo_pode(auth.uid()) THEN jsonb_build_object(
    'confirmados', (SELECT coalesce(jsonb_agg(id), '[]') FROM pesquisa_estudos WHERE ativo AND conferido_em IS NOT NULL),
    'licencas', (SELECT coalesce(jsonb_object_agg(id, licenca), '{}') FROM pesquisa_estudos WHERE ativo AND licenca IS NOT NULL),
    'publicacao', (SELECT jsonb_build_object('ligado', c.pdf_ligado, 'aval', c.pdf_aval, 'em', c.pdf_em, 'por', u.nome_completo) FROM pesquisa_acervo_config c LEFT JOIN usuarios u ON u.id = c.pdf_por),
    'arquivos', (SELECT coalesce(jsonb_object_agg(a.estudo_id, to_jsonb(a) - 'estudo_id' - 'retirado_por' - 'retirado_em' - 'retirado_motivo' || jsonb_build_object('enviado_por', u.nome_completo, 'conferido_por', c.nome_completo, 'publico', _pesq_pdf_publico(a.estudo_id) IS NOT NULL)), '{}')
      FROM pesquisa_estudo_arquivos a LEFT JOIN usuarios u ON u.id = a.enviado_por LEFT JOIN usuarios c ON c.id = a.conferido_por WHERE a.retirado_em IS NULL))
  ELSE jsonb_build_object('confirmados', '[]'::jsonb) END
$$;
CREATE OR REPLACE FUNCTION pesquisa_banco_publico() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'email', (SELECT email FROM pesquisa_acervo_config),
    'ucs', (SELECT jsonb_agg(jsonb_build_object('id', id, 'nome', nome) ORDER BY nome) FROM unidades_conservacao WHERE esfera = 'estadual'),
    'estudos', (SELECT jsonb_agg(jsonb_build_object('id', e.id, 'titulo', e.titulo, 'autores', e.autores, 'ano', e.ano, 'ucs', e.uc_ids, 'link', e.link, 'referencia', e.referencia, 'doi', e.doi, 'acesso', e.acesso,
        'pdf', CASE WHEN a.id IS NOT NULL THEN jsonb_build_object('motivo', a.motivo, 'licenca', a.licenca, 'tamanho', a.tamanho) END) ORDER BY e.ano DESC NULLS LAST, e.titulo)
      FROM pesquisa_estudos e LEFT JOIN pesquisa_estudo_arquivos a ON a.estudo_id = e.id AND a.id = _pesq_pdf_publico(e.id) WHERE e.ativo),
    'pesquisas', (SELECT jsonb_agg(jsonb_build_object('id', p.id, 'titulo', p.titulo, 'resumo', p.resumo, 'tipo', p.tipo, 'instituicao', p.pesquisador_instituicao, 'ucs', jsonb_build_array(p.uc_id), 'ano', extract(year FROM p.aap_emitida_em)::int,
        'situacao', CASE WHEN p.etapa = 'encerrada' THEN 'Concluída' WHEN p.etapa = 'relatorios' THEN 'Relatórios em análise' ELSE 'Em andamento' END, 'relatorio', p.relatorio_publico_em IS NOT NULL) ORDER BY p.aap_emitida_em DESC)
      FROM pesquisas p WHERE p.aap_numero IS NOT NULL AND p.etapa IN ('em_campo','relatorios','encerrada') AND p.resultado IN ('autorizada','concluida')))
$$;

-- bucket fechado, sem UPDATE nem DELETE: o que foi publicado um dia continua guardado. Trilha de quem mudou o quê.
DO $$ BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('pesquisa-acervo', 'pesquisa-acervo', false, 52428800, ARRAY['application/pdf','image/jpeg','image/png']) ON CONFLICT (id) DO NOTHING;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'pesq_acervo_ler') THEN
      CREATE POLICY pesq_acervo_ler ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'pesquisa-acervo' AND pesquisa_acervo_arquivo_pode(name));
      CREATE POLICY pesq_acervo_enviar ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'pesquisa-acervo' AND pesquisa_acervo_arquivo_pode(name));
    END IF;
  END IF;
  IF to_regprocedure('trilha_auditoria_registrar()') IS NOT NULL THEN
    CREATE OR REPLACE TRIGGER trg_trilha_pesquisa_estudo_arquivos AFTER INSERT OR UPDATE OR DELETE ON pesquisa_estudo_arquivos FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
    CREATE OR REPLACE TRIGGER trg_trilha_pesquisa_acervo_config AFTER INSERT OR UPDATE OR DELETE ON pesquisa_acervo_config FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('unico');
  END IF;
END $$;
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pesq\_%' OR proname LIKE 'pesq\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pesq\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION pesquisa_estudo_publico_arquivo(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pesquisa_estudo_publico_arquivo(uuid) TO service_role;
UPDATE lgpd_tratamentos SET tabelas = array_append(tabelas, 'pesquisa_estudo_arquivos'), atualizado_em = now(),
  observacoes = coalesce(observacoes || ' ', '') || 'Desde a migration 417 guarda também a autorização assinada pelo autor para publicar o estudo (bucket fechado pesquisa-acervo, lida só por DEUC e DEBIO, nunca publicada).'
 WHERE codigo = 'TRAT-012' AND NOT 'pesquisa_estudo_arquivos' = ANY (tabelas);
