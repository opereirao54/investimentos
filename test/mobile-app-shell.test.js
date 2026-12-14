'use strict';

// Casca de app no celular (web/appliquei-mobile.js).
//
// No celular o app era o site de desktop espremido: o menu ficava atrás de
// um ☰ e cada troca de tela custava dois toques. A casca põe uma barra fixa
// embaixo e a tela "Mais". Ela não duplica lógica — navega clicando o botão
// da sidebar — então o que precisa ficar de pé é a costura entre as duas.

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'Appliquei_v13.0.html'), 'utf8');
const APP = fs.readFileSync(path.join(ROOT, 'web/appliquei-app.js'), 'utf8');
const MOBILE = fs.readFileSync(path.join(ROOT, 'web/appliquei-mobile.js'), 'utf8');
const MOB = fs.readFileSync(path.join(ROOT, 'web/appliquei-mobile.js'), 'utf8');

/** Seções que a sidebar sabe abrir: mudarAba(event,'<id>'). */
function abasDaSidebar() {
  const ids = new Set();
  const re = /class="menu-btn[^"]*"\s+onclick="mudarAba\(event,'([a-z_]+)'/g;
  let m;
  while ((m = re.exec(HTML))) ids.add(m[1]);
  return ids;
}

test('a barra tem Início, Patrimônio, cadastro, Carteira e Mais', () => {
  const i = HTML.indexOf('id="mobTabbar"');
  assert.ok(i > -1, 'a barra precisa existir');
  const barra = HTML.slice(i, HTML.indexOf('</nav>', i));
  const abas = [...barra.matchAll(/data-aba="([a-z_]+)"/g)].map((m) => m[1]);
  assert.deepEqual(abas, ['controle', 'meu_patrimonio', 'carteira', 'mais_mobile']);
  // Duas de cada lado: o "+" fica exatamente no centro.
  const ordem = [...barra.matchAll(/data-aba="([a-z_]+)"|id="mobTabCadastro"/g)].map(
    (m) => m[1] || '+'
  );
  assert.equal(ordem.indexOf('+'), 2);
  assert.match(barra, /id="mobTabCadastro"[^>]*onclick="alternarMenuCadastro\(\)"/);
});

test('todo destino da barra e do "Mais" tem botão na sidebar', () => {
  // mobIrPara navega clicando o botão da sidebar; um destino sem botão
  // seria um toque que não faz nada.
  const sidebar = abasDaSidebar();
  const destinos = [...HTML.matchAll(/mobIrPara\('([a-z_]+)'\)/g)].map((m) => m[1]);
  assert.ok(destinos.length >= 12, `esperava a barra e os tiles, achei ${destinos.length}`);
  for (const d of destinos) {
    if (d === 'mais_mobile') continue;
    assert.ok(sidebar.has(d), `"${d}" não tem botão na sidebar`);
    assert.match(HTML, new RegExp(`<section id="${d}"`), `"${d}" não é uma seção`);
  }
});

test('o "Mais" alcança toda seção que não está na barra', () => {
  const naBarra = new Set(['controle', 'meu_patrimonio', 'carteira']);
  const i = HTML.indexOf('<section id="mais_mobile"');
  const mais = HTML.slice(i, HTML.indexOf('</section>', i));
  for (const aba of abasDaSidebar()) {
    if (naBarra.has(aba)) continue;
    assert.ok(mais.includes(`mobIrPara('${aba}')`), `"${aba}" ficou inalcançável no celular`);
  }
});

test('mudarAba avisa a barra a cada troca de aba', () => {
  const i = APP.indexOf('function mudarAba');
  const fn = APP.slice(i, APP.indexOf('\n}\n', i));
  assert.match(fn, /mobSincronizarAba\(idAba\)/);
});

