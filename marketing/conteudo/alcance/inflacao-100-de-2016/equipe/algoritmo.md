# Algoritmo · Reel "R$ 100 de 2016 hoje valem só R$ 62" · sex 11/12/2026 (faltam 22 dias)

Análise e proposta; o fundador decide tema, abertura e CTA. Escrito às ~13h45 de Brasília.
`equipe/pauteiro.md` ainda não existia: usei a tabela `ANO` do `video.html` como provisória
(2017 a 2025 conferem com o que conheço; **2025 e, principalmente, 2026 jan–nov (4,4%, provisório) dependem do
pauteiro**). Onde o número depende dele, o texto traz **X**.

## RESUMO

1. **Gancho:** o quadro 0 é forte (número grande, barras se mexendo desde 0,02 s), mas a voz só chega ao "sessenta e dois" por volta de 5 s e o qualificador "poder de compra" está num texto de 30 px cinza; a capa não tem qualificador ("O que a inflação fez em 10 anos"). Mudar: fala "Cem reais de 2016 valem hoje uns sessenta e dois. Em poder de compra." e capa com "em poder de compra · IPCA".
2. **Redação segura:** manter "R$ 100 de 2016 hoje valem só R$ 62" **com** o qualificador visível na capa e no quadro 0; a mais segura é "R$ 100 parados desde 2016…". Risco real é denúncia/comentário de "dinheiro não perde valor", não CVM nem CDC.
3. **Roteiro:** o rascunho dura ~47 s (constante `DUR` = 46,9), não 42. Cortar o "mais de sessenta por cento" (some a coincidência 62% / R$ 62), encurtar a explicação do IPCA e a regra dos 72: ~42 s. A barra "Hoje" deve **esvaziar** de 100 a 62, não crescer de 0.
4. **Riscos:** baixos. "Render ao menos a inflação" fica do lado seguro se não houver produto, "invista", "garantido", e com "antes de impostos e taxas" no aviso. Trocar o ✅ da tela, tirar qualquer menção a governo.
5. **Diagnóstico:** o alcance mudou de patamar entre 23/11 e 25/11: 7 Reels seguidos (09 a 23/11) com alcance 74 a 308 (mediana 120); dos 6 seguintes, mediana 13. Isso não é só tema. Antes de mexer em conteúdo: "Status da conta" e a lista do que mudou no perfil em 23–25/11. Teste da semana: um Reel de controle no formato de 16–23/11.
6. **Trava de hoje:** não postar com nenhum X. O pauteiro precisa confirmar o IPCA de novembro (IBGE, hoje) e o acumulado jan–nov de 2026; os números a trocar estão no fim do item 4.

---

## 1. GANCHO (primeiros 3 s)

**O que acontece hoje (pelo `video.html`):** 0 s: título em 3 linhas (R$ 100 de 2016 / hoje valem / só R$ 62), barra "R$ 100" enchendo e barra "Hoje" crescendo até 62; "− R$ 38" entra quando a voz diz "sessenta e dois". Voz começa em 0,2 s: "Cem reais de dois mil e dezesseis, em poder de compra, valem hoje uns sessenta e dois" (~5,5 s para chegar ao número).

**Para o dedo?** Em parte.
- A favor: número e contraste desde o quadro 0, movimento no 1º segundo (o que segurou a gasolina de 11/11), sem vinheta, sem cara de anúncio.
- Contra: (a) a resposta inteira ("62") já está na tela e na capa, então o que falta para o espectador esperar é só "por quê"; (b) a voz, que é o que o ouvido pega quando a pessoa passa sem ler, só entrega o número depois dos 3 s e gasta 3 s com "em poder de compra" no meio; (c) a barra "Hoje" **cresce** de 0 a 62: o gesto visual diz "ganho", o texto diz "perda"; (d) o qualificador está em 30 px, cinza (`--mudo`), no topo do título; (e) nada diz "isso é comigo" (quem tem dinheiro guardado).
- Leitura dos dados do próprio perfil: nos Reels com número no quadro 0 a curva ainda cai para ~25–33% em 2–3 s (garantia 25%, gasolina 28% em 3 s). O número sozinho não prende; o que prendeu a gasolina foi o visor **mexendo**. Aqui o movimento é a barra: fazer ela **esvaziar** (100 → 62) em ~1,2 s dá o mesmo efeito, e com o sentido certo.

