-- 476 — Primeiros cadastros: o roteiro que diz o que falta para usar os módulos. Plano em docs/roteiro/plano.md.
-- Quem diz que um passo está feito é o DADO, nunca uma caixinha. Feito uma vez, fica gravado em roteiro_feitos e ninguém mais é perguntado.
-- Nenhuma tabela tem policy ou GRANT: tudo por função. O roteiro não dá acesso novo: só mostra a cada pessoa o que ela já pode cadastrar.

CREATE TABLE IF NOT EXISTS roteiro_feitos (
  passo  text PRIMARY KEY,
  como   text NOT NULL CHECK (como IN ('dado', 'nao_se_aplica')),
  motivo text,
  por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,   -- só em "não se aplica"
  em     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT roteiro_feitos_motivo CHECK (como = 'dado' OR length(btrim(coalesce(motivo, ''))) BETWEEN 5 AND 300)
);
CREATE TABLE IF NOT EXISTS roteiro_adiados (
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  passo      text NOT NULL,
  ate        date NOT NULL,
  PRIMARY KEY (usuario_id, passo)
);
ALTER TABLE roteiro_feitos ENABLE ROW LEVEL SECURITY; ALTER TABLE roteiro_adiados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON roteiro_feitos, roteiro_adiados FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_trilha_roteiro_feitos AFTER INSERT OR UPDATE OR DELETE ON roteiro_feitos FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('passo');

-- Os passos, na ordem. quem = quem pode fazer (_rot_gente); trava = sem ele o módulo não funciona; depende = só aparece depois do outro.
-- O texto de cada um está em js/roteiro.js (ROT_PASSOS); o teste confere se as duas listas são iguais.
CREATE OR REPLACE FUNCTION _rot_catalogo() RETURNS TABLE (passo text, ordem integer, quem text, trava boolean, depende text) LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  VALUES ('setor', 10, 'super', true, NULL), ('chefia-transporte', 20, 'super', true, NULL), ('chefia-ti', 30, 'super', true, NULL), ('gestor-patrimonio', 40, 'super', true, NULL),
    ('chefias', 50, 'super', false, NULL), ('servidores', 60, 'super', false, NULL),
    ('fonte', 110, 'frota', true, NULL), ('contrato', 120, 'frota', true, 'fonte'), ('veiculo', 130, 'frota', true, NULL), ('motorista', 140, 'frota', true, NULL),
    ('licenciamento', 150, 'frota', false, 'veiculo'), ('revisao', 160, 'frota', false, 'veiculo'),
    ('compras', 210, 'patrimonio', true, NULL), ('donos', 220, 'patrimonio', false, NULL), ('vida-util', 230, 'patrimonio-chefia', false, NULL),
    ('expediente', 310, 'ti', false, NULL), ('computadores', 320, 'ti', false, NULL)
$$;

-- Contas de mesa que podem fazer os passos daquele assunto. A regra é a de cada módulo, nunca uma nova.
CREATE OR REPLACE FUNCTION _rot_gente(p_quem text) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(u.id ORDER BY u.nome_completo), '{}') FROM usuarios u
   WHERE u.ativo AND u.perfil::text NOT IN ('brigadista', 'pesquisador_externo') AND CASE p_quem
     WHEN 'super' THEN u.perfil = 'super_admin'
     WHEN 'frota' THEN nivel_efetivo(u.id, 'frota') = 'editar'
     WHEN 'patrimonio' THEN nivel_efetivo(u.id, 'patrimonio') = 'editar' OR _pat_chefia(u.id)
     WHEN 'patrimonio-chefia' THEN _pat_chefia(u.id)
     WHEN 'ti' THEN _ch_ti(u.id) ELSE false END
$$;
CREATE OR REPLACE FUNCTION _rot_super(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = p AND ativo AND perfil = 'super_admin') $$;

