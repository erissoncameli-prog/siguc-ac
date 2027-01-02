# Progresso — SIGUC-AC

> Diário de passagem de bastão entre contas do Claude e dispositivos. **Leia ao começar, atualize ao parar.**
> Curto: o mais recente em cima. Regras permanentes ficam no `CLAUDE.md`.

## Estado atual — 02/01/2027

- **Contratos, busca no portal nacional de contratações (02/01, pronta no ramo `claude/funny-edison-qq40j7`, à espera do "sim" do dono)**: pedida pelo dono. Rotina de segunda-feira no GitHub guarda o que a SEMA publicou; quem cuida
  confere em "Portal nacional" e traz. Testada sem gravar: 82 contratos, 24 valendo, 9 com itens; leva uns 15 minutos, porque o portal recusa quem pergunta depressa. Regra no `CLAUDE.md`, decisões em `docs/projetos/plano.md`. **Migration 489 AINDA NÃO aplicada.** Nenhum app de campo muda de versão.
  **Para publicar**: site na `main`, depois a migration, depois rodar a rotina uma vez à mão (Actions › Contratos no portal nacional › grava) e conferir a contagem.
- **Lei da reforma no Quadro de pessoal (no ar em 02/01, com o "sim" do dono)**: a Lei Complementar nº 528/2027 saiu no Diário Oficial nº 14.428. Os valores batem com os do sistema e ficam conferidos; as funções de confiança (FCPE) ficam sem
  valor a partir de 06/01, porque a lei trocou o anexo delas; entra o vínculo "Empregado público". **Migration 488 JÁ aplicada** e conferida, depois do ensaio em transação desfeita. Detalhes em `docs/pessoal/plano.md`. Nenhum app de campo muda de versão.
  **Só o dono pode**: registrar o secretário e o adjunto nomeados e rever a conta de quem saiu, em Estrutura Organizacional e em Usuários.
- **Contratos, etapa 4 e última (no ar em 02/01, com o "sim" do dono)**: bem do Patrimônio que nasce da entrega, contrato de combustível igual ao da Frota, contratos na ficha do projeto, relatório em PDF e Excel. Regra no `CLAUDE.md`,
  decisões em `docs/projetos/plano.md`. **Migration 487 JÁ aplicada** e conferida: as 97 funções iguais às do arquivo pela impressão digital, 19 tabelas fechadas, nada aberto a visitante, e o caminho inteiro numa transação desfeita (22 contas
  abrem; 20 só veem o resumo, sem valor). Nenhum app de campo mudou de versão. **Na Frota**, prorrogar, aumentar e encerrar contrato passou a ser em Contratos.
  **Só o dono pode**: escolher quem cuida dos contratos (hoje só os 2 Super Admins cadastram) e enviar a planilha.
- **Agente dos Primeiros cadastros, etapa 3, a ronda de segunda-feira (na `main` em 02/01, com o "sim" do dono)**: a tarefa "Ronda dos Primeiros cadastros" existe nesta conta (segundas, 6h33 no Acre;
  primeira em 04/01) e segue a seção "Ronda" do agente. **Só o dono pode**: na página da tarefa (claude.ai/code/routines), ligar o repositório e o conector do Supabase. Sem migration; nenhuma tela muda.
- **Agente dos Primeiros cadastros, etapa 2 (no ar em 02/01, com o "sim" do dono)**: três perguntas novas (quem cuida dos contratos, quais contratos estão valendo, quem responde por cada projeto) e quatro antigas acertadas.
  Passos em `docs/roteiro/plano.md`. **Migration 486 JÁ aplicada** e conferida. Nenhum app de campo mudou de versão. **Só o dono pode**: escolher quem cuida dos contratos e quem responde por REM, Progestão e Fundo Clima (o REM vai ter nova
  fase).
- **Contratos, etapa 3 (no ar em 02/01, com o "sim" do dono)**: conferência do mês, problemas, empenho e pagamento (SICAF), termo aditivo com o limite da lei, prorrogação e encerramento com avaliação.
  Regra no `CLAUDE.md`, decisões em `docs/projetos/plano.md`. **Migration 485 JÁ aplicada** e conferida: arquivo igual pela impressão digital, 18 tabelas fechadas, nada aberto a visitante, e o caminho inteiro com contas reais numa transação
  desfeita (22 contas abrem; quem só vê o resumo não recebe mês, problema, pagamento nem termo). Nenhum app de campo mudou de versão.
  **Só o dono pode**: pedir à DAF que confira as cinco regras da lei ("Conferir as regras", na ficha, em "Termos aditivos") e ler um relatório real do SICAF para ver se os valores batem. Próxima: etapa 4, só quando ele pedir.
- **Agente dos Primeiros cadastros, etapa 1 (02/01, na `main` com o "sim" do dono)**: agente que decide o que cada função nova muda no roteiro, lista de decisões, trava que recusa o envio para a `main` sem decisão, e
  pausa da cobrança das chefias. Regra no `CLAUDE.md`; decisões do dono e o que fica para a etapa 2 em `docs/roteiro/agente.md`. **Migration 485 JÁ aplicada** e conferida. Nenhum app de campo muda de versão.
  **Sessão já aberta** precisa baixar a `main` e ser reaberta para ter o agente e a trava. 
- **Contratos, etapa 2 (no ar em 02/01, com o "sim" do dono)**: lista com vigência e saldo, ficha, itens, entregas com foto ou nota, gestor e fiscal, avisos e planilha. Regra no `CLAUDE.md`; decisões em
  `docs/projetos/plano.md`. O contrato de terceirização do Quadro de pessoal é o mesmo registro. Migration 484 aplicada e conferida em produção (o ensaio rodou antes numa transação desfeita). Nenhum app de campo mudou de versão.
  **Só o dono pode**: dizer quem cuida dos contratos (uma ou duas pessoas) e enviar a planilha pela tela.
- **Vídeo de apresentação do Sigabio (02/01, no ramo)**: 4 minutos, 16 cenas, com a voz do dono (decisão dele). Roteiro no documento (aba "Roteiro de 4 minutos"); código e como refazer em `scripts/filme-sigabio/README.md`.
  Voz gravada em 02/01 (2.403 créditos). Três versões: horizontal e vertical de 4 minutos e resumida de 150 segundos, entregues na conversa. Vídeo, voz e telas não ficam no repositório. **Falta o dono** ouvir a pronúncia e dizer o que corrigir.
- **Quadro de pessoal, etapas 1 e 2 (02/01, na `main` com o "sim" do dono)**: uma lista só para quem tem e quem não tem conta, com vínculo, portaria, gratificação, contratos de terceirização, cargos da lei e planilha; o que é fechado só
  aparece para Super Admin, secretário e diretores. Regra no `CLAUDE.md`; as 8 decisões do dono, a pesquisa da reforma e as fontes em `docs/pessoal/plano.md`. **Migration 482 JÁ aplicada** e conferida: as 49 funções iguais às do arquivo,
  as 13 tabelas fechadas, nada aberto a visitante, e o caminho com as 22 contas de mesa numa transação desfeita (2 abrem). Cinco vínculos vieram da antiga lista da Equipe. Nenhum app de campo muda de versão.
  **Só o dono pode**: dizer quem da DIGEP vai cadastrar (hoje nenhuma conta tem lotação lá), enviar a planilha de terceirizados pela tela (ela não foi gravada) e conferir os valores dos cargos quando a lei sair no Diário Oficial (até
  31/12/2026 não tinha saído; as FCPE precisam de confirmação). **Cargos ficam como estão**: toda a gestão será nomeada de novo (dono, 02/01), então não registrar nem cobrar adjunto e diretores agora.
- **Quadro de pessoal, etapa 3 e última (02/01, na `main` com o "sim" do dono)**: aba Relatórios (vínculo, setor, contrato, o que vence), PDF sem nomes, planilha com a relação e quem
  baixou registrado, e avisos no sino do contrato e do prazo que termina. Regra no `CLAUDE.md`; decisões em `docs/pessoal/plano.md`.
  **Migration 483 JÁ aplicada** e conferida: as 4 funções iguais às do arquivo, nada aberto a visitante, e o caminho com as 22 contas de mesa numa transação desfeita (2 abrem; os avisos dos outros módulos não mudaram). Nenhum app de campo muda de versão.
  Os avisos vão para os 2 Super Admins até alguém da DIGEP ser escolhido em Quem cuida.
- **Consultas ao banco aprovadas sozinhas (02/01, pedido do dono)**: só leitura, e o próprio banco recusa gravar. Regra no `CLAUDE.md`. Vale nas sessões que tiverem o `.claude/settings.json` da `main`.
- **Todos os projetos, etapa 1 (02/01, na `main` com o "sim" do dono)**: painel com os cinco projetos, ficha por entregas ou por metas do ano, prazos, equipe, documentos e avisos no
  sino. Regra no `CLAUDE.md`; decisões e etapas em `docs/projetos/plano.md`. **Migration 481 JÁ aplicada** e conferida: as 33 funções iguais às do arquivo, nenhuma aberta a visitante, e o caminho com as contas reais numa transação desfeita
  (22 contas abrem, 2 mudam). REM, Progestão e Fundo Clima entraram só com o nome. Nenhum app de campo muda de versão. Próxima: etapa 2, contratos.
  **Só o dono pode**: dizer quem responde por cada projeto, se o REM ainda vale, em que pé está o Fundo Clima e as metas do Progestão.
- **Primeiros cadastros, etapa 3 e última (31/12, na `main` com o "sim" do dono)**: foto e telefone de cada pessoa, contrato dos monitores, prazos da norma de pesquisa, quem recebe o
  relatório dos rios e o aviso no sino do que vence todo ano (rotina diária `renovacoes-diario`, 05h47 no Acre). **Migration 480 JÁ aplicada** e conferida: as 13 funções iguais às do arquivo, nenhuma
  aberta a visitante, e o caminho com as 22 contas de mesa numa transação desfeita. A lista de e-mails dos rios saiu de Configurações, que era lida sem login (estava vazia). Quadro em `docs/roteiro/plano.md`. Nenhum app de campo muda de versão.
  Seis contratos de monitor terminam em 31/12: a cobrança começa em 01/01, no sino ou em Primeiros cadastros.
  **Fica para depois**: `tests/tela-inicial.test.js` ("as logos ficam soltas") falha desde antes, porque pede duas imagens de `scripts/filme-pesquisa/` que não estão no repositório.
  **Só o dono pode**: cadastrar a `RESEND_API_KEY` (sem ela nenhum e-mail automático sai) e o que está pedido nas etapas 1 e 2, abaixo.
- **Primeiros cadastros, etapa 2 (30/12, na `main` com o "sim" do dono)**: mais 18 passos (Brigadas, Biomonitor, estações, Água, unidades, modelos do IMAC e
  Diagnóstico). **Migration 479 JÁ aplicada** e conferida: as seis funções iguais às do arquivo, nenhuma aberta a visitante, e o caminho com todas as contas de mesa numa transação desfeita. Quadro em `docs/roteiro/plano.md`. Nenhum app de campo muda de versão.
  Achado nos dados: 48 contratos de brigadista venceram em 10/12 e as cinco temporadas acabam em 31/12; em uma brigada, quem chefia está cadastrado em outra, e em outra tem a função Brigadista.
  **Só o dono pode**: pedir ao DEUC que diga quem continua nas brigadas e corrija em Administrar Brigadas as duas chefias trocadas.
- **Linha do Tempo do mapa (30/12, na `main` com o "sim" do dono)**: um cartão só, com as barras de cada ano para desmatamento e focos; ano a ano ou dia a dia. O mapa
  do ano leva todos os focos (eram só os primeiros 1.000) e o desmatamento de 2025 voltou a aparecer (o INPE passou a exigir o período no pedido; vale também para o painel de imagens e o comparador). Entra na legenda e
  na folha impressa. Regra no `CLAUDE.md`. **Migration 478 JÁ aplicada** (o 475 e o 477 são de outra sessão, sobre os satélites) e conferida com a permissão de uma conta comum: os totais batem por ano e dia a dia. Nenhum app de campo muda. **Fica com o visual antigo**: os painéis do Catálogo de áreas, bacias e brigadas.
- **Primeiros cadastros, etapa 1 (30/12, na `main` com o "sim" do dono)**: a tela que pergunta o que falta para usar os módulos, um por vez, e some quando está feito;
  aviso na Visão Geral, item no menu e faixa no alto da Frota, do Patrimônio e dos Chamados. 17 passos: pessoas e setores, Frota, Patrimônio e TI. Regra no `CLAUDE.md`; quadro em `docs/roteiro/plano.md`.
  **Migration 476 JÁ aplicada** (duas partes) e conferida: 12 funções iguais às do arquivo e o caminho com contas reais numa transação desfeita. Nenhum passo gravado como feito ainda. Nenhum app de campo muda de versão.
  Achado: a produção é Postgres 17 e o teste local, 16. Variável `record` esvaziada com `NULL` e lida depois passa no 16 e dá erro no 17: usar variáveis simples, e testar sempre em produção com a transação desfeita.
  **Só o dono pode**: dizer quem chefia o SETLOG e a DITEC e quem cuida do patrimônio. Até lá, os passos desses módulos ficam todos com os dois Super Admins.
