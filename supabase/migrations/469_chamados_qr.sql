-- 469 — Chamados de TI: quem atende, quem pede e o QR Code. Depende da 466.
-- Decisões do dono (29/12/2026): todos pedem; atende só o responsável pela DITEC e o Super Admin. Pedido sem conta pelo QR Code colado no equipamento.
--
-- A página sem conta (pages/chamado-qr.html) só alcança quatro funções, chamado_publico_*:
--   • o adesivo leva um código sorteado; plaqueta e série não valem ali, para ninguém varrer o cadastro. O número do Patrimônio (SEMA-000000)
--     vale porque é o que o adesivo dele leva, e devolve só o tipo do aparelho;
--   • quem pediu acompanha por um link com outro código, que deixa de valer 30 dias depois de encerrado. Por ele não saem o nome, o telefone
--     nem a anotação interna;
--   • limites: 3 pedidos abertos pelo QR por equipamento, 30 por hora no total e 40 mensagens por chamado.
-- Erros: 'chamado: texto', como na 466.

CREATE OR REPLACE FUNCTION pg_temp.trocar(f regprocedure, de text, para text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE d text := pg_get_functiondef(f); n int;
BEGIN
  IF position(para IN d) > 0 THEN RETURN; END IF;
  n := (length(d) - length(replace(d, de, ''))) / length(de);
  IF n <> 1 THEN RAISE EXCEPTION '469: % não é a que esta migration conhece (trecho achado % vezes)', f, n; END IF;
  EXECUTE replace(d, de, para);
END $$;

-- ── Quem atende ─────────────────────────────────────────────
-- Só a unidade dona do módulo (a DITEC): o que fica abaixo dela não atende
CREATE OR REPLACE FUNCTION _ch_unidades() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(x.unidade_org_id), '{}') FROM modulo_unidades x JOIN modulos m ON m.id = x.modulo_id WHERE m.chave = 'chamados'
$$;
-- O responsável: quem ocupa o cargo de chefia dela hoje, ou o substituto dentro do prazo
CREATE OR REPLACE FUNCTION _ch_chefia_ti() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(DISTINCT x.quem), '{}') FROM cargos c CROSS JOIN LATERAL (
      SELECT o.usuario_id AS quem FROM cargo_ocupacoes o WHERE o.cargo_id = c.id AND o.data_inicio <= _tarefa_hoje() AND (o.data_fim IS NULL OR o.data_fim >= _tarefa_hoje())
      UNION SELECT d.delegado_id FROM delegacoes_temporarias d WHERE d.cargo_id = c.id AND d.ativa AND d.data_inicio <= _tarefa_hoje() AND (d.data_fim IS NULL OR d.data_fim >= _tarefa_hoje())) x
   WHERE c.ativo AND c.unidade_org_id = ANY (_ch_unidades()) AND x.quem IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION _ch_equipe() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH chefia AS MATERIALIZED (SELECT _ch_chefia_ti() AS l) SELECT coalesce(array_agg(u.id), '{}') FROM usuarios u, chefia WHERE u.ativo AND (u.perfil = 'super_admin' OR u.id = ANY (chefia.l))
