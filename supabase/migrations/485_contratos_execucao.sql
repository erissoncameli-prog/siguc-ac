-- 485 — Contratos: recebimento, pagamento e aditivo (02/01/2027). Etapa 3 da proposta aprovada pelo dono; decisões em docs/projetos/plano.md.
--
-- MÊS A MÊS (ct_meses): o contrato mensal é conferido pelo fiscal, um mês por vez, e só o mês que já acabou. Cobra a partir do mês em que o contrato entrou no Sigabio.
-- PROBLEMA (ct_ocorrencias): o que aconteceu, a providência e o prazo. Resolve-se ou anula-se, com motivo; nada se apaga.
-- PAGAMENTO: o empenho (ct_empenhos) diz de que contrato é. O relatório do SICAF é lido no navegador e só o que é de empenho ligado a contrato é guardado; o que o Fundo Amazônia já leu aparece
--   sozinho (_ct_pagos). Sem relatório, registra-se à mão.
-- TERMO (ct_termos): muda prazo, quantidade, valor ou reajuste, e é por ele que esses números mudam. Corrigir erro de digitação continua em ct_salvar e ct_item_salvar.
-- REGRAS DA LEI (ct_regras): referência até alguém da área conferir. Passar do limite não é proibido aqui: pede a justificativa, que fica no histórico.
-- CONTAS SÓ AQUI: _ct_dinheiro, _ct_limite e _ct_meses_faltam. A tela só escreve a frase.
-- Quem só vê o resumo não recebe nada disto. Nenhuma tabela tem policy nem GRANT. REPOSITÓRIO PÚBLICO: número, empresa, valor e nome reais só no banco.

-- ── Tabelas ─────────────────────────────────────────────────
ALTER TABLE ct_contratos
  ADD COLUMN IF NOT EXISTS lei             text CHECK (lei IN ('14133', '8666')),       -- nulo = ninguém informou: vale a conta da 14.133
  ADD COLUMN IF NOT EXISTS reforma         boolean NOT NULL DEFAULT false,              -- reforma de prédio ou equipamento: limite maior
  ADD COLUMN IF NOT EXISTS valor_inicial   numeric(14,2) CHECK (valor_inicial > 0),     -- com os reajustes e sem os aditivos, quando entrou aqui; nulo = supõe-se que não havia aditivo
  ADD COLUMN IF NOT EXISTS pago_antes      numeric(14,2) CHECK (pago_antes >= 0),       -- quanto já tinha sido pago até pago_ate; nulo = ninguém informou
  ADD COLUMN IF NOT EXISTS pago_ate        date,                                        -- só conta pagamento depois deste dia: senão o SICAF somaria de novo o que já está em pago_antes
  ADD COLUMN IF NOT EXISTS avaliacao       text CHECK (avaliacao IN ('boa', 'regular', 'ruim')),
  ADD COLUMN IF NOT EXISTS avaliacao_texto text CHECK (length(avaliacao_texto) <= 600);
COMMENT ON COLUMN ct_contratos.pago_antes IS 'Nulo = ninguém informou: a tela não compara recebido com pago. Nunca tratar como zero.';

CREATE TABLE IF NOT EXISTS ct_regras (
  codigo        text PRIMARY KEY,
  nome          text NOT NULL,
  valor         numeric(6,2) NOT NULL CHECK (valor > 0),
  fonte         text NOT NULL,
  ordem         integer NOT NULL DEFAULT 0,
  conferido_em  timestamptz,                                   -- nulo = referência: ninguém da área conferiu ainda
  conferido_por uuid REFERENCES usuarios(id) ON DELETE SET NULL
);
INSERT INTO ct_regras (codigo, nome, valor, fonte, ordem) VALUES
  ('cresce', 'Até quanto o contrato pode crescer, em %', 25, 'Lei 14.133/2021, art. 125', 1),
  ('cresce_reforma', 'Até quanto pode crescer na reforma de prédio ou equipamento, em %', 50, 'Lei 14.133/2021, art. 125', 2),
  ('encolhe', 'Até quanto pode encolher, em %', 25, 'Lei 14.133/2021, art. 125', 3),
  ('anos', 'Tempo máximo de serviço ou fornecimento contínuo, em anos', 10, 'Lei 14.133/2021, art. 107', 4),
  ('anos_8666', 'Tempo máximo na lei antiga, em anos', 5, 'Lei 8.666/1993, art. 57', 5) ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS ct_meses (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id    uuid NOT NULL REFERENCES ct_contratos(id),
  mes            date NOT NULL CHECK (extract(day FROM mes) = 1),
  situacao       text NOT NULL CHECK (situacao IN ('ok', 'ressalva', 'nao')),
  valor          numeric(14,2) CHECK (valor >= 0),
  nota           text CHECK (length(nota) <= 60),
  observacao     text CHECK (length(observacao) <= 1000),
  anulado_em     timestamptz,                                  -- corrigido: a linha de antes fica, e outra entra
  anulado_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  anulado_motivo text,
  por            uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  CHECK (situacao = 'ok' OR length(observacao) >= 5)
);
CREATE UNIQUE INDEX IF NOT EXISTS ct_meses_um ON ct_meses (contrato_id, mes) WHERE anulado_em IS NULL;

CREATE TABLE IF NOT EXISTS ct_ocorrencias (
  id             uuid PRIMARY KEY,                             -- nasce no navegador: repetir o envio não duplica
  contrato_id    uuid NOT NULL REFERENCES ct_contratos(id),
  data           date NOT NULL,
  tipo           text NOT NULL CHECK (tipo IN ('atraso', 'qualidade', 'quantidade', 'pessoal', 'documento', 'outro')),
  descricao      text NOT NULL CHECK (length(descricao) BETWEEN 5 AND 2000),
  providencia    text CHECK (length(providencia) <= 1000),
  prazo          date,
  resolvida_em   date,
  resolvida_por  uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  resolucao      text CHECK (length(resolucao) <= 1000),
  anulada_em     timestamptz,
  anulada_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  anulada_motivo text,
  por            uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ct_ocorrencias ON ct_ocorrencias (contrato_id, data);

CREATE TABLE IF NOT EXISTS ct_empenhos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id uuid NOT NULL REFERENCES ct_contratos(id),
  empenho     text NOT NULL CHECK (empenho ~ '^\d{10}/\d{4}$'),   -- como sai no SICAF, com o ano
  valor       numeric(14,2) CHECK (valor > 0),
  paga        text,                                            -- código de projetos_institucionais ou 'sema'
  ativo       boolean NOT NULL DEFAULT true,
  por         uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ct_empenhos_um ON ct_empenhos (empenho) WHERE ativo;
CREATE INDEX IF NOT EXISTS idx_ct_empenhos ON ct_empenhos (contrato_id) WHERE ativo;
CREATE TABLE IF NOT EXISTS ct_importacoes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exercicio   integer NOT NULL,
  fonte       text NOT NULL,
  periodo_fim date NOT NULL,
  arquivo     text,
  lidos       integer NOT NULL,
  usados      integer NOT NULL,
  por         uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em   timestamptz NOT NULL DEFAULT now()
);
-- Do SICAF: vale para o contrato que tem o empenho. À mão: guarda o contrato.
CREATE TABLE IF NOT EXISTS ct_pagamentos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  origem         text NOT NULL CHECK (origem IN ('sicaf', 'mao')),
  contrato_id    uuid REFERENCES ct_contratos(id),
  empenho        text,
  nota           text CHECK (length(nota) <= 60),
  data           date NOT NULL,
  valor          numeric(14,2) NOT NULL CHECK (valor >= 0),
  valor_anulado  numeric(14,2) NOT NULL DEFAULT 0 CHECK (valor_anulado BETWEEN 0 AND valor),
  importacao_id  uuid REFERENCES ct_importacoes(id),
  observacao     text CHECK (length(observacao) <= 400),
  anulado_em     timestamptz,
  anulado_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  anulado_motivo text,
  por            uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  CHECK (CASE origem WHEN 'mao' THEN contrato_id IS NOT NULL AND valor > 0 ELSE contrato_id IS NULL AND empenho IS NOT NULL AND nota IS NOT NULL END)
);
CREATE UNIQUE INDEX IF NOT EXISTS ct_pagamentos_nota ON ct_pagamentos (nota) WHERE origem = 'sicaf';
CREATE INDEX IF NOT EXISTS idx_ct_pagamentos_empenho ON ct_pagamentos (empenho) WHERE origem = 'sicaf';
CREATE INDEX IF NOT EXISTS idx_ct_pagamentos_contrato ON ct_pagamentos (contrato_id) WHERE origem = 'mao';

