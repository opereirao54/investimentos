const { db } = require('../_lib/firebase-admin');
const { handler } = require('../_lib/handler');
const { computeAccess, paidUntilMs, courtesyState, isLegacyGrant } = require('../_lib/access');
const { syncBillingFromAsaas } = require('../_lib/billing-sync');
const { computeCreditTotals } = require('../_lib/reconcile');
const cupons = require('../_lib/cupons');
const arrependimento = require('../_lib/arrependimento');

function tsToIso(t) {
  if (!t) return null;
  if (typeof t.toDate === 'function') return t.toDate().toISOString();
  return null;
}

// Privacidade (LGPD): o indicador vê só uma máscara do e-mail do indicado.
function maskEmail(e) {
  if (!e || typeof e !== 'string') return null;
  const at = e.indexOf('@');
  if (at <= 0) return '***';
  const user = e.slice(0, at);
  const domain = e.slice(at + 1);
  const visible = user.length <= 2 ? user[0] : user[0] + '*' + user.slice(-1);
  const domParts = domain.split('.');
  const dom = domParts[0];
  const domMasked = dom.length <= 2 ? dom[0] + '*' : dom[0] + '***' + dom.slice(-1);
  const rest = domParts.slice(1).join('.');
  return visible + '***@' + domMasked + (rest ? '.' + rest : '');
}

function addMonthsYmd(ymd, months) {
  // ymd: 'YYYY-MM-DD' (UTC)
  if (!ymd || typeof ymd !== 'string') return null;
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10) - 1;
  const d = parseInt(m[3], 10);
  const dt = new Date(Date.UTC(y, mo + months, d));
  return dt.toISOString().slice(0, 10);
}

function hasLiveSubscription(billing) {
  return !!(billing.subscriptionId && billing.subscriptionStatus !== 'INACTIVE');
}

function buildUpcoming(billing, payments, projectedNextCents, monthlyCents) {
  // Sem assinatura viva não há previsão de cobrança. O único "em aberto"
  // possível é o Pix/boleto AVULSO que o usuário gerou e ainda não pagou —
  // o mais recente, e só se ainda estiver dentro do vencimento (o vencido
  // expirou; para renovar, gera-se outro).
  if (!hasLiveSubscription(billing)) {
    const oneShot = (payments || [])
      .filter((p) => p.subscriptionId === null && p.status === 'PENDING' && p.dueDate)
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate))[0];
    if (!oneShot) return [];
    return [
      {
        date: oneShot.dueDate,
        amountCents: Math.round((oneShot.value || 0) * 100),
        status: oneShot.status,
        source: 'invoice',
        oneShot: true,
        paymentId: oneShot.id,
        invoiceUrl: oneShot.invoiceUrl || null,
      },
    ];
  }

  const pendingByDate = (payments || [])
    // Só faturas da assinatura ATUAL. O histórico guarda também cobranças de
    // assinaturas antigas (trocadas ou recriadas) e Pix/boleto avulsos
    // gerados e abandonados; elas entravam aqui como "em aberto" e a tela
    // mostrava várias faturas sem dizer qual pagar — algumas já impossíveis
    // de pagar. Documentos antigos sem o campo (undefined) continuam a
    // contar, por segurança; avulsos têm subscriptionId: null e saem.
    .filter((p) => p.subscriptionId === undefined || p.subscriptionId === billing.subscriptionId)
    .filter(
      (p) =>
        p.status === 'PENDING' || p.status === 'OVERDUE' || p.status === 'AWAITING_RISK_ANALYSIS'
    )
    .map((p) => ({
      date: p.dueDate || null,
      amountCents: Math.round((p.value || 0) * 100),
      status: p.status,
      source: 'invoice',
      paymentId: p.id,
      invoiceUrl: p.invoiceUrl || null,
    }))
    .filter((p) => p.date);

  const seen = new Set(pendingByDate.map((p) => p.date));
  const list = pendingByDate.slice();

  const baseDate = billing.nextDueDate || (pendingByDate[0] && pendingByDate[0].date) || null;
  if (baseDate) {
    for (let i = 0; i < 3; i++) {
      const d =
        i === 0 && !seen.has(baseDate)
          ? baseDate
          : addMonthsYmd(baseDate, i + (seen.has(baseDate) ? 1 : 0));
      if (!d || seen.has(d)) continue;
      seen.add(d);
      list.push({
        date: d,
        amountCents: i === 0 ? projectedNextCents : monthlyCents,
        status: 'FORECAST',
        source: 'forecast',
        paymentId: null,
        invoiceUrl: null,
      });
    }
  }

  list.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  return list.slice(0, 3);
}

