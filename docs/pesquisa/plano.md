# Pesquisa nas UCs: plano

Aprovado pelo dono em 25/12/2026. Caminho escolhido: refazer o fluxo pela norma, dentro do próprio SIGUC.

## Decisões
1. **Quem autoriza é a Diretoria Técnica** (art. 3º da IN); o Secretário é informado. Muda só com outro ato.
2. O trabalho é no SIGUC; o **dossiê final vai ao SEI**.
3. Público: título, UC, instituição, situação e resumo. Relatório só com liberação do pesquisador. Espécie ameaçada nunca com o ponto exato.
4. **Um app para pesquisador e gestor**, com piloto em uma UC.

## Norma: IN SEMAPI nº 1/2021
Lida numa versão em Word com marcas de revisão. **Conferir com o DOE nº 13.117 antes da Fase 1.**
- Dois pareceres no mínimo: UC e Biodiversidade (art. 3º).
- Documentos: ofício, formulário, projeto, SISBIO, seguro de vida, comitê de ética, uso de imagem (art. 6º).
- Prazos: pedido 60 dias antes; análise 30; pedir complemento 15; analisar o complemento 15; manifestação após negativa 15;
  parecer definitivo 15 (art. 7º).
- Mudança de equipe avisada antes da próxima ida (art. 8º). Termo de Compromisso de todos e da instituição (art. 11), credencial
  individual (art. 12), Termo de Riscos (art. 13).
- Ida a campo avisada 5 dias úteis antes; com alojamento, 15 dias (art. 14).
- Relatório de coleta em 30 dias (art. 17), declaração da coleção (art. 18), relatório final em 60 dias (Anexo 2).

## Fases
| Fase | Entrega | Situação em 25/12/2026 |
|---|---|---|
| 0 | Acesso, envio de documentos e login corrigidos | No ar. E-mail depende da `RESEND_API_KEY` |
| 1 e 2 | Fluxo pela norma, dois pareceres, manifestação, "é a sua vez"; documentos com versão, SHA-256 e dossiê para o SEI | No ar (399 a 401b) |
| 3 | Termos preenchidos, credencial com QR, mudança de equipe, ida a campo | No ar (402, 403) |
| 4 | App `pages/pesquisa-campo.html`: credencial, entrada e saída, coleta e conferência pelo gestor, sem sinal | No ar (403) |
| 5 | Consulta pública com os 198 estudos, relatório liberado pelo pesquisador, pacote Darwin Core para o SiBBr | No ar (404, 404b) |

**Publicado em 25/12/2026**, nesta ordem: 401b, 402, 403, 404, 404b e 405; telas e Edge Functions; por último a 401. No banco a 403 entrou em duas partes (`403_pesquisa_campo_parte1` e `_parte2`), com o mesmo conteúdo do arquivo.

**Foto na coleta e correção (29/12/2026, migrations 453 e 454)**: até 5 fotos por coleta, lista de coletas no app, corrigir e excluir até a SEMA conferir. A mesa mostra as fotos e
o que foi corrigido; o portal avisa a coleta que não confere. No ar, com as duas migrations aplicadas.

## App que se adapta à pesquisa (aprovado pelo dono em 29/12/2026)

- **Ficha é dado, não tela**: cadastro com versão, lido pelo motor que já existe (`js/socio-regras.js`, `js/socio-form.js`). Duas partes: lugar ou sessão (esforço) e registro.
- **Padrões lidos na fonte**: `tdwg/camtrap-dp` (MIT) e a extensão Humboldt, `tdwg/hc` (CC BY 4.0). Nenhuma biblioteca de formulário nova. Fichas de parcela, trilha e água ainda precisam
  ser conferidas pelo DEBIO com os protocolos do Monitora (ICMBio) e do PPBio.

- **Lista para o DEBIO** (29/12/2026): documento "Fichas de campo do app de pesquisa: lista para o DEBIO marcar", com campos sugeridos, sete perguntas e o lugar de assinar. Fontes lidas: ficha
  "Mapeamento Estrutura de Vegetação" do PPBio (abril de 2014) e manual da RAINFOR (parcela); roteiro do ICMBio de 2014 (trilha); formulários 1 a 3 do ICMBio, protocolo TEAM e Camtrap DP (armadilha).

