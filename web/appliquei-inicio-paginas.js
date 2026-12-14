// ============================================================
// As páginas do Início no celular (dez/2026)
// ============================================================
// O Início virou a linha do mês (appliquei-inicio-linha.js), e de lá se
// abrem três páginas. Antes elas eram as abas antigas com outro título; agora
// cada uma responde UMA pergunta e resolve ali mesmo:
//
//   - Para onde foi o dinheiro: "de cada R$ 100 que entraram", quanto foi
//     para contas fixas, dia a dia, guardar e quanto sobrou; o dia a dia por
//     categoria contra o SEU normal (a média dos últimos meses), com o limite
//     a um toque; onde mais gastou, pelo nome; e o que sai todo mês antes de
//     gastar (assinaturas e contas fixas).
//   - Próximos meses: "vai faltar dinheiro?", contando o dia a dia pelo
//     normal (dá para desligar), quanto sobra em cada mês com o que muda
//     marcado no gráfico, o "Quando dá?" para uma compra, e os sonhos nesse
//     ritmo.
//   - Lançamentos: Entra / Sai / Guarda como filtros, o que está para
//     arrumar (sem categoria, repetido), o previsto numa linha que leva ao
//     Início, e "Buscar ou lançar" na barra de baixo.
//
// No computador nada muda: tudo aqui só desenha dentro dos blocos do celular.
//
// Os números de cada mês são os que o resto do app já soma (calcularResumoMes
// e a DRE de atualizarTelaControle). Daqui só sai a separação entre conta
// fixa e dia a dia — a mesma regra de lancamentoComprometido — e o "normal",
// que é a média dos meses anteriores. As ações passam pelas portas de sempre
// (aplicarLimitesEmLote, definirLimiteCategoria, deletarTransacao,
// criarLancamentos via linEscreverLancar, abrirCadastroSonho).
//
// Classic script: top-level só com var/function, prefixo `pg`.