$$;
-- É a única conta de quem atende. Estar lotado na DITEC ou ser credenciado no módulo não basta.
CREATE OR REPLACE FUNCTION _ch_ti(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT coalesce(p = ANY (_ch_equipe()), false) $$;

-- ── Quem pede: toda conta da Secretaria ─────────────────────
SELECT pg_temp.trocar('_ch_eu(boolean)', $a$nivel_efetivo(v, 'chamados') = 'visualizar'$a$, $a$nivel_efetivo(v, 'chamados') <> 'sem_acesso'$a$);
-- Fica de fora só o pesquisador externo, que não é da Secretaria
DO $$ BEGIN
  UPDATE perfil_permissoes_padrao p SET nivel = 'visualizar' FROM modulos m WHERE m.id = p.modulo_id AND m.chave = 'chamados' AND p.nivel = 'sem_acesso' AND p.perfil::text IN ('brigadista', 'biologo', 'validador_brigada', 'validador_fauna');
END $$;

-- ── O que muda nas tabelas ──────────────────────────────────
ALTER TABLE ti_equipamentos ADD COLUMN IF NOT EXISTS qr text NOT NULL DEFAULT left(replace(gen_random_uuid()::text, '-', ''), 12);
CREATE UNIQUE INDEX IF NOT EXISTS uq_ti_equip_qr ON ti_equipamentos (qr);
COMMENT ON COLUMN ti_equipamentos.qr IS 'Código sorteado que vai no adesivo da TI. Não muda: o adesivo já está colado.';
ALTER TABLE chamados ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'conta' CHECK (origem IN ('conta', 'qr')), ADD COLUMN IF NOT EXISTS nome text CHECK (length(nome) <= 120), ADD COLUMN IF NOT EXISTS acompanhar text;
CREATE UNIQUE INDEX IF NOT EXISTS uq_chamados_acompanhar ON chamados (acompanhar);
CREATE INDEX IF NOT EXISTS idx_chamados_qr ON chamados (criado_em) WHERE origem = 'qr';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chamados_qr_completo') THEN
    ALTER TABLE chamados ADD CONSTRAINT chamados_qr_completo CHECK ((origem = 'qr') = (nome IS NOT NULL) AND (origem = 'qr') = (acompanhar IS NOT NULL));
  END IF;
END $$;
COMMENT ON COLUMN chamados.nome IS 'Quem pediu pelo QR Code, sem conta. Com conta, a pessoa é solicitante_id.';
COMMENT ON COLUMN chamados.acompanhar IS 'Código do link de acompanhamento de quem pediu sem conta.';
ALTER TABLE chamado_mensagens ADD COLUMN IF NOT EXISTS de_fora boolean NOT NULL DEFAULT false;
ALTER TABLE chamado_eventos ADD COLUMN IF NOT EXISTS de_fora boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN chamado_mensagens.de_fora IS 'Escrita por quem pediu sem conta, pelo link de acompanhamento.';

-- ── A mesa passa a mostrar quem pediu sem conta ─────────────
SELECT pg_temp.trocar('_ch_equip(ti_equipamentos)', $a$'codigo', b.codigo,$a$, $a$'codigo', b.codigo, 'qr', e.qr,$a$);
SELECT pg_temp.trocar('_ch_equip_achar(text)', $a$_ch_chave(b.serie), _ch_chave(e.serie))$a$, $a$_ch_chave(b.serie), _ch_chave(e.serie), _ch_chave(e.qr))$a$);
SELECT pg_temp.trocar('_ch_linha(chamados, ch_escopo)', $a$'solicitante', _ch_pessoa(c.solicitante_id)$a$, $a$'origem', c.origem, 'solicitante', CASE WHEN c.origem = 'qr' THEN jsonb_build_object('nome', c.nome) ELSE _ch_pessoa(c.solicitante_id) END$a$);
SELECT pg_temp.trocar('_ch_linha(chamados, ch_escopo)', $a$SELECT m.autor_id = c.solicitante_id FROM$a$, $a$SELECT m.de_fora OR coalesce(m.autor_id = c.solicitante_id, false) FROM$a$);
SELECT pg_temp.trocar('chamado_detalhe(uuid)', $a$'parado_texto', c.parado_texto,$a$, $a$'parado_texto', c.parado_texto, 'acompanhar', CASE WHEN e.ti THEN c.acompanhar END,$a$);
SELECT pg_temp.trocar('chamado_detalhe(uuid)', $a$'autor', _ch_pessoa(m.autor_id), 'da_ti', m.autor_id IS DISTINCT FROM c.solicitante_id AND$a$,
  $a$'autor', CASE WHEN m.de_fora THEN jsonb_build_object('nome', c.nome) ELSE _ch_pessoa(m.autor_id) END, 'da_ti', NOT m.de_fora AND (c.origem = 'qr' OR m.autor_id IS DISTINCT FROM c.solicitante_id) AND$a$);
SELECT pg_temp.trocar('chamado_detalhe(uuid)', $a$CASE WHEN x.autor_id IS NULL THEN 'Sistema'$a$, $a$CASE WHEN x.de_fora THEN c.nome WHEN x.autor_id IS NULL THEN 'Sistema'$a$);
-- sem conta não há com quem comparar: só a TI liga e tira equipamento
SELECT pg_temp.trocar('chamado_equipamento_ligar(uuid, uuid, boolean)', $a$IF NOT (e.ti OR c.solicitante_id = e.eu) THEN$a$, $a$IF NOT (e.ti OR coalesce(c.solicitante_id = e.eu, false)) THEN$a$);
-- três dias esperando a resposta de quem não tem conta: quem atende é que precisa saber, para ligar
SELECT pg_temp.trocar('chamados_rotina()', $a$PERFORM _ch_avisar(ARRAY[c.solicitante_id], 'chamado_pergunta', 'A TI ainda espera a sua resposta: ' || c.titulo, coalesce(c.parado_texto, 'Responda no chamado para o atendimento continuar.'), c.id);$a$,
  $a$PERFORM _ch_avisar(ARRAY[c.solicitante_id], 'chamado_pergunta', 'A TI ainda espera a sua resposta: ' || c.titulo, coalesce(c.parado_texto, 'Responda no chamado para o atendimento continuar.'), c.id),
        CASE WHEN c.origem = 'qr' THEN _ch_avisar(ARRAY[c.atendente_id], 'chamado_prazo', 'Sem resposta há 3 dias: ' || c.titulo, c.nome || ' pediu pelo QR Code e não recebe aviso. Contato: ' || c.contato || '.', c.id) END;$a$);

