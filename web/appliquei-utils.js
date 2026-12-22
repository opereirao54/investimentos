/**
 * Appliquei — utilities compartilhadas (Onda 3).
 *
 * Extraído de web/appliquei-app.js para um arquivo independente, cacheável,
 * carregado SÍNCRONO antes de app.js (classic <script src> ordena). As
 * funções viram globais por estarem em script clássico — mantém compat com
 * onclick handlers em HTML e com o resto de app.js que as chama em parse-time.
 *
 * Conteúdo:
 *  - Máscara para campo Quantidade (formatarQtd, parseQtd, etc.)
 *  - BRL helpers (parseBRL, formatarBRLInput, máscaras de input monetário)
 *  - Toast notifications (mostrarToast)
 *  - Exportação / Importação de backup (exportarDados, importarDados,
 *    confirmarImportacao)
 *  - Recomeçar do zero (abrirModalRecomecar, executarRecomecarDoZero)
 *
 * Quando app.js virar module (Onda 4+), este arquivo também migra.
 */

// ============================================================
// --- Máscara para campo Quantidade ---
// Permite frações até 8 casas decimais (padrão de criptomoedas, ex.: 0,000087 BTC).
// Não reformata a parte decimal enquanto o usuário digita — só remove
// caracteres inválidos e limita o número de vírgulas. O parse final
// (parseQtd) converte para Number ao gravar.
var QTD_MAX_DECIMAIS = 8;
function aplicarMascaraQtd(input) {
  let v = String(input.value || '');
  v = v.replace(/[^\d.,]/g, '');
  // Em pt-BR a vírgula é decimal; pontos são separadores de milhar.
  // Separamos parte inteira e decimal pela primeira vírgula.
  const idxVirg = v.indexOf(',');
  let inteiroStr, decimalStr, temDecimal;
  if (idxVirg === -1) {
    inteiroStr = v.replace(/\./g, '');
    temDecimal = false;
    decimalStr = '';
  } else {
    inteiroStr = v.slice(0, idxVirg).replace(/[.,]/g, '');
    decimalStr = v.slice(idxVirg + 1).replace(/[.,]/g, '');
    if (decimalStr.length > QTD_MAX_DECIMAIS) decimalStr = decimalStr.slice(0, QTD_MAX_DECIMAIS);
    temDecimal = true;
  }
  // Remove zeros à esquerda exceto se for o único dígito (preserva "0").
  const inteiroDigits = inteiroStr.replace(/^0+(?=\d)/, '');
  let inteiroFmt;
  if (inteiroDigits === '') {
    inteiroFmt = temDecimal ? '0' : '';
  } else {
    inteiroFmt = Number(inteiroDigits).toLocaleString('pt-BR');
  }
  input.value = temDecimal ? inteiroFmt + ',' + decimalStr : inteiroFmt;
}
function parseQtd(str) {
  if (str == null) return 0;
  if (typeof str === 'number') return Number.isFinite(str) ? str : 0;
  // Idêntica regra do parseBRL: ponto = milhar, última vírgula = decimal.
  let limpo = String(str)
    .replace(/[^\d,.-]/g, '')
    .replace(/\./g, '');
  const ultimaVirgula = limpo.lastIndexOf(',');
  if (ultimaVirgula !== -1) {
    limpo =
      limpo.slice(0, ultimaVirgula).replace(/,/g, '') +
      '.' +
      limpo.slice(ultimaVirgula + 1).replace(/,/g, '');
  }
  const n = parseFloat(limpo);
  return Number.isFinite(n) ? n : 0;
}
function setValorQtdInput(input, valor) {
  if (!input) return;
  if (valor === '' || valor == null) {
    input.value = '';
    return;
  }
  const n = Number(valor);
  if (!Number.isFinite(n)) {
    input.value = '';
    return;
  }
  // Preserva até 8 casas decimais sem zeros à direita.
  input.value = n.toLocaleString('pt-BR', { maximumFractionDigits: QTD_MAX_DECIMAIS });
}
function formatarQtd(valor) {
  const n = Number(valor) || 0;
  return n.toLocaleString('pt-BR', { maximumFractionDigits: QTD_MAX_DECIMAIS });
}

// --- Date helpers (padronização de fuso) ---
// Datas "YYYY-MM-DD" (date-only) viram MEIO-DIA LOCAL para não "vazar" para o
// dia/mês anterior em fusos negativos (ex.: UTC-3 — `new Date('2024-01-01')`
// é meia-noite UTC = 31/12 21:00 em SP). ISO completo e timestamps passam
// direto. Use sempre que for derivar mês/ano de um campo de data persistido.
function appliqueiParseData(value) {
  if (value instanceof Date) return value;
  if (typeof value === 'number') return new Date(value);
  if (typeof value === 'string') {
    const s = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(s + 'T12:00:00');
    return new Date(s);
  }
  return new Date(NaN);
}

// Mês/ano locais de um campo de data persistido, com parsing padronizado.
function appliqueiMesAnoDe(value) {
  const d = appliqueiParseData(value);
  if (isNaN(d.getTime())) return { mes: undefined, ano: undefined, valido: false };
  return { mes: d.getMonth(), ano: d.getFullYear(), valido: true };
}

// --- Aporte externo: dinheiro que nunca passou por conta cadastrada ---------
// Quem escolhe "Aporte externo — dinheiro de fora do app" ao registrar um
// investimento está dizendo que aquele valor NÃO saiu de nenhuma instituição
// cadastrada aqui. Ele entra no patrimônio (é investimento de verdade), mas não
// pode aparecer como saída de caixa em lugar nenhum: nem no saldo das contas,
// nem na sobra do mês, nem na DRE — hoje ou nas parcelas recorrentes que ele
// agenda, que nascem com a mesma marca (ver appliquei-previdencia.js).
//
// A marca vale SÓ PARA APORTE. Uma despesa paga saiu de algum lugar, sempre;
// aceitar `origemExterna` numa despesa abriria um buraco por onde qualquer
// gasto escaparia da trava de caixa (INV-01).
function ehCategoriaAporte(cat) {
  return cat === 'investimento_fixo' || cat === 'investimento_variavel';
}
function ehAporteExterno(t) {
  return !!t && ehCategoriaAporte(t.categoria) && !!t.origemExterna;
}

