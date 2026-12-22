'use strict';

// "Sumiram lançamentos de entrada, de saída e de cartão que eu tinha feito; a
// conta que eu paguei voltou a aparecer em atraso; os sonhos não aparecem no
// Controle." — relato de 21/12/2026, sem deploy nenhum no intervalo.
//
// Causa (DIAGNOSTICO-SYNC.md, 21/12/2026): todas as transações moram numa
// chave só (futurorico_transacoes) e o servidor decidia por "último rev vence
// a chave INTEIRA". Um aparelho com a cópia velha — o celular que volta do
// segundo plano, ou que abre com a rede lenta — grava qualquer coisa antes de
// puxar a versão nova; o rev dele é o mais novo, e a cópia velha substitui a
// nuvem. O que o outro aparelho lançou nesse meio-tempo some, e o "pago" que
// ele marcou volta a "a pagar".
//
// Estes testes rodam o sync REAL em dois aparelhos contra o /api/sync/push
// REAL (ver test/_harness-sync.js).

const test = require('node:test');
const assert = require('node:assert/strict');
const { aparelho, resetServidor, docServidor, semeado, esperar } = require('./_harness-sync');

const K = 'futurorico_transacoes';
const REV0 = 1_000_000;

function tx(id, extra) {
  return Object.assign(
    { id, descricao: id, valor: 10, categoria: 'despesa_fixa', pago: false },
    extra
  );
}

function noServidor() {
  const d = docServidor();
  return d && d.keys && d.keys[K] ? JSON.parse(d.keys[K]) : [];
}

function ids(lista) {
  return lista.map((t) => t.id).sort();
}

test('celular com cópia velha grava antes de puxar: o que o PC lançou NÃO some', async () => {
  const base = [tx('aluguel'), tx('luz')];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });

  // Os dois aparelhos sincronizaram a mesma versão (REV0).
  const pc = aparelho('pc', { seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }) });
  const cel = aparelho('cel', {
    seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }),
    segurarPull: true, // rede lenta: o get do servidor fica pendurado
  });

  // No PC: abre, puxa, lança o salário e paga o aluguel.
  await pc.entrar();
  pc.gravar(K, [tx('aluguel', { pago: true }), tx('luz'), tx('salario', { categoria: 'receita' })]);
  await pc.enviar();
  assert.deepEqual(ids(noServidor()), ['aluguel', 'luz', 'salario'], 'o PC gravou');

  // No celular (cópia velha, pull ainda pendente): paga a luz.
  await cel.entrar();
  cel.gravar(K, [tx('aluguel'), tx('luz', { pago: true })]);
  await cel.enviar();

  // O pull do celular chega depois.
  await cel.soltarPull();
  await cel.enviar();
  await pc.receberTempoReal();

  const final = noServidor();
  assert.deepEqual(ids(final), ['aluguel', 'luz', 'salario'], 'o salário lançado no PC sumiu');
  const porId = Object.fromEntries(final.map((t) => [t.id, t]));
  assert.equal(porId.aluguel.pago, true, 'o aluguel pago no PC voltou a "a pagar"');
  assert.equal(porId.luz.pago, true, 'a luz paga no celular se perdeu');
  // E o celular termina com a mesma lista do servidor.
  assert.deepEqual(ids(cel.lista(K)), ['aluguel', 'luz', 'salario']);
});

test('celular que volta do segundo plano e paga antes do re-pull não apaga o lançamento do PC', async () => {
  const base = [tx('aluguel'), tx('luz')];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });
  const pc = aparelho('pc', { seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }) });
  const cel = aparelho('cel', { seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }) });
  await cel.entrar(); // abriu de manhã, sincronizado
  await pc.entrar();

  // À tarde, no PC: compra no cartão. O celular estava no bolso (sem tempo-real).
  pc.gravar(K, [...base, tx('compra-cartao', { categoria: 'cartao_credito' })]);
  await pc.enviar();

  // À noite o celular volta e a pessoa toca em "Pagar" antes de o re-pull chegar.
  cel.gravar(K, [tx('aluguel', { pago: true }), tx('luz')]);
  await cel.enviar();
  await cel.voltar();
  await cel.enviar();

  assert.deepEqual(
    ids(noServidor()),
    ['aluguel', 'compra-cartao', 'luz'],
    'a compra do cartão sumiu'
  );
  assert.equal(noServidor().find((t) => t.id === 'aluguel').pago, true);
});

test('excluir de um lado e lançar do outro: a exclusão vale e o lançamento fica', async () => {
  const base = [tx('a'), tx('b'), tx('c')];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });
  const pc = aparelho('pc', { seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }) });
  const cel = aparelho('cel', {
    seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }),
    segurarPull: true,
  });
  await pc.entrar();
  pc.gravar(K, [tx('a'), tx('c')]); // PC excluiu b
  await pc.enviar();

  await cel.entrar();
  cel.gravar(K, [...base, tx('d')]); // celular lançou d
  await cel.enviar();
  await cel.soltarPull();
  await cel.enviar();

  assert.deepEqual(ids(noServidor()), ['a', 'c', 'd']);
});

