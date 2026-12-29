-- 468 — Servidores sem conta no Sigabio, para o organograma (29/12/2026, etapa 2, decisões do dono).
--
-- São pessoas que trabalham na Secretaria e não entram no sistema. O cadastro serve só para o organograma: NÃO dá acesso a nada e não entra em Tarefas,
--   avisos nem aprovações. Guarda nome, função, setor, se chefia e a foto. Nada de CPF, matrícula, e-mail ou telefone.
-- QUEM CADASTRA: só o Super Admin (menu Sistema). QUEM VÊ: pelo organograma, os perfis de mesa.
-- FOTO: opcional, só com a autorização da pessoa, dita por quem envia (fica quem e quando). Bucket fechado `servidores`. Saiu da Secretaria: a foto é tirada.
-- GANHOU CONTA: liga-se o cadastro à conta (usuario_id). A pessoa aparece uma vez só, com os dados da conta; o que faltar nela (função, foto, setor) vem daqui.
-- CHEFIA: a de quem tem conta (cargo_ocupacoes, que dá acesso) vence sempre; a daqui só aparece se o cargo estiver vago.
-- A tabela não tem policy nem GRANT: tudo por função. Erro no formato "servidores: texto".

CREATE TABLE IF NOT EXISTS servidores (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome                text NOT NULL CHECK (length(nome) BETWEEN 3 AND 120),
  funcao              text CHECK (length(funcao) BETWEEN 2 AND 120),
  unidade_id          uuid NOT NULL REFERENCES unidades_organizacionais(id),
  chefia              boolean NOT NULL DEFAULT false,
  foto_url            text,
  foto_autorizada_em  timestamptz,
  foto_autorizada_por uuid REFERENCES usuarios(id),
  usuario_id          uuid UNIQUE REFERENCES usuarios(id),
  ativo               boolean NOT NULL DEFAULT true,
  criado_em           timestamptz NOT NULL DEFAULT now(),
  criado_por          uuid REFERENCES usuarios(id),
  atualizado_em       timestamptz NOT NULL DEFAULT clock_timestamp(),
  atualizado_por      uuid REFERENCES usuarios(id),
  CONSTRAINT servidores_foto_so_autorizada CHECK (foto_url IS NULL OR foto_autorizada_em IS NOT NULL),
  CONSTRAINT servidores_saiu_sem_foto CHECK (ativo OR (foto_url IS NULL AND NOT chefia))
);
COMMENT ON TABLE servidores IS 'Quem trabalha na Secretaria e não tem conta no Sigabio. Só para o organograma: não dá acesso a nada.';
CREATE UNIQUE INDEX IF NOT EXISTS servidores_uma_chefia ON servidores (unidade_id) WHERE chefia AND ativo;
CREATE INDEX IF NOT EXISTS servidores_unidade ON servidores (unidade_id) WHERE ativo;
ALTER TABLE servidores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON servidores FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_trilha_servidores AFTER INSERT OR UPDATE ON servidores FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');

-- ── Fotos: bucket fechado, um caminho por pessoa (<id>/<arquivo>.jpg) ──
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('servidores', 'servidores', false, 2097152, ARRAY['image/jpeg']) ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'servidores_ver') THEN
    CREATE POLICY servidores_ver ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'servidores' AND pode_ver('organograma'));
    CREATE POLICY servidores_enviar ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'servidores' AND is_super_admin());
    CREATE POLICY servidores_apagar ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'servidores' AND is_super_admin());
  END IF;
END $$;

