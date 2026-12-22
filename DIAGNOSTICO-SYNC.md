# Diagnóstico — "cadastrei no celular e não apareceu no PC"

**Status:** causa raiz confirmada por medição no aparelho, corrigida e
**validada em campo** — cadastro feito no iPhone passou a aparecer no PC.

Este documento existe porque o bug sobreviveu a **cinco** correções que se
declararam "causa raiz" — quatro anteriores e uma minha. Se você vai mexer em
sync, leia _"Por que tantas tentativas falharam"_ antes de escrever código.

---

## Sintoma

Lançamento cadastrado no iPhone não aparecia no PC. O app exibia "Salvo às
HH:MM", o dado aparecia na lista e **persistia entre sessões no próprio
celular**. Nenhum erro em lugar nenhum. Escrita pelo PC funcionava.

## Causa raiz

`appliquei-utils.js` instalava o gatilho do sync assim:

```js
localStorage.setItem = function (key, value) {
  /* ... */ AppliqueiCloudSync.onLocalWrite(key);
};
```

`Storage` é um _legacy platform object_ com setter de propriedade nomeada. Em
navegadores que seguem o WebIDL à risca (**Safari/iOS**), atribuir uma
propriedade que não é _own property_ vai para o setter nomeado: grava um **item
chamado `"setItem"`** e **não sombreia** o método do protótipo. Em Chrome
sombreia e tudo funciona — foi isso que escondeu o defeito.

No iPhone, portanto:

- o app salvava direto no método nativo → **dado aparecia e persistia** ✓
- o interceptador ficava instalado num lugar por onde nada passava
- `onLocalWrite` **nunca** era chamado
- nenhuma chave era marcada como suja
- **nenhum push jamais era disparado**

Não havia o que sincronizar. Nunca houve.

### A evidência

Sonda no aparelho, mesmo salvamento, três linhas consecutivas:

```
ENTRA executarInsercao
GRAVA futurorico_transacoes 354KB via prototipo
TOAST "Lançamento salvo com sucesso!"
```

`via prototipo` = a atribuição na instância não sombreou nada. E logo depois,
nenhum aviso ao sync. Duas confirmações independentes na mesma coleta.

Depois da correção, o mesmo cadastro no mesmo aparelho passou a produzir a
cadeia completa — `GRAVA` → `AVISA` → `PUSH→` → `accepted:1` — e o lançamento
apareceu no PC. A linha `AVISA` nunca havia aparecido num salvamento real em
nenhuma das seis coletas anteriores.

## Correção

Patch em `Storage.prototype.setItem` / `removeItem`, que funciona nos dois
casos, com guard `this !== localStorage` porque `sessionStorage` compartilha o
mesmo protótipo. **O que o interceptador notifica não mudou — mudou apenas onde
ele é instalado.**

`test/storage-interceptor.test.js` simula a semântica do Safari com um `Proxy`
cujo `[[Set]]` grava item em vez de sombrear. Verificado: 3 dos 6 testes falham
com o código antigo, incluindo o que detecta o item lixo `"setItem"`.

## Por que tantas tentativas falharam

| commit    | causa declarada              | onde mexeu                    |
| --------- | ---------------------------- | ----------------------------- |
| `d6c6af0` | write durante o pull inicial | `web/appliquei-cloud-sync.js` |
| `c40fa7b` | clock skew / rev Lamport     | `web/appliquei-cloud-sync.js` |
| `f9f2d83` | log de `accepted:0`          | `web/appliquei-cloud-sync.js` |
| `cbb3b86` | limite de 64KB do keepalive  | `web/appliquei-cloud-sync.js` |
| (esta)    | teto de 200KB no servidor    | `api/sync/push.js`            |

Todas consertaram elos **depois** de um gatilho que nunca disparava. Enquanto
`onLocalWrite` não é chamado, nada no cloud-sync importa.

Três vícios sustentaram o erro, e os três foram corrigidos:

1. **Falha silenciosa em cadeia.** O interceptador não avisava que não estava
   instalado; o servidor descartava chaves grandes respondendo HTTP 200; o
   cliente exibia "Salvo" de qualquer jeito.
2. **Palpite escrito como fato.** O log dizia `"descartado pelo LWW (conflito
de rev)"` sem ter lido rev nenhum. Quem investigou depois tomou como
   verdade e foi caçar clock skew, que estava correto.
3. **Diagnóstico por leitura de código.** Nenhuma das tentativas mediu o
   aparelho. O defeito era invisível no código — só aparece em runtime, e só
   no Safari.

