# Acesso por organograma — arquitetura de permissão do SIGUC

Status: infraestrutura entregue (migrations 262–280); virada módulo a
módulo em andamento — ver §3.1 e §8 pro que já está ligado (Biomonitor,
Monitoramento, Netflora) e o que ficou de fora por decisão (Unidades/
Equipe/Alertas-ambientais: RLS pronta, `exige_lotacao` ainda desligado).
Levantamento original contra o banco de **produção** em 2026-08-15, não
contra o repositório.

Pedido: ligar o organograma da SEMA aos módulos (Frota, Biomonitor,
Brigadas, Água…), de modo **robusto**, servindo a **todos os módulos
futuros**, e com **mudança de organograma sem mexer no código**. Mais um
mecanismo para quem **não é do setor** poder acessar um módulo quando
houver motivo.

---

## Decisões tomadas (2026-08-15) — não reabrir

1. **Restrição por setor é o padrão.** Confirmada a leitura do §6.5: o
   acesso passa a ser concedido pela **lotação**, e o perfil vira **teto**,
   não concessão (`nivel = min(capacidade, alcance)`). A missão inclui as
   frentes 1–2 e 4, não só o credenciamento.
2. **Quem libera exceção é o super_admin.** O credenciamento (§2.3) é
   concedido **apenas por `super_admin`** — não pelo chefe da unidade dona
   do módulo. Resolve o §6.3 na versão mais restritiva, que é a certa para
   começar: `concedido_por` já fica gravado, então delegar isso a chefes
   depois é ampliar uma checagem, não redesenhar. Continua valendo tudo do
   §2.3: prazo obrigatório, justificativa obrigatória, nunca acima do teto
   do perfil, auditado, com aviso de vencimento.
3. **A virada é módulo a módulo, com impacto medido antes** (§4). Nenhuma
   entrega desta missão muda o acesso de ninguém até alguém ligar
   `exige_lotacao` num módulo específico.

Segue em aberto, e **é trabalho humano, não de código** (§6.1 e §6.2):
lotação dos 20 servidores de mesa e qual unidade é dona de cada módulo.
**Isso não bloqueia o início** — as frentes 1, 2, 3, 6 e 9 constroem o
mecanismo inteiro com `exige_lotacao = false`, sem alterar o comportamento
atual do sistema para ninguém.

---

## 1. Diagnóstico — o que o banco mostra

### 1.1 O organograma já existe. E está desligado da permissão.

> Levantamento de agosto de 2026. A estrutura de hoje é a das migrations 460 a 462 (29/12/2026): DEBIO é CBIO, DITLOG é SETLOG, DUC é DIVGUC.

`unidades_organizacionais` (25), `cargos` (25), `cargo_ocupacoes` (18),
`delegacoes_temporarias` (0) **estão em produção** — o `CLAUDE.md` ainda
lista o Módulo A como "a implementar". A árvore está montada e correta:

```
SECRETARIA
├── DIMA ──────── DEUC ── DUC ── (9 núcleos de UC) │ DIGAIS ── UGAI-ANTIMARY
│                 DEBIO ── DIVBIO
│                 DERHQA ── DIVRH
│                 DEFLOR · DESIL · JURIDICO
├── DAF ───────── DITLOG   (Transporte e Logística)
└── CIGMA
```

**Mas `nivel_efetivo()` — a função que decide todo acesso — nunca consulta
nenhuma dessas tabelas.** O organograma hoje é documentação: bonito na
tela de Estrutura Organizacional, inerte na hora de autorizar.

### 1.2 Falta a peça que liga pessoa → setor: **lotação**

`usuarios` **não tem coluna de unidade organizacional**. Tem `cargo` como
**texto livre** e `uc_id`. O único vínculo pessoa→estrutura é
`cargo_ocupacoes`, e ele modela **chefia, não lotação**: são 25 cargos
para 25 unidades — exatamente 1 por unidade, o titular. Resultado:

| | |
|---|---|
| Usuários ativos | **69** (49 brigadistas de campo + **20 de mesa**) |
| Com cargo vigente (= chefes) | **10** |
| Com `uc_id` | 5 |
| Lotações registradas | **0 — a tabela não existe** |

Ou seja: **não há como derivar "de que setor é esta pessoa" para metade da
mesa.** Cargo (quem chefia) e lotação (quem trabalha onde) são coisas
diferentes, e só a primeira está modelada. Esta é a peça que falta.

### 1.3 Hoje quem concede acesso é o PERFIL, e ele é global

`nivel_efetivo()` resolve nesta ordem: super_admin → override individual →
padrão perfil×módulo → padrão perfil×grupo → sem_acesso. Nada disso conhece
setor. Consequência medida:

> `gestor` tem `editar` nos grupos **Gestão, Frota e Brigadas**.
> São **10 pessoas** que editam tudo — inclusive módulos de setores onde
> não trabalham. É exatamente o problema que motivou este pedido.

### 1.4 O buraco maior: **só 15% da superfície passa pelo catálogo**

| Políticas RLS vivas em produção | 270 |
|---|---|
| Que decidem via `pode_ver`/`pode_editar`/`nivel_efetivo` | **41 (15%)** |
| Que checam `perfil = '...'` **direto na policy** | **133 (49%)** |

**Isto reordena a missão.** Um modelo de organograma perfeito plugado em
`nivel_efetivo()` governaria 15% do sistema; nos outros 49% a regra
continuaria escrita à mão em cada policy, imune ao organograma e só
alterável por migration — o oposto de "ajustar sem mexer no código".

### 1.4b A sidebar também não usa o catálogo (correção)

