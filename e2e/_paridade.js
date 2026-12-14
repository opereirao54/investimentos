'use strict';

// Paridade desktop × celular — a lógica do teste e2e/paridade-mobile.spec.js.
//
// Regra do produto: NÃO pode existir funcionalidade que só se usa no
// computador. O celular ganhou layout próprio (barra inferior, abas,
// carrosséis, folhas), e cada uma dessas mudanças esconde ou move coisas;
// basta um `display: none` descuidado para uma ação virar "só web".
//
// Como a trava funciona: abre cada tela nos dois tamanhos, percorre os
// estados que revelam conteúdo (abas internas, blocos recolhíveis, detalhes
// de ativo, formulários e janelas) e coleta toda ação visível. A chave de
// uma ação é a função que ela chama (onclick/onchange/oninput); sem função,
// o id; sem id, o texto. Toda chave vista no desktop precisa aparecer no
// celular — ou estar em EQUIVALENTES, com o caminho que a substitui.

const ABAS = [
  'controle',
  'meu_patrimonio',
  'patrimonio',
  'carteira',
  'relatorio_mensal',
  'simulador',
  'meus_sonhos',
  'aulas',
  'noticias',
  'applicash',
  'duvidas_sugestoes',
];

/** Estados visitados NOS DOIS tamanhos: abas internas e modos de cada tela. */
const ESTADOS = {
  patrimonio: [
    "mudarSubAbaPatrimonio('carteira')",
    "mudarSubAbaPatrimonio('operacoes')",
    "mudarSubAbaPatrimonio('dividendos')",
    "mudarSubAbaPatrimonio('futuro')",
  ],
  duvidas_sugestoes: [
    "trocarTabDuvidas('faq')",
    "trocarTabDuvidas('sugestao')",
    "trocarTabDuvidas('regulamento')",
    "trocarTabDuvidas('privacidade')",
  ],
  simulador: ["mudarModoSim('projetar')", "mudarModoSim('meta')"],
  // A carteira só existe depois do questionário: responde nos dois tamanhos
  // e espera o motor (sem a API ele chega ao plano com as classes retidas).
  carteira: [
    '(document.querySelector(\'.cart-q-opt[data-q="tolerancia"][data-val="ate_15"]\').click(),' +
      ' document.querySelector(\'.cart-q-opt[data-q="objetivo"][data-val="aposentadoria"]\').click(),' +
      " (document.getElementById('cartQCapital').value = '1.000,00')," +
      ' cartConcluirQuestionario(),' +
      ' new Promise((r) => setTimeout(r, 3000)))',
  ],
};

/**
 * Estados só do celular que precisam vir ANTES dos de ESTADOS: o questionário
 * do celular mostra uma pergunta por vez, e ESTADOS o responde.
 */
const ESTADOS_MOB_ANTES = {
  carteira: ['mobCartIrPasso(2)', 'mobCartIrPasso(3)', 'mobCartIrPasso(4)'],
};

