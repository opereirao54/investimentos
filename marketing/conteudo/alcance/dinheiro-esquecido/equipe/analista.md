# Appliquei News "O novo app da Caixa acha dinheiro esquecido?": leitura do analista (qua 02/12, antes das 19h)

Analista do estúdio. Leitura da Graph API feita na **qua 02/12, 17h12 (Brasília)**, chamando
`buscarInstagram` com `IG_TOKEN`/`IG_USER_ID` do ambiente; o retrato ficou só na pasta de
rascunho da sessão e **nada foi gravado em `marketing/metricas/instagram/`**. O token não foi
escrito em lugar nenhum. O vídeo não foi alterado; este arquivo é a única escrita.

Marcação: **[DADO]** veio da API, de arquivo do repositório ou do vídeo; **[CONTA]** é conta
sobre dado; **[HIPÓTESE]** não foi medido. Continua a leitura de 30/11
(`../../regra-50-30-20/equipe/analista.md`).

**Aviso de amostra:** nenhum Reel recente passou de 150 views; os dois de 25/11 e 28/11
alcançaram 6 e 15 pessoas. Quase tudo abaixo é padrão a observar, não conclusão.

## 1. Métricas atualizadas (21 seguidores, +0 desde 23/11)

| Reel | Quando | Views | Alcance | Compart. | Salvos | Coment. | Tempo médio | Retenção | Pulos |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Regra 50-30-20 (1º com voz Sulafat) | seg 30/11, 18h30, ~51 h no ar | 129 | 112 | 0 | 0 | 0 | **6,2 s** | ~15% [CONTA: 6,2 ÷ 40,5 s do mp4] | não puxei |
| 13º × rotativo (13º Reel) | sáb 28/11, 11h06 (fora da grade) | 21 | 15 | 0 | 0 | 0 | 6,2 s | sem duração registrada | 56,3% (leitura de 30/11) |
| Black Friday Pix | qua 25/11, 19h | 13 | 6 | 0 | 0 | 0 | 5,0 s | 19% (25,7 s; 6 pessoas) | 44,4% (idem) |
| Gasolina (referência, a única acima da meta) | 11/11 | 369 | 308 | 1 (0,3%) | 0 | 0 | **11,2 s** | 32% (35,4 s) | 76% (print de 12/11) |

- **Nenhum Reel novo desde 25/11 além do 28/11 e do 30/11** [DADO]. O 28/11 e o 25/11 não
  mudaram desde a leitura de 30/11 (a distribuição parou); só a regra 50-30-20 ainda dá número.
- **Contra a meta (tempo médio > 10 s, retenção > 30%):** a regra 50-30-20 ficou em 6,2 s e
  ~15%: **não bateu**. Contra a gasolina (11,2 s): 5 s abaixo. Contra a média de 30 dias
  (6,7 s, 20,4%): um pouco abaixo. [DADO/CONTA]
- **Distribuição voltou um pouco, sem sinal de abertura:** alcance 112 e 1,15 view por pessoa,
  dentro da faixa 64–150 desde 16/11, contra 6 e 15 dos Reels de 25 e 28/11. O 50-30-20 abriu
  com afirmação e 3 potes, e o tempo médio (6,2 s) ficou na média da grade (5,9 s): a
  abertura nova ainda não segurou. [DADO + HIPÓTESE]
- **Compartilhamento zerou** nos três últimos Reels; **0 salvos** (1 em 17 Reels); **0 seguiram
  pelos Reels** nem cliques no link em 30 dias. 30 dias: 12 Reels, 1.708 views, compart.
  0,9% (14), 34 visitas ao perfil. [DADO]
- **Operação:** o 30/11 saiu às 18h30, não às 19h; o 28/11 às 11h06. Não pesa na leitura
  (quase toda view vem de não seguidores), mas hoje convém agendar às 19h. [DADO]

## 2. O vídeo pronto contra o que a conta aprendeu

Quadros vistos nos segundos 0, 1, 2, 3, 5, 8, 12, 20, 28, 35 e 40, mais 0,07 a 0,7 s
(rascunho em `/tmp/claude-0/-home-user-investimentos/51d26e10-b85c-5b2a-9f00-4290f4bc21bb/scratchpad/analista/`).