Uma primeira contagem sugeriu que o cliente estava limpo ("12 checagens
`perfil === '...'` em 6 arquivos"). **Está errado, e o erro importa**: a
sidebar não compara strings — ela declara **listas de perfis** por item de
menu (`perfis: ['gestor','tecnico','super_admin']`), forma que aquela busca
não pegava.

| Itens de menu em `js/layout.js` | 39 |
|---|---|
| Com lista de perfis fixa no código | **12** |
| Consultas a `minhas_permissoes` em `layout.js` + `config.js` | **0** |

A view `minhas_permissoes`, criada justamente para o frontend, **não é
consultada por ninguém na navegação**. Ou seja: o menu inteiro é decidido
por perfil hard-coded, e mudar o organograma não mexeria em um único link.
Migrar a sidebar para `minhas_permissoes` passa a ser frente própria —
sem ela, a restrição por setor valeria no banco e não apareceria na tela.

**Atualização (frente 6b, 2026-08-15) — a metade fácil está pronta, a
difícil não.** `appState.permissoes` agora é alimentado por
`minhas_permissoes` dentro de `carregarUsuario()` (js/config.js),
fail-open (`{}` se a consulta falhar — a sidebar cai para o
comportamento de sempre, nunca some por instabilidade de rede). Isso é
seguro e não muda nada visível hoje, porque `js/layout.js` ainda não lê
`appState.permissoes` — e não pude ligar essa ponta com segurança:

1. **Não existe correspondência 1:1 entre item de menu e módulo do
   catálogo.** `agua` é UMA chave no catálogo e governa SEIS itens de
   menu (agua-app/-mapa/-pontos/-laudos/-conferencia/-relatorios).
   `biomonitor-validacao`, `biomonitor-bercarios`,
   `biomonitor-equipamentos`, `admin-biomonitor`,
   `analise-cientifica-biomonitor` não têm chave própria — só a genérica
   `biomonitor` (criada na migration 263) cobre o grupo inteiro, sem
   discriminar qual item é visualização e qual é administração.
2. **Testei os 3 candidatos com match EXATO de chave**
   (`validacao-campo`, `admin-brigadas`, e o grupo `frota` inteiro) —
   nos três, o array hard-coded diverge do catálogo hoje, o mesmo
   fenômeno da frente 5:
   - `validacao-campo`: array atual = gestor/tecnico/super_admin/biologo.
     Catálogo daria acesso a chefe_departamento/diretor/gestor/gestor_uc/
     secretario/super_admin/tecnico/validador_brigada — **e não dá nada a
     biologo**, que hoje vê o link.
   - `admin-brigadas`: array atual = super_admin/gestor. Catálogo
     acrescentaria chefe_departamento/diretor/gestor_uc/secretario/
     tecnico/validador_brigada.
   - grupo `frota`: array atual tem 10 perfis incluindo `visualizador`;
     o catálogo dá `sem_acesso` a `visualizador` — o grupo sumiria da
     sidebar dele.

   Converter qualquer um dos três seria decidir, por conta própria, qual
   das duas fontes é a correta — exatamente o que a frente 5 evitou
   fazer. Fica para quando (ou se) a SEMA decidir alinhar o catálogo à
   realidade, ou vice-versa.

**Atualização (2026-08-16) — o grupo Biomonitor ligou a ponta.** Foi o
gatilho real: usuário `tecnico` sem lotação continuava vendo o grupo
inteiro na sidebar mesmo depois da migration 275 ligar
`exige_lotacao=true` só nesse módulo — o RLS já bloqueava o dado, mas o
menu mentia sobre o que a pessoa podia fazer. Diferente dos 3 candidatos
acima, `biomonitor` tem match exato catálogo×sidebar (migration 263 criou
a chave já cobrindo o grupo inteiro, sem os `perfis:` antigos discordando
de nada) — por isso foi o primeiro a sair do papel. `js/layout.js` ganhou
`grupo.modulo` (só no grupo Biomonitor, os outros ficam como estavam): se
`appState.permissoes[grupo.modulo] === 'sem_acesso'`, o grupo inteiro some
da sidebar, por cima dos `perfis:` de cada item (mais restritivo vence).
Fail-open preservado — `appState.permissoes` vazio (rede fora do ar) não
esconde nada. Guarda: 3 testes novos em `tests/sidebar-grupos.test.js`.
`pwa/sw.js`: frota 87 → 88 (`js/layout.js` está no shell do app).
`validacao-campo`/`admin-brigadas`/`frota` continuam de fora — o drift
catálogo×realidade descrito acima não foi resolvido, converter esses às
cegas mudaria acesso de gente de verdade sem decisão humana.

### 1.5 Biomonitor: existe no sistema, **não existe no catálogo**

O módulo está no ar e é usado (`admin-biomonitor.html`,
`biomonitor-validacao`, `-bercarios`, `-equipamentos`, relatórios, app de
campo, tabelas próprias, migrations 226–230). O que **não** existe é linha
com chave `biomonitor` em `modulos` — o catálogo de permissões. Ele é
autorizado por outro caminho, e o caminho é o do §1.4:

```sql
-- policy real, em produção (grupos_biomonitor, programas_biomonitoramento,
-- temporadas_biomonitor, biomonitor_equipamentos, cautelas…)
USING (EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid()
       AND perfil = ANY (ARRAY['tecnico','gestor','super_admin'])  AND ativo))
```

Duas consequências, ambas relevantes para esta missão:

1. **Não há o que amarrar ao organograma** enquanto a chave não existir —
   `pode_ver('biomonitor')` não resolve para nada. Entrar no catálogo é
   pré-requisito, não melhoria.
2. **As policies de SELECT dessas tabelas são `USING (true)`** — qualquer
   usuário autenticado lê todo o dado do Biomonitor. Restrição por setor no
   Biomonitor exige, além do catálogo, revisar essas leituras. É o exemplo
   mais concreto do que a frente 5 (§3) tem de resolver, e vale como
   modelo para os demais módulos.

Frota (`frota`), Brigadas (`brigadas` + 3) e Água (`agua`) estão no
catálogo.

---

## 2. O modelo proposto — três eixos ortogonais

O erro de fundo hoje é usar **um** eixo (perfil) para responder **três**
perguntas diferentes. A proposta separa:

| Eixo | Pergunta | Origem | Muda quando |
|---|---|---|---|
| **Capacidade** | O que a pessoa *sabe/pode* fazer? | `perfil` (já existe) | Muda de função |
| **Alcance** | A *que* ela chega por trabalhar onde trabalha? | **lotação × organograma × módulo** | Muda de setor / muda o organograma |
| **Exceção** | O que ela pode fora do seu setor, por quanto tempo e por quê? | **credenciamento** (novo) | Caso a caso, com prazo |

E a regra que amarra tudo:

> **`nivel = min(capacidade_do_perfil, alcance_da_lotação)`, elevado por
> credenciamento vigente.**

Isto inverte o papel do perfil: hoje ele **concede**; passa a **limitar**.
Quem concede é a lotação. Um `gestor` continua sendo gestor, mas gestor
*do seu setor*. É essa inversão que resolve o pedido — e é também a parte
que exige cuidado para não trancar ninguém para fora (ver §4).

### 2.1 Peça nova 1 — `usuario_lotacoes` (pessoa → unidade)

```
usuario_id, unidade_org_id, principal boolean,
data_inicio, data_fim (NULL = vigente), portaria, observacoes
```

- **Histórico, não estado**: linha nova a cada mudança de setor; nada é
  sobrescrito. "Onde fulano estava em março?" é consultável.
- **Múltipla lotação é permitida** (uma `principal`): na prática existe
  gente servindo a dois setores, e negar isso empurraria o problema para
  as exceções.
- **Não substitui `cargo_ocupacoes`** — chefia continua sendo cargo. Quem
  ocupa cargo é automaticamente lotado na unidade do cargo (derivado, não
  digitado duas vezes).

### 2.2 Peça nova 2 — `modulo_unidades` (módulo → setor dono)

O ponto de amarração, e a resposta a "sem mexer no código":

```
modulo_id, unidade_org_id, nivel_concedido ('visualizar'|'editar'),
inclui_descendentes boolean default true, observacoes
```

Exemplos do que a SEMA preencheria (a definir com as áreas — §6):

| Módulo | Unidade dona | Efeito |
|---|---|---|
| `frota` | **DITLOG** | quem é lotado em DITLOG edita frota |
| `agua` | **DERHQA** (e DIVRH abaixo) | Recursos Hídricos edita água |
| `brigadas` | a definir (DEUC? CIGMA?) | §6 |
| biomonitor | **DEBIO** | depois de entrar no catálogo (§1.5) |

**Herança pela árvore, calculada, nunca digitada:**
- **Para baixo** — lotado em unidade *descendente* da dona herda o mesmo
  nível (DIVRH herda de DERHQA). É o que faz reorganização funcionar
  sozinha.
- **Para cima** — lotado em unidade *ancestral* da dona recebe
  `visualizar`, nunca `editar`. O diretor da DIMA enxerga o que seus
  departamentos fazem sem poder operar por eles. ("Quem manda, enxerga.")
- Um módulo pode ter **mais de uma unidade dona** (linhas múltiplas) —
  Brigadas plausivelmente é assim.

**Mudou o organograma? `UPDATE unidades_organizacionais SET pai_id = …`** e
todo o alcance se recalcula, porque a herança é derivada da árvore em
tempo de consulta. Nenhuma linha de código, nenhuma migration.

### 2.3 Peça nova 3 — `credenciamentos` (a exceção pedida)

Para quem **não é do setor** e precisa acessar assim mesmo:

```
usuario_id, modulo_id, nivel, data_inicio, data_fim NOT NULL,
justificativa NOT NULL, concedido_por, portaria, revogado_em, revogado_por
```

Decisões de desenho, todas deliberadas:

- **`data_fim` obrigatória.** Acesso de exceção que não expira sozinho vira
  acesso permanente por esquecimento — é assim que todo sistema apodrece.
  Padrão sugerido: 90 dias, renovável com um clique (que gera **linha
  nova**, não estende a antiga — o histórico mostra quantas vezes foi
  renovado).
- **`justificativa` obrigatória**, no banco.
- **Aviso de vencimento** por `pg_cron` ao concedente e ao credenciado
  (molde pronto: `frota_checar_vencimentos`, migration 205, e
  `biomonitor_checar_cautelas_vencidas`, 229 — com dedupe por `ref`).
- **Nunca eleva acima do teto do perfil** — um `visualizador` credenciado
  em Frota vê Frota; não vira editor. Exceção de *alcance*, não de
  *capacidade*.
- **Concedido apenas por `super_admin`** (decisão 2). A tabela guarda
  `concedido_por` desde o início, então estender a concessão aos chefes
  das unidades donas no futuro é ampliar uma checagem — não redesenhar.
- Toda concessão/renovação/revogação é **auditada** — e aqui a missão
  anterior encaixa: é o mesmo mecanismo de trilha desenhado em
  `docs/qualidade-agua/plano-seguranca-dados.md`, agora com um segundo
  consumidor. Vale generalizá-lo nesta missão (§5).
- Nome novo de propósito: `delegacoes_temporarias` (0 linhas, já existe)
  é sobre **substituir o titular de um cargo** — outra coisa. Não
  sobrecarregar a tabela com dois significados.

### 2.4 A nova `nivel_efetivo()` — ordem de precedência

```
0. usuário inativo                        → sem_acesso
1. super_admin                            → editar
2. credenciamento vigente                 → min(nivel, teto_do_perfil)
3. override individual (usuario_permissoes) → mantido (compatibilidade)
4. módulo NÃO exige lotação (§4)          → comportamento de hoje (perfil)
5. alcance por lotação × modulo_unidades  → min(alcance, teto_do_perfil)
6. ocupa cargo de chefia acima da unidade dona → visualizar
7.                                        → sem_acesso
```

`pode_ver`/`pode_editar` **não mudam de assinatura** — as 41 policies que
já os usam ganham o organograma de graça, sem tocar em nenhuma delas.

---

## 3. Fechar o buraco das 129 policies (frente 5 — entregue em parte, 2026-08-15)

Sem esta frente, o resto é fachada. Não é conversão às cegas — é
inventário e depois decisão caso a caso.

### 3.0 Achado que muda o plano: o catálogo e a RLS real DIVERGEM

A ideia original era "identificar tipo (a) → trocar por
`pode_ver`/`pode_editar`". Na prática, comparei — tabela a tabela — o
array de perfis hard-coded contra o que `perfil_permissoes_padrao` +
`grupo_permissoes_padrao` concedem HOJE para o módulo correspondente, e
a maioria **não bate**:

| Tabela | Array hard-coded hoje | O catálogo do módulo concederia | Efeito de converter às cegas |
|---|---|---|---|
| `documentos` | super_admin, gestor, tecnico | + assistente_admin, chefe_departamento, diretor, gestor_uc | **amplia** acesso |
| `equipe_servidores` | super_admin, gestor | + assistente_admin, chefe_departamento, diretor | **amplia** |
| `netflora_especies`/`netflora_inventarios` | tecnico, gestor, super_admin | + assistente_admin, chefe_departamento, gestor_uc | **amplia** |
| `alertas_ambientais` | super_admin, gestor | + chefe_departamento, gestor_uc | **amplia** |
| `monitoramento_indicadores` | super_admin (só) | maioria dos perfis de mesa | **amplia muito** |
| `unidades_conservacao` | super_admin, **gestor** edita | catálogo só dá **visualizar** a todos, inclusive gestor | **reduz** — gestor perderia edição |
| `camadas_mapa` | super_admin, **gestor** edita | catálogo só dá **visualizar** a todos | **reduz** |
| `config_sistema` | super_admin (só) | ninguém além de super_admin, em nenhuma via | **idêntico** ✅ |

Conclusão: `perfil_permissoes_padrao`/`grupo_permissoes_padrao` foram
povoadas quando o catálogo nasceu (migrations `perfis_v2`/
`catalogo_modulos`/`permissao_efetiva`, 18/07) com um conjunto de
padrões que **nunca foi conferido contra a RLS real** de cada tabela —
os dois sistemas evoluíram separados desde então. Isso não é specífico
desta missão: é uma dívida pré-existente que a frente 5 tornou visível
ao tentar fechá-la. Converter sem essa checagem teria introduzido bugs
de segurança reais (acesso amplo demais) ou de produto (gestor perdendo
o que já podia fazer) — silenciosamente, sem nenhum log de erro.

### 3.1 O que foi convertido nesta sessão

**`config_sistema`** (migration 268): é a única tabela onde o catálogo e
a regra real já coincidiam de saída — ninguém além de super_admin tem
qualquer nível em `configuracoes`, em nenhuma das duas fontes. Verificado
por `pode_editar('configuracoes')` simulando super_admin (`true`) e
gestor (`false`), batendo com o comportamento anterior.

**Atualização (2026-08-16) — `unidades_conservacao`, `monitoramento_registros`,
`netflora_especies`, `netflora_inventarios`, `alertas_ambientais`,
`equipe_servidores`** (migration 276): as 6 de drift confirmado no §3.0
foram convertidas — mas na direção oposta da tabela ali: em vez de
seguir o catálogo (que ampliava acesso em quase todas), **o catálogo foi
corrigido pra bater com o array de hoje**, decisão explícita do usuário
("manter só quem já edita hoje") pergunta a pergunta pelas 2 frentes de
drift (unidades: catálogo reduzia; as outras 4: catálogo ampliava).
Depois da correção, `pode_editar(chave)` devolve exatamente o mesmo
resultado do array antigo pra todo perfil — conversão sem mudar
comportamento nenhum, só o mecanismo. `monitoramento_indicadores` ficou
de fora de propósito: compartilha a chave `monitoramento` com
`monitoramento_registros`, mas hoje só `super_admin` edita (mais
restrito que o resto do módulo) — convertê-la ampliaria o cadastro de
indicadores pra gestor/tecnico, que é uma decisão à parte, não decidida.

**Achado ao ligar `exige_lotacao` (migrations 277–280) — `teto_do_perfil()`
é global por perfil, não por módulo**:

```sql
SELECT COALESCE(MAX(nivel), 'sem_acesso') FROM (
  SELECT nivel FROM perfil_permissoes_padrao WHERE perfil = p_perfil
  UNION ALL SELECT nivel FROM grupo_permissoes_padrao WHERE perfil = p_perfil
) t;
```

O teto é o nível MÁXIMO que o perfil tem em QUALQUER módulo do sistema,
não no módulo sendo avaliado. Um `tecnico` lotado no DEUC, que edita
Monitoramento/Netflora, tem teto `editar` — e esse mesmo teto se aplica
a Unidades/Equipe/Alertas Ambientais no mesmo setor, mesmo esses três
restringindo edição a `gestor`/`super_admin` hoje. Medido com a Ana
Luisa Dias de Araújo (tecnico, lotada DEUC): `vw_impacto_lotacao`-style
mostrou ela ganhando `editar` em Unidades e Equipe, que não tem hoje.
Por isso `exige_lotacao` foi ligado só em `monitoramento`/`netflora`
(migration 280) — os 2 dos 6 onde tecnico já edita hoje, sem expansão.
`unidades`/`equipe`/`alertas-ambientais` ficam com RLS convertida
(pronta, sem risco) mas `exige_lotacao=false` até esse teto virar por
módulo ou a SEMA aceitar a expansão pra técnico nesses 3. Corrigir
`teto_do_perfil()` pra ser por módulo é mudança na função central de
`nivel_efetivo()` — não decidida, fica registrada como frente futura.

**Lotação real cadastrada (migrations 277/279)**: DEUC = Átila de Araújo
Magalhães, Claudia Lima Silva, Jomara Katrine Vitoriano de Souza, Raco
Tanomaru Junior, Ricardo Antônio de Andrade Plácido, Samyr Vieira de
Farias, Ana Luisa Dias de Araújo. DERHQA = Maria Antônia Zabala de
Almeida Nobre. Marlon Castelo Branco e Quelyson Souza de Lima (perfil
`gestor` no cadastro, mas brigadistas na prática, confirmado pelo
usuário) ficaram sem lotação — perdem `editar` em Monitoramento/Netflora
por decisão explícita, mesmo efeito que teriam em qualquer módulo do
lote quando a chave for ligada.

**Água ativada logo em seguida (migration 281, mesma sessão)**: RLS já
era 100% `pode_ver`/`pode_editar` desde a Fase 2 (`agua_campanhas`,
`agua_coletas`, `agua_laboratorios`, `agua_pontos_coleta`), dono já
cadastrado (DERHQA). Impacto medido: zero "ganha", só "perde" quem não
está no DERHQA — sem o problema de teto por perfil (teto de
gestor/tecnico já batia com o que `agua` concede). Ganhou o gate de
sidebar (`grupo.modulo='agua'` em `js/layout.js`) igual ao Biomonitor,
porque leitura e escrita das tabelas de dono são as duas gated —
diferente do cluster DEUC abaixo. `pwa/sw.js`: frota 88 → 89.

**Cluster Brigadas — só a metade simples convertida (migrations 282/283,
mesma sessão)**: das 10 tabelas levantadas, só 5 têm um array único
valendo pra TODA operação (`atividades_brigada`, `brigadas`,
`brigadistas`, `equipamentos_brigada`, `equipes_brigada` — tecnico/
gestor/super_admin + `is_chefe_brigada()` preservado como OR em
`equipes_brigada`). Mesmo processo do DEUC: catálogo de `brigadas`
corrigido (tecnico estava em `visualizar`, real é `editar`;
chefe_departamento/gestor_uc/assistente_admin estavam em `editar`, real
é sem essas 3), convertido pra `pode_editar('brigadas')`, `exige_lotacao`
ligado sem expansão (mesmos 7 do DEUC + super_admin mantêm editar).
`pages/brigadas.html` **não tem link na sidebar** — sem item de menu
pra gatear, a proteção fica só na RLS.

**Atualização (2026-08-16) — 2 das 5 "complexas" eram simples de
verdade.** `atividades_campo_catalogo` (super_admin, gestor — chave
`admin-brigadas`) e `especies_fauna` (biologo, gestor, super_admin —
chave `validacao-campo`) tinham só um array DIFERENTE das outras 5 já
convertidas, não múltiplos arrays por operação. Convertidas (migration
286) com o mesmo processo seguro de sempre: catálogo de `admin-brigadas`
corrigido (chefe_departamento/gestor_uc tinham editar, hoje não editam
esta tabela — downgrade); catálogo de `validacao-campo` corrigido nas
duas pontas (faltava `biologo`, tinha chefe_departamento/gestor_uc/
validador_brigada de sobra). `exige_lotacao` NÃO ligado em nenhuma das
duas chaves ainda — só a conversão de RLS, ativação fica pra quando/se
alguém decidir o dono desses módulos.

**As 3 tabelas genuinamente complexas (`registro_fauna`,
`registro_participantes`, `registros_campo`) ficam como estão, por
decisão do usuário.** O array de perfis varia por OPERAÇÃO na mesma
tabela (`registro_fauna`: UPDATE aceita tecnico, INSERT/DELETE não;
`registro_participantes`: escrita só gestor/super_admin, leitura inclui
tecnico/biologo), e o catálogo só tem um nível por perfil/módulo — não
representa "edita X mas não Y". Opção descartada por ora: unificar as
operações primeiro (decidir se tecnico também cria/apaga fauna, não só
atualiza) pra então converter com o mesmo processo de sempre. Fica
registrado como limite do modelo atual, sem risco — continuam com o
array hard-coded de sempre, fora do organograma.

**`teto_do_perfil()` corrigido pra ser por módulo (migration 284, mesma
sessão) — destrava Unidades/Equipe/Alertas-ambientais.** A causa exata
do achado acima: `nivel_efetivo_calc()` usava `teto_do_perfil(perfil)`
— nível MÁXIMO daquele perfil em QUALQUER módulo do sistema — como teto
do alcance por lotação. Um `tecnico` lotado no DEUC (editor em
monitoramento/netflora) "vazava" `editar` pra unidades/equipe/alertas,
onde só super_admin/gestor editam hoje. Correção: novo helper
`nivel_catalogo_perfil(perfil, modulo_id, grupo)` — mesma lógica de
fallback que já existia duplicada 2x dentro de `nivel_efetivo_calc`
(`perfil_permissoes_padrao` → `grupo_permissoes_padrao` →
`sem_acesso`), agora usado também como teto no lugar do global. O teto
do **credenciamento** (`LEAST(v_cred, teto_do_perfil(...))`) foi
mantido global de propósito — é mecanismo de exceção explícita
concedida por super_admin, semântica diferente do alcance por lotação
comum.

Validado com funções-sombra ANTES de tocar na função real: comparação
`nivel_efetivo()` real × simulação nova pra TODOS os usuários ativos ×
TODOS os módulos com dono = **zero diferença no estado atual**
(nenhuma regressão nos 5 módulos já ativos). Simulação com
`exige_lotacao` forçado nos 3 módulos travados = só a Ana Luisa (única
`tecnico` lotada no DEUC) muda, de `editar` pra `visualizar`/
`sem_acesso`, batendo com o array real; nenhum gestor muda. Só depois
disso a função real foi trocada (`CREATE OR REPLACE`, mesma
assinatura), e `exige_lotacao` ligado nos 3 (migration 285). Efeito
colateral positivo: `REVOKE EXECUTE ... FROM authenticated` em
`nivel_efetivo_calc` fechou 1 aviso do advisor de segurança que já
existia (175 → 174 WARN).

Dois casos que pareciam suspeitos ao conferir o resultado e que
INVESTIGUEI antes de assumir bug: Jomara Katrine Vitoriano de Souza
aparecendo com `editar` em `monitoramento`/`netflora`/`brigadas` sem
lotação DEUC — na verdade tem CARGO num núcleo de UC (`usuario_unidades()`
inclui cargo, não só lotação) que é descendente do DEUC na árvore,
herdando o nível por `alcance_por_lotacao()` (regra documentada no
§1.4, não bug). Glauco Feitosa com `editar` em `agua` sem eu ter
cadastrado nada — lotação real, criada pelo próprio usuário direto na
tela de Estrutura Organizacional, em paralelo a esta sessão (`criado_por`
= o usuário, `criado_em` = durante a conversa). Nenhum dos dois é
consequência da migration 284.

**Frota ativado (migration 287, 2026-08-16) — decisão explícita, com
custo conhecido.** DITLOG só tinha o usuário de teste ("Teste", lotado
lá e reperfilado pra `gestor` na mesma sessão, pela própria pessoa
direto na tela) — nenhum dos 10 gestores reais que hoje editam Frota
está lotado no setor. Ligar `exige_lotacao` mesmo assim foi decisão do
usuário: os 10 perdem `editar` em Frota até serem lotados no DITLOG (ou
setor correto). RLS já era 100% `pode_ver`/`pode_editar` desde a
entrega original do módulo — não precisou de conversão, só ativação.

**Correção — sidebar do grupo Frota escondia "Solicitar Viagem" de 5
perfis (2026-08-16).** Achado ao confirmar que "todo usuário tem que
poder solicitar viagem": os DADOS já garantiam isso desde sempre
(`frota_viag_insert` é dono-do-registro — `solicitante_id = auth.uid()`
— nunca dependeu de `pode_editar('frota')`; `frota-app.html` cai
automaticamente no modo solicitante pra quem não é gestor nem
motorista). O gap era só a sidebar: o grupo `frota` tinha um array
`perfis:` que excluía `brigadista`/`biologo`/`pesquisador_externo`/
`validador_brigada`/`validador_fauna` do grupo INTEIRO, escondendo até
o link de solicitar. Removido o filtro do grupo (não dos itens) — App
Frota/Minhas Tarefas/Solicitar Viagem (sem `perfis:` próprio) ficam
visíveis a todo mundo; Agenda de Viagens/Painel/Administrar Frota
mantêm seus filtros por item, intocados — aprovação/gestão continuam
restritas. `pwa/sw.js`: frota 89 → 90. Guarda: 2 testes novos em
`tests/sidebar-grupos.test.js`.

**Ajuste após teste em produção (2026-08-16, mesmo dia) — Gestão e
Brigadas ganharam o gate de grupo afinal.** Testando com o usuário Dima
(DEBIO) real, o pedido do usuário mudou depois de ver a sidebar ao
vivo: esconder os grupos Gestão e Brigadas de Incêndio inteiros pra
quem não é do DEUC, mesmo sabendo que a leitura das tabelas continua
aberta por baixo (decisão explícita, ciente do trade-off acima). Como
nenhuma chave de Gestão cobre o grupo inteiro (são 8 chaves
independentes) e só 4 delas foram convertidas+ligadas nesta sessão
(painel-gestor/pesquisas/ocorrencias/relatorios ficaram de fora, sem
checagem de drift), o gate usa **`monitoramento`/`brigadas` como proxy
do grupo inteiro** — são as únicas chaves de cada cluster já
verificadas sem drift. Testado: some pra `sem_acesso`, aparece pra
`editar`.

**App Frota volta a exigir perfil próprio.** A abertura total do commit
anterior incluía o app inteiro (modos motorista/gestor também) — o
pedido original era só Solicitar Viagem/Minhas Tarefas. Restaurado o
array de perfis (o mesmo de antes) só no item `frota-app`; os outros
dois continuam sem filtro. `pwa/sw.js`: frota 90 → 91.

**Gate por `modulo` estendido pra ITEM, não só grupo (mesma sessão,
achado testando com o Dima de novo).** "Painel de Frota" e "Administrar
Frota" continuavam aparecendo pra ele mesmo sem lotação no DITLOG —
os arrays `perfis:` desses 2 itens (e de "Agenda de Viagens") são
pré-organograma, incluem `tecnico`/`gestor` em geral, nunca foram
atualizados quando `exige_lotacao` foi ligado em `frota`. O mecanismo
de gate (até então só em `grupo.modulo`) ganhou `item.modulo` — os 3
itens ganharam `modulo: 'frota'` junto do array de perfis que já
tinham; os dois filtros valem em AND (mais restritivo vence). Solicitar
Viagem/Minhas Tarefas continuam sem filtro nenhum. `pwa/sw.js`: frota
91 → 92.

**`tecnico` do DITLOG também aprova viagem (migration 288, mesma
sessão) — achado testando com o próprio Teste.** Depois do gate por
item, ele (tecnico, lotado DITLOG) continuava sem ver "Agenda de
Viagens" — o array `perfis:` desse item nunca incluiu `tecnico` (é
anterior à virada, aprovação sempre foi tratada como função de
gestão). Decisão do usuário: `tecnico` do DITLOG também aprova. Duas
mudanças, não só a sidebar — sem a segunda, o link apareceria mas
`pode_editar('frota')` continuaria recusando de verdade:
1. `perfis:` de `frota-viagens` ganhou `'tecnico'` — sozinho não faz
   nada, o `modulo: 'frota'` do item já barra quem não está lotado.