-- ── Peças internas ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION _servidor_so_admin() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN IF NOT coalesce(is_super_admin(), false) THEN RAISE EXCEPTION 'servidores: Só o Super Admin cuida deste cadastro.' USING ERRCODE = '42501'; END IF; END $$;
-- Nome sem acento, maiúscula nem espaço sobrando: é como se reconhece a mesma pessoa.
CREATE OR REPLACE FUNCTION _servidor_chave(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT btrim(regexp_replace(translate(lower(p), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'), '\s+', ' ', 'g'))
$$;
CREATE OR REPLACE FUNCTION _servidor_txt(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT nullif(btrim(regexp_replace(p, '\s+', ' ', 'g')), '') $$;

-- Confere e grava uma pessoa. p traz só o que muda; sem id, cria. É o caminho único do formulário e da planilha.
CREATE OR REPLACE FUNCTION _servidor_gravar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s servidores; v_id uuid := nullif(p->>'id', '')::uuid; v_quem text; v_hoje date := (now() AT TIME ZONE 'America/Rio_Branco')::date;
BEGIN
  IF v_id IS NOT NULL THEN
    SELECT * INTO s FROM servidores WHERE id = v_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'servidores: Esta pessoa não está mais no cadastro. Atualize a página.'; END IF;
    IF NOT s.ativo THEN RAISE EXCEPTION 'servidores: % saiu da Secretaria. Use Voltou antes de mudar o cadastro.', s.nome; END IF;
  END IF;
  IF p ? 'nome' THEN s.nome := _servidor_txt(p->>'nome'); END IF;
  IF p ? 'funcao' THEN s.funcao := _servidor_txt(p->>'funcao'); END IF;
  IF p ? 'unidade_id' THEN s.unidade_id := nullif(p->>'unidade_id', '')::uuid; END IF;
  s.chefia := coalesce((p->>'chefia')::boolean, s.chefia, false);
  IF s.nome IS NULL OR length(s.nome) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'servidores: O nome deve ter de 3 a 120 letras.'; END IF;
  IF length(s.funcao) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'servidores: A função de % deve ter de 2 a 120 letras.', s.nome; END IF;
  IF NOT EXISTS (SELECT 1 FROM unidades_organizacionais WHERE id = s.unidade_id AND ativo AND tipo::text <> 'colegiado') THEN RAISE EXCEPTION 'servidores: Escolha o setor de %.', s.nome; END IF;
  IF s.chefia THEN
    SELECT u.nome_completo INTO v_quem FROM cargos c JOIN cargo_ocupacoes o ON o.cargo_id = c.id JOIN usuarios u ON u.id = o.usuario_id AND u.ativo
     WHERE c.unidade_org_id = s.unidade_id AND c.ativo AND o.data_inicio <= v_hoje AND (o.data_fim IS NULL OR o.data_fim >= v_hoje) AND o.usuario_id IS DISTINCT FROM s.usuario_id LIMIT 1;
    IF v_quem IS NULL THEN SELECT nome INTO v_quem FROM servidores WHERE unidade_id = s.unidade_id AND chefia AND ativo AND id IS DISTINCT FROM v_id; END IF;
    IF v_quem IS NOT NULL THEN RAISE EXCEPTION 'servidores: % já tem chefia: %.', (SELECT sigla FROM unidades_organizacionais WHERE id = s.unidade_id), v_quem; END IF;
  END IF;
  IF v_id IS NULL THEN
    INSERT INTO servidores (nome, funcao, unidade_id, chefia, criado_por, atualizado_por) VALUES (s.nome, s.funcao, s.unidade_id, s.chefia, auth.uid(), auth.uid()) RETURNING id INTO v_id;
  ELSE
    UPDATE servidores SET nome = s.nome, funcao = s.funcao, unidade_id = s.unidade_id, chefia = s.chefia, atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = v_id;
  END IF;
  RETURN v_id;
END $$;

-- ── O que a tela usa ────────────────────────────────────────
-- parecida = conta ativa com o mesmo nome e ainda sem ligação: a tela pergunta se é a mesma pessoa.
CREATE OR REPLACE FUNCTION servidores_lista() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM _servidor_so_admin();
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome, 'funcao', s.funcao, 'unidade_id', s.unidade_id, 'chefia', s.chefia, 'ativo', s.ativo, 'foto_url', s.foto_url,
      'foto_em', s.foto_autorizada_em, 'foto_por', a.nome_completo, 'usuario_id', s.usuario_id, 'conta', c.nome_completo, 'atualizado_em', s.atualizado_em,
      'parecida', CASE WHEN s.ativo AND s.usuario_id IS NULL THEN (SELECT jsonb_build_object('id', u.id, 'nome', u.nome_completo) FROM usuarios u
        WHERE u.ativo AND _servidor_chave(u.nome_completo) = _servidor_chave(s.nome) AND NOT EXISTS (SELECT 1 FROM servidores z WHERE z.usuario_id = u.id) ORDER BY u.id LIMIT 1) END) ORDER BY s.nome, s.id), '[]'::jsonb)
    FROM servidores s LEFT JOIN usuarios a ON a.id = s.foto_autorizada_por LEFT JOIN usuarios c ON c.id = s.usuario_id);
END $$;

CREATE OR REPLACE FUNCTION servidor_salvar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN PERFORM _servidor_so_admin(); RETURN _servidor_gravar(p); END $$;

-- A planilha inteira ou nada. Linha sem id cuja pessoa já está no mesmo setor atualiza: repetir o envio não duplica.
CREATE OR REPLACE FUNCTION servidores_importar(p_linhas jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l jsonb; v_id uuid; v_novos int := 0; v_muda int := 0;
BEGIN
  PERFORM _servidor_so_admin();
  IF jsonb_typeof(p_linhas) IS DISTINCT FROM 'array' OR jsonb_array_length(p_linhas) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'servidores: Envie de 1 a 1.000 pessoas por vez.'; END IF;
  -- quem deixa de chefiar vem antes, senão a troca de chefia na mesma planilha seria recusada
  FOR l IN SELECT x FROM jsonb_array_elements(p_linhas) x ORDER BY coalesce((x->>'chefia')::boolean, false) LOOP
    v_id := nullif(l->>'id', '')::uuid;
    IF v_id IS NULL THEN SELECT id INTO v_id FROM servidores WHERE ativo AND unidade_id = nullif(l->>'unidade_id', '')::uuid AND _servidor_chave(nome) = _servidor_chave(l->>'nome') ORDER BY criado_em LIMIT 1; END IF;
    IF v_id IS NULL THEN v_novos := v_novos + 1; ELSE v_muda := v_muda + 1; END IF;
    PERFORM _servidor_gravar(l || jsonb_build_object('id', v_id));
  END LOOP;
  RETURN jsonb_build_object('novos', v_novos, 'atualizados', v_muda);
END $$;

-- Saiu da Secretaria: some do organograma, deixa de chefiar e perde a foto. Devolve o endereço da foto, para a tela apagar o arquivo.
CREATE OR REPLACE FUNCTION servidor_ativo(p_id uuid, p_ativo boolean) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_foto text;
BEGIN
  PERFORM _servidor_so_admin();
  SELECT foto_url INTO v_foto FROM servidores WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'servidores: Esta pessoa não está mais no cadastro. Atualize a página.'; END IF;
  UPDATE servidores SET ativo = p_ativo, chefia = chefia AND p_ativo, foto_url = CASE WHEN p_ativo THEN foto_url END, foto_autorizada_em = CASE WHEN p_ativo THEN foto_autorizada_em END,
    foto_autorizada_por = CASE WHEN p_ativo THEN foto_autorizada_por END, usuario_id = CASE WHEN p_ativo THEN usuario_id END, atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = p_id;
  RETURN CASE WHEN NOT p_ativo THEN v_foto END;
END $$;

-- p_url nulo tira a foto. Devolve a foto anterior, para a tela apagar o arquivo.
CREATE OR REPLACE FUNCTION servidor_foto(p_id uuid, p_url text, p_autorizou boolean) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_antes text;
BEGIN
  PERFORM _servidor_so_admin();
  SELECT foto_url INTO v_antes FROM servidores WHERE id = p_id AND ativo FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'servidores: Esta pessoa não está mais no cadastro. Atualize a página.'; END IF;
  IF p_url IS NOT NULL AND p_autorizou IS NOT TRUE THEN RAISE EXCEPTION 'servidores: A foto só entra com a autorização da pessoa.'; END IF;
  IF p_url IS NOT NULL AND p_url !~ ('/storage/v1/object/(public/)?servidores/' || p_id::text || '/[A-Za-z0-9._-]+$') THEN RAISE EXCEPTION 'servidores: Endereço de foto inválido.'; END IF;
  UPDATE servidores SET foto_url = p_url, foto_autorizada_em = CASE WHEN p_url IS NOT NULL THEN now() END, foto_autorizada_por = CASE WHEN p_url IS NOT NULL THEN auth.uid() END,
    atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = p_id;
  RETURN nullif(v_antes, p_url);
END $$;

-- p_usuario nulo desliga
CREATE OR REPLACE FUNCTION servidor_conta(p_id uuid, p_usuario uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM _servidor_so_admin();
  IF p_usuario IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuarios WHERE id = p_usuario AND ativo) THEN RAISE EXCEPTION 'servidores: Esta conta não está ativa.'; END IF;
  IF EXISTS (SELECT 1 FROM servidores WHERE usuario_id = p_usuario AND id <> p_id) THEN RAISE EXCEPTION 'servidores: Esta conta já está ligada a outra pessoa do cadastro.'; END IF;
  UPDATE servidores SET usuario_id = p_usuario, atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = p_id AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'servidores: Esta pessoa não está mais no cadastro. Atualize a página.'; END IF;
END $$;

-- ── Organograma: contas e servidores sem conta, cada pessoa uma vez ──
CREATE OR REPLACE FUNCTION organograma_dados() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_adm boolean := is_super_admin(); v_alc uuid[] := _org_chefia(auth.uid()); v_hoje date := (now() AT TIME ZONE 'America/Rio_Branco')::date;
BEGIN
  IF NOT coalesce(pode_ver('organograma'), false) THEN RAISE EXCEPTION 'organograma: Seu acesso não inclui o organograma.' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object('pode_editar', v_adm,
    'setores', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'sigla', u.sigla, 'nome', u.nome, 'tipo', u.tipo, 'pai', u.pai_id, 'agrupa', c.id IS NULL,
        'titular', coalesce(t.usuario_id, v.id), 'substituto', d.delegado_id, 'ate', d.data_fim, 'aprova', x.aprova,
        'funcao', CASE WHEN x.vale OR x.aprova THEN f.texto END, 'fonte', f.fonte,
        'rascunho', x.aprova AND f.texto IS NOT NULL AND NOT x.vale, 'versao', CASE WHEN x.aprova THEN f.atualizado_em END) ORDER BY u.sigla), '[]'::jsonb)
      FROM unidades_organizacionais u
      LEFT JOIN LATERAL (SELECT id FROM cargos WHERE unidade_org_id = u.id AND ativo LIMIT 1) c ON true
      LEFT JOIN LATERAL (SELECT o.usuario_id FROM cargo_ocupacoes o JOIN usuarios p ON p.id = o.usuario_id AND p.ativo
                          WHERE o.cargo_id = c.id AND o.data_inicio <= v_hoje AND (o.data_fim IS NULL OR o.data_fim >= v_hoje) ORDER BY o.data_inicio DESC LIMIT 1) t ON true
      LEFT JOIN LATERAL (SELECT z.delegado_id, z.data_fim FROM delegacoes_temporarias z JOIN usuarios p ON p.id = z.delegado_id AND p.ativo
                          WHERE z.cargo_id = c.id AND z.ativa AND z.data_inicio <= v_hoje AND z.data_fim >= v_hoje ORDER BY z.data_inicio DESC LIMIT 1) d ON true
      LEFT JOIN LATERAL (SELECT coalesce(p.id, s.id) AS id FROM servidores s LEFT JOIN usuarios p ON p.id = s.usuario_id AND p.ativo WHERE s.unidade_id = u.id AND s.chefia AND s.ativo) v ON true
      LEFT JOIN unidade_funcoes f ON f.unidade_id = u.id
      CROSS JOIN LATERAL (SELECT v_adm OR u.id = ANY (v_alc) AS aprova, coalesce(f.fonte IS NOT NULL OR f.aprovado_em IS NOT NULL, false) AS vale) x
     WHERE u.ativo),
    'pessoas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'nome', z.nome, 'cargo', z.cargo, 'foto', z.foto, 'setores', to_jsonb(z.ids)) ORDER BY z.nome, z.id), '[]'::jsonb) FROM (
      SELECT p.id, p.nome_completo AS nome, coalesce(nullif(btrim(p.cargo), ''), v.funcao) AS cargo, coalesce(p.foto_url, v.foto_url) AS foto, coalesce(s.ids, CASE WHEN v.id IS NOT NULL THEN ARRAY[v.unidade_id] END) AS ids
        FROM usuarios p
        LEFT JOIN servidores v ON v.usuario_id = p.id AND v.ativo AND EXISTS (SELECT 1 FROM unidades_organizacionais u WHERE u.id = v.unidade_id AND u.ativo)
        CROSS JOIN LATERAL (
          SELECT array_agg(y.id ORDER BY y.pri DESC, y.id) AS ids FROM (
            SELECT w.unidade_org_id AS id, max(w.principal::int) AS pri FROM usuario_unidades(p.id) w JOIN unidades_organizacionais u ON u.id = w.unidade_org_id AND u.ativo GROUP BY 1) y) s
       WHERE p.ativo AND (s.ids IS NOT NULL OR v.id IS NOT NULL OR EXISTS (SELECT 1 FROM delegacoes_temporarias k WHERE k.delegado_id = p.id AND k.ativa AND k.data_inicio <= v_hoje AND k.data_fim >= v_hoje))
      UNION ALL
      SELECT v.id, v.nome, v.funcao, v.foto_url, ARRAY[v.unidade_id] FROM servidores v JOIN unidades_organizacionais u ON u.id = v.unidade_id AND u.ativo
       WHERE v.ativo AND NOT EXISTS (SELECT 1 FROM usuarios p WHERE p.id = v.usuario_id AND p.ativo)) z),
    'sem_setor', CASE WHEN v_adm THEN (SELECT count(*) FROM usuarios p WHERE p.ativo AND p.perfil NOT IN ('brigadista', 'pesquisador_externo') AND NOT EXISTS (SELECT 1 FROM usuario_unidades(p.id)) AND NOT EXISTS (SELECT 1 FROM servidores v WHERE v.usuario_id = p.id AND v.ativo)) END);
