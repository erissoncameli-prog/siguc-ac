-- Conferências da migration 410. Cada caso falha com exceção; no fim, a contagem.
CREATE SEQUENCE t_ok;
CREATE FUNCTION t(p_nome text, p_ok boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', p_nome; END IF; PERFORM nextval('t_ok'); END $$;
CREATE FUNCTION t_sou(i int) RETURNS void LANGUAGE sql AS $$ SELECT set_config('t.uid', '00000000-0000-0000-0000-00000000000' || i, false) $$;
-- roda um comando como cliente e devolve a mensagem de erro, ou 'ok:<linhas>'
CREATE FUNCTION t_cli(p_sql text) RETURNS text LANGUAGE plpgsql AS $$ DECLARE n int; m text; BEGIN
  SET LOCAL ROLE authenticated; EXECUTE p_sql; GET DIAGNOSTICS n = ROW_COUNT; RESET ROLE; RETURN 'ok:' || n;
  EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS m = MESSAGE_TEXT; RESET ROLE; RETURN m; END $$;
CREATE FUNCTION t_c(n int) RETURNS agua_coletas LANGUAGE sql AS $$ SELECT * FROM agua_coletas WHERE uuid_cliente = ('00000000-0000-0000-00aa-00000000000' || n)::uuid $$;
-- conta DEPOIS do que veio antes na mesma linha (subconsulta comum enxergaria o estado anterior)
CREATE FUNCTION t_n(p_de text) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER AS $$ DECLARE n bigint; BEGIN EXECUTE 'SELECT count(*) FROM ' || p_de INTO n; RETURN n; END $$;
CREATE FUNCTION t_p(n int, extra jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('uuid_cliente', '00000000-0000-0000-00aa-00000000000' || n,
  'ponto_id', '00000000-0000-0000-0001-000000000001', 'campanha_ano', 2026, 'campanha_ordem', 'segunda', 'data_coleta', '2026-10-01', 'hora_coleta', '08:30',
  'coletor_id', '00000000-0000-0000-0000-000000000001', 'equipamento_id', NULL, 'ph', 6.8, 'od', 5.1, 'temp_ar', 30, 'temp_amostra', 27.5, 'lat', -9.97, 'lng', -67.8) || extra $$;
CREATE FUNCTION t_envia(p jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE r jsonb; m text; BEGIN
  SET LOCAL ROLE authenticated; r := agua_coleta_enviar(p); RESET ROLE; RETURN r;
  EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS m = MESSAGE_TEXT; RESET ROLE; RETURN jsonb_build_object('erro', m); END $$;
CREATE FUNCTION t_mesa(p_id uuid, p jsonb) RETURNS text LANGUAGE plpgsql AS $$ BEGIN
  RETURN t_cli(format('SELECT agua_atualizar_coleta(%L, %L, %L)', p_id, p, 'justificativa com mais de vinte letras')); END $$;
SELECT set_config('t.senha', 'ok', false);

-- ── envio do app ──
SELECT t_sou(1);
SELECT t('1º envio grava', (SELECT r->>'situacao' = 'gravada' AND r->>'codigo' = 'COL-2026-0001' FROM t_envia(t_p(1)) r));
SELECT t('campanha criada sozinha', EXISTS (SELECT 1 FROM agua_campanhas WHERE ano = 2026 AND ordem = 'segunda'));
SELECT t('quem enviou fica gravado', (t_c(1)).criado_por = auth.uid() AND (t_c(1)).localizacao = 'P -67.8 -9.97' AND (t_c(1)).status = 'aguardando_lab');
SELECT t('reenvio não regrava nem gasta código', (SELECT r->>'situacao' = 'ja_recebida' AND r->>'codigo' = 'COL-2026-0001' FROM t_envia(t_p(1, '{"ph": 1}')) r)
  AND (t_c(1)).ph = 6.8 AND t_n('agua_coletas_contador WHERE ano = 2026 AND ultimo = 1') = 1);
SELECT t('correção de quem coletou entra', t_envia(t_p(1, '{"ph": 7.2, "corrigida": true}'))->>'situacao' = 'corrigida' AND (t_c(1)).ph = 7.2 AND (t_c(1)).codigo_amostra = 'COL-2026-0001');
SELECT count(*) AS n FROM trilha_auditoria WHERE tabela = 'agua_coletas' \gset
SELECT t('correção repetida não gera registro novo', t_envia(t_p(1, '{"ph": 7.2, "corrigida": true}'))->>'situacao' = 'corrigida' AND t_n('trilha_auditoria WHERE tabela = ''agua_coletas''') = :n);
SELECT t_sou(2);
SELECT t('outra pessoa não corrige', t_envia(t_p(1, '{"ph": 3, "corrigida": true}'))->>'erro' LIKE 'agua: Esta coleta já está%' AND (t_c(1)).ph = 7.2);
SELECT t('celular emprestado: quem coletou fica o do registro', t_envia(t_p(2))->>'situacao' = 'gravada' AND (t_c(2)).coletor_id <> auth.uid() AND (t_c(2)).criado_por = auth.uid());
SELECT t_sou(1);
SELECT t('campo a mais é ignorado, laboratório nunca entra pelo app', t_envia(t_p(3, '{"dbo": 9, "status": "completo", "laudo_url": "x", "codigo_amostra": " FR-7 "}'))->>'codigo' = 'FR-7'
  AND (t_c(3)).dbo IS NULL AND (t_c(3)).status = 'aguardando_lab' AND (t_c(3)).laudo_url IS NULL);
SELECT t('código repetido é recusado com o motivo', t_envia(t_p(4, '{"codigo_amostra": "FR-7"}'))->>'erro' LIKE 'agua: O código FR-7 já foi usado%');
SELECT t('ponto que não existe', t_envia(t_p(4, '{"ponto_id": "00000000-0000-0000-0001-000000000009"}'))->>'erro' LIKE 'agua: O ponto%');
SELECT t('sem data', t_envia(t_p(4, '{"data_coleta": null}'))->>'erro' LIKE 'agua: Faltou a data%');
SELECT t('foto de outra coleta', t_envia(t_p(4, '{"foto_url": "https://x/storage/v1/object/public/agua-fotos-campo/outra/foto.jpg"}'))->>'erro' LIKE 'agua: A foto%');
SELECT t('GPS absurdo vira sem GPS, e a coleta entra', t_envia(t_p(4, '{"lat": 500}'))->>'situacao' = 'gravada' AND (t_c(4)).localizacao IS NULL);
SELECT t_sou(4);
SELECT t('quem só vê não envia', t_envia(t_p(5))->>'erro' LIKE 'agua: Sua conta%');
SELECT set_config('t.uid', '', false);
SELECT t('sem sessão não envia', t_envia(t_p(5))->>'erro' LIKE 'agua: Sua conta%');

-- ── mesa e app na mesma coleta ──
SELECT t_sou(3);
SELECT t('mesa ajusta sem laudo', t_mesa((t_c(2)).id, '{"ph": 6.1}') = 'ok:1' AND (t_c(2)).alterada_mesa_em IS NOT NULL);
SELECT t_sou(1);
SELECT t('depois da mesa, o app não corrige', t_envia(t_p(2, '{"ph": 9, "corrigida": true}'))->>'erro' LIKE 'agua: Esta coleta já está%' AND (t_c(2)).ph = 6.1);
SELECT t('nem reenvia por cima', t_envia(t_p(2))->>'situacao' = 'ja_recebida' AND (t_c(2)).ph = 6.1);

-- ── laudo ──
SELECT t_sou(3);
SELECT (t_c(1)).id AS c1 \gset
\set base 'https://x/storage/v1/object/public/agua-laudos/'
\set sha '''"sha256": "'
SELECT t('arquivo que não chegou', t_mesa(:'c1', jsonb_build_object('laudo_url', :'base' || :'c1' || '/a.pdf')) LIKE 'O arquivo do laudo não chegou%');
SELECT t('mesa envia arquivo', t_cli(format('INSERT INTO storage.objects (bucket_id, name, metadata) VALUES (''agua-laudos'', %L, ''{"eTag": "\"abc\"", "size": 10}''), (''agua-laudos'', %L, ''{"size": 11}''), (''agua-laudos'', ''outra/x.pdf'', ''{}'')',
  :'c1' || '/a.pdf', :'c1' || '/b.pdf')) = 'ok:3');
SELECT t('arquivo de outra coleta', t_mesa(:'c1', jsonb_build_object('laudo_url', :'base' || 'outra/x.pdf')) LIKE 'O arquivo do laudo não é desta%');
SELECT t('laudo entra com a impressão digital', t_mesa(:'c1', jsonb_build_object('laudo_url', :'base' || :'c1' || '/a.pdf', 'dbo', 3, 'status', 'completo', 'laudo_arquivo', jsonb_build_object('sha256', repeat('a', 64), 'nome', 'Laudo 1.pdf'))) = 'ok:1'
  AND t_n('agua_laudo_arquivos WHERE sha256 = repeat(''a'', 64) AND md5_servidor = ''abc'' AND tamanho = 10 AND nome_original = ''Laudo 1.pdf'' AND enviado_por = auth.uid()') = 1);
SELECT t('impressão digital malfeita é recusada', t_mesa(:'c1', jsonb_build_object('laudo_url', :'base' || :'c1' || '/b.pdf', 'laudo_arquivo', '{"sha256": "x"}'::jsonb)) LIKE '%agua_laudo_arquivos_sha256_check%');
SELECT t('outro laudo não apaga o anterior', t_mesa(:'c1', jsonb_build_object('laudo_url', :'base' || :'c1' || '/b.pdf')) = 'ok:1' AND t_n('agua_laudo_arquivos') = 2);
SELECT t('voltar ao anterior é aceito, sem repetir registro', t_mesa(:'c1', jsonb_build_object('laudo_url', :'base' || :'c1' || '/a.pdf')) = 'ok:1' AND t_n('agua_laudo_arquivos') = 2);
SELECT t('laudo não se retira', t_mesa(:'c1', '{"laudo_url": null}') LIKE 'O laudo anexado não pode ser retirado%' AND (t_c(1)).laudo_url IS NOT NULL);
SELECT t('mesa continua sem gravar campo de fora da lista', t_mesa(:'c1', '{"coletor_id": null}') LIKE 'Campo não permitido%');
SELECT t('arquivo de laudo não se altera nem se apaga', t_cli('UPDATE storage.objects SET metadata = ''{}'' WHERE bucket_id = ''agua-laudos''') = 'ok:0' AND t_cli('DELETE FROM storage.objects') = 'ok:0');
SELECT t('registro dos arquivos é só leitura', t_cli('DELETE FROM agua_laudo_arquivos') LIKE 'permission denied%' AND t_cli('UPDATE agua_laudo_arquivos SET sha256 = NULL') LIKE 'permission denied%'
  AND t_cli(format('INSERT INTO agua_laudo_arquivos (coleta_id, caminho) VALUES (%L, ''z'')', :'c1')) LIKE 'permission denied%' AND t_cli('SELECT * FROM agua_laudo_arquivos') = 'ok:2');
SELECT set_config('t.senha', '', false);
SELECT t('sem senha a mesa não grava', t_mesa(:'c1', '{"ph": 1}') = 'REAUTH_NECESSARIA');
SELECT set_config('t.senha', 'ok', false);

-- ── escrita direta ──
SELECT t('série histórica não muda por fora', t_cli('UPDATE agua_coletas SET ph = 1 WHERE uuid_cliente IS NULL') = 'ok:0');
SELECT t('coleta com laudo não muda por fora', t_cli(format('UPDATE agua_coletas SET dbo = 1, ph = 1, status = ''quarentena'' WHERE id = %L', :'c1')) = 'ok:1' AND (t_c(1)).dbo = 3 AND (t_c(1)).ph = 7.2 AND (t_c(1)).status = 'completo');
SELECT t('coleta não se apaga', t_cli('DELETE FROM agua_coletas') LIKE 'permission denied%');
SELECT t('coleta pronta não se inventa', t_cli('INSERT INTO agua_coletas (ponto_id, campanha_id, data_coleta, dbo, status, uuid_cliente) SELECT ponto_id, campanha_id, ''2026-01-01'', 1, ''completo'', gen_random_uuid() FROM agua_coletas LIMIT 1') LIKE '%row-level security%');
SELECT t('campanha não muda por fora', t_cli('UPDATE agua_campanhas SET ano = 1999, observacoes = ''x''') LIKE 'ok:%' AND t_n('agua_campanhas WHERE ano = 1999 OR observacoes = ''x''') = 0 AND t_cli('DELETE FROM agua_campanhas') LIKE 'permission denied%');
SELECT t(tab || ' não muda nem se apaga por fora', t_cli('UPDATE ' || tab || ' SET atualizado_em = now()') LIKE 'permission denied%' AND t_cli('DELETE FROM ' || tab) LIKE 'permission denied%')
  FROM unnest(ARRAY['agua_pontos_coleta','agua_laboratorios','agua_equipamentos','agua_laudo_templates']) tab;
SELECT t('cadastro novo continua', t_cli('INSERT INTO agua_pontos_coleta (nome) VALUES (''Ponto C'')') = 'ok:1' AND t_cli('INSERT INTO agua_equipamentos (nome) VALUES (''Sonda 2'')') = 'ok:1');
SELECT t('prazo só o super_admin muda', t_cli('UPDATE agua_prazos_analise SET prazo_horas = 1') = 'ok:0' AND t_cli('UPDATE agua_limites_conama SET valor = 1 WHERE parametro = ''dbo''') = 'ok:0');
SELECT t_sou(6);
SELECT t('super_admin muda e fica na trilha', t_cli('UPDATE agua_prazos_analise SET prazo_horas = 24') = 'ok:1' AND t_cli('UPDATE agua_limites_conama SET valor = 6 WHERE parametro = ''dbo''') = 'ok:1'
  AND t_n('trilha_auditoria WHERE tabela IN (''agua_prazos_analise'', ''agua_equipamentos'') OR registro_id = ''classe_2|dbo''') = 3);
SELECT t('anon não lê tabela nenhuma da Água', NOT EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE grantee = 'anon' AND table_name LIKE '%agua\_%'));
SELECT t('funções internas fechadas', NOT EXISTS (SELECT 1 FROM pg_proc p, unnest(ARRAY['anon','authenticated']) r WHERE p.proname IN ('_agua_laudo_registrar','agua_coletas_escrita_direta','agua_campanhas_escrita_direta') AND has_function_privilege(r, p.oid, 'EXECUTE'))
  AND NOT has_function_privilege('anon', 'agua_coleta_enviar(jsonb)', 'EXECUTE'));

