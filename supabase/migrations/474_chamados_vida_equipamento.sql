-- 474 — Chamados de TI, etapa 4: conserto, garantia, dados apagados e equipamento novo. Depende da 470 (Patrimônio) e da 472.
-- Decisões do dono (29/12/2026): a TI registra a saída e a volta do conserto dos equipamentos de informática, e o gestor do patrimônio é avisado; computador só tem baixa
-- depois que a TI confirma que os dados foram apagados, menos em furto e sumiço.
--
--   • Um conserto, um registro: pat_consertos para o que está no Patrimônio, ti_consertos para o que só a TI tem. _ch_conserto lê os dois.
--     Mandou pela TI, aparece lá; mandou por lá, o chamado para sozinho. A volta, idem.
--   • Os dados apagados valem até alguém receber o bem de novo (_ch_dados é a única conta disso).
--   • Equipamento novo: a TI escolhe qual entregar. O que está no Patrimônio muda de mãos pelo termo de lá; o que só a TI tem muda na hora.

CREATE OR REPLACE FUNCTION pg_temp.trocar(f regprocedure, de text, para text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE d text := pg_get_functiondef(f); n int;
BEGIN
  IF position(para IN d) > 0 THEN RETURN; END IF;
  n := (length(d) - length(replace(d, de, ''))) / length(de);
  IF n <> 1 THEN RAISE EXCEPTION '474: % não é a que esta migration conhece (trecho achado % vezes): %', f, n, left(de, 80); END IF;
  EXECUTE replace(d, de, para);
END $$;

-- ── Tabelas ─────────────────────────────────────────────────
ALTER TABLE pat_consertos ADD COLUMN IF NOT EXISTS chamado_id uuid REFERENCES chamados(id);
CREATE INDEX IF NOT EXISTS idx_pat_consertos_chamado ON pat_consertos (chamado_id) WHERE chamado_id IS NOT NULL;
COMMENT ON COLUMN pat_consertos.chamado_id IS 'Chamado de TI que espera este conserto: volta a andar quando o bem volta.';

CREATE TABLE IF NOT EXISTS ti_consertos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipamento_id uuid NOT NULL REFERENCES ti_equipamentos(id),
  chamado_id     uuid REFERENCES chamados(id),
  oficina        text NOT NULL CHECK (length(btrim(oficina)) BETWEEN 3 AND 120),
  servico        text NOT NULL CHECK (length(btrim(servico)) BETWEEN 5 AND 500),
  saiu_em        date NOT NULL,
  previsto_para  date NOT NULL,
  voltou_em      date,
  resultado      text CHECK (resultado IN ('consertado', 'sem_conserto')),
  custo          numeric(14,2) CHECK (custo >= 0),
  texto          text CHECK (length(texto) <= 500),
  criado_por     uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  fechado_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  CHECK ((voltou_em IS NULL) = (resultado IS NULL)), CHECK (previsto_para >= saiu_em), CHECK (voltou_em >= saiu_em)
);
COMMENT ON TABLE ti_consertos IS 'Conserto de equipamento que só está no cadastro da TI. O do Patrimônio fica em pat_consertos, com as mesmas colunas; quando o equipamento entra lá, os daqui vão junto.';
CREATE UNIQUE INDEX IF NOT EXISTS uq_ti_conserto_aberto ON ti_consertos (equipamento_id) WHERE voltou_em IS NULL;
CREATE INDEX IF NOT EXISTS idx_ti_consertos_chamado ON ti_consertos (chamado_id);

ALTER TABLE ti_equipamentos ADD COLUMN IF NOT EXISTS garantia_ate date, ADD COLUMN IF NOT EXISTS garantia_avisada date,
  ADD COLUMN IF NOT EXISTS dados_em timestamptz, ADD COLUMN IF NOT EXISTS dados_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dados_como text CHECK (dados_como IN ('apagado', 'disco', 'sem_dados')), ADD COLUMN IF NOT EXISTS dados_texto text CHECK (length(dados_texto) <= 300);
COMMENT ON COLUMN ti_equipamentos.garantia_avisada IS 'Fim de garantia que já foi avisado no sino. Data nova avisa de novo.';
COMMENT ON COLUMN ti_equipamentos.dados_em IS 'Quando a TI confirmou que não há mais dados gravados. Deixa de valer se alguém receber o equipamento depois (_ch_dados).';
ALTER TABLE chamado_bens ADD COLUMN IF NOT EXISTS entrega boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN chamado_bens.entrega IS 'É o equipamento que a TI escolheu para entregar a quem pediu.';
ALTER TABLE chamados ADD COLUMN IF NOT EXISTS para text CHECK (para IN ('dados'));
COMMENT ON COLUMN chamados.para IS 'dados = aberto pelo gestor do patrimônio para a TI apagar os dados antes da baixa. Encerra sozinho quando a TI confirma.';

DO $$ BEGIN
  ALTER TABLE ti_consertos ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON ti_consertos FROM PUBLIC, anon, authenticated;
  CREATE OR REPLACE TRIGGER trg_trilha_ti_consertos AFTER INSERT OR UPDATE ON ti_consertos FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
END $$;

-- ── Ler o equipamento ───────────────────────────────────────
-- As que rodam uma vez por linha de lista são plpgsql de propósito: guardam o plano entre as chamadas (com mil bens, a lista do Patrimônio triplicava de tempo).
-- O conserto em aberto, esteja ele no Patrimônio ou só na TI
CREATE OR REPLACE FUNCTION _ch_conserto(p_equip uuid, p_bem uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb;
BEGIN
  IF p_bem IS NOT NULL THEN SELECT jsonb_build_object('id', s.id, 'chamado_id', s.chamado_id, 'oficina', s.oficina, 'servico', s.servico, 'saiu_em', s.saiu_em, 'previsto_para', s.previsto_para) INTO r FROM pat_consertos s WHERE s.bem_id = p_bem AND s.voltou_em IS NULL; END IF;
  IF r IS NULL THEN SELECT jsonb_build_object('id', s.id, 'chamado_id', s.chamado_id, 'oficina', s.oficina, 'servico', s.servico, 'saiu_em', s.saiu_em, 'previsto_para', s.previsto_para) INTO r FROM ti_consertos s WHERE s.equipamento_id = p_equip AND s.voltou_em IS NULL; END IF;
  RETURN r;
END $$;
-- estado: com ficha no Patrimônio, quem diz é ele (conserto, livre, com alguém); a TI só marca "fora de uso"
CREATE OR REPLACE FUNCTION _ch_equip(e ti_equipamentos) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', e.id, 'bem_id', b.id, 'codigo', b.codigo, 'qr', e.qr, 'tipo', e.tipo, 'descricao', coalesce(b.descricao, e.descricao), 'marca', CASE WHEN b.id IS NULL THEN e.marca ELSE coalesce(b.marca, e.marca) END,
    'modelo', coalesce(b.modelo, e.modelo), 'serie', coalesce(b.serie, e.serie), 'tombamento', coalesce(b.tombamento, e.tombamento),
    'estado', CASE WHEN s.j IS NOT NULL THEN 'conserto' WHEN b.id IS NULL OR e.estado = 'fora' THEN e.estado WHEN b.situacao IN ('sem_destino', 'guardado') THEN 'reserva' ELSE 'em_uso' END,
    'setor_id', coalesce(b.setor_id, e.setor_id), 'setor', _ch_sigla(coalesce(b.setor_id, e.setor_id)), 'local', coalesce((SELECT nome FROM pat_locais WHERE id = b.local_id), e.local),
    'pessoa_id', coalesce(b.responsavel_id, e.pessoa_id), 'pessoa', coalesce((SELECT nome_completo FROM usuarios WHERE id = coalesce(b.responsavel_id, e.pessoa_id)), e.pessoa_nome),
    'garantia_ate', CASE WHEN b.id IS NULL THEN e.garantia_ate ELSE b.garantia_ate END, 'conserto', s.j)
    FROM (SELECT 1) z LEFT JOIN pat_bens b ON b.id = e.bem_id CROSS JOIN LATERAL (SELECT _ch_conserto(e.id, e.bem_id) AS j) s
