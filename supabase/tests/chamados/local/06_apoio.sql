-- Atalhos dos testes
CREATE FUNCTION eu(n int) RETURNS void LANGUAGE sql AS $$ SELECT set_config('t.uid', CASE WHEN n = 0 THEN '' ELSE '00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0') END, false) $$;
CREATE FUNCTION p(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
CREATE FUNCTION ok(c boolean, o text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF c IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', o; END IF; RAISE NOTICE 'ok  %', o; END $$;
CREATE FUNCTION recusa(q text, trecho text, o text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE m text; BEGIN
  BEGIN EXECUTE q; EXCEPTION WHEN OTHERS THEN m := SQLERRM; END;
  IF m IS NULL OR m NOT ILIKE '%' || trecho || '%' THEN RAISE EXCEPTION 'FALHOU: % (veio: %)', o, coalesce(m, 'nada, passou'); END IF;
  RAISE NOTICE 'ok  %', o;
END $$;
CREATE TABLE t (k text PRIMARY KEY, id uuid);
CREATE FUNCTION c(x text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM t WHERE k = x $$;
-- abre com um apelido
CREATE FUNCTION abre(k text, mais jsonb DEFAULT '{}') RETURNS void LANGUAGE sql AS $$ INSERT INTO t SELECT k, chamado_abrir(jsonb_build_object('titulo', 'Chamado ' || k, 'categoria', 'computador', 'impede', 0, 'afeta', 0) || mais) $$;
-- plpgsql de propósito: em SQL a chamada seria embutida e leria o retrato de antes da mudança feita na mesma linha
CREATE FUNCTION d(k text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN chamado_detalhe(c(k)); END $$;
CREATE FUNCTION faz(k text, acao text, p jsonb DEFAULT '{}') RETURNS uuid LANGUAGE plpgsql AS $$ BEGIN RETURN chamado_acao(c(k), acao, p); END $$;
CREATE FUNCTION txt(x text) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('texto', x) $$;
CREATE FUNCTION avisos(n int, s text) RETURNS bigint LANGUAGE sql AS $$ SELECT count(*) FROM notificacoes WHERE destinatario_id = p(n) AND meta->>'subtipo' = s $$;
CREATE FUNCTION ac(x text) RETURNS timestamptz LANGUAGE sql AS $$ SELECT x::timestamp AT TIME ZONE 'America/Rio_Branco' $$;
-- um bem no Patrimônio, sem passar pela tela dele
CREATE FUNCTION bem(k text, descr text, cat text, mais jsonb DEFAULT '{}') RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE e uuid := gen_random_uuid(); b uuid; BEGIN
  INSERT INTO pat_entradas (id, origem, origem_detalhe, registrado_por) VALUES (e, 'outra', 'Já estava na SEMA', p(7));
  INSERT INTO pat_bens (codigo, categoria, descricao, entrada_id, valor, adquirido_em, vida_util_meses, residual_pct, tombamento, serie, marca, situacao, setor_id) VALUES ('SEMA-' || lpad((SELECT count(*) + 1 FROM pat_bens)::text, 6, '0'), cat, descr, e, 100, '2026-01-10', 60, 10, mais->>'tombamento', mais->>'serie', mais->>'marca', 'sem_destino', (mais->>'setor')::uuid) RETURNING id INTO b;
  INSERT INTO t VALUES (k, b); RETURN b; END $$;
