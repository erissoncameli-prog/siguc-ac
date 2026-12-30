-- 479 — Primeiros cadastros, etapa 2: DEUC, Brigadas, Biomonitor, Água, Plataformas de Coleta e Diagnóstico. Plano em docs/roteiro/plano.md.
-- São 18 passos a mais (35 ao todo). Nenhuma tabela nova e nenhum acesso novo: cada passo aparece para quem já podia fazer aquele cadastro.
-- As funções da 476 são refeitas inteiras aqui; o que não é da etapa 2 está igual, menos a lista de pessoas, montada só quando é usada.

CREATE OR REPLACE FUNCTION _rot_catalogo() RETURNS TABLE (passo text, ordem integer, quem text, trava boolean, depende text) LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  VALUES ('setor', 10, 'super', true, NULL), ('chefia-transporte', 20, 'super', true, NULL), ('chefia-ti', 30, 'super', true, NULL), ('gestor-patrimonio', 40, 'super', true, NULL),
    ('chefias', 50, 'super', false, NULL), ('servidores', 60, 'super', false, NULL),
    ('fonte', 110, 'frota', true, NULL), ('contrato', 120, 'frota', true, 'fonte'), ('veiculo', 130, 'frota', true, NULL), ('motorista', 140, 'frota', true, NULL),
    ('licenciamento', 150, 'frota', false, 'veiculo'), ('revisao', 160, 'frota', false, 'veiculo'),
    ('compras', 210, 'patrimonio', true, NULL), ('donos', 220, 'patrimonio', false, NULL), ('vida-util', 230, 'patrimonio-chefia', false, NULL),
    ('expediente', 310, 'ti', false, NULL), ('computadores', 320, 'ti', false, NULL),
    -- equipe, contato e acesso só depois de dizer quem continua: senão pede dado de quem já saiu
    ('temporada', 410, 'brigadas', true, NULL), ('contratos-brigada', 420, 'brigadas', true, 'temporada'), ('chefe-brigada', 430, 'brigadas', true, 'contratos-brigada'),
    ('equipe-brigada', 440, 'brigadas', false, 'contratos-brigada'), ('contato-emergencia', 450, 'brigadas', false, 'contratos-brigada'), ('acesso-brigada', 460, 'brigadas', false, 'contratos-brigada'),
    ('acesso-monitor', 510, 'biomonitor', true, NULL),
    ('cotas', 610, 'bacias', true, NULL), ('lugar-estacao', 620, 'bacias', false, NULL),
    ('lugar-ponto', 710, 'agua', false, NULL), ('campanha-agua', 720, 'agua', false, NULL),
    ('situacao-uc', 810, 'unidades', false, NULL), ('contato-uc', 820, 'unidades', false, NULL), ('plano-manejo', 830, 'unidades', false, NULL), ('modelos-imac', 840, 'monitoramento', true, NULL),
    ('questionario', 910, 'socio', true, NULL), ('campanha-socio', 920, 'socio', true, 'questionario'), ('aplicadores', 930, 'socio', true, 'campanha-socio')
$$;

-- Esta pessoa pode fazer os passos daquele assunto? A regra é a de cada módulo, nunca uma nova.
-- bacias: todo gestor e técnico pode editar as estações, mas o roteiro só cobra quem trabalha no setor dono (DERHQA).
-- socio: só quem gere um questionário; ali nem o Super Admin mexe.
CREATE OR REPLACE FUNCTION _rot_pode(p_quem text, p_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT CASE p_quem
     WHEN 'super' THEN u.perfil = 'super_admin'
     WHEN 'patrimonio' THEN nivel_efetivo(u.id, 'patrimonio') = 'editar' OR _pat_chefia(u.id)
     WHEN 'patrimonio-chefia' THEN _pat_chefia(u.id)
     WHEN 'ti' THEN _ch_ti(u.id)
     WHEN 'bacias' THEN u.perfil = 'super_admin' OR (nivel_efetivo(u.id, 'bacias') = 'editar' AND alcance_por_lotacao(u.id, 'bacias') = 'editar')
     WHEN 'socio' THEN EXISTS (SELECT 1 FROM socio_instrumentos i WHERE i.ativo AND fn_socio_pode_de(u.id, i.id, 'gerir'))
     ELSE p_quem IN ('frota', 'brigadas', 'biomonitor', 'agua', 'unidades', 'monitoramento') AND nivel_efetivo(u.id, p_quem) = 'editar' END
    FROM usuarios u WHERE u.id = p_uid AND u.ativo AND u.perfil::text NOT IN ('brigadista', 'pesquisador_externo')), false)
