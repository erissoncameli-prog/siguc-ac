-- 382_avancar_notificacao_permissao.sql — quem pode mudar a situação de um aviso.
--
-- avancar_notificacao() é SECURITY DEFINER e não conferia quem chamava: qualquer pessoa
-- logada mudava a situação de QUALQUER aviso (visualizada, resolvida…) de outra pessoa,
-- pulando a RLS de notificacoes. Achado ao fazer o sino do topo (migration 381).
--
-- Agora só muda:
--   • o destinatário do aviso, quem o mandou (remetente) ou para quem foi encaminhado;
--   • quem tem perfil gestor ou super_admin, ativo — os mesmos que a policy notif_update
--     já deixava alterar qualquer aviso (é o que o Painel do Gestor usa);
--   • rotina do servidor (sem usuário logado e fora dos papéis anon/authenticated).
-- Chamadores conferidos: Painel do Gestor, frota-tarefas.html e frota-app.html (os dois do
-- Frota só mexem em avisos da própria pessoa). Nenhuma função do banco a chama.
-- ⚠️ Comparação com uid NULL dá NULL e o IF deixaria passar: cada teste vira booleano com coalesce.

CREATE OR REPLACE FUNCTION public.avancar_notificacao(p_notificacao_id uuid, p_novo_status status_notificacao, p_observacao text DEFAULT NULL::text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid  uuid := auth.uid();
  v_n    notificacoes%ROWTYPE;
  v_pode boolean;
BEGIN
  SELECT * INTO v_n FROM notificacoes WHERE id = p_notificacao_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Notificação não encontrada: %', p_notificacao_id;
  END IF;

  IF v_uid IS NULL THEN
    v_pode := coalesce(auth.role(), '') NOT IN ('anon', 'authenticated');
  ELSE
    v_pode := coalesce(v_n.destinatario_id = v_uid, false)
           OR coalesce(v_n.remetente_id = v_uid, false)
           OR coalesce(v_n.escalado_para = v_uid, false)
           OR EXISTS (SELECT 1 FROM usuarios u
                       WHERE u.id = v_uid AND u.ativo
                         AND u.perfil IN ('gestor', 'super_admin'));
  END IF;
  IF NOT coalesce(v_pode, false) THEN
    RAISE EXCEPTION 'Sem permissão para alterar este aviso' USING ERRCODE = '42501';
  END IF;

  UPDATE notificacoes
     SET status       = p_novo_status,
         resolvido_em = CASE WHEN p_novo_status = 'resolvida' THEN now() ELSE resolvido_em END
   WHERE id = p_notificacao_id;

  INSERT INTO notificacoes_historico (notificacao_id, status_anterior, status_novo, usuario_id, observacao)
  VALUES (p_notificacao_id, v_n.status, p_novo_status, v_uid, p_observacao);
END;
$function$;

REVOKE ALL ON FUNCTION public.avancar_notificacao(uuid, status_notificacao, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.avancar_notificacao(uuid, status_notificacao, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.avancar_notificacao(uuid, status_notificacao, text) TO authenticated, service_role;
