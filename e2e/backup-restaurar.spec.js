'use strict';

// Backup pela tela (Configurações → Dados e conta): os Termos e a Política
// prometem o botão, e ele só existia escondido dentro de "Recomeçar do zero"
// e "Excluir conta". O arquivo também deixava de fora tudo o que nasceu
// depois da lista fixa de campos — os sonhos, por exemplo.
//
// Prova pela tela: baixar → mudar os dados → restaurar → depois do reload o
// app volta exatamente ao que estava no arquivo (inclusive o que foi criado
// depois do backup some).

const fs = require('fs');
const { test, expect } = require('@playwright/test');
const { attachConsoleCollector } = require('./_helpers');

const APP = '/Appliquei_v13.0.html';
const SEM_GATES = '#authGate,#ppBoasVindas,#ppGuia,[id*="rimeirosPassos"]{display:none!important}';

test.use({ timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });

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

function semear() {
  if (localStorage.getItem('__e2e_backup')) return;
  const h = new Date();
  const dd = (n) => String(n).padStart(2, '0');
  const hoje = h.getFullYear() + '-' + dd(h.getMonth() + 1) + '-' + dd(h.getDate());
  localStorage.setItem(
    'appliquei_contas',
    JSON.stringify([
      {
        id: 'c_nu',
        nome: 'Nubank',
        tipo: 'banco',
        principal: true,
        saldoInicial: 5000,
        dataSaldoInicial: h.getFullYear() - 1 + '-01-01',
        arquivada: false,
      },
    ])
  );
  localStorage.setItem(
    'futurorico_transacoes',
    JSON.stringify([
      {
        id: 'luz',
        groupId: 'g_luz',
        descricao: 'Luz',
        valor: 120,
        categoria: 'despesa_fixa',
        mes: h.getMonth(),
        ano: h.getFullYear(),
        dataVencimento: hoje,
        data: hoje + 'T12:00:00.000Z',
        pago: false,
        contaId: 'c_nu',
        obs: '',
      },
    ])
  );
  localStorage.setItem(
    'appliquei_sonhos',
    JSON.stringify([
      {
        id: 'sonho_viagem',
        nome: 'Viagem',
        valorTotal: 6000,
        valorAtual: 0,
        prazoMeses: 12,
        mesesRestantes: 12,
        dataCriacao: hoje,
        dataInicio: hoje,
        esforco: 'medio',
        aportes: [],
      },
    ])
  );
  localStorage.setItem('__e2e_backup', '1');
}

async function abrir(page) {
  await page.route(/chartjs-plugin-datalabels/, (r) =>
    r.fulfill({ contentType: 'application/javascript', body: '' })
  );
  // Sem Firebase: no CI o SDK carrega e, sem ninguém logado, avisa "sem
  // usuário" — e o sync limpa os dados do aparelho, como no "sair da conta".
  // O backup leria o aparelho já vazio. Em produção sempre há alguém logado.
  await page.route(/gstatic\.com\/firebasejs/, (r) => r.abort());
  await page.addInitScript(semGraficos);
  await page.addInitScript(semear);
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => typeof abrirModalConfig === 'function' && !!document.querySelector('.section.ativa')
  );
  await page.waitForTimeout(800);
  await page.addStyleTag({ content: SEM_GATES });
}

const ler = (page, k) => page.evaluate((chave) => localStorage.getItem(chave), k);

test('Baixar backup leva tudo, e Restaurar volta exatamente ao arquivo', async ({ page }) => {
  const erros = attachConsoleCollector(page);
  await abrir(page);
  const transacoesAntes = await ler(page, 'futurorico_transacoes');
  const sonhosAntes = await ler(page, 'appliquei_sonhos');

  await page.evaluate(() => abrirModalConfig('dados'));
  await expect(page.locator('#cfgZonaBackup')).toBeVisible();

  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btnBaixarBackup')]);
  expect(dl.suggestedFilename()).toMatch(/^appliquei_backup_\d{4}-\d{2}-\d{2}\.json$/);
  const arquivo = await dl.path();
  const backup = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  expect(backup.versao).toBe('v8');
  expect(backup.sonhos.map((s) => s.nome)).toEqual(['Viagem']);
  expect(backup.chaves.appliquei_sonhos).toBe(sonhosAntes);
  expect(backup.chaves.futurorico_transacoes).toBe(transacoesAntes);
  // Metadados do sync e identidade não vão no arquivo.
  expect(Object.keys(backup.chaves).filter((k) => /^appliquei_(cloud|auth)_/.test(k))).toEqual([]);

  // Depois do backup: o sonho some, entra um lançamento e um bem novo.
  await page.evaluate(() => {
    localStorage.setItem('appliquei_sonhos', '[]');
    const tx = JSON.parse(localStorage.getItem('futurorico_transacoes'));
    tx.push({
      id: 'extra',
      descricao: 'Depois do backup',
      valor: 10,
      categoria: 'despesa_variavel',
    });
    localStorage.setItem('futurorico_transacoes', JSON.stringify(tx));
    localStorage.setItem('appliquei_bens', JSON.stringify([{ id: 'b1', nome: 'Moto' }]));
  });

  const [fc] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.click('#btnRestaurarBackup'),
  ]);
  await fc.setFiles(arquivo);
  const confirmar = page.locator('#modalAcoes button', { hasText: 'Sim, importar dados' });
  await expect(page.locator('#modalMensagem')).toContainText('em todos os seus aparelhos');
  await Promise.all([page.waitForEvent('load'), confirmar.click()]);
  await page.waitForFunction(() => typeof sonhos !== 'undefined');

  expect(await ler(page, 'appliquei_sonhos')).toBe(sonhosAntes);
  expect(await ler(page, 'futurorico_transacoes')).toBe(transacoesAntes);
  expect(await ler(page, 'appliquei_bens')).toBeNull();
  expect(await page.evaluate(() => sonhos.map((s) => s.nome))).toEqual(['Viagem']);
  expect(erros.filter((e) => e.type === 'pageerror')).toEqual([]);
});

test('arquivo de backup antigo (sem "chaves") continua importando, com os sonhos', async ({
  page,
}) => {
  const erros = attachConsoleCollector(page);
  await abrir(page);
  await page.evaluate(() => abrirModalConfig('dados'));
  const antigo = {
    versao: 'v7',
    exportadoEm: new Date().toISOString(),
    compras: [],
    transacoes: [{ id: 'velha', descricao: 'Aluguel', valor: 1500, categoria: 'despesa_fixa' }],
    cartoes: [],
    contas: [{ id: 'c_x', nome: 'Caixa', tipo: 'banco', saldoInicial: 100 }],
    bens: [],
    sonhos: [
      {
        id: 'sonho_casa',
        nome: 'Casa',
        valorTotal: 90000,
        valorAtual: 0,
        prazoMeses: 60,
        mesesRestantes: 60,
        esforco: 'medio',
        aportes: [],
      },
    ],
  };
  const [fc] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.click('#btnRestaurarBackup'),
  ]);
  await fc.setFiles({
    name: 'appliquei_backup_antigo.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(antigo)),
  });
  await page.locator('#modalAcoes button', { hasText: 'Sim, importar dados' }).click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('futurorico_transacoes'))))
    .toEqual(antigo.transacoes);
  expect(await page.evaluate(() => sonhos.map((s) => s.nome))).toEqual(['Casa']);
  expect(await page.evaluate(() => contas.map((c) => c.nome))).toEqual(['Caixa']);
  expect(erros.filter((e) => e.type === 'pageerror')).toEqual([]);
});
