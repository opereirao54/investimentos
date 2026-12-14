'use strict';

/**
 * Desistência nos 7 dias (Código de Defesa do Consumidor, art. 49).
 *
 * A promessa dos Termos: "você pode desistir da contratação em até 7 dias a
 * partir do primeiro pagamento e receber de volta o valor integral. O estorno
 * é feito pelo mesmo meio de pagamento." O botão faz isso pelo app
 * (api/_lib/arrependimento.js, op "arrependimento" em /api/billing/cancel).
 *
 * O que cada teste confere, além do caso: o dinheiro volta (o Asaas
 * concorda), a assinatura para (nada novo é cobrado), o acesso pago acaba e
 * não volta por um aviso atrasado, e ninguém perde o que é seu — nem os dias
 * grátis da avaliação, nem o direito de tentar de novo quando o Asaas falha.
 */

const { test, after } = require('node:test');
const assert = require('node:assert');

const S = require('./_simulador-pagamentos.js');
const A = require('../api/_lib/arrependimento.js');

after(() => S.restaurarRelogio());

const DIA = S.DIA;
// Segunda, 4/1/2027, meio-dia em Brasília.
const INICIO = Date.UTC(2027, 0, 4, 15);

function mundo() {
  return S.criarMundoPagamentos({ agora: INICIO });
}

/** Conta que já passou da avaliação e assinou no cartão (captura na hora). */
async function assinanteCartao(m, uid, opts = {}) {
  await S.criarConta(m, uid, opts.cupom ? { cupom: opts.cupom } : {});
  S.avancarDias(opts.dias != null ? opts.dias : 8);
  await S.assinar(m, uid, { cartao: true, modo: opts.modo });
  const cob = S.cobrancas(uid).find((p) => p.status === 'CONFIRMED');
  await S.pagar(uid, cob);
  return cob;
}

function semLogs(fn) {
  return async () => {
    const orig = { log: console.log, warn: console.warn, error: console.error };
    console.log = console.warn = console.error = () => {};
    try {
      await fn();
    } finally {
      Object.assign(console, orig);
    }
  };
}

test('o prazo vai até 23h59 (Brasília) do 7º dia depois do primeiro pagamento', () => {
  // Pagou às 23h30 de 4/1 em Brasília (02h30 UTC de 5/1).
  const pagou = Date.UTC(2027, 0, 5, 2, 30);
  assert.equal(new Date(A.prazoAteMs(pagou)).toISOString(), '2027-01-12T02:59:59.999Z');
  // Pagou às 0h10 de 5/1 em Brasília: o prazo anda um dia.
  const pagou2 = Date.UTC(2027, 0, 5, 3, 10);
  assert.equal(new Date(A.prazoAteMs(pagou2)).toISOString(), '2027-01-13T02:59:59.999Z');
});

test(
  'recorrente no cartão: desiste no 3º dia, recebe tudo, a assinatura para e o acesso cai',
  semLogs(async () => {
    const m = mundo();
    const cob = await assinanteCartao(m, 'ana');
    let me = await S.verMinhaConta('ana');
    assert.equal(me.arrependimento.podePedir, true);
    assert.equal(me.arrependimento.valorCents, 1500);
    assert.deepEqual(me.arrependimento.meios, ['CREDIT_CARD']);
    assert.equal(me.arrependimento.pagamentos, undefined, 'a tela não recebe ids do Asaas');

    S.avancarDias(3);
    const r = await S.desistir('ana');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(cob.status, 'REFUNDED', 'o dinheiro voltou no Asaas');
    const sub = S.asaasState.subscriptions.get(S.billing('ana').subscriptionId);
    assert.equal(sub.status, 'INACTIVE', 'nada novo é cobrado');
    assert.equal(S.acesso('ana').status, 'blocked');
    assert.equal(S.acesso('ana').reason, 'refunded');
    assert.equal(S.problemas(m), '');

    // O Asaas avisa depois: as faturas projetadas apagadas e o estorno.
    for (const p of S.cobrancas('ana').filter((x) => x.status === 'DELETED')) {
      await S.evento('PAYMENT_DELETED', { payment: Object.assign({}, p) }, 'del:' + p.id);
      assert.notEqual(S.acesso('ana').status, 'active', 'fatura apagada não devolve o acesso');
    }
    await S.estornar('ana', cob);
    assert.equal(S.acesso('ana').status, 'blocked');
    assert.equal(S.problemas(m), '');

    me = await S.verMinhaConta('ana');
    assert.equal(me.arrependimento.podePedir, false);
    assert.equal(me.arrependimento.motivo, 'ja_pedido');
    assert.equal(me.arrependimento.pedido.estado, 'feito');
    assert.equal(me.arrependimento.pedido.valorCents, 1500);
    assert.equal(me.arrependimento.pedido.itens[0].estado, 'devolvido');
  })
);

