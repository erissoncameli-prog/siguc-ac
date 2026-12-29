-- Dados INVENTADOS. Mais pessoas: 13 brigadista · 14 chefe da DAF · 15 técnico da TI (lotado na DITEC) · 16 chefe da DITEC · 17 credenciada para atender, lotada no DEBIO · 18 técnica do DAF, com o mesmo setor da TI
INSERT INTO unidades_organizacionais (id, sigla, nome, tipo, pai_id) SELECT md5(s)::uuid, s, n, t, md5(p)::uuid FROM (VALUES ('DITEC', 'Divisão de Tecnologia da Informação', 'divisao', 'DAF'), ('SUPORTE', 'Núcleo de Suporte', 'nucleo', 'DITEC')) z(s, n, t, p);
INSERT INTO cargos (unidade_org_id) VALUES (md5('DITEC')::uuid);
INSERT INTO usuarios (id, nome_completo, perfil, ativo) SELECT ('00000000-0000-0000-0000-0000000000' || n)::uuid, nome, pf::perfil_usuario, true FROM (VALUES (13, 'Bruno Brigadista', 'brigadista'), (14, 'Dora da DAF', 'tecnico'), (15, 'Téo Técnico', 'tecnico'), (16, 'Tina da TI', 'tecnico'), (17, 'Caio Credenciado', 'tecnico'), (18, 'Ana da DAF', 'tecnico')) z(n, nome, pf);
UPDATE usuarios SET telefone = '(68) 90000-0003' WHERE id = '00000000-0000-0000-0000-000000000003';
INSERT INTO usuario_lotacoes SELECT ('00000000-0000-0000-0000-0000000000' || n)::uuid, md5(s)::uuid FROM (VALUES (15, 'SUPORTE'), (17, 'DEBIO'), (18, 'DAF')) z(n, s);
INSERT INTO cargo_ocupacoes (cargo_id, usuario_id) SELECT c.id, ('00000000-0000-0000-0000-0000000000' || n)::uuid FROM (VALUES (14, 'DAF'), (16, 'DITEC')) z(n, s) JOIN cargos c ON c.unidade_org_id = md5(z.s)::uuid;
INSERT INTO cred VALUES ('00000000-0000-0000-0000-000000000017', 'chamados', 'editar'), ('00000000-0000-0000-0000-000000000008', 'chamados', 'sem_acesso');