test('o mesmo lançamento mexido dos dois lados: cada campo fica com quem mexeu nele', async () => {
  const base = [tx('luz', { valor: 100, descricao: 'Luz' })];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });
  const pc = aparelho('pc', { seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }) });
  const cel = aparelho('cel', {
    seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }),
    segurarPull: true,
  });
  await pc.entrar();
  pc.gravar(K, [tx('luz', { valor: 100, descricao: 'Luz', pago: true })]); // pagou no PC
  await pc.enviar();
  await cel.entrar();
  cel.gravar(K, [tx('luz', { valor: 132.5, descricao: 'Luz' })]); // corrigiu o valor no celular
  await cel.enviar();
  await cel.soltarPull();
  await cel.enviar();

  const luz = noServidor()[0];
  assert.equal(luz.pago, true, 'o pagamento feito no PC tem de ficar');
  assert.equal(luz.valor, 132.5, 'o valor corrigido no celular tem de ficar');
});

test('aparelho novo (vazio) que lança antes do primeiro pull não apaga a conta inteira', async () => {
  const base = [tx('a'), tx('b'), tx('c')];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });
  const novo = aparelho('novo', {
    seed: { appliquei_cloud_last_uid: 'u_aparelhos' },
    segurarPull: true,
  });
  await novo.entrar();
  novo.gravar(K, [tx('x')]);
  await novo.enviar();
  await novo.soltarPull();
  await novo.enviar();
  assert.deepEqual(ids(noServidor()), ['a', 'b', 'c', 'x']);
});

test('gravações seguidas do MESMO aparelho não viram conflito com elas mesmas', async () => {
  const base = [tx('a')];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });
  const pc = aparelho('pc', { seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }) });
  await pc.entrar();
  pc.gravar(K, [tx('a'), tx('b')]);
  await pc.enviar();
  pc.gravar(K, [tx('a'), tx('b'), tx('c')]);
  await pc.enviar();
  pc.gravar(K, [tx('a'), tx('c')]); // excluiu b
  await pc.enviar();
  await pc.receberTempoReal();
  assert.deepEqual(ids(noServidor()), ['a', 'c']);
  assert.deepEqual(ids(pc.lista(K)), ['a', 'c']);
  assert.equal(pc.recarregou, 0, 'receber de volta a própria gravação não recarrega a página');
});

test('chave que não é lista (meta, preferência): segue valendo a mais recente', async () => {
  resetServidor({ futurorico_metaVerde: '30' }, { futurorico_metaVerde: REV0 });
  const pc = aparelho('pc', {
    seed: semeado({ futurorico_metaVerde: '30' }, { futurorico_metaVerde: REV0 }),
  });
  const cel = aparelho('cel', {
    seed: semeado({ futurorico_metaVerde: '30' }, { futurorico_metaVerde: REV0 }),
    segurarPull: true,
  });
  await pc.entrar();
  pc.gravar('futurorico_metaVerde', '40');
  await pc.enviar();
  await esperar(5);
  await cel.entrar();
  cel.gravar('futurorico_metaVerde', '50'); // gravou depois: vale o do celular
  await cel.enviar();
  await cel.soltarPull();
  await cel.enviar();
  assert.equal(docServidor().keys.futurorico_metaVerde, '50');
});

test('dois aparelhos gravando no MESMO milissegundo: nenhum dos dois perde', async () => {
  // O rev é o relógio do aparelho. Empatados, o servidor chamava a segunda
  // gravação de "repetição da primeira" e o aparelho a dava por salva.
  const agora = () => 2_000_000;
  const base = [tx('a')];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });
  const pc = aparelho('pc', { agora, seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }) });
  const cel = aparelho('cel', {
    agora,
    seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }),
  });
  await pc.entrar();
  await cel.entrar();
  pc.gravar(K, [...base, tx('do-pc')]);
  cel.gravar(K, [...base, tx('do-cel')]);
  assert.equal(
    JSON.parse(pc.ls('appliquei_cloud_key_revs'))[K],
    JSON.parse(cel.ls('appliquei_cloud_key_revs'))[K],
    'sanity: os dois revs empataram'
  );
  await pc.enviar();
  await cel.enviar();
  await cel.enviar();
  assert.deepEqual(ids(noServidor()), ['a', 'do-cel', 'do-pc']);
});

test('entre aplicar a versão da nuvem e recarregar, o app não grava por cima com a lista velha', async () => {
  const base = [tx('a')];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });
  const pc = aparelho('pc', { seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }) });
  const cel = aparelho('cel', { seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }) });
  await pc.entrar();
  await cel.entrar();
  assert.equal(cel.api.escritaBloqueada(K), false);

  pc.gravar(K, [...base, tx('b')]);
  await pc.enviar();
  await cel.receberTempoReal(); // chega b; a página do celular vai recarregar

  assert.deepEqual(ids(cel.lista(K)), ['a', 'b']);
  assert.equal(
    cel.api.escritaBloqueada(K),
    true,
    'gravação de chave sincronizada bloqueada até o reload'
  );
  assert.equal(
    cel.api.escritaBloqueada('appliquei_auth_convidado'),
    false,
    'estado do login neste aparelho (não sobe) não é bloqueado'
  );
  assert.equal(
    cel.api.escritaBloqueada('appliquei_cloud_key_revs'),
    false,
    'o próprio sync segue gravando'
  );
});

