-- 460 — Estrutura organizacional da SEMA: tipos de setor que o organograma em vigor usa e o sistema não tinha.
-- Fica sozinha: valor novo de enum só pode ser usado depois de gravado. O cadastro está na 462.
ALTER TYPE tipo_unidade_org ADD VALUE IF NOT EXISTS 'gabinete';
ALTER TYPE tipo_unidade_org ADD VALUE IF NOT EXISTS 'centro';
ALTER TYPE tipo_unidade_org ADD VALUE IF NOT EXISTS 'assessoria';
ALTER TYPE tipo_unidade_org ADD VALUE IF NOT EXISTS 'setorial';
ALTER TYPE tipo_unidade_org ADD VALUE IF NOT EXISTS 'colegiado';