**Mudanças de fala e de quadro 0 (baratas):**
1. Fala de abertura: "Cem reais de dois mil e dezesseis valem hoje uns sessenta e dois. Em poder de compra." (mesmo tamanho do rascunho, número aos ~3,8 s e qualificador logo em seguida, como frase própria).
2. Quadro 0: linha pequena de `30 px` para `40 px`, cor `--deck`, com a palavra que está em alta: **"inflação (IPCA) · poder de compra · dez/2016 → nov/2026"**. "IPCA" no quadro 0 ajuda a busca por quem veio do Trends.
3. Barra "Hoje" começa em 100% e **esvazia** até 62%, com a fatia perdida ("− R$ 38") em âmbar tracejado.

**A capa precisa do qualificador? Sim.** A capa é vista sem som, na grade e no 3:4, e "valem R$ 62" lido sozinho dá a ideia de que a nota perdeu valor. A fala já diz "em poder de compra", a capa não. Hoje o apoio é "O que a inflação fez em 10 anos" (não menciona poder de compra e "10 anos" é arredondado: dez/2016 a nov/2026 são 9 anos e 11 meses).

**Redação mais segura que mantém a força** (em ordem de preferência para hoje):
- **Mínima (já resolve):** manter `"R$ 100 de 2016 hoje valem R$ 62"` e trocar `apoio` por **"em poder de compra · IPCA, dez/2016 a nov/2026"**.
- **Mais segura:** `"R$ 100 parados desde 2016 hoje valem só R$ 62"` + o mesmo apoio. "Parados" é o que torna a frase verdadeira (a conta é para dinheiro sem rendimento) e entra na primeira leitura. Mais comprida: baixar `tamanho` de 124 para ~108 e conferir o recorte 3:4.

**3 alternativas de abertura/capa**

| # | Capa | Fala de abertura | Risco |
|---|------|------------------|-------|
| A | **R$ 100 parados desde 2016 hoje valem só R$ 62** (apoio: em poder de compra · IPCA) | "Cem reais parados desde dois mil e dezesseis valem hoje uns sessenta e dois. Em poder de compra." | Título de 3 linhas pesado; o número da voz chega aos ~4,3 s. É a mais honesta e é a que eu escolheria se houver tempo de recapar. |
| B | **R$ 100 de 2016 perderam R$ 38 de poder de compra** | "Cem reais de dois mil e dezesseis perderam trinta e oito reais de poder de compra." | Tira a coincidência 62/62 e já mostra a perda correta (38, não 62). Mas "perderam" pode soar como perda de investimento, o "R$ 38" é menos memorável que "R$ 62" e obriga a refazer a cena 1. |
| C | **O que custava R$ 100 em 2016 hoje custa R$ X1** (≈ 162) | "O que custava cem reais em dois mil e dezesseis custa hoje uns cento e sessenta e dois." | É a mais literal (o IPCA é um índice de preços), logo a mais difícil de acusar de enganosa. Perde o "só R$ 62" e o 162 é frágil: só fica 162 se o IPCA 2026 jan–nov estiver entre ~4,2% e ~4,8%. O eco "62" continua. |

Descartada: pergunta ("Quanto valem hoje os R$ 100 de 2016?") sem o número no quadro 0. Nos testes de 16/11 e na leitura de 23/11, abertura com pergunta ou conceito ficou em ~5 s; o que segura é o concreto com número desde o quadro 0.

**Gancho de notícia (IPCA de novembro, sai hoje):** não pôr "IPCA de novembro saiu" na capa nem na fala. O vídeo não traz o número de novembro nos primeiros segundos; quem chegou pela busca de hoje pularia por não achar o que veio buscar, e às 19h o pico do Trends (manhã) já passou. Usar o gancho **fora do vídeo**: palavra "IPCA" no quadro 0, na legenda, em hashtag e num comentário (item 4).

---

## 2. ROTEIRO (retenção)

**Duração real:** `NAR` termina em 46,0 s e `DUR` = 46,9 s; o "~42 s" só vale depois dos cortes abaixo. As marcas de tempo são estimativas até gravar a voz (a lista `PAL` está vazia): regravar o roteiro inteiro num pedido só (Charon) e depois rodar `legenda-tempos.py`.

