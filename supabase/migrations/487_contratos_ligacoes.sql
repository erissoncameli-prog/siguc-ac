-- 487 — Contratos ligados ao Patrimônio, à Frota e aos projetos, e o relatório (02/01/2027). Etapa 4 da proposta aprovada pelo dono; decisões em docs/projetos/plano.md.
--
-- PATRIMÔNIO: o item do contrato diz se vira bem (ct_itens.vira_bem). Chegou a entrega, ela aparece no Patrimônio para o gestor cadastrar, com nota, fornecedor e quem paga já preenchidos.
--   A entrada e o bem guardam de que contrato, entrega e item vieram. O que não é patrimônio sai da lista com motivo.
-- COMBUSTÍVEL: frota_contratos_combustivel é o MESMO contrato, com o mesmo id (como a terceirização, 484). O uso é a soma dos abastecimentos validados, feita só em _ct_movimentos; ninguém digita de novo.
--   O contrato tem um item só, em reais, do valor do contrato. Da Frota ficam lá a fonte de recurso e as observações. Cadastra-se num lado ou no outro; depois do primeiro uso, prazo e valor mudam só pelo termo.
--   saldo_atual da Frota passa a ser conta, nunca número digitado. Aviso de vencimento sai só por ct_rotina.
-- PROJETOS: a ficha do projeto recebe os contratos que ele paga, com o que cada pessoa pode ver (_ct_papel).
-- RELATÓRIO: ct_exportar devolve o que o PDF e a planilha levam, só dos contratos que a pessoa vê por inteiro, e registra quem baixou.
-- Nenhuma tabela tem policy nem GRANT. REPOSITÓRIO PÚBLICO: número, empresa, valor e nome reais só no banco.

-- ── Colunas ─────────────────────────────────────────────────
ALTER TABLE ct_contratos ADD COLUMN IF NOT EXISTS combustivel boolean NOT NULL DEFAULT false;      -- abastece a frota: o mesmo de frota_contratos_combustivel
ALTER TABLE ct_itens ADD COLUMN IF NOT EXISTS vira_bem boolean NOT NULL DEFAULT false;            -- cada unidade que chega vira ficha no Patrimônio
ALTER TABLE ct_entrega_itens ADD COLUMN IF NOT EXISTS sem_ficha text, ADD COLUMN IF NOT EXISTS sem_ficha_por uuid REFERENCES usuarios(id) ON DELETE SET NULL, ADD COLUMN IF NOT EXISTS sem_ficha_em timestamptz;
ALTER TABLE pat_entradas ADD COLUMN IF NOT EXISTS contrato_id uuid REFERENCES ct_contratos(id), ADD COLUMN IF NOT EXISTS entrega_id uuid REFERENCES ct_entregas(id);
ALTER TABLE pat_bens ADD COLUMN IF NOT EXISTS contrato_item_id uuid REFERENCES ct_itens(id);
CREATE INDEX IF NOT EXISTS idx_pat_entradas_contrato ON pat_entradas (contrato_id) WHERE contrato_id IS NOT NULL;
ALTER TABLE frota_contratos_combustivel ADD COLUMN IF NOT EXISTS usado_antes numeric(14,2) CHECK (usado_antes >= 0);   -- gasto antes de entrar no Sigabio; nulo = ninguém informou
ALTER TABLE frota_contratos_combustivel ALTER COLUMN fonte_recurso_id DROP NOT NULL;              -- cadastrado em Contratos, a fonte é dita depois, na Frota
ALTER TABLE frota_contratos_combustivel DROP CONSTRAINT IF EXISTS uq_frota_contrato_numero;       -- empresas diferentes podem ter o mesmo número; quem recusa repetido é ct_contratos_unico
CREATE INDEX IF NOT EXISTS idx_frota_abast_contrato ON frota_abastecimentos (contrato_id) WHERE contrato_id IS NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ct_contratos_um_modulo') THEN ALTER TABLE ct_contratos ADD CONSTRAINT ct_contratos_um_modulo CHECK (NOT (terceirizado AND combustivel)); END IF;
END $$;
CREATE TABLE IF NOT EXISTS ct_exportacoes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  por         uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  em          timestamptz NOT NULL DEFAULT now(),
  formato     text NOT NULL CHECK (formato IN ('pdf', 'xlsx')),
  projeto     text,
  contrato_id uuid REFERENCES ct_contratos(id),              -- só quando é a ficha de um contrato
  contratos   integer NOT NULL
);
ALTER TABLE ct_exportacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ct_exportacoes FROM PUBLIC, anon, authenticated;

-- ── Contas ──────────────────────────────────────────────────
-- Tudo que já se usou de um item: as entregas e, no combustível, os abastecimentos validados
CREATE OR REPLACE FUNCTION _ct_movimentos(p_item uuid, c ct_contratos) RETURNS TABLE (quantidade numeric, data date) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT x.quantidade, n.data FROM ct_entrega_itens x JOIN ct_entregas n ON n.id = x.entrega_id AND n.anulada_em IS NULL WHERE x.item_id = p_item
  UNION ALL
  SELECT coalesce(a.valor_ajustado, a.valor_total), (a.data_hora AT TIME ZONE 'America/Rio_Branco')::date FROM frota_abastecimentos a WHERE c.combustivel AND a.contrato_id = c.id AND a.status = 'validado'
