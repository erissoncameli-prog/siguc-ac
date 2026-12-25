-- 400c: envio, rotina diária e leituras da tela (continua a 400).
-- ── 10. Envio pelo portal ──────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_submeter(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE r jsonb;
BEGIN
  IF EXISTS (SELECT 1 FROM pesquisas q JOIN pesquisadores c ON c.id = q.pesquisador_conta_id WHERE c.user_id = auth.uid() AND q.inadimplente AND q.etapa NOT IN ('encerrada','arquivada')) THEN
    RAISE EXCEPTION 'pesquisa: há relatório vencido em outra pesquisa sua. Entregue-o antes de pedir uma nova (art. 11, § 1º).'; END IF;
  PERFORM _pesq_texto(p->>'titulo', 10, 'o título'); PERFORM _pesq_texto(p->>'resumo', 50, 'o resumo');
  IF nullif(p->>'uc_id', '') IS NULL THEN RAISE EXCEPTION 'pesquisa: escolha a UC.'; END IF;
  IF nullif(p->>'inicio', '') IS NULL OR nullif(p->>'fim', '') IS NULL OR (p->>'fim')::date < (p->>'inicio')::date THEN RAISE EXCEPTION 'pesquisa: confira as datas de início e fim.'; END IF;
  r := submeter_pesquisa_autenticada(p->>'titulo', p->>'resumo', (p->>'tipo')::tipo_pesquisa, (p->>'uc_id')::uuid, (p->>'inicio')::date, (p->>'fim')::date,
    nullif(p->>'area_ha', '')::numeric, p->>'sisbio', p->>'sisgen', coalesce((p->>'coleta')::boolean, false), coalesce((p->>'humanos')::boolean, false));
  UPDATE pesquisas SET envolve_animais = coalesce((p->>'animais')::boolean, false), usa_imagem = coalesce((p->>'imagem')::boolean, false),
    area_particular = coalesce((p->>'area_particular')::boolean, false), exploracao_comercial = coalesce((p->>'comercial')::boolean, false) WHERE id = (r->>'id')::uuid;
  RETURN r;
END $$;

-- Todo pedido novo (portal ou cadastro interno) nasce com prazo e avisa quem confere.
CREATE OR REPLACE FUNCTION _pesq_ao_nascer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.etapa = 'submetida' AND NEW.prazo_etapa IS NULL THEN
    UPDATE pesquisas SET prazo_etapa = _pesq_prazo('analise') WHERE id = NEW.id;
    PERFORM _pesq_passar_vez(NEW.id);
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER trg_pesq_ao_nascer AFTER INSERT ON pesquisas FOR EACH ROW EXECUTE FUNCTION _pesq_ao_nascer();

CREATE OR REPLACE FUNCTION bloquear_avanco_inadimplente() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.inadimplente AND NEW.inadimplente AND NEW.etapa IS DISTINCT FROM OLD.etapa AND NEW.etapa NOT IN ('relatorios','encerrada','arquivada') THEN
    RAISE EXCEPTION 'pesquisa: há relatório vencido. Regularize antes de avançar.'; END IF;
  RETURN NEW;
END $$;

-- ── 11. Rotina diária: avisa 5 dias antes e no vencimento; relatório vencido vira inadimplência ─────
CREATE OR REPLACE FUNCTION verificar_prazos_pesquisa() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v record; n int := 0; m int := 0; v_faixa text; v_prazo date;
BEGIN
  FOR r IN SELECT * FROM pesquisas WHERE etapa IN ('submetida','pareceres','decisao','manifestacao','termos') LOOP
    v_prazo := CASE WHEN r.complementacao_solicitada THEN r.complementacao_prazo ELSE r.prazo_etapa END;
    CONTINUE WHEN v_prazo IS NULL OR v_prazo > current_date + 5;
    v_faixa := CASE WHEN v_prazo < current_date THEN 'vencido' ELSE 'vence' END;
    IF r.complementacao_solicitada OR r.etapa = 'manifestacao' OR NOT EXISTS (SELECT 1 FROM _pesq_vez(r.id)) THEN
      IF v_faixa = 'vencido' THEN PERFORM _pesq_avisar(r.id, coalesce(r.analista_id, _pesq_titular('DEUC')), 'pesquisa_prazo', 'O pesquisador não respondeu no prazo', 'prazo:pesq:' || v_prazo, v_prazo); n := n + 1; END IF;
    ELSE
      FOR v IN SELECT * FROM _pesq_vez(r.id) LOOP
        PERFORM _pesq_avisar(r.id, v.usuario_id, 'pesquisa_prazo', CASE v_faixa WHEN 'vencido' THEN 'Prazo vencido: ' ELSE 'Prazo perto do fim: ' END || lower(v.tarefa), 'prazo:' || v_faixa || ':' || v_prazo, v_prazo); n := n + 1;
      END LOOP;
    END IF;
  END LOOP;
  FOR r IN SELECT rel.*, p.analista_id, p.inadimplente, p.etapa FROM pesquisa_relatorios rel JOIN pesquisas p ON p.id = rel.pesquisa_id
            WHERE rel.status IN ('pendente','exigencia') AND p.etapa IN ('em_campo','relatorios') AND rel.prazo <= current_date + 5 LOOP
    IF r.prazo < current_date THEN
      PERFORM _pesq_avisar(r.pesquisa_id, coalesce(r.analista_id, _pesq_titular('DEUC')), 'pesquisa_prazo', 'Relatório vencido: avalie suspender a autorização', 'rel:' || r.id || ':' || r.prazo, r.prazo);
      UPDATE pesquisas SET inadimplente = true, inadimplencia_em = now(), inadimplencia_motivo = 'Relatório vencido em ' || to_char(r.prazo, 'DD/MM/YYYY') WHERE id = r.pesquisa_id AND NOT inadimplente;
      IF FOUND THEN m := m + 1; INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, observacao) VALUES (r.pesquisa_id, r.etapa, r.etapa, 'Relatório vencido em ' || to_char(r.prazo, 'DD/MM/YYYY') || '.'); END IF;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pesquisa_emails e WHERE e.pesquisa_id = r.pesquisa_id AND e.evento = 'relatorio_solicitado' AND e.criado_em > now() - interval '15 days') THEN
      PERFORM _pesq_email(r.pesquisa_id, 'relatorio_solicitado', 'Relatório com prazo em ' || to_char(r.prazo, 'DD/MM/YYYY')); END IF;
  END LOOP;
  RETURN jsonb_build_object('avisos', n, 'inadimplentes', m, 'executado_em', now());