2. `perfil_permissoes_padrao(tecnico, frota) = 'editar'` (era
   `'visualizar'`, fallback do grupo Frota) — sem isso o teto de
   `LEAST(alcance_por_lotacao, teto)` capava em `visualizar` mesmo pra
   quem está no DITLOG. Testado: só afeta tecnico REALMENTE lotado no
   DITLOG (`alcance_por_lotacao` já barra os outros em `sem_acesso`,
   independente do teto) — os outros 6 técnicos ativos do sistema
   (DEUC/DEBIO/DERHQA/sem lotação) continuam `sem_acesso` em `frota`.
`pwa/sw.js`: frota 92 → 93. A leitura dessas 6 tabelas é aberta a qualquer autenticado
(decisão de não mexer nela) — só a escrita segue o catálogo. Esconder o
item do menu quando `permissoes[chave] === 'sem_acesso'` esconderia a
página de quem ainda pode LER normalmente (ex.: todo `tecnico` tem
`sem_acesso` no catálogo de `equipe`, mas lê `equipe_servidores` via
policy aberta hoje) — regressão de navegação sem ganho de segurança,
diferente do Biomonitor onde leitura e escrita são as duas gated pelo
mesmo `nivel_efetivo()`. O gate de sidebar só faz sentido em módulo onde
as duas camadas concordam.

