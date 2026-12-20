'use strict';

// Alertas do bot do Telegram — as REGRAS. Puro: recebe os dados do usuário e
// "agora" (relógio de Brasília, ver telegram-consultas.agoraBrasilia) e devolve
// a lista de avisos que valem neste momento. Quem decide se o usuário já
// recebeu, se desligou o tipo, e quem manda a mensagem é
// telegram-alertas-envio.js.
//
// Cada aviso tem uma `chave` estável: é ela que impede o mesmo aviso de sair
// duas vezes (o agendador roda de hora em hora e pode repetir, atrasar ou
// pular uma rodada).
//
// As regras são as do app, citadas em cada uma:
//   contas a vencer   → agenda de vencimentos de atualizarTelaControle
//   fatura            → cartaoFaturasCandidatas (via telegram-consultas)
//   limite de 60%     → atualizarTermometro60
//   saldo projetado   → saldoCaixaPorConta(refMs futuro)
//   cobrança em dobro → insightsDuplicadas (o motor do app, o mesmo arquivo)
//   reajuste          → insightsReajustes (idem)
//   limite categoria  → estadoLimiteCategoria (Controle Financeiro)

const C = require('./telegram-consultas');
// O motor de insights do app roda igual no servidor (classic script sem DOM,
// com module.exports): os avisos de reajuste e de cobrança em dobro são os
// MESMOS cards do "O que notamos", sem segunda implementação para divergir.
const I = require('../../web/appliquei-insights.js');

// Ordem = ordem do painel /alertas.
const TIPOS = [
  { id: 'vencimentos', rotulo: 'Contas vencendo', janela: 'manha' },
  { id: 'vencidas', rotulo: 'Contas vencidas', janela: 'manha' },
  { id: 'fatura_fecha', rotulo: 'Fatura fechando', janela: 'manha' },
  { id: 'fatura_vence', rotulo: 'Fatura vencendo', janela: 'manha' },
  { id: 'saldo_negativo', rotulo: 'Saldo vai ficar negativo', janela: 'manha' },
  { id: 'cobranca_dupla', rotulo: 'Cobrança em dobro', janela: 'manha' },
  { id: 'limite60', rotulo: 'Limite de 60% da receita', janela: 'noite' },
  { id: 'limite_categoria', rotulo: 'Limite por categoria', janela: 'noite' },
  { id: 'ritmo', rotulo: 'Ritmo de gasto', janela: 'noite' },
  { id: 'reajuste', rotulo: 'Conta que subiu de preço', janela: 'noite' },
  { id: 'lembrete', rotulo: 'Lembrete de lançar', janela: 'noite' },
  { id: 'sonho', rotulo: 'Sonho conquistado', janela: 'noite' },
];
const TIPO_POR_ID = Object.fromEntries(TIPOS.map((t) => [t.id, t]));

// Horas de Brasília em que cada janela pode sair. Largas de propósito: o
// agendador do GitHub atrasa HORAS e às vezes pula rodadas (medido: a rodada
// das 22:17 chegou às 23:56; as das 8:17 e 9:17 nem vieram). A janela sai
// uma vez por dia, na primeira rodada que cair aqui — então a largura só
// serve para um atraso não fazer o alerta do dia se perder.
// A manhã vai até 17h59 (era 12h59): de 06 a 10/11/2026 as rodadas da manhã
// chegaram entre 13h13 e 14h36 e nenhum alerta da manhã saiu — contas
// vencidas, vencendo, faturas e saldo negativo ficaram 5 dias em silêncio.
const JANELAS = {
  manha: { de: 7, ate: 17, titulo: '☀️ <b>Bom dia!</b>' },
  noite: { de: 18, ate: 23, titulo: '🌙 <b>Boa noite!</b>' },
};

function janelaDaHora(agora) {
  const h = agora.getHours();
  for (const id of Object.keys(JANELAS)) {
    if (h >= JANELAS[id].de && h <= JANELAS[id].ate) return id;
  }
  return null;
}

// ─── utilidades ─────────────────────────────────────────────────────────────

const ymd = C.ymdLocal;
const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MESES = [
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

function diaMais(agora, n) {
  return new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + n);
}

