-- 400b: ações do fluxo (continua a 400).
-- ── 5. Documentos ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_documento_registrar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q pesquisas%ROWTYPE; t pesquisa_doc_tipos%ROWTYPE; v_dono boolean; v_ant pesquisa_documentos%ROWTYPE; v_id uuid; v_tam bigint; v_mime text; v_cam text := p->>'caminho'; v_sha text := lower(p->>'sha256');
BEGIN
  SELECT * INTO q FROM pesquisas WHERE id = (p->>'pesquisa_id')::uuid FOR UPDATE;
  IF NOT FOUND OR NOT coalesce(pesquisa_pode(q.id, 'enviar'), false) THEN RAISE EXCEPTION 'pesquisa: não encontrada na sua conta.'; END IF;
  v_dono := _pesq_eh_dono(auth.uid(), q.id);
  SELECT * INTO t FROM pesquisa_doc_tipos WHERE tipo::text = p->>'tipo';
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: tipo de documento desconhecido.'; END IF;
  IF v_sha IS NULL OR v_sha !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'pesquisa: o código de integridade do arquivo não veio. Envie de novo.'; END IF;
  IF coalesce(split_part(v_cam, '/', 1), '') <> q.id::text THEN RAISE EXCEPTION 'pesquisa: o arquivo não pertence a este pedido.'; END IF;
  IF q.etapa IN ('encerrada','arquivada') THEN RAISE EXCEPTION 'pesquisa: o processo está fechado.'; END IF;
  IF v_dono AND NOT (q.complementacao_solicitada OR (q.etapa = 'submetida' AND t.quando NOT IN ('termos','relatorios'))
      OR (q.etapa = 'manifestacao' AND t.quando = 'avulso') OR (q.etapa = 'termos' AND (t.quando = 'termos' OR t.tipo = 'seguro_vida'))
      OR (q.etapa IN ('em_campo','relatorios') AND (t.quando = 'relatorios' OR t.quando = 'avulso'))) THEN
    RAISE EXCEPTION 'pesquisa: este documento não pode ser enviado nesta etapa.';
  END IF;
  SELECT (o.metadata->>'size')::bigint, o.metadata->>'mimetype' INTO v_tam, v_mime FROM storage.objects o WHERE o.bucket_id = 'pesquisa-documentos' AND o.name = v_cam;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: o arquivo não chegou ao servidor. Envie de novo.'; END IF;
  IF EXISTS (SELECT 1 FROM pesquisa_documentos WHERE storage_path = v_cam) OR v_cam = q.aap_pdf_path THEN RAISE EXCEPTION 'pesquisa: este arquivo já foi registrado.'; END IF;
  IF nullif(p->>'substitui', '') IS NOT NULL THEN
    SELECT * INTO v_ant FROM pesquisa_documentos WHERE id = (p->>'substitui')::uuid AND pesquisa_id = q.id AND tipo = t.tipo AND situacao <> 'substituido';
    IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: o documento a substituir não foi encontrado.'; END IF;
  ELSIF NOT t.multiplo THEN
    SELECT * INTO v_ant FROM pesquisa_documentos WHERE pesquisa_id = q.id AND tipo = t.tipo AND situacao <> 'substituido' ORDER BY versao DESC LIMIT 1;
  END IF;
  IF v_ant.sha256 = v_sha THEN RAISE EXCEPTION 'pesquisa: este arquivo é igual ao que já foi enviado.'; END IF;
  IF v_ant.id IS NOT NULL THEN UPDATE pesquisa_documentos SET situacao = 'substituido' WHERE id = v_ant.id; END IF;
  INSERT INTO pesquisa_documentos (pesquisa_id, tipo, nome_original, storage_path, tamanho_bytes, mime_type, enviado_por, enviado_por_id, sha256, versao, substitui_id, validade)
  VALUES (q.id, t.tipo, left(coalesce(nullif(trim(p->>'nome'), ''), t.nome), 200), v_cam, v_tam, v_mime,
          CASE WHEN v_dono THEN 'pesquisador' ELSE (SELECT nome_completo FROM usuarios WHERE id = auth.uid()) END, auth.uid(), v_sha,
          coalesce(v_ant.versao, 0) + 1, v_ant.id, nullif(p->>'validade', '')::date) RETURNING id INTO v_id;
  -- projeto novo depois de um parecer: o parecer era sobre outro texto
  IF q.etapa = 'pareceres' AND t.tipo = 'proposta' THEN UPDATE pesquisa_pareceres SET superado = true WHERE pesquisa_id = q.id AND rodada = q.rodada AND NOT superado; END IF;
  IF q.etapa = 'termos' AND t.tipo = 'termo_compromisso' THEN PERFORM _pesq_passar_vez(q.id); END IF;
  RETURN v_id;
