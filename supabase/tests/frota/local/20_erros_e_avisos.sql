-- Migration 411 (erros dos aplicativos) e 412 (um aviso por viagem). Usa t_ok, t_eu e t_erro de 10_hora_do_aparelho.sql.
SELECT set_config('t.n', '0', false);
SET ROLE authenticated;
DO $$
DECLARE a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); r jsonb; e jsonb;
  erro text := '{"mensagem":"Falha de \"João da Silva\" cpf 123.456.789-09 em joao@exemplo.invalid (reading ''nome_x'') Key (cpf)=(1) at -9.97472,-67.82431","onde":"frota-motorista.js:%s","pilha":"Error: x\n at f (https://localhost/js/a.js?tel=68999990000:10:5)","versao":"%s","vezes":%s,"primeira":"2020-01-01","ultima":"2099-01-01"}';
BEGIN
  PERFORM t_eu(1);
  PERFORM app_erro_registrar('frota', a, 'Android 14', jsonb_build_array(format(erro, 10, '0.0.42', 3)::jsonb));
  PERFORM app_erro_registrar('frota', b, 'Android 12', jsonb_build_array(format(erro, 99, '0.0.41', 1)::jsonb));
  PERFORM app_erro_registrar('frota', a, 'Android 14', jsonb_build_array(format(erro, 10, '0.0.42', 2)::jsonb));
  PERFORM t_ok(t_erro('SELECT app_erros_resumo()') LIKE 'Sem permissão%', 'quem não administra não lê');
  PERFORM t_ok(t_erro('SELECT app_erros_resolver(''frota'', ''x'')') LIKE 'Sem permissão%', 'nem marca como resolvido');
  PERFORM t_ok(t_erro('SELECT 1 FROM app_erros') LIKE 'permission denied%', 'nem lê a tabela');
  PERFORM t_ok(t_erro('SELECT _app_erro_limpar(''x'', 1)') LIKE 'permission denied%', 'função interna fechada');
  PERFORM t_eu(4); r := app_erros_resumo(); e := r->0;
  PERFORM t_ok(jsonb_array_length(r) = 1, 'mesmo erro em linhas e versões diferentes é um só');
  PERFORM t_ok((e->>'vezes')::int = 6 AND (e->>'aparelhos')::int = 2 AND e->'versoes' = '["0.0.41", "0.0.42"]', 'conta vezes, celulares e versões: ' || e::text);
  PERFORM t_ok(e::text !~ 'João|123|exemplo|67\.8|9\.97|68999|=\(1\)', 'sem nome, CPF, e-mail, telefone nem coordenada: ' || (e->>'mensagem') || (e->>'pilha'));
  PERFORM t_ok(e->>'mensagem' LIKE '%nome_x%' AND e->>'onde' ~ '^frota-motorista.js:\d+$' AND e->>'pilha' LIKE '%a.js%:10:5%', 'fica o que serve para consertar: ' || (e->>'pilha'));
  PERFORM t_ok((e->>'ultima_em')::timestamptz <= now(), 'relógio adiantado não joga o erro para o futuro');

  PERFORM app_erros_resolver('frota', e->>'assinatura');
  PERFORM t_ok((app_erros_resumo()->0->>'resolvido')::boolean, 'marcado como resolvido');
  PERFORM app_erro_registrar('frota', gen_random_uuid(), 'Android 14', jsonb_build_array(format(erro, 10, '0.0.42', 1)::jsonb));
  PERFORM app_erro_registrar('frota', a, 'Android 14', jsonb_build_array(format(erro, 10, '0.0.9', 1)::jsonb));
  PERFORM t_ok((app_erros_resumo()->0->>'resolvido')::boolean, 'celular na versão antiga não reabre');
  PERFORM app_erro_registrar('frota', a, 'Android 14', jsonb_build_array(format(erro, 10, '0.0.43', 1)::jsonb));
  PERFORM t_ok(NOT (app_erros_resumo()->0->>'resolvido')::boolean, 'na versão seguinte reabre');
  PERFORM app_erro_registrar('frota', a, 'x', '[{"mensagem":"no navegador","onde":"","versao":"qualquer"}]');
  PERFORM app_erros_resolver('frota', (SELECT x->>'assinatura' FROM jsonb_array_elements(app_erros_resumo()) x WHERE x->>'mensagem' = 'no navegador'));
  PERFORM app_erro_registrar('frota', a, 'x', '[{"mensagem":"no navegador","onde":"","versao":"qualquer"}]');
  PERFORM t_ok((SELECT NOT (x->>'resolvido')::boolean AND (x->>'vezes')::int = 2 FROM jsonb_array_elements(app_erros_resumo()) x WHERE x->>'mensagem' = 'no navegador'), 'sem número de versão, apareceu de novo é reaberto');
  PERFORM app_erro_registrar('frota', gen_random_uuid(), 'x', (SELECT jsonb_agg(jsonb_build_object('mensagem', 'serie ' || chr(64 + i), 'onde', '')) FROM generate_series(1, 25) i));
  PERFORM t_ok((SELECT count(*) FROM jsonb_array_elements(app_erros_resumo()) x WHERE x->>'mensagem' LIKE 'serie%') = 20, 'no máximo 20 por envio');
  PERFORM t_ok(t_erro('SELECT app_erro_registrar(''outro'', gen_random_uuid(), ''x'', ''[{"mensagem":"y"}]'')') LIKE '%check%', 'só aplicativo conhecido');
  PERFORM set_config('t.uid', '', false);
  PERFORM t_ok(t_erro(format('SELECT app_erro_registrar(''frota'', %L, ''x'', ''[]'')', a)) = 'Entre no aplicativo', 'sem conta não grava');