/** Estados que só existem no celular: as abas que a casca de app criou. */
const ESTADOS_MOB = {
  controle: [
    "mobSegControle('resumo')",
    "mobSegControle('extrato')",
    "mobSegControle('projecao')",
    // Próximos meses: tocar num mês abre a conta dele, "Ver lançamentos" e o
    // "E se…?" do computador (projSimAbrir).
    "linIrPara('projecao'); pgProxMes(0)",
    // Para onde foi: categorias, limites e o que se repete todo mês; a lista
    // de assinaturas e contas fixas abre numa folha (a mesma do computador).
    "linIrPara('gastos')",
    "linIrPara('gastos'); pgAssinVer()",
    // Como o mês deve fechar: a sobra, os sonhos e o saldo trazido (Ajustar).
    "mobFolhaFechar(); linIrPara('fecha')",
    // Os avisos de "O que notamos" abrem em tela cheia, com o cartão do desktop.
    "mobSegControle('resumo'); mobStoryAbrir(0)",
    // "Hoje" só aparece fora do mês corrente (no mês corrente não faria nada).
    'mobStoryFechar(); mudarMesVisao(1)',
    'irParaMesAtual()',
  ],
  // Meu patrimônio no celular é uma tela só: a resposta, as três partes e
  // três perguntas. Cada parte e cada pergunta abre numa folha.
  meu_patrimonio: [
    // Em conta: bancos e corretoras (Transferir, Extrato, Editar) e as contas.
    "mobPatAbrirParte('conta')",
    'mobPatAbrirCarteira(0)',
    'mpToggleExtrato(0)',
    "contas.length && mobListaAbrir('conta', String(contas[0].id))",
    // Investido: classes e proventos. Bens: os bens e as dívidas.
    "mobPatAbrirParte('inv')",
    "mobPatAbrirParte('bens')",
    "bens.length && mobListaAbrir('bem', String(bens[0].id))",
    // Por que mudou? (o período do gráfico), O que você deve?, E se eu
    // adiantar?, Aguenta um imprevisto? (o que conta como reserva) e E daqui
    // a um ano?
    'mobPatMudou()',
    'mobPatDeve()',
    'mobPatCarro()',
    'mobPatReserva()',
    'mobPatAno()',
    'mobFolhaFechar()',
  ],
  // A Carteira no celular é uma tela só: a resposta do mês, as classes e três
  // perguntas. Cada classe, ativo e pergunta abre numa folha, e o ranking, a
  // simulação, os critérios e o aviso de risco do computador vão junto.
  carteira: [
    "mobCartClasse('acao')",
    "mobCartClasse('rf')",
    'mobCartAtivo(0)',
    "mobCartRanking('acao')",
    'mobCartPorque()',
    'mobCartCriterios()',
    'mobCartHist()',
    'mobCartPerfil()',
    "mobCartPergunta('tolerancia')",
    'mobCartDados()',
    'mobCartRisco()',
    'mobFolhaFechar()',
  ],
};

/**
 * Formulários e janelas: o DOM é o mesmo nos dois tamanhos, mas o CSS do
 * celular pode esconder algo lá dentro. [aba, como abrir, raiz, estados que
 * só existem no celular (opcional)].
 */
const OVERLAYS = [
  ['controle', 'abrirPainelLancamento()', '#painelNovoLancamento'],
  ['patrimonio', 'abrirDrawerOperacao()', '#drawerOperacao'],
  // Configurações: no computador há sempre um painel ao lado do menu; no
  // celular a tela inicial é só a lista. Por isso cada painel é aberto pelo
  // nome nos dois tamanhos e comparado à parte, além da lista de seções.
  ['controle', 'abrirModalConfig()', '#modalConfiguracoes .cfg-nav'],
  ['controle', "abrirModalConfig('cartoes')", '#cfgPainelCartoes'],
  ['controle', "abrirModalConfig('categorias')", '#cfgPainelCategorias'],
  ['controle', "abrirModalConfig('metas')", '#cfgPainelMetas'],
  ['controle', "abrirModalConfig('telegram')", '#cfgPainelTelegram'],
  ['controle', "abrirModalConfig('dados')", '#cfgPainelDados'],
  // No celular o cadastro do sonho é um passo a passo: uma tela por vez.
  [
    'meus_sonhos',
    'abrirCadastroSonho()',
    '#modalSonho',
    ['mobSonhoIrPasso(2)', 'mobSonhoIrPasso(3)', 'mobSonhoIrPasso(4)'],
  ],
  ['meu_patrimonio', 'abrirNovoBemForm()', '#modalBem'],
  ['meu_patrimonio', 'abrirNovaContaForm()', '#formNovaConta'],
];

/**
 * Ações que o celular alcança por outro caminho. Cada entrada diz QUAL, para
 * que ninguém use esta lista para silenciar uma perda de verdade.
 */
