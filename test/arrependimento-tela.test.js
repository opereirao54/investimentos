'use strict';

// Tela da desistência nos 7 dias (CDC art. 49) em "Minha assinatura".
//
// Mesma técnica de assinatura-tela.test.js: extrai as funções REAIS de
// web/appliquei-billing.js e roda num vm isolado. O que se confere é o que a
// pessoa lê: a data e o valor vêm do servidor (nada recalculado aqui), o
// jeito de o dinheiro voltar é dito ANTES de confirmar, e cada estado do
// pedido diz o que fazer a seguir.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'web', 'appliquei-billing.js'), 'utf8');

function extract(name, kind) {
  const decl = (kind || 'function') + ' ' + name;
  const start = SRC.indexOf(decl);
  assert.notEqual(start, -1, name + ' não encontrada');
  const open = SRC.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < SRC.length; i++) {
    if (SRC[i] === '{') depth++;
    else if (SRC[i] === '}' && --depth === 0) return SRC.slice(start, i + 1) + ';';
  }
  throw new Error('chaves de ' + name);
}

const FNS = [
  'escapeHtml',
  'fmtBRL',
  'fmtDate',
  'pedidoDeDevolucao',
  'arrepDia',
  'arrepMeioNome',
  'arrepComoVolta',
  'arrepItemTexto',
  'arrepItemSelo',
  'arrepLinkSeguro',
  'renderArrependimentoPedido',
  'renderArrependimentoOferta',
  'arrepErroMsg',
  'arrepLembreteNoCancelar',
  'titleForAccess',
  'subForAccess',
];

function ctx() {
  const c = vm.createContext({ Date, Math, Number, String, isFinite, isNaN, Set });
  vm.runInContext('var lastMe = null; var lastBilling = null;', c);
  FNS.forEach((n) => vm.runInContext(extract(n), c));
  return c;
}
const C = ctx();

// 25/01 às 23h59 em Brasília.
const ATE = '2027-01-26T02:59:59.999Z';

function me(arrep, extra) {
  return Object.assign(
    {
      access: { status: 'active', reason: 'paid' },
      subscriptionId: 'sub_1',
      subscriptionStatus: 'ACTIVE',
      accessExpiresAt: '2027-02-17T15:00:00.000Z',
      arrependimento: Object.assign(
        {
          podePedir: true,
          motivo: null,
          ate: ATE,
          valorCents: 1500,
          avaliacaoAte: null,
          pedido: null,
          meios: ['CREDIT_CARD'],
        },
        arrep
      ),
    },
    extra
  );
}

test('oferta: data e valor do servidor, com o direito nomeado', () => {
  const html = C.renderArrependimentoOferta(me());
  assert.match(html, /Pode desistir até 25\/01 e receber R\$\s15,00 de volta/);
  assert.match(html, /Código de Defesa do Consumidor, art\. 49/);
  assert.match(html, /data-act="arrependimento"/);
});

test('a data é a de Brasília, não a do aparelho', () => {
  // 02h59 UTC do dia 26 ainda é dia 25 em Brasília.
  assert.equal(C.arrepDia(ATE), '25/01');
});

test('sem direito (fora do prazo, sem pagamento, já pedido): a oferta some', () => {
  assert.equal(C.renderArrependimentoOferta(me({ podePedir: false, motivo: 'fora_do_prazo' })), '');
  assert.equal(C.renderArrependimentoOferta(me({ podePedir: false, motivo: 'sem_pagamento' })), '');
  assert.equal(C.renderArrependimentoOferta({ access: {}, arrependimento: null }), '');
  const comPedido = me({ pedido: { estado: 'parcial', itens: [] } });
  assert.equal(C.renderArrependimentoOferta(comPedido), '', 'com pedido, a tela mostra o pedido');
});

test('como o dinheiro volta é dito por meio de pagamento', () => {
  assert.match(C.arrepComoVolta('CREDIT_CARD'), /até 10 dias úteis/);
  assert.match(C.arrepComoVolta('PIX'), /conta que fez o pagamento/);
  assert.match(C.arrepComoVolta('BOLETO'), /link/);
  assert.match(C.arrepComoVolta('UNDEFINED'), /mesmo meio/);
});

test('pedido feito no cartão: valor voltando, data do pedido, sem botão de repetir', () => {
  const html = C.renderArrependimentoPedido(
    me({
      podePedir: false,
      motivo: 'ja_pedido',
      pedido: {
        estado: 'feito',
        valorCents: 1500,
        pedidoEm: '2027-01-21T15:00:00.000Z',
        itens: [{ valorCents: 1500, meio: 'CREDIT_CARD', estado: 'devolvido', link: null }],
      },
    })
  );
  assert.match(html, /R\$\s15,00 voltando para você/);
  assert.match(html, /pedido em 21\/01/);
  assert.match(html, /Estornado no cartão/);
  assert.match(html, /class="ma-badge ok">Devolvido/);
  assert.doesNotMatch(html, /arrependimento-retry/);
});

