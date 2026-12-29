-- 467 — Patrimônio, etapa 3: equipamentos da Frota, do Biomonitor, das Brigadas e da Água apontam para o bem.
-- Plano em docs/patrimonio/plano.md. Precisa da 463. Rodar de novo não muda nada.
--
-- O Patrimônio diz o que é o bem, de onde veio e quem responde por ele. O dia a dia (placa, viagem, retirada no aplicativo, brigada, coleta) continua no módulo.
--   pat_bens.modulo   = em que módulo o bem é usado (o gestor separa; veículo novo já nasce separado para a Frota)
--   <tabela>.bem_id   = o cadastro de lá aponta para o bem. Marca, modelo, número de série e data da compra passam a vir do bem: ninguém digita duas vezes.
-- Quem está com o bem hoje: havendo retirada aberta no aplicativo ou viagem em andamento, vale ela; quem responde continua sendo quem aceitou o termo.

ALTER TABLE pat_bens ADD COLUMN IF NOT EXISTS modulo text CHECK (modulo IN ('frota', 'biomonitor', 'brigadas', 'agua'));
COMMENT ON COLUMN pat_bens.modulo IS 'Módulo em que o bem é usado no dia a dia. Sem cadastro lá apontando para ele = separado, esperando completar.';
CREATE INDEX IF NOT EXISTS idx_pat_bens_modulo ON pat_bens (modulo) WHERE modulo IS NOT NULL;