function ddmm(ymdStr) {
  const [, m, d] = String(ymdStr).split('-');
  return `${d}/${m}`;
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function brl(n) {
  return Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// Entradas não são "conta a pagar". A agenda do app exclui receita e resgate;
// dividendo e transferência de entrada também são dinheiro que CHEGA, e um
// aviso "vence o dividendo" seria absurdo — por isso a lista aqui é a de
// mpEhEntradaCaixa, um pouco mais larga que a da agenda.
function ehEntrada(cat) {
  return (
    cat === 'receita' ||
    cat === 'dividendo' ||
    cat === 'resgate_investimento' ||
    cat === 'transferencia_entrada'
  );
}

// Agenda de vencimentos (atualizarTelaControle): tem vencimento, não está
// paga e não é entrada. Cartão é agrupado por (cartão, vencimento) = fatura.
function aPagar(transacoes) {
  return (transacoes || []).filter(
    (t) => t && t.dataVencimento && !t.pago && !ehEntrada(t.categoria)
  );
}

function gruposFatura(pendentes) {
  const g = {};
  pendentes
    .filter((t) => t.categoria === 'cartao_credito')
    .forEach((t) => {
      const k = `${t.cartaoId || 'sem'}__${t.dataVencimento}`;
      if (!g[k])
        g[k] = { cartaoId: t.cartaoId, dataVencimento: t.dataVencimento, ids: [], total: 0 };
      g[k].ids.push(t.id);
      g[k].total += Number(t.valor) || 0;
    });
  return Object.values(g);
}

function nomeCartao(cartoes, id) {
  const c = (cartoes || []).find((x) => x && x.id === id);
  return c ? c.nome : 'Cartão';
}

// ─── as regras ──────────────────────────────────────────────────────────────

function alertasVencimentos(d, agora) {
  const hoje = ymd(agora);
  const amanha = ymd(diaMais(agora, 1));
  return aPagar(d.transacoes)
    .filter((t) => t.categoria !== 'cartao_credito')
    .filter((t) => t.dataVencimento === hoje || t.dataVencimento === amanha)
    .sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento))
    .map((t) => {
      const quando = t.dataVencimento === hoje ? 'Hoje' : 'Amanhã';
      return {
        tipo: 'vencimentos',
        chave: `venc:${t.id}:${t.dataVencimento}:${quando === 'Hoje' ? 'h' : 'a'}`,
        texto: `📅 <b>${quando}</b> vence <b>${esc(t.descricao || 'conta')}</b> · ${brl(t.valor)}`,
        pagar: { rotulo: t.descricao || 'conta', alvos: [t.id] },
      };
    });
}

// Conta vencida e não paga não pode ficar em silêncio. A regra antiga avisava
// UMA vez e só nos 3 primeiros dias: a conta do dia 10 ainda aberta no dia 15
// não gerava mais nada — e era justamente quando o atraso pesava (relato:
// "os alertas de contas vencidas não estão chegando").
//
// Agora: um aviso por dia nos 3 primeiros dias de atraso; depois, um lembrete
// por semana enquanto a conta seguir em aberto, até VENCIDAS_ATE_DIAS — o
// mesmo limite do painel do app (VENC_ATRASO_MAX_DIAS), para cadastro velho
// nunca baixado não virar lembrete eterno. A mensagem da manhã já corta em
// MAX_AVISOS, então 20 contas atrasadas não viram 20 linhas.
const VENCIDAS_DIARIO_ATE = 3;
const VENCIDAS_ATE_DIAS = 90;

function diasEntre(ymdA, ymdB) {
  const [a1, m1, d1] = ymdA.split('-').map(Number);
  const [a2, m2, d2] = ymdB.split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000);
}

