-- Migration 418: motorista ativo vê a Frota, e só vê. Roda em PRODUÇÃO: a exceção do fim desfaz tudo.
-- A troca de usuário (set_config) fica fora dos blocos BEGIN…EXCEPTION, que a desfariam.
DO $$
DECLARE u uuid; mot uuid; edi uuid; mo uuid; n int; ok int := 0; msg text;
BEGIN
  SELECT id INTO mo FROM modulos WHERE chave = 'frota';
  SELECT x.id INTO u FROM usuarios x WHERE x.ativo AND x.perfil <> 'super_admin' AND nivel_efetivo(x.id, 'frota') = 'sem_acesso'
     AND NOT EXISTS (SELECT 1 FROM frota_motoristas f WHERE f.usuario_id = x.id) AND NOT EXISTS (SELECT 1 FROM usuario_permissoes p WHERE p.usuario_id = x.id AND p.modulo_id = mo) LIMIT 1;
  SELECT x.id INTO edi FROM usuarios x WHERE nivel_efetivo(x.id, 'frota') = 'editar' LIMIT 1;

  INSERT INTO frota_motoristas (nome, usuario_id) VALUES ('Motorista de teste', u) RETURNING id INTO mot;
  ASSERT nivel_efetivo(u, 'frota') = 'visualizar', 'motorista novo vê'; ok := ok + 1;
  ASSERT (SELECT bool_and(nivel_efetivo(u, chave) IS NOT DISTINCT FROM nivel_efetivo_calc(u, chave)) FROM modulos), 'as duas portas concordam'; ok := ok + 1;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  ASSERT (SELECT count(*) FROM frota_veiculos) > 0, 'enxerga os veículos'; ok := ok + 1;
  UPDATE frota_veiculos SET observacoes = observacoes; GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 0, 'não altera veículo'; ok := ok + 1;
  BEGIN INSERT INTO frota_fontes_recurso DEFAULT VALUES; msg := 'gravou'; EXCEPTION WHEN insufficient_privilege THEN msg := 'recusado'; WHEN others THEN msg := SQLERRM; END;
  ASSERT msg = 'recusado', 'não cadastra nada: ' || msg; ok := ok + 1;
  UPDATE frota_motoristas SET foto_url = 'x' WHERE id = mot; GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 1, 'segue trocando a própria foto'; ok := ok + 1;
  RESET ROLE;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', edi, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE frota_motoristas SET status = 'ferias' WHERE id = mot; GET DIAGNOSTICS n = ROW_COUNT;
  RESET ROLE;
  ASSERT n = 1 AND nivel_efetivo(u, 'frota') = 'sem_acesso', 'de férias, volta ao acesso normal'; ok := ok + 1;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN UPDATE frota_motoristas SET status = 'ativo' WHERE id = mot; msg := 'mudou'; EXCEPTION WHEN raise_exception THEN msg := 'recusado'; END;
  RESET ROLE;
  ASSERT msg = 'recusado', 'a situação é do setor de transporte'; ok := ok + 1;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', edi, 'role', 'authenticated')::text, true);
  UPDATE frota_motoristas SET status = 'ativo' WHERE id = mot;
  ASSERT nivel_efetivo(u, 'frota') = 'visualizar', 'voltou, vê de novo'; ok := ok + 1;
  INSERT INTO usuario_permissoes (usuario_id, modulo_id, nivel) VALUES (u, mo, 'sem_acesso');
  ASSERT nivel_efetivo(u, 'frota') = 'sem_acesso', 'bloqueio de propósito manda'; ok := ok + 1;
  DELETE FROM usuario_permissoes WHERE usuario_id = u AND modulo_id = mo;
  UPDATE frota_motoristas SET ativo = false WHERE id = mot;
  ASSERT nivel_efetivo(u, 'frota') = 'sem_acesso', 'inativado perde'; ok := ok + 1;
  ASSERT NOT has_function_privilege('anon', '_frota_motorista_ativo(uuid)', 'EXECUTE') AND NOT has_function_privilege('authenticated', '_frota_motorista_ativo(uuid)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'nivel_efetivo_calc(uuid, text, boolean)', 'EXECUTE'), 'internas fechadas'; ok := ok + 1;
  RAISE EXCEPTION 'DESFEITO: % conferências ok', ok;
END $$;