ALTER TABLE frota_veiculos          ADD COLUMN IF NOT EXISTS bem_id uuid REFERENCES pat_bens(id);
ALTER TABLE biomonitor_equipamentos ADD COLUMN IF NOT EXISTS bem_id uuid REFERENCES pat_bens(id);
ALTER TABLE equipamentos_brigada    ADD COLUMN IF NOT EXISTS bem_id uuid REFERENCES pat_bens(id);
ALTER TABLE agua_equipamentos       ADD COLUMN IF NOT EXISTS bem_id uuid REFERENCES pat_bens(id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_frota_veiculos_bem          ON frota_veiculos (bem_id) WHERE bem_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_biomonitor_equipamentos_bem ON biomonitor_equipamentos (bem_id) WHERE bem_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_equipamentos_brigada_bem    ON equipamentos_brigada (bem_id) WHERE bem_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_agua_equipamentos_bem       ON agua_equipamentos (bem_id) WHERE bem_id IS NOT NULL;

-- Cadastro de módulo que não é patrimônio (peça de consumo, emprestado de outro órgão): sai da lista do que falta
CREATE TABLE IF NOT EXISTS pat_fora (
  modulo   text NOT NULL CHECK (modulo IN ('frota', 'biomonitor', 'brigadas', 'agua')),
  registro uuid NOT NULL,
  motivo   text NOT NULL CHECK (length(btrim(motivo)) BETWEEN 5 AND 500),
  por      uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  em       timestamptz NOT NULL DEFAULT now(),
  ativo    boolean NOT NULL DEFAULT true,
  PRIMARY KEY (modulo, registro)
);
ALTER TABLE pat_fora ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pat_fora FROM PUBLIC, anon, authenticated;

-- ── Os quatro cadastros vistos do mesmo jeito (só para as funções; ninguém lê direto) ──
CREATE OR REPLACE VIEW pat_registros WITH (security_invoker = true) AS
  SELECT 'frota'::text AS modulo, v.id AS registro, v.bem_id, concat_ws(' ', v.marca, v.modelo) AS nome, 'placa ' || v.placa AS detalhe,
    CASE v.tipo::text WHEN 'onibus' THEN 'Ônibus' WHEN 'caminhao' THEN 'Caminhão' WHEN 'embarcacao' THEN 'Embarcação' WHEN 'outro' THEN 'Veículo' ELSE initcap(v.tipo::text) END AS o_que,
    CASE WHEN NOT v.ativo THEN 'Retirado do cadastro' ELSE CASE v.status::text WHEN 'disponivel' THEN 'Disponível' WHEN 'em_viagem' THEN 'Em viagem' WHEN 'em_manutencao' THEN 'Em manutenção' WHEN 'cedido' THEN 'Cedido' ELSE 'Baixado' END END AS sit,
    CASE WHEN NOT v.ativo OR v.status::text IN ('baixado', 'cedido') THEN 'neutro' WHEN v.status::text = 'em_manutencao' THEN 'alerta' WHEN v.status::text = 'em_viagem' THEN 'info' ELSE 'feito' END AS nivel,
    v.ativo AND v.status::text <> 'baixado' AS vivo, g.nome AS com, g.ate, v.status::text = 'em_viagem' AS na_rua,
    1 AS quantidade, v.marca, v.modelo, v.chassi AS serie, NULL::date AS comprado, NULL::numeric AS valor, 'veiculos'::text AS categoria, v.foto_url AS foto
  FROM frota_veiculos v LEFT JOIN LATERAL (SELECT m.nome, (t.data_retorno_prevista AT TIME ZONE 'America/Rio_Branco')::date AS ate FROM frota_viagens t LEFT JOIN frota_motoristas m ON m.id = t.motorista_id
    WHERE t.veiculo_id = v.id AND t.status::text = 'em_andamento' ORDER BY t.checkout_em DESC NULLS LAST LIMIT 1) g ON true
  UNION ALL
  SELECT 'biomonitor', q.id, q.bem_id, q.descricao, concat_ws(', ', q.codigo, (SELECT g.nome FROM grupos_biomonitor g WHERE g.id = q.grupo_id)), q.descricao,
    CASE q.status::text WHEN 'disponivel' THEN 'Disponível' WHEN 'em_cautela' THEN 'Com monitor' WHEN 'manutencao' THEN 'Em manutenção' ELSE 'Baixado' END,
    CASE q.status::text WHEN 'disponivel' THEN 'feito' WHEN 'em_cautela' THEN 'info' WHEN 'manutencao' THEN 'alerta' ELSE 'neutro' END,
    q.status::text <> 'baixado', k.nome, k.ate, k.id IS NOT NULL,
    1, q.marca, q.modelo, q.numero_serie, q.data_aquisicao, NULL,
    CASE q.categoria::text WHEN 'gps' THEN 'comunicacao' WHEN 'radio_comunicacao' THEN 'comunicacao' WHEN 'camera' THEN 'audio_video' WHEN 'embarcacao' THEN 'veiculos' WHEN 'informatica' THEN 'informatica' WHEN 'mobiliario_campo' THEN 'estruturas'
      WHEN 'equip_medicao' THEN 'maquinas' WHEN 'equip_mergulho' THEN 'maquinas' END, q.foto_url
  FROM biomonitor_equipamentos q LEFT JOIN LATERAL (SELECT c.id, m.nome_completo AS nome, c.data_prevista_devolucao AS ate FROM biomonitor_cautela_itens i JOIN biomonitor_cautelas c ON c.id = i.cautela_id LEFT JOIN monitores_biodiversidade m ON m.id = c.monitor_id
    WHERE i.equipamento_id = q.id AND i.devolvido_em IS NULL AND c.status IN ('aberta', 'parcial') ORDER BY c.assinado_em DESC LIMIT 1) k ON true
  UNION ALL
  SELECT 'brigadas', q.id, q.bem_id, q.descricao, (SELECT b.nome FROM brigadas b WHERE b.id = q.brigada_id), q.descricao,
    CASE q.condicao WHEN 'inoperante' THEN 'Não funciona' ELSE 'Condição: ' || q.condicao END, CASE q.condicao WHEN 'bom' THEN 'feito' WHEN 'ruim' THEN 'alerta' WHEN 'inoperante' THEN 'erro' ELSE 'neutro' END,
    true, NULL, NULL, false, q.quantidade::int, NULL, NULL, q.numero_serie, q.data_aquisicao, q.valor_aquisicao, 'maquinas', NULL
  FROM equipamentos_brigada q
  UNION ALL
  SELECT 'agua', q.id, q.bem_id, q.nome, 'sonda', concat_ws(' ', 'Sonda', nullif(regexp_replace(q.nome, '^sonda\s*', '', 'i'), '')),
    CASE q.status::text WHEN 'ativo' THEN 'Em uso' WHEN 'manutencao' THEN 'Em manutenção' ELSE 'Fora de uso' END, CASE q.status::text WHEN 'ativo' THEN 'feito' WHEN 'manutencao' THEN 'alerta' ELSE 'neutro' END,
    q.status::text <> 'baixado', NULL, NULL, false, 1, q.marca, q.modelo, q.numero_serie, q.data_aquisicao, NULL, 'maquinas', NULL
  FROM agua_equipamentos q;
REVOKE ALL ON pat_registros FROM PUBLIC, anon, authenticated;

-- ── Peças internas ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pat_modulo_tabela(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE p WHEN 'frota' THEN 'frota_veiculos' WHEN 'biomonitor' THEN 'biomonitor_equipamentos' WHEN 'brigadas' THEN 'equipamentos_brigada' WHEN 'agua' THEN 'agua_equipamentos' END
$$;
-- "na Frota", "do Biomonitor", "para as Brigadas"
CREATE OR REPLACE FUNCTION _pat_modulo_nome(p text, p_prep text DEFAULT '') RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT p_prep || CASE p WHEN 'frota' THEN 'a Frota' WHEN 'biomonitor' THEN 'o Biomonitor' WHEN 'brigadas' THEN 'as Brigadas' WHEN 'agua' THEN 'a Qualidade da Água' END
$$;
-- O uso do bem no módulo. registro vazio = separado, mas o módulo ainda não completou o cadastro
CREATE OR REPLACE FUNCTION _pat_uso(p_bem uuid, p_modulo text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('modulo', p_modulo, 'registro', r.registro, 'nome', r.nome, 'detalhe', r.detalhe, 'sit', r.sit, 'nivel', r.nivel, 'com', r.com, 'ate', r.ate)
    FROM (SELECT 1) u LEFT JOIN pat_registros r ON r.bem_id = p_bem WHERE p_modulo IS NOT NULL
$$;
-- O bem está fora agora? A frase diz com quem e o que registrar antes de receber de volta.
CREATE OR REPLACE FUNCTION _pat_na_rua(p_bem uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE modulo WHEN 'frota' THEN 'está em viagem. Registre a chegada na Frota antes de receber de volta.'
    ELSE 'está com ' || coalesce(com, 'um monitor') || ', pela retirada no aplicativo. Registre a devolução no Biomonitor antes de receber de volta.' END FROM pat_registros WHERE bem_id = p_bem AND na_rua
$$;
-- O que aconteceu com o bem no módulo, do mais novo para o mais antigo
CREATE OR REPLACE FUNCTION _pat_movimentos(p_bem uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH r AS (SELECT modulo, registro FROM pat_registros WHERE bem_id = p_bem), m AS (
    SELECT i.entregue_em AS em, coalesce(p.nome_completo, 'Um monitor') || ' retirou pelo aplicativo' || CASE WHEN i.devolvido_em IS NULL THEN ', ainda não devolveu' ELSE ', devolveu em ' || to_char(i.devolvido_em AT TIME ZONE 'America/Rio_Branco', 'DD/MM/YYYY') END AS texto
      FROM r JOIN biomonitor_cautela_itens i ON r.modulo = 'biomonitor' AND i.equipamento_id = r.registro JOIN biomonitor_cautelas c ON c.id = i.cautela_id LEFT JOIN monitores_biodiversidade p ON p.id = c.monitor_id
    UNION ALL
    SELECT o.criado_em, coalesce(p.nome_completo, 'Um monitor') || ' avisou um problema: ' || left(o.descricao, 160) || CASE WHEN o.status::text = 'resolvida' THEN ' (resolvido)' ELSE '' END
      FROM r JOIN biomonitor_equipamento_ocorrencias o ON r.modulo = 'biomonitor' AND o.equipamento_id = r.registro LEFT JOIN monitores_biodiversidade p ON p.id = o.monitor_id
    UNION ALL
    SELECT max(t.checkin_em), count(*) || CASE count(*) WHEN 1 THEN ' viagem feita' ELSE ' viagens feitas' END FROM r JOIN frota_viagens t ON r.modulo = 'frota' AND t.veiculo_id = r.registro AND t.status::text = 'concluida' HAVING count(*) > 0
    UNION ALL
    SELECT max(a.data_coleta)::timestamp AT TIME ZONE 'America/Rio_Branco', 'Usada em ' || count(*) || CASE count(*) WHEN 1 THEN ' coleta' ELSE ' coletas' END FROM r JOIN agua_coletas a ON r.modulo = 'agua' AND a.equipamento_id = r.registro AND a.excluido_em IS NULL HAVING count(*) > 0)
  SELECT coalesce(jsonb_agg(jsonb_build_object('em', em, 'texto', texto) ORDER BY em DESC), '[]') FROM (SELECT * FROM m ORDER BY em DESC LIMIT 12) z
$$;
-- O que os módulos têm e o Patrimônio ainda não. `fora` = alguém já disse que não é patrimônio, e por quê
CREATE OR REPLACE FUNCTION _pat_avulsos() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('modulo', r.modulo, 'registro', r.registro, 'nome', r.nome, 'detalhe', r.detalhe, 'o_que', r.o_que, 'sit', r.sit, 'quantidade', r.quantidade, 'marca', r.marca, 'modelo', r.modelo, 'serie', r.serie,
      'comprado', r.comprado, 'valor', r.valor, 'categoria', r.categoria, 'foto', r.foto, 'fora', f.motivo) ORDER BY r.modulo, r.nome, r.detalhe), '[]')
    FROM pat_registros r LEFT JOIN pat_fora f ON f.modulo = r.modulo AND f.registro = r.registro AND f.ativo WHERE r.bem_id IS NULL AND r.vivo
$$;

-- ── O cadastro do módulo segue o bem ────────────────────────
-- Antes de gravar: só entra bem separado para aquele módulo, e o que é do bem vem do bem.
CREATE OR REPLACE FUNCTION _pat_registro_antes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m text := TG_ARGV[0]; b pat_bens; c jsonb;
BEGIN
  IF NEW.bem_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO b FROM pat_bens WHERE id = NEW.bem_id;
  IF TG_OP = 'INSERT' OR NEW.bem_id IS DISTINCT FROM OLD.bem_id THEN
    IF b.id IS NULL OR b.situacao = 'anulado' OR b.modulo IS DISTINCT FROM m THEN RAISE EXCEPTION 'patrimonio: Este bem não foi separado %.', _pat_modulo_nome(m, 'para '); END IF;
  END IF;
  c := jsonb_strip_nulls(jsonb_build_object('marca', b.marca, 'modelo', b.modelo) || CASE m WHEN 'frota' THEN jsonb_build_object('chassi', b.serie)
    WHEN 'biomonitor' THEN jsonb_build_object('numero_serie', b.serie, 'data_aquisicao', b.adquirido_em, 'plaqueta', b.codigo) ELSE jsonb_build_object('numero_serie', b.serie, 'data_aquisicao', b.adquirido_em) END);
  -- brigada: uma linha por bem, e o valor da compra fica só no Patrimônio
  IF m = 'brigadas' THEN c := c || '{"quantidade": 1, "valor_aquisicao": null}'; END IF;
  RETURN jsonb_populate_record(NEW, c);
END $$;
-- Depois: a ficha do bem conta quando ele entrou e quando saiu do módulo
CREATE OR REPLACE FUNCTION _pat_registro_depois() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m text := TG_ARGV[0]; v_antes uuid; v_depois uuid;
BEGIN
  IF TG_OP <> 'INSERT' THEN v_antes := OLD.bem_id; END IF;
  IF TG_OP <> 'DELETE' THEN v_depois := NEW.bem_id; END IF;
  IF v_antes IS NOT DISTINCT FROM v_depois THEN RETURN NULL; END IF;
  IF v_antes IS NOT NULL THEN PERFORM _pat_evento(v_antes, CASE TG_OP WHEN 'DELETE' THEN 'apagou o cadastro deste bem ' ELSE 'desligou o bem do cadastro ' END || _pat_modulo_nome(m, 'd'), current_setting('pat.motivo', true)); END IF;
  IF v_depois IS NOT NULL THEN PERFORM _pat_evento(v_depois, 'pôs o bem em uso ' || _pat_modulo_nome(m, 'n') || coalesce(': ' || (SELECT concat_ws(', ', nome, detalhe) FROM pat_registros WHERE modulo = m AND registro = NEW.id), '')); END IF;
  RETURN NULL;
END $$;
-- Corrigiu marca, modelo, série ou data na ficha do bem: o módulo acompanha
CREATE OR REPLACE FUNCTION _pat_bem_depois() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.modulo IS NOT NULL AND (NEW.marca, NEW.modelo, NEW.serie, NEW.adquirido_em) IS DISTINCT FROM (OLD.marca, OLD.modelo, OLD.serie, OLD.adquirido_em) THEN
    EXECUTE format('UPDATE %I SET bem_id = bem_id WHERE bem_id = $1', _pat_modulo_tabela(NEW.modulo)) USING NEW.id;
  END IF;
  RETURN NULL;
END $$;
DO $$ DECLARE m text; BEGIN
  FOREACH m IN ARRAY ARRAY['frota', 'biomonitor', 'brigadas', 'agua'] LOOP
    EXECUTE format('CREATE OR REPLACE TRIGGER trg_pat_antes BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION _pat_registro_antes(%L)', _pat_modulo_tabela(m), m);
    EXECUTE format('CREATE OR REPLACE TRIGGER trg_pat_depois AFTER INSERT OR DELETE OR UPDATE OF bem_id ON %I FOR EACH ROW EXECUTE FUNCTION _pat_registro_depois(%L)', _pat_modulo_tabela(m), m);
  END LOOP;
  CREATE OR REPLACE TRIGGER trg_pat_bem_depois AFTER UPDATE ON pat_bens FOR EACH ROW EXECUTE FUNCTION _pat_bem_depois();
END $$;

-- ── O que o gestor do patrimônio faz ────────────────────────
-- Separa bens para um módulo (vazio = tira). Quem cuida do módulo completa o cadastro lá.
CREATE OR REPLACE FUNCTION pat_bem_destinar(p_bens uuid[], p_modulo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); m text := nullif(p_modulo, ''); x uuid; b pat_bens;
BEGIN
  IF m IS NOT NULL AND _pat_modulo_tabela(m) IS NULL THEN RAISE EXCEPTION 'patrimonio: Escolha o módulo.'; END IF;
  IF coalesce(cardinality(p_bens), 0) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'patrimonio: Escolha de 1 a 300 bens.'; END IF;
  FOR x IN SELECT DISTINCT q FROM unnest(p_bens) q ORDER BY 1 LOOP
    b := _pat_exigir(x, e);
    CONTINUE WHEN b.modulo IS NOT DISTINCT FROM m;
    IF EXISTS (SELECT 1 FROM pat_registros WHERE bem_id = b.id) THEN RAISE EXCEPTION 'patrimonio: % já é usado %. Desligue de lá antes.', b.codigo, _pat_modulo_nome(b.modulo, 'n'); END IF;
    IF m = 'frota' AND b.categoria <> 'veiculos' THEN RAISE EXCEPTION 'patrimonio: Só veículo ou embarcação vai para a Frota. Confira a categoria de %.', b.codigo; END IF;
    UPDATE pat_bens SET modulo = m, versao = versao + 1, atualizado_em = now() WHERE id = b.id;
    PERFORM _pat_evento(b.id, CASE WHEN m IS NULL THEN 'tirou o bem ' || _pat_modulo_nome(b.modulo, 'd') ELSE 'separou o bem ' || _pat_modulo_nome(m, 'para ') END);
  END LOOP;
END $$;
-- Este cadastro do módulo não é patrimônio. Motivo vazio = volta para a lista.
CREATE OR REPLACE FUNCTION pat_modulo_fora(p_modulo text, p_registro uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true);
BEGIN
  IF _pat_txt(p_motivo) IS NULL THEN UPDATE pat_fora SET ativo = false, por = e.eu, em = now() WHERE modulo = p_modulo AND registro = p_registro; RETURN; END IF;
  IF length(_pat_txt(p_motivo)) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga por que não é patrimônio.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pat_registros WHERE modulo = p_modulo AND registro = p_registro AND bem_id IS NULL) THEN RAISE EXCEPTION 'patrimonio: Este cadastro já tem ficha ou não existe mais.'; END IF;
  INSERT INTO pat_fora (modulo, registro, motivo, por) VALUES (p_modulo, p_registro, left(_pat_txt(p_motivo), 500), e.eu)
  ON CONFLICT (modulo, registro) DO UPDATE SET motivo = EXCLUDED.motivo, por = EXCLUDED.por, em = now(), ativo = true;
END $$;

-- ── O que os dois lados fazem ───────────────────────────────
-- Quem edita o módulo liga o que foi separado para ele; o gestor do patrimônio liga qualquer um.
CREATE OR REPLACE FUNCTION _pat_modulo_exigir(e pat_escopo, p_modulo text) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t text := _pat_modulo_tabela(p_modulo);
BEGIN
  IF t IS NULL THEN RAISE EXCEPTION 'patrimonio: Escolha o módulo.'; END IF;
  IF NOT e.gere AND nivel_efetivo(e.eu, p_modulo)::text IS DISTINCT FROM 'editar' THEN RAISE EXCEPTION 'patrimonio: Só quem cuida %, ou o gestor do patrimônio, faz isto.', _pat_modulo_nome(p_modulo, 'd') USING ERRCODE = '42501'; END IF;
  RETURN t;
END $$;
-- Um cadastro que já existia no módulo passa a apontar para o bem. Linha de brigada com 5 unidades recebe 5 bens e vira 5 linhas.
CREATE OR REPLACE FUNCTION pat_modulo_ligar(p_modulo text, p_registro uuid, p_bens uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); t text := _pat_modulo_exigir(e, p_modulo); r pat_registros; b pat_bens; x uuid; i int := 0; v_bens uuid[] := ARRAY(SELECT DISTINCT q FROM unnest(p_bens) q);
BEGIN
  EXECUTE format('SELECT 1 FROM %I WHERE id = $1 FOR UPDATE', t) USING p_registro;
  SELECT * INTO r FROM pat_registros WHERE modulo = p_modulo AND registro = p_registro;
  IF NOT FOUND THEN RAISE EXCEPTION 'patrimonio: Este cadastro não existe mais.'; END IF;
  IF r.bem_id IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: Este cadastro já tem ficha no Patrimônio.'; END IF;
  IF coalesce(cardinality(v_bens), 0) <> r.quantidade THEN
    IF r.quantidade = 1 THEN RAISE EXCEPTION 'patrimonio: Escolha um bem.'; END IF;
    RAISE EXCEPTION 'patrimonio: Este cadastro tem % unidades, e cada uma precisa da própria ficha.', r.quantidade;
  END IF;
  FOR x IN SELECT id FROM pat_bens WHERE id = ANY (v_bens) ORDER BY codigo LOOP
    SELECT * INTO b FROM pat_bens WHERE id = x FOR UPDATE;
    IF b.situacao = 'anulado' OR (NOT e.gere AND b.modulo IS DISTINCT FROM p_modulo) THEN RAISE EXCEPTION 'patrimonio: Este bem não foi separado %.', _pat_modulo_nome(p_modulo, 'para '); END IF;
    IF EXISTS (SELECT 1 FROM pat_registros WHERE bem_id = b.id) THEN RAISE EXCEPTION 'patrimonio: % já é usado %.', b.codigo, _pat_modulo_nome(b.modulo, 'n'); END IF;
    IF b.modulo IS DISTINCT FROM p_modulo THEN UPDATE pat_bens SET modulo = p_modulo, atualizado_em = now() WHERE id = b.id; END IF;
    i := i + 1;
    IF i = 1 THEN EXECUTE format('UPDATE %I SET bem_id = $1 WHERE id = $2', t) USING b.id, p_registro;
    ELSE INSERT INTO equipamentos_brigada (brigada_id, descricao, condicao, observacoes, bem_id) SELECT brigada_id, descricao, condicao, observacoes, b.id FROM equipamentos_brigada WHERE id = p_registro; END IF;
  END LOOP;
  IF i <> r.quantidade THEN RAISE EXCEPTION 'patrimonio: Bem não encontrado.'; END IF;
  UPDATE pat_fora SET ativo = false, em = now() WHERE modulo = p_modulo AND registro = p_registro AND ativo;
END $$;
-- Ligou o bem errado: o cadastro do módulo fica, o bem volta a esperar
CREATE OR REPLACE FUNCTION pat_modulo_desligar(p_modulo text, p_registro uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); t text := _pat_modulo_exigir(e, p_modulo); v_bem uuid;
BEGIN
  IF length(coalesce(_pat_txt(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga por que está desligando.'; END IF;
  SELECT bem_id INTO v_bem FROM pat_registros WHERE modulo = p_modulo AND registro = p_registro;
  IF v_bem IS NULL THEN RAISE EXCEPTION 'patrimonio: Este cadastro não está ligado a um bem.'; END IF;
  PERFORM set_config('pat.motivo', left(_pat_txt(p_motivo), 500), true);
  EXECUTE format('UPDATE %I SET bem_id = NULL%s WHERE id = $1', t, CASE p_modulo WHEN 'biomonitor' THEN ', plaqueta = NULL' ELSE '' END) USING p_registro;
  PERFORM set_config('pat.motivo', '', true);
END $$;

-- O que a tela do módulo mostra: a ficha de cada cadastro dela e o que chegou e ainda não foi completado. Sem valor nem nota.
CREATE OR REPLACE FUNCTION pat_modulo(p_modulo text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); n text := nivel_efetivo(e.eu, p_modulo)::text;
BEGIN
  IF _pat_modulo_tabela(p_modulo) IS NULL OR NOT (e.gere OR n IN ('visualizar', 'editar')) THEN RAISE EXCEPTION 'patrimonio: Seu acesso não inclui este módulo.' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object('gere', e.gere, 'edita', n = 'editar',
    'ligados', (SELECT coalesce(jsonb_object_agg(r.registro, jsonb_build_object('id', b.id, 'codigo', b.codigo, 'situacao', b.situacao, 'setor', (SELECT sigla FROM unidades_organizacionais WHERE id = b.setor_id),
        'responsavel', CASE WHEN b.responsavel_id IS NOT NULL THEN _pat_nome(b.responsavel_id) END, 've', _pat_papel(b, e) IS NOT NULL)), '{}') FROM pat_registros r JOIN pat_bens b ON b.id = r.bem_id WHERE r.modulo = p_modulo),
    'espera', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'codigo', b.codigo, 'descricao', b.descricao, 'marca', b.marca, 'modelo', b.modelo, 'serie', b.serie, 'adquirido_em', b.adquirido_em, 'categoria', b.categoria, 'entrada', b.entrada_id) ORDER BY b.codigo), '[]')
        FROM pat_bens b WHERE b.modulo = p_modulo AND b.situacao <> 'anulado' AND NOT EXISTS (SELECT 1 FROM pat_registros r WHERE r.bem_id = b.id)));
END $$;

-- ── As funções da 463 que passam a saber dos módulos ────────
CREATE OR REPLACE FUNCTION pg_temp.trocar(f regprocedure, de text, para text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE d text := pg_get_functiondef(f); n int;
BEGIN
  IF position(para IN d) > 0 THEN RETURN; END IF;
  n := (length(d) - length(replace(d, de, ''))) / length(de);
  IF n <> 1 THEN RAISE EXCEPTION '467: % não é a que esta migration conhece (trecho achado % vezes)', f, n; END IF;
  EXECUTE replace(d, de, para);
END $$;
SELECT pg_temp.trocar('_pat_linha(pat_bens, text)', $a$'pedido', b.pedido,$a$, $a$'pedido', b.pedido, 'uso', _pat_uso(b.id, b.modulo),$a$);
SELECT pg_temp.trocar('pat_bem(uuid)', $a$'versao', b.versao,$a$, $a$'versao', b.versao, 'movimentos', CASE WHEN v_papel = 'setor' THEN '[]' ELSE _pat_movimentos(b.id) END,$a$);
SELECT pg_temp.trocar('pat_dados()', $a$'tem_setor', cardinality(e.setores) > 0),$a$,
  $a$'tem_setor', cardinality(e.setores) > 0, 'modulos', (SELECT jsonb_object_agg(k, nivel_efetivo(e.eu, k)) FROM unnest(ARRAY['frota', 'biomonitor', 'brigadas', 'agua']) k)),
    'avulsos', CASE WHEN e.gere THEN _pat_avulsos() ELSE '[]' END,$a$);
