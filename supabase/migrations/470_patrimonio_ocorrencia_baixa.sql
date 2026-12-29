-- 470 — Patrimônio, etapa 4: ocorrência, conserto e baixa.
-- Plano em docs/patrimonio/plano.md. Precisa da 463 e da 467. Rodar de novo não muda nada.
--
--   Ocorrência (OC-0001): defeito, acidente, bem não encontrado, furto. Registra quem responde pelo bem, quem cuida do módulo em que ele é usado ou o gestor. Uma aberta por bem.
--   Conserto: sai e volta. Quem responde pelo bem continua respondendo. Veículo não: a manutenção dele é na Frota.
--   Baixa (BX-0001): o gestor pede, a chefia decide com a senha. Nunca quem pediu, nem quem responde pelo bem. O que a chefia aprova é o que ela leu (impressão digital).
-- pat_bens.situacao só ganha "baixado". Furtado, no conserto e com baixa pedida saem das tabelas novas: não há dois lugares para discordar.
-- Módulos: baixa aqui = baixado lá. Lá, bem com ficha não é baixado direto; a resposta diz onde pedir.

ALTER TABLE pat_bens DROP CONSTRAINT IF EXISTS pat_bens_situacao_check,
  ADD CONSTRAINT pat_bens_situacao_check CHECK (situacao IN ('sem_destino', 'guardado', 'em_uso', 'emprestado', 'baixado', 'anulado'));