- **Deploy das Edge Functions (30/12, na `main` com o "sim" do dono)**: a rotina caía às vezes por limite de pedidos do GitHub; a versão da CLI do Supabase ficou fixa em 3.8.0 (`deploy.yml` diz como atualizar).
- **Chamados de TI, etapa 4 (30/12, na `main` com o "sim" do dono)**: conserto num registro só para a TI e o Patrimônio; aviso de garantia; baixa de computador só depois de a TI confirmar que os dados foram apagados;
  equipamento novo escolhido pela TI, com o termo pronto para o gestor. **Migration 474 JÁ aplicada** (quatro partes). Regra no `CLAUDE.md`; decisões em `docs/chamados/plano.md`. Conferida em produção: 223 funções iguais às testadas e o caminho inteiro com contas reais em transações desfeitas. O cadastro continua vazio e a
  numeração, no começo (TI-0001). Nenhum app de campo muda de versão. As quatro etapas do plano estão no ar.
  **Só o dono pode**: registrar quem chefia a DITEC, dizer quem cuida do Patrimônio (hoje os avisos ao gestor vão só ao Super Admin), confirmar o expediente da TI e trazer um exemplo da planilha do sistema do Estado.
- **Patrimônio, etapa 5, inventário (29/12, na `main` com o "sim" do dono)**: o gestor abre em Controle de bens › Inventários; a comissão confere pelo celular com a câmera (funciona sem sinal),
  responde pelos que faltam e assina com a senha; o que não foi achado vira ocorrência; relatório em PDF e planilha. **Migration 473 JÁ aplicada** (cinco partes; há outra 473, da Frota: são coisas diferentes). Regra no `CLAUDE.md`; quadro em `docs/patrimonio/plano.md`.
  Conferida em produção: 794 peças iguais às testadas e o caminho inteiro com contas reais numa transação desfeita. O cadastro continua vazio e a numeração, no começo (INV-0001). As cinco etapas do plano estão
  no ar. Só o app Pesquisa em campo muda de versão (10), porque usa o mesmo leitor de QR.
  **Só o dono pode**: dizer quem participa da comissão, perguntar à DAF se ela precisa de portaria e testar a câmera num celular de verdade.
- **Alertas e focos no mapa, 3ª etapa (29/12, na `main` com o "sim" do dono)**: painel de Alertas do Catálogo e Resumo refeitos no formato das outras telas. Regra no `CLAUDE.md`. Sem migration e
  sem app de campo. A coleta de focos foi consertada e 2026 recarregado pela outra sessão (item abaixo); aqui só se conferiu: de 10 a 14/09 o Suomi NPP tem 1.562 focos no banco, o mesmo que na NASA.
- **Imagens da NASA e janela Nova camada no mapa (29/12, na `main` com o "sim" do dono)**: foto, focos e temperatura do solo de qualquer dia desde 2000 voltaram a carregar; os anos
  até 2016 da Linha do Tempo usam o mosaico do INPE; o dia conta os focos dele mesmo. Nova camada refeita, com aviso de coluna com dado de pessoa. Regra no `CLAUDE.md`. Sem migration e sem app de campo.
  Conferido por outra sessão com as imagens reais da NASA (30/12): foto, focos e temperatura aparecem. A régua por dia abria sem foto em computador fora da hora do Acre: corrigido, na
  `main` com o "sim" do dono.
  O ambiente da nuvem ganhou acesso a `gibs.earthdata.nasa.gov`, com o "sim" do dono. **Fica com o visual antigo**: a barra da Linha do Tempo e os painéis do Catálogo de áreas, bacias e brigadas.
- **Focos de calor corrigidos (29/12, na `main` com o "sim" do dono)**: a coleta diária perdia a tarde do dia mais antigo, todo dia. A temporada de 2026 mostrava 1.390 focos e teve **19.285** (2025: 14.527).
  2026 foi buscado de novo na NASA desde 1º de janeiro (o que havia antes está em `focos_calor_copia_471`, sem acesso pelo sistema: apagar depois de conferido). O satélite Suomi NPP foi aposentado
  pela NOAA em 02/11/2026; o NOAA-20 entra no lugar dele a partir daí, e os anos publicados não mudam (decisão do dono). Satélite que para agora avisa no sino e em Saúde do Sistema.
  O **Boletim do Tempo** conta só a NASA/FIRMS, todos os satélites (decisão do dono), e diz isso na tela e no PDF. Regra no `CLAUDE.md`. **Migration 471 JÁ aplicada.** Nenhum app de campo muda.
- **Chamados de TI, etapa 3 (29/12, na `main` com o "sim" do dono)**: aba Painel para quem atende, com relatório em PDF e Excel. **Migration 472 JÁ aplicada** (o 471 ficou com os focos de calor, de outra
  sessão) e conferida: as três funções iguais às testadas e o caminho com contas reais numa transação desfeita. A numeração voltou ao começo: o primeiro chamado sai TI-0001. Nenhum app de campo muda de versão.
  As peças de gráfico do Painel de reuniões viraram arquivos comuns (`js/painel-pecas.js`, `js/painel-pdf.js`), sem mudar o que ele mostra. A comparação por quem atendeu ficou, por decisão do dono. Resta a
  etapa 4 (vida do equipamento), com novo "sim": parte dela já existe no Patrimônio (termo, conserto e baixa), rever o que sobra antes de propor.
- **Ajustar a foto de perfil (29/12)**: ao escolher uma foto, abre a janela para arrastar, aproximar e girar até o rosto caber no círculo; "Ajustar posição" muda depois. A foto inteira fica guardada
  junto. Regra no `CLAUDE.md`. Sem migration. No computador e nos 4 apps de campo, na `main` com o "sim" do dono (Brigadas 292,
  Biomonitor 98, Frota 144, Água 67). **Publicado e conferido**: site igual ao repositório e os quatro APKs no ar (Brigadas 1.18.32, Biomonitor 1.1.88, Frota 0.0.51, Água 0.0.42).
  Nada pela metade. Falta ver num celular de verdade. App ainda na versão antiga corta a foto no meio, e foto que já subiu cortada precisa ser escolhida de novo.
  **Só o dono pode**: ajustar a foto do secretário em Usuários (retrato › Ajustar posição; se a cabeça não estiver na foto, pedir outra) e testar a troca de foto em um dos apps.
- **Patrimônio, etapa 4 (29/12, na `main` com o "sim" do dono)**: registrar defeito, acidente, bem que sumiu e furto (em Controle de bens, em Meus bens e nas telas da Frota, do Biomonitor, das
  Brigadas e da Água); mandar para o conserto e receber; pedir a baixa, que outra pessoa da chefia aprova com a senha; termo de baixa em PDF. Regra no `CLAUDE.md`; quadro em `docs/patrimonio/plano.md`.
  **Migration 470 JÁ aplicada** (cinco partes) e conferida: 648 peças iguais às testadas e o caminho inteiro com contas reais numa transação desfeita. Nenhum app de campo muda de versão. O computador com
  baixa também sai da lista da TI. O cadastro continua vazio.
  **Só o dono pode**: perguntar à DAF que ato a baixa exige no Estado (comissão, laudo, processo). Hoje só os dois Super Admins aprovam baixa: se um pede, o outro decide.
- **Chamados de TI, etapa 2 (29/12, na `main` com o "sim" do dono)**: adesivo com QR Code, página para pedir ajuda sem conta e acompanhar por link, leitor de QR na mesa e folha de etiquetas. No mesmo
  pacote: menu Administrativo › Tecnologia da Informação; toda conta da Secretaria pede; só atendem o responsável pela DITEC, o substituto dele e o Super Admin. **Migration 469 JÁ aplicada** e conferida:
  66 funções iguais às testadas, caminho inteiro com contas reais e com visitante sem conta numa transação desfeita. Pesquisa em campo 8 → 9 (só o leitor de QR); nenhum APK.
  **Só o dono pode**: registrar quem chefia a DITEC, com a conta dessa pessoa (hoje ninguém: só o Super Admin atende). Etapas 3 e 4 (painel, vida do equipamento) esperam novo "sim".
- **Organograma em PDF (29/12, etapa 3 e última; na `main` com o "sim" do dono)**: botão "Baixar PDF" no Organograma: A3 com o desenho inteiro, folha de um setor (A4) e caderno com sumário, com ou sem
  fotos. Regra no `CLAUDE.md`. Sem banco e sem app de campo. As três etapas da proposta estão prontas.
  **Só o dono pode**: imprimir um A3 e dizer se a letra está boa na parede.
- **Servidores sem conta no organograma (29/12, etapa 2; na `main` com o "sim" do dono)**: aba nova em Estrutura Organizacional, só para o Super Admin. Cadastro um a um, planilha (Excel ou CSV,
  com prévia e modelo para baixar) e várias fotos de uma vez. Regra no `CLAUDE.md`. Nenhum app de campo muda de versão.
  **Migration 468 JÁ aplicada** e conferida: 11 funções iguais às testadas, caminho inteiro com contas reais numa transação desfeita. O cadastro começa vazio.
  **Só o dono pode**: trazer a planilha da SEMA (nome, função, setor) e as fotos de quem autorizou.
- **Chamados de TI, etapa 1 (29/12, na `main` com o "sim" do dono)**: abrir chamado, fila da TI, fases com hora, prazo no expediente, conversa com foto, aprovação da chefia para
  equipamento novo, cadastro de equipamentos (ligado ao Patrimônio) e importação de planilha. **Migration 466 JÁ aplicada** (seis partes) e conferida
  com contas de verdade numa transação desfeita. **A TI é a DITEC**, confirmado. Nenhum app de campo mudou de versão.
  **Só o dono pode**: dizer o expediente da TI (está 8h–12h e 14h–18h, a conferir) e mandar um exemplo da planilha de bens do Estado.
- **Organograma novo, com fotos e a função de cada setor (29/12, etapa 1; na `main` com o "sim" do dono)**: página "Organograma" no menu Principal, aberta a todos os perfis de mesa, no
  lugar da aba antiga de Estrutura Organizacional. Explorar, Ver tudo e Pessoas; busca; "Funções a aprovar". Regra no `CLAUDE.md`. Nenhum app de campo muda de versão.
  **Migration 465 JÁ aplicada** (`465_organograma_1_estrutura` e `_2_textos`) e conferida: igual à testada, cada perfil com o acesso certo, visitante sem nada, aprovação de verdade numa
  transação desfeita. São 86 textos: 10 de documento, 76 rascunhos.
  **Só o dono pode**: aprovar (ou pedir às chefias) os 76 textos; dizer o setor das 4 contas que não aparecem; pedir as fotos (1 de 22 contas tem).
- **Patrimônio, etapa 3 (29/12, no banco e na `main` com o "sim" do dono)**: veículos da Frota e equipamentos do Biomonitor, das Brigadas e da Água apontam para o bem. Cadastra uma vez, no
  Patrimônio, e o módulo completa o que é dele. Nenhum app de campo muda de versão. Regra no `CLAUDE.md`; quadro em `docs/patrimonio/plano.md`. **Migration 467 JÁ aplicada** e conferida
  (368 peças iguais às testadas, caminho inteiro com contas reais numa transação desfeita). Nos módulos há 1 equipamento sem ficha, do Biomonitor. Os computadores dos Chamados de TI
  (`ti_equipamentos`, de outra sessão) têm ligação própria com o bem e não passam por aqui.
- **CAR no mapa, 2ª etapa (29/12, na `main` com o "sim" do dono)**: Consultar, Gerar relatório, lista das zonas e análise de alerta no
  formato das outras telas; "Configurar" saiu e virou parte do painel do CAR no Catálogo. Regra no `CLAUDE.md`. **Migration 465 JÁ aplicada** (busca sem acento, no banco com o nome `463_car_busca_sem_acento`; a tela antiga segue
  funcionando). Corrigido junto: situação da planilha na consulta, município que trazia os vizinhos, UC inteira pelo retângulo no alerta, INPE fora do ar lido como "nenhum desmatamento".
  `docs/car/textos-para-o-juridico.md` ganhou os textos do alerta. **Fica com o visual antigo**: a janela Nova camada.
- **Patrimônio, etapas 1 e 2 (29/12, no banco e na `main` com o "sim" do dono)**: Controle de bens e Meus bens no menu Administrativo; cadastro pela nota fiscal; bens ligados ao
  Fundo Amazônia e ao ASL; entrega e devolução com senha; etiquetas com QR; relação em PDF e Excel. Regra no `CLAUDE.md`; plano em `docs/patrimonio/plano.md`. Nenhum app de campo muda de versão.
  **Migration 463 JÁ aplicada**, em cinco partes (`463_patrimonio_1_tabelas` a `_5_leitura_arquivos_permissoes`), e conferida: 318 peças iguais às testadas, tabelas fechadas, visitante
  sem nada, e o caminho inteiro com contas reais numa transação desfeita. O cadastro começa vazio; o primeiro bem será o SEMA-000001.
  **Só o dono pode**: indicar os gestores (Estrutura Organizacional › Credenciamentos, Patrimônio, nível editar; hoje só os Super Admins cadastram), dizer de quem são os bens de cada
  projeto e pedir à contabilidade a vida útil das 7 categorias. Etapas 3 a 5 (a 3 já está no ar; conserto e baixa e inventário esperam novo "sim").
