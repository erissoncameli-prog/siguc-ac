-- Trilha e senha como em produção antes da 426 (a base mínima do 00_stub tinha só o que a 410 usa).
ALTER TABLE trilha_auditoria ADD COLUMN dados_antes jsonb, ADD COLUMN dados_depois jsonb, ADD COLUMN quando timestamptz DEFAULT clock_timestamp(),
  ADD COLUMN usuario_nome text, ADD COLUMN usuario_email text, ADD COLUMN ip inet;
CREATE OR REPLACE FUNCTION trilha_auditoria_registrar() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
  INSERT INTO trilha_auditoria (tabela, registro_id, operacao, depois, dados_antes, dados_depois, justificativa, usuario_nome, usuario_email, ip) VALUES (TG_TABLE_NAME,
    (SELECT string_agg(to_jsonb(COALESCE(NEW, OLD)) ->> c, '|') FROM unnest(string_to_array(TG_ARGV[0], ',')) c), TG_OP, to_jsonb(NEW),
    CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END, to_jsonb(NEW), nullif(current_setting('app.justificativa', true), ''),
    (SELECT nome_completo FROM usuarios WHERE id = auth.uid()), 'segredo@teste', '10.0.0.1');
  RETURN COALESCE(NEW, OLD); END $$;
CREATE TABLE auth.sessions (id uuid PRIMARY KEY, user_id uuid);
CREATE TABLE auth.mfa_amr_claims (session_id uuid, authentication_method text, updated_at timestamptz);
INSERT INTO auth.sessions SELECT ('00000000-0000-0000-00bb-00000000000' || i)::uuid, ('00000000-0000-0000-0000-00000000000' || i)::uuid FROM generate_series(1, 6) i;
INSERT INTO auth.mfa_amr_claims SELECT id, 'password', now() - interval '3 hours' FROM auth.sessions WHERE user_id <> '00000000-0000-0000-0000-000000000002';
INSERT INTO auth.mfa_amr_claims VALUES ('00000000-0000-0000-00bb-000000000002', 'password', now() - interval '9 hours');
UPDATE usuarios SET nome_completo = 'Pessoa ' || right(id::text, 1);
ALTER TABLE lgpd_tratamentos ADD COLUMN IF NOT EXISTS observacoes text;
INSERT INTO lgpd_tratamentos (codigo, observacoes) SELECT 'TRAT-018', 'x' WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-018');
UPDATE lgpd_tratamentos SET observacoes = COALESCE(observacoes, 'x') WHERE codigo = 'TRAT-018';
ALTER TABLE agua_campanhas ADD COLUMN data_inicio date, ADD COLUMN data_fim date;