-- Reabrir é a mesma conta para quem tem e para quem não tem conta: volta para quem atendeu, se ainda atende; senão, para a fila
CREATE OR REPLACE FUNCTION _ch_reabrir(c chamados) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := CASE WHEN _ch_ti(c.atendente_id) THEN c.atendente_id END;
BEGIN
  UPDATE chamados SET situacao = CASE WHEN v IS NULL THEN 'recebido' ELSE 'analise' END, atendente_id = v, inicio_em = now(), respondido_em = CASE WHEN v IS NOT NULL THEN now() END, comecou_em = NULL, resolvido_em = NULL, encerrado_em = NULL,
    pausado_min = 0, nota = NULL, avisos = '{}', reaberturas = reaberturas + 1 WHERE id = c.id;
  PERFORM _ch_prazos(c.id);
  RETURN v;
END $$;
SELECT pg_temp.trocar('chamado_acao(uuid, text, jsonb)', $a$    -- volta para quem atendeu, se ainda é da TI; senão, para a fila
    v_para := CASE WHEN _ch_ti(c.atendente_id) THEN c.atendente_id END;
    UPDATE chamados SET situacao = CASE WHEN v_para IS NULL THEN 'recebido' ELSE 'analise' END, atendente_id = v_para, inicio_em = now(), respondido_em = CASE WHEN v_para IS NOT NULL THEN now() END, comecou_em = NULL, resolvido_em = NULL, encerrado_em = NULL,
      pausado_min = 0, nota = NULL, avisos = '{}', reaberturas = reaberturas + 1 WHERE id = c.id;
    v_msg := _ch_mensagem(c.id, 'reabertura', v_texto);
    PERFORM _ch_prazos(c.id), _ch_evento$a$, $a$    v_para := _ch_reabrir(c);
    v_msg := _ch_mensagem(c.id, 'reabertura', v_texto);
    PERFORM _ch_evento$a$);

-- ── Sem conta ───────────────────────────────────────────────
-- O equipamento do adesivo. Plaqueta e série não entram aqui de propósito.
CREATE OR REPLACE FUNCTION _ch_qr(p_codigo text) RETURNS ti_equipamentos LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v text := btrim(coalesce(p_codigo, '')); q ti_equipamentos;
BEGIN
  IF v ~* '^SEMA-[0-9]{6,9}$' THEN
    PERFORM _ch_sincronizar();   -- bem cadastrado agora há pouco
    SELECT e.* INTO q FROM ti_equipamentos e JOIN pat_bens b ON b.id = e.bem_id WHERE b.codigo = upper(v) AND _ch_equip_vale(e);
  ELSIF v ~* '^[0-9a-f]{12}$' THEN SELECT * INTO q FROM ti_equipamentos e WHERE e.qr = lower(v) AND _ch_equip_vale(e); END IF;
  RETURN q;
