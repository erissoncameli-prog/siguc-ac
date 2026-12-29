-- 450 — Tarefas geram reuniões e outras atividades, como no DIMA (29/12/2026, pedido do dono).
--
-- TIPOS COM CAMPOS PRÓPRIOS: cada tipo pode pedir dados dele (tarefa_tipos.campos → tarefas.dados). Entram Reunião, Diligência,
--   Ação administrativa e Análise ou revisão. A tela desenha o que o tipo pede; o banco confere tudo de novo.
-- REUNIÃO é uma tarefa de tipo 'reuniao', com regra própria:
--   · quem criou organiza; os participantes são os "observadores", de qualquer setor, e respondem se vão ou não;
--   · não tem "começar" nem "entregar": depois da hora, quem organiza registra o que foi decidido;
--   · mudar dia ou hora pede motivo, avisa todos e pergunta de novo quem vai;
--   · lembrete no sino 24 h e 1 h antes (rotina a cada 5 minutos).
-- GERAR: qualquer atividade pode nascer de outra (tarefas.origem_id): da tarefa sai a reunião; da reunião, as tarefas decididas nela.
-- Horários são do Acre, guardados como a pessoa escreveu (dia, hora, ate). As assinaturas das funções são as da 448 e da 449.

-- ── Tabelas ─────────────────────────────────────────────────
ALTER TABLE tarefa_tipos ADD COLUMN IF NOT EXISTS campos jsonb NOT NULL DEFAULT '[]';
COMMENT ON COLUMN tarefa_tipos.campos IS 'O que este tipo pede: [{chave, rotulo, tipo: text|textarea|url|date|time|select, obrigatorio, opcoes, dica}]. Conferido por _tarefa_dados.';
ALTER TABLE tarefas ADD COLUMN IF NOT EXISTS dados jsonb NOT NULL DEFAULT '{}';
ALTER TABLE tarefas ADD COLUMN IF NOT EXISTS origem_id uuid REFERENCES tarefas(id);
CREATE INDEX IF NOT EXISTS idx_tarefas_origem ON tarefas (origem_id) WHERE origem_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tarefas_reuniao ON tarefas (prazo) WHERE tipo = 'reuniao';
ALTER TABLE tarefa_pessoas ADD COLUMN IF NOT EXISTS resposta text CHECK (resposta IN ('vou', 'nao_vou'));
ALTER TABLE tarefa_pessoas ADD COLUMN IF NOT EXISTS respondeu_em timestamptz;

-- Um lembrete de cada por horário marcado: remarcou, lembra de novo
CREATE TABLE IF NOT EXISTS tarefa_lembretes (
  tarefa_id uuid NOT NULL REFERENCES tarefas(id),
  inicio    timestamptz NOT NULL,
  qual      text NOT NULL CHECK (qual IN ('24h', '1h')),
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tarefa_id, inicio, qual)
);
ALTER TABLE tarefa_lembretes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON tarefa_lembretes FROM PUBLIC, anon, authenticated;

INSERT INTO tarefa_tipos (codigo, nome, ordem, campos) VALUES
('reuniao', 'Reunião', 15, '[
  {"chave": "dia", "rotulo": "Dia", "tipo": "date", "obrigatorio": true},
  {"chave": "hora", "rotulo": "Começa às", "tipo": "time", "obrigatorio": true},
  {"chave": "ate", "rotulo": "Termina às", "tipo": "time"},
  {"chave": "formato", "rotulo": "Como vai ser", "tipo": "select", "opcoes": ["Presencial", "Pela internet", "Dos dois jeitos"], "obrigatorio": true},
  {"chave": "local", "rotulo": "Local", "tipo": "text", "dica": "Sala ou endereço"},
  {"chave": "link", "rotulo": "Link da chamada", "tipo": "url", "dica": "Meet, Teams ou Zoom"},
  {"chave": "pauta", "rotulo": "Pauta", "tipo": "textarea"},
  {"chave": "de_fora", "rotulo": "Convidados de fora do Sigabio", "tipo": "textarea", "dica": "Um por linha: nome e instituição. O sistema não avisa essas pessoas: copie o convite e envie."}]'),
('diligencia', 'Diligência', 25, '[
  {"chave": "destinatario", "rotulo": "Para quem vai o pedido", "tipo": "text", "obrigatorio": true, "dica": "Órgão, instituição ou pessoa"},
  {"chave": "documento", "rotulo": "Ofício, processo ou protocolo", "tipo": "text"},
  {"chave": "respondida_em", "rotulo": "Respondida em", "tipo": "date", "dica": "Preencha quando a resposta chegar"}]'),
('administrativa', 'Ação administrativa', 35, '[]'),
('analise', 'Análise ou revisão', 45, '[]')
ON CONFLICT (codigo) DO NOTHING;