$$;
CREATE OR REPLACE FUNCTION _ct_registrado(p_item uuid) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(sum(m.quantidade), 0) FROM ct_itens i JOIN ct_contratos c ON c.id = i.contrato_id, LATERAL _ct_movimentos(i.id, c) m WHERE i.id = p_item
$$;
CREATE OR REPLACE FUNCTION _frota_gasto(p_contrato uuid) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(sum(coalesce(valor_ajustado, valor_total)), 0) FROM frota_abastecimentos WHERE contrato_id = p_contrato AND status = 'validado'
$$;
CREATE OR REPLACE FUNCTION _ct_tem_entrega(p_contrato uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM ct_entregas WHERE contrato_id = p_contrato AND anulada_em IS NULL) OR EXISTS (SELECT 1 FROM frota_abastecimentos WHERE contrato_id = p_contrato AND status = 'validado')
$$;
-- Quantas fichas vivas uma entrega já gerou para um item (o bem com baixa continua contando: chegou)
CREATE OR REPLACE FUNCTION _ct_item_bens(p_entrega uuid, p_item uuid) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM pat_bens b JOIN pat_entradas n ON n.id = b.entrada_id WHERE n.entrega_id = p_entrega AND b.contrato_item_id = p_item AND b.situacao <> 'anulado'
$$;
-- O que a entrega deve ao Patrimônio. Nulo: nada dela vira bem.
CREATE OR REPLACE FUNCTION _ct_entrega_bens(p_entrega uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN count(*) > 0 THEN jsonb_build_object('chegaram', sum(floor(x.quantidade)), 'com_ficha', sum(k.n), 'falta', sum(CASE WHEN x.sem_ficha IS NULL THEN greatest(0, floor(x.quantidade) - k.n) ELSE 0 END), 'fora', max(x.sem_ficha),
      'itens', jsonb_agg(jsonb_build_object('item', i.id, 'descricao', i.descricao, 'chegaram', floor(x.quantidade), 'com_ficha', k.n, 'falta', CASE WHEN x.sem_ficha IS NULL THEN greatest(0, floor(x.quantidade) - k.n) ELSE 0 END, 'preco', i.preco) ORDER BY i.ordem)) END
    FROM ct_entrega_itens x JOIN ct_itens i ON i.id = x.item_id AND i.vira_bem, LATERAL (SELECT _ct_item_bens(p_entrega, x.item_id) AS n) k WHERE x.entrega_id = p_entrega
$$;
-- O que saiu do contrato para pagar um projeto. parcial: há pagamento que não diz de quem é.
CREATE OR REPLACE FUNCTION _ct_pago_por(c ct_contratos, p_projeto text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN c.quem_paga = ARRAY[p_projeto] THEN jsonb_build_object('pago', (_ct_dinheiro(c)->>'pago')::numeric, 'parcial', false)
    ELSE jsonb_build_object('pago', coalesce(sum(g.liquido) FILTER (WHERE k.paga = p_projeto), 0), 'parcial', coalesce(c.pago_antes, 0) > 0 OR coalesce(bool_or(k.paga IS NULL), false)) END
    FROM _ct_pagos(c) g LEFT JOIN ct_empenhos k ON k.empenho = g.empenho AND k.ativo AND k.contrato_id = c.id
$$;
-- Combustível na ficha: os abastecimentos validados, mês a mês, sem nome de ninguém
CREATE OR REPLACE FUNCTION _ct_frota(c ct_contratos, e ct_escopo) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('abre', coalesce(nivel_efetivo(e.eu, 'frota')::text = 'editar', false), 'fonte', (SELECT concat_ws(' — ', r.codigo, r.descricao) FROM frota_contratos_combustivel f JOIN frota_fontes_recurso r ON r.id = f.fonte_recurso_id WHERE f.id = c.id),
    'vezes', coalesce(sum(m.n), 0), 'litros', coalesce(sum(m.litros), 0), 'meses', coalesce(jsonb_agg(jsonb_build_object('mes', m.mes, 'vezes', m.n, 'litros', m.litros, 'valor', m.valor) ORDER BY m.mes DESC), '[]'))
    FROM (SELECT date_trunc('month', a.data_hora AT TIME ZONE 'America/Rio_Branco')::date AS mes, count(*) AS n, sum(coalesce(a.litros_ajustado, a.litros)) AS litros, sum(coalesce(a.valor_ajustado, a.valor_total)) AS valor
      FROM frota_abastecimentos a WHERE a.contrato_id = c.id AND a.status = 'validado' GROUP BY 1) m
$$;
-- Os contratos que um projeto paga. Quem só vê o resumo do contrato não recebe valor.
CREATE OR REPLACE FUNCTION _ct_do_projeto(p_projeto text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo;
BEGIN
  BEGIN e := _ct_eu(); EXCEPTION WHEN insufficient_privilege THEN RETURN '[]'; END;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'numero', c.numero, 'empresa', c.empresa, 'objeto', c.objeto, 'fim', c.fim, 'encerrado_em', c.encerrado_em, 'dividido', cardinality(c.quem_paga) > 1)
      || CASE WHEN _ct_papel(c, e) = 'resumo' THEN '{}'::jsonb ELSE jsonb_build_object('valor', c.valor, 'recebido', _ct_dinheiro(c)->'recebido') || _ct_pago_por(c, p_projeto) END ORDER BY (c.encerrado_em IS NOT NULL), c.fim NULLS LAST, c.numero), '[]')
    FROM ct_contratos c WHERE c.ativo AND p_projeto = ANY (c.quem_paga));
END $$;

