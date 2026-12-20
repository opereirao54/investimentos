'use strict';

// As lentes da Carteira sugerida no celular.
//
// Antes elas eram um trilho de chips que rolava de lado, e o trilho pedia uma
// regra própria (margem negativa + largura compensada) para não deixar uma
// faixa vazia à direita — relato real, só nessa tela. Desde a Carteira numa
// tela só (Dez/2026) não há trilho no celular: o cabeçalho do computador some
// e as lentes viram uma lista de opções, uma embaixo da outra, na folha
// "Por que esses ativos?". O que fica travado aqui é que o trilho não volte
// para o celular sem a regra que o fazia caber, e que a lista cubra todas.

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const ROOT = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'Appliquei_v13.0.html'), 'utf8');
const MOB = fs.readFileSync(path.join(ROOT, 'web/appliquei-mobile.js'), 'utf8');

test('no celular o trilho de lentes do computador não aparece', () => {
  // O trilho mora no cabeçalho da seleção; o celular esconde o cabeçalho.
  const ini = HTML.indexOf('id="cartMotorWrap"');
  const cab = HTML.slice(ini, HTML.indexOf('id="cartMobPlano"', ini));
  assert.match(cab, /class="cart-selecao-header"[\s\S]*id="cartMotorLentes"/);
  const blocoMovel = HTML.slice(HTML.indexOf('Carteira numa tela (Dez/2026)'));
  const regra = blocoMovel.slice(0, blocoMovel.indexOf('{ display: none !important; }'));
  assert.match(
    regra,
    /#carteira \.cart-selecao-header/,
    'o cabeçalho com o trilho voltou ao celular'
  );
});

test('as lentes do celular são uma lista, com todas as lentes do motor', () => {
  const i = MOB.indexOf('function mobCartPorque');
  const fn = MOB.slice(i, MOB.indexOf('\nfunction ', i + 10));
  assert.match(fn, /Object\.keys\(MOTOR_LENTES\)/, 'a lista precisa vir das lentes do motor');
  assert.match(fn, /role="radio"/, 'uma escolha só, como no computador');
  assert.match(fn, /mobCartLente\(/);
  assert.match(MOB, /function mobCartLente\(id\)[\s\S]{0,400}cartTrocarLente\(/);
});
