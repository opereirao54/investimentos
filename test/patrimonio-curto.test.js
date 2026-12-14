'use strict';

// Meu patrimônio numa tela só (celular): as contas por trás das três
// perguntas. O que o financiamento ainda deve daqui a k parcelas (E daqui a
// um ano?), a parcela que não está nos lançamentos e o "Lançar como conta
// fixa" (O que você deve?), e o que conta como reserva (Aguenta um
// imprevisto?).

const test = require('node:test');
const assert = require('node:assert/strict');
const { carregarApp, ORDEM_CONTROLE } = require('./_harness-integracao.js');

function mundo(fin) {
  const s = carregarApp({}, ORDEM_CONTROLE.concat(['web/appliquei-bens.js']));
  const conta = s.criarConta({ nome: 'Nubank', tipo: 'banco', saldoInicial: 30000 });
  const b = s.criarBem({
    nome: 'Carro',
    tipo: 'veiculo',
    valorAtual: 62000,
    financiamento: Object.assign(
      {
        ativo: true,
        sistema: 'price',
        saldoDevedor: 21500,
        parcelasRestantes: 22,
        taxaMensal: 0.0149,
      },
      fin || {}
    ),
  });
  return { s, conta, b };
}

// ---------------------------------------------------------------------------
// finSaldoDepois: quanto se deve depois de k parcelas normais
// ---------------------------------------------------------------------------

test('Price: o saldo cai devagar no começo e zera na última parcela', () => {
  const { s, b } = mundo();
  const fin = s.obterBem(b.id).financiamento;
  assert.equal(s.finSaldoDepois(fin, 0), 21500);
  const em12 = s.finSaldoDepois(fin, 12);
  // Price amortiza pouco no começo: depois de 12 de 22 parcelas, deve mais
  // que a fração linear (10/22 do saldo).
  assert.ok(em12 > (21500 * 10) / 22, `Price devia dever mais que o linear (${em12})`);
  assert.ok(em12 < 21500);
  assert.equal(s.finSaldoDepois(fin, 22), 0);
  assert.equal(s.finSaldoDepois(fin, 40), 0);
  // Conferência pela própria parcela: saldo de 12 = valor presente das 10
  // parcelas que faltam.
  const i = 0.0149;
  const pmt = s.finParcelaPrice(21500, i, 22);
  const vp = (pmt * (1 - Math.pow(1 + i, -10))) / i;
  assert.ok(Math.abs(em12 - vp) < 0.01, `${em12} ≠ ${vp}`);
});

test('SAC: a amortização é a mesma todo mês', () => {
  const { s, b } = mundo({ sistema: 'sac', saldoDevedor: 22000, parcelasRestantes: 22 });
  const fin = s.obterBem(b.id).financiamento;
  assert.equal(s.finSaldoDepois(fin, 11), 11000);
  assert.equal(s.finSaldoDepois(fin, 22), 0);
});

test('sem saldo ou sem prazo, não deve nada', () => {
  const { s } = mundo();
  assert.equal(s.finSaldoDepois({ saldoDevedor: 0, parcelasRestantes: 10 }, 3), 0);
  assert.equal(s.finSaldoDepois({ saldoDevedor: 5000, parcelasRestantes: 0 }, 3), 0);
  assert.equal(s.finSaldoDepois(null, 3), 0);
});

// ---------------------------------------------------------------------------
// A parcela fora dos lançamentos e o "Lançar como conta fixa"
// ---------------------------------------------------------------------------

test('sem lançamento da parcela, o financiamento aparece como fora', () => {
  const { s, b } = mundo({ valorParcela: 1297.62 });
  const fora = s.bemParcelaFora(s.obterBem(b.id), new Date(2026, 11, 13));
  assert.deepEqual({ ...fora }, { parcela: 1297.62, parcelas: 22 });
});

test('quitado ou inativo não pede lançamento', () => {
  const { s, b } = mundo({ saldoDevedor: 0 });
  assert.equal(s.bemParcelaFora(s.obterBem(b.id)), null);
  const m = mundo({ ativo: false });
  assert.equal(m.s.bemParcelaFora(m.s.obterBem(m.b.id)), null);
});

