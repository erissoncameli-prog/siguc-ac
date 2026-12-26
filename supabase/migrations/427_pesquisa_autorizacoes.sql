-- ============================================================
-- 427: pedido de autorização aos autores dos estudos (etapa 3 do acesso às pesquisas, 26/12/2026)
-- A equipe envia pelo e-mail do setor; o SIGUC monta o texto, guarda o que foi pedido, lembra de cobrar e registra a resposta.
-- * Contato do autor: só DEUC e DEBIO, só por função. Sem trilha de auditoria de propósito: quem pede para sair sai de verdade.
-- * O texto nasce RASCUNHO. Enquanto o administrador não registrar o parecer do Jurídico, o banco não aceita pedido. Mudou o texto, volta a rascunho.
-- * Situação do estudo = _pesq_aut_situacao, em um lugar só. Quem recusou não recebe outro pedido.
-- * Autorizou = a resposta anexada vira o motivo do PDF guardado (o DEBIO ainda confirma). Recusou ou cancelou = o PDF volta a 'pendente' e sai do ar.
-- ============================================================
CREATE TABLE IF NOT EXISTS pesquisa_autores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text NOT NULL, email text CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'), origem text,
  ativo boolean NOT NULL DEFAULT true, criado_por uuid, criado_em timestamptz NOT NULL DEFAULT now(), atualizado_por uuid, atualizado_em timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS pesquisa_autores_email ON pesquisa_autores (lower(email)) WHERE ativo;
CREATE TABLE IF NOT EXISTS pesquisa_estudo_contatos (
  estudo_id uuid PRIMARY KEY REFERENCES pesquisa_estudos(id), autor_id uuid NOT NULL REFERENCES pesquisa_autores(id));
CREATE INDEX IF NOT EXISTS pesquisa_estudo_contatos_autor ON pesquisa_estudo_contatos (autor_id);
CREATE TABLE IF NOT EXISTS pesquisa_autorizacao_textos (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, assunto text NOT NULL, corpo text NOT NULL, cobranca text NOT NULL, criado_por uuid, criado_em timestamptz NOT NULL DEFAULT now(),
  parecer text, validado_por uuid, validado_em timestamptz, CHECK ((validado_em IS NULL) = (parecer IS NULL)));
CREATE TABLE IF NOT EXISTS pesquisa_autor_pedidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), autor_id uuid NOT NULL REFERENCES pesquisa_autores(id), texto_id int NOT NULL REFERENCES pesquisa_autorizacao_textos(id),
  email text, assunto text NOT NULL, corpo text, enviado_em date NOT NULL, enviado_por uuid NOT NULL, criado_em timestamptz NOT NULL DEFAULT now(),
  cobrado_em date, cobrancas int NOT NULL DEFAULT 0, lembrado_em date);
CREATE INDEX IF NOT EXISTS pesquisa_autor_pedidos_autor ON pesquisa_autor_pedidos (autor_id);
CREATE TABLE IF NOT EXISTS pesquisa_autorizacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), estudo_id uuid NOT NULL REFERENCES pesquisa_estudos(id), pedido_id uuid REFERENCES pesquisa_autor_pedidos(id),
  resposta text CHECK (resposta IN ('autorizado','recusado')), respondido_em date, arquivo text, observacao text,
  registrado_por uuid, registrado_em timestamptz NOT NULL DEFAULT now(), encerrado_em timestamptz,
  CHECK (resposta IS DISTINCT FROM 'autorizado' OR arquivo IS NOT NULL), CHECK ((resposta IS NULL) = (respondido_em IS NULL)));
CREATE UNIQUE INDEX IF NOT EXISTS pesquisa_autorizacoes_uma ON pesquisa_autorizacoes (estudo_id) WHERE encerrado_em IS NULL;
CREATE INDEX IF NOT EXISTS pesquisa_autorizacoes_pedido ON pesquisa_autorizacoes (pedido_id);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['pesquisa_autores','pesquisa_estudo_contatos','pesquisa_autorizacao_textos','pesquisa_autor_pedidos','pesquisa_autorizacoes'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t); EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
  IF to_regprocedure('trilha_auditoria_registrar()') IS NOT NULL THEN
    CREATE OR REPLACE TRIGGER trg_trilha_pesquisa_autorizacoes AFTER INSERT OR UPDATE OR DELETE ON pesquisa_autorizacoes FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
    CREATE OR REPLACE TRIGGER trg_trilha_pesquisa_autorizacao_textos AFTER INSERT OR UPDATE OR DELETE ON pesquisa_autorizacao_textos FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION _pesq_hoje() RETURNS date LANGUAGE sql STABLE SET search_path = public AS $$ SELECT (now() AT TIME ZONE 'America/Rio_Branco')::date $$;
