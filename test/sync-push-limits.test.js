'use strict';

// Regressão do bug "cadastrei no celular e não gravou no banco", diagnosticado
// em DIAGNOSTICO-SYNC.md.
//
// Causa raiz: /api/sync/push aplicava um teto de 200KB por chave com um
// `return` dentro do forEach. A chave era descartada em SILÊNCIO — não entrava
// em `accepted`, não gerava erro, e o endpoint respondia HTTP 200. Como
// futurorico_transacoes guarda todas as transações num único JSON (354KB numa
// carteira real), TODO push vindo do celular era jogado fora enquanto o app
// exibia "Salvo às HH:MM".
//
// Os dois invariantes que este teste tranca:
//   1. uma chave grande de tamanho realista PERSISTE;
//   2. quando o servidor recusa alguma coisa, ele NOMEIA o que recusou —
//      rejeição silenciosa é o que fez o bug sobreviver a quatro tentativas
//      de correção.

const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');

const M = require('../scripts/lib/mock-billing');
// setup() injeta os mocks de firebase-admin no require.cache; precisa rodar
// ANTES de carregarmos o handler.
M.setup();
const { store, call } = M;
const ROOT = path.resolve(__dirname, '..');
const push = require(path.join(ROOT, 'api/sync/push'));

const UID = 'u_sync';
const TOKEN = 'fake:' + UID + ':sync@test.com';

function reset() {
  store.docs.clear();
  store.docs.set('users/' + UID + '/billing/account', {
    subscriptionStatus: 'ACTIVE',
    lastPaymentStatus: 'CONFIRMED',
    lastPaidAt: Date.now(),
  });
}

function blob(kb) {
  return 'x'.repeat(kb * 1024);
}

function mainDoc() {
  return store.docs.get('users/' + UID + '/data/main');
}

async function send(keys, keyRevs) {
  return call(push, { method: 'POST', body: { idToken: TOKEN, keys, keyRevs } });
}

test('chave de 354KB (tamanho real de futurorico_transacoes) persiste', async () => {
  reset();
  const valor = blob(354);
  const r = await send({ futurorico_transacoes: valor }, { futurorico_transacoes: 1000 });

  assert.equal(r.status, 200);
  assert.equal(r.body.accepted, 1, 'a chave grande tem de ser aceita');
  assert.deepEqual(r.body.rejected, [], 'nada deveria ser recusado');
  assert.equal(
    mainDoc().keys.futurorico_transacoes,
    valor,
    'o valor tem de estar no documento — este é o write que se perdia'
  );
});

test('chave acima do teto é recusada COM motivo, nunca em silêncio', async () => {
  reset();
  const r = await send({ futurorico_transacoes: blob(900) }, { futurorico_transacoes: 1000 });

  assert.equal(r.status, 200);
  assert.equal(r.body.accepted, 0);
  assert.equal(r.body.rejected.length, 1, 'a recusa TEM de ser reportada');
  assert.equal(r.body.rejected[0].key, 'futurorico_transacoes');
  assert.equal(r.body.rejected[0].reason, 'too_large');
  assert.ok(r.body.rejected[0].bytes > 0, 'o tamanho real tem de vir na resposta');
});

test('recusa de uma chave não impede as outras, e diz qual caiu', async () => {
  reset();
  const r = await send(
    { futurorico_transacoes: blob(900), futurorico_cartoes: '[]' },
    { futurorico_transacoes: 1000, futurorico_cartoes: 1000 }
  );

  assert.equal(r.body.accepted, 1);
  assert.equal(mainDoc().keys.futurorico_cartoes, '[]');
  assert.equal(mainDoc().keys.futurorico_transacoes, undefined);
  assert.deepEqual(
    r.body.rejected.map((x) => x.key),
    ['futurorico_transacoes']
  );
});

test('documento cheio recusa a chave em vez de estourar o limite do Firestore', async () => {
  reset();
  // Preenche o documento perto do teto com chaves que este push não toca.
  await send({ futurorico_compras: blob(700) }, { futurorico_compras: 1000 });
  const r = await send({ futurorico_transacoes: blob(400) }, { futurorico_transacoes: 1000 });

  assert.equal(r.body.accepted, 0);
  assert.equal(r.body.rejected.length, 1);
  assert.equal(r.body.rejected[0].reason, 'doc_full');
  assert.ok(r.body.rejected[0].docBytes > 0, 'o tamanho do doc tem de vir na resposta');
});