SELECT pg_temp.trocar('pat_bem_anular(uuid, text)', $a$  UPDATE pat_vinculos SET ate$a$,
  $a$  IF EXISTS (SELECT 1 FROM pat_registros WHERE bem_id = b.id) THEN RAISE EXCEPTION 'patrimonio: O bem é usado %. Desligue de lá antes.', _pat_modulo_nome(b.modulo, 'n'); END IF;
  UPDATE pat_vinculos SET ate$a$);
SELECT pg_temp.trocar('pat_devolver(jsonb)', $a$    IF v_pessoa <> b.responsavel_id$a$,
  $a$    IF _pat_na_rua(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % %', b.codigo, _pat_na_rua(b.id); END IF;
    IF v_pessoa <> b.responsavel_id$a$);
-- Entrada: veículo já nasce separado para a Frota; linha que veio de um cadastro de módulo já sai ligada a ele, na mesma gravação
SELECT pg_temp.trocar('pat_entrada(jsonb)', $a$v_pronta jsonb := '[]';$a$, $a$v_pronta jsonb := '[]'; v_ids uuid[];$a$);
SELECT pg_temp.trocar('pat_entrada(jsonb)', $a$    FOR k IN 1..v_n LOOP$a$, $a$    v_ids := '{}';
    FOR k IN 1..v_n LOOP$a$);
SELECT pg_temp.trocar('pat_entrada(jsonb)', $a$RETURNING id INTO v_bem;$a$, $a$RETURNING id INTO v_bem; v_ids := v_ids || v_bem;$a$);
SELECT pg_temp.trocar('pat_entrada(jsonb)', $a$    END LOOP;
  END LOOP;
  RETURN$a$, $a$    END LOOP;
    IF l->'registro'->>'id' IS NOT NULL THEN PERFORM pat_modulo_ligar(l->'registro'->>'modulo', (l->'registro'->>'id')::uuid, v_ids);
    ELSIF c.codigo = 'veiculos' THEN UPDATE pat_bens SET modulo = 'frota' WHERE id = ANY (v_ids); END IF;
  END LOOP;
  RETURN$a$);

-- ── Quem executa o quê (mesma regra da 463) ─────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pat\_%' OR proname LIKE 'pat\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pat\_%' AND proname <> 'pat_lembretes' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ── LGPD: a ficha do bem passa a mostrar quem retirou no aplicativo ──
UPDATE lgpd_tratamentos SET tabelas = tabelas || ARRAY['pat_fora'], categorias_titulares = categorias_titulares || ARRAY['monitores e motoristas que retiram o bem no dia a dia'],
  categorias_dados = categorias_dados || ARRAY['quem retirou e devolveu o equipamento no aplicativo, e o problema que avisou'],
  observacoes = observacoes || ' Migration 467: a ficha do bem lê as retiradas do Biomonitor e a viagem em andamento da Frota; nada é copiado.'
WHERE codigo = 'TRAT-031' AND NOT 'pat_fora' = ANY (tabelas);
