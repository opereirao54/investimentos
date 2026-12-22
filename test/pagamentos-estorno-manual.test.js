'use strict';

// Estorno feito à mão no painel da Asaas (achado em 14/12/2026, já era assim
// antes do botão de desistência). O acesso caía só porque o último pagamento
// ficava REFUNDED, mas a janela paga (paidUntil) continuava inteira: o
// primeiro aviso seguinte da Asaas — uma fatura projetada apagada, uma
// cobrança nova criada — trocava o status, e a janela liberava a conta de
// novo, para quem já tinha recebido o dinheiro de volta.
//
// Agora o webhook PAYMENT_REFUNDED tira da janela o ciclo que voltou
// (paidUntilAfterRefundMs). O botão do app já revogava a janela.

const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./_simulador-pagamentos.js');
const { paidUntilAfterRefundMs, PAID_PERIOD_MS } = require('../api/_lib/access.js');

const DIA = 86400 * 1000;

test.afterEach(() => S.restaurarRelogio());

test('assinatura estornada no painel: um aviso seguinte da Asaas não devolve o acesso', async () => {
  const m = S.criarMundoPagamentos({ cartaoCapturaNaHora: false });
  await S.criarConta(m, 'gil');
  await S.assinar(m, 'gil');
  S.avancarDias(8); // passou a avaliação grátis
  const fatura = S.faturaEmAberto('gil');
  await S.pagar('gil', fatura);
  const proxima = S.cobrancas('gil').find((p) => p.status === 'PENDING' && p.id !== fatura.id);
  assert.ok(proxima, 'a Asaas projeta as próximas faturas');
  assert.equal(S.acesso('gil').status, 'active');

  S.avancarDias(3);
  await S.estornar('gil', fatura);
  assert.equal(S.acesso('gil').status, 'blocked', 'o estorno bloqueia na hora');

  // A assinatura parou: a Asaas apaga a fatura projetada e avisa.
  await S.evento('PAYMENT_DELETED', { payment: Object.assign({}, proxima, { deleted: true }) });
  assert.equal(
    S.acesso('gil').status,
    'blocked',
    'o aviso da fatura apagada trocava o status e a janela paga liberava a conta'
  );
  assert.equal(S.problemas(m), '');
});

test('avulso estornado no painel: uma cobrança nova (ainda não paga) não libera a conta', async () => {
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'iara');
  S.avancarDias(8);
  const r = await S.assinar(m, 'iara', { modo: 'avulso' });
  const paga = await S.pagar('iara', r.body.paymentId);
  assert.equal(S.acesso('iara').status, 'active');

  S.avancarDias(2);
  await S.estornar('iara', paga);
  assert.equal(S.acesso('iara').status, 'blocked');

  // Ela gera outra cobrança e não paga: o aviso de criação trocava o status.
  const r2 = await S.assinar(m, 'iara', { modo: 'avulso' });
  const nova = S.cobrancas('iara').find((p) => p.id === r2.body.paymentId);
  await S.evento('PAYMENT_CREATED', { payment: Object.assign({}, nova) });
  assert.equal(S.acesso('iara').status, 'blocked', 'só volta quando pagar a nova');

  await S.pagar('iara', nova);
  assert.equal(S.acesso('iara').status, 'active', 'pagou a nova: volta, com 30 dias');
  assert.equal(S.acessoAteDia(m, 'iara'), 40);
  assert.equal(S.problemas(m), '');
});

test('renovação antecipada: estornar uma das duas tira um ciclo e o outro continua valendo', async () => {
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'joel');
  S.avancarDias(8);
  let r = await S.assinar(m, 'joel', { modo: 'avulso' });
  await S.pagar('joel', r.body.paymentId);
  S.avancarDias(5);
  r = await S.assinar(m, 'joel', { modo: 'avulso' });
  const segunda = await S.pagar('joel', r.body.paymentId);
  assert.equal(S.acessoAteDia(m, 'joel'), 68, '8 + 30 + 30');

  S.avancarDias(1);
  await S.estornar('joel', segunda);
  assert.equal(S.acessoAteDia(m, 'joel'), 38, 'sai um ciclo, fica o que a primeira comprou');
  assert.equal(
    S.acesso('joel').status,
    'active',
    'os dias que a outra cobrança comprou não podem ser bloqueados pelo estorno desta'
  );
  S.avancarDias(25); // dia 39
  assert.equal(S.acesso('joel').status, 'blocked');
  assert.equal(S.problemas(m), '');
});

