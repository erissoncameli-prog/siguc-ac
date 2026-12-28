# Biomonitor — cálculos de ovos e filhotes (mapa de fontes e regra de atualização)

Este documento existe para UMA coisa: impedir que um cálculo novo sobre
ovos/filhotes entre numa tela do Biomonitor e não chegue às outras —
o mesmo problema encontrado e corrigido na migration `320_biomonitor_
unifica_ovos_filhotes.sql` (24/08/2026). Leia isto ANTES de mexer em
qualquer cálculo de postura, eclosão, descarte, predação ou berçário.

## O que foi corrigido nessa entrega (histórico, para contexto)

1. **Bug real, não só lacuna**: `vw_descartes_ovos` nunca expunha a
   coluna `causa` (existe em `descartes_ovos` desde a migration 123).
   `relatorios-biomonitor.html` já fazia
   `db.from('vw_descartes_ovos').select('motivo,causa,qtd')` — erro
   `42703` (coluna não existe), a chamada falhava inteira, e a seção
   "Descarte de ovos por causa" do relatório sempre voltava zerada,
   em silêncio (sem toast, sem erro visível). Corrigido: `causa`
   adicionada à view (ao FINAL da lista de colunas — `CREATE OR
   REPLACE VIEW` não aceita reordenar uma view existente, só
   acrescentar).
2. `bio_relatorio_completo` recalculava "ovos viáveis" com uma fórmula
   própria em vez de reusar `vw_ninho_ovos` (a view canônica desde a
   124) — unificado, e ganhou a quebra por causa fina (alagamento/
   erosão/humana) que só existia na view.
3. `bio_analise_detalhada.perdas` somava direto de `visitas_ninho`,
   ignorando descartes lançados fora da etapa "visita" — trocado para
   somar de `descartes_ovos.causa` (mesma base de `vw_ninho_ovos`).
4. `bio_analise_praias` contava "eclodidos" só por
   `status='eclodido'`, sem `em_bercario`/`soltado` — padronizado com
   o resto do sistema (regra desde a migration 146).
5. `bio_dados_aba` recalculava mortalidade de berçário na mão, sem o
   piso "nunca menor que o confirmado na soltura" que
   `vw_lotes_bercario_mortalidade` já garante — unificado para ler a
   view.
6. Campos que só existiam em `bio_analise_detalhada` (Análise
   Científica) e nunca chegavam a `bio_relatorio_completo` (relatório
   web + PDFs): `taxa_mortalidade_embrionaria_pct`, descartes por
   etapa, ninhos destruídos por causa, predação por fase. E
   `total_filhotes_vivos_liquido`, que o backend já calculava desde a
   133/150 mas nenhuma tela mostrava — agora exibido no relatório web.
7. `vw_ninhos_validacao` (fonte do PDF por ninho e da tela de
   validação) ganhou as mesmas 3 taxas científicas
   (`taxa_eclosao_pct`/`taxa_fertilidade_pct`/`eficiencia_ninho_pct`)
   calculadas por ninho individual, e a quebra fina de perda
   (`ovos_perda_alagamento`/`ovos_perda_erosao`/`ovos_perda_humana`).

## As 4 fontes de dado — nunca confundir

| Fonte (tabela) | O que registra | View/RPC que agrega |
|---|---|---|
| `ninhos_quelonios` | postura, íntegros, descartados (contagem bruta) | `vw_ninhos_validacao`, `bio_relatorio_completo` |
| `eclosoes_ninho` | filhotes vivos/mortos, ovos não nascidos, predação na eclosão | idem |
| `descartes_ovos` (+ `visitas_ninho`, que alimenta `descartes_ovos` por trigger) | perda de ovos por causa fina (`causa`: predacao/alagamento/erosao/humana) e por etapa (`etapa`: registro/visita/eclosao) | `vw_ninho_ovos` **(canônica)**, `vw_descartes_ovos` (consulta direta do cliente) |
| `filhotes_bercario` (indivíduo) / `ocorrencias_bercario` (lote agregado) / `solturas_filhotes.mortalidade` (legado) | mortalidade e biometria em berçário | `vw_lotes_bercario_mortalidade` **(canônica)**, `vw_filhotes_bercario`, `vw_bercarios_resumo` |

