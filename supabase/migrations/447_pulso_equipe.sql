-- 447 — Pulso da Equipe: questionário curto e anônimo, aberto por QR (28/12/2026, com o "sim" do dono).
-- Veio do DIMA (mesmo autor). Regra e decisões em docs/pulso/plano.md.
--
-- ANONIMATO (o que nunca pode mudar):
--   · A resposta não tem pessoa, data nem hora. Só o setor, escolhido por quem responde.
--   · Quem respondeu não é registrado em lugar nenhum. Contra resposta repetida fica só o resumo de um número
--     sorteado no aparelho, misturado ao questionário: não serve para seguir o aparelho de um para outro.
--   · O resultado só abre com 5 respostas ou mais E depois de encerrar. Aberto, quem recarregasse a tela a cada
--     resposta veria, pela diferença, o que a última pessoa respondeu. Por isso também não reabre depois de aberto o resultado.
--   · Setor com menos de 5 respostas entra em "Demais setores". Se os pequenos somarem menos de 5, o menor dos
--     grandes entra junto: senão, total menos os setores mostrados daria a resposta deles.
-- Nenhuma tabela tem policy nem GRANT: tudo passa pelas funções. O visitante só executa as duas pulso_publico_*.

-- ── Tabelas ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pulso_ciclos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo        text NOT NULL CHECK (length(btrim(titulo)) BETWEEN 3 AND 120),
  token         text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),   -- vai no QR
  status        text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'encerrado', 'descartado')),
  perguntas     jsonb NOT NULL,
  setores       jsonb NOT NULL DEFAULT '[]',   -- a lista que a pessoa vê, congelada aqui; vazia = não pergunta o setor
  esperados     integer CHECK (esperados BETWEEN 1 AND 1000),
  fecha_em      timestamptz,
  encerrado_em  timestamptz,
  criado_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE pulso_ciclos IS 'Pulso da Equipe: uma aplicação do questionário. Perguntas e setores ficam congelados aqui, como as pessoas leram.';

CREATE TABLE IF NOT EXISTS pulso_respostas (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ciclo_id  uuid NOT NULL REFERENCES pulso_ciclos(id),
  setor     text,
  respostas jsonb NOT NULL
);
COMMENT ON TABLE pulso_respostas IS 'Respostas ANÔNIMAS ({chave: valor}; escolha = posição da opção). Sem pessoa, data nem hora, de propósito: nunca acrescentar coluna que identifique quem respondeu.';
CREATE INDEX IF NOT EXISTS idx_pulso_respostas_ciclo ON pulso_respostas (ciclo_id);

CREATE TABLE IF NOT EXISTS pulso_aparelhos (
  ciclo_id uuid NOT NULL REFERENCES pulso_ciclos(id),
  resumo   text NOT NULL,
  PRIMARY KEY (ciclo_id, resumo)
);
COMMENT ON TABLE pulso_aparelhos IS 'Aparelhos que já responderam, só para barrar a repetição. Resumo SHA-256 do questionário + número sorteado no aparelho.';

CREATE TABLE IF NOT EXISTS pulso_expectativas (
  ciclo_id   uuid NOT NULL REFERENCES pulso_ciclos(id),
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  valores    jsonb NOT NULL,
  PRIMARY KEY (ciclo_id, usuario_id)
);

