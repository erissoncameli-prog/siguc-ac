# Plano — aviso diário de CAR novo na UC, análise do polígono e redeclaração após cancelamento

Pedido do dono (20/12/2026): o gestor da UC recebe todo dia um aviso quando um CAR novo for inscrito na UC;
o sistema analisa se o polígono já existia com outro código/outro nome ou se é o mesmo, e estima a chance de ser
uma redeclaração depois de um CAR anterior ter sido cancelado. Junto: conferir se a baixa do SICAR está funcionando.

**Andamento (21/12/2026)**: Entregas 0 a 3 no ar. Linha de base da foto gravada (2.452 imóveis dentro das 9 UCs);
análise do CAR novo e aviso diário ao gestor funcionando (sino); o e-mail espera a chave do Resend
(`RESEND_API_KEY` não está nos segredos do Supabase — nenhum e-mail automático do SIGUC sai hoje). Falta só a Entrega 4
(planilha de titulares). Proxy do SICAR consertado (funções da Vercel em São Paulo, `gru1`).
---

## 1. O que já existe (levantado em 20/12/2026)

| Peça | Situação |
|---|---|
| Polígono do CAR | Só AO VIVO do WFS do SICAR (`/api/car-proxy` → `geoserver.car.gov.br`), pelo navegador. O banco não guarda nenhum polígono de CAR. |
| Cadastro com nome/CPF (`car_dados_locais`) | 53.594 imóveis, só `AT`/`PE`, **nenhum inscrito depois de 26/08/2025**, nenhum cancelado. |
| Relatório "CAR na UC" | Calcula na hora, no navegador: área na UC, zonas, titular com mais de um CAR, sobreposição entre CARs, prioridade, embargos. Não guarda nada nem compara com o dia anterior. |
| Pedido ao IMAC (migration 368) | Dossiê de cancelamento/retificação por CAR+UC, com acompanhamento. |
| Aviso automático | `monitorar-alertas` manda e-mail só de alerta DETER/foco, para chefia DEUC/DIMA + `email_contato` da UC. Nada sobre CAR. |
| Gestor da UC | **Nenhuma das 21 UCs tem gestor**: `gestor_id` vazio, `email_contato` vazio, nenhum cargo do organograma ligado a UC (`cargos.uc_id`), nenhum usuário com perfil `gestor_uc`. |
| Rotina diária de CAR | Não existe. |

Conclusão: a análise por imóvel já existe em partes, mas tudo é "foto na hora". Para dizer o que é **novo** e
**quando foi cancelado**, o sistema precisa guardar a foto de ontem — é a peça que falta.

## 2. A "baixa" do SICAR — o que foi medido (consultas feitas pelo banco, 20/12/2026)

**A leitura (download) está funcionando:**
- Acre no SICAR hoje: **63.375 imóveis** (52.685 ativos, 4.988 pendentes, 32 suspensos, 5.670 cancelados).
- Paginação consistente: o retângulo da RESEX Chico Mendes deu 7.425 imóveis em 8 páginas, **7.425 códigos distintos**,
  sem repetição nem buraco (o servidor ordena pelo identificador interno).
- Página de 1.000 imóveis com polígono = ~740 KB, longe do limite de 4,5 MB das funções da Vercel.
- Cancelado continua no WFS **com polígono** — dá para comparar o novo com o antigo.
- Não consegui testar o proxy da Vercel de ponta a ponta (o domínio de produção é bloqueado nesta sessão); o código do
  proxy não mudou e o servidor do SICAR por trás responde normalmente.

**Problemas encontrados:**
1. **A data de cancelamento que o sistema mostra está errada para muitos casos.** Os relatórios usam
   `data_atualizacao` do SICAR como "Cancelado em". Em 04/12/2026 houve uma atualização em massa: **923 imóveis com o
   mesmo carimbo no mesmo milissegundo** (15:12:22.333) e **27.484 imóveis (43% do estado) atualizados depois disso**.
   Exemplo real: CAR de 2017, cancelado, aparece com "última atualização" 04/12/2026 — o relatório diria "cancelado em
   04/12/2026". O SICAR não publica a data do cancelamento; esse campo muda por qualquer reprocessamento.
2. **A planilha local está 15 meses atrasada**: 9.781 imóveis a menos que o SICAR, nenhum depois de 26/08/2025 e
   nenhum cancelado. Consequência: busca por nome/CPF no mapa não acha CAR recente; "mesmo titular" e "outro nome" são
   impossíveis para CAR novo; "Ver titular" volta vazio. (Os 8.110 inscritos em 2026 não têm nome no sistema.)
