'use strict';

// Dois becos que a sobrescrita do sync de 21/12/2026 (DIAGNOSTICO-SYNC.md)
// deixou à mostra — os dois existiam antes, mas só apareciam com dados que a
// sobrescrita passou a produzir:
//
// 1. "Não consigo excluir o sonho que deu pau": o sonho sumiu (appliquei_sonhos
//    voltou a uma versão antiga) e as parcelas ficaram no Controle. Excluir a
//    parcela mandava para "Meus sonhos" — onde não havia sonho para apagar — e
//    a parcela pendente ficava "em atraso" para sempre.
// 2. "Quitei a conta e não debitou": conta sem banco (ou com um banco que
//    sumiu) era marcada como paga e o dinheiro ia para "A reconciliar"; o saldo
//    do banco não mudava. A baixa agora pergunta de onde sai, já na principal.

const test = require('node:test');
const assert = require('node:assert/strict');
const { carregarApp, estadoDe, ORDEM_CONTROLE } = require('./_harness-integracao.js');
const { validarEstado } = require('../scripts/lib/invariantes.js');

const ORDEM = ORDEM_CONTROLE.concat(['web/appliquei-sonhos.js', 'web/appliquei-faturas.js']);
const HOJE = new Date();
const MES = HOJE.getMonth();
const ANO = HOJE.getFullYear();
const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function app(fields) {
  const s = carregarApp(fields || {}, ORDEM);
  s.contas.length = 0;
  s.contas.push({ id: 'c_nu', nome: 'Nubank', tipo: 'banco', principal: true, saldoInicial: 5000 });
  s.transacoes.length = 0;
  s.sonhos = [];
  return s;
}

function parcela(id, extra) {
  return Object.assign(
    {
      id,
      descricao: 'Sonho: Carro',
      valor: 800,
      categoria: 'sonho',
      sonhoId: 'sonho_sumiu',
      groupId: 'sonho_grp_sonho_sumiu',
      mes: MES,
      ano: ANO,
      dataVencimento: ymd(HOJE),
      pago: false,
      contaId: 'c_nu',
    },
    extra
  );
}

function caixaDe(s, chave) {
  const m = s.mpCalcularSaldoPorInstituicao(Date.now() + 60_000);
  return m[chave] ? Math.round(m[chave].caixa * 100) / 100 : 0;
}

// ─── 1. parcela de sonho que sumiu ──────────────────────────────────────────

test('parcela de sonho que NÃO existe mais pode ser excluída do Controle', () => {
  const s = app();
  s.transacoes.push(parcela('p1'), parcela('p2', { mes: MES + 1 }));
  let avisou = 0;
  s.avisarExclusaoParcelaSonho = () => avisou++;

  s.deletarTransacao('p1');
  assert.equal(avisou, 0, 'não manda para "Meus sonhos", onde não há o que apagar');
  s.executarDelecao('todas');
  assert.deepEqual(
    s.transacoes.map((t) => t.id),
    [],
    '"este e os futuros" leva a série inteira'
  );
  assert.equal(validarEstado(estadoDe(s)).filter((v) => v.inv === 'INV-10').length, 0);
});

test('parcela de sonho que AINDA existe segue protegida: exclui pelo sonho', () => {
  const s = app();
  s.sonhos = [{ id: 'sonho_vivo', nome: 'Viagem', valorTotal: 6000, valorAtual: 0, aportes: [] }];
  s.transacoes.push(parcela('p1', { sonhoId: 'sonho_vivo' }));
  let avisou = 0;
  s.avisarExclusaoParcelaSonho = () => avisou++;
  s.deletarTransacao('p1');
  s.executarDelecao('unica');
  assert.ok(avisou >= 1);
  assert.equal(s.transacoes.length, 1, 'nada some por fora do sonho');
});

