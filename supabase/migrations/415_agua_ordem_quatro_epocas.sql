-- 415 — Água: a ordem da campanha passa a ter quatro valores, um por época do ano.
-- Sozinha porque valor novo de enum só pode ser usado depois de confirmado (a 416 usa).
ALTER TYPE ordem_campanha_agua ADD VALUE IF NOT EXISTS 'terceira';
ALTER TYPE ordem_campanha_agua ADD VALUE IF NOT EXISTS 'quarta';
