-- 423: as políticas de privacidade voltam a abrir para quem não tem conta.
-- Desde a 245 (12/08/2026) pages/privacidade.html falhava para o visitante: a policy de ESCRITA (FOR ALL) também é avaliada na leitura,
-- consulta `usuarios`, e a leitura de `usuarios` chama usuario_atual_eh_staff(), sem EXECUTE para anon ("permission denied for function").
-- Escrita é só de quem está logado: a policy passa a valer só para authenticated. Nada fica mais aberto; o visitante segue vendo só `publico = true`.
-- Guarda: supabase/tests/lgpd/10_politica_sem_conta.sql.
ALTER POLICY lgpd_doc_write ON lgpd_documentos TO authenticated;
ALTER POLICY lgpd_versao_write ON lgpd_documento_versoes TO authenticated;
