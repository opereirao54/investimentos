/**
 * Appliquei — PAINEL DE INSIGHTS (camada de tela).
 *
 * Desenha os cards a partir do que appliquei-insights.js apurou. Carregado
 * DEPOIS dele e depois de aba-controle-financeiro.js, de quem consome
 * `rotuloCategoriaDespesa` e `formatarMoeda`.
 *
 * A REGRA QUE GOVERNA ESTE ARQUIVO: nenhuma ação daqui altera transação.
 * O botão primário de cada card LEVA o usuário até onde a mudança é feita —
 * abre o mês certo, filtra a categoria, destaca a linha — e ele decide lá,
 * no fluxo normal, com as validações e os testes de integração que já
 * existem. Um atalho que gravasse direto passaria por fora de
 * salvarTransacoes() e de tudo o que o mapa de integrações protege.
 *
 * O único estado que este arquivo escreve é a lista de dispensados, em
 * `appliquei_insights_dispensados` — chave `appliquei_*`, portanto já
 * sincronizada pelo cloud-sync sem nada a mais.
 *
 * Top-level só com `var`/`function` (ver test/classic-scripts-globals.test.js).
 */

var INSIGHTS_LS_DISPENSADOS = 'appliquei_insights_dispensados';

/** Meia-vida da dispensa. Ver insightsUiDispensar. */
var INSIGHTS_DISPENSA_TTL_MS = 120 * 86400000;

// ════════════════════════════════════════════════════════════
// 1. ESTADO DE DISPENSA
// ════════════════════════════════════════════════════════════

function insightsUiLerDispensados() {
  try {
    var raw = localStorage.getItem(INSIGHTS_LS_DISPENSADOS);
    if (!raw) return {};
    var v = JSON.parse(raw);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    // Poda o que envelheceu. Sem isso o mapa cresce para sempre e entra
    // inteiro no documento do Firestore, que tem teto rígido de 1 MiB.
    var corte = Date.now() - INSIGHTS_DISPENSA_TTL_MS;
    var limpo = {};
    Object.keys(v).forEach(function (k) {
      if (Number(v[k]) > corte) limpo[k] = Number(v[k]);
    });
    return limpo;
  } catch (_) {
    return {};
  }
}

/**
 * Dispensar é "já vi isto", não "nunca mais me fale disto".
 *
 * O id do insight carrega a competência (`anomalia:transporte:2026-09`), então
 * dispensar em setembro não cala outubro — em outubro a condição é reavaliada
 * com um id novo. É o comportamento que a pessoa espera: ela reconheceu o gasto
 * deste mês, não desligou o detector.
 */
function insightsUiDispensar(id) {
  if (!id) return;
  try {
    var m = insightsUiLerDispensados();
    m[id] = Date.now();
    localStorage.setItem(INSIGHTS_LS_DISPENSADOS, JSON.stringify(m));
    if (window.AppliqueiCloudSync && typeof AppliqueiCloudSync.forceFlush === 'function') {
      AppliqueiCloudSync.forceFlush();
    }
  } catch (e) {
    console.error('[insights] dispensar', e);
  }
  insightsUiRenderizar();
  // A cópia dos avisos dentro da Saúde do mês (web) acompanha.
  if (typeof pintarAvisosNaSaude === 'function') pintarAvisosNaSaude();
}

function insightsUiRestaurarTodos() {
  try {
    localStorage.removeItem(INSIGHTS_LS_DISPENSADOS);
    if (window.AppliqueiCloudSync && typeof AppliqueiCloudSync.forceFlush === 'function') {
      AppliqueiCloudSync.forceFlush();
    }
  } catch (_) {}
  insightsUiRenderizar();
}

// ════════════════════════════════════════════════════════════
// 2. SPARKLINE
// ════════════════════════════════════════════════════════════

/**
 * Série única de 6 meses: linha em tom de-ênfase, ponto do mês corrente em
 * destaque, e a MEDIANA como linha tracejada de referência.
 *
 * A linha de base é o que faz o desenho valer o espaço. Sem ela o sparkline
 * mostra "subiu"; com ela mostra "subiu em relação a ISTO" — que é exatamente
 * a frase do card, desenhada. O gráfico vira a prova do argumento em vez de
 * enfeite ao lado dele.
 *
 * Sem legenda de propósito: série única, e o título do card já a nomeia.
 */
/** Mediana local: a UI não deve depender da ordem de carga do motor. */
function insightsUiMediana(arr) {
  var a = (arr || []).slice().sort(function (x, y) {
    return x - y;
  });
  if (!a.length) return 0;
  var m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function insightsUiSparkline(valores, opcoes) {
  var cfg = opcoes || {};
  var serie = (valores || [])
    .map(Number)
    .filter(function (n) {
      return isFinite(n);
    })
    .slice(-6);
  if (serie.length < 2) return '';

  var L = 84;
  var A = 28;
  var pad = 4;
  var max = Math.max.apply(null, serie);
  var min = Math.min.apply(null, serie);

  // PISO DE ESCALA — a correção que impede o gráfico de mentir.
  //
  // Um eixo que se ajusta sempre ao min/max transforma QUALQUER variação em
  // montanha: seis meses de mercado entre R$ 610 e R$ 640 (5%) viravam uma
  // rampa íngreme no card que afirma, em texto, que o valor é ESTÁVEL — o
  // desenho contradizendo a frase ao lado dele. Fixando um piso proporcional
  // ao nível da série, variação pequena parece pequena e o pico continua
  // parecendo pico, porque nele o intervalo real já é maior que o piso.
  var nivel = Math.abs(insightsUiMediana(serie)) || Math.abs(max) || 1;
  var spanMin = nivel * (cfg.spanMin != null ? cfg.spanMin : 0.25);
  var span = max - min;
  if (span < spanMin) {
    var meio = (max + min) / 2;
    min = meio - spanMin / 2;
    max = meio + spanMin / 2;
    span = spanMin;
  }
  if (!span) span = 1;
  var passo = serie.length > 1 ? (L - pad * 2) / (serie.length - 1) : 0;

  function y(v) {
    return A - pad - ((v - min) / span) * (A - pad * 2);
  }

  var pontos = serie.map(function (v, i) {
    return [pad + i * passo, y(v)];
  });
  var d = pontos
    .map(function (p, i) {
      return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1);
    })
    .join(' ');

  var ultimo = pontos[pontos.length - 1];
  var base = cfg.base != null && isFinite(cfg.base) ? y(Number(cfg.base)) : null;
  var svg =
    '<svg class="ins-spark" width="' +
    L +
    '" height="' +
    A +
    '" viewBox="0 0 ' +
    L +
    ' ' +
    A +
    '" role="img" aria-label="' +
    insightsUiEscapar(cfg.rotuloAcessivel || 'Evolução dos últimos meses') +
    '">';
  if (base != null && base >= 0 && base <= A) {
    svg +=
      '<line x1="0" y1="' +
      base.toFixed(1) +
      '" x2="' +
      L +
      '" y2="' +
      base.toFixed(1) +
      '" stroke="currentColor" stroke-width="1" stroke-dasharray="2 3" opacity="0.35"/>';
  }
  svg +=
    '<path d="' +
    d +
    '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    'stroke-linejoin="round" opacity="0.4"/>';
  svg +=
    '<circle cx="' +
    ultimo[0].toFixed(1) +
    '" cy="' +
    ultimo[1].toFixed(1) +
    '" r="3.5" fill="currentColor"/>';
  svg += '</svg>';
  return svg;
}

