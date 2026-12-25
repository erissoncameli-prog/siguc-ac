-- 396: Gestão de Pesquisa — quem pode ver, enviar e despachar (25/12/2026).
-- Fase 0 do plano em docs/pesquisa/plano.md. Policies por ALTER, funções por CREATE OR REPLACE
-- com a mesma assinatura (as telas que já estão no ar continuam funcionando).
--
-- Regra que passa a valer: pesquisas e tabelas filhas só mudam por função. Quem despacha é conferido por
-- pesquisa_tem_cargo(), que devolve sempre true ou false. Comparar cargo guardado em variável (v_nivel <> 'x')
-- não barra quem não tem cargo, porque NULL <> 'x' é NULL e o IF deixa passar.

-- ── Quem é quem ────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.pesquisa_tem_cargo(p_niveis text[], p_uc uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM cargos_atuais ca JOIN usuarios u ON u.id = ca.responsavel_atual_id
     WHERE u.id = auth.uid() AND u.ativo
       AND ca.nivel::text = ANY (p_niveis)
       AND (p_uc IS NULL OR ca.uc_id = p_uc))
$$;

CREATE OR REPLACE FUNCTION public.pesquisa_eh_analista(p_pesquisa uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM pesquisas p JOIN usuarios u ON u.id = p.analista_id
                  WHERE p.id = p_pesquisa AND u.id = auth.uid() AND u.ativo)
$$;

-- Fonte única de acesso ao processo. 'ver' | 'enviar' (documentos).
CREATE OR REPLACE FUNCTION public.pesquisa_pode(p_pesquisa uuid, p_acao text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM pesquisas p WHERE p.id = p_pesquisa AND (
      -- o próprio pesquisador
      (EXISTS (SELECT 1 FROM pesquisadores pr WHERE pr.id = p.pesquisador_conta_id
                AND pr.user_id = auth.uid() AND pr.ativo)
        AND (p_acao = 'ver' OR (p_acao = 'enviar' AND p.etapa NOT IN ('encerrada','arquivada'))))
      -- equipe da SEMA
      OR (p_acao IN ('ver','enviar') AND EXISTS (
            SELECT 1 FROM usuarios u WHERE u.id = auth.uid() AND u.ativo
              AND (u.perfil::text IN ('tecnico','gestor','super_admin')
                   OR (p_acao = 'ver' AND u.perfil::text = 'financeiro')
                   OR u.id IN (p.analista_id, p.gestor_uc_id, p.triagem_responsavel))))
      OR (p_acao IN ('ver','enviar') AND (
            pesquisa_tem_cargo(ARRAY['chefe_deuc','chefe_debio','diretor','secretario','coordenador'])
            OR (p.uc_id IS NOT NULL AND pesquisa_tem_cargo(ARRAY['gestor_uc','analista_uc'], p.uc_id))))
    ))
$$;

