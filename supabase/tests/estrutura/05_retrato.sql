-- O que cada pessoa pode hoje, para comparar depois de mudar a estrutura. Setor entra pelo id: mudar o nome não conta como mudança.
CREATE FUNCTION pg_temp.retrato() RETURNS TABLE (uid uuid, o_que text, v text) LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT u.id, z.o_que, z.v FROM usuarios u CROSS JOIN LATERAL (
    SELECT 'setores em Tarefas', array_to_string(ARRAY(SELECT x::text FROM unnest(_tarefa_setores(u.id)) x ORDER BY 1), ',')
    UNION ALL SELECT 'chefia em Tarefas', array_to_string(ARRAY(SELECT x::text FROM unnest(_tarefa_chefias(u.id)) x ORDER BY 1), ',')
    UNION ALL SELECT 'alcance da chefia, setores que já existiam', (SELECT string_agg(o.id::text, ',' ORDER BY o.id::text) FROM unidades_organizacionais o WHERE o.id = ANY (_tarefa_alcance(u.id)) AND o.ativo AND o.criado_em < now() AND o.id IN (SELECT usuario_lotacoes.unidade_org_id FROM usuario_lotacoes UNION SELECT c.unidade_org_id FROM cargos c JOIN cargo_ocupacoes k ON k.cargo_id = c.id WHERE k.data_fim IS NULL))
    UNION ALL SELECT 'vê todas as demandas ao IMAC', imac_ve_tudo(u.id)::text
    UNION ALL SELECT 'é do DEUC', _imac_no_deuc(u.id)::text
    UNION ALL SELECT 'confirma estudo do acervo', _pesq_acervo_confirma(u.id)::text
    UNION ALL SELECT 'cuida do acervo', _pesq_acervo_pode(u.id)::text
    UNION ALL SELECT 'recebe avisos do Biomonitor', (u.id IN (SELECT biomonitor_destinatarios()))::text
    UNION ALL SELECT 'módulo ' || m.chave, nivel_efetivo(u.id, m.chave)::text FROM modulos m WHERE m.ativo
  ) z(o_que, v) WHERE u.ativo;
END $$;