-- Quem chefia (ou já foi nomeado para chefiar) um setor dono do módulo
CREATE OR REPLACE FUNCTION _rot_chefe(p_modulo text) RETURNS TABLE (id uuid, desde date) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT o.usuario_id, o.data_inicio FROM modulos m JOIN modulo_unidades x ON x.modulo_id = m.id JOIN cargos c ON c.unidade_org_id = x.unidade_org_id AND c.ativo
    JOIN cargo_ocupacoes o ON o.cargo_id = c.id AND (o.data_fim IS NULL OR o.data_fim >= _tarefa_hoje()) JOIN usuarios u ON u.id = o.usuario_id AND u.ativo
   WHERE m.chave = p_modulo ORDER BY o.data_inicio LIMIT 1
$$;
-- O módulo já tem quem cuide dele? Vale alguém além do Super Admin, o próprio Super Admin nomeado na chefia, ou uma nomeação que ainda vai começar.
CREATE OR REPLACE FUNCTION _rot_tem_dono(p_modulo text, p_quem text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM unnest(_rot_gente(p_quem)) x WHERE NOT _rot_super(x)) OR EXISTS (SELECT 1 FROM _rot_chefe(p_modulo) c WHERE _rot_super(c.id) OR c.desde > _tarefa_hoje())
$$;

-- A conta de cada passo: quanto falta e de quanto. É a única no sistema.
CREATE OR REPLACE FUNCTION _rot_conta(p_passo text, OUT falta integer, OUT total integer) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE h date := _tarefa_hoje();
BEGIN
  total := 1;
  CASE p_passo
  WHEN 'setor' THEN
    SELECT count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM usuario_lotacoes l WHERE l.usuario_id = u.id AND (l.data_fim IS NULL OR l.data_fim >= h))
        AND NOT EXISTS (SELECT 1 FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id AND c.ativo WHERE o.usuario_id = u.id AND (o.data_fim IS NULL OR o.data_fim >= h))), count(*)
      INTO falta, total FROM usuarios u WHERE u.ativo AND u.perfil::text NOT IN ('brigadista', 'pesquisador_externo');
  WHEN 'chefia-transporte' THEN falta := (NOT _rot_tem_dono('frota', 'frota'))::int;
  WHEN 'chefia-ti' THEN falta := (NOT _rot_tem_dono('chamados', 'ti'))::int;
  WHEN 'gestor-patrimonio' THEN falta := (NOT _rot_tem_dono('patrimonio', 'patrimonio'))::int;
  WHEN 'chefias' THEN   -- menos as duas que têm passo próprio
    SELECT count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM cargo_ocupacoes o WHERE o.cargo_id = c.id AND (o.data_fim IS NULL OR o.data_fim >= h))), count(*) INTO falta, total
      FROM cargos c JOIN unidades_organizacionais s ON s.id = c.unidade_org_id AND s.ativo AND s.tipo::text <> 'colegiado'
     WHERE c.ativo AND NOT EXISTS (SELECT 1 FROM modulo_unidades x JOIN modulos m ON m.id = x.modulo_id WHERE x.unidade_org_id = s.id AND m.chave IN ('frota', 'chamados'));
  WHEN 'servidores' THEN falta := (NOT EXISTS (SELECT 1 FROM servidores WHERE ativo))::int;
  WHEN 'fonte' THEN falta := (NOT EXISTS (SELECT 1 FROM frota_fontes_recurso WHERE ativo))::int;
  WHEN 'contrato' THEN falta := (NOT EXISTS (SELECT 1 FROM frota_contratos_combustivel WHERE ativo))::int;
  WHEN 'veiculo' THEN falta := (NOT EXISTS (SELECT 1 FROM frota_veiculos WHERE ativo AND status::text <> 'baixado'))::int;
  WHEN 'motorista' THEN falta := (NOT EXISTS (SELECT 1 FROM frota_motoristas WHERE ativo AND status::text <> 'inativo'))::int;
  WHEN 'licenciamento' THEN   -- a mesma regra de fveSemLicenca (js/frota-veiculos.js)
    SELECT count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM frota_veiculo_documentos d WHERE d.veiculo_id = v.id AND d.tipo::text IN ('crlv', 'licenciamento') AND d.data_vencimento IS NOT NULL)), count(*)
      INTO falta, total FROM frota_veiculos v WHERE v.ativo AND v.status::text <> 'baixado';
  WHEN 'revisao' THEN
    SELECT count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM frota_planos_manutencao p WHERE p.veiculo_id = v.id AND p.ativo)), count(*) INTO falta, total FROM frota_veiculos v WHERE v.ativo AND v.status::text <> 'baixado';
  WHEN 'compras' THEN   -- a mesma regra de patFalta (js/patrimonio.js)
    SELECT count(*) FILTER (WHERE x.fechado IS NULL AND (x.quantidade IS NULL OR x.com_ficha < x.quantidade)), count(*) INTO falta, total FROM _pat_plano() x WHERE x.comprado;
  WHEN 'donos' THEN SELECT count(*) FILTER (WHERE titularidade = 'a_confirmar'), count(*) INTO falta, total FROM projetos_institucionais WHERE ativo;
  WHEN 'vida-util' THEN SELECT count(*) FILTER (WHERE NOT conferida), count(*) INTO falta, total FROM pat_categorias WHERE ativo;
  WHEN 'expediente' THEN falta := (NOT EXISTS (SELECT 1 FROM chamado_expediente WHERE conferido))::int;
  WHEN 'computadores' THEN falta := (NOT EXISTS (SELECT 1 FROM ti_equipamentos WHERE ativo))::int;
  END CASE;
