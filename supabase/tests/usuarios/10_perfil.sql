-- Só o Super Admin cadastra usuário e muda perfil (migration 437) e edita a conta dos outros (438).
-- Roda em PRODUÇÃO numa transação que termina com RAISE: nada fica gravado. Usa contas reais só para trocar de papel, sem mostrar quem são.
DO $$
DECLARE sup uuid; ges uuid; tec uuid; alvo uuid; f text := ''; r text;
  -- roda um comando como a pessoa e devolve: 'ok N' (linhas) ou o erro
BEGIN
  SELECT id INTO sup FROM usuarios WHERE perfil = 'super_admin' AND ativo LIMIT 1;
  SELECT id INTO ges FROM usuarios WHERE perfil = 'gestor' AND ativo LIMIT 1;
  SELECT id INTO tec FROM usuarios WHERE perfil = 'tecnico' AND ativo LIMIT 1;
  SELECT id INTO alvo FROM usuarios WHERE perfil = 'brigadista' AND ativo LIMIT 1;
  IF sup IS NULL OR ges IS NULL OR tec IS NULL OR alvo IS NULL THEN RAISE EXCEPTION 'FALHOU: falta conta para o teste'; END IF;
  CREATE FUNCTION pg_temp.como(quem uuid, cmd text) RETURNS text LANGUAGE plpgsql AS $f$
  DECLARE n int; s text;
  BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', quem, 'role', 'authenticated')::text, true);
    BEGIN
      SET LOCAL ROLE authenticated;
      EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; s := 'ok ' || n;
    EXCEPTION WHEN OTHERS THEN s := SQLSTATE; END;
    RESET ROLE;
    PERFORM set_config('request.jwt.claims', '', true);
    RETURN s;
  END $f$;

  r := pg_temp.como(tec, format('UPDATE usuarios SET perfil = ''super_admin'' WHERE id = %L', tec));
  IF r <> '42501' OR (SELECT perfil FROM usuarios WHERE id = tec) <> 'tecnico' THEN f := f || format('técnico mudou o próprio perfil (%s); ', r); END IF;
  r := pg_temp.como(ges, format('UPDATE usuarios SET perfil = ''super_admin'' WHERE id = %L', ges));
  IF r <> '42501' OR (SELECT perfil FROM usuarios WHERE id = ges) <> 'gestor' THEN f := f || format('gestor mudou o próprio perfil (%s); ', r); END IF;
  r := pg_temp.como(ges, format('UPDATE usuarios SET perfil = ''gestor'' WHERE id = %L', alvo));
  IF r <> 'ok 0' OR (SELECT perfil FROM usuarios WHERE id = alvo) <> 'brigadista' THEN f := f || format('gestor mudou o perfil de outro (%s); ', r); END IF;
  r := pg_temp.como(ges, format('INSERT INTO usuarios (id, nome_completo, email, perfil) VALUES (%L, ''Teste'', ''t437@exemplo.invalid'', ''visualizador'')', gen_random_uuid()));
  IF r <> '42501' THEN f := f || format('gestor cadastrou usuário (%s); ', r); END IF;
  r := pg_temp.como(ges, format('UPDATE usuarios SET cargo = ''Teste 437'', perfil = perfil WHERE id = %L', alvo));
  IF r <> 'ok 0' THEN f := f || format('gestor editou a conta de outro (%s); ', r); END IF;
  r := pg_temp.como(ges, format('UPDATE usuarios SET ativo = false WHERE id = %L', alvo));
  IF r <> 'ok 0' OR NOT (SELECT ativo FROM usuarios WHERE id = alvo) THEN f := f || format('gestor desativou outro (%s); ', r); END IF;
  -- o que continua
  r := pg_temp.como(tec, format('UPDATE usuarios SET deve_trocar_senha = false, ativo = false, email = ''x@exemplo.invalid'' WHERE id = %L', tec));
  IF r <> 'ok 1' OR NOT (SELECT ativo AND email <> 'x@exemplo.invalid' FROM usuarios WHERE id = tec) THEN f := f || format('própria conta: campos travados falharam (%s); ', r); END IF;
  r := pg_temp.como(sup, format('UPDATE usuarios SET perfil = ''tecnico'' WHERE id = %L', alvo));
  IF r <> 'ok 1' OR (SELECT perfil FROM usuarios WHERE id = alvo) <> 'tecnico' THEN f := f || format('Super Admin não muda perfil (%s); ', r); END IF;
  -- rotina do servidor, sem pessoa logada (acesso do brigadista e do motorista)
  UPDATE usuarios SET perfil = 'brigadista' WHERE id = alvo;
  IF (SELECT perfil FROM usuarios WHERE id = alvo) <> 'brigadista' THEN f := f || 'rotina do servidor travada; '; END IF;
  RAISE EXCEPTION '%', CASE WHEN f = '' THEN 'PASSOU (nada gravado)' ELSE 'FALHOU: ' || f END;
END $$;