$$;
-- Vai em toda lista de chamados: lê só o que mostra
CREATE OR REPLACE FUNCTION _ch_equip_curto(e ti_equipamentos) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', e.id, 'tipo', e.tipo, 'descricao', coalesce(b.descricao, e.descricao), 'marca', CASE WHEN b.id IS NULL THEN e.marca ELSE coalesce(b.marca, e.marca) END, 'modelo', coalesce(b.modelo, e.modelo), 'tombamento', coalesce(b.tombamento, e.tombamento), 'codigo', b.codigo)
    FROM (SELECT 1) z LEFT JOIN pat_bens b ON b.id = e.bem_id
$$;
CREATE OR REPLACE FUNCTION _ch_equip_nome(e ti_equipamentos) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (x->>'descricao') || coalesce(' (' || coalesce(x->>'tombamento', x->>'codigo') || ')', '') FROM (SELECT _ch_equip_curto(e) AS x) z
$$;

-- Que equipamento guarda dados de alguém. "Outro" de informática entra: pode ser um disco, ou um computador que o nome não deixou reconhecer.
CREATE OR REPLACE FUNCTION _ch_guarda(p_tipo text, p_categoria text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT p_tipo IN ('computador', 'notebook', 'servidor', 'celular') OR (p_tipo = 'outro' AND coalesce(p_categoria = 'informatica', false))
$$;
-- A única conta sobre os dados gravados. A confirmação cai se alguém aceitou um termo do bem depois dela.
CREATE OR REPLACE FUNCTION _ch_dados(e ti_equipamentos) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT _ch_guarda(e.tipo, (SELECT categoria FROM pat_bens WHERE id = e.bem_id)) THEN RETURN '{"guarda": false, "falta": false}'; END IF;
  IF e.dados_em IS NULL OR EXISTS (SELECT 1 FROM pat_termo_itens i JOIN pat_termos t ON t.id = i.termo_id WHERE i.bem_id = e.bem_id AND t.situacao IN ('aceito', 'encerrado') AND t.decidido_em > e.dados_em) THEN RETURN '{"guarda": true, "falta": true}'; END IF;
  RETURN jsonb_build_object('guarda', true, 'falta', false, 'em', e.dados_em, 'por', _ch_nome(e.dados_por), 'como', e.dados_como, 'texto', e.dados_texto);
END $$;
-- O mesmo, visto do bem: vale também para o que a TI ainda não abriu
CREATE OR REPLACE FUNCTION _ch_dados_do_bem(b pat_bens) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE q ti_equipamentos; r jsonb;
BEGIN
  SELECT * INTO q FROM ti_equipamentos WHERE bem_id = b.id;
  IF NOT FOUND THEN RETURN CASE WHEN b.categoria IN ('informatica', 'comunicacao') AND _ch_guarda(_ch_tipo(b.descricao), b.categoria) THEN '{"guarda": true, "falta": true, "chamado": null}'::jsonb END; END IF;
  r := _ch_dados(q);
  IF NOT (r->>'guarda')::boolean THEN RETURN NULL; END IF;
  RETURN r || jsonb_build_object('chamado', CASE WHEN (r->>'falta')::boolean THEN (SELECT jsonb_build_object('id', c.id, 'codigo', _ch_codigo(c.numero)) FROM chamado_bens y JOIN chamados c ON c.id = y.chamado_id
    WHERE y.equipamento_id = q.id AND y.ativo AND c.para = 'dados' AND c.situacao IN ('recebido', 'analise', 'atendimento') ORDER BY c.numero DESC LIMIT 1) END);
END $$;

-- Livre para entregar a alguém: guardado, sem nada em curso, sem estar separado em outro pedido e sem espera de baixa
CREATE OR REPLACE FUNCTION _ch_livre(e ti_equipamentos) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF e.estado = 'fora' OR (e.bem_id IS NULL AND e.estado <> 'reserva') OR (e.bem_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pat_bens b WHERE b.id = e.bem_id AND b.situacao IN ('sem_destino', 'guardado') AND b.modulo IS NULL)) THEN RETURN false; END IF;
  RETURN _ch_equip_vale(e) AND _ch_conserto(e.id, e.bem_id) IS NULL AND (e.bem_id IS NULL OR _pat_preso(e.bem_id) IS NULL)
    AND NOT EXISTS (SELECT 1 FROM chamado_bens x JOIN chamados c ON c.id = x.chamado_id WHERE x.equipamento_id = e.id AND x.ativo AND (x.entrega OR c.para = 'dados') AND c.situacao IN ('recebido', 'analise', 'atendimento'));
END $$;
-- Em que pé está a entrega: gestor (falta mandar o termo) | termo (falta aceitar) | recusado | entregue
CREATE OR REPLACE FUNCTION _ch_entrega(c chamados, e ti_equipamentos, p_desde timestamptz) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN e.bem_id IS NULL OR b.responsavel_id = c.solicitante_id THEN '{"fase": "entregue"}'::jsonb
    WHEN t.situacao = 'aguardando' THEN jsonb_build_object('fase', 'termo', 'desde', t.criado_em) WHEN t.situacao = 'recusado' THEN jsonb_build_object('fase', 'recusado', 'motivo', t.motivo) ELSE '{"fase": "gestor"}'::jsonb END
    FROM (SELECT 1) z LEFT JOIN pat_bens b ON b.id = e.bem_id LEFT JOIN LATERAL (SELECT y.situacao, y.criado_em, y.motivo FROM pat_termos y JOIN pat_termo_itens i ON i.termo_id = y.id WHERE i.bem_id = e.bem_id AND y.pessoa_id = c.solicitante_id AND y.criado_em >= p_desde AND y.situacao <> 'cancelado' ORDER BY y.numero DESC LIMIT 1) t ON true
$$;
-- O bem que a TI separou para alguém, visto pelo gestor do patrimônio: o termo já abre com o nome
CREATE OR REPLACE FUNCTION _ch_separado(b pat_bens) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF b.situacao NOT IN ('sem_destino', 'guardado') THEN RETURN NULL; END IF;
  RETURN (SELECT jsonb_build_object('pessoa_id', c.solicitante_id, 'pessoa', _ch_nome(c.solicitante_id), 'chamado', _ch_codigo(c.numero)) FROM ti_equipamentos q JOIN chamado_bens x ON x.equipamento_id = q.id AND x.ativo AND x.entrega JOIN chamados c ON c.id = x.chamado_id
    WHERE q.bem_id = b.id AND c.situacao IN ('analise', 'atendimento') ORDER BY c.numero DESC LIMIT 1);