END $$;

CREATE OR REPLACE FUNCTION _rot_eu() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid() AND ativo) THEN RAISE EXCEPTION 'roteiro: Entre de novo no Sigabio.' USING ERRCODE = '42501'; END IF;
  RETURN auth.uid();
END $$;

-- O que falta para quem está chamando. Passo que chega a zero é gravado como feito aqui mesmo e não é mais calculado.
CREATE OR REPLACE FUNCTION roteiro_passos() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE eu uuid := _rot_eu(); sou boolean := _rot_super(auth.uid()); h date := _tarefa_hoje(); r record; f roteiro_feitos; n_falta integer; n_total integer; g uuid[]; v_meu boolean; v_ate date; v_quem text := ''; v_feitos text[] := '{}'; v jsonb := '[]'; espera text; aviso jsonb; ch record;
BEGIN
  FOR r IN SELECT * FROM _rot_catalogo() ORDER BY ordem LOOP
    IF r.quem <> v_quem THEN g := _rot_gente(r.quem); v_quem := r.quem; END IF;
    CONTINUE WHEN NOT eu = ANY (g);
    SELECT * INTO f FROM roteiro_feitos WHERE passo = r.passo;
    espera := NULL; aviso := NULL; n_falta := NULL; n_total := NULL;   -- dois números, e não um record: vazio, ele dá erro no Postgres de produção
    IF f.passo IS NULL THEN
      IF r.depende IS NOT NULL AND NOT r.depende = ANY (v_feitos) THEN espera := r.depende;
      ELSE
        SELECT c.falta, c.total INTO n_falta, n_total FROM _rot_conta(r.passo) c;
        IF n_falta = 0 THEN
          INSERT INTO roteiro_feitos (passo, como) VALUES (r.passo, 'dado') ON CONFLICT (passo) DO NOTHING;
          SELECT * INTO f FROM roteiro_feitos WHERE passo = r.passo;
        ELSIF r.passo IN ('chefia-transporte', 'chefia-ti') THEN   -- alguém chefia, mas a conta dele só consulta
          SELECT * INTO ch FROM _rot_chefe(CASE r.passo WHEN 'chefia-ti' THEN 'chamados' ELSE 'frota' END);
          IF ch.id IS NOT NULL THEN aviso := jsonb_build_object('id', ch.id, 'nome', (SELECT nome_completo FROM usuarios WHERE id = ch.id)); END IF;
        END IF;
      END IF;
    END IF;
    IF f.passo IS NOT NULL THEN v_feitos := v_feitos || r.passo; END IF;
    -- o Super Admin pode fazer tudo, mas só é lembrado do que ninguém mais faz
    v_meu := NOT sou OR r.quem = 'super' OR NOT EXISTS (SELECT 1 FROM unnest(g) x WHERE NOT _rot_super(x));
    v_ate := (SELECT a.ate FROM roteiro_adiados a WHERE a.usuario_id = eu AND a.passo = r.passo AND a.ate > h);
    v := v || jsonb_build_object('passo', r.passo, 'quem', r.quem, 'trava', r.trava, 'falta', CASE WHEN f.passo IS NULL THEN n_falta END, 'total', CASE WHEN f.passo IS NULL THEN n_total END,
      'feito', f.passo IS NOT NULL, 'como', f.como, 'em', f.em, 'motivo', f.motivo, 'por', (SELECT nome_completo FROM usuarios WHERE id = f.por), 'espera', espera, 'aviso', aviso,
      'adiado', v_ate, 'meu', v_meu, 'lembrar', f.passo IS NULL AND espera IS NULL AND v_meu AND v_ate IS NULL,
      'gente', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'nome', u.nome_completo) ORDER BY u.nome_completo), '[]') FROM usuarios u WHERE u.id = ANY (g) AND u.id <> eu AND (NOT sou OR r.quem = 'super' OR NOT _rot_super(u.id))));
  END LOOP;
  RETURN jsonb_build_object('super', sou, 'hoje', h, 'passos', v);