// ════════════════════════════════════════════════════════════
// 3. TRADUÇÃO: INSIGHT → CARD
// ════════════════════════════════════════════════════════════

function insightsUiEscapar(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function insightsUiMoeda(v) {
  if (typeof formatarMoeda === 'function') return formatarMoeda(v);
  return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',');
}

/** Concorda o número com o substantivo: 1 dia / 2 dias. */
function insightsUiPlural(n, singular, plural) {
  return n + ' ' + (Math.abs(n) === 1 ? singular : plural);
}

function insightsUiRotuloCategoria(v) {
  if (typeof rotuloCategoriaDespesa === 'function') {
    var r = rotuloCategoriaDespesa(v);
    if (r) return r;
  }
  return v || 'Sem categoria';
}

var INSIGHTS_UI_SEVERIDADE = {
  critico: { classe: 'critico', rotulo: 'Requer atenção' },
  atencao: { classe: 'atencao', rotulo: 'Vale conferir' },
  informativo: { classe: 'informativo', rotulo: 'Sugestão' },
  positivo: { classe: 'positivo', rotulo: 'Boa notícia' },
};

/**
 * Converte um insight cru na sua apresentação: ícone, título, frase, prova e
 * a ação sugerida. Um `case` por tipo, tudo num lugar só — é aqui que se
 * ajusta o tom sem tocar em regra de negócio.
 */
function insightsUiApresentar(ins) {
  var v = insightsUiMoeda;
  if (ins.tipo === 'anomalia') {
    var nome = insightsUiRotuloCategoria(ins.categoriaDespesa);
    return {
      icone: 'ph-fill ph-chart-line-up',
      titulo: nome + ' bem acima do seu normal',
      valor: v(ins.valor),
      valorSub: 'neste mês',
      delta: '×' + String(ins.fator).replace('.', ','),
      frase:
        'Costuma ficar perto de <strong>' +
        v(ins.referencia) +
        '</strong> por mês. Este mês está <strong>' +
        v(ins.delta) +
        '</strong> acima disso.',
      prova: [
        ['Mediana dos meses anteriores', v(ins.referencia)],
        ['Meses usados como base', String(ins.mesesBase)],
        ['Diferença', v(ins.delta)],
      ],
      acao: { rotulo: 'Ver os lançamentos', icone: 'ph ph-list-magnifying-glass' },
    };
  }
  if (ins.tipo === 'recorrente_oculto') {
    return {
      icone: 'ph-fill ph-arrows-clockwise',
      titulo: '“' + ins.rotulo + '” parece ser despesa fixa',
      valor: v(ins.valor),
      valorSub: 'por mês, em média',
      delta: insightsUiPlural(ins.mesesSeguidos, 'mês', 'meses'),
      frase:
        'Aparece há <strong>' +
        insightsUiPlural(ins.mesesSeguidos, 'mês seguido', 'meses seguidos') +
        '</strong> com valor parecido, mas não está marcada como fixa. ' +
        'Marcando, ela entra sozinha na projeção dos próximos meses.',
      prova: [
        ['Meses seguidos', String(ins.mesesSeguidos)],
        ['Valor típico', v(ins.valor)],
        ['Peso em 12 meses', v(ins.anualizado)],
      ],
      acao: { rotulo: 'Marcar como fixa', icone: 'ph ph-push-pin' },
    };
  }
  if (ins.tipo === 'reajuste') {
    var subiu = ins.delta > 0;
    return {
      icone: subiu ? 'ph-fill ph-trend-up' : 'ph-fill ph-trend-down',
      titulo: '“' + ins.rotulo + '” ' + (subiu ? 'subiu de preço' : 'ficou mais barata'),
      valor: v(ins.valor),
      valorSub: 'antes ' + v(ins.anterior),
      delta: (subiu ? '+' : '') + String(ins.pct).replace('.', ',') + '%',
      frase:
        'O valor mudou e <strong>se manteve</strong> por dois meses — é reajuste, não um mês fora da curva. ' +
        (subiu ? 'Custa ' : 'Economiza ') +
        '<strong>' +
        v(Math.abs(ins.impactoAnual)) +
        '</strong> a mais em 12 meses.',
      prova: [
        ['Valor anterior', v(ins.anterior)],
        ['Valor atual', v(ins.valor)],
        ['Efeito em 12 meses', v(ins.impactoAnual)],
      ],
      acao: { rotulo: 'Ver o histórico', icone: 'ph ph-clock-counter-clockwise' },
    };
  }
  if (ins.tipo === 'duplicada') {
    return {
      icone: 'ph-fill ph-copy',
      titulo: '“' + ins.rotulo + '” foi cobrada ' + ins.ocorrencias + ' vezes',
      valor: v(ins.valor),
      valorSub: 'somando as ' + ins.ocorrencias + ' cobranças',
      delta: ins.ocorrencias + '×',
      frase:
        'Nos meses anteriores esta cobrança aparecia <strong>uma vez só</strong>. ' +
        'Pode ser cobrança em duplicidade — ou um lançamento repetido sem querer.',
      prova: [
        ['Cobranças neste mês', String(ins.ocorrencias)],
        ['Valor de cada uma', v(ins.valorUnitario)],
        ['Total no mês', v(ins.valor)],
      ],
      acao: { rotulo: 'Conferir as duas', icone: 'ph ph-magnifying-glass' },
    };
  }
  if (ins.tipo === 'aperto') {
    var dia = function (ms) {
      return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    };
    var passageiro = ins.recuperaMs != null;
    // O CARD NÃO FALA DE SALDO — fala de ORDEM.
    //
    // O saldo livre da tela é de competência: receita menos saídas do mês
    // inteiro, independente do dia. Anunciar "seu caixa fica negativo" ao
    // lado de um saldo livre positivo lê-se como contradição, e foi
    // exatamente onde o primeiro usuário travou. A informação que sobra
    // de pé, e que a tela ainda não dava, é o DESCOMPASSO DE DATAS: neste
    // mês há contas vencendo antes de o dinheiro entrar.
    return {
      icone: passageiro ? 'ph-fill ph-calendar-x' : 'ph-fill ph-warning-circle',
      titulo: passageiro
        ? 'Entre ' + dia(ins.quandoMs) + ' e ' + dia(ins.recuperaMs) + ', sai antes de entrar'
        : 'A partir de ' + dia(ins.quandoMs) + ', sai mais do que entra',
      valor: v(Math.abs(ins.valor)),
      valorSub: 'é o que falta no pior dia',
      delta: passageiro ? insightsUiPlural(ins.diasNoVermelho, 'dia', 'dias') : 'sem data de volta',
      frase: passageiro
        ? 'O mês em si fecha no positivo — isto é ordem, não falta de dinheiro: ' +
          'algumas contas vencem <strong>antes</strong> de a receita cair. ' +
          'Adiar um vencimento para depois de ' +
          dia(ins.recuperaMs) +
          ' resolve.'
        : 'Somando o que já está agendado nas suas contas, as saídas passam as ' +
          'entradas a partir de <strong>' +
          dia(ins.quandoMs) +
          '</strong> e não voltam ao azul dentro da janela analisada.',
      prova: [
        ['Primeiro dia no vermelho', new Date(ins.quandoMs).toLocaleDateString('pt-BR')],
        passageiro
          ? ['Volta ao positivo em', new Date(ins.recuperaMs).toLocaleDateString('pt-BR')]
          : ['Volta ao positivo', 'não, dentro da janela'],
        ['Maior falta no período', v(Math.abs(ins.valor))],
        // Sem esta linha o número parece brigar com o saldo livre do topo.
        ['Conta feita sobre', 'saldo das contas cadastradas, por data'],
      ],
      // Os lançamentos que fazem a conta — "quais contas são essas?" era a
      // pergunta seguinte de quem lia o aviso.
      composicao: ins.composicao || null,
      acao: { rotulo: 'Ver os vencimentos', icone: 'ph ph-calendar-dots' },
    };
  }
  return null;
}

