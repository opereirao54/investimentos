'use strict';

// Painel "Assinaturas e contas fixas" — insightsAssinaturas() em
// web/appliquei-insights.js.
//
// O que estes testes protegem:
//
// 1. A LISTA SÓ TEM O QUE SE REPETE DE VERDADE. Mercado e combustível se
//    repetem todo mês, mas nunca no mesmo valor; numa lista chamada
//    "assinaturas" eles seriam o erro mais visível do painel.
// 2. PARCELA NÃO É ASSINATURA. "Notebook (3/10)" tem valor fixo e cai todo
//    mês, mas acaba — somá-lo ao custo anual das assinaturas mentiria.
// 3. A ASSINATURA ESQUECIDA APARECE. O que se repete no mesmo preço e não foi
//    marcado como fixo entra, marcado como "percebida".
// 4. O que foi cancelado sai. Sem cobrança no mês nem no anterior, não entra.

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../web/appliquei-insights.js');

const REF = { ano: 2026, mes: 8 }; // setembro/2026

let seq = 0;
function lanc(desc, valor, mes, extra) {
  return Object.assign(
    {
      id: 'l' + seq++,
      descricao: desc,
      valor: valor,
      ano: 2026,
      mes: mes,
      categoria: 'despesa_variavel',
      categoriaDespesa: 'outros',
    },
    extra || {}
  );
}

/** Um lançamento por mês, de `de` até `ate` (meses 0-based de 2026). */
function serie(desc, valor, de, ate, extra) {
  const out = [];
  for (let m = de; m <= ate; m++) {
    const v = typeof valor === 'function' ? valor(m) : valor;
    out.push(lanc(desc, v, m, extra));
  }
  return out;
}

function nomes(r) {
  return r.itens.map((i) => i.rotulo).sort();
}

test('não modifica as transações recebidas e tolera entrada malformada', () => {
  const base = serie('Spotify', 21.9, 3, 8, { categoria: 'cartao_credito' });
  const antes = JSON.parse(JSON.stringify(base));
  M.assinaturas(base, REF);
  assert.deepEqual(base, antes);
  for (const e of [null, undefined, [], [null], [{}], [{ valor: 'x' }]]) {
    assert.doesNotThrow(() => M.assinaturas(e, REF));
  }
});

test('assinatura no cartão não marcada como fixa aparece como percebida', () => {
  const r = M.assinaturas(serie('Spotify', 21.9, 3, 8, { categoria: 'cartao_credito' }), REF);
  assert.equal(r.itens.length, 1);
  const it = r.itens[0];
  assert.equal(it.tipo, 'assinatura');
  assert.equal(it.origem, 'percebida');
  assert.equal(it.valorMensal, 21.9);
  assert.ok(Math.abs(it.anual - 262.8) < 1e-9);
  assert.equal(it.noCartao, true);
  assert.equal(it.desde, '2026-04');
  assert.equal(r.percebidas, 1);
  assert.ok(Math.abs(r.assinaturas.mensal - 21.9) < 1e-9);
});

test('mercado e combustível se repetem, mas não no mesmo valor: ficam de fora', () => {
  const base = []
    .concat(serie('Combustível', (m) => 250 + (m % 3) * 30, 2, 8))
    .concat(serie('Mercado', (m) => 600 + m * 7, 2, 8))
    .concat(serie('Mercado', (m) => 520 - m * 5, 2, 8));
  const r = M.assinaturas(base, REF);
  assert.deepEqual(r.itens, []);
});

test('parcela de compra fica de fora, mesmo marcada no mesmo grupo', () => {
  const base = [];
  for (let p = 0; p < 6; p++) {
    base.push(
      lanc('Notebook (' + (p + 1) + '/10)', 389.9, 3 + p, {
        categoria: 'cartao_credito',
        groupId: 'g_note',
      })
    );
  }
  assert.deepEqual(M.assinaturas(base, REF).itens, []);
});

test('despesa fixa declarada entra como conta fixa, mesmo com valor que varia', () => {
  const base = []
    .concat(serie('Aluguel', 2300, 0, 11, { categoria: 'despesa_fixa', groupId: 'g_alug' }))
    .concat(serie('Conta de luz', (m) => 150 + (m % 4) * 20, 2, 8, { categoria: 'despesa_fixa' }));
  const r = M.assinaturas(base, REF);
  assert.deepEqual(nomes(r), ['Aluguel', 'Conta de luz']);
  const alug = r.itens.find((i) => i.rotulo === 'Aluguel');
  assert.equal(alug.tipo, 'conta_fixa');
  assert.equal(alug.origem, 'declarada');
  assert.equal(alug.valorMensal, 2300);
  // Lançada até dezembro, mas a corrida conta só até o mês de referência.
  assert.equal(alug.ultima, '2026-09');
  const luz = r.itens.find((i) => i.rotulo === 'Conta de luz');
  assert.equal(luz.varia, true);
  assert.equal(r.assinaturas.qtd, 0);
  assert.equal(r.contas.qtd, 2);
});