### 3.2 Inventário completo — 129 policies, 77 tabelas

Classificação (script de apoio: `bool_or` sobre `usuario_id = auth.uid()`
e afins, e referência a tabelas de campo, cruzado manualmente):

**(c) Fica — app de campo ou dono do registro** (não passa por
organograma; ver §7): `alertas_quelonios`, `atividades_brigada`,
`atividades_campo_catalogo`, `bercarios`, `biometrias_individuais`,
`biomonitor_cautela_itens`, `biomonitor_cautelas`,
`biomonitor_equipamento_ocorrencias`, `brigadas`,
`brigadista_log_atividade`, `brigadista_sessoes`, `brigadistas`,
`densidade_fauna_bioma`, `descartes_ovos`, `eclosoes_ninho`,
`equipamentos_brigada`, `equipes_brigada`, `especies_fauna`,
`especies_quelonio_catalogo`, `filhotes_bercario`, `lotes_bercario`,
`monitor_bio_sessoes`, `monitores_biodiversidade`, `ninhos_quelonios`,
`ocorrencias_bercario`, `parametros_incubacao_quelonios`,
`pesquisa_documentos`, `pesquisa_emails`, `pesquisa_equipe`,
`pesquisa_historico`, `pesquisa_relatorios`, `pesquisadores`,
`pesquisas`, `praias_monitoramento`, `registro_fauna`,
`registro_participantes`, `registros_campo`, `solturas_filhotes`,
`temporada_praias`, `transferencias_ninho`, `visitas_ninho`.
Estas tabelas do domínio Biomonitor/Brigadas/Pesquisa têm regra própria
de dono (`monitores_biodiversidade.usuario_id`, `brigadistas.usuario_id`,
`pesquisadores.user_id`) OU'd com um array de perfis de mesa — o mesmo
padrão que a migration 263 tratou nas 4 tabelas de configuração do
Biomonitor. Convertê-las exigiria o MESMO cuidado por tabela que
`config_sistema` recebeu aqui (cada uma pode ter um array diferente do
catálogo do módulo) — fica como próximo lote, não settled nesta sessão.

