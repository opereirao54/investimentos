'use strict';

// Direito de arrependimento (Código de Defesa do Consumidor, art. 49).
//
// Os Termos prometem: "você pode desistir da contratação em até 7 dias a
// partir do primeiro pagamento e receber de volta o valor integral. O estorno
// é feito pelo mesmo meio de pagamento." Até aqui isso era um pedido manual.
// Este módulo faz o pedido pelo app: diz se ainda dá (e até quando), para a
// assinatura, devolve cada pagamento na Asaas e revoga a janela comprada.
//
// Três decisões que valem por qualquer mudança:
//
//  1. O prazo conta do PRIMEIRO pagamento da conta e vai até o fim do 7º dia
//     seguinte, no horário de Brasília (pagou dia 14, pode pedir até o dia 21
//     às 23:59). Quem pediu dentro do prazo e o estorno falhou pode tentar de
//     novo depois dele: o pedido foi feito a tempo.
//  2. "Valor integral" é tudo o que a conta pagou e ainda está pago, não só a
//     primeira cobrança (quem antecipou a renovação no dia 3 pagou duas).
//  3. A janela comprada é REVOGADA (paidUntil volta para agora). Sem isso, o
//     dinheiro voltava e o acesso não: um aviso posterior da Asaas (a fatura
//     projetada apagada, por exemplo) trocava o status do último pagamento e
//     a janela paga liberava a conta de novo; e quem assinasse outra vez
//     somava os dias devolvidos ao ciclo novo.
//
// O que acontece depois do estorno (anular o crédito Applicash do indicador,
// devolver o crédito que o próprio usuário tinha usado na fatura) roda aqui,
// na hora do pedido, e de novo no webhook PAYMENT_REFUNDED; as duas operações
// são idempotentes.

const { toMillis, paidUntilMs, TRIAL_DAYS } = require('./access');
const { reverseReferralCredit } = require('./credits');
const { releaseAppliedCredits } = require('./billing-sync');

const PRAZO_DIAS = 7;
// Brasília não tem horário de verão desde 2019: UTC−3 o ano todo.
const OFFSET_BRASILIA_MS = 3 * 3600 * 1000;
const PAGOS = new Set(['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH']);
const JA_DEVOLVIDOS = new Set(['REFUNDED', 'REFUND_REQUESTED', 'REFUND_IN_PROGRESS']);
// Um pedido "processando" há mais que isso morreu no meio (função encerrada):
// deixa tentar de novo em vez de travar o direito para sempre.
const TRAVA_MS = 2 * 60 * 1000;
const DESCRICAO = 'Desistência no prazo de 7 dias (CDC art. 49)';
const DIA_MS = 86400 * 1000;
// Cobranças que já seguiram (devolvidas ou a caminho): não entram de novo
// numa segunda tentativa nem na conta do "quanto volta".
const ITEM_RESOLVIDO = new Set(['devolvido', 'em_andamento', 'aguardando_conta']);

/** Fim do prazo: 23:59:59 (Brasília) do 7º dia depois do primeiro pagamento. */
function prazoAteMs(primeiroMs) {
  const local = new Date(primeiroMs - OFFSET_BRASILIA_MS);
  return (
    Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      local.getUTCDate() + PRAZO_DIAS,
      23,
      59,
      59,
      999
    ) + OFFSET_BRASILIA_MS
  );
}

/** 'YYYY-MM-DD' da Asaas lido como meio-dia em Brasília (sem cair de dia). */
function ymdMs(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], 12) + OFFSET_BRASILIA_MS;
}

/**
 * Quando a conta pagou pela primeira vez. `firstPaidAt` é gravado pelo
 * webhook; contas pagas antes do campo usam o pagamento mais antigo do
 * histórico (inclusive um já estornado: ele também foi um pagamento).
 */
function primeiroPagamentoMs(billing, pagamentos) {
  const gravado = billing && toMillis(billing.firstPaidAt);
  if (gravado) return gravado;
  let menor = null;
  for (const p of pagamentos || []) {
    if (!PAGOS.has(p.status) && !JA_DEVOLVIDOS.has(p.status)) continue;
    const ms = ymdMs(p.paymentDate) || toMillis(p.receivedAt);
    if (ms && (menor == null || ms < menor)) menor = ms;
  }
  if (menor != null) return menor;
  return (billing && toMillis(billing.lastPaidAt)) || null;
}

function centavos(v) {
  return Math.round((Number(v) || 0) * 100);
}