**Onde se perde gente (pelo texto):**
- Cena 2 (6,3 a 17 s, ~33 palavras): "mais de sessenta por cento", "dez anos", "cem reais", "dois mil e dezesseis" e "cento e sessenta e dois" na mesma tela de 10 barras. É a cena mais pesada e repete o ano da frase 1.
- Cena 4 (regra dos 72, 8,7 s): 33 palavras de instrução ("pra estimar rápido, use…, divida…") antes do resultado. É a cena com mais risco de queda; também é a que mais rende salvamento, então encurtar, não tirar.
- Cena 6 (CTA) só aos 42 s: pela curva do perfil (~13–15% até 25 s e ~4% no fim), o pedido de envio só chega a 1 em cada 25 espectadores.

**Fala sugerida** (136 palavras; rascunho: 151). Alvo: ~42 s; com o "corte B" da cena 4, ~40 s.

```
1  Cem reais de dois mil e dezesseis valem hoje uns sessenta e dois. Em poder de compra.
2  O motivo é a inflação. Pelo IPCA, a medida oficial, o que custava cem reais naquele ano custa hoje uns cento e sessenta e dois.
3  Por ano, são uns cinco por cento: parece pouco. Mas a perda se acumula. Em cinco anos, os cem reais já valiam uns setenta e oito.
4  Regra dos setenta e dois: divida setenta e dois pela inflação ao ano. A cinco por cento, o poder de compra cai pela metade em uns catorze anos.
   (corte B, se precisar de mais 2 s: "Regra dos setenta e dois: setenta e dois dividido por cinco dá uns catorze anos para o poder de compra cair pela metade.")
5  Dinheiro parado perde poder de compra. Pra manter o valor, ele precisa render ao menos a inflação. E a sua inflação pode ser outra: o IPCA é uma média.
6  Manda pra quem acha que cem reais é sempre cem reais. E segue o Appliquei.
```

**O que mudou e por quê**
- Frase 1: número antes do qualificador (item 1).
- Frase 2: sai "acumulou mais de sessenta por cento em dez anos" (é o 62% que colide com R$ 62) e o segundo "dois mil e dezesseis" vira "naquele ano".
- Frase 4: sai "Pra estimar rápido, use a" e o "em" sobra; o resultado vem 3 s antes.
- Frases 3, 5 e 6: iguais. Mantive "o IPCA é uma média" na 5: é a frase que protege (a sua inflação pode ser outra).
- Ritmo: pedir à Charon "ritmo vivo, sem pausas longas entre frases"; regravar tudo junto (combinado).

**Pedido de envio mais cedo (proposta do analista de 09/12, ainda não testada):** além do CTA final, um selo de tela sem voz ("📩 Manda pra quem acha que R$ 100 é sempre R$ 100") entre 8 e 12 s (o analista propôs "antes dos 10 s"), num espaço livre fora da faixa da legenda (acima do título, y ~130 a 220, ou entre y 1300 e 1340; conferir). Só tela; a voz continua só no fim.

**As duas coincidências (62% acumulado e R$ 62): confundem? Sim.**
- Os dois números são verdadeiros, mas por acaso: 100 ÷ 1,62 = 61,7. Quem vê "+62%" e depois "R$ 62" tende a concluir "inflação de 62% = perdi 62%", que está errado (perdeu 38%) e quebra a lógica da regra dos 72 (a 100% de inflação o poder de compra cai pela **metade**, não 100%).
- Na fala: nunca dizer "sessenta por cento"; expressar o acumulado como **preço** ("custava cem, custa uns cento e sessenta e dois"). Só uma coisa "vale sessenta e dois" no vídeo.
- Na tela: tirar o contador "+ N%" da cena 2 e usar um contador de **preço** subindo (R$ 100 → R$ 162, com seta para cima em vermelho/âmbar). Na cena 1 e na 3, rotular a barra como "poder de compra" (e não "vale"). Manter "− R$ 38" visível por mais tempo: é o que mostra que a perda é 38, não 62.
- No aviso final (hard-coded): trocar "alta de cerca de 62%" por "preços subiram cerca de 62%" e acrescentar "Rendimento é antes de impostos e taxas." (ver item 3).
- Se o fundador preferir eliminar a colisão por completo: abertura B do item 1 (perda de R$ 38).

**Código (não alterei nada):** o aviso (`#av`), a capa (`capa.json`/`capa.png`: "R$ 62") e a fala `NAR` têm números escritos à mão; a tela calcula `VALE`, `VALE5`, `ACUM`, `MEDIA`. O "62" aguenta 2026 jan–nov entre ~3,2% e ~4,9%; o "162", só entre ~4,2% e ~4,8%.

---

## 3. RISCOS

