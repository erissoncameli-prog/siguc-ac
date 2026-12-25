-- 398c — Biomonitor: fechamento da temporada 2026/2027 (dados).
--
-- Informado e confirmado por Erisson Cameli Santiago em 25/12/2026:
--   • ~6.500 filhotes soltos no total da temporada, soltura em 17/12/2026;
--   • 50 ninhos comidos por cachorro na Praia Berçário 01 JE, incluindo os
--     12 já lançados na visita de 05/11;
--   • os filhotes vivos já registrados sem soltura (586) foram soltos em 17/12;
--   • os demais ninhos goraram. Divisão entre as praias: estimada pelos ovos.
--
-- Bloco único: qualquer conferência que falhe desfaz tudo. O estado anterior
-- fica em bio_fechamento_398_backup (sem acesso pelo cliente).

CREATE TABLE IF NOT EXISTS public.bio_fechamento_398_backup (
  tabela text NOT NULL, registro_id uuid NOT NULL, acao text NOT NULL,
  antes jsonb, em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tabela, registro_id));
ALTER TABLE public.bio_fechamento_398_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bio_fechamento_398_backup FROM anon, authenticated;

DO $m$
DECLARE
  c_temp  uuid := 'd2d32340-77af-406c-a38c-99f0574f0186';
  c_je    uuid := 'b1d1c3e2-2b9b-474e-9baa-33f1849b3ba0';
  c_fa    uuid := '9bbb0c3f-35a4-4683-a479-c5d32134ca80';
  c_grupo uuid := '2e918c54-3696-462f-bf73-22c885e875fa';
  c_user  uuid := '54f52900-bc41-4a98-b43d-fe502b567398';
  c_mon   uuid := '6e5ae3a2-e8f9-4e12-8e50-e42b1f49908b';
  c_total int  := 6500;  c_pred int := 50;  c_data date := '2026-12-17';
  c_nota  text := 'Lançamento retroativo no fechamento da temporada (25/12/2026).';
  v_dup uuid[]; v_ids uuid[]; v_n int; v_q int;
  v_falta int; v_eje numeric; v_efa numeric; v_nje int; v_predest int; v_est_je int;
  v_cje int; v_cfa int; v_fje uuid; v_ffa uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM bio_fechamentos_temporada WHERE temporada_id = c_temp AND ativo) THEN
    RAISE EXCEPTION '398c: a temporada já tem fechamento';
  END IF;

  -- ── 1. Lotes de berçário repetidos (mesmo ninho, dia e quantidade) ──
  -- Fica o primeiro; o repetido vira cancelado e sai dos vínculos, senão a
  -- "entrada no berçário" continuaria contando em dobro.
  SELECT array_agg(id) INTO v_dup FROM (
    SELECT id, row_number() OVER (PARTITION BY ninho_id, data_entrada, qtd_entrada ORDER BY criado_em) AS rn
    FROM lotes_bercario WHERE temporada_id = c_temp AND ninho_id IS NOT NULL) x WHERE rn > 1;
  IF COALESCE(array_length(v_dup, 1), 0) <> 3 THEN RAISE EXCEPTION '398c: esperava 3 lotes repetidos, achei %', array_length(v_dup, 1); END IF;

  INSERT INTO bio_fechamento_398_backup SELECT 'lotes_bercario', l.id, 'alterado', to_jsonb(l) FROM lotes_bercario l WHERE l.id = ANY (v_dup);
  INSERT INTO bio_fechamento_398_backup SELECT 'filhotes_bercario', f.id, 'alterado', to_jsonb(f) FROM filhotes_bercario f WHERE f.lote_id = ANY (v_dup);
  INSERT INTO bio_fechamento_398_backup SELECT 'solturas_filhotes', s.id, 'alterado', to_jsonb(s) FROM solturas_filhotes s WHERE s.lote_bercario_id = ANY (v_dup);

  UPDATE solturas_filhotes s SET qtd_soltada = 0, ninho_id = NULL, lote_bercario_id = NULL, grupo_id = NULL,
         observacoes = concat_ws(' ', s.observacoes, 'ANULADA em 25/12/2026: soltura repetida do mesmo lote (ninho ' || n.numero_ninho || ').')
    FROM ninhos_quelonios n WHERE n.id = s.ninho_id AND s.lote_bercario_id = ANY (v_dup);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 THEN RAISE EXCEPTION '398c: esperava 1 soltura repetida, achei %', v_n; END IF;

  UPDATE filhotes_bercario SET grupo_id = NULL, bercario_id = NULL, temporada_id = NULL,
         observacoes = concat_ws(' ', observacoes, 'Lote repetido, cancelado em 25/12/2026.')
   WHERE lote_id = ANY (v_dup);
  UPDATE lotes_bercario l SET status = 'cancelado', ninho_id = NULL, bercario_id = NULL, grupo_id = NULL, temporada_id = NULL,
         observacoes = concat_ws(' ', l.observacoes, 'CANCELADO em 25/12/2026: entrada repetida do ninho ' || n.numero_ninho || '.')
    FROM ninhos_quelonios n WHERE n.id = l.ninho_id AND l.id = ANY (v_dup);

  -- ── 2. Soltura dos filhotes vivos já registrados ────────────────────
  INSERT INTO bio_fechamento_398_backup
  SELECT 'ninhos_quelonios', n.id, 'alterado', jsonb_build_object('status', n.status, 'fechamento_id', n.fechamento_id)
    FROM ninhos_quelonios n JOIN eclosoes_ninho e ON e.ninho_id = n.id
   WHERE n.temporada_id = c_temp AND e.filhotes_vivos > 0
     AND NOT EXISTS (SELECT 1 FROM solturas_filhotes s WHERE s.ninho_id = n.id);
  INSERT INTO bio_fechamento_398_backup
  SELECT 'lotes_bercario', l.id, 'alterado', to_jsonb(l) FROM lotes_bercario l
   WHERE l.ninho_id IN (SELECT registro_id FROM bio_fechamento_398_backup WHERE tabela = 'ninhos_quelonios');
  INSERT INTO bio_fechamento_398_backup
  SELECT 'filhotes_bercario', f.id, 'alterado', to_jsonb(f) FROM filhotes_bercario f JOIN lotes_bercario l ON l.id = f.lote_id
   WHERE l.ninho_id IN (SELECT registro_id FROM bio_fechamento_398_backup WHERE tabela = 'ninhos_quelonios');

  WITH ins AS (
    INSERT INTO solturas_filhotes (uuid_cliente, ninho_id, lote_bercario_id, via_bercario, data_soltura, qtd_soltada, mortalidade, predacao_soltura, observacoes, monitor_id, sincronizado_em)
    SELECT gen_random_uuid(), n.id, l.id, l.id IS NOT NULL, c_data, e.filhotes_vivos, 0, false, c_nota, c_mon, now()
      FROM ninhos_quelonios n
      JOIN eclosoes_ninho e ON e.ninho_id = n.id
      LEFT JOIN lotes_bercario l ON l.ninho_id = n.id
     WHERE n.id IN (SELECT registro_id FROM bio_fechamento_398_backup WHERE tabela = 'ninhos_quelonios')
    RETURNING id, qtd_soltada)
  , b AS (INSERT INTO bio_fechamento_398_backup SELECT 'solturas_filhotes', id, 'inserido', NULL FROM ins)
  SELECT count(*), sum(qtd_soltada) INTO v_n, v_q FROM ins;
  IF v_q <> 586 THEN RAISE EXCEPTION '398c: esperava soltar 586, deu %', v_q; END IF;

  UPDATE filhotes_bercario f SET status = 'soltado' FROM lotes_bercario l
   WHERE l.id = f.lote_id AND f.status = 'ativo'
     AND l.ninho_id IN (SELECT registro_id FROM bio_fechamento_398_backup WHERE tabela = 'ninhos_quelonios');

  -- ── 3. Divisão da parte estimada, proporcional aos ovos ─────────────
  SELECT COALESCE(SUM(s.qtd_soltada) FILTER (WHERE n.praia_atual_id = c_je), 0),
         COALESCE(SUM(s.qtd_soltada) FILTER (WHERE n.praia_atual_id = c_fa), 0)
    INTO v_cje, v_cfa
    FROM solturas_filhotes s JOIN ninhos_quelonios n ON n.id = s.ninho_id WHERE n.temporada_id = c_temp;
  SELECT SUM(o.viaveis) FILTER (WHERE n.praia_atual_id = c_je), SUM(o.viaveis) FILTER (WHERE n.praia_atual_id = c_fa),
         COUNT(*) FILTER (WHERE n.praia_atual_id = c_je), COUNT(*)
    INTO v_eje, v_efa, v_nje, v_n
    FROM ninhos_quelonios n JOIN vw_ninho_ovos o ON o.ninho_id = n.id
   WHERE n.temporada_id = c_temp AND n.status = 'transferido';
  IF v_n <> 409 THEN RAISE EXCEPTION '398c: esperava 409 ninhos sem desfecho, achei %', v_n; END IF;
  SELECT c_pred - COUNT(*) INTO v_predest FROM ninhos_quelonios n JOIN vw_ninho_ovos o ON o.ninho_id = n.id
   WHERE n.temporada_id = c_temp AND n.praia_atual_id = c_je AND n.status = 'perdido' AND o.perda_predacao > 0;
  v_eje   := v_eje - ROUND(v_predest * v_eje / v_nje);     -- ovos dos ninhos predados não eclodem
  v_falta := c_total - v_cje - v_cfa;
  v_est_je := ROUND(v_falta * v_eje / (v_eje + v_efa));

  INSERT INTO bio_fechamentos_temporada (temporada_id, praia_id, grupo_id, data_soltura, soltos_informado, ninhos_predados_informado, predador, metodo, observacoes, lancado_por)
  VALUES (c_temp, c_je, c_grupo, c_data, v_cje + v_est_je, c_pred, 'cachorro',
    'Total aproximado informado pela equipe (6.500 filhotes na temporada); divisão entre as praias proporcional aos ovos sem desfecho.',
    'Relato: um cachorro comeu 50 ninhos nesta praia (12 já lançados na visita de 05/11). Os demais ninhos goraram.', c_user)
  RETURNING id INTO v_fje;
  INSERT INTO bio_fechamentos_temporada (temporada_id, praia_id, grupo_id, data_soltura, soltos_informado, ninhos_predados_informado, metodo, observacoes, lancado_por)
  VALUES (c_temp, c_fa, c_grupo, c_data, c_total - (v_cje + v_est_je), 0,
    'Total aproximado informado pela equipe (6.500 filhotes na temporada); divisão entre as praias proporcional aos ovos sem desfecho.',
    'Os ninhos que não eclodiram goraram, segundo a equipe.', c_user)
  RETURNING id INTO v_ffa;

  -- ── 4. Encerra os ninhos sem desfecho ───────────────────────────────
  INSERT INTO bio_fechamento_398_backup
  SELECT 'ninhos_quelonios', id, 'alterado', jsonb_build_object('status', status, 'fechamento_id', fechamento_id)
    FROM ninhos_quelonios WHERE temporada_id = c_temp AND status = 'transferido';
  UPDATE ninhos_quelonios SET status = 'encerrado', fechamento_id = CASE praia_atual_id WHEN c_je THEN v_fje WHEN c_fa THEN v_ffa END
   WHERE temporada_id = c_temp AND status = 'transferido';

  -- ── 5. Alertas de eclosão atrasada perderam o objeto ────────────────
  INSERT INTO bio_fechamento_398_backup
  SELECT 'alertas_quelonios', id, 'alterado', to_jsonb(a) FROM alertas_quelonios a
   WHERE a.temporada_id = c_temp AND a.parametro = 'atraso_eclosao' AND a.status IN ('aberto', 'ciente');
  UPDATE alertas_quelonios SET status = 'resolvido', resolvido_por = c_user, resolvido_em = now(),
         observacao = concat_ws(' ', observacao, 'Resolvido no fechamento da temporada (25/12/2026).')
   WHERE temporada_id = c_temp AND parametro = 'atraso_eclosao' AND status IN ('aberto', 'ciente');

  -- ── Conferência final ───────────────────────────────────────────────
  IF (SELECT SUM(s.qtd_soltada) FROM solturas_filhotes s JOIN ninhos_quelonios n ON n.id = s.ninho_id WHERE n.temporada_id = c_temp)
     <> (SELECT SUM(e.filhotes_vivos) FROM eclosoes_ninho e JOIN ninhos_quelonios n ON n.id = e.ninho_id WHERE n.temporada_id = c_temp)
  THEN RAISE EXCEPTION '398c: soltos contados diferente de vivos registrados'; END IF;
END $m$;