CREATE TABLE IF NOT EXISTS pulso_editores (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ciclo_id     uuid NOT NULL REFERENCES pulso_ciclos(id),
  usuario_id   uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  ativo        boolean NOT NULL DEFAULT true,   -- tirar = false, com quem e quando; nada se apaga
  incluido_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  incluido_em  timestamptz NOT NULL DEFAULT now(),
  removido_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  removido_em  timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pulso_editor_ativo ON pulso_editores (ciclo_id, usuario_id) WHERE ativo;
CREATE INDEX IF NOT EXISTS idx_pulso_editor_usuario ON pulso_editores (usuario_id) WHERE ativo;

CREATE TABLE IF NOT EXISTS pulso_exportacoes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ciclo_id   uuid REFERENCES pulso_ciclos(id),   -- vazio = a lista de questionários
  usuario_id uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  formato    text NOT NULL CHECK (formato IN ('xlsx', 'pdf', 'pptx', 'lista')),
  criado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pulso_exportacoes_ciclo ON pulso_exportacoes (ciclo_id);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['pulso_ciclos', 'pulso_respostas', 'pulso_aparelhos', 'pulso_expectativas', 'pulso_editores', 'pulso_exportacoes'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
END $$;

-- ── Módulo e permissões ─────────────────────────────────────
-- Quem edita cria questionário. Quem só vê entra quando é convidado. Brigadista e pesquisador respondem pelo QR, sem tela.
INSERT INTO modulos (chave, nome, grupo, icone, rota, ordem, ativo)
VALUES ('pulso', 'Pulso da Equipe', 'Principal', 'pulso', '../pages/pulso.html', 50, true)
ON CONFLICT (chave) DO NOTHING;

INSERT INTO perfil_permissoes_padrao (perfil, modulo_id, nivel)
SELECT p::perfil_usuario, m.id, 'editar'::nivel_acesso
  FROM modulos m, unnest(ARRAY['super_admin', 'gestor', 'tecnico', 'secretario', 'diretor', 'chefe_departamento', 'gestor_uc', 'assistente_admin']) p
 WHERE m.chave = 'pulso'
ON CONFLICT (perfil, modulo_id) DO NOTHING;

-- ── Peças internas (sem EXECUTE para ninguém) ───────────────
CREATE OR REPLACE FUNCTION _pulso_aberto(c pulso_ciclos) RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT c.status = 'aberto' AND (c.fecha_em IS NULL OR now() < c.fecha_em)
$$;

CREATE OR REPLACE FUNCTION _pulso_n(p_ciclo uuid) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM pulso_respostas WHERE ciclo_id = p_ciclo
$$;

-- O resultado já pode ser visto? É a única conta disso no sistema.
CREATE OR REPLACE FUNCTION _pulso_liberado(c pulso_ciclos) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.status <> 'descartado' AND NOT _pulso_aberto(c) AND _pulso_n(c.id) >= 5
$$;

-- criador | coeditor | admin | nulo (não vê). Só conta ativa com o módulo.
CREATE OR REPLACE FUNCTION _pulso_papel(c pulso_ciclos) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL OR NOT coalesce(pode_ver('pulso'), false)
      OR NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = auth.uid() AND u.ativo) THEN NULL
    WHEN c.criado_por = auth.uid() THEN 'criador'
    WHEN EXISTS (SELECT 1 FROM pulso_editores e WHERE e.ciclo_id = c.id AND e.usuario_id = auth.uid() AND e.ativo) THEN 'coeditor'
    WHEN is_super_admin() THEN 'admin' END
$$;

-- Lê o questionário (com trava, para gravar) e confere o papel.
CREATE OR REPLACE FUNCTION _pulso_exigir(p_ciclo uuid, p_papeis text[]) RETURNS pulso_ciclos LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos;
BEGIN
  SELECT * INTO c FROM pulso_ciclos WHERE id = p_ciclo AND status <> 'descartado' FOR UPDATE;
  IF NOT FOUND OR NOT coalesce(_pulso_papel(c) = ANY (p_papeis), false) THEN
    RAISE EXCEPTION 'pulso: Você não pode fazer isso neste questionário.' USING ERRCODE = '42501';
  END IF;
  RETURN c;
END $$;

CREATE OR REPLACE FUNCTION _pulso_perguntas_padrao() RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT '[
    {"chave":"q1","tipo":"escala","tema":"Propósito","texto":"Tenho clareza de como o meu trabalho contribui para os resultados da Secretaria.","obrigatoria":true,"indice":true,"invertida":false},
    {"chave":"q2","tipo":"escala","tema":"Dedicação","texto":"Nas últimas semanas, me dediquei ao trabalho além do mínimo necessário.","obrigatoria":true,"indice":true,"invertida":false},
    {"chave":"q3","tipo":"escala","tema":"Mesma direção","texto":"Sinto que a equipe está remando na mesma direção, com as mesmas prioridades.","obrigatoria":true,"indice":true,"invertida":false},
    {"chave":"q4","tipo":"escala","tema":"Confiança","texto":"Posso discordar, errar ou pedir ajuda nesta equipe sem receio.","obrigatoria":true,"indice":true,"invertida":false},
    {"chave":"q5","tipo":"escala","tema":"Condições","texto":"Tenho o que preciso (informação, decisões, ferramentas) para fazer bem o meu trabalho.","obrigatoria":true,"indice":true,"invertida":false},
    {"chave":"q6","tipo":"nps","tema":"Recomendação","texto":"De 0 a 10, quanto você recomendaria trabalhar nesta equipe a um colega?","obrigatoria":true},
    {"chave":"texto","tipo":"texto","tema":"Uma mudança","texto":"Se você pudesse mudar UMA coisa na forma como a equipe trabalha no próximo mês, qual seria?","obrigatoria":false}
  ]'::jsonb
$$;

-- Secretaria, diretorias e departamentos em uso hoje, mais quem trabalha em campo. Divisão e setor menor respondem
-- pelo departamento: sozinhos, quase nunca chegariam a 5.
CREATE OR REPLACE FUNCTION _pulso_setores() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT jsonb_agg(jsonb_build_object('chave', sigla, 'nome', nome) ORDER BY sigla)
                     FROM unidades_organizacionais WHERE ativo AND tipo::text IN ('secretaria', 'diretoria', 'departamento')), '[]'::jsonb)
    || '[{"chave":"_brigadas","nome":"Brigadas"},{"chave":"_monitores","nome":"Monitores do Biomonitor"},{"chave":"_outro","nome":"Outro setor ou prefiro não dizer"}]'::jsonb
$$;