END $$;

-- Só mexe num passo quem pode fazê-lo
CREATE OR REPLACE FUNCTION _rot_exigir(p_passo text) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE eu uuid := _rot_eu(); c record;
BEGIN
  SELECT * INTO c FROM _rot_catalogo() WHERE passo = p_passo;
  IF c.passo IS NULL THEN RAISE EXCEPTION 'roteiro: Passo não encontrado.'; END IF;
  IF NOT eu = ANY (_rot_gente(c.quem)) THEN RAISE EXCEPTION 'roteiro: Este cadastro não é seu.' USING ERRCODE = '42501'; END IF;
  RETURN eu;
END $$;
-- "Deixar para depois": 7 dias, só para quem pediu
CREATE OR REPLACE FUNCTION roteiro_adiar(p_passo text) RETURNS date LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE eu uuid := _rot_exigir(p_passo); v date := _tarefa_hoje() + 7;
BEGIN
  INSERT INTO roteiro_adiados VALUES (eu, p_passo, v) ON CONFLICT (usuario_id, passo) DO UPDATE SET ate = excluded.ate;
  RETURN v;
END $$;
-- "Não se aplica": vale para todos, com o motivo e o nome de quem disse
CREATE OR REPLACE FUNCTION roteiro_nao_se_aplica(p_passo text, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE eu uuid := _rot_exigir(p_passo); m text := btrim(regexp_replace(coalesce(p_motivo, ''), '\s+', ' ', 'g'));
BEGIN
  IF length(m) NOT BETWEEN 5 AND 300 THEN RAISE EXCEPTION 'roteiro: Escreva o motivo, de 5 a 300 letras.'; END IF;
  INSERT INTO roteiro_feitos (passo, como, motivo, por) VALUES (p_passo, 'nao_se_aplica', m, eu) ON CONFLICT (passo) DO NOTHING;
END $$;
-- Desfazer um "não se aplica" (ou perguntar de novo o que ficou vazio): só o Super Admin
CREATE OR REPLACE FUNCTION roteiro_reabrir(p_passo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT _rot_super(_rot_eu()) THEN RAISE EXCEPTION 'roteiro: Só o Super Admin faz isto.' USING ERRCODE = '42501'; END IF;
  DELETE FROM roteiro_feitos WHERE passo = p_passo;
  IF NOT FOUND THEN RAISE EXCEPTION 'roteiro: Este passo já está aberto.'; END IF;
END $$;

DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_rot\_%' OR proname LIKE 'roteiro\_%') LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f); END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'roteiro\_%' LOOP EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f); END LOOP;
END $$;

-- LGPD: quem disse que um passo não se aplica, e até quando cada um adiou
UPDATE lgpd_tratamentos SET tabelas = tabelas || ARRAY['roteiro_feitos', 'roteiro_adiados'],
  observacoes = coalesce(observacoes || ' ', '') || 'Desde a migration 476, o roteiro de primeiros cadastros guarda quem disse que um passo não se aplica (com o motivo) e até quando cada pessoa deixou um passo para depois.', atualizado_em = now()
WHERE codigo = 'TRAT-001' AND NOT 'roteiro_feitos' = ANY (tabelas);