## Outros defeitos reais encontrados no caminho

Todos corrigidos, nenhum era a causa raiz:

- **Teto de 200KB no servidor** (`api/sync/push.js`), aplicado com `return`
  dentro de um `forEach`: descartava `futurorico_transacoes` (354KB) em
  silêncio e respondia 200. Teria bloqueado o sync mesmo depois da correção do
  gatilho. Hoje 800KB, com `MAX_DOC_BYTES` de 900KB e `rejected[]` nomeando
  toda recusa.
- **`stale` sem detalhe.** `accepted:0, stale:1` não dizia por quê. Hoje vem
  `staleKeys[{key, sentRev, serverRev, kind}]`.
- **Duplicata lida como perda.** `onLocalWrite` dispara SDK e beacon com o
  mesmo rev; o segundo a chegar encontra `curRev === rev`. Eu tratei isso como
  falha e quase pus "Não sincronizado" na tela no momento em que o dado era
  salvo. Hoje `kind: 'duplicate'` vs `'superseded'`.

## Dívida conhecida

1. **`futurorico_transacoes` como chave única de 354 KB.** ~1.200 registros num
   JSON só, 98% do documento (360KB de 1024KB no Firestore). Cada salvamento
   reenvia tudo: 3,3 s de upload medidos no celular. Particionar por ano é o
   próximo passo.
2. **Cache-busting manual quebrado.** 11 de 20 tokens `?v=` desatualizados em
   relação à data do arquivo — o pior é `appliquei-utils.js?v=fase2` (token de
   28/05, arquivo alterado em 29/06). Não causou este bug, mas impede saber
   qual versão um aparelho está rodando, o que atrapalha qualquer diagnóstico.
3. **Painel de debug** (`web/appliquei-debug-sync.js`), ligado com `?debug=1`.
   Vale manter enquanto a dívida 1 não for paga.

## Método que funcionou

O que destravou não foi ler código — foi medir o aparelho:

1. **Teste divisor.** Cadastre um registro com descrição única e procure **por
   conteúdo** no banco, sem filtro. Achou → problema de leitura. Não achou →
   de escrita. Corta o espaço de busca ao meio antes de qualquer teoria.
2. **Separar os elos.** `GRAVA` → `AVISA` → `PUSH→` → resposta. "Não
   sincronizou" cobre quatro bugs distintos; só instrumentando cada ponto dá
   para saber qual.
3. **Aferir o instrumento.** Duas vezes a sonda é que estava errada — uma vez
   cega (mesma atribuição defeituosa do `utils.js`), outra pesada demais
   (serializava o log inteiro a cada linha e derrubava o app que observava).
   Sem aferição, teria virado mais uma causa raiz falsa.

---

# Diagnóstico — 21/12/2026 — "sumiram lançamentos que eu tinha feito"

**Status:** causa provada em reprodução com o código real (o módulo
`appliquei-cloud-sync.js` em dois aparelhos simulados contra o handler real de
`/api/sync/push`), corrigida e coberta por teste. **Ainda não medida no aparelho
da pessoa** e sem prova de ponta a ponta em produção — ver "Pendente".

## Sintoma relatado

