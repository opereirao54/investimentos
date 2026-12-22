const { db, fieldValue, timestamp } = require('../_lib/firebase-admin');
const { handler } = require('../_lib/handler');
const asaas = require('../_lib/asaas');
const { releaseAppliedCredits } = require('../_lib/billing-sync');
const {
  nextPaidUntilMs,
  paidUntilAfterRefundMs,
  fimAvaliacaoMs,
  toMillis,
} = require('../_lib/access');
const {
  applyPendingCreditsTo,
  pushCreditToOpenInvoice,
  reverseReferralCredit,
} = require('../_lib/credits');
const cupons = require('../_lib/cupons');

const REFERRAL_PERCENT = 10;
// Eventos que dizem "esta cobrança foi paga".
const PAID_EVENTS = new Set([
  'PAYMENT_CONFIRMED',
  'PAYMENT_RECEIVED',
  'PAYMENT_RECEIVED_IN_CASH',
  'PAYMENT_APPROVED_BY_RISK_ANALYSIS',
]);
// O piso do gateway (MIN_PAYMENT_CENTS) e o abatimento de crédito numa
// fatura vivem em api/_lib/credits.js, junto com a reserva.

async function findBillingByCustomer(customerId) {
  const q = await db()
    .collectionGroup('billing')
    .where('customerId', '==', customerId)
    .limit(1)
    .get();
  if (q.empty) return null;
  return q.docs[0];
}
async function findBillingBySubscription(subscriptionId) {
  const q = await db()
    .collectionGroup('billing')
    .where('subscriptionId', '==', subscriptionId)
    .limit(1)
    .get();
  if (q.empty) return null;
  return q.docs[0];
}

function userRefFromBilling(doc) {
  return doc.ref.parent.parent;
}

// Quando a cobrança foi paga, pelas datas que a Asaas manda (AAAA-MM-DD, no
// horário de Brasília). null quando não veio nenhuma.
function dataPagamentoMs(payment) {
  const d = payment && (payment.confirmedDate || payment.paymentDate || payment.clientPaymentDate);
  if (!d || !/^\d{4}-\d{2}-\d{2}/.test(String(d))) return null;
  const ms = Date.parse(String(d).slice(0, 10) + 'T12:00:00-03:00');
  return Number.isFinite(ms) ? ms : null;
}

function paymentsCol(billingDoc) {
  return userRefFromBilling(billingDoc).collection('payments');
}
const INDICATOR_BLOCKED_STATUSES = new Set([
  'INACTIVE',
  'CHARGEBACK',
  'CHARGEBACK_REVERSAL_PENDING',
  'PAYMENT_REPROVED',
]);

async function creditIndicatorFromIndicado(indicadoBilling, payment) {
  const indicatorUid = indicadoBilling.referredByUserId;
  if (!indicatorUid) return null;

  const indicatorBillingRef = db()
    .collection('users')
    .doc(indicatorUid)
    .collection('billing')
    .doc('account');
  const indicatorSnap = await indicatorBillingRef.get();
  if (!indicatorSnap.exists) return null;
  const indicator = indicatorSnap.data();

  // A6: indicador inativo/em chargeback não gera nem recebe novos créditos.
  if (INDICATOR_BLOCKED_STATUSES.has(indicator.subscriptionStatus)) {
    console.warn(
      '[webhook] indicator blocked, skipping credit',
      indicatorUid,
      indicator.subscriptionStatus
    );
    return null;
  }

  // C4: bloqueia auto-indicação por mesma identidade fiscal (multi-conta).
  if (
    indicator.cpfCnpj &&
    indicadoBilling.cpfCnpj &&
    indicator.cpfCnpj === indicadoBilling.cpfCnpj
  ) {
    console.warn('[webhook] same-CPF referral blocked', indicatorUid, '<-', indicadoBilling.uid);
    return null;
  }

  const paidCents = Math.round((payment.value || 0) * 100);
  const generated = Math.round((paidCents * REFERRAL_PERCENT) / 100);
  if (generated <= 0) return null;

  // Idempotência por payment.id: se já existe crédito para este pagamento,
  // não duplica nem incrementa stats novamente.
  const creditId = payment.id;
  const creditRef = indicatorBillingRef.collection('credits').doc(creditId);
  const existingCredit = await creditRef.get();
  if (existingCredit.exists) {
    return null;
  }

  await creditRef.set({
    fromUid: indicadoBilling.uid,
    fromEmail: indicadoBilling.email || null,
    paymentId: payment.id,
    amountCents: generated,
    appliedAt: null,
    appliedToPaymentId: null,
    createdAt: fieldValue().serverTimestamp(),
  });

  await indicatorBillingRef.set(
    {
      stats: {
        totalReferralEarningsCents: fieldValue().increment(generated),
        pendingDiscountCents: fieldValue().increment(generated),
      },
      updatedAt: fieldValue().serverTimestamp(),
    },
    { merge: true }
  );

  return generated;
}

