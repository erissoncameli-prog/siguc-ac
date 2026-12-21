-- Teste da migration 379 (análise do CAR novo + aviso), em PRODUÇÃO, tudo desfeito no fim (RAISE).
-- Pega um CAR real inscrito depois de 06/2025 que a regra classifica como "alta", simula uma
-- execução com o evento 'novo' dele e confere: 1 análise, 1 notificação, 1 e-mail na fila, e que
-- rodar de novo não duplica nada. Resultado esperado: erro "TUDO CERTO (desfeito): …".
DO $$
DECLARE v_ex uuid; r jsonb; v_cod text; v_uc uuid; n_an int; n_not int; n_mail int; v_msg text; v_meta jsonb; r2 jsonb;
BEGIN
  SELECT i.cod_imovel, u.uc_id INTO v_cod, v_uc FROM car_sicar_imoveis i JOIN car_sicar_imovel_uc u USING (cod_imovel)
   WHERE i.dat_criacao >= '2025-06-01' AND u.ativo AND car_sicar_comparar(i.cod_imovel)->>'classe' = 'alta' LIMIT 1;
  IF v_cod IS NULL THEN RAISE EXCEPTION 'FALHOU: nenhum CAR recente com chance alta para testar'; END IF;
  INSERT INTO car_sicar_execucoes (situacao, concluida_em, linha_base, origem) VALUES ('processada', now(), false, 'teste') RETURNING id INTO v_ex;
  INSERT INTO car_sicar_eventos (execucao_id, cod_imovel, uc_id, tipo, detalhes)
    VALUES (v_ex, v_cod, v_uc, 'novo', jsonb_build_object('area_na_uc_ha', 12.3, 'pct_imovel_na_uc', 99.1));
  r := car_sicar_pos_processar(v_ex);
  r2 := car_sicar_pos_processar(v_ex);  -- repetir não duplica
  SELECT count(*) INTO n_an FROM car_sicar_analises WHERE execucao_id = v_ex;
  SELECT count(*), max(mensagem), max(meta::text)::jsonb INTO n_not, v_msg, v_meta FROM notificacoes WHERE meta->>'execucao_id' = v_ex::text;
  SELECT count(*) INTO n_mail FROM car_sicar_avisos_email WHERE execucao_id = v_ex;
  IF n_an <> 1 OR n_not <> 1 OR n_mail <> 1 THEN RAISE EXCEPTION 'FALHOU an=% not=% mail=% r=% r2=%', n_an, n_not, n_mail, r, r2; END IF;
  IF (r2->>'analisados')::int <> 0 OR (r2->>'notificacoes')::int <> 0 THEN RAISE EXCEPTION 'FALHOU: repetir duplicou %', r2; END IF;
  IF v_meta::text ~* 'cpf|nome_compl' THEN RAISE EXCEPTION 'FALHOU: dado pessoal no aviso'; END IF;
  RAISE EXCEPTION 'TUDO CERTO (desfeito): r=% msg=%', r, v_msg;
END $$;