-- Termo aditivo ou apostila. As partes do valor ficam separadas porque só acréscimo e supressão contam no limite, cada um na sua conta.
CREATE TABLE IF NOT EXISTS ct_termos (
  id                 uuid PRIMARY KEY,
  contrato_id        uuid NOT NULL REFERENCES ct_contratos(id),
  numero             text NOT NULL CHECK (length(numero) BETWEEN 1 AND 60),
  data               date NOT NULL,
  fim_antes          date,
  fim                date,                                     -- nulo = não mexeu no prazo
  valor_prazo        numeric(14,2) NOT NULL DEFAULT 0 CHECK (valor_prazo >= 0),   -- do período novo: não conta no limite
  acrescimo          numeric(14,2) NOT NULL DEFAULT 0 CHECK (acrescimo >= 0),
  supressao          numeric(14,2) NOT NULL DEFAULT 0 CHECK (supressao >= 0),
  reajuste           numeric(14,2) NOT NULL DEFAULT 0 CHECK (reajuste >= 0),
  valor_mensal_antes numeric(14,2),
  valor_mensal       numeric(14,2),
  fora               text[] NOT NULL DEFAULT '{}',             -- o que passou da referência da lei
  justificativa      text CHECK (length(justificativa) <= 1000),
  observacao         text CHECK (length(observacao) <= 600),
  anulado_em         timestamptz,
  anulado_por        uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  anulado_motivo     text,
  por                uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em          timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_ct_termos ON ct_termos (contrato_id, criado_em);
CREATE TABLE IF NOT EXISTS ct_termo_itens (
  termo_id   uuid NOT NULL REFERENCES ct_termos(id),
  item_id    uuid NOT NULL REFERENCES ct_itens(id),
  quantidade numeric(14,3) NOT NULL CHECK (quantidade <> 0),   -- negativo = diminuiu
  no_limite  boolean NOT NULL,                                 -- falso = quantidade do período novo
  PRIMARY KEY (termo_id, item_id)
);
CREATE INDEX IF NOT EXISTS idx_ct_termo_itens ON ct_termo_itens (item_id);

-- O que se decidiu para este fim de vigência. passos: { codigo: { em, por, nota } }
CREATE TABLE IF NOT EXISTS ct_prorrogacoes (
  contrato_id uuid NOT NULL REFERENCES ct_contratos(id),
  fim         date NOT NULL,
  decisao     text NOT NULL CHECK (decisao IN ('prorrogar', 'comprar', 'acabar')),
  motivo      text CHECK (length(motivo) <= 600),
  passos      jsonb NOT NULL DEFAULT '{}',
  por         uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  em          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (contrato_id, fim)
);
ALTER TABLE ct_arquivos ADD COLUMN IF NOT EXISTS de uuid;      -- o mês, o problema ou o termo a que o arquivo pertence (ct_arquivo_guardar confere)

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['ct_regras', 'ct_meses', 'ct_ocorrencias', 'ct_empenhos', 'ct_importacoes', 'ct_pagamentos', 'ct_termos', 'ct_termo_itens', 'ct_prorrogacoes'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['ct_meses', 'ct_ocorrencias', 'ct_empenhos', 'ct_pagamentos', 'ct_termos'] LOOP
    EXECUTE format('CREATE OR REPLACE TRIGGER %I AFTER INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar(''id'')', 'trg_trilha_' || t, t);
  END LOOP;
END $$;

-- ── Contas ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _ct_regras() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('codigo', r.codigo, 'nome', r.nome, 'valor', r.valor, 'fonte', r.fonte, 'conferido_em', r.conferido_em, 'por', (SELECT nome_completo FROM usuarios WHERE id = r.conferido_por)) ORDER BY r.ordem), '[]') FROM ct_regras r
$$;
-- O dia em que o contrato entrou no Sigabio
CREATE OR REPLACE FUNCTION _ct_entrou(c ct_contratos) RETURNS date LANGUAGE sql STABLE SET search_path = public AS $$ SELECT (c.criado_em AT TIME ZONE 'America/Rio_Branco')::date $$;
-- Meses acabados, do início (ou de p_desde, se depois) até hoje ou o fim do contrato, e se foram conferidos
CREATE OR REPLACE FUNCTION _ct_meses_acabados(c ct_contratos, p_desde date DEFAULT NULL) RETURNS TABLE (mes date, feito boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT g::date, EXISTS (SELECT 1 FROM ct_meses m WHERE m.contrato_id = c.id AND m.mes = g::date AND m.anulado_em IS NULL)
    FROM generate_series(date_trunc('month', greatest(coalesce(c.inicio, _ct_entrou(c)), p_desde)::timestamp), date_trunc('month', least(c.fim, c.encerrado_em, _tarefa_hoje())::timestamp), interval '1 month') g
   WHERE c.tipo = 'mensal' AND least((g + interval '1 month')::date - 1, c.fim, c.encerrado_em) < _tarefa_hoje()
$$;
-- Os que falta conferir. Não cobra o que é de antes de o contrato entrar aqui.
CREATE OR REPLACE FUNCTION _ct_meses_faltam(c ct_contratos) RETURNS SETOF date LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT mes FROM _ct_meses_acabados(c, _ct_entrou(c)) WHERE NOT feito AND c.encerrado_em IS NULL ORDER BY mes
$$;
-- Tudo que foi pago: o que veio do SICAF pelo empenho, o que o Fundo Amazônia já leu e o que foi registrado à mão
CREATE OR REPLACE FUNCTION _ct_pagos(c ct_contratos) RETURNS TABLE (id uuid, origem text, nota text, data date, empenho text, liquido numeric, observacao text, por uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT g.id, g.origem, g.nota, g.data, g.empenho, g.valor - g.valor_anulado, g.observacao, g.por FROM ct_pagamentos g
   WHERE g.anulado_em IS NULL AND (g.contrato_id = c.id OR (g.origem = 'sicaf' AND EXISTS (SELECT 1 FROM ct_empenhos k WHERE k.contrato_id = c.id AND k.ativo AND k.empenho = g.empenho)))
  UNION ALL
  SELECT NULL, 'fa', f.nota, f.data, f.empenho, f.valor - f.valor_anulado, NULL, NULL FROM fa_pagamentos f JOIN ct_empenhos k ON k.contrato_id = c.id AND k.ativo AND k.empenho = f.empenho
   WHERE NOT EXISTS (SELECT 1 FROM ct_pagamentos g WHERE g.origem = 'sicaf' AND g.nota = f.nota)
$$;
-- Contratado, recebido e pago. a_pagar (recebido e ainda não pago) só sai quando os dois lados são conhecidos por inteiro: senão é nulo, nunca um número pela metade.
CREATE OR REPLACE FUNCTION _ct_dinheiro(c ct_contratos) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_rec numeric; v_pago numeric; v_inteiro boolean; v_sabe boolean := c.pago_antes IS NOT NULL OR coalesce(c.inicio >= _ct_entrou(c), false);
BEGIN
  SELECT coalesce(c.pago_antes, 0) + coalesce(sum(liquido), 0) INTO v_pago FROM _ct_pagos(c) WHERE data > coalesce(c.pago_ate, '-infinity');
  IF c.tipo = 'mensal' THEN
    SELECT sum(valor), count(*) = count(valor) INTO v_rec, v_inteiro FROM ct_meses WHERE contrato_id = c.id AND anulado_em IS NULL;
    v_inteiro := v_inteiro AND c.inicio IS NOT NULL AND NOT EXISTS (SELECT 1 FROM _ct_meses_acabados(c) WHERE NOT feito);
  ELSE
    SELECT CASE WHEN count(*) = count(i.preco) THEN sum(i.usado * i.preco) END, count(*) > 0 AND count(*) = count(i.preco) AND count(*) = count(i.usado_antes) INTO v_rec, v_inteiro FROM _ct_itens(c) i;
  END IF;
  RETURN jsonb_build_object('recebido', round(v_rec, 2), 'pago', v_pago, 'pago_antes', c.pago_antes, 'sabe_antes', v_sabe, 'inteiro', v_inteiro, 'empenhado', (SELECT sum(valor) FROM ct_empenhos WHERE contrato_id = c.id AND ativo),
    'a_pagar', CASE WHEN v_inteiro AND v_sabe THEN round(coalesce(v_rec, 0) - v_pago, 2) END);
END $$;
-- Até onde o contrato pode ir. base = valor inicial com os reajustes: aditivo e período novo não entram. Acréscimo e supressão não se compensam.
CREATE OR REPLACE FUNCTION _ct_limite(c ct_contratos) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s record; r jsonb := (SELECT jsonb_object_agg(codigo, valor) FROM ct_regras); v_cod text := CASE WHEN c.reforma THEN 'cresce_reforma' ELSE 'cresce' END; v_anos text := CASE WHEN c.lei = '8666' THEN 'anos_8666' ELSE 'anos' END; v_base numeric; v_pct numeric; v_menos numeric;
BEGIN
  SELECT coalesce(sum(acrescimo), 0) AS mais, coalesce(sum(supressao), 0) AS menos, coalesce(sum(valor_prazo), 0) AS prazo, coalesce(sum(reajuste), 0) AS reaj INTO s FROM ct_termos WHERE contrato_id = c.id AND anulado_em IS NULL;
  v_base := CASE WHEN c.valor_inicial IS NOT NULL THEN c.valor_inicial + s.reaj ELSE c.valor - s.prazo - s.mais + s.menos END; v_pct := (r->>v_cod)::numeric; v_menos := (r->>'encolhe')::numeric;
  RETURN jsonb_build_object('pct', v_pct, 'pct_menos', v_menos, 'base', v_base, 'suposto', c.valor_inicial IS NULL AND coalesce(c.inicio < _ct_entrou(c), true), 'cresceu', s.mais, 'encolheu', s.menos,
    'pode', greatest(0, round(v_base * v_pct / 100 - s.mais, 2)), 'pode_menos', greatest(0, round(v_base * v_menos / 100 - s.menos, 2)), 'anos', (r->>v_anos)::numeric,
    'fim_max', CASE WHEN c.tipo <> 'unica' THEN (c.inicio + make_interval(years => (r->>v_anos)::numeric::int))::date - 1 END,
    'conferido', (SELECT bool_and(conferido_em IS NOT NULL) FROM ct_regras WHERE codigo IN (v_cod, 'encolhe', v_anos)));
END $$;
-- Quanto ainda cabe de acréscimo em cada item, pela quantidade
CREATE OR REPLACE FUNCTION _ct_item_cresce(i ct_itens, p_pct numeric) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT greatest(0, (i.quantidade - coalesce(sum(x.quantidade), 0)) * p_pct / 100 - coalesce(sum(x.quantidade) FILTER (WHERE x.no_limite AND x.quantidade > 0), 0)) FROM ct_termo_itens x JOIN ct_termos t ON t.id = x.termo_id AND t.anulado_em IS NULL WHERE x.item_id = i.id
$$;
-- Já se recebeu alguma coisa: entrega ou mês conferido
CREATE OR REPLACE FUNCTION _ct_recebeu(p_contrato uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _ct_tem_entrega(p_contrato) OR EXISTS (SELECT 1 FROM ct_meses WHERE contrato_id = p_contrato AND anulado_em IS NULL)
$$;
-- Os passos da prorrogação, na ordem. A tela tem os mesmos códigos (o teste compara).
CREATE OR REPLACE FUNCTION _ct_passos() RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT ARRAY['edital', 'empresa', 'preco', 'credito', 'regular', 'juridico'] $$;

-- O que entra na linha da lista, para quem não é só resumo
CREATE OR REPLACE FUNCTION _ct_andamento(c ct_contratos) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('meses_falta', (SELECT count(*) FROM _ct_meses_faltam(c)), 'mes_falta', (SELECT min(x) FROM _ct_meses_faltam(c) x),
    'problemas', (SELECT count(*) FROM ct_ocorrencias o WHERE o.contrato_id = c.id AND o.anulada_em IS NULL AND o.resolvida_em IS NULL), 'problema_prazo', (SELECT min(o.prazo) FROM ct_ocorrencias o WHERE o.contrato_id = c.id AND o.anulada_em IS NULL AND o.resolvida_em IS NULL),
    'prorroga', (SELECT jsonb_build_object('decisao', p.decisao, 'faltam', cardinality(_ct_passos()) - (SELECT count(*) FROM jsonb_object_keys(p.passos))) FROM ct_prorrogacoes p WHERE p.contrato_id = c.id AND p.fim = c.fim),
    'empenhos', (SELECT coalesce(jsonb_agg(k.empenho ORDER BY k.criado_em), '[]') FROM ct_empenhos k WHERE k.contrato_id = c.id AND k.ativo))
$$;
-- O que entra na ficha, para quem não é só resumo
CREATE OR REPLACE FUNCTION _ct_execucao(c ct_contratos, e ct_escopo) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('lei', c.lei, 'reforma', c.reforma, 'valor_inicial', c.valor_inicial, 'pago_antes', c.pago_antes, 'pago_ate', c.pago_ate, 'avaliacao', c.avaliacao, 'avaliacao_texto', c.avaliacao_texto, 'dinheiro', _ct_dinheiro(c), 'limite', _ct_limite(c),
    'cresce', (SELECT coalesce(jsonb_object_agg(i.id, trunc(_ct_item_cresce(i, (_ct_limite(c)->>'pct')::numeric), 3)), '{}') FROM ct_itens i WHERE i.contrato_id = c.id AND i.ativo),
    'meses_pendentes', (SELECT coalesce(jsonb_agg(x), '[]') FROM _ct_meses_faltam(c) x),
    'meses', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'mes', m.mes, 'situacao', m.situacao, 'valor', m.valor, 'nota', m.nota, 'observacao', m.observacao, 'por', (SELECT nome_completo FROM usuarios WHERE id = m.por), 'em', m.criado_em, 'meu', m.por = e.eu) ORDER BY m.mes DESC), '[]')
      FROM ct_meses m WHERE m.contrato_id = c.id AND m.anulado_em IS NULL),
    'ocorrencias', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'data', o.data, 'tipo', o.tipo, 'descricao', o.descricao, 'providencia', o.providencia, 'prazo', o.prazo, 'resolvida_em', o.resolvida_em, 'resolucao', o.resolucao, 'por', (SELECT nome_completo FROM usuarios WHERE id = o.por), 'meu', o.por = e.eu)
      || CASE WHEN o.anulada_em IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('anulada', coalesce(o.anulada_motivo, '')) END ORDER BY (o.resolvida_em IS NOT NULL OR o.anulada_em IS NOT NULL), o.data DESC, o.criado_em DESC), '[]') FROM ct_ocorrencias o WHERE o.contrato_id = c.id),
    'empenhado', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'empenho', k.empenho, 'valor', k.valor, 'paga', k.paga, 'pago', (SELECT coalesce(sum(g.liquido), 0) FROM _ct_pagos(c) g WHERE g.empenho = k.empenho)) ORDER BY k.criado_em), '[]') FROM ct_empenhos k WHERE k.contrato_id = c.id AND k.ativo),
    'pagamentos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'origem', g.origem, 'nota', g.nota, 'data', g.data, 'empenho', g.empenho, 'valor', g.liquido, 'observacao', g.observacao, 'ja_contado', coalesce(g.data <= c.pago_ate, false),
        'repetido', g.origem = 'mao' AND EXISTS (SELECT 1 FROM _ct_pagos(c) z WHERE z.origem <> 'mao' AND z.liquido = g.liquido AND abs(z.data - g.data) <= 15)) ORDER BY g.data DESC, g.nota DESC), '[]') FROM _ct_pagos(c) g),
    'sicaf_ate', (SELECT max(m.periodo_fim) FROM ct_importacoes m WHERE m.id IN (SELECT g.importacao_id FROM ct_pagamentos g JOIN ct_empenhos k ON k.empenho = g.empenho AND k.ativo WHERE k.contrato_id = c.id AND g.origem = 'sicaf')),
    'termos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'numero', t.numero, 'data', t.data, 'fim_antes', t.fim_antes, 'fim', t.fim, 'valor_prazo', t.valor_prazo, 'acrescimo', t.acrescimo, 'supressao', t.supressao, 'reajuste', t.reajuste, 'valor_mensal', t.valor_mensal, 'fora', to_jsonb(t.fora), 'justificativa', t.justificativa,
        'observacao', t.observacao, 'por', (SELECT nome_completo FROM usuarios WHERE id = t.por), 'anulado', CASE WHEN t.anulado_em IS NOT NULL THEN coalesce(t.anulado_motivo, '') END,
        'itens', (SELECT coalesce(jsonb_agg(jsonb_build_object('item', i.descricao, 'quantidade', x.quantidade, 'unidade', i.unidade, 'por_valor', i.por_valor) ORDER BY i.ordem), '[]') FROM ct_termo_itens x JOIN ct_itens i ON i.id = x.item_id WHERE x.termo_id = t.id)) ORDER BY t.criado_em DESC), '[]') FROM ct_termos t WHERE t.contrato_id = c.id),
    'prorrogacao', (SELECT jsonb_build_object('fim', p.fim, 'decisao', p.decisao, 'motivo', p.motivo, 'em', p.em, 'por', (SELECT nome_completo FROM usuarios WHERE id = p.por),
        'passos', (SELECT coalesce(jsonb_object_agg(k, jsonb_build_object('em', v->>'em', 'nota', v->>'nota', 'por', (SELECT nome_completo FROM usuarios WHERE id = (v->>'por')::uuid))), '{}') FROM jsonb_each(p.passos) z(k, v))) FROM ct_prorrogacoes p WHERE p.contrato_id = c.id AND p.fim = c.fim))