Depois do redesenho do celular (PR #239), a pessoa relatou: conta paga voltando
a aparecer em atraso; parcelas de sonho que não aparecem no Controle; e, em
seguida, lançamentos de cartão, de entrada e de saída que ela tinha feito e
sumiram. "Ontem às 22h tenho certeza que estava funcionando."

## O que foi descartado, com evidência

| Suspeito                                                | Veredito                     | Evidência                                                                                                                                                                                                                                                          |
| ------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Regras de exibição do redesenho (atraso, fatura, sonho) | DESCARTADO                   | Fluxos reais no navegador com dados semeados (celular e desktop): pagar pela linha do Início zera o atraso e persiste após reload; criar sonho com "já lançar no Controle" gera as 11 parcelas; guardar pelo Início cria o aporte. Travas de integração 2615/2615. |
| Deploy no intervalo (20/12 22h → 21/12)                 | DESCARTADO                   | API de deployments do GitHub: o último deploy de produção é de 14/12; depois só previews.                                                                                                                                                                          |
| Gravação no boot apagando transações                    | DESCARTADO                   | Auditoria de toda gravação sem ação da pessoa: nenhuma em `futurorico_transacoes`.                                                                                                                                                                                 |
| Sessão só olhando (abas, meses)                         | DESCARTADO                   | Nenhuma gravação de transação.                                                                                                                                                                                                                                     |
| Robô do Telegram gravando direto                        | DESCARTADO                   | O bot só grava na caixa `telegramInbox`; quem aplica é o app (ver abaixo).                                                                                                                                                                                         |
| Cópia velha sobrescrevendo a nuvem                      | **CONFIRMADO em reprodução** | `test/sync-conflito-aparelhos.test.js` falhava 5 de 7 no código de 63c0121.                                                                                                                                                                                        |

O conjunto do que sumiu — itens de cartão, entradas, saídas, o "pago" de uma
conta e parcelas de sonho, todos de uma vez — é a impressão digital de uma
chave inteira voltando a uma versão antiga, não de uma regra de tela.

## Causa raiz

Todas as transações moram numa chave só (`futurorico_transacoes`) e a decisão
era "o rev maior vence a chave **inteira**". Rev maior não prova que o aparelho
viu a versão atual: o rev é carimbado na hora em que o aparelho grava, sobre o
que ele tiver na memória.

O celular que volta do segundo plano tem a cópia de horas antes até o re-pull
chegar. Qualquer gravação nessa janela — um toque em "Pagar", um item da caixa
do Telegram aplicado na volta — sai com rev NOVO e array VELHO. O servidor
aceitava, e o que o outro aparelho lançou no meio-tempo sumia; o "pago" que ele
marcou voltava a "a pagar". Na volta, o PC recebia a versão do celular pelo
tempo-real e recarregava com ela.

Portas que davam no mesmo resultado, todas cobertas pela correção:

- gravação antes do re-pull na volta do segundo plano (a mais provável aqui);
- caixa do Telegram aplicada antes do re-pull (o listener dele roda antes do
  do sync no mesmo evento);
- pull que estoura e cai para o cache ou para "remoto vazio";
- aparelho novo, vazio, que grava antes do primeiro pull;
- salvamento do app na janela de 1,5 s entre aplicar a versão da nuvem e o
  reload (listas em memória ainda antigas);
- `set(merge)` direto pelo SDK com a persistência offline ligada: a gravação
  feita sem sinal ficava na fila e era reenviada às cegas quando a rede voltava;
- dois aparelhos no mesmo milissegundo: revs empatados, e o servidor chamava a
  segunda gravação de "duplicata" da primeira.

## Correção

1. **Servidor** (`api/sync/push.js`, schema `syncPushBody`): o envio leva
   `baseRevs` — o rev do servidor sobre o qual a cópia foi montada. Se o
   servidor já passou dessa base, recusa como `conflicts[]` e não escreve nada.
   `duplicate` agora exige o mesmo conteúdo, não só o mesmo rev. Responde
   `acceptedKeys`. Sem `baseRevs` (app antigo em cache), vale a regra antiga.
2. **Aparelho** (`web/appliquei-cloud-sync.js`): guarda a base de cada chave
   (rev + conteúdo, em `appliquei_cloud_base_revs` e
   `appliquei_cloud_base::<chave>`, que não sobem). Ao receber versão nova do
   servidor com mudança local pendente, mescla em três vias — item a item pelo
   `id`, campo a campo — e reenvia. Na migração, a base de quem já sincronizava
   é o que o aparelho tem, no rev que ele viu.
3. Todo envio passa por `/api/sync/push`; o `set(merge)` direto saiu. Um envio
   de página ativa por vez (o segundo espera a resposta do primeiro).
4. `escritaBloqueada()` + interceptador de `appliquei-utils.js`: gravação em
   chave sincronizada é ignorada entre aplicar a versão da nuvem e o reload.
5. Caixa do Telegram só é aplicada com `visaoDoServidorFresca()` — conferida
   antes e depois de ler a caixa. A visão deixa de ser fresca quando o app vai
   para o segundo plano.

Regra de mesclagem, para quem for mexer: quem não mexeu cede para quem mexeu;
os dois mexeram no mesmo campo → fica o deste aparelho; um lado excluiu e o
outro não mexeu → a exclusão vale; um lado excluiu e o outro editou → o item
fica (perder edição é pior que manter um item). Chave que não é lista/objeto
segue "o mais recente vence".

## Prova

- `test/sync-conflito-aparelhos.test.js` — 13 cenários com o módulo e o handler
  reais (cópia velha, volta do segundo plano, excluir × lançar, mesmo item dos
  dois lados, aparelho novo, mesmo milissegundo, janela do reload, sonhos com
  aportes aninhados, sem ciclo de reenvio).
- `test/sync-push-limits.test.js` — conflito, base 0, empate de rev com
  conteúdo diferente, app antigo, caminho com ponto no `update`.
- `test/storage-interceptor.test.js`, `test/telegram-aplicador.test.js`.
- O mock do Firestore (`scripts/lib/mock-billing.js`) gravava
  `'keys.futurorico_transacoes'` como campo literal no `update()`; agora expande
  o caminho como o Firestore real — sem isso, o segundo envio de qualquer teste
  lia um documento que não existe em produção.

## Efeitos colaterais encontrados em 22/12/2026

Dois becos antigos (existem desde outubro) que só apareciam com os dados que a
sobrescrita passou a produzir — reproduzidos no navegador, celular e desktop:

- **"Não consigo excluir o sonho que deu pau."** O sonho sumiu
  (`appliquei_sonhos` voltou a uma versão antiga) e as parcelas ficaram no
  Controle, uma delas "em atraso" no Início. Excluir a parcela mandava para
  "Meus sonhos", que estava vazio. Agora a trava só vale quando o sonho existe
  (`parcelaDeSonhoExistente`); pagar a parcela de um sonho que sumiu também
  deixou de dizer "aporte registrado no sonho". O vídeo do usuário (22/12)
  mostrou o caminho do celular: tocar na parcela → Excluir → "de quais
  meses?" → aviso "abra Meus sonhos" → Meus sonhos vazio. `mobLancExcluir`
  agora segue com os meses escolhidos quando o sonho não existe mais
  (reproduzido no navegador: "só dezembro" e "dezembro e os próximos").
- **"Quitei a conta e não debitou."** Lançamento sem conta identificável (sem
  banco, ou com um banco que sumiu) era marcado como pago e o dinheiro ia para
  "A reconciliar". A folha do celular e a linha do Controle agora perguntam
  "Sai de", já na conta principal; "Pagar a semana" usa a principal para os
  que não têm conta e avisa na folha.
- **"Quando eu quito uma conta, não contabiliza no saldo"** (mesmo dia, depois
  da correção acima, reproduzido na tela do celular). Dois furos restavam:
  com dois bancos e nenhum principal a folha vinha em "Não sei agora" (quem só
  tocava em Confirmar continuava sem débito); e a fatura de cartão sem conta
  pagadora (ou com a pagadora apagada) baixava sem debitar banco nenhum. Agora
  a conta já vem escolhida — a principal, senão a do último pagamento — e o
  modal da fatura pergunta "Sai de"; a conta escolhida vira a pagadora do
  cartão. O número grande do Início ("Sobra prevista") não muda ao quitar, e
  isso é de propósito: ele já desconta as contas a pagar. O que muda é
  "R$ X nas contas" e o "Já contando R$ Y de contas que ainda vão vencer".

Prova: `test/baixa-conta-e-sonho-orfao.test.js`.

## Trava para não voltar (22/12/2026)

- **No código:** toda baixa passa por `marcarTransacaoPaga`, que agora termina
  em `garantirContaDaBaixa`: havendo banco cadastrado, nenhum pagamento fica
  sem banco (INV-01 por construção). A opção "Não sei agora" saiu da folha.
  Sobra sem banco só quem não cadastrou banco nenhum, ou o que não passa pelo
  caixa (aporte externo, perna do ativo).
- **No CI:** `e2e/pagamento-debita-banco.spec.js` dirige a tela do celular
  nos três fluxos (conta sem banco, fatura sem pagadora, parcela de sonho que
  sumiu). Rodada contra o código de produção de 14/12 (`af2b41a`), reprova os
  três; contra a correção, passa.

## Pendente

- **Prova real**: depois do deploy, lançar no PC, abrir o celular que estava no
  bolso, pagar uma conta antes de a tela atualizar e conferir no Firestore que
  os dois ficaram.
- **Recuperar o que sumiu**: não há backup nem PITR no Firestore
  (`docs/PENDENCIAS-LANCAMENTO.md`). O caminho é um aparelho que ainda tenha a
  cópia boa (aberto sem rede) ou o histórico do Telegram.
- Exportação ("Baixar backup") não inclui `appliquei_sonhos`; o botão de backup
  prometido nos Termos e nas Dúvidas não existe na tela.
- `renderHistoricoAportesSonho` grava `appliquei_sonhos` durante o render
  (aportes antigos sem id) — uma vez por aparelho, inofensivo com a mesclagem,
  mas render não devia gravar.
