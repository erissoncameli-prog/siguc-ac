-- 373c — Mapa das UCs, etapa 3: "visível para o setor" vale para a LINHA do setor.
-- Na 373, projeto_mesmo_setor só aceitava quem está na unidade do projeto ou ACIMA dela:
-- um projeto criado na DIMA não aparecia para a DEUC nem para as UCs, que ficam abaixo.
-- Agora vale a linha inteira: a própria unidade, quem está acima (chefia) e quem está abaixo
-- (departamentos e UCs do setor). Setor vizinho continua fora (DEBIO não vê projeto da DEUC).
CREATE OR REPLACE FUNCTION public.projeto_mesmo_setor(p_usuario uuid, p_unidade uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE acima AS (
    SELECT u.id, u.pai_id, 0 AS nivel FROM unidades_organizacionais u WHERE u.id = p_unidade
    UNION ALL
    SELECT u.id, u.pai_id, a.nivel + 1 FROM unidades_organizacionais u JOIN acima a ON u.id = a.pai_id WHERE a.nivel < 20
  ), abaixo AS (
    SELECT u.id, 0 AS nivel FROM unidades_organizacionais u WHERE u.id = p_unidade
    UNION ALL
    SELECT u.id, b.nivel + 1 FROM unidades_organizacionais u JOIN abaixo b ON u.pai_id = b.id WHERE b.nivel < 20
  )
  SELECT EXISTS (
    SELECT 1 FROM usuario_unidades(p_usuario) x
     WHERE x.unidade_org_id IN (SELECT id FROM acima UNION SELECT id FROM abaixo)
  );
$$;
REVOKE ALL ON FUNCTION public.projeto_mesmo_setor(uuid, uuid) FROM PUBLIC, anon, authenticated;