**Sem módulo no catálogo — fora do mecanismo, por ora**: `dof_importacoes`,
`dof_transportes`, `sinaflor_asv`, `focos_calor_ac`, `car_dados_locais`,
`auditoria_acessos` (usa perfil, mas é sobre HISTÓRICO de acesso — decisão
própria), `usuarios` (tabela de identidade, hardcoded por segurança —
não candidata a conversão genérica), `cargo_ocupacoes`, `cargos`,
`delegacoes_temporarias`, `unidades_organizacionais` (chefia — já
discutido no §1.4b/§6, `gestor` tem policy própria de INSERT/UPDATE
independente do catálogo), `projetos_analise`, `ocorrencias` (tem
escopo por UC embutido na policy — `pode_editar` não modela UC, exigiria
combinar os dois eixos, fora do escopo desta frente), `notificacoes`,
`notificacoes_historico` (infraestrutura interna, não é "acesso a
módulo"), `lgpd_*` (7 tabelas — governança deliberadamente separada do
catálogo de módulos; não existe papel de "encarregado" no sistema de
permissão, ver seção LGPD do `CLAUDE.md`), `painel-gestor` (via
`projetos_analise`? não confirmado).

**(a) Candidatas a módulo, mas com DRIFT confirmado** (não convertidas —
decisão de qual conjunto de perfis é o CORRETO cabe à SEMA, não a mim):
`documentos`, `monitoramento_indicadores` (fica de fora de propósito, ver
§3.1), `camadas_mapa` (+ 3 policies redundantes na mesma tabela —
`camadas_mapa_insert/update/delete` duplicam `camadas_admin` com a mesma
expressão; consolidar é limpeza segura independente da decisão de
drift).

**(a) Convertida**: `config_sistema` ✅ (migration 268);
`unidades_conservacao`, `monitoramento_registros`, `netflora_especies`,
`netflora_inventarios`, `alertas_ambientais`, `equipe_servidores` ✅
(migration 276, 2026-08-16 — catálogo corrigido pra bater com o array de
hoje, ver §3.1). `exige_lotacao` só ligado em `monitoramento`/`netflora`
por ora (achado do teto por perfil, §3.1).

