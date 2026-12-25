-- 390 — Demandas ao IMAC: acesso próprio para quem acompanha todas as demandas (25/12/2026)
--
-- Pedido do dono: os técnicos do DEUC que não gerem UC precisam acompanhar todas as demandas
-- ao IMAC (a 389 deixou cada um vendo só o que criou ou de que é responsável).
--
-- Regra:
--   * A chefia (secretário, diretor da DIMA, chefe do DEUC — pelo cargo ou por delegação — e
--     super_admin) designa quem acompanha. Só ela designa; quem acompanha não repassa.
--   * Só pode ser designado quem está lotado no DEUC ou numa unidade abaixo dele (usuario_unidades).
--     Quem sai do DEUC perde o acesso sozinho, sem ninguém precisar revogar.
--   * Prazo opcional (valido_ate). Revogar exige motivo. Nada se apaga: a linha fica com ativo = false.
--   * Quem acompanha vê e age em todas as demandas, como a chefia (imac_ve_tudo).
--   * Trilha de auditoria na tabela; aviso no sino para quem foi designado.

-- ── Tabela ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS imac_acompanhantes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id       uuid NOT NULL REFERENCES usuarios(id),
  motivo           text NOT NULL CHECK (length(btrim(motivo)) >= 10),
  valido_ate       date,
  ativo            boolean NOT NULL DEFAULT true,
  concedido_por    uuid REFERENCES usuarios(id),
  concedido_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_em    timestamptz NOT NULL DEFAULT now(),
  revogado_por     uuid REFERENCES usuarios(id),
  revogado_em      timestamptz,
  revogado_motivo  text
);
CREATE UNIQUE INDEX IF NOT EXISTS imac_acompanhantes_um_ativo ON imac_acompanhantes(usuario_id) WHERE ativo;
COMMENT ON TABLE imac_acompanhantes IS
  'Quem acompanha todas as demandas ao IMAC sem ser chefia (migration 390). Só lotados no DEUC; escrita só por RPC.';

ALTER TABLE imac_acompanhantes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE TRIGGER trg_trilha_imac_acompanhantes
  AFTER INSERT OR UPDATE OR DELETE ON imac_acompanhantes
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');