**Regra: "ovos viáveis/perdidos" só tem UMA fórmula, em `vw_ninho_ovos`
(migration 124)**:
```
viaveis = postura − Σ descartes_ovos.qtd (qualquer etapa)
```
Qualquer RPC/view que precise desse número faz `LEFT JOIN vw_ninho_ovos`
— nunca refaz a soma. Isso é o que a migration 320 corrigiu em
`bio_relatorio_completo` (que tinha uma segunda implementação da mesma
conta).

**Regra: "mortalidade em berçário" só tem UMA fórmula, em
`vw_lotes_bercario_mortalidade` (migration 133)**: individual
(`filhotes_bercario.status='morto'`) se o lote tem filhotes rastreados,
senão `ocorrencias_bercario` agregada, nunca abaixo do que já foi
confirmado em `solturas_filhotes.mortalidade`. Qualquer RPC que precise
desse número faz `JOIN vw_lotes_bercario_mortalidade` — nunca soma
`filhotes_bercario`/`ocorrencias_bercario` na mão.

**Regra: "taxa de eclosão" só tem UMA fórmula, em `vw_ninho_eclosao`
(migration 443)**, só para ninho aberto:
```
incubados   = o maior entre viáveis e (vivos + mortos + não nascidos)
taxa        = vivos ÷ incubados
sem_destino = viáveis − (vivos + mortos + não nascidos)
```
`taxa_eclosao_pct` significa isso em toda RPC e view. Era vivos ÷ contados,
que ignorava ovo sem destino anotado (70,5% × 66,9% em 2026).

**Ninho em que a contagem não fecha** = `vw_ninho_eclosao.a_conferir`
(migration 444): `sem_destino` diferente de zero e ninguém conferiu ainda.
Resolve-se na Validação de Ninhos, em **Corrigir nascimento**
(`biomonitor_corrigir_nascimento`). Corrigir os vivos soma a mesma diferença
no lote do berçário e na soltura do ninho, porque os três guardam o mesmo
filhote. Quando os números estavam certos, a pessoa salva sem mudar e diz o
motivo: a diferença fica aceita e o ninho sai da lista.

**Regra: o resultado da temporada sai de `bio_taxas_temporada()`
(migration 443)**, e a tela só desenha (`bioTaxasHTML`/`bioTaxasResumo`, em
`js/biomonitor-fechamento.js`):

| Número | Conta | 2026/2027 |
|---|---|---|
| Ovos que viraram filhote | (contados + estimados) ÷ ovos postos, todos os ninhos | 52,2% (6.500 de 12.451) |
| Ninhos com filhote | contados + estimados ÷ todos os ninhos | cerca de 75,7% (430 de 568) |
| Ninhos predados | registrados + estimados ÷ todos os ninhos | 8,8% (50 de 568) |
| Só os ninhos conferidos | vivos ÷ incubados, nos ninhos abertos | 66,9% (147 ninhos) |

- Estimativa de ninhos com filhote, por praia berçário: filhotes estimados ÷
  média de filhotes por ninho aberto que teve filhote (15,1 em 2026), sem
  passar dos ninhos encerrados que não foram predados. O piso supõe que todos
  os ovos desses ninhos nasceram; o teto, que só os predados falharam. A tela
  mostra sempre a faixa (60% a 90,8%).
- O destino dos ovos soma sempre a postura. O que não fecha aparece como
  "Diferença de contagem", nunca escondido.
- `temporada` nula tem `motivo`: `em_andamento` (há ninho sem desfecho) ou
  `recorte` (o filtro corta ninhos encerrados, que só têm total por praia
  berçário). Nunca calcular por fora nesses casos.
- A divisão do total entre as duas praias berçário é proporcional aos ovos:
  as taxas de cada uma não servem para comparar as praias.
- Filtro por praia: entram os ninhos achados nela e os que ela recebeu, em
  todos os relatórios.
- Ninho com `sem_destino` diferente de zero vai para a lista "Contagem não
  fecha" da Validação de Ninhos. Nenhum número é mudado sozinho.

## Onde cada cálculo deve aparecer (checklist de "todas as telas")

Cálculo relacionado a ovos/filhotes tem, no mínimo, estas superfícies —
**ao adicionar um cálculo novo, marque explicitamente quais destas
foram tocadas antes de considerar a tarefa concluída**:

- [ ] **App de campo** (`pages/biomonitor.html` → `js/biomonitor-quelonios.js`,
  RPC `bio_dados_aba`) — o que o monitor vê na aba Dados.