const EQUIVALENTES = {
  'fn:abrirAnaliseBem':
    'no celular tocar no bem abre o painel do bem (bemPainelAbrir); "Confira a taxa do contrato" lá chama bemPainelAcao(\'analise\') → abrirAnaliseBem',
  'fn:abrirModalAmortizacao':
    'no celular o painel do bem (bemPainelAbrir) tem a simulação e "Outro valor e detalhes" → bemPainelAcao(\'simulador\') → abrirModalAmortizacao',
  'fn:editarBemForm':
    'no celular tocar no bem abre o painel do bem; "Editar" lá chama bemPainelAcao(\'editar\') → editarBemForm',
  'fn:confirmarExcluirBem':
    'no celular tocar no bem abre o painel do bem; "Excluir" lá chama bemPainelAcao(\'excluir\') → confirmarExcluirBem',
  'fn:confirmarPagamento':
    '"Pagar" no Falta pagar do web; no celular é o "Pagar" do Falta pagar do Início (mobBaixarConta → mobConfirmarBaixa → confirmarPagamento)',
  'fn:ctlFaltaPagarAbrir':
    '"Pagar" no Falta pagar do web abre o valor e o dia na própria linha; no celular o "Pagar" do Início abre a folha com os mesmos dois campos (mobBaixarConta → mobConfirmarBaixa → confirmarPagamento)',
  'fn:mpWebDetalhe':
    'linha do balanço no web abre o detalhe dela ao lado (bancos, classes ou bens); no celular os quadrinhos Em conta / Investido / Bens abrem o mesmo detalhe numa folha (mobPatAbrirParte)',
  'fn:mpdMenuInstituicao':
    'menu ⋯ de cada instituição no web; no celular tocar na linha da instituição abre as mesmas ações (mobPatAbrirCarteira)',
  'fn:ctrlDreSelecionar':
    'barra de um mês da projeção no web; no celular é tocar na barra ou no cartão do mês (mobDreIrPara)',
  'fn:projAbrirMes':
    'barra do "Entra e sai" no web leva ao mês; no celular o bloco saiu (cada mês da lista já traz a barrinha) e o mesmo mês abre ao tocar nele em "Mês a mês" (mobDreIrPara); o "Ver <mês>" do alerta de mês negativo segue chamando projAbrirMes',
  'fn:mpWebAlternarLiquido':
    'Líquido/Bruto do Patrimônio no web; no celular não há seletor: a frase do topo mostra os dois ("Seu patrimônio é de <líquido>. São <bruto> menos <dívidas>")',
  'fn:mpWebPeriodo':
    'período do gráfico do Patrimônio no web (1M…Tudo); no celular é o seletor Este mês / 12 meses / Tudo da folha "Por que mudou?" (mobPatMudou → mobPatPeriodo)',
  'SUMMARY:O que conta como reserva?':
    'no web a escolha do que conta como reserva fica recolhida em "Reserva cobre"; no celular a folha "Aguenta um imprevisto?" (mobPatReserva) já mostra as mesmas caixas abertas (mpReservaAlternar)',
  'fn:abrirPainelLancamento':
    'no celular o "Novo lançamento" largo sai do Controle; o "+" da barra inferior abre o menu de cadastro → Saída/Entrada/Cartão (cadastrarEm → abrirPainelLancamento, já no tipo)',
  'fn:abrirTransferenciaModal':
    'no Controle do celular o "Transferir" do cabeçalho sai (falta espaço); a mesma transferência abre pelo atalho "Transferir" do Início (mobAcaoRapida) e pelo "+" da barra → Transferir (cadastrarTransferencia), ambos chamando abrirTransferenciaModal',
  'fn:novoLancamentoControle':
    'é o "Novo lançamento" do cabeçalho do computador (abre já em Saída); no celular o mesmo vem do "+" da barra → Saída (cadastrarEm → abrirPainelLancamento + selecionarChipTipo)',
  'fn:alternarPainelVencimentos':
    'no celular os vencimentos ficam sempre abertos, em "Próximos dias" (carrossel do Início): não há o que recolher; Pagar e Ver fatura estão em cada cartão',
  // Extrato no celular: ordem, conta/cartão e categoria moram na gaveta que o
  // botão "Filtros" abre (abrirFolhaFiltros → mudarRascunhoFiltros →
  // aplicarFolhaFiltros), e os ativos viram etiquetas com ✕ (tirarFiltroExtrato).
  'fn:filtrarExtratoPorCategoria':
    'no celular a categoria fica na gaveta "Filtros" do extrato (abrirFolhaFiltros → Categoria → Ver N lançamentos); a ativa vira etiqueta removível',
  'fn:mudarOrdemExtrato':
    'no celular a ordem fica na gaveta "Filtros" do extrato (abrirFolhaFiltros → Ordenar → Ver N lançamentos); fora de "Recentes" vira etiqueta removível',
  '#sonhoCategoria':
    'no celular a categoria do sonho é escolhida pelos blocos de tocar da primeira tela do cadastro (mobSonhoCategoria), que escrevem no mesmo select',
  // Início do celular em páginas (Dez/2026, appliquei-inicio-paginas.js).
  'fn:ctlIrParaTipo':
    'entrou/saiu/guardou do resumo do web levam ao extrato filtrado; no celular são os blocos Entra/Sai/Guarda no topo de Lançamentos (pgLancTile), e Cartão, Investimentos ou Sonhos sozinhos ficam em Filtros → Tipo',
  'fn:filtrarExtrato':
    "abas de tipo do extrato do web; no celular os blocos Entra/Sai/Guarda de Lançamentos (pgLancTile) e, um tipo por vez como no web, a gaveta Filtros → Tipo (mudarRascunhoFiltros('tipo')); o ativo vira etiqueta removível",
  'fn:filtrarExtratoPorBusca':
    'busca do extrato do web; no celular é o campo "Buscar ou lançar" fixo em Lançamentos (pgBuscaDigitar → filtrarExtratoPorBusca), que também lança o que não acha',
  'fn:verCategoriaNoExtrato':
    'categoria do plano no web leva ao extrato filtrado; no celular é tocar na categoria em Para onde foi e "Ver os N lançamentos" na folha dela (pgFoiCategoria → pgFoiVerLancamentos → filtrarExtratoPorCategoria)',
  'fn:definirLimiteRapido':
    '"+ Limite" da categoria no web; no celular é tocar na categoria em Para onde foi e usar − / + e "Salvar o limite" na folha dela (pgFoiCategoria → pgFoiSalvarLimite → definirLimiteCategoria); "Ver todos os limites e a soma" abre o mesmo abrirMontarPlano',
  'fn:mudarMesesDRE':
    'período da projeção no web; no celular 12 meses, 2, 3 e 4 anos ficam no topo de Próximos meses (pgProxPeriodo, mesmo estado qtdMesesDRE); o "Passado" vira o seletor de mês do Início: cada mês passado abre em Lançamentos, Para onde foi e Como o mês fechou (com a sobra dos meses anteriores)',
  'fn:projVerNoExtrato':
    '"Ver no extrato" do mês da projeção no web; no celular é "Ver lançamentos" na conta do mês em Próximos meses (pgProxVerLancamentos: vai ao mês e abre Lançamentos)',
  // Carteira no celular numa tela só (Dez/2026): o cabeçalho do perfil e a
  // educação do computador moram nas folhas.
  'fn:cartEditarPerfil':
    '"Refazer questionário" do web; no celular é o chip do perfil no topo da Carteira → folha "Seu perfil e o aporte" → "Refazer as perguntas" (mobCartPerfil → mobCartRefazer → cartEditarPerfil); cada resposta também se muda sozinha ali (mobCartPergunta)',
  '#cartPerfilMsg':
    'texto do perfil (toque para ler) no web; no celular ele aparece inteiro na folha "Seu perfil e o aporte" (mobCartPerfil)',
  'fn:cartTrocarLente':
    'lentes de análise do web; no celular ficam em "Por que esses ativos?", com os pesos de cada pilar (mobCartPorque → mobCartLente → cartTrocarLente)',
  'fn:cartAbrirCustom':
    '"Personalizar" do web; no celular é a folha "Seu perfil e o aporte" → "Personalizar a divisão" (mobCartPerfil → mobCartPersonalizar → cartAbrirCustom), com − e + no lugar dos controles deslizantes',
  'SUMMARY:Entenda cada classe':
    'no web a explicação das classes fica recolhida em "Entenda cada classe"; no celular cada classe explica a si mesma na folha dela ("O que são ações?", mobCartClasse → mobCartEdu)',
  'fn:filtrarExtratoPorOrigem':
    'no celular conta/cartão fica na gaveta "Filtros" do extrato (abrirFolhaFiltros → Conta ou cartão → Ver N lançamentos); a ativa vira etiqueta removível',
};