-- ── Combustível: o mesmo contrato nos dois lugares ──────────
-- O único item do contrato de combustível acompanha o valor do contrato
CREATE OR REPLACE FUNCTION _ct_item_combustivel(c ct_contratos, p_usado numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i ct_itens; g numeric := _frota_gasto(c.id); tem boolean;
BEGIN
  SELECT * INTO i FROM ct_itens WHERE contrato_id = c.id AND ativo ORDER BY criado_em LIMIT 1 FOR UPDATE; tem := FOUND;
  IF coalesce(c.valor, 0) <= 0 THEN
    IF tem AND g > 0 THEN RAISE EXCEPTION 'contratos: Já há abastecimento pago por este contrato. O valor não pode ficar em branco.'; END IF;
    UPDATE ct_itens SET ativo = false, versao = versao + 1, atualizado_em = now() WHERE contrato_id = c.id AND ativo;
  ELSIF NOT tem THEN
    INSERT INTO ct_itens (contrato_id, descricao, por_valor, unidade, quantidade, preco, usado_antes, ordem) VALUES (c.id, 'Combustível', true, 'R$', c.valor, 1, CASE WHEN c.inicio >= _tarefa_hoje() THEN coalesce(p_usado, 0) ELSE p_usado END, 1);
  ELSIF i.quantidade <> c.valor THEN
    IF c.valor < i.quantidade AND c.valor < coalesce(i.usado_antes, 0) + g THEN RAISE EXCEPTION 'contratos: O valor não pode ser menor do que o já usado, que é R$ %.', _ct_num(coalesce(i.usado_antes, 0) + g, 2); END IF;
    UPDATE ct_itens SET quantidade = c.valor, versao = versao + 1, atualizado_em = now() WHERE id = i.id;
  END IF;
END $$;
-- Mudou em Contratos
CREATE OR REPLACE FUNCTION _ct_para_frota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NULL; END IF;
  IF NEW.combustivel AND NEW.ativo THEN
    PERFORM _ct_item_combustivel(NEW, NULL);
    INSERT INTO frota_contratos_combustivel AS f (id, numero, fornecedor, vigencia_inicio, vigencia_fim, valor_global, usado_antes, ativo)
      VALUES (NEW.id, NEW.numero, NEW.empresa, NEW.inicio, NEW.fim, nullif(NEW.valor, 0), (SELECT usado_antes FROM ct_itens WHERE contrato_id = NEW.id AND ativo LIMIT 1), NEW.encerrado_em IS NULL)
      ON CONFLICT (id) DO UPDATE SET numero = excluded.numero, fornecedor = excluded.fornecedor, vigencia_inicio = excluded.vigencia_inicio, vigencia_fim = excluded.vigencia_fim, valor_global = excluded.valor_global, usado_antes = excluded.usado_antes, ativo = excluded.ativo
      WHERE (f.numero, f.fornecedor, f.vigencia_inicio, f.vigencia_fim, f.valor_global, f.usado_antes, f.ativo) IS DISTINCT FROM (excluded.numero, excluded.fornecedor, excluded.vigencia_inicio, excluded.vigencia_fim, excluded.valor_global, excluded.usado_antes, excluded.ativo);
  ELSIF TG_OP = 'UPDATE' AND OLD.combustivel THEN   -- só chega aqui sem abastecimento validado (ct_salvar e ct_anular conferem)
    UPDATE ct_itens SET ativo = false, versao = versao + 1, atualizado_em = now() WHERE contrato_id = NEW.id AND ativo AND NOT NEW.combustivel;
    IF EXISTS (SELECT 1 FROM frota_abastecimentos WHERE contrato_id = NEW.id) THEN UPDATE frota_contratos_combustivel SET ativo = false WHERE id = NEW.id; ELSE DELETE FROM frota_contratos_combustivel WHERE id = NEW.id; END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER trg_ct_para_frota AFTER INSERT OR UPDATE ON ct_contratos FOR EACH ROW EXECUTE FUNCTION _ct_para_frota();
-- O já usado antes, dito em Contratos, vale na Frota
CREATE OR REPLACE FUNCTION _ct_item_para_frota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF pg_trigger_depth() = 1 AND NEW.ativo AND NEW.usado_antes IS DISTINCT FROM OLD.usado_antes THEN UPDATE frota_contratos_combustivel SET usado_antes = NEW.usado_antes WHERE id = NEW.contrato_id; END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER trg_ct_item_para_frota AFTER UPDATE ON ct_itens FOR EACH ROW EXECUTE FUNCTION _ct_item_para_frota();
-- Cadastrado ou mudado na Frota: confere antes de gravar. Contrato que já está em Contratos é ele, e o que veio vazio fica com o que já se sabia.
CREATE OR REPLACE FUNCTION _frota_contrato_antes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c ct_contratos;
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  NEW.numero := btrim(NEW.numero); NEW.fornecedor := btrim(NEW.fornecedor);
  IF length(NEW.numero) NOT BETWEEN 1 AND 40 OR length(NEW.fornecedor) NOT BETWEEN 2 AND 160 THEN RAISE EXCEPTION 'frota: Confira o número, com até 40 letras, e o nome do fornecedor.'; END IF;
  SELECT * INTO c FROM ct_contratos z WHERE z.ativo AND z.id IS DISTINCT FROM (CASE WHEN TG_OP = 'UPDATE' THEN NEW.id END) AND _servidor_chave(z.empresa) = _servidor_chave(NEW.fornecedor) AND _terc_numero(z.numero) = _terc_numero(NEW.numero);
  IF TG_OP = 'INSERT' THEN
    IF FOUND THEN
      IF c.combustivel THEN RAISE EXCEPTION 'frota: O contrato % da % já está cadastrado.', NEW.numero, NEW.fornecedor; END IF;
      IF c.terceirizado OR c.encerrado_em IS NOT NULL OR _ct_recebeu(c.id) OR EXISTS (SELECT 1 FROM ct_itens WHERE contrato_id = c.id AND ativo) THEN RAISE EXCEPTION 'frota: O contrato % da % já está em Contratos, com itens próprios. Peça a quem cuida dos contratos para dizer que ele é de combustível.', NEW.numero, NEW.fornecedor; END IF;
      NEW.id := c.id; NEW.valor_global := coalesce(NEW.valor_global, c.valor);
    END IF;
    IF NEW.usado_antes IS NULL AND NEW.vigencia_inicio >= _tarefa_hoje() THEN NEW.usado_antes := 0; END IF;
    NEW.ativo := true;
  ELSE
    IF FOUND THEN RAISE EXCEPTION 'frota: O contrato % da % já está em Contratos.', NEW.numero, NEW.fornecedor; END IF;
    IF NEW.ativo IS DISTINCT FROM OLD.ativo THEN RAISE EXCEPTION 'frota: Encerrar e reabrir agora é em Contratos, por quem cuida deles.'; END IF;
    IF ((OLD.valor_global IS NOT NULL AND NEW.valor_global IS DISTINCT FROM OLD.valor_global) OR (NEW.vigencia_inicio, NEW.vigencia_fim) IS DISTINCT FROM (OLD.vigencia_inicio, OLD.vigencia_fim))
      AND (_ct_recebeu(NEW.id) OR EXISTS (SELECT 1 FROM ct_termos WHERE contrato_id = NEW.id AND anulado_em IS NULL)) THEN RAISE EXCEPTION 'frota: Este contrato já está em uso. Prazo e valor mudam pelo termo, em Contratos.'; END IF;
    IF OLD.usado_antes IS NOT NULL AND NEW.usado_antes IS DISTINCT FROM OLD.usado_antes THEN RAISE EXCEPTION 'frota: O já usado antes foi informado. Para corrigir, peça a quem cuida dos contratos.'; END IF;
  END IF;
  IF NEW.valor_global <= 0 THEN NEW.valor_global := NULL; END IF;
  IF NEW.usado_antes > NEW.valor_global THEN RAISE EXCEPTION 'frota: O já usado antes passa do valor do contrato.'; END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER trg_frota_contrato_antes BEFORE INSERT OR UPDATE ON frota_contratos_combustivel FOR EACH ROW EXECUTE FUNCTION _frota_contrato_antes();
CREATE OR REPLACE FUNCTION _frota_para_contratos() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c ct_contratos; a ct_contratos; v text[]; f text;
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NULL; END IF;
  IF TG_OP = 'DELETE' THEN
    UPDATE ct_contratos SET ativo = false, versao = versao + 1, atualizado_em = now() WHERE id = OLD.id AND combustivel AND ativo;
    IF FOUND THEN PERFORM _ct_evento(OLD.id, 'tirou o contrato da lista pela Frota'); END IF;
    RETURN NULL;
  END IF;
  SELECT * INTO a FROM ct_contratos WHERE id = NEW.id FOR UPDATE;
  SELECT left(concat_ws(' — ', r.codigo, r.descricao), 80) INTO f FROM frota_fontes_recurso r WHERE r.id = NEW.fonte_recurso_id;
  INSERT INTO ct_contratos AS z (id, numero, empresa, objeto, tipo, fonte, valor, inicio, fim, combustivel, encerrado_em, criado_por) VALUES (NEW.id, NEW.numero, NEW.fornecedor, 'Combustível para a frota', 'consumo', f, NEW.valor_global, NEW.vigencia_inicio, NEW.vigencia_fim, true, CASE WHEN NOT NEW.ativo THEN least(NEW.vigencia_fim, _tarefa_hoje()) END, auth.uid())
    ON CONFLICT (id) DO UPDATE SET numero = excluded.numero, empresa = excluded.empresa, objeto = coalesce(z.objeto, excluded.objeto), tipo = 'consumo', entrega_ate = NULL, fonte = coalesce(z.fonte, excluded.fonte), valor = excluded.valor, inicio = excluded.inicio, fim = excluded.fim, combustivel = true, versao = z.versao + 1, atualizado_em = now()
    WHERE NOT z.combustivel OR (z.numero, z.empresa, z.valor, z.inicio, z.fim) IS DISTINCT FROM (excluded.numero, excluded.empresa, excluded.valor, excluded.inicio, excluded.fim);
  SELECT * INTO c FROM ct_contratos WHERE id = NEW.id;
  PERFORM _ct_item_combustivel(c, NEW.usado_antes);
  UPDATE ct_itens SET usado_antes = NEW.usado_antes, versao = versao + 1, atualizado_em = now() WHERE contrato_id = c.id AND ativo AND usado_antes IS DISTINCT FROM NEW.usado_antes;
  IF FOUND AND a.id IS NOT NULL THEN PERFORM _ct_evento(c.id, 'informou pela Frota o já usado antes: R$ ' || coalesce(_ct_num(NEW.usado_antes, 2), 'em branco')); END IF;
  IF a.id IS NULL THEN PERFORM _ct_evento(c.id, 'cadastrou o contrato pela Frota'); RETURN NULL; END IF;
  v := _ct_diferenca(a, c);
  IF cardinality(v) > 0 THEN PERFORM _ct_evento(c.id, 'mudou pela Frota: ' || array_to_string(v, '; ')); END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER trg_frota_para_contratos AFTER INSERT OR UPDATE OR DELETE ON frota_contratos_combustivel FOR EACH ROW EXECUTE FUNCTION _frota_para_contratos();
-- O saldo da Frota (185) passa a ser conta: valor, menos o usado antes, menos os abastecimentos validados
CREATE OR REPLACE FUNCTION frota_inicializar_saldo_contrato() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.saldo_atual := NEW.valor_global - coalesce(NEW.usado_antes, 0) - _frota_gasto(NEW.id);
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION frota_ajustar_saldo_contrato() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE frota_contratos_combustivel SET atualizado_em = now() WHERE id IN (CASE WHEN TG_OP <> 'INSERT' AND OLD.status = 'validado' THEN OLD.contrato_id END, CASE WHEN TG_OP <> 'DELETE' AND NEW.status = 'validado' THEN NEW.contrato_id END);
  RETURN NULL;
END $$;

-- ── Patrimônio ──────────────────────────────────────────────
-- Entregas com bem sem ficha. Só o gestor recebe: ele cadastra a nota, então precisa do preço.
CREATE OR REPLACE FUNCTION _pat_entregas() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('entrega', n.id, 'contrato', c.id, 'numero', c.numero, 'empresa', c.empresa, 'data', n.data, 'nota', n.nota, 'local', n.local, 'quem_paga', to_jsonb(c.quem_paga), 'itens', q.b->'itens',
      'empenhos', (SELECT coalesce(jsonb_agg(jsonb_build_object('empenho', k.empenho, 'paga', k.paga) ORDER BY k.criado_em), '[]') FROM ct_empenhos k WHERE k.contrato_id = c.id AND k.ativo),
      'arquivo', (SELECT jsonb_build_object('caminho', a.caminho, 'nome', a.nome) FROM ct_arquivos a WHERE a.entrega_id = n.id AND a.ativo AND a.tipo = 'nota' AND a.caminho ~ '\.(pdf|xml)$' ORDER BY a.enviado_em LIMIT 1)) ORDER BY n.data, n.criado_em), '[]')
    FROM ct_entregas n JOIN ct_contratos c ON c.id = n.contrato_id AND c.ativo, LATERAL (SELECT _ct_entrega_bens(n.id) AS b) q WHERE n.anulada_em IS NULL AND (q.b->>'falta')::int > 0
