# Appliquei (@app.liquei): leitura dos Reels de 23/11 a 30/11 e propostas para o roteiro v1

Analista do estúdio. Leitura feita na **seg 30/11, às 10h17 (horário de Brasília)**.
Os números vêm da Instagram Graph API v21.0 (/media + /insights da conta e de cada
Reel). Dados brutos (sem token) na pasta de trabalho da sessão (`dados/ig.json` e
`dados/ig2.json`); nada foi gravado em `marketing/metricas/instagram/`.

Marcação: **[DADO]** veio da API ou de arquivo do repositório; **[CONTA]** é conta
feita sobre dado; **[HIPÓTESE]** não foi medido.

**Avisos antes dos números**

- **Amostra pequena, e nesta semana menor ainda.** Os dois Reels novos alcançaram 6 e
  15 pessoas. Com isso, tempo médio e pulos deles **não dizem nada sobre a abertura**.
- **Seguidores: 21**, os mesmos de 23/11. +0 na semana. [DADO]
- **Duração do tarifas:** o arquivo do repositório tem 49,5 s (51,2 s com capa), mas o
  postado foi renderizado de novo com Beto e Lia. Retenção aproximada.
- **Duração do Reel de 28/11 (13º × rotativo):** não sei. Não há arquivo dele no
  repositório e ele não está em `api/_lib/reels-duracoes.json`.
- **Black Friday Pix:** 25,7 s, conferido com ffprobe no arquivo de `publicar/`. [DADO]
- `follows` e `profile_visits` por Reel continuam "not supported" na API.

## 1. O que mudou desde 23/11

| Data e hora      | Série   | Legenda (1ª linha)                        | Views | Alcance | Salvos | Compart.     | Inter. | Tempo (s) | Dur. (s) | Ret.  | Pulos  |
| ---------------- | ------- | ----------------------------------------- | ----- | ------- | ------ | ------------ | ------ | --------- | -------- | ----- | ------ |
| seg 23/11 18h30  | Explica | Você pode estar pagando tarifa à toa      | 150   | 130     | 0      | 2 (1,5%)     | 3      | 3,3       | ~49,5    | ~7%   | 87,2%  |
| qua 25/11 19h00  | News    | Black Friday: vai pagar no Pix?           | 13    | **6**   | 0      | 0            | 1      | 5,0       | 25,7     | 19%   | 44,4%  |
| sáb 28/11 11h06\* | Explica | Seu 13º contra um juro de 446%            | 21    | 15      | 0      | 0            | 2      | 6,2       | ?        | ?     | 56,3%  |

\* Fora da grade: era o Explica de **sex 27/11 às 19h** (calendário) e saiu no sábado
às 11h06. Não entra na comparação de abertura (regra da `analise-metricas.md`).

**Leitura**

- **Tarifas fechou mal** [DADO]: de 2,5 s (parcial de 23/11) para **3,3 s**, ~7% de
  retenção e **87% de pulos**, o pior tempo médio da grade. Compart. 1,5% (2), acima
  da linha de base (0,6%), mas 0 salvos e 0 comentários. Não confirmei se saiu com a
  vinheta antiga de 0,5 a 3 s (o vídeo postado não está no repositório).
- **Black Friday Pix praticamente não foi distribuído** [DADO]: 6 contas alcançadas em
  5 dias. Os Reels da grade anteriores chegaram a 64–308 pessoas. O alcance diário da
  conta mostra o mesmo: 95 em 23/11, 35 em 24/11, **4 em 25/11, 2 em 26/11, 0 em
  27/11**, 12 em 28/11 e 3 em 29/11 (API, número "estimado").
- Por isso **o teste da cena de quem assiste (25/11) não tem leitura.** Os 44% de
  pulos e os 19% de retenção são de 6 pessoas, provavelmente seguidores (público
  quente). Não dá para dizer que a abertura funcionou nem que falhou.
- **O 13º × rotativo também teve alcance mínimo** (15) [DADO]. Parte é o horário de
  sábado de manhã (o "salário cai até amanhã", às 6h, alcançou 7). Parte pode ser a
  mesma trava do 25/11. [HIPÓTESE]
- **Por que o 25/11 não foi distribuído:** não sei. Hipóteses, sem dado para separar:
  (a) a conta ficou fora das recomendações (Status da conta) por algum Reel ou
  legenda; (b) o tema "golpe no Pix" caiu em filtro de conteúdo sobre fraude;
  (c) só azar do teste inicial com não seguidores. **Isto pesa mais que qualquer
  ajuste no roteiro:** se a conta não estiver elegível para recomendação, o Reel de
  hoje também vai alcançar ~10 pessoas.