function alertasVencidas(d, agora) {
  const hoje = ymd(agora);
  return aPagar(d.transacoes)
    .filter((t) => t.categoria !== 'cartao_credito')
    .map((t) => ({ t, dias: diasEntre(t.dataVencimento, hoje) }))
    .filter((x) => x.dias >= 1 && x.dias <= VENCIDAS_ATE_DIAS)
    .sort((a, b) => a.t.dataVencimento.localeCompare(b.t.dataVencimento))
    .map(({ t, dias }) => {
      // A chave muda a cada dia no começo e a cada semana depois: é ela que
      // faz o lembrete voltar (o envio nunca repete uma chave já mandada).
      const ciclo =
        dias <= VENCIDAS_DIARIO_ATE
          ? 'd' + dias
          : 's' + Math.floor((dias - VENCIDAS_DIARIO_ATE - 1) / 7);
      const ha = dias === 1 ? 'ontem' : `há ${dias} dias`;
      return {
        tipo: 'vencidas',
        chave: `vencida:${t.id}:${t.dataVencimento}:${ciclo}`,
        texto:
          `⚠️ <b>${esc(t.descricao || 'Conta')}</b> venceu ${ddmm(t.dataVencimento)} ` +
          `(${ha}) e ${dias <= VENCIDAS_DIARIO_ATE ? 'não está paga' : 'continua em aberto'} · ` +
          `${brl(t.valor)}`,
        pagar: { rotulo: t.descricao || 'conta', alvos: [t.id] },
      };
    });
}

function alertasFaturaVence(d, agora) {
  const hoje = ymd(agora);
  const amanha = ymd(diaMais(agora, 1));
  const ativos = new Set((d.cartoes || []).filter((c) => c && !c.arquivado).map((c) => c.id));
  return gruposFatura(aPagar(d.transacoes))
    .filter((g) => ativos.has(g.cartaoId))
    .filter((g) => g.dataVencimento === hoje || g.dataVencimento === amanha)
    .filter((g) => g.total > 0.005)
    .map((g) => {
      const quando = g.dataVencimento === hoje ? 'Hoje' : 'Amanhã';
      const nome = nomeCartao(d.cartoes, g.cartaoId);
      return {
        tipo: 'fatura_vence',
        chave: `fv:${g.cartaoId}:${g.dataVencimento}:${quando === 'Hoje' ? 'h' : 'a'}`,
        texto: `💳 <b>${quando}</b> vence a fatura do <b>${esc(nome)}</b> · ${brl(g.total)}`,
        pagar: { rotulo: `fatura ${nome}`, alvos: g.ids },
      };
    });
}

// Avisa 2 dias antes do fechamento (ou 1, se a rodada de 2 dias não saiu).
// A chave é por fechamento, então sai uma vez só.
function alertasFaturaFecha(d, agora) {
  const em1 = ymd(diaMais(agora, 1));
  const em2 = ymd(diaMais(agora, 2));
  return C.resumoFaturas(d, agora)
    .filter((c) => !c.semDatas)
    .filter((c) => c.aberta.fechamento === em1 || c.aberta.fechamento === em2)
    .filter((c) => c.aberta.total > 0.005)
    .map((c) => {
      const [a, m, dia] = c.aberta.fechamento.split('-').map(Number);
      const data = new Date(a, m - 1, dia);
      const quando = c.aberta.fechamento === em1 ? 'amanhã' : DIAS_SEMANA[data.getDay()];
      return {
        tipo: 'fatura_fecha',
        chave: `ff:${c.id}:${c.aberta.fechamento}`,
        texto:
          `💳 A fatura do <b>${esc(c.nome)}</b> fecha <b>${quando} (${ddmm(c.aberta.fechamento)})</b>` +
          ` com ${brl(c.aberta.total)} até agora. O que você comprar depois entra na fatura seguinte.`,
      };
    });
}

/**
 * Termômetro dos 60% (atualizarTermometro60): gasto = despesas fixas +
 * variáveis + cartão do mês; limite = 60% da RECEITA (sem resgate). Faixas do
 * app: até 50% ok, até 60% atenção, acima ultrapassado.
 */
function termometro60(d, mes, ano) {
  const r = C.resumoMes(d, mes, ano);
  const receita = r.bruto.receita;
  const gasto = r.bruto.despFixa + r.bruto.despVar + r.bruto.cartao;
  if (!(receita > 0)) return { receita, gasto, limite: 0, pct: 0, faixa: 'sem_dados', resumo: r };
  const pct = (gasto / receita) * 100;
  let faixa = 'ok';
  if (pct > 60) faixa = 'ultrapassado';
  else if (pct > 50) faixa = 'atencao';
  return { receita, gasto, limite: receita * 0.6, pct, faixa, resumo: r };
}

