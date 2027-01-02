-- Dados INVENTADOS dos testes de tela: o que as funções devolvem para quem gere, quem cuida, quem lê e quem só vê o resumo.
CREATE OR REPLACE FUNCTION _tarefa_hoje() RETURNS date LANGUAGE sql STABLE AS $$ SELECT DATE '2027-01-02' $$;
DO $$ BEGIN
PERFORM eu(1);
PERFORM prj_salvar('rem', jsonb_build_object('situacao', 'execucao', 'financiador', 'Financiador Exemplo', 'contrato', 'C-012/2023', 'sei', '0000.000012/2026-10', 'valor', 2400000, 'inicio', DATE '2023-03-01', 'fim', DATE '2027-04-30', 'objetivo', 'Apoiar comunidades e a gestão das unidades de conservação.',
  'setor_id', (SELECT id FROM unidades_organizacionais WHERE sigla = 'DEUC'), 'responsavel_id', p(6))), prj_salvar('progestao', jsonb_build_object('situacao', 'execucao', 'contrato', '000/EXEMPLO/2024', 'inicio', DATE '2024-05-01', 'fim', DATE '2028-12-31', 'responsavel_id', p(5), 'setor_id', (SELECT id FROM unidades_organizacionais WHERE sigla = 'DEBIO')));
PERFORM prj_pessoas_salvar('rem', ARRAY[p(5)], ARRAY[p(11)]);
PERFORM prj_itens_colar('rem', NULL, ARRAY['1.1 Comprar drones para o monitoramento', '1.2 Capacitar as equipes de campo', '2.1 Estudo da cadeia do açaí', '2.2 Oficinas nas comunidades', '3.1 Relatório de salvaguardas']);
PERFORM prj_item_salvar((SELECT id FROM prj_itens WHERE codigo = '1.1'), NULL, '{"situacao": "concluida", "concluido_em": "2026-09-10", "valor": 180000}'), prj_item_salvar((SELECT id FROM prj_itens WHERE codigo = '1.2'), NULL, '{"situacao": "concluida", "concluido_em": "2026-11-20", "valor": 90000}'),
  prj_item_salvar((SELECT id FROM prj_itens WHERE codigo = '2.1'), NULL, jsonb_build_object('situacao', 'andamento', 'prazo', '2026-12-20', 'valor', 210000, 'responsavel_id', p(3), 'observacao', 'Contratação em análise jurídica.')), prj_item_salvar((SELECT id FROM prj_itens WHERE codigo = '2.2'), NULL, '{"prazo": "2027-03-15", "valor": 120000}');
PERFORM prj_itens_colar('progestao', 2026, ARRAY['I.1 Integração de dados de usuários', 'I.2 Compartilhamento de águas subterrâneas', 'I.3 Informações para o relatório de conjuntura', 'I.4 Prevenção de eventos críticos']);
PERFORM prj_item_salvar((SELECT id FROM prj_itens WHERE codigo = 'I.1'), NULL, '{"situacao": "certificada", "nota": 92.5, "concluido_em": "2026-12-01"}'), prj_item_salvar((SELECT id FROM prj_itens WHERE codigo = 'I.2'), NULL, '{"situacao": "concluida", "concluido_em": "2026-12-05"}');
PERFORM prj_metas_copiar('progestao', 2026, 2027);
PERFORM prj_prazo_salvar(NULL, 'progestao', '{"titulo": "Relatório do ano à financiadora", "data": "2027-03-31", "todo_ano": true, "observacao": "Depois vai ao conselho, até 30 de abril."}'), prj_prazo_salvar(NULL, 'rem', jsonb_build_object('titulo', 'Prestação de contas parcial', 'data', '2027-01-20', 'responsavel_id', p(3))), prj_prazo_salvar(NULL, 'rem', '{"titulo": "Auditoria de 2025", "data": "2026-08-01"}');
PERFORM prj_prazo_concluir((SELECT id FROM prj_prazos WHERE titulo = 'Auditoria de 2025'), '2026-08-04');
INSERT INTO storage.objects (bucket_id, name) VALUES ('projetos', 'rem/11111111-1111-1111-1111-111111111111.pdf');
PERFORM prj_arquivo_guardar('rem', 'rem/11111111-1111-1111-1111-111111111111.pdf', 'plano-de-trabalho.pdf', 'plano');
UPDATE fa_prazos SET data = '2027-01-22' WHERE concluido_em IS NULL; UPDATE asl_pendencias SET prazo = '2026-12-30';
END $$;
-- datas e códigos sempre iguais, para o arquivo não mudar a cada geração
CREATE FUNCTION fixo(x jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE t text := x::text; r record; n int := 0; BEGIN
  FOR r IN SELECT id FROM (SELECT id, criado_em, ordem FROM prj_itens UNION ALL SELECT id, criado_em, 1000 + row_number() OVER (ORDER BY data, titulo) FROM prj_prazos UNION ALL SELECT id, enviado_em, 2000 FROM prj_arquivos) z ORDER BY ordem, id LOOP
    n := n + 1; t := replace(t, r.id::text, '00000000-0000-4000-8000-' || lpad(n::text, 12, '0'));
  END LOOP;
  t := regexp_replace(t, '"(em|atualizado_em)": "[^"]*"', '"\1": "2027-01-02T10:00:00+00:00"', 'g');
  RETURN t::jsonb; END $$;
CREATE FUNCTION tudo(n int) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(n); RETURN jsonb_build_object('dados', prj_dados(), 'contas', prj_contas(), 'fichas', (SELECT jsonb_object_agg(codigo, prj_detalhe(codigo)) FROM projetos_institucionais)); END $$;
SELECT fixo(jsonb_build_object('gere', tudo(7), 'cuida', tudo(6), 'setor', tudo(3), 'resumo', tudo(10)));