END $$;

-- ── 12. Leituras da tela ───────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_painel() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(x ORDER BY (x->>'prazo') NULLS LAST, x->>'criado_em'), '[]') FROM (
    SELECT jsonb_build_object('id', p.id, 'numero', p.numero_processo, 'titulo', p.titulo, 'tipo', p.tipo, 'etapa', p.etapa, 'resultado', p.resultado,
      'uc_id', p.uc_id, 'uc', uc.nome, 'pesquisador', p.pesquisador_nome, 'instituicao', p.pesquisador_instituicao, 'criado_em', p.criado_em,
      'etapa_desde', p.etapa_desde, 'aap_numero', p.aap_numero, 'aap_validade', p.aap_validade, 'suspensa', p.suspensa_em IS NOT NULL, 'inadimplente', p.inadimplente,
      'com_pesquisador', p.complementacao_solicitada OR p.etapa = 'manifestacao', 'sei', p.sei_processo, 'rodada', p.rodada,
      'prazo', CASE WHEN p.complementacao_solicitada THEN p.complementacao_prazo WHEN p.etapa IN ('em_campo','relatorios') THEN
         (SELECT min(r.prazo) FROM pesquisa_relatorios r WHERE r.pesquisa_id = p.id AND r.status IN ('pendente','exigencia')) ELSE p.prazo_etapa END,
      'vez', (SELECT jsonb_agg(jsonb_build_object('nome', u.nome_completo, 'tarefa', v.tarefa, 'eu', u.id = auth.uid())) FROM _pesq_vez(p.id) v JOIN usuarios u ON u.id = v.usuario_id)) AS x
      FROM pesquisas p LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id
     WHERE EXISTS (SELECT 1 FROM usuarios u WHERE u.id = auth.uid() AND u.ativo) AND NOT _pesq_eh_dono(auth.uid(), p.id) AND pesquisa_pode(p.id, 'ver')) s