END $$;
RESET ROLE;
DO $$
DECLARE x uuid := gen_random_uuid();
BEGIN
  PERFORM t_eu(1);
  FOR i IN 1..20 LOOP PERFORM app_erro_registrar('frota', gen_random_uuid(), 'x', (SELECT jsonb_agg(jsonb_build_object('mensagem', 'e' || i || chr(64 + j))) FROM generate_series(1, 20) j)); END LOOP;
  PERFORM t_ok((SELECT count(*) FROM app_erros) = 300, 'freio de 300 por dia');
  UPDATE app_erros SET ultima_em = now() - interval '91 days', recebido_em = now() - interval '91 days';
  PERFORM app_erro_registrar('frota', x, 'x', '[{"mensagem":"novo"}]');
  PERFORM t_ok((SELECT count(*) FROM app_erros) = 1, 'com mais de 90 dias sai');
END $$;

-- ── 412 ──
DO $$
DECLARE v uuid; n uuid; w uuid; s uuid := '00000000-0000-0000-0000-000000000003'; g uuid := '00000000-0000-0000-0000-000000000004'; m uuid := '00000000-0000-0000-0000-000000000001';
BEGIN
  DELETE FROM frota_abastecimentos; DELETE FROM frota_viagens; DELETE FROM push_t; PERFORM t_eu(4);
  v := t_viagem(1, 1, 5, 2, 'solicitada');
  PERFORM frota_notificar(s, 'Aprovada', 'Vai sair', jsonb_build_object('subtipo','viagem_aprovada','viagem_id',v,'para','solicitante'));
  PERFORM frota_notificar(m, 'Escalado', 'Vai sair', jsonb_build_object('subtipo','viagem_aprovada','viagem_id',v));
  SELECT id INTO n FROM notificacoes WHERE destinatario_id = s;
  UPDATE notificacoes SET status = 'visualizada', criado_em = now() - interval '1 day' WHERE id = n;
  DELETE FROM push_t;
  PERFORM frota_notificar(s, 'Começou', 'Destino X', jsonb_build_object('subtipo','viagem_iniciada','viagem_id',v,'para','solicitante'));
  PERFORM t_ok((SELECT count(*) = 1 AND bool_and(id = n AND titulo = 'Começou' AND status = 'gerada' AND criado_em = now() AND meta->>'subtipo' = 'viagem_iniciada') FROM notificacoes WHERE destinatario_id = s), 'mesmo aviso, atualizado e novo de novo');
  PERFORM t_ok((SELECT count(*) = 1 AND bool_and(id = n) FROM push_t), 'e vai para o celular');
  PERFORM t_ok((SELECT observacao = 'Aviso anterior: Aprovada — Vai sair' AND status_anterior = 'visualizada' FROM notificacoes_historico WHERE notificacao_id = n), 'o texto anterior fica no histórico');
  PERFORM t_ok((SELECT titulo FROM notificacoes WHERE destinatario_id = m) = 'Escalado', 'o do motorista não muda');
  PERFORM frota_notificar(m, 'Lembrete', 'x', jsonb_build_object('subtipo','lembrete_viagem','viagem_id',v,'para','motorista'));
  PERFORM t_ok((SELECT count(*) FROM notificacoes WHERE destinatario_id = m) = 1, 'aviso antigo sem papel vale como do motorista');
  PERFORM frota_notificar(m, 'Aprovada', 'x', jsonb_build_object('subtipo','viagem_aprovada','viagem_id',v,'para','solicitante'));
  PERFORM t_ok((SELECT count(*) FROM notificacoes WHERE destinatario_id = m) = 2, 'quem dirige e pediu tem um por papel');
  PERFORM frota_notificar(s, 'Outra', 'x', jsonb_build_object('viagem_id',gen_random_uuid(),'para','solicitante'));
  PERFORM t_ok((SELECT count(*) FROM notificacoes WHERE destinatario_id = s) = 2, 'outra viagem, outro aviso');
  -- gestão: o pedido e a cobrança do mesmo pedido são um aviso só, que a decisão encerra
  PERFORM frota_notificar(g, 'Nova solicitação', 'x', jsonb_build_object('subtipo','viagem_solicitada','viagem_id',v,'para','chefe'));
  PERFORM frota_notificar(g, 'Sem resposta há 24h', 'x', jsonb_build_object('subtipo','sla_atrasado','ref','viagem:' || v || ':atrasado','origem','viagem','ref_id',v,'para','chefe'));
  PERFORM t_ok((SELECT count(*) = 1 AND bool_and(titulo LIKE 'Sem resposta%' AND meta->>'ref' IS NOT NULL) FROM notificacoes WHERE destinatario_id = g), 'pedido e cobrança juntos');
  PERFORM frota_notificar(g, 'Defeito', 'x', jsonb_build_object('subtipo','defeito','comunicado_id',gen_random_uuid(),'para','chefe'));
  PERFORM frota_notificar(g, 'Defeito', 'x', jsonb_build_object('subtipo','defeito','comunicado_id',gen_random_uuid(),'para','chefe'));
  PERFORM t_ok((SELECT count(*) FROM notificacoes WHERE destinatario_id = g) = 3, 'defeito continua um por um');
  PERFORM frota_notificar(NULL, 'x', 'x', '{}'); PERFORM frota_notificar(g, 'Sem dados', 'x', NULL);
  PERFORM t_ok((SELECT count(*) FROM notificacoes WHERE destinatario_id = g) = 4, 'sem viagem, como antes');

  -- viagem dividida: quem pediu também fica sabendo
  DELETE FROM notificacoes; DELETE FROM frota_viagens;
  INSERT INTO frota_viagens (solicitante_id, destino, finalidade, data_saida_prevista, data_retorno_prevista, passageiros) VALUES (s, 'Xapuri', 't', now() + interval '5 hours', now() + interval '9 hours', 6) RETURNING id INTO w;
  PERFORM frota_aprovar_viagem_multipla(w, jsonb_build_array(
    jsonb_build_object('veiculo_id', v(1), 'motorista_id', '00000000-0000-0000-0001-000000000001', 'passageiros', 3),
    jsonb_build_object('veiculo_id', v(2), 'motorista_id', '00000000-0000-0000-0001-000000000002', 'passageiros', 3)));
  PERFORM t_ok((SELECT count(*) = 1 AND bool_and(titulo = 'Sua viagem foi aprovada' AND mensagem LIKE 'Destino: Xapuri.%O grupo vai em 2 veículos.') FROM notificacoes WHERE destinatario_id = s), 'quem pediu é avisado da viagem dividida');
  PERFORM t_ok((SELECT count(DISTINCT destinatario_id) FROM notificacoes WHERE titulo = 'Viagem aprovada') = 2, 'e os dois motoristas também');
END $$;
DO $$ BEGIN RAISE WARNING '% conferências ok (erros e avisos)', current_setting('t.n'); END $$;
