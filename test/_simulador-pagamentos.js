'use strict';

/**
 * Simulador do processo de pagamento da Appliquei.
 *
 * `test/_simulador.js` pergunta "e se o usuário apertar este botão?". Este
 * pergunta a versão que envolve dinheiro de verdade: **"e se ele pagar — cedo,
 * tarde, duas vezes, com cupom, no cartão, no boleto, e depois estornar?"**.
 *
 * A diferença para os testes de billing que já existiam é o MUNDO. Eles
 * dirigiam os handlers reais contra um mock generoso: uma assinatura gerava
 * uma fatura, `updatePayment` aceitava tudo, cartão não capturava. O Asaas
 * real não é assim, e cada diferença escondia um defeito inteiro:
 *
 *   - o Asaas projeta as faturas dos próximos meses NO ATO da criação da
 *     assinatura. Todos os `PAYMENT_CREATED` do indicador acontecem antes de
 *     o primeiro indicado pagar — e o desconto dele nunca chegava a fatura
 *     nenhuma;
 *   - cartão captura na hora, então baixar o valor DEPOIS é 400 "cobrança já
 *     recebida" — o indicador pagava cheio com crédito parado na conta;
 *   - `CONFIRMED` e `RECEIVED` chegam para a MESMA cobrança, então tudo que
 *     soma tem de ser idempotente por `payment.id`.
 *
 * Por isso o mundo daqui liga os três knobs de fidelidade do mock
 * (`projectFutureInvoices`, `cardCapturesImmediately`, `strictUpdatePayment`).
 * Um teste de pagamento que roda com eles desligados está a testar um gateway
 * que não existe.
 *
 * A segunda peça é `verificar()`: depois de CADA ação, valida os invariantes
 * de dinheiro do sistema inteiro — não só o que a ação tocou. É o que faz um
 * pagamento antecipado que estraga o saldo Applicash aparecer.
 *
 * Ver .claude/skills/pagamentos/SKILL.md.
 */

const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const M = require(path.join(ROOT, 'scripts/lib/mock-billing'));
const H = M.setup();
const { store, asaasState, call } = M;
const { computeAccess, paidUntilMs } = require(path.join(ROOT, 'api/_lib/access'));
const { computeCreditTotals } = require(path.join(ROOT, 'api/_lib/reconcile'));

const DIA = 86400000;
const WEBHOOK_HEADERS = { 'asaas-access-token': 'test_webhook_token' };
const PRECO_BASE_CENTS = 1500;
const PISO_GATEWAY_CENTS = parseInt(process.env.MIN_PAYMENT_CENTS || '500', 10);

// CPFs válidos distintos — /subscribe recusa dígito verificador errado e
// recusa o mesmo CPF em dois uids (antifraude de multi-conta).
const CPFS = ['10000000442', '10000000523', '10000000604', '10000000795', '10000000876'];
let cpfSeq = 0;
function proximoCpf() {
  return CPFS[cpfSeq++ % CPFS.length];
}

// ---------------------------------------------------------------------------
// O mundo
// ---------------------------------------------------------------------------

const RELOGIO_REAL = Date.now;

/**
 * Zera o estado e devolve um mundo de pagamentos.
 *
 * Por omissão o mundo é FIEL ao Asaas de produção. Desligar um knob é uma
 * decisão consciente do teste, não o default.
 *
 * O simulador também é dono do relógio.
 *
 * Sem isto o mundo tem DOIS tempos: os handlers leem `Date.now()` (o relógio
 * de verdade) e o mock do Firestore carimba `serverTimestamp()` com
 * `store.now`. Avançar 30 dias movia um e não o outro, e todo teste de
 * vencimento media a diferença entre os dois em vez do que queria medir.
 * Aqui `Date.now` passa a ler `store.now`, então `avancarDias` move o mundo
 * inteiro de uma vez.
 */
