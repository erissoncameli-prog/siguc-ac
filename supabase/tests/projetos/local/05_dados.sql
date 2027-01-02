-- Dados INVENTADOS. 1 diretora DIMA · 2 chefe DEUC · 3 técnico DEUC · 5 chefe DEBIO · 6 técnica DEBIO · 7 super admin · 9 conta desativada · 10 sem setor · 11 técnico DAF · 13 brigadista · 16 quem abre o Fundo Amazônia
-- 27 secretário, à frente da Secretaria · 28 visitante de fora (pesquisador)
INSERT INTO usuarios VALUES ('00000000-0000-0000-0000-000000000027', 'Sergio Secretário', 'tecnico', true), ('00000000-0000-0000-0000-000000000028', 'Pedro Pesquisador', 'pesquisador_externo', true);
INSERT INTO cargo_ocupacoes (cargo_id, usuario_id) SELECT c.id, '00000000-0000-0000-0000-000000000027' FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id WHERE u.sigla = 'SECRETARIA';
INSERT INTO fa_prazos (titulo, data) VALUES ('Relatório ao financiador', _tarefa_hoje() + 20), ('Já feito', _tarefa_hoje() - 5);
UPDATE fa_prazos SET concluido_em = _tarefa_hoje() - 6 WHERE titulo = 'Já feito';
INSERT INTO asl_pendencias (acao, prazo) VALUES ('Responder a FGV', _tarefa_hoje() - 2);