test(
  'no último minuto do 7º dia ainda dá; um segundo depois, não — e nada muda',
  semLogs(async () => {
    const m = mundo();
    const cob = await assinanteCartao(m, 'bia');
    const ate = Date.parse((await S.verMinhaConta('bia')).arrependimento.ate);

    const salvo = S.store.now;
    S.store.now = ate + 1000;
    const r = await S.desistir('bia');
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'fora_do_prazo');
    assert.equal(cob.status, 'RECEIVED', 'nada foi estornado');
    assert.equal(S.billing('bia').subscriptionStatus, 'ACTIVE', 'a assinatura segue');
    assert.equal(S.acesso('bia').status, 'active');

    S.store.now = ate - 60 * 1000;
    const r2 = await S.desistir('bia');
    assert.equal(r2.status, 200, 'às 23h59 do 7º dia ainda dá');
    assert.equal(cob.status, 'REFUNDED');
    S.store.now = Math.max(S.store.now, salvo);
    assert.equal(S.problemas(m), '');
  })
);

test(
  'avulso no Pix durante a avaliação: devolve e a pessoa volta para os dias grátis',
  semLogs(async () => {
    const m = mundo();
    await S.criarConta(m, 'caio');
    S.avancarDias(2);
    const r0 = await S.assinar(m, 'caio', { modo: 'avulso' });
    const cob = await S.pagar('caio', r0.body.paymentId, { meio: 'PIX' });
    assert.equal(S.acessoAteDia(m, 'caio'), 37, 'trial restante + 30 dias');

    S.avancarDias(1);
    const me0 = await S.verMinhaConta('caio');
    assert.ok(me0.arrependimento.avaliacaoAte, 'a tela avisa que a avaliação continua');
    const r = await S.desistir('caio');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(cob.status, 'REFUND_IN_PROGRESS', 'Pix: o banco processa');
    assert.equal(r.body.arrependimento.pedido.itens[0].estado, 'em_andamento');
    assert.equal(S.acesso('caio').status, 'trial', 'os dias grátis eram dele');
    assert.equal(S.acesso('caio').trialDaysLeft, 4);
    assert.equal(S.problemas(m), '');

    await S.estornar('caio', cob);
    assert.equal(S.acesso('caio').status, 'trial');
    S.avancarDias(5); // dia 8: acabou a avaliação, e não há janela paga
    assert.equal(S.acesso('caio').status, 'blocked');
    assert.equal(S.problemas(m), '');
  })
);

