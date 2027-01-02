-- 488 — Contratos: os que estão no Portal Nacional de Contratações Públicas (PNCP). Plano em docs/projetos/plano.md.
-- Quem consulta o portal é scripts/contratos_portal.py, toda segunda-feira. Aqui fica o que ele achou; nada vira cadastro sozinho: a pessoa confere na tela e traz.
-- O PORTAL NÃO TEM termo aditivo, gestor, fiscal, entrega nem pagamento. Contrato prorrogado aparece lá com a data velha: por isso os vencidos ficam à parte, e a tela diz por quê.
-- `itens` só vem quando os itens que a empresa ganhou na compra somam o valor do contrato (a conta é do script). Nada de CPF: a linha de pessoa física vem sem documento.
-- REPOSITÓRIO PÚBLICO: nenhum contrato real aqui.

CREATE TABLE IF NOT EXISTS ct_portal (
  controle      text PRIMARY KEY CHECK (length(controle) BETWEEN 5 AND 60),        -- número de controle do portal, que também é o endereço de lá
  numero        text NOT NULL,
  empresa       text NOT NULL,
  cnpj          text CHECK (cnpj ~ '^\d{14}$'),
  objeto        text,
  processo      text,
  servico       boolean NOT NULL DEFAULT true,
  origem        text,
  lei           text,
  valor         numeric(14,2),
  valor_mensal  numeric(14,2),
  assinado_em   date,
  inicio        date,
  fim           date,
  itens         jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(itens) = 'array'),
  mudou_la      text NOT NULL DEFAULT '',                                           -- quando o portal mudou o registro: o script só pergunta de novo sobre o que mudou
  contrato_id   uuid REFERENCES ct_contratos(id) ON DELETE SET NULL,                -- trazido para o cadastro
  fora_em       timestamptz,                                                        -- alguém disse que não é para trazer
  fora_por      uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  avisado_em    timestamptz,
  entrou_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ct_portal_contrato ON ct_portal (contrato_id);
CREATE TABLE IF NOT EXISTS ct_portal_buscas (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  em         timestamptz NOT NULL DEFAULT now(),
  chegaram   integer NOT NULL,
  novos      integer NOT NULL,
  incompleta boolean NOT NULL                                                       -- o portal não respondeu a tudo
);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['ct_portal', 'ct_portal_buscas'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t); EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
END $$;

-- O contrato do cadastro que é este do portal: o que foi trazido, ou o do mesmo número com o mesmo CNPJ ou a mesma empresa. Única conta disso.
CREATE OR REPLACE FUNCTION _ct_portal_contrato(x ct_portal) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id FROM ct_contratos c WHERE c.ativo AND (c.id = x.contrato_id OR (_terc_numero(c.numero) = _terc_numero(x.numero) AND (c.cnpj = x.cnpj OR _servidor_chave(c.empresa) = _servidor_chave(x.empresa))))
   ORDER BY (c.id = x.contrato_id) DESC NULLS LAST, c.criado_em LIMIT 1
$$;
-- Os que esperam alguém: valendo pela data do portal, fora do cadastro, e que ninguém dispensou
CREATE OR REPLACE FUNCTION _ct_portal_esperam() RETURNS SETOF ct_portal LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT x.* FROM ct_portal x WHERE x.fora_em IS NULL AND x.fim >= _tarefa_hoje() AND _ct_portal_contrato(x) IS NULL
$$;