| Ponto | Achado | Veredito |
| --- | --- | --- |
| **Gancho no quadro 0** | A pergunta é a maior coisa na tela desde 0,07 s (o quadro 0 é a capa vermelha, ~1 quadro; já se viu que a capa não é a causa). A voz começa em 0,24 s e a legenda em 0,2 s. Sem vinheta. | Cumpre o combinado. |
| **Movimento de 0 a 6,8 s** | Dos 0,07 s até a cena 2 a pergunta e o celular "Saldo · exemplo R$ 312,40" ficam parados; só a lupa balança e a legenda troca. O chip "são saldos das suas contas" só entra em ~5 s. Há **0,8 s de silêncio** logo após a pergunta (3,1 a 3,9 s). Em seguida a fala "A Caixa diz que ele mostra o saldo das suas contas" **responde parte da pergunta** e esvazia a curiosidade. | **Ponto fraco.** A gasolina (visor subindo) bateu a meta; a garantia (tela parada de 1 a 3 s) teve 86% de pulos. [DADO de `LEIAME.md`] O gancho é pergunta, e perguntas ficam em ~5 s. [DADO] |
| **Duração** | 41,9 s (30 a 45 s). A gasolina tinha 35,4 s. | Dentro do combinado. Mas [CONTA]: com o tempo médio típico de ~6 s, 41,9 s dá retenção de ~15%; só uma abertura que segure muda isso. |
| **Cena 2 (6,9 a 14,2 s)** | Duas manchetes com data e fonte, depois o cartão "O caminho oficial". O número da pauta, **R$ 6,03 bi**, aparece só em 26 px (`.peq`, `video.html:57`) quando a voz diz "seis bilhões" (12,0 s). | Bom conteúdo, mas o número que mais prende é pequeno e não se mexe. |
| **Cena 3, passo a passo (14,5 a 23,6 s)** | 9 s. Os 3 passos entram (15,5 s; 16,9 s; 19,3 s) e depois **ficam parados de ~20 a 23,7 s**, ocupando só o terço de cima. | **Queda provável de retenção** [HIPÓTESE]: ~4 s sem nada novo. |
| **Cena 4, números (23,9 a 30,35 s)** | O R$ 16,75 bi conta de 0 até o valor em ~1 s (bom). Mas o cartão traz 4 números juntos (16,75 bi, 44,9 mi, 69,5%, "até R$ 10") e a fala gasta ~1,5 s dizendo o ano "dois mil e vinte e dois". "A maioria é pouco" esvazia o fecho da cena. | Denso, mas tem movimento. Menor risco que a cena 3. É informação verificada: **não cortar**. |
| **Cena 5, golpe (30,65 a 37,65 s)** | É a cena de segurança (BC não manda link, não liga, não cobra). **Os tempos de palavra em `legenda.json` de 31,5 a 37,5 s andam em degraus uniformes (0,42 s e 0,85 s) e as 5 últimas palavras "Quem pede pagamento é golpe." caem em 37,03 a 37,46 s (~0,4 s para 5 palavras).** Isso não é fala humana. [DADO do arquivo] | **Legenda e carimbo "golpe" (ligado a `é golpe`) provavelmente atrasados ~0,5 a 1 s nessa cena** [HIPÓTESE: não ouvi o áudio com a legenda]. |
| **Legenda sincronizada** | Grupos de 2 a 4 palavras, palavra dita em verde, caixa escura legível; bem na faixa livre, ~1430. Nos demais trechos os tempos parecem reais. | Bom, exceto a cena 5. |
| **Faixa 1340 a 1520** | Livre em todas as cenas, só com a legenda. **Folga zero na cena 2**: a borda de baixo do cartão "O caminho oficial" chega a ~1340 (conferi nos quadros 12 e 13 s; o cartão começa em 930 px). O chip "são saldos..." (1240) fica logo acima. | OK; se mexer na cena 2, suba o cartão ~40 px. |
| **Fecho / CTA** | "Manda pra quem nunca conferiu. E segue o Appliquei." a partir de 37,95 s, com o selo "Faltam 31 dias" e o aviso. É falado, para uma pessoa concreta, como combinado. | Cumpre. Só chega a quem fica até 38 s (a gasolina tinha ~4% no fim). |
| **Pacote** | 1ª linha da legenda = gancho; comentário fixado com pergunta; 19h; selo e data. | Conforme `analise-metricas.md`. |