$$;
CREATE OR REPLACE FUNCTION _rot_gente(p_quem text) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(u.id ORDER BY u.nome_completo), '{}') FROM usuarios u WHERE u.ativo AND u.perfil::text NOT IN ('brigadista', 'pesquisador_externo') AND _rot_pode(p_quem, u.id)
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
  -- Etapa 2. Brigadas: temporada que já acabou ou acaba em 30 dias (o mesmo prazo está em rotAcaba, js/roteiro.js)
  WHEN 'temporada' THEN SELECT count(*) FILTER (WHERE temporada_fim IS NULL OR temporada_fim <= h + 30), count(*) INTO falta, total FROM brigadas WHERE ativa;
  WHEN 'contratos-brigada' THEN SELECT count(*) FILTER (WHERE data_fim < h), count(*) INTO falta, total FROM brigadistas WHERE status = 'ativo';
  WHEN 'chefe-brigada' THEN SELECT count(*) FILTER (WHERE chefe_id IS NULL), count(*) INTO falta, total FROM brigadas WHERE ativa;
  WHEN 'equipe-brigada' THEN   -- só a função Brigadista: chefe, motorista, cozinheiro e apoio podem não ter equipe
    SELECT count(*) FILTER (WHERE p.equipe_id IS NULL), count(*) INTO falta, total FROM brigadistas p WHERE p.status = 'ativo' AND p.funcao = 'brigadista' AND EXISTS (SELECT 1 FROM equipes_brigada e WHERE e.brigada_id = p.brigada_id AND e.ativa);
  WHEN 'contato-emergencia' THEN SELECT count(*) FILTER (WHERE coalesce(btrim(contato_emergencia_telefone), '') = ''), count(*) INTO falta, total FROM brigadistas WHERE status = 'ativo';
  WHEN 'acesso-brigada' THEN SELECT count(*) FILTER (WHERE usuario_id IS NULL), count(*) INTO falta, total FROM brigadistas WHERE status = 'ativo';
  WHEN 'acesso-monitor' THEN SELECT count(*) FILTER (WHERE usuario_id IS NULL), count(*) INTO falta, total FROM monitores_biodiversidade WHERE status = 'ativo';
  WHEN 'cotas' THEN   -- estação que só mede chuva não tem cota
    SELECT count(*) FILTER (WHERE cota_atencao_cm IS NULL AND cota_alerta_cm IS NULL AND cota_inundacao_cm IS NULL), count(*) INTO falta, total FROM rh_estacoes WHERE ativo AND tipo::text <> 'pluviometrica';
  WHEN 'lugar-estacao' THEN SELECT count(*) FILTER (WHERE geom IS NULL), count(*) INTO falta, total FROM rh_estacoes WHERE ativo;
  WHEN 'lugar-ponto' THEN SELECT count(*) FILTER (WHERE NOT coordenada_conferida), count(*) INTO falta, total FROM agua_pontos_coleta WHERE ativo;
  WHEN 'campanha-agua' THEN falta := (NOT EXISTS (SELECT 1 FROM agua_campanhas WHERE data_inicio IS NOT NULL))::int;
  WHEN 'situacao-uc' THEN   -- todas como "Criada" é o valor que veio na carga: ninguém ainda disse a situação de verdade
    SELECT CASE WHEN bool_and(status = 'criada') THEN count(*) ELSE 0 END, count(*) INTO falta, total FROM unidades_conservacao WHERE ativo AND esfera = 'estadual';
  WHEN 'contato-uc' THEN SELECT count(*) FILTER (WHERE coalesce(btrim(telefone_contato), '') = '' AND coalesce(btrim(email_contato), '') = ''), count(*) INTO falta, total FROM unidades_conservacao WHERE ativo AND esfera = 'estadual';
  WHEN 'plano-manejo' THEN SELECT count(*) FILTER (WHERE plano_manejo_ano IS NULL), count(*) INTO falta, total FROM unidades_conservacao WHERE ativo AND esfera = 'estadual' AND tem_plano_manejo;
  WHEN 'modelos-imac' THEN SELECT count(*) FILTER (WHERE m.situacao <> 'validado'), count(*) INTO falta, total FROM (SELECT DISTINCT ON (chave) situacao FROM car_fundamentacao_modelos ORDER BY chave, versao DESC) m;
  WHEN 'questionario' THEN falta := (NOT EXISTS (SELECT 1 FROM socio_questionarios q JOIN socio_instrumentos i ON i.id = q.instrumento_id AND i.ativo WHERE q.status = 'publicado'))::int;
  WHEN 'campanha-socio' THEN falta := (NOT EXISTS (SELECT 1 FROM socio_campanhas k JOIN socio_instrumentos i ON i.id = k.instrumento_id AND i.ativo))::int;
  WHEN 'aplicadores' THEN falta := (NOT EXISTS (SELECT 1 FROM socio_campanha_aplicadores WHERE ativo))::int;
  END CASE;