END $$;
-- Os equipamentos do chamado: quem pediu vê em que pé está a entrega; quem atende vê também garantia, conserto e dados
CREATE OR REPLACE FUNCTION _ch_equips(c chamados, p_ti boolean) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(_ch_equip_curto(q) || CASE WHEN x.entrega THEN jsonb_build_object('entrega', _ch_entrega(c, q, x.criado_em), 'bem_id', q.bem_id) ELSE '{}' END
      || CASE WHEN p_ti THEN jsonb_build_object('garantia_ate', y.j->'garantia_ate', 'conserto', y.j->'conserto', 'no_patrimonio', q.bem_id IS NOT NULL, 'dados', _ch_dados(q)) ELSE '{}' END ORDER BY x.criado_em), '[]')
    FROM chamado_bens x JOIN ti_equipamentos q ON q.id = x.equipamento_id CROSS JOIN LATERAL (SELECT CASE WHEN p_ti THEN _ch_equip(q) END AS j) y WHERE x.chamado_id = c.id AND x.ativo
$$;

SELECT pg_temp.trocar('chamado_detalhe(uuid)', $a$'aprovar', _ch_aprova(c, e)));$a$, $a$'aprovar', _ch_aprova(c, e), 'entregar', e.ti AND v_tem AND c.categoria = 'novo' AND c.solicitante_id IS NOT NULL),
    'equipamentos', _ch_equips(c, e.ti)) || CASE WHEN e.ti THEN jsonb_build_object('para', c.para, 'gere_bens', nivel_efetivo(e.eu, 'patrimonio') = 'editar',
      'oficinas', (SELECT coalesce(jsonb_agg(DISTINCT z.oficina), '[]') FROM (SELECT oficina FROM pat_consertos UNION SELECT oficina FROM ti_consertos) z)) ELSE '{}' END;$a$);
SELECT pg_temp.trocar('chamado_equipamentos()', $a$'chamados', coalesce(n.todos, 0))$a$, $a$'chamados', coalesce(n.todos, 0), 'livre', _ch_livre(q))$a$);
SELECT pg_temp.trocar('chamado_equipamento(uuid)', $a$'versao', q.versao, 'criado_em', q.criado_em,$a$, $a$'versao', q.versao, 'criado_em', q.criado_em, 'estado_ti', q.estado, 'dados', _ch_dados(q), 'dados_com', _ch_dados_com(q),
    -- o custo do que está no Patrimônio só se lê lá
    'consertos', (SELECT coalesce(jsonb_agg(jsonb_build_object('oficina', z.oficina, 'servico', z.servico, 'saiu_em', z.saiu_em, 'previsto_para', z.previsto_para, 'voltou_em', z.voltou_em, 'resultado', z.resultado, 'custo', z.custo, 'texto', z.texto) ORDER BY z.saiu_em DESC, z.criado_em DESC), '[]') FROM (
      SELECT s.oficina, s.servico, s.saiu_em, s.previsto_para, s.voltou_em, s.resultado, NULL::numeric AS custo, s.texto, s.criado_em FROM pat_consertos s WHERE s.bem_id = q.bem_id
      UNION ALL SELECT s.oficina, s.servico, s.saiu_em, s.previsto_para, s.voltou_em, s.resultado, s.custo, s.texto, s.criado_em FROM ti_consertos s WHERE s.equipamento_id = q.id) z),$a$);

