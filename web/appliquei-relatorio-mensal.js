/**
 * Appliquei — Relatório Mensal (BI consolidado, PDF export).
 *
 * Extraído de web/appliquei-app.js (Onda 3). Classic script, carregado
 * DEPOIS de app.js porque consome historicoCompras (state global) e
 * usa formatarMoeda. O export do relatório usa o motor de impressão nativo
 * do navegador (janela dedicada + window.print → "Salvar como PDF").
 *
 * Inclui helpers visuais e 3 gráficos premium (fluxo, patrimônio, donut).
 */

// === RELATÓRIO MENSAL — BI consolidado                       ===
// ============================================================
var RM_NOMES_MESES_LONG = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
// Mesma chave que calcularDespesasPorCategoria usa para o que não foi
// categorizado — os dois lados precisam concordar.
var RM_SEM_CATEGORIA = '__sem_categoria__';

var RM_NOMES_MESES_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function rmYyyymmToMesAno(yyyymm) {
  const [a, m] = (yyyymm || '').split('-').map(Number);
  return { mes: (m || 1) - 1, ano: a || 0 };
}
function rmMesAnoToYyyymm(mes, ano) {
  return ano + '-' + String(mes + 1).padStart(2, '0');
}
function rmFormatarMesLabel(yyyymm) {
  const { mes, ano } = rmYyyymmToMesAno(yyyymm);
  return RM_NOMES_MESES_LONG[mes] + '/' + ano;
}
function rmAddMonths(yyyymm, delta) {
  const { mes, ano } = rmYyyymmToMesAno(yyyymm);
  const d = new Date(ano, mes + delta, 1);
  return rmMesAnoToYyyymm(d.getMonth(), d.getFullYear());
}
function rmMesEhFuturo(yyyymm) {
  const hoje = new Date();
  const cur = rmMesAnoToYyyymm(hoje.getMonth(), hoje.getFullYear());
  return yyyymm > cur;
}

// Detalhe por categoria de despesa dentro de cada bloco de gasto do mês.
//
// O usuário cria as categorias ("Academia", "Mercado") no Controle Financeiro
// e até aqui elas só apareciam no gráfico de composição daquela aba: o
// relatório mostrava "Cartão de crédito R$ 1.900" sem dizer no quê. Este mapa
// quebra cada bloco nas categorias que o compõem.
//
// Só as três classificações contábeis que carregam categoria têm detalhe
// (despesa fixa, variável e cartão) — sonho e aporte não são categorizados.
// Retorna { <categoria contábil>: [{ v, label, valor }] }, do maior pro menor.
function rmDetalhePorCategoria(mes, ano) {
  const porBloco = {};
  try {
    if (typeof transacoes === 'undefined' || !Array.isArray(transacoes)) return porBloco;
    const usaCategoria =
      typeof categoriaDespesaUsada === 'function'
        ? categoriaDespesaUsada
        : (c) => c === 'despesa_fixa' || c === 'despesa_variavel' || c === 'cartao_credito';
    const rotular = typeof rotuloCategoriaDespesa === 'function' ? rotuloCategoriaDespesa : null;
    const somas = {};
    transacoes.forEach((t) => {
      if (t.mes !== mes || t.ano !== ano || !usaCategoria(t.categoria)) return;
      const chave = t.categoriaDespesa || RM_SEM_CATEGORIA;
      somas[t.categoria] = somas[t.categoria] || {};
      somas[t.categoria][chave] = (somas[t.categoria][chave] || 0) + (t.valor || 0);
    });
    Object.keys(somas).forEach((bloco) => {
      const mapa = somas[bloco];
      const lista = Object.keys(mapa)
        .map((v) => ({
          v,
          // O rótulo vem de rotuloCategoriaDespesa porque ele também resolve
          // categoria oculta ou renomeada — sem ele o relatório mostraria o slug.
          label: v === RM_SEM_CATEGORIA ? 'Sem categoria' : (rotular && rotular(v)) || v,
          valor: mapa[v],
        }))
        .sort((a, b) => b.valor - a.valor);
      // Um bloco inteiro sem categoria não vira detalhe: a linha só repetiria
      // o total do bloco com outro nome.
      if (lista.length === 1 && lista[0].v === RM_SEM_CATEGORIA) return;
      porBloco[bloco] = lista;
    });
  } catch (_) {}
  return porBloco;
}

// Bens (carro, casa, moto…) até o fim do mês do relatório.
//
// Não existe snapshot mensal de bens: o valor é sempre o ATUAL de cada bem
// (FIPE/avaliação de hoje). O que o mês filtra é a EXISTÊNCIA — só entra o bem
// que já era do usuário no fim daquele mês (dataCompra, ou o cadastro quando
// ela não foi informada), para o relatório de março não mostrar o carro
// comprado em agosto. Valor CHEIO, sem descontar financiamento: é a mesma
// decisão de produto dos KPIs da aba "Meu patrimônio".
function rmBensAteFimDoMes(mes, ano) {
  const vazio = { total: 0, qtd: 0 };
  try {
    if (typeof bensAtivos !== 'function') return vazio;
    const fimMs = new Date(ano, mes + 1, 0, 23, 59, 59).getTime();
    let total = 0,
      qtd = 0;
    bensAtivos().forEach((b) => {
      const ref = b.dataCompra || b.criadoEm;
      if (ref) {
        const iso = String(ref);
        const ts = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).getTime();
        if (isFinite(ts) && ts > fimMs) return;
      }
      total += b.valorAtual || 0;
      qtd += 1;
    });
    return { total, qtd };
  } catch (_) {
    return vazio;
  }
}

// Constrói o objeto bruto do mês a partir das fontes existentes
function buildMonthlyReport(yyyymm) {
  const { mes, ano } = rmYyyymmToMesAno(yyyymm);
  const r =
    typeof calcularResumoMes === 'function'
      ? calcularResumoMes(mes, ano)
      : {
          receita: 0,
          resgate: 0,
          despFixa: 0,
          despVar: 0,
          cartao: 0,
          invFixo: 0,
          invVar: 0,
          sonho: 0,
        };

  const entradas = (r.receita || 0) + (r.resgate || 0);
  const despesasContas = (r.despFixa || 0) + (r.despVar || 0) + (r.cartao || 0);
  const investimentos = (r.invFixo || 0) + (r.invVar || 0);
  const aportesSonhos = r.sonho || 0;
  // `despesasContas` = gastos de CONSUMO (usado nos cards/gráfico de "Despesa").
  // `despesasTotais` = todo o dinheiro que saiu do caixa, usado apenas no saldo
  // do mês — aportes NÃO devem aparecer como despesa.
  //
  // O sonho saiu de `despesasContas` e ganhou parcela própria. A regra que já
  // valia para o aporte vale igual para ele: é dinheiro que a pessoa guardou
  // para si, não consumo. Somado ali, o mês em que ela guardou mais aparecia
  // como o mês em que ela gastou mais — e o critério de "despesa sob controle"
  // do score punia justamente quem estava indo bem. O saldo do mês não muda:
  // o dinheiro sai do caixa de qualquer forma, e continua subtraído.
  const despesasTotais = despesasContas + investimentos + aportesSonhos;
  const saldoFinal = entradas - despesasTotais;

  // Investimentos do mês (snapshot da CARTEIRA — não inclui contas nem
  // bens; o patrimônio consolidado vive na aba "Meu patrimônio").
  let patrimonioAplicado = 0,
    patrimonioMercado = 0;
  try {
    const snaps =
      typeof carregarSnapshotsCarteira === 'function' ? carregarSnapshotsCarteira() : {};
    const snap = snaps[yyyymm];
    if (snap) {
      patrimonioAplicado = snap.investidoTotal || 0;
      patrimonioMercado = snap.saldoTotal || 0;
    }
  } catch (_) {}

  // Dividendos do mês (usa cacheDividendos se disponível)
  let dividendos = 0;
  try {
    if (
      typeof cacheDividendos !== 'undefined' &&
      cacheDividendos &&
      typeof historicoCompras !== 'undefined'
    ) {
      const iniMs = new Date(ano, mes, 1).getTime();
      const fimMs = new Date(ano, mes + 1, 0, 23, 59, 59).getTime();
      const tickers = new Set(historicoCompras.map((o) => o.ticker).filter(Boolean));
      tickers.forEach((ticker) => {
        const cache = cacheDividendos[ticker];
        if (!cache || !cache.pagamentos) return;
        cache.pagamentos.forEach((p) => {
          if (!p.data) return;
          const ts = new Date(p.data.length === 10 ? p.data + 'T12:00:00' : p.data).getTime();
          if (ts < iniMs || ts > fimMs) return;
          // Cotas com direito ao provento (fim da data-com). Antes este bloco
          // lia op.data/op.qtd — campos que não existem (as operações usam
          // data_op/quantidade) — e o relatório mostrava sempre R$ 0.
          const qtd = typeof qtdNoProvento === 'function' ? qtdNoProvento(ticker, p) : 0;
          if (qtd > 0)
            dividendos +=
              qtd * (typeof valorCotaLiquido === 'function' ? valorCotaLiquido(p) : p.valor || 0);
        });
      });
    }
  } catch (_) {}

  // Sonhos — progresso médio dos sonhos ativos
  let sonhosAtivos = 0,
    sonhosNoPrazo = 0,
    sonhosProgressoMedio = 0,
    sonhosLista = [];
  try {
    const lista = JSON.parse(localStorage.getItem('appliquei_sonhos') || '[]');
    lista.forEach((s) => {
      const valTot = s.valorTotal || 0;
      const valAtu = s.valorAtual || 0;
      if (valTot <= 0) return;
      const pct = Math.min(100, (valAtu / valTot) * 100);
      sonhosAtivos += 1;
      sonhosProgressoMedio += pct;
      // "No prazo" = pct atual >= % de tempo decorrido
      const prazo = s.prazoMeses || 12;
      const mesesPassados = Math.max(0, prazo - (s.mesesRestantes || 0));
      const pctTempo = (mesesPassados / prazo) * 100;
      if (pct >= pctTempo - 5) sonhosNoPrazo += 1; // 5% de tolerância
      sonhosLista.push({ nome: s.nome || 'Sonho', pct, prazo, mesesRestantes: s.mesesRestantes });
    });
    if (sonhosAtivos > 0) sonhosProgressoMedio = sonhosProgressoMedio / sonhosAtivos;
  } catch (_) {}

  // Bens — patrimônio físico já adquirido até o fim do mês
  const bensMes = rmBensAteFimDoMes(mes, ano);

  // Jornada — módulos concluídos no mês
  const jornadaModulosMes = jornadaModulosConcluidosNoMes(yyyymm);

  // Applicash — indicações ativas + receita estimada
  let applicashIndicacoes = 0,
    applicashReceita = 0;
  try {
    const inds = JSON.parse(localStorage.getItem('appliquei_applicash_indicacoes') || '[]');
    const ativos = inds.filter((i) => i.status === 'ativo');
    applicashIndicacoes = ativos.length;
    applicashReceita = ativos.reduce((acc, i) => acc + (i.valorPago || 0) * 0.1, 0);
  } catch (_) {}

  return {
    yyyymm,
    mes,
    ano,
    label: rmFormatarMesLabel(yyyymm),
    entradas,
    receita: r.receita || 0,
    resgate: r.resgate || 0,
    despesasContas,
    despesasTotais,
    investimentos,
    aportesSonhos,
    saldoFinal,
    pctDespesas: entradas > 0 ? (despesasContas / entradas) * 100 : 0,
    pctInvestimentos: entradas > 0 ? (investimentos / entradas) * 100 : 0,
    patrimonioAplicado,
    patrimonioMercado,
    patrimonioGanho: patrimonioMercado - patrimonioAplicado,
    dividendos,
    bens: bensMes.total,
    bensQtd: bensMes.qtd,
    sonhos: {
      ativos: sonhosAtivos,
      noPrazo: sonhosNoPrazo,
      progressoMedio: sonhosProgressoMedio,
      lista: sonhosLista,
    },
    jornadaModulosMes,
    applicash: { indicacoes: applicashIndicacoes, receita: applicashReceita },
    // `bens` fica FORA do hasData de propósito: bem é estoque, existe em
    // qualquer mês futuro também — somá-lo aqui apagaria o aviso "mês futuro".
    hasData:
      entradas +
        despesasTotais +
        patrimonioMercado +
        dividendos +
        sonhosAtivos +
        jornadaModulosMes +
        applicashIndicacoes >
      0,
  };
}

// ====== Régua do score — as três faixas de cor ======
// Fonte única das faixas do termômetro: o score (média dos critérios, cada
// um valendo 100/50/0) vira cor, rótulo e recomendação a partir daqui — na
// aba, no gauge e no PDF. Mudou a régua neste array, mudou nos três lugares.
var RM_SCORE_PONTOS = 101; // 0..100 inclusive — a largura de cada faixa sai daqui
var RM_FAIXAS_SCORE = [
  {
    status: 'vermelho',
    min: 0,
    max: 29,
    rotulo: 'Crítico',
    cor: '#ef4444',
    corImpressao: '#dc2626',
    corClara: 'var(--rm-faixa-vermelho-bg)',
    corEscura: 'var(--rm-faixa-vermelho-tinta)',
    corClaraImpressao: '#fee2e2',
    corEscuraImpressao: '#991b1b',
  },
  {
    status: 'amarelo',
    min: 30,
    max: 59,
    rotulo: 'Atenção',
    cor: '#f59e0b',
    corImpressao: '#d97706',
    corClara: 'var(--rm-faixa-amarelo-bg)',
    corEscura: 'var(--rm-faixa-amarelo-tinta)',
    corClaraImpressao: '#fef3c7',
    corEscuraImpressao: '#92400e',
  },
  {
    status: 'verde',
    min: 60,
    max: 100,
    rotulo: 'Saudável',
    cor: '#10b981',
    corImpressao: '#059669',
    corClara: 'var(--rm-faixa-verde-bg)',
    corEscura: 'var(--rm-faixa-verde-tinta)',
    corClaraImpressao: '#d1fae5',
    corEscuraImpressao: '#065f46',
  },
];

function rmFaixaDoScore(score) {
  const s = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  for (let i = 0; i < RM_FAIXAS_SCORE.length; i++) {
    if (s <= RM_FAIXAS_SCORE[i].max) return RM_FAIXAS_SCORE[i];
  }
  return RM_FAIXAS_SCORE[RM_FAIXAS_SCORE.length - 1];
}

function rmFaixaPorStatus(status) {
  return RM_FAIXAS_SCORE.filter((f) => f.status === status)[0] || null;
}