-- ── Funções de regra ────────────────────────────────────────────────
-- Está lotado (ou ocupa cargo) no DEUC ou numa unidade abaixo dele?
CREATE OR REPLACE FUNCTION _imac_no_deuc(p_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE arvore AS (
    SELECT id FROM unidades_organizacionais WHERE sigla = 'DEUC'
    UNION ALL
    SELECT u.id FROM unidades_organizacionais u JOIN arvore a ON u.pai_id = a.id
  )
  SELECT p_uid IS NOT NULL AND EXISTS (
    SELECT 1 FROM usuario_unidades(p_uid) x WHERE x.unidade_org_id IN (SELECT id FROM arvore));
$$;
REVOKE ALL ON FUNCTION _imac_no_deuc(uuid) FROM PUBLIC, anon, authenticated;

-- Chefia: o que a 389 chamava de imac_ve_tudo (super_admin ou cargo/delegação de secretário,
-- diretor ou chefe do DEUC). É quem designa os acompanhantes.
CREATE OR REPLACE FUNCTION imac_chefia(p_uid uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_uid IS NOT NULL AND EXISTS (SELECT 1 FROM usuarios u WHERE u.id = p_uid AND u.ativo) AND (
    EXISTS (SELECT 1 FROM usuarios u WHERE u.id = p_uid AND u.perfil = 'super_admin')
    OR EXISTS (SELECT 1 FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id
                WHERE o.usuario_id = p_uid AND c.ativo AND c.nivel::text IN ('secretario', 'diretor', 'chefe_deuc')
                  AND o.data_inicio <= _imac_hoje() AND (o.data_fim IS NULL OR o.data_fim >= _imac_hoje()))
    OR EXISTS (SELECT 1 FROM delegacoes_temporarias d JOIN cargos c ON c.id = d.cargo_id
                WHERE d.delegado_id = p_uid AND d.ativa AND c.ativo AND c.nivel::text IN ('secretario', 'diretor', 'chefe_deuc')
                  AND d.data_inicio <= _imac_hoje() AND (d.data_fim IS NULL OR d.data_fim >= _imac_hoje())));
$$;
REVOKE ALL ON FUNCTION imac_chefia(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION imac_chefia(uuid) TO authenticated;

-- Acompanhante valendo hoje: designação ativa, no prazo, usuário ativo e ainda no DEUC.
CREATE OR REPLACE FUNCTION imac_acompanha(p_uid uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_uid IS NOT NULL
     AND EXISTS (SELECT 1 FROM usuarios u WHERE u.id = p_uid AND u.ativo)
     AND EXISTS (SELECT 1 FROM imac_acompanhantes a
                  WHERE a.usuario_id = p_uid AND a.ativo
                    AND (a.valido_ate IS NULL OR a.valido_ate >= _imac_hoje()))
     AND _imac_no_deuc(p_uid);
$$;
REVOKE ALL ON FUNCTION imac_acompanha(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION imac_acompanha(uuid) TO authenticated;

-- Vê e age em todas as demandas = chefia ou acompanhante. Mesma assinatura da 389: as policies e
-- RPCs que já chamam imac_ve_tudo passam a valer para quem acompanha, sem recriar nada.
CREATE OR REPLACE FUNCTION imac_ve_tudo(p_uid uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT imac_chefia(p_uid) OR imac_acompanha(p_uid);
$$;

-- ── Policy de leitura ───────────────────────────────────────────────
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'imac_acompanhantes' AND policyname = 'imac_acompanhantes_ver') THEN
    CREATE POLICY imac_acompanhantes_ver ON imac_acompanhantes FOR SELECT TO authenticated
      USING (usuario_id = auth.uid() OR imac_chefia());
  END IF;
END $$;
GRANT SELECT ON imac_acompanhantes TO authenticated;

-- ── RPCs ────────────────────────────────────────────────────────────
-- Lista para a chefia: quem está no DEUC, se gere UC, se é chefia e a designação de cada um.
CREATE OR REPLACE FUNCTION imac_acompanhantes_lista()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT imac_chefia() THEN RAISE EXCEPTION 'imac: só a chefia designa quem acompanha as demandas' USING ERRCODE = '42501'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(x ORDER BY x->>'nome')
    FROM (
      SELECT jsonb_build_object(
        'usuario_id', u.id,
        'nome', u.nome_completo,
        'no_deuc', _imac_no_deuc(u.id),
        'chefia', imac_chefia(u.id),
        'ucs', (SELECT COALESCE(jsonb_agg(c.nome ORDER BY c.nome), '[]'::jsonb) FROM unidades_conservacao c WHERE c.gestor_id = u.id),
        'acompanhamento', (SELECT jsonb_build_object(
            'id', a.id, 'motivo', a.motivo, 'valido_ate', a.valido_ate, 'concedido_em', a.concedido_em,
            'concedido_por', (SELECT nome_completo FROM usuarios WHERE id = a.concedido_por),
            'vencido', a.valido_ate IS NOT NULL AND a.valido_ate < _imac_hoje())
          FROM imac_acompanhantes a WHERE a.usuario_id = u.id AND a.ativo)
      ) AS x
      FROM usuarios u
      WHERE u.ativo AND (_imac_no_deuc(u.id)
                         OR EXISTS (SELECT 1 FROM imac_acompanhantes a WHERE a.usuario_id = u.id AND a.ativo))
    ) s), '[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION imac_acompanhantes_lista() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION imac_acompanhantes_lista() TO authenticated;

-- Designar (ou mudar motivo/prazo de quem já acompanha).
CREATE OR REPLACE FUNCTION imac_acompanhante_salvar(p_usuario uuid, p_motivo text, p_valido_ate date DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_novo boolean := false; v_nome text;
BEGIN
  IF NOT imac_chefia() THEN RAISE EXCEPTION 'imac: só a chefia designa quem acompanha as demandas' USING ERRCODE = '42501'; END IF;
  IF p_usuario IS NULL OR NOT EXISTS (SELECT 1 FROM usuarios WHERE id = p_usuario AND ativo) THEN
    RAISE EXCEPTION 'imac: servidor inexistente ou inativo';
  END IF;
  IF length(btrim(COALESCE(p_motivo, ''))) < 10 THEN RAISE EXCEPTION 'imac: escreva o motivo (pelo menos 10 letras)'; END IF;
  IF p_valido_ate IS NOT NULL AND p_valido_ate < _imac_hoje() THEN RAISE EXCEPTION 'imac: o prazo não pode estar no passado'; END IF;
  IF NOT _imac_no_deuc(p_usuario) THEN
    RAISE EXCEPTION 'imac: só servidores lotados no DEUC podem acompanhar todas as demandas (cadastre a lotação na Estrutura Organizacional)';
  END IF;
  IF imac_chefia(p_usuario) THEN RAISE EXCEPTION 'imac: este servidor já vê todas as demandas pelo cargo'; END IF;

  SELECT id INTO v_id FROM imac_acompanhantes WHERE usuario_id = p_usuario AND ativo FOR UPDATE;
  IF v_id IS NULL THEN
    INSERT INTO imac_acompanhantes (usuario_id, motivo, valido_ate, concedido_por)
    VALUES (p_usuario, btrim(p_motivo), p_valido_ate, auth.uid()) RETURNING id INTO v_id;
    v_novo := true;
  ELSE
    UPDATE imac_acompanhantes SET motivo = btrim(p_motivo), valido_ate = p_valido_ate, atualizado_em = now()
     WHERE id = v_id;
  END IF;

  IF v_novo AND p_usuario <> auth.uid() THEN
    SELECT nome_completo INTO v_nome FROM usuarios WHERE id = auth.uid();
    INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
    VALUES ('sistema', 'Você passou a acompanhar todas as demandas ao IMAC',
            COALESCE(v_nome, 'A chefia') || ' liberou para você o acompanhamento de todas as demandas ao IMAC'
              || CASE WHEN p_valido_ate IS NOT NULL THEN ' até ' || to_char(p_valido_ate, 'DD/MM/YYYY') ELSE '' END || '.',
            p_usuario, auth.uid(),
            jsonb_build_object('modulo', 'imac', 'subtipo', 'imac_acompanhante', 'ref', 'imac_acomp:' || v_id));
  END IF;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION imac_acompanhante_salvar(uuid, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION imac_acompanhante_salvar(uuid, text, date) TO authenticated;

-- Revogar (motivo obrigatório; a linha fica).
CREATE OR REPLACE FUNCTION imac_acompanhante_revogar(p_id uuid, p_motivo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT imac_chefia() THEN RAISE EXCEPTION 'imac: só a chefia designa quem acompanha as demandas' USING ERRCODE = '42501'; END IF;
  IF length(btrim(COALESCE(p_motivo, ''))) < 10 THEN RAISE EXCEPTION 'imac: escreva o motivo (pelo menos 10 letras)'; END IF;
  UPDATE imac_acompanhantes
     SET ativo = false, revogado_por = auth.uid(), revogado_em = now(), revogado_motivo = btrim(p_motivo), atualizado_em = now()
   WHERE id = p_id AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'imac: designação inexistente ou já revogada'; END IF;
END $$;
REVOKE ALL ON FUNCTION imac_acompanhante_revogar(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION imac_acompanhante_revogar(uuid, text) TO authenticated;

-- O que a tela precisa saber de quem está olhando (uma chamada).
CREATE OR REPLACE FUNCTION imac_minha_visao()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'chefia', imac_chefia(),
    'acompanha', imac_acompanha(),
    'valido_ate', (SELECT valido_ate FROM imac_acompanhantes WHERE usuario_id = auth.uid() AND ativo));
$$;
REVOKE ALL ON FUNCTION imac_minha_visao() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION imac_minha_visao() TO authenticated;

-- 390b — a tabela nasce com os privilégios padrão do Supabase (escrita para authenticated, leitura para anon).
-- A RLS já barrava, mas como nas outras tabelas do módulo fica só a leitura, e só para quem está logado.
REVOKE ALL ON imac_acompanhantes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON imac_acompanhantes TO authenticated;