END $$;

REVOKE ALL ON FUNCTION _servidor_so_admin(), _servidor_chave(text), _servidor_txt(text), _servidor_gravar(jsonb), servidores_lista(), servidor_salvar(jsonb), servidores_importar(jsonb), servidor_ativo(uuid, boolean),
  servidor_foto(uuid, text, boolean), servidor_conta(uuid, uuid), organograma_dados() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION servidores_lista(), servidor_salvar(jsonb), servidores_importar(jsonb), servidor_ativo(uuid, boolean), servidor_foto(uuid, text, boolean), servidor_conta(uuid, uuid), organograma_dados() TO authenticated;

-- ── LGPD ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, tabelas, finalidade, base_legal, base_legal_detalhe, categorias_titulares, categorias_dados, origem, origem_detalhe, dado_sensivel, dado_de_menor, alto_risco,
  compartilhamento, ativo, retencao_criterio, observacoes)
SELECT 'TRAT-033', 'Servidores sem conta, no organograma', 'nucleo', ARRAY['servidores'],
  'Mostrar, no organograma interno, quem trabalha em cada setor da Secretaria.', 'politica_publica', 'Art. 7º, III, com o art. 23: organização do trabalho pela administração pública. A foto é opcional e depende de consentimento (Art. 7º, I).',
  ARRAY['servidores e colaboradores da Secretaria sem conta no sistema'], ARRAY['nome', 'função', 'setor onde trabalha', 'foto (opcional)'],
  'coleta_terceiro', 'Cadastro ou planilha enviados pelo Super Admin; a foto, por ele, com a autorização da pessoa.', false, false, false,
  'Uso interno: quem usa o sistema de mesa. Operadores: Supabase e Vercel.', true,
  'Enquanto a pessoa trabalhar na Secretaria. Ao sair, a foto é apagada e o nome deixa de aparecer; a pessoa pode pedir a retirada da foto a qualquer momento.',
  'Migration 468. Sem CPF, matrícula, e-mail ou telefone. Nenhuma leitura direta da tabela; fotos em bucket privado.'
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-033');