test('pagar a parcela de um sonho que sumiu não diz que registrou aporte', () => {
  const s = app();
  const t = parcela('p1');
  s.transacoes.push(t);
  assert.equal(s.efeitosDoPagamento(t), null);
  assert.equal(s.parcelaDeSonhoExistente(t), false);
});

// ─── 2. baixa sem conta ─────────────────────────────────────────────────────

test('baixaPrecisaDeConta: só quando nada no lançamento resolve a conta', () => {
  const s = app();
  const base = { id: 'x', valor: 10, categoria: 'despesa_fixa', mes: MES, ano: ANO };
  assert.equal(s.baixaPrecisaDeConta(base), true, 'sem contaId nem banco');
  assert.equal(s.baixaPrecisaDeConta({ ...base, contaId: 'c_nu' }), false);
  assert.equal(s.baixaPrecisaDeConta({ ...base, banco: 'Nubank' }), false, 'o nome resolve');
  assert.equal(
    s.baixaPrecisaDeConta({ ...base, contaId: 'conta_que_sumiu' }),
    true,
    'conta apagada (ou perdida na sobrescrita) também pergunta'
  );
  s.cartoes.length = 0;
  s.cartoes.push({ id: 'k1', nome: 'Visa', contaPagadoraId: 'c_nu' });
  assert.equal(
    s.baixaPrecisaDeConta({ ...base, categoria: 'cartao_credito', cartaoId: 'k1' }),
    false,
    'cartão com conta pagadora debita a pagadora (sem ela, pergunta: testes abaixo)'
  );
});

test('quitar conta sem banco escolhendo a conta: debita o banco, não "A reconciliar"', () => {
  const s = app({ 'input-pago-a1': '90,00', 'input-pago-conta-a1': 'c_nu' });
  s.transacoes.push({
    id: 'a1',
    descricao: 'Água',
    valor: 90,
    categoria: 'despesa_fixa',
    mes: MES,
    ano: ANO,
    dataVencimento: ymd(HOJE),
    pago: false,
  });
  const antes = caixaDe(s, 'c_nu');
  s.confirmarPagamento('a1');
  const a1 = s.transacoes.find((t) => t.id === 'a1');
  assert.equal(a1.pago, true);
  assert.equal(a1.contaId, 'c_nu');
  assert.equal(caixaDe(s, 'c_nu'), antes - 90, 'o saldo do banco cai');
  assert.equal(caixaDe(s, 'a-reconciliar'), 0);
});

test('sem escolha na tela, a baixa usa a conta padrão: pagamento nunca fica sem banco', () => {
  const s = app({ 'input-pago-a1': '90,00', 'input-pago-conta-a1': '' });
  s.transacoes.push({
    id: 'a1',
    descricao: 'Água',
    valor: 90,
    categoria: 'despesa_fixa',
    mes: MES,
    ano: ANO,
    dataVencimento: ymd(HOJE),
    pago: false,
  });
  s.confirmarPagamento('a1');
  const a1 = s.transacoes.find((t) => t.id === 'a1');
  assert.equal(a1.pago, true);
  assert.equal(a1.contaId, 'c_nu');
  assert.equal(caixaDe(s, 'a-reconciliar'), 0);
});

test('o seletor da baixa já vem na conta principal e não oferece "Não sei agora"', () => {
  const s = app();
  s.contas.push({ id: 'c_it', nome: 'Itaú', tipo: 'banco' });
  s.contas.push({ id: 'c_xp', nome: 'XP', tipo: 'corretora' });
  const html = s.seletorContaBaixaHtml({ id: 'a1' }, 'input-pago-conta-a1');
  assert.match(html, /<option value="c_nu" selected>Nubank<\/option>/);
  assert.match(html, /<option value="c_it">Itaú<\/option>/);
  assert.doesNotMatch(html, /XP/, 'corretora não paga conta');
  assert.doesNotMatch(html, /Não sei|value=""/, 'não há como pagar sem banco');
});

