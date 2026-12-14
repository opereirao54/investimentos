'use strict';

// As três páginas do Início no celular (web/appliquei-inicio-paginas.js):
// Para onde foi, Próximos meses e Lançamentos. Aqui se prova a parte pura —
// o mês em quatro partes, o "seu normal", a sobra de cada mês com o dia a dia
// estimado, o "Quando dá?", os sonhos nesse ritmo e o "Para arrumar".

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../web/appliquei-inicio-paginas.js');

const DEZ = 11;
const ANO = 2026;

function t(o) {
  return Object.assign({ mes: DEZ, ano: ANO, valor: 100, descricao: 'x' }, o);
}

// ---- o mês em quatro partes ----

test('pgBaldes: conta fixa, parcela e série são "fixas"; o resto do gasto é dia a dia', () => {
  const lista = [
    t({ categoria: 'receita', valor: 5000 }),
    t({ categoria: 'dividendo', valor: 100 }),
    t({ categoria: 'despesa_fixa', valor: 1500, categoriaDespesa: 'moradia' }),
    t({ categoria: 'despesa_variavel', valor: 120, categoriaDespesa: 'pets', groupId: 'g' }),
    t({
      categoria: 'cartao_credito',
      valor: 300,
      descricao: 'Notebook (2/10)',
      categoriaDespesa: 'compras',
    }),
    t({
      categoria: 'cartao_credito',
      valor: 80,
      descricao: 'Ifood',
      categoriaDespesa: 'alimentacao',
    }),
    t({ categoria: 'despesa_variavel', valor: 200, categoriaDespesa: 'alimentacao' }),
    t({ categoria: 'despesa_variavel', valor: 50 }),
    t({ categoria: 'investimento_fixo', valor: 400 }),
    t({ categoria: 'investimento_variavel', valor: 999, origemExterna: true }),
    t({ categoria: 'sonho', valor: 250 }),
    t({ categoria: 'transferencia_saida', valor: 700 }),
    t({ categoria: 'despesa_variavel', valor: 999, mes: 10 }),
  ];
  const b = P.pgBaldes(lista, DEZ, ANO);
  assert.equal(b.entrou, 5100);
  assert.equal(b.fixas, 1920);
  assert.equal(b.dia, 330);
  assert.equal(b.diaCartao, 80);
  assert.equal(b.guardou, 650, 'aporte direto na corretora não passou pelo caixa');
  assert.equal(b.sobrou, 5100 - 1920 - 330 - 650);
  assert.deepEqual(b.porCat.alimentacao, { fixo: 0, dia: 280 });
  assert.deepEqual(b.porCat.compras, { fixo: 300, dia: 0 });
  assert.deepEqual(b.porCat.__sem_categoria__, { fixo: 0, dia: 50 });
});

test('pgNormal: média dos meses anteriores com gasto; mês vazio não puxa para baixo', () => {
  const lista = [
    t({ mes: 10, categoria: 'despesa_variavel', valor: 300, categoriaDespesa: 'alimentacao' }),
    t({ mes: 9, categoria: 'despesa_variavel', valor: 100, categoriaDespesa: 'alimentacao' }),
    t({ mes: 9, categoria: 'despesa_fixa', valor: 1000, categoriaDespesa: 'moradia' }),
    // agosto sem nada; e o mês do próprio cálculo não entra
    t({ mes: 11, categoria: 'despesa_variavel', valor: 5000 }),
  ];
  const n = P.pgNormal(lista, DEZ, ANO, 6);
  assert.equal(n.qtd, 2);
  assert.deepEqual(n.meses, [
    { mes: 9, ano: ANO },
    { mes: 10, ano: ANO },
  ]);
  assert.equal(n.dia, 200);
  assert.equal(n.fixas, 500);
  assert.deepEqual(n.porCat.alimentacao, { fixo: 0, dia: 200 });
  // Janeiro olha para dezembro do ano anterior.
  const jan = P.pgNormal([t({ categoria: 'despesa_variavel', valor: 90 })], 0, 2027, 6);
  assert.equal(jan.qtd, 1);
  assert.equal(jan.dia, 90);
});

