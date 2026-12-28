-- 442 — Biomonitor: lote de berçário cancelado não volta pelo celular.
--
-- A 398c cancelou 3 entradas repetidas no berçário. Em 26/12/2026 um celular
-- que ainda tinha a cópia antiga sincronizou: o envio regrava a linha inteira
-- (upsert por uuid_cliente) e dois lotes voltaram a valer, cada um com uma
-- soltura nova. Os soltos contados foram de 2.189 para 2.198.
--
-- A trava vale só para quem chega pelo app ou pela mesa (auth.uid() presente);
-- rotina do servidor e migration continuam podendo mexer. O envio é aceito e
-- devolve o id, senão ficaria tentando para sempre no aparelho.
-- Nomes com "_z_": os gatilhos correm em ordem alfabética e estes precisam vir
-- depois dos que preenchem grupo e temporada.

CREATE OR REPLACE FUNCTION public.trg_lotes_bercario_cancelado_fica()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $f$
BEGIN
  IF OLD.status = 'cancelado' AND auth.uid() IS NOT NULL THEN RETURN OLD; END IF;
  RETURN NEW;
END $f$;
CREATE OR REPLACE TRIGGER trg_lotes_bercario_z_cancelado
  BEFORE UPDATE ON public.lotes_bercario FOR EACH ROW EXECUTE FUNCTION trg_lotes_bercario_cancelado_fica();

-- Soltura de lote cancelado chega anulada (0 filhotes, sem ninho nem lote).
CREATE OR REPLACE FUNCTION public.trg_soltura_de_lote_cancelado()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
  IF auth.uid() IS NOT NULL AND NEW.lote_bercario_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM lotes_bercario WHERE id = NEW.lote_bercario_id AND status = 'cancelado') THEN
    NEW.qtd_soltada := 0;
    NEW.ninho_id := NULL;
    NEW.lote_bercario_id := NULL;
    NEW.grupo_id := NULL;
    NEW.observacoes := concat_ws(' ', NEW.observacoes, 'ANULADA: soltura de um lote cancelado por ser entrada repetida.');
  END IF;
  RETURN NEW;
END $f$;
CREATE OR REPLACE TRIGGER trg_solturas_filhotes_z_lote_cancelado
  BEFORE INSERT OR UPDATE ON public.solturas_filhotes FOR EACH ROW EXECUTE FUNCTION trg_soltura_de_lote_cancelado();

REVOKE ALL ON FUNCTION public.trg_lotes_bercario_cancelado_fica() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_soltura_de_lote_cancelado() FROM PUBLIC, anon, authenticated;

-- ── Dados: os dois lotes que voltaram, no mesmo molde da 398c ─────────
-- Lote repetido = mesmo ninho, dia e quantidade; fica o primeiro. Conferido
-- também contra a cópia da 398c: só entra quem já tinha sido cancelado lá.
DO $m$
DECLARE v_dup uuid[]; v_n int; v_soltos int; v_vivos int;
  c_temp uuid := (SELECT temporada_id FROM bio_fechamentos_temporada WHERE ativo LIMIT 1);
BEGIN
  IF c_temp IS NULL THEN RETURN; END IF;   -- banco novo: não há o que corrigir
  SELECT array_agg(x.id) INTO v_dup FROM (
    SELECT l.id, row_number() OVER (PARTITION BY l.ninho_id, l.data_entrada, l.qtd_entrada ORDER BY l.criado_em) AS rn
    FROM lotes_bercario l JOIN ninhos_quelonios n ON n.id = l.ninho_id
    WHERE n.temporada_id = c_temp AND l.status <> 'cancelado') x
   JOIN bio_fechamento_398_backup b ON b.tabela = 'lotes_bercario' AND b.registro_id = x.id
   WHERE x.rn > 1;
  IF COALESCE(array_length(v_dup, 1), 0) <> 2 THEN RAISE EXCEPTION '442: esperava 2 lotes, achei %', COALESCE(array_length(v_dup, 1), 0); END IF;

  INSERT INTO bio_fechamento_398_backup SELECT 'lotes_bercario (442)', l.id, 'alterado', to_jsonb(l) FROM lotes_bercario l WHERE l.id = ANY (v_dup);
  INSERT INTO bio_fechamento_398_backup SELECT 'solturas_filhotes (442)', s.id, 'alterado', to_jsonb(s) FROM solturas_filhotes s WHERE s.lote_bercario_id = ANY (v_dup);

  UPDATE solturas_filhotes s SET qtd_soltada = 0, ninho_id = NULL, lote_bercario_id = NULL, grupo_id = NULL,
         observacoes = concat_ws(' ', s.observacoes, 'ANULADA em 28/12/2026: soltura repetida, de um lote já cancelado (ninho ' || n.numero_ninho || ').')
    FROM ninhos_quelonios n WHERE n.id = s.ninho_id AND s.lote_bercario_id = ANY (v_dup);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 2 THEN RAISE EXCEPTION '442: esperava 2 solturas, achei %', v_n; END IF;

  UPDATE lotes_bercario l SET status = 'cancelado', ninho_id = NULL, bercario_id = NULL, grupo_id = NULL, temporada_id = NULL,
         observacoes = concat_ws(' ', l.observacoes, 'CANCELADO em 25/12/2026 e de novo em 28/12/2026: entrada repetida do ninho ' || n.numero_ninho || '.')
    FROM ninhos_quelonios n WHERE n.id = l.ninho_id AND l.id = ANY (v_dup);

  SELECT SUM(s.qtd_soltada) INTO v_soltos FROM solturas_filhotes s JOIN ninhos_quelonios n ON n.id = s.ninho_id WHERE n.temporada_id = c_temp;
  SELECT SUM(e.filhotes_vivos) INTO v_vivos FROM eclosoes_ninho e JOIN ninhos_quelonios n ON n.id = e.ninho_id WHERE n.temporada_id = c_temp;
  IF v_soltos <> v_vivos THEN RAISE EXCEPTION '442: soltos contados (%) diferente de vivos registrados (%)', v_soltos, v_vivos; END IF;
END $m$;
