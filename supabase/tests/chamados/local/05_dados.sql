-- Dados INVENTADOS. Mais pessoas: 13 brigadista · 14 chefe da DAF · 15 substituto do responsável pela DITEC · 16 responsável pela DITEC · 17 adjunto, com cargo na DITEC · 18 técnica do DAF, com o mesmo setor da TI
-- 19 credenciada com "editar", 20 lotado na DITEC e 21 pesquisador de fora: nenhum atende, e o 21 nem pede
INSERT INTO unidades_organizacionais (id, sigla, nome, tipo, pai_id) SELECT md5(s)::uuid, s, n, t, md5(p)::uuid FROM (VALUES ('DITEC', 'Divisão de Tecnologia da Informação', 'divisao', 'DAF'), ('SUPORTE', 'Núcleo de Suporte', 'nucleo', 'DITEC')) z(s, n, t, p);
INSERT INTO cargos (unidade_org_id) VALUES (md5('DITEC')::uuid);
INSERT INTO usuarios (id, nome_completo, perfil, ativo) SELECT ('00000000-0000-0000-0000-0000000000' || n)::uuid, nome, pf::perfil_usuario, true FROM (VALUES (13, 'Bruno Brigadista', 'brigadista'), (14, 'Dora da DAF', 'tecnico'), (15, 'Téo Técnico', 'tecnico'), (16, 'Tina da TI', 'tecnico'), (17, 'Caio Adjunto', 'tecnico'), (18, 'Ana da DAF', 'tecnico'), (19, 'Cida Credenciada', 'tecnico'), (20, 'Lino Lotado', 'tecnico'), (21, 'Paulo Pesquisador', 'pesquisador_externo')) z(n, nome, pf);
UPDATE usuarios SET telefone = '(68) 90000-0003' WHERE id = '00000000-0000-0000-0000-000000000003';
INSERT INTO usuario_lotacoes SELECT ('00000000-0000-0000-0000-0000000000' || n)::uuid, md5(s)::uuid FROM (VALUES (15, 'SUPORTE'), (17, 'DEBIO'), (18, 'DAF'), (19, 'DEBIO'), (20, 'DITEC')) z(n, s);
INSERT INTO cargo_ocupacoes (cargo_id, usuario_id) SELECT c.id, ('00000000-0000-0000-0000-0000000000' || n)::uuid FROM (VALUES (14, 'DAF'), (16, 'DITEC')) z(n, s) JOIN cargos c ON c.unidade_org_id = md5(z.s)::uuid;
INSERT INTO delegacoes_temporarias (cargo_id, delegado_id, data_fim) SELECT id, '00000000-0000-0000-0000-000000000015', current_date + 30 FROM cargos WHERE unidade_org_id = md5('DITEC')::uuid;
WITH c AS (INSERT INTO cargos (unidade_org_id) VALUES (md5('DITEC')::uuid) RETURNING id) INSERT INTO cargo_ocupacoes (cargo_id, usuario_id) SELECT id, '00000000-0000-0000-0000-000000000017' FROM c;
INSERT INTO cred VALUES ('00000000-0000-0000-0000-000000000019', 'chamados', 'editar'), ('00000000-0000-0000-0000-000000000008', 'chamados', 'sem_acesso');