function criarMundoPagamentos(opts = {}) {
  store.docs.clear();
  store.now = opts.agora || RELOGIO_REAL.call(Date);
  Date.now = () => store.now;
  asaasState.customers.clear();
  asaasState.subscriptions.clear();
  asaasState.payments.clear();
  asaasState.deletedUids.clear();
  asaasState.seq = 1;
  cpfSeq = 0;
  asaasState.ambiente = opts.ambiente || 'sandbox';

  asaasState.projectFutureInvoices = opts.faturasProjetadas != null ? opts.faturasProjetadas : 6;
  asaasState.cardCapturesImmediately =
    opts.cartaoCapturaNaHora != null ? opts.cartaoCapturaNaHora : true;
  asaasState.strictUpdatePayment = opts.asaasRigoroso != null ? opts.asaasRigoroso : true;
  asaasState.minPaymentValue = PISO_GATEWAY_CENTS / 100;
  asaasState.failUpdateSubscription = false;
  asaasState.failRefund = false;

  return { pessoas: new Map(), t0: store.now };
}

function token(uid) {
  return 'fake:' + uid + ':' + uid + '@example.com';
}
function autorizado(uid) {
  return { authorization: 'Bearer ' + token(uid) };
}

/** Billing cru de um usuário, direto do store. */
function billing(uid) {
  return store.docs.get('users/' + uid + '/billing/account') || {};
}

/** Créditos Applicash de um usuário (a soma "verdade", sem passar por stats). */
function creditos(uid) {
  const prefixo = 'users/' + uid + '/billing/account/credits/';
  const out = [];
  for (const [p, data] of store.docs) {
    if (p.startsWith(prefixo) && !p.slice(prefixo.length).includes('/')) out.push(data);
  }
  return out;
}

/** Cobranças que o Asaas conhece para um usuário. */
function cobrancas(uid) {
  const cid = billing(uid).customerId;
  return Array.from(asaasState.payments.values()).filter((p) => p.customer === cid);
}

function acesso(uid, quando) {
  return computeAccess(billing(uid), quando != null ? quando : store.now);
}

/** Até quando o acesso está comprado, em dias desde o início do mundo. */
function acessoAteDia(mundo, uid) {
  const ms = paidUntilMs(billing(uid));
  return ms == null ? null : (ms - mundo.t0) / DIA;
}

// ---------------------------------------------------------------------------
// Ações
// ---------------------------------------------------------------------------

async function criarConta(mundo, uid, opts = {}) {
  const r = await call(H.init, {
    headers: autorizado(uid),
    body: opts.cupom ? { referralCode: opts.cupom } : {},
  });
  mundo.pessoas.set(uid, { uid, cpf: opts.cpf || proximoCpf() });
  return r;
}

const CARTAO = {
  number: '4111111111111111',
  holderName: 'TITULAR TESTE',
  expiryMonth: '12',
  expiryYear: '2035',
  ccv: '123',
};

async function assinar(mundo, uid, opts = {}) {
  const pessoa = mundo.pessoas.get(uid) || { cpf: proximoCpf() };
  const body = { cpfCnpj: pessoa.cpf, name: uid };
  if (opts.modo === 'avulso') body.mode = 'one_shot';
  if (opts.cartao) body.creditCard = CARTAO;
  return call(H.subscribe, { headers: autorizado(uid), body });
}

async function evento(nome, payload, id) {
  return call(H.webhook, {
    headers: WEBHOOK_HEADERS,
    body: Object.assign({ id: id || nome + ':' + asaasState.seq++, event: nome }, payload),
  });
}

/** Dispara PAYMENT_CREATED para toda cobrança recém-projetada — como o Asaas. */
async function anunciarFaturasNovas(uid) {
  for (const p of cobrancas(uid)) {
    if (p.status !== 'PENDING' || p.__anunciada) continue;
    p.__anunciada = true;
    await evento('PAYMENT_CREATED', { payment: Object.assign({}, p) }, 'created:' + p.id);
  }
}