Pendência de painel (não é do vídeo): `api/_lib/reels-duracoes.json` não tem o 30/11 (40,5 s),
o 25/11 (25,7 s), o 28/11 (?) nem este Reel (41,9 s, abre com "O novo app da Caixa"): o painel
mostra "—" na retenção deles.

## 3. As 3 mudanças de maior impacto e menor custo antes das 19h

Nenhuma regrava voz. Todas são de tela ou de tempo. Não são "teste novo": movimento desde o
quadro 0 e legenda sincronizada já são combinados; o teste de hoje continua sendo o **tema do
Trends**.

1. **Dar movimento de número ao segundo 0 a 7 (tela; a que mais vale).** Hoje 0,07 a 6,8 s é
   a mesma imagem. Proposta: o saldo "exemplo" do celular **rola de R$ 0,00 a R$ 312,40 em ~1 s**
   (como o visor da gasolina), mantendo o rótulo "Saldo · exemplo", e o chip "são saldos das
   suas contas" entra em ~3,9 s junto com "A Caixa diz", não em 5 s. Por quê: o grosso das
   pessoas sai antes dos 3 s (gasolina: ~50% em 1 s, ~28% em 3 s; pulos de 76% a 87% na
   grade), então o que vem depois só é visto por 15 a 25%. [DADO] Que mude a retenção é
   [HIPÓTESE]. Custo: um ajuste em `video.html` (cena 1) e re-render.
2. **Dar vida às cenas 2 e 3 (tela).** (a) Em 12,0 s, quando a voz diz "seis bilhões",
   ampliar **R$ 6,03 bi** para um número grande em contagem dentro do cartão, no lugar do
   texto de 26 px. (b) De 20 a 23,6 s, marcar os 3 passos com um "ok" ou um destaque, um a um,
   nas palavras "valor?" (19,4 s), "devolução" (21,0 s) e "Pix" (23,3 s), para a cena
   deixar de ficar parada. Por quê: a cena 3 é o trecho mais parado depois da abertura, e o
   número da pauta fica pequeno. [HIPÓTESE]. Custo baixo: só tela.
3. **Conferir e corrigir a sincronia da legenda e do carimbo "golpe" de 31 a 37,6 s (tempo).**
   Ouça o trecho com a legenda ligada; se atrasar, refaça os tempos dessas palavras em
   `legenda.json` (o take `narracao-charon-leitura.wav` já está aprovado, sem gastar cota) e
   renderize de novo. Por quê: a legenda sincronizada é a mudança em teste desde 18/11, e
   essa cena é a de segurança (o fundador precisa que "o BC não cobra taxa" seja lido certo
   por quem assiste sem som). Custo: ~2 min de conferência.

**Se só der tempo de uma: a 1.** Quanto mais cedo o Reel perde a pessoa, menos o resto
importa, e é o único ponto onde a conta já tem dado (gasolina × garantia). A 3 vale a
conferência de 2 minutos mesmo sem as outras, porque é erro, não gosto.

