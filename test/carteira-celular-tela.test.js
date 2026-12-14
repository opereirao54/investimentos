'use strict';

// Carteira no celular numa tela só (Dez/2026).
//
// A tela do celular deixou de ser o computador empilhado: mostra a resposta
// do mês, as classes e três perguntas, e cada coisa abre numa folha. Os
// blocos do computador (ranking, simulação, critérios, aviso de risco) não
// foram reescritos: eles MUDAM DE LUGAR para dentro da folha e voltam quando
// ela fecha. O que este arquivo trava:
//   - a costura com os blocos do computador (seletores que existem, CSS que
//     só esconde o bloco no lugar original, devolução ao fechar);
//   - as regras novas da aba: perfil a partir das respostas, uma resposta
//     mudada sem refazer o questionário, os botões − e + da divisão, a
//     projeção em dinheiro de hoje e os dados de exemplo do /demo;
//   - nenhum botão chamando função que não existe.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'Appliquei_v13.0.html'), 'utf8');
const MOB = fs.readFileSync(path.join(ROOT, 'web/appliquei-mobile.js'), 'utf8');
const CART = fs.readFileSync(path.join(ROOT, 'web/appliquei-aba-carteira-recomendada.js'), 'utf8');

/** Recorta o corpo de uma função top-level pelo balanço de chaves. */
function corpo(fonte, nome) {
  const m = new RegExp(`(async\\s+)?function ${nome}\\s*\\(`).exec(fonte);
  if (!m) return null;
  const abre = fonte.indexOf('{', m.index);
  let nivel = 0;
  for (let i = abre; i < fonte.length; i++) {
    if (fonte[i] === '{') nivel++;
    else if (fonte[i] === '}') {
      nivel--;
      if (nivel === 0) return fonte.slice(m.index, i + 1);
    }
  }
  return null;
}