- **Conta, 16 a 30/11** [DADO]: 583 views, alcance 292, 11 visitas ao perfil, 0
  cliques no link, 4 compartilhamentos, 0 salvos, 10 contas engajadas.

## 2. Contra a linha de base e a meta

Linha de base (04/11): 5,6 s; 14%; salvos 0,1%; compart. 0,6%. Meta: tempo médio
> 10 s e retenção > 30%.

|                             | Linha de base | Grade com abertura nova até 23/11 (7 Reels) | Tarifas (23/11) | BF Pix (25/11)\*\* | Meta   |
| --------------------------- | ------------- | ------------------------------------------- | --------------- | ------------------ | ------ |
| Tempo médio                 | 5,6 s         | 6,0 s (mediana 5,3)                         | 3,3 s           | 5,0 s              | > 10 s |
| Retenção                    | 14%           | 15% (mediana 13%)                           | ~7%             | 19%                | > 30%  |
| Pulos (`reels_skip_rate`)   | —             | 80,9%                                       | 87,2%           | 44,4%              | —      |
| Compart. ÷ alcance          | 0,6%          | 1,1% (média dos 7)                          | 1,5%            | 0%                 | > 1%   |
| Salvos ÷ alcance            | 0,1%          | 0%                                          | 0%              | 0%                 | > 2%   |

\*\* 6 contas alcançadas: fora de qualquer conclusão.

[CONTA] Os 7 Reels: Copom, garantia, gasolina, sexta 13, Black Friday 16/11, 13º e
tarifas (com o número final de 3,3 s). Retenção média sobre os 6 que têm duração.

**Resumo honesto**

- **Nenhum Reel novo bateu a meta.** Só a gasolina (11/11) bateu até hoje: 1 de 8
  Reels da grade desde 04/11.
- **Salvos: 1 em 17 Reels desde 26/10.** O perfil não gera salvos.
- **Compartilhamento é o único sinal que se mexe:** garantia 3,3%, News #2 2,1%,
  tarifas 1,5%, 13º 1,4%.
- **O problema desta semana foi distribuição, não abertura.**

## 3. Propostas para o roteiro v1 da regra 50-30-20

O fundador decide. Regra da casa: **uma mudança de conteúdo por vez**. Como o teste
da cena de quem assiste (25/11) ficou sem leitura, a proposta é **repetir esse mesmo
teste hoje** e tratar o resto como correção do que já é combinado.

### 3.1 Abertura do segundo 0 (o teste de hoje)

O que o v1 tem: a pergunta "Ganha três mil por mês?" e R$ 3.000 se partindo em 3
barras.

- [DADO] Aberturas com pergunta ficaram em ~5 s: parcelado 4,8 s, sexta 13 5,3 s,
  13º ("Ganha até R$ 5 mil?") 6,9 s. Os que seguraram abrem com uma coisa concreta já
  em movimento: gasolina (tanque enchendo, 11,2 s), geladeira (7,7 s).
- [HIPÓTESE] "Ganha três mil?" faz quem não ganha R$ 3 mil se sentir de fora no 1º
  segundo (o relatório do algoritmo aponta o mesmo).

**Proposta:**

- **Tela (quadro 0):** a cena de quem assiste. A tela do celular com a notificação
  "Salário recebido: + R$ 3.000,00" já entrando. No 1º segundo o valor se parte em 3
  potes com contadores rolando (1.500 / 900 / 600). `REGRA 50-30-20` escrito em cima
  desde o quadro 0. Nada de "APPLIQUEI" grande nem cara de anúncio.
- **Fala (0 s), afirmação em vez de pergunta:** "Caiu o salário: três mil. Mil e
  quinhentos pra casa, novecentos pra você, seiscentos pro futuro. É a regra
  cinquenta, trinta, vinte."
- **Medida:** pulos abaixo de 75% (grade: 80,9%) e tempo médio acima de 7 s, **desde
  que o alcance passe de ~60 pessoas**. Abaixo disso, a leitura volta a não valer.

### 3.2 Duração: de ~39 s para 25–28 s (correção, não teste)

- [DADO] O v1 termina perto de 39 s (o CTA começa aos 35 s). O combinado do Explica é
  20–35 s.
- [DADO] Curva da gasolina (o melhor Reel): ~28% ainda vendo aos 3 s, ~17% aos 7 s,
  patamar de 13–15% até ~25 s e ~4% no fim. Na garantia, ~7% do meio ao fim.