CREATE OR REPLACE FUNCTION _pesq_aut_equipe() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN IF NOT coalesce(_pesq_acervo_pode(auth.uid()), false) THEN RAISE EXCEPTION 'pesquisa: só a equipe do DEUC e do DEBIO cuida do acervo.'; END IF; END $$;
CREATE OR REPLACE FUNCTION _pesq_aut_data(p text) RETURNS date LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v date := coalesce(nullif(p, '')::date, _pesq_hoje());
BEGIN IF v > _pesq_hoje() OR v < _pesq_hoje() - 730 THEN RAISE EXCEPTION 'pesquisa: confira a data.'; END IF; RETURN v; END $$;

-- nao_pedido | pedido | cobrar (30 dias sem resposta) | autorizado | recusado
CREATE OR REPLACE FUNCTION _pesq_aut_situacao(p_estudo uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN EXISTS (SELECT 1 FROM pesquisa_estudo_arquivos WHERE estudo_id = p_estudo AND retirado_em IS NULL AND motivo = 'autor') THEN 'autorizado'
    ELSE coalesce((SELECT coalesce(a.resposta, CASE WHEN coalesce(p.cobrado_em, p.enviado_em) <= _pesq_hoje() - 30 THEN 'cobrar' ELSE 'pedido' END)
      FROM pesquisa_autorizacoes a LEFT JOIN pesquisa_autor_pedidos p ON p.id = a.pedido_id WHERE a.estudo_id = p_estudo AND a.encerrado_em IS NULL), 'nao_pedido') END
$$;

CREATE OR REPLACE FUNCTION pesq_autores_dados() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN _pesq_acervo_pode(auth.uid()) THEN jsonb_build_object(
    'email', (SELECT email FROM pesquisa_acervo_config),
    'texto', (SELECT to_jsonb(t) - 'criado_por' - 'validado_por' || jsonb_build_object('criado_por', c.nome_completo, 'validado_por', v.nome_completo) FROM pesquisa_autorizacao_textos t LEFT JOIN usuarios c ON c.id = t.criado_por LEFT JOIN usuarios v ON v.id = t.validado_por ORDER BY t.id DESC LIMIT 1),
    'autores', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'email', a.email, 'origem', a.origem,
        'estudos', (SELECT coalesce(jsonb_agg(c.estudo_id), '[]') FROM pesquisa_estudo_contatos c JOIN pesquisa_estudos e ON e.id = c.estudo_id AND e.ativo WHERE c.autor_id = a.id)) ORDER BY a.nome), '[]') FROM pesquisa_autores a WHERE a.ativo),
    'estudos', (SELECT coalesce(jsonb_object_agg(e.id, jsonb_build_object('situacao', _pesq_aut_situacao(e.id), 'pedido', a.pedido_id, 'autor', p.autor_id, 'enviado_em', p.enviado_em, 'cobrado_em', p.cobrado_em, 'cobrancas', p.cobrancas,
        'respondido_em', a.respondido_em, 'arquivo', a.arquivo, 'observacao', a.observacao)), '{}')
      FROM pesquisa_estudos e LEFT JOIN pesquisa_autorizacoes a ON a.estudo_id = e.id AND a.encerrado_em IS NULL LEFT JOIN pesquisa_autor_pedidos p ON p.id = a.pedido_id
      WHERE e.ativo AND (a.id IS NOT NULL OR EXISTS (SELECT 1 FROM pesquisa_estudo_arquivos f WHERE f.estudo_id = e.id AND f.retirado_em IS NULL AND f.motivo = 'autor')))) END
$$;