test('lançar: uma despesa fixa por parcela, do mês que vem até a última', () => {
  const { s, conta, b } = mundo({ valorParcela: 1297.62 });
  const hoje = new Date(2026, 11, 13);
  const r = s.bemLancarParcelas(b.id, { dia: 12, contaId: conta.id }, hoje);
  assert.ok(r && r.grupoId);
  const novas = s.transacoes.filter((t) => t.groupId === r.grupoId);
  assert.equal(novas.length, 22);
  assert.equal(novas[0].dataVencimento, '2027-01-12');
  assert.equal(novas[21].dataVencimento, '2028-10-12');
  for (const t of novas) {
    assert.equal(t.categoria, 'despesa_fixa');
    assert.equal(t.valor, 1297.62);
    assert.equal(t.contaId, conta.id);
    assert.equal(t.pago, false);
  }
  assert.equal(s.obterBem(b.id).financiamento.parcelasGrupoId, r.grupoId);
  // Depois de lançada, a parcela é achada e o aviso some.
  assert.equal(s.bemParcelaFora(s.obterBem(b.id), hoje), null);
  // E não lança de novo.
  assert.equal(s.bemLancarParcelas(b.id, { dia: 12, contaId: conta.id }, hoje), null);
});

test('o dia de vencimento cabe no mês (31 em fevereiro vira 28)', () => {
  const { s, conta, b } = mundo({ valorParcela: 1000, parcelasRestantes: 3 });
  const r = s.bemLancarParcelas(b.id, { dia: 31, contaId: conta.id }, new Date(2027, 0, 20));
  const novas = s.transacoes.filter((t) => t.groupId === r.grupoId);
  assert.equal(novas.length, 3);
  assert.equal(novas[0].dataVencimento, '2027-02-28');
});

test('desfazer tira só as parcelas ainda não pagas', () => {
  const { s, conta, b } = mundo({ valorParcela: 1297.62 });
  const r = s.bemLancarParcelas(b.id, { dia: 10, contaId: conta.id }, new Date(2026, 11, 13));
  const primeira = s.transacoes.find((t) => t.groupId === r.grupoId);
  primeira.pago = true;
  assert.equal(s.bemDesfazerLancarParcelas(b.id, r.grupoId), true);
  const sobra = s.transacoes.filter((t) => t.groupId === r.grupoId);
  assert.equal(sobra.length, 1);
  assert.equal(sobra[0].pago, true);
  assert.equal(s.obterBem(b.id).financiamento.parcelasGrupoId, undefined);
});

// ---------------------------------------------------------------------------
// O que conta como reserva
// ---------------------------------------------------------------------------

const porCategoria = {
  reserva_emergencia: { atual: 14310.82 },
  renda_fixa: { atual: 9986.75 },
  renda_variavel: { atual: 35218 },
};

test('por padrão a reserva é o saldo em conta mais a classe Reserva de Emergência', () => {
  const { s } = mundo();
  const partes = s.mpReservaPartes({ saldo: 9845.37 }, porCategoria);
  const marcadas = Array.from(partes.filter((p) => p.conta).map((p) => p.chave));
  assert.deepEqual(marcadas, ['saldo', 'reserva_emergencia']);
  // Previdência sem valor e não marcada não aparece como opção.
  assert.ok(!partes.some((p) => p.chave === 'previdencia'));
  const soma = partes.filter((p) => p.conta).reduce((a, p) => a + p.valor, 0);
  assert.ok(Math.abs(soma - 24156.19) < 0.01);
});

test('marcar Renda Fixa entra na conta e fica guardado', () => {
  const { s } = mundo();
  s.mpReservaAlternar('renda_fixa', true);
  const partes = s.mpReservaPartes({ saldo: 9845.37 }, porCategoria);
  assert.ok(partes.find((p) => p.chave === 'renda_fixa').conta);
  s.mpReservaAlternar('reserva_emergencia', false);
  const depois = s.mpReservaPartes({ saldo: 9845.37 }, porCategoria);
  assert.ok(!depois.find((p) => p.chave === 'reserva_emergencia').conta);
  assert.ok(depois.find((p) => p.chave === 'renda_fixa').conta);
});

test('saldo negativo não tira da reserva', () => {
  const { s } = mundo();
  const partes = s.mpReservaPartes({ saldo: -500 }, {}, ['saldo']);
  assert.equal(partes.length, 1);
  assert.equal(partes[0].valor, 0);
});