// Barra das três faixas com a atual destacada e um ponteiro no score exato.
// É uma função só (e com estilo inline) porque a barra aparece em dois lugares
// que não dividem CSS: a aba e o PDF — que é um documento novo, escrito dentro
// de um iframe e sem acesso à folha de estilo do app.
function rmBarraFaixasHtml(score, opts) {
  opts = opts || {};
  const impressao = !!opts.impressao;
  const s = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  const ativa = rmFaixaDoScore(s);
  const corAtiva = impressao ? ativa.corImpressao : ativa.cor;
  const corRotulo = impressao ? '#64748b' : 'var(--cor-texto-mutado)';
  const segmentos = RM_FAIXAS_SCORE.map((faixa) => {
    const ehAtiva = faixa.status === ativa.status;
    const largura = ((faixa.max - faixa.min + 1) / RM_SCORE_PONTOS) * 100;
    // A faixa ativa é um bloco da cor cheia; a inativa, o pastel. No PDF as
    // duas são hex fixos (documento em iframe, sem a folha do app); na tela
    // saem de variáveis, porque o pastel precisa virar tom escuro no tema
    // escuro. O texto da ativa NÃO é branco fixo: sobre o amarelo (#f59e0b)
    // branco dá 2,15:1 — ilegível nos dois temas. tintaSobre escolhe.
    const fundo = ehAtiva
      ? impressao
        ? faixa.corImpressao
        : faixa.cor
      : impressao
        ? faixa.corClaraImpressao
        : faixa.corClara;
    const tinta = ehAtiva
      ? tintaSobre(impressao ? faixa.corImpressao : faixa.cor)
      : impressao
        ? faixa.corEscuraImpressao
        : faixa.corEscura;
    return (
      '<div style="box-sizing:border-box;flex:1 0 ' +
      largura.toFixed(2) +
      '%;background:' +
      fundo +
      ';color:' +
      tinta +
      ';padding:5px 6px;text-align:center;line-height:1.25;">' +
      '<div style="font-family:\'DM Mono\',monospace;font-size:11.5px;font-weight:800;">' +
      faixa.min +
      '–' +
      faixa.max +
      '</div>' +
      '<div style="font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:0.7px;opacity:' +
      (ehAtiva ? '1' : '0.75') +
      ';">' +
      faixa.rotulo +
      '</div>' +
      '</div>'
    );
  }).join('');
  // O ponteiro fica no meio da "casa" do ponto — com 101 casas, 60 cai no
  // começo do verde, e não em cima da divisa com o amarelo. Ele vai ACIMA do
  // trilho: atravessando as faixas, a linha cortava o texto de cada uma.
  const pos = (((s + 0.5) / RM_SCORE_PONTOS) * 100).toFixed(2);
  return (
    '<div class="rm-faixas" role="img" aria-label="Score ' +
    s +
    ' de 100 — faixa ' +
    ativa.rotulo +
    ', de ' +
    ativa.min +
    ' a ' +
    ativa.max +
    ' pontos">' +
    '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:5px;">' +
    '<span style="font-size:9.5px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:' +
    corRotulo +
    ';">Régua do score</span>' +
    "<span style=\"font-family:'DM Mono',monospace;font-size:11.5px;font-weight:800;color:" +
    corAtiva +
    ';">' +
    s +
    ' pontos · ' +
    ativa.rotulo +
    '</span>' +
    '</div>' +
    '<div style="position:relative;height:7px;">' +
    '<div style="position:absolute;left:' +
    pos +
    '%;bottom:0;width:0;height:0;margin-left:-5px;border-left:5px solid transparent;' +
    'border-right:5px solid transparent;border-top:6px solid ' +
    corAtiva +
    ';"></div>' +
    '</div>' +
    '<div style="display:flex;border-radius:8px;overflow:hidden;">' +
    segmentos +
    '</div>' +
    '</div>'
  );
}

// Applicash (indicações) fora do ar até nova decisão — ver APPLICASH_ATIVO no
// <head> do app. Sem a flag (sandbox do PDF, testes) vale desligado.
function rmApplicashAtivo() {
  return typeof window !== 'undefined' && window.APPLICASH_ATIVO === true;
}

// Termômetro — 4 critérios (5 com o Applicash no ar) → score 0-100 + status por critério
function rmCalcularTermometro(rep) {
  const criterios = [];
  // As duas réguas de % vêm das Metas do mês (Configurações): gastar até G%
  // (padrão 60) e investir pelo menos I% (padrão 30). Amarelo é a faixa de
  // tolerância: até G+15 no gasto, até I−10 no investimento.
  const metasPct =
    typeof obterMetasPct === 'function' ? obterMetasPct() : { gasto: 60, investir: 30 };
  const G = metasPct.gasto;
  const I = metasPct.investir;
  // 1. Despesas ≤ G% (verde), G a G+15% (amarelo), acima (vermelho)
  const cDesp = rep.pctDespesas;
  let stDesp = 'verde';
  if (rep.entradas === 0) stDesp = 'cinza';
  else if (cDesp > G + 15) stDesp = 'vermelho';
  else if (cDesp > G) stDesp = 'amarelo';
  criterios.push({
    label: 'Despesas ≤ ' + G + '% da entrada',
    valor: rep.entradas > 0 ? cDesp.toFixed(1).replace('.', ',') + '%' : '—',
    meta: '≤ ' + G + '%',
    status: stDesp,
    icone: 'ph-receipt',
  });
  // 2. Investimentos ≥ I% (verde), I−10 a I% (amarelo), abaixo (vermelho)
  const cInv = rep.pctInvestimentos;
  let stInv = 'verde';
  if (rep.entradas === 0) stInv = 'cinza';
  else if (cInv < Math.max(0, I - 10)) stInv = 'vermelho';
  else if (cInv < I) stInv = 'amarelo';
  criterios.push({
    label: 'Investimentos ≥ ' + I + '% da entrada',
    valor: rep.entradas > 0 ? cInv.toFixed(1).replace('.', ',') + '%' : '—',
    meta: '≥ ' + I + '%',
    status: stInv,
    icone: 'ph-trending-up',
  });
  // 3. Sonhos no prazo: ≥80% no prazo (verde), 50-80% (amarelo), <50% (vermelho)
  let stSon = 'cinza';
  let pctSon = 0;
  if (rep.sonhos.ativos > 0) {
    pctSon = (rep.sonhos.noPrazo / rep.sonhos.ativos) * 100;
    if (pctSon < 50) stSon = 'vermelho';
    else if (pctSon < 80) stSon = 'amarelo';
    else stSon = 'verde';
  }
  criterios.push({
    label: 'Sonhos no prazo',
    valor: rep.sonhos.ativos > 0 ? rep.sonhos.noPrazo + '/' + rep.sonhos.ativos : 'Sem sonhos',
    meta: '≥ 80%',
    status: stSon,
    icone: 'ph-shooting-star',
  });
  // 4. Jornada: ≥1 módulo (verde) senão vermelho
  const stJor = rep.jornadaModulosMes >= 1 ? 'verde' : 'vermelho';
  criterios.push({
    label: 'Jornada Financeira',
    valor:
      rep.jornadaModulosMes === 1
        ? '1 módulo'
        : (rep.jornadaModulosMes || 'nenhum') + (rep.jornadaModulosMes ? ' módulos' : ' módulo'),
    meta: '≥ 1/mês',
    status: stJor,
    icone: 'ph-graduation-cap',
  });
  // 5. Applicash: ≥2 (verde), 1 (amarelo), 0 (vermelho). Só com o programa
  // no ar: desligado, contava vermelho para todo mundo e puxava a nota para
  // baixo por algo que o usuário nem tem como fazer.
  if (rmApplicashAtivo()) {
    let stApp = 'vermelho';
    if (rep.applicash.indicacoes >= 2) stApp = 'verde';
    else if (rep.applicash.indicacoes === 1) stApp = 'amarelo';
    criterios.push({
      label: 'Applicash — indicações ativas',
      valor: rep.applicash.indicacoes + ' ativa(s)',
      meta: '≥ 2',
      status: stApp,
      icone: 'ph-currency-dollar',
    });
  }

  // Score = média ponderada (cada critério vale 20 pontos; verde=100%, amarelo=50%, vermelho=0%, cinza=neutro)
  const pesos = { verde: 100, amarelo: 50, vermelho: 0, cinza: 50 };
  let score = 0,
    pontosVal = 0;
  criterios.forEach((c) => {
    score += pesos[c.status];
    pontosVal += 1;
  });
  const finalScore = pontosVal > 0 ? Math.round(score / pontosVal) : 0;
  // A faixa (vermelho 0-29, amarelo 30-59, verde 60-100) sai de RM_FAIXAS_SCORE
  // para que a barra de cores mostrada na aba e no PDF seja a MESMA régua que
  // define o status — nada de dois limiares vivendo em lugares diferentes.
  const faixa = rmFaixaDoScore(finalScore);
  return { criterios, score: finalScore, statusGeral: faixa.status, faixa };
}

function rmCorStatus(s) {
  if (s === 'verde')
    return {
      bg: 'var(--cor-bg-primaria)',
      borda: 'var(--cor-borda-primaria)',
      txt: 'var(--cor-txt-primaria)',
      dot: '#10b981',
    };
  if (s === 'amarelo') return { bg: '#fffbeb', borda: '#fcd34d', txt: '#92400e', dot: '#f59e0b' };
  if (s === 'vermelho') return { bg: '#fef2f2', borda: '#fecaca', txt: '#991b1b', dot: '#ef4444' };
  return {
    bg: 'var(--cor-superficie)',
    borda: 'var(--cor-borda)',
    txt: 'var(--cor-texto-mutado)',
    dot: '#94a3b8',
  };
}

// ====== Helpers visuais ======
function rmFormatarMoedaCompacta(v) {
  const abs = Math.abs(v || 0);
  if (abs >= 1e6) return 'R$ ' + (v / 1e6).toFixed(1).replace('.', ',') + 'M';
  if (abs >= 1e3) return 'R$ ' + (v / 1e3).toFixed(abs >= 1e4 ? 0 : 1).replace('.', ',') + 'k';
  return 'R$ ' + (v || 0).toFixed(0);
}

function rmSparklineSvg(values, opts) {
  opts = opts || {};
  const w = opts.width || 240;
  const h = opts.height || 56;
  const pad = 4;
  if (!values || values.length < 2) return '';
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const dx = (w - pad * 2) / (values.length - 1);
  const y = (v) => h - pad - ((v - min) / range) * (h - pad * 2);
  const pts = values.map((v, i) => [pad + i * dx, y(v)]);
  // Smooth path com curva quadrática
  let d = 'M ' + pts[0][0] + ' ' + pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1],
      p1 = pts[i];
    const mx = (p0[0] + p1[0]) / 2;
    d += ' Q ' + mx + ' ' + p0[1] + ' ' + mx + ' ' + (p0[1] + p1[1]) / 2;
    d += ' T ' + p1[0] + ' ' + p1[1];
  }
  const area = d + ' L ' + pts[pts.length - 1][0] + ' ' + h + ' L ' + pts[0][0] + ' ' + h + ' Z';
  const gradId = 'rmsg_' + Math.random().toString(36).slice(2, 8);
  return (
    '<svg viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
    '<defs><linearGradient id="' +
    gradId +
    '" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="var(--rm-kpi-fill-from)"/>' +
    '<stop offset="100%" stop-color="var(--rm-kpi-fill-to)"/>' +
    '</linearGradient></defs>' +
    '<path d="' +
    area +
    '" fill="url(#' +
    gradId +
    ')"/>' +
    '<path d="' +
    d +
    '" fill="none" stroke="var(--rm-kpi-stroke)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="' +
    pts[pts.length - 1][0] +
    '" cy="' +
    pts[pts.length - 1][1] +
    '" r="3" fill="var(--rm-kpi-stroke)" stroke="#fff" stroke-width="1.5"/>' +
    '</svg>'
  );
}

function rmDeltaHtml(valorA, valorB, mesBLabel) {
  if (valorB === null || valorB === undefined) return '';
  const delta = valorA - valorB;
  const pct = valorB !== 0 ? (delta / Math.abs(valorB)) * 100 : delta !== 0 ? 100 : 0;
  const cls = Math.abs(pct) < 0.1 ? 'neu' : delta > 0 ? 'pos' : 'neg';
  const seta = Math.abs(pct) < 0.1 ? '·' : delta > 0 ? '▲' : '▼';
  const mesShort = (mesBLabel || '').split('/')[0];
  return (
    '<div class="rm-kpi-delta ' +
    cls +
    '">' +
    seta +
    ' ' +
    (pct >= 0 ? '+' : '') +
    pct.toFixed(1) +
    '% <span style="color:var(--cor-texto-mutado);font-weight:600;">vs ' +
    mesShort +
    '</span></div>'
  );
}

// SVG gauge — atualiza arc + pointer
function rmAtualizarGauge(score, statusGeral) {
  const path = document.getElementById('rmGaugePath');
  const pointer = document.getElementById('rmGaugePointer');
  if (path) {
    const pct = Math.max(0, Math.min(100, score)) / 100;
    const total = 283; // ~ length aprox do arco
    path.setAttribute('stroke-dashoffset', String(total - total * pct));
  }
  if (pointer) {
    const ang = -90 + (Math.max(0, Math.min(100, score)) / 100) * 180;
    pointer.setAttribute('transform', 'rotate(' + ang + ' 110 110)');
  }
  // Cor do score numérico
  const scoreEl = document.getElementById('rmTermometroScore');
  const statusEl = document.getElementById('rmTermometroStatus');
  const cores = rmCorStatus(statusGeral);
  if (scoreEl) scoreEl.style.color = cores.dot;
  if (statusEl) {
    statusEl.style.color = cores.dot;
    const faixa = rmFaixaPorStatus(statusGeral);
    statusEl.innerText = faixa ? faixa.rotulo : 'Aguardando';
  }
}

// Termômetro UI: hero + criterios strip
function rmRenderTermometro(rep, repB) {
  const t = rmCalcularTermometro(rep);
  const cores = rmCorStatus(t.statusGeral);

  const scoreEl = document.getElementById('rmTermometroScore');
  if (scoreEl) scoreEl.innerText = t.score;
  rmAtualizarGauge(t.score, t.statusGeral);

  const mesLbl = document.getElementById('rmHeroMesLabel');
  if (mesLbl) mesLbl.innerText = rep.label.toUpperCase();

  const resumo = document.getElementById('rmTermometroResumo');
  if (resumo) {
    let txt = '';
    if (t.statusGeral === 'verde')
      txt =
        '<strong>Saudável.</strong> Você está cumprindo a maior parte dos pilares deste mês. Mantenha o ritmo.';
    else if (t.statusGeral === 'amarelo')
      txt =
        '<strong>Atenção.</strong> Alguns critérios estão fora do alvo — ajuste antes que vire tendência.';
    else
      txt =
        '<strong>Crítico.</strong> Vários pilares fora do alvo. Foque em revisar despesas e retomar aportes.';
    // A faixa e seus limites ficam na régua logo abaixo — repeti-los aqui só
    // faria a frase dizer "atenção" duas vezes.
    resumo.innerHTML =
      txt +
      ' Score ponderado dos ' +
      t.criterios.length +
      ' critérios abaixo — ' +
      t.score +
      '/100.';
  }

  // Barra das faixas com a atual destacada.
  const faixasEl = document.getElementById('rmHeroFaixas');
  if (faixasEl) faixasEl.innerHTML = rmBarraFaixasHtml(t.score);

  // Saldo e investimentos nos hero stats. O valor vem do snapshot da
  // CARTEIRA do mês (snap.saldoTotal), não do patrimônio consolidado da aba
  // "Meu patrimônio" — que soma também contas e bens e daria outro número.
  // Por isso o rótulo é "Investimentos" e não "Patrimônio".
  const saldoEl = document.getElementById('rmHeroSaldo');
  if (saldoEl) {
    saldoEl.innerText = formatarMoeda(rep.saldoFinal);
    saldoEl.style.color = rep.saldoFinal >= 0 ? 'var(--rm-verde)' : 'var(--rm-vermelho)';
  }
  const patEl = document.getElementById('rmHeroPatrimonio');
  if (patEl) patEl.innerText = formatarMoeda(rep.patrimonioMercado);

  const saldoDeltaEl = document.getElementById('rmHeroSaldoDelta');
  const patDeltaEl = document.getElementById('rmHeroPatrimonioDelta');
  if (saldoDeltaEl)
    saldoDeltaEl.innerHTML = repB
      ? rmDeltaHtml(rep.saldoFinal, repB.saldoFinal, repB.label).replace(
          'rm-kpi-delta',
          'rm-kpi-delta'
        )
      : '';
  if (patDeltaEl)
    patDeltaEl.innerHTML = repB
      ? rmDeltaHtml(rep.patrimonioMercado, repB.patrimonioMercado, repB.label).replace(
          'rm-kpi-delta',
          'rm-kpi-delta'
        )
      : '';

  // Strip de critérios
  const grid = document.getElementById('rmTermometroCriterios');
  if (grid) {
    const badgeTxt = (s) =>
      s === 'verde' ? 'OK' : s === 'amarelo' ? 'ATENÇÃO' : s === 'vermelho' ? 'FORA' : '—';
    grid.innerHTML = t.criterios
      .map(
        (c) =>
          '<div class="rm-criterio" data-status="' +
          c.status +
          '">' +
          '<div class="rm-criterio-top">' +
          '<div class="rm-criterio-icon"><i class="ph-fill ' +
          c.icone +
          '"></i></div>' +
          '<span class="rm-criterio-badge">' +
          badgeTxt(c.status) +
          '</span>' +
          '</div>' +
          '<div class="rm-criterio-label">' +
          c.label +
          '</div>' +
          '<div class="rm-criterio-valor">' +
          c.valor +
          '</div>' +
          '<div class="rm-criterio-meta">Meta: ' +
          c.meta +
          '</div>' +
          '</div>'
      )
      .join('');
  }
}

