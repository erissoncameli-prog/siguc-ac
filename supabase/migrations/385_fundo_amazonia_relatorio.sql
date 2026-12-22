-- 385 — Fundo Amazônia: relatório técnico emitido pelo sistema
--
-- O relatório (Word, ABNT) é montado na hora da emissão: os números saem de
-- fa_dados(); o que é análise fica em blocos de texto com a data em que foram
-- revisados; as fotos ficam em bucket privado.
--
-- REPOSITÓRIO PÚBLICO: texto, legenda e foto reais nunca entram aqui — vão
-- pela tela ou por carga direta no banco.

-- Encaminhamento é um prazo com dono: mesma tabela, outro tipo.
ALTER TABLE fa_prazos ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'prazo'
  CHECK (tipo IN ('prazo', 'encaminhamento'));

CREATE TABLE IF NOT EXISTS fa_relatorio_textos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  secao         text NOT NULL CHECK (secao IN ('introducao', 'fontes', 'projeto', 'execucao', 'liberacao', 'prazos',
                  'produto', 'contratacoes', 'atencao', 'conclusao', 'conferir', 'referencias', 'siglas')),
  produto       text REFERENCES fa_produtos(codigo),
  titulo        text,                       -- NULL em 'produto' = abertura do capítulo
  texto         text NOT NULL DEFAULT '',   -- linha em branco = parágrafo; "- " = alínea
  ordem         int  NOT NULL DEFAULT 0,
  posicao       date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Rio_Branco')::date,   -- a que data o texto se refere
  ativo         boolean NOT NULL DEFAULT true,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CHECK ((secao = 'produto') = (produto IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_fa_relatorio_secao ON fa_relatorio_textos (secao) WHERE secao <> 'produto';

CREATE TABLE IF NOT EXISTS fa_evidencias (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  texto_id      uuid NOT NULL REFERENCES fa_relatorio_textos(id),   -- subseção em que a figura entra
  legenda       text NOT NULL,
  fonte         text NOT NULL,
  ordem         int  NOT NULL DEFAULT 0,
  -- [{ "arquivo": "nome.jpg", "url": null | endereço no Storage }] — url nula = foto ainda não enviada
  fotos         jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(fotos) = 'array' AND jsonb_array_length(fotos) <= 4),
  ativo         boolean NOT NULL DEFAULT true,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fa_evidencias_texto ON fa_evidencias (texto_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['fa_relatorio_textos', 'fa_evidencias'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM anon', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO authenticated USING (pode_ver(''fundo-amazonia''))', t || '_ver', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR INSERT TO authenticated WITH CHECK (pode_editar(''fundo-amazonia''))', t || '_ins', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR UPDATE TO authenticated USING (pode_editar(''fundo-amazonia'')) WITH CHECK (pode_editar(''fundo-amazonia''))', t || '_upd', t);
    EXECUTE format('CREATE OR REPLACE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_atualizado_em()', 'trg_' || t || '_touch', t);
    EXECUTE format('CREATE OR REPLACE TRIGGER %I AFTER INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar(''id'')', 'trg_trilha_' || t, t);
  END LOOP;
END $$;

-- ── Fotos: bucket privado. Quem edita pode apagar o arquivo (pessoa que
-- pede para sair da foto precisa sair de verdade). ──────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('fa-evidencias', 'fa-evidencias', false, 5242880, ARRAY['image/jpeg', 'image/png'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY fa_evidencias_obj_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'fa-evidencias' AND public.pode_ver('fundo-amazonia'));
CREATE POLICY fa_evidencias_obj_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'fa-evidencias' AND public.pode_editar('fundo-amazonia'));
CREATE POLICY fa_evidencias_obj_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'fa-evidencias' AND public.pode_editar('fundo-amazonia'));

-- ── fa_dados(): mesmo corpo da 384 + textos e evidencias ────
CREATE OR REPLACE FUNCTION fa_dados()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(pode_ver('fundo-amazonia'), false) THEN
    RAISE EXCEPTION 'fundo-amazonia: sem acesso' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'pode_editar', coalesce(pode_editar('fundo-amazonia'), false),
    'produtos',    (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.ordem), '[]') FROM fa_produtos p),
    'itens',       (SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.ordem), '[]') FROM fa_itens i),
    'processos',   (SELECT coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object('historico',
                      (SELECT coalesce(jsonb_agg(jsonb_build_object('etapa', h.etapa, 'com_quem', h.com_quem, 'desde', h.desde) ORDER BY h.id), '[]')
                         FROM fa_processos_historico h WHERE h.processo_id = x.id)) ORDER BY x.desde), '[]') FROM fa_processos x),
    'empenhos',    (SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.empenho), '[]') FROM fa_empenhos e),
    'pagamentos',  (SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY g.data DESC, g.nota DESC), '[]') FROM fa_pagamentos g),
    'importacoes', (SELECT coalesce(jsonb_agg(to_jsonb(m) - 'usuario_id' ORDER BY m.criado_em DESC), '[]') FROM fa_importacoes m),
    'prazos',      (SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY z.data, z.criado_em, z.titulo), '[]') FROM fa_prazos z),
    'textos',      (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.produto, t.ordem, t.criado_em), '[]') FROM fa_relatorio_textos t WHERE t.ativo),
    'evidencias',  (SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.ordem, v.criado_em), '[]') FROM fa_evidencias v
                      JOIN fa_relatorio_textos t ON t.id = v.texto_id AND t.ativo WHERE v.ativo)
  );
END $$;
REVOKE ALL ON FUNCTION fa_dados() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fa_dados() TO authenticated;

-- ── ROPA ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, origem, origem_detalhe, tabelas, base_legal, base_legal_detalhe,
  finalidade, categorias_dados, categorias_titulares, compartilhamento, retencao_criterio, dado_sensivel, dado_de_menor,
  alto_risco, transferencia_internacional, observacoes, ativo)
SELECT 'TRAT-024', 'Fotos de evidência do Fundo Amazônia', 'nucleo', 'coleta_direta',
  'Fotos das entregas enviadas pela equipe do projeto na aba Relatório.',
  ARRAY['fa_evidencias', 'fa_relatorio_textos'],
  'politica_publica', 'Art. 7º, III — execução de política pública ambiental e prestação de contas do projeto.',
  'Comprovar as entregas do projeto no relatório técnico.',
  ARRAY['imagem de pessoas em atividade', 'legenda com local e data'],
  ARRAY['servidores e equipe contratada', 'participantes de reuniões, conselhos e visitas'],
  'SEPLAN e BNDES, pelo relatório técnico do projeto.',
  'Prazo de guarda da prestação de contas do projeto; a foto é apagada antes disso a pedido do titular.',
  false, false, false, false,
  'Migration 385. Bucket privado fa-evidencias, leitura por URL assinada.', true
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-024');
