'use strict';

// O Início do celular virou uma linha do mês (web/appliquei-inicio-linha.js).
// Aqui se prova a parte pura: em que dia cada conta aparece, como as compras
// do cartão viram uma fatura só, o que conta como atrasado, a resposta do
// "Posso gastar?" e a frase do "Como o mês deve fechar".

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  linMontar,
  linPossoGastar,
  linFechamento,
  linFechamentoTitulo,
  linLimiteSugerido,
  linInicioSemana,
  linSemEmoji,
} = require('../web/appliquei-inicio-linha.js');

// Dezembro de 2026; hoje é domingo, 13/12.
const DEZ = { mes: 11, ano: 2026, hojeYmd: '2026-12-13', limiteAtraso: '2026-09-14' };
const CARTOES = [{ id: 'nu', nome: 'Nubank' }];

function t(o) {
  return Object.assign({ mes: 11, ano: 2026, pago: false, valor: 100 }, o);
}

test('linInicioSemana: a semana começa no domingo', () => {
  assert.equal(linInicioSemana('2026-12-13'), '2026-12-13'); // domingo
  assert.equal(linInicioSemana('2026-12-19'), '2026-12-13'); // sábado
  assert.equal(linInicioSemana('2026-12-01'), '2026-11-29'); // terça
});

test('linMontar: pago fica em "já passou"; o que vence depois de hoje vai para a semana', () => {
  const m = linMontar(
    [
      t({
        id: 'a',
        descricao: 'Aluguel',
        categoria: 'despesa_fixa',
        dataVencimento: '2026-12-10',
        pago: true,
      }),
      t({
        id: 'b',
        descricao: 'Internet',
        categoria: 'despesa_fixa',
        dataVencimento: '2026-12-18',
      }),
      t({ id: 'c', descricao: 'Luz', categoria: 'despesa_fixa', dataVencimento: '2026-12-22' }),
    ],
    DEZ
  );
  assert.equal(m.quando, 'agora');
  assert.deepEqual(
    m.feitas.map((e) => e.nome),
    ['Aluguel']
  );
  assert.equal(m.atrasadas.length, 0);
  assert.deepEqual(
    m.semanas.map((s) => s.rotulo),
    ['Esta semana', 'Semana que vem']
  );
  assert.equal(m.semanas[0].de, '2026-12-13');
  assert.equal(m.semanas[0].ate, '2026-12-19');
  assert.equal(m.semanas[0].atual, true);
});

test('linMontar: conta vencida e não paga é atrasada, inclusive a do mês anterior', () => {
  const m = linMontar(
    [
      t({ id: 'x', descricao: 'Água', categoria: 'despesa_fixa', dataVencimento: '2026-12-05' }),
      t({
        id: 'y',
        descricao: 'IPTU',
        categoria: 'despesa_fixa',
        mes: 10,
        dataVencimento: '2026-11-20',
      }),
      // Velha demais: fora da janela de atraso.
      t({
        id: 'z',
        descricao: 'Antiga',
        categoria: 'despesa_fixa',
        mes: 5,
        dataVencimento: '2026-06-20',
      }),
    ],
    DEZ
  );
  assert.deepEqual(
    m.atrasadas.map((e) => e.nome),
    ['IPTU', 'Água']
  );
});

test('linMontar: compras do mesmo cartão e vencimento viram UMA fatura, só o não pago a pagar', () => {
  const m = linMontar(
    [
      t({
        id: 'k1',
        categoria: 'cartao_credito',
        cartaoId: 'nu',
        dataVencimento: '2026-12-20',
        valor: 50,
      }),
      t({
        id: 'k2',
        categoria: 'cartao_credito',
        cartaoId: 'nu',
        dataVencimento: '2026-12-20',
        valor: 30,
      }),
      t({
        id: 'k3',
        categoria: 'cartao_credito',
        cartaoId: 'nu',
        dataVencimento: '2026-12-20',
        valor: 20,
        pago: true,
      }),
    ],
    Object.assign({ cartoes: CARTOES }, DEZ)
  );
  const estacoes = m.semanas.flatMap((s) => s.estacoes);
  assert.equal(estacoes.length, 1);
  const f = estacoes[0];
  assert.equal(f.tipo, 'fatura');
  assert.equal(f.nome, 'Fatura Nubank');
  assert.equal(f.key, 'nu_2026-12-20');
  assert.equal(f.n, 3);
  assert.equal(f.valor, 100);
  assert.equal(f.aPagar, 80);
  assert.deepEqual(f.idsAPagar, ['k1', 'k2']);
});

