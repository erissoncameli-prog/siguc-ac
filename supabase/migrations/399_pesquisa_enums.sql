-- 399: valores novos para o fluxo da pesquisa pela IN SEMAPI nº 1/2021 (400). Migration própria: valor de enum só pode
-- ser usado depois de gravado. Etapas novas: submetida (conferência) > pareceres > decisao > [manifestacao] > termos >
-- em_campo > relatorios > encerrada. As antigas ficam no enum só pelo histórico.
ALTER TYPE etapa_pesquisa ADD VALUE IF NOT EXISTS 'pareceres';
ALTER TYPE etapa_pesquisa ADD VALUE IF NOT EXISTS 'decisao';
ALTER TYPE etapa_pesquisa ADD VALUE IF NOT EXISTS 'manifestacao';
ALTER TYPE etapa_pesquisa ADD VALUE IF NOT EXISTS 'termos';
ALTER TYPE etapa_pesquisa ADD VALUE IF NOT EXISTS 'relatorios';
ALTER TYPE tipo_documento_pesquisa ADD VALUE IF NOT EXISTS 'oficio';
ALTER TYPE tipo_documento_pesquisa ADD VALUE IF NOT EXISTS 'seguro_vida';
ALTER TYPE tipo_documento_pesquisa ADD VALUE IF NOT EXISTS 'comite_etica';
ALTER TYPE tipo_documento_pesquisa ADD VALUE IF NOT EXISTS 'uso_imagem';
ALTER TYPE tipo_documento_pesquisa ADD VALUE IF NOT EXISTS 'autorizacao_morador';
ALTER TYPE tipo_documento_pesquisa ADD VALUE IF NOT EXISTS 'termo_compromisso';
ALTER TYPE tipo_documento_pesquisa ADD VALUE IF NOT EXISTS 'relatorio_coleta';
ALTER TYPE tipo_documento_pesquisa ADD VALUE IF NOT EXISTS 'declaracao_colecao';
ALTER TYPE tipo_relatorio_pesquisa ADD VALUE IF NOT EXISTS 'coleta';