function maioresCategorias(porCategoria, rotulos, n) {
  return Object.keys(porCategoria)
    .map((k) => ({ k, v: porCategoria[k] }))
    .filter((c) => c.v > 0.005)
    .sort((a, b) => b.v - a.v)
    .slice(0, n)
    .map((c) => `${esc(rotulos[c.k] || c.k)} ${brl(c.v)}`)
    .join(' · ');
}

function alertasLimite60(d, agora) {
  const mes = agora.getMonth();
  const ano = agora.getFullYear();
  const t = termometro60(d, mes, ano);
  if (t.faixa !== 'atencao' && t.faixa !== 'ultrapassado') return [];
  const base = `l60:${ano}-${mes}`;
  const diasFaltam = new Date(ano, mes + 1, 0).getDate() - agora.getDate();
  const quem = maioresCategorias(t.resumo.porCategoria, d.rotulos || {}, 2);
  const pct = t.pct.toFixed(0);
  const linhas = [];
  if (t.faixa === 'atencao') {
    linhas.push(`🟡 <b>Atenção: seus gastos chegaram a ${pct}% da receita de ${MESES[mes]}</b>`);
    linhas.push(`Limite de segurança: ${brl(t.limite)} · gasto: ${brl(t.gasto)}`);
    linhas.push(
      `Faltam <b>${brl(t.limite - t.gasto)}</b> para o limite` +
        (diasFaltam > 0 ? `, e ainda faltam ${diasFaltam} dias no mês.` : '.')
    );
  } else {
    linhas.push(`🔴 <b>Você passou do limite de 60% da receita em ${MESES[mes]}</b> (${pct}%)`);
    linhas.push(
      `Gasto ${brl(t.gasto)} · limite ${brl(t.limite)} · <b>${brl(t.gasto - t.limite)} acima</b>`
    );
  }
  if (quem) linhas.push(`Quem mais pesou: ${quem}`);
  return [
    {
      tipo: 'limite60',
      chave: `${base}:${t.faixa}`,
      // Passou direto para "ultrapassado": o "atenção" do mês não sai depois.
      implica: t.faixa === 'ultrapassado' ? [`${base}:atencao`] : [],
      texto: linhas.join('\n'),
    },
  ];
}

// Aperto de caixa — o card "sai antes de entrar" do Controle
// (insightsAperto sobre a projeção de saldoCaixaPorConta). A mensagem segue a
// mesma escolha de palavras do app, e pelo mesmo motivo: o saldo livre da tela
// é de competência e fecha positivo; "seu saldo vai ficar negativo" ao lado
// dele parece contradição. O que se avisa é a ORDEM: há conta vencendo antes
// de o dinheiro entrar.
// Só avisa furo nos próximos 10 dias (antes disso não há o que fazer hoje),
// uma vez por data de furo: se a pessoa mexe e o furo muda de dia, é aviso novo.
const APERTO_JANELA_DIAS = 45; // INSIGHTS_LIMIARES.diasJanelaAperto
const APERTO_AVISO_ATE_DIAS = 10;