-- O script chama. p: as linhas novas ou mudadas (scripts/contratos_portal.py, função linha). Nada se apaga: o que não veio fica como estava.
CREATE OR REPLACE FUNCTION _ct_portal_gravar(p jsonb, p_incompleta boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_novos int; v_chegaram int; v_avisar text[]; v_quem uuid[]; n int;
BEGIN
  IF jsonb_typeof(p) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'contratos: Lista inválida.'; END IF;
  SELECT count(*), count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM ct_portal o WHERE o.controle = l->>'controle')) INTO v_chegaram, v_novos FROM jsonb_array_elements(p) l;
  INSERT INTO ct_portal AS o (controle, numero, empresa, cnpj, objeto, processo, servico, origem, lei, valor, valor_mensal, assinado_em, inicio, fim, itens, mudou_la)
    SELECT l.controle, l.numero, l.empresa, l.cnpj, l.objeto, l.processo, coalesce(l.servico, true), l.origem, l.lei, l.valor, l.valor_mensal, l.assinado_em, l.inicio, l.fim, coalesce(l.itens, '[]'), coalesce(l.mudou_la, '') FROM jsonb_populate_recordset(NULL::ct_portal, p) l
    ON CONFLICT (controle) DO UPDATE SET numero = excluded.numero, empresa = excluded.empresa, cnpj = excluded.cnpj, objeto = excluded.objeto, processo = excluded.processo, servico = excluded.servico, origem = coalesce(excluded.origem, o.origem), lei = coalesce(excluded.lei, o.lei),
      valor = excluded.valor, valor_mensal = excluded.valor_mensal, assinado_em = excluded.assinado_em, inicio = excluded.inicio, fim = excluded.fim, itens = excluded.itens, mudou_la = excluded.mudou_la, atualizado_em = now();
  INSERT INTO ct_portal_buscas (chegaram, novos, incompleta) VALUES (v_chegaram, v_novos, coalesce(p_incompleta, false));
  v_avisar := ARRAY(SELECT controle FROM _ct_portal_esperam() WHERE avisado_em IS NULL); n := cardinality(v_avisar);
  IF n > 0 THEN
    v_quem := ARRAY(SELECT usuario_id FROM ct_cuidadores WHERE tirado_em IS NULL AND _ct_conta(usuario_id));
    IF cardinality(v_quem) = 0 THEN v_quem := ARRAY(SELECT id FROM usuarios WHERE ativo AND nivel_efetivo(id, 'contratos') = 'editar'); END IF;
    PERFORM _ct_avisar(v_quem, 'ct_portal', CASE n WHEN 1 THEN 'Um contrato novo no portal nacional' ELSE n || ' contratos novos no portal nacional' END,
      CASE n WHEN 1 THEN 'Está valendo lá e ainda não está' ELSE 'Estão valendo lá e ainda não estão' END || ' nos Contratos do Sigabio. Confira e traga com um clique.', NULL);
    UPDATE ct_portal SET avisado_em = now() WHERE controle = ANY (v_avisar);
  END IF;
  RETURN jsonb_build_object('chegaram', v_chegaram, 'novos', v_novos, 'avisados', n);
END $$;

-- A lista para conferir: só quem cuida dos contratos
CREATE OR REPLACE FUNCTION ct_portal_lista() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE b ct_portal_buscas;
BEGIN
  PERFORM _ct_eu(true);
  SELECT * INTO b FROM ct_portal_buscas ORDER BY em DESC, id DESC LIMIT 1;
  RETURN jsonb_build_object('em', b.em, 'incompleta', coalesce(b.incompleta, false), 'aqui', (SELECT count(*) FROM ct_portal x WHERE _ct_portal_contrato(x) IS NOT NULL),
    'lista', (SELECT coalesce(jsonb_agg(jsonb_build_object('controle', x.controle, 'numero', x.numero, 'empresa', x.empresa, 'objeto', x.objeto, 'servico', x.servico, 'origem', x.origem, 'valor', x.valor, 'valor_mensal', x.valor_mensal, 'inicio', x.inicio, 'fim', x.fim,
      'itens', jsonb_array_length(x.itens), 'fora', x.fora_em IS NOT NULL) ORDER BY x.fim DESC NULLS LAST, x.numero), '[]') FROM ct_portal x WHERE _ct_portal_contrato(x) IS NULL));
END $$;

