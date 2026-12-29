-- 453: foto na coleta e correção de coleta já guardada (app de campo do pesquisador).
-- A coleta chega primeiro e as fotos depois, uma por uma: sinal fraco não prende o dado por causa da imagem.
-- Correção: até a SEMA dizer que confere. "Não confere" pode ser corrigida e volta para a conferência. A versão anterior fica guardada.
-- Reenvio sem código de correção nunca muda nada: antes, um reenvio atrasado gravava por cima.

ALTER TABLE pesquisa_coletas ADD COLUMN IF NOT EXISTS correcao_id uuid;     -- última correção aplicada: o reenvio dela não vale de novo

CREATE TABLE IF NOT EXISTS pesquisa_coleta_fotos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coleta_id uuid NOT NULL REFERENCES pesquisa_coletas(id),
  caminho text NOT NULL UNIQUE,                     -- no bucket pesquisa-documentos: <pesquisa>/foto-coleta_<uuid da coleta>_<16 do sha256>.jpg
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  tamanho_bytes bigint,
  enviada_por uuid, enviada_em timestamptz NOT NULL DEFAULT now(),
  retirada_em timestamptz                           -- tirada numa correção: some das telas, o arquivo fica
);
CREATE INDEX IF NOT EXISTS pesq_coleta_fotos_coleta ON pesquisa_coleta_fotos (coleta_id);

