-- 401b: o sino passa a devolver a pesquisa do aviso, para o clique abrir a ficha certa. Resto igual à 388.
CREATE OR REPLACE FUNCTION public.sino_resumo(p_limite integer DEFAULT 30)
RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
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
               'viagem_id', m.meta->>'viagem_id', 'ninho_id', m.meta->>'ninho_id',
               'demanda_id', m.meta->>'demanda_id', 'pesquisa_id', m.meta->>'pesquisa_id')
             ORDER BY m.nao_lida DESC, m.criado_em DESC)
        FROM (SELECT * FROM minhas
               ORDER BY nao_lida DESC, criado_em DESC
               LIMIT greatest(1, least(coalesce(p_limite, 30), 100))) m
    ), '[]'::jsonb)
  );
$function$;