$$;
-- Não é patrimônio (ou já estava cadastrado): sai da lista com motivo. Sem motivo, volta para a lista.
CREATE OR REPLACE FUNCTION pat_entrega_fora(p_entrega uuid, p_motivo text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); v text := _pat_txt(p_motivo); k uuid := (SELECT contrato_id FROM ct_entregas WHERE id = p_entrega AND anulada_em IS NULL);
BEGIN
  IF k IS NULL THEN RAISE EXCEPTION 'patrimonio: Esta entrega não está mais no contrato. Atualize a página.'; END IF;
  IF p_motivo IS NOT NULL AND length(coalesce(v, '')) NOT BETWEEN 5 AND 300 THEN RAISE EXCEPTION 'patrimonio: Diga por que não vira ficha, em até 300 letras.'; END IF;
  UPDATE ct_entrega_itens x SET sem_ficha = v, sem_ficha_por = e.eu, sem_ficha_em = now() FROM ct_itens i WHERE x.entrega_id = p_entrega AND i.id = x.item_id AND i.vira_bem AND (v IS NULL OR _ct_item_bens(p_entrega, i.id) < floor(x.quantidade));
  IF NOT FOUND THEN RAISE EXCEPTION 'patrimonio: Os bens desta entrega já têm ficha.'; END IF;
  PERFORM _ct_evento(k, CASE WHEN v IS NULL THEN 'pôs a entrega de volta na lista do Patrimônio' ELSE 'tirou a entrega da lista do Patrimônio: não vira ficha' END, v);