3. **Armadilhas para a rotina nova** (não afetam a tela de hoje):
   - A contagem em XML (`resultType=hits`) para em **10.000** — o Acre inteiro diz 10.000. A contagem em JSON
     (`totalFeatures`) está certa (63.375). Nunca usar `hits`.
   - Filtro espacial dentro do `CQL_FILTER` usa a ordem **latitude, longitude** (camada em EPSG:4674): em lon/lat devolve
     **zero sem erro** (testado: 0 × 7.425 no mesmo retângulo). O `BBOX=` do pedido (que a tela usa) está certo em lon/lat.
4. Menor: no Mapa, todas as páginas de uma UC são pedidas ao mesmo tempo e uma página que falha derruba a carga
   inteira (o relatório já faz 3 por vez). Ajuste simples, entra na Fase 1.

Volume para dimensionar: **78 CARs inscritos no Acre nos últimos 30 dias**; 8.110 em 2026; no retângulo da Chico Mendes,
1.054 nos últimos 12 meses (retângulo, então inclui entorno). Ou seja: poucos por dia — o aviso diário é leve.

## 3. Proposta

### Fase 1 — Foto diária do SICAR (a base de tudo)

- Tabela `car_sicar_imoveis` (1 linha por código): situação, datas do SICAR, área, tipo, município, módulos fiscais,
  polígono (PostGIS), **`primeiro_visto_em`**, **`situacao_desde`** (dia em que o SIGUC viu a situação mudar),
  `ultimo_visto_em`, `sumiu_em`. Guarda os imóveis que tocam alguma UC, zona de amortecimento ou um entorno (a definir).
- Tabela `car_sicar_eventos` (só inclusão): `novo`, `cancelado`, `reativado`, `situacao_mudou`, `poligono_mudou`,
  `sumiu`. É daqui que sai a **data de cancelamento observada** — confiável dali em diante, com a ressalva escrita
  "cancelado entre <foto anterior> e <foto>". Cancelamento anterior à 1ª foto = "antes de <data da 1ª foto>".
- **Quem baixa**: script no GitHub Actions (`scripts/car_sicar_foto.py` + `.github/workflows/car-sicar.yml`), no
  molde do `embargos.yml`/`terraclass-uc.yml`. Não pelo `pg_net`: polígono de camada vetorial grande pelo banco já
  derrubou a produção 3 vezes (regra do `CLAUDE.md`). Nem Edge Function (limite de 2 s de CPU).
  - Diário: só o que mudou — `dat_criacao` ou `data_atualizacao` desde a última foto (menos 2 dias de folga), primeiro
    só atributos; polígono só dos códigos novos ou que caem nas áreas monitoradas.
  - Semanal: reconciliação completa das áreas monitoradas (pega imóvel que sumiu ou mudou de desenho).
  - Travas como as do Meio Físico/TerraClass: contagem baixada = `totalFeatures` ou nada é gravado; `--autoteste` sem rede.
- **1ª carga = linha de base, sem aviso** (senão o gestor recebe milhares de "novos").
- Ajuste no Mapa: páginas do CAR 3 por vez e página com erro repetida uma vez.

### Fase 2 — Análise do CAR novo (no banco, PostGIS, um lugar só)

Para cada `novo` que toca UC/zona, `car_analisar_novo(cod)` grava em `car_novos_analise`:

1. **Onde cai**: área e % na UC e na zona de amortecimento, zonas de manejo atingidas (mesma regra de zona por código
   da UC do relatório "CAR na UC").
2. **O polígono já existia?** Compara com todo CAR (qualquer situação) que toca o novo:
   - `mesmo desenho` — IoU ≥ 0,95 (área em comum ÷ área da união);
   - `desenho retificado` — IoU 0,80–0,95;
   - `sobreposição` — parte em comum ≥ 10% de um dos dois;
   - com a situação do outro (ativo = duplicidade; cancelado = candidato a redeclaração).
3. **Mesmo nome ou outro nome?** Nome do imóvel e titular comparados **no banco** (documento nunca sai; nome por
   semelhança sem acento). Resultado: `mesmo titular` / `outro titular` / `não dá para saber` (sem cadastro local).
   Hoje quase todo CAR novo cai em "não dá para saber" — depende da Fase 4.