// ─── 3. conta padrão sem principal; fatura de cartão sem conta pagadora ─────

function appSemPrincipal(fields) {
  const s = app(fields);
  s.contas.length = 0;
  s.contas.push({ id: 'c_nu', nome: 'Nubank', tipo: 'banco', saldoInicial: 5000 });
  s.contas.push({ id: 'c_it', nome: 'Itaú', tipo: 'banco', saldoInicial: 2000 });
  return s;
}

test('dois bancos e nenhum principal: a baixa vem no banco do último pagamento', () => {
  const s = appSemPrincipal();
  assert.equal(s.contaPadraoDaBaixa().id, 'c_nu', 'sem histórico, a primeira');
  s.transacoes.push({
    id: 'velho',
    valor: 10,
    categoria: 'despesa_fixa',
    mes: MES,
    ano: ANO,
    pago: true,
    pagoEm: '2026-12-01T12:00:00.000Z',
    contaId: 'c_nu',
  });
  s.transacoes.push({
    id: 'novo',
    valor: 10,
    categoria: 'despesa_fixa',
    mes: MES,
    ano: ANO,
    pago: true,
    pagoEm: '2026-12-20T12:00:00.000Z',
    contaId: 'c_it',
  });
  s.transacoes.push({
    id: 'salario',
    valor: 10,
    categoria: 'receita',
    mes: MES,
    ano: ANO,
    pago: true,
    pagoEm: '2026-12-21T12:00:00.000Z',
    contaId: 'c_nu',
  });
  assert.equal(s.contaPadraoDaBaixa().id, 'c_it', 'o último PAGAMENTO, não a última entrada');
  const html = s.seletorContaBaixaHtml({ id: 'a1' }, 'input-pago-conta-a1');
  assert.match(html, /<option value="c_it" selected>/);
  assert.doesNotMatch(html, /Não sei/);
});

function comCartaoSemPagadora(s, pagadora) {
  s.cartoes.length = 0;
  s.cartoes.push({
    id: 'k1',
    nome: 'Visa',
    diaFechamento: 3,
    diaVencimento: 10,
    contaPagadoraId: pagadora,
  });
  s.transacoes.push({
    id: 'f1',
    descricao: 'Compra',
    valor: 300,
    categoria: 'cartao_credito',
    cartaoId: 'k1',
    mes: MES,
    ano: ANO,
    dataVencimento: ymd(HOJE),
    pago: false,
  });
}

test('fatura de cartão sem conta pagadora: a baixa pergunta, debita a conta escolhida e ela vira a pagadora', () => {
  const s = appSemPrincipal();
  comCartaoSemPagadora(s, undefined);
  const f1 = s.transacoes.find((t) => t.id === 'f1');
  assert.equal(s.baixaPrecisaDeConta(f1), true);
  assert.match(s.seletorContaFaturaHtml('k1', [f1], 'x'), /Sai de/);
  const antes = caixaDe(s, 'c_it');
  s.faturaBaixar('k1', ymd(HOJE), 'c_it');
  assert.equal(f1.pago, true);
  assert.equal(f1.contaId, 'c_it');
  assert.equal(caixaDe(s, 'c_it'), antes - 300, 'o saldo do banco cai');
  assert.equal(caixaDe(s, 'a-reconciliar'), 0);
  assert.equal(s.cartoes[0].contaPagadoraId, 'c_it', 'a próxima fatura já sai daqui');
});

test('cartão com conta pagadora que foi apagada também pergunta (e não aponta para a conta morta)', () => {
  const s = appSemPrincipal();
  comCartaoSemPagadora(s, 'conta_apagada');
  const f1 = s.transacoes.find((t) => t.id === 'f1');
  assert.equal(s.baixaPrecisaDeConta(f1), true);
  s.faturaBaixar('k1', ymd(HOJE), 'c_nu');
  assert.equal(f1.contaId, 'c_nu');
  assert.equal(s.cartoes[0].contaPagadoraId, 'c_nu');
});