$$;

-- ── Gravar: mês ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _ct_mes_nome(p date) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT (ARRAY['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'])[extract(month FROM p)::int] || ' de ' || extract(year FROM p)
$$;
-- p: { situacao, valor, nota, observacao, motivo }. motivo: só para corrigir um mês já conferido.
CREATE OR REPLACE FUNCTION ct_mes(p_contrato uuid, p_mes text, p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); c ct_contratos := _ct_exigir(p_contrato, e, true); m ct_meses; a ct_meses; v_motivo text := _pat_txt(p->>'motivo');
BEGIN
  IF c.tipo <> 'mensal' THEN RAISE EXCEPTION 'contratos: Só contrato de todo mês tem conferência do mês.'; END IF;
  m.mes := date_trunc('month', _ct_data(left(coalesce(p_mes, ''), 7) || '-01', 'Mês'))::date;
  IF m.mes < date_trunc('month', c.inicio) THEN RAISE EXCEPTION 'contratos: O contrato começou em %.', _ct_br(c.inicio); END IF;
  IF m.mes > least(c.fim, c.encerrado_em) THEN RAISE EXCEPTION 'contratos: O contrato já tinha acabado nesse mês.'; END IF;
  IF least((m.mes + interval '1 month')::date - 1, c.fim, c.encerrado_em) >= _tarefa_hoje() THEN RAISE EXCEPTION 'contratos: O mês de % ainda não acabou.', _ct_mes_nome(m.mes); END IF;
  m.situacao := coalesce(p->>'situacao', ''); m.nota := _pat_txt(p->>'nota'); m.observacao := nullif(btrim(p->>'observacao'), '');
  IF m.situacao NOT IN ('ok', 'ressalva', 'nao') THEN RAISE EXCEPTION 'contratos: Diga como foi o serviço no mês.'; END IF;
  IF m.situacao <> 'ok' AND length(coalesce(m.observacao, '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga o que faltou.'; END IF;
  IF length(m.nota) > 60 OR length(m.observacao) > 1000 THEN RAISE EXCEPTION 'contratos: Um dos textos está comprido demais.'; END IF;
  m.valor := coalesce(_ct_numero(p->>'valor', 'Valor do mês'), CASE m.situacao WHEN 'ok' THEN c.valor_mensal WHEN 'nao' THEN 0 END);
  SELECT * INTO a FROM ct_meses WHERE contrato_id = c.id AND mes = m.mes AND anulado_em IS NULL;
  IF FOUND THEN
    IF a.por = e.eu AND (a.situacao, a.valor, a.nota, a.observacao) IS NOT DISTINCT FROM (m.situacao, m.valor, m.nota, m.observacao) THEN RETURN a.id; END IF;   -- envio repetido
    IF v_motivo IS NULL THEN RAISE EXCEPTION 'contratos: O mês de % já foi conferido. Atualize a página.', _ct_mes_nome(m.mes); END IF;
    IF a.por IS DISTINCT FROM e.eu AND NOT e.gere THEN RAISE EXCEPTION 'contratos: Só quem conferiu ou quem cuida dos contratos corrige este mês.' USING ERRCODE = '42501'; END IF;
    IF length(v_motivo) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está corrigindo.'; END IF;
    UPDATE ct_meses SET anulado_em = now(), anulado_por = e.eu, anulado_motivo = v_motivo WHERE id = a.id;
  END IF;
  INSERT INTO ct_meses (contrato_id, mes, situacao, valor, nota, observacao, por) VALUES (c.id, m.mes, m.situacao, m.valor, m.nota, m.observacao, e.eu) RETURNING id INTO m.id;
  UPDATE ct_arquivos SET de = m.id WHERE de = a.id;
  PERFORM _ct_evento(c.id, CASE WHEN a.id IS NULL THEN 'conferiu ' ELSE 'corrigiu a conferência de ' END || _ct_mes_nome(m.mes) || ': ' || CASE m.situacao WHEN 'ok' THEN 'serviço feito' WHEN 'ressalva' THEN 'feito com ressalva' ELSE 'não foi feito' END || coalesce(', R$ ' || _ct_num(m.valor, 2), '') || coalesce(', nota ' || m.nota, '') || coalesce('. ' || left(m.observacao, 300), ''), v_motivo);
  RETURN m.id;
END $$;

-- ── Gravar: problema ────────────────────────────────────────
CREATE OR REPLACE FUNCTION ct_ocorrencia(p_id uuid, p_contrato uuid, p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); c ct_contratos := _ct_exigir(p_contrato, e, true); v_data date := coalesce(_ct_data(p->>'data', 'Quando foi'), _tarefa_hoje()); v_prazo date := _ct_data(p->>'prazo', 'Prazo'); v_oque text := btrim(coalesce(p->>'descricao', '')); v_prov text := nullif(btrim(p->>'providencia'), '');
BEGIN
  IF p_id IS NULL THEN RAISE EXCEPTION 'contratos: Atualize a página e tente de novo.'; END IF;
  IF EXISTS (SELECT 1 FROM ct_ocorrencias WHERE id = p_id) THEN RETURN p_id; END IF;
  IF coalesce(p->>'tipo', '') NOT IN ('atraso', 'qualidade', 'quantidade', 'pessoal', 'documento', 'outro') THEN RAISE EXCEPTION 'contratos: Diga que tipo de problema é.'; END IF;
  IF length(v_oque) NOT BETWEEN 5 AND 2000 THEN RAISE EXCEPTION 'contratos: Conte o que aconteceu, em até 2.000 letras.'; END IF;
  IF length(v_prov) > 1000 THEN RAISE EXCEPTION 'contratos: A providência vai até 1.000 letras.'; END IF;
  IF v_data > _tarefa_hoje() OR v_data < c.inicio THEN RAISE EXCEPTION 'contratos: Confira a data: vai do início do contrato até hoje.'; END IF;
  IF v_prazo < v_data THEN RAISE EXCEPTION 'contratos: O prazo vem depois do que aconteceu.'; END IF;
  INSERT INTO ct_ocorrencias (id, contrato_id, data, tipo, descricao, providencia, prazo, por) VALUES (p_id, c.id, v_data, p->>'tipo', v_oque, v_prov, v_prazo, e.eu);
  PERFORM _ct_evento(c.id, 'registrou um problema de ' || _ct_br(v_data) || ': ' || left(v_oque, 300));
  PERFORM _ct_avisar(ARRAY(SELECT usuario_id FROM ct_pessoas WHERE contrato_id = c.id AND ate IS NULL AND papel LIKE 'gestor%'), 'ct_ocorrencia', 'Problema registrado no ' || _ct_nome(c), 'Abra o contrato para ver o que aconteceu e a providência pedida.', c.id);
  RETURN p_id;
END $$;
CREATE OR REPLACE FUNCTION _ct_ocorrencia(p_id uuid, e ct_escopo) RETURNS ct_ocorrencias LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o ct_ocorrencias;
BEGIN
  SELECT * INTO o FROM ct_ocorrencias WHERE id = p_id; PERFORM _ct_exigir(o.contrato_id, e, true);
  SELECT * INTO o FROM ct_ocorrencias WHERE id = p_id;
  IF o.anulada_em IS NOT NULL THEN RAISE EXCEPTION 'contratos: Este registro já foi anulado.'; END IF;
  RETURN o;
END $$;
-- p: { providencia, prazo } muda a providência; { resolvida_em, resolucao } resolve; { reabrir: motivo } abre de novo
CREATE OR REPLACE FUNCTION ct_ocorrencia_andar(p_id uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); o ct_ocorrencias := _ct_ocorrencia(p_id, e); v_em date; v_txt text;
BEGIN
  IF p ? 'reabrir' THEN
    IF o.resolvida_em IS NULL THEN RETURN; END IF;
    IF length(coalesce(_pat_txt(p->>'reabrir'), '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está reabrindo.'; END IF;
    UPDATE ct_ocorrencias SET resolvida_em = NULL, resolvida_por = NULL, resolucao = NULL WHERE id = o.id;
    PERFORM _ct_evento(o.contrato_id, 'reabriu o problema de ' || _ct_br(o.data), p->>'reabrir'); RETURN;
  END IF;
  IF o.resolvida_em IS NOT NULL THEN RAISE EXCEPTION 'contratos: Este problema já foi resolvido. Atualize a página.'; END IF;
  IF p ? 'resolucao' THEN
    v_em := coalesce(_ct_data(p->>'resolvida_em', 'Resolvido em'), _tarefa_hoje()); v_txt := btrim(coalesce(p->>'resolucao', ''));
    IF length(v_txt) NOT BETWEEN 5 AND 1000 THEN RAISE EXCEPTION 'contratos: Diga como foi resolvido.'; END IF;
    IF v_em > _tarefa_hoje() OR v_em < o.data THEN RAISE EXCEPTION 'contratos: Confira a data: vai de % até hoje.', _ct_br(o.data); END IF;
    UPDATE ct_ocorrencias SET resolvida_em = v_em, resolvida_por = e.eu, resolucao = v_txt WHERE id = o.id;
    PERFORM _ct_evento(o.contrato_id, 'resolveu o problema de ' || _ct_br(o.data) || ': ' || left(v_txt, 300)); RETURN;
  END IF;
  v_txt := nullif(btrim(p->>'providencia'), ''); v_em := _ct_data(p->>'prazo', 'Prazo');
  IF length(v_txt) > 1000 THEN RAISE EXCEPTION 'contratos: A providência vai até 1.000 letras.'; END IF;
  IF v_em < o.data THEN RAISE EXCEPTION 'contratos: O prazo vem depois do que aconteceu.'; END IF;
  IF (v_txt, v_em) IS NOT DISTINCT FROM (o.providencia, o.prazo) THEN RETURN; END IF;
  UPDATE ct_ocorrencias SET providencia = v_txt, prazo = v_em WHERE id = o.id;
  PERFORM _ct_evento(o.contrato_id, 'mudou a providência do problema de ' || _ct_br(o.data) || coalesce(': ' || left(v_txt, 300), '') || coalesce(', prazo ' || _ct_br(v_em), ''));
END $$;
CREATE OR REPLACE FUNCTION ct_ocorrencia_anular(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); o ct_ocorrencias := _ct_ocorrencia(p_id, e);
BEGIN
  IF o.por IS DISTINCT FROM e.eu AND NOT e.gere THEN RAISE EXCEPTION 'contratos: Só quem registrou ou quem cuida dos contratos anula este registro.' USING ERRCODE = '42501'; END IF;
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está anulando.'; END IF;
  UPDATE ct_ocorrencias SET anulada_em = now(), anulada_por = e.eu, anulada_motivo = btrim(p_motivo) WHERE id = o.id;
  PERFORM _ct_evento(o.contrato_id, 'anulou o registro do problema de ' || _ct_br(o.data), p_motivo);
END $$;

-- ── Gravar: empenho e pagamento (só quem cuida dos contratos) ──
-- Um empenho é de um contrato só. Repetir completa o valor e quem paga.
CREATE OR REPLACE FUNCTION ct_empenho(p_contrato uuid, p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); c ct_contratos := _ct_exigir(p_contrato, e); v_emp text := regexp_replace(regexp_replace(coalesce(p->>'empenho', ''), '\D', '', 'g'), '^(\d{10})(\d{4})$', '\1/\2'); v_valor numeric := _ct_numero(p->>'valor', 'Valor empenhado'); v_paga text := nullif(p->>'paga', ''); o ct_contratos; v uuid;
BEGIN
  IF v_emp !~ '^\d{10}/\d{4}$' THEN RAISE EXCEPTION 'contratos: Escreva o empenho como no SICAF: 10 números, barra e o ano.'; END IF;
  IF v_valor = 0 THEN v_valor := NULL; END IF;
  IF v_paga IS NOT NULL AND v_paga <> 'sema' AND NOT EXISTS (SELECT 1 FROM projetos_institucionais WHERE codigo = v_paga) THEN RAISE EXCEPTION 'contratos: Escolha quem paga na lista.'; END IF;
  SELECT z.* INTO o FROM ct_empenhos k JOIN ct_contratos z ON z.id = k.contrato_id WHERE k.empenho = v_emp AND k.ativo;
  IF o.id = c.id THEN
    UPDATE ct_empenhos SET valor = coalesce(v_valor, valor), paga = coalesce(v_paga, paga) WHERE empenho = v_emp AND ativo RETURNING id INTO v; RETURN v;
  ELSIF o.id IS NOT NULL THEN RAISE EXCEPTION 'contratos: O empenho % já está no %.', v_emp, _ct_nome(o); END IF;
  INSERT INTO ct_empenhos (contrato_id, empenho, valor, paga, por) VALUES (c.id, v_emp, v_valor, v_paga, e.eu) RETURNING id INTO v;
  PERFORM _ct_evento(c.id, 'ligou o empenho ' || v_emp || coalesce(', de R$ ' || _ct_num(v_valor, 2), ''));
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION ct_empenho_tirar(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); k ct_empenhos;
BEGIN
  SELECT * INTO k FROM ct_empenhos WHERE id = p_id AND ativo; PERFORM _ct_exigir(k.contrato_id, e);
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está tirando.'; END IF;
  UPDATE ct_empenhos SET ativo = false WHERE id = k.id;
  PERFORM _ct_evento(k.contrato_id, 'tirou o empenho ' || k.empenho || ' e os pagamentos dele', p_motivo);
END $$;
CREATE OR REPLACE FUNCTION ct_pagamento(p_id uuid, p_contrato uuid, p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); c ct_contratos := _ct_exigir(p_contrato, e); v_data date := _ct_data(p->>'data', 'Quando foi pago'); v_valor numeric := _ct_numero(p->>'valor', 'Valor pago'); v_nota text := _pat_txt(p->>'nota'); v_obs text := _pat_txt(p->>'observacao');
BEGIN
  IF p_id IS NULL THEN RAISE EXCEPTION 'contratos: Atualize a página e tente de novo.'; END IF;
  IF EXISTS (SELECT 1 FROM ct_pagamentos WHERE id = p_id) THEN RETURN p_id; END IF;
  IF v_data IS NULL OR v_data > _tarefa_hoje() THEN RAISE EXCEPTION 'contratos: Diga quando foi pago, até hoje.'; END IF;
  IF v_data < c.inicio THEN RAISE EXCEPTION 'contratos: O contrato começou em %. Confira a data.', _ct_br(c.inicio); END IF;
  IF coalesce(v_valor, 0) <= 0 THEN RAISE EXCEPTION 'contratos: Diga quanto foi pago.'; END IF;
  IF length(v_nota) > 60 OR length(v_obs) > 400 THEN RAISE EXCEPTION 'contratos: Um dos textos está comprido demais.'; END IF;
  INSERT INTO ct_pagamentos (id, origem, contrato_id, nota, data, valor, observacao, por) VALUES (p_id, 'mao', c.id, v_nota, v_data, v_valor, v_obs, e.eu);
  PERFORM _ct_evento(c.id, 'registrou o pagamento de ' || _ct_br(v_data) || ', R$ ' || _ct_num(v_valor, 2) || coalesce(', nota ' || v_nota, ''));
  RETURN p_id;
END $$;
CREATE OR REPLACE FUNCTION ct_pagamento_anular(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); g ct_pagamentos;
BEGIN
  SELECT * INTO g FROM ct_pagamentos WHERE id = p_id AND origem = 'mao'; PERFORM _ct_exigir(g.contrato_id, e);
  IF g.anulado_em IS NOT NULL THEN RAISE EXCEPTION 'contratos: Este pagamento já foi anulado.'; END IF;
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está anulando.'; END IF;
  UPDATE ct_pagamentos SET anulado_em = now(), anulado_por = e.eu, anulado_motivo = btrim(p_motivo) WHERE id = g.id;
  PERFORM _ct_evento(g.contrato_id, 'anulou o pagamento de ' || _ct_br(g.data) || ', R$ ' || _ct_num(g.valor, 2), p_motivo);
END $$;
-- Relatório do SICAF, já lido e somado no navegador (js/fundo-amazonia-sicaf.js). Chegam só os pagamentos de empenho ligado a contrato; o resto nem sai do computador.
-- p: { exercicio, fonte, periodo_fim, arquivo, lidos, ligar: { empenho: contrato }, pagamentos: [{ nota, data, empenho, valor, valor_anulado }] }
CREATE OR REPLACE FUNCTION ct_sicaf(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); v_ex int; v_fonte text := p->>'fonte'; v_fim date := _ct_data(p->>'periodo_fim', 'Período'); v_ult date; v_id uuid; k text; n int; v_novos int := 0; v_mudou int := 0; v_contratos int := 0; v_antes jsonb; v_fora jsonb; r record;
BEGIN
  v_ex := _ct_numero(p->>'exercicio', 'Exercício', 2100)::int;
  IF v_ex IS NULL OR v_fim IS NULL OR coalesce(v_fonte, '') !~ '^\d{8}$' OR jsonb_typeof(p->'pagamentos') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'contratos: O relatório veio sem exercício, fonte ou período.'; END IF;
  IF jsonb_array_length(p->'pagamentos') > 5000 THEN RAISE EXCEPTION 'contratos: O relatório tem pagamentos demais para uma vez.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('ct_sicaf'));
  SELECT max(periodo_fim) INTO v_ult FROM ct_importacoes WHERE exercicio = v_ex AND fonte = v_fonte;
  IF v_ult > v_fim THEN RAISE EXCEPTION 'contratos: Já foi lido um relatório mais novo desta fonte, até %.', _ct_br(v_ult); END IF;
  FOR k IN SELECT jsonb_object_keys(coalesce(p->'ligar', '{}')) LOOP PERFORM ct_empenho((p->'ligar'->>k)::uuid, jsonb_build_object('empenho', k)); END LOOP;
  SELECT count(*) INTO n FROM jsonb_array_elements(p->'pagamentos') x JOIN ct_empenhos z ON z.empenho = x->>'empenho' AND z.ativo;
  INSERT INTO ct_importacoes (exercicio, fonte, periodo_fim, arquivo, lidos, usados, por) VALUES (v_ex, v_fonte, v_fim, left(p->>'arquivo', 200), coalesce((p->>'lidos')::int, n), n, e.eu) RETURNING id INTO v_id;
  -- quanto valia cada nota antes desta leitura, para contar só o que é novidade
  SELECT coalesce(jsonb_object_agg(g.nota, g.valor - g.valor_anulado), '{}') INTO v_antes FROM ct_pagamentos g WHERE g.origem = 'sicaf' AND g.nota IN (SELECT x->>'nota' FROM jsonb_array_elements(p->'pagamentos') x);
  INSERT INTO ct_pagamentos (origem, nota, data, empenho, valor, valor_anulado, importacao_id, por)
  SELECT 'sicaf', x->>'nota', (x->>'data')::date, x->>'empenho', (x->>'valor')::numeric, coalesce((x->>'valor_anulado')::numeric, 0), v_id, e.eu FROM jsonb_array_elements(p->'pagamentos') x JOIN ct_empenhos z ON z.empenho = x->>'empenho' AND z.ativo
    ON CONFLICT (nota) WHERE origem = 'sicaf' DO UPDATE SET data = excluded.data, empenho = excluded.empenho, valor = excluded.valor, valor_anulado = excluded.valor_anulado, importacao_id = excluded.importacao_id;
  FOR r IN SELECT z.contrato_id AS contrato, count(*) FILTER (WHERE NOT v_antes ? g.nota) AS novos, count(*) FILTER (WHERE v_antes ? g.nota AND (v_antes->>g.nota)::numeric <> g.valor - g.valor_anulado) AS mudou, sum(g.valor - g.valor_anulado - coalesce((v_antes->>g.nota)::numeric, 0)) AS s
      FROM ct_pagamentos g JOIN ct_empenhos z ON z.empenho = g.empenho AND z.ativo WHERE g.importacao_id = v_id GROUP BY z.contrato_id LOOP
    v_novos := v_novos + r.novos; v_mudou := v_mudou + r.mudou; v_contratos := v_contratos + 1;
    CONTINUE WHEN r.novos + r.mudou = 0;
    PERFORM _ct_evento(r.contrato, 'leu o SICAF até ' || _ct_br(v_fim) || ': ' || CASE WHEN r.novos + r.mudou = 1 THEN '1 pagamento novo ou corrigido' ELSE r.novos + r.mudou || ' pagamentos novos ou corrigidos' END || ', R$ ' || _ct_num(r.s, 2));
  END LOOP;
  -- pagamento que estava aqui e sumiu do relatório novo: avisa, não apaga
  SELECT coalesce(jsonb_agg(g.nota ORDER BY g.nota), '[]') INTO v_fora FROM ct_pagamentos g JOIN ct_importacoes m ON m.id = g.importacao_id JOIN ct_empenhos z ON z.empenho = g.empenho AND z.ativo WHERE g.origem = 'sicaf' AND m.exercicio = v_ex AND m.fonte = v_fonte AND m.id <> v_id;
  RETURN jsonb_build_object('pagamentos', n, 'novos', v_novos, 'mudaram', v_mudou, 'contratos', v_contratos, 'fora', v_fora);
END $$;

-- ── Gravar: termo aditivo ou apostila ───────────────────────
-- p: { numero, data, fim, valor_prazo, sentido: aumenta|diminui, periodo_novo, itens: { id: quantidade }, valor, reajuste, valor_mensal, justificativa, observacao }
-- valor: em reais, o que muda na quantidade; em branco, sai do preço dos itens. periodo_novo: a quantidade é do prazo novo e não conta no limite.
CREATE OR REPLACE FUNCTION ct_termo(p_id uuid, p_contrato uuid, p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); c ct_contratos := _ct_exigir(p_contrato, e); t ct_termos; l jsonb := _ct_limite(c); i ct_itens; k text; n numeric; v_usado numeric; v_soma numeric; v_valor numeric := _ct_numero(p->>'valor', 'Valor'); v_sem boolean := false; v_passa boolean := false;
  v_menos boolean := coalesce(p->>'sentido' = 'diminui', false); v_novo boolean; v_itens jsonb := '{}'; v_mudou text[] := '{}'; v_base numeric; v_ref text[] := '{}';
BEGIN
  IF p_id IS NULL THEN RAISE EXCEPTION 'contratos: Atualize a página e tente de novo.'; END IF;
  IF EXISTS (SELECT 1 FROM ct_termos WHERE id = p_id) THEN RETURN p_id; END IF;
  IF c.encerrado_em IS NOT NULL THEN RAISE EXCEPTION 'contratos: Este contrato está encerrado. Reabra antes de registrar o termo.'; END IF;
  t.numero := _pat_txt(p->>'numero'); t.data := _ct_data(p->>'data', 'Assinado em'); t.fim := _ct_data(p->>'fim', 'Novo fim'); t.justificativa := nullif(btrim(p->>'justificativa'), ''); t.observacao := nullif(btrim(p->>'observacao'), '');
  IF length(coalesce(t.numero, '')) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'contratos: Diga que termo é, como "1º termo aditivo".'; END IF;
  IF t.data IS NULL OR t.data > _tarefa_hoje() THEN RAISE EXCEPTION 'contratos: Diga quando o termo foi assinado, até hoje.'; END IF;
  IF t.data < c.inicio THEN RAISE EXCEPTION 'contratos: O contrato começou em %. Confira a data.', _ct_br(c.inicio); END IF;
  IF length(t.justificativa) > 1000 OR length(t.observacao) > 600 THEN RAISE EXCEPTION 'contratos: Um dos textos está comprido demais.'; END IF;
  IF t.fim IS NOT NULL THEN
    IF c.fim IS NULL THEN RAISE EXCEPTION 'contratos: O contrato está sem data de fim. Complete o cadastro antes.'; END IF;
    IF t.fim <= c.fim THEN RAISE EXCEPTION 'contratos: O novo fim vem depois de %.', _ct_br(c.fim); END IF;
    t.fim_antes := c.fim; v_mudou := v_mudou || ('fim em ' || _ct_br(t.fim) || ', antes ' || _ct_br(c.fim));
  END IF;
  v_novo := t.fim IS NOT NULL AND NOT v_menos AND coalesce((p->>'periodo_novo')::boolean, false);
  FOR k IN SELECT jsonb_object_keys(coalesce(p->'itens', '{}')) LOOP
    n := _ct_numero(p->'itens'->>k, 'Quanto muda'); CONTINUE WHEN coalesce(n, 0) = 0;
    SELECT * INTO i FROM ct_itens WHERE id = k::uuid AND contrato_id = c.id AND ativo FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'contratos: Um dos itens não está mais no contrato. Atualize a página.'; END IF;
    SELECT z.usado INTO v_usado FROM _ct_itens(c) z WHERE z.id = i.id;
    IF v_menos AND i.quantidade - n < v_usado THEN RAISE EXCEPTION 'contratos: De %, já foram usados %. Não dá para diminuir tanto.', i.descricao, _ct_qtd(i, v_usado); END IF;
    IF v_menos AND i.quantidade - n <= 0 THEN RAISE EXCEPTION 'contratos: % ficaria sem nada. Para tirar o item, use a ficha dele.', i.descricao; END IF;
    v_passa := v_passa OR (NOT v_menos AND NOT v_novo AND n > _ct_item_cresce(i, (l->>'pct')::numeric));
    IF v_menos THEN n := -n; END IF;
    UPDATE ct_itens SET quantidade = quantidade + n, versao = versao + 1, atualizado_em = now() WHERE id = i.id;
    v_itens := v_itens || jsonb_build_object(i.id, n); v_soma := coalesce(v_soma, 0) + abs(n) * coalesce(i.preco, 0); v_sem := v_sem OR i.preco IS NULL;
    v_mudou := v_mudou || (CASE WHEN n > 0 THEN 'mais ' ELSE 'menos ' END || _ct_qtd(i, abs(n)) || ' de ' || i.descricao);
  END LOOP;
  IF v_valor IS NULL AND v_soma IS NOT NULL THEN
    IF v_sem AND c.valor IS NOT NULL THEN RAISE EXCEPTION 'contratos: Diga em reais quanto muda: há item sem preço.'; END IF;
    v_valor := CASE WHEN NOT v_sem THEN v_soma END;
  END IF;
  v_valor := coalesce(v_valor, 0); t.valor_prazo := coalesce(_ct_numero(p->>'valor_prazo', 'Valor do período novo'), 0); t.reajuste := coalesce(_ct_numero(p->>'reajuste', 'Reajuste'), 0); t.valor_mensal := _ct_numero(p->>'valor_mensal', 'Novo valor por mês'); t.acrescimo := 0; t.supressao := 0;
  IF t.valor_prazo > 0 AND t.fim IS NULL THEN RAISE EXCEPTION 'contratos: Valor do período novo só existe quando o prazo muda.'; END IF;
  IF v_novo THEN t.valor_prazo := t.valor_prazo + v_valor; ELSIF v_menos THEN t.supressao := v_valor; ELSE t.acrescimo := v_valor; END IF;
  IF t.valor_mensal IS NOT DISTINCT FROM c.valor_mensal THEN t.valor_mensal := NULL; END IF;
  IF t.valor_mensal IS NOT NULL THEN t.valor_mensal_antes := c.valor_mensal; END IF;
  IF t.fim IS NULL AND v_itens = '{}' AND t.acrescimo + t.supressao + t.reajuste = 0 AND t.valor_mensal IS NULL THEN RAISE EXCEPTION 'contratos: Diga o que o termo muda: prazo, quantidade, valor ou reajuste.'; END IF;
  IF t.supressao > c.valor THEN RAISE EXCEPTION 'contratos: O contrato não pode diminuir mais do que vale.'; END IF;
  -- o que passa da referência da lei
  v_base := (l->>'base')::numeric + t.reajuste;
  v_passa := CASE WHEN v_base > 0 AND t.acrescimo > 0 THEN (l->>'cresceu')::numeric + t.acrescimo > v_base * (l->>'pct')::numeric / 100 + 0.01 ELSE v_passa END;   -- sem valor, vale a quantidade do item
  IF v_passa THEN t.fora := t.fora || 'cresce'::text; v_ref := v_ref || ('o acréscimo passa de ' || _ct_num((l->>'pct')::numeric) || '%'); END IF;
  IF v_base > 0 AND t.supressao > 0 AND (l->>'encolheu')::numeric + t.supressao > v_base * (l->>'pct_menos')::numeric / 100 + 0.01 THEN t.fora := t.fora || 'encolhe'::text; v_ref := v_ref || ('a redução passa de ' || _ct_num((l->>'pct_menos')::numeric) || '%'); END IF;
  IF t.fim > (l->>'fim_max')::date THEN t.fora := t.fora || 'prazo'::text; v_ref := v_ref || ('o prazo passa de ' || _ct_num((l->>'anos')::numeric) || ' anos'); END IF;
  IF t.fim IS NOT NULL AND t.data > c.fim THEN t.fora := t.fora || 'vencido'::text; v_ref := v_ref || 'o termo foi assinado depois de o contrato vencer'::text; END IF;
  t.fora := coalesce(t.fora, '{}');
  IF cardinality(t.fora) > 0 AND length(coalesce(t.justificativa, '')) < 20 THEN RAISE EXCEPTION 'contratos: Fora da referência da lei: %. Se foi autorizado, escreva a justificativa, com o parecer.', array_to_string(v_ref, '; '); END IF;
  IF t.acrescimo > 0 THEN v_mudou := v_mudou || ('acréscimo de R$ ' || _ct_num(t.acrescimo, 2)); END IF; IF t.supressao > 0 THEN v_mudou := v_mudou || ('redução de R$ ' || _ct_num(t.supressao, 2)); END IF;
  IF t.valor_prazo > 0 THEN v_mudou := v_mudou || ('R$ ' || _ct_num(t.valor_prazo, 2) || ' do período novo'); END IF; IF t.reajuste > 0 THEN v_mudou := v_mudou || ('reajuste de R$ ' || _ct_num(t.reajuste, 2)); END IF;
  IF t.valor_mensal IS NOT NULL THEN v_mudou := v_mudou || ('R$ ' || _ct_num(t.valor_mensal, 2) || ' por mês' || coalesce(', antes R$ ' || _ct_num(t.valor_mensal_antes, 2), '')); END IF;
  INSERT INTO ct_termos (id, contrato_id, numero, data, fim_antes, fim, valor_prazo, acrescimo, supressao, reajuste, valor_mensal_antes, valor_mensal, fora, justificativa, observacao, por)
    VALUES (p_id, c.id, t.numero, t.data, t.fim_antes, t.fim, t.valor_prazo, t.acrescimo, t.supressao, t.reajuste, t.valor_mensal_antes, t.valor_mensal, t.fora, t.justificativa, t.observacao, e.eu);
  INSERT INTO ct_termo_itens (termo_id, item_id, quantidade, no_limite) SELECT p_id, x.key::uuid, x.value::numeric, NOT v_novo FROM jsonb_each_text(v_itens) x;
  UPDATE ct_contratos SET fim = coalesce(t.fim, fim), valor = valor + t.valor_prazo + t.acrescimo - t.supressao + t.reajuste, valor_mensal = coalesce(t.valor_mensal, valor_mensal), versao = versao + 1, atualizado_em = now() WHERE id = c.id;
  PERFORM _ct_evento(c.id, 'registrou o ' || t.numero || ', assinado em ' || _ct_br(t.data) || ': ' || array_to_string(v_mudou, '; '), t.justificativa);
  PERFORM _ct_avisar(ARRAY(SELECT usuario_id FROM ct_pessoas WHERE contrato_id = c.id AND ate IS NULL), 'ct_termo', 'Termo registrado no ' || _ct_nome(c), CASE WHEN t.fim IS NOT NULL THEN 'O contrato agora vai até ' || _ct_br(t.fim) || '.' ELSE 'Mudou a quantidade ou o valor do contrato.' END || ' Abra para ver.', c.id);
  RETURN p_id;
END $$;
-- Desfaz o último termo, e só ele: o que veio antes serviu de base para o seguinte
CREATE OR REPLACE FUNCTION ct_termo_anular(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); t ct_termos; c ct_contratos; x record;
BEGIN
  SELECT * INTO t FROM ct_termos WHERE id = p_id; c := _ct_exigir(t.contrato_id, e);
  IF t.anulado_em IS NOT NULL THEN RAISE EXCEPTION 'contratos: Este termo já foi anulado.'; END IF;
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está anulando.'; END IF;
  IF EXISTS (SELECT 1 FROM ct_termos WHERE contrato_id = c.id AND anulado_em IS NULL AND criado_em > t.criado_em) THEN RAISE EXCEPTION 'contratos: Anule antes o termo registrado depois deste.'; END IF;
  FOR x IN SELECT i.id, i.descricao, i.quantidade - y.quantidade AS volta, z.usado FROM ct_termo_itens y JOIN ct_itens i ON i.id = y.item_id JOIN _ct_itens(c) z ON z.id = i.id WHERE y.termo_id = t.id LOOP
    IF x.volta < x.usado OR x.volta <= 0 THEN RAISE EXCEPTION 'contratos: De %, já se usou parte do que este termo acrescentou. Não dá para anular.', x.descricao; END IF;
    UPDATE ct_itens SET quantidade = x.volta, versao = versao + 1, atualizado_em = now() WHERE id = x.id;
  END LOOP;
  UPDATE ct_termos SET anulado_em = now(), anulado_por = e.eu, anulado_motivo = btrim(p_motivo) WHERE id = t.id;
  UPDATE ct_contratos SET fim = CASE WHEN t.fim IS NOT NULL AND fim = t.fim THEN t.fim_antes ELSE fim END, valor = greatest(0, valor - t.valor_prazo - t.acrescimo + t.supressao - t.reajuste), valor_mensal = CASE WHEN t.valor_mensal IS NOT NULL THEN t.valor_mensal_antes ELSE valor_mensal END,
    versao = versao + 1, atualizado_em = now() WHERE id = c.id;
  PERFORM _ct_evento(c.id, 'anulou o ' || t.numero || ' e voltou ao que era antes', p_motivo);
END $$;
-- Quem está à frente da área confere a regra com a lei; até lá a tela diz que é referência
CREATE OR REPLACE FUNCTION ct_regra_conferir(p_codigo text, p_valor numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu();
BEGIN
  IF NOT e.chefe THEN RAISE EXCEPTION 'contratos: Só a DAF, a chefia da Secretaria ou o Super Admin conferem as regras.' USING ERRCODE = '42501'; END IF;
  IF p_valor IS NULL OR p_valor <= 0 OR p_valor > 100 THEN RAISE EXCEPTION 'contratos: Confira o número.'; END IF;
  UPDATE ct_regras SET valor = p_valor, conferido_em = now(), conferido_por = e.eu WHERE codigo = p_codigo;
  IF NOT FOUND THEN RAISE EXCEPTION 'contratos: Regra não encontrada.'; END IF;
END $$;

-- ── Gravar: prorrogação e encerramento ──────────────────────
CREATE OR REPLACE FUNCTION ct_prorrogar(p_contrato uuid, p_decisao text, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); c ct_contratos := _ct_exigir(p_contrato, e, true); v text := _pat_txt(p_motivo); a text;
BEGIN
  IF coalesce(p_decisao, '') NOT IN ('prorrogar', 'comprar', 'acabar') THEN RAISE EXCEPTION 'contratos: Diga o que foi decidido.'; END IF;
  IF c.fim IS NULL THEN RAISE EXCEPTION 'contratos: O contrato está sem data de fim.'; END IF;
  IF c.encerrado_em IS NOT NULL THEN RAISE EXCEPTION 'contratos: Este contrato está encerrado.'; END IF;
  IF length(v) > 600 THEN RAISE EXCEPTION 'contratos: O texto vai até 600 letras.'; END IF;
  SELECT decisao INTO a FROM ct_prorrogacoes WHERE contrato_id = c.id AND fim = c.fim;
  IF a = p_decisao THEN RETURN; END IF;
  IF a IS NOT NULL AND length(coalesce(v, '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que a decisão mudou.'; END IF;
  INSERT INTO ct_prorrogacoes AS z (contrato_id, fim, decisao, motivo, por) VALUES (c.id, c.fim, p_decisao, v, e.eu) ON CONFLICT (contrato_id, fim) DO UPDATE SET decisao = excluded.decisao, motivo = excluded.motivo, por = excluded.por, em = now();
  PERFORM _ct_evento(c.id, CASE p_decisao WHEN 'prorrogar' THEN 'começou a prorrogação' WHEN 'comprar' THEN 'decidiu não prorrogar e fazer nova compra' ELSE 'decidiu deixar o contrato acabar' END || ' (fim em ' || _ct_br(c.fim) || ')', v);
END $$;
CREATE OR REPLACE FUNCTION ct_prorroga_passo(p_contrato uuid, p_passo text, p_feito boolean, p_nota text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); c ct_contratos := _ct_exigir(p_contrato, e, true); q ct_prorrogacoes; v text := left(_pat_txt(p_nota), 300);
BEGIN
  IF NOT coalesce(p_passo = ANY (_ct_passos()), false) THEN RAISE EXCEPTION 'contratos: Passo não encontrado. Atualize a página.'; END IF;
  SELECT * INTO q FROM ct_prorrogacoes WHERE contrato_id = c.id AND fim = c.fim AND decisao = 'prorrogar';
  IF NOT FOUND THEN RAISE EXCEPTION 'contratos: A prorrogação não foi começada.'; END IF;
  IF (q.passos ? p_passo) = p_feito AND (NOT p_feito OR v IS NOT DISTINCT FROM q.passos->p_passo->>'nota') THEN RETURN; END IF;
  UPDATE ct_prorrogacoes SET passos = CASE WHEN p_feito THEN passos || jsonb_build_object(p_passo, jsonb_build_object('em', now(), 'por', e.eu, 'nota', v)) ELSE passos - p_passo END WHERE contrato_id = c.id AND fim = c.fim;
  PERFORM _ct_evento(c.id, CASE WHEN p_feito THEN 'cumpriu na prorrogação: ' ELSE 'desmarcou na prorrogação: ' END || _ct_passo_nome(p_passo) || coalesce(', ' || v, ''));
END $$;
CREATE OR REPLACE FUNCTION _ct_passo_nome(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE p WHEN 'edital' THEN 'previsão no edital ou no contrato' WHEN 'empresa' THEN 'aceite da empresa' WHEN 'preco' THEN 'preço vantajoso' WHEN 'credito' THEN 'crédito no orçamento' WHEN 'regular' THEN 'certidões da empresa' ELSE 'parecer jurídico' END
$$;
-- Encerrar com a avaliação do fornecedor. A de três dados (484) continua valendo para quem está com a página antiga aberta.
CREATE OR REPLACE FUNCTION ct_encerrar(p_id uuid, p_em text, p_motivo text, p_avaliacao text, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v text := nullif(btrim(p_texto), '');
BEGIN
  IF p_avaliacao IS NOT NULL AND p_avaliacao NOT IN ('boa', 'regular', 'ruim') THEN RAISE EXCEPTION 'contratos: Escolha como foi a empresa.'; END IF;
  IF length(v) > 600 THEN RAISE EXCEPTION 'contratos: O texto sobre a empresa vai até 600 letras.'; END IF;
  IF p_avaliacao = 'ruim' AND length(coalesce(v, '')) < 10 THEN RAISE EXCEPTION 'contratos: Conte o que não foi bem com a empresa.'; END IF;
  PERFORM ct_encerrar(p_id, p_em, p_motivo);
  UPDATE ct_contratos SET avaliacao = p_avaliacao, avaliacao_texto = v WHERE id = p_id;
END $$;

-- ── O que a 484 já tinha e passa a contar com isto ──────────
-- Troca um trecho no corpo que está no banco. Aborta se o trecho não for único; se já foi trocado, não faz nada.
CREATE OR REPLACE FUNCTION pg_temp.troca485(f regprocedure, de text, para text) RETURNS void LANGUAGE plpgsql AS $t$
DECLARE d text := pg_get_functiondef(f);
BEGIN
  IF position(para IN d) > 0 THEN RETURN; END IF;
  IF (length(d) - length(replace(d, de, ''))) / length(de) <> 1 THEN RAISE EXCEPTION '485: % não é a função que esta migration conhece (%)', f, left(de, 60); END IF;
  EXECUTE replace(d, de, para);
END $t$;
DO $$ BEGIN
  PERFORM pg_temp.troca485('_ct_linha(ct_contratos, ct_escopo)', 'RETURN v || jsonb_build_object(''quem_paga''', 'RETURN v || _ct_andamento(c) || jsonb_build_object(''quem_paga''');
  PERFORM pg_temp.troca485('ct_dados()', '''projetos'', (SELECT coalesce(jsonb_agg(jsonb_build_object(''id'', codigo', '''regras'', _ct_regras(), ''projetos'', (SELECT coalesce(jsonb_agg(jsonb_build_object(''id'', codigo');
  PERFORM pg_temp.troca485('ct_detalhe(uuid)', 'v_tem := _ct_tem_entrega(c.id)', 'v_tem := _ct_recebeu(c.id)');
  PERFORM pg_temp.troca485('ct_detalhe(uuid)', 'RETURN v || jsonb_build_object(''cnpj''', 'RETURN v || _ct_execucao(c, e) || jsonb_build_object(''cnpj''');
  PERFORM pg_temp.troca485('ct_detalhe(uuid)', '''entrega'', a.entrega_id,', '''entrega'', coalesce(a.entrega_id, a.de),');
  -- cadastro: lei, reforma, valor inicial e pago antes
  PERFORM pg_temp.troca485('ct_salvar(uuid,jsonb,integer)', 'c.tipo := ''consumo''; END IF;', 'c.tipo := ''consumo''; c.reforma := false; END IF;');
  PERFORM pg_temp.troca485('ct_salvar(uuid,jsonb,integer)', '  IF p ? ''valor'' THEN', '  IF p ? ''lei'' THEN c.lei := nullif(p->>''lei'', ''''); IF c.lei NOT IN (''14133'', ''8666'') THEN RAISE EXCEPTION ''contratos: Escolha a lei na lista.''; END IF; END IF;
  IF p ? ''reforma'' THEN c.reforma := coalesce((p->>''reforma'')::boolean, false); END IF;
  IF p ? ''valor_inicial'' THEN c.valor_inicial := nullif(_ct_numero(p->>''valor_inicial'', ''Valor inicial''), 0); END IF;
  IF p ? ''pago_antes'' THEN c.pago_antes := _ct_numero(p->>''pago_antes'', ''Já pago''); END IF;
  IF p ? ''pago_ate'' THEN c.pago_ate := _ct_data(p->>''pago_ate'', ''Pago até''); END IF;
  c.pago_ate := CASE WHEN c.pago_antes IS NOT NULL THEN coalesce(c.pago_ate, _tarefa_hoje()) END;
  IF c.pago_ate > _tarefa_hoje() THEN RAISE EXCEPTION ''contratos: O dia até quando foi pago não pode ser no futuro.''; END IF;
  IF p ? ''valor'' THEN');
  PERFORM pg_temp.troca485('ct_salvar(uuid,jsonb,integer)', 'INSERT INTO ct_contratos (numero,', 'INSERT INTO ct_contratos (lei, reforma, valor_inicial, pago_antes, pago_ate, numero,');
  PERFORM pg_temp.troca485('ct_salvar(uuid,jsonb,integer)', 'VALUES (c.numero,', 'VALUES (c.lei, c.reforma, c.valor_inicial, c.pago_antes, c.pago_ate, c.numero,');
  PERFORM pg_temp.troca485('ct_salvar(uuid,jsonb,integer)', 'UPDATE ct_contratos SET numero = c.numero,', 'UPDATE ct_contratos SET lei = c.lei, reforma = c.reforma, valor_inicial = c.valor_inicial, pago_antes = c.pago_antes, pago_ate = c.pago_ate, numero = c.numero,');
  PERFORM pg_temp.troca485('ct_salvar(uuid,jsonb,integer)', 'IF v_dinheiro AND NOT e.chefe AND _ct_tem_entrega(c.id) THEN RAISE EXCEPTION ''contratos: Já há entrega registrada. Valor e quem paga, agora, só', 'IF v_dinheiro AND NOT e.chefe AND _ct_recebeu(c.id) THEN RAISE EXCEPTION ''contratos: Já há entrega ou mês conferido. Se foi aditivo, registre o termo. Para corrigir valor e quem paga, só');
  PERFORM pg_temp.troca485('ct_salvar(uuid,jsonb,integer)', 'IF (v_dinheiro OR v_vigencia) AND', 'IF (v_dinheiro OR v_vigencia OR (a.valor_inicial IS NOT NULL AND c.valor_inicial IS DISTINCT FROM a.valor_inicial) OR (a.pago_antes IS NOT NULL AND (c.pago_antes, c.pago_ate) IS DISTINCT FROM (a.pago_antes, a.pago_ate))) AND');
  PERFORM pg_temp.troca485('_ct_diferenca(ct_contratos, ct_contratos)', 'CASE WHEN c.observacao IS DISTINCT FROM a.observacao THEN ''a observação'' END]', 'CASE WHEN c.observacao IS DISTINCT FROM a.observacao THEN ''a observação'' END, CASE WHEN c.lei IS DISTINCT FROM a.lei THEN ''a lei que vale'' END, CASE WHEN c.reforma <> a.reforma THEN ''se é reforma'' END,
    CASE WHEN c.valor_inicial IS DISTINCT FROM a.valor_inicial THEN ''o valor inicial'' || coalesce('', antes R$ '' || _ct_num(a.valor_inicial, 2), '''') END, CASE WHEN (c.pago_antes, c.pago_ate) IS DISTINCT FROM (a.pago_antes, a.pago_ate) THEN ''o já pago'' || coalesce('' até '' || _ct_br(c.pago_ate), '''') || coalesce('', antes R$ '' || _ct_num(a.pago_antes, 2), '''') END]');
  PERFORM pg_temp.troca485('ct_item_salvar(uuid,uuid,jsonb,integer)', 'Este item já tem entrega. Quantidade e preço, agora, só', 'Este item já tem entrega. Se foi aditivo, registre o termo. Para corrigir quantidade e preço, só');
  PERFORM pg_temp.troca485('ct_anular(uuid,text)', 'IF _ct_tem_entrega(c.id) THEN RAISE EXCEPTION ''contratos: Este contrato já tem entrega registrada.', 'IF _ct_recebeu(c.id) OR EXISTS (SELECT 1 FROM ct_termos WHERE contrato_id = c.id AND anulado_em IS NULL) OR EXISTS (SELECT 1 FROM _ct_pagos(c)) THEN RAISE EXCEPTION ''contratos: Este contrato já tem entrega, mês conferido, termo ou pagamento.');
  PERFORM pg_temp.troca485('ct_reabrir(uuid,text)', 'SET encerrado_em = NULL,', 'SET encerrado_em = NULL, avaliacao = NULL, avaliacao_texto = NULL,');
  -- arquivo do mês, do problema ou do termo
  PERFORM pg_temp.troca485('ct_arquivo_guardar(uuid,text,text,text,uuid)', 'IF p_entrega IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ct_entregas WHERE id = p_entrega AND contrato_id = c.id) THEN', 'IF p_entrega IS NOT NULL AND NOT EXISTS (SELECT 1 FROM (SELECT id, contrato_id FROM ct_entregas UNION ALL SELECT id, contrato_id FROM ct_meses UNION ALL SELECT id, contrato_id FROM ct_ocorrencias UNION ALL SELECT id, contrato_id FROM ct_termos) z WHERE z.id = p_entrega AND z.contrato_id = c.id) THEN');
  PERFORM pg_temp.troca485('ct_arquivo_guardar(uuid,text,text,text,uuid)', '(contrato_id, entrega_id, tipo, nome, caminho, enviado_por) VALUES (c.id, p_entrega,', '(contrato_id, entrega_id, de, tipo, nome, caminho, enviado_por) VALUES (c.id, (SELECT id FROM ct_entregas WHERE id = p_entrega), (SELECT p_entrega WHERE NOT EXISTS (SELECT 1 FROM ct_entregas WHERE id = p_entrega)),');
  -- planilha: lei, valor inicial, pago antes e empenhos
  PERFORM pg_temp.troca485('ct_importar(jsonb)', '''setor_id'', ''observacao'')', '''setor_id'', ''observacao'', ''lei'', ''valor_inicial'', ''pago_antes'')');
  PERFORM pg_temp.troca485('ct_importar(jsonb)', '      IF jsonb_typeof(l->''itens'') = ''array''', '      IF jsonb_typeof(l->''empenhos'') = ''array'' THEN PERFORM ct_empenho(v_id, jsonb_build_object(''empenho'', x)) FROM jsonb_array_elements_text(l->''empenhos'') x; END IF;
      IF jsonb_typeof(l->''itens'') = ''array''');
  -- avisos
  PERFORM pg_temp.troca485('ct_rotina()', '''. Para continuar, o termo precisa ser assinado antes de vencer.''', '''. '' || _ct_rumo(c)');
  PERFORM pg_temp.troca485('ct_rotina()', '    IF c.tipo = ''consumo'' THEN', '    n := n + _ct_rotina_execucao(c, h);
    IF c.tipo = ''consumo'' THEN');
END $$;
-- O que falta decidir ou fazer antes de vencer, na frase do aviso
CREATE OR REPLACE FUNCTION _ct_rumo(c ct_contratos) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE p ct_prorrogacoes; v text;
BEGIN
  SELECT * INTO p FROM ct_prorrogacoes WHERE contrato_id = c.id AND fim = c.fim;
  IF p.decisao = 'comprar' THEN RETURN 'Foi decidido fazer nova compra: confira se ela fica pronta a tempo.'; END IF;
  IF p.decisao = 'acabar' THEN RETURN 'Foi decidido deixar acabar. No último dia, encerre.'; END IF;
  IF p.decisao IS NULL THEN RETURN 'Decida se vai prorrogar. Para continuar, o termo precisa ser assinado antes de vencer.'; END IF;
  SELECT string_agg(_ct_passo_nome(x), ', ' ORDER BY o) INTO v FROM unnest(_ct_passos()) WITH ORDINALITY z(x, o) WHERE NOT p.passos ? x;
  RETURN coalesce('Para a prorrogação falta: ' || v || '. ', 'A prorrogação está pronta. ') || 'O termo precisa ser assinado antes de vencer.';
END $$;
-- Mês por conferir: no dia 1º e, se ninguém conferir, a cada 7 dias a partir do dia 6, até quatro vezes. Problema com prazo: na véspera e, vencido, a cada 7 dias, até quatro vezes. Um mês por vez, o mais antigo.
CREATE OR REPLACE FUNCTION _ct_rotina_execucao(c ct_contratos, h date) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int := 0; d date := (SELECT min(x) FROM _ct_meses_faltam(c) x); m text; o record;
BEGIN
  m := _ct_marca((d + interval '1 month')::date + 4 - h, ARRAY[31]);
  IF d IS NOT NULL AND m IS NOT NULL AND _ct_novo(concat_ws('|', c.id, 'mes', d, m)) THEN
    PERFORM _ct_avisar(_ct_gente(c.id, false), 'ct_mes', 'Falta conferir ' || _ct_mes_nome(d) || ': ' || _ct_nome(c), 'Abra o contrato e diga se o serviço foi feito. Sem a conferência, não dá para saber o que deve ser pago.', c.id);
    n := n + 1;
  END IF;
  FOR o IN SELECT * FROM ct_ocorrencias WHERE contrato_id = c.id AND anulada_em IS NULL AND resolvida_em IS NULL AND prazo IS NOT NULL LOOP
    m := _ct_marca(o.prazo - h, ARRAY[1]);
    IF m IS NOT NULL AND _ct_novo(concat_ws('|', o.id, 'prazo', o.prazo, m)) THEN
      PERFORM _ct_avisar(_ct_gente(c.id, false), 'ct_ocorrencia', CASE WHEN o.prazo < h THEN 'Prazo vencido de um problema: ' ELSE _ct_faltam(o.prazo - h) || ' o prazo de um problema: ' END || _ct_nome(c), 'O prazo ' || CASE WHEN o.prazo < h THEN 'era ' ELSE 'é ' END || _ct_br(o.prazo) || '. Se foi resolvido, registre. Se não, cobre a empresa.', c.id);
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $$;

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_ct\_%' OR proname LIKE 'ct\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'ct\_%' AND proname <> 'ct_rotina' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ── LGPD ────────────────────────────────────────────────────
UPDATE lgpd_tratamentos SET tabelas = ARRAY['ct_contratos', 'ct_itens', 'ct_entregas', 'ct_entrega_itens', 'ct_pessoas', 'ct_arquivos', 'ct_eventos', 'ct_cuidadores', 'ct_meses', 'ct_ocorrencias', 'ct_pagamentos', 'ct_empenhos', 'ct_termos', 'ct_prorrogacoes'],
  observacoes = 'Migrations 484 e 485. Nenhuma leitura direta das tabelas; arquivos em bucket privado. CPF de contratado não se registra. Do relatório do SICAF, lido no navegador, só se guarda o pagamento de empenho ligado a contrato, sem o nome do credor.'
 WHERE codigo = 'TRAT-036';
