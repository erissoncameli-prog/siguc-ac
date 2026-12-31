-- 480 — Primeiros cadastros, etapa 3: foto e telefone de cada pessoa, contrato dos monitores, prazos da norma de pesquisa, quem recebe o
-- relatório dos rios e o aviso no sino do que vence todo ano. Plano em docs/roteiro/plano.md. Nenhum acesso novo a dado que já existia.

-- ── Quem recebe o relatório diário dos rios. Saiu de config_sistema, que qualquer visitante lê: endereço de pessoa não pode ficar lá ──
CREATE TABLE IF NOT EXISTS rh_relatorio_emails (email text PRIMARY KEY CHECK (email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' AND length(email) <= 120), por uuid REFERENCES usuarios(id) ON DELETE SET NULL, em timestamptz NOT NULL DEFAULT now());
ALTER TABLE rh_relatorio_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rh_relatorio_emails FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_trilha_pesquisa_prazos AFTER UPDATE ON pesquisa_prazos_regras FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('chave');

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
    ('contratos-monitor', 505, 'biomonitor', true, NULL), ('acesso-monitor', 510, 'biomonitor', true, 'contratos-monitor'),
    ('cotas', 610, 'bacias', true, NULL), ('lugar-estacao', 620, 'bacias', false, NULL), ('relatorio-rios', 630, 'bacias', false, NULL),
    ('lugar-ponto', 710, 'agua', false, NULL), ('campanha-agua', 720, 'agua', false, NULL),
    ('situacao-uc', 810, 'unidades', false, NULL), ('contato-uc', 820, 'unidades', false, NULL), ('plano-manejo', 830, 'unidades', false, NULL), ('modelos-imac', 840, 'monitoramento', true, NULL), ('prazos-pesquisa', 850, 'pesquisa', false, NULL),
    ('questionario', 910, 'socio', true, NULL), ('campanha-socio', 920, 'socio', true, 'questionario'), ('aplicadores', 930, 'socio', true, 'campanha-socio'),
    ('perfil', 990, 'todos', false, NULL)   -- de cada pessoa: a conta é a de _rot_perfil, e nunca vai para roteiro_feitos
$$;

-- Esta pessoa pode fazer os passos daquele assunto? A regra é a de cada módulo, nunca uma nova. pesquisa: quem confere pedido é o DEUC.
CREATE OR REPLACE FUNCTION _rot_pode(p_quem text, p_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT CASE p_quem
     WHEN 'super' THEN u.perfil = 'super_admin'
     WHEN 'patrimonio' THEN nivel_efetivo(u.id, 'patrimonio') = 'editar' OR _pat_chefia(u.id)
     WHEN 'patrimonio-chefia' THEN _pat_chefia(u.id)
     WHEN 'ti' THEN _ch_ti(u.id)
     WHEN 'bacias' THEN u.perfil = 'super_admin' OR (nivel_efetivo(u.id, 'bacias') = 'editar' AND alcance_por_lotacao(u.id, 'bacias') = 'editar')
     WHEN 'pesquisa' THEN u.perfil = 'super_admin' OR (nivel_efetivo(u.id, 'pesquisas') = 'editar' AND _pesq_no_setor(u.id, 'DEUC'))
     WHEN 'todos' THEN true
     WHEN 'socio' THEN EXISTS (SELECT 1 FROM socio_instrumentos i WHERE i.ativo AND fn_socio_pode_de(u.id, i.id, 'gerir'))
     ELSE p_quem IN ('frota', 'brigadas', 'biomonitor', 'agua', 'unidades', 'monitoramento') AND nivel_efetivo(u.id, p_quem) = 'editar' END
    FROM usuarios u WHERE u.id = p_uid AND u.ativo AND u.perfil::text NOT IN ('brigadista', 'pesquisador_externo')), false)
$$;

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
  WHEN 'contratos-monitor' THEN SELECT count(*) FILTER (WHERE data_fim < h), count(*) INTO falta, total FROM monitores_biodiversidade WHERE status = 'ativo';
  WHEN 'acesso-monitor' THEN SELECT count(*) FILTER (WHERE usuario_id IS NULL), count(*) INTO falta, total FROM monitores_biodiversidade WHERE status = 'ativo';
  WHEN 'cotas' THEN   -- estação que só mede chuva não tem cota
    SELECT count(*) FILTER (WHERE cota_atencao_cm IS NULL AND cota_alerta_cm IS NULL AND cota_inundacao_cm IS NULL), count(*) INTO falta, total FROM rh_estacoes WHERE ativo AND tipo::text <> 'pluviometrica';
  WHEN 'lugar-estacao' THEN SELECT count(*) FILTER (WHERE geom IS NULL), count(*) INTO falta, total FROM rh_estacoes WHERE ativo;
  WHEN 'relatorio-rios' THEN falta := (NOT EXISTS (SELECT 1 FROM rh_relatorio_emails))::int;
  WHEN 'lugar-ponto' THEN SELECT count(*) FILTER (WHERE NOT coordenada_conferida), count(*) INTO falta, total FROM agua_pontos_coleta WHERE ativo;
  WHEN 'campanha-agua' THEN falta := (NOT EXISTS (SELECT 1 FROM agua_campanhas WHERE data_inicio IS NOT NULL))::int;
  WHEN 'situacao-uc' THEN   -- todas como "Criada" é o valor que veio na carga: ninguém ainda disse a situação de verdade
    SELECT CASE WHEN bool_and(status = 'criada') THEN count(*) ELSE 0 END, count(*) INTO falta, total FROM unidades_conservacao WHERE ativo AND esfera = 'estadual';
  WHEN 'contato-uc' THEN SELECT count(*) FILTER (WHERE coalesce(btrim(telefone_contato), '') = '' AND coalesce(btrim(email_contato), '') = ''), count(*) INTO falta, total FROM unidades_conservacao WHERE ativo AND esfera = 'estadual';
  WHEN 'plano-manejo' THEN SELECT count(*) FILTER (WHERE plano_manejo_ano IS NULL), count(*) INTO falta, total FROM unidades_conservacao WHERE ativo AND esfera = 'estadual' AND tem_plano_manejo;
  WHEN 'modelos-imac' THEN SELECT count(*) FILTER (WHERE m.situacao <> 'validado'), count(*) INTO falta, total FROM (SELECT DISTINCT ON (chave) situacao FROM car_fundamentacao_modelos ORDER BY chave, versao DESC) m;
  WHEN 'prazos-pesquisa' THEN SELECT count(*) FILTER (WHERE NOT conferido), count(*) INTO falta, total FROM pesquisa_prazos_regras;
  WHEN 'questionario' THEN falta := (NOT EXISTS (SELECT 1 FROM socio_questionarios q JOIN socio_instrumentos i ON i.id = q.instrumento_id AND i.ativo WHERE q.status = 'publicado'))::int;
  WHEN 'campanha-socio' THEN falta := (NOT EXISTS (SELECT 1 FROM socio_campanhas k JOIN socio_instrumentos i ON i.id = k.instrumento_id AND i.ativo))::int;
  WHEN 'aplicadores' THEN falta := (NOT EXISTS (SELECT 1 FROM socio_campanha_aplicadores WHERE ativo))::int;
  END CASE;
END $$;

CREATE OR REPLACE FUNCTION _rot_nunca() RETURNS date LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT DATE '9999-12-31' $$;
-- Foto e telefone da própria pessoa. São opcionais: quem não quer diz uma vez e não é mais perguntado.
CREATE OR REPLACE FUNCTION _rot_perfil(p_uid uuid, OUT falta integer, OUT total integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (coalesce(btrim(foto_url), '') = '')::int + (coalesce(btrim(telefone), '') = '')::int, 2 FROM usuarios WHERE id = p_uid
$$;

CREATE OR REPLACE FUNCTION roteiro_passos() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE eu uuid := _rot_eu(); sou boolean := _rot_super(auth.uid()); h date := _tarefa_hoje(); r record; f roteiro_feitos; n_falta integer; n_total integer; g uuid[]; v_meu boolean; v_ate date; v_quem text := ''; v_pode boolean; v_nao boolean; v_oculto boolean; v_feitos text[] := '{}'; v jsonb := '[]'; espera text; aviso jsonb; ch record;
BEGIN
  FOR r IN SELECT * FROM _rot_catalogo() ORDER BY ordem LOOP
    IF r.quem <> v_quem THEN v_quem := r.quem; v_pode := _rot_pode(r.quem, eu); g := NULL; END IF;
    CONTINUE WHEN NOT v_pode AND NOT sou;   -- o Super Admin vê todos, mesmo o do Diagnóstico, que ele não preenche
    v_ate := (SELECT a.ate FROM roteiro_adiados a WHERE a.usuario_id = eu AND a.passo = r.passo AND a.ate > h);
    IF r.quem = 'todos' THEN   -- foto e telefone: de cada um, com a resposta "não quero informar" guardada só para a pessoa
      SELECT c.falta, c.total INTO n_falta, n_total FROM _rot_perfil(eu) c;
      v_nao := coalesce(v_ate = _rot_nunca(), false) AND n_falta > 0;
      v := v || jsonb_build_object('passo', r.passo, 'quem', r.quem, 'trava', false, 'falta', n_falta, 'total', n_total, 'feito', v_nao OR n_falta = 0, 'como', CASE WHEN v_nao THEN 'nao_se_aplica' ELSE 'dado' END, 'em', now(),
        'motivo', CASE WHEN v_nao THEN 'você preferiu não informar' END, 'por', NULL, 'espera', NULL, 'aviso', NULL, 'adiado', CASE WHEN NOT v_nao THEN v_ate END, 'meu', true, 'pode', true, 'lembrar', n_falta > 0 AND v_ate IS NULL, 'gente', '[]'::jsonb);
      CONTINUE;
    END IF;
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
    v_oculto := r.passo = 'relatorio-rios' AND f.passo IS NULL AND NOT EXISTS (SELECT 1 FROM rh_medicoes);   -- sem leitura das estações não há relatório: ninguém é perguntado
    v := v || jsonb_build_object('passo', r.passo, 'quem', r.quem, 'trava', r.trava, 'oculto', v_oculto, 'falta', CASE WHEN f.passo IS NULL THEN n_falta END, 'total', CASE WHEN f.passo IS NULL THEN n_total END,
      'feito', f.passo IS NOT NULL, 'como', f.como, 'em', f.em, 'motivo', f.motivo, 'por', (SELECT nome_completo FROM usuarios WHERE id = f.por), 'espera', espera, 'aviso', aviso,
      'adiado', v_ate, 'meu', v_meu, 'pode', v_pode, 'lembrar', NOT v_oculto AND f.passo IS NULL AND espera IS NULL AND v_meu AND v_ate IS NULL,
      'gente', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'nome', u.nome_completo) ORDER BY u.nome_completo), '[]') FROM usuarios u WHERE u.id = ANY (g) AND u.id <> eu AND (NOT sou OR r.quem = 'super' OR NOT _rot_super(u.id))));
  END LOOP;
  RETURN jsonb_build_object('super', sou, 'hoje', h, 'passos', v);
