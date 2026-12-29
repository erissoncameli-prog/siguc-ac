-- As pessoas e o organograma dos testes do Painel de Tarefas (no lugar das do Pulso).
TRUNCATE unidades_organizacionais, usuarios CASCADE;
-- Organograma: SEMA > DIMA > (DEUC > DUC > UC-009, DEBIO); SEMA > DAF
INSERT INTO unidades_organizacionais (sigla, nome, tipo) VALUES ('SECRETARIA', 'Secretaria', 'secretaria'), ('DIMA', 'Diretoria de Meio Ambiente', 'diretoria'), ('DAF', 'Diretoria de Administração', 'diretoria'),
  ('DEUC', 'Departamento de UCs', 'departamento'), ('DEBIO', 'Departamento de Biodiversidade', 'departamento'), ('DUC', 'Divisão de UCs', 'divisao'), ('UC-009', 'Núcleo Lago do Amapá', 'nucleo');
UPDATE unidades_organizacionais SET id = md5(sigla)::uuid;   -- sempre os mesmos, para os dados de exemplo não mudarem a cada geração
UPDATE unidades_organizacionais u SET pai_id = p.id FROM unidades_organizacionais p WHERE (u.sigla, p.sigla) IN (('DIMA', 'SECRETARIA'), ('DAF', 'SECRETARIA'), ('DEUC', 'DIMA'), ('DEBIO', 'DIMA'), ('DUC', 'DEUC'), ('UC-009', 'DUC'));
INSERT INTO cargos (unidade_org_id) SELECT id FROM unidades_organizacionais;
-- 1 diretora DIMA · 2 chefe DEUC · 3 técnico DEUC · 4 gestor da UC-009 (núcleo do DEUC) · 5 chefe DEBIO · 6 técnica DEBIO · 7 super admin sem setor · 8 técnico DEUC sem acesso ao painel
-- 9 conta desativada DEUC · 10 pessoa sem setor · 11 técnico DAF · 12 substituta da chefia do DEBIO, lotada no DAF
INSERT INTO usuarios SELECT ('00000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid,
  (ARRAY['Diana Prado', 'Carlos Lima', 'Tiago Melo', 'Gilda Rocha', 'Beto Nunes', 'Bia Castro', 'Sofia Reis', 'Nilo Sem Acesso', 'Dario Saiu', 'Lia Sem Setor', 'Davi Alves', 'Sara Dias'])[i],
  (ARRAY['diretor', 'chefe_departamento', 'tecnico', 'gestor_uc', 'chefe_departamento', 'tecnico', 'super_admin', 'tecnico', 'tecnico', 'tecnico', 'tecnico', 'tecnico'])[i]::perfil_usuario, i <> 9 FROM generate_series(1, 12) i;
INSERT INTO credenciados SELECT id, 'sem_acesso' FROM usuarios WHERE nome_completo = 'Nilo Sem Acesso';   -- os outros entram pelo padrão do perfil
INSERT INTO usuario_lotacoes SELECT ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, (SELECT id FROM unidades_organizacionais WHERE sigla = s) FROM (VALUES (3, 'DUC'), (6, 'DEBIO'), (8, 'DEUC'), (9, 'DEUC'), (11, 'DAF'), (12, 'DAF')) z(n, s);
INSERT INTO cargo_ocupacoes (cargo_id, usuario_id) SELECT c.id, ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid FROM (VALUES (1, 'DIMA'), (2, 'DEUC'), (4, 'UC-009'), (5, 'DEBIO')) z(n, s)
  JOIN unidades_organizacionais u ON u.sigla = z.s JOIN cargos c ON c.unidade_org_id = u.id;
INSERT INTO delegacoes_temporarias (cargo_id, delegado_id, data_fim) SELECT c.id, '00000000-0000-0000-0000-000000000012', current_date + 5 FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id WHERE u.sigla = 'DEBIO';
INSERT INTO unidades_conservacao (nome) VALUES ('APA Lago do Amapá'), ('Parque Estadual Chandless');