test('visão fresca do servidor: falsa enquanto o pull não respondeu, verdadeira depois', async () => {
  const base = [tx('a')];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });
  const cel = aparelho('cel', {
    seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }),
    segurarPull: true,
  });
  await cel.entrar();
  assert.equal(cel.api.visaoDoServidorFresca(), false);
  await cel.soltarPull();
  assert.equal(cel.api.visaoDoServidorFresca(), true);
});

test('envio recusado por conflito não é reenviado em ciclo antes de mesclar', async () => {
  const base = [tx('a')];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });
  const pc = aparelho('pc', { seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }) });
  const cel = aparelho('cel', {
    seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }),
    segurarPull: true,
  });
  await pc.entrar();
  pc.gravar(K, [...base, tx('b')]);
  await pc.enviar();
  await cel.entrar();
  cel.gravar(K, [...base, tx('c')]);
  await cel.enviar(); // recusado: conflito
  const antes = cel.envios.length;
  await cel.enviar();
  await cel.enviar();
  assert.equal(cel.envios.length, antes, 'sem pull, a mesma base velha não volta a ser enviada');
  await cel.soltarPull();
  await cel.enviar();
  assert.deepEqual(ids(noServidor()), ['a', 'b', 'c']);
});

test('sonhos: aporte novo de cada lado no mesmo sonho fica nos dois (mesclagem aninhada)', async () => {
  const S = 'appliquei_sonhos';
  const sonho = (aportes, extra) =>
    Object.assign({ id: 's1', nome: 'Viagem', valorMeta: 5000, aportes }, extra);
  const base = [sonho([{ id: 'ap1', valor: 100 }])];
  resetServidor({ [S]: JSON.stringify(base) }, { [S]: REV0 });
  const pc = aparelho('pc', { seed: semeado({ [S]: JSON.stringify(base) }, { [S]: REV0 }) });
  const cel = aparelho('cel', {
    seed: semeado({ [S]: JSON.stringify(base) }, { [S]: REV0 }),
    segurarPull: true,
  });
  await pc.entrar();
  pc.gravar(S, [
    sonho([
      { id: 'ap1', valor: 100 },
      { id: 'ap2', valor: 50 },
    ]),
  ]);
  await pc.enviar();
  await cel.entrar();
  cel.gravar(S, [
    sonho(
      [
        { id: 'ap1', valor: 100 },
        { id: 'ap3', valor: 70 },
      ],
      { valorMeta: 6000 }
    ),
  ]);
  await cel.enviar();
  await cel.soltarPull();
  await cel.enviar();
  const final = JSON.parse(docServidor().keys[S])[0];
  assert.deepEqual(
    final.aportes.map((a) => a.id),
    ['ap1', 'ap3', 'ap2']
  );
  assert.equal(final.valorMeta, 6000);
});

test('na volta do segundo plano a visão do servidor só fica fresca depois do re-pull', async () => {
  const base = [tx('a')];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });
  const cel = aparelho('cel', { seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }) });
  await cel.entrar();
  assert.equal(cel.api.visaoDoServidorFresca(), true);
  await cel.esconder();
  assert.equal(cel.api.visaoDoServidorFresca(), false, 'a cópia envelhece no bolso');
  cel.segurarProximoPull();
  await cel.voltar();
  assert.equal(cel.api.visaoDoServidorFresca(), false, 're-pull ainda no ar');
  await cel.soltarPull();
  assert.equal(cel.api.visaoDoServidorFresca(), true);
});

test('envio pendurado (conexão meia-aberta) não trava o sync: passado o teto, a fila anda', async () => {
  let t = 5_000_000;
  const base = [tx('a')];
  resetServidor({ [K]: JSON.stringify(base) }, { [K]: REV0 });
  const cel = aparelho('cel', {
    agora: () => t,
    pendurarFetch: 1,
    seed: semeado({ [K]: JSON.stringify(base) }, { [K]: REV0 }),
  });
  await cel.entrar();
  cel.gravar(K, [...base, tx('b')]);
  await cel.enviar(); // pendura
  t += 1000;
  cel.gravar(K, [...base, tx('b'), tx('c')]);
  await cel.enviar();
  assert.equal(cel.envios.length, 1, 'com o primeiro no ar, o segundo espera');
  t += 25_000;
  await cel.enviar();
  assert.equal(cel.envios.length, 2, 'passado o teto, envia de novo');
  assert.deepEqual(ids(noServidor()), ['a', 'b', 'c']);
});
