-- Migrations 419 e 423: o motorista vê os veículos e só o que é dele; do próprio cadastro, troca só a foto. Roda em PRODUÇÃO: a exceção do
-- fim desfaz tudo. A troca de usuário (set_config) fica fora dos blocos BEGIN…EXCEPTION, que a desfariam.
DO $$
DECLARE u uuid; u2 uuid; mot uuid; mot2 uuid; edi uuid; v uuid; hv numeric; n int; ok int := 0; msg text; c text; t text;
BEGIN
  SELECT x.id INTO u FROM usuarios x WHERE x.ativo AND nivel_efetivo(x.id, 'frota') = 'sem_acesso' AND NOT EXISTS (SELECT 1 FROM frota_motoristas f WHERE f.usuario_id = x.id) ORDER BY id LIMIT 1;
  SELECT x.id INTO u2 FROM usuarios x WHERE x.ativo AND x.id <> u AND nivel_efetivo(x.id, 'frota') = 'sem_acesso' AND NOT EXISTS (SELECT 1 FROM frota_motoristas f WHERE f.usuario_id = x.id) ORDER BY id LIMIT 1;
  SELECT x.id INTO edi FROM usuarios x WHERE nivel_efetivo(x.id, 'frota') = 'editar' LIMIT 1;
  SELECT id, COALESCE(hodometro_km, 0) + COALESCE(horimetro_horas, 0) INTO v, hv FROM frota_veiculos WHERE ativo ORDER BY placa LIMIT 1;
  INSERT INTO frota_motoristas (nome, usuario_id) VALUES ('Motorista de teste A', u) RETURNING id INTO mot;
  INSERT INTO frota_motoristas (nome, usuario_id, cpf) VALUES ('Motorista de teste B', u2, '1') RETURNING id INTO mot2;
  INSERT INTO storage.objects (bucket_id, name, owner_id) VALUES ('frota-abastecimentos', 'teste/a.jpg', u::text), ('frota-abastecimentos', 'teste/b.jpg', u2::text), ('frota-manutencao', 'teste/a.jpg', u::text);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  PERFORM frota_abastecimento_com_cupom(v, hv + 5, 40, 6, 240, true, p_uuid_cliente => gen_random_uuid(), p_data_hora => now() - interval '6 hours');
  INSERT INTO frota_viagens (solicitante_id, motorista_id, veiculo_id, destino, finalidade, data_saida_prevista, data_retorno_prevista, status) VALUES (u2, mot2, v, 'B', 'B', now() + interval '1 day', now() + interval '2 days', 'solicitada');
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  PERFORM frota_abastecimento_com_cupom(v, hv + 9, 40, 6, 240, true, p_uuid_cliente => gen_random_uuid());
  INSERT INTO frota_viagens (solicitante_id, motorista_id, veiculo_id, destino, finalidade, data_saida_prevista, data_retorno_prevista, status) VALUES (u2, mot, v, 'A', 'A', now() + interval '3 days', now() + interval '4 days', 'solicitada');

  ASSERT nivel_efetivo(u, 'frota') = 'sem_acesso', 'ser motorista não abre o módulo'; ok := ok + 1;
  SET LOCAL ROLE authenticated;
  ASSERT (SELECT count(*) FROM frota_veiculos) > 1, 'enxerga os veículos'; ok := ok + 1;
  ASSERT (SELECT array_agg(motorista_id) FROM vw_frota_abastecimentos_detalhe) = ARRAY[mot] AND (SELECT min(placa) FROM vw_frota_abastecimentos_detalhe) IS NOT NULL, 'só o próprio abastecimento, com a placa'; ok := ok + 1;
  ASSERT (SELECT array_agg(destino) FROM vw_frota_viagens_detalhe) = ARRAY['A'] AND (SELECT min(veiculo_placa) FROM vw_frota_viagens_detalhe) IS NOT NULL, 'só a própria viagem, com a placa'; ok := ok + 1;
  ASSERT (SELECT array_agg(id) FROM frota_motoristas) = ARRAY[mot], 'não vê o cadastro dos colegas'; ok := ok + 1;
  ASSERT (SELECT array_agg(bucket_id || '/' || name ORDER BY bucket_id) FROM storage.objects WHERE bucket_id LIKE 'frota-%' AND bucket_id <> 'frota-motoristas') = ARRAY['frota-abastecimentos/teste/a.jpg', 'frota-manutencao/teste/a.jpg'], 'só as fotos que enviou'; ok := ok + 1;
  FOREACH t IN ARRAY ARRAY['frota_contratos_combustivel', 'frota_fontes_recurso', 'frota_multas', 'frota_ordens_servico', 'frota_os_itens', 'frota_planos_manutencao', 'frota_veiculo_documentos', 'frota_sugestoes'] LOOP
    EXECUTE format('SELECT count(*) FROM %I', t) INTO n;
    ASSERT n = 0, 'não vê ' || t; ok := ok + 1;
  END LOOP;
  UPDATE frota_veiculos SET observacoes = observacoes; GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 0, 'não altera veículo'; ok := ok + 1;
  BEGIN INSERT INTO frota_fontes_recurso DEFAULT VALUES; msg := 'gravou'; EXCEPTION WHEN insufficient_privilege THEN msg := 'recusado'; WHEN others THEN msg := SQLERRM; END;
  ASSERT msg = 'recusado', 'não cadastra nada: ' || msg; ok := ok + 1;

  UPDATE frota_motoristas SET foto_url = 'x' WHERE id = mot; GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 1, 'segue trocando a própria foto'; ok := ok + 1;
  FOREACH c IN ARRAY ARRAY['cnh_numero = ''1''', 'cnh_validade = ''2040-01-01''', 'cnh_categoria = ''E''', 'cpf = ''1''', 'nome = ''Outro''', 'telefone = ''1''', 'habilitacao_fluvial = ''1''',
                           'portaria_autorizacao = ''1''', 'status = ''ferias''', 'ativo = false', 'foto_url = ''y'', cnh_validade = ''2040-01-01'''] LOOP
    BEGIN EXECUTE format('UPDATE frota_motoristas SET %s WHERE id = %L', c, mot); msg := 'mudou'; EXCEPTION WHEN raise_exception THEN msg := 'recusado'; END;
    ASSERT msg = 'recusado', 'o motorista não muda ' || c; ok := ok + 1;
  END LOOP;
  RESET ROLE;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', edi, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE frota_motoristas SET status = 'ferias', cnh_validade = '2030-01-01', telefone = '68' WHERE id = mot; GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 1 AND (SELECT count(DISTINCT motorista_id) FROM vw_frota_abastecimentos_detalhe WHERE motorista_id IN (mot, mot2)) = 2, 'quem edita a Frota altera e vê todos'; ok := ok + 1;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  ASSERT (SELECT count(*) FROM vw_frota_abastecimentos_detalhe) = 1, 'de férias, ainda vê o próprio histórico'; ok := ok + 1;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  UPDATE frota_motoristas SET ativo = false WHERE id = mot; GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 1, 'rotina do servidor passa'; ok := ok + 1;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  ASSERT (SELECT count(*) FROM frota_veiculos) = 0, 'inativado não vê mais os veículos'; ok := ok + 1;
  RESET ROLE;
  RAISE EXCEPTION 'DESFEITO: % conferências ok', ok;
END $$;