// Cards KPI (4 secundários com sparkline)
function rmRenderKpis(rep, repB, serie12) {
  const grid = document.getElementById('rmKpisGrid');
  if (!grid) return;
  const items = [
    {
      tipo: 'entradas',
      label: 'Entradas',
      valor: rep.entradas,
      valorB: repB ? repB.entradas : null,
      icone: 'ph-arrow-down-left',
      spark: serie12.entradas,
    },
    {
      tipo: 'despesas',
      label: 'Despesas totais',
      valor: rep.despesasContas,
      valorB: repB ? repB.despesasContas : null,
      icone: 'ph-arrow-up-right',
      spark: serie12.despesas,
    },
    {
      tipo: 'investimentos',
      label: 'Investimentos (aportes)',
      valor: rep.investimentos,
      valorB: repB ? repB.investimentos : null,
      icone: 'ph-trending-up',
      spark: serie12.investimentos,
    },
    {
      tipo: 'sonhos',
      label: 'Guardado em sonhos',
      valor: rep.aportesSonhos,
      valorB: repB ? repB.aportesSonhos : null,
      icone: 'ph-star',
      spark: serie12.sonhos,
    },
    {
      tipo: 'dividendos',
      label: 'Dividendos do mês',
      valor: rep.dividendos,
      valorB: repB ? repB.dividendos : null,
      icone: 'ph-coins',
      spark: serie12.dividendos,
    },
    {
      tipo: 'bens',
      label: 'Bens (carro, casa, etc.)',
      valor: rep.bens,
      valorB: repB ? repB.bens : null,
      icone: 'ph-car-simple',
      spark: serie12.bens,
    },
  ];
  grid.innerHTML = items
    .map(
      (it) =>
        '<div class="rm-kpi" data-tipo="' +
        it.tipo +
        '">' +
        '<div class="rm-kpi-top">' +
        '<span class="rm-kpi-label">' +
        it.label +
        '</span>' +
        '<div class="rm-kpi-icone"><i class="ph-fill ' +
        it.icone +
        '"></i></div>' +
        '</div>' +
        '<div class="rm-kpi-valor valor-mascarado">' +
        formatarMoeda(it.valor) +
        '</div>' +
        rmDeltaHtml(it.valor, it.valorB, repB ? repB.label : '') +
        '<div class="rm-kpi-spark">' +
        rmSparklineSvg(it.spark) +
        '</div>' +
        '</div>'
    )
    .join('');
}

// Cards secundários (Sonhos, Jornada, Applicash) — premium
function rmRenderSecundarios(rep) {
  const grid = document.getElementById('rmSecundariosGrid');
  if (!grid) return;

  // === Sonhos ===
  const sonhosBody =
    rep.sonhos.ativos === 0
      ? '<div style="text-align:center;padding:8px 0;font-size:13px;color:var(--cor-texto-mutado);"><i class="ph ph-shooting-star" style="font-size:28px;display:block;margin:0 auto 8px;opacity:0.4;"></i>Nenhum sonho cadastrado.</div>'
      : '<div class="rm-sec-kpi-row">' +
        '<div class="rm-sec-kpi"><div class="rm-sec-kpi-num">' +
        rep.sonhos.ativos +
        '</div><div class="rm-sec-kpi-label">Ativos</div></div>' +
        '<div class="rm-sec-kpi"><div class="rm-sec-kpi-num" style="color:var(--tinta-verde);">' +
        rep.sonhos.noPrazo +
        '</div><div class="rm-sec-kpi-label">No prazo</div></div>' +
        '<div class="rm-sec-kpi"><div class="rm-sec-kpi-num" style="color:var(--tinta-roxo);">' +
        rep.sonhos.progressoMedio.toFixed(0) +
        '%</div><div class="rm-sec-kpi-label">Progresso</div></div>' +
        '</div>' +
        rep.sonhos.lista
          .slice(0, 3)
          .map(
            (s) =>
              '<div style="margin-bottom:10px;">' +
              '<div class="rm-sec-meta-row"><span style="color:var(--cor-texto-principal);font-weight:600;">' +
              (s.nome || 'Sonho') +
              '</span><span style="font-family:\'DM Mono\',monospace;color:var(--cor-texto-mutado);font-size:11.5px;">' +
              s.pct.toFixed(0) +
              '%</span></div>' +
              '<div class="rm-sec-bar"><div class="rm-sec-bar-fill" style="width:' +
              Math.min(100, s.pct) +
              '%;background:linear-gradient(90deg,var(--rm-verde),#34d399);"></div></div>' +
              '</div>'
          )
          .join('') +
        (rep.sonhos.lista.length > 3
          ? '<div style="font-size:11px;color:var(--cor-texto-mutado);text-align:center;margin-top:6px;">+ ' +
            (rep.sonhos.lista.length - 3) +
            ' sonho(s)</div>'
          : '');
  const sonhosHtml =
    '<div class="rm-sec-card" data-tipo="sonhos">' +
    '<div class="rm-sec-header"><div class="rm-sec-header-row">' +
    '<div class="rm-sec-header-icon"><i class="ph-fill ph-shooting-star"></i></div>' +
    '<div><div class="rm-sec-header-title">Meus sonhos</div><div class="rm-sec-header-sub">Metas em andamento</div></div>' +
    '</div></div>' +
    '<div class="rm-sec-body">' +
    sonhosBody +
    '</div></div>';

  // === Jornada ===
  const totalMods = JORNADA_MODULOS.length;
  const prog = carregarJornadaProgresso();
  const concluidosTotal = JORNADA_MODULOS.filter(
    (m) => prog[m.id] && prog[m.id].concluidoEm
  ).length;
  const pctTrilha = totalMods ? (concluidosTotal / totalMods) * 100 : 0;
  const tagJornada =
    rep.jornadaModulosMes >= 1
      ? '<span class="rm-sec-tag ok"><i class="ph-bold ph-check-circle"></i> Meta do mês atingida</span>'
      : '<span class="rm-sec-tag bad"><i class="ph-bold ph-warning"></i> Sem módulo no mês</span>';
  const jornadaHtml =
    '<div class="rm-sec-card" data-tipo="jornada">' +
    '<div class="rm-sec-header"><div class="rm-sec-header-row">' +
    '<div class="rm-sec-header-icon"><i class="ph-fill ph-graduation-cap"></i></div>' +
    '<div><div class="rm-sec-header-title">Jornada Financeira</div><div class="rm-sec-header-sub">Capacitação prática</div></div>' +
    '</div></div>' +
    '<div class="rm-sec-body">' +
    '<div class="rm-sec-kpi-row">' +
    '<div class="rm-sec-kpi"><div class="rm-sec-kpi-num" style="color:var(--tinta-roxo);">' +
    rep.jornadaModulosMes +
    '</div><div class="rm-sec-kpi-label">No mês</div></div>' +
    '<div class="rm-sec-kpi"><div class="rm-sec-kpi-num">' +
    concluidosTotal +
    '/' +
    totalMods +
    '</div><div class="rm-sec-kpi-label">Trilha geral</div></div>' +
    '</div>' +
    '<div class="rm-sec-meta-row"><span style="color:var(--cor-texto-mutado);">Progresso da trilha</span><span style="font-family:\'DM Mono\',monospace;color:var(--rm-roxo);font-weight:700;font-size:11.5px;">' +
    pctTrilha.toFixed(0) +
    '%</span></div>' +
    '<div class="rm-sec-bar" style="margin-bottom:12px;"><div class="rm-sec-bar-fill" style="width:' +
    pctTrilha +
    '%;background:linear-gradient(90deg,var(--rm-roxo),#a78bfa);"></div></div>' +
    tagJornada +
    '</div></div>';

  // === Applicash ===
  const tagApp =
    rep.applicash.indicacoes >= 2
      ? '<span class="rm-sec-tag ok"><i class="ph-bold ph-check-circle"></i> Meta atingida (≥2)</span>'
      : rep.applicash.indicacoes === 1
        ? '<span class="rm-sec-tag warn"><i class="ph-bold ph-arrow-up"></i> Quase lá</span>'
        : '<span class="rm-sec-tag bad"><i class="ph-bold ph-warning"></i> Sem indicações ativas</span>';
  const appHtml =
    '<div class="rm-sec-card" data-tipo="applicash">' +
    '<div class="rm-sec-header"><div class="rm-sec-header-row">' +
    '<div class="rm-sec-header-icon"><i class="ph-fill ph-currency-dollar"></i></div>' +
    '<div><div class="rm-sec-header-title">Applicash $</div><div class="rm-sec-header-sub">Programa de indicações</div></div>' +
    '</div></div>' +
    '<div class="rm-sec-body">' +
    '<div class="rm-sec-kpi-row">' +
    '<div class="rm-sec-kpi"><div class="rm-sec-kpi-num" style="color:var(--tinta-azul);">' +
    rep.applicash.indicacoes +
    '</div><div class="rm-sec-kpi-label">Ativas</div></div>' +
    '<div class="rm-sec-kpi"><div class="rm-sec-kpi-num valor-mascarado" style="font-size:18px;color:var(--tinta-azul);">' +
    formatarMoeda(rep.applicash.receita) +
    '</div><div class="rm-sec-kpi-label">Cashback</div></div>' +
    '</div>' +
    tagApp +
    '</div></div>';

  grid.innerHTML = sonhosHtml + jornadaHtml + (rmApplicashAtivo() ? appHtml : '');
}

// ====== Gráficos premium ======
var rmChartSerieInst = null;
var rmChartPatrimonioInst = null;
var rmChartDonutInst = null;

function rmGradient(ctx, area, hexFrom, hexTo) {
  if (!ctx || !area) return hexFrom;
  const g = ctx.createLinearGradient(0, area.top, 0, area.bottom);
  g.addColorStop(0, hexFrom);
  g.addColorStop(1, hexTo);
  return g;
}

function rmRenderGraficos(yyyymmAtual, rep) {
  // Coleta série de 12 meses
  const labels = [];
  const arrEntr = [],
    arrDesp = [],
    arrInv = [],
    arrDiv = [],
    arrBens = [],
    arrSonhos = [],
    arrAplic = [],
    arrMerc = [];
  for (let i = 11; i >= 0; i--) {
    const ym = rmAddMonths(yyyymmAtual, -i);
    const { mes, ano } = rmYyyymmToMesAno(ym);
    labels.push(RM_NOMES_MESES_SHORT[mes] + '/' + String(ano).slice(2));
    const r = buildMonthlyReport(ym);
    arrEntr.push(r.entradas);
    arrDesp.push(r.despesasContas);
    arrInv.push(r.investimentos);
    arrDiv.push(r.dividendos);
    arrBens.push(r.bens);
    arrSonhos.push(r.aportesSonhos);
    arrAplic.push(r.patrimonioAplicado);
    arrMerc.push(r.patrimonioMercado);
  }
  const serie12 = {
    entradas: arrEntr,
    despesas: arrDesp,
    investimentos: arrInv,
    dividendos: arrDiv,
    bens: arrBens,
    sonhos: arrSonhos,
    aplicado: arrAplic,
    mercado: arrMerc,
  };

  // Legenda do fluxo (HTML)
  const leg = document.getElementById('rmFluxoLegenda');
  if (leg)
    leg.innerHTML = [
      { lbl: 'Entradas', cor: '#10b981' },
      { lbl: 'Despesas', cor: '#ef4444' },
      { lbl: 'Investimentos', cor: '#7c3aed' },
    ]
      .map(
        (l) =>
          '<div class="rm-chart-legend-item"><span class="rm-chart-legend-dot" style="--dot-cor:' +
          l.cor +
          ';"></span>' +
          l.lbl +
          '</div>'
      )
      .join('');

  // ===== Fluxo (linhas com gradient area) =====
  const ctx1 = document.getElementById('rmChartSerie');
  if (ctx1 && window.Chart) {
    if (rmChartSerieInst)
      try {
        rmChartSerieInst.destroy();
      } catch (_) {}
    rmChartSerieInst = new Chart(ctx1.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Entradas',
            data: arrEntr,
            borderColor: '#10b981',
            backgroundColor: (ctx) =>
              rmGradient(
                ctx.chart.ctx,
                ctx.chart.chartArea,
                'rgba(16,185,129,0.30)',
                'rgba(16,185,129,0)'
              ),
            fill: true,
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 0,
            pointHoverRadius: 5,
            pointBackgroundColor: '#10b981',
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
          },
          {
            label: 'Despesas',
            data: arrDesp,
            borderColor: '#ef4444',
            backgroundColor: (ctx) =>
              rmGradient(
                ctx.chart.ctx,
                ctx.chart.chartArea,
                'rgba(239,68,68,0.22)',
                'rgba(239,68,68,0)'
              ),
            fill: true,
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 0,
            pointHoverRadius: 5,
            pointBackgroundColor: '#ef4444',
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
          },
          {
            label: 'Investimentos',
            data: arrInv,
            borderColor: '#7c3aed',
            backgroundColor: (ctx) =>
              rmGradient(
                ctx.chart.ctx,
                ctx.chart.chartArea,
                'rgba(124,58,237,0.22)',
                'rgba(124,58,237,0)'
              ),
            fill: true,
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 0,
            pointHoverRadius: 5,
            pointBackgroundColor: '#7c3aed',
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          datalabels: { display: false },
          tooltip: {
            backgroundColor: 'rgba(15,23,42,0.95)',
            titleColor: '#fff',
            bodyColor: '#e2e8f0',
            padding: 12,
            cornerRadius: 10,
            displayColors: true,
            boxPadding: 4,
            titleFont: { size: 12, weight: 'bold' },
            bodyFont: { size: 12 },
            callbacks: { label: (c) => '  ' + c.dataset.label + ': ' + formatarMoeda(c.parsed.y) },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(148,163,184,0.15)', drawBorder: false },
            ticks: {
              callback: (v) => rmFormatarMoedaCompacta(v),
              font: { size: 10.5 },
              color: '#94a3b8',
              padding: 8,
            },
          },
          x: {
            grid: { display: false },
            ticks: { font: { size: 10.5, weight: '600' }, color: '#64748b' },
          },
        },
      },
    });
  }

  // ===== Investimentos (área aplicado + área mercado por cima) =====
  const ctx2 = document.getElementById('rmChartPatrimonio');
  if (ctx2 && window.Chart) {
    if (rmChartPatrimonioInst)
      try {
        rmChartPatrimonioInst.destroy();
      } catch (_) {}
    rmChartPatrimonioInst = new Chart(ctx2.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Valor de mercado',
            data: arrMerc,
            borderColor: '#10b981',
            backgroundColor: (ctx) =>
              rmGradient(
                ctx.chart.ctx,
                ctx.chart.chartArea,
                'rgba(16,185,129,0.30)',
                'rgba(16,185,129,0)'
              ),
            fill: true,
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 0,
            pointHoverRadius: 5,
            pointBackgroundColor: '#10b981',
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
          },
          {
            label: 'Valor aplicado',
            data: arrAplic,
            borderColor: '#7c3aed',
            borderDash: [4, 4],
            backgroundColor: 'transparent',
            fill: false,
            tension: 0.4,
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 5,
            pointBackgroundColor: '#7c3aed',
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              font: { size: 11, weight: '600' },
              color: '#64748b',
              usePointStyle: true,
              pointStyle: 'circle',
              padding: 14,
            },
          },
          datalabels: { display: false },
          tooltip: {
            backgroundColor: 'rgba(15,23,42,0.95)',
            titleColor: '#fff',
            bodyColor: '#e2e8f0',
            padding: 12,
            cornerRadius: 10,
            displayColors: true,
            boxPadding: 4,
            callbacks: { label: (c) => '  ' + c.dataset.label + ': ' + formatarMoeda(c.parsed.y) },
          },
        },
        scales: {
          y: {
            beginAtZero: false,
            grid: { color: 'rgba(148,163,184,0.15)' },
            ticks: {
              callback: (v) => rmFormatarMoedaCompacta(v),
              font: { size: 10.5 },
              color: '#94a3b8',
              padding: 8,
            },
          },
          x: {
            grid: { display: false },
            ticks: { font: { size: 10.5, weight: '600' }, color: '#64748b' },
          },
        },
      },
    });
  }
  // Pill de variação no header do gráfico de patrimônio
  const pill = document.getElementById('rmPatrimonioVariacao');
  if (pill) {
    const ganho = (rep.patrimonioMercado || 0) - (rep.patrimonioAplicado || 0);
    if (rep.patrimonioAplicado > 0) {
      const pct = (ganho / rep.patrimonioAplicado) * 100;
      pill.className = 'rm-chart-pill ' + (ganho < 0 ? 'neg' : '');
      pill.innerHTML = (ganho >= 0 ? '▲ +' : '▼ ') + pct.toFixed(1) + '%';
      pill.style.display = '';
    } else {
      pill.style.display = 'none';
    }
  }

  // ===== Donut: para onde foi o dinheiro =====
  rmRenderDonut(rep);

  return serie12;
}