- [ ] **Mesa/admin** (`pages/admin-biomonitor.html`, view
  `vw_praias_biomonitor`) — dashboard por praia.
- [ ] **Relatório web** (`pages/relatorios-biomonitor.html`, RPC
  `bio_relatorio_completo`) — é o relatório "oficial" da mesa, com
  filtro completo (temporada/programa/UC/praia/localização).
- [ ] **PDF por ninho** (`js/biomonitor-relatorio-ninho.js`, lido de
  `vw_ninhos_validacao`) — ficha individual, usada também pela ficha
  de campo resumida (`js/biomonitor-relatorio-campo.js`) e pela tela
  de validação (`pages/biomonitor-validacao.html`).
- [ ] **Análise Científica** (`pages/analise-cientifica-biomonitor.html`
  → `js/biomonitor-analise.js`/`biomonitor-analise-comparativa.js`, RPCs
  `bio_analise_cientifica`/`bio_analise_detalhada`/`bio_analise_praias`)
  — a mais granular; historicamente ganha os cálculos NOVOS primeiro
  e demora a chegar às outras — foi exatamente essa demora que gerou
  o problema corrigido nesta entrega.
- [ ] **Tela de Berçários** (`pages/biomonitor-bercarios.html`) — só se
  o cálculo for específico de mortalidade/biometria em berçário.

Um cálculo que nasce só na Análise Científica (a mais fácil de estender,
por ser a mais recente e a mais lida por completo) é o padrão de falha
mais comum aqui — ela tende a "puxar na frente" e as outras telas ficam
para trás. Ao adicionar algo lá, pare e pergunte: isso também deveria
estar no relatório oficial (`bio_relatorio_completo`) e no PDF por
ninho? Normalmente sim.

## Regra permanente

1. **Nunca reimplementar uma fórmula de ovos/filhotes numa RPC ou view
   nova.** Se a conta já existe em `vw_ninho_ovos` (viáveis/perdas) ou
   `vw_lotes_bercario_mortalidade` (mortalidade em berçário), faça
   `JOIN`. Se a conta é nova, crie-a UMA vez (view ou função SQL) e
   reuse — nunca em JavaScript, nunca copiada em duas RPCs.
2. **Toda RPC que devolve JSON com campos de ovos/filhotes usa o MESMO
   nome de chave em todas as RPCs** (ex.: `taxa_eclosao_pct`,
   `total_ovos_viaveis`) — divergência de nome entre `bio_dados_aba` e
   `bio_relatorio_completo` já causou confusão (ver D6 no diagnóstico
   original desta entrega, no histórico do chat).
3. **Ao criar uma coluna nova numa view existente
   (`vw_ninhos_validacao`, `vw_descartes_ovos`, `vw_ninho_ovos`), ela
   entra SEMPRE ao final da lista de colunas.** `CREATE OR REPLACE
   VIEW` rejeita com erro `42P16` qualquer tentativa de inserir uma
   coluna no meio ou reordenar — mesma lição já documentada no
   CLAUDE.md para `DROP FUNCTION` antes de mudar assinatura de RPC.
4. **Ao adicionar um cálculo em `bio_analise_detalhada` (Análise
   Científica), pergunte explicitamente se `bio_relatorio_completo`
   (relatório oficial) e `vw_ninhos_validacao`/PDF por ninho também
   precisam dele.** Não é automático — mas é o ponto onde esta
   entrega encontrou a maior divergência.
5. **Testar a query do cliente contra o schema real antes de assumir
   que "existe".** O bug do item 1 (coluna `causa` ausente da view)
   só foi encontrado rodando a query de verdade contra produção
   (`SELECT causa FROM vw_descartes_ovos` → erro), não lendo o código.
   Uma chamada Supabase que falha (`.select()` com coluna inexistente)
   não lança exceção JS visível — só devolve `data: null, error: {...}`
   e, se o código não checa `error` explicitamente (como não checava
   aqui), o card/seção fica silenciosamente vazio.
6. **Nova migration que mexa em `descartes_ovos`, `eclosoes_ninho`,
   `ninhos_quelonios` (campos de ovos), `filhotes_bercario` ou
   `ocorrencias_bercario`**: releia a checklist acima antes de aplicar
   — é sinal de que um cálculo de ovos/filhotes está mudando e as
   superfícies precisam ser revisadas juntas.

## Eclosão creditada à praia de DESTINO (migrations 333/334/335)