var PG_ENTRADAS = ['receita', 'dividendo', 'resgate_investimento'];
var PG_DESPESAS = ['despesa_fixa', 'despesa_variavel', 'cartao_credito'];
var PG_APORTES = ['investimento_fixo', 'investimento_variavel'];
var PG_MESES = [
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
var PG_MESES_CURTOS = [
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
// Ícone de cada categoria padrão; as criadas pelo usuário ficam com a etiqueta.
var PG_ICONES = {
  moradia: 'ph-house',
  alimentacao: 'ph-shopping-cart',
  transporte: 'ph-car',
  saude: 'ph-first-aid-kit',
  educacao: 'ph-book-open',
  lazer: 'ph-popcorn',
  cuidados_pessoais: 'ph-sparkle',
  pets: 'ph-paw-print',
  impostos_taxas: 'ph-bank',
  __sem_categoria__: 'ph-question',
};
// As quatro partes do mês, na ordem da barra.
var PG_PARTES = [
  { k: 'fixas', rot: 'Contas fixas', cor: 'var(--cor-texto-secundario)' },
  { k: 'dia', rot: 'Dia a dia', cor: 'var(--cor-cartao)' },
  { k: 'guardou', rot: 'Guardou', cor: 'var(--cor-info)' },
  { k: 'sobrou', rot: 'Sobrou', cor: 'var(--cor-primaria)' },
];
var PG_CHAVE_DIA = 'appliquei_prox_contar_dia';
var PG_CHAVE_REPETIDO = 'appliquei_lanc_nao_repetido';
var PG_CHAVE_ASSIN = 'appliquei_assin_nao_uso';
var PG_CHAVE_CONTA = 'appliquei_lanc_conta_fechada';

var _pg = {
  foi: null,
  foiVer: 'dia',
  foiTodas: false,
  limites: null,
  catSlug: null,
  catLimite: 0,
  prox: null,
  proxSel: -1,
  proxSim: null,
  quando: null,
  lancTipo: 'todos',
  busca: '',
  buscaR: null,
  arrumar: null,
  arrEscolha: {},
};

// ════════════════════════════════════════════════════════════
// 1. FORMATOS (puros)
// ════════════════════════════════════════════════════════════

function pgN(v) {
  return Number(v) || 0;
}

function pgEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pgMoeda(v) {
  var n = pgN(v);
  if (typeof formatarMoeda === 'function') return formatarMoeda(n);
  return 'R$ ' + n.toFixed(2).replace('.', ',');
}

/** "R$ 1.232" (sem centavos) e "−R$ 220" quando negativo. */
function pgRedondo(v) {
  var n = Math.round(pgN(v));
  return (n < 0 ? '−' : '') + 'R$ ' + Math.abs(n).toLocaleString('pt-BR');
}

/** "+R$ 718" / "−R$ 77". */
function pgSinal(v) {
  var n = Math.round(pgN(v));
  return (n < 0 ? '−' : '+') + 'R$ ' + Math.abs(n).toLocaleString('pt-BR');
}

function pgMesAno(mes, ano) {
  return PG_MESES_CURTOS[mes] + '/' + String(ano).slice(-2);
}

/** Índice de mês absoluto (ano*12+mes) → {mes, ano}. */
function pgDoIndice(k) {
  return { mes: ((k % 12) + 12) % 12, ano: Math.floor(k / 12) };
}

function pgNormalizar(s) {
  return String(s || '')
    .replace(/\s*\(\d+\/\d+\)\s*$/, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pgCapitalizar(s) {
  var t = String(s || '').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function pgRotuloCategoria(slug) {
  if (typeof linRotuloCategoria === 'function') return linRotuloCategoria(slug);
  if (!slug || slug === '__sem_categoria__') return 'Sem categoria';
  return pgCapitalizar(slug);
}

function pgCorCategoria(slug) {
  return typeof corCategoriaDespesa === 'function' ? corCategoriaDespesa(slug) : '#9aa7a0';
}

function pgIconeCategoria(slug) {
  return PG_ICONES[slug || '__sem_categoria__'] || 'ph-tag';
}

/** Passo do botão − / + de um limite: de 10 em 10 até R$ 500, depois 50 e 100. */
function pgPasso(valor) {
  var v = pgN(valor);
  return v < 500 ? 10 : v < 2000 ? 50 : 100;
}

/** Arredonda para cima de 10 em 10 (o limite sugerido é o normal assim). */
function pgTeto10(v) {
  var n = pgN(v);
  return n > 0 ? Math.ceil(n / 10) * 10 : 0;
}

// ════════════════════════════════════════════════════════════
// 2. O MÊS EM QUATRO PARTES (puro)
// ════════════════════════════════════════════════════════════

/** Conta fixa ou parcela: o mesmo critério de lancamentoComprometido. */
function pgComprometido(t) {
  if (typeof lancamentoComprometido === 'function') return lancamentoComprometido(t);
  if (!t) return false;
  if (t.categoria === 'despesa_fixa' || t.cartaoFixoMensal) return true;
  if (t.categoria === 'cartao_credito') return /\(\d+\/\d+\)\s*$/.test(String(t.descricao || ''));
  return !!t.groupId;
}

/** Aporte feito direto na corretora: não passou pelo caixa (cfEhAporteExterno). */
function pgAporteExterno(t) {
  if (typeof cfEhAporteExterno === 'function') return cfEhAporteExterno(t);
  return !!t && PG_APORTES.indexOf(t.categoria) > -1 && !!t.origemExterna;
}

/**
 * O mês em quatro partes: o que entrou, as contas fixas (e parcelas), o dia a
 * dia, o que foi guardado (aportes e sonhos) e o que sobrou. A soma bate com
 * calcularResumoMes: fixas + dia = despFixa + despVar + cartão.
 */
function pgBaldes(lista, mes, ano) {
  var b = {
    entrou: 0,
    fixas: 0,
    dia: 0,
    diaCartao: 0,
    guardou: 0,
    n: 0,
    porCat: {},
  };
  (lista || []).forEach(function (t) {
    if (!t || t.mes !== mes || t.ano !== ano) return;
    var v = pgN(t.valor);
    if (PG_ENTRADAS.indexOf(t.categoria) > -1) {
      b.entrou += v;
      return;
    }
    if (PG_DESPESAS.indexOf(t.categoria) > -1) {
      b.n++;
      var slug = t.categoriaDespesa || '__sem_categoria__';
      var c = b.porCat[slug] || (b.porCat[slug] = { fixo: 0, dia: 0 });
      if (pgComprometido(t)) {
        b.fixas += v;
        c.fixo += v;
      } else {
        b.dia += v;
        c.dia += v;
        if (t.categoria === 'cartao_credito') b.diaCartao += v;
      }
      return;
    }
    if (PG_APORTES.indexOf(t.categoria) > -1) {
      if (!pgAporteExterno(t)) b.guardou += v;
      return;
    }
    if (t.categoria === 'sonho') b.guardou += v;
  });
  b.sobrou = b.entrou - b.fixas - b.dia - b.guardou;
  return b;
}

/**
 * O "seu normal": a média dos `n` meses anteriores que tiveram algum gasto
 * (mês vazio não puxa a média para baixo, como em mediasCategoria).
 */
function pgNormal(lista, mes, ano, n) {
  var qtd = n || 6;
  var meses = [];
  var soma = { dia: 0, fixas: 0, entrou: 0, guardou: 0 };
  var porCat = {};
  for (var k = 1; k <= qtd; k++) {
    var dt = new Date(ano, mes - k, 1);
    var b = pgBaldes(lista, dt.getMonth(), dt.getFullYear());
    if (!b.n) continue;
    meses.unshift({ mes: dt.getMonth(), ano: dt.getFullYear() });
    soma.dia += b.dia;
    soma.fixas += b.fixas;
    soma.entrou += b.entrou;
    soma.guardou += b.guardou;
    Object.keys(b.porCat).forEach(function (s) {
      var c = porCat[s] || (porCat[s] = { fixo: 0, dia: 0 });
      c.fixo += b.porCat[s].fixo;
      c.dia += b.porCat[s].dia;
    });
  }
  var q = meses.length;
  var div = function (v) {
    return q ? v / q : 0;
  };
  Object.keys(porCat).forEach(function (s) {
    porCat[s] = { fixo: div(porCat[s].fixo), dia: div(porCat[s].dia) };
  });
  return {
    meses: meses,
    qtd: q,
    dia: div(soma.dia),
    fixas: div(soma.fixas),
    entrou: div(soma.entrou),
    guardou: div(soma.guardou),
    porCat: porCat,
  };
}

/** Partes de 100 que somam 100 (maior resto). Valores ≤ 0 ficam com 0. */
function pgCem(vals) {
  var pos = vals.map(function (v) {
    return Math.max(0, pgN(v));
  });
  var tot = pos.reduce(function (a, v) {
    return a + v;
  }, 0);
  if (tot <= 0) return pos.map(() => 0);
  var brutos = pos.map(function (v) {
    return (v / tot) * 100;
  });
  var inteiros = brutos.map(Math.floor);
  var falta =
    100 -
    inteiros.reduce(function (a, v) {
      return a + v;
    }, 0);
  brutos
    .map(function (v, i) {
      return { i: i, r: v - Math.floor(v) };
    })
    .sort(function (a, b) {
      return b.r - a.r;
    })
    .slice(0, falta)
    .forEach(function (x) {
      inteiros[x.i]++;
    });
  return inteiros;
}

/** Diferença que ainda é "no normal": R$ 20 ou 5% do normal, o que for maior. */
function pgEstado(valor, normal) {
  var n = pgN(normal);
  if (n <= 0.005) return pgN(valor) > 0.005 ? 'novo' : 'normal';
  var d = pgN(valor) - n;
  var tol = Math.max(20, n * 0.05);
  return d > tol ? 'acima' : d < -tol ? 'abaixo' : 'normal';
}

/**
 * Tudo o que "Para onde foi" mostra, para o mês (mes, ano). Puro.
 * @param {Array} lista transações
 * @param {object} o {hojeYmd, limite(slug)→número, n (meses do normal)}
 */
function pgFoiModelo(lista, mes, ano, o) {
  var op = o || {};
  var b = pgBaldes(lista, mes, ano);
  var normal = pgNormal(lista, mes, ano, op.n || 6);
  var limite =
    typeof op.limite === 'function'
      ? op.limite
      : function () {
          return 0;
        };
  var mesStr = ano + '-' + String(mes + 1).padStart(2, '0');
  var hoje = op.hojeYmd || '';
  var quando =
    hoje.slice(0, 7) < mesStr ? 'futuro' : hoje.slice(0, 7) > mesStr ? 'passado' : 'agora';

  var saidas = b.fixas + b.dia + b.guardou;
  var estourou = saidas > b.entrou + 0.005;
  var vals = [b.fixas, b.dia, b.guardou, estourou ? 0 : b.sobrou];
  var cem = pgCem(vals);

  function linhas(qual) {
    var slugs = {};
    Object.keys(b.porCat).forEach(function (s) {
      if (b.porCat[s][qual] > 0.005) slugs[s] = 1;
    });
    // Categoria que costuma aparecer e ainda não apareceu também conta.
    Object.keys(normal.porCat).forEach(function (s) {
      if (normal.porCat[s][qual] >= 50) slugs[s] = 1;
    });
    return Object.keys(slugs)
      .map(function (s) {
        var valor = b.porCat[s] ? b.porCat[s][qual] : 0;
        var nor = normal.porCat[s] ? normal.porCat[s][qual] : 0;
        return {
          slug: s,
          valor: valor,
          normal: nor,
          delta: valor - nor,
          estado: pgEstado(valor, nor),
          limite: s === '__sem_categoria__' ? 0 : pgN(limite(s)),
          fixoMes: b.porCat[s] ? b.porCat[s].fixo : 0,
        };
      })
      .sort(function (x, y) {
        return Math.max(y.valor, y.normal) - Math.max(x.valor, x.normal);
      });
  }
  var dia = linhas('dia');
  var fixas = linhas('fixo');

  // A frase de baixo da barra: o dia a dia contra o normal, e quem puxou.
  var frase = { tipo: 'sem', delta: 0, top: [] };
  if (normal.qtd) {
    var est = pgEstado(b.dia, normal.dia);
    frase.tipo = est === 'novo' ? 'acima' : est;
    frase.delta = b.dia - normal.dia;
    if (frase.tipo === 'acima') {
      var subiram = dia
        .filter(function (x) {
          return x.delta > 0.005;
        })
        .sort(function (x, y) {
          return y.delta - x.delta;
        });
      var somaSubiu = subiram.reduce(function (a, x) {
        return a + x.delta;
      }, 0);
      if (subiram.length && subiram[0].delta >= somaSubiu * 0.7) frase.top = [subiram[0].slug];
      else
        frase.top = subiram.slice(0, 2).map(function (x) {
          return x.slug;
        });
    }
  }

  return {
    mes: mes,
    ano: ano,
    quando: quando,
    b: b,
    normal: normal,
    estourou: estourou,
    faltou: estourou ? saidas - b.entrou : 0,
    saidas: saidas,
    partes: {
      fixas: { valor: b.fixas, cem: cem[0] },
      dia: { valor: b.dia, cem: cem[1] },
      guardou: { valor: b.guardou, cem: cem[2] },
      sobrou: { valor: b.sobrou, cem: cem[3] },
    },
    cats: { dia: dia, fixas: fixas },
    frase: frase,
    lugares: pgLugares(lista, mes, ano),
  };
}

/**
 * O mês (ano*12+mes) de uma data. "2027-05-01" é lido pelo texto: new Date()
 * o leria como meia-noite UTC, que no Brasil ainda é 30 de abril.
 */
function pgMesDaData(v) {
  if (!v) return null;
  var m = /^(\d{4})-(\d{2})/.exec(String(v));
  if (m) return Number(m[1]) * 12 + Number(m[2]) - 1;
  var d = new Date(v);
  return isNaN(d.getTime()) ? null : d.getFullYear() * 12 + d.getMonth();
}

/** O dia do lançamento no mês: o vencimento, ou o dia do cadastro. */
function pgDiaDe(t) {
  var v = t.dataVencimento && /^\d{4}-\d{2}-\d{2}$/.test(t.dataVencimento) ? t.dataVencimento : '';
  if (t.categoria !== 'cartao_credito' && v) return v;
  if (typeof t.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.data)) return t.data;
  var d = t.data ? new Date(t.data) : null;
  if (d && !isNaN(d.getTime()))
    return (
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0')
    );
  return v;
}

/** Onde mais gastou no dia a dia, pelo nome do lançamento (os 3 maiores). */
function pgLugares(lista, mes, ano) {
  var grupos = {};
  (lista || []).forEach(function (t) {
    if (!t || t.mes !== mes || t.ano !== ano) return;
    if (PG_DESPESAS.indexOf(t.categoria) === -1 || pgComprometido(t)) return;
    var chave = pgNormalizar(t.descricao);
    if (!chave) return;
    var g =
      grupos[chave] ||
      (grupos[chave] = {
        chave: chave,
        nome: pgCapitalizar(String(t.descricao || '').replace(/\s*\(\d+\/\d+\)\s*$/, '')),
        vezes: 0,
        total: 0,
        dias: [],
        noCartao: 0,
      });
    g.vezes++;
    g.total += pgN(t.valor);
    if (t.categoria === 'cartao_credito') g.noCartao++;
    else {
      var dia = pgDiaDe(t);
      if (dia && dia.slice(0, 7) === ano + '-' + String(mes + 1).padStart(2, '0')) {
        var n = Number(dia.slice(8, 10));
        if (g.dias.indexOf(n) === -1) g.dias.push(n);
      }
    }
  });
  return Object.keys(grupos)
    .map(function (k) {
      var g = grupos[k];
      g.dias.sort(function (a, b) {
        return a - b;
      });
      return g;
    })
    .sort(function (a, b) {
      return b.total - a.total;
    })
    .slice(0, 3);
}

/** "2 vezes · dias 4 e 19", "1 vez · dia 6", "4 vezes · no cartão". */
function pgLugarSub(g) {
  var vezes = g.vezes === 1 ? '1 vez' : g.vezes + ' vezes';
  if (g.noCartao === g.vezes) return vezes + ' · no cartão';
  if (!g.dias.length) return vezes;
  var dias =
    g.dias.length === 1
      ? 'dia ' + g.dias[0]
      : 'dias ' + g.dias.slice(0, -1).slice(0, 3).join(', ') + ' e ' + g.dias[g.dias.length - 1];
  return vezes + ' · ' + dias;
}

// ════════════════════════════════════════════════════════════
// 3. PRÓXIMOS MESES (puro)
// ════════════════════════════════════════════════════════════

/**
 * A sobra de cada mês. Entra e sai vêm da DRE (os mesmos números da tabela);
 * daqui só sai a separação do dia a dia e, com `contarDia`, a estimativa do
 * dia a dia que ainda não foi lançado nos meses que vêm: o normal menos o
 * que já está lançado naquele mês. O mês de hoje fica como está lançado,
 * igual ao Início.
 *
 * @param {Array} meses [{mes, ano, receita, resgate, despesas, invFixo, invVar, sonho}]
 * @param {Array} lista transações
 * @param {object} o {idxHoje, contarDia, normalDia}
 */
function pgProxSerie(meses, lista, o) {
  var op = o || {};
  return (meses || []).map(function (m, i) {
    var entra = pgN(m.receita) + pgN(m.resgate);
    var desp = pgN(m.despesas);
    var guardar = pgN(m.invFixo) + pgN(m.invVar) + pgN(m.sonho);
    var b = pgBaldes(lista, m.mes, m.ano);
    var dia = Math.max(0, Math.min(desp, b.dia));
    var futuro = i > (op.idxHoje || 0);
    // Mês do futuro sem nada lançado: as séries acabaram antes dele. Não é
    // "falta dinheiro", é "não há o que somar" — não entra estimativa.
    var vazio = futuro && entra <= 0.005 && desp <= 0.005 && guardar <= 0.005;
    var estimado = op.contarDia && futuro && !vazio ? Math.max(0, pgN(op.normalDia) - dia) : 0;
    return {
      i: i,
      mes: m.mes,
      ano: m.ano,
      entra: entra,
      fixas: desp - dia,
      dia: dia,
      cartao: Math.min(dia, b.diaCartao),
      guardar: guardar,
      estimado: estimado,
      futuro: futuro,
      vazio: vazio,
      sobra: entra - desp - guardar - estimado,
    };
  });
}

/**
 * O que muda de um mês para o outro, numerado no gráfico: a fatura com as
 * compras já feitas chegando no mês que vem, e o que projOQueMuda acha (conta
 * que vem uma vez só, parcela ou conta fixa que acaba). Um marcador por mês.
 * @param {Array} serie de pgProxSerie
 * @param {Array} mudancas [{mes, ano, titulo, valor}] (projOQueMuda)
 */
function pgProxMarcas(serie, mudancas, idxHoje) {
  var porMes = {};
  var ordem = [];
  var add = function (i, titulo, valor) {
    if (i < 0 || i >= serie.length) return;
    var m = porMes[i];
    if (!m) {
      m = porMes[i] = { i: i, itens: [], valor: 0 };
      ordem.push(m);
    }
    m.itens.push(titulo);
    m.valor += valor;
  };
  var prox = (idxHoje || 0) + 1;
  if (serie[prox] && serie[prox].cartao >= 300) {
    var hoje = serie[idxHoje || 0];
    add(
      prox,
      'chega a fatura com as compras de ' + PG_MESES[hoje ? hoje.mes : (serie[prox].mes + 11) % 12],
      -serie[prox].cartao
    );
  }
  (mudancas || []).forEach(function (e) {
    var i = serie.findIndex(function (s) {
      return s.mes === e.mes && s.ano === e.ano;
    });
    if (i <= (idxHoje || 0)) return;
    var t = String(e.titulo || '');
    add(i, t.charAt(0).toLowerCase() + t.slice(1), pgN(e.valor));
  });
  ordem.sort(function (a, b) {
    return a.i - b.i;
  });
  return ordem.slice(0, 5).map(function (m, n) {
    return { n: n + 1, i: m.i, itens: m.itens, valor: m.valor };
  });
}

/**
 * "Quando dá?" para algo de `valor`:
 *  - juntando: o primeiro mês em que a soma das sobras (a partir de hoje)
 *    chega no valor;
 *  - parcelado: o primeiro mês, a partir do que vem, em que `parcelas`
 *    parcelas cabem na sobra de todos os meses em que caem.
 * `sobras[0]` é o mês de hoje.
 */
function pgQuandoDa(sobras, valor, parcelas) {
  var v = pgN(valor);
  if (!(v > 0) || !sobras || !sobras.length) return null;
  var acum = 0;
  var junta = -1;
  for (var i = 0; i < sobras.length; i++) {
    acum += pgN(sobras[i]);
    if (acum >= v - 0.005) {
      junta = i;
      break;
    }
  }
  var p = Math.max(2, parseInt(parcelas, 10) || 10);
  var parcela = v / p;
  var inicio = -1;
  var folga = 0;
  var trava = -1;
  for (var s = 1; s < sobras.length; s++) {
    var ok = true;
    var menor = Infinity;
    for (var j = s; j < Math.min(sobras.length, s + p); j++) {
      var resta = pgN(sobras[j]) - parcela;
      if (resta < -0.005) {
        ok = false;
        if (s === 1 && trava === -1) trava = j;
        break;
      }
      menor = Math.min(menor, resta);
    }
    if (ok) {
      inicio = s;
      folga = menor === Infinity ? 0 : menor;
      break;
    }
  }
  return {
    valor: v,
    juntando: { idx: junta, porMes: junta > -1 ? v / (junta + 1) : 0 },
    parcelado: { parcelas: p, parcela: parcela, inicio: inicio, folga: folga, trava: trava },
  };
}

/**
 * Os sonhos nesse ritmo: a sobra média vai para o sonho de prazo mais perto
 * até ele completar, depois para o seguinte. Sonho com plano já entra no mês
 * como parcela (está dentro do "guardar"), então chega no prazo dele.
 * @param {Array} sonhos [{id, nome, valorTotal, valorAtual, dataFim, planoVinculado}]
 * @param {number} mediaSobra
 * @param {number} hojeK índice do mês de hoje (ano*12+mes)
 */
function pgSonhosRitmo(sonhos, mediaSobra, hojeK) {
  var fila = (sonhos || [])
    .filter(function (s) {
      return s && pgN(s.valorAtual) < pgN(s.valorTotal);
    })
    .map(function (s) {
      return { s: s, prazoK: pgMesDaData(s.dataFim) };
    })
    .sort(function (a, b) {
      return (a.prazoK == null ? 1e9 : a.prazoK) - (b.prazoK == null ? 1e9 : b.prazoK);
    });
  var cursor = 0;
  return fila.map(function (x) {
    var s = x.s;
    var falta = Math.max(0, pgN(s.valorTotal) - pgN(s.valorAtual));
    var chegaK = null;
    if (s.planoVinculado && x.prazoK != null) chegaK = x.prazoK;
    else if (pgN(mediaSobra) > 0.5) {
      cursor += falta / pgN(mediaSobra);
      chegaK = hojeK + Math.max(1, Math.ceil(cursor - 1e-9));
    }
    return {
      id: s.id,
      nome: s.nome || s.titulo || 'Sonho',
      prazoK: x.prazoK,
      chegaK: chegaK,
      atraso: chegaK != null && x.prazoK != null ? chegaK - x.prazoK : null,
      noPlano: !!s.planoVinculado,
    };
  });
}

/** "no prazo", "1 mês depois", "5 meses depois", "1 ano depois". */
function pgAtrasoTxt(atraso) {
  if (atraso == null) return '';
  if (atraso <= 0) return 'no prazo';
  if (atraso < 12) return atraso === 1 ? '1 mês depois' : atraso + ' meses depois';
  var anos = Math.round(atraso / 12);
  return anos === 1 ? '1 ano depois' : anos + ' anos depois';
}

// ════════════════════════════════════════════════════════════
// 4. LANÇAMENTOS (puro)
// ════════════════════════════════════════════════════════════

/** A categoria mais usada para essa descrição; senão, a do dicionário. */
function pgSugerirCategoria(descricao, lista) {
  var chave = pgNormalizar(descricao);
  if (!chave) return null;
  var conta = {};
  (lista || []).forEach(function (t) {
    if (!t || !t.categoriaDespesa || pgNormalizar(t.descricao) !== chave) return;
    conta[t.categoriaDespesa] = (conta[t.categoriaDespesa] || 0) + 1;
  });
  var melhor = Object.keys(conta).sort(function (a, b) {
    return conta[b] - conta[a];
  })[0];
  if (melhor) return { v: melhor, origem: 'historico' };
  var P =
    typeof window !== 'undefined' && window.AppliqueiCategoriasPalavras
      ? window.AppliqueiCategoriasPalavras
      : typeof AppliqueiCategoriasPalavras !== 'undefined'
        ? AppliqueiCategoriasPalavras
        : null;
  var v = P && typeof P.sugerir === 'function' ? P.sugerir(chave) : null;
  return v ? { v: v, origem: 'palavra' } : null;
}

/** As categorias que a pessoa mais usou nos últimos meses (para os botões). */
function pgCategoriasMaisUsadas(lista, mes, ano, qtd) {
  var conta = {};
  var desde = ano * 12 + mes - 3;
  (lista || []).forEach(function (t) {
    if (!t || !t.categoriaDespesa || PG_DESPESAS.indexOf(t.categoria) === -1) return;
    var k = t.ano * 12 + t.mes;
    if (k < desde || k > ano * 12 + mes) return;
    conta[t.categoriaDespesa] = (conta[t.categoriaDespesa] || 0) + 1;
  });
  return Object.keys(conta)
    .sort(function (a, b) {
      return conta[b] - conta[a];
    })
    .slice(0, qtd || 3);
}

/**
 * O que está para arrumar no mês: saídas sem categoria (com a sugestão) e
 * lançamentos que parecem repetidos (mesmo nome, valor e dia).
 * @param {object} o {dispensados: {chave: 1}}
 */
function pgArrumar(lista, mes, ano, o) {
  var op = o || {};
  var dispensados = op.dispensados || {};
  var doMes = (lista || []).filter(function (t) {
    return t && t.mes === mes && t.ano === ano && PG_DESPESAS.indexOf(t.categoria) > -1;
  });
  var semCategoria = doMes
    .filter(function (t) {
      return !t.categoriaDespesa && pgN(t.valor) > 0;
    })
    .map(function (t) {
      return { t: t, sugestao: pgSugerirCategoria(t.descricao, lista) };
    });
  var vistos = {};
  var repetidos = [];
  doMes.forEach(function (t) {
    var k = pgNormalizar(t.descricao) + '|' + pgN(t.valor).toFixed(2) + '|' + pgDiaDe(t);
    var antes = vistos[k];
    if (!antes) {
      vistos[k] = t;
      return;
    }
    // Parcelas da mesma série caem uma por mês: duas no mesmo mês não são
    // série, são duas compras (ou uma importada duas vezes).
    var chave = [String(antes.id), String(t.id)].sort().join('|');
    if (dispensados[chave]) return;
    repetidos.push({ a: antes, b: t, chave: chave });
  });
  return { semCategoria: semCategoria, repetidos: repetidos };
}

/**
 * A busca nos outros meses: no mês anterior e em todos, por mês.
 * Conta o que aparece no extrato (sem as pernas de transferência). Com
 * `ateK` (o mês de hoje, ano*12+mes), "todos" para nele: o aluguel que
 * repete por 60 meses não soma os meses que ainda não vieram.
 */
function pgBuscaContar(lista, termo, mes, ano, ateK) {
  var t0 = pgNormalizar(termo);
  var r = { anterior: { n: 0, total: 0 }, todos: { n: 0, total: 0, meses: [] } };
  if (!t0) return r;
  var ant = pgDoIndice(ano * 12 + mes - 1);
  var porMes = {};
  (lista || []).forEach(function (t) {
    if (!t || /^transferencia/.test(t.categoria || '')) return;
    if (pgNormalizar(t.descricao).indexOf(t0) === -1) return;
    var v = pgN(t.valor);
    var k = t.ano * 12 + t.mes;
    if (t.mes === ant.mes && t.ano === ant.ano) {
      r.anterior.n++;
      r.anterior.total += v;
    }
    if (ateK != null && k > ateK) return;
    r.todos.n++;
    r.todos.total += v;
    var m = porMes[k] || (porMes[k] = { k: k, mes: t.mes, ano: t.ano, n: 0, total: 0 });
    m.n++;
    m.total += v;
  });
  r.anterior.mes = ant.mes;
  r.anterior.ano = ant.ano;
  r.todos.meses = Object.keys(porMes)
    .map(function (k) {
      return porMes[k];
    })
    .sort(function (a, b) {
      return b.k - a.k;
    });
  return r;
}

// ════════════════════════════════════════════════════════════
// 5. LEITURAS DO APP
// ════════════════════════════════════════════════════════════

function pgTransacoes() {
  return typeof transacoes !== 'undefined' && Array.isArray(transacoes) ? transacoes : [];
}

/** O mês de hoje como índice (ano*12+mes). */
function pgHojeK() {
  var h = new Date();
  return h.getFullYear() * 12 + h.getMonth();
}

function pgHojeYmd() {
  var h = new Date();
  return (
    h.getFullYear() +
    '-' +
    String(h.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(h.getDate()).padStart(2, '0')
  );
}

function pgLimite(slug) {
  return typeof obterLimiteCategoria === 'function' ? obterLimiteCategoria(slug) : 0;
}

function pgLer(chave) {
  try {
    return JSON.parse(localStorage.getItem(chave) || 'null');
  } catch (_e) {
    return null;
  }
}

function pgGravar(chave, v) {
  try {
    localStorage.setItem(chave, JSON.stringify(v));
  } catch (_e) {}
}

function pgIr(vista) {
  if (typeof linIrPara === 'function') linIrPara(vista);
  else if (typeof mobSegControle === 'function') mobSegControle(vista);
}

function pgDepois() {
  if (typeof _linDepoisDeMexer === 'function') _linDepoisDeMexer();
  else if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
}

// ════════════════════════════════════════════════════════════
// 6. PARA ONDE FOI O DINHEIRO — a página
// ════════════════════════════════════════════════════════════

function pgFoiHtml(d) {
  if (!d) return '';
  var f = pgFoiModelo(pgTransacoes(), d.mes, d.ano, { hojeYmd: pgHojeYmd(), limite: pgLimite });
  _pg.foi = f;
  if (_pg.foiVer !== 'fixas' && _pg.foiVer !== 'dia' && _pg.foiVer !== 'guardou')
    _pg.foiVer = _pg.foiVer === 'sobrou' ? 'sobrou' : 'dia';
  var mesNome = PG_MESES[d.mes];
  if (f.b.entrou <= 0.005 && f.saidas <= 0.005)
    return (
      '<section class="mi-card ln-sec pg-vazio"><h2 class="ln-sec-tit">Nada lançado em ' +
      mesNome +
      '</h2><p class="ln-sec-txt">Quando entrar ou sair dinheiro, aparece aqui para onde ele foi.</p></section>'
    );
  return pgFoiCemHtml(f) + pgFoiDetalheHtml(f) + pgFoiLugaresHtml(f) + pgFoiFixoHtml(d);
}

/** O cartão "De cada R$ 100 que entraram": a barra e as quatro partes. */
function pgFoiCemHtml(f) {
  var mesNome = pgCapitalizar(PG_MESES[f.mes]);
  var semEntrada = f.b.entrou <= 0.005;
  var tit = semEntrada
    ? 'Para onde foi o que saiu'
    : f.estourou
      ? 'Saiu mais do que entrou'
      : 'De cada R$ 100 que entraram';
  var partes = PG_PARTES.map(function (p) {
    var x = f.partes[p.k];
    if (p.k === 'sobrou' && f.estourou)
      return { k: 'sobrou', rot: 'Faltou', cor: 'var(--cor-erro)', valor: f.faltou, cem: 0 };
    return { k: p.k, rot: p.rot, cor: p.cor, valor: x.valor, cem: x.cem };
  });
  // A barra: com entrada, as partes de 100; sem, as saídas entre si.
  var base = f.estourou || semEntrada ? f.saidas : f.b.entrou;
  var barra = partes
    .filter(function (p) {
      return !(p.k === 'sobrou' && f.estourou) && p.valor > 0.005;
    })
    .map(function (p) {
      return (
        '<span class="' +
        (p.k === _pg.foiVer ? 'sel' : '') +
        '" style="width:' +
        ((p.valor / (base || 1)) * 100).toFixed(2) +
        '%;background:' +
        p.cor +
        '"></span>'
      );
    })
    .join('');
  var leg = partes
    .map(function (p) {
      var grande;
      if (p.k === 'sobrou' && f.estourou) grande = pgRedondo(p.valor);
      else if (semEntrada || f.estourou) grande = pgRedondo(p.valor);
      else grande = p.cem === 0 && p.valor > 0.005 ? '< R$ 1' : 'R$ ' + p.cem;
      var pequeno =
        semEntrada || f.estourou
          ? p.k === 'sobrou'
            ? 'a mais do que entrou'
            : Math.round((p.valor / (f.saidas || 1)) * 100) + '% do que saiu'
          : pgMoeda(p.valor) + ' no mês';
      return (
        '<button type="button" class="pg-cem-it' +
        (p.k === 'sobrou' && f.estourou ? ' neg' : '') +
        '" style="--pg-cor:' +
        p.cor +
        '" aria-pressed="' +
        (p.k === _pg.foiVer) +
        '" onclick="pgFoiVer(\'' +
        p.k +
        '\')"><span class="pg-cem-nm"><i aria-hidden="true"></i>' +
        p.rot +
        '</span><span class="pg-cem-v valor-mascarado">' +
        pgEsc(grande) +
        '</span><span class="pg-cem-t valor-mascarado">' +
        pgEsc(pequeno) +
        '</span></button>'
      );
    })
    .join('');
  return (
    '<section class="mi-card ln-sec pg-cem" aria-labelledby="pgCemTit"><p class="pg-sub pg-cem-mes">' +
    mesNome +
    (semEntrada
      ? ' · nada entrou ainda'
      : ' · entraram <b class="valor-mascarado">' + pgEsc(pgMoeda(f.b.entrou)) + '</b>') +
    '</p><h2 class="pg-rot" id="pgCemTit">' +
    tit +
    '</h2><div class="pg-cem-barra' +
    (_pg.foiVer ? ' com-sel' : '') +
    '" aria-hidden="true">' +
    barra +
    '</div><div class="pg-cem-leg">' +
    leg +
    '</div>' +
    pgFoiFraseHtml(f) +
    '</section>'
  );
}

function pgFoiFraseHtml(f) {
  var fr = f.frase;
  var txt = '';
  if (fr.tipo === 'sem')
    txt = 'Primeiro mês com lançamentos: o seu normal aparece a partir do mês que vem.';
  else if (fr.tipo === 'acima') {
    var nomes = fr.top.map(function (s) {
      return pgEsc(pgRotuloCategoria(s));
    });
    txt =
      'O dia a dia ' +
      (f.quando === 'passado' ? 'passou ' : 'já passou ') +
      '<b class="neg valor-mascarado">' +
      pgEsc(pgRedondo(fr.delta)) +
      '</b> do seu normal' +
      (nomes.length === 1
        ? ', quase tudo em ' + nomes[0] + '.'
        : nomes.length === 2
          ? ', mais em ' + nomes[0] + ' e ' + nomes[1] + '.'
          : '.');
  } else if (fr.tipo === 'abaixo') {
    txt =
      f.quando === 'passado'
        ? 'O dia a dia ficou <b class="ok valor-mascarado">' +
          pgEsc(pgRedondo(-fr.delta)) +
          '</b> abaixo do seu normal.'
        : 'Até agora o dia a dia usou <b class="valor-mascarado">' +
          pgEsc(pgRedondo(f.b.dia)) +
          '</b>. O seu normal no mês inteiro é <b class="valor-mascarado">' +
          pgEsc(pgRedondo(f.normal.dia)) +
          '</b>.';
  } else
    txt =
      f.quando === 'passado'
        ? 'O dia a dia ficou no seu normal.'
        : 'O dia a dia está no seu normal.';
  return '<p class="pg-frase">' + txt + '</p>';
}

/** "de jun a nov" (os meses que entraram na média). */
function pgNormalDe(normal) {
  if (!normal.qtd) return '';
  var a = normal.meses[0];
  var z = normal.meses[normal.meses.length - 1];
  return normal.qtd === 1
    ? 'o mês de ' + PG_MESES_CURTOS[a.mes]
    : 'a média de ' + PG_MESES_CURTOS[a.mes] + ' a ' + PG_MESES_CURTOS[z.mes];
}

/** O que muda embaixo da barra, conforme a parte tocada. */
function pgFoiDetalheHtml(f) {
  if (_pg.foiVer === 'guardou') return pgFoiGuardouHtml(f);
  if (_pg.foiVer === 'sobrou') return pgFoiSobrouHtml(f);
  var fixas = _pg.foiVer === 'fixas';
  var linhas = f.cats[fixas ? 'fixas' : 'dia'];
  var tit = fixas ? 'Contas fixas, por categoria' : 'Dia a dia, por categoria';
  // A tela do computador com todos os limites e a soma ao vivo.
  var plano =
    typeof abrirMontarPlano === 'function'
      ? '<button type="button" class="mi-link ln-centro" onclick="abrirMontarPlano()">Ver todos os limites e a soma</button>'
      : '';
  if (!linhas.length)
    return (
      '<section class="mi-card ln-sec"><h2 class="ln-sec-tit">' +
      tit +
      '</h2><p class="ln-sec-txt">' +
      (fixas ? 'Nenhuma conta fixa neste mês.' : 'Nenhum gasto do dia a dia neste mês.') +
      '</p>' +
      plano +
      '</section>'
    );
  var max = Math.max.apply(
    null,
    linhas
      .map(function (x) {
        return Math.max(x.valor, x.normal, x.limite || 0);
      })
      .concat([1])
  );
  var visiveis = _pg.foiTodas ? linhas : linhas.slice(0, 6);
  var corpo = visiveis
    .map(function (x) {
      return pgFoiLinhaHtml(x, max, f, fixas);
    })
    .join('');
  var mais =
    linhas.length > visiveis.length
      ? '<button type="button" class="mi-link ln-centro" onclick="pgFoiTodas()">Ver as ' +
        linhas.length +
        ' categorias</button>'
      : '';
  var comNormal = linhas.filter(function (x) {
    return x.normal > 0.005 && x.slug !== '__sem_categoria__';
  });
  var algumLimite = comNormal.some(function (x) {
    return x.limite > 0;
  });
  var botao =
    !fixas && comNormal.length
      ? '<button type="button" class="ln-bt o ln-largo pg-usar" onclick="pgFoiLimites()">' +
        (algumLimite ? 'Ajustar os limites pelo normal' : 'Usar o normal como limite') +
        '</button><p class="ln-nota pg-centro">' +
        (comNormal.length === 1
          ? 'Dá para mudar o valor antes de salvar.'
          : 'As ' + comNormal.length + ' de uma vez. Dá para mudar cada uma.') +
        '</p>'
      : '';
  return (
    '<section class="mi-card ln-sec pg-cats" aria-labelledby="pgCatsTit"><div class="pg-tit-linha"><h2 class="ln-sec-tit" id="pgCatsTit">' +
    tit +
    '</h2><span class="pg-sub">' +
    linhas.length +
    (linhas.length === 1 ? ' categoria' : ' categorias') +
    '</span></div>' +
    (f.normal.qtd
      ? '<p class="pg-sub pg-normal-leg"><span aria-hidden="true"></span>seu normal: ' +
        pgNormalDe(f.normal) +
        '</p>'
      : '') +
    corpo +
    mais +
    botao +
    plano +
    '</section>'
  );
}

function pgFoiLinhaHtml(x, max, f, fixas) {
  var cor = pgCorCategoria(x.slug);
  var acima = x.estado === 'acima' || (x.limite > 0 && x.valor > x.limite + 0.005);
  var delta;
  if (x.estado === 'novo') delta = '<span class="pg-delta">primeira vez</span>';
  else if (x.estado === 'acima')
    delta = '<span class="pg-delta neg valor-mascarado">' + pgEsc(pgSinal(x.delta)) + '</span>';
  else if (x.estado === 'abaixo')
    delta =
      f.quando === 'passado'
        ? '<span class="pg-delta ok valor-mascarado">' + pgEsc(pgSinal(x.delta)) + '</span>'
        : '<span class="pg-delta valor-mascarado">' +
          pgEsc(pgRedondo(-x.delta)) +
          ' até o normal</span>';
  else delta = '<span class="pg-delta">no normal</span>';
  var normalTxt =
    x.normal > 0.005
      ? 'normal <b class="valor-mascarado">' + pgEsc(pgRedondo(x.normal)) + '</b>'
      : 'sem histórico';
  var limiteTxt =
    x.limite > 0
      ? ' · limite <b class="valor-mascarado' +
        (x.valor > x.limite + 0.005 ? ' neg' : '') +
        '">' +
        pgEsc(pgRedondo(x.limite)) +
        '</b>'
      : '';
  return (
    '<button type="button" class="pg-cat" onclick="pgFoiCategoria(\'' +
    pgEsc(x.slug) +
    "','" +
    (fixas ? 'fixo' : 'dia') +
    '\')"><span class="pg-cat-topo"><span class="pg-cat-ic" style="--pg-cor:' +
    cor +
    '" aria-hidden="true"><i class="ph ' +
    pgIconeCategoria(x.slug) +
    '"></i></span><span class="pg-cat-nm">' +
    pgEsc(pgRotuloCategoria(x.slug)) +
    '</span><b class="pg-cat-v valor-mascarado">' +
    pgEsc(pgRedondo(x.valor)) +
    '</b></span><span class="pg-cat-barra" aria-hidden="true"><i class="' +
    (acima ? 'acima' : '') +
    '" style="width:' +
    Math.min(100, (x.valor / max) * 100).toFixed(1) +
    '%"></i>' +
    (x.normal > 0.005
      ? '<b style="left:' + Math.min(100, (x.normal / max) * 100).toFixed(1) + '%"></b>'
      : '') +
    '</span><span class="pg-cat-pe"><span>' +
    normalTxt +
    limiteTxt +
    '</span>' +
    delta +
    '</span></button>'
  );
}

function pgFoiGuardouHtml(f) {
  var lista = pgTransacoes().filter(function (t) {
    return (
      t &&
      t.mes === f.mes &&
      t.ano === f.ano &&
      (t.categoria === 'sonho' || (PG_APORTES.indexOf(t.categoria) > -1 && !pgAporteExterno(t)))
    );
  });
  var grupos = {};
  lista.forEach(function (t) {
    var k = pgNormalizar(t.descricao) || t.categoria;
    var g = grupos[k] || (grupos[k] = { nome: t.descricao || 'Aporte', total: 0, sonho: false });
    g.total += pgN(t.valor);
    if (t.categoria === 'sonho') g.sonho = true;
  });
  var linhas = Object.keys(grupos)
    .map(function (k) {
      return grupos[k];
    })
    .sort(function (a, b) {
      return b.total - a.total;
    })
    .map(function (g) {
      return (
        '<div class="pg-linha"><span class="pg-linha-nm">' +
        pgEsc(g.nome) +
        '<small>' +
        (g.sonho ? 'para um sonho' : 'investimento') +
        '</small></span><b class="valor-mascarado">' +
        pgEsc(pgMoeda(g.total)) +
        '</b></div>'
      );
    })
    .join('');
  return (
    '<section class="mi-card ln-sec"><h2 class="ln-sec-tit">Guardou ' +
    pgEsc(pgRedondo(f.b.guardou)) +
    '</h2>' +
    (linhas || '<p class="ln-sec-txt">Nada guardado neste mês ainda.</p>') +
    '<div class="pg-bts2"><button type="button" class="ln-bt o" onclick="mobIrPara(\'carteira\')">Carteira</button><button type="button" class="ln-bt o" onclick="mobIrPara(\'meus_sonhos\')">Sonhos</button></div></section>'
  );
}

function pgFoiSobrouHtml(f) {
  var neg = f.estourou;
  return (
    '<section class="mi-card ln-sec"><h2 class="ln-sec-tit' +
    (neg ? ' neg' : '') +
    '">' +
    (neg
      ? 'Faltaram ' + pgEsc(pgRedondo(f.faltou))
      : (f.quando === 'passado' ? 'Sobraram ' : 'Sobram até agora ') +
        pgEsc(pgRedondo(f.b.sobrou))) +
    '</h2><p class="ln-sec-txt">' +
    (neg
      ? 'Saiu mais do que entrou no mês. O que veio de meses anteriores cobre a diferença, se ainda estiver na conta.'
      : 'É o que entrou menos tudo o que saiu, contando o que foi guardado.') +
    '</p><button type="button" class="ln-bt o ln-largo" onclick="linIrPara(\'fecha\')">' +
    (f.quando === 'passado' ? 'Como o mês fechou' : 'Como o mês deve fechar') +
    '</button></section>'
  );
}

function pgFoiLugaresHtml(f) {
  if (_pg.foiVer !== 'dia' || f.lugares.length < 2) return '';
  return (
    '<section class="mi-card ln-sec pg-lugares" aria-labelledby="pgLugTit"><h2 class="ln-sec-tit" id="pgLugTit">Onde mais gastou no dia a dia</h2><p class="pg-sub">pelo nome do lançamento</p>' +
    f.lugares
      .map(function (g, i) {
        return (
          '<button type="button" class="pg-lugar" onclick="pgLancBuscar(\'' +
          pgEsc(g.chave) +
          '\')"><span class="pg-lugar-n">' +
          (i + 1) +
          '</span><span class="pg-linha-nm">' +
          pgEsc(g.nome) +
          '<small>' +
          pgEsc(pgLugarSub(g)) +
          '</small></span><b class="valor-mascarado">' +
          pgEsc(pgMoeda(g.total)) +
          '</b><i class="ph ph-caret-right" aria-hidden="true"></i></button>'
        );
      })
      .join('') +
    '</section>'
  );
}

/** "Todo mês, antes de gastar": o que se repete (insightsAssinaturas). */
function pgFoiFixoHtml(d) {
  if (_pg.foiVer !== 'dia' && _pg.foiVer !== 'fixas') return '';
  var r =
    typeof insightsUiAssinaturasCalc === 'function'
      ? insightsUiAssinaturasCalc({ ano: d.ano, mes: d.mes })
      : null;
  if (!r || !r.itens || !r.itens.length) return '';
  var naoUso = pgLer(PG_CHAVE_ASSIN) || {};
  var esquecida = r.itens.find(function (it) {
    return it.origem === 'percebida' && !naoUso[it.chave];
  });
  var linha = function (rot, b) {
    return b.qtd
      ? '<div class="pg-linha"><span class="pg-linha-nm">' +
          (b.qtd === 1 ? '1 ' + rot[0] : b.qtd + ' ' + rot[1]) +
          '</span><b class="valor-mascarado">' +
          pgEsc(pgMoeda(b.mensal)) +
          '</b></div>'
      : '';
  };
  var alerta = '';
  if (esquecida) {
    var desde = esquecida.desde ? PG_MESES[pgDoIndice(esquecida.desde).mes] : '';
    alerta =
      '<div class="pg-alerta"><b>' +
      pgEsc(esquecida.rotulo) +
      ' não está marcada como fixa</b><p class="valor-mascarado">' +
      pgEsc(pgMoeda(esquecida.valorMensal)) +
      ' todo mês' +
      (desde ? ' desde ' + desde : '') +
      (esquecida.noCartao ? ', no cartão' : '') +
      '</p><div class="pg-bts"><button type="button" class="ln-bt o" onclick="pgAssinFixa(\'' +
      pgEsc(esquecida.chave) +
      '\')">Virar conta fixa</button><button type="button" class="ln-bt n" onclick="pgAssinNaoUso(\'' +
      pgEsc(esquecida.chave) +
      '\')">Não uso mais</button></div></div>';
  }
  return (
    '<section class="mi-card ln-sec pg-fixo" aria-labelledby="pgFixoTit"><div class="pg-tit-linha"><h2 class="ln-sec-tit" id="pgFixoTit">Todo mês, antes de gastar</h2><button type="button" class="mi-link" onclick="pgAssinVer()">Ver ' +
    (r.itens.length === 1 ? 'a lista' : 'as ' + r.itens.length) +
    ' <i class="ph ph-caret-right" aria-hidden="true"></i></button></div><p class="pg-sub pg-fixo-tot"><b class="valor-mascarado">' +
    pgEsc(pgMoeda(r.mensal)) +
    '</b> por mês · <span class="valor-mascarado">' +
    pgEsc(pgRedondo(r.anual)) +
    '</span> por ano, sem contar parcelas</p>' +
    linha(['conta fixa', 'contas fixas'], r.contas) +
    linha(['assinatura', 'assinaturas'], r.assinaturas) +
    alerta +
    '</section>'
  );
}

function pgFoiRepintar() {
  var alvo = document.getElementById('mobProximos');
  if (alvo && typeof _lin !== 'undefined' && _lin.d) alvo.innerHTML = pgFoiHtml(_lin.d);
}

function pgFoiVer(qual) {
  _pg.foiVer = qual;
  _pg.foiTodas = false;
  pgFoiRepintar();
}

function pgFoiTodas() {
  _pg.foiTodas = true;
  pgFoiRepintar();
}

// ---- Folha: usar o normal como limite ----

/** O limite sugerido: o fixo do mês mais o normal do dia a dia, de 10 em 10. */
function pgSugestaoLimite(x) {
  return pgTeto10(pgN(x.fixoMes) + pgN(x.normal));
}

function pgFoiLimites() {
  var f = _pg.foi;
  if (!f || typeof mobFolhaAbrir !== 'function') return;
  var linhas = f.cats.dia
    .filter(function (x) {
      return x.normal > 0.005 && x.slug !== '__sem_categoria__';
    })
    .slice(0, 8);
  if (!linhas.length) return;
  _pg.limites = {};
  linhas.forEach(function (x) {
    _pg.limites[x.slug] = pgSugestaoLimite(x);
  });
  _pg.limitesLinhas = linhas;
  pgFoiLimitesPintar();
}

function pgFoiLimitesPintar() {
  var linhas = _pg.limitesLinhas || [];
  var itens = linhas
    .map(function (x) {
      var v = _pg.limites[x.slug];
      var sub =
        (x.fixoMes > 0.005 ? 'fixo ' + pgRedondo(x.fixoMes) + ' + ' : '') +
        'normal ' +
        pgRedondo(x.normal) +
        (x.limite > 0 ? ' · hoje ' + pgRedondo(x.limite) : '');
      return (
        '<li class="pg-lim"><span class="pg-linha-nm">' +
        pgEsc(pgRotuloCategoria(x.slug)) +
        '<small class="valor-mascarado">' +
        pgEsc(sub) +
        '</small></span>' +
        pgPassoHtml("pgFoiPasso('" + pgEsc(x.slug) + "',", v) +
        '</li>'
      );
    })
    .join('');
  var efeito = pgFoiLimitesEfeito();
  var html =
    '<div class="mf-cab"><h3 class="mf-tit">Limites por mês</h3><p class="mf-txt">O seu normal de cada categoria, arredondado para cima. O app avisa quando chegar perto.</p></div>' +
    '<ul class="pg-lims">' +
    itens +
    '</ul>' +
    efeito +
    '<button type="button" class="mf-btn1" onclick="pgFoiSalvarLimites()">Salvar ' +
    (linhas.length === 1 ? 'o limite' : 'os ' + linhas.length + ' limites') +
    '</button><button type="button" class="mf-btn2" onclick="mobFolhaFechar()">Cancelar</button>';
  var painel = document.querySelector('#mobFolha .mob-folha-painel');
  if (painel && painel.dataset.pg === 'limites') {
    var rol = painel.scrollTop;
    painel.innerHTML = '<span class="mob-folha-alca" aria-hidden="true"></span>' + html;
    painel.scrollTop = rol;
    return;
  }
  mobFolhaAbrir(html, 'Limites por mês');
  painel = document.querySelector('#mobFolha .mob-folha-painel');
  if (painel) painel.dataset.pg = 'limites';
}

function pgPassoHtml(chamada, v) {
  return (
    '<span class="pg-passos"><button type="button" class="pg-passo" aria-label="Diminuir" onclick="' +
    chamada +
    '-1)">−</button><b class="valor-mascarado">' +
    pgEsc(pgRedondo(v)) +
    '</b><button type="button" class="pg-passo" aria-label="Aumentar" onclick="' +
    chamada +
    '1)">+</button></span>'
  );
}

function pgFoiPasso(slug, sinal) {
  if (!_pg.limites) return;
  var v = pgN(_pg.limites[slug]);
  var p = pgPasso(sinal < 0 ? v - 1 : v);
  _pg.limites[slug] = Math.max(0, Math.round((v + sinal * p) / p) * p);
  pgFoiLimitesPintar();
}

/**
 * O efeito no mês que vem: a sobra com o dia a dia no limite. Lê o mês que
 * vem como a página Próximos meses o vê (entra, contas, o que já está
 * lançado); onde o limite é maior que o já lançado, conta o limite.
 */
function pgFoiLimitesEfeito() {
  var f = _pg.foi;
  if (!f) return '';
  var prox = pgDoIndice(f.ano * 12 + f.mes + 1);
  var b = pgBaldes(pgTransacoes(), prox.mes, prox.ano);
  if (b.entrou <= 0.005) return '';
  var noLimite = 0;
  var listados = {};
  (_pg.limitesLinhas || []).forEach(function (x) {
    listados[x.slug] = 1;
    noLimite += Math.max(0, pgN(_pg.limites[x.slug]) - pgN(x.fixoMes));
  });
  // As categorias fora da lista continuam no normal delas.
  Object.keys(f.normal.porCat).forEach(function (s) {
    if (!listados[s]) noLimite += pgN(f.normal.porCat[s].dia);
  });
  var sobra = b.entrou - b.fixas - b.guardou - Math.max(b.dia, noLimite);
  var mesNome = PG_MESES[prox.mes];
  if (sobra >= 0)
    return (
      '<p class="ln-efeito">Com esses limites, ' +
      mesNome +
      ' deve fechar com <b class="valor-mascarado">' +
      pgEsc(pgRedondo(sobra)) +
      '</b> sobrando.</p>'
    );
  // Onde cortar: a categoria de maior limite que aguenta o corte inteiro.
  var falta = Math.ceil(-sobra / 10) * 10;
  var alvo = (_pg.limitesLinhas || [])
    .slice()
    .sort(function (a, c) {
      return pgN(_pg.limites[c.slug]) - pgN(_pg.limites[a.slug]);
    })
    .find(function (x) {
      return (
        pgN(_pg.limites[x.slug]) - falta >= Math.max(pgN(x.fixoMes), pgN(_pg.limites[x.slug]) * 0.3)
      );
    });
  var dica = alvo
    ? '<button type="button" class="mi-link" onclick="pgFoiCortar(\'' +
      pgEsc(alvo.slug) +
      "'," +
      (pgN(_pg.limites[alvo.slug]) - falta) +
      ')">' +
      pgEsc(pgRotuloCategoria(alvo.slug)) +
      ' em ' +
      pgEsc(pgRedondo(pgN(_pg.limites[alvo.slug]) - falta)) +
      ' e fecha no azul <i class="ph ph-caret-right" aria-hidden="true"></i></button>'
    : '';
  return (
    '<div class="ln-efeito pg-efeito-neg"><p>Com esses limites, ' +
    mesNome +
    ' fecha em <b class="neg valor-mascarado">' +
    pgEsc(pgRedondo(sobra)) +
    '</b>' +
    (b.diaCartao >= 300 ? ': a fatura com as compras deste mês chega junto.' : '.') +
    '</p>' +
    dica +
    '</div>'
  );
}

function pgFoiCortar(slug, valor) {
  if (!_pg.limites) return;
  _pg.limites[slug] = Math.max(0, valor);
  pgFoiLimitesPintar();
}

function pgFoiSalvarLimites() {
  if (!_pg.limites) return;
  var valores = {};
  Object.keys(_pg.limites).forEach(function (s) {
    valores[s] = pgN(_pg.limites[s]);
  });
  if (typeof aplicarLimitesEmLote === 'function') aplicarLimitesEmLote(valores);
  else if (typeof definirLimiteCategoria === 'function')
    Object.keys(valores).forEach(function (s) {
      definirLimiteCategoria(s, valores[s]);
    });
  var n = Object.keys(valores).length;
  _pg.limites = null;
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  pgDepois();
  if (typeof mostrarToast === 'function')
    mostrarToast(
      n === 1
        ? 'Limite salvo. O app avisa quando chegar perto.'
        : n + ' limites salvos. O app avisa quando chegar perto.',
      'sucesso'
    );
}

// ---- Folha: uma categoria ----

function _pgSerieCategoria(slug, qual, mes, ano, n) {
  var lista = pgTransacoes();
  var out = [];
  for (var k = n - 1; k >= 0; k--) {
    var dt = new Date(ano, mes - k, 1);
    var b = pgBaldes(lista, dt.getMonth(), dt.getFullYear());
    var c = b.porCat[slug];
    out.push({ mes: dt.getMonth(), ano: dt.getFullYear(), valor: c ? c[qual] : 0 });
  }
  return out;
}

function pgFoiCategoria(slug, qual) {
  var f = _pg.foi;
  if (!f || typeof mobFolhaAbrir !== 'function') return;
  var q = qual === 'fixo' ? 'fixo' : 'dia';
  var x = f.cats[q === 'fixo' ? 'fixas' : 'dia'].find(function (c) {
    return c.slug === slug;
  });
  if (!x) return;
  _pg.catSlug = slug;
  _pg.catQual = q;
  _pg.catLimite = x.limite > 0 ? x.limite : pgSugestaoLimite(x);
  pgFoiCategoriaPintar();
}

function pgFoiCategoriaPintar() {
  var f = _pg.foi;
  var slug = _pg.catSlug;
  var q = _pg.catQual;
  var x = f.cats[q === 'fixo' ? 'fixas' : 'dia'].find(function (c) {
    return c.slug === slug;
  });
  if (!x) return;
  var nome = pgRotuloCategoria(slug);
  var doMes = pgTransacoes().filter(function (t) {
    return (
      t &&
      t.mes === f.mes &&
      t.ano === f.ano &&
      PG_DESPESAS.indexOf(t.categoria) > -1 &&
      (t.categoriaDespesa || '__sem_categoria__') === slug &&
      pgComprometido(t) === (q === 'fixo')
    );
  });
  var maior = doMes.reduce(function (a, t) {
    return !a || pgN(t.valor) > pgN(a.valor) ? t : a;
  }, null);
  var txt = '';
  if (x.normal > 0.005) {
    var fator = x.valor / x.normal;
    if (fator >= 1.3) {
      txt = String(Math.round(fator * 10) / 10).replace('.', ',') + '× o seu normal.';
      if (maior && doMes.length > 1 && x.valor - pgN(maior.valor) <= x.normal * 1.15) {
        var dia = pgDiaDe(maior);
        txt +=
          ' O que pesou: <b>' +
          pgEsc(maior.descricao || nome) +
          ', ' +
          pgEsc(pgRedondo(maior.valor)) +
          (dia ? ' no dia ' + Number(dia.slice(8, 10)) : '') +
          '</b>. Sem ele, ' +
          PG_MESES[f.mes] +
          ' estaria perto do normal.';
      }
    } else if (x.estado === 'abaixo')
      txt = 'Abaixo do seu normal de ' + pgEsc(pgRedondo(x.normal)) + '.';
    else if (x.estado === 'acima')
      txt = 'Um pouco acima do seu normal de ' + pgEsc(pgRedondo(x.normal)) + '.';
    else txt = 'Perto do seu normal de ' + pgEsc(pgRedondo(x.normal)) + '.';
  } else txt = 'Sem histórico nos meses anteriores: o normal aparece com o tempo.';

  // Os lançamentos do mês, juntos pelo nome.
  var grupos = {};
  doMes.forEach(function (t) {
    var k = pgNormalizar(t.descricao) || 'x';
    var g =
      grupos[k] ||
      (grupos[k] = {
        nome: String(t.descricao || nome).replace(/\s*\(\d+\/\d+\)\s*$/, ''),
        n: 0,
        total: 0,
        cartao: 0,
        dia: '',
      });
    g.n++;
    g.total += pgN(t.valor);
    if (t.categoria === 'cartao_credito') g.cartao++;
    g.dia = pgDiaDe(t);
  });
  var gl = Object.keys(grupos)
    .map(function (k) {
      return grupos[k];
    })
    .sort(function (a, b) {
      return b.total - a.total;
    });
  var linhas = gl
    .slice(0, 4)
    .map(function (g) {
      var sub =
        g.n > 1
          ? g.n + ' vezes' + (g.cartao === g.n ? ' no cartão' : '')
          : g.cartao
            ? 'no cartão'
            : g.dia
              ? 'dia ' + Number(g.dia.slice(8, 10))
              : '';
      return (
        '<div class="pg-linha"><span class="pg-linha-nm">' +
        pgEsc(g.nome) +
        (sub ? ' · ' + pgEsc(sub) : '') +
        '</span><b class="valor-mascarado">' +
        pgEsc(pgMoeda(g.total)) +
        '</b></div>'
      );
    })
    .join('');
  var serie = _pgSerieCategoria(slug, q, f.mes, f.ano, 7);
  var anomalia =
    typeof linInsights === 'function'
      ? linInsights().find(function (i) {
          return i && i.tipo === 'anomalia' && i.categoriaDespesa === slug;
        })
      : null;
  var podeLimite = slug !== '__sem_categoria__';
  mobFolhaAbrir(
    '<div class="mf-cab"><h3 class="mf-tit">' +
      pgEsc(nome) +
      ': <span class="pg-mn valor-mascarado">' +
      pgEsc(pgRedondo(x.valor)) +
      '</span></h3><p class="mf-txt">' +
      txt +
      '</p></div>' +
      (typeof linBarrasHtml === 'function'
        ? linBarrasHtml(
            serie,
            x.normal > 0.005 ? x.normal : null,
            x.normal > 0.005 ? 'normal: ' + pgEsc(pgRedondo(x.normal)) : '',
            x.estado === 'acima' ? 'var(--cor-cartao)' : null
          )
        : '') +
      (linhas ? '<div class="pg-cat-lancs">' + linhas + '</div>' : '') +
      (gl.length > 4 || doMes.length
        ? '<button type="button" class="mi-link" onclick="pgFoiVerLancamentos(\'' +
          pgEsc(slug) +
          '\')">Ver ' +
          (doMes.length === 1 ? 'o lançamento' : 'os ' + doMes.length + ' lançamentos') +
          ' <i class="ph ph-caret-right" aria-hidden="true"></i></button>'
        : '') +
      (podeLimite
        ? '<div class="pg-lim pg-lim-um"><span class="pg-linha-nm">Limite por mês<small>' +
          (x.limite > 0 ? 'hoje ' + pgEsc(pgRedondo(x.limite)) : 'sugestão: o normal') +
          '</small></span>' +
          pgPassoHtml('pgFoiCatPasso(', _pg.catLimite) +
          '</div>'
        : '') +
      '<div class="pg-bts2">' +
      (anomalia
        ? '<button type="button" class="ln-bt n" onclick="pgFoiExcecao(\'' +
          pgEsc(String(anomalia.id)) +
          '\')">Foi exceção</button>'
        : '<button type="button" class="ln-bt n" onclick="mobFolhaFechar()">Fechar</button>') +
      (podeLimite
        ? '<button type="button" class="ln-bt f" onclick="pgFoiSalvarLimite()">Salvar o limite</button>'
        : '') +
      '</div>',
    nome
  );
}

function pgFoiCatPasso(sinal) {
  var v = pgN(_pg.catLimite);
  var p = pgPasso(sinal < 0 ? v - 1 : v);
  _pg.catLimite = Math.max(0, Math.round((v + sinal * p) / p) * p);
  var alvo = document.querySelector('#mobFolha .pg-lim-um .pg-passos b');
  if (alvo) alvo.textContent = pgRedondo(_pg.catLimite);
}

function pgFoiSalvarLimite() {
  var slug = _pg.catSlug;
  if (!slug || typeof definirLimiteCategoria !== 'function') return;
  definirLimiteCategoria(slug, _pg.catLimite);
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  pgDepois();
  if (typeof mostrarToast === 'function')
    mostrarToast(
      _pg.catLimite > 0
        ? 'Limite de ' +
            pgEsc(pgRotuloCategoria(slug)) +
            ': ' +
            pgEsc(pgRedondo(_pg.catLimite)) +
            ' por mês.'
        : 'Limite de ' + pgEsc(pgRotuloCategoria(slug)) + ' tirado.',
      'sucesso'
    );
}

function pgFoiExcecao(id) {
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  if (typeof insightsUiDispensar === 'function') insightsUiDispensar(id);
  if (typeof mostrarToast === 'function')
    mostrarToast('Combinado: fica como exceção, sem aviso neste mês.', 'sucesso');
}

function pgFoiVerLancamentos(slug) {
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  pgIr('extrato');
  if (
    typeof filtrarExtratoPorCategoria === 'function' &&
    typeof extratoCategoriaAtiva !== 'undefined'
  ) {
    if (extratoCategoriaAtiva !== slug) filtrarExtratoPorCategoria(slug);
  }
}

// ---- Assinaturas ----

function _pgAssinItem(chave) {
  var r =
    typeof insightsUiAssinaturasCalc === 'function' && _pg.foi
      ? insightsUiAssinaturasCalc({ ano: _pg.foi.ano, mes: _pg.foi.mes })
      : null;
  return r
    ? r.itens.find(function (it) {
        return it.chave === chave;
      })
    : null;
}

function pgAssinVer() {
  if (
    typeof mobFolhaAbrir !== 'function' ||
    typeof insightsUiAssinaturasHtml !== 'function' ||
    !_pg.foi
  )
    return;
  var html = insightsUiAssinaturasHtml({ ref: { ano: _pg.foi.ano, mes: _pg.foi.mes } });
  if (html)
    mobFolhaAbrir('<div class="pg-assin-folha">' + html + '</div>', 'Assinaturas e contas fixas');
}

/** "Virar conta fixa": o formulário já como fixa, a partir do mês que vem. */
function pgAssinFixa(chave) {
  var it = _pgAssinItem(chave);
  if (!it || typeof linAbrirFormulario !== 'function') return;
  var ultimo = pgTransacoes()
    .filter(function (t) {
      return t && pgNormalizar(t.descricao) === pgNormalizar(it.rotulo);
    })
    .sort(function (a, b) {
      return a.ano * 12 + a.mes - (b.ano * 12 + b.mes);
    })
    .pop();
  var dia = ultimo && pgDiaDe(ultimo) ? Number(pgDiaDe(ultimo).slice(8, 10)) : 10;
  var base = ultimo ? new Date(ultimo.ano, ultimo.mes + 1, 1) : new Date();
  var ultimoDia = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  var venc = new Date(base.getFullYear(), base.getMonth(), Math.min(dia, ultimoDia));
  var ymd =
    venc.getFullYear() +
    '-' +
    String(venc.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(venc.getDate()).padStart(2, '0');
  linAbrirFormulario({
    tipo: 'fixa',
    valor: Math.round(pgN(it.valorMensal) * 100) / 100,
    descricao: it.rotulo,
    categoriaDespesa: it.categoriaDespesa || null,
    dataVencimento: ymd,
  });
  if (typeof mostrarToast === 'function')
    mostrarToast(
      'Confira e salve: a partir de ' + PG_MESES[base.getMonth()] + ' ela entra sozinha todo mês.',
      'info',
      5000
    );
}

/** "Não uso mais": o app não cancela; some daqui e fica o lembrete. */
function pgAssinNaoUso(chave) {
  var it = _pgAssinItem(chave);
  var naoUso = pgLer(PG_CHAVE_ASSIN) || {};
  naoUso[chave] = 1;
  pgGravar(PG_CHAVE_ASSIN, naoUso);
  pgFoiRepintar();
  if (typeof mostrarToast === 'function')
    mostrarToast(
      'Combinado. Lembre de cancelar ' +
        (it ? pgEsc(it.rotulo) : 'a cobrança') +
        ' com quem cobra: o app não cancela por você.',
      'info',
      6000
    );
}

// ════════════════════════════════════════════════════════════
// 7. PRÓXIMOS MESES — a página
// ════════════════════════════════════════════════════════════

function pgContarDia() {
  var v = pgLer(PG_CHAVE_DIA);
  return v !== false;
}

/** Desenha a página a partir dos números da DRE (mobRenderDRE). */
function pgProxRender(d) {
  var alvo = document.getElementById('mobDRE');
  if (!alvo || !d || !Array.isArray(d.meses) || !d.meses.length) return;
  // No celular a página olha só para a frente ("Passado" e "4 anos" ficam no
  // computador). Se a janela veio de lá com o passado, volta para 12 meses.
  var celular = typeof mobEhCelular === 'function' && mobEhCelular();
  if (celular && typeof offsetMesesDRE !== 'undefined' && offsetMesesDRE < 0)
    return pgProxPeriodo(12);
  var desde = Math.max(0, d.indiceAtual || 0);
  var meses = d.meses.slice(desde);
  // O "E se…?" do computador (projSimAbrir) lê a projeção preparada.
  if (typeof projPreparar === 'function') projPreparar(d);
  var hoje = meses[0];
  var normal = pgNormal(pgTransacoes(), hoje.mes, hoje.ano, 6);
  var contar = pgContarDia() && normal.qtd > 0;
  var serie = pgProxSerie(meses, pgTransacoes(), {
    idxHoje: 0,
    contarDia: contar,
    normalDia: normal.dia,
  });
  // Os meses do fim sem nada lançado saem da conta (e o gráfico diz até onde).
  var fim = serie.length - 1;
  while (fim > 0 && serie[fim].vazio) fim--;
  var cortado = fim < serie.length - 1;
  if (cortado) {
    serie = serie.slice(0, fim + 1);
    meses = meses.slice(0, fim + 1);
  }
  // A renda parou de ser lançada e as contas não (o aviso do computador).
  var parou = -1;
  for (var k = 1; k < serie.length; k++)
    if (serie[k].entra <= 0.005 && serie[k - 1].entra > 0.005) {
      parou = serie.slice(k).every(function (x) {
        return x.entra <= 0.005;
      })
        ? k
        : -1;
      if (parou > -1) break;
    }
  var mudancas = typeof projOQueMuda === 'function' ? projOQueMuda(meses, 0) : [];
  var marcas = pgProxMarcas(serie, mudancas, 0);
  _pg.prox = {
    d: d,
    desde: desde,
    meses: meses,
    serie: serie,
    normal: normal,
    contar: contar,
    marcas: marcas,
    cortado: cortado,
    parou: parou,
  };
  if (_pg.proxSel >= serie.length) _pg.proxSel = -1;
  alvo.innerHTML =
    pgProxSegHtml(typeof qtdMesesDRE !== 'undefined' ? qtdMesesDRE : d.meses.length) +
    pgProxHeroHtml() +
    pgProxGraficoHtml() +
    pgProxJuntaHtml() +
    pgProxQuandoHtml() +
    pgProxSonhosHtml();
}

function pgProxSegHtml(n) {
  var bt = function (q, rot) {
    return (
      '<button type="button" aria-pressed="' +
      (n === q) +
      '" onclick="pgProxPeriodo(' +
      q +
      ')">' +
      rot +
      '</button>'
    );
  };
  return (
    '<div class="pg-seg" role="group" aria-label="Período">' +
    bt(12, '12 meses') +
    bt(24, '2 anos') +
    bt(36, '3 anos') +
    bt(48, '4 anos') +
    '</div>'
  );
}

function pgProxPeriodo(n) {
  if (typeof qtdMesesDRE === 'undefined') return;
  qtdMesesDRE = n;
  offsetMesesDRE = 0;
  _pg.proxSel = -1;
  _pg.proxSim = null;
  // Os botões do computador acompanham (mesmo estado, outra tela).
  document.querySelectorAll('.btn-tab-dre').forEach(function (b) {
    var oc = b.getAttribute('onclick') || '';
    b.classList.toggle('ativo', oc.indexOf('event,' + n + ',0)') > -1);
  });
  var tit = document.getElementById('tituloProjecao');
  if (tit) tit.textContent = 'Próximos meses';
  if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
}

function pgProxHeroHtml() {
  var p = _pg.prox;
  var s = p.serie;
  var falta = -1;
  for (var i = 1; i < s.length; i++)
    if (s[i].sobra < -0.5) {
      falta = i;
      break;
    }
  var hoje = s[0];
  var tit;
  var txt;
  var cls = 'ok';
  var parou = p.parou;
  var semEntrada = false;
  if (s.length === 1) {
    // Nada lançado depois deste mês: não há o que responder ainda.
    cls = 'neu';
    tit = 'Ainda não dá para ver';
    txt =
      'Não há nada lançado depois de ' +
      PG_MESES[hoje.mes] +
      '. Com a renda e as contas lançadas como fixas, os próximos meses aparecem aqui.';
  } else if (falta === -1) {
    tit = 'Não, sobra todo mês';
    var menor = s.slice(1).reduce(function (a, x) {
      return !a || x.sobra < a.sobra ? x : a;
    }, null);
    txt = menor
      ? 'O mês mais apertado é ' +
        PG_MESES[menor.mes] +
        (menor.ano !== hoje.ano ? '/' + String(menor.ano).slice(-2) : '') +
        ', com <b class="valor-mascarado">' +
        pgEsc(pgRedondo(menor.sobra)) +
        '</b> sobrando.'
      : '';
  } else {
    var m = s[falta];
    var quanto = -m.sobra;
    semEntrada = falta === parou;
    var porPouco = quanto < Math.max(300, m.entra * 0.05);
    var nomeMes = PG_MESES[m.mes] + (m.ano !== hoje.ano ? ' de ' + m.ano : '');
    cls = 'neg';
    tit = 'Em ' + nomeMes + (porPouco ? ', por pouco' : '');
    var marca = p.marcas.find(function (x) {
      return x.i === falta && x.valor < 0;
    });
    var depois = s.slice(falta + 1).every(function (x) {
      return x.sobra >= -0.5;
    });
    if (semEntrada) {
      tit = 'Em ' + nomeMes + ', sem entrada lançada';
      porPouco = false;
    }
    txt = semEntrada
      ? 'A partir de ' +
        PG_MESES[m.mes] +
        ' não há entrada lançada, e as contas continuam. Se a renda continua, lance-a como fixa e o gráfico acompanha.'
      : 'Faltam <b class="neg valor-mascarado">' +
        pgEsc(pgRedondo(quanto)) +
        '</b>' +
        (marca ? ': ' + pgEsc(marca.itens[0]) + '.' : '.') +
        (falta === 1 && hoje.sobra >= quanto
          ? ' A sobra de ' + PG_MESES[hoje.mes] + ' cobre, se ficar guardada.'
          : '') +
        (depois && falta < s.length - 1
          ? ' De ' + PG_MESES[s[falta + 1].mes] + ' em diante sobra todo mês.'
          : '');
  }
  var chave =
    p.normal.qtd > 0
      ? '<button type="button" class="pg-chave" role="switch" aria-checked="' +
        p.contar +
        '" onclick="pgProxDia(' +
        !p.contar +
        ')"><span class="pg-linha-nm">Contar o dia a dia<small>' +
        (p.contar
          ? 'o seu normal: <b class="valor-mascarado">' +
            pgEsc(pgRedondo(p.normal.dia)) +
            '</b> por mês'
          : 'desligado: só o que já está lançado') +
        '</small></span><span class="pg-chave-trilho" aria-hidden="true"><i></i></span></button>'
      : '<p class="ln-nota pg-hero-nota">Só o que já está lançado: o dia a dia entra na conta quando houver um mês de histórico.</p>';
  var renda = '';
  if (parou > -1 && typeof projLancarEntradaFixa === 'function')
    renda =
      (semEntrada
        ? ''
        : '<p class="pg-sub pg-renda">A partir de ' +
          PG_MESES[s[parou].mes] +
          (s[parou].ano !== hoje.ano ? '/' + String(s[parou].ano).slice(-2) : '') +
          ' não há entrada lançada.</p>') +
      '<button type="button" class="ln-bt o ln-largo pg-renda-bt" onclick="projLancarEntradaFixa()">Lançar entrada fixa</button>';
  return (
    '<section class="mi-card pg-hero ' +
    cls +
    '" aria-labelledby="pgProxTit"><h2 class="pg-rot" id="pgProxTit">Vai faltar dinheiro?</h2><p class="pg-hero-tit">' +
    pgEsc(tit) +
    '</p>' +
    (txt ? '<p class="pg-frase">' + txt + '</p>' : '') +
    renda +
    chave +
    '</section>'
  );
}

function pgProxDia(on) {
  pgGravar(PG_CHAVE_DIA, !!on);
  if (_pg.prox) pgProxRender(_pg.prox.d);
}

/** As colunas da sobra de cada mês, com o zero no meio e o que muda numerado. */
function pgProxColunasHtml() {
  var p = _pg.prox;
  var s = p.serie;
  var sim = _pg.proxSim;
  var vals = s.map(function (x, i) {
    return sim ? x.sobra - pgProxSimEfeito(i) : x.sobra;
  });
  var maxPos = Math.max.apply(
    null,
    vals
      .map(function (v) {
        return Math.max(0, v);
      })
      .concat([1])
  );
  var maxNeg = Math.max.apply(
    null,
    vals
      .map(function (v) {
        return Math.max(0, -v);
      })
      .concat([0])
  );
  var H = 112;
  var hPos = maxNeg > 0 ? Math.round((H * maxPos) / (maxPos + maxNeg)) : H;
  hPos = Math.max(hPos, 48);
  var hNeg = maxNeg > 0 ? Math.max(24, H - hPos) : 0;
  var escala = Math.max(maxPos, maxNeg);
  var passo = s.length > 24 ? 6 : s.length > 12 ? 3 : 1;
  var cols = vals
    .map(function (v, i) {
      var x = s[i];
      var marca = p.marcas.find(function (m) {
        return m.i === i;
      });
      var alt = Math.max(2, Math.round((Math.abs(v) / escala) * (v >= 0 ? hPos : hNeg || hPos)));
      if (v >= 0) alt = Math.min(alt, hPos);
      else alt = Math.min(alt, hNeg);
      var rot = i % passo === 0 ? PG_MESES_CURTOS[x.mes] : '';
      return (
        '<button type="button" class="pg-col' +
        (i === _pg.proxSel ? ' sel' : '') +
        (v < -0.5 ? ' neg' : '') +
        (i === 0 ? ' hoje' : '') +
        (sim && pgProxSimEfeito(i) > 0 ? ' sim' : '') +
        '" onclick="pgProxMes(' +
        i +
        ')" aria-label="' +
        PG_MESES[x.mes] +
        ' de ' +
        x.ano +
        ': ' +
        (v < 0 ? 'faltam ' : 'sobram ') +
        pgEsc(pgRedondo(Math.abs(v))) +
        '"><span class="pg-col-marca">' +
        (marca ? '<b>' + marca.n + '</b>' : '') +
        '</span><span class="pg-col-cima" style="height:' +
        hPos +
        'px">' +
        (v >= 0 ? '<i style="height:' + alt + 'px"></i>' : '') +
        '</span><span class="pg-col-baixo" style="height:' +
        hNeg +
        'px">' +
        (v < 0 ? '<i style="height:' + alt + 'px"></i>' : '') +
        '</span><span class="pg-col-m">' +
        rot +
        '</span></button>'
      );
    })
    .join('');
  return '<div class="pg-cols' + (s.length > 12 ? ' longo' : '') + '">' + cols + '</div>';
}

function pgProxGraficoHtml() {
  var p = _pg.prox;
  var marcas = p.marcas
    .map(function (m) {
      var x = p.serie[m.i];
      return (
        '<button type="button" class="pg-marca" onclick="pgProxMes(' +
        m.i +
        ')"><b>' +
        m.n +
        '</b><span><strong>' +
        PG_MESES_CURTOS[x.mes] +
        (x.ano !== p.serie[0].ano ? '/' + String(x.ano).slice(-2) : '') +
        '</strong> · ' +
        pgEsc(m.itens[0]) +
        (m.itens.length > 1 ? ' e mais ' + (m.itens.length - 1) : '') +
        '</span><em class="valor-mascarado ' +
        (m.valor < 0 ? 'neg' : 'ok') +
        '">' +
        pgEsc(pgSinal(m.valor)) +
        '</em></button>'
      );
    })
    .join('');
  var sim = _pg.proxSim
    ? '<p class="pg-sim-leg"><span aria-hidden="true"></span>Com ' +
      pgEsc(pgRedondo(_pg.proxSim.valor)) +
      ' em ' +
      _pg.proxSim.parcelas +
      'x a partir de ' +
      PG_MESES[p.serie[_pg.proxSim.inicio].mes] +
      ' <button type="button" class="mi-link" onclick="pgProxTirarSim()">Tirar do gráfico</button></p>'
    : '';
  var ult = p.serie[p.serie.length - 1];
  var corte = p.cortado
    ? '<p class="ln-nota pg-corte">Depois de ' +
      PG_MESES[ult.mes] +
      '/' +
      String(ult.ano).slice(-2) +
      ' não há nada lançado, então a conta para aí.' +
      (ult.entra > 0.005 && p.parou === -1 && typeof projLancarEntradaFixa === 'function'
        ? ' Se a renda se repete, lance-a como fixa e a conta segue.</p><button type="button" class="ln-bt o ln-largo pg-renda-bt" onclick="projLancarEntradaFixa()">Lançar entrada fixa</button>'
        : '</p>')
    : '';
  return (
    '<section class="mi-card ln-sec pg-graf" id="pgProxGraf" aria-labelledby="pgCadaTit"><h2 class="ln-sec-tit" id="pgCadaTit">Quanto sobra em cada mês</h2><p class="pg-sub">Toque num mês para ver a conta dele.</p>' +
    pgProxColunasHtml() +
    corte +
    sim +
    (marcas ? '<div class="pg-marcas">' + marcas + '</div>' : '') +
    pgProxDetalheHtml() +
    '</section>'
  );
}

function pgProxSimEfeito(i) {
  var sim = _pg.proxSim;
  if (!sim) return 0;
  return i >= sim.inicio && i < sim.inicio + sim.parcelas ? sim.valor / sim.parcelas : 0;
}

function pgProxDetalheHtml() {
  var p = _pg.prox;
  var i = _pg.proxSel;
  if (i < 0 || !p.serie[i]) return '';
  var x = p.serie[i];
  var v = x.sobra - pgProxSimEfeito(i);
  var linha = function (rot, val, cls) {
    return val > 0.005
      ? '<div class="pg-linha"><span class="pg-linha-nm">' +
          rot +
          '</span><b class="valor-mascarado ' +
          (cls || '') +
          '">' +
          pgEsc((cls === 'ok' ? '+' : '−') + pgRedondo(val).replace('−', '')) +
          '</b></div>'
      : '';
  };
  var ant = p.serie[i - 1];
  var marca = p.marcas.find(function (m) {
    return m.i === i;
  });
  var dif =
    marca && ant
      ? '<p class="pg-sub pg-dif">Diferente de ' +
        PG_MESES[ant.mes] +
        ': ' +
        pgEsc(marca.itens.join('; ')) +
        ' (<b class="valor-mascarado ' +
        (marca.valor < 0 ? 'neg' : 'ok') +
        '">' +
        pgEsc(pgSinal(marca.valor)) +
        '</b>).</p>'
      : '';
  return (
    '<div class="pg-conta"><div class="pg-conta-topo"><span>' +
    pgCapitalizar(PG_MESES[x.mes]) +
    '/' +
    String(x.ano).slice(-2) +
    '</span><b class="valor-mascarado ' +
    (v < -0.5 ? 'neg' : 'ok') +
    '">' +
    (v < -0.5 ? 'faltam ' : 'sobram ') +
    pgEsc(pgRedondo(Math.abs(v))) +
    '</b></div>' +
    linha('Entra', x.entra, 'ok') +
    linha('Contas fixas e parcelas', x.fixas) +
    linha(i === 0 ? 'Dia a dia lançado até agora' : 'Compras já lançadas', x.dia) +
    linha('Aportes e sonhos', x.guardar) +
    linha('Dia a dia, pelo seu normal', x.estimado) +
    linha('A compra simulada', pgProxSimEfeito(i)) +
    dif +
    '<div class="pg-bts2"><button type="button" class="ln-bt o" onclick="pgProxVerLancamentos(' +
    i +
    ')">Ver lançamentos</button><button type="button" class="ln-bt o" onclick="pgProxVerInicio(' +
    i +
    ')">Ver no Início</button></div>' +
    // O simulador do computador: compra (à vista ou parcelada) ou entrada
    // neste mês, sem gravar nada.
    (typeof projSimAbrir === 'function'
      ? '<button type="button" class="mi-link ln-centro pg-sim" onclick="projSimAbrir(' +
        (i + (p.desde || 0)) +
        ')">E se eu comprar ou receber algo em ' +
        PG_MESES[x.mes] +
        '?</button>'
      : '') +
    '</div>'
  );
}

function pgProxMes(i) {
  _pg.proxSel = _pg.proxSel === i ? -1 : i;
  var g = document.getElementById('pgProxGraf');
  if (!g || !_pg.prox) return;
  g.outerHTML = pgProxGraficoHtml();
}

/** Vai ao mês i (na visão do Início) e abre a página pedida. */
function _pgIrAoMes(i, vista) {
  var p = _pg.prox;
  if (!p || !p.serie[i] || typeof visaoMes === 'undefined') return;
  var x = p.serie[i];
  var delta = x.ano * 12 + x.mes - (visaoAno * 12 + visaoMes);
  _pg.proxSel = -1;
  pgIr(vista);
  if (delta && typeof mudarMesVisao === 'function') mudarMesVisao(delta);
}

function pgProxVerLancamentos(i) {
  _pgIrAoMes(i, 'extrato');
}

function pgProxVerInicio(i) {
  _pgIrAoMes(i, 'resumo');
}

function pgProxJuntaHtml() {
  var s = _pg.prox.serie;
  var tot = s.reduce(function (a, x) {
    return a + x.sobra;
  }, 0);
  var fim = s[s.length - 1];
  return (
    '<section class="mi-card ln-sec pg-junta" aria-labelledby="pgJuntaTit"><h2 class="pg-rot" id="pgJuntaTit">Juntando tudo até ' +
    PG_MESES[fim.mes] +
    '/' +
    String(fim.ano).slice(-2) +
    '</h2><p class="pg-junta-v valor-mascarado' +
    (tot < 0 ? ' neg' : '') +
    '">' +
    pgEsc(pgRedondo(tot)) +
    '</p><p class="pg-sub">uns <b class="valor-mascarado">' +
    pgEsc(pgRedondo(tot / s.length)) +
    '</b> por mês' +
    (_pg.prox.contar ? ', se o dia a dia ficar no normal' : ', só com o que já está lançado') +
    '</p></section>'
  );
}

function pgProxQuandoHtml() {
  var q = _pg.quando;
  return (
    '<section class="mi-card ln-sec pg-quando" aria-labelledby="pgQuandoTit"><h2 class="ln-sec-tit" id="pgQuandoTit">Quando dá?</h2><p class="pg-sub">Diga quanto custa o que você quer. O app diz o mês, juntando ou parcelando.</p>' +
    '<form class="ln-posso pg-quando-campo" onsubmit="pgProxQuando(event)" autocomplete="off"><span class="ln-posso-rs">R$</span><input type="text" inputmode="decimal" id="pgQuandoValor" placeholder="quanto custa?" aria-label="Quanto custa" value="' +
    (q ? pgEsc(pgMoeda(q.valor).replace('R$', '').trim()) : '') +
    '"><button type="submit" class="ln-bt f">Ver</button></form>' +
    (q ? pgProxRespostaHtml(q) : '') +
    '</section>'
  );
}

function pgProxQuando(ev) {
  if (ev && ev.preventDefault) ev.preventDefault();
  var campo = document.getElementById('pgQuandoValor');
  var P = typeof window !== 'undefined' ? window.AppliqueiParserLancamento : null;
  var txt = campo ? campo.value : '';
  var v =
    P && P.lerNumeroBR
      ? P.lerNumeroBR(txt)
      : parseFloat(String(txt).replace(/\./g, '').replace(',', '.'));
  if (!(v > 0) || !_pg.prox) {
    _pg.quando = null;
  } else {
    var r = pgQuandoDa(
      _pg.prox.serie.map(function (x) {
        return x.sobra;
      }),
      v,
      10
    );
    _pg.quando = r;
  }
  var sec = document.querySelector('#mobDRE .pg-quando');
  if (sec) sec.outerHTML = pgProxQuandoHtml();
}

function pgProxRespostaHtml(q) {
  var s = _pg.prox.serie;
  var rot = function (i) {
    var x = s[i];
    return PG_MESES[x.mes] + (x.ano !== s[0].ano ? '/' + String(x.ano).slice(-2) : '');
  };
  var j = q.juntando;
  var sonhos = typeof _linSonhosAtivos === 'function' ? _linSonhosAtivos() : [];
  var semPlano = sonhos.filter(function (x) {
    return !x.planoVinculado;
  });
  var junta =
    j.idx > -1
      ? '<div class="pg-resp ok"><p class="pg-rot">Juntando</p><p class="pg-resp-tit">' +
        (j.idx === 0 ? 'Dá este mês' : 'Dá em ' + pgEsc(rot(j.idx))) +
        '</p><p class="pg-sub">Guardando <b class="valor-mascarado">' +
        pgEsc(pgRedondo(j.porMes)) +
        '</b> por mês.' +
        (semPlano.length
          ? ' ' +
            (semPlano.length === 1
              ? pgEsc(semPlano[0].nome || 'O seu sonho') + ' fica parado até lá.'
              : 'Os seus sonhos ficam parados até lá.')
          : '') +
        '</p><button type="button" class="ln-bt f ln-largo" onclick="pgProxCriarSonho()">Criar como sonho</button></div>'
      : '<div class="pg-resp"><p class="pg-rot">Juntando</p><p class="pg-resp-tit">Não dá até ' +
        pgEsc(rot(s.length - 1)) +
        '</p><p class="pg-sub">Nesse ritmo, as sobras não chegam no valor dentro do período.</p></div>';
  var pc = q.parcelado;
  var cab =
    '<p class="pg-rot">Em ' +
    pc.parcelas +
    'x de <span class="valor-mascarado">' +
    pgEsc(pgRedondo(pc.parcela)) +
    '</span> no cartão</p>';
  var parc;
  if (pc.inicio > -1) {
    var porQue = '';
    if (pc.inicio > 1 && pc.trava > -1) {
      var m = _pg.prox.marcas.find(function (x) {
        return x.i === pc.trava && x.valor < 0;
      });
      porQue =
        ' Em ' +
        pgEsc(rot(pc.trava)) +
        ', não' +
        (m ? ': ' + pgEsc(m.itens[0]) + '.' : ': a sobra não cobre a parcela.');
    }
    parc =
      '<div class="pg-resp">' +
      cab +
      '<p class="pg-resp-tit">' +
      (pc.inicio === 1 ? 'Cabe já no mês que vem' : 'Cabe a partir de ' + pgEsc(rot(pc.inicio))) +
      '</p><p class="pg-sub">Sobram pelo menos <b class="valor-mascarado">' +
      pgEsc(pgRedondo(pc.folga)) +
      '</b> por mês com a parcela.' +
      porQue +
      '</p><button type="button" class="ln-bt o ln-largo" onclick="pgProxVerNoGrafico()">Ver no gráfico</button></div>';
  } else
    parc =
      '<div class="pg-resp">' +
      cab +
      '<p class="pg-resp-tit">Não cabe nesse ritmo</p><p class="pg-sub">Em algum mês a parcela passa do que sobra.</p></div>';
  return '<div class="pg-resps">' + junta + parc + '</div>';
}

function pgProxCriarSonho() {
  var q = _pg.quando;
  if (!q || typeof abrirCadastroSonho !== 'function') return;
  abrirCadastroSonho();
  var campo = document.getElementById('sonhoValorTotal');
  if (campo && typeof setValorBRLInput === 'function') setValorBRLInput(campo, q.valor);
  var prazo = document.getElementById('sonhoPrazo');
  if (prazo && q.juntando.idx > -1) prazo.value = String(Math.max(1, q.juntando.idx + 1));
}

function pgProxVerNoGrafico() {
  var q = _pg.quando;
  if (!q || q.parcelado.inicio < 0) return;
  _pg.proxSim = { valor: q.valor, parcelas: q.parcelado.parcelas, inicio: q.parcelado.inicio };
  _pg.proxSel = q.parcelado.inicio;
  var g = document.getElementById('pgProxGraf');
  if (g) {
    g.outerHTML = pgProxGraficoHtml();
    g = document.getElementById('pgProxGraf');
    if (g && typeof g.scrollIntoView === 'function') {
      try {
        g.scrollIntoView({ block: 'start', behavior: 'smooth' });
      } catch (_e) {}
    }
  }
}

function pgProxTirarSim() {
  _pg.proxSim = null;
  var g = document.getElementById('pgProxGraf');
  if (g) g.outerHTML = pgProxGraficoHtml();
}

function pgProxSonhosHtml() {
  var sonhos = typeof _linSonhosAtivos === 'function' ? _linSonhosAtivos() : [];
  if (!sonhos.length) return '';
  var s = _pg.prox.serie;
  var futuros = s.slice(1);
  var nm = _pg.prox.normal;
  // Sem nada lançado à frente, a média dos meses que vêm seria zero e todo
  // sonho "não chegaria". Aí vale a sobra dos últimos meses, e a frase diz.
  var media;
  var deOnde;
  if (futuros.length) {
    media =
      futuros.reduce(function (a, x) {
        return a + x.sobra;
      }, 0) / futuros.length;
    deOnde = 'A sobra média de ';
  } else if (nm && nm.qtd) {
    media = nm.entrou - nm.fixas - nm.dia - nm.guardou;
    deOnde = 'Nada lançado à frente, então vale a sobra dos últimos meses: ';
  } else return '';
  var hojeK = s[0].ano * 12 + s[0].mes;
  var r = pgSonhosRitmo(sonhos, media, hojeK).slice(0, 4);
  var linhas = r
    .map(function (x) {
      var prazo = x.prazoK != null ? pgDoIndice(x.prazoK) : null;
      var chega = x.chegaK != null ? pgDoIndice(x.chegaK) : null;
      var cls = x.atraso == null ? '' : x.atraso <= 0 ? 'ok' : x.atraso < 12 ? 'amb' : 'neg';
      return (
        '<div class="pg-linha pg-sonho"><span class="pg-linha-nm">' +
        pgEsc(x.nome) +
        '<small>' +
        (prazo ? 'prazo ' + pgMesAno(prazo.mes, prazo.ano) : 'sem prazo') +
        '</small></span><span class="pg-sonho-dir"><b>' +
        (x.noPlano
          ? 'no plano'
          : chega
            ? 'chega ' + pgMesAno(chega.mes, chega.ano)
            : 'não chega nesse ritmo') +
        '</b>' +
        (x.atraso != null && !x.noPlano
          ? '<small class="' + cls + '">' + pgAtrasoTxt(x.atraso) + '</small>'
          : '') +
        (x.noPlano ? '<small class="ok">já entra todo mês</small>' : '') +
        '</span></div>'
      );
    })
    .join('');
  return (
    '<section class="mi-card ln-sec pg-sonhos" aria-labelledby="pgSonhosTit"><h2 class="ln-sec-tit" id="pgSonhosTit">Seus sonhos nesse ritmo</h2><p class="pg-sub">' +
    deOnde +
    '<b class="valor-mascarado">' +
    pgEsc(pgRedondo(media)) +
    '</b> por mês, um sonho de cada vez.</p>' +
    linhas +
    '<button type="button" class="mi-link" onclick="mobIrPara(\'meus_sonhos\')">Rever os prazos <i class="ph ph-caret-right" aria-hidden="true"></i></button></section>'
  );
}

// ════════════════════════════════════════════════════════════
// 8. LANÇAMENTOS — a página
// ════════════════════════════════════════════════════════════

/** O tipo do extrato bate com o filtro? 'saida' e 'guarda' juntam dois tipos. */
function pgTipoBate(ativo, tipo) {
  if (!ativo || ativo === 'todos') return true;
  if (ativo === 'saida') return tipo === 'despesa' || tipo === 'cartao';
  if (ativo === 'guarda') return tipo === 'investimento' || tipo === 'sonho';
  return tipo === ativo;
}

/** O topo do extrato no celular (os totais chegam de atualizarTelaControle). */
function pgLancRender(t) {
  var alvo = document.getElementById('mobExtResumo');
  if (!alvo || !t) return;
  // "Limpar filtros" e os atalhos de outras telas mexem no tipo e na busca.
  if (typeof extratoTipoAtivo !== 'undefined') _pg.lancTipo = extratoTipoAtivo || 'todos';
  if (_pg.busca && typeof extratoBusca !== 'undefined' && !extratoBusca) {
    _pg.busca = '';
    _pg.buscaR = null;
    var campo = document.getElementById('pgBuscaTxt');
    if (campo) campo.value = '';
  }
  var mes = typeof visaoMes !== 'undefined' ? visaoMes : new Date().getMonth();
  var ano = typeof visaoAno !== 'undefined' ? visaoAno : new Date().getFullYear();
  var hoje = pgHojeYmd();
  var mesStr = ano + '-' + String(mes + 1).padStart(2, '0');
  var quando =
    hoje.slice(0, 7) < mesStr ? 'futuro' : hoje.slice(0, 7) > mesStr ? 'passado' : 'agora';

  // O previsto (dias depois de hoje) mora na linha do mês, no Início.
  var lista = document.getElementById('extratoUnificado');
  var nPrev = { contas: 0, entradas: 0 };
  var nFeitos = 0;
  // A conta do mês soma o mês inteiro; o que vence depois de hoje vem
  // marcado (prev) para a frase dizer quanto ainda vai entrar e sair.
  var itensMes = [];
  if (lista) {
    lista.querySelectorAll('.ext-dia').forEach(function (g) {
      var prev = quando === 'agora' && g.dataset.extDia > hoje;
      if (prev) g.setAttribute('data-pg-previsto', '1');
      else g.removeAttribute('data-pg-previsto');
      g.querySelectorAll('.extrato-item').forEach(function (el) {
        if (el.classList.contains('ext-fatura-linha')) return;
        if (prev) {
          if (el.dataset.extTipo === 'receita') nPrev.entradas++;
          else nPrev.contas++;
        } else nFeitos++;
        itensMes.push({
          tipo: el.dataset.extTipo,
          valor: Math.abs(pgN(el.dataset.extValor)),
          fixo: el.dataset.extFixo || '',
          externo: el.dataset.extExterno === '1',
          prev: prev,
        });
      });
    });
    pgLancFaturasMais(lista);
  }

  var ultimoDia = new Date(ano, mes + 1, 0).getDate();
  var sub =
    quando === 'agora'
      ? 'Do dia 1 até hoje · ' + nFeitos + (nFeitos === 1 ? ' lançamento' : ' lançamentos')
      : quando === 'futuro'
        ? PG_MESES[mes] + ' ainda não começou: tudo aqui é previsto'
        : nFeitos + (nFeitos === 1 ? ' lançamento' : ' lançamentos') + ' no mês';

  var arr = pgArrumar(pgTransacoes(), mes, ano, { dispensados: pgLer(PG_CHAVE_REPETIDO) || {} });
  _pg.arrumar = arr;
  var nSem = arr.semCategoria.length;
  var nRep = arr.repetidos.length;
  var arrumar =
    nSem || nRep
      ? '<button type="button" class="pg-arrumar" onclick="pgLancArrumar()"><span class="pg-linha-nm">Para arrumar<small>' +
        [
          nSem ? nSem + ' sem categoria' : '',
          nRep ? nRep + (nRep === 1 ? ' pode estar repetido' : ' podem estar repetidos') : '',
        ]
          .filter(Boolean)
          .join(' · ') +
        '</small></span><span class="ln-bt o">Arrumar</span></button>'
      : '';
  var nPrevTot = nPrev.contas + nPrev.entradas;
  var previstos =
    nPrevTot && quando === 'agora'
      ? '<button type="button" class="pg-previstos" onclick="linIrPara(\'resumo\')"><span class="pg-linha-nm">Até o dia ' +
        ultimoDia +
        ': ' +
        [
          nPrev.contas ? nPrev.contas + (nPrev.contas === 1 ? ' conta' : ' contas') : '',
          nPrev.entradas ? nPrev.entradas + (nPrev.entradas === 1 ? ' entrada' : ' entradas') : '',
        ]
          .filter(Boolean)
          .join(' e ') +
        '<small>estão na linha do mês, no Início</small></span><i class="ph ph-caret-right" aria-hidden="true"></i></button>'
      : '';

  alvo.innerHTML =
    '<div class="pg-lanc-topo">' +
    '<div class="pg-lanc-cab"><span class="pg-sub">' +
    pgEsc(sub) +
    '</span><button type="button" class="mi-link" onclick="abrirFolhaFiltros()"><i class="ph ph-sliders-horizontal" aria-hidden="true"></i> Filtros</button></div>' +
    pgContaHtml(pgContaSomar(itensMes), quando, mes, ultimoDia) +
    arrumar +
    previstos +
    '</div>' +
    '<div id="pgBuscaBloco" class="pg-busca-bloco">' +
    pgBuscaBlocoHtml() +
    '</div>';
  var ctl = document.getElementById('controle');
  if (ctl) ctl.classList.toggle('pg-buscando', !!_pg.busca);
}

/** Fatura com muitas compras: as 4 primeiras e "Mais N compras". */
function pgLancFaturasMais(lista) {
  lista.querySelectorAll('.ext-fatura').forEach(function (f) {
    var itens = f.querySelectorAll('.ext-fatura-itens > .extrato-item');
    var caixa = f.querySelector('.ext-fatura-itens');
    if (!caixa || itens.length <= 5 || caixa.querySelector('.pg-fat-mais')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'pg-fat-mais';
    b.textContent = 'Mais ' + (itens.length - 4) + ' compras';
    b.onclick = function (ev) {
      ev.stopPropagation();
      f.classList.add('pg-todas');
    };
    caixa.appendChild(b);
  });
}

function pgLancTile(tipo) {
  _pg.lancTipo = _pg.lancTipo === tipo ? 'todos' : tipo;
  if (typeof extratoTipoAtivo !== 'undefined') extratoTipoAtivo = _pg.lancTipo;
  document.querySelectorAll('.ext-tab').forEach(function (b, i) {
    var oc = b.getAttribute('onclick') || '';
    b.classList.toggle(
      'on',
      _pg.lancTipo === 'todos' ? i === 0 : oc.indexOf("'" + _pg.lancTipo + "'") > -1
    );
  });
  pgLancTilesSync();
  if (typeof aplicarFiltrosExtrato === 'function') aplicarFiltrosExtrato();
}

/** Fixo ou variável: o segundo filtro da conta do mês (toque de novo tira). */
function pgLancFixo(qual) {
  if (typeof extratoFixoAtivo === 'undefined') return;
  extratoFixoAtivo = extratoFixoAtivo === qual ? '' : qual;
  pgLancTilesSync();
  if (typeof aplicarFiltrosExtrato === 'function') aplicarFiltrosExtrato();
}

/** Os blocos acompanham o tipo escolhido fora deles (Filtros → Tipo, etiqueta). */
function pgLancTilesSync() {
  if (typeof extratoTipoAtivo === 'undefined') return;
  _pg.lancTipo = extratoTipoAtivo || 'todos';
  var fx = typeof extratoFixoAtivo !== 'undefined' ? extratoFixoAtivo : '';
  // Com a conta filtrando, os dias que ainda vêm também aparecem: a lista
  // precisa somar o valor da linha tocada.
  var ctl = document.getElementById('controle');
  if (ctl) ctl.classList.toggle('pg-filtrando', _pg.lancTipo !== 'todos' || !!fx);
  document.querySelectorAll('#mobExtResumo [data-pg-tipo]').forEach(function (b) {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-pg-tipo') === _pg.lancTipo));
  });
  document.querySelectorAll('#mobExtResumo [data-pg-fixo]').forEach(function (b) {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-pg-fixo') === fx));
  });
}

// ---- A conta do mês ----

/**
 * Soma os lançamentos na ordem do dinheiro: entrou; saiu (despesas e cartão,
 * cada um em fixo e variável); guardou (investimentos e sonhos); sobrou.
 * O aporte feito direto na corretora não saiu do caixa: fica fora do guardou
 * e do sobrou, como em calcularResumoMes. Pura.
 * itens: [{ tipo, valor (positivo), fixo: 'fixo'|'variavel'|'', externo, prev }]
 * prevEntra / prevSai: a parte que ainda vence (prev), para a frase.
 */
function pgContaSomar(itens) {
  var d = {
    entrou: 0,
    desp: 0,
    despFixo: 0,
    cartao: 0,
    cartaoFixo: 0,
    inv: 0,
    invExterno: 0,
    sonhos: 0,
    prevEntra: 0,
    prevSai: 0,
  };
  (itens || []).forEach(function (it) {
    if (!it) return;
    var v = Math.abs(pgN(it.valor));
    if (it.prev && !it.externo) {
      if (it.tipo === 'receita') d.prevEntra += v;
      else d.prevSai += v;
    }
    if (it.tipo === 'receita') d.entrou += v;
    else if (it.tipo === 'despesa') {
      d.desp += v;
      if (it.fixo === 'fixo') d.despFixo += v;
    } else if (it.tipo === 'cartao') {
      d.cartao += v;
      if (it.fixo === 'fixo') d.cartaoFixo += v;
    } else if (it.tipo === 'sonho') d.sonhos += v;
    else if (it.tipo === 'investimento') {
      if (it.externo) d.invExterno += v;
      else d.inv += v;
    }
  });
  d.saiu = d.desp + d.cartao;
  d.fixo = d.despFixo + d.cartaoFixo;
  d.variavel = d.saiu - d.fixo;
  d.guardou = d.inv + d.sonhos;
  d.sobrou = d.entrou - d.saiu - d.guardou;
  return d;
}

/** O sonho que mais pede por mês, quando nada foi guardado para sonhos. */
function pgContaSonhoPede() {
  var ativos = typeof _linSonhosAtivos === 'function' ? _linSonhosAtivos() : [];
  var melhor = null;
  ativos.forEach(function (s) {
    var pede = typeof _linSonhoPede === 'function' ? _linSonhoPede(s) : 0;
    if (pede > 0.005 && (!melhor || pede > melhor.pede)) melhor = { s: s, pede: pede };
  });
  return melhor;
}

function _pgContaPrazo(s) {
  var f = s && s.dataFim ? String(s.dataFim) : '';
  var m = f.match(/^(\d{4})-(\d{2})/);
  if (!m) return '';
  return ' até ' + PG_MESES[Number(m[2]) - 1].slice(0, 3).toLowerCase() + '/' + m[1].slice(2);
}

function pgContaHtml(d, quando, mes, ultimoDia) {
  if (!d || d.entrou + d.saiu + d.guardou + d.invExterno < 0.005) return '';
  // O mês que já fechou fala no passado; o de hoje e os próximos, no presente,
  // porque somam também o que ainda vence até o fim do mês.
  var passado = quando === 'passado';
  var rot = passado
    ? { e: 'Entrou', s: 'Saiu', g: 'Guardou', o: d.sobrou < 0 ? 'Faltou' : 'Sobrou' }
    : { e: 'Entra', s: 'Sai', g: 'Guarda', o: d.sobrou < 0 ? 'Falta' : 'Sobra' };
  var R = function (v) {
    return '<b class="valor-mascarado">' + pgEsc(pgRedondo(v)) + '</b>';
  };
  var nomeMes = PG_MESES[mes] || '';
  var frase =
    (passado
      ? 'Entrou ' + R(d.entrou) + ', saiu ' + R(d.saiu)
      : 'Em ' + nomeMes.toLowerCase() + ' entram ' + R(d.entrou) + ', saem ' + R(d.saiu)) +
    (d.guardou > 0.005
      ? (passado ? ' e você guardou ' : ' e você guarda ') + R(d.guardou) + '. '
      : '. ') +
    '<strong>' +
    (d.sobrou < 0
      ? (passado ? 'Faltaram ' : 'Devem faltar ') + R(-d.sobrou)
      : (passado ? 'Sobraram ' : 'Devem sobrar ') + R(d.sobrou)) +
    '.</strong>';
  if (quando === 'agora' && (d.prevEntra > 0.005 || d.prevSai > 0.005))
    frase +=
      '<small class="pg-cm-prev">Conta com ' +
      [
        d.prevEntra > 0.005 ? R(d.prevEntra) + ' que ainda vai entrar' : '',
        d.prevSai > 0.005 ? R(d.prevSai) + ' que ainda vai sair' : '',
      ]
        .filter(Boolean)
        .join(' e ') +
      ' até o dia ' +
      ultimoDia +
      '.</small>';
  var fechada = !!pgLer(PG_CHAVE_CONTA);
  var cab =
    '<div class="pg-cm-cab"><h2 class="ln-sec-tit" id="pgContaTit">A conta do mês</h2>' +
    '<button type="button" class="mi-link" aria-expanded="' +
    !fechada +
    '" aria-controls="pgContaCorpo" onclick="pgContaAlternar()">' +
    (fechada ? 'Abrir' : 'Recolher') +
    ' <i class="ph ph-caret-' +
    (fechada ? 'down' : 'up') +
    '" aria-hidden="true"></i></button></div><p class="pg-sub pg-cm-frase">' +
    frase +
    '</p>';
  if (fechada)
    return '<section class="mi-card pg-cm" aria-labelledby="pgContaTit">' + cab + '</section>';

  var sel = _pg.lancTipo;
  var lin = function (k, nome, v, o) {
    o = o || {};
    return (
      '<button type="button" class="pg-cm-lin' +
      (o.filho ? ' fi' : '') +
      '" data-pg-tipo="' +
      k +
      '" aria-pressed="' +
      (sel === k) +
      '" onclick="pgLancTile(\'' +
      k +
      '\')"><span class="pg-linha-nm">' +
      nome +
      (o.sub ? '<small>' + o.sub + '</small>' : '') +
      '</span><b class="valor-mascarado ' +
      (o.cls || '') +
      '">' +
      pgEsc((o.sinal || '') + pgMoeda(v)) +
      '</b><i class="ph ph-caret-right" aria-hidden="true"></i>' +
      (o.fv
        ? '<small class="pg-cm-fv">fixo <b class="valor-mascarado">' +
          pgEsc(pgMoeda(o.fv[0])) +
          '</b> · variável <b class="valor-mascarado">' +
          pgEsc(pgMoeda(o.fv[1])) +
          '</b></small>'
        : '') +
      '</button>'
    );
  };
  var linhas = lin('receita', rot.e, d.entrou, { cls: 'ent', sinal: '+' });
  linhas += lin('saida', rot.s, d.saiu, { cls: 'sai', sinal: d.saiu > 0.005 ? '−' : '' });
  if (d.desp > 0.005)
    linhas += lin('despesa', 'Despesas', d.desp, {
      filho: 1,
      sub: 'pix, débito e boleto',
      fv: [d.despFixo, d.desp - d.despFixo],
    });
  if (d.cartao > 0.005)
    linhas += lin('cartao', 'Cartão', d.cartao, {
      filho: 1,
      sub: 'compras no cartão',
      fv: [d.cartaoFixo, d.cartao - d.cartaoFixo],
    });
  linhas += lin('guarda', rot.g, d.guardou, { cls: 'gua' });
  if (d.inv > 0.005 || d.invExterno > 0.005)
    linhas += lin('investimento', 'Investimentos', d.inv, {
      filho: 1,
      sub:
        d.invExterno > 0.005
          ? 'mais ' + pgRedondo(d.invExterno) + ' direto na corretora'
          : 'aportes do mês',
    });
  var pede = quando === 'agora' && d.sonhos < 0.005 ? pgContaSonhoPede() : null;
  if (d.sonhos > 0.005 || pede)
    linhas += lin('sonho', 'Sonhos', d.sonhos, {
      filho: 1,
      sub: d.sonhos > 0.005 ? 'guardado para sonhos' : 'nada guardado em ' + nomeMes.toLowerCase(),
    });
  if (pede)
    linhas +=
      '<div class="pg-cm-sonho"><span>' +
      pgEsc(pede.s.nome || 'Seu sonho') +
      ' pede <b class="valor-mascarado">' +
      pgEsc(pgRedondo(pede.pede)) +
      '</b> por mês' +
      pgEsc(_pgContaPrazo(pede.s)) +
      '.</span><button type="button" class="ln-bt o pg-cm-guardar" onclick="pgContaGuardarSonho(\'' +
      pgEsc(String(pede.s.id)) +
      "', " +
      Math.round(pede.pede * 100) / 100 +
      ')">Guardar</button></div>';
  linhas +=
    '<div class="pg-cm-lin tot"><span class="pg-linha-nm">' +
    rot.o +
    '</span><b class="valor-mascarado ' +
    (d.sobrou < 0 ? 'neg' : 'ent') +
    '">' +
    pgEsc(pgMoeda(Math.abs(d.sobrou))) +
    '</b><span></span></div>';

  var fixo = '';
  if (d.saiu > 0.005) {
    var pf = Math.round((d.fixo / d.saiu) * 100);
    var pv = 100 - pf;
    var fx = typeof extratoFixoAtivo !== 'undefined' ? extratoFixoAtivo : '';
    var bt = function (k, nome, p) {
      return (
        '<button type="button" class="ln-bt n pg-cm-fxbt ' +
        k +
        '" data-pg-fixo="' +
        k +
        '" aria-pressed="' +
        (fx === k) +
        '" onclick="pgLancFixo(\'' +
        k +
        '\')"><i aria-hidden="true"></i>' +
        nome +
        ' · ' +
        p +
        '%</button>'
      );
    };
    fixo =
      '<div class="pg-cm-fixo"><h3 class="pg-cm-h3">Quanto disso é fixo?</h3><p class="pg-sub">' +
      (d.fixo < 0.005
        ? 'Nada: tudo o que saiu varia, e é aí que dá para mexer.'
        : d.variavel < 0.005
          ? 'Tudo: ' + R(d.fixo) + ' vem todo mês.'
          : (pf > 50 ? 'Mais da metade: ' : '') +
            R(d.fixo) +
            ' vem todo mês. Os outros ' +
            R(d.variavel) +
            ' variam, e é neles que dá para mexer.') +
      '</p><div class="pg-cm-barra" role="img" aria-label="Fixo ' +
      pf +
      '%, variável ' +
      pv +
      '%"><span class="fixo" style="width:' +
      pf +
      '%"></span><span class="variavel" style="width:' +
      pv +
      '%"></span></div><div class="pg-bts">' +
      bt('fixo', 'Fixo', pf) +
      bt('variavel', 'Variável', pv) +
      '</div></div>';
  }
  return (
    '<section class="mi-card pg-cm" aria-labelledby="pgContaTit">' +
    cab +
    '<div id="pgContaCorpo" class="pg-cm-corpo" role="group" aria-label="Filtrar pela conta do mês">' +
    linhas +
    '</div>' +
    fixo +
    '</section>'
  );
}

/** Recolher deixa a conta em uma frase; o app lembra a escolha. */
function pgContaAlternar() {
  pgGravar(PG_CHAVE_CONTA, !pgLer(PG_CHAVE_CONTA));
  if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
}

/** Guardar para o sonho: o aporte já vem com o que o sonho pede por mês. */
function pgContaGuardarSonho(id, valor) {
  if (typeof abrirAporteSonho !== 'function') return;
  abrirAporteSonho(id);
  var campo = document.getElementById('aportesonhoValor');
  if (campo && valor > 0) {
    campo.value = pgMoeda(valor).replace(/^R\$\s?/, '');
  }
}

// ---- Para arrumar ----

function pgLancArrumar() {
  var a = _pg.arrumar;
  if (!a || typeof mobFolhaAbrir !== 'function') return;
  _pg.arrEscolha = {};
  a.semCategoria.forEach(function (x) {
    if (x.sugestao) _pg.arrEscolha[x.t.id] = x.sugestao.v;
  });
  pgLancArrumarPintar();
}

function pgLancArrumarPintar() {
  var a = _pg.arrumar;
  var mes = typeof visaoMes !== 'undefined' ? visaoMes : new Date().getMonth();
  var ano = typeof visaoAno !== 'undefined' ? visaoAno : new Date().getFullYear();
  var usadas = pgCategoriasMaisUsadas(pgTransacoes(), mes, ano, 3);
  var dia = function (t) {
    var d = pgDiaDe(t);
    return d ? ' · dia ' + Number(d.slice(8, 10)) : '';
  };
  var sem = a.semCategoria
    .slice(0, 8)
    .map(function (x) {
      var id = String(x.t.id);
      var opcoes = [];
      if (x.sugestao) opcoes.push(x.sugestao.v);
      usadas.forEach(function (s) {
        if (opcoes.indexOf(s) === -1 && opcoes.length < 3) opcoes.push(s);
      });
      var escolhida = _pg.arrEscolha[id];
      var chips = opcoes
        .map(function (s) {
          var on = escolhida === s;
          return (
            '<button type="button" class="pg-chip" aria-pressed="' +
            on +
            '" onclick="pgLancArrCat(\'' +
            pgEsc(id) +
            "','" +
            pgEsc(s) +
            '\')">' +
            (on ? '<i class="ph-bold ph-check" aria-hidden="true"></i>' : '') +
            pgEsc(pgRotuloCategoria(s)) +
            '</button>'
          );
        })
        .join('');
      var por =
        x.sugestao && x.sugestao.origem === 'historico'
          ? 'como das outras vezes'
          : x.sugestao
            ? '“' +
              pgEsc(pgNormalizar(x.t.descricao).split(' ')[0]) +
              '” costuma ser ' +
              pgEsc(pgRotuloCategoria(x.sugestao.v))
            : 'as que você mais usa';
      return (
        '<div class="pg-arr-it"><div class="pg-arr-topo"><span>' +
        pgEsc(x.t.descricao || 'Lançamento') +
        dia(x.t) +
        '</span><b class="valor-mascarado">' +
        pgEsc(pgMoeda(x.t.valor)) +
        '</b></div><p class="pg-sub">' +
        por +
        '</p><div class="ln-chips">' +
        chips +
        '<button type="button" class="pg-chip" onclick="pgLancArrOutra(\'' +
        pgEsc(id) +
        '\')">Outra…</button></div></div>'
      );
    })
    .join('');
  var rep = a.repetidos
    .slice(0, 5)
    .map(function (r) {
      return (
        '<div class="pg-arr-it"><div class="pg-arr-topo"><span>' +
        pgEsc(r.a.descricao || 'Lançamento') +
        ', 2 vezes' +
        dia(r.b) +
        '</span><b class="valor-mascarado">' +
        pgEsc(pgMoeda(r.b.valor)) +
        '</b></div><p class="pg-sub">mesmo nome, mesmo valor, mesmo dia</p><div class="pg-bts2"><button type="button" class="ln-bt o" onclick="pgLancApagar(\'' +
        pgEsc(String(r.b.id)) +
        '\')">Apagar a segunda</button><button type="button" class="ln-bt n" onclick="pgLancSaoDuas(\'' +
        pgEsc(r.chave) +
        '\')">São duas mesmo</button></div></div>'
      );
    })
    .join('');
  var nEsc = Object.keys(_pg.arrEscolha).filter(function (k) {
    return _pg.arrEscolha[k];
  }).length;
  var html =
    '<div class="mf-cab"><h3 class="mf-tit">Para arrumar</h3></div>' +
    (sem ? '<p class="pg-rot">Sem categoria · ' + a.semCategoria.length + '</p>' + sem : '') +
    (rep ? '<p class="pg-rot">Pode estar repetido · ' + a.repetidos.length + '</p>' + rep : '') +
    (sem
      ? '<button type="button" class="mf-btn1" onclick="pgLancArrSalvar()"' +
        (nEsc ? '' : ' disabled') +
        '>' +
        (nEsc === 1
          ? 'Salvar a categoria'
          : nEsc
            ? 'Salvar as ' + nEsc + ' categorias'
            : 'Escolha as categorias') +
        '</button>'
      : '') +
    '<button type="button" class="mf-btn2" onclick="mobFolhaFechar()">Fechar</button>';
  var painel = document.querySelector('#mobFolha .mob-folha-painel');
  if (painel && painel.dataset.pg === 'arrumar') {
    var rol = painel.scrollTop;
    painel.innerHTML = '<span class="mob-folha-alca" aria-hidden="true"></span>' + html;
    painel.scrollTop = rol;
    return;
  }
  mobFolhaAbrir(html, 'Para arrumar');
  painel = document.querySelector('#mobFolha .mob-folha-painel');
  if (painel) painel.dataset.pg = 'arrumar';
}

function pgLancArrCat(id, slug) {
  _pg.arrEscolha[id] = _pg.arrEscolha[id] === slug ? null : slug;
  pgLancArrumarPintar();
}

function pgLancArrOutra(id) {
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  if (typeof prepararEdicao === 'function') prepararEdicao(id);
}

function pgLancArrSalvar() {
  var lista = pgTransacoes();
  var n = 0;
  Object.keys(_pg.arrEscolha).forEach(function (id) {
    var slug = _pg.arrEscolha[id];
    if (!slug) return;
    var t = lista.find(function (x) {
      return String(x.id) === id;
    });
    if (!t) return;
    t.categoriaDespesa = slug;
    n++;
  });
  if (!n) return;
  if (typeof salvarTransacoes === 'function' && !salvarTransacoes({ flush: true })) return;
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  pgDepois();
  if (typeof mostrarToast === 'function')
    mostrarToast(n === 1 ? 'Categoria salva.' : n + ' categorias salvas.', 'sucesso');
}

function pgLancApagar(id) {
  if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  // A mesma porta do extrato: avulso sai na hora com "Desfazer"; série pergunta.
  if (typeof deletarTransacao === 'function') deletarTransacao(id);
}

function pgLancSaoDuas(chave) {
  var d = pgLer(PG_CHAVE_REPETIDO) || {};
  d[chave] = 1;
  pgGravar(PG_CHAVE_REPETIDO, d);
  if (_pg.arrumar)
    _pg.arrumar.repetidos = _pg.arrumar.repetidos.filter(function (r) {
      return r.chave !== chave;
    });
  if (_pg.arrumar && (_pg.arrumar.repetidos.length || _pg.arrumar.semCategoria.length))
    pgLancArrumarPintar();
  else if (typeof mobFolhaFechar === 'function') mobFolhaFechar();
  if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
}

// ---- Buscar ou lançar ----

/** O que foi escrito, lido como lançamento (sem valor, é só busca). */
function pgBuscaLer(texto) {
  var P = typeof window !== 'undefined' ? window.AppliqueiParserLancamento : null;
  if (!P || !texto || !/\d/.test(texto)) return null;
  var r = P.interpretar(texto, {
    hoje: new Date(),
    contas: typeof contas !== 'undefined' ? contas : [],
    cartoes: typeof linCartoesAtivos === 'function' ? linCartoesAtivos() : [],
    categorias: typeof _linCategoriasDoUsuario === 'function' ? _linCategoriasDoUsuario() : [],
  });
  if (!r || (!r.ok && r.motivo !== 'cartao_ambiguo')) return null;
  return r;
}

function pgBuscaDigitar(v) {
  var texto = String(v || '').trim();
  var r = pgBuscaLer(texto);
  _pg.buscaR = r;
  // "mercado 52,90" busca "mercado".
  _pg.busca = r && r.lanc ? r.lanc.descricao : texto;
  if (typeof filtrarExtratoPorBusca === 'function') filtrarExtratoPorBusca(_pg.busca);
  var ctl = document.getElementById('controle');
  if (ctl) ctl.classList.toggle('pg-buscando', !!texto);
  var bloco = document.getElementById('pgBuscaBloco');
  if (bloco) bloco.innerHTML = pgBuscaBlocoHtml();
}

function pgBuscaBlocoHtml() {
  if (!_pg.busca) return '';
  var mes = typeof visaoMes !== 'undefined' ? visaoMes : new Date().getMonth();
  var ano = typeof visaoAno !== 'undefined' ? visaoAno : new Date().getFullYear();
  var novo = '';
  var r = _pg.buscaR;
  if (r && r.lanc) {
    var l = r.lanc;
    var partes = [];
    var hoje = pgHojeYmd();
    partes.push(
      l.dataCompra === hoje
        ? 'hoje'
        : l.dataCompra
          ? 'dia ' + Number(l.dataCompra.slice(8, 10))
          : 'hoje'
    );
    if (l.categoria !== 'receita')
      partes.push(l.categoriaDespesa ? pgRotuloCategoria(l.categoriaDespesa) : 'sem categoria');
    if (l.categoria === 'cartao_credito') {
      var c = (typeof linCartoesAtivos === 'function' ? linCartoesAtivos() : []).find(function (x) {
        return x.id === l.cartaoId;
      });
      partes.push(c ? 'cartão ' + c.nome : 'no cartão');
    } else {
      var conta = l.contaId
        ? (typeof telegramContasDeCaixa === 'function' ? telegramContasDeCaixa() : []).find(
            function (x) {
              return x.id === l.contaId;
            }
          )
        : typeof telegramContaPrincipal === 'function'
          ? telegramContaPrincipal()
          : null;
      if (conta) partes.push(conta.nome);
    }
    novo =
      '<section class="pg-novo" aria-labelledby="pgNovoTit"><p class="pg-rot" id="pgNovoTit">' +
      (l.categoria === 'receita' ? 'Lançar entrada' : 'Lançar') +
      '</p><div class="pg-novo-l"><span class="pg-cat-ic" style="--pg-cor:' +
      pgCorCategoria(l.categoriaDespesa) +
      '" aria-hidden="true"><i class="ph ' +
      (l.categoria === 'receita' ? 'ph-arrow-down-left' : pgIconeCategoria(l.categoriaDespesa)) +
      '"></i></span><span class="pg-linha-nm"><span>' +
      pgEsc(l.descricao) +
      ' · <b class="valor-mascarado">' +
      pgEsc(pgMoeda(l.valor)) +
      (l.parcelas > 1 ? ' em ' + l.parcelas + 'x' : '') +
      '</b></span><small>' +
      pgEsc(partes.join(' · ')) +
      '</small></span></div><button type="button" class="mf-btn1" onclick="pgBuscaLancar()">Lançar</button></section>';
  }
  var c = pgBuscaContar(pgTransacoes(), _pg.busca, mes, ano, pgHojeK());
  var aqui = pgTransacoes().filter(function (t) {
    return (
      t &&
      t.mes === mes &&
      t.ano === ano &&
      !/^transferencia/.test(t.categoria || '') &&
      pgNormalizar(t.descricao).indexOf(pgNormalizar(_pg.busca)) > -1
    );
  });
  var totAqui = aqui.reduce(function (a, t) {
    return a + pgN(t.valor);
  }, 0);
  var cab =
    '<p class="pg-busca-cab"><span>' +
    (aqui.length
      ? 'Com “' + pgEsc(_pg.busca) + '” em ' + PG_MESES[mes]
      : 'Nada com “' + pgEsc(_pg.busca) + '” em ' + PG_MESES[mes]) +
    '</span>' +
    (aqui.length ? '<b class="valor-mascarado">' + pgEsc(pgMoeda(totAqui)) + '</b>' : '') +
    '</p>';
  var outros =
    (c.anterior.n
      ? '<button type="button" class="pg-mes-l" onclick="pgBuscaMes(-1)"><span>Em ' +
        PG_MESES[c.anterior.mes] +
        ': ' +
        c.anterior.n +
        ' · <b class="valor-mascarado">' +
        pgEsc(pgMoeda(c.anterior.total)) +
        '</b></span><i class="ph ph-caret-right" aria-hidden="true"></i></button>'
      : '') +
    (c.todos.n > aqui.length
      ? '<button type="button" class="pg-mes-l" onclick="pgBuscaTodos()"><span>Em todos os meses: ' +
        c.todos.n +
        ' · <b class="valor-mascarado">' +
        pgEsc(pgMoeda(c.todos.total)) +
        '</b></span><i class="ph ph-caret-right" aria-hidden="true"></i></button>'
      : '');
  return novo + cab + (outros ? '<div class="pg-mes-ls">' + outros + '</div>' : '');
}

function pgBuscaEnviar(ev) {
  if (ev && ev.preventDefault) ev.preventDefault();
  if (_pg.buscaR && _pg.buscaR.lanc) return pgBuscaLancar();
  var campo = document.getElementById('pgBuscaTxt');
  if (campo) campo.blur();
}

/** Lança o que foi escrito. Com conta ou cartão a escolher, abre a folha. */
function pgBuscaLancar() {
  var campo = document.getElementById('pgBuscaTxt');
  var texto = campo ? campo.value.trim() : '';
  if (!texto || typeof linEscreverTexto !== 'function') return;
  var direto = linEscreverTexto(texto, { direto: true });
  if (direto) pgBuscaLimpar();
}

function pgBuscaLimpar() {
  var campo = document.getElementById('pgBuscaTxt');
  if (campo) campo.value = '';
  _pg.busca = '';
  _pg.buscaR = null;
  if (typeof filtrarExtratoPorBusca === 'function') filtrarExtratoPorBusca('');
  var ctl = document.getElementById('controle');
  if (ctl) ctl.classList.remove('pg-buscando');
  var bloco = document.getElementById('pgBuscaBloco');
  if (bloco) bloco.innerHTML = '';
}

/** Leva a busca para o mês ao lado (a busca continua valendo lá). */
function pgBuscaMes(delta) {
  if (typeof mudarMesVisao === 'function') mudarMesVisao(delta);
}

function pgBuscaTodos() {
  if (!_pg.busca || typeof mobFolhaAbrir !== 'function') return;
  var mes = typeof visaoMes !== 'undefined' ? visaoMes : new Date().getMonth();
  var ano = typeof visaoAno !== 'undefined' ? visaoAno : new Date().getFullYear();
  var c = pgBuscaContar(pgTransacoes(), _pg.busca, mes, ano, pgHojeK());
  var atual = ano * 12 + mes;
  mobFolhaAbrir(
    '<div class="mf-cab"><h3 class="mf-tit">“' +
      pgEsc(_pg.busca) +
      '” em todos os meses</h3><p class="mf-txt">' +
      c.todos.n +
      (c.todos.n === 1 ? ' lançamento' : ' lançamentos') +
      ', somando <b class="valor-mascarado">' +
      pgEsc(pgMoeda(c.todos.total)) +
      '</b>.</p></div><div class="pg-mes-ls">' +
      c.todos.meses
        .slice(0, 24)
        .map(function (m) {
          return (
            '<button type="button" class="pg-mes-l" onclick="mobFolhaFechar();pgBuscaMes(' +
            (m.k - atual) +
            ')"><span>' +
            pgCapitalizar(PG_MESES[m.mes]) +
            '/' +
            String(m.ano).slice(-2) +
            ': ' +
            m.n +
            ' · <b class="valor-mascarado">' +
            pgEsc(pgMoeda(m.total)) +
            '</b></span><i class="ph ph-caret-right" aria-hidden="true"></i></button>'
          );
        })
        .join('') +
      '</div><button type="button" class="mf-btn2" onclick="mobFolhaFechar()">Fechar</button>',
    'Busca em todos os meses'
  );
}

/** Vindo de "Onde mais gastou": abre Lançamentos já buscando o nome. */
function pgLancBuscar(termo) {
  pgIr('extrato');
  var campo = document.getElementById('pgBuscaTxt');
  if (campo) campo.value = termo;
  pgBuscaDigitar(termo);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    pgBaldes: pgBaldes,
    pgNormal: pgNormal,
    pgCem: pgCem,
    pgEstado: pgEstado,
    pgFoiModelo: pgFoiModelo,
    pgLugares: pgLugares,
    pgLugarSub: pgLugarSub,
    pgProxSerie: pgProxSerie,
    pgProxMarcas: pgProxMarcas,
    pgQuandoDa: pgQuandoDa,
    pgSonhosRitmo: pgSonhosRitmo,
    pgAtrasoTxt: pgAtrasoTxt,
    pgSugerirCategoria: pgSugerirCategoria,
    pgArrumar: pgArrumar,
    pgBuscaContar: pgBuscaContar,
    pgTipoBate: pgTipoBate,
    pgPasso: pgPasso,
    pgTeto10: pgTeto10,
    pgRedondo: pgRedondo,
    pgSinal: pgSinal,
    pgNormalizar: pgNormalizar,
    pgMesDaData: pgMesDaData,
    pgDiaDe: pgDiaDe,
    pgCategoriasMaisUsadas: pgCategoriasMaisUsadas,
  };
}