test('fixo do cartão, categoria de assinaturas ou nome conhecido viram assinatura', () => {
  const base = []
    .concat(
      serie('Academia', 129, 6, 8, {
        categoria: 'cartao_credito',
        cartaoFixoMensal: true,
        groupId: 'g_acad',
      })
    )
    .concat(
      serie('Clube do livro', 49.9, 6, 8, { categoria: 'despesa_fixa', categoriaDespesa: 'lazer' })
    )
    .concat(serie('NETFLIX.COM', 44.9, 6, 8, { categoria: 'despesa_fixa' }))
    .concat(serie('Plano de saúde', 389, 6, 8, { categoria: 'despesa_fixa', groupId: 'g_ps' }));
  const r = M.assinaturas(base, REF);
  const tipo = Object.fromEntries(r.itens.map((i) => [i.rotulo, i.tipo]));
  assert.deepEqual(tipo, {
    Academia: 'assinatura',
    'Clube do livro': 'assinatura',
    'NETFLIX.COM': 'assinatura',
    'Plano de saúde': 'conta_fixa',
  });
  assert.ok(Math.abs(r.assinaturas.mensal - (129 + 49.9 + 44.9)) < 1e-9);
  assert.ok(Math.abs(r.contas.mensal - 389) < 1e-9);
});

test('cancelada: sem cobrança no mês nem no anterior, sai da lista', () => {
  const r = M.assinaturas(serie('Spotify', 21.9, 1, 6, { categoria: 'cartao_credito' }), REF);
  assert.deepEqual(r.itens, []);
});

test('ainda não cobrou neste mês, mas cobrou no anterior: continua na lista', () => {
  const r = M.assinaturas(serie('Spotify', 21.9, 3, 7, { categoria: 'cartao_credito' }), REF);
  assert.equal(r.itens.length, 1);
  assert.equal(r.itens[0].ultima, '2026-08');
});

test('percebida exige meses seguidos: dois meses não bastam', () => {
  const r = M.assinaturas(serie('Spotify', 21.9, 7, 8, { categoria: 'cartao_credito' }), REF);
  assert.deepEqual(r.itens, []);
});

test('o que aparece duas vezes por mês não é assinatura percebida', () => {
  const base = [].concat(serie('Padaria', 30, 3, 8)).concat(serie('Padaria', 30, 3, 8));
  assert.deepEqual(M.assinaturas(base, REF).itens, []);
});

test('reajuste sustentado: entra com o preço novo e o aponta', () => {
  const base = serie('Spotify', (m) => (m >= 7 ? 23.9 : 21.9), 2, 8, {
    categoria: 'cartao_credito',
  });
  // Abaixo do piso de R$ 5 o detector de reajuste cala; o painel continua
  // listando a assinatura (dois patamares são aceitos).
  const r = M.assinaturas(base, REF);
  assert.equal(r.itens.length, 1);
  assert.equal(r.itens[0].valorMensal, 23.9);
  assert.equal(r.itens[0].reajuste, null);

  const caro = serie('Streaming', (m) => (m >= 7 ? 59.9 : 44.9), 2, 8, {
    categoria: 'cartao_credito',
  });
  const r2 = M.assinaturas(caro, REF);
  assert.equal(r2.itens[0].valorMensal, 59.9);
  assert.ok(r2.itens[0].reajuste);
  assert.equal(r2.itens[0].reajuste.anterior, 44.9);
});

test('cobrança em dobro no mês: continua listada, com o valor de uma, e é apontada', () => {
  const base = serie('Spotify', 21.9, 2, 8, { categoria: 'cartao_credito' }).concat([
    lanc('Spotify', 21.9, 8, { categoria: 'cartao_credito' }),
  ]);
  const r = M.assinaturas(base, REF);
  assert.equal(r.itens.length, 1);
  assert.equal(r.itens[0].valorMensal, 21.9);
  assert.ok(r.itens[0].duplicada);
  assert.equal(r.itens[0].duplicada.ocorrencias, 2);
});

test('três patamares de preço já não é assinatura', () => {
  const base = serie('Assinatura misteriosa', (m) => [30, 30, 40, 40, 50, 50, 60][m - 2], 2, 8, {
    categoria: 'cartao_credito',
  });
  assert.deepEqual(M.assinaturas(base, REF).itens, []);
});

test('nome conhecido casa por palavra inteira, não por pedaço', () => {
  const base = serie('Maxima Farma', 19.9, 3, 8, { categoria: 'cartao_credito' });
  const r = M.assinaturas(base, REF);
  assert.equal(r.itens.length, 1);
  assert.equal(r.itens[0].tipo, 'conta_fixa');
});

test('ordena por valor e soma os blocos separadamente', () => {
  const base = []
    .concat(serie('Spotify', 21.9, 3, 8, { categoria: 'cartao_credito' }))
    .concat(serie('Netflix', 44.9, 3, 8, { categoria: 'cartao_credito' }))
    .concat(serie('Aluguel', 2300, 3, 8, { categoria: 'despesa_fixa', groupId: 'g' }));
  const r = M.assinaturas(base, REF);
  assert.deepEqual(
    r.itens.map((i) => i.rotulo),
    ['Aluguel', 'Netflix', 'Spotify']
  );
  assert.ok(Math.abs(r.mensal - (2300 + 44.9 + 21.9)) < 1e-9);
  assert.ok(Math.abs(r.anual - r.mensal * 12) < 1e-9);
});