test('rev antigo conta como stale (LWW normal), não como rejeição', async () => {
  reset();
  await send({ futurorico_cartoes: 'novo' }, { futurorico_cartoes: 2000 });
  const r = await send({ futurorico_cartoes: 'velho' }, { futurorico_cartoes: 1000 });

  assert.equal(r.body.accepted, 0);
  assert.equal(r.body.stale, 1, 'LWW rejeitando rev antigo é comportamento correto');
  assert.deepEqual(r.body.rejected, [], 'stale não é falha — não polui `rejected`');
  assert.equal(mainDoc().keys.futurorico_cartoes, 'novo');

  // Só a contagem esconde o porquê. Os dois revs são o que permite distinguir
  // relógio atrasado de pull que não chegou, sem adivinhação.
  assert.deepEqual(r.body.staleKeys, [
    { key: 'futurorico_cartoes', sentRev: 1000, serverRev: 2000, kind: 'superseded' },
  ]);
});

test('rev IGUAL é duplicata (write gêmeo já gravado), não perda', async () => {
  reset();
  // onLocalWrite dispara SDK e beacon com o MESMO rev; o segundo a chegar
  // encontra curRev === rev. Confundir isso com perda faz o app acusar erro
  // exatamente quando o dado foi salvo — foi o alarme falso que quase entrou.
  await send({ futurorico_cartoes: 'x' }, { futurorico_cartoes: 5000 });
  const r = await send({ futurorico_cartoes: 'x' }, { futurorico_cartoes: 5000 });

  assert.equal(r.body.accepted, 0);
  assert.equal(r.body.staleKeys[0].kind, 'duplicate');
  assert.equal(r.body.staleKeys[0].sentRev, r.body.staleKeys[0].serverRev);
  assert.equal(mainDoc().keys.futurorico_cartoes, 'x', 'o dado está gravado');
});

// ---------------------------------------------------------------------------
// Conflito por base (DIAGNOSTICO-SYNC.md, 21/12/2026 — "sumiram lançamentos
// que eu tinha feito"). Rev maior não prova que o aparelho viu a versão atual:
// o celular com a cópia de ontem manda rev NOVO com o array VELHO. O cliente
// passou a mandar `baseRevs` — o rev do servidor sobre o qual montou a cópia.
// ---------------------------------------------------------------------------

async function sendBase(keys, keyRevs, baseRevs) {
  return call(push, { method: 'POST', body: { idToken: TOKEN, keys, keyRevs, baseRevs } });
}

test('gravação montada sobre base velha é recusada como conflito e NADA é escrito', async () => {
  reset();
  await sendBase(
    { futurorico_transacoes: '[1,2]' },
    { futurorico_transacoes: 2000 },
    { futurorico_transacoes: 0 }
  );
  // O celular viu a versão 1000 (que nunca chegou a existir aqui: base velha)
  // e grava agora, com rev novo.
  const r = await sendBase(
    { futurorico_transacoes: '[1]' },
    { futurorico_transacoes: 9000 },
    { futurorico_transacoes: 1000 }
  );

  assert.equal(r.status, 200);
  assert.equal(r.body.accepted, 0);
  assert.deepEqual(r.body.acceptedKeys, []);
  assert.deepEqual(r.body.conflicts, [
    { key: 'futurorico_transacoes', baseRev: 1000, serverRev: 2000, sentRev: 9000 },
  ]);
  assert.deepEqual(
    r.body.rejected,
    [],
    'conflito não é recusa com perda: o aparelho mescla e reenvia'
  );
  assert.equal(
    mainDoc().keys.futurorico_transacoes,
    '[1,2]',
    'o que o outro aparelho gravou continua lá'
  );
});