/**
 * O que compõe o aviso de aperto: o saldo de hoje nas contas e cada
 * lançamento agendado até o dia que fecha a janela (a volta ao positivo, ou o
 * primeiro dia no vermelho quando não há volta). A lista vem de
 * `movimentosAgendados` (contas.js) — a MESMA que o saldo projetado soma —,
 * então saldo de hoje + lançamentos = saldo do último dia, sem segunda conta.
 */
function insightsUiComposicaoAperto(ins, saldoEm) {
  if (!ins || ins.tipo !== 'aperto' || typeof saldoEm !== 'function') return null;
  if (typeof movimentosAgendados !== 'function') return null;
  var agora = Date.now();
  var ate = ins.recuperaMs != null ? ins.recuperaMs : ins.quandoMs;
  var itens = movimentosAgendados(agora, ate)
    .map(function (m) {
      return {
        ms: m.ms,
        descricao: (m.t && m.t.descricao) || 'Lançamento',
        conta: m.rotuloConta || '',
        valor: m.valor,
        vencida: m.ms < agora - 43200000,
      };
    })
    .sort(function (a, b) {
      return a.ms - b.ms || a.valor - b.valor;
    });
  return { saldoHoje: Number(saldoEm(agora)) || 0, itens: itens, ateMs: ate };
}

var INSIGHTS_UI_MAX_ITENS_COMPOSICAO = 12;

function insightsUiComposicaoHtml(c) {
  if (!c || !c.itens || !c.itens.length) return '';
  var v = function (n) {
    return typeof formatarMoeda === 'function' ? formatarMoeda(n) : 'R$ ' + Number(n).toFixed(2);
  };
  var dia = function (ms) {
    return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  };
  var linha = function (quando, desc, conta, valor, classe) {
    return (
      '<div class="ins-comp-linha' +
      (classe ? ' ' + classe : '') +
      '"><span class="ins-comp-dia">' +
      insightsUiEscapar(quando) +
      '</span><span class="ins-comp-desc">' +
      insightsUiEscapar(desc) +
      (conta ? '<small>' + insightsUiEscapar(conta) + '</small>' : '') +
      '</span><b class="valor-mascarado">' +
      insightsUiEscapar(valor) +
      '</b></div>'
    );
  };
  var mostrar = c.itens.slice(0, INSIGHTS_UI_MAX_ITENS_COMPOSICAO);
  var resto = c.itens.length - mostrar.length;
  return (
    '<div class="ins-comp">' +
    '<div class="ins-comp-titulo">Lançamentos que entram na conta</div>' +
    linha('hoje', 'Saldo nas suas contas', '', v(c.saldoHoje), 'ins-comp-base') +
    mostrar
      .map(function (it) {
        return linha(
          it.vencida ? 'vencida' : dia(it.ms),
          it.descricao,
          it.conta,
          (it.valor >= 0 ? '+' : '−') + v(Math.abs(it.valor)),
          it.valor >= 0 ? 'ins-comp-entra' : 'ins-comp-sai'
        );
      })
      .join('') +
    (resto > 0
      ? '<div class="ins-comp-mais">e mais ' +
        resto +
        (resto === 1 ? ' lançamento' : ' lançamentos') +
        ' até ' +
        dia(c.ateMs) +
        '</div>'
      : '') +
    '</div>'
  );
}

function insightsUiCard(ins, serie) {
  var ap = insightsUiApresentar(ins);
  if (!ap) return '';
  var sev = INSIGHTS_UI_SEVERIDADE[ins.severidade] || INSIGHTS_UI_SEVERIDADE.informativo;
  var idEsc = insightsUiEscapar(ins.id);

  var spark = serie && serie.valores ? insightsUiSparkline(serie.valores, serie) : '';

  var prova = ap.prova
    .map(function (p) {
      return (
        '<div class="ins-porque-linha"><span>' +
        insightsUiEscapar(p[0]) +
        '</span><b>' +
        insightsUiEscapar(p[1]) +
        '</b></div>'
      );
    })
    .join('');

  return (
    '<article class="ins-card ins-card--' +
    sev.classe +
    '">' +
    '<div class="ins-card-head">' +
    '<span class="ins-card-icone"><i class="' +
    ap.icone +
    '"></i></span>' +
    '<div class="ins-card-headtxt">' +
    '<div class="ins-card-sev">' +
    sev.rotulo +
    '</div>' +
    '<h4 class="ins-card-titulo">' +
    insightsUiEscapar(ap.titulo) +
    '</h4>' +
    '</div>' +
    '<button type="button" class="ins-dispensar" title="Dispensar este aviso" ' +
    'aria-label="Dispensar este aviso" onclick="insightsUiDispensar(\'' +
    idEsc +
    '\')"><i class="ph ph-x"></i></button>' +
    '</div>' +
    '<div class="ins-card-corpo">' +
    '<div>' +
    '<div class="ins-card-valor">' +
    insightsUiEscapar(ap.valor) +
    '</div>' +
    '<div class="ins-card-valor-sub">' +
    insightsUiEscapar(ap.valorSub) +
    '</div>' +
    '</div>' +
    (spark
      ? '<div style="text-align:right;color:var(--ins-cor);">' +
        spark +
        '<div style="margin-top:5px;"><span class="ins-delta">' +
        insightsUiEscapar(ap.delta) +
        '</span></div></div>'
      : '<span class="ins-delta">' + insightsUiEscapar(ap.delta) + '</span>') +
    '</div>' +
    '<p class="ins-card-frase">' +
    ap.frase +
    '</p>' +
    '<details class="ins-porque">' +
    '<summary><i class="ph ph-caret-down"></i> Por que estou vendo isto</summary>' +
    '<div class="ins-porque-corpo">' +
    prova +
    insightsUiComposicaoHtml(ap.composicao) +
    '</div>' +
    '</details>' +
    '<div class="ins-card-acoes">' +
    '<button type="button" class="ins-btn ins-btn--primario" ' +
    'onclick="insightsUiAgir(\'' +
    idEsc +
    '\')"><i class="' +
    ap.acao.icone +
    '"></i> ' +
    insightsUiEscapar(ap.acao.rotulo) +
    '</button>' +
    '<button type="button" class="ins-btn ins-btn--fantasma" ' +
    'onclick="insightsUiDispensar(\'' +
    idEsc +
    '\')">Dispensar</button>' +
    '</div>' +
    '</article>'
  );
}

// ════════════════════════════════════════════════════════════
// 4. SÉRIE HISTÓRICA PARA O SPARKLINE
// ════════════════════════════════════════════════════════════

/**
 * Monta a série que cada tipo de card desenha. Anomalia olha a categoria
 * inteira; reajuste e recorrência olham o grupo daquela descrição. Devolve
 * `null` quando o desenho não acrescentaria nada — card sem gráfico é melhor
 * que gráfico sem sentido.
 */