/** Motor + aba num contexto próprio, com o mínimo de DOM que o topo pede. */
function carregar(extras) {
  const el = () => ({
    innerHTML: '',
    textContent: '',
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {},
    getAttribute: () => null,
    removeAttribute() {},
  });
  const ctx = {
    document: {
      getElementById: el,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: el,
    },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    console: { log() {}, warn() {}, error() {}, info() {} },
    setTimeout,
    clearTimeout,
    Promise,
    fetch: async () => ({ ok: false, json: async () => ({}) }),
    formatarMoeda: (v) => 'R$ ' + Number(v || 0).toFixed(2),
    mostrarToast() {},
  };
  Object.assign(ctx, extras || {});
  ctx.window = ctx;
  vm.createContext(ctx);
  const utils = fs.readFileSync(path.join(ROOT, 'web/appliquei-utils.js'), 'utf8');
  vm.runInContext(utils.slice(utils.indexOf('var TINTA_CLARA')), ctx);
  for (const f of [
    'web/appliquei-motor-carteira.js',
    'web/appliquei-aba-carteira-recomendada.js',
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  return { ctx, run: (code) => vm.runInContext(code, ctx) };
}

// ---------------------------------------------------------------------------
// Os blocos do computador dentro das folhas
// ---------------------------------------------------------------------------

test('cada bloco que a folha hospeda existe na aba do computador', () => {
  const lista = corpo(MOB, '_mobCartBloco') && MOB.slice(MOB.indexOf('var MOB_CART_BLOCOS'));
  const objeto = lista.slice(0, lista.indexOf('};'));
  const seletores = [...objeto.matchAll(/:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(seletores.length >= 7, 'a lista de blocos encolheu: ' + seletores.join(', '));
  for (const sel of seletores) {
    // O último id do seletor é o elemento movido; a classe, quando não há id.
    const ids = [...sel.matchAll(/#([\w-]+)/g)].map((m) => m[1]);
    for (const id of ids) assert.ok(HTML.includes(`id="${id}"`), `${sel}: #${id} sumiu do HTML`);
    const cls = (sel.match(/\.([\w-]+)$/) || [])[1];
    if (cls) assert.ok(HTML.includes(cls), `${sel}: .${cls} sumiu do HTML`);
  }
});

test('o CSS do celular só esconde os blocos no lugar original, não dentro da folha', () => {
  // Se a regra perder o ">" o bloco some também dentro da folha, e o ranking
  // (ou o aviso de risco) deixa de existir no celular sem nenhum erro.
  for (const regra of [
    '#cartMotorWrap > #cartMotorRanking',
    '#cartMotorWrap > #cartMotorStatus',
    '#cartMotorWrap > .cart-motor-sub',
    '#cartMotorWrap > .cart-sim-disclaimer',
  ]) {
    assert.ok(HTML.includes(regra), 'regra de esconder sem o filho direto: ' + regra);
  }
  assert.doesNotMatch(
    HTML,
    /^\s*#cartRiscoBloco\s*[,{]/m,
    'o aviso de risco não pode sumir em qualquer lugar'
  );
});

test('fechar a folha devolve os blocos ao lugar deles', () => {
  for (const fn of ['mobFolhaFechar', 'mobFolhaAbrir']) {
    assert.match(corpo(MOB, fn), /_mobCartGuardarBlocos\(\)/, fn + ' precisa devolver os blocos');
  }
  // Devolve na ordem inversa: dois blocos do mesmo pai voltam na ordem certa.
  assert.match(corpo(MOB, '_mobCartGuardarBlocos'), /reverse\(\)|\.pop\(\)/);
});

test('nenhum botão da Carteira do celular chama função que não existe', () => {
  const web = fs
    .readdirSync(path.join(ROOT, 'web'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => fs.readFileSync(path.join(ROOT, 'web', f), 'utf8'))
    .join('\n');
  const chamadas = new Set(
    [...MOB.matchAll(/onclick="(?:[^"(]*;\s*)?((?:mobCart|cart)\w+)\(/g)].map((m) => m[1])
  );
  assert.ok(chamadas.size > 15, 'esperava achar os botões das folhas');
  for (const nome of chamadas) {
    assert.match(
      web,
      new RegExp(`function ${nome}\\s*\\(`),
      `onclick chama ${nome}, que não existe`
    );
  }
});

test('o que a tela antiga tinha e saiu não ficou chamado em lugar nenhum', () => {
  const fontes = HTML + MOB + fs.readFileSync(path.join(ROOT, 'e2e/_paridade.js'), 'utf8');
  for (const velho of [
    'mobCartSecao',
    'mobCartAbrirItem',
    'mobCartVerRanking',
    'cartMobAvisos',
    'mobCartRowDados',
  ]) {
    assert.ok(!fontes.includes(velho), velho + ' ainda é citado');
  }
});

test('o aviso de risco no celular: uma linha visível e o texto inteiro a um toque', () => {
  const ini = HTML.indexOf('<section id="carteira"');
  const sec = HTML.slice(ini, HTML.indexOf('<section ', ini + 10)).replace(/\s+/g, ' ');
  const linha = (sec.match(/<p class="mob-wiz cart-risco-linha">(.*?)<\/p>/) || [])[1];
  assert.ok(linha, 'a linha de risco do celular sumiu');
  assert.match(linha, /não é recomendação de investimento/);
  assert.match(linha, /risco de perda/);
  assert.match(linha, /onclick="mobCartRisco\(\)"/);
  assert.match(corpo(MOB, 'mobCartRisco'), /'risco'/, 'a folha precisa hospedar o bloco inteiro');
});

// ---------------------------------------------------------------------------
// Regras novas da aba
// ---------------------------------------------------------------------------

test('o perfil sai das respostas: só o Aumentar patrimônio leva ao Arrojado', () => {
  const { run } = carregar();
  const casos = [
    ['nao_aceito', 'aumentar', 'Conservador'],
    ['ate_15', 'aumentar', 'Moderado'],
    ['acima_25', 'aposentadoria', 'Moderado'],
    ['acima_25', 'aumentar', 'Arrojado'],
  ];
  for (const [tol, obj, esperado] of casos) {
    assert.equal(
      run(`cartPerfilDe(${JSON.stringify(tol)}, ${JSON.stringify(obj)})`),
      esperado,
      tol + '+' + obj
    );
  }
  // Estado salvo antes da tolerância existir: deduz do perfil gravado.
  assert.equal(run("cartToleranciaInferida('Arrojado')"), 'acima_25');
  assert.equal(run('cartToleranciaInferida(null)'), null);
});

test('mudar uma resposta refaz o perfil sem passar pelo questionário', () => {
  const { run } = carregar();
  run(`
    var chamadas = [];
    cartSalvarEstado = function () { chamadas.push('salvar'); };
    cartRenderizarTela = function () { chamadas.push('tela'); };
    cartRenderizarMotor = function () { chamadas.push('motor'); };
    cartEstado.perfil = 'Moderado';
    cartEstado.tolerancia = 'ate_15';
    cartEstado.objetivo = 'aposentadoria';
    cartEstado.capital = 2000;
    cartEstado.lente = 'renda';
  `);
  run("cartAplicarRespostas({ tolerancia: 'acima_25' })");
  assert.equal(run('cartEstado.perfil'), 'Moderado', 'sem o objetivo Aumentar continua Moderado');
  run("cartAplicarRespostas({ objetivo: 'aumentar' })");
  assert.equal(run('cartEstado.perfil'), 'Arrojado');
  assert.equal(run('cartEstado.lente'), null, 'objetivo novo volta à lente do objetivo');
  run('cartAplicarRespostas({ capital: 0 })');
  assert.equal(run('cartEstado.capital'), 2000, 'aporte zero não apaga o aporte');
  assert.ok(run('chamadas').includes('salvar') && run('chamadas').includes('tela'));
});

test('os botões − e + andam de 5 em 5 e param em 0 e 100', () => {
  const { run } = carregar();
  run(`
    var mudou = 0;
    cartCustomMudou = function () { mudou++; };
    var input = { value: '97' };
    var bt = { closest: function () { return { querySelector: function () { return input; } }; } };
  `);
  run('cartCustomPasso(bt, 5)');
  assert.equal(run('input.value'), '100');
  run("input.value = '3'; cartCustomPasso(bt, -5)");
  assert.equal(run('input.value'), '0');
  run("input.value = '40'; cartCustomPasso(bt, 5)");
  assert.equal(run('input.value'), '45');
  assert.equal(run('mudou'), 3, 'cada toque recalcula como o controle deslizante');
  // No computador os botões existem, escondidos: lá ficam os deslizantes.
  assert.match(HTML, /#carteira \.cart-custom-passo-bt \{ display: none; \}/);
});

test('a projeção longa também diz quanto vale em dinheiro de hoje', () => {
  const { run } = carregar();
  assert.equal(run('CART_INFLACAO_PROJECAO'), 0.04);
  assert.equal(run("cartRangeEhProjecao('20y')"), true);
  assert.equal(run("cartRangeEhProjecao('5y')"), false, 'histórico é passado: não desconta');
  const kpis = corpo(CART, 'cartRenderizarSimKpis');
  assert.match(kpis, /const fraseHoje = ehProjecao/);
  assert.match(kpis, /Math\.pow\(1 \+ CART_INFLACAO_PROJECAO, months \/ 12\)/);
});

test('o /demo usa empresas de exemplo, nunca números inventados para ticker real', async () => {
  const { run } = carregar({ __APPLIQUEI_DEMO__: true });
  const dados = await run('cartBuscarDadosMotor()');
  assert.equal(dados.exemplo, true);
  const tickers = Object.keys(dados.fundamentos);
  assert.ok(tickers.length >= 12, 'poucos ativos para um ranking de demonstração');
  for (const t of tickers) {
    assert.match(t, /EXM\d+$|^(BTC|ETH|SOL)$/, t + ' parece um ticker real');
    assert.match(dados.fundamentos[t].fonteRotulo, /Exemplo da demonstração/);
  }
  assert.ok(dados.titulosRf.length > 0, 'a renda fixa da demonstração sumiu');
});

test('fora do /demo a busca nunca devolve os dados de exemplo', async () => {
  const { run } = carregar();
  let dados = null;
  try {
    dados = await run('cartBuscarDadosMotor()');
  } catch {
    // Sem rede no teste a busca real falha: o que importa é não cair no exemplo.
  }
  assert.ok(!dados || !dados.exemplo);
});
