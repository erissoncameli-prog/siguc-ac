-- Dados INVENTADOS. Mais pessoas: 13 brigadista · 14 chefe da DAF · 15 gestora do patrimônio (credenciada) · 16 quem cuida do Fundo Amazônia
INSERT INTO usuarios VALUES ('00000000-0000-0000-0000-000000000013', 'Bruno Brigadista', 'brigadista', true), ('00000000-0000-0000-0000-000000000014', 'Dora da DAF', 'tecnico', true),
  ('00000000-0000-0000-0000-000000000015', 'Paula Patrimônio', 'tecnico', true), ('00000000-0000-0000-0000-000000000016', 'Fabio Fundo', 'tecnico', true);
INSERT INTO cargo_ocupacoes (cargo_id, usuario_id) SELECT c.id, '00000000-0000-0000-0000-000000000014' FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id WHERE u.sigla = 'DAF';
INSERT INTO usuario_lotacoes SELECT '00000000-0000-0000-0000-000000000015', id FROM unidades_organizacionais WHERE sigla = 'DAF';
INSERT INTO cred VALUES ('00000000-0000-0000-0000-000000000015', 'patrimonio', 'editar'), ('00000000-0000-0000-0000-000000000016', 'fundo-amazonia', 'visualizar');
INSERT INTO fa_produtos (codigo, ordem, nome, valor) VALUES ('P1', 1, 'Monitoramento', 100000), ('P11', 11, 'Zoneamento', 500000);
INSERT INTO fa_itens (codigo, produto, ordem, rubrica, descricao, quantidade, unidade, valor, situacao, pago_anterior, pago_anterior_ano) VALUES
  ('1.4', 'P1', 1, 'Outros serviços', 'Licença de programa', 2, 'unid', 9000, 'concluido', 9000, 2025), ('1.13', 'P1', 2, 'Móveis e utensílios', 'Cadeira giratória', 6, 'unid', 12000, 'concluido', 11400, 2025),
  ('1.14', 'P1', 3, 'Tecnologia de informação', 'Servidor', 1, 'unid', 60000, 'em_contratacao', 0, NULL), ('11.13', 'P11', 4, 'Tecnologia de informação', 'Notebook intermediário', 3, 'unid', 15000, 'concluido', 0, NULL),
  ('11.14', 'P11', 5, 'Tecnologia de informação', 'Notebook avançado', 2, 'unid', 16000, 'concluido', 0, NULL), ('11.16', 'P11', 6, 'Veículos e embarcações', 'Caminhonete', 1, 'unid', 200000, 'em_execucao', 180000, 2025);
INSERT INTO fa_empenhos (empenho, item, credor) VALUES ('100/2026', '11.13', 'Loja Exemplo');
INSERT INTO fa_pagamentos (nota, exercicio, data, credor, empenho, fonte, valor) VALUES ('1/2026', 2026, '2026-05-04', 'Loja Exemplo', '100/2026', '12345678', 30500);
INSERT INTO asl_planilhas (nome, demandas, usada_em) VALUES ('velha.xlsx', '[{"c": "0099", "nome": "OUTRA", "itens": []}]', now() - interval '9 days'), ('atual.xlsx', '[
  {"c": "0007", "nome": "COMBATE A INCÊNDIOS", "itens": [{"n": "PC_EQUIPAMENTOS&EPI", "metodo": "PC", "situacao": "Finalizado", "planejado": 0, "realizado": 5000.5}, {"n": "RAR_EQUIPAMENTOS", "metodo": "RAR", "situacao": "Finalizado", "planejado": 9000, "realizado": 9000}, {"n": "PC_EQUIPAMENTOS", "metodo": "PC", "situacao": "Em andamento", "planejado": 7000, "realizado": 0}]},
  {"c": "0010", "nome": "OFICINAS", "itens": [{"n": "NF_LANCHE", "metodo": "NF", "situacao": "Finalizado", "planejado": 10, "realizado": 10}]}]', now());
INSERT INTO asl_nomes (codigo, nome) VALUES ('0007', 'Combate a incêndios');
