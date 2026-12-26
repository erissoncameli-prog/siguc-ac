-- Quem não tem conta lê as políticas públicas, e só elas (migration 423). Só leitura: roda em produção e termina em ROLLBACK.
-- Toda migration que mexer na leitura de `usuarios`, lgpd_documentos ou config_sistema roda este teste.
BEGIN;
SET LOCAL ROLE anon;
DO $$
DECLARE v text[];
BEGIN
  SELECT array_agg(tipo::text ORDER BY tipo::text) INTO v FROM vw_lgpd_documentos_vigentes;
  IF v IS DISTINCT FROM ARRAY['politica_pesquisa','politica_privacidade'] THEN RAISE EXCEPTION 'visitante vê: %', v; END IF;
  IF EXISTS (SELECT 1 FROM lgpd_documentos WHERE NOT publico) THEN RAISE EXCEPTION 'documento interno aberto ao visitante'; END IF;
  PERFORM 1 FROM config_sistema WHERE id = 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'visitante não lê o contato da Secretaria'; END IF;
  BEGIN
    UPDATE lgpd_documentos SET titulo = titulo; IF FOUND THEN RAISE EXCEPTION 'visitante alterou documento'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT 'ok: política aberta a quem não tem conta' AS resultado;
ROLLBACK;
