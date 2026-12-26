-- Conferências da migration 423: o motivo entra só quando falta mesmo, e nunca trava a coleta.
SELECT setval('t_ok', 1, false) \gset
CREATE FUNCTION t_u(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-0000-00bb-00000000000' || n)::uuid $$;
CREATE FUNCTION t_m(n int, extra jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE r jsonb; BEGIN
  r := t_envia((t_p(n, '{}') - 'campanha_ano' - 'campanha_ordem') || extra || jsonb_build_object('uuid_cliente', t_u(n)));   -- o app não manda campanha IF r ? 'erro' THEN RETURN r; END IF;
  RETURN COALESCE((SELECT faltas_motivos FROM agua_coletas WHERE id = (r->>'id')::uuid), 'null'); END $$;
SELECT t_sou(1);
-- Já aconteceu de a função ser reescrita a partir de uma versão velha: o que não é motivo tem de ser igual ao que havia antes.
SELECT t('a 423 só acrescenta o motivo ao envio', (SELECT regexp_replace(p.prosrc,
    E'  v\\.faltas_motivos := [^\n]*\n\n|,\\s*(v\\.)?faltas_motivos(?=\\))|, faltas_motivos = v\\.faltas_motivos', '', 'g') = a.prosrc
  FROM pg_proc p, t_antes a WHERE p.proname = 'agua_coleta_enviar'));
SELECT t('app publicado, sem o campo e sem campanha, envia igual', t_m(1, '{}') = 'null');
SELECT t('app antigo, que manda a campanha, também', t_m(7, '{"campanha_ano": 2026, "campanha_ordem": "primeira"}') = 'null');
SELECT t('os três motivos', t_m(2, '{"lat": null, "ph": null, "faltas_motivos": {"gps": "sem_sinal", "foto": "chuva", "medicao": "sonda_defeito"}}')
  = '{"gps": "sem_sinal", "foto": "chuva", "medicao": "sonda_defeito"}');
SELECT t('motivo do que não faltou é descartado', t_m(3, '{"turbidez": 40, "condutividade_eletrica": 90, "faltas_motivos": {"gps": "sem_sinal", "foto": "chuva", "medicao": "outro"}}') = '{"foto": "chuva"}');
SELECT t('item ou código estranho é descartado, a coleta entra', t_m(4, '{"faltas_motivos": {"foto": "<b>x</b>", "outra": "chuva"}}') = 'null');
SELECT t('formato errado não trava', t_m(5, '{"faltas_motivos": ["foto"]}') = 'null' AND t_m(6, '{"faltas_motivos": "chuva"}') = 'null');
SELECT t('correção troca o motivo', t_m(2, '{"lat": null, "corrigida": true, "faltas_motivos": {"gps": "desligado"}}') = '{"gps": "desligado"}');
SELECT t('localização que chegou depois apaga o motivo', t_m(2, '{"corrigida": true, "faltas_motivos": {"gps": "desligado"}}') = 'null');
SELECT t('a mesa vê o motivo', (SELECT faltas_motivos = '{"foto": "chuva"}' FROM vw_agua_coletas_detalhe WHERE id = (SELECT id FROM agua_coletas WHERE uuid_cliente = t_u(3))));
SELECT t('o painel público não vê', NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'agua_publico_coletas' AND 'faltas_motivos' = ANY(proargnames)));
SELECT t('a função de limpeza não é chamada de fora', NOT has_function_privilege('authenticated', '_agua_faltas_motivos(jsonb, agua_coletas)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'agua_coleta_enviar(jsonb)', 'EXECUTE') AND has_function_privilege('authenticated', 'agua_coleta_enviar(jsonb)', 'EXECUTE'));
SELECT t('a view segue com a permissão de quem lê', (SELECT 'security_invoker=true' = ANY(reloptions) FROM pg_class WHERE relname = 'vw_agua_coletas_detalhe'));
SELECT t('aviso novo só para o app da Água', (SELECT array_agg(d.app || ' ' || v.versao) = '{agua 1.1}' FROM lgpd_documento_versoes v JOIN lgpd_documentos d ON d.id = v.documento_id));
SELECT t('registro de tratamento atualizado uma vez', (SELECT observacoes LIKE 'texto Migration 423:%' FROM lgpd_tratamentos WHERE codigo = 'TRAT-018'));
SELECT currval('t_ok') || ' conferências da 423 passaram';
