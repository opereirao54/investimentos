'use strict';

/**
 * Ciclo de cobrança: quando o dinheiro sai e até quando o acesso vale.
 *
 * A pergunta que originou estes testes: *"se eu pagar a fatura antes do
 * vencimento, só para antecipar, o sistema começa a contar um ciclo novo
 * daquele dia e eu perco os dias que ainda tinha?"*
 *
 * Perdia. E não era só na antecipação — era a mesma regra errada em três
 * lugares: quem assinava no meio do trial, quem renovava o avulso cedo, e
 * quem pagava boleto no dia do vencimento. Todos perdiam tempo que já era
 * deles. A regra correta é CRÉDITO DE TEMPO: pagar cedo SOMA um ciclo ao
 * que resta, nunca reinicia a contagem.
 */

const { test } = require('node:test');
const assert = require('node:assert');

const S = require('./_simulador-pagamentos.js');

test('antecipar a renovação avulsa SOMA o ciclo — não queima os dias restantes', async () => {
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'ana');

  // Dia 0: paga o avulso. Ainda tem 7 dias de trial em pé, então a janela
  // comprada vai até dia 37 (7 de avaliação + 30 pagos).
  let r = await S.assinar(m, 'ana', { modo: 'avulso' });
  await S.pagar('ana', r.body.paymentId);
  const apos1 = S.acessoAteDia(m, 'ana');
  assert.equal(apos1, 37, 'primeiro pagamento: trial restante + 30 dias');
  assert.equal(S.problemas(m), '');

  // Dia 20: antecipa a renovação, com 17 dias ainda por usar.
  S.avancarDias(20);
  r = await S.assinar(m, 'ana', { modo: 'avulso' });
  await S.pagar('ana', r.body.paymentId);

  const apos2 = S.acessoAteDia(m, 'ana');
  assert.equal(
    apos2,
    67,
    'antecipar no dia 20 tem de somar 30 aos 37 que já tinha, não recomeçar em 20+30=50'
  );
  assert.equal(S.problemas(m), '');

  // O que o usuário sente: continua dentro no dia 60, sai no dia 68.
  S.avancarDias(40); // dia 60
  assert.equal(S.acesso('ana').status, 'active', 'dia 60 ainda dentro do que pagou');
  S.avancarDias(8); // dia 68
  assert.equal(S.acesso('ana').status, 'blocked', 'dia 68 já passou dos dois ciclos');
});

test('assinar no meio do trial não antecipa a cobrança — os dias grátis são honrados', async () => {
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'bia');
  const fimTrial = S.billing('bia').trialEndsAt.toMillis();

  // Dia 3 de 7: decide assinar cedo.
  S.avancarDias(3);
  await S.assinar(m, 'bia');

  const sub = Array.from(S.asaasState.subscriptions.values())[0];
  const vence = Date.parse(sub.nextDueDate + 'T23:59:59Z');
  assert.ok(
    vence >= fimTrial - S.DIA,
    'a 1ª cobrança (' + sub.nextDueDate + ') não pode cair antes do fim do trial'
  );
  assert.equal(S.problemas(m), '');
});

test('CONFIRMED + RECEIVED da MESMA cobrança estendem o acesso uma vez só', async () => {
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'caio');
  const r = await S.assinar(m, 'caio', { modo: 'avulso' });

  // O Asaas emite os dois eventos para a mesma cobrança. São eventos
  // distintos, então o guard de webhookEvents não os deduplica — a
  // idempotência tem de ser por payment.id.
  await S.pagar('caio', r.body.paymentId, { duplo: true });

  assert.equal(S.acessoAteDia(m, 'caio'), 37, 'um pagamento = um ciclo, mesmo com dois eventos');
  assert.equal(S.problemas(m), '');
});

test('fatura SEGUINTE vencida não revoga o mês que já foi pago', async () => {
  // Boleto e PIX compensam em 1-3 dias úteis. Quem paga no dia do vencimento
  // recebe um PAYMENT_OVERDUE antes da compensação chegar — e era bloqueado
  // na hora, tendo pago.
  const m = S.criarMundoPagamentos({ cartaoCapturaNaHora: false });
  await S.criarConta(m, 'dora');
  await S.assinar(m, 'dora');
  await S.pagar('dora', S.faturaEmAberto('dora'));
  assert.equal(S.acesso('dora').status, 'active');

  await S.vencer('dora');
  assert.equal(
    S.acesso('dora').status,
    'active',
    'com a janela paga em pé, um vencimento da PRÓXIMA fatura não pode cortar o acesso'
  );
  assert.equal(S.problemas(m), '');

  // Passada a janela comprada, aí sim bloqueia.
  S.avancarDias(40);
  assert.equal(S.acesso('dora').status, 'blocked', 'acabado o ciclo pago, o vencido bloqueia');
});