-- p.estudos = a lista inteira de estudos deste contato (o que sair da lista fica sem contato)
CREATE OR REPLACE FUNCTION pesq_autor_salvar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := nullif(p->>'id', '')::uuid; v_nome text; v_mail text := lower(nullif(trim(p->>'email'), '')); v_est uuid[]; v_outro text;
BEGIN
  PERFORM _pesq_aut_equipe();
  v_nome := left(_pesq_texto(p->>'nome', 5, 'o nome do autor'), 200);
  IF v_mail IS NULL OR v_mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'pesquisa: confira o e-mail do autor.'; END IF;
  SELECT coalesce(array_agg(DISTINCT x::uuid), '{}') INTO v_est FROM jsonb_array_elements_text(coalesce(p->'estudos', '[]')) x;
  IF EXISTS (SELECT 1 FROM unnest(v_est) x WHERE NOT EXISTS (SELECT 1 FROM pesquisa_estudos e WHERE e.id = x AND e.ativo)) THEN RAISE EXCEPTION 'pesquisa: um dos estudos saiu da lista. Abra de novo.'; END IF;
  SELECT nome INTO v_outro FROM pesquisa_autores WHERE ativo AND lower(email) = v_mail AND id IS DISTINCT FROM v;
  IF v_outro IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: este e-mail já está no contato de %. Edite aquele contato.', v_outro; END IF;
  IF v IS NULL THEN INSERT INTO pesquisa_autores (nome, email, origem, criado_por) VALUES (v_nome, v_mail, left(nullif(trim(p->>'origem'), ''), 300), auth.uid()) RETURNING id INTO v;
  ELSE UPDATE pesquisa_autores SET nome = v_nome, email = v_mail, origem = left(nullif(trim(p->>'origem'), ''), 300), atualizado_por = auth.uid(), atualizado_em = now() WHERE id = v AND ativo;
    IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: este contato foi removido. Abra a lista de novo.'; END IF; END IF;
  DELETE FROM pesquisa_estudo_contatos WHERE autor_id = v AND NOT estudo_id = ANY (v_est);
  INSERT INTO pesquisa_estudo_contatos SELECT x, v FROM unnest(v_est) x ON CONFLICT (estudo_id) DO UPDATE SET autor_id = excluded.autor_id;
  RETURN v;