function dataBR(ms) {
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function alertasSaldoNegativo(d, agora) {
  // Projeta pelo FIM de cada dia. O app projeta a partir do instante em que a
  // tela abre, e o vencimento é lido ao meio-dia (appliqueiParseData): às 9h a
  // conta do dia 12 só "cai" no passo do dia 13. Na tela isso oscila com a hora;
  // num alerta das 8h daria a data errada. Fim do dia responde "em que dia
  // fico no vermelho" igual de manhã e de noite. As funções são as mesmas do
  // app (paridade em test/telegram-alertas.test.js); muda só o relógio.
  const agoraMs = new Date(
    agora.getFullYear(),
    agora.getMonth(),
    agora.getDate(),
    23,
    59,
    59
  ).getTime();
  const fonte = C.fonteDeSaldo(d, agoraMs);
  if (!fonte.saldoEm) return [];
  const a = C.aperto(fonte.saldoEm, agoraMs, APERTO_JANELA_DIAS);
  if (!a || a.emDias > APERTO_AVISO_ATE_DIAS) return [];
  const furo = dataBR(a.quandoMs);
  const falta = brl(Math.abs(a.valor));
  const texto = a.recuperaMs
    ? `🗓️ <b>Entre ${furo} e ${dataBR(a.recuperaMs)}, sai antes de entrar.</b>\n` +
      `Com o que está agendado, suas contas ficam <b>${falta}</b> no vermelho no pior dia. ` +
      `O mês fecha no positivo: é a ordem das datas. Adiar um vencimento para depois de ` +
      `${dataBR(a.recuperaMs)} resolve.`
    : `🔻 <b>A partir de ${furo}, sai mais do que entra.</b>\n` +
      `Com o que está agendado, suas contas ficam <b>${falta}</b> no vermelho e não voltam ` +
      `ao azul nos próximos ${APERTO_JANELA_DIAS} dias.`;
  return [{ tipo: 'saldo_negativo', chave: `aperto:${ymd(new Date(a.quandoMs))}`, texto }];
}

// Ritmo: despesas variáveis + cartão do mês já passaram o mês anterior INTEIRO.
// Comparar o mês todo (e não "até o mesmo dia") porque o app não guarda o dia
// do gasto em todo lançamento — recorrente e cartão vivem pela competência.
// Uma vez por mês.
function alertasRitmo(d, agora) {
  const mes = agora.getMonth();
  const ano = agora.getFullYear();
  const ant = new Date(ano, mes - 1, 1);
  const r = C.resumoMes(d, mes, ano).bruto;
  const p = C.resumoMes(d, ant.getMonth(), ant.getFullYear()).bruto;
  const atual = r.despVar + r.cartao;
  const anterior = p.despVar + p.cartao;
  if (!(anterior > 0) || !(atual > anterior)) return [];
  const diasFaltam = new Date(ano, mes + 1, 0).getDate() - agora.getDate();
  return [
    {
      tipo: 'ritmo',
      chave: `ritmo:${ano}-${mes}`,
      texto:
        `📈 Em ${MESES[mes]} você já gastou <b>${brl(atual)}</b> em despesas variáveis e ` +
        `cartão: mais que ${MESES[ant.getMonth()]} inteiro (${brl(anterior)})` +
        (diasFaltam > 0 ? `, e ainda faltam ${diasFaltam} dias.` : '.'),
    },
  ];
}

// Lembrete: 3 dias sem lançar nada (nem no app, nem aqui). Uma vez por
// período parado: a chave é o dia da última atividade.
const LEMBRETE_DIAS = 3;

function ultimaAtividade(d) {
  let ult = Number(d.ultimaAtividadeMs) || 0;
  (d.transacoes || []).forEach((t) => {
    if (!t || !t.data) return;
    const ms = new Date(t.data).getTime();
    if (isFinite(ms) && ms > ult) ult = ms;
  });
  return ult || null;
}

function alertasLembrete(d, agora) {
  const ult = ultimaAtividade(d);
  if (!ult) return []; // nunca lançou nada: não é lembrete, é onboarding
  const dias = Math.floor((agora.getTime() - ult) / 86400000);
  if (dias < LEMBRETE_DIAS) return [];
  const desde = new Date(ult);
  return [
    {
      tipo: 'lembrete',
      chave: `lembrete:${ymd(desde)}`,
      texto:
        `✍️ Nada lançado desde ${DIAS_SEMANA[desde.getDay()]} (${dataBR(ult)}). ` +
        'Gastou alguma coisa? É só mandar aqui, por exemplo <code>mercado 52,90</code>.',
    },
  ];
}

// Sonho conquistado: o mesmo critério da aba Sonhos (valorAtual ≥ valorTotal).
// `silenciosoNaPrimeira`: na primeira avaliação de cada usuário, o que já
// estava conquistado é registrado sem aviso — quem ligou o bot não recebe
// parabéns por um sonho de dois anos atrás.
function alertasSonho(d) {
  return (d.sonhos || [])
    .filter((s) => s && s.id && Number(s.valorTotal) > 0)
    .filter((s) => (Number(s.valorAtual) || 0) >= Number(s.valorTotal))
    .map((s) => ({
      tipo: 'sonho',
      chave: `sonho:${s.id}`,
      silenciosoNaPrimeira: true,
      texto:
        `🎉 <b>Você conquistou o sonho ${esc(s.nome || '')}!</b> ` +
        `${brl(s.valorTotal)} guardados. Parabéns pela constância.`,
    }));
}

// ─── cobranças que se repetem (motor de insights do app) ────────────────────
//
// Os dois avisos abaixo são os cards "foi cobrada 2 vezes" e "subiu de preço"
// do "O que notamos", vindos das mesmas funções. O que o usuário dispensou no
// app (appliquei_insights_dispensados, sincronizado) também não vem para cá:
// quem já disse "já vi isto" na tela não precisa ouvir de novo no Telegram.

function refDoMes(agora) {
  return { ano: agora.getFullYear(), mes: agora.getMonth() };
}

function transacoesValidas(d) {
  return (d.transacoes || []).filter((t) => t && typeof t === 'object');
}

function dispensadoNoApp(d, id) {
  const m = d.insightsDispensados;
  return !!(m && typeof m === 'object' && m[id]);
}

function pctBR(n) {
  return String(Math.abs(Number(n) || 0)).replace('.', ',');
}

// A chave já carrega o mês (o id do insight), então sai uma vez por mês.
function alertasCobrancaDupla(d, agora) {
  const ref = refDoMes(agora);
  return I.duplicadas(transacoesValidas(d), ref)
    .filter((x) => !dispensadoNoApp(d, x.id))
    .map((x) => ({
      tipo: 'cobranca_dupla',
      chave: `dupla:${x.id}`,
      texto:
        `⚠️ <b>${esc(x.rotulo)}</b> aparece <b>${x.ocorrencias} vezes</b> em ${MESES[ref.mes]} ` +
        `(${brl(x.valorUnitario)} cada). Nos meses anteriores vinha uma vez só: pode ser ` +
        'cobrança em duplicidade, ou um lançamento repetido sem querer.',
    }));
}

// Só o que SUBIU: preço que caiu é boa notícia e fica no app.
// A chave é o preço novo, não o mês: o detector continua vendo o mesmo
// reajuste no mês seguinte, e o aviso não pode voltar por isso. Outro
// reajuste (outro preço) é aviso novo.
function alertasReajuste(d, agora) {
  const ref = refDoMes(agora);
  return I.reajustes(transacoesValidas(d), ref)
    .filter((x) => x.delta > 0 && !dispensadoNoApp(d, x.id))
    .map((x) => ({
      tipo: 'reajuste',
      chave: `reaj:${I.normalizarDescricao(x.rotulo)}:${Math.round(x.valor * 100)}`,
      texto:
        `📈 <b>${esc(x.rotulo)}</b> subiu de ${brl(x.anterior)} para <b>${brl(x.valor)}</b> ` +
        `(+${pctBR(x.pct)}%) e se manteve por dois meses: <b>${brl(x.impactoAnual)}</b> ` +
        'a mais em 12 meses.',
    }));
}

// ─── limite por categoria (Controle Financeiro) ─────────────────────────────
//
// Portado de appliquei-aba-controle-financeiro.js (paridade em
// test/telegram-alertas.test.js). O limite mora no array de ajustes das
// categorias ({ v, limite }), a chave futurorico_categoriasDespesa.

// categoriaDespesaUsada
function usaCategoriaDespesa(cat) {
  return cat === 'despesa_fixa' || cat === 'despesa_variavel' || cat === 'cartao_credito';
}

// lancamentoComprometido: o que já está decidido ao entrar no mês.
function lancamentoComprometido(t) {
  if (!t) return false;
  if (t.categoria === 'despesa_fixa' || t.cartaoFixoMensal) return true;
  if (t.categoria === 'cartao_credito') return /\(\d+\/\d+\)\s*$/.test(String(t.descricao || ''));
  return !!t.groupId;
}

// fixoVariavelCategoria
function fixoVariavelCategoria(d, slug, mes, ano) {
  let fixo = 0;
  let variavel = 0;
  (d.transacoes || []).forEach((t) => {
    if (!t || t.mes !== mes || t.ano !== ano || t.categoriaDespesa !== slug) return;
    if (!usaCategoriaDespesa(t.categoria)) return;
    if (lancamentoComprometido(t)) fixo += Number(t.valor) || 0;
    else variavel += Number(t.valor) || 0;
  });
  return { fixo, variavel };
}

/**
 * estadoLimiteCategoria, sem o 'ritmo' (que no app é o selo "acima do ritmo"
 * e não vira alerta): 'passou' | 'perto' | 'ok' | null sem limite.
 * 'perto' olha o que ainda pode mudar: o VARIÁVEL em 80% do que o fixo deixou
 * livre — Moradia só com contas fixas, no valor planejado, não é "perto".
 */
function estadoLimiteCategoria(d, slug, mes, ano, valor, limite) {
  if (!(limite > 0)) return null;
  if ((Number(valor) || 0) > limite + 0.005) return 'passou';
  const fv = fixoVariavelCategoria(d, slug, mes, ano);
  const livre = limite - fv.fixo;
  if (livre > 0.005 && fv.variavel >= livre * 0.8) return 'perto';
  return 'ok';
}

// obterLimiteCategoria, para todas as categorias de uma vez.
function limitesCategoria(d) {
  const out = {};
  (d.categoriasCustom || []).forEach((c) => {
    if (!c || !c.v) return;
    const n = Number(c.limite);
    if (Number.isFinite(n) && n > 0 && !(c.v in out)) out[c.v] = n;
  });
  return out;
}

function alertasLimiteCategoria(d, agora) {
  const mes = agora.getMonth();
  const ano = agora.getFullYear();
  const limites = limitesCategoria(d);
  const slugs = Object.keys(limites);
  if (!slugs.length) return [];
  const gasto = C.resumoMes(d, mes, ano).porCategoria;
  const diasFaltam = new Date(ano, mes + 1, 0).getDate() - agora.getDate();
  const rot = d.rotulos || {};
  const out = [];
  slugs.forEach((slug) => {
    const lim = limites[slug];
    const valor = Number(gasto[slug]) || 0;
    const estado = estadoLimiteCategoria(d, slug, mes, ano, valor, lim);
    if (estado !== 'passou' && estado !== 'perto') return;
    const nome = esc(rot[slug] || slug);
    const base = `lcat:${slug}:${ano}-${mes}`;
    if (estado === 'passou') {
      out.push({
        tipo: 'limite_categoria',
        chave: `${base}:passou`,
        // Pulou direto para "passou": o "perto" do mês não sai depois.
        implica: [`${base}:perto`],
        texto:
          `🔴 <b>${nome}</b> passou do limite de ${MESES[mes]}: ${brl(valor)} de ${brl(lim)} ` +
          `(<b>${brl(valor - lim)} acima</b>).`,
      });
    } else {
      out.push({
        tipo: 'limite_categoria',
        chave: `${base}:perto`,
        texto:
          `🟠 <b>${nome}</b> já usou ${brl(valor)} do limite de ${brl(lim)} em ${MESES[mes]}. ` +
          `Cabem <b>${brl(Math.max(0, lim - valor))}</b> até o fim do mês` +
          (diasFaltam > 0 ? `, e faltam ${diasFaltam} dias.` : '.'),
      });
    }
  });
  return out;
}

const REGRAS = {
  vencimentos: alertasVencimentos,
  vencidas: alertasVencidas,
  fatura_fecha: alertasFaturaFecha,
  fatura_vence: alertasFaturaVence,
  saldo_negativo: alertasSaldoNegativo,
  cobranca_dupla: alertasCobrancaDupla,
  limite60: alertasLimite60,
  limite_categoria: alertasLimiteCategoria,
  ritmo: alertasRitmo,
  reajuste: alertasReajuste,
  lembrete: alertasLembrete,
  sonho: alertasSonho,
};

/**
 * Os avisos da janela, na ordem do painel. Não filtra preferências nem o que
 * já foi enviado — isso é do envio.
 *
 * @param {object} d     dados do usuário (transacoes, contas, cartoes, sonhos,
 *                       rotulos de categoria, ultimaAtividadeMs)
 * @param {Date}   agora relógio de Brasília
 * @param {string} janela 'manha' | 'noite'
 */
function avaliar(d, agora, janela) {
  const out = [];
  TIPOS.filter((t) => t.janela === janela && REGRAS[t.id]).forEach((t) => {
    REGRAS[t.id](d, agora).forEach((a) => out.push(a));
  });
  return out;
}

module.exports = {
  TIPOS,
  TIPO_POR_ID,
  JANELAS,
  janelaDaHora,
  avaliar,
  termometro60,
  estadoLimiteCategoria,
  // para teste e para a 2c registrar regras novas
  REGRAS,
  aPagar,
};
