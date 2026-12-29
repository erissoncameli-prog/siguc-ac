-- Atalhos dos testes
CREATE FUNCTION eu(n int, senha text DEFAULT '') RETURNS void LANGUAGE sql AS $$ SELECT set_config('t.uid', CASE WHEN n = 0 THEN '' ELSE '00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0') END, false), set_config('t.senha', senha, false) $$;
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
-- arquivo já enviado, com nome do jeito que a tela dá
CREATE FUNCTION arq(pasta uuid, n int, ext text DEFAULT 'jpg') RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text := pasta || '/' || md5(pasta::text || n)::uuid || '.' || ext; BEGIN
  IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE name = v) THEN INSERT INTO storage.objects (bucket_id, name) VALUES ('patrimonio', v); END IF; RETURN v; END $$;
CREATE FUNCTION linha(ent uuid, descr text, cat text, qtd int, valor numeric, proj text, item text, mais jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('descricao', descr, 'categoria', cat, 'quantidade', qtd, 'valor', valor, 'projeto', proj, 'item', item, 'fotos', jsonb_build_object('frente', arq(ent, 1))) || mais $$;
CREATE FUNCTION bem(cod int) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM pat_bens WHERE codigo = 'SEMA-' || lpad(cod::text, 6, '0') $$;
CREATE FUNCTION f(cod int) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN pat_bem(bem(cod)); END $$;
CREATE FUNCTION avisos(n int, s text) RETURNS bigint LANGUAGE sql AS $$ SELECT count(*) FROM notificacoes WHERE destinatario_id = p(n) AND meta->>'subtipo' = s $$;
CREATE FUNCTION plano(it text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN (SELECT x FROM jsonb_array_elements(pat_dados()->'plano') x WHERE x->>'item' = it); END $$;