-- ── Datas da reunião ────────────────────────────────────────
CREATE OR REPLACE FUNCTION _tarefa_reuniao_inicio(p jsonb) RETURNS timestamptz LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT ((p->>'dia') || ' ' || (p->>'hora'))::timestamp AT TIME ZONE 'America/Rio_Branco'
$$;
-- Sem hora para terminar, conta 2 horas
CREATE OR REPLACE FUNCTION _tarefa_reuniao_fim(p jsonb) RETURNS timestamptz LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE WHEN p ? 'ate' THEN ((p->>'dia') || ' ' || (p->>'ate'))::timestamp AT TIME ZONE 'America/Rio_Branco' ELSE _tarefa_reuniao_inicio(p) + interval '2 hours' END
$$;
CREATE OR REPLACE FUNCTION _tarefa_hora(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT left(p, 2)::int || 'h' || CASE WHEN right(p, 2) = '00' THEN '' ELSE right(p, 2) END
$$;
-- "05/01/2027, das 9h às 10h30. Local: Sala 2." — o que se lê no sino e no histórico
CREATE OR REPLACE FUNCTION _tarefa_reuniao_quando(p jsonb) RETURNS text LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT to_char((p->>'dia')::date, 'DD/MM/YYYY') || CASE WHEN p ? 'ate' THEN ', das ' || _tarefa_hora(p->>'hora') || ' às ' || _tarefa_hora(p->>'ate') ELSE ', às ' || _tarefa_hora(p->>'hora') END
$$;
CREATE OR REPLACE FUNCTION _tarefa_reuniao_texto(p jsonb) RETURNS text LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT _tarefa_reuniao_quando(p) || '.' || CASE WHEN p ? 'local' THEN ' Local: ' || (p->>'local') || '.' ELSE '' END || CASE WHEN p ? 'link' THEN ' O link da chamada está na reunião.' ELSE '' END
$$;
CREATE OR REPLACE FUNCTION _tarefa_participantes(p_tarefa uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(usuario_id ORDER BY ordem, incluido_em, id), '{}') FROM tarefa_pessoas WHERE tarefa_id = p_tarefa AND ativo AND papel = 'observador'
$$;
-- O lembrete cuja hora já passou quando a reunião é marcada conta como dado: quem acabou de ser chamado não recebe outro aviso em seguida.
CREATE OR REPLACE FUNCTION _tarefa_lembrete_iniciar(t tarefas) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO tarefa_lembretes (tarefa_id, inicio, qual)
  SELECT t.id, i, q FROM (SELECT _tarefa_reuniao_inicio(t.dados) AS i) x, (VALUES ('24h', interval '25 hours'), ('1h', interval '65 minutes')) l(q, antes) WHERE now() >= i - antes
  ON CONFLICT DO NOTHING
$$;

-- ── Conferir os campos do tipo ──────────────────────────────
-- Só passa o que o tipo pede; vazio não é guardado.
CREATE OR REPLACE FUNCTION _tarefa_dados(p_tipo text, p jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c jsonb; v text; r jsonb := '{}';
BEGIN
  FOR c IN SELECT x FROM tarefa_tipos t, jsonb_array_elements(t.campos) x WHERE t.codigo = p_tipo LOOP
    v := nullif(btrim(coalesce(p->>(c->>'chave'), '')), '');
    IF v IS NULL THEN
      IF coalesce((c->>'obrigatorio')::boolean, false) THEN RAISE EXCEPTION 'tarefa: Preencha "%".', c->>'rotulo'; END IF;
      CONTINUE;
    END IF;
    CASE c->>'tipo'
      WHEN 'textarea' THEN IF length(v) > 4000 THEN RAISE EXCEPTION 'tarefa: "%" passa de 4.000 letras.', c->>'rotulo'; END IF;
      WHEN 'url' THEN IF v !~* '^https?://\S+$' OR length(v) > 500 THEN RAISE EXCEPTION 'tarefa: "%" precisa começar com https://', c->>'rotulo'; END IF;
      WHEN 'date' THEN
        BEGIN
          v := to_char(v::date, 'YYYY-MM-DD');
        EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'tarefa: Confira a data em "%".', c->>'rotulo'; END;
      WHEN 'time' THEN
        v := left(v, 5);
        IF v !~ '^([01]\d|2[0-3]):[0-5]\d$' THEN RAISE EXCEPTION 'tarefa: Confira a hora em "%".', c->>'rotulo'; END IF;
      WHEN 'select' THEN IF NOT c->'opcoes' ? v THEN RAISE EXCEPTION 'tarefa: Escolha "%" na lista.', c->>'rotulo'; END IF;
      ELSE
        v := regexp_replace(v, '\s+', ' ', 'g');
        IF length(v) > 200 THEN RAISE EXCEPTION 'tarefa: "%" passa de 200 letras.', c->>'rotulo'; END IF;
    END CASE;
    r := r || jsonb_build_object(c->>'chave', v);
  END LOOP;
  IF p_tipo = 'reuniao' THEN
    IF r->>'ate' <= r->>'hora' THEN RAISE EXCEPTION 'tarefa: A reunião precisa terminar depois da hora em que começa.'; END IF;
    IF r->>'formato' <> 'Pela internet' AND NOT r ? 'local' THEN RAISE EXCEPTION 'tarefa: Diga onde vai ser a reunião.'; END IF;
    IF r->>'formato' <> 'Presencial' AND NOT r ? 'link' THEN RAISE EXCEPTION 'tarefa: Cole o link da chamada.'; END IF;
  END IF;
  RETURN r;
END $$;

-- "local: Sala 2; pauta" — o que mudou nos campos do tipo, para o histórico
CREATE OR REPLACE FUNCTION _tarefa_dados_mudou(p_tipo text, p_antes jsonb, p_depois jsonb) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(lower(left(c->>'rotulo', 1)) || substr(c->>'rotulo', 2) || CASE WHEN c->>'tipo' IN ('textarea', 'url') THEN '' ELSE ': ' || coalesce(
      CASE c->>'tipo' WHEN 'date' THEN to_char((p_depois->>(c->>'chave'))::date, 'DD/MM/YYYY') WHEN 'time' THEN _tarefa_hora(p_depois->>(c->>'chave')) ELSE p_depois->>(c->>'chave') END, 'em branco') END ORDER BY o), '{}')
    FROM tarefa_tipos t, jsonb_array_elements(t.campos) WITH ORDINALITY z(c, o)
   WHERE t.codigo = p_tipo AND p_antes->>(c->>'chave') IS DISTINCT FROM p_depois->>(c->>'chave') AND NOT (p_tipo = 'reuniao' AND c->>'chave' IN ('dia', 'hora'))
$$;

-- ── Criar ───────────────────────────────────────────────────
-- Reunião: quem cria organiza, e "observadores" são os participantes. origem: a atividade de onde esta nasce.
CREATE OR REPLACE FUNCTION tarefa_criar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := _tarefa_eu('editar'); t tarefas; o tarefas; d jsonb; v_resp uuid[]; v_obs uuid[]; v_item text; v_reuniao boolean := coalesce(p->>'tipo' = 'reuniao', false);
BEGIN
  d := _tarefa_limpar('{"titulo": "", "tipo": "", "prioridade": "normal"}'::jsonb || coalesce(p, '{}'), NULL);
  IF nullif(p->>'origem', '') IS NOT NULL THEN o := _tarefa_exigir((p->>'origem')::uuid); END IF;
  v_resp := CASE WHEN v_reuniao THEN ARRAY[v] ELSE _tarefa_conferir_pessoas(p->'responsaveis', '{}', true) END;
  IF cardinality(v_resp) = 0 THEN RAISE EXCEPTION 'tarefa: Escolha quem vai fazer.'; END IF;
  v_obs := ARRAY(SELECT x FROM unnest(_tarefa_conferir_pessoas(p->'observadores', '{}', false)) x WHERE x <> v AND NOT x = ANY (v_resp));
  IF v_reuniao AND cardinality(v_obs) = 0 AND NOT d->'dados' ? 'de_fora' THEN RAISE EXCEPTION 'tarefa: Escolha quem participa da reunião.'; END IF;
  INSERT INTO tarefas (titulo, descricao, tipo, prioridade, prazo, uc_id, assunto_tipo, assunto_id, restrita, criado_por, setor_id, dados, origem_id)
  VALUES (d->>'titulo', d->>'descricao', d->>'tipo', d->>'prioridade', (d->>'prazo')::date, (d->>'uc_id')::uuid, d->>'assunto_tipo', (d->>'assunto_id')::uuid, coalesce((d->>'restrita')::boolean, false), v,
          coalesce((_tarefa_setores(v_resp[1]))[1], (_tarefa_setores(v))[1]), d->'dados', o.id) RETURNING * INTO t;
  PERFORM _tarefa_por_pessoas(t.id, 'responsavel', v_resp);
  PERFORM _tarefa_por_pessoas(t.id, 'observador', v_obs);
  IF jsonb_typeof(p->'subtarefas') = 'array' AND NOT v_reuniao THEN
    IF jsonb_array_length(p->'subtarefas') > 30 THEN RAISE EXCEPTION 'tarefa: São no máximo 30 subtarefas.'; END IF;
    FOR v_item IN SELECT btrim(x) FROM jsonb_array_elements_text(p->'subtarefas') x WHERE btrim(x) <> '' LOOP
      IF length(v_item) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'tarefa: Cada subtarefa deve ter de 3 a 200 letras.'; END IF;
      INSERT INTO tarefa_itens (tarefa_id, texto) VALUES (t.id, v_item);
    END LOOP;
  END IF;
  -- Só o código: a nova pode ser restrita, e o histórico desta é lido por mais gente
  IF o.id IS NOT NULL THEN PERFORM _tarefa_evento(o.id, 'criou a ' || _tarefa_codigo(t) || ' a partir desta'); END IF;
  IF v_reuniao THEN
    PERFORM _tarefa_evento(t.id, 'marcou a reunião para ' || _tarefa_reuniao_quando(t.dados));
    PERFORM _tarefa_lembrete_iniciar(t);
    PERFORM _tarefa_avisar(v_obs, 'reuniao_nova', 'Reunião: ' || t.titulo, _tarefa_nome(v) || ' chamou você. ' || _tarefa_reuniao_texto(t.dados) || ' Abra e diga se você vai.', t.id);
  ELSE
    PERFORM _tarefa_evento(t.id, 'criou a tarefa');
    PERFORM _tarefa_avisar(v_resp, 'tarefa_nova', 'Nova tarefa para você: ' || t.titulo, _tarefa_nome(v) || ' passou esta tarefa' || coalesce(', com prazo até ' || to_char(t.prazo, 'DD/MM/YYYY'), '') || '.', t.id);
    PERFORM _tarefa_avisar(v_obs, 'tarefa_observador', 'Você acompanha a tarefa: ' || t.titulo, _tarefa_nome(v) || ' incluiu você só para acompanhar. Não precisa fazer nada.', t.id);
  END IF;
  RETURN t.id;
END $$;

-- ── Mudar ───────────────────────────────────────────────────
-- Só grava o que veio e mudou. Prazo (ou dia e hora da reunião) muda com motivo. p_versao: recusa se alguém mudou enquanto a pessoa editava.
CREATE OR REPLACE FUNCTION tarefa_editar(p_tarefa uuid, p jsonb, p_motivo text, p_versao integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _tarefa_exigir(p_tarefa, true); n tarefas; v uuid := auth.uid(); d jsonb; v_antes uuid[] := _tarefa_responsaveis(p_tarefa); v_obs_antes uuid[] := _tarefa_participantes(p_tarefa); v_resp uuid[]; v_obs uuid[]; v_novos uuid[]; v_obs_novos uuid[] := '{}';
        v_muda text[] := '{}'; v_motivo text := nullif(btrim(coalesce(p_motivo, '')), ''); v_reuniao boolean := t.tipo = 'reuniao'; v_remarcou boolean; v_dados text[];
BEGIN
  IF NOT _tarefa_edita(t, v) THEN RAISE EXCEPTION 'tarefa: Quem muda a tarefa é quem criou, quem faz ou a chefia do setor.' USING ERRCODE = '42501'; END IF;
  IF t.situacao = 'revisao' THEN RAISE EXCEPTION 'tarefa: A tarefa está em revisão. Para mudar, quem criou devolve antes.'; END IF;
  IF p_versao IS NOT NULL AND t.versao <> p_versao THEN RAISE EXCEPTION 'tarefa: Alguém mudou esta tarefa enquanto você editava. Abra de novo e refaça a mudança.'; END IF;
  IF v_reuniao THEN p := p - 'responsaveis' - 'prazo'; END IF;   -- quem organiza não muda, e o prazo é o dia da reunião
  d := _tarefa_limpar(coalesce(p, '{}'), t);
  IF (d ? 'restrita') AND (d->>'restrita')::boolean IS DISTINCT FROM t.restrita AND t.criado_por IS DISTINCT FROM v THEN RAISE EXCEPTION 'tarefa: Só quem criou decide se a tarefa é restrita.' USING ERRCODE = '42501'; END IF;
  SELECT * INTO n FROM jsonb_populate_record(t, d);
  v_remarcou := v_reuniao AND (n.dados->>'dia' <> t.dados->>'dia' OR n.dados->>'hora' <> t.dados->>'hora');
  IF v_remarcou AND length(coalesce(v_motivo, '')) < 5 THEN RAISE EXCEPTION 'tarefa: Diga por que a reunião mudou de dia ou de hora.'; END IF;
  IF n.prazo IS DISTINCT FROM t.prazo AND length(coalesce(v_motivo, '')) < 5 THEN RAISE EXCEPTION 'tarefa: Diga por que o prazo mudou.'; END IF;

  IF p ? 'responsaveis' THEN
    v_resp := _tarefa_conferir_pessoas(p->'responsaveis', v_antes, true);
    IF cardinality(v_resp) = 0 THEN RAISE EXCEPTION 'tarefa: A tarefa precisa de alguém para fazer.'; END IF;
  ELSE v_resp := v_antes; END IF;
  v_obs := CASE WHEN p ? 'observadores' THEN _tarefa_conferir_pessoas(p->'observadores', v_obs_antes, false) ELSE v_obs_antes END;
  v_obs := ARRAY(SELECT x FROM unnest(v_obs) x WHERE x IS DISTINCT FROM t.criado_por AND NOT x = ANY (v_resp));
  IF v_reuniao AND cardinality(v_obs) = 0 AND NOT n.dados ? 'de_fora' THEN RAISE EXCEPTION 'tarefa: Escolha quem participa da reunião.'; END IF;
  IF v_resp IS DISTINCT FROM v_antes AND NOT (v_resp @> v_antes AND v_antes @> v_resp) THEN v_muda := v_muda || ('quem faz: ' || (SELECT string_agg(_tarefa_nome(x), ', ' ORDER BY o) FROM unnest(v_resp) WITH ORDINALITY z(x, o))); END IF;
  IF NOT (v_obs @> v_obs_antes AND v_obs_antes @> v_obs) THEN
    v_muda := v_muda || (CASE WHEN v_reuniao THEN 'quem participa: ' ELSE 'quem acompanha: ' END || coalesce((SELECT string_agg(_tarefa_nome(x), ', ' ORDER BY o) FROM unnest(v_obs) WITH ORDINALITY z(x, o)), 'ninguém'));
  END IF;
  IF v_resp[1] IS DISTINCT FROM v_antes[1] THEN n.setor_id := coalesce((_tarefa_setores(v_resp[1]))[1], (_tarefa_setores(t.criado_por))[1]); END IF;
  IF v_resp IS DISTINCT FROM v_antes THEN v_novos := _tarefa_por_pessoas(t.id, 'responsavel', v_resp); END IF;
  IF v_obs IS DISTINCT FROM v_obs_antes THEN v_obs_novos := _tarefa_por_pessoas(t.id, 'observador', v_obs); END IF;

  IF n.titulo <> t.titulo THEN v_muda := v_muda || ('título, que era "' || t.titulo || '"'); END IF;
  IF n.descricao IS DISTINCT FROM t.descricao THEN v_muda := v_muda || 'detalhes'::text; END IF;
  IF n.tipo <> t.tipo THEN v_muda := v_muda || ('tipo: ' || (SELECT nome FROM tarefa_tipos WHERE codigo = n.tipo)); END IF;
  v_dados := _tarefa_dados_mudou(n.tipo, t.dados, n.dados);
  v_muda := v_muda || v_dados;
  IF n.prioridade <> t.prioridade THEN v_muda := v_muda || ('prioridade: ' || n.prioridade); END IF;
  IF n.uc_id IS DISTINCT FROM t.uc_id THEN v_muda := v_muda || ('unidade: ' || coalesce((SELECT nome FROM unidades_conservacao WHERE id = n.uc_id), 'nenhuma')); END IF;
  IF n.assunto_id IS DISTINCT FROM t.assunto_id THEN v_muda := v_muda || (CASE WHEN n.assunto_id IS NULL THEN 'assunto: nenhum' ELSE 'assunto ligado' END)::text; END IF;
  IF n.restrita <> t.restrita THEN v_muda := v_muda || (CASE WHEN n.restrita THEN 'agora só quem está nela e o Super Admin veem' ELSE 'o setor voltou a ver' END)::text; END IF;
  UPDATE tarefas SET titulo = n.titulo, descricao = n.descricao, tipo = n.tipo, dados = n.dados, prioridade = n.prioridade, prazo = n.prazo, uc_id = n.uc_id, assunto_tipo = n.assunto_tipo, assunto_id = n.assunto_id, restrita = n.restrita, setor_id = n.setor_id, versao = t.versao + 1 WHERE id = t.id;

  IF v_remarcou THEN
    UPDATE tarefa_pessoas SET resposta = NULL, respondeu_em = NULL WHERE tarefa_id = t.id AND ativo;
    PERFORM _tarefa_lembrete_iniciar(n);
    PERFORM _tarefa_evento(t.id, 'remarcou a reunião de ' || _tarefa_reuniao_quando(t.dados) || ' para ' || _tarefa_reuniao_quando(n.dados), v_motivo);
    PERFORM _tarefa_avisar(ARRAY(SELECT x FROM unnest(t.criado_por || v_obs) x WHERE NOT x = ANY (v_obs_novos)), 'reuniao_mudou', 'Reunião remarcada: ' || n.titulo, 'Agora é ' || _tarefa_reuniao_texto(n.dados) || ' ' || v_motivo || CASE WHEN right(v_motivo, 1) IN ('.', '!', '?') THEN '' ELSE '.' END || ' Abra e diga de novo se você vai.', t.id);
  ELSIF v_reuniao AND (n.dados - 'pauta' - 'de_fora') <> (t.dados - 'pauta' - 'de_fora') THEN
    PERFORM _tarefa_avisar(ARRAY(SELECT x FROM unnest(t.criado_por || v_obs) x WHERE NOT x = ANY (v_obs_novos)), 'reuniao_mudou', 'Reunião mudou: ' || n.titulo, _tarefa_reuniao_texto(n.dados), t.id);
  ELSIF n.prazo IS DISTINCT FROM t.prazo THEN
    PERFORM _tarefa_evento(t.id, 'mudou o prazo de ' || coalesce(to_char(t.prazo, 'DD/MM/YYYY'), 'sem prazo') || ' para ' || coalesce(to_char(n.prazo, 'DD/MM/YYYY'), 'sem prazo'), v_motivo);
    PERFORM _tarefa_avisar(t.criado_por || v_resp, 'tarefa_prazo', 'Prazo mudou: ' || n.titulo, coalesce('Agora é ' || to_char(n.prazo, 'DD/MM/YYYY'), 'Ficou sem prazo') || '. ' || v_motivo, t.id);
  END IF;
  IF cardinality(v_muda) > 0 THEN PERFORM _tarefa_evento(t.id, 'mudou ' || array_to_string(v_muda, '; '), CASE WHEN n.prazo IS NOT DISTINCT FROM t.prazo AND NOT v_remarcou THEN v_motivo END); END IF;
  IF v_reuniao THEN
    PERFORM _tarefa_avisar(v_obs_novos, 'reuniao_nova', 'Reunião: ' || n.titulo, _tarefa_nome(v) || ' chamou você. ' || _tarefa_reuniao_texto(n.dados) || ' Abra e diga se você vai.', t.id);
    -- sem ligação com a reunião: quem saiu pode não ter mais acesso a ela
    PERFORM _tarefa_avisar(ARRAY(SELECT x FROM unnest(v_obs_antes) x WHERE NOT x = ANY (v_obs)), 'reuniao_fora', 'Você saiu da reunião: ' || n.titulo, _tarefa_nome(v) || ' tirou você da lista. A reunião era ' || _tarefa_reuniao_quando(t.dados) || '.', NULL);
  END IF;
  PERFORM _tarefa_avisar(v_novos, 'tarefa_nova', 'Nova tarefa para você: ' || n.titulo, _tarefa_nome(v) || ' passou esta tarefa' || coalesce(', com prazo até ' || to_char(n.prazo, 'DD/MM/YYYY'), '') || '.', t.id);
END $$;

-- ── Vou ou não vou ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION tarefa_responder(p_tarefa uuid, p_resposta text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _tarefa_exigir(p_tarefa, true); v uuid := auth.uid(); v_antes text;
BEGIN
  IF t.tipo <> 'reuniao' OR NOT v = ANY (_tarefa_participantes(t.id)) THEN RAISE EXCEPTION 'tarefa: Você não está na lista desta reunião.' USING ERRCODE = '42501'; END IF;
  IF coalesce(p_resposta, '') NOT IN ('vou', 'nao_vou') THEN RAISE EXCEPTION 'tarefa: Diga se você vai ou não.'; END IF;
  IF now() > _tarefa_reuniao_fim(t.dados) THEN RAISE EXCEPTION 'tarefa: A reunião já terminou.'; END IF;
  SELECT resposta INTO v_antes FROM tarefa_pessoas WHERE tarefa_id = t.id AND usuario_id = v AND ativo;
  IF v_antes IS NOT DISTINCT FROM p_resposta THEN RETURN; END IF;
  UPDATE tarefa_pessoas SET resposta = p_resposta, respondeu_em = now() WHERE tarefa_id = t.id AND usuario_id = v AND ativo;
  -- quem organiza só é avisado do que muda os planos dele
  IF p_resposta = 'nao_vou' OR v_antes = 'nao_vou' THEN
    PERFORM _tarefa_avisar(ARRAY[t.criado_por], 'reuniao_resposta', CASE WHEN p_resposta = 'vou' THEN 'Agora vai à reunião: ' ELSE 'Não vai à reunião: ' END || t.titulo, _tarefa_nome(v) || CASE WHEN p_resposta = 'vou' THEN ' mudou a resposta e vai.' ELSE ' avisou que não vai.' END, t.id);
  END IF;
END $$;

-- ── Lembretes no sino: 24 horas e 1 hora antes ──────────────
-- Atrasou demais (servidor parado), não manda: o de 24 h vale até 3 h antes; o de 1 h, até a hora de começar.
CREATE OR REPLACE FUNCTION _tarefa_lembrar() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_n int := 0;
BEGIN
  FOR r IN SELECT t.id, t.titulo, t.dados, t.criado_por, i.inicio, q.qual FROM tarefas t CROSS JOIN LATERAL (SELECT _tarefa_reuniao_inicio(t.dados) AS inicio) i CROSS JOIN (VALUES ('24h', interval '24 hours', interval '3 hours'), ('1h', interval '1 hour', interval '0')) q(qual, antes, ate)
            WHERE t.tipo = 'reuniao' AND t.situacao = 'a_fazer' AND t.prazo BETWEEN _tarefa_hoje() AND _tarefa_hoje() + 1 AND now() >= i.inicio - q.antes AND now() < i.inicio - q.ate
              AND NOT EXISTS (SELECT 1 FROM tarefa_lembretes l WHERE l.tarefa_id = t.id AND l.inicio = i.inicio AND l.qual = q.qual) LOOP
    INSERT INTO tarefa_lembretes (tarefa_id, inicio, qual) VALUES (r.id, r.inicio, r.qual) ON CONFLICT DO NOTHING;
    CONTINUE WHEN NOT FOUND;
    PERFORM _tarefa_avisar(r.criado_por || ARRAY(SELECT usuario_id FROM tarefa_pessoas WHERE tarefa_id = r.id AND ativo AND papel = 'observador' AND resposta IS DISTINCT FROM 'nao_vou'),
      'reuniao_lembrete', CASE WHEN r.qual = '1h' THEN 'Reunião daqui a pouco: ' WHEN (r.inicio AT TIME ZONE 'America/Rio_Branco')::date = _tarefa_hoje() THEN 'Reunião hoje: ' ELSE 'Reunião amanhã: ' END || r.titulo, _tarefa_reuniao_texto(r.dados), r.id);
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN PERFORM cron.schedule('tarefas-lembretes', '*/5 * * * *', 'SELECT public._tarefa_lembrar()'); END IF;
END $$;

-- ── O que muda nas funções da 448 e da 449 ──────────────────
-- Trecho por trecho, para não repetir a função inteira. Se o trecho não estiver lá, para tudo.
DO $mudar$ DECLARE r record; d text; BEGIN
  FOR r IN SELECT * FROM (VALUES
    -- participantes cabem mais que responsáveis
    ('_tarefa_conferir_pessoas(jsonb,uuid[],boolean)', $a$IF cardinality(v) > 20 THEN RAISE EXCEPTION 'tarefa: São no máximo 20 pessoas.'; END IF;$a$,
      $b$IF cardinality(v) > (CASE WHEN p_passa THEN 20 ELSE 100 END) THEN RAISE EXCEPTION 'tarefa: São no máximo % pessoas.', CASE WHEN p_passa THEN 20 ELSE 100 END; END IF;$b$),
    ('_tarefa_limpar(jsonb,tarefas)', $a$
  RETURN v;$a$, $b$
  IF p ? 'dados' OR p ? 'tipo' THEN
    t := coalesce(p->>'tipo', p_antes.tipo);
    IF p_antes.id IS NOT NULL AND (t = 'reuniao') <> (p_antes.tipo = 'reuniao') THEN RAISE EXCEPTION 'tarefa: Tarefa não vira reunião, nem reunião vira tarefa. Crie outra a partir desta.'; END IF;
    v := v || jsonb_build_object('dados', _tarefa_dados(t, coalesce(p->'dados', p_antes.dados, '{}')));
    IF t = 'reuniao' THEN
      d := (v->'dados'->>'dia')::date;
      IF d IS DISTINCT FROM p_antes.prazo AND d < _tarefa_hoje() THEN RAISE EXCEPTION 'tarefa: Esse dia já passou. Escolha de hoje em diante.'; END IF;
      IF d > _tarefa_hoje() + 1100 THEN RAISE EXCEPTION 'tarefa: O dia está longe demais. Confira o ano.'; END IF;
      v := v || jsonb_build_object('prazo', d);
    END IF;
  END IF;
  RETURN v;$b$),
    -- reunião: falta responder, está marcada, ou já passou e falta registrar
    ('_tarefa_vez(tarefas,uuid,text)', $a$THEN 'encerrada'$a$, $b$THEN 'encerrada'
    WHEN t.tipo = 'reuniao' THEN CASE
      WHEN t.criado_por = p OR _tarefa_aprova(t, p) THEN CASE WHEN now() > _tarefa_reuniao_fim(t.dados) THEN 'sua' ELSE 'marcada' END
      ELSE coalesce((SELECT CASE WHEN x.resposta = 'nao_vou' OR now() > _tarefa_reuniao_fim(t.dados) THEN 'acompanha' WHEN x.resposta IS NULL THEN 'sua' ELSE 'marcada' END
                       FROM tarefa_pessoas x WHERE x.tarefa_id = t.id AND x.ativo AND x.papel = 'observador' AND x.usuario_id = p), 'geral') END$b$),
    ('_tarefa_linha(tarefas,uuid,text)', $a$'atualizado_em', t.atualizado_em)$a$, $b$'atualizado_em', t.atualizado_em) || CASE WHEN t.tipo = 'reuniao' THEN jsonb_build_object('reuniao', (t.dados - 'pauta' - 'de_fora')
      || (SELECT jsonb_build_object('inicio', _tarefa_reuniao_inicio(t.dados), 'fim', _tarefa_reuniao_fim(t.dados), 'participantes', count(*), 'vao', count(*) FILTER (WHERE x.resposta = 'vou'), 'nao_vao', count(*) FILTER (WHERE x.resposta = 'nao_vou'),
            'participa', coalesce(bool_or(x.usuario_id = p), false), 'resposta', max(x.resposta) FILTER (WHERE x.usuario_id = p)) FROM tarefa_pessoas x WHERE x.tarefa_id = t.id AND x.ativo AND x.papel = 'observador')) ELSE '{}' END$b$),
    ('tarefa_detalhe(uuid)', $a$'versao', t.versao,$a$, $b$'versao', t.versao, 'dados', t.dados, 'campos', (SELECT campos FROM tarefa_tipos WHERE codigo = t.tipo),
    'origem', (SELECT jsonb_build_object('id', o.id, 'codigo', _tarefa_codigo(o), 'titulo', o.titulo) FROM tarefas o WHERE o.id = t.origem_id AND _tarefa_papel(o, v) IS NOT NULL),
    'geradas', (SELECT coalesce(jsonb_agg(_tarefa_linha(g, v, _tarefa_papel(g, v)) ORDER BY g.numero), '[]') FROM tarefas g WHERE g.origem_id = t.id AND _tarefa_papel(g, v) IS NOT NULL),$b$),
    ('tarefa_detalhe(uuid)', $a$'nome', _tarefa_nome(x.usuario_id)) ORDER BY x.ordem), '[]') FROM tarefa_pessoas x$a$, $b$'nome', _tarefa_nome(x.usuario_id), 'resposta', x.resposta) ORDER BY x.ordem), '[]') FROM tarefa_pessoas x$b$),
    ('tarefa_apoio()', $a$'nome', nome, 'ativo', ativo)$a$, $b$'nome', nome, 'ativo', ativo, 'campos', campos)$b$),
    ('tarefa_tipo_salvar(text,text,boolean)', $a$WHERE ativo AND codigo <> p_codigo$a$, $b$WHERE ativo AND codigo <> 'reuniao' AND codigo <> p_codigo$b$),
    ('tarefa_item_salvar(uuid,uuid,text,uuid,date)', $a$
  IF t.situacao = 'revisao'$a$, $b$
  IF t.tipo = 'reuniao' THEN RAISE EXCEPTION 'tarefa: Reunião não tem subtarefa. Crie uma tarefa a partir dela.'; END IF;
  IF t.situacao = 'revisao'$b$),
    -- o recado de quem organiza chega a quem vai
    ('tarefa_comentar(uuid,text)', $a$PERFORM _tarefa_avisar(t.criado_por || _tarefa_responsaveis(t.id)$a$, $b$PERFORM _tarefa_avisar(CASE WHEN t.tipo = 'reuniao' AND t.criado_por = auth.uid() THEN _tarefa_participantes(t.id) ELSE '{}' END || t.criado_por || _tarefa_responsaveis(t.id)$b$),
    ('tarefa_situacao(uuid,text,text)', $a$
  SELECT count(*) INTO v_pend$a$, $b$
  IF t.tipo = 'reuniao' THEN
    IF coalesce(p_acao, '') NOT IN ('concluir', 'reabrir', 'cancelar') THEN RAISE EXCEPTION 'tarefa: Isso não vale para reunião.'; END IF;
    IF p_acao = 'concluir' AND now() < _tarefa_reuniao_inicio(t.dados) THEN RAISE EXCEPTION 'tarefa: A reunião ainda não começou. Se ela não vai acontecer, cancele.'; END IF;
  END IF;
  SELECT count(*) INTO v_pend$b$),
    ('tarefa_situacao(uuid,text,text)', $a$v_para := 'concluida'; v_tipo := 'conclusao'; v_frase := 'concluiu a tarefa'; v_pede := 'Conte o que foi feito.';$a$,
      $b$v_para := 'concluida'; v_tipo := 'conclusao'; v_frase := CASE WHEN t.tipo = 'reuniao' THEN 'encerrou a reunião' ELSE 'concluiu a tarefa' END; v_pede := CASE WHEN t.tipo = 'reuniao' THEN 'Escreva o que foi decidido.' ELSE 'Conte o que foi feito.' END;$b$),
    ('tarefa_situacao(uuid,text,text)', $a$v_para := 'andamento'; v_tipo := 'reabertura'; v_frase := 'reabriu a tarefa';$a$, $b$v_para := CASE WHEN t.tipo = 'reuniao' THEN 'a_fazer' ELSE 'andamento' END; v_tipo := 'reabertura'; v_frase := CASE WHEN t.tipo = 'reuniao' THEN 'reabriu a reunião' ELSE 'reabriu a tarefa' END;$b$),
    ('tarefa_situacao(uuid,text,text)', $a$v_frase := 'cancelou a tarefa';$a$, $b$v_frase := CASE WHEN t.tipo = 'reuniao' THEN 'cancelou a reunião' ELSE 'cancelou a tarefa' END;$b$),
    ('tarefa_situacao(uuid,text,text)', $a$WHEN 'reabrir' THEN PERFORM _tarefa_avisar(v_resp, 'tarefa_reaberta', 'Tarefa reaberta: ' || t.titulo, v_nome || ' reabriu a tarefa. ' || v_texto, t.id);$a$,
      $b$WHEN 'reabrir' THEN PERFORM _tarefa_avisar(v_resp || CASE WHEN t.tipo = 'reuniao' THEN _tarefa_participantes(t.id) ELSE '{}' END, 'tarefa_reaberta', CASE WHEN t.tipo = 'reuniao' THEN 'Reunião reaberta: ' ELSE 'Tarefa reaberta: ' END || t.titulo, v_nome || ' ' || v_frase || '. ' || v_texto, t.id);$b$),
    ('tarefa_situacao(uuid,text,text)', $a$CASE WHEN p_acao = 'cancelar' THEN 'Tarefa cancelada: ' ELSE 'Tarefa concluída: ' END$a$,
      $b$CASE WHEN t.tipo = 'reuniao' THEN CASE WHEN p_acao = 'cancelar' THEN 'Reunião cancelada: ' ELSE 'O que foi decidido: ' END WHEN p_acao = 'cancelar' THEN 'Tarefa cancelada: ' ELSE 'Tarefa concluída: ' END$b$)
  ) v(f, antes, depois) LOOP
    d := pg_get_functiondef(('public.' || r.f)::regprocedure);
    CONTINUE WHEN position(r.depois IN d) > 0;
    IF position(r.antes IN d) = 0 THEN RAISE EXCEPTION '450: % não é a que esta migration conhece: %', r.f, r.antes; END IF;
    EXECUTE replace(d, r.antes, r.depois);
  END LOOP;
END $mudar$;

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_tarefa\_%' OR proname = 'tarefa_responder') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION tarefa_responder(uuid, text) TO authenticated;

-- ── LGPD ────────────────────────────────────────────────────
UPDATE lgpd_tratamentos SET atualizado_em = now(), tabelas = ARRAY['tarefas', 'tarefa_pessoas', 'tarefa_itens', 'tarefa_comentarios', 'tarefa_anexos', 'tarefa_eventos', 'tarefa_lembretes'],
  finalidade = 'Distribuir e acompanhar o trabalho das equipes da Secretaria: tarefas, diligências e reuniões.',
  categorias_titulares = ARRAY['servidores e colaboradores da Secretaria', 'convidados de fora nas reuniões', 'pessoas citadas em textos e arquivos'],
  categorias_dados = ARRAY['nome e setor de quem cria, faz, participa e acompanha', 'resposta ao convite da reunião', 'nome e instituição do convidado de fora', 'textos, comentários e arquivos', 'histórico de quem fez o quê e quando'],
  observacoes = 'Migrations 448, 449 e 450. Nenhuma leitura direta das tabelas; arquivos em bucket privado, lidos só por quem vê a tarefa. O convidado de fora não é avisado pelo sistema.'
 WHERE codigo = 'TRAT-028';
