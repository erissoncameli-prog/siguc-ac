-- 389 — Demandas ao IMAC: cada gestor vê só as das suas UCs; a chefia vê todas
--
-- Pedido do dono (25/12/2026): "cada gestor ver somente o fluxo de sua UC; o chefe do DEUC vê todos;
-- a diretoria e o secretário também". No cadastro ninguém tem perfil secretario/diretor/chefe_departamento
-- (são 12 "gestor" e 3 "super_admin"), então a chefia é reconhecida pelo CARGO no organograma:
--   vê tudo  = super_admin ativo, ou titular vigente (ou substituto por delegação vigente) de cargo
--              de nível secretario, diretor ou chefe_deuc  → imac_ve_tudo()
--   os demais = demandas das UCs em que é o gestor (unidades_conservacao.gestor_id), mais as que criou
--              ou de que é responsável                       → imac_acesso()
-- Vale para a demanda, os vínculos, a linha do tempo, os arquivos, a lista de cancelamentos observados
-- e também para os dossiês do CAR na UC (aba Solicitações de Relatórios e o PDF guardado).
-- As funções grandes da 388 são alteradas por troca pontual no corpo ATUAL (padrão da 349): aborta se
-- o trecho não aparecer exatamente uma vez.

CREATE OR REPLACE FUNCTION public.imac_ve_tudo(p_uid uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p_uid IS NOT NULL AND EXISTS (SELECT 1 FROM usuarios u WHERE u.id = p_uid AND u.ativo) AND (
    EXISTS (SELECT 1 FROM usuarios u WHERE u.id = p_uid AND u.perfil = 'super_admin')
    OR EXISTS (SELECT 1 FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id
                WHERE o.usuario_id = p_uid AND c.ativo AND c.nivel::text IN ('secretario', 'diretor', 'chefe_deuc')
                  AND o.data_inicio <= _imac_hoje() AND (o.data_fim IS NULL OR o.data_fim >= _imac_hoje()))
    OR EXISTS (SELECT 1 FROM delegacoes_temporarias d JOIN cargos c ON c.id = d.cargo_id
                WHERE d.delegado_id = p_uid AND d.ativa AND c.ativo AND c.nivel::text IN ('secretario', 'diretor', 'chefe_deuc')
                  AND d.data_inicio <= _imac_hoje() AND (d.data_fim IS NULL OR d.data_fim >= _imac_hoje())));
$$;

CREATE OR REPLACE FUNCTION public.imac_gere_uc(p_uc uuid, p_uid uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p_uc IS NOT NULL AND p_uid IS NOT NULL
     AND EXISTS (SELECT 1 FROM unidades_conservacao WHERE id = p_uc AND gestor_id = p_uid);
$$;

CREATE OR REPLACE FUNCTION public.imac_acesso(p_uc uuid, p_resp uuid, p_criador uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    imac_ve_tudo() OR p_resp = auth.uid() OR p_criador = auth.uid() OR imac_gere_uc(p_uc));
$$;

CREATE OR REPLACE FUNCTION public.imac_pode_demanda(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT coalesce((SELECT imac_acesso(uc_id, responsavel_id, criado_por) FROM imac_demandas WHERE id = p_id), false);
$$;

-- Pasta do arquivo (texto) → demanda; texto que não é uuid = sem acesso.
CREATE OR REPLACE FUNCTION public.imac_pode_pasta(p_pasta text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE WHEN p_pasta ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              THEN imac_pode_demanda(p_pasta::uuid) ELSE false END;
$$;

REVOKE EXECUTE ON FUNCTION public.imac_ve_tudo(uuid), public.imac_gere_uc(uuid, uuid), public.imac_acesso(uuid, uuid, uuid),
  public.imac_pode_demanda(uuid), public.imac_pode_pasta(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.imac_ve_tudo(uuid), public.imac_gere_uc(uuid, uuid), public.imac_acesso(uuid, uuid, uuid),
  public.imac_pode_demanda(uuid), public.imac_pode_pasta(text) TO authenticated;

-- ── Leitura ─────────────────────────────────────────────────────────
ALTER POLICY imac_demandas_ver ON public.imac_demandas
  USING (pode_ver('monitoramento') AND imac_acesso(uc_id, responsavel_id, criado_por));
ALTER POLICY imac_demanda_vinculos_ver ON public.imac_demanda_vinculos
  USING (pode_ver('monitoramento') AND imac_pode_demanda(demanda_id));
ALTER POLICY imac_demanda_eventos_ver ON public.imac_demanda_eventos
  USING (pode_ver('monitoramento') AND imac_pode_demanda(demanda_id));
ALTER POLICY imac_documentos_ler ON storage.objects
  USING (bucket_id = 'imac-documentos' AND pode_ver('monitoramento') AND imac_pode_pasta((storage.foldername(name))[1]));

ALTER POLICY car_solicitacoes_imac_select ON public.car_solicitacoes_imac
  USING (pode_ver('monitoramento') AND imac_acesso(uc_id, NULL, emitido_por));
ALTER POLICY car_sol_hist_select ON public.car_solicitacoes_imac_historico
  USING (pode_ver('monitoramento') AND EXISTS (SELECT 1 FROM car_solicitacoes_imac s WHERE s.id = solicitacao_id));
ALTER POLICY car_dossies_read ON storage.objects
  USING (bucket_id = 'car-dossies' AND pode_ver('monitoramento')
         AND EXISTS (SELECT 1 FROM car_solicitacoes_imac s WHERE s.pdf_path = name));

-- Cancelamentos observados: a chefia vê todos; o gestor, os das suas UCs e os ligados a demandas que ele vê.
CREATE OR REPLACE VIEW public.vw_imac_cancelamentos_observados WITH (security_invoker = true) AS
WITH obs AS (
  SELECT i.cod_imovel, i.situacao_desde_min, i.situacao_desde, i.tipo_imovel, i.municipio, 'foto_diaria'::text AS fonte
    FROM car_sicar_imoveis i WHERE i.situacao = 'CA' AND i.situacao_desde IS NOT NULL
  UNION ALL
  SELECT s.cod_imovel, s.situacao_desde_min, s.situacao_desde, s.tipo_imovel, NULL, 'consulta_por_codigo'
    FROM imac_car_situacao s WHERE s.situacao = 'CA' AND s.situacao_desde IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM car_sicar_imoveis i WHERE i.cod_imovel = s.cod_imovel)
)
SELECT o.*, uc.uc_id, u.nome AS uc_nome, dm.id AS demanda_id, dm.protocolo, dm.situacao AS demanda_situacao,
       dm.tipo_documento, dm.enviado_em, dm.resposta_resultado, dm.resposta_em, dm.titulo AS demanda_titulo
  FROM obs o
  LEFT JOIN LATERAL (SELECT x.uc_id FROM car_sicar_imovel_uc x WHERE x.cod_imovel = o.cod_imovel AND x.ativo
                      ORDER BY x.area_na_uc_ha DESC NULLS LAST LIMIT 1) uc ON true
  LEFT JOIN unidades_conservacao u ON u.id = uc.uc_id
  LEFT JOIN LATERAL (SELECT d.* FROM imac_demanda_vinculos v JOIN imac_demandas d ON d.id = v.demanda_id
                      WHERE v.tipo = 'car' AND v.ref = o.cod_imovel AND v.ativo AND d.enviado_em IS NOT NULL
                      ORDER BY d.enviado_em DESC LIMIT 1) dm ON true
 WHERE imac_ve_tudo() OR dm.id IS NOT NULL OR imac_gere_uc(uc.uc_id);

-- ── RPCs da 388: a mesma regra (elas são SECURITY DEFINER e passariam por cima da RLS) ───
CREATE OR REPLACE FUNCTION pg_temp.imac389_trocar(p_fn regprocedure, p_de text, p_para text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_def text := pg_get_functiondef(p_fn); v_n int;
BEGIN
  v_n := (length(v_def) - length(replace(v_def, p_de, ''))) / length(p_de);
  IF v_n <> 1 THEN RAISE EXCEPTION 'imac389: trecho aparece % vezes em %', v_n, p_fn; END IF;
  EXECUTE replace(v_def, p_de, p_para);
END $$;

SELECT pg_temp.imac389_trocar('public.imac_demanda_detalhe(uuid)'::regprocedure,
  $t$IF NOT pode_ver('monitoramento') THEN RAISE EXCEPTION 'imac: sem permissão'; END IF;$t$,
  $t$IF NOT pode_ver('monitoramento') THEN RAISE EXCEPTION 'imac: sem permissão'; END IF;
  IF NOT imac_pode_demanda(p_id) THEN RETURN NULL; END IF;$t$);

SELECT pg_temp.imac389_trocar('public.imac_demanda_acao(uuid,text,jsonb)'::regprocedure,
  $t$IF NOT FOUND THEN RAISE EXCEPTION 'imac: demanda inexistente'; END IF;$t$,
  $t$IF NOT FOUND OR NOT imac_acesso(d.uc_id, d.responsavel_id, d.criado_por) THEN RAISE EXCEPTION 'imac: demanda inexistente'; END IF;$t$);

SELECT pg_temp.imac389_trocar('public.imac_demanda_salvar(jsonb)'::regprocedure,
  $t$IF v_id IS NULL THEN
    INSERT INTO imac_demandas$t$,
  $t$IF nullif(p->>'uc_id', '')::uuid IS NOT NULL AND NOT imac_ve_tudo() AND NOT imac_gere_uc(nullif(p->>'uc_id', '')::uuid) THEN
    RAISE EXCEPTION 'imac: você só registra demandas das UCs que gere';
  END IF;
  IF v_id IS NULL THEN
    INSERT INTO imac_demandas$t$);

SELECT pg_temp.imac389_trocar('public.imac_demanda_salvar(jsonb)'::regprocedure,
  $t$IF NOT FOUND THEN RAISE EXCEPTION 'imac: demanda inexistente'; END IF;$t$,
  $t$IF NOT FOUND OR NOT imac_acesso(d.uc_id, d.responsavel_id, d.criado_por) THEN RAISE EXCEPTION 'imac: demanda inexistente'; END IF;$t$);