test('a reserva do rodapé cobre a barra no celular', () => {
  // A barra é fixa; sem reservar a altura dela, o último item de cada tela
  // ficaria preso embaixo — o mesmo bug que a reserva do "+" já matou.
  assert.match(HTML, /--fab-reserva:\s*calc\(var\(--mob-barra\) \+ env\(safe-area-inset-bottom\)/);
});

test('nada da casca aparece no desktop', () => {
  assert.match(
    HTML,
    /\.mob-tabbar, \.mob-voltar, \.mob-seg, \.mob-dre, \.mob-sim-fixo, \.mob-inicio, \.mob-story, \.mob-saudacao, \.mob-olho, \.mob-stories, \.mob-folha, \.mob-wiz, \.mob-ext-resumo \{ display: none; \}/
  );
  assert.match(
    HTML,
    /@media \(min-width: 769px\) \{\s*#mais_mobile \{ display: none !important; \}/
  );
  assert.match(MOB, /matchMedia\('\(max-width: 768px\)'\)/);
});

// ---------------------------------------------------------------------------
// Controle no celular: Resumo | Extrato | Projeção
// ---------------------------------------------------------------------------

function secaoControle() {
  const i = HTML.indexOf('<section id="controle"');
  return HTML.slice(i, HTML.indexOf('<section id="aulas"', i));
}

test('todo bloco do Controle aponta para uma aba que existe', () => {
  const sec = secaoControle();
  // Desde a linha do mês (dez/2026) as abas não aparecem no celular: o
  // Início abre as outras páginas a partir da linha. A lista de páginas que
  // mobSegControle aceita é a fonte; a barra antiga continua com as três.
  const lista = MOB.match(/var MOB_SEG_CONTROLE = \[([^\]]+)\]/);
  assert.ok(lista, 'MOB_SEG_CONTROLE sumiu de appliquei-mobile.js');
  const paginas = new Set([...lista[1].matchAll(/'([a-z]+)'/g)].map((m) => m[1]));
  assert.deepEqual([...paginas], ['resumo', 'extrato', 'projecao', 'gastos', 'fecha']);
  const abas = new Set([...sec.matchAll(/data-mob-seg="([a-z]+)"/g)].map((m) => m[1]));
  assert.deepEqual([...abas], ['resumo', 'extrato', 'projecao']);
  const usadas = [...sec.matchAll(/data-mob-aba="([a-z]+)"/g)].map((m) => m[1]);
  assert.ok(usadas.length >= 7, `esperava os blocos marcados, achei ${usadas.length}`);
  for (const a of usadas) assert.ok(paginas.has(a), `bloco aponta para página inexistente: ${a}`);
  assert.match(sec, /<section id="controle"[^>]*data-mob-aba-ativa="resumo"/);
});

test('o formulário de lançamento não mora dentro de um bloco de aba', () => {
  // O painel é `position: fixed` no celular, mas um pai com display:none o
  // apaga junto. Ele abre de qualquer aba (e pelo "+" de qualquer tela):
  // nenhum ancestral pode ser escondido pela troca de aba.
  const sec = secaoControle();
  const alvo = sec.indexOf('id="painelNovoLancamento"');
  assert.ok(alvo > -1);
  const abertos = [];
  const re = /<(\/?)div\b([^>]*)>/g;
  let m;
  while ((m = re.exec(sec)) && m.index < alvo) {
    if (m[1]) abertos.pop();
    else abertos.push(/data-mob-aba=/.test(m[2]));
  }
  assert.ok(!abertos.includes(true), 'painelNovoLancamento ficou dentro de um data-mob-aba');
});

test('os alertas de conta vencida aparecem em qualquer aba', () => {
  const sec = secaoControle();
  for (const id of ['alertaContaVencida', 'alertaVencimentoHoje', 'alertaCartaoKanban']) {
    const tag = sec.match(new RegExp(`<div id="${id}"[^>]*>`));
    assert.ok(tag, id);
    assert.doesNotMatch(tag[0], /data-mob-aba/, `${id} não pode sumir ao trocar de aba`);
  }
});

// ---------------------------------------------------------------------------
// DRE no celular
// ---------------------------------------------------------------------------

test('a DRE do celular recebe os números prontos da tabela', () => {
  // Um cálculo paralelo seria a receita para a tabela e os cartões
  // discordarem. mobRenderDRE só desenha o que atualizarTelaControle já fez.
  const CF = fs.readFileSync(path.join(ROOT, 'web/appliquei-aba-controle-financeiro.js'), 'utf8');
  const i = CF.indexOf('tbodyDRE.innerHTML = htmlLinhas;');
  const trecho = CF.slice(i, i + 900);
  assert.match(trecho, /mobRenderDRE\(\{[\s\S]*meses: dreDados[\s\S]*acumulado: acumPorMes/);
  const fn = MOB.slice(MOB.indexOf('function mobRenderDRE'), MOB.indexOf('function mobDreIrPara'));
  assert.doesNotMatch(fn, /calcularResumoMes|obterSaldoCarregadoParaMes/);
});

test('a projeção mostra as barras e as linhas do mês só ao abrir o mês', () => {
  // 08/11/2026: sem a tabela à vista (nem no web nem no celular). As linhas
  // do demonstrativo aparecem ao abrir um mês: no celular, na lista de meses;
  // no web, no detalhe da barra clicada. A tabela segue no DOM, escondida,
  // porque é ela que calcula.
  assert.match(HTML, /id="mobDRE"[^>]*data-mob-aba="projecao"/);
  assert.match(HTML, /id="ctrlDreBarras"/);
  assert.match(HTML, /id="cardTabelaDRE"[^>]*data-recolhida="1"/);
  const CF = fs.readFileSync(path.join(ROOT, 'web/appliquei-aba-controle-financeiro.js'), 'utf8');
  assert.match(CF, /function ctrlDreSelecionar/);
  const PJ = fs.readFileSync(path.join(ROOT, 'web/appliquei-projecao-caixa.js'), 'utf8');
  const det = PJ.slice(PJ.indexOf('function projHtmlMes'), PJ.indexOf('function projAbrirMes'));
  for (const rot of [
    'Receita total',
    'Resgates (venda de ativos)',
    'Investimento (renda fixa)',
    'Investimento (renda variável)',
    'Sonhos (separado p/ metas)',
    'Despesas consumidas',
    'Saldo do mês anterior',
    'Resultado do mês',
  ]) {
    assert.ok(det.includes(rot), 'o mês aberto no celular tem "' + rot + '"');
  }
  // Nada de carrossel para arrastar de lado.
  assert.doesNotMatch(MOB, /mdre-cards/);
});

test('o topo do extrato no celular usa os totais que a tela já somou', () => {
  const CF = fs.readFileSync(path.join(ROOT, 'web/appliquei-aba-controle-financeiro.js'), 'utf8');
  assert.match(
    CF,
    /mobRenderExtratoResumo\(\{\s*receitas: totRec,\s*despesas: totDesp,\s*cartao: totCartao,\s*investido: totInv,\s*sonhos: totSonho/
  );
  assert.match(HTML, /id="mobExtResumo" class="mob-ext-resumo"/);
  assert.match(HTML, /\.extrato-item \.ext-ico \{ display: none; \}/);
});

test('as ações do extrato no celular são os botões originais', () => {
  // O painel de deslize reaproveita os botões da linha (mesmos onclick):
  // pagar, editar e excluir continuam passando pelas funções de sempre,
  // e excluir continua pedindo confirmação.
  for (const fn of ['prepararPagamento', 'prepararEdicao', 'deletarTransacao']) {
    assert.match(
      HTML,
      new RegExp(`\\[id\\^="acao-pagar-list-"\\] > button\\[onclick\\^="${fn}"\\]`)
    );
  }
  // Toque na linha: a folha do lançamento (mobLancFolha) usa as MESMAS funções
  // do extrato — pagar por confirmarPagamento, editar por prepararEdicao,
  // excluir por deletarTransacao/executarDelecao, adiar por adiarLancamentoUmMes.
  assert.match(MOB, /querySelector\('button\[onclick\^="prepararEdicao"\]'\)/);
  const i = MOB.indexOf('function mobLancFolha');
  const folha = MOB.slice(i, MOB.indexOf('function mobBaixarConta'));
  for (const fn of [
    'confirmarPagamento(',
    "prepararEdicao('",
    "deletarTransacao('",
    'executarDelecao(',
    'adiarLancamentoUmMes(',
    'reverterPagamento(',
  ]) {
    assert.ok(folha.includes(fn), 'folha do lançamento usa ' + fn);
  }
  assert.doesNotMatch(MOB, /prepararPagamento\(/);
});

test('a faixa do Simulador lê o resultado do próprio herói', () => {
  // Ela repete o número que o simulador já calculou — nunca calcula outro.
  const i = MOB.indexOf('function _mobSimAtualizar');
  const fn = MOB.slice(i, MOB.indexOf('function mobSimIrResultado'));
  assert.match(fn, /getElementById\('heroRendaMensal'\)/);
  assert.doesNotMatch(fn, /calcularSimulador|Math\.pow/);
  assert.match(HTML, /id="simHero"/);
});

test('no celular nenhum rótulo fica abaixo de 11px por estilo inline', () => {
  for (const t of ['9px', '9.5px', '10px', '10.5px']) {
    assert.ok(
      HTML.includes(`.main-content [style*="font-size:${t}"]`),
      `faltou o piso para font-size:${t}`
    );
  }
});

// ---------------------------------------------------------------------------
// Início e Meu patrimônio no celular
// ---------------------------------------------------------------------------

test('o Início do celular usa o mesmo saldo livre e as mesmas barras do desktop', () => {
  const CF = fs.readFileSync(path.join(ROOT, 'web/appliquei-aba-controle-financeiro.js'), 'utf8');
  // Uma conta só para o saldo livre, impressa no card e mandada ao celular.
  assert.match(
    CF,
    /const saldoLivre = totRec - totDesp - totCartao - totInv - totSonho \+ saldoCarregado;/
  );
  // O card mostra a sobra DO MÊS (saldo livre sem o carregado); a acumulada
  // (o próprio saldo livre) vai no selo. O celular faz a mesma subtração.
  assert.match(CF, /const sobraMes = saldoLivre - saldoCarregado;/);
  assert.match(CF, /kpiSaldo\.innerText = formatarMoeda\(sobraMes\)/);
  assert.match(CF, /Acumulada \$\{formatarMoeda\(saldoLivre\)\}/);
  assert.match(
    MOB,
    /const livre = \(Number\(d\.saldoLivre\) \|\| 0\) - \(Number\(d\.carregado\) \|\| 0\);/
  );
  assert.match(
    CF,
    /mobRenderInicio\(\{[\s\S]*saldoLivre: saldoLivre[\s\S]*composicao: \{ modo: agrupamentoComposicao, itens: dadosComposicao \}/
  );
  // Baixar pelo celular passa pelo confirmarPagamento do desktop.
  assert.match(MOB, /function mobConfirmarBaixa[\s\S]*confirmarPagamento\(id\)/);
});

test('Meu patrimônio no celular desenha os números que a aba já calculou', () => {
  const PAT = fs.readFileSync(path.join(ROOT, 'web/appliquei-patrimonio.js'), 'utf8');
  assert.match(PAT, /const kpis = mpRenderKPIs\(consolidado, janela\);/);
  assert.match(PAT, /mobRenderPatrimonio\(\{[\s\S]*kpis: kpis/);
  // A série mensal soma as parcelas pelas funções que já respondem por elas.
  const serie = PAT.slice(PAT.indexOf('function mpSerieMensalPatrimonio'));
  assert.match(serie, /mpCalcularSaldoTotal\(fim\)/);
  assert.match(serie, /calcularSerieEvolucao\('todos', ''\)/);
  assert.match(serie, /rmBensAteFimDoMes\(mes, ano\)/);
  const fn = MOB.slice(MOB.indexOf('function mobRenderPatrimonio'));
  assert.doesNotMatch(fn, /mpConsolidar\(|calcularPatrimonioTotal\(/);
});

test('a Carteira do celular desenha o plano do motor e não grava compras por conta própria', () => {
  const CR = fs.readFileSync(path.join(ROOT, 'web/appliquei-aba-carteira-recomendada.js'), 'utf8');
  const fn = CR.slice(CR.indexOf('function cartRenderizarMotorPlano'));
  assert.match(fn, /mobRenderCarteiraPlano\(plano\)/);
  // "Registrar compra" só preenche o formulário de sempre; quem grava é ele.
  const reg = MOB.slice(MOB.indexOf('function mobCartRegistrar'));
  assert.match(reg, /abrirDrawerOperacao\(/);
  assert.doesNotMatch(MOB, /historicoCompras\.push|localStorage\.setItem\('futurorico_compras'/);
  // O questionário em passos reusa as opções do desktop: cada passo existe.
  for (const n of [1, 2, 3, 4]) assert.match(HTML, new RegExp('data-mob-passo="' + n + '"'));
});

test('os botões Entrada/Saída/Cartão continuam lado a lado depois de salvar', () => {
  // sairModoSonhoControle devolve display '' aos campos que escondeu; o flex
  // dos chips precisa morar no CSS, não só no style inline.
  const CF = fs.readFileSync(path.join(ROOT, 'web/appliquei-aba-controle-financeiro.js'), 'utf8');
  assert.match(CF, /CAMPOS_OCULTOS_MODO_SONHO = \[\s*'chipsLancamento'/);
  assert.match(HTML, /#chipsLancamento \{ display: flex; \}/);
});

test('no celular a janela volta ao topo quando o teclado do iPhone fecha', () => {
  const fn = MOB.slice(MOB.indexOf('function mobDesfazerDeslocamento'));
  assert.match(fn, /window\.scrollTo\(0, 0\)/);
  assert.match(MOB, /addEventListener\('focusout'[\s\S]*mobDesfazerDeslocamento/);
  assert.match(MOB, /visualViewport\.addEventListener\('resize'/);
});

test('tela inteira (viewport-fit=cover) só no app instalado', () => {
  // No navegador do iPhone a página era desenhada por baixo da barra de
  // status com env(safe-area-inset-top) = 0: o topo de todas as telas ficava
  // cortado sob a hora e a bateria. O "cover" sai antes do primeiro layout
  // quando a página não está instalada.
  const i = HTML.indexOf('name="viewport"');
  const script = HTML.slice(i, HTML.indexOf('</script>', i));
  assert.match(script, /\(display-mode: standalone\)/);
  assert.match(script, /navigator\.standalone === true/);
  assert.match(script, /setAttribute\('content', 'width=device-width, initial-scale=1\.0'\)/);
  const LANDING = fs.readFileSync(path.join(ROOT, 'landing.html'), 'utf8');
  assert.doesNotMatch(LANDING, /viewport-fit=cover/, 'a landing não trata a área segura');
});

test('tela firme no navegador do celular: 100dvh e sem arrasto lateral', () => {
  // 100vh no Safari é a altura com a barra de endereço recolhida — maior que
  // o visível; a barra encolhendo e crescendo fazia a página inteira balançar.
  assert.match(HTML, /body \{ height: 100vh; height: 100dvh; \}/);
  assert.match(HTML, /html, body \{ overscroll-behavior: none; \}/);
  assert.match(HTML, /\.main-content \{ overflow-x: hidden; \}/);
});

test('os três anéis do topo usam a mesma régua: o mês, sobre o que entrou', () => {
  // Sonhos mostrava o progresso das metas desde sempre (6,4%) ao lado de
  // Gastos e Investido, que são do mês — e brigava com o "36% da receita"
  // do card Sonhos logo abaixo.
  const vm = require('node:vm');
  const corte = (nome) => {
    const i = MOB.indexOf('function ' + nome);
    return MOB.slice(i, MOB.indexOf('\n}\n', i) + 2);
  };
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(corte('_mobPct') + corte('_mobAneis'), ctx);
  const sonhos = [
    { valorTotal: 50000, valorAtual: 3200, aporteMensalPlano: 1500 },
    { valorTotal: 10000, valorAtual: 0, aporteMensalPlano: 500 },
    { valorTotal: 900, valorAtual: 900, aporteMensalPlano: 300 }, // conquistado: fora do plano
  ];
  const a = ctx._mobAneis({ resumo: { receita: 10000, sonho: 3600, invFixo: 340 }, sonhos });
  assert.equal(a.sonhos.val, '36%', 'o mesmo número do card Sonhos');
  assert.equal(a.investido.val, '3,4%');
  assert.equal(a.sonhos.sub, 'plano do mês cumprido');
  assert.equal(a.sonhos.frac, 1.8);

  const b = ctx._mobAneis({ resumo: { receita: 10000, sonho: 500 }, sonhos });
  assert.equal(b.sonhos.val, '5%');
  assert.equal(b.sonhos.sub, '25% do plano do mês');

  const c = ctx._mobAneis({ resumo: { receita: 0, sonho: 0 }, sonhos: [] });
  assert.equal(c.sonhos.val, '—');
  assert.equal(c.sonhos.sub, 'nenhum sonho cadastrado');
});

test('o aviso aberto em tela cheia rola quando é mais alto que a tela', () => {
  // O aviso de caixa apertado lista dezenas de lançamentos e tem botão no fim.
  // Sem min-height: 0 o corpo crescia até o conteúdo e o fixed cortava;
  // com justify-content: center o topo ficava acima da tela; e com
  // pointer-events: none o iOS não rolava.
  const i = HTML.indexOf('.mob-story-corpo {');
  const regra = HTML.slice(i, HTML.indexOf('}', i));
  assert.match(regra, /min-height:\s*0/);
  assert.match(regra, /overflow-y:\s*auto/);
  assert.doesNotMatch(regra, /pointer-events:\s*none/);
  assert.doesNotMatch(regra, /justify-content:\s*center/);
  assert.match(MOBILE, /class="mob-story-corpo" onclick="mobStoryToqueVazio\(event\)"/);
});
