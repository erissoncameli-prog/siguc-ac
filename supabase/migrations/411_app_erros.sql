-- 411: erros dos aplicativos de campo em Saúde do Sistema. O app (js/app-erros.js) guarda o erro no celular e envia quando há sinal.
-- Sem dado pessoal: não há usuário na linha, o aparelho é um número sorteado, e e-mail, números e textos entre aspas saem antes de gravar.
CREATE TABLE app_erros (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  app          text NOT NULL CHECK (app IN ('frota', 'brigadas', 'biomonitor', 'agua', 'socio', 'projetos', 'pesquisa')),
  versao       text NOT NULL,
  aparelho     uuid NOT NULL,
  assinatura   text NOT NULL,               -- mensagem + arquivo: a linha muda a cada versão, o erro não
  mensagem     text NOT NULL,
  onde         text NOT NULL,
  pilha        text,
  sistema      text,
  vezes        int  NOT NULL,
  primeira_em  timestamptz NOT NULL,
  ultima_em    timestamptz NOT NULL,
  recebido_em  timestamptz NOT NULL DEFAULT now(),
  resolvido_em timestamptz,
  UNIQUE (app, assinatura, versao, aparelho)
);
ALTER TABLE app_erros ENABLE ROW LEVEL SECURITY;   -- sem policy: só pelas funções abaixo
REVOKE ALL ON app_erros FROM anon, authenticated;

CREATE FUNCTION _app_erro_limpar(p text, p_max int) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT left(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''),
      '\?[^\s):]*', '', 'g'),                                                          -- parâmetros de endereço
      '[^\s@"''<>()]+@[^\s@"''<>()]+', '(e-mail)', 'g'),
      '[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}', '(id)', 'g'),
      '"[^"]*("|$)', '"…"', 'g'),                                                      -- trecho do que foi digitado ou recebido
      '''(?=[^'']*[^\w$.''-])[^'']*''', '''…''', 'g'),                                 -- 'nome_da_variavel' fica; texto com espaço, não
      '=\([^)]*\)', '=(…)', 'g'),                                                      -- (cpf)=(…) das mensagens do Postgres
      '\d+[.,]\d{3,}|\d(?:[ .\-/]?\d){6,}', '(número)', 'g'),                          -- coordenada, CPF, telefone, valor
    p_max)
$$;

CREATE FUNCTION app_erro_registrar(p_app text, p_aparelho uuid, p_sistema text, p_erros jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e record; v_msg text; v_onde text; v_ass text; v_versao text; v_num int[];
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre no aplicativo'; END IF;
  IF p_aparelho IS NULL OR jsonb_typeof(p_erros) <> 'array' THEN RETURN; END IF;
  DELETE FROM app_erros WHERE ultima_em < now() - interval '90 days';
  FOR e IN SELECT * FROM jsonb_to_recordset(p_erros) AS x(mensagem text, onde text, pilha text, versao text, vezes int, primeira timestamptz, ultima timestamptz) LIMIT 20 LOOP
    -- Freio: um defeito em série não enche o banco
    EXIT WHEN (SELECT count(*) FROM app_erros WHERE app = p_app AND recebido_em > now() - interval '1 day') >= 300;
    v_msg    := coalesce(nullif(btrim(_app_erro_limpar(e.mensagem, 300)), ''), 'sem descrição');
    v_onde   := _app_erro_limpar(e.onde, 80);
    v_versao := CASE WHEN e.versao ~ '^\d{1,4}\.\d{1,4}\.\d{1,4}$' THEN e.versao ELSE 'navegador' END;
    v_num    := CASE WHEN v_versao <> 'navegador' THEN string_to_array(v_versao, '.')::int[] END;
    v_ass    := md5(v_msg || '|' || regexp_replace(v_onde, ':\d+$', ''));
    INSERT INTO app_erros AS t (app, versao, aparelho, assinatura, mensagem, onde, pilha, sistema, vezes, primeira_em, ultima_em, resolvido_em)
    VALUES (p_app, v_versao, p_aparelho, v_ass, v_msg, v_onde, nullif(_app_erro_limpar(e.pilha, 1500), ''), _app_erro_limpar(p_sistema, 60),
      least(greatest(coalesce(e.vezes, 1), 1), 9999), least(coalesce(e.primeira, now()), now()), least(coalesce(e.ultima, now()), now()),
      -- Dado como resolvido, só reabre se aparecer numa versão mais nova: celular ainda não atualizado não desfaz a marca.
      (SELECT max(r.resolvido_em) FROM app_erros r WHERE r.app = p_app AND r.assinatura = v_ass AND r.resolvido_em IS NOT NULL
          AND r.versao <> 'navegador' AND string_to_array(r.versao, '.')::int[] >= v_num))
    ON CONFLICT (app, assinatura, versao, aparelho) DO UPDATE
      SET vezes = least(t.vezes + excluded.vezes, 999999), ultima_em = greatest(t.ultima_em, excluded.ultima_em), onde = excluded.onde, sistema = excluded.sistema,
          pilha = coalesce(excluded.pilha, t.pilha), resolvido_em = excluded.resolvido_em;
  END LOOP;
END $$;

CREATE FUNCTION app_erros_resumo(p_dias int DEFAULT 30) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT pode_ver('configuracoes') THEN RAISE EXCEPTION 'Sem permissão para ver os erros dos aplicativos'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY g.resolvido, g.ultima_em DESC), '[]') FROM (
    SELECT app, assinatura, max(mensagem) AS mensagem, sum(vezes) AS vezes, count(DISTINCT aparelho) AS aparelhos, min(primeira_em) AS primeira_em, max(ultima_em) AS ultima_em,
           bool_and(resolvido_em IS NOT NULL) AS resolvido, (array_agg(onde ORDER BY ultima_em DESC))[1] AS onde, (array_agg(pilha ORDER BY ultima_em DESC))[1] AS pilha,
           array_agg(DISTINCT versao) AS versoes, array_agg(DISTINCT sistema) AS sistemas
      FROM app_erros WHERE ultima_em > now() - make_interval(days => least(greatest(p_dias, 1), 90))
     GROUP BY app, assinatura ORDER BY bool_and(resolvido_em IS NOT NULL), max(ultima_em) DESC LIMIT 100) g);
END $$;

CREATE FUNCTION app_erros_resolver(p_app text, p_assinatura text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT pode_editar('configuracoes') THEN RAISE EXCEPTION 'Sem permissão para marcar como resolvido'; END IF;
  UPDATE app_erros SET resolvido_em = now() WHERE app = p_app AND assinatura = p_assinatura AND resolvido_em IS NULL;
END $$;

REVOKE ALL ON FUNCTION _app_erro_limpar(text, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app_erro_registrar(text, uuid, text, jsonb), app_erros_resumo(int), app_erros_resolver(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_erro_registrar(text, uuid, text, jsonb), app_erros_resumo(int), app_erros_resolver(text, text) TO authenticated;