test(
  'boleto: link para informar a conta; o banco recusa e dá para pedir de novo depois do prazo',
  semLogs(async () => {
    const m = mundo();
    await S.criarConta(m, 'duda');
    S.avancarDias(8);
    const r0 = await S.assinar(m, 'duda', { modo: 'avulso' });
    const cob = await S.pagar('duda', r0.body.paymentId, { meio: 'BOLETO' });

    S.avancarDias(1);
    const r = await S.desistir('duda');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const item = r.body.arrependimento.pedido.itens[0];
    assert.equal(item.estado, 'aguardando_conta');
    assert.match(item.link, /^https:\/\//);
    assert.equal(cob.status, 'REFUND_REQUESTED');
    assert.notEqual(S.acesso('duda').status, 'active');

    // O banco recusa a conta informada: a cobrança volta a "paga".
    cob.__negados = 1;
    cob.status = 'RECEIVED';
    await S.evento('PAYMENT_REFUND_DENIED', { payment: Object.assign({}, cob) }, 'neg:' + cob.id);
    assert.equal(S.billing('duda').reembolso.estado, 'parcial');
    assert.notEqual(S.acesso('duda').status, 'active', 'recusa não devolve o acesso');
    assert.equal(S.problemas(m), '');

    S.avancarDias(10); // bem depois dos 7 dias: o pedido foi feito a tempo
    let me = await S.verMinhaConta('duda');
    assert.equal(me.arrependimento.podePedir, true);
    assert.equal(me.arrependimento.pedido.itens[0].estado, 'negado');
    const r2 = await S.desistir('duda');
    assert.equal(r2.status, 200, JSON.stringify(r2.body));
    assert.equal(r2.body.arrependimento.pedido.itens[0].estado, 'aguardando_conta');
    assert.equal(S.problemas(m), '');

    await S.estornar('duda', cob);
    me = await S.verMinhaConta('duda');
    assert.equal(me.arrependimento.pedido.itens[0].estado, 'devolvido');
    assert.equal(S.problemas(m), '');
  })
);

test(
  'Asaas recusa o estorno: nada é devolvido, o acesso pago continua, e dá para tentar depois do prazo',
  semLogs(async () => {
    const m = mundo();
    const cob = await assinanteCartao(m, 'eva');
    S.asaasState.failRefund = true;
    const r = await S.desistir('eva');
    assert.equal(r.status, 502);
    assert.equal(r.body.error, 'estorno_falhou');
    assert.equal(cob.status, 'RECEIVED', 'o dinheiro não saiu');
    assert.equal(S.billing('eva').reembolso.estado, 'falhou');
    assert.equal(S.acesso('eva').status, 'active', 'sem devolução, o mês pago continua');
    assert.equal(S.problemas(m), '');

    S.avancarDias(10);
    S.asaasState.failRefund = false;
    const me = await S.verMinhaConta('eva');
    assert.equal(me.arrependimento.podePedir, true, 'pediu a tempo: pode repetir');
    const r2 = await S.desistir('eva');
    assert.equal(r2.status, 200, JSON.stringify(r2.body));
    assert.equal(cob.status, 'REFUNDED');
    assert.equal(S.acesso('eva').status, 'blocked');
    assert.equal(S.problemas(m), '');
  })
);

test(
  'a assinatura não para no Asaas: nada é estornado e o pedido pode ser repetido',
  semLogs(async () => {
    const m = mundo();
    const cob = await assinanteCartao(m, 'fabi');
    // O mock do Asaas é o módulo que os handlers carregam: troca a função só
    // durante este pedido.
    const asaas = require.cache[require.resolve('../api/_lib/asaas')].exports;
    const cancelar = asaas.cancelSubscription;
    asaas.cancelSubscription = async () => {
      const e = new Error('asaas_error_500');
      e.status = 500;
      throw e;
    };
    try {
      const r = await S.desistir('fabi');
      assert.equal(r.status, 502);
      assert.equal(r.body.error, 'cancelamento_falhou');
    } finally {
      asaas.cancelSubscription = cancelar;
    }
    assert.equal(cob.status, 'RECEIVED', 'não devolve sem parar a assinatura');
    assert.equal(S.billing('fabi').subscriptionStatus, 'ACTIVE');
    assert.equal(S.acesso('fabi').status, 'active');
    const r2 = await S.desistir('fabi');
    assert.equal(r2.status, 200);
    assert.equal(cob.status, 'REFUNDED');
    assert.equal(S.problemas(m), '');
  })
);

test(
  'dois toques no botão: um estorno só',
  semLogs(async () => {
    const m = mundo();
    const cob = await assinanteCartao(m, 'gabi');
    const rs = await Promise.all([S.desistir('gabi'), S.desistir('gabi')]);
    const st = rs.map((r) => r.status).sort();
    assert.deepEqual(st, [200, 409]);
    assert.equal(cob.__estornos, 1);
    const r3 = await S.desistir('gabi');
    assert.equal(r3.status, 409);
    assert.equal(r3.body.error, 'ja_pedido');
    assert.equal(cob.__estornos, 1);
    assert.equal(S.problemas(m), '');
  })
);

test(
  'antecipou a renovação: as duas cobranças voltam',
  semLogs(async () => {
    const m = mundo();
    const c1 = await assinanteCartao(m, 'hugo', { modo: 'avulso' });
    S.avancarDias(2);
    await S.assinar(m, 'hugo', { modo: 'avulso', cartao: true });
    const c2 = S.cobrancas('hugo').find((p) => p.status === 'CONFIRMED' && p.id !== c1.id);
    await S.pagar('hugo', c2);
    const me = await S.verMinhaConta('hugo');
    assert.equal(me.arrependimento.valorCents, 3000);

    const r = await S.desistir('hugo');
    assert.equal(r.status, 200);
    assert.equal(c1.status, 'REFUNDED');
    assert.equal(c2.status, 'REFUNDED');
    assert.equal(r.body.arrependimento.pedido.valorCents, 3000);
    assert.equal(S.acesso('hugo').status, 'blocked');
    assert.equal(S.problemas(m), '');
  })
);

test(
  'assinar de novo depois de desistir não ganha os dias devolvidos',
  semLogs(async () => {
    const m = mundo();
    await assinanteCartao(m, 'iara', { modo: 'avulso' }); // dia 8
    assert.equal(S.acessoAteDia(m, 'iara'), 38);
    S.avancarDias(1); // dia 9
    assert.equal((await S.desistir('iara')).status, 200);
    assert.equal(S.acessoAteDia(m, 'iara'), 9, 'a janela comprada foi devolvida com o dinheiro');

    S.avancarDias(1); // dia 10
    await S.assinar(m, 'iara', { modo: 'avulso', cartao: true });
    const nova = S.cobrancas('iara').find((p) => p.status === 'CONFIRMED');
    await S.pagar('iara', nova);
    assert.equal(S.acessoAteDia(m, 'iara'), 40, 'dia 10 + 30, não dia 38 + 30');
    assert.equal(S.acesso('iara').status, 'active');
    const me = await S.verMinhaConta('iara');
    assert.equal(me.arrependimento.podePedir, false, 'o direito é do primeiro pagamento');
    assert.equal(S.problemas(m), '');
  })
);

test(
  'aviso de pagamento atrasado do Asaas não devolve o acesso a quem recebeu de volta',
  semLogs(async () => {
    const m = mundo();
    const cob = await assinanteCartao(m, 'joao');
    assert.equal((await S.desistir('joao')).status, 200);
    const ate = S.acessoAteDia(m, 'joao');
    await S.evento(
      'PAYMENT_CONFIRMED',
      { payment: Object.assign({}, cob, { status: 'CONFIRMED' }) },
      'atrasado:' + cob.id
    );
    assert.equal(S.acessoAteDia(m, 'joao'), ate, 'a janela não reabre');
    assert.notEqual(S.acesso('joao').status, 'active');
    assert.equal(S.problemas(m), '');
  })
);

test(
  'cartão capturado antes do aviso do Asaas: entra no pedido mesmo assim',
  semLogs(async () => {
    const m = mundo();
    await S.criarConta(m, 'kika');
    S.avancarDias(8);
    await S.assinar(m, 'kika', { cartao: true });
    const cob = S.cobrancas('kika').find((p) => p.status === 'CONFIRMED');
    // O aviso do pagamento ainda não chegou; ela desiste já.
    const r = await S.desistir('kika');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(cob.status, 'REFUNDED');
    // O aviso chega atrasado, com a cobrança ainda "paga" no corpo.
    await S.evento(
      'PAYMENT_CONFIRMED',
      { payment: Object.assign({}, cob, { status: 'CONFIRMED' }) },
      'tarde:' + cob.id
    );
    assert.notEqual(S.acesso('kika').status, 'active');
    assert.equal(S.problemas(m), '');
  })
);

test(
  'Applicash: o indicado desiste e o crédito do indicador cai na hora',
  semLogs(async () => {
    const m = mundo();
    await S.criarConta(m, 'lia');
    const cupom = S.billing('lia').referralCode;
    const cob = await assinanteCartao(m, 'mel', { cupom });
    const pares = [['lia', 'mel']];
    assert.equal(Math.round(cob.value * 100), 1350, 'o indicado pagou 10% menos');
    const vivos = () => S.creditos('lia').filter((c) => !c.voidedAt).length;
    assert.equal(vivos(), 1, 'a indicadora ganhou crédito');

    const r = await S.desistir('mel');
    assert.equal(r.status, 200);
    assert.equal(r.body.arrependimento.pedido.valorCents, 1350, 'volta o que pagou, não a tabela');
    assert.equal(vivos(), 0, 'o crédito cai no pedido, sem esperar o aviso do Asaas');
    assert.equal(S.problemas(m, { paresApplicash: pares }), '');
    await S.estornar('mel', cob);
    assert.equal(vivos(), 0, 'o aviso do Asaas depois não anula duas vezes');
    assert.equal(S.problemas(m, { paresApplicash: pares }), '');
  })
);

test(
  'sem pagamento (só na avaliação): não há o que devolver',
  semLogs(async () => {
    const m = mundo();
    await S.criarConta(m, 'nina');
    const me = await S.verMinhaConta('nina');
    assert.equal(me.arrependimento.podePedir, false);
    assert.equal(me.arrependimento.motivo, 'sem_pagamento');
    const r = await S.desistir('nina');
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'sem_pagamento');
    assert.equal(S.acesso('nina').status, 'trial', 'nada mudou');
    assert.equal(S.problemas(m), '');
  })
);

test(
  'conta paga antes do campo firstPaidAt: o prazo sai do pagamento mais antigo do histórico',
  semLogs(async () => {
    const m = mundo();
    await assinanteCartao(m, 'otto');
    delete S.billing('otto').firstPaidAt;
    S.avancarDias(6);
    assert.equal((await S.verMinhaConta('otto')).arrependimento.podePedir, true);
    S.avancarDias(2);
    const me = await S.verMinhaConta('otto');
    assert.equal(me.arrependimento.podePedir, false);
    assert.equal(me.arrependimento.motivo, 'fora_do_prazo');
  })
);