- [CONTA] Com o tempo médio típico da grade (~6 s), 30% de retenção só sai com ~20 s
  de vídeo. Em 35 s, seriam precisos 10,5 s. Encurtar melhora a porcentagem, mas não
  o tempo absoluto.
- [CONTA] Um CTA aos ~25 s chega a umas 2 a 3 vezes mais gente do que aos 35 s.

**Corte sugerido** (tempos estimados; conferir com ffprobe depois da voz):

| s     | Fala                                                                                                            | Tela                                               |
| ----- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 0     | Caiu o salário: três mil. Mil e quinhentos pra casa, novecentos pra você, seiscentos pro futuro. É a regra cinquenta, trinta, vinte. | notificação + R$ 3.000 se partindo em 3 potes |
| ~6    | Casa: aluguel, mercado, luz. Você: o lanche, a série. Futuro: reserva e dívida.                                 | os 3 potes enchendo juntos, com ícones             |
| ~11   | O Beto chama tudo de necessidade. O delivery de todo dia vira "comida", e o pote do futuro zera.                | delivery transbordando do 50 para o 20             |
| ~17   | A Lia separa os seiscentos primeiro: em um ano, sete mil e duzentos, sem contar rendimento.                     | contador 600 × 12 = R$ 7.200                       |
| ~22   | Na dúvida: dá pra viver um mês sem? Então é desejo.                                                             | regra de bolso                                     |
| ~25   | Manda pra quem diz que o salário nunca sobra. E salva pra fazer a conta com o seu.                              | CTA + "segue" + aviso de valores e personagens     |

As três falas de 5 a 19 s do v1 viram uma de ~5 s. Beto, Lia e a regra de bolso ficam.

### 3.3 CTA: compartilhar primeiro, salvar depois

- [DADO] Salvos: 1 em 17 Reels. Compartilhamento é o único que reage (até 3,3%) e é a
  métrica de maior peso na `analise-metricas.md`.
- [DADO] O v1 só pede "Salva" e "segue". O pedido de envio **falado para uma pessoa
  concreta** já é combinado, então colocá-lo é correção, não teste.
- [HIPÓTESE] A 50-30-20 é tema de consulta, e por isso o candidato mais natural do
  perfil a gerar salvos. Vale manter o "salva" como 2ª frase.
- A ideia de pedir o envio antes dos 10 s fica para o teste de 09/12, como planejado.
  Hoje ele vai no fim, mas aos ~25 s e não aos 35 s.
- Comentário fixado: "Você é o Beto ou a Lia?" (combinado, 0 comentários desde 09/11).

### 3.4 Vinheta: não

- [DADO] A gasolina (sem vinheta) é o único Reel que bateu a meta. O tarifas, cuja
  versão do repositório tem a vinheta de 0,5 a 3 s, fez 3,3 s e 87% de pulos (não
  confirmei se a versão postada tinha a vinheta).
- O v1 já diz "sem vinheta". Manter assim, e a faixa APPLIQUEI EXPLICA só na capa e
  pequena no vídeo. No quadro 0, a maior coisa na tela é o R$ 3.000 e o 50-30-20.

## 4. Antes das 19h (não é conteúdo, mas pesa mais que o roteiro)

1. **Status da conta no Instagram** (sócio, dono da conta): ver se a conta e os
   Reels de 25/11 e 28/11 estão "qualificados para recomendação". Sinal: alcance de
   6 e 15 contra 64–308 antes. Se houver restrição, resolver antes de postar.
2. **Print das Estatísticas do Black Friday Pix:** fontes (aba Reels × Feed ×
   Stories) e a fatia de não seguidores. Isso diz se o Reel foi mostrado fora da base.
3. **Postar às 19h, agendado.** O Explica de 27/11 saiu no sábado às 11h06.
4. **Registrar as durações** em `api/_lib/reels-duracoes.json`: BF Pix 25,7 s,
   tarifas (versão postada), 13º × rotativo, 13º de 18/11 e GTA.

## Onde registrar (proposta, não feito)

O fundador ou o produtor decidem se entra em `marketing/metricas/LEIAME.md`:

- o tarifas fechou em 3,3 s, ~7% e 87% de pulos;
- o teste da cena de quem assiste (25/11) ficou sem leitura: alcance de 6;
- queda de distribuição da conta de 25/11 em diante, com causa a verificar;
- 21 seguidores em 30/11 (+0 na semana).
