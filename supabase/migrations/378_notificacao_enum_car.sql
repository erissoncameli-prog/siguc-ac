-- 378_notificacao_enum_car.sql
-- Tipo de notificação próprio para o aviso diário de CAR novo na UC
-- (Fase 3 de docs/car/plano-alerta-car-novo.md). Migration separada:
-- valor novo de enum só pode ser usado depois de commitado (lição da 217/226/229).
ALTER TYPE public.tipo_notificacao ADD VALUE IF NOT EXISTS 'car';
