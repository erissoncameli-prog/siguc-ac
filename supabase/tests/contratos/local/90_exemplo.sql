-- Dados INVENTADOS dos testes de tela: o que as funções devolvem para quem gere, o fiscal, o setor e quem só vê o resumo.
CREATE OR REPLACE FUNCTION _tarefa_hoje() RETURNS date LANGUAGE sql STABLE AS $$ SELECT DATE '2027-01-02' $$;
DELETE FROM frota_abastecimentos; DELETE FROM frota_contratos_combustivel; DELETE FROM ct_eventos; DELETE FROM ct_itens; DELETE FROM ct_contratos;   -- os dois da 06_frota.sql são só para o teste do banco
DO $$ DECLARE a uuid; b uuid; c_ uuid; d uuid; f uuid; g uuid; h uuid; k uuid; BEGIN
PERFORM eu(7); PERFORM ct_cuidador(p(30), true);
UPDATE usuarios SET nome_completo = 'Fábio Fiscal' WHERE id = p(11);
PERFORM eu(30);
a := ct_salvar(NULL, jsonb_build_object('numero', '010/2026', 'empresa', 'Águas do Exemplo Ltda.', 'cnpj', '11222333000144', 'objeto', 'Água mineral em galões de 20 litros', 'tipo', 'consumo', 'inicio', '2026-07-01', 'fim', '2027-06-30', 'valor', 11000, 'quem_paga', '["sema"]'::jsonb, 'sei', '0000.000010/2026-10', 'origem', 'Pregão nº 3/2026', 'fonte', 'Tesouro Estadual', 'setor_id', (SELECT id FROM unidades_organizacionais WHERE sigla = 'DEUC')));
PERFORM ct_item_salvar(NULL, a, '{"descricao": "Galão de 20 litros", "unidade": "galões", "quantidade": 1100, "preco": 10, "usado_antes": 880}');
PERFORM ct_pessoa_incluir(a, jsonb_build_object('papel', 'fiscal', 'usuario_id', p(11), 'portaria', 'Portaria nº 5/2026', 'desde', '2026-07-05')), ct_pessoa_incluir(a, '{"papel": "gestor", "nome": "Gilda Sem Conta", "portaria": "Portaria nº 5/2026", "desde": "2026-07-05"}');
PERFORM eu(11); PERFORM ct_entregar(md5('e1')::uuid, a, jsonb_build_object('data', '2026-12-10', 'nota', '4512', 'local', 'Almoxarifado', 'itens', jsonb_build_object((SELECT id FROM ct_itens WHERE contrato_id = a), 40))), ct_entregar(md5('e2')::uuid, a, jsonb_build_object('data', '2026-12-22', 'nota', '4630', 'observacao', 'Dois galões vieram trincados e foram trocados na hora.', 'itens', jsonb_build_object((SELECT id FROM ct_itens WHERE contrato_id = a), 40))), ct_entregar(md5('e3')::uuid, a, jsonb_build_object('data', '2026-12-23', 'itens', jsonb_build_object((SELECT id FROM ct_itens WHERE contrato_id = a), 10)));
PERFORM ct_entrega_anular(md5('e3')::uuid, 'Registrada duas vezes');
INSERT INTO storage.objects (bucket_id, name) VALUES ('contratos', a || '/11111111-1111-1111-1111-111111111111.pdf'), ('contratos', a || '/22222222-2222-2222-2222-222222222222.pdf');
PERFORM ct_arquivo_guardar(a, a || '/11111111-1111-1111-1111-111111111111.pdf', 'nota-4630.pdf', 'nota', md5('e2')::uuid);
PERFORM eu(30); PERFORM ct_arquivo_guardar(a, a || '/22222222-2222-2222-2222-222222222222.pdf', 'contrato-010-2026.pdf', 'contrato');
b := ct_salvar(NULL, '{"numero": "002/2025", "empresa": "Limpa Exemplo Serviços", "objeto": "Limpeza e conservação da sede", "tipo": "mensal", "terceirizado": true, "inicio": "2025-02-13", "fim": "2027-02-12", "valor": 432000, "valor_mensal": 18000, "quem_paga": ["sema"]}');
PERFORM ct_pessoa_incluir(b, '{"papel": "fiscal", "nome": "Ivo Infraestrutura"}'), ct_pessoa_incluir(b, '{"papel": "gestor", "nome": "Gilda Sem Conta"}');
c_ := ct_salvar(NULL, '{"numero": "031/2026", "empresa": "Veículos Exemplo S.A.", "objeto": "Caminhonete 4x4, cabine dupla", "tipo": "unica", "inicio": "2026-10-09", "fim": "2027-10-08", "entrega_ate": "2026-12-28", "valor": 240000, "quem_paga": ["asl-fase-2"]}');
PERFORM ct_item_salvar(NULL, c_, '{"descricao": "Caminhonete 4x4", "unidade": "unidades", "quantidade": 1, "preco": 240000, "usado_antes": 0}'), ct_pessoa_incluir(c_, jsonb_build_object('papel', 'fiscal', 'usuario_id', p(11))), ct_pessoa_incluir(c_, '{"papel": "gestor", "nome": "Gilda Sem Conta"}');
d := ct_salvar(NULL, '{"numero": "044/2026", "empresa": "Internet Exemplo", "objeto": "Internet das unidades", "tipo": "mensal", "inicio": "2026-09-15", "fim": "2027-09-14", "valor": 38400, "quem_paga": ["sema"]}');
f := ct_salvar(NULL, '{"numero": "021/2026", "empresa": "Papelaria Exemplo", "objeto": "Material de expediente", "tipo": "consumo", "inicio": "2026-03-01", "fim": "2027-08-31", "valor": 9000, "quem_paga": ["sema"]}');
PERFORM ct_itens_varios(f, '[{"descricao": "Resma A4", "unidade": "resmas", "quantidade": 300, "preco": 25}, {"descricao": "Caneta azul", "unidade": "unidades", "quantidade": 1000, "preco": 1.5}]'), ct_pessoa_incluir(f, jsonb_build_object('papel', 'fiscal', 'usuario_id', p(11))), ct_pessoa_incluir(f, '{"papel": "gestor", "nome": "Gilda Sem Conta"}');
g := ct_salvar(NULL, '{"numero": "007/2024", "empresa": "Impressoras Exemplo", "objeto": "Locação de impressoras", "tipo": "mensal", "inicio": "2024-12-21", "fim": "2026-12-20", "valor": 60000, "quem_paga": ["sema"]}');
PERFORM ct_pessoa_incluir(g, '{"papel": "fiscal", "nome": "Ivo Infraestrutura"}');
h := ct_salvar(NULL, '{"numero": "050/2026", "empresa": "Viagens Exemplo", "objeto": "Passagens aéreas", "tipo": "consumo", "inicio": "2026-06-01", "fim": "2027-05-31", "valor": 200000, "quem_paga": ["rem", "sema"]}');
PERFORM ct_item_salvar(NULL, h, '{"descricao": "Passagens aéreas", "por_valor": true, "quantidade": 200000, "usado_antes": 62000}'), ct_pessoa_incluir(h, '{"papel": "fiscal", "nome": "Ivo Infraestrutura"}'), ct_pessoa_incluir(h, '{"papel": "gestor", "nome": "Gilda Sem Conta"}');
k := ct_salvar(NULL, '{"numero": "001/2025", "empresa": "Gás do Exemplo", "objeto": "Gás de cozinha", "tipo": "consumo", "inicio": "2025-01-10", "fim": "2026-01-09", "valor": 3000, "quem_paga": ["sema"]}');
PERFORM ct_encerrar(k, '2026-01-09', 'Acabou o prazo', 'boa', 'Entregou sempre no dia.');
-- etapa 3: a limpeza entrou no Sigabio em outubro; a internet, em setembro
UPDATE ct_contratos SET criado_em = '2026-10-05 12:00-05' WHERE id = b; UPDATE ct_contratos SET criado_em = '2026-09-10 12:00-05', valor_mensal = 3200 WHERE id = d;
PERFORM ct_pessoa_incluir(b, jsonb_build_object('papel', 'fiscal_sub', 'usuario_id', p(11)));
PERFORM eu(11); PERFORM ct_mes(b, '2026-10', '{"situacao": "ok", "nota": "210"}'), ct_mes(b, '2026-11', '{"situacao": "ressalva", "valor": 17100, "nota": "231", "observacao": "Faltou uma pessoa por cinco dias."}');
PERFORM ct_ocorrencia(md5('o1')::uuid, b, '{"tipo": "pessoal", "data": "2026-11-09", "descricao": "Uma servente faltou por cinco dias e não houve substituição.", "providencia": "Ofício pedindo a substituição", "prazo": "2026-11-20"}'), ct_ocorrencia(md5('o2')::uuid, b, '{"tipo": "documento", "data": "2026-12-15", "descricao": "Falta a guia do FGTS de novembro.", "providencia": "Pedida por e-mail", "prazo": "2027-01-15"}');
PERFORM ct_ocorrencia_andar(md5('o1')::uuid, '{"resolvida_em": "2026-11-17", "resolucao": "A empresa mandou substituta e descontou os dias."}');
PERFORM eu(30); PERFORM ct_empenho(b, '{"empenho": "9900010801/2026", "valor": 216000, "paga": "sema"}'), ct_salvar(b, '{"pago_antes": 342000, "pago_ate": "2026-09-30"}');
PERFORM ct_sicaf('{"exercicio": 2026, "fonte": "15000000", "periodo_fim": "2026-12-20", "arquivo": "pagamentos.pdf", "lidos": 40, "pagamentos": [{"nota": "9900010001/2026", "data": "2026-09-10", "empenho": "9900010801/2026", "valor": 18000}, {"nota": "9900010002/2026", "data": "2026-11-12", "empenho": "9900010801/2026", "valor": 18000}]}');
PERFORM ct_pagamento(md5('p1')::uuid, b, '{"data": "2026-11-15", "valor": 18000, "nota": "210"}');
PERFORM ct_prorrogar(b, 'prorrogar', NULL), ct_prorroga_passo(b, 'edital', true, 'Cláusula 5ª'), ct_prorroga_passo(b, 'empresa', true, 'Ofício 12/2026');
-- a água cresceu por termo
PERFORM ct_termo(md5('t1')::uuid, a, jsonb_build_object('numero', '1º termo aditivo', 'data', '2026-11-20', 'itens', jsonb_build_object((SELECT id FROM ct_itens WHERE contrato_id = a), 100)));
PERFORM ct_salvar(a, '{"pago_antes": 0, "pago_ate": "2026-07-01"}'), ct_pagamento(md5('p2')::uuid, a, '{"data": "2026-10-15", "valor": 8000, "nota": "4100"}');
-- o que a rotina achou no portal nacional: um que já está aqui, quatro valendo, um que venceu e um deixado de fora
PERFORM eu(0); PERFORM _ct_portal_gravar((SELECT jsonb_agg(jsonb_build_object('controle', '00000000000000-2-' || lpad(n::text, 6, '0') || '/2026', 'numero', num, 'empresa', emp, 'cnpj', NULL, 'objeto', obj, 'servico', serv, 'origem', ori, 'lei', '14133', 'valor', val, 'valor_mensal', men, 'inicio', ini, 'fim', fi, 'mudou_la', '1', 'itens', it)) FROM (VALUES
  (1, (SELECT numero FROM ct_contratos WHERE id = a), (SELECT empresa FROM ct_contratos WHERE id = a), 'Água mineral', false, 'Pregão eletrônico 9/2026', 1000, NULL::numeric, '2026-07-01', '2027-06-30', '[]'::jsonb),
  (2, '301/2026', 'Café do Exemplo Ltda', 'Contratação de pessoa jurídica para aquisição de material de consumo, consistente em café torrado e moído, destinado ao atendimento das necessidades da Secretaria', false, 'Dispensa 13/2026', 2400, NULL, '2026-09-24', '2027-09-24', '[{"descricao": "Café torrado e moído", "unidade": "pacote", "quantidade": 100, "preco": 24, "servico": false}]'),
  (3, '302/2026', 'Satélite Exemplo S.A.', 'Contratação de empresa especializada na prestação de serviços de acesso à internet via satélite, para atender as unidades de conservação', true, 'Pregão eletrônico 43/2026', 36000, 3000, '2026-03-04', '2027-03-04', '[]'),
  (4, '303/2026', 'Uniformes do Exemplo Ltda', 'UNIFORMES DO EXEMPLO LTDA', false, 'Dispensa 15/2026', 7900, NULL, '2026-12-17', '2027-12-17', '[{"descricao": "Camisa", "unidade": "und", "quantidade": 65, "preco": 100, "servico": false}, {"descricao": "Calça", "unidade": "und", "quantidade": 14, "preco": 100, "servico": false}]'),
  (5, '304/2026', 'Estudos do Exemplo', 'Prestação de serviços técnicos, de apoio, avaliação e estruturação de projetos de concessão', true, 'Inexigibilidade 3/2026', NULL, NULL, '2026-08-10', '2030-02-11', '[]'),
  (6, '210/2025', 'Limpeza Antiga Exemplo', 'Contratação de empresa para prestação de serviços terceirizados e continuados de apoio técnico, administrativo e operacional, com disponibilização de mão de obra', true, 'Pregão eletrônico 30/2025', 120000, 10000, '2025-11-01', '2026-10-31', '[]'),
  (7, '305/2026', 'Banco do Exemplo', 'O presente instrumento tem por objeto regular a abertura de conta de depósito', true, NULL, NULL, NULL, '2026-06-22', '2031-06-22', '[]')
) z(n, num, emp, obj, serv, ori, val, men, ini, fi, it)), false);
PERFORM eu(30); PERFORM ct_portal_trazer('{"fora": ["00000000000000-2-000007/2026"]}');
END $$;
-- códigos e horas sempre iguais, para o arquivo não mudar a cada geração
CREATE FUNCTION fixo(x jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE t text := x::text; r record; n int := 0; BEGIN
  FOR r IN SELECT id FROM (SELECT id, 1 AS g, numero AS o FROM ct_contratos UNION ALL SELECT i.id, 2, c.numero || i.ordem FROM ct_itens i JOIN ct_contratos c ON c.id = i.contrato_id UNION ALL SELECT p.id, 3, c.numero || p.papel FROM ct_pessoas p JOIN ct_contratos c ON c.id = p.contrato_id UNION ALL SELECT a.id, 4, a.nome FROM ct_arquivos a UNION ALL SELECT m.id, 5, c.numero || m.mes FROM ct_meses m JOIN ct_contratos c ON c.id = m.contrato_id UNION ALL SELECT k.id, 6, k.empenho FROM ct_empenhos k UNION ALL SELECT g.id, 7, g.nota || g.origem FROM ct_pagamentos g) z ORDER BY g, o LOOP
    n := n + 1; t := replace(t, r.id::text, '00000000-0000-4000-8000-' || lpad(n::text, 12, '0'));
  END LOOP;
  RETURN regexp_replace(t, '"em": "[^"]*T[^"]*"', '"em": "2027-01-02T10:00:00+00:00"', 'g')::jsonb; END $$;
CREATE FUNCTION tudo(n int) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(n); RETURN jsonb_build_object('dados', ct_dados(), 'contas', CASE WHEN n IN (7, 30) THEN ct_contas() ELSE '[]' END, 'fichas', (SELECT jsonb_object_agg(id, ct_detalhe(id)) FROM ct_contratos WHERE ativo)); END $$;
SELECT fixo(jsonb_build_object('super', tudo(7), 'gere', tudo(30), 'fiscal', tudo(11), 'setor', tudo(3), 'resumo', tudo(10), 'portal', (SELECT ct_portal_lista() FROM (SELECT eu(30)) z)));
