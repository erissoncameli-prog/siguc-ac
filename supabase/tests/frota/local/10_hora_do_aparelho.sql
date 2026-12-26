-- Migration 406: hora do aparelho, registros que chegam atrasados e viagem aberta sem sinal.
CREATE FUNCTION t_ok(p boolean, p_nome text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF p IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', p_nome; END IF; PERFORM set_config('t.n', (COALESCE(nullif(current_setting('t.n', true), ''), '0')::int + 1)::text, false); END $$;
CREATE FUNCTION t_eu(i int) RETURNS void LANGUAGE sql AS $$ SELECT set_config('t.uid', '00000000-0000-0000-0000-00000000000' || i, false) $$;
CREATE FUNCTION t_erro(p_sql text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE p_sql; RETURN NULL; EXCEPTION WHEN OTHERS THEN RETURN SQLERRM; END $$;
CREATE FUNCTION v(i int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-0000-0002-00000000000' || i)::uuid $$;
CREATE FUNCTION veic(i int) RETURNS frota_veiculos LANGUAGE sql AS $$ SELECT * FROM frota_veiculos WHERE id = v(i) $$;

DO $$
DECLARE a uuid; b uuid; u uuid := gen_random_uuid(); x frota_viagens; f frota_abastecimentos; e text; h interval := '1 hour';
BEGIN
  -- 1. Saída e chegada sem sinal: vale a hora do aparelho, e a do recebimento fica guardada
  PERFORM t_eu(1); a := t_viagem(1, 1, -11, 12);
  x := frota_viagem_saida(a, 1010, 50::smallint, now() - 11*h, NULL, NULL, u, '{"itens":[{"item_nome":"Freios"}]}');
  PERFORM t_ok(x.checkout_em = now() - 11*h AND x.checkout_recebido_em = now() AND x.status = 'em_andamento', 'saída com a hora do aparelho');
  PERFORM t_ok((SELECT data_hora FROM frota_inspecoes WHERE viagem_id = a) = now() - 11*h, 'conferência com a mesma hora da saída');
  PERFORM t_ok((veic(1)).status = 'em_viagem' AND (veic(1)).hodometro_km = 1010, 'veículo em viagem com a leitura da saída');
  x := frota_viagem_saida(a, 9999, 50::smallint, now(), NULL, NULL, u);
  PERFORM t_ok(x.km_saida = 1010 AND x.checkout_em = now() - 11*h, 'reenvio da mesma saída não muda nada');
  x := frota_viagem_chegada(a, 1200, 25::smallint, NULL, '', now() - 2*h);
  PERFORM t_ok(x.checkin_em = now() - 2*h AND x.checkin_recebido_em = now() AND x.status = 'concluida', 'chegada com a hora do aparelho');
  PERFORM t_ok((veic(1)).status = 'disponivel' AND (veic(1)).hodometro_km = 1200, 'veículo liberado');

  -- 2. Abastecimento feito no meio da viagem e recebido depois da chegada
  f := frota_registrar_abastecimento(v(1), 1100, 40, 6, 240, true, a, p_data_hora => now() - 6*h);
  PERFORM t_ok(f.data_hora = now() - 6*h AND (veic(1)).hodometro_km = 1200, 'abastecimento atrasado entra e não volta o medidor');
  e := t_erro(format('SELECT frota_registrar_abastecimento(%L, 1005, 40, 6, 240, true, NULL, p_data_hora => now() - interval ''10 hours'')', v(1)));
  PERFORM t_ok(e LIKE 'Leitura informada (1005)%', 'leitura menor que a daquela hora é recusada: ' || COALESCE(e, 'aceitou'));
  e := t_erro(format('SELECT frota_registrar_abastecimento(%L, 1100, 40, 6, 240, true, NULL, p_data_hora => now() - interval ''7 hours'')', v(1)));
  PERFORM t_ok(e LIKE 'Já existe abastecimento%', 'menos de 120 min ANTES de outro também é repetido: ' || COALESCE(e, 'aceitou'));
  e := t_erro(format('SELECT frota_registrar_abastecimento(%L, 2100, 40, 6, 240, true, NULL, p_data_hora => now() - interval ''5 hours'')', v(2)));
  PERFORM t_ok(e LIKE 'Você está com uma viagem%', 'outro veículo na hora em que estava em viagem é recusado: ' || COALESCE(e, 'aceitou'));

  -- 3. Relógio errado nunca impede o registro: vale a hora do servidor
  b := t_viagem(1, 2, 1, 2);
  x := frota_viagem_saida(b, 2000, 50::smallint, now() + 5*h);
  PERFORM t_ok(x.checkout_em = now(), 'hora no futuro vira a do servidor');
  x := frota_viagem_chegada(b, 2050, 50::smallint, NULL, NULL, now() - 3*h);
  PERFORM t_ok(x.checkin_em = now(), 'chegada antes da saída vira a do servidor');
  b := t_viagem(1, 2, 10, 2);
  x := frota_viagem_saida(b, 2050, 50::smallint, now() - interval '40 days');
  PERFORM t_ok(x.checkout_em = now(), 'hora de mais de 30 dias vira a do servidor');
  PERFORM frota_viagem_chegada(b, 2060, 50::smallint);

  -- 4. Nomes antigos (APK instalado) seguem valendo, com a hora do servidor
  b := t_viagem(1, 2, 20, 2);
  x := frota_checkout_viagem(b, 2060, 50::smallint, p_uuid_cliente => gen_random_uuid());
  PERFORM t_ok(x.checkout_em = now() AND x.checkout_recebido_em = now(), 'check-out pelo nome antigo');
  x := frota_checkin_viagem(b, 2070, 50::smallint, NULL, 'vidro trincado', p_uuid_cliente => gen_random_uuid());
  PERFORM t_ok(x.status = 'concluida' AND (veic(2)).status = 'em_manutencao', 'check-in pelo nome antigo, com avaria');

  -- 5. Avulsa aberta sem sinal: o id é o do aparelho, então abastecer e concluir funcionam em seguida
  u := gen_random_uuid();
  x := frota_viagem_avulsa(v(3), 'Bujari', 'Entrega', 3000, 50::smallint, now() - 30*h, u);
  PERFORM t_ok(x.id = u AND x.uuid_cliente = u AND x.checkout_em = now() - 30*h AND x.data_saida_prevista = x.checkout_em, 'avulsa com id e hora do aparelho');
  PERFORM t_ok((frota_viagem_avulsa(v(3), 'Bujari', 'Entrega', 3000, 50::smallint, now() - 30*h, u)).id = u AND (SELECT count(*) FROM frota_viagens WHERE uuid_cliente = u) = 1, 'reenvio da avulsa não duplica');
  f := frota_registrar_abastecimento(v(3), 3050, 40, 6, 240, true, u, p_data_hora => now() - 29*h);
  x := frota_viagem_chegada(u, 3100, 50::smallint, NULL, NULL, now() - 28*h);
  PERFORM t_ok(f.viagem_id = u AND x.status = 'concluida', 'avulsa abastecida e concluída pelo id do aparelho');
  x := frota_abrir_viagem_direta(v(3), 'Xapuri', 'Entrega', 3100, 50::smallint, gen_random_uuid());
  PERFORM t_ok(x.checkout_em = now(), 'avulsa pelo nome antigo');
  e := t_erro(format('SELECT frota_viagem_avulsa(%L, ''X'', ''Y'', 3100, 50::smallint)', v(3)));
  PERFORM t_ok(e LIKE 'Veículo indisponível%', 'avulsa de agora continua exigindo veículo livre: ' || COALESCE(e, 'aceitou'));
  PERFORM frota_viagem_chegada(x.id, 3110, 50::smallint);

  -- 6. O veículo já saiu de novo com outra pessoa: o registro atrasado entra sem estragar o que está acontecendo
  a := t_viagem(1, 4, -20, 10); b := t_viagem(2, 4, -5, 10);
  PERFORM t_eu(2); PERFORM frota_viagem_saida(b, 4400, 50::smallint, now() - 5*h);
  PERFORM t_eu(1); x := frota_viagem_saida(a, 4000, 50::smallint, now() - 20*h);
  PERFORM t_ok(x.km_saida = 4000 AND (veic(4)).hodometro_km = 4400, 'saída atrasada aceita com a leitura da época');
  x := frota_viagem_chegada(a, 4390, 50::smallint, NULL, NULL, now() - 11*h);
  PERFORM t_ok(x.status = 'concluida' AND (veic(4)).status = 'em_viagem' AND (veic(4)).hodometro_km = 4400, 'chegada atrasada não libera quem está em viagem');
  -- 7. Veículo que foi para a oficina no meio tempo continua lá
  a := t_viagem(1, 5, -9, 2); UPDATE frota_veiculos SET status = 'em_manutencao' WHERE id = v(5);
  PERFORM frota_viagem_saida(a, 5000, 50::smallint, now() - 9*h); PERFORM frota_viagem_chegada(a, 5100, 50::smallint, NULL, NULL, now() - 8*h);
  PERFORM t_ok((veic(5)).status = 'em_manutencao', 'registro atrasado não tira o veículo da oficina');

  -- 8. Quem não é da viagem continua sem poder
  a := t_viagem(1, 1, 40, 2); PERFORM t_eu(2);
  PERFORM t_ok(t_erro(format('SELECT frota_viagem_saida(%L, 1300, 50::smallint)', a)) LIKE 'Sem permissão%', 'outro motorista não inicia');
  PERFORM t_ok(t_erro(format('SELECT frota_viagem_chegada(%L, 1300, 50::smallint)', a)) LIKE 'Sem permissão%', 'outro motorista não conclui');
  PERFORM t_eu(1);
  PERFORM t_ok(t_erro(format('SELECT frota_viagem_saida(%L, 900, 50::smallint)', a)) LIKE 'Leitura informada (900)%', 'leitura menor continua recusada');
END $$;

SELECT t_ok(NOT has_function_privilege('anon', p.oid, 'execute'), 'anon sem ' || p.proname) FROM pg_proc p WHERE p.proname ~ '^frota_viagem_(saida|chegada|avulsa)$|^_frota_';
SELECT t_ok(NOT has_function_privilege('authenticated', p.oid, 'execute'), 'interna fechada ' || p.proname) FROM pg_proc p WHERE p.proname ~ '^_frota_';
SELECT t_ok(has_function_privilege('authenticated', p.oid, 'execute'), 'app chama ' || p.proname) FROM pg_proc p WHERE p.proname ~ '^frota_viagem_(saida|chegada|avulsa)$';
SELECT t_ok((SELECT array_agg(attname::text ORDER BY attnum) FROM pg_attribute WHERE attrelid = 'vw_frota_viagens_detalhe'::regclass AND attnum > 3) = ARRAY['checkout_recebido_em','checkin_recebido_em'], 'view com as colunas ao final');
SELECT t_ok((SELECT reloptions FROM pg_class WHERE relname = 'vw_frota_viagens_detalhe') = ARRAY['security_invoker=true'], 'view continua security_invoker');
-- 407: as duas peças internas só rodam por dentro das RPCs, e a viagem segue inteira para quem é do app
SELECT t_ok(NOT has_function_privilege(r, p.oid, 'execute'), r || ' sem ' || p.proname) FROM pg_proc p, unnest(ARRAY['anon', 'authenticated']) r WHERE p.proname IN ('frota_notificar', 'frota_registrar_inspecao');
SELECT set_config('t.v', t_viagem(1, 3, 1, 10)::text, false), t_eu(1);
SET ROLE authenticated;
SELECT (frota_viagem_saida(current_setting('t.v')::uuid, 3200, 50::smallint)).id, (frota_viagem_chegada(current_setting('t.v')::uuid, 3260, 50::smallint)).id;
RESET ROLE;
SELECT t_ok((SELECT status FROM frota_viagens WHERE id = current_setting('t.v')::uuid) = 'concluida', 'viagem inteira como usuário do app');
SELECT 'PASSOU: ' || current_setting('t.n') || ' conferências';