Regra de negócio (pedido do usuário): num ninho transferido, a
**nidificação/postura** é da praia de ORIGEM (`praia_id`) e a
**eclosão/filhotes/taxa de eclosão** é da praia onde ele EFETIVAMENTE
incubou e eclodiu = praia ATUAL (`praia_atual_id`, o berçário/praia
experimental). A praia que transferiu mantém o ninho na contagem de
desova (rastreabilidade), mas NÃO recebe crédito de eclosão por ele; o
berçário recebe. Ninho nunca transferido tem `praia_atual_id =
praia_id`, então nada muda.

- **Padrão de implementação** (o mesmo em toda superfície): nidificação
  agregada por `praia_id`; eclosão (filhotes vivos/mortos, ovos não
  nascidos, taxa de eclosão, `ninhos_eclodidos`, predação na eclosão)
  agregada por `praia_atual_id`. Onde o ninho "aparece nas duas"
  (contagem/mapa), a linha de origem não conta eclosão e a de destino
  não conta nidificação. Campo novo `ninhos_recebidos` por praia.
- **Filtro de praia**: `praia_id = P OR praia_atual_id = P` (transferido
  aparece ao filtrar a praia de destino). Nos KPIs globais sem filtro de
  praia o resultado é IDÊNTICO ao anterior (as flags
  `conta_nidif`/`conta_ecl` são ambas verdadeiras).
- **Superfícies tocadas** (checklist acima):
  - [x] Mapa da mesa — `bio_mapa_praias` (333 fez aparecer nas duas; 335
    passou a creditar eclosão só ao destino).
  - [x] Mesa/admin — `vw_praias_biomonitor` (335): eclosão por
    `praia_atual_id`; nidificação/ovos pela origem. `security_invoker`
    reaplicado após o replace.
  - [x] Relatório oficial — `bio_relatorio_completo` (334): quebra "Por
    Praia" separa nidificação × eclosão (FULL OUTER JOIN origem/atual);
    coluna "Receb." na tabela de `relatorios-biomonitor.html`.
  - [x] Análise Científica — `bio_analise_praias` (335) + coluna
    "Receb." em `js/biomonitor-analise.js`.
  - [x] Painel de praias — `bio_dashboard_praias` (335).
  - **PDF por ninho / `vw_ninhos_validacao`**: é POR NINHO (mostra
    `praia_nome` de origem + `praia_atual_nome`), então a taxa individual
    já é a do próprio ninho — não há atribuição por praia a corrigir.
  - **`bio_analise_detalhada`**: taxas GLOBAIS do recorte (um ninho conta
    uma vez), não uma quebra por praia — não precisou de atribuição.
  - [x] **App, aba Dados — `bio_dados_aba`: já correto, sem mudança.**
    Conferido: NÃO tem taxa de eclosão *por praia* (o único "por praia" é
    `top_praias`, contagem de ninhos pela ORIGEM); as taxas de eclosão são
    agregadas no NÍVEL DO GRUPO. Um ninho transferido mantém seu
    `grupo_id` de origem, então sua eclosão (onde quer que tenha ocorrido)
    já entra no total do grupo dono do ninho. O berçário é escopado pelo
    grupo em duas frentes independentes, e por isso **um grupo nunca vê o
    berçário de outro** (regra de negócio: grupos cobrem grandes áreas e
    não compartilham berçário):
      · `bio_dados_aba` filtra ninhos por `n.grupo_id = v_grupo_id`;
      · os lotes de berçário são filtrados por `l.grupo_id = v_grupo_id`,
        e `lotes_bercario.grupo_id` é derivado por trigger
        (`trg_lotes_bercario_derivar_grupo`) do grupo do MONITOR que deu
        entrada no lote — não do berçário (a tabela `bercarios` nem tem
        `grupo_id`; as praias experimentais têm `grupo_id` NULL).
    Não havia atribuição por praia a mudar aqui — a ressalva anterior
    (de que creditar à praia atual poderia puxar berçário de outro grupo)
    partiu da suposição errada de que esta RPC tinha quebra de eclosão por
    praia como as de mesa. Não tem.
- **Timeline de ocorrências do ninho** (`js/biomonitor-timeline.js`): a
  transferência passou a mostrar a placa que o ninho recebeu no destino
  (`numero_atual` de `vw_transferencias_praia`), não só o nome da praia —
  "Transferido → {praia} · nº {numero_atual}". `pwa/sw.js`: biomonitor
  v51 → v52.