test('boleto: botão para informar a conta, só com link https', () => {
  const pedido = (link) =>
    me({
      podePedir: false,
      motivo: 'ja_pedido',
      pedido: {
        estado: 'feito',
        valorCents: 1500,
        pedidoEm: '2027-01-21T15:00:00.000Z',
        itens: [{ valorCents: 1500, meio: 'BOLETO', estado: 'aguardando_conta', link }],
      },
    });
  const ok = C.renderArrependimentoPedido(pedido('https://sandbox.asaas/estorno/1'));
  assert.match(ok, /href="https:\/\/sandbox\.asaas\/estorno\/1"/);
  assert.match(ok, /Informar a conta/);
  assert.match(ok, /Falta a conta/);
  const ruim = C.renderArrependimentoPedido(pedido('javascript:alert(1)'));
  assert.doesNotMatch(ruim, /href=/, 'link que não é https não vira botão');
});

test('Asaas recusou: diz que nada foi devolvido, que o acesso segue e oferece repetir', () => {
  const html = C.renderArrependimentoPedido(
    me({
      podePedir: true,
      pedido: {
        estado: 'falhou',
        valorCents: 0,
        pedidoEm: '2027-01-21T15:00:00.000Z',
        itens: [{ valorCents: 1500, meio: 'CREDIT_CARD', estado: 'falhou' }],
      },
    })
  );
  assert.match(html, /A devolução não foi feita/);
  assert.match(html, /tentar de novo mesmo depois dos 7 dias/);
  assert.match(html, /o acesso continua até 17\/02\/2027/);
  assert.match(html, /data-act="arrependimento-retry"/);
  assert.match(html, /id="arrepInlineErr"/);
});

test('boleto recusado pelo banco: explica e deixa pedir de novo', () => {
  const html = C.renderArrependimentoPedido(
    me({
      podePedir: true,
      pedido: {
        estado: 'parcial',
        valorCents: 0,
        pedidoEm: '2027-01-21T15:00:00.000Z',
        itens: [{ valorCents: 1500, meio: 'BOLETO', estado: 'negado' }],
      },
    })
  );
  assert.match(html, /banco recusou/);
  assert.match(html, /class="ma-badge bad">Recusado/);
  assert.match(html, /data-act="arrependimento-retry"/);
});

test('cada recusa do servidor vira uma frase que diz o que fazer', () => {
  const msg = (error, a) => C.arrepErroMsg({ detail: { error, arrependimento: a } });
  assert.match(msg('fora_do_prazo', { ate: ATE }), /terminou em 25\/01.*ainda pode cancelar/);
  assert.match(msg('estorno_falhou'), /registrado dentro do prazo/);
  assert.match(msg('cancelamento_falhou'), /Nada mudou/);
  assert.match(msg('em_andamento'), /já está sendo processado/);
  assert.match(C.arrepErroMsg(new Error('Failed to fetch')), /tente de novo/);
});

test('cancelar nos 7 dias lembra que dá para receber de volta', () => {
  vm.runInContext('lastMe = ' + JSON.stringify(me()) + ';', C);
  const html = C.arrepLembreteNoCancelar();
  assert.match(html, /receber R\$\s15,00 de volta \(até 25\/01\)/);
  assert.match(html, /id="cancelQuerDeVolta"/);
  vm.runInContext(
    'lastMe = ' + JSON.stringify(me({ podePedir: false, motivo: 'fora_do_prazo' })) + ';',
    C
  );
  assert.equal(C.arrepLembreteNoCancelar(), '');
});

test('o bloqueio por estorno tem título próprio e diz que os dados ficam', () => {
  const a = { status: 'blocked', reason: 'refunded' };
  assert.equal(C.titleForAccess(a), 'Pagamento devolvido');
  vm.runInContext(
    'lastBilling = ' +
      JSON.stringify(me({ pedido: { estado: 'feito', itens: [] } }, { access: a })) +
      ';',
    C
  );
  assert.match(C.subForAccess(a), /Você desistiu da assinatura.*dados continuam guardados/);
  vm.runInContext('lastBilling = null;', C);
  assert.match(C.subForAccess(a), /pagamento foi devolvido/);
});

test('a tela inteira tem os dois blocos e o botão do bloqueio leva à devolução', () => {
  const render = extract('renderMyAccount');
  assert.match(render, /renderHeroBlock\(me\) \+\s*renderArrependimentoPedido\(me\)/);
  assert.match(render, /renderArrependimentoOferta\(me\) \+\s*renderActionsBlock\(me\)/);
  assert.match(SRC, /id="billingRefundBtn"/);
  assert.match(SRC, /'arrependimento-retry'\) doArrependimento\(btn, 'arrepInlineErr'\)/);
  // O pedido vai para o endpoint de cancelamento (teto de 12 funções).
  assert.match(extract('doArrependimento'), /'\/cancel'[\s\S]*op: 'arrependimento'/);
});