// Instante em que uma SAÍDA foi paga — o "Baixar" (marcarTransacaoPaga grava
// `pagoEm`). É a data em que o dinheiro deixou a conta, que pode não ser a do
// vencimento: a conta de novembro paga em 15/10 sai do saldo em 15/10. Null
// quando não está paga ou é lançamento antigo, de antes de `pagoEm` existir.
function appliqueiPagoEmMs(t) {
  if (!t || !t.pago || !t.pagoEm) return null;
  const ms = new Date(t.pagoEm).getTime();
  return isFinite(ms) ? ms : null;
}

// O mesmo instante como dia local 'aaaa-mm-dd'.
function appliqueiDiaDoPagamento(t) {
  const ms = appliqueiPagoEmMs(t);
  if (ms == null) return null;
  const d = new Date(ms);
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

// --- BRL helpers (máscara em inputs monetários) ---
// Retorna sempre Number finito (nunca string/NaN/Infinity). Strings vazias
// ou sem dígitos viram 0. Entradas com múltiplas vírgulas (ex.: "1,234,56")
// usam só a última como separador decimal — qualquer outra é descartada.
function parseBRL(str) {
  if (str == null) return 0;
  if (typeof str === 'number') return Number.isFinite(str) ? str : 0;
  let limpo = String(str).replace(/[^\d,.-]/g, '');
  // Em pt-BR o ponto é separador de milhar e a vírgula é decimal.
  // Remove pontos (milhares) e converte a última vírgula em ponto.
  limpo = limpo.replace(/\./g, '');
  const ultimaVirgula = limpo.lastIndexOf(',');
  if (ultimaVirgula !== -1) {
    limpo =
      limpo.slice(0, ultimaVirgula).replace(/,/g, '') +
      '.' +
      limpo.slice(ultimaVirgula + 1).replace(/,/g, '');
  }
  const n = parseFloat(limpo);
  return Number.isFinite(n) ? n : 0;
}
/**
 * Arredonda para centavos. Dinheiro acumulado por soma e subtração em ponto
 * flutuante desgarra (1584 vira 1584.0000000000002); o resíduo, relido como
 * texto em pt-BR, já virou um valor 10^13 vezes maior (o ponto tomado por
 * separador de milhar). Todo valor que se acumula passa por aqui.
 */
function arredCentavos(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
function formatarBRLInput(valor) {
  const n = typeof valor === 'number' ? valor : parseBRL(valor);
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function aplicarMascaraBRL(input) {
  const apenasDigitos = (input.value || '').replace(/\D/g, '');
  if (!apenasDigitos) {
    input.value = '';
    return;
  }
  const numero = parseInt(apenasDigitos, 10) / 100;
  input.value = numero.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
function setValorBRLInput(input, valor) {
  if (!input) return;
  input.value = valor === '' || valor == null ? '' : formatarBRLInput(valor);
}
function inicializarMascarasBRL() {
  document.querySelectorAll('input[data-brl="1"]').forEach((inp) => {
    if (inp.value !== '') setValorBRLInput(inp, inp.value);
  });
}

// ============================================================
// --- TOAST NOTIFICATIONS ---
function mostrarToast(mensagem, tipo = 'sucesso', duracao = 3500) {
  const container = document.getElementById('toast-container');
  const icons = {
    sucesso: 'ph-fill ph-check-circle',
    erro: 'ph-fill ph-x-circle',
    aviso: 'ph-fill ph-warning',
    info: 'ph-fill ph-info',
  };
  const toast = document.createElement('div');
  toast.className = `toast toast-${tipo}`;
  toast.innerHTML = `<i class="${icons[tipo] || icons.info}"></i><span>${mensagem}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('saindo');
    toast.addEventListener('animationend', () => toast.remove());
  }, duracao);
}

/**
 * Aviso com "Desfazer". Para ações reversíveis que dispensam a janela de
 * confirmação (um toque a menos): o desfazer fica à vista por `duracao` ms.
 * `aoDesfazer` roda no máximo uma vez.
 */
function mostrarToastDesfazer(mensagem, aoDesfazer, duracao = 7000) {
  const container = document.getElementById('toast-container');
  if (!container) return null;
  const toast = document.createElement('div');
  toast.className = 'toast toast-aviso toast-com-acao';
  toast.setAttribute('role', 'status');
  toast.innerHTML = `<i class="ph-fill ph-trash"></i><span>${mensagem}</span>`;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'toast-acao';
  btn.textContent = 'Desfazer';
  let feito = false;
  const sair = () => {
    if (!toast.isConnected || toast.classList.contains('saindo')) return;
    toast.classList.add('saindo');
    toast.addEventListener('animationend', () => toast.remove());
    setTimeout(() => toast.remove(), 600);
  };
  btn.addEventListener('click', () => {
    if (feito) return;
    feito = true;
    sair();
    try {
      aoDesfazer();
    } catch (e) {
      console.error('[desfazer]', e);
    }
  });
  toast.appendChild(btn);
  container.appendChild(toast);
  setTimeout(sair, duracao);
  return toast;
}

// --- EXPORTAÇÃO / IMPORTAÇÃO ---
//
// O backup leva TUDO o que o usuário registrou: as mesmas chaves que o
// "Recomeçar do zero" apaga (listarChavesDoUsuario), cruas, em `chaves`.
// Antes era uma lista fixa de campos, e o que nasceu depois dela (sonhos,
// operações, proventos, previdência, limites…) ficava fora do arquivo.
// Os campos nomeados continuam no arquivo para quem o abre para ler e para
// uma versão antiga do app conseguir importar o essencial.
function montarBackup() {
  const chaves = {};
  listarChavesDoUsuario().forEach(function (k) {
    try {
      const v = localStorage.getItem(k);
      if (v !== null) chaves[k] = v;
    } catch (_) {}
  });
  function lista(k, padrao) {
    try {
      return k in chaves ? JSON.parse(chaves[k]) : padrao;
    } catch (_) {
      return padrao;
    }
  }
  return {
    versao: 'v8',
    exportadoEm: new Date().toISOString(),
    compras: lista('futurorico_compras', []),
    transacoes: lista('futurorico_transacoes', []),
    carteira_admin: lista('futurorico_carteira_admin', null),
    cartoes: lista('futurorico_cartoes', []),
    contas: lista('appliquei_contas', []),
    bens: lista('appliquei_bens', []),
    sonhos: lista('appliquei_sonhos', []),
    limiteCartao: chaves.futurorico_limiteCartao || null,
    metaVerde: chaves.futurorico_metaVerde || null,
    metaVermelha: chaves.futurorico_metaVermelha || null,
    metaGastoPct: chaves.futurorico_metaGastoPct || null,
    metaInvestirPct: chaves.futurorico_metaInvestirPct || null,
    chaves: chaves,
  };
}

function exportarDados() {
  const json = JSON.stringify(montarBackup(), null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `appliquei_backup_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revogar na mesma hora cancela o download no Safari e no Firefox.
  setTimeout(function () {
    URL.revokeObjectURL(url);
  }, 4000);
  mostrarToast('Backup baixado. Guarde o arquivo num lugar seu.', 'sucesso');
}

function abrirRestaurarBackup() {
  const input = document.getElementById('inputImportarJSON');
  if (input) input.click();
}

function importarDados(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const dados = JSON.parse(e.target.result);
      const completo = !!(dados.chaves && typeof dados.chaves === 'object');
      if (!completo && !dados.compras && !dados.transacoes) throw new Error('Arquivo inválido');
      const modal = document.getElementById('modalConfirmacao');
      // O Restaurar fica em Configurações, que vem depois no DOM e cobriria
      // a confirmação (mesmo caso do "Recomeçar do zero").
      if (typeof fecharModalConfig === 'function') fecharModalConfig();
      document.getElementById('modalTitulo').innerHTML =
        `<i class="ph-fill ph-upload-simple" style="color: var(--cor-info);"></i> Restaurar backup`;
      document.getElementById('modalMensagem').innerHTML =
        `Arquivo: <strong>${file.name}</strong><br>Exportado em: <strong>${dados.exportadoEm ? new Date(dados.exportadoEm).toLocaleString('pt-BR') : 'Desconhecido'}</strong><br><br><span style="color: var(--cor-erro); font-weight: 600;">⚠ Atenção: os dados atuais serão <u>substituídos</u>${completo ? ' em todos os seus aparelhos' : ''}.</span>`;
      document.getElementById('modalAcoes').innerHTML =
        `<button class="btn-acao" style="background-color: var(--cor-info);" onclick="confirmarImportacao(${JSON.stringify(JSON.stringify(dados)).replace(/"/g, '&quot;')})"><i class="ph ph-upload-simple"></i> Sim, importar dados</button>`;
      modal.style.display = 'flex';
    } catch (err) {
      mostrarToast('Arquivo inválido. Selecione um backup exportado pela Appliquei.', 'erro');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

// Restauração de backup. É o ÚNICO ponto legítimo que grava
// futurorico_transacoes sem passar por salvarTransacoes(): aqui a fonte é o
// arquivo do usuário (`dados.transacoes`), não o array global `transacoes` —
// que ainda tem o conteúdo antigo neste instante. Chamar a função canônica
// gravaria os dados velhos por cima da importação. A página recarrega logo
// depois, e é o boot que repovoa o global a partir do que ficou gravado.
// Ver .claude/integracoes/mapa.json → RISCO-01 e test/transacoes-escrita-canonica.test.js.
function confirmarImportacao(dadosStr) {
  try {
    const dados = JSON.parse(dadosStr);
    if (dados.chaves && typeof dados.chaves === 'object') {
      restaurarBackupCompleto(dados.chaves);
      return;
    }
    if (dados.compras) localStorage.setItem('futurorico_compras', JSON.stringify(dados.compras));
    if (dados.transacoes)
      localStorage.setItem('futurorico_transacoes', JSON.stringify(dados.transacoes));
    if (dados.carteira_admin)
      localStorage.setItem('futurorico_carteira_admin', JSON.stringify(dados.carteira_admin));
    if (dados.cartoes) localStorage.setItem('futurorico_cartoes', JSON.stringify(dados.cartoes));
    if (dados.contas) localStorage.setItem('appliquei_contas', JSON.stringify(dados.contas));
    if (dados.bens) localStorage.setItem('appliquei_bens', JSON.stringify(dados.bens));
    if (Array.isArray(dados.sonhos))
      localStorage.setItem('appliquei_sonhos', JSON.stringify(dados.sonhos));
    if (dados.limiteCartao) localStorage.setItem('futurorico_limiteCartao', dados.limiteCartao);
    if (dados.metaVerde) localStorage.setItem('futurorico_metaVerde', dados.metaVerde);
    if (dados.metaVermelha) localStorage.setItem('futurorico_metaVermelha', dados.metaVermelha);
    if (dados.metaGastoPct) localStorage.setItem('futurorico_metaGastoPct', dados.metaGastoPct);
    if (dados.metaInvestirPct)
      localStorage.setItem('futurorico_metaInvestirPct', dados.metaInvestirPct);

    historicoCompras = JSON.parse(localStorage.getItem('futurorico_compras') || '[]');
    transacoes = JSON.parse(localStorage.getItem('futurorico_transacoes') || '[]');
    cartoes = JSON.parse(localStorage.getItem('futurorico_cartoes') || '[]');
    if (cartoes.length === 0)
      cartoes.push({
        id: 'card_padrao',
        nome: 'Cartão principal',
        limite: 5000,
        diaVencimento: null,
      });
    if (typeof contas !== 'undefined') {
      contas = JSON.parse(localStorage.getItem('appliquei_contas') || '[]');
      if (typeof window !== 'undefined') window.contas = contas;
    }
    if (typeof bens !== 'undefined') {
      bens = JSON.parse(localStorage.getItem('appliquei_bens') || '[]');
      if (typeof window !== 'undefined') window.bens = bens;
    }
    if (typeof sonhos !== 'undefined') {
      sonhos = JSON.parse(localStorage.getItem('appliquei_sonhos') || '[]');
      if (typeof window !== 'undefined') window.sonhos = sonhos;
    }
    dbCarteira = cartCarregarDB();

    fecharModal();
    carregarMetas();
    atualizarCarteiraAtivos();
    atualizarTelaControle();
    atualizarDatalistDescricoes();
    mostrarToast('Dados importados com sucesso!', 'sucesso');
  } catch (err) {
    fecharModal();
    mostrarToast('Erro ao importar. O arquivo pode estar corrompido.', 'erro');
  }
}

// Backup completo (v8): troca as chaves do usuário pelas do arquivo e
// recarrega, como o "Recomeçar do zero" — repovoar à mão o estado em memória
// de ~20 módulos deixaria algum com a versão velha, que voltaria a ser gravada
// por cima. Cada setItem/removeItem passa pelo interceptador (mais abaixo), que
// avisa o sync: a troca sobe e chega aos outros aparelhos.
function restaurarBackupCompleto(chaves) {
  const doArquivo = Object.keys(chaves).filter(function (k) {
    return _ehChaveApp(k) && !_ehChavePreservadaNoReset(k) && typeof chaves[k] === 'string';
  });
  if (doArquivo.length === 0) throw new Error('Backup sem dados');
  // Substituir: o que não está no arquivo sai (um sonho criado depois do
  // backup, por exemplo). Sem isso a "volta" seria uma mistura dos dois.
  listarChavesDoUsuario().forEach(function (k) {
    if (doArquivo.indexOf(k) === -1) localStorage.removeItem(k);
  });
  doArquivo.forEach(function (k) {
    localStorage.setItem(k, chaves[k]);
  });
  try {
    if (window.AppliqueiCloudSync) {
      if (typeof AppliqueiCloudSync.forceFlush === 'function') AppliqueiCloudSync.forceFlush();
      if (typeof AppliqueiCloudSync.beaconNow === 'function') AppliqueiCloudSync.beaconNow();
    }
  } catch (_) {}
  fecharModal();
  mostrarToast('Backup restaurado. Recarregando…', 'sucesso', 2500);
  setTimeout(function () {
    try {
      window.location.reload();
    } catch (_) {}
  }, 1500);
  return doArquivo.length;
}

// --- RECOMEÇAR DO ZERO ---
//
// Apaga tudo o que o usuário registrou e devolve a Appliquei ao estado de
// primeiro uso, sem mexer na conta, na assinatura nem no Applicash.
//
// A remoção passa pelo interceptador de `removeItem` (mais abaixo neste
// arquivo), que avisa o AppliqueiCloudSync: cada chave vira um tombstone com
// rev, a deleção sobe para o Firestore e alcança os outros aparelhos. Um
// `localStorage.clear()` aqui limparia só este device — e o próximo pull
// traria tudo de volta.

// Palavra que o usuário digita para confirmar. Comparada sem acento e sem
// diferenciar maiúsculas (ver _normalizarConfirmacaoReset).
var RESET_PALAVRA_CONFIRMACAO = 'RECOMECAR';

// Chaves com prefixo de app que NÃO são anotações do usuário e por isso
// sobrevivem ao reset: identidade, indicações (vêm do backend) e preferências
// puramente visuais. Todo o resto em futurorico_*/appliquei_* é apagado —
// blocklist em vez de allowlist para que uma feature nova entre no reset
// automaticamente, sem precisar lembrar de atualizar esta lista.
var RESET_CHAVES_PRESERVADAS = [
  'appliquei_auth_guest', // estado do gate de autenticação
  'appliquei_user_id', // id local que gera o cupom de indicação
  'appliquei_cupom_codigo', // cupom do usuário (vem do backend)
  'appliquei_applicash_indicacoes',
  'appliquei_applicash_assinatura',
  'appliquei_applicash_creditos',
  'appliquei_applicash_resumo',
  'appliquei_email_verify_snooze',
  'appliquei_valores_ocultos', // preferência de UI
  'appliquei_sidebar_collapsed', // preferência de UI
];

function _ehChavePreservadaNoReset(key) {
  if (typeof key !== 'string') return true;
  // appliquei_cloud_*: metadados do sync (revs e tombstones) e caches globais
  // como a carteira modelo. Apagar os tombstones faria o pull seguinte
  // ressuscitar exatamente o que acabamos de apagar.
  if (key.indexOf('appliquei_cloud_') === 0) return true;
  return RESET_CHAVES_PRESERVADAS.indexOf(key) !== -1;
}

// Chaves do localStorage que o "Recomeçar do zero" apaga.
function listarChavesDoUsuario() {
  var chaves = [];
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!_ehChaveApp(k)) continue;
      if (_ehChavePreservadaNoReset(k)) continue;
      chaves.push(k);
    }
  } catch (_) {}
  return chaves;
}

// Contagens mostradas na confirmação — o usuário precisa ver o tamanho do
// estrago antes de aceitar.
function resumoDadosParaApagar() {
  function tamanho(chave) {
    try {
      var v = JSON.parse(localStorage.getItem(chave) || '[]');
      return Array.isArray(v) ? v.length : 0;
    } catch (_) {
      return 0;
    }
  }
  return {
    lancamentos: tamanho('futurorico_transacoes'),
    investimentos: tamanho('futurorico_compras'),
    contas: tamanho('appliquei_contas'),
    cartoes: tamanho('futurorico_cartoes'),
    bens: tamanho('appliquei_bens'),
    sonhos: tamanho('appliquei_sonhos'),
  };
}

function _normalizarConfirmacaoReset(txt) {
  return String(txt == null ? '' : txt)
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(new RegExp('[\\u0300-\\u036f]', 'g'), '');
}

// Habilita o botão só quando a palavra está digitada. Chamada pelo oninput do
// campo e uma vez ao abrir o modal (para nascer desabilitado).
function validarConfirmacaoRecomecar() {
  var input = document.getElementById('inputConfirmaRecomecar');
  var btn = document.getElementById('btnConfirmaRecomecar');
  var ok = _normalizarConfirmacaoReset(input && input.value) === RESET_PALAVRA_CONFIRMACAO;
  if (btn) {
    btn.disabled = !ok;
    btn.style.opacity = ok ? '1' : '0.45';
    btn.style.cursor = ok ? 'pointer' : 'not-allowed';
  }
  return ok;
}

function abrirModalRecomecar() {
  var modal = document.getElementById('modalConfirmacao');
  if (!modal) return;
  // O modal de configurações vem depois no DOM e disputaria o mesmo z-index.
  if (typeof fecharModalConfig === 'function') fecharModalConfig();

  var r = resumoDadosParaApagar();
  var itens = [
    [r.lancamentos, 'lançamento', 'lançamentos'],
    [r.investimentos, 'investimento', 'investimentos'],
    [r.contas, 'conta', 'contas'],
    [r.cartoes, 'cartão', 'cartões'],
    [r.bens, 'bem', 'bens'],
    [r.sonhos, 'sonho', 'sonhos'],
  ]
    .filter(function (i) {
      return i[0] > 0;
    })
    .map(function (i) {
      return '<strong>' + i[0] + '</strong> ' + (i[0] === 1 ? i[1] : i[2]);
    });

  var linhaResumo = itens.length
    ? 'Hoje você tem ' + itens.join(' · ') + '.'
    : 'Não encontramos nenhum registro seu para apagar.';

  document.getElementById('modalTitulo').innerHTML =
    '<i class="ph-fill ph-warning-octagon" style="color: var(--cor-erro);"></i> Recomeçar do zero';

  document.getElementById('modalMensagem').innerHTML =
    '<span style="display:block;margin-bottom:10px;">' +
    linhaResumo +
    '</span>' +
    'Vamos apagar <strong>tudo o que você registrou</strong> — lançamentos, investimentos, contas, cartões, bens, sonhos, metas, perfil de investidor e progresso da Jornada.<br><br>' +
    '<span style="display:block;background:var(--cor-bg-erro);border:1px solid var(--cor-borda-erro);color:var(--cor-txt-erro);border-radius:9px;padding:10px 12px;font-size:12.5px;line-height:1.55;margin-bottom:14px;">' +
    '<i class="ph-fill ph-warning" style="vertical-align:-2px;"></i> <strong>Não dá para desfazer.</strong> Se você usa a Appliquei em mais de um aparelho, todos ficam vazios. ' +
    'Sua conta e sua assinatura continuam ativas.' +
    '</span>' +
    '<span style="display:block;background:var(--cor-bg-info);border:1px solid var(--cor-borda-info);color:var(--cor-txt-info);border-radius:9px;padding:10px 12px;font-size:12.5px;line-height:1.55;margin-bottom:14px;">' +
    '<i class="ph-fill ph-compass" style="vertical-align:-2px;"></i> Ao terminar, o <strong>guia de primeiros passos</strong> reaparece para levar você de volta pelo caminho — conta, receita e despesa.' +
    '</span>' +
    '<label for="inputConfirmaRecomecar" style="display:block;font-size:12px;font-weight:600;color:var(--cor-texto-secundario);margin-bottom:6px;">' +
    'Para confirmar, digite <strong style="font-family:\'DM Mono\',monospace;color:var(--cor-erro);">' +
    RESET_PALAVRA_CONFIRMACAO +
    '</strong></label>' +
    '<input type="text" id="inputConfirmaRecomecar" autocomplete="off" autocapitalize="characters" spellcheck="false" ' +
    'placeholder="' +
    RESET_PALAVRA_CONFIRMACAO +
    '" oninput="validarConfirmacaoRecomecar()" ' +
    'style="width:100%;padding:10px 13px;border:1.5px solid var(--cor-borda);border-radius:9px;font-size:14px;' +
    "font-family:'DM Mono',monospace;letter-spacing:1px;text-transform:uppercase;background:var(--cor-superficie);color:var(--cor-texto-principal);\">";

  // `background` e não `background-color`: .btn-acao pinta um gradiente verde
  // (background-image), que fica POR CIMA de qualquer background-color inline —
  // o botão destrutivo sairia idêntico ao "Salvar". O shorthand limpa a imagem.
  document.getElementById('modalAcoes').innerHTML =
    '<button class="btn-secundario" onclick="exportarDados()"><i class="ph ph-download-simple"></i> Baixar backup antes</button>' +
    '<button class="btn-acao" id="btnConfirmaRecomecar" style="background:var(--cor-erro);box-shadow:0 2px 8px rgba(220,38,38,0.25);" onclick="executarRecomecarDoZero()">' +
    '<i class="ph ph-trash"></i> Apagar tudo e recomeçar</button>';

  modal.style.display = 'flex';
  validarConfirmacaoRecomecar();
  // Teclado virtual no mobile cobriria o texto do aviso antes de ser lido.
  if (!isMobileViewport()) {
    setTimeout(function () {
      var input = document.getElementById('inputConfirmaRecomecar');
      if (input && input.focus) input.focus();
    }, 150);
  }
}

function executarRecomecarDoZero() {
  if (!validarConfirmacaoRecomecar()) {
    mostrarToast('Digite ' + RESET_PALAVRA_CONFIRMACAO + ' para confirmar.', 'aviso');
    return 0;
  }

  var btn = document.getElementById('btnConfirmaRecomecar');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-circle-notch"></i> Apagando…';
  }

  var apagadas = 0;
  listarChavesDoUsuario().forEach(function (k) {
    try {
      localStorage.removeItem(k);
      apagadas++;
    } catch (_) {}
  });

  // Recado para o guia de primeiros passos, que renasce do outro lado do
  // reload (a chave dele foi apagada agora mesmo, junto com o resto). Serve
  // só para trocar o "Bem-vindo" por um "tudo limpo, vamos de novo" — daí
  // ser sessionStorage: é um bilhete desta aba para ela mesma, que não sobe
  // para a nuvem nem reaparece no outro aparelho.
  try {
    sessionStorage.setItem('appliquei_pp_pos_reset', '1');
  } catch (_) {}

  // Empurra as deleções agora, pelos dois caminhos (ambos idempotentes):
  // o SDK manda FieldValue.delete() por chave; o beacon manda null para
  // /api/sync/push, que faz LWW por rev no servidor. Se nenhum sair a tempo,
  // os tombstones ficam em appliquei_cloud_deletions e seguem no próximo boot.
  try {
    if (window.AppliqueiCloudSync) {
      if (typeof AppliqueiCloudSync.forceFlush === 'function') AppliqueiCloudSync.forceFlush();
      if (typeof AppliqueiCloudSync.beaconNow === 'function') AppliqueiCloudSync.beaconNow();
    }
  } catch (_) {}

  mostrarToast('Pronto! Recomeçando a Appliquei do zero…', 'sucesso', 2500);

  // Recarrega em vez de zerar o estado em memória de ~20 módulos (transacoes,
  // historicoCompras, contas, bens, sonhos, dbCarteira, cartEstado…): o boot
  // relê tudo do localStorage já vazio. A espera também dá tempo do push sair.
  setTimeout(function () {
    try {
      window.location.reload();
    } catch (_) {}
  }, 1500);

  return apagadas;
}

function isMobileViewport() {
  try {
    return window.matchMedia('(max-width: 768px)').matches;
  } catch (_) {
    return window.innerWidth <= 768;
  }
}
function openMobileNav() {
  document.getElementById('mainSidebar').classList.add('mobile-open');
  document.getElementById('sidebarBackdrop').classList.add('active');
  document.body.style.overflow = 'hidden';
}
function closeMobileNav() {
  document.getElementById('mainSidebar').classList.remove('mobile-open');
  document.getElementById('sidebarBackdrop').classList.remove('active');
  document.body.style.overflow = '';
}
function toggleMobileNav() {
  const sb = document.getElementById('mainSidebar');
  if (sb.classList.contains('mobile-open')) closeMobileNav();
  else openMobileNav();
}
window.addEventListener('resize', function () {
  if (!isMobileViewport()) closeMobileNav();
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') closeMobileNav();
});

function toggleSidebar() {
  // Em mobile o toggle não recolhe — abre/fecha o drawer
  if (isMobileViewport()) {
    toggleMobileNav();
    return;
  }
  const sidebar = document.getElementById('mainSidebar'),
    icon = document.getElementById('iconToggle');
  const collapsed = sidebar.classList.toggle('collapsed');

  icon.className = collapsed ? 'ph ph-sidebar' : 'ph ph-sidebar-simple';
  document.getElementById('btnToggleSidebar').title = collapsed ? 'Expandir menu' : 'Recolher menu';

  // Troca de visual (ícone vs ícone+texto) é 100% CSS via .sidebar.collapsed .logo-txt.

  localStorage.setItem('appliquei_sidebar_collapsed', collapsed ? '1' : '0');
}

(function () {
  if (localStorage.getItem('appliquei_sidebar_collapsed') === '1') {
    const sidebar = document.getElementById('mainSidebar');
    sidebar.classList.add('collapsed');
    const icon = document.getElementById('iconToggle');
    if (icon) icon.className = 'ph ph-sidebar';
  }
})();

function atualizarUltimoSalvo() {
  const el = document.getElementById('ultimoSalvoTxt');
  if (!el) return;
  const agora = new Date();
  el.textContent = `Salvo às ${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
}

// CAUSA RAIZ de "cadastrei no celular e não apareceu no PC" (DIAGNOSTICO-SYNC.md).
//
// Este interceptador é o ÚNICO gatilho do sync: sem ele, onLocalWrite nunca é
// chamado, nenhuma chave é marcada como suja e nada é enviado — nunca.
//
// Ele era instalado com `localStorage.setItem = function(...)`. Storage é um
// legacy platform object com setter de propriedade nomeada: em navegadores que
// seguem o WebIDL à risca (Safari/iOS), atribuir uma propriedade que não é own
// property vai para o setter nomeado — grava um ITEM chamado "setItem" e NÃO
// sombreia o método do protótipo. Em Chrome sombreia e tudo funciona; no
// iPhone o interceptador ficava instalado num lugar por onde nada passava.
//
// Medido no aparelho, não deduzido: a sonda registrou
// `GRAVA futurorico_transacoes 354KB via prototipo` seguida do toast de
// sucesso e de NENHUM aviso ao sync. Duas confirmações independentes.
//
// Patch no protótipo funciona nos dois casos. O guard `this !== localStorage`
// existe porque sessionStorage compartilha este mesmo protótipo e não deve ser
// interceptado.
var _storageProto = Object.getPrototypeOf(localStorage);
var _setItemNative = _storageProto.setItem;
var _removeItemNative = _storageProto.removeItem;
var _getItemNative = _storageProto.getItem;

function _setItemOriginal(key, value) {
  return _setItemNative.call(localStorage, key, value);
}
function _getItemOriginal(key) {
  return _getItemNative.call(localStorage, key);
}

function _ehChaveApp(key) {
  return (
    typeof key === 'string' && (key.indexOf('futurorico_') === 0 || key.indexOf('appliquei_') === 0)
  );
}

// Aviso genérico de "algo do usuário mudou neste aparelho". Nasceu para o guia
// de primeiros passos marcar o passo no instante em que o lançamento entra,
// sem esperar um reload; qualquer módulo pode ouvir. Só avisa — não decide
// nada, e uma falha aqui nunca pode impedir a gravação nem o sync, por isso
// vive dentro de try/catch e checa as APIs antes de usá-las (o sandbox dos
// testes não tem CustomEvent).
function _avisarMudancaLocal(key) {
  try {
    if (typeof CustomEvent !== 'function') return;
    if (!window || typeof window.dispatchEvent !== 'function') return;
    window.dispatchEvent(new CustomEvent('appliquei:dados', { detail: { chave: key } }));
  } catch (_) {}
}

_storageProto.setItem = function (key, value) {
  if (this !== localStorage) return _setItemNative.call(this, key, value);
  return _interceptarSetItem(key, value);
};

// A versão da nuvem acabou de ser gravada no localStorage e a página vai
// recarregar em instantes. Até lá, as listas em memória do app (transacoes,
// sonhos, cartões…) são as ANTIGAS: um salvamento nessa janela gravaria a lista
// velha por cima da que acabou de chegar — e com rev novo, venceria na nuvem.
// Foi uma das portas do "sumiram lançamentos" (DIAGNOSTICO-SYNC.md, 21/12/2026).
function _escritaBloqueadaPeloSync(key) {
  try {
    return !!(
      window.AppliqueiCloudSync &&
      typeof AppliqueiCloudSync.escritaBloqueada === 'function' &&
      AppliqueiCloudSync.escritaBloqueada(key)
    );
  } catch (_) {
    return false;
  }
}

function _interceptarSetItem(key, value) {
  if (_escritaBloqueadaPeloSync(key)) {
    try {
      console.warn('[Appliquei] gravação ignorada: recarregando com a versão da nuvem', key);
    } catch (_) {}
    return;
  }
  // Migrações de boot reescrevem várias keys com o MESMO conteúdo (ex.: futurorico_transacoes
  // na linha 5470, futurorico_cartoes na 5432). Sem este short-circuit, o sync cloud
  // marcaria essas keys como "alteradas agora" e o pull subsequente perderia escritas
  // genuínas vindas de outros devices (mobile → web): localRev=Date.now() > remoteRev.
  var prev = null;
  var notify = true;
  if (_ehChaveApp(key)) {
    try {
      prev = _getItemOriginal(key);
    } catch (_) {}
    if (prev === String(value)) notify = false;
  }
  _setItemOriginal(key, value);
  if (_ehChaveApp(key)) {
    atualizarUltimoSalvo();
    _avisarMudancaLocal(key);
  }
  if (
    notify &&
    window.AppliqueiCloudSync &&
    typeof AppliqueiCloudSync.onLocalWrite === 'function'
  ) {
    try {
      AppliqueiCloudSync.onLocalWrite(key);
    } catch (_) {}
  }
}

function _removeItemOriginal(key) {
  return _removeItemNative.call(localStorage, key);
}

_storageProto.removeItem = function (key) {
  if (this !== localStorage) return _removeItemNative.call(this, key);
  return _interceptarRemoveItem(key);
};

function _interceptarRemoveItem(key) {
  if (_escritaBloqueadaPeloSync(key)) return;
  var existed = false;
  if (_ehChaveApp(key)) {
    try {
      existed = _getItemOriginal(key) !== null;
    } catch (_) {}
  }
  _removeItemOriginal(key);
  if (_ehChaveApp(key)) {
    atualizarUltimoSalvo();
    _avisarMudancaLocal(key);
  }
  if (
    existed &&
    window.AppliqueiCloudSync &&
    typeof AppliqueiCloudSync.onLocalDelete === 'function'
  ) {
    try {
      AppliqueiCloudSync.onLocalDelete(key);
    } catch (_) {}
  }
}

// ============================================================
// --- Tinta legível sobre uma cor de fundo ---
// ============================================================
// Avatares, selos e a régua do score pintam um bloco com a cor da categoria e
// escrevem por cima. O app escrevia SEMPRE em branco — o que é certo sobre
// roxo (#7c3aed, 5,7:1) e errado sobre âmbar (#f59e0b, 2,15:1) ou verde-menta
// (#10b981, 2,54:1). E não é um defeito só do tema escuro: o âmbar reprova
// igual no claro, porque quem manda é a cor do BLOCO, não a do tema.
//
// A decisão é a luminância relativa do fundo (WCAG 2.x). O ponto de virada
// fica em ~0,18: abaixo dele o branco ganha, acima dele a tinta escura ganha.
// Medido em todas as cores de marca do app, o pior caso do lado escolhido é
// 4,56:1 — passa AA para texto normal.
var TINTA_CLARA = '#ffffff';
var TINTA_ESCURA = '#0b0f0c';

function _canalLinear(c) {
  c /= 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

// Aceita #rgb, #rrggbb e rgb()/rgba(). Devolve null se não reconhecer.
function corParaRGB(cor) {
  var s = String(cor || '').trim();
  var m = s.match(/^#([0-9a-f]{3})$/i);
  if (m) {
    return [
      parseInt(m[1][0] + m[1][0], 16),
      parseInt(m[1][1] + m[1][1], 16),
      parseInt(m[1][2] + m[1][2], 16),
    ];
  }
  m = s.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    var n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    var p = m[1].split(',').map(function (x) {
      return parseFloat(x);
    });
    if (
      p.length >= 3 &&
      p.every(function (x) {
        return !isNaN(x);
      })
    ) {
      return [p[0], p[1], p[2]];
    }
  }
  return null;
}

function luminanciaRelativa(cor) {
  var rgb = corParaRGB(cor);
  if (!rgb) return null;
  return (
    0.2126 * _canalLinear(rgb[0]) + 0.7152 * _canalLinear(rgb[1]) + 0.0722 * _canalLinear(rgb[2])
  );
}

// Cor de texto legível sobre `fundo`. Cor desconhecida (gradiente, var(),
// currentColor) cai no branco — o comportamento antigo, sem piorar nada.
function tintaSobre(fundo) {
  var l = luminanciaRelativa(fundo);
  if (l == null) return TINTA_CLARA;
  return l > 0.19 ? TINTA_ESCURA : TINTA_CLARA;
}

// ============================================================
// === LOGO DO ATIVO ==========================================
// ============================================================
//
// Um ponto só para desenhar a marca de um ativo, usado por todas as telas que
// listam ativo. Antes cada tela desenhava o seu quadradinho com a inicial; o
// logo entra por cima disso, e o monograma continua sendo o chão quando não
// há imagem — que é o caso comum e esperado em FII, Tesouro, cripto e ticker
// recém-listado.
//
// A imagem vem de /api/logo (proxy no nosso domínio, ver api/market.js) e
// NUNCA de um CDN de terceiro direto: a requisição de imagem sai do navegador
// com IP e Referer, e isso entregaria a carteira da pessoa a quem serve o
// arquivo.

/** Cor de fundo do monograma, estável por ticker quando a tela não manda uma. */
var LOGO_PALETA = [
  '#10b981',
  '#059669',
  '#14b8a6',
  '#0d9488',
  '#0ea5e9',
  '#6366f1',
  '#8b5cf6',
  '#f59e0b',
];
function corMonogramaAtivo(ticker) {
  var t = String(ticker || '');
  var soma = 0;
  for (var i = 0; i < t.length; i++) soma = (soma + t.charCodeAt(i) * (i + 1)) % 9973;
  return LOGO_PALETA[soma % LOGO_PALETA.length];
}

/** Iniciais do monograma: as letras do ticker, sem o número da classe. */
function monogramaAtivo(ticker) {
  var t = String(ticker || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  var letras = t.replace(/[0-9]/g, '');
  return (letras || t).slice(0, 2) || '—';
}

/**
 * Marca do ativo pronta para injetar em innerHTML.
 *
 * @param {string} ticker
 * @param {object} [opts]
 * @param {string} [opts.classe]  classe do contêiner (default 'ativo-marca')
 * @param {string} [opts.cor]     cor do monograma; se ausente, derivada do ticker
 * @param {number} [opts.tamanho] lado em px; omitido, quem dimensiona é o CSS
 *   da classe passada (é o caso das telas que já tinham o seu quadradinho)
 * @param {boolean} [opts.semBusca] só monograma, sem pedir imagem ao servidor
 * @param {string} [opts.extraStyle]
 */
function logoAtivoHTML(ticker, opts) {
  var o = opts || {};
  var tk = String(ticker || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  var cor = o.cor || corMonogramaAtivo(tk);
  var classe = o.classe || 'ativo-marca';
  var inicial = monogramaAtivo(tk);
  // Sem `tamanho` o dimensionamento fica com o CSS: as telas que já tinham um
  // quadradinho (o .rich-avatar do Patrimônio, por exemplo) mudam de lado
  // conforme a largura, e um width inline venceria essas media queries.
  var caixa = o.tamanho
    ? 'width:' +
      o.tamanho +
      'px;height:' +
      o.tamanho +
      'px;font-size:' +
      Math.round(o.tamanho * 0.38) +
      'px;'
    : '';
  var estilo =
    'background:' + cor + ';color:' + tintaSobre(cor) + ';' + caixa + (o.extraStyle || '');

  // Sem ticker (renda fixa sem papel, conta) não há o que buscar: só
  // monograma. `semBusca` é a mesma decisão tomada por quem chama, para os
  // papéis que sabidamente não têm emissor listado — Tesouro, CDB, fundo de
  // previdência. Uma requisição por linha para receber 204 é gasto puro.
  if (!tk || o.semBusca) {
    return (
      '<div class="' + classe + '" style="' + estilo + '">' + escaparHtmlAtivo(inicial) + '</div>'
    );
  }

  // O <img> nasce por cima do monograma e se apaga sozinho se a resposta for
  // 204 ou erro — `onerror` inline porque estas listas são montadas por
  // innerHTML, sem ponto de anexar listener depois.
  return (
    '<div class="' +
    classe +
    '" style="' +
    estilo +
    '">' +
    '<span class="ativo-marca-inicial">' +
    escaparHtmlAtivo(inicial) +
    '</span>' +
    '<img class="ativo-marca-img" alt="" aria-hidden="true" loading="lazy" decoding="async"' +
    ' src="/api/logo/' +
    encodeURIComponent(tk) +
    '"' +
    ' onerror="this.remove()" onload="if(!this.naturalWidth)this.remove()">' +
    '</div>'
  );
}

function escaparHtmlAtivo(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// ════════════════════════════════════════════════════════════
// DIA ÚTIL — quando o dinheiro cai de verdade
// ════════════════════════════════════════════════════════════
//
// Muita gente recebe no "5º dia útil", e quem recebe num dia fixo (15 e 30)
// costuma ver o pagamento antecipado quando o dia cai num fim de semana ou
// feriado. Sem isto, o salário do dia 15 que cai num domingo somava no saldo
// do app no domingo, e o banco só mostrava o dinheiro na sexta ou na segunda.
//
// Feriados: só os NACIONAIS em que os bancos não abrem (calendário da
// Febraban): os fixos, mais Carnaval (segunda e terça), Sexta-feira Santa e
// Corpus Christi, que dependem da Páscoa. Feriado estadual ou municipal fica
// de fora: o app não sabe a cidade da pessoa.

/** Domingo de Páscoa (algoritmo gregoriano anônimo). */
function appliqueiPascoa(ano) {
  var a = ano % 19;
  var b = Math.floor(ano / 100);
  var c = ano % 100;
  var d = Math.floor(b / 4);
  var e = b % 4;
  var f = Math.floor((b + 8) / 25);
  var g = Math.floor((b - f + 1) / 3);
  var h = (19 * a + b - d - g + 15) % 30;
  var i = Math.floor(c / 4);
  var k = c % 4;
  var l = (32 + 2 * e + 2 * i - h - k) % 7;
  var m = Math.floor((a + 11 * h + 22 * l) / 451);
  var mes = Math.floor((h + l - 7 * m + 114) / 31);
  var dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

function _appliqueiYmd(d) {
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

var _appliqueiFeriadosCache = {};

/** Conjunto de 'yyyy-mm-dd' dos feriados bancários nacionais do ano. */
function appliqueiFeriadosNacionais(ano) {
  if (_appliqueiFeriadosCache[ano]) return _appliqueiFeriadosCache[ano];
  var fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '12-25'];
  // Dia da Consciência Negra é feriado nacional desde 2024 (Lei 14.759/2023).
  if (ano >= 2024) fixos.push('11-20');
  var set = {};
  fixos.forEach(function (md) {
    set[ano + '-' + md] = true;
  });
  var pascoa = appliqueiPascoa(ano);
  [-48, -47, -2, 60].forEach(function (delta) {
    var d = new Date(pascoa.getFullYear(), pascoa.getMonth(), pascoa.getDate() + delta);
    set[_appliqueiYmd(d)] = true;
  });
  _appliqueiFeriadosCache[ano] = set;
  return set;
}

function appliqueiEhDiaUtil(d) {
  var dow = d.getDay();
  if (dow === 0 || dow === 6) return false;
  return !appliqueiFeriadosNacionais(d.getFullYear())[_appliqueiYmd(d)];
}

/** Dia `dia` do mês, limitado ao último dia (31 em fevereiro → 28/29). */
function appliqueiDiaNoMes(ano, mes, dia) {
  var ultimo = new Date(ano, mes + 1, 0).getDate();
  return new Date(ano, mes, Math.max(1, Math.min(Number(dia) || 1, ultimo)));
}

/**
 * Data ('yyyy-mm-dd') em que um lançamento recorrente cai no mês `mes`
 * (0-11) de `ano`, segundo a regra:
 *   { tipo: 'dia' }                     → no dia `dia` (limitado ao mês)
 *   { tipo: 'util_anterior', dia }      → no dia; se não for útil, antes
 *   { tipo: 'util_seguinte', dia }      → no dia; se não for útil, depois
 *   { tipo: 'util_n', n }               → no n-ésimo dia útil do mês
 * O resultado nunca sai do mês: o ajuste que atravessaria a virada (dia 1º
 * num sábado, antecipado) vai para o outro lado. Assim a competência do
 * lançamento continua sendo o mês dele.
 */
function appliqueiDataPelaRegra(ano, mes, regra) {
  var r = regra || {};
  var tipo = r.tipo || 'dia';
  if (tipo === 'util_n') {
    var n = Math.max(1, parseInt(r.n, 10) || 1);
    var ultimoDia = new Date(ano, mes + 1, 0).getDate();
    var conta = 0;
    var ultimoUtil = null;
    for (var dia = 1; dia <= ultimoDia; dia++) {
      var d = new Date(ano, mes, dia);
      if (!appliqueiEhDiaUtil(d)) continue;
      conta++;
      ultimoUtil = d;
      if (conta === n) return _appliqueiYmd(d);
    }
    // Pediu mais dias úteis do que o mês tem: fica no último.
    return _appliqueiYmd(ultimoUtil || new Date(ano, mes, ultimoDia));
  }
  var base = appliqueiDiaNoMes(ano, mes, r.dia);
  if (tipo !== 'util_anterior' && tipo !== 'util_seguinte') return _appliqueiYmd(base);
  if (appliqueiEhDiaUtil(base)) return _appliqueiYmd(base);
  var passo = tipo === 'util_anterior' ? -1 : 1;
  var procurar = function (p) {
    var x = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    for (var i = 0; i < 31; i++) {
      x.setDate(x.getDate() + p);
      if (x.getMonth() !== mes) return null;
      if (appliqueiEhDiaUtil(x)) return x;
    }
    return null;
  };
  var achado = procurar(passo) || procurar(-passo) || base;
  return _appliqueiYmd(achado);
}

/** Texto curto da regra, para o resumo e o extrato. */
function appliqueiDescreverRegraDia(regra) {
  if (!regra || !regra.tipo || regra.tipo === 'dia') return '';
  if (regra.tipo === 'util_n') return (parseInt(regra.n, 10) || 1) + 'º dia útil';
  if (regra.tipo === 'util_anterior') return 'dia útil anterior se cair em folga';
  if (regra.tipo === 'util_seguinte') return 'dia útil seguinte se cair em folga';
  return '';
}
