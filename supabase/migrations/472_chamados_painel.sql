-- 472 — Chamados de TI: medidas de cada chamado, o painel de quem atende e o adesivo de equipamento com baixa. Depende da 469.
-- O tempo é medido quando a coisa acontece e fica gravado: mudar o expediente ou reabrir depois não reescreve o que já foi.
--   resposta_min / resposta_ok   do pedido até alguém assumir, na primeira vez
--   solucao_min  / solucao_ok    até a última solução, somando as voltas de quem foi reaberto e sem o tempo parado. No prazo = todas as voltas no prazo
-- Só conta o expediente da TI (_ch_uteis). O que falta medir é medido na próxima mudança do chamado: a conta é pelo estado, não pelo evento.

ALTER TABLE chamados ADD COLUMN IF NOT EXISTS resposta_min integer, ADD COLUMN IF NOT EXISTS resposta_ok boolean, ADD COLUMN IF NOT EXISTS solucao_min integer, ADD COLUMN IF NOT EXISTS solucao_ok boolean,
  ADD COLUMN IF NOT EXISTS voltas_min integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS atrasou boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN chamados.solucao_min IS 'Minutos de expediente até resolver, sem o tempo parado. Reaberto: soma as voltas anteriores (voltas_min).';
COMMENT ON COLUMN chamados.atrasou IS 'Alguma volta anterior à última reabertura passou do prazo.';

CREATE OR REPLACE FUNCTION _ch_medir() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.reaberturas > OLD.reaberturas THEN
    NEW.voltas_min := coalesce(OLD.solucao_min, OLD.voltas_min); NEW.atrasou := OLD.atrasou OR NOT coalesce(OLD.solucao_ok, true);
    NEW.solucao_min := NULL; NEW.solucao_ok := NULL;
  END IF;
  IF NEW.resposta_min IS NULL AND NEW.respondido_em IS NOT NULL AND NEW.inicio_em IS NOT NULL THEN
    NEW.resposta_min := _ch_uteis(NEW.inicio_em, NEW.respondido_em); NEW.resposta_ok := NEW.prazo_resposta IS NULL OR NEW.respondido_em <= NEW.prazo_resposta;
  END IF;
  IF NEW.solucao_min IS NULL AND NEW.resolvido_em IS NOT NULL AND NEW.inicio_em IS NOT NULL THEN
    NEW.solucao_min := NEW.voltas_min + greatest(0, _ch_uteis(NEW.inicio_em, NEW.resolvido_em) - NEW.pausado_min); NEW.solucao_ok := NOT NEW.atrasou AND (NEW.prazo_solucao IS NULL OR NEW.resolvido_em <= NEW.prazo_solucao);
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER trg_ch_medir BEFORE UPDATE ON chamados FOR EACH ROW EXECUTE FUNCTION _ch_medir();
-- os que já existem: a medida sai do próprio gatilho
DO $$ BEGIN UPDATE chamados SET titulo = titulo WHERE (respondido_em IS NOT NULL AND resposta_min IS NULL) OR (resolvido_em IS NOT NULL AND solucao_min IS NULL); END $$;

