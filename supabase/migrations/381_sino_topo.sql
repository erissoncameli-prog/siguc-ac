-- 381_sino_topo.sql — sino de avisos no topo das telas de mesa.
--
-- O SIGUC nunca teve um sino: os avisos (`notificacoes`) só apareciam no
-- Painel do Gestor (menu Gestão, só DEUC) e no contador de Projetos do
-- Mapa das UCs. Quem não é do DEUC nunca via aviso nenhum na mesa.
--
-- Duas funções, as únicas que o sino usa:
--   sino_resumo()            → não lidos + lista, SÓ os avisos da própria
--                              pessoa (destinatario_id = auth.uid()). A
--                              policy notif_select deixa gestor/super_admin
--                              lerem os avisos de todos — o sino não pode
--                              mostrar aviso de outra pessoa, por isso filtra.
--   sino_marcar_lidos(ids)   → gerada/enviada → visualizada, só os da
--                              própria pessoa, com linha em
--                              notificacoes_historico (como o Painel do
--                              Gestor faz ao abrir um aviso). ids NULL =
--                              todos os não lidos da janela.
--
-- Janela de 30 dias: há 6.270 alertas de quelônios não lidos, antigos
-- (~350 por pessoa). Contar tudo deixaria o sino em "99+" para sempre e o
-- aviso novo sumiria no meio. Os antigos continuam no banco e no Painel
-- do Gestor; o sino trata do que é recente.

CREATE OR REPLACE FUNCTION public.sino_resumo(p_limite int DEFAULT 30)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH minhas AS (
    SELECT n.*, (n.status IN ('gerada', 'enviada')) AS nao_lida
      FROM notificacoes n
     WHERE n.destinatario_id = auth.uid()
       AND n.criado_em >= now() - interval '30 days'
  )
  SELECT jsonb_build_object(
    'dias', 30,
    'nao_lidas', (SELECT count(*) FROM minhas WHERE nao_lida),
    'itens', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', m.id, 'tipo', m.tipo, 'status', m.status, 'nao_lida', m.nao_lida,
               'titulo', m.titulo, 'mensagem', left(m.mensagem, 280),
               'criado_em', m.criado_em, 'uc_id', m.uc_id, 'projeto_id', m.projeto_id,
               'alerta_id', m.alerta_id, 'ocorrencia_id', m.ocorrencia_id,
               'subtipo', m.meta->>'subtipo', 'para', m.meta->>'para',
               'viagem_id', m.meta->>'viagem_id', 'ninho_id', m.meta->>'ninho_id')
             ORDER BY m.nao_lida DESC, m.criado_em DESC)
        FROM (SELECT * FROM minhas
               ORDER BY nao_lida DESC, criado_em DESC
               LIMIT greatest(1, least(coalesce(p_limite, 30), 100))) m
    ), '[]'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION public.sino_marcar_lidos(p_ids uuid[] DEFAULT NULL)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_n   int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'sino: sessão expirada' USING ERRCODE = '42501';
  END IF;

  WITH alvo AS (
    SELECT id, status FROM notificacoes
     WHERE destinatario_id = v_uid
       AND status IN ('gerada', 'enviada')
       AND (p_ids IS NULL AND criado_em >= now() - interval '30 days'
            OR id = ANY (p_ids))
     FOR UPDATE
  ), upd AS (
    UPDATE notificacoes n SET status = 'visualizada'
      FROM alvo WHERE n.id = alvo.id
    RETURNING n.id, alvo.status AS anterior
  ), hist AS (
    INSERT INTO notificacoes_historico (notificacao_id, status_anterior, status_novo, usuario_id, observacao)
    SELECT id, anterior, 'visualizada', v_uid, 'Lido pelo sino' FROM upd
    RETURNING 1
  )
  SELECT count(*) INTO v_n FROM hist;
  RETURN v_n;
END;
$$;

REVOKE ALL ON FUNCTION public.sino_resumo(int) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sino_resumo(int) FROM anon;
GRANT EXECUTE ON FUNCTION public.sino_resumo(int) TO authenticated;
REVOKE ALL ON FUNCTION public.sino_marcar_lidos(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sino_marcar_lidos(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.sino_marcar_lidos(uuid[]) TO authenticated;

-- Abrir o sino é ler poucas linhas de uma pessoa: índice por destinatário.
CREATE INDEX IF NOT EXISTS idx_notificacoes_destinatario_criado
  ON public.notificacoes (destinatario_id, criado_em DESC);
