-- 432 — Registrar devolução não apaga a manutenção nem a baixa do equipamento.
-- A função punha "disponivel" em todo id recebido. Dois erros:
--   1. o que foi para manutenção (ou baixado) ainda com o monitor voltava a "disponivel" na devolução, e outro monitor podia retirar;
--   2. id que não estava aberto NESTA cautela (já devolvido, e talvez com outro monitor) também virava "disponivel".
-- Agora só muda o que voltou nesta chamada E estava "em_cautela". Mesma assinatura: as permissões continuam as de antes.
CREATE OR REPLACE FUNCTION public.biomonitor_devolver_equipamentos(p_cautela_id uuid, p_equipamento_ids uuid[], p_observacao text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_pendentes int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid()
    AND perfil IN ('tecnico','gestor','super_admin') AND ativo) THEN
    RAISE EXCEPTION 'Sem permissão para devolver equipamento';
  END IF;

  WITH voltou AS (
    UPDATE biomonitor_cautela_itens
       SET devolvido_em = now(), devolvido_por = auth.uid(), observacao_devolucao = p_observacao
     WHERE cautela_id = p_cautela_id
       AND equipamento_id = ANY(p_equipamento_ids)
       AND devolvido_em IS NULL
    RETURNING equipamento_id
  )
  UPDATE biomonitor_equipamentos e SET status = 'disponivel'
    FROM voltou v
   WHERE e.id = v.equipamento_id AND e.status = 'em_cautela';

  SELECT count(*) INTO v_pendentes FROM biomonitor_cautela_itens
   WHERE cautela_id = p_cautela_id AND devolvido_em IS NULL;

  UPDATE biomonitor_cautelas
     SET status = CASE WHEN v_pendentes = 0 THEN 'devolvida' ELSE 'parcial' END
   WHERE id = p_cautela_id;

  IF v_pendentes = 0 THEN
    UPDATE notificacoes
       SET status = 'resolvida', resolvido_em = now()
     WHERE tipo = 'biomonitor' AND status <> 'resolvida'
       AND meta->>'subtipo' = 'cautela_vencimento'
       AND meta->>'cautela_id' = p_cautela_id::text;
  END IF;
END;
$function$;