| Área | Risco | Como ficar do lado seguro |
|------|-------|---------------------------|
| **Algoritmo** | Gancho em que a resposta já está na capa (pouco a esperar); 3 s sem movimento relevante; legenda com hashtag política ou palavra de golpe | Item 1; hashtags só econômicas; 1ª linha da legenda = fala de abertura |
| **Denúncia por "enganoso"** | "valem R$ 62" lido ao pé da letra; alguém recalcula com outro índice (IGP-M, cesta própria) | Qualificador na capa e no quadro 0; fonte na tela e na legenda (IBGE, IPCA, período); "a sua inflação pode ser outra" (já está) |
| **CVM** | "Render ao menos a inflação" soar como indicação de produto ou meta de retorno | Ver abaixo; nada de produto, taxa ou "invista" |
| **CDC** | Publicidade institucional com dado errado ou sem fonte | Números do pauteiro, fonte no aviso, nenhuma promessa; o app não aparece até 26/12 (combinado) |
| **CONAR** | Apelo de medo ("seu dinheiro está sumindo"), comparação, "faltam 22 dias" virar escassez | Tom de conta, não de alarme; contagem regressiva é só informação, sem "últimas vagas" |
| **Apartidário / Meta** | Inflação puxa briga política nos comentários; 2016–2026 cobre vários governos; Instagram não recomenda conteúdo político a quem não segue | Sem nomes, partidos, "governo", "gestão"; sem ligar o pico de 2021 a nenhum fato político ("2021: 10,06%", ponto); responder política com uma frase neutra e ocultar ofensa |
| **IA/rótulos** | A voz é sintética; alguma rede pode ter aplicado ou pedir rótulo de conteúdo gerado por IA | Conferir em cada rede se há rótulo no Reel anterior e, no TikTok, o seletor de conteúdo gerado por IA. Não confirmei se há exigência |

**"Render ao menos a inflação" fica do lado seguro? Sim**, porque é **condição** ("para manter o valor, precisa…"), não meta nem indicação: não nomeia produto, não dá taxa, não diz onde nem quanto aplicar, e o fecho diz que a inflação de cada pessoa pode ser outra. Para não escorregar:
1. **Impostos e taxas:** "render a inflação" bruto não mantém o valor depois de IR e custos. Acrescentar ao aviso: "O rendimento precisa ser maior que a inflação depois de impostos e taxas." Sem isso a frase é imprecisa, não ilegal.
2. **Ícone:** trocar o ✅ de "Rende ao menos a inflação" por um símbolo neutro (barra verde igual, "=") para não parecer aprovação de conduta.
3. **Nenhum produto** em fala, tela, legenda, resposta ou comentário fixado (poupança, CDB, Tesouro IPCA+, ações, ouro, cripto).
4. **Nenhum imperativo de investimento** ("proteja", "faça render", "ganhe da inflação").

**Frases a evitar** (fala, tela, legenda, respostas):
- "invista", "aplique", "o melhor é…", "fuja da inflação", "proteja seu dinheiro", "ganhe da inflação", "faça seu dinheiro render";
- "garantido", "sem risco", "seguro", "rende mais que a inflação" (promessa), "dobre/multiplique seu dinheiro";
- nomes de produto como solução (poupança, CDB, Tesouro, FII, ações, ouro, bitcoin);
- "você está perdendo dinheiro", "seu dinheiro vale 38% menos" (individual e certo demais; usar "dinheiro parado perde poder de compra");
- "roubo", "golpe da inflação", "a inflação de verdade é maior que a do IBGE" (contesta fonte oficial sem prova);
- "governo", "Banco Central errou", nomes de presidentes ou partidos;
- "R$ 100 viraram R$ 62" (parece perda nominal; usar "valem", com o qualificador);
- "só hoje", "últimas horas", "corra" (escassez inventada, CONAR).

---

## 4. PACOTE PARA QUEM POSTA

Copiar daqui para baixo. Cada **X** abaixo é número que o pauteiro confirma; a lista de trocas está no fim do pacote.

---

# Pacote para quem posta · sex 11/12 · Faltam 22 dias

Mandar junto: o vídeo "R$ 100 de 2016 hoje valem só R$ X" (versão de 11/12; **não usar rascunho com X**) e a capa verde com a mesma frase. Por AirDrop, Drive ou WhatsApp como **Documento** (nunca como vídeo comum, que estraga a qualidade).