test('linMontar: "Pagar as N" soma só o que dá para pagar na semana; entrada não entra', () => {
  const m = linMontar(
    [
      t({
        id: 's',
        descricao: 'Salário',
        categoria: 'receita',
        dataVencimento: '2026-12-15',
        valor: 4000,
      }),
      t({
        id: 'i',
        descricao: 'Internet',
        categoria: 'despesa_fixa',
        dataVencimento: '2026-12-18',
        valor: 120,
      }),
      t({
        id: 'm',
        descricao: 'Mercado',
        categoria: 'despesa_variavel',
        dataVencimento: '2026-12-19',
        valor: 600,
      }),
    ],
    DEZ
  );
  const s = m.semanas[0];
  assert.equal(s.estacoes.length, 3);
  assert.equal(s.pagaveis.length, 2);
  assert.equal(s.totalPagar, 720);
});

test('linMontar: aporte vira estação de investimento; transferência fica fora', () => {
  const m = linMontar(
    [
      t({
        id: 'p',
        descricao: 'Tesouro',
        categoria: 'investimento_fixo',
        dataVencimento: '2026-12-16',
      }),
      t({
        id: 'tr',
        descricao: 'Para a poupança',
        categoria: 'transferencia_saida',
        dataVencimento: '2026-12-16',
      }),
    ],
    DEZ
  );
  const estacoes = m.semanas.flatMap((s) => s.estacoes);
  assert.deepEqual(
    estacoes.map((e) => e.tipo),
    ['aporte']
  );
});

test('linMontar: o fechamento da fatura entra na linha só se ainda não passou', () => {
  const m = linMontar(
    [],
    Object.assign({}, DEZ, {
      cartoes: CARTOES,
      fechamentos: [
        { cartaoId: 'nu', nome: 'Nubank', ymd: '2026-12-28', vencYmd: '2027-01-05', total: 900 },
        { cartaoId: 'nu', nome: 'Nubank', ymd: '2026-12-02', vencYmd: '2026-12-10', total: 500 },
      ],
    })
  );
  const estacoes = m.semanas.flatMap((s) => s.estacoes);
  assert.equal(estacoes.length, 1);
  assert.equal(estacoes[0].tipo, 'fecha');
  assert.equal(estacoes[0].nome, 'Fatura Nubank fecha');
  assert.equal(m.semanas[0].rotulo, 'Fim do mês');
  assert.equal(m.semanas[0].pagaveis.length, 0);
});

test('linMontar: mês passado e mês futuro', () => {
  const lista = [
    t({
      id: 'a',
      descricao: 'Luz',
      categoria: 'despesa_fixa',
      mes: 0,
      ano: 2027,
      dataVencimento: '2027-01-02',
    }),
    t({
      id: 'b',
      descricao: 'Água',
      categoria: 'despesa_fixa',
      mes: 0,
      ano: 2027,
      dataVencimento: '2027-01-08',
    }),
  ];
  const fut = linMontar(lista, { mes: 0, ano: 2027, hojeYmd: '2026-12-13' });
  assert.equal(fut.quando, 'futuro');
  assert.equal(fut.atrasadas.length, 0);
  // 01/01/2027 é sexta: a primeira semana vai de 1 a 2.
  assert.deepEqual(
    fut.semanas.map((s) => [s.rotulo, s.de, s.ate]),
    [
      ['Começo do mês', '2027-01-01', '2027-01-02'],
      ['Semana', '2027-01-03', '2027-01-09'],
    ]
  );
  assert.equal(fut.semanas[0].atual, false);

  const pas = linMontar(lista, { mes: 0, ano: 2027, hojeYmd: '2027-02-10' });
  assert.equal(pas.quando, 'passado');
  assert.equal(pas.semanas.length, 0);
  assert.deepEqual(
    pas.atrasadas.map((e) => e.nome),
    ['Luz', 'Água']
  );
});

