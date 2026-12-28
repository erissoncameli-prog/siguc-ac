-- 440 — A nota do resumo anual que o DIMA lê passa a dizer Sigabio (28/12/2026, com o "sim" do dono).
-- Só o texto muda: a resposta é comparada antes e depois, e qualquer outra diferença desfaz tudo.
DO $mig$
DECLARE
  v_def  text := pg_get_functiondef('public.fn_apix_resumo_anual()'::regprocedure);
  v_novo text := replace(v_def, 'igual à linha do tempo do SIGUC.', 'igual à linha do tempo do Sigabio.');
  v_antes jsonb := public.fn_apix_resumo_anual();
  v_depois jsonb;
BEGIN
  IF v_novo = v_def THEN
    IF v_def ~* 'siguc' THEN RAISE EXCEPTION '440: a nota do resumo anual não é a que esta migration conhece'; END IF;
    RETURN;
  END IF;
  EXECUTE v_novo;
  v_depois := public.fn_apix_resumo_anual();
  IF v_depois - 'temporada' IS DISTINCT FROM v_antes - 'temporada'
     OR v_depois->>'temporada' IS DISTINCT FROM replace(v_antes->>'temporada', 'SIGUC', 'Sigabio') THEN
    RAISE EXCEPTION '440: a resposta mudou além do nome';
  END IF;
END
$mig$;