END $$;

-- ── Relatório ───────────────────────────────────────────────
-- p: { projeto, situacao: valendo|encerrados|todos, contrato }. Só os contratos que a pessoa vê por inteiro. O período é recortado na tela, com as mesmas entregas e pagamentos da ficha.
CREATE OR REPLACE FUNCTION ct_exportar(p_formato text, p jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); v_proj text := nullif(p->>'projeto', ''); v_um uuid := nullif(p->>'contrato', '')::uuid; v_sit text := coalesce(nullif(p->>'situacao', ''), 'todos'); l uuid[]; j projetos_institucionais;
BEGIN
  IF coalesce(p_formato, '') NOT IN ('pdf', 'xlsx') OR v_sit NOT IN ('valendo', 'encerrados', 'todos') THEN RAISE EXCEPTION 'contratos: Escolha o que baixar.'; END IF;
  IF v_proj IS NOT NULL AND v_proj <> 'sema' THEN SELECT * INTO j FROM projetos_institucionais WHERE codigo = v_proj; IF NOT FOUND THEN RAISE EXCEPTION 'contratos: Escolha o projeto na lista.'; END IF; END IF;
  l := ARRAY(SELECT c.id FROM ct_contratos c WHERE c.ativo AND (v_um IS NULL OR c.id = v_um) AND (v_proj IS NULL OR v_proj = ANY (c.quem_paga)) AND (v_sit = 'todos' OR (c.encerrado_em IS NULL) = (v_sit = 'valendo')) AND _ct_papel(c, e) <> 'resumo' ORDER BY c.empresa, c.numero);
  IF cardinality(l) = 0 THEN RAISE EXCEPTION 'contratos: Nenhum contrato para este relatório. Só entram os que você vê por inteiro.'; END IF;
  IF cardinality(l) > 300 THEN RAISE EXCEPTION 'contratos: São % contratos. Filtre por projeto ou situação.', cardinality(l); END IF;
  INSERT INTO ct_exportacoes (por, formato, projeto, contrato_id, contratos) VALUES (e.eu, p_formato, v_proj, v_um, cardinality(l));
  RETURN jsonb_build_object('hoje', _tarefa_hoje(), 'por', (SELECT nome_completo FROM usuarios WHERE id = e.eu), 'projeto', CASE WHEN j.codigo IS NOT NULL THEN jsonb_build_object('id', j.codigo, 'nome', j.nome, 'financiador', j.financiador, 'contrato', j.contrato) WHEN v_proj = 'sema' THEN '{"id": "sema", "nome": "Recurso da Secretaria"}'::jsonb END,
    'contratos', (SELECT jsonb_agg(ct_detalhe(c.id) - 'historico' - 'arquivos' - 'pode' - 'meses_pendentes' || jsonb_build_object('pago_projeto', CASE WHEN v_proj IS NOT NULL THEN _ct_pago_por(c, v_proj) END) ORDER BY x.o) FROM unnest(l) WITH ORDINALITY x(id, o) JOIN ct_contratos c ON c.id = x.id));
END $$;

-- ── O que já existia e passa a contar com isto ──────────────
-- Troca um trecho no corpo que está no banco. Aborta se o trecho não for único; se já foi trocado, não faz nada.
CREATE OR REPLACE FUNCTION pg_temp.troca487(f regprocedure, de text, para text) RETURNS void LANGUAGE plpgsql AS $t$
DECLARE d text := pg_get_functiondef(f);
BEGIN
  IF position(para IN d) > 0 THEN RETURN; END IF;
  IF (length(d) - length(replace(d, de, ''))) / length(de) <> 1 THEN RAISE EXCEPTION '487: % não é a função que esta migration conhece (%)', f, left(de, 60); END IF;
  EXECUTE replace(d, de, para);
