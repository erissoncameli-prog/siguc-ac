-- 391_biomonitor_avisos_debio.sql — avisos do Biomonitor vão para o DEBIO, não para todo gestor.
--
-- Achado (25/12/2026): quelonio_emitir_notificacoes (094) mandava cada alerta de ninho a TODO usuário com
-- perfil gestor ou super_admin — 13 a 16 pessoas por alerta, a maioria do DEUC — e a cautela pendente (230) ia
-- a todo tecnico/gestor/super_admin. O perfil não diz o departamento; quem diz é modulo_unidades (dono do
-- módulo 'biomonitor' = DEBIO) com a lotação ou o cargo (usuario_unidades).
--
-- Regra única: biomonitor_destinatarios(grupo) = quem é lotado ou ocupa cargo na unidade dona do módulo +
-- coordenador do grupo de monitoramento. Sem ninguém nessa lista, vai aos super_admin: alerta nunca se perde.
-- Os avisos antigos ficam como estão (o Painel do Gestor deixou de listá-los).

CREATE OR REPLACE FUNCTION public.biomonitor_destinatarios(p_grupo_id uuid DEFAULT NULL)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH dono AS (
    SELECT mu.unidade_org_id
      FROM modulo_unidades mu
      JOIN modulos m ON m.id = mu.modulo_id
     WHERE m.chave = 'biomonitor'
  ), lista AS (
    SELECT u.id
      FROM usuarios u
     WHERE u.ativo
       AND EXISTS (SELECT 1 FROM usuario_unidades(u.id) x
                    WHERE x.unidade_org_id IN (SELECT unidade_org_id FROM dono))
    UNION
    SELECT m.usuario_id
      FROM monitores_biodiversidade m
     WHERE m.grupo_id = p_grupo_id AND m.funcao = 'coordenador'
       AND m.status = 'ativo' AND m.usuario_id IS NOT NULL
  )
  SELECT id FROM lista
  UNION ALL
  SELECT u.id FROM usuarios u
   WHERE u.ativo AND u.perfil = 'super_admin' AND NOT EXISTS (SELECT 1 FROM lista);
$$;
REVOKE ALL ON FUNCTION public.biomonitor_destinatarios(uuid) FROM PUBLIC, anon, authenticated;

-- Troca pontual no corpo ATUAL de produção; aborta se o trecho não aparecer exatamente uma vez.
DO $mig$
DECLARE
  v_def text; v_novo text;
BEGIN
  v_def := pg_get_functiondef('public.quelonio_emitir_notificacoes(uuid)'::regprocedure);
  v_novo := regexp_replace(v_def, 'SELECT DISTINCT uid FROM \(.*?\) r WHERE uid IS NOT NULL',
                           'SELECT d FROM biomonitor_destinatarios(a.grupo_id) d');
  IF v_novo = v_def OR v_novo ~ 'perfil' THEN RAISE EXCEPTION '391: trecho dos alertas não encontrado'; END IF;
  EXECUTE v_novo;

  v_def := pg_get_functiondef('public.biomonitor_registrar_cautela(uuid,uuid[],uuid,integer,double precision,double precision)'::regprocedure);
  v_novo := replace(v_def, $t$SELECT id FROM usuarios WHERE ativo AND perfil IN ('tecnico','gestor','super_admin') LOOP$t$,
                           $t$SELECT d AS id FROM biomonitor_destinatarios(v_grupo_id) d LOOP$t$);
  IF v_novo = v_def OR v_novo ~ 'perfil' THEN RAISE EXCEPTION '391: trecho da cautela não encontrado'; END IF;
  EXECUTE v_novo;
END $mig$;
