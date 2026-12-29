-- 455: app de campo em que cada um vê só as próprias pesquisas, e a equipe entra com a conta dela (decisões do dono, 29/12/2026).
-- A pessoa da equipe liga a conta à pesquisa com um código mostrado pelo responsável e com o CPF que está no pedido.
-- Ela vê a situação, a equipe e os registros daquela pesquisa; tem só a própria credencial; registra e corrige o que é dela.
-- Não vê documentos, pareceres, CPF nem e-mail de ninguém: não ganha 'ver' em pesquisa_pode. Tudo passa pelas funções daqui.
-- Conferir credencial em campo: só o gestor da UC e quem analisa o pedido.

ALTER TABLE pesquisa_equipe ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL, ADD COLUMN IF NOT EXISTS entrou_em timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS pesq_equipe_conta ON pesquisa_equipe (pesquisa_id, user_id) WHERE user_id IS NOT NULL AND retirado_em IS NULL;
CREATE INDEX IF NOT EXISTS pesq_equipe_user ON pesquisa_equipe (user_id) WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS pesquisa_equipe_convites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipe_id uuid NOT NULL REFERENCES pesquisa_equipe(id) ON DELETE CASCADE,
  codigo_sha text NOT NULL UNIQUE,                  -- só o resumo: quem lê o banco não consegue usar o convite
  expira_em timestamptz NOT NULL, usado_em timestamptz,
  criado_por uuid, criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pesq_convites_equipe ON pesquisa_equipe_convites (equipe_id);
ALTER TABLE pesquisa_equipe_convites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pesquisa_equipe_convites FROM PUBLIC, anon, authenticated;

-- ── Quem é quem ───────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pesq_na_equipe(p_uid uuid, p_pesquisa uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM pesquisa_equipe e WHERE e.pesquisa_id = p_pesquisa AND e.user_id = p_uid AND e.retirado_em IS NULL)
$$;
-- Quem participa da pesquisa nunca confere, dá parecer nem decide, mesmo sendo servidor.
CREATE OR REPLACE FUNCTION _pesq_impedido(p_uid uuid, p_pesquisa uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _pesq_eh_dono(p_uid, p_pesquisa) OR _pesq_na_equipe(p_uid, p_pesquisa)
$$;
CREATE OR REPLACE FUNCTION _pesq_confere_campo(p_uid uuid, p_pesquisa uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM pesquisas p JOIN usuarios u ON u.id = p_uid AND u.ativo LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id
    WHERE p.id = p_pesquisa AND u.id IN (uc.gestor_id, coalesce(p.analista_id, _pesq_titular('DEUC'))) AND NOT _pesq_impedido(u.id, p.id))
$$;
-- Como _pesq_abrir, para o que se faz em campo: vale para o responsável e para a pessoa da equipe já aceita pela SEMA.
CREATE OR REPLACE FUNCTION _pesq_abrir_campo(p_id uuid, p_etapas text[]) RETURNS pesquisas LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE;
BEGIN
  IF _pesq_eh_dono(auth.uid(), p_id) OR NOT _pesq_na_equipe(auth.uid(), p_id) THEN RETURN _pesq_abrir(p_id, 'pesquisador', p_etapas); END IF;
  SELECT * INTO p FROM pesquisas WHERE id = p_id FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM pesquisa_equipe e WHERE e.pesquisa_id = p_id AND e.user_id = auth.uid() AND e.retirado_em IS NULL AND e.aceito_em IS NOT NULL) THEN
    RAISE EXCEPTION 'pesquisa: a SEMA ainda não aceitou a sua entrada na equipe.'; END IF;
  IF NOT p.etapa::text = ANY (p_etapas) THEN RAISE EXCEPTION 'pesquisa: o pedido já mudou de etapa. Atualize a tela.'; END IF;
  RETURN p;