function rmRenderDonut(rep) {
  const ctx = document.getElementById('rmChartDonut');
  if (!ctx) return;
  // Reconstrói categorias a partir de transações do mês
  const slices = [];
  try {
    const r =
      typeof calcularResumoMes === 'function'
        ? calcularResumoMes(rep.mes, rep.ano)
        : { despFixa: 0, despVar: 0, cartao: 0, sonho: 0, invFixo: 0, invVar: 0 };
    slices.push({
      lbl: 'Despesas fixas',
      val: r.despFixa || 0,
      cor: '#ef4444',
      bloco: 'despesa_fixa',
    });
    slices.push({
      lbl: 'Despesas variáveis',
      val: r.despVar || 0,
      cor: '#f97316',
      bloco: 'despesa_variavel',
    });
    slices.push({
      lbl: 'Cartão de crédito',
      val: r.cartao || 0,
      cor: '#f59e0b',
      bloco: 'cartao_credito',
    });
    slices.push({ lbl: 'Sonhos', val: r.sonho || 0, cor: '#ec4899' });
    slices.push({ lbl: 'Investimentos', val: (r.invFixo || 0) + (r.invVar || 0), cor: '#7c3aed' });
  } catch (_) {}
  const filtrados = slices.filter((s) => s.val > 0);
  const totalSaidas = filtrados.reduce((a, b) => a + b.val, 0);

  const legenda = document.getElementById('rmDonutLegenda');
  const totalEl = document.getElementById('rmDonutTotal');
  if (totalEl) totalEl.innerText = formatarMoeda(totalSaidas);
  if (filtrados.length === 0) {
    if (rmChartDonutInst)
      try {
        rmChartDonutInst.destroy();
      } catch (_) {}
    if (legenda)
      legenda.innerHTML =
        '<div style="font-size:13px;color:var(--cor-texto-mutado);text-align:center;padding:30px 0;"><i class="ph ph-chart-donut" style="font-size:30px;display:block;margin:0 auto 8px;opacity:0.4;"></i>Sem saídas neste mês</div>';
    if (ctx) ctx.style.opacity = '0.3';
    if (totalEl) totalEl.innerText = '—';
    return;
  }
  if (ctx) ctx.style.opacity = '1';

  if (window.Chart) {
    if (rmChartDonutInst)
      try {
        rmChartDonutInst.destroy();
      } catch (_) {}
    rmChartDonutInst = new Chart(ctx.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: filtrados.map((s) => s.lbl),
        datasets: [
          {
            data: filtrados.map((s) => s.val),
            backgroundColor: filtrados.map((s) => s.cor),
            borderColor: '#fff',
            borderWidth: 3,
            hoverOffset: 8,
            hoverBorderColor: '#fff',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        plugins: {
          legend: { display: false },
          datalabels: { display: false },
          tooltip: {
            backgroundColor: 'rgba(15,23,42,0.95)',
            titleColor: '#fff',
            bodyColor: '#e2e8f0',
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              label: (c) =>
                '  ' +
                c.label +
                ': ' +
                formatarMoeda(c.parsed) +
                ' (' +
                ((c.parsed / totalSaidas) * 100).toFixed(1) +
                '%)',
            },
          },
        },
      },
    });
  }
  if (legenda) {
    // Mesmo detalhe que vai no PDF: cada bloco de gasto abre nas categorias
    // que o usuário cadastrou (Mercado, Academia…).
    const detalhe = rmDetalhePorCategoria(rep.mes, rep.ano);
    const subHtml = (bloco) =>
      ((bloco && detalhe[bloco]) || [])
        .map(
          (c) =>
            '<div class="rm-donut-leg-sub">' +
            '<span class="rm-donut-leg-sub-label">' +
            c.label +
            '</span>' +
            '<span class="rm-donut-leg-sub-valor valor-mascarado">' +
            formatarMoeda(c.valor) +
            '</span>' +
            '</div>'
        )
        .join('');
    legenda.innerHTML = filtrados
      .map(
        (s) =>
          '<div class="rm-donut-leg-item">' +
          '<span class="rm-donut-leg-dot" style="background:' +
          s.cor +
          ';"></span>' +
          '<span class="rm-donut-leg-label">' +
          s.lbl +
          '</span>' +
          '<span class="rm-donut-leg-valor valor-mascarado">' +
          formatarMoeda(s.val) +
          '</span>' +
          '<span class="rm-donut-leg-pct">' +
          ((s.val / totalSaidas) * 100).toFixed(0) +
          '%</span>' +
          '</div>' +
          subHtml(s.bloco)
      )
      .join('');
  }
}

// Comparação on/off
var rmModoComparacao = false;
function rmToggleComparacao() {
  rmModoComparacao = !rmModoComparacao;
  const bar = document.getElementById('rmComparacaoBar');
  const lbl = document.getElementById('rmBtnCompararLabel');
  if (bar) bar.style.display = rmModoComparacao ? 'flex' : 'none';
  if (lbl) lbl.innerText = rmModoComparacao ? 'Sair da comparação' : 'Comparar com…';
  // Default mês B = mês anterior ao atual
  if (rmModoComparacao) {
    const seletor = document.getElementById('rmSeletorMes');
    const selB = document.getElementById('rmSeletorMesB');
    if (selB && !selB.value && seletor.value) selB.value = rmAddMonths(seletor.value, -1);
  }
  renderRelatorioMensal();
}

// Render principal
function renderRelatorioMensal() {
  const seletor = document.getElementById('rmSeletorMes');
  if (!seletor) return;
  if (!seletor.value) {
    const hoje = new Date();
    seletor.value = rmMesAnoToYyyymm(hoje.getMonth(), hoje.getFullYear());
  }
  const yyyymm = seletor.value;
  const rep = buildMonthlyReport(yyyymm);

  let repB = null;
  if (rmModoComparacao) {
    const yyyymmB = document.getElementById('rmSeletorMesB').value;
    if (yyyymmB) repB = buildMonthlyReport(yyyymmB);
  }

  // Empty state
  const empty = document.getElementById('rmEmptyState');
  const isFuturo = rmMesEhFuturo(yyyymm);
  if (!rep.hasData && isFuturo) {
    if (empty) {
      empty.style.display = '';
      empty.querySelector('h3').innerText = 'Mês futuro';
      empty.querySelector('p').innerText =
        'Este mês ainda não chegou. Selecione um mês atual ou passado.';
    }
  } else if (empty) {
    empty.style.display = 'none';
  }

  rmRenderTermometro(rep, repB);
  const serie12 = rmRenderGraficos(yyyymm, rep) || {
    entradas: [],
    despesas: [],
    investimentos: [],
    dividendos: [],
    bens: [],
  };
  rmRenderKpis(rep, repB, serie12);
  rmRenderSecundarios(rep);
}

// ====== Relatório impresso (PDF) ======
// O PDF é um documento à parte, montado a partir dos DADOS do mês (no app,
// dentro de um iframe; no servidor, num Chromium), sem a folha de estilo do
// app. Por isso as cores são fixas e as fontes vêm no próprio documento.
// Gráficos são HTML e SVG (sem <canvas>), nítidos em qualquer escala.

// Miolo dos SVGs da marca na raiz do repositório: appliquei-wordmark.svg (em
// tinta clara, para o cabeçalho escuro) e appliquei-icon.svg. Embutidos porque
// o PDF do servidor nasce de um setContent, sem origem de onde buscar o arquivo.
var RM_LOGO_PALAVRA =
  '<path fill="#f0faf4" d="M 477.57 425.75 C476.90,427.90 476.39,428.00 465.93,428.00 C459.92,428.00 455.00,427.63 455.00,427.17 C455.00,426.49 477.35,371.29 488.19,345.22 L 491.21 337.94 L 503.28 338.22 L 515.35 338.50 L 551.72 428.00 L 540.61 427.98 L 529.50 427.96 L 525.68 417.98 L 521.87 408.00 L 484.18 408.00 L 481.23 415.75 C479.60,420.01 477.96,424.51 477.57,425.75 ZM 650.00 419.79 L 650.00 452.00 L 631.00 452.00 L 631.00 367.00 L 650.00 367.00 L 650.00 376.14 L 653.36 372.58 C657.99,367.67 662.55,366.00 671.22,366.02 C680.49,366.05 685.10,368.10 691.20,374.88 C697.08,381.42 699.42,388.03 699.38,398.02 C699.35,406.34 696.72,413.67 691.55,419.77 C682.28,430.73 664.09,432.16 653.39,422.77 ZM 835.00 367.00 L 835.00 452.00 L 816.00 452.00 L 816.00 419.79 L 812.32 423.02 C810.30,424.80 807.16,426.87 805.35,427.63 C801.48,429.25 792.04,429.42 786.80,427.96 C780.78,426.29 773.57,419.87 770.35,413.31 C767.79,408.10 767.50,406.47 767.50,397.50 C767.50,386.25 769.10,381.37 775.01,374.64 C784.40,363.95 801.89,362.25 811.49,371.10 C813.82,373.24 816.03,375.00 816.41,375.00 C816.78,375.00 816.88,373.20 816.63,371.00 L 816.17 367.00 ZM 575.00 419.61 L 575.00 452.00 L 556.00 452.00 L 556.00 367.00 L 575.00 367.00 L 575.00 376.15 L 577.63 373.03 C581.89,367.96 587.44,365.68 595.50,365.69 C607.85,365.72 617.46,372.65 622.06,384.85 C625.06,392.81 624.48,405.34 620.76,412.50 C615.37,422.91 606.08,428.94 595.37,428.98 C588.18,429.00 582.76,427.02 578.25,422.71 ZM 964.20 425.69 C956.64,429.39 941.07,430.04 933.36,426.98 C927.15,424.52 919.59,418.09 917.07,413.13 C911.02,401.21 912.71,385.16 921.00,375.74 C926.94,368.99 935.22,365.66 946.00,365.69 C956.17,365.72 960.74,367.37 966.69,373.20 C972.12,378.51 975.04,385.42 975.73,394.64 L 976.29 402.00 L 954.14 402.00 C936.20,402.00 932.00,402.26 932.00,403.35 C932.00,405.90 936.54,411.50 940.02,413.25 C946.55,416.53 956.64,415.15 962.28,410.20 C963.93,408.75 964.43,409.00 969.02,413.52 L 973.97 418.40 L 971.79 420.72 C970.59,422.00 967.18,424.23 964.20,425.69 ZM 878.87 426.38 C869.60,431.00 857.44,429.63 850.66,423.19 C844.77,417.61 844.56,416.56 844.17,390.75 L 843.82 367.00 L 863.00 367.00 L 863.00 386.03 C863.00,406.61 863.79,410.75 868.16,413.09 C871.55,414.90 878.13,414.61 881.33,412.52 C886.51,409.13 887.00,406.82 887.00,386.05 L 887.00 367.00 L 906.00 367.00 L 906.00 428.00 L 888.00 428.00 L 888.00 424.00 C888.00,419.64 887.13,418.96 885.31,421.88 C884.66,422.91 881.77,424.93 878.87,426.38 ZM 727.00 338.28 L 727.00 428.00 L 708.00 428.00 L 708.00 337.00 L 711.35 337.00 C713.20,337.00 717.47,337.29 720.85,337.64 ZM 1003.00 367.00 L 1003.00 428.00 L 983.00 428.00 L 983.00 367.00 ZM 758.00 367.15 L 758.00 428.00 L 739.00 428.00 L 739.00 397.56 C739.00,380.82 739.34,366.97 739.75,366.79 C740.16,366.61 744.44,366.61 749.25,366.80 ZM 583.42 413.63 C587.27,415.38 594.58,414.65 598.00,412.19 C599.38,411.19 601.51,408.40 602.75,405.98 C608.38,394.97 602.54,381.49 591.60,380.26 C585.96,379.62 581.90,381.21 578.10,385.54 C571.06,393.55 574.06,409.39 583.42,413.63 ZM 795.02 412.75 C800.53,415.57 803.44,415.56 808.50,412.73 C814.36,409.45 817.29,403.29 816.65,395.60 C816.11,389.06 814.25,385.82 808.91,382.16 C806.16,380.27 804.57,379.91 800.68,380.27 C795.55,380.75 791.92,382.88 788.56,387.39 C786.92,389.59 786.50,391.64 786.50,397.50 C786.50,406.22 788.20,409.27 795.02,412.75 ZM 660.94 414.10 C664.53,415.25 670.01,414.39 672.91,412.21 C677.67,408.66 679.39,405.29 679.77,398.74 C680.45,386.86 673.95,379.42 663.68,380.30 C654.84,381.07 650.00,387.07 650.00,397.29 C650.00,406.55 653.32,411.65 660.94,414.10 ZM 490.46 390.25 C489.84,391.86 490.82,392.00 502.88,392.00 L 515.98 392.00 L 513.45 385.25 C505.85,365.03 503.45,359.00 502.97,359.00 C502.68,359.00 499.90,365.64 496.79,373.75 C493.68,381.86 490.83,389.29 490.46,390.25 ZM 754.03 356.48 C750.47,358.32 748.46,358.34 744.38,356.56 C738.11,353.84 736.24,347.39 739.96,341.30 C742.33,337.41 748.26,335.26 752.63,336.70 C755.99,337.82 760.00,343.26 760.00,346.70 C760.00,350.36 757.30,354.80 754.03,356.48 ZM 932.00 389.37 C932.00,390.80 933.68,391.00 945.43,391.00 L 958.86 391.00 L 957.95 387.84 C955.53,379.38 947.61,376.50 937.77,380.50 C935.72,381.33 932.00,387.05 932.00,389.37 Z"/><path fill="#10b981" d="M 995.00 350.00 C995.00,352.83 994.78,353.00 991.00,353.00 C987.26,353.00 987.00,352.81 987.00,350.11 C987.00,347.57 986.55,347.14 983.31,346.53 C979.20,345.76 970.00,341.39 970.00,340.21 C970.00,339.80 971.36,337.80 973.03,335.78 L 976.06 332.10 L 979.59 334.50 C986.00,338.85 995.80,338.95 998.40,334.69 C999.83,332.33 996.52,329.46 990.66,327.98 C976.71,324.46 971.00,320.00 971.00,312.63 C971.00,306.71 975.11,301.75 982.10,299.27 C986.37,297.76 987.00,297.17 987.00,294.77 C987.00,292.21 987.30,292.00 991.00,292.00 C994.78,292.00 995.00,292.17 995.00,295.00 C995.00,297.44 995.42,298.00 997.25,298.01 C999.59,298.02 1010.00,302.48 1010.00,303.47 C1010.00,303.79 1008.87,305.84 1007.48,308.03 L 1004.96 312.02 L 1001.02 310.01 C996.24,307.57 986.87,307.25 985.04,309.45 C982.48,312.54 984.26,314.43 992.00,316.81 C1002.88,320.17 1006.90,322.06 1009.07,324.82 C1011.68,328.14 1011.63,335.45 1008.98,339.81 C1007.00,343.04 1000.37,346.93 996.75,346.98 C995.48,346.99 995.00,347.82 995.00,350.00 Z"/>';
