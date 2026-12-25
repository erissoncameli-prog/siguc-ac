-- Gestão de Pesquisa: quem vê, envia e despacha (migration 396). Produção, transação desfeita no fim
-- (termina sempre com erro: "OK ..." = passou).
DO $$
DECLARE v_brig uuid; v_adm uuid; v_chefe uuid; v_p uuid; v_outra uuid; v_conta uuid; v_tok text; v_email text; f text; n int; j jsonb; v_ok int := 0;
BEGIN
  SELECT u.id, au.email INTO v_brig, v_email FROM usuarios u JOIN auth.users au ON au.id = u.id
   WHERE u.ativo AND u.perfil = 'brigadista' AND au.email_confirmed_at IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM cargos_atuais c WHERE c.responsavel_atual_id = u.id)
     AND NOT EXISTS (SELECT 1 FROM pesquisadores r WHERE r.user_id = u.id) LIMIT 1;
  SELECT u.id INTO v_adm FROM usuarios u WHERE u.ativo AND u.perfil = 'super_admin' LIMIT 1;
  SELECT c.responsavel_atual_id INTO v_chefe FROM cargos_atuais c JOIN usuarios u ON u.id = c.responsavel_atual_id
   WHERE c.nivel = 'chefe_deuc' AND u.ativo AND u.perfil <> 'super_admin' LIMIT 1;
  SELECT pesquisa_id INTO v_outra FROM pesquisa_documentos LIMIT 1;

  -- 1. o pesquisador comum cria a própria conta e envia o pedido
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_brig, 'role', 'authenticated', 'email', v_email)::text, true);
  PERFORM set_config('role', 'authenticated', true);
  BEGIN INSERT INTO pesquisadores (user_id, nome_completo, email) VALUES (v_brig, 'Teste', 'outra@pessoa.invalid'); RAISE EXCEPTION 'falhou 1a';
  EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  INSERT INTO pesquisadores (user_id, nome_completo, email) VALUES (v_brig, 'Teste', v_email) RETURNING id INTO v_conta;
  UPDATE pesquisadores SET telefone = '68 0000-0000' WHERE user_id = v_brig;
  j := submeter_pesquisa_autenticada('Teste de acesso', 'Resumo', 'fauna');
  v_p := (j->>'id')::uuid; v_tok := j->>'token_publico'; v_ok := v_ok + 1;

  -- 2. não muda a própria pesquisa, não forja histórico nem equipe, não cria pesquisa pronta
  FOREACH f IN ARRAY ARRAY[
    format('UPDATE pesquisas SET etapa = ''em_campo'', aap_numero = ''X'', aap_qr_token = ''falso'' WHERE id = %L', v_p),
    format('UPDATE pesquisas SET inadimplente = false WHERE id = %L', v_p),
    format('INSERT INTO pesquisa_historico (pesquisa_id, etapa_nova) VALUES (%L, ''encerrada'')', v_p),
    format('INSERT INTO pesquisa_equipe (pesquisa_id, nome_completo, cpf, email, funcao) VALUES (%L, ''a'', ''b'', ''c'', ''bolsista'')', v_outra),
    format('INSERT INTO pesquisa_documentos (pesquisa_id, tipo, nome_original, storage_path, enviado_por) VALUES (%L, ''outro'', ''a'', ''b'', ''c'')', v_p),
    format('INSERT INTO pesquisas (titulo, resumo, tipo, criado_por) VALUES (''a'', ''b'', ''fauna'', %L)', v_brig),
    format('UPDATE pesquisadores SET ativo = true, email = ''x@y.z'' WHERE user_id = %L', v_brig)] LOOP
    BEGIN EXECUTE f; RAISE EXCEPTION 'falhou 2: %', f;
    EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  END LOOP;

  -- 3. documentos: envia e lê só na própria pesquisa
  INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ('pesquisa-documentos', v_p || '/proposta_1.pdf', '{"size": 123, "mimetype": "application/pdf"}');
  BEGIN INSERT INTO storage.objects (bucket_id, name) VALUES ('pesquisa-documentos', v_outra || '/x.pdf'); RAISE EXCEPTION 'falhou 3a';
  EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'pesquisa-documentos';
  IF n <> 1 THEN RAISE EXCEPTION 'falhou 3b: ve % arquivos', n; END IF;
  PERFORM anexar_documento_publico(v_tok, 'proposta', 'projeto.pdf', v_p || '/proposta_1.pdf', 999999, 'text/plain');
  SELECT count(*) INTO n FROM pesquisa_documentos WHERE pesquisa_id = v_p AND tamanho_bytes = 123 AND mime_type = 'application/pdf';
  IF n <> 1 THEN RAISE EXCEPTION 'falhou 3c'; END IF;
  FOREACH f IN ARRAY ARRAY[v_p || '/proposta_1.pdf', v_p || '/nao_existe.pdf', v_outra || '/proposta.pdf'] LOOP
    BEGIN PERFORM anexar_documento_publico(v_tok, 'outro', 'a', f); RAISE EXCEPTION 'falhou 3d %', f;
    EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; v_ok := v_ok + 1; END;
  END LOOP;
  PERFORM inserir_equipe_pesquisa_publica(v_tok, '[{"nome_completo":"A","cpf":"1","email":"a@a","funcao":"bolsista"}]');
  SELECT count(*) INTO n FROM pesquisa_equipe WHERE pesquisa_id = v_p;
  IF n <> 1 THEN RAISE EXCEPTION 'falhou 3e'; END IF;

  -- 4. quem não tem cargo não despacha nada (antes passava por todos)
  FOREACH f IN ARRAY ARRAY['triagem(%L,''aprovada'',''texto de conferencia'')', 'analise_tecnica(%L,true,''texto de conferencia'')',
    'parecer_dima(%L,true,''texto de conferencia'')', 'autorizacao_secretario(%L,true,''texto de conferencia'')', 'emissao_aap(%L,365,null)',
    'entrega_aap(%L,null,''texto de conferencia'')', 'fase_simples(%L,''aap_publicada'',''texto de conferencia'')',
    'avaliar_relatorio(%L,true,''texto de conferencia'')', 'homologar_relatorio(%L,true,''texto de conferencia'')', 'encerramento(%L,null,''texto de conferencia'')'] LOOP
    BEGIN EXECUTE format('SELECT despachar_' || f, v_p); RAISE EXCEPTION 'falhou 4: %', f;
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM !~ '^(Sem permissão|Apenas o)' THEN RAISE EXCEPTION 'falhou 4: % => %', f, SQLERRM; END IF; v_ok := v_ok + 1; END;
  END LOOP;
  BEGIN PERFORM avancar_etapa_pesquisa(v_p, 'em_campo'); RAISE EXCEPTION 'falhou 4b';
  EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;

  -- 5. sem login: nada
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  PERFORM set_config('role', 'anon', true);
  BEGIN PERFORM 1 FROM pesquisas; RAISE EXCEPTION 'falhou 5a'; EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  BEGIN INSERT INTO pesquisa_historico (pesquisa_id, etapa_nova) VALUES (v_p, 'encerrada'); RAISE EXCEPTION 'falhou 5b';
  EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  IF buscar_pesquisa_por_token(v_tok) IS NULL THEN RAISE EXCEPTION 'falhou 5c'; END IF;

  -- 6. quem tem cargo segue trabalhando: a chefia faz a triagem; exigência ganha prazo; devolução não prende o processo
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  PERFORM despachar_triagem(v_p, 'exigencia', 'falta o seguro de vida');
  SELECT count(*) INTO n FROM pesquisas WHERE id = v_p AND complementacao_prazo = current_date + 15;
  IF n <> 1 THEN RAISE EXCEPTION 'falhou 6a'; END IF;
  PERFORM despachar_triagem(v_p, 'aprovada', 'documentos conferidos');
  PERFORM despachar_analise_tecnica(v_p, false, 'faltou a metodologia');
  PERFORM despachar_triagem(v_p, 'aprovada', 'segunda conferência');
  PERFORM despachar_analise_tecnica(v_p, true, 'parecer favorável');
  BEGIN PERFORM despachar_parecer_dima(v_p, true, 'chefe não é diretor'); RAISE EXCEPTION 'falhou 6b';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; v_ok := v_ok + 1; END;

  -- 7. super_admin leva até a emissão; condicionantes ficam gravadas; não dá para pular etapa
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);
  PERFORM despachar_parecer_dima(v_p, true, 'encaminhado para autorização');
  PERFORM despachar_autorizacao_secretario(v_p, true, 'autorizado conforme parecer');
  j := despachar_emissao_aap(v_p, 365, 'Não coletar em época de reprodução');
  SELECT count(*) INTO n FROM pesquisas WHERE id = v_p AND aap_condicionantes LIKE 'Não coletar%';
  IF n <> 1 THEN RAISE EXCEPTION 'falhou 7a'; END IF;
  IF buscar_aap_por_token(j->>'aap_qr_token')->>'status_validade' <> 'valida' THEN RAISE EXCEPTION 'falhou 7b'; END IF;
  PERFORM despachar_entrega_aap(v_p, NULL, 'entregue ao pesquisador');
  BEGIN PERFORM despachar_fase_simples(v_p, 'encerrada', 'tentando pular etapa'); RAISE EXCEPTION 'falhou 7c';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; v_ok := v_ok + 1; END;
  PERFORM despachar_fase_simples(v_p, 'relatorio_parcial', 'em campo desde ontem');
  INSERT INTO pesquisas (titulo, resumo, tipo, criado_por) VALUES ('a', 'b', 'fauna', v_adm);

  RAISE EXCEPTION 'OK (% recusas conferidas, nada gravado)', v_ok;
END $$;
