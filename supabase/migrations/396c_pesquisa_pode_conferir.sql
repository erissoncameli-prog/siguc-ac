-- 396c: ação 'conferir' em pesquisa_pode = equipe da SEMA no processo, nunca o próprio pesquisador. Usada pela Edge
-- Function sisbio-sisgen, que gravava a situação da licença de qualquer pesquisa a pedido de qualquer pessoa logada.
CREATE OR REPLACE FUNCTION public.pesquisa_pode(p_pesquisa uuid, p_acao text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM pesquisas p WHERE p.id = p_pesquisa AND (
      (EXISTS (SELECT 1 FROM pesquisadores pr WHERE pr.id = p.pesquisador_conta_id
                AND pr.user_id = auth.uid() AND pr.ativo)
        AND (p_acao = 'ver' OR (p_acao = 'enviar' AND p.etapa NOT IN ('encerrada','arquivada'))))
      OR (p_acao IN ('ver','enviar','conferir')
        AND NOT (p_acao = 'conferir' AND EXISTS (SELECT 1 FROM pesquisadores pr
                   WHERE pr.id = p.pesquisador_conta_id AND pr.user_id = auth.uid()))
        AND (EXISTS (
            SELECT 1 FROM usuarios u WHERE u.id = auth.uid() AND u.ativo
              AND (u.perfil::text IN ('tecnico','gestor','super_admin')
                   OR (p_acao = 'ver' AND u.perfil::text = 'financeiro')
                   OR u.id IN (p.analista_id, p.gestor_uc_id, p.triagem_responsavel)))
          OR pesquisa_tem_cargo(ARRAY['chefe_deuc','chefe_debio','diretor','secretario','coordenador'])
          OR (p.uc_id IS NOT NULL AND pesquisa_tem_cargo(ARRAY['gestor_uc','analista_uc'], p.uc_id))))
    ))
$$;