### 3.3 Regra permanente — já vale a partir de agora

*Policy nova decide acesso a módulo por `pode_ver`/`pode_editar`;
`perfil = '...'` dentro de policy é dívida técnica e precisa de
justificativa escrita.* Adicionar também: **antes de converter uma
policy EXISTENTE, comparar contra o catálogo do módulo primeiro** — a
tabela do §3.0 é o precedente do porquê.

---

## 4. Como virar a chave sem trancar a SEMA para fora

Ligar `min(perfil, lotação)` de uma vez, com **0 lotações cadastradas**,
tira o acesso de todo mundo. Por isso a adoção é **por módulo e por dado**,
não por interruptor geral:

- **`modulos.exige_lotacao boolean DEFAULT false`.** Enquanto `false`, o
  módulo se comporta exatamente como hoje. Nenhuma regressão no dia da
  migration. Módulos novos nascem `true`.
- **Ordem de adoção**: cadastrar lotações → `modulo_unidades` → rodar o
  relatório de impacto → ligar módulo a módulo, começando por **Frota**
  (dono óbvio: DITLOG; e é o módulo com mais gente de fora do setor
  mexendo hoje).
- **`vw_impacto_lotacao`** — obrigatória antes de cada virada: para o
  módulo X, lista quem **perde** e quem **ganha** acesso. Ninguém liga a
  chave às cegas.
- **Válvula de escape**: `usuario_permissoes` (override individual)
  continua funcionando acima da lotação. Se a virada pegar alguém de
  surpresa, o super_admin resolve em segundos, sem migration nem deploy.
- **Ninguém fica sem lotação por acidente**: usuário sem lotação em módulo
  `exige_lotacao` cai em `sem_acesso`, e a tela de Usuários mostra
  **"sem lotação"** em destaque, com filtro próprio. Silêncio aqui vira
  chamado de suporte.

---

## 5. Sinergia com a missão de auditoria (já planejada)

`docs/qualidade-agua/plano-seguranca-dados.md` desenhou trilha de auditoria
por trigger, com hash encadeado e selo externo, para as 4 tabelas de Água.
As tabelas desta missão (`usuario_lotacoes`, `modulo_unidades`,
`credenciamentos`) são **exatamente do tipo que exige a mesma trilha**:
mudar quem alcança o quê é tão sensível quanto mudar um resultado de
laboratório.

Recomendação: **inverter a ordem de entrega das duas missões** — construir
a trilha já genérica (é o que o plano de Água prevê: `tabela`/`registro_id`,
nada de `agua` na forma), aplicá-la a Água **e** às tabelas de permissão. A
decisão "só Água por enquanto" foi tomada quando o segundo consumidor não
existia; agora ele existe, e o custo de generalizar é `CREATE TRIGGER`.

### 5.1 Frente 7 entregue (2026-08-15) — a trilha genérica existe

Migration 269: `trilha_auditoria` (genérica, `tabela`/`registro_id`,
sem nada de específico de módulo), trigger `trilha_auditoria_registrar()`
ligado nas 4 tabelas de permissão (`usuario_lotacoes`, `modulo_unidades`,
`credenciamentos`, `usuario_permissoes`), `trilha_auditoria_verificar()`
(recomputa a cadeia de hash) e `trilha_auditoria_selos` + cron diário
(9h30 UTC) que **gera e grava** o selo — mesma arquitetura do plano de
Água §2, generalizada desde o início. Estender à Água (ou a qualquer
tabela futura) é `CREATE TRIGGER trilha_auditoria_registrar('id')`, sem
redesenho.

**Verificado, não só declarado** (tudo em `BEGIN`/`ROLLBACK`, nada
persistiu):
- INSERT/UPDATE/DELETE reais nas 4 tabelas (9 operações) → 9 linhas
  gravadas na trilha, `campos_alterados` do UPDATE mostrou só a coluna
  que mudou (`atualizado_em` corretamente excluído), `registro_id`
  composto de `usuario_permissoes` (chave `usuario_id,modulo_id`, sem
  coluna `id` própria) saiu no formato `valor1|valor2` como desenhado.
- `trilha_auditoria_verificar()` sobre as 9 linhas: 0 quebradas.
- RLS: `gestor` autenticado lê **0 linhas** da trilha (só super_admin
  vê); e **nem o super_admin** consegue `INSERT` direto na tabela — só
  o trigger grava (`insufficient_privilege`, confirmado). Isto é o que
  torna a trilha imutável para o adversário A (§2.1 do plano de Água).

**O que ficou faltando, honestamente**: o selo é gerado e gravado, mas
o **envio para fora do banco não está implementado**. Enviar por e-mail
exigiria o cron chamar uma Edge Function via `pg_net`, o que obrigaria
embutir a `SERVICE_ROLE_KEY` no comando do job — o anti-padrão que o
projeto evita hoje (nenhum cron atual chama Edge Function; todos são
função SQL pura, lição já registrada na migration 205). Resolver isso
com segurança (Vault do Postgres, ou agendamento nativo de Edge
Function) é trabalho de sessão futura. Até lá: a trilha é imutável
contra o super_admin do sistema (resolvido), mas só **auditável**, não
**ancorada**, contra quem tiver acesso a `service_role` — a mesma
degradação graciosa que o plano de Água já previa para "sem endereço
configurado".

**Achado do advisor, registrado e não corrigido por engano**: o linter
de segurança acusou `trilha_auditoria_verificar()` e
`vw_impacto_lotacao()` (frente 4) como "SECURITY DEFINER executável por
`authenticated`". Cheguei a escrever uma migration revogando `EXECUTE`
de `authenticated` para "corrigir" — e percebi antes de aplicar que
isso quebraria a função por completo: no Postgres/PostgREST não existe
papel separado para "super_admin", só `anon`/`authenticated`/
`service_role`; revogar de `authenticated` bloquearia a chamada **antes**
da função rodar, impedindo o próprio super_admin de usá-la. A proteção
real já está lá — `RAISE EXCEPTION` dentro da função — e é o único jeito
correto de restringir uma RPC a um subconjunto de usuários autenticados
neste modelo. Falso positivo aceito, não silenciado: fica registrado
aqui para a próxima sessão não repetir a tentativa.

Não entregue nesta frente (fora do escopo — isso é a Camada 3/4 do
plano de Água, um mecanismo de workflow, não de trilha): justificativa
obrigatória e reautenticação por senha para editar lotação/credenciamento/
amarração. Essas 4 tabelas continuam protegidas só pela RLS
(`is_super_admin()`/`pode_editar('estrutura-organizacional')`), que já
é a trava de escrita — a trilha REGISTRA quem mexeu, não impede a
edição em si.

---

## 6. O que depende de decisão humana (não é código)

1. **Qual unidade é dona de cada módulo.** Frota→DITLOG e Água→DERHQA são
   quase evidentes; **Brigadas** não (DEUC? CIGMA? unidade própria?), e
   módulos transversais (`mapa`, `dashboard`, `documentos`, `relatorios`)
   provavelmente **não devem ter dono** — ficam `exige_lotacao = false`
   para sempre, e isso é resposta legítima, não pendência.
2. **Lotação de cada servidor.** 20 pessoas de mesa; só 10 têm cargo. É
   trabalho de RH/chefia, não de código, e **é o pré-requisito de tudo**.
3. ~~Quem pode conceder credenciamento?~~ **DECIDIDO: só `super_admin`**
   (ver "Decisões tomadas").
4. **Prazo padrão do credenciamento** (sugestão: 90 dias) — pode ser
   fixado na implementação e ajustado depois em Configurações.
5. ~~Interpretação a confirmar~~ **DECIDIDO: restrição por setor é o
   padrão**, com liberação por super_admin.

---

## 7. Limites explícitos do modelo