/** O que a tela mostra do pedido feito (sem ids da Asaas). */
function resumoPedido(r) {
  if (!r || !r.estado) return null;
  return {
    estado: r.estado,
    valorCents: r.valorCents || 0,
    pedidoEm: r.pedidoEmMs ? new Date(r.pedidoEmMs).toISOString() : null,
    concluidoEm: r.concluidoEmMs ? new Date(r.concluidoEmMs).toISOString() : null,
    negadoEm: r.negadoEmMs ? new Date(r.negadoEmMs).toISOString() : null,
    itens: (r.itens || []).map((i) => ({
      valorCents: i.valorCents || 0,
      meio: i.meio || null,
      estado: i.estado,
      link: i.link || null,
    })),
  };
}

/**
 * Pode pedir agora? Até quando? Quanto volta? É o que a tela mostra — ela
 * não refaz nenhuma destas contas.
 */
function situacao(billing, pagamentos, agora = Date.now()) {
  const r = billing && billing.reembolso;
  const primeiro = primeiroPagamentoMs(billing, pagamentos);
  const ateMs = primeiro ? prazoAteMs(primeiro) : null;
  const jaSeguiram = new Set(
    ((r && r.itens) || []).filter((i) => ITEM_RESOLVIDO.has(i.estado)).map((i) => i.id)
  );
  const pagos = (pagamentos || [])
    .filter((p) => PAGOS.has(p.status) && !jaSeguiram.has(p.id))
    .map((p) => ({ id: p.id, valorCents: centavos(p.value), meio: p.billingType || null }));
  const out = {
    podePedir: false,
    motivo: null,
    avaliacaoAte: null,
    ate: ateMs ? new Date(ateMs).toISOString() : null,
    valorCents: pagos.reduce((s, p) => s + p.valorCents, 0),
    pedido: resumoPedido(r),
    pagamentos: pagos,
  };
  // Quem desiste durante a avaliação grátis volta para ela (ver pedir()).
  const fimTrial = fimAvaliacaoMs(billing);
  if (fimTrial && fimTrial > agora) out.avaliacaoAte = new Date(fimTrial).toISOString();
  if (r && r.estado === 'feito') return Object.assign(out, { motivo: 'ja_pedido' });
  if (r && r.estado === 'processando' && agora - (r.tentativaEmMs || 0) < TRAVA_MS) {
    return Object.assign(out, { motivo: 'em_andamento' });
  }
  if (!primeiro) return Object.assign(out, { motivo: 'sem_pagamento' });
  const pedidoATempo = !!(r && r.pedidoEmMs && r.pedidoEmMs <= ateMs);
  if (agora > ateMs && !pedidoATempo) return Object.assign(out, { motivo: 'fora_do_prazo' });
  if (!pagos.length) return Object.assign(out, { motivo: 'sem_pagamento' });
  out.podePedir = true;
  return out;
}

/** Versão para a resposta da API: sem os ids das cobranças. */
function paraTela(sit) {
  const s = Object.assign({}, sit);
  // A tela explica como o dinheiro volta em cada meio (cartão, Pix, boleto).
  s.meios = Array.from(new Set((sit.pagamentos || []).map((p) => p.meio || 'UNDEFINED')));
  delete s.pagamentos;
  return s;
}

/** Fim da avaliação grátis, mesmo depois de o webhook do avulso apagá-lo. */
function fimAvaliacaoMs(billing) {
  if (!billing) return null;
  const fim = toMillis(billing.trialEndsAt);
  if (fim) return fim;
  const inicio = toMillis(billing.trialStartsAt);
  return inicio ? inicio + TRIAL_DAYS * DIA_MS : null;
}

/** Devolve UMA cobrança. Nunca lança: o resultado diz o que houve. */
async function estornarUm(asaas, p) {
  const item = { id: p.id, valorCents: p.valorCents, meio: p.meio, estado: 'falhou' };
  let remoto = null;
  try {
    remoto = await asaas.getPaymentLink(p.id);
  } catch (_) {
    remoto = null; // segue com o que sabemos; o estorno diz se dá
  }
  if (remoto && remoto.status) {
    if (JA_DEVOLVIDOS.has(remoto.status)) {
      item.estado = remoto.status === 'REFUNDED' ? 'devolvido' : 'em_andamento';
      return item;
    }
    if (!PAGOS.has(remoto.status)) {
      item.estado = 'sem_cobranca';
      return item;
    }
  }
  const meio = (remoto && remoto.billingType) || p.meio || null;
  item.meio = meio;
  const viaBoleto = async () => {
    const r = await asaas.refundBankSlip(p.id);
    item.estado = 'aguardando_conta';
    item.link = (r && (r.requestUrl || r.link || r.url)) || null;
    item.meio = 'BOLETO';
    return item;
  };
  try {
    if (meio === 'BOLETO') return await viaBoleto();
    const r = await asaas.refundPayment(p.id, DESCRICAO);
    item.estado = r && r.status === 'REFUNDED' ? 'devolvido' : 'em_andamento';
    return item;
  } catch (e) {
    // Cobrança "a escolher" (UNDEFINED) paga no boleto: o estorno comum
    // recusa; o do boleto aceita.
    if (meio !== 'CREDIT_CARD' && meio !== 'PIX' && meio !== 'BOLETO' && e && e.status === 400) {
      try {
        return await viaBoleto();
      } catch (e2) {
        item.erro = 'asaas_' + ((e2 && e2.status) || 'erro');
        return item;
      }
    }
    item.erro = 'asaas_' + ((e && e.status) || 'erro');
    return item;
  }
}