END $$;
-- Tira nome e e-mail. A cópia do pedido só fica quando houve autorização: é a prova dela.
CREATE OR REPLACE FUNCTION pesq_autor_remover(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM _pesq_aut_equipe();
  DELETE FROM pesquisa_estudo_contatos WHERE autor_id = p_id;
  UPDATE pesquisa_autores SET nome = 'Contato removido', email = NULL, origem = NULL, ativo = false, atualizado_por = auth.uid(), atualizado_em = now() WHERE id = p_id AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: este contato já tinha sido removido.'; END IF;
  UPDATE pesquisa_autor_pedidos d SET email = NULL, corpo = NULL WHERE d.autor_id = p_id AND NOT EXISTS (SELECT 1 FROM pesquisa_autorizacoes a WHERE a.pedido_id = d.id AND a.resposta = 'autorizado');
END $$;

CREATE OR REPLACE FUNCTION pesq_autor_texto_salvar(p jsonb) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v int; m text;
BEGIN
  PERFORM _pesq_aut_equipe();
  PERFORM _pesq_texto(p->>'assunto', 10, 'o assunto'); PERFORM _pesq_texto(p->>'corpo', 200, 'o texto do pedido'); PERFORM _pesq_texto(p->>'cobranca', 50, 'o texto da cobrança');
  FOREACH m IN ARRAY ARRAY['{{autor}}','{{estudos}}','{{email}}'] LOOP
    IF position(m IN p->>'corpo') = 0 THEN RAISE EXCEPTION 'pesquisa: o pedido precisa ter a marca %.', m; END IF; END LOOP;
  IF position('{{estudos}}' IN p->>'cobranca') = 0 THEN RAISE EXCEPTION 'pesquisa: a cobrança precisa ter a marca {{estudos}}.'; END IF;
  INSERT INTO pesquisa_autorizacao_textos (assunto, corpo, cobranca, criado_por) VALUES (trim(p->>'assunto'), trim(p->>'corpo'), trim(p->>'cobranca'), auth.uid()) RETURNING id INTO v;
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION pesq_autor_texto_validar(p_id int, p_parecer text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid() AND ativo AND perfil = 'super_admin') THEN RAISE EXCEPTION 'pesquisa: só o administrador registra o parecer do Jurídico.'; END IF;
  PERFORM _pesq_texto(p_parecer, 10, 'o parecer do Jurídico');
  IF p_id IS DISTINCT FROM (SELECT max(id) FROM pesquisa_autorizacao_textos) THEN RAISE EXCEPTION 'pesquisa: o texto mudou depois que você abriu. Leia de novo antes de validar.'; END IF;
  UPDATE pesquisa_autorizacao_textos SET parecer = trim(p_parecer), validado_por = auth.uid(), validado_em = now() WHERE id = p_id;
END $$;

-- O texto pronto, com os estudos numerados. p_cobranca usa a data do pedido.
CREATE OR REPLACE FUNCTION _pesq_aut_montar(p_autor uuid, p_estudos uuid[], p_cobranca boolean, p_data date) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t pesquisa_autorizacao_textos%ROWTYPE; a pesquisa_autores%ROWTYPE; v_lista text; v_mail text; f text;
BEGIN
  SELECT * INTO t FROM pesquisa_autorizacao_textos ORDER BY id DESC LIMIT 1;
  SELECT * INTO a FROM pesquisa_autores WHERE id = p_autor AND ativo;
  IF a.id IS NULL THEN RAISE EXCEPTION 'pesquisa: este contato foi removido. Abra a lista de novo.'; END IF;
  SELECT email INTO v_mail FROM pesquisa_acervo_config;
  SELECT string_agg(x.n || '. ' || x.l, E'\n' ORDER BY x.n) INTO v_lista FROM (
    SELECT row_number() OVER (ORDER BY e.ano, e.titulo) n, rtrim(e.titulo, '. ') || '. ' || rtrim(e.autores, '. ') || coalesce(', ' || e.ano, '') || '.' || coalesce(' ' || rtrim(e.referencia, '. ') || '.', '')
      || CASE WHEN EXISTS (SELECT 1 FROM pesquisa_estudo_arquivos f WHERE f.estudo_id = e.id AND f.retirado_em IS NULL) THEN '' ELSE ' (Pedimos também o arquivo em PDF.)' END l
      FROM pesquisa_estudos e WHERE e.id = ANY (p_estudos) AND e.ativo) x;
  IF v_lista IS NULL THEN RAISE EXCEPTION 'pesquisa: marque pelo menos um estudo.'; END IF;
  f := CASE WHEN p_cobranca THEN t.cobranca ELSE t.corpo END;
  f := replace(replace(replace(f, '{{autor}}', a.nome), '{{email}}', coalesce(v_mail, '[e-mail do setor, ainda não informado]')), '{{data}}', coalesce(to_char(p_data, 'DD/MM/YYYY'), ''));
  RETURN jsonb_build_object('texto_id', t.id, 'validado', t.validado_em IS NOT NULL, 'para', a.email, 'setor', v_mail, 'assunto', CASE WHEN p_cobranca THEN 'Lembrete: ' ELSE '' END || t.assunto, 'corpo', replace(f, '{{estudos}}', v_lista));
END $$;
CREATE OR REPLACE FUNCTION pesq_autor_pedido_texto(p_autor uuid, p_estudos uuid[], p_pedido uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v date;
BEGIN
  PERFORM _pesq_aut_equipe();
  IF p_pedido IS NOT NULL THEN SELECT enviado_em INTO v FROM pesquisa_autor_pedidos WHERE id = p_pedido AND autor_id = p_autor; END IF;
  RETURN _pesq_aut_montar(p_autor, p_estudos, v IS NOT NULL, v);
END $$;
CREATE OR REPLACE FUNCTION pesq_autor_pedido_registrar(p_autor uuid, p_estudos uuid[], p_texto int, p_data text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE j jsonb; v uuid; v_data date; e record; s text;
BEGIN
  PERFORM _pesq_aut_equipe(); v_data := _pesq_aut_data(p_data);
  j := _pesq_aut_montar(p_autor, p_estudos, false, NULL);
  IF NOT (j->>'validado')::boolean THEN RAISE EXCEPTION 'pesquisa: o texto do pedido ainda espera o parecer do Jurídico.'; END IF;
  IF (j->>'texto_id')::int IS DISTINCT FROM p_texto THEN RAISE EXCEPTION 'pesquisa: o texto mudou depois que você abriu. Monte o e-mail de novo.'; END IF;
  IF j->>'setor' IS NULL THEN RAISE EXCEPTION 'pesquisa: informe antes o e-mail do setor, em E-mail dos pedidos.'; END IF;
  INSERT INTO pesquisa_autor_pedidos (autor_id, texto_id, email, assunto, corpo, enviado_em, enviado_por) VALUES (p_autor, p_texto, j->>'para', j->>'assunto', j->>'corpo', v_data, auth.uid()) RETURNING id INTO v;
  FOR e IN SELECT x.id, x.titulo, c.autor_id, f.motivo FROM pesquisa_estudos x LEFT JOIN pesquisa_estudo_contatos c ON c.estudo_id = x.id LEFT JOIN pesquisa_estudo_arquivos f ON f.estudo_id = x.id AND f.retirado_em IS NULL
            WHERE x.id = ANY (p_estudos) AND x.ativo ORDER BY x.id FOR UPDATE OF x LOOP
    s := _pesq_aut_situacao(e.id);
    IF e.autor_id IS DISTINCT FROM p_autor THEN RAISE EXCEPTION 'pesquisa: este estudo está com outro contato: %', left(e.titulo, 120); END IF;
    IF e.motivo IN ('licenca','sema') THEN RAISE EXCEPTION 'pesquisa: este estudo já tem motivo para ser publicado: %', left(e.titulo, 120); END IF;
    IF s NOT IN ('nao_pedido','cobrar') THEN RAISE EXCEPTION 'pesquisa: % %', CASE s WHEN 'recusado' THEN 'o autor já recusou, não peça de novo:' WHEN 'autorizado' THEN 'o autor já autorizou:' ELSE 'já foi pedido há menos de 30 dias:' END, left(e.titulo, 120); END IF;
    UPDATE pesquisa_autorizacoes SET encerrado_em = now() WHERE estudo_id = e.id AND encerrado_em IS NULL;
    INSERT INTO pesquisa_autorizacoes (estudo_id, pedido_id, registrado_por) VALUES (e.id, v, auth.uid());
  END LOOP;
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION pesq_autor_cobrar(p_pedido uuid, p_data text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_data date; d pesquisa_autor_pedidos%ROWTYPE;
BEGIN
  PERFORM _pesq_aut_equipe(); v_data := _pesq_aut_data(p_data);
  SELECT * INTO d FROM pesquisa_autor_pedidos WHERE id = p_pedido FOR UPDATE;
  IF d.id IS NULL OR NOT EXISTS (SELECT 1 FROM pesquisa_autorizacoes WHERE pedido_id = p_pedido AND resposta IS NULL AND encerrado_em IS NULL) THEN RAISE EXCEPTION 'pesquisa: este pedido não espera mais resposta. Abra a lista de novo.'; END IF;
  IF v_data < coalesce(d.cobrado_em, d.enviado_em) THEN RAISE EXCEPTION 'pesquisa: a data é anterior ao último e-mail.'; END IF;
  UPDATE pesquisa_autor_pedidos SET cobrado_em = v_data, cobrancas = cobrancas + 1, lembrado_em = NULL WHERE id = p_pedido;
END $$;

-- p: { resposta, data, observacao, itens: [{ estudo, arquivo }] }. Vale também para quem respondeu sem pedido e para quem mudou de ideia.
CREATE OR REPLACE FUNCTION pesq_autor_responder(p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_resp text := p->>'resposta'; v_data date; i record; v_id uuid; v_obs text := left(nullif(trim(p->>'observacao'), ''), 1000);
BEGIN
  PERFORM _pesq_aut_equipe(); v_data := _pesq_aut_data(p->>'data');
  IF v_resp IS NULL OR v_resp NOT IN ('autorizado','recusado') THEN RAISE EXCEPTION 'pesquisa: diga se o autor autorizou.'; END IF;
  IF jsonb_array_length(coalesce(p->'itens', '[]')) = 0 THEN RAISE EXCEPTION 'pesquisa: marque pelo menos um estudo.'; END IF;
  FOR i IN SELECT (x->>'estudo')::uuid estudo, nullif(x->>'arquivo', '') arquivo FROM jsonb_array_elements(p->'itens') x ORDER BY 1 LOOP
    PERFORM 1 FROM pesquisa_estudos WHERE id = i.estudo AND ativo FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: um dos estudos saiu da lista. Abra de novo.'; END IF;
    IF v_resp = 'autorizado' AND i.arquivo IS NULL THEN RAISE EXCEPTION 'pesquisa: anexe a resposta do autor.'; END IF;
    IF i.arquivo IS NOT NULL AND (i.arquivo NOT LIKE i.estudo || '/autorizacao-%' OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'pesquisa-acervo' AND o.name = i.arquivo)) THEN RAISE EXCEPTION 'pesquisa: o anexo não chegou. Envie de novo.'; END IF;
    UPDATE pesquisa_autorizacoes SET resposta = v_resp, respondido_em = v_data, arquivo = i.arquivo, observacao = v_obs, registrado_por = auth.uid(), registrado_em = now() WHERE estudo_id = i.estudo AND encerrado_em IS NULL RETURNING id INTO v_id;
    IF NOT FOUND THEN INSERT INTO pesquisa_autorizacoes (estudo_id, resposta, respondido_em, arquivo, observacao, registrado_por) VALUES (i.estudo, v_resp, v_data, i.arquivo, v_obs, auth.uid()); END IF;
    IF v_resp = 'autorizado' THEN
      UPDATE pesquisa_estudo_arquivos SET motivo = 'autor', autorizacao = i.arquivo, conferido_por = NULL, conferido_em = NULL WHERE estudo_id = i.estudo AND retirado_em IS NULL AND motivo IN ('pendente','autor');
    ELSE
      UPDATE pesquisa_estudo_arquivos SET motivo = 'pendente', autorizacao = NULL, conferido_por = NULL, conferido_em = NULL WHERE estudo_id = i.estudo AND retirado_em IS NULL AND motivo = 'autor';
    END IF;
  END LOOP;
END $$;

-- Lembrete no sino de quem enviou, uma vez a cada 30 dias sem resposta. Sem e-mail e sem nome do autor no aviso.
CREATE OR REPLACE FUNCTION _pesq_aut_lembrar() RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n int := 0;
BEGIN
  FOR r IN SELECT d.enviado_por, count(*) q, array_agg(d.id) ids FROM pesquisa_autor_pedidos d JOIN usuarios u ON u.id = d.enviado_por AND u.ativo
            WHERE d.lembrado_em IS NULL AND coalesce(d.cobrado_em, d.enviado_em) <= _pesq_hoje() - 30
              AND EXISTS (SELECT 1 FROM pesquisa_autorizacoes a WHERE a.pedido_id = d.id AND a.resposta IS NULL AND a.encerrado_em IS NULL) GROUP BY 1 LOOP
    INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, meta) VALUES ('sistema', 'Autores ainda não responderam',
      CASE WHEN r.q = 1 THEN 'Um pedido de autorização está' ELSE r.q || ' pedidos de autorização estão' END || ' há 30 dias sem resposta. Vale enviar um lembrete ao autor.', r.enviado_por, jsonb_build_object('modulo', 'pesquisa', 'subtipo', 'pesquisa_autores', 'ref', 'autores:' || _pesq_hoje()));
    UPDATE pesquisa_autor_pedidos SET lembrado_em = _pesq_hoje() WHERE id = ANY (r.ids); n := n + 1;
  END LOOP;
  RETURN n;
END $$;
DO $$ BEGIN
  IF to_regnamespace('cron') IS NOT NULL THEN PERFORM cron.schedule('pesquisa-autores-lembrar', '23 10 * * *', 'SELECT _pesq_aut_lembrar();'); END IF;
END $$;

-- Rascunho para o Jurídico
INSERT INTO pesquisa_autorizacao_textos (assunto, corpo, cobranca) SELECT 'SEMA/AC pede autorização para publicar seu estudo na internet',
$t$Olá, {{autor}}.

A Secretaria de Estado do Meio Ambiente do Acre (SEMA/AC) mantém uma página pública com os estudos feitos nas unidades de conservação do Estado: https://siguc-ac.vercel.app/pages/pesquisas-publicas.html

Pedimos sua autorização para que qualquer pessoa possa ler e baixar nessa página, de graça, o texto completo de:

{{estudos}}

Hoje a página mostra só a referência de cada um e, quando existe, o endereço da publicação original.

COMO RESPONDER
Se concordar, responda a este e-mail com o termo abaixo preenchido. Se não concordar, basta responder "não autorizo": a página continua só com a referência e não pediremos de novo.
Se os direitos do texto forem da revista ou da editora, conte para nós. Nesse caso a autorização pode depender dela.

TERMO DE AUTORIZAÇÃO
Eu, {{autor}}, autorizo a SEMA/AC a guardar o texto completo dos estudos indicados abaixo e a publicá-lo em sua página, para leitura e download gratuitos, sempre com o nome dos autores e a referência da publicação.
1. A autorização é gratuita e não exclusiva. Os direitos sobre o texto continuam com seus titulares.
2. Vale por prazo indeterminado. Posso cancelá-la quando quiser, por e-mail, e a SEMA/AC retira o texto da página.
3. A SEMA/AC não pode vender nem alterar o texto.
4. Declaro que posso dar esta autorização: os direitos não foram cedidos a uma editora, ou ela permite esta publicação, e os demais autores, quando houver, estão de acordo.
Estudos autorizados: (  ) todos os da lista   (  ) somente os números: ______
Nome completo:
Data:

SEUS DADOS
Usamos seu nome e e-mail só para este pedido e para guardar sua resposta. Para retirar seu contato dos nossos registros, escreva para {{email}}.

Obrigado,
Secretaria de Estado do Meio Ambiente do Acre
{{email}}$t$,
$t$Olá, {{autor}}.

Em {{data}} pedimos sua autorização para publicar na página da SEMA/AC, para leitura e download gratuitos, o texto completo de:

{{estudos}}

Ainda não recebemos sua resposta. O termo de autorização está no primeiro e-mail; se não o encontrar, avise e enviamos de novo. Se não concordar, basta responder "não autorizo" e não pediremos outra vez.

Obrigado,
Secretaria de Estado do Meio Ambiente do Acre
{{email}}$t$
WHERE NOT EXISTS (SELECT 1 FROM pesquisa_autorizacao_textos);

DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pesq\_%' OR proname LIKE 'pesq\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pesq\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ROPA (a tabela completa só existe em produção; o teste local tem uma versão reduzida)
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'lgpd_tratamentos' AND column_name = 'finalidade') THEN
    INSERT INTO lgpd_tratamentos (codigo, nome, modulo, origem, origem_detalhe, tabelas, base_legal, base_legal_detalhe, finalidade, categorias_dados, categorias_titulares, compartilhamento, retencao_criterio, dado_sensivel, dado_de_menor, alto_risco, transferencia_internacional, observacoes, ativo)
    SELECT 'TRAT-026', 'Pedido de autorização aos autores dos estudos', 'pesquisa', 'coleta_terceiro', 'Contato que o próprio autor publicou no artigo, no currículo ou na página da instituição, levantado pela equipe.',
      ARRAY['pesquisa_autores','pesquisa_estudo_contatos','pesquisa_autor_pedidos','pesquisa_autorizacoes'], t.base_legal, 'Art. 7º, III, e § 4º, com o art. 23. Dar acesso público ao conhecimento sobre as unidades de conservação, com a autorização de quem tem os direitos (Lei 9.610/1998, art. 29).',
      'Pedir ao autor autorização para publicar o texto completo do estudo e guardar a resposta.', ARRAY['nome','e-mail profissional','resposta e termo assinado'], ARRAY['autores dos estudos do acervo'],
      'Uso interno: só DEUC e DEBIO. O contato nunca aparece na consulta pública. Operadores: Supabase e Vercel.', 'O contato sai quando o autor pede ou quando deixa de ser útil. A autorização fica guardada enquanto o texto estiver publicado e depois como prova.',
      false, false, false, t.transferencia_internacional, 'Migration 427. O e-mail é enviado pela equipe, fora do SIGUC. A tabela de contatos não entra na trilha de auditoria, para que a remoção seja completa.', true
    FROM lgpd_tratamentos t WHERE t.codigo = 'TRAT-012' AND NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-026');
  END IF;
END $$;