-- ── Conserto ────────────────────────────────────────────────
-- Parar o chamado é a mesma conta para quem atende e para o conserto que o gestor do patrimônio registrou
CREATE OR REPLACE FUNCTION _ch_parar(c chamados, p_motivo text, p_texto text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid;
BEGIN
  UPDATE chamados SET parado = p_motivo, parado_em = now(), parado_texto = p_texto WHERE id = c.id;
  v := _ch_mensagem(c.id, CASE p_motivo WHEN 'pessoa' THEN 'pergunta' ELSE 'parou' END, p_texto);
  PERFORM _ch_evento(c.id, CASE p_motivo WHEN 'pessoa' THEN 'fez uma pergunta a quem pediu; o prazo parou' WHEN 'peca' THEN 'parou: esperando peça ou compra' ELSE 'parou: na assistência técnica' END),
    _ch_avisar(ARRAY[c.solicitante_id], CASE p_motivo WHEN 'pessoa' THEN 'chamado_pergunta' ELSE 'chamado_andamento' END, CASE p_motivo WHEN 'pessoa' THEN 'A TI precisa da sua resposta: ' WHEN 'peca' THEN 'Seu chamado espera uma peça ou compra: ' ELSE 'Seu equipamento foi para a assistência: ' END || c.titulo, _ch_nome(auth.uid()) || ': ' || p_texto, c.id);
  RETURN v;
END $$;
SELECT pg_temp.trocar('_ch_voltar(chamados)', $a$array_remove(avisos, 'espera')$a$, $a$array_remove(array_remove(avisos, 'espera'), 'conserto')$a$);

-- Depois que o equipamento volta, por onde quer que a volta tenha sido registrada: marca o que não tem conserto e faz o chamado andar
CREATE OR REPLACE FUNCTION _ch_conserto_fim(p_equip uuid, p_chamado uuid, p_ok boolean, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q ti_equipamentos; c chamados; v_como text := CASE WHEN p_ok THEN 'consertado' ELSE 'sem conserto possível' END;
BEGIN
  SELECT * INTO q FROM ti_equipamentos WHERE id = p_equip FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  -- sem conserto = fora de uso; consertado deixa de estar
  IF p_ok = (q.estado = 'fora') THEN UPDATE ti_equipamentos SET estado = CASE WHEN NOT p_ok THEN 'fora' WHEN bem_id IS NULL THEN 'reserva' ELSE 'em_uso' END, versao = versao + 1, atualizado_em = now() WHERE id = q.id; END IF;
  INSERT INTO ti_equipamento_eventos (equipamento_id, autor_id, texto, motivo) VALUES (q.id, auth.uid(), 'registrou a volta do conserto, ' || v_como, _ch_txt(p_texto));
  SELECT * INTO c FROM chamados WHERE id = p_chamado AND situacao NOT IN ('encerrado', 'cancelado') FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM _ch_evento(c.id, 'registrou a volta do conserto: ' || _ch_equip_nome(q) || ', ' || v_como, p_texto);
  IF c.parado = 'assistencia' AND NOT EXISTS (SELECT 1 FROM chamado_bens x JOIN ti_equipamentos y ON y.id = x.equipamento_id WHERE x.chamado_id = c.id AND x.ativo AND _ch_conserto(y.id, y.bem_id)->>'chamado_id' = c.id::text) THEN PERFORM _ch_voltar(c); END IF;
  PERFORM _ch_avisar(ARRAY[c.atendente_id], 'chamado_andamento', 'Voltou do conserto: ' || c.titulo, _ch_equip_nome(q) || ' voltou, ' || v_como || '.' || CASE WHEN c.parado = 'assistencia' THEN ' O prazo voltou a contar.' ELSE '' END, c.id);
END $$;
-- O gestor do patrimônio mandou o bem para o conserto: o chamado aberto dele para junto
CREATE OR REPLACE FUNCTION _ch_conserto_inicio(p_bem uuid, p_conserto uuid, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q ti_equipamentos; c chamados;
BEGIN
  SELECT * INTO q FROM ti_equipamentos WHERE bem_id = p_bem;
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO ti_equipamento_eventos (equipamento_id, autor_id, texto) VALUES (q.id, auth.uid(), 'mandou para o conserto pelo Patrimônio');
  SELECT y.* INTO c FROM chamados y JOIN chamado_bens x ON x.chamado_id = y.id WHERE x.equipamento_id = q.id AND x.ativo AND y.situacao IN ('analise', 'atendimento') ORDER BY y.numero DESC LIMIT 1 FOR UPDATE OF y;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE pat_consertos SET chamado_id = c.id WHERE id = p_conserto;
  IF c.parado IS NULL THEN PERFORM _ch_parar(c, 'assistencia', p_texto); ELSE PERFORM _ch_evento(c.id, 'mandou o equipamento para o conserto pelo Patrimônio', p_texto); END IF;
  PERFORM _ch_avisar(ARRAY[c.atendente_id], 'chamado_andamento', 'O Patrimônio mandou para o conserto: ' || c.titulo, p_texto, c.id);
END $$;

-- As duas do Patrimônio, com o miolo separado da permissão: a TI usa o mesmo caminho
CREATE OR REPLACE FUNCTION _pat_conserto_abrir(b pat_bens, p jsonb, p_chamado uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_sai date := nullif(p->>'saiu_em', '')::date; v_ate date := nullif(p->>'previsto_para', '')::date; s pat_consertos; v_cod text; v_oque text := b.descricao || ' (' || b.codigo || ')'; v_onde text;
BEGIN
  IF b.modulo = 'frota' AND EXISTS (SELECT 1 FROM frota_veiculos WHERE bem_id = b.id) THEN RAISE EXCEPTION 'patrimonio: A manutenção do veículo é aberta na Frota.'; END IF;
  IF _pat_preso(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % %.', b.codigo, _pat_preso(b.id); END IF;
  IF _pat_na_rua(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % %', b.codigo, _pat_na_rua(b.id); END IF;
  IF length(coalesce(_pat_txt(p->>'oficina'), '')) < 3 THEN RAISE EXCEPTION 'patrimonio: Diga para onde vai.'; END IF;
  IF length(coalesce(_pat_txt(p->>'servico'), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga o que precisa ser feito.'; END IF;
  IF v_sai IS NULL OR v_sai > _pat_hoje() OR v_sai < b.adquirido_em THEN RAISE EXCEPTION 'patrimonio: Confira o dia em que saiu.'; END IF;
  IF v_ate IS NULL OR v_ate < v_sai OR v_ate > v_sai + 366 THEN RAISE EXCEPTION 'patrimonio: Diga quando deve voltar, em até um ano.'; END IF;
  INSERT INTO pat_consertos (bem_id, ocorrencia_id, oficina, servico, saiu_em, previsto_para, criado_por, chamado_id)
  VALUES (b.id, (_pat_ocorrencia_de(b.id)).id, left(_pat_txt(p->>'oficina'), 120), left(_pat_txt(p->>'servico'), 500), v_sai, v_ate, auth.uid(), p_chamado) RETURNING * INTO s;
  v_onde := s.oficina || ', com volta prevista para ' || to_char(v_ate, 'DD/MM/YYYY'); v_cod := (SELECT _ch_codigo(numero) FROM chamados WHERE id = p_chamado);
  PERFORM _pat_anexar(b.id, s.id, p->'arquivos');
  UPDATE pat_bens SET versao = versao + 1, atualizado_em = now() WHERE id = b.id;
  PERFORM _pat_modulo_marcar(b, 'manutencao');
  PERFORM _pat_evento(b.id, 'mandou para o conserto em ' || s.oficina || ', volta prevista para ' || to_char(v_ate, 'DD/MM/YYYY') || coalesce(', pelo chamado ' || v_cod, ''), s.servico);
  -- quem abriu o chamado já recebe o aviso dele
  IF NOT EXISTS (SELECT 1 FROM chamados WHERE id = p_chamado AND solicitante_id = b.responsavel_id) THEN PERFORM _pat_avisar(ARRAY[b.responsavel_id], 'patrimonio_resposta', 'Foi para o conserto: ' || v_oque, 'Em ' || v_onde || '. O bem continua no seu nome.', b.id); END IF;
  IF p_chamado IS NULL THEN PERFORM _ch_conserto_inicio(b.id, s.id, 'Foi para ' || v_onde || '. ' || s.servico);
  ELSE PERFORM _pat_avisar(_pat_gestores(), 'patrimonio_conserto', 'A TI mandou para o conserto: ' || v_oque, 'Está em ' || v_onde || '. Chamado ' || v_cod || '.', b.id); END IF;
  RETURN s.id;
END $$;
CREATE OR REPLACE FUNCTION pat_conserto_sair(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir((p->>'bem')::uuid, e);
BEGIN RETURN _pat_conserto_abrir(b, p); END $$;

CREATE OR REPLACE FUNCTION _pat_conserto_fechar(b pat_bens, p jsonb, p_ti boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s pat_consertos := _pat_conserto_de(b.id); v_dia date := nullif(p->>'voltou_em', '')::date; v_ok boolean := p->>'resultado' = 'consertado'; v_local uuid := nullif(p->>'local_id', '')::uuid; v_custo numeric := nullif(p->>'custo', '')::numeric; v_cond text := nullif(p->>'condicao', ''); v_oque text := b.descricao || ' (' || b.codigo || ')';
BEGIN
  IF s.id IS NULL THEN RAISE EXCEPTION 'patrimonio: % não está no conserto.', b.codigo; END IF;
  IF coalesce(p->>'resultado', '') NOT IN ('consertado', 'sem_conserto') THEN RAISE EXCEPTION 'patrimonio: Diga se foi consertado.'; END IF;
  IF v_dia IS NULL OR v_dia > _pat_hoje() OR v_dia < s.saiu_em THEN RAISE EXCEPTION 'patrimonio: Confira o dia em que voltou.'; END IF;
  IF v_custo < 0 THEN RAISE EXCEPTION 'patrimonio: Confira o custo.'; END IF;
  IF coalesce(v_cond, '') NOT IN ('novo', 'bom', 'regular', 'ruim', 'inservivel') THEN RAISE EXCEPTION 'patrimonio: Diga em que estado voltou.'; END IF;
  IF v_local IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pat_locais WHERE id = v_local AND ativo) THEN RAISE EXCEPTION 'patrimonio: Escolha o lugar na lista.'; END IF;
  UPDATE pat_consertos SET voltou_em = v_dia, resultado = p->>'resultado', custo = v_custo, texto = left(_pat_txt(p->>'texto'), 500), fechado_por = auth.uid() WHERE id = s.id;
  PERFORM _pat_anexar(b.id, s.id, p->'arquivos');
  UPDATE pat_bens SET condicao = v_cond, local_id = coalesce(v_local, local_id), versao = versao + 1, atualizado_em = now() WHERE id = b.id;
  PERFORM _pat_evento(b.id, 'recebeu do conserto' || CASE WHEN v_ok THEN ', consertado' ELSE ', sem conserto possível' END, p->>'texto');
  IF v_ok THEN
    IF s.ocorrencia_id IS NOT NULL THEN PERFORM _pat_ocorrencia_fechar(b.id, 'consertado', coalesce(_pat_txt(p->>'texto'), 'Consertado em ' || s.oficina)); END IF;
    PERFORM _pat_modulo_marcar(b, 'livre');
  END IF;
  PERFORM _pat_avisar(ARRAY[b.responsavel_id], 'patrimonio_resposta', 'Voltou do conserto: ' || v_oque, CASE WHEN v_ok THEN 'Está consertado.' ELSE 'Não teve conserto. O gestor vai dizer o que fazer com ele.' END, b.id);
  IF p_ti THEN PERFORM _pat_avisar(_pat_gestores(), 'patrimonio_conserto', 'Voltou do conserto: ' || v_oque, CASE WHEN v_ok THEN 'A TI recebeu o bem consertado.' ELSE 'A TI recebeu o bem sem conserto possível. Veja se é caso de baixa.' END, b.id); END IF;
  PERFORM _ch_conserto_fim((SELECT id FROM ti_equipamentos WHERE bem_id = b.id), s.chamado_id, v_ok, p->>'texto');
END $$;
CREATE OR REPLACE FUNCTION pat_conserto_voltar(p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir((p->>'bem')::uuid, e);
BEGIN PERFORM _pat_conserto_fechar(b, p); END $$;

-- A TI manda para a assistência de dentro do chamado. p: { equipamentos: [id], oficina, previsto_para, saiu_em?, texto }. Devolve a frase que vai para a conversa.
CREATE OR REPLACE FUNCTION _ch_conserto_sair(c chamados, p jsonb) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ids uuid[]; q ti_equipamentos; b pat_bens; v_of text := _ch_txt(p->>'oficina'); v_serv text := _ch_txt(p->>'texto'); v_sai date := coalesce(nullif(p->>'saiu_em', '')::date, _tarefa_hoje()); v_ate date := nullif(p->>'previsto_para', '')::date; x uuid;
BEGIN
  v_ids := ARRAY(SELECT DISTINCT y::uuid FROM jsonb_array_elements_text(p->'equipamentos') y);
  IF length(coalesce(v_of, '')) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'chamado: Diga para onde vai.'; END IF;
  IF length(v_serv) > 500 THEN RAISE EXCEPTION 'chamado: O que precisa ser feito passa de 500 letras.'; END IF;
  IF v_sai > _tarefa_hoje() THEN RAISE EXCEPTION 'chamado: Confira o dia em que saiu.'; END IF;
  IF v_ate IS NULL OR v_ate < v_sai OR v_ate > v_sai + 366 THEN RAISE EXCEPTION 'chamado: Diga quando deve voltar, em até um ano.'; END IF;
  FOREACH x IN ARRAY v_ids LOOP
    SELECT y.* INTO q FROM ti_equipamentos y JOIN chamado_bens z ON z.equipamento_id = y.id WHERE z.chamado_id = c.id AND z.ativo AND y.id = x FOR UPDATE OF y;
    IF NOT FOUND OR NOT _ch_equip_vale(q) THEN RAISE EXCEPTION 'chamado: Escolha um equipamento deste chamado.'; END IF;
    IF q.bem_id IS NOT NULL THEN
      SELECT * INTO b FROM pat_bens WHERE id = q.bem_id FOR UPDATE;
      BEGIN PERFORM _pat_conserto_abrir(b, jsonb_build_object('oficina', v_of, 'servico', v_serv, 'saiu_em', v_sai, 'previsto_para', v_ate), c.id);
      EXCEPTION WHEN raise_exception THEN RAISE EXCEPTION 'chamado: %', regexp_replace(SQLERRM, '^patrimonio: ', ''); END;
    ELSIF _ch_conserto(q.id, NULL) IS NOT NULL THEN RAISE EXCEPTION 'chamado: % já está no conserto.', _ch_equip_nome(q);
    ELSE INSERT INTO ti_consertos (equipamento_id, chamado_id, oficina, servico, saiu_em, previsto_para, criado_por) VALUES (q.id, c.id, v_of, v_serv, v_sai, v_ate, auth.uid()); END IF;
    INSERT INTO ti_equipamento_eventos (equipamento_id, autor_id, texto, motivo) VALUES (q.id, auth.uid(), 'mandou para o conserto em ' || v_of || ', volta prevista para ' || to_char(v_ate, 'DD/MM/YYYY') || ', pelo chamado ' || _ch_codigo(c.numero), v_serv);
  END LOOP;
  RETURN 'Foi para ' || v_of || ', com volta prevista para ' || to_char(v_ate, 'DD/MM/YYYY') || '. ' || v_serv;
END $$;
SELECT pg_temp.trocar('chamado_acao(uuid, text, jsonb)', $a$    UPDATE chamados SET parado = p->>'motivo', parado_em = now(), parado_texto = v_texto WHERE id = c.id;
    v_msg := _ch_mensagem(c.id, CASE p->>'motivo' WHEN 'pessoa' THEN 'pergunta' ELSE 'parou' END, v_texto);
    PERFORM _ch_evento(c.id, CASE p->>'motivo' WHEN 'pessoa' THEN 'fez uma pergunta a quem pediu; o prazo parou' WHEN 'peca' THEN 'parou: esperando peça ou compra' ELSE 'parou: na assistência técnica' END),
      _ch_avisar(ARRAY[c.solicitante_id], CASE p->>'motivo' WHEN 'pessoa' THEN 'chamado_pergunta' ELSE 'chamado_andamento' END, CASE p->>'motivo' WHEN 'pessoa' THEN 'A TI precisa da sua resposta: ' WHEN 'peca' THEN 'Seu chamado espera uma peça ou compra: ' ELSE 'Seu equipamento foi para a assistência: ' END || c.titulo, v_eu || ': ' || v_texto, c.id);$a$,
  $a$    IF p->>'motivo' = 'assistencia' AND jsonb_typeof(p->'equipamentos') = 'array' AND jsonb_array_length(p->'equipamentos') > 0 THEN v_texto := _ch_conserto_sair(c, p); END IF;
    v_msg := _ch_parar(c, p->>'motivo', v_texto);$a$);

-- A volta, registrada pela TI. p: { resultado, voltou_em, condicao, custo, texto }
CREATE OR REPLACE FUNCTION chamado_conserto_voltar(p_equipamento uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(true); q ti_equipamentos; b pat_bens; s ti_consertos; v_dia date := nullif(p->>'voltou_em', '')::date; v_custo numeric := nullif(p->>'custo', '')::numeric;
BEGIN
  SELECT * INTO q FROM ti_equipamentos WHERE id = p_equipamento FOR UPDATE;
  IF NOT FOUND OR _ch_conserto(q.id, q.bem_id) IS NULL THEN RAISE EXCEPTION 'chamado: Este equipamento não está no conserto.'; END IF;
  SELECT * INTO b FROM pat_bens WHERE id = q.bem_id FOR UPDATE;
  IF FOUND THEN
    BEGIN PERFORM _pat_conserto_fechar(b, p - 'local_id' - 'arquivos', true);
    EXCEPTION WHEN raise_exception THEN RAISE EXCEPTION 'chamado: %', regexp_replace(SQLERRM, '^patrimonio: ', ''); END;
    RETURN;
  END IF;
  SELECT * INTO s FROM ti_consertos WHERE equipamento_id = q.id AND voltou_em IS NULL FOR UPDATE;
  IF coalesce(p->>'resultado', '') NOT IN ('consertado', 'sem_conserto') THEN RAISE EXCEPTION 'chamado: Diga se foi consertado.'; END IF;
  IF v_dia IS NULL OR v_dia > _tarefa_hoje() OR v_dia < s.saiu_em THEN RAISE EXCEPTION 'chamado: Confira o dia em que voltou.'; END IF;
  IF v_custo < 0 THEN RAISE EXCEPTION 'chamado: Confira o custo.'; END IF;
  UPDATE ti_consertos SET voltou_em = v_dia, resultado = p->>'resultado', custo = v_custo, texto = left(_ch_txt(p->>'texto'), 500), fechado_por = e.eu WHERE id = s.id;
  PERFORM _ch_conserto_fim(q.id, s.chamado_id, p->>'resultado' = 'consertado', p->>'texto');
END $$;

-- O equipamento entrou no Patrimônio: os consertos dele passam para lá, com o que está em aberto
CREATE OR REPLACE FUNCTION _ch_consertos_levar(p_equip uuid, p_bem uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (DELETE FROM ti_consertos WHERE equipamento_id = p_equip AND NOT EXISTS (SELECT 1 FROM pat_consertos x WHERE x.bem_id = p_bem AND x.voltou_em IS NULL) RETURNING *)
  INSERT INTO pat_consertos (id, bem_id, chamado_id, oficina, servico, saiu_em, previsto_para, voltou_em, resultado, custo, texto, criado_por, criado_em, fechado_por)
  SELECT id, p_bem, chamado_id, oficina, servico, saiu_em, previsto_para, voltou_em, resultado, custo, texto, criado_por, criado_em, fechado_por FROM s
$$;
SELECT pg_temp.trocar('_ch_sincronizar()', $a$'entrou no Patrimônio da SEMA; os dados do bem agora vêm de lá'); END IF;$a$, $a$'entrou no Patrimônio da SEMA; os dados do bem agora vêm de lá'); PERFORM _ch_consertos_levar(r.equip, r.bem); END IF;$a$);

-- ── Cadastro da TI: garantia, e a situação que não se escolhe mais à mão ──
SELECT pg_temp.trocar('chamado_equipamento_salvar(jsonb, integer)', $a$q.estado := coalesce(p->>'estado', 'em_uso');$a$, $a$q.estado := CASE WHEN a.bem_id IS NOT NULL AND coalesce(p->>'estado', a.estado) <> 'fora' THEN 'em_uso' ELSE coalesce(p->>'estado', a.estado, 'em_uso') END;$a$);
SELECT pg_temp.trocar('chamado_equipamento_salvar(jsonb, integer)', $a$Escolha o tipo e a situação na lista.'; END IF;$a$, $a$Escolha o tipo e a situação na lista.'; END IF;
  IF q.estado = 'conserto' AND a.estado IS DISTINCT FROM 'conserto' THEN RAISE EXCEPTION 'chamado: O conserto se registra no chamado do equipamento, em "Avisar que parou".'; END IF;$a$);
SELECT pg_temp.trocar('chamado_equipamento_salvar(jsonb, integer)', $a$q.local := left(_ch_txt(p->>'local'), 120);$a$, $a$q.local := left(_ch_txt(p->>'local'), 120);
    q.garantia_ate := CASE WHEN p ? 'garantia_ate' THEN nullif(p->>'garantia_ate', '')::date ELSE a.garantia_ate END;$a$);
SELECT pg_temp.trocar('chamado_equipamento_salvar(jsonb, integer)', $a$local, estado, tecnico, observacao, criado_por)$a$, $a$local, estado, tecnico, observacao, garantia_ate, criado_por)$a$);
SELECT pg_temp.trocar('chamado_equipamento_salvar(jsonb, integer)', $a$q.estado, q.tecnico, q.observacao, e.eu) RETURNING$a$, $a$q.estado, q.tecnico, q.observacao, q.garantia_ate, e.eu) RETURNING$a$);
SELECT pg_temp.trocar('chamado_equipamento_salvar(jsonb, integer)', $a$('observacao', 'a observação'))$a$, $a$('observacao', 'a observação'), ('garantia_ate', 'a garantia'))$a$);
-- voltou para alguém: o que tinha sido apagado não vale mais
SELECT pg_temp.trocar('chamado_equipamento_salvar(jsonb, integer)', $a$observacao = q.observacao, versao$a$, $a$observacao = q.observacao, garantia_ate = q.garantia_ate, dados_em = CASE WHEN a.bem_id IS NULL AND q.estado = 'em_uso' AND (a.estado <> 'em_uso' OR q.pessoa_id IS DISTINCT FROM a.pessoa_id OR q.pessoa_nome IS DISTINCT FROM a.pessoa_nome) THEN NULL ELSE a.dados_em END, versao$a$);

-- ── Dados apagados ──────────────────────────────────────────
-- Com alguém usando, confirmar não adianta: volta a ter dados. Bem com ocorrência aberta (acidente) é a exceção. Devolve o nome de quem está com ele.
CREATE OR REPLACE FUNCTION _ch_dados_com(e ti_equipamentos) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN e.bem_id IS NULL THEN CASE WHEN e.estado = 'em_uso' THEN _ch_equip(e)->>'pessoa' END ELSE (SELECT _ch_nome(b.responsavel_id) FROM pat_bens b WHERE b.id = e.bem_id AND b.responsavel_id IS NOT NULL AND (_pat_ocorrencia_de(b.id)).id IS NULL) END
$$;
-- p_como: apagado | disco (retirado ou destruído) | sem_dados (explique)
CREATE OR REPLACE FUNCTION chamado_equipamento_dados(p_id uuid, p_como text, p_texto text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(true); q ti_equipamentos; b pat_bens; c chamados; v_txt text := left(_ch_txt(p_texto), 300); v_oque text; v_com text;
BEGIN
  SELECT * INTO q FROM ti_equipamentos WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR NOT _ch_equip_vale(q) THEN RAISE EXCEPTION 'chamado: Equipamento não encontrado.'; END IF;
  IF NOT (_ch_dados(q)->>'guarda')::boolean THEN RAISE EXCEPTION 'chamado: Este tipo de equipamento não guarda dados.'; END IF;
  IF coalesce(p_como, '') NOT IN ('apagado', 'disco', 'sem_dados') THEN RAISE EXCEPTION 'chamado: Diga o que foi feito.'; END IF;
  IF p_como = 'sem_dados' AND length(coalesce(v_txt, '')) < 5 THEN RAISE EXCEPTION 'chamado: Explique por que não há dados.'; END IF;
  SELECT * INTO b FROM pat_bens WHERE id = q.bem_id;
  v_com := _ch_dados_com(q);
  IF v_com IS NOT NULL THEN RAISE EXCEPTION 'chamado: Ainda está com %. Confirme depois que o equipamento voltar.', v_com; END IF;
  UPDATE ti_equipamentos SET dados_em = now(), dados_por = e.eu, dados_como = p_como, dados_texto = v_txt, atualizado_em = now() WHERE id = q.id;
  v_oque := CASE p_como WHEN 'apagado' THEN 'os dados foram apagados' WHEN 'disco' THEN 'o disco foi retirado ou destruído' ELSE 'não há dados gravados' END;
  INSERT INTO ti_equipamento_eventos (equipamento_id, autor_id, texto, motivo) VALUES (q.id, e.eu, 'confirmou: ' || v_oque, v_txt);
  IF b.id IS NOT NULL THEN PERFORM _pat_evento(b.id, 'confirmou pela TI: ' || v_oque, v_txt); END IF;
  -- o pedido do gestor se encerra sozinho quando não falta mais nenhum
  FOR c IN SELECT y.* FROM chamados y JOIN chamado_bens x ON x.chamado_id = y.id WHERE x.equipamento_id = q.id AND x.ativo AND y.para = 'dados' AND y.situacao IN ('recebido', 'analise', 'atendimento') FOR UPDATE OF y LOOP
    PERFORM _ch_evento(c.id, 'confirmou: ' || v_oque || ', ' || _ch_equip_nome(q), v_txt);
    CONTINUE WHEN EXISTS (SELECT 1 FROM chamado_bens x JOIN ti_equipamentos y ON y.id = x.equipamento_id WHERE x.chamado_id = c.id AND x.ativo AND (_ch_dados(y)->>'falta')::boolean);
    IF c.parado IS NOT NULL THEN PERFORM _ch_voltar(c); END IF;
    UPDATE chamados SET situacao = 'encerrado', atendente_id = coalesce(atendente_id, e.eu), respondido_em = coalesce(respondido_em, now()), comecou_em = coalesce(comecou_em, now()), resolvido_em = now(), encerrado_em = now() WHERE id = c.id;
    PERFORM _ch_mensagem(c.id, 'solucao', 'Confirmado: ' || v_oque || '.' || coalesce(' ' || v_txt, '')), _ch_evento(c.id, 'encerrou o chamado: não falta mais nada'),
      _pat_avisar(ARRAY[c.solicitante_id], 'patrimonio_dados', 'Já dá para pedir a baixa: ' || _ch_equip_nome(q), _ch_nome(e.eu) || ' confirmou pela TI: ' || v_oque || '.', b.id);
  END LOOP;
END $$;
-- O gestor do patrimônio pede à TI. Abre um chamado comum, no nome dele, ligado ao equipamento. Pedir de novo devolve o mesmo.
CREATE OR REPLACE FUNCTION pat_dados_pedir(p_bem uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir(p_bem, e); q ti_equipamentos; v jsonb := _ch_dados_do_bem(b); v_id uuid;
BEGIN
  IF v IS NULL OR NOT (v->>'falta')::boolean THEN RAISE EXCEPTION 'patrimonio: Não falta nada da TI: já dá para pedir a baixa.'; END IF;
  IF v->'chamado'->>'id' IS NOT NULL THEN RETURN (v->'chamado'->>'id')::uuid; END IF;
  PERFORM _ch_sincronizar();
  SELECT * INTO q FROM ti_equipamentos WHERE bem_id = b.id;
  BEGIN v_id := chamado_abrir(jsonb_build_object('titulo', left('Apagar os dados antes da baixa: ' || b.descricao, 120), 'descricao', b.codigo || ' vai sair do patrimônio. Apague os dados, ou retire o disco, e confirme aqui mesmo. A baixa só anda depois disso.', 'categoria', 'computador', 'impede', 0, 'afeta', 0, 'equipamentos', jsonb_build_array(q.id)));
  EXCEPTION WHEN raise_exception OR insufficient_privilege THEN RAISE EXCEPTION 'patrimonio: %', regexp_replace(SQLERRM, '^chamado: ', ''); END;
  UPDATE chamados SET para = 'dados' WHERE id = v_id;
  PERFORM _pat_evento(b.id, 'pediu à TI para apagar os dados, no chamado ' || (SELECT _ch_codigo(numero) FROM chamados WHERE id = v_id));
  RETURN v_id;
END $$;
SELECT pg_temp.trocar('_pat_baixa_impede(pat_bens, text)', $a$  RETURN NULL;$a$, $a$  IF p_motivo NOT IN ('furto', 'extravio') AND (_ch_dados_do_bem(b)->>'falta')::boolean THEN RETURN 'guarda dados, e falta a TI confirmar que foram apagados. Peça à TI na ficha dele.'; END IF;
  RETURN NULL;$a$);

-- ── Equipamento novo: escolher e entregar ───────────────────
CREATE OR REPLACE FUNCTION chamado_entregar(p_chamado uuid, p_equipamento uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(true); c chamados := _ch_exigir(p_chamado, e); q ti_equipamentos; b pat_bens; v_quem text := _ch_nome(c.solicitante_id); v_cod text := _ch_codigo(c.numero);
BEGIN
  IF c.categoria <> 'novo' OR c.situacao NOT IN ('analise', 'atendimento') OR c.solicitante_id IS NULL THEN RAISE EXCEPTION 'chamado: Só vale para pedido de equipamento novo que já está em atendimento.'; END IF;
  SELECT * INTO q FROM ti_equipamentos WHERE id = p_equipamento FOR UPDATE;
  IF NOT FOUND OR NOT _ch_livre(q) THEN RAISE EXCEPTION 'chamado: Este equipamento não está mais livre. Escolha outro.'; END IF;
  -- o que a pessoa recusou sai do chamado quando outro é escolhido
  UPDATE chamado_bens x SET ativo = false, entrega = false FROM ti_equipamentos y WHERE x.chamado_id = c.id AND x.ativo AND x.entrega AND y.id = x.equipamento_id AND y.id <> q.id AND _ch_entrega(c, y, x.criado_em)->>'fase' = 'recusado';
  INSERT INTO chamado_bens (chamado_id, equipamento_id, entrega) VALUES (c.id, q.id, true) ON CONFLICT (chamado_id, equipamento_id) DO UPDATE SET ativo = true, entrega = true, criado_em = clock_timestamp();
  IF c.parado = 'peca' THEN PERFORM _ch_voltar(c); END IF;   -- esperava a compra
  IF q.bem_id IS NULL THEN
    UPDATE ti_equipamentos SET pessoa_id = c.solicitante_id, pessoa_nome = NULL, setor_id = coalesce(c.setor_id, setor_id), estado = 'em_uso', dados_em = NULL, versao = versao + 1, atualizado_em = now() WHERE id = q.id;
    INSERT INTO ti_equipamento_eventos (equipamento_id, autor_id, texto) VALUES (q.id, e.eu, 'entregou a ' || v_quem || ', pelo chamado ' || v_cod);
    PERFORM _ch_evento(c.id, 'entregou ' || _ch_equip_nome(q) || ' a ' || v_quem), _ch_avisar(ARRAY[c.solicitante_id], 'chamado_andamento', 'Seu equipamento: ' || _ch_equip_nome(q), 'A TI separou este equipamento para você.', c.id);
    RETURN;
  END IF;
  SELECT * INTO b FROM pat_bens WHERE id = q.bem_id;
  INSERT INTO ti_equipamento_eventos (equipamento_id, autor_id, texto) VALUES (q.id, e.eu, 'separou para ' || v_quem || ', pelo chamado ' || v_cod);
  PERFORM _ch_evento(c.id, 'separou ' || _ch_equip_nome(q) || ' para ' || v_quem || '; falta o termo do Patrimônio'), _pat_evento(b.id, 'separou para ' || v_quem || ', pelo chamado ' || v_cod || ' da TI'),
    _pat_avisar(_pat_gestores(), 'patrimonio_entregar', 'Mandar o termo: ' || b.descricao || ' (' || b.codigo || ')', 'A TI separou para ' || v_quem || ', no chamado ' || v_cod || '. O termo já abre com o nome.', b.id),
    _ch_avisar(ARRAY[c.solicitante_id], 'chamado_andamento', 'Equipamento separado para você: ' || b.descricao, 'Falta o gestor do patrimônio mandar o termo. Você aceita em Meus bens, com a sua senha.', c.id);
END $$;
-- tirou do chamado: deixa de estar separado
SELECT pg_temp.trocar('chamado_equipamento_ligar(uuid, uuid, boolean)', $a$UPDATE chamado_bens SET ativo = false WHERE$a$, $a$UPDATE chamado_bens SET ativo = false, entrega = false WHERE$a$);
-- A pessoa respondeu ao termo: quem atende o chamado fica sabendo
CREATE OR REPLACE FUNCTION _ch_entrega_resposta(p_termo uuid, p_aceitou boolean, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT ON (c.id) c.id, c.titulo, c.atendente_id, q AS equip, t.pessoa_id FROM pat_termos t JOIN pat_termo_itens i ON i.termo_id = t.id JOIN ti_equipamentos q ON q.bem_id = i.bem_id JOIN chamado_bens x ON x.equipamento_id = q.id AND x.ativo AND x.entrega JOIN chamados c ON c.id = x.chamado_id AND c.solicitante_id = t.pessoa_id
      WHERE t.id = p_termo AND c.situacao IN ('analise', 'atendimento') ORDER BY c.id LOOP
    PERFORM _ch_evento(r.id, CASE WHEN p_aceitou THEN 'aceitou o termo e recebeu ' ELSE 'recusou o termo de ' END || _ch_equip_nome(r.equip), p_motivo),
      _ch_avisar(ARRAY[r.atendente_id], 'chamado_andamento', CASE WHEN p_aceitou THEN 'Entregue: ' ELSE 'Termo recusado: ' END || r.titulo, _ch_nome(r.pessoa_id) || CASE WHEN p_aceitou THEN ' aceitou o termo. Já dá para marcar como resolvido.' ELSE ' recusou: ' || coalesce(_ch_txt(p_motivo), '') END, r.id);
  END LOOP;
END $$;
SELECT pg_temp.trocar('pat_termo_decidir(uuid, boolean, text, text)', $a$    PERFORM _pat_avisar(ARRAY[t.criado_por], 'patrimonio_recusa',$a$, $a$    PERFORM _ch_entrega_resposta(t.id, false, p_motivo);
    PERFORM _pat_avisar(ARRAY[t.criado_por], 'patrimonio_recusa',$a$);
SELECT pg_temp.trocar('pat_termo_decidir(uuid, boolean, text, text)', $a$  PERFORM _pat_avisar(ARRAY[t.criado_por], 'patrimonio_aceite',$a$, $a$  PERFORM _ch_entrega_resposta(t.id, true, NULL);
  PERFORM _pat_avisar(ARRAY[t.criado_por], 'patrimonio_aceite',$a$);

-- O gestor vê, na lista e na ficha, para quem a TI separou e se falta apagar os dados
SELECT pg_temp.trocar('_pat_linha(pat_bens, text)', $a$'pedido', b.pedido,$a$, $a$'separado', CASE WHEN p_papel = 'gestor' THEN _ch_separado(b) END, 'dados', CASE WHEN p_papel = 'gestor' AND b.situacao NOT IN ('anulado', 'baixado') THEN _ch_dados_do_bem(b) END, 'pedido', b.pedido,$a$);

-- ── Sino: garantia acabando e conserto que não voltou ───────
CREATE OR REPLACE FUNCTION _ch_lembrar_equip() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE h date := _tarefa_hoje(); r record; n int := 0;
BEGIN
  WITH g AS (SELECT q.id, CASE WHEN q.bem_id IS NULL THEN q.garantia_ate ELSE b.garantia_ate END AS ate, _ch_equip_nome(q) AS nome, q.garantia_avisada AS ja FROM ti_equipamentos q LEFT JOIN pat_bens b ON b.id = q.bem_id WHERE q.estado <> 'fora' AND _ch_equip_vale(q)),
       a AS (UPDATE ti_equipamentos q SET garantia_avisada = g.ate FROM g WHERE g.id = q.id AND g.ate BETWEEN h AND h + 60 AND g.ja IS DISTINCT FROM g.ate RETURNING g.ate, g.nome)
  SELECT count(*) AS q, min(ate) AS ate, min(nome) AS nome INTO r FROM a;
  IF r.q > 0 THEN
    PERFORM _ch_avisar(_ch_plantao(), 'chamado_garantia', CASE WHEN r.q = 1 THEN 'A garantia está acabando: ' || r.nome ELSE 'A garantia de ' || r.q || ' equipamentos está acabando' END, CASE WHEN r.q = 1 THEN 'Vai' ELSE 'A primeira vai' END || ' até ' || to_char(r.ate, 'DD/MM/YYYY') || '. Se há algum defeito, peça o conserto antes.', NULL);
    n := 1;
  END IF;
  FOR r IN SELECT c.id, c.titulo, c.atendente_id, min(z.j->>'oficina') AS oficina, min((z.j->>'previsto_para')::date) AS ate FROM chamados c JOIN chamado_bens x ON x.chamado_id = c.id AND x.ativo JOIN ti_equipamentos q ON q.id = x.equipamento_id CROSS JOIN LATERAL (SELECT _ch_conserto(q.id, q.bem_id) AS j) z
      WHERE c.parado = 'assistencia' AND NOT 'conserto' = ANY (c.avisos) AND (z.j->>'previsto_para')::date < h GROUP BY 1, 2, 3 LOOP
    PERFORM _ch_avisar(ARRAY[r.atendente_id], 'chamado_prazo', 'O conserto não voltou: ' || r.titulo, 'Está em ' || r.oficina || ' e a volta era para ' || to_char(r.ate, 'DD/MM/YYYY') || '.', r.id);
    UPDATE chamados SET avisos = avisos || 'conserto'::text WHERE id = r.id; n := n + 1;
  END LOOP;
  RETURN n;
END $$;
SELECT pg_temp.trocar('chamados_rotina()', $a$  RETURN n;$a$, $a$  RETURN n + _ch_lembrar_equip();$a$);

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_ch\_%' OR proname LIKE '\_pat\_conserto\_%' OR proname IN ('chamado_conserto_voltar', 'chamado_equipamento_dados', 'chamado_entregar', 'pat_dados_pedir')) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  GRANT EXECUTE ON FUNCTION chamado_conserto_voltar(uuid, jsonb), chamado_equipamento_dados(uuid, text, text), chamado_entregar(uuid, uuid), pat_dados_pedir(uuid) TO authenticated;
END $$;

-- ── LGPD ────────────────────────────────────────────────────
UPDATE lgpd_tratamentos SET tabelas = tabelas || ARRAY['ti_consertos'], observacoes = observacoes || ' Migration 474: computador, celular ou servidor só tem baixa no Patrimônio depois que a TI confirma que os dados foram apagados, com nome e data; furto e sumiço são a exceção.'
WHERE codigo = 'TRAT-032' AND NOT 'ti_consertos' = ANY (tabelas);