function insightsUiSerie(ins, lista) {
  var M = window.AppliqueiInsights;
  if (!M) return null;
  if (ins.tipo === 'anomalia') {
    var por = {};
    lista.forEach(function (t) {
      if (M.CATEGORIAS_SAIDA.indexOf(t.categoria) < 0) return;
      if ((t.categoriaDespesa || '__sem_categoria__') !== ins.categoriaDespesa) return;
      var k = t.ano + '-' + String(Number(t.mes) + 1).padStart(2, '0');
      por[k] = (por[k] || 0) + (Number(t.valor) || 0);
    });
    var chaves = Object.keys(por).sort();
    if (chaves.length < 2) return null;
    return {
      valores: chaves.map(function (k) {
        return por[k];
      }),
      base: ins.referencia,
      rotuloAcessivel:
        'Gastos mensais em ' +
        insightsUiRotuloCategoria(ins.categoriaDespesa) +
        '; último mês ' +
        insightsUiMoeda(ins.valor) +
        ', mediana anterior ' +
        insightsUiMoeda(ins.referencia),
    };
  }
  if (ins.tipo === 'reajuste' || ins.tipo === 'recorrente_oculto') {
    var alvo = ins.rotulo;
    var grupos = M.agruparRecorrentes(lista);
    var chave = M.normalizarDescricao(alvo);
    var g = grupos.filter(function (x) {
      return x.chave === chave;
    })[0];
    if (!g || g.unitarioPorMes.length < 2) return null;
    return {
      valores: g.unitarioPorMes,
      // No reajuste a referência é o preço ANTIGO (a linha que foi rompida);
      // na recorrência é a própria mediana, porque a afirmação do card é que
      // a série anda colada nela.
      base: ins.anterior != null ? ins.anterior : insightsUiMediana(g.unitarioPorMes),
      rotuloAcessivel: 'Valor mensal de ' + alvo + ' nos últimos meses',
    };
  }
  return null;
}

// ════════════════════════════════════════════════════════════
// 5. AÇÃO — LEVA ATÉ O LUGAR, NUNCA ALTERA
// ════════════════════════════════════════════════════════════

var insightsUiUltimo = { insights: [], meta: null };

/**
 * O botão primário do card. Cada tipo leva a um lugar diferente da tela, e
 * nenhum deles grava: a mudança acontece no fluxo normal, onde as validações
 * e os contratos de integração já rodam.
 */
function insightsUiAgir(id) {
  var ins = insightsUiUltimo.insights.filter(function (i) {
    return i.id === id;
  })[0];
  if (!ins) return;

  if (ins.tipo === 'aperto') {
    // O painel de vencimentos vive recolhido: mandar a pessoa "conferir os
    // vencimentos" e levá-la a um cabeçalho fechado não entrega nada.
    if (typeof abrirPainelVencimentos === 'function') abrirPainelVencimentos();
    insightsUiIrPara('painelVencimentos');
    if (typeof mostrarToast === 'function') {
      mostrarToast('Confira os vencimentos até a data do aperto.', 'aviso');
    }
    return;
  }

  // Anomalia é sobre uma CATEGORIA: usa o sub-filtro de chips que o extrato já
  // tem, em vez de um caminho paralelo. O usuário cai exatamente na lista que
  // ele veria clicando no chip à mão.
  if (ins.tipo === 'anomalia') {
    if (typeof filtrarExtratoPorCategoria === 'function' && ins.categoriaDespesa) {
      filtrarExtratoPorCategoria(ins.categoriaDespesa);
    }
    insightsUiIrPara('extratoUnificado');
    return;
  }

  // Os demais são sobre uma DESCRIÇÃO. Como o extrato não tem busca textual,
  // o card não inventa uma: destaca as linhas correspondentes onde elas já
  // estão. Marcar em vez de filtrar preserva o contexto — a pessoa vê a
  // duplicata ao lado dos outros lançamentos do mês, que é a comparação que
  // ela precisa fazer.
  insightsUiRealcar(ins.rotulo);
}

var insightsUiRealceTimer = null;

/** Rola até o elemento sem brigar com quem prefere menos movimento. */
function insightsUiIrPara(elId) {
  var el = document.getElementById(elId);
  // No web o painel de vencimentos deu lugar ao "Falta pagar" (ao lado do
  // extrato); fora da vista, o aviso leva até ele.
  if (el && elId === 'painelVencimentos' && !el.offsetParent) {
    var alt = document.getElementById('ctlFaltaPagar');
    if (alt && alt.offsetParent) el = alt;
  }
  if (!el || typeof el.scrollIntoView !== 'function') return;
  // No celular o destino pode estar noutra aba do Controle (appliquei-mobile.js).
  if (typeof mobRevelar === 'function') mobRevelar(el);
  var suave =
    typeof window.matchMedia === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'center' });
}

/**
 * Realça no extrato as linhas de uma descrição e apaga o realce sozinho.
 *
 * O realce é temporário de propósito: é um "olhe aqui", não um estado. Estado
 * pedindo para ser limpo é a origem clássica do "por que essa linha está
 * amarela?" três telas depois.
 */
function insightsUiRealcar(descricao) {
  var M = window.AppliqueiInsights;
  if (!M) return;
  var alvo = M.normalizarDescricao(descricao);
  if (!alvo) return;

  var lista = document.getElementById('extratoUnificado');
  if (!lista) {
    if (typeof mostrarToast === 'function') {
      mostrarToast('Abra o extrato do mês para conferir estes lançamentos.', 'info');
    }
    return;
  }

  if (insightsUiRealceTimer) clearTimeout(insightsUiRealceTimer);
  var achou = 0;
  var primeiro = null;
  lista.querySelectorAll('.extrato-item').forEach(function (el) {
    var bate = (el.dataset.extDesc || '') === alvo;
    el.classList.toggle('ins-realce', bate);
    if (bate) {
      // Compra no cartão mora dentro da linha da fatura: abre a fatura para
      // o realce não apontar para uma linha escondida.
      var fat = el.closest ? el.closest('.ext-fatura') : null;
      if (fat && !fat.classList.contains('aberta') && typeof extratoAlternarFatura === 'function') {
        extratoAlternarFatura(el);
      }
      achou++;
      if (!primeiro) primeiro = el;
    }
  });

  if (!achou) {
    if (typeof mostrarToast === 'function') {
      mostrarToast('Não encontrei “' + descricao + '” no mês em visão.', 'aviso');
    }
    return;
  }

  // O chip de categoria pode estar escondendo a linha realçada: com um filtro
  // ativo, "destaquei 2 lançamentos" apontaria para o nada.
  if (primeiro && primeiro.style.display === 'none') {
    if (typeof filtrarExtratoPorCategoria === 'function') filtrarExtratoPorCategoria('');
  }
  if (typeof mobRevelar === 'function') mobRevelar(lista);
  if (primeiro && typeof primeiro.scrollIntoView === 'function') {
    var suave =
      typeof window.matchMedia === 'function' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    primeiro.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'center' });
  }
  if (typeof mostrarToast === 'function') {
    mostrarToast(
      achou === 1 ? 'Lançamento destacado no extrato.' : achou + ' lançamentos destacados.',
      'info'
    );
  }
  insightsUiRealceTimer = setTimeout(function () {
    lista.querySelectorAll('.ins-realce').forEach(function (el) {
      el.classList.remove('ins-realce');
    });
  }, 6000);
}

// ════════════════════════════════════════════════════════════
// 6. RENDER
// ════════════════════════════════════════════════════════════