test('linPossoGastar: cabe, não cabe e as saídas', () => {
  const cabe = linPossoGastar(100, { sobra: 182.21, mesNome: 'dezembro' });
  assert.equal(cabe.cabe, true);
  assert.equal(cabe.nova, 82.21);
  assert.equal(cabe.titulo, 'Cabe em dezembro');
  assert.equal(cabe.opcoes.length, 0);

  const nao = linPossoGastar(300, {
    sobra: 182.21,
    mesNome: 'dezembro',
    cartao: { id: 'nu', nome: 'Nubank', vencYmd: '2027-01-05' },
    mesVencNome: 'janeiro',
  });
  assert.equal(nao.cabe, false);
  assert.equal(nao.titulo, 'Não cabe em dezembro');
  assert.deepEqual(
    nao.opcoes.map((o) => o.acao),
    ['ate', 'cartao']
  );
  assert.equal(nao.opcoes[0].valor, 182);
  assert.match(nao.opcoes[1].sub, /fatura de 05\/01: janeiro começa R\$\s?300 mais curto/);

  // Sem sobra nenhuma, não oferece "gastar até R$ 0".
  const zero = linPossoGastar(50, { sobra: 0, mesNome: 'dezembro' });
  assert.equal(zero.cabe, false);
  assert.equal(zero.opcoes.length, 0);

  // O valor exato da sobra cabe.
  assert.equal(linPossoGastar(182.21, { sobra: 182.21, mesNome: 'dezembro' }).cabe, true);
});

test('linFechamento: compara com a média dos meses anteriores', () => {
  const f = linFechamento({
    atual: 182,
    anteriores: [1500, 1200, 1100, 900, 1000, 1392],
    sonhosPedem: 1578,
  });
  assert.equal(f.media, 1182);
  assert.equal(f.dif, -1000);
  assert.equal(f.frase, 'menos');
  assert.equal(f.meses, 6);
  assert.match(linFechamentoTitulo(f, 182), /^Sobra R\$\s?1\.000 menos que a sua média$/);

  const perto = linFechamento({ atual: 1000, anteriores: [1020, 980] });
  assert.equal(perto.frase, 'perto');
  assert.equal(linFechamentoTitulo(perto, 1000), 'Sobra perto da sua média');

  const sem = linFechamento({ atual: 300, anteriores: [] });
  assert.equal(sem.media, null);
  assert.match(linFechamentoTitulo(sem, 300), /^Sobra prevista de R\$\s?300$/);

  assert.match(linFechamentoTitulo(perto, -250), /^Fecha no vermelho em R\$\s?250$/);
  // Mês sem dado (NaN) não puxa a média.
  assert.equal(linFechamento({ atual: 0, anteriores: [NaN, 400] }).media, 400);
});

test('linLimiteSugerido: o normal arredondado para cima, de 10 em 10', () => {
  assert.equal(linLimiteSugerido(583.4), 590);
  assert.equal(linLimiteSugerido(590), 590);
  assert.equal(linLimiteSugerido(0), 0);
  assert.equal(linLimiteSugerido(undefined), 0);
});

test('linSemEmoji: tira o emoji do rótulo da categoria', () => {
  assert.equal(linSemEmoji('🍔 Alimentação'), 'Alimentação');
  assert.equal(linSemEmoji('Moradia'), 'Moradia');
});