- **Organograma da SEMA cadastrado (29/12, banco e telas na `main`, com o "sim" do dono)**: da imagem e, no mesmo dia, da Portaria SEMA nº 287/2026 (Diário Oficial de 29/12), que o dono mandou depois.
  Os 77 itens do art. 2º estão iguais no cadastro. 26 dos 28 setores que existiam foram aproveitados. **Migrations 460 a 464 JÁ aplicadas** e conferidas (acesso de cada pessoa antes e depois).
  Regra no `CLAUDE.md`. Biomonitor 1.1.87 no ar. Mudou de acesso só quem chefia a antiga Divisão de Bioeconomia (sem Biomonitor nem acervo de pesquisas), com o "sim" do dono.
  **Só o dono pode**: dizer quem chefia (58 dos 73 cargos estão vagos) e onde trabalha cada servidor (14 têm lotação); pedir a retificação da portaria, que esqueceu a DIAA no texto; dizer a sigla
  oficial das Ouvidorias (usamos OUV) e da Presidência do SIMAMC (PRES/SIMAMC).
- **Painel do imóvel do CAR no Mapa das UCs refeito (29/12, na `main` com o "sim" do dono)**: três abas, no formato do "Neste ponto"; zona de manejo na mesma moldura.
  Corrigidos no painel e no PDF: focos (o PDF saía sempre com zero), "Dentro da UC: Não" ao carregar por município, busca do cadastro que não terminava, base de autorizações,
  situação, pequena propriedade, falha do INPE que virava "sem desmatamento". Embargos do IBAMA e do IMAC no painel. CPF com parte escondida também no PDF, no mesmo formato do
  CAR na UC. Regra no `CLAUDE.md`. Sem banco e sem app de campo.
  **Só o dono pode**: mandar `docs/car/textos-para-o-juridico.md` ao Jurídico; conferir com a conta dele.
  **Achado, não mudado**: `car_consultar_local` manda o CPF inteiro ao navegador, que o esconde na tela; no CAR na UC quem esconde é o banco.
- **Menu mais curto e uma tela inicial só (29/12, na `main` com o "sim" do dono)**: as sete decisões da proposta, com
  as opções recomendadas. "Tarefas e Reuniões" numa tela, com quatro abas; Visão Geral e Dashboard Executivo numa tela, com a faixa "Para você"; Mapa das UCs e Unidades no grupo DEUC;
  grupo Biomonitor virou "Coordenação de Biodiversidade" (só no menu). Regra no `CLAUDE.md`. Endereços antigos levam às telas novas (`vercel.json`). Sem banco e sem app de campo.
  **Só o dono pode**: o DEUC atualizar a situação das 21 unidades.
- **Frota zerada, sem volta (29/12, FEITO em produção, a pedido do dono)**: saíram veículos, motoristas, contrato 002 e as 6 fontes de recurso de teste (viagens, abastecimentos e manutenção
  já tinham saído em 26/12). As cópias de segurança e as 16 fotos de teste também foram apagadas: não há mais como voltar. As contas de usuário dos motoristas continuam. Ficaram as sugestões
  de peças e o checklist, que são catálogo. **Migrations 459 e 473 JÁ aplicadas** (a 473 apagou as cópias e as funções da limpeza). Nenhum app muda de versão.
  A Edge Function temporária `frota-fotos-teste-temporaria` está desativada (responde 410): pode ser apagada no painel do Supabase.
  **Falta**: cadastrar as fontes, os contratos, os motoristas e os veículos de verdade (sem contrato não se valida abastecimento) e abrir com internet os celulares usados nos testes.
- **Painel de reuniões (29/12, na `main` com o "sim" do dono)**: página "Reuniões" abaixo de Tarefas, com as seis
  decisões aprovadas: o que pede atenção, gráficos por mês, setor, lotação, gênero, cor e idade, o que saiu das reuniões, tabela, PDF e Excel. Sugestões ao digitar a lotação e projeto da
  reunião (ASL Fase 2, Fundo Amazônia). Regra no `CLAUDE.md`; decisões em `docs/tarefas/plano.md`. Nenhum app de campo muda de versão.
  **Migration 458 JÁ aplicada** e conferida (funções iguais às testadas, visitante só com as duas públicas, Super Admin, chefia e técnico numa transação desfeita).
  Testes: `tests/reunioes.test.js` e `supabase/tests/tarefas/local/50_painel.sql`. O painel começa quase vazio: produção tem 1 reunião e 4 assinaturas.
- **Lista de presença no modelo de papel da SEMA (29/12, na `main` com o "sim" do dono)**: as nove colunas do papel no celular, na ficha da reunião, no PDF deitado e no Excel, e a
  lista em branco para imprimir. Cor, idade e gênero ao lado do nome só de quem autorizar o compartilhamento. Decisões em `docs/tarefas/plano.md`; regra no `CLAUDE.md`.
  **Migration 457 JÁ aplicada** e conferida (funções iguais às testadas, tabelas fechadas, caminho inteiro numa transação desfeita). As duas assinaturas antigas continuam valendo, com a
  autorização "Não perguntado". Nenhum app de campo muda de versão. **Falta**: o dono testar com celular de verdade.
  **Só o dono pode**: dizer qual é o endereço certo da SEMA (Configurações diz nº 906, o modelo diz 856) e pedir ao Jurídico que leia o texto da autorização.
- **App de campo do pesquisador: foto na coleta e correção de coleta guardada (29/12, na `main` com o "sim" do dono)**: até 5 fotos por coleta, lista "Ver coletas", corrigir e
  excluir até a SEMA conferir, rascunho se o celular fechar o app. Mesa e portal acompanham. Regra no `CLAUDE.md`. **Migrations 453 e 454 JÁ aplicadas** e conferidas (aviso 2.1 e
  política 1.1 vigentes). Versão: pesquisa 7 (sem APK). Falta: testar com câmera de verdade em Android e iPhone. Nenhuma pesquisa em campo existe ainda em produção.
- **App do pesquisador, etapa 1: cada um vê o que é seu (29/12, na `main` com o "sim" do dono)**: o dono aprovou as cinco decisões (`docs/pesquisa/plano.md`).
  Pesquisas da pessoa em todas as etapas, com de quem é a vez, o que fazer e o prazo; equipe entra com conta própria (convite + CPF); conferência de credencial em aba separada.
  **Migrations 455 e 456 JÁ aplicadas** e conferidas (funções iguais às testadas, caminho inteiro numa transação desfeita; política 1.2 e aviso 2.2 vigentes). Versão: pesquisa 8 (sem APK).
  Falta: testar com duas contas de verdade e com a câmera em Android e iPhone. A etapa 2 (fichas) espera novo "sim" e o DEBIO conferir os campos.