var RM_LOGO_ICONE =
  '<path fill="#10b981" d="M 382.88 483.12 C377.22,484.88 372.91,485.00 317.16,484.93 C263.51,484.86 256.89,484.68 251.40,483.11 C235.32,478.51 223.52,466.05 220.05,450.00 C219.18,446.00 218.95,429.03 219.18,387.95 L 219.50 331.39 L 223.22 323.86 C229.49,311.18 239.40,302.95 252.53,299.53 C261.17,297.28 371.69,297.25 380.31,299.49 C398.13,304.13 411.15,318.09 414.02,335.61 C415.28,343.28 415.25,438.48 413.99,447.19 C412.65,456.46 409.04,464.02 402.82,470.60 C396.64,477.13 391.27,480.50 382.88,483.12 Z"/><path fill="#ffffff" d="M 253.40 432.49 C255.20,434.29 256.98,435.00 259.71,435.00 C263.32,435.00 264.49,434.03 281.47,417.03 L 299.42 399.06 L 307.09 406.53 C311.55,410.87 314.06,413.65 316.87,413.99 C321.11,414.51 326.03,409.46 339.33,395.81 C340.34,394.77 341.41,393.68 342.52,392.54 C354.08,380.69 363.87,371.00 364.27,371.00 C364.67,371.00 365.00,374.57 365.00,378.93 C365.00,386.30 365.18,387.00 367.63,388.93 C371.29,391.80 376.45,391.64 379.55,388.55 C382.00,386.10 382.00,386.05 382.00,365.12 L 382.00 344.15 L 379.37 342.07 C376.90,340.13 375.45,340.00 356.80,340.00 C345.53,340.00 336.06,340.43 335.01,340.99 C332.12,342.54 330.54,348.47 332.04,352.10 C333.73,356.18 335.72,357.00 343.93,357.00 C347.82,357.00 351.00,357.34 351.00,357.76 C351.00,358.18 343.58,365.93 334.51,374.99 L 318.01 391.46 L 310.73 384.23 C304.10,377.65 303.09,377.00 299.41,377.00 C295.45,377.00 294.91,377.47 273.43,399.64 C253.39,420.33 251.47,422.61 251.19,426.13 C250.95,429.15 251.42,430.51 253.40,432.49 Z"/>';

// Tintas do texto no papel (fundo branco). Ficam aqui, e não no CSS, as que
// mudam com o dado: ganho ou perda, a cor de cada indicador.
var RM_PRINT_TINTA = {
  verde: '#047857',
  vermelho: '#B91C1C',
  roxo: '#6D28D9',
  azul: '#0369A1',
  ambar: '#9A4A07',
  texto: '#101E13',
};
// Fatias da distribuição: instituições por ordem de tamanho, depois "Outras" e
// os bens. Ordem fixa, e não a cor da instituição no app (mpCorInstituicao),
// porque aquela vem de um hash e duas instituições podem cair na mesma cor.
var RM_PRINT_FATIAS = ['#059669', '#2563EB', '#7C3AED', '#0891B2', '#DB2777', '#65A30D'];
var RM_PRINT_FATIA_OUTRAS = '#9DB0A3';
var RM_PRINT_FATIA_BENS = '#D97706';
// Limites que mantêm a página 1 numa folha: acima de RM_PRINT_MAX_INST
// instituições, as menores viram uma linha "Outras".
var RM_PRINT_MAX_INST = 6;
var RM_PRINT_MAX_CATS = 8;
var RM_PRINT_MESES_EVOLUCAO = 6;
// O que cada instituição guarda, na linha de baixo do nome (curto, para caber).
var RM_PRINT_CLASSES = {
  renda_fixa: 'Renda fixa',
  renda_variavel: 'Bolsa',
  reserva_emergencia: 'Reserva',
  previdencia: 'Previdência',
};

// A referência do mês: o fim dele, ou o fim de HOJE no mês corrente. Fim do
// dia, e não "agora": a renda fixa rende por fração de mês, e o documento
// precisa sair igual nas duas vezes que é montado no mesmo dia (o servidor
// compara o PDF do Telegram com o do app).
function rmRefDoMes(mes, ano) {
  const fimMes = new Date(ano, mes + 1, 0, 23, 59, 59, 999).getTime();
  const h = new Date();
  const fimHoje = new Date(h.getFullYear(), h.getMonth(), h.getDate(), 23, 59, 59, 999).getTime();
  return Math.min(fimMes, fimHoje);
}

// Patrimônio por instituição em refMs: caixa das contas + investimentos a
// valor de mercado, com o custo e o lucro já realizado ao lado (para o ganho
// do mês não confundir aporte ou resgate com rendimento).
//
// Não há histórico mensal por instituição (os snapshots da carteira guardam só
// a categoria), então a foto é refeita a partir das operações:
//  · renda variável: preço médio POR INSTITUIÇÃO, e a venda realiza lucro;
//  · renda fixa, reserva e previdência: custo em dinheiro — o resgate abate o
//    custo pelo valor resgatado, e o rendimento fica todo no valor de mercado.
// O valor de mercado de cada ativo (rendValorPosicaoEm) é dividido entre as
// instituições que o guardam pela fatia de cada uma: quantidade na renda
// variável, custo nas demais.
function rmPatrimonioPorInstituicaoEm(refMs) {
  const mapa = {};
  const garantir = (key, label) => {
    if (!mapa[key])
      mapa[key] = {
        key,
        label: label || 'A reconciliar',
        caixa: 0,
        mercado: 0,
        custo: 0,
        realizado: 0,
        classes: {},
      };
    else if (label && mapa[key].label === 'A reconciliar') mapa[key].label = label;
    return mapa[key];
  };
  let estimado = false;
  try {
    if (typeof mpCalcularSaldoPorInstituicao === 'function') {
      const cx = mpCalcularSaldoPorInstituicao(refMs);
      Object.keys(cx).forEach((k) => {
        garantir(k, cx[k].label).caixa += Number(cx[k].caixa) || 0;
      });
    }
  } catch (_) {}
  try {
    if (
      typeof historicoCompras === 'undefined' ||
      !Array.isArray(historicoCompras) ||
      typeof mpChaveInstOperacao !== 'function'
    )
      return { mapa, estimado };
    const tsOp = (op) => (op.data_op ? new Date(op.data_op).getTime() : 0);
    const ops = historicoCompras
      .filter((op) => {
        if (!op || !op.ticker) return false;
        const ts = op.data_op ? new Date(op.data_op).getTime() : null;
        return !(ts != null && isFinite(ts) && ts > refMs);
      })
      .sort((a, b) => tsOp(a) - tsOp(b));
    const categoriaDe = {};
    const partes = {};
    ops.forEach((op) => {
      const t = String(op.ticker).toUpperCase();
      if (!categoriaDe[t]) categoriaDe[t] = op.categoria || 'renda_variavel';
      const rv = categoriaDe[t] === 'renda_variavel';
      const ci = mpChaveInstOperacao(op);
      const id = t + '|' + ci.key;
      if (!partes[id])
        partes[id] = { t, key: ci.key, label: ci.label, qtd: 0, custo: 0, pm: 0, realizado: 0 };
      const p = partes[id];
      const preco = Number(op.preco_op || op.preco_pago) || 0;
      const qtd = Number(op.quantidade) || 0;
      const venda = (op.tipo || 'compra') === 'venda';
      if (rv) {
        if (venda) {
          p.realizado += qtd * (preco - p.pm);
          p.qtd -= qtd;
          p.custo -= qtd * p.pm;
        } else {
          p.qtd += qtd;
          p.custo += qtd * preco;
          p.pm = p.qtd > 0 ? p.custo / p.qtd : 0;
        }
      } else {
        const valor = qtd * preco;
        p.custo = venda ? Math.max(0, p.custo - valor) : p.custo + valor;
      }
    });
    const lista = Object.keys(partes).map((id) => partes[id]);
    lista.forEach((x) => {
      const b = garantir(x.key, x.label);
      const rv = categoriaDe[x.t] === 'renda_variavel';
      b.custo += rv ? (x.qtd > 0 ? x.custo : 0) : x.custo;
      b.realizado += x.realizado;
    });
    const posicao = typeof rendPosicaoEm === 'function' ? rendPosicaoEm(refMs).posicao : {};
    Object.keys(categoriaDe).forEach((t) => {
      if (typeof rendValorPosicaoEm !== 'function') return;
      const cat = categoriaDe[t];
      const rv = cat === 'renda_variavel';
      // Renda fixa e previdência valem pelo histórico de aplicações e resgates
      // do ativo, não pela quantidade: a quantidade só abre a porta.
      const p = rv ? posicao[t] : { qtd: 1, pm: 0, categoria: cat };
      const v = rendValorPosicaoEm(t, p, refMs);
      const valor = Math.max(0, Number(v.valor) || 0);
      if (valor < 0.005) return;
      if (v.estimado) estimado = true;
      const donos = lista.filter((x) => x.t === t);
      const peso = (x) => Math.max(0, rv ? x.qtd : x.custo);
      const base = donos.reduce((s, x) => s + peso(x), 0);
      donos.forEach((x) => {
        const fatia = base > 0 ? peso(x) / base : 1 / donos.length;
        if (!fatia) return;
        const b = garantir(x.key, x.label);
        b.mercado += valor * fatia;
        b.classes[cat] = (b.classes[cat] || 0) + valor * fatia;
      });
    });
  } catch (_) {}
  return { mapa, estimado };
}

// O que a página "Resumo do Patrimônio" mostra: patrimônio total (caixa +
// investimentos a mercado + bens) no fim do mês e do mês anterior, o
// rendimento do mês e o acumulado, as linhas por instituição e a evolução.
function rmDadosPatrimonio(rep) {
  const ant = rmYyyymmToMesAno(rmAddMonths(rep.yyyymm, -1));
  const fim = rmPatrimonioPorInstituicaoEm(rmRefDoMes(rep.mes, rep.ano));
  const ini = rmPatrimonioPorInstituicaoEm(rmRefDoMes(ant.mes, ant.ano));
  const lucro = (b) => (b ? b.mercado - b.custo + b.realizado : 0);
  const soma = (mapa, fn) => Object.keys(mapa).reduce((s, k) => s + fn(mapa[k]), 0);

  const insts = Object.keys(fim.mapa)
    .map((k) => {
      const b = fim.mapa[k];
      const a = ini.mapa[k];
      const ganho = lucro(b) - lucro(a);
      const base = a && a.mercado > 0.005 ? a.mercado : b.custo;
      return {
        key: k,
        label: b.label,
        caixa: b.caixa,
        mercado: b.mercado,
        classes: b.classes,
        valor: b.caixa + b.mercado,
        ganho,
        ganhoPct: base > 0.005 ? (ganho / base) * 100 : null,
        temInv: b.mercado > 0.005 || (!!a && a.mercado > 0.005),
      };
    })
    .filter((x) => Math.abs(x.valor) >= 0.005 || Math.abs(x.ganho) >= 0.005)
    .sort((x, y) => y.valor - x.valor);

  const bens = rep.bens || 0;
  const bensAnt = rmBensAteFimDoMes(ant.mes, ant.ano).total;
  const total = soma(fim.mapa, (b) => b.caixa + b.mercado) + bens;
  const totalAnt = soma(ini.mapa, (b) => b.caixa + b.mercado) + bensAnt;
  const mercado = soma(fim.mapa, (b) => b.mercado);
  const mercadoAnt = soma(ini.mapa, (b) => b.mercado);
  const custo = soma(fim.mapa, (b) => b.custo);
  const lucroFim = soma(fim.mapa, lucro);
  const ganhoMes = lucroFim - soma(ini.mapa, lucro);
  const baseMes = mercadoAnt > 0.005 ? mercadoAnt : custo;

  // Primeiro aporte: o "desde quando" do rendimento acumulado.
  let primeiro = null;
  const refFim = rmRefDoMes(rep.mes, rep.ano);
  if (typeof historicoCompras !== 'undefined' && Array.isArray(historicoCompras)) {
    historicoCompras.forEach((op) => {
      const ts = op && op.data_op ? new Date(op.data_op).getTime() : NaN;
      if (isFinite(ts) && ts <= refFim && (primeiro == null || ts < primeiro)) primeiro = ts;
    });
  }

  // Evolução: até RM_PRINT_MESES_EVOLUCAO meses terminando no do relatório,
  // sem os meses do começo em que ainda não havia patrimônio nenhum.
  const evolucao = [];
  for (let i = RM_PRINT_MESES_EVOLUCAO - 1; i >= 0; i--) {
    const ym = rmAddMonths(rep.yyyymm, -i);
    let valor;
    if (i === 0) valor = total;
    else if (i === 1) valor = totalAnt;
    else {
      const m = rmYyyymmToMesAno(ym);
      const foto = rmPatrimonioPorInstituicaoEm(rmRefDoMes(m.mes, m.ano));
      valor = soma(foto.mapa, (b) => b.caixa + b.mercado) + rmBensAteFimDoMes(m.mes, m.ano).total;
    }
    if (!evolucao.length && Math.abs(valor) < 0.005 && i > 0) continue;
    evolucao.push({ ym, valor });
  }

  return {
    insts,
    bens,
    bensQtd: rep.bensQtd || 0,
    total,
    totalAnt,
    mercado,
    mercadoAnt,
    custo,
    lucro: lucroFim,
    lucroPct: custo > 0.005 ? (lucroFim / custo) * 100 : null,
    ganhoMes,
    ganhoMesPct: baseMes > 0.005 ? (ganhoMes / baseMes) * 100 : null,
    temInvest: mercado > 0.005 || mercadoAnt > 0.005,
    primeiroAporte: primeiro,
    evolucao,
    estimado: fim.estimado || ini.estimado,
  };
}