/** Roda NA PÁGINA: coleta as ações visíveis sob `raizSel` (default: a aba ativa). */
function coletarNaPagina(raizSel) {
  const raiz = raizSel ? document.querySelector(raizSel) : document.querySelector('.section.ativa');
  if (!raiz) return { '!raiz-ausente': 1 };
  const visivel = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let x = el; x && x !== document.body; x = x.parentElement) {
      const cs = getComputedStyle(x);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    }
    return true;
  };
  const out = {};
  raiz
    .querySelectorAll(
      'button, a, input:not([type=hidden]), select, textarea, [onclick], [role=button], summary'
    )
    .forEach((el) => {
      // As ações do extrato no celular moram num painel revelado por deslize
      // (ou toque): estão no DOM e a um gesto de distância.
      const porGesto = !!el.closest('#extratoUnificado [id^="acao-pagar-list-"]');
      if (!porGesto && !visivel(el)) return;
      const oc = (
        el.getAttribute('onclick') ||
        el.getAttribute('onchange') ||
        el.getAttribute('oninput') ||
        ''
      )
        .replace(/event\.(stopPropagation|preventDefault)\(\)\s*;?/g, '')
        .replace(/^\s*if\s*\([^)]*\)\s*/, '');
      const fn = (oc.match(/([A-Za-z_$][\w$]*)\s*\(/) || [])[1];
      const chave = fn
        ? 'fn:' + fn
        : el.id
          ? '#' + el.id.replace(/\d{6,}/g, 'N')
          : el.tagName +
            ':' +
            (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 30);
      out[chave] = (out[chave] || 0) + 1;
    });
  return out;
}

