-- 461 — O que conta como SETOR em Tarefas, Pulso, Comunicados e Reuniões, numa função só.
-- Antes a lista (secretaria, diretoria, departamento) estava repetida em quatro funções. Com o organograma em vigor (462) o Departamento
-- de Biodiversidade vira coordenadoria e o CIGMA vira centro: fora da lista, quem trabalha lá passaria a ver as tarefas da diretoria.
--
-- Contam: secretaria, gabinete, diretoria, centro, departamento, coordenadoria e a assessoria ligada direto à Secretaria.
-- Não contam (a pessoa é do setor de cima): divisão, setorial, setor, núcleo e a assessoria de uma diretoria. Colegiado nunca conta.

CREATE OR REPLACE FUNCTION _unidade_e_setor(p uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT u.tipo::text IN ('secretaria', 'gabinete', 'diretoria', 'centro', 'departamento', 'coordenacao')
                          OR (u.tipo::text = 'assessoria' AND a.tipo::text = 'secretaria')
                     FROM unidades_organizacionais u LEFT JOIN unidades_organizacionais a ON a.id = u.pai_id WHERE u.id = p), false)
$$;

CREATE OR REPLACE FUNCTION _tarefa_setor(p_unidade uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE s AS (
    SELECT id, pai_id, 0 AS n FROM unidades_organizacionais WHERE id = p_unidade
    UNION ALL SELECT u.id, u.pai_id, s.n + 1 FROM unidades_organizacionais u JOIN s ON u.id = s.pai_id WHERE s.n < 20)
  SELECT id FROM s WHERE _unidade_e_setor(id) ORDER BY n LIMIT 1
$$;

CREATE OR REPLACE FUNCTION _tarefa_chefias(p uuid) RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(DISTINCT c.unidade_org_id), '{}') FROM cargos c
   WHERE c.ativo AND (
     EXISTS (SELECT 1 FROM cargo_ocupacoes o WHERE o.cargo_id = c.id AND o.usuario_id = p AND o.data_inicio <= _tarefa_hoje() AND (o.data_fim IS NULL OR o.data_fim >= _tarefa_hoje()))
     OR EXISTS (SELECT 1 FROM delegacoes_temporarias d WHERE d.cargo_id = c.id AND d.delegado_id = p AND d.ativa AND d.data_inicio <= _tarefa_hoje() AND (d.data_fim IS NULL OR d.data_fim >= _tarefa_hoje())))
     AND _unidade_e_setor(c.unidade_org_id)
$$;

CREATE OR REPLACE FUNCTION _comunicado_setores(p uuid) RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN _comunicado_super(p) THEN ARRAY(SELECT id FROM unidades_organizacionais WHERE _unidade_e_setor(id)) ELSE _tarefa_alcance(p) END
$$;

CREATE OR REPLACE FUNCTION _pulso_setores() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT jsonb_agg(jsonb_build_object('chave', sigla, 'nome', nome) ORDER BY sigla)
                     FROM unidades_organizacionais WHERE ativo AND _unidade_e_setor(id)), '[]'::jsonb)
    || '[{"chave":"_brigadas","nome":"Brigadas"},{"chave":"_monitores","nome":"Monitores do Biomonitor"},{"chave":"_outro","nome":"Outro setor ou prefiro não dizer"}]'::jsonb
$$;

-- ── Siglas e nomes anteriores ───────────────────────────────────────
-- Setor que muda de nome é o MESMO registro (chefia, lotação e histórico ficam). O nome antigo continua valendo para achar o setor na tela e
-- para a lista de presença entender quem escreveu "DEBIO".
ALTER TABLE unidades_organizacionais ADD COLUMN IF NOT EXISTS anteriores text[] NOT NULL DEFAULT '{}';
COMMENT ON COLUMN unidades_organizacionais.anteriores IS 'Siglas e nomes que o setor já teve. Preenchida sozinha quando a sigla ou o nome muda.';

-- SECURITY DEFINER: _presenca_chave é interna, e quem renomeia é o Super Admin pela tela
CREATE OR REPLACE FUNCTION trg_unidade_guarda_nome() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- acento e maiúscula não contam como outro nome; o que voltou a ser o nome de hoje sai da lista
  NEW.anteriores := coalesce((SELECT array_agg(x ORDER BY o) FROM (
    SELECT DISTINCT ON (_presenca_chave(x)) x, o FROM unnest(OLD.anteriores || ARRAY[OLD.sigla::text, OLD.nome]) WITH ORDINALITY z(x, o)
     WHERE _presenca_chave(x) NOT IN (_presenca_chave(NEW.sigla::text), _presenca_chave(NEW.nome)) ORDER BY _presenca_chave(x), o) y), '{}');
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER trg_unid_guarda_nome BEFORE UPDATE OF sigla, nome ON unidades_organizacionais FOR EACH ROW EXECUTE FUNCTION trg_unidade_guarda_nome();

CREATE OR REPLACE FUNCTION _presenca_lotacao(p text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH k(chave, o) AS (VALUES (_presenca_lotacao_chave(p), 1), (_presenca_lotacao_chave(split_part(p, ',', 1)), 2)),
  -- 'ac' é o que sobra de "SEMA-AC" depois da chave
  so(chave) AS (SELECT unnest(ARRAY['sema', 'ac', 'secretaria de estado do meio ambiente', 'secretaria de estado do meio ambiente do acre', 'secretaria de estado de meio ambiente', 'secretaria do meio ambiente', 'secretaria de meio ambiente'])),
  -- conselheiro que escreve "CEMAF" vem de fora: colegiado não é lotação
  un AS (SELECT * FROM unidades_organizacionais WHERE tipo::text <> 'colegiado'),
  nomes AS (SELECT id, ativo, _presenca_lotacao_chave(sigla::text) AS chave, 0 AS velho FROM un
            UNION ALL SELECT id, ativo, _presenca_lotacao_chave(nome), 0 FROM un WHERE _presenca_lotacao_chave(nome) NOT IN (SELECT chave FROM so)
            UNION ALL SELECT un.id, un.ativo, _presenca_lotacao_chave(a), 1 FROM un, unnest(un.anteriores) a WHERE _presenca_lotacao_chave(a) NOT IN (SELECT chave FROM so))
  -- nome de hoje vale mais que nome antigo
  SELECT coalesce((SELECT s.sigla FROM k JOIN nomes n USING (chave) JOIN unidades_organizacionais s ON s.id = _tarefa_setor(n.id) ORDER BY k.o, n.velho, n.ativo DESC LIMIT 1),
    (SELECT 'SEMA' FROM k WHERE chave IN (SELECT chave FROM so) LIMIT 1))
$$;

REVOKE ALL ON FUNCTION _unidade_e_setor(uuid), trg_unidade_guarda_nome() FROM PUBLIC, anon, authenticated;