4. **Chance de redeclaração após cancelamento** — classe **Alta / Média / Baixa com os motivos escritos**, nunca um
   número solto (mesmo padrão da "Prioridade" do CAR na UC). Pontos:
   - desenho igual ou retificado a um CAR **cancelado** (obrigatório para passar de Baixa);
   - tempo entre o cancelamento e a nova inscrição (≤ 30 dias pesa muito; até 180 dias, médio; data desconhecida
     rebaixa a confiança e o texto diz isso);
   - mesmo município, mesmo tipo (IRU/AST/PCT), área parecida (±10%);
   - mesmo titular confirma redeclaração; **outro titular** vira outro achado: "mesmo terreno declarado por outra pessoa"
     (venda, herança ou ocupação — sinal a conferir, não acusação).
   - **Antes de fixar os limiares**, rodar a regra no passado (CARs inscritos em UC em 2025–2026 × cancelados que se
     sobrepõem) e mostrar a distribuição ao dono — limiar medido, não arbitrado (como o k = 3 da Água).
5. Situação legal (enquadramento por categoria da UC) continua no relatório "CAR na UC"; o aviso só leva o link.

### Fase 3 — O aviso diário

- **Um resumo por UC por dia** (nunca um e-mail por CAR), só quando houver novidade: lista dos CARs novos com código,
  área, % na UC, classe de redeclaração e motivo; link para o relatório da UC já filtrado e para o imóvel no mapa.
- Canais: sino (`notificacoes`, tipo próprio `car` — migration separada por ser valor novo de enum) + e-mail (Resend,
  o mesmo da `monitorar-alertas`). Horário sugerido: depois da foto do dia.
- **E-mail sem nome nem CPF** (LGPD): só código, área, município e classificação. Nome do titular só dentro do sistema,
  pela consulta que já registra o acesso (`car_consultar_local`).
- Destinatários: gestor da UC + substituto; enquanto a UC não tiver gestor, a chefia do DEUC (ver pergunta 1).
- Na tela: filtro "Novos (últimos N dias)" no "CAR na UC" e fila "CARs novos" no Painel do Gestor com
  "Analisado / Sem providência / Pedir ao IMAC" — este último abre o dossiê que já existe (migration 368).
- Opcional no mesmo resumo: CARs da UC **cancelados** naquele dia (a "baixa" vista pelo SIGUC).
- ROPA TRAT-013 atualizado (rotina nova, aviso, destinatários).

### Fase 4 — Atualizar o cadastro de titulares

Sem nome e documento dos CARs novos, a pergunta "outro nome?" não tem resposta. O WFS público não traz titular.
Proposta: tela de envio da planilha exportada pela SEMA (mesmas regras de hoje — documento mascarado no servidor),
com relatório do que entrou, mudou e saiu. Depende de saber de onde a planilha atual veio (pergunta 5).

### Também a corrigir (independente do resto)

"Cancelado em" nos dois relatórios (`carucSituacaoAtual`/`_relSituacaoAtual`): trocar por "última atualização no
SICAR" sem chamar de data de cancelamento e, depois da Fase 1, usar a data observada. Pequeno, pode ir já.

## 4. Ordem e tamanho

| Entrega | Conteúdo |
|---|---|
| 0 | Rótulo de cancelamento corrigido + ajuste das páginas no Mapa. |
| 1 | Migration das 2 tabelas + script + workflow + linha de base. |
| 2 | `car_analisar_novo` + teste da regra no histórico + conversa sobre os limiares. |
| 3 | Aviso (sino + e-mail), filtro e fila na tela, ROPA. |
| 4 | Envio da planilha de titulares (quando a origem estiver definida). |

## 5. Decisões do dono (20/12/2026)