module.exports = handler({
  method: 'POST',
  // Webhook usa token próprio (ASAAS_WEBHOOK_TOKEN), não Firebase auth.
  // Validação fica inline antes da lógica.
  auth: 'none',
  handle: async ({ req, res, body }) => {
    // C1: token de webhook é OBRIGATÓRIO. Sem token configurado, recusa
    // todo o tráfego — evita que um deploy mal configurado permita
    // que qualquer um forje eventos de pagamento.
    const expected = process.env.ASAAS_WEBHOOK_TOKEN;
    if (!expected) {
      console.error('[webhook] ASAAS_WEBHOOK_TOKEN not configured — refusing all events');
      return res.status(503).json({ error: 'webhook_not_configured' });
    }
    const received = req.headers['asaas-access-token'] || req.headers['Asaas-Access-Token'];
    if (received !== expected) {
      return res.status(401).json({ error: 'invalid_webhook_token' });
    }

    const event = body.event;
    const payment = body.payment || null;
    const subscription = body.subscription || null;

    // C2: idempotência. Asaas retransmite eventos; sem guard, increments
    // de créditos referral disparam várias vezes. Usa `body.id` quando
    // existir (Asaas envia um id único do evento) e cai em uma chave
    // determinística como fallback.
    // Para eventos de subscription sem body.id, incluir status+nextDueDate ajuda
    // a distinguir múltiplos UPDATED legítimos sem deduplicar incorretamente.
    const eventKey =
      body.id ||
      (event && payment && payment.id ? `${event}:${payment.id}:${payment.status || ''}` : null) ||
      (event && subscription && subscription.id
        ? `${event}:sub:${subscription.id}:${subscription.status || ''}:${subscription.nextDueDate || ''}`
        : null);
    // eventRef vive fora do try { } para que o handler de sucesso/erro
    // mais abaixo possa promover para 'done' ou libertar o lock.
    let eventRef = null;
    if (eventKey) {
      try {
        eventRef = db()
          .collection('webhookEvents')
          .doc(String(eventKey).replace(/[^A-Za-z0-9_:-]/g, '_'));
        // TTL: doc expira 30 dias após receber. Asaas reenvia eventos por
        // até alguns dias; 30d é largo o suficiente para idempotência e
        // ainda permite limpeza automática (configurar TTL policy no
        // Firebase Console → Firestore → TTL com campo `expiresAt`).
        const WEBHOOK_EVENT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
        // C2: idempotência em duas fases.
        //  - 'processing' marca o início. Não é tratado como duplicado por
        //    instâncias futuras porque o handler ainda pode falhar.
        //  - 'done' só é gravado depois do processamento concluir; aí sim
        //    qualquer retry do Asaas é rejeitado como duplicado.
        // Se um handler crashar antes de marcar 'done', o lock fica órfão
        // e é considerado stale após PROCESSING_STALE_MS — o próximo retry
        // toma posse e tenta de novo.
        const PROCESSING_STALE_MS = 5 * 60 * 1000;
        const guard = await db().runTransaction(async (tx) => {
          const snap = await tx.get(eventRef);
          if (snap.exists) {
            const d = snap.data() || {};
            if (d.status === 'done') return { state: 'done' };
            const startedMs = d.receivedAtMs || 0;
            if (startedMs && Date.now() - startedMs < PROCESSING_STALE_MS) {
              return { state: 'in_flight' };
            }
            // Stale: previous handler crashed before promoting to 'done'.
            // Take ownership by overwriting receivedAtMs abaixo.
          }
          tx.set(
            eventRef,
            {
              event: event || null,
              paymentId: (payment && payment.id) || null,
              subscriptionId:
                (payment && payment.subscription) || (subscription && subscription.id) || null,
              paymentStatus: (payment && payment.status) || null,
              status: 'processing',
              receivedAt: fieldValue().serverTimestamp(),
              receivedAtMs: Date.now(),
              expiresAt: timestamp().fromMillis(Date.now() + WEBHOOK_EVENT_TTL_MS),
            },
            { merge: true }
          );
          return { state: 'fresh' };
        });
        if (guard.state === 'done') {
          console.log('[webhook] duplicate event ignored event=%s', event || null);
          return res.json({ ok: true, duplicate: true });
        }
        if (guard.state === 'in_flight') {
          // Outra instância está processando o mesmo evento agora. Devolve
          // 409 para o Asaas voltar a tentar depois — não tratamos como
          // sucesso porque o trabalho ainda não terminou.
          console.warn('[webhook] event in flight, asking for retry event=%s', event || null);
          return res.status(409).json({ error: 'event_in_flight' });
        }
      } catch (e) {
        // Em erro de idempotência (ex.: Firestore transitório), prosseguir é
        // pior do que falhar — Asaas refaz retry.
        console.error('[webhook] idempotency guard failed', e && e.message);
        return res.status(500).json({ error: 'idempotency_check_failed' });
      }
    }

    try {
      let doc = null;
      if (payment && payment.subscription) {
        doc = await findBillingBySubscription(payment.subscription);
      } else if (subscription && subscription.id) {
        doc = await findBillingBySubscription(subscription.id);
      } else if (payment && payment.customer) {
        doc = await findBillingByCustomer(payment.customer);
      }
      // Cobrança de uma assinatura ANTERIOR (a pessoa cancelou e assinou de
      // novo, e o billing já aponta para a nova): a busca pela assinatura não
      // acha nada. Antes o evento era descartado — o estorno ou chargeback de
      // um mês antigo não anulava o crédito que ele gerou para o indicador.
      // Achado pela caça de pagamentos. Vai pelo cliente.
      if (!doc && payment && payment.subscription && payment.customer) {
        doc = await findBillingByCustomer(payment.customer);
      }
      if (!doc) {
        console.warn('[webhook] billing not found', event);
        return res.json({ ok: true, skipped: true });
      }

      const billing = doc.data();
      const update = { updatedAt: fieldValue().serverTimestamp(), lastEvent: event || null };
      // B1: log sem PII/IDs Asaas — basta o evento para troubleshooting.
      console.log('[webhook] event=%s uid=%s', event, billing.uid);

      if (event && event.startsWith('PAYMENT_')) {
        update.lastPaymentId = payment.id;
        update.lastPaymentStatus = payment.status;

        // Pagamento avulso = este `payment` não pertence a nenhuma
        // subscription do Asaas. Critério depende SÓ do payload — o
        // billing local pode ter um subscriptionId residual de uma
        // assinatura cancelada (INACTIVE) e ainda assim este evento ser
        // de um pagamento avulso novo. Nesse modo, NÃO tocamos em
        // subscriptionStatus (não há assinatura para ativar) — o acesso
        // vem do paid_period em computeAccess (30 dias após lastPaidAt).
        // Também limpamos trialEndsAt para que o branch "trial" não
        // esconda o "active".
        const isOneShot = !payment.subscription;
        // De uma assinatura que já não é a atual: o dinheiro conta (crédito
        // do indicador, estorno), mas o estado da assinatura ATUAL não muda.
        const deSubAntiga =
          !isOneShot && !!billing.subscriptionId && payment.subscription !== billing.subscriptionId;
        // Cobrança que o usuário já pediu de volta pelo app (desistência nos 7
        // dias). Um aviso de pagamento atrasado na fila do Asaas não pode
        // devolver o acesso nem criar crédito para o indicador sobre um
        // dinheiro que voltou.
        const pagoJaDevolvido =
          PAID_EVENTS.has(event) &&
          !!(
            billing.reembolso &&
            Array.isArray(billing.reembolso.itens) &&
            billing.reembolso.itens.some(
              (i) =>
                i &&
                i.id === payment.id &&
                ['devolvido', 'em_andamento', 'aguardando_conta'].includes(i.estado)
            )
          );
        if (pagoJaDevolvido) {
          console.warn('[webhook] paid event for a payment already refunded by the app', event);
          delete update.lastPaymentId;
          delete update.lastPaymentStatus;
        }

        switch (pagoJaDevolvido ? null : event) {
          case 'PAYMENT_CONFIRMED':
          case 'PAYMENT_RECEIVED':
          case 'PAYMENT_RECEIVED_IN_CASH':
          case 'PAYMENT_APPROVED_BY_RISK_ANALYSIS':
            if (!isOneShot) {
              update.subscriptionStatus = 'ACTIVE';
            } else {
              update.paymentMode = 'one_shot';
              update.trialEndsAt = fieldValue().delete();
            }
            update.lastPaidAt = fieldValue().serverTimestamp();
            // O prazo de arrependimento (CDC art. 49) conta do PRIMEIRO
            // pagamento da conta; lastPaidAt anda a cada mês.
            if (!billing.firstPaidAt) update.firstPaidAt = fieldValue().serverTimestamp();
            // Crédito de TEMPO: soma um ciclo ao que o usuário ainda tinha
            // (janela paga em pé + resto do trial), em vez de recomeçar a
            // contagem no dia do pagamento. Ver nextPaidUntilMs.
            //
            // Idempotência por pagamento: o Asaas emite CONFIRMED e depois
            // RECEIVED para a MESMA cobrança (e RECEIVED_IN_CASH/aprovação
            // de risco também caem aqui). Sem esta guarda, um único mês
            // pago esticaria a janela duas ou três vezes. O guard de
            // webhookEvents não cobre isto: são eventos distintos.
            if (billing.paidUntilFromPaymentId !== payment.id) {
              update.paidUntil = timestamp().fromMillis(nextPaidUntilMs(billing, Date.now()));
              update.paidUntilFromPaymentId = payment.id;
            }
            update.dunningRetryCount = fieldValue().delete();
            update.lastFailureReason = fieldValue().delete();
            break;
          case 'PAYMENT_AUTHORIZED':
            update.subscriptionStatus =
              billing.subscriptionStatus === 'ACTIVE' ? 'ACTIVE' : 'PENDING';
            break;
          case 'PAYMENT_AWAITING_RISK_ANALYSIS':
            update.subscriptionStatus = 'AWAITING_RISK_ANALYSIS';
            break;
          case 'PAYMENT_REPROVED_BY_RISK_ANALYSIS':
            update.subscriptionStatus = 'PAYMENT_REPROVED';
            update.lastFailureReason = 'risk_analysis_reproved';
            break;
          case 'PAYMENT_OVERDUE':
            update.subscriptionStatus = 'OVERDUE';
            break;
          case 'PAYMENT_DUNNING_REQUESTED':
          case 'PAYMENT_DUNNING_RECEIVED':
            update.dunningRetryCount = fieldValue().increment(1);
            update.lastDunningAt = fieldValue().serverTimestamp();
            break;
          case 'PAYMENT_CHARGEBACK_REQUESTED':
          case 'PAYMENT_CHARGEBACK_DISPUTE':
            update.subscriptionStatus = 'CHARGEBACK';
            update.lastFailureReason = 'chargeback';
            break;
          case 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL':
            update.subscriptionStatus = 'CHARGEBACK_REVERSAL_PENDING';
            break;
          case 'PAYMENT_REFUND_IN_PROGRESS':
            update.subscriptionStatus = 'REFUND_IN_PROGRESS';
            break;
          case 'PAYMENT_REFUNDED':
            update.subscriptionStatus = 'INACTIVE';
            break;
          case 'PAYMENT_DELETED':
            // Asaas dispara PAYMENT_DELETED para cada uma das faturas
            // projetadas (6-12 meses à frente) quando a assinatura é
            // cancelada. Marcar INACTIVE aqui era duplo trabalho (o
            // /api/billing/cancel já o faz) e abria espaço para race
            // conditions com PAYMENT_CONFIRMED tardio (impedido pela
            // guarda M3). Confiamos em SUBSCRIPTION_DELETED/INACTIVATED
            // para a transição de fim de assinatura. Acesso continua
            // garantido pelo paid_period em computeAccess.
            break;
          default:
            break;
        }

        if (deSubAntiga && !String(event).startsWith('PAYMENT_CHARGEBACK')) {
          // Chargeback continua valendo para a conta (sinal de fraude).
          delete update.subscriptionStatus;
          if (event === 'PAYMENT_REFUNDED' || event === 'PAYMENT_DELETED') {
            delete update.lastPaymentId;
            delete update.lastPaymentStatus;
          }
        }

        // Pagamento avulso: não promovemos subscriptionStatus para nenhum
        // valor — não há assinatura para "ativar" ou "cancelar". Bloqueios
        // (OVERDUE, REFUNDED, CHARGEBACK) já são capturados em access.js
        // via lastPaymentStatus, que foi setado na linha "lastPaymentStatus
        // = payment.status" acima. Mantém o estado coerente: subscriptionId
        // null ⇒ subscriptionStatus null.
        if (isOneShot) {
          delete update.subscriptionStatus;
        }

        const pid = payment.id;
        const paymentExtra = {};

        if (event === 'PAYMENT_CREATED' && payment.status === 'PENDING') {
          try {
            const applied = await applyPendingCreditsTo(doc, pid, payment.value);
            if (applied.applied > 0) {
              paymentExtra.referralAppliedCents = applied.applied;
              const newPendingDelta = -applied.applied;
              update.stats = update.stats || {};
              update.stats.pendingDiscountCents = fieldValue().increment(newPendingDelta);
            }
          } catch (e) {
            console.error('[webhook] applyPendingCreditsTo failed', e, e.data);
          }
        }

        if (
          (event === 'PAYMENT_CONFIRMED' ||
            event === 'PAYMENT_RECEIVED' ||
            event === 'PAYMENT_RECEIVED_IN_CASH') &&
          !pagoJaDevolvido &&
          billing.referredByUserId
        ) {
          try {
            const generated = await creditIndicatorFromIndicado(billing, payment);
            if (generated) {
              paymentExtra.referralGeneratedDiscountCents = generated;
              // O crédito acabou de nascer: leva-o já para a fatura aberta do
              // indicador. Sem isto ele fica preso — as faturas futuras dele
              // foram criadas pelo Asaas antes de o crédito existir, e o
              // PAYMENT_CREATED delas nunca mais volta a disparar.
              try {
                const pushed = await pushCreditToOpenInvoice(billing.referredByUserId);
                if (pushed > 0) paymentExtra.referralPushedToIndicatorCents = pushed;
              } catch (pushErr) {
                console.error('[webhook] pushCreditToOpenInvoice failed', pushErr, pushErr.data);
              }
            }
          } catch (e) {
            console.error('[webhook] creditIndicatorFromIndicado failed', e);
          }
        }

        // Cupom promocional com prazo: cada mensalidade paga com o desconto
        // gasta um ciclo; na última, a assinatura volta ao preço sem cupom.
        // Depois dos créditos de propósito: o ajuste recalcula as faturas em
        // aberto já descontando o que o Applicash abateu nelas.
        if (
          (event === 'PAYMENT_CONFIRMED' ||
            event === 'PAYMENT_RECEIVED' ||
            event === 'PAYMENT_RECEIVED_IN_CASH') &&
          billing.promo &&
          !pagoJaDevolvido &&
          !deSubAntiga
        ) {
          try {
            const r = await cupons.registrarPagamento(db(), doc.ref, payment, timestamp());
            if (r.contou) paymentExtra.cupomCodigo = billing.promo.codigo;
            if (r.encerrou) paymentExtra.cupomEncerrado = true;
          } catch (e) {
            console.error('[webhook] cupons.registrarPagamento failed', e);
          }
        }

        // Pedido de desistência feito pelo app (api/_lib/arrependimento.js):
        // o aviso da Asaas fecha cada cobrança do pedido. Boleto recusado
        // (conta bancária errada no formulário) volta a poder ser pedido.
        if (
          (event === 'PAYMENT_REFUNDED' || event === 'PAYMENT_REFUND_DENIED') &&
          billing.reembolso &&
          Array.isArray(billing.reembolso.itens) &&
          billing.reembolso.itens.some((i) => i && i.id === payment.id)
        ) {
          const negado = event === 'PAYMENT_REFUND_DENIED';
          const itens = billing.reembolso.itens.map((i) =>
            i && i.id === payment.id
              ? Object.assign({}, i, { estado: negado ? 'negado' : 'devolvido' })
              : i
          );
          update.reembolso = Object.assign({}, billing.reembolso, { itens });
          if (negado) {
            update.reembolso.estado = 'parcial';
            update.reembolso.negadoEmMs = Date.now();
            // A cobrança continua paga: o último status não pode ficar
            // "RECEIVED" e o gate ler como pago — a janela já foi revogada
            // e a assinatura parou; o usuário pede de novo pela tela.
            update.lastPaymentStatus = 'REFUND_REQUESTED';
          }
        }

        // Estorno feito FORA do app (painel da Asaas): o ciclo que voltou sai
        // da janela paga. Antes só o status REFUNDED segurava o bloqueio, e o
        // aviso seguinte (fatura projetada apagada ou criada) trocava o status
        // e a janela inteira liberava a conta de novo. O pedido feito pelo app
        // já revogou a janela (arrependimento.js); cada cobrança tira uma vez.
        const pedidoPeloApp = !!(
          billing.reembolso &&
          Array.isArray(billing.reembolso.itens) &&
          billing.reembolso.itens.some((i) => i && i.id === payment.id)
        );
        const jaTirados = Array.isArray(billing.estornosNaJanela) ? billing.estornosNaJanela : [];
        if (event === 'PAYMENT_REFUNDED' && !pedidoPeloApp && !jaTirados.includes(payment.id)) {
          const agora = Date.now();
          const depois = paidUntilAfterRefundMs(billing, dataPagamentoMs(payment), agora);
          if (depois != null) {
            const fimTrial = fimAvaliacaoMs(billing);
            update.paidUntil = timestamp().fromMillis(depois);
            update.estornosNaJanela = jaTirados.concat(payment.id).slice(-50);
            update.ultimoEstornoNaJanela = {
              paymentId: payment.id,
              antesMs: toMillis(billing.paidUntil),
              depoisMs: depois,
              emMs: agora,
            };
            // Os dias grátis não iam junto com o dinheiro (o webhook do avulso
            // apaga trialEndsAt ao confirmar o pagamento).
            if (fimTrial && fimTrial > agora) update.trialEndsAt = timestamp().fromMillis(fimTrial);
            // Sobrou tempo PAGO por outra cobrança (renovação antecipada):
            // ele continua valendo, e o REFUNDED desta não pode bloqueá-lo.
            if (depois > Math.max(agora, fimTrial || 0)) {
              delete update.lastPaymentId;
              delete update.lastPaymentStatus;
            }
          }
        }

        // Estorno de fatura da assinatura ATUAL: o acesso já caiu (INACTIVE
        // acima), então a assinatura tem de parar no Asaas também. Estornar
        // não cancela nada lá — sem isto o cartão seguia sendo debitado todo
        // mês de quem já estava sem acesso, e o M3 abaixo ainda recusava
        // reativar com esses pagamentos. Best-effort: 404 = já parada.
        if (
          event === 'PAYMENT_REFUNDED' &&
          !isOneShot &&
          payment.subscription === billing.subscriptionId
        ) {
          try {
            await asaas.cancelSubscription(payment.subscription);
            update.cancelledAt = fieldValue().serverTimestamp();
          } catch (e) {
            if (!e || e.status !== 404) {
              console.error('[webhook] cancel after refund failed', e && e.message);
            }
          }
        }

        // A6 + refund handling: estorna crédito do indicador quando o
        // pagamento do indicado é reembolsado ou apagado.
        if (
          (event === 'PAYMENT_REFUNDED' ||
            event === 'PAYMENT_DELETED' ||
            event === 'PAYMENT_CHARGEBACK_REQUESTED') &&
          billing.referredByUserId &&
          payment &&
          payment.id
        ) {
          try {
            const reversed = await reverseReferralCredit(billing.referredByUserId, payment.id);
            if (reversed) paymentExtra.referralReversed = true;
          } catch (e) {
            console.error('[webhook] reverseReferralCredit failed', e);
          }
        }

        // Devolve créditos que este próprio usuário tinha aplicado a uma
        // fatura que foi apagada/reembolsada. Sem isto, o desconto reservado
        // ficaria preso (appliedAt setado, mas a fatura onde ia abater já
        // não existe) e o saldo pendente nunca voltaria.
        if (
          (event === 'PAYMENT_REFUNDED' ||
            event === 'PAYMENT_DELETED' ||
            event === 'PAYMENT_CHARGEBACK_REQUESTED') &&
          payment &&
          payment.id
        ) {
          try {
            const released = await releaseAppliedCredits(doc.ref, payment.id);
            if (released > 0) paymentExtra.referralCreditReleasedCents = released;
          } catch (e) {
            console.error('[webhook] releaseAppliedCredits failed', e);
          }
        }

        if (pid && !pagoJaDevolvido) {
          await paymentsCol(doc)
            .doc(pid)
            .set(
              Object.assign(
                {
                  id: pid,
                  status: payment.status,
                  value: payment.value || null,
                  netValue: payment.netValue || null,
                  billingType: payment.billingType || null,
                  dueDate: payment.dueDate || null,
                  paymentDate: payment.paymentDate || null,
                  invoiceUrl: payment.invoiceUrl || null,
                  bankSlipUrl: payment.bankSlipUrl || null,
                  transactionReceiptUrl: payment.transactionReceiptUrl || null,
                  subscriptionId: payment.subscription || null,
                  event,
                  receivedAt: fieldValue().serverTimestamp(),
                },
                paymentExtra
              ),
              { merge: true }
            );
        }
      } else if (event && event.startsWith('SUBSCRIPTION_')) {
        if (
          event === 'SUBSCRIPTION_DELETED' ||
          event === 'SUBSCRIPTION_INACTIVATED' ||
          event === 'SUBSCRIPTION_CANCELLED'
        ) {
          update.subscriptionStatus = 'INACTIVE';
          update.cancelledAt = fieldValue().serverTimestamp();
        } else if (event === 'SUBSCRIPTION_UPDATED') {
          if (subscription) {
            if (subscription.status) update.subscriptionStatus = subscription.status;
            if (typeof subscription.value === 'number')
              update.subscriptionBaseValueCents = Math.round(subscription.value * 100);
            if (subscription.nextDueDate) update.nextDueDate = subscription.nextDueDate;
            if (subscription.billingType) update.paymentMethod = subscription.billingType;
          }
        } else if (subscription && subscription.status) {
          update.subscriptionStatus = subscription.status;
        }
      }

      // M3: subscriptionStatus INACTIVE só sai via novo /subscribe (criação
      // de nova subscription, que troca o subscriptionId). Eventos
      // PAYMENT_* de uma sub antiga não podem revivê-la.
      if (
        billing.subscriptionStatus === 'INACTIVE' &&
        update.subscriptionStatus &&
        update.subscriptionStatus !== 'INACTIVE'
      ) {
        console.warn(
          '[webhook] refusing to revert INACTIVE -> %s via event %s',
          update.subscriptionStatus,
          event
        );
        delete update.subscriptionStatus;
      }

      await doc.ref.set(update, { merge: true });
      // C2: promove o lock de idempotência só agora que tudo correu bem.
      // A partir daqui, qualquer retry do Asaas para este eventKey é
      // rejeitado como duplicado.
      if (eventRef) {
        try {
          await eventRef.set(
            {
              status: 'done',
              completedAt: fieldValue().serverTimestamp(),
            },
            { merge: true }
          );
        } catch (e) {
          console.error('[webhook] failed to mark event done', e && e.message);
        }
      }
      return res.json({ ok: true });
    } catch (e) {
      console.error('[webhook]', e);
      // C2: liberta o lock de idempotência para permitir um retry limpo
      // do Asaas. Sem isto, o evento ficaria preso em 'processing' até
      // ficar stale (5 min) e o usuário podia perder o desconto/ativação.
      if (eventRef) {
        try {
          await eventRef.delete();
        } catch (delErr) {
          console.error('[webhook] failed to release event lock', delErr && delErr.message);
        }
      }
      return res.status(500).json({ error: 'webhook_failed' });
    }
  },
});