CREATE TABLE IF NOT EXISTS pat_ocorrencias (
  id             uuid PRIMARY KEY,   -- gerado no navegador: enviar de novo não registra duas vezes
  numero         integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  bem_id         uuid NOT NULL REFERENCES pat_bens(id),
  tipo           text NOT NULL CHECK (tipo IN ('defeito', 'acidente', 'extravio', 'furto')),
  situacao       text NOT NULL DEFAULT 'aberta' CHECK (situacao IN ('aberta', 'encerrada')),
  ocorrido_em    date NOT NULL,
  lugar          text CHECK (length(lugar) <= 200),
  relato         text NOT NULL CHECK (length(btrim(relato)) BETWEEN 10 AND 8000),   -- o que vier depois entra no fim, com data e nome
  boletim        text CHECK (length(boletim) <= 60),
  responsavel_id uuid REFERENCES usuarios(id),   -- quem respondia pelo bem quando foi registrada
  desfecho       text CHECK (desfecho IN ('resolvido', 'continua', 'consertado', 'encontrado', 'engano', 'baixa')),
  desfecho_texto text CHECK (length(desfecho_texto) <= 1000),
  registrado_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,   -- vazio = veio do aplicativo do Biomonitor
  registrado_em  timestamptz NOT NULL DEFAULT now(),
  encerrada_por  uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  encerrada_em   timestamptz,
  CHECK ((situacao = 'encerrada') = (desfecho IS NOT NULL AND encerrada_em IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pat_ocorrencia_aberta ON pat_ocorrencias (bem_id) WHERE situacao = 'aberta';
CREATE INDEX IF NOT EXISTS idx_pat_ocorrencias_bem ON pat_ocorrencias (bem_id);

CREATE TABLE IF NOT EXISTS pat_consertos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bem_id        uuid NOT NULL REFERENCES pat_bens(id),
  ocorrencia_id uuid REFERENCES pat_ocorrencias(id),
  oficina       text NOT NULL CHECK (length(btrim(oficina)) BETWEEN 3 AND 120),
  servico       text NOT NULL CHECK (length(btrim(servico)) BETWEEN 5 AND 500),
  saiu_em       date NOT NULL,
  previsto_para date NOT NULL,
  voltou_em     date,
  resultado     text CHECK (resultado IN ('consertado', 'sem_conserto')),
  custo         numeric(14,2) CHECK (custo >= 0),   -- só para quem vê valor
  texto         text CHECK (length(texto) <= 500),
  criado_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  fechado_por   uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  CHECK ((voltou_em IS NULL) = (resultado IS NULL)), CHECK (previsto_para >= saiu_em), CHECK (voltou_em >= saiu_em)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pat_conserto_aberto ON pat_consertos (bem_id) WHERE voltou_em IS NULL;
CREATE INDEX IF NOT EXISTS idx_pat_consertos_bem ON pat_consertos (bem_id);

CREATE TABLE IF NOT EXISTS pat_baixas (
  id            uuid PRIMARY KEY,   -- gerado no navegador
  numero        integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  motivo        text NOT NULL CHECK (motivo IN ('inservivel', 'furto', 'extravio', 'acidente', 'doacao', 'leilao', 'devolvido')),
  justificativa text NOT NULL CHECK (length(btrim(justificativa)) BETWEEN 20 AND 2000),
  destino       text CHECK (length(destino) <= 200),
  processo      text CHECK (length(processo) <= 60),
  situacao      text NOT NULL DEFAULT 'pedida' CHECK (situacao IN ('pedida', 'aprovada', 'recusada', 'cancelada')),
  pedido_por    uuid NOT NULL REFERENCES usuarios(id),
  pedido_em     timestamptz NOT NULL DEFAULT now(),
  decidido_por  uuid REFERENCES usuarios(id),
  decidido_em   timestamptz,
  resposta      text CHECK (length(resposta) <= 1000),
  hash          text,   -- impressão digital do que foi aprovado
  -- quem pede não aprova: vale no banco, por qualquer caminho
  CONSTRAINT pat_baixa_outra_pessoa CHECK (situacao <> 'aprovada' OR (hash IS NOT NULL AND decidido_por IS NOT NULL AND decidido_por <> pedido_por))
);
-- Cópia do bem como estava no pedido
CREATE TABLE IF NOT EXISTS pat_baixa_itens (
  baixa_id        uuid NOT NULL REFERENCES pat_baixas(id),
  bem_id          uuid NOT NULL REFERENCES pat_bens(id),
  codigo          text NOT NULL,
  descricao       text NOT NULL,
  serie           text,
  condicao        text NOT NULL,
  valor           numeric(14,2) NOT NULL,
  valor_hoje      numeric(14,2),                  -- no dia da aprovação
  responsavel_id  uuid REFERENCES usuarios(id),   -- quem respondia por ele quando a baixa foi aprovada
  desfeita_em     timestamptz,                    -- o bem apareceu e voltou ao patrimônio
  desfeita_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  desfeita_motivo text CHECK (length(desfeita_motivo) <= 500),
  PRIMARY KEY (baixa_id, bem_id)
);
CREATE INDEX IF NOT EXISTS idx_pat_baixa_itens_bem ON pat_baixa_itens (bem_id);

ALTER TABLE pat_termo_itens      ADD COLUMN IF NOT EXISTS baixa_id uuid REFERENCES pat_baixas(id);   -- o termo acabou para este bem sem devolução
ALTER TABLE pat_arquivos         ADD COLUMN IF NOT EXISTS assunto_id uuid;                          -- ocorrência, conserto ou baixa a que o documento pertence
ALTER TABLE pat_arquivos         ADD COLUMN IF NOT EXISTS rotulo text CHECK (rotulo IN ('foto', 'boletim', 'laudo', 'comprovante'));
ALTER TABLE equipamentos_brigada ADD COLUMN IF NOT EXISTS baixado_em timestamptz;                   -- a única lista que não tinha situação
CREATE INDEX IF NOT EXISTS idx_pat_arquivos_assunto ON pat_arquivos (assunto_id) WHERE assunto_id IS NOT NULL;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['pat_ocorrencias', 'pat_consertos', 'pat_baixas', 'pat_baixa_itens'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
    IF t <> 'pat_baixa_itens' THEN EXECUTE format('CREATE OR REPLACE TRIGGER %I AFTER INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar(''id'')', 'trg_trilha_' || t, t); END IF;
  END LOOP;
  FOR t IN SELECT sequencename FROM pg_sequences WHERE schemaname = 'public' AND sequencename LIKE 'pat\_%' LOOP EXECUTE format('REVOKE ALL ON SEQUENCE %I FROM PUBLIC, anon, authenticated', t); END LOOP;
END $$;

-- ── Peças internas ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pat_ocorrencia_cod(n integer) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT 'OC-' || lpad(n::text, greatest(4, length(n::text)), '0') $$;
CREATE OR REPLACE FUNCTION _pat_baixa_cod(n integer) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT 'BX-' || lpad(n::text, greatest(4, length(n::text)), '0') $$;
CREATE OR REPLACE FUNCTION _pat_ocorrencia_nome(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE p WHEN 'defeito' THEN 'defeito ou dano' WHEN 'acidente' THEN 'acidente' WHEN 'extravio' THEN 'bem não encontrado' WHEN 'furto' THEN 'furto ou roubo' END
$$;
CREATE OR REPLACE FUNCTION _pat_baixa_nome(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE p WHEN 'inservivel' THEN 'sem uso possível' WHEN 'furto' THEN 'furto ou roubo' WHEN 'extravio' THEN 'não foi encontrado' WHEN 'acidente' THEN 'perda total em acidente' WHEN 'doacao' THEN 'doação' WHEN 'leilao' THEN 'leilão ou venda' WHEN 'devolvido' THEN 'devolvido a quem é o dono' END
$$;
CREATE OR REPLACE FUNCTION _pat_ocorrencia_de(p_bem uuid) RETURNS pat_ocorrencias LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT o FROM pat_ocorrencias o WHERE bem_id = p_bem AND situacao = 'aberta' $$;
CREATE OR REPLACE FUNCTION _pat_conserto_de(p_bem uuid) RETURNS pat_consertos LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT s FROM pat_consertos s WHERE bem_id = p_bem AND voltou_em IS NULL $$;
CREATE OR REPLACE FUNCTION _pat_baixa_de(p_bem uuid) RETURNS pat_baixas LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT x FROM pat_baixas x JOIN pat_baixa_itens i ON i.baixa_id = x.id WHERE i.bem_id = p_bem AND x.situacao = 'pedida' LIMIT 1
$$;
-- O que impede de mexer no bem agora, já em frase. p_sumido = false: pedir a baixa de um bem furtado é justamente o caminho dele.
CREATE OR REPLACE FUNCTION _pat_preso(p_bem uuid, p_sumido boolean DEFAULT true) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN _pat_termo_aberto(p_bem) IS NOT NULL THEN 'já está num termo esperando aceite'
    WHEN (_pat_conserto_de(p_bem)).id IS NOT NULL THEN 'está no conserto, em ' || (_pat_conserto_de(p_bem)).oficina || '. Registre a volta antes'
    WHEN (_pat_baixa_de(p_bem)).id IS NOT NULL THEN 'está no pedido de baixa ' || _pat_baixa_cod((_pat_baixa_de(p_bem)).numero)
    WHEN p_sumido AND (_pat_ocorrencia_de(p_bem)).tipo IN ('furto', 'extravio') THEN 'tem uma ocorrência aberta: ' || _pat_ocorrencia_nome((_pat_ocorrencia_de(p_bem)).tipo) || ' (' || _pat_ocorrencia_cod((_pat_ocorrencia_de(p_bem)).numero) || ')' END
$$;
CREATE OR REPLACE FUNCTION _pat_chefes() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT coalesce(array_agg(id), '{}') FROM usuarios WHERE ativo AND _pat_conta(id) AND _pat_chefia(id) $$;
-- Quem registra ocorrência deste bem: o gestor, quem responde por ele e quem cuida do módulo em que ele é usado
CREATE OR REPLACE FUNCTION _pat_avisa(b pat_bens, e pat_escopo) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT b.situacao NOT IN ('anulado', 'baixado') AND (e.gere OR coalesce(b.responsavel_id = e.eu, false) OR (b.modulo IS NOT NULL AND nivel_efetivo(e.eu, b.modulo)::text = 'editar'))
$$;

-- Documentos de uma ocorrência, conserto ou baixa. p: [{ caminho, nome, rotulo }], já enviados para a pasta do bem
CREATE OR REPLACE FUNCTION _pat_anexar(p_bem uuid, p_assunto uuid, p jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a jsonb; n int := 0;
BEGIN
  IF jsonb_typeof(p) IS DISTINCT FROM 'array' THEN RETURN 0; END IF;
  IF (SELECT count(*) FROM pat_arquivos WHERE assunto_id = p_assunto) + jsonb_array_length(p) > 20 THEN RAISE EXCEPTION 'patrimonio: São até 20 arquivos.'; END IF;
  FOR a IN SELECT x FROM jsonb_array_elements(p) x LOOP
    IF NOT _pat_arquivo_chegou(a->>'caminho', p_bem) OR EXISTS (SELECT 1 FROM pat_arquivos WHERE caminho = a->>'caminho') THEN RAISE EXCEPTION 'patrimonio: O arquivo % não chegou. Envie de novo.', coalesce(a->>'nome', ''); END IF;
    INSERT INTO pat_arquivos (bem_id, tipo, caminho, nome, assunto_id, rotulo, enviado_por)
    VALUES (p_bem, 'documento', a->>'caminho', left(coalesce(_pat_txt(a->>'nome'), 'arquivo'), 200), p_assunto, a->>'rotulo', auth.uid());
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
CREATE OR REPLACE FUNCTION _pat_arquivos_de(p_assunto uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('caminho', caminho, 'nome', nome, 'rotulo', rotulo) ORDER BY criado_em), '[]') FROM pat_arquivos WHERE assunto_id = p_assunto AND ativo
$$;
CREATE OR REPLACE FUNCTION _pat_boletim_ok(o pat_ocorrencias) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT o.boletim IS NOT NULL AND EXISTS (SELECT 1 FROM pat_arquivos WHERE assunto_id = o.id AND rotulo = 'boletim' AND ativo)
$$;
-- O cadastro do módulo acompanha. Brigada não tem situação: só a data da baixa. Veículo só muda na baixa e na volta dela.
CREATE OR REPLACE FUNCTION _pat_modulo_marcar(b pat_bens, p_como text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF b.modulo IS NULL OR (b.modulo = 'frota' AND p_como = 'manutencao') THEN RETURN; END IF;
  IF b.modulo = 'brigadas' THEN
    IF p_como <> 'manutencao' THEN UPDATE equipamentos_brigada SET baixado_em = CASE p_como WHEN 'baixado' THEN now() END WHERE bem_id = b.id; END IF;
    RETURN;
  END IF;
  IF p_como = 'livre' THEN EXECUTE format('UPDATE %I SET status = %L WHERE bem_id = $1 AND status::text IN (''manutencao'', ''baixado'')', _pat_modulo_tabela(b.modulo), CASE b.modulo WHEN 'agua' THEN 'ativo' ELSE 'disponivel' END) USING b.id;
  ELSE EXECUTE format('UPDATE %I SET status = %L WHERE bem_id = $1 AND status::text <> ''baixado''', _pat_modulo_tabela(b.modulo), p_como) USING b.id; END IF;
END $$;

-- ── Ocorrência ──────────────────────────────────────────────
-- p: { id, bem, tipo, ocorrido_em, lugar, relato, condicao, boletim, arquivos }
CREATE OR REPLACE FUNCTION pat_ocorrencia_registrar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); b pat_bens; o pat_ocorrencias; v_id uuid := nullif(p->>'id', '')::uuid; v_dia date := nullif(p->>'ocorrido_em', '')::date; v_txt text := btrim(coalesce(p->>'relato', '')); v_cond text := nullif(p->>'condicao', ''); v_oque text;
BEGIN
  IF v_id IS NULL THEN RAISE EXCEPTION 'patrimonio: Recarregue a página e tente de novo.'; END IF;
  IF EXISTS (SELECT 1 FROM pat_ocorrencias WHERE id = v_id AND registrado_por = e.eu) THEN RETURN v_id; END IF;
  SELECT * INTO b FROM pat_bens WHERE id = nullif(p->>'bem', '')::uuid FOR UPDATE;
  IF NOT FOUND OR NOT _pat_avisa(b, e) THEN RAISE EXCEPTION 'patrimonio: Só quem responde pelo bem, quem cuida do módulo dele ou o gestor registra uma ocorrência.' USING ERRCODE = '42501'; END IF;
  IF coalesce(p->>'tipo', '') NOT IN ('defeito', 'acidente', 'extravio', 'furto') THEN RAISE EXCEPTION 'patrimonio: Diga o que aconteceu.'; END IF;
  IF v_dia IS NULL OR v_dia > _pat_hoje() OR v_dia < b.adquirido_em THEN RAISE EXCEPTION 'patrimonio: Confira o dia: não pode ser depois de hoje nem antes de o bem chegar (%).', to_char(b.adquirido_em, 'DD/MM/YYYY'); END IF;
  IF length(v_txt) NOT BETWEEN 10 AND 2000 THEN RAISE EXCEPTION 'patrimonio: Conte o que aconteceu, em 10 a 2.000 letras.'; END IF;
  IF v_cond IS NOT NULL AND v_cond NOT IN ('novo', 'bom', 'regular', 'ruim', 'inservivel') THEN RAISE EXCEPTION 'patrimonio: Escolha o estado na lista.'; END IF;
  IF (_pat_ocorrencia_de(b.id)).id IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: Este bem já tem uma ocorrência aberta (%). Acrescente o que falta nela.', _pat_ocorrencia_cod((_pat_ocorrencia_de(b.id)).numero); END IF;
  INSERT INTO pat_ocorrencias (id, bem_id, tipo, ocorrido_em, lugar, relato, boletim, responsavel_id, registrado_por)
  VALUES (v_id, b.id, p->>'tipo', v_dia, left(_pat_txt(p->>'lugar'), 200), v_txt, left(_pat_txt(p->>'boletim'), 60), b.responsavel_id, e.eu) RETURNING * INTO o;
  PERFORM _pat_anexar(b.id, o.id, p->'arquivos');
  UPDATE pat_bens SET condicao = CASE WHEN o.tipo IN ('defeito', 'acidente') THEN coalesce(v_cond, condicao) ELSE condicao END, pedido = CASE WHEN pedido->>'tipo' = 'problema' THEN NULL ELSE pedido END, versao = versao + 1, atualizado_em = now() WHERE id = b.id;
  -- o relato fica na ocorrência: o histórico é lido por quem acompanha o projeto
  PERFORM _pat_evento(b.id, 'registrou a ocorrência ' || _pat_ocorrencia_cod(o.numero) || ': ' || _pat_ocorrencia_nome(o.tipo));
  v_oque := b.descricao || ' (' || b.codigo || ')';
  PERFORM _pat_avisar(_pat_gestores(), 'patrimonio_ocorrencia', initcap(left(_pat_ocorrencia_nome(o.tipo), 1)) || substr(_pat_ocorrencia_nome(o.tipo), 2) || ': ' || v_oque, _pat_nome(e.eu) || ': ' || left(v_txt, 400), b.id);
  IF NOT coalesce(_pat_gestores() @> ARRAY[b.responsavel_id], false) THEN PERFORM _pat_avisar(ARRAY[b.responsavel_id], 'patrimonio_resposta', 'Ocorrência registrada: ' || v_oque, _pat_nome(e.eu) || ' registrou: ' || _pat_ocorrencia_nome(o.tipo) || '. O bem continua no seu nome.', b.id); END IF;
  RETURN o.id;
END $$;

-- O que faltou: mais texto, o número e o arquivo do boletim, fotos. p: { texto, boletim, arquivos }
CREATE OR REPLACE FUNCTION pat_ocorrencia_completar(p_ocorrencia uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); o pat_ocorrencias; b pat_bens; v_txt text := nullif(btrim(coalesce(p->>'texto', '')), ''); v_bo text := left(_pat_txt(p->>'boletim'), 60); n int;
BEGIN
  SELECT * INTO o FROM pat_ocorrencias WHERE id = p_ocorrencia FOR UPDATE;
  IF FOUND THEN SELECT * INTO b FROM pat_bens WHERE id = o.bem_id; END IF;
  IF o.id IS NULL OR NOT (_pat_avisa(b, e) OR coalesce(e.eu = o.registrado_por, false) OR coalesce(e.eu = o.responsavel_id, false)) THEN RAISE EXCEPTION 'patrimonio: Ocorrência não encontrada ou fora do seu acesso.' USING ERRCODE = '42501'; END IF;
  IF o.situacao <> 'aberta' THEN RAISE EXCEPTION 'patrimonio: Esta ocorrência já foi encerrada.'; END IF;
  n := _pat_anexar(o.bem_id, o.id, p->'arquivos');
  IF v_txt IS NULL AND v_bo IS NULL AND n = 0 THEN RAISE EXCEPTION 'patrimonio: Escreva algo ou escolha um arquivo.'; END IF;
  IF length(v_txt) > 1000 THEN RAISE EXCEPTION 'patrimonio: São até 1.000 letras por vez.'; END IF;
  UPDATE pat_ocorrencias SET boletim = coalesce(v_bo, boletim), relato = relato || CASE WHEN v_txt IS NULL THEN '' ELSE E'\n\nEm ' || to_char(_pat_hoje(), 'DD/MM/YYYY') || ', ' || _pat_nome(e.eu) || ': ' || v_txt END WHERE id = o.id;
  PERFORM _pat_evento(o.bem_id, 'completou a ocorrência ' || _pat_ocorrencia_cod(o.numero));
  IF NOT e.gere THEN PERFORM _pat_avisar(_pat_gestores(), 'patrimonio_ocorrencia', 'Ocorrência completada: ' || b.descricao || ' (' || b.codigo || ')', _pat_nome(e.eu) || ' acrescentou: ' || concat_ws(', ', CASE WHEN v_bo IS NOT NULL THEN 'boletim ' || v_bo END, CASE WHEN n > 0 THEN n || CASE n WHEN 1 THEN ' arquivo' ELSE ' arquivos' END END, left(v_txt, 300)) || '.', o.bem_id); END IF;
END $$;

CREATE OR REPLACE FUNCTION _pat_ocorrencia_fechar(p_bem uuid, p_desfecho text, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o pat_ocorrencias;
BEGIN
  UPDATE pat_ocorrencias SET situacao = 'encerrada', desfecho = p_desfecho, desfecho_texto = left(_pat_txt(p_texto), 1000), encerrada_por = auth.uid(), encerrada_em = now() WHERE bem_id = p_bem AND situacao = 'aberta' RETURNING * INTO o;
  IF FOUND THEN PERFORM _pat_evento(p_bem, 'encerrou a ocorrência ' || _pat_ocorrencia_cod(o.numero) || CASE p_desfecho WHEN 'resolvido' THEN ': resolvida' WHEN 'continua' THEN ': o bem fica como está' WHEN 'consertado' THEN ': consertado' WHEN 'encontrado' THEN ': o bem foi encontrado' WHEN 'engano' THEN ': registrada por engano' ELSE ', com a baixa do bem' END); END IF;
END $$;
-- Encerrar sem conserto e sem baixa. Bem furtado ou perdido só encerra se apareceu; se não, o caminho é a baixa.
CREATE OR REPLACE FUNCTION pat_ocorrencia_encerrar(p_ocorrencia uuid, p_desfecho text, p_texto text, p_condicao text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); o pat_ocorrencias; b pat_bens;
BEGIN
  SELECT * INTO o FROM pat_ocorrencias WHERE id = p_ocorrencia FOR UPDATE;
  IF NOT FOUND OR o.situacao <> 'aberta' THEN RAISE EXCEPTION 'patrimonio: Esta ocorrência já foi encerrada.'; END IF;
  b := _pat_exigir(o.bem_id, e);
  IF coalesce(p_desfecho, '') <> 'engano' AND NOT (CASE WHEN o.tipo IN ('defeito', 'acidente') THEN coalesce(p_desfecho, '') IN ('resolvido', 'continua') ELSE coalesce(p_desfecho, '') = 'encontrado' END) THEN RAISE EXCEPTION 'patrimonio: Diga como terminou. Se o bem não vai voltar ao uso, peça a baixa.'; END IF;
  IF length(coalesce(_pat_txt(p_texto), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Escreva como terminou.'; END IF;
  IF p_condicao IS NOT NULL AND p_condicao NOT IN ('novo', 'bom', 'regular', 'ruim', 'inservivel') THEN RAISE EXCEPTION 'patrimonio: Escolha o estado na lista.'; END IF;
  IF _pat_preso(b.id, false) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % %.', b.codigo, _pat_preso(b.id, false); END IF;
  PERFORM _pat_ocorrencia_fechar(b.id, p_desfecho, p_texto);
  UPDATE pat_bens SET condicao = coalesce(p_condicao, condicao), versao = versao + 1, atualizado_em = now() WHERE id = b.id;
  -- o aviso do gestor abre o Controle de bens; o das outras pessoas, Meus bens
  PERFORM _pat_avisar(ARRAY(SELECT q FROM unnest(ARRAY[o.registrado_por, b.responsavel_id]) q WHERE (q = ANY (_pat_gestores())) = g), CASE WHEN g THEN 'patrimonio_ocorrencia' ELSE 'patrimonio_resposta' END, 'Ocorrência encerrada: ' || b.descricao || ' (' || b.codigo || ')', left(_pat_txt(p_texto), 500), b.id) FROM (VALUES (true), (false)) v(g);
END $$;

-- Extravio avisado pelo monitor no aplicativo do Biomonitor chega aqui sozinho. Nunca pode travar o envio do celular.
CREATE OR REPLACE FUNCTION _pat_do_biomonitor() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b pat_bens; n int; v_quem text := coalesce((SELECT nome_completo FROM monitores_biodiversidade WHERE id = NEW.monitor_id), 'Um monitor');
BEGIN
  IF NEW.tipo::text NOT IN ('extravio', 'perda') THEN RETURN NULL; END IF;
  BEGIN
    SELECT x.* INTO b FROM biomonitor_equipamentos q JOIN pat_bens x ON x.id = q.bem_id WHERE q.id = NEW.equipamento_id AND x.situacao NOT IN ('anulado', 'baixado');
    IF NOT FOUND OR (_pat_ocorrencia_de(b.id)).id IS NOT NULL THEN RETURN NULL; END IF;
    INSERT INTO pat_ocorrencias (id, bem_id, tipo, ocorrido_em, relato, responsavel_id) VALUES (gen_random_uuid(), b.id, 'extravio', greatest(b.adquirido_em, (NEW.criado_em AT TIME ZONE 'America/Rio_Branco')::date), left(v_quem || ' avisou pelo aplicativo do Biomonitor: ' || NEW.descricao, 2000), b.responsavel_id) RETURNING numero INTO n;
    PERFORM _pat_evento(b.id, 'avisou pelo aplicativo do Biomonitor que não encontrou o bem (' || _pat_ocorrencia_cod(n) || ')');
    PERFORM _pat_avisar(_pat_gestores(), 'patrimonio_ocorrencia', 'Bem não encontrado: ' || b.descricao || ' (' || b.codigo || ')', v_quem || ': ' || left(NEW.descricao, 400), b.id);
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'patrimonio: ocorrência do Biomonitor não copiada: %', SQLERRM; END;
  RETURN NULL;
END $$;
DO $$ BEGIN CREATE OR REPLACE TRIGGER trg_pat_ocorrencia AFTER INSERT ON biomonitor_equipamento_ocorrencias FOR EACH ROW EXECUTE FUNCTION _pat_do_biomonitor(); END $$;

-- ── Conserto ────────────────────────────────────────────────
-- p: { bem, oficina, servico, saiu_em, previsto_para, arquivos }
CREATE OR REPLACE FUNCTION pat_conserto_sair(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir((p->>'bem')::uuid, e); v_sai date := nullif(p->>'saiu_em', '')::date; v_ate date := nullif(p->>'previsto_para', '')::date; s pat_consertos;
BEGIN
  IF b.modulo = 'frota' AND EXISTS (SELECT 1 FROM frota_veiculos WHERE bem_id = b.id) THEN RAISE EXCEPTION 'patrimonio: A manutenção do veículo é aberta na Frota.'; END IF;
  IF _pat_preso(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % %.', b.codigo, _pat_preso(b.id); END IF;
  IF _pat_na_rua(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % %', b.codigo, _pat_na_rua(b.id); END IF;
  IF length(coalesce(_pat_txt(p->>'oficina'), '')) < 3 THEN RAISE EXCEPTION 'patrimonio: Diga para onde vai.'; END IF;
  IF length(coalesce(_pat_txt(p->>'servico'), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga o que precisa ser feito.'; END IF;
  IF v_sai IS NULL OR v_sai > _pat_hoje() OR v_sai < b.adquirido_em THEN RAISE EXCEPTION 'patrimonio: Confira o dia em que saiu.'; END IF;
  IF v_ate IS NULL OR v_ate < v_sai OR v_ate > v_sai + 366 THEN RAISE EXCEPTION 'patrimonio: Diga quando deve voltar, em até um ano.'; END IF;
  INSERT INTO pat_consertos (bem_id, ocorrencia_id, oficina, servico, saiu_em, previsto_para, criado_por)
  VALUES (b.id, (_pat_ocorrencia_de(b.id)).id, left(_pat_txt(p->>'oficina'), 120), left(_pat_txt(p->>'servico'), 500), v_sai, v_ate, e.eu) RETURNING * INTO s;
  PERFORM _pat_anexar(b.id, s.id, p->'arquivos');
  UPDATE pat_bens SET versao = versao + 1, atualizado_em = now() WHERE id = b.id;
  PERFORM _pat_modulo_marcar(b, 'manutencao');
  PERFORM _pat_evento(b.id, 'mandou para o conserto em ' || s.oficina || ', volta prevista para ' || to_char(v_ate, 'DD/MM/YYYY'), s.servico);
  PERFORM _pat_avisar(ARRAY[b.responsavel_id], 'patrimonio_resposta', 'Foi para o conserto: ' || b.descricao || ' (' || b.codigo || ')', 'Em ' || s.oficina || ', com volta prevista para ' || to_char(v_ate, 'DD/MM/YYYY') || '. O bem continua no seu nome.', b.id);
  RETURN s.id;
END $$;
-- p: { bem, voltou_em, resultado, condicao, custo, local_id, texto, arquivos }. Consertado encerra a ocorrência; sem conserto, ela espera a baixa.
CREATE OR REPLACE FUNCTION pat_conserto_voltar(p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir((p->>'bem')::uuid, e); s pat_consertos := _pat_conserto_de(b.id); v_dia date := nullif(p->>'voltou_em', '')::date; v_ok boolean := p->>'resultado' = 'consertado'; v_local uuid := nullif(p->>'local_id', '')::uuid; v_custo numeric := nullif(p->>'custo', '')::numeric; v_cond text := nullif(p->>'condicao', '');
BEGIN
  IF s.id IS NULL THEN RAISE EXCEPTION 'patrimonio: % não está no conserto.', b.codigo; END IF;
  IF coalesce(p->>'resultado', '') NOT IN ('consertado', 'sem_conserto') THEN RAISE EXCEPTION 'patrimonio: Diga se foi consertado.'; END IF;
  IF v_dia IS NULL OR v_dia > _pat_hoje() OR v_dia < s.saiu_em THEN RAISE EXCEPTION 'patrimonio: Confira o dia em que voltou.'; END IF;
  IF v_custo < 0 THEN RAISE EXCEPTION 'patrimonio: Confira o custo.'; END IF;
  IF coalesce(v_cond, '') NOT IN ('novo', 'bom', 'regular', 'ruim', 'inservivel') THEN RAISE EXCEPTION 'patrimonio: Diga em que estado voltou.'; END IF;
  IF v_local IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pat_locais WHERE id = v_local AND ativo) THEN RAISE EXCEPTION 'patrimonio: Escolha o lugar na lista.'; END IF;
  UPDATE pat_consertos SET voltou_em = v_dia, resultado = p->>'resultado', custo = v_custo, texto = left(_pat_txt(p->>'texto'), 500), fechado_por = e.eu WHERE id = s.id;
  PERFORM _pat_anexar(b.id, s.id, p->'arquivos');
  UPDATE pat_bens SET condicao = v_cond, local_id = coalesce(v_local, local_id), versao = versao + 1, atualizado_em = now() WHERE id = b.id;
  PERFORM _pat_evento(b.id, 'recebeu do conserto' || CASE WHEN v_ok THEN ', consertado' ELSE ', sem conserto possível' END, p->>'texto');
  IF v_ok THEN
    IF s.ocorrencia_id IS NOT NULL THEN PERFORM _pat_ocorrencia_fechar(b.id, 'consertado', coalesce(_pat_txt(p->>'texto'), 'Consertado em ' || s.oficina)); END IF;
    PERFORM _pat_modulo_marcar(b, 'livre');
  END IF;
  PERFORM _pat_avisar(ARRAY[b.responsavel_id], 'patrimonio_resposta', 'Voltou do conserto: ' || b.descricao || ' (' || b.codigo || ')', CASE WHEN v_ok THEN 'Está consertado.' ELSE 'Não teve conserto. O gestor vai dizer o que fazer com ele.' END, b.id);
END $$;

-- ── Baixa ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pat_baixa_hash(p_baixa uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT encode(sha256(convert_to(concat_ws('|', _pat_baixa_cod(x.numero), x.motivo, x.justificativa, x.destino, x.processo, x.pedido_por, extract(epoch FROM x.pedido_em),
    (SELECT string_agg(concat_ws(';', i.codigo, i.descricao, i.serie, i.condicao, i.valor), '|' ORDER BY i.codigo) FROM pat_baixa_itens i WHERE i.baixa_id = x.id),
    (SELECT string_agg(a.caminho, '|' ORDER BY a.caminho) FROM pat_arquivos a WHERE a.assunto_id = x.id)), 'UTF8')), 'hex') FROM pat_baixas x WHERE x.id = p_baixa
$$;
CREATE OR REPLACE FUNCTION _pat_baixa_oque(p_baixa uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN count(*) = 1 THEN min(descricao) || ' (' || min(codigo) || ')' ELSE count(*) || ' bens' END FROM pat_baixa_itens WHERE baixa_id = p_baixa
$$;
-- Por que este bem não pode ter baixa por este motivo agora. Vale no pedido e de novo na aprovação.
CREATE OR REPLACE FUNCTION _pat_baixa_impede(b pat_bens, p_motivo text) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE o pat_ocorrencias := _pat_ocorrencia_de(b.id);
BEGIN
  IF _pat_na_rua(b.id) IS NOT NULL AND (b.modulo = 'frota' OR p_motivo NOT IN ('furto', 'extravio', 'acidente')) THEN RETURN _pat_na_rua(b.id); END IF;
  IF p_motivo IN ('furto', 'extravio', 'acidente') THEN
    IF o.id IS NULL OR o.tipo <> p_motivo THEN RETURN 'não tem ocorrência aberta de ' || _pat_ocorrencia_nome(p_motivo) || '. Registre antes: a baixa parte dela.'; END IF;
    IF p_motivo = 'furto' AND NOT _pat_boletim_ok(o) THEN RETURN 'ainda está sem o boletim de ocorrência. Anexe o número e o arquivo antes.'; END IF;
  ELSIF b.responsavel_id IS NOT NULL THEN RETURN 'está com ' || _pat_nome(b.responsavel_id) || '. Receba de volta antes.';
  ELSIF o.tipo IN ('furto', 'extravio') THEN RETURN 'tem uma ocorrência aberta: ' || _pat_ocorrencia_nome(o.tipo) || '. O motivo da baixa é esse, ou encerre a ocorrência.'; END IF;
  RETURN NULL;
END $$;
-- p: { id, bens: [uuid], motivo, justificativa, destino, processo, arquivos }. Os arquivos foram enviados para a pasta do primeiro bem da lista.
CREATE OR REPLACE FUNCTION pat_baixa_pedir(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); v_id uuid := nullif(p->>'id', '')::uuid; v_mot text := coalesce(p->>'motivo', ''); v_bens uuid[]; v_um uuid := (p->'bens'->>0)::uuid; x uuid; b pat_bens; t pat_baixas; v_por text;
BEGIN
  IF v_id IS NULL THEN RAISE EXCEPTION 'patrimonio: Recarregue a página e tente de novo.'; END IF;
  IF EXISTS (SELECT 1 FROM pat_baixas WHERE id = v_id AND pedido_por = e.eu) THEN RETURN v_id; END IF;
  v_bens := ARRAY(SELECT DISTINCT q::uuid FROM jsonb_array_elements_text(coalesce(p->'bens', '[]')) q ORDER BY 1);
  IF cardinality(v_bens) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'patrimonio: Escolha de 1 a 100 bens.'; END IF;
  IF _pat_baixa_nome(v_mot) IS NULL THEN RAISE EXCEPTION 'patrimonio: Escolha o motivo da baixa.'; END IF;
  IF length(btrim(coalesce(p->>'justificativa', ''))) NOT BETWEEN 20 AND 2000 THEN RAISE EXCEPTION 'patrimonio: Explique o pedido, em 20 a 2.000 letras. É o que a chefia vai ler.'; END IF;
  IF v_mot IN ('doacao', 'leilao', 'devolvido') AND length(coalesce(_pat_txt(p->>'destino'), '')) < 3 THEN RAISE EXCEPTION 'patrimonio: Diga para quem o bem vai.'; END IF;
  FOREACH x IN ARRAY v_bens LOOP
    b := _pat_exigir(x, e);
    v_por := coalesce(_pat_preso(b.id, false) || '.', _pat_baixa_impede(b, v_mot));
    IF v_por IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % %', b.codigo, v_por; END IF;
  END LOOP;
  INSERT INTO pat_baixas (id, motivo, justificativa, destino, processo, pedido_por) VALUES (v_id, v_mot, btrim(p->>'justificativa'), CASE WHEN v_mot IN ('doacao', 'leilao', 'devolvido') THEN left(_pat_txt(p->>'destino'), 200) END, left(_pat_txt(p->>'processo'), 60), e.eu) RETURNING * INTO t;
  IF _pat_anexar(v_um, v_id, p->'arquivos') = 0 AND v_mot IN ('inservivel', 'doacao', 'leilao', 'devolvido') THEN RAISE EXCEPTION 'patrimonio: %', CASE v_mot WHEN 'inservivel' THEN 'Anexe uma foto do estado do bem ou o laudo.' ELSE 'Anexe o documento que autoriza ou comprova a saída.' END; END IF;
  FOREACH x IN ARRAY v_bens LOOP
    SELECT * INTO b FROM pat_bens WHERE id = x;
    INSERT INTO pat_baixa_itens (baixa_id, bem_id, codigo, descricao, serie, condicao, valor) VALUES (v_id, b.id, b.codigo, concat_ws(' ', b.descricao, b.marca, b.modelo), b.serie, CASE v_mot WHEN 'inservivel' THEN 'inservivel' ELSE b.condicao END, b.valor);
    PERFORM _pat_evento(b.id, 'pediu a baixa ' || _pat_baixa_cod(t.numero) || ': ' || _pat_baixa_nome(v_mot));
  END LOOP;
  PERFORM _pat_avisar(_pat_chefes(), 'patrimonio_baixa', 'Baixa para decidir: ' || _pat_baixa_oque(v_id), _pat_nome(e.eu) || ' pediu a baixa: ' || _pat_baixa_nome(v_mot) || '. Leia o pedido e decida com a sua senha.', v_um);
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION pat_baixa_decidir(p_baixa uuid, p_aprova boolean, p_texto text, p_hash text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); t pat_baixas; i pat_baixa_itens; b pat_bens; v_por text; v_oque text;
BEGIN
  IF NOT e.chefia THEN RAISE EXCEPTION 'patrimonio: Quem decide a baixa é a chefia.' USING ERRCODE = '42501'; END IF;
  SELECT * INTO t FROM pat_baixas WHERE id = p_baixa FOR UPDATE;
  IF NOT FOUND OR t.situacao <> 'pedida' THEN RAISE EXCEPTION 'patrimonio: Este pedido já foi %.', coalesce(t.situacao, 'retirado'); END IF;
  IF t.pedido_por = e.eu THEN RAISE EXCEPTION 'patrimonio: Quem pede a baixa não decide. Outra pessoa da chefia precisa decidir.' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM pat_baixa_itens y JOIN pat_bens z ON z.id = y.bem_id WHERE y.baixa_id = t.id AND z.responsavel_id = e.eu) THEN RAISE EXCEPTION 'patrimonio: Quem responde pelo bem não decide a baixa dele.' USING ERRCODE = '42501'; END IF;
  v_oque := _pat_baixa_oque(t.id);
  IF NOT coalesce(p_aprova, false) THEN
    IF length(coalesce(_pat_txt(p_texto), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga por que está recusando.'; END IF;
    UPDATE pat_baixas SET situacao = 'recusada', decidido_por = e.eu, decidido_em = now(), resposta = left(_pat_txt(p_texto), 1000) WHERE id = t.id;
    FOR i IN SELECT * FROM pat_baixa_itens WHERE baixa_id = t.id LOOP PERFORM _pat_evento(i.bem_id, 'recusou a baixa ' || _pat_baixa_cod(t.numero), p_texto); END LOOP;
    PERFORM _pat_avisar(ARRAY[t.pedido_por], 'patrimonio_baixa', 'Baixa recusada: ' || v_oque, _pat_nome(e.eu) || ': ' || _pat_txt(p_texto), (SELECT bem_id FROM pat_baixa_itens WHERE baixa_id = t.id ORDER BY codigo LIMIT 1));
    RETURN;
  END IF;
  IF p_hash IS DISTINCT FROM _pat_baixa_hash(t.id) THEN RAISE EXCEPTION 'patrimonio: O pedido mudou depois que você abriu. Confira de novo antes de aprovar.'; END IF;
  PERFORM _pat_senha();
  UPDATE pat_baixas SET situacao = 'aprovada', decidido_por = e.eu, decidido_em = now(), resposta = left(_pat_txt(p_texto), 1000), hash = p_hash WHERE id = t.id;
  FOR i IN SELECT * FROM pat_baixa_itens WHERE baixa_id = t.id ORDER BY codigo LOOP
    b := _pat_exigir(i.bem_id, e);
    v_por := coalesce(_pat_preso(b.id, false) || '.', _pat_baixa_impede(b, t.motivo));   -- o pedido já não está "pedida": só acusa o que mudou desde então
    IF v_por IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % %', b.codigo, v_por; END IF;
    UPDATE pat_baixa_itens SET valor_hoje = _pat_valor_em(b, _pat_hoje()), responsavel_id = b.responsavel_id WHERE baixa_id = t.id AND bem_id = b.id;
    UPDATE pat_termo_itens y SET baixa_id = t.id FROM pat_termos z WHERE z.id = y.termo_id AND z.situacao = 'aceito' AND y.bem_id = b.id AND y.devolucao_id IS NULL AND y.baixa_id IS NULL;
    UPDATE pat_termos z SET situacao = 'encerrado', encerrado_em = now() WHERE z.situacao = 'aceito' AND z.pessoa_id = b.responsavel_id AND NOT EXISTS (SELECT 1 FROM pat_termo_itens y WHERE y.termo_id = z.id AND y.devolucao_id IS NULL AND y.baixa_id IS NULL);
    UPDATE pat_vinculos SET ate = greatest(desde, _pat_hoje()) WHERE bem_id = b.id AND papel = 'usado' AND ate IS NULL;
    UPDATE pat_bens SET situacao = 'baixado', condicao = i.condicao, responsavel_id = NULL, setor_id = NULL, devolver_ate = NULL, pedido = NULL, versao = versao + 1, atualizado_em = now() WHERE id = b.id;
    PERFORM _pat_ocorrencia_fechar(b.id, 'baixa', 'Baixa ' || _pat_baixa_cod(t.numero));
    PERFORM _pat_modulo_marcar(b, 'baixado');
    PERFORM _pat_evento(b.id, 'aprovou a baixa ' || _pat_baixa_cod(t.numero) || ' com a senha: ' || _pat_baixa_nome(t.motivo), p_texto);
    PERFORM _pat_avisar(ARRAY[b.responsavel_id], 'patrimonio_devolucao', 'Você não responde mais por: ' || b.descricao || ' (' || b.codigo || ')', 'A baixa ' || _pat_baixa_cod(t.numero) || ' foi aprovada. O termo está em Meus bens.', b.id);
  END LOOP;
  PERFORM _pat_avisar(ARRAY[t.pedido_por], 'patrimonio_baixa', 'Baixa aprovada: ' || v_oque, _pat_nome(e.eu) || ' aprovou a baixa ' || _pat_baixa_cod(t.numero) || ' com a senha.', (SELECT bem_id FROM pat_baixa_itens WHERE baixa_id = t.id ORDER BY codigo LIMIT 1));
END $$;
CREATE OR REPLACE FUNCTION pat_baixa_cancelar(p_baixa uuid, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); t pat_baixas; x uuid;
BEGIN
  SELECT * INTO t FROM pat_baixas WHERE id = p_baixa FOR UPDATE;
  IF NOT FOUND OR t.situacao <> 'pedida' THEN RAISE EXCEPTION 'patrimonio: Só dá para retirar um pedido que ainda espera a decisão.'; END IF;
  IF length(coalesce(_pat_txt(p_texto), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga por que está retirando o pedido.'; END IF;
  UPDATE pat_baixas SET situacao = 'cancelada', decidido_por = e.eu, decidido_em = now(), resposta = left(_pat_txt(p_texto), 1000) WHERE id = t.id;
  FOR x IN SELECT bem_id FROM pat_baixa_itens WHERE baixa_id = t.id LOOP PERFORM _pat_evento(x, 'retirou o pedido de baixa ' || _pat_baixa_cod(t.numero), p_texto); END LOOP;
  PERFORM _pat_avisar(ARRAY[t.pedido_por], 'patrimonio_baixa', 'Pedido de baixa retirado: ' || _pat_baixa_oque(t.id), _pat_nome(e.eu) || ': ' || _pat_txt(p_texto), (SELECT bem_id FROM pat_baixa_itens WHERE baixa_id = t.id ORDER BY codigo LIMIT 1));
END $$;
-- O bem apareceu, ou a baixa estava errada: volta guardado, com o mesmo número. A baixa fica no histórico. p: { bem, local_id, condicao, motivo }
CREATE OR REPLACE FUNCTION pat_bem_reaver(p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens; v_local uuid := nullif(p->>'local_id', '')::uuid; v_mot text := left(_pat_txt(p->>'motivo'), 500);
BEGIN
  IF NOT e.chefia THEN RAISE EXCEPTION 'patrimonio: Só a chefia traz de volta um bem baixado.' USING ERRCODE = '42501'; END IF;
  SELECT * INTO b FROM pat_bens WHERE id = nullif(p->>'bem', '')::uuid FOR UPDATE;
  IF NOT FOUND OR b.situacao <> 'baixado' THEN RAISE EXCEPTION 'patrimonio: Só vale para bem que teve baixa.'; END IF;
  IF length(coalesce(v_mot, '')) < 10 THEN RAISE EXCEPTION 'patrimonio: Diga como o bem voltou, em pelo menos 10 letras.'; END IF;
  IF v_local IS NULL OR NOT EXISTS (SELECT 1 FROM pat_locais WHERE id = v_local AND ativo) THEN RAISE EXCEPTION 'patrimonio: Escolha onde o bem vai ficar.'; END IF;
  IF coalesce(p->>'condicao', '') NOT IN ('novo', 'bom', 'regular', 'ruim', 'inservivel') THEN RAISE EXCEPTION 'patrimonio: Diga em que estado voltou.'; END IF;
  PERFORM _pat_senha();
  UPDATE pat_baixa_itens i SET desfeita_em = now(), desfeita_por = e.eu, desfeita_motivo = v_mot FROM pat_baixas x WHERE x.id = i.baixa_id AND x.situacao = 'aprovada' AND i.bem_id = b.id AND i.desfeita_em IS NULL;
  UPDATE pat_bens SET situacao = 'guardado', local_id = v_local, condicao = p->>'condicao', versao = versao + 1, atualizado_em = now() WHERE id = b.id;
  PERFORM _pat_modulo_marcar(b, 'livre');
  PERFORM _pat_evento(b.id, 'trouxe o bem de volta ao patrimônio, com a senha', v_mot);
END $$;

-- ── Leitura ─────────────────────────────────────────────────
-- p_tudo: relato, nomes e arquivos só para o gestor, quem consulta todos, quem registrou e quem respondia pelo bem. Quem acompanha o projeto lê o tipo, o dia e como terminou.
CREATE OR REPLACE FUNCTION _pat_ocorrencia_json(o pat_ocorrencias, p_tudo boolean) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', o.id, 'codigo', _pat_ocorrencia_cod(o.numero), 'tipo', o.tipo, 'situacao', o.situacao, 'ocorrido_em', o.ocorrido_em, 'desfecho', o.desfecho, 'encerrada_em', o.encerrada_em, 'boletim_ok', _pat_boletim_ok(o))
    || CASE WHEN p_tudo THEN jsonb_build_object('lugar', o.lugar, 'relato', o.relato, 'boletim', o.boletim, 'por', CASE WHEN o.registrado_por IS NULL THEN 'Aplicativo do Biomonitor' ELSE _pat_nome(o.registrado_por) END, 'registrado_em', o.registrado_em,
      'com', CASE WHEN o.responsavel_id IS NOT NULL THEN _pat_nome(o.responsavel_id) END, 'desfecho_texto', o.desfecho_texto, 'encerrada_por', CASE WHEN o.encerrada_por IS NOT NULL THEN _pat_nome(o.encerrada_por) END, 'arquivos', _pat_arquivos_de(o.id)) ELSE '{}' END
$$;
CREATE OR REPLACE FUNCTION _pat_conserto_json(s pat_consertos, p_valor boolean, p_tudo boolean) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', s.id, 'oficina', s.oficina, 'servico', s.servico, 'saiu_em', s.saiu_em, 'previsto_para', s.previsto_para, 'voltou_em', s.voltou_em, 'resultado', s.resultado, 'texto', s.texto, 'custo', CASE WHEN p_valor THEN s.custo END, 'arquivos', CASE WHEN p_tudo THEN _pat_arquivos_de(s.id) ELSE '[]' END)
$$;
-- Quem não vê todos os bens recebe só os itens que lhe dizem respeito; sem nenhum, nulo.
CREATE OR REPLACE FUNCTION _pat_baixa_json(x pat_baixas, e pat_escopo) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH l AS (SELECT i.*, _pat_ve_valor(_pat_papel(b, e)) AS ve FROM pat_baixa_itens i JOIN pat_bens b ON b.id = i.bem_id WHERE i.baixa_id = x.id AND (e.geral OR i.responsavel_id = e.eu OR _pat_papel(b, e) = 'projeto'))
  SELECT jsonb_build_object('id', x.id, 'codigo', _pat_baixa_cod(x.numero), 'motivo', x.motivo, 'justificativa', x.justificativa, 'destino', x.destino, 'processo', x.processo, 'situacao', x.situacao, 'por', _pat_nome(x.pedido_por), 'pedido_em', x.pedido_em,
    'decidido_por', CASE WHEN x.decidido_por IS NOT NULL THEN _pat_nome(x.decidido_por) END, 'decidido_em', x.decidido_em, 'resposta', x.resposta, 'hash', coalesce(x.hash, _pat_baixa_hash(x.id)), 'integro', x.hash IS NULL OR x.hash = _pat_baixa_hash(x.id),
    'total', (SELECT count(*) FROM pat_baixa_itens WHERE baixa_id = x.id), 'arquivos', CASE WHEN e.geral THEN _pat_arquivos_de(x.id) ELSE '[]' END,
    'bens', (SELECT jsonb_agg(jsonb_build_object('id', bem_id, 'codigo', codigo, 'descricao', descricao, 'serie', serie, 'condicao', condicao, 'valor', CASE WHEN ve THEN valor END, 'valor_hoje', CASE WHEN ve THEN valor_hoje END, 'responsavel', CASE WHEN responsavel_id IS NOT NULL AND (e.geral OR responsavel_id = e.eu) THEN _pat_nome(responsavel_id) END,
      'desfeita_em', desfeita_em, 'desfeita_motivo', desfeita_motivo, 'boletim', (SELECT o.boletim FROM pat_ocorrencias o WHERE x.motivo = 'furto' AND o.bem_id = l.bem_id AND o.tipo = 'furto' ORDER BY o.numero DESC LIMIT 1)) ORDER BY codigo) FROM l))
   WHERE EXISTS (SELECT 1 FROM l)
$$;

-- ── O cadastro do módulo depois da 467 ──────────────────────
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
    CASE WHEN q.baixado_em IS NOT NULL THEN 'Baixado' WHEN q.condicao = 'inoperante' THEN 'Não funciona' ELSE 'Condição: ' || q.condicao END, CASE WHEN q.baixado_em IS NOT NULL THEN 'neutro' WHEN q.condicao = 'bom' THEN 'feito' WHEN q.condicao = 'ruim' THEN 'alerta' WHEN q.condicao = 'inoperante' THEN 'erro' ELSE 'neutro' END,
    q.baixado_em IS NULL, NULL, NULL, false, q.quantidade::int, NULL, NULL, q.numero_serie, q.data_aquisicao, q.valor_aquisicao, 'maquinas', NULL
  FROM equipamentos_brigada q
  UNION ALL
  SELECT 'agua', q.id, q.bem_id, q.nome, 'sonda', concat_ws(' ', 'Sonda', nullif(regexp_replace(q.nome, '^sonda\s*', '', 'i'), '')),
    CASE q.status::text WHEN 'ativo' THEN 'Em uso' WHEN 'manutencao' THEN 'Em manutenção' ELSE 'Fora de uso' END, CASE q.status::text WHEN 'ativo' THEN 'feito' WHEN 'manutencao' THEN 'alerta' ELSE 'neutro' END,
    q.status::text <> 'baixado', NULL, NULL, false, 1, q.marca, q.modelo, q.numero_serie, q.data_aquisicao, NULL, 'maquinas', NULL
  FROM agua_equipamentos q;
REVOKE ALL ON pat_registros FROM PUBLIC, anon, authenticated;

-- Além de copiar o que é do bem: quem dá baixa e quem diz que voltou do conserto é o Patrimônio
CREATE OR REPLACE FUNCTION _pat_registro_antes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m text := TG_ARGV[0]; b pat_bens; c jsonb; v_de jsonb; v_para jsonb := to_jsonb(NEW);
BEGIN
  IF NEW.bem_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO b FROM pat_bens WHERE id = NEW.bem_id;
  IF TG_OP = 'INSERT' OR NEW.bem_id IS DISTINCT FROM OLD.bem_id THEN
    IF b.id IS NULL OR b.situacao IN ('anulado', 'baixado') OR b.modulo IS DISTINCT FROM m THEN RAISE EXCEPTION 'patrimonio: Este bem não foi separado %.', _pat_modulo_nome(m, 'para '); END IF;
  END IF;
  c := jsonb_strip_nulls(jsonb_build_object('marca', b.marca, 'modelo', b.modelo) || CASE m WHEN 'frota' THEN jsonb_build_object('chassi', b.serie)
    WHEN 'biomonitor' THEN jsonb_build_object('numero_serie', b.serie, 'data_aquisicao', b.adquirido_em, 'plaqueta', b.codigo) ELSE jsonb_build_object('numero_serie', b.serie, 'data_aquisicao', b.adquirido_em) END);
  -- brigada: uma linha por bem, e o valor da compra fica só no Patrimônio
  IF m = 'brigadas' THEN c := c || '{"quantidade": 1, "valor_aquisicao": null}'; END IF;
  IF TG_OP = 'UPDATE' AND NEW.bem_id IS NOT DISTINCT FROM OLD.bem_id AND m <> 'brigadas' THEN
    v_de := to_jsonb(OLD);
    -- já teve baixa: continua baixado, sem erro. A viagem guardada num celular sem sinal não pode travar por isso
    IF b.situacao = 'baixado' THEN c := c || '{"status": "baixado"}';
    ELSIF (v_para->>'status' = 'baixado' AND v_de->>'status' <> 'baixado') OR (v_para->>'ativo' = 'false' AND v_de->>'ativo' = 'true') THEN RAISE EXCEPTION 'patrimonio: Este cadastro tem ficha no Patrimônio (%). A baixa é pedida lá.', b.codigo;
    ELSIF v_de->>'status' = 'manutencao' AND v_para->>'status' IN ('disponivel', 'ativo') AND (_pat_conserto_de(b.id)).id IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % está no conserto pelo Patrimônio. A volta é registrada lá.', b.codigo; END IF;
  END IF;
  RETURN jsonb_populate_record(NEW, c);
END $$;

-- ── As funções da 463 e da 467 que passam a saber disto ─────
CREATE OR REPLACE FUNCTION pg_temp.trocar(f regprocedure, de text, para text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE d text := pg_get_functiondef(f); n int;
BEGIN
  IF position(para IN d) > 0 THEN RETURN; END IF;
  n := (length(d) - length(replace(d, de, ''))) / length(de);
  IF n <> 1 THEN RAISE EXCEPTION '470: % não é a que esta migration conhece (trecho achado % vezes)', f, n; END IF;
  EXECUTE replace(d, de, para);
END $$;
SELECT pg_temp.trocar('_pat_exigir(uuid, pat_escopo, integer)', $a$foi anulado.', b.codigo; END IF;$a$, $a$foi anulado.', b.codigo; END IF;
  IF b.situacao = 'baixado' THEN RAISE EXCEPTION 'patrimonio: % já teve baixa.', b.codigo; END IF;$a$);
-- bem baixado não vale mais nada: o valor do dia da baixa fica no termo dela
SELECT pg_temp.trocar('_pat_valor_em(pat_bens, date)', $a$SELECT b.valor - CASE WHEN$a$, $a$SELECT CASE WHEN b.situacao = 'baixado' THEN 0 ELSE b.valor END - CASE WHEN b.situacao = 'baixado' OR$a$);
SELECT pg_temp.trocar('_pat_linha(pat_bens, text)', $a$'pedido', b.pedido,$a$, $a$'ocorrencia', (SELECT jsonb_build_object('id', o.id, 'codigo', _pat_ocorrencia_cod(o.numero), 'tipo', o.tipo, 'em', o.ocorrido_em, 'boletim_ok', _pat_boletim_ok(o)) FROM pat_ocorrencias o WHERE o.bem_id = b.id AND o.situacao = 'aberta'),
    'conserto', (SELECT jsonb_build_object('oficina', s.oficina, 'desde', s.saiu_em, 'ate', s.previsto_para) FROM pat_consertos s WHERE s.bem_id = b.id AND s.voltou_em IS NULL),
    'baixa', (SELECT jsonb_build_object('id', x.id, 'codigo', _pat_baixa_cod(x.numero), 'motivo', x.motivo, 'pedida', x.situacao = 'pedida', 'em', CASE x.situacao WHEN 'pedida' THEN x.pedido_em ELSE x.decidido_em END, 'por', _pat_nome(x.pedido_por)) FROM pat_baixas x JOIN pat_baixa_itens i ON i.baixa_id = x.id
      WHERE i.bem_id = b.id AND i.desfeita_em IS NULL AND x.situacao = CASE WHEN b.situacao = 'baixado' THEN 'aprovada' ELSE 'pedida' END ORDER BY x.numero DESC LIMIT 1),
    'pedido', b.pedido,$a$);
SELECT pg_temp.trocar('pat_dados()', $a$    'ucs', (SELECT$a$, $a$    'oficinas', CASE WHEN e.gere THEN (SELECT coalesce(jsonb_agg(DISTINCT s.oficina), '[]') FROM pat_consertos s) ELSE '[]' END,
    'ucs', (SELECT$a$);
SELECT pg_temp.trocar('pat_termo_criar(jsonb)', $a$IF _pat_termo_aberto(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % já está num termo esperando aceite.', b.codigo; END IF;$a$, $a$IF _pat_preso(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % %.', b.codigo, _pat_preso(b.id); END IF;$a$);
SELECT pg_temp.trocar('pat_bem_anular(uuid, text)', $a$  UPDATE pat_vinculos SET ate$a$, $a$  IF _pat_preso(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % %.', b.codigo, _pat_preso(b.id); END IF;
  UPDATE pat_vinculos SET ate$a$);
SELECT pg_temp.trocar('pat_devolver(jsonb)', $a$    IF v_pessoa <> b.responsavel_id$a$, $a$    IF _pat_preso(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % %.', b.codigo, _pat_preso(b.id); END IF;
    IF v_pessoa <> b.responsavel_id$a$);
SELECT pg_temp.trocar('pat_devolver(jsonb)', $a$i.termo_id = t.id AND i.devolucao_id IS NULL)$a$, $a$i.termo_id = t.id AND i.devolucao_id IS NULL AND i.baixa_id IS NULL)$a$);
SELECT pg_temp.trocar('pat_modulo_ligar(text, uuid, uuid[])', $a$IF b.situacao = 'anulado' OR$a$, $a$IF b.situacao IN ('anulado', 'baixado') OR$a$);
SELECT pg_temp.trocar('pat_modulo(text)', $a$b.situacao <> 'anulado' AND NOT EXISTS$a$, $a$b.situacao NOT IN ('anulado', 'baixado') AND NOT EXISTS$a$);
SELECT pg_temp.trocar('pat_modulo(text)', $a$'situacao', b.situacao, 'setor'$a$, $a$'situacao', b.situacao, 'agora', (SELECT jsonb_build_object('ocorrencia', l->'ocorrencia', 'conserto', l->'conserto', 'baixa', l->'baixa') FROM _pat_linha(b, 'setor') l), 'setor'$a$);
-- aviso de problema da tela antiga, aberta num navegador que ainda não recarregou
SELECT pg_temp.trocar('pat_pedir(uuid, text, text)', $a$  UPDATE pat_bens SET pedido$a$, $a$  IF p_tipo = 'problema' THEN PERFORM pat_ocorrencia_registrar(jsonb_build_object('id', gen_random_uuid(), 'bem', b.id, 'tipo', 'defeito', 'ocorrido_em', _pat_hoje(), 'relato', CASE WHEN length(v_txt) < 10 THEN rpad(v_txt, 10, '.') ELSE v_txt END)); RETURN; END IF;
  UPDATE pat_bens SET pedido$a$);
-- a ficha
SELECT pg_temp.trocar('pat_bem(uuid)', $a$b.situacao IN ('sem_destino', 'guardado') AND _pat_termo_aberto(b.id) IS NULL;$a$, $a$b.situacao IN ('sem_destino', 'guardado') AND _pat_preso(b.id) IS NULL;$a$);
SELECT pg_temp.trocar('pat_bem(uuid)', $a$'pode', jsonb_build_object('editar', e.gere AND b.situacao <> 'anulado', 'corrigir', e.chefia AND b.situacao <> 'anulado',$a$,
  $a$'ocorrencias', CASE WHEN v_papel = 'setor' THEN '[]' ELSE (SELECT coalesce(jsonb_agg(_pat_ocorrencia_json(o, e.geral OR e.eu IN (o.registrado_por, o.responsavel_id)) ORDER BY o.numero DESC), '[]') FROM pat_ocorrencias o WHERE o.bem_id = b.id) END,
    'consertos', CASE WHEN v_papel = 'setor' THEN '[]' ELSE (SELECT coalesce(jsonb_agg(_pat_conserto_json(s, v_valor, e.geral) ORDER BY s.saiu_em DESC, s.criado_em DESC), '[]') FROM pat_consertos s WHERE s.bem_id = b.id) END,
    'baixas', CASE WHEN v_papel = 'setor' THEN '[]' ELSE (SELECT coalesce(jsonb_agg(_pat_baixa_json(x, e) ORDER BY x.numero DESC), '[]') FROM pat_baixas x JOIN pat_baixa_itens i ON i.baixa_id = x.id WHERE i.bem_id = b.id) END,
    'pode', (SELECT jsonb_build_object('avisar', _pat_avisa(b, e) AND NOT v_oc, 'encerrar', e.gere AND v_oc AND v_solto IS NULL, 'completar', v_oc AND (_pat_avisa(b, e) OR coalesce(e.eu = o.registrado_por, false) OR coalesce(e.eu = o.responsavel_id, false)),
        'consertar', e.gere AND v_vivo AND _pat_preso(b.id) IS NULL AND _pat_na_rua(b.id) IS NULL AND NOT v_frota, 'voltar', e.gere AND (_pat_conserto_de(b.id)).id IS NOT NULL, 'pedir_baixa', e.gere AND v_vivo AND v_solto IS NULL,
        'decidir', e.chefia AND x.id IS NOT NULL AND x.pedido_por <> e.eu AND NOT EXISTS (SELECT 1 FROM pat_baixa_itens i JOIN pat_bens z ON z.id = i.bem_id WHERE i.baixa_id = x.id AND z.responsavel_id = e.eu), 'retirar_baixa', e.gere AND x.id IS NOT NULL, 'reaver', e.chefia AND b.situacao = 'baixado')
      FROM (SELECT (_pat_ocorrencia_de(b.id)).id IS NOT NULL AS v_oc, _pat_preso(b.id, false) AS v_solto, b.situacao NOT IN ('anulado', 'baixado') AS v_vivo, b.modulo = 'frota' AND EXISTS (SELECT 1 FROM frota_veiculos WHERE bem_id = b.id) AS v_frota) q, _pat_ocorrencia_de(b.id) o, _pat_baixa_de(b.id) x)
     || jsonb_build_object('editar', e.gere AND b.situacao NOT IN ('anulado', 'baixado'), 'corrigir', e.chefia AND b.situacao NOT IN ('anulado', 'baixado'),$a$);
SELECT pg_temp.trocar('pat_bem(uuid)', $a$'receber', e.gere AND b.responsavel_id IS NOT NULL AND b.responsavel_id <> e.eu, 'foto', b.situacao <> 'anulado' AND$a$, $a$'receber', e.gere AND b.responsavel_id IS NOT NULL AND b.responsavel_id <> e.eu AND _pat_preso(b.id) IS NULL, 'foto', b.situacao NOT IN ('anulado', 'baixado') AND$a$);
SELECT pg_temp.trocar('pat_meus()', $a$b.id AND t.situacao = 'aceito' AND i.devolucao_id IS NULL LIMIT 1))$a$, $a$b.id AND t.situacao = 'aceito' AND i.devolucao_id IS NULL LIMIT 1), 'oc', (SELECT _pat_ocorrencia_json(o, true) FROM pat_ocorrencias o WHERE o.bem_id = b.id AND o.situacao = 'aberta'))$a$);
SELECT pg_temp.trocar('pat_meus()', $a$    'devolvidos', (SELECT$a$, $a$    'baixas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'codigo', _pat_baixa_cod(x.numero), 'descricao', i.descricao, 'motivo', x.motivo, 'em', x.decidido_em) ORDER BY x.numero DESC), '[]') FROM pat_baixa_itens i JOIN pat_baixas x ON x.id = i.baixa_id WHERE i.responsavel_id = e.eu AND x.situacao = 'aprovada'),
    'devolvidos', (SELECT$a$);
SELECT pg_temp.trocar('pat_documento(text, uuid)', $a$  RETURN (SELECT _pat_devolucao_json(d)$a$, $a$  IF p_tipo = 'baixa' THEN RETURN (SELECT _pat_baixa_json(x, e) FROM pat_baixas x WHERE x.id = p_id); END IF;
  RETURN (SELECT _pat_devolucao_json(d)$a$);

-- Arquivos: boletim, laudo e foto de ocorrência só para quem consulta todos os bens, quem enviou, quem registrou e quem respondia pelo bem
CREATE OR REPLACE FUNCTION pat_arquivo_pode(p_caminho text, p_acao text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo;
BEGIN
  IF auth.uid() IS NULL OR p_caminho !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|xml|jpg|png|webp)$' OR NOT _pat_conta(auth.uid()) THEN RETURN false; END IF;
  e := _pat_escopo(auth.uid());
  IF e.gere THEN RETURN true; END IF;
  IF p_acao = 'enviar' THEN RETURN EXISTS (SELECT 1 FROM pat_bens b WHERE b.id = split_part(p_caminho, '/', 1)::uuid AND _pat_avisa(b, e)); END IF;
  RETURN EXISTS (SELECT 1 FROM pat_arquivos a JOIN pat_bens b ON b.id = a.bem_id WHERE a.caminho = p_caminho AND a.ativo AND a.tipo <> 'documento' AND (_pat_papel(b, e) IS NOT NULL OR _pat_termo_de(b.id, e.eu)))
      OR EXISTS (SELECT 1 FROM pat_arquivos a LEFT JOIN pat_ocorrencias o ON o.id = a.assunto_id WHERE a.caminho = p_caminho AND a.ativo AND a.tipo = 'documento' AND (e.geral OR e.eu IN (a.enviado_por, o.registrado_por, o.responsavel_id)))
      OR EXISTS (SELECT 1 FROM pat_entradas n JOIN pat_bens b ON b.entrada_id = n.id WHERE n.nf_caminho = p_caminho AND _pat_ve_valor(_pat_papel(b, e)));
END $$;

-- ── Lembretes: mais o conserto atrasado, o boletim que falta, a ocorrência parada e a baixa sem decisão ──
CREATE OR REPLACE FUNCTION _pat_lembrado(p_subtipo text, p_bem uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM notificacoes x WHERE x.meta->>'subtipo' = p_subtipo AND x.meta->>'bem_id' = p_bem::text AND x.criado_em > now() - interval '20 hours')
$$;
CREATE OR REPLACE FUNCTION pat_lembretes() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE h date := _pat_hoje(); b pat_bens; t pat_termos; r record; n int := 0; v_oque text;
BEGIN
  FOR b IN SELECT * FROM pat_bens WHERE situacao = 'emprestado' AND (devolver_ate IN (h, h + 3) OR (devolver_ate < h AND (h - devolver_ate) % 7 = 1)) AND _pat_preso(id) IS NULL AND NOT _pat_lembrado('patrimonio_prazo', id) LOOP
    PERFORM _pat_avisar(ARRAY[b.responsavel_id], 'patrimonio_prazo', CASE WHEN b.devolver_ate < h THEN 'Devolução atrasada: ' WHEN b.devolver_ate = h THEN 'Devolver hoje: ' ELSE 'Devolver em 3 dias: ' END || b.descricao || ' (' || b.codigo || ')', 'O prazo do empréstimo é ' || to_char(b.devolver_ate, 'DD/MM/YYYY') || '. Entregue ao gestor do patrimônio.', b.id);
    IF b.devolver_ate < h THEN PERFORM _pat_avisar(_pat_gestores(), 'patrimonio_atraso', 'Empréstimo atrasado: ' || b.descricao || ' (' || b.codigo || ')', 'Está com ' || _pat_nome(b.responsavel_id) || ' e o prazo era ' || to_char(b.devolver_ate, 'DD/MM/YYYY') || '.', b.id); END IF;
    n := n + 1;
  END LOOP;
  FOR t IN SELECT * FROM pat_termos WHERE situacao = 'aguardando' AND h - (criado_em AT TIME ZONE 'America/Rio_Branco')::date IN (3, 7, 14)
       AND NOT EXISTS (SELECT 1 FROM notificacoes x WHERE x.meta->>'subtipo' = 'patrimonio_termo' AND x.meta->>'termo_id' = pat_termos.id::text AND x.criado_em > now() - interval '20 hours') LOOP
    PERFORM _pat_avisar(ARRAY[t.pessoa_id], 'patrimonio_termo', 'Ainda falta aceitar: ' || _pat_termo_oque(t.id), 'O termo ' || _pat_termo_cod(t.numero) || ' espera você desde ' || to_char(t.criado_em AT TIME ZONE 'America/Rio_Branco', 'DD/MM') || '. Se não recebeu o bem, recuse e diga por quê.', NULL, t.id);
    n := n + 1;
  END LOOP;
  FOR r IN SELECT s.*, x.descricao || ' (' || x.codigo || ')' AS oque FROM pat_consertos s JOIN pat_bens x ON x.id = s.bem_id WHERE s.voltou_em IS NULL AND s.previsto_para < h AND (h - s.previsto_para) % 7 = 1 AND NOT _pat_lembrado('patrimonio_conserto', s.bem_id) LOOP
    PERFORM _pat_avisar(_pat_gestores(), 'patrimonio_conserto', 'Conserto atrasado: ' || r.oque, 'Está em ' || r.oficina || ' e a volta era para ' || to_char(r.previsto_para, 'DD/MM/YYYY') || '.', r.bem_id);
    n := n + 1;
  END LOOP;
  FOR r IN SELECT o.*, x.descricao || ' (' || x.codigo || ')' AS oque, x.responsavel_id AS com, h - (o.registrado_em AT TIME ZONE 'America/Rio_Branco')::date AS dias, o.tipo = 'furto' AND NOT _pat_boletim_ok(o) AS sem_bo FROM pat_ocorrencias o JOIN pat_bens x ON x.id = o.bem_id WHERE o.situacao = 'aberta' AND NOT _pat_lembrado('patrimonio_ocorrencia', o.bem_id) LOOP
    IF r.sem_bo AND r.dias IN (3, 7, 14) THEN
      IF NOT coalesce(_pat_gestores() @> ARRAY[r.com], false) THEN PERFORM _pat_avisar(ARRAY[r.com], 'patrimonio_resposta', 'Falta o boletim de ocorrência: ' || r.oque, 'Registre na polícia e anexe em Meus bens. Sem ele a baixa não anda, e o bem continua no seu nome.', r.bem_id); END IF;
      PERFORM _pat_avisar(_pat_gestores(), 'patrimonio_ocorrencia', 'Falta o boletim de ocorrência: ' || r.oque, 'Furto registrado há ' || r.dias || ' dias.', r.bem_id);
    ELSIF r.dias > 0 AND r.dias % 30 = 0 THEN PERFORM _pat_avisar(_pat_gestores(), 'patrimonio_ocorrencia', 'Ocorrência aberta há ' || r.dias || ' dias: ' || r.oque, _pat_ocorrencia_cod(r.numero) || ', ' || _pat_ocorrencia_nome(r.tipo) || '. Mande consertar, encerre ou peça a baixa.', r.bem_id);
    ELSE CONTINUE; END IF;
    n := n + 1;
  END LOOP;
  FOR r IN SELECT x.*, (SELECT bem_id FROM pat_baixa_itens WHERE baixa_id = x.id ORDER BY codigo LIMIT 1) AS bem FROM pat_baixas x WHERE x.situacao = 'pedida' AND h - (x.pedido_em AT TIME ZONE 'America/Rio_Branco')::date IN (3, 7, 14, 30) LOOP
    CONTINUE WHEN _pat_lembrado('patrimonio_baixa', r.bem);
    PERFORM _pat_avisar(array_remove(_pat_chefes(), r.pedido_por), 'patrimonio_baixa', 'Baixa sem decisão: ' || _pat_baixa_oque(r.id), _pat_nome(r.pedido_por) || ' pediu em ' || to_char(r.pedido_em AT TIME ZONE 'America/Rio_Branco', 'DD/MM') || '. Leia o pedido e decida com a sua senha.', r.bem);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- Chamados de TI (466): computador com baixa sai da lista da TI, como já saía o de cadastro anulado
DO $$ BEGIN
  IF to_regprocedure('public._ch_equip_vale(ti_equipamentos)') IS NULL THEN RETURN; END IF;
  PERFORM pg_temp.trocar('_ch_equip_vale(ti_equipamentos)', $a$b.situacao = 'anulado'$a$, $a$b.situacao IN ('anulado', 'baixado')$a$);
  PERFORM pg_temp.trocar('_ch_sincronizar()', $a$x.situacao <> 'anulado'$a$, $a$x.situacao NOT IN ('anulado', 'baixado')$a$);
  PERFORM pg_temp.trocar('_ch_sincronizar()', $a$b.situacao <> 'anulado'$a$, $a$b.situacao NOT IN ('anulado', 'baixado')$a$);
END $$;

-- ── Quem executa o quê (mesma regra da 463) ─────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pat\_%' OR proname LIKE 'pat\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pat\_%' AND proname <> 'pat_lembretes' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ── LGPD ────────────────────────────────────────────────────
UPDATE lgpd_tratamentos SET tabelas = tabelas || ARRAY['pat_ocorrencias', 'pat_consertos', 'pat_baixas', 'pat_baixa_itens'],
  categorias_dados = categorias_dados || ARRAY['relato da ocorrência, boletim e fotos, com o que a pessoa escrever sobre o fato', 'quem pediu e quem aprovou a baixa'],
  observacoes = observacoes || ' Migration 470: relato, boletim e fotos de ocorrência só para quem registrou, quem respondia pelo bem, o gestor e quem consulta todos os bens; quem acompanha o projeto lê o tipo, o dia e como terminou.'
WHERE codigo = 'TRAT-031' AND NOT 'pat_ocorrencias' = ANY (tabelas);