**AGENDAR para as 19h de HOJE (sexta 11/12), horário de Brasília, nas três redes.**
Antes de confirmar, olhar na tela do app a data, a hora e o fuso (tem que aparecer 19:00, Brasília / GMT-3).
Depois de agendar, abrir a lista de agendados e conferir que o Reel está lá com 19:00:
- Instagram: na tela final do Reel, "Opções avançadas" › "Agendar este Reel". Perfil › Menu › "Conteúdo agendado" para conferir.
- TikTok: se o app mostrar "Agendar" nas opções (às vezes só no TikTok Studio, no computador), usar; senão, publicar às 19h em ponto.
- YouTube: Studio › Upload › "Visibilidade" › "Programar".
Se não achar a opção de agendar em alguma rede: despertador às 18h50 e publicar às 19h em ponto.
Não publicar antes das 19h nem de manhã (o News de 06/11 saiu às 6h e chegou a 5 pessoas). Não mudar de dia: é hoje.

**ANTES DE POSTAR (18h40, 3 minutos, com o som ligado):**
1. Assistir ao vídeo **inteiro** uma vez. Quem fez o vídeo não escuta o áudio. Conferir que a voz diz certo:
   "IPCA" (letra a letra, "i-pê-cê-á"; se sair "ípca", **não postar**), "Cem reais de dois mil e dezesseis valem hoje uns sessenta e dois" (confere com a capa), "cento e sessenta e dois", "setenta e oito", "setenta e dois", "catorze anos" e "Appliquei" inteiro no fim.
   A legenda queimada tem que acompanhar a voz e a tela tem que mostrar "poder de compra" e "IPCA" já no primeiro quadro. Se algo sair errado ou fora de sincronia, **não postar** e avisar.
2. Conferir com o pauteiro que o número da capa (R$ X) é o mesmo da voz, da tela e das legendas abaixo. **Se algum X ainda estiver na legenda, não postar.**
3. A 1ª linha da legenda do Instagram é a fala de abertura do vídeo. Conferir que está igual.
4. "Carregar na qualidade mais alta" ligado (Instagram) e "Permitir upload em alta qualidade" (TikTok).
5. As legendas são curtas de propósito: os detalhes estão nas respostas prontas, para colar nos comentários.
6. Conferir que o filtro de palavras de 08/12 continua ligado nas três redes e acrescentar as palavras novas (lista no fim deste pacote).
7. Quem vai assistir pela primeira vez (equipe): ver **uma vez só** e não deixar o vídeo repetindo; replays de poucas contas distorcem as estatísticas.

---

**INSTAGRAM · REEL · 19h (agendado)**

1. Novo Reel › escolher o vídeo.
2. Capa: Editar capa › Adicionar da galeria › a imagem verde "R$ 100 de 2016 hoje valem só R$ X". Conferir o recorte da grade; se cortar diferente, mandar print antes de publicar.
3. Colar a legenda abaixo e agendar para 19h.
4. Logo depois de publicar (19h02), comentar com a conta do Appliquei e **fixar o comentário** (abaixo), antes de qualquer outra pessoa comentar. Em seguida, comentar (sem fixar) o IPCA do dia.
5. 19h05: assistir ao Reel inteiro e **mandar por mensagem a uma pessoa real que ache que cem reais é sempre cem reais** (alguém que guarda dinheiro em casa ou na conta corrente). Só quem vai de fato assistir; nada de troca de curtidas.
6. Das 19h às 20h, responder todo comentário em até 10 minutos, com a conta.
7. 19h10: teste de busca, uma vez por rede: digitar "ipca", "poder de compra" e "regra dos 72" e anotar se o Reel aparece. Só medir; não repetir a busca nem clicar para "ajudar".

```
Cem reais de 2016 valem hoje uns R$ X. Em poder de compra. 💸
Pelo IPCA (IBGE), o que custava R$ 100 em dez/2016 custa uns R$ X1 em nov/2026. Por ano parece pouco (≈ X2%), mas se acumula. A sua inflação pode ser outra.

Manda pra quem acha que cem reais é sempre cem reais. 🔁
⏳ Faltam 22 dias para o lançamento do Appliquei. Segue pra não perder.

Educacional, não é recomendação financeira. Fonte: IBGE (IPCA), dez/2016 a nov/2026.

#inflacao #ipca #poderdecompra #educacaofinanceira #financaspessoais
```

Comentário fixado:
```
Qual conta do seu mês mais subiu desde 2016? Responde com uma palavra 👇
```

Comentário 2 (**não fixar**; só depois de o pauteiro confirmar o IPCA de novembro):
```
O IPCA de novembro saiu hoje (IBGE): X3% no mês e X4% em 12 meses. O vídeo mostra outra conta: o acumulado desde dez/2016.
```

