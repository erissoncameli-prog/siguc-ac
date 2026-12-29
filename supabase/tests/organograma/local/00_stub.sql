-- O que o organograma usa além do que Pulso e Tarefas já montam
ALTER TABLE usuarios ADD COLUMN cargo text, ADD COLUMN foto_url text;
CREATE TABLE trilha (tabela text, operacao text, chave text);
CREATE FUNCTION trilha_auditoria_registrar() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO trilha VALUES (TG_TABLE_NAME, TG_OP, to_jsonb(NEW)->>TG_ARGV[0]); RETURN NEW; END $$;
INSERT INTO lgpd_tratamentos (codigo, nome, finalidade, base_legal, base_legal_detalhe, origem, retencao_criterio, tabelas) VALUES ('TRAT-001', 'Contas', 'Entrar no sistema.', 'politica_publica', 'Art. 7º, III', 'coleta_direta', 'Vínculo', '{usuarios}');
UPDATE usuarios SET cargo = ' Bióloga ', foto_url = 'http://x/storage/v1/object/public/avatares/6/a.jpg', email = 'bia@exemplo.invalid', telefone = '(68) 90000-0000' WHERE nome_completo = 'Bia Castro';
