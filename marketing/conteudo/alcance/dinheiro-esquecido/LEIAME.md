# "O novo app da Caixa acha dinheiro esquecido?" (41,9 s) · Appliquei News

Reel de **qua 02/12/2026** (faltam 31), 19h, Instagram, TikTok e YouTube Shorts.
Tema escolhido pelo fundador no dia, a partir do Google Trends (`npm run tendencias`:
"novo app caixa dinheiro esquecido", 50 mil+ buscas em 24 h, 02/12 16h50), pedindo
"viral" e **sem Beto e Lia** desta vez. Voz Charon, sem vinheta, pergunta na tela desde
o quadro 0, legenda sincronizada. Apuração do pauteiro em `equipe/pauteiro.md`
(só trechos de busca: o WebFetch não abriu nenhum domínio).

- `../../publicar/12-02-12-news-dinheiro-esquecido.mp4`: **o arquivo para postar**
  (capa no 1º quadro, selo "Faltam 31 dias") e `-capa.png`.
- `pacote.md`: textos das três redes. `video.html`, `narracao.json`,
  `narracao-charon-leitura.wav` (take aprovado; `LEITURA=` refaz os cortes sem gastar cota; a frase 2 foi
  regravada à parte em `narracao-charon-frase2-leitura.wav`, depois do relatório do pauteiro),
  `legenda.json`, `trilha.wav`, `capa.json`/`capa.png`.

## Os números

| Dado | Valor | Fonte |
| --- | --- | --- |
| A receber (SVR) | R$ 6,03 bi (24,61 mi de pessoas físicas, R$ 4,41 bi; 2,23 mi de empresas, R$ 1,62 bi) | BC, divulgado em 10/11/2026, via Agência Brasil |
| Devolvido desde 2022 | R$ 16,75 bi a 44,91 mi de beneficiários | idem |
| Valores até R$ 10 | 69,51% **de quem tem valor a receber** (fatia de beneficiários, não do dinheiro) | idem |
| App da Caixa | no ar desde 09/11/2026; mostra saldos e extratos das contas na Caixa; a Caixa diz que são recursos dos próprios clientes | Tecnoblog (a data 01/12 não foi confirmada: o cartão na tela não traz data), Exame, O Tempo (24/11) |
| Consulta | CPF e data de nascimento; devolução: gov.br prata/ouro + chave Pix; gratuita; o BC não envia link nem cobra | páginas do SVR e do BC citadas em reportagens |

**Não confirmado (não entrou no vídeo):** prazo de 12 dias úteis, herdeiros (inventário),
poupança social digital no app novo, valor médio. A Exame está sem data (não usada na tela).
O saldo a receber já foi R$ 10,6 bi (12/05) e R$ 5,65 bi (09/2026); a queda veio da
transferência ao fundo do Desenrola 2.0 (o vídeo não fala disso, política).

**O que medir (48 h):** tempo médio e pulos contra a gasolina (11,2 s) e a regra 50-30-20
(30/11); compartilhamentos (pedido "pra quem nunca conferiu"); **origem das visualizações**
(busca × Reels): a hipótese é que a pergunta do gancho seja a mesma que as pessoas digitam.

## O que a equipe achou (02/12, antes das 19h) e o que mudou

Relatórios em `equipe/`: `conferencia-final.md` (pauteiro), `analista.md`, `algoritmo.md`, `sonoplasta.md`.

| Achado | O que foi feito |
| --- | --- |
| Fala "ainda **sem dono**": os R$ 6,03 bi têm dono (26,8 mi de CPFs e CNPJs) | Frase 2 regravada (Charon, 1 pedido): "São seis bilhões **esquecidos**". Legenda e tela seguem a fala nova |
| Tela "69,5% **dos valores**": é fatia de beneficiários, não do dinheiro | "69,5% de quem tem valor: até R$ 10"; legenda do Instagram: "beneficiários" |
| "dados do BC de 10/11" (10/11 é a divulgação; outros veículos dizem dados de setembro) | "divulgado pelo BC em 10/11/2026" |
| Data do Tecnoblog (01/12) não confirmada | Cartão sem data ("reportagem recente") |
| Chip e aviso diziam o que o app faz como fato | Atribuídos: "diz a Caixa: saldos das suas contas" e "Segundo a Caixa, o app mostra saldos…" |
| **Legenda da cena do golpe ~1,5 s atrasada** (3 agentes viram: o script casava a pausa errada) | `legenda-tempos.py` corrigido (escolhe as pausas pelo ritmo de sílabas); legenda e o carimbo "golpe" agora seguem a voz |
| Efeitos (moedas, "pops") tocavam sob "Cuidado: o Banco Central…" | `trilha-alcance.py --sem-moedas --sem-pops` |
| Áudio terminava em seco | Fade de 0,5 s no fim |
| Tela parada de 0 a 7 s (retenção) | Saldo "exemplo" rola de R$ 0,00 a 312,40 desde o 1º quadro; chip entra em "A Caixa diz" |
| R$ 6,03 bi só em 26 px; cena 3 parada | Número grande em contagem ("São seis bilhões"); checks ✓ nos 3 passos |
| Pacote | Legendas das 3 redes com as palavras de busca; comentário fixado novo (SIM/NÃO) e 2º fixado com aviso de golpe (IG); título do YouTube com "Como consultar…" |

**Não confirmado** (só a tela do BC resolve): se a consulta pede login gov.br (o pauteiro leu que não),
a data do Tecnoblog, a nota original da Caixa. **Só o ouvido confirma:** leitura de "gov.br", "Pix",
"CPF", "dois mil e vinte e dois" (ver "Ouvir antes de postar" em `pacote.md`).