-- ── aparelhos com a versão antiga do app ──
SELECT t_sou(1);
CREATE FUNCTION t_antigo(n int, p_ph numeric, p_acao text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN RETURN t_cli(format(
  'INSERT INTO agua_coletas (uuid_cliente, ponto_id, campanha_id, data_coleta, coletor_id, ph, codigo_amostra) SELECT %L, ''00000000-0000-0000-0001-000000000001'', id, ''2026-10-02'', auth.uid(), %s, NULL FROM agua_campanhas WHERE ano = 2026 ON CONFLICT (uuid_cliente) DO %s',
  '00000000-0000-0000-00aa-00000000000' || n, p_ph, p_acao)); END $$;
\set troca 'UPDATE SET ph = EXCLUDED.ph, codigo_amostra = EXCLUDED.codigo_amostra, coletor_id = EXCLUDED.coletor_id'
SELECT t('campanha: upsert antigo devolve a linha', t_cli('INSERT INTO agua_campanhas (ano, ordem) VALUES (2026, ''segunda'') ON CONFLICT (ano, ordem) DO UPDATE SET ano = EXCLUDED.ano, ordem = EXCLUDED.ordem RETURNING id') = 'ok:1');
SELECT t('1º envio antigo', t_antigo(6, 6, :'troca') = 'ok:1');
SELECT (t_c(6)).codigo_amostra AS cod \gset
SELECT t('reenvio antigo não dá erro e não troca o código do frasco', t_antigo(6, 6.5, :'troca') = 'ok:1' AND (t_c(6)).codigo_amostra = :'cod' AND (t_c(6)).ph = 6.5);
SELECT t('versão 53: não regrava', t_antigo(6, 9, 'NOTHING') = 'ok:0' AND (t_c(6)).ph = 6.5);
SELECT t('versão 53: correção com código digitado', t_cli('UPDATE agua_coletas SET ph = 6.7, codigo_amostra = ''FR-9'', dbo = 4, status = ''completo'' WHERE status = ''aguardando_lab'' AND uuid_cliente = ''00000000-0000-0000-00aa-000000000006''') = 'ok:1'
  AND (t_c(6)).ph = 6.7 AND (t_c(6)).codigo_amostra = 'FR-9' AND (t_c(6)).dbo IS NULL AND (t_c(6)).status = 'aguardando_lab');
SELECT t('reenvio antigo depois do laudo: sem erro e sem estrago', t_antigo(1, 2, :'troca') = 'ok:1' AND (t_c(1)).ph = 7.2 AND (t_c(1)).codigo_amostra = 'COL-2026-0001');
SELECT t('foto antiga pode ser reenviada', t_cli($$INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ('agua-fotos-campo', '00000000-0000-0000-00aa-000000000006/foto.jpg', '{}'), ('agua-fotos-campo', '00000000-0000-0000-00aa-000000000006/ab12.jpg', '{}'), ('agua-fotos-campo', '00000000-0000-0000-00aa-000000000001/foto.jpg', '{}')$$) = 'ok:3'
  AND t_cli($$UPDATE storage.objects SET metadata = '{"n": 1}' WHERE name = '00000000-0000-0000-00aa-000000000006/foto.jpg'$$) = 'ok:1');
SELECT t('foto nova e foto de coleta com laudo não se trocam', t_cli($$UPDATE storage.objects SET metadata = '{"n": 1}' WHERE name LIKE '%/ab12.jpg' OR name = '00000000-0000-0000-00aa-000000000001/foto.jpg'$$) = 'ok:0' AND t_cli($$DELETE FROM storage.objects WHERE bucket_id = 'agua-fotos-campo'$$) = 'ok:0');
SELECT currval('t_ok') || ' conferências passaram';