END $$;

-- Quem confere baixa o arquivo: o código que ele calculou tem de ser o do envio. Prova que se analisou o mesmo arquivo.
CREATE OR REPLACE FUNCTION pesq_documento_avaliar(p_doc uuid, p_aceito boolean, p_motivo text, p_sha256 text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d pesquisa_documentos%ROWTYPE; v_motivo text;
BEGIN
  SELECT * INTO d FROM pesquisa_documentos WHERE id = p_doc FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: documento não encontrado.'; END IF;
  PERFORM _pesq_abrir(d.pesquisa_id, 'conferir', ARRAY['submetida','pareceres','termos','em_campo','relatorios']);
  IF d.situacao = 'substituido' THEN RAISE EXCEPTION 'pesquisa: há uma versão mais nova deste documento.'; END IF;
  IF p_aceito IS NULL THEN RAISE EXCEPTION 'pesquisa: escolha aceitar ou recusar.'; END IF;
  IF lower(coalesce(p_sha256, '')) !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'pesquisa: abra o documento antes de avaliar.'; END IF;
  IF d.sha256 IS NOT NULL AND d.sha256 <> lower(p_sha256) THEN RAISE EXCEPTION 'pesquisa: o arquivo guardado é diferente do que foi enviado. Não avalie e avise o administrador.'; END IF;
  v_motivo := CASE WHEN p_aceito THEN nullif(trim(p_motivo), '') ELSE _pesq_texto(p_motivo, 10, 'o motivo da recusa') END;
  UPDATE pesquisa_documentos SET situacao = CASE WHEN p_aceito THEN 'aceito' ELSE 'recusado' END, motivo = v_motivo,
    avaliado_por = auth.uid(), avaliado_em = now(), sha256 = lower(p_sha256) WHERE id = d.id;
  PERFORM _pesq_passar_vez(d.pesquisa_id);
END $$;

-- ── 6. Conferência e pendência ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_pedir_complemento(p_id uuid, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE; v text; v_lista text;
BEGIN
  SELECT * INTO p FROM pesquisas WHERE id = p_id;
  p := _pesq_abrir(p_id, CASE WHEN p.etapa = 'pareceres' AND NOT coalesce(_pesq_papel(auth.uid(), p_id, 'conferir'), false) THEN
         CASE WHEN _pesq_papel(auth.uid(), p_id, 'parecer_uc') THEN 'parecer_uc' ELSE 'parecer_bio' END ELSE 'conferir' END, ARRAY['submetida','pareceres','termos']);
  IF p.complementacao_solicitada THEN RAISE EXCEPTION 'pesquisa: já há uma pendência aberta com o pesquisador.'; END IF;
  SELECT string_agg(e.nome || CASE e.situacao WHEN 'falta' THEN ' (falta enviar)' ELSE ' (recusado)' END, '; ') INTO v_lista
    FROM _pesq_exigidos(p_id, CASE WHEN p.etapa = 'termos' THEN 'termos' ELSE 'pedido' END) e WHERE e.situacao IN ('falta','recusado');
  v := CASE WHEN v_lista IS NULL THEN _pesq_texto(p_texto, 10, 'o que o pesquisador precisa corrigir')
            ELSE v_lista || coalesce('. ' || nullif(trim(p_texto), ''), '') END;
  UPDATE pesquisas SET complementacao_solicitada = true, complementacao_motivo = v, complementacao_prazo = _pesq_prazo('entrega_complemento') WHERE id = p_id;
  PERFORM _pesq_mudar(p_id, p.etapa, 'Pendência com o pesquisador: ' || v, NULL);
  PERFORM _pesq_email(p_id, 'complementacao', 'Documentação complementar necessária');
END $$;

CREATE OR REPLACE FUNCTION pesq_responder_complemento(p_id uuid, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE; v_falta text;
BEGIN
  p := _pesq_abrir(p_id, 'pesquisador', ARRAY['submetida','pareceres','termos']);
  IF NOT p.complementacao_solicitada THEN RAISE EXCEPTION 'pesquisa: não há pendência aberta.'; END IF;
  SELECT string_agg(e.nome, '; ') INTO v_falta FROM _pesq_exigidos(p_id, CASE WHEN p.etapa = 'termos' THEN 'termos' ELSE 'pedido' END) e WHERE e.situacao IN ('falta','recusado');
  IF v_falta IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: ainda falta: %', v_falta; END IF;
  UPDATE pesquisas SET complementacao_solicitada = false WHERE id = p_id;
  PERFORM _pesq_mudar(p_id, p.etapa, 'Pendência respondida pelo pesquisador.' || coalesce(' ' || nullif(trim(p_texto), ''), ''), _pesq_prazo('analise_complemento'));
END $$;

CREATE OR REPLACE FUNCTION pesq_conferencia_concluir(p_id uuid, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE; v text;
BEGIN
  p := _pesq_abrir(p_id, 'conferir', ARRAY['submetida']);
  IF p.complementacao_solicitada THEN RAISE EXCEPTION 'pesquisa: há uma pendência aberta com o pesquisador.'; END IF;
  SELECT string_agg(e.nome || ' (' || CASE e.situacao WHEN 'falta' THEN 'falta' WHEN 'recusado' THEN 'recusado' ELSE 'sem conferir' END || ')', '; ') INTO v
    FROM _pesq_exigidos(p_id) e WHERE e.situacao <> 'aceito';
  IF v IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: ainda não dá para seguir. %', v; END IF;
  IF p.uc_id IS NULL THEN RAISE EXCEPTION 'pesquisa: informe a UC antes de pedir os pareceres.'; END IF;
  UPDATE pesquisas SET triagem_resultado = 'aprovada', triagem_responsavel = auth.uid(), triagem_em = now(), triagem_observacao = nullif(trim(p_texto), '') WHERE id = p_id;
  PERFORM _pesq_mudar(p_id, 'pareceres', 'Documentos conferidos.' || coalesce(' ' || nullif(trim(p_texto), ''), ''), coalesce(p.prazo_etapa, _pesq_prazo('analise')));
  PERFORM _pesq_email(p_id, 'triagem_aprovada', 'Documentos aceitos, pedido em análise');
END $$;

CREATE OR REPLACE FUNCTION pesq_dados_ajustar(p_id uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q pesquisas%ROWTYPE;
BEGIN
  q := _pesq_abrir(p_id, 'conferir', ARRAY['submetida']);
  UPDATE pesquisas SET uc_id = coalesce(nullif(p->>'uc_id', '')::uuid, uc_id),
    coleta_biologica = coalesce((p->>'coleta')::boolean, coleta_biologica), pesquisa_humanos = coalesce((p->>'humanos')::boolean, pesquisa_humanos),
    envolve_animais = coalesce((p->>'animais')::boolean, envolve_animais), usa_imagem = coalesce((p->>'imagem')::boolean, usa_imagem),
    area_particular = coalesce((p->>'area_particular')::boolean, area_particular) WHERE id = p_id;
  PERFORM _pesq_mudar(p_id, q.etapa, 'Dados do pedido ajustados na conferência: ' || _pesq_texto(p->>'motivo', 10, 'o motivo do ajuste'), q.prazo_etapa);
END $$;

-- ── 7. Pareceres ───────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_designar(p_id uuid, p_setor text, p_usuario uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE; v_nome text;
BEGIN
  IF p_setor NOT IN ('uc','biodiversidade','conferencia') THEN RAISE EXCEPTION 'pesquisa: setor inválido.'; END IF;
  p := _pesq_abrir(p_id, CASE WHEN p_setor = 'biodiversidade' THEN 'designar_bio' ELSE 'designar_uc' END, ARRAY['submetida','pareceres','termos','em_campo','relatorios']);
  SELECT nome_completo INTO v_nome FROM usuarios WHERE id = p_usuario AND ativo AND perfil::text IN ('tecnico','gestor','super_admin','biologo','gestor_uc','chefe_departamento');
  IF v_nome IS NULL THEN RAISE EXCEPTION 'pesquisa: escolha um servidor ativo.'; END IF;
  IF _pesq_eh_dono(p_usuario, p_id) THEN RAISE EXCEPTION 'pesquisa: o pesquisador não avalia o próprio pedido.'; END IF;
  IF p_setor <> 'conferencia' AND EXISTS (SELECT 1 FROM pesquisa_pareceres r WHERE r.pesquisa_id = p_id AND r.setor = p_setor AND r.rodada = p.rodada AND NOT r.superado) THEN
    RAISE EXCEPTION 'pesquisa: este parecer já foi dado.'; END IF;
  UPDATE pesquisas SET parecerista_uc_id = CASE WHEN p_setor = 'uc' THEN p_usuario ELSE parecerista_uc_id END,
    parecerista_bio_id = CASE WHEN p_setor = 'biodiversidade' THEN p_usuario ELSE parecerista_bio_id END,
    analista_id = CASE WHEN p_setor = 'conferencia' THEN p_usuario ELSE analista_id END WHERE id = p_id;
  PERFORM _pesq_mudar(p_id, p.etapa, v_nome || ' designado(a) para ' || CASE p_setor WHEN 'uc' THEN 'o parecer da UC' WHEN 'biodiversidade' THEN 'o parecer da biodiversidade' ELSE 'conferir o pedido' END || '.', p.prazo_etapa);
END $$;

CREATE OR REPLACE FUNCTION pesq_parecer(p_id uuid, p jsonb, p_senha text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE q pesquisas%ROWTYPE; v_setor text := p->>'setor'; v_erro text; v_txt text; v_cond text := nullif(trim(p->>'condicionantes'), ''); k text; v_crit jsonb := '{}'; n int;
BEGIN
  IF v_setor IS NULL OR v_setor NOT IN ('uc','biodiversidade') THEN RAISE EXCEPTION 'pesquisa: setor inválido.'; END IF;
  q := _pesq_abrir(p_id, CASE v_setor WHEN 'uc' THEN 'parecer_uc' ELSE 'parecer_bio' END, ARRAY['pareceres']);
  IF q.complementacao_solicitada THEN RAISE EXCEPTION 'pesquisa: há uma pendência aberta com o pesquisador.'; END IF;
  IF EXISTS (SELECT 1 FROM _pesq_exigidos(p_id) e WHERE e.situacao <> 'aceito') THEN RAISE EXCEPTION 'pesquisa: há documento novo sem conferir.'; END IF;
  IF EXISTS (SELECT 1 FROM pesquisa_pareceres r WHERE r.pesquisa_id = p_id AND r.rodada = q.rodada AND NOT r.superado AND (r.setor = v_setor OR r.autor_id = auth.uid())) THEN
    RAISE EXCEPTION 'pesquisa: cada parecer é de uma pessoa diferente, uma vez só.'; END IF;
  IF p->>'conclusao' IS NULL OR p->>'conclusao' NOT IN ('favoravel','favoravel_condicoes','contrario') THEN RAISE EXCEPTION 'pesquisa: escolha a conclusão.'; END IF;
  FOREACH k IN ARRAY ARRAY['oportunidade','exequibilidade','originalidade','metodos','categoria_uc','plano_manejo','impactos'] LOOP
    IF coalesce(p->'criterios'->>k, '') NOT IN ('adequado','ressalva','inadequado','nao_se_aplica') THEN RAISE EXCEPTION 'pesquisa: responda todos os critérios do art. 4º.'; END IF;
    v_crit := v_crit || jsonb_build_object(k, p->'criterios'->>k);
  END LOOP;
  v_txt := _pesq_texto(p->>'texto', 50, 'o parecer');
  IF p->>'conclusao' = 'favoravel_condicoes' AND v_cond IS NULL THEN RAISE EXCEPTION 'pesquisa: escreva as condições.'; END IF;
  v_erro := _pesq_senha(p_senha);
  IF v_erro IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'erro', v_erro); END IF;
  INSERT INTO pesquisa_pareceres (pesquisa_id, setor, rodada, conclusao, criterios, texto, condicionantes, autor_id, sha256)
  VALUES (p_id, v_setor, q.rodada, p->>'conclusao', v_crit, v_txt, v_cond, auth.uid(),
    encode(digest(concat_ws('|', p_id, v_setor, q.rodada, p->>'conclusao', v_crit::text, v_txt, v_cond, auth.uid(), now()), 'sha256'), 'hex'));
  SELECT count(*) INTO n FROM pesquisa_pareceres r WHERE r.pesquisa_id = p_id AND r.rodada = q.rodada AND NOT r.superado;
  IF n = 2 THEN PERFORM _pesq_mudar(p_id, 'decisao', 'Os dois pareceres foram concluídos.', q.prazo_etapa);
  ELSE PERFORM _pesq_mudar(p_id, 'pareceres', CASE v_setor WHEN 'uc' THEN 'Parecer da UC concluído.' ELSE 'Parecer da biodiversidade concluído.' END, q.prazo_etapa); END IF;
  RETURN jsonb_build_object('ok', true, 'concluido', n = 2);
END $$;

-- ── 8. Decisão da Diretoria e manifestação ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_decidir(p_id uuid, p jsonb, p_senha text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE q pesquisas%ROWTYPE; v_sim boolean := (p->>'autoriza')::boolean; v_txt text; v_cond text := nullif(trim(p->>'condicionantes'), ''); v_val date := nullif(p->>'validade', '')::date; v_erro text;
BEGIN
  q := _pesq_abrir(p_id, 'decidir', ARRAY['decisao']);
  IF v_sim IS NULL THEN RAISE EXCEPTION 'pesquisa: escolha autorizar ou negar.'; END IF;
  IF EXISTS (SELECT 1 FROM pesquisa_pareceres r WHERE r.pesquisa_id = p_id AND r.autor_id = auth.uid() AND NOT r.superado) THEN RAISE EXCEPTION 'pesquisa: quem deu parecer não decide o mesmo pedido.'; END IF;
  v_txt := _pesq_texto(p->>'texto', 20, 'a justificativa da decisão');
  IF v_sim AND (v_val IS NULL OR v_val <= current_date OR v_val > current_date + 1825) THEN RAISE EXCEPTION 'pesquisa: a validade deve ficar entre amanhã e 5 anos.'; END IF;
  v_erro := _pesq_senha(p_senha);
  IF v_erro IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'erro', v_erro); END IF;
  INSERT INTO pesquisa_decisoes (pesquisa_id, rodada, autorizada, texto, condicionantes, validade, autor_id, sha256)
  VALUES (p_id, q.rodada, v_sim, v_txt, v_cond, CASE WHEN v_sim THEN v_val END, auth.uid(),
    encode(digest(concat_ws('|', p_id, q.rodada, v_sim, v_txt, v_cond, v_val, auth.uid(), now()), 'sha256'), 'hex'));
  IF v_sim THEN
    UPDATE pesquisas SET aap_assinado_por = auth.uid(), aap_assinado_em = now(), aap_condicionantes = v_cond, validade_autorizada = v_val, resultado = 'autorizada' WHERE id = p_id;
    PERFORM _pesq_mudar(p_id, 'termos', 'Autorizada pela Diretoria: ' || v_txt, _pesq_prazo('entrega_termos'));
    PERFORM _pesq_email(p_id, 'termo_pendente', 'Pedido autorizado: falta o Termo de Compromisso');
  ELSIF q.rodada = 1 THEN
    PERFORM _pesq_mudar(p_id, 'manifestacao', 'Negada pela Diretoria: ' || v_txt, _pesq_prazo('manifestacao'));
    PERFORM _pesq_email(p_id, 'autorizacao_negada', 'Pedido negado: você tem 15 dias para se manifestar');
  ELSE
    UPDATE pesquisas SET resultado = 'negada' WHERE id = p_id;
    PERFORM _pesq_mudar(p_id, 'arquivada', 'Negada em definitivo: ' || v_txt, NULL);
    PERFORM _pesq_email(p_id, 'autorizacao_negada', 'Decisão definitiva: pedido negado');
  END IF;
  PERFORM _pesq_avisar(p_id, _pesq_titular('SECRETARIA'), 'pesquisa_ciencia', CASE WHEN v_sim THEN 'Pesquisa autorizada pela Diretoria' ELSE 'Pesquisa negada pela Diretoria' END, 'ciencia:' || q.rodada);
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE OR REPLACE FUNCTION pesq_manifestar(p_id uuid, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE; v text;
BEGIN
  p := _pesq_abrir(p_id, 'pesquisador', ARRAY['manifestacao']);
  IF p.prazo_etapa < current_date THEN RAISE EXCEPTION 'pesquisa: o prazo para se manifestar terminou em %.', to_char(p.prazo_etapa, 'DD/MM/YYYY'); END IF;
  v := _pesq_texto(p_texto, 50, 'a sua manifestação');
  -- parecer definitivo = novos pareceres da equipe técnica (art. 7º, § 5º) e nova decisão
  UPDATE pesquisas SET manifestacao_texto = v, manifestacao_em = now(), rodada = 2 WHERE id = p_id;
  PERFORM _pesq_mudar(p_id, 'pareceres', 'Manifestação enviada pelo pesquisador. Começa o parecer definitivo.', _pesq_prazo('parecer_definitivo'));
END $$;

-- Arquivar sem autorização: só desistência ou prazo do pesquisador vencido (art. 7º, § 6º).
CREATE OR REPLACE FUNCTION pesq_arquivar(p_id uuid, p_motivo text, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE; v_dono boolean := _pesq_eh_dono(auth.uid(), p_id); v text;
BEGIN
  p := _pesq_abrir(p_id, CASE WHEN v_dono THEN 'pesquisador' ELSE 'conferir' END, ARRAY['submetida','pareceres','decisao','manifestacao','termos']);
  v := _pesq_texto(p_texto, 10, 'o motivo');
  IF p_motivo = 'sem_resposta' AND NOT v_dono THEN
    IF NOT ((p.complementacao_solicitada AND p.complementacao_prazo < current_date) OR (p.etapa IN ('manifestacao','termos') AND p.prazo_etapa < current_date)) THEN
      RAISE EXCEPTION 'pesquisa: o prazo do pesquisador ainda não terminou.'; END IF;
  ELSIF p_motivo IS DISTINCT FROM 'desistencia' THEN RAISE EXCEPTION 'pesquisa: motivo inválido.'; END IF;
  UPDATE pesquisas SET resultado = CASE WHEN p.etapa = 'manifestacao' THEN 'negada' ELSE p_motivo END, complementacao_solicitada = false WHERE id = p_id;
  PERFORM _pesq_mudar(p_id, 'arquivada', CASE p_motivo WHEN 'desistencia' THEN 'Arquivada por desistência: ' ELSE 'Arquivada por falta de resposta no prazo: ' END || v, NULL);
END $$;

-- ── 9. Termos, autorização, campo e relatórios ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_emitir(p_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE p pesquisas%ROWTYPE; v_num text; v_tok text; v_fim date;
BEGIN
  p := _pesq_abrir(p_id, 'emitir', ARRAY['termos']);
  IF EXISTS (SELECT 1 FROM _pesq_exigidos(p_id, 'termos') e WHERE e.situacao <> 'aceito') THEN RAISE EXCEPTION 'pesquisa: aceite antes o Termo de Compromisso assinado por todos.'; END IF;
  IF p.validade_autorizada <= current_date THEN RAISE EXCEPTION 'pesquisa: a validade autorizada já terminou.'; END IF;
  v_num := format('AAP/SEMA-AC/%s/%s', to_char(now(), 'YYYY'), lpad(nextval('seq_pesquisa_processo')::text, 4, '0'));
  v_tok := translate(encode(gen_random_bytes(18), 'base64'), '+/=', 'AB');
  UPDATE pesquisas SET aap_numero = v_num, aap_emitida_em = now(), aap_validade = p.validade_autorizada, aap_qr_token = v_tok, aap_emitido_por = auth.uid(), complementacao_solicitada = false WHERE id = p_id;
  v_fim := least(coalesce(p.data_fim_prevista, p.validade_autorizada), p.validade_autorizada);
  INSERT INTO pesquisa_relatorios (pesquisa_id, tipo, status, prazo, periodo_ref) VALUES (p_id, 'final', 'pendente', _pesq_prazo('relatorio_final', v_fim), 'Fim previsto em ' || to_char(v_fim, 'DD/MM/YYYY'));
  IF p.coleta_biologica THEN INSERT INTO pesquisa_relatorios (pesquisa_id, tipo, status, prazo, periodo_ref) VALUES (p_id, 'coleta', 'pendente', _pesq_prazo('relatorio_coleta', v_fim), 'Fim previsto em ' || to_char(v_fim, 'DD/MM/YYYY')); END IF;
  PERFORM _pesq_mudar(p_id, 'em_campo', 'Autorização emitida: ' || v_num, NULL);
  PERFORM _pesq_email(p_id, 'aap_emitida', 'Autorização de pesquisa emitida');
  RETURN jsonb_build_object('aap_numero', v_num);
END $$;

CREATE OR REPLACE FUNCTION pesq_campo_concluir(p_id uuid, p_fim date, p_retirada text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE; v text;
BEGIN
  p := _pesq_abrir(p_id, CASE WHEN _pesq_eh_dono(auth.uid(), p_id) THEN 'pesquisador' ELSE 'conferir' END, ARRAY['em_campo']);
  IF p_fim IS NULL OR p_fim > current_date OR p_fim < p.aap_emitida_em::date THEN RAISE EXCEPTION 'pesquisa: a data do fim do campo deve ficar entre a emissão e hoje.'; END IF;
  v := _pesq_texto(p_retirada, 10, 'se os equipamentos foram retirados da UC (art. 19)');
  UPDATE pesquisas SET data_fim_real = p_fim WHERE id = p_id;
  UPDATE pesquisa_relatorios SET prazo = _pesq_prazo(CASE tipo WHEN 'coleta' THEN 'relatorio_coleta' ELSE 'relatorio_final' END, p_fim), periodo_ref = 'Campo concluído em ' || to_char(p_fim, 'DD/MM/YYYY')
   WHERE pesquisa_id = p_id AND status = 'pendente' AND tipo IN ('final','coleta');
  PERFORM _pesq_mudar(p_id, 'relatorios', 'Campo concluído em ' || to_char(p_fim, 'DD/MM/YYYY') || '. Equipamentos: ' || v,
    (SELECT min(prazo) FROM pesquisa_relatorios WHERE pesquisa_id = p_id AND status = 'pendente'));
  PERFORM _pesq_email(p_id, 'relatorio_solicitado', 'Relatório aguardado');
END $$;

CREATE OR REPLACE FUNCTION pesq_relatorio_entregar(p_rel uuid, p_doc uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r pesquisa_relatorios%ROWTYPE; p pesquisas%ROWTYPE;
BEGIN
  SELECT * INTO r FROM pesquisa_relatorios WHERE id = p_rel;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: relatório não encontrado.'; END IF;
  p := _pesq_abrir(r.pesquisa_id, CASE WHEN _pesq_eh_dono(auth.uid(), r.pesquisa_id) THEN 'pesquisador' ELSE 'conferir' END, ARRAY['em_campo','relatorios']);
  IF r.status NOT IN ('pendente','exigencia') THEN RAISE EXCEPTION 'pesquisa: este relatório já foi entregue.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pesquisa_documentos d WHERE d.id = p_doc AND d.pesquisa_id = p.id AND d.situacao <> 'substituido'
      AND d.tipo::text = 'relatorio_' || CASE r.tipo::text WHEN 'complementar' THEN 'parcial' ELSE r.tipo::text END) THEN RAISE EXCEPTION 'pesquisa: envie antes o arquivo do relatório.'; END IF;
  IF r.tipo = 'final' AND p.coleta_biologica AND NOT EXISTS (SELECT 1 FROM pesquisa_documentos d WHERE d.pesquisa_id = p.id AND d.tipo = 'declaracao_colecao' AND d.situacao <> 'substituido') THEN
    RAISE EXCEPTION 'pesquisa: com coleta, envie também a declaração da coleção científica (art. 18).'; END IF;
  UPDATE pesquisa_relatorios SET status = 'entregue', entregue_em = now(), documento_id = p_doc, observacoes = NULL WHERE id = p_rel;
  PERFORM _pesq_mudar(p.id, p.etapa, 'Relatório entregue (' || CASE r.tipo::text WHEN 'final' THEN 'final' WHEN 'coleta' THEN 'coleta' ELSE 'parcial' END || ').',
    (SELECT min(prazo) FROM pesquisa_relatorios WHERE pesquisa_id = p.id AND status IN ('pendente','exigencia')));
END $$;

CREATE OR REPLACE FUNCTION pesq_relatorio_avaliar(p_rel uuid, p_aprovado boolean, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r pesquisa_relatorios%ROWTYPE; p pesquisas%ROWTYPE; v text;
BEGIN
  SELECT * INTO r FROM pesquisa_relatorios WHERE id = p_rel;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: relatório não encontrado.'; END IF;
  p := _pesq_abrir(r.pesquisa_id, 'conferir', ARRAY['em_campo','relatorios']);
  IF r.status <> 'entregue' OR p_aprovado IS NULL THEN RAISE EXCEPTION 'pesquisa: não há entrega para avaliar.'; END IF;
  v := CASE WHEN p_aprovado THEN nullif(trim(p_texto), '') ELSE _pesq_texto(p_texto, 20, 'o que precisa ser corrigido') END;
  UPDATE pesquisa_relatorios SET status = CASE WHEN p_aprovado THEN 'aprovado' ELSE 'exigencia' END::status_relatorio, avaliado_em = now(), avaliado_por = auth.uid(), observacoes = v,
    prazo = CASE WHEN p_aprovado THEN prazo ELSE greatest(prazo, _pesq_prazo('entrega_complemento')) END WHERE id = p_rel;
  IF p_aprovado AND p.inadimplente AND NOT EXISTS (SELECT 1 FROM pesquisa_relatorios x WHERE x.pesquisa_id = p.id AND x.status IN ('pendente','exigencia') AND x.prazo < current_date) THEN
    UPDATE pesquisas SET inadimplente = false, inadimplencia_motivo = NULL, inadimplencia_em = NULL WHERE id = p.id; END IF;
  PERFORM _pesq_mudar(p.id, p.etapa, CASE WHEN p_aprovado THEN 'Relatório aprovado.' ELSE 'Relatório devolvido: ' END || coalesce(CASE WHEN p_aprovado THEN ' ' || v ELSE v END, ''),
    (SELECT min(prazo) FROM pesquisa_relatorios WHERE pesquisa_id = p.id AND status IN ('pendente','exigencia')));
  IF NOT p_aprovado THEN PERFORM _pesq_email(p.id, 'relatorio_exigencia', 'Correção do relatório necessária'); END IF;
END $$;

CREATE OR REPLACE FUNCTION pesq_encerrar(p_id uuid, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE;
BEGIN
  p := _pesq_abrir(p_id, 'emitir', ARRAY['relatorios']);
  IF EXISTS (SELECT 1 FROM pesquisa_relatorios WHERE pesquisa_id = p_id AND status <> 'aprovado') THEN RAISE EXCEPTION 'pesquisa: ainda há relatório sem aprovação.'; END IF;
  UPDATE pesquisas SET resultado = 'concluida' WHERE id = p_id;
  PERFORM _pesq_mudar(p_id, 'encerrada', 'Encerrada. ' || _pesq_texto(p_texto, 10, 'a nota de encerramento'), NULL);
  PERFORM _pesq_email(p_id, 'encerrada', 'Pesquisa encerrada');
END $$;

CREATE OR REPLACE FUNCTION pesq_suspender(p_id uuid, p_acao text, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE; v text;
BEGIN
  p := _pesq_abrir(p_id, 'suspender', ARRAY['em_campo','relatorios']);
  v := _pesq_texto(p_texto, 20, 'o motivo');
  IF p_acao = 'suspender' AND p.suspensa_em IS NULL THEN
    UPDATE pesquisas SET suspensa_em = now(), suspensa_motivo = v WHERE id = p_id;
    PERFORM _pesq_mudar(p_id, p.etapa, 'Autorização suspensa: ' || v, p.prazo_etapa);
  ELSIF p_acao = 'reativar' AND p.suspensa_em IS NOT NULL THEN
    UPDATE pesquisas SET suspensa_em = NULL, suspensa_motivo = NULL WHERE id = p_id;
    PERFORM _pesq_mudar(p_id, p.etapa, 'Autorização reativada: ' || v, p.prazo_etapa);
  ELSIF p_acao = 'cancelar' THEN
    UPDATE pesquisas SET resultado = 'cancelada' WHERE id = p_id;
    PERFORM _pesq_mudar(p_id, 'arquivada', 'Autorização cancelada (art. 20): ' || v, NULL);
  ELSE RAISE EXCEPTION 'pesquisa: ação inválida para a situação atual.'; END IF;
END $$;

CREATE OR REPLACE FUNCTION pesq_sei(p_id uuid, p_processo text, p_documento text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_p text := nullif(trim(p_processo), ''); v_d text := nullif(trim(p_documento), ''); q pesquisas%ROWTYPE;
BEGIN
  SELECT * INTO q FROM pesquisas WHERE id = p_id;
  PERFORM _pesq_abrir(p_id, 'conferir', ARRAY[q.etapa::text]);
  IF v_p IS NOT NULL AND v_p !~ '^[0-9][0-9./-]{6,28}/[0-9]{4}-[0-9]{2}$' THEN RAISE EXCEPTION 'pesquisa: o número do processo termina com /ano-dígito, como 0000.000000/2026-00.'; END IF;
  IF v_d IS NOT NULL AND v_d !~ '^[0-9]{5,12}$' THEN RAISE EXCEPTION 'pesquisa: o número do documento no SEI tem só algarismos.'; END IF;
  UPDATE pesquisas SET sei_processo = v_p, sei_documento = v_d WHERE id = p_id;
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
  VALUES (p_id, q.etapa, q.etapa, auth.uid(), 'Registro no SEI: ' || coalesce(v_p, 'sem processo') || coalesce(', documento ' || v_d, ''));
END $$;

CREATE OR REPLACE FUNCTION pesq_dossie_registrar(p_id uuid, p_arquivos int, p_sha256 text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q pesquisas%ROWTYPE;
BEGIN
  SELECT * INTO q FROM pesquisas WHERE id = p_id;
  PERFORM _pesq_abrir(p_id, 'conferir', ARRAY[q.etapa::text]);
  IF lower(coalesce(p_sha256, '')) !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'pesquisa: código do dossiê inválido.'; END IF;
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
  VALUES (p_id, q.etapa, q.etapa, auth.uid(), 'Dossiê gerado com ' || greatest(p_arquivos, 0) || ' arquivos. SHA-256 do índice: ' || lower(p_sha256));
END $$;

-- ── 14. Só as pesq_* são chamáveis; peças com "_" nunca ────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pesq\_%' OR proname LIKE 'pesq\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pesq\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
