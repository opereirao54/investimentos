// ============================================================
// Início do celular: o mês numa linha só (dez/2026)
// ============================================================
// O Início tinha três abas (Resumo, Extrato, Projeção) com quatro telas de
// rolagem cada, e a pessoa se perdia entre elas. Agora ele é uma linha do
// mês, de cima para baixo, com o "você está aqui" no dia de hoje:
//
//   - o que já passou fica recolhido numa linha ("Já passou: 6 lançamentos");
//   - o que vem pela frente aparece dia a dia, agrupado por semana, e cada
//     conta tem o seu Pagar; a semana atual paga tudo de uma vez;
//   - a fatura do cartão aparece no dia em que FECHA (com o total até hoje),
//     o aporte leva à Carteira ("onde aplicar"), e o saldo das contas mora
//     no "Você está aqui", com o Conferir quando o banco pede;
//   - os avisos do "O que notamos" viram placas na linha, com o botão que
//     resolve (pôr limite, virar conta fixa, foi exceção);
//   - o cartão do topo responde "Posso gastar?" antes de lançar;
//   - a barra de baixo lança escrevendo, como no Telegram ("ifood 45 ontem");
//   - no fim, "Como o mês deve fechar" junta o relatório, os sonhos e o que
//     fazer com a sobra.
//
// Extrato, Projeção e o "para onde foi o dinheiro" viraram páginas que se
// abrem a partir da linha, com "‹ Início" para voltar. No computador nada
// muda: tudo aqui só desenha dentro dos blocos do celular.
//
// Nenhuma conta nova: os números vêm das funções que o resto do app já usa
// (calcularResultadoMes, calcularDespesasPorCategoria, mediasCategoria,
// cartaoFaturasCandidatas, conferirAviso, calcSonhoMensal) e as ações passam
// pelas mesmas portas (marcarTransacaoPaga + efeitosDoPagamento,
// criarLancamentos, definirLimiteCategoria, insightsUiDispensar).
//
// Classic script: top-level só com var/function, prefixo `lin`.

