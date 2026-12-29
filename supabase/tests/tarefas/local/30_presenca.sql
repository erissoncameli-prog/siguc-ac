-- Migration 451: lista de presença. Usa as peças do 10 e do 20.
\set ON_ERROR_STOP 1
TRUNCATE notificacoes;
CREATE FUNCTION tok(k text) RETURNS text LANGUAGE sql AS $$ SELECT token FROM presenca_listas WHERE tarefa_id = c(k) $$;
CREATE FUNCTION pres(k text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN d(k)->'presenca'; END $$;
CREATE FUNCTION nomes(k text) RETURNS text LANGUAGE sql AS $$ SELECT string_agg(x->>'nome', ', ') FROM jsonb_array_elements(pres(k)->'lista') x $$;
CREATE FUNCTION assina(k text, mais jsonb) RETURNS void LANGUAGE sql AS $$ SELECT presenca_publica_assinar(tok(k), '{"nome": "Ana Paula", "de_onde": "Comunidade São Francisco"}'::jsonb || mais) $$;

-- ── portas ──
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT relname, relrowsecurity FROM pg_class WHERE relname ~ '^presenca' AND relkind = 'r' LOOP
    PERFORM ok(r.relrowsecurity AND NOT has_table_privilege('anon', r.relname, 'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('authenticated', r.relname, 'SELECT,INSERT,UPDATE,DELETE'), 'tabela fechada: ' || r.relname);
  END LOOP;
  PERFORM ok((SELECT array_agg(proname::text ORDER BY proname) FROM pg_proc WHERE proname ~ '^_?presenca' AND has_function_privilege('anon', oid, 'EXECUTE')) = ARRAY['presenca_publica', 'presenca_publica_assinar'], 'o visitante só executa as duas da página do QR');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname LIKE '\_presenca\_%' AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'peças internas fechadas');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^_?presenca' AND NOT coalesce(array_to_string(proconfig, ',') LIKE '%search_path%', false)), 'search_path fixo em todas');
  PERFORM ok((SELECT string_agg(attname, ',' ORDER BY attnum) FROM pg_attribute WHERE attrelid = 'presenca_perfis'::regclass AND attnum > 0) = 'id,tarefa_id,sexo,raca,idade', 'o perfil não tem nome, hora nem ligação com a assinatura');
END $$;

-- ── abre e fecha ──
SELECT eu(3), reuniao('p1', daqui(30), '{4,6}'), ok(NOT EXISTS (SELECT 1 FROM presenca_listas WHERE tarefa_id = c('eu')), 'tarefa comum não tem lista');
SELECT ok(pres('p1')->>'estado' = 'antes' AND (pres('p1')->>'gere')::boolean AND pres('p1')->>'token' = tok('p1'), 'a reunião nasce com a lista; antes da hora, fechada');
SELECT ok(d('eu')->'presenca' = 'null', 'e a ficha da tarefa não a mostra');
SELECT eu(0), ok(presenca_publica('nada')->>'estado' = 'nao_achou', 'QR inventado não acha nada'), ok(presenca_publica(tok('p1')) @> '{"estado": "antes", "titulo": "Reunião p1"}' AND NOT presenca_publica(tok('p1')) ? 'perfil', 'antes da hora, a página só diz quando abre');
SELECT recusa($$SELECT assina('p1', '{}')$$, 'fechada', 'não assina antes');
SELECT eu(3), recusa($$SELECT presenca_incluir(c('p1'), '{"nome": "Ana Paula", "de_onde": "Ufac"}')$$, '15 minutos antes', 'nem quem organiza inclui antes');

-- ── perguntas opcionais ──
SELECT eu(6), recusa($$SELECT presenca_perguntas(c('p1'), true, true)$$, 'quem organiza', 'participante não muda as perguntas'), ok(pres('p1')->'token' = 'null' AND NOT (pres('p1')->>'gere')::boolean, 'nem recebe o QR');
SELECT eu(3), presenca_perguntas(c('p1'), true, true), passou('p1', 0.2), ok(pres('p1')->>'estado' = 'aberta', '12 minutos antes, aberta');
SELECT eu(0), ok(presenca_publica(tok('p1')) @> '{"estado": "aberta", "perfil": true, "imagem": true, "termo": {"versao": 1}}', 'a página recebe o que perguntar');
SELECT recusa($$SELECT assina('p1', '{}')$$, 'uso da sua imagem', 'autorização é escolha explícita'),
  recusa($$SELECT assina('p1', '{"imagem": true, "termo": 9}')$$, 'termo de uso de imagem mudou', 'com o termo que a pessoa leu'),
  recusa($$SELECT assina('p1', '{"imagem": true, "termo": 1, "sexo": "mulher"}')$$, 'Prefiro não dizer', 'perfil completo, ou "prefiro não dizer"'),
  recusa($$SELECT assina('p1', '{"nome": "Ana"}')$$, 'nome e o sobrenome', 'só o primeiro nome não vale'),
  recusa($$SELECT assina('p1', '{"de_onde": ""}')$$, 'de onde a pessoa é', 'precisa dizer de onde é');
CREATE FUNCTION tudo(sexo text) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('imagem', true, 'termo', 1, 'sexo', sexo, 'raca', 'parda', 'idade', '30_44') $$;
SELECT assina('p1', tudo('mulher') || '{"contato": "68 99999-0000"}'), recusa($$SELECT assina('p1', tudo('mulher') || '{"nome": "ANA  PÁULA"}')$$, 'Já há uma presença', 'a mesma pessoa não assina duas vezes, com ou sem acento');
SELECT assina('p1', tudo('homem') || '{"nome": "gilda ROCHA", "imagem": false}');
SELECT ok((SELECT usuario_id = p(4) FROM presenca_assinaturas WHERE chave = 'gilda rocha'), 'participante que assina pelo QR é reconhecido');

-- ── com conta ──
SELECT eu(4), recusa($$SELECT presenca_assinar(c('p1'), tudo('mulher'))$$, 'Já há uma presença', 'quem assinou pelo QR não assina de novo na ficha'), ok((pres('p1')->>'assinei')::boolean, 'e a ficha diz que já assinou');
SELECT eu(6), recusa($$SELECT presenca_assinar(c('p1'))$$, 'uso da sua imagem', 'com conta, as mesmas perguntas'), presenca_assinar(c('p1'), tudo('mulher') || '{"nome": "Outra Pessoa", "de_onde": "Lugar"}');
SELECT ok(nomes('p1') = 'Ana Paula, Bia Castro, gilda ROCHA', 'quem tem conta assina com o próprio nome, venha o que vier'), ok((SELECT de_onde FROM presenca_assinaturas WHERE usuario_id = p(6)) = 'DEBIO', 'e com o próprio setor');
SELECT ok(pres('p1')->'lista'->0 ? 'de_onde' AND NOT pres('p1')->'lista'->0 ? 'contato' AND pres('p1')->'totais' = 'null', 'participante vê os nomes, não o contato nem o perfil');
SELECT eu(2), recusa($$SELECT presenca_assinar(c('p1'), tudo('homem'))$$, 'não está na lista', 'a chefia que não foi não assina');
SELECT eu(3), ok(pres('p1')->'lista'->0->>'contato' = '68 99999-0000' AND pres('p1')->'lista'->2->>'imagem' = 'nao', 'quem organiza vê contato e autorização');
SELECT ok(pres('p1')->'totais' = '{"n": 3}', 'com 3 respostas, o perfil não aparece');
SELECT recusa($$SELECT presenca_perguntas(c('p1'), false, false)$$, 'já assinou', 'as perguntas não mudam depois da primeira assinatura');
SELECT presenca_incluir(c('p1'), '{"nome": "Seu Raimundo Nonato", "de_onde": "Ramal do Aquiri"}');
SELECT ok(pres('p1')->'lista'->3 @> '{"nome": "Seu Raimundo Nonato", "origem": "manual", "convidado": false, "imagem": null}' AND pres('p1')->'totais' = '{"n": 3}', 'quem está sem celular entra pelo nome, sem perfil e sem autorização');
SELECT ok(pres('p1')->'faltaram' = '["Tiago Melo"]', 'quem foi chamado e não assinou'), ok(presenca_contagem(c('p1')) = 4, 'contagem do QR');
SELECT eu(6), ok(presenca_contagem(c('p1')) IS NULL, 'a contagem é de quem organiza');
SELECT eu(0), assina('p1', tudo('mulher') || '{"nome": "Rosa Lima"}'), assina('p1', tudo('outro') || '{"nome": "Lia Moura", "raca": "indigena"}');
SELECT eu(3), ok(pres('p1')->'totais' @> '{"n": 5, "sexo": {"mulher": 3, "homem": 1, "outro": 1}, "raca": {"parda": 4, "indigena": 1}, "idade": {"30_44": 5}}', 'com 5, os totais');

-- ── corrigir, encerrar, reabrir, baixar ──
SELECT recusa($$SELECT presenca_corrigir((SELECT id FROM presenca_assinaturas WHERE chave = 'rosa lima'), 'tirar', '')$$, 'motivo', 'tirar nome pede o motivo');
SELECT presenca_corrigir((SELECT id FROM presenca_assinaturas WHERE chave = 'rosa lima'), 'tirar', 'Assinou na reunião errada');
SELECT ok(nomes('p1') NOT LIKE '%Rosa%' AND d('p1')->'historico'->0->>'texto' = 'tirou "Rosa Lima" da lista de presença' AND EXISTS (SELECT 1 FROM presenca_assinaturas WHERE chave = 'rosa lima' AND NOT ativo), 'sai da lista, fica no histórico, nada é apagado');
SELECT presenca_corrigir((SELECT id FROM presenca_assinaturas WHERE chave = 'ana paula'), 'imagem', 'Pediu por telefone'), recusa($$SELECT presenca_corrigir((SELECT id FROM presenca_assinaturas WHERE chave = 'gilda rocha'), 'imagem', 'Pediu por telefone')$$, 'Não há autorização', 'só se retira o que foi dado');
SELECT ok(pres('p1')->'lista'->0->>'imagem' = 'retirada', 'autorização retirada');
SELECT presenca_lista(c('p1'), 'encerrar'), ok(pres('p1')->>'estado' = 'encerrada', 'encerrar'), eu(0), recusa($$SELECT assina('p1', tudo('homem') || '{"nome": "Beto Silva"}')$$, 'fechada', 'encerrada não recebe');
SELECT eu(3), presenca_lista(c('p1'), 'reabrir'), ok(pres('p1')->>'estado' = 'aberta', 'reabrir por 2 horas');
SELECT passou('p1', -5), ok(pres('p1')->>'estado' = 'aberta', 'reaberta vale mesmo depois do fim'), presenca_lista(c('p1'), 'encerrar');
SELECT eu(6), recusa($$SELECT presenca_exportar(c('p1'), 'pdf')$$, 'quem organiza', 'participante não baixa'), eu(3);
SELECT ok(presenca_exportar(c('p1'), 'pdf')->>'exportado_por' = 'Tiago Melo', 'quem organiza baixa');
SELECT ok(d('p1')->'historico'->0->>'texto' = 'baixou a lista de presença em PDF', 'e fica no histórico');
SELECT tarefa_situacao(c('p1'), 'concluir', 'Fechamos o calendário.'), presenca_incluir(c('p1'), '{"nome": "Dona Maria Alves", "de_onde": "Ramal"}'), ok(nomes('p1') LIKE '%Dona Maria%', 'a lista de papel pode ser passada a limpo depois');
SELECT reuniao('p2', daqui(0.1), '{4}'), eu(0), assina('p2', '{}'), eu(3), ok(jsonb_array_length(pres('p2')->'lista') = 1 AND pres('p2')->'termo' = 'null', 'sem as perguntas opcionais, bastam nome e de onde é');
SELECT tarefa_situacao(c('p2'), 'cancelar', 'Choveu muito'), recusa($$SELECT presenca_lista(c('p2'), 'reabrir')$$, 'cancelada', 'reunião cancelada não reabre a lista'), eu(0), recusa($$SELECT assina('p2', '{"nome": "Beto Silva"}')$$, 'fechada', 'nem recebe assinatura');
SELECT 'TUDO CERTO';