-- Caminho no bucket = <pesquisa_id>/<arquivo>; fora desse formato ninguém lê nem envia.
CREATE OR REPLACE FUNCTION public.pesquisa_arquivo_pode(p_caminho text, p_acao text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN p_caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'
              THEN pesquisa_pode(split_part(p_caminho, '/', 1)::uuid, p_acao) ELSE false END
$$;

REVOKE ALL ON FUNCTION public.pesquisa_tem_cargo(text[], uuid), public.pesquisa_eh_analista(uuid),
  public.pesquisa_pode(uuid, text), public.pesquisa_arquivo_pode(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pesquisa_tem_cargo(text[], uuid), public.pesquisa_eh_analista(uuid),
  public.pesquisa_pode(uuid, text), public.pesquisa_arquivo_pode(text, text) TO authenticated;

-- ── Arquivos ───────────────────────────────────────────────────────────────────
ALTER POLICY pesq_docs_read_auth ON storage.objects
  USING (bucket_id = 'pesquisa-documentos' AND public.pesquisa_arquivo_pode(name, 'ver'));
ALTER POLICY pesq_docs_read_anon ON storage.objects USING (false);
-- A policy de envio era só para quem não tem login, e o portal passou a exigir login: ninguém conseguia enviar.
ALTER POLICY pesq_docs_upload_anon ON storage.objects TO authenticated
  WITH CHECK (bucket_id = 'pesquisa-documentos' AND public.pesquisa_arquivo_pode(name, 'enviar'));

-- ── Tabelas: nada direto, salvo o cadastro interno ─────────────────────────────
REVOKE ALL ON public.pesquisas, public.pesquisa_documentos, public.pesquisa_equipe, public.pesquisa_historico,
  public.pesquisa_relatorios, public.pesquisa_emails, public.pesquisadores FROM anon, authenticated;
GRANT SELECT ON public.pesquisas, public.pesquisa_documentos, public.pesquisa_equipe, public.pesquisa_historico,
  public.pesquisa_relatorios, public.pesquisa_emails, public.pesquisadores TO authenticated;
GRANT INSERT ON public.pesquisas TO authenticated;

-- Cadastro interno ("Nova pesquisa"): equipe da SEMA, sempre no começo do fluxo e sem autorização preenchida.
ALTER POLICY pesquisas_insert ON public.pesquisas TO authenticated WITH CHECK (
  criado_por = auth.uid() AND etapa = 'submetida' AND triagem_resultado = 'pendente' AND NOT inadimplente
  AND pesquisador_conta_id IS NULL AND pesquisador_id IS NULL AND token_publico IS NULL
  AND aap_numero IS NULL AND aap_qr_token IS NULL AND aap_validade IS NULL AND aap_emitida_em IS NULL
  AND aap_assinado_por IS NULL AND aap_assinado_em IS NULL AND aap_emitido_por IS NULL AND aap_pdf_path IS NULL
  AND relatorio_avaliado_em IS NULL AND relatorio_homologado_em IS NULL
  AND sisbio_status IN ('nao_requerido','pendente') AND sisgen_status IN ('nao_requerido','pendente')
  AND (EXISTS (SELECT 1 FROM usuarios u WHERE u.id = auth.uid() AND u.ativo
                AND u.perfil::text IN ('tecnico','gestor','super_admin'))
       OR pesquisa_tem_cargo(ARRAY['gestor_uc','analista_uc','chefe_deuc','chefe_debio','diretor','secretario'])));
ALTER POLICY pesquisas_insert_v2 ON public.pesquisas TO authenticated WITH CHECK (false);
ALTER POLICY pesquisas_update ON public.pesquisas TO authenticated USING (false);
ALTER POLICY pesquisas_update_v2 ON public.pesquisas TO authenticated USING (false);
ALTER POLICY pesq_equipe_insert ON public.pesquisa_equipe TO authenticated WITH CHECK (false);
ALTER POLICY hist_insert ON public.pesquisa_historico TO authenticated WITH CHECK (false);
ALTER POLICY pesq_docs_insert ON public.pesquisa_documentos TO authenticated WITH CHECK (false);
ALTER POLICY rel_insert ON public.pesquisa_relatorios TO authenticated WITH CHECK (false);
ALTER POLICY rel_update ON public.pesquisa_relatorios TO authenticated USING (false);
ALTER POLICY pesq_emails_insert ON public.pesquisa_emails TO authenticated WITH CHECK (false);
ALTER POLICY pesq_emails_update ON public.pesquisa_emails TO authenticated USING (false);

ALTER POLICY pesq_docs_select ON public.pesquisa_documentos TO authenticated USING (pesquisa_pode(pesquisa_id, 'ver'));
ALTER POLICY pesq_equipe_select ON public.pesquisa_equipe TO authenticated USING (pesquisa_pode(pesquisa_id, 'ver'));
ALTER POLICY hist_select ON public.pesquisa_historico TO authenticated USING (pesquisa_pode(pesquisa_id, 'ver'));
ALTER POLICY rel_select ON public.pesquisa_relatorios TO authenticated USING (pesquisa_pode(pesquisa_id, 'ver'));

-- Cadastro do pesquisador: o e-mail é o do login; situação, e-mail e CPF não mudam pela tela.
GRANT INSERT (user_id, nome_completo, cpf, email, rg, telefone, instituicao, titulacao, area_formacao, especialidade, lattes)
  ON public.pesquisadores TO authenticated;
GRANT UPDATE (nome_completo, rg, telefone, instituicao, titulacao, area_formacao, especialidade, lattes, cep, logradouro,
  numero, complemento, bairro, municipio, uf, pais) ON public.pesquisadores TO authenticated;
ALTER POLICY pesquisadores_insert ON public.pesquisadores TO authenticated
  WITH CHECK (user_id = auth.uid() AND lower(email) = lower(auth.jwt() ->> 'email'));

CREATE OR REPLACE FUNCTION public.vincular_pesquisas_por_email()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_conta uuid; v_email text; v_n int;
BEGIN
  -- o e-mail vem do login confirmado, nunca do cadastro, que é digitado
  SELECT pr.id, au.email INTO v_conta, v_email
    FROM pesquisadores pr JOIN auth.users au ON au.id = pr.user_id
   WHERE pr.user_id = auth.uid() AND pr.ativo AND au.email_confirmed_at IS NOT NULL;
  IF v_conta IS NULL THEN RETURN 0; END IF;
  UPDATE pesquisas SET pesquisador_conta_id = v_conta
   WHERE pesquisador_conta_id IS NULL AND lower(pesquisador_email) = lower(v_email);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END $$;

-- ── Portal: equipe e documentos só na própria pesquisa ─────────────────────────
CREATE OR REPLACE FUNCTION public.inserir_equipe_pesquisa_publica(p_token text, p_membros jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_etapa etapa_pesquisa; m jsonb;
BEGIN
  SELECT id, etapa INTO v_id, v_etapa FROM pesquisas WHERE token_publico = p_token;
  IF v_id IS NULL OR NOT pesquisa_pode(v_id, 'enviar') THEN
    RAISE EXCEPTION 'Pesquisa não encontrada na sua conta.';
  END IF;
  IF v_etapa <> 'submetida' THEN
    RAISE EXCEPTION 'A equipe só pode ser informada enquanto o pedido está em conferência.';
  END IF;
  IF jsonb_typeof(p_membros) <> 'array' OR jsonb_array_length(p_membros) > 60 THEN
    RAISE EXCEPTION 'Informe até 60 pessoas na equipe.';
  END IF;
  FOR m IN SELECT value FROM jsonb_array_elements(p_membros) LOOP
    INSERT INTO pesquisa_equipe (pesquisa_id, nome_completo, cpf, rg, data_nascimento, email, telefone,
                                 instituicao, funcao, titulacao, lattes)
    VALUES (v_id, m->>'nome_completo', m->>'cpf', nullif(trim(m->>'rg'), ''),
            nullif(trim(m->>'data_nascimento'), '')::date, m->>'email', nullif(trim(m->>'telefone'), ''),
            nullif(trim(m->>'instituicao'), ''), (m->>'funcao')::funcao_equipe_pesquisa,
            nullif(trim(m->>'titulacao'), ''), nullif(trim(m->>'lattes'), ''));
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.anexar_documento_publico(p_token text, p_tipo tipo_documento_pesquisa, p_nome text,
  p_storage_path text, p_tamanho bigint DEFAULT NULL, p_mime text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_temp AS $$
DECLARE v_pesq pesquisas%ROWTYPE; v_doc uuid; v_tam bigint; v_mime text;
BEGIN
  SELECT * INTO v_pesq FROM pesquisas WHERE token_publico = p_token FOR UPDATE;
  IF NOT FOUND OR NOT pesquisa_pode(v_pesq.id, 'enviar') THEN
    RAISE EXCEPTION 'Pesquisa não encontrada na sua conta. Entre com o seu login de pesquisador.';
  END IF;
  IF p_tipo = 'aap_pdf' THEN RAISE EXCEPTION 'Tipo de documento não permitido pelo portal.'; END IF;
  IF coalesce(split_part(p_storage_path, '/', 1), '') <> v_pesq.id::text THEN
    RAISE EXCEPTION 'O arquivo não pertence a esta pesquisa.';
  END IF;
  -- tamanho e tipo são os do arquivo guardado, não os informados pela tela
  SELECT coalesce((o.metadata->>'size')::bigint, p_tamanho), coalesce(o.metadata->>'mimetype', p_mime)
    INTO v_tam, v_mime FROM storage.objects o
   WHERE o.bucket_id = 'pesquisa-documentos' AND o.name = p_storage_path;
  IF NOT FOUND THEN RAISE EXCEPTION 'O arquivo não chegou ao servidor. Envie de novo.'; END IF;
  IF EXISTS (SELECT 1 FROM pesquisa_documentos WHERE storage_path = p_storage_path)
     OR p_storage_path = v_pesq.aap_pdf_path THEN
    RAISE EXCEPTION 'Este arquivo já foi registrado.';
  END IF;

  INSERT INTO pesquisa_documentos (pesquisa_id, tipo, nome_original, storage_path, tamanho_bytes, mime_type, enviado_por, observacao)
  VALUES (v_pesq.id, p_tipo, left(p_nome, 200), p_storage_path, v_tam, v_mime, 'pesquisador',
          CASE WHEN p_tipo = 'complementar' THEN 'Enviado em atendimento à solicitação de complementação.' END)
  RETURNING id INTO v_doc;

  IF p_tipo = 'complementar' AND v_pesq.complementacao_solicitada THEN
    UPDATE pesquisas SET complementacao_solicitada = false WHERE id = v_pesq.id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, observacao)
    VALUES (v_pesq.id, v_pesq.etapa, v_pesq.etapa, 'Documentação complementar enviada pelo pesquisador via portal.');
  END IF;
  RETURN jsonb_build_object('id', v_doc);
END $$;

-- ── Despachos ──────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.despachar_triagem(p_pesquisa_id uuid, p_resultado resultado_triagem, p_observacao text, p_analista_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE; v_obs text;
BEGIN
  v_obs := _validar_despacho(p_observacao);
  SELECT * INTO p FROM pesquisas WHERE id = p_pesquisa_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa não encontrada.'; END IF;
  IF NOT (_is_super_admin() OR pesquisa_tem_cargo(ARRAY['chefe_deuc','chefe_debio'])
          OR (p.uc_id IS NOT NULL AND pesquisa_tem_cargo(ARRAY['gestor_uc','analista_uc'], p.uc_id))) THEN
    RAISE EXCEPTION 'Sem permissão para realizar triagem desta pesquisa.';
  END IF;
  IF p.etapa NOT IN ('submetida','triagem') THEN RAISE EXCEPTION 'Pesquisa não está na etapa "Submetida".'; END IF;

  IF p_resultado = 'aprovada' THEN
    UPDATE pesquisas SET etapa = 'analise_tecnica', triagem_resultado = 'aprovada', triagem_responsavel = auth.uid(),
      triagem_em = now(), triagem_observacao = v_obs, analista_id = COALESCE(p_analista_id, analista_id)
     WHERE id = p.id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p.id, p.etapa, 'analise_tecnica', auth.uid(), v_obs);
  ELSIF p_resultado = 'exigencia' THEN
    -- 15 dias: prazo do pesquisador para complementar (IN SEMAPI 1/2021, art. 7º). Antes a exigência ficava sem prazo.
    UPDATE pesquisas SET triagem_resultado = 'exigencia', triagem_responsavel = auth.uid(), triagem_em = now(),
      triagem_observacao = v_obs, complementacao_solicitada = true, complementacao_motivo = v_obs,
      complementacao_prazo = current_date + 15
     WHERE id = p.id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p.id, p.etapa, p.etapa, auth.uid(), 'Exigência: ' || v_obs);
  ELSIF p_resultado = 'rejeitada' THEN
    UPDATE pesquisas SET etapa = 'arquivada', triagem_resultado = 'rejeitada', triagem_responsavel = auth.uid(),
      triagem_em = now(), triagem_observacao = v_obs
     WHERE id = p.id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p.id, p.etapa, 'arquivada', auth.uid(), 'Rejeitada: ' || v_obs);
  ELSE
    RAISE EXCEPTION 'Escolha o resultado da triagem.';
  END IF;

  IF p.pesquisador_email IS NOT NULL THEN
    INSERT INTO pesquisa_emails (pesquisa_id, evento, destinatario, assunto)
    VALUES (p.id, 'triagem_' || p_resultado::text, p.pesquisador_email,
      '[SIGUC] ' || coalesce(p.numero_processo, 'Pesquisa') || ' — ' || CASE p_resultado
        WHEN 'aprovada'  THEN 'Pesquisa aceita para análise técnica'
        WHEN 'exigencia' THEN 'Documentação complementar necessária'
        ELSE 'Pesquisa não aceita' END);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.despachar_analise_tecnica(p_pesquisa_id uuid, p_favoravel boolean, p_observacao text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_etapa etapa_pesquisa; v_obs text;
BEGIN
  v_obs := _validar_despacho(p_observacao);
  SELECT etapa INTO v_etapa FROM pesquisas WHERE id = p_pesquisa_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa não encontrada.'; END IF;
  IF NOT (_is_super_admin() OR pesquisa_eh_analista(p_pesquisa_id) OR pesquisa_tem_cargo(ARRAY['chefe_deuc','chefe_debio'])) THEN
    RAISE EXCEPTION 'Sem permissão para emitir análise técnica desta pesquisa.';
  END IF;
  IF v_etapa <> 'analise_tecnica' THEN RAISE EXCEPTION 'Pesquisa não está na etapa "Análise Técnica".'; END IF;
  IF p_favoravel IS NULL THEN RAISE EXCEPTION 'Escolha o resultado do parecer.'; END IF;
  IF p_favoravel THEN
    UPDATE pesquisas SET etapa = 'parecer_juridico' WHERE id = p_pesquisa_id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p_pesquisa_id, 'analise_tecnica', 'parecer_juridico', auth.uid(), v_obs);
  ELSE
    -- Volta para 'submetida', de onde a triagem despacha. Em 'triagem' o processo ficava preso, sem botão nenhum.
    UPDATE pesquisas SET etapa = 'submetida', triagem_resultado = 'pendente' WHERE id = p_pesquisa_id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p_pesquisa_id, 'analise_tecnica', 'submetida', auth.uid(), 'Devolvido para nova triagem: ' || v_obs);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.despachar_parecer_dima(p_pesquisa_id uuid, p_encaminhar boolean, p_observacao text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_etapa etapa_pesquisa; v_numero text; v_obs text;
BEGIN
  v_obs := _validar_despacho(p_observacao);
  IF NOT (_is_super_admin() OR pesquisa_tem_cargo(ARRAY['diretor'])) THEN
    RAISE EXCEPTION 'Apenas o Diretor da DIMA pode emitir o Parecer DIMA.';
  END IF;
  SELECT etapa, numero_processo INTO v_etapa, v_numero FROM pesquisas WHERE id = p_pesquisa_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa não encontrada.'; END IF;
  IF v_etapa <> 'parecer_juridico' THEN RAISE EXCEPTION 'Pesquisa não está na etapa "Parecer DIMA".'; END IF;
  IF p_encaminhar IS NULL THEN RAISE EXCEPTION 'Escolha uma opção.'; END IF;
  IF p_encaminhar THEN
    UPDATE pesquisas SET etapa = 'aap_emissao' WHERE id = p_pesquisa_id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p_pesquisa_id, 'parecer_juridico', 'aap_emissao', auth.uid(), v_obs);
    INSERT INTO pesquisa_emails (pesquisa_id, evento, destinatario, assunto)
    SELECT p_pesquisa_id, 'aviso_secretario', u.email, '[SIGUC] ' || coalesce(v_numero, 'Pesquisa') || ' — Aguarda autorização'
      FROM cargos_atuais ca JOIN usuarios u ON u.id = ca.responsavel_atual_id
     WHERE ca.nivel = 'secretario' LIMIT 1;
  ELSE
    UPDATE pesquisas SET etapa = 'analise_tecnica' WHERE id = p_pesquisa_id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p_pesquisa_id, 'parecer_juridico', 'analise_tecnica', auth.uid(), 'Diligência DIMA: ' || v_obs);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.despachar_autorizacao_secretario(p_pesquisa_id uuid, p_autorizado boolean, p_observacao text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_etapa etapa_pesquisa; v_email text; v_numero text; v_obs text;
BEGIN
  v_obs := _validar_despacho(p_observacao);
  IF NOT (_is_super_admin() OR pesquisa_tem_cargo(ARRAY['secretario'])) THEN
    RAISE EXCEPTION 'Apenas o Secretário de Estado pode autorizar a pesquisa.';
  END IF;
  SELECT etapa, pesquisador_email, numero_processo INTO v_etapa, v_email, v_numero
    FROM pesquisas WHERE id = p_pesquisa_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa não encontrada.'; END IF;
  IF v_etapa <> 'aap_emissao' THEN RAISE EXCEPTION 'Pesquisa não está aguardando autorização do Secretário.'; END IF;
  IF p_autorizado IS NULL THEN RAISE EXCEPTION 'Escolha uma opção.'; END IF;
  IF p_autorizado THEN
    UPDATE pesquisas SET etapa = 'aap_assinatura', aap_assinado_por = auth.uid(), aap_assinado_em = now() WHERE id = p_pesquisa_id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p_pesquisa_id, 'aap_emissao', 'aap_assinatura', auth.uid(), v_obs);
  ELSE
    UPDATE pesquisas SET etapa = 'arquivada' WHERE id = p_pesquisa_id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p_pesquisa_id, 'aap_emissao', 'arquivada', auth.uid(), 'Negado: ' || v_obs);
    IF v_email IS NOT NULL THEN
      INSERT INTO pesquisa_emails (pesquisa_id, evento, destinatario, assunto)
      VALUES (p_pesquisa_id, 'autorizacao_negada', v_email, '[SIGUC] ' || coalesce(v_numero, 'Pesquisa') || ' — Pesquisa não autorizada');
    END IF;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.despachar_emissao_aap(p_pesquisa_id uuid, p_validade_dias integer DEFAULT 365, p_condicionantes text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_temp AS $$
DECLARE p pesquisas%ROWTYPE; v_num text; v_token text; v_cond text := nullif(trim(p_condicionantes), '');
BEGIN
  IF NOT (_is_super_admin() OR pesquisa_tem_cargo(ARRAY['chefe_deuc','chefe_debio'])) THEN
    RAISE EXCEPTION 'Apenas o Chefe do DEUC pode emitir a AAP.';
  END IF;
  SELECT * INTO p FROM pesquisas WHERE id = p_pesquisa_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa não encontrada.'; END IF;
  IF p.etapa <> 'aap_assinatura' OR p.aap_assinado_por IS NULL THEN
    RAISE EXCEPTION 'Pesquisa não está na etapa de Emissão da AAP.';
  END IF;
  IF p_validade_dias IS NULL OR p_validade_dias NOT BETWEEN 1 AND 1825 THEN
    RAISE EXCEPTION 'A validade deve ficar entre 1 dia e 5 anos.';
  END IF;
  v_num   := format('AAP/SEMA-AC/%s/%s', to_char(now(), 'YYYY'), lpad(nextval('seq_pesquisa_processo')::text, 4, '0'));
  v_token := translate(encode(gen_random_bytes(18), 'base64'), '+/=', 'AB');
  UPDATE pesquisas SET etapa = 'aap_publicada', aap_numero = v_num, aap_emitida_em = now(),
    aap_validade = current_date + p_validade_dias, aap_qr_token = v_token, aap_emitido_por = auth.uid(),
    aap_condicionantes = v_cond   -- antes ia só para o histórico, e o PDF saía com o texto padrão
   WHERE id = p.id;
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
  VALUES (p.id, 'aap_assinatura', 'aap_publicada', auth.uid(),
          'AAP emitida: ' || v_num || coalesce(' | Condicionantes: ' || v_cond, ''));
  IF p.pesquisador_email IS NOT NULL THEN
    INSERT INTO pesquisa_emails (pesquisa_id, evento, destinatario, assunto)
    VALUES (p.id, 'aap_emitida', p.pesquisador_email, '[SIGUC] AAP emitida — ' || v_num);
  END IF;
  RETURN jsonb_build_object('aap_numero', v_num, 'aap_qr_token', v_token);
END $$;

CREATE OR REPLACE FUNCTION public.despachar_entrega_aap(p_pesquisa_id uuid, p_data_inicio_real date DEFAULT NULL, p_observacao text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_etapa etapa_pesquisa; v_uc uuid; v_obs text;
BEGIN
  v_obs := _validar_despacho(p_observacao);
  SELECT etapa, uc_id INTO v_etapa, v_uc FROM pesquisas WHERE id = p_pesquisa_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa não encontrada.'; END IF;
  IF NOT (_is_super_admin() OR pesquisa_tem_cargo(ARRAY['chefe_deuc','chefe_debio'])
          OR (v_uc IS NOT NULL AND pesquisa_tem_cargo(ARRAY['gestor_uc','analista_uc'], v_uc))) THEN
    RAISE EXCEPTION 'Sem permissão para registrar entrega da AAP.';
  END IF;
  IF v_etapa <> 'aap_publicada' THEN RAISE EXCEPTION 'Pesquisa não está na etapa "AAP Publicada".'; END IF;
  UPDATE pesquisas SET etapa = 'em_campo', data_inicio_real = COALESCE(p_data_inicio_real, data_inicio_real) WHERE id = p_pesquisa_id;
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
  VALUES (p_pesquisa_id, 'aap_publicada', 'em_campo', auth.uid(), v_obs);
END $$;

CREATE OR REPLACE FUNCTION public.despachar_fase_simples(p_pesquisa_id uuid, p_nova_etapa etapa_pesquisa, p_observacao text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_etapa etapa_pesquisa; v_uc uuid; v_obs text;
BEGIN
  v_obs := _validar_despacho(p_observacao);
  SELECT etapa, uc_id INTO v_etapa, v_uc FROM pesquisas WHERE id = p_pesquisa_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa não encontrada.'; END IF;
  IF NOT (_is_super_admin() OR pesquisa_eh_analista(p_pesquisa_id) OR pesquisa_tem_cargo(ARRAY['chefe_deuc','chefe_debio','diretor'])
          OR (v_uc IS NOT NULL AND pesquisa_tem_cargo(ARRAY['gestor_uc','analista_uc'], v_uc))) THEN
    RAISE EXCEPTION 'Sem permissão para avançar esta etapa.';
  END IF;
  -- só estes três passos; antes aceitava pular para qualquer etapa, inclusive a da autorização
  IF (v_etapa::text || '>' || coalesce(p_nova_etapa::text, '')) NOT IN
     ('em_campo>relatorio_parcial', 'relatorio_parcial>relatorio_final', 'relatorio_final>analise_relatorio') THEN
    RAISE EXCEPTION 'Esta mudança de etapa não é permitida aqui.';
  END IF;
  UPDATE pesquisas SET etapa = p_nova_etapa WHERE id = p_pesquisa_id;
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
  VALUES (p_pesquisa_id, v_etapa, p_nova_etapa, auth.uid(), v_obs);
END $$;

CREATE OR REPLACE FUNCTION public.despachar_avaliar_relatorio(p_pesquisa_id uuid, p_aprovado boolean, p_observacao text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_etapa etapa_pesquisa; v_email text; v_numero text; v_obs text;
BEGIN
  v_obs := _validar_despacho(p_observacao);
  SELECT etapa, pesquisador_email, numero_processo INTO v_etapa, v_email, v_numero FROM pesquisas WHERE id = p_pesquisa_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa não encontrada.'; END IF;
  IF NOT (_is_super_admin() OR pesquisa_eh_analista(p_pesquisa_id) OR pesquisa_tem_cargo(ARRAY['chefe_deuc','chefe_debio'])) THEN
    RAISE EXCEPTION 'Sem permissão para avaliar relatório desta pesquisa.';
  END IF;
  IF v_etapa <> 'analise_relatorio' THEN RAISE EXCEPTION 'Pesquisa não está na etapa de Avaliação de Relatórios.'; END IF;
  IF p_aprovado IS NULL THEN RAISE EXCEPTION 'Escolha o resultado da avaliação.'; END IF;
  IF p_aprovado THEN
    UPDATE pesquisas SET relatorio_avaliado_em = now(), relatorio_avaliado_por = auth.uid() WHERE id = p_pesquisa_id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p_pesquisa_id, 'analise_relatorio', 'analise_relatorio', auth.uid(), 'Avaliação aprovada. Aguarda homologação. ' || v_obs);
  ELSE
    UPDATE pesquisas SET etapa = 'relatorio_final', relatorio_avaliado_em = NULL, relatorio_avaliado_por = NULL WHERE id = p_pesquisa_id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p_pesquisa_id, 'analise_relatorio', 'relatorio_final', auth.uid(), 'Exigência: ' || v_obs);
    IF v_email IS NOT NULL THEN
      INSERT INTO pesquisa_emails (pesquisa_id, evento, destinatario, assunto)
      VALUES (p_pesquisa_id, 'relatorio_exigencia', v_email, '[SIGUC] ' || coalesce(v_numero, 'Pesquisa') || ' — Complementação do relatório necessária');
    END IF;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.despachar_homologar_relatorio(p_pesquisa_id uuid, p_aprovado boolean, p_observacao text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_etapa etapa_pesquisa; v_avaliado timestamptz; v_email text; v_numero text; v_obs text;
BEGIN
  v_obs := _validar_despacho(p_observacao);
  IF NOT (_is_super_admin() OR pesquisa_tem_cargo(ARRAY['chefe_deuc','chefe_debio'])) THEN
    RAISE EXCEPTION 'Apenas o Chefe do DEUC pode homologar a avaliação de relatórios.';
  END IF;
  SELECT etapa, relatorio_avaliado_em, pesquisador_email, numero_processo INTO v_etapa, v_avaliado, v_email, v_numero
    FROM pesquisas WHERE id = p_pesquisa_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa não encontrada.'; END IF;
  IF v_etapa <> 'analise_relatorio' THEN RAISE EXCEPTION 'Pesquisa não está na etapa de Avaliação de Relatórios.'; END IF;
  IF v_avaliado IS NULL THEN RAISE EXCEPTION 'O analista ainda não avaliou o relatório.'; END IF;
  IF p_aprovado IS NULL THEN RAISE EXCEPTION 'Escolha uma opção.'; END IF;
  IF p_aprovado THEN
    UPDATE pesquisas SET etapa = 'encerrada', relatorio_homologado_em = now(), relatorio_homologado_por = auth.uid() WHERE id = p_pesquisa_id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p_pesquisa_id, 'analise_relatorio', 'encerrada', auth.uid(), 'Homologado: ' || v_obs);
  ELSE
    UPDATE pesquisas SET etapa = 'relatorio_final', relatorio_avaliado_em = NULL, relatorio_avaliado_por = NULL WHERE id = p_pesquisa_id;
    INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
    VALUES (p_pesquisa_id, 'analise_relatorio', 'relatorio_final', auth.uid(), 'Não homologado: ' || v_obs);
    IF v_email IS NOT NULL THEN
      INSERT INTO pesquisa_emails (pesquisa_id, evento, destinatario, assunto)
      VALUES (p_pesquisa_id, 'relatorio_exigencia', v_email, '[SIGUC] ' || coalesce(v_numero, 'Pesquisa') || ' — Complementação do relatório necessária');
    END IF;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.despachar_encerramento(p_pesquisa_id uuid, p_data_fim_real date DEFAULT NULL, p_observacao text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_etapa etapa_pesquisa; v_email text; v_numero text; v_obs text;
BEGIN
  v_obs := _validar_despacho(p_observacao);
  IF NOT (_is_super_admin() OR pesquisa_tem_cargo(ARRAY['chefe_deuc','chefe_debio'])) THEN
    RAISE EXCEPTION 'Apenas o Chefe do DEUC pode encerrar o processo.';
  END IF;
  SELECT etapa, pesquisador_email, numero_processo INTO v_etapa, v_email, v_numero FROM pesquisas WHERE id = p_pesquisa_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa não encontrada.'; END IF;
  IF v_etapa <> 'encerrada' THEN RAISE EXCEPTION 'Pesquisa não está na etapa "Encerrada".'; END IF;
  UPDATE pesquisas SET etapa = 'arquivada', data_fim_real = COALESCE(p_data_fim_real, data_fim_real, current_date) WHERE id = p_pesquisa_id;
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
  VALUES (p_pesquisa_id, 'encerrada', 'arquivada', auth.uid(), v_obs);
  IF v_email IS NOT NULL THEN
    INSERT INTO pesquisa_emails (pesquisa_id, evento, destinatario, assunto)
    VALUES (p_pesquisa_id, 'encerrada', v_email, '[SIGUC] ' || coalesce(v_numero, 'Pesquisa') || ' — Pesquisa encerrada');
  END IF;
END $$;

-- ── Funções antigas que nenhuma tela usa e rotina do servidor: fora do alcance do cliente ──
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
            AND p.proname IN ('submeter_pesquisa_publica','avancar_etapa_pesquisa','verificar_aap_publica','verificar_prazos_pesquisa') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
            AND p.proname IN ('anexar_documento_publico','inserir_equipe_pesquisa_publica','vincular_pesquisas_por_email',
              'despachar_triagem','despachar_analise_tecnica','despachar_parecer_dima','despachar_autorizacao_secretario',
              'despachar_emissao_aap','despachar_entrega_aap','despachar_fase_simples','despachar_avaliar_relatorio',
              'despachar_homologar_relatorio','despachar_encerramento') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