test('estorno bloqueia na hora — a janela paga não protege quem recebeu o dinheiro de volta', async () => {
  const m = S.criarMundoPagamentos({ cartaoCapturaNaHora: false });
  await S.criarConta(m, 'edu');
  await S.assinar(m, 'edu');
  const fatura = S.faturaEmAberto('edu');
  await S.pagar('edu', fatura);
  assert.equal(S.acesso('edu').status, 'active');

  await S.estornar('edu', fatura);
  // Ainda dentro dos 7 dias grátis: a avaliação nunca dependeu de pagamento,
  // então volta a ser avaliação (não ganha nem perde nada).
  assert.equal(S.acesso('edu').status, 'trial', 'o estorno não leva os dias grátis');

  S.avancarDias(8); // acabou a avaliação; a janela paga (trial + 30) segue "viva"
  assert.equal(
    S.acesso('edu').status,
    'blocked',
    'estorno devolve o dinheiro: o acesso tem de cair mesmo dentro da janela'
  );
  assert.equal(S.acesso('edu').reason, 'refunded');
});

// Estorno feito À MÃO no painel da Asaas (o suporte devolvendo o dinheiro),
// não pelo botão Desistir do app. O webhook para a assinatura, a Asaas apaga
// as faturas projetadas e avisa cada uma com PAYMENT_DELETED. Esse aviso
// trocava o "último status" de REFUNDED para DELETED, e a janela paga,
// intacta, devolvia o acesso a quem já tinha o dinheiro de volta.
test('estorno feito à mão no painel: o acesso cai e não volta com o aviso das faturas apagadas', async () => {
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'gil');
  S.avancarDias(8); // passou da avaliação grátis
  await S.assinar(m, 'gil', { cartao: true });
  const paga = S.cobrancas('gil').find((p) => p.status === 'CONFIRMED');
  await S.pagar('gil', paga);
  assert.equal(S.acesso('gil').status, 'active');

  S.avancarDias(5);
  await S.estornar('gil', paga);
  assert.equal(S.acesso('gil').status, 'blocked');

  const apagadas = S.cobrancas('gil').filter((p) => p.status === 'DELETED');
  assert.ok(apagadas.length > 0, 'o estorno parou a assinatura e as projetadas sumiram');
  for (const p of apagadas) {
    await S.evento('PAYMENT_DELETED', { payment: Object.assign({}, p) }, 'del:' + p.id);
  }
  assert.equal(
    S.acesso('gil').status,
    'blocked',
    'o aviso das faturas apagadas não pode devolver o acesso de quem recebeu o dinheiro'
  );
  assert.equal(S.acessoAteDia(m, 'gil'), 13, 'os dias que a cobrança comprou saíram da janela');
  assert.equal(S.problemas(m), '');
});

// Cartão captura na hora: a tela pode achar o pagamento (sincronização em
// Minha conta) antes de o aviso da Asaas chegar. A sincronização grava
// lastPaidAt (janela = lastPaidAt + 30); o aviso somava outro ciclo em cima
// dessa mesma janela, e UM pagamento valia 60 dias.
test('pagamento achado pela tela antes do aviso da Asaas vale um ciclo, não dois', async () => {
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'ivo');
  S.avancarDias(8);
  await S.assinar(m, 'ivo', { cartao: true });
  const paga = S.cobrancas('ivo').find((p) => p.status === 'CONFIRMED');
  await S.verMinhaConta('ivo'); // a tela sincroniza antes do aviso
  assert.equal(S.acesso('ivo').status, 'active');
  assert.equal(S.acessoAteDia(m, 'ivo'), 38);

  S.avancarDias(1);
  await S.pagar('ivo', paga); // o aviso chega no dia seguinte
  assert.equal(S.acessoAteDia(m, 'ivo'), 38, 'um pagamento, 30 dias: o aviso não soma de novo');
  assert.equal(S.problemas(m), '');

  // E o estorno à mão depois disso leva o acesso de vez.
  await S.estornar('ivo', paga);
  for (const p of S.cobrancas('ivo').filter((x) => x.status === 'DELETED')) {
    await S.evento('PAYMENT_DELETED', { payment: Object.assign({}, p) }, 'del:' + p.id);
  }
  assert.equal(S.acesso('ivo').status, 'blocked');
  assert.equal(S.problemas(m), '');
});