test('base atual: gravação aceita e listada em acceptedKeys', async () => {
  reset();
  await sendBase(
    { futurorico_transacoes: '[1]' },
    { futurorico_transacoes: 2000 },
    { futurorico_transacoes: 0 }
  );
  const r = await sendBase(
    { futurorico_transacoes: '[1,2]' },
    { futurorico_transacoes: 3000 },
    { futurorico_transacoes: 2000 }
  );
  assert.deepEqual(r.body.acceptedKeys, ['futurorico_transacoes']);
  assert.deepEqual(r.body.conflicts, []);
  assert.equal(mainDoc().keys.futurorico_transacoes, '[1,2]');
});

test('base 0 (aparelho que nunca viu a chave) não troca a conta inteira pelo que tem', async () => {
  reset();
  await sendBase(
    { futurorico_transacoes: '[1,2,3]' },
    { futurorico_transacoes: 2000 },
    { futurorico_transacoes: 0 }
  );
  const r = await sendBase(
    { futurorico_transacoes: '[9]' },
    { futurorico_transacoes: 5000 },
    { futurorico_transacoes: 0 }
  );
  assert.equal(r.body.conflicts.length, 1);
  assert.equal(mainDoc().keys.futurorico_transacoes, '[1,2,3]');
});

test('rev IGUAL com conteúdo DIFERENTE não é duplicata: dois aparelhos no mesmo milissegundo', async () => {
  reset();
  await sendBase(
    { futurorico_transacoes: '["pc"]' },
    { futurorico_transacoes: 5000 },
    { futurorico_transacoes: 0 }
  );
  const r = await sendBase(
    { futurorico_transacoes: '["cel"]' },
    { futurorico_transacoes: 5000 },
    { futurorico_transacoes: 0 }
  );
  assert.equal(
    r.body.staleKeys.length,
    0,
    'não pode dizer "já está gravado" sobre a gravação do outro'
  );
  assert.equal(r.body.conflicts.length, 1);
  assert.equal(mainDoc().keys.futurorico_transacoes, '["pc"]');
});

test('write gêmeo (mesmo rev, mesmo conteúdo) segue duplicata mesmo com base antiga', async () => {
  reset();
  await sendBase(
    { futurorico_cartoes: 'x' },
    { futurorico_cartoes: 5000 },
    { futurorico_cartoes: 0 }
  );
  // O segundo caminho do mesmo write sai com a base de antes da resposta.
  const r = await sendBase(
    { futurorico_cartoes: 'x' },
    { futurorico_cartoes: 5000 },
    { futurorico_cartoes: 0 }
  );
  assert.deepEqual(r.body.conflicts, []);
  assert.equal(r.body.staleKeys[0].kind, 'duplicate');
});

test('app antigo (sem baseRevs) segue a regra antiga: rev maior vence', async () => {
  reset();
  await send({ futurorico_cartoes: 'a' }, { futurorico_cartoes: 2000 });
  const r = await send({ futurorico_cartoes: 'b' }, { futurorico_cartoes: 3000 });
  assert.equal(r.body.accepted, 1);
  assert.deepEqual(r.body.conflicts, []);
  assert.equal(mainDoc().keys.futurorico_cartoes, 'b');
});

test('baseRevs com valor inválido é recusado pelo schema', async () => {
  reset();
  const r = await sendBase(
    { futurorico_cartoes: 'a' },
    { futurorico_cartoes: 2000 },
    { futurorico_cartoes: -1 }
  );
  assert.equal(r.status, 400);
});

test('segundo push numa chave atualiza só ela (caminho com ponto = campo aninhado, como no Firestore)', async () => {
  reset();
  await sendBase(
    { futurorico_a: '1', futurorico_b: '2' },
    { futurorico_a: 1000, futurorico_b: 1000 },
    {}
  );
  await sendBase({ futurorico_a: '3' }, { futurorico_a: 2000 }, { futurorico_a: 1000 });
  const d = mainDoc();
  assert.deepEqual(d.keys, { futurorico_a: '3', futurorico_b: '2' });
  assert.deepEqual(d.keyRevs, { futurorico_a: 2000, futurorico_b: 1000 });
  assert.ok(!('keys.futurorico_a' in d), 'nenhum campo literal com ponto no nome');
});
