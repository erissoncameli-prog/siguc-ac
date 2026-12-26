-- O que a 425 encontra em produção e o 00_stub.sql não tem.
ALTER TABLE lgpd_tratamentos ADD COLUMN IF NOT EXISTS observacoes text;
INSERT INTO lgpd_tratamentos (codigo, tabelas, observacoes) SELECT 'TRAT-018', '{}', 'texto' WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-018');
UPDATE lgpd_tratamentos SET observacoes = 'texto' WHERE codigo = 'TRAT-018';
CREATE TABLE lgpd_documentos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tipo text, app text);
CREATE TABLE lgpd_documento_versoes (documento_id uuid, versao text, vigente_desde date, resumo_mudancas text, conteudo_md text, UNIQUE (documento_id, versao));
INSERT INTO lgpd_documentos (tipo, app) VALUES ('aviso_campo', 'agua'), ('aviso_campo', 'frota');
CREATE TABLE t_antes AS SELECT prosrc FROM pg_proc WHERE proname = 'agua_coleta_enviar';