function rmpEsc(s) {
  return String(s == null ? '' : s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
}
function rmpMoeda(v) {
  const n = Number(v) || 0;
  return typeof formatarMoeda === 'function' ? formatarMoeda(n) : 'R$ ' + n.toFixed(2);
}
// "R$ 901,3 mil", "R$ 1,25 mi"; abaixo de 10 mil, o valor cheio.
function rmpCurta(v) {
  const n = Number(v) || 0;
  const abs = Math.abs(n);
  const sinal = n <= -0.005 ? '−' : '';
  if (abs >= 1e6) return sinal + 'R$ ' + (abs / 1e6).toFixed(2).replace('.', ',') + ' mi';
  if (abs >= 1e4) return sinal + 'R$ ' + (abs / 1e3).toFixed(1).replace('.', ',') + ' mil';
  return sinal + rmpMoeda(abs);
}
function rmpComSinal(v) {
  const n = Number(v) || 0;
  if (Math.abs(n) < 0.005) return rmpCurta(0);
  return (n > 0 ? '+' : '−') + rmpCurta(Math.abs(n));
}
function rmpPct(v, comSinal) {
  if (v == null || !isFinite(v)) return '—';
  const txt = Math.abs(v).toFixed(1).replace('.', ',') + '%';
  if (!comSinal || txt === '0,0%') return txt;
  return (v > 0 ? '+' : '−') + txt;
}
function rmpClasseSinal(v) {
  return v >= 0.005 ? 'pos' : v <= -0.005 ? 'neg' : 'zero';
}
function rmpSeta(v) {
  return v >= 0.005 ? '▲ ' : v <= -0.005 ? '▼ ' : '';
}
// Mistura duas cores #rrggbb (t = quanto da segunda): o fundo e a tinta do
// quadradinho de iniciais saem da cor da fatia.
function rmpMisturar(hex, alvo, t) {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(alvo.slice(1), 16);
  const canal = (sh) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
  return '#' + [16, 8, 0].map((sh) => canal(sh).toString(16).padStart(2, '0')).join('');
}
function rmpListaNomes(nomes) {
  if (nomes.length <= 1) return nomes.join('');
  return nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
}
function rmpTituloSecao(titulo, nota) {
  return (
    '<div class="rmp-sec"><span class="rmp-sec-barra"></span><span class="rmp-sec-tit">' +
    titulo +
    '</span>' +
    (nota ? '<span class="rmp-sec-nota">' + nota + '</span>' : '') +
    '</div>'
  );
}

function rmConstruirRelatorioImprimivel(yyyymm) {
  const rep = buildMonthlyReport(yyyymm);
  const r = typeof calcularResumoMes === 'function' ? calcularResumoMes(rep.mes, rep.ano) : {};
  const term = typeof rmCalcularTermometro === 'function' ? rmCalcularTermometro(rep) : null;
  const pat = rmDadosPatrimonio(rep);
  const T = RM_PRINT_TINTA;
  const f = rmpMoeda;
  const mesCurto = (ym) => {
    const m = rmYyyymmToMesAno(ym);
    return RM_NOMES_MESES_SHORT[m.mes] + '/' + m.ano;
  };
  const ymAnt = rmAddMonths(rep.yyyymm, -1);
  const geradoEm = new Date().toLocaleDateString('pt-BR');
  const faixa = term ? term.faixa : null;
  const st = faixa ? faixa.status : 'cinza';
  const score = term ? Math.round(term.score) : null;

  // ---------- Cabeçalho e rodapé (as duas páginas) ----------
  const cabecalho = (n, titulo) => `
    <header class="rmp-cab">
      <svg class="rmp-cab-malha" aria-hidden="true" width="100%" height="100%">
        <defs>
          <pattern id="rmpMalha${n}" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="#34D399" stroke-opacity="0.10" stroke-width="1"></path></pattern>
          <pattern id="rmpEscala${n}" width="22" height="7" patternUnits="userSpaceOnUse"><rect x="0" y="0" width="1" height="7" fill="#34D399" fill-opacity="0.45"></rect></pattern>
          <radialGradient id="rmpHalo${n}" cx="0.85" cy="0.1" r="0.6"><stop offset="0" stop-color="#10B981" stop-opacity="0.22"></stop><stop offset="1" stop-color="#10B981" stop-opacity="0"></stop></radialGradient>
        </defs>
        <rect width="100%" height="100%" fill="url(#rmpHalo${n})"></rect>
        <rect width="100%" height="100%" fill="url(#rmpMalha${n})"></rect>
        <rect y="109" width="100%" height="7" fill="url(#rmpEscala${n})"></rect>
      </svg>
      <svg class="rmp-cab-sinal" aria-hidden="true" viewBox="0 0 140 116" width="140" height="116">
        <line x1="4" y1="77" x2="138" y2="77" stroke="#34D399" stroke-opacity="0.4" stroke-dasharray="3 4"></line>
        <path d="M14 97 C34 96 50 93 68 87 S96 75 108 59 S118 35 124 25" fill="none" stroke="#34D399" stroke-width="1.75" stroke-linecap="round"></path>
        <circle cx="124" cy="25" r="9" fill="none" stroke="#34D399" stroke-opacity="0.35"></circle>
        <circle cx="124" cy="25" r="4" fill="#34D399"></circle>
      </svg>
      <svg class="rmp-cab-logo" role="img" aria-label="Appliquei" viewBox="453 290 560 165" width="88" height="26" fill="none">${RM_LOGO_PALAVRA}</svg>
      <div class="rmp-eyebrow">Relatório Mensal · ${rep.label} · ${n}/2</div>
      ${n === 1 ? `<h1>${titulo}</h1>` : `<h2 class="rmp-titulo">${titulo}</h2>`}
      <div class="rmp-cab-score">
        <div class="rmp-cab-score-lbl">Termômetro</div>
        <div class="rmp-cab-score-n e-${st}">${score == null ? '—' : score}</div>
        <div class="rmp-cab-score-faixa e-${st}">${faixa ? faixa.rotulo : 'Sem dados'}</div>
      </div>
    </header>`;
  const rodape = (n) => `
    <footer class="rmp-rodape">
      <svg role="img" aria-label="Appliquei" viewBox="200 280 234 220" width="19" height="18" fill="none">${RM_LOGO_ICONE}</svg>
      <div><b>Appliquei</b> · gerado em ${geradoEm} · valores estimados, sem caráter de recomendação de investimento.</div>
      <div class="rmp-pag">${n} / 2</div>
    </footer>`;

  // ---------- Página 1: indicadores ----------
  const varTotal = pat.total - pat.totalAnt;
  const deltaTotal =
    Math.abs(pat.totalAnt) >= 0.005
      ? `<span class="rmp-delta ${rmpClasseSinal(varTotal)}">${rmpSeta(varTotal)}${rmpPct((varTotal / Math.abs(pat.totalAnt)) * 100, true)}</span><span class="rmp-muted">vs. ${mesCurto(ymAnt)} (${rmpComSinal(varTotal)})</span>`
      : '<span class="rmp-muted">primeiro mês com patrimônio registrado</span>';
  const kpiLinha = (cls, icone, rotulo, sub, valor, corValor, linha2) => `
        <div class="rmp-card rmp-kpi-linha ${cls}">
          <div class="rmp-ico">${icone}</div>
          <div class="rmp-kpi-txt"><div class="rmp-kpi-rot">${rotulo}</div><div class="rmp-kpi-sub">${sub}</div></div>
          <div class="rmp-kpi-dir"><div class="rmp-kpi-v" style="color:${corValor}">${valor}</div>${linha2}</div>
        </div>`;
  const corSinal = (v) => (v >= 0.005 ? T.verde : v <= -0.005 ? T.vermelho : T.texto);
  const kpiMes = pat.temInvest
    ? kpiLinha(
        'l-verde',
        '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="#059669"><rect x="4" y="12" width="4" height="8" rx="1"></rect><rect x="10" y="7" width="4" height="13" rx="1"></rect><rect x="16" y="3" width="4" height="17" rx="1"></rect></svg>',
        'Rendimento no mês',
        'sobre o que estava investido',
        rmpComSinal(pat.ganhoMes),
        corSinal(pat.ganhoMes),
        `<div class="rmp-kpi-p ${rmpClasseSinal(pat.ganhoMes)}">${rmpSeta(pat.ganhoMes)}${rmpPct(pat.ganhoMesPct, true)}</div>`
      )
    : kpiLinha(
        'l-verde',
        '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="#059669"><rect x="4" y="12" width="4" height="8" rx="1"></rect><rect x="10" y="7" width="4" height="13" rx="1"></rect><rect x="16" y="3" width="4" height="17" rx="1"></rect></svg>',
        'Rendimento no mês',
        'sem investimentos no mês',
        '—',
        T.texto,
        ''
      );
  const desde = pat.primeiroAporte
    ? (() => {
        const d = new Date(pat.primeiroAporte);
        return 'desde ' + RM_NOMES_MESES_LONG[d.getMonth()] + '/' + d.getFullYear();
      })()
    : 'sem investimentos registrados';
  const kpiAcum = kpiLinha(
    'l-roxo',
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#7C3AED" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"></rect><path d="M3.5 10h17M8 3v4M16 3v4"></path></svg>',
    'Rendimento acumulado',
    desde,
    pat.temInvest || Math.abs(pat.lucro) >= 0.005 ? rmpComSinal(pat.lucro) : '—',
    pat.lucro <= -0.005 ? T.vermelho : pat.temInvest ? T.roxo : T.texto,
    pat.lucroPct != null
      ? `<div class="rmp-kpi-p zero">${rmpPct(pat.lucroPct, true)} sobre o aplicado</div>`
      : ''
  );
  const indicadores = `
    <section class="rmp-kpis-pat">
      <div class="rmp-card rmp-kpi-grande l-azul">
        <div class="rmp-kpi-topo">
          <div class="rmp-ico"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#2563EB" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="6" rx="7" ry="3"></ellipse><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"></path><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"></path></svg></div>
          <div class="rmp-kpi-rot">Patrimônio total</div>
        </div>
        <div class="rmp-kpi-grande-v">${rmpCurta(pat.total)}</div>
        <div class="rmp-kpi-delta">${deltaTotal}</div>
      </div>
      <div class="rmp-kpis-col">${kpiMes}${kpiAcum}</div>
    </section>`;

  // ---------- Página 1: onde está o dinheiro ----------
  let linhas = pat.insts.map((x, i) => ({
    tipo: 'inst',
    nome: x.label,
    sub: (() => {
      const partes = [];
      if (Math.abs(x.caixa) >= 0.005) partes.push('Conta');
      Object.keys(x.classes)
        .sort((a, b) => x.classes[b] - x.classes[a])
        .forEach((c) => {
          if (x.classes[c] >= 0.005) partes.push(RM_PRINT_CLASSES[c] || c);
        });
      return partes.join(' · ');
    })(),
    ini: typeof mpIniciaisInstituicao === 'function' ? mpIniciaisInstituicao(x.label) : '?',
    valor: x.valor,
    ganho: x.temInv ? x.ganho : null,
    ganhoPct: x.temInv ? x.ganhoPct : null,
    cor: RM_PRINT_FATIAS[i % RM_PRINT_FATIAS.length],
  }));
  if (linhas.length > RM_PRINT_MAX_INST) {
    const resto = linhas.slice(RM_PRINT_MAX_INST - 1);
    const comGanho = resto.filter((x) => x.ganho != null);
    linhas = linhas.slice(0, RM_PRINT_MAX_INST - 1).concat({
      tipo: 'outras',
      nome: 'Outras',
      sub: resto.length + ' instituições',
      ini: '+' + resto.length,
      valor: resto.reduce((s, x) => s + x.valor, 0),
      ganho: comGanho.length ? comGanho.reduce((s, x) => s + x.ganho, 0) : null,
      ganhoPct: null,
      cor: RM_PRINT_FATIA_OUTRAS,
    });
  }
  if (pat.bens >= 0.005)
    linhas.push({
      tipo: 'bens',
      nome: 'Bens',
      sub:
        pat.bensQtd === 1 ? '1 bem (carro, casa, etc.)' : pat.bensQtd + ' bens (carro, casa, etc.)',
      ini: '',
      valor: pat.bens,
      ganho: null,
      ganhoPct: null,
      cor: RM_PRINT_FATIA_BENS,
    });
  const totalAbs = Math.abs(pat.total);
  const fatiaDe = (v) => (totalAbs >= 0.005 ? (v / totalAbs) * 100 : 0);
  const iconeBens =
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-6 8 6"></path><path d="M6 10v9h12v-9"></path><path d="M10 19v-5h4v5"></path></svg>';
  const linhasHtml = linhas
    .map((x) => {
      const part = fatiaDe(x.valor);
      const largura = Math.max(x.valor > 0 ? 1.5 : 0, Math.min(100, part)).toFixed(1);
      const ganhoHtml =
        x.ganho == null
          ? '<div class="mono zero">—</div>'
          : `<div class="mono ${rmpClasseSinal(x.ganho)}">${rmpComSinal(x.ganho)}</div>` +
            (x.ganhoPct != null
              ? `<div class="rmp-pct-l ${rmpClasseSinal(x.ganho)}">${rmpSeta(x.ganho)}${rmpPct(x.ganhoPct, true)}</div>`
              : '');
      return `
      <div class="rmp-tab rmp-tab-lin">
        <div class="rmp-inst"><div class="rmp-tile" style="background:${rmpMisturar(x.cor, '#ffffff', 0.86)};color:${rmpMisturar(x.cor, '#000000', 0.4)}">${x.tipo === 'bens' ? iconeBens : rmpEsc(x.ini)}</div><div class="rmp-inst-txt"><div class="n">${rmpEsc(x.nome)}</div>${x.sub ? `<div class="s">${rmpEsc(x.sub)}</div>` : ''}</div></div>
        <div class="mono">${rmpCurta(x.valor)}</div>
        <div>${ganhoHtml}</div>
        <div><div class="mono">${rmpPct(part)}</div><div class="rmp-trilho"><div style="width:${largura}%;background:${x.cor}"></div></div></div>
      </div>`;
    })
    .join('');
  const ondeEsta = `
    <section class="rmp-card rmp-onde">
      ${rmpTituloSecao(
        'Onde está o seu dinheiro',
        // Sem o histórico de cotações, a bolsa sai pela cotação mais recente:
        // o aviso fica aqui, e não no rodapé, para não custar uma linha à folha.
        pat.estimado ? 'Bolsa avaliada pela cotação mais recente' : 'Detalhamento por instituição'
      )}
      <div class="rmp-tab rmp-tab-cab"><div>Instituição</div><div>Saldo final<br>${mesCurto(rep.yyyymm)}</div><div>Ganho / perda<br>no mês</div><div>Participação<br>no patrimônio</div></div>
      ${linhasHtml || '<div class="rmp-vazio">Nenhuma conta, investimento ou bem registrado até o fim do mês.</div>'}
    </section>`;

  // ---------- Página 1: distribuição e evolução ----------
  const fatias = linhas.filter((x) => x.valor >= 0.005);
  const somaPos = fatias.reduce((s, x) => s + x.valor, 0);
  const RAIO = 50;
  const CIRC = 2 * Math.PI * RAIO;
  let acum = 0;
  const arcos = fatias
    .map((x) => {
      const len = (x.valor / somaPos) * CIRC;
      const arco = `<circle cx="60" cy="60" r="${RAIO}" stroke="${x.cor}" stroke-dasharray="${len.toFixed(2)} ${(CIRC - len).toFixed(2)}" stroke-dashoffset="${(-acum).toFixed(2)}"></circle>`;
      acum += len;
      return arco;
    })
    .join('');
  const rotuloRosca = fatias.length
    ? 'Gráfico de rosca: ' +
      fatias.map((x) => rmpEsc(x.nome) + ' ' + rmpPct((x.valor / somaPos) * 100)).join(', ')
    : 'Sem patrimônio para distribuir';
  const legenda = fatias
    .map(
      (x) =>
        `<div class="rmp-leg"><span class="q" style="background:${x.cor}"></span><span class="n">${rmpEsc(x.nome)}</span><span class="v">${rmpPct((x.valor / somaPos) * 100)}</span></div>`
    )
    .join('');
  const distribuicao = `
      <div class="rmp-card rmp-dist">
        ${rmpTituloSecao('Distribuição do patrimônio')}
        <div class="rmp-dist-corpo">
          <div class="rmp-rosca">
            <svg role="img" aria-label="${rotuloRosca}" viewBox="0 0 120 120" width="120" height="120">
              <circle cx="60" cy="60" r="${RAIO}" fill="none" stroke="#EDF0ED" stroke-width="14"></circle>
              <g transform="rotate(-90 60 60)" fill="none" stroke-width="14">${arcos}</g>
            </svg>
            <div class="rmp-rosca-meio"><div class="l">Total</div><div class="v">${rmpCurta(pat.total)}</div></div>
          </div>
          <div class="rmp-legendas">${legenda || '<div class="rmp-vazio">Sem patrimônio no mês.</div>'}</div>
        </div>
      </div>`;

  const evo = pat.evolucao;
  const maxEvo = Math.max(1, ...evo.map((e) => e.valor));
  const muitas = evo.length > 3;
  const larguraBarra = muitas ? 40 : 72;
  const varEvo = evo.length > 1 ? evo[evo.length - 1].valor - evo[evo.length - 2].valor : 0;
  const baseEvo = evo.length > 1 ? Math.abs(evo[evo.length - 2].valor) : 0;
  const pilula =
    evo.length > 1 && baseEvo >= 0.005
      ? `<div class="rmp-pilula ${rmpClasseSinal(varEvo)}">${rmpPct((varEvo / baseEvo) * 100, true)} (${rmpComSinal(varEvo)})</div>`
      : '<div class="rmp-pilula zero">primeiro mês registrado</div>';
  const rotuloBarra = (v) => (muitas ? rmFormatarMoedaCompacta(v).replace('R$ ', '') : rmpCurta(v));
  const barras = evo
    .map(
      (e, i) => `
          <div class="rmp-barra-col" style="width:${larguraBarra}px">
            <div class="rmp-barra-v">${rotuloBarra(e.valor)}</div>
            <div class="rmp-barra${i === evo.length - 1 ? ' atual' : ''}" style="height:${Math.max(2, (Math.max(0, e.valor) / maxEvo) * 70).toFixed(1)}px"></div>
          </div>`
    )
    .join('');
  const meses = evo
    .map((e) => {
      // Com muitas barras, "Jun/26" — "Jun/2026" não cabe embaixo de cada uma.
      const rot = muitas ? mesCurto(e.ym).replace(/\/\d\d(\d\d)$/, '/$1') : mesCurto(e.ym);
      return `<div style="width:${larguraBarra}px">${rot}</div>`;
    })
    .join('');
  const evolucao = `
      <div class="rmp-card rmp-evo">
        ${rmpTituloSecao('Evolução do patrimônio', muitas ? 'valores em R$' : '')}
        <div class="rmp-evo-pil">${pilula}</div>
        <div class="rmp-barras">${barras}</div>
        <div class="rmp-meses">${meses}</div>
      </div>`;

  // ---------- Página 1: destaques ----------
  const destaques = [];
  const comInv = pat.insts.filter((x) => x.temInv);
  const ganhou = comInv.filter((x) => x.ganho >= 0.005).sort((a, b) => b.ganho - a.ganho);
  const perdeu = comInv.filter((x) => x.ganho <= -0.005).sort((a, b) => a.ganho - b.ganho);
  if (!comInv.length) {
    destaques.push(
      'Ainda não há investimentos registrados: o patrimônio do mês é o saldo em conta' +
        (pat.bens >= 0.005 ? ' e os bens.' : '.')
    );
  } else {
    if (ganhou.length) {
      const m = ganhou[0];
      destaques.push(
        `<b>${rmpEsc(m.label)}</b> teve o maior ganho do mês: ${rmpComSinal(m.ganho)}` +
          (m.ganhoPct != null ? ` (${rmpPct(m.ganhoPct, true)})` : '') +
          `, e concentra ${rmpPct(fatiaDe(m.valor))} do patrimônio.`
      );
      const outros = ganhou.slice(1, 4);
      if (outros.length === 1)
        destaques.push(
          `<b>${rmpEsc(outros[0].label)}</b> também rendeu: ${rmpComSinal(outros[0].ganho)}` +
            (outros[0].ganhoPct != null ? ` (${rmpPct(outros[0].ganhoPct, true)}).` : '.')
        );
      else if (outros.length > 1) {
        const pcts = outros.map((x) => x.ganhoPct).filter((p) => p != null);
        destaques.push(
          `<b>${rmpEsc(rmpListaNomes(outros.map((x) => x.label)))}</b> também renderam` +
            (pcts.length
              ? `, entre ${rmpPct(Math.min(...pcts), true)} e ${rmpPct(Math.max(...pcts), true)}.`
              : '.')
        );
      }
    }
    if (perdeu.length === 1) {
      const m = perdeu[0];
      destaques.push(
        `${ganhou.length ? 'Única queda' : 'Queda'}: <b>${rmpEsc(m.label)}</b>, ${rmpComSinal(m.ganho)}` +
          (m.ganhoPct != null ? ` (${rmpPct(m.ganhoPct, true)})` : '') +
          `, com ${rmpPct(fatiaDe(m.valor))} do patrimônio.`
      );
    } else if (perdeu.length > 1) {
      destaques.push(
        `Quedas em <b>${rmpEsc(rmpListaNomes(perdeu.slice(0, 3).map((x) => x.label)))}</b>` +
          (perdeu.length > 3 ? ' e outras' : '') +
          `, somando ${rmpComSinal(perdeu.reduce((s, x) => s + x.ganho, 0))}.`
      );
    } else {
      destaques.push('Nenhuma instituição teve perda no mês.');
    }
  }
  if (rep.entradas >= 0.005 || rep.despesasTotais >= 0.005) {
    destaques.push(
      `No caixa: entraram ${f(rep.entradas)}, o consumo levou ${f(rep.despesasContas)}` +
        (rep.investimentos >= 0.005 ? ` e os aportes, ${f(rep.investimentos)}` : '') +
        `. ${rep.saldoFinal >= 0 ? 'Sobraram' : 'Faltaram'} <b>${f(Math.abs(rep.saldoFinal))}</b> no mês.`
    );
  }
  const destaquesHtml = `
    <section class="rmp-card rmp-dest">
      ${rmpTituloSecao('Destaques de ' + RM_NOMES_MESES_LONG[rep.mes].toLowerCase())}
      ${destaques
        .slice(0, 4)
        .map((d) => `<div class="rmp-dest-item"><span class="p"></span><div>${d}</div></div>`)
        .join('')}
    </section>`;

  // ---------- Página 2: termômetro ----------
  const chip = { verde: 'OK', amarelo: 'Atenção', vermelho: 'Fora', cinza: 'Sem dados' };
  const critHtml = term
    ? term.criterios
        .map(
          (c) => `
        <div class="rmp-crit rmp-crit-lin">
          <div class="n">${rmpEsc(c.label)}</div>
          <div class="mono dir">${rmpEsc(c.valor)}</div>
          <div class="mono dir e-${c.status}">${rmpEsc(c.meta || '')}</div>
          <div class="dir"><span class="rmp-chip chip-${c.status}">${chip[c.status] || ''}</span></div>
        </div>`
        )
        .join('')
    : '';
  const termometro = term
    ? `
    <section class="rmp-card rmp-term">
      ${rmpTituloSecao('Termômetro financeiro', 'Cada critério vale: verde 100 · amarelo 50 · vermelho 0')}
      <div class="rmp-term-topo">
        <div class="rmp-term-score">
          <div class="n e-${st}">${score}</div>
          <div class="lado"><div class="de">/100</div><div class="rmp-chip chip-${st}">${faixa.rotulo}</div></div>
        </div>
        <div class="rm-print-faixas">${rmBarraFaixasHtml(term.score, { impressao: true })}</div>
      </div>
      <div class="rmp-crit rmp-crit-cab"><div>Critério</div><div class="dir">Valor</div><div class="dir">Meta</div><div class="dir">Status</div></div>
      ${critHtml}
    </section>`
    : '';

  // ---------- Página 2: resumo do mês ----------
  const pctEntrada = (v) =>
    rep.entradas > 0 ? rmpPct((v / rep.entradas) * 100) + ' da entrada' : 'sem entradas no mês';
  const kpi = (label, val, cor, linha, sub) =>
    `<div class="rm-print-kpi ${linha}"><div class="k-lbl">${label}</div><div class="k-val" style="color:${cor || T.texto}">${val}</div><div class="k-sub">${sub}</div></div>`;
  const resumo = `
    <section class="rmp-resumo">
      ${rmpTituloSecao('Resumo do mês', 'Saldo = entradas − despesas − aportes − sonhos')}
      <div class="rmp-kpis3">
        ${kpi('Entradas', f(rep.entradas), T.verde, 'l-verde', 'receitas e resgates')}
        ${kpi('Despesas de consumo', f(rep.despesasContas), T.vermelho, 'l-vermelho', pctEntrada(rep.despesasContas))}
        ${kpi('Investimentos (aportes)', f(rep.investimentos), T.roxo, 'l-roxo', pctEntrada(rep.investimentos))}
      </div>
      <div class="rmp-kpis4">
        ${kpi('Saldo do mês', f(rep.saldoFinal), rep.saldoFinal >= 0 ? T.verde : T.vermelho, 'l-verde2', rep.saldoFinal >= 0 ? 'o que sobrou no caixa' : 'o que faltou no caixa')}
        ${kpi('Dividendos', f(rep.dividendos), T.azul, 'l-azul2', 'proventos do mês')}
        ${kpi('Investimentos (mercado)', rmpCurta(pat.mercado), T.texto, 'l-azul', 'carteira ao fim do mês')}
        ${kpi('Bens (carro, casa, etc.)', rmpCurta(rep.bens), T.ambar, 'l-ambar', rep.bensQtd ? (rep.bensQtd === 1 ? '1 bem cadastrado' : rep.bensQtd + ' bens cadastrados') : 'nenhum bem cadastrado')}
      </div>
    </section>`;

  // ---------- Página 2: para onde foi o dinheiro ----------
  // `bloco` liga a barra à classificação contábil, que é a chave do detalhe
  // por categoria. Sonhos e aportes não têm bloco porque não são categorizados.
  const detalhe = rmDetalhePorCategoria(rep.mes, rep.ano);
  const distItens = [
    { l: 'Despesas fixas', v: r.despFixa || 0, c: '#EF4444', bloco: 'despesa_fixa' },
    { l: 'Despesas variáveis', v: r.despVar || 0, c: '#F97316', bloco: 'despesa_variavel' },
    { l: 'Cartão de crédito', v: r.cartao || 0, c: '#D97706', bloco: 'cartao_credito' },
    { l: 'Sonhos', v: r.sonho || 0, c: '#EC4899' },
    { l: 'Investimentos (aportes)', v: (r.invFixo || 0) + (r.invVar || 0), c: '#7C3AED' },
  ].filter((x) => x.v > 0);
  const maxDist = Math.max(1, ...distItens.map((x) => x.v));
  const catsHtml = (bloco) => {
    let lista = (bloco && detalhe[bloco]) || [];
    if (!lista.length) return '';
    if (lista.length > RM_PRINT_MAX_CATS) {
      const resto = lista.slice(RM_PRINT_MAX_CATS - 1);
      lista = lista.slice(0, RM_PRINT_MAX_CATS - 1).concat({
        label: 'Outras (' + resto.length + ')',
        valor: resto.reduce((s, c) => s + c.valor, 0),
      });
    }
    return (
      '<div class="rm-print-cats">' +
      lista
        .map(
          (c) =>
            `<div class="rm-print-cat"><span>${rmpEsc(c.label)}</span><span class="mono">${f(c.valor)}</span></div>`
        )
        .join('') +
      '</div>'
    );
  };
  const distHtml =
    distItens
      .map(
        (x) => `
      <div class="rm-print-bar-row">
        <div class="rm-print-bar-head"><span>${x.l}</span><span class="mono">${f(x.v)}</span></div>
        <div class="rm-print-bar-track"><div class="rm-print-bar-fill" style="width:${((x.v / maxDist) * 100).toFixed(1)}%;background:${x.c}"></div></div>
        ${catsHtml(x.bloco)}
      </div>`
      )
      .join('') || '<div class="rmp-vazio">Sem saídas registradas neste mês.</div>';
  const paraOnde = `
    <section class="rmp-card rmp-para-onde">
      ${rmpTituloSecao('Para onde foi o dinheiro', 'Saídas do mês, com o detalhe por categoria')}
      ${distHtml}
    </section>`;

  return `
  <div class="rm-print">
    <style>
      .rm-print { width:100%;max-width:703px;margin:0 auto;font-family:'Figtree',Arial,sans-serif;color:#101E13;font-size:13px;line-height:1.4; }
      .rm-print * { box-sizing:border-box; }
      .rm-print b { color:#101E13; }
      .rm-print .mono { font-family:'DM Mono',monospace;font-weight:500; }
      .rm-print .dir { text-align:right; }
      .rm-print .pos { color:#047857; }
      .rm-print .neg { color:#B91C1C; }
      .rm-print .zero, .rm-print .rmp-muted { color:#546E5B; }
      .rm-print .rmp-pagina + .rmp-pagina { break-before:page;page-break-before:always; }
      .rm-print .rmp-pagina > * + * { margin-top:8px; }
      .rm-print section, .rm-print header, .rm-print footer { break-inside:avoid;page-break-inside:avoid; }

      .rm-print .rmp-cab { position:relative;height:116px;background:#0B1410;border-radius:14px;overflow:hidden; }
      .rm-print .rmp-cab-malha { position:absolute;left:0;top:0;width:100%;height:100%; }
      .rm-print .rmp-cab-sinal { position:absolute;right:136px;top:0; }
      .rm-print .rmp-cab-logo { position:absolute;left:28px;top:18px; }
      .rm-print .rmp-eyebrow { position:absolute;left:28px;top:52px;font-family:'DM Mono',monospace;font-size:11.5px;letter-spacing:.16em;line-height:16px;text-transform:uppercase;color:#34D399; }
      .rm-print .rmp-cab h1, .rm-print .rmp-cab .rmp-titulo { position:absolute;left:28px;top:68px;margin:0;font-family:'Syne',sans-serif;font-weight:800;font-size:30px;line-height:36px;letter-spacing:-.02em;color:#F0FAF4; }
      .rm-print .rmp-cab-score { position:absolute;right:28px;top:14px;text-align:right; }
      .rm-print .rmp-cab-score-lbl { font-family:'DM Mono',monospace;font-size:11.5px;letter-spacing:.14em;line-height:16px;text-transform:uppercase;color:#9FB3AA; }
      .rm-print .rmp-cab-score-n { margin-top:2px;font-family:'Syne',sans-serif;font-weight:800;font-size:44px;line-height:48px;letter-spacing:-.02em; }
      .rm-print .rmp-cab-score-faixa { font-family:'DM Mono',monospace;font-size:11.5px;letter-spacing:.12em;line-height:16px;text-transform:uppercase; }
      .rm-print .rmp-cab .e-verde { color:#34D399; }
      .rm-print .rmp-cab .e-amarelo { color:#FBBF24; }
      .rm-print .rmp-cab .e-vermelho { color:#F87171; }
      .rm-print .rmp-cab .e-cinza { color:#9FB3AA; }
      .rm-print .e-verde { color:#047857; }
      .rm-print .e-amarelo { color:#92400E; }
      .rm-print .e-vermelho { color:#B91C1C; }
      .rm-print .e-cinza { color:#546E5B; }

      .rm-print .rmp-card { background:#fff;border:1px solid #DFE7E0;border-radius:14px; }
      .rm-print .l-azul { border-bottom:3px solid #2563EB; }
      .rm-print .l-verde { border-bottom:3px solid #10B981; }
      .rm-print .l-verde2 { border-bottom:3px solid #059669; }
      .rm-print .l-roxo { border-bottom:3px solid #7C3AED; }
      .rm-print .l-vermelho { border-bottom:3px solid #EF4444; }
      .rm-print .l-azul2 { border-bottom:3px solid #0EA5E9; }
      .rm-print .l-ambar { border-bottom:3px solid #D97706; }
      .rm-print .rmp-sec { display:flex;align-items:center;gap:8px;height:22px;margin-bottom:6px; }
      .rm-print .rmp-sec-barra { width:3px;height:16px;border-radius:2px;background:#10B981; }
      .rm-print .rmp-sec-tit { font-family:'Syne',sans-serif;font-size:15px;font-weight:700;color:#101E13; }
      .rm-print .rmp-sec-nota { margin-left:auto;font-size:12px;color:#546E5B; }
      .rm-print .rmp-vazio { font-size:12.5px;color:#546E5B;padding:10px 0; }

      .rm-print .rmp-kpis-pat { display:flex;gap:8px;align-items:stretch; }
      .rm-print .rmp-kpi-grande { flex:none;width:290px;padding:10px 16px;display:flex;flex-direction:column;gap:4px; }
      .rm-print .rmp-kpi-topo { display:flex;align-items:center;gap:10px; }
      .rm-print .rmp-ico { flex:none;width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center; }
      .rm-print .l-azul .rmp-ico { background:#EFF6FF; }
      .rm-print .l-verde .rmp-ico { background:#ECFDF5; }
      .rm-print .l-roxo .rmp-ico { background:#F5F3FF; }
      .rm-print .rmp-kpi-rot { font-size:12px;font-weight:700;letter-spacing:.08em;line-height:16px;text-transform:uppercase;color:#3B5440; }
      .rm-print .rmp-kpi-grande-v { font-family:'DM Mono',monospace;font-size:27px;font-weight:500;line-height:32px;color:#101E13; }
      .rm-print .rmp-kpi-delta { display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;font-size:12px;line-height:16px; }
      .rm-print .rmp-delta { font-size:13px;font-weight:700; }
      .rm-print .rmp-kpis-col { flex:1;min-width:0;display:flex;flex-direction:column;gap:8px; }
      .rm-print .rmp-kpi-linha { flex:1;padding:5px 14px;display:flex;align-items:center;gap:10px; }
      .rm-print .rmp-kpi-txt { flex:1;min-width:0; }
      .rm-print .rmp-kpi-sub { font-size:12px;line-height:16px;color:#546E5B; }
      .rm-print .rmp-kpi-dir { flex:none;text-align:right; }
      .rm-print .rmp-kpi-v { font-family:'DM Mono',monospace;font-size:18px;font-weight:500;line-height:22px; }
      .rm-print .rmp-kpi-p { font-size:12px;font-weight:700;line-height:15px; }
      .rm-print .rmp-kpi-p.zero { font-weight:400; }

      .rm-print .rmp-onde { padding:10px 16px 2px; }
      .rm-print .rmp-tab { display:grid;grid-template-columns:minmax(0,1fr) 108px 112px 150px;column-gap:12px; }
      .rm-print .rmp-tab-cab { align-items:end;padding:4px 0 7px;border-bottom:1px solid #C4D2C7;font-size:11.5px;font-weight:700;letter-spacing:.05em;line-height:14px;text-transform:uppercase;color:#546E5B; }
      .rm-print .rmp-tab-lin { align-items:center;padding:4px 0;border-bottom:1px solid #EDF0ED;font-size:13px;line-height:17px; }
      .rm-print .rmp-tab-lin:last-child { border-bottom:0; }
      .rm-print .rmp-inst { display:flex;align-items:center;gap:11px;min-width:0; }
      .rm-print .rmp-tile { flex:none;width:29px;height:29px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:12.5px;font-weight:700; }
      .rm-print .rmp-inst-txt { min-width:0; }
      .rm-print .rmp-inst-txt .n { font-size:13.5px;font-weight:600;line-height:16px;color:#101E13;white-space:nowrap;overflow:hidden;text-overflow:ellipsis; }
      .rm-print .rmp-inst-txt .s { font-size:12px;line-height:14px;color:#546E5B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis; }
      .rm-print .rmp-pct-l { font-size:12px;font-weight:700;line-height:14px; }
      .rm-print .rmp-trilho { height:7px;border-radius:4px;background:#EDF0ED;margin-top:3px;overflow:hidden; }
      .rm-print .rmp-trilho > div { height:7px;border-radius:4px; }

      .rm-print .rmp-graficos { display:flex;gap:8px;align-items:stretch; }
      .rm-print .rmp-dist { flex:none;width:340px;padding:10px 16px; }
      .rm-print .rmp-dist-corpo { display:flex;align-items:center;gap:14px; }
      .rm-print .rmp-rosca { position:relative;flex:none;width:120px;height:120px; }
      .rm-print .rmp-rosca-meio { position:absolute;left:0;top:0;width:120px;height:120px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px; }
      .rm-print .rmp-rosca-meio .l { font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#546E5B; }
      .rm-print .rmp-rosca-meio .v { font-family:'DM Mono',monospace;font-size:11px;font-weight:500;color:#101E13; }
      .rm-print .rmp-legendas { flex:1;min-width:0;display:flex;flex-direction:column;gap:5px; }
      .rm-print .rmp-leg { display:flex;align-items:center;gap:8px;font-size:12.5px;line-height:17px; }
      .rm-print .rmp-leg .q { flex:none;width:10px;height:10px;border-radius:3px; }
      .rm-print .rmp-leg .n { flex:1;min-width:0;font-weight:500;color:#3B5440;white-space:nowrap;overflow:hidden;text-overflow:ellipsis; }
      .rm-print .rmp-leg .v { flex:none;font-family:'DM Mono',monospace;font-weight:500;color:#101E13; }
      .rm-print .rmp-evo { flex:1;min-width:0;padding:10px 16px;display:flex;flex-direction:column; }
      .rm-print .rmp-evo-pil { display:flex;justify-content:center;margin-bottom:4px; }
      .rm-print .rmp-pilula { font-size:12px;font-weight:700;line-height:16px;border-radius:10px;padding:1px 10px;border:1px solid #C4D2C7;background:#F2F5F2;color:#3B5440; }
      .rm-print .rmp-pilula.pos { color:#065F46;background:#ECFDF5;border-color:#6EE7B7; }
      .rm-print .rmp-pilula.neg { color:#991B1B;background:#FEF2F2;border-color:#FCA5A5; }
      .rm-print .rmp-barras { display:flex;justify-content:center;align-items:flex-end;gap:12px;height:90px;border-bottom:1px solid #C4D2C7; }
      .rm-print .rmp-barra-col { display:flex;flex-direction:column;align-items:center;gap:3px; }
      .rm-print .rmp-barra-v { font-family:'DM Mono',monospace;font-size:11px;font-weight:500;line-height:14px;color:#101E13;white-space:nowrap; }
      .rm-print .rmp-barra { width:100%;border-radius:5px 5px 0 0;background:#C4D2C7; }
      .rm-print .rmp-barra.atual { background:#10B981; }
      .rm-print .rmp-meses { display:flex;justify-content:center;gap:12px;margin-top:4px;font-size:11.5px;line-height:15px;color:#546E5B;text-align:center; }

      .rm-print .rmp-dest { padding:10px 16px; }
      .rm-print .rmp-dest-item { display:flex;gap:10px;font-size:12.5px;line-height:17px;color:#3B5440; }
      .rm-print .rmp-dest-item + .rmp-dest-item { margin-top:3px; }
      .rm-print .rmp-dest-item .p { flex:none;width:7px;height:7px;margin-top:5px;border-radius:50%;background:#10B981; }

      .rm-print .rmp-rodape { display:flex;align-items:center;gap:8px;border-top:1px solid #C4D2C7;padding-top:6px;font-size:11px;line-height:15px;color:#546E5B; }
      .rm-print .rmp-rodape svg { flex:none; }
      .rm-print .rmp-pag { margin-left:auto;font-family:'DM Mono',monospace;letter-spacing:.12em; }

      .rm-print .rmp-term { padding:10px 16px 4px; }
      .rm-print .rmp-term-topo { display:flex;align-items:center;gap:22px;margin:2px 0 6px; }
      .rm-print .rmp-term-score { flex:none;display:flex;align-items:center;gap:10px; }
      .rm-print .rmp-term-score .n { font-family:'Syne',sans-serif;font-weight:800;font-size:46px;line-height:50px;letter-spacing:-.02em; }
      .rm-print .rmp-term-score .lado { display:flex;flex-direction:column;align-items:flex-start;gap:4px; }
      .rm-print .rmp-term-score .de { font-family:'DM Mono',monospace;font-size:12px;line-height:14px;color:#546E5B; }
      .rm-print .rm-print-faixas { flex:1;min-width:0; }
      .rm-print .rmp-chip { display:inline-block;font-size:11.5px;font-weight:700;letter-spacing:.06em;line-height:16px;padding:1px 9px;border-radius:999px;text-transform:uppercase; }
      .rm-print .chip-verde { background:#D1FAE5;color:#065F46; }
      .rm-print .chip-amarelo { background:#FEF3C7;color:#92400E; }
      .rm-print .chip-vermelho { background:#FEE2E2;color:#991B1B; }
      .rm-print .chip-cinza { background:#EDF0ED;color:#3B5440; }
      .rm-print .rmp-crit { display:grid;grid-template-columns:minmax(0,1fr) 110px 90px 100px;column-gap:12px;align-items:center; }
      .rm-print .rmp-crit-cab { padding:5px 0;border-bottom:1px solid #C4D2C7;font-size:11.5px;font-weight:700;letter-spacing:.05em;line-height:15px;text-transform:uppercase;color:#546E5B; }
      .rm-print .rmp-crit-lin { height:27px;border-bottom:1px solid #EDF0ED;font-size:13px; }
      .rm-print .rmp-crit-lin:last-child { border-bottom:0; }
      .rm-print .rmp-crit-lin .n { font-weight:600; }

      .rm-print .rmp-kpis3 { display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px; }
      .rm-print .rmp-kpis4 { display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:8px; }
      .rm-print .rm-print-kpi { background:#fff;border:1px solid #DFE7E0;border-radius:14px;padding:7px 12px; }
      .rm-print .rm-print-kpi .k-lbl { font-size:12px;font-weight:600;line-height:15px;color:#3B5440; }
      .rm-print .rmp-kpis4 .k-lbl { min-height:30px; }
      .rm-print .rm-print-kpi .k-val { font-family:'DM Mono',monospace;font-size:20px;font-weight:500;line-height:28px; }
      .rm-print .rmp-kpis4 .k-val { font-size:16.5px;line-height:24px; }
      .rm-print .rm-print-kpi .k-sub { font-size:12px;line-height:15px;color:#546E5B; }

      .rm-print .rmp-para-onde { padding:10px 16px 8px;break-inside:auto;page-break-inside:auto; }
      .rm-print .rm-print-bar-row { margin-top:6px;break-inside:avoid;page-break-inside:avoid; }
      .rm-print .rm-print-bar-head { display:flex;justify-content:space-between;align-items:baseline;font-size:13px;line-height:18px;margin-bottom:3px;font-weight:600; }
      .rm-print .rm-print-bar-track { height:10px;border-radius:5px;background:#EDF0ED;overflow:hidden; }
      .rm-print .rm-print-bar-fill { height:100%;border-radius:5px; }
      .rm-print .rm-print-cats { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:24px;margin-top:4px; }
      .rm-print .rm-print-cat { display:flex;justify-content:space-between;gap:10px;font-size:12px;line-height:17px;color:#3B5440;border-bottom:1px solid #EDF0ED; }
      .rm-print .rm-print-cat .mono { color:#101E13;font-weight:400; }
    </style>

    <div class="rmp-pagina">
      ${cabecalho(1, 'Resumo do Patrimônio')}
      ${indicadores}
      ${ondeEsta}
      <section class="rmp-graficos">${distribuicao}${evolucao}</section>
      ${destaquesHtml}
      ${rodape(1)}
    </div>

    <div class="rmp-pagina">
      ${cabecalho(2, 'Fluxo do mês')}
      ${termometro}
      ${resumo}
      ${paraOnde}
      ${rodape(2)}
    </div>
  </div>`;
}

// O documento que vai para a impressão: o relatório dentro de páginas A4 com
// as margens e as cores de fundo forçadas. Separado de rmExportarPDF para o
// Relatório Mensal pelo Telegram (scripts/relatorio-telegram.js) imprimir
// EXATAMENTE este documento — mesmo HTML, mesmo @page — num Chromium no
// servidor, em vez de um modelo parecido.
function rmDocumentoImprimivel(ym) {
  const inner = rmConstruirRelatorioImprimivel(ym);

  // As fontes da marca (Syne, Figtree, DM Mono) vêm no próprio documento: o
  // iframe da impressão não herda as do app. Sem rede, cai na fonte do sistema.
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>relatorio-mensal-${ym}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=Figtree:wght@400;500;600;700&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 portrait; margin: 14mm 12mm; }
    html, body {
      margin: 0; padding: 0; background: #fff;
      /* Garante que cores de fundo (cabeçalho, barras, cartões) sejam impressas. */
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
  </style>
</head>
<body>${inner}
<script>
  // Encaixe na folha: a página que passa um pouco da A4 encolhe (até 80%)
  // para caber; mais que isso, o excesso segue para a folha seguinte. Roda de
  // novo com as fontes carregadas e antes de imprimir, que mudam a altura.
  (function () {
    // A4 com as margens do @page tem 1016,7 px CSS úteis; a folga cobre o
    // arredondamento das linhas depois do zoom.
    var LIMITE = 1004;
    function encaixar() {
      var paginas = document.querySelectorAll('.rmp-pagina');
      for (var i = 0; i < paginas.length; i++) {
        var p = paginas[i];
        var z = 1;
        p.style.zoom = '';
        // Mede de novo depois de cada zoom: a altura não encolhe na proporção exata.
        for (var k = 0; k < 4; k++) {
          var h = p.getBoundingClientRect().height;
          if (h <= LIMITE) break;
          z = (z * LIMITE) / h;
          if (z < 0.8) {
            p.style.zoom = '';
            break;
          }
          p.style.zoom = z.toFixed(3);
        }
      }
    }
    encaixar();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(encaixar);
    window.addEventListener('beforeprint', encaixar);
  })();
</script>
</body>
</html>`;
}

async function rmExportarPDF() {
  try {
    const seletor = document.getElementById('rmSeletorMes');
    const ym =
      seletor && seletor.value
        ? seletor.value
        : rmMesAnoToYyyymm(new Date().getMonth(), new Date().getFullYear());

    const docHtml = rmDocumentoImprimivel(ym);

    // ── Por que NÃO usamos mais html2canvas/html2pdf ──
    // A versão antiga "fotografava" um elemento com html2canvas e o PDF saía
    // TODO BRANCO (falha silenciosa em vários cenários). Delegamos pro motor
    // de impressão NATIVO do navegador, que nunca gera página em branco.
    //
    // Usamos um IFRAME oculto (não window.open) porque pop-ups são bloqueados
    // por padrão na maioria dos navegadores — era a causa provável de "nada
    // acontece". O iframe é injetado na própria página, então não há pop-up.
    const antigo = document.getElementById('rmPrintFrame');
    if (antigo && antigo.parentNode) antigo.parentNode.removeChild(antigo);

    const iframe = document.createElement('iframe');
    iframe.id = 'rmPrintFrame';
    // Fora da tela, mas renderizado (necessário pra impressão funcionar).
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:794px;height:1123px;border:0;';
    document.body.appendChild(iframe);

    let jaImprimiu = false;
    const imprimir = () => {
      if (jaImprimiu) return;
      jaImprimiu = true;
      try {
        const win = iframe.contentWindow;
        win.focus();
        win.print();
        if (typeof mostrarToast === 'function')
          mostrarToast('Abrindo impressão — escolha "Salvar como PDF".', 'info');
      } catch (e) {
        console.error('[rmExportarPDF] print', e);
        if (typeof mostrarToast === 'function')
          mostrarToast('Não foi possível abrir a impressão do relatório.', 'erro');
      }
      // Remove o iframe depois (afterprint nem sempre dispara — usamos timeout).
      setTimeout(() => {
        try {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        } catch (e) {}
      }, 2000);
    };

    // Escreve o documento e imprime quando estiver pronto: com as fontes da
    // marca carregadas (até 1,5 s; sem rede, vai com a do sistema). Como
    // document.write nem sempre dispara o evento `load`, garantimos a
    // impressão por timeout.
    const idoc = iframe.contentWindow.document;
    const quandoPronto = () => {
      const fontes = idoc.fonts;
      if (!fontes || !fontes.ready) return imprimir();
      Promise.race([fontes.ready, new Promise((ok) => setTimeout(ok, 1500))]).then(imprimir);
    };
    iframe.onload = () => setTimeout(quandoPronto, 200);
    idoc.open();
    idoc.write(docHtml);
    idoc.close();
    setTimeout(imprimir, 2500);
  } catch (err) {
    console.error('[rmExportarPDF]', err);
    if (typeof mostrarToast === 'function')
      mostrarToast('Não foi possível gerar o relatório.', 'erro');
  }
}
