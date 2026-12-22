'use strict';

// O histórico de aportes de um sonho dava id aos aportes antigos (sem id) e
// GRAVAVA appliquei_sonhos no meio do desenho da tela. Cada aparelho subia a
// chave só por abrir Meus sonhos, disputando com a cópia que vinha da nuvem —
// o mesmo tipo de escrita fora de hora que apagou dados em 21/12/2026
// (DIAGNOSTICO-SYNC.md). O id agora é dado em memória, no boot e no render.

const test = require('node:test');
const assert = require('node:assert/strict');
const { carregarApp, ORDEM_CONTROLE } = require('./_harness-integracao.js');

const ORDEM = ORDEM_CONTROLE.concat(['web/appliquei-sonhos.js']);

function sonhoComAportesAntigos() {
  return {
    id: 'sonho_carro',
    nome: 'Carro',
    valorTotal: 40000,
    valorAtual: 700,
    prazoMeses: 24,
    mesesRestantes: 20,
    aportes: [
      { valor: 500, data: '2026-10-05T12:00:00.000Z', tipo: 'inicial' },
      { valor: 200, data: '2026-11-05T12:00:00.000Z' },
    ],
  };
}

test('o render do histórico de aportes não grava nada', () => {
  const s = carregarApp({}, ORDEM);
  const sonho = sonhoComAportesAntigos();
  s.sonhos = [sonho];
  const gravadas = [];
  const set = s.localStorage.setItem.bind(s.localStorage);
  s.localStorage.setItem = (k, v) => {
    gravadas.push(k);
    set(k, v);
  };
  const html = s.renderHistoricoAportesSonho(sonho);
  assert.ok(html.length > 0, 'o histórico é desenhado');
  assert.deepEqual(gravadas, [], 'nenhuma chave gravada ao desenhar');
  assert.deepEqual(
    sonho.aportes.map((a) => a.id),
    ['aporte_legacy_sonho_carro_0', 'aporte_legacy_sonho_carro_1'],
    'os aportes antigos ganham o id em memória, para editar e excluir'
  );
});

test('o id dos aportes antigos é o mesmo em qualquer aparelho e não troca o que já tem id', () => {
  const s = carregarApp({}, ORDEM);
  const a = [sonhoComAportesAntigos()];
  const b = [sonhoComAportesAntigos()];
  b[0].aportes[1].id = 'aporte_ja_tinha';
  s.garantirIdsDosAportes(a);
  s.garantirIdsDosAportes(b);
  assert.equal(a[0].aportes[0].id, b[0].aportes[0].id);
  assert.equal(b[0].aportes[1].id, 'aporte_ja_tinha');
});

test('os aportes antigos já chegam com id no boot, sem gravar', () => {
  const sonho = sonhoComAportesAntigos();
  const s = carregarApp({}, ORDEM, {
    storage: { appliquei_sonhos: JSON.stringify([sonho]) },
    manterEstado: true,
  });
  assert.deepEqual(
    s.sonhos[0].aportes.map((x) => x.id),
    ['aporte_legacy_sonho_carro_0', 'aporte_legacy_sonho_carro_1']
  );
  const salvo = JSON.parse(s.localStorage.getItem('appliquei_sonhos'));
  assert.equal(salvo[0].aportes[0].id, undefined, 'o boot não regrava a chave');
});