- **Reuniões, atividades, lista de presença e comunicados no Painel de Tarefas (29/12, na `main` e no banco, com o "sim" do dono)**: pedido do dono ("as
  tarefas têm que gerar reuniões e outras atividades, conforme no DIMA"). Reunião com resposta de quem foi chamado, lembrete no sino, arquivo para o calendário e o que foi
  decidido; tarefa ou reunião criada a partir de outra; Agenda; presença por QR Code com PDF e Excel; comunicados com ciência. Regras no `CLAUDE.md` e em `docs/tarefas/plano.md`.
  Migrations 450, 451 e 452 aplicadas: funções iguais às testadas, tabelas fechadas, rotina `tarefas-lembretes` a cada 5 minutos, e o caminho inteiro conferido em produção numa
  transação desfeita. Nenhum app de campo muda de versão. **Falta**: o dono testar com contas de verdade.
  Sem e-mail por enquanto (etapa 4): quem é de fora recebe o convite que quem organiza copia e manda.
- **Pulso e Tarefas abertos a todos os setores, cada um só com o dele (28/12, na `main`, pedido do dono)**: o colega do setor lê e comenta, sem mudar; outro setor não
  vê; só o Super Admin vê tudo, também as tarefas restritas. As 22 contas de mesa entram nos dois. A página do QR diz, antes de responder, quem vai ver o resultado.
  **Migration 449 JÁ aplicada** e conferida: as 69 funções são iguais às testadas e o caminho com contas de verdade passou numa transação desfeita; nada ficou gravado.
  Regra no `CLAUDE.md` e nos dois planos. Nenhum app de campo muda de versão.
  **Falta (só o dono pode)**: pôr o setor das 4 pessoas sem setor (até lá só veem o que é delas) e usar com login de verdade.
- **Painel de Tarefas, vindo do DIMA (28/12, na `main` com o "sim" do dono)**: criar, passar, acompanhar, entregar, aprovar ou
  devolver; subtarefas, conversa, arquivos, histórico, quadro e aviso no sino. Decisões e regras em `docs/tarefas/plano.md` e no `CLAUDE.md`.
  **Migration 448 JÁ aplicada** e conferida: as 39 funções são iguais às testadas (`supabase/tests/tarefas/local/rodar.sh`) e o caminho criar, fazer, entregar com arquivo e
  aprovar passou numa transação desfeita; nada ficou gravado. Nenhum app de campo muda de versão. A "Minhas Tarefas" da Frota passou a "Avisos do transporte".
  Próxima etapa, com novo "sim": e-mail e cobrança; depende da conta Gmail do Sigabio.
- **Comparador de imagens do Mapa das UCs refeito (28/12, na `main` com o "sim" do dono)**: abre no **Sentinel-2 do
  acervo aberto** (AWS, sem chave), época seca de 2017 × 2026, com todas as cenas por data. Entrou o mosaico anual do INPE (2000 a 2025). Wayback voltou a mostrar as datas das fotos.
  Fonte fora do ar aparece marcada, com o motivo. Planet saiu da lista (a conta não tem imagens). O painel Cobertura Vegetal e a linha do tempo usam o mesmo Sentinel. Regra no `CLAUDE.md`.
  Sem banco e sem app de campo (nenhuma versão nova). Rotina nova `sentinel-cenas.yml`: no dia 3 de cada mês atualiza o índice de cenas e **grava sozinha na `main`**.
  Corrigido junto: a "imagem vazia" dos três serviços de imagem era um arquivo estragado que saía preto (era o "Sentinel escuro" e o MapBiomas preto).
  **MapBiomas**: eles fecharam o acesso público aos arquivos; só avisa na tela e volta sozinho se reabrirem. Próximo passo, se o dono quiser: guardar uma cópia só do Acre.
  **Falta (só o dono pode)**: trocar a senha do Copernicus e apagar a chave antiga de lá. A chave nova é opcional: o Sentinel não depende mais dela.
  **Achado, não mudado**: `tests/mapa-gps.test.js` tem 1 teste que já reprovava antes (conta as chamadas do sino como se fossem do GPS).
- **Pulso da Equipe, vindo do DIMA (28/12, na `main` com o "sim" do dono)**: questionário anônimo por QR Code, tela no menu Principal, resultado, evolução,
  PDF, PowerPoint e Excel. Plano e decisões do dono em `docs/pulso/plano.md`; regra no `CLAUDE.md`. **Migration 447 aplicada em produção** e conferida: as 27 funções
  são iguais às testadas (`supabase/tests/pulso/local/rodar.sh`) e o caminho criar, responder, encerrar e exportar passou numa transação desfeita. Nada ficou gravado.
  Versão: frota 143.
  **Falta**: responder de verdade com 5 celulares, na próxima reunião.
  **Achado, não mudado**: o setor SECADJ está cadastrado como "Secretaria Ajunta" (deve ser Adjunta) e aparece assim para quem responde.
- **Biomonitor: fotos da equipe nos relatórios (28/12, na `main` com o "sim" do dono)**: 10 fotos enviadas pelo dono já estão no sistema (7 da soltura de 17/12 e 3 do
  berçário), na pasta privada `biomonitor-fotos/temporada/`, com etapa e legenda. Botão novo "Pôr ou corrigir fotos" em Relatórios, para quem edita o módulo. **Migrations 446 e 446b JÁ aplicadas**
  (`supabase/tests/biomonitor/60_fotos_da_mesa.sql` passou, 10 conferências, nada gravado). Regra no `CLAUDE.md`. Nenhum app muda de versão.
  Carga feita por uma Edge Function temporária, `carga-fotos-biomonitor`, já desativada (responde 410): pode ser apagada no painel do Supabase.
  **Ficou de fora**: a foto da fêmea desovando, criada pelo ChatGPT (está escrito no arquivo). Das 8 da soltura, a 1ª e a 7ª eram a mesma.
  **Falta**: a data das 3 do berçário; o dono dizer se a foto da caixa pode ficar (aparecem o nome num crachá e a placa de um carro).
  **Achado, não mudado**: um filhote do ninho PRESTRELA-TR-2026-024 está com 423 cm de carapaça (21/10/2026; deve ser 4,23), o que puxa para cima a média de crescimento.
- **Biomonitor: fotos do app nos relatórios (28/12, na `main` com o "sim" do dono)**: seção "Fotos da temporada" no Painel e no Detalhado, fotos nas seções do
  Científico, no PDF do Painel, na ficha de cada ninho (que não trazia a soltura) e na aba Fotos do ninho no mapa (nunca mostrava nada). **Migration 445 JÁ aplicada** (9 conferências, nada gravado).
  Na temporada há 11 fotos diferentes: 9 de nascimento (8 ninhos) e 2 de soltura, estas copiadas em 109 registros. Versão: biomonitor 96. Regra no `CLAUDE.md`.
  Corrigido junto: em Relatórios, o PDF podia sair sem fotos e sem logos (faltava `js/fotos-privadas.js`).
  **Falta**: o dono ver as fotos de verdade (daqui não dá para abrir o arquivo privado) e tirar a que não deve sair.
  **Achado, não mudado**: (1) 23 fotos de ninho e 5 de visita, de 23/06 a 24/08/2026, sem registro nenhum no banco; (2) qualquer pessoa com login pode apagar foto do Biomonitor (policy
  `biomonitor_fotos_delete`); (3) a soltura em lote grava a mesma foto em cada registro (205 MB para 2 imagens).
- **Biomonitor: botão "Corrigir nascimento" e impressão refeita (28/12, na `main` com o "sim" do dono)**:
  na Validação de Ninhos, quem edita o módulo corrige postura, vivos, mortos e não nascidos de ninho já aberto, com motivo; berçário e soltura mudam junto e os números antigos ficam no
  histórico. **Migration 444 JÁ aplicada** (`supabase/tests/biomonitor/40_corrigir_nascimento.sql` passou, 13 conferências, nada gravado).
  Impressão do relatório, do Científico e do comparativo: barra do sistema saía no papel, gráficos partidos ou passando da margem, tabela cortada no pé. Agora sai com timbre, em A4, sem corte.
  Regras no `CLAUDE.md`. Nenhum arquivo de app de campo mudou (sem versão nova).
  **Falta**: a equipe corrigir os 46 ninhos; o dono imprimir um relatório com os dados de verdade.
- **Biomonitor: a taxa da temporada (28/12, na `main` com o "sim" do dono)**: os relatórios mostravam ~70% de sucesso, que era só dos 147
  ninhos abertos. Agora o destaque é a temporada: **52,2% dos ovos viraram filhote** (6.500 de 12.451) e **cerca de 430 de 568 ninhos tiveram filhote** (75,7%, entre 60% e 90,8%), com
  o que é estimativa sempre dito. Relatório, Painel, PDF do Painel, Científico, comparativo, mapa e app leem a mesma conta (`docs/biomonitor-calculos-ovos-filhotes.md`).
  **Migrations 442 e 443 JÁ aplicadas** (`supabase/tests/biomonitor/30_taxas_temporada.sql` passou, nada gravado): as telas antigas já mostram 66,9% no lugar de 70,5%.
  Corrigido junto: dois lotes de berçário cancelados tinham voltado por um celular em 26/12, com 9 filhotes a mais (havia 2.198 soltos contados, o certo é 2.189); agora lote cancelado
  não volta. Filtro por praia dava números diferentes nos dois relatórios. Versão: biomonitor 95.
  **Achado, não mudado**: no Científico o filtro de localização só vale para o resumo (a tela avisa); as taxas não saem no PDF de cada ninho, porque a view perdeu essas colunas;
  14 transferências com data anterior ao encontro; o intervalo de confiança trata cada ovo como independente e sai estreito demais.
- **Logos nas fotos da Água (28/12, na `main` com o "sim" do dono)**: a foto da coleta sai com as duas logos, como nas Brigadas e no Biomonitor. Em foto
  estreita as logos cobriam o nome de quem tirou (nos três): agora sobem, e nome comprido diminui em vez de sair cortado. Foto já enviada não muda. Versões: brigadas 291, biomonitor 94, agua 66, socio 12.
  Junto: as fotos das Brigadas saíam com a palavra "Brigadista"; agora sai o nome de quem tirou. **Falta**: tirar uma foto em cada app num celular de verdade.
- **Logos do Acre e da SEMA em todos os sete apps (28/12, na `main` com o "sim" do dono)**: login, senha e PIN mostram as duas, no mesmo lugar.
  Antes só o Biomonitor mostrava em tudo; Água e Brigadas só no PIN, Frota só na abertura, Diagnóstico, Projetos e Pesquisa em nada. Eram cinco cópias do código; agora é uma peça
  que lê Configurações › Logos (regra no `CLAUDE.md`, "logos do Acre e da SEMA nos sete apps"). Sem mudança no banco. Versões: brigadas 290, biomonitor 93, frota 142, agua 65, socio 11,
  projetos 6, pesquisa 6 (quatro versões Android). 
  **Falta**: olhar num iPhone e num Android de verdade.
- **Aviso de versão nova nos quatro apps (28/12, na `main` com o "sim" do dono)**: a barra nova estava no ar, mas a Frota trocava de versão em silêncio, e "Procurar atualização" dizia
  "Você já está na versão mais nova" com a tela antiga aberta. A Água tinha o mesmo botão enganoso, e o aviso dela no Android nunca aparecia. Agora os quatro avisam numa faixa no alto e
  trocam num toque; o rodapé mostra o número da versão da tela. Regra e arquivo comum no `CLAUDE.md` ("aviso de versão nova"). Versões: brigadas 288, biomonitor 91, frota 141, agua 64.
  Android: a Frota instalada antes de 28/12 precisa baixar o APK uma vez (o nome e o ícone mudaram na 0.0.45), e a **Água até a 0.0.38 não acha a versão nova sozinha** (o botão antigo
  olha só 10 itens do GitHub e ela ficou em 12º): instalar por `pages/instalar-agua.html`, por cima. O dono viu a barra nova na Frota, versão 141 (28/12). **Falta**: olhar a Água, as Brigadas e o Biomonitor, e os quatro num Android de verdade.
- **Barra de botões de cristal nos quatro apps de campo (28/12, na `main` com o "sim" do dono)**: Frota e Água voltam ao
  formato compacto das Brigadas e do Biomonitor; vidro translúcido na cor de cada app; todos os botões em círculo, do mesmo tamanho (`css/barra-vidro.css`). Prévia no artifact
  "Barra de cristal dos aplicativos". Quatro versões Android (brigadas 287, biomonitor 90, frota 140, agua 63). **Falta**: olhar num iPhone e num Android de verdade.
- **O SIGUC agora se chama Sigabio (28/12, na `main` com o "sim" do dono)**: mudaram só o nome e as logos; cores, menu, botões e letras ficam como estavam (o dono viu a
  versão com o visual novo e recusou). A logo do sistema é a do mapa do Acre, com a frase da marca embaixo (escolha dele, 28/12); o quadrado ficou só nos ícones dos aplicativos. Os 4 aplicativos Android ganham versão nova; ícone e nome no celular só mudam quando a pessoa a instala, inclusive na Frota.
  **Banco trocado (28/12, migrations 439 e 440 JÁ aplicadas)**: protocolos novos `SIGABIO-ANO-Nº`, assunto dos e-mails de pesquisa e mensagens; nenhuma permissão mudou.
  **Falta**: cinco textos da LGPD (esperam o Jurídico) e o dono consultar o INPI. Lista em
  `docs/marca/troca.md`. Quem tem ramo aberto: juntar a `main` e rodar `node scripts/marca/trocar-nome.mjs`.
- **Atualizar o Biomonitor sem perder registro (28/12)**: a chave de assinatura dos aplicativos mudou em setembro, e quem tem Biomonitor anterior à 1.1.47 só atualiza
  desinstalando. `pages/instalar-biomonitor.html` ganhou o passo a passo (enviar tudo antes; vale o número em cima do botão Fila). Versões de corte de cada app em
  `docs/app-biomonitor.md`. As páginas das Brigadas, da Frota e da Água têm o mesmo aviso. **Registro preso no
  meio do envio, consertado no Biomonitor e nas Brigadas (28/12, com o "sim" do dono)**: volta sozinho para a fila, depois de o app perguntar ao servidor se ele já chegou.
  Versões: biomonitor 92, brigadas 289. **Falta**: perguntar a quem usa o Biomonitor se algum registro sumiu, antes de alguém desinstalar a versão antiga.
- **DIMA: focos dentro de um polígono (28/12, migration 441 JÁ aplicada, com o "sim" do dono)**: a consulta passava do limite de 8 s e falhava em 10 de 15 pedidos.
  Agora usa `focos_linha_tempo_em` e responde em menos de 0,1 s. **Falta**: ver um pedido real do DIMA sem erro em `api_externa_acessos`.
- **Saúde do Sistema dizia que o banco estava fora (28/12, corrigido na `main`)**: a checagem (`api/health.js`) lia a lista de usuários sem login e o banco recusa. Agora lê uma tabela aberta.
- **O menu Sistema só para o Super Admin (28/12, pedido do dono)**: Usuários, Histórico de acessos, Estrutura Organizacional, Configurações e Saúde do Sistema. NA `main`, com o
  "sim" do dono: migration 438 aplicada, `supabase/tests/usuarios/10_perfil.sql` e `20_menu_sistema.sql` passaram em produção (nada gravado), sem aviso novo de segurança.
  Efeito: férias e troca de chefia passam a ser registradas só pelos 3 Super Admins, e delas dependem os avisos e as demandas ao IMAC.
- **Só o Super Admin cadastra usuário e muda perfil (28/12, pedido do dono)**: migration 437 JÁ aplicada (`supabase/tests/usuarios/10_perfil.sql` passou). Tela Usuários e rotina `admin-criar-usuario` na `main`. Configurações saiu do menu de quem não é Super Admin (a página e o banco já recusavam).
  **Achado, não mudado**: `config_sistema` é lida sem login; a lista de e-mails do relatório de rios (hoje vazia) ficaria visível se fosse preenchida.
- **Mais seis cadastros em colunas (28/12, na `main` com o "sim" do dono)**: 2ª parte da etapa 5 do plano
  `docs/visual/plano-listas.md`: Veículos e Motoristas, Contratos, Inspeções, Pontos e Laboratórios da Água, Plataformas de Coleta e Questionários. Ajuda das seis refeita. Sem
  mudança em `pwa/sw.js`.
  Corrigido junto: salvar um veículo regravava o hodômetro; editar motorista terceirizado apagava o vínculo com a conta; veículo e motorista baixados sumiam da tela; documento e multa
  não se editavam; aditivo não mudava o saldo do contrato; quem só vê a Frota não abria Inspeções; importar leituras de rio errava a hora em cinco horas e o ponto decimal, e punha
  leitura de uma estação em outra; comunidade tirada de uso sumia e não voltava; duas pessoas no mesmo rascunho de questionário, a última apagava a outra; "Reabrir" campanha com o prazo
  vencido nunca funcionava; a lista de fichas parava em 1.000 sem avisar.
  **No servidor, com o "sim" do dono**: o relatório diário dos rios conta o dia do Acre, não mais das 19h às 19h (migration 436, JÁ aplicada); gerar acesso de motorista e de brigadista
  só aproveita conta sem dono (publicadas pelo deploy da `main`).
  **Boletim do Tempo, também com o "sim"**: contava só 1.000 focos do ano (há 2.711 em 2026); agora conta todos e diz desde quando há dados (03/07/2026). Os 4 boletins gravados são rascunhos:
  nenhum saiu com número errado.
  **Achado, não mudado**: as cotas de estiagem não geram aviso.
  **Dados que faltam**: 5 veículos sem Renavam nem documentos; 4 motoristas sem os dados da CNH; 1 contrato ativo com a vigência encerrada; 24 das 25 estações sem local e nenhuma
  leitura; 16 dos 17 pontos da Água com o local a confirmar.
- **Seis telas de cadastro em colunas (27/12, na `main` com o "sim" do dono)**: 1ª parte da etapa 5 do plano
  `docs/visual/plano-listas.md`: Unidades, Usuários, Estrutura Organizacional, Administrar Brigadas, Administrar Biomonitor e Berçários. Base comum em `js/cadastro.js`.
  Ajuda das seis refeita. Sem migration e sem mudança em `pwa/sw.js`.
  Corrigido junto: editar uma brigada apagava contrato, contato e observações; a hora do Diário andava cinco horas a cada gravação; editar um brigadista em Usuários falhava;
  "Reativar" setor não funcionava; documento de UC não abria dentro da tela; salvar a praia regravava o desenho; técnico via "salvo" sem nada ser gravado; os alertas do
  berçário nunca apareciam; só vinham 500 alertas.
  **Corrigido também no banco (migration 435, JÁ aplicada)**: o app das Brigadas oferecia Fiscalização e Avaliação de dano, e o banco recusava o registro. Agora aceita toda
  atividade cadastrada na mesa. O que foi recusado antes ficou na fila do celular e entra na próxima sincronização. Os nomes nas telas vêm do cadastro (`js/brigada-atividades.js`).
  **Falta**: conferir com dado real e num celular.
- **Validação de Campo, Validação de Ninhos e Equipamentos em colunas (27/12, na `main` com o "sim" do dono)**:
  etapa 4 do plano `docs/visual/plano-listas.md`. Campo: registro corrigido vem primeiro, mapa, fotos e animais ao lado. Ninhos: um botão principal e o resto na
  ficha. Equipamentos: o que pede decisão numa aba, o cadastro na outra. Fotos abrem num visor, também na Frota. Ajuda das três refeita. Sem migration e sem mudança
  em `pwa/sw.js`. Corrigido junto: editar um equipamento que está com monitor gravava "Disponível" por cima; a foto dele não aparecia; a tela de Campo só lia os 400 registros
  mais novos. **Falta**: conferir com dado real e num celular; aprovar a etapa 5 (cadastros).
  **Corrigido depois, com o "sim" do dono (27/12, na `main`)**: registrar devolução não apaga mais a manutenção nem a baixa, nem solta equipamento de outra cautela
  (migration 432 JÁ aplicada, teste `supabase/tests/biomonitor/20_devolucao_situacao.sql`); a tela não deixa liberar o que ainda está com o monitor; o vento da
  sugestão de incêndio evitado é o da hora do fogo (era 5 horas depois). **Achado, não mudado**: essa hora é a do registro no aplicativo, não a "hora de início"
  informada; em 2 dos 8 registros as duas diferem em mais de uma hora.
- **Frota em colunas (27/12, na `main` com o "sim" do dono)**: etapa 3 do plano
  `docs/visual/plano-listas.md`. Agenda de Viagens (aprovar dentro do detalhe, linha do tempo em outra aba), Abastecimentos, Manutenção (defeitos, revisões e
  ordens numa lista só), Minhas Tarefas e Solicitar Viagem ("Pedir viagem" e "Minhas viagens"). O sino passa a abrir a viagem certa. Ajuda refeita. Sem migration
  e sem mudança em `pwa/sw.js`. Em produção o módulo ainda não tem viagem, abastecimento, defeito nem ordem: as telas abrem vazias.
  **Falta**: conferir com dado real e num celular. **Achado no banco, não mudado**: cancelar uma ordem de serviço não devolve o veículo à agenda (a tela avisa), e
  registrar uma ordem já concluída não renova a revisão ligada a ela.
- **Vídeo "O CAR nas unidades de conservação" (27/12)**: roteiro aprovado pelo dono; duas versões entregues na conversa (completa de 2min55s para divulgar, curta de 1min45s para a página de entrada).
  Como refazer: `scripts/filme-pesquisa/README.md`. **Falta**: IMAC e Jurídico lerem antes de divulgar (o vídeo diz que 76 imóveis particulares seguem válidos em área pública).
- **Alertas do INPE repetidos: corrigido (27/12, na `main` com o "sim" do dono)**: o mesmo alerta entrava de novo todo dia desde 28/11. Rotina corrigida, 3.414 linhas repetidas tiradas (guardadas em
  `alertas_deter_433_copias`; apagar quando o dono quiser) e a base completada com o que o INPE publica desde 08/2024: 5.395 alertas, nenhum repetido. Migrations 433 e 434 JÁ aplicadas. Os números do Mapa,
  do Painel e da API do DIMA mudam por isso. **Achado, não mudado**: há cerca de 520 alertas antigos de fora do Acre na tabela (o mapa já não os mostra).
- **Vídeo das nove unidades, 2ª versão (27/12, na `main` com o "sim" do dono)**: pedidos do dono: Rio Liberdade com os 126 mil ha do decreto, mapa em relevo 3D como no filme, "Antimarí" e logos sem fundo branco.
  Limite refeito pelo memorial do Decreto 9.716/2004 (`scripts/filme-pesquisa/unidades/liberdade.py`) e desmatamento medido nele: 4.977,7 ha. Vídeos entregues na conversa. Na página de entrada, as logos
  ficam soltas sobre a imagem, em versão clara, e o quadro do celular acompanha a largura.
  Anexar vídeo pelo iPhone dava "não toca no navegador": corrigido em 27/12 (a tela esperava um quadro que o iPhone só entrega depois de tocar).
  **Falta**: o dono anexar o vídeo "página" em Configurações; decidir se o SISTEMA também passa ao limite do decreto (hoje `unidades_conservacao.geom` tem 76,6 mil ha; 42,2 mil ha do
  decreto estão na Terra Indígena Rio Gregório). Mudar o limite mexe em CAR, alertas, PRODES e focos da unidade.
- **Fotos e vídeos da tela de entrada cadastrados em Configurações (27/12, na `main` com o "sim" do dono)**: aba
  nova Tela inicial, como no DIMA: anexar, trocar, remover, pôr na ordem, legenda e crédito do autor, com prévia; só muda para o público em "Publicar". Migration
  431 JÁ aplicada (bucket `tela-inicial`, função e as cinco fotos escolhidas pelo dono já na lista). A entrada também voltou a ter as logos.
  Junto: botão desligado parecia ligado em todas as telas de mesa (`css/mesa.css`), corrigido.
  O dono já publicou três fotos por ela: o envio funciona no site.
- **Filme de lançamento da plataforma de pesquisa (27/12, scripts na `main`)**: roteiro aprovado pelo dono e filme ENTREGUE na
  conversa (2min44s, com e sem legenda, corte vertical de 44 s e arquivo SRT). Vídeos não vão para o repositório; como refazer em `scripts/filme-pesquisa/README.md`.
  Pronúncia de "Chandless" corrigida (XÂN-dles, escolha do dono) e filme reenviado como v2.
  **Falta o dono**: antes de divulgar, pôr em sema.ac.gov.br um link para a plataforma.
- **Senha do Copernicus estava exposta (27/12)**: dois arquivos Word na raiz do repositório público (e abertos também pelo site) traziam a senha, o
  identificador e a chave das imagens Sentinel. Apagados da `main` com o "sim" do dono; continuam no histórico do GitHub.
  **Falta (só o dono pode)**: trocar a senha da conta e criar outra chave no Copernicus, e pôr a nova em `CDSE_CLIENT_ID` e `CDSE_CLIENT_SECRET` na Vercel.
- **Laudos de teste agora são fictícios (27/12)**: os dois reais tinham nome, registro e assinatura de pessoas. Gerador em `scripts/laudo_ficticio.py`.
  O item 9 do `scripts/guardrails.sh` reprova PDF, Word e Excel no repositório.
- **Conferência e Lançar Laudos da Água em colunas (27/12, na `main` com o "sim" do dono)**: etapa 2 do plano
  `docs/visual/plano-listas.md`. Lista estreita e a ficha da coleta ao lado, com Tela cheia; os gráficos foram para a aba Números. A ficha é a mesma de
  Campanha, Mapa e Relatórios, onde continua janela. Ajuda das duas telas refeita. Sem migration e sem mudança em `pwa/sw.js`.
  Hoje há 228 coletas em conferência (quase todas por sólidos em suspensão, nenhuma com laudo guardado) e nenhuma esperando laudo.
  **Falta**: conferir com dado real e num celular; aprovar a etapa 3 (Frota).
- **Seis telas abriam sem login, vazias (27/12, na `main`)**: Painel do Gestor, Painel das UCs, Fogo e Desmate, Dashboard Executivo, Fundo Amazônia e
  ASL agora vão para a entrada. Nenhum dado aparecia (o banco recusava). As fotos e logos que faltavam na
  página de entrada foram resolvidas (item acima).
- **Mesma organização em Avisos, Cancelamentos e Pesquisas (27/12, na `main`)**: etapas 0 e 1 do plano
  `docs/visual/plano-listas.md`. A tela do IMAC virou peça comum (`js/lista-detalhe.js`) e ficou igual. Avisos agrupados pelo que falta fazer; Pesquisas por
  "de quem é a vez", com os documentos ao lado da ficha. Ajuda das duas telas refeita. Sem migration e sem mudança em `pwa/sw.js`.
  **Falta**: o dono conferir as telas com dado real e num celular.
- **Demandas ao IMAC em três colunas (27/12, na `main`)**: filtros, lista agrupada pelo que falta fazer
  e detalhe com o próximo passo; as ações são registradas no próprio detalhe. No celular o detalhe abre por cima e o botão principal fica no pé. Ajuda da tela
  refeita. Sem migration e sem mudança em `pwa/sw.js` (tela de mesa).
- **Endereço de mais 10 estudos do acervo (27/12, na `main` e em produção)**: a planilha PESQUISAS_UCE_FINAL foi
  conferida linha a linha (as 198 já estavam na plataforma) e as 31 sem localização foram procuradas na internet e no Drive. Migration 430 JÁ aplicada: 126
  estudos com texto aberto, 143 com endereço, 52 sem. **Falta**: DEBIO confirmar os 10 em Estudos publicados. Dois (certificação florestal e essências madeireiras)
  apontam para o repositório do INPA, fora do ar em 27/12. Outros 9 têm endereço provável, a abrir à mão (SBPC, INPE, Domínio Público, UNIR, INPA, Congresso de Ecologia).
  Conferir a UC do estudo do zooplâncton e *Anopheles darlingi*: parece ser em Cruzeiro do Sul, não no Lago do Amapá.
- **ASL Fase 2: Livro de demandas e Mapa do recurso (27/12, na `main`)**: duas abas novas ao lado da Mesa de decisões em `pages/asl.html`.
  Migration 429 JÁ aplicada em produção (tema de cada demanda; a separação real está só no banco). Sem mudança em `pwa/sw.js`.
- **Pesquisas publicadas, página nova com o voo (27/12, na `main`)**: rolar aproxima do Acre visto por satélite até a lista
  dos estudos, com as logos do Acre e da SEMA que estão em Configurações. Vai junto a capa ilustrada por assunto. Sem migration. Substitui os movimentos de 26/12.
  **Falta**: conferir num iPhone e no Firefox de verdade.
- **Pesquisas publicadas com fotos (26/12, na `main`)**: abertura com busca, assuntos com foto, "Comece por aqui",
  mapa das UCs e um botão principal por estudo. Migration 428 JÁ aplicada em produção (só acrescenta os assuntos; a página atual não muda).
  **Falta**: DEBIO conferir os assuntos em Estudos publicados, Editar (a primeira separação foi pelas palavras do título; 26 ficaram sem assunto).
- **Pesquisas publicadas, etapa 3: autorização dos autores (26/12, na `main`)**: em Estudos publicados, botão
  "Autorização dos autores": contatos, e-mail pronto, lembrete em 30 dias e registro da resposta. Migration 427 JÁ aplicada em produção (só cria coisas
  novas; a tela atual não muda). **Falta**: Jurídico aprovar o texto (dá para baixar em Word na própria tela) e um administrador registrar o parecer; DEBIO informar
  o e-mail do setor; cadastrar os contatos (53 dos 96 PDFs sem autorização têm algum e-mail impresso, dá para levantar).
- **App Biomonitor no Capacitor 8.7.2 (26/12, na `main`)**: `android`, `core` e
  `cli`; arquivos gerados pelo `cap sync` em dia no repositório. Workflow novo `biomonitor-apk-conferir.yml` compila no ramo, sem publicar (passou).
  `pwa/sw.js` biomonitor 87 → 88 (APK novo). Falta: num aparelho real, conferir barra do relógio, barra de baixo e teclado (o cálculo
  das margens mudou), câmera, GPS e o envio da ficha em PDF.
- **Conta desativada no Brigadas e na Água (26/12, na `main`)**: o
  Brigadas passa a barrar quem está com a conta desativada (antes entrava) e a Água, que já barrava, encerra todas as sessões da pessoa. Nenhuma
  das contas de brigadista, gestor ou super_admin está desativada hoje. `pwa/sw.js`: brigadas 283 → 284, agua 60 → 61 (2 APKs).
- **Sair de um app não derruba os outros (26/12, na `main`)**: toda
  saída encerra só a sessão deste app; conta desativada encerra todas; falha de rede não desconecta mais ninguém (mesa, login, Socioeconômico,
  Projetos, Pesquisa, Biomonitor e portal). Sem migration. `pwa/sw.js`: os 7 apps sobem (brigadas 283, biomonitor 87, frota 137, agua 60,
  socio 9, projetos 4, pesquisa 4), com 4 APKs novos. Falta: conferir num celular com dois apps abertos.
- **App Água no Capacitor 8.7.2 (26/12, na `main`)**: `android`, `core` e `cli`; o `cap sync` não mudou nada em `app-agua/android` e o APK
  compila (`agua-apk-conferir.yml`). `pwa/sw.js` agua 58 → 59 (APK novo). Falta: num aparelho real, conferir barra do relógio, barra de baixo e
  teclado (o cálculo das margens mudou), câmera e GPS.
- **E-mail de nova senha em português (26/12, na `main`)**: modelo em `supabase/templates/nova-senha.html`, gravado no Supabase pela rotina
  `auth-emails.yml`. **Falta (dono)**: conta no Resend com o domínio `siguc.sema.ac.gov.br`, registros no DNS pela TI do Estado e a chave no painel do
  Supabase. Sem isso, pesquisador fora da equipe do projeto não recebe o e-mail (pela documentação do Supabase; não testado).
- **Água, entrega 5 da revisão "mesa nova" (26/12, no ar)**: tela Campanha rio por rio, ficha única da coleta com o laudo em
  papel ao lado, laudos em lote, senha uma vez por sessão, histórico e aviso quando duas pessoas mexem na mesma coleta. Migration 426 JÁ aplicada em produção
  (a tela antiga segue funcionando com ela). Sem mudança em `pwa/sw.js` (tela de mesa). Era a última entrega da revisão. **Falta**: cadastrar as datas de campo e
  os pontos previstos da campanha atual em Campanha › Datas e pontos (sem elas nada aparece como atrasado) e testar com um laudo novo de verdade.
- **Pesquisas publicadas, capas e carga dos PDFs (26/12, na `main`)**: capa de cada estudo, filtros
  com e sem PDF e motivo "Ainda não tem autorização". Migration 420 JÁ aplicada em produção. **133 PDFs do Drive já guardados no SIGUC**: 37 com motivo para
  publicar (36 licença aberta, 1 da SEMA) e 96 sem autorização. Nenhum confirmado, nada no público.
  Faltam 5 PDFs que não deu para baixar (enviar pela tela): Políticas Públicas e Ambientalismo; dissertação sobre análise de sedimentos; bambu nativo;
  livro Lidar 2014; monitoramento da expansão urbana. Conferir o estudo "SIG como ferramenta de mapeamento…": o arquivo trata de Botucatu/SP.
  A função temporária `carga-acervo-temporaria` do Supabase está desativada: pode ser apagada no painel. **Próximo passo**: DEBIO confirmar os 37,
  Jurídico validar a regra, decidir a etapa 3.
- **Site atualizado em 26/12, 20:00 UTC**: a Vercel voltou a aceitar publicações e tudo o que estava preso entrou (ASL, app da Água 58, mesa nova da Água,
  privacidade do pesquisador, Água pública no celular). Prévias de `claude/*` seguem desligadas. Regra em `CLAUDE.md`, "só a `main` publica na Vercel".
- **Água, entrega 4 da revisão "app novo" (26/12, na `main`)**: tela Campanha com quantos pontos faltam e o mais perto, coleta em quatro etapas, aba
  Envio com o motivo e o botão que resolve, e o motivo quando falta GPS, foto ou medição (a mesa vê). Migration 425 JÁ aplicada em produção. O aviso de
  privacidade do app passou à versão 1.1 e pede ciência de novo. Junto foi o conserto do APK: desde a entrega 1 a sessão não ficava guardada no aparelho
  e era preciso entrar de novo para enviar. `pwa/sw.js` agua 56 → 58 (APK novo). Falta: testar em Android e iPhone reais. Nenhuma sonda está cadastrada
  em produção, então a escolha da sonda fica escondida no app. A entrega 5 está acima.
- **Política de Privacidade do pesquisador (26/12, no ar)**: página própria, sem login, ligada ao rodapé, ao
  cadastro, a Meus dados, à parte Equipe do pedido e ao app de campo (`pwa/sw.js` pesquisa 2 → 3). Migrations 421 a 424 JÁ aplicadas em produção.
  A 424 (26/12) trocou o aviso do portal pela versão 2.0, que diz o que é lido no aplicativo de campo; a ciência é pedida uma vez na próxima entrada.
  A 423 consertou a política geral, que não abria para quem não tem conta desde 12/08. Pendente do dono: Jurídico revisar o texto e designar o Encarregado
  (lista em `docs/pesquisa/privacidade.md`).
- **ASL Fase 2 no grupo Projetos (26/12, na `main`)**: o painel "Mesa de decisões" virou
  `pages/asl.html`. Migration 418 JÁ aplicada em produção (só acrescenta) e a planilha e as pendências do painel antigo já estão no banco. Sem mudança
  em `pwa/sw.js` (tela de mesa). Quem vê hoje: só super_admin; os outros precisam ser liberados. Regra em `CLAUDE.md`, "ASL Fase 2".
- **Acesso às pesquisas publicadas, etapa 2 (26/12, na `main`)**: ler e baixar o PDF no próprio site.
  Migration 417 JÁ aplicada em produção. **Publicação DESLIGADA**: um administrador liga em Pesquisas › Estudos publicados, com o parecer do Jurídico.
  Enquanto isso a equipe envia (até 50 MB cada) e o DEBIO confere. Os PDFs do Drive já estão guardados
  (item acima). Próxima: etapa 3, pedido de autorização aos autores.
- **Água, entrega 3 da revisão "campanha certa e números honestos" (26/12, na `main`; migrations 415 e 416 em
  produção)**: quatro campanhas por ano com nome de período ("20º período, 2ª campanha"); as 450 coletas da planilha ligadas à campanha
  verdadeira; CONAMA parcial fora do percentual (o público vai de 14% para 7% de conformes); "< 1" e 0,025 como no laudo na tela, no PDF, no PPTX,
  no Excel e na página pública. 209 coletas religadas, IQA de todas igual ao de antes.
  `pwa/sw.js` agua 54 → 56 (a 55 é de outro ramo). Falta do dono: conferir no laudo cinco coletas com a data provavelmente errada na
  planilha. A entrega 4 está acima.
- **Acesso às pesquisas publicadas, etapa 1 (26/12, na `main`)**: consulta pública com referência,
  "Ler na fonte", "Copiar citação", endereço por estudo e filtro "Só com texto completo". 195 estudos (4 repetidos fora, 1 incluído): 117 com
  texto aberto na fonte, 11 só resumo, 5 restritos, 62 não localizados. Migrations 413 e 414 JÁ aplicadas em produção (compatíveis com a tela antiga). **Endereços achados por mim e conferidos pelo
  título, vários só pela busca: o DEBIO confirma em Pesquisas › Estudos publicados.** Pendente do dono: e-mail do setor para os pedidos (botão "E-mail dos
  pedidos") e o Jurídico validar a regra. Teses do INPA (repositório respondendo "não encontrado" em 26/12): três ficaram sem endereço. Conferência mensal dos endereços:
  workflow `links-acervo.yml`, só relata. 
- **Páginas do pesquisador, visual novo (26/12, na `main`, publicado)**: solução B aprovada pelo dono. Mesmo topo em todas, portal que abre no que falta
  fazer, pedido em 5 partes com rascunho, claro e escuro. Saíram as abas Estatísticas e Mapa, a conta de somar e a espera de 90 s. Sem migração e sem mexer
  em `pwa/sw.js`. Conferido no site, sem login: as nove páginas abrem sem erro.
  **Próximo passo**: entrar com conta de pesquisador no site e fazer um pedido de teste até o fim (as páginas de dentro só foram testadas com dados de
  exemplo). `tests/pesquisa-flow.test.js` não roda nas sessões na nuvem: a rede bloqueia `cdn.jsdelivr.net`.
- **Páginas do pesquisador, conserto (26/12, na `main`)**: o portal volta a abrir; RG ou telefone em branco e Ciências da Saúde não travam mais o
  pedido; cadastro aceita graduando, mestrando e doutorando; busca de CEP liberada no `vercel.json`. Sem migration. **Em andamento: o visual,
  solução B aprovada pelo dono** (portal abre no que falta fazer, pedido com rascunho, sem abas de gráfico e mapa, sem conta de somar), no ramo
  `claude/kind-heisenberg-v8baw9`.
- **Páginas que paravam com /api/env demorado (26/12, na `main`)**: perfil,
  nova senha e login do pesquisador usavam `db` antes de ele existir (página vazia, formulário de nova senha que nunca abria). Link vencido
  nunca abre o formulário. Tela de entrada (`index.html`), decisão do dono: sessão aberta na aba vai direto ao sistema, só com o cadastro lido
  e a conta ativa; depois da inatividade sempre pede a senha. Teste: `tests/env-atrasado.test.js` (17, com o portal). Sem migration e sem mudança em
  `pwa/sw.js`. O portal foi consertado na entrega abaixo.
- **Água, entrega 2 da revisão "fechar o banco" (26/12, na `main`)**: migration 410 JÁ aplicada em
  produção e compatível com o app antigo (conferido com conta real, transação desfeita). O app envia por função que não grava por cima da mesa;
  laudo e foto não se trocam nem se apagam, com impressão digital e versões na Conferência; PIN com espera depois de quatro erros; sair da
  mesa não derruba o app. `pwa/sw.js` agua 53 → 54 (APK novo). Próximas: 3 (campanhas e números), 4 (app), 5 (mesa). Daqui a uns meses,
  sem aparelho abaixo da versão 54: retirar os trechos [compat] da 410.
- **Água, entrega 1 da revisão "não perder nem trocar dado" (26/12, na `main`)**: app abre e
  coleta sem sinal, com rascunho e fila que se recupera; mesa prende o laudo à coleta certa, aceita vírgula e "<1" e pergunta antes de descartar;
  painel legível nos dois temas. Workflow novo `agua-apk-conferir.yml` compila o APK no ramo, sem publicar. Migration 408 JÁ aplicada em produção (compatível com a tela antiga). `pwa/sw.js` agua 52 → 53 (APK novo).
  Falta: testar em Android e iPhone reais em modo avião. Decisões do dono (26/12): **quatro campanhas por ano**; CONAMA com parâmetro
  faltando sai como "3 de 6 avaliados", fora do percentual; **senha uma vez por sessão**, justificativa só ao mudar valor já gravado; coleta sem
  GPS, foto ou medição nunca trava, o app pergunta o motivo. Próximas: entrega 2 (banco), depois 3 (campanhas e números), 4 (app), 5 (mesa). Regra em `CLAUDE.md`, "Água: campo sem sinal e lançamento na mesa".
- **Cada motorista vê os veículos e só os próprios registros (26/12, na `main`)**: migration 423 JÁ aplicada em produção, no lugar da 418 (que abria o módulo
  inteiro; 418 e 419 seguem no histórico, e a trava da 419 continua: do próprio cadastro, só a foto). Em 1.988 combinações de pessoa e módulo, só mudaram
  os 2 motoristas que viam tudo. Sem mudança em tela nem em `pwa/sw.js`. Regra em `CLAUDE.md`, "Acesso por organograma".
- **App Frota, entrega 4 "menos digitação" (26/12, na `main`)**: QR do cupom
  identifica a nota e acusa repetido (app e mesa), foto do painel sugere o hodômetro (abastecer, saída e chegada), postos usados há pouco. Migration 416 JÁ
  aplicada em produção (só acrescenta; o app antigo segue igual). `pwa/sw.js` frota 135 → 136; publicada como 0.0.43 e conferida (pacote
  assinado com a chave do APK 0.0.42, leitor liberado no site, QA verde). Falta: medir em cupons e
  painéis de verdade. Regra em `CLAUDE.md`, "App Frota: menos digitação".
- **App Frota, entrega 3 sem o Firebase (26/12, na `main`)**: o app se atualiza sem baixar APK; erros do aplicativo em Saúde do Sistema; um
  aviso por viagem, atualizado a cada andamento; quem pede viagem dividida em vários veículos passa a ser avisado da aprovação. Migrations
  411 e 412 JÁ aplicadas em produção. `pwa/sw.js` frota 134 → 135 (APK novo). **Este APK precisa ser instalado à mão uma última vez em cada
  celular**; daí em diante o app se atualiza sozinho. Conferido num Android de verdade na nuvem, quatro vezes. Falta: ver a primeira atualização
  sozinha num celular real; conta do Firebase (o dono vai criar) para aviso com o app fechado.
  Regra em `CLAUDE.md`, "App Frota: atualização sem APK, erros e avisos".
- **Limpeza dos testes da Frota (26/12): FEITA em produção, com o "sim" do dono.** Migration 409: saíram 50 viagens, 11 abastecimentos, 7 defeitos, 16 conferências, 9 ordens de serviço,
  2 planos, 935 avisos e o veículo de teste. Completada em 29/12, quando a cópia também foi apagada (ver acima).
- **App Frota, luz da barra de volta (26/12, na `main`)**: a luz que corre de
  uma aba para outra, com arrasto do dedo, na barra nova. `pwa/sw.js` frota 133 → 134 (APK novo). Corrigido junto: na
  troca de aba a barra alargava por um instante no celular. Conferir no aparelho real.
- **App Frota, entrega 2 "cara de app" (26/12, na `main`)**: os três perfis
  com quatro abas, folhas que sobem, pedido em 4 passos, botão voltar do Android, vibração, tema claro e escuro, abertura pelo último
  perfil com os dados guardados; código separado por tela. Migration 407 aplicada em produção. `pwa/sw.js` frota 132 → 133 (APK novo).
  O APK compila (workflow novo `frota-apk-conferir.yml`: roda no ramo `claude/**` quando muda `app-frota/`, sem publicar). Próximo passo:
  testar no aparelho real (voltar, vibração, cor das barras, modo avião). Depois, entrega 3 (avisos por push, atualização sem APK). Regra em
  `CLAUDE.md`, "App Frota: casca dos três perfis".
- **App Frota, entrega 1 "campo confiável" (26/12, na `main`)**: o motorista faz a
  viagem inteira sem sinal (sair, abastecer, avisar defeito, concluir, sair sem viagem marcada), com a hora certa; Início novo com a
  viagem no centro. Migration 406 JÁ aplicada em produção (o app antigo segue funcionando com ela). `pwa/sw.js` frota 131 → 132 (APK novo).
  Próximo passo: um motorista fazer uma viagem em modo avião no aparelho
  real. Falta: conta do Firebase para avisos? Regra em `CLAUDE.md`, "App Frota do motorista: funciona sem sinal".
- **Fechamento da temporada do Biomonitor (25/12; banco e telas na `main`)**: 6.500
  filhotes soltos = 2.189 contados + 4.311 estimados; 50 ninhos predados; 409 ninhos encerrados sem registro individual. Migrations 398 a
  398d aplicadas. `pwa/sw.js` biomonitor 84 → 86 (APKs novos). Visão Geral, Painel e aba Dados do app somam a estimativa nos cartões e gráficos (o dono notou que só apareciam os contados). Falta: conferir as telas em produção com usuário real; abrir os celulares dos monitores com
  internet (o que chegar substitui a estimativa).
- **Onde parou (25/12, fim do dia)**: tudo na `main`; Deploy e QA em sucesso; nada pela metade. Próximo passo: conferir o leitor de QR
  com câmera real e fazer um pedido de pesquisa completo em produção (itens abaixo).
- **Leitor de QR (25/12, na `main`)**: a câmera estava bloqueada em Laudos da Água pelo `vercel.json`; liberada só nessa página. Com a jsQR
  1.4.0 (`js/vendor/`) o leitor passa a valer também para Windows, iPhone e Firefox, em Laudos e no app de pesquisa (`pwa/sw.js` pesquisa 1 → 2).
  Testado com câmera simulada. Falta: conferir com câmera real no Android, num Windows com câmera e num iPhone.
- **Gestão de Pesquisa, Fases 0 a 5 PUBLICADAS (25/12)**: mesa em quadro, portal, app `pesquisa-campo.html`, consulta pública com 198
  estudos. Migrations 399 a 405 aplicadas (corpo das 66 funções igual ao do banco de teste), telas e Edge Functions na `main`, fluxo antigo
  desligado e os 3 pedidos de teste arquivados. Falta do dono: PDF do DOE nº 13.117 (conferir prazos), `RESEND_API_KEY` (sem ela nenhum
  e-mail sai) e escolher a UC do piloto. Falta conferir: um pedido completo em produção, com conta de pesquisador e de gestor.
- **Ajuda guiada, fechamento (25/12)**: ajuda guiada completa (fases 0 a 5) e as duas correções abaixo publicadas; Deploy, QA e APKs em sucesso.
  Nada pela metade; nenhuma migration nesta entrega. Próximo passo: alguém de cada setor (DEUC, Transporte, DEBIO, DERHQA, quem
  usa os apps em campo) conferir os textos da ajuda; conferir no site se "com AAP" bate com a tela Gestão de Pesquisa. Texto
  corrigido = editar `js/ajuda/<grupo>.js` (ou `js/<app>-guias.js`) e subir a `versao` do guia.
- **Duas correções achadas ao escrever a ajuda (25/12, na `main`)**: Validar em Validação de
  Ninhos pede confirmação; "com AAP" no Dashboard Executivo conta só pesquisa com `aap_numero` (antes, toda que saiu de Submetida).
- **Ajuda guiada, fase 5 — apps de campo e Portal do Pesquisador, a última (25/12, na `main`;
  APKs novos de Brigadas e Frota)**: Brigadas, Frota, Socioeconômico, Projetos em campo e Portal, 23 guias. Falta: quem usa em campo
  conferir os textos. Testes locais nesta sessão: sempre com `--config scripts/visual/pw.config.js` (sem ela o navegador nem abre e tudo "falha igual").
- **Ajuda guiada, fase 4 — a última das telas de mesa (25/12, na `main`)**:
  Água, Bacias, Plataformas, Boletim, Ar, Socioeconômico, Fundo Amazônia e Sistema: 17 telas, 29 guias. Saíram a ajuda antiga da Água
  (`js/agua-guias-mesa.js`) e o botão "?" da Estrutura Organizacional, com o conteúdo levado para a gaveta. Falta: cada setor conferir os
  textos; depois, fase 5 (apps de campo e Portal do Pesquisador; gera APK). `tests/agua-mapa.test.js` não roda nesta sessão (unpkg bloqueado).
- **Ajuda guiada, fase 3 — Brigadas e Biomonitor (25/12, na `main`)**: 3 telas
  de Brigadas e 7 do Biomonitor, 17 guias. `pages/brigadas.html` ficou sem ajuda: nenhuma tela leva até ela (candidata a sair). Falta: DEUC e DEBIO conferirem os textos; depois, fase 4.
- **Ajuda guiada, fase 2 — Frota (25/12, na `main`)**: as 5 telas do menu e as 6 abas de
  Administrar Frota, 16 guias. Administrar Frota aceita `#<aba>` no endereço. Falta: o setor de transporte conferir os textos;
  depois, fase 3 (Brigadas e Biomonitor).
- **Ajuda guiada, fase 1 (25/12, na `main`)**: ajuda em mais 7 telas (Dashboard
  Executivo, Mapa, Unidades, Painel das UCs, Fogo e Desmate, CAR nas UCs, Pesquisas), 19 guias. Mapa: o botão Catálogo volta à lista
  com um tema aberto. Falta: alguém do DEUC conferir os textos; depois, fase 2 (Frota). Teste antigo intermitente:
  `mapa-ocorrencias` "banco recusa em silêncio" (falha também sem esta entrega).
- **Saúde do Sistema testa o SICAR de verdade (25/12, `main`)**: a linha CAR / SICAR dizia "Operacional"
  com o SICAR parado; agora consulta 1 imóvel e mostra "Em manutenção" com a previsão. Conferir "Operacional" quando o SICAR voltar.
- **Legenda que mede e paleta nova das UCs (25/12, `main`; paleta aprovada pelo dono)**: um
  painel só no lugar da legenda e do cartão "UCs do Acre", com área por categoria e caixa de mostrar/ocultar; cores novas das categorias;
  "Chandles" → Chandless nos arquivos de `data/`; Terras Indígenas voltam à legenda; na folha impressa o ZEE fica por baixo das UCs. Sem
  migration. `pwa/sw.js` projetos 1 → 2 (`data/uc_acre.geojson` no shell). Falta conferir em produção com usuário real.
- **Ajuda guiada, fase 0 (25/12, na `main`; falta o dono testar no uso real)**: botão Ajuda com gaveta, busca, "Me mostre" e
  "Fazer comigo" no Painel do Gestor; passeio e convite na Visão Geral. Sem migration. `pwa/sw.js` biomonitor 83 → 84, frota 129 → 130,
  agua 51 → 52 (indo à `main`, saem 3 APKs). Próximo: o dono testa; depois a fase 1 (DEUC). Plano em `docs/ajuda/plano.md`.
- **Aviso de SICAR em manutenção (25/12, `main`)**: o SICAR parou para manutenção da
  Dataprev (volta prevista 26/12, 7h) e a tela dizia "tente em alguns minutos". Agora diz manutenção e a previsão. A coleta diária de 25/12
  falhou por isso; conferir a de 26/12. Sem migration e sem mudança em `pwa/sw.js`.
- **ASV no Mapa das UCs (25/12, `main`)**: camada "Autorizações de desmate" com filtro dentro/fora de UC e por situação; "Analisar área"
  volta a contar ASV; prazo encerrado = vencida. Migrations 395 e 395b aplicadas. 6 das 48 estão dentro de UC, 15 no prazo. Sem mudança em
  `pwa/sw.js`. Falta conferir em produção com usuário real.
- **ASV do SINAFLOR paradas desde 06/06 (25/12, `main`)**: o IBAMA mudou o cabeçalho do arquivo; corrigido em
  `supabase/functions/sincronizar-sinaflor`, publicado e carga rodada em 25/12: 48 autorizações (17 vigentes, 28 vencidas, 3 suspensas).
  Pendente à parte: 6 e-mails da Gestão de Pesquisa parados desde junho (401 em `pesquisa-email` e falta `RESEND_API_KEY`).
- **Menu da DEUC, etapa 3 — fecha o plano (25/12, `main`)**: Painel do Gestor abre nas Demandas ao IMAC (avisos na última aba);
  Unidades mostra e troca o gestor de cada UC, só pela chefia (migration 394, aplicada em produção); Equipe saiu do menu (dados
  mantidos no banco). `pwa/sw.js` frota 128 → 129. Falta conferir as telas em produção com usuário real.
- **Menu da DEUC, etapa 2 (25/12, `main`)**: Alertas Ambientais e Ocorrências saíram do menu; o Mapa das UCs mostra alertas de até
  30 dias sem corte, tem "Atualizar agora" e registra/edita ocorrência clicando no ponto. Migration 392 aplicada em produção (também
  conserta "Promover a ocorrência" das Brigadas). `pwa/sw.js` frota 127 → 128.
- **Avisos do Biomonitor no DEBIO (25/12, `main`)**: alerta de ninho e cautela
  pendente passam a ir só ao DEBIO e ao coordenador do grupo (migration 391, já aplicada em produção). O Painel do Gestor e o
  "SLA Vencidos" do Dashboard Executivo contam só avisos do DEUC (`js/avisos-deuc.js`). Sem mudança em `pwa/sw.js`. Os ~6.270 avisos
  antigos ficam no banco.
- **Menu da DEUC, etapa 1 (25/12, `main`)**: grupo Gestão renomeado para DEUC, com
  Brigadas dentro como subgrupo; saíram Monitoramento, Netflora e a tela Documentos repetida; Relatórios virou "CAR nas UCs"; Dashboard
  Executivo voltou a contar alertas. Sem migration. `pwa/sw.js` frota 126 → 127 (`js/layout.js` → APK do Frota sai sozinho na `main`).
  Regra no `CLAUDE.md`, "grupo DEUC no menu".
- **Demandas ao IMAC no Painel do Gestor (25/12, `main`)**: troca no topo Avisos | Demandas ao IMAC | Cancelamentos
  observados. Quadro com próximo passo, prazo de 30 dias com aviso no sino, ficha com linha do tempo, e o CAR cancelado no
  SICAR ligado ao pedido de origem (atendido sozinho). Migration 388 (388, 388b, 388c) aplicada em produção; os 4 dossiês de
  2026 entraram como "Para enviar" — registrar o envio de cada um no Painel quando o ofício sair. A foto diária também confere,
  pelo código, os CARs de demandas fora das 9 UCs. Sem mudança em `pwa/sw.js`.
- **Demandas ao IMAC por UC (25/12, `main`)**: cada gestor vê só as demandas das UCs que gere (e as que criou ou de que é
  responsável); secretário, diretor da DIMA e chefe do DEUC veem todas, reconhecidos pelo cargo no organograma. Vale também
  para os dossiês do CAR na UC. Migration 389 aplicada em produção.
- **Quem acompanha as demandas ao IMAC (25/12, `main`)**: a chefia libera, pelo botão "Quem acompanha" no Painel do Gestor,
  técnicos lotados no DEUC para ver e agir em todas as demandas (motivo, prazo opcional, revogar com motivo). Migration 390
  aplicada em produção. **Ninguém foi liberado ainda**: o chefe do DEUC escolhe quem.
- **Registro no SEI das demandas ao IMAC (25/12, `main`)**: campos de processo e documento SEI em cada demanda, com aviso na faixa
  Hoje do que ainda não foi registrado. Migration 393 aplicada. **Integração automática com o SEI (gerar processo/documento): pendente
  de decisão** — depende do administrador do SEI do Governo do Acre cadastrar o SIGUC como sistema (webservice SOAP do SEI:
  `gerarProcedimento`, `incluirDocumento`, bloco de assinatura), liberar a chave/endereço de rede e dizer a versão do SEI. Assinatura
  continua sendo feita pela pessoa dentro do SEI.


- **Fundo Amazônia, painel novo (22/12, `main`)**: o Painel abre na visão da gestão e tem um botão para a mesa de controle
  (mapa de itens, fila das contratações, financeiro × físico). Sem migration. Ritmo e gráfico mensal aparecem depois de
  importar os dois relatórios do SICAF; as fotos, depois de enviadas pela aba Relatório.
- **Fundo Amazônia, relatório técnico (22/12, `main`)**: aba Relatório emite o documento em Word (ABNT) com os dados do
  momento. Migration 385 e textos de dezembro aplicados em produção (a carga fica fora do repositório). Falta enviar as
  29 fotos pela tela e importar os dois relatórios do SICAF; até lá o documento avisa que o valor pago está incompleto.
- **Fundo Amazônia, fase 1 (22/12, `main`)**: grupo novo **Projetos** no menu, com a página Fundo Amazônia (Painel, Itens,
  Processos, Pagamentos, Prazos) e importação do relatório do SICAF. Migration 384 e carga inicial aplicadas em produção
  (a carga fica fora do repositório, que é público). Falta importar pela tela os dois relatórios do SICAF e definir os
  responsáveis. `pwa/sw.js` frota 125 → 126 (`js/layout.js` → APK do Frota sai sozinho).
- **Sino de avisos no topo (21/12, `main`)**: todas as telas de mesa ganharam o sino ao lado da foto (`js/sino.js`,
  migration 381 aplicada: `sino_resumo`/`sino_marcar_lidos`, só os avisos da própria pessoa, últimos 30 dias).
  `pwa/sw.js` frota 124 → 125 (`js/layout.js`/`css/global.css` no shell do Frota → APK do Frota sai sozinho).
  `avancar_notificacao` passou a conferir quem chama (migration 382, aplicada): só destinatário, remetente, encaminhado,
  gestor/super_admin e rotina do servidor mudam a situação de um aviso.
- **Aviso de CAR novo**: até 21/12 de madrugada nenhum evento (só a linha de base de 20/12 e fotos sem mudança); a foto
  diária roda às 09:37 UTC. E-mail segue parado por falta da `RESEND_API_KEY` no Supabase.

- **WebGIS etapa 7 entregue (20/12, branch `claude/vigilant-hamilton-z3560h`, ainda NÃO na `main`)**: Analisar área
  (migration 375), relevo 3D (MapLibre em `js/vendor/`, CSP), camadas mais leves (`scripts/camadas-leves.js`: ZEE Fase III de
  desenho até o zoom 10, `uc_acre`/`ti_acre` a 6 casas) e o app de campo dos projetos `pages/projeto-campo.html` (migration 377,
  6º PWA, sem APK). Migrations 375 e 377 aplicadas em produção. `pwa/sw.js`: brigadas 281, biomonitor 83, frota 123, agua 51,
  socio 7 (ícones novos em `js/config.js`), projetos 1 (novo). Plano do WebGIS fechado (etapas 0–7).

- **Em produção (20/12/2026)**: visual do DIMA nas Partes 0 a 3 (guarda, tokens claro/escuro, menu de vidro com 6 cores e
  trilho, conta na foto do topo, pilha de janelas e `sigucConfirmar`) e na Parte 4, **Ondas A e B: 30 das 52 telas de mesa
  em `body.mesa`**. Entrou na `main` de uma vez (12 commits do branch `claude/inspiring-albattani-fszhsv`); `pwa/sw.js`
  frota 117 → 119 (dispara o APK do Frota sozinho).
- **Visual do DIMA**: Onda C na `main` (20/12; APK do Frota disparado à mão, `frota-v0.0.27`). **Onda D entregue (20/12,
  branch `claude/vigilant-hamilton-z3560h`, ainda NÃO na `main`)**: Relatório Científico, Relatórios do Biomonitor (tema do
  módulo apagado), Relatórios das Brigadas, Validação de Campo e Mapa das UCs → **52 de 52 telas em `body.mesa`, Parte 4
  fechada**. Sem mudança em `pwa/sw.js` (só telas de mesa). Fica do Mapa: ~280 linhas com emoji e as cores fixas da ferramenta
  (hoje ilha clara). **Onda D já está na `main` (20/12)**.
- **Mapa das UCs como WebGIS + padrão cartográfico dos relatórios (20/12)**: plano em
  `docs/mapa-ucs/plano-webgis.md` (levantamento do mapa, das peças do WebGIS do DIMA e dos 12 relatórios com mapa;
  decisões D1–D5; etapas 0–7; 6 perguntas ao dono). Proposta visual no canvas privado "Mapa das UCs — WebGIS (proposta)"
  (claude.ai). Dono decidiu (20/12): projeto visível para o setor, aviso só no sino, começar pela tela do mapa.
  **Etapa 0 entregue (20/12, branch)**: catálogo único de camadas (`js/mapa-catalogo*.js`) com a legenda lida dele,
  ocorrência só com localização real, migration 372 (`listar_projetos_mapa` versionada, aplicada em produção).
  Plano + etapa 0 na `main` (20/12). **Etapa 1 entregue (20/12, branch)**: moldura WebGIS (`js/mapa-webgis.js` +
  `css/mapa-webgis.css`): mapa na área toda, trilho, gaveta com o Catálogo (os 11 temas + ocorrências/zonas/camadas
  enviadas), Camadas ativas (ordem, opacidade, legenda), busca (UC/TI/PA/município/CAR/coordenada), barra de status,
  celular com trilho embaixo; regra no `CLAUDE.md` ("moldura WebGIS do Mapa das UCs"). Etapa 1 na `main` (20/12; APKs dos 4
  apps gerados à mão e o disparo automático corrigido para comparar com o estado antes do push). **Etapa 2 entregue (20/12,
  branch)**: "Neste ponto", tabela de atributos (Tabulator em `js/vendor/`), exportar CSV/GeoJSON/KML, link da vista,
  vistas salvas, "como deixei" e espelho das chaves na conta (`js/mapa-dados.js`, `js/mapa-vista.js`; regra no `CLAUDE.md`).
  Etapa 2 na `main` (20/12). **Etapa 3 entregue (20/12, branch `claude/vigilant-hamilton-z3560h`)**: projetos de
  acompanhamento — migrations 373/373b/373c APLICADAS em produção (itens, pessoas, seguidores, diário, histórico, RLS por
  `projeto_pode`, "setor" = linha do setor; ROPA TRAT-023), 27 testes de acesso em produção com transação desfeita, tela
  `js/mapa-projetos.js` (Geoman em `js/vendor/`, "Guardar no projeto" no "Neste ponto"), regra no `CLAUDE.md`. Etapa 3 na
  `main` (20/12). **Etapa 4 entregue (20/12, branch)**: migrations 374/374b APLICADAS (o que mudou, avisos no sino com escolha,
  rotina diária `projeto-avisos-diario`, tarefas ligadas, `criar_projeto_de_notificacao` do Painel do Gestor), 25 testes em
  produção, tela (sino no botão Projetos do trilho). Etapa 4 na `main` (20/12). **Etapa 5 entregue (20/12, branch)**: folha
  cartográfica única (`js/mapa-folha.js`, SVG em mm com os 16 elementos, legenda/fontes geradas do desenho, letra ≥ 6 pt) com PDF
  vetorial (svg2pdf.js em `js/vendor/`), "Imprimir" do mapa (`js/mapa-imprimir.js`, A4/A3, deitada/em pé) e "Relatório (A4)" do
  projeto (`js/mapa-projeto-relatorio.js`); sem banco, sem `pwa/sw.js`. Etapa 5 na `main` (20/12). **Etapa 6 entregue (20/12, branch,
  4 commits)**: `folQuadro` (mapa dentro de relatório) e os relatórios antigos passados para ele — laudos CAR/UC (defeitos da seção
  1.3 corrigidos), CAR na UC (mapa geral sempre, tela e PDF), dossiê ao IMAC (quadros vetoriais), Água (mapa no PDF e no PPTX),
  RH (mapa das estações) e Biomonitor ("Mapa em PDF"). `pwa/sw.js` agua 49 → 50 (`js/agua-relatorio-pdf.js` está no app).
  Próximo: etapa 7 (opcionais, a decidir). ⚠ Produção tem a migration `371_biomonitor_incubacao_media_plausivel` que não
  está no repositório (outra sessão, sem push?).
- **CAR novo na UC — aviso ao gestor (20/12/2026, na `main`)**: plano em `docs/car/plano-alerta-car-novo.md` (decisões do
  dono: só as 9 UCs estaduais, só dentro da UC; gestores achados em `data/uc_detalhes.json`, os 6 com conta; planilha de
  titulares fica para depois). **Feito**: Entrega 0 (relatórios não chamam mais `data_atualizacao` de "Cancelado em";
  páginas do SICAR 3 por vez no Mapa) e Entrega 1 (migrations 376–376d APLICADAS; `scripts/car_sicar_foto.py` +
  `.github/workflows/car-sicar.yml`, diário 09:37 UTC; **linha de base gravada**: 7.230 baixados, 2.452 dentro das UCs).
  **Achado e corrigido**: o proxy `/api/car-proxy` dava 502 em produção (SICAR não responde fora do Brasil) — `vercel.json`
  com `"regions": ["gru1"]`, conferido 200 depois do deploy. **Entregas 2 e 3 (21/12, na `main`)**: migrations 378/379/379b/379c APLICADAS (`car_sicar_comparar`, análise,
  aviso, `gestor_id` das 9 UCs, ROPA); Edge Function `car-aviso-diario` publicada + cron `car-aviso-email`; script chama
  `car_sicar_pos_processar`; Painel do Gestor e filtro "CAR novo" no CAR na UC; `data/uc_detalhes.json` sem e-mail pessoal
  nem celular. Regra no histórico: 107 alta / 168 média / 451 baixa (726 CARs de 2025–2026). **Pendente humano**: a chave do
  Resend (`RESEND_API_KEY`) NÃO está nos segredos do Supabase — nenhum e-mail automático do SIGUC sai (o sino funciona; a
  fila guarda). **Próximo**: Entrega 4 (envio da planilha de titulares), quando a planilha nova existir. As 2 execuções
  "falhou" em `car_sicar_execucoes` são do teste no runner antes do proxy.
  **21/12**: filtro "Inscrito entre" no CAR na UC (datas + atalhos; link `?uc=&inscrito_de=&inscrito_ate=#car`).
  **Painel das UCs estaduais — FEITO (21/12, na `main`)**: `pages/painel-ucs.html` + `js/painel-ucs.js` + migration 380
  APLICADA (`painel_ucs_dados`); decisões do dono: página própria em Gestão, só as 9 estaduais, índice do último ano com opção
  de média de 5 anos. PDF do painel (4 folhas) e ficha da UC (1 folha) feitos no mesmo dia. Achado: temporada de fogo 2026 na base = 1.390 focos (2025: 14.527) — FIRMS diário
  incompleto; o painel deixa 2026 como preliminar até o arquivo consolidado (~fev/2027).
- **Como continuar numa sessão nova**: ler a seção "Regra do sistema — migração para o visual do DIMA" do `CLAUDE.md`
  (receita, regras e achados de cada lote) e usar as ferramentas de `scripts/visual/` (`conv.py`, `foto.js`,
  `pw.config.js` — o `README.md` de lá tem o passo a passo). Trabalhar em lotes de 2 a 5 telas, um commit por lote, sempre
  com `tests/visual-casca.test.js` + `tests/ui-estados.test.js` + os testes da própria tela, `node scripts/inventario-visual.js`
  e `bash scripts/guardrails.sh`.
- **Limites do ambiente de nuvem vistos nesta entrega** (não são defeito do sistema): `unpkg.com` e `cdn.jsdelivr.net`
  bloqueados — os testes que pedem o Leaflet ou o supabase-js da internet (mapas da Água, `pesquisa-flow`) falham ali;
  conferir essas telas por foto (`scripts/visual/foto.js` serve o Leaflet da cópia local).
- **Achado na publicação (20/12) — corrigido no mesmo dia (`a6940676`)**: `.github/workflows/apk-auto-trigger.yml` compara só o ÚLTIMO
  commit do push (`HEAD~1` × `HEAD`, `fetch-depth: 2`). Push com vários commits em que o contador de `pwa/sw.js` subiu num
  commit anterior NÃO dispara o APK ("Nenhum contador de VERSOES subiu"). Foi o caso desta entrega (frota 117 → 119): o
  APK do Frota foi disparado à mão (`frota-apk.yml`, 20/12). Correção sugerida: comparar com `github.event.before` e
  buscar o histórico todo — decidir com o usuário antes de mexer no fluxo.
- **Para decidir depois, fora do visual**: em Gestão de Pesquisa a senha do despacho é conferida no navegador
  (`signInWithPassword` em `_confirmarDespacho`), não no servidor.
- **Pendências e próximos passos por módulo**: seção "Próxima tarefa" no fim do `CLAUDE.md`
  (Diagnóstico Socioeconômico, Recursos Hídricos Fase D, Qualidade da Água).
- **Antes de criar migration**: rodar `list_migrations` no Supabase; não confiar no número do repositório local.

## Histórico

### 20/12/2026
- Onda C do visual do DIMA (6 lotes, 17 telas) no branch `claude/vigilant-hamilton-z3560h`. O teste
  `frota-passageiros` › "busca de passageiro" falha neste ambiente também SEM a mudança (supabase-js do CDN bloqueado).
- Visual do DIMA publicado na `main` (Partes 0–3 + Ondas A e B). Ferramentas da conversão guardadas em `scripts/visual/`.

### 19/12/2026
- Plano do visual do DIMA aprovado (decisões no `docs/visual/plano.md`). Parte 0 entregue: inventário + guarda com linha de base.
  Achado: Netflora abre sem menu lateral (bug antigo, fica para a Onda B).
- Parte 1 entregue: tokens claro/escuro em `css/mesa.css` (só sob `body.mesa`) e `js/tema.js`; teste `tests/mesa-tema.test.js`.
- Parte 2 entregue: menu de vidro (Verde da marca padrão + 5 cores), trilho, prévia do menu, conta na foto do topo; `sw.js` frota 117 → 118.
- Parte 3 entregue: `js/janelas.js` + componentes em `css/mesa.css`; `sw.js` frota 118 → 119.
- Parte 4, Onda A, 1º lote: Usuários (números do topo, confirmação em janela, ações por id), Histórico de acessos e Saúde do sistema.
- Onda A, 2º lote: Meus dados (estilo da LGPD que nunca carregava) e Configurações (barra Salvar no lugar, Hierarquia como consulta).
- Onda A, 3º lote (20/12): Socioeconômico e Recursos Hídricos; ilha clara para mapas em `css/mesa.css`.
- Onda A, 4º lote (20/12): Água (6 telas) e Qualidade do Ar; título do painel em DM Sans na mesa (público segue serifado).
- Onda B, 1º lote (20/12): Visão Geral, Equipe, Monitoramento, Ocorrências; Netflora voltou a ter menu.
- Onda B, 2º lote (20/12): Unidades, Documentos, Brigadas, Painel do Gestor (prazo em texto, não só faixa), Executivo.
- Onda B, 3º lote (20/12): Fogo e Desmatamento, Estrutura Org., Relatórios; testes de tela convertida passam a fixar o tema antes de abrir.
- Onda B, 4º lote (20/12): Alertas Ambientais e Pesquisas. Corrigido: gavetas laterais sem fundo e gaveta fechada prendendo o Tab (`.mesa-gaveta`).

### 27/11/2026
- Criado este arquivo e a seção "Continuidade entre contas e dispositivos" no `CLAUDE.md`.