$$;

CREATE OR REPLACE FUNCTION pesq_detalhe(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE; v_dono boolean; v_pessoal boolean; v_dois boolean; v_u uuid := auth.uid();
BEGIN
  SELECT * INTO p FROM pesquisas WHERE id = p_id;
  IF NOT FOUND OR NOT coalesce(pesquisa_pode(p_id, 'ver'), false) THEN RETURN NULL; END IF;
  v_dono := _pesq_eh_dono(v_u, p_id); v_pessoal := pesquisa_pode(p_id, 'pessoal');
  SELECT count(*) = 2 INTO v_dois FROM pesquisa_pareceres r WHERE r.pesquisa_id = p_id AND r.rodada = p.rodada AND NOT r.superado;
  RETURN jsonb_build_object(
    'pesquisa', to_jsonb(p) - ARRAY['token_publico','aap_qr_token','sisbio_dados','sisgen_dados']
      || CASE WHEN v_pessoal THEN '{}'::jsonb ELSE jsonb_build_object('pesquisador_cpf', NULL, 'pesquisador_rg', NULL, 'pesquisador_telefone', NULL) END,
    'uc', (SELECT jsonb_build_object('id', uc.id, 'nome', uc.nome) FROM unidades_conservacao uc WHERE uc.id = p.uc_id),
    'eh_pesquisador', v_dono, 've_pessoal', v_pessoal,
    'conferente', (SELECT nome_completo FROM usuarios WHERE id = p.analista_id),
    'pareceristas', jsonb_build_object('uc', (SELECT nome_completo FROM usuarios WHERE id = _pesq_parecerista(p_id, 'uc')), 'biodiversidade', (SELECT nome_completo FROM usuarios WHERE id = _pesq_parecerista(p_id, 'biodiversidade'))),
    'vez', (SELECT jsonb_agg(jsonb_build_object('nome', u.nome_completo, 'tarefa', v.tarefa, 'eu', u.id = v_u)) FROM _pesq_vez(p_id) v JOIN usuarios u ON u.id = v.usuario_id),
    'posso', CASE WHEN v_dono THEN '{}'::jsonb ELSE (SELECT jsonb_object_agg(k, coalesce(_pesq_papel(v_u, p_id, k), false)) FROM unnest(ARRAY['conferir','parecer_uc','parecer_bio','decidir','designar_uc','designar_bio','emitir','suspender']) k) END,
    'exigidos', (SELECT jsonb_agg(to_jsonb(e) || jsonb_build_object('ajuda', t.ajuda, 'base', t.base, 'multiplo', t.multiplo) ORDER BY t.ordem) FROM _pesq_exigidos(p_id, CASE WHEN p.etapa = 'termos' THEN 'termos' ELSE 'pedido' END) e JOIN pesquisa_doc_tipos t ON t.tipo = e.tipo),
    'documentos', (SELECT jsonb_agg(jsonb_build_object('id', d.id, 'tipo', d.tipo, 'tipo_nome', t.nome, 'nivel', t.nivel, 'nome', d.nome_original, 'versao', d.versao, 'situacao', d.situacao, 'motivo', d.motivo,
        'tamanho', d.tamanho_bytes, 'criado_em', d.criado_em, 'enviado_por', d.enviado_por, 'sha256', d.sha256, 'avaliado_em', d.avaliado_em, 'avaliado_por', a.nome_completo,
        'caminho', CASE WHEN v_pessoal OR t.nivel <> 'pessoal' THEN d.storage_path END) ORDER BY t.ordem, d.criado_em DESC)
      FROM pesquisa_documentos d LEFT JOIN pesquisa_doc_tipos t ON t.tipo = d.tipo LEFT JOIN usuarios a ON a.id = d.avaliado_por WHERE d.pesquisa_id = p_id),
    'equipe', (SELECT jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome_completo, 'funcao', e.funcao, 'instituicao', e.instituicao, 'lattes', e.lattes,
        'cpf', CASE WHEN v_pessoal THEN e.cpf END, 'email', CASE WHEN v_pessoal THEN e.email END) ORDER BY e.criado_em) FROM pesquisa_equipe e WHERE e.pesquisa_id = p_id),
    -- um parecerista não vê o do outro antes de os dois concluírem; o pesquisador só depois da decisão
    'pareceres', (SELECT jsonb_agg(jsonb_build_object('setor', r.setor, 'rodada', r.rodada, 'superado', r.superado, 'criado_em', r.criado_em, 'sha256', r.sha256) || CASE
        WHEN (v_dono AND EXISTS (SELECT 1 FROM pesquisa_decisoes x WHERE x.pesquisa_id = p_id AND x.rodada = r.rodada)) OR (NOT v_dono AND (r.rodada < p.rodada OR v_dois OR r.autor_id = v_u))
        THEN jsonb_build_object('aberto', true, 'conclusao', r.conclusao, 'criterios', r.criterios, 'texto', r.texto, 'condicionantes', r.condicionantes, 'autor', (SELECT nome_completo FROM usuarios WHERE id = r.autor_id))
        ELSE jsonb_build_object('aberto', false) END ORDER BY r.rodada, r.criado_em) FROM pesquisa_pareceres r WHERE r.pesquisa_id = p_id),
    'decisoes', (SELECT jsonb_agg(jsonb_build_object('rodada', d.rodada, 'autorizada', d.autorizada, 'texto', d.texto, 'condicionantes', d.condicionantes, 'validade', d.validade, 'criado_em', d.criado_em, 'sha256', d.sha256,
        'autor', (SELECT nome_completo FROM usuarios WHERE id = d.autor_id)) ORDER BY d.rodada) FROM pesquisa_decisoes d WHERE d.pesquisa_id = p_id),
    'relatorios', (SELECT jsonb_agg(jsonb_build_object('id', r.id, 'tipo', r.tipo, 'status', r.status, 'prazo', r.prazo, 'periodo', r.periodo_ref, 'entregue_em', r.entregue_em, 'observacoes', r.observacoes, 'documento_id', r.documento_id) ORDER BY r.prazo) FROM pesquisa_relatorios r WHERE r.pesquisa_id = p_id),
    'historico', (SELECT jsonb_agg(jsonb_build_object('de', h.etapa_anterior, 'para', h.etapa_nova, 'texto', h.observacao, 'em', h.criado_em, 'quem', u.nome_completo) ORDER BY h.criado_em DESC) FROM pesquisa_historico h LEFT JOIN usuarios u ON u.id = h.usuario_id WHERE h.pesquisa_id = p_id));