END $$;
-- Na equipe, cada um corrige o que registrou. O responsável corrige tudo.
CREATE OR REPLACE FUNCTION _pesq_autor(p_id uuid, p_autor uuid) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_autor IS DISTINCT FROM auth.uid() AND _pesq_na_equipe(auth.uid(), p_id) AND NOT _pesq_eh_dono(auth.uid(), p_id) THEN
    RAISE EXCEPTION 'pesquisa: só quem registrou a coleta, ou o responsável, pode mudar.'; END IF;
END $$;

-- ── Convite ───────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pesq_equipe_minha(p_equipe uuid) RETURNS pesquisa_equipe LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pesquisa_equipe%ROWTYPE;
BEGIN
  SELECT * INTO e FROM pesquisa_equipe WHERE id = p_equipe AND retirado_em IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT _pesq_eh_dono(auth.uid(), e.pesquisa_id) THEN RAISE EXCEPTION 'pesquisa: só o pesquisador responsável faz isso.'; END IF;
  IF EXISTS (SELECT 1 FROM pesquisas p WHERE p.id = e.pesquisa_id AND p.etapa IN ('encerrada','arquivada')) THEN RAISE EXCEPTION 'pesquisa: o processo está fechado.'; END IF;
  RETURN e;
END $$;
CREATE OR REPLACE FUNCTION pesq_equipe_convidar(p_equipe uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE e pesquisa_equipe%ROWTYPE; v_cod text; v_ate timestamptz := now() + interval '7 days'; v_b bytea := gen_random_bytes(8);
BEGIN
  e := _pesq_equipe_minha(p_equipe);
  IF e.user_id IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: esta pessoa já entrou no app.'; END IF;
  -- sem I, O, 0 e 1, que se confundem
  SELECT string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', (get_byte(v_b, i) & 31) + 1, 1), '' ORDER BY i) INTO v_cod FROM generate_series(0, 7) i;
  UPDATE pesquisa_equipe_convites SET expira_em = now() WHERE equipe_id = e.id AND usado_em IS NULL AND expira_em > now();
  INSERT INTO pesquisa_equipe_convites (equipe_id, codigo_sha, expira_em, criado_por) VALUES (e.id, encode(sha256(convert_to(v_cod, 'UTF8')), 'hex'), v_ate, auth.uid());
  RETURN jsonb_build_object('codigo', v_cod, 'expira_em', v_ate, 'nome', e.nome_completo);
END $$;
CREATE OR REPLACE FUNCTION pesq_equipe_desligar(p_equipe uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pesquisa_equipe%ROWTYPE;
BEGIN
  e := _pesq_equipe_minha(p_equipe);
  UPDATE pesquisa_equipe SET user_id = NULL, entrou_em = NULL WHERE id = e.id;
  UPDATE pesquisa_equipe_convites SET expira_em = now() WHERE equipe_id = e.id AND usado_em IS NULL AND expira_em > now();
END $$;
-- O código prova que o responsável chamou; o CPF, que é a pessoa certa. Conta sem CPF guardado (servidor da SEMA) digita na hora.
CREATE OR REPLACE FUNCTION pesq_equipe_entrar(p_codigo text, p_cpf text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_u uuid := auth.uid(); v_conv uuid; e pesquisa_equipe%ROWTYPE; p pesquisas%ROWTYPE; v_cpf text; v_ok boolean;
BEGIN
  SELECT regexp_replace(coalesce(r.cpf, ''), '\D', '', 'g') INTO v_cpf FROM pesquisadores r WHERE r.user_id = v_u AND r.ativo;
  v_ok := FOUND OR EXISTS (SELECT 1 FROM usuarios u WHERE u.id = v_u AND u.ativo);
  IF v_u IS NULL OR NOT v_ok THEN RAISE EXCEPTION 'pesquisa: entre com uma conta ativa.'; END IF;
  SELECT c.id INTO v_conv FROM pesquisa_equipe_convites c
   WHERE c.codigo_sha = encode(sha256(convert_to(regexp_replace(upper(coalesce(p_codigo, '')), '[^A-Z0-9]', '', 'g'), 'UTF8')), 'hex') AND c.usado_em IS NULL AND c.expira_em > now() FOR UPDATE;
  IF v_conv IS NOT NULL THEN SELECT x.* INTO e FROM pesquisa_equipe x JOIN pesquisa_equipe_convites c ON c.equipe_id = x.id WHERE c.id = v_conv AND x.retirado_em IS NULL AND x.user_id IS NULL FOR UPDATE OF x; END IF;
  IF e.id IS NOT NULL THEN SELECT * INTO p FROM pesquisas WHERE id = e.pesquisa_id AND etapa NOT IN ('encerrada','arquivada'); END IF;
  IF p.id IS NULL THEN RAISE EXCEPTION 'pesquisa: código errado, já usado ou vencido. Peça outro ao responsável.'; END IF;
  IF _pesq_eh_dono(v_u, p.id) THEN RAISE EXCEPTION 'pesquisa: você é o responsável por esta pesquisa. O código é para a equipe.'; END IF;
  IF _pesq_na_equipe(v_u, p.id) THEN RAISE EXCEPTION 'pesquisa: você já está nesta equipe.'; END IF;
  IF coalesce(v_cpf, '') = '' THEN v_cpf := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g'); END IF;
  IF v_cpf = '' THEN RAISE EXCEPTION 'pesquisa: digite o seu CPF.'; END IF;
  IF v_cpf <> regexp_replace(e.cpf, '\D', '', 'g') THEN RAISE EXCEPTION 'pesquisa: o CPF não é o que está na equipe. Peça ao responsável para conferir.'; END IF;
  UPDATE pesquisa_equipe SET user_id = v_u, entrou_em = now() WHERE id = e.id;
  UPDATE pesquisa_equipe_convites SET usado_em = now() WHERE id = v_conv;
  RETURN jsonb_build_object('pesquisa_id', p.id, 'titulo', p.titulo);
END $$;

-- ── Troca pontual no corpo que está valendo: aborta se o trecho não aparecer uma vez só ───
CREATE FUNCTION pg_temp.troca(f regprocedure, de text, para text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE d text := pg_get_functiondef(f); n int := (length(d) - length(replace(d, de, ''))) / length(de);
BEGIN
  IF n = 0 AND position(para IN d) > 0 THEN RETURN; END IF;       -- já trocado
  IF n <> 1 THEN RAISE EXCEPTION '455: % tem % vez(es) o trecho: %', f, n, left(de, 70); END IF;
  EXECUTE replace(d, de, para);
END $$;
SELECT pg_temp.troca('_pesq_papel(uuid,uuid,text)', 'NOT _pesq_eh_dono(p_uid, p.id)', 'NOT _pesq_impedido(p_uid, p.id)');
SELECT pg_temp.troca('_pesq_vez(uuid)', 'NOT _pesq_eh_dono(x.uid, p.id)', 'NOT _pesq_impedido(x.uid, p.id)');
SELECT pg_temp.troca('_pesq_parecerista(uuid,text)', 'NOT _pesq_eh_dono(u.id, p.id)', 'NOT _pesq_impedido(u.id, p.id)');
SELECT pg_temp.troca('pesq_designar(uuid,text,uuid)', 'IF _pesq_eh_dono(p_usuario, p_id) THEN RAISE EXCEPTION ''pesquisa: o pesquisador não avalia o próprio pedido.''', 'IF _pesq_impedido(p_usuario, p_id) THEN RAISE EXCEPTION ''pesquisa: quem participa da pesquisa não avalia o pedido.''');
SELECT pg_temp.troca('pesq_abordagem(jsonb)', '_pesq_papel(auth.uid(), c.pesquisa_id, ''conferir'')', '_pesq_confere_campo(auth.uid(), c.pesquisa_id)');
-- entrada e saída: qualquer pessoa da equipe que esteja naquela ida
SELECT pg_temp.troca('_pesq_ida(uuid,text,text[])', 'PERFORM _pesq_abrir(i.pesquisa_id, p_papel, ARRAY[''em_campo'',''relatorios'']);', 'IF p_papel = ''campo'' THEN
    PERFORM _pesq_abrir_campo(i.pesquisa_id, ARRAY[''em_campo'',''relatorios'']);
    IF NOT _pesq_eh_dono(auth.uid(), i.pesquisa_id) AND _pesq_na_equipe(auth.uid(), i.pesquisa_id) AND NOT EXISTS (SELECT 1 FROM pesquisa_credenciais c JOIN pesquisa_equipe e ON e.id = c.equipe_id
        WHERE e.user_id = auth.uid() AND c.id = ANY (i.participantes)) THEN RAISE EXCEPTION ''pesquisa: você não está nesta ida a campo.''; END IF;
  ELSE PERFORM _pesq_abrir(i.pesquisa_id, p_papel, ARRAY[''em_campo'',''relatorios'']); END IF;');
SELECT pg_temp.troca('pesq_ida_marcar(uuid,text,timestamptz,jsonb)', '_pesq_ida(p_ida, ''pesquisador'', ARRAY[''confirmada''])', '_pesq_ida(p_ida, ''campo'', ARRAY[''confirmada''])');
SELECT pg_temp.troca('pesq_coleta_salvar(jsonb)', '_pesq_abrir((p->>''pesquisa_id'')::uuid, ''pesquisador'', ARRAY[''em_campo'',''relatorios''])', '_pesq_abrir_campo((p->>''pesquisa_id'')::uuid, ARRAY[''em_campo'',''relatorios''])');
SELECT pg_temp.troca('pesq_coleta_salvar(jsonb)', 'IF c.retirada_em IS NOT NULL THEN', 'PERFORM _pesq_autor(q.id, c.criado_por);
    IF c.retirada_em IS NOT NULL THEN');
SELECT pg_temp.troca('pesq_coleta_foto(jsonb)', 'PERFORM _pesq_abrir(c.pesquisa_id, ''pesquisador'', ARRAY[''em_campo'',''relatorios'']);', 'PERFORM _pesq_abrir_campo(c.pesquisa_id, ARRAY[''em_campo'',''relatorios'']); PERFORM _pesq_autor(c.pesquisa_id, c.criado_por);');
SELECT pg_temp.troca('pesq_coleta_retirar(uuid,text)', 'PERFORM _pesq_abrir(c.pesquisa_id, ''pesquisador'', ARRAY[''em_campo'',''relatorios'']);', 'PERFORM _pesq_abrir_campo(c.pesquisa_id, ARRAY[''em_campo'',''relatorios'']); PERFORM _pesq_autor(c.pesquisa_id, c.criado_por);');

-- ── Foto da coleta: a equipe envia e abre as da própria pesquisa (o resto igual à 453) ────
CREATE OR REPLACE FUNCTION pesquisa_arquivo_pode(p_caminho text, p_acao text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN p_caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$' THEN
    (pesquisa_pode(split_part(p_caminho, '/', 1)::uuid, CASE WHEN p_acao = 'ver' AND EXISTS (
      SELECT 1 FROM pesquisa_documentos d JOIN pesquisa_doc_tipos t ON t.tipo = d.tipo
       WHERE d.storage_path = p_caminho AND t.nivel = 'pessoal') THEN 'pessoal' ELSE p_acao END)
    AND (p_acao <> 'ver' OR split_part(p_caminho, '/', 2) !~ '^foto-coleta_'
      OR _pesq_eh_dono(auth.uid(), split_part(p_caminho, '/', 1)::uuid) OR pesquisa_pode(split_part(p_caminho, '/', 1)::uuid, 'conferir')
      OR EXISTS (SELECT 1 FROM pesquisa_coleta_fotos f JOIN pesquisa_coletas c ON c.id = f.coleta_id
                  WHERE f.caminho = p_caminho AND f.retirada_em IS NULL AND c.retirada_em IS NULL AND NOT c.ameacada)))
    OR (p_acao IN ('ver','enviar') AND split_part(p_caminho, '/', 2) ~ '^foto-coleta_' AND EXISTS (
      SELECT 1 FROM pesquisa_equipe e JOIN pesquisas p ON p.id = e.pesquisa_id WHERE p.id = split_part(p_caminho, '/', 1)::uuid AND e.user_id = auth.uid() AND e.retirado_em IS NULL
         AND (p_acao = 'ver' OR (e.aceito_em IS NOT NULL AND p.etapa IN ('em_campo','relatorios')))))
    ELSE false END
$$;

-- ── Leituras ──────────────────────────────────────────────────────────────────────────────
-- Igual à 453, e a pessoa da equipe também lê: com o código do QR só da credencial dela.
CREATE OR REPLACE FUNCTION pesq_campo(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_u uuid := auth.uid(); v_equipe boolean := coalesce(_pesq_na_equipe(v_u, p_id), false); v_ver boolean := coalesce(pesquisa_pode(p_id, 'ver'), false); v_abre boolean; v_dono boolean; v_ponto boolean;
BEGIN
  IF NOT v_ver AND NOT v_equipe THEN RETURN NULL; END IF;
  v_dono := _pesq_eh_dono(v_u, p_id); v_abre := v_dono OR coalesce(pesquisa_pode(p_id, 'conferir'), false); v_ponto := v_abre OR v_equipe;
  RETURN jsonb_build_object(
    'primeira_ida', _pesq_prazo('ida_campo'), 'primeira_ida_alojamento', _pesq_prazo('ida_alojamento'),
    'credenciais', (SELECT jsonb_agg(jsonb_build_object('id', c.id, 'numero', c.numero, 'nome', c.nome, 'funcao', c.funcao, 'equipe_id', c.equipe_id, 'situacao', _pesq_situacao_cred(c), 'minha', m.minha, 'token', CASE WHEN v_abre OR m.minha THEN c.token END) ORDER BY c.revogada_em IS NOT NULL, c.numero)
      FROM pesquisa_credenciais c CROSS JOIN LATERAL (SELECT CASE WHEN c.equipe_id IS NULL THEN v_dono ELSE EXISTS (SELECT 1 FROM pesquisa_equipe e WHERE e.id = c.equipe_id AND e.user_id = v_u AND e.retirado_em IS NULL) END AS minha) m WHERE c.pesquisa_id = p_id),
    'equipe_pendente', (SELECT jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome_completo, 'funcao', e.funcao) ORDER BY e.criado_em) FROM pesquisa_equipe e JOIN pesquisas p ON p.id = e.pesquisa_id AND p.aap_numero IS NOT NULL WHERE e.pesquisa_id = p_id AND e.aceito_em IS NULL AND e.retirado_em IS NULL),
    'idas', (SELECT jsonb_agg(to_jsonb(i) - ARRAY['respondida_por','pesquisa_id'] || jsonb_build_object('quem', (SELECT jsonb_agg(c.nome ORDER BY c.numero) FROM pesquisa_credenciais c WHERE c.id = ANY (i.participantes)), 'respondida_por', (SELECT nome_completo FROM usuarios WHERE id = i.respondida_por)) ORDER BY i.inicio DESC) FROM pesquisa_idas i WHERE i.pesquisa_id = p_id),
    'coletas', (SELECT jsonb_agg((to_jsonb(c) - ARRAY['criado_por','conferida_por','correcao_id'] - CASE WHEN v_ponto OR NOT c.ameacada THEN ARRAY[]::text[] ELSE ARRAY['lat','lng','precisao_m'] END)
        || jsonb_build_object('minha', c.criado_por = v_u,
          'fotos', CASE WHEN v_ponto OR NOT c.ameacada THEN coalesce((SELECT jsonb_agg(jsonb_build_object('caminho', f.caminho, 'em', f.enviada_em) ORDER BY f.enviada_em, f.caminho) FROM pesquisa_coleta_fotos f WHERE f.coleta_id = c.id AND f.retirada_em IS NULL), '[]') ELSE '[]' END,
          'correcao', (SELECT jsonb_build_object('vezes', count(*), 'em', max(x.em), 'campos', (array_agg(to_jsonb(x.campos) ORDER BY x.em DESC))[1]) FROM pesquisa_coleta_correcoes x WHERE x.coleta_id = c.id HAVING count(*) > 0)) ORDER BY c.coletado_em DESC)
      FROM pesquisa_coletas c WHERE c.pesquisa_id = p_id AND c.retirada_em IS NULL),
    'abordagens', CASE WHEN v_dono OR NOT v_ver THEN NULL ELSE (SELECT jsonb_agg(jsonb_build_object('em', a.em, 'regular', a.regular, 'observacao', a.observacao, 'nome', c.nome, 'por', u.nome_completo) ORDER BY a.em DESC) FROM pesquisa_abordagens a LEFT JOIN pesquisa_credenciais c ON c.id = a.credencial_id JOIN usuarios u ON u.id = a.por WHERE a.pesquisa_id = p_id) END);
END $$;

-- Tudo o que o app guarda. 'minhas': só as da pessoa, em qualquer etapa (as fechadas, por um ano). O que é recado para o responsável não vai para a equipe.
CREATE OR REPLACE FUNCTION pesq_app_dados() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_u uuid := auth.uid(); v_conf jsonb;
BEGIN
  IF v_u IS NULL THEN RETURN NULL; END IF;
  SELECT jsonb_agg(jsonb_build_object('id', p.id, 'numero', p.numero_processo, 'titulo', p.titulo, 'uc', uc.nome, 'responsavel', p.pesquisador_nome, 'instituicao', p.pesquisador_instituicao, 'aap_numero', p.aap_numero, 'validade', p.aap_validade,
        'suspensa', p.suspensa_em IS NOT NULL, 'coleta', p.coleta_biologica, 'sisbio', p.sisbio_numero, 'condicoes', p.aap_condicionantes,
        'credenciais', (SELECT jsonb_agg(jsonb_build_object('id', c.id, 'numero', c.numero, 'nome', c.nome, 'funcao', c.funcao, 'situacao', _pesq_situacao_cred(c), 'resumo', encode(sha256(convert_to(c.token, 'UTF8')), 'hex')) ORDER BY c.numero) FROM pesquisa_credenciais c WHERE c.pesquisa_id = p.id),
        'idas', (SELECT jsonb_agg(jsonb_build_object('id', i.id, 'inicio', i.inicio, 'fim', i.fim, 'local', i.local, 'atividades', i.atividades, 'participantes', i.participantes, 'entrada_em', i.entrada_em, 'saida_em', i.saida_em) ORDER BY i.inicio) FROM pesquisa_idas i WHERE i.pesquisa_id = p.id AND i.situacao = 'confirmada' AND i.fim >= current_date - 7)) ORDER BY uc.nome, p.titulo)
    INTO v_conf FROM pesquisas p LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id WHERE p.etapa = 'em_campo' AND _pesq_confere_campo(v_u, p.id);
  RETURN jsonb_build_object('em', now(),
    'tem_cpf', EXISTS (SELECT 1 FROM pesquisadores r WHERE r.user_id = v_u AND nullif(regexp_replace(coalesce(r.cpf, ''), '\D', '', 'g'), '') IS NOT NULL),
    'minhas', (SELECT jsonb_agg(jsonb_build_object('id', p.id, 'papel', CASE WHEN d.dono THEN 'responsavel' ELSE 'equipe' END, 'numero', p.numero_processo, 'titulo', p.titulo, 'tipo', p.tipo, 'uc', uc.nome, 'instituicao', p.pesquisador_instituicao, 'responsavel', p.pesquisador_nome,
        'etapa', p.etapa, 'etapa_desde', p.etapa_desde, 'prazo_etapa', p.prazo_etapa, 'resultado', p.resultado, 'inicio', p.data_inicio_prevista, 'fim', p.data_fim_prevista,
        'aap_numero', p.aap_numero, 'validade', p.aap_validade, 'suspensa', p.suspensa_em IS NOT NULL, 'coleta', p.coleta_biologica, 'sisbio', p.sisbio_numero, 'condicoes', p.aap_condicionantes,
        'complementacao_solicitada', p.complementacao_solicitada, 'sema', (SELECT jsonb_agg(DISTINCT v.tarefa) FROM _pesq_vez(p.id) v),
        'exigidos', CASE WHEN p.etapa = 'termos' THEN (SELECT jsonb_agg(jsonb_build_object('tipo', x.tipo, 'situacao', x.situacao)) FROM _pesq_exigidos(p.id, 'termos') x) END,
        'relatorios', (SELECT jsonb_agg(jsonb_build_object('tipo', r.tipo, 'status', r.status, 'prazo', r.prazo, 'observacoes', CASE WHEN d.dono THEN r.observacoes END) ORDER BY r.prazo) FROM pesquisa_relatorios r WHERE r.pesquisa_id = p.id),
        'equipe', (SELECT jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome_completo, 'funcao', e.funcao, 'entrou', e.user_id IS NOT NULL, 'eu', e.user_id = v_u, 'aceita', p.aap_numero IS NULL OR e.aceito_em IS NOT NULL) ORDER BY e.criado_em, e.nome_completo) FROM pesquisa_equipe e WHERE e.pesquisa_id = p.id AND e.retirado_em IS NULL),
        'campo', CASE WHEN p.etapa IN ('em_campo','relatorios') THEN pesq_campo(p.id) END)
        || CASE WHEN d.dono THEN jsonb_build_object('acompanhar', p.token_publico, 'complementacao_motivo', p.complementacao_motivo, 'complementacao_prazo', p.complementacao_prazo) ELSE '{}'::jsonb END
        ORDER BY p.aap_emitida_em DESC NULLS LAST, p.criado_em DESC)
      FROM pesquisas p LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id CROSS JOIN LATERAL (SELECT _pesq_eh_dono(v_u, p.id) AS dono) d
     WHERE (d.dono OR _pesq_na_equipe(v_u, p.id)) AND p.resultado IS DISTINCT FROM 'teste' AND (p.etapa NOT IN ('encerrada','arquivada') OR p.etapa_desde > now() - interval '1 year')),
    'confere', v_conf IS NOT NULL OR EXISTS (SELECT 1 FROM unidades_conservacao u JOIN usuarios s ON s.id = u.gestor_id AND s.ativo WHERE u.gestor_id = v_u),
    'confiro', v_conf);
END $$;
-- App antigo (até a versão 7): o mesmo conteúdo de antes. Sai quando não houver mais nenhum.
CREATE OR REPLACE FUNCTION pesq_app_pacote() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('em', d->'em', 'confiro', d->'confiro', 'minhas', (SELECT jsonb_agg(x) FROM jsonb_array_elements(CASE jsonb_typeof(d->'minhas') WHEN 'array' THEN d->'minhas' ELSE '[]' END) x
    WHERE x->>'papel' = 'responsavel' AND x->>'etapa' IN ('em_campo','relatorios'))) FROM pesq_app_dados() d
$$;

DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pesq\_%' OR proname LIKE 'pesq\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pesq\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION pesquisa_arquivo_pode(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION pesquisa_arquivo_pode(text, text) TO authenticated;