test('pgCem: as partes de 100 sempre somam 100 (maior resto)', () => {
  assert.deepEqual(P.pgCem([4017.53, 3100.26, 1200, 182.21]), [47, 37, 14, 2]);
  assert.deepEqual(P.pgCem([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(P.pgCem([0, 0]), [0, 0]);
  assert.deepEqual(P.pgCem([100, -50]), [100, 0]);
  const r = P.pgCem([13.3, 21.7, 40.1, 24.9]);
  assert.equal(
    r.reduce((a, v) => a + v, 0),
    100
  );
});

test('pgEstado: R$ 20 ou 5% do normal ainda é "no normal"', () => {
  assert.equal(P.pgEstado(115, 100), 'normal');
  assert.equal(P.pgEstado(121, 100), 'acima');
  assert.equal(P.pgEstado(79, 100), 'abaixo');
  assert.equal(P.pgEstado(1040, 1000), 'normal');
  assert.equal(P.pgEstado(1060, 1000), 'acima');
  assert.equal(P.pgEstado(50, 0), 'novo');
  assert.equal(P.pgEstado(0, 0), 'normal');
});

// ---- Para onde foi ----

function mundoFoi() {
  const lista = [];
  for (let m = 5; m <= 10; m++) {
    lista.push(
      t({
        mes: m,
        categoria: 'despesa_variavel',
        valor: 500,
        categoriaDespesa: 'restaurantes',
        descricao: 'Restaurante',
      })
    );
    lista.push(
      t({
        mes: m,
        categoria: 'despesa_variavel',
        valor: 1000,
        categoriaDespesa: 'alimentacao',
        descricao: 'Mercado',
      })
    );
    lista.push(
      t({
        mes: m,
        categoria: 'despesa_variavel',
        valor: 100,
        categoriaDespesa: 'pets',
        descricao: 'Ração',
      })
    );
  }
  lista.push(t({ categoria: 'receita', valor: 4000 }));
  lista.push(
    t({ categoria: 'despesa_fixa', valor: 1500, categoriaDespesa: 'moradia', descricao: 'Aluguel' })
  );
  lista.push(
    t({
      categoria: 'despesa_variavel',
      valor: 1200,
      categoriaDespesa: 'restaurantes',
      descricao: 'Restaurante',
      dataVencimento: '2026-12-06',
    })
  );
  lista.push(
    t({
      categoria: 'despesa_variavel',
      valor: 600,
      categoriaDespesa: 'alimentacao',
      descricao: 'Mercado',
      dataVencimento: '2026-12-04',
    })
  );
  lista.push(
    t({
      categoria: 'despesa_variavel',
      valor: 400,
      categoriaDespesa: 'alimentacao',
      descricao: 'mercado',
      dataVencimento: '2026-12-19',
    })
  );
  return lista;
}

test('pgFoiModelo: o dia a dia contra o normal e quem puxou a alta', () => {
  const f = P.pgFoiModelo(mundoFoi(), DEZ, ANO, {
    hojeYmd: '2026-12-13',
    limite: (s) => (s === 'restaurantes' ? 600 : 0),
  });
  assert.equal(f.quando, 'agora');
  assert.equal(f.estourou, false);
  assert.equal(f.b.dia, 2200);
  assert.equal(f.normal.dia, 1600);
  assert.equal(f.frase.tipo, 'acima');
  assert.deepEqual(f.frase.top, ['restaurantes'], 'a alta inteira veio de restaurantes');
  const rest = f.cats.dia.find((x) => x.slug === 'restaurantes');
  assert.equal(rest.estado, 'acima');
  assert.equal(rest.delta, 700);
  assert.equal(rest.limite, 600);
  // Pets costuma aparecer (normal 100 ≥ 50) e ainda não apareceu: entra com zero.
  const pets = f.cats.dia.find((x) => x.slug === 'pets');
  assert.equal(pets.valor, 0);
  assert.equal(pets.estado, 'abaixo');
  // De cada R$ 100: 37,5 fixas, 55 dia a dia, 0 guardou, 7,5 sobrou.
  const soma = ['fixas', 'dia', 'guardou', 'sobrou'].reduce((a, k) => a + f.partes[k].cem, 0);
  assert.equal(soma, 100);
  assert.equal(f.partes.dia.cem, 55);
  // Onde mais gastou: pelo nome, juntando maiúsculas.
  assert.equal(f.lugares[0].chave, 'restaurante');
  assert.equal(f.lugares[1].vezes, 2);
  assert.equal(P.pgLugarSub(f.lugares[1]), '2 vezes · dias 4 e 19');
});

test('pgFoiModelo: saiu mais do que entrou → "faltou", sem parte de sobra', () => {
  const lista = [
    t({ categoria: 'receita', valor: 1000 }),
    t({ categoria: 'despesa_fixa', valor: 900, categoriaDespesa: 'moradia' }),
    t({ categoria: 'despesa_variavel', valor: 300, categoriaDespesa: 'lazer' }),
  ];
  const f = P.pgFoiModelo(lista, DEZ, ANO, { hojeYmd: '2027-01-05' });
  assert.equal(f.quando, 'passado');
  assert.equal(f.estourou, true);
  assert.equal(f.faltou, 200);
  assert.equal(f.partes.sobrou.cem, 0);
  assert.equal(f.frase.tipo, 'sem', 'sem meses anteriores não há normal');
});

test('pgFoiModelo: a frase lista as duas maiores altas quando nenhuma domina', () => {
  const lista = [];
  for (let m = 8; m <= 10; m++) {
    lista.push(t({ mes: m, categoria: 'despesa_variavel', valor: 100, categoriaDespesa: 'lazer' }));
    lista.push(
      t({ mes: m, categoria: 'despesa_variavel', valor: 100, categoriaDespesa: 'compras' })
    );
  }
  lista.push(t({ categoria: 'despesa_variavel', valor: 300, categoriaDespesa: 'lazer' }));
  lista.push(t({ categoria: 'despesa_variavel', valor: 250, categoriaDespesa: 'compras' }));
  const f = P.pgFoiModelo(lista, DEZ, ANO, { hojeYmd: '2026-12-20' });
  assert.deepEqual(f.frase.top, ['lazer', 'compras']);
});

// ---- Próximos meses ----

const DRE = [
  { mes: 11, ano: 2026, receita: 5000, despesas: 3000, invFixo: 200 },
  { mes: 0, ano: 2027, receita: 5000, despesas: 2600, invFixo: 200 },
  { mes: 1, ano: 2027, receita: 5000, despesas: 2000, invFixo: 200 },
  { mes: 2, ano: 2027, receita: 0, despesas: 0 },
];

test('pgProxSerie: o dia a dia entra pelo normal só nos meses que vêm', () => {
  const lista = [
    t({ categoria: 'despesa_fixa', valor: 2000, categoriaDespesa: 'moradia' }),
    t({ categoria: 'despesa_variavel', valor: 1000, categoriaDespesa: 'alimentacao' }),
    t({ mes: 0, ano: 2027, categoria: 'despesa_fixa', valor: 2000, categoriaDespesa: 'moradia' }),
    t({
      mes: 0,
      ano: 2027,
      categoria: 'cartao_credito',
      valor: 600,
      descricao: 'Mercado',
      categoriaDespesa: 'alimentacao',
    }),
    t({ mes: 1, ano: 2027, categoria: 'despesa_fixa', valor: 2000, categoriaDespesa: 'moradia' }),
  ];
  const s = P.pgProxSerie(DRE, lista, { idxHoje: 0, contarDia: true, normalDia: 1500 });
  assert.equal(s[0].estimado, 0, 'o mês de hoje fica como está lançado');
  assert.equal(s[0].sobra, 5000 - 3000 - 200);
  assert.equal(s[1].dia, 600);
  assert.equal(s[1].cartao, 600);
  assert.equal(s[1].estimado, 900, 'o normal menos o que já está lançado');
  assert.equal(s[1].sobra, 5000 - 2600 - 200 - 900);
  assert.equal(s[2].estimado, 1500);
  assert.equal(s[3].vazio, true, 'mês sem nada lançado não é "falta dinheiro"');
  assert.equal(s[3].estimado, 0);
  const sem = P.pgProxSerie(DRE, lista, { idxHoje: 0, contarDia: false, normalDia: 1500 });
  assert.equal(sem[2].estimado, 0);
  assert.equal(sem[2].sobra, 2800);
});

test('pgProxMarcas: a fatura do mês que vem e o que muda, um número por mês', () => {
  const serie = [
    { mes: 11, ano: 2026, cartao: 0 },
    { mes: 0, ano: 2027, cartao: 525 },
    { mes: 1, ano: 2027, cartao: 0 },
    { mes: 6, ano: 2027, cartao: 0 },
  ];
  const marcas = P.pgProxMarcas(
    serie,
    [
      { mes: 1, ano: 2027, titulo: 'Acaba Academia', valor: 100 },
      { mes: 1, ano: 2027, titulo: 'Acaba Streaming', valor: 85 },
      { mes: 6, ano: 2027, titulo: 'Acaba a parcela de Notebook', valor: 390 },
      { mes: 11, ano: 2026, titulo: 'Mês de hoje não marca', valor: 1 },
      { mes: 3, ano: 2030, titulo: 'Fora da janela', valor: 1 },
    ],
    0
  );
  assert.deepEqual(
    marcas.map((m) => [m.n, m.i, m.itens.join(' / '), m.valor]),
    [
      [1, 1, 'chega a fatura com as compras de dezembro', -525],
      [2, 2, 'acaba Academia / acaba Streaming', 185],
      [3, 3, 'acaba a parcela de Notebook', 390],
    ]
  );
  // Fatura pequena não vira marcador.
  serie[1].cartao = 120;
  assert.equal(P.pgProxMarcas(serie, [], 0).length, 0);
});

test('pgQuandoDa: juntando e parcelando, com o mês que trava', () => {
  const sobras = [182, 1138, 1323, 1323, 1323, 1323, 1323, 1713, 1713, 1713, 1713, 1713];
  const q = P.pgQuandoDa(sobras, 3000, 10);
  assert.equal(q.juntando.idx, 3, 'dá em março, juntando');
  assert.equal(q.juntando.porMes, 750);
  assert.equal(q.parcelado.inicio, 1);
  assert.equal(q.parcelado.parcela, 300);
  assert.equal(q.parcelado.folga, 838);

  const apertado = P.pgQuandoDa([0, 100, 500, 500, 500], 600, 2);
  assert.equal(apertado.parcelado.inicio, 2);
  assert.equal(apertado.parcelado.trava, 1, 'o mês que vem não cobre a parcela');
  assert.equal(apertado.parcelado.folga, 200);

  const nunca = P.pgQuandoDa([10, 10, 10], 5000, 10);
  assert.equal(nunca.juntando.idx, -1);
  assert.equal(nunca.parcelado.inicio, -1);
  assert.equal(P.pgQuandoDa([100], 0), null);
});

test('pgSonhosRitmo: um sonho de cada vez, do prazo mais perto; com plano chega no prazo', () => {
  const hojeK = 2026 * 12 + 11;
  const r = P.pgSonhosRitmo(
    [
      { id: 'carro', nome: 'Carro', valorTotal: 2000, valorAtual: 500, dataFim: '2027-05-01' },
      { id: 'viagem', nome: 'Viagem', valorTotal: 1000, valorAtual: 0, dataFim: '2027-05-01' },
      {
        id: 'casa',
        nome: 'Casa',
        valorTotal: 9000,
        valorAtual: 0,
        dataFim: '2030-01-01',
        planoVinculado: 'p1',
      },
      { id: 'feito', nome: 'Feito', valorTotal: 100, valorAtual: 100 },
    ],
    500,
    hojeK
  );
  assert.deepEqual(
    r.map((x) => [x.id, x.chegaK - hojeK, x.prazoK - hojeK, x.noPlano]),
    [
      ['carro', 3, 5, false],
      ['viagem', 5, 5, false],
      ['casa', 37, 37, true],
    ]
  );
  assert.equal(r[0].atraso, -2);
  assert.equal(P.pgAtrasoTxt(r[0].atraso), 'no prazo');
  assert.equal(P.pgAtrasoTxt(1), '1 mês depois');
  assert.equal(P.pgAtrasoTxt(7), '7 meses depois');
  assert.equal(P.pgAtrasoTxt(26), '2 anos depois');
  // Sem sobra, o sonho sem plano não chega.
  assert.equal(P.pgSonhosRitmo([{ valorTotal: 10, valorAtual: 0 }], 0, hojeK)[0].chegaK, null);
});

test('pgMesDaData: "2027-05-01" é maio, em qualquer fuso', () => {
  assert.equal(P.pgMesDaData('2027-05-01'), 2027 * 12 + 4);
  assert.equal(P.pgMesDaData('2027-05-01T00:00:00.000Z'), 2027 * 12 + 4);
  assert.equal(P.pgMesDaData(''), null);
  assert.equal(P.pgMesDaData('xx'), null);
});

// ---- Lançamentos ----

test('pgTipoBate: "saida" junta despesa e cartão; "guarda", investimento e sonho', () => {
  assert.equal(P.pgTipoBate('todos', 'receita'), true);
  assert.equal(P.pgTipoBate('', 'cartao'), true);
  assert.equal(P.pgTipoBate('saida', 'despesa'), true);
  assert.equal(P.pgTipoBate('saida', 'cartao'), true);
  assert.equal(P.pgTipoBate('saida', 'receita'), false);
  assert.equal(P.pgTipoBate('guarda', 'sonho'), true);
  assert.equal(P.pgTipoBate('guarda', 'investimento'), true);
  assert.equal(P.pgTipoBate('guarda', 'despesa'), false);
  assert.equal(P.pgTipoBate('receita', 'receita'), true);
});

test('pgSugerirCategoria: primeiro o histórico do mesmo nome, depois as palavras', () => {
  const lista = [
    t({ descricao: 'Padaria do Zé', categoriaDespesa: 'alimentacao' }),
    t({ descricao: 'padaria do ze', categoriaDespesa: 'alimentacao' }),
    t({ descricao: 'Padaria do Zé', categoriaDespesa: 'lazer' }),
  ];
  assert.deepEqual(P.pgSugerirCategoria('PADARIA DO ZÉ', lista), {
    v: 'alimentacao',
    origem: 'historico',
  });
  globalThis.AppliqueiCategoriasPalavras = {
    sugerir: (txt) => (/uber/.test(txt) ? 'transporte' : null),
  };
  try {
    assert.deepEqual(P.pgSugerirCategoria('Uber centro', lista), {
      v: 'transporte',
      origem: 'palavra',
    });
    assert.equal(P.pgSugerirCategoria('xpto', lista), null);
  } finally {
    delete globalThis.AppliqueiCategoriasPalavras;
  }
  assert.equal(P.pgSugerirCategoria('', lista), null);
});

test('pgArrumar: sem categoria e repetido (mesmo nome, valor e dia), com dispensa', () => {
  const lista = [
    t({ id: 'a', categoria: 'despesa_variavel', valor: 18.5, descricao: 'Padaria' }),
    t({
      id: 'b',
      categoria: 'despesa_variavel',
      valor: 23.4,
      descricao: 'Uber',
      categoriaDespesa: 'transporte',
      dataVencimento: '2026-12-12',
    }),
    t({
      id: 'c',
      categoria: 'despesa_variavel',
      valor: 23.4,
      descricao: 'uber',
      categoriaDespesa: 'transporte',
      dataVencimento: '2026-12-12',
    }),
    t({
      id: 'd',
      categoria: 'despesa_variavel',
      valor: 23.4,
      descricao: 'Uber',
      categoriaDespesa: 'transporte',
      dataVencimento: '2026-12-13',
    }),
    t({ id: 'e', categoria: 'receita', valor: 10, descricao: 'Pix' }),
    t({
      id: 'f',
      mes: 10,
      categoria: 'despesa_variavel',
      valor: 18.5,
      descricao: 'Padaria',
      categoriaDespesa: 'alimentacao',
    }),
  ];
  const r = P.pgArrumar(lista, DEZ, ANO);
  assert.deepEqual(
    r.semCategoria.map((x) => [x.t.id, x.sugestao && x.sugestao.v]),
    [['a', 'alimentacao']]
  );
  assert.deepEqual(
    r.repetidos.map((x) => x.chave),
    ['b|c']
  );
  const dispensado = P.pgArrumar(lista, DEZ, ANO, { dispensados: { 'b|c': 1 } });
  assert.equal(dispensado.repetidos.length, 0);
});

test('pgBuscaContar: mês anterior e todos os meses até hoje, sem transferências', () => {
  const lista = [
    t({ descricao: 'Mercado Extra', valor: 100 }),
    t({ mes: 10, descricao: 'mercado', valor: 50 }),
    t({ mes: 10, descricao: 'Mercado (1/3)', valor: 30 }),
    t({ mes: 9, descricao: 'Mércado', valor: 20 }),
    t({ mes: 0, ano: 2027, descricao: 'Mercado', valor: 999 }),
    t({ mes: 10, descricao: 'Mercado', categoria: 'transferencia_saida', valor: 5000 }),
    t({ descricao: 'Farmácia', valor: 70 }),
  ];
  const r = P.pgBuscaContar(lista, 'mercado', DEZ, ANO, 2026 * 12 + 11);
  assert.deepEqual([r.anterior.mes, r.anterior.n, r.anterior.total], [10, 2, 80]);
  assert.equal(r.todos.n, 4, 'janeiro ainda não veio');
  assert.equal(r.todos.total, 200);
  assert.deepEqual(
    r.todos.meses.map((m) => [m.mes, m.n]),
    [
      [11, 1],
      [10, 2],
      [9, 1],
    ]
  );
  assert.equal(
    P.pgBuscaContar(lista, 'mercado', DEZ, ANO).todos.n,
    5,
    'sem limite, conta o futuro'
  );
  assert.equal(P.pgBuscaContar(lista, '', DEZ, ANO).todos.n, 0);
});

test('formatos e passos', () => {
  assert.equal(P.pgRedondo(1232.4), 'R$ 1.232');
  assert.equal(P.pgRedondo(-220), '−R$ 220');
  assert.equal(P.pgSinal(718), '+R$ 718');
  assert.equal(P.pgSinal(-77.4), '−R$ 77');
  assert.equal(P.pgNormalizar('  Ação  Já (2/10) '), 'acao ja');
  assert.equal(P.pgPasso(120), 10);
  assert.equal(P.pgPasso(800), 50);
  assert.equal(P.pgPasso(2500), 100);
  assert.equal(P.pgTeto10(491), 500);
  assert.equal(P.pgTeto10(500), 500);
  assert.equal(P.pgTeto10(0), 0);
  assert.equal(
    P.pgDiaDe({ categoria: 'despesa_fixa', dataVencimento: '2026-12-10' }),
    '2026-12-10'
  );
  assert.equal(
    P.pgDiaDe({ categoria: 'cartao_credito', dataVencimento: '2027-01-10', data: '2026-12-08' }),
    '2026-12-08'
  );
});