CREATE TABLE IF NOT EXISTS pesquisa_coleta_correcoes (
  id uuid PRIMARY KEY,                              -- criado no aparelho
  coleta_id uuid NOT NULL REFERENCES pesquisa_coletas(id),
  antes jsonb NOT NULL, campos text[] NOT NULL,
  por uuid, em timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS pesq_coleta_corr_coleta ON pesquisa_coleta_correcoes (coleta_id, em);
ALTER TABLE pesquisa_coleta_fotos ENABLE ROW LEVEL SECURITY; ALTER TABLE pesquisa_coleta_correcoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pesquisa_coleta_fotos, pesquisa_coleta_correcoes FROM PUBLIC, anon, authenticated;

-- ── Coleta: guardar e corrigir ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_coleta_salvar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q pesquisas%ROWTYPE; c pesquisa_coletas%ROWTYPE; n pesquisa_coletas%ROWTYPE; v_corr uuid := nullif(p->>'correcao', '')::uuid; v_campos text[]; v_tirar text[]; v_fotos int;
BEGIN
  q := _pesq_abrir((p->>'pesquisa_id')::uuid, 'pesquisador', ARRAY['em_campo','relatorios']);
  IF nullif(p->>'uuid', '') IS NULL THEN RAISE EXCEPTION 'pesquisa: registro sem identificação.'; END IF;
  SELECT * INTO c FROM pesquisa_coletas WHERE uuid_cliente = (p->>'uuid')::uuid FOR UPDATE;
  IF FOUND THEN
    IF c.pesquisa_id <> q.id THEN RAISE EXCEPTION 'pesquisa: registro de outra pesquisa.'; END IF;
    IF v_corr IS NULL OR v_corr = c.correcao_id OR EXISTS (SELECT 1 FROM pesquisa_coleta_correcoes x WHERE x.id = v_corr) THEN RETURN c.id; END IF;   -- reenvio
    IF c.retirada_em IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: esta coleta já foi tirada da lista.'; END IF;
    IF c.conferida THEN RAISE EXCEPTION 'pesquisa: a SEMA já conferiu esta coleta. Para mudar, fale com o gestor da UC.'; END IF;
  END IF;
  IF NOT q.coleta_biologica THEN RAISE EXCEPTION 'pesquisa: esta pesquisa não foi autorizada para coleta.'; END IF;

  n := c;
  n.material := p->>'material';
  n.nome_comum := nullif(trim(p->>'nome_comum'), ''); n.nome_cientifico := nullif(trim(p->>'nome_cientifico'), '');
  n.taxon := nullif(trim(p->>'taxon'), ''); n.tombamento := nullif(trim(p->>'tombamento'), '');
  n.quantidade := coalesce(nullif(p->>'quantidade', '')::numeric, 1); n.unidade := coalesce(nullif(trim(p->>'unidade'), ''), 'exemplar');
  n.coletor := _pesq_texto(p->>'coletor', 3, 'o nome de quem coletou');
  n.coletado_em := (p->>'coletado_em')::timestamptz;
  n.lat := nullif(p->>'lat', '')::float8; n.lng := nullif(p->>'lng', '')::float8; n.precisao_m := nullif(p->>'precisao', '')::numeric;
  n.ameacada := coalesce((p->>'ameacada')::boolean, false); n.observacao := nullif(trim(p->>'observacao'), '');
  n.ida_id := (SELECT id FROM pesquisa_idas WHERE id::text = p->>'ida_id' AND pesquisa_id = q.id);
  IF n.coletado_em IS NULL OR n.coletado_em > now() + interval '10 minutes' OR n.coletado_em < q.aap_emitida_em THEN RAISE EXCEPTION 'pesquisa: a data da coleta deve ficar entre a autorização e hoje.'; END IF;
  IF n.nome_comum IS NULL AND n.nome_cientifico IS NULL THEN RAISE EXCEPTION 'pesquisa: informe o nome comum ou o científico.'; END IF;
  IF n.lat IS NULL OR n.lng IS NULL THEN RAISE EXCEPTION 'pesquisa: falta o ponto da coleta.'; END IF;

  IF c.id IS NULL THEN
    INSERT INTO pesquisa_coletas (uuid_cliente, pesquisa_id, ida_id, material, nome_comum, nome_cientifico, taxon, tombamento, quantidade, unidade, coletor, coletado_em, lat, lng, precisao_m, ameacada, observacao, correcao_id, criado_por)
    VALUES ((p->>'uuid')::uuid, q.id, n.ida_id, n.material, n.nome_comum, n.nome_cientifico, n.taxon, n.tombamento, n.quantidade, n.unidade, n.coletor, n.coletado_em, n.lat, n.lng, n.precisao_m, n.ameacada, n.observacao, v_corr, auth.uid())
    RETURNING id INTO n.id;
    RETURN n.id;
  END IF;

  v_campos := ARRAY(SELECT k FROM unnest(ARRAY['nome_comum','nome_cientifico','taxon','material','quantidade','unidade','coletor','tombamento','ameacada','coletado_em','lat','lng','observacao']) k
                     WHERE to_jsonb(n)->k IS DISTINCT FROM to_jsonb(c)->k);
  v_tirar := ARRAY(SELECT jsonb_array_elements_text(CASE WHEN jsonb_typeof(p->'fotos_tirar') = 'array' THEN p->'fotos_tirar' ELSE '[]' END));
  UPDATE pesquisa_coleta_fotos SET retirada_em = now() WHERE coleta_id = c.id AND retirada_em IS NULL AND caminho = ANY (v_tirar);
  GET DIAGNOSTICS v_fotos = ROW_COUNT;
  IF v_fotos > 0 OR (p->>'fotos_novas')::int > 0 THEN v_campos := v_campos || 'fotos'::text; END IF;
  IF cardinality(v_campos) = 0 THEN RETURN c.id; END IF;       -- nada mudou: a conferência também não muda
  INSERT INTO pesquisa_coleta_correcoes (id, coleta_id, antes, campos, por) VALUES (v_corr, c.id, to_jsonb(c), v_campos, auth.uid());
  UPDATE pesquisa_coletas SET ida_id = coalesce(n.ida_id, ida_id), material = n.material, nome_comum = n.nome_comum, nome_cientifico = n.nome_cientifico, taxon = n.taxon, tombamento = n.tombamento,
    quantidade = n.quantidade, unidade = n.unidade, coletor = n.coletor, coletado_em = n.coletado_em, lat = n.lat, lng = n.lng, precisao_m = n.precisao_m, ameacada = n.ameacada, observacao = n.observacao,
    correcao_id = v_corr, conferida = NULL, conferida_por = NULL, conferida_em = NULL, conferencia_obs = NULL
  WHERE id = c.id;
  RETURN c.id;
END $$;

-- Uma foto por chamada, depois que o arquivo subiu. Mandar de novo nunca duplica.
CREATE OR REPLACE FUNCTION pesq_coleta_foto(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pesquisa_coletas%ROWTYPE; f pesquisa_coleta_fotos%ROWTYPE; v_cam text := p->>'caminho'; v_sha text := lower(p->>'sha256'); v_tam bigint; v_mime text; v uuid;
BEGIN
  SELECT * INTO c FROM pesquisa_coletas WHERE uuid_cliente = (p->>'uuid')::uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: a coleta desta foto não foi encontrada.'; END IF;
  PERFORM _pesq_abrir(c.pesquisa_id, 'pesquisador', ARRAY['em_campo','relatorios']);
  SELECT * INTO c FROM pesquisa_coletas WHERE id = c.id FOR UPDATE;
  IF c.retirada_em IS NOT NULL THEN RETURN NULL; END IF;
  IF v_sha IS NULL OR v_sha !~ '^[0-9a-f]{64}$' OR v_cam IS NULL
     OR v_cam !~ ('^' || c.pesquisa_id || '/foto-coleta_' || c.uuid_cliente || '_' || left(v_sha, 16) || '\.(jpg|png)$') THEN RAISE EXCEPTION 'pesquisa: a foto não pertence a esta coleta.'; END IF;
  SELECT * INTO f FROM pesquisa_coleta_fotos WHERE caminho = v_cam;
  IF FOUND AND f.retirada_em IS NULL THEN RETURN f.id; END IF;
  IF (SELECT count(*) FROM pesquisa_coleta_fotos WHERE coleta_id = c.id AND retirada_em IS NULL) >= 5 THEN RAISE EXCEPTION 'pesquisa: cada coleta leva até 5 fotos.'; END IF;
  IF f.id IS NOT NULL THEN UPDATE pesquisa_coleta_fotos SET retirada_em = NULL WHERE id = f.id; RETURN f.id; END IF;
  SELECT (o.metadata->>'size')::bigint, o.metadata->>'mimetype' INTO v_tam, v_mime FROM storage.objects o WHERE o.bucket_id = 'pesquisa-documentos' AND o.name = v_cam;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: a foto não chegou ao servidor. Envie de novo.'; END IF;
  IF v_mime IS NULL OR v_mime NOT IN ('image/jpeg','image/png') THEN RAISE EXCEPTION 'pesquisa: o arquivo não é uma foto.'; END IF;
  INSERT INTO pesquisa_coleta_fotos (coleta_id, caminho, sha256, tamanho_bytes, enviada_por) VALUES (c.id, v_cam, v_sha, v_tam, auth.uid()) RETURNING id INTO v;
  RETURN v;
END $$;

-- p_id aceita também o código do aparelho: quem tira pode ainda não ter recebido o número do servidor. Mandar de novo não dá erro.
CREATE OR REPLACE FUNCTION pesq_coleta_retirar(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pesquisa_coletas%ROWTYPE;
BEGIN
  SELECT * INTO c FROM pesquisa_coletas WHERE id = p_id OR uuid_cliente = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: coleta não encontrada.'; END IF;
  PERFORM _pesq_abrir(c.pesquisa_id, 'pesquisador', ARRAY['em_campo','relatorios']);
  SELECT * INTO c FROM pesquisa_coletas WHERE id = c.id FOR UPDATE;
  IF c.retirada_em IS NOT NULL THEN RETURN; END IF;
  IF c.conferida THEN RAISE EXCEPTION 'pesquisa: a SEMA já conferiu esta coleta. Para mudar, fale com o gestor da UC.'; END IF;
  UPDATE pesquisa_coletas SET retirada_em = now(), retirada_motivo = _pesq_texto(p_motivo, 5, 'o motivo') WHERE id = c.id;
END $$;

-- ── Quem abre a foto ──────────────────────────────────────────────────────────────────────
-- Igual ao ponto da coleta: foto de espécie ameaçada só para o pesquisador e para quem confere. Foto que ainda não foi registrada também.
CREATE OR REPLACE FUNCTION pesquisa_arquivo_pode(p_caminho text, p_acao text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN p_caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$' THEN
    pesquisa_pode(split_part(p_caminho, '/', 1)::uuid, CASE WHEN p_acao = 'ver' AND EXISTS (
      SELECT 1 FROM pesquisa_documentos d JOIN pesquisa_doc_tipos t ON t.tipo = d.tipo
       WHERE d.storage_path = p_caminho AND t.nivel = 'pessoal') THEN 'pessoal' ELSE p_acao END)
    AND (p_acao <> 'ver' OR split_part(p_caminho, '/', 2) !~ '^foto-coleta_'
      OR _pesq_eh_dono(auth.uid(), split_part(p_caminho, '/', 1)::uuid) OR pesquisa_pode(split_part(p_caminho, '/', 1)::uuid, 'conferir')
      OR EXISTS (SELECT 1 FROM pesquisa_coleta_fotos f JOIN pesquisa_coletas c ON c.id = f.coleta_id
                  WHERE f.caminho = p_caminho AND f.retirada_em IS NULL AND c.retirada_em IS NULL AND NOT c.ameacada))
    ELSE false END
$$;

-- ── Leitura: a coleta passa a trazer as fotos e o resumo das correções (resto igual à 403) ─
CREATE OR REPLACE FUNCTION pesq_campo(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_abre boolean; v_dono boolean;
BEGIN
  IF NOT coalesce(pesquisa_pode(p_id, 'ver'), false) THEN RETURN NULL; END IF;
  v_dono := _pesq_eh_dono(auth.uid(), p_id); v_abre := v_dono OR coalesce(pesquisa_pode(p_id, 'conferir'), false);
  RETURN jsonb_build_object(
    'primeira_ida', _pesq_prazo('ida_campo'), 'primeira_ida_alojamento', _pesq_prazo('ida_alojamento'),
    'credenciais', (SELECT jsonb_agg(jsonb_build_object('id', c.id, 'numero', c.numero, 'nome', c.nome, 'funcao', c.funcao, 'equipe_id', c.equipe_id, 'situacao', _pesq_situacao_cred(c), 'token', CASE WHEN v_abre THEN c.token END) ORDER BY c.revogada_em IS NOT NULL, c.numero) FROM pesquisa_credenciais c WHERE c.pesquisa_id = p_id),
    'equipe_pendente', (SELECT jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome_completo, 'funcao', e.funcao) ORDER BY e.criado_em) FROM pesquisa_equipe e JOIN pesquisas p ON p.id = e.pesquisa_id AND p.aap_numero IS NOT NULL WHERE e.pesquisa_id = p_id AND e.aceito_em IS NULL AND e.retirado_em IS NULL),
    'idas', (SELECT jsonb_agg(to_jsonb(i) - ARRAY['respondida_por','pesquisa_id'] || jsonb_build_object('quem', (SELECT jsonb_agg(c.nome ORDER BY c.numero) FROM pesquisa_credenciais c WHERE c.id = ANY (i.participantes)), 'respondida_por', (SELECT nome_completo FROM usuarios WHERE id = i.respondida_por)) ORDER BY i.inicio DESC) FROM pesquisa_idas i WHERE i.pesquisa_id = p_id),
    'coletas', (SELECT jsonb_agg((to_jsonb(c) - ARRAY['criado_por','conferida_por','correcao_id'] - CASE WHEN v_abre OR NOT c.ameacada THEN ARRAY[]::text[] ELSE ARRAY['lat','lng','precisao_m'] END)
        || jsonb_build_object(
          'fotos', CASE WHEN v_abre OR NOT c.ameacada THEN coalesce((SELECT jsonb_agg(jsonb_build_object('caminho', f.caminho, 'em', f.enviada_em) ORDER BY f.enviada_em, f.caminho) FROM pesquisa_coleta_fotos f WHERE f.coleta_id = c.id AND f.retirada_em IS NULL), '[]') ELSE '[]' END,
          'correcao', (SELECT jsonb_build_object('vezes', count(*), 'em', max(x.em), 'campos', (array_agg(to_jsonb(x.campos) ORDER BY x.em DESC))[1]) FROM pesquisa_coleta_correcoes x WHERE x.coleta_id = c.id HAVING count(*) > 0)) ORDER BY c.coletado_em DESC)
      FROM pesquisa_coletas c WHERE c.pesquisa_id = p_id AND c.retirada_em IS NULL),
    'abordagens', CASE WHEN v_dono THEN NULL ELSE (SELECT jsonb_agg(jsonb_build_object('em', a.em, 'regular', a.regular, 'observacao', a.observacao, 'nome', c.nome, 'por', u.nome_completo) ORDER BY a.em DESC) FROM pesquisa_abordagens a LEFT JOIN pesquisa_credenciais c ON c.id = a.credencial_id JOIN usuarios u ON u.id = a.por WHERE a.pesquisa_id = p_id) END);
END $$;

DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pesq\_%' OR proname LIKE 'pesq\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pesq\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION pesquisa_arquivo_pode(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION pesquisa_arquivo_pode(text, text) TO authenticated;