**Decisões do dono**
1. A equipe entra com **conta própria**, ligada à pesquisa pelo código que o responsável mostra e pelo CPF que está no pedido.
2. A equipe **vê os registros dos colegas**, só daquela pesquisa. Cada um corrige o que fez; o responsável corrige tudo.
3. No app, **conferir credencial é só do gestor da UC e de quem analisa o pedido**. O resto do DEUC acompanha pelo computador.
4. O dado de observação fica com o pesquisador até o relatório: a SEMA vê a quantidade e a área.
5. Entrevista sem nome: só um código, sem CPF, foto nem ponto da casa.

| Etapa | Entrega | Situação |
|---|---|---|
| 1 | Cada um vê o que é seu, em todas as etapas, com de quem é a vez e o prazo; entrada da equipe; conferência em aba própria | No ar desde 29/12/2026 (455, 456, app 1.2.0) |
| 2 | Fichas de parcela, trilha e armadilha fotográfica | Lista de campos pronta para o DEBIO marcar (29/12/2026). Espera a resposta dele e um "sim" |
| 3 | Água, entrevistas, captura e ajuste das fichas na mesa | Depois da 2 |
| 4 | Espécies e relatório | Depois da 3 |

## Acesso aos estudos publicados

Regra aprovada pelo dono em 26/12/2026 (o Jurídico ainda valida o texto; o DEBIO confirma cada estudo):

1. Licença aberta, documento da SEMA ou autorização do autor: ler e baixar no próprio site (etapa 2).
2. Aberto em outro site: "Ler na fonte" (etapa 1, feita).
3. Restrito ou não localizado: referência completa e pedido ao autor ou à SEMA (etapa 1, feita).

Etapa 2 (construída em 26/12/2026, publicação desligada até o aval do Jurídico): leitor de PDF, envio em lote com sugestão de qual estudo é
cada arquivo, bucket fechado, entrega só do que foi confirmado. 37 estudos têm licença Creative Commons declarada pela fonte: começar por eles.
Complemento (26/12/2026, migration 420): capas, filtros com e sem PDF e 133 PDFs do Drive guardados no SIGUC: 36 de licença aberta, 1 da SEMA e 96
sem autorização, só para a equipe. Todos esperam o DEBIO; a publicação segue desligada.
Etapa 3 (construída em 26/12/2026, migration 427, envio travado até o Jurídico aprovar o texto): contato do autor, um e-mail por autor com todos os
estudos dele, lembrete em 30 dias e registro da resposta, que já vira o motivo do PDF. A equipe envia pelo e-mail do setor. Resposta por link fica para
depois: depende do envio automático de e-mails.

**Página com o voo (27/12/2026)**: rolar aproxima do Acre visto por satélite até a mata, os bichos e as capas dos estudos, e termina na busca (`js/pesquisas-voo.js`). Cada parada leva a um assunto, uma unidade ou um estudo da mesma lista. Logos do Acre e da SEMA no alto, vindas de Configurações. Substituiu a página com fotos de 26/12 (migration 428, que segue valendo pelos assuntos). Estudo sem PDF liberado tem capa ilustrada pelo assunto (`js/pesquisa-capas.js`).
A separação por assunto foi feita pelas palavras do título; a equipe corrige em Estudos publicados, Editar.

## O que ficou de fora
- Assinatura eletrônica do termo por cada pessoa: a equipe não tem conta. O termo sai preenchido, é assinado (gov.br ou à mão) e enviado.
- O gestor confere a coleta pela mesa, com as fotos; no app ele confere a credencial.
- Envio direto ao SiBBr: o pacote sai pronto, mas a SEMA precisa ter cadastro de publicadora lá.
- Saída piloto (art. 10) e exploração comercial (art. 9º): só a marcação no pedido.

## Repositórios avaliados
Aproveitar: `tus/tus-js-client` (MIT, envio de arquivo grande que retoma), padrão `OCFL/spec` (guarda de versões), `gbif/ipt` (Darwin Core).
Só como ideia: `dbca-wa/science-projects` (todos os direitos reservados), `dbca-wa/wildlifelicensing`, `bcgov/biohubbc`, `keeps/roda`.
Não usar: `docusealco/docuseal` (AGPL) e `getodk/collect` (outro sistema para manter).
