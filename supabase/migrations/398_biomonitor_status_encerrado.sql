-- 398 — Biomonitor: status 'encerrado' do ninho.
-- Ninho cuja temporada terminou SEM registro individual do desfecho (ver
-- 398b). Migration própria: valor novo de enum só pode ser usado depois de
-- commitado.
ALTER TYPE status_ninho ADD VALUE IF NOT EXISTS 'encerrado';