var LIN_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
var LIN_MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
var LIN_MESES_CURTOS = [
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
var LIN_ENTRADAS = ['receita', 'dividendo', 'resgate_investimento'];
var LIN_APORTES = ['investimento_fixo', 'investimento_variavel'];

// O último render: a linha é repintada sozinha quando os avisos mudam
// (insightsUiRenderizar roda sem passar por mobRenderInicio).
var _lin = { d: null, modelo: null, posso: null, escrito: null, semana: null, avisosTodos: false };

// ════════════════════════════════════════════════════════════
// 1. DATAS E FORMATOS (puros)
// ════════════════════════════════════════════════════════════

function linPad(n) {
  return String(n).padStart(2, '0');
}

function linYmd(d) {
  return d.getFullYear() + '-' + linPad(d.getMonth() + 1) + '-' + linPad(d.getDate());
}

/** 'aaaa-mm-dd' → Date ao meio-dia (longe da virada do dia em qualquer fuso). */
function linData(ymd) {
  var p = String(ymd || '')
    .slice(0, 10)
    .split('-')
    .map(Number);
  return new Date(p[0], (p[1] || 1) - 1, p[2] || 1, 12);
}

function linSomarDias(ymd, n) {
  var d = linData(ymd);
  d.setDate(d.getDate() + n);
  return linYmd(d);
}

/** O domingo da semana do dia. */
function linInicioSemana(ymd) {
  var d = linData(ymd);
  d.setDate(d.getDate() - d.getDay());
  return linYmd(d);
}

function linYmdDeIso(iso) {
  if (!iso) return '';
  var s = String(iso);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  var d = new Date(s);
  return isNaN(d.getTime()) ? '' : linYmd(d);
}

function linDdMm(ymd) {
  return ymd ? ymd.slice(8, 10) + '/' + ymd.slice(5, 7) : '';
}

function linEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function linMoeda(v) {
  var n = Number(v) || 0;
  if (typeof formatarMoeda === 'function') return formatarMoeda(n);
  return 'R$ ' + n.toFixed(2).replace('.', ',');
}

/** "R$ 1.000": para comparações, onde os centavos só atrapalham. */
function linMoedaRedonda(v) {
  var n = Math.round(Number(v) || 0);
  return (n < 0 ? '−' : '') + 'R$ ' + Math.abs(n).toLocaleString('pt-BR');
}

/** Rótulo da categoria sem o emoji do começo ("🛒 Alimentação" → "Alimentação"). */
function linSemEmoji(s) {
  return String(s || '')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .trim();
}

function linRotuloCategoria(slug) {
  if (!slug || slug === '__sem_categoria__') return 'Sem categoria';
  var r = typeof rotuloCategoriaDespesa === 'function' ? rotuloCategoriaDespesa(slug) : slug;
  var t = linSemEmoji(r) || String(slug);
  // Categoria criada pelo usuário vem como ele digitou ("restaurantes").
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// ════════════════════════════════════════════════════════════
// 2. O MODELO DA LINHA (puro)
// ════════════════════════════════════════════════════════════

/**
 * As estações do mês, separadas em o que já passou, o que atrasou e o que
 * vem pela frente (por semana). Não lê nada global: quem chama passa a lista
 * de transações e o contexto, e os testes chamam direto.
 *
 * Compra no cartão não é estação: as compras da mesma fatura viram UMA
 * estação "Fatura X" no dia do vencimento — é ela que se paga.
 *
 * @param {Array} lista transações
 * @param {object} o {mes, ano, hojeYmd, cartoes:[{id,nome}], limiteAtraso,
 *                    fechamentos:[{cartaoId, nome, ymd, vencYmd, total}]}
 */
function linMontar(lista, o) {
  var mesStr = o.ano + '-' + linPad(o.mes + 1);
  var ini = mesStr + '-01';
  var fim = mesStr + '-' + linPad(new Date(o.ano, o.mes + 1, 0).getDate());
  var hoje = o.hojeYmd;
  var quando = hoje < ini ? 'futuro' : hoje > fim ? 'passado' : 'agora';
  var nomeCartao = function (id) {
    var c = (o.cartoes || []).find(function (x) {
      return x && x.id === id;
    });
    return c ? c.nome : 'do cartão';
  };

  var soltas = [];
  var faturas = {};
  (lista || []).forEach(function (t) {
    if (!t || t.transferenciaId || /^transferencia/.test(t.categoria || '')) return;
    var entrada = LIN_ENTRADAS.indexOf(t.categoria) > -1;
    var doMes = t.mes === o.mes && t.ano === o.ano;
    // Conta de um mês anterior que ficou sem pagar aparece no mês de hoje
    // (a mesma janela do painel de vencimentos), senão ela some da linha.
    var atrasadaDeAntes =
      !doMes &&
      quando === 'agora' &&
      !entrada &&
      !t.pago &&
      !!t.dataVencimento &&
      t.dataVencimento < ini &&
      t.dataVencimento >= (o.limiteAtraso || '');
    if (!doMes && !atrasadaDeAntes) return;
    var ymd = t.dataVencimento || linYmdDeIso(t.data) || ini;
    if (doMes) {
      if (ymd < ini) ymd = ini;
      else if (ymd > fim) ymd = fim;
    }
    var valor = Number(t.valor) || 0;

    if (t.categoria === 'cartao_credito') {
      var venc = t.dataVencimento || ymd;
      var key = (t.cartaoId || 'sem') + '_' + venc;
      var f = faturas[key];
      if (!f) {
        f = faturas[key] = {
          tipo: 'fatura',
          key: key,
          cartaoId: t.cartaoId || null,
          ymd: venc,
          nome: 'Fatura ' + nomeCartao(t.cartaoId),
          valor: 0,
          aPagar: 0,
          n: 0,
          ids: [],
          idsAPagar: [],
        };
      }
      f.valor += valor;
      f.n++;
      f.ids.push(t.id);
      if (!t.pago) {
        f.aPagar += valor;
        f.idsAPagar.push(t.id);
      }
      return;
    }

    soltas.push({
      tipo: entrada ? 'entrada' : LIN_APORTES.indexOf(t.categoria) > -1 ? 'aporte' : 'conta',
      id: t.id,
      ymd: ymd,
      valor: valor,
      nome: t.descricao || (entrada ? 'Entrada' : 'Conta'),
      categoria: t.categoria,
      categoriaDespesa: t.categoriaDespesa || null,
      pago: !!t.pago,
      ids: [t.id],
      idsAPagar: t.pago || entrada ? [] : [t.id],
      aPagar: t.pago || entrada ? 0 : valor,
    });
  });

  var todas = soltas.concat(
    Object.keys(faturas).map(function (k) {
      var f = faturas[k];
      f.pago = f.idsAPagar.length === 0;
      return f;
    })
  );

  var feitas = [];
  var atrasadas = [];
  var adiante = [];
  todas.forEach(function (e) {
    if (e.tipo === 'entrada') (e.ymd <= hoje ? feitas : adiante).push(e);
    else if (e.pago) feitas.push(e);
    else if (e.ymd < hoje) atrasadas.push(e);
    else adiante.push(e);
  });
  // O dia em que a fatura fecha: dali em diante a compra cai na seguinte.
  (o.fechamentos || []).forEach(function (f) {
    if (!f || f.ymd < ini || f.ymd > fim || f.ymd < hoje) return;
    adiante.push({
      tipo: 'fecha',
      cartaoId: f.cartaoId,
      ymd: f.ymd,
      vencYmd: f.vencYmd,
      nome: 'Fatura ' + (f.nome || nomeCartao(f.cartaoId)) + ' fecha',
      valor: Number(f.total) || 0,
      idsAPagar: [],
      aPagar: 0,
    });
  });

  var ordem = { entrada: 0, conta: 1, aporte: 1, fatura: 2, fecha: 3 };
  var porDia = function (a, b) {
    return a.ymd < b.ymd ? -1 : a.ymd > b.ymd ? 1 : (ordem[a.tipo] || 0) - (ordem[b.tipo] || 0);
  };
  feitas.sort(porDia);
  atrasadas.sort(porDia);
  adiante.sort(porDia);

  var base = quando === 'agora' ? hoje : ini;
  var semanaDeHoje = linInicioSemana(base);
  var semanas = [];
  adiante.forEach(function (e) {
    var chave = linInicioSemana(e.ymd);
    var s = semanas[semanas.length - 1];
    if (!s || s.chave !== chave) {
      s = { chave: chave, estacoes: [] };
      semanas.push(s);
    }
    s.estacoes.push(e);
  });
  semanas.forEach(function (s) {
    var sabado = linSomarDias(s.chave, 6);
    s.de = s.chave < base ? base : s.chave;
    s.ate = sabado > fim ? fim : sabado;
    var k = Math.round((linData(s.chave) - linData(semanaDeHoje)) / (7 * 86400000));
    s.atual = quando === 'agora' && k === 0;
    if (s.atual) s.rotulo = 'Esta semana';
    else if (quando === 'agora' && k === 1) s.rotulo = 'Semana que vem';
    else if (sabado >= fim) s.rotulo = 'Fim do mês';
    else if (quando !== 'agora' && s.chave <= ini) s.rotulo = 'Começo do mês';
    else s.rotulo = 'Semana';
    s.pagaveis = s.estacoes.filter(function (e) {
      return e.idsAPagar && e.idsAPagar.length > 0;
    });
    s.totalPagar = s.pagaveis.reduce(function (a, e) {
      return a + (Number(e.aPagar) || 0);
    }, 0);
  });

  return {
    quando: quando,
    ini: ini,
    fim: fim,
    hoje: hoje,
    feitas: feitas,
    atrasadas: atrasadas,
    semanas: semanas,
  };
}

// ════════════════════════════════════════════════════════════
// 3. POSSO GASTAR? (puro)
// ════════════════════════════════════════════════════════════

/**
 * A resposta do "Posso gastar R$ X?" com a sobra do mês em visão.
 * @param {number} valor
 * @param {object} c {sobra, mesNome, cartao:{id,nome,vencYmd}|null, mesVencNome}
 */
function linPossoGastar(valor, c) {
  var v = Math.round((Number(valor) || 0) * 100) / 100;
  var sobra = Number(c.sobra) || 0;
  var nova = Math.round((sobra - v) * 100) / 100;
  var cabe = nova >= -0.005;
  var r = {
    valor: v,
    sobra: sobra,
    nova: nova,
    cabe: cabe,
    titulo: (cabe ? 'Cabe em ' : 'Não cabe em ') + c.mesNome,
    opcoes: [],
  };
  if (!cabe && sobra >= 1) {
    var ate = Math.floor(sobra);
    r.opcoes.push({
      acao: 'ate',
      valor: ate,
      titulo: 'Gastar até ' + linMoedaRedonda(ate),
      sub: 'cabe sem ficar no vermelho',
    });
  }
  // O cartão só ajuda quando a fatura aberta vence DEPOIS do mês em visão:
  // aí a compra sai da sobra do mês seguinte, não desta.
  if (!cabe && c.cartao && c.cartao.vencYmd) {
    r.opcoes.push({
      acao: 'cartao',
      cartaoId: c.cartao.id,
      valor: v,
      titulo: 'No cartão ' + c.cartao.nome,
      sub:
        'vai para a fatura de ' +
        linDdMm(c.cartao.vencYmd) +
        ': ' +
        (c.mesVencNome || 'o mês seguinte') +
        ' começa ' +
        linMoedaRedonda(v) +
        ' mais curto',
    });
  }
  return r;
}

// ════════════════════════════════════════════════════════════
// 4. COMO O MÊS DEVE FECHAR (puro)
// ════════════════════════════════════════════════════════════

/**
 * Compara a sobra do mês com a média dos meses anteriores e o que os sonhos
 * pedem por mês.
 * @param {object} e {atual, anteriores:[valores], sonhosPedem, sonhosForaDoPlano}
 */
function linFechamento(e) {
  var ant = (e.anteriores || []).filter(function (v) {
    return Number.isFinite(v);
  });
  var media = ant.length
    ? ant.reduce(function (a, v) {
        return a + v;
      }, 0) / ant.length
    : null;
  var atual = Number(e.atual) || 0;
  var dif = media == null ? null : atual - media;
  var frase;
  if (media == null) frase = null;
  else if (Math.abs(dif) < Math.max(50, Math.abs(media) * 0.1)) frase = 'perto';
  else frase = dif < 0 ? 'menos' : 'mais';
  return {
    media: media,
    dif: dif,
    frase: frase,
    meses: ant.length,
    sonhosPedem: Number(e.sonhosPedem) || 0,
    sonhosForaDoPlano: Number(e.sonhosForaDoPlano) || 0,
  };
}

/** A frase do título: "Sobra R$ 1.000 menos que a sua média". */
function linFechamentoTitulo(f, atual) {
  if (atual < -0.005) return 'Fecha no vermelho em ' + linMoedaRedonda(Math.abs(atual));
  if (!f.frase) return 'Sobra prevista de ' + linMoedaRedonda(atual);
  if (f.frase === 'perto') return 'Sobra perto da sua média';
  return (
    'Sobra ' +
    linMoedaRedonda(Math.abs(f.dif)) +
    (f.frase === 'menos' ? ' menos' : ' mais') +
    ' que a sua média'
  );
}

// ════════════════════════════════════════════════════════════
// 5. ACESSO AO APP (lê os globais com cuidado)
// ════════════════════════════════════════════════════════════

function linTransacoes() {
  return typeof transacoes !== 'undefined' && Array.isArray(transacoes) ? transacoes : [];
}

function linCartoesAtivos() {
  return (typeof cartoes !== 'undefined' && Array.isArray(cartoes) ? cartoes : []).filter(
    function (c) {
      return c && !c.arquivado;
    }
  );
}

function linHojeYmd() {
  return typeof hojeYmdLocal === 'function' ? hojeYmdLocal() : linYmd(new Date());
}

/** O dia em que cada cartão fecha a fatura aberta, com o total dela até hoje. */
function linFechamentosDosCartoes(lista) {
  if (typeof cartaoFaturasCandidatas !== 'function') return [];
  var hoje = new Date();
  return linCartoesAtivos()
    .map(function (c) {
      var cand = cartaoFaturasCandidatas(hoje, c.diaFechamento, c.diaVencimento);
      if (!cand || !cand.aberta || !cand.aberta.fechamento) return null;
      var vencYmd = linYmd(cand.aberta.vencimento);
      var total = (lista || []).reduce(function (a, t) {
        return t &&
          t.categoria === 'cartao_credito' &&
          t.cartaoId === c.id &&
          t.dataVencimento === vencYmd
          ? a + (Number(t.valor) || 0)
          : a;
      }, 0);
      return {
        cartaoId: c.id,
        nome: c.nome,
        ymd: linYmd(cand.aberta.fechamento),
        vencYmd: vencYmd,
        total: total,
      };
    })
    .filter(Boolean);
}

/** O primeiro aviso de conferir saldo entre as contas (negativo primeiro). */
function linAvisoConferir() {
  if (typeof conferirAviso !== 'function' || typeof contasAtivas !== 'function') return null;
  var saldos =
    typeof mpCalcularSaldoPorInstituicao === 'function'
      ? mpCalcularSaldoPorInstituicao(Date.now())
      : {};
  var peso = { negativo: 0, 'sem-abertura': 1, antigo: 2 };
  var achado = null;
  contasAtivas().forEach(function (c) {
    if (!c || c.tipo === 'corretora') return;
    var caixa = saldos[c.id] ? saldos[c.id].caixa : 0;
    var av = conferirAviso(c, caixa);
    if (!av) return;
    if (!achado || (peso[av.nivel] || 9) < (peso[achado.aviso.nivel] || 9))
      achado = { conta: c, aviso: av };
  });
  return achado;
}

function linInsights() {
  return typeof insightsUiUltimo !== 'undefined' &&
    insightsUiUltimo &&
    Array.isArray(insightsUiUltimo.insights)
    ? insightsUiUltimo.insights
    : [];
}

// ════════════════════════════════════════════════════════════
// 6. DESENHO — cartão do topo
// ════════════════════════════════════════════════════════════

function linHeroHtml(d) {
  var m = _lin.modelo;
  var mesNome = LIN_MESES[d.mes];
  var rotulo =
    m.quando === 'passado' ? 'Sobra de ' + mesNome : 'Sobra prevista em ' + linDdMm(m.fim);
  var scoreEl = document.getElementById('termChipScore');
  var rotEl = document.getElementById('termChipRotulo');
  var score = scoreEl ? (scoreEl.textContent || '').trim() : '';
  var rot = rotEl ? (rotEl.textContent || '').trim() : '';
  var chipTxt = score && score !== '—' ? score + ' · ' + rot : rot && rot !== '—' ? rot : '';
  var chip = chipTxt
    ? '<button type="button" class="ln-saude" onclick="abrirRelatorioDoMesVisao()" aria-label="Saúde do mês: ' +
      linEsc(chipTxt) +
      '. Abrir o Relatório do mês">' +
      linEsc(chipTxt) +
      '<i class="ph ph-caret-right" aria-hidden="true"></i></button>'
    : '';
  var aPagar = typeof saidasAPagarDoMes === 'function' ? saidasAPagarDoMes(d.mes, d.ano) : 0;
  var origem =
    d.sobra < 0
      ? 'Sai mais do que entra.'
      : Math.abs(d.sobra) < 0.005
        ? 'Tudo o que entrou já tem destino.'
        : aPagar > 0.005
          ? 'Já contando ' + linMoeda(aPagar) + ' de contas que ainda vão vencer.'
          : 'O que entrou menos o que sai no mês.';
  var posso =
    m.quando === 'passado'
      ? ''
      : '<form class="ln-posso" onsubmit="linPossoVer(event)" autocomplete="off">' +
        '<label for="linPossoValor">Posso gastar</label>' +
        '<span class="ln-posso-rs" aria-hidden="true">R$</span>' +
        '<input id="linPossoValor" type="text" inputmode="decimal" placeholder="quanto?" oninput="aplicarMascaraBRL(this)">' +
        '<button type="submit" class="ln-bt f">Ver</button></form>' +
        '<div id="linPossoRes" class="ln-posso-res" role="status" aria-live="polite"></div>';
  return (
    '<section class="mi-card ln-hero" aria-labelledby="linHeroRot">' +
    '<div class="ln-hero-topo"><h2 id="linHeroRot" class="mi-rot">' +
    linEsc(rotulo) +
    '</h2>' +
    chip +
    '</div>' +
    '<p class="ln-sobra valor-mascarado' +
    (d.sobra < 0 ? ' neg' : '') +
    '">' +
    linEsc(linMoeda(d.sobra)) +
    '</p><p class="ln-origem">' +
    origem +
    '</p>' +
    posso +
    '<div class="ln-hero-links"><button type="button" class="mi-link" onclick="linIrPara(\'gastos\')">Para onde foi <i class="ph ph-caret-right" aria-hidden="true"></i></button>' +
    '<button type="button" class="mi-link" onclick="linIrPara(\'projecao\')">Próximos meses <i class="ph ph-caret-right" aria-hidden="true"></i></button>' +
    '<button type="button" class="mi-link" onclick="linIrPara(\'extrato\')">Lançamentos <i class="ph ph-caret-right" aria-hidden="true"></i></button></div>' +
    '</section>'
  );
}

// ════════════════════════════════════════════════════════════
// 7. DESENHO — a linha
// ════════════════════════════════════════════════════════════

function _linDataHtml(ymd, m) {
  if (!ymd) return '<span class="ln-dt"></span>';
  var d = linData(ymd);
  var fora = m && (ymd < m.ini || ymd > m.fim);
  return (
    '<span class="ln-dt"><span class="ln-wd">' +
    (fora ? LIN_MESES_CURTOS[d.getMonth()] : LIN_SEMANA[d.getDay()]) +
    '</span><span class="ln-dn">' +
    d.getDate() +
    '</span></span>'
  );
}

function _linQuandoTxt(ymd, hoje) {
  if (ymd === hoje) return 'hoje';
  if (ymd === linSomarDias(hoje, 1)) return 'amanhã';
  return '';
}

function _linEstacao(e, m, opcoes) {
  var o = opcoes || {};
  var atraso = !!o.atraso;
  var abrir;
  var marca;
  var sub;
  var acao = '';
  var subClasse = '';
  var idEsc = linEsc(String(e.id || ''));
  if (e.tipo === 'entrada') {
    marca = '<span class="ln-st tr"></span>';
    sub = '+' + linMoeda(e.valor) + ' · entra';
    subClasse = ' in';
    abrir = "mobLancFolha('" + idEsc + "')";
  } else if (e.tipo === 'fatura') {
    marca = '<span class="ln-st cart"></span>';
    sub =
      linMoeda(e.aPagar || e.valor) +
      ' · ' +
      e.n +
      (e.n === 1 ? ' compra' : ' compras') +
      (atraso ? ' · venceu ' + linDdMm(e.ymd) : '');
    abrir = "abrirModalGrupoCartao('" + linEsc(e.key) + "')";
    acao =
      '<button type="button" class="ln-pagar" aria-label="Pagar ' +
      linEsc(e.nome) +
      '" onclick="baixarGrupoCartao(\'' +
      linEsc(e.key) +
      '\')">Pagar</button>';
  } else if (e.tipo === 'fecha') {
    marca = '<span class="ln-st fecha"></span>';
    sub = linMoeda(e.valor) + ' até hoje · vence ' + linDdMm(e.vencYmd);
    abrir =
      "linAbrirFatura('" + linEsc(String(e.cartaoId)) + "','" + linEsc(e.vencYmd || '') + "')";
    acao = '<i class="ph ph-caret-right ln-seta" aria-hidden="true"></i>';
  } else {
    marca = '<span class="ln-st"></span>';
    var quando = atraso ? 'venceu ' + linDdMm(e.ymd) : _linQuandoTxt(e.ymd, m.hoje);
    var extra = e.tipo === 'aporte' ? 'investimento' : e.categoria === 'sonho' ? 'sonho' : '';
    sub = linMoeda(e.valor) + (quando ? ' · ' + quando : extra ? ' · ' + extra : '');
    if (atraso || quando === 'hoje') subClasse = ' alerta';
    abrir = "mobLancFolha('" + idEsc + "')";
    acao =
      '<button type="button" class="ln-pagar" aria-label="Pagar ' +
      linEsc(e.nome) +
      '" onclick="mobBaixarConta(\'' +
      idEsc +
      '\')">Pagar</button>';
  }
  var ondeAplicar =
    e.tipo === 'aporte'
      ? '<button type="button" class="ln-lk" onclick="linOndeAplicar()">onde aplicar <i class="ph ph-caret-right" aria-hidden="true"></i></button>'
      : '';
  return (
    '<li class="ln-es' +
    (atraso ? ' ln-atraso' : '') +
    '">' +
    _linDataHtml(e.ymd, m) +
    '<span class="ln-rl" aria-hidden="true">' +
    marca +
    '</span><span class="ln-txt"><button type="button" class="ln-abrir" onclick="' +
    abrir +
    '"><span class="ln-nm">' +
    linEsc(e.nome) +
    '</span><span class="ln-sb valor-mascarado' +
    subClasse +
    '">' +
    linEsc(sub) +
    '</span></button>' +
    ondeAplicar +
    '</span>' +
    acao +
    '</li>'
  );
}

function _linAqui(d, m) {
  var conf = linAvisoConferir();
  var linhaConta =
    d.saldoConta == null
      ? ''
      : '<span class="ln-aqui-sb"><b class="valor-mascarado' +
        (d.saldoConta < 0 ? ' neg' : '') +
        '">' +
        linEsc(linMoeda(d.saldoConta)) +
        '</b> nas contas</span>';
  var aviso = conf
    ? '<span class="ln-aqui-aviso">' +
      linEsc(conf.conta.nome) +
      ': ' +
      linEsc(conf.aviso.titulo.charAt(0).toLowerCase() + conf.aviso.titulo.slice(1)) +
      '</span>'
    : '';
  var acao = conf
    ? '<button type="button" class="ln-bt o" onclick="linConferir(\'' +
      linEsc(String(conf.conta.id)) +
      '\')">Conferir</button>'
    : '<i class="ph ph-caret-right ln-seta" aria-hidden="true"></i>';
  return (
    '<li class="ln-aqui">' +
    _linDataHtml(m.hoje, m) +
    '<span class="ln-rl" aria-hidden="true"><span class="ln-pino"></span></span>' +
    '<span class="ln-txt"><button type="button" class="ln-abrir" onclick="ppNavegarPara(\'meu_patrimonio\')">' +
    '<span class="ln-aqui-nm">Você está aqui</span>' +
    linhaConta +
    aviso +
    '</button></span>' +
    acao +
    '</li>'
  );
}

function _linFantasma() {
  var p = _lin.posso;
  if (!p || !(p.valor > 0)) return '';
  return (
    '<li class="ln-es ln-fantasma' +
    (p.cabe ? '' : ' neg') +
    '"><span class="ln-dt"></span><span class="ln-rl" aria-hidden="true"><span class="ln-st"></span></span>' +
    '<span class="ln-txt"><span class="ln-nm">Teste: gasto de hoje</span><span class="ln-sb">' +
    linEsc(linMoeda(p.valor)) +
    ' · ainda não foi lançado</span></span><span></span></li>'
  );
}

function _linTrecho(s, i) {
  var n = s.pagaveis.length;
  var resumo = n
    ? n +
      (n === 1 ? ' conta · ' : ' contas · ') +
      '<span class="valor-mascarado">' +
      linEsc(linMoeda(s.totalPagar)) +
      '</span>'
    : '';
  var botao =
    s.atual && n >= 2
      ? '<button type="button" class="ln-bt o" onclick="linPagarSemana(' +
        i +
        ')">Pagar as ' +
        n +
        '</button>'
      : '';
  var de = linData(s.de).getDate();
  var ate = linData(s.ate).getDate();
  return (
    '<li class="ln-trecho"><span></span><span class="ln-rl" aria-hidden="true"></span>' +
    '<span class="ln-txt"><span class="ln-tr-t">' +
    linEsc(s.rotulo) +
    '</span> <span class="ln-tr-q">· ' +
    (de === ate ? de : de + ' a ' + ate) +
    '</span>' +
    (resumo ? '<span class="ln-tr-s">' + resumo + '</span>' : '') +
    '</span>' +
    botao +
    '</li>'
  );
}

function _linFim(d, m) {
  var passado = m.quando === 'passado';
  return (
    '<li class="ln-fim">' +
    _linDataHtml(m.fim, m) +
    '<span class="ln-rl fim" aria-hidden="true"><span class="ln-st fim"></span></span>' +
    '<span class="ln-txt"><span class="ln-nm">Fim do mês</span><span class="ln-sb">' +
    (passado ? 'sobrou ' : 'sobra prevista ') +
    '<b class="valor-mascarado' +
    (d.sobra < 0 ? ' neg' : '') +
    '">' +
    linEsc(linMoeda(d.sobra)) +
    '</b></span></span><span></span></li>'
  );
}

// ---- Avisos: placas com o botão que resolve ----

function _linAvisoTexto(ins) {
  var v = linMoedaRedonda;
  if (ins.tipo === 'anomalia') {
    var nome = linRotuloCategoria(ins.categoriaDespesa);
    return {
      nome: nome + ' ' + String(ins.fator).replace('.', ',') + '× o normal',
      sub: v(ins.valor) + ' neste mês; o normal é ' + v(ins.referencia),
      botoes: [{ t: 'Ver o que fazer', f: 'linAvisoAbrir', c: 'o' }],
    };
  }
  if (ins.tipo === 'recorrente_oculto') {
    return {
      nome: '“' + ins.rotulo + '” parece conta fixa',
      sub: ins.mesesSeguidos + ' meses seguidos, uns ' + v(ins.valor) + ' por mês',
      botoes: [
        { t: 'Virar conta fixa', f: 'linAvisoFixa', c: 'o' },
        { t: 'Não é', f: 'linAvisoDispensar', c: 'n' },
      ],
    };
  }
  if (ins.tipo === 'reajuste') {
    var subiu = ins.delta > 0;
    return {
      nome: '“' + ins.rotulo + '” ' + (subiu ? 'subiu de preço' : 'ficou mais barata'),
      sub:
        'de ' +
        linMoeda(ins.anterior) +
        ' para ' +
        linMoeda(ins.valor) +
        ': ' +
        v(Math.abs(ins.impactoAnual)) +
        (subiu ? ' a mais' : ' a menos') +
        ' em 12 meses',
      botoes: [
        { t: 'Ver os lançamentos', f: 'linAvisoVerDescricao', c: 'o' },
        { t: 'Ok, entendi', f: 'linAvisoDispensar', c: 'n' },
      ],
    };
  }
  if (ins.tipo === 'duplicada') {
    return {
      nome: '“' + ins.rotulo + '” cobrada ' + ins.ocorrencias + ' vezes',
      sub: linMoeda(ins.valorUnitario) + ' cada · antes vinha uma vez só',
      botoes: [
        { t: 'Conferir as ' + ins.ocorrencias, f: 'linAvisoVerDescricao', c: 'o' },
        { t: 'Está certo', f: 'linAvisoDispensar', c: 'n' },
      ],
    };
  }
  var ap = typeof insightsUiApresentar === 'function' ? insightsUiApresentar(ins) : null;
  return {
    nome: ap ? ap.titulo : 'Aviso',
    sub: ap && ap.valor ? ap.valor + ' ' + (ap.valorSub || '') : '',
    botoes: [
      { t: 'Ver detalhes', f: 'linAvisoDetalhes', c: 'o' },
      { t: 'Ok', f: 'linAvisoDispensar', c: 'n' },
    ],
  };
}

// Um aviso por vez na linha: três placas seguidas empurravam a semana para
// fora da tela. Os outros ficam atrás de "Mais N avisos".
function _linPlacas() {
  var todos = linInsights();
  var visiveis = _lin.avisosTodos ? todos : todos.slice(0, 1);
  var resto = todos.length - visiveis.length;
  var mais =
    resto > 0
      ? '<li class="ln-placa-mais"><span></span><span class="ln-rl" aria-hidden="true"></span>' +
        '<button type="button" class="ln-lk" onclick="linAvisosTodos()">Mais ' +
        resto +
        (resto === 1 ? ' aviso' : ' avisos') +
        ' <i class="ph ph-caret-down" aria-hidden="true"></i></button></li>'
      : '';
  return (
    visiveis
      .map(function (ins) {
        var a = _linAvisoTexto(ins);
        var id = linEsc(String(ins.id));
        return (
          '<li class="ln-placa"><span></span><span class="ln-rl" aria-hidden="true"><span class="ln-losango"></span></span>' +
          '<span class="ln-txt"><span class="ln-nm">' +
          linEsc(a.nome) +
          '</span><span class="ln-sb">' +
          linEsc(a.sub) +
          '</span><span class="ln-placa-bts">' +
          a.botoes
            .map(function (b) {
              return (
                '<button type="button" class="ln-bt ' +
                b.c +
                '" onclick="' +
                b.f +
                "('" +
                id +
                '\')">' +
                linEsc(b.t) +
                '</button>'
              );
            })
            .join('') +
          '</span></span></li>'
        );
      })
      .join('') + mais
  );
}

function linAvisosTodos() {
  _lin.avisosTodos = true;
  linPintar();
}

function linLinhaHtml(d) {
  var m = _lin.modelo;
  var nFeitas = m.feitas.length;
  var passou = nFeitas
    ? '<button type="button" class="ln-passou" onclick="linIrPara(\'extrato\')"><span></span><span class="ln-rl pontilhado" aria-hidden="true"></span>' +
      '<span class="ln-passou-txt">' +
      (m.quando === 'passado' ? 'Lançado no mês: ' : 'Já passou: ') +
      nFeitas +
      (nFeitas === 1 ? ' lançamento' : ' lançamentos') +
      '</span><span class="ln-lk">Ver</span></button>'
    : '';
  var partes = [];
  m.atrasadas.forEach(function (e) {
    partes.push(_linEstacao(e, m, { atraso: true }));
  });
  if (m.quando === 'agora') {
    partes.push(_linAqui(d, m));
    partes.push(_linFantasma());
  }
  partes.push(_linPlacas());
  m.semanas.forEach(function (s, i) {
    partes.push(_linTrecho(s, i));
    s.estacoes.forEach(function (e) {
      partes.push(_linEstacao(e, m));
    });
  });
  var mesNome = LIN_MESES[d.mes];
  if (m.quando !== 'agora' && !nFeitas && !m.atrasadas.length && !m.semanas.length)
    partes.push(
      '<li class="ln-vazio"><span></span><span class="ln-rl" aria-hidden="true"></span><span class="ln-txt">' +
        '<span class="ln-nm">Nada lançado em ' +
        mesNome +
        '</span><span class="ln-sb">Escreva aí embaixo o primeiro gasto ou entrada, ou toque no +.</span></span><span></span></li>'
    );
  partes.push(_linFim(d, m));
  return (
    '<section class="ln" aria-label="' +
    linEsc(mesNome.charAt(0).toUpperCase() + mesNome.slice(1)) +
    ', dia a dia">' +
    passou +
    '<ol class="ln-lista">' +
    partes.join('') +
    '</ol></section>' +
    _linCartaoFecha(d, m)
  );
}

// ---- Como o mês deve fechar: o cartão no fim da linha ----

function _linSonhosAtivos() {
  return (typeof sonhos !== 'undefined' && Array.isArray(sonhos) ? sonhos : []).filter(
    function (s) {
      return s && (Number(s.valorAtual) || 0) < (Number(s.valorTotal) || 0);
    }
  );
}

function _linSonhoPede(s) {
  if (typeof calcSonhoMensal !== 'function') return 0;
  var meses = Number(s.mesesRestantes);
  if (!(meses > 0)) return 0;
  return calcSonhoMensal(Number(s.valorTotal) || 0, Number(s.valorAtual) || 0, meses);
}

function linDadosFechamento(mes, ano) {
  var atual = typeof calcularResultadoMes === 'function' ? calcularResultadoMes(mes, ano) : 0;
  var primeiro =
    typeof obterPrimeiroMesComLancamento === 'function' ? obterPrimeiroMesComLancamento() : null;
  var serie = [];
  for (var k = 6; k >= 1; k--) {
    var dt = new Date(ano, mes - k, 1);
    var comp = dt.getFullYear() * 12 + dt.getMonth();
    if (primeiro == null || comp < primeiro) continue;
    serie.push({
      mes: dt.getMonth(),
      ano: dt.getFullYear(),
      valor:
        typeof calcularResultadoMes === 'function'
          ? calcularResultadoMes(dt.getMonth(), dt.getFullYear())
          : 0,
    });
  }
  var ativos = _linSonhosAtivos();
  var pede = 0;
  var fora = 0;
  ativos.forEach(function (s) {
    var p = _linSonhoPede(s);
    pede += p;
    if (!s.planoVinculado) fora += p;
  });
  var f = linFechamento({
    atual: atual,
    anteriores: serie.map(function (x) {
      return x.valor;
    }),
    sonhosPedem: pede,
    sonhosForaDoPlano: fora,
  });
  f.atual = atual;
  f.serie = serie;
  f.sonhos = ativos;
  return f;
}

function _linCartaoFecha(d, m) {
  var f = linDadosFechamento(d.mes, d.ano);
  var mesNome = LIN_MESES[d.mes];
  var tit =
    m.quando === 'passado' ? 'Como ' + mesNome + ' fechou' : 'Como ' + mesNome + ' deve fechar';
  var frases = [];
  if (f.frase === 'menos' || f.frase === 'mais')
    frases.push(
      'Sobra ' +
        linMoedaRedonda(Math.abs(f.dif)) +
        (f.frase === 'menos' ? ' menos' : ' mais') +
        ' que a sua média.'
    );
  else if (f.frase === 'perto') frases.push('Sobra perto da sua média.');
  if (f.sonhos.length && f.sonhosPedem > 0)
    frases.push(
      (f.sonhos.length === 1 ? 'Seu sonho pede ' : 'Seus ' + f.sonhos.length + ' sonhos pedem ') +
        linMoedaRedonda(f.sonhosPedem) +
        ' por mês.'
    );
  if (!frases.length) frases.push('A sobra, mês a mês, e o que fazer com ela.');
  return (
    '<button type="button" class="mi-card ln-fecha-card" onclick="linIrPara(\'fecha\')">' +
    '<span class="ln-fecha-tit">' +
    linEsc(tit) +
    '<i class="ph ph-caret-right" aria-hidden="true"></i></span>' +
    '<span class="ln-fecha-txt valor-mascarado">' +
    linEsc(frases.join(' ')) +
    '</span></button>'
  );
}

// ════════════════════════════════════════════════════════════
// 8. RENDER (chamado por mobRenderInicio)
// ════════════════════════════════════════════════════════════

/**
 * Desenha o cartão do topo em `topo` e a linha em `corpo`. `d` é o mesmo
 * objeto que atualizarTelaControle manda ao celular, com `sobra` já calculada.
 */
function linRenderInicio(d, topo, corpo) {
  if (!d || !topo || !corpo) return false;
  _lin.d = d;
  _lin.modelo = linMontar(linTransacoes(), {
    mes: d.mes,
    ano: d.ano,
    hojeYmd: linHojeYmd(),
    cartoes: linCartoesAtivos(),
    limiteAtraso:
      typeof VENC_ATRASO_MAX_DIAS !== 'undefined'
        ? linSomarDias(linHojeYmd(), -VENC_ATRASO_MAX_DIAS)
        : '',
    fechamentos: linFechamentosDosCartoes(linTransacoes()),
  });
  // Um teste do "posso gastar" vale para o mês em que foi feito.
  if (_lin.posso && (_lin.posso.mes !== d.mes || _lin.posso.ano !== d.ano)) _lin.posso = null;
  var digitado = document.getElementById('linPossoValor');
  var guardado = digitado ? digitado.value : '';
  topo.innerHTML = linHeroHtml(d);
  if (guardado && _lin.posso) {
    var campo = document.getElementById('linPossoValor');
    if (campo) campo.value = guardado;
    _linPossoPintar();
  }
  corpo.innerHTML = linLinhaHtml(d);
  var fecha = document.getElementById('mobFecha');
  if (fecha) fecha.innerHTML = linFechaHtml(d);
  return true;
}

/** Repinta só a linha (avisos mudaram, posso gastar mudou). */
function linPintar() {
  var corpo = document.getElementById('mobComposicao');
  if (!corpo || !_lin.d || !_lin.modelo) return;
  corpo.innerHTML = linLinhaHtml(_lin.d);
}

// ════════════════════════════════════════════════════════════
// 9. NAVEGAÇÃO ENTRE AS PÁGINAS DO INÍCIO
// ════════════════════════════════════════════════════════════

/** Abre uma página do Início ('extrato', 'projecao', 'gastos', 'fecha'). */
function linIrPara(vista) {
  if (typeof mobSegControle !== 'function') return;
  if (vista === 'fecha' && _lin.d) {
    var fecha = document.getElementById('mobFecha');
    if (fecha) fecha.innerHTML = linFechaHtml(_lin.d);
  }
  mobSegControle(vista);
  var rol = document.querySelector('.main-content');
  if (rol) rol.scrollTop = 0;
}

function linOndeAplicar() {
  if (typeof mobIrPara === 'function') mobIrPara('carteira');
}

function linAbrirFatura(cartaoId, vencYmd) {
  if (typeof abrirFaturas === 'function') abrirFaturas(cartaoId, vencYmd || undefined);
}

function linConferir(contaId) {
  if (typeof conferirAbrir === 'function') conferirAbrir(contaId);
}

// ════════════════════════════════════════════════════════════
// 10. PAGAR A SEMANA
// ════════════════════════════════════════════════════════════

function linPagarSemana(i) {
  var m = _lin.modelo;
  var s = m && m.semanas[i];
  if (!s || !s.pagaveis.length || typeof mobFolhaAbrir !== 'function') return;
  _lin.semana = s.pagaveis.reduce(function (a, e) {
    return a.concat(e.idsAPagar);
  }, []);
  var n = s.pagaveis.length;
  // Contas sem banco (e fatura de cartão sem conta pagadora) saem da conta
  // padrão da baixa. Antes caíam em "A reconciliar" e o saldo do banco não mudava.
  var principalSemana = linContaPrincipalDaBaixa();
  var semConta = principalSemana
    ? linTransacoes().some(function (t) {
        return (
          t &&
          _lin.semana.indexOf(t.id) > -1 &&
          typeof baixaPrecisaDeConta === 'function' &&
          baixaPrecisaDeConta(t)
        );
      })
    : false;
  var lista = s.pagaveis
    .map(function (e) {
      return (
        '<li><span>' +
        linEsc(e.nome) +
        '<small>vence ' +
        linEsc(linDdMm(e.ymd)) +
        '</small></span><b class="valor-mascarado">' +
        linEsc(linMoeda(e.aPagar)) +
        '</b></li>'
      );
    })
    .join('');
  mobFolhaAbrir(
    '<div class="mf-cab"><p class="mf-sobre">' +
      linEsc(s.rotulo) +
      '</p><h3 class="mf-tit">Pagar as ' +
      n +
      ' de uma vez</h3><p class="mf-txt">Ficam pagas com a data de hoje, cada uma saindo da conta dela' +
      (semConta ? ' (as que não têm conta saem de ' + linEsc(principalSemana.nome) + ')' : '') +
      '. Pagou outro valor? Pague essa pelo botão dela.</p></div>' +
      '<ul class="ln-folha-lista">' +
      lista +
      '</ul><div class="ln-folha-total"><span>Total</span><b class="valor-mascarado">' +
      linEsc(linMoeda(s.totalPagar)) +
      '</b></div>' +
      '<button type="button" class="mf-btn1" onclick="linConfirmarPagarSemana()">Pagar as ' +
      n +
      ' agora</button>' +
      '<button type="button" class="mf-btn2" onclick="mobFolhaFechar()">Cancelar</button>',
    'Pagar as contas da semana'
  );
}

// A mesma conta que a folha de pagar já traz escolhida (contaPadraoDaBaixa).
function linContaPrincipalDaBaixa() {
  if (typeof contaPadraoDaBaixa === 'function') return contaPadraoDaBaixa();
  return typeof telegramContaPrincipal === 'function' ? telegramContaPrincipal() : null;
}

function linConfirmarPagarSemana() {
  var ids = _lin.semana || [];
  var principal = linContaPrincipalDaBaixa();
  _lin.semana = null;
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  if (!ids.length || typeof marcarTransacaoPaga !== 'function') return;
  var lista = linTransacoes();
  var pagas = [];
  ids.forEach(function (id) {
    var t = lista.find(function (x) {
      return x && x.id === id;
    });
    if (!t || t.pago) return;
    var precisa =
      !!principal && typeof baixaPrecisaDeConta === 'function' && baixaPrecisaDeConta(t);
    marcarTransacaoPaga(t);
    if (precisa) t.contaId = principal.id;
    pagas.push(t);
  });
  // Os efeitos (aporte do sonho, posição do compromisso) depois de todas
  // marcadas — a mesma ordem do "Já paguei" do Telegram.
  pagas.forEach(function (t) {
    if (typeof efeitosDoPagamento === 'function') efeitosDoPagamento(t);
  });
  if (!pagas.length) return;
  if (typeof salvarTransacoes === 'function') salvarTransacoes();
  _linDepoisDeMexer();
  var total = pagas.reduce(function (a, t) {
    return a + (Number(t.valor) || 0);
  }, 0);
  var msg =
    (pagas.length === 1 ? '1 conta paga' : pagas.length + ' contas pagas') +
    ' · ' +
    linMoeda(total);
  if (typeof mostrarToastDesfazer === 'function') {
    mostrarToastDesfazer(msg, function () {
      var volta = 0;
      pagas.forEach(function (t) {
        if (typeof desfazerBaixaTransacao === 'function' && desfazerBaixaTransacao(t)) volta++;
      });
      if (!volta) return;
      if (typeof salvarTransacoes === 'function') salvarTransacoes({ flush: true });
      _linDepoisDeMexer();
      if (typeof mostrarToast === 'function')
        mostrarToast(
          volta === pagas.length
            ? 'Pagamento desfeito: voltaram para "a pagar".'
            : volta +
                ' de ' +
                pagas.length +
                ' voltaram para "a pagar". As outras geraram aporte: desfaça pela aba delas.',
          volta === pagas.length ? 'sucesso' : 'aviso'
        );
    });
  } else if (typeof mostrarToast === 'function') mostrarToast(msg, 'sucesso');
}

function _linDepoisDeMexer() {
  if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
  if (typeof renderizarSonhos === 'function') {
    try {
      renderizarSonhos();
    } catch (e) {}
  }
  if (typeof faturasAtualizarSeAberta === 'function') faturasAtualizarSeAberta();
}

// ════════════════════════════════════════════════════════════
// 11. POSSO GASTAR?
// ════════════════════════════════════════════════════════════

/** O cartão que empurra a compra para o mês seguinte, se houver. */
function _linCartaoQueEmpurra(mes, ano) {
  if (typeof cartaoFaturasCandidatas !== 'function') return null;
  var hoje = new Date();
  var fimMes = linYmd(new Date(ano, mes + 1, 0));
  var cs = linCartoesAtivos();
  for (var i = 0; i < cs.length; i++) {
    var c = cs[i];
    var cand = cartaoFaturasCandidatas(hoje, c.diaFechamento, c.diaVencimento);
    if (!cand || !cand.aberta || !cand.aberta.vencimento) continue;
    var venc = linYmd(cand.aberta.vencimento);
    if (venc > fimMes) return { id: c.id, nome: c.nome, vencYmd: venc };
  }
  return null;
}

function linPossoVer(ev) {
  if (ev && ev.preventDefault) ev.preventDefault();
  var d = _lin.d;
  var campo = document.getElementById('linPossoValor');
  if (!d || !campo) return;
  var v = typeof parseBRL === 'function' ? parseBRL(campo.value) : parseFloat(campo.value);
  if (!(v > 0)) {
    _lin.posso = null;
    var res = document.getElementById('linPossoRes');
    if (res)
      res.innerHTML = '<p class="ln-posso-dica">Digite quanto quer gastar, por exemplo 300.</p>';
    linPintar();
    return;
  }
  var cartao = _linCartaoQueEmpurra(d.mes, d.ano);
  var vencMes = cartao ? linData(cartao.vencYmd).getMonth() : null;
  var r = linPossoGastar(v, {
    sobra: d.sobra,
    mesNome: LIN_MESES[d.mes],
    cartao: cartao,
    mesVencNome: vencMes != null ? LIN_MESES[vencMes] : '',
  });
  r.mes = d.mes;
  r.ano = d.ano;
  _lin.posso = r;
  _linPossoPintar();
  linPintar();
  if (campo.blur) campo.blur();
}

function _linPossoPintar() {
  var r = _lin.posso;
  var res = document.getElementById('linPossoRes');
  if (!res || !r) return;
  var opcoes = r.opcoes
    .map(function (o, i) {
      return (
        '<button type="button" class="ln-opcao" onclick="linPossoLancar(' +
        i +
        ')"><span class="ln-opcao-txt"><b>' +
        linEsc(o.titulo) +
        '</b><small>' +
        linEsc(o.sub) +
        '</small></span><span class="ln-bt o">Lançar</span></button>'
      );
    })
    .join('');
  res.innerHTML =
    '<p class="ln-posso-tit ' +
    (r.cabe ? 'ok' : 'neg') +
    '">' +
    linEsc(r.titulo) +
    '</p><p class="ln-posso-txt">O dia ' +
    linData(_lin.modelo.fim).getDate() +
    ' iria de <b class="valor-mascarado">' +
    linEsc(linMoeda(r.sobra)) +
    '</b> para <b class="valor-mascarado' +
    (r.nova < 0 ? ' neg' : '') +
    '">' +
    linEsc(linMoeda(r.nova)) +
    '</b>.</p>' +
    (opcoes ? '<div class="ln-opcoes">' + opcoes + '</div>' : '') +
    '<div class="ln-posso-fim">' +
    '<button type="button" class="mi-link" onclick="linPossoLancar(-1)">' +
    (r.cabe ? 'Lançar ' : 'Lançar mesmo assim ') +
    linEsc(linMoeda(r.valor)) +
    '</button><button type="button" class="mi-link ln-neutro" onclick="linPossoLimpar()">Não lançar</button></div>';
}

function linPossoLimpar() {
  _lin.posso = null;
  var campo = document.getElementById('linPossoValor');
  if (campo) campo.value = '';
  var res = document.getElementById('linPossoRes');
  if (res) res.innerHTML = '';
  linPintar();
}

/** i: índice da opção; -1 = o valor digitado, como saída. */
function linPossoLancar(i) {
  var r = _lin.posso;
  if (!r) return;
  var o = i >= 0 ? r.opcoes[i] : null;
  var p =
    o && o.acao === 'cartao'
      ? { tipo: 'cartao', valor: o.valor, cartaoId: o.cartaoId }
      : { tipo: 'saida', valor: o ? o.valor : r.valor };
  linPossoLimpar();
  linAbrirFormulario(p);
}

// ════════════════════════════════════════════════════════════
// 12. ABRIR O FORMULÁRIO JÁ PREENCHIDO
// ════════════════════════════════════════════════════════════

/**
 * O formulário completo do app, com o que já se sabe preenchido. É a saída
 * para tudo o que a linha não resolve sozinha (trocar a categoria, a conta,
 * a data) — o salvamento e as validações continuam os de sempre.
 * p: {tipo:'saida'|'entrada'|'cartao'|'fixa', valor, descricao,
 *     categoriaDespesa, cartaoId, parcelas, dataVencimento, conta}
 */
function linAbrirFormulario(p) {
  if (typeof cadastrarEm !== 'function') return;
  cadastrarEm('controle', p.tipo === 'fixa' ? 'saida' : p.tipo);
  setTimeout(function () {
    var el = function (id) {
      return document.getElementById(id);
    };
    var avisar = function (c, ev) {
      if (c) c.dispatchEvent(new Event(ev || 'input', { bubbles: true }));
    };
    if (p.tipo === 'fixa') {
      if (typeof lancUiTipoGasto === 'function') lancUiTipoGasto('despesa_fixa');
      var fixa = el('transacaoFixa');
      if (fixa && !fixa.checked) {
        fixa.checked = true;
        avisar(fixa, 'change');
      }
    }
    if (p.valor > 0) {
      var campo = el('valorTransacao');
      if (campo && typeof setValorBRLInput === 'function') {
        setValorBRLInput(campo, p.valor);
        avisar(campo);
      }
    }
    if (p.descricao) {
      var desc = el('descTransacao');
      if (desc) {
        desc.value = p.descricao;
        avisar(desc);
      }
    }
    if (p.categoriaDespesa && typeof lancUiEscolherCategoria === 'function')
      lancUiEscolherCategoria(p.categoriaDespesa);
    if (p.cartaoId && typeof lancUiEscolherCartao === 'function') lancUiEscolherCartao(p.cartaoId);
    if (p.parcelas > 1 && typeof lancUiEscolherParcelas === 'function')
      lancUiEscolherParcelas(p.parcelas);
    if (p.dataVencimento) {
      var venc = el('dataVencimento');
      if (venc) {
        venc.value = p.dataVencimento;
        avisar(venc, 'change');
      }
    }
    if (p.conta) {
      var banco = el('bancoTransacao');
      if (banco) {
        banco.value = p.conta;
        avisar(banco);
      }
    }
    if (typeof lancUiSincronizar === 'function') lancUiSincronizar();
  }, 280);
}

// ════════════════════════════════════════════════════════════
// 13. ESCREVER O GASTO, COMO NO TELEGRAM
// ════════════════════════════════════════════════════════════

var LIN_DICAS = {
  sem_valor: 'Faltou o valor. Escreva assim: “mercado 52,90”.',
  varios_valores:
    'Achei mais de um número. Deixe só o valor, ou ponha R$ na frente: “uber R$ 23 dia 5”.',
  valor_alto: 'Valor alto demais para lançar por aqui. Use o + da barra.',
  parcelas: 'Parcelas vão de 1 a 48: “tênis 300 3x”.',
  data_invalida: 'Essa data não existe. Use dia/mês: “farmácia 30 12/11”.',
  sem_cartao: 'Você ainda não tem cartão. Cadastre em Configurações › Cartões, ou lance no débito.',
  longo_demais: 'Texto longo demais. Escreva só o que foi e o valor: “ifood 45”.',
};

/** Categorias do usuário no formato que o leitor entende ([{v,label}]). */
function _linCategoriasDoUsuario() {
  if (typeof obterCategoriasDespesaCustom !== 'function') return [];
  return obterCategoriasDespesaCustom().filter(function (c) {
    return c && c.v && c.label && !c.oculta;
  });
}

function linEscrever(ev) {
  if (ev && ev.preventDefault) ev.preventDefault();
  var campo = document.getElementById('linEscreverTxt');
  var dica = document.getElementById('linEscreverDica');
  var texto = campo ? campo.value.trim() : '';
  if (!texto) return;
  var r = linEscreverTexto(texto);
  if (r && r.erro) {
    if (dica) {
      dica.textContent =
        LIN_DICAS[r.erro] || 'Não entendi. Escreva o que foi e o valor: “ifood 45”.';
      dica.hidden = false;
    }
    return;
  }
  if (dica) dica.hidden = true;
}

/**
 * Lê o texto e abre a confirmação. Com `o.direto` (o "Lançar" da busca de
 * Lançamentos, que já mostrou o que entendeu), lança sem a folha quando não
 * há conta nem cartão a escolher — e o aviso traz o "Desfazer".
 * Devolve true se lançou, {erro} se não entendeu, false se abriu a folha.
 */
function linEscreverTexto(texto, o) {
  var P = typeof window !== 'undefined' ? window.AppliqueiParserLancamento : null;
  if (!P || !texto) return { erro: 'vazio' };
  var r = P.interpretar(texto, {
    hoje: new Date(),
    contas: typeof contas !== 'undefined' ? contas : [],
    cartoes: linCartoesAtivos(),
    categorias: _linCategoriasDoUsuario(),
  });
  if (!r.ok && r.motivo !== 'cartao_ambiguo') return { erro: r.motivo };
  var lanc = r.lanc;
  // Sem conta citada: a principal, a mesma regra do bot.
  if (
    lanc.categoria !== 'cartao_credito' &&
    !lanc.contaId &&
    typeof telegramContaPrincipal === 'function'
  ) {
    var principal = telegramContaPrincipal();
    if (principal) lanc.contaId = principal.id;
  }
  _lin.escrito = { texto: texto, lanc: lanc, opcoes: r.opcoes || null };
  if (o && o.direto && r.ok && !_linPrecisaEscolher(lanc) && _linMontarDados().dados) {
    linEscreverLancar();
    return true;
  }
  linEscreverFolha();
  return false;
}

/** Falta escolher o cartão ou a conta (a folha pergunta). */
function _linPrecisaEscolher(l) {
  if (l.categoria === 'cartao_credito')
    return !linCartoesAtivos().some(function (x) {
      return x.id === l.cartaoId;
    });
  var caixa = typeof telegramContasDeCaixa === 'function' ? telegramContasDeCaixa() : [];
  return (
    caixa.length > 0 &&
    !caixa.some(function (x) {
      return x.id === l.contaId;
    })
  );
}

function _linMontarDados() {
  var e = _lin.escrito;
  if (!e || typeof telegramMontarDados !== 'function') return { erro: 'indisponivel' };
  var m = telegramMontarDados({ id: 'ap' + Date.now(), lanc: e.lanc });
  if (m.dados) m.dados.obs = '';
  return m;
}

function _linDataChip(ymd) {
  var hoje = linHojeYmd();
  var d = linData(ymd);
  var rel =
    ymd === hoje
      ? 'hoje'
      : ymd === linSomarDias(hoje, -1)
        ? 'ontem'
        : ymd === linSomarDias(hoje, -2)
          ? 'anteontem'
          : '';
  return (rel ? rel + ', ' : '') + LIN_SEMANA[d.getDay()] + ' ' + linDdMm(ymd);
}

/** O que muda se lançar: a categoria contra a média e a sobra do mês. */
function _linEfeitoHtml(dados, lanc) {
  if (!dados || typeof criarLancamentos !== 'function') return '';
  var primeiro;
  try {
    primeiro = criarLancamentos(Object.assign({}, dados, { idBase: 'previa_' }))[0];
  } catch (e) {
    return '';
  }
  if (!primeiro) return '';
  var mes = primeiro.mes;
  var ano = primeiro.ano;
  var v = Number(primeiro.valor) || 0;
  var entrada = lanc.categoria === 'receita';
  var partes = [];
  if (!entrada && lanc.categoriaDespesa && typeof calcularDespesasPorCategoria === 'function') {
    var total = (calcularDespesasPorCategoria(mes, ano)[lanc.categoriaDespesa] || 0) + v;
    var media =
      typeof mediasCategoria === 'function'
        ? mediasCategoria(lanc.categoriaDespesa, mes, ano).total
        : 0;
    var nome = linRotuloCategoria(lanc.categoriaDespesa);
    var frase = nome + ' vai para <b>' + linEsc(linMoeda(total)) + '</b> em ' + LIN_MESES[mes];
    if (media > 0.005 && total / media >= 1.3)
      frase +=
        ', <strong>' +
        String(Math.round((total / media) * 10) / 10).replace('.', ',') +
        '× a média</strong>';
    else if (media > 0.005) frase += ' (a média é ' + linEsc(linMoedaRedonda(media)) + ')';
    partes.push(frase + '.');
  }
  if (typeof calcularResultadoMes === 'function') {
    var sobra = calcularResultadoMes(mes, ano);
    var nova = entrada ? sobra + v : sobra - v;
    partes.push(
      'A sobra de ' +
        LIN_MESES[mes] +
        (entrada ? ' sobe' : ' cai') +
        ' para <b' +
        (nova < 0 ? ' class="neg"' : '') +
        '>' +
        linEsc(linMoeda(nova)) +
        '</b>.'
    );
  }
  if (lanc.parcelas > 1)
    partes.push(
      'Em ' +
        lanc.parcelas +
        'x de ' +
        linEsc(linMoeda(v)) +
        ', a primeira na fatura de ' +
        linDdMm(primeiro.dataVencimento) +
        '.'
    );
  else if (lanc.fixo) partes.push('Repete todo mês, a partir de ' + LIN_MESES[mes] + '.');
  var alerta =
    !entrada && (/× a média/.test(partes[0] || '') || /class="neg"/.test(partes.join('')));
  return (
    '<p class="ln-efeito valor-mascarado' +
    (alerta ? ' alerta' : '') +
    '">' +
    partes.join(' ') +
    '</p>'
  );
}

function linEscreverFolha() {
  var e = _lin.escrito;
  if (!e || typeof mobFolhaAbrir !== 'function') return;
  var l = e.lanc;
  var entrada = l.categoria === 'receita';
  var cartao = l.categoria === 'cartao_credito';
  var chips = [];
  chips.push(linMoeda(l.valor) + (l.parcelas > 1 ? ' em ' + l.parcelas + 'x' : ''));
  if (entrada) chips.push(l.fixo ? 'Entrada todo mês' : 'Entrada');
  else if (l.categoria === 'despesa_fixa') chips.push('Conta fixa');
  if (!entrada)
    chips.push(l.categoriaDespesa ? linRotuloCategoria(l.categoriaDespesa) : 'Sem categoria');
  chips.push(_linDataChip(l.dataCompra));
  if (l.diaVencimento) chips.push('vence dia ' + l.diaVencimento);
  var escolha = '';
  if (cartao) {
    var c = linCartoesAtivos().find(function (x) {
      return x.id === l.cartaoId;
    });
    if (c) chips.push('Cartão ' + c.nome);
    else if (e.opcoes && e.opcoes.length)
      escolha =
        '<p class="ln-pergunta">Em qual cartão?</p><div class="ln-escolha">' +
        e.opcoes
          .map(function (o) {
            return (
              '<button type="button" class="ln-bt o" onclick="linEscreverCartao(\'' +
              linEsc(String(o.id)) +
              '\')">' +
              linEsc(o.nome) +
              '</button>'
            );
          })
          .join('') +
        '</div>';
  } else {
    var caixa = typeof telegramContasDeCaixa === 'function' ? telegramContasDeCaixa() : [];
    var conta = caixa.find(function (x) {
      return x.id === l.contaId;
    });
    if (conta) chips.push((entrada ? 'entra no ' : '') + conta.nome);
    else if (caixa.length)
      escolha =
        '<p class="ln-pergunta">' +
        (entrada ? 'Em qual conta entrou?' : 'De qual conta saiu?') +
        '</p><div class="ln-escolha">' +
        caixa
          .map(function (x) {
            return (
              '<button type="button" class="ln-bt o" onclick="linEscreverConta(\'' +
              linEsc(String(x.id)) +
              '\')">' +
              linEsc(x.nome) +
              '</button>'
            );
          })
          .join('') +
        '</div>';
  }
  var m = escolha ? { erro: 'escolher' } : _linMontarDados();
  var efeito = m.dados ? _linEfeitoHtml(m.dados, l) : '';
  var podeLancar = !!m.dados;
  mobFolhaAbrir(
    '<div class="mf-cab"><p class="mf-txt">Você escreveu <strong>“' +
      linEsc(e.texto) +
      '”</strong>. Entendi assim:</p></div>' +
      '<div class="ln-chips">' +
      chips
        .map(function (t) {
          return (
            '<button type="button" class="ln-chip" onclick="linEscreverTrocar()">' +
            linEsc(t) +
            '</button>'
          );
        })
        .join('') +
      '<button type="button" class="ln-chip ln-chip-desc" onclick="linEscreverTrocar()">“' +
      linEsc(l.descricao) +
      '”</button></div>' +
      '<p class="ln-nota">Toque num item para trocar no formulário completo.</p>' +
      escolha +
      efeito +
      (podeLancar
        ? '<button type="button" class="mf-btn1" onclick="linEscreverLancar()">Lançar</button>'
        : '') +
      '<button type="button" class="mf-btn2" onclick="mobFolhaFechar()">Cancelar</button>',
    'Confirmar lançamento'
  );
}

function linEscreverCartao(id) {
  var e = _lin.escrito;
  if (!e) return;
  e.lanc.cartaoId = id;
  e.opcoes = null;
  linEscreverFolha();
}

function linEscreverConta(id) {
  var e = _lin.escrito;
  if (!e) return;
  e.lanc.contaId = id;
  linEscreverFolha();
}

function linEscreverTrocar() {
  var e = _lin.escrito;
  if (!e) return;
  var l = e.lanc;
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  var conta = null;
  if (l.contaId && typeof telegramContasDeCaixa === 'function')
    conta = telegramContasDeCaixa().find(function (x) {
      return x.id === l.contaId;
    });
  var tipo =
    l.categoria === 'receita'
      ? 'entrada'
      : l.categoria === 'cartao_credito'
        ? 'cartao'
        : l.categoria === 'despesa_fixa'
          ? 'fixa'
          : 'saida';
  var dados = _linMontarDados().dados;
  linAbrirFormulario({
    tipo: tipo,
    valor: l.valor,
    descricao: l.descricao,
    categoriaDespesa: l.categoriaDespesa,
    cartaoId: l.cartaoId,
    parcelas: l.parcelas,
    dataVencimento: dados && dados.dataVencimento && tipo !== 'cartao' ? dados.dataVencimento : '',
    conta: conta ? conta.nome : '',
  });
  var campo = document.getElementById('linEscreverTxt');
  if (campo) campo.value = '';
}

function linEscreverLancar() {
  var e = _lin.escrito;
  if (!e || typeof criarLancamentos !== 'function') return;
  var m = _linMontarDados();
  if (!m.dados) {
    if (typeof mostrarToast === 'function')
      mostrarToast('Não deu para lançar assim. Toque num item para abrir o formulário.', 'erro');
    return;
  }
  var novos = criarLancamentos(m.dados);
  var lista = linTransacoes();
  novos.forEach(function (t) {
    lista.push(t);
  });
  var ids = novos.map(function (t) {
    return t.id;
  });
  if (typeof salvarTransacoes === 'function') salvarTransacoes();
  _lin.escrito = null;
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  var campo = document.getElementById('linEscreverTxt');
  if (campo) campo.value = '';
  // Veio do "Buscar ou lançar" de Lançamentos: a caixa de lá também esvazia.
  if (typeof _pg !== 'undefined' && _pg.busca && typeof pgBuscaLimpar === 'function')
    pgBuscaLimpar();
  _linDepoisDeMexer();
  if (typeof atualizarDatalistDescricoes === 'function') atualizarDatalistDescricoes();
  var msg = 'Lançado: ' + linEsc(m.dados.descricao) + ' · ' + linEsc(linMoeda(m.dados.valor));
  var desfazer = function () {
    var antes = lista.length;
    for (var i = lista.length - 1; i >= 0; i--) {
      if (lista[i] && ids.indexOf(lista[i].id) > -1) lista.splice(i, 1);
    }
    if (lista.length === antes) return;
    if (typeof salvarTransacoes === 'function') salvarTransacoes({ flush: true });
    _linDepoisDeMexer();
    if (typeof mostrarToast === 'function') mostrarToast('Lançamento desfeito.', 'sucesso');
  };
  if (typeof mostrarToastDesfazer === 'function') mostrarToastDesfazer(msg, desfazer);
  else if (typeof mostrarToast === 'function') mostrarToast(msg, 'sucesso');
}

// ════════════════════════════════════════════════════════════
// 14. AVISOS — o botão que resolve
// ════════════════════════════════════════════════════════════

function _linAviso(id) {
  return linInsights().find(function (i) {
    return String(i.id) === String(id);
  });
}

function linAvisoDispensar(id) {
  if (typeof insightsUiDispensar === 'function') insightsUiDispensar(id);
}

function linAvisoDetalhes(id) {
  var idx = linInsights().findIndex(function (i) {
    return String(i.id) === String(id);
  });
  if (idx > -1 && typeof mobStoryAbrir === 'function') mobStoryAbrir(idx);
}

/** Reajuste e duplicada: os lançamentos com aquela descrição, no extrato. */
function linAvisoVerDescricao(id) {
  var ins = _linAviso(id);
  if (!ins) return;
  linIrPara('extrato');
  if (typeof insightsUiRealcar === 'function') {
    setTimeout(function () {
      insightsUiRealcar(ins.rotulo);
    }, 60);
  }
}

/** Limite sugerido: o normal da categoria, arredondado para cima de 10 em 10. */
function linLimiteSugerido(referencia) {
  var r = Number(referencia) || 0;
  return r > 0 ? Math.ceil(r / 10) * 10 : 0;
}

function _linSerieCategoria(slug, mes, ano, n) {
  var out = [];
  for (var k = n - 1; k >= 0; k--) {
    var dt = new Date(ano, mes - k, 1);
    var por =
      typeof calcularDespesasPorCategoria === 'function'
        ? calcularDespesasPorCategoria(dt.getMonth(), dt.getFullYear())
        : {};
    out.push({ mes: dt.getMonth(), ano: dt.getFullYear(), valor: Number(por[slug]) || 0 });
  }
  return out;
}

/** Barras verticais simples com a linha tracejada da referência. */
function linBarrasHtml(serie, referencia, rotuloRef, cor) {
  var max = Math.max.apply(
    null,
    serie
      .map(function (x) {
        return Math.abs(x.valor);
      })
      .concat([Math.abs(referencia || 0), 1])
  );
  var H = 84;
  var ultimo = serie.length - 1;
  var colunas = serie
    .map(function (x, i) {
      var h = Math.max(3, Math.round((Math.abs(x.valor) / max) * H));
      var destaque = i === ultimo;
      return (
        '<div class="ln-col' +
        (destaque ? ' atual' : '') +
        (x.valor < 0 ? ' neg' : '') +
        '"><span class="ln-col-v valor-mascarado">' +
        (destaque ? linEsc(linMoedaRedonda(x.valor).replace('R$ ', '')) : '&nbsp;') +
        '</span><span class="ln-col-b" style="height:' +
        h +
        'px' +
        (destaque && cor ? ';background:' + cor : '') +
        '"></span><span class="ln-col-m">' +
        LIN_MESES_CURTOS[x.mes] +
        '</span></div>'
      );
    })
    .join('');
  var linha =
    referencia != null && referencia > 0
      ? '<span class="ln-ref" style="bottom:' +
        (18 + Math.round((referencia / max) * H)) +
        'px" aria-hidden="true"></span>'
      : '';
  return (
    '<figure class="ln-barras"><div class="ln-barras-area" style="height:' +
    (H + 36) +
    'px">' +
    colunas +
    linha +
    '</div>' +
    (rotuloRef
      ? '<figcaption><span class="ln-ref-leg" aria-hidden="true"></span>' +
        rotuloRef +
        '</figcaption>'
      : '') +
    '</figure>'
  );
}

function linAvisoAbrir(id) {
  var ins = _linAviso(id);
  if (!ins || ins.tipo !== 'anomalia' || typeof mobFolhaAbrir !== 'function')
    return linAvisoDetalhes(id);
  var d = _lin.d || { mes: new Date().getMonth(), ano: new Date().getFullYear() };
  var slug = ins.categoriaDespesa;
  var nome = linRotuloCategoria(slug);
  var doMes = linTransacoes().filter(function (t) {
    return (
      t &&
      t.mes === d.mes &&
      t.ano === d.ano &&
      (t.categoriaDespesa || '__sem_categoria__') === slug &&
      t.categoria !== 'receita'
    );
  });
  var maior = doMes.reduce(function (a, t) {
    return !a || (Number(t.valor) || 0) > (Number(a.valor) || 0) ? t : a;
  }, null);
  var explica = '';
  if (
    maior &&
    doMes.length > 1 &&
    (Number(ins.valor) || 0) - (Number(maior.valor) || 0) <= (Number(ins.referencia) || 0) * 1.15
  ) {
    var dia = maior.dataVencimento || linYmdDeIso(maior.data);
    explica =
      'O lançamento de <b>' +
      linEsc(linMoedaRedonda(maior.valor)) +
      '</b>' +
      (dia ? ' no dia ' + linData(dia).getDate() : '') +
      ' (“' +
      linEsc(maior.descricao || nome) +
      '”) fez quase tudo. Sem ele, o mês estaria perto do normal.';
  } else {
    explica =
      (doMes.length === 1 ? 'É 1 lançamento' : 'São ' + doMes.length + ' lançamentos') +
      ' neste mês, somando <b>' +
      linEsc(linMoedaRedonda(ins.valor)) +
      '</b>. O normal fica perto de <b>' +
      linEsc(linMoedaRedonda(ins.referencia)) +
      '</b>.';
  }
  var limite = linLimiteSugerido(ins.referencia);
  var atual = typeof obterLimiteCategoria === 'function' ? obterLimiteCategoria(slug) : 0;
  var serie = _linSerieCategoria(slug, d.mes, d.ano, 7);
  var idEsc = linEsc(String(ins.id));
  mobFolhaAbrir(
    '<div class="mf-cab"><h3 class="mf-tit">' +
      linEsc(nome) +
      ': ' +
      String(ins.fator).replace('.', ',') +
      '× o normal</h3><p class="mf-txt">' +
      explica +
      '</p></div>' +
      linBarrasHtml(
        serie,
        ins.referencia,
        'o normal: ' + linEsc(linMoedaRedonda(ins.referencia)),
        '#b45309'
      ) +
      (limite > 0 && slug !== '__sem_categoria__'
        ? '<button type="button" class="mf-btn1" onclick="linAvisoLimite(\'' +
          idEsc +
          "'," +
          limite +
          ')">' +
          (atual > 0
            ? 'Trocar o limite de ' + linEsc(linMoedaRedonda(atual)) + ' por '
            : 'Pôr limite de ') +
          linEsc(linMoedaRedonda(limite)) +
          ' por mês</button>'
        : '') +
      '<button type="button" class="mf-btn2" onclick="mobFolhaFechar();linAvisoDispensar(\'' +
      idEsc +
      '\')">Foi exceção, não avisar este mês</button>' +
      '<button type="button" class="mi-link ln-centro" onclick="linAvisoVerCategoria(\'' +
      idEsc +
      '\')">Ver ' +
      (doMes.length === 1 ? 'o lançamento' : 'os ' + doMes.length + ' lançamentos') +
      '</button>',
    nome + ' acima do normal'
  );
}

function linAvisoLimite(id, valor) {
  var ins = _linAviso(id);
  if (!ins || typeof definirLimiteCategoria !== 'function') return;
  definirLimiteCategoria(ins.categoriaDespesa, valor);
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
  linAvisoDispensar(id);
  if (typeof mostrarToast === 'function')
    mostrarToast(
      'Limite de ' +
        linEsc(linRotuloCategoria(ins.categoriaDespesa)) +
        ': ' +
        linEsc(linMoedaRedonda(valor)) +
        ' por mês. Ele aparece em “Para onde foi”.',
      'sucesso'
    );
}

function linAvisoVerCategoria(id) {
  var ins = _linAviso(id);
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  if (!ins) return;
  linIrPara('extrato');
  if (typeof filtrarExtratoPorCategoria === 'function' && ins.categoriaDespesa)
    filtrarExtratoPorCategoria(ins.categoriaDespesa);
}

/**
 * "Virar conta fixa": o formulário já como conta fixa, com o valor típico,
 * a descrição e a categoria, a partir do mês seguinte (o deste mês já está
 * lançado). Salvar é com a pessoa; o aviso sai porque ela decidiu.
 */
function linAvisoFixa(id) {
  var ins = _linAviso(id);
  if (!ins) return;
  var M = typeof window !== 'undefined' ? window.AppliqueiInsights : null;
  var chave = M && M.normalizarDescricao ? M.normalizarDescricao(ins.rotulo) : null;
  var ultimo = linTransacoes()
    .filter(function (t) {
      return t && chave && M.normalizarDescricao(t.descricao || '') === chave;
    })
    .sort(function (a, b) {
      return a.ano * 12 + a.mes - (b.ano * 12 + b.mes);
    })
    .pop();
  var dia = ultimo
    ? linData(ultimo.dataVencimento || linYmdDeIso(ultimo.data) || linHojeYmd()).getDate()
    : 10;
  var base = ultimo ? new Date(ultimo.ano, ultimo.mes + 1, 1) : new Date();
  var ultimoDia = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  var venc = linYmd(new Date(base.getFullYear(), base.getMonth(), Math.min(dia, ultimoDia)));
  linAvisoDispensar(id);
  linAbrirFormulario({
    tipo: 'fixa',
    valor: Math.round((Number(ins.valor) || 0) * 100) / 100,
    descricao: ins.rotulo,
    categoriaDespesa: ultimo ? ultimo.categoriaDespesa : null,
    dataVencimento: venc,
  });
  if (typeof mostrarToast === 'function')
    mostrarToast(
      'Confira e salve: a partir de ' + LIN_MESES[base.getMonth()] + ' ela entra sozinha todo mês.',
      'info',
      5000
    );
}

// ════════════════════════════════════════════════════════════
// 15. COMO O MÊS DEVE FECHAR — a página
// ════════════════════════════════════════════════════════════

/** As categorias que mais mudaram contra a média dos 3 meses anteriores. */
function _linDeltasCategoria(mes, ano) {
  if (typeof calcularDespesasPorCategoria !== 'function' || typeof mediasCategoria !== 'function')
    return [];
  var atual = calcularDespesasPorCategoria(mes, ano);
  var slugs = {};
  Object.keys(atual).forEach(function (s) {
    slugs[s] = 1;
  });
  for (var k = 1; k <= 3; k++) {
    var dt = new Date(ano, mes - k, 1);
    Object.keys(calcularDespesasPorCategoria(dt.getMonth(), dt.getFullYear())).forEach(
      function (s) {
        slugs[s] = 1;
      }
    );
  }
  return Object.keys(slugs)
    .map(function (s) {
      var media = mediasCategoria(s, mes, ano).total;
      return {
        slug: s,
        atual: Number(atual[s]) || 0,
        media: media,
        delta: (Number(atual[s]) || 0) - media,
      };
    })
    .filter(function (x) {
      return x.media > 0.005 && Math.abs(x.delta) >= 20;
    })
    .sort(function (a, b) {
      return Math.abs(b.delta) - Math.abs(a.delta);
    })
    .slice(0, 4);
}

function linFechaHtml(d) {
  if (!d) return '';
  var m = _lin.modelo || { quando: 'agora', fim: linYmd(new Date(d.ano, d.mes + 1, 0)) };
  var mesNome = LIN_MESES[d.mes];
  var f = linDadosFechamento(d.mes, d.ano);
  var passado = m.quando === 'passado';
  var serie = f.serie.concat([{ mes: d.mes, ano: d.ano, valor: f.atual }]);

  var sub = passado
    ? 'Com o que foi lançado no mês.'
    : 'Com o que já está lançado até o dia ' + linData(m.fim).getDate() + '.';

  var deltas = _linDeltasCategoria(d.mes, d.ano);
  var linhasDelta = deltas
    .map(function (x) {
      var sobe = x.delta > 0;
      return (
        '<button type="button" class="ln-delta" onclick="linVerCategoria(\'' +
        linEsc(x.slug) +
        '\')"><span>' +
        linEsc(linRotuloCategoria(x.slug)) +
        '</span><b class="valor-mascarado ' +
        (sobe ? 'neg' : 'ok') +
        '">' +
        (sobe ? '+' : '−') +
        linEsc(linMoedaRedonda(Math.abs(x.delta)).replace('−', '')) +
        '</b><i class="ph ph-caret-right" aria-hidden="true"></i></button>'
      );
    })
    .join('');

  var mediaTxt =
    f.media != null
      ? 'média de ' +
        LIN_MESES_CURTOS[f.serie[0].mes] +
        ' a ' +
        LIN_MESES_CURTOS[f.serie[f.serie.length - 1].mes] +
        ': ' +
        linEsc(linMoedaRedonda(f.media))
      : '';

  var secSobra =
    '<section class="mi-card ln-sec" aria-labelledby="linFechaSobra"><h2 id="linFechaSobra" class="ln-sec-tit valor-mascarado">' +
    linEsc(linFechamentoTitulo(f, f.atual)) +
    '</h2>' +
    (serie.length > 1
      ? linBarrasHtml(serie, f.media, mediaTxt, f.atual < 0 ? '#dc2626' : null)
      : '<p class="ln-sec-txt">Primeiro mês com lançamentos: a comparação aparece a partir do mês que vem.</p>') +
    (linhasDelta
      ? '<div class="ln-deltas">' +
        linhasDelta +
        '</div><p class="ln-nota">Cada categoria contra a média dos 3 meses anteriores.</p>'
      : '') +
    _linCarregadoHtml(d) +
    '</section>';

  var secSonhos = '';
  if (f.sonhos.length) {
    var itens = f.sonhos
      .map(function (s) {
        var pct = Math.max(
          0,
          Math.min(
            100,
            Math.round(((Number(s.valorAtual) || 0) / (Number(s.valorTotal) || 1)) * 100)
          )
        );
        var pede = _linSonhoPede(s);
        return (
          '<div class="ln-sonho"><div class="ln-sonho-topo"><span>' +
          linEsc(s.nome || s.titulo || 'Sonho') +
          '</span><span class="valor-mascarado">' +
          linEsc(linMoedaRedonda(s.valorAtual)) +
          ' / ' +
          linEsc(linMoedaRedonda(s.valorTotal).replace('R$ ', '')) +
          '</span></div><div class="ln-sonho-barra"><div style="width:' +
          pct +
          '%"></div></div><span class="ln-sonho-sub">' +
          (pede > 0
            ? (s.planoVinculado ? 'já entra no mês como parcela de ' : 'pede ') +
              '<b class="valor-mascarado">' +
              linEsc(linMoedaRedonda(pede)) +
              '</b> por mês para chegar no prazo'
            : 'sem prazo definido') +
          '</span></div>'
        );
      })
      .join('');
    var compara = '';
    if (f.sonhosForaDoPlano > 0 && f.media != null) {
      var folga = f.media - f.sonhosForaDoPlano;
      compara =
        'A sua sobra média é de <b>' +
        linEsc(linMoedaRedonda(f.media)) +
        '</b>' +
        (folga >= 0
          ? ': cobre, e ainda ficam ' + linEsc(linMoedaRedonda(folga)) + ' por mês.'
          : ': faltam ' +
            linEsc(linMoedaRedonda(Math.abs(folga))) +
            ' por mês para todos no prazo.');
    }
    secSonhos =
      '<section class="mi-card ln-sec" aria-labelledby="linFechaSonhos"><h2 id="linFechaSonhos" class="ln-sec-tit valor-mascarado">' +
      (f.sonhos.length === 1 ? 'Seu sonho pede ' : 'Seus ' + f.sonhos.length + ' sonhos pedem ') +
      linEsc(linMoedaRedonda(f.sonhosPedem)) +
      ' por mês</h2>' +
      (compara ? '<p class="ln-sec-txt valor-mascarado">' + compara + '</p>' : '') +
      itens +
      '<button type="button" class="ln-bt o ln-largo" onclick="mobIrPara(\'meus_sonhos\')">Rever os prazos</button></section>';
  }

  var secFazer = '';
  if (!passado && f.atual > 0.5) {
    var alvo = f.sonhos.slice().sort(function (a, b) {
      return (Number(a.mesesRestantes) || 999) - (Number(b.mesesRestantes) || 999);
    })[0];
    secFazer =
      '<section class="mi-card ln-sec" aria-labelledby="linFechaFazer"><h2 id="linFechaFazer" class="ln-sec-tit valor-mascarado">No dia ' +
      linData(m.fim).getDate() +
      ', o que fazer com os ' +
      linEsc(linMoeda(f.atual)) +
      '?</h2><div class="ln-fazer">' +
      (alvo
        ? '<button type="button" class="ln-bt o" onclick="linFechaGuardar(\'' +
          linEsc(String(alvo.id)) +
          '\')">Guardar em ' +
          linEsc(alvo.nome || alvo.titulo || 'um sonho') +
          '</button>'
        : '') +
      '<button type="button" class="ln-bt o" onclick="linOndeAplicar()">Aplicar pela Carteira</button>' +
      '<button type="button" class="ln-bt n" onclick="linFechaDeixar()">Deixar na conta</button></div>' +
      '<p class="ln-nota">É uma previsão: só sobra de verdade o que entrar e sair como lançado.</p></section>';
  }

  return (
    '<p class="ln-fecha-sub">' +
    sub +
    '</p>' +
    secSobra +
    secSonhos +
    secFazer +
    '<button type="button" class="mi-link ln-centro" onclick="abrirRelatorioDoMesVisao()">Relatório completo de ' +
    mesNome +
    ' <i class="ph ph-caret-right" aria-hidden="true"></i></button>'
  );
}

/**
 * O que veio do mês anterior e a sobra acumulada, com o "Ajustar" do
 * computador (editarSaldoMesAnterior abre a folha do saldo no celular).
 */
function _linCarregadoHtml(d) {
  if (typeof editarSaldoMesAnterior !== 'function') return '';
  var v = Number(d.carregado) || 0;
  var livre = Number(d.saldoLivre) || 0;
  var ant = LIN_MESES[(d.mes + 11) % 12];
  var txt =
    Math.abs(v) < 0.005 && !d.carregadoManual
      ? 'Nada veio de ' + ant + '. Se havia dinheiro na conta, ajuste aqui.'
      : (d.carregadoManual
          ? 'Com o saldo de ' + ant + ' ajustado'
          : 'Com o que sobrou até ' + ant) +
        ', a sobra acumulada fica em <b class="valor-mascarado' +
        (livre < 0 ? ' neg' : '') +
        '">' +
        linEsc(linMoeda(livre)) +
        '</b>.';
  return (
    '<button type="button" class="mi-carregado ln-carregado" onclick="editarSaldoMesAnterior(' +
    d.mes +
    ',' +
    d.ano +
    ')"><i class="ph ph-arrow-elbow-down-right" aria-hidden="true"></i><span>' +
    txt +
    '</span><span class="mi-link">Ajustar</span></button>'
  );
}

function linVerCategoria(slug) {
  linIrPara('extrato');
  if (typeof filtrarExtratoPorCategoria === 'function') filtrarExtratoPorCategoria(slug);
}

function linFechaGuardar(sonhoId) {
  if (typeof abrirAporteSonho !== 'function') return;
  abrirAporteSonho(sonhoId);
  var d = _lin.d;
  var f = d ? linDadosFechamento(d.mes, d.ano) : null;
  var campo = document.getElementById('aportesonhoValor');
  if (campo && f && f.atual > 0 && typeof setValorBRLInput === 'function')
    setValorBRLInput(campo, Math.floor(f.atual * 100) / 100);
}

function linFechaDeixar() {
  if (typeof mostrarToast === 'function')
    mostrarToast('Combinado: o que sobrar fica na conta e passa para o mês seguinte.', 'sucesso');
  linIrPara('resumo');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    linMontar: linMontar,
    linPossoGastar: linPossoGastar,
    linFechamento: linFechamento,
    linFechamentoTitulo: linFechamentoTitulo,
    linLimiteSugerido: linLimiteSugerido,
    linInicioSemana: linInicioSemana,
    linSemEmoji: linSemEmoji,
  };
}