test('cartão com conta pagadora válida não pergunta e continua debitando a pagadora (INV-17)', () => {
  const s = appSemPrincipal();
  comCartaoSemPagadora(s, 'c_nu');
  const f1 = s.transacoes.find((t) => t.id === 'f1');
  assert.equal(s.baixaPrecisaDeConta(f1), false);
  assert.equal(s.seletorContaFaturaHtml('k1', [f1], 'x'), '');
  s.faturaBaixar('k1', ymd(HOJE), 'c_it');
  assert.equal(f1.contaId, 'c_nu', 'a escolha não passa por cima da pagadora');
  assert.equal(s.cartoes[0].contaPagadoraId, 'c_nu');
});

// ─── 4. a garantia central: toda baixa passa por marcarTransacaoPaga ────────

const { validarEstado: validar } = require('../scripts/lib/invariantes.js');
const violacoesInv01 = (s) => validar(estadoDe(s)).filter((v) => v.inv === 'INV-01');

test('marcarTransacaoPaga nunca deixa saída paga sem banco (o caminho do Telegram e do "pagar a semana")', () => {
  const s = appSemPrincipal();
  const t = {
    id: 'x',
    descricao: 'Água',
    valor: 90,
    categoria: 'despesa_fixa',
    mes: MES,
    ano: ANO,
  };
  s.transacoes.push(t);
  s.marcarTransacaoPaga(t);
  assert.equal(t.pago, true);
  assert.ok(['c_nu', 'c_it'].includes(t.contaId), 'saiu de um banco cadastrado');
  assert.equal(caixaDe(s, 'a-reconciliar'), 0);
  assert.deepEqual(violacoesInv01(s), []);
});

test('marcarTransacaoPaga respeita a conta escolhida, mesmo com a pagadora do cartão apagada', () => {
  const s = appSemPrincipal();
  comCartaoSemPagadora(s, 'conta_apagada');
  const f1 = s.transacoes.find((t) => t.id === 'f1');
  s.marcarTransacaoPaga(f1, null, 'c_it');
  assert.equal(f1.contaId, 'c_it');
  assert.deepEqual(violacoesInv01(s), []);
});

test('conta escolhida que não existe não vale: cai na conta padrão, nunca em "A reconciliar"', () => {
  const s = appSemPrincipal();
  const t = { id: 'x', valor: 50, categoria: 'despesa_fixa', mes: MES, ano: ANO };
  s.transacoes.push(t);
  s.marcarTransacaoPaga(t, null, 'nao_existe');
  assert.ok(['c_nu', 'c_it'].includes(t.contaId));
});

test('a conta que o lançamento já tem não é trocada', () => {
  const s = appSemPrincipal();
  const t = { id: 'x', valor: 50, categoria: 'despesa_fixa', mes: MES, ano: ANO, contaId: 'c_it' };
  s.transacoes.push(t);
  s.marcarTransacaoPaga(t, null, 'c_nu');
  assert.equal(t.contaId, 'c_it');
});

test('aporte externo (dinheiro que não passou por conta) continua sem banco', () => {
  const s = appSemPrincipal();
  const t = {
    id: 'x',
    valor: 50,
    categoria: 'investimento_fixo',
    origemExterna: true,
    mes: MES,
    ano: ANO,
  };
  s.transacoes.push(t);
  s.marcarTransacaoPaga(t);
  assert.equal(t.contaId, undefined);
});

test('quem não cadastrou banco nenhum ainda consegue pagar (não há banco a debitar)', () => {
  const s = app();
  s.contas.length = 0;
  const t = { id: 'x', valor: 50, categoria: 'despesa_fixa', mes: MES, ano: ANO };
  s.transacoes.push(t);
  s.marcarTransacaoPaga(t);
  assert.equal(t.pago, true);
  assert.equal(t.contaId, undefined);
});
