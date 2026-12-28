# Propostas de nome e marca para substituir "SIGUC"

Estudo de dezembro de 2026. Escolhido Sigabio; na `main` desde 28/12/2026: ver `troca.md`.

## SIGABIO, marca escolhida: Xilogravura (27/12/2026)

O dono escolheu a gravura de cordel. Pasta `sigabio/`.

**No sistema entram só o nome e as logos** (decisão do dono, 27/12/2026): cores, menu, botões e letras das telas não mudam. As assinaturas por
área e a paleta de papéis abaixo valem para as próprias logos e para material impresso, não para as telas.

| Pasta | O que tem |
|---|---|
| `marca/` | `horizontal` (a logo completa), `vertical`, `simbolo` (o taco) e `menu` (taco e nome). **Nas telas valem** `mapa-nome` (o mapa e o nome) e `descricao`, em uma e em duas linhas: são pedaços da `horizontal`, porque dentro dela a descrição fica pequena demais para ler |
| `assinaturas/<área>/` | `completa` e `curta` (uma linha, para o topo da página); 15 áreas do menu, mais `projetos-em-campo` e `pesquisa-em-campo` |
| `reduzidos/` | corte grosso de cada taco, em `currentColor`: menu, aba do navegador e avisos |
| `icones/<app>/web/` | 192, 512, maskable 512, iPhone 180, favicon (svg, 32 e ico) |
| `icones/<app>/android/res/` | pronto para copiar sobre `app-*/android/app/src/main/res` (ícone adaptável, cor do celular e `ic_stat_sigabio` para avisos) |
| `icones/<app>/iphone/` | 1024, se um dia houver loja |
| `entrada/` | taco com o nome da área embaixo, para material impresso; sem uso nas telas |
| `outras-propostas/` | Olho, Estrela, Trama e Letreiro |

Regras de uso:

- **A tinta é sempre a mesma (`#17130F`); o papel muda com a área.** Área nova = taco novo no mesmo corte e um papel próprio.
- Sem degradê, sombra ou contorno. Uma cor só: `-preto` ou `-branco`.
- Taco abaixo de 32 px = usar o de `reduzidos/`. No Android o taco é redondo, porque o celular recorta o ícone.
- No menu, na entrada e no portal, a logo é a do mapa (escolha do dono, 28/12/2026); o taco fica nos ícones dos aplicativos. No menu, só ela no alto. Os grupos e os itens mantêm o que já tinham.
- Fundo Amazônia e ASL têm marca própria: usam a assinatura `projetos`.
- Letra do nome: Big Shoulders, recortada à faca; descrição: Besley (as duas de licença aberta, já em curvas).

| Área | Papel | Área | Papel |
|---|---|---|---|
| Sigabio | `#FFFFFF` | Biomonitor | `#BBDDA9` |
| Unidades de Conservação | `#EDBE5A` | Qualidade da Água | `#9CCBE6` |
| Mapa das UCs | `#A6DCC8` | Bacias Hidrográficas | `#8FD2D8` |
| Painel do Gestor | `#EADDBE` | Qualidade do Ar | `#C6DDF3` |
| Fogo e Desmate | `#F0937A` | Frota | `#D9D6CE` |
| CAR nas UCs | `#D3DB8E` | Diagnóstico Socioeconômico | `#F2AEC2` |
| Pesquisas | `#CDB8E4` | Projetos | `#F4D54E` |
| Brigadas | `#F3A264` | Sistema | `#CBCFD6` |

## Primeiro estudo, com dez nomes

Uma pasta por proposta, na mesma numeração da prancha: 1 SIGAM-AC, 2 SIGABIO, 3 SIGAMA, 4 GAIA, 5 AQUIRI, 6 RAIZ,
7 IARA, 8 SERINGA, 9 SAGUI, 10 VARADOURO.

| Arquivo | Uso |
|---|---|
| `principal.svg` / `.png` | fundo claro |
| `fundo-escuro.svg` | fundo escuro |
| `preto-e-branco.svg` | carimbo, ofício, impressão simples |
| `icone.svg` / `.png` | ícone de aplicativo |
| `vertical*.svg` | versão em pé das marcas largas (1, 3 e 9) |

- Todas partem de `data/acre_estado.geojson`. Os rios foram traçados sobre a imagem de satélite do estado.
- As letras já são desenho: o arquivo abre igual em qualquer computador, sem instalar fonte.
- Fontes, todas de licença aberta (OFL): Archivo, Nunito, Unbounded, Syne, Bricolage Grotesque, Josefin Sans, Alfa Slab One,
  Baloo 2 e Saira Extra Condensed. As letras de GAIA foram desenhadas para a marca.
- Antes de adotar: consultar INPI e Jurídico. Para AQUIRI, ouvir o povo Apurinã.
