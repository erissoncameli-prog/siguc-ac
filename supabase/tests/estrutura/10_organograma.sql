-- Organograma da SEMA (migrations 461 a 464). Roda em PRODUÇÃO numa transação que termina com RAISE: nada fica gravado.
-- Antes de aplicar: `bash supabase/tests/estrutura/montar.sh` junta o retrato de antes, a 462 e esta conferência.
-- Hoje espera também a 463 e a 464 (Portaria nº 287). Com tudo aplicado: rodar só este arquivo; sem o retrato (pg_temp.antes), a parte do acesso é pulada.
DO $$
DECLARE f text := ''; n text; x text; r record; v uuid; v_uc uuid;
BEGIN
  -- ── acesso de cada pessoa, antes e depois (primeiro: as provas abaixo mexem no cadastro) ──
  IF to_regclass('pg_temp.antes') IS NOT NULL THEN
    SELECT string_agg(format('%s: %s [%s -> %s]', u.nome_completo, a.o_que, a.v, d.v), ' | ' ORDER BY u.nome_completo, a.o_que) INTO n
      FROM pg_temp.antes a JOIN pg_temp.retrato() d USING (uid, o_que) JOIN usuarios u ON u.id = a.uid WHERE a.v IS DISTINCT FROM d.v;
    n := ' ACESSO QUE MUDOU: ' || coalesce(n, 'nenhum') || ' (' || (SELECT count(*) FROM pg_temp.antes) || ' comparações)';
  END IF;

  -- ── cadastro ──
  SELECT string_agg(sigla, ', ') INTO x FROM unidades_organizacionais WHERE sigla ~ '^(SECRETARIA|SECADJ|DITLOG|JURIDICO|DUC|DEFLOR|DIVBIO|DEBIO|UC-0(08|09|12|16|17|20|21))$';
  IF x IS NOT NULL THEN f := f || 'sigla antiga ainda no cadastro: ' || x || '; '; END IF;
  SELECT count(*) FILTER (WHERE ativo AND tipo <> 'colegiado') || ' setores, ' || count(*) FILTER (WHERE ativo AND tipo = 'colegiado') || ' colegiados, ' || count(*) FILTER (WHERE NOT ativo) || ' fora' INTO x FROM unidades_organizacionais;
  IF x <> '76 setores, 10 colegiados, 2 fora' THEN f := f || 'contagem: ' || x || '; '; END IF;
  SELECT string_agg(sigla, ', ') INTO x FROM unidades_organizacionais WHERE pai_id IS NULL;
  IF x <> 'SEMA' THEN f := f || 'no topo: ' || x || '; '; END IF;
  FOR r IN SELECT * FROM (VALUES ('DAF', 'SEMA'), ('DIMA', 'SEMA'), ('CIGMA', 'SEMA'), ('ASCOM', 'GABIN'), ('SETLOG', 'DIMAL'), ('DIPBIO', 'DEFBIO'), ('CBIO', 'DIMA'), ('CEA', 'DIMA'), ('NUFERG', 'DEUC'), ('UGAI - ANTIMARY', 'DIGAIS'), ('NUGZEE', 'CIGMA'), ('NUMQA', 'DERHQA'), ('CIMAF', 'CIMAS'), ('SECEX/CEMAF', 'CEMAF')) z(a, b) LOOP
    IF (SELECT p.sigla FROM unidades_organizacionais u JOIN unidades_organizacionais p ON p.id = u.pai_id WHERE u.sigla = r.a) IS DISTINCT FROM r.b THEN f := f || r.a || ' fora do lugar; '; END IF;
  END LOOP;
  SELECT string_agg(u.sigla, ', ') INTO x FROM unidades_organizacionais u WHERE (SELECT count(*) FROM cargos c WHERE c.unidade_org_id = u.id) <> 1;
  IF x IS NOT NULL THEN f := f || 'sem exatamente um cargo: ' || x || '; '; END IF;
  SELECT string_agg(u.sigla, ', ' ORDER BY u.sigla) INTO x FROM unidades_organizacionais u JOIN cargos c ON c.unidade_org_id = u.id WHERE u.ativo AND NOT c.ativo;
  IF x IS DISTINCT FROM 'CEMAF, COORD/CIGMA, FEMAF, GABIN, OUV, REGAR, SIMAMC' THEN f := f || 'sem chefia própria: ' || coalesce(x, 'nenhum') || '; '; END IF;

  -- ── UCs ──
  SELECT string_agg(uc.codigo || ' ' || coalesce(u.sigla, '—'), ', ' ORDER BY uc.codigo) INTO x FROM unidades_conservacao uc LEFT JOIN unidades_organizacionais u ON u.id = uc.unidade_org_id WHERE uc.esfera = 'estadual';
  IF x <> 'UC-008 NUPEC, UC-009 NUGALA, UC-012 NUGASF, UC-016 NUFEA, UC-017 NUFEAF, UC-018 NUFERG, UC-019 NUFERG, UC-020 NUFERG, UC-021 NUGAP' THEN f := f || 'núcleo das UCs: ' || x || '; '; END IF;
  -- UC que muda de nome não rebatiza o núcleo do organograma; a que deixa de ser estadual não derruba o núcleo das outras
  UPDATE unidades_conservacao SET nome = nome || ' X' WHERE codigo = 'UC-020';
  UPDATE unidades_conservacao SET esfera = 'federal' WHERE codigo = 'UC-019';
  IF NOT (SELECT ativo AND nome LIKE '%Complexo%' FROM unidades_organizacionais WHERE sigla = 'NUFERG') OR (SELECT unidade_org_id FROM unidades_conservacao WHERE codigo = 'UC-019') IS NOT NULL THEN f := f || 'NUFERG mexido pela UC; '; END IF;
  UPDATE unidades_conservacao SET esfera = 'federal' WHERE codigo IN ('UC-008');
  IF (SELECT ativo FROM unidades_organizacionais WHERE sigla = 'NUPEC') THEN f := f || 'núcleo sem UC continuou ativo; '; END IF;
  UPDATE unidades_conservacao SET esfera = 'estadual' WHERE codigo = 'UC-019';
  IF (SELECT p.sigla FROM unidades_conservacao uc JOIN unidades_organizacionais u ON u.id = uc.unidade_org_id JOIN unidades_organizacionais p ON p.id = u.pai_id WHERE uc.codigo = 'UC-019') NOT IN ('DEUC', 'NUFERG') THEN f := f || 'UC estadual nova sem núcleo; '; END IF;

  -- ── regras por sigla ──
  SELECT string_agg(proname, ', ') INTO x FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prosrc ~ '\mDEBIO\M|''SECRETARIA''|''DUC''';
  IF x IS NOT NULL THEN f := f || 'sigla antiga em ' || x || '; '; END IF;
  FOR r IN SELECT * FROM (VALUES ('SEMA'), ('DIMA'), ('DEUC'), ('CBIO')) z(s) LOOP
    IF _pesq_titular(r.s) IS NULL THEN f := f || 'sem titular para a pesquisa: ' || r.s || '; '; END IF;
  END LOOP;
  IF (SELECT sigla FROM modulo_departamento('biomonitor')) <> 'CBIO' OR (SELECT nome FROM modulo_departamento('frota')) <> 'Setorial de Transporte e Logística' OR (SELECT sigla FROM modulo_departamento('agua')) <> 'DERHQA' THEN f := f || 'cabeçalho dos relatórios; '; END IF;
  IF (_presenca_lotacao('DEBIO'), _presenca_lotacao('SEMA'), _presenca_lotacao('Departamento de Transporte e Logistica'), _presenca_lotacao('CEMAF'), _presenca_lotacao('UC-018')) IS DISTINCT FROM ('CBIO', 'SEMA', 'DAF', NULL, 'DEUC') THEN f := f || 'lotação escrita com o nome antigo; '; END IF;
  SELECT string_agg(s->>'chave', ' ') INTO x FROM jsonb_array_elements(_pulso_setores()) s WHERE s->>'chave' !~ '^_';
  IF x <> 'ASBM ASCOM ASGAB/ADJ ASGOP ASPEX ASPLAC ASSIN CBIO CEA CHGAB CI CIGMA CONJUR DAF DEFBIO DERHQA DESIL DEUC DIMA GABIN GABIN/ADJ OUV SEMA' THEN f := f || 'setores do Pulso: ' || x || '; '; END IF;
  SELECT string_agg(p.proname, ', ') INTO x FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('_unidade_e_setor', '_tarefa_setor', '_tarefa_chefias', '_comunicado_setores', '_pulso_setores', '_presenca_lotacao', '_pesq_papel', '_pesq_acervo_pode', 'trg_unidade_guarda_nome')
     AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'));
  IF x IS NOT NULL THEN f := f || 'aberta para quem usa: ' || x || '; '; END IF;

  -- ── pela tela, o Super Admin renomeia e cria setor; o cargo de chefia nasce junto ──
  PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT id FROM usuarios WHERE perfil = 'super_admin' AND ativo LIMIT 1), 'role', 'authenticated')::text, true);
  BEGIN
    SET LOCAL ROLE authenticated;
    UPDATE unidades_organizacionais SET nome = 'Coordenadoria de Teste' WHERE sigla = 'CEA';
    INSERT INTO unidades_organizacionais (sigla, nome, tipo, pai_id) SELECT 'T462', 'Coordenadoria T', 'coordenacao', id FROM unidades_organizacionais WHERE sigla = 'DIMA';
  EXCEPTION WHEN OTHERS THEN f := f || 'editar pela tela: ' || SQLERRM || '; '; END;
  RESET ROLE; PERFORM set_config('request.jwt.claims', '', true);
  IF NOT coalesce((SELECT anteriores @> ARRAY['Coordenadoria de Educação Ambiental'] FROM unidades_organizacionais WHERE sigla = 'CEA'), false) THEN f := f || 'nome antigo não guardado; '; END IF;
  IF (SELECT denominacao || ' ' || nivel FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id WHERE u.sigla = 'T462') IS DISTINCT FROM 'Coordenador(a) da Coordenadoria T chefe_deuc' THEN f := f || 'cargo do setor novo; '; END IF;

  RAISE EXCEPTION '%', CASE WHEN f = '' THEN 'PASSOU (nada gravado).' ELSE 'FALHOU: ' || f END || coalesce(n, '');
END $$;
