-- Projetos do Mapa das UCs — anotação de campo (migration 376). Roda em PRODUÇÃO numa transação que
-- termina com RAISE (nada fica gravado). Resultado esperado na mensagem:
--   a=b:t n:1 origem:campo lat:-9.9 reg_antes_de_criado:t texto_curto_recusado:t
DO $$
DECLARE u uuid; p uuid; a uuid; b uuid; d jsonb; n int; fora boolean := false;
BEGIN
  SELECT id INTO u FROM usuarios WHERE perfil = 'super_admin' AND ativo LIMIT 1;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  SELECT id INTO p FROM projetos_analise LIMIT 1;
  -- a mesma anotação enviada duas vezes (queda no meio do envio) vira uma linha só
  a := projeto_diario_campo(p, NULL, 'Teste de campo 376', -9.9, -67.8, 7.4, now() - interval '2 hours', '11111111-2222-4333-8444-555555555555');
  b := projeto_diario_campo(p, NULL, 'Teste de campo 376 (reenvio)', -9.9, -67.8, 7.4, now(), '11111111-2222-4333-8444-555555555555');
  SELECT count(*) INTO n FROM projeto_diario WHERE uuid_cliente = '11111111-2222-4333-8444-555555555555';
  -- o detalhe do projeto traz a origem, o ponto e a hora do aparelho
  d := (projeto_detalhe(p)->'diario')->0;
  BEGIN PERFORM projeto_diario_campo(p, NULL, 'x', NULL, NULL, NULL, NULL, gen_random_uuid()); EXCEPTION WHEN OTHERS THEN fora := true; END;
  RAISE EXCEPTION 'RESULTADO a=b:% n:% origem:% lat:% reg_antes_de_criado:% texto_curto_recusado:%', a = b, n, d->>'origem', d->>'lat',
    (d->>'registrado_em')::timestamptz < (d->>'criado_em')::timestamptz, fora;
END $$;