END $$;

CREATE OR REPLACE FUNCTION roteiro_nao_se_aplica(p_passo text, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE eu uuid := _rot_exigir(p_passo); m text := btrim(regexp_replace(coalesce(p_motivo, ''), '\s+', ' ', 'g'));
BEGIN
  IF p_passo = 'perfil' THEN   -- vale só para quem respondeu, e não pede motivo
    INSERT INTO roteiro_adiados VALUES (eu, p_passo, _rot_nunca()) ON CONFLICT (usuario_id, passo) DO UPDATE SET ate = excluded.ate; RETURN;
  END IF;
  IF length(m) NOT BETWEEN 5 AND 300 THEN RAISE EXCEPTION 'roteiro: Escreva o motivo, de 5 a 300 letras.'; END IF;
  INSERT INTO roteiro_feitos (passo, como, motivo, por) VALUES (p_passo, 'nao_se_aplica', m, eu) ON CONFLICT (passo) DO NOTHING;
END $$;
CREATE OR REPLACE FUNCTION roteiro_reabrir(p_passo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE eu uuid := _rot_eu();
BEGIN
  IF p_passo = 'perfil' THEN DELETE FROM roteiro_adiados WHERE usuario_id = eu AND passo = p_passo; RETURN; END IF;
  IF NOT _rot_super(eu) THEN RAISE EXCEPTION 'roteiro: Só o Super Admin faz isto.' USING ERRCODE = '42501'; END IF;
  DELETE FROM roteiro_feitos WHERE passo = p_passo;
  IF NOT FOUND THEN RAISE EXCEPTION 'roteiro: Este passo já está aberto.'; END IF;
END $$;

-- ── Relatório dos rios e prazos da norma: a gravação dos dois passos ──
CREATE OR REPLACE FUNCTION rh_relatorio_emails_lista() RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT _rot_pode('bacias', auth.uid()) THEN RAISE EXCEPTION 'roteiro: Este cadastro não é seu.' USING ERRCODE = '42501'; END IF;
  RETURN coalesce((SELECT array_agg(email ORDER BY email) FROM rh_relatorio_emails), '{}');
END $$;
CREATE OR REPLACE FUNCTION rh_relatorio_emails_salvar(p_emails text[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l text[] := coalesce((SELECT array_agg(DISTINCT lower(btrim(e))) FROM unnest(p_emails) e WHERE btrim(e) <> ''), '{}'); ruim text;
BEGIN
  IF NOT _rot_pode('bacias', auth.uid()) THEN RAISE EXCEPTION 'roteiro: Este cadastro não é seu.' USING ERRCODE = '42501'; END IF;
  IF cardinality(l) > 20 THEN RAISE EXCEPTION 'roteiro: São no máximo 20 e-mails.'; END IF;
  ruim := (SELECT e FROM unnest(l) e WHERE e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(e) > 120 LIMIT 1);
  IF ruim IS NOT NULL THEN RAISE EXCEPTION 'roteiro: Confira o e-mail: %', left(ruim, 60); END IF;
  DELETE FROM rh_relatorio_emails WHERE email <> ALL (l);
  INSERT INTO rh_relatorio_emails (email, por) SELECT e, auth.uid() FROM unnest(l) e ON CONFLICT (email) DO NOTHING;
END $$;
CREATE OR REPLACE FUNCTION pesq_prazo_conferir(p_chave text, p_dias integer, p_uteis boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT _rot_pode('pesquisa', auth.uid()) THEN RAISE EXCEPTION 'pesquisa: quem confere os prazos é a equipe do DEUC.' USING ERRCODE = '42501'; END IF;
  IF p_dias IS NULL OR p_dias NOT BETWEEN 1 AND 365 OR p_uteis IS NULL THEN RAISE EXCEPTION 'pesquisa: o prazo vai de 1 a 365 dias, corridos ou úteis.'; END IF;
  UPDATE pesquisa_prazos_regras SET dias = p_dias, uteis = p_uteis, conferido = true WHERE chave = p_chave;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: prazo não encontrado.'; END IF;
END $$;

-- ── O que vence todo ano ────────────────────────────────────
-- Só o que ninguém mais avisa: documento de veículo e CNH (205), credenciamento, autorização de pesquisa e garantia têm rotina própria.
-- ate = NULL: não é um vencimento, é algo que falta marcar. chave: o que faz o aviso ser um só.
CREATE OR REPLACE FUNCTION _renova_itens(h date) RETURNS TABLE (item text, quem text, chave text, ate date, o_que text, fazer text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT 'temporada', 'brigadas', b.temporada_fim::text, b.temporada_fim, 'temporada de ' || count(*) || CASE count(*) WHEN 1 THEN ' brigada' ELSE ' brigadas' END, 'Informe as datas da próxima.'
    FROM brigadas b WHERE b.ativa AND b.temporada_fim BETWEEN h - 30 AND h + 30 GROUP BY b.temporada_fim
  UNION ALL SELECT 'contratos-brigada', 'brigadas', p.data_fim::text, p.data_fim, 'contrato de ' || count(*) || CASE count(*) WHEN 1 THEN ' brigadista' ELSE ' brigadistas' END, 'Diga quem continua e até quando.'
    FROM brigadistas p WHERE p.status = 'ativo' AND p.data_fim BETWEEN h - 30 AND h + 30 GROUP BY p.data_fim
  UNION ALL SELECT 'contratos-monitor', 'biomonitor', m.data_fim::text, m.data_fim, 'contrato de ' || count(*) || CASE count(*) WHEN 1 THEN ' monitor' ELSE ' monitores' END, 'Diga quem continua e até quando.'
    FROM monitores_biodiversidade m WHERE m.status = 'ativo' AND m.data_fim BETWEEN h - 30 AND h + 30 GROUP BY m.data_fim
  UNION ALL SELECT 'temporada-monitor', 'biomonitor', t.id::text, t.data_fim, 'temporada ' || t.nome || ' do Biomonitor', 'Cadastre a próxima em Administrar Biomonitor.'
    FROM temporadas_biomonitor t WHERE t.is_atual AND t.data_fim BETWEEN h - 30 AND h + 30 AND NOT EXISTS (SELECT 1 FROM temporadas_biomonitor n WHERE n.programa_id = t.programa_id AND n.data_fim > t.data_fim)
  UNION ALL SELECT 'contrato', 'frota', c.id::text, c.vigencia_fim, 'contrato de combustível ' || c.numero, 'Cadastre o novo: sem contrato, ninguém valida abastecimento.'
    FROM frota_contratos_combustivel c WHERE c.ativo AND c.vigencia_fim BETWEEN h - 30 AND h + 30 AND NOT EXISTS (SELECT 1 FROM frota_contratos_combustivel n WHERE n.ativo AND n.vigencia_fim > c.vigencia_fim)
  UNION ALL SELECT 'substituicao', 'super', d.id::text, d.data_fim, 'substituição em ' || coalesce(c.denominacao, 'cargo de chefia'), 'Se vai continuar, registre a nova em Estrutura Organizacional.'
    FROM delegacoes_temporarias d JOIN cargos c ON c.id = d.cargo_id WHERE d.ativa AND d.data_fim BETWEEN h - 30 AND h + 30
  UNION ALL SELECT 'campanha-agua', 'agua', k.ano || '-' || k.ordem, NULL, 'Falta marcar a campanha de coleta de ' || CASE k.ordem::text WHEN 'primeira' THEN 'março' WHEN 'segunda' THEN 'junho' WHEN 'terceira' THEN 'setembro' ELSE 'dezembro' END || ' de ' || k.ano, 'Informe os dias de campo.'
    FROM _agua_campanha_da_data(h + 30) k WHERE NOT EXISTS (SELECT 1 FROM agua_campanhas a WHERE a.ano = k.ano AND a.ordem = k.ordem AND a.data_inicio IS NOT NULL)
  UNION ALL SELECT 'inventario', 'patrimonio', b.base::text, NULL, 'Está na hora do inventário dos bens', CASE WHEN b.ultimo IS NULL THEN 'Ainda não houve nenhum.' ELSE 'O último terminou em ' || to_char(b.ultimo, 'DD/MM/YYYY') || '.' END
    FROM (SELECT (SELECT max(concluido_em)::date FROM pat_inventarios WHERE situacao = 'concluido') AS ultimo, coalesce((SELECT max(concluido_em)::date FROM pat_inventarios WHERE situacao = 'concluido'), (SELECT min(criado_em)::date FROM pat_bens WHERE situacao NOT IN ('anulado', 'baixado'))) AS base) b
   WHERE b.base <= h - 335 AND NOT EXISTS (SELECT 1 FROM pat_inventarios WHERE situacao IN ('aberto', 'assinatura'))
$$;
-- Um aviso 30 dias antes e outro depois do vencimento, para quem cuida do assunto (o Super Admin só se não houver mais ninguém). Renovou, o aviso sai do sino.
-- Enquanto o roteiro ainda pergunta aquele cadastro, a rotina se cala: seriam dois pedidos pela mesma coisa.
CREATE OR REPLACE FUNCTION renovacoes_rotina() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE h date := _tarefa_hoje(); i record; g uuid[]; r text; refs text[] := '{}'; n integer := 0; k integer;
BEGIN
  FOR i IN SELECT * FROM _renova_itens(h) LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM _rot_catalogo() c WHERE c.passo = i.item) AND NOT EXISTS (SELECT 1 FROM roteiro_feitos f WHERE f.passo = i.item);
    r := 'renova:' || i.item || ':' || i.chave || CASE WHEN i.ate < h THEN ':fim' ELSE '' END;
    refs := array_append(refs, r);
    g := _rot_gente(i.quem);
    IF i.quem <> 'super' AND EXISTS (SELECT 1 FROM unnest(g) u WHERE NOT _rot_super(u)) THEN g := ARRAY(SELECT u FROM unnest(g) u WHERE NOT _rot_super(u)); END IF;
    INSERT INTO notificacoes (tipo, status, titulo, mensagem, destinatario_id, meta)
      SELECT 'sistema', 'gerada', CASE WHEN i.ate IS NULL THEN i.o_que WHEN i.ate < h THEN 'Terminou em ' || to_char(i.ate, 'DD/MM/YYYY') || ': ' || i.o_que ELSE 'Termina em ' || to_char(i.ate, 'DD/MM/YYYY') || ': ' || i.o_que END, i.fazer, u,
        jsonb_build_object('modulo', 'renovacao', 'subtipo', 'renova_' || i.item, 'ref', r)
      FROM unnest(g) u WHERE NOT EXISTS (SELECT 1 FROM notificacoes z WHERE z.destinatario_id = u AND z.tipo = 'sistema' AND z.meta->>'ref' = r);
    GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
  END LOOP;
  UPDATE notificacoes SET status = 'resolvida', resolvido_em = now() WHERE tipo = 'sistema' AND status <> 'resolvida' AND meta->>'modulo' = 'renovacao' AND NOT (meta->>'ref' = ANY (refs));
  RETURN n;
END $$;

DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_rot\_%' OR proname LIKE 'roteiro\_%' OR proname IN ('_renova_itens', 'renovacoes_rotina', 'rh_relatorio_emails_lista', 'rh_relatorio_emails_salvar', 'pesq_prazo_conferir')) LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f); END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE 'roteiro\_%' OR proname IN ('rh_relatorio_emails_lista', 'rh_relatorio_emails_salvar', 'pesq_prazo_conferir')) LOOP EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f); END LOOP;
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN PERFORM cron.schedule('renovacoes-diario', '47 10 * * *', 'SELECT public.renovacoes_rotina()'); END IF;
END $$;

-- ── LGPD: os endereços saem do lugar público e entram no registro de tratamentos ──
DO $$ BEGIN
  IF to_regclass('config_sistema') IS NOT NULL THEN
    INSERT INTO rh_relatorio_emails (email) SELECT DISTINCT lower(btrim(e)) FROM config_sistema c, jsonb_array_elements_text(CASE WHEN jsonb_typeof(c.dados->'hidro'->'emails') = 'array' THEN c.dados->'hidro'->'emails' ELSE '[]' END) e
      WHERE btrim(e) ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' AND length(btrim(e)) <= 120 ON CONFLICT DO NOTHING;
    UPDATE config_sistema SET dados = dados #- '{hidro,emails}' WHERE dados->'hidro' ? 'emails';
  END IF;
  IF to_regclass('lgpd_tratamentos') IS NOT NULL THEN
    UPDATE lgpd_tratamentos SET tabelas = tabelas || ARRAY['rh_relatorio_emails'], categorias_dados = categorias_dados || ARRAY['e-mail de quem recebe o relatório diário dos rios'], atualizado_em = now()
     WHERE codigo = 'TRAT-016' AND NOT ('rh_relatorio_emails' = ANY (coalesce(tabelas, '{}')));
  END IF;
END $$;