function insightsUiEstadoAprendendo(meta) {
  var faltam = Math.max(0, meta.minMesesHistorico - meta.mesesDisponiveis);
  var pct = Math.min(100, Math.round((meta.mesesDisponiveis / meta.minMesesHistorico) * 100));
  return (
    '<div class="ins-vazio">' +
    '<span class="ins-vazio-icone"><i class="ph-fill ph-sparkle"></i></span>' +
    '<div class="ins-vazio-txt">' +
    '<div class="ins-vazio-titulo">Ainda aprendendo o seu padrão</div>' +
    '<div class="ins-vazio-sub">Com ' +
    (faltam === 1 ? 'mais um mês' : 'mais ' + faltam + ' meses') +
    ' de lançamentos, o app começa a apontar gastos fora da curva, ' +
    'assinaturas que subiram e despesas que já viraram fixas.</div>' +
    '<div class="ins-progresso"><i style="width:' +
    pct +
    '%"></i></div>' +
    '</div>' +
    '</div>'
  );
}

/**
 * Por que não há aviso de caixa — dito em voz alta.
 *
 * Quando `insightsUiFonteDeSaldo()` se recusa a projetar, o detector de
 * aperto simplesmente não roda, e a tela seguia mostrando "nada fora do
 * padrão" ou "ainda aprendendo". As duas frases são falsas e, pior, tranquilas:
 * a pessoa lê que está tudo bem quando na verdade o app desistiu de olhar.
 *
 * Aqui a recusa vira instrução — e o que falta é sempre cadastro, que é coisa
 * que quem lê consegue resolver.
 */
function insightsUiSemProjecao(motivo) {
  var texto =
    motivo === 'sem_contas'
      ? 'Cadastre onde o seu dinheiro está para o app avisar quando as contas vencerem antes de a receita cair.'
      : 'Há lançamentos já pagos sem dizer de que conta saíram. Enquanto parte do dinheiro não tem dono, qualquer projeção de saldo erraria — e errar em dinheiro custa mais do que ficar calado.';
  return (
    '<div class="ins-vazio">' +
    '<span class="ins-vazio-icone" style="background:var(--cor-bg-amber);color:var(--cor-txt-amber);">' +
    '<i class="ph-fill ph-warning-circle"></i></span>' +
    '<div class="ins-vazio-txt">' +
    '<div class="ins-vazio-titulo">Não consigo prever o seu caixa</div>' +
    '<div class="ins-vazio-sub">' +
    texto +
    '</div>' +
    '</div>' +
    '</div>'
  );
}

function insightsUiEstadoLimpo(meta) {
  return (
    '<div class="ins-vazio">' +
    '<span class="ins-vazio-icone"><i class="ph-fill ph-check-circle"></i></span>' +
    '<div class="ins-vazio-txt">' +
    '<div class="ins-vazio-titulo">Nada fora do padrão neste mês</div>' +
    '<div class="ins-vazio-sub">' +
    (meta.dispensados
      ? meta.dispensados +
        ' aviso(s) dispensado(s). <a href="#" onclick="insightsUiRestaurarTodos();return false;" ' +
        'style="color:var(--cor-primaria);font-weight:600;">Mostrar novamente</a>'
      : 'Seus gastos seguem o comportamento dos meses anteriores.') +
    '</div>' +
    '</div>' +
    '</div>'
  );
}

/**
 * Constrói a função de saldo projetado que o detector de aperto usa — ou
 * devolve `null` para ele NÃO rodar.
 *
 * ═══ O DEFEITO QUE ESTA FUNÇÃO CORRIGE ═══
 *
 * A primeira versão somava TODOS os baldes de saldoCaixaPorConta(). Só que
 * nem todo balde é uma conta: mpCalcularSaldoPorInstituicao cria buckets
 * sintéticos para o dinheiro que não dá para atribuir —
 *   · `a-reconciliar`  → lançamento sem conta e sem banco;
 *   · `nome:<banco>`   → banco digitado que não tem conta cadastrada.
 * Estes NÃO recebem saldo de abertura (abertura só vem de contasAtivas()),
 * então eles só acumulam saída e ficam negativos POR CONSTRUÇÃO.
 *
 * Medido num cenário de mês positivo sem contas atribuídas: a projeção dava
 * −2.500 no primeiro dia, e os −2.500 eram integralmente `a-reconciliar`. O
 * card anunciava um rombo que era, na verdade, cadastro incompleto. Somar um
 * balde contábil como se fosse dinheiro é inventar um saldo que não é de
 * ninguém.
 *
 * Agora: só contas cadastradas entram na foto de hoje. Se houver movimento
 * PASSADO fora delas, a resposta certa não é um número menos errado — é não
 * responder.
 *
 * ═══ E O DEFEITO QUE ESSA CORREÇÃO CRIOU ═══
 *
 * A guarda passou a exigir zero dinheiro fora de conta nas DUAS pontas da
 * janela: hoje e daqui a 45 dias. A ponta de hoje é a certa. A do futuro
 * calava o alerta exatamente no caso para o qual ele existe.
 *
 * Uma conta a pagar nasce SEM conta escolhida — você só diz de onde sai
 * quando clica em "Baixar". Até lá ela cai no balde `a-reconciliar`, que a
 * projeção soma como "fora de conta". Um único boleto futuro sem conta
 * desligava o detector inteiro, em silêncio.
 *
 * Medido no navegador, mesmo saldo (R$ 303,69) e os mesmos 7 vencimentos:
 *   vencimentos com a conta escolhida → fura em 1 dia, pior R$ -1.126
 *   vencimentos sem a conta escolhida → detector desligado, nenhum aviso
 *
 * A distinção que faltava:
 *   · fora de conta na FOTO DE HOJE → gasto pago sem dizer de onde saiu. O
 *     dinheiro saiu de uma conta real que não sabemos qual; o balde é um
 *     fantasma contábil e projetar sobre ele inventa rombo.
 *   · fora de conta NO FUTURO → agendamento sem conta escolhida. Não é
 *     fantasma: esse dinheiro VAI sair de uma conta real. Tem de pesar na
 *     projeção, senão ela mente para cima — que é o erro caro dos dois.
 */
var insightsUiMotivoSemProjecao = null;

function insightsUiFonteDeSaldo() {
  insightsUiMotivoSemProjecao = null;
  if (typeof saldoCaixaPorConta !== 'function' || typeof contasAtivas !== 'function') return null;

  var idsReais = {};
  var qtdContas = 0;
  try {
    contasAtivas().forEach(function (c) {
      if (c && c.id) {
        idsReais[c.id] = true;
        qtdContas++;
      }
    });
  } catch (_) {
    return null;
  }
  if (!qtdContas) {
    insightsUiMotivoSemProjecao = 'sem_contas';
    return null;
  }

  function separar(ms) {
    var mapa = saldoCaixaPorConta(ms) || {};
    var emContas = 0;
    var foraDeConta = 0;
    Object.keys(mapa).forEach(function (k) {
      var v = Number(mapa[k]) || 0;
      if (idsReais[k]) emContas += v;
      else foraDeConta += v;
    });
    return { emContas: emContas, foraDeConta: foraDeConta };
  }

  // A guarda vale para a FOTO DE HOJE, e só. É nela que mora o fantasma: um
  // gasto já pago sem dizer de onde saiu deixa um balde negativo que não é
  // dinheiro de ninguém. Sem saber de que conta saiu, nenhuma projeção em
  // cima disso é confiável — melhor calar.
  //
  // A verificação fica aqui fora, antes de devolver a função, e não dia a dia
  // lá dentro: o detector trata valor não-finito como "dia sem dado" e pula,
  // então recusar por dentro deixaria a análise seguir com metade da janela —
  // pior do que não analisar.
  var agora = Date.now();
  var foraHoje = separar(agora).foraDeConta;
  if (Math.abs(foraHoje) > 0.01) {
    insightsUiMotivoSemProjecao = 'sem_dono';
    return null;
  }

  return function (ms) {
    var s = separar(ms);
    // O que aparece fora de conta DEPOIS de hoje não é fantasma: é conta a
    // pagar que ainda não teve a conta escolhida. Esse dinheiro vai sair de
    // alguma conta real, então pesa na projeção como saída.
    return s.emContas + (s.foraDeConta - foraHoje);
  };
}