- **Apps de campo ficam de fora.** Brigadista, monitor e motorista (49 dos
  69 usuários) autorizam por tabelas próprias e PIN, não por
  `nivel_efetivo`. Organograma não os alcança, e tentar seria quebrar o
  trabalho offline por nada.
- **Escopo por UC (`respeita_escopo_uc`, `usuario_ucs_extras`) é o quarto
  eixo e continua existindo**, ortogonal a este: setor responde *que
  módulo*, UC responde *quais registros*. Não fundir os dois.
- **`usuarios.cargo` (texto livre) vira dívida declarada**: passa a ser
  rótulo de exibição, e a autoridade é `cargo_ocupacoes` + lotação. Não
  apagar agora; marcar no `COMMENT`.
- Este modelo **não** resolve segregação de funções (quem aprova ≠ quem
  solicita) — isso é regra de fluxo, dentro de cada módulo, e já existe
  em Frota.

---

## 8. Frentes de trabalho

Progresso (2026-08-15): **1 entregue** (migration 262 + aba "Lotações" em
`estrutura-organizacional.html` — banner "sem lotação" via
`vw_usuarios_sem_lotacao`, cadastro/encerramento via `usuario_lotacoes`;
visível a quem acessa a página, ações restritas a `super_admin`/`diretor`
porque é quem `pode_editar('estrutura-organizacional')` de fato resolve
hoje — checado em `perfil_permissoes_padrao`, não copiado do padrão
`['super_admin','gestor']` que outras abas da mesma página usam, que não
bate com a RLS real deste módulo).

**Achado ao usar em produção (2026-08-15, mesmo dia do merge)**: a
tabela da aba só listava lotações EXPLÍCITAS — quem já tinha alcance
por cargo (chefia, `usuario_unidades()` já une as duas fontes desde a
migration 262) não aparecia, dando a impressão de que era preciso
recadastrar todo mundo. Confirmado com dado real: dos 20 servidores de
mesa, 10 já cobertos por cargo, e as 2 primeiras lotações cadastradas
manualmente na tela duplicavam exatamente a unidade que o cargo da
pessoa já cobria (Maria Antônia → DERHQA, já chefe da Divisão de
Recursos Hídricos; Átila → UC-016, já gestor do Núcleo Antimary).
Corrigido: a tabela agora mostra as duas fontes juntas — chefia como
linha somente-leitura (selo "Chefia", sem botão de encerrar, que
continua sendo função da aba Cargos) — sem duplicar dado nenhum no
banco. As 2 linhas duplicadas foram removidas. Falta cadastrar de
verdade: 6 servidores (3 gestor, 3 tecnico) — os 3 super_admin nunca
precisam de lotação, bypassam `nivel_efetivo()` no primeiro passo.

**2 entregue**
(migration 265 + aba "Acesso por Setor" em `estrutura-organizacional.html`,
restrita a super_admin), **3 entregue** (migration 266 — tabela
`credenciamentos`, cron de vencimento com dedupe, aba "Credenciamentos"
com conceder/renovar/revogar, tudo restrito a super_admin), **6 entregue**
(migrations 263/264 — Biomonitor no catálogo, com correção de regressão
do fallback de grupo, verificada por consulta a `nivel_efetivo()` antes de
fechar). Nenhuma delas mudou o acesso de ninguém: `alcance_por_lotacao()`
e `credenciamento_vigente()` existem e foram testadas (herança 4/4,
credenciamento 7/7 casos — vigência, dedupe do cron, revogação e as
constraints de justificativa/prazo — em transação com ROLLBACK) mas
`nivel_efetivo()` ainda não as chama — isso só acontece na frente 4.

**Frente 4 entregue** (migration 267): `nivel_efetivo()` agora é um
wrapper fino sobre `nivel_efetivo_calc()` (mesma assinatura de sempre —
`pode_ver`/`pode_editar`/`minhas_permissoes` não mudaram). A engrenagem
está ligada; `modulos.exige_lotacao` nasce `false` em TODOS os módulos
existentes, então nada muda até a frente 8 ligar módulo a módulo.
Verificação, não só afirmação: snapshot de `nivel_efetivo()` para os 69
usuários ativos × 24 módulos ativos (1656 combinações) tirado ANTES da
migration e comparado DEPOIS — **0 divergências**. `vw_impacto_lotacao()`
testada em duas pontas, dentro de `BEGIN`/`ROLLBACK`: sem dono cadastrado
em `modulo_unidades`, tudo "igual" (fail-open); com um dono simulado
(DERHQA em 'agua'), a lista de "perde" apareceu corretamente para quem
tinha acesso pelo caminho antigo e não está lotado ali — exatamente o
que a ferramenta existe para mostrar antes de qualquer virada real.

**Decisão de implementação registrada** (não estava fechada no plano
original): "teto do perfil" — usado para capar credenciamento e alcance
por lotação — foi definido como `teto_do_perfil(perfil)` = o maior nível
que aquele perfil já alcança em QUALQUER módulo hoje
(`perfil_permissoes_padrao` ∪ `grupo_permissoes_padrao`), não um valor
fixo por perfil. Motivo: o mesmo perfil tem `editar` num grupo e
`visualizar` noutro (ex.: `tecnico` edita em Gestão, só visualiza em
Frota) — não existe teto único correto sem inventar um número. Se essa
definição não for a desejada, corrige-se com UPDATE no catálogo
existente, não com redesenho de código.

**Frente 5 parcial** (migration 268 + §3 revisado): inventariei as 129
policies com `perfil` direto (77 tabelas) e, ao testar candidatas óbvias
de conversão, achei algo que muda a forma de fazer o resto — o catálogo
(`perfil_permissoes_padrao`/`grupo_permissoes_padrao`) e a RLS real
DIVERGEM na maioria das tabelas testadas (documentos, equipe, netflora,
unidades, mapa, alertas, indicadores — ver tabela no §3.0). Converter
sem checar teria introduzido bug de acesso (ampliar ou reduzir
silenciosamente). Convertida só `config_sistema`, a única sem
divergência, verificada com `pode_editar('configuracoes')` simulando
super_admin (`true`) e gestor (`false`). O resto fica classificado e
documentado no §3.2 para as próximas sessões, sem tocar em nada.

| # | Entrega | Depende de |
|---|---|---|
| 1 | ✅ `usuario_lotacoes` + derivação a partir de `cargo_ocupacoes` (migration 262) + tela de lotação (aba "Lotações" em `estrutura-organizacional.html`) | — |
| 2 | ✅ `modulo_unidades` + herança pela árvore + tela de amarração módulo↔setor (migration 265 + aba "Acesso por Setor") | 1 |
| 3 | ✅ `credenciamentos` + tela + cron de vencimento + revogação (migration 266 + aba "Credenciamentos") | — (pode ir em paralelo) |
| 4 | ✅ `nivel_efetivo()` v2 + `modulos.exige_lotacao` + `vw_impacto_lotacao` (migration 267) | 1, 2, 3 |
| 5 | 🟡 **Parcial**: inventário completo (129 policies/77 tabelas) +
achado de drift catálogo×RLS real (§3.0) + `config_sistema` convertida
(migration 268, única sem drift). Restam: 8 tabelas com drift (decisão
humana sobre qual conjunto de perfis é correto), ~40 tabelas tipo (c)
Biomonitor/Brigadas/Pesquisa (mesmo cuidado tabela-a-tabela da 263), e
consolidar as 3 policies redundantes de `camadas_mapa` | 4 |
| 6 | ✅ `biomonitor` no catálogo de módulos + revisar os `USING (true)` das 4 tabelas de configuração (migrations 263/264). Tabelas de dado de campo (cautelas, ocorrências) ficaram de fora — são §3 (§1.5) | — |
| 6b | 🟡 **Parcial**: `appState.permissoes` alimentado por `minhas_permissoes` em `carregarUsuario()` (js/config.js), fail-open. `js/layout.js` **ainda não lê isso** — nenhum dos 12 itens com `perfis:` hard-coded tem correspondência 1:1 com uma chave de módulo (ex.: `agua` no catálogo governa 6 itens de menu; `biomonitor-validacao`/`admin-biomonitor`/etc. não têm chave própria, só a genérica `biomonitor`); e os 3 candidatos com match exato (`validacao-campo`, `admin-brigadas`, grupo `frota`) têm o MESMO drift catálogo×realidade da frente 5 — converter esconderia ou mostraria links para perfis diferentes dos de hoje. Ver §1.4b | 4 |
| 7 | ✅ Trilha de auditoria genérica sobre as tabelas de permissão (migration 269) — ver relato abaixo | §5 |
| 8 | Virada módulo a módulo (Frota → Água → …), com relatório de impacto | tudo |
| 9 | ✅ Regra permanente no `CLAUDE.md` (seção "Regra do sistema — Acesso por organograma") + `tests/permissao-organograma.test.js` (3 testes, rodados de verdade via Playwright + `http-server`, não só lidos) | — |

