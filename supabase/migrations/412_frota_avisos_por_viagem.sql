-- 412: avisos da Frota agrupados por viagem. Cada pessoa passa a ter UM aviso por viagem (e por papel: gestão, quem pediu, motorista),
-- que é atualizado a cada andamento e volta a aparecer como novo. Antes eram até oito por viagem. O texto anterior fica no histórico do aviso.
CREATE OR REPLACE FUNCTION frota_notificar(p_destinatario uuid, p_titulo text, p_mensagem text, p_meta jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  -- A cobrança de prazo traz a viagem em ref_id
  v_viagem text := coalesce(p_meta->>'viagem_id', CASE WHEN p_meta->>'origem' = 'viagem' THEN p_meta->>'ref_id' END);
  v_para   text := coalesce(p_meta->>'para', 'motorista');
  v_antes  notificacoes;
BEGIN
  IF p_destinatario IS NULL THEN RETURN; END IF;
  IF v_viagem IS NOT NULL THEN
    p_meta := p_meta || jsonb_build_object('viagem_id', v_viagem, 'para', v_para);
    SELECT * INTO v_antes FROM notificacoes
     WHERE destinatario_id = p_destinatario AND tipo = 'frota' AND meta->>'viagem_id' = v_viagem AND meta->>'para' = v_para
     ORDER BY criado_em DESC LIMIT 1 FOR UPDATE;
    IF FOUND THEN
      INSERT INTO notificacoes_historico (notificacao_id, status_anterior, status_novo, usuario_id, observacao)
      VALUES (v_antes.id, v_antes.status, 'gerada', auth.uid(), concat_ws(' — ', 'Aviso anterior: ' || v_antes.titulo, v_antes.mensagem));
      UPDATE notificacoes SET titulo = p_titulo, mensagem = p_mensagem, meta = p_meta, status = 'gerada', resolvido_em = NULL, criado_em = now()
       WHERE id = v_antes.id;
      RETURN;
    END IF;
  END IF;
  INSERT INTO notificacoes (tipo, status, titulo, mensagem, destinatario_id, meta)
  VALUES ('frota', 'gerada', p_titulo, p_mensagem, p_destinatario, p_meta);
END $$;

-- O aviso atualizado também vai para o celular (só frota_notificar grava criado_em)
CREATE OR REPLACE TRIGGER trg_frota_push_dispatch AFTER INSERT OR UPDATE OF criado_em ON notificacoes
  FOR EACH ROW EXECUTE FUNCTION frota_push_dispatch();

-- Viagem dividida em vários veículos: quem pediu não era avisado da aprovação. Troca pontual no corpo que está em produção.
DO $mig$
DECLARE
  v_corpo text := pg_get_functiondef('frota_aprovar_viagem_multipla(uuid,jsonb,boolean,text)'::regprocedure);
  v_de    text := E'    RETURN NEXT v_filha;\n  END LOOP;\n';
  v_para  text := v_de || $novo$
  PERFORM frota_notificar(v_viagem.solicitante_id, 'Sua viagem foi aprovada',
    format('Destino: %s. Saída prevista %s.%s', v_viagem.destino, to_char(v_viagem.data_saida_prevista,'DD/MM HH24:MI'),
      CASE WHEN jsonb_array_length(p_alocacoes) > 1 THEN format(' O grupo vai em %s veículos.', jsonb_array_length(p_alocacoes)) ELSE '' END),
    jsonb_build_object('modulo','frota','subtipo','viagem_aprovada','viagem_id',v_viagem.id,'para','solicitante'));
$novo$;
BEGIN
  IF (length(v_corpo) - length(replace(v_corpo, v_de, ''))) / length(v_de) <> 1 THEN RAISE EXCEPTION '412: o corpo de frota_aprovar_viagem_multipla mudou'; END IF;
  EXECUTE replace(v_corpo, v_de, v_para);
END $mig$;