/**
 * Ponto de entrada. Chamado por atualizarTelaControle() — o painel acompanha
 * o mês em visão em vez de ficar preso ao mês corrente, senão navegar para
 * agosto mostraria a análise de setembro sem avisar.
 */
function insightsUiRenderizar() {
  // O cartão de assinaturas (seção 8) acompanha o mesmo mês em visão.
  try {
    insightsUiRenderizarAssinaturas();
  } catch (e) {
    console.error('[insights] assinaturas', e);
  }
  var host = document.getElementById('painelInsights');
  if (!host) return;
  var M = window.AppliqueiInsights;
  if (!M || typeof transacoes === 'undefined') {
    host.innerHTML = '';
    return;
  }

  var ref =
    typeof visaoMes !== 'undefined' && typeof visaoAno !== 'undefined'
      ? { ano: visaoAno, mes: visaoMes }
      : null;

  // O saldo projetado vem da fonte canônica (contas.js), nunca recalculado
  // aqui — ver o comentário de insightsAperto. E só faz sentido perguntar
  // sobre o futuro quando o mês em visão é o corrente.
  var agoraD = new Date();
  var noMesCorrente = !ref || (ref.ano === agoraD.getFullYear() && ref.mes === agoraD.getMonth());
  var saldoEm = noMesCorrente ? insightsUiFonteDeSaldo() : null;

  var r;
  try {
    r = M.analisar(transacoes, {
      ref: ref,
      dispensados: insightsUiLerDispensados(),
      saldoEm: saldoEm,
    });
  } catch (e) {
    // Um insight que quebra não pode derrubar o Controle Financeiro inteiro:
    // o painel é acessório, o extrato não é.
    console.error('[insights] análise', e);
    host.innerHTML = '';
    return;
  }
  insightsUiUltimo = r;
  if (saldoEm) {
    r.insights.forEach(function (i) {
      if (i.tipo === 'aperto') i.composicao = insightsUiComposicaoAperto(i, saldoEm);
    });
  }

  var lista = transacoes;
  // A recusa de projetar é informação, não silêncio: sem isto a tela diz
  // "nada fora do padrão" justamente quando deixou de olhar para o caixa.
  var avisoSemProjecao =
    noMesCorrente && !saldoEm && insightsUiMotivoSemProjecao
      ? insightsUiSemProjecao(insightsUiMotivoSemProjecao)
      : '';
  var corpo;
  if (r.insights.length) {
    corpo =
      '<div class="ins-grid">' +
      r.insights
        .map(function (i) {
          return insightsUiCard(i, insightsUiSerie(i, lista));
        })
        .join('') +
      '</div>';
  } else if (avisoSemProjecao) {
    // Nada a dizer sobre padrão E sem projeção de caixa: o que a pessoa
    // precisa ler é o que falta cadastrar, não um "está tudo bem".
    corpo = '';
  } else if (r.meta.mesesDisponiveis < r.meta.minMesesHistorico) {
    corpo = insightsUiEstadoAprendendo(r.meta);
  } else {
    corpo = insightsUiEstadoLimpo(r.meta);
  }
  corpo = avisoSemProjecao + corpo;

  var contagem = r.insights.length
    ? '<span class="ins-painel-contagem">' + r.insights.length + '</span>'
    : '';
  var nota = r.meta.dispensados
    ? '<span class="ins-painel-nota">' +
      r.meta.dispensados +
      ' dispensado(s) · <a href="#" onclick="insightsUiRestaurarTodos();return false;" ' +
      'style="color:var(--cor-primaria);font-weight:600;">mostrar</a></span>'
    : '';

  host.innerHTML =
    '<div class="ins-painel">' +
    '<div class="ins-painel-head">' +
    '<span class="ins-painel-titulo"><i class="ph-fill ph-sparkle"></i> O que notamos' +
    '</span>' +
    contagem +
    nota +
    '</div>' +
    corpo +
    '</div>';
  // No celular os avisos viram histórias no topo (appliquei-mobile.js).
  if (typeof mobRenderStories === 'function') mobRenderStories();
}

if (typeof window !== 'undefined') {
  window.AppliqueiInsightsUI = {
    renderizar: insightsUiRenderizar,
    card: insightsUiCard,
    dispensar: insightsUiDispensar,
    restaurarTodos: insightsUiRestaurarTodos,
    sparkline: insightsUiSparkline,
    apresentar: insightsUiApresentar,
    composicaoAperto: insightsUiComposicaoAperto,
    serie: insightsUiSerie,
    agir: insightsUiAgir,
    realcar: insightsUiRealcar,
    fonteDeSaldo: insightsUiFonteDeSaldo,
  };
}

// ════════════════════════════════════════════════════════════
// 7. SUGESTÃO DE CATEGORIA NO FORMULÁRIO
// ════════════════════════════════════════════════════════════

var insightsSugestaoTimer = null;
var insightsSugestaoAtual = null;
/** Descrições em que o usuário já disse "não" nesta sessão. */
var insightsSugestaoRecusada = {};

/**
 * Roda a cada tecla na descrição, com folga para não recalcular o mapa de
 * categorias a cada caractere.
 *
 * Três guardas antes de sugerir, todas pelo mesmo motivo — sugestão que
 * atrapalha é pior que sugestão nenhuma:
 *   · descrição curta demais ainda não identifica nada;
 *   · categoria JÁ escolhida pelo usuário não se questiona;
 *   · descrição recusada nesta sessão não volta a insistir.
 */
function insightsSugestaoAoDigitar() {
  if (insightsSugestaoTimer) clearTimeout(insightsSugestaoTimer);
  insightsSugestaoTimer = setTimeout(insightsSugestaoAvaliar, 280);
}

/**
 * A sugestão ainda tem o que dizer, dado o que já está preenchido?
 *
 * ═══ SÓ A CATEGORIA, NUNCA O TIPO ═══
 *
 * A sugestão já propôs o tipo junto ("Cartão de crédito · Diversos"), e o
 * "Usar" trocava o chip. Relato: a descrição "diversos" sugeriu cartão, o
 * "Usar" mudou o tipo, o campo de data passou a ser o vencimento da fatura
 * (mês que vem); a pessoa voltou para despesa, lançou sem olhar a data e não
 * achou mais o lançamento.
 *
 * O tipo (Entrada/Saída/Cartão) é decisão de quem lança — depende de COMO se
 * pagou hoje, não de como se pagou da última vez. O que o histórico sabe
 * de verdade é a categoria (mercado, transporte, diversos), que é o trabalho
 * que a sugestão poupa. Então ela só fala da categoria de despesa, e só
 * quando o tipo escolhido usa categoria de despesa.
 *
 * ═══ O DEFEITO ANTERIOR, QUE CONTINUA CORRIGIDO ═══
 *
 * A guarda antiga era `if (selCat.value) return`: tocar no chip antes de
 * digitar (o que a mão faz depois do primeiro lançamento) desligava a
 * sugestão. A pergunta certa é "o que eu tenho a dizer já está escrito?" —
 * agora: a categoria sugerida já é a do campo?
 */
