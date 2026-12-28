-- 444 · Biomonitor: a mesa corrige o nascimento já lançado
-- Vivos, mortos, não nascidos, data e postura de um ninho aberto não tinham onde ser corrigidos: o app só reabre a postura.
-- biomonitor_corrigir_nascimento() muda tudo de uma vez e:
--   · leva a mudança dos vivos ao lote do berçário e à soltura do ninho (nos 145 ninhos com filhote de 2026 os três
--     números são iguais). Sem isso, o total informado da temporada (contado + estimado) deixaria de fechar;
--   · guarda os números antigos em ninhos_validacao_historico.mudancas, com quem, quando e de onde saiu o número;
--   · depois dela, envio atrasado do celular não traz o número velho de volta;
--   · contagem conferida que continua sem fechar é aceita: eclosoes_ninho.diferenca_aceita guarda a diferença vista, e o
--     ninho sai da lista "Contagem não fecha" (vw_ninho_eclosao.a_conferir) enquanto a diferença for aquela.

ALTER TABLE public.eclosoes_ninho
  ADD COLUMN IF NOT EXISTS corrigido_em     timestamptz,
  ADD COLUMN IF NOT EXISTS diferenca_aceita smallint;
ALTER TABLE public.ninhos_validacao_historico ADD COLUMN IF NOT EXISTS mudancas jsonb;
COMMENT ON COLUMN public.eclosoes_ninho.corrigido_em     IS 'Última correção pela mesa (biomonitor_corrigir_nascimento). Preenchida: o celular não muda mais a contagem.';
COMMENT ON COLUMN public.eclosoes_ninho.diferenca_aceita IS 'Diferença entre a postura e a contagem que a mesa conferiu e aceitou.';
COMMENT ON COLUMN public.ninhos_validacao_historico.mudancas IS 'Correção do nascimento: {"vivos":[antes,depois],…}. Vazio {} = conferiu e manteve.';

-- ── Depois da correção da mesa, o celular não traz o número velho ───────
CREATE OR REPLACE FUNCTION public.trg_bio_protege_nascimento_corrigido()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_mesa boolean := COALESCE(current_setting('bio.corrige_nascimento', true), '') = 'on';
BEGIN
  IF v_mesa THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'eclosoes_ninho' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.corrigido_em := NULL; NEW.diferenca_aceita := NULL;
      RETURN NEW;
    END IF;
    NEW.corrigido_em := OLD.corrigido_em; NEW.diferenca_aceita := OLD.diferenca_aceita;
    IF OLD.corrigido_em IS NOT NULL THEN
      NEW.ninho_id := OLD.ninho_id; NEW.data_nascimento := OLD.data_nascimento; NEW.filhotes_vivos := OLD.filhotes_vivos;
      NEW.filhotes_mortos := OLD.filhotes_mortos; NEW.ovos_nao_nascidos := OLD.ovos_nao_nascidos;
      NEW.filhotes_anomalia := LEAST(NEW.filhotes_anomalia, OLD.filhotes_vivos);
    END IF;
  ELSIF TG_TABLE_NAME = 'ninhos_quelonios' THEN
    -- com correção pedida (em_correcao), quem corrige a postura é o monitor, no app
    IF OLD.status_validacao::text <> 'em_correcao'
       AND (NEW.qtd_ovos IS DISTINCT FROM OLD.qtd_ovos OR NEW.ovos_integros IS DISTINCT FROM OLD.ovos_integros)
       AND EXISTS (SELECT 1 FROM eclosoes_ninho WHERE ninho_id = OLD.id AND corrigido_em IS NOT NULL) THEN
      NEW.qtd_ovos := OLD.qtd_ovos; NEW.ovos_integros := OLD.ovos_integros;
    END IF;
  ELSIF TG_TABLE_NAME = 'lotes_bercario' THEN
    IF NEW.qtd_entrada IS DISTINCT FROM OLD.qtd_entrada
       AND EXISTS (SELECT 1 FROM eclosoes_ninho WHERE ninho_id = OLD.ninho_id AND corrigido_em IS NOT NULL) THEN
      NEW.qtd_entrada := OLD.qtd_entrada;
    END IF;
  ELSIF TG_TABLE_NAME = 'solturas_filhotes' THEN
    IF NEW.qtd_soltada IS DISTINCT FROM OLD.qtd_soltada
       AND EXISTS (SELECT 1 FROM eclosoes_ninho WHERE ninho_id = OLD.ninho_id AND corrigido_em IS NOT NULL) THEN
      NEW.qtd_soltada := OLD.qtd_soltada;
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.trg_bio_protege_nascimento_corrigido() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER trg_eclosao_z_corrigida BEFORE INSERT OR UPDATE ON public.eclosoes_ninho
  FOR EACH ROW EXECUTE FUNCTION public.trg_bio_protege_nascimento_corrigido();
