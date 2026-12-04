# geometrix: visão geral

*English: [OVERVIEW.md](OVERVIEW.md)*

Esta página é para quem nunca viu o projeto: alguém curioso pelo jogo, um amigo convidado para um playtest ou quem
abre o repositório pela primeira vez. Ela explica o que é o jogo, o que já dá para jogar, o que está planejado, como
ele funciona por dentro e o vocabulário que os outros documentos usam. Não precisa saber nada antes.

> **Situação (início de dezembro de 2026):** pré-alfa e experimental. O que qualquer pessoa pode jogar hoje é o **modo
> de combate**, no navegador, por um link: uma versão experimental, em playtest. O mundo RTS descrito mais abaixo roda
> numa máquina local, inacabado e pausado. O retrato atualizado do projeto fica no
> [painel de status](dashboard/current-status.md) (em inglês, como o resto do repositório; só esta página tem versão
> em português).

## Em um parágrafo

geometrix é um **jogo multiplayer para navegador feito só de formas geométricas**. Hoje ele é jogado como o **modo
de combate**: salas em que se entra por um link, onde quadrados, triângulos e círculos lutam **batalhas em tempo
real** curtas numa arena de grade, humanos e bots juntos, cada forma com seus próprios movimentos. O projeto começou
como um **mundo de estratégia persistente**: dois times crescem a partir dos seus **Núcleos** levando dois recursos,
**matéria** e **cristal**, para casa, uma bolsa por vez, com unidades pequenas chamadas **creeps**, que continuam
trabalhando pelas regras que você deixou enquanto você está fora; na estrada, um inimigo pode parar um creep
carregado e exigir a carga, e abre a mesma batalha em tempo real. Esse mundo existe, mas está inacabado e pausado, e
o jogo ainda pode evoluir para outra direção ([abaixo](#para-onde-o-jogo-pode-ir)).

![Uma batalha 3 × 3 numa sala de combate: dois humanos e um bot do lado azul contra três bots, os participantes e seu HP à direita, o kit do jogador e os eventos](img/overview/room-battle.png)

*Uma batalha 3 × 3 numa sala de combate. Ana (o quadrado azul, "você") e Bia (o triângulo azul) são humanas; Ulma é
um bot do lado delas, e os três creeps laranja são bots. A coluna da direita lista quem está na arena, o kit da Ana e
cada golpe e movimento.*

## O modo de combate

O modo de combate é uma **sala de batalhas**, sem mundo e sem economia. Alguém cria uma sala no lobby e compartilha o
link; quem abre digita um nome e já está dentro.

- **O admin monta cada batalha**, tão livre quanto no [laboratório de batalha](#o-laboratório-de-batalha): 2 a 4
  lados, 1 a 5 lugares em cada, cada lugar um humano ou um bot (fácil, normal ou difícil). Atalhos preenchem o
  formulário com os formatos de sempre (1×1, 3×3, 5×5 com dois lados; 1×1×1, 3×3×3, 5×5×5 com três), cada um com uma
  arena feita para ele. O admin também pode ligar ou desligar cada movimento dos kits e mudar as regras de combate da
  próxima batalha.
- **Cada jogador escolhe sua forma** (o admin pode travar a de um lugar). Não tem fuga nem carga: vence o último lado
  de pé, e uma batalha sem dano por 30 segundos termina empatada.
- **Espectadores.** Quem entra enquanto uma batalha roda assiste a ela; qualquer um alterna entre "Jogar" (jogar a
  próxima batalha) e "Assistir". Quem cai no meio de uma batalha deixa o creep com a IA até voltar.
- **Quem está chegando** tem um cartão de controles na sala e na tela de batalha, e o "Treinar": um 1×1 só seu
  contra um bot fácil.
- **O placar e a sessão.** A sala soma batalhas, vitórias, abates e mortes de cada jogador. Toda batalha é gravada e
  pode ser revista; a sessão lista as batalhas como cards com capa, marca as que se destacaram (um abate triplo, um
  vencedor solitário com pouco HP, um lado sem perdas, o combo do duelista) e os melhores momentos de cada batalha.

![Uma sala de combate vista pelo admin: o formulário da próxima batalha com os atalhos de formato, dois humanos e quatro bots, o painel de regras com as chaves dos kits e os jogadores na sala com sua latência](img/overview/room-admin.png)

*A visão do admin de uma sala: a próxima batalha (um 3 × 3, dois humanos no lado A e o resto bots), as regras à
direita e, embaixo, quem está na sala, jogando ou assistindo, com a latência de cada um.*

![O fim de uma batalha da sala: "Venceu o lado B", uma tabela de cada participante com quem o jogou, desfecho, HP, dano e abates](img/overview/room-result.png)

*O fim da mesma batalha: o triângulo laranja, um bot, é o último de pé. A sala mostra o resultado por um tempo e
todos voltam para ela para a próxima batalha.*

### A sala aberta

Para um playtest público, o servidor pode rodar uma **sala aberta**, que não precisa de ninguém para tocá-la. Ela
começa a próxima batalha sozinha (um banner faz a contagem: "Próxima batalha em N s"), sorteia um formato em que os
jogadores cabem, preenche os lugares vazios com bots e alterna uma batalha com **todos os humanos de um lado** contra
bots com outra em que os **humanos se espalham** pelos lados. Cada jogador recebe a próxima forma da vez, a menos que
desmarque ("Alternar DNA"). Com ninguém jogando, os bots lutam entre si, para que um visitante sempre encontre algo
para assistir. Um visitante só consegue entrar nessa sala, ninguém cria salas nem mundos, e o dono tem um link de
admin para remover um jogador se precisar.

![A sala aberta entre batalhas: o banner "Próxima batalha em 15 s", a próxima batalha (um 3 × 3 × 3 de bots), os botões Jogar e Assistir com "Alternar DNA" marcado, o placar vazio e o cartão de controles](img/overview/open-room.png)

*A sala aberta com uma visitante, Ana, assistindo: ninguém está em "Jogar", então a próxima batalha é só de bots, um
3 × 3 × 3. Apertar "Jogar" a coloca nela, e a contagem recomeça. O cartão de controles fica à direita.*

Jogar precisa de teclado; no celular dá para assistir (a arena cabe na tela, e os replays da sessão tocam um depois
do outro, como um feed). Os textos da interface estão em português.

## O mundo do jogo (inacabado, pausado)

O resto desta seção descreve o **mundo RTS**, onde o projeto começou. Ele existe e roda numa máquina local, contra
bots ou com amigos, mas sua jogabilidade ainda não está bem definida e ele está pausado: se ele continua é decidido
no checkpoint do playtest atual. As **batalhas e os kits** descritos aqui são os mesmos do modo de combate.

![A visão do time Azul no começo de uma partida: o Núcleo, um primeiro trecho de estrada e alguns creeps, cercados pelo preto do que o time nunca viu](img/overview/world-start.png)

*A primeira hora do mundo, vista pelo time Azul: o Núcleo (o octógono azul) com um primeiro trecho de estrada, seis
creeps trabalhando, depósitos de matéria (hexágonos verdes) e um de cristal (o losango roxo, no alto). Tudo o que o
time nunca viu fica preto.*

### Um mundo que não espera por você

Uma **partida** é um **mundo** persistente: um mapa gerado a partir de um número (a **seed**), espelhado para que os
dois times tenham condições equivalentes, com selva, pedras que bloqueiam a visão, um rio e alguns vaus para
atravessá-lo. A meta de design de longo prazo é uma partida que dura **dias** (três, por enquanto), em que você dá
uma passada algumas vezes por dia, como um jardim que continua crescendo enquanto você está fora. Por enquanto, o
mundo padrão é um mais curto, que dura **cerca de duas horas reais** (16 horas de mundo a ×8); o mundo de três dias
continua como um conjunto de números à parte.

O mundo tem seu próprio relógio, que avança um tick por segundo de mundo. Um **multiplicador** (escrito **×N**) diz
quantas vezes mais rápido que o tempo real esse relógio anda: a ×6, uma hora de mundo passa em dez minutos reais; a
×2000, um mundo inteiro de três dias cabe em pouco mais de dois minutos, e é assim que bots e testes jogam partidas
inteiras rapidinho.

### Creeps, e por que a forma importa

Toda unidade é um **creep**: tem nome, pontos de vida (HP), uma bolsa, e morre de vez. A forma inata dele é o seu
**DNA**, e a forma já diz o papel dele:

| Forma | Papel | No mundo | Na batalha |
|---|---|---|---|
| ■ Quadrado | Carregador pesado, tanque corpo a corpo | Carrega mais (30), anda mais devagar, enxerga menos (3 células) | Mais HP (300); um golpe lento e pesado na célula à frente, e uma investida que alcança quem foge |
| ▲ Triângulo | Meio-termo; na batalha, um duelista | Carrega 20, velocidade média, enxerga 4 células | 200 HP; um golpe rápido na célula à frente; apara e contra-ataca |
| ● Círculo | Batedor rápido, atirador frágil | Carrega menos (10), anda mais rápido, enxerga mais longe (6 células) | 120 HP; atira projéteis de longe, ou um leque de três |

Os números são provisórios: ficam em arquivos de dados e mudam conforme playtests e simulações ensinam alguma coisa.
As três formas foram pensadas para mover mais ou menos a mesma riqueza por hora (uma bolsa grande e lenta ou uma
pequena e rápida); a diferença aparece quando surge encrenca.

**Não existe herói fixo.** Qualquer creep pode virar o herói por um tempo: você o **domina** (assume o controle
direto, dá ordens no mapa, joga com ele na batalha) e depois o **libera** de volta para as regras dele.

### A riqueza é física

Recurso não é número num menu. Ele fica em **depósitos** no mapa e precisa ser levado até o Núcleo:

- **Matéria** (hexágonos verdes): pesada, farta perto das bases, se regenera. Paga a maior parte de um creep novo e
  as estradas.
- **Cristal** (losangos roxos): leve, rara, em pontos disputados, se esgota. Todo creep novo precisa de um pouco, os
  upgrades precisam de mais, e é o alvo natural de uma emboscada.

Um creep carregado anda mais devagar e vale a pena ser roubado. Os times constroem **estradas** célula a célula para
andar mais rápido, e as estradas são **neutras**: o inimigo também anda nas suas.

### O piloto automático: as regras que você deixa

Como ninguém fica olhando um mundo 24 horas por dia, cada creep segue uma lista ordenada de **regras**, cada uma uma
`condição → ação`: a primeira regra com condição verdadeira decide o que o creep faz. É a mesma ideia dos *gambits*
de Final Fantasy XII. Listas prontas, os **presets**, cobrem os trabalhos comuns (Coletor de matéria, Coletor de
cristal, Construtor de estrada, Batedor, Salteador), e qualquer regra pode ser editada. Um creep também pode
**seguir** um aliado: anda junto com ele e entra na briga quando o líder ataca ou é atacado.

![Um creep selecionado: HP, estado, ordem e carga cheia de cristal, o botão Dominar e as regras do piloto automático, de entrar numa briga próxima a entregar no Núcleo](img/overview/inspector.png)

*Clicar num creep mostra o que ele está fazendo e as regras dele. Este quadrado leva para casa uma bolsa cheia de
cristal. Em ordem, as regras dizem: ajudar um aliado em batalha a até 6 células, entregar quando cheio, coletar
cristal, explorar se o time não conhece cristal e, fora isso, entregar no Núcleo.*

Um **bot** (um jogador do computador, chamado de **estrategista** no código) joga times inteiros com essas mesmas
regras: escolhe o que produzir, onde abrir estradas e como reagir a ameaças, em três níveis de dificuldade. Humanos,
regras do piloto automático e bots agem pelos mesmos **comandos**, então um bot nunca tem um poder que um humano não
tenha.

### A névoa de guerra

Um time só sabe o que o Núcleo e os creeps dele enxergam, mais o que ele lembra. Chão nunca visto fica **preto**;
chão já visto fica **esmaecido** e mostra o último estado conhecido (a última quantidade de um depósito, uma
estrada); creeps inimigos somem quando saem da visão. Quem garante isso é o servidor: o seu navegador nem chega a
receber o que o seu time não vê, então não há nada para "hackear" ali.

### Emboscada na estrada

Quando um creep alcança um inimigo, começa um **encontro**. O agressor:

- **ataca**, o que abre uma batalha na hora; ou
- **extorque**, exigindo a carga da vítima. A vítima **paga** (e ganha um **salvo-conduto**: aquele time a deixa em
  paz por um tempo) ou **recusa**, o que abre uma batalha.

Creeps no piloto automático respondem pela **postura** deles (regras como "pagar se pedirem menos de um quarto da
minha carga, lutar no resto, fugir se o HP estiver baixo"). Um creep que vai atrás de outro para atacar ou extorquir
mostra um **sinal vermelho** em cima dele (uma espada ou uma bolsa), e o time do alvo vê uma linha vermelha até o
creep dele, então a ameaça é vista chegando.

### Batalhas: uma pequena arena em tempo real

Uma batalha é um joguinho à parte. As células do mundo em volta do encontro viram uma **arena** em grade (pedra
continua pedra). Os creeps olham para uma de quatro direções: o quadrado e o triângulo golpeiam a célula à frente,
depois de um curto **preparo** que mostra onde o golpe vai cair, enquanto o círculo dispara projéteis que andam
célula a célula e podem ser desviados. Há uma contagem curta no começo, e ninguém ganha pelo relógio: a luta acaba
quando sobra um lado só, ou quando passam 15 segundos sem dano e todo mundo foge. Para escapar, você fica um instante
na borda da arena: mover, agir ou levar dano recomeça a contagem, então a bolsa que for largada
para correr mais é largada antes de chegar lá. Um humano na batalha pode
**pausá-la** (P), depois de uma contagem de 3 segundos, e qualquer humano a retoma.

![Uma batalha no mundo, jogada ao vivo: um triângulo Azul controlado pelo jogador, dois círculos Azuis atirando em dois andarilhos, os participantes, o kit do triângulo e os eventos](img/overview/battle-live.png)

*Uma batalha aberta a partir do mundo e jogada ao vivo. O jogador controla Udo (o triângulo Azul, "você"); dois
círculos Azuis trocam tiros com dois andarilhos, que respondem com leques de três. A coluna da direita lista quem está
na arena, o kit de Udo (guarda e esquiva prontas) e cada golpe e movimento.*

Outros creeps podem **entrar** numa batalha em andamento, como reforço ou como oportunistas, e uma batalha pode ter
até quatro lados. Quando nenhum humano está jogando, a mesma simulação roda sozinha, guiada pela IA de batalha (os
**gambits**, listas de condição → ação como as do piloto automático): isso se chama **auto-resolve**. O resultado
volta para o mundo: quem morreu continua morto, quem sobreviveu leva os ferimentos, e os vencedores ficam com a carga
dos perdedores (o que não cabe fica no chão como **espólio**, que qualquer um pode recolher).

![O fim de uma batalha: "os andarilhos vencem", uma tabela com o desfecho, o HP, o dano dado e o recebido de cada participante, e a crônica ao lado](img/overview/battle-result.png)

*O fim de uma batalha de 67 segundos que não parou de crescer: dois quadrados e um triângulo Azuis contra cinco
andarilhos. A tabela mostra o destino de cada participante; a crônica à direita conta a mesma história em frases.*

### Cada forma tem seus movimentos: os kits

Cada forma tem um **kit**: seus próprios movimentos, todos numa tecla só, o **Espaço**. Um toque é o ataque básico;
segurar o Espaço enche uma barra que alimenta o movimento da forma. Toda forma também **esquiva**: dois toques numa
direção dão um impulso de duas células, intocável enquanto dura. Qualquer acerto por trás é um **golpe pelas
costas** e causa o dobro de dano, venha de quem vier. A IA de batalha usa os mesmos movimentos, então uma batalha sem
humano joga o mesmo jogo, e a tela de batalha do mundo os desenha do mesmo jeito para todos. Os números são
provisórios.

Os clipes abaixo são batalhas de verdade do [laboratório de batalha](#o-laboratório-de-batalha), a IA contra ela
mesma, recortadas em volta dos lutadores.

**■ O quadrado: o golpe carregado e a investida reta.** O golpe básico dele é lento e pesado: um preparo de quase
meio segundo mostra as células que ele vai acertar. Segurar o Espaço parado enche a barra, e soltar dá um **golpe
carregado**, até o dobro do dano, com um atordoamento curto; com pelo menos metade da barra, ele quebra uma guarda
levantada. Segurar o Espaço andando é a **investida reta**: o rumo trava, a corrida acelera de 3 para 6 células por
segundo (mais rápido que o círculo), e trombar com um inimigo golpeia com a barra acumulada no caminho. Esbarrar em
pedra, num aliado ou na borda da arena encerra a investida sem golpe.

![O quadrado esquiva e depois investe contra um círculo pela arena aberta, com linhas de velocidade atrás, até acertar o círculo pelas costas](img/overview/kit-square-charge.gif)

*O quadrado esquiva e depois investe contra um círculo que mantém distância. A corrida acelera até alcançar o círculo
pelas costas: um golpe com a barra cheia, dobrado pelas costas, 120 de dano, e o círculo cai.*

**▲ O triângulo: um duelista arcano.** Uma forma exigente, que transforma defesa precisa em ataque. O golpe básico é
rápido, com um preparo de um quarto de segundo. Um toque rápido no Espaço logo antes de um ataque frontal chegar o
**apara** (uma tentativa por ataque, e um tempo mais justo é uma aparada *perfeita*, com sinal próprio); um segundo
toque logo depois é a **riposta**, um contra-ataque que cai na hora com duas vezes e meia o dano. Um tiro aparado é
segurado e **devolvido** pelo caminho por onde veio. Depois de o triângulo causar dano, dois toques na direção do alvo
são o **passo sombrio**: ele aparece atrás do alvo, que fica preso por um instante, e um toque na hora é um golpe sem
preparo, dobrado pelas costas. Segurar o Espaço levanta a **guarda**: o triângulo fica parado e bloqueia o que vem de
frente, tiros e golpes (menos um golpe carregado forte), até a barra encher.

![O triângulo apara três golpes de um quadrado, responde a cada um com uma riposta, depois passa às costas do quadrado e o golpeia por trás](img/overview/kit-triangle-combo.gif)

*O combo inteiro contra um quadrado, em meia velocidade: o triângulo apara três golpes seguidos ("APAROU"), responde a
cada um com uma riposta ("RIPOSTA", −50); depois do terceiro, passa às costas do quadrado e o golpeia por trás
("COSTAS", −40), e apara de novo.*

![O triângulo apara um tiro de um círculo, segura e devolve; o círculo esquiva; o tiro seguinte é uma aparada perfeita](img/overview/kit-triangle-return.gif)

*Contra um círculo, em meia velocidade: o triângulo apara um tiro, segura e devolve; o círculo esquiva dele. O tiro
seguinte encontra uma aparada perfeita ("PERFEITO") e volta também.*

![O círculo dispara um leque de três tiros; o triângulo levanta a guarda e bloqueia o que vem de frente](img/overview/kit-triangle-guard.gif)

*O círculo dispara um leque; o triângulo levanta a guarda (a barra à frente dele), bloqueia o tiro que vem de frente,
baixa a guarda e esquiva.*

**● O círculo: o leque.** Ele continua andando enquanto a barra enche; soltar dispara um **leque** de três tiros em
raias paralelas, com alcance que cresce com a barra, de 3 a 8 células. O leque recarrega por 6 segundos, e enquanto
isso segurar é só o tiro básico.

![O círculo enche a barra e dispara três tiros paralelos num quadrado](img/overview/kit-circle-fan.gif)

*O círculo enche a barra enquanto mantém distância e dispara o leque no quadrado.*

**Todos: a esquiva.** Um impulso de duas células, intocável (desenhado esmaecido) enquanto dura, e depois 3 segundos
de recarga, mais com a bolsa cheia. A IA esquiva para sair de um tiro ou de um preparo, para longe de um quadrado
colado nela, e na direção de um alvo para encurtar a distância.

![Um triângulo esquiva duas células para longe de um quadrado colado nele, desenhado esmaecido durante o impulso; depois o quadrado esquiva também](img/overview/kit-dodge.gif)

*Em meia velocidade: o triângulo esquiva para fora do alcance do quadrado, e o quadrado esquiva também.*

### Os andarilhos

Nem tudo na selva pertence a um time. Os **andarilhos** são creeps neutros e hostis (círculos cor de areia) que
vagam ao longo do rio, perseguem creeps **carregados**, entram em qualquer briga por perto e carregam o que roubam até
alguém matá-los. Na batalha, lutam com os movimentos do círculo. Eles nunca entram na zona do Núcleo de um time: em
casa você está a salvo deles.

### A crônica e o replay

Os creeps têm nome, e o jogo conta a história deles. A **crônica** narra o que o seu time vê: "Da mata sai Nuva, um
andarilho, direto em Abo", "Abo larga 30 cristal no chão". Todo mundo terminado pode ser assistido de novo como
**replay**, do começo ao fim, com o mapa inteiro revelado.

![O replay de um mundo terminado no dia 2: as estradas dos dois times, uma batalha perto da base Azul, andarilhos junto ao rio e a crônica](img/overview/match-replay.png)

*Um replay na metade de um mundo entre bots: as estradas do Azul em cima, as do Laranja embaixo, uma batalha (o
retângulo vermelho tracejado) perto da base Azul, andarilhos junto aos vaus. A linha do tempo no topo pula para
qualquer momento da partida.*

### Como uma partida termina

O objetivo de longo prazo é que **destruir o Núcleo inimigo vença**. Enquanto não dá para atacar construções (o
cerco, se o mundo RTS continuar), uma partida tem um **fim mínimo**: um time sem creep vivo, sem
nada em produção e sem estoque para um creep novo é **eliminado**; um time pode **desistir** depois do primeiro quarto
de hora (com dois humanos ou mais, por uma votação curta); o bot desiste quando não tem chance; e, quando o relógio
acaba, os times ainda na partida **empatam**. Uma **tela de fim** então resume a partida (o resultado e como ele
veio, os creeps nascidos e perdidos de cada time, as batalhas, as entregas e os melhores momentos da partida), e o
replay marca esses momentos na linha do tempo.

```mermaid
flowchart LR
    G["Coletar matéria<br/>e cristal"] --> C["Levar para casa<br/>(estradas ajudam)"]
    C --> I["Investir: creeps novos,<br/>upgrades, estradas"]
    I --> G
    C -. "no caminho" .-> E["Encontro:<br/>extorquir ou atacar"]
    E -- "pagar" --> C
    E -- "recusar ou atacar" --> B["Batalha em tempo real<br/>(humano ou IA)"]
    B -- "mortes, ferimentos,<br/>saque, espólios" --> G
```

## O laboratório de batalha

O combate é desenhado numa página à parte, o **laboratório de batalha**, antes de chegar ao mundo. Lá você monta uma
batalha à mão (arena, lados, formas, dificuldade da IA), liga ou desliga cada movimento dos kits, assiste a IA lutar
ou assume qualquer creep, e acrescenta atraso de rede falso para sentir como o jogo fica pela internet. É onde ideias
novas de combate são testadas e ajustadas: cada movimento dos kits acima foi jogado lá num checkpoint antes de chegar
ao mundo e ao modo de combate.

![O laboratório de batalha: uma arena com paredes de pedra, cinco creeps de três lados lutando, a riposta de um triângulo, o HP dos participantes à direita e a lista de eventos](img/overview/lab.png)

*O laboratório com três lados (A em azul, B em laranja, C em verde-amarelado) lutando entre paredes de pedra, todos
jogados pela IA: Eco, o triângulo de C, acaba de aparar Brasa com perfeição e responde com uma riposta. Os controles
no topo reiniciam, pausam ou aceleram a batalha, e os painéis embaixo montam a próxima.*

## O que existe hoje, e o que vem depois

O projeto anda em **marcos** (*milestones*), e cada um responde a uma pergunta de design com um playtest antes de o
próximo começar.

| Marco | Pergunta | Situação |
|---|---|---|
| **M0 · Design** | O que estamos construindo? | ✅ Feito |
| **M1 · O ciclo da riqueza** | Coletar, transportar e investir é interessante por si só? | ✅ Feito |
| **M1.5 · A névoa** | Esconder informação cria decisões sem deixar o mapa ilegível? | ✅ Feito |
| **M2 · A emboscada** | Uma luta consegue mudar o rumo do mundo sem dominar o jogo? | 🟡 Em andamento |

Cada marco é cortado em **fatias** (*slices*, pedaços de trabalho com uma letra). Dentro do M2:

| Fatia | O que traz | Situação |
|---|---|---|
| **A · O encontro** | Nomes, HP, morte; atacar, extorquir, pagar, recusar; espólios; a crônica | ✅ Feita |
| **B · O laboratório de batalha** | O combate em tempo real e a IA dele, numa página própria | ✅ Feita |
| **D · A junção** | Juntar os dois: um encontro abre uma batalha de verdade, humanos jogam a partir do mundo, o resultado volta; os andarilhos | ✅ Feita |
| **E-min · O fim mínimo** | Eliminação, desistência, empate no relógio, a tela de fim, marcadores no replay | ✅ Feita |
| **K · Os kits de DNA** | Um movimento por forma no Espaço, e a esquiva ([acima](#cada-forma-tem-seus-movimentos-os-kits)) | ✅ Feita |
| **K+ · O duelista arcano** | O triângulo refeito como duelista corpo a corpo (preparo, aparar, riposta, passo sombrio), o golpe pelas costas para todos, a investida reta do quadrado | ✅ Feita |
| **R · Rebalanceamento e ritmo** | Uma partida de duas horas, andarilhos mais cedo, bots mais espertos com três dificuldades, "seguir" um aliado, ajudar aliados numa briga, um sinal vermelho sobre um creep com intenção hostil, pausa na batalha; a esquiva de ataque da IA | ✅ Feita |
| **V · O modo de combate** | Salas de batalhas sem mundo, por link, tocadas por um admin; espectadores, treino, o placar e os replays da sessão ([acima](#o-modo-de-combate)) | ✅ Feita |
| **P · O playtest com amigos** | O modo de combate jogado pela internet: amigos por um túnel até a máquina do dono, e a sala aberta para quem tiver o link; latência medida, um questionário | 🟡 Em andamento |
| **G · Grupos e formações** | Esquadrões que seguem o creep que você joga, em formação (abaixo) | Desenhada, pausada até o checkpoint do P |
| **E · Cerco e reparo** | Atacar o Núcleo e as estradas; reparo pago; vitória destruindo o Núcleo | Se o mundo RTS continuar |
| **T · Mais times** | Mundos com até quatro times | Se o mundo RTS continuar, disputando a vez com E |

### Desenhado, pausado: esquadrões e formações (fatia G)

No mundo, hoje você controla um creep por vez. A fatia G deixa um jogador montar um **esquadrão**: o creep que você joga
(o **encarnado**, que todo mundo vê com um brilho e o seu nome) lidera, e os outros o seguem em formação (quadrados na
frente, triângulos no meio e nos flancos, círculos atrás). Um painel lista o esquadrão, numerado para que as teclas de 1
a 9 escolham um membro, e ordens simples (seguir, segurar posição, atacar um alvo, recuar) funcionam no mundo e na
batalha.

![Mock-up de um esquadrão no mapa: o triângulo brilhante de Ana lidera seis creeps em formação, todos com o símbolo de estrela dela; um esquadrão de bot Laranja com o sinal de espada vermelha persegue um creep Azul carregado; à direita, o painel numerado do esquadrão](img/overview/mockup-squads.svg)

*Mock-up, ainda não está no jogo. O esquadrão de Ana (★) se move para a direita na formação padrão; o esquadrão de um
bot (⬢) mostra o símbolo mas não o brilho, já que nenhum humano o joga. O líder dele leva a espada vermelha de uma
intenção hostil (já no jogo desde a fatia R), com uma linha vermelha até o creep Azul que está perseguindo.*

### Se o mundo continuar: o cerco (fatia E)

Cerco e reparo ainda não foram desenhados; vão ter uma rodada de design própria se o mundo RTS continuar. O que já
está decidido: o **Núcleo**, as **estradas** prontas e as estradas **em construção** vão ter HP e poder ser
destruídos, e o HP perdido só volta com **reparo pago**. Uma proposta na mesa é que destruir um Núcleo seja um
processo de horas, não um instante, para nenhum time perder enquanto dorme.

![Mock-up conceitual de um cerco: creeps Laranja atacando o Núcleo Azul, com a barra de HP pela metade, e uma estrada danificada; um defensor Azul a caminho; um reparo pago em matéria](img/overview/mockup-siege.svg)

*Só um conceito: como um cerco poderia parecer quando as construções tiverem HP. Nenhuma regra dele existe ainda.*

### Ideias sem data

Os documentos de design guardam uma lista de **Parked** (estacionadas): ideias do dono sem marco, como creeps que
sobem de nível e aprendem habilidades, tribos neutras para fazer amizade, chefões, árvores para subir e emboscar,
votações e impostos do time, um mundo que termina num apocalipse, chat com comandos de console. Elas dão uma direção,
não uma promessa.

## Para onde o jogo pode ir

O modo de combate é um experimento, e o jogo pode evoluir para outra direção. O que fica é a ideia: **um jogo
multiplayer para navegador feito só de formas geométricas**. A jogabilidade pode mudar: outras variantes do modo de
combate, talvez outros modos além dele, e o mundo RTS acima pode continuar ou não; isso é decidido no checkpoint do
playtest com amigos ([roadmap](ROADMAP.md)). Nada fora dos itens *Decided* do [GDD](gdd/README.md) é compromisso: as
fatias acima depois do P, os mock-ups e as ideias estacionadas são uma direção que o dono pode mudar.

## Por dentro, em palavras simples

A engenharia interessante não está nos gráficos (é tudo forma em SVG), e sim em simulações que podem ser repetidas
exatamente: batalhas em tempo real que vários humanos jogam pela internet, e um mundo que roda por dias e nunca mostra
a um time o que ele não deveria ver.

```mermaid
flowchart LR
    subgraph Navegador
        RC["Cliente da sala de combate<br/>(lobby, sala, batalha, sessão)"]
        UI["Cliente do mundo<br/>(mapa, painéis, tela de batalha)"]
        LAB["Laboratório de batalha"]
    end
    subgraph Servidor["Servidor do jogo (Node)"]
        RH["Host da sala"] --> BAT["Simulação de batalha<br/>(packages/battle)"]
        WH["Host do mundo"] --> SIM["Simulação do mundo<br/>(packages/sim)"]
        WH --> J["Junção<br/>(packages/junction)"]
        J --> BAT
        DB[("SQLite:<br/>snapshots + logs de comandos dos mundos,<br/>sessões das salas")]
        WH --> DB
        RH --> DB
    end
    RC -- "teclas" --> RH
    RH -- "quadros da batalha, a sala" --> RC
    UI -- "comandos" --> WH
    WH -- "o que o seu time vê,<br/>só o que mudou" --> UI
    LAB -- "roda uma batalha<br/>no navegador" --> BAT
    CLI["CLI (geo):<br/>bots, varreduras, verificações"] --> SIM
    CLI --> BAT
```

- **Duas simulações.** O mundo (`sim`) e a batalha (`battle`) são programas separados com relógios separados: o
  mundo avança uma vez por segundo, uma batalha 20 vezes por segundo. Uma terceira peça, a **junção**, roda as
  batalhas ao lado do mundo e devolve os resultados. O **host da sala** do modo de combate conduz a simulação de
  batalha direto, sem mundo ([ADR-0011](adr/0011-combat-rooms.md)).
- **Determinísticas.** Com a mesma seed inicial e a mesma lista de comandos, as simulações sempre dão exatamente o
  mesmo resultado, em qualquer máquina e qualquer motor de navegador. Para garantir isso, só usam números inteiros
  (nada de ponto flutuante, nada de aleatoriedade fora de um gerador com seed), e o linter proíbe qualquer coisa que
  possa variar entre máquinas.
- **Um replay é uma seed mais uma lista de comandos.** Um mundo inteiro de três dias entre bots cabe num arquivo
  pequeno. O servidor guarda **snapshots** periódicos e o **log de comandos** no SQLite, então depois de uma queda
  ele reconstrói o mundo exatamente onde estava. Uma sala de combate grava o setup e as teclas de cada batalha do
  mesmo jeito: toda batalha de uma sessão se repete até o mesmo hash, e uma sala reabre pelo seu link depois de um
  reinício.
- **O servidor é a autoridade.** Os navegadores só mandam comandos ("vá para cá", "domine este creep") ou as teclas
  de uma batalha; o servidor confere e roda a simulação. Numa sala, ele transmite os quadros de cada batalha para
  todo jogador e espectador. No mundo, manda a cada time uma **visão**: só o que aquele time vê, e só o que mudou
  desde a última mensagem (um **delta**), uns 200 bytes por segundo por jogador na velocidade normal.
- **Atraso de rede.** Numa batalha rápida, ir e voltar do servidor leva tempo. **Predição no cliente** (*client
  prediction*) é o navegador desenhar o seu próprio creep se mexendo na hora, antes de o servidor confirmar, para
  esconder esse atraso. Ela existe como experimento no laboratório; se o jogo precisa dela é decidido pelas idas e
  voltas medidas em cada batalha do playtest pela internet.
- **Bots e testes sem interface.** A ferramenta de linha de comando (`geo`) joga mundos inteiros de bot contra bot em
  segundos, roda milhares de batalhas da IA em muitas seeds e mostra vitórias, durações e equilíbrio, para que os
  números sejam ajustados com dados antes de alguém jogar. Um **teste de resistência** (*soak test*) derruba o
  servidor várias vezes durante um mundo inteiro e confere que cada jogador termina com exatamente a visão do
  servidor; outro põe salas de oito jogadores e espectadores sob carga.
- **Tecnologias:** TypeScript no Node 26 (o Node roda direto), Preact com signals e SVG no navegador, Vite, `ws` para
  WebSocket, `better-sqlite3`, zod, Vitest (milhares de testes) e Playwright para as capturas de tela.

| Pasta | O que tem lá |
|---|---|
| `packages/sim` | A simulação do mundo: mapa, creeps, economia, névoa, piloto automático, bots |
| `packages/battle` | A simulação de batalha e a IA dela |
| `packages/junction` | Roda as batalhas ao lado do mundo e devolve os resultados |
| `packages/protocol` | As mensagens entre navegador e servidor |
| `apps/server` | O servidor do jogo: mundos, salas de combate, jogadores, persistência, WebSocket |
| `apps/client` | O jogo no navegador (lobby, salas de combate, o mundo), os visualizadores de replay e o laboratório de batalha |
| `apps/cli` | `geo`: mundos sem interface, varreduras de batalha, verificações de determinismo e de rede, o relatório da sessão de uma sala |
| `params/` | Todo número de balanceamento (custos, velocidades, HP), como dado |
| `docs/` | Design, decisões, specs, playtests e status |
| `scripts/capture/` | As ferramentas que tiraram as capturas de tela e os clipes desta página |

## Como o projeto é tocado

Uma pessoa, **o dono** (*the owner*), decide o design; agentes de IA de programação (principalmente o Claude Code)
escrevem rascunhos, implementam e relatam. O trabalho passa por portões explícitos, e nada vira regra do jogo sem o
OK do dono.

- Os **pilares** ([PILLARS](PILLARS.md)) são o filtro de toda ideia: a guerra se ganha na economia e a luta no
  micro; a riqueza é física; qualquer creep pode ser herói; o mundo não espera por você; decisões coletivas têm
  regras; a forma é o significado.
- O **documento de game design** ([GDD](gdd/README.md)) tem um arquivo por sistema, cada um dividido em *Decided*
  (decidido), *Proposal* (proposta), *Parked* (estacionado) e *Open questions* (perguntas em aberto).
- Cada fatia passa por uma **spec** (o quê e por quê), um **plano** (como) e as **tarefas** (os passos, agrupados em
  **fases** chamadas F1, F2…), cada um aprovado pelo dono ([specs](specs/README.md)).
- As escolhas de arquitetura ficam registradas em **ADRs** ([registros de decisão de arquitetura](adr/README.md)),
  *Proposed* (propostos) até o dono marcá-los como *Accepted* (aceitos).
- Cada fase é feita no seu próprio branch do git e entra no `main` quando a verificação completa (tipos, lint,
  formatação, testes) passa. **Checkpoints** e **playtests** com humanos ([PLAYTEST](PLAYTEST.md)) trazem achados de
  volta para o design.

## Palavras que você vai encontrar nos outros documentos

Os outros documentos são em inglês; a tabela mostra o termo como aparece lá.

| Termo | Em palavras simples |
|---|---|
| **M0, M1, M1.5, M2** | Marcos: os grandes passos do [roadmap](ROADMAP.md). O M2, "a emboscada", é o atual |
| **Slice** (A, B, D, R, E-min, K, K+, V, P, G, E, T) | Fatia: um pedaço de um marco, com nome de letra (veja a tabela acima) |
| **Phase** (F1, F2…) | Fase: um passo dentro de uma fatia, um branch do git cada. "R F3" é a fase 3 da fatia R |
| **Spec / plan / tasks** | Os três documentos de uma fatia: o quê, como e os passos |
| **GDD** | Documento de game design: as regras do jogo, um arquivo por sistema |
| **ADR** | Registro de decisão de arquitetura: uma escolha técnica e o porquê |
| **Checkpoint / C1, C2** | Uma parada em que o dono joga ou revisa e traz achados |
| **Owner** | O dono, quem decide o design |
| **`sim`** | A simulação do mundo (`packages/sim`) |
| **`battle`** | A simulação de batalha (`packages/battle`) |
| **Junction** | Junção: a parte que abre uma batalha a partir do mundo e devolve o resultado (também o nome da fatia D) |
| **Tick** | Um passo de uma simulação: um segundo de mundo, ou 50 ms de batalha |
| **×N, multiplier** | Multiplicador: quantas vezes mais rápido que o tempo real o relógio do mundo anda |
| **Seed** | O número que gera um mapa e a aleatoriedade dele; mesma seed, mesmo mundo |
| **Deterministic** | Determinístico: mesma seed e mesmos comandos sempre dão o mesmo resultado |
| **Hash** | Uma impressão digital do estado inteiro, usada para conferir que duas execuções batem |
| **Command** | Comando: o único jeito de agir numa simulação, igual para humanos, regras e bots |
| **Command log** | Log de comandos: a lista de todos os comandos, em ordem; com a seed, é a partida inteira |
| **Snapshot** | Uma cópia salva do estado inteiro num momento |
| **View / delta** | Visão: o que um time pode ver / delta: só o que mudou nela desde a última mensagem |
| **Fog** | Névoa: o que o seu time não está vendo agora |
| **Client prediction** | Predição no cliente: desenhar o seu creep antes da resposta do servidor para esconder o atraso de rede |
| **Core** | Núcleo: o coração da base de um time; faz creeps e recebe entregas |
| **Creep** | Qualquer unidade de um time |
| **DNA** | A forma inata de um creep: quadrado, triângulo ou círculo |
| **Dominate / release** | Dominar: assumir o controle direto de um creep / liberar: devolvê-lo às regras dele |
| **Embodied creep, squad** | O encarnado (o creep que um jogador joga) e o esquadrão que o segue (fatia G, pausada) |
| **Autopilot, rules, preset** | Piloto automático: a lista `condição → ação` de um creep; um preset é uma lista pronta |
| **Stance** | Postura: as regras do piloto automático para encontros (quando pagar, lutar ou fugir) |
| **Strategist, bot** | Estrategista: o jogador do computador que toca um time inteiro |
| **Gambits** | As listas `condição → ação` da IA de batalha |
| **Auto-resolve** | Uma batalha jogada só pela IA, sem humano |
| **Encounter, extortion, safe-conduct** | Encontro com um inimigo na estrada; extorsão, exigir a carga dele; salvo-conduto, a imunidade comprada ao pagar |
| **Spoils** | Espólios: recursos deixados no chão, livres para qualquer um |
| **Wanderers** | Andarilhos: creeps neutros e hostis que caçam creeps carregados |
| **Chronicle** | Crônica: a história da partida, contada em frases |
| **Battle lab** | Laboratório de batalha: a página onde o combate é testado sozinho (`npm run lab`) |
| **Combat mode, room** | Modo de combate, sala: batalhas sem mundo, numa sala em que se entra por link, uma depois da outra (fatia V) |
| **Admin** | O jogador que monta as batalhas de uma sala; o papel passa para outra pessoa se ele sair |
| **Spectator** | Espectador: quem está numa sala assistindo em vez de jogar ("Assistir") |
| **Open room** | Sala aberta: uma sala que o servidor toca sozinho para um playtest público; começa as batalhas e completa os lugares com bots |
| **Session** | Sessão: todas as batalhas de uma sala, gravadas: replays, destaques, melhores momentos, para baixar como arquivo |
| **Kit** | Os movimentos de uma forma na batalha, na tecla Espaço, mais a esquiva |
| **Preparo, aparar, riposta, passo sombrio, golpe pelas costas** | Palavras dos kits: o aviso antes de um golpe; o bloqueio do triângulo num toque rápido, o contra-ataque dele, o salto dele para trás do alvo; um acerto por trás, com o dobro do dano |
| **Sweep, matrix** | Varredura: muitos mundos ou batalhas simulados em muitas seeds, para medir o equilíbrio |
| **Soak test** | Teste de resistência: uma execução longa que derruba e reinicia o servidor para provar que nada se perde |
| **Playtest** | Uma sessão em que humanos jogam e contam o que foi divertido ou confuso |

O glossário completo dos termos do jogo fica no [GLOSSARY](GLOSSARY.md).

## Experimente

Você precisa do Node 26 (`nvm use` pega a versão do `.nvmrc`).

```bash
npm install
npm run dev:combat -- --clients 3        # uma sala de combate, uma aba do navegador por jogador
npm run lab                              # o laboratório de batalha
npm run dev:multi -- --clients 1 --bot   # um mundo contra o bot, numa aba do navegador
npm run geo -- sim --seed 42             # um mundo inteiro de bot contra bot, com relatório em runs/
npm run capture                          # tira de novo as capturas desta página, em runs/
npm run capture:kits                     # grava de novo os clipes dos kits (precisa do ffmpeg), em runs/
```

O `dev:combat` compila o cliente, sobe um servidor e abre uma aba por jogador ("Admin", "Jogador 2", "Jogador 3"); uma
sala também pode ser criada no lobby em `http://localhost:8080`, depois de `npm run build` e `npm run server`. A
interface do jogo está em português; o repositório inteiro (código, documentos, commits) está em inglês, com exceção
desta página. Mais comandos estão no [CLAUDE.md](../CLAUDE.md).

## Como ajudar

O geometrix é código aberto sob a [GNU AGPL v3.0 ou posterior](../LICENSE), e contribuições são bem-vindas:

- **Jogue** quando um link de playtest for divulgado, e conte o que foi divertido ou confuso. Issues com impressões,
  ideias e perguntas sobre a arquitetura são bem-vindas.
- **Código.** Comece pelo [painel de status](dashboard/current-status.md); as convenções estão no
  [CLAUDE.md](../CLAUDE.md), e o fluxo de trabalho com agentes de IA no [guia do harness](HARNESS.md). O
  `npm run check` (tipos, lint, formatação e testes) precisa passar.
- **Hospedagem.** Hoje o jogo roda na máquina do dono, por um túnel. Se ele chegar a um MVP, vai precisar de um
  servidor de verdade; se você pode ajudar a hospedá-lo, abra uma issue.

## Para onde ir depois

| Para… | Leia |
|---|---|
| Ver onde o projeto está agora | [Painel de status](dashboard/current-status.md) |
| Entender as regras do jogo | [Pilares](PILLARS.md) → [GDD](gdd/README.md) → [Glossário](GLOSSARY.md) |
| Ver a ordem de construção | [Roadmap](ROADMAP.md) |
| Entender as escolhas técnicas | [ADRs](adr/README.md) |
| Rodar ou participar de um playtest | [PLAYTEST](PLAYTEST.md) |
| Trabalhar no projeto com agentes de IA | [Guia do harness](HARNESS.md) |