---

**TIKTOK · 19h (agendado ou em ponto)**

1. Enviar o vídeo original (não o baixado do Instagram). A capa já é o primeiro quadro.
2. "Permitir upload em alta qualidade" ligado.
3. Colar a legenda, publicar e fixar o comentário.

```
Cem reais de 2016 valem hoje uns R$ X, em poder de compra (IPCA, IBGE). Por ano parece pouco, mas se acumula. A sua inflação pode ser outra. Manda pra quem acha que cem reais é sempre cem reais. ⏳ Faltam 22 dias para o lançamento do Appliquei. Segue pra não perder. Educacional, não é recomendação financeira.

#inflacao #ipca #poderdecompra #educacaofinanceira #financaspessoais
```

Comentário fixado (só 1 no TikTok):
```
Qual conta do seu mês mais subiu desde 2016? Responde com uma palavra 👇
```

---

**YOUTUBE SHORTS · 19h (programado)**

1. Enviar o vídeo original. No app do YouTube, escolher o primeiro quadro como capa.
2. Colar título e descrição e programar. Marcar "Não, não é conteúdo para crianças".
3. Fixar o comentário (sem endereço, porque o YouTube transforma em link).

Título (65 caracteres):
```
R$ 100 de 2016 valem só R$ X hoje? Poder de compra e IPCA #shorts
```

Descrição:
```
R$ 100 de 2016 valem hoje uns R$ X em poder de compra. Pelo IPCA (IBGE), o que custava R$ 100 em dez/2016 custa uns R$ X1 em nov/2026. Por ano parece pouco (≈ X2%), mas se acumula. Regra dos 72: 72 dividido pela inflação ao ano dá, aproximadamente, em quantos anos o poder de compra cai pela metade. A sua inflação pode ser outra: o IPCA é uma média.

⏳ Faltam 22 dias para o lançamento do Appliquei. Inscreva-se para a próxima conta.

Material educacional, não é recomendação financeira. A regra dos 72 é uma aproximação. Fonte: IBGE (IPCA), dez/2016 a nov/2026.

#inflacao #ipca #poderdecompra #educacaofinanceira
```

Comentário fixado:
```
Qual conta do seu mês mais subiu desde 2016? Responde com uma palavra 👇
```

---

**FILTRO DE PALAVRAS (nas três redes, antes das 19h; o de 08/12 mais as palavras novas: se já estiver ligado, só acrescentar)**

```
whatsapp, zap, wa.me, telegram, t.me, bit.ly, chama no, me chama, me chame, inbox, direct,
despachante, advogado, consultor, quito, quitamos, zero seu, limpo seu, regularizo, desconto garantido, pix para pagar,
ipva barato, reduzo, baixo seu, renegocio,
multiplicar, multiplico, dobrar seu dinheiro, dobro seu dinheiro, renda extra, investimento garantido, retorno garantido,
lucro garantido, rendimento garantido, ganhe dinheiro, ganhar dinheiro, trabalhe em casa, mentoria, método, sinais, trader,
forex, robô, grupo vip, sala vip, link na bio, manda pix, mande pix
```

- Instagram: Configurações › Privacidade › Palavras ocultas. TikTok: Configurações › Privacidade › Comentários › Filtrar palavras-chave. YouTube Studio: Configurações › Comunidade › Palavras bloqueadas. Os menus mudam: se não achar, mandar print.
- Comentário que prometa "multiplicar", "dobrar", "renda extra" ou "rendimento garantido", mande link, telefone ou peça Pix: **ocultar e denunciar, sem responder nem curtir**. CPF, senha ou dados de conta digitados: ocultar e responder "Não passe CPF, senha nem dados de conta aqui".
- Comentário político (nomes de políticos, partidos, "culpa do governo"): não entrar na discussão; uma resposta neutra ("O vídeo usa números do IBGE e não analisa governos") e ocultar o que for ofensa. **Não** pôr nomes de políticos no filtro: esconderia gente comum.
- Rever os comentários ocultos uma vez por dia ("método", "sinais" ou "direct" podem esconder gente comum).