/**
 * Paga uma cobrança. O Asaas emite CONFIRMED e, depois, RECEIVED para a MESMA
 * cobrança — `duplo` reproduz isso, que é onde a idempotência por payment.id
 * é posta à prova.
 */
async function pagar(uid, cobranca, opts = {}) {
  const p = typeof cobranca === 'string' ? asaasState.payments.get(cobranca) : cobranca;
  // Cobrança "a escolher" (Pix ou boleto): o Asaas grava o meio usado.
  if (opts.meio) p.billingType = opts.meio;
  p.status = 'CONFIRMED';
  p.paymentDate = new Date(store.now).toISOString().slice(0, 10);
  await evento('PAYMENT_CONFIRMED', { payment: Object.assign({}, p) }, 'conf:' + p.id);
  if (opts.duplo !== false) {
    p.status = 'RECEIVED';
    await evento('PAYMENT_RECEIVED', { payment: Object.assign({}, p) }, 'recv:' + p.id);
  }
  return p;
}

/** Primeira cobrança em aberto do usuário (a que ele vai pagar a seguir). */
function faturaEmAberto(uid) {
  return cobrancas(uid)
    .filter((p) => p.status === 'PENDING' || p.status === 'OVERDUE')
    .sort((a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')))[0];
}

async function vencer(uid, cobranca) {
  const p = cobranca || faturaEmAberto(uid);
  p.status = 'OVERDUE';
  return evento('PAYMENT_OVERDUE', { payment: Object.assign({}, p) }, 'over:' + p.id);
}

async function estornar(uid, cobranca) {
  const p = cobranca;
  p.status = 'REFUNDED';
  return evento('PAYMENT_REFUNDED', { payment: Object.assign({}, p) }, 'refund:' + p.id);
}

async function cancelar(uid) {
  return call(H.cancel, { headers: autorizado(uid), body: {} });
}

/** Desistência nos 7 dias (CDC art. 49): o botão "Desistir e receber de volta". */
async function desistir(uid) {
  return call(H.cancel, { headers: autorizado(uid), body: { op: 'arrependimento' } });
}

/**
 * Superpoderes do painel admin (api/admin/action) sobre um usuário.
 * Ex.: superpoder('make_pro', 'ana'), superpoder('gift_pro_days', 'ana', 30).
 */
async function superpoder(acao, uid, valor) {
  process.env.ADMIN_API_TOKEN = process.env.ADMIN_API_TOKEN || 'admin_test_token';
  return call(H.adminAction, {
    headers: { authorization: 'Bearer ' + process.env.ADMIN_API_TOKEN },
    body: { action: acao, email: uid + '@example.com', actionValue: valor },
  });
}

/** Ação do painel admin que não é sobre um usuário (convites, cupons). */
async function adminAcao(body) {
  process.env.ADMIN_API_TOKEN = process.env.ADMIN_API_TOKEN || 'admin_test_token';
  return call(H.adminAction, {
    headers: { authorization: 'Bearer ' + process.env.ADMIN_API_TOKEN },
    body,
  });
}

/** Cria um cupom promocional pelo painel admin (api/_lib/cupons.js). */
async function criarCupom(cupom) {
  return adminAcao({ action: 'cupons_criar', cupom });
}

/** O usuário digita o cupom: POST /api/user?op=cupom. */
async function resgatarCupom(uid, codigo) {
  const userHandler = require(path.join(ROOT, 'api/user'));
  return call(userHandler, {
    headers: autorizado(uid),
    query: { op: 'cupom' },
    body: { codigo },
  });
}

async function verMinhaConta(uid) {
  const r = await call(H.me, { method: 'GET', headers: autorizado(uid) });
  return r.body;
}

function avancarDias(n) {
  store.now += n * DIA;
  return store.now;
}

/** Devolve o relógio de verdade. Chamar em `after()` se o processo continuar. */
function restaurarRelogio() {
  Date.now = RELOGIO_REAL;
}

// ---------------------------------------------------------------------------
// Invariantes de dinheiro
// ---------------------------------------------------------------------------

/**
 * Valida o sistema de cobrança inteiro. Cada regra aqui é um erro que já
 * aconteceu de verdade neste código, não uma hipótese.
 */
function verificar(mundo, opts = {}) {
  const falhas = [];
  const uids = Array.from(mundo.pessoas.keys());

  for (const uid of uids) {
    const b = billing(uid);
    if (!b.customerId) continue;
    const rotulo = '[' + uid + ']';

    // PAG01 — dia comprado não se perde. paidUntil só anda para a frente.
    // O defeito: pagar a renovação avulsa no dia 20 de 30 reiniciava a
    // contagem naquele dia; o usuário pagava dois ciclos e recebia 50 dias.
    const agora = paidUntilMs(b);
    const antes = mundo.__paidUntil && mundo.__paidUntil[uid];
    // A única exceção: a desistência nos 7 dias devolve o dinheiro e, com
    // ele, a janela comprada (api/_lib/arrependimento.js).
    const reemb = b.reembolso || null;
    const revogadaNaDesistencia = !!(
      reemb &&
      reemb.concluidoEmMs &&
      agora != null &&
      agora <= reemb.concluidoEmMs
    );
    // E o estorno feito à mão no painel da Asaas: tira os dias daquela
    // cobrança (api/billing/webhook.js, billing.janelaRevogada).
    const revogadaNoEstorno = !!(
      b.janelaRevogada &&
      agora != null &&
      agora === b.janelaRevogada.paraMs &&
      (antes == null || antes <= b.janelaRevogada.deMs)
    );
    if (
      antes != null &&
      agora != null &&
      agora < antes &&
      !revogadaNaDesistencia &&
      !revogadaNoEstorno
    ) {
      falhas.push(
        rotulo +
          ' PAG01 paidUntil ANDOU PARA TRÁS: ' +
          new Date(antes).toISOString() +
          ' → ' +
          new Date(agora).toISOString()
      );
    }
    mundo.__paidUntil = mundo.__paidUntil || {};
    if (agora != null) mundo.__paidUntil[uid] = agora;

    // PAG02 — nunca cobrar antes do que já foi concedido. Uma cobrança com
    // vencimento anterior ao fim do trial ou ao fim da janela paga é o
    // usuário pagando por dias que já eram dele.
    const fimTrial = b.trialEndsAt && b.trialEndsAt.toMillis ? b.trialEndsAt.toMillis() : null;
    for (const p of cobrancas(uid)) {
      if (p.status !== 'PENDING' || !p.dueDate) continue;
      if (p.__conferida) continue;
      const venceMs = Date.parse(p.dueDate + 'T23:59:59Z');
      if (fimTrial && venceMs < fimTrial - DIA) {
        falhas.push(rotulo + ' PAG02 cobrança ' + p.dueDate + ' vence ANTES do fim do trial');
      }
    }

    // PAG03 — o saldo Applicash bate com a soma dos documentos de crédito.
    // Os contadores são acumulados por ~6 caminhos; um increment perdido
    // desgarra o saldo para sempre e ninguém percebe.
    const verdade = computeCreditTotals(creditos(uid));
    const stats = b.stats || {};
    if ((stats.pendingDiscountCents || 0) !== verdade.pendingDiscountCents) {
      falhas.push(
        rotulo +
          ' PAG03 pendingDiscountCents=' +
          (stats.pendingDiscountCents || 0) +
          ' ≠ Σ créditos pendentes=' +
          verdade.pendingDiscountCents
      );
    }
    if ((stats.totalReferralEarningsCents || 0) !== verdade.totalReferralEarningsCents) {
      falhas.push(
        rotulo +
          ' PAG04 totalReferralEarningsCents=' +
          (stats.totalReferralEarningsCents || 0) +
          ' ≠ Σ créditos=' +
          verdade.totalReferralEarningsCents
      );
    }

    // PAG05 — crédito marcado como gasto tem de ter virado desconto real.
    // Sem isto o saldo some da tela sem baixar fatura nenhuma: o pior dos
    // dois mundos para o indicador.
    for (const c of creditos(uid)) {
      if (!c.appliedAt || c.voidedAt) continue;
      const alvo = c.appliedToPaymentId;
      if (!alvo) {
        falhas.push(rotulo + ' PAG05 crédito gasto sem cobrança associada');
        continue;
      }
      const cob = asaasState.payments.get(alvo);
      if (!cob) continue; // cobrança apagada: releaseAppliedCredits trata
      // A base é a da assinatura DONA da cobrança — pode ser uma anterior,
      // com outro valor (antes ou depois de um cupom).
      const subDona = cob.subscription && asaasState.subscriptions.get(cob.subscription);
      // Avulsa nasce já com o abatimento, e o desconto do cupom pode ter
      // mudado depois: a única base segura é o preço de tabela.
      // Com cupom promocional o valor da assinatura muda no meio do caminho
      // (entra e sai o desconto): a base de uma cobrança antiga já não é a
      // de hoje. Mesma saída do avulso — preço de tabela.
      const baseCents =
        !cob.subscription || b.promo
          ? PRECO_BASE_CENTS
          : (subDona && Math.round(subDona.value * 100)) ||
            b.subscriptionBaseValueCents ||
            b.monthlyPriceCents ||
            PRECO_BASE_CENTS;
      if (Math.round(cob.value * 100) >= baseCents) {
        falhas.push(
          rotulo +
            ' PAG05 crédito gasto na cobrança ' +
            alvo +
            ' mas ela continua em R$ ' +
            cob.value
        );
      }
    }

    // PAG06 — nenhuma cobrança negativa, nem acima do preço de tabela, nem
    // abaixo do piso que o gateway aceita.
    for (const p of cobrancas(uid)) {
      const cents = Math.round((p.value || 0) * 100);
      if (cents < 0) falhas.push(rotulo + ' PAG06 cobrança NEGATIVA: ' + p.value);
      if (cents > PRECO_BASE_CENTS) {
        falhas.push(rotulo + ' PAG06 cobrança ACIMA do preço de tabela: ' + p.value);
      }
      if (cents > 0 && cents < PISO_GATEWAY_CENTS) {
        falhas.push(rotulo + ' PAG06 cobrança abaixo do piso do gateway: ' + p.value);
      }
    }

    // PAG07 — cobrança dupla. Assinatura recorrente e avulso ativos ao mesmo
    // tempo significam o usuário a pagar duas vezes pelo mesmo mês.
    const subsAtivas = Array.from(asaasState.subscriptions.values()).filter(
      (sb) => sb.customer === b.customerId && sb.status !== 'INACTIVE'
    );
    if (subsAtivas.length > 1) {
      falhas.push(rotulo + ' PAG07 ' + subsAtivas.length + ' assinaturas ativas ao mesmo tempo');
    }

    // PAG10 — sem acesso por assinatura encerrada, sem cobrança. Se o nosso
    // lado diz INACTIVE, a assinatura no Asaas tem de estar parada também;
    // senão o cartão segue sendo debitado de quem já não tem acesso. O
    // estorno marcava INACTIVE só aqui (achado pela caça de pagamentos).
    if (b.subscriptionId && b.subscriptionStatus === 'INACTIVE') {
      const sub = asaasState.subscriptions.get(b.subscriptionId);
      if (sub && sub.status !== 'INACTIVE') {
        falhas.push(rotulo + ' PAG10 INACTIVE aqui, mas a assinatura segue ATIVA no Asaas');
      }
    }

    // PAG11 — desistiu, recebeu de volta, ficou sem acesso. Só a cortesia
    // do admin ou um pagamento NOVO (que estica a janela para depois do
    // pedido) liberam de novo. O defeito que isto pega: um aviso tardio da
    // Asaas (fatura projetada apagada) trocava o status do último pagamento
    // e a janela paga, intacta, devolvia o acesso a quem já tinha o dinheiro.
    const accDesist = computeAccess(b, store.now);
    // Assinar de novo (uma assinatura NOVA, paga) é outra contratação.
    const assinouDeNovo = !!(
      b.subscriptionId &&
      reemb &&
      reemb.assinaturaId !== undefined &&
      b.subscriptionId !== reemb.assinaturaId
    );
    if (
      reemb &&
      reemb.concluidoEmMs &&
      accDesist.status === 'active' &&
      accDesist.reason !== 'courtesy' &&
      !assinouDeNovo &&
      !(agora != null && agora > reemb.concluidoEmMs)
    ) {
      falhas.push(
        rotulo + ' PAG11 desistiu e recebeu de volta, mas segue ativo (' + accDesist.reason + ')'
      );
    }

    // PAG13 — todo o dinheiro voltou: nenhuma cobrança segue paga no Asaas
    // e pelo menos uma foi devolvida (pelo app ou à mão, no painel). Sem
    // pagamento por trás, não há acesso pago — só a avaliação grátis ou a
    // cortesia do admin. O defeito: o estorno à mão parava a assinatura, a
    // Asaas avisava as faturas projetadas apagadas e a janela, intacta,
    // liberava de novo a conta.
    {
      const minhas = cobrancas(uid);
      const devolveu = minhas.some((p) =>
        ['REFUNDED', 'REFUND_IN_PROGRESS', 'REFUND_REQUESTED'].includes(p.status)
      );
      const algumaPaga = minhas.some((p) =>
        ['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'].includes(p.status)
      );
      // Chargeback fica de fora DE PROPÓSITO: a janela que ele deixa é outra
      // lacuna, conhecida (docs/PENDENCIAS-LANCAMENTO.md). Revogá-la exige
      // saber como a Asaas avisa a contestação revertida.
      const contestou = minhas.some((p) => String(p.status).startsWith('CHARGEBACK'));
      if (
        devolveu &&
        !algumaPaga &&
        !contestou &&
        accDesist.status === 'active' &&
        accDesist.reason !== 'courtesy'
      ) {
        falhas.push(
          rotulo + ' PAG13 todo o dinheiro voltou, mas segue ativo (' + accDesist.reason + ')'
        );
      }
    }

    // PAG12 — o pedido diz que o dinheiro voltou; o Asaas tem de concordar.
    // Item "devolvido"/"em andamento" com a cobrança ainda paga no gateway é
    // a tela prometendo um estorno que não aconteceu.
    for (const item of (reemb && reemb.itens) || []) {
      if (!['devolvido', 'em_andamento', 'aguardando_conta'].includes(item.estado)) continue;
      const cob = asaasState.payments.get(item.id);
      if (cob && ['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'].includes(cob.status)) {
        falhas.push(
          rotulo + ' PAG12 pedido diz ' + item.estado + ' mas ' + item.id + ' segue paga no Asaas'
        );
      }
      // Boleto recusado pelo banco pode (e deve) ser pedido de novo.
      if (cob && (cob.__estornos || 0) > 1 + (cob.__negados || 0)) {
        falhas.push(
          rotulo + ' PAG12 cobrança ' + item.id + ' estornada ' + cob.__estornos + ' vezes'
        );
      }
    }

    // PAG08 — acesso liberado tem de ter uma razão de dinheiro por trás.
    const acc = computeAccess(b, store.now);
    if (acc.status === 'active') {
      const dentroDaJanela = agora != null && store.now < agora;
      const assinaturaViva = b.subscriptionStatus === 'ACTIVE';
      // Cortesia do admin é a única liberação legítima sem dinheiro: é uma
      // decisão explícita, registrada no audit log.
      const cortesia = acc.reason === 'courtesy';
      if (!dentroDaJanela && !assinaturaViva && !cortesia) {
        falhas.push(
          rotulo + ' PAG08 acesso ativo sem janela paga nem assinatura (' + acc.reason + ')'
        );
      }
    }
  }

  // PAG09 — as duas pontas do Applicash. Se o indicado pagou, o indicador
  // tem de ter recebido: crédito pendente OU já abatido numa fatura.
  if (opts.paresApplicash) {
    for (const [indicador, indicado] of opts.paresApplicash) {
      const bi = billing(indicado);
      if (!bi.lastPaidAt) continue; // o indicado ainda não pagou nada
      // Só cobranças criadas DEPOIS do vínculo: o cupom pode entrar depois
      // da conta (antes de assinar), e o que já tinha sido cobrado não muda.
      const vinculoMs =
        bi.referralUsedAt && bi.referralUsedAt.toMillis ? bi.referralUsedAt.toMillis() : 0;
      const posVinculo = (p) => p.__criadaMs == null || p.__criadaMs >= vinculoMs;
      // Pagamento estornado/contestado anula o crédito (de propósito): só
      // conta quem tem pelo menos uma cobrança paga que continua paga.
      // Com `soAvisadas`, só valem cobranças cujo webhook já chegou: o cartão
      // captura na criação e o crédito nasce quando o Asaas avisa.
      const pagoDeVerdade = cobrancas(indicado).some(
        (p) =>
          posVinculo(p) &&
          (p.status === 'CONFIRMED' || p.status === 'RECEIVED') &&
          (!opts.soAvisadas || p.__avisada)
      );
      if (!pagoDeVerdade) continue;
      if (bi.referredByUserId !== indicador) continue; // vínculo caiu (antifraude)
      // Regra A6 (webhook): indicador com assinatura encerrada, em chargeback
      // ou reprovada não recebe crédito. Quem chama passa quem esteve
      // bloqueado em algum momento da história.
      if (opts.indicadoresBloqueados && opts.indicadoresBloqueados.has(indicador)) continue;
      // Crédito que o admin tirou ("Tirar desconto") também conta: chegou.
      const cs = creditos(indicador).filter((c) => !c.voidedAt || c.voidedReason === 'admin');
      const total = cs.reduce((a, c) => a + (c.amountCents || 0), 0);
      if (total <= 0) {
        falhas.push(
          '[' + indicador + '] PAG09 indicado ' + indicado + ' pagou e o indicador não recebeu nada'
        );
      }
      // ...e o INDICADO tem de ter pago menos que o preço de tabela.
      const pagas = cobrancas(indicado).filter(
        (p) => posVinculo(p) && (p.status === 'CONFIRMED' || p.status === 'RECEIVED')
      );
      if (pagas.length && pagas.every((p) => Math.round(p.value * 100) >= PRECO_BASE_CENTS)) {
        falhas.push(
          '[' + indicado + '] PAG09 entrou com cupom mas pagou o preço cheio em toda cobrança'
        );
      }
    }
  }

  return falhas;
}

/** Igual a `verificar`, mas devolve string vazia quando está tudo são. */
function problemas(mundo, opts) {
  const f = verificar(mundo, opts);
  return f.length ? '\n  - ' + f.join('\n  - ') : '';
}

module.exports = {
  DIA,
  PRECO_BASE_CENTS,
  PISO_GATEWAY_CENTS,
  criarMundoPagamentos,
  criarConta,
  assinar,
  anunciarFaturasNovas,
  pagar,
  vencer,
  estornar,
  cancelar,
  desistir,
  verMinhaConta,
  superpoder,
  adminAcao,
  criarCupom,
  resgatarCupom,
  avancarDias,
  restaurarRelogio,
  evento,
  faturaEmAberto,
  billing,
  creditos,
  cobrancas,
  acesso,
  acessoAteDia,
  verificar,
  problemas,
  store,
  asaasState,
  handlers: H,
};
