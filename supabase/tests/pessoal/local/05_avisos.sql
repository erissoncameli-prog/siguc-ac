-- As peças da rotina de avisos (480) que dependem de outros módulos, só com o que o Quadro de pessoal usa. A rotina em si é a verdadeira.
\set ON_ERROR_STOP 1
DO $$ BEGIN
  IF pg_get_functiondef('_renova_itens(date)'::regprocedure) !~ 'UNION ALL SELECT \* FROM _pes_renova\(h\)' OR pg_get_functiondef('_renova_itens(date)'::regprocedure) !~ 'pat_inventarios' THEN RAISE EXCEPTION 'FALHOU: a 483 não entrou na lista verdadeira do que vence'; END IF;
  IF (SELECT count(*) FROM regexp_matches(pg_get_functiondef('_rot_pode(text,uuid)'::regprocedure), '_pes_escopo', 'g')) <> 1 THEN RAISE EXCEPTION 'FALHOU: a 483 não entrou uma vez só em _rot_pode'; END IF;
END $$;
CREATE OR REPLACE FUNCTION _rot_pode(p_quem text, p_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT CASE p_quem
     WHEN 'super' THEN u.perfil = 'super_admin'
     ELSE false END FROM usuarios u WHERE u.id = p_uid AND u.ativo), false)
$$;
CREATE OR REPLACE FUNCTION _renova_itens(h date) RETURNS TABLE (item text, quem text, chave text, ate date, o_que text, fazer text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT 'outro', 'super', 'x', h, 'outro aviso', 'De outro módulo.' WHERE false
$$;
CREATE FUNCTION _rot_super(p uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT perfil = 'super_admin' FROM usuarios WHERE id = p $$;
CREATE FUNCTION _rot_catalogo() RETURNS TABLE (passo text) LANGUAGE sql AS $$ SELECT 'servidores' $$;
CREATE TABLE roteiro_feitos (passo text);
ALTER TABLE notificacoes ADD COLUMN IF NOT EXISTS resolvido_em timestamptz;
CREATE OR REPLACE FUNCTION _tarefa_hoje() RETURNS date LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('t.hoje', true), '')::date, (now() AT TIME ZONE 'America/Rio_Branco')::date) $$;