END $$;
CREATE OR REPLACE FUNCTION _ch_qr_curto(q ti_equipamentos) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('tipo', q.tipo, 'numero', coalesce('plaqueta ' || (x->>'tombamento'), x->>'codigo')) FROM (SELECT _ch_equip(q) AS x) z
$$;
CREATE OR REPLACE FUNCTION _ch_de_fora(c chamados, p_texto text, p_tipo text DEFAULT NULL, p_mensagem text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_mensagem IS NOT NULL THEN INSERT INTO chamado_mensagens (chamado_id, tipo, texto, de_fora) VALUES (c.id, p_tipo, p_mensagem, true); END IF;
  IF p_texto IS NOT NULL THEN INSERT INTO chamado_eventos (chamado_id, texto, de_fora) VALUES (c.id, p_texto, true); END IF;
  UPDATE chamados SET atualizado_em = clock_timestamp() WHERE id = c.id;
END $$;

CREATE OR REPLACE FUNCTION chamado_publico_equipamento(p_codigo text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q ti_equipamentos := _ch_qr(p_codigo);
BEGIN
  IF q.id IS NULL THEN RETURN jsonb_build_object('estado', CASE WHEN EXISTS (SELECT 1 FROM pat_bens WHERE codigo = upper(btrim(p_codigo)) AND situacao <> 'anulado') THEN 'patrimonio' ELSE 'nao_achou' END); END IF;
  RETURN _ch_qr_curto(q) || jsonb_build_object('estado', 'ok',
    'aberto_em', (SELECT max(c.criado_em) FROM chamado_bens x JOIN chamados c ON c.id = x.chamado_id WHERE x.equipamento_id = q.id AND x.ativo AND c.situacao IN ('recebido', 'analise', 'atendimento')),
    'categorias', (SELECT jsonb_agg(jsonb_build_object('codigo', k.codigo, 'nome', k.nome, 'dica', k.dica) ORDER BY k.ordem) FROM chamado_categorias k WHERE k.ativo AND NOT k.pede_aprovacao));
END $$;

-- p: { id, categoria, titulo, descricao, impede, afeta, nome, contato, local }. O id nasce no celular: repetir o envio não abre outro.
CREATE OR REPLACE FUNCTION chamado_publico_abrir(p_codigo text, p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q ti_equipamentos; c chamados; v uuid := (p->>'id')::uuid; v_titulo text := _ch_txt(p->>'titulo'); v_nome text := _ch_txt(p->>'nome'); v_contato text := _ch_txt(p->>'contato'); v_desc text := nullif(btrim(coalesce(p->>'descricao', '')), '');
BEGIN
  IF v IS NULL THEN RAISE EXCEPTION 'chamado: Atualize a página e tente de novo.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('chamado_publico'));   -- os limites contam um pedido por vez
  SELECT * INTO c FROM chamados WHERE id = v AND origem = 'qr';
  IF FOUND THEN RETURN jsonb_build_object('codigo', _ch_codigo(c.numero), 'acompanhar', c.acompanhar); END IF;
  q := _ch_qr(p_codigo);
  IF q.id IS NULL THEN RAISE EXCEPTION 'chamado: Equipamento não encontrado. Aponte a câmera para o adesivo outra vez.' USING HINT = 'nao_achou'; END IF;
  IF NOT EXISTS (SELECT 1 FROM chamado_categorias WHERE codigo = p->>'categoria' AND ativo AND NOT pede_aprovacao) THEN RAISE EXCEPTION 'chamado: Escolha sobre o que é.'; END IF;
  IF length(coalesce(v_titulo, '')) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'chamado: Diga o que está acontecendo, em 3 a 120 letras.'; END IF;
  IF length(v_desc) > 2000 THEN RAISE EXCEPTION 'chamado: Os detalhes passam de 2.000 letras.'; END IF;
  IF coalesce((p->>'impede')::int, -1) NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'chamado: Responda se isso impede o trabalho.'; END IF;
  IF coalesce((p->>'afeta')::int, -1) NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'chamado: Responda quem é afetado.'; END IF;
  IF coalesce(v_nome, '') !~ '\S{2,}\s+\S' OR length(v_nome) > 120 THEN RAISE EXCEPTION 'chamado: Escreva seu nome e sobrenome.'; END IF;
  IF length(regexp_replace(coalesce(v_contato, ''), '\D', '', 'g')) NOT BETWEEN 3 AND 13 OR length(v_contato) > 60 THEN RAISE EXCEPTION 'chamado: Escreva um telefone ou ramal, para a TI falar com você.'; END IF;
  IF (SELECT count(*) FROM chamado_bens x JOIN chamados k ON k.id = x.chamado_id WHERE x.equipamento_id = q.id AND k.origem = 'qr' AND k.situacao IN ('recebido', 'analise', 'atendimento')) >= 3 THEN
    RAISE EXCEPTION 'chamado: Este equipamento já tem 3 pedidos abertos. A TI já sabe: fale com ela por telefone.'; END IF;
  IF (SELECT count(*) FROM chamados WHERE origem = 'qr' AND criado_em > now() - interval '1 hour') >= 30 THEN RAISE EXCEPTION 'chamado: Chegaram muitos pedidos agora. Espere alguns minutos e tente de novo.'; END IF;
  INSERT INTO chamados (id, titulo, descricao, categoria, impede, afeta, prioridade, setor_id, local, contato, inicio_em, origem, nome, acompanhar)
  VALUES (v, v_titulo, v_desc, p->>'categoria', (p->>'impede')::int, (p->>'afeta')::int, _ch_prioridade((p->>'impede')::int, (p->>'afeta')::int), _tarefa_setor((_ch_equip(q)->>'setor_id')::uuid), left(_ch_txt(p->>'local'), 120), v_contato, now(), 'qr', v_nome, replace(gen_random_uuid()::text, '-', ''))
  RETURNING * INTO c;
  INSERT INTO chamado_bens (chamado_id, equipamento_id) VALUES (v, q.id);
  PERFORM _ch_prazos(v), _ch_de_fora(c, 'abriu o chamado pelo QR Code'), _ch_avisar(_ch_plantao(), 'chamado_novo', 'Chamado novo: ' || v_titulo, v_nome || ', pelo QR Code. Contato: ' || v_contato || '. Prioridade ' || _ch_prioridade_nome(c.prioridade) || '.', v);
  RETURN jsonb_build_object('codigo', _ch_codigo(c.numero), 'acompanhar', c.acompanhar);
END $$;

CREATE OR REPLACE FUNCTION _ch_do_link(p_link text) RETURNS chamados LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c FROM chamados c WHERE c.acompanhar = p_link AND c.origem = 'qr' AND (c.encerrado_em IS NULL OR c.encerrado_em > now() - interval '30 days')
$$;
CREATE OR REPLACE FUNCTION chamado_publico_ver(p_link text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c chamados := _ch_do_link(p_link);
BEGIN
  IF c.id IS NULL THEN RETURN jsonb_build_object('estado', 'nao_achou'); END IF;
  RETURN jsonb_build_object('estado', 'ok', 'codigo', _ch_codigo(c.numero), 'titulo', c.titulo, 'categoria', c.categoria, 'situacao', c.situacao, 'parado', c.parado, 'parado_em', c.parado_em, 'parado_texto', c.parado_texto, 'atendente', CASE WHEN c.atendente_id IS NOT NULL THEN jsonb_build_object('nome', _ch_nome(c.atendente_id)) END,
    'criado_em', c.criado_em, 'inicio_em', c.inicio_em, 'respondido_em', c.respondido_em, 'comecou_em', c.comecou_em, 'resolvido_em', c.resolvido_em, 'encerrado_em', c.encerrado_em, 'prazo_resposta', c.prazo_resposta, 'prazo_solucao', c.prazo_solucao, 'nota', c.nota,
    'equipamento', (SELECT _ch_qr_curto(q) FROM chamado_bens x JOIN ti_equipamentos q ON q.id = x.equipamento_id WHERE x.chamado_id = c.id AND x.ativo ORDER BY x.criado_em LIMIT 1),
    'mensagens', (SELECT coalesce(jsonb_agg(jsonb_build_object('tipo', m.tipo, 'texto', m.texto, 'da_ti', NOT m.de_fora, 'autor', CASE WHEN NOT m.de_fora THEN _ch_nome(m.autor_id) END, 'criado_em', m.criado_em) ORDER BY m.criado_em), '[]') FROM chamado_mensagens m WHERE m.chamado_id = c.id AND NOT m.interna),
    'pode', jsonb_build_object('responder', c.situacao NOT IN ('encerrado', 'cancelado'), 'confirmar', c.situacao = 'resolvido', 'reabrir', c.situacao IN ('resolvido', 'encerrado'), 'cancelar', c.situacao IN ('recebido', 'analise', 'atendimento')));
END $$;
-- p_acao: responder {texto} | confirmar {nota, texto} | reabrir {texto} | cancelar {texto}
CREATE OR REPLACE FUNCTION chamado_publico_agir(p_link text, p_acao text, p jsonb DEFAULT '{}') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c chamados; v_texto text := nullif(btrim(coalesce(p->>'texto', '')), ''); v_nota int; v_para uuid;
BEGIN
  SELECT * INTO c FROM chamados WHERE id = (_ch_do_link(p_link)).id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'chamado: Este link não vale mais.' USING HINT = 'nao_achou'; END IF;
  IF p_acao NOT IN ('responder', 'confirmar', 'reabrir', 'cancelar') OR NOT (chamado_publico_ver(p_link)->'pode'->>p_acao)::boolean THEN RAISE EXCEPTION 'chamado: Isto não vale mais para este chamado.' USING HINT = 'mudou'; END IF;
  IF length(v_texto) > 2000 THEN RAISE EXCEPTION 'chamado: O texto passa de 2.000 letras.'; END IF;
  IF p_acao IN ('responder', 'reabrir') AND length(coalesce(v_texto, '')) < (CASE p_acao WHEN 'reabrir' THEN 5 ELSE 1 END) THEN RAISE EXCEPTION 'chamado: %', CASE p_acao WHEN 'reabrir' THEN 'Escreva o que ainda falta.' ELSE 'Escreva a mensagem.' END; END IF;
  IF (SELECT count(*) FROM chamado_mensagens WHERE chamado_id = c.id AND de_fora) >= 40 THEN RAISE EXCEPTION 'chamado: Já são muitas mensagens neste chamado. Fale com a TI por telefone.'; END IF;
  CASE p_acao
  WHEN 'responder' THEN
    PERFORM _ch_de_fora(c, CASE WHEN c.parado = 'pessoa' THEN 'respondeu; o prazo voltou a contar' END, 'mensagem', v_texto);
    IF c.parado = 'pessoa' THEN PERFORM _ch_voltar(c); END IF;
    PERFORM _ch_avisar(CASE WHEN c.atendente_id IS NULL THEN _ch_plantao() ELSE ARRAY[c.atendente_id] END, 'chamado_mensagem', CASE WHEN c.parado = 'pessoa' THEN 'Respondeu: ' ELSE 'Mensagem em: ' END || c.titulo, c.nome || ': ' || v_texto, c.id);
  WHEN 'confirmar' THEN
    v_nota := nullif(p->>'nota', '')::int;
    IF v_nota NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'chamado: A nota vai de 1 a 5.'; END IF;
    UPDATE chamados SET situacao = 'encerrado', encerrado_em = now(), nota = v_nota WHERE id = c.id;
    PERFORM _ch_de_fora(c, 'confirmou que está resolvido' || coalesce(' e deu nota ' || v_nota, ''), 'confirmacao', v_texto), _ch_avisar(ARRAY[c.atendente_id], 'chamado_encerrado', 'Confirmado: ' || c.titulo, c.nome || ' confirmou que está resolvido' || coalesce(' e deu nota ' || v_nota, '') || '.', c.id);
  WHEN 'reabrir' THEN
    v_para := _ch_reabrir(c);
    PERFORM _ch_de_fora(c, 'reabriu o chamado', 'reabertura', v_texto), _ch_avisar(CASE WHEN v_para IS NULL THEN _ch_plantao() ELSE ARRAY[v_para] END, 'chamado_reaberto', 'Chamado reaberto: ' || c.titulo, c.nome || ': ' || v_texto, c.id);
  WHEN 'cancelar' THEN
    UPDATE chamados SET situacao = 'cancelado', encerrado_em = now(), parado = NULL, parado_em = NULL, parado_texto = NULL WHERE id = c.id;
    PERFORM _ch_de_fora(c, 'cancelou o chamado', 'cancelamento', coalesce(v_texto, 'Não preciso mais.')), _ch_avisar(ARRAY[c.atendente_id], 'chamado_cancelado', 'Chamado cancelado: ' || c.titulo, c.nome || ': ' || coalesce(v_texto, 'não precisa mais.'), c.id);
  END CASE;
END $$;

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_ch\_%' OR proname LIKE 'chamado\_publico\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'chamado\_publico\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon', f);
  END LOOP;
END $$;

-- ── LGPD ────────────────────────────────────────────────────
DO $$ BEGIN
  UPDATE lgpd_tratamentos SET categorias_titulares = ARRAY['servidores e colaboradores da Secretaria', 'quem pede ajuda pelo QR Code, sem conta', 'pessoas citadas em textos e arquivos'],
    origem_detalhe = 'Escrito pela própria pessoa, com conta ou pelo QR Code do equipamento, pela TI ou trazido da planilha de bens do Estado.',
    observacoes = 'Migrations 466 e 469. Nenhuma leitura direta das tabelas; arquivos em bucket privado. Quem procura um equipamento pelo número vê só o que ele é, nunca com quem está. Pelo QR Code, sem conta, grava-se nome, telefone ou ramal e o pedido; o link de acompanhamento não mostra nome nem telefone e deixa de valer 30 dias depois de encerrado.'
   WHERE codigo = 'TRAT-032';
END $$;