**Respostas prontas** (sempre com a conta do Appliquei; todas respeitam a CVM: explicam o mecanismo, não indicam produto):
- **"Então onde eu guardo?"** → "O vídeo só mostra o efeito da inflação sobre o poder de compra e não indica onde guardar ou aplicar. A escolha depende do seu objetivo, do prazo e do seu perfil; se tiver dúvida sobre o seu caso, procure um profissional habilitado. Educacional, não é recomendação financeira."
- **"Poupança perde pra inflação?"** → "Depende do período: a comparação certa é o rendimento daquele período, já depois de impostos e taxas, contra o IPCA do mesmo período. O IPCA está no site do IBGE e as taxas, no Banco Central. Aqui não comparamos produtos nem recomendamos nenhum."
- **"Mas o meu mercado subiu mais"** → "Pode ser: o IPCA é a média de uma cesta nacional, e a sua cesta pode ter inflação maior ou menor (aluguel, comida, saúde, transporte). Por isso o vídeo diz que a sua inflação pode ser outra. Para a sua conta, compare o que você pagava no mesmo item há 12 meses com o que paga hoje."
- **"O IPCA de hoje saiu?"** → "Saiu: o IBGE divulgou hoje (11/12) o IPCA de novembro, X3% no mês e X4% em 12 meses. O vídeo usa outra conta: o acumulado de dez/2016 a nov/2026, X5% [conferir com o pauteiro]. Fonte: IBGE."
- **"Regra dos 72 vale pra investimento?"** → "A regra é uma aproximação para qualquer valor que cresce a uma taxa fixa por ano: vale para preços (inflação) e, em tese, para rendimento composto. Ela não considera impostos, taxas nem taxa que muda, e funciona melhor em taxas de uns 2% a 20% ao ano. No vídeo usamos só para a inflação."
- **"Isso é recomendação?"** → "Não. É conteúdo educacional: mostra o que a inflação faz com o poder de compra e não é recomendação financeira nem de investimento. Para decidir onde aplicar, depende do seu caso; procure um profissional habilitado."
- (extra) **"De onde vêm os números?"** → "IPCA do IBGE, de dez/2016 a nov/2026. Dá para conferir na Calculadora do Cidadão do Banco Central (correção de valores pelo IPCA)."
- (extra) **"E a reserva de emergência?"** → "Reserva de emergência tem outra função (estar disponível quando precisar); o vídeo só mostra o efeito da inflação sobre o dinheiro parado. A escolha de onde guardar depende do seu caso; procure um profissional habilitado."

**Números a trocar (todo X do pacote, e onde mais aparecem):**
- **X** = "R$ 100 de 2016 valem hoje" (provisório R$ 62): capa, 1ª frase da fala, `hv`/`hv2` na tela, legendas das 3 redes, título do YouTube, respostas.
- **X1** = "o que custava R$ 100 custa hoje" (provisório R$ 162): fala da cena 2, chip da cena 2, legenda do Instagram e descrição do YouTube.
- **X2** = média ao ano (provisório 5%): fala da cena 3, tela da cena 3, legenda e descrição.
- **X3 / X4** = IPCA de novembro no mês e em 12 meses (IBGE, 11/12): comentário 2 e resposta "O IPCA de hoje saiu?". Não tenho esses valores.
- **X5** = acumulado dez/2016 a nov/2026 em % (provisório 62%): resposta pronta e aviso final do vídeo ("alta de cerca de 62%", escrito à mão no `video.html`).
- Também dependem do pauteiro, sem X no texto: perda "− R$ 38"; R$ 78 em dez/2021 (fala e tela da cena 3); "≈ 14 anos" e "R$ 50" da regra dos 72 (72 ÷ média arredondada); as 10 barras do IPCA (2017–2025 e **2026 jan–nov, hoje 4,4% provisório**); o texto "dez/2016 → nov/2026" (só vale se o IBGE publicou o índice de novembro hoje).
- Se o pauteiro mudar a média anual para fora de 4,5%–5,5%, refazer 72 ÷ média.

---

**Sábado 12/12, ~10h:** mandar o print das Estatísticas do Reel nas três redes: visualizações, alcance, **origem das visualizações** (aba Reels, Stories, Feed, Explorar, busca, perfil; seguidores × não seguidores), **taxa de Reels pulados**, curva de retenção (1 s, 3 s, 7 s, 25 s, fim), tempo médio, compartilhamentos, salvamentos e as respostas à pergunta fixada. Dizer quem da equipe assistiu e quantas vezes. Esperado no Instagram: alcance 80 a 150 se o patamar anterior a 25/11 voltou; abaixo de 30 repete o problema de conta (item 5). Metas: tempo médio acima de 10 s, retenção acima de 30%, pulados abaixo de 76% (gasolina), 2 ou mais envios. Mandar também o print do **Status da conta** do Instagram.