/**
 * O cartão captura no ato e o aviso do Asaas pode ainda não ter chegado: a
 * cobrança paga da assinatura ATUAL entra no pedido mesmo sem documento
 * local. Sem isto ela ficava de fora — a assinatura parava, a cobrança não
 * voltava, e o aviso atrasado ainda abria uma janela paga nova.
 */
async function somarPagasSemAviso(asaas, billing, pagamentos) {
  if (!billing || !billing.subscriptionId || typeof asaas.listPaymentsBySubscription !== 'function')
    return;
  let lista = null;
  try {
    lista = await asaas.listPaymentsBySubscription(billing.subscriptionId);
  } catch (_) {
    return; // segue com o histórico local
  }
  if (!lista || !Array.isArray(lista.data)) return;
  const conhecidos = new Set(pagamentos.map((p) => p.id));
  for (const p of lista.data) {
    if (!p || !p.id || conhecidos.has(p.id) || !PAGOS.has(p.status)) continue;
    pagamentos.push({
      id: p.id,
      status: p.status,
      value: p.value,
      billingType: p.billingType || null,
      paymentDate: p.paymentDate || null,
    });
  }
}

async function lerPagamentos(userRef) {
  const snap = await userRef.collection('payments').orderBy('receivedAt', 'desc').limit(50).get();
  return snap.docs.map((d) => Object.assign({ id: d.id }, d.data()));
}

/**
 * Faz o pedido. Devolve { status, body } para o endpoint responder.
 *
 * Ordem: trava (dois cliques) → para a assinatura (nenhuma cobrança nova) →
 * devolve cada pagamento → revoga a janela. Se nenhum estorno passar, a
 * conta fica como um cancelamento comum (acesso até o fim do que pagou) e o
 * pedido pode ser repetido.
 */