test('o mesmo estorno avisado duas vezes tira um ciclo só', async () => {
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'lu');
  S.avancarDias(8);
  let r = await S.assinar(m, 'lu', { modo: 'avulso' });
  await S.pagar('lu', r.body.paymentId);
  r = await S.assinar(m, 'lu', { modo: 'avulso' });
  const segunda = await S.pagar('lu', r.body.paymentId);
  assert.equal(S.acessoAteDia(m, 'lu'), 68);

  await S.estornar('lu', segunda);
  // Mesmo evento com outro id (a Asaas reenvia): não pode tirar mais 30.
  await S.evento('PAYMENT_REFUNDED', { payment: Object.assign({}, segunda) }, 'refund-de-novo');
  assert.equal(S.acessoAteDia(m, 'lu'), 38);
  assert.equal(S.problemas(m), '');
});

test('estorno de avulso pago durante a avaliação devolve o dinheiro, não os dias grátis', async () => {
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'mel');
  S.avancarDias(2);
  const r = await S.assinar(m, 'mel', { modo: 'avulso' });
  const paga = await S.pagar('mel', r.body.paymentId);
  assert.equal(S.acessoAteDia(m, 'mel'), 37);

  await S.estornar('mel', paga);
  assert.equal(S.acesso('mel').status, 'trial', 'os 5 dias grátis que faltavam continuam');
  S.avancarDias(6); // dia 8
  assert.equal(S.acesso('mel').status, 'blocked');
  assert.equal(S.problemas(m), '');
});

test('estorno pedido pelo app não tira a janela de novo quando o aviso da Asaas chega', async () => {
  const m = S.criarMundoPagamentos();
  await S.criarConta(m, 'nina');
  S.avancarDias(8);
  const r = await S.assinar(m, 'nina', { modo: 'avulso' });
  const paga = await S.pagar('nina', r.body.paymentId);
  const d = await S.desistir('nina');
  assert.equal(d.status, 200);
  const depoisDoApp = S.billing('nina').paidUntil.toMillis();
  await S.estornar('nina', paga);
  assert.equal(S.billing('nina').paidUntil.toMillis(), depoisDoApp);
  assert.equal(S.billing('nina').ultimoEstornoNaJanela, undefined);
  assert.equal(S.problemas(m), '');
});

// ─── a regra, sem o mundo em volta ──────────────────────────────────────────

test('paidUntilAfterRefundMs: tira um ciclo, nunca abaixo de agora, e não mexe em mês já usado', () => {
  const agora = Date.UTC(2026, 11, 22);
  const b = (diasRestantes) => ({ paidUntil: agora + diasRestantes * DIA });
  assert.equal(paidUntilAfterRefundMs(b(20), agora - 10 * DIA, agora), agora);
  assert.equal(paidUntilAfterRefundMs(b(50), agora - 10 * DIA, agora), agora + 20 * DIA);
  assert.equal(paidUntilAfterRefundMs(b(50), null, agora), agora + 20 * DIA, 'sem data: tira');
  assert.equal(
    paidUntilAfterRefundMs(b(10), agora - 40 * DIA, agora),
    null,
    'cobrança de um mês já usado: a janela de hoje foi comprada por outra'
  );
  assert.equal(paidUntilAfterRefundMs(b(-3), agora - 5 * DIA, agora), null, 'janela já acabou');
  assert.equal(paidUntilAfterRefundMs({}, agora, agora), null, 'sem janela');
  assert.equal(PAID_PERIOD_MS, 30 * DIA);
});