END $t$;
DO $m$ DECLARE d text; a int; b int; BEGIN
  -- contas e quem vê
  PERFORM pg_temp.troca487('_ct_itens(ct_contratos)', '(SELECT coalesce(sum(x.quantidade), 0) AS q, max(n.data) AS ultima FROM ct_entrega_itens x JOIN ct_entregas n ON n.id = x.entrega_id AND n.anulada_em IS NULL WHERE x.item_id = i.id) r', '(SELECT coalesce(sum(m.quantidade), 0) AS q, max(m.data) AS ultima FROM _ct_movimentos(i.id, c) m) r');
  PERFORM pg_temp.troca487('_ct_papel(ct_contratos, ct_escopo)', 'OR (c.terceirizado AND _pes_e_cadastrador(e.eu)) THEN ''ler''', 'OR (c.terceirizado AND _pes_e_cadastrador(e.eu)) OR (c.combustivel AND nivel_efetivo(e.eu, ''frota'')::text = ''editar'') THEN ''ler''');
  PERFORM pg_temp.troca487('_ct_linha(ct_contratos, ct_escopo)', '''terceirizado'', c.terceirizado,', '''terceirizado'', c.terceirizado, ''combustivel'', c.combustivel,');
  PERFORM pg_temp.troca487('_ct_linha(ct_contratos, ct_escopo)', 'CASE WHEN c.tipo <> ''mensal'' AND n = 0 THEN ''itens'' END', 'CASE WHEN c.tipo <> ''mensal'' AND n = 0 AND NOT c.combustivel THEN ''itens'' END');
  PERFORM pg_temp.troca487('_ct_gente(uuid, boolean)', '  IF cardinality(v) = 0 THEN v := ARRAY(SELECT id FROM usuarios', '  IF p_todos AND EXISTS (SELECT 1 FROM ct_contratos WHERE id = p_contrato AND combustivel) THEN v := v || ARRAY(SELECT id FROM usuarios WHERE ativo AND perfil::text <> ''super_admin'' AND nivel_efetivo(id, ''frota'')::text = ''editar''); END IF;
  IF cardinality(v) = 0 THEN v := ARRAY(SELECT id FROM usuarios');
  PERFORM pg_temp.troca487('_ct_diferenca(ct_contratos, ct_contratos)', 'CASE WHEN c.lei IS DISTINCT FROM a.lei THEN', 'CASE WHEN c.combustivel <> a.combustivel THEN ''se é de combustível da frota'' END, CASE WHEN c.lei IS DISTINCT FROM a.lei THEN');
  -- cadastro
  PERFORM pg_temp.troca487('ct_salvar(uuid,jsonb,integer)', 'c.reforma := false; END IF;', 'c.reforma := false; c.combustivel := false; END IF;');
  PERFORM pg_temp.troca487('ct_salvar(uuid,jsonb,integer)', '  IF EXISTS (SELECT 1 FROM ct_contratos z WHERE z.ativo AND', '  IF p ? ''combustivel'' THEN c.combustivel := coalesce((p->>''combustivel'')::boolean, false); END IF;
  IF a.combustivel AND NOT c.combustivel AND _ct_recebeu(c.id) THEN RAISE EXCEPTION ''contratos: Este contrato já paga abastecimento. Ele continua sendo de combustível.''; END IF;
  IF c.combustivel THEN
    c.tipo := ''consumo''; c.entrega_ate := NULL;
    IF c.terceirizado THEN RAISE EXCEPTION ''contratos: O contrato é de terceirização ou de combustível, não dos dois.''; END IF;
    IF c.inicio IS NULL OR c.fim IS NULL THEN RAISE EXCEPTION ''contratos: Para a Frota usar o contrato, diga o início e o fim.''; END IF;
    IF NOT coalesce(a.combustivel, false) AND EXISTS (SELECT 1 FROM ct_itens WHERE contrato_id = c.id AND ativo) THEN RAISE EXCEPTION ''contratos: Tire os itens antes. No combustível da frota, o uso vem dos abastecimentos.''; END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM ct_contratos z WHERE z.ativo AND');
  PERFORM pg_temp.troca487('ct_salvar(uuid,jsonb,integer)', 'INSERT INTO ct_contratos (lei,', 'INSERT INTO ct_contratos (combustivel, lei,');
  PERFORM pg_temp.troca487('ct_salvar(uuid,jsonb,integer)', 'VALUES (c.lei,', 'VALUES (c.combustivel, c.lei,');
  PERFORM pg_temp.troca487('ct_salvar(uuid,jsonb,integer)', 'UPDATE ct_contratos SET lei = c.lei,', 'UPDATE ct_contratos SET combustivel = c.combustivel, lei = c.lei,');
  -- itens
  PERFORM pg_temp.troca487('ct_item_salvar(uuid,uuid,jsonb,integer)', 'SELECT coalesce(sum(x.quantidade), 0) INTO v_reg FROM ct_entrega_itens x JOIN ct_entregas n ON n.id = x.entrega_id AND n.anulada_em IS NULL WHERE x.item_id = i.id;', 'v_reg := _ct_registrado(i.id);');
  PERFORM pg_temp.troca487('ct_item_salvar(uuid,uuid,jsonb,integer)', '  IF p_id IS NOT NULL AND i.por_valor <> a.por_valor AND v_reg > 0 THEN', '  i.vira_bem := CASE WHEN i.por_valor THEN false WHEN p ? ''vira_bem'' THEN coalesce((p->>''vira_bem'')::boolean, false) WHEN p_id IS NULL THEN c.tipo = ''unica'' AND NOT c.reforma ELSE i.vira_bem END;
  IF p_id IS NOT NULL AND i.por_valor <> a.por_valor AND v_reg > 0 THEN');
  PERFORM pg_temp.troca487('ct_item_salvar(uuid,uuid,jsonb,integer)', '  IF i.quantidade < coalesce(i.usado_antes, 0) + v_reg THEN', '  IF c.combustivel AND (p_id IS NULL OR i.quantidade <> a.quantidade OR NOT i.por_valor) THEN RAISE EXCEPTION ''contratos: No combustível da frota, o item é o valor do contrato, e o uso vem dos abastecimentos.''; END IF;
  IF i.quantidade < coalesce(i.usado_antes, 0) + v_reg THEN');
  PERFORM pg_temp.troca487('ct_item_salvar(uuid,uuid,jsonb,integer)', 'INSERT INTO ct_itens (contrato_id,', 'INSERT INTO ct_itens (vira_bem, contrato_id,');
  PERFORM pg_temp.troca487('ct_item_salvar(uuid,uuid,jsonb,integer)', 'VALUES (c.id, i.descricao,', 'VALUES (i.vira_bem, c.id, i.descricao,');
  PERFORM pg_temp.troca487('ct_item_salvar(uuid,uuid,jsonb,integer)', 'UPDATE ct_itens SET descricao = i.descricao,', 'UPDATE ct_itens SET vira_bem = i.vira_bem, descricao = i.descricao,');
  PERFORM pg_temp.troca487('ct_item_salvar(uuid,uuid,jsonb,integer)', 'CASE WHEN i.unidade <> a.unidade THEN ''a unidade'' END,', 'CASE WHEN i.unidade <> a.unidade THEN ''a unidade'' END, CASE WHEN i.vira_bem <> a.vira_bem THEN ''se vira bem do Patrimônio'' END,');
  PERFORM pg_temp.troca487('ct_item_tirar(uuid,text)', '  IF EXISTS (SELECT 1 FROM ct_entrega_itens x', '  IF c.combustivel THEN RAISE EXCEPTION ''contratos: No combustível da frota, o item é o valor do contrato.''; END IF;
  IF EXISTS (SELECT 1 FROM ct_entrega_itens x');
  PERFORM pg_temp.troca487('ct_usado_antes(uuid,jsonb)', 'SELECT coalesce(sum(x.quantidade), 0) INTO r FROM ct_entrega_itens x JOIN ct_entregas z ON z.id = x.entrega_id AND z.anulada_em IS NULL WHERE x.item_id = i.id;', 'r := _ct_registrado(i.id);');
  -- entregas
  PERFORM pg_temp.troca487('ct_entregar(uuid,uuid,jsonb)', '  IF v_data IS NULL THEN', '  IF c.combustivel THEN RAISE EXCEPTION ''contratos: No combustível da frota, o uso vem dos abastecimentos validados.''; END IF;
  IF v_data IS NULL THEN');
  PERFORM pg_temp.troca487('ct_entregar(uuid,uuid,jsonb)', '|| left(array_to_string(v_oque, ''; ''), 600));', '|| left(array_to_string(v_oque, ''; ''), 600));
  IF (_ct_entrega_bens(p_id)->>''falta'')::int > 0 THEN
    INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
      SELECT ''sistema'', left(''Chegaram bens: '' || _ct_nome(c), 200), ''Entrega de '' || _ct_br(v_data) || '': '' || left(array_to_string(v_oque, ''; ''), 600) || ''. Cadastre no Patrimônio: o fornecedor e quem paga já vêm preenchidos.'', q, e.eu, jsonb_build_object(''modulo'', ''patrimonio'', ''subtipo'', ''patrimonio_contrato'', ''contrato_id'', c.id)
        FROM unnest(_pat_gestores()) q WHERE q IS DISTINCT FROM e.eu;
  END IF;');
  PERFORM pg_temp.troca487('ct_entrega_anular(uuid,text)', '  IF length(coalesce(btrim(p_motivo), '''')) < 5 THEN', '  IF (_ct_entrega_bens(n.id)->>''com_ficha'')::int > 0 THEN RAISE EXCEPTION ''contratos: Há bens do Patrimônio cadastrados por esta entrega. Anule as fichas antes.''; END IF;
  IF length(coalesce(btrim(p_motivo), '''')) < 5 THEN');
  -- o gestor do patrimônio abre a nota da entrega que vira bem
  PERFORM pg_temp.troca487('ct_arquivo_pode(text,text)', '  RETURN v <> ''resumo'' AND', '  IF EXISTS (SELECT 1 FROM ct_arquivos a WHERE a.caminho = p_caminho AND a.ativo AND a.tipo = ''nota'' AND _ct_entrega_bens(a.entrega_id) IS NOT NULL) AND coalesce((_pat_escopo(e.eu)).gere, false) THEN RETURN true; END IF;
  RETURN v <> ''resumo'' AND');
  -- leitura
  PERFORM pg_temp.troca487('ct_detalhe(uuid)', '|| CASE WHEN i.por_valor THEN ''{}''::jsonb ELSE jsonb_build_object(''unidade'', i.unidade,', '|| CASE WHEN i.por_valor THEN ''{}''::jsonb ELSE jsonb_build_object(''vira_bem'', (SELECT z.vira_bem FROM ct_itens z WHERE z.id = i.id), ''unidade'', i.unidade,');
  PERFORM pg_temp.troca487('ct_detalhe(uuid)', 'CASE WHEN v_le THEN to_jsonb(i) - ''ordem'' ELSE', 'CASE WHEN v_le THEN to_jsonb(i) - ''ordem'' || jsonb_build_object(''vira_bem'', (SELECT z.vira_bem FROM ct_itens z WHERE z.id = i.id)) ELSE');
  PERFORM pg_temp.troca487('ct_detalhe(uuid)', '''meu'', n.por = e.eu, ''fora'', n.data > c.fim', '''meu'', n.por = e.eu, ''bens'', CASE WHEN n.anulada_em IS NULL THEN _ct_entrega_bens(n.id) END, ''fora'', n.data > c.fim');
  PERFORM pg_temp.troca487('ct_detalhe(uuid)', '''equipe'', CASE WHEN c.terceirizado', '''frota'', CASE WHEN c.combustivel THEN _ct_frota(c, e) END,
    ''bens'', (SELECT jsonb_build_object(''n'', count(*), ''valor'', sum(b.valor), ''abre'', nivel_efetivo(e.eu, ''patrimonio'')::text IN (''visualizar'', ''editar''), ''gere'', coalesce((_pat_escopo(e.eu)).gere, false)) FROM pat_bens b JOIN pat_entradas n ON n.id = b.entrada_id WHERE n.contrato_id = c.id AND b.situacao <> ''anulado''),
    ''equipe'', CASE WHEN c.terceirizado');
  PERFORM pg_temp.troca487('ct_dados()', '''cuidadores'', CASE WHEN e.super', '''baixados'', CASE WHEN e.super THEN (SELECT coalesce(jsonb_agg(jsonb_build_object(''em'', x.em, ''quem'', x.quem, ''formato'', x.formato, ''projeto'', x.projeto, ''contrato'', x.numero, ''contratos'', x.contratos) ORDER BY x.em DESC), ''[]'')
      FROM (SELECT z.*, u.nome_completo AS quem, k.numero FROM ct_exportacoes z LEFT JOIN usuarios u ON u.id = z.por LEFT JOIN ct_contratos k ON k.id = z.contrato_id ORDER BY z.em DESC LIMIT 30) x) END,
    ''cuidadores'', CASE WHEN e.super');
  -- Patrimônio: a entrada diz o contrato; o bem diz o item
  PERFORM pg_temp.troca487('pat_entrada(jsonb)', 'v_pronta jsonb := ''[]'';', 'v_pronta jsonb := ''[]''; v_ct ct_contratos; v_ent ct_entregas;');
  PERFORM pg_temp.troca487('pat_entrada(jsonb)', '  IF v_chave IS NOT NULL AND length(v_chave) <> 44 THEN', '  IF nullif(p->>''entrega'', '''') IS NOT NULL THEN SELECT * INTO v_ent FROM ct_entregas WHERE id = (p->>''entrega'')::uuid AND anulada_em IS NULL FOR SHARE; IF NOT FOUND THEN RAISE EXCEPTION ''patrimonio: Esta entrega foi anulada em Contratos. Atualize a página.''; END IF; END IF;
  IF v_ent.id IS NOT NULL OR nullif(p->>''contrato'', '''') IS NOT NULL THEN SELECT * INTO v_ct FROM ct_contratos WHERE id = coalesce(v_ent.contrato_id, (p->>''contrato'')::uuid) AND ativo; IF NOT FOUND THEN RAISE EXCEPTION ''patrimonio: O contrato não está mais na lista. Atualize a página.''; END IF; END IF;
  IF v_chave IS NOT NULL AND length(v_chave) <> 44 THEN');
  PERFORM pg_temp.troca487('pat_entrada(jsonb)', 'INSERT INTO pat_entradas (id,', 'INSERT INTO pat_entradas (contrato_id, entrega_id, id,');
  PERFORM pg_temp.troca487('pat_entrada(jsonb)', 'VALUES (v_id, v_origem, _pat_txt(p->>''origem_detalhe''), _pat_txt(p->>''fornecedor''),', 'VALUES (v_ct.id, v_ent.id, v_id, v_origem, _pat_txt(p->>''origem_detalhe''), coalesce(_pat_txt(p->>''fornecedor''), v_ct.empresa),');
  PERFORM pg_temp.troca487('pat_entrada(jsonb)', 'INSERT INTO pat_bens (codigo,', 'INSERT INTO pat_bens (contrato_item_id, codigo,');
  PERFORM pg_temp.troca487('pat_entrada(jsonb)', 'VALUES (''SEMA-'' || v_cod,', 'VALUES ((SELECT x.item_id FROM ct_entrega_itens x WHERE x.entrega_id = v_ent.id AND x.item_id = nullif(l->>''contrato_item'', '''')::uuid), ''SEMA-'' || v_cod,');
  PERFORM pg_temp.troca487('pat_entrada(jsonb)', 'coalesce('', item '' || (l->>''item''), '''') ELSE '''' END);', 'coalesce('', item '' || (l->>''item''), '''') ELSE '''' END || coalesce('', pelo contrato '' || v_ct.numero, ''''));');
  PERFORM pg_temp.troca487('pat_entrada(jsonb)', 'UPDATE pat_bens SET modulo = ''frota'' WHERE id = ANY (v_ids); END IF;
  END LOOP;', 'UPDATE pat_bens SET modulo = ''frota'' WHERE id = ANY (v_ids); END IF;
  END LOOP;
  IF v_ct.id IS NOT NULL THEN
    SELECT string_agg(i.descricao || '', '' || floor(x.quantidade), ''; '') INTO f FROM ct_entrega_itens x JOIN ct_itens i ON i.id = x.item_id WHERE x.entrega_id = v_ent.id AND _ct_item_bens(v_ent.id, x.item_id) > floor(x.quantidade);
    IF f IS NOT NULL THEN RAISE EXCEPTION ''patrimonio: São mais bens do que chegou nesta entrega (%). Confira a quantidade.'', f; END IF;
    PERFORM _ct_evento(v_ct.id, ''cadastrou no Patrimônio '' || v_unidades || CASE v_unidades WHEN 1 THEN '' bem'' ELSE '' bens'' END || coalesce('' da entrega de '' || _ct_br(v_ent.data), '''') || '': '' || _pat_faixa(v_id));
  END IF;');
  PERFORM pg_temp.troca487('_pat_linha(pat_bens,text)', '''origem'', n.origem,', '''origem'', n.origem, ''contrato'', (SELECT jsonb_build_object(''id'', k.id, ''numero'', k.numero, ''empresa'', k.empresa) FROM ct_contratos k WHERE k.id = n.contrato_id),');
  PERFORM pg_temp.troca487('pat_dados()', '''projetos'', (SELECT coalesce(jsonb_agg(to_jsonb(j)', '''entregas'', CASE WHEN e.gere THEN _pat_entregas() ELSE ''[]'' END, ''contratos'', CASE WHEN e.gere THEN (SELECT coalesce(jsonb_agg(jsonb_build_object(''id'', k.id, ''numero'', k.numero, ''empresa'', k.empresa) ORDER BY k.empresa, k.numero), ''[]'') FROM ct_contratos k WHERE k.ativo AND NOT k.combustivel) ELSE ''[]'' END,
    ''projetos'', (SELECT coalesce(jsonb_agg(to_jsonb(j)');
  -- ficha do projeto: os contratos que ele paga, além do número
  PERFORM pg_temp.troca487('prj_detalhe(text)', '''contratos'', (SELECT count(*) FROM ct_contratos k', '''lista_contratos'', _ct_do_projeto(j.codigo), ''contratos'', (SELECT count(*) FROM ct_contratos k');
  -- o aviso de vencimento do combustível saía pelos Primeiros cadastros (480) e passa a sair por ct_rotina, 120, 60 e 30 dias antes: um aviso, não dois
  IF to_regprocedure('_renova_itens(date)') IS NOT NULL THEN
    d := pg_get_functiondef('_renova_itens(date)'::regprocedure); a := position('UNION ALL SELECT ''contrato'', ''frota''' IN d); b := position('UNION ALL SELECT ''substituicao''' IN d);
    IF a > 0 THEN IF b < a THEN RAISE EXCEPTION '487: _renova_itens não é a que esta migration conhece'; END IF; EXECUTE left(d, a - 1) || substr(d, b); END IF;
  END IF;
  -- Primeiros cadastros: como o de terceirização, o de combustível chega por outra porta (a pergunta da Frota) e terminaria a dos contratos que estão valendo sem ninguém responder
  IF position('contratos-vigentes' IN pg_get_functiondef(to_regprocedure('_rot_conta(text)'))) > 0 THEN
    PERFORM pg_temp.troca487('_rot_conta(text)', 'FROM ct_contratos WHERE ativo AND NOT terceirizado AND (', 'FROM ct_contratos WHERE ativo AND NOT terceirizado AND NOT combustivel AND (');
  END IF;
END $m$;
-- Contratos de combustível que já existirem entram na lista, com o saldo que tinham
UPDATE frota_contratos_combustivel f SET usado_antes = CASE WHEN valor_global IS NOT NULL AND saldo_atual IS NOT NULL THEN greatest(0, valor_global - saldo_atual - _frota_gasto(id)) END WHERE NOT EXISTS (SELECT 1 FROM ct_contratos c WHERE c.id = f.id);

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_ct\_%' OR proname LIKE 'ct\_%' OR proname IN ('_frota_gasto', '_frota_contrato_antes', '_frota_para_contratos', 'frota_inicializar_saldo_contrato', 'frota_ajustar_saldo_contrato', '_pat_entregas', 'pat_entrega_fora')) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND ((proname LIKE 'ct\_%' AND proname <> 'ct_rotina') OR proname = 'pat_entrega_fora') LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ── LGPD ────────────────────────────────────────────────────
UPDATE lgpd_tratamentos SET tabelas = ARRAY['ct_contratos', 'ct_itens', 'ct_entregas', 'ct_entrega_itens', 'ct_pessoas', 'ct_arquivos', 'ct_eventos', 'ct_cuidadores', 'ct_meses', 'ct_ocorrencias', 'ct_pagamentos', 'ct_empenhos', 'ct_termos', 'ct_prorrogacoes', 'ct_exportacoes'],
  observacoes = 'Migrations 484, 485 e 487. Nenhuma leitura direta das tabelas; arquivos em bucket privado. CPF de contratado não se registra. Do relatório do SICAF, lido no navegador, só se guarda o pagamento de empenho ligado a contrato, sem o nome do credor. O relatório em PDF e planilha leva o nome de gestor e fiscal, e fica registrado quem baixou.'
 WHERE codigo = 'TRAT-036';