CREATE OR REPLACE TRIGGER trg_ninhos_z_nascimento_corrigido BEFORE UPDATE OF qtd_ovos, ovos_integros ON public.ninhos_quelonios
  FOR EACH ROW EXECUTE FUNCTION public.trg_bio_protege_nascimento_corrigido();
CREATE OR REPLACE TRIGGER trg_lotes_z_nascimento_corrigido BEFORE UPDATE OF qtd_entrada ON public.lotes_bercario
  FOR EACH ROW EXECUTE FUNCTION public.trg_bio_protege_nascimento_corrigido();
CREATE OR REPLACE TRIGGER trg_solturas_z_nascimento_corrigido BEFORE UPDATE OF qtd_soltada ON public.solturas_filhotes
  FOR EACH ROW EXECUTE FUNCTION public.trg_bio_protege_nascimento_corrigido();

-- ── Correção ────────────────────────────────────────────────────────────
-- p_antes: o que a pessoa tinha na tela ({data, postura, vivos, mortos, nao_nascidos}); se mudou no meio tempo, nada é gravado.
CREATE OR REPLACE FUNCTION public.biomonitor_corrigir_nascimento(
  p_ninho_id uuid, p_data date, p_postura integer, p_vivos integer, p_mortos integer, p_nao_nascidos integer,
  p_motivo text, p_antes jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  n ninhos_quelonios%ROWTYPE; e eclosoes_ninho%ROWTYPE; l lotes_bercario%ROWTYPE; s solturas_filhotes%ROWTYPE;
  v_delta int; v_dif int; v_mud jsonb := '{}'; v_lotes int; v_solturas int; v_marcados int;
  v_nome text; v_perfil text; v_bercario boolean := false; v_solta boolean := false; v_agora jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(pode_editar('biomonitor'), false) THEN
    RAISE EXCEPTION 'você não pode corrigir o nascimento.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO n FROM ninhos_quelonios WHERE id = p_ninho_id FOR UPDATE;
  SELECT * INTO e FROM eclosoes_ninho WHERE ninho_id = p_ninho_id FOR UPDATE;
  IF n.id IS NULL OR e.id IS NULL THEN RAISE EXCEPTION 'este ninho não tem nascimento registrado.'; END IF;

  IF p_data IS NULL OR p_postura IS NULL OR p_vivos IS NULL OR p_mortos IS NULL OR p_nao_nascidos IS NULL THEN
    RAISE EXCEPTION 'preencha a data e todos os números.';
  END IF;
  IF LEAST(p_postura, p_vivos, p_mortos, p_nao_nascidos) < 0 OR GREATEST(p_postura, p_vivos, p_mortos, p_nao_nascidos) > 1000 THEN
    RAISE EXCEPTION 'confira os números: vão de 0 a 1.000.';
  END IF;
  IF p_postura = 0 THEN RAISE EXCEPTION 'a postura não pode ficar em zero.'; END IF;
  IF p_data IS DISTINCT FROM e.data_nascimento AND (p_data < n.data_encontro OR p_data > (now() AT TIME ZONE 'America/Rio_Branco')::date) THEN
    RAISE EXCEPTION 'a data do nascimento precisa ficar entre o dia em que o ninho foi achado e hoje.';
  END IF;
  IF length(btrim(COALESCE(p_motivo, ''))) < 5 THEN RAISE EXCEPTION 'escreva de onde saiu o número certo.'; END IF;

  v_agora := jsonb_build_object('data', e.data_nascimento, 'postura', n.qtd_ovos, 'vivos', COALESCE(e.filhotes_vivos, 0),
    'mortos', COALESCE(e.filhotes_mortos, 0), 'nao_nascidos', COALESCE(e.ovos_nao_nascidos, 0));
  IF p_antes IS NOT NULL AND p_antes IS DISTINCT FROM v_agora THEN
    RAISE EXCEPTION 'outra pessoa mudou este ninho agora há pouco. Abra o ninho de novo e confira.';
  END IF;

  IF p_postura IS DISTINCT FROM n.qtd_ovos::int AND p_postura < n.qtd_ovos - (SELECT viaveis FROM vw_ninho_ovos WHERE ninho_id = n.id) THEN
    RAISE EXCEPTION 'a postura não pode ser menor que os ovos já perdidos neste ninho.';
  END IF;
  IF COALESCE(e.filhotes_anomalia, 0) > p_vivos THEN
    RAISE EXCEPTION 'este ninho tem % filhotes com anomalia: os vivos não podem ser menos que isso.', e.filhotes_anomalia;
  END IF;
  IF p_vivos = 0 AND COALESCE(e.filhotes_vivos, 0) > 0
     AND EXISTS (SELECT 1 FROM lotes_bercario WHERE ninho_id = n.id AND status::text <> 'cancelado') THEN
    RAISE EXCEPTION 'este ninho tem filhotes no berçário: os vivos não podem ficar em zero.';
  END IF;

  v_delta := p_vivos - COALESCE(e.filhotes_vivos, 0);
  PERFORM set_config('bio.corrige_nascimento', 'on', true);

  IF p_data IS DISTINCT FROM e.data_nascimento THEN v_mud := v_mud || jsonb_build_object('data', jsonb_build_array(e.data_nascimento, p_data)); END IF;
  IF p_postura IS DISTINCT FROM n.qtd_ovos::int THEN v_mud := v_mud || jsonb_build_object('postura', jsonb_build_array(n.qtd_ovos, p_postura)); END IF;
  IF v_delta <> 0 THEN v_mud := v_mud || jsonb_build_object('vivos', jsonb_build_array(COALESCE(e.filhotes_vivos, 0), p_vivos)); END IF;
  IF p_mortos <> COALESCE(e.filhotes_mortos, 0) THEN v_mud := v_mud || jsonb_build_object('mortos', jsonb_build_array(COALESCE(e.filhotes_mortos, 0), p_mortos)); END IF;
  IF p_nao_nascidos <> COALESCE(e.ovos_nao_nascidos, 0) THEN v_mud := v_mud || jsonb_build_object('nao_nascidos', jsonb_build_array(COALESCE(e.ovos_nao_nascidos, 0), p_nao_nascidos)); END IF;

  -- Vivos mudaram: o berçário e a soltura andam junto, quando há um só de cada e eles partiram do número antigo.
  IF v_delta <> 0 THEN
    SELECT count(*) INTO v_lotes FROM lotes_bercario WHERE ninho_id = n.id AND status::text <> 'cancelado';
    SELECT count(*) INTO v_solturas FROM solturas_filhotes WHERE ninho_id = n.id;
    IF v_lotes = 1 THEN
      SELECT * INTO l FROM lotes_bercario WHERE ninho_id = n.id AND status::text <> 'cancelado';
      IF l.qtd_entrada = COALESCE(e.filhotes_vivos, 0) THEN
        SELECT count(*) INTO v_marcados FROM filhotes_bercario WHERE lote_id = l.id;
        IF v_marcados > p_vivos THEN
          RAISE EXCEPTION 'há % filhotes cadastrados um a um no berçário: os vivos não podem ser menos que isso.', v_marcados;
        END IF;
        UPDATE lotes_bercario SET qtd_entrada = p_vivos WHERE id = l.id;
        v_mud := v_mud || jsonb_build_object('bercario', jsonb_build_array(l.qtd_entrada, p_vivos)); v_bercario := true;
      END IF;
    END IF;
    IF v_solturas = 1 AND (v_bercario OR v_lotes = 0) THEN
      SELECT * INTO s FROM solturas_filhotes WHERE ninho_id = n.id;
      IF s.qtd_soltada + v_delta >= 0 AND (v_bercario OR s.qtd_soltada = COALESCE(e.filhotes_vivos, 0)) THEN
        UPDATE solturas_filhotes SET qtd_soltada = s.qtd_soltada + v_delta WHERE id = s.id;
        v_mud := v_mud || jsonb_build_object('soltos', jsonb_build_array(s.qtd_soltada, s.qtd_soltada + v_delta)); v_solta := true;
      END IF;
    END IF;
  END IF;

  IF v_mud ? 'postura' THEN
    UPDATE ninhos_quelonios SET
      qtd_ovos = p_postura,
      -- íntegros = postura − descartados no registro (assim em todos os ninhos abertos)
      ovos_integros = CASE WHEN n.ovos_integros + COALESCE(n.ovos_descartados, 0) = n.qtd_ovos
        THEN GREATEST(p_postura - COALESCE(n.ovos_descartados, 0), 0) ELSE n.ovos_integros END,
      qtd_ovos_estimado_original = CASE WHEN n.contagem_ovos_metodo::text = 'estimado' THEN COALESCE(n.qtd_ovos_estimado_original, n.qtd_ovos) ELSE n.qtd_ovos_estimado_original END,
      contagem_ovos_metodo = CASE WHEN n.contagem_ovos_metodo::text = 'estimado' THEN 'confirmado_eclosao' ELSE n.contagem_ovos_metodo END,
      postura_corrigida_em = now(), postura_corrigida_por = auth.uid()
    WHERE id = n.id;
  END IF;

  UPDATE eclosoes_ninho SET data_nascimento = p_data, filhotes_vivos = p_vivos, filhotes_mortos = p_mortos,
    ovos_nao_nascidos = p_nao_nascidos, corrigido_em = now() WHERE id = e.id;
  SELECT sem_destino INTO v_dif FROM vw_ninho_eclosao WHERE ninho_id = n.id;
  UPDATE eclosoes_ninho SET diferenca_aceita = v_dif WHERE id = e.id;
  PERFORM set_config('bio.corrige_nascimento', '', true);

  SELECT nome_completo, perfil::text INTO v_nome, v_perfil FROM usuarios WHERE id = auth.uid();
  INSERT INTO ninhos_validacao_historico (ninho_id, status_de, status_para, motivo, usuario_id, usuario_nome, perfil, mudancas)
  VALUES (n.id, n.status_validacao::text, n.status_validacao::text, btrim(p_motivo), auth.uid(), v_nome, v_perfil, v_mud);

  RETURN jsonb_build_object('mudancas', v_mud, 'sem_destino', v_dif,
    -- vivos mudaram e o berçário ou a soltura não puderam acompanhar: a tela avisa
    'conferir_bercario', v_delta <> 0 AND ((v_lotes > 0 AND NOT v_bercario) OR (v_solturas > 0 AND NOT v_solta)));
END $$;
REVOKE ALL ON FUNCTION public.biomonitor_corrigir_nascimento(uuid,date,integer,integer,integer,integer,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.biomonitor_corrigir_nascimento(uuid,date,integer,integer,integer,integer,text,jsonb) TO authenticated;

-- ── "A conferir" = não fecha e ninguém aceitou ainda ────────────────────
CREATE OR REPLACE VIEW public.vw_ninho_eclosao WITH (security_invoker = true) AS
SELECT x.*, (x.sem_destino <> 0 AND x.sem_destino IS DISTINCT FROM ec.diferenca_aceita::bigint) AS a_conferir
FROM (
  SELECT e.ninho_id, o.postura, o.viaveis, e.data_nascimento,
    COALESCE(e.filhotes_vivos::integer, 0)    AS vivos,
    COALESCE(e.filhotes_mortos::integer, 0)   AS mortos,
    COALESCE(e.ovos_nao_nascidos::integer, 0) AS nao_nascidos,
    GREATEST(o.viaveis, (COALESCE(e.filhotes_vivos::integer, 0) + COALESCE(e.filhotes_mortos::integer, 0) + COALESCE(e.ovos_nao_nascidos::integer, 0))::bigint) AS incubados,
    o.viaveis - (COALESCE(e.filhotes_vivos::integer, 0) + COALESCE(e.filhotes_mortos::integer, 0) + COALESCE(e.ovos_nao_nascidos::integer, 0)) AS sem_destino
  FROM eclosoes_ninho e JOIN vw_ninho_ovos o ON o.ninho_id = e.ninho_id
) x JOIN eclosoes_ninho ec ON ec.ninho_id = x.ninho_id;

DO $mig$
DECLARE v text; v_novo text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v FROM pg_proc p WHERE p.proname = 'bio_taxas_temporada' AND p.prokind = 'f' AND p.pronamespace = 'public'::regnamespace;
  v_novo := replace(v, 'e.incubados, e.sem_destino', 'e.incubados, e.a_conferir');
  v_novo := replace(v_novo, 'COUNT(*) FILTER (WHERE sem_destino <> 0) ', 'COUNT(*) FILTER (WHERE a_conferir) ');
  IF v_novo NOT LIKE '%FILTER (WHERE a_conferir)%' OR v_novo LIKE '%sem_destino%' THEN RAISE EXCEPTION '444: trecho de bio_taxas_temporada não encontrado'; END IF;
  EXECUTE v_novo;
END $mig$;