-- ── O painel ────────────────────────────────────────────────
-- Uma linha por chamado, sem o nome de quem pediu; as contas são da tela (js/chamados-painel.js). Só para quem atende.
-- Entram os que chegaram ou foram resolvidos desde p_de, e todos os abertos. Pedido que a chefia ainda não aprovou, ou recusou, não chegou à TI: fica fora.
CREATE OR REPLACE FUNCTION chamados_painel(p_de date DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(true); r jsonb;
BEGIN
  WITH l AS MATERIALIZED (
    SELECT c.*, (c.criado_em AT TIME ZONE 'America/Rio_Branco')::date AS dia, (c.resolvido_em AT TIME ZONE 'America/Rio_Branco')::date AS fim, c.situacao IN ('recebido', 'analise', 'atendimento') AS aberto,
      ARRAY(SELECT x.equipamento_id FROM chamado_bens x WHERE x.chamado_id = c.id AND x.ativo ORDER BY x.criado_em) AS eq
      FROM chamados c WHERE c.inicio_em IS NOT NULL),
  v AS (SELECT * FROM l WHERE p_de IS NULL OR aberto OR dia >= p_de OR fim >= p_de),
  q AS (SELECT DISTINCT unnest(eq) AS id FROM v)
  SELECT jsonb_build_object('hoje', _tarefa_hoje(), 'dia_min', _ch_dia_min(), 'desde', p_de, 'primeiro', (SELECT min(dia) FROM l),
    'categorias', (SELECT jsonb_object_agg(codigo, nome) FROM chamado_categorias),
    'pessoas', (SELECT coalesce(jsonb_object_agg(z.id, _ch_nome(z.id)), '{}') FROM (SELECT DISTINCT atendente_id AS id FROM v WHERE atendente_id IS NOT NULL) z),
    'equipamentos', (SELECT coalesce(jsonb_object_agg(t.id, _ch_equip_curto(t) || jsonb_build_object('setor', _ch_equip(t)->'setor', 'estado', t.estado)), '{}') FROM q JOIN ti_equipamentos t ON t.id = q.id),
    'chamados', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'codigo', _ch_codigo(v.numero), 'titulo', v.titulo, 'dia', v.dia, 'fim', v.fim, 'situacao', v.situacao, 'parado', v.parado, 'parado_dias', CASE WHEN v.parado IS NOT NULL THEN _ch_dias(v.parado_em) END,
        'cat', v.categoria, 'pri', v.prioridade, 'setor', coalesce(u.sigla::text, ''), 'quem', coalesce(v.atendente_id::text, ''), 'origem', v.origem, 'nota', v.nota, 'reaberto', v.reaberturas > 0,
        'resposta', v.resposta_min, 'resposta_ok', v.resposta_ok, 'solucao', v.solucao_min, 'solucao_ok', v.solucao_ok, 'eq', to_jsonb(v.eq),
        'venceu', v.aberto AND v.parado IS NULL AND coalesce(CASE WHEN v.situacao = 'recebido' THEN v.prazo_resposta ELSE v.prazo_solucao END < now(), false)) ORDER BY v.dia DESC, v.numero DESC), '[]')
      FROM v LEFT JOIN unidades_organizacionais u ON u.id = v.setor_id)) INTO r;
  RETURN r;
END $$;

-- ── Adesivo de computador que já teve baixa no Patrimônio (470) ──
-- Dizia "não é de informática". Agora diz que o equipamento não está mais em uso. O resto da função é o da 469.
CREATE OR REPLACE FUNCTION chamado_publico_equipamento(p_codigo text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q ti_equipamentos := _ch_qr(p_codigo); v text := btrim(coalesce(p_codigo, '')); b pat_bens; v_ti boolean;
BEGIN
  IF q.id IS NULL THEN
    SELECT x.* INTO b FROM pat_bens x WHERE x.codigo = upper(v) OR x.id = (SELECT e.bem_id FROM ti_equipamentos e WHERE v ~* '^[0-9a-f]{12}$' AND e.qr = lower(v));
    v_ti := b.categoria IN ('informatica', 'comunicacao') OR EXISTS (SELECT 1 FROM ti_equipamentos e WHERE e.bem_id = b.id);
    RETURN jsonb_build_object('estado', CASE WHEN b.id IS NULL OR b.situacao = 'anulado' THEN 'nao_achou' WHEN b.situacao = 'baixado' AND v_ti THEN 'baixado' WHEN b.codigo = upper(v) THEN 'patrimonio' ELSE 'nao_achou' END);
  END IF;
  RETURN _ch_qr_curto(q) || jsonb_build_object('estado', 'ok',
    'aberto_em', (SELECT max(c.criado_em) FROM chamado_bens x JOIN chamados c ON c.id = x.chamado_id WHERE x.equipamento_id = q.id AND x.ativo AND c.situacao IN ('recebido', 'analise', 'atendimento')),
    'categorias', (SELECT jsonb_agg(jsonb_build_object('codigo', k.codigo, 'nome', k.nome, 'dica', k.dica) ORDER BY k.ordem) FROM chamado_categorias k WHERE k.ativo AND NOT k.pede_aprovacao));
END $$;

DO $$ DECLARE f regprocedure; BEGIN
  FOREACH f IN ARRAY ARRAY['_ch_medir()', 'chamados_painel(date)']::regprocedure[] LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f); END LOOP;
  GRANT EXECUTE ON FUNCTION chamados_painel(date) TO authenticated;
END $$;