## Postura de ovos por ESTIMATIVA (migration 322, 25/08/2026)

Pedido do usuário: em noite de volume alto de ninhos, nem sempre dá
para contar ovo a ovo — o monitor precisa poder ESTIMAR a postura no
cadastro e corrigir depois, sem que a divergência seja tratada como
erro. `ninhos_quelonios.contagem_ovos_metodo` (enum `contado` |
`estimado` | `confirmado_eclosao`) marca a origem do número — mesmo
padrão de `dist_rio_metodo` ('tracker'/'estimativa', mig. 074).
Decisões confirmadas com o usuário: (1) a transferência TAMBÉM corrige
a postura estimada, não só a eclosão; (2) a correção é oferecida com
UM toque, valor apurado pré-preenchido, nunca automática; (3) ninhos
cadastrados antes desta migration ficam `contado` (default da coluna,
sem UPDATE em massa por suposição).

- **A correção viaja DENTRO do evento** (`eclosoes_ninho.postura_
  corrigida` / `transferencias_ninho.postura_corrigida`), aplicada por
  trigger `AFTER INSERT` no ninho — nunca um segundo `.update()` do
  cliente, que poderia falhar sozinho na fila offline (mesmo cuidado
  do checklist DVIR do Frota, migration 204). `qtd_ovos_estimado_
  original` preserva o número ORIGINAL para sempre — é a base do
  cálculo de viés (`bio_relatorio_postura_estimada`), usado para
  calibrar o método de estimativa entre temporadas.
- **Trigger só corrige ninho `estimado`/`confirmado_eclosao`** — nunca
  toca um ninho `contado`: ali, exceder os viáveis continua sendo
  alerta de inconsistência de verdade (`confirm()` de sempre), não uma
  correção esperada.
- **Nada bloqueia no app** para ninho estimado — nem na eclosão
  (confirm() de excesso desligado) nem na transferência (limite de
  ovos deixa de ser hard block) — mesma regra "nada impede o trabalho
  de campo" do LGPD de campo.
- **Achado ao aplicar**: `CREATE OR REPLACE VIEW` em `vw_ninhos_
  validacao`/`vw_praias_biomonitor` (reconstruídas do `pg_get_viewdef()`
  real de produção, mesma lição da 321) apagou o `security_invoker=true`
  que as duas já tinham (mig. 165) — reloption não é preservado pelo
  replace. Corrigido com `ALTER VIEW ... SET (security_invoker=true)`
  logo em seguida, no mesmo arquivo. E a RPC nova
  (`bio_relatorio_postura_estimada`) nasceu com `EXECUTE` ainda em
  `PUBLIC` (grant padrão do Postgres em função nova — `REVOKE ... FROM
  anon` sozinho não fecha isso, é `PUBLIC` que precisa ser revogado).
  Os dois vistos no advisor de segurança logo após aplicar, corrigidos
  na mesma entrega. Vale para qualquer `CREATE OR REPLACE VIEW`/função
  nova futura neste projeto.
- Checklist de superfícies tocadas: app de campo (chips Contado/
  Estimado no cadastro, confirmação com um toque na eclosão,
  `bio_dados_aba` com contadores), mesa/admin (`vw_praias_biomonitor`,
  popup do mapa), relatório oficial (`bio_relatorio_postura_estimada`,
  bloco "Postura estimada — acompanhamento"), PDF por ninho + tela de
  validação (`vw_ninhos_validacao`). **Análise Científica
  (`bio_analise_detalhada`/`bio_analise_praias`) ficou de fora desta
  entrega** — pendência registrada aqui, não esquecimento: ao estendê-la,
  seguir o mesmo padrão (`n.contagem_ovos_metodo`, já disponível na
  view canônica).
- `pwa/sw.js`: biomonitor v35 → v36.

## Fechamento da temporada (migration 398, 25/12/2026)

Ninho sem desfecho individual ao fim da temporada recebe status `encerrado`. Os ovos dele aparecem como "Sem registro
individual" (nunca como em incubação, não nascidos ou descartados) e ficam fora dos denominadores das taxas por ninho.
O total de filhotes soltos com a parte estimada vem só de `bio_fechamento_temporada()`; `total_filhotes_vivos` e as
solturas continuam sendo apenas o que foi contado.
