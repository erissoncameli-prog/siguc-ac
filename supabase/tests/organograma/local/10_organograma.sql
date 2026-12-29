-- Pessoas (tarefas/local/05_pessoas.sql): 1 diretora DIMA · 2 chefe DEUC · 3 técnico da DUC · 4 gestor da UC-009 · 5 chefe DEBIO · 6 técnica DEBIO · 7 super admin sem setor
-- 9 conta desativada · 10 sem setor · 11 técnico DAF · 12 substituta da chefia do DEBIO, lotada no DAF
\set ON_ERROR_STOP 1
CREATE FUNCTION ok(c boolean, m text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF c IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', m; END IF; RAISE NOTICE 'ok %', m; END $$;
CREATE FUNCTION p(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
CREATE FUNCTION eu(n int) RETURNS void LANGUAGE sql AS $$ SELECT set_config('t.uid', p(n)::text, false) $$;
CREATE FUNCTION uni(s text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM unidades_organizacionais WHERE sigla = s $$;
CREATE FUNCTION setor(s text) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(organograma_dados()->'setores') x WHERE x->>'sigla' = s $$;
CREATE FUNCTION pessoa(n int) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(organograma_dados()->'pessoas') x WHERE x->>'id' = p(n)::text $$;
CREATE FUNCTION recusa(c text, m text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE c; RAISE EXCEPTION 'FALHOU: passou: %', m; EXCEPTION WHEN OTHERS THEN
  IF SQLERRM LIKE 'FALHOU%' OR SQLERRM NOT LIKE 'organograma: %' THEN RAISE; END IF; RAISE NOTICE 'ok % (%)', m, SQLERRM; END $$;
CREATE FUNCTION salvar(s text, t text, a boolean) RETURNS void LANGUAGE sql AS $$ SELECT organograma_funcao_salvar(uni(s), t, a, (SELECT atualizado_em FROM unidade_funcoes WHERE unidade_id = uni(s))) $$;

-- ── carga ──
SELECT ok((SELECT count(*) FROM unidade_funcoes) = 3, 'os textos entram só nos setores que existem, uma vez'), ok((SELECT count(*) FROM modulos WHERE chave = 'organograma') = 1, 'um módulo só'),
  ok((SELECT finalidade LIKE 'Entrar no sistema. Mostrar%' AND length(finalidade) < 120 AND 'unidade_funcoes' = ANY (tabelas) FROM lgpd_tratamentos WHERE codigo = 'TRAT-001'), 'o registro da LGPD muda uma vez só');

-- ── quem vê ──
SELECT eu(3), ok(jsonb_array_length(organograma_dados()->'setores') = 7, 'técnico vê o organograma inteiro'), ok(NOT (organograma_dados()->>'pode_editar')::boolean AND organograma_dados()->>'sem_setor' IS NULL, 'sem mudar nada');
INSERT INTO usuarios (id, nome_completo, perfil, ativo) VALUES (p(20), 'Bruno Brigadista', 'brigadista', true), (p(21), 'Pilar Pesquisadora', 'pesquisador_externo', true), (p(22), 'Vera Vê', 'visualizador', true);
SELECT eu(20), recusa('SELECT organograma_dados()', 'brigadista não abre'); SELECT eu(21), recusa('SELECT organograma_dados()', 'pesquisador de fora não abre'); SELECT eu(9), recusa('SELECT organograma_dados()', 'conta desativada não abre');
SELECT eu(22), ok(jsonb_array_length(organograma_dados()->'setores') = 7, 'visualizador vê');

-- ── quem aparece ──
SELECT ok((SELECT array_agg(x->>'nome' ORDER BY x->>'nome') FROM jsonb_array_elements(organograma_dados()->'pessoas') x) = ARRAY['Beto Nunes', 'Bia Castro', 'Carlos Lima', 'Davi Alves', 'Diana Prado', 'Gilda Rocha', 'Nilo Sem Acesso', 'Sara Dias', 'Tiago Melo'],
  'aparece quem tem conta ativa e setor: nem a desativada, nem quem está sem setor');
SELECT ok(pessoa(6)->>'cargo' = 'Bióloga' AND pessoa(6)->>'foto' LIKE '%avatares%' AND pessoa(6)->'setores' = jsonb_build_array(uni('DEBIO')), 'com formação, foto e setor'),
  ok(organograma_dados()::text NOT LIKE '%exemplo.invalid%' AND organograma_dados()::text NOT LIKE '%90000%' AND organograma_dados()::text NOT LIKE '%perfil%', 'sem e-mail, telefone nem perfil');
SELECT ok(setor('DEUC')->>'titular' = p(2)::text AND setor('DAF')->>'titular' IS NULL AND NOT (setor('DAF')->>'agrupa')::boolean, 'chefia ocupada e chefia vaga'),
  ok(setor('DEBIO')->>'titular' = p(5)::text AND setor('DEBIO')->>'substituto' = p(12)::text AND setor('DEBIO')->>'ate' IS NOT NULL, 'titular e quem substitui hoje');
UPDATE cargos SET ativo = false WHERE unidade_org_id = uni('SECRETARIA');
SELECT ok((setor('SECRETARIA')->>'agrupa')::boolean, 'caixa sem cargo ativo só agrupa'); UPDATE cargos SET ativo = true;
UPDATE usuarios SET ativo = false WHERE id = p(2); SELECT ok(setor('DEUC')->>'titular' IS NULL, 'chefia com a conta desativada conta como vaga'); UPDATE usuarios SET ativo = true WHERE id = p(2);
SELECT eu(7), ok((organograma_dados()->>'sem_setor')::int = 3 AND (organograma_dados()->>'pode_editar')::boolean, 'o Super Admin sabe quantos estão sem setor');

-- ── rascunho ──
SELECT ok(setor('DIMA')->>'funcao' LIKE 'Conduz%' AND (setor('DIMA')->>'rascunho')::boolean, 'o Super Admin lê o rascunho');
SELECT eu(3), ok(setor('DIMA')->>'funcao' IS NULL AND NOT (setor('DIMA')->>'rascunho')::boolean AND setor('DIMA')->>'versao' IS NULL, 'o técnico não recebe o rascunho, nem sabe que existe'),
  ok(setor('DEUC')->>'funcao' LIKE 'Setor responsável%' AND setor('DEUC')->>'fonte' LIKE 'Relatório%', 'e lê o texto que veio de documento, com a fonte');
SELECT eu(2), ok(setor('DIMA')->>'funcao' IS NULL AND NOT (setor('DIMA')->>'aprova')::boolean, 'quem chefia o departamento não vê o rascunho da diretoria'),
  ok((setor('DEUC')->>'aprova')::boolean AND (setor('DUC')->>'aprova')::boolean AND (setor('UC-009')->>'aprova')::boolean AND NOT (setor('DEBIO')->>'aprova')::boolean, 'e responde pelo dele e pelos de dentro');
SELECT eu(4), ok((setor('UC-009')->>'aprova')::boolean AND NOT (setor('DUC')->>'aprova')::boolean, 'gestor de núcleo responde só pelo núcleo');
SELECT eu(12), ok((setor('DEBIO')->>'aprova')::boolean, 'quem substitui também aprova');

-- ── aprovar e corrigir ──
SELECT eu(3), recusa('SELECT salvar(''DUC'', ''Cuida das unidades de conservação.'', true)', 'quem não chefia não escreve');
SELECT eu(2), recusa('SELECT salvar(''DAF'', ''Cuida das compras da casa.'', true)', 'nem quem chefia outro setor'), recusa('SELECT salvar(''DUC'', ''Cuida das unidades.'', false)', 'chefia não guarda rascunho'), recusa('SELECT salvar(''DUC'', ''curto'', true)', 'texto curto demais');
SELECT salvar('DUC', E'  Apoia os núcleos\n na gestão   das unidades. ', true);
SELECT ok(texto = 'Apoia os núcleos na gestão das unidades.' AND aprovado_por = p(2) AND aprovado_em IS NOT NULL, 'a chefia escreve e aprova; espaço sobrando sai') FROM unidade_funcoes WHERE unidade_id = uni('DUC');
SELECT eu(3), ok(setor('DUC')->>'funcao' = 'Apoia os núcleos na gestão das unidades.', 'e todos passam a ler');
SELECT eu(1), salvar('DIMA', texto, true) FROM unidade_funcoes WHERE unidade_id = uni('DIMA'); SELECT eu(3), ok(setor('DIMA')->>'funcao' LIKE 'Conduz%', 'a diretora aprova o rascunho como está');
SELECT eu(7), salvar('DEUC', 'Cuida das unidades de conservação do Estado.', false);
SELECT ok(fonte IS NULL AND aprovado_em IS NULL, 'texto mudado perde a fonte do documento') FROM unidade_funcoes WHERE unidade_id = uni('DEUC');
SELECT eu(3), ok(setor('DEUC')->>'funcao' IS NULL, 'e volta a ser rascunho, fora da vista dos outros');
SELECT eu(2), recusa(format('SELECT organograma_funcao_salvar(%L, ''Texto lido antes da mudança.'', true, %L)', uni('DEUC'), now() - interval '1 day'), 'quem leu a versão antiga é avisado');
SELECT eu(7), salvar('UC-009', 'Administra a unidade de conservação.', true); SELECT eu(7), salvar('UC-009', 'Administra a unidade de conservação.', true);
SELECT ok(count(*) = 1, 'salvar de novo não duplica') FROM unidade_funcoes WHERE unidade_id = uni('UC-009');
SELECT ok(count(*) FILTER (WHERE operacao = 'UPDATE') >= 3 AND bool_and(chave IS NOT NULL), 'cada mudança vai para a trilha de auditoria') FROM trilha WHERE tabela = 'unidade_funcoes';
UPDATE unidades_organizacionais SET ativo = false WHERE sigla = 'UC-009'; SELECT recusa('SELECT salvar(''UC-009'', ''Texto de setor desativado.'', true)', 'setor desativado não recebe texto'), ok(setor('UC-009') IS NULL, 'nem aparece');

-- ── portas fechadas ──
SELECT ok(NOT has_table_privilege(r, 'unidade_funcoes', 'SELECT, INSERT, UPDATE, DELETE'), r || ' não lê nem escreve a tabela') FROM unnest(ARRAY['anon', 'authenticated']) r;
SELECT ok(NOT has_function_privilege('anon', f, 'EXECUTE'), 'visitante não executa ' || f) FROM unnest(ARRAY['organograma_dados()', 'organograma_funcao_salvar(uuid,text,boolean,timestamptz)', '_org_chefia(uuid)']) f;
SELECT ok(NOT has_function_privilege('authenticated', '_org_chefia(uuid)', 'EXECUTE') AND has_function_privilege('authenticated', 'organograma_dados()', 'EXECUTE'), 'a peça interna fica fechada também para quem tem conta');
SET ROLE authenticated; SELECT eu(3), ok(jsonb_array_length(organograma_dados()->'setores') = 6, 'e a tela funciona com o papel de verdade'); RESET ROLE;
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