test('estorno à mão de UMA de duas cobranças pagas tira só os dias dela, uma vez', async () => {
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'hel');
  S.avancarDias(8);
  const r1 = await S.assinar(m, 'hel', { modo: 'avulso' });
  await S.pagar('hel', r1.body.paymentId);
  assert.equal(S.acessoAteDia(m, 'hel'), 38);

  S.avancarDias(7); // dia 15: antecipa (cobrada em dobro, por engano)
  const r2 = await S.assinar(m, 'hel', { modo: 'avulso' });
  const p2 = await S.pagar('hel', r2.body.paymentId);
  assert.equal(S.acessoAteDia(m, 'hel'), 68);

  // Dia 16: o suporte devolve a segunda. Pix: "em andamento" e depois "feito".
  S.avancarDias(1);
  p2.status = 'REFUND_IN_PROGRESS';
  await S.evento('PAYMENT_REFUND_IN_PROGRESS', { payment: Object.assign({}, p2) }, 'rip:' + p2.id);
  await S.estornar('hel', p2);
  assert.equal(
    S.acessoAteDia(m, 'hel'),
    38,
    'sai o ciclo da cobrança devolvida (uma vez só); fica o que a primeira comprou'
  );
  assert.equal(S.problemas(m), '');

  // Dia 17: paga de novo; depois chega, fora de ordem, um "pago" da devolvida.
  S.avancarDias(1);
  const r3 = await S.assinar(m, 'hel', { modo: 'avulso' });
  await S.pagar('hel', r3.body.paymentId);
  assert.equal(S.acessoAteDia(m, 'hel'), 68);
  await S.evento(
    'PAYMENT_CONFIRMED',
    { payment: Object.assign({}, p2, { status: 'CONFIRMED' }) },
    'atrasado:' + p2.id
  );
  assert.equal(S.acessoAteDia(m, 'hel'), 68, 'cobrança devolvida não soma dias de novo');
  assert.equal(S.problemas(m), '');
});

test('cancelar mantém o acesso até o fim do ciclo já pago', async () => {
  const m = S.criarMundoPagamentos({ cartaoCapturaNaHora: false });
  await S.criarConta(m, 'fabi');
  await S.assinar(m, 'fabi');
  await S.pagar('fabi', S.faturaEmAberto('fabi'));

  // Passa do trial primeiro: enquanto ele vive, computeAccess devolve
  // 'trial' de propósito e o teste mediria a avaliação, não o ciclo pago.
  S.avancarDias(10);
  await S.cancelar('fabi');
  assert.equal(
    S.acesso('fabi').status,
    'active',
    'quem cancela no dia 2 não perde os 28 que pagou (CDC + prática SaaS)'
  );

  S.avancarDias(30);
  assert.equal(S.acesso('fabi').status, 'blocked', 'passado o ciclo pago, cancelada é bloqueada');
  assert.equal(S.problemas(m), '');
});

test('contas antigas, sem paidUntil gravado, continuam com acesso', async () => {
  // Migração: quem pagou antes de o campo existir só tem lastPaidAt. Se o
  // fallback sumir, todo assinante antigo é bloqueado no deploy.
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'gil');
  const b = S.billing('gil');
  b.subscriptionStatus = 'ACTIVE';
  b.lastPaymentStatus = 'CONFIRMED';
  b.lastPaidAt = { toMillis: () => S.store.now - 5 * S.DIA, toDate: () => new Date() };
  delete b.paidUntil;
  delete b.trialEndsAt;

  assert.equal(S.acesso('gil').status, 'active', 'conta legada sem paidUntil segue ativa');
  S.avancarDias(40);
  assert.equal(S.acesso('gil', S.store.now).reason, 'paid', 'assinatura ACTIVE continua a valer');
});