function insightsSugestaoAcrescenta(sug) {
  if (!sug || !sug.categoriaDespesa) return false;
  var selCat = document.getElementById('categoriaTransacao');
  var selDesp = document.getElementById('categoriaDespesa');
  var catAtual = selCat ? selCat.value : '';
  if (!insightsTipoUsaCategoriaDespesa(catAtual)) return false;
  if (!selDesp) return false;
  if (sug.categoriaDespesa === selDesp.value) return false;
  // Categoria apagada no passado ainda aparece no histórico: sugerir algo
  // que o select não tem seria um "Usar" que não faz nada.
  if (selDesp.options && !insightsSelectTem(selDesp, sug.categoriaDespesa)) return false;
  return true;
}

/** Despesa fixa, variável e cartão têm categoria de despesa; entrada não. */
function insightsTipoUsaCategoriaDespesa(cat) {
  if (typeof categoriaDespesaUsada === 'function') return categoriaDespesaUsada(cat);
  return cat === 'despesa_fixa' || cat === 'despesa_variavel' || cat === 'cartao_credito';
}

function insightsSelectTem(sel, valor) {
  return Array.prototype.some.call(sel.options || [], function (o) {
    return o.value === valor;
  });
}

function insightsSugestaoAvaliar() {
  var host = document.getElementById('sugestaoCategoria');
  if (!host) return;
  var campo = document.getElementById('descTransacao');
  var M = window.AppliqueiInsights;
  if (!campo || !M || typeof transacoes === 'undefined') return insightsSugestaoLimpar();

  var texto = (campo.value || '').trim();
  if (texto.length < 3) return insightsSugestaoLimpar();
  // "Mercado" sai sempre do Nubank: a conta do último lançamento com esse nome
  // vem junto (só troca a conta que veio sozinha, nunca a que a pessoa tocou).
  if (typeof lancUiAplicarContaLembrada === 'function') lancUiAplicarContaLembrada(texto);
  if (insightsSugestaoRecusada[M.normalizarDescricao(texto)]) return insightsSugestaoLimpar();

  var sug;
  try {
    sug = M.sugerirCategoria(texto, transacoes);
  } catch (e) {
    console.error('[insights] sugestão', e);
    return insightsSugestaoLimpar();
  }
  if (!sug) return insightsSugestaoLimpar();
  if (!insightsSugestaoAcrescenta(sug)) return insightsSugestaoLimpar();

  insightsSugestaoAtual = sug;
  // Só a categoria: o tipo continua sendo o que a pessoa escolheu.
  var alvo = insightsUiRotuloCategoria(sug.categoriaDespesa);

  // Mesmo nome de antes e nenhuma categoria escolhida ainda: aplica direto
  // (era um toque a mais em todo gasto repetido — avaliação de cliques de
  // 11/2026). Diz o que fez e deixa desfazer; categoria escolhida pela pessoa
  // continua só recebendo o "Usar".
  var selDesp = document.getElementById('categoriaDespesa');
  if (sug.via === 'exata' && selDesp && !selDesp.value) {
    selDesp.value = sug.categoriaDespesa;
    if (typeof lancUiSincronizar === 'function') lancUiSincronizar();
    host.innerHTML =
      '<div class="ins-sugestao ins-sugestao-aplicada">' +
      '<i class="ph-fill ph-sparkle ins-sugestao-icone"></i>' +
      '<div class="ins-sugestao-txt">Categoria <b>' +
      insightsUiEscapar(alvo) +
      '</b>, como das outras vezes</div>' +
      '<button type="button" class="ins-sugestao-nao" onclick="insightsSugestaoDesfazer()">Desfazer</button>' +
      '</div>';
    return;
  }

  host.innerHTML =
    '<div class="ins-sugestao">' +
    '<i class="ph-fill ph-sparkle ins-sugestao-icone"></i>' +
    '<div class="ins-sugestao-txt">' +
    'Você costuma lançar isso como <b>' +
    insightsUiEscapar(alvo) +
    '</b>' +
    '<span class="ins-sugestao-base">' +
    (sug.via === 'aproximada' ? 'por semelhança com ' : 'com base em ') +
    sug.baseadoEm +
    (sug.baseadoEm === 1 ? ' lançamento anterior' : ' lançamentos anteriores') +
    '</span>' +
    '</div>' +
    '<button type="button" class="ins-sugestao-usar" onclick="insightsSugestaoUsar()">Usar</button>' +
    '<button type="button" class="ins-sugestao-nao" title="Não sugerir para esta descrição" ' +
    'aria-label="Descartar sugestão" onclick="insightsSugestaoRecusar()">' +
    '<i class="ph ph-x"></i></button>' +
    '</div>';
}

function insightsSugestaoLimpar() {
  var host = document.getElementById('sugestaoCategoria');
  if (host) host.innerHTML = '';
  insightsSugestaoAtual = null;
}

/**
 * Preenche SÓ a categoria de despesa.
 *
 * Não toca no tipo (chip/categoriaTransacao), nem em verificarRegraCartao, nem
 * na data: trocar o tipo por baixo do usuário levava o lançamento para o
 * vencimento da fatura sem ele ver. Não escreve em transação nenhuma — o
 * formulário ainda é revisado e submetido por quem lança.
 */
function insightsSugestaoUsar() {
  var sug = insightsSugestaoAtual;
  if (!sug || !sug.categoriaDespesa) return;
  var selDesp = document.getElementById('categoriaDespesa');
  if (selDesp && insightsSelectTem(selDesp, sug.categoriaDespesa)) {
    selDesp.value = sug.categoriaDespesa;
  }
  insightsSugestaoLimpar();
  if (typeof mostrarToast === 'function') {
    mostrarToast('Categoria preenchida — confira antes de salvar.', 'info');
  }
}

/** Desfaz a categoria aplicada sozinha e não insiste nesta descrição. */
function insightsSugestaoDesfazer() {
  var sug = insightsSugestaoAtual;
  var selDesp = document.getElementById('categoriaDespesa');
  if (sug && selDesp && selDesp.value === sug.categoriaDespesa) selDesp.value = '';
  insightsSugestaoRecusar();
  if (typeof lancUiSincronizar === 'function') lancUiSincronizar();
}

/** "Não" vale para esta descrição até a página recarregar. */
function insightsSugestaoRecusar() {
  var campo = document.getElementById('descTransacao');
  var M = window.AppliqueiInsights;
  if (campo && M) insightsSugestaoRecusada[M.normalizarDescricao(campo.value || '')] = true;
  insightsSugestaoLimpar();
}

if (typeof window !== 'undefined' && window.AppliqueiInsightsUI) {
  window.AppliqueiInsightsUI.sugerirAoDigitar = insightsSugestaoAoDigitar;
  window.AppliqueiInsightsUI.usarSugestao = insightsSugestaoUsar;
  window.AppliqueiInsightsUI.limparSugestao = insightsSugestaoLimpar;
}

// ════════════════════════════════════════════════════════════
// 8. ASSINATURAS E CONTAS FIXAS
// ════════════════════════════════════════════════════════════
//
// O que se repete todo mês, somado por mês e por ano (insightsAssinaturas).
// O mesmo HTML no web (#ctrlAssinaturas, abaixo de "Seu plano do mês") e no
// celular (Resumo, depois do plano — appliquei-mobile.js). Como o resto deste
// arquivo, só mostra: tocar numa linha leva ao extrato, nunca grava.

var INSIGHTS_MESES_CURTOS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

