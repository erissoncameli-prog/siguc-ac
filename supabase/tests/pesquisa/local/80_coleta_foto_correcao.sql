-- Foto na coleta e correção de coleta guardada (453).
CREATE FUNCTION sobe(cam text, mime text DEFAULT 'image/jpeg') RETURNS void LANGUAGE plpgsql AS $$ DECLARE r text := current_setting('role'); BEGIN
  PERFORM set_config('role', 'postgres', false); INSERT INTO storage.objects VALUES ('pesquisa-documentos', cam, jsonb_build_object('size', 1000, 'mimetype', mime)); PERFORM set_config('role', r, false); END $$;
CREATE FUNCTION ft(p uuid, u uuid, k text) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('uuid', u, 'sha256', sh(k), 'caminho', p || '/foto-coleta_' || u || '_' || left(sh(k), 16) || '.jpg') $$;
DO $$
DECLARE p uuid; d uuid; c uuid; u uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); c1 uuid := gen_random_uuid(); c2 uuid := gen_random_uuid(); c3 uuid := gen_random_uuid(); col jsonb; k jsonb; f jsonb; i int;
BEGIN
  PERFORM eu(1); p := (pesq_submeter(jsonb_build_object('titulo', 'Sapos da várzea', 'resumo', repeat('resumo do projeto ', 5), 'tipo', 'fauna', 'uc_id', '00000000-0000-0000-0001-000000000001', 'inicio', current_date + 60, 'fim', current_date + 200, 'coleta', true))->>'id')::uuid;
  PERFORM set_config('role', 'postgres', false);
  UPDATE pesquisas SET etapa = 'termos', validade_autorizada = current_date + 300, pesquisador_nome = 'Pessoa Um', resultado = 'autorizada', sisbio_numero = '1-1' WHERE id = p;
  PERFORM eu(1); d := manda(p, 'termo_compromisso'); PERFORM eu(3); PERFORM pesq_documento_avaliar(d, true, null, sh('termo_compromissoa')); PERFORM pesq_emitir(p);

  -- foto: só entra na própria coleta, uma vez, até 5
  PERFORM eu(1);
  col := jsonb_build_object('uuid', u, 'pesquisa_id', p, 'material', 'animal', 'nome_comum', 'Sapo', 'coletor', 'Pessoa Um', 'coletado_em', now() + interval '1 second', 'lat', -9.9, 'lng', -67.8, 'precisao', 6, 'quantidade', 1);
  f := ft(p, u, 'f1');
  PERFORM recusa(format('SELECT pesq_coleta_foto(%L)', f), 'não foi encontrada');
  c := pesq_coleta_salvar(col);
  PERFORM recusa(format('SELECT pesq_coleta_foto(%L)', f), 'não chegou ao servidor'); PERFORM sobe(f->>'caminho');
  PERFORM recusa(format('SELECT pesq_coleta_foto(%L)', f || jsonb_build_object('sha256', sh('outra'))), 'não pertence');
  PERFORM recusa(format('SELECT pesq_coleta_foto(%L)', f || jsonb_build_object('caminho', p || '/proposta_1.pdf')), 'não pertence');
  PERFORM confere(pesq_coleta_foto(f) = pesq_coleta_foto(f), 'foto não duplica');
  k := pesq_campo(p)->'coletas'->0; PERFORM confere(jsonb_array_length(k->'fotos') = 1 AND k->'fotos'->0->>'caminho' = f->>'caminho' AND k->'correcao' = 'null', 'a coleta traz a foto');
  f := ft(p, u, 'pdf'); PERFORM sobe(f->>'caminho', 'application/pdf'); PERFORM recusa(format('SELECT pesq_coleta_foto(%L)', f), 'não é uma foto');
  FOR i IN 2..5 LOOP f := ft(p, u, 'f' || i); PERFORM sobe(f->>'caminho'); PERFORM pesq_coleta_foto(f); END LOOP;
  f := ft(p, u, 'f6'); PERFORM sobe(f->>'caminho'); PERFORM recusa(format('SELECT pesq_coleta_foto(%L)', f), 'até 5');
  PERFORM eu(10); PERFORM recusa(format('SELECT pesq_coleta_foto(%L)', f), 'pesquisa:');
  PERFORM recusa('SELECT * FROM pesquisa_coleta_fotos', 'permission denied'); PERFORM recusa('SELECT * FROM pesquisa_coleta_correcoes', 'permission denied');

  -- quem abre o arquivo
  f := ft(p, u, 'f1');
  PERFORM eu(8); PERFORM confere(pesquisa_arquivo_pode(f->>'caminho', 'ver'), 'técnico abre a foto comum'); PERFORM confere(NOT pesquisa_arquivo_pode(ft(p, u, 'f6')->>'caminho', 'ver'), 'foto não registrada fica fechada');
  PERFORM eu(9); PERFORM confere(NOT pesquisa_arquivo_pode(f->>'caminho', 'ver'), 'brigadista não abre');
  PERFORM eu(1); PERFORM confere(pesquisa_arquivo_pode(ft(p, u, 'f6')->>'caminho', 'ver') AND pesquisa_arquivo_pode(f->>'caminho', 'enviar'), 'o dono abre e envia');

  -- correção: muda, guarda a versão anterior, reenvio não aplica de novo
  PERFORM pesq_coleta_salvar(col || jsonb_build_object('correcao', c1, 'quantidade', 3, 'lat', -9.5, 'precisao', null, 'fotos_tirar', jsonb_build_array(f->>'caminho')));
  k := pesq_campo(p)->'coletas'->0;
  PERFORM confere((k->>'quantidade')::int = 3 AND (k->>'lat')::numeric = -9.5 AND k->>'precisao_m' IS NULL AND jsonb_array_length(k->'fotos') = 4, 'corrige número, ponto e foto');
  PERFORM confere(k->'correcao'->'campos' = '["quantidade","lat","fotos"]' AND (k->'correcao'->>'vezes')::int = 1 AND NOT k ? 'correcao_id', 'diz o que mudou');
  PERFORM pesq_coleta_salvar(col || jsonb_build_object('correcao', c2, 'quantidade', 4, 'lat', -9.5));
  PERFORM pesq_coleta_salvar(col || jsonb_build_object('correcao', c1, 'quantidade', 3)); PERFORM pesq_coleta_salvar(col);
  PERFORM confere((pesq_campo(p)->'coletas'->0->>'quantidade')::int = 4, 'reenvio atrasado não desfaz a correção mais nova');
  PERFORM set_config('role', 'postgres', false);
  PERFORM confere((SELECT (antes->>'quantidade')::int = 1 AND (antes->>'lat')::numeric = -9.9 AND por::text LIKE '%01' FROM pesquisa_coleta_correcoes WHERE id = c1), 'a versão anterior fica guardada');
  PERFORM confere((SELECT retirada_em IS NOT NULL FROM pesquisa_coleta_fotos WHERE caminho = f->>'caminho'), 'foto tirada não é apagada');
  PERFORM eu(1); PERFORM pesq_coleta_foto(f); PERFORM confere(jsonb_array_length(pesq_campo(p)->'coletas'->0->'fotos') = 5, 'foto tirada pode voltar');
  PERFORM recusa(format('SELECT pesq_coleta_salvar(%L)', col || jsonb_build_object('correcao', gen_random_uuid(), 'nome_comum', '')), 'nome comum');
  PERFORM recusa(format('SELECT pesq_coleta_salvar(%L)', col || jsonb_build_object('correcao', gen_random_uuid(), 'coletado_em', '2020-01-01')), 'data da coleta');
  PERFORM eu(2); PERFORM recusa(format('SELECT pesq_coleta_salvar(%L)', col || jsonb_build_object('correcao', gen_random_uuid(), 'quantidade', 9)), 'só o pesquisador');

  -- não confere: corrige e volta para a conferência. Sem mudar nada, não volta. Confere: trava
  PERFORM pesq_coleta_conferir(c, false, 'A quantidade não bate com o pote');
  PERFORM eu(1); PERFORM pesq_coleta_salvar(col || jsonb_build_object('correcao', gen_random_uuid(), 'quantidade', 4, 'lat', -9.5, 'precisao', 6));
  PERFORM confere((pesq_campo(p)->'coletas'->0->>'conferida')::boolean = false, 'guardar sem mudar nada não limpa a conferência');
  PERFORM pesq_coleta_salvar(col || jsonb_build_object('correcao', c3, 'quantidade', 4, 'lat', -9.5, 'fotos_novas', 1));
  k := pesq_campo(p)->'coletas'->0; PERFORM confere(k->>'conferida' IS NULL AND k->>'conferencia_obs' IS NULL AND k->'correcao'->'campos' = '["fotos"]', 'corrigida volta para a conferência');
  PERFORM set_config('role', 'postgres', false); PERFORM confere((SELECT antes->>'conferencia_obs' LIKE 'A quantidade%' FROM pesquisa_coleta_correcoes WHERE id = c3), 'a observação do gestor fica guardada');
  PERFORM eu(2); PERFORM pesq_coleta_conferir(c, true, null);
  PERFORM eu(1); PERFORM recusa(format('SELECT pesq_coleta_salvar(%L)', col || jsonb_build_object('correcao', gen_random_uuid(), 'quantidade', 9)), 'já conferiu');
  PERFORM recusa(format('SELECT pesq_coleta_retirar(%L, ''repetida'')', c), 'já conferiu');

  -- coleta corrigida no aparelho antes do primeiro envio: entra limpa, sem virar correção
  PERFORM pesq_coleta_salvar(col || jsonb_build_object('uuid', u2, 'correcao', c1, 'ameacada', true)); PERFORM pesq_coleta_salvar(col || jsonb_build_object('uuid', u2, 'correcao', c1, 'ameacada', true, 'fotos_novas', 1));
  k := (SELECT x FROM jsonb_array_elements(pesq_campo(p)->'coletas') x WHERE x->>'uuid_cliente' = u2::text); PERFORM confere(k->'correcao' = 'null', 'sem correção no primeiro envio');
  f := ft(p, u2, 'g1'); PERFORM sobe(f->>'caminho'); PERFORM pesq_coleta_foto(f);
  -- ameaçada: a foto segue a regra do ponto
  PERFORM eu(8); PERFORM confere(NOT pesquisa_arquivo_pode(f->>'caminho', 'ver'), 'foto de ameaçada fechada para quem só vê');
  k := (SELECT x FROM jsonb_array_elements(pesq_campo(p)->'coletas') x WHERE x->>'uuid_cliente' = u2::text); PERFORM confere(k->'fotos' = '[]' AND NOT k ? 'lat', 'nem o caminho da foto aparece');
  PERFORM eu(2); PERFORM confere(pesquisa_arquivo_pode(f->>'caminho', 'ver'), 'o gestor da UC abre');

  -- tirar da lista: pelo código do aparelho, com motivo, e o reenvio não dá erro
  PERFORM recusa(format('SELECT pesq_coleta_retirar(%L, ''repetida'')', u2), 'só o pesquisador');
  PERFORM eu(1); PERFORM recusa(format('SELECT pesq_coleta_retirar(%L, '''')', u2), 'motivo'); PERFORM pesq_coleta_retirar(u2, 'Registrei duas vezes'); PERFORM pesq_coleta_retirar(u2, 'Registrei duas vezes');
  PERFORM confere(jsonb_array_length(pesq_campo(p)->'coletas') = 1, 'saiu da lista'); PERFORM recusa(format('SELECT pesq_coleta_salvar(%L)', col || jsonb_build_object('uuid', u2, 'correcao', gen_random_uuid())), 'tirada da lista');
  PERFORM confere(pesq_coleta_foto(f || jsonb_build_object('sha256', sh('g1'))) IS NULL, 'foto atrasada de coleta tirada não prende a fila');
  PERFORM set_config('role', 'postgres', false);
END $$;
SELECT 'OK: ' || n || ' conferências' FROM t_ok;
