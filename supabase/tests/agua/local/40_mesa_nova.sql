-- Conferências da migration 426 (mesa nova). Usa as funções t* do 10_fechar_banco.sql.
SELECT setval('t_ok', 1, false);
CREATE FUNCTION t_salva(p_id uuid, p jsonb, p_just text DEFAULT NULL, p_versao timestamptz DEFAULT NULL) RETURNS text LANGUAGE plpgsql AS $$ BEGIN
  RETURN t_cli(format('SELECT agua_atualizar_coleta(%L, %L, %L, %L)', p_id, p, p_just, p_versao)); END $$;
CREATE FUNCTION t_x(p_id uuid) RETURNS agua_coletas LANGUAGE sql SECURITY DEFINER AS $$ SELECT * FROM agua_coletas WHERE id = p_id $$;
CREATE FUNCTION t_hist(p_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE r jsonb; BEGIN SET LOCAL ROLE authenticated; r := agua_coleta_historico(p_id); RESET ROLE; RETURN r; END $$;
\set c '''00000000-0000-0000-00cc-000000000001'''
\set just '''conferido com o laudo em papel'''
INSERT INTO agua_coletas (id, ponto_id, campanha_id, data_coleta, ph, od) SELECT :c, '00000000-0000-0000-0001-000000000001', (SELECT id FROM agua_campanhas LIMIT 1), '2026-10-02', 6.8, 5.1;

-- ── senha ──
SELECT t_sou(2);
SELECT t('senha de 9 horas atrás não vale mais', t_salva(:c, '{"dbo": 2}') = 'REAUTH_NECESSARIA');
SELECT t('ninguém mais guarda a janela de 5 minutos', NOT EXISTS (SELECT 1 FROM pg_proc WHERE prosrc LIKE '%agua_reauth_valida(5)%'));
SELECT t_sou(3);
SELECT t('senha de 3 horas atrás vale, e valor novo não pede motivo', t_salva(:c, '{"dbo": 2, "censurados": {"dbo": 4}, "status": "completo"}') = 'ok:1' AND (t_x(:c)).dbo = 2);

-- ── motivo só ao mudar o que já estava gravado ──
SELECT t('mudar valor gravado pede motivo', t_salva(:c, '{"ph": 7}') = 'JUSTIFICATIVA_NECESSARIA' AND (t_x(:c)).ph = 6.8);
SELECT t('apagar valor gravado pede motivo', t_salva(:c, '{"od": null}') = 'JUSTIFICATIVA_NECESSARIA');
SELECT t('mesmo número com outro sinal de limite pede motivo', t_salva(:c, '{"censurados": {}}') = 'JUSTIFICATIVA_NECESSARIA');
SELECT t('mudar a data pede motivo', t_salva(:c, '{"data_coleta": "2026-10-03"}') = 'JUSTIFICATIVA_NECESSARIA');
SELECT t('tirar de completa pede motivo', t_salva(:c, '{"status": "quarentena"}') = 'JUSTIFICATIVA_NECESSARIA');
SELECT t('motivo curto não serve', t_salva(:c, '{"ph": 7}', 'errado') = 'JUSTIFICATIVA_NECESSARIA');
SELECT t('regravar os mesmos valores não pede', t_salva(:c, '{"ph": 6.80, "od": 5.1, "dbo": 2.0, "censurados": {"dbo": 4}, "hora_coleta": "08:00", "observacoes": "x"}') = 'ok:1');
SELECT t('mudar só a observação não pede', t_salva(:c, '{"observacoes": "outra"}') = 'ok:1');
SELECT t('com motivo, muda', t_salva(:c, '{"ph": 7}', :just) = 'ok:1' AND (t_x(:c)).ph = 7);
SELECT t('motivo não fica de uma gravação para a outra', t_salva(:c, '{"nitratos": 1}') = 'ok:1'
  AND t_n('trilha_auditoria WHERE justificativa IS NULL AND seq = (SELECT max(seq) FROM trilha_auditoria)') = 1);
SELECT t('conferência que promove sem mudar valor não pede', t_salva(:c, '{"status": "quarentena"}', :just) = 'ok:1' AND t_salva(:c, '{"status": "completo", "quarentena_motivo": null}') = 'ok:1');

-- ── duas pessoas na mesma coleta ──
SELECT (t_x(:c)).atualizado_em AS versao \gset
SELECT t('versão certa grava', t_salva(:c, '{"cloreto": 3}', NULL, :'versao') = 'ok:1');
SELECT t('versão antiga não grava por cima', t_salva(:c, '{"cloreto": 9}', :just, :'versao') = 'VERSAO_ANTIGA' AND (t_x(:c)).cloreto = 3);
SELECT t('tela antiga, sem versão, segue gravando', t_mesa(:c, '{"cloreto": 4}') = 'ok:1' AND (t_x(:c)).cloreto = 4);

-- ── excluir e desfazer ──
SELECT t('excluir pede motivo', t_cli(format('SELECT agua_excluir_coleta(%L, %L)', :c, 'x')) <> 'ok:1');
SELECT t('exclui', t_cli(format('SELECT agua_excluir_coleta(%L, %L)', :c, :just)) = 'ok:1' AND (t_x(:c)).excluido_em IS NOT NULL);
SELECT t('excluída não é editada', t_salva(:c, '{"cloreto": 5}') = 'Coleta não encontrada.');
SELECT t('restaurar pede motivo', t_cli(format('SELECT agua_restaurar_coleta(%L, %L)', :c, 'x')) = 'JUSTIFICATIVA_NECESSARIA');
SELECT t('restaura', t_cli(format('SELECT agua_restaurar_coleta(%L, %L)', :c, :just)) = 'ok:1' AND (t_x(:c)).excluido_em IS NULL AND (t_x(:c)).exclusao_justificativa IS NULL);
SELECT t('restaurar o que não está excluído', t_cli(format('SELECT agua_restaurar_coleta(%L, %L)', :c, :just)) = 'Esta coleta não está excluída.');
SELECT t_sou(4);
SELECT t('quem só vê não restaura nem edita', t_cli(format('SELECT agua_restaurar_coleta(%L, %L)', :c, :just)) LIKE 'Sem permissão%' AND t_salva(:c, '{"dbo": 1}', :just) LIKE 'Sem permissão%');

-- ── histórico ──
SELECT t('quem vê o módulo lê o histórico', jsonb_array_length(t_hist(:c)) > 5);
SELECT t('mudança com de, para, quem e motivo', EXISTS (SELECT 1 FROM jsonb_array_elements(t_hist(:c)) h, jsonb_array_elements(h->'mudancas') m
  WHERE m->>'campo' = 'ph' AND (m->>'de')::numeric = 6.8 AND (m->>'para')::numeric = 7 AND h->>'quem' = 'Pessoa 3' AND h->>'justificativa' = :just));
SELECT t('limite do laudo aparece', EXISTS (SELECT 1 FROM jsonb_array_elements(t_hist(:c)) h, jsonb_array_elements(h->'mudancas') m WHERE m->>'campo' = 'dbo' AND (m->>'para_limite')::numeric = 4));
SELECT t('sem e-mail nem endereço de rede', t_hist(:c)::text NOT LIKE '%segredo%' AND t_hist(:c)::text NOT LIKE '%10.0.0.1%');
SELECT t('a mais nova vem primeiro', (t_hist(:c)->0->>'quando')::timestamptz >= (t_hist(:c)->-1->>'quando')::timestamptz AND t_hist(:c)->-1->>'operacao' = 'INSERT');
SELECT t_sou(5);
SELECT t('sem acesso ao módulo não lê nem grava', t_hist(:c) IS NULL AND t_salva(:c, '{"dbo": 1}', :just) LIKE 'Sem permissão%' AND t_cli('SELECT agua_campanha_salvar(2027, ''primeira'', NULL, NULL, NULL, NULL)') LIKE 'agua: Sua conta%');
SELECT t('visitante não chama nada', NOT has_function_privilege('anon', 'agua_coleta_historico(uuid)', 'EXECUTE') AND NOT has_function_privilege('anon', 'agua_restaurar_coleta(uuid, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'agua_campanha_salvar(int, text, date, date, uuid[], text)', 'EXECUTE') AND NOT has_function_privilege('anon', 'agua_atualizar_coleta(uuid, jsonb, text, timestamptz)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', '_agua_legivel(text, text)', 'EXECUTE') AND NOT has_function_privilege('authenticated', '_agua_muda_gravado(agua_coletas, agua_coletas)', 'EXECUTE'));

-- ── campanha ──
CREATE FUNCTION t_camp(p_ano int, p_ordem text, p_ini date, p_fim date, p_pontos uuid[] DEFAULT NULL, p_obs text DEFAULT NULL) RETURNS text LANGUAGE sql AS $$
  SELECT t_cli(format('SELECT agua_campanha_salvar(%L::int, %L, %L::date, %L::date, %L::uuid[], %L)', p_ano, p_ordem, p_ini, p_fim, p_pontos, p_obs)) $$;
SELECT t_sou(4);
SELECT t('quem só vê não planeja', t_camp(2027, 'segunda', '2027-06-01', '2027-06-20') LIKE 'agua: Sua conta%');
SELECT t_sou(3);
SELECT ano, ordem, to_char(ini, 'YYYY-MM-DD') AS ini FROM (SELECT d::date AS ini, k.ano, k.ordem FROM generate_series(CURRENT_DATE + 120, CURRENT_DATE + 120, '1 day') d, _agua_campanha_da_data(d::date) k) x \gset
SELECT t('campanha futura nasce com datas, pontos e nome', t_camp(:ano, :'ordem', :'ini', NULL, ARRAY['00000000-0000-0000-0001-000000000001']::uuid[], ' pontos do Acre ') = 'ok:1'
  AND t_n(format('agua_campanhas WHERE ano = %s AND ordem = %L AND data_inicio = %L AND cardinality(pontos_previstos) = 1 AND observacoes = ''pontos do Acre'' AND nome IS NOT NULL AND rotulo IS NOT NULL', :ano, :'ordem', :'ini')) = 1);
SELECT count(*) AS n FROM agua_campanhas \gset
SELECT t('salvar de novo atualiza, não repete', t_camp(:ano, :'ordem', :'ini', :'ini') = 'ok:1' AND t_n('agua_campanhas') = :n
  AND t_n(format('agua_campanhas WHERE ano = %s AND ordem = %L AND data_fim = %L AND pontos_previstos IS NULL', :ano, :'ordem', :'ini')) = 1);
SELECT t('data de outra campanha é recusada', t_camp(:ano, :'ordem', (:'ini'::date + 200), NULL) LIKE 'agua: % é de outra campanha%');
SELECT t('fim antes do começo é recusado', t_camp(:ano, :'ordem', :'ini', :'ini'::date - 1) LIKE 'agua: O fim vem antes%');
SELECT t('lista de pontos vazia ou desconhecida é recusada', t_camp(:ano, :'ordem', NULL, NULL, '{}') LIKE 'agua: Escolha ao menos%' AND t_camp(:ano, :'ordem', NULL, NULL, ARRAY[gen_random_uuid()]) LIKE 'agua: Escolha ao menos%');
SELECT t('ano absurdo é recusado', t_camp(1999, 'primeira', NULL, NULL) LIKE 'agua: Escolha a campanha%');
SELECT t('cliente segue sem gravar direto na campanha', t_cli('UPDATE agua_campanhas SET observacoes = ''x''') IS NOT NULL AND t_n('agua_campanhas WHERE observacoes = ''x''') = 0);
SELECT t('coleta segue na campanha da data, não na das datas planejadas', (SELECT r->>'situacao' = 'gravada' FROM t_envia(t_p(9, '{"codigo_amostra": "FR-99", "uuid_cliente": "00000000-0000-0000-00aa-0000000000ff"}')) r)
  AND t_n(format('agua_coletas a JOIN agua_campanhas k ON k.id = a.campanha_id WHERE a.codigo_amostra = ''FR-99'' AND k.ano = 2026 AND k.ordem = ''terceira''')) = 1);
SELECT 'mesa nova: ' || (last_value - 1) || ' conferências' FROM t_ok;
