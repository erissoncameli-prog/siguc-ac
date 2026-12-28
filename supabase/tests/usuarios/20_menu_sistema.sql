-- O menu Sistema é só do Super Admin (migration 438).
-- Roda em PRODUÇÃO numa transação que termina com RAISE: nada fica gravado. Usa contas reais só para trocar de papel, sem mostrar quem são.
DO $$
DECLARE sup uuid; ges uuid; dir uuid; alvo uuid; cargo uuid; setor uuid; f text := ''; r text; quem record; sobra text;
BEGIN
  SELECT id INTO sup FROM usuarios WHERE perfil = 'super_admin' AND ativo LIMIT 1;
  SELECT id INTO ges FROM usuarios WHERE perfil = 'gestor' AND ativo LIMIT 1;
  SELECT id INTO dir FROM usuarios WHERE perfil = 'tecnico' AND ativo LIMIT 1;
  SELECT id INTO alvo FROM usuarios WHERE perfil = 'brigadista' AND ativo LIMIT 1;
  SELECT id INTO cargo FROM cargos LIMIT 1;
  SELECT id INTO setor FROM unidades_organizacionais WHERE ativo LIMIT 1;
  IF sup IS NULL OR ges IS NULL OR dir IS NULL OR alvo IS NULL OR cargo IS NULL OR setor IS NULL THEN RAISE EXCEPTION 'FALHOU: falta dado para o teste'; END IF;
  UPDATE usuarios SET perfil = 'diretor' WHERE id = dir;   -- hoje não há Diretor cadastrado; o teste empresta uma conta
  CREATE FUNCTION pg_temp.como(quem uuid, cmd text) RETURNS text LANGUAGE plpgsql AS $f$
  DECLARE n int; s text;
  BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', quem, 'role', 'authenticated')::text, true);
    BEGIN
      SET LOCAL ROLE authenticated;
      EXECUTE cmd; GET DIAGNOSTICS n = ROW_COUNT; s := CASE WHEN n > 0 THEN 'ok' ELSE 'nada' END;
    EXCEPTION WHEN OTHERS THEN s := SQLSTATE; END;
    RESET ROLE;
    PERFORM set_config('request.jwt.claims', '', true);
    RETURN s;
  END $f$;
  CREATE TEMP TABLE t_cmd (nome text, cmd text, so_super boolean);
  INSERT INTO t_cmd VALUES
    ('editar outra conta', format('UPDATE usuarios SET cargo = ''Teste 438'' WHERE id = %L', alvo), true),
    ('desativar outra conta', format('UPDATE usuarios SET ativo = false WHERE id = %L', alvo), true),
    ('ler o histórico de acessos dos outros', format('SELECT 1 FROM auditoria_acessos WHERE usuario_id IS DISTINCT FROM auth.uid() LIMIT 1'), true),
    ('registrar quem chefia', format('INSERT INTO cargo_ocupacoes (cargo_id, usuario_id, data_inicio, data_fim) VALUES (%L, %L, ''1990-01-01'', ''1990-01-02'')', cargo, alvo), true),
    ('mudar quem chefia', 'UPDATE cargo_ocupacoes SET data_inicio = data_inicio', true),
    ('registrar substituição', format('INSERT INTO delegacoes_temporarias (cargo_id, delegante_id, delegado_id, data_inicio, data_fim, motivo) VALUES (%L, %L, %L, ''1990-01-01'', ''1990-01-02'', ''ferias'')', cargo, sup, alvo), true),
    ('lotar alguém', format('INSERT INTO usuario_lotacoes (usuario_id, unidade_org_id, principal, data_inicio, data_fim) VALUES (%L, %L, false, ''1990-01-01'', ''1990-01-02'')', alvo, setor), true),
    ('ler a lotação dos outros', 'SELECT 1 FROM usuario_lotacoes WHERE usuario_id <> auth.uid() LIMIT 1', true),
    ('criar setor', 'INSERT INTO unidades_organizacionais (sigla, nome, tipo) SELECT ''T438'', ''Teste 438'', tipo FROM unidades_organizacionais LIMIT 1', true),
    ('ler os setores', 'SELECT 1 FROM unidades_organizacionais LIMIT 1', false),
    ('ler quem chefia', 'SELECT 1 FROM cargos_atuais LIMIT 1', false),
    ('ler nome dos colegas', format('SELECT 1 FROM usuarios WHERE id = %L', alvo), false);
  FOR quem IN SELECT * FROM (VALUES ('Gestor', ges), ('Diretor', dir), ('Super Admin', sup)) v(papel, id) CROSS JOIN t_cmd LOOP
    r := pg_temp.como(quem.id, quem.cmd);
    IF quem.so_super AND quem.papel <> 'Super Admin' THEN
      IF r NOT IN ('nada', '42501') THEN f := f || format('%s consegue %s (%s); ', quem.papel, quem.nome, r); END IF;
    ELSIF r <> 'ok' THEN f := f || format('%s não consegue %s (%s); ', quem.papel, quem.nome, r); END IF;
  END LOOP;
  -- a própria conta: troca a senha provisória, mas não a situação nem o e-mail
  r := pg_temp.como(ges, format('UPDATE usuarios SET deve_trocar_senha = false, ativo = false, email = ''x@exemplo.invalid'' WHERE id = %L', ges));
  IF r <> 'ok' OR NOT (SELECT ativo AND email <> 'x@exemplo.invalid' AND NOT deve_trocar_senha FROM usuarios WHERE id = ges) THEN f := f || format('própria conta do Gestor (%s); ', r); END IF;
  r := pg_temp.como(ges, 'SELECT 1 FROM (SELECT count(*) FROM auditoria_acessos WHERE usuario_id = auth.uid()) x');
  IF r <> 'ok' THEN f := f || format('Gestor não lê os próprios acessos (%s); ', r); END IF;
  -- a foto trocada pelo cadastro das brigadas, da Frota e do Biomonitor
  r := pg_temp.como(ges, format('SELECT admin_atualizar_foto_usuario(%L, NULL)', alvo));
  IF r <> 'ok' THEN f := f || format('Gestor não troca a foto no cadastro de campo (%s); ', r); END IF;
  -- catálogo
  SELECT string_agg(p.perfil::text || ' em ' || m.chave, ', ') INTO sobra FROM modulos m, unnest(enum_range(NULL::perfil_usuario)) p(perfil)
   WHERE m.grupo = 'Administração' AND p.perfil <> 'super_admin' AND nivel_catalogo_perfil(p.perfil, m.id, m.grupo) <> 'sem_acesso';
  IF sobra IS NOT NULL THEN f := f || 'catálogo ainda dá acesso: ' || sobra || '; '; END IF;
  RAISE EXCEPTION '%', CASE WHEN f = '' THEN 'PASSOU (nada gravado)' ELSE 'FALHOU: ' || f END;
END $$;