**O que NÃO mexer**
- **A pergunta do gancho, palavra por palavra** ("O novo app da Caixa acha dinheiro
  esquecido?"): é o que as pessoas digitam no Trends e na busca; é o próprio teste de hoje.
- **A voz Charon e o texto falado** (cota; o take está aprovado) e **a ordem das cenas**.
- **O pedido de envio no fim.** O "manda pra quem nunca conferiu antes dos 10 s" é o teste
  planejado de 09/12; mexer hoje mistura dois testes.
- **A cena 5 (golpe) e as linhas de fonte/data/aviso**: são o que torna o conteúdo seguro
  (CVM/CDC) e correto; só a sincronia entra (mudança 3).
- **A duração (41,9 s)**: dentro de 30 a 45 s. Cortar pausas para ~39 s é possível
  (0,8 s após a pergunta, 0,5 s antes de "São seis bilhões", ~0,9 s antes de "Tem valor?"),
  mas obriga a re-sincronizar tudo; só vale se o render for rápido. Ganha % de retenção, não
  tempo médio.
- **A faixa 1340 a 1520, o selo "Faltam 31 dias", a capa vermelha, o 19h**, e **não** pôr
  Beto e Lia de volta.

## 4. O que medir em 48 h (para saber se o tema de Trends funcionou)

**Regra antes de ler:** com alcance abaixo de ~60 pessoas, tempo médio e pulos **não valem**
(mesma régua da leitura de 30/11). O alcance da conta caiu desde 25/11 por causa que não
sei; isso pesa mais que o tema.

**Quando:** 20h de hoje (1 h: o Reel passou de 60 de alcance?), **qui 03/12 19h (24 h)** e
**sex 04/12 19h (48 h)**. Peça o print das Estatísticas do Reel, porque origem e curva não vêm
pela API.

| O que | Onde | Referência para comparar | O que seria "funcionou" |
| --- | --- | --- | --- |
| **Origem das views** (Reels × Feed × Perfil × Stories × Explorar e, se a tela mostrar, Pesquisa) | print das Estatísticas | gasolina: Stories 52,5%, Reels 40,4%, Feed 5%, Explorar 1,6%; garantia: Reels 54%, Feed 41% | parte fora da aba Reels e dos Stories do fundador (Explorar/Pesquisa/Perfil) acima da gasolina (6,6%). Se vier de Stories, é o fundador compartilhando: **não vale como prova de tema** [DADO de 12/11]. |
| **Alcance e views** | API (`npm run metricas:instagram`) | 112 (50-30-20); média 30 d: 142 views; gasolina 308 | passar de ~300 de alcance sem Stories |
| **Pulos** e curva em 1, 3, 7 s | print / `reels_skip_rate` | gasolina 76% (~28% em 3 s); grade 80,9% | pulos abaixo de 76% |
| **Tempo médio e retenção** | API (com a duração 41,9 s no registro) | meta 10 s e 30%; gasolina 11,2 s e 32%; 50-30-20 6,2 s e ~15% | > 10 s e > 30% |
| **Compartilhamentos ÷ alcance** | API | bom > 1%; grade 0,9%; garantia 3,3% | ≥ 1% (o pedido "pra quem nunca conferiu") |
| **Salvos** | API | 1 em 17 Reels | qualquer salvo já é sinal: o passo a passo é de consulta [HIPÓTESE] |
| **Seguidores, visitas ao perfil, cliques no link** | API (conta) | 21 seguidores, 34 visitas em 30 d, 0 cliques | +3 seguidores ou visitas acima de ~10 no dia |
| **Comentários** | API | 0 desde 09/11 | respostas ao "Já consultou? Conta aqui" |

- **A leitura mais limpa da busca está no TikTok e no Shorts**, onde o painel separa "busca"
  de "para você": peça os prints de origem dessas duas redes também. [HIPÓTESE: não confirmei
  os rótulos de hoje; o fundador ou o sócio confirmam na tela.]
- **Limite honesto:** hoje mudam juntos o tema (Trends), a ausência de Beto e Lia, a voz
  Charon, a pergunta na tela e a legenda. Se o Reel for bem, não dá para dizer que foi o tema
  só pelo número; o que dá é comparar a **origem** (busca/Explorar) e o compartilhamento. Se
  ficar na média (alcance ~100, 6 s), a leitura é "o tema não destravou a distribuição".
- Se o alcance for de ~10 pessoas de novo, é o problema da conta de 25/11 (elegibilidade a
  recomendação: Status da conta, a verificar pelo sócio), não o tema.

## Para o COMBINADOS / LEIAME (proposta, não feito)

- 30/11 fechou em 6,2 s, ~15% de retenção e 0 compart.; a abertura com afirmação não bateu a meta.
- Teste do 02/12: **tema de busca em alta (Trends)**, sem personagens; ler em 03 e 04/12 pelo quadro acima.
- Acrescentar as durações dos 4 Reels ao `reels-duracoes.json`.