1. **Só as UCs estaduais** (9) e **só dentro da UC** — sem zona de amortecimento, sem entorno, sem as federais e a municipal.
2. **Os gestores já existem** — estão em `data/uc_detalhes.json` (nome, cargo, portaria) e os 6 têm conta ativa no
   SIGUC (perfil `gestor`). Só não estavam ligados à UC no banco (`unidades_conservacao.gestor_id` vazio):

   | UC | Gestor(a) | Portaria |
   |---|---|---|
   | UC-008 Parque Estadual Chandless | Jomara Katrine Vitoriano de Souza | SEMA nº 104, 30/04/2025 |
   | UC-009 APA Lago do Amapá | Samyr Vieira de Farias | SEMAPI nº 224, 09/08/2023 |
   | UC-012 APA Igarapé São Francisco | Ricardo Antônio de Andrade Plácido | SEMAPI nº 130, 11/05/2023 |
   | UC-016 FE do Antimary | Átila de Araújo Magalhães | SEMA nº 160, 22/07/2024 |
   | UC-017 FE do Afluente | Raco Tanomaru Junior | SEMA nº 161, 16/07/2024 |
   | UC-018 FE do Mogno | Claudia Lima Silva | SEMA nº 136, 11/05/2023 |
   | UC-019 FE do Rio Liberdade | Claudia Lima Silva | SEMA nº 136, 11/05/2023 |
   | UC-020 FE do Rio Gregório | Claudia Lima Silva | SEMA nº 136, 11/05/2023 |
   | UC-021 ARIE Japiim-Pentecoste | Claudia Lima Silva | SEMA nº 166, 14/07/2025 |

   Na Fase 3, a migration grava `gestor_id` dessas 9 (casando pela conta, não pelo e-mail do arquivo), e o aviso vai
   para o `gestor_id` — trocar de gestor passa a ser editar a UC, não o arquivo. Claudia recebe um resumo só, com as 4 UCs.
3. **Planilha de titulares**: atualizar depois. Até lá, "mesmo titular / outro titular" sai como "não dá para saber"
   para CAR inscrito depois de 26/08/2025, e a classificação de redeclaração se apoia no desenho, na data e no tipo.
4. Ainda em aberto, com o padrão proposto: sino + e-mail resumido diário; "baixa" coberta nas duas leituras (seção 2).

**Achado ao procurar os gestores (LGPD)**: `data/uc_detalhes.json` é servido publicamente pelo site e traz o
**e-mail pessoal (gmail) dos 6 gestores estaduais** e telefones. A cópia que o DIMA usa já foi limpa disso. Proposta:
tirar e-mail/telefone pessoal do arquivo e deixar o contato no banco (atrás do login), na mesma entrega da Fase 3.

## 6. Limiares medidos (Entrega 2, 21/12/2026)

Rodada sobre os **726 CARs inscritos nas 9 UCs desde 2025** contra todos os CARs mais antigos da foto (sem AST, que é
assentamento: lote dentro de PA é esperado e não conta):

| Coincidência com um CAR **cancelado** (área comum ÷ união) | CARs novos |
|---|---|
| ≥ 95% (mesmo desenho) | 77 |
| 80–95% (desenho com ajustes) | 36 |
| 50–80% | 63 |

Os pares ≥ 80% com cancelado estão **todos no mesmo município**. Só 10 deles tinham os dois titulares no cadastro
local — nenhum com o mesmo documento (indício de venda/ocupação, a conferir), o resto "não dá para saber".

Regra fixada (`car_sicar_comparar`, migration 379): **Alta** = coincidência ≥ 80% com cancelado, mesmo tipo e mesmo
município, ou Média com cancelamento observado até 30 dias antes; **Média** = ≥ 80% com tipo/município diferente,
50–80%, ou metade da área de um dentro do outro; **Baixa** = o resto. Resultado no histórico: 107 alta, 168 média,
451 baixa. Coincidência ≥ 80% com CAR ainda ativo vira "possível duplicidade" (motivo à parte, não muda a classe).

## 7. O que foi entregue na Entrega 3

- `gestor_id` gravado nas 9 UCs (casado pela conta). UC sem gestor → chefia do DEUC.
- Aviso: uma notificação por UC por foto (`notificacoes.tipo = 'car'`, Painel do Gestor mostra a tabela dos CARs e
  o link para o relatório já filtrado); e-mail por pessoa (Claudia recebe as 4 UCs num só), pela fila
  `car_sicar_avisos_email` + Edge Function `car-aviso-diario` (cron `car-aviso-email`, de hora em hora, só com pendência).
- "CAR na UC": filtro "CAR novo (foto diária)", marca na linha com o motivo, ponto de atenção "Possível redeclaração",
  coluna no Excel/CSV, link `relatorios.html?uc=<id>&novos=1#car`.
- `data/uc_detalhes.json` sem e-mail pessoal nem celular (11 e-mails e 4 celulares saíram; ficaram só e-mails
  `.gov.br` e telefones fixos). O histórico do git ainda guarda as versões antigas.
- ROPA TRAT-013 atualizado (379c).
