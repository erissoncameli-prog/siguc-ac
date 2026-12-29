-- 463 — Assessoria ligada a um gabinete também é setor (Tarefas, Pulso, Comunicados e Reuniões).
-- Na Portaria SEMA nº 287/2026 as assessorias são do Gabinete do Secretário, não da Secretaria (464). Pela regra da 461 elas deixariam de ser
-- setor, e quem é da Comunicação veria as tarefas do Jurídico e do Controle Interno.
CREATE OR REPLACE FUNCTION _unidade_e_setor(p uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT u.tipo::text IN ('secretaria', 'gabinete', 'diretoria', 'centro', 'departamento', 'coordenacao')
                          OR (u.tipo::text = 'assessoria' AND a.tipo::text IN ('secretaria', 'gabinete'))
                     FROM unidades_organizacionais u LEFT JOIN unidades_organizacionais a ON a.id = u.pai_id WHERE u.id = p), false)
$$;