/** Roda NA PÁGINA: abre tudo que é recolhível na aba ativa. */
function abrirRecolhiveisNaPagina() {
  const sec = document.querySelector('.section.ativa');
  if (!sec) return;
  sec.querySelectorAll('details').forEach((d) => (d.open = true));
  sec.querySelectorAll('[data-aberto]').forEach((d) => (d.dataset.aberto = '1'));
  sec.querySelectorAll('.rich-expand').forEach((d) => d.classList.add('aberto'));
}

/** Roda NA PÁGINA: troca de aba pelo botão da sidebar (o caminho real). */
function irParaAbaNaPagina(aba) {
  const btn = Array.from(document.querySelectorAll('#mainSidebar .menu-btn')).find((b) =>
    (b.getAttribute('onclick') || '').includes("'" + aba + "'")
  );
  if (btn) btn.click();
}

/**
 * Percorre todas as telas e janelas num `page` já aberto e pronto.
 * `modo` é 'desk' ou 'mob'; `recarregar` volta a página ao estado inicial
 * entre uma janela e outra (cada uma deixa o DOM sujo).
 */
async function percorrer(page, modo, recarregar) {
  const rel = {};
  for (const aba of ABAS) {
    await page.evaluate(irParaAbaNaPagina, aba);
    await page.waitForTimeout(600);
    await page.evaluate(abrirRecolhiveisNaPagina);
    const soMob = (o) => (modo === 'mob' ? o[aba] || [] : []);
    const estados = [null].concat(soMob(ESTADOS_MOB_ANTES), ESTADOS[aba] || [], soMob(ESTADOS_MOB));
    const acc = {};
    for (const e of estados) {
      if (e) {
        await page.evaluate(e);
        await page.waitForTimeout(300);
        await page.evaluate(abrirRecolhiveisNaPagina);
      }
      Object.assign(acc, await page.evaluate(coletarNaPagina, null));
    }
    rel[aba] = acc;
  }
  for (const [aba, abre, raiz, estadosMob] of OVERLAYS) {
    await page.evaluate(irParaAbaNaPagina, aba);
    await page.waitForTimeout(400);
    await page.evaluate(abre);
    await page.waitForTimeout(450);
    const acc = await page.evaluate(coletarNaPagina, raiz);
    for (const e of modo === 'mob' ? estadosMob || [] : []) {
      await page.evaluate(e);
      await page.waitForTimeout(300);
      Object.assign(acc, await page.evaluate(coletarNaPagina, raiz));
    }
    rel['janela ' + raiz] = acc;
    await recarregar();
  }
  return rel;
}

/** Compara os dois relatórios: o que o desktop tem e o celular não alcança. */
function soNoDesktop(desk, mob) {
  const faltas = [];
  for (const lugar of Object.keys(desk)) {
    for (const chave of Object.keys(desk[lugar])) {
      if (mob[lugar] && chave in mob[lugar]) continue;
      if (EQUIVALENTES[chave]) continue;
      faltas.push(lugar + ' → ' + chave);
    }
  }
  return faltas;
}

module.exports = {
  ABAS,
  ESTADOS,
  ESTADOS_MOB,
  ESTADOS_MOB_ANTES,
  OVERLAYS,
  EQUIVALENTES,
  coletarNaPagina,
  abrirRecolhiveisNaPagina,
  irParaAbaNaPagina,
  percorrer,
  soNoDesktop,
};
