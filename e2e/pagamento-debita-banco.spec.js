'use strict';

// Os fluxos de dinheiro que quebraram em 22/12/2026, dirigidos pela tela do
// celular, como o usuário faz (DIAGNOSTICO-SYNC.md):
//
//   1. "Quitei a conta e não contou no saldo" — conta sem banco, com dois
//      bancos e nenhum principal. A baixa caía em "A reconciliar" e o saldo
//      do banco não mudava.
//   2. A fatura de cartão sem conta pagadora: mesmo efeito.
//   3. "Não consigo excluir o sonho que deu pau" — a parcela de um sonho que
//      sumiu levava a "abra Meus sonhos", e lá não havia sonho.
//
// Os testes de unidade (test/baixa-conta-e-sonho-orfao.test.js) provam as
// regras; este prova que a TELA chega nelas — foi pela tela que o defeito
// apareceu, por um caminho (a folha "de quais meses?") que os testes de
// unidade não percorriam.

const { test, expect } = require('@playwright/test');
const { attachConsoleCollector } = require('./_helpers');

const APP = '/Appliquei_v13.0.html';
const SEM_GATES = '#authGate,#ppBoasVindas,#ppGuia,[id*="rimeirosPassos"]{display:none!important}';

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  timezoneId: 'America/Sao_Paulo',
  locale: 'pt-BR',
});

// Os gráficos vêm de CDN e não estão sob teste.
function semGraficos() {
  const C = function () {
    return { destroy() {}, update() {}, data: { datasets: [] }, options: {} };
  };
  C.register = () => {};
  C.defaults = {
    font: {},
    plugins: { legend: { labels: {} }, tooltip: {} },
    scale: { grid: {}, ticks: {} },
  };
  Object.defineProperty(window, 'Chart', { get: () => C, set: () => {}, configurable: true });
  window.ChartDataLabels = {};
}

// Dois bancos, NENHUM principal (o caso em que a folha vinha em "Não sei
// agora"), um cartão SEM conta pagadora e um sonho que sumiu: as parcelas
// ficaram, o sonho não. Tudo vence HOJE, para o teste não envelhecer.
function semear() {
  if (localStorage.getItem('__e2e_baixa')) return;
  const h = new Date();
  const dd = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + dd(d.getMonth() + 1) + '-' + dd(d.getDate());
  const mesMais = (k) => new Date(h.getFullYear(), h.getMonth() + k, Math.min(h.getDate(), 28));
  const hoje = ymd(h);
  const contas = [
    { id: 'c_nu', nome: 'Nubank', tipo: 'banco', saldoInicial: 5000 },
    { id: 'c_it', nome: 'Itaú', tipo: 'banco', saldoInicial: 2000 },
  ].map((c) => ({ ...c, dataSaldoInicial: h.getFullYear() - 1 + '-01-01', arquivada: false }));
  const conta = (id, descricao, valor, extra) =>
    Object.assign(
      {
        id,
        groupId: 'g_' + id,
        descricao,
        valor,
        categoria: 'despesa_fixa',
        mes: h.getMonth(),
        ano: h.getFullYear(),
        dataVencimento: hoje,
        data: hoje + 'T12:00:00.000Z',
        pago: false,
        obs: '',
      },
      extra || {}
    );
  const parcela = (id, d, pago) =>
    conta(id, 'Sonho: Casa nova', 1287, {
      categoria: 'sonho',
      sonhoId: 'sonho_que_sumiu',
      groupId: 'sonho_grp_sonho_que_sumiu',
      mes: d.getMonth(),
      ano: d.getFullYear(),
      dataVencimento: ymd(d),
      pago,
      pagoEm: pago ? ymd(d) + 'T12:00:00.000Z' : undefined,
      contaId: 'c_it',
    });
  const tx = [
    conta('agua', 'Água', 90), // sem banco
    conta('compra', 'Mercado no cartão', 300, { categoria: 'cartao_credito', cartaoId: 'k1' }),
    parcela('casa_ant', mesMais(-1), true),
    parcela('casa_0', mesMais(0), false),
    parcela('casa_1', mesMais(1), false),
    parcela('casa_2', mesMais(2), false),
  ];
  localStorage.setItem('appliquei_contas', JSON.stringify(contas));
  localStorage.setItem(
    'futurorico_cartoes',
    JSON.stringify([{ id: 'k1', nome: 'Visa', diaFechamento: 1, diaVencimento: h.getDate() }])
  );
  localStorage.setItem('futurorico_transacoes', JSON.stringify(tx));
  localStorage.setItem('appliquei_sonhos', '[]');
  localStorage.setItem('__e2e_baixa', '1');
}