END $$;

-- ── 13. Código público: suspensa e cancelada aparecem na hora ──────────────────────────────
CREATE OR REPLACE FUNCTION buscar_aap_por_token(p_token text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('numero_processo', p.numero_processo, 'titulo', p.titulo, 'tipo', p.tipo, 'aap_numero', p.aap_numero, 'aap_qr_token', p.aap_qr_token,
    'aap_emitida_em', p.aap_emitida_em, 'aap_validade', p.aap_validade, 'aap_assinado_em', p.aap_assinado_em, 'aap_condicionantes', p.aap_condicionantes,
    'pesquisador_nome', p.pesquisador_nome, 'pesquisador_instituicao', p.pesquisador_instituicao, 'uc_nome', uc.nome, 'autorizador_nome', a.nome_completo, 'emitente_nome', e.nome_completo,
    'status_validade', CASE WHEN p.resultado = 'cancelada' THEN 'cancelada' WHEN p.suspensa_em IS NOT NULL THEN 'suspensa' WHEN p.aap_validade >= current_date THEN 'valida' ELSE 'expirada' END)
    FROM pesquisas p LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id LEFT JOIN usuarios a ON a.id = p.aap_assinado_por LEFT JOIN usuarios e ON e.id = p.aap_emitido_por
   WHERE p.aap_qr_token = p_token AND p.aap_numero IS NOT NULL LIMIT 1
$$;

-- ── 14. Só as pesq_* são chamáveis; peças com "_" nunca ────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pesq\_%' OR proname LIKE 'pesq\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pesq\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