---

## 5. DIAGNÓSTICO CURTO (alcance baixo dos últimos Reels)

Dados: snapshot de `metricas/instagram/2026-12-11.json` e `metricas/LEIAME.md`. Horários em Brasília.

**O que os números mostram**
1. **Mudança de patamar entre 23/11 e 25/11.** Reels de 09 a 23/11 (7 seguidos): alcance 120, 308, 235, 107, 74, 109, 130 (mediana 120; a 11/11 era 308 no snapshot de hoje, 279 na primeira leitura). De 25/11 a 09/12 (6): 6, 15, 113, 5, 44, 11 (mediana 13). Os temas antes eram tão "abstratos" quanto os de depois (tarifas, 13º, GTA, 50% off), então o tema sozinho não explica.
2. **Os números pequenos são, em grande parte, replay de poucas contas.** Em 02/12 (19 views, alcance 5, 3,8 views por pessoa, tempo médio 162 s), 09/12 (98 s) e 04/12 (48 s) o tempo médio é maior que o vídeo (~40 s): só acontece com repetição por 1 ou 2 contas (equipe). Alcance de 5 a 15 significa que o Reel nem saiu do grupo de teste.
3. **Parte do "melhor resultado" também foi ajudada:** a gasolina (11/11) teve 52,5% das views vindas de Stories (compartilhamento do fundador). Não dá para dizer que "News vence Explica" só por esse Reel.
4. **Horário e grade:** 28/11 foi sábado 11h06 (fora da grade seg/qua/sex e fora do horário); 02/12, 09/12 e 30/11 saíram às 18h30 (não 19h) e 09/12 saiu um dia depois, no dia do Copom, com a legenda "o Copom decide em 09/12". Isso explica pouco (o perfil mostra que quase toda view vem de não seguidores), mas tira a limpeza da comparação.
5. **22 seguidores:** o 1º lote de teste de um Reel depende quase todo de não seguidores; com tão poucos seguidores, 5 pessoas a mais ou a menos mudam a leitura. Amostras de 6 Reels não separam tema, hora, legenda e hashtag.
6. **Legenda e hashtags:** sem como medir hoje; a diferença de 04/12 (44) para 09/12 (11) é de um mesmo tema (IPVA) em 5 dias, o que pode ser repetição, mas também pode ser a quebra de patamar já em curso. Eu não gastaria uma semana nisso.

**Fatores em ordem de probabilidade (o que eu verificaria):**
1. **Algo que mudou no perfil ou na conta por volta de 23–25/11** (as propostas do diagnóstico de 23/11 pedem bio nova, edição de legendas e hashtags antigas): foram feitas? Em que data? Mudanças grandes de perfil e edição em massa de legendas podem reduzir a distribuição por um tempo. Não é regra documentada; é hipótese a descartar.
2. **Status da conta** (Instagram › Configurações e atividade › Status da conta): ver se há aviso de "conteúdo não recomendado", de originalidade ou de rótulo de IA. 2 minutos, resolve ou elimina a hipótese 1.
3. **Reel de 25/11 (Black Friday, 13 views / 6 de alcance)** foi o primeiro depois do patamar antigo e saiu às 19h normal: se ele foi sinalizado ou ocultado em algum ponto, aparece no Status da conta.
4. **Tema repetido** (IPVA em 04/12 e 09/12, "dinheiro" em quase todos): efeito possível, mas menor.

**Uma recomendação testável para a próxima semana (o fundador decide):**
**Fazer da segunda 14/12 um Reel de controle**: o formato exato dos de 16 a 23/11 (Beto × Lia, conta na tela, 30 a 35 s, tema popular com número e data), 19h **agendado**, sem nenhuma outra mudança (sem tema novo de risco, sem legenda nova, mesmas hashtags), e a equipe vê uma vez só.
- **Se o alcance ficar ≥ 80:** a conta está distribuindo; o problema desde 25/11 foi tema ou formato, e o teste seguinte é a próxima mudança do analista (uma por vez).
- **Se ficar < 30:** o problema é da conta (Status da conta, mudança de perfil, distribuição), e testar conteúdo é perda de tempo até resolver isso: levar ao suporte da Meta com o print do Status e o histórico de mudanças.
- O Reel de hoje **não** serve como controle: muda formato (sem personagens), pega notícia do dia e tem fala nova. Leitura dele é complementar.