A frente 6 é pequena e destrava governar o Biomonitor. As frentes 1 e 3
são as que dão valor mais cedo (lotação visível; exceções com prazo), e
nenhuma delas muda o comportamento atual do sistema — a mudança de
comportamento acontece só na frente 8, módulo a módulo, com impacto
medido antes.

### 8.1 Lotação inicial no cadastro de usuário (2026-08-15, pós-merge)

Pedido do usuário: evitar o esquecimento de lotar um servidor recém-
criado, tendo que lembrar de ir à Estrutura Organizacional depois.
Entregue: campo opcional "Lotação inicial" no modal "Novo Usuário"
(`pages/usuarios.html`), só na criação (edição continua usando a aba
Lotações). Cargo/chefia e credenciamento ficaram FORA de propósito —
cargo é vaga existente que se ocupa, não algo que nasce com a pessoa
(quase ninguém já é chefe no primeiro dia); credenciamento é exceção
pontual, não fluxo padrão.

**Decisão de escopo de acesso, tomada explicitamente pelo usuário**: o
modal de criação é aberto tanto por `super_admin` quanto por `gestor`,
mas a RLS de `usuario_lotacoes` (frente 1) só permite escrita a
`super_admin`/`diretor`. Perguntei se o campo deveria aparecer só para
quem já pode editar lotação (opção A, respeita o limite existente) ou
se `gestor` — que já cria a identidade inteira da pessoa (perfil, UC,
cargo-texto) — também deveria poder lotar no mesmo passo (opção B,
amplia). **Escolhida a opção B.** Implementação: a gravação da lotação
saiu do cliente e entrou na Edge Function `admin-criar-usuario`
(versão 18), que já roda com `service_role` (ignora RLS) — em vez de
replicar essa regra em JS, ela nasce correta ali. Melhor esforço: se a
lotação falhar, a criação do usuário não é desfeita, e a resposta
carrega `aviso` para a tela mostrar. **Revisto em 28/12/2026**: só o
Super Admin cadastra usuário e muda perfil (migration 437), então a
lotação no cadastro também é dele.

Consequência registrada: `gestor` agora tem, por este caminho
específico, uma capacidade que não tem em nenhuma outra tela do
sistema (definir lotação). É deliberado, não drift — mas se a decisão
mudar, o ponto único a reverter é a checagem de `body.unidade_org_id`
na Edge Function, não um lugar espalhado.

Verificação: a função implantada responde `401` a token inválido (sem
crash no arranque). O caminho feliz completo (criar usuário de verdade
com lotação) não foi exercitado ponta a ponta — não há credencial de
teste disponível nesta sessão para logar como `super_admin`/`gestor`
no ambiente local.

### 8.2 Achado de segurança — `REVOKE FROM anon` não fechava PUBLIC (2026-08-15)

Rodando `get_advisors` depois de criar as RPCs da Água (§ ver
`docs/qualidade-agua/plano-seguranca-dados.md`), notei que 10 funções
desta frente — `usuario_unidades`, `minhas_unidades`,
`unidade_ancestrais`, `unidade_descendentes`, `alcance_por_lotacao`,
`credenciamento_vigente`, `teto_do_perfil`, `nivel_efetivo_calc`,
`vw_impacto_lotacao`, `trilha_auditoria_verificar` — continuavam
chamáveis por `anon`, apesar de cada `CREATE FUNCTION` ter terminado
com `REVOKE EXECUTE ... FROM anon`.

Causa: `anon` e `PUBLIC` são grants INDEPENDENTES no Postgres — o
Supabase concede `EXECUTE` a `PUBLIC` por padrão para toda função nova
em `public` (`ALTER DEFAULT PRIVILEGES`), e `has_function_privilege`
soma o privilégio direto da role com o de `PUBLIC`. `REVOKE ... FROM
anon` remove só o grant direto de `anon`; o de `PUBLIC` continua de
pé e basta sozinho para autorizar a chamada anônima. Mesmo erro já
visto e corrigido antes neste projeto (`seg_fix_revoke_public`,
`261b_perfil_atualizar_foto_revoke_public`) — desta vez passou batido
em 10 funções desta frente e mais 4 da Água (270) porque as migrations
262-270 escreveram `REVOKE ... FROM anon` sem `PUBLIC` explícito.

Risco medido, não catastrófico: todas as 14 funções checam
`auth.uid()`/`pode_editar()`/`is_super_admin()` internamente, e para
`anon` isso é sempre `NULL` → nega. Nenhuma vazava dado nem permitia
escrita anônima — mas era uma camada de defesa que devia existir e não
existia.

Corrigido pela migration `272_fecha_execute_public_organograma_agua.sql`
(`REVOKE EXECUTE ... FROM PUBLIC` nas 14 funções, aplicada em
produção). Reverificado por `has_function_privilege`: `anon` = false,
`authenticated` = true (preservado) nas 14; advisor de segurança sem
achados novos.

**Regra permanente, vale para toda função nova a partir de agora**:
`REVOKE EXECUTE ON FUNCTION ... FROM PUBLIC, anon, authenticated;`
sempre com `PUBLIC` explícito — nunca só `FROM anon`.

### 8.3 Achado — `data_fim` inclusivo fazia lotação/cargo antigo continuar valendo no dia da troca (2026-08-16)

Testando com o usuário Teste (trocado de lotação 3 vezes na mesma
sessão: DEBIO → DITLOG → DERHQA), o módulo antigo continuava aparecendo
depois de cada troca. Causa: `usuario_unidades()` trata `data_fim` como
limite **inclusivo** (`data_fim >= CURRENT_DATE` ainda conta como
ativa), mas `encerrarLotacao()` (`pages/estrutura-organizacional.html`)
gravava `data_fim = hoje` — o mesmo dia em que a lotação nova começava.
Resultado: as duas ficavam ativas ao mesmo tempo por um dia inteiro,
contradizendo o próprio texto do `confirm()` ("deixa de ser alcançado
**a partir de** hoje").

Encontrado 3 vezes na mesma sessão (2 lotações + 1 cargo do Teste,
corrigidas manualmente por SQL uma a uma) antes de virar óbvio que era
bug sistemático, não acaso.

Corrigido em `encerrarLotacao()`: fecha **ontem**, não hoje, pra hoje já
não contar (é o inverso do que a função fazia). Caso de borda: uma
lotação criada e encerrada no MESMO dia não tem "ontem" válido sem
violar `data_fim >= data_inicio` (a constraint `ck_lotacao_datas`) — aí
a função apaga a linha em vez de tentar fechar com uma data inválida.

`cargo_ocupacoes` **não tem o mesmo bug de código** — não existe botão
"Encerrar" automático ali, `data_fim` é digitado à mão no modal de
ocupação (`salvarOcupacao`). O cargo do Teste que causou o mesmo
sintoma foi corrigido manualmente (SQL), não é bug de UI.

Sem guarda automatizada ainda — a página não tem harness de teste
isolado como `tests/sidebar-grupos.test.js` tem pra `js/layout.js`
(ver comentário no topo daquele arquivo sobre por que as páginas reais
não servem de base). Verificado manualmente contra produção: `nivel_efetivo()`
do Teste parou de listar o módulo antigo assim que a correção equivalente
foi aplicada por SQL às 3 linhas já existentes.
