-- Correção do nascimento pela mesa (migration 444).
-- Roda em PRODUÇÃO numa transação que termina com RAISE: nada fica gravado. Dado inventado, numa temporada só do teste.
DO $$
DECLARE
  v_chefe uuid; v_mon uuid; v_uid uuid; v_grupo uuid; t uuid := gen_random_uuid(); pa uuid; n1 uuid; n2 uuid; e1 uuid; l1 uuid; s1 uuid;
  r jsonb; a jsonb; x record; ok boolean; msg text;
BEGIN
  SELECT id INTO v_chefe FROM usuarios WHERE perfil = 'super_admin' AND ativo ORDER BY id LIMIT 1;
  SELECT id, usuario_id, grupo_id INTO v_mon, v_uid, v_grupo FROM monitores_biodiversidade m WHERE usuario_id IS NOT NULL AND grupo_id IS NOT NULL AND status = 'ativo'
    AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = m.usuario_id) LIMIT 1;
  SELECT id INTO pa FROM praias_monitoramento ORDER BY id LIMIT 1;
  IF v_chefe IS NULL OR v_mon IS NULL OR pa IS NULL THEN RAISE EXCEPTION 'falhou 0: falta base para o teste'; END IF;
  INSERT INTO temporadas_biomonitor (id, programa_id, nome, ano_base, data_inicio, data_fim)
    SELECT t, programa_id, 'Teste 444', 1990, '1990-07-01', '1991-02-01' FROM temporadas_biomonitor WHERE programa_id IS NOT NULL LIMIT 1;
  INSERT INTO ninhos_quelonios (uuid_cliente, numero_ninho, especie, praia_id, grupo_id, temporada_id, monitor_id, data_encontro, qtd_ovos, ovos_integros, ovos_descartados, status, status_validacao)
    VALUES (gen_random_uuid(), 'T444-1', 'tracaja', pa, v_grupo, t, v_mon, '1990-08-01', 20, 20, 0, 'transferido', 'validado') RETURNING id INTO n1;
  INSERT INTO ninhos_quelonios (uuid_cliente, numero_ninho, especie, praia_id, grupo_id, temporada_id, monitor_id, data_encontro, qtd_ovos, status)
    VALUES (gen_random_uuid(), 'T444-2', 'tracaja', pa, v_grupo, t, v_mon, '1990-08-01', 20, 'encontrado') RETURNING id INTO n2;
  INSERT INTO eclosoes_ninho (uuid_cliente, ninho_id, monitor_id, data_nascimento, filhotes_vivos, filhotes_mortos, ovos_nao_nascidos, corrigido_em) VALUES (gen_random_uuid(), n1, v_mon, '1990-10-05', 10, 0, 5, now()) RETURNING id INTO e1;
  INSERT INTO lotes_bercario (uuid_cliente, ninho_id, bercario_nome, data_entrada, qtd_entrada, status, monitor_id) VALUES (gen_random_uuid(), n1, 'Teste', '1990-10-05', 10, 'ativo', v_mon) RETURNING id INTO l1;
  INSERT INTO solturas_filhotes (uuid_cliente, ninho_id, lote_bercario_id, via_bercario, data_soltura, qtd_soltada, mortalidade, monitor_id) VALUES (gen_random_uuid(), n1, l1, true, '1990-12-17', 9, 1, v_mon) RETURNING id INTO s1;
  IF (SELECT corrigido_em FROM eclosoes_ninho WHERE id = e1) IS NOT NULL THEN RAISE EXCEPTION 'falhou 1: o cliente marcou como corrigido'; END IF;
  a := '{"data":"1990-10-05","postura":20,"vivos":10,"mortos":0,"nao_nascidos":5}';

  -- quem não edita
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  BEGIN PERFORM biomonitor_corrigir_nascimento(n1, '1990-10-05', 20, 12, 0, 8, 'Ficha de campo', a); ok := true; EXCEPTION WHEN insufficient_privilege THEN ok := false; END;
  IF ok THEN RAISE EXCEPTION 'falhou 2: monitor corrigiu'; END IF;
  IF has_function_privilege('anon', 'biomonitor_corrigir_nascimento(uuid,date,integer,integer,integer,integer,text,jsonb)', 'EXECUTE') THEN RAISE EXCEPTION 'falhou 3'; END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  IF (bio_taxas_temporada(t)->>'a_conferir')::int <> 1 THEN RAISE EXCEPTION 'falhou 4'; END IF;
  -- recusas
  FOR x IN SELECT * FROM (VALUES
    (n2, date '1990-10-05', 20, 12, 0, 8, 'Ficha de campo', NULL::jsonb, 'não tem nascimento'),
    (n1, date '1990-10-05', 20, 12, NULL, 8, 'Ficha de campo', a, 'preencha a data'),
    (n1, date '1990-10-05', 20, -1, 0, 8, 'Ficha de campo', a, 'vão de 0'),
    (n1, date '1990-07-05', 20, 12, 0, 8, 'Ficha de campo', a, 'entre o dia'),
    (n1, date '1990-10-05', 20, 12, 0, 8, '  ', a, 'de onde saiu'),
    (n1, date '1990-10-05', 20, 0, 0, 20, 'Ficha de campo', a, 'não podem ficar em zero'),
    (n1, date '1990-10-05', 20, 12, 0, 8, 'Ficha de campo', a || '{"vivos":11}', 'outra pessoa')) v(ni, d, po, vi, mo, nn, mot, antes, frase) LOOP
    BEGIN PERFORM biomonitor_corrigir_nascimento(x.ni, x.d, x.po, x.vi, x.mo, x.nn, x.mot, x.antes); msg := '(aceitou)'; EXCEPTION WHEN raise_exception THEN msg := SQLERRM; END;
    IF position(x.frase IN msg) = 0 THEN RAISE EXCEPTION 'falhou 5: % → %', x.frase, msg; END IF;
  END LOOP;

  -- só confere e mantém: sai da lista, nada muda, fica no histórico
  r := biomonitor_corrigir_nascimento(n1, '1990-10-05', 20, 10, 0, 5, 'Ficha de campo', a);
  IF r->'mudancas' <> '{}'::jsonb OR (r->>'sem_destino')::int <> 5 OR (bio_taxas_temporada(t)->>'a_conferir')::int <> 0 THEN RAISE EXCEPTION 'falhou 6: %', r; END IF;
  -- a diferença mudou depois (perda lançada): volta para a lista
  INSERT INTO descartes_ovos (uuid_cliente, ninho_id, qtd, motivo, etapa, monitor_id) VALUES (gen_random_uuid(), n1, 1, 'predacao', 'visita', v_mon);
  IF (bio_taxas_temporada(t)->>'a_conferir')::int <> 1 THEN RAISE EXCEPTION 'falhou 7'; END IF;

  -- corrige tudo: berçário e soltura andam junto
  r := biomonitor_corrigir_nascimento(n1, '1990-10-06', 22, 13, 1, 7, 'Ficha de campo', a);
  IF r->'mudancas' <> '{"data":["1990-10-05","1990-10-06"],"postura":[20,22],"vivos":[10,13],"mortos":[0,1],"nao_nascidos":[5,7],"bercario":[10,13],"soltos":[9,12]}'::jsonb
     OR (r->>'sem_destino')::int <> 0 OR (r->>'conferir_bercario')::boolean THEN RAISE EXCEPTION 'falhou 8: %', r; END IF;
  SELECT n.qtd_ovos, n.ovos_integros, n.contagem_ovos_metodo::text m, n.status_validacao::text st, l.qtd_entrada, s.qtd_soltada, s.mortalidade INTO x
    FROM ninhos_quelonios n JOIN lotes_bercario l ON l.id = l1 JOIN solturas_filhotes s ON s.id = s1 WHERE n.id = n1;
  IF (x.qtd_ovos, x.ovos_integros, x.m, x.st, x.qtd_entrada, x.qtd_soltada, x.mortalidade) IS DISTINCT FROM (22::smallint, 22::smallint, 'contado', 'validado', 13::smallint, 12::smallint, 1::smallint) THEN RAISE EXCEPTION 'falhou 9: %', x; END IF;
  SELECT count(*) q, max(motivo) m, count(usuario_nome) c INTO x FROM ninhos_validacao_historico WHERE ninho_id = n1 AND mudancas IS NOT NULL;
  IF x.q <> 2 OR x.m <> 'Ficha de campo' OR x.c <> 2 THEN RAISE EXCEPTION 'falhou 10: %', x; END IF;

  -- envio atrasado do celular não traz o número velho
  UPDATE eclosoes_ninho SET filhotes_vivos = 10, filhotes_mortos = 0, ovos_nao_nascidos = 5, data_nascimento = '1990-10-05', observacoes = 'nota nova', corrigido_em = NULL WHERE id = e1;
  UPDATE ninhos_quelonios SET qtd_ovos = 20, ovos_integros = 20 WHERE id = n1;
  UPDATE lotes_bercario SET qtd_entrada = 10, status = 'soltado' WHERE id = l1;
  UPDATE solturas_filhotes SET qtd_soltada = 9 WHERE id = s1;
  SELECT e.filhotes_vivos v, e.filhotes_mortos mo, e.ovos_nao_nascidos nn, e.data_nascimento d, e.observacoes o, e.corrigido_em c, n.qtd_ovos q, l.qtd_entrada le, l.status::text ls, s.qtd_soltada so INTO x
    FROM eclosoes_ninho e JOIN ninhos_quelonios n ON n.id = e.ninho_id JOIN lotes_bercario l ON l.id = l1 JOIN solturas_filhotes s ON s.id = s1 WHERE e.id = e1;
  IF (x.v, x.mo, x.nn, x.q, x.le, x.so) IS DISTINCT FROM (13::smallint, 1::smallint, 7::smallint, 22::smallint, 13::smallint, 12::smallint) OR x.d <> '1990-10-06' OR x.o <> 'nota nova' OR x.c IS NULL OR x.ls <> 'soltado' THEN RAISE EXCEPTION 'falhou 11: %', x; END IF;
  -- com correção pedida, a postura volta a ser do monitor
  UPDATE ninhos_quelonios SET status_validacao = 'em_correcao' WHERE id = n1;
  UPDATE ninhos_quelonios SET qtd_ovos = 25, status_validacao = 'pendente' WHERE id = n1;
  IF (SELECT qtd_ovos FROM ninhos_quelonios WHERE id = n1) <> 25 THEN RAISE EXCEPTION 'falhou 12'; END IF;

  -- filhotes cadastrados um a um: vivos não podem ser menos que eles
  INSERT INTO filhotes_bercario (uuid_cliente, lote_id, numero) SELECT gen_random_uuid(), l1, g FROM generate_series(1, 13) g;
  BEGIN PERFORM biomonitor_corrigir_nascimento(n1, '1990-10-06', 25, 12, 1, 7, 'Ficha de campo'); msg := '(aceitou)'; EXCEPTION WHEN raise_exception THEN msg := SQLERRM; END;
  IF position('13 filhotes cadastrados um a um' IN msg) = 0 THEN RAISE EXCEPTION 'falhou 13: %', msg; END IF;

  RAISE EXCEPTION 'TUDO CERTO (13 conferências, nada gravado)';
END $$;