async function abrirInicio(page) {
  // O plugin de rótulos do Chart.js vem do CDN e lê Chart.helpers.merge no
  // carregamento: com o Chart de mentira acima, isso vira um pageerror que não
  // é do app (no CI o CDN responde; aqui, não). Sem o plugin, a checagem de
  // pageerror volta a acusar só erro do app.
  await page.route(/chartjs-plugin-datalabels/, (r) =>
    r.fulfill({ contentType: 'application/javascript', body: '' })
  );
  await page.addInitScript(semGraficos);
  await page.addInitScript(semear);
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () =>
      typeof mudarAba === 'function' &&
      !!document.querySelector('.section.ativa') &&
      typeof _lin !== 'undefined' &&
      !!_lin.modelo
  );
  await page.waitForTimeout(1200);
  await page.addStyleTag({ content: SEM_GATES });
}

const saldos = (page) =>
  page.evaluate(() => {
    const m = mpCalcularSaldoPorInstituicao(Date.now());
    const r = {};
    Object.keys(m).forEach((k) => (r[k] = Math.round(m[k].caixa * 100) / 100));
    return r;
  });

const linhaDoInicio = (page, nome) =>
  page.locator('li', { has: page.locator('.ln-nm', { hasText: nome }) }).first();

test('quitar conta sem banco debita um banco — nunca "A reconciliar"', async ({ page }) => {
  const erros = attachConsoleCollector(page);
  await abrirInicio(page);
  const antes = await saldos(page);

  await linhaDoInicio(page, 'Água').locator('button', { hasText: 'Pagar' }).click();
  const folha = page.locator('#mobFolha');
  const sel = folha.locator('select[id^="input-pago-conta-"]');
  await expect(sel, 'a folha pergunta de onde sai').toBeVisible();
  await expect(sel.locator('option')).toHaveText(['Nubank', 'Itaú']);
  await expect(sel, 'já vem num banco').not.toHaveValue('');
  const escolhido = await sel.inputValue();
  await folha.locator('.mf-btn1').click();

  const depois = await saldos(page);
  expect(depois[escolhido], 'o saldo do banco cai').toBeCloseTo(antes[escolhido] - 90, 2);
  expect(depois['a-reconciliar'] || 0, 'nada em "A reconciliar"').toBe(0);
  expect(await page.evaluate(() => transacoes.find((t) => t.id === 'agua').pago)).toBe(true);
  expect(erros.filter((e) => e.type === 'pageerror')).toEqual([]);
});

test('pagar fatura de cartão sem conta pagadora debita o banco escolhido e ele vira o pagador', async ({
  page,
}) => {
  await abrirInicio(page);
  const antes = await saldos(page);

  await page.locator('.ln-st.cart').first().waitFor();
  await page
    .locator('li', { has: page.locator('.ln-st.cart') })
    .first()
    .locator('button', { hasText: 'Pagar' })
    .click();
  const modal = page.locator('#modalConfirmacao');
  await expect(modal).toBeVisible();
  const sel = modal.locator('select');
  await expect(sel, 'o modal pergunta de onde sai').toBeVisible();
  await sel.selectOption('c_it');
  await modal.locator('#modalAcoes .btn-acao').first().click();

  const depois = await saldos(page);
  expect(depois.c_it).toBeCloseTo(antes.c_it - 300, 2);
  expect(depois['a-reconciliar'] || 0).toBe(0);
  expect(await page.evaluate(() => cartoes.find((c) => c.id === 'k1').contaPagadoraId)).toBe(
    'c_it'
  );
});

test('parcela de sonho que sumiu: a folha exclui os meses escolhidos, sem o beco "abra Meus sonhos"', async ({
  page,
}) => {
  await abrirInicio(page);
  await linhaDoInicio(page, 'Sonho: Casa nova').locator('.ln-abrir').click();
  const folha = page.locator('#mobFolha');
  await folha.locator('.ml-linha', { hasText: 'Excluir' }).click();
  await expect(folha).toContainText('de quais meses?');
  await folha.locator('.ml-escolha.perigo').click(); // "<mês> e os próximos"

  await expect(page.locator('#modalConfirmacao'), 'sem o aviso "abra Meus sonhos"').toBeHidden();
  const restam = await page.evaluate(() =>
    transacoes.filter((t) => t.sonhoId === 'sonho_que_sumiu').map((t) => t.id)
  );
  expect(restam, 'só a já paga fica no histórico').toEqual(['casa_ant']);
  await expect(linhaDoInicio(page, 'Sonho: Casa nova')).toHaveCount(0);
});
