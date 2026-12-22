/**
 * Appliquei — ABA 2: Controle Financeiro e DRE.
 *
 * Extraído de web/appliquei-app.js (Onda 3). Classic script, carregado
 * DEPOIS de app.js porque depende de state global (transacoes, cartoes)
 * e helpers (formatarMoeda em app.js, parseBRL/mostrarToast em utils.js).
 *
 * Estado local da aba: visaoMes, visaoAno, qtdMesesDRE, offsetMesesDRE,
 * chartComposicao. Funções top-level são globais — chamadas por troca
 * de aba e por onclick handlers no HTML (~80 referências).
 *
 * Sem IIFEs de parse-time — pode carregar em qualquer momento depois
 * de app.js.
 */

// --- ABA 2: CONTROLE FINANCEIRO E DRE ---
var visaoMes = new Date().getMonth();
var visaoAno = new Date().getFullYear();
var qtdMesesDRE = 12; // Variável de controle das abas do DRE
var offsetMesesDRE = 0; // Deslocamento em meses do início do DRE (negativo = passado)
var chartComposicao = null;

function mudarMesVisao(delta) {
  visaoMes += delta;
  if (visaoMes > 11) {
    visaoMes = 0;
    visaoAno++;
  }
  if (visaoMes < 0) {
    visaoMes = 11;
    visaoAno--;
  }
  atualizarTelaControle();
}

function irParaMesAtual() {
  const dataHoje = new Date();
  visaoMes = dataHoje.getMonth();
  visaoAno = dataHoje.getFullYear();
  atualizarTelaControle();
}

function selecionarMesVisao() {
  const inputVal = document.getElementById('inputMesAnoVisao').value;
  if (inputVal) {
    const partes = inputVal.split('-');
    visaoAno = parseInt(partes[0]);
    visaoMes = parseInt(partes[1]) - 1;
    atualizarTelaControle();
  }
}

function mudarMesesDRE(e, meses, offset = 0) {
  qtdMesesDRE = meses;
  offsetMesesDRE = offset;
  const grupoBotoes = e.currentTarget.parentElement;
  const escopo = grupoBotoes || document;
  escopo.querySelectorAll('.btn-tab-dre').forEach((btn) => btn.classList.remove('ativo'));
  e.currentTarget.classList.add('ativo');
  // "12 passados" deixava o título "Próximos meses" sobre meses que já foram.
  const tit = document.getElementById('tituloProjecao');
  if (tit) tit.textContent = offset < 0 ? 'Últimos ' + meses + ' meses' : 'Próximos meses';
  // No celular o título está no alto da página (o h2 some ali).
  const voltar = document.getElementById('mobVoltarTit');
  const ctl = document.getElementById('controle');
  if (tit && voltar && ctl && ctl.dataset.mobAbaAtiva === 'projecao')
    voltar.textContent = tit.textContent;
  atualizarTelaControle();
}

// Categorias cujo lançamento carrega a instituição (campo `banco`). Entradas
// (receita/resgate) exigem; despesas é opcional, mas quando informado abate o
// caixa da instituição certa em "Por instituição" (Meu Patrimônio) — sem isso
// a despesa paga caía num bucket "Sem banco".
function controleCategoriaUsaBanco(cat) {
  return (
    cat === 'receita' ||
    cat === 'resgate_investimento' ||
    cat === 'despesa_fixa' ||
    cat === 'despesa_variavel'
  );
}
// Toda despesa precisa estar atrelada a um banco — assim "Meu Patrimônio"
// abate o valor pago da instituição certa (ex.: PicPay 500 → conta de 400 paga
// → caixa 100). Antes só receita/resgate eram obrigatórios e despesas sem banco
// caíam num bucket "Sem banco", deixando o saldo da instituição inflado.
function controleBancoObrigatorio(cat) {
  return (
    cat === 'receita' ||
    cat === 'resgate_investimento' ||
    cat === 'despesa_fixa' ||
    cat === 'despesa_variavel'
  );
}

// === Categorização de despesas (alimentação, saúde, transporte...) ===
// Lista fixa + categorias dinâmicas criadas pelo usuário ("➕ Outros").
var CATEGORIAS_DESPESA_PADRAO = [
  { v: 'moradia', label: '🏠 Moradia' },
  { v: 'alimentacao', label: '🛒 Alimentação' },
  { v: 'transporte', label: '🚗 Transporte' },
  { v: 'saude', label: '⚕️ Saúde' },
  { v: 'educacao', label: '📚 Educação' },
  { v: 'lazer', label: '🍿 Lazer e Assinaturas' },
  { v: 'cuidados_pessoais', label: '💆 Cuidados Pessoais' },
  { v: 'pets', label: '🐶 Pets' },
  { v: 'impostos_taxas', label: '🏦 Impostos e Taxas' },
];

function obterCategoriasDespesaCustom() {
  try {
    const arr = JSON.parse(localStorage.getItem('futurorico_categoriasDespesa') || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function salvarCategoriasDespesaCustom(arr) {
  try {
    localStorage.setItem('futurorico_categoriasDespesa', JSON.stringify(arr));
    if (window.AppliqueiCloudSync && typeof AppliqueiCloudSync.forceFlush === 'function')
      AppliqueiCloudSync.forceFlush();
  } catch (e) {
    console.error('[categoriasDespesa] localStorage', e);
  }
}

// A chave futurorico_categoriasDespesa guarda um array que faz TRÊS papéis, para
// não precisar de uma segunda chave (que teria de entrar no sync, no backup e no
// "Recomeçar do zero"):
//   { v, label }          categoria criada pelo usuário
//   { v, label } com v de padrão   renomeia aquela categoria padrão
//   { v, oculta: true }   esconde a categoria (padrão ou criada)
// Arrays antigos, que só tinham categorias criadas, continuam válidos.

function ehCategoriaDespesaPadrao(v) {
  return CATEGORIAS_DESPESA_PADRAO.some((c) => c.v === v);
}

// Categorias visíveis, na ordem: padrões primeiro, depois as criadas.
function obterCategoriasDespesa() {
  const ajustes = obterCategoriasDespesaCustom();
  const porV = {};
  ajustes.forEach((a) => {
    if (a && a.v) porV[a.v] = a;
  });

  const out = [];
  CATEGORIAS_DESPESA_PADRAO.forEach((c) => {
    const a = porV[c.v];
    if (a && a.oculta) return;
    out.push({ v: c.v, label: (a && a.label) || c.label, padrao: true });
  });
  ajustes.forEach((a) => {
    if (!a || !a.v || a.oculta || ehCategoriaDespesaPadrao(a.v)) return;
    out.push({ v: a.v, label: a.label, padrao: false });
  });
  return out;
}

// Inclui as ocultas — lançamentos antigos (ou vindos de outro aparelho) ainda
// apontam para elas e precisam de rótulo. Sem isto o extrato mostraria o slug.
function rotuloCategoriaDespesa(v) {
  if (!v) return '';
  const ajuste = obterCategoriasDespesaCustom().find((x) => x && x.v === v);
  if (ajuste && ajuste.label) return ajuste.label;
  const padrao = CATEGORIAS_DESPESA_PADRAO.find((x) => x.v === v);
  if (padrao) return padrao.label;
  return v;
}

// Quantos lançamentos usam a categoria — a exclusão precisa dizer isso ao
// usuário antes de mexer no histórico dele.
function contarLancamentosDaCategoria(v) {
  if (!v || typeof transacoes === 'undefined') return 0;
  return transacoes.filter((t) => t.categoriaDespesa === v).length;
}

// Move (ou limpa, com destino vazio) a categoria dos lançamentos. Grava via
// localStorage.setItem porque é o interceptador de appliquei-utils.js que avisa
// o cloud-sync — sem ele a mudança ficaria só neste aparelho.
function reatribuirCategoriaDespesa(de, para) {
  if (!de || typeof transacoes === 'undefined') return 0;
  let n = 0;
  transacoes.forEach((t) => {
    if (t.categoriaDespesa !== de) return;
    if (para) t.categoriaDespesa = para;
    else delete t.categoriaDespesa;
    n++;
  });
  if (n) salvarTransacoes();
  return n;
}

// Slug estável a partir do nome. É a chave gravada em t.categoriaDespesa, por
// isso NUNCA é recalculada ao renomear — só o label muda.
function slugCategoriaDespesa(nome) {
  return (
    (nome || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'outros'
  );
}

function categoriaDespesaUsada(cat) {
  return cat === 'despesa_fixa' || cat === 'despesa_variavel' || cat === 'cartao_credito';
}

function popularSelectCategoriaDespesa(selecionado) {
  const sel = document.getElementById('categoriaDespesa');
  if (!sel) return;
  const atual = selecionado != null ? selecionado : sel.value;
  const opts = obterCategoriasDespesa()
    .map((c) => `<option value="${c.v}">${c.label}</option>`)
    .join('');
  sel.innerHTML =
    `<option value="" disabled ${atual ? '' : 'selected'}>Selecione...</option>` +
    opts +
    `<option value="__nova__">➕ Adicionar nova categoria</option>`;
  if (atual && atual !== '__nova__' && obterCategoriasDespesa().some((c) => c.v === atual))
    sel.value = atual;
  onChangeCategoriaDespesa();
}

// Emojis sugeridos para o usuário escolher ao criar uma categoria de despesa.
var EMOJIS_CATEGORIA_DESPESA = [
  '🏷️',
  '🏠',
  '🛒',
  '🚗',
  '⚕️',
  '📚',
  '🍿',
  '💆',
  '🐶',
  '🏦',
  '✈️',
  '🎁',
  '👕',
  '💡',
  '📱',
  '🎮',
  '🍔',
  '☕',
  '🏋️',
  '💊',
  '🎓',
  '🐱',
  '🧾',
  '💳',
  '🚌',
  '⛽',
  '🎉',
  '💼',
  '🔧',
  '🌱',
  '👶',
  '🎵',
  '📷',
  '🍷',
  '🛠️',
  '🧹',
  '🎬',
  '💄',
  '⚽',
  '💰',
];

// O picker serve dois formulários: o de criar categoria dentro do lançamento
// (sufixo '') e o de Configurações (sufixo 'Config'). Os ids são os mesmos com
// o sufixo colado no fim.
function _idsEmojiCategoria(sufixo) {
  const s = sufixo || '';
  return {
    picker: 'categoriaDespesaEmojiPicker' + s,
    hidden: 'categoriaDespesaNovaEmoji' + s,
    btn: 'categoriaDespesaNovaEmojiBtn' + s,
    nome: 'categoriaDespesaNova' + s,
  };
}

function renderEmojiPickerCategoria(sufixo) {
  const ids = _idsEmojiCategoria(sufixo);
  const picker = document.getElementById(ids.picker);
  if (!picker) return;
  const atual = document.getElementById(ids.hidden)?.value || '🏷️';
  const suf = sufixo || '';
  picker.innerHTML = EMOJIS_CATEGORIA_DESPESA.map(
    (e) =>
      `<button type="button" onclick="selecionarEmojiCategoria('${e}','${suf}')" style="width:34px;height:34px;display:flex;align-items:center;justify-content:center;font-size:18px;line-height:1;border-radius:8px;cursor:pointer;background:transparent;border:1.5px solid ${e === atual ? 'var(--cor-primaria)' : 'transparent'};">${e}</button>`
  ).join('');
}

function toggleEmojiPickerCategoria(sufixo) {
  const picker = document.getElementById(_idsEmojiCategoria(sufixo).picker);
  if (!picker) return;
  const aberto = picker.style.display === 'flex';
  if (aberto) {
    picker.style.display = 'none';
  } else {
    renderEmojiPickerCategoria(sufixo);
    picker.style.display = 'flex';
  }
}

function definirEmojiCategoria(emoji, sufixo) {
  const ids = _idsEmojiCategoria(sufixo);
  const hidden = document.getElementById(ids.hidden);
  const btn = document.getElementById(ids.btn);
  if (hidden) hidden.value = emoji;
  if (btn) btn.textContent = emoji;
  const picker = document.getElementById(ids.picker);
  if (picker) picker.style.display = 'none';
}

function resetarEmojiCategoriaNova(sufixo) {
  definirEmojiCategoria('🏷️', sufixo);
}

function selecionarEmojiCategoria(emoji, sufixo) {
  definirEmojiCategoria(emoji, sufixo);
  document.getElementById(_idsEmojiCategoria(sufixo).nome)?.focus();
}

function onChangeCategoriaDespesa() {
  const sel = document.getElementById('categoriaDespesa');
  const novaWrap = document.getElementById('grupoCategoriaDespesaNova');
  if (!sel || !novaWrap) return;
  novaWrap.style.display = sel.value === '__nova__' ? 'block' : 'none';
  avisarCategoriaParecida('');
  const picker = document.getElementById('categoriaDespesaEmojiPicker');
  if (picker) picker.style.display = 'none';
  if (sel.value === '__nova__') document.getElementById('categoriaDespesaNova')?.focus();
}

// Resolve a categoria de despesa do formulário. Se "Outros" foi escolhido,
// normaliza o texto livre num slug, cadastra para o perfil (se inédito) e
// devolve o valor. Retorna null para categorias que não usam o campo.
function resolverCategoriaDespesaSelecionada(categoriaContabil) {
  if (!categoriaDespesaUsada(categoriaContabil)) return null;
  const sel = document.getElementById('categoriaDespesa');
  if (!sel) return null;
  let valor = sel.value;
  if (valor === '__nova__') {
    const nome = normalizarNomeCategoria(document.getElementById('categoriaDespesaNova')?.value);
    if (!nome) return null;
    const slug = slugCategoriaDespesa(nome);
    if (obterCategoriasDespesa().some((c) => c.v === slug)) return slug;
    const emoji = (document.getElementById('categoriaDespesaNovaEmoji')?.value || '🏷️').trim();
    // O slug pode colidir com uma categoria oculta (o usuário escondeu "Pets" e
    // agora digitou "Pets"). Reativa a existente em vez de criar uma duplicata
    // que ficaria invisível atrás da regra de ocultação.
    const ajustes = obterCategoriasDespesaCustom();
    const oculta = ajustes.find((a) => a && a.v === slug && a.oculta);
    if (oculta) {
      delete oculta.oculta;
      oculta.label = `${emoji} ${nome}`;
    } else {
      ajustes.push({ v: slug, label: `${emoji} ${nome}` });
    }
    salvarCategoriasDespesaCustom(ajustes);
    return slug;
  }
  return valor || null;
}

// --- Categoria repetida -----------------------------------------------------
// Sem aviso, quem digita "FARMACIA" cria uma categoria nova ao lado de Saúde, e
// "CABELEIREIRO" ao lado de Cuidados Pessoais: o gasto de saúde passa a morar
// em dois lugares, e nem o limite nem a média da categoria batem mais. Na hora
// de criar, o app aponta a categoria que já existe. É sugestão, não trava:
// quem quer mesmo separar Farmácia de Saúde continua podendo.

// Palavras que, sozinhas, já dizem qual categoria padrão é a casa do gasto.
// Comer fora (padaria, restaurante) fica de fora de propósito: separar isso
// de Alimentação é uma escolha legítima de controle.
var SINONIMOS_CATEGORIA_PADRAO = {
  saude: [
    'farmacia',
    'drogaria',
    'remedio',
    'medico',
    'consulta',
    'dentista',
    'exame',
    'hospital',
    'plano de saude',
  ],
  cuidados_pessoais: [
    'cabeleireiro',
    'cabelo',
    'salao',
    'barbeiro',
    'barbearia',
    'manicure',
    'unha',
    'estetica',
    'beleza',
    'cosmetico',
    'perfumaria',
  ],
  transporte: [
    'combustivel',
    'gasolina',
    'etanol',
    'posto',
    'estacionamento',
    'uber',
    'onibus',
    'metro',
    'pedagio',
    'oficina',
  ],
  alimentacao: ['mercado', 'supermercado', 'acougue', 'mistura', 'hortifruti', 'feira', 'sacolao'],
  moradia: ['aluguel', 'condominio', 'luz', 'energia', 'agua', 'gas', 'internet'],
  lazer: ['assinatura', 'streaming', 'cinema', 'passeio'],
  educacao: ['escola', 'faculdade', 'curso', 'livro', 'material escolar'],
  pets: ['pet', 'veterinario', 'racao', 'petshop'],
  impostos_taxas: ['imposto', 'taxa', 'iptu', 'ipva', 'contabilidade', 'tarifa'],
};

/** "Plano de Saúde!" → "plano de saude" (sem acento, sem emoji, sem o "s" do plural). */
function _normCategoria(txt) {
  return String(txt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((p) => (p.length > 3 ? p.replace(/s$/, '') : p))
    .join(' ');
}

/** Nome digitado → nome gravado. Tudo em maiúsculas vira "Farmacia" (caixa
 *  alta parece outra categoria na lista e grita no extrato); espaços em
 *  excesso somem. Quem escreveu com maiúsculas e minúsculas fica como está. */
function normalizarNomeCategoria(nome) {
  const limpo = String(nome || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!limpo) return '';
  const letras = limpo.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (letras.length > 3 && letras === letras.toUpperCase()) {
    const minusculas = ['e', 'de', 'da', 'do', 'das', 'dos', 'a', 'o'];
    return limpo
      .toLowerCase()
      .split(' ')
      .map((p, i) => (i > 0 && minusculas.includes(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
      .join(' ');
  }
  return limpo.charAt(0).toUpperCase() + limpo.slice(1);
}

/** A categoria visível que já cobre `nome`, ou null. `ignorar` é o slug da
 *  própria categoria (na lista de Configurações ela não conta como repetida). */
function categoriaParecida(nome, ignorar) {
  const n = _normCategoria(nome);
  if (n.length < 3) return null;
  const visiveis = obterCategoriasDespesa().filter((c) => c.v !== ignorar);
  const palavras = ' ' + n + ' ';
  // 1) Mesmo nome (ou um contém o outro como palavra inteira): "Saúde" e
  //    "Saude e farmácia", "Pets" e "Pet".
  for (const c of visiveis) {
    const r = _normCategoria(_partesRotuloCategoria(c.label).nome);
    if (!r) continue;
    if (r === n || palavras.includes(' ' + r + ' ') || (' ' + r + ' ').includes(palavras)) return c;
  }
  // 2) Sinônimo de uma categoria padrão.
  for (const c of visiveis) {
    const sin = SINONIMOS_CATEGORIA_PADRAO[c.v];
    if (sin && sin.some((x) => palavras.includes(' ' + _normCategoria(x) + ' '))) return c;
  }
  return null;
}

function _escCategoria(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Liga ao digitar o nome de uma categoria nova. sufixo '' = formulário de
 *  lançamento, 'Config' = Configurações. Renomear não avisa. */
function avisarCategoriaParecida(sufixo) {
  const suf = sufixo || '';
  const aviso = document.getElementById('categoriaParecidaAviso' + suf);
  if (!aviso) return;
  const input = document.getElementById('categoriaDespesaNova' + suf);
  const editando = input && input.dataset ? input.dataset.editandoV || '' : '';
  const c = input && !editando ? categoriaParecida(input.value) : null;
  if (!c) {
    aviso.hidden = true;
    aviso.innerHTML = '';
    return;
  }
  aviso.hidden = false;
  aviso.innerHTML =
    '<span>Já existe <b>' +
    _escCategoria(c.label) +
    '</b>. Usar a mesma deixa o gasto num lugar só.</span>' +
    '<button type="button" class="btn-secundario" onclick="usarCategoriaParecida(\'' +
    c.v +
    "','" +
    suf +
    '\')">Usar essa</button>';
}

function usarCategoriaParecida(v, sufixo) {
  const suf = sufixo || '';
  const input = document.getElementById('categoriaDespesaNova' + suf);
  if (input) input.value = '';
  avisarCategoriaParecida(suf);
  if (suf === 'Config') {
    cancelarCategoriaConfig();
    return mostrarToast(
      'Ok, nada foi criado. Use ' + rotuloCategoriaDespesa(v) + ' nos lançamentos.',
      'sucesso'
    );
  }
  const sel = document.getElementById('categoriaDespesa');
  if (sel) sel.value = v;
  onChangeCategoriaDespesa();
  if (typeof lancUiSincronizar === 'function') lancUiSincronizar();
}

/** Configurações: junta uma categoria criada na parecida — é a exclusão com o
 *  destino dos lançamentos já escolhido. */
function juntarCategoriaConfig(de, para) {
  pedirExclusaoCategoriaConfig(de);
  const sel = document.getElementById('categoriaConfigDestino');
  if (sel) sel.value = para;
}

// ============================================================
// === Categorias de despesa: gerenciar em Configurações     ===
// ============================================================
// Criar já existia (pelo próprio formulário de lançamento); editar e excluir
// não. A lista vive no modal de Configurações, no mesmo padrão dos cartões.
//
// Duas regras que sustentam o resto:
//   1. RENOMEAR NUNCA MEXE NO SLUG. O slug (`v`) é o que está gravado em
//      t.categoriaDespesa de cada lançamento; recalculá-lo a partir do nome
//      novo desligaria a categoria de todo o histórico dela em silêncio.
//   2. PADRÃO OCULTA, CRIADA EXCLUI. As 9 padrões são código, não dado — não
//      dá para removê-las de verdade, então somem do formulário e voltam pelo
//      botão de restaurar. As criadas pelo usuário somem para valer.

// v da categoria aguardando confirmação de exclusão (linha expandida na lista).
var categoriaConfigExcluindo = null;

// Limite por mês de uma categoria. Mora no mesmo array de ajustes
// ({ v, limite }) — sem chave nova para sync, backup e "Recomeçar do zero".
function obterLimiteCategoria(v) {
  if (!v) return 0;
  const a = obterCategoriasDespesaCustom().find((x) => x && x.v === v);
  const n = a ? Number(a.limite) : 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function definirLimiteCategoria(v, valor) {
  if (!v) return;
  const ajustes = obterCategoriasDespesaCustom();
  _ajustarLimiteNoArray(ajustes, v, valor);
  salvarCategoriasDespesaCustom(ajustes);
}

/** O mesmo de definirLimiteCategoria, sem gravar: a montagem do plano muda
 *  vários limites e grava UMA vez (um sync, não doze). */
function _ajustarLimiteNoArray(ajustes, v, valor) {
  const n = Number(valor);
  let a = ajustes.find((x) => x && x.v === v);
  if (n > 0) {
    if (!a) {
      a = { v };
      ajustes.push(a);
    }
    a.limite = Math.round(n * 100) / 100;
  } else if (a) {
    delete a.limite;
    // Padrão sem rótulo próprio nem oculta: o ajuste só existia pelo limite.
    if (ehCategoriaDespesaPadrao(v) && !a.label && !a.oculta) ajustes.splice(ajustes.indexOf(a), 1);
  }
}

/** Grava vários limites de uma vez. valores: { slug: número } (0 = sem limite). */
function aplicarLimitesEmLote(valores) {
  const ajustes = obterCategoriasDespesaCustom();
  Object.keys(valores || {}).forEach((v) => _ajustarLimiteNoArray(ajustes, v, valores[v]));
  salvarCategoriasDespesaCustom(ajustes);
}

/** Situação do limite: null sem limite; senão { limite, pct, estado }
 *  com estado 'ok' | 'perto' (80% ou mais) | 'passou'. */
function situacaoLimiteCategoria(valor, limite) {
  if (!(limite > 0)) return null;
  const pct = Math.round(((Number(valor) || 0) / limite) * 100);
  return { limite, pct, estado: pct > 100 ? 'passou' : pct >= 80 ? 'perto' : 'ok' };
}

/** Frase para o aviso de "lançamento salvo" quando ele leva a categoria
 *  a 80% do limite ou além. Vazio quando não há o que avisar. */
function complementoLimiteCategoria(novos) {
  const vistos = new Set();
  const frases = [];
  (novos || []).forEach((t) => {
    if (!t || !t.categoriaDespesa || !categoriaDespesaUsada(t.categoria)) return;
    const chave = t.categoriaDespesa + '|' + t.mes + '|' + t.ano;
    if (vistos.has(chave)) return;
    vistos.add(chave);
    const lim = obterLimiteCategoria(t.categoriaDespesa);
    if (!lim) return;
    const gasto = Number(calcularDespesasPorCategoria(t.mes, t.ano)[t.categoriaDespesa]) || 0;
    const sit = situacaoLimiteCategoria(gasto, lim);
    const estado = estadoLimiteCategoria(t.categoriaDespesa, t.mes, t.ano, gasto, lim);
    const nome = rotuloCategoriaDespesa(t.categoriaDespesa);
    if (sit.estado === 'passou')
      frases.push(
        nome + ' passou do limite: ' + formatarMoeda(gasto) + ' de ' + formatarMoeda(lim) + '.'
      );
    else if (estado === 'perto') frases.push(nome + ' chegou a ' + sit.pct + '% do limite.');
    else if (estado === 'ritmo') {
      const r = ritmoLimiteCategoria(t.categoriaDespesa, t.mes, t.ano);
      if (r)
        frases.push(
          nome +
            ' está ' +
            formatarMoeda(r.acima) +
            ' acima do ritmo do mês: ' +
            (r.diasRestantes >= 7
              ? 'cabem ' + formatarMoeda(r.porSemana) + ' por semana até o fim.'
              : 'cabem ' + formatarMoeda(r.porDia) + ' por dia até o fim.')
        );
    }
  });
  return frases.length ? ' ' + frases.slice(0, 2).join(' ') : '';
}

// --- Ritmo do limite -------------------------------------------------------
// O aviso de 80% só olha QUANTO já foi, não QUANDO. No dia 8 (27% do mês),
// ter gasto 60% do limite de Mercado já é o sinal — e o aviso de 80% ficava
// calado até ser tarde. O ritmo compara o gasto com a fração do mês que já
// passou e diz quanto ainda cabe por semana (ou por dia, na última semana).
//
// O limite continua sendo UM número por mês: é o ciclo da renda e das contas.
// Semana e dia são a mesma régua mostrada em pedaços menores, sem segunda
// configuração para manter em sincronia.
//
// Só a parte VARIÁVEL entra no ritmo. O fixo da categoria (dízimo, plano,
// parcela, assinatura) já está decidido no começo do mês: se entrasse, a
// categoria nasceria "acima do ritmo" no dia 1. O fixo sai do limite antes, e
// o que sobra é o que dá para gastar no dia a dia.

/** Gasto já comprometido ao entrar no mês: fixo, recorrente, parcela, fixo do cartão. */
function lancamentoComprometido(t) {
  if (!t) return false;
  if (t.categoria === 'despesa_fixa' || t.cartaoFixoMensal) return true;
  if (t.categoria === 'cartao_credito') return /\(\d+\/\d+\)\s*$/.test(String(t.descricao || ''));
  return !!t.groupId;
}

/** Ritmo do limite de uma categoria no mês corrente (pura sobre `transacoes`).
 *  null quando não há limite, o mês não é o de `hoje`, ou o fixo já come o
 *  limite inteiro (aí o estado do limite já diz tudo). */
function ritmoLimiteCategoria(slug, mes, ano, hoje) {
  const limite = obterLimiteCategoria(slug);
  if (!limite || typeof transacoes === 'undefined') return null;
  const h = hoje || new Date();
  if (h.getMonth() !== mes || h.getFullYear() !== ano) return null;
  const { fixo, variavel } = fixoVariavelCategoria(slug, mes, ano);
  const livre = limite - fixo;
  if (livre <= 0.005) return null;
  const diasMes = new Date(ano, mes + 1, 0).getDate();
  const dia = h.getDate();
  const esperado = (livre * dia) / diasMes;
  const restante = livre - variavel;
  const diasRestantes = diasMes - dia + 1; // hoje ainda conta
  const porDia = Math.max(0, restante) / diasRestantes;
  const porSemana = diasRestantes >= 7 ? porDia * 7 : Math.max(0, restante);
  const acima = variavel - esperado;
  // Folga de 10% do livre (mínimo R$ 20): uma compra de mercado maior num
  // dia não pode acender o aviso sozinha.
  const folga = Math.max(livre * 0.1, 20);
  const estado = restante < -0.005 ? 'passou' : acima > folga ? 'acima' : 'ok';
  return {
    limite,
    fixo,
    variavel,
    livre,
    esperado,
    restante,
    diasRestantes,
    porDia,
    porSemana,
    acima,
    estado,
  };
}

/** Categoria quase toda fixa (Moradia: R$ 11 livres de R$ 2.300): "cabe
 *  R$ 3,53 por semana" é ruído — o que ela tem é conta, não ritmo. */
function ritmoTemFolgaUtil(r) {
  return !!r && r.livre >= Math.max(50, r.limite * 0.1);
}

/** "cabe R$ 95 por semana" / "R$ 180 acima do ritmo" — vazio sem ritmo. */
function textoRitmoLimite(r) {
  if (!r || r.estado === 'passou') return '';
  if (r.estado === 'acima') return formatarMoeda(r.acima) + ' acima do ritmo';
  if (!ritmoTemFolgaUtil(r)) return '';
  if (r.diasRestantes >= 7) return 'cabe ' + formatarMoeda(r.porSemana) + ' por semana';
  return 'cabe ' + formatarMoeda(r.porDia) + ' por dia';
}

/** Quanto da categoria no mês é fixo (comprometido) e quanto é variável. */
function fixoVariavelCategoria(slug, mes, ano) {
  let fixo = 0;
  let variavel = 0;
  if (typeof transacoes === 'undefined') return { fixo, variavel };
  transacoes.forEach((t) => {
    if (t.mes !== mes || t.ano !== ano || t.categoriaDespesa !== slug) return;
    if (!categoriaDespesaUsada(t.categoria)) return;
    if (lancamentoComprometido(t)) fixo += Number(t.valor) || 0;
    else variavel += Number(t.valor) || 0;
  });
  return { fixo, variavel };
}

// --- Estado do limite ---------------------------------------------------------
// "Chegou a 80%" virava laranja em Moradia com R$ 2.288 de R$ 2.300 — só
// contas fixas, exatamente o planejado. O estado agora olha o que ainda pode
// mudar: 'perto' é quando o VARIÁVEL já usou 80% do que sobra depois do fixo.
//   'passou' gasto acima do limite
//   'ritmo'  mês corrente, variável acima do ritmo (ver ritmoLimiteCategoria)
//   'perto'  variável em 80% ou mais do que o fixo deixou livre
//   'ok'     dentro
function estadoLimiteCategoria(slug, mes, ano, valor, limite, hoje) {
  if (!(limite > 0)) return null;
  if ((Number(valor) || 0) > limite + 0.005) return 'passou';
  const fv = fixoVariavelCategoria(slug, mes, ano);
  const livre = limite - fv.fixo;
  if (livre > 0.005 && fv.variavel >= livre * 0.8) return 'perto';
  const r = ritmoLimiteCategoria(slug, mes, ano, hoje);
  if (r && r.estado === 'acima') return 'ritmo';
  return 'ok';
}

// --- Plano do mês -------------------------------------------------------------
// A soma dos limites É o plano: quanto da renda já tem destino, como ele se
// divide entre as categorias, quanto sobra, e como o mês está indo contra ele.
// Sem tela nova para configurar — o plano nasce dos limites por categoria.

/** Cor FIXA da categoria. Antes a cor vinha da posição na lista (por gasto em
 *  um bloco, por limite no outro), e Dízimo era laranja no plano e roxo no
 *  "Para onde foi". Agora a cor segue a categoria: a ordem das padrões e,
 *  depois, a ordem em que as criadas foram cadastradas. */
function corCategoriaDespesa(slug) {
  if (!slug || slug === '__sem_categoria__') return '#9aa7a0';
  const ordem = CATEGORIAS_DESPESA_PADRAO.map((c) => c.v);
  obterCategoriasDespesaCustom().forEach((a) => {
    if (a && a.v && !ordem.includes(a.v)) ordem.push(a.v);
  });
  let i = ordem.indexOf(slug);
  if (i < 0) {
    // Categoria que só existe nos lançamentos (veio de outro aparelho): cor
    // estável pelo próprio nome.
    i = 0;
    for (const ch of String(slug)) i = (i * 31 + ch.charCodeAt(0)) % 997;
  }
  return PALETA_CATEGORIA_DESPESA[i % PALETA_CATEGORIA_DESPESA.length];
}

/** Ordem da lista de categorias: quem passou primeiro, depois atenção,
 *  dentro e sem limite; no mesmo estado, o maior gasto primeiro. */
var ORDEM_ESTADO_LIMITE = { passou: 0, perto: 1, ritmo: 1, ok: 2 };
function ordemEstadoLimite(estado) {
  return estado in ORDEM_ESTADO_LIMITE ? ORDEM_ESTADO_LIMITE[estado] : 3;
}

/** Números do plano do mês (pura sobre `transacoes` e os limites). */
function planoDoMes(mes, ano, hoje) {
  const resumo = calcularResumoMes(mes, ano);
  const n = (v) => Number(v) || 0;
  const renda = n(resumo.receita) + n(resumo.resgate);
  // A mesma sobra do cartão do topo: o que entrou menos tudo o que sai.
  const sobraReal =
    renda -
    (n(resumo.despFixa) +
      n(resumo.despVar) +
      n(resumo.cartao) +
      n(resumo.invFixo) +
      n(resumo.invVar) +
      n(resumo.sonho));
  const gastos = calcularDespesasPorCategoria(mes, ano);
  const cats = [];
  obterCategoriasDespesa().forEach((c) => {
    const limite = obterLimiteCategoria(c.v);
    if (!limite) return;
    const valor = n(gastos[c.v]);
    cats.push({
      slug: c.v,
      rotulo: c.label,
      limite,
      valor,
      cor: corCategoriaDespesa(c.v),
      estado: estadoLimiteCategoria(c.v, mes, ano, valor, limite, hoje),
    });
  });
  cats.sort((a, b) => b.limite - a.limite);
  const comLimite = new Set(cats.map((c) => c.slug));
  const fora = Object.keys(gastos)
    .filter((k) => !comLimite.has(k) && n(gastos[k]) > 0.005)
    .map((k) => ({
      slug: k,
      rotulo: k === '__sem_categoria__' ? 'Sem categoria' : rotuloCategoriaDespesa(k),
      valor: n(gastos[k]),
    }))
    .sort((a, b) => b.valor - a.valor);
  const planejado = cats.reduce((s, c) => s + c.limite, 0);
  const foraDoPlano = fora.reduce((s, c) => s + c.valor, 0);
  const gastoNoPlano = cats.reduce((s, c) => s + c.valor, 0);
  const conta = (e) => cats.filter((c) => c.estado === e).length;
  return {
    renda,
    planejado,
    // "Sobra prevista": se cada categoria ficar no limite. O que já saiu fora
    // do plano não volta, então sai daqui — senão a sobra prometia demais.
    sobraPrevista: renda - planejado - foraDoPlano,
    sobraPlanejada: renda - planejado,
    sobraReal,
    gastoNoPlano,
    foraDoPlano,
    cats,
    fora,
    passou: conta('passou'),
    atencao: conta('perto') + conta('ritmo'),
    dentro: conta('ok'),
    semLimite: fora.length,
  };
}

/** "R$ 4.713" — o celular usa reais redondos para os nomes caberem em 360 px. */
function formatarMoedaCurta(v) {
  return (
    (v < 0 ? '−' : '') +
    'R$ ' +
    Math.round(Math.abs(Number(v) || 0)).toLocaleString('pt-BR', { maximumFractionDigits: 0 })
  );
}

/** Chips do plano: levam à lista de categorias (já ordenada por estado). */
function planoIrParaCategorias() {
  const alvos = ['mobCategorias', 'ctrlCategorias']
    .map((id) => document.getElementById(id))
    .filter((el) => el && el.offsetParent !== null);
  if (alvos[0] && typeof alvos[0].scrollIntoView === 'function')
    alvos[0].scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Cartão "Seu plano do mês" (o mesmo HTML no celular e no web).
 *  opts.curto: valores redondos (celular); opts.aberta: divisão já aberta. */
function htmlPlanoDoMes(p, opts) {
  const o = opts || {};
  const esc = _escCategoria;
  const m = (v) => esc(o.curto ? formatarMoedaCurta(v) : formatarMoeda(v));
  const ajustar =
    '<button type="button" class="plano-ajustar" onclick="abrirMontarPlano()">' +
    (p && p.cats.length ? 'Ajustar limites' : 'Montar meu plano') +
    '</button>';
  if (!p || !p.cats.length) {
    return (
      '<section class="plano plano-vazio" aria-label="Seu plano do mês">' +
      '<div class="plano-topo"><h3>Seu plano do mês</h3></div>' +
      '<p>Defina um limite em cada categoria e veja aqui quanto da renda já tem destino, como ela se divide e quanto sobra.</p>' +
      ajustar +
      '</section>'
    );
  }
  const base = Math.max(p.renda, p.planejado + p.foraDoPlano) || 1;
  const pctRenda = (v) => (p.renda > 0 ? Math.round((v / p.renda) * 100) + '%' : '');
  const larg = (v) => ((Math.max(0, v) / base) * 100).toFixed(2) + '%';
  const segs =
    p.cats
      .map(
        (c) =>
          '<span style="background:' +
          c.cor +
          ';width:' +
          larg(c.limite) +
          '" title="' +
          esc(c.rotulo) +
          '"></span>'
      )
      .join('') +
    (p.foraDoPlano > 0.005
      ? '<span class="plano-seg-fora" style="width:' +
        larg(p.foraDoPlano) +
        '" title="Fora do plano"></span>'
      : '') +
    (p.sobraPrevista > 0.005
      ? '<span class="plano-seg-sobra" style="width:' +
        larg(p.sobraPrevista) +
        '" title="Sobra prevista"></span>'
      : '');
  const linhaLeg = (cls, cor, nome, v) =>
    '<li' +
    (cls ? ' class="' + cls + '"' : '') +
    '><i' +
    (cor ? ' style="background:' + cor + '"' : '') +
    '></i><span>' +
    nome +
    '</span><b class="valor-mascarado">' +
    m(Math.abs(v)) +
    '</b><small>' +
    pctRenda(Math.abs(v)) +
    '</small></li>';
  const leg =
    p.cats.map((c) => linhaLeg('', c.cor, esc(c.rotulo), c.limite)).join('') +
    (p.foraDoPlano > 0.005
      ? linhaLeg('fora', '', 'Fora do plano (sem limite)', p.foraDoPlano)
      : '') +
    (p.renda > 0
      ? linhaLeg(
          p.sobraPrevista >= 0 ? 'sobra' : 'falta',
          '',
          p.sobraPrevista >= 0 ? 'Sobra prevista' : 'Plano passa da renda',
          p.sobraPrevista
        )
      : '');

  // Sobra prevista + a ponte para o número do topo.
  let prev = '';
  if (p.renda > 0) {
    prev =
      '<div class="plano-prev' +
      (p.sobraPrevista < 0 ? ' falta' : '') +
      '"><span>' +
      (p.sobraPrevista >= 0 ? 'Sobra prevista no plano' : 'O plano passa da renda em') +
      '</span><b class="valor-mascarado">' +
      m(Math.abs(p.sobraPrevista)) +
      '</b></div><p class="plano-nota">Se cada categoria ficar no limite' +
      (p.foraDoPlano > 0.005
        ? ', já descontados ' + m(p.foraDoPlano) + ' gastos fora do plano'
        : '') +
      '. Hoje, com o que já saiu, a sobra é <b class="valor-mascarado">' +
      m(p.sobraReal) +
      '</b>.</p>';
  }

  // Gasto no plano: a marca é o 100%; o que passou aparece listrado depois dela.
  const passouPlano = p.gastoNoPlano - p.planejado;
  const escala = Math.max(p.gastoNoPlano, p.planejado) || 1;
  const cem = (p.planejado / escala) * 100;
  const dentroPct = (Math.min(p.gastoNoPlano, p.planejado) / escala) * 100;
  const usoEstado = passouPlano > 0.005 ? 'passou' : p.passou || p.atencao ? 'perto' : 'ok';
  const uso =
    '<div class="plano-uso ' +
    usoEstado +
    '"><div class="plano-uso-lin"><span>Gasto nas categorias do plano</span><b class="valor-mascarado">' +
    m(p.gastoNoPlano) +
    '</b></div><span class="plano-trilho"><span class="den" style="width:' +
    dentroPct.toFixed(1) +
    '%"></span>' +
    (passouPlano > 0.005
      ? '<span class="exc" style="left:' +
        cem.toFixed(1) +
        '%;width:' +
        (100 - cem).toFixed(1) +
        '%"></span>'
      : '') +
    '<span class="cem" style="left:calc(' +
    cem.toFixed(1) +
    '% - 1px)"></span></span><span class="plano-uso-leg">' +
    (passouPlano > 0.005
      ? 'plano ' + m(p.planejado) + ' · <b>passou ' + m(passouPlano) + '</b>'
      : 'restam ' + m(-passouPlano) + ' de ' + m(p.planejado)) +
    '</span></div>';

  const chip = (n, cls, ic, txt) =>
    n
      ? '<button type="button" class="plano-chip ' +
        cls +
        '" onclick="planoIrParaCategorias()">' +
        (ic ? '<i class="ph-bold ' + ic + '" aria-hidden="true"></i>' : '') +
        n +
        ' ' +
        txt +
        '</button>'
      : '';
  const status =
    chip(p.passou, 'passou', 'ph-x', p.passou === 1 ? 'passou' : 'passaram') +
    chip(p.atencao, 'perto', 'ph-warning', 'em atenção') +
    chip(p.dentro, 'ok', 'ph-check', 'dentro') +
    chip(p.semLimite, 'sem', '', 'sem limite');

  return (
    '<section class="plano" aria-label="Seu plano do mês">' +
    '<div class="plano-topo"><h3>Seu plano do mês</h3>' +
    ajustar +
    '</div>' +
    '<p class="plano-num"><b class="valor-mascarado">' +
    m(p.planejado) +
    '</b> com destino' +
    (p.renda > 0
      ? ', <b>' +
        pctRenda(p.planejado) +
        '</b> da renda de <b class="valor-mascarado">' +
        m(p.renda) +
        '</b>'
      : '') +
    '</p>' +
    '<div class="plano-dist" aria-hidden="true">' +
    segs +
    '</div>' +
    prev +
    '<details class="plano-div"' +
    (o.aberta ? ' open' : '') +
    '><summary>Ver a divisão por categoria</summary><ul class="plano-leg">' +
    leg +
    '</ul></details>' +
    uso +
    (status ? '<div class="plano-status">' + status + '</div>' : '') +
    '</section>'
  );
}

// --- Linha de categoria (celular e web) -------------------------------------
// Uma linha só para os dois: a barra enche até O LIMITE da categoria, na cor
// do estado; a frase diz o que fazer com isso; a pílula traz o % do limite com
// ✓ / ! / ✕. Sem limite, a linha mostra a média e oferece "+ Limite".

/** As linhas do mês: quem tem gasto ou limite, por estado e depois por gasto. */
function linhasCategoriaMes(mes, ano) {
  const linhas = gastosPorCategoriaComMedia(mes, ano).filter(
    (l) => l.valor > 0.005 || l.limite > 0
  );
  const vistas = new Set(linhas.map((l) => l.slug));
  // Categoria com limite e sem gasto ainda: faz parte do plano, aparece.
  obterCategoriasDespesa().forEach((c) => {
    const limite = obterLimiteCategoria(c.v);
    if (!limite || vistas.has(c.v)) return;
    linhas.push({
      slug: c.v,
      rotulo: c.label,
      valor: 0,
      media: null,
      limite,
      limiteEstado: estadoLimiteCategoria(c.v, mes, ano, 0, limite),
      limitePct: 0,
      ritmo: ritmoLimiteCategoria(c.v, mes, ano),
    });
  });
  linhas.forEach((l) => {
    l.estado = l.limite ? l.limiteEstado : null;
    l.cor = corCategoriaDespesa(l.slug);
  });
  linhas.sort(
    (a, b) => ordemEstadoLimite(a.estado) - ordemEstadoLimite(b.estado) || b.valor - a.valor
  );
  return linhas;
}

/** A frase da linha. curto = celular (diz o limite, porque não há coluna). */
function fraseLinhaCategoria(l, mes, ano, curto) {
  const m = curto ? formatarMoedaCurta : formatarMoeda;
  if (!l.limite) {
    if (l.slug === '__sem_categoria__') return 'Lançamentos sem categoria';
    return l.media > 0.005 ? 'Sem limite · média ' + m(l.media) : 'Sem limite';
  }
  const resta = l.limite - l.valor;
  if (l.estado === 'passou')
    return curto ? 'Passou ' + m(-resta) + ' do limite de ' + m(l.limite) : 'Passou ' + m(-resta);
  if (l.estado === 'ritmo' && l.ritmo)
    return m(l.ritmo.acima) + ' acima do ritmo' + (curto ? ' · restam ' + m(resta) : '');
  if (l.estado === 'perto') return 'Restam ' + m(resta) + (curto ? ' de ' + m(l.limite) : '');
  const r = l.ritmo;
  if (r && ritmoTemFolgaUtil(r))
    return (
      'Restam ' +
      m(resta) +
      ' · cabe ' +
      m(r.diasRestantes >= 7 ? r.porSemana : r.porDia) +
      (r.diasRestantes >= 7 ? '/semana' : '/dia')
    );
  const fv = fixoVariavelCategoria(l.slug, mes, ano);
  if (fv.fixo > 0.005 && fv.variavel < 0.005) return 'Restam ' + m(resta) + ' · só contas fixas';
  return 'Restam ' + m(resta) + (curto ? ' de ' + m(l.limite) : '');
}

/** HTML de uma linha. opts.curto: celular. */
function htmlLinhaCategoria(l, mes, ano, opts) {
  const o = opts || {};
  const esc = _escCategoria;
  const m = o.curto ? formatarMoedaCurta : formatarMoeda;
  const estado = l.estado || 'sem';
  const pct = l.limite ? Math.round((l.valor / l.limite) * 100) : 0;
  const larg = l.limite
    ? Math.min(100, (l.valor / l.limite) * 100)
    : Math.min(100, (l.valor / (o.maior || l.valor || 1)) * 100);
  const icone = { ok: 'ph-check', perto: 'ph-warning', ritmo: 'ph-warning', passou: 'ph-x' };
  const slugAttr = esc(l.slug === '__sem_categoria__' ? '' : l.slug);
  const direita = l.limite
    ? '<span class="cat-pil" title="' +
      pct +
      '% do limite"><i class="ph-bold ' +
      icone[estado] +
      '" aria-hidden="true"></i>' +
      pct +
      '%</span>'
    : l.slug === '__sem_categoria__'
      ? '<span class="cat-pil vazio"></span>'
      : '<button type="button" class="cat-def" onclick="event.stopPropagation();definirLimiteRapido(\'' +
        slugAttr +
        '\')">' +
        (o.curto ? '+ Limite' : 'Definir') +
        '</button>';
  return (
    '<div class="cat-row ' +
    estado +
    '" role="button" tabindex="0" data-cat="' +
    slugAttr +
    '" onclick="verCategoriaNoExtrato(this.dataset.cat)" onkeydown="if(event.key===\'Enter\')verCategoriaNoExtrato(this.dataset.cat)" title="' +
    (l.media != null
      ? 'Média dos 3 meses anteriores: ' + esc(formatarMoeda(l.media))
      : 'Sem histórico') +
    '"><span class="cat-nome">' +
    esc(l.rotulo) +
    '</span><b class="cat-val valor-mascarado">' +
    esc(m(l.valor)) +
    (o.curto ? '' : '<small>' + (l.limite ? 'de ' + esc(m(l.limite)) : 'sem limite') + '</small>') +
    '</b><span class="cat-bar"><span style="width:' +
    Math.max(l.valor > 0.005 ? 2 : 0, larg).toFixed(1) +
    '%"></span></span><span class="cat-frase">' +
    esc(fraseLinhaCategoria(l, mes, ano, o.curto)) +
    '</span>' +
    direita +
    '</div>'
  );
}

/** A lista inteira; acima de `limite` linhas, o resto atrás de "Ver todas". */
function htmlListaCategorias(mes, ano, opts) {
  const o = opts || {};
  const linhas = linhasCategoriaMes(mes, ano);
  if (!linhas.length) return '<p class="cat-vazio">Nenhum gasto lançado neste mês.</p>';
  const maior = linhas.reduce((a, l) => Math.max(a, l.valor), 0) || 1;
  const max = o.limite || 8;
  const vis = o.todas ? linhas : linhas.slice(0, max);
  return (
    '<div class="cat-lista' +
    (o.curto ? ' curta' : '') +
    '">' +
    vis.map((l) => htmlLinhaCategoria(l, mes, ano, { curto: o.curto, maior })).join('') +
    '</div>' +
    (linhas.length > max
      ? '<button type="button" class="cat-mais" onclick="' +
        (o.alternar || 'ctrlCatAlternarTodas()') +
        '">' +
        (o.todas ? 'Mostrar menos' : 'Ver todas (' + linhas.length + ')') +
        '</button>'
      : '')
  );
}

/** Tocar numa linha: o extrato filtrado por aquela categoria. */
function verCategoriaNoExtrato(slug) {
  const celular = !!(window.matchMedia && window.matchMedia('(max-width: 768px)').matches);
  if (celular && typeof mobVerNoExtrato === 'function') return mobVerNoExtrato('todos', slug || '');
  if ((slug || '') !== extratoCategoriaAtiva) filtrarExtratoPorCategoria(slug || '');
  const ext = document.getElementById('extratoUnificado');
  if (ext && typeof ext.scrollIntoView === 'function')
    ext.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** "+ Limite": Configurações → Categorias, já no limite desta categoria. */
function definirLimiteRapido(slug) {
  abrirMontarPlano(slug);
}

// --- Montagem do plano: o cálculo ---------------------------------------------
// A tela de montar o plano (abrirMontarPlano, mais abaixo) mostra todas as
// categorias com o campo do limite e a soma AO VIVO no topo. Antes o limite
// era editado um por vez em Configurações, e para saber o total era preciso
// voltar ao Resumo. Aqui fica a parte que não depende de tela.

/** Média dos 3 meses anteriores, total e só a parte variável. Conta só os
 *  meses em que houve algum gasto, como gastosPorCategoriaComMedia. */
function mediasCategoria(slug, mes, ano) {
  let meses = 0;
  let total = 0;
  let variavel = 0;
  for (let k = 1; k <= 3; k++) {
    const d = new Date(ano, mes - k, 1);
    const m = d.getMonth();
    const a = d.getFullYear();
    if (!Object.keys(calcularDespesasPorCategoria(m, a)).length) continue;
    meses++;
    const fv = fixoVariavelCategoria(slug, m, a);
    total += fv.fixo + fv.variavel;
    variavel += fv.variavel;
  }
  return meses ? { total: total / meses, variavel: variavel / meses } : { total: 0, variavel: 0 };
}

/** Limite sugerido: as contas fixas do mês mais a média do variável; sem
 *  fixas, a média total; sem histórico, o gasto do mês. Arredonda para cima
 *  de 10 em 10 — limite com centavos não é plano, é extrato. */
function sugestaoLimiteCategoria(slug, mes, ano) {
  const fv = fixoVariavelCategoria(slug, mes, ano);
  const med = mediasCategoria(slug, mes, ano);
  let base = fv.fixo > 0.005 ? fv.fixo + med.variavel : med.total;
  if (base <= 0.005) base = fv.fixo + fv.variavel;
  return base > 0.005 ? Math.ceil(base / 10) * 10 : 0;
}

/** Tudo o que a tela de montar precisa, para o mês em visão. */
function dadosMontagemPlano(mes, ano) {
  const r = calcularResumoMes(mes, ano);
  let renda = (Number(r.receita) || 0) + (Number(r.resgate) || 0);
  let rendaRotulo = 'da renda de';
  if (renda <= 0.005) {
    // Mês sem receita lançada ainda: a referência é a média dos 3 anteriores.
    let soma = 0;
    let n = 0;
    for (let k = 1; k <= 3; k++) {
      const d = new Date(ano, mes - k, 1);
      const rr = calcularResumoMes(d.getMonth(), d.getFullYear());
      const v = (Number(rr.receita) || 0) + (Number(rr.resgate) || 0);
      if (v > 0.005) {
        soma += v;
        n++;
      }
    }
    renda = n ? soma / n : 0;
    rendaRotulo = 'da renda média de';
  }
  const ant = new Date(ano, mes - 1, 1);
  const gastoAnt = calcularDespesasPorCategoria(ant.getMonth(), ant.getFullYear());
  const cats = obterCategoriasDespesa().map((c) => {
    const fv = fixoVariavelCategoria(c.v, mes, ano);
    const med = mediasCategoria(c.v, mes, ano);
    const limite = obterLimiteCategoria(c.v);
    const gastoMes = fv.fixo + fv.variavel;
    const grupo =
      fv.fixo > 0.005 && fv.fixo >= med.variavel
        ? 'fixas'
        : med.total > 0.005 || gastoMes > 0.005 || limite > 0
          ? 'dia'
          : 'sem';
    return {
      slug: c.v,
      rotulo: c.label,
      cor: corCategoriaDespesa(c.v),
      limite,
      sugestao: sugestaoLimiteCategoria(c.v, mes, ano),
      media: med.total,
      mesPassado: Number(gastoAnt[c.v]) || 0,
      gastoMes,
      fixoMes: fv.fixo,
      grupo,
    };
  });
  return { mes, ano, renda, rendaRotulo, cats };
}

/** Soma ao vivo. valores: { slug: número }. */
function resumoMontagemPlano(dados, valores) {
  const planejado = dados.cats.reduce((s, c) => s + (Number(valores[c.slug]) || 0), 0);
  const sobra = dados.renda - planejado;
  return {
    planejado,
    sobra,
    pct: dados.renda > 0 ? Math.round((planejado / dados.renda) * 100) : null,
    passou: dados.renda > 0 && sobra < -0.005,
  };
}

/** Onde dá para cortar: a categoria cujo limite mais passa da própria média. */
function ondeCortarPlano(dados, valores) {
  let melhor = null;
  dados.cats.forEach((c) => {
    const v = Number(valores[c.slug]) || 0;
    if (!(c.media > 0.005) || v <= c.media) return;
    const excesso = v - c.media;
    if (!melhor || excesso > melhor.excesso)
      melhor = { slug: c.slug, rotulo: c.rotulo, excesso, media: c.media, valor: v };
  });
  return melhor;
}

/** Limite muito acima do costume: aviso na linha (2× a média ou mais). */
function vezesDaMedia(valor, media) {
  return media > 0.005 && valor >= media * 2 ? valor / media : 0;
}

// --- Montagem do plano: a tela -----------------------------------------------
// Uma folha (tela cheia no celular, painel no web) com o resumo FIXO no topo —
// planejado, % da renda, a barra e a sobra prevista mudam a cada número
// digitado — e todas as categorias com o campo do limite. Nada é gravado até
// "Salvar plano", e aí tudo vai de uma vez (aplicarLimitesEmLote).

var pmEstado = null;

function _pmInt(txt) {
  const d = String(txt == null ? '' : txt).replace(/\D/g, '');
  return d ? parseInt(d, 10) : 0;
}
function _pmFmtInput(n) {
  return n > 0 ? Math.round(n).toLocaleString('pt-BR') : '';
}

/** Abre a montagem. foco: slug da categoria para já deixar em edição. */
function abrirMontarPlano(foco) {
  const mes = typeof visaoMes !== 'undefined' ? visaoMes : new Date().getMonth();
  const ano = typeof visaoAno !== 'undefined' ? visaoAno : new Date().getFullYear();
  const dados = dadosMontagemPlano(mes, ano);
  const valores = {};
  dados.cats.forEach((c) => {
    valores[c.slug] = c.limite || 0;
  });
  pmEstado = { dados, valores, iniciais: Object.assign({}, valores), delta: 0, valorNoFoco: 0 };
  let ov = document.getElementById('pmOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'pmOverlay';
    ov.className = 'pm-ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', 'Montar o plano');
    ov.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') fecharMontarPlano();
    });
    ov.addEventListener('click', (e) => {
      if (e.target === ov) fecharMontarPlano();
    });
    document.body.appendChild(ov);
  }
  ov.innerHTML = _pmHtml();
  ov.hidden = false;
  document.body.classList.add('pm-aberto');
  _pmAtualizar();
  const alvo =
    (foco && ov.querySelector('.pm-inp[data-slug="' + foco + '"]')) || ov.querySelector('.pm-inp');
  if (alvo && foco) {
    const sec = alvo.closest('details');
    if (sec) sec.open = true;
    if (typeof alvo.scrollIntoView === 'function') alvo.scrollIntoView({ block: 'center' });
    alvo.focus();
  }
}

function _pmMudou() {
  const e = pmEstado;
  return !!e && Object.keys(e.valores).some((k) => (e.valores[k] || 0) !== (e.iniciais[k] || 0));
}

function fecharMontarPlano(forcar) {
  if (!forcar && _pmMudou() && !window.confirm('Sair sem salvar o plano?')) return;
  const ov = document.getElementById('pmOverlay');
  if (ov) {
    ov.hidden = true;
    ov.innerHTML = '';
  }
  document.body.classList.remove('pm-aberto');
  pmEstado = null;
}

function _pmHtml() {
  const e = pmEstado;
  const esc = _escCategoria;
  const nomeMes = new Date(e.dados.ano, e.dados.mes, 1).toLocaleDateString('pt-BR', {
    month: 'long',
  });
  const linha = (c) => {
    const det =
      c.grupo === 'fixas'
        ? 'contas fixas do mês <b>' +
          esc(formatarMoedaCurta(c.fixoMes)) +
          '</b>' +
          (c.gastoMes - c.fixoMes > 0.005
            ? ' · variável <b>' + esc(formatarMoedaCurta(c.gastoMes - c.fixoMes)) + '</b>'
            : '')
        : (c.gastoMes > 0.005
            ? 'este mês <b>' + esc(formatarMoedaCurta(c.gastoMes)) + '</b>'
            : 'nada este mês') +
          (c.media > 0.005 ? ' · média <b>' + esc(formatarMoedaCurta(c.media)) + '</b>' : '');
    // Atalhos de um toque, de 10 em 10 e sem repetir valor: Moradia com
    // sugestão, média e mês passado todos em R$ 2.290 vira um botão só.
    const dez = (v) => Math.ceil(v / 10) * 10;
    const chips = [];
    const ja = new Set();
    [
      ['Sugestão', c.sugestao],
      ['Média', c.media > 0.005 ? dez(c.media) : 0],
      ['Mês passado', c.mesPassado > 0.005 ? dez(c.mesPassado) : 0],
    ].forEach((x) => {
      if (x[1] > 0 && !ja.has(x[1])) {
        ja.add(x[1]);
        chips.push(x);
      }
    });
    return (
      '<div class="pm-it" data-slug="' +
      esc(c.slug) +
      '"><div class="pm-l1"><label class="pm-nome" for="pmInp-' +
      esc(c.slug) +
      '"><i style="background:' +
      c.cor +
      '"></i>' +
      esc(c.rotulo) +
      '</label><span class="pm-campo"><small>R$</small><input id="pmInp-' +
      esc(c.slug) +
      '" class="pm-inp" type="text" inputmode="numeric" autocomplete="off" placeholder="sem limite" data-slug="' +
      esc(c.slug) +
      '" value="' +
      _pmFmtInput(e.valores[c.slug]) +
      '" onfocus="pmFoco(this)" oninput="pmDigitar(this)"></span></div><div class="pm-l2">' +
      det +
      '</div>' +
      (chips.length
        ? '<div class="pm-chips">' +
          chips
            .map(
              (x) =>
                '<button type="button" class="pm-chip" data-valor="' +
                x[1] +
                '" onclick="pmUsar(\'' +
                esc(c.slug) +
                "'," +
                x[1] +
                ')">' +
                x[0] +
                ' ' +
                esc(formatarMoedaCurta(x[1])) +
                '</button>'
            )
            .join('') +
          (e.valores[c.slug] > 0 || c.limite > 0
            ? '<button type="button" class="pm-chip sem" onclick="pmUsar(\'' +
              esc(c.slug) +
              '\',0)">Sem limite</button>'
            : '') +
          '</div>'
        : '') +
      '<div class="pm-av" id="pmAv-' +
      esc(c.slug) +
      '"></div></div>'
    );
  };
  const grupo = (g) => e.dados.cats.filter((c) => c.grupo === g);
  const sec = (tit, lista) =>
    lista.length ? '<div class="pm-sec">' + tit + '</div>' + lista.map(linha).join('') : '';
  const sem = grupo('sem');
  return (
    '<div class="pm-caixa"><div class="pm-cab"><button type="button" class="pm-voltar" onclick="fecharMontarPlano()" aria-label="Fechar">‹</button><h2>Seu plano</h2><span class="pm-cab-mes">números de ' +
    nomeMes +
    '</span></div><div class="pm-corpo"><div class="pm-res" id="pmResumo"></div>' +
    '<div id="pmSugestao"></div>' +
    sec('Contas fixas (já sabidas)', grupo('fixas')) +
    sec('Gasto do dia a dia', grupo('dia')) +
    (sem.length
      ? '<details class="pm-mais"><summary>Sem gasto nos últimos meses (' +
        sem.length +
        ')</summary>' +
        sem.map(linha).join('') +
        '</details>'
      : '') +
    '</div><div class="pm-rod"><button type="button" class="pm-salvar" onclick="salvarMontarPlano()">Salvar plano</button>' +
    '<span>O plano vale para todos os meses até você mudar.</span></div></div>'
  );
}

/** Redesenha só o que muda ao digitar: resumo, aviso, sugestão e os avisos das linhas. */
function _pmAtualizar() {
  const e = pmEstado;
  if (!e) return;
  const esc = _escCategoria;
  const m = formatarMoedaCurta;
  const r = resumoMontagemPlano(e.dados, e.valores);
  const base = Math.max(e.dados.renda, r.planejado) || 1;
  const segs =
    e.dados.cats
      .filter((c) => e.valores[c.slug] > 0)
      .sort((a, b) => e.valores[b.slug] - e.valores[a.slug])
      .map(
        (c) =>
          '<span title="' +
          esc(c.rotulo) +
          '" style="background:' +
          c.cor +
          ';width:' +
          ((e.valores[c.slug] / base) * 100).toFixed(2) +
          '%"></span>'
      )
      .join('') +
    (r.sobra > 0.005
      ? '<span class="plano-seg-sobra" style="width:' +
        ((r.sobra / base) * 100).toFixed(2) +
        '%"></span>'
      : '');
  const res = document.getElementById('pmResumo');
  if (res) {
    res.className = 'pm-res' + (r.passou ? ' passou' : '');
    res.innerHTML =
      (Math.abs(e.delta) > 0.5
        ? '<span class="pm-delta' +
          (e.delta < 0 ? ' menos' : '') +
          '">' +
          (e.delta > 0 ? '+' : '−') +
          esc(m(Math.abs(e.delta))) +
          ' agora</span>'
        : '') +
      '<div class="pm-res-lin"><span>Planejado</span><span>' +
      (r.pct != null
        ? '<b class="pm-pct">' +
          r.pct +
          '%</b> ' +
          e.dados.rendaRotulo +
          ' <b class="valor-mascarado">' +
          esc(m(e.dados.renda)) +
          '</b>'
        : 'sem renda lançada') +
      '</span></div><div class="pm-res-v valor-mascarado">' +
      esc(m(r.planejado)) +
      '</div><div class="plano-dist" aria-hidden="true">' +
      segs +
      '</div>' +
      (e.dados.renda > 0
        ? '<div class="pm-res-sobra' +
          (r.passou ? ' falta' : '') +
          '"><span>' +
          (r.passou ? 'Passa da renda em' : 'Sobra prevista') +
          '</span><b class="valor-mascarado">' +
          esc(m(Math.abs(r.sobra))) +
          (r.passou ? '' : ' · ' + Math.round((r.sobra / e.dados.renda) * 100) + '%') +
          '</b></div>'
        : '');
  }
  // Onde cortar mora DENTRO do resumo fixo: o aviso aparece enquanto se
  // edita lá embaixo, e não só para quem rolar de volta ao topo.
  const corte = r.passou ? ondeCortarPlano(e.dados, e.valores) : null;
  if (res && corte) {
    const alvo = Math.ceil(corte.media / 10) * 10;
    res.insertAdjacentHTML(
      'beforeend',
      '<div class="pm-cortar"><span><b>Onde cortar:</b> ' +
        esc(corte.rotulo) +
        ' está ' +
        esc(m(corte.excesso)) +
        ' acima da sua média.</span><button type="button" class="pm-chip" onclick="pmUsar(\'' +
        esc(corte.slug) +
        "'," +
        alvo +
        ')">Voltar para ' +
        esc(m(alvo)) +
        '</button></div>'
    );
  }
  const sug = document.getElementById('pmSugestao');
  if (sug) {
    const vs = {};
    e.dados.cats.forEach((c) => {
      vs[c.slug] = c.sugestao;
    });
    const rs = resumoMontagemPlano(e.dados, vs);
    const igual = e.dados.cats.every((c) => (e.valores[c.slug] || 0) === c.sugestao);
    const temPlano = e.dados.cats.some((c) => e.valores[c.slug] > 0);
    sug.innerHTML =
      rs.planejado > 0 && !igual
        ? '<div class="pm-card pm-sug"><b>' +
          (temPlano ? 'Sugestão com os seus números:' : 'Comece pronto:') +
          '</b> contas fixas pelo valor do mês, o dia a dia pela sua média.<br>Planejado <b class="valor-mascarado">' +
          esc(m(rs.planejado)) +
          '</b>' +
          (e.dados.renda > 0
            ? ' · ' +
              (rs.sobra >= 0 ? 'sobra prevista' : 'passa da renda em') +
              ' <b class="valor-mascarado">' +
              esc(m(Math.abs(rs.sobra))) +
              '</b>'
            : '') +
          '<div class="pm-chips"><button type="button" class="pm-chip forte" onclick="pmUsarSugestao()">Usar a sugestão</button>' +
          (temPlano
            ? '<button type="button" class="pm-chip" onclick="pmDesfazerTudo()">Voltar ao plano atual</button>'
            : '') +
          '<button type="button" class="pm-chip sem" onclick="pmLimparTudo()">Em branco</button></div></div>'
        : '';
  }
  e.dados.cats.forEach((c) => {
    const v = e.valores[c.slug] || 0;
    const av = document.getElementById('pmAv-' + c.slug);
    if (av) {
      const x = vezesDaMedia(v, c.media);
      av.textContent = x
        ? '⚠ ' + x.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '× a sua média'
        : '';
    }
    const it = document.querySelector('.pm-it[data-slug="' + c.slug + '"]');
    if (it)
      it.querySelectorAll('.pm-chip[data-valor]').forEach((b) => {
        b.classList.toggle('on', Number(b.dataset.valor) === v);
      });
  });
}

function pmFoco(inp) {
  if (!pmEstado) return;
  pmEstado.valorNoFoco = pmEstado.valores[inp.dataset.slug] || 0;
}

function pmDigitar(inp) {
  if (!pmEstado) return;
  const n = _pmInt(inp.value);
  inp.value = _pmFmtInput(n);
  pmEstado.valores[inp.dataset.slug] = n;
  pmEstado.delta = n - (pmEstado.valorNoFoco || 0);
  _pmAtualizar();
}

function pmUsar(slug, valor) {
  if (!pmEstado) return;
  const antes = pmEstado.valores[slug] || 0;
  pmEstado.valores[slug] = Math.max(0, Math.round(Number(valor) || 0));
  pmEstado.delta = pmEstado.valores[slug] - antes;
  const inp = document.getElementById('pmInp-' + slug);
  if (inp) inp.value = _pmFmtInput(pmEstado.valores[slug]);
  _pmAtualizar();
}

function _pmTodos(fn) {
  if (!pmEstado) return;
  const r0 = resumoMontagemPlano(pmEstado.dados, pmEstado.valores).planejado;
  pmEstado.dados.cats.forEach((c) => {
    pmEstado.valores[c.slug] = fn(c);
    const inp = document.getElementById('pmInp-' + c.slug);
    if (inp) inp.value = _pmFmtInput(pmEstado.valores[c.slug]);
  });
  pmEstado.delta = resumoMontagemPlano(pmEstado.dados, pmEstado.valores).planejado - r0;
  _pmAtualizar();
}
function pmUsarSugestao() {
  _pmTodos((c) => c.sugestao);
}
function pmLimparTudo() {
  _pmTodos(() => 0);
}
function pmDesfazerTudo() {
  _pmTodos((c) => pmEstado.iniciais[c.slug] || 0);
}

function salvarMontarPlano() {
  if (!pmEstado) return;
  const mudados = {};
  Object.keys(pmEstado.valores).forEach((k) => {
    if ((pmEstado.valores[k] || 0) !== (pmEstado.iniciais[k] || 0))
      mudados[k] = pmEstado.valores[k] || 0;
  });
  const r = resumoMontagemPlano(pmEstado.dados, pmEstado.valores);
  const renda = pmEstado.dados.renda;
  if (Object.keys(mudados).length) aplicarLimitesEmLote(mudados);
  fecharMontarPlano(true);
  if (typeof renderizarListaCategoriasConfig === 'function') renderizarListaCategoriasConfig();
  if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
  mostrarToast(
    'Plano salvo: ' +
      formatarMoedaCurta(r.planejado) +
      ' planejados' +
      (renda > 0
        ? r.sobra >= 0
          ? ', sobra prevista ' + formatarMoedaCurta(r.sobra) + '.'
          : ', ' + formatarMoedaCurta(-r.sobra) + ' acima da renda.'
        : '.'),
    r.sobra < 0 && renda > 0 ? 'aviso' : 'sucesso'
  );
}

var categoriaConfigLimite = null;

/** Média dos 3 meses anteriores de uma categoria (sugestão de limite). */
function mediaCategoriaTresMeses(v) {
  const h = new Date();
  const linha = gastosPorCategoriaComMedia(h.getMonth(), h.getFullYear()).find((l) => l.slug === v);
  return linha && linha.media > 0 ? linha.media : 0;
}

function abrirLimiteCategoriaConfig(v) {
  cancelarCategoriaConfig();
  categoriaConfigExcluindo = null;
  categoriaConfigLimite = v;
  renderizarListaCategoriasConfig();
  const campo = document.getElementById('categoriaLimiteValor');
  if (campo) campo.focus();
}

function cancelarLimiteCategoriaConfig() {
  categoriaConfigLimite = null;
  renderizarListaCategoriasConfig();
}

/** modo: 'sem' | 'media' | 'valor' (lê o campo). */
function salvarLimiteCategoriaConfig(v, modo) {
  let valor = 0;
  if (modo === 'media') valor = Math.round(mediaCategoriaTresMeses(v));
  else if (modo === 'valor') {
    const campo = document.getElementById('categoriaLimiteValor');
    valor = campo ? parseBRL(campo.value) : NaN;
    if (!Number.isFinite(valor) || valor <= 0)
      return mostrarToast('Informe o limite por mês (ou escolha "Sem limite").', 'erro');
  }
  definirLimiteCategoria(v, valor);
  categoriaConfigLimite = null;
  renderizarListaCategoriasConfig();
  atualizarTelaControle();
  mostrarToast(
    valor > 0
      ? rotuloCategoriaDespesa(v) + ': limite de ' + formatarMoeda(valor) + ' por mês.'
      : rotuloCategoriaDespesa(v) + ' sem limite.',
    'sucesso'
  );
}

function renderizarListaCategoriasConfig() {
  const container = document.getElementById('listaCategoriasConfig');
  if (!container) return;

  const visiveis = obterCategoriasDespesa();
  const ocultas = obterCategoriasDespesaCustom().filter((a) => a && a.oculta);

  const linhaVisivel = (c) => {
    const usos = contarLancamentosDaCategoria(c.v);
    const usoTxt = usos ? `${usos} lançamento${usos > 1 ? 's' : ''}` : 'Sem lançamentos';
    const tipoTxt = c.padrao ? 'Padrão' : 'Criada por você';
    const acaoTitulo = c.padrao ? 'Ocultar (histórico preservado)' : 'Excluir';
    const acaoIcone = c.padrao ? 'ph-eye-slash' : 'ph-trash';
    // Criada que repete uma existente (FARMACIA ao lado de Saúde): juntar é
    // a exclusão com o destino já escolhido, histórico movido junto.
    const par = c.padrao ? null : categoriaParecida(_partesRotuloCategoria(c.label).nome, c.v);
    const parTxt = par
      ? `<div class="cat-cfg-parecida">Parece com ${_escCategoria(par.label)} <button type="button" onclick="juntarCategoriaConfig('${c.v}','${par.v}')">Juntar</button></div>`
      : '';
    return `
      <div style="display:flex;align-items:center;gap:10px;background:var(--cor-superficie);border:1px solid var(--cor-borda);border-radius:9px;padding:10px 12px;">
        <div style="flex:1;min-width:0;">
          <div style="font-size:13px;font-weight:600;color:var(--cor-texto-principal);">${c.label}</div>
          <div style="font-size:11px;color:var(--cor-texto-mutado);">${tipoTxt} • ${usoTxt}${obterLimiteCategoria(c.v) ? ' • limite ' + formatarMoeda(obterLimiteCategoria(c.v)) + '/mês' : ''}</div>${parTxt}
        </div>
        <button class="btn-secundario cat-cfg-limite" onclick="abrirLimiteCategoriaConfig('${c.v}')" title="Limite por mês">Limite</button>
        <button class="btn-secundario" style="padding:4px 8px;font-size:11px;color:var(--cor-info);border-color:var(--cor-info);" onclick="editarCategoriaConfig('${c.v}')" title="Renomear"><i class="ph ph-pencil-simple"></i></button>
        <button class="btn-secundario" style="padding:4px 8px;font-size:11px;color:var(--cor-erro);border-color:var(--cor-erro);" onclick="pedirExclusaoCategoriaConfig('${c.v}')" title="${acaoTitulo}"><i class="ph ${acaoIcone}"></i></button>
      </div>`;
  };

  const linhaOculta = (a) => `
      <div style="display:flex;align-items:center;gap:10px;background:var(--cor-superficie);border:1px solid var(--cor-borda);border-radius:9px;padding:10px 12px;opacity:0.6;">
        <div style="flex:1;min-width:0;">
          <div style="font-size:13px;font-weight:600;color:var(--cor-texto-principal);">${rotuloCategoriaDespesa(a.v)}<span style="background:var(--cor-borda);color:var(--cor-texto-mutado);padding:1px 6px;border-radius:4px;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.4px;margin-left:6px;">Oculta</span></div>
          <div style="font-size:11px;color:var(--cor-texto-mutado);">Não aparece em novos lançamentos</div>
        </div>
        <button class="btn-secundario" style="padding:4px 8px;font-size:11px;color:var(--cor-primaria);border-color:var(--cor-primaria);" onclick="restaurarCategoriaConfig('${a.v}')" title="Restaurar"><i class="ph ph-arrow-counter-clockwise"></i></button>
      </div>`;

  // Confirmação inline em vez de modal: o modalConfirmacao vem depois no DOM e
  // ficaria por baixo do de Configurações (mesmo z-index).
  const blocoConfirmacao = (v) => {
    const cat = obterCategoriasDespesa().find((c) => c.v === v);
    if (!cat) return '';
    const usos = contarLancamentosDaCategoria(v);
    const destinos = obterCategoriasDespesa()
      .filter((c) => c.v !== v)
      .map((c) => `<option value="${c.v}">${c.label}</option>`)
      .join('');
    // Só a exclusão de uma categoria criada apaga o slug e obriga a decidir o
    // destino dos lançamentos. Ocultar uma padrão não mexe no histórico.
    const seletor =
      usos && !cat.padrao
        ? `<label style="display:block;font-size:11px;font-weight:600;color:var(--cor-texto-secundario);margin:10px 0 5px;">Mover ${usos} lançamento${usos > 1 ? 's' : ''} para</label>
         <select id="categoriaConfigDestino" style="width:100%;padding:8px 10px;border:1.5px solid var(--cor-borda);border-radius:8px;font-size:12.5px;background:var(--cor-branco);color:var(--cor-texto-principal);font-family:'Figtree',sans-serif;">
           <option value="">Deixar sem categoria</option>${destinos}
         </select>`
        : '';
    const usoTxt = usos
      ? usos === 1
        ? ' 1 lançamento continua nela.'
        : ` ${usos} lançamentos continuam nela.`
      : '';
    const explicacao = cat.padrao
      ? `Some do formulário de novos lançamentos.${usoTxt} O histórico continua igual e dá para restaurar depois.`
      : 'A categoria é removida de vez. Não dá para desfazer.';
    return `
      <div style="background:var(--cor-bg-erro);border:1px solid var(--cor-borda-erro);border-radius:9px;padding:12px;">
        <div style="font-size:12.5px;font-weight:600;color:var(--cor-txt-erro);margin-bottom:4px;">${cat.padrao ? 'Ocultar' : 'Excluir'} ${cat.label}?</div>
        <div style="font-size:11.5px;color:var(--cor-txt-erro);line-height:1.5;">${explicacao}</div>
        ${seletor}
        <div style="display:flex;gap:6px;margin-top:12px;">
          <button class="btn-secundario" style="flex:1;padding:7px;font-size:12px;" onclick="cancelarExclusaoCategoriaConfig()">Cancelar</button>
          <button class="btn-acao" style="flex:1;padding:7px;font-size:12px;background:var(--cor-erro);box-shadow:none;" onclick="confirmarExclusaoCategoriaConfig('${v}')"><i class="ph ph-check"></i> ${cat.padrao ? 'Ocultar' : 'Excluir'}</button>
        </div>
      </div>`;
  };

  if (categoriaConfigExcluindo) {
    container.innerHTML = blocoConfirmacao(categoriaConfigExcluindo);
    return;
  }
  if (categoriaConfigLimite) {
    const v = categoriaConfigLimite;
    const cat = visiveis.find((c) => c.v === v);
    if (cat) {
      const atual = obterLimiteCategoria(v);
      const media = mediaCategoriaTresMeses(v);
      container.innerHTML = `
      <div class="cat-lim">
        <b>Limite para ${cat.label}</b>
        <div class="cat-lim-ops">
          <button type="button" class="btn-secundario${atual ? '' : ' on'}" onclick="salvarLimiteCategoriaConfig('${v}','sem')">Sem limite</button>
          ${media > 0 ? `<button type="button" class="btn-secundario" onclick="salvarLimiteCategoriaConfig('${v}','media')">Sua média (${formatarMoeda(Math.round(media))})</button>` : ''}
        </div>
        <label class="cat-lim-campo">Outro valor por mês
          <span><span>R$</span><input id="categoriaLimiteValor" type="text" inputmode="decimal" value="${atual ? formatarBRLInput(atual) : ''}" oninput="aplicarMascaraBRL(this)" onkeydown="if(event.key==='Enter')salvarLimiteCategoriaConfig('${v}','valor')"></span>
        </label>
        <span class="cat-lim-nota">Durante o mês mostramos quanto ainda cabe por semana, e avisamos quando o gasto passa do ritmo, chega a 80% ou passa do limite. As contas fixas da categoria saem do limite primeiro.</span>
        <div class="cat-lim-botoes">
          <button type="button" class="btn-secundario" onclick="cancelarLimiteCategoriaConfig()">Cancelar</button>
          <button type="button" class="btn-acao" onclick="salvarLimiteCategoriaConfig('${v}','valor')">Salvar limite</button>
        </div>
      </div>`;
      return;
    }
    categoriaConfigLimite = null;
  }
  // A montagem do plano (todas as categorias, soma ao vivo) começa daqui
  // também; o botão "Limite" de cada linha continua para o ajuste avulso.
  container.innerHTML =
    '<button type="button" class="btn-acao cat-cfg-plano" onclick="abrirMontarPlano()"><i class="ph ph-chart-pie-slice"></i> Montar o plano (todos os limites com a soma)</button>' +
    visiveis.map(linhaVisivel).join('') +
    ocultas.map(linhaOculta).join('');
}

function abrirNovaCategoriaConfig() {
  const form = document.getElementById('formCategoriaConfig');
  const btn = document.getElementById('btnAbrirNovaCategoria');
  if (!form) return;
  form.style.display = 'block';
  if (btn) btn.style.display = 'none';
  const nome = document.getElementById('categoriaDespesaNovaConfig');
  if (nome) {
    nome.value = '';
    nome.dataset.editandoV = '';
  }
  resetarEmojiCategoriaNova('Config');
  avisarCategoriaParecida('Config');
  const titulo = document.getElementById('tituloFormCategoriaConfig');
  if (titulo) titulo.textContent = 'Nova categoria';
  const salvar = document.getElementById('btnSalvarCategoriaConfig');
  if (salvar) salvar.innerHTML = '<i class="ph ph-check"></i> Adicionar';
  if (nome) nome.focus();
}

function cancelarCategoriaConfig() {
  const form = document.getElementById('formCategoriaConfig');
  const btn = document.getElementById('btnAbrirNovaCategoria');
  if (form) form.style.display = 'none';
  if (btn) btn.style.display = 'block';
}

// Separa "🏷️ Mercado" em emoji + nome para reabrir no formulário de edição.
function _partesRotuloCategoria(label) {
  const m = String(label || '').match(/^(\S+)\s+(.*)$/);
  if (m && !/^[a-zA-Z0-9]/.test(m[1])) return { emoji: m[1], nome: m[2] };
  return { emoji: '🏷️', nome: String(label || '') };
}

function editarCategoriaConfig(v) {
  const cat = obterCategoriasDespesa().find((c) => c.v === v);
  if (!cat) return;
  categoriaConfigExcluindo = null;
  const form = document.getElementById('formCategoriaConfig');
  const btn = document.getElementById('btnAbrirNovaCategoria');
  if (!form) return;
  form.style.display = 'block';
  if (btn) btn.style.display = 'none';
  const partes = _partesRotuloCategoria(cat.label);
  const nome = document.getElementById('categoriaDespesaNovaConfig');
  if (nome) {
    nome.value = partes.nome;
    nome.dataset.editandoV = v;
  }
  definirEmojiCategoria(partes.emoji, 'Config');
  avisarCategoriaParecida('Config');
  const titulo = document.getElementById('tituloFormCategoriaConfig');
  if (titulo) titulo.textContent = 'Renomear categoria';
  const salvar = document.getElementById('btnSalvarCategoriaConfig');
  if (salvar) salvar.innerHTML = '<i class="ph ph-check"></i> Salvar';
  renderizarListaCategoriasConfig();
  if (nome) nome.focus();
}

function salvarCategoriaConfig() {
  const inputNome = document.getElementById('categoriaDespesaNovaConfig');
  const nome = normalizarNomeCategoria(inputNome?.value);
  if (!nome) return mostrarToast('Informe o nome da categoria.', 'erro');
  const emoji = (document.getElementById('categoriaDespesaNovaEmojiConfig')?.value || '🏷️').trim();
  const label = `${emoji} ${nome}`;
  const editandoV = inputNome?.dataset.editandoV || '';
  const ajustes = obterCategoriasDespesaCustom();

  if (editandoV) {
    // Só o rótulo muda: o slug segue amarrado aos lançamentos existentes.
    const existente = ajustes.find((a) => a && a.v === editandoV);
    if (existente) existente.label = label;
    else ajustes.push({ v: editandoV, label });
  } else {
    const slug = slugCategoriaDespesa(nome);
    if (obterCategoriasDespesa().some((c) => c.v === slug)) {
      return mostrarToast('Já existe uma categoria com esse nome.', 'erro');
    }
    const oculta = ajustes.find((a) => a && a.v === slug && a.oculta);
    if (oculta) {
      delete oculta.oculta;
      oculta.label = label;
    } else {
      ajustes.push({ v: slug, label });
    }
  }

  salvarCategoriasDespesaCustom(ajustes);
  cancelarCategoriaConfig();
  renderizarListaCategoriasConfig();
  popularSelectCategoriaDespesa();
  atualizarTelaControle();
  mostrarToast(editandoV ? 'Categoria atualizada.' : 'Categoria adicionada.', 'sucesso');
}

function pedirExclusaoCategoriaConfig(v) {
  cancelarCategoriaConfig();
  categoriaConfigLimite = null;
  categoriaConfigExcluindo = v;
  renderizarListaCategoriasConfig();
}

function cancelarExclusaoCategoriaConfig() {
  categoriaConfigExcluindo = null;
  categoriaConfigLimite = null;
  renderizarListaCategoriasConfig();
}

function confirmarExclusaoCategoriaConfig(v) {
  const cat = obterCategoriasDespesa().find((c) => c.v === v);
  if (!cat) {
    cancelarExclusaoCategoriaConfig();
    return;
  }
  // Ocultar uma padrão deixa o histórico como está — o slug continua existindo
  // no código e o rótulo continua resolvendo.
  const destino = cat.padrao
    ? ''
    : (document.getElementById('categoriaConfigDestino') || {}).value || '';
  const movidos = cat.padrao ? 0 : reatribuirCategoriaDespesa(v, destino);

  const ajustes = obterCategoriasDespesaCustom();
  if (cat.padrao) {
    const existente = ajustes.find((a) => a && a.v === v);
    if (existente) existente.oculta = true;
    else ajustes.push({ v, oculta: true });
  } else {
    const i = ajustes.findIndex((a) => a && a.v === v);
    if (i >= 0) ajustes.splice(i, 1);
  }
  salvarCategoriasDespesaCustom(ajustes);

  categoriaConfigExcluindo = null;
  renderizarListaCategoriasConfig();
  popularSelectCategoriaDespesa();
  atualizarTelaControle();

  const sufixo = movidos
    ? ` ${movidos} lançamento${movidos > 1 ? 's' : ''} ${destino ? 'movido' + (movidos > 1 ? 's' : '') : 'ficou' + (movidos > 1 ? 'ram' : '') + ' sem categoria'}${destino ? ' para ' + rotuloCategoriaDespesa(destino) : ''}.`
    : '';
  mostrarToast((cat.padrao ? 'Categoria oculta.' : 'Categoria excluída.') + sufixo, 'sucesso');
}

function restaurarCategoriaConfig(v) {
  const ajustes = obterCategoriasDespesaCustom();
  const a = ajustes.find((x) => x && x.v === v);
  if (!a) return;
  if (ehCategoriaDespesaPadrao(v) && !a.label && !a.limite) {
    // Sem rótulo próprio, o ajuste só existia para esconder — some junto.
    ajustes.splice(ajustes.indexOf(a), 1);
  } else {
    delete a.oculta;
  }
  salvarCategoriasDespesaCustom(ajustes);
  renderizarListaCategoriasConfig();
  popularSelectCategoriaDespesa();
  atualizarTelaControle();
  mostrarToast('Categoria restaurada.', 'sucesso');
}

function verificarRegraCartao() {
  const cat = document.getElementById('categoriaTransacao').value;
  const divParcelas = document.getElementById('grupoParcelas');
  const divFixa = document.getElementById('grupoFixa');
  const divCartao = document.getElementById('grupoCartaoSelect');
  const divBanco = document.getElementById('grupoBancoReceita');
  const lblValor = document.getElementById('lblValorOpControle');
  const chkFixa = document.getElementById('transacaoFixa');

  if (divBanco) {
    if (controleCategoriaUsaBanco(cat)) {
      divBanco.style.display = 'block';
      const lbl = document.getElementById('lblBancoTransacao');
      if (lbl) {
        const ehEntrada = cat === 'receita' || cat === 'resgate_investimento';
        lbl.innerHTML = ehEntrada
          ? 'Banco / instituição que recebe <span style="color:var(--cor-erro);">*</span>'
          : cat === 'despesa_variavel'
            ? 'Pagou com <span style="color:var(--cor-erro);">*</span>'
            : 'Banco / instituição de onde sai <span style="color:var(--cor-erro);">*</span>';
      }
      inicializarDatalistBancosTransacao(cat);
    } else {
      divBanco.style.display = 'none';
    }
  }

  // Categoria da despesa (alimentação, saúde, transporte...) — só em saídas.
  const divCatDesp = document.getElementById('grupoCategoriaDespesa');
  if (divCatDesp) {
    if (categoriaDespesaUsada(cat)) {
      divCatDesp.style.display = 'block';
      popularSelectCategoriaDespesa();
    } else {
      divCatDesp.style.display = 'none';
    }
  }

  // 4.6 — em cartão o campo "Vencimento" SAI da tela e dá lugar ao seletor de
  // fatura, dentro do bloco do cartão. A pergunta ali não é "que dia vence" —
  // é "em qual fatura isto entra", e a resposta depende do cartão e do tipo.
  // O input continua no DOM e continua sendo o que o salvamento lê; quem o
  // preenche passa a ser preencherVencimentoPorCartao.
  const ehCartao = cat === 'cartao_credito';
  const grupoVenc = document.getElementById('grupoVencimentoControle');
  const gridCatVenc = document.getElementById('gridCategoriaVencimento');
  if (grupoVenc) grupoVenc.style.display = ehCartao ? 'none' : '';
  // "Vencimento" é palavra de conta a pagar: no salário confundia quem está
  // começando. O campo é o mesmo; muda só como ele se apresenta.
  const lblVenc = document.getElementById('lblVencimentoControle');
  if (lblVenc) {
    lblVenc.textContent =
      cat === 'receita' || cat === 'resgate_investimento'
        ? 'Data do recebimento'
        : cat === 'despesa_variavel'
          ? 'Data do gasto'
          : 'Vencimento';
  }
  // Sem o vencimento, a grade de duas colunas deixaria a Categoria sozinha
  // ocupando metade da linha, com um buraco do lado.
  if (gridCatVenc) gridCatVenc.style.gridTemplateColumns = ehCartao ? '1fr' : '';
  const inputVenc = document.getElementById('dataVencimento');
  if (inputVenc && !ehCartao) {
    // Saindo do cartão: a data no campo era o vencimento da FATURA (travado,
    // escolhido pelo seletor), não uma data que a pessoa digitou. Herdá-la
    // numa despesa a jogava para o mês que vem sem ninguém ver — o campo
    // volta vazio, como num lançamento novo. Na edição a data é a guardada
    // no lançamento e fica.
    const editando = !!(document.getElementById('editTransacaoId') || {}).value;
    if (inputVenc.readOnly && !editando) inputVenc.value = '';
    inputVenc.readOnly = false;
    inputVenc.style.opacity = '';
    inputVenc.title = '';
  }

  if (cat === 'cartao_credito') {
    divCartao.style.display = 'block';
    divFixa.style.display = 'none';
    chkFixa.checked = false;
    atualizarSelectCartoesForm();
    aplicarTipoCartaoUI();
    preencherVencimentoPorCartao();
  } else {
    divCartao.style.display = 'none';
    divParcelas.style.display = 'none';
    divFixa.style.display = 'flex';
    document.getElementById('qtdParcelas').value = 1;
    atualizarParcelaInicialUI();
    lblValor.innerText = 'Valor (R$)';
    const formInlineCart = document.getElementById('formNovoCartaoInline');
    if (formInlineCart) formInlineCart.style.display = 'none';

    if (cat === 'receita' || cat === 'despesa_fixa') {
      chkFixa.checked = true;
    } else {
      chkFixa.checked = false;
    }
  }
  // O tipo decide se há categoria de despesa a sugerir: escolher o chip
  // depois de digitar a descrição também mostra (ou esconde) a sugestão.
  if (typeof insightsSugestaoAoDigitar === 'function') insightsSugestaoAoDigitar();
  if (typeof lancUiSincronizar === 'function') lancUiSincronizar();
}

function atualizarSelectCartoesForm() {
  const sel = document.getElementById('selectCartao');
  if (!sel) return;
  const valorAtual = sel.value;
  const ativos = cartoesAtivos();
  sel.innerHTML =
    ativos.map((c) => `<option value="${c.id}">${c.nome}</option>`).join('') +
    `<option value="__novo__">+ Adicionar novo cartão</option>`;
  if (valorAtual && ativos.some((c) => c.id === valorAtual)) sel.value = valorAtual;
}

function onChangeSelectCartao() {
  const sel = document.getElementById('selectCartao');
  if (sel.value === '__novo__') {
    document.getElementById('formNovoCartaoInline').style.display = 'block';
    document.getElementById('inlineCartaoNome').value = '';
    document.getElementById('inlineCartaoLimite').value = '';
    document.getElementById('inlineCartaoDiaFech').value = '';
    document.getElementById('inlineCartaoDiaVenc').value = '';
    document.getElementById('inlineCartaoNome').focus();
  } else {
    document.getElementById('formNovoCartaoInline').style.display = 'none';
    preencherVencimentoPorCartao();
  }
}

// Data de vencimento da fatura onde uma compra de cartão entra (pura/testável).
// Regra: a compra entra na fatura ainda ABERTA — se o fechamento deste mês já
// passou (hoje > diaFech), entra na que fecha no mês seguinte. O vencimento é
// SEMPRE depois do fechamento; quando o dia do vencimento é <= dia do
// fechamento, ele cai no mês seguinte ao fechamento (corrige o bug em que
// "venc 5 < fech 25" jogava a compra na fatura atual em vez da próxima).
function cartaoCalcularVencimento(hoje, diaFech, diaVenc) {
  const dVenc = parseInt(diaVenc, 10);
  let dFech = parseInt(diaFech, 10);
  if (!dVenc || dVenc < 1 || dVenc > 31) return null;
  if (!dFech || dFech < 1 || dFech > 31) dFech = dVenc;

  let fMes = hoje.getMonth();
  const fAno = hoje.getFullYear();
  if (hoje.getDate() > dFech) fMes += 1;

  const vMes = fMes + (dVenc <= dFech ? 1 : 0);
  const ultimoDia = new Date(fAno, vMes + 1, 0).getDate();
  const diaFinal = Math.min(dVenc, ultimoDia);
  return new Date(fAno, vMes, diaFinal);
}

// Competência (mes/ano) a partir de uma data yyyy-mm-dd. Devolve null se a
// string não for uma data válida — o chamador decide o que fazer.
function competenciaDaData(dataStr) {
  if (!dataStr) return null;
  const [a, m] = String(dataStr).split('-').map(Number);
  if (!a || !m || m < 1 || m > 12) return null;
  return { mes: m - 1, ano: a };
}

// Último fechamento que JÁ ocorreu, olhando de `hoje`. Puro/testável.
//
// Segue exatamente o mesmo critério de borda de cartaoCalcularVencimento: lá,
// `hoje.getDate() > dFech` é o que empurra a compra para a fatura seguinte —
// ou seja, comprar NO dia do fechamento ainda entra na fatura que fecha nesse
// dia. Aqui a condição espelhada é `<=`: no dia 2, com fechamento no dia 2, o
// último fechamento concluído é o do mês passado.
//
// O dia é limitado ao tamanho do mês porque fechamento 31 existe e fevereiro
// não tem dia 31 — cartaoCalcularVencimento já faz isso para o vencimento.
function cartaoUltimoFechamento(hoje, diaFech, diaVenc) {
  const dVenc = parseInt(diaVenc, 10);
  let dFech = parseInt(diaFech, 10);
  if (!dVenc || dVenc < 1 || dVenc > 31) return null;
  if (!dFech || dFech < 1 || dFech > 31) dFech = dVenc; // mesmo fallback da regra
  const diaNoMes = (ano, mes) => Math.min(dFech, new Date(ano, mes + 1, 0).getDate());
  let ano = hoje.getFullYear();
  let mes = hoje.getMonth();
  if (hoje.getDate() <= diaNoMes(ano, mes)) {
    mes -= 1;
    if (mes < 0) {
      mes = 11;
      ano -= 1;
    }
  }
  return new Date(ano, mes, diaNoMes(ano, mes));
}

/** O fechamento seguinte a um fechamento dado — um mês à frente, com o dia
 *  limitado ao tamanho do mês de destino (fechamento 31 em fevereiro). */
function cartaoProximoFechamento(fechamento, diaFech, diaVenc) {
  const dVenc = parseInt(diaVenc, 10);
  let dFech = parseInt(diaFech, 10);
  if (!dVenc || dVenc < 1 || dVenc > 31) return null;
  if (!dFech || dFech < 1 || dFech > 31) dFech = dVenc;
  const ano = fechamento.getFullYear();
  const mes = fechamento.getMonth() + 1;
  return new Date(ano, mes, Math.min(dFech, new Date(ano, mes + 1, 0).getDate()));
}

/** Um dia depois de `d`, sem mexer no original. */
function cartaoDiaSeguinte(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + 1);
  return x;
}

// As faturas entre as quais o usuário pode escolher ao lançar uma compra.
// Puro/testável — a tela só desenha o que sai daqui.
//
// POR QUE ISTO EXISTE: a regra decide a fatura pela data, e a data que ela
// recebe é HOJE. Quem compra antes do fechamento e só lança depois cai na
// fatura seguinte, e não tinha como corrigir — o campo era readOnly. A regra
// continua intacta: ela é chamada duas vezes, com duas datas, e as duas
// respostas viram as duas opções.
//
// `aberta` é a fatura que ainda acumula (é o que a regra devolve para hoje).
// `fechada` é a que acabou de fechar e ainda vai ser paga — o destino de quem
// comprou antes do fechamento e lançou atrasado.
function cartaoFaturasCandidatas(hoje, diaFech, diaVenc) {
  const vencAberta = cartaoCalcularVencimento(hoje, diaFech, diaVenc);
  if (!vencAberta) return null;
  const ultimoFech = cartaoUltimoFechamento(hoje, diaFech, diaVenc);
  if (!ultimoFech) return null;
  const penultimoFech = cartaoUltimoFechamento(ultimoFech, diaFech, diaVenc);
  const vencFechada = cartaoCalcularVencimento(ultimoFech, diaFech, diaVenc);
  return {
    aberta: {
      vencimento: vencAberta,
      fechamento: cartaoProximoFechamento(ultimoFech, diaFech, diaVenc),
      inicio: cartaoDiaSeguinte(ultimoFech),
      fim: null, // ainda acumula
    },
    fechada: {
      vencimento: vencFechada,
      fechamento: ultimoFech,
      inicio: penultimoFech ? cartaoDiaSeguinte(penultimoFech) : null,
      fim: ultimoFech,
    },
  };
}

var FATURA_MESES = [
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

/** Modo do seletor na edição: começa recolhido, mostrando só onde o
 *  lançamento está. A maioria das edições é para corrigir descrição, e abrir o
 *  seletor convidaria a mover a fatura sem querer — mover em silêncio já foi
 *  bug aqui uma vez. */
var faturaSeletorExpandido = false;

function faturaYmd(d) {
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

function faturaDdMm(d) {
  return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
}

/** A fatura é nomeada pelo mês em que se PAGA — é assim que o banco a chama e
 *  é assim que o usuário pensa nela. */
function faturaNome(venc) {
  return 'Fatura de ' + FATURA_MESES[venc.getMonth()];
}

/** Lançamentos já registrados numa fatura. A chave é a mesma do painel de
 *  vencimentos (cartão + data de vencimento): fatura não é entidade no modelo,
 *  é um agrupamento por essa dupla. */
function faturaLancamentos(cartaoId, ymdVenc) {
  if (typeof transacoes === 'undefined') return [];
  return transacoes.filter(
    (t) =>
      t.categoria === 'cartao_credito' && t.cartaoId === cartaoId && t.dataVencimento === ymdVenc
  );
}

/** Total já lançado na fatura — serve para o usuário bater com o app do banco
 *  antes de escolher. */
function faturaTotal(cartaoId, ymdVenc) {
  return faturaLancamentos(cartaoId, ymdVenc).reduce((soma, t) => soma + (Number(t.valor) || 0), 0);
}

/** Não existe flag de "fatura paga": o estado é dos lançamentos. Fatura vazia
 *  não conta como paga — senão toda fatura nova nasceria "paga". */
function faturaEstaPaga(cartaoId, ymdVenc) {
  const itens = faturaLancamentos(cartaoId, ymdVenc);
  return itens.length > 0 && itens.every((t) => t.pago);
}

/** O cartão selecionado no formulário, ou null. */
function faturaCartaoDoForm() {
  const sel = document.getElementById('selectCartao');
  if (!sel || !sel.value || sel.value === '__novo__') return null;
  return typeof obterCartao === 'function' ? obterCartao(sel.value) : null;
}

/** As duas candidatas para o cartão selecionado, ou null se faltam os dias. */
function faturaCandidatasDoForm() {
  const cartao = faturaCartaoDoForm();
  if (!cartao) return null;
  return cartaoFaturasCandidatas(new Date(), cartao.diaFechamento, cartao.diaVencimento);
}

/** Escolha do usuário. Guarda a INTENÇÃO, não a data: trocar de cartão
 *  recalcula as datas e mantém "eu quero a fechada". */
function faturaIntencao() {
  const el = document.getElementById('faturaEscolhida');
  return el ? el.value || 'aberta' : 'aberta';
}

function selecionarFatura(qual) {
  const el = document.getElementById('faturaEscolhida');
  if (el) el.value = qual;
  preencherVencimentoPorCartao();
}

function expandirSeletorFatura() {
  faturaSeletorExpandido = true;
  // 'manter' = nenhuma opção marcada e a data GUARDADA intacta. Abrir as
  // opções não pode mover nada: quem clicou em "mover" ainda não escolheu para
  // onde, e sair sem escolher tem de deixar o lançamento onde estava.
  const el = document.getElementById('faturaEscolhida');
  if (el) el.value = 'manter';
  preencherVencimentoPorCartao();
}

/** Completa fechamento/vencimento do cartão SEM sair do lançamento. Mandar o
 *  usuário para Configurações aqui custaria o lançamento que ele estava
 *  digitando. */
function salvarDiasCartaoInline() {
  const cartao = faturaCartaoDoForm();
  if (!cartao) return;
  const fech = parseInt(document.getElementById('faturaDiaFech').value, 10);
  const venc = parseInt(document.getElementById('faturaDiaVenc').value, 10);
  if (!fech || fech < 1 || fech > 31)
    return mostrarToast('Informe o dia de fechamento (1 a 31).', 'erro');
  if (!venc || venc < 1 || venc > 31)
    return mostrarToast('Informe o dia de vencimento (1 a 31).', 'erro');
  cartao.diaFechamento = fech;
  cartao.diaVencimento = venc;
  if (typeof salvarCartoes === 'function') salvarCartoes();
  mostrarToast('Cartão atualizado. Agora dá para escolher a fatura.', 'sucesso');
  preencherVencimentoPorCartao();
}

/** A linha que explica o que vai ser criado: parcelado gera N lançamentos a
 *  partir da fatura escolhida, e sem isto ninguém adivinha até onde vão. */
// "Parcela atual" só existe com mais de uma parcela. A compra que já começou
// a ser paga (o caso mais comum de quem começa a usar o app no meio de um
// parcelado) entra direto na parcela certa — sem lançar 1/10 e depois ter de
// renumerar a série na mão.
// Fica recolhida atrás de "Já começou a pagar esta compra?": quem compra hoje
// começa na 1 e não precisa da pergunta.
function atualizarParcelaInicialUI() {
  const grupo = document.getElementById('grupoParcelaInicial');
  const inp = document.getElementById('parcelaInicial');
  if (!grupo || !inp) return;
  const link = document.getElementById('lancParcelaInicialAbrir');
  const de = document.getElementById('lancParcelaDe');
  const parcelas = parseInt((document.getElementById('qtdParcelas') || {}).value, 10) || 1;
  if (parcelas > 1) {
    inp.max = String(parcelas);
    if ((parseInt(inp.value, 10) || 1) > parcelas) inp.value = parcelas;
    const aberta = grupo.dataset.aberto === '1' || (parseInt(inp.value, 10) || 1) > 1;
    grupo.style.display = aberta ? '' : 'none';
    if (link) link.style.display = aberta ? 'none' : '';
    if (de) de.textContent = 'de ' + parcelas;
  } else {
    grupo.style.display = 'none';
    grupo.dataset.aberto = '';
    if (link) link.style.display = 'none';
    inp.value = 1;
  }
}

function atualizarResumoFatura() {
  const box = document.getElementById('seletorFaturaResumo');
  if (!box) return;
  const cand = faturaCandidatasDoForm();
  const alvo = cand ? (faturaIntencao() === 'fechada' ? cand.fechada : cand.aberta) : null;
  if (!alvo) {
    box.style.display = 'none';
    return;
  }
  const tipo = (document.getElementById('tipoCartaoSelecionado') || {}).value;
  const parcelas = parseInt((document.getElementById('qtdParcelas') || {}).value, 10) || 1;
  const primeiro = FATURA_MESES[alvo.vencimento.getMonth()];

  if (tipo === 'fixo') {
    box.className = 'fatura-resumo';
    box.innerHTML =
      '<i class="ph ph-repeat"></i> Repete todo mês, a partir da fatura de <strong>' +
      primeiro +
      '</strong>.';
    box.style.display = 'block';
    return;
  }
  if (parcelas > 1) {
    const valor =
      typeof parseBRL === 'function'
        ? parseBRL((document.getElementById('valorTransacao') || {}).value)
        : 0;
    const inicialBruta = parseInt((document.getElementById('parcelaInicial') || {}).value, 10) || 1;
    const inicial = inicialBruta >= 1 && inicialBruta <= parcelas ? inicialBruta : 1;
    const entram = parcelas - inicial + 1;
    const ultimo = new Date(
      alvo.vencimento.getFullYear(),
      alvo.vencimento.getMonth() + entram - 1,
      1
    );
    const porParcela = Number.isFinite(valor) && valor > 0 ? formatarMoeda(valor / parcelas) : null;
    box.className = 'fatura-resumo';
    box.innerHTML =
      '<i class="ph ph-list-numbers"></i> ' +
      (inicial > 1
        ? 'Parcelas <strong>' +
          inicial +
          ' a ' +
          parcelas +
          '</strong>' +
          (porParcela ? ' de <strong>' + porParcela + '</strong>' : '') +
          ' (' +
          entram +
          ' a lançar)'
        : parcelas +
          (porParcela ? ' parcelas de <strong>' + porParcela + '</strong>' : ' parcelas')) +
      ', de <strong>' +
      primeiro +
      '</strong> a <strong>' +
      FATURA_MESES[ultimo.getMonth()] +
      '</strong>.' +
      (inicial > 2
        ? ' As parcelas 1 a ' + (inicial - 1) + ' ficaram em faturas passadas.'
        : inicial === 2
          ? ' A parcela 1 ficou numa fatura passada.'
          : '');
    box.style.display = 'block';
    return;
  }
  box.style.display = 'none';
}

/** Desenha o seletor e — o que importa para o resto do app — grava a data
 *  escolhida em #dataVencimento, que continua sendo o único campo que o
 *  salvamento lê. O seletor é uma camada de escolha por cima do mesmo valor.
 *
 *  Mantém o nome antigo porque é o ponto de entrada que verificarRegraCartao e
 *  onChangeSelectCartao já chamam. */
/** O que dizer depois de salvar. Em cartão, o usuário acabou de escolher uma
 *  fatura — "salvo com sucesso" não conta se a escolha pegou. Nomeia a fatura,
 *  e no parcelado diz até onde as parcelas vão. */
function mensagemLancamentoSalvo(categoria, ymdVenc, qtdLancamentos, hoje) {
  if (!ymdVenc) return 'Lançamento salvo com sucesso!';
  const comp = competenciaDaData(ymdVenc);
  if (!comp) return 'Lançamento salvo com sucesso!';
  if (categoria !== 'cartao_credito') {
    // Fora do mês corrente o lançamento não aparece na tela que a pessoa está
    // olhando — dizer onde ele foi parar evita o "lancei e sumiu".
    const ref = hoje || new Date();
    if (qtdLancamentos > 1 || (comp.mes === ref.getMonth() && comp.ano === ref.getFullYear())) {
      return 'Lançamento salvo com sucesso!';
    }
    const [, mm, dd] = ymdVenc.split('-');
    return (
      'Lançado em ' + FATURA_MESES[comp.mes] + '/' + comp.ano + ' — vence em ' + dd + '/' + mm + '.'
    );
  }
  const primeiro = FATURA_MESES[comp.mes];
  const [, , dia] = ymdVenc.split('-');
  if (qtdLancamentos > 1) {
    const ultimo = new Date(comp.ano, comp.mes + (qtdLancamentos - 1), 1);
    return (
      qtdLancamentos +
      ' parcelas lançadas — de ' +
      primeiro +
      ' a ' +
      FATURA_MESES[ultimo.getMonth()] +
      '.'
    );
  }
  return (
    'Lançado na fatura de ' + primeiro + ' — vence em ' + dia + '/' + ymdVenc.split('-')[1] + '.'
  );
}

/** O que o app decidiu sozinho ao salvar, dito em uma frase: gasto à vista já
 *  sai do saldo; "repetir" cria a série inteira. Sem isso, a pessoa não sabe
 *  que o gasto já conta como pago nem que a conta vai aparecer por 5 anos. */
function complementoLancamentoSalvo(novos, dados) {
  if (!Array.isArray(novos) || !novos.length) return '';
  const p = novos[0];
  const banco = dados && dados.banco ? dados.banco : '';
  if (novos.length > 1 && !(p.categoria === 'cartao_credito' && !p.cartaoFixoMensal)) {
    const anos = Math.round(novos.length / 12);
    return ` Repete todo mês pelos próximos ${anos >= 1 ? anos + (anos === 1 ? ' ano' : ' anos') : novos.length + ' meses'} — para parar, exclua "este e os futuros".`;
  }
  if (p.categoria === 'despesa_variavel' && p.pago)
    return banco ? ` Já conta como pago e saiu de ${banco}.` : ' Já conta como pago.';
  if (p.categoria === 'despesa_variavel' && !p.pago) return ' Fica a pagar até o vencimento.';
  return '';
}

function preencherVencimentoPorCartao() {
  const inputVenc = document.getElementById('dataVencimento');
  const grupo = document.getElementById('grupoSeletorFatura');
  const opcoes = document.getElementById('seletorFaturaOpcoes');
  const aviso = document.getElementById('seletorFaturaAviso');
  const semDados = document.getElementById('seletorFaturaSemDados');
  if (!inputVenc || !grupo || !opcoes) return;

  const cartao = faturaCartaoDoForm();
  if (!cartao) {
    grupo.style.display = 'none';
    return;
  }
  grupo.style.display = 'block';

  const cand = cartaoFaturasCandidatas(new Date(), cartao.diaFechamento, cartao.diaVencimento);

  // ---- Estado: cartão sem os dias (o "Cartão principal" do primeiro boot) ---
  if (!cand) {
    opcoes.innerHTML = '';
    aviso.style.display = 'none';
    document.getElementById('seletorFaturaResumo').style.display = 'none';
    semDados.className = 'fatura-sem-dados';
    semDados.innerHTML =
      '<div><i class="ph ph-warning-circle" style="color:var(--cor-txt-amber);vertical-align:-2px;"></i> ' +
      '<strong>' +
      cartao.nome +
      '</strong> ainda não tem fechamento e vencimento. ' +
      'Sem eles não dá para saber em qual fatura a compra entra.</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end;margin-top:10px;">' +
      '<div class="form-group" style="margin-bottom:0;"><label style="font-size:11px;">Dia do fechamento</label>' +
      '<input type="number" id="faturaDiaFech" min="1" max="31" placeholder="Ex: 2" value="' +
      (cartao.diaFechamento || '') +
      '"></div>' +
      '<div class="form-group" style="margin-bottom:0;"><label style="font-size:11px;">Dia do vencimento</label>' +
      '<input type="number" id="faturaDiaVenc" min="1" max="31" placeholder="Ex: 10" value="' +
      (cartao.diaVencimento || '') +
      '"></div>' +
      '<button type="button" class="btn-acao" style="background:var(--cor-primaria);padding:9px 14px;font-size:12.5px;" onclick="salvarDiasCartaoInline()"><i class="ph ph-check"></i> Salvar</button>' +
      '</div>';
    semDados.style.display = 'block';
    // Sem faturas calculáveis, a data volta a ser digitável à mão: é o único
    // caminho que resta para não travar o lançamento.
    inputVenc.readOnly = false;
    inputVenc.style.opacity = '';
    inputVenc.title = '';
    // E some a data que estava lá. Ela é do cartão ANTERIOR, e deixá-la faria
    // a despesa entrar na fatura de outro cartão sem ninguém perceber.
    // EXCEÇÃO: editando, a data guardada é do próprio lançamento — apagá-la
    // moveria de fatura quem só abriu para corrigir a descrição.
    if (!(document.getElementById('editTransacaoId') || {}).value) inputVenc.value = '';
    return;
  }
  semDados.style.display = 'none';

  const ymdAberta = faturaYmd(cand.aberta.vencimento);
  const ymdFechada = faturaYmd(cand.fechada.vencimento);
  const editando = (document.getElementById('editTransacaoId') || {}).value;
  const guardada = inputVenc.value;

  // ---- Estado: editando um lançamento que está numa TERCEIRA fatura --------
  // Ex.: uma compra de março. Nunca mover em silêncio — mostra onde está e
  // exige um clique para abrir as opções.
  if (
    editando &&
    guardada &&
    guardada !== ymdAberta &&
    guardada !== ymdFechada &&
    !faturaSeletorExpandido
  ) {
    const [ga, gm, gd] = guardada.split('-').map(Number);
    const dv = new Date(ga, gm - 1, gd);
    opcoes.innerHTML =
      '<div class="fatura-sem-dados" style="grid-column:1/-1;">' +
      '<i class="ph ph-credit-card" style="vertical-align:-2px;"></i> Está na <strong>' +
      faturaNome(dv).toLowerCase() +
      '</strong> — vence em ' +
      faturaDdMm(dv) +
      '.' +
      ' <button type="button" onclick="expandirSeletorFatura()" style="background:none;border:none;padding:0;margin-left:4px;color:var(--cor-primaria);font-weight:600;font-size:12.5px;cursor:pointer;font-family:inherit;text-decoration:underline;">Mover para outra fatura</button>' +
      '</div>';
    aviso.style.display = 'none';
    atualizarResumoFatura();
    return;
  }

  // ---- Estado normal: as duas candidatas ----------------------------------
  // 'manter' só existe na edição de um lançamento que está numa terceira
  // fatura: as opções aparecem, mas nenhuma marcada, e a data não se mexe até
  // o usuário escolher.
  const bruta = faturaIntencao();
  const intencao = bruta === 'fechada' ? 'fechada' : bruta === 'manter' ? 'manter' : 'aberta';
  const tipoFixo = (document.getElementById('tipoCartaoSelecionado') || {}).value === 'fixo';

  const cartaoOpcao = (chave, dados, marcada) => {
    const ymd = faturaYmd(dados.vencimento);
    const paga = faturaEstaPaga(cartao.id, ymd);
    const venceu = ymd < faturaYmd(new Date());
    const total = faturaTotal(cartao.id, ymd);

    let estado, corEstado;
    if (chave === 'aberta') {
      estado = 'Aberta · fecha em ' + faturaDdMm(dados.fechamento);
      corEstado = 'var(--cor-primaria)';
    } else {
      estado = 'Fechada em ' + faturaDdMm(dados.fechamento);
      corEstado = 'var(--cor-texto-secundario)';
    }
    const pagamento = paga
      ? 'Paga'
      : (venceu ? 'Venceu em ' : 'Você paga em ') + faturaDdMm(dados.vencimento);

    // A linha decisiva: traduz "comprei dia 30" numa escolha, sem exigir que o
    // usuário entenda fechamento.
    let janela;
    if (tipoFixo) {
      janela = chave === 'aberta' ? 'Começa a cobrar nesta' : 'Já cobrava nesta';
    } else if (chave === 'aberta') {
      janela = 'Compras de ' + faturaDdMm(dados.inicio) + ' em diante';
    } else {
      janela = 'Compras feitas até ' + faturaDdMm(dados.fim);
    }

    return (
      '<label class="fatura-op">' +
      '<input type="radio" name="faturaOpcao" value="' +
      chave +
      '"' +
      (marcada ? ' checked' : '') +
      ' onchange="selecionarFatura(\'' +
      chave +
      '\')">' +
      '<span class="fatura-op-corpo">' +
      '<span class="fatura-op-nome">' +
      faturaNome(dados.vencimento) +
      '</span>' +
      '<span class="fatura-op-estado" style="color:' +
      corEstado +
      ';display:block;">' +
      estado +
      '</span>' +
      '<span class="fatura-op-paga" style="display:block;">' +
      pagamento +
      '</span>' +
      '<span class="fatura-op-janela" style="display:block;">' +
      janela +
      '</span>' +
      '<span class="fatura-op-total" style="display:block;">' +
      formatarMoeda(total) +
      (chave === 'aberta' ? ' até agora' : '') +
      '</span>' +
      '</span>' +
      '</label>'
    );
  };

  opcoes.innerHTML =
    cartaoOpcao('aberta', cand.aberta, intencao === 'aberta') +
    cartaoOpcao('fechada', cand.fechada, intencao === 'fechada');

  const lbl = document.getElementById('lblSeletorFatura');
  if (lbl) {
    lbl.innerText =
      intencao === 'manter'
        ? 'Escolha para onde mover'
        : tipoFixo
          ? 'A partir de qual fatura?'
          : 'Em qual fatura essa compra entra?';
  }

  // ---- Aviso de fatura já paga --------------------------------------------
  // Não bloqueia: se o banco cobrou e o usuário esqueceu de lançar, lançar é o
  // que faz o app bater com a realidade. Mas ele precisa saber que o mês
  // anterior vai mudar.
  if (intencao === 'fechada' && faturaEstaPaga(cartao.id, ymdFechada)) {
    aviso.className = 'fatura-aviso';
    aviso.innerHTML =
      '<i class="ph-fill ph-warning-circle"></i><span>Essa fatura já está paga no app. ' +
      'Se a compra estava nela e você não tinha lançado, pode seguir — o total de <strong>' +
      FATURA_MESES[cand.fechada.vencimento.getMonth()] +
      '</strong> vai subir.</span>';
    aviso.style.display = 'block';
  } else {
    aviso.style.display = 'none';
  }

  // O valor que o salvamento lê. O seletor é só a camada de escolha.
  // Em 'manter' a data guardada fica como está — nada se move sem escolha.
  if (intencao !== 'manter') {
    inputVenc.value = intencao === 'fechada' ? ymdFechada : ymdAberta;
  }
  inputVenc.readOnly = true;
  inputVenc.style.opacity = '0.7';
  inputVenc.title = 'Definida pela fatura escolhida acima.';

  atualizarResumoFatura();
}

function cancelarNovoCartaoInline() {
  document.getElementById('formNovoCartaoInline').style.display = 'none';
  document.getElementById('selectCartao').value = cartoes[0]?.id || '';
}

function salvarNovoCartaoInline() {
  const nome = document.getElementById('inlineCartaoNome').value.trim();
  const limite = parseBRL(document.getElementById('inlineCartaoLimite').value) || 0;
  const diaFech = parseInt(document.getElementById('inlineCartaoDiaFech').value);
  const diaVenc = parseInt(document.getElementById('inlineCartaoDiaVenc').value);
  if (!nome) return mostrarToast('Informe o nome do cartão.', 'erro');
  if (!diaFech || diaFech < 1 || diaFech > 31)
    return mostrarToast('Informe o dia de fechamento (1 a 31).', 'erro');
  if (!diaVenc || diaVenc < 1 || diaVenc > 31)
    return mostrarToast('Informe o dia de vencimento (1 a 31).', 'erro');
  const novo = {
    id: 'card_' + Date.now(),
    nome,
    limite,
    diaFechamento: diaFech,
    diaVencimento: diaVenc,
  };
  // Nas Configurações o cartão nasce com a conta que paga a fatura; aqui não
  // nascia, e a baixa da fatura ficava sem conta de onde sai o dinheiro. Usa a
  // principal (ou a única); sem como saber, avisa onde escolher.
  const pagadora = contaPagadoraPadrao();
  if (pagadora) novo.contaPagadoraId = pagadora.id;
  cartoes.push(novo);
  salvarCartoes();
  atualizarSelectCartoesForm();
  document.getElementById('selectCartao').value = novo.id;
  document.getElementById('formNovoCartaoInline').style.display = 'none';
  preencherVencimentoPorCartao();
  renderizarListaCartoesConfig();
  mostrarToast(
    pagadora
      ? `Cartão adicionado. A fatura sai de ${pagadora.nome} — dá para trocar em Configurações › Cartões.`
      : 'Cartão adicionado. Escolha em Configurações › Cartões de qual conta a fatura é paga.',
    'sucesso',
    6000
  );
}

function contaPagadoraPadrao() {
  const caixa = (typeof contas !== 'undefined' ? contas : []).filter(
    (c) => c && !c.arquivada && c.tipo !== 'corretora'
  );
  return caixa.find((c) => c.principal === true) || (caixa.length === 1 ? caixa[0] : null);
}

function selecionarTipoCartao(tipo) {
  document.getElementById('tipoCartaoSelecionado').value = tipo;
  aplicarTipoCartaoUI();
}

function aplicarTipoCartaoUI() {
  const tipo = document.getElementById('tipoCartaoSelecionado').value;
  const btnPar = document.getElementById('btnTipoParcelado');
  const btnFix = document.getElementById('btnTipoFixo');
  const divParcelas = document.getElementById('grupoParcelas');
  const lblValor = document.getElementById('lblValorOpControle');

  if (tipo === 'fixo') {
    btnFix.style.background = 'var(--cor-branco)';
    btnFix.style.color = 'var(--cor-texto-principal)';
    btnPar.style.background = 'transparent';
    btnPar.style.color = 'var(--cor-texto-secundario)';
    divParcelas.style.display = 'none';
    document.getElementById('qtdParcelas').value = 1;
    atualizarParcelaInicialUI();
    lblValor.innerText = 'Valor mensal (R$)';
  } else {
    btnPar.style.background = 'var(--cor-branco)';
    btnPar.style.color = 'var(--cor-texto-principal)';
    btnFix.style.background = 'transparent';
    btnFix.style.color = 'var(--cor-texto-secundario)';
    divParcelas.style.display = 'block';
    lblValor.innerText = 'Valor Total da Compra (R$)';
  }
  // O seletor de fatura muda de pergunta entre parcelado e fixo mensal
  // ("em qual entra" vs. "a partir de qual"), e a linha do resumo também.
  if (typeof preencherVencimentoPorCartao === 'function') preencherVencimentoPorCartao();
}

// Compromissos PROGRAMADOS marcados como pagos por engano: uma despesa variável
// com vencimento FUTURO não pode estar quitada (ela nasce pendente). Corrige
// dados antigos (criados antes desta regra) e qualquer caminho que tenha
// marcado pago indevidamente. NÃO toca em pagamentos explícitos (com `pagoEm`)
// nem em despesa fixa/cartão (que nascem pendentes e podem ser pré-pagas de
// propósito). Idempotente — só grava quando muda algo.
function normalizarDespesasProgramadas() {
  if (typeof transacoes === 'undefined' || !Array.isArray(transacoes)) return false;
  const h = new Date();
  const hojeStr = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
  let mudou = false;
  transacoes.forEach((t) => {
    if (t.categoria !== 'despesa_variavel') return;
    if (!t.pago || t.pagoEm) return; // já pendente, ou pago explicitamente pelo usuário
    if (t.dataVencimento && t.dataVencimento > hojeStr) {
      t.pago = false; // vencimento no futuro → volta a ser compromisso a pagar
      mudou = true;
    }
  });
  if (mudou) salvarTransacoes({ flush: true });
  return mudou;
}

transacoes = transacoes.map((t) => {
  if (t.mes === undefined && t.data) {
    const ma = appliqueiMesAnoDe(t.data);
    t.mes = ma.mes;
    t.ano = ma.ano;
    t.id = t.id || Math.random().toString();
  }
  if (t.pago === undefined) t.pago = false;
  return t;
});
// Corrige, já no carregamento, despesas variáveis programadas que vieram pagas
// (dados antigos) — antes de qualquer aba (Controle/Patrimônio) renderizar.
normalizarDespesasProgramadas();

// Autocompletar Inteligente
function atualizarDatalistDescricoes() {
  const datalist = document.getElementById('listaDescricoes');
  datalist.innerHTML = '';
  const descricoesUnicas = [
    ...new Set(
      transacoes.map((t) => {
        // Transação sem descrição existe (importação de backup, dado legado):
        // `undefined.includes` lançava aqui e derrubava quem chamasse. Como
        // registrarOperacaoAtivo chama esta função DEPOIS de gravar, o erro
        // aparecia com a operação já salva e a tela pela metade.
        let d = t.descricao || '';
        if (d.includes(' (')) d = d.substring(0, d.lastIndexOf(' ('));
        return d;
      })
    ),
  ];
  descricoesUnicas
    .filter((d) => d && d.trim() !== '')
    .forEach((desc) => {
      const option = document.createElement('option');
      option.value = desc;
      datalist.appendChild(option);
    });
}

// === MODO SONHO NO PAINEL DE LANÇAMENTO =====================================
//
// Um compromisso de sonho não tem classificação a escolher: ele JÁ é um sonho.
// O <select> de categoria nem sequer oferece essa opção (só receita, despesa
// fixa, despesa variável e cartão), então `select.value = 'sonho'` não casava
// com nada e o campo voltava para "Selecione...". A validação então exigia uma
// classificação, e qualquer uma que o usuário escolhesse para conseguir salvar
// transformava o aporte em despesa: passava a contar como gasto no DRE, o
// `valorAtual` do sonho não acompanhava e o registro dentro do sonho ficava com
// o valor velho.
//
// A resposta é encolher o formulário: só valor e data, que é o que muda quando
// alguém guarda mais ou menos num mês.

// Trava de reentrância do salvamento em modo sonho (duplo clique).
var salvandoLancamentoSonho = false;

// Ícone de cada linha do extrato (só aparece no celular, ao lado da linha).
var ICONE_TIPO_EXTRATO = {
  receita: 'ph-arrow-down-left',
  despesa: 'ph-arrow-up-right',
  cartao: 'ph-credit-card',
  investimento: 'ph-chart-line-up',
  sonho: 'ph-star',
};

function transacaoEhSonho(t) {
  return !!(t && t.categoria === 'sonho' && t.sonhoId);
}

// Campos que não fazem pergunta nenhuma quando o lançamento é de sonho.
var CAMPOS_OCULTOS_MODO_SONHO = [
  'chipsLancamento',
  'grupoDescricaoControle',
  'grupoCategoriaControle',
  'grupoBancoReceita',
  'grupoCategoriaDespesa',
  'grupoCartaoSelect',
  'grupoParcelas',
];

function entrarModoSonhoControle(trans) {
  const painel = document.getElementById('painelNovoLancamento');
  if (painel) painel.classList.add('modo-sonho');
  CAMPOS_OCULTOS_MODO_SONHO.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });

  const sonho = typeof sonhos !== 'undefined' ? sonhos.find((x) => x.id === trans.sonhoId) : null;
  const faixa = document.getElementById('avisoEdicaoSonho');
  if (faixa) faixa.hidden = false;
  const nomeEl = document.getElementById('avisoEdicaoSonhoNome');
  if (nomeEl) nomeEl.textContent = sonho ? 'Aporte para: ' + sonho.nome : 'Aporte para o seu sonho';
  const detEl = document.getElementById('avisoEdicaoSonhoDetalhe');
  if (detEl) {
    detEl.textContent = trans.pago
      ? 'Já guardado. Alterar o valor corrige o quanto entrou no sonho e recalcula as próximas parcelas.'
      : 'Ainda não saiu da conta. Alterar o valor muda só a parcela deste mês.';
  }
}

function sairModoSonhoControle() {
  const painel = document.getElementById('painelNovoLancamento');
  if (painel) painel.classList.remove('modo-sonho');
  CAMPOS_OCULTOS_MODO_SONHO.forEach((id) => {
    const el = document.getElementById(id);
    // grupoParcelas e os blocos de cartão/banco são governados por
    // verificarRegraCartao — devolvê-los como '' deixa a regra decidir de novo
    // em vez de forçá-los visíveis.
    if (el) el.style.display = '';
  });
  const faixa = document.getElementById('avisoEdicaoSonho');
  if (faixa) faixa.hidden = true;
}

/** A transação em edição agora, ou null. */
function transacaoEmEdicao() {
  const el = document.getElementById('editTransacaoId');
  const id = el ? el.value : '';
  return id ? transacoes.find((t) => t.id === id) || null : null;
}

function prepararEdicao(id) {
  const trans = transacoes.find((t) => t.id === id);
  if (!trans) return;
  // Editando, a classificação já existe: sugerir outra seria discutir com o
  // usuário sobre uma decisão que ele tomou.
  if (typeof insightsSugestaoLimpar === 'function') insightsSugestaoLimpar();
  document.getElementById('descTransacao').value = trans.descricao;
  setValorBRLInput(document.getElementById('valorTransacao'), trans.valor);
  document.getElementById('categoriaTransacao').value = trans.categoria;
  document.getElementById('editTransacaoId').value = trans.id;
  document.getElementById('obsTransacao').value = trans.obs || '';
  document.getElementById('dataVencimento').value = trans.dataVencimento || '';
  limparRegraDiaDoForm();
  const selRegra = document.getElementById('regraDiaReceita');
  if (selRegra && trans.regraDia && trans.regraDia.tipo) {
    selRegra.value = trans.regraDia.tipo;
    if (trans.regraDia.tipo === 'util_n') {
      const n = document.getElementById('nDiaUtil');
      if (n) n.value = String(trans.regraDia.n || 5);
    } else if (trans.regraDia.dia) {
      selRegra.dataset.diaRegra = String(trans.regraDia.dia);
      selRegra.dataset.vencOriginal = trans.dataVencimento || '';
    }
  }
  const bancoEl = document.getElementById('bancoTransacao');
  if (bancoEl) bancoEl.value = trans.banco || '';
  if (categoriaDespesaUsada(trans.categoria)) popularSelectCategoriaDespesa(trans.categoriaDespesa);

  prepararCorrigirParcelas(trans);
  document.getElementById('btnSalvarControle').style.display = 'flex';
  document.getElementById('opcoesEdicaoRecorrente').style.display = 'none';
  document.getElementById('btnSalvarControle').innerHTML =
    '<i class="ph-bold ph-pencil-simple"></i> Salvar alterações';
  document.getElementById('btnSalvarControle').style.backgroundColor = 'var(--cor-info)';
  document.getElementById('btnCancelarEdicao').style.display = 'block';
  const btnExcluir = document.getElementById('btnExcluirEdicao');
  if (btnExcluir) btnExcluir.style.display = 'flex';

  if (transacaoEhSonho(trans)) {
    // Sai antes de verificarRegraCartao(): ela mexe em banco, parcelas e
    // fatura a partir da categoria — que aqui não existe.
    entrarModoSonhoControle(trans);
    if (typeof abrirPainelLancamento === 'function') abrirPainelLancamento();
    return;
  }
  sairModoSonhoControle();
  verificarRegraCartao();
  if (trans.categoria === 'cartao_credito') {
    document.getElementById('grupoParcelas').style.display = 'none';
    if (trans.cartaoId) {
      atualizarSelectCartoesForm();
      document.getElementById('selectCartao').value = trans.cartaoId;
    }
    selecionarTipoCartao(trans.cartaoFixoMensal ? 'fixo' : 'parcelado');
    document.getElementById('grupoParcelas').style.display = 'none';
    // verificarRegraCartao() acabou de chamar preencherVencimentoPorCartao(),
    // que calcula a fatura de HOJE e sobrescreveu o campo. Numa despesa antiga
    // isso trocava a data guardada só por ela ter sido aberta para editar a
    // descrição — e salvar gravava a data nova. A data do lançamento manda;
    // trocar de cartão daqui em diante recalcula normalmente pelo onchange.
    document.getElementById('dataVencimento').value = trans.dataVencimento || '';
    // O seletor nasce recolhido a cada edição: quem abriu para corrigir a
    // descrição não pode mover a fatura por acidente.
    faturaSeletorExpandido = false;
    // A intenção vem da data GUARDADA, não de hoje. Se o lançamento está numa
    // das duas candidatas, o rádio correspondente nasce marcado; se está numa
    // terceira fatura, o seletor mostra onde ele está e exige um clique.
    const candEd = faturaCandidatasDoForm();
    const elIntencao = document.getElementById('faturaEscolhida');
    if (candEd && elIntencao) {
      elIntencao.value =
        trans.dataVencimento === faturaYmd(candEd.fechada.vencimento) ? 'fechada' : 'aberta';
    }
    preencherVencimentoPorCartao();
  }
  document.getElementById('descTransacao').focus();

  document.getElementById('tituloPainelControle').innerHTML =
    '<i class="ph ph-pencil-simple" style="color: var(--cor-info);"></i> Editar lançamento';

  // Abre o drawer/bottom-sheet automaticamente ao iniciar edição
  abrirPainelLancamento();
}

function cancelarEdicaoControle() {
  // Devolve o formulário ao normal antes de limpar: sem isto, o próximo
  // lançamento abriria sem descrição, sem categoria e sem banco — o formulário
  // ficaria encolhido para sempre.
  sairModoSonhoControle();
  prepararCorrigirParcelas(null);
  if (typeof insightsSugestaoLimpar === 'function') insightsSugestaoLimpar();
  faturaSeletorExpandido = false;
  const elFat = document.getElementById('faturaEscolhida');
  if (elFat) elFat.value = 'aberta';
  document.getElementById('editTransacaoId').value = '';
  document.getElementById('descTransacao').value = '';
  document.getElementById('valorTransacao').value = '';
  document.getElementById('categoriaTransacao').value = '';
  document.getElementById('dataVencimento').value = '';
  limparRegraDiaDoForm();
  document.getElementById('obsTransacao').value = '';
  const catDespEl = document.getElementById('categoriaDespesa');
  if (catDespEl) catDespEl.value = '';
  const catDespNovaEl = document.getElementById('categoriaDespesaNova');
  if (catDespNovaEl) catDespNovaEl.value = '';
  resetarEmojiCategoriaNova();
  selecionarTipoCartao('parcelado');

  document.getElementById('btnSalvarControle').style.display = 'flex';
  document.getElementById('opcoesEdicaoRecorrente').style.display = 'none';
  document.getElementById('btnSalvarControle').innerHTML =
    '<i class="ph ph-check-circle"></i> Salvar Lançamento';
  document.getElementById('btnSalvarControle').style.backgroundColor = 'var(--cor-primaria)';
  document.getElementById('btnCancelarEdicao').style.display = 'none';
  const btnExcluir = document.getElementById('btnExcluirEdicao');
  if (btnExcluir) btnExcluir.style.display = 'none';
  document.getElementById('tituloPainelControle').innerHTML =
    '<i class="ph ph-plus-circle" style="color: var(--cor-primaria);"></i> Novo lançamento';
  verificarRegraCartao();
  if (typeof lancUiReiniciar === 'function') lancUiReiniciar();
}

// Erro de validação no PRÓPRIO campo: borda, texto logo abaixo e foco. O aviso
// único no canto ("Preencha a descrição e o valor, e escolha o tipo…") não
// dizia qual dos três faltava e ainda cobria o botão Salvar.
function lancMarcarErro(idCampo, msg) {
  try {
    const campo = document.getElementById(idCampo);
    if (!campo || typeof campo.closest !== 'function') return false;
    const grupo = campo.closest('.form-group') || campo.parentNode;
    if (!grupo || typeof grupo.appendChild !== 'function') return false;
    campo.setAttribute('aria-invalid', 'true');
    grupo.classList.add('lanc-campo-erro');
    let aviso = grupo.querySelector('.lanc-erro');
    if (!aviso) {
      aviso = document.createElement('small');
      aviso.className = 'lanc-erro';
      aviso.setAttribute('role', 'alert');
      grupo.appendChild(aviso);
      campo.addEventListener('input', function limpar() {
        campo.removeEventListener('input', limpar);
        campo.removeAttribute('aria-invalid');
        grupo.classList.remove('lanc-campo-erro');
        if (aviso.parentNode) aviso.remove();
      });
    }
    aviso.textContent = msg;
    return true;
  } catch (_) {
    return false;
  }
}

function lancLimparErros() {
  try {
    document.querySelectorAll('#painelNovoLancamento .lanc-campo-erro').forEach((g) => {
      g.classList.remove('lanc-campo-erro');
      g.querySelectorAll('.lanc-erro').forEach((a) => a.remove());
      g.querySelectorAll('[aria-invalid]').forEach((c) => c.removeAttribute('aria-invalid'));
    });
  } catch (_) {}
}

function tentarSalvarTransacao() {
  const desc = (document.getElementById('descTransacao').value || '').trim();
  const valorTotal = Number(parseBRL(document.getElementById('valorTransacao').value));
  const categoria = document.getElementById('categoriaTransacao').value;
  const editId = document.getElementById('editTransacaoId').value;

  // Duplo clique no Salvar. O primeiro clique grava e limpa `editTransacaoId`;
  // o segundo já não encontra o lançamento em edição e caía na validação
  // genérica, mostrando "escolha uma Classificação Contábil válida" num
  // formulário que nem tem esse campo. A trava vive AQUI, na entrada — dentro
  // do ramo do sonho ela nunca era alcançada pelo segundo clique. A simulação
  // de duplo clique pegou exatamente isso.
  if (salvandoLancamentoSonho) return;

  // Sonho: a classificação já existe e não é perguntada, então a validação
  // genérica (que exige categoria e banco) não se aplica. Desvia ANTES dela.
  const emEdicaoSonho = transacaoEmEdicao();
  if (transacaoEhSonho(emEdicaoSonho)) return salvarEdicaoSonhoDoControle(emEdicaoSonho);

  lancLimparErros();
  const valorRuim = !Number.isFinite(valorTotal) || valorTotal <= 0;
  if (!desc || valorRuim || !categoria) {
    // Marca cada campo que falta; o foco vai para o primeiro. Sem tipo
    // escolhido (ou sem onde marcar), vale o aviso geral de antes.
    const marcouDesc = !desc && lancMarcarErro('descTransacao', 'Dê um nome a este lançamento.');
    const marcouValor =
      valorRuim && lancMarcarErro('valorTransacao', 'Informe um valor maior que zero.');
    if (categoria && (marcouDesc || marcouValor)) {
      const primeiro = document.getElementById(marcouValor ? 'valorTransacao' : 'descTransacao');
      if (primeiro && typeof primeiro.focus === 'function') primeiro.focus();
      return;
    }
    return mostrarToast(
      'Preencha a descrição e o valor, e escolha o tipo: Entrada, Saída ou Cartão.',
      'erro'
    );
  }

  if (controleBancoObrigatorio(categoria)) {
    const bancoEl = document.getElementById('bancoTransacao');
    const banco = (bancoEl?.value || '').trim();
    if (!banco) {
      const ehEntrada = categoria === 'receita' || categoria === 'resgate_investimento';
      mostrarToast(
        ehEntrada
          ? 'Informe o banco/instituição que recebe.'
          : 'Informe o banco/instituição de onde a despesa será debitada.',
        'erro'
      );
      // Com as contas em botões o campo de texto está escondido: quem mostra
      // onde escolher é a camada do formulário.
      if (typeof lancUiPedirConta === 'function' && lancUiPedirConta()) return;
      bancoEl?.focus();
      return;
    }
  }

  if (editId) {
    const transAtual = transacoes.find((t) => t.id === editId);
    // Se for do grupo fixo/recorrente, perguntar como salvar (mostra botões)
    if (transAtual && transAtual.groupId) {
      document.getElementById('btnSalvarControle').style.display = 'none';
      document.getElementById('opcoesEdicaoRecorrente').style.display = 'flex';
      return; // Para aqui, espera a decisão do usuário
    } else {
      executarEdicao('unica'); // Se não tiver grupo, edita normal
      return;
    }
  }
  executarInsercao();
}

/**
 * Salva a edição de um lançamento de sonho feita pelo Controle Financeiro.
 *
 * Só lê valor e data — os únicos campos que o modo sonho mostra — e entrega ao
 * funil de `appliquei-sonhos.js`, que é o mesmo do modal da aba Sonhos. Aqui
 * não se escreve em `transacoes` diretamente: o aporte, o `valorAtual` e o
 * plano têm de andar juntos, e isso é responsabilidade do funil.
 */
function salvarEdicaoSonhoDoControle(trans) {
  // Duplo clique: o primeiro salva e limpa `editTransacaoId`; sem esta trava o
  // segundo caía na validação genérica e mostrava "escolha uma Classificação
  // Contábil válida" — num formulário que nem tem esse campo. A simulação de
  // sequências pegou exatamente isso.
  if (salvandoLancamentoSonho) return;
  salvandoLancamentoSonho = true;
  try {
    const novoValor = Number(parseBRL(document.getElementById('valorTransacao').value));
    const novaData = (document.getElementById('dataVencimento').value || '').trim();

    if (typeof editarLancamentoSonhoPorTransacao !== 'function') {
      return mostrarToast('Não foi possível editar o aporte agora.', 'erro');
    }
    const r = editarLancamentoSonhoPorTransacao(trans.id, novoValor, novaData);
    if (!r.ok) return mostrarToast(r.erro || 'Não foi possível salvar.', 'erro');

    const btn = document.getElementById('btnSalvarControle');
    if (btn) {
      btn.disabled = true;
      setTimeout(function () {
        btn.disabled = false;
      }, 500);
    }
    cancelarEdicaoControle();
    if (typeof fecharPainelLancamento === 'function') fecharPainelLancamento();
    atualizarTelaControle();
    if (typeof renderizarSonhos === 'function') renderizarSonhos();
    mostrarToast('Aporte atualizado no sonho.', 'sucesso');
  } finally {
    // Solta depois da janela do duplo clique, não no mesmo tique: os dois
    // cliques chegam em tarefas diferentes e um `false` imediato não pegaria
    // o segundo.
    setTimeout(function () {
      salvandoLancamentoSonho = false;
    }, 500);
  }
}

function executarEdicao(modo) {
  // Segundo funil: o modal "editar só este mês / todos os meses" chama aqui
  // direto. Um compromisso de sonho tem groupId, então cai neste caminho — e
  // sem esta guarda ele voltaria a exigir categoria e a virar despesa.
  const txSonho = transacaoEmEdicao();
  if (transacaoEhSonho(txSonho)) return salvarEdicaoSonhoDoControle(txSonho);
  let saiuDaSerie = false;

  const desc = (document.getElementById('descTransacao').value || '').trim();
  const valorTotal = Number(parseBRL(document.getElementById('valorTransacao').value));
  const categoria = document.getElementById('categoriaTransacao').value;
  const dataVencInput = document.getElementById('dataVencimento').value;
  const obs = (document.getElementById('obsTransacao').value || '').trim();

  if (!desc || !Number.isFinite(valorTotal) || valorTotal <= 0 || !categoria) {
    return mostrarToast(
      'Preencha a descrição e o valor, e escolha o tipo: Entrada, Saída ou Cartão.',
      'erro'
    );
  }
  const editId = document.getElementById('editTransacaoId').value;
  const transAtual = transacoes.find((t) => t.id === editId);
  const cartaoIdNovo =
    categoria === 'cartao_credito' ? document.getElementById('selectCartao').value : null;
  const bancoNovo = controleCategoriaUsaBanco(categoria)
    ? (document.getElementById('bancoTransacao')?.value || '').trim()
    : null;
  if (controleBancoObrigatorio(categoria) && !bancoNovo) {
    return mostrarToast('Informe o banco/instituição da operação.', 'erro');
  }
  // Fase 2: carimba a conta (cria se o nome for novo). Mantém `banco` string.
  const contaIdNovo =
    bancoNovo && typeof obterOuCriarContaPorNome === 'function'
      ? (obterOuCriarContaPorNome(bancoNovo) || {}).id
      : undefined;
  const catDespesaNovo = resolverCategoriaDespesaSelecionada(categoria);

  if (modo === 'todas') {
    // Numa série recorrente, mudar o vencimento significa mudar o DIA em todos
    // os meses ("o aluguel passou a vencer dia 25"), não empurrar as parcelas de
    // mês. Antes deste bloco a edição "todos os meses" simplesmente ignorava a
    // data: dava para mudar valor e descrição, nunca o vencimento.
    let diaNovo = competenciaDaData(dataVencInput)
      ? parseInt(String(dataVencInput).split('-')[2], 10)
      : null;
    // Série que tinha regra ancorada num dia e cuja data não foi tocada: o
    // campo mostra o dia ajustado (13); o dia da série é o de origem (15).
    const selRegraEd = document.getElementById('regraDiaReceita');
    if (
      selRegraEd &&
      selRegraEd.dataset.diaRegra &&
      selRegraEd.dataset.vencOriginal === (dataVencInput || '')
    ) {
      diaNovo = parseInt(selRegraEd.dataset.diaRegra, 10) || diaNovo;
    }
    // Com regra de dia útil, cada mês recalcula o seu dia pela regra; sem ela
    // (inclusive quando a pessoa volta para "No dia da data"), a regra sai da
    // série e vale o dia digitado, como sempre foi.
    const regraNova = normalizarRegraDia(lerRegraDiaDoForm(), categoria, true, dataVencInput);
    transacoes = transacoes.map((t) => {
      if (
        t.groupId === transAtual.groupId &&
        (t.ano > transAtual.ano || (t.ano === transAtual.ano && t.mes >= transAtual.mes))
      ) {
        t.descricao = desc;
        t.valor = valorTotal;
        t.categoria = categoria;
        t.obs = obs;
        if (regraNova && typeof appliqueiDataPelaRegra === 'function') {
          const base = competenciaDaData(t.dataVencimento) || { mes: t.mes, ano: t.ano };
          t.dataVencimento = appliqueiDataPelaRegra(base.ano, base.mes, regraNova);
          t.regraDia = regraNova;
        } else {
          delete t.regraDia;
        }
        if (!regraNova && diaNovo) {
          // Preserva o mês de cada parcela e respeita meses curtos (dia 31 em
          // fevereiro vira o último dia do mês).
          const base = competenciaDaData(t.dataVencimento) || { mes: t.mes, ano: t.ano };
          const ultimoDia = new Date(base.ano, base.mes + 1, 0).getDate();
          const dia = Math.min(diaNovo, ultimoDia);
          t.dataVencimento = `${base.ano}-${String(base.mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
        }
        if (categoria === 'cartao_credito' && cartaoIdNovo && cartaoIdNovo !== '__novo__')
          t.cartaoId = cartaoIdNovo;
        if (bancoNovo !== null) {
          t.banco = bancoNovo || undefined;
          t.contaId = contaIdNovo;
        }
        if (categoriaDespesaUsada(categoria)) t.categoriaDespesa = catDespesaNovo || undefined;
      }
      return t;
    });
  } else {
    // A competência (mes/ano) é o que decide em QUE MÊS o lançamento aparece —
    // toda a tela filtra por ela, não pela data. Sem isto, corrigir a data de um
    // lançamento gravava a data nova e deixava o lançamento no mês errado: o
    // sintoma "editei a data e não corrigiu".
    // Só recalcula quando a data MUDA. Lançamentos em que competência e
    // vencimento divergem de propósito (conta de agosto que vence em setembro)
    // continuam onde estão enquanto ninguém mexer na data.
    const dataMudou = (dataVencInput || '') !== (transAtual.dataVencimento || '');
    const comp = dataMudou ? competenciaDaData(dataVencInput) : null;
    if (comp) {
      transAtual.mes = comp.mes;
      transAtual.ano = comp.ano;
    }
    transAtual.descricao = desc;
    transAtual.valor = valorTotal;
    transAtual.categoria = categoria;
    transAtual.dataVencimento = dataVencInput;
    // Editar só este mês tira o lançamento da série com a data digitada: a
    // regra de dia útil não vale mais para ele.
    delete transAtual.regraDia;
    transAtual.obs = obs;
    if (categoria === 'cartao_credito' && cartaoIdNovo && cartaoIdNovo !== '__novo__')
      transAtual.cartaoId = cartaoIdNovo;
    if (bancoNovo !== null) {
      transAtual.banco = bancoNovo || undefined;
      transAtual.contaId = contaIdNovo;
    }
    if (categoriaDespesaUsada(categoria)) transAtual.categoriaDespesa = catDespesaNovo || undefined;
    if (transAtual.groupId) {
      transAtual.groupId = null;
      saiuDaSerie = true;
    }
  }

  cancelarEdicaoControle();
  // Aborta quando a gravação falha — salvarTransacoes já logou e avisou o
  // usuário; aqui só não se pode seguir como se tivesse dado certo.
  if (!salvarTransacoes()) return;
  try {
    if (window.AppliqueiCloudSync && typeof AppliqueiCloudSync.forceFlush === 'function') {
      AppliqueiCloudSync.forceFlush();
    }
  } catch (_) {}
  mostrarToast(
    saiuDaSerie
      ? 'Lançamento atualizado só neste mês — os outros meses continuam como estavam.'
      : 'Lançamento atualizado!',
    'sucesso'
  );
  atualizarTelaControle();
  atualizarDatalistDescricoes();
  fecharPainelLancamento();
}

// === Regra de lançamento, sem DOM ============================================
// Tudo o que decide COMO um lançamento novo nasce — parcelas, recorrência,
// competência, `pago` — vive aqui, separado do formulário. O formulário
// (executarInsercao) e o lançamento pelo Telegram passam pelos mesmos dois
// passos; manter a regra duplicada faria as duas versões divergirem na primeira
// mudança de uma delas.
//
// `dados`:
//   descricao, valor (total), categoria       — obrigatórios
//   fixo (bool), parcelas (n), tipoCartao ('parcelado' | 'fixo'), cartaoId
//   parcelaInicial (n, default 1) — compra que já começou a ser paga: a
//     fatura escolhida recebe a parcela N, e só entram N..parcelas
//   dataVencimento ('yyyy-mm-dd' ou vazio), obs
//   banco, contaId, categoriaDespesa
//   mesBase, anoBase — competência quando não há vencimento (no form: mês em visão)
//   idBase — prefixo dos ids (default: Date.now()); agora — Date (default: new Date())

/** Devolve null se dá para lançar, ou o código do problema. Mesma ordem de
 *  checagem que o formulário sempre fez. */
function validarLancamento(dados) {
  const d = dados || {};
  const valor = Number(d.valor);
  if (!d.descricao || !Number.isFinite(valor) || valor <= 0 || !d.categoria) {
    return 'dados_invalidos';
  }
  if (d.categoria === 'cartao_credito' && (!d.cartaoId || d.cartaoId === '__novo__')) {
    return 'cartao_invalido';
  }
  if (controleBancoObrigatorio(d.categoria) && !d.banco) return 'banco_obrigatorio';
  return null;
}

/** Monta os registros do lançamento. Não grava nem mexe em `transacoes`: quem
 *  chama decide. Pressupõe validarLancamento(dados) === null. */
function criarLancamentos(dados) {
  const d = dados || {};
  const agora = d.agora instanceof Date ? d.agora : new Date();
  const idBase = d.idBase != null ? String(d.idBase) : Date.now().toString();
  const categoria = d.categoria;
  const valorTotal = Number(d.valor);
  const ehFixo = !!d.fixo;
  const parcelas = parseInt(d.parcelas, 10) || 1;
  // 1 ≤ parcelaInicial ≤ parcelas. Fora disso, recomeça do 1 — melhor que
  // uma série com "(12/10)".
  const parcelaInicialBruta = parseInt(d.parcelaInicial, 10) || 1;
  const parcelaInicial =
    parcelaInicialBruta >= 1 && parcelaInicialBruta <= parcelas ? parcelaInicialBruta : 1;
  const tipoCartao = d.tipoCartao;
  const cartaoId = categoria === 'cartao_credito' ? d.cartaoId : null;
  const cartaoFixoMensal = categoria === 'cartao_credito' && tipoCartao === 'fixo';
  const groupId = ehFixo || categoria === 'cartao_credito' ? idBase : null;
  const banco = controleCategoriaUsaBanco(categoria) ? d.banco || null : null;
  let mesesGerar = 1;
  let valorLancamento = valorTotal;

  // Despesa variável avulsa (sorvete, suco, etc.) é uma compra à vista: já saiu
  // do bolso no ato. Nasce `pago: true` para debitar o caixa do Meu Patrimônio
  // na hora — sem precisar clicar "pagar" depois. Despesa fixa e cartão são
  // compromissos a vencer, então seguem `pago: false` (entram em "a pagar").
  // EXCEÇÃO: se o usuário informou um vencimento FUTURO (ex.: "camisa do
  // congresso até dia 15"), a despesa variável é um compromisso PROGRAMADO —
  // nasce pendente (pago:false) e só entra no caixa quando for de fato paga.
  const pagoBase = categoria === 'despesa_variavel' && !ehFixo;
  const hojeStrIns = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;

  if (categoria === 'cartao_credito' && tipoCartao === 'parcelado' && parcelas > 1) {
    mesesGerar = parcelas - parcelaInicial + 1;
    valorLancamento = valorTotal / parcelas;
  } else if (cartaoFixoMensal) {
    mesesGerar = 60;
  } else if (ehFixo) {
    mesesGerar = 60;
  }

  const regraDia = normalizarRegraDia(d.regraDia, categoria, ehFixo, d.dataVencimento);

  const lancamentos = [];
  for (let i = 0; i < mesesGerar; i++) {
    let m = d.mesBase + i;
    let a = d.anoBase;
    while (m > 11) {
      m -= 12;
      a++;
    }
    let descFinal = d.descricao;
    if (categoria === 'cartao_credito' && tipoCartao === 'parcelado' && parcelas > 1)
      descFinal += ` (${parcelaInicial + i}/${parcelas})`;

    let dataVencFinal = null;
    if (d.dataVencimento) {
      // Mês a mês com o DIA limitado ao tamanho do mês. `setMonth` sozinho
      // transbordava: o salário do dia 30 lançado em outubro caía em 02/03 no
      // lugar de fevereiro (fevereiro ficava sem ele e março recebia dois), e o
      // do dia 31 pulava novembro inteiro. Mesma regra da edição "todos os
      // meses", que já limitava o dia.
      dataVencFinal = _parcSomarMeses(d.dataVencimento, i);
    }
    // Regra de dia útil (só série recorrente): o vencimento de cada mês é
    // recalculado pela regra; a competência continua a do mês da parcela,
    // porque appliqueiDataPelaRegra nunca sai do mês.
    if (regraDia && typeof appliqueiDataPelaRegra === 'function') {
      const baseMes = competenciaDaData(dataVencFinal) || { mes: m, ano: a };
      dataVencFinal = appliqueiDataPelaRegra(baseMes.ano, baseMes.mes, regraDia);
    }

    // Havendo vencimento, a competência (mes/ano) é a DELE — não a do mês em
    // visão. Isto valia só para cartão (a compra entra na fatura certa) e agora
    // vale para todas as categorias, porque o painel de Vencimentos filtra por
    // mes/ano e desenha só o DIA do dataVencimento: com a competência atrasada,
    // um aluguel registrado em agosto com vencimento em 10/set aparecia no
    // painel de AGOSTO exibindo um "10" pelado, que se lê como 10 de agosto. Em
    // despesa fixa recorrente o desencontro se repetia em todas as parcelas.
    //
    // Também alinha a inserção com salvarEdicaoTransacao, que já derivava a
    // competência de competenciaDaData(dataVencimento): antes, abrir e salvar a
    // edição sem mudar nada movia o lançamento de mês.
    //
    // Sem vencimento informado não há de onde derivar — fica o mês base.
    const compVenc = competenciaDaData(dataVencFinal);
    if (compVenc) {
      a = compVenc.ano;
      m = compVenc.mes;
    }

    // Vencimento futuro → compromisso programado (pendente); senão, paga à vista.
    const pagoLanc = pagoBase && !(dataVencFinal && dataVencFinal > hojeStrIns);

    lancamentos.push({
      id: idBase + i,
      groupId: groupId,
      descricao: descFinal,
      valor: Number(valorLancamento),
      categoria: categoria,
      cartaoId: cartaoId,
      cartaoFixoMensal: cartaoFixoMensal || undefined,
      banco: banco || undefined,
      contaId: banco ? d.contaId : undefined,
      categoriaDespesa: d.categoriaDespesa || undefined,
      obs: d.obs || '',
      mes: m,
      ano: a,
      data: agora.toISOString(),
      dataVencimento: dataVencFinal,
      pago: pagoLanc,
      // Só quem tem regra carrega o campo: o resto mantém o formato de sempre.
      ...(regraDia ? { regraDia: regraDia } : {}),
    });
  }
  return lancamentos;
}

// O que o formulário diz sobre "quando cai". Bruto: quem valida é
// normalizarRegraDia. Para as regras ancoradas num dia, o dia é o da data do
// formulário — exceto na edição de uma série que já tem regra e cuja data não
// foi tocada: ali o campo mostra o dia AJUSTADO (13, porque o 15 caiu num
// domingo), e ler o 13 como novo dia-base deslocaria a série inteira.
function lerRegraDiaDoForm() {
  const sel = document.getElementById('regraDiaReceita');
  if (!sel || !sel.value || sel.value === 'dia') return null;
  const grupo = document.getElementById('grupoRegraDia');
  if (grupo && grupo.hidden) return null;
  if (sel.value === 'util_n') {
    return { tipo: 'util_n', n: parseInt((document.getElementById('nDiaUtil') || {}).value, 10) };
  }
  const venc = (document.getElementById('dataVencimento') || {}).value || '';
  let dia = competenciaDaData(venc) ? parseInt(venc.split('-')[2], 10) : null;
  if (sel.dataset.diaRegra && sel.dataset.vencOriginal === venc) {
    dia = parseInt(sel.dataset.diaRegra, 10) || dia;
  }
  return { tipo: sel.value, dia: dia };
}

/** Volta o "Quando cai" ao padrão (novo lançamento, cancelar, depois de salvar). */
function limparRegraDiaDoForm() {
  const sel = document.getElementById('regraDiaReceita');
  if (sel) {
    sel.value = 'dia';
    delete sel.dataset.diaRegra;
    delete sel.dataset.vencOriginal;
  }
  const n = document.getElementById('nDiaUtil');
  if (n) n.value = '5';
}

// Regra de "quando cai" de uma entrada recorrente, já validada. Devolve null
// quando não se aplica (não é receita, não repete, ou é "no dia exato"):
// lançamento sem regra se comporta exatamente como antes.
//   { tipo: 'util_anterior' | 'util_seguinte', dia }  → dia do vencimento
//   { tipo: 'util_n', n }                              → n-ésimo dia útil
function normalizarRegraDia(regra, categoria, ehFixo, dataVencimento) {
  if (!regra || categoria !== 'receita' || !ehFixo) return null;
  const tipo = regra.tipo;
  if (tipo === 'util_n') {
    const n = parseInt(regra.n, 10);
    if (!(n >= 1 && n <= 23)) return null;
    return { tipo: 'util_n', n: n };
  }
  if (tipo === 'util_anterior' || tipo === 'util_seguinte') {
    const dia =
      parseInt(regra.dia, 10) ||
      (competenciaDaData(dataVencimento) ? parseInt(String(dataVencimento).split('-')[2], 10) : 0);
    if (!(dia >= 1 && dia <= 31)) return null;
    return { tipo: tipo, dia: dia };
  }
  return null;
}

// ════════════════════════════════════════════════════════════
// CORRIGIR A NUMERAÇÃO DE UM PARCELADO JÁ LANÇADO
// ════════════════════════════════════════════════════════════
//
// Relato de uso: "lancei em 10x começando no 1/10, mas a compra já estava na
// 2/10 — para corrigir eu teria de apagar a última e renomear todas na mão".
// Aqui o usuário diz, num lançamento da série, qual parcela ele É de verdade
// ("esta é a 2 de 10") e a série inteira se ajusta a partir dele:
//   - cada lançamento da série (mesmo groupId), em ordem de vencimento, vira
//     a parcela que lhe cabe contando a partir deste;
//   - o que cair fora de 1..total é apagado (a sobra no fim);
//   - o que faltar no fim é criado, mês a mês, como o lançamento manual;
//   - vencimento, valor e o resto ficam como estão — só número e nome mudam.
// Parcela já PAGA nunca é apagada por aqui: pagou, o caixa já foi debitado
// (INV-17), e quem desfaz é o "Desfazer pagamento".

/**
 * Ano-mês-dia + k meses, com a mesma aritmética de criarLancamentos: o dia é
 * limitado ao tamanho do mês de destino (31/jan + 1 → 28/fev, não 03/mar).
 */
function _parcSomarMeses(ymd, k) {
  const [a, m, d] = String(ymd).split('-').map(Number);
  const ultimo = new Date(a, m - 1 + k + 1, 0).getDate();
  const dt = new Date(a, m - 1 + k, Math.min(d, ultimo));
  return (
    dt.getFullYear() +
    '-' +
    String(dt.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(dt.getDate()).padStart(2, '0')
  );
}

/** "TV (3/10)" → { base: 'TV', n: 3, m: 10 } (ou null). */
function lerSufixoParcela(descricao) {
  const m = String(descricao || '').match(/^(.*?)\s*\((\d+)\/(\d+)\)\s*$/);
  return m ? { base: m[1], n: +m[2], m: +m[3] } : null;
}

/**
 * Plano para renumerar a série do lançamento `id`. Puro: não grava.
 * → { erro } ou { serie, remover: [t], renomear: [{ t, descricao }], criar: [t] }
 */
function renumerarSerieParcelas(lista, id, novaParcela, novoTotal, opcoes) {
  const o = opcoes || {};
  const alvo = (lista || []).find((t) => t.id === id);
  const n = parseInt(novaParcela, 10);
  const total = parseInt(novoTotal, 10);
  if (!alvo || alvo.categoria !== 'cartao_credito' || alvo.cartaoFixoMensal) {
    return { erro: 'nao_parcelado' };
  }
  if (
    !Number.isInteger(n) ||
    !Number.isInteger(total) ||
    total < 2 ||
    total > 48 ||
    n < 1 ||
    n > total
  ) {
    return { erro: 'numero_invalido' };
  }
  const suf = lerSufixoParcela(alvo.descricao);
  const base = suf ? suf.base : String(alvo.descricao || '').trim();
  const serie = alvo.groupId
    ? lista
        .filter(
          (t) =>
            t.groupId === alvo.groupId && t.categoria === 'cartao_credito' && !t.cartaoFixoMensal
        )
        .sort((a, b) =>
          String(a.dataVencimento || '').localeCompare(String(b.dataVencimento || ''))
        )
    : [alvo];
  const i = serie.indexOf(alvo);
  const remover = [];
  const renomear = [];
  let ultimoNum = null;
  let ultimo = null;
  serie.forEach((t, j) => {
    const num = n + (j - i);
    if (num < 1 || num > total) {
      remover.push(t);
      return;
    }
    const descricao = base + ' (' + num + '/' + total + ')';
    if (descricao !== t.descricao) renomear.push({ t, descricao });
    ultimoNum = num;
    ultimo = t;
  });
  const pagas = remover.filter((t) => t.pago);
  if (pagas.length) return { erro: 'parcela_paga', pagas };
  const criar = [];
  const agora = o.agora instanceof Date ? o.agora : new Date();
  const idBase = o.idBase != null ? String(o.idBase) : String(agora.getTime());
  if (ultimo && ultimoNum < total) {
    for (let k = ultimoNum + 1; k <= total; k++) {
      const venc = ultimo.dataVencimento
        ? _parcSomarMeses(ultimo.dataVencimento, k - ultimoNum)
        : null;
      const comp = venc ? competenciaDaData(venc) : null;
      criar.push({
        id: idBase + 'p' + k,
        groupId: ultimo.groupId || alvo.id,
        descricao: base + ' (' + k + '/' + total + ')',
        valor: Number(ultimo.valor),
        categoria: 'cartao_credito',
        cartaoId: ultimo.cartaoId,
        cartaoFixoMensal: undefined,
        banco: undefined,
        contaId: undefined,
        categoriaDespesa: ultimo.categoriaDespesa || undefined,
        obs: ultimo.obs || '',
        mes: comp ? comp.mes : ultimo.mes,
        ano: comp ? comp.ano : ultimo.ano,
        data: agora.toISOString(),
        dataVencimento: venc,
        pago: false,
      });
    }
  }
  return { serie, remover, renomear, criar };
}

function _parcMesCurto(ymd) {
  if (!ymd) return '';
  const [a, m] = String(ymd).split('-').map(Number);
  return String(FATURA_MESES[m - 1] || '').slice(0, 3) + '/' + String(a).slice(2);
}

/** Na edição: mostra "Esta é a parcela [N] de [M]" se o lançamento é parcela. */
function prepararCorrigirParcelas(trans) {
  const box = document.getElementById('grupoCorrigirParcelas');
  if (!box) return;
  const suf = trans ? lerSufixoParcela(trans.descricao) : null;
  const ok = trans && trans.categoria === 'cartao_credito' && !trans.cartaoFixoMensal && suf;
  box.style.display = ok ? '' : 'none';
  const previa = document.getElementById('cpPrevia');
  if (previa) {
    previa.style.display = 'none';
    previa.innerHTML = '';
  }
  _cpVerBotao(true);
  if (!ok) return;
  document.getElementById('cpParcela').value = suf.n;
  document.getElementById('cpTotal').value = suf.m;
}

var corrigirParcelasPlano = null;

/** Mostra o que vai mudar antes de mudar (prevenção de erro). */
function corrigirParcelasPrevia() {
  const id = document.getElementById('editTransacaoId').value;
  const n = document.getElementById('cpParcela').value;
  const total = document.getElementById('cpTotal').value;
  const previa = document.getElementById('cpPrevia');
  const plano = renumerarSerieParcelas(transacoes, id, n, total);
  corrigirParcelasPlano = null;
  previa.style.display = 'block';
  if (plano.erro === 'numero_invalido') {
    previa.innerHTML =
      '<p class="cp-erro">Confira os números: a parcela vai de 1 até o total, e o total de 2 a 48.</p>';
    return;
  }
  if (plano.erro === 'parcela_paga') {
    previa.innerHTML =
      '<p class="cp-erro">A correção apagaria parcela(s) já paga(s) (' +
      plano.pagas
        .map((t) => _extEscParc(t.descricao) + ' · ' + _parcMesCurto(t.dataVencimento))
        .join(', ') +
      '). Desfaça o pagamento delas antes.</p>';
    return;
  }
  if (plano.erro) {
    previa.innerHTML = '<p class="cp-erro">Este lançamento não é uma parcela de cartão.</p>';
    return;
  }
  if (!plano.remover.length && !plano.renomear.length && !plano.criar.length) {
    previa.innerHTML = '<p>A série já está assim. Nada a mudar.</p>';
    return;
  }
  corrigirParcelasPlano = { id, plano };
  // A prévia traz o próprio "Corrigir a série": esconde o que a abriu.
  _cpVerBotao(false);
  const linhas = [];
  if (plano.renomear.length) {
    linhas.push(
      '<li><strong>Renomear ' +
        plano.renomear.length +
        '</strong>: ' +
        _extEscParc(plano.renomear[0].t.descricao) +
        ' → ' +
        _extEscParc(plano.renomear[0].descricao) +
        (plano.renomear.length > 1 ? ' e as seguintes' : '') +
        '</li>'
    );
  }
  if (plano.remover.length) {
    linhas.push(
      '<li><strong>Apagar ' +
        plano.remover.length +
        '</strong> que sobra' +
        (plano.remover.length > 1 ? 'm' : '') +
        ': ' +
        plano.remover.map((t) => _parcMesCurto(t.dataVencimento)).join(', ') +
        '</li>'
    );
  }
  if (plano.criar.length) {
    linhas.push(
      '<li><strong>Criar ' +
        plano.criar.length +
        '</strong> que falta' +
        (plano.criar.length > 1 ? 'm' : '') +
        ': ' +
        plano.criar.map((t) => _parcMesCurto(t.dataVencimento)).join(', ') +
        '</li>'
    );
  }
  previa.innerHTML =
    '<ul>' +
    linhas.join('') +
    '</ul><p class="cp-nota">Vencimentos e valores ficam como estão.</p>' +
    '<div class="cp-botoes"><button type="button" class="btn-secundario" onclick="prepararCorrigirParcelas(transacoes.find(function (t) { return t.id === document.getElementById(\'editTransacaoId\').value; }))">Voltar</button>' +
    '<button type="button" class="btn-acao" onclick="corrigirParcelasAplicar()"><i class="ph-bold ph-check"></i> Corrigir a série</button></div>';
}

function _cpVerBotao(mostrar) {
  const b = document.querySelector('#grupoCorrigirParcelas .cp-ver');
  if (b) b.style.display = mostrar ? '' : 'none';
}

function _extEscParc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function corrigirParcelasAplicar() {
  if (!corrigirParcelasPlano) return;
  const { plano } = corrigirParcelasPlano;
  const fora = new Set(plano.remover.map((t) => t.id));
  plano.renomear.forEach((r) => {
    r.t.descricao = r.descricao;
  });
  const restantes = transacoes.filter((t) => !fora.has(t.id));
  transacoes.length = 0;
  restantes.forEach((t) => transacoes.push(t));
  plano.criar.forEach((t) => transacoes.push(t));
  corrigirParcelasPlano = null;
  if (!salvarTransacoes({ flush: true })) return;
  cancelarEdicaoControle();
  if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
  if (typeof mostrarToast === 'function') {
    const partes = [];
    if (plano.renomear.length) partes.push(plano.renomear.length + ' renomeada(s)');
    if (plano.remover.length) partes.push(plano.remover.length + ' apagada(s)');
    if (plano.criar.length) partes.push(plano.criar.length + ' criada(s)');
    mostrarToast('Série corrigida: ' + partes.join(', ') + '.', 'sucesso', 5000);
  }
}

function executarInsercao() {
  const categoria = document.getElementById('categoriaTransacao').value;
  const dados = {
    descricao: (document.getElementById('descTransacao').value || '').trim(),
    valor: Number(parseBRL(document.getElementById('valorTransacao').value)),
    categoria: categoria,
    fixo: document.getElementById('transacaoFixa').checked,
    parcelas: parseInt(document.getElementById('qtdParcelas').value, 10) || 1,
    parcelaInicial: parseInt((document.getElementById('parcelaInicial') || {}).value, 10) || 1,
    dataVencimento: document.getElementById('dataVencimento').value,
    obs: (document.getElementById('obsTransacao').value || '').trim(),
    tipoCartao: document.getElementById('tipoCartaoSelecionado').value, // 'parcelado' | 'fixo'
    cartaoId: categoria === 'cartao_credito' ? document.getElementById('selectCartao').value : null,
    banco: controleCategoriaUsaBanco(categoria)
      ? (document.getElementById('bancoTransacao')?.value || '').trim()
      : null,
    mesBase: visaoMes,
    anoBase: visaoAno,
    regraDia: lerRegraDiaDoForm(),
  };

  // Revalidação no ponto de inserção: blinda contra entradas que
  // passaram pela validação anterior mas chegaram aqui inválidas
  // (ex.: parseBRL devolvendo 0 por máscara mal aplicada).
  const erro = validarLancamento(dados);
  if (erro === 'dados_invalidos') {
    return mostrarToast(
      'Preencha a descrição e o valor, e escolha o tipo: Entrada, Saída ou Cartão.',
      'erro'
    );
  }
  if (erro === 'cartao_invalido') return mostrarToast('Selecione um cartão válido.', 'erro');
  if (erro === 'banco_obrigatorio') {
    return mostrarToast('Informe o banco/instituição da operação.', 'erro');
  }

  // Fase 2: carimba a conta (cria se o nome for novo). Mantém `banco` string.
  dados.contaId =
    dados.banco && typeof obterOuCriarContaPorNome === 'function'
      ? (obterOuCriarContaPorNome(dados.banco) || {}).id
      : undefined;
  dados.categoriaDespesa = resolverCategoriaDespesaSelecionada(categoria);

  const novos = criarLancamentos(dados);
  transacoes.push(...novos);
  const mesesGerar = novos.length;
  const dataVencInput = dados.dataVencimento;

  if (!salvarTransacoes()) return;
  // Força sync imediato em vez de esperar o debounce de 2s — cobre
  // o caso do usuário lançar uma despesa e fechar o tab antes do
  // flush automático (que era o sintoma do "falso salvamento").
  try {
    if (window.AppliqueiCloudSync && typeof AppliqueiCloudSync.forceFlush === 'function') {
      AppliqueiCloudSync.forceFlush();
    }
  } catch (_) {}
  document.getElementById('descTransacao').value = '';
  if (typeof insightsSugestaoLimpar === 'function') insightsSugestaoLimpar();
  document.getElementById('valorTransacao').value = '';
  document.getElementById('transacaoFixa').checked = false;
  limparRegraDiaDoForm();
  // O próximo lançamento recomeça na fatura aberta — que é o caso comum.
  // Herdar "fechada" do lançamento anterior mandaria a compra seguinte para o
  // mês passado sem ninguém pedir.
  faturaSeletorExpandido = false;
  const elFatNovo = document.getElementById('faturaEscolhida');
  if (elFatNovo) elFatNovo.value = 'aberta';
  document.getElementById('qtdParcelas').value = 1;
  atualizarParcelaInicialUI();
  document.getElementById('dataVencimento').value = '';
  document.getElementById('categoriaTransacao').value = '';
  document.getElementById('obsTransacao').value = '';
  const bancoEl = document.getElementById('bancoTransacao');
  if (bancoEl) bancoEl.value = '';
  const grupoBanco = document.getElementById('grupoBancoReceita');
  if (grupoBanco) grupoBanco.style.display = 'none';
  const catDespEl = document.getElementById('categoriaDespesa');
  if (catDespEl) catDespEl.value = '';
  const catDespNovaEl = document.getElementById('categoriaDespesaNova');
  if (catDespNovaEl) catDespNovaEl.value = '';
  resetarEmojiCategoriaNova();
  const grupoCatDesp = document.getElementById('grupoCategoriaDespesa');
  if (grupoCatDesp) grupoCatDesp.style.display = 'none';
  selecionarTipoCartao('parcelado');
  if (typeof lancUiReiniciar === 'function') lancUiReiniciar();
  mostrarToast(
    mensagemLancamentoSalvo(categoria, dataVencInput, mesesGerar) +
      complementoLancamentoSalvo(novos, dados) +
      complementoLimiteCategoria(novos),
    'sucesso',
    6000
  );
  atualizarTelaControle();
  atualizarDatalistDescricoes();
  fecharPainelLancamento();
}

// Aporte externo (ver appliquei-utils.js). Fallback local para o caso de o
// módulo ser avaliado sozinho num sandbox de teste, sem utils carregado.
function cfEhAporteExterno(t) {
  if (typeof ehAporteExterno === 'function') return ehAporteExterno(t);
  return (
    !!t &&
    (t.categoria === 'investimento_fixo' || t.categoria === 'investimento_variavel') &&
    !!t.origemExterna
  );
}

// Resumo do mês por classificação contábil.
//
// `invFixo`/`invVar` são APORTES QUE SAÍRAM DO CAIXA — é o que a sobra do mês,
// a DRE e o relatório subtraem. O aporte externo ("dinheiro de fora do app")
// tem bucket próprio, `invExterno`: ele é investimento de verdade e soma no
// capital aplicado, mas nunca saiu de conta nenhuma, então descontá-lo aqui
// inventaria uma despesa que não existe. Foi o que acontecia com o aporte
// externo e com as parcelas da recorrência que ele agenda.
function calcularResumoMes(mesAlvo, anoAlvo) {
  let res = {
    receita: 0,
    resgate: 0,
    despFixa: 0,
    despVar: 0,
    cartao: 0,
    invFixo: 0,
    invVar: 0,
    invExterno: 0,
    sonho: 0,
  };
  transacoes.forEach((t) => {
    if (t.mes === mesAlvo && t.ano === anoAlvo) {
      if (t.categoria === 'receita' || t.categoria === 'dividendo') res.receita += t.valor;
      else if (t.categoria === 'resgate_investimento') res.resgate += t.valor;
      else if (t.categoria === 'despesa_fixa') res.despFixa += t.valor;
      else if (t.categoria === 'despesa_variavel') res.despVar += t.valor;
      else if (t.categoria === 'cartao_credito') res.cartao += t.valor;
      else if (cfEhAporteExterno(t)) res.invExterno += t.valor;
      else if (t.categoria === 'investimento_fixo') res.invFixo += t.valor;
      else if (t.categoria === 'investimento_variavel') res.invVar += t.valor;
      else if (t.categoria === 'sonho') res.sonho += t.valor;
    }
  });
  return res;
}

// Aporte líquido acumulado (aportes − resgates) de TUDO que é anterior ao mês
// dado — inclusive o aporte externo, que é capital aplicado ainda que não
// tenha saído do caixa. Serve de ponto de partida da linha
// "Investimento acumulado" da DRE:
// a tabela mostra uma janela de meses, e um acumulado que começasse do zero na
// borda esquerda esconderia todo o histórico anterior.
//
// A comparação é por competência (ano, mês) — a mesma chave canônica que o
// resto do Controle usa (INV-08). Estritamente ANTERIOR: o próprio mês entra
// pela soma da tabela.
function aporteLiquidoAcumuladoAte(mesAlvo, anoAlvo) {
  if (typeof transacoes === 'undefined') return 0;
  let total = 0;
  for (const t of transacoes) {
    if (t.ano > anoAlvo || (t.ano === anoAlvo && t.mes >= mesAlvo)) continue;
    if (t.categoria === 'investimento_fixo' || t.categoria === 'investimento_variavel')
      total += t.valor || 0;
    else if (t.categoria === 'resgate_investimento') total -= t.valor || 0;
  }
  return total;
}

// === Composição do mês: agrupamento do gráfico de barras ===
// 'contabil' = barras por classificação contábil (Receita, Cartão, Fixa...).
// 'despesa'  = despesas (fixa + variável + cartão) quebradas por categoria
//              de despesa (Alimentação, Transporte...), mantendo Receita/Sobra.
// "Para onde foi" mostra as categorias de gasto; o destino do dinheiro
// (fixas, variáveis, sobra) já está no cartão do topo.
var agrupamentoComposicao = 'despesa';

// Paleta cíclica para as barras de categoria de despesa.
// Doze tons que se distinguem lado a lado: a cor é fixa por categoria
// (corCategoriaDespesa) e as criadas caem do 10º em diante — antes o fim da
// lista repetia vermelho, laranja e âmbar quase iguais aos três primeiros.
var PALETA_CATEGORIA_DESPESA = [
  '#e11d48',
  '#f97316',
  '#f59e0b',
  '#7c3aed',
  '#2563eb',
  '#0891b2',
  '#db2777',
  '#65a30d',
  '#0d9488',
  '#a16207',
  '#4f46e5',
  '#c026d3',
];

function setAgrupamentoComposicao(tipo) {
  agrupamentoComposicao = tipo === 'despesa' ? 'despesa' : 'contabil';
  const sel = document.getElementById('agrupamentoComposicao');
  if (sel && sel.value !== agrupamentoComposicao) sel.value = agrupamentoComposicao;
  if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
}

// Soma as despesas do mês agrupadas pela categoria de despesa (campo
// categoriaDespesa). Lançamentos sem categoria caem em '__sem_categoria__'.
/**
 * Gastos por categoria do mês contra a média dos 3 meses anteriores (só os
 * meses que tiveram gasto entram na média). Pura: devolve as linhas ordenadas
 * da maior para a menor. `alerta` marca o que passou 1,5× a média e mais de
 * R$ 100 acima dela — o mesmo tipo de desvio que o "O que notamos" aponta.
 */
function gastosPorCategoriaComMedia(mes, ano) {
  const atual = calcularDespesasPorCategoria(mes, ano);
  const somas = {};
  let mesesComGasto = 0;
  for (let k = 1; k <= 3; k++) {
    const d = new Date(ano, mes - k, 1);
    const m = calcularDespesasPorCategoria(d.getMonth(), d.getFullYear());
    const chaves = Object.keys(m);
    if (!chaves.length) continue;
    mesesComGasto++;
    chaves.forEach((c) => {
      somas[c] = (somas[c] || 0) + m[c];
    });
  }
  const chaves = new Set(Object.keys(atual).concat(Object.keys(somas)));
  const linhas = [];
  chaves.forEach((c) => {
    const valor = Number(atual[c]) || 0;
    const media = mesesComGasto ? (Number(somas[c]) || 0) / mesesComGasto : null;
    if (valor <= 0.005 && !(media > 0.005)) return;
    const limite = c === '__sem_categoria__' ? 0 : obterLimiteCategoria(c);
    const sit = situacaoLimiteCategoria(valor, limite);
    const ritmo = limite ? ritmoLimiteCategoria(c, mes, ano) : null;
    const estado = limite ? estadoLimiteCategoria(c, mes, ano, valor, limite) : null;
    linhas.push({
      slug: c,
      rotulo: c === '__sem_categoria__' ? 'Sem categoria' : rotuloCategoriaDespesa(c),
      valor,
      media,
      limite,
      limiteEstado: estado,
      limitePct: sit ? sit.pct : null,
      ritmo,
      alerta:
        estado === 'passou' ||
        (media != null && media > 0 && valor > media * 1.5 && valor - media > 100),
    });
  });
  linhas.sort((a, b) => b.valor - a.valor);
  return linhas;
}

var ctrlCatTodas = false;

function ctrlCatAlternarTodas() {
  ctrlCatTodas = !ctrlCatTodas;
  if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
}

function renderGastosPorCategoria(mes, ano) {
  const plano = document.getElementById('ctrlPlano');
  if (plano) plano.innerHTML = htmlPlanoDoMes(planoDoMes(mes, ano), { aberta: true });
  const el = document.getElementById('ctrlCategorias');
  if (!el) return;
  el.innerHTML = htmlListaCategorias(mes, ano, { todas: ctrlCatTodas });
  const tot = document.getElementById('ctrlCatTotal');
  if (tot) {
    const g = calcularDespesasPorCategoria(mes, ano);
    tot.textContent = formatarMoeda(Object.keys(g).reduce((a, k) => a + (Number(g[k]) || 0), 0));
  }
}

/** "de R$ 280 · 85%" / "passou R$ 40" — a linha de baixo do valor. */
function ctrlCatLimiteTexto(l) {
  if (!l || !l.limite) return '';
  if (l.limiteEstado === 'passou') return 'passou ' + formatarMoeda(l.valor - l.limite);
  const ritmo = textoRitmoLimite(l.ritmo);
  return 'de ' + formatarMoeda(l.limite) + ' · ' + (ritmo || l.limitePct + '%');
}

/**
 * Projeção no web: o acumulado de cada mês em barras. Clicar numa barra mostra
 * logo abaixo o resumo daquele mês (o que entra, o que sai, a sobra do mês e a
 * acumulada), como o cartão do celular. A tabela mês a mês saiu da tela.
 */
var ctrlDre = { dados: null, sel: null };

function renderDreBarras(d) {
  const el = document.getElementById('ctrlDreBarras');
  if (!el || !d || !Array.isArray(d.meses) || !d.meses.length) return;
  // Mudou o horizonte ou o mês em visão: volta a mostrar o mês atual.
  if (!ctrlDre.dados || ctrlDre.dados.rotulos.join() !== d.rotulos.join()) ctrlDre.sel = null;
  ctrlDre.dados = d;
  if (typeof projPreparar !== 'function') return;
  // Projeção do caixa (appliquei-projecao-caixa.js): o resumo e a linha à
  // esquerda, alertas e "o que muda" à direita, e o mês a mês embaixo.
  const p = projPreparar(Object.assign({}, d, { web: true }));
  const sel =
    ctrlDre.sel != null && ctrlDre.sel < d.meses.length
      ? ctrlDre.sel
      : d.indiceAtual >= 0 && d.indiceAtual < d.meses.length
        ? d.indiceAtual
        : 0;
  const faixa = d.meses
    .map((m, i) => {
      const v = Number(m.saldoAcumulado) || 0;
      const comp = projComprometido(m);
      return (
        '<button type="button" class="pj-faixa-mes' +
        (i === sel ? ' sel' : '') +
        (v < 0 ? ' neg' : '') +
        (i === p.idxHoje ? ' hoje' : '') +
        '" aria-pressed="' +
        (i === sel) +
        '" onclick="ctrlDreSelecionar(' +
        i +
        ')"><small>' +
        d.rotulos[i] +
        '</small><b class="valor-mascarado">' +
        _projFmtCurto(v).replace('R$ ', '') +
        '</b><span class="pj-comp" title="' +
        Math.min(comp, 100) +
        '% do que entra já tem destino"><i style="width:' +
        Math.min(100, comp) +
        '%"></i></span></button>'
      );
    })
    .join('');
  el.innerHTML =
    '<div class="pj-web">' +
    '<div class="pj-web-esq">' +
    projHtmlTopo(p) +
    projHtmlEntraSai(p) +
    '</div><div class="pj-web-dir">' +
    '<button type="button" class="pj-btn1 pj-simular" onclick="projSimAbrir()"><i class="ph ph-plus" aria-hidden="true"></i> E se…? Simular uma compra ou entrada</button>' +
    projHtmlAlertas(p) +
    projHtmlOQueMuda(p) +
    '</div></div>' +
    '<section class="pj-card pj-faixa-card" aria-label="Mês a mês"><div class="pj-card-cab"><b>Mês a mês</b><small>clique num mês para ver as linhas</small></div>' +
    '<div class="pj-faixa" style="grid-template-columns: repeat(' +
    Math.min(d.meses.length, 12) +
    ', minmax(0, 1fr))">' +
    faixa +
    '</div><div id="pjMesDetalhe" class="pj-mes-web"><div class="pj-mes-tit">' +
    d.rotulos[sel] +
    (sel === d.indiceAtual ? ' <span>mês em foco</span>' : '') +
    '</div>' +
    projHtmlMes(p, sel) +
    '</div></section>';
}

/** O resumo de um mês da projeção, com os números que a tabela trazia. */
/** O mês clicado nas barras, com as linhas do demonstrativo — as mesmas do
 *  mês aberto no celular (_mobDreDetalheMes). */
function ctrlDreDetalheHtml(d, i) {
  const m = d.meses[i] || {};
  const n = (v) => Number(v) || 0;
  const saida = (v) => (n(v) > 0.005 ? '-' + formatarMoeda(n(v)) : formatarMoeda(0));
  const lin = (rot, valor, cls, extra) =>
    '<div class="ctrl-dre-det-l' +
    (extra || '') +
    '"><span>' +
    rot +
    '</span><b class="valor-mascarado ' +
    (cls || '') +
    '">' +
    valor +
    '</b></div>';
  const carregado = n(m.saldoCarregado);
  const resultado = n(m.saldoAcumulado);
  const lapis =
    i === d.indiceAtual
      ? ' <button type="button" class="ctrl-dre-lapis" aria-label="Ajustar saldo do mês anterior" onclick="editarSaldoMesAnterior(' +
        m.mes +
        ',' +
        m.ano +
        ')"><i class="ph ph-pencil-simple"></i></button>'
      : '';
  const esquerda =
    lin('Receita total', formatarMoeda(n(m.receita)), 'pos') +
    lin('Resgates (venda de ativos)', formatarMoeda(n(m.resgate)), 'pos') +
    lin('Investimento (renda fixa)', saida(m.invFixo), 'info') +
    lin('Investimento (renda variável)', saida(m.invVar), 'info') +
    (n(m.invExterno) > 0.005
      ? lin('Aporte externo (fora do caixa)', formatarMoeda(n(m.invExterno)), '')
      : '') +
    lin('Sonhos (separado p/ metas)', saida(m.sonho), 'roxo') +
    lin('Despesas consumidas', saida(m.despesas), 'neg');
  const direita =
    lin(
      '<span class="ctrl-dre-herd">↳ Saldo do mês anterior</span>' + lapis,
      Math.abs(carregado) > 0.005 ? formatarMoeda(carregado) : '—',
      carregado < 0 ? 'neg' : 'roxo'
    ) + lin('Resultado do mês', formatarMoeda(resultado), resultado < 0 ? 'neg' : 'pos', ' forte');
  return (
    '<div class="ctrl-dre-det"><div class="ctrl-dre-det-tit">' +
    d.rotulos[i] +
    (i === d.indiceAtual ? ' <span>mês em foco</span>' : '') +
    '</div><div class="ctrl-dre-det-grade"><div>' +
    esquerda +
    '</div><div>' +
    direita +
    '</div></div></div>'
  );
}

function ctrlDreSelecionar(i) {
  if (!ctrlDre.dados) return;
  ctrlDre.sel = i;
  renderDreBarras(ctrlDre.dados);
}

/** Quanto das saídas do mês ainda não foi pago (despesas, fatura, aportes, sonhos). */
function saidasAPagarDoMes(mes, ano) {
  const SAIDAS = [
    'despesa_fixa',
    'despesa_variavel',
    'cartao_credito',
    'investimento_fixo',
    'investimento_variavel',
    'sonho',
  ];
  return (typeof transacoes !== 'undefined' ? transacoes : []).reduce((soma, t) => {
    if (t.mes !== mes || t.ano !== ano || t.pago || SAIDAS.indexOf(t.categoria) === -1) return soma;
    return soma + (Number(t.valor) || 0);
  }, 0);
}

/**
 * As linhas de contexto do card da sobra: "Entrou X · vai sair Y (Z já pago,
 * W a pagar)" e a sobra acumulada com o que sobrou dos meses anteriores (com
 * o Ajustar que antes morava na faixa roxa).
 */
function pintarResumoDaSobra(r) {
  const fmt = formatarMoeda;
  const el = document.getElementById('ctlSaidasResumo');
  if (el) {
    const aPagar = Math.min(r.saidas, saidasAPagarDoMes(r.mes, r.ano));
    const pago = Math.max(0, r.saidas - aPagar);
    // Três números com rótulo, no lugar de uma frase com parênteses: "já
    // pago" e "falta pagar" são o que a pessoa procura ao abrir a tela.
    const num = (rot, v) =>
      '<span><small>' + rot + '</small><b class="valor-mascarado">' + fmt(v) + '</b></span>';
    el.classList.add('ctl-saidas-grade');
    el.innerHTML =
      num('Entrou', r.entrou) +
      (r.saidas > 0.005
        ? num('Já pago', pago) + num('Falta pagar', aPagar)
        : '<span><small>Saídas</small><b>nada lançado</b></span>');
  }
  const ac = document.getElementById('ctlAcumuladaLinha');
  if (ac) {
    const manual = !!(
      typeof obterMapaSaldoCarregado === 'function' &&
      (obterMapaSaldoCarregado()[chaveMes(r.mes, r.ano)] || {}).manual
    );
    if (Math.abs(r.carregado) < 0.005 && !manual) {
      ac.hidden = true;
      ac.innerHTML = '';
      return;
    }
    const ant = new Date(r.ano, r.mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
    ac.hidden = false;
    ac.innerHTML =
      '<span>Com o que sobrou até ' +
      ant +
      ' (<b class="valor-mascarado">' +
      fmt(r.carregado) +
      '</b>' +
      (manual ? ', ajustado' : '') +
      '), a sobra acumulada fica em <b class="valor-mascarado">' +
      fmt(r.acumulada) +
      '</b></span><button type="button" class="ctl-link" onclick="editarSaldoMesAnterior(' +
      r.mes +
      ',' +
      r.ano +
      ')">Ajustar</button>';
  }
}

/**
 * "Pagar" do painel Falta pagar. O botão chamava confirmarPagamento direto, mas
 * ela lê o valor e o dia de dois campos (input-pago-<id>) que só existem depois
 * de prepararPagamento — o clique estourava em silêncio e nada acontecia. Aqui
 * o botão vira, na própria linha, o valor e o dia para confirmar.
 */
function ctlFaltaPagarAbrir(id, btn) {
  const t = transacoes.find((x) => x.id === id);
  if (!t || !btn || !btn.parentNode) return;
  // confirmarPagamento acha os campos por id: se o extrato já tinha aberto a
  // baixa desta mesma conta, aquele formulário sai para não haver dois.
  Array.from(document.querySelectorAll('input'))
    .filter((el) => el.id === 'input-pago-' + id)
    .forEach((el) => {
      if (el.parentNode && el.parentNode.parentNode) el.parentNode.remove();
    });
  const hoje = hojeYmdLocal();
  const caixa = document.createElement('span');
  caixa.className = 'ctl-pagar-form';
  const valor = document.createElement('input');
  valor.type = 'text';
  valor.inputMode = 'decimal';
  valor.id = 'input-pago-' + id;
  valor.value = formatarBRLInput(t.valor);
  valor.setAttribute('aria-label', 'Valor pago');
  valor.addEventListener('input', () => aplicarMascaraBRL(valor));
  const dia = document.createElement('input');
  dia.type = 'date';
  dia.id = 'input-pago-dia-' + id;
  dia.value = hoje;
  dia.max = hoje;
  dia.setAttribute('aria-label', 'Dia em que foi pago');
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'ctl-pagar ctl-pagar-ok';
  ok.textContent = 'Confirmar';
  ok.addEventListener('click', () => confirmarPagamento(id));
  const nao = document.createElement('button');
  nao.type = 'button';
  nao.className = 'ctl-pagar ctl-pagar-x';
  nao.textContent = 'Cancelar';
  nao.addEventListener('click', () => atualizarTelaControle());
  caixa.append(valor, dia, ok, nao);
  const linha = btn.closest('.ctl-falta-lin');
  if (linha) linha.classList.add('pagando');
  btn.replaceWith(caixa);
  valor.focus();
  valor.select();
}

/** Leva até a lista do que falta pagar (botão do alerta de conta vencida). */
function ctlIrParaFaltaPagar() {
  const alvos = [
    document.querySelector('#controle .mp-card.atraso'),
    document.getElementById('ctlFaltaPagar'),
    document.getElementById('painelVencimentos'),
  ];
  if (typeof mobEhCelular === 'function' && mobEhCelular() && typeof mobSegControle === 'function')
    mobSegControle('resumo');
  const alvo = alvos.find((el) => el && el.offsetParent !== null);
  if (alvo) alvo.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/**
 * "Falta pagar" no web: as contas e faturas em aberto (os mesmos itens do
 * painel de vencimentos) e, embaixo, cada cartão com a fatura aberta, o
 * vencimento e o uso do limite.
 */
function renderFaltaPagar(itens, hojeStr) {
  const el = document.getElementById('ctlFaltaPagar');
  if (!el) return;
  const esc = (v) =>
    String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const lista = Array.isArray(itens) ? itens : [];
  let total = 0;
  const linhas = lista
    .map((it) => {
      const dia = String(it.dataVencimento || '').slice(8, 10);
      const atraso = hojeStr && it.dataVencimento < hojeStr;
      const dd = String(it.dataVencimento || '')
        .split('-')
        .reverse()
        .slice(0, 2)
        .join('/');
      if (it.tipo === 'cartao') {
        const g = it.grupo;
        total += Number(g.total) || 0;
        const c = typeof obterCartao === 'function' ? obterCartao(g.cartaoId) : null;
        const key = (g.cartaoId || 'sem') + '_' + g.dataVencimento;
        return (
          '<div class="ctl-falta-lin' +
          (atraso ? ' atraso' : '') +
          '"><span class="ctl-falta-dia">' +
          dia +
          '</span><span>Fatura ' +
          esc(c ? c.nome : 'do cartão') +
          '<small><b class="valor-mascarado">' +
          esc(formatarMoeda(g.total)) +
          '</b> · ' +
          (atraso ? 'venceu ' : 'vence ') +
          dd +
          '</small></span><button type="button" class="ctl-pagar" data-key="' +
          esc(key) +
          '" onclick="baixarGrupoCartao(this.dataset.key)">Pagar</button></div>'
        );
      }
      const t = it.conta;
      total += Number(t.valor) || 0;
      return (
        '<div class="ctl-falta-lin' +
        (atraso ? ' atraso' : '') +
        '"><span class="ctl-falta-dia">' +
        dia +
        '</span><span>' +
        esc(t.descricao || 'Conta') +
        '<small><b class="valor-mascarado">' +
        esc(formatarMoeda(t.valor)) +
        '</b>' +
        (atraso ? ' · venceu ' + dd : t.banco ? ' · ' + esc(t.banco) : '') +
        '</small></span><button type="button" class="ctl-pagar" data-id="' +
        esc(t.id) +
        '" onclick="ctlFaltaPagarAbrir(this.dataset.id, this)">Pagar</button></div>'
      );
    })
    .join('');

  // Cartões: a fatura aberta de cada um.
  let cartoesHtml = '';
  if (typeof faturasCartoesVisiveis === 'function' && typeof faturasDoCartao === 'function') {
    cartoesHtml = faturasCartoesVisiveis()
      .filter((c) => !c.arquivado && !cartaoEhFantasma(c))
      .map((c) => {
        const ciclos = faturasDoCartao(c.id, new Date());
        const aberta = ciclos.filter((f) => f.atual)[0] || ciclos[ciclos.length - 1];
        const valor = aberta ? aberta.total : 0;
        const limite = Number(c.limite) || 0;
        const pct = limite > 0 ? Math.min(100, (valor / limite) * 100) : null;
        const fmtDia = (ymd) =>
          ymd ? String(ymd).split('-').reverse().slice(0, 2).join('/') : '—';
        return (
          '<button type="button" class="ctl-cartao" data-cartao="' +
          esc(c.id) +
          '" onclick="abrirFaturas(this.dataset.cartao, \'atual\')"><span class="ctl-cartao-ic"><i class="ph ph-credit-card"></i></span><span>' +
          esc(c.nome || 'Cartão') +
          '<small>' +
          (aberta
            ? 'fecha ' + fmtDia(aberta.fechamento) + ' · vence ' + fmtDia(aberta.vencimento)
            : 'sem fatura aberta') +
          '</small>' +
          (pct != null
            ? '<span class="ctl-cartao-trilho"><span style="width:' +
              pct.toFixed(1) +
              '%"></span></span>'
            : '') +
          '</span><span class="ctl-num"><span class="valor-mascarado">' +
          esc(formatarMoeda(valor)) +
          '</span>' +
          (pct != null ? '<small>' + Math.round(pct) + '% do limite</small>' : '') +
          '</span></button>'
        );
      })
      .join('');
  }

  el.innerHTML =
    '<div class="ctl-topo"><h3>Falta pagar</h3><span class="ctl-saidas">' +
    (lista.length
      ? lista.length + ' · <b class="valor-mascarado">' + esc(formatarMoeda(total)) + '</b>'
      : '') +
    '</span></div>' +
    (linhas || '<p class="ctl-vazio">Nada a pagar neste mês.</p>') +
    (cartoesHtml
      ? '<div class="ctl-grupo"><span>Cartões</span><button type="button" class="ctl-link" onclick="abrirFaturas()">Faturas <i class="ph ph-arrow-right"></i></button></div>' +
        cartoesHtml
      : '<div class="ctl-grupo"><span>Cartões</span></div><p class="ctl-vazio">Nenhum cartão em uso.</p><button type="button" class="ctl-pagar ctl-cartao-novo" onclick="abrirModalConfig()"><i class="ph ph-plus"></i> Cadastrar cartão</button>');
  ctlPintarSemDados();
}

/**
 * O "Cartão principal" que o app cria sozinho no primeiro acesso (limite de
 * R$ 5.000, sem fechamento nem vencimento) e que a pessoa nunca usou. Ele
 * continua existindo — a aba Cartão e as Configurações contam com ele —, mas
 * não é anunciado como se fosse um cartão dela.
 */
function cartaoEhFantasma(c) {
  if (!c || c.id !== 'card_padrao') return false;
  if (c.diaFechamento || c.diaVencimento || c.contaPagadoraId) return false;
  return !(typeof transacoes !== 'undefined' ? transacoes : []).some((t) => t.cartaoId === c.id);
}

/**
 * Conta sem nenhum lançamento, no computador: os blocos que só mostrariam
 * zeros (tipos, categorias, plano, projeção de 12 meses) saem e entra um
 * cartão único com por onde começar. No celular o Início já faz esse papel.
 */
function ctlPintarSemDados() {
  const secao = document.getElementById('controle');
  if (!secao) return;
  const vazio = !(typeof transacoes !== 'undefined' && transacoes.length);
  secao.classList.toggle('ctl-sem-dados', vazio);
}

/** Atalhos do cartão "Comece por aqui". */
function ctlComecarPor(tipo) {
  if (tipo === 'cartao') return abrirModalConfig();
  novoLancamentoControle();
  if (tipo === 'entrada') selecionarChipTipo('entrada');
  else if (typeof lancUiTipoGasto === 'function') lancUiTipoGasto('despesa_fixa');
}

/**
 * Os avisos do "O que notamos" dentro da Saúde do mês (web): título, valor,
 * a frase de contexto e as MESMAS ações do cartão (insightsUiAgir e
 * insightsUiDispensar). O cartão grande segue no DOM para o celular.
 */
function pintarAvisosNaSaude() {
  const el = document.getElementById('ctlSaudeAvisos');
  if (!el) return;
  const lista =
    typeof insightsUiUltimo !== 'undefined' &&
    insightsUiUltimo &&
    Array.isArray(insightsUiUltimo.insights)
      ? insightsUiUltimo.insights
      : [];
  if (!lista.length || typeof insightsUiApresentar !== 'function') {
    el.innerHTML = '';
    return;
  }
  const esc = (v) =>
    String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  el.innerHTML = lista
    .slice(0, 3)
    .map((ins) => {
      const a = insightsUiApresentar(ins) || {};
      return (
        '<div class="ctl-aviso"><i aria-hidden="true">!</i><span>' +
        esc(a.titulo || 'Aviso') +
        (a.frase ? '<small>' + a.frase + '</small>' : '') +
        '<span class="ctl-aviso-acoes">' +
        (a.acao
          ? '<button type="button" data-id="' +
            esc(ins.id) +
            '" onclick="insightsUiAgir(this.dataset.id)">' +
            esc(a.acao.rotulo) +
            '</button>'
          : '') +
        '<button type="button" class="sec" data-id="' +
        esc(ins.id) +
        '" onclick="insightsUiDispensar(this.dataset.id)">Dispensar</button></span></span><b class="valor-mascarado">' +
        esc(a.valor || '') +
        '</b></div>'
      );
    })
    .join('');
}

function calcularDespesasPorCategoria(mesAlvo, anoAlvo) {
  const mapa = {};
  transacoes.forEach((t) => {
    if (t.mes === mesAlvo && t.ano === anoAlvo && categoriaDespesaUsada(t.categoria)) {
      const chave = t.categoriaDespesa || '__sem_categoria__';
      mapa[chave] = (mapa[chave] || 0) + t.valor;
    }
  });
  return mapa;
}

// ============================================================
// === Saldo carregado entre meses (carregamento automático) ==
// ============================================================
// O resultado de um mês é carregado AUTOMATICAMENTE para o mês seguinte
// (saldo acumulado / running balance), igual ao extrato de uma conta.
// O localStorage `futurorico_saldoCarregado` guarda apenas AJUSTES MANUAIS:
//   { "ano-mes": { valor, manual:true } }
// Quando há ajuste manual num mês, ele substitui o saldo de abertura daquele
// mês e o acúmulo recomeça a partir dali. Entradas no formato antigo (sem a
// flag `manual`) são ignoradas — migração silenciosa do opt-in anterior.
function chaveMes(mes, ano) {
  return `${ano}-${mes}`;
}
function obterMapaSaldoCarregado() {
  try {
    return JSON.parse(localStorage.getItem('futurorico_saldoCarregado') || '{}');
  } catch (e) {
    return {};
  }
}
function salvarMapaSaldoCarregado(m) {
  localStorage.setItem('futurorico_saldoCarregado', JSON.stringify(m));
}

// As cinco parcelas do mês, do jeito que os cards e a DRE as somam. Existe
// como função porque esses mesmos cinco números aparecem em três lugares — o
// card, a coluna de total da DRE e a série histórica da mini-linha do card —
// e um agrupamento diferente em qualquer um deles faria a linha terminar num
// ponto que não é o número impresso logo acima dela.
//
// `invExterno` fica de fora dos aportes de propósito: é dinheiro que nunca
// passou pelo caixa (aporte feito direto na corretora), então não desconta do
// saldo do mês. Mesma regra de calcularResultadoMes.
function totaisDoResumo(r) {
  r = r || {};
  const n = (v) => Number(v) || 0;
  return {
    receita: n(r.receita) + n(r.resgate),
    despesas: n(r.despFixa) + n(r.despVar),
    cartao: n(r.cartao),
    investimentos: n(r.invFixo) + n(r.invVar),
    sonhos: n(r.sonho),
  };
}

// Resultado bruto do mês (receitas - despesas - cartão - aportes - sonhos).
//
// O sonho tem parcela própria na subtração e não se esconde dentro de
// `totDesp`. O resultado é o mesmo — o dinheiro sai do caixa de qualquer
// forma —, mas quem ler esta função não vai concluir que guardar para uma meta
// é despesa de consumo, que foi como o número acabou parar no relatório.
function calcularResultadoMes(mes, ano) {
  const t = totaisDoResumo(calcularResumoMes(mes, ano));
  return t.receita - t.despesas - t.cartao - t.investimentos - t.sonhos;
}

// ============================================================
// --- Contexto dos cards: destino do mês, variação e série ---
// ============================================================

// A ordem é a da barra e a dos cards embaixo dela: os cards fazem as vezes de
// legenda, então as duas listas têm de contar a mesma história na mesma ordem.
var CTRL_DESTINOS = [
  { chave: 'despesas', rotulo: 'Despesas' },
  { chave: 'cartao', rotulo: 'Cartão' },
  { chave: 'investimentos', rotulo: 'Investimentos' },
  { chave: 'sonhos', rotulo: 'Sonhos' },
];

// Para onde foi o dinheiro do mês.
//
// A base é tudo o que ENTROU — receita, resgates e o saldo que veio do mês
// anterior —, porque é dela que as quatro saídas são descontadas para chegar
// ao saldo livre. Usar só a receita faria as fatias somarem mais de 100%
// sempre que a pessoa gastasse o que sobrou do mês passado.
//
// Quando as saídas passam da entrada, a régua deixa de ser a entrada e passa a
// ser o próprio gasto: é a única forma de as fatias caberem na barra. Nesse
// caso não existe fatia "livre" — existe excedente, e quem chama mostra isso.
function calcularDestinoDoMes(e) {
  e = e || {};
  const n = (v) => Number(v) || 0;
  const base = n(e.receita) + n(e.resgate) + n(e.carregado);
  // Parcela negativa (estorno maior que o lançamento) não vira fatia reversa:
  // uma barra que anda para trás não se lê.
  const saidas = CTRL_DESTINOS.map((d) => ({
    chave: d.chave,
    rotulo: d.rotulo,
    valor: Math.max(0, n(e[d.chave])),
  }));
  const gasto = saidas.reduce((s, x) => s + x.valor, 0);
  const livre = base - gasto;
  const estourou = livre < 0;
  const regua = estourou ? gasto : base;
  const pct = (v) => (regua > 0 ? (v / regua) * 100 : 0);
  const fatias = saidas.map((x) => ({ ...x, pct: pct(x.valor) }));
  if (!estourou) fatias.push({ chave: 'livre', rotulo: 'Livre', valor: livre, pct: pct(livre) });
  return {
    base,
    gasto,
    livre,
    estourou,
    excedente: estourou ? -livre : 0,
    // Sem entrada e sem saída não há barra a desenhar — e uma barra vazia com
    // "0%" em tudo se lê como defeito, não como mês sem lançamento.
    temDados: base > 0 || gasto > 0,
    fatias,
  };
}

// Variação de um mês para o outro, em %. `null` quando não há base de
// comparação: subir "de R$ 0 para R$ 500" não é +∞%, é o primeiro mês.
function variacaoMensal(atual, anterior) {
  const a = Number(anterior) || 0;
  if (a === 0) return null;
  return (((Number(atual) || 0) - a) / Math.abs(a)) * 100;
}

// Os últimos `qtd` meses até (mes,ano) inclusive, já agrupados nas cinco
// parcelas. Alimenta a mini-linha de cada card.
function serieTotaisMeses(mes, ano, qtd) {
  const n = Math.max(1, Number(qtd) || 6);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(ano, mes - i, 1);
    out.push(totaisDoResumo(calcularResumoMes(d.getMonth(), d.getFullYear())));
  }
  return out;
}

// Competência (ano*12+mes) do primeiro lançamento — base do acúmulo.
function obterPrimeiroMesComLancamento() {
  if (typeof transacoes === 'undefined') return null;
  let min = null;
  transacoes.forEach((t) => {
    if (typeof t.mes !== 'number' || typeof t.ano !== 'number') return;
    const v = t.ano * 12 + t.mes;
    if (min === null || v < min) min = v;
  });
  return min;
}

// Resultado acumulado (fechamento) até (mes,ano) inclusive: soma os resultados
// brutos desde o 1º lançamento, reiniciando a base quando há ajuste manual.
function resultadoAcumuladoAteMes(mes, ano) {
  const alvo = ano * 12 + mes;
  const mapa = obterMapaSaldoCarregado();
  const primeiro = obterPrimeiroMesComLancamento();
  if (primeiro === null) {
    const ov = mapa[chaveMes(mes, ano)];
    const base = ov && ov.manual ? Number(ov.valor) || 0 : 0;
    return base + calcularResultadoMes(mes, ano);
  }
  let acc = 0;
  const inicio = Math.min(primeiro, alvo);
  for (let v = inicio; v <= alvo; v++) {
    const a = Math.floor(v / 12);
    const m = v % 12;
    const ov = mapa[`${a}-${m}`];
    if (ov && ov.manual) acc = (Number(ov.valor) || 0) + calcularResultadoMes(m, a);
    else acc = acc + calcularResultadoMes(m, a);
  }
  return acc;
}

// ============================================================
// === KPI "Saldo em conta" — o dinheiro que existe de verdade ===
// ============================================================
// O card vizinho, "Saldo livre", responde sobre o MÊS: quanto do que entrou
// ainda não tem destino. Este responde sobre o DINHEIRO: quanto há nas contas.
// São perguntas diferentes, e por isso dois cards — juntos num só, a pessoa
// lia o saldo do mês como se fosse o extrato do banco.
//
// A referência muda com o mês na tela, senão os dois cards ficariam falando
// de tempos diferentes sem avisar:
//   · mês corrente → AGORA (o mesmo número de Meu patrimônio);
//   · mês passado  → o fim daquele mês;
//   · mês futuro   → o projetado para o fim dele.
//
// Quem faz a conta é saldoCaixaPorConta (contas.js), que já reúne a foto de
// hoje e o que está agendado — e é a mesma função que decide se uma compra
// agendada cabe no saldo. Duplicar a regra aqui seria criar um segundo saldo.
function referenciaSaldoEmConta(mes, ano) {
  const agora = Date.now();
  const hoje = new Date();
  if (mes === hoje.getMonth() && ano === hoje.getFullYear()) return agora;
  return new Date(ano, mes + 1, 0, 23, 59, 59, 999).getTime();
}

function calcularSaldoEmContaDoMes(mes, ano) {
  if (typeof saldoCaixaPorConta !== 'function') return null;
  const saldos = saldoCaixaPorConta(referenciaSaldoEmConta(mes, ano)) || {};
  return Object.keys(saldos).reduce((s, k) => s + (Number(saldos[k]) || 0), 0);
}

function atualizarKpiSaldoEmConta(mes, ano) {
  const el = document.getElementById('kpiSaldoConta');
  const sub = document.getElementById('kpiSaldoContaSub');
  if (!el) return;

  const total = calcularSaldoEmContaDoMes(mes, ano);
  if (total == null) {
    // Sem o módulo de contas não há saldo a mostrar. Zerar seria pior que
    // calar: um R$ 0,00 lê como "você não tem dinheiro".
    el.innerText = '—';
    el.style.color = 'var(--cor-texto-mutado)';
    if (sub) sub.innerText = 'indisponível agora';
    return;
  }

  el.innerText = formatarMoeda(total);
  el.style.color = total < 0 ? 'var(--cor-erro)' : 'var(--cor-txt-info)';

  if (!sub) return;
  const hoje = new Date();
  const ehCorrente = mes === hoje.getMonth() && ano === hoje.getFullYear();
  const fimMes = new Date(ano, mes + 1, 0).getTime();
  const rotuloMes = new Date(ano, mes, 1)
    .toLocaleDateString('pt-BR', { month: 'long' })
    .replace('.', '');
  if (ehCorrente) sub.innerText = 'o que existe hoje, somando as suas contas';
  else if (fimMes < Date.now()) sub.innerText = `no fim de ${rotuloMes}, somando as suas contas`;
  else sub.innerText = `projetado para o fim de ${rotuloMes}, com o que está agendado`;

  atualizarTendenciaSaldoEmConta(mes, ano);
}

// A linha dos últimos 6 meses do saldo em conta, dentro do próprio card.
// O número sozinho diz quanto existe; a linha diz se o caixa está subindo ou
// escorrendo — que é a pergunta seguinte e a que ninguém respondia.
function atualizarTendenciaSaldoEmConta(mes, ano) {
  const linha = document.getElementById('kpiSaldoContaLinha');
  const delta = document.getElementById('kpiSaldoContaDelta');
  if (!linha && !delta) return;

  const serie = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(ano, mes - i, 1);
    const v = calcularSaldoEmContaDoMes(d.getMonth(), d.getFullYear());
    if (v == null) {
      if (linha) linha.innerHTML = '';
      if (delta) delta.innerHTML = '';
      return;
    }
    serie.push(v);
  }

  if (linha) {
    // Uma linha reta em zero não é tendência, é a ausência dela.
    const temMovimento = serie.some((v, i) => i > 0 && v !== serie[0]);
    if (typeof rmSparklineSvg === 'function' && temMovimento) {
      linha.style.display = '';
      linha.innerHTML = rmSparklineSvg(serie, { width: 320, height: 40 });
    } else {
      linha.style.display = 'none';
      linha.innerHTML = '';
    }
  }

  if (delta) {
    const atual = serie[serie.length - 1];
    const anterior = serie[serie.length - 2];
    const dif = atual - anterior;
    const antD = new Date(ano, mes - 1, 1);
    if (Math.abs(dif) < 0.005) {
      delta.className = 'kpi-hero-delta igual';
      delta.innerHTML = 'sem mudança desde ' + ctrlMesCurto(antD.getMonth(), antD.getFullYear());
    } else {
      delta.className = 'kpi-hero-delta ' + (dif > 0 ? 'sobe' : 'desce');
      delta.innerHTML =
        (dif > 0 ? '↑' : '↓') +
        ' <strong>' +
        formatarMoeda(Math.abs(dif)) +
        '</strong> desde ' +
        ctrlMesCurto(antD.getMonth(), antD.getFullYear());
    }
  }
}

// ============================================================
// --- Painel de vencimentos: exibe/esconde ---
// ============================================================

var VENC_CHAVE_ABERTO = 'appliquei_venc_aberto';

// Recolhido por padrão. Seis contas a vencer ocupavam ~150px acima do extrato
// e da DRE, todo mês, mesmo depois de a pessoa já as ter visto. O cabeçalho
// continua dizendo quantas são e quanto somam — é o que se lê à distância.
function alternarPainelVencimentos() {
  const el = document.getElementById('painelVencimentos');
  if (!el) return;
  const aberto = el.getAttribute('data-aberto') === '1';
  el.setAttribute('data-aberto', aberto ? '0' : '1');
  const cab = el.querySelector('.venc-painel-cab');
  if (cab) cab.setAttribute('aria-expanded', aberto ? 'false' : 'true');
  try {
    localStorage.setItem(VENC_CHAVE_ABERTO, aberto ? '0' : '1');
  } catch (_) {}
}

// Abre o painel sem alternar. Serve a quem MANDA a pessoa olhar os
// vencimentos (o insight de aperto de caixa) — recolhido, o "confira os
// vencimentos" levaria a um cabeçalho fechado e a ação não entregaria nada.
function abrirPainelVencimentos() {
  const el = document.getElementById('painelVencimentos');
  if (!el || el.getAttribute('data-aberto') === '1') return;
  alternarPainelVencimentos();
}

// Decide se o painel nasce aberto. Pura para poder ser testada: é a regra que
// impede o recolhimento de esconder justamente o que não pode ser perdido.
function vencDeveAbrir(estado) {
  const e = estado || {};
  // Conta vencida ou vencendo hoje ganha da preferência: esconder aqui é o
  // único caso em que o recolhimento custa dinheiro (juros, multa).
  if (e.temAtraso || e.temHoje) return true;
  if (e.salvo === '1') return true;
  if (e.salvo === '0') return false;
  // Sem escolha salva: abre quando algo vence nos próximos 7 dias. Recolhido,
  // pagar começava por rolar até o cabeçalho e abri-lo (avaliação de cliques,
  // 11/2026); quem fechar o painel continua com ele fechado.
  if (e.temSemana) return true;
  return false;
}

// Até quando para trás uma conta não baixada continua avisando. O painel
// olhava só o mês na tela: a conta de setembro que ficou sem pagar avisava
// "vence hoje" e "vencida" enquanto setembro estava aberto, e no dia 1º de
// outubro sumia do painel e do alerta vermelho — exatamente quando os juros
// começam a pesar. Noventa dias cobre o atraso real sem transformar cadastro
// velho, nunca baixado, num alerta eterno que ninguém mais lê.
var VENC_ATRASO_MAX_DIAS = 90;

// O que entra no painel de vencimentos: as contas em aberto do mês na tela e,
// quando o mês na tela é o atual ou um futuro, as atrasadas de meses
// anteriores. Olhando um mês passado, o atraso daquele mês já aparece nele.
// Pura para poder ser testada; `hojeStr` e `mesVisaoStr` são YYYY-MM-DD/YYYY-MM.
function vencimentosDoPainel(lista, mesVisaoStr, hojeStr) {
  const mesHoje = hojeStr.slice(0, 7);
  const d = new Date(hojeStr + 'T12:00:00');
  d.setDate(d.getDate() - VENC_ATRASO_MAX_DIAS);
  const limite = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const trazAtrasadas = mesVisaoStr >= mesHoje;
  return (lista || []).filter((t) => {
    if (!t || !t.dataVencimento || t.pago) return false;
    // Receitas e resgates são entradas — não devem aparecer como "conta a vencer"
    if (t.categoria === 'receita' || t.categoria === 'resgate_investimento') return false;
    if (t.dataVencimento.startsWith(mesVisaoStr)) return true;
    return (
      trazAtrasadas &&
      t.dataVencimento < hojeStr &&
      t.dataVencimento < mesVisaoStr &&
      t.dataVencimento >= limite
    );
  });
}

function atualizarCabecalhoVencimentos(estado) {
  const el = document.getElementById('painelVencimentos');
  if (!el) return;
  const e = estado || {};
  let salvo = null;
  try {
    salvo = localStorage.getItem(VENC_CHAVE_ABERTO);
  } catch (_) {}
  const abrir = vencDeveAbrir({ ...e, salvo });
  el.setAttribute('data-aberto', abrir ? '1' : '0');
  const cab = el.querySelector('.venc-painel-cab');
  if (cab) cab.setAttribute('aria-expanded', abrir ? 'true' : 'false');

  const resumo = document.getElementById('vencResumo');
  if (!resumo) return;
  const qtd = Number(e.qtd) || 0;
  if (qtd === 0) {
    resumo.innerHTML = '';
    return;
  }
  const urgente = e.temAtraso ? 'vencida(s)' : e.temHoje ? 'vence hoje' : '';
  resumo.innerHTML =
    (urgente ? '<span class="venc-painel-urgente">⚠ ' + urgente + '</span> · ' : '') +
    qtd +
    ' a pagar · <strong>' +
    formatarMoeda(e.total) +
    '</strong>';
}

// Nome curto do mês, para os rótulos de comparação ("vs. ago").
/**
 * O mês por tipo — Receitas, Despesas, Cartão, Investimentos e Sonhos — em
 * lista vertical (antes eram cinco cartões para arrastar de lado). Cada linha:
 * o total, quanto pesa na receita, a variação contra o mês anterior e a
 * mini-linha dos últimos 6 meses. Tocar abre o extrato filtrado pelo tipo.
 * Os números são os de totaisDoResumo, os mesmos da Projeção.
 */
var CTL_TIPOS = [
  {
    k: 'receita',
    rot: 'Receitas',
    filtro: 'receita',
    icone: 'ph-arrow-down-left',
    cls: 'rec',
    sobeBom: true,
  },
  {
    k: 'despesas',
    rot: 'Despesas',
    filtro: 'despesa',
    icone: 'ph-arrow-up-right',
    cls: 'desp',
    sobeBom: false,
  },
  {
    k: 'cartao',
    rot: 'Cartão',
    filtro: 'cartao',
    icone: 'ph-credit-card',
    cls: 'cart',
    sobeBom: false,
  },
  {
    k: 'investimentos',
    rot: 'Investimentos',
    filtro: 'investimento',
    icone: 'ph-trend-up',
    cls: 'inv',
    sobeBom: true,
  },
  { k: 'sonhos', rot: 'Sonhos', filtro: 'sonho', icone: 'ph-star', cls: 'son', sobeBom: true },
];

function ctlTiposDados(mes, ano) {
  const serie = serieTotaisMeses(mes, ano, 6);
  const atual = serie[serie.length - 1];
  const anterior = serie.length > 1 ? serie[serie.length - 2] : null;
  const dAnt = new Date(ano, mes - 1, 1);
  const rotAnt = ctrlMesCurto(dAnt.getMonth(), dAnt.getFullYear());
  return CTL_TIPOS.map((t) => {
    const v = atual[t.k];
    const varia = anterior ? variacaoMensal(v, anterior[t.k]) : null;
    return {
      k: t.k,
      rot: t.rot,
      filtro: t.filtro,
      icone: t.icone,
      cls: t.cls,
      valor: v,
      fatia: t.k !== 'receita' && atual.receita > 0 ? (v / atual.receita) * 100 : null,
      variacao: varia,
      bom: varia == null || Math.abs(varia) <= 0.05 ? null : varia > 0 === t.sobeBom,
      rotAnterior: rotAnt,
      serie: serie.map((m) => m[t.k]),
    };
  });
}

function ctlTiposHtml(mes, ano) {
  const linhas = ctlTiposDados(mes, ano)
    .map((x) => {
      const sub = [];
      if (x.fatia != null && x.valor > 0.005) sub.push(ctrlPctBR(x.fatia) + ' da receita');
      if (!(x.valor > 0.005) && x.k !== 'receita') sub.push('nada neste mês');
      if (x.variacao != null && Math.abs(x.variacao) <= 0.05) sub.push('igual a ' + x.rotAnterior);
      else if (x.variacao != null)
        sub.push(
          '<span class="ctl-tp-var ' +
            (x.bom == null ? 'igual' : x.bom ? 'bom' : 'ruim') +
            '">' +
            (x.variacao > 0.05 ? '↑' : x.variacao < -0.05 ? '↓' : '·') +
            ' ' +
            ctrlPctBR(Math.abs(x.variacao)) +
            '</span> vs. ' +
            x.rotAnterior
        );
      const temMov = x.serie.some((v) => Math.abs(v) > 0.005);
      const spark =
        temMov && typeof rmSparklineSvg === 'function'
          ? rmSparklineSvg(x.serie, { width: 72, height: 24 })
          : '';
      return (
        '<button type="button" class="ctl-tp ' +
        x.cls +
        '" onclick="ctlIrParaTipo(\'' +
        x.filtro +
        '\')"><span class="ctl-tp-ic"><i class="ph ' +
        x.icone +
        '" aria-hidden="true"></i></span><span class="ctl-tp-txt"><b>' +
        x.rot +
        '</b><small>' +
        (sub.join(' · ') || '&nbsp;') +
        '</small></span><span class="ctl-tp-spark" aria-hidden="true">' +
        spark +
        '</span><span class="ctl-tp-v valor-mascarado">' +
        formatarMoeda(x.valor) +
        '</span></button>'
      );
    })
    .join('');
  return '<div class="ctl-tp-lista">' + linhas + '</div>';
}

/** Abre o extrato filtrado por um tipo (no celular, troca para a aba Extrato). */
function ctlIrParaTipo(tipo) {
  const celular = typeof mobEhCelular === 'function' && mobEhCelular();
  if (celular && typeof mobSegControle === 'function') mobSegControle('extrato');
  const aba = Array.from(document.querySelectorAll('.ext-tab')).find((b) =>
    (b.getAttribute('onclick') || '').includes("'" + tipo + "'")
  );
  if (aba) aba.click();
  else if (typeof filtrarExtrato === 'function') filtrarExtrato(null, tipo);
  const alvo = document.querySelector('.ctl-linha-extrato');
  if (!celular && alvo && typeof alvo.scrollIntoView === 'function') {
    try {
      alvo.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (_e) {}
  }
}

function ctrlMesCurto(mes, ano) {
  return new Date(ano, mes, 1)
    .toLocaleDateString('pt-BR', { month: 'short' })
    .replace('.', '')
    .toLowerCase();
}

// A barra de destino do mês, dentro do card de saldo livre. O subtítulo do
// card já dizia "receita − despesas − cartão − investimentos − sonhos"; a
// barra é essa fórmula desenhada, que é o que a pessoa realmente quer saber
// ao olhar o saldo — não quanto sobrou, mas para onde foi o resto.
function atualizarDestinoDoMes(entradas) {
  const cx = document.getElementById('destinoMes');
  if (!cx) return;
  const d = calcularDestinoDoMes(entradas);
  if (!d.temDados) {
    cx.innerHTML = '';
    cx.setAttribute('data-vazio', '1');
    return;
  }
  cx.removeAttribute('data-vazio');

  const segs = d.fatias
    .filter((f) => f.valor > 0)
    .map(
      (f) =>
        '<span class="kpi-destino-seg" data-destino="' +
        f.chave +
        '" style="flex-grow:' +
        f.pct.toFixed(3) +
        '" title="' +
        f.rotulo +
        ': ' +
        formatarMoeda(f.valor) +
        ' (' +
        ctrlPctBR(f.pct) +
        ')"></span>'
    )
    .join('');

  // Legenda com o valor de cada fatia, como no canvas: a barra sozinha dizia
  // a proporção e escondia de quanto se estava falando.
  let rodape;
  const legenda = d.fatias
    .filter((f) => f.valor > 0.005)
    .map((f) => {
      const ehSobra = f.chave === 'livre';
      const pct = d.base > 0 ? (f.valor / d.base) * 100 : 0;
      return (
        '<span><i data-destino="' +
        f.chave +
        '"></i>' +
        (ehSobra ? 'Sobra' : f.rotulo) +
        ' <b class="valor-mascarado">' +
        formatarMoeda(f.valor) +
        '</b>' +
        (ehSobra ? ' · ' + ctrlPctBR(pct) + ' do que entrou' : '') +
        '</span>'
      );
    })
    .join('');
  if (d.estourou) {
    rodape =
      '<i class="ph-fill ph-warning-circle"></i> Saiu <strong>' +
      formatarMoeda(d.excedente) +
      '</strong> a mais do que entrou neste mês';
  } else {
    rodape = '';
  }

  cx.innerHTML =
    '<div class="kpi-destino-barra"' +
    (d.estourou ? ' data-estourou="1"' : '') +
    '>' +
    segs +
    '</div>' +
    '<div class="kpi-destino-legenda">' +
    legenda +
    '</div>' +
    (rodape ? '<div class="kpi-destino-rodape">' + rodape + '</div>' : '');
}

// Percentual em pt-BR. Acima de 10% a casa decimal só polui a leitura de um
// rótulo curto ("72% da receita" lê melhor que "72,3% da receita").
function ctrlPctBR(v) {
  const n = Number(v);
  if (!isFinite(n)) return '—';
  const casas = Math.abs(n) >= 10 ? 0 : 1;
  return n.toFixed(casas).replace('.', ',') + '%';
}

// Cada mini-card ganha o contexto que faltava: quanto aquilo pesa na receita
// do mês, como se compara ao mês anterior e como vem se comportando.
//
// Os históricos saem de totaisDoResumo — o MESMO agrupamento do número
// impresso no card. Refazer a soma aqui faria a mini-linha terminar num ponto
// diferente do valor logo acima dela, e ninguém repara nisso olhando.
function atualizarContextoMiniKpis(mes, ano) {
  const serie = serieTotaisMeses(mes, ano, 6);
  const atual = serie[serie.length - 1];
  const anterior = serie.length > 1 ? serie[serie.length - 2] : null;
  const dAnterior = new Date(ano, mes - 1, 1);
  const rotuloAnterior = ctrlMesCurto(dAnterior.getMonth(), dAnterior.getFullYear());
  const receita = atual.receita;

  ['receita', 'despesas', 'cartao', 'investimentos', 'sonhos'].forEach(function (chave) {
    const card = document.querySelector('.kpi-mini[data-tipo="' + chave + '"]');
    if (!card) return;

    // Cartão, aportes e sonhos sem nenhum valor em 6 meses saem da grade: três
    // "R$ 0,00" para quem não usa cartão nem guarda para sonhos são ruído.
    // Receita e despesas ficam sempre (zero ali é informação).
    if (chave !== 'receita' && chave !== 'despesas') {
      const semUso = serie.every(function (m) {
        return !(Math.abs(Number(m[chave]) || 0) > 0.005);
      });
      if (semUso) card.setAttribute('data-vazio', '1');
      else card.removeAttribute('data-vazio');
    }

    // Fatia da receita. Não vale para o próprio card de receita (seria sempre
    // 100%) nem quando não entrou nada — 0% de nada não é informação.
    const elFatia = card.querySelector('.kpi-mini-fatia');
    if (elFatia) {
      // Esvaziar em vez de esconder: o min-height do CSS segura a linha e os
      // cinco cards continuam alinhados. Com display:none, o card de Receita
      // (que nunca tem fatia) subiria o resto do conteúdo em ~13px.
      elFatia.textContent =
        chave === 'receita' || receita <= 0
          ? ''
          : ctrlPctBR((atual[chave] / receita) * 100) + ' da receita';
    }

    const elDelta = card.querySelector('.kpi-mini-delta');
    if (elDelta) {
      const v = anterior ? variacaoMensal(atual[chave], anterior[chave]) : null;
      if (v === null) {
        elDelta.textContent = '';
        elDelta.className = 'kpi-mini-delta';
        elDelta.style.display = 'none';
      } else {
        elDelta.style.display = '';
        const dir = v > 0.05 ? 'sobe' : v < -0.05 ? 'desce' : 'igual';
        elDelta.className = 'kpi-mini-delta ' + dir;
        elDelta.innerHTML =
          (dir === 'sobe' ? '↑' : dir === 'desce' ? '↓' : '·') +
          ' ' +
          ctrlPctBR(Math.abs(v)) +
          ' <span>vs. ' +
          rotuloAnterior +
          '</span>';
      }
    }

    // Mini-linha dos 6 meses. rmSparklineSvg é a mesma função do Relatório
    // mensal — desenhar outra aqui daria dois traçados diferentes para a
    // mesma série. Ela mora em relatorio-mensal.js, carregado depois deste
    // arquivo, então a checagem é em tempo de execução.
    const elLinha = card.querySelector('.kpi-mini-linha');
    if (elLinha) {
      const valores = serie.map((s) => s[chave]);
      const temMovimento = valores.some((v) => v !== 0);
      if (typeof rmSparklineSvg === 'function' && temMovimento) {
        elLinha.style.display = '';
        elLinha.innerHTML = rmSparklineSvg(valores, { width: 200, height: 34 });
      } else {
        elLinha.style.display = 'none';
        elLinha.innerHTML = '';
      }
    }
  });
}

// Saldo de abertura do mês = ajuste manual (se houver) OU fechamento do mês anterior.
function obterSaldoCarregadoParaMes(mes, ano) {
  const mapa = obterMapaSaldoCarregado();
  const ov = mapa[chaveMes(mes, ano)];
  if (ov && ov.manual) return Number(ov.valor) || 0;
  const mesAnt = mes === 0 ? 11 : mes - 1;
  const anoAnt = mes === 0 ? ano - 1 : ano;
  return resultadoAcumuladoAteMes(mesAnt, anoAnt);
}

// Edição manual do saldo trazido (ajuste pontual no DRE). Branco = volta ao automático.
function editarSaldoMesAnterior(mes, ano) {
  // No celular o ajuste abre numa folha com as duas opções, em vez do
  // prompt() do navegador (appliquei-mobile.js).
  if (
    typeof mobEhCelular === 'function' &&
    mobEhCelular() &&
    typeof mobAbrirSaldoAnterior === 'function'
  )
    return mobAbrirSaldoAnterior(mes, ano);
  // No computador, a janela do app com o campo e as duas saídas — era o
  // prompt() do navegador, sem máscara de valor e com "deixe em branco" como
  // único jeito de voltar ao automático.
  const atual = obterSaldoCarregadoParaMes(mes, ano);
  const manual = !!(obterMapaSaldoCarregado()[chaveMes(mes, ano)] || {}).manual;
  const ant = new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
  document.getElementById('modalTitulo').innerHTML =
    '<i class="ph ph-pencil-simple" style="color:var(--cor-primaria);"></i> Ajustar o que sobrou até ' +
    ant;
  document.getElementById('modalMensagem').innerHTML =
    'O app soma sozinho o que sobrou nos meses anteriores. Se o valor real for outro, informe aqui.' +
    '<label for="saldoAnteriorValor" style="display:block;margin:14px 0 6px;font-weight:600;color:var(--cor-texto-principal);">Sobra trazida de ' +
    ant +
    ' (R$)</label><input type="text" inputmode="decimal" id="saldoAnteriorValor" value="' +
    formatarBRLInput(Number(atual) || 0) +
    '" oninput="aplicarMascaraBRL(this)" style="width:100%;padding:10px 13px;border:1.5px solid var(--cor-borda);border-radius:9px;font-size:15px;font-family:\'DM Mono\',monospace;background:var(--cor-superficie);color:var(--cor-texto-principal);">';
  document.getElementById('modalAcoes').innerHTML =
    '<button class="btn-acao" onclick="salvarSaldoMesAnterior(' +
    mes +
    ',' +
    ano +
    ', false)"><i class="ph ph-check"></i> Salvar este valor</button>' +
    (manual
      ? '<button class="btn-secundario" onclick="salvarSaldoMesAnterior(' +
        mes +
        ',' +
        ano +
        ', true)"><i class="ph ph-arrow-counter-clockwise"></i> Voltar ao cálculo automático</button>'
      : '');
  document.getElementById('modalConfirmacao').style.display = 'flex';
  const campo = document.getElementById('saldoAnteriorValor');
  if (campo) {
    campo.focus();
    campo.select();
  }
}

/** Grava (ou desfaz) o ajuste manual do saldo trazido do mês anterior. */
function salvarSaldoMesAnterior(mes, ano, automatico) {
  const mapa = obterMapaSaldoCarregado();
  if (automatico) {
    delete mapa[chaveMes(mes, ano)];
    salvarMapaSaldoCarregado(mapa);
    mostrarToast('Saldo do mês anterior voltou ao cálculo automático.', 'aviso');
  } else {
    const campo = document.getElementById('saldoAnteriorValor');
    const v = parseBRL(campo ? campo.value : '');
    if (!Number.isFinite(v)) return mostrarToast('Valor inválido.', 'erro');
    mapa[chaveMes(mes, ano)] = { valor: v, manual: true };
    salvarMapaSaldoCarregado(mapa);
    mostrarToast('Saldo do mês anterior ajustado manualmente.', 'sucesso');
  }
  fecharModal();
  try {
    if (window.AppliqueiCloudSync && typeof AppliqueiCloudSync.forceFlush === 'function')
      AppliqueiCloudSync.forceFlush();
  } catch (_) {}
  atualizarTelaControle();
}

function resetarSaldoMesAnterior(mes, ano) {
  const mapa = obterMapaSaldoCarregado();
  delete mapa[chaveMes(mes, ano)];
  salvarMapaSaldoCarregado(mapa);
  try {
    if (window.AppliqueiCloudSync && typeof AppliqueiCloudSync.forceFlush === 'function')
      AppliqueiCloudSync.forceFlush();
  } catch (_) {}
  mostrarToast('Saldo do mês anterior voltou ao cálculo automático.', 'aviso');
  atualizarTelaControle();
}

// Banner informativo: o carregamento é automático; oferece apenas o ajuste manual.
function atualizarBannerSaldoMesAnterior(mesAtual, anoAtual) {
  const banner = document.getElementById('bannerSaldoMesAnterior');
  const txt = document.getElementById('txtBannerSaldoMesAnt');
  const acoes = document.getElementById('acoesBannerSaldoMesAnt');
  if (!banner || !txt || !acoes) return;
  const nomeMeses = [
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
  const mesAnt = mesAtual === 0 ? 11 : mesAtual - 1;
  const anoAnt = mesAtual === 0 ? anoAtual - 1 : anoAtual;
  const saldo = obterSaldoCarregadoParaMes(mesAtual, anoAtual);
  const mapa = obterMapaSaldoCarregado();
  const reg = mapa[chaveMes(mesAtual, anoAtual)];
  const manual = !!(reg && reg.manual);

  if (Math.abs(saldo) < 0.005 && !manual) {
    banner.style.display = 'none';
    return;
  }
  const cor = saldo >= 0 ? '#10b981' : '#ef4444';
  txt.innerHTML = manual
    ? `<i class="ph-bold ph-pencil-simple" style="color:var(--tinta-roxo);margin-right:4px;"></i> Saldo do mês anterior <strong>ajustado manualmente</strong> para <strong style="color:${cor};font-family:'DM Mono',monospace;">${formatarMoeda(saldo)}</strong>.`
    : `<i class="ph-fill ph-arrow-fat-line-right" style="color:var(--tinta-roxo);margin-right:4px;"></i> O fechamento de <strong>${nomeMeses[mesAnt]}/${anoAnt}</strong> (<strong style="color:${cor};font-family:'DM Mono',monospace;">${formatarMoeda(saldo)}</strong>) é carregado automaticamente para <strong>${nomeMeses[mesAtual]}/${anoAtual}</strong>.`;
  acoes.innerHTML =
    `<button class="btn-secundario" style="font-size:11.5px;padding:6px 12px;" onclick="editarSaldoMesAnterior(${mesAtual},${anoAtual})"><i class="ph ph-pencil-simple"></i> Ajustar</button>` +
    (manual
      ? `<button class="btn-secundario" style="font-size:11.5px;padding:6px 12px;border-color:var(--cor-erro);color:var(--cor-erro);" onclick="resetarSaldoMesAnterior(${mesAtual},${anoAtual})"><i class="ph ph-arrow-counter-clockwise"></i> Voltar ao automático</button>`
      : '');
  banner.style.display = 'flex';
}

var itemParaDeletar = null;

// Parcela e aporte de sonho não se excluem pelo Controle: a exclusão só tirava
// o lançamento, e o dinheiro continuava contado no sonho (ou o plano ficava
// apontando para parcelas que não existem). Os caminhos certos já existem.
function avisarExclusaoParcelaSonho(t) {
  const s = typeof sonhos !== 'undefined' ? sonhos.find((x) => x.id === t.sonhoId) : null;
  const nome = s ? s.nome : 'seu sonho';
  const opcoes = [];
  if (!t.pago && typeof controlePodePularSonho === 'function' && controlePodePularSonho(t))
    opcoes.push(
      `<button class="btn-acao" style="background:#f59e0b;" onclick="fecharModal();pularParcelaSonho('${t.id}')"><i class="ph-bold ph-skip-forward"></i> Pular este mês</button>`
    );
  if (t.pago && controlePodeReverterPagamento(t))
    opcoes.push(
      `<button class="btn-acao" style="background-color: var(--cor-texto-principal);" onclick="fecharModal();reverterPagamento('${t.id}')"><i class="ph ph-arrow-counter-clockwise"></i> Desfazer o pagamento</button>`
    );
  opcoes.push(
    `<button class="btn-acao" style="background-color: var(--cor-primaria);" onclick="fecharModal();controleIrParaSonhos()"><i class="ph ph-shooting-star"></i> Abrir Meus sonhos</button>`,
    `<button class="btn-secundario" onclick="fecharModal()">Cancelar</button>`
  );
  document.getElementById('modalTitulo').innerHTML =
    `<i class="ph-fill ph-shooting-star" style="color:var(--cor-primaria);"></i> Este lançamento é do sonho "${escaparHtmlAtivo(nome)}"`;
  document.getElementById('modalMensagem').innerHTML = t.pago
    ? `Excluir daqui deixaria o valor contado no sonho. Para tirar o dinheiro do sonho, <strong>desfaça o pagamento</strong>; para mudar o plano ou apagar o sonho, use <strong>Meus sonhos</strong>.`
    : `Excluir daqui faria o plano do sonho deixar de fechar no prazo. Se não vai guardar este mês, <strong>pule o mês</strong> — a falta é redistribuída. Para mudar o plano ou apagar o sonho, use <strong>Meus sonhos</strong>.`;
  document.getElementById('modalAcoes').innerHTML = opcoes.join('');
  document.getElementById('modalConfirmacao').style.display = 'flex';
}

// O lançamento é de um sonho que AINDA existe? A trava "exclua pelo sonho"
// (avisarExclusaoParcelaSonho) só faz sentido nesse caso. Parcela cujo sonho
// sumiu — apagado em outro aparelho, ou perdido na sobrescrita do sync de
// 21/12/2026 (DIAGNOSTICO-SYNC.md) — virava beco sem saída: o Controle mandava
// para "Meus sonhos" e lá não havia sonho para apagar, e a parcela pendente
// ficava "em atraso" para sempre (INV-10).
function parcelaDeSonhoExistente(t) {
  if (!t || !t.sonhoId || typeof sonhos === 'undefined') return false;
  return sonhos.some((x) => x.id === t.sonhoId);
}

function controleIrParaSonhos() {
  if (typeof mobEhCelular === 'function' && mobEhCelular() && typeof mobIrPara === 'function')
    return mobIrPara('meus_sonhos');
  if (typeof ppNavegarPara === 'function') ppNavegarPara('meus_sonhos');
}

function deletarTransacao(idStr) {
  const transacao = transacoes.find((t) => t.id == idStr);
  if (!transacao) return;
  if (parcelaDeSonhoExistente(transacao)) return avisarExclusaoParcelaSonho(transacao);

  itemParaDeletar = transacao;
  const modal = document.getElementById('modalConfirmacao');
  const titulo = document.getElementById('modalTitulo');
  const msg = document.getElementById('modalMensagem');
  const acoes = document.getElementById('modalAcoes');

  titulo.innerHTML = `<i class="ph-fill ph-warning-circle" style="color: var(--cor-erro);"></i> Excluir lançamento`;

  if (transacao.groupId) {
    msg.innerHTML = `O lançamento <strong>"${transacao.descricao}"</strong> se repete em outros meses.<br>O que você quer apagar?`;
    acoes.innerHTML = `
            <button class="btn-acao btn-perigo-contorno" onclick="executarDelecao('unica')"><i class="ph ph-target"></i> Excluir apenas este mês</button>
            <button class="btn-acao btn-perigo" onclick="executarDelecao('todas')"><i class="ph ph-trash"></i> Excluir este e os futuros</button>
        `;
  } else if (controleExclusaoDesfazivel(transacao)) {
    // Avulso: exclui na hora e oferece "Desfazer" no aviso (a confirmação
    // custava um toque em toda exclusão — avaliação de cliques, 11/2026).
    return executarDelecao('unica');
  } else {
    msg.innerHTML = `Tem certeza de que deseja excluir o lançamento <strong>"${transacao.descricao}"</strong>?`;
    acoes.innerHTML = `
            <button class="btn-acao" style="background-color: var(--cor-erro);" onclick="executarDelecao('unica')"><i class="ph ph-trash"></i> Sim, excluir definitivamente</button>
        `;
  }
  modal.style.display = 'flex';
}

/**
 * Pode sair sem confirmação, com "Desfazer"? Só o lançamento sozinho e
 * simples: sem série (a pergunta "só este mês / os futuros" continua), sem
 * sonho, sem transferência (é um par), sem aporte vinculado e sem parcela de
 * cartão. Pura para poder ser testada.
 */
function controleExclusaoDesfazivel(t) {
  if (!t || t.groupId || t.sonhoId || t.transferenciaId) return false;
  if (t.operacaoId || t.compromissoId || t.aporteId || t.aporteVinculadoId) return false;
  if (t.categoria === 'cartao_credito' && /\(\d+\/\d+\)\s*$/.test(t.descricao || '')) return false;
  return true;
}

function fecharModal() {
  document.getElementById('modalConfirmacao').style.display = 'none';
  itemParaDeletar = null;
}

function executarDelecao(modo) {
  if (!itemParaDeletar) return;
  if (parcelaDeSonhoExistente(itemParaDeletar)) return avisarExclusaoParcelaSonho(itemParaDeletar);
  const transacoesAntesExclusao = transacoes;
  if (modo === 'todas') {
    transacoes = transacoes.filter(
      (t) =>
        !(
          t.groupId === itemParaDeletar.groupId &&
          (t.ano > itemParaDeletar.ano ||
            (t.ano === itemParaDeletar.ano && t.mes >= itemParaDeletar.mes))
        )
    );
  } else {
    transacoes = transacoes.filter((t) => t.id != itemParaDeletar.id);
  }
  const excluidoId = itemParaDeletar.id;
  const excluido = itemParaDeletar;
  const posicao = transacoesAntesExclusao.findIndex((t) => t.id == excluidoId);
  salvarTransacoes();
  if (
    modo === 'unica' &&
    controleExclusaoDesfazivel(excluido) &&
    typeof mostrarToastDesfazer === 'function'
  ) {
    mostrarToastDesfazer(`"${excluido.descricao}" excluído.`, () =>
      desfazerExclusaoLancamento(excluido, posicao)
    );
  } else {
    mostrarToast('Lançamento excluído.', 'aviso');
  }
  fecharModal();
  // Excluído pelo formulário de edição: o formulário não pode continuar
  // editando um lançamento que não existe mais.
  const editEl = document.getElementById('editTransacaoId');
  if (editEl && editEl.value && editEl.value == excluidoId) {
    cancelarEdicaoControle();
    if (typeof fecharPainelLancamento === 'function') fecharPainelLancamento();
  }
  atualizarTelaControle();
  atualizarDatalistDescricoes();
  if (typeof faturasAtualizarSeAberta === 'function') faturasAtualizarSeAberta();
}

/**
 * "Desfazer" do aviso: devolve o lançamento como estava, na mesma posição da
 * lista. Se ele já voltou (outro aparelho, toque duplo), não duplica.
 */
function desfazerExclusaoLancamento(t, posicao) {
  if (!t || transacoes.some((x) => x.id == t.id)) return;
  const i = posicao >= 0 && posicao <= transacoes.length ? posicao : transacoes.length;
  transacoes.splice(i, 0, t);
  if (!salvarTransacoes()) return;
  mostrarToast('Lançamento de volta.', 'sucesso');
  atualizarTelaControle();
  atualizarDatalistDescricoes();
  if (typeof faturasAtualizarSeAberta === 'function') faturasAtualizarSeAberta();
}

/** "Excluir lançamento" no formulário de edição: a mesma confirmação do extrato. */
function excluirLancamentoEmEdicao() {
  const id = (document.getElementById('editTransacaoId') || {}).value;
  if (id) deletarTransacao(id);
}

function abrirModalGrupoCartao(key) {
  const grupo = window._gruposCartaoVenc && window._gruposCartaoVenc[key];
  if (!grupo) return mostrarToast('Grupo não encontrado.', 'erro');
  // A fatura abre na tela de Faturas (appliquei-faturas.js), com o histórico
  // do cartão em volta — o modal antigo só mostrava o que faltava pagar.
  if (typeof abrirFaturas === 'function' && document.getElementById('telaFaturas')) {
    return abrirFaturas(grupo.cartaoId, grupo.dataVencimento);
  }
  const cartaoInfo = obterCartao(grupo.cartaoId);
  const nomeCartao = cartaoInfo ? cartaoInfo.nome : 'Cartão';
  const [vAno, vMes, vDia] = grupo.dataVencimento.split('-');
  const titulo = document.querySelector('#tituloModalGrupoCartao span');
  if (titulo) titulo.innerText = nomeCartao;
  document.getElementById('subtituloModalGrupoCartao').innerHTML =
    `Vence ${vDia}/${vMes}/${vAno} • ${grupo.itens.length} ${grupo.itens.length === 1 ? 'lançamento' : 'lançamentos'} • <strong style="color:var(--cor-texto-principal);">${formatarMoeda(grupo.total)}</strong>`;
  const corpo = document.getElementById('conteudoModalGrupoCartao');
  corpo.innerHTML = grupo.itens
    .map((it) => {
      const obsHint = it.obs
        ? `<div style="font-size:11px;color:var(--cor-texto-mutado);font-style:italic;margin-top:3px;">${it.obs}</div>`
        : '';
      return `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:10px 4px;border-bottom:1px dashed var(--cor-borda);">
            <div style="min-width:0;flex:1;">
                <div style="font-size:13px;color:var(--cor-texto-principal);font-weight:500;">${it.descricao}</div>
                ${obsHint}
            </div>
            <div style="font-size:13px;font-weight:600;font-family:'DM Mono',monospace;color:var(--cor-texto-principal);white-space:nowrap;">${formatarMoeda(it.valor)}</div>
        </div>`;
    })
    .join('');
  const btnBaixar = document.getElementById('btnBaixarModalGrupoCartao');
  btnBaixar.onclick = () => {
    fecharModalGrupoCartao();
    baixarGrupoCartao(key);
  };
  document.getElementById('modalGrupoCartao').style.display = 'flex';
}

function fecharModalGrupoCartao() {
  document.getElementById('modalGrupoCartao').style.display = 'none';
}

function baixarGrupoCartao(key) {
  const grupo = window._gruposCartaoVenc && window._gruposCartaoVenc[key];
  if (!grupo) return mostrarToast('Grupo não encontrado.', 'erro');
  const total = grupo.total;
  const qtd = grupo.itens.length;

  const modal = document.getElementById('modalConfirmacao');
  const titulo = document.getElementById('modalTitulo');
  const msg = document.getElementById('modalMensagem');
  const acoes = document.getElementById('modalAcoes');

  titulo.innerHTML = `<i class="ph-bold ph-credit-card" style="color:var(--cor-cartao);"></i> Pagar fatura do cartão`;
  msg.innerHTML =
    `Tem certeza de que deseja baixar <strong>${qtd} ${qtd === 1 ? 'lançamento' : 'lançamentos'}</strong> do cartão no valor total de <strong>${formatarMoeda(total)}</strong> como pago?` +
    seletorContaFaturaHtml(grupo.cartaoId, grupo.itens, 'input-baixa-grupo-conta');

  acoes.innerHTML = `
        <button class="btn-acao" style="background-color: var(--cor-primaria);" onclick="confirmarBaixarGrupoCartao('${key}')"><i class="ph-bold ph-check"></i> Sim, baixar fatura</button>
    `;

  modal.style.display = 'flex';
}

function confirmarBaixarGrupoCartao(key) {
  const grupo = window._gruposCartaoVenc && window._gruposCartaoVenc[key];
  if (!grupo) return;
  const ids = new Set(grupo.itens.map((i) => i.id));
  // Fase 3: a baixa debita a CONTA PAGADORA do cartão (carimba contaId nas
  // parcelas pagas). Sem conta pagadora definida, mantém o contaId existente.
  // Pela mesma porta de toda baixa (marcarTransacaoPaga): pagadora do cartão;
  // sem ela, a conta escolhida no modal, que vira a pagadora.
  const pagadora = contaPagadoraDoCartao(grupo.cartaoId);
  const elConta = document.getElementById('input-baixa-grupo-conta');
  const escolhida = !pagadora && elConta && elConta.value ? elConta.value : null;
  transacoes = transacoes.map((t) => {
    if (!ids.has(t.id)) return t;
    const c = { ...t };
    marcarTransacaoPaga(c, null, escolhida);
    return c;
  });
  if (escolhida) lembrarContaPagadora(grupo.cartaoId, escolhida);
  salvarTransacoes();
  mostrarToast('Fatura baixada como paga.', 'sucesso');
  fecharModal();
  atualizarTelaControle();
}

// Parcela de sonho que dá para pular em vez de pagar: a do mês atual ou uma
// atrasada, ainda não paga, de sonho com plano no Controle. É a mesma regra do
// "Pular este mês" da tela de Sonhos, oferecida onde a pessoa está ao pagar.
function controlePodePularSonho(t) {
  if (!t || t.pago || t.categoria !== 'sonho' || t.aporteExtra || !t.sonhoId) return false;
  if (typeof pularMesSonho !== 'function' || typeof sonhos === 'undefined') return false;
  const s = sonhos.find((x) => x.id === t.sonhoId);
  if (!s || !s.planoVinculado || (s.valorAtual || 0) >= s.valorTotal) return false;
  const h = new Date();
  return t.ano < h.getFullYear() || (t.ano === h.getFullYear() && t.mes <= h.getMonth());
}

function pularParcelaSonho(id) {
  const t = transacoes.find((x) => x.id === id);
  if (controlePodePularSonho(t)) pularMesSonho(t.sonhoId, t.id);
}

// De qual conta sai (ou em qual entra) o dinheiro de uma baixa, quando o
// lançamento não diz. Sem isto, pagar uma conta sem banco marcava "pago" e o
// dinheiro caía em "A reconciliar": o saldo do banco não mudava e a pessoa via
// "quitei e não debitou". Cartão só pergunta quando não há conta pagadora que
// exista (cartão antigo, ou com a conta apagada ou perdida na sobrescrita do
// sync): com ela, a baixa debita a pagadora (marcarTransacaoPaga).
function baixaPrecisaDeConta(t) {
  if (!t) return false;
  // O que não passa pelo caixa não tem banco a debitar: a perna do ativo de um
  // aporte com perna de caixa e o aporte externo (INV-03).
  if (t.temLegCaixa || (typeof ehAporteExterno === 'function' && ehAporteExterno(t))) return false;
  if (t.categoria === 'cartao_credito' && contaPagadoraDoCartao(t.cartaoId)) return false;
  if (typeof resolverContaDeTransacao === 'function' && resolverContaDeTransacao(t)) return false;
  return contasParaBaixa().length > 0;
}

/** A conta que paga o cartão, se ela ainda existe. */
function contaPagadoraDoCartao(cartaoId) {
  const card = typeof obterCartao === 'function' ? obterCartao(cartaoId) : null;
  if (!card || !card.contaPagadoraId || typeof obterConta !== 'function') return null;
  return obterConta(card.contaPagadoraId);
}

function contasParaBaixa() {
  return (typeof contas !== 'undefined' ? contas : []).filter(
    (c) => c && !c.arquivada && c.tipo !== 'corretora'
  );
}

// A conta que já vem escolhida: a principal; sem principal, a de onde saiu o
// último pagamento (quem paga tudo pelo mesmo banco não escolhe toda vez); e,
// sem histórico, a primeira. Antes, com dois bancos e nenhum principal, vinha
// "Não sei agora" — e quem só tocava em Confirmar continuava sem débito.
function contaPadraoDaBaixa() {
  const lista = contasParaBaixa();
  if (!lista.length) return null;
  const marcada = lista.find((c) => c.principal === true);
  if (marcada) return marcada;
  if (lista.length === 1) return lista[0];
  const ids = new Set(lista.map((c) => c.id));
  let ultima = null;
  let quando = -Infinity;
  (typeof transacoes !== 'undefined' ? transacoes : []).forEach((t) => {
    if (!t || !t.pago || !t.contaId || !ids.has(t.contaId)) return;
    if (typeof mpEhEntradaCaixa === 'function' && mpEhEntradaCaixa(t.categoria)) return;
    const ms = t.pagoEm ? new Date(t.pagoEm).getTime() : NaN;
    if (isFinite(ms) && ms > quando) {
      quando = ms;
      ultima = t.contaId;
    }
  });
  return lista.find((c) => c.id === ultima) || lista[0];
}

// Cartão sem conta pagadora: a conta escolhida na baixa da fatura passa a ser
// a pagadora dele, para a próxima fatura já sair do lugar certo sem perguntar.
function lembrarContaPagadora(cartaoId, contaId) {
  if (!contaId || typeof cartoes === 'undefined' || typeof obterConta !== 'function') return;
  if (!obterConta(contaId)) return;
  const card = cartoes.find((c) => c && c.id === cartaoId);
  if (!card || (card.contaPagadoraId && obterConta(card.contaPagadoraId))) return;
  card.contaPagadoraId = contaId;
  if (typeof salvarCartoes === 'function') salvarCartoes();
}

// O "Sai de" da baixa de uma fatura inteira: só quando o cartão não tem conta
// pagadora que exista e algum lançamento não resolve conta sozinho.
function seletorContaFaturaHtml(cartaoId, itens, idCampo) {
  const precisa = (itens || []).some((i) =>
    baixaPrecisaDeConta(Object.assign({ categoria: 'cartao_credito', cartaoId: cartaoId }, i || {}))
  );
  if (!precisa) return '';
  const card = typeof cartoes !== 'undefined' ? cartoes.find((c) => c && c.id === cartaoId) : null;
  const esc = typeof escaparHtmlAtivo === 'function' ? escaparHtmlAtivo : (x) => String(x);
  return (
    '<label style="display:flex;flex-direction:column;gap:4px;margin-top:12px;font-size:13px;font-weight:600;color:var(--cor-texto-principal);" for="' +
    esc(idCampo) +
    '">Sai de' +
    seletorContaBaixaHtml(
      null,
      idCampo,
      'padding:8px;border:1px solid var(--cor-borda);border-radius:8px;font-size:14px;background:var(--cor-superficie);color:var(--cor-texto-principal);'
    ) +
    (card
      ? '<span style="font-weight:400;font-size:12px;color:var(--cor-texto-mutado);">Fica como a conta que paga o ' +
        esc(card.nome || 'cartão') +
        '.</span>'
      : '') +
    '</label>'
  );
}

// O <select> "Sai de / Entra em" das telas de baixa (folha do celular, linha
// do Controle, fatura do cartão). Já vem na conta padrão. Não há "não sei":
// pagamento sem banco era exatamente o "paguei e não contou no saldo".
function seletorContaBaixaHtml(t, idCampo, estilo) {
  const lista = contasParaBaixa();
  const padrao = contaPadraoDaBaixa();
  const esc = typeof escaparHtmlAtivo === 'function' ? escaparHtmlAtivo : (x) => String(x);
  const opcoes = lista
    .map(
      (c) =>
        `<option value="${esc(c.id)}"${padrao && padrao.id === c.id ? ' selected' : ''}>${esc(c.nome)}</option>`
    )
    .join('');
  return `<select id="${esc(idCampo)}" aria-label="Conta do pagamento"${estilo ? ` style="${estilo}"` : ''}>${opcoes}</select>`;
}

function prepararPagamento(id, contexto) {
  const t = transacoes.find((t) => t.id === id);
  if (!t) return;
  const container = document.getElementById(`acao-pagar-${contexto}-${id}`);
  if (container) {
    container.innerHTML = `
            <div style="display: flex; gap: 5px; align-items: center; background: white; padding: 4px; border-radius: 6px; border: 1px solid var(--cor-primaria);">
                <span style="font-size: 11px; font-weight:600; color:var(--cor-texto-secundario);">R$</span>
                <input type="text" inputmode="decimal" id="input-pago-${id}" value="${formatarBRLInput(t.valor)}" oninput="aplicarMascaraBRL(this)" style="width: 90px; padding: 4px; border: 1px solid var(--cor-borda); border-radius: 4px; font-size: 13px; outline:none; color: var(--cor-texto-principal); font-weight: 600; text-align: right;">
                <input type="date" id="input-pago-dia-${id}" value="${hojeYmdLocal()}" max="${hojeYmdLocal()}" title="Dia em que foi pago" aria-label="Dia em que foi pago" style="padding: 3px 4px; border: 1px solid var(--cor-borda); border-radius: 4px; font-size: 12px; color: var(--cor-texto-principal); background: var(--cor-superficie);">
                ${baixaPrecisaDeConta(t) ? seletorContaBaixaHtml(t, `input-pago-conta-${id}`, 'padding: 3px 4px; border: 1px solid var(--cor-borda); border-radius: 4px; font-size: 12px; color: var(--cor-texto-principal); background: var(--cor-superficie); max-width: 130px;') : ''}
                <button onclick="confirmarPagamento('${id}')" style="background: var(--cor-primaria); color: white; border: none; padding: 4px 10px; border-radius: 4px; font-size: 11px; font-weight: bold; cursor: pointer; display:flex; align-items:center; gap:4px;"><i class="ph-bold ph-check"></i></button>
                ${controlePodePularSonho(t) ? `<button onclick="pularParcelaSonho('${id}')" title="Não vai guardar este mês? A falta é redistribuída nas próximas parcelas, no mesmo prazo." style="background: #f59e0b; color: white; border: none; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; cursor: pointer; display:flex; align-items:center; gap:4px; white-space:nowrap;"><i class="ph-bold ph-skip-forward"></i> Pular mês</button>` : ''}
                <button onclick="atualizarTelaControle()" style="background: #e2e8f0; color: var(--cor-texto-secundario); border: none; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; cursor: pointer;"><i class="ph-bold ph-x"></i></button>
            </div>
        `;
  }
}

// A baixa de UM lançamento, sem tela: marca pago e carimba a data e, no
// cartão, a conta pagadora. É a parte de confirmarPagamento que não depende do
// valor digitado — o "Já paguei" do Telegram passa por aqui também, para as
// duas baixas não divergirem.
// `diaPago` ('aaaa-mm-dd', opcional): o dia em que a conta foi paga, quando a
// baixa é registrada depois ("paguei ontem, lancei hoje"). É a data em que o
// dinheiro sai da conta (mpQuandoSaiDoCaixa). Vazio, hoje ou inválido = agora.
// `contaId` (opcional): a conta escolhida na tela, quando o lançamento não
// tinha conta que existisse.
function marcarTransacaoPaga(t, diaPago, contaId) {
  t.pago = true;
  t.pagoEm = pagoEmDoDia(diaPago); // pagamento explícito — protege da normalização
  // Fase 3: baixa de cartão debita a conta pagadora do cartão.
  if (t.categoria === 'cartao_credito' && t.cartaoId && typeof obterCartao === 'function') {
    const card = obterCartao(t.cartaoId);
    if (card && card.contaPagadoraId) t.contaId = card.contaPagadoraId;
  }
  garantirContaDaBaixa(t, contaId);
}

// INV-01 POR CONSTRUÇÃO: nenhuma baixa termina sem banco quando existe banco
// para debitar. Toda baixa do app passa por aqui (folha do celular, linha do
// Controle, fatura, "pagar a semana", "Já paguei" do Telegram). Sem isto, a
// conta sem banco — ou com um banco apagado, ou o cartão sem conta pagadora —
// ficava paga e o dinheiro ia para "A reconciliar": "paguei e não contou no
// saldo" (DIAGNOSTICO-SYNC.md, 22/12/2026). Vem DEPOIS da pagadora do cartão
// para que uma pagadora apagada não passe por cima da conta escolhida.
function garantirContaDaBaixa(t, contaId) {
  if (!t || !t.pago || !baixaPrecisaDeConta(t)) return;
  const escolhida = contaId && typeof obterConta === 'function' ? obterConta(contaId) : null;
  const conta = escolhida || contaPadraoDaBaixa();
  if (conta) t.contaId = conta.id;
}

// O que pagar um lançamento dispara FORA dele: compromisso de sonho vira aporte
// no sonho; compromisso de investimento (previdência/reserva) vira posição.
// Devolve 'sonho', 'compromisso' ou null (para a mensagem de quem chamou).
function efeitosDoPagamento(txPaga) {
  let efeito = null;
  // Só há aporte se o sonho existe: pagar a parcela de um sonho que sumiu dizia
  // "aporte registrado no sonho" sem sonho nenhum.
  if (
    txPaga &&
    txPaga.categoria === 'sonho' &&
    !txPaga.aporteExtra &&
    parcelaDeSonhoExistente(txPaga)
  ) {
    registrarAportePorPagamentoSonho(txPaga);
    efeito = 'sonho';
  }
  if (
    txPaga &&
    txPaga.compromissoId &&
    typeof registrarAportePorPagamentoCompromisso === 'function' &&
    registrarAportePorPagamentoCompromisso(txPaga)
  ) {
    efeito = 'compromisso';
  }
  return efeito;
}

// Hoje, 'aaaa-mm-dd' no fuso local — o teto do campo "pago em".
function hojeYmdLocal() {
  const h = new Date();
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
}

// O `pagoEm` de uma baixa. Dia de hoje (ou nenhum) = o instante de agora; dia
// passado = meio-dia daquele dia (fuso-seguro). Dia futuro não existe: não se
// paga amanhã — vira agora.
function pagoEmDoDia(diaPago) {
  const hoje = hojeYmdLocal();
  if (!diaPago || !/^\d{4}-\d{2}-\d{2}$/.test(diaPago) || diaPago >= hoje)
    return new Date().toISOString();
  const d = new Date(diaPago + 'T12:00:00');
  return isFinite(d.getTime()) ? d.toISOString() : new Date().toISOString();
}

function oferecerAlternativaBaixaZero(t) {
  itemParaDeletar = t;
  const prox = new Date(t.ano, t.mes + 1, 1);
  const nomeMes = prox.toLocaleDateString('pt-BR', { month: 'long' });
  document.getElementById('modalTitulo').innerHTML =
    `<i class="ph-fill ph-question" style="color:var(--tinta-ambar);"></i> Não pagou "${escaparHtmlAtivo(t.descricao || 'esta conta')}"?`;
  document.getElementById('modalMensagem').innerHTML =
    `Marcar como paga com R$ 0 tiraria a conta de "a pagar" sem que nada tenha sido pago. O que você quer fazer?`;
  document.getElementById('modalAcoes').innerHTML = `
        <button class="btn-acao" style="background:#f59e0b;" onclick="adiarLancamentoUmMes('${t.id}')"><i class="ph-bold ph-calendar-plus"></i> Passar para ${nomeMes}</button>
        <button class="btn-acao btn-perigo" onclick="executarDelecao('unica')"><i class="ph ph-trash"></i> Não vou pagar — excluir este mês</button>
        <button class="btn-secundario" onclick="fecharModal()">Continua a pagar</button>`;
  document.getElementById('modalConfirmacao').style.display = 'flex';
}

// Leva a conta (ainda não paga) para o mês seguinte, com o vencimento junto.
function adiarLancamentoUmMes(id) {
  const t = transacoes.find((x) => x.id === id);
  fecharModal();
  if (!t || t.pago) return;
  // Adiar mexe no mês e no vencimento num toque só, sem confirmação: o aviso
  // tem de oferecer a volta.
  const antes = { mes: t.mes, ano: t.ano, dataVencimento: t.dataVencimento };
  const m = t.mes + 1;
  t.mes = m % 12;
  t.ano = t.ano + Math.floor(m / 12);
  if (t.dataVencimento && /^\d{4}-\d{2}-\d{2}$/.test(t.dataVencimento)) {
    const [a, mm, d] = t.dataVencimento.split('-').map(Number);
    const ultimo = new Date(a, mm + 1, 0).getDate(); // último dia do mês seguinte
    const nv = new Date(a, mm, Math.min(d, ultimo));
    t.dataVencimento = `${nv.getFullYear()}-${String(nv.getMonth() + 1).padStart(2, '0')}-${String(nv.getDate()).padStart(2, '0')}`;
  }
  salvarTransacoes();
  const nomeMes = new Date(t.ano, t.mes, 1).toLocaleDateString('pt-BR', { month: 'long' });
  const aviso = `"${escaparHtmlAtivo(t.descricao || 'Conta')}" passou para ${nomeMes} e continua a pagar.`;
  const desfazer = () => {
    const alvo = transacoes.find((x) => x.id === id);
    if (!alvo || alvo.pago) return;
    alvo.mes = antes.mes;
    alvo.ano = antes.ano;
    alvo.dataVencimento = antes.dataVencimento;
    salvarTransacoes();
    atualizarTelaControle();
  };
  const el =
    typeof mostrarToastDesfazer === 'function' ? mostrarToastDesfazer(aviso, desfazer) : null;
  if (el) {
    const ic = el.querySelector('i');
    if (ic) ic.className = 'ph-fill ph-calendar-plus';
  } else mostrarToast(aviso, 'sucesso');
  atualizarTelaControle();
}

function confirmarPagamento(id) {
  const inputVal = document.getElementById(`input-pago-${id}`).value;
  const novoValor = parseBRL(inputVal);
  if (isNaN(novoValor) || novoValor < 0)
    return mostrarToast('Por favor, informe um valor válido.', 'erro');
  const elDia = document.getElementById(`input-pago-dia-${id}`);
  const diaPago = elDia ? elDia.value : '';
  // Conta escolhida na baixa (só aparece quando o lançamento não tinha conta).
  const elConta = document.getElementById(`input-pago-conta-${id}`);
  const contaEscolhida = elConta && elConta.value ? elConta.value : null;
  if (diaPago && diaPago > hojeYmdLocal())
    return mostrarToast('A data do pagamento não pode ser no futuro.', 'erro');

  // Baixa de parcela de sonho com R$ 0 não guarda nada: virava um "aporte" de
  // R$ 0,00 no histórico, a parcela sumia como paga e a falta não era
  // redistribuída. O caminho certo é "Pular este mês", que avisa o que muda.
  const alvo = transacoes.find((t) => t.id === id);
  if (
    novoValor === 0 &&
    alvo &&
    alvo.categoria === 'sonho' &&
    alvo.sonhoId &&
    !alvo.aporteExtra &&
    typeof pularMesSonho === 'function'
  ) {
    const h = new Date();
    const futura =
      alvo.ano > h.getFullYear() || (alvo.ano === h.getFullYear() && alvo.mes > h.getMonth());
    if (futura)
      return mostrarToast(
        'Parcela de sonho não se baixa com R$ 0. Se não for guardar nesse mês, use "Pular este mês" quando ele chegar.',
        'aviso'
      );
    pularMesSonho(alvo.sonhoId, alvo.id);
    return;
  }
  // R$ 0 em qualquer outra conta: "paga" com zero sumia de "a pagar" sem que
  // nada tivesse sido pago. Quem digita zero quase sempre quer dizer "não
  // paguei" — o app pergunta o que fazer em vez de registrar.
  if (novoValor === 0 && alvo) return oferecerAlternativaBaixaZero(alvo);

  let txPaga = null;
  let valorPrevistoSerie = null; // a série seguiu com o valor antigo
  transacoes = transacoes.map((t) => {
    if (t.id === id) {
      if (t.valor !== novoValor) {
        if (t.groupId) valorPrevistoSerie = t.valor;
        t.valor = novoValor;
        if (t.groupId) t.groupId = null; // Isola o registro
      }
      marcarTransacaoPaga(t, diaPago, contaEscolhida);
      txPaga = t;
    }
    return t;
  });
  salvarTransacoes();

  const efeito = efeitosDoPagamento(txPaga);
  let toastMsg = 'Pagamento confirmado!';
  if (efeito === 'sonho') toastMsg = 'Pagamento confirmado e aporte registrado no sonho!';
  if (efeito === 'compromisso') toastMsg = 'Aporte confirmado e somado ao seu patrimônio!';
  if (valorPrevistoSerie != null && efeito !== 'sonho')
    toastMsg += ` Só este mês ficou ${formatarMoeda(novoValor)}; os próximos continuam ${formatarMoeda(valorPrevistoSerie)}.`;

  mostrarToast(toastMsg, 'sucesso');
  atualizarTelaControle();
  if (typeof renderizarSonhos === 'function') renderizarSonhos();
}

// Pode reverter ("desfazer") o pagamento? Despesa fixa/variável e cartão só
// alternam o flag `pago`. A parcela mensal do sonho também volta: o aporte que
// o pagamento gerou no sonho sai JUNTO (desfazerBaixaTransacao), senão o mesmo
// dinheiro ficaria guardado no sonho e pendente no Controle (INV-18).
// Compromisso de investimento (previdência/reserva) gera posição no
// patrimônio e continua sendo tratado na aba dele.
function controlePodeReverterPagamento(t) {
  if (!t || !t.pago) return false;
  if (t.compromissoId) return false;
  if (t.sonhoId) return _sonhoBaixaReversivel(t);
  return (
    t.categoria === 'despesa_fixa' ||
    t.categoria === 'despesa_variavel' ||
    t.categoria === 'cartao_credito'
  );
}

// Parcela mensal do sonho cuja baixa gerou só o aporte "mensal pago". Aporte
// avulso (aporteExtra), migração de investimento e resgate se desfazem na aba
// Sonhos, onde a venda/resgate vinculados voltam juntos.
function _sonhoBaixaReversivel(t) {
  if (t.categoria !== 'sonho' || t.aporteExtra) return false;
  const s = typeof sonhos !== 'undefined' ? sonhos.find((x) => x.id === t.sonhoId) : null;
  // Sonho excluído com o histórico mantido: a parcela paga é só registro.
  // Voltar para "a pagar" criaria uma conta sem dono (INV-10).
  if (!s) return false;
  const ap = (s.aportes || []).find((a) => a.txId === t.id);
  return !ap || (!ap.txResgateId && !ap.vendaOpId);
}

// A ÚNICA porta de desfazer baixa — Controle, Faturas e o "↩️ Desfazer" do
// Telegram passam por aqui para o efeito sair junto com o flag. Devolve true se
// desfez.
function desfazerBaixaTransacao(t) {
  if (!controlePodeReverterPagamento(t)) return false;
  t.pago = false;
  delete t.pagoEm; // deixa de ser pagamento explícito
  delete t.pagoVia;
  if (t.sonhoId) desfazerAportePorPagamentoSonho(t);
  return true;
}

// Desfaz um pagamento marcado por engano: volta o lançamento para "a pagar"
// (pago:false), removendo-o do caixa do Meu Patrimônio. Reversível pelo botão
// de pagar normal.
function reverterPagamento(id) {
  const t = transacoes.find((x) => x.id === id);
  if (!t || !t.pago) return;
  const sonho = !!t.sonhoId;
  if (!desfazerBaixaTransacao(t)) {
    return mostrarToast(
      'Este pagamento gerou um aporte vinculado — reverta pela aba correspondente.',
      'erro'
    );
  }
  salvarTransacoes({ flush: true });
  mostrarToast(
    sonho
      ? 'Pagamento desfeito — a parcela voltou para "a pagar" e o valor saiu do sonho.'
      : 'Pagamento desfeito — voltou para "a pagar".',
    'sucesso'
  );
  atualizarTelaControle();
  if (sonho && typeof renderizarSonhos === 'function') renderizarSonhos();
}

// Liga um pagamento de compromisso mensal a um aporte registrado no sonho
function registrarAportePorPagamentoSonho(tx) {
  const s = sonhos.find((x) => x.id === tx.sonhoId);
  if (!s) return;
  // Evita duplicar se já houver aporte vinculado a esta tx
  if ((s.aportes || []).some((a) => a.txId === tx.id)) return;

  const dataAporte = new Date().toISOString().slice(0, 10);
  const novoAporte = {
    id: 'aporte_pago_' + Date.now(),
    valor: tx.valor,
    data: dataAporte,
    tipo: 'mensal_pago',
    origem: 'compromisso',
    txId: tx.id,
  };
  if (!s.aportes) s.aportes = [];
  s.aportes.push(novoAporte);
  s.valorAtual = arredCentavos((s.valorAtual || 0) + tx.valor);

  // Recalcula a parcela mensal e regenera lançamentos futuros
  if (s.planoVinculado && s.valorAtual < s.valorTotal) {
    const novoMensal = calcSonhoMensal(
      s.valorTotal,
      s.valorAtual,
      s.mesesRestantes || s.prazoMeses
    );
    removerLancamentosFuturosSonho(s.id);
    gerarLancamentosMensaisSonho(s, novoMensal, Math.min(60, s.mesesRestantes || s.prazoMeses));
    s.aporteMensalPlano = novoMensal;
  }
  salvarSonhos();
}

// O inverso exato de registrarAportePorPagamentoSonho: tira o aporte que a
// baixa gerou, devolve o guardado e recalcula as parcelas futuras. A parcela
// desfeita (já com pago:false) fica onde está — removerLancamentosFuturosSonho
// só varre meses depois do atual, e uma antecipada que ele varrer volta
// recriada pelo gerarLancamentosMensaisSonho logo abaixo.
function desfazerAportePorPagamentoSonho(tx) {
  const s = typeof sonhos !== 'undefined' ? sonhos.find((x) => x.id === tx.sonhoId) : null;
  if (!s) return;
  // Volta a ser compromisso a pagar: sai da conta que o sonho debita HOJE —
  // a conta pode ter sido trocada depois da baixa (INV-22).
  if (s.contaOrigemId) tx.contaId = s.contaOrigemId;
  const ap = (s.aportes || []).find((a) => a.txId === tx.id);
  if (!ap) return;
  s.aportes = s.aportes.filter((a) => a !== ap);
  s.valorAtual = arredCentavos(Math.max(0, (s.valorAtual || 0) - (Number(ap.valor) || 0)));
  if (s.planoVinculado && s.valorAtual < s.valorTotal) {
    const novoMensal = calcSonhoMensal(
      s.valorTotal,
      s.valorAtual,
      s.mesesRestantes || s.prazoMeses
    );
    removerLancamentosFuturosSonho(s.id);
    gerarLancamentosMensaisSonho(s, novoMensal, Math.min(60, s.mesesRestantes || s.prazoMeses));
    s.aporteMensalPlano = novoMensal;
  }
  salvarSonhos();
}

function atualizarTermometro60() {
  try {
    const painel = document.getElementById('painelTermometro');
    if (!painel) return;

    const badge = document.getElementById('badgeStatus60');
    const barra = document.getElementById('barTermometro60');
    const msg = document.getElementById('msgContextual60');
    const lblGasto = document.getElementById('lblGasto60');
    const lblReceita = document.getElementById('lblReceita60');
    const lblPerc = document.getElementById('lblPerc60');

    let resumo = calcularResumoMes(visaoMes, visaoAno);
    let totalReceita = resumo.receita;
    let totalDespesa = resumo.despFixa + resumo.despVar + resumo.cartao;
    let limite60 = totalReceita * 0.6;

    lblGasto.innerText = formatarMoeda(totalDespesa);
    lblReceita.innerText = formatarMoeda(limite60);

    if (totalReceita === 0) {
      barra.style.width = '0%';
      barra.style.background = 'var(--cor-texto-mutado)';
      badge.className = 'badge badge-status-warn';
      badge.innerText = 'Sem dados';
      msg.innerText = 'Adicione receitas para calcular seu limite de segurança.';
      msg.style.color = 'var(--cor-texto-mutado)';
      lblPerc.innerText = '0';
      return;
    }

    let percentualGasto = (totalDespesa / totalReceita) * 100;
    lblPerc.innerText = percentualGasto.toFixed(1);
    barra.style.width = Math.min(percentualGasto, 100) + '%';

    if (percentualGasto <= 50) {
      barra.style.background = 'var(--cor-primaria)';
      badge.className = 'badge badge-status-ok';
      badge.innerText = 'Dentro do limite';
      msg.innerHTML = '<i class="ph-fill ph-check-circle"></i> Seus gastos estão sob controle.';
      msg.style.color = 'var(--cor-txt-primaria)';
    } else if (percentualGasto <= 60) {
      barra.style.background = 'var(--cor-cartao)';
      badge.className = 'badge badge-status-warn';
      badge.innerText = 'Atenção';
      msg.innerHTML = '<i class="ph ph-warning"></i> Gastos próximos do limite de segurança.';
      msg.style.color = 'var(--cor-txt-amber)';
    } else {
      barra.style.background = 'var(--cor-erro)';
      badge.className = 'badge badge-status-danger';
      badge.innerText = 'Limite ultrapassado';
      msg.innerHTML =
        '<i class="ph-fill ph-warning-circle"></i> Você ultrapassou o limite de segurança de 60%.';
      msg.style.color = 'var(--cor-txt-erro)';
    }
  } catch (erro) {
    console.error('Appliquei - Erro não-crítico ao atualizar o termômetro:', erro);
  }
}

// ============================================================
// --- Termômetro do mês no cabeçalho ---
// ============================================================

// Ângulo da agulha e comprimento do arco preenchido para um score 0-100.
// Pura e exportada: é a única aritmética do chip, e é a mesma conta que
// rmAtualizarGauge faz no gauge grande — só com o arco de outro raio.
// (Semicírculo de raio 19 → π·19 ≈ 59,7; o dasharray do SVG é 60.)
function termChipGeometria(score, comprimentoArco) {
  const s = Math.max(0, Math.min(100, Number(score) || 0));
  const arco = Number(comprimentoArco) || 60;
  return { angulo: -90 + (s / 100) * 180, offset: arco - arco * (s / 100) };
}

// O score vem de rmCalcularTermometro(buildMonthlyReport(...)) — exatamente as
// funções que o Relatório mensal usa. Recalcular por conta própria aqui faria
// o chip e o relatório discordarem no dia em que a régua dos 5 critérios
// mudasse, e o chip é justamente o convite para abrir o relatório.
// O card "Saúde do mês" mostra os critérios do MESMO termômetro do chip do
// cabeçalho (e do Relatório mensal). Antes o card só tinha a Regra dos 60%, e
// o mês podia aparecer "sob controle" no card e "Atenção" no chip.
function pintarSaudeDoMes(t) {
  const lista = document.getElementById('saudeCriterios');
  const nota = document.getElementById('saudeScore');
  if (!t) {
    // Sem dados o card ficava em branco, sem dizer o que falta para a nota.
    if (lista)
      lista.innerHTML =
        '<p class="saude-vazio">A nota do mês aparece quando houver pelo menos uma entrada e uma saída lançadas.</p>';
    if (nota) nota.hidden = true;
    return;
  }
  if (nota) {
    nota.hidden = false;
    nota.setAttribute('data-faixa', t.statusGeral);
    nota.textContent = t.score + ' · ' + (t.faixa ? t.faixa.rotulo : '');
    nota.title = 'Ver o Relatório mensal completo';
  }
  if (!lista) return;
  const cor = { verde: '#10b981', amarelo: '#f59e0b', vermelho: '#ef4444', cinza: '#94a3b8' };
  const esc = (v) =>
    String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;');
  lista.innerHTML = t.criterios
    .map(
      (c) =>
        '<div class="saude-crit"><i style="background:' +
        (cor[c.status] || cor.cinza) +
        '"></i><span>' +
        esc(c.label) +
        '<small>meta ' +
        esc(c.meta) +
        '</small></span><b>' +
        esc(c.valor) +
        '</b></div>'
    )
    .join('');
}

function atualizarTermometroControle(mes, ano) {
  const chip = document.getElementById('termometroControle');
  if (!chip) return;
  try {
    if (typeof buildMonthlyReport !== 'function' || typeof rmCalcularTermometro !== 'function') {
      chip.style.display = 'none';
      return;
    }
    chip.style.display = '';
    const yyyymm = ano + '-' + String(mes + 1).padStart(2, '0');
    const rep = buildMonthlyReport(yyyymm);
    const elScore = document.getElementById('termChipScore');
    const elRotulo = document.getElementById('termChipRotulo');
    const arco = document.getElementById('termChipArco');
    const ponteiro = document.getElementById('termChipPonteiro');

    // Mês sem nada lançado: o score seria 40 ("Atenção") só porque quatro dos
    // cinco critérios são neutros — um diagnóstico sobre dado nenhum.
    if (!rep.hasData) {
      pintarSaudeDoMes(null);
      chip.setAttribute('data-faixa', 'vazio');
      const g = termChipGeometria(0);
      if (arco) arco.setAttribute('stroke-dashoffset', String(g.offset));
      if (ponteiro) ponteiro.setAttribute('transform', 'rotate(' + g.angulo + ' 24 24)');
      if (elScore) elScore.textContent = '';
      if (elRotulo) elRotulo.textContent = 'Sem lançamentos';
      chip.title = 'Lance receitas e despesas deste mês para ver o termômetro';
      return;
    }

    const t = rmCalcularTermometro(rep);
    pintarSaudeDoMes(t);
    const g = termChipGeometria(t.score);
    chip.setAttribute('data-faixa', t.statusGeral);
    if (arco) arco.setAttribute('stroke-dashoffset', String(g.offset));
    if (ponteiro) ponteiro.setAttribute('transform', 'rotate(' + g.angulo + ' 24 24)');
    if (elScore) elScore.textContent = t.score;
    if (elRotulo) elRotulo.textContent = t.faixa ? t.faixa.rotulo : '';
    chip.title =
      'Termômetro de ' +
      (typeof rmFormatarMesLabel === 'function' ? rmFormatarMesLabel(yyyymm) : yyyymm) +
      ': ' +
      t.score +
      '/100. Clique para ver o Relatório mensal completo.';
  } catch (erro) {
    console.error('Appliquei - Erro não-crítico ao atualizar o termômetro do mês:', erro);
  }
}

// Abre o Relatório mensal já no mês que o Controle está exibindo. Vai pelo
// botão da barra lateral (e não por mudarAba direto) porque mudarAba usa
// e.currentTarget para marcar o item ativo do menu — mesmo caminho de
// ppNavegarPara.
function abrirRelatorioDoMesVisao() {
  const seletor = document.getElementById('rmSeletorMes');
  if (seletor) seletor.value = visaoAno + '-' + String(visaoMes + 1).padStart(2, '0');
  if (typeof ppNavegarPara === 'function' && ppNavegarPara('relatorio_mensal')) return;
  const botoes = document.querySelectorAll('.menu-btn');
  for (let i = 0; i < botoes.length; i++) {
    if ((botoes[i].getAttribute('onclick') || '').indexOf("'relatorio_mensal'") !== -1) {
      botoes[i].click();
      return;
    }
  }
}

// Estado do alerta de cartão (pura/testável). Recebe o total da fatura do mês e
// a lista de cartões ATIVOS (arquivados não entram, p/ não inflar o limite e
// mascarar o estouro). Devolve o limite somado, o % usado e, se estourou, quanto
// passou — em R$ e em %.
function calcularEstadoAlertaCartao(totCartao, cartoesAtivosLista) {
  const limite = (cartoesAtivosLista || []).reduce(
    (sum, c) => sum + (Number(c && c.limite) || 0),
    0
  );
  const total = Number(totCartao) || 0;
  if (limite <= 0) {
    return { limite: 0, perc: 0, estourou: false, extrapolouReais: 0, extrapolouPerc: 0 };
  }
  const perc = (total / limite) * 100;
  const estourou = perc > 100;
  return {
    limite,
    perc,
    estourou,
    extrapolouReais: estourou ? total - limite : 0,
    extrapolouPerc: estourou ? ((total - limite) / limite) * 100 : 0,
  };
}

function atualizarTelaControle() {
  // O histórico de preços da renda variável NÃO é mais usado nesta tela — a
  // linha "Rendimento acumulado" saiu da DRE. A carga continua aqui porque
  // este é o ÚNICO ponto do app que a dispara, e quem consome o histórico é o
  // gráfico de evolução de Meus investimentos (rendPrecoEm, em
  // appliquei-aba1-charts.js): sem ele, a posição de março volta a ser valorada
  // pela cotação de hoje e a barra nasce com o ganho do período embutido.
  // Pedir daqui em vez de no boot cobre quem registra o primeiro investimento
  // com o app já aberto; a função é idempotente e só vai à rede uma vez por
  // ticker, por sessão.
  //
  // O re-render em rendAoAtualizar saiu junto com a linha: não há mais nada no
  // Controle que dependa do histórico, e redesenhar a tela inteira quando ele
  // chega deixou de ter função.
  if (typeof rendCarregarHistorico === 'function') rendCarregarHistorico();
  // Garante que despesas variáveis com vencimento futuro não fiquem "pagas"
  // (cobre edição de data e qualquer caminho, além do carregamento inicial).
  normalizarDespesasProgramadas();
  const mesFormatado = (visaoMes + 1).toString().padStart(2, '0');
  document.getElementById('inputMesAnoVisao').value = `${visaoAno}-${mesFormatado}`;
  // O mês por extenso, em português: o texto do <input type="month"> segue o
  // idioma do aparelho e no celular mostrava só "October".
  const lblMes = document.getElementById('lblMesVisao');
  if (lblMes) {
    const nome = FATURA_MESES[visaoMes];
    lblMes.textContent = nome.charAt(0).toUpperCase() + nome.slice(1) + ' ' + visaoAno;
  }
  const nomeMeses = [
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
  document.getElementById('lblMesExtrato').innerText = `(${nomeMeses[visaoMes]} ${visaoAno})`;
  atualizarBannerSaldoMesAnterior(visaoMes, visaoAno);
  // O termômetro acompanha o mês em exibição, e não o mês corrente: navegar
  // para agosto e continuar vendo o score de setembro seria mentira.
  atualizarTermometroControle(visaoMes, visaoAno);

  const listaExtrato = document.getElementById('extratoUnificado');
  let htmlExtrato = '';

  const theadDRE = document.getElementById('cabecalhoDRE');
  const tbodyDRE = document.getElementById('corpoTabelaDRE');

  // AGENDA E ALERTA DE VENCIMENTOS
  const painelVenc = document.getElementById('painelVencimentos');
  const containerVenc = document.getElementById('listaVencimentosContainer');
  const bannerAlertaHoje = document.getElementById('alertaVencimentoHoje');
  const bannerAlertaAtraso = document.getElementById('alertaContaVencida');

  containerVenc.innerHTML = '';
  let qtdVencimentos = 0,
    totalVencimentos = 0,
    temVencimentoHoje = false,
    temContaVencida = false;

  const hojeObj = new Date();
  const hojeStr = `${hojeObj.getFullYear()}-${String(hojeObj.getMonth() + 1).padStart(2, '0')}-${String(hojeObj.getDate()).padStart(2, '0')}`;

  // Filtro robusto: usa o mês/ano efetivo de dataVencimento (não a competência),
  // mais as atrasadas de meses anteriores (ver vencimentosDoPainel).
  const mesVisaoStr = `${visaoAno}-${String(visaoMes + 1).padStart(2, '0')}`;
  let contasComVencimento = vencimentosDoPainel(transacoes, mesVisaoStr, hojeStr);
  // Ordena por string YYYY-MM-DD (sem timezone) — sempre ascendente
  contasComVencimento.sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento));

  // Separa cartão de crédito do restante e agrupa por (cartaoId + dataVencimento)
  const naoCartao = contasComVencimento.filter((t) => t.categoria !== 'cartao_credito');
  const cartao = contasComVencimento.filter((t) => t.categoria === 'cartao_credito');
  const grupos = {};
  cartao.forEach((t) => {
    const key = `${t.cartaoId || 'sem'}__${t.dataVencimento}`;
    if (!grupos[key])
      grupos[key] = { cartaoId: t.cartaoId, dataVencimento: t.dataVencimento, itens: [], total: 0 };
    grupos[key].itens.push(t);
    grupos[key].total += t.valor;
  });

  // Combina não-cartão e grupos consolidados, ordenados por dataVencimento
  const itensRender = [
    ...naoCartao.map((t) => ({ tipo: 'individual', dataVencimento: t.dataVencimento, conta: t })),
    ...Object.values(grupos).map((g) => ({
      tipo: 'cartao',
      dataVencimento: g.dataVencimento,
      grupo: g,
    })),
  ];
  itensRender.sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento));
  renderFaltaPagar(itensRender, hojeStr);

  const renderEstadoVenc = (dataVencimento) => {
    let corBorda = 'var(--cor-borda)',
      corTextoData = 'var(--cor-texto-secundario)',
      badgeAtraso = '';
    if (dataVencimento === hojeStr) {
      corBorda = 'var(--cor-erro)';
      corTextoData = 'var(--cor-erro)';
      temVencimentoHoje = true;
    } else if (dataVencimento < hojeStr) {
      corBorda = 'var(--cor-erro)';
      corTextoData = 'var(--cor-erro)';
      temContaVencida = true;
      badgeAtraso = ` <span style="background: var(--cor-erro); color: white; padding: 1px 5px; border-radius: 4px; font-size: 9px; margin-left: 4px; font-weight:700;">ATRASADO</span>`;
    }
    return { corBorda, corTextoData, badgeAtraso };
  };

  itensRender.forEach((item) => {
    const [, vMes, vDia] = item.dataVencimento.split('-');
    const { corBorda, corTextoData, badgeAtraso } = renderEstadoVenc(item.dataVencimento);
    // Atrasada de outro mês: só o dia ("12") faria parecer que vence este mês.
    const mesOutro = !item.dataVencimento.startsWith(mesVisaoStr)
      ? `<small class="venc-mes">${ctrlMesCurto(Number(vMes) - 1, 2000)}</small>`
      : '';

    if (item.tipo === 'individual') {
      const conta = item.conta;
      const obsIcone = conta.obs
        ? ` <i class="ph ph-note-pencil" title="${conta.obs.replace(/"/g, '&quot;')}" style="color:var(--cor-info);font-size:11px;cursor:help;"></i>`
        : '';
      containerVenc.innerHTML += `
                <div class="venc-card" style="border-color:${corBorda}">
                    <div class="venc-day" style="color:${corTextoData}">${vDia}${mesOutro}</div>
                    <div style="flex:1;min-width:0;">
                        <div class="venc-name" title="${String(conta.descricao || '').replace(/"/g, '&quot;')}">${conta.descricao}${obsIcone}${badgeAtraso}</div>
                        <div class="venc-val">${formatarMoeda(conta.valor)}</div>
                    </div>
                    <div class="venc-badge" id="acao-pagar-card-${conta.id}">
                        <button onclick="prepararPagamento('${conta.id}', 'card')" class="btn-secundario" style="padding:5px 10px;font-size:11px;border-color:var(--cor-primaria);color:var(--cor-primaria);">
                            <i class="ph-bold ph-check"></i> Pagar
                        </button>
                    </div>
                </div>`;
      qtdVencimentos++;
      totalVencimentos += Number(conta.valor) || 0;
    } else {
      const g = item.grupo;
      const cartaoInfo = obterCartao(g.cartaoId);
      const nomeCartao = cartaoInfo ? cartaoInfo.nome : 'Cartão';
      const grupoKey = `${g.cartaoId || 'sem'}_${g.dataVencimento}`;
      const qtdLanc = g.itens.length;
      containerVenc.innerHTML += `
                <div class="venc-card venc-card-grupo" style="border-color:${corBorda};border-left:4px solid var(--cor-cartao);cursor:pointer;" onclick="abrirModalGrupoCartao('${grupoKey}')">
                    <div class="venc-day" style="color:${corTextoData}">${vDia}${mesOutro}</div>
                    <div style="flex:1;min-width:0;">
                        <div class="venc-name"><i class="ph-fill ph-credit-card" style="color:var(--cor-cartao);font-size:11px;"></i> ${nomeCartao}${badgeAtraso}</div>
                        <div class="venc-val">${formatarMoeda(g.total)}<span class="venc-meta">${qtdLanc} ${qtdLanc === 1 ? 'lançamento' : 'lançamentos'}</span></div>
                    </div>
                    <div class="venc-badge">
                        <button onclick="event.stopPropagation(); baixarGrupoCartao('${grupoKey}')" class="btn-secundario" style="padding:4px 8px;font-size:10.5px;border-color:var(--cor-primaria);color:var(--cor-primaria);">
                            <i class="ph-bold ph-check"></i> Pagar
                        </button>
                    </div>
                </div>`;
      qtdVencimentos++;
      totalVencimentos += Number(g.total) || 0;
    }
  });

  // Guarda mapa de grupos para uso nas funções de toggle/baixar
  window._gruposCartaoVenc = {};
  Object.entries(grupos).forEach(([k, g]) => {
    window._gruposCartaoVenc[`${g.cartaoId || 'sem'}_${g.dataVencimento}`] = g;
  });

  painelVenc.style.display = qtdVencimentos > 0 ? 'block' : 'none';
  const daquiUmaSemana = new Date(hojeObj.getFullYear(), hojeObj.getMonth(), hojeObj.getDate() + 7);
  const semanaStr = `${daquiUmaSemana.getFullYear()}-${String(daquiUmaSemana.getMonth() + 1).padStart(2, '0')}-${String(daquiUmaSemana.getDate()).padStart(2, '0')}`;
  atualizarCabecalhoVencimentos({
    qtd: qtdVencimentos,
    total: totalVencimentos,
    temHoje: temVencimentoHoje,
    temAtraso: temContaVencida,
    temSemana: contasComVencimento.some(
      (t) => t.dataVencimento >= hojeStr && t.dataVencimento <= semanaStr
    ),
  });
  if (bannerAlertaHoje) bannerAlertaHoje.style.display = temVencimentoHoje ? 'flex' : 'none';
  if (bannerAlertaAtraso) {
    bannerAlertaAtraso.style.display = temContaVencida ? 'flex' : 'none';
    if (temContaVencida) {
      const vencidas = itensRender.filter((it) => it.dataVencimento < hojeStr);
      const nomeDe = (it) =>
        it.tipo === 'cartao'
          ? 'Fatura ' +
            ((cartoes.find((c) => c.id === it.grupo.cartaoId) || {}).nome || 'do cartão')
          : it.conta.descricao || 'Conta';
      const valorDe = (it) => (it.tipo === 'cartao' ? it.grupo.total : Number(it.conta.valor) || 0);
      const ddmm = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
      const soma = vencidas.reduce((a, it) => a + valorDe(it), 0);
      const texto =
        vencidas.length === 1
          ? '<strong>1 conta vencida:</strong> ' +
            escaparHtmlAtivo(nomeDe(vencidas[0])) +
            ', <span class="valor-mascarado">' +
            formatarMoeda(soma) +
            '</span>, venceu em ' +
            ddmm(vencidas[0].dataVencimento) +
            '.'
          : '<strong>' +
            vencidas.length +
            ' contas vencidas</strong>, somando <span class="valor-mascarado">' +
            formatarMoeda(soma) +
            '</span>. A mais antiga venceu em ' +
            ddmm(vencidas[0].dataVencimento) +
            '.';
      bannerAlertaAtraso.innerHTML =
        '<i class="ph-fill ph-warning-octagon"></i><span>' +
        texto +
        '</span><button type="button" class="alert-acao" onclick="ctlIrParaFaltaPagar()">Ver e pagar</button>';
    }
  }

  // Sonho tem totalizador PRÓPRIO. Guardar o aporte de uma meta junto das
  // despesas dizia que poupar é gastar: a pessoa via "Total de despesas" subir
  // no mês em que se comportou melhor. O dinheiro sai do caixa igual — por isso
  // continua sendo subtraído do saldo livre, logo abaixo —, mas sai para ela
  // mesma, e o número que responde "quanto consumi" não pode contar isso.
  let totRec = 0,
    totDesp = 0,
    totCartao = 0,
    totInv = 0,
    totSonho = 0;
  const nomesCat = {
    receita: 'Receita',
    dividendo: 'Dividendo',
    resgate_investimento: 'Resgate',
    despesa_fixa: 'Desp. Fixa',
    despesa_variavel: 'Desp. Variável',
    cartao_credito: 'C. Crédito',
    investimento_fixo: 'Inv. Fixo',
    investimento_variavel: 'Inv. Variável',
    sonho: '⭐ Sonho',
  };

  // A ORDEM e o AGRUPAMENTO (por dia, com a fatura do cartão numa linha só)
  // saem de extratoAgrupar, mais abaixo; aqui só se monta cada linha.
  const doMes = transacoes.filter((t) => t.mes === visaoMes && t.ano === visaoAno);

  // Categorias presentes no mês, para os chips do sub-filtro.
  const catsDoMes = new Map();
  // Contas e cartões presentes no mês, para o filtro de origem.
  const origensDoMes = new Map();
  // HTML de cada lançamento, pelo id — o agrupamento decide onde ele entra.
  const htmlPorId = new Map();

  doMes.forEach((t) => {
    {
      // Fase 3B: as pernas de transferência (origem do aporte) são plumbing de
      // caixa — aparecem no Meu Patrimônio (por instituição), não no extrato/DRE
      // mensal. Sem isto, o aporte apareceria 2x (ativo + perna) e dobraria o KPI.
      if (t.categoria === 'transferencia_saida' || t.categoria === 'transferencia_entrada') return;
      let iconFixo =
        t.groupId && t.categoria !== 'cartao_credito'
          ? ' <i class="ph ph-arrows-clockwise" title="Recorrente"></i>'
          : '';
      let iconFixoCartao = t.cartaoFixoMensal
        ? ' <i class="ph ph-repeat" title="Fixo mensal no cartão" style="color:var(--cor-cartao);"></i>'
        : '';
      let iconObs = t.obs
        ? ` <i class="ph ph-note-pencil" title="${t.obs.replace(/"/g, '&quot;')}" style="color:var(--cor-info);cursor:help;"></i>`
        : '';
      let vencimentoHtml = '';
      if (t.dataVencimento) {
        let [vAno, vMes, vDia] = t.dataVencimento.split('-');
        if (t.pago) {
          // A data do pagamento quando ela não é a do vencimento — é o que
          // explica a linha estar num dia diferente do que a conta vencia.
          const diaPago =
            typeof appliqueiDiaDoPagamento === 'function' ? appliqueiDiaDoPagamento(t) : null;
          const quando =
            diaPago && diaPago !== t.dataVencimento
              ? ' ' + diaPago.slice(8, 10) + '/' + diaPago.slice(5, 7)
              : '';
          vencimentoHtml = ` <span style="color: var(--cor-primaria); font-size: 10px; margin-left: 5px; font-weight: 600;"><i class="ph-bold ph-check"></i> Pago${quando}</span>`;
        } else if (t.dataVencimento === hojeStr) {
          vencimentoHtml = ` <span style="color: var(--cor-erro); font-weight: 700; background: var(--cor-bg-erro); padding: 2px 6px; border-radius: 4px; font-size: 10px; margin-left: 5px;"><i class="ph-fill ph-warning-circle"></i> HOJE</span>`;
        } else if (t.dataVencimento < hojeStr) {
          vencimentoHtml = ` <span style="color: var(--cor-erro); font-size: 10px; margin-left: 5px; font-weight: 600;"><i class="ph-bold ph-warning"></i> Atrasado</span>`;
        } else {
          vencimentoHtml = ` <span style="color: #94a3b8; font-size: 10px; margin-left: 5px;">• Vence: ${vDia}/${vMes}</span>`;
        }
      }

      // Compra no cartão aparece DENTRO da linha da fatura: cartão, tipo e
      // vencimento já estão no cabeçalho dela; repetir em cada compra é ruído.
      const dentroDaFatura = t.categoria === 'cartao_credito' && !!t.cartaoId;
      let nomeCartaoExtrato = '';
      if (t.categoria === 'cartao_credito' && t.cartaoId) {
        const c = obterCartao(t.cartaoId);
        if (c) nomeCartaoExtrato = ` • ${c.nome}`;
      }
      const catDespExtrato = t.categoriaDespesa
        ? ` <span style="font-size:10.5px;background:var(--cor-superficie);border:1px solid var(--cor-borda);border-radius:6px;padding:1px 6px;color:var(--cor-texto-secundario);">${rotuloCategoriaDespesa(t.categoriaDespesa)}</span>`
        : '';
      // A categoria do sub-filtro: para despesa é a categoria de gasto que o
      // usuário escolheu; para o resto (receita, dividendo, aporte) o próprio
      // tipo já é a melhor etiqueta que existe.
      const catFiltro = t.categoriaDespesa || 'tipo:' + t.categoria;
      const catRotulo = t.categoriaDespesa
        ? rotuloCategoriaDespesa(t.categoriaDespesa)
        : nomesCat[t.categoria] || 'Outros';
      const acc = catsDoMes.get(catFiltro) || { rotulo: catRotulo, total: 0, qtd: 0 };
      acc.total += t.valor || 0;
      acc.qtd++;
      catsDoMes.set(catFiltro, acc);

      // O tipo classifica o item para as abas do topo (Entradas / Saídas /
      // Cartão / Investimentos), que antes escondiam a caixa inteira.
      const tipoFiltro =
        t.categoria === 'receita' ||
        t.categoria === 'dividendo' ||
        t.categoria === 'resgate_investimento'
          ? 'receita'
          : t.categoria === 'despesa_fixa' || t.categoria === 'despesa_variavel'
            ? 'despesa'
            : t.categoria === 'cartao_credito'
              ? 'cartao'
              : t.categoria === 'sonho'
                ? 'sonho'
                : 'investimento';

      // De onde o dinheiro saiu (ou para onde entrou): o cartão, a conta, ou
      // o nome de banco digitado nos lançamentos antigos.
      const origem = extratoOrigemDe(t);
      if (!origensDoMes.has(origem.chave)) origensDoMes.set(origem.chave, origem.rotulo);
      // Fixo (conta fixa, parcela, assinatura) ou variável, com a mesma regra
      // de "Contas fixas" em Para onde foi; e o aporte feito direto na
      // corretora, que não saiu do caixa e não entra no "guardou" do mês.
      const fixoAttr =
        tipoFiltro === 'despesa' || tipoFiltro === 'cartao'
          ? ` data-ext-fixo="${lancamentoComprometido(t) ? 'fixo' : 'variavel'}"`
          : '';
      const externoAttr = cfEhAporteExterno(t) ? ' data-ext-externo="1"' : '';

      let itemHtml = `
            <div class="extrato-item" data-ext-tipo="${tipoFiltro}"${fixoAttr}${externoAttr} data-ext-cat="${catFiltro.replace(/"/g, '&quot;')}" data-ext-origem="${origem.chave.replace(/"/g, '&quot;')}" data-ext-busca="${extratoNormalizarBusca(t.descricao).replace(/"/g, '&quot;')}" data-ext-valor="${(tipoFiltro === 'receita' ? 1 : -1) * (Number(t.valor) || 0)}" data-ext-desc="${(typeof insightsNormalizarDescricao === 'function' ? insightsNormalizarDescricao(t.descricao) : '').replace(/"/g, '&quot;')}">
                <span class="ext-ico" aria-hidden="true"><i class="ph ${ICONE_TIPO_EXTRATO[tipoFiltro] || 'ph-circle'}"></i></span>
                <div class="ext-corpo">
                    <span class="desc">${t.descricao}${iconFixo}${iconFixoCartao}${iconObs}</span>
                    <span class="cat">${dentroDaFatura ? (t.categoriaDespesa ? rotuloCategoriaDespesa(t.categoriaDespesa) : 'Compra no cartão') + (t.pago ? vencimentoHtml : '') : (nomesCat[t.categoria] || 'Outros') + nomeCartaoExtrato + catDespExtrato + vencimentoHtml}</span>
                </div>
                <div style="text-align: right;">
                    <span class="valor">${formatarMoeda(t.valor)}</span>
                    <div style="margin-top: 4px; display: flex; justify-content: flex-end; align-items: center; gap: 8px;" id="acao-pagar-list-${t.id}">
                        ${!t.pago && t.categoria !== 'receita' ? `<button onclick="prepararPagamento('${t.id}', 'list')" style="background:none; border:none; cursor:pointer; color:var(--cor-primaria); font-size:16px;" title="Registrar pagamento" class="ext-acao-pagar"><i class="ph-bold ph-check-circle"></i><span class="ext-acao-rot">Pagar</span></button>` : ''}
                        ${controlePodeReverterPagamento(t) ? `<button onclick="reverterPagamento('${t.id}')" style="background:none; border:none; cursor:pointer; color:var(--cor-texto-mutado); font-size:15px;" title="Desfazer pagamento (voltar para a pagar)"><i class="ph ph-arrow-counter-clockwise"></i></button>` : ''}
                        <button onclick="prepararEdicao('${t.id}')" style="background:none; border:none; cursor:pointer; color:var(--cor-info); font-size:15px;" title="Editar"><i class="ph ph-pencil-simple"></i></button>
                        <button onclick="deletarTransacao('${t.id}')" style="background:none; border:none; cursor:pointer; color:var(--cor-erro); font-size:15px;" title="Excluir"><i class="ph ph-trash"></i></button>
                    </div>
                </div>
            </div>`;

      if (tipoFiltro === 'receita') totRec += t.valor;
      else if (tipoFiltro === 'despesa') totDesp += t.valor;
      else if (tipoFiltro === 'cartao') totCartao += t.valor;
      else if (tipoFiltro === 'sonho') totSonho += t.valor;
      else totInv += t.valor;
      htmlPorId.set(t.id, itemHtml);
    }
  });

  htmlExtrato = extratoMontarHtml(
    extratoAgrupar(
      doMes.filter((t) => htmlPorId.has(t.id)),
      extratoOrdem,
      visaoMes,
      visaoAno
    ),
    htmlPorId
  );
  listaExtrato.innerHTML = htmlExtrato;
  renderizarOrigensExtrato(origensDoMes);
  renderizarChipsCategoriaExtrato(catsDoMes);
  aplicarFiltrosExtrato();

  document.getElementById('totalColReceitas').innerText = formatarMoeda(totRec);
  document.getElementById('totalColDespesas').innerText = formatarMoeda(totDesp);
  document.getElementById('totalColCartao').innerText = formatarMoeda(totCartao);
  document.getElementById('totalColInv').innerText = formatarMoeda(totInv);
  const colSonho = document.getElementById('totalColSonhos');
  if (colSonho) colSonho.innerText = formatarMoeda(totSonho);
  // No celular os mesmos totais viram "entrou / gastou / guardou".
  if (typeof mobRenderExtratoResumo === 'function')
    mobRenderExtratoResumo({
      receitas: totRec,
      despesas: totDesp,
      cartao: totCartao,
      investido: totInv,
      sonhos: totSonho,
    });

  // KPI cards do topo — investimentos/cartão/despesa têm cards próprios e
  // todos são deduzidos da receita para compor o saldo livre.
  const kpiRec = document.getElementById('kpiReceitaMes');
  const kpiDesp = document.getElementById('kpiDespesasMes');
  const kpiCart = document.getElementById('kpiCartaoMes');
  const kpiInv = document.getElementById('kpiInvestimentosMes');
  const kpiSonho = document.getElementById('kpiSonhosMes');
  const kpiSaldo = document.getElementById('kpiSaldoLivre');
  const lblCarregado = document.getElementById('lblSaldoCarregado');
  const saldoCarregado = obterSaldoCarregadoParaMes(visaoMes, visaoAno);
  if (kpiRec) kpiRec.innerText = formatarMoeda(totRec);
  if (kpiDesp) kpiDesp.innerText = formatarMoeda(totDesp);
  if (kpiCart) kpiCart.innerText = formatarMoeda(totCartao);
  if (kpiInv) kpiInv.innerText = formatarMoeda(totInv);
  if (kpiSonho) kpiSonho.innerText = formatarMoeda(totSonho);
  // `- totSonho` explícito: ele saiu de totDesp e sem esta parcela o saldo
  // livre subiria pelo valor guardado no mês — o app diria que sobrou o que
  // já foi reservado para a meta.
  const saldoLivre = totRec - totDesp - totCartao - totInv - totSonho + saldoCarregado;
  // O número grande é a sobra do MÊS (o que entrou menos o que sai nele). A
  // acumulada — com o que sobrou dos meses anteriores — vira o selo ao lado:
  // ela só cresce e escondia um mês ruim atrás de meses bons. É o mesmo
  // número que o celular chama de "Sobra acumulada".
  const sobraMes = saldoLivre - saldoCarregado;
  if (kpiSaldo) {
    kpiSaldo.innerText = formatarMoeda(sobraMes);
    kpiSaldo.style.color = sobraMes >= 0 ? 'var(--cor-primaria)' : 'var(--cor-erro)';
  }
  const rotSobra = document.getElementById('kpiSobraRotulo');
  if (rotSobra) {
    const nomeMes = new Date(visaoAno, visaoMes, 1).toLocaleDateString('pt-BR', { month: 'long' });
    rotSobra.innerText = 'Sobra de ' + nomeMes;
  }
  pintarResumoDaSobra({
    mes: visaoMes,
    ano: visaoAno,
    entrou: totRec,
    saidas: totDesp + totCartao + totInv + totSonho,
    carregado: saldoCarregado,
    acumulada: saldoLivre,
  });
  if (lblCarregado) {
    if (saldoCarregado !== 0) {
      lblCarregado.style.display = 'inline';
      lblCarregado.innerText = `Acumulada ${formatarMoeda(saldoLivre)}`;
      lblCarregado.title =
        'Com ' + formatarMoeda(saldoCarregado) + ' que sobraram até o mês anterior';
    } else {
      lblCarregado.style.display = 'none';
    }
  }
  atualizarKpiSaldoEmConta(visaoMes, visaoAno);
  // Os mesmos totais que os cards acabaram de imprimir viram a barra de
  // destino. Passar os números daqui, em vez de recalculá-los lá dentro,
  // garante que a barra e os cards nunca contem histórias diferentes.
  // A barra fala do dinheiro que entrou NESTE mês — a mesma base do "Para
  // onde foi" do celular. Com o carregado dentro, o web dizia "sobrou 85%"
  // e o celular "56%" para o mesmo mês.
  atualizarDestinoDoMes({
    receita: totRec,
    carregado: 0,
    despesas: totDesp,
    cartao: totCartao,
    investimentos: totInv,
    sonhos: totSonho,
  });
  atualizarContextoMiniKpis(visaoMes, visaoAno);

  // ALERTA CARTÃO — usa só cartões ATIVOS. Cartões arquivados (ex.: o "Cartão
  // principal" de 5.000 criado na migração) não devem inflar o limite e mascarar
  // o estouro da fatura.
  const estadoCartao = calcularEstadoAlertaCartao(totCartao, cartoesAtivos());
  const alertaCartao = document.getElementById('alertaCartaoKanban');
  const barCartao = document.getElementById('barCartao');

  if (estadoCartao.limite > 0) {
    if (barCartao) barCartao.style.width = Math.min(100, estadoCartao.perc) + '%';
    if (estadoCartao.estourou) {
      if (barCartao) barCartao.style.background = 'var(--cor-erro)';
      const txtAlerta = document.getElementById('txtAlertaCartao');
      if (txtAlerta)
        txtAlerta.innerHTML = `Fatura estourou em ${estadoCartao.extrapolouPerc.toFixed(1)}% — passou ${formatarMoeda(estadoCartao.extrapolouReais)} do limite.`;
      if (alertaCartao) alertaCartao.style.display = 'flex';
    } else {
      if (barCartao) barCartao.style.background = 'var(--cor-cartao)';
      if (alertaCartao) alertaCartao.style.display = 'none';
    }
  } else {
    if (barCartao) barCartao.style.width = '0%';
    if (alertaCartao) alertaCartao.style.display = 'none';
  }

  renderGastosPorCategoria(visaoMes, visaoAno);

  // GRÁFICO BARRAS (escondido no web; alimenta o "Para onde foi" do celular)
  let rPizza = calcularResumoMes(visaoMes, visaoAno);
  if (chartComposicao) chartComposicao.destroy();
  let vSobra =
    rPizza.receita +
    rPizza.resgate -
    rPizza.cartao -
    rPizza.despFixa -
    rPizza.despVar -
    (rPizza.invFixo + rPizza.invVar) -
    rPizza.sonho;
  let somaParaGrafico =
    rPizza.receita +
    rPizza.resgate +
    rPizza.cartao +
    rPizza.despFixa +
    rPizza.despVar +
    rPizza.invFixo +
    rPizza.invVar +
    rPizza.sonho;

  // As mesmas barras alimentam o "Para onde foi" do celular.
  let dadosComposicao = null;
  if (somaParaGrafico > 0) {
    document.getElementById('legendaPizzaVazia').style.display = 'none';
    const ctx = document.getElementById('graficoComposicao').getContext('2d');
    let dadosGrafico;
    if (agrupamentoComposicao === 'despesa') {
      // Despesas quebradas por categoria de despesa, ordenadas da maior p/ menor.
      const mapaCat = calcularDespesasPorCategoria(visaoMes, visaoAno);
      let despesas = Object.keys(mapaCat).map((k) => ({
        label: k === '__sem_categoria__' ? 'Sem categoria' : rotuloCategoriaDespesa(k),
        valor: mapaCat[k],
        slug: k,
      }));
      despesas.sort((a, b) => b.valor - a.valor);
      despesas.forEach((d) => {
        // Cor fixa da categoria: a mesma no plano, nas barras e no celular.
        d.cor = corCategoriaDespesa(d.slug);
      });
      // Barras de referência: Receita (e Resgate, se houver) e Sobra.
      dadosGrafico = [{ label: 'Receita', valor: rPizza.receita, cor: '#10b981' }];
      if (rPizza.resgate > 0)
        dadosGrafico.push({ label: 'Resgate', valor: rPizza.resgate, cor: '#34d399' });
      dadosGrafico = dadosGrafico.concat(despesas);
      dadosGrafico.push({
        label: 'Sobra',
        valor: vSobra,
        cor: vSobra >= 0 ? '#10b981' : '#e11d48',
      });
    } else {
      dadosGrafico = [
        { label: 'Receita', valor: rPizza.receita, cor: '#10b981', tipo: 'receita' },
        { label: 'Resgate', valor: rPizza.resgate, cor: '#34d399', tipo: 'receita' },
        { label: 'Cartão', valor: rPizza.cartao, cor: '#f59e0b', tipo: 'cartao' },
        { label: 'Fixa', valor: rPizza.despFixa, cor: '#f97316', tipo: 'despesa' },
        { label: 'Var.', valor: rPizza.despVar, cor: '#e11d48', tipo: 'despesa' },
        {
          label: 'Aportes Mês',
          valor: rPizza.invFixo + rPizza.invVar,
          cor: '#2563eb',
          tipo: 'investimento',
        },
        { label: 'Sonhos', valor: rPizza.sonho, cor: '#7c3aed', tipo: 'sonho' },
      ];
      dadosGrafico.sort((a, b) => b.valor - a.valor);
      dadosGrafico.push({
        label: 'Sobra',
        valor: vSobra,
        cor: vSobra >= 0 ? '#10b981' : '#e11d48',
      });
    }

    dadosComposicao = dadosGrafico;

    // Altura adaptativa: a visão por categoria de despesa pode ter mais barras.
    const contGrafico = document.getElementById('graficoComposicao').parentElement;
    if (contGrafico) contGrafico.style.height = Math.max(180, dadosGrafico.length * 26) + 'px';

    // A folga da direita tem de caber o MAIOR rótulo, e o maior rótulo depende
    // do dinheiro de quem usa o app: "R$ 13.700,00" pede ~72px, e os 60px fixos
    // que estavam aqui cortavam o último dígito — o valor aparecia como
    // "R$ 13.700,0". Com sete dígitos ("R$ 1.234.567,89") faltariam ~50px.
    // Medir com a métrica do próprio canvas resolve para qualquer valor, em
    // qualquer fonte. measureText não depende da transformação do contexto,
    // então basta preservar a fonte anterior.
    ctx.save();
    ctx.font = 'bold 10px ' + ((Chart.defaults.font && Chart.defaults.font.family) || 'sans-serif');
    const larguraMaiorRotulo = dadosGrafico.reduce(
      (mx, d) => (d.valor === 0 ? mx : Math.max(mx, ctx.measureText(formatarMoeda(d.valor)).width)),
      0
    );
    ctx.restore();
    // + o offset do datalabel (4) + respiro para a borda do cartão.
    const folgaRotulos = Math.ceil(larguraMaiorRotulo) + 12;

    chartComposicao = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: dadosGrafico.map((d) => d.label),
        datasets: [
          {
            data: dadosGrafico.map((d) => d.valor),
            backgroundColor: dadosGrafico.map((d) => d.cor),
            borderRadius: 4,
          },
        ],
      },
      options: {
        layout: { padding: { right: folgaRotulos } },
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (context) {
                return ` Total: ${formatarMoeda(context.raw)}`;
              },
            },
          },
          datalabels: {
            color: '#0f172a',
            font: { weight: 'bold', size: 10 },
            anchor: 'end',
            align: 'right',
            offset: 4,
            formatter: (value) => {
              return value === 0 ? null : formatarMoeda(value);
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: {
              callback: function (value) {
                return value >= 1e6
                  ? 'R$ ' + (value / 1e6).toFixed(1) + 'M'
                  : value >= 1e3
                    ? 'R$ ' + (value / 1e3).toFixed(0) + 'k'
                    : formatarMoeda(value);
              },
            },
          },
          y: { grid: { display: false } },
        },
      },
    });
  } else {
    document.getElementById('legendaPizzaVazia').style.display = 'block';
  }

  // DRE
  // Metas salvas (localStorage), não o campo da tela de Configurações.
  const metas = typeof obterMetas === 'function' ? obterMetas() : { verde: 3000, vermelha: 1000 };
  const metaVerde = metas.verde;
  const metaVermelha = metas.vermelha;

  let inicioMes = visaoMes + offsetMesesDRE;
  let inicioAno = visaoAno;
  while (inicioMes < 0) {
    inicioMes += 12;
    inicioAno--;
  }
  while (inicioMes > 11) {
    inicioMes -= 12;
    inicioAno++;
  }
  const indiceMesAtual = -offsetMesesDRE;

  // Capital aplicado acumulado que já existia ANTES do primeiro mês da janela.
  // Sem isto o acumulado começaria do zero na borda esquerda da tabela e mentiria
  // para quem investe há anos: a DRE mostra 6 meses, não a vida toda.
  const aporteLiquidoAntesDaJanela = aporteLiquidoAcumuladoAte(inicioMes, inicioAno);

  // DRE mensal: o resultado de cada mês é carregado AUTOMATICAMENTE para o mês
  // seguinte (saldo acumulado / running balance). A linha "Saldo do mês anterior"
  // mostra o fechamento herdado; "Resultado do mês" já é o acumulado. Ajustes
  // manuais pontuais são possíveis (botão "Ajustar" no banner / lápis no DRE).
  let labelsMeses = [];
  let dreDados = [];
  for (let i = 0; i < qtdMesesDRE; i++) {
    let m = inicioMes + i;
    let a = inicioAno;
    while (m > 11) {
      m -= 12;
      a++;
    }
    let r = calcularResumoMes(m, a);
    let despesas = r.despFixa + r.despVar + r.cartao;
    const saldoCarregadoMes =
      typeof obterSaldoCarregadoParaMes === 'function' ? obterSaldoCarregadoParaMes(m, a) : 0;
    const resultadoMes =
      r.receita + r.resgate - despesas - (r.invFixo + r.invVar) - r.sonho + saldoCarregadoMes;
    dreDados.push({
      mes: m,
      ano: a,
      receita: r.receita,
      resgate: r.resgate,
      invFixo: r.invFixo,
      invVar: r.invVar,
      invExterno: r.invExterno || 0,
      sonho: r.sonho,
      despesas: despesas,
      saldoAcumulado: resultadoMes,
      saldoCarregado: saldoCarregadoMes,
    });
    labelsMeses.push(`${nomeMeses[m]}/${a.toString().slice(-2)}`);
  }

  let htmlThead = `<tr><th class="coluna-fixa" style="min-width: 240px;">Demonstrativo contábil</th>`;
  labelsMeses.forEach((lbl, index) => {
    htmlThead += `<th style="text-align: right; min-width: 120px; ${index === indiceMesAtual ? 'background-color: var(--cor-bg-info);' : ''}">${lbl}</th>`;
  });
  htmlThead += `</tr>`;
  theadDRE.innerHTML = htmlThead;

  let htmlLinhas = '';
  htmlLinhas += `<tr><td class="coluna-fixa" style="font-weight: 600; background: var(--cor-branco);">Receita total</td>`;
  dreDados.forEach((d, i) => {
    htmlLinhas += `<td style="text-align: right; color: var(--tinta-verde); font-weight: 600; ${i === indiceMesAtual ? 'background-color: var(--dre-destaque);' : ''}">${formatarMoeda(d.receita)}</td>`;
  });
  htmlLinhas += `</tr>`;

  htmlLinhas += `<tr><td class="coluna-fixa" style="font-weight: 600; background: var(--cor-branco);">Resgates (venda de ativos)</td>`;
  dreDados.forEach((d, i) => {
    htmlLinhas += `<td style="text-align: right; color: var(--tinta-verde); font-weight: 600; ${i === indiceMesAtual ? 'background-color: var(--dre-destaque);' : ''}">${formatarMoeda(d.resgate)}</td>`;
  });
  htmlLinhas += `</tr>`;

  htmlLinhas += `<tr><td class="coluna-fixa" style="font-weight: 600; background: var(--cor-branco);">Investimento (renda fixa)</td>`;
  dreDados.forEach((d, i) => {
    htmlLinhas += `<td style="text-align: right; color: var(--tinta-azul); font-weight: 600; ${i === indiceMesAtual ? 'background-color: var(--dre-destaque);' : ''}">${d.invFixo > 0 ? '-' + formatarMoeda(d.invFixo) : 'R$ 0,00'}</td>`;
  });
  htmlLinhas += `</tr>`;

  htmlLinhas += `<tr><td class="coluna-fixa" style="font-weight: 600; background: var(--cor-branco);">Investimento (renda variável)</td>`;
  dreDados.forEach((d, i) => {
    htmlLinhas += `<td style="text-align: right; color: var(--tinta-azul); font-weight: 600; ${i === indiceMesAtual ? 'background-color: var(--dre-destaque);' : ''}">${d.invVar > 0 ? '-' + formatarMoeda(d.invVar) : 'R$ 0,00'}</td>`;
  });
  htmlLinhas += `</tr>`;

  // Aporte externo: entra no capital aplicado, mas NÃO saiu do caixa — por isso
  // vem sem o sinal de menos das linhas acima e não entra no "Resultado do mês".
  // Só aparece quando existe: para quem nunca usou a origem, é ruído.
  const algumExterno = dreDados.some((d) => (d.invExterno || 0) > 0.005);
  if (algumExterno) {
    htmlLinhas += `<tr><td class="coluna-fixa" style="font-weight: 600; background: var(--cor-branco);" title="Aporte feito com dinheiro de fora do app: soma no capital aplicado, mas não sai de nenhuma conta — por isso não desconta do resultado do mês.">Aporte externo (fora do caixa)</td>`;
    dreDados.forEach((d, i) => {
      const v = d.invExterno || 0;
      htmlLinhas += `<td style="text-align: right; color: var(--cor-texto-mutado); font-weight: 600; ${i === indiceMesAtual ? 'background-color: var(--dre-destaque);' : ''}">${v > 0.005 ? formatarMoeda(v) : 'R$ 0,00'}</td>`;
    });
    htmlLinhas += `</tr>`;
  }

  htmlLinhas += `<tr><td class="coluna-fixa" style="font-weight: 600; background: var(--cor-branco);">Sonhos (separado p/ metas)</td>`;
  dreDados.forEach((d, i) => {
    htmlLinhas += `<td style="text-align: right; color: var(--tinta-roxo); font-weight: 600; ${i === indiceMesAtual ? 'background-color: var(--dre-destaque);' : ''}">${d.sonho > 0 ? '-' + formatarMoeda(d.sonho) : 'R$ 0,00'}</td>`;
  });
  htmlLinhas += `</tr>`;

  htmlLinhas += `<tr><td class="coluna-fixa" style="font-weight: 600; background: var(--cor-branco);">Despesas consumidas</td>`;
  dreDados.forEach((d, i) => {
    htmlLinhas += `<td style="text-align: right; color: var(--tinta-vermelho); font-weight: 600; ${i === indiceMesAtual ? 'background-color: var(--dre-destaque);' : ''}">${d.despesas > 0 ? '-' + formatarMoeda(d.despesas) : 'R$ 0,00'}</td>`;
  });
  htmlLinhas += `</tr>`;

  // Linha fixa: saldo do mês anterior carregado automaticamente (running balance).
  // Cor própria (roxo) p/ destacar que é herdado, não gerado no mês. O lápis no
  // mês em foco permite um ajuste manual pontual.
  const algumCarregado = dreDados.some((d) => Math.abs(d.saldoCarregado || 0) > 0.005);
  if (algumCarregado) {
    htmlLinhas += `<tr style="background:rgba(124,58,237,0.05);"><td class="coluna-fixa" style="font-weight: 600; background: rgba(124,58,237,0.07); color:var(--tinta-roxo);" title="Resultado do mês anterior, carregado automaticamente">↳ Saldo do mês anterior</td>`;
    dreDados.forEach((d, i) => {
      const v = d.saldoCarregado || 0;
      const cor = v >= 0 ? 'var(--tinta-roxo)' : 'var(--tinta-vermelho)';
      const lapis =
        i === indiceMesAtual
          ? ` <i class="ph ph-pencil-simple" title="Ajustar saldo trazido" style="cursor:pointer;color:var(--tinta-roxo);font-size:12px;" onclick="editarSaldoMesAnterior(${d.mes},${d.ano})"></i>`
          : '';
      htmlLinhas += `<td style="text-align: right; color: ${cor}; font-weight: 600; ${i === indiceMesAtual ? 'background-color: var(--dre-destaque);' : ''}">${Math.abs(v) > 0.005 ? formatarMoeda(v) : '—'}${lapis}</td>`;
    });
    htmlLinhas += `</tr>`;
  }

  htmlLinhas += `<tr class="linha-liquida"><td class="coluna-fixa" style="font-weight: 700; background: var(--cor-bg-primaria);" title="Resultado acumulado — inclui o saldo carregado do mês anterior.">Resultado do mês</td>`;
  dreDados.forEach((d, i) => {
    // Classe de meta (4.1): a cor é aplicada por CLASSE para vencer a regra
    // `.linha-liquida td { color: ... !important }` da folha de estilos, que
    // antes "engolia" o vermelho aplicado só via style inline.
    let classeMeta = 'dre-meta-neutro';
    let fontW = '600';
    let alertaBadget = '';
    if (d.saldoAcumulado < 0) {
      classeMeta = 'dre-meta-danger';
      fontW = '800';
      alertaBadget = `<br><span style="font-size: 10px; background: var(--cor-erro); color: white; padding: 2px 4px; border-radius: 4px;">NEGATIVO</span>`;
    } else if (d.saldoAcumulado < metaVermelha) {
      classeMeta = 'dre-meta-danger';
      fontW = '700';
    } else if (d.saldoAcumulado >= metaVerde) {
      classeMeta = 'dre-meta-ok';
      fontW = '700';
    }
    htmlLinhas += `<td class="${classeMeta}" style="text-align: right; font-weight: ${fontW}; ${i === indiceMesAtual ? 'background-color: var(--dre-destaque-forte);' : 'background-color: var(--cor-bg-primaria);'}">${formatarMoeda(d.saldoAcumulado)}${alertaBadget}</td>`;
  });
  htmlLinhas += `</tr>`;

  // Investimento acumulado.
  //
  // As linhas acima são FLUXO: quanto entrou e saiu naquele mês. Esta é ESTOQUE
  // — quanto de capital já foi aplicado até o fim daquele mês. Somar as duas
  // coisas na vertical daria um número sem significado, então ela fica abaixo do
  // resultado, com peso visual próprio e sem o sinal de menos das linhas de
  // saída.
  //
  // É aporte LÍQUIDO: aportes menos resgates. Resgatar reduz o capital aplicado,
  // e ignorar isso faria a linha só subir mesmo para quem tirou tudo. Sonhos
  // ficam de fora — é dinheiro separado para meta, não aplicado em ativo.
  //
  // O aporte externo entra aqui (é capital aplicado como qualquer outro), mas
  // não nas linhas de fluxo acima nem no resultado do mês: ele nunca passou
  // pelo caixa. É por isso que ele tem linha própria, sem sinal de menos.
  //
  // Note que é CUSTO DE AQUISIÇÃO, não valor de mercado: rendimento não passa
  // pelo Controle Financeiro. Quanto a carteira vale hoje é a aba Meus
  // investimentos que responde.
  let acumInv = aporteLiquidoAntesDaJanela;
  const acumPorMes = dreDados.map((d) => {
    acumInv += (d.invFixo || 0) + (d.invVar || 0) + (d.invExterno || 0) - (d.resgate || 0);
    return acumInv;
  });
  htmlLinhas += `<tr class="linha-acumulada"><td class="coluna-fixa" title="Quanto você já aplicou, somando os aportes e descontando os resgates, até o fim de cada mês. É o valor investido — o custo de aquisição. O que ele virou está na linha de baixo.">Investimento acumulado</td>`;
  acumPorMes.forEach((v, i) => {
    const delta = v - (i === 0 ? aporteLiquidoAntesDaJanela : acumPorMes[i - 1]);
    const seta =
      Math.abs(delta) < 0.005
        ? ''
        : ` <span class="dre-acum-delta${delta < 0 ? ' neg' : ''}">${delta > 0 ? '+' : '−'}${formatarMoeda(Math.abs(delta)).replace('R$', '').trim()}</span>`;
    htmlLinhas += `<td style="text-align: right; ${i === indiceMesAtual ? 'background-color: var(--dre-destaque-forte);' : ''}">${formatarMoeda(v)}${seta}</td>`;
  });
  htmlLinhas += `</tr>`;

  tbodyDRE.innerHTML = htmlLinhas;

  renderDreBarras({
    meses: dreDados,
    rotulos: labelsMeses,
    indiceAtual: indiceMesAtual,
  });

  // No celular a mesma DRE vira gráfico + cartões por mês (appliquei-mobile.js).
  // Recebe os números já calculados acima: nada é recalculado lá.
  if (typeof mobRenderDRE === 'function')
    mobRenderDRE({
      meses: dreDados,
      rotulos: labelsMeses,
      acumulado: acumPorMes,
      acumuladoInicial: aporteLiquidoAntesDaJanela,
      indiceAtual: indiceMesAtual,
      metaVerde: metaVerde,
      metaVermelha: metaVermelha,
    });

  atualizarTermometro60();

  // O painel de insights fecha o render do Controle. Fica por ÚLTIMO de
  // propósito: ele lê o extrato já desenhado para realçar linhas, e roda
  // sobre o mês em visão — navegar para agosto reanalisa agosto em vez de
  // mostrar a leitura de setembro num mês que não é o dela.
  if (typeof insightsUiRenderizar === 'function') insightsUiRenderizar();
  pintarAvisosNaSaude();

  // Início no celular (appliquei-mobile.js): os mesmos totais dos cards.
  // O mês por tipo (Receitas, Despesas, Cartão, Investimentos, Sonhos).
  const elTipos = document.getElementById('ctlTipos');
  if (elTipos)
    elTipos.innerHTML =
      '<div class="ctl-topo"><h3>O mês por tipo</h3></div>' + ctlTiposHtml(visaoMes, visaoAno);
  if (typeof mobRenderInicio === 'function')
    mobRenderInicio({
      tiposHtml: ctlTiposHtml(visaoMes, visaoAno),
      mes: visaoMes,
      ano: visaoAno,
      saldoLivre: saldoLivre,
      saldoConta: calcularSaldoEmContaDoMes(visaoMes, visaoAno),
      resumo: rPizza,
      sonhos: typeof sonhos !== 'undefined' ? sonhos : [],
      carregado: saldoCarregado,
      carregadoManual: !!(obterMapaSaldoCarregado()[chaveMes(visaoMes, visaoAno)] || {}).manual,
      composicao: { modo: agrupamentoComposicao, itens: dadosComposicao },
      vencimentos: itensRender,
      hojeStr: hojeStr,
    });
}

// ============================================================
// --- Sub-filtro do extrato por categoria ---
// ============================================================
// As abas de cima separam por TIPO (entrada / saída / cartão / investimento).
// Isso responde "o quê", não "no quê" — e "no quê" é a pergunta de quem abre o
// extrato. Os chips saem das categorias que existem NO MÊS, ordenados pelo
// total, então a própria linha já é o ranking de para onde o dinheiro foi.
//
// Os dois filtros se somam: escolher "Saídas" + "Alimentação" mostra a
// interseção. Trocar de mês mantém a categoria escolhida se ela ainda existir;
// se não existir, volta para "Todas" em vez de mostrar uma lista vazia.
var extratoCategoriaAtiva = '';
var extratoTipoAtivo = 'todos';
// Fixo ou variável (só despesas e cartão): a conta do mês, no celular, filtra
// "do que saiu, o que vem todo mês" e "o que dá para mexer". '' = os dois.
var extratoFixoAtivo = '';

// Os VALORES dos chips seguem a aba de cima (e a conta escolhida): em
// "Saídas" eles somam só saídas. Antes somavam o mês inteiro, e "Todas" virava
// receita + despesa — um número que não responde nada, e um chip "Receita"
// aparecia no meio das saídas. Em "Todos", o chip "Todas" fica sem valor pelo
// mesmo motivo; cada categoria continua com o seu (ela é de um tipo só).
// A busca não entra na conta: digitar não deve fazer a linha de chips pular.

/** Totais por categoria para a aba e a conta ativas (pura, testável).
 *  itens: [{ tipo, cat, origem, valor }] (valor com sinal ou não).
 *  Devolve [[cat, total]] do maior para o menor, só com total > 0. */
// O tipo escolhido bate com o do lançamento? Além dos tipos da lista, o
// celular filtra por "saida" (despesa + cartão) e "guarda" (investimento +
// sonho) — os quadrinhos Entra / Sai / Guarda de Lançamentos.
function extratoTipoBate(ativo, tipo) {
  if (!ativo || ativo === 'todos') return true;
  if (ativo === 'saida') return tipo === 'despesa' || tipo === 'cartao';
  if (ativo === 'guarda') return tipo === 'investimento' || tipo === 'sonho';
  return tipo === ativo;
}

function extratoTotaisCategoria(itens, tipo, origem) {
  const tot = new Map();
  (itens || []).forEach((it) => {
    if (!it || !it.cat) return;
    if (!extratoTipoBate(tipo, it.tipo)) return;
    if (origem && it.origem !== origem) return;
    tot.set(it.cat, (tot.get(it.cat) || 0) + Math.abs(Number(it.valor) || 0));
  });
  return Array.from(tot.entries())
    .filter(([, v]) => v > 0.005)
    .sort((a, b) => b[1] - a[1]);
}

function renderizarChipsCategoriaExtrato(mapa) {
  extratoCatsDoMes = mapa;
  aplicarFiltrosExtrato();
}

// Chamada por aplicarFiltrosExtrato, ANTES de filtrar a lista: se a categoria
// escolhida não existe na aba nova, ela volta para "Todas" aqui, em vez de a
// lista ficar vazia.
function desenharChipsCategoriaExtrato() {
  const wrap = document.getElementById('extratoCategorias');
  if (!wrap) return;
  const lista = document.getElementById('extratoUnificado');
  const itens = lista
    ? Array.from(lista.querySelectorAll('.extrato-item:not(.ext-fatura-linha)')).map((el) => ({
        tipo: el.dataset.extTipo,
        cat: el.dataset.extCat,
        origem: el.dataset.extOrigem,
        valor: el.dataset.extValor,
      }))
    : [];
  const cats = extratoTotaisCategoria(itens, extratoTipoAtivo, extratoOrigemAtiva);

  // Um chip só não é filtro — é rótulo. Nesse caso a linha não aparece.
  if (cats.length < 2) {
    wrap.style.display = 'none';
    wrap.innerHTML = '';
    extratoCategoriaAtiva = '';
    return;
  }
  if (extratoCategoriaAtiva && !cats.some(([k]) => k === extratoCategoriaAtiva))
    extratoCategoriaAtiva = '';

  const misturaTipos = !extratoTipoAtivo || extratoTipoAtivo === 'todos';
  const total = cats.reduce((s, [, v]) => s + v, 0);
  let html =
    '<button type="button" class="ext-cat' +
    (extratoCategoriaAtiva ? '' : ' on') +
    '" data-ext-chip="" onclick="filtrarExtratoPorCategoria(\'\')">Todas' +
    (misturaTipos ? '' : '<span class="ext-cat-val">' + formatarMoeda(total) + '</span>') +
    '</button>';
  for (const [slug, v] of cats) {
    const c = extratoCatsDoMes.get(slug);
    html +=
      '<button type="button" class="ext-cat' +
      (extratoCategoriaAtiva === slug ? ' on' : '') +
      '" data-ext-chip="' +
      slug.replace(/"/g, '&quot;') +
      '" onclick="filtrarExtratoPorCategoria(\'' +
      slug.replace(/\\/g, '\\\\').replace(/'/g, "\\'") +
      '\')">' +
      (c ? c.rotulo : slug) +
      '<span class="ext-cat-val">' +
      formatarMoeda(v) +
      '</span></button>';
  }
  // Trocar de aba redesenha a linha; a rolagem lateral fica onde estava.
  const rolagem = wrap.scrollLeft || 0;
  wrap.innerHTML = html;
  wrap.style.display = 'flex';
  if (rolagem) wrap.scrollLeft = rolagem;
}

function filtrarExtratoPorCategoria(slug) {
  extratoCategoriaAtiva = slug === extratoCategoriaAtiva ? '' : slug;
  document.querySelectorAll('#extratoCategorias .ext-cat').forEach((b) => {
    b.classList.toggle('on', (b.dataset.extChip || '') === extratoCategoriaAtiva);
  });
  aplicarFiltrosExtrato();
}

// ---------------------------------------------------------------------------
// Extrato: ordem, dia e fatura
// ---------------------------------------------------------------------------
//
// O extrato ordenava só por VALOR — responde "o que pesou", mas não "o que
// aconteceu no mês". Agora o padrão é por DATA, agrupado por dia com
// subtotal, como o extrato do banco; "maior valor" continua a uma escolha.
//
// O CARTÃO entra como UMA LINHA POR FATURA ("Fatura Nubank · vence 15/10"),
// no dia do vencimento: no extrato por competência a compra no cartão já
// entra no mês da fatura (INV-08), e é como o banco mostra. A linha abre para
// mostrar as compras e leva para a tela de Faturas (appliquei-faturas.js).

// Escolha do usuário, por aparelho: não sincroniza (não é dado financeiro).
var extratoOrdem = (function () {
  try {
    var v = localStorage.getItem('ui_extratoOrdem');
    return v === 'antigos' || v === 'valor' ? v : 'recentes';
  } catch (_e) {
    return 'recentes';
  }
})();
var extratoOrigemAtiva = '';
var extratoBusca = '';
// Rótulos e totais do mês, guardados pelo render para a gaveta de filtros.
var extratoOrigensDoMes = new Map();
var extratoCatsDoMes = new Map();

/** Minúsculas e sem acento: "Padaria" acha "padaria" e "pão" acha "pao". */
function extratoNormalizarBusca(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function filtrarExtratoPorBusca(v) {
  extratoBusca = extratoNormalizarBusca(v);
  aplicarFiltrosExtrato();
}
var extratoFaturasAbertas = new Set();

var EXTRATO_DIA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
var EXTRATO_MES_CURTO = [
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

function _extYmd(a, m, d) {
  return a + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

/**
 * O dia do mês em que o lançamento aparece. Puro/testável.
 *
 * `data` é o MOMENTO DO CADASTRO, não da compra — e o recorrente gera os 60
 * meses de uma vez, todos com a mesma `data`. Agrupar por ela poria o aluguel
 * de dezembro em "12 de outubro". Então:
 *   1. com vencimento, vale o vencimento (conta a pagar, cartão, parcelas);
 *   2. sem, vale o DIA de `data` levado para o mês de competência (o
 *      recorrente cai todo mês no mesmo dia; o lançamento retroativo, no dia
 *      em que foi feito, dentro do mês a que pertence);
 *   3. sem nada, o dia 1.
 */
function extratoDiaDe(t, mes, ano) {
  // Conta paga entra no dia em que foi PAGA, se o pagamento caiu no mês da
  // conta. Paga em outro mês (adiantada ou atrasada), fica no mês dela — o
  // Controle é por competência — no dia do vencimento, com "Pago dd/mm" na
  // linha. Compra no cartão segue a fatura, que tem o seu próprio dia.
  if (t.categoria !== 'cartao_credito' && typeof appliqueiDiaDoPagamento === 'function') {
    const pago = appliqueiDiaDoPagamento(t);
    if (pago && pago.slice(0, 7) === _extYmd(ano, mes, 1).slice(0, 7)) return pago;
  }
  if (t.dataVencimento && /^\d{4}-\d{2}-\d{2}$/.test(t.dataVencimento)) return t.dataVencimento;
  const ultimo = new Date(ano, mes + 1, 0).getDate();
  const d = t.data ? new Date(t.data) : null;
  const dia = d && !isNaN(d) ? Math.min(d.getDate(), ultimo) : 1;
  return _extYmd(ano, mes, dia);
}

/** De onde saiu o dinheiro: o cartão, a conta, ou o banco digitado. */
function extratoOrigemDe(t) {
  if (t.categoria === 'cartao_credito' && t.cartaoId) {
    const c = typeof cartoes !== 'undefined' ? cartoes.find((x) => x.id === t.cartaoId) : null;
    return { chave: 'cartao:' + t.cartaoId, rotulo: c ? c.nome : 'Cartão' };
  }
  if (t.contaId) {
    const c = typeof obterConta === 'function' ? obterConta(t.contaId) : null;
    return { chave: 'conta:' + t.contaId, rotulo: c ? c.nome : t.banco || 'Conta' };
  }
  if (t.banco) return { chave: 'banco:' + t.banco, rotulo: t.banco };
  return { chave: 'sem', rotulo: 'Sem conta' };
}

/**
 * Monta as linhas do extrato. Puro/testável — não toca no DOM.
 *
 * Devolve grupos `{ dia, entradas }` — `dia` é 'aaaa-mm-dd', ou null quando a
 * ordem é por valor (uma lista só, sem dia). Cada entrada é
 * `{ tipo: 'item', t }` ou `{ tipo: 'fatura', cartaoId, vencimento, itens,
 * total }`: os lançamentos de cartão viram UMA entrada por fatura.
 */
function extratoAgrupar(lista, ordem, mes, ano) {
  const entradas = [];
  const faturas = new Map();
  (lista || []).forEach((t) => {
    if (t.categoria === 'cartao_credito' && t.cartaoId) {
      const venc = t.dataVencimento || extratoDiaDe(t, mes, ano);
      const k = t.cartaoId + '|' + venc;
      let f = faturas.get(k);
      if (!f) {
        f = { tipo: 'fatura', cartaoId: t.cartaoId, vencimento: venc, itens: [], total: 0 };
        f.dia = venc;
        f.ref = '';
        faturas.set(k, f);
        entradas.push(f);
      }
      f.itens.push(t);
      f.total += Number(t.valor) || 0;
      if (String(t.data || '') > f.ref) f.ref = String(t.data || '');
    } else {
      entradas.push({ tipo: 'item', t, dia: extratoDiaDe(t, mes, ano), ref: String(t.data || '') });
    }
  });
  faturas.forEach((f) => {
    f.itens.sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));
  });

  const valorDe = (e) => (e.tipo === 'fatura' ? e.total : Number(e.t.valor) || 0);
  const idDe = (e) => (e.tipo === 'fatura' ? e.cartaoId : String(e.t.id));
  if (ordem === 'valor') {
    // Do maior para o menor; o desempate pela data mantém a lista estável
    // entre renders quando dois lançamentos empatam.
    entradas.sort((a, b) => valorDe(b) - valorDe(a) || a.ref.localeCompare(b.ref));
    return entradas.length ? [{ dia: null, entradas }] : [];
  }
  const asc = ordem === 'antigos';
  entradas.sort((a, b) => {
    const c =
      a.dia.localeCompare(b.dia) || a.ref.localeCompare(b.ref) || idDe(a).localeCompare(idDe(b));
    return asc ? c : -c;
  });
  const grupos = [];
  entradas.forEach((e) => {
    const g = grupos[grupos.length - 1];
    if (g && g.dia === e.dia) g.entradas.push(e);
    else grupos.push({ dia: e.dia, entradas: [e] });
  });
  return grupos;
}

/** "Hoje · 13 out", "Ontem · 12 out", "10 out · sex". */
function extratoRotuloDia(ymd, hoje) {
  const [a, m, d] = ymd.split('-').map(Number);
  const dt = new Date(a, m - 1, d);
  const h = hoje instanceof Date ? hoje : new Date();
  const base = d + ' ' + EXTRATO_MES_CURTO[m - 1] + (a !== h.getFullYear() ? ' ' + a : '');
  const hojeYmd = _extYmd(h.getFullYear(), h.getMonth(), h.getDate());
  const ontem = new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1);
  if (ymd === hojeYmd) return 'Hoje · ' + base;
  if (ymd === _extYmd(ontem.getFullYear(), ontem.getMonth(), ontem.getDate()))
    return 'Ontem · ' + base;
  // Dia que ainda não chegou: o que está nele é compromisso, não fato.
  return base + ' · ' + EXTRATO_DIA_SEMANA[dt.getDay()] + (ymd > hojeYmd ? ' · previsto' : '');
}

function _extEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _extHtmlFatura(f, htmlPorId) {
  const cartao = typeof cartoes !== 'undefined' ? cartoes.find((c) => c.id === f.cartaoId) : null;
  const nome = cartao ? cartao.nome : 'Cartão';
  const pagos = f.itens.filter((t) => t.pago).length;
  const [, vm, vd] = f.vencimento.split('-');
  const h = new Date();
  const hojeYmd = _extYmd(h.getFullYear(), h.getMonth(), h.getDate());
  let estado;
  if (pagos === f.itens.length)
    estado = '<span class="ext-fat-st paga"><i class="ph-bold ph-check"></i> Paga</span>';
  else if (f.vencimento < hojeYmd)
    estado = '<span class="ext-fat-st vencida"><i class="ph-bold ph-warning"></i> Vencida</span>';
  else if (f.vencimento === hojeYmd) estado = '<span class="ext-fat-st vencida">Vence hoje</span>';
  else estado = '<span class="ext-fat-st">Vence ' + vd + '/' + vm + '</span>';
  const qtd = f.itens.length;
  const chave = f.cartaoId + '|' + f.vencimento;
  const aberta = extratoFaturasAbertas.has(chave);
  const idAcoes =
    'acao-pagar-list-fat-' + String(f.cartaoId).replace(/[^\w-]/g, '') + '-' + f.vencimento;
  const arg = "'" + _extEsc(f.cartaoId) + "','" + f.vencimento + "'";
  return (
    '<div class="ext-fatura' +
    (aberta ? ' aberta' : '') +
    '" data-ext-fatura="' +
    _extEsc(chave) +
    '" data-ext-total="' +
    f.total +
    '" data-ext-qtd="' +
    qtd +
    '">' +
    '<div class="extrato-item ext-fatura-linha" data-ext-tipo="cartao" onclick="if (!event.target.closest(\'button\')) extratoAlternarFatura(this)">' +
    '<span class="ext-ico" aria-hidden="true"><i class="ph ph-credit-card"></i></span>' +
    '<div class="ext-corpo"><span class="desc">Fatura ' +
    _extEsc(nome) +
    '</span><span class="cat">' +
    estado +
    ' · <span class="ext-fat-qtd">' +
    qtd +
    (qtd === 1 ? ' lançamento' : ' lançamentos') +
    '</span></span></div>' +
    '<div style="text-align: right;"><span class="valor ext-fat-valor">' +
    formatarMoeda(f.total) +
    '</span>' +
    '<div style="margin-top: 4px; display: flex; justify-content: flex-end; align-items: center; gap: 8px;" id="' +
    idAcoes +
    '">' +
    (pagos < qtd
      ? '<button onclick="faturasPagar(' +
        arg +
        ')" style="background:none; border:none; cursor:pointer; color:var(--cor-primaria); font-size:16px;" title="Pagar a fatura" aria-label="Pagar a fatura"><i class="ph-bold ph-check-circle"></i></button>'
      : '') +
    '<button onclick="abrirFaturas(' +
    arg +
    ')" style="background:none; border:none; cursor:pointer; color:var(--cor-info); font-size:15px;" title="Abrir na tela de Faturas" aria-label="Abrir na tela de Faturas"><i class="ph ph-arrow-square-out"></i></button>' +
    '<button onclick="extratoAlternarFatura(this)" class="ext-fat-abrir" aria-expanded="' +
    aberta +
    '" style="background:none; border:none; cursor:pointer; color:var(--cor-texto-mutado); font-size:15px;" title="Ver as compras desta fatura" aria-label="Ver as compras desta fatura"><i class="ph ph-caret-down"></i></button>' +
    '</div></div></div>' +
    '<div class="ext-fatura-itens">' +
    f.itens.map((t) => htmlPorId.get(t.id) || '').join('') +
    '</div></div>'
  );
}

/** HTML da lista a partir dos grupos de extratoAgrupar. */
function extratoMontarHtml(grupos, htmlPorId) {
  let html = '';
  grupos.forEach((g) => {
    const corpo = g.entradas
      .map((e) =>
        e.tipo === 'fatura' ? _extHtmlFatura(e, htmlPorId) : htmlPorId.get(e.t.id) || ''
      )
      .join('');
    if (!g.dia) {
      html += corpo;
      return;
    }
    html +=
      '<div class="ext-dia" data-ext-dia="' +
      g.dia +
      '"><div class="ext-dia-cab"><span>' +
      extratoRotuloDia(g.dia) +
      '</span><span class="ext-dia-total valor-mascarado"></span></div>' +
      corpo +
      '</div>';
  });
  return html;
}

/** Abre/fecha as compras de uma fatura dentro do extrato. */
function extratoAlternarFatura(el) {
  const f = el && el.closest ? el.closest('.ext-fatura') : null;
  if (!f) return;
  const aberta = !f.classList.contains('aberta');
  f.classList.toggle('aberta', aberta);
  const k = f.dataset.extFatura;
  if (aberta) extratoFaturasAbertas.add(k);
  else extratoFaturasAbertas.delete(k);
  const b = f.querySelector('.ext-fat-abrir');
  if (b) b.setAttribute('aria-expanded', String(aberta));
}

function mudarOrdemExtrato(ordem) {
  extratoOrdem = ordem === 'antigos' || ordem === 'valor' ? ordem : 'recentes';
  try {
    localStorage.setItem('ui_extratoOrdem', extratoOrdem);
  } catch (_e) {}
  atualizarTelaControle();
}

/** O seletor de conta/cartão sai das origens que existem no mês. */
function renderizarOrigensExtrato(mapa) {
  const sel = document.getElementById('extratoOrigem');
  const ord = document.getElementById('extratoOrdem');
  if (ord) ord.value = extratoOrdem;
  if (!sel) return;
  if (extratoOrigemAtiva && !mapa.has(extratoOrigemAtiva)) extratoOrigemAtiva = '';
  extratoOrigensDoMes = mapa;
  const itens = Array.from(mapa.entries()).sort((a, b) =>
    String(a[1]).localeCompare(String(b[1]), 'pt-BR')
  );
  sel.innerHTML =
    '<option value="">Todas as contas e cartões</option>' +
    itens
      .map(
        ([k, rot]) =>
          '<option value="' +
          _extEsc(k) +
          '"' +
          (k === extratoOrigemAtiva ? ' selected' : '') +
          '>' +
          (k.startsWith('cartao:') ? 'Cartão ' : '') +
          _extEsc(rot) +
          '</option>'
      )
      .join('');
  // Uma origem só não é filtro.
  const campo = sel.closest('.ext-campo');
  if (campo) campo.style.display = itens.length < 2 ? 'none' : '';
}

function filtrarExtratoPorOrigem(chave) {
  extratoOrigemAtiva = chave || '';
  aplicarFiltrosExtrato();
}

// Tipo (abas do topo), categoria (chips) e conta/cartão (seletor) se somam:
// "Saídas" + "Alimentação" mostra a interseção. Esconder por item — e não
// re-renderizar — preserva os botões de pagar/editar já ligados e a posição
// do scroll. A linha da FATURA e o cabeçalho do DIA não são filtrados: eles
// aparecem se sobrar algum lançamento dentro, e o valor deles passa a ser a
// soma do que sobrou.
function aplicarFiltrosExtrato() {
  const lista = document.getElementById('extratoUnificado');
  if (!lista) return;
  desenharChipsCategoriaExtrato();
  let visiveis = 0;
  let entrou = 0;
  let saiu = 0;
  lista.querySelectorAll('.extrato-item').forEach((el) => {
    if (el.classList.contains('ext-fatura-linha')) return;
    const bate =
      extratoTipoBate(extratoTipoAtivo, el.dataset.extTipo) &&
      (!extratoFixoAtivo || el.dataset.extFixo === extratoFixoAtivo) &&
      (!extratoCategoriaAtiva || el.dataset.extCat === extratoCategoriaAtiva) &&
      (!extratoOrigemAtiva || el.dataset.extOrigem === extratoOrigemAtiva) &&
      (!extratoBusca || (el.dataset.extBusca || '').includes(extratoBusca));
    el.style.display = bate ? '' : 'none';
    if (bate) {
      visiveis++;
      const v = Number(el.dataset.extValor) || 0;
      if (v >= 0) entrou += v;
      else saiu -= v;
    }
  });

  const visivel = (el) => el.style.display !== 'none';
  lista.querySelectorAll('.ext-fatura').forEach((f) => {
    const itens = Array.from(f.querySelectorAll('.ext-fatura-itens > .extrato-item')).filter(
      visivel
    );
    const qtd = Number(f.dataset.extQtd) || 0;
    f.style.display = itens.length ? '' : 'none';
    // Com categoria escolhida, a fatura abre sozinha: a pergunta é "quanto
    // de Mercado foi no cartão", e a resposta está nas compras.
    f.classList.toggle('filtrada', (!!extratoCategoriaAtiva || !!extratoBusca) && itens.length > 0);
    const parcial = itens.length > 0 && itens.length < qtd;
    const soma = parcial
      ? itens.reduce((s, el) => s - (Number(el.dataset.extValor) || 0), 0)
      : Number(f.dataset.extTotal) || 0;
    const v = f.querySelector('.ext-fat-valor');
    if (v) v.textContent = formatarMoeda(soma);
    const q = f.querySelector('.ext-fat-qtd');
    if (q)
      q.textContent = parcial
        ? itens.length + ' de ' + qtd + ' lançamentos'
        : qtd + (qtd === 1 ? ' lançamento' : ' lançamentos');
  });

  lista.querySelectorAll('.ext-dia').forEach((g) => {
    let n = 0;
    let soma = 0;
    g.querySelectorAll('.extrato-item').forEach((el) => {
      if (el.classList.contains('ext-fatura-linha') || !visivel(el)) return;
      n++;
      soma += Number(el.dataset.extValor) || 0;
    });
    g.style.display = n ? '' : 'none';
    const tot = g.querySelector('.ext-dia-total');
    if (tot) tot.textContent = (soma >= 0 ? '+' : '−') + formatarMoeda(Math.abs(soma));
  });

  // Rodapé: o total do que está filtrado — é o que transforma a lista em
  // resposta ("quanto foi de Mercado no Nubank este mês?").
  const rodape = document.getElementById('extratoRodape');
  if (rodape) {
    const filtrando =
      (extratoTipoAtivo && extratoTipoAtivo !== 'todos') ||
      !!extratoFixoAtivo ||
      !!extratoCategoriaAtiva ||
      !!extratoOrigemAtiva ||
      !!extratoBusca;
    if (filtrando && visiveis > 0) {
      rodape.style.display = 'flex';
      rodape.innerHTML =
        '<span>' +
        visiveis +
        (visiveis === 1 ? ' lançamento' : ' lançamentos') +
        ' no filtro</span><span class="valor-mascarado">' +
        (entrou ? '<b class="ent">+' + formatarMoeda(entrou) + '</b>' : '') +
        (saiu ? '<b class="sai">−' + formatarMoeda(saiu) + '</b>' : '') +
        '</span>';
    } else {
      rodape.style.display = 'none';
      rodape.innerHTML = '';
    }
  }

  renderizarFiltrosAtivosExtrato();
  // Os blocos Entra/Sai/Guarda do celular acompanham o tipo.
  if (typeof pgLancTilesSync === 'function') pgLancTilesSync();

  // Vazio por FILTRO e vazio por MÊS SEM LANÇAMENTO são situações diferentes:
  // na primeira, o caminho de volta é limpar o filtro, e a mensagem tem de
  // dizer isso.
  const vazio = document.getElementById('extratoVazio');
  if (!vazio) return;
  if (visiveis > 0) {
    vazio.style.display = 'none';
    return;
  }
  const temAlgum = lista.querySelectorAll('.extrato-item').length > 0;
  vazio.style.display = 'flex';
  if (!temAlgum) {
    vazio.innerHTML = '<i class="ph ph-tray"></i>Nenhum lançamento neste mês';
    return;
  }
  // Com filtro: o motivo e a saída. Investimentos e sonhos não se lançam por
  // aqui — a mensagem leva até a tela onde isso é feito.
  const outraTela =
    !extratoBusca && extratoTipoAtivo === 'investimento'
      ? {
          txt: 'Compras e aportes são lançados em Meus investimentos e aparecem aqui sozinhos.',
          rot: 'Ir para Meus investimentos',
          aba: 'patrimonio',
        }
      : !extratoBusca && extratoTipoAtivo === 'sonho'
        ? {
            txt: 'O que você guarda para uma meta é lançado em Meus sonhos e aparece aqui sozinho.',
            rot: 'Ir para Meus sonhos',
            aba: 'meus_sonhos',
          }
        : null;
  vazio.innerHTML =
    '<i class="ph ph-funnel"></i>Nenhum lançamento com este filtro' +
    (outraTela
      ? '<small>' +
        outraTela.txt +
        '</small><button type="button" class="ext-vazio-acao" onclick="ppNavegarPara(\'' +
        outraTela.aba +
        '\')">' +
        outraTela.rot +
        '</button>'
      : '') +
    '<button type="button" class="ext-vazio-acao' +
    (outraTela ? ' sec' : '') +
    '" onclick="extratoLimparTudo()">' +
    (extratoBusca ? 'Limpar a busca e os filtros' : 'Ver todos os lançamentos') +
    '</button>';
}

/** Volta o extrato ao estado inicial: sem busca, tipo "Todos", sem filtros. */
function extratoLimparTudo() {
  extratoBusca = '';
  const campo = document.getElementById('extratoBusca');
  if (campo) campo.value = '';
  extratoTipoAtivo = 'todos';
  document.querySelectorAll('.ext-tab').forEach((t, i) => t.classList.toggle('on', i === 0));
  limparFiltrosExtrato();
  aplicarFiltrosExtrato();
}

// ---------------------------------------------------------------------------
// Filtros do extrato no celular: etiquetas ativas e a gaveta
// ---------------------------------------------------------------------------
//
// Eram quatro linhas de controle antes do primeiro lançamento (tipos,
// categorias, ordem, conta). No celular ficam duas — busca + "Filtros", e os
// tipos —; ordem, conta/cartão e categoria vão para uma gaveta que sobe de
// baixo, com um RASCUNHO: nada muda na lista até "Ver N lançamentos", e o N é
// calculado enquanto a pessoa escolhe. O que está ativo aparece como etiqueta
// com ✕ sob a barra. No computador os controles continuam à vista.

var EXTRATO_ORDENS = [
  ['recentes', 'Mais recentes'],
  ['antigos', 'Mais antigos'],
  ['valor', 'Maior valor'],
];
var extratoRascunho = null;
// Tipo na gaveta do celular: os mesmos seis do computador. "Sai" e "Guarda"
// do topo de Lançamentos juntam dois deles; aí os dois aparecem marcados.
var EXTRATO_TIPOS_FOLHA = [
  ['todos', 'Todos'],
  ['receita', 'Entradas'],
  ['despesa', 'Saídas'],
  ['cartao', 'Cartão'],
  ['investimento', 'Investimentos'],
  ['sonho', 'Sonhos'],
];

/** Rótulo da etiqueta do tipo: só os que os blocos Entra/Sai/Guarda não mostram. */
function _extTipoEtiqueta(tipo) {
  if (!tipo || tipo === 'todos' || tipo === 'receita') return '';
  const r = EXTRATO_TIPOS_FOLHA.find((x) => x[0] === tipo);
  return r ? r[1] : '';
}

/** As abas do computador acompanham o tipo escolhido em outro lugar. */
function _extSincronizarAbasTipo() {
  const ativo = extratoTipoAtivo || 'todos';
  document.querySelectorAll('.ext-tab').forEach((b) => {
    const m = (b.getAttribute('onclick') || '').match(/'(\w+)'\)/);
    b.classList.toggle('on', !!m && m[1] === ativo);
  });
}

function _extRotuloOrdem(o) {
  const r = EXTRATO_ORDENS.find((x) => x[0] === o);
  return r ? r[1] : '';
}

/** Quantos filtros da gaveta estão ativos (o badge do botão). */
function extratoQtdFiltros() {
  return (
    (extratoOrdem !== 'recentes' ? 1 : 0) +
    (extratoOrigemAtiva ? 1 : 0) +
    (extratoCategoriaAtiva ? 1 : 0)
  );
}

function renderizarFiltrosAtivosExtrato() {
  const qtd = extratoQtdFiltros();
  const btn = document.getElementById('extratoBtnFiltros');
  const badge = document.getElementById('extratoQtdFiltros');
  if (btn) btn.classList.toggle('on', qtd > 0);
  if (badge) {
    badge.hidden = qtd === 0;
    badge.textContent = String(qtd);
  }
  const wrap = document.getElementById('extratoAtivos');
  if (!wrap) return;
  const chips = [];
  const tipoRot = _extTipoEtiqueta(extratoTipoAtivo);
  if (tipoRot) chips.push(['tipo', tipoRot]);
  if (extratoFixoAtivo) chips.push(['fixo', extratoFixoAtivo === 'fixo' ? 'Fixo' : 'Variável']);
  if (extratoOrdem !== 'recentes') chips.push(['ordem', _extRotuloOrdem(extratoOrdem)]);
  if (extratoOrigemAtiva) {
    chips.push(['origem', extratoOrigensDoMes.get(extratoOrigemAtiva) || 'Conta']);
  }
  if (extratoCategoriaAtiva) {
    const c = extratoCatsDoMes.get(extratoCategoriaAtiva);
    chips.push(['categoria', c ? c.rotulo : 'Categoria']);
  }
  wrap.hidden = chips.length === 0;
  wrap.innerHTML = chips.length
    ? chips
        .map(
          ([k, rot]) =>
            '<button type="button" class="ext-ativo" onclick="tirarFiltroExtrato(\'' +
            k +
            '\')" aria-label="Tirar o filtro ' +
            _extEsc(rot) +
            '">' +
            _extEsc(rot) +
            '<i class="ph-bold ph-x" aria-hidden="true"></i></button>'
        )
        .join('') +
      '<button type="button" class="ext-ativos-limpar" onclick="limparFiltrosExtrato()">Limpar</button>'
    : '';
}

function tirarFiltroExtrato(qual) {
  if (qual === 'tipo') {
    extratoTipoAtivo = 'todos';
    _extSincronizarAbasTipo();
    return aplicarFiltrosExtrato();
  }
  if (qual === 'fixo') {
    extratoFixoAtivo = '';
    return aplicarFiltrosExtrato();
  }
  if (qual === 'ordem') return mudarOrdemExtrato('recentes');
  if (qual === 'origem') {
    extratoOrigemAtiva = '';
    const sel = document.getElementById('extratoOrigem');
    if (sel) sel.value = '';
    return aplicarFiltrosExtrato();
  }
  if (qual === 'categoria') filtrarExtratoPorCategoria(extratoCategoriaAtiva);
}

function limparFiltrosExtrato() {
  if (_extTipoEtiqueta(extratoTipoAtivo)) {
    extratoTipoAtivo = 'todos';
    _extSincronizarAbasTipo();
  }
  extratoFixoAtivo = '';
  extratoOrigemAtiva = '';
  const sel = document.getElementById('extratoOrigem');
  if (sel) sel.value = '';
  if (extratoCategoriaAtiva) filtrarExtratoPorCategoria(extratoCategoriaAtiva);
  if (extratoOrdem !== 'recentes') return mudarOrdemExtrato('recentes');
  aplicarFiltrosExtrato();
}

/** Itens da lista que passariam com o rascunho (para "Ver N" e os totais). */
function _extItensComRascunho(r, ignorar) {
  const lista = document.getElementById('extratoUnificado');
  if (!lista) return [];
  return Array.from(lista.querySelectorAll('.extrato-item:not(.ext-fatura-linha)')).filter(
    (el) =>
      extratoTipoBate(r.tipo || extratoTipoAtivo, el.dataset.extTipo) &&
      (!extratoFixoAtivo || el.dataset.extFixo === extratoFixoAtivo) &&
      (!extratoBusca || (el.dataset.extBusca || '').includes(extratoBusca)) &&
      (ignorar === 'origem' || !r.origem || el.dataset.extOrigem === r.origem) &&
      (ignorar === 'categoria' || !r.categoria || el.dataset.extCat === r.categoria)
  );
}

function _extSomaAbs(itens) {
  return itens.reduce((s, el) => s + Math.abs(Number(el.dataset.extValor) || 0), 0);
}

function abrirFolhaFiltros() {
  extratoRascunho = {
    tipo: extratoTipoAtivo || 'todos',
    ordem: extratoOrdem,
    origem: extratoOrigemAtiva,
    categoria: extratoCategoriaAtiva,
  };
  const folha = document.getElementById('extratoFolha');
  if (!folha) return;
  renderizarFolhaFiltros();
  folha.hidden = false;
  document.body.classList.add('ext-folha-aberta');
  _extLigarArrasteFolha();
}

function fecharFolhaFiltros() {
  const folha = document.getElementById('extratoFolha');
  if (folha) folha.hidden = true;
  document.body.classList.remove('ext-folha-aberta');
  const painel = folha && folha.querySelector('.ext-folha-painel');
  if (painel) painel.style.transform = '';
  extratoRascunho = null;
}

function mudarRascunhoFiltros(campo, valor) {
  if (!extratoRascunho) return;
  extratoRascunho[campo] =
    campo === 'categoria' && extratoRascunho.categoria === valor ? '' : valor;
  renderizarFolhaFiltros();
}

function limparRascunhoFiltros() {
  extratoRascunho = { tipo: 'todos', ordem: 'recentes', origem: '', categoria: '' };
  renderizarFolhaFiltros();
}

function renderizarFolhaFiltros() {
  const corpo = document.getElementById('extratoFolhaCorpo');
  const r = extratoRascunho;
  if (!corpo || !r) return;
  const arg = (v) => "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  let html = '<div class="ext-folha-sec"><span>Ordenar</span><div class="ext-folha-seg">';
  EXTRATO_ORDENS.forEach(([v, rot]) => {
    html +=
      '<button type="button" aria-pressed="' +
      (r.ordem === v) +
      '" onclick="mudarRascunhoFiltros(\'ordem\',' +
      arg(v) +
      ')">' +
      { recentes: 'Recentes', antigos: 'Antigos', valor: 'Maior valor' }[v] +
      '</button>';
  });
  html += '</div></div>';

  // Tipo: as seis abas do computador, como etiquetas de tocar.
  const tipoR = r.tipo || 'todos';
  html += '<div class="ext-folha-sec"><span>Tipo</span><div class="ext-folha-cats">';
  EXTRATO_TIPOS_FOLHA.forEach(([v, rot]) => {
    const on = v === 'todos' ? tipoR === 'todos' : tipoR !== 'todos' && extratoTipoBate(tipoR, v);
    html +=
      '<button type="button" class="ext-folha-cat" aria-pressed="' +
      on +
      '" onclick="mudarRascunhoFiltros(\'tipo\',' +
      arg(v) +
      ')">' +
      rot +
      '</button>';
  });
  html += '</div></div>';

  // Conta ou cartão: as origens do mês, com o total de cada uma (respeitando
  // o tipo, a busca e a categoria do rascunho).
  if (extratoOrigensDoMes.size > 1) {
    html += '<div class="ext-folha-sec"><span>Conta ou cartão</span><div role="radiogroup">';
    const op = (v, rot, tot) =>
      '<button type="button" role="radio" class="ext-folha-op" aria-checked="' +
      (r.origem === v) +
      '" onclick="mudarRascunhoFiltros(\'origem\',' +
      arg(v) +
      ')"><span class="radio" aria-hidden="true"></span><span class="nome">' +
      _extEsc(rot) +
      '</span><span class="tot valor-mascarado">' +
      tot +
      '</span></button>';
    html += op('', 'Todas as contas e cartões', '');
    Array.from(extratoOrigensDoMes.entries())
      .sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'pt-BR'))
      .forEach(([k, rot]) => {
        const itens = _extItensComRascunho(r, 'origem').filter((el) => el.dataset.extOrigem === k);
        html += op(
          k,
          (k.startsWith('cartao:') ? 'Cartão ' : '') + rot,
          formatarMoeda(_extSomaAbs(itens))
        );
      });
    html += '</div></div>';
  }

  if (extratoCatsDoMes.size > 0) {
    html += '<div class="ext-folha-sec"><span>Categoria</span><div class="ext-folha-cats">';
    Array.from(extratoCatsDoMes.entries())
      .map(([k, c]) => {
        const itens = _extItensComRascunho(r, 'categoria').filter((el) => el.dataset.extCat === k);
        return [k, c.rotulo, _extSomaAbs(itens)];
      })
      // Categoria que some com o rascunho (R$ 0,00) só polui: sai, a não
      // ser que seja a escolhida.
      .filter(([k, , tot]) => tot > 0 || r.categoria === k)
      .sort((a, b) => b[2] - a[2])
      .forEach(([k, rot, tot]) => {
        html +=
          '<button type="button" class="ext-folha-cat" aria-pressed="' +
          (r.categoria === k) +
          '" onclick="mudarRascunhoFiltros(\'categoria\',' +
          arg(k) +
          ')">' +
          rot +
          ' <span class="valor-mascarado">' +
          formatarMoeda(tot) +
          '</span></button>';
      });
    html += '</div></div>';
  }
  corpo.innerHTML = html;

  const n = _extItensComRascunho(r).length;
  const ver = document.getElementById('extratoFolhaVer');
  if (ver) {
    ver.textContent =
      n === 0 ? 'Nenhum lançamento' : n === 1 ? 'Ver 1 lançamento' : 'Ver ' + n + ' lançamentos';
  }
}

function aplicarFolhaFiltros() {
  const r = extratoRascunho;
  if (!r) return fecharFolhaFiltros();
  if (r.tipo && r.tipo !== extratoTipoAtivo) {
    extratoTipoAtivo = r.tipo;
    _extSincronizarAbasTipo();
  }
  extratoOrigemAtiva = r.origem || '';
  const sel = document.getElementById('extratoOrigem');
  if (sel) sel.value = extratoOrigemAtiva;
  extratoCategoriaAtiva = r.categoria || '';
  document.querySelectorAll('#extratoCategorias .ext-cat').forEach((b) => {
    b.classList.toggle('on', (b.dataset.extChip || '') === extratoCategoriaAtiva);
  });
  const mudouOrdem = r.ordem !== extratoOrdem;
  fecharFolhaFiltros();
  if (mudouOrdem) mudarOrdemExtrato(r.ordem);
  else aplicarFiltrosExtrato();
}

// Arrastar a gaveta para baixo fecha — o gesto que todo app ensina.
var _extFolhaArrasteLigado = false;
function _extLigarArrasteFolha() {
  if (_extFolhaArrasteLigado) return;
  const folha = document.getElementById('extratoFolha');
  const painel = folha && folha.querySelector('.ext-folha-painel');
  if (!painel || typeof painel.addEventListener !== 'function') return;
  _extFolhaArrasteLigado = true;
  let y0 = null;
  let dy = 0;
  const alvos = painel.querySelectorAll('.ext-folha-alca, .ext-folha-topo');
  alvos.forEach((el) => {
    el.addEventListener(
      'touchstart',
      (e) => {
        y0 = e.touches[0].clientY;
        dy = 0;
        painel.style.transition = 'none';
      },
      { passive: true }
    );
    el.addEventListener(
      'touchmove',
      (e) => {
        if (y0 == null) return;
        dy = Math.max(0, e.touches[0].clientY - y0);
        painel.style.transform = 'translateY(' + dy + 'px)';
      },
      { passive: true }
    );
    el.addEventListener('touchend', () => {
      painel.style.transition = 'transform .18s ease';
      if (dy > 90) fecharFolhaFiltros();
      else painel.style.transform = '';
      y0 = null;
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !folha.hidden) fecharFolhaFiltros();
  });
}
