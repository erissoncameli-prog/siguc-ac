-- De que setor é cada pessoa dos testes: 1 (quem cria) e 8 no DEUC · 6 (visualizador) numa divisão do DEUC · 2 e 4 no DEBIO · 3 (super admin) e as outras sem setor
UPDATE unidades_organizacionais SET pai_id = (SELECT id FROM unidades_organizacionais WHERE sigla = 'DEUC') WHERE sigla = 'DIVBIO';
INSERT INTO usuario_lotacoes SELECT ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, (SELECT id FROM unidades_organizacionais WHERE sigla = s) FROM (VALUES (1, 'DEUC'), (8, 'DEUC'), (6, 'DIVBIO'), (2, 'DEBIO'), (4, 'DEBIO')) z(n, s);