END $$;

-- O que falta para quem está chamando. Passo que chega a zero é gravado como feito aqui mesmo e não é mais calculado.
CREATE OR REPLACE FUNCTION roteiro_passos() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE eu uuid := _rot_eu(); sou boolean := _rot_super(auth.uid()); h date := _tarefa_hoje(); r record; f roteiro_feitos; n_falta integer; n_total integer; g uuid[]; v_meu boolean; v_ate date; v_quem text := ''; v_pode boolean; v_feitos text[] := '{}'; v jsonb := '[]'; espera text; aviso jsonb; ch record;
BEGIN
  FOR r IN SELECT * FROM _rot_catalogo() ORDER BY ordem LOOP
    IF r.quem <> v_quem THEN v_quem := r.quem; v_pode := _rot_pode(r.quem, eu); g := NULL; END IF;
    CONTINUE WHEN NOT v_pode AND NOT sou;   -- o Super Admin vê todos, mesmo o do Diagnóstico, que ele não preenche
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
    IF g IS NULL AND (sou OR f.passo IS NULL) THEN g := _rot_gente(r.quem); END IF;   -- a lista de pessoas só é montada quando vai ser usada
    -- o Super Admin pode fazer tudo, mas só é lembrado do que ninguém mais faz
    v_meu := NOT sou OR r.quem = 'super' OR NOT EXISTS (SELECT 1 FROM unnest(g) x WHERE NOT _rot_super(x));
    v_ate := (SELECT a.ate FROM roteiro_adiados a WHERE a.usuario_id = eu AND a.passo = r.passo AND a.ate > h);
    v := v || jsonb_build_object('passo', r.passo, 'quem', r.quem, 'trava', r.trava, 'falta', CASE WHEN f.passo IS NULL THEN n_falta END, 'total', CASE WHEN f.passo IS NULL THEN n_total END,
      'feito', f.passo IS NOT NULL, 'como', f.como, 'em', f.em, 'motivo', f.motivo, 'por', (SELECT nome_completo FROM usuarios WHERE id = f.por), 'espera', espera, 'aviso', aviso,
      'adiado', v_ate, 'meu', v_meu, 'pode', v_pode, 'lembrar', f.passo IS NULL AND espera IS NULL AND v_meu AND v_ate IS NULL,
      'gente', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'nome', u.nome_completo) ORDER BY u.nome_completo), '[]') FROM usuarios u WHERE u.id = ANY (g) AND u.id <> eu AND (NOT sou OR r.quem = 'super' OR NOT _rot_super(u.id))));
  END LOOP;
  RETURN jsonb_build_object('super', sou, 'hoje', h, 'passos', v);
END $$;

-- Só mexe num passo quem pode fazê-lo; o Super Admin pode adiar ou dispensar qualquer um
CREATE OR REPLACE FUNCTION _rot_exigir(p_passo text) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE eu uuid := _rot_eu(); v_quem text := (SELECT c.quem FROM _rot_catalogo() c WHERE c.passo = p_passo);
BEGIN
  IF v_quem IS NULL THEN RAISE EXCEPTION 'roteiro: Passo não encontrado.'; END IF;
  IF NOT _rot_pode(v_quem, eu) AND NOT _rot_super(eu) THEN RAISE EXCEPTION 'roteiro: Este cadastro não é seu.' USING ERRCODE = '42501'; END IF;
  RETURN eu;
END $$;

DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_rot\_%' OR proname LIKE 'roteiro\_%') LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f); END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'roteiro\_%' LOOP EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f); END LOOP;
END $$;