-- Confere e arruma a lista de perguntas.
CREATE OR REPLACE FUNCTION _pulso_validar_perguntas(p jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE v jsonb := '[]'; usadas text[] := '{}'; q jsonb; o jsonb; i int := 0; v_tipo text; v_chave text; v_texto text; v_tema text; v_ops text[];
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'array' OR jsonb_array_length(p) = 0 THEN RAISE EXCEPTION 'pulso: Inclua ao menos uma pergunta.'; END IF;
  IF jsonb_array_length(p) > 40 THEN RAISE EXCEPTION 'pulso: São no máximo 40 perguntas.'; END IF;
  FOR q IN SELECT * FROM jsonb_array_elements(p) LOOP
    i := i + 1;
    IF jsonb_typeof(q) <> 'object' THEN RAISE EXCEPTION 'pulso: A pergunta % não foi entendida.', i; END IF;
    v_tipo := coalesce(q->>'tipo', ''); v_chave := coalesce(q->>'chave', '');
    v_texto := btrim(coalesce(q->>'texto', '')); v_tema := btrim(coalesce(q->>'tema', ''));
    IF v_tipo NOT IN ('escala', 'nps', 'escolha', 'texto') THEN RAISE EXCEPTION 'pulso: Escolha o tipo da pergunta %.', i; END IF;
    IF v_chave !~ '^[a-z][a-z0-9_]{0,30}$' OR v_chave = ANY (usadas) THEN RAISE EXCEPTION 'pulso: O código da pergunta % não serve ou está repetido.', i; END IF;
    usadas := usadas || v_chave;
    IF length(v_texto) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'pulso: O texto da pergunta % deve ter de 3 a 300 letras.', i; END IF;
    IF length(v_tema) > 40 THEN RAISE EXCEPTION 'pulso: O tema da pergunta % passa de 40 letras.', i; END IF;
    o := jsonb_build_object('chave', v_chave, 'tipo', v_tipo, 'tema', coalesce(nullif(v_tema, ''), 'Pergunta ' || i), 'texto', v_texto,
                            'obrigatoria', coalesce((q->>'obrigatoria')::boolean, v_tipo <> 'texto'));
    IF v_tipo = 'escala' THEN
      o := o || jsonb_build_object('indice', coalesce((q->>'indice')::boolean, true), 'invertida', coalesce((q->>'invertida')::boolean, false));
    ELSIF v_tipo = 'escolha' THEN
      IF jsonb_typeof(q->'opcoes') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'pulso: A pergunta % precisa de 2 a 10 opções.', i; END IF;
      v_ops := ARRAY(SELECT btrim(x) FROM jsonb_array_elements_text(q->'opcoes') WITH ORDINALITY t(x, n) ORDER BY n);
      IF cardinality(v_ops) NOT BETWEEN 2 AND 10 THEN RAISE EXCEPTION 'pulso: A pergunta % precisa de 2 a 10 opções.', i; END IF;
      IF EXISTS (SELECT 1 FROM unnest(v_ops) x WHERE length(x) NOT BETWEEN 1 AND 80) THEN RAISE EXCEPTION 'pulso: Há opção vazia ou comprida demais na pergunta %.', i; END IF;
      IF (SELECT count(DISTINCT lower(x)) FROM unnest(v_ops) x) < cardinality(v_ops) THEN RAISE EXCEPTION 'pulso: Há opção repetida na pergunta %.', i; END IF;
      o := o || jsonb_build_object('opcoes', to_jsonb(v_ops));
    END IF;
    v := v || jsonb_build_array(o);
  END LOOP;
  RETURN v;
END $$;

-- ── Quem responde (QR, sem conta) ───────────────────────────
CREATE OR REPLACE FUNCTION pulso_publico_ciclo(p_token text, p_aparelho text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos;
BEGIN
  SELECT * INTO c FROM pulso_ciclos WHERE token = p_token AND status <> 'descartado';
  IF NOT FOUND THEN RETURN jsonb_build_object('encontrado', false); END IF;
  IF NOT _pulso_aberto(c) THEN RETURN jsonb_build_object('encontrado', true, 'aberto', false, 'titulo', c.titulo); END IF;
  RETURN jsonb_build_object('encontrado', true, 'aberto', true, 'titulo', c.titulo, 'perguntas', c.perguntas, 'setores', c.setores,
    'ja_respondeu', EXISTS (SELECT 1 FROM pulso_aparelhos a WHERE a.ciclo_id = c.id AND a.resumo = encode(sha256(convert_to(c.id::text || ':' || p_aparelho, 'UTF8')), 'hex')));
END $$;

-- Grava a resposta e o aparelho na mesma transação, em tabelas que não se ligam. Chave desconhecida é ignorada.
CREATE OR REPLACE FUNCTION pulso_publico_responder(p_token text, p_aparelho text, p_setor text, p_respostas jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos; q jsonb; b jsonb; t text; n int; v jsonb := '{}';
BEGIN
  SELECT * INTO c FROM pulso_ciclos WHERE token = p_token AND status <> 'descartado' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'pulso: Este QR Code não corresponde a nenhum questionário.' USING HINT = 'inexistente'; END IF;
  IF NOT _pulso_aberto(c) THEN RAISE EXCEPTION 'pulso: Este questionário já foi encerrado.' USING HINT = 'encerrado'; END IF;
  IF p_aparelho IS NULL OR length(p_aparelho) NOT BETWEEN 16 AND 100 THEN RAISE EXCEPTION 'pulso: Não foi possível reconhecer este aparelho. Recarregue a página.' USING HINT = 'aparelho'; END IF;
  -- 1.000 respostas é muito mais do que a Secretaria tem de gente: só freia quem tente encher o banco
  IF _pulso_n(c.id) >= 1000 THEN RAISE EXCEPTION 'pulso: Este questionário não recebe mais respostas.' USING HINT = 'encerrado'; END IF;
  IF jsonb_array_length(c.setores) = 0 THEN p_setor := NULL;
  ELSIF NOT coalesce((SELECT bool_or(s->>'chave' = p_setor) FROM jsonb_array_elements(c.setores) s), false) THEN
    RAISE EXCEPTION 'pulso: Escolha o seu setor.' USING HINT = 'setor';
  END IF;
  IF jsonb_typeof(p_respostas) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'pulso: Responda às perguntas obrigatórias.' USING HINT = 'resposta'; END IF;

  FOR q IN SELECT * FROM jsonb_array_elements(c.perguntas) LOOP
    b := p_respostas->(q->>'chave');
    t := btrim(coalesce(b #>> '{}', ''));
    IF t = '' THEN
      IF (q->>'obrigatoria')::boolean THEN RAISE EXCEPTION 'pulso: Responda às perguntas obrigatórias.' USING HINT = 'resposta'; END IF;
      CONTINUE;
    END IF;
    IF q->>'tipo' = 'texto' THEN
      IF jsonb_typeof(b) <> 'string' OR length(t) > 1000 THEN RAISE EXCEPTION 'pulso: O comentário passou de 1.000 letras.' USING HINT = 'resposta'; END IF;
      v := v || jsonb_build_object(q->>'chave', t);
    ELSE
      IF t !~ '^\d{1,2}$' THEN RAISE EXCEPTION 'pulso: Uma das respostas não foi entendida.' USING HINT = 'resposta'; END IF;
      n := t::int;
      IF (q->>'tipo' = 'escala' AND n NOT BETWEEN 1 AND 5) OR (q->>'tipo' = 'nps' AND n > 10) OR (q->>'tipo' = 'escolha' AND n >= jsonb_array_length(q->'opcoes')) THEN
        RAISE EXCEPTION 'pulso: Uma das respostas não foi entendida.' USING HINT = 'resposta';
      END IF;
      v := v || jsonb_build_object(q->>'chave', n);
    END IF;
  END LOOP;

  INSERT INTO pulso_aparelhos (ciclo_id, resumo) VALUES (c.id, encode(sha256(convert_to(c.id::text || ':' || p_aparelho, 'UTF8')), 'hex')) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'pulso: Este aparelho já respondeu a este questionário.' USING HINT = 'ja_respondeu'; END IF;
  INSERT INTO pulso_respostas (ciclo_id, setor, respostas) VALUES (c.id, p_setor, v);
  RETURN jsonb_build_object('ok', true);
END $$;

-- ── Contas ──────────────────────────────────────────────────
-- Escala: média, média ajustada (frase negativa = 6 − média), dispersão e quantos em cada ponto. Nota: eNPS (9–10 menos 0–6).
-- Comprometimento = média ajustada das escalas que contam no índice, de 0 a 100. Sintonia = 100 − dispersão média ÷ 2 × 100.
-- p_setores nulo = todos. Quem chama já conferiu se pode mostrar.
CREATE OR REPLACE FUNCTION _pulso_metricas(p_ciclo uuid, p_setores text[]) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE q jsonb; k text; m record; v_por jsonb := '{}'; v_n int; v_topo int; v_conta jsonb; s_media numeric := 0; s_disp numeric := 0; n_ind int := 0; v_enps numeric; v_ajust numeric;
BEGIN
  SELECT count(*) INTO v_n FROM pulso_respostas WHERE ciclo_id = p_ciclo AND (p_setores IS NULL OR setor = ANY (p_setores));
  FOR q IN SELECT * FROM jsonb_array_elements((SELECT perguntas FROM pulso_ciclos WHERE id = p_ciclo)) LOOP
    k := q->>'chave';
    IF q->>'tipo' = 'texto' THEN
      v_por := v_por || jsonb_build_object(k, jsonb_build_object('n', (SELECT count(*) FROM pulso_respostas WHERE ciclo_id = p_ciclo AND (p_setores IS NULL OR setor = ANY (p_setores)) AND respostas ? k)));
      CONTINUE;
    END IF;
    v_topo := CASE q->>'tipo' WHEN 'escala' THEN 5 WHEN 'nps' THEN 10 ELSE jsonb_array_length(q->'opcoes') - 1 END;
    WITH x AS (SELECT (respostas->>k)::int v FROM pulso_respostas WHERE ciclo_id = p_ciclo AND (p_setores IS NULL OR setor = ANY (p_setores)) AND respostas ? k)
    SELECT count(*) n, avg(v) media, stddev_pop(v) disp, count(*) FILTER (WHERE v >= 9) - count(*) FILTER (WHERE v <= 6) saldo,
           (SELECT jsonb_agg((SELECT count(*) FROM x WHERE x.v = g) ORDER BY g) FROM generate_series(CASE WHEN q->>'tipo' = 'escala' THEN 1 ELSE 0 END, v_topo) g) conta
      INTO m FROM x;
    IF q->>'tipo' = 'escala' THEN
      v_ajust := CASE WHEN (q->>'invertida')::boolean THEN 6 - m.media ELSE m.media END;
      v_por := v_por || jsonb_build_object(k, jsonb_build_object('n', m.n, 'media', round(m.media, 2), 'media_ajustada', round(v_ajust, 2), 'dispersao', round(m.disp, 2), 'conta', m.conta));
      IF (q->>'indice')::boolean AND m.n > 0 THEN s_media := s_media + v_ajust; s_disp := s_disp + m.disp; n_ind := n_ind + 1; END IF;
    ELSIF q->>'tipo' = 'nps' THEN
      v_por := v_por || jsonb_build_object(k, jsonb_build_object('n', m.n, 'media', round(m.media, 2), 'enps', round(m.saldo * 100.0 / nullif(m.n, 0)), 'conta', m.conta));
      IF v_enps IS NULL AND m.n > 0 THEN v_enps := round(m.saldo * 100.0 / m.n); END IF;
    ELSE
      v_por := v_por || jsonb_build_object(k, jsonb_build_object('n', m.n, 'conta', m.conta));
    END IF;
  END LOOP;
  RETURN jsonb_build_object('n', v_n, 'enps', v_enps, 'por_pergunta', v_por,
    'comprometimento', CASE WHEN n_ind > 0 THEN round((s_media / n_ind - 1) / 4 * 100) END,
    'sintonia', CASE WHEN n_ind > 0 THEN greatest(0, round(100 - s_disp / n_ind / 2 * 100)) END);
END $$;

-- De um setor só saem médias: quantos marcaram cada ponto, escolha única e comentário apontariam pessoas num grupo pequeno.
CREATE OR REPLACE FUNCTION _pulso_metricas_setor(c pulso_ciclos, p_nome text, p_setores text[]) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('setor', p_nome) || m || jsonb_build_object('por_pergunta',
           (SELECT coalesce(jsonb_object_agg(q->>'chave', (m->'por_pergunta'->(q->>'chave')) - 'conta'), '{}') FROM jsonb_array_elements(c.perguntas) q WHERE q->>'tipo' IN ('escala', 'nps')))
    FROM (SELECT _pulso_metricas(c.id, p_setores) m) x
$$;

-- Setores que podem aparecer. Os pequenos vão para "Demais setores"; se somarem de 1 a 4, o menor dos grandes entra com eles.
CREATE OR REPLACE FUNCTION _pulso_por_setor(c pulso_ciclos) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v jsonb := '[]'; grandes text[]; pequenos text[]; n_peq int; s text;
BEGIN
  SELECT coalesce(array_agg(setor ORDER BY n DESC, setor) FILTER (WHERE n >= 5), '{}'), coalesce(array_agg(setor) FILTER (WHERE n < 5), '{}'), coalesce(sum(n) FILTER (WHERE n < 5), 0)
    INTO grandes, pequenos, n_peq FROM (SELECT setor, count(*) n FROM pulso_respostas WHERE ciclo_id = c.id AND setor IS NOT NULL GROUP BY setor) x;
  IF n_peq BETWEEN 1 AND 4 AND cardinality(grandes) > 0 THEN
    pequenos := pequenos || grandes[cardinality(grandes)];
    grandes := grandes[1:cardinality(grandes) - 1];
  END IF;
  IF cardinality(grandes) = 0 THEN RETURN v; END IF;   -- sobraria um bloco só, igual ao total
  FOREACH s IN ARRAY grandes LOOP v := v || jsonb_build_array(_pulso_metricas_setor(c, s, ARRAY[s])); END LOOP;
  IF cardinality(pequenos) > 0 THEN v := v || jsonb_build_array(_pulso_metricas_setor(c, '_demais', pequenos)); END IF;
  RETURN v;
END $$;

CREATE OR REPLACE FUNCTION _pulso_resumo(c pulso_ciclos) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', c.id, 'titulo', c.titulo, 'token', c.token, 'aberto', _pulso_aberto(c), 'liberado', _pulso_liberado(c), 'papel', _pulso_papel(c),
    'fecha_em', c.fecha_em, 'encerrado_em', CASE WHEN NOT _pulso_aberto(c) THEN coalesce(c.encerrado_em, c.fecha_em) END, 'criado_em', c.criado_em,
    'esperados', c.esperados, 'pergunta_setor', jsonb_array_length(c.setores) > 0, 'n_perguntas', jsonb_array_length(c.perguntas), 'n', _pulso_n(c.id),
    'autor', (SELECT nome_completo FROM usuarios WHERE id = c.criado_por),
    'indices', CASE WHEN _pulso_liberado(c) THEN _pulso_metricas(c.id, NULL) - 'por_pergunta' - 'n' END)
$$;

-- ── Tela de gestão ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION pulso_lista() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(_pulso_resumo(c) ORDER BY c.criado_em DESC), '[]'::jsonb) FROM pulso_ciclos c WHERE c.status <> 'descartado' AND _pulso_papel(c) IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION pulso_detalhe(p_ciclo uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos; r jsonb;
BEGIN
  SELECT * INTO c FROM pulso_ciclos WHERE id = p_ciclo AND status <> 'descartado';
  IF NOT FOUND OR _pulso_papel(c) IS NULL THEN RETURN NULL; END IF;
  r := _pulso_resumo(c) || jsonb_build_object('perguntas', c.perguntas, 'setores', c.setores,
    'minha_expectativa', (SELECT valores FROM pulso_expectativas WHERE ciclo_id = c.id AND usuario_id = auth.uid()),
    'editores', (SELECT coalesce(jsonb_agg(u.nome_completo ORDER BY u.nome_completo), '[]') FROM pulso_editores e JOIN usuarios u ON u.id = e.usuario_id WHERE e.ciclo_id = c.id AND e.ativo));
  IF NOT _pulso_liberado(c) THEN RETURN r; END IF;
  RETURN r || jsonb_build_object(
    'geral', _pulso_metricas(c.id, NULL),
    'por_setor', _pulso_por_setor(c),
    'expectativa', (SELECT jsonb_object_agg(k, round(m, 2)) FROM (SELECT e.key k, avg((e.value #>> '{}')::numeric) m FROM pulso_expectativas x, jsonb_each(x.valores) e WHERE x.ciclo_id = c.id GROUP BY e.key) y),
    -- comentários embaralhados e sem setor
    'textos', (SELECT jsonb_object_agg(q->>'chave', coalesce((SELECT jsonb_agg(respostas->>(q->>'chave') ORDER BY random()) FROM pulso_respostas WHERE ciclo_id = c.id AND respostas ? (q->>'chave')), '[]'::jsonb))
                 FROM jsonb_array_elements(c.perguntas) q WHERE q->>'tipo' = 'texto'));
END $$;

-- Contador da tela do QR: só o número.
CREATE OR REPLACE FUNCTION pulso_contagem(p_ciclo uuid) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _pulso_n(c.id) FROM pulso_ciclos c WHERE c.id = p_ciclo AND c.status <> 'descartado' AND _pulso_papel(c) IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION pulso_criar(p_titulo text, p_setor boolean, p_esperados integer, p_fecha_em timestamptz, p_copiar_de uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid; o pulso_ciclos; v_perg jsonb := _pulso_perguntas_padrao();
BEGIN
  IF NOT coalesce(pode_editar('pulso'), false) OR NOT EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid() AND ativo) THEN
    RAISE EXCEPTION 'pulso: Seu acesso não permite criar questionário.' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(coalesce(p_titulo, ''))) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'pulso: O título deve ter de 3 a 120 letras.'; END IF;
  IF p_esperados NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'pulso: As pessoas esperadas vão de 1 a 1.000.'; END IF;
  IF p_fecha_em <= now() THEN RAISE EXCEPTION 'pulso: A data para encerrar já passou.'; END IF;
  IF p_copiar_de IS NOT NULL THEN
    SELECT * INTO o FROM pulso_ciclos WHERE id = p_copiar_de;
    IF NOT FOUND OR _pulso_papel(o) IS NULL THEN RAISE EXCEPTION 'pulso: Você não pode copiar esse questionário.' USING ERRCODE = '42501'; END IF;
    v_perg := o.perguntas;
  END IF;
  INSERT INTO pulso_ciclos (titulo, perguntas, setores, esperados, fecha_em, criado_por)
  VALUES (btrim(p_titulo), v_perg, CASE WHEN coalesce(p_setor, true) THEN _pulso_setores() ELSE '[]' END, p_esperados, p_fecha_em, auth.uid()) RETURNING id INTO v;
  RETURN v;
END $$;

-- Título, setor, pessoas esperadas e prazo: só até a 1ª resposta. O que as pessoas leram não muda depois.
CREATE OR REPLACE FUNCTION pulso_alterar(p_ciclo uuid, p_titulo text, p_setor boolean, p_esperados integer, p_fecha_em timestamptz) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos := _pulso_exigir(p_ciclo, ARRAY['criador', 'coeditor']);
BEGIN
  IF _pulso_n(c.id) > 0 THEN RAISE EXCEPTION 'pulso: O questionário já recebeu resposta e não muda mais. Crie um novo com estas perguntas.'; END IF;
  IF length(btrim(coalesce(p_titulo, ''))) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'pulso: O título deve ter de 3 a 120 letras.'; END IF;
  IF p_esperados NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'pulso: As pessoas esperadas vão de 1 a 1.000.'; END IF;
  IF p_fecha_em <= now() THEN RAISE EXCEPTION 'pulso: A data para encerrar já passou.'; END IF;
  UPDATE pulso_ciclos SET titulo = btrim(p_titulo), esperados = p_esperados, fecha_em = p_fecha_em, atualizado_em = now(),
    setores = CASE WHEN NOT coalesce(p_setor, true) THEN '[]' WHEN jsonb_array_length(setores) = 0 THEN _pulso_setores() ELSE setores END
   WHERE id = c.id;
END $$;

CREATE OR REPLACE FUNCTION pulso_salvar_perguntas(p_ciclo uuid, p_perguntas jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos := _pulso_exigir(p_ciclo, ARRAY['criador', 'coeditor']);
BEGIN
  IF _pulso_n(c.id) > 0 THEN RAISE EXCEPTION 'pulso: O questionário já recebeu resposta e as perguntas não mudam mais. Crie um novo com estas perguntas.'; END IF;
  UPDATE pulso_ciclos SET perguntas = _pulso_validar_perguntas(p_perguntas), atualizado_em = now() WHERE id = c.id;
END $$;

CREATE OR REPLACE FUNCTION pulso_perguntas_padrao() RETURNS jsonb LANGUAGE sql STABLE SET search_path = public SECURITY DEFINER AS $$ SELECT _pulso_perguntas_padrao() $$;

-- encerrar | reabrir | descartar. Reabrir só enquanto o resultado não apareceu; descartar só sem nenhuma resposta.
CREATE OR REPLACE FUNCTION pulso_situacao(p_ciclo uuid, p_acao text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos := _pulso_exigir(p_ciclo, ARRAY['criador', 'coeditor', 'admin']); n int := _pulso_n(p_ciclo);
BEGIN
  IF p_acao = 'encerrar' THEN
    IF NOT _pulso_aberto(c) THEN RAISE EXCEPTION 'pulso: O questionário já está encerrado.'; END IF;
    UPDATE pulso_ciclos SET status = 'encerrado', encerrado_em = now(), atualizado_em = now() WHERE id = c.id;
  ELSIF p_acao = 'reabrir' THEN
    IF _pulso_aberto(c) THEN RAISE EXCEPTION 'pulso: O questionário já está aberto.'; END IF;
    IF n >= 5 THEN RAISE EXCEPTION 'pulso: O resultado já apareceu, então o questionário não reabre. Crie um novo com estas perguntas.'; END IF;
    UPDATE pulso_ciclos SET status = 'aberto', encerrado_em = NULL, atualizado_em = now(), fecha_em = CASE WHEN fecha_em > now() THEN fecha_em END WHERE id = c.id;
  ELSIF p_acao = 'descartar' THEN
    IF n > 0 THEN RAISE EXCEPTION 'pulso: Questionário com resposta não se descarta. Encerre.'; END IF;
    UPDATE pulso_ciclos SET status = 'descartado', atualizado_em = now() WHERE id = c.id;
  ELSE RAISE EXCEPTION 'pulso: Ação desconhecida.'; END IF;
END $$;

-- A média que cada um espera, antes de ver o resultado.
CREATE OR REPLACE FUNCTION pulso_salvar_expectativa(p_ciclo uuid, p_valores jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos := _pulso_exigir(p_ciclo, ARRAY['criador', 'coeditor', 'admin']); q jsonb; n numeric; v jsonb := '{}';
BEGIN
  IF _pulso_liberado(c) THEN RAISE EXCEPTION 'pulso: O resultado já apareceu. A expectativa se registra antes.'; END IF;
  FOR q IN SELECT x FROM jsonb_array_elements(c.perguntas) x WHERE x->>'tipo' = 'escala' LOOP
    n := (p_valores->>(q->>'chave'))::numeric;
    IF n IS NULL THEN CONTINUE; END IF;
    IF n NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'pulso: A expectativa vai de 1 a 5.'; END IF;
    v := v || jsonb_build_object(q->>'chave', round(n, 1));
  END LOOP;
  INSERT INTO pulso_expectativas (ciclo_id, usuario_id, valores) VALUES (c.id, auth.uid(), v) ON CONFLICT (ciclo_id, usuario_id) DO UPDATE SET valores = excluded.valores;
END $$;

-- ── Quem mais acompanha (até 5) ─────────────────────────────
CREATE OR REPLACE FUNCTION pulso_editores_ver(p_ciclo uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos; v_gere boolean;
BEGIN
  SELECT * INTO c FROM pulso_ciclos WHERE id = p_ciclo AND status <> 'descartado';
  IF NOT FOUND OR _pulso_papel(c) IS NULL THEN RETURN NULL; END IF;
  v_gere := _pulso_papel(c) IN ('criador', 'admin');
  RETURN jsonb_build_object('pode', v_gere, 'maximo', 5,
    'editores', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'nome', u.nome_completo) ORDER BY u.nome_completo), '[]') FROM pulso_editores e JOIN usuarios u ON u.id = e.usuario_id WHERE e.ciclo_id = c.id AND e.ativo),
    'pessoas', CASE WHEN v_gere THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'nome', u.nome_completo) ORDER BY u.nome_completo), '[]') FROM usuarios u
                 WHERE u.ativo AND u.id IS DISTINCT FROM c.criado_por AND nivel_efetivo(u.id, 'pulso') IN ('visualizar', 'editar')) END);
END $$;

CREATE OR REPLACE FUNCTION pulso_editores_salvar(p_ciclo uuid, p_pessoas uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos := _pulso_exigir(p_ciclo, ARRAY['criador', 'admin']); v uuid[] := ARRAY(SELECT DISTINCT x FROM unnest(coalesce(p_pessoas, '{}')) x WHERE x IS NOT NULL AND x IS DISTINCT FROM c.criado_por); novos uuid[];
BEGIN
  IF cardinality(v) > 5 THEN RAISE EXCEPTION 'pulso: São no máximo 5 pessoas.'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(v) x WHERE NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = x AND u.ativo AND nivel_efetivo(u.id, 'pulso') IN ('visualizar', 'editar'))) THEN
    RAISE EXCEPTION 'pulso: Só quem tem conta ativa e acesso ao Pulso pode acompanhar.';
  END IF;
  UPDATE pulso_editores SET ativo = false, removido_por = auth.uid(), removido_em = now() WHERE ciclo_id = c.id AND ativo AND NOT (usuario_id = ANY (v));
  novos := ARRAY(SELECT x FROM unnest(v) x WHERE NOT EXISTS (SELECT 1 FROM pulso_editores e WHERE e.ciclo_id = c.id AND e.usuario_id = x AND e.ativo));
  INSERT INTO pulso_editores (ciclo_id, usuario_id, incluido_por) SELECT c.id, x, auth.uid() FROM unnest(novos) x;
  INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
  SELECT 'sistema', 'Pulso: você foi incluído(a) em "' || left(c.titulo, 80) || '"', (SELECT nome_completo FROM usuarios WHERE id = auth.uid()) || ' deu a você acesso para editar o questionário e ver o resultado.',
         x, auth.uid(), jsonb_build_object('modulo', 'pulso', 'subtipo', 'pulso_convite', 'pulso_id', c.id)
    FROM unnest(novos) x WHERE x IS DISTINCT FROM auth.uid();
END $$;

-- ── Exportar: só o que a tela já mostra, e fica registrado ──
CREATE OR REPLACE FUNCTION pulso_exportar(p_ciclo uuid, p_formato text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos := _pulso_exigir(p_ciclo, ARRAY['criador', 'coeditor', 'admin']);
BEGIN
  IF coalesce(p_formato, '') NOT IN ('xlsx', 'pdf', 'pptx') THEN RAISE EXCEPTION 'pulso: Formato desconhecido.'; END IF;
  IF NOT _pulso_liberado(c) THEN RAISE EXCEPTION 'pulso: Não há resultado para exportar. Ele aparece com 5 respostas ou mais, depois de encerrar.'; END IF;
  INSERT INTO pulso_exportacoes (ciclo_id, usuario_id, formato) VALUES (c.id, auth.uid(), p_formato);
  RETURN pulso_detalhe(c.id) || jsonb_build_object('exportado_por', (SELECT nome_completo FROM usuarios WHERE id = auth.uid()), 'exportado_em', now());
END $$;

CREATE OR REPLACE FUNCTION pulso_exportar_lista() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(pode_ver('pulso'), false) THEN RAISE EXCEPTION 'pulso: Seu acesso não permite exportar.' USING ERRCODE = '42501'; END IF;
  INSERT INTO pulso_exportacoes (usuario_id, formato) VALUES (auth.uid(), 'lista');
  RETURN pulso_lista();
END $$;

-- ── Quem executa o quê ──────────────────────────────────────
-- O projeto dá EXECUTE ao visitante em toda função nova: aqui tudo é fechado e só o necessário reabre.
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pulso\_%' OR proname LIKE 'pulso\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pulso\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pulso\_publico\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon', f);
  END LOOP;
END $$;

-- ── Sino: o aviso do convite leva ao questionário ───────────
DO $$ DECLARE d text := pg_get_functiondef('public.sino_resumo(integer)'::regprocedure); BEGIN
  IF d LIKE '%pulso_id%' THEN RETURN; END IF;
  IF d NOT LIKE '%''pesquisa_id'', m.meta->>''pesquisa_id'')%' THEN RAISE EXCEPTION '447: sino_resumo não é a que esta migration conhece'; END IF;
  EXECUTE replace(d, '''pesquisa_id'', m.meta->>''pesquisa_id'')', '''pesquisa_id'', m.meta->>''pesquisa_id'', ''pulso_id'', m.meta->>''pulso_id'')');
END $$;

-- ── LGPD ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, tabelas, finalidade, base_legal, base_legal_detalhe, categorias_titulares, categorias_dados, origem, origem_detalhe,
  dado_sensivel, dado_de_menor, alto_risco, compartilhamento, transferencia_internacional, retencao_criterio, observacoes)
SELECT 'TRAT-027', 'Pulso da Equipe', 'nucleo', ARRAY['pulso_ciclos', 'pulso_respostas', 'pulso_aparelhos', 'pulso_expectativas', 'pulso_editores', 'pulso_exportacoes'],
  'Ouvir a equipe sobre as condições de trabalho e o andamento dos setores, para ajustar a gestão.', 'politica_publica',
  'Art. 7º, III, com o art. 23: gestão de pessoas pela administração pública. A resposta é anônima (art. 12) e não identifica quem respondeu.',
  ARRAY['servidores e colaboradores da Secretaria', 'brigadistas, monitores e motoristas'],
  ARRAY['setor escolhido por quem responde', 'percepções sobre o trabalho, sem nome, data nem hora', 'comentário livre (pode identificar pelo que a pessoa escreve)', 'resumo de um número sorteado no aparelho, só para barrar resposta repetida', 'quem criou, acompanha e exportou o questionário'],
  'coleta_direta', 'Página aberta pelo QR Code, sem conta.', false, false, false,
  'Uso interno: quem criou o questionário, até 5 pessoas que ela convida e o Super Admin. Operadores: Supabase e Vercel.', true,
  'As respostas ficam enquanto a comparação entre questionários for útil à gestão.',
  'Migration 447. Resultado só com 5 respostas ou mais e depois de encerrar; setor pequeno sai junto com outros; comentários embaralhados e sem setor; nenhuma leitura direta das tabelas; cada exportação fica registrada.'
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-027');