async function pedir({ db, fieldValue, timestamp, asaas, userRef, agora = Date.now() }) {
  const billingRef = userRef.collection('billing').doc('account');
  const snap = await billingRef.get();
  if (!snap.exists) return { status: 400, body: { error: 'billing_not_initialized' } };
  const pagamentos = await lerPagamentos(userRef);
  await somarPagasSemAviso(asaas, snap.data(), pagamentos);
  const sit = situacao(snap.data(), pagamentos, agora);
  if (!sit.podePedir) {
    return { status: 409, body: { error: sit.motivo, arrependimento: paraTela(sit) } };
  }

  const pegou = await db.runTransaction(async (tx) => {
    const s = await tx.get(billingRef);
    const r = (s.data() || {}).reembolso || null;
    if (r && r.estado === 'feito') return false;
    if (r && r.estado === 'processando' && agora - (r.tentativaEmMs || 0) < TRAVA_MS) return false;
    tx.set(
      billingRef,
      {
        reembolso: {
          estado: 'processando',
          pedidoEmMs: (r && r.pedidoEmMs) || agora,
          tentativaEmMs: agora,
        },
      },
      { merge: true }
    );
    return true;
  });
  if (!pegou) return { status: 409, body: { error: 'em_andamento' } };

  const billing = (await billingRef.get()).data();
  const pedidoEmMs = billing.reembolso.pedidoEmMs;
  const update = { updatedAt: fieldValue.serverTimestamp() };

  // 1. Nenhuma cobrança nova: para a assinatura antes de devolver.
  if (billing.subscriptionId && billing.subscriptionStatus !== 'INACTIVE') {
    try {
      await asaas.cancelSubscription(billing.subscriptionId);
    } catch (e) {
      if (!e || e.status !== 404) {
        await billingRef.set(
          {
            reembolso: { estado: 'falhou', pedidoEmMs, tentativaEmMs: agora, erro: 'cancelamento' },
            updatedAt: fieldValue.serverTimestamp(),
          },
          { merge: true }
        );
        const depois = situacao((await billingRef.get()).data(), pagamentos, agora);
        return {
          status: 502,
          body: { error: 'cancelamento_falhou', arrependimento: paraTela(depois) },
        };
      }
    }
    update.subscriptionStatus = 'INACTIVE';
    update.cancelledAt = fieldValue.serverTimestamp();
  }

  // 2. Devolve cada pagamento, um de cada vez. Numa segunda tentativa (o
  //    pedido anterior ficou parcial), os que já seguiram continuam na lista.
  const anteriores = ((billing.reembolso && billing.reembolso.itens) || []).filter((i) =>
    ITEM_RESOLVIDO.has(i.estado)
  );
  const novos = [];
  for (const p of sit.pagamentos) novos.push(await estornarUm(asaas, p));
  const itens = anteriores.concat(novos);
  const passaram = itens.filter((i) => ITEM_RESOLVIDO.has(i.estado));
  const falharam = itens.filter((i) => i.estado === 'falhou');

  if (!novos.some((i) => ITEM_RESOLVIDO.has(i.estado)) && !anteriores.length) {
    update.reembolso = {
      estado: 'falhou',
      pedidoEmMs,
      tentativaEmMs: agora,
      itens,
      erro: 'estorno',
    };
    await billingRef.set(update, { merge: true });
    const depois = situacao((await billingRef.get()).data(), pagamentos, agora);
    return { status: 502, body: { error: 'estorno_falhou', arrependimento: paraTela(depois) } };
  }

  // 3. O dinheiro está voltando: a janela comprada deixa de existir. Só
  //    encolhe (numa segunda tentativa ela já foi revogada antes).
  const janelaAtual = paidUntilMs(billing);
  const anterior = billing.reembolso || {};
  update.reembolso = {
    estado: falharam.length ? 'parcial' : 'feito',
    pedidoEmMs,
    tentativaEmMs: agora,
    concluidoEmMs: agora,
    valorCents: passaram.reduce((s, i) => s + (i.valorCents || 0), 0),
    janelaAteAntesMs:
      anterior.janelaAteAntesMs != null ? anterior.janelaAteAntesMs : janelaAtual || null,
    // A assinatura que foi parada: uma assinatura NOVA depois do pedido é
    // outra contratação (o acesso dela não tem nada a ver com esta).
    assinaturaId:
      anterior.assinaturaId !== undefined ? anterior.assinaturaId : billing.subscriptionId || null,
    itens,
  };
  if (!janelaAtual || janelaAtual > agora) update.paidUntil = timestamp.fromMillis(agora);
  update.lastPaymentStatus = 'REFUND_REQUESTED';
  // Quem pagou o avulso durante a avaliação grátis tinha o resto dela
  // somado à janela (e o webhook apaga trialEndsAt). Devolver o dinheiro não
  // pode levar junto os dias grátis: eles voltam a ser avaliação.
  const fimTrial = fimAvaliacaoMs(billing);
  if (fimTrial && fimTrial > agora) update.trialEndsAt = timestamp.fromMillis(fimTrial);
  await billingRef.set(update, { merge: true });

  // 4. O dinheiro voltou: o crédito Applicash que ele gerou para quem indicou
  //    cai agora, e o crédito que o próprio usuário tinha usado nessas faturas
  //    volta ao saldo dele. O webhook PAYMENT_REFUNDED faz o mesmo quando
  //    chega (as duas operações são idempotentes); fazer aqui não deixa o
  //    indicador com desconto de um pagamento que já voltou enquanto o aviso
  //    do Asaas não chega (no Pix, o estorno fica dias "em andamento").
  for (const i of novos) {
    if (!ITEM_RESOLVIDO.has(i.estado)) continue;
    try {
      if (billing.referredByUserId) await reverseReferralCredit(billing.referredByUserId, i.id);
      await releaseAppliedCredits(billingRef, i.id);
    } catch (e) {
      console.error('[arrependimento] ajuste de crédito falhou', e && e.message);
    }
  }

  const depois = situacao((await billingRef.get()).data(), pagamentos, agora);
  return { status: 200, body: { ok: true, arrependimento: paraTela(depois) } };
}

module.exports = {
  PRAZO_DIAS,
  DESCRICAO,
  prazoAteMs,
  primeiroPagamentoMs,
  situacao,
  paraTela,
  estornarUm,
  lerPagamentos,
  pedir,
  fimAvaliacaoMs,
};