/** '2026-04' → 'abr/26'. */
function insightsUiMesCurto(chave) {
  var p = String(chave || '').split('-');
  var m = Number(p[1]) - 1;
  if (!(m >= 0 && m < 12)) return '';
  return INSIGHTS_MESES_CURTOS[m] + '/' + String(p[0]).slice(-2);
}

/** Análise do mês em visão (ou de `ref`), ou null sem motor/dados. */
function insightsUiAssinaturasCalc(ref) {
  var M = window.AppliqueiInsights;
  if (!M || typeof M.assinaturas !== 'function' || typeof transacoes === 'undefined') return null;
  var r =
    ref ||
    (typeof visaoMes !== 'undefined' && typeof visaoAno !== 'undefined'
      ? { ano: visaoAno, mes: visaoMes }
      : { ano: new Date().getFullYear(), mes: new Date().getMonth() });
  try {
    return M.assinaturas(transacoes, r);
  } catch (e) {
    // Acessório: um erro aqui não pode derrubar o Controle.
    console.error('[insights] assinaturas', e);
    return null;
  }
}

function insightsUiAssinaturaLinha(it) {
  var v = insightsUiMoeda;
  var sub = [];
  if (it.categoriaDespesa) sub.push(insightsUiRotuloCategoria(it.categoriaDespesa));
  if (it.noCartao) sub.push('no cartão');
  if (it.desde) sub.push('desde ' + insightsUiMesCurto(it.desde));

  var tags = [];
  if (it.duplicada) {
    tags.push(['erro', 'cobrada ' + it.duplicada.ocorrencias + '× neste mês']);
  }
  if (it.reajuste) {
    var subiu = it.reajuste.delta > 0;
    tags.push([
      subiu ? 'atencao' : 'ok',
      (subiu ? 'subiu ' : 'baixou ') +
        String(Math.abs(it.reajuste.pct)).replace('.', ',') +
        '% · antes ' +
        v(it.reajuste.anterior),
    ]);
  }
  if (it.origem === 'percebida') tags.push(['atencao', 'não está marcada como fixa']);
  if (it.varia) tags.push(['neutro', 'valor varia · média de 6 meses']);

  return (
    '<li><button type="button" class="assin-item" data-rotulo="' +
    insightsUiEscapar(it.rotulo) +
    '" onclick="insightsUiAssinaturaVer(this)" title="Ver no extrato">' +
    '<span class="assin-nome"><b>' +
    insightsUiEscapar(it.rotulo) +
    '</b><small>' +
    insightsUiEscapar(sub.join(' · ')) +
    '</small>' +
    (tags.length
      ? '<span class="assin-tags">' +
        tags
          .map(function (t) {
            return (
              '<i class="assin-tag assin-tag--' + t[0] + '">' + insightsUiEscapar(t[1]) + '</i>'
            );
          })
          .join('') +
        '</span>'
      : '') +
    '</span>' +
    '<span class="assin-valor"><b class="valor-mascarado">' +
    insightsUiEscapar(v(it.valorMensal)) +
    '</b><small class="valor-mascarado">' +
    insightsUiEscapar(v(it.anual)) +
    '/ano</small></span>' +
    '</button></li>'
  );
}

/**
 * O cartão inteiro. `opcoes.ref` troca o mês (o celular passa o dele);
 * `opcoes.r` aceita uma análise pronta (testes).
 */
function insightsUiAssinaturasHtml(opcoes) {
  var o = opcoes || {};
  var r = o.r || insightsUiAssinaturasCalc(o.ref);
  if (!r) return '';
  var v = insightsUiMoeda;
  var topo =
    '<div class="assin-topo"><h3>Assinaturas e contas fixas</h3>' +
    '<span>o que se repete todo mês</span></div>';

  if (!r.itens.length) {
    var faltam = Math.max(0, r.minMesesRecorrencia - r.mesesDisponiveis);
    return (
      '<section class="assin assin-vazio" aria-label="Assinaturas e contas fixas">' +
      topo +
      '<p>' +
      (faltam > 0
        ? 'Com ' +
          (faltam === 1 ? 'mais um mês' : 'mais ' + faltam + ' meses') +
          ' de lançamentos, o app acha sozinho as cobranças que se repetem, ' +
          'como streaming e academia, e soma quanto elas custam no ano.'
        : 'Nada se repete todo mês por aqui. O que você marcar como fixo, ' +
          'ou que cair todo mês no mesmo valor, aparece nesta lista.') +
      '</p></section>'
    );
  }

  function total(rot, b, classe) {
    return (
      '<div class="assin-total' +
      (classe ? ' ' + classe : '') +
      '"><span>' +
      rot +
      (b.qtd ? ' · ' + b.qtd : '') +
      '</span><b class="valor-mascarado">' +
      insightsUiEscapar(v(b.mensal)) +
      '<small>/mês</small></b><em class="valor-mascarado">' +
      insightsUiEscapar(v(b.anual)) +
      ' por ano</em></div>'
    );
  }

  var aviso = '';
  if (r.percebidas) {
    aviso =
      '<p class="assin-aviso"><i class="ph-fill ph-magnifying-glass" aria-hidden="true"></i><span>' +
      (r.percebidas === 1
        ? '1 cobrança se repete todo mês no mesmo valor e não está marcada como fixa.'
        : r.percebidas +
          ' cobranças se repetem todo mês no mesmo valor e não estão marcadas como fixas.') +
      ' Vale conferir se você ainda usa.</span></p>';
  }

  var assin = r.assinaturas.itens.length
    ? '<ul class="assin-lista">' +
      r.assinaturas.itens.map(insightsUiAssinaturaLinha).join('') +
      '</ul>'
    : '<p class="assin-nada">Nenhuma assinatura neste mês.</p>';

  var contas = r.contas.itens.length
    ? '<details class="assin-contas"' +
      (r.assinaturas.itens.length ? '' : ' open') +
      '><summary>' +
      (r.contas.qtd === 1 ? 'Ver a conta fixa' : 'Ver as ' + r.contas.qtd + ' contas fixas') +
      '</summary><ul class="assin-lista">' +
      r.contas.itens.map(insightsUiAssinaturaLinha).join('') +
      '</ul></details>'
    : '';

  return (
    '<section class="assin" aria-label="Assinaturas e contas fixas">' +
    topo +
    '<div class="assin-totais">' +
    total('Assinaturas', r.assinaturas, 'assin-total--destaque') +
    total('Contas fixas', r.contas) +
    '</div>' +
    aviso +
    assin +
    contas +
    '<p class="assin-pe">Entra o que você marcou como fixo e o que cai todo mês no mesmo ' +
    'valor. Parcelas de compra ficam de fora.</p>' +
    '</section>'
  );
}

/** Web: o cartão abaixo de "Seu plano do mês". */
function insightsUiRenderizarAssinaturas() {
  var host = document.getElementById('ctrlAssinaturas');
  if (!host) return;
  host.innerHTML = insightsUiAssinaturasHtml();
}

/** Tocar numa linha: destaca os lançamentos dela no extrato do mês. */
function insightsUiAssinaturaVer(el) {
  var rotulo = el && el.getAttribute ? el.getAttribute('data-rotulo') : '';
  if (rotulo) insightsUiRealcar(rotulo);
}

if (typeof window !== 'undefined' && window.AppliqueiInsightsUI) {
  window.AppliqueiInsightsUI.assinaturasHtml = insightsUiAssinaturasHtml;
  window.AppliqueiInsightsUI.renderizarAssinaturas = insightsUiRenderizarAssinaturas;
}