module.exports = handler({
  method: 'GET',
  auth: 'verified',
  handle: async ({ res, user }) => {
    const D = db();
    const userRef = D.collection('users').doc(user.uid);
    const billingRef = userRef.collection('billing').doc('account');
    const snap = await billingRef.get();
    if (!snap.exists) return res.json({ access: computeAccess(null), billing: null });
    const synced = await syncBillingFromAsaas(billingRef, snap.data());
    const billing = synced.billing;

    let referrals = [];
    let credits = [];
    let payments = [];

    // Paraleliza as três queries — antes era serial (~3× a latência).
    const [refRes, credRes, payRes] = await Promise.all([
      D.collectionGroup('billing')
        .where('referredByUserId', '==', user.uid)
        .get()
        .catch((e) => {
          console.warn('[me] referrals query failed', e.code || '', e.message);
          return null;
        }),
      billingRef
        .collection('credits')
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get()
        .catch((e) => {
          console.warn('[me] credits query failed', e.code || '', e.message);
          return null;
        }),
      userRef
        .collection('payments')
        .orderBy('receivedAt', 'desc')
        .limit(50)
        .get()
        .catch((e) => {
          console.warn('[me] payments query failed', e.code || '', e.message);
          return null;
        }),
    ]);

    if (refRes) {
      referrals = refRes.docs.map((d) => {
        const b = d.data();
        // "Ativo" = está pagando AGORA, não "tem assinatura recorrente".
        // Contar só subscriptionStatus==='ACTIVE' escondia todo indicado no
        // modo avulso: ele paga, gera crédito para o indicador, e ainda
        // assim aparecia como "Inativo" na tela do Applicash — o indicador
        // via 0 indicados ativos com dinheiro a entrar. computeAccess é a
        // mesma regra do gate de acesso, então tela e cobrança concordam.
        const access = computeAccess(b);
        return {
          uid: b.uid,
          email: maskEmail(b.email),
          // Cortesia do admin libera o acesso mas não paga nada: não gera
          // cashback, então não pode aparecer como indicado "pagante".
          active: access.status === 'active' && access.reason !== 'courtesy' && !isLegacyGrant(b),
          paymentMode: b.paymentMode || (b.subscriptionId ? 'subscription' : null),
          subscriptionStatus: b.subscriptionStatus || null,
          lastPaymentStatus: b.lastPaymentStatus || null,
          baseValueCents: b.subscriptionBaseValueCents || b.monthlyPriceCents || 1500,
          referralUsedAt: tsToIso(b.referralUsedAt),
          lastPaidAt: tsToIso(b.lastPaidAt),
        };
      });
    }
    const activeReferrals = referrals.filter((r) => r.active).length;
    const totalReferrals = referrals.length;

    // Funil de indicação: abriu o link → criou conta → está pagando.
    // As duas últimas etapas saem dos dados que já existem; só a primeira
    // precisa do contador agregado em referralCodes (ver /api/user?op=ref-hit).
    // A etapa do meio é a acionável: quem se cadastrou e ainda não assinou é
    // exatamente quem vale um empurrãozinho.
    let referralHits = 0;
    if (billing.referralCode) {
      try {
        const codeSnap = await D.collection('referralCodes').doc(billing.referralCode).get();
        referralHits = (codeSnap.exists && (codeSnap.data() || {}).hits) || 0;
      } catch (e) {
        console.warn('[me] referral hits read failed', e.code || '', e.message);
      }
    }
    const funnel = {
      // Cliques nunca podem parecer MENOS que cadastros: quem chegou pelo
      // cupom digitado, ou clicou antes de o contador existir, não passou
      // pelo ping. Sem este piso o funil exibiria 0 → 3 → 1, que lê como bug.
      hits: Math.max(referralHits, totalReferrals),
      signups: totalReferrals,
      subscribers: activeReferrals,
      // Cadastrou e ainda não paga — o grupo que o indicador pode reativar.
      pending: totalReferrals - activeReferrals,
    };

    if (credRes) {
      credits = credRes.docs.map((d) => {
        const c = d.data();
        return {
          id: d.id,
          fromUid: c.fromUid || null,
          fromEmail: maskEmail(c.fromEmail),
          amountCents: c.amountCents || 0,
          appliedAt: tsToIso(c.appliedAt),
          appliedAmountCents: c.appliedAmountCents || null,
          appliedToPaymentId: c.appliedToPaymentId || null,
          createdAt: tsToIso(c.createdAt),
          voidedAt: tsToIso(c.voidedAt),
        };
      });
    }

    // Fonte de verdade única (compartilhada com a reconciliação): deriva o
    // saldo dos documentos de crédito em vez de confiar nos contadores
    // acumulados em stats.* (que podem desgarrar).
    const { pendingDiscountCents, totalReferralEarningsCents } = computeCreditTotals(credits);

    // Desistência nos 7 dias: o servidor diz se ainda dá, até quando e
    // quanto volta. Lê o histórico inteiro (antes do filtro de exibição).
    let arrep = null;
    if (payRes) {
      arrep = arrependimento.paraTela(
        arrependimento.situacao(
          billing,
          payRes.docs.map((d) => Object.assign({ id: d.id }, d.data()))
        )
      );
    }

    if (payRes) {
      const all = payRes.docs.map((d) => {
        const p = d.data();
        return {
          id: p.id || d.id,
          status: p.status || null,
          value: p.value || null,
          billingType: p.billingType || null,
          dueDate: p.dueDate || null,
          paymentDate: p.paymentDate || null,
          invoiceUrl: p.invoiceUrl || null,
          bankSlipUrl: p.bankSlipUrl || null,
          transactionReceiptUrl: p.transactionReceiptUrl || null,
          referralAppliedCents: p.referralAppliedCents || 0,
          // undefined = documento antigo, anterior ao campo; null = avulso.
          subscriptionId: p.subscriptionId === undefined ? undefined : p.subscriptionId || null,
          event: p.event || null,
          receivedAt: tsToIso(p.receivedAt),
        };
      });

      // Asaas projeta 6-12 faturas PENDING futuras logo na criação da
      // assinatura. Sem filtro, o histórico mostra "12 faturas pendentes"
      // e o usuário pensa que vai ser cobrado 12 vezes. Mantém apenas
      // a PENDING/AWAITING mais próxima por dueDate (a do mês corrente)
      // e oculta as projeções futuras. OVERDUE não entra neste filtro:
      // é uma cobrança real em atraso e deve permanecer visível.
      const FUTURE_OPEN = new Set(['PENDING', 'AWAITING_RISK_ANALYSIS', 'AUTHORIZED']);
      // A "mais próxima" tem de ser da assinatura atual: uma PENDING de uma
      // assinatura antiga, com vencimento anterior, tomava o lugar da fatura
      // de verdade e a tela mandava pagar a errada.
      const liveSub = hasLiveSubscription(billing);
      const isCurrent = (p) =>
        p.subscriptionId === undefined ||
        (liveSub ? p.subscriptionId === billing.subscriptionId : p.subscriptionId === null);
      const futurePending = all
        .filter((p) => FUTURE_OPEN.has(p.status) && isCurrent(p))
        .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
      const nearestPending = futurePending[0] || null;
      const visible = all.filter((p) => !FUTURE_OPEN.has(p.status));
      if (nearestPending) visible.push(nearestPending);
      visible.sort((a, b) => {
        const ad = a.paymentDate || a.dueDate || '';
        const bd = b.paymentDate || b.dueDate || '';
        return bd.localeCompare(ad);
      });
      payments = visible.slice(0, 20);
    }

    const monthlyCents = billing.subscriptionBaseValueCents || billing.monthlyPriceCents || 1500;
    const projectedNextCents = Math.max(
      100,
      monthlyCents - Math.min(pendingDiscountCents, monthlyCents - 100)
    );

    const upcoming = buildUpcoming(billing, payments, projectedNextCents, monthlyCents);

    // Para o banner "estilo Amazon" de renovação avulsa: calcula quando
    // o acesso pago expira (lastPaidAt + 30 dias). Front-end mostra o
    // aviso quando faltam ≤ 7 dias e o user é one_shot (sem assinatura
    // recorrente que reativa sozinha).
    // paidUntilMs é a mesma função que decide o acesso em computeAccess —
    // a tela não pode prometer uma data diferente da que o gate honra.
    // Usa `paidUntil` (janela acumulada) e cai em `lastPaidAt + 30d` para as
    // contas antigas, que ainda não têm o campo.
    let accessExpiresAt = null;
    let accessExpiresInDays = null;
    const expiresMs = paidUntilMs(billing);
    if (expiresMs) {
      accessExpiresAt = new Date(expiresMs).toISOString();
      accessExpiresInDays = Math.ceil((expiresMs - Date.now()) / 86400000);
    }

    // Cortesia (Superpoderes): a tela precisa distinguir "liberado pelo
    // admin" de "pagou" — senão mostra próxima cobrança a quem não paga.
    const court = courtesyState(billing);
    const legacyGrant = isLegacyGrant(billing);
    const courtesy =
      court || legacyGrant
        ? {
            active: true,
            permanent: legacyGrant || court.permanent,
            until: court && court.untilMs ? new Date(court.untilMs).toISOString() : null,
            daysLeft:
              court && court.untilMs ? Math.ceil((court.untilMs - Date.now()) / 86400000) : null,
          }
        : null;

    return res.json({
      access: computeAccess(billing),
      courtesy,
      paymentMode: billing.paymentMode || (billing.subscriptionId ? 'subscription' : null),
      accessExpiresAt,
      accessExpiresInDays,
      referralCode: billing.referralCode || null,
      referredByCode: billing.referredByCode || null,
      referredByUserId: billing.referredByUserId || null,
      // Já é o desconto que vale agora (permanente ou cupom, o maior).
      recurringDiscountPercent: cupons.percentualVigente(billing),
      promo: cupons.resumo(billing),
      conviteDescontoPercent: billing.conviteDescontoPercent || 0,
      monthlyPriceCents: billing.monthlyPriceCents || 1500,
      subscriptionBaseValueCents: monthlyCents,
      subscriptionStatus: billing.subscriptionStatus || null,
      subscriptionId: billing.subscriptionId || null,
      customerId: billing.customerId || null,
      lastPaymentStatus: billing.lastPaymentStatus || null,
      lastPaidAt: tsToIso(billing.lastPaidAt),
      trialEndsAt: tsToIso(billing.trialEndsAt),
      paymentMethod: billing.paymentMethod || null,
      cardBrand: billing.cardBrand || null,
      cardLast4: billing.cardLast4 || null,
      cardHolderName: billing.cardHolderName || null,
      nextDueDate: billing.nextDueDate || null,
      dunningRetryCount: billing.dunningRetryCount || 0,
      lastFailureReason: billing.lastFailureReason || null,
      cancelledAt: tsToIso(billing.cancelledAt),
      arrependimento: arrep,
      customer: {
        name: billing.customerName || null,
        email: billing.customerEmail || null,
        cpfCnpj: billing.cpfCnpj || null,
        phone: billing.customerPhone || null,
        postalCode: billing.customerPostalCode || null,
        address: billing.customerAddress || null,
        addressNumber: billing.customerAddressNumber || null,
        complement: billing.customerComplement || null,
        province: billing.customerProvince || null,
        city: billing.customerCity || null,
        state: billing.customerState || null,
      },
      upcomingCharges: upcoming,
      activeReferrals,
      totalReferrals,
      funnel,
      pendingDiscountCents,
      totalReferralEarningsCents,
      projectedNextBillCents: projectedNextCents,
      referrals,
      credits,
      payments,
    });
  },
});