-- p: { trazer: [{ controle, objeto, tipo, terceirizado, combustivel, fim }], fora: [controle], voltar: [controle] }. Da tela vêm só a escolha, o nome curto e o jeito do contrato; o resto sai daqui.
-- `fim` só vale para quem já venceu pela data do portal: é a vigência com os termos aditivos, que o portal não tem. Sem ela, o vencido não entra.
CREATE OR REPLACE FUNCTION ct_portal_trazer(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); l jsonb; x ct_portal; r jsonb; v_id uuid; v_obj text; v_tipo text; v_fim date; v_venceu boolean; v_n int := 0; v_itens int := 0;
BEGIN
  IF jsonb_array_length(coalesce(p->'trazer', '[]')) > 300 THEN RAISE EXCEPTION 'contratos: Traga até 300 contratos por vez.'; END IF;
  FOR l IN SELECT z FROM jsonb_array_elements(coalesce(p->'trazer', '[]')) z LOOP
    SELECT * INTO x FROM ct_portal WHERE controle = l->>'controle' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'contratos: Este contrato não está mais na lista do portal. Abra de novo.'; END IF;
    CONTINUE WHEN _ct_portal_contrato(x) IS NOT NULL;   -- outra pessoa trouxe antes: não duplica
    v_obj := coalesce(_pat_txt(l->>'objeto'), x.objeto); v_tipo := l->>'tipo';
    v_obj := left(v_obj, 400); v_venceu := x.fim IS NULL OR x.fim < _tarefa_hoje(); v_fim := x.fim;
    IF v_venceu THEN
      v_fim := (l->>'fim')::date;
      IF v_fim IS NULL OR v_fim < _tarefa_hoje() THEN RAISE EXCEPTION 'contratos: O contrato % já venceu pela data do portal. Diga até quando ele foi prorrogado.', x.numero; END IF;
    END IF;
    r := ct_importar(jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('numero', x.numero, 'empresa', x.empresa, 'cnpj', x.cnpj, 'objeto', v_obj, 'tipo', v_tipo, 'sei', x.processo, 'origem', x.origem, 'lei', x.lei, 'valor', x.valor, 'valor_inicial', x.valor,
      'valor_mensal', CASE WHEN v_tipo = 'mensal' THEN x.valor_mensal END, 'terceirizado', CASE WHEN v_tipo = 'mensal' THEN (l->>'terceirizado')::boolean END, 'combustivel', CASE WHEN v_tipo = 'consumo' THEN (l->>'combustivel')::boolean END, 'inicio', x.inicio, 'fim', v_fim, 'observacao', CASE WHEN x.objeto IS DISTINCT FROM v_obj THEN left('No portal nacional: ' || x.objeto, 400) END,
      -- contrato de todo mês e o de combustível não se controlam por item do portal; serviço não vira bem do Patrimônio
      'itens', CASE WHEN v_tipo <> 'mensal' AND x.itens <> '[]' AND NOT (v_tipo = 'consumo' AND coalesce((l->>'combustivel')::boolean, false)) THEN (SELECT jsonb_agg((i - 'servico') || CASE WHEN (i->>'servico')::boolean THEN '{"vira_bem": false}'::jsonb ELSE '{}' END) FROM jsonb_array_elements(x.itens) i) END))));
    SELECT c.id INTO v_id FROM ct_contratos c WHERE c.ativo AND _servidor_chave(c.empresa) = _servidor_chave(x.empresa) AND _terc_numero(c.numero) = _terc_numero(x.numero);
    UPDATE ct_portal SET contrato_id = v_id, fora_em = NULL, fora_por = NULL WHERE controle = x.controle;
    PERFORM _ct_evento(v_id, 'trouxe os dados do portal nacional de contratações' || CASE WHEN v_venceu THEN ', com o fim em ' || to_char(v_fim, 'DD/MM/YYYY') || ' informado à mão' ELSE '' END);
    v_n := v_n + 1; v_itens := v_itens + (r->>'itens')::int;
  END LOOP;
  UPDATE ct_portal SET fora_em = now(), fora_por = e.eu WHERE fora_em IS NULL AND controle IN (SELECT jsonb_array_elements_text(coalesce(p->'fora', '[]')));
  UPDATE ct_portal SET fora_em = NULL, fora_por = NULL WHERE controle IN (SELECT jsonb_array_elements_text(coalesce(p->'voltar', '[]')));
  RETURN jsonb_build_object('contratos', v_n, 'itens', v_itens);
END $$;

-- ── O número no botão e o endereço do portal na ficha ───────
CREATE OR REPLACE FUNCTION pg_temp.troca488(p_funcao text, p_de text, p_para text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE d text := pg_get_functiondef(to_regprocedure(p_funcao)); BEGIN
  IF d IS NULL THEN RAISE EXCEPTION '488: não achei a função %', p_funcao; END IF;
  IF position(p_para IN d) > 0 THEN RETURN; END IF;
  IF (length(d) - length(replace(d, p_de, ''))) / length(p_de) <> 1 THEN RAISE EXCEPTION '488: esperava achar o trecho uma vez em %', p_funcao; END IF;
  EXECUTE replace(d, p_de, p_para);
END $$;
DO $$ BEGIN
  PERFORM pg_temp.troca488('ct_dados()', '''regras'', _ct_regras(),', '''portal'', CASE WHEN e.gere THEN (SELECT count(*) FROM _ct_portal_esperam()) END, ''regras'', _ct_regras(),');
  PERFORM pg_temp.troca488('ct_detalhe(uuid)', 'jsonb_build_object(''cnpj'', c.cnpj,', 'jsonb_build_object(''portal'', (SELECT x.controle FROM ct_portal x WHERE _ct_portal_contrato(x) = c.id ORDER BY (x.contrato_id = c.id) DESC NULLS LAST LIMIT 1), ''cnpj'', c.cnpj,');
END $$;

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_ct\_portal%' OR proname LIKE 'ct\_portal%' OR proname IN ('ct_dados', 'ct_detalhe')) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  GRANT EXECUTE ON FUNCTION ct_portal_lista(), ct_portal_trazer(jsonb), ct_dados(), ct_detalhe(uuid) TO authenticated;
END $$;

-- ── LGPD ────────────────────────────────────────────────────
UPDATE lgpd_tratamentos SET tabelas = array_append(tabelas, 'ct_portal'), observacoes = observacoes || ' Do portal nacional de contratações (migration 488) só se guarda o que é público, e sem CPF.'
 WHERE codigo = 'TRAT-036' AND NOT 'ct_portal' = ANY (tabelas);
