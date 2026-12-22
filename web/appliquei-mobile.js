// ============================================================
// --- App mobile: barra inferior, tela "Mais" e voltar ---
// ============================================================
// No celular o app era o site de desktop espremido: o menu morava atrás de
// um ☰ no canto, cada troca de tela custava dois toques e nada dizia onde a
// pessoa estava. Aqui fica a casca de app que vale só até 768px:
//
//   - uma barra fixa embaixo, na zona do polegar, com as telas de uso
//     diário, duas de cada lado do "+" de cadastro (a última é o "Mais");
//   - a tela "Mais", que reúne as demais seções e as preferências que antes
//     viviam no rodapé da sidebar;
//   - um "‹ Mais" no topo das telas que se abre a partir dela.
//
// A casca NÃO duplica lógica: navegar é clicar no botão da sidebar (que já
// chama mudarAba com o callback certo — Info Mercado carrega notícias, por
// exemplo), e o "+" reaproveita o menu de cadastro global. No desktop nada
// disto aparece; o CSS esconde a barra e a seção "Mais" acima de 768px.

var MOB_ABAS_BARRA = ['controle', 'meu_patrimonio', 'carteira'];
var MOB_ABA_MAIS = 'mais_mobile';

function mobEhCelular() {
  return !!(window.matchMedia && window.matchMedia('(max-width: 768px)').matches);
}

/** Leva à seção pelo mesmo caminho do menu lateral. */
function mobIrPara(idAba) {
  if (typeof fecharMenuCadastro === 'function') fecharMenuCadastro();
  // Trocar de aba fecha a folha aberta (ela iria junto para a aba nova).
  if (document.body.classList.contains('mob-folha-aberta')) mobFolhaFechar();
  if (idAba === MOB_ABA_MAIS) {
    mobMostrarMais();
    return;
  }
  const btn = Array.from(document.querySelectorAll('#mainSidebar .menu-btn')).find((b) =>
    (b.getAttribute('onclick') || '').includes("'" + idAba + "'")
  );
  if (btn) btn.click();
  // O Início abre sempre na linha do mês: Lançamentos, Próximos meses e as
  // outras páginas dele são lugares de passagem, com "‹ Início" para voltar.
  if (idAba === 'controle' && mobEhCelular()) mobSegControle('resumo');
  // mudarAba já sincroniza no fim; repetir aqui garante a barra certa mesmo
  // se o render da aba lançar no meio do caminho.
  mobSincronizarAba(idAba);
}

/**
 * A seção "Mais" não tem botão na sidebar (no desktop a própria sidebar já é
 * o "mais"), então a troca é feita aqui, espelhando o que mudarAba faz.
 */
function mobMostrarMais() {
  const sec = document.getElementById(MOB_ABA_MAIS);
  if (!sec) return;
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('ativa'));
  document.querySelectorAll('.menu-btn').forEach((b) => b.classList.remove('ativo'));
  sec.classList.add('ativa');
  document.body.classList.remove('controle-ativo');
  if (typeof fecharPainelLancamento === 'function') fecharPainelLancamento();
  mobAtualizarMais();
  mobSincronizarAba(MOB_ABA_MAIS);
}

/**
 * Acende a aba certa da barra e decide se a tela ganha o "‹ Mais".
 * Chamada por mudarAba a cada troca — é o único ponto que sabe a aba nova.
 */
function mobSincronizarAba(idAba) {
  const naBarra = MOB_ABAS_BARRA.indexOf(idAba) > -1 || idAba === MOB_ABA_MAIS;
  const acesa = naBarra ? idAba : MOB_ABA_MAIS;
  document.querySelectorAll('#mobTabbar .mob-tab[data-aba]').forEach((t) => {
    const on = t.dataset.aba === acesa;
    t.classList.toggle('ativo', on);
    if (on) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });
  document.body.classList.toggle('mob-secundaria', !naBarra);
  if (typeof _mobIconesBarra === 'function') _mobIconesBarra();
  // App de verdade abre a tela nova no topo. O rolador é .main-content.
  if (mobEhCelular()) {
    const rol = document.querySelector('.main-content');
    if (rol) rol.scrollTop = 0;
  }
}

/** Espelha na tela "Mais" o que a sidebar sabe: conta, tema, valores, salvo. */
function mobAtualizarMais() {
  const copia = (de, para) => {
    const a = document.getElementById(de);
    const b = document.getElementById(para);
    if (a && b) b.textContent = (a.textContent || '').trim();
  };
  copia('sidebarAuthEmail', 'mobContaEmail');
  copia('sidebarAuthBtnLabel', 'mobAuthLabel');
  copia('ultimoSalvoTxt', 'mobUltimoSalvo');

  const email = document.getElementById('mobContaEmail');
  const avatar = document.getElementById('mobContaAvatar');
  if (avatar && email) {
    const t = (email.textContent || '').trim();
    avatar.textContent = t && t !== 'Conta' ? t.charAt(0).toUpperCase() : '?';
  }

  const liga = (id, on) => {
    const el = document.getElementById(id);
    if (el) el.setAttribute('aria-checked', on ? 'true' : 'false');
  };
  liga('mobPrefTema', document.body.classList.contains('dark'));
  liga('mobPrefValores', document.body.classList.contains('valores-ocultos'));
}

function mobAlternarTema() {
  if (typeof toggleDarkMode === 'function') toggleDarkMode();
  mobAtualizarMais();
}

function mobAlternarValores() {
  if (typeof toggleValoresOcultos === 'function') toggleValoresOcultos();
  mobAtualizarMais();
}

// Voltar ao desktop com a tela "Mais" aberta deixaria a página em branco:
// ela não existe acima de 768px. Cai no Controle, a tela inicial.
function _mobAoRedimensionar() {
  const sec = document.getElementById(MOB_ABA_MAIS);
  if (!mobEhCelular() && sec && sec.classList.contains('ativa')) mobIrPara('controle');
}

document.addEventListener('DOMContentLoaded', function () {
  const ativa = document.querySelector('.section.ativa');
  mobSincronizarAba(ativa ? ativa.id : 'controle');
  window.addEventListener('resize', _mobAoRedimensionar);
});

// A página nunca rola: o body tem a altura da tela e quem rola é o
// .main-content. Mas o iPhone, ao abrir o teclado num campo, empurra a
// JANELA para cima para mostrar o campo — e não a devolve quando o teclado
// fecha. No app instalado isso deixava o topo cortado sob a barra de status e
// uma faixa vazia abaixo da barra inferior até fechar o app. Sem campo em
// foco, qualquer deslocamento da janela é esse resto: volta para o zero.
function mobDesfazerDeslocamento() {
  if (!mobEhCelular()) return;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
  if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }
}
document.addEventListener('focusout', function () {
  setTimeout(mobDesfazerDeslocamento, 80);
});
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', function () {
    setTimeout(mobDesfazerDeslocamento, 80);
  });
}
window.addEventListener('pageshow', mobDesfazerDeslocamento);
document.addEventListener('visibilitychange', function () {
  if (!document.hidden) mobDesfazerDeslocamento();
});

// ------------------------------------------------------------
// Controle no celular: Resumo | Extrato | Projeção
// ------------------------------------------------------------
// A seção empilhava indicadores, alertas, vencimentos, saúde, composição,
// extrato e DRE — umas quatro telas de rolagem. No celular ela vira páginas
// que trocam o conteúdo no mesmo espaço. Quem diz a que página cada bloco
// pertence é o próprio HTML (data-mob-aba); aqui só se troca o estado.
//
// Desde dez/2026 não há mais abas: 'resumo' é a linha do mês
// (appliquei-inicio-linha.js) e as outras se abrem a partir dela, com
// "‹ Início" no alto para voltar.
var MOB_SEG_CONTROLE = ['resumo', 'extrato', 'projecao', 'gastos', 'fecha'];

function _mobTituloPagina(aba) {
  const mes =
    typeof visaoMes !== 'undefined' && typeof visaoAno !== 'undefined'
      ? new Date(visaoAno, visaoMes, 1).toLocaleDateString('pt-BR', { month: 'long' })
      : '';
  const h = new Date();
  const passado =
    typeof visaoMes !== 'undefined' &&
    (visaoAno < h.getFullYear() || (visaoAno === h.getFullYear() && visaoMes < h.getMonth()));
  return {
    extrato: 'Lançamentos de ' + mes,
    // "Passado" troca para "Últimos 12 meses" (mudarMesesDRE).
    projecao: (document.getElementById('tituloProjecao') || {}).textContent || 'Próximos meses',
    gastos: 'Para onde foi o dinheiro de ' + mes,
    fecha: passado ? 'Como ' + mes + ' fechou' : 'Como ' + mes + ' deve fechar',
  }[aba];
}

function mobSegControle(aba) {
  if (MOB_SEG_CONTROLE.indexOf(aba) === -1) return;
  const sec = document.getElementById('controle');
  if (!sec) return;
  sec.dataset.mobAbaAtiva = aba;
  try {
    sessionStorage.setItem(MOB_SEG_CHAVE, aba);
  } catch (e) {}
  document.querySelectorAll('#mobSegControle [data-mob-seg]').forEach((b) => {
    b.setAttribute('aria-selected', b.dataset.mobSeg === aba ? 'true' : 'false');
  });
  const tit = document.getElementById('mobVoltarTit');
  if (tit) tit.textContent = _mobTituloPagina(aba) || '';
  const rol = document.querySelector('.main-content');
  const seg = document.getElementById('mobSegControle');
  // Volta ao começo da aba, mas sem esconder a própria barra de abas.
  if (rol && seg && rol.scrollTop > seg.offsetTop) rol.scrollTop = seg.offsetTop;
}

// ------------------------------------------------------------
// DRE no celular: gráfico do resultado + um cartão por mês
// ------------------------------------------------------------
// A DRE é uma tabela de 12 a 48 colunas; com a primeira coluna fixa, numa
// tela de 390px cabia um mês e pouco por vez, e comparar meses exigia rolar
// de lado e decorar números. A pergunta da Projeção é "vou ficar no vermelho
// em algum mês?" — então o celular mostra primeiro a resposta (barras e um
// alerta do primeiro mês negativo) e depois o detalhe, um mês por cartão,
// só com as linhas que tiveram movimento. A tabela segue a um toque.
//
// Os números chegam prontos de atualizarTelaControle: nada é recalculado.

function _mobDreClasse(v, d) {
  if (v < 0) return 'neg';
  if (v < d.metaVermelha) return 'baixo';
  if (v >= d.metaVerde) return 'ok';
  return 'neutro';
}

function _mobDreFmt(v) {
  return typeof formatarMoeda === 'function'
    ? formatarMoeda(v)
    : 'R$ ' +
        Number(v || 0)
          .toFixed(2)
          .replace('.', ',');
}

function mobRenderDRE(d) {
  const alvo = document.getElementById('mobDRE');
  if (!alvo || !d || !Array.isArray(d.meses) || !d.meses.length) return;
  _mobDreUltimo = d;
  // Dez/2026: "Próximos meses" é a página de appliquei-inicio-paginas.js
  // (vai faltar dinheiro?, a sobra de cada mês, quando dá?, os sonhos), com
  // os mesmos números desta DRE.
  if (typeof pgProxRender === 'function') return pgProxRender(d);
  if (typeof projPreparar !== 'function') return;
  // Projeção do caixa (appliquei-projecao-caixa.js): a resposta em palavras
  // ("vai faltar dinheiro?") e a linha com os valores, os alertas com o
  // motivo, o "E se…?", o que muda (as primeiras linhas) e o mês a mês com
  // os meses fechados — tudo numa coluna curta, sem arrastar de lado. O
  // "entra e sai" em barras saiu do celular: cada mês da lista já traz a
  // barrinha e, aberto, o que entra e o que sai.
  const p = projPreparar(d);
  if (_mobDreAberto == null || _mobDreAberto >= d.meses.length) _mobDreAberto = -1;
  alvo.innerHTML =
    projHtmlTopo(p) +
    projHtmlAlertas(p) +
    '<button type="button" class="pj-btn2 pj-simular" onclick="projSimAbrir()"><i class="ph ph-plus" aria-hidden="true"></i> E se…? Simular uma compra ou entrada</button>' +
    projHtmlOQueMuda(p, _mobDreMudaTudo ? 0 : 4) +
    '<section class="mdre-mm" aria-label="Mês a mês"><h3 class="mdre-mm-tit">Mês a mês</h3><div class="mdre-mm-lista" id="mdreLista">' +
    _mobDreLista(d) +
    '</div><p class="pj-nota">A barrinha de cada mês é quanto do que entra já tem destino. Vermelha: sai mais do que entra.</p></section>';
}

var _mobDreAberto = null;
// "O que muda" abre com 4 linhas; "Ver mais" mostra todas até sair da aba.
var _mobDreMudaTudo = false;

function mobDreMudaTudo() {
  _mobDreMudaTudo = true;
  if (_mobDreUltimo) mobRenderDRE(_mobDreUltimo);
}

function _mobDreLista(d) {
  const fmt = _mobDreFmt;
  const p = typeof projUltimo !== 'undefined' && projUltimo ? projUltimo : d;
  return d.meses
    .map((m, i) => {
      const v = m.saldoAcumulado || 0;
      const atual = i === d.indiceAtual;
      const aberto = i === _mobDreAberto;
      const comp = typeof projComprometido === 'function' ? projComprometido(m) : 0;
      return (
        '<div class="mdre-mes-item' +
        (atual ? ' atual' : '') +
        (aberto ? ' aberto' : '') +
        (v < 0 ? ' neg' : '') +
        '" id="mdreMes' +
        i +
        '"><button type="button" class="mdre-mes-cab" aria-expanded="' +
        aberto +
        '" onclick="mobDreIrPara(' +
        i +
        ', true)"><span class="mdre-mes-rot">' +
        d.rotulos[i] +
        (atual ? '<em>agora</em>' : '') +
        '</span><span class="pj-comp' +
        (comp > 100 ? ' estourou' : '') +
        '" aria-hidden="true"><i style="width:' +
        Math.min(100, comp) +
        '%"></i></span><span class="mdre-mes-v valor-mascarado ' +
        _mobDreClasse(v, d) +
        '">' +
        fmt(v) +
        '</span><i class="ph ph-caret-down mdre-mes-seta" aria-hidden="true"></i></button>' +
        (aberto && typeof projHtmlMes === 'function' ? projHtmlMes(p, i) : '') +
        '</div>'
      );
    })
    .join('');
}

/** Abre o mês i na lista (tocar na barra ou no mês) e acende a barra dele. */
function mobDreIrPara(i, alternar) {
  const d = _mobDreUltimo;
  if (!d) return;
  _mobDreAberto = alternar && _mobDreAberto === i ? -1 : i;
  const lista = document.getElementById('mdreLista');
  if (lista) lista.innerHTML = _mobDreLista(d);
  _mobDreAcender(i);
  const el = document.getElementById('mdreMes' + i);
  if (el && _mobDreAberto === i && typeof el.scrollIntoView === 'function') {
    try {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (_e) {}
  }
}

function _mobDreAcender(i) {
  document.querySelectorAll('#mobDRE .mdre-barra').forEach((b) => {
    b.classList.toggle('sel', Number(b.dataset.i) === i);
  });
}

// ------------------------------------------------------------
// Extrato no celular: ações por deslize (ou toque)
// ------------------------------------------------------------
// Cada linha trazia três ou quatro ícones de ~20px (pagar, desfazer,
// editar, excluir) lado a lado — pequenos para o dedo e perigosamente
// perto um do outro: excluir ficava a 8px de editar. No celular os mesmos
// botões viram um painel que entra pela direita, com alvos de 56px, ao
// deslizar a linha para a esquerda ou ao tocar nela. Os botões são os
// originais (mesmos onclick); só a apresentação muda.
var _mobExtToque = null;

function _mobExtFecharTodos(exceto) {
  document.querySelectorAll('#extratoUnificado .extrato-item.mob-acoes').forEach((el) => {
    if (el !== exceto) el.classList.remove('mob-acoes');
  });
}

function _mobLigarExtrato() {
  const lista = document.getElementById('extratoUnificado');
  if (!lista || lista.dataset.mobAcoes) return;
  lista.dataset.mobAcoes = '1';

  lista.addEventListener(
    'touchstart',
    (e) => {
      const item = e.target.closest('.extrato-item');
      if (!item || !mobEhCelular()) return;
      const t = e.touches[0];
      _mobExtToque = { item, x: t.clientX, y: t.clientY, decidido: false };
    },
    { passive: true }
  );
  lista.addEventListener(
    'touchmove',
    (e) => {
      if (!_mobExtToque || _mobExtToque.decidido) return;
      const t = e.touches[0];
      const dx = t.clientX - _mobExtToque.x;
      const dy = t.clientY - _mobExtToque.y;
      if (Math.abs(dx) < 28 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      _mobExtToque.decidido = true;
      if (dx < 0) {
        _mobExtFecharTodos(_mobExtToque.item);
        _mobExtToque.item.classList.add('mob-acoes');
      } else {
        _mobExtToque.item.classList.remove('mob-acoes');
      }
    },
    { passive: true }
  );
  lista.addEventListener('touchend', () => {
    _mobExtToque = null;
  });

  // Toque simples na linha (fora dos botões) abre a edição; o deslize mostra
  // as ações (pagar, editar, excluir) para quem conhece o gesto.
  lista.addEventListener('click', (e) => {
    if (!mobEhCelular()) return;
    if (e.target.closest('button')) {
      _mobExtFecharTodos(null);
      return;
    }
    const item = e.target.closest('.extrato-item');
    if (!item) return;
    // A linha da fatura abre as compras (onclick dela); as ações vêm no deslize.
    if (item.classList.contains('ext-fatura-linha')) {
      _mobExtFecharTodos(null);
      return;
    }
    // Toque na linha abre a edição (com Excluir dentro) — era linha → lápis,
    // e o lápis só aparecia depois de descobrir o toque. Painel aberto pelo
    // deslize fecha com o toque, como antes; linha sem edição (ex.: aporte de
    // investimento) continua mostrando as ações.
    if (item.classList.contains('mob-acoes')) {
      item.classList.remove('mob-acoes');
      return;
    }
    // Toque na linha abre a folha do lançamento (pagar, outro valor, adiar,
    // editar, excluir) — canvas "Detalhe do lançamento".
    const editar = item.querySelector('button[onclick^="prepararEdicao"]');
    const idLinha =
      editar && (editar.getAttribute('onclick').match(/prepararEdicao\('([^']+)'\)/) || [])[1];
    if (
      idLinha &&
      typeof transacoes !== 'undefined' &&
      transacoes.some((x) => String(x.id) === idLinha)
    ) {
      _mobExtFecharTodos(null);
      mobLancFolha(idLinha);
      return;
    }
    if (editar) {
      _mobExtFecharTodos(null);
      editar.click();
      return;
    }
    _mobExtFecharTodos(item);
    item.classList.add('mob-acoes');
  });
}

document.addEventListener('DOMContentLoaded', _mobLigarExtrato);

// Topo do extrato no celular: cinco caixas coloridas lado a lado viravam uma
// faixa deslizante em que só cabiam duas e meia. A pergunta de quem abre o
// extrato é "quanto entrou, quanto gastei, quanto guardei" — três números e
// uma barra que divide o que entrou entre os destinos. Os totais chegam
// prontos de atualizarTelaControle (os mesmos das caixas do desktop).
function mobRenderExtratoResumo(t) {
  const alvo = document.getElementById('mobExtResumo');
  if (!alvo || !t) return;
  // Dez/2026: Entra / Sai / Guarda viram filtros, com o "Para arrumar" e o
  // previsto numa linha (appliquei-inicio-paginas.js).
  if (typeof pgLancRender === 'function') return pgLancRender(t);
  const fmt = _mobDreFmt;
  const gastou = (t.despesas || 0) + (t.cartao || 0);
  const guardou = (t.investido || 0) + (t.sonhos || 0);
  const base = Math.max(t.receitas || 0, gastou + guardou, 1);
  const fatias = [
    ['desp', t.despesas, 'Despesas'],
    ['cartao', t.cartao, 'Cartão'],
    ['inv', t.investido, 'Investido'],
    ['sonho', t.sonhos, 'Sonhos'],
  ].filter((f) => (f[1] || 0) > 0.005);
  const barra = fatias
    .map(
      (f) => '<i class="' + f[0] + '" style="width:' + ((f[1] / base) * 100).toFixed(2) + '%"></i>'
    )
    .join('');
  const legenda = fatias
    .map(
      (f) =>
        '<span class="' +
        f[0] +
        '"><b></b>' +
        f[2] +
        ' <strong class="valor-mascarado">' +
        fmt(f[1]) +
        '</strong></span>'
    )
    .join('');
  const col = (rot, v, cls, sinal) =>
    '<div class="mer-col"><span>' +
    rot +
    '</span><strong class="valor-mascarado ' +
    cls +
    '">' +
    (v > 0.005 ? sinal : '') +
    fmt(v) +
    '</strong></div>';
  alvo.innerHTML =
    '<div class="mer-cols">' +
    col('Entrou', t.receitas || 0, 'verde', '+') +
    col('Gastou', gastou, 'vermelho', '−') +
    col('Guardou', guardou, 'azul', '') +
    '</div>' +
    (barra ? '<div class="mer-barra" aria-hidden="true">' + barra + '</div>' : '') +
    (fatias.length > 1 ? '<div class="mer-legenda">' + legenda + '</div>' : '');
}

// ------------------------------------------------------------
// Micro: comportamentos de app
// ------------------------------------------------------------

// Tocar de novo na aba que já está acesa volta ao topo (padrão iOS/Android).
// A troca de aba já faz isso; aqui é o caso de quem rolou e quer subir.
function _mobTocarAbaAtiva(e) {
  const tab = e.target.closest('.mob-tab[data-aba]');
  if (!tab || !tab.classList.contains('ativo')) return;
  const ativa = document.querySelector('.section.ativa');
  // "Mais" aceso com uma tela secundária aberta: aí o toque volta ao Mais.
  if (tab.dataset.aba === MOB_ABA_MAIS && ativa && ativa.id !== MOB_ABA_MAIS) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  const sec = document.getElementById('controle');
  if (tab.dataset.aba === 'controle' && sec && sec.dataset.mobAbaAtiva !== 'resumo') {
    mobSegControle('resumo');
    return;
  }
  const rol = document.querySelector('.main-content');
  if (rol) rol.scrollTo({ top: 0, behavior: 'smooth' });
}

// Ícone da aba acesa preenchido, como nos apps nativos: a forma diz onde a
// pessoa está antes da cor.
function _mobIconesBarra() {
  document.querySelectorAll('#mobTabbar .mob-tab[data-aba] > i').forEach((i) => {
    const acesa = i.parentElement.classList.contains('ativo');
    i.classList.toggle('ph-fill', acesa);
    i.classList.toggle('ph', !acesa);
  });
}

// A barra de status do celular acompanha o fundo do app (claro/escuro), em
// vez de uma faixa verde fixa por cima de uma página clara.
function _mobCorBarraStatus() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta || !mobEhCelular()) return;
  meta.setAttribute('content', document.body.classList.contains('dark') ? '#0b1410' : '#f2f5f2');
}

// A aba do Controle (Resumo/Extrato/Projeção) sobrevive a ir e voltar.
var MOB_SEG_CHAVE = 'appliquei_mob_seg_controle';
function _mobRestaurarSegControle() {
  let salvo = null;
  try {
    salvo = sessionStorage.getItem(MOB_SEG_CHAVE);
  } catch (e) {}
  if (salvo && MOB_SEG_CONTROLE.indexOf(salvo) > -1) mobSegControle(salvo);
}

document.addEventListener('DOMContentLoaded', function () {
  const barra = document.getElementById('mobTabbar');
  if (barra) barra.addEventListener('click', _mobTocarAbaAtiva, true);
  _mobIconesBarra();
  _mobCorBarraStatus();
  _mobRestaurarSegControle();
  new MutationObserver(_mobCorBarraStatus).observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });
});

// ------------------------------------------------------------
// Simulador: resultado sempre à vista
// ------------------------------------------------------------
// Os parâmetros ficam no alto e o resultado lá embaixo: quem ajusta o
// aporte não vê o efeito sem rolar. A faixa fixa repete a renda passiva
// (lida do próprio herói, que o simulador já atualiza) e some quando o
// herói está na tela — não há duas respostas visíveis ao mesmo tempo.
function _mobSimAtualizar() {
  const val = document.getElementById('heroRendaMensal');
  const alvo = document.getElementById('mobSimFixoVal');
  const rot = document.getElementById('mobSimFixoRot');
  if (val && alvo) alvo.textContent = (val.textContent || '').trim();
  const tempo = document.getElementById('simTempo');
  const tipo = document.getElementById('simTipoTempo');
  if (rot && tempo) {
    const n = (tempo.value || '').trim();
    const un = tipo && tipo.value === 'mes' ? 'meses' : 'anos';
    rot.textContent = n ? 'Renda passiva em ' + n + ' ' + un : 'Renda passiva estimada';
  }
  // No modo "Planejar minha meta" o herói é outro: a faixa não se aplica.
  const meta = document.getElementById('simModoMeta');
  document.body.classList.toggle('mob-sim-meta', !!(meta && meta.style.display !== 'none'));
  // Cada cálculo também acerta os controles deslizantes e o resumo do INSS
  // (o select do vínculo só é preenchido depois da carga).
  if (typeof mobSimRanges === 'function') mobSimRanges();
  if (typeof _mobSimInssResumo === 'function') _mobSimInssResumo();
}

function mobSimIrResultado() {
  const hero = document.getElementById('simHero');
  if (hero) hero.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function _mobLigarSimulador() {
  const hero = document.getElementById('simHero');
  const faixa = document.getElementById('mobSimFixo');
  const val = document.getElementById('heroRendaMensal');
  if (!hero || !faixa || !val) return;
  // O simulador reescreve o herói inteiro a cada cálculo (o <span> do valor
  // é recriado), então a observação é no bloco, não no número.
  new MutationObserver(_mobSimAtualizar).observe(hero, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  const meta = document.getElementById('simModoMeta');
  if (meta) new MutationObserver(_mobSimAtualizar).observe(meta, { attributes: true });
  ['simTempo', 'simTipoTempo'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', _mobSimAtualizar);
    if (el) el.addEventListener('change', _mobSimAtualizar);
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      (ents) => {
        ents.forEach((en) => faixa.classList.toggle('oculto', en.isIntersecting));
      },
      { threshold: 0.15 }
    ).observe(hero);
  }
  _mobSimAtualizar();
}

document.addEventListener('DOMContentLoaded', _mobLigarSimulador);

// ------------------------------------------------------------
// Simulador: ajustar com o dedo
// ------------------------------------------------------------
// Ao lado de cada número importante há um controle deslizante (só no
// celular). Ele escreve no campo de sempre e recalcula pelo mesmo caminho;
// digitar no campo move o controle. Os limites da taxa e do prazo seguem a
// unidade escolhida (% ao mês ou ao ano, anos ou meses).
var MOB_SIM_LIMITES = {
  simCapital: [0, 200000, 1000],
  simAporte: [0, 10000, 50],
  metaValor: [10000, 5000000, 10000],
  metaCapital: [0, 200000, 1000],
  simTaxa: { un: 'simTipoTaxa', mes: [0.1, 2, 0.05], ano: [1, 25, 0.5] },
  metaTaxa: { un: 'metaTipoTaxa', mes: [0.1, 2, 0.05], ano: [1, 25, 0.5] },
  simTempo: { un: 'simTipoTempo', ano: [1, 50, 1], mes: [1, 600, 1] },
  metaPrazo: { un: 'metaTipoPrazo', ano: [1, 50, 1], mes: [1, 600, 1] },
};

function _mobSimLimites(id) {
  const lim = MOB_SIM_LIMITES[id];
  if (!lim || Array.isArray(lim)) return lim;
  const un = document.getElementById(lim.un);
  return lim[un && un.value === 'ano' ? 'ano' : 'mes'] || lim.ano;
}

function _mobSimValorDoCampo(campo) {
  return campo.dataset.brl === '1' ? parseBRL(campo.value) : Number(campo.value) || 0;
}

function _mobSimRecalcular(id) {
  if (id.indexOf('meta') === 0) {
    if (typeof calcularMeta === 'function') calcularMeta();
  } else if (typeof calcularSimulador === 'function') calcularSimulador();
}

/** Copia o valor de cada campo para o seu controle (e os limites da unidade). */
function mobSimRanges() {
  document.querySelectorAll('#simulador .mob-sim-range').forEach((r) => {
    const campo = document.getElementById(r.dataset.mobRangeDe);
    const lim = _mobSimLimites(r.dataset.mobRangeDe);
    if (!campo || !lim) return;
    r.min = String(lim[0]);
    r.max = String(lim[1]);
    r.step = String(lim[2]);
    r.value = String(Math.max(lim[0], Math.min(lim[1], _mobSimValorDoCampo(campo))));
  });
  document.querySelectorAll('#simulador .mob-sim-prazos').forEach((box) => {
    const campo = document.getElementById(box.dataset.mobPrazoDe);
    const un = document.getElementById(MOB_SIM_LIMITES[box.dataset.mobPrazoDe].un);
    const anos = un && un.value === 'ano' ? Number(campo && campo.value) : NaN;
    box.querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-pressed', Number(b.dataset.anos) === anos ? 'true' : 'false');
    });
  });
}

function _mobSimDoControle(r) {
  const id = r.dataset.mobRangeDe;
  const campo = document.getElementById(id);
  if (!campo) return;
  const v = Number(r.value);
  if (campo.dataset.brl === '1') setValorBRLInput(campo, v);
  else campo.value = String(Math.round(v * 100) / 100);
  _mobSimRecalcular(id);
  mobSimRanges();
}

function _mobSimPrazo(botao) {
  const box = botao.closest('.mob-sim-prazos');
  const id = box && box.dataset.mobPrazoDe;
  const campo = id && document.getElementById(id);
  if (!campo) return;
  const un = document.getElementById(MOB_SIM_LIMITES[id].un);
  if (un) un.value = 'ano';
  campo.value = botao.dataset.anos;
  campo.dispatchEvent(new Event('input'));
  _mobSimRecalcular(id);
  mobSimRanges();
}

/** O bloco do INSS recolhido, com o resumo do que está valendo. */
function mobSimInss() {
  const b = document.getElementById('mobSimInss');
  if (!b) return;
  b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
}

function _mobSimInssResumo() {
  const alvo = document.getElementById('mobSimInssResumo');
  const vinc = document.getElementById('simVinculo');
  const renda = document.getElementById('simRenda');
  if (!alvo) return;
  const opt = vinc && vinc.options[vinc.selectedIndex];
  const nome = opt ? opt.textContent.split(/\s+[—(]/)[0].trim() : '';
  const r = renda ? parseBRL(renda.value) : 0;
  alvo.textContent =
    (nome ? nome + ' · ' : '') +
    'renda de ' +
    (typeof formatarMoeda === 'function' ? formatarMoeda(r) : r);
}

document.addEventListener('input', function (e) {
  const t = e.target;
  if (!t || !t.closest || !t.closest('#simulador')) return;
  if (t.classList && t.classList.contains('mob-sim-range')) return _mobSimDoControle(t);
  if (MOB_SIM_LIMITES[t.id]) mobSimRanges();
  if (t.id === 'simRenda') _mobSimInssResumo();
});
document.addEventListener('change', function (e) {
  const t = e.target;
  if (!t || !t.closest || !t.closest('#simulador')) return;
  if (/TipoTaxa$|TipoTempo$|TipoPrazo$/.test(t.id)) mobSimRanges();
  if (t.id === 'simVinculo') _mobSimInssResumo();
});
document.addEventListener('click', function (e) {
  const b = e.target.closest && e.target.closest('#simulador .mob-sim-prazos button');
  if (b) _mobSimPrazo(b);
});

// ------------------------------------------------------------
// Início no celular: resposta primeiro, detalhe depois
// ------------------------------------------------------------
// O Resumo era o desktop em fila: dois cartões-herói, cinco indicadores,
// termômetro, composição — e a pergunta de quem abre o app ("quanto ainda
// posso gastar?") ficava diluída. No celular o topo vira um cartão só, com
// a sobra (o que entrou menos o que saiu) e três anéis (gastos, investido,
// sonhos). Logo abaixo, os atalhos do dia a dia. Os blocos
// originais continuam na tela, reordenados pelo CSS; o que este código
// desenha é resumo e atalho, e todo botão chama a função que o desktop usa.
//
// Os números chegam prontos de atualizarTelaControle: nada é recalculado.

var _mobDreUltimo = null;
var _mobAnelRealce = null;

var MOB_ANEIS = [
  { k: 'gastos', nome: 'Gastos', cor: 'var(--cor-primaria)', r: 56 },
  { k: 'investido', nome: 'Investido', cor: 'var(--cor-info)', r: 41 },
  { k: 'sonhos', nome: 'Sonhos', cor: 'var(--cor-patrimonio)', r: 26 },
];

function _mobEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function _mobPct(v) {
  return (Math.round(v * 10) / 10).toString().replace('.', ',') + '%';
}

function _mobSaudacao() {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

/**
 * Os três anéis. Cada um enche até a sua regra: gastos até o teto de 60% da
 * receita (a regra do termômetro), investido até os 30% do Relatório mensal
 * e sonhos até o total das metas. Passar da regra fecha o anel; a cor é que
 * diz se passar é bom (investido) ou ruim (gastos).
 */
function _mobAneis(d) {
  const r = d.resumo || {};
  const receita = Number(r.receita) || 0;
  const gastos = (Number(r.despFixa) || 0) + (Number(r.despVar) || 0) + (Number(r.cartao) || 0);
  const investido = (Number(r.invFixo) || 0) + (Number(r.invVar) || 0);
  const pGastos = receita > 0 ? (gastos / receita) * 100 : 0;
  const pInv = receita > 0 ? (investido / receita) * 100 : 0;
  // Sonhos na mesma régua das outras duas linhas: o que foi para os sonhos
  // NESTE mês, sobre o que entrou. Antes era o progresso de todas as metas
  // desde sempre (guardado ÷ alvo) — ao lado de Gastos e Investido, que são do
  // mês, o 6,4% de cima brigava com o "36% da receita" do card de baixo.
  // O anel enche até o plano mensal somado dos sonhos ainda em curso.
  const metas = Array.isArray(d.sonhos) ? d.sonhos.filter((s) => s && !s.arquivado) : [];
  const sonhoMes = Number(r.sonho) || 0;
  const pSonhos = receita > 0 ? (sonhoMes / receita) * 100 : 0;
  const plano = metas
    .filter((s) => (Number(s.valorAtual) || 0) < (Number(s.valorTotal) || 0))
    .reduce((a, s) => a + (Number(s.aporteMensalPlano) || 0), 0);
  return {
    gastos: {
      frac: receita > 0 ? pGastos / 60 : 0,
      val: receita > 0 ? _mobPct(pGastos) : '—',
      sub:
        receita > 0
          ? pGastos <= 60
            ? 'dentro dos 60% do que entrou'
            : 'passou dos 60% do que entrou'
          : 'sem receita no mês',
      alerta: pGastos > 60,
    },
    investido: {
      frac: receita > 0 ? pInv / 30 : 0,
      val: receita > 0 ? _mobPct(pInv) : '—',
      sub: pInv >= 30 ? 'meta de 30% batida' : 'meta: 30% do que entrou',
    },
    sonhos: {
      frac: plano > 0 ? sonhoMes / plano : sonhoMes > 0 ? 1 : 0,
      val: receita > 0 && (metas.length || sonhoMes > 0) ? _mobPct(pSonhos) : '—',
      sub: !metas.length
        ? 'nenhum sonho cadastrado'
        : plano > 0
          ? sonhoMes >= plano
            ? 'plano do mês cumprido'
            : Math.round((sonhoMes / plano) * 100) + '% do plano do mês'
          : 'do que entrou',
    },
  };
}

function _mobSvgAneis(a) {
  const circ = MOB_ANEIS.map((x) => {
    const c = 2 * Math.PI * x.r;
    const f = Math.max(0, Math.min(1, a[x.k].frac || 0));
    const cor = x.k === 'gastos' && a.gastos.alerta ? 'var(--cor-erro)' : x.cor;
    const apagado =
      (f <= 0 ? ' vazio' : '') + (_mobAnelRealce && _mobAnelRealce !== x.k ? ' apagado' : '');
    return (
      '<circle class="mi-trilho" cx="66" cy="66" r="' +
      x.r +
      '"></circle>' +
      '<circle class="mi-arco' +
      apagado +
      '" data-anel="' +
      x.k +
      '" cx="66" cy="66" r="' +
      x.r +
      '" stroke="' +
      cor +
      '" stroke-dasharray="' +
      (c * f).toFixed(1) +
      ' ' +
      c.toFixed(1) +
      '"></circle>'
    );
  }).join('');
  return '<svg class="mi-aneis" viewBox="0 0 132 132" aria-hidden="true">' + circ + '</svg>';
}

/** Realça um anel e apaga os outros; tocar de novo desfaz. Só visual. */
function mobAnelRealcar(k) {
  _mobAnelRealce = _mobAnelRealce === k ? null : k;
  document.querySelectorAll('#mobInicio .mi-arco').forEach((c) => {
    c.classList.toggle('apagado', !!_mobAnelRealce && c.dataset.anel !== _mobAnelRealce);
  });
  document.querySelectorAll('#mobInicio .mi-leg').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.anel === _mobAnelRealce ? 'true' : 'false');
  });
}

/** Atalhos do Início: cada um abre o mesmo formulário que o desktop. */
function mobAcaoRapida(tipo) {
  if (tipo === 'aporte') {
    if (typeof cadastrarEm === 'function') cadastrarEm('investimento');
    return;
  }
  if (tipo === 'transferir') {
    if (typeof abrirTransferenciaModal === 'function') abrirTransferenciaModal();
    return;
  }
  if (tipo === 'pagar') {
    mobIrVencimentos();
    return;
  }
  if (typeof abrirPainelLancamento === 'function') abrirPainelLancamento();
  const chip = { despesa: 'saida', receita: 'entrada', cartao: 'cartao' }[tipo];
  if (chip && typeof selecionarChipTipo === 'function') selecionarChipTipo(chip);
}

/** "Pagar": abre os vencimentos do mês e leva até eles. */
function mobIrVencimentos() {
  const alvo = document.getElementById('mobProximos');
  if (!alvo || !alvo.innerHTML.trim()) {
    if (typeof mostrarToast === 'function') mostrarToast('Nada a pagar neste mês.', 'info');
    return;
  }
  mobRevelar(alvo);
}

/**
 * Mostra um elemento do Controle que pode estar noutra aba do celular. Os
 * avisos de "O que notamos" mandam para o extrato ou para os vencimentos;
 * no celular eles moram em abas diferentes, e rolar até um bloco escondido
 * não leva a lugar nenhum.
 */
function mobRevelar(el) {
  if (!el || !mobEhCelular()) return;
  // No celular os vencimentos moram na linha do mês.
  if (el.id === 'painelVencimentos') el = document.getElementById('mobComposicao') || el;
  const bloco = el.closest('#controle [data-mob-aba]');
  if (bloco) {
    const sec = document.getElementById('controle');
    if (sec && sec.dataset.mobAbaAtiva !== bloco.dataset.mobAba)
      mobSegControle(bloco.dataset.mobAba);
  }
  if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center' });
}

/** Cartão "Próximos meses": o resultado acumulado daqui em diante. */
function _mobCartaoProjecao() {
  const d = _mobDreUltimo;
  if (!d || !Array.isArray(d.meses) || !d.meses.length) return '';
  const ini = Math.max(0, d.indiceAtual || 0);
  const vals = d.meses.slice(ini, ini + 12).map((m) => m.saldoAcumulado || 0);
  const rots = d.rotulos.slice(ini, ini + 12);
  if (!vals.length) return '';
  const iNeg = vals.findIndex((v) => v < 0);
  const fim = rots[rots.length - 1];
  const aviso =
    iNeg > -1
      ? '<span class="mi-proj-aviso neg"><i class="ph-fill ph-warning-circle"></i><span>Em <b>' +
        _mobEsc(rots[iNeg]) +
        '</b> o caixa fica negativo: <b class="valor-mascarado">' +
        _mobEsc(_mobDreFmt(vals[iNeg])) +
        '</b>.</span></span>'
      : '<span class="mi-proj-aviso"><i class="ph-fill ph-check-circle"></i><span>Sem mês negativo até ' +
        _mobEsc(fim) +
        '. O menor resultado é <b class="valor-mascarado">' +
        _mobEsc(_mobDreFmt(Math.min(...vals))) +
        '</b>.</span></span>';
  const maxAbs = Math.max(1, ...vals.map((v) => Math.abs(v)));
  const barras = vals
    .map((v, i) => {
      const h = Math.max(6, Math.round((Math.abs(v) / maxAbs) * 100));
      return (
        '<span class="mi-proj-col"><span class="mi-proj-area"><span class="mi-proj-barra ' +
        _mobDreClasse(v, d) +
        (i === 0 ? ' atual' : '') +
        '" style="height:' +
        h +
        '%"></span></span><span class="mi-proj-rot">' +
        _mobEsc(
          String(rots[i] || '')
            .charAt(0)
            .toUpperCase()
        ) +
        '</span></span>'
      );
    })
    .join('');
  return (
    '<button type="button" class="mi-card mi-proj" onclick="mobSegControle(\'projecao\')">' +
    '<span class="mi-tit-linha"><span class="mi-h2">Próximos meses</span><span class="mi-link">Projeção <i class="ph ph-caret-right"></i></span></span>' +
    aviso +
    '<span class="mi-proj-barras" aria-hidden="true">' +
    barras +
    '</span></button>'
  );
}

/**
 * Desenha o topo e o fim do Início no celular. `d` vem de
 * atualizarTelaControle com os totais do mês já calculados.
 */
/**
 * "Para onde foi" dentro do cartão do topo (canvas): a barra do mês e uma
 * linha por destino com valor e fatia do que entrou. Os números são os do
 * resumo que o Controle já calculou (d.resumo = calcularResumoMes).
 */
// Visão do cartão da sobra, por aparelho (não é dado financeiro, não sincroniza).
var _mobHeroVisao = (function () {
  try {
    return localStorage.getItem('ui_heroVisao') === 'fv' ? 'fv' : 'tipo';
  } catch (_e) {
    return 'tipo';
  }
})();

/** Troca a visão sem redesenhar: as duas listas já estão no cartão. */
function mobHeroVisao(v) {
  _mobHeroVisao = v === 'fv' ? 'fv' : 'tipo';
  try {
    localStorage.setItem('ui_heroVisao', _mobHeroVisao);
  } catch (_e) {}
  const el = document.querySelector('.mi-visoes');
  if (el) el.dataset.visao = _mobHeroVisao;
  document.querySelectorAll('.mi-visao-seg button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.v === _mobHeroVisao));
  });
}

/** Números das duas visões do cartão da sobra (pura). */
function mobVisoesDaSobra(r) {
  const n = (v) => Number(v) || 0;
  const entrou = n(r.receita) + n(r.resgate);
  const cartao = n(r.cartao);
  const invest = n(r.invFixo) + n(r.invVar);
  const sonho = n(r.sonho);
  const despesas = n(r.despFixa) + n(r.despVar);
  const sobra = entrou - (despesas + cartao + invest + sonho);
  // [rótulo, valor, cor, filtro do extrato, sempre visível]
  const tipo = [
    ['Despesas', despesas, '#e11d48', 'despesa', true],
    ['Cartão', cartao, '#f59e0b', 'cartao', true],
    ['Investimentos', invest, '#2563eb', 'investimento', true],
    ['Sonhos', sonho, '#7c3aed', 'sonho', true],
  ];
  // Fixas × variáveis: o cartão, o investimento e o sonho só entram quando
  // têm valor — sem eles a conta "entrou − saiu = sobra" não fecharia.
  const fv = [
    ['Contas fixas', n(r.despFixa), '#f97316', 'despesa', true],
    ['Gastos variáveis', n(r.despVar), '#e11d48', 'despesa', true],
    ['Cartão', cartao, '#f59e0b', 'cartao', false],
    ['Investimentos', invest, '#2563eb', 'investimento', false],
    ['Sonhos', sonho, '#7c3aed', 'sonho', false],
  ];
  return { entrou, sobra, tipo, fv };
}

function _mobDestinoNoCartao(d) {
  // O cartão do topo responde "estou bem?" sozinho, em duas leituras à
  // escolha (ideia C, nov/2026): POR TIPO (receitas, despesas, cartão,
  // investimentos, sonhos) ou FIXAS × VARIÁVEIS. As duas no estilo da lista
  // compacta — bolinha, valor, % da receita — e fechando na sobra. A barra
  // muda junto, porque ela é a legenda da lista.
  // Tocar numa linha abre o extrato no tipo — a mesma ação (ctlIrParaTipo)
  // de "O mês por tipo" do computador; o teste de paridade exige as duas.
  const r = d && d.resumo;
  if (!r) return '';
  const v = mobVisoesDaSobra(r);
  if (v.entrou <= 0.005 && !v.tipo.some((p) => p[1] > 0.005)) return '';
  const fmt = (x) => _mobEsc(_mobDreFmt(x));
  const pct = (x) => (v.entrou > 0 ? Math.round((Math.abs(x) / v.entrou) * 100) + '%' : '');
  const base = Math.max(v.entrou, v.entrou - v.sobra) || 1;
  const barra = (partes) =>
    '<div class="mc-barra mi-destino-barra" aria-hidden="true">' +
    partes
      .concat(v.sobra > 0.005 ? [['Sobra', v.sobra, '#10b981']] : [])
      .filter((p) => p[1] > 0.005)
      .map(
        (p) =>
          '<span title="' +
          p[0] +
          '" style="background:' +
          p[2] +
          ';width:' +
          ((p[1] / base) * 100).toFixed(2) +
          '%"></span>'
      )
      .join('') +
    '</div>';
  const linha = (p) =>
    p[1] > 0.005 || p[4]
      ? '<button type="button" class="mi-dl' +
        (p[1] > 0.005 ? '' : ' zero') +
        '" onclick="ctlIrParaTipo(\'' +
        p[3] +
        '\')"><span><i style="background:' +
        p[2] +
        '"></i>' +
        p[0] +
        '</span><b class="valor-mascarado">' +
        (p[1] > 0.005 ? '−' + fmt(p[1]) : fmt(0)) +
        '</b><small>' +
        (p[1] > 0.005 ? pct(p[1]) : '—') +
        '</small></button>'
      : '';
  const entrou = (rot) =>
    '<button type="button" class="mi-dl ent" onclick="ctlIrParaTipo(\'receita\')"><span><i style="background:#10b981"></i>' +
    rot +
    '</span><b class="valor-mascarado">+' +
    fmt(v.entrou) +
    '</b><small></small></button>';
  const tot =
    '<div class="mi-dl tot' +
    (v.sobra < 0 ? ' neg' : '') +
    '"><span>' +
    (v.sobra < 0 ? 'Faltou no mês' : 'Sobra do mês') +
    '</span><b class="valor-mascarado">' +
    fmt(v.sobra) +
    '</b><small>' +
    pct(v.sobra) +
    '</small></div>';
  const seg = (val, rot) =>
    '<button type="button" data-v="' +
    val +
    '" aria-pressed="' +
    (_mobHeroVisao === val) +
    '" onclick="mobHeroVisao(\'' +
    val +
    '\')">' +
    rot +
    '</button>';
  return (
    '<div class="mi-visao-seg" role="group" aria-label="Como ver o mês">' +
    seg('tipo', 'Por tipo') +
    seg('fv', 'Fixas × variáveis') +
    '</div><div class="mi-visoes" data-visao="' +
    _mobHeroVisao +
    '"><div class="mi-visao" data-v="tipo">' +
    barra(v.tipo) +
    '<div class="mi-dlista">' +
    entrou('Receitas') +
    v.tipo.map(linha).join('') +
    tot +
    '</div></div><div class="mi-visao" data-v="fv">' +
    barra(v.fv) +
    '<div class="mi-dlista">' +
    entrou('Entrou') +
    v.fv.map(linha).join('') +
    tot +
    '</div></div></div>'
  );
}

/** Pé do cartão do topo: a situação do plano, em uma linha que leva à lista. */
function _mobPlanoNoCartao(d) {
  if (typeof planoDoMes !== 'function') return '';
  const p = planoDoMes(d.mes, d.ano);
  if (!p.cats.length) return '';
  const passou = p.gastoNoPlano - p.planejado;
  let cls = 'ok';
  let tit = '';
  let sub = '';
  if (p.passou) {
    cls = 'passou';
    tit =
      '<i class="ph-bold ph-x"></i> ' +
      p.passou +
      (p.passou === 1 ? ' categoria passou do limite' : ' categorias passaram do limite');
    sub = (passou > 0.005 ? _mobDreFmt(passou) + ' acima do plano · ' : '') + 'ver quais';
  } else if (p.atencao) {
    cls = 'perto';
    tit =
      '<i class="ph-bold ph-warning"></i> ' +
      p.atencao +
      (p.atencao === 1 ? ' categoria em atenção' : ' categorias em atenção');
    sub = 'restam ' + _mobDreFmt(-passou) + ' do plano · ver quais';
  } else {
    tit = '<i class="ph-bold ph-check"></i> Plano em dia';
    sub = 'restam ' + _mobDreFmt(-passou) + ' do plano';
  }
  return (
    '<button type="button" class="mi-plano-pe ' +
    cls +
    '" onclick="planoIrParaCategorias()"><span>' +
    tit +
    '<small>' +
    _mobEsc(sub) +
    '</small></span><i class="ph ph-caret-right"></i></button>'
  );
}

/** Por categoria: a mesma linha do web (htmlListaCategorias), em valores redondos. */
/** Assinaturas e contas fixas (o mesmo cartão do web, insightsUiAssinaturasHtml). */
function _mobAssinaturas(d) {
  if (typeof insightsUiAssinaturasHtml !== 'function') return '';
  var html = insightsUiAssinaturasHtml({ ref: { ano: d.ano, mes: d.mes } });
  return html ? '<div class="mi-card mi-assin">' + html + '</div>' : '';
}

function _mobCategorias(d) {
  if (typeof htmlListaCategorias !== 'function') return _mobComposicao(d.composicao);
  const g =
    typeof calcularDespesasPorCategoria === 'function'
      ? calcularDespesasPorCategoria(d.mes, d.ano)
      : {};
  const total = Object.keys(g).reduce((a, k) => a + (Number(g[k]) || 0), 0);
  if (total <= 0.005 && !(typeof planoDoMes === 'function' && planoDoMes(d.mes, d.ano).cats.length))
    return '';
  return (
    '<section class="mi-card mc" id="mobCategorias"><div class="mi-tit-linha"><h2 class="mi-h2">Por categoria</h2><span class="mc-total">gasto <b class="valor-mascarado">' +
    _mobEsc(_mobDreFmt(total)) +
    '</b></span></div>' +
    htmlListaCategorias(d.mes, d.ano, {
      curto: true,
      todas: _mobCompTodas,
      alternar: 'mobCompAlternarTodas()',
    }) +
    '</section>'
  );
}

/** "O que notamos" em cartão: o primeiro aviso, com o valor e o normal. */
function _mobNotamosCartao() {
  const lista = _mobInsights();
  if (!lista.length || typeof insightsUiApresentar !== 'function') return '';
  const ap = insightsUiApresentar(lista[0]) || {};
  return (
    '<section class="mi-card mi-notamos"><span class="mi-notamos-rot">O que notamos' +
    (lista.length > 1 ? ' · 1 de ' + lista.length : '') +
    '</span><b>' +
    _mobEsc(ap.titulo || '') +
    '</b>' +
    (ap.frase ? '<p>' + ap.frase + '</p>' : '') +
    '<button type="button" class="mi-link" onclick="mobStoryAbrir(0)">Ver detalhes <i class="ph ph-caret-right"></i></button></section>'
  );
}

function mobRenderInicio(d) {
  const topo = document.getElementById('mobInicio');
  const fim = document.getElementById('mobInicioFim');
  const sec = document.getElementById('controle');
  if (!topo || !fim || !sec || !d) return;

  const hoje = new Date();
  const noMes = d.mes === hoje.getMonth() && d.ano === hoje.getFullYear();
  sec.classList.toggle('mob-fora-do-mes', !noMes);
  const saud = document.getElementById('mobSaudacao');
  if (saud) saud.textContent = _mobSaudacao();

  // O número é a sobra: o que entrou menos o que saiu, mais o que sobrou dos
  // meses anteriores (obterSaldoCarregadoParaMes, que soma em cadeia desde o
  // primeiro lançamento). Ele se chamava "Livre para gastar" e vinha com
  // "≈ R$ X por dia até o fim do mês" — mas a sobra acumulada carrega todo
  // mês em que alguma despesa não foi lançada, e com o tempo vira quase tudo o
  // que entrou. Ler isso como orçamento diário levava a gastar dinheiro que
  // não existe (feedback de 23/10/2026). Agora o rótulo diz o que o
  // número é, e a linha de baixo diz de onde ele vem.
  //
  // Desde a reorganização de nov/2026 o número grande é a sobra DO MÊS, a
  // mesma do web: a acumulada só cresce e escondia um mês ruim atrás de meses
  // bons. Ela continua em "Para onde foi", na linha de baixo
  // (_mobLinhaCarregado).
  const livre = (Number(d.saldoLivre) || 0) - (Number(d.carregado) || 0);

  // Dez/2026: o Início é a linha do mês (appliquei-inicio-linha.js) — o
  // cartão da sobra com o "Posso gastar?" no topo, e embaixo os dias, do
  // que já passou ao fim do mês, com as contas, as faturas e os avisos.
  const comp = document.getElementById('mobComposicao');
  if (typeof linRenderInicio === 'function' && comp)
    linRenderInicio(Object.assign({}, d, { sobra: livre }), topo, comp);

  // "Para onde foi o dinheiro" (página do Início): de onde veio e para onde
  // foi a sobra, o plano, as categorias e as assinaturas — o que antes
  // dividia o Resumo com os vencimentos.
  const conta =
    d.saldoConta == null
      ? ''
      : '<button type="button" class="mi-conta" onclick="ppNavegarPara(\'meu_patrimonio\')">' +
        '<i class="ph ph-bank"></i><span>Saldo em conta <b class="valor-mascarado' +
        (d.saldoConta < 0 ? ' neg' : '') +
        '">' +
        _mobEsc(_mobDreFmt(d.saldoConta)) +
        '</b></span><span class="mi-link">Por banco <i class="ph ph-caret-right"></i></span></button>';
  const prox = document.getElementById('mobProximos');
  // Dez/2026: "Para onde foi" é a página de appliquei-inicio-paginas.js (de
  // cada R$ 100, o dia a dia contra o normal, os limites, o que se repete).
  if (prox && typeof pgFoiHtml === 'function') prox.innerHTML = pgFoiHtml(d);
  else if (prox)
    prox.innerHTML =
      '<section class="mi-card mi-hero mi-gastos">' +
      _mobDestinoNoCartao(d) +
      _mobLinhaCarregado(d) +
      conta +
      _mobPlanoNoCartao(d) +
      '</section>' +
      _mobCategorias(d) +
      (typeof planoDoMes === 'function' && typeof htmlPlanoDoMes === 'function'
        ? '<div class="mi-card mi-plano">' +
          htmlPlanoDoMes(planoDoMes(d.mes, d.ano), { curto: true }) +
          '</div>'
        : '') +
      _mobAssinaturas(d);

  // As movimentações recentes moram em "Já passou" (a linha) e em
  // Lançamentos: aqui não se repetem.
  fim.innerHTML = '';
}

// ------------------------------------------------------------
// "O que notamos" em histórias
// ------------------------------------------------------------
// No desktop os avisos são uma grade de cartões. No celular eles viram uma
// fileira de círculos no topo — o formato que todo mundo já sabe usar — e
// cada um abre em tela cheia com o MESMO cartão do desktop (insightsUiCard),
// com os mesmos botões. A grade some só quando há histórias para mostrar.

var _mobStoryAtual = -1;

function _mobInsights() {
  return typeof insightsUiUltimo !== 'undefined' &&
    insightsUiUltimo &&
    Array.isArray(insightsUiUltimo.insights)
    ? insightsUiUltimo.insights
    : [];
}

/** "O que notamos" mora em "Precisa de você" no celular (nov/2026). Chamada
 *  pelos dois lados, porque a ordem do render varia: mobRenderStories (fim de
 *  insightsUiRenderizar) e mobRenderInicio (que recria a seção depois). */
function _mobPreencherPrecisaNotamos() {
  const slot = document.getElementById('mobPrecisaNotamos');
  if (slot) {
    // Sem aviso na lista, ainda pode haver o "não consigo prever o seu
    // caixa" (insightsUiSemProjecao) — ele pede um cadastro, então é tarefa.
    const painel = document.getElementById('painelInsights');
    const semProjecao = painel
      ? Array.from(painel.querySelectorAll('.ins-vazio')).find((el) =>
          el.querySelector('.ph-warning-circle')
        )
      : null;
    slot.innerHTML =
      _mobNotamosCartao() ||
      (semProjecao
        ? '<div class="mi-card mi-notamos-aviso">' + semProjecao.outerHTML + '</div>'
        : '');
    const sec = document.getElementById('mobPrecisa');
    if (sec) sec.hidden = !slot.innerHTML && !sec.querySelector('.mp-card');
  }
}

/** Chamada no fim de insightsUiRenderizar: refaz a fileira de histórias. */
function mobRenderStories() {
  _mobPreencherPrecisaNotamos();
  // Os avisos são placas na linha do mês: dispensar um repinta a linha.
  if (typeof linPintar === 'function') linPintar();
  const host = document.getElementById('painelInsights');
  if (!host) return;
  const lista = _mobInsights();
  const velha = host.querySelector('.mob-stories');
  if (velha) velha.remove();
  host.classList.toggle('mob-com-stories', lista.length > 0);
  if (!lista.length) {
    mobStoryFechar();
    return;
  }
  const itens = lista
    .map((ins, i) => {
      const ap = typeof insightsUiApresentar === 'function' ? insightsUiApresentar(ins) : null;
      if (!ap) return '';
      const sev =
        (typeof INSIGHTS_UI_SEVERIDADE !== 'undefined' && INSIGHTS_UI_SEVERIDADE[ins.severidade]) ||
        {};
      return (
        '<button type="button" class="mob-story-bola ' +
        _mobEsc(sev.classe || '') +
        '" onclick="mobStoryAbrir(' +
        i +
        ')"><span class="mob-story-anel"><span class="mob-story-ic"><i class="' +
        _mobEsc(ap.icone) +
        '"></i></span></span><span class="mob-story-nome">' +
        _mobEsc(ap.titulo) +
        '</span></button>'
      );
    })
    .join('');
  const fila = document.createElement('div');
  fila.className = 'mob-stories';
  fila.setAttribute('role', 'list');
  fila.innerHTML = itens;
  const cab = host.querySelector('.ins-painel-head');
  if (cab && cab.parentNode) cab.parentNode.insertBefore(fila, cab.nextSibling);
  else host.prepend(fila);
  if (_mobStoryAtual > -1) mobStoryAbrir(Math.min(_mobStoryAtual, lista.length - 1));
}

function mobStoryAbrir(i) {
  const lista = _mobInsights();
  const tela = document.getElementById('mobStory');
  if (!tela || !lista.length || typeof insightsUiCard !== 'function') return;
  i = Math.max(0, Math.min(lista.length - 1, Number(i) || 0));
  _mobStoryAtual = i;
  const ins = lista[i];
  const serie =
    typeof insightsUiSerie === 'function' && typeof transacoes !== 'undefined'
      ? insightsUiSerie(ins, transacoes)
      : null;
  const barras = lista
    .map(
      (_, k) =>
        '<span class="mob-story-prog' + (k < i ? ' visto' : k === i ? ' atual' : '') + '"></span>'
    )
    .join('');
  tela.innerHTML =
    '<div class="mob-story-topo"><div class="mob-story-progs">' +
    barras +
    '</div><div class="mob-story-cab"><span>O que notamos · ' +
    (i + 1) +
    ' de ' +
    lista.length +
    '</span><button type="button" class="mob-story-fechar" aria-label="Fechar" onclick="mobStoryFechar()"><i class="ph ph-x"></i></button></div></div>' +
    '<div class="mob-story-corpo" onclick="mobStoryToqueVazio(event)">' +
    insightsUiCard(ins, serie) +
    '</div>' +
    '<button type="button" class="mob-story-zona ant" aria-label="Anterior" onclick="mobStoryPassar(-1)"' +
    (i === 0 ? ' disabled' : '') +
    '></button>' +
    '<button type="button" class="mob-story-zona prox" aria-label="Próximo" onclick="mobStoryPassar(1)"></button>';
  tela.hidden = false;
  document.body.classList.add('mob-story-aberta');
}

// O corpo cobre as zonas de toque (para poder rolar); um toque no espaço
// vazio em volta do aviso continua passando para o anterior/próximo.
function mobStoryToqueVazio(ev) {
  if (!ev || ev.target !== ev.currentTarget) return;
  const x = ev.clientX / (window.innerWidth || 1);
  if (x < 0.35) {
    if (_mobStoryAtual > 0) mobStoryPassar(-1);
  } else if (x > 0.65) mobStoryPassar(1);
}

function mobStoryPassar(delta) {
  const n = _mobInsights().length;
  const prox = _mobStoryAtual + delta;
  if (prox >= n || prox < 0) mobStoryFechar();
  else mobStoryAbrir(prox);
}

function mobStoryFechar() {
  const tela = document.getElementById('mobStory');
  _mobStoryAtual = -1;
  if (tela) {
    tela.hidden = true;
    tela.innerHTML = '';
  }
  document.body.classList.remove('mob-story-aberta');
}

// Agir num aviso leva a outro lugar do Controle (extrato, vencimentos): a
// história fecha para mostrar o destino. Dispensar refaz a fileira, e a
// história segue para o próximo aviso.
document.addEventListener('click', function (e) {
  const tela = document.getElementById('mobStory');
  if (!tela || tela.hidden || !tela.contains(e.target)) return;
  if (e.target.closest('.ins-btn--primario')) setTimeout(mobStoryFechar, 0);
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && document.body.classList.contains('mob-story-aberta')) mobStoryFechar();
});

// ------------------------------------------------------------
// Folha que sobe de baixo
// ------------------------------------------------------------
// As confirmações do Início (ajustar o saldo que veio do mês anterior,
// baixar uma conta) abrem aqui, na zona do polegar, em vez do prompt() do
// navegador ou de um campo espremido dentro do cartão.

function mobFolhaAbrir(html, rotulo) {
  const f = document.getElementById('mobFolha');
  if (!f) return;
  // A folha mora no Início, mas também abre no Patrimônio: dentro de uma aba
  // escondida ela não apareceria (display:none no pai). Vai para a aba visível.
  const aba = document.querySelector('.section.ativa');
  if (aba && !aba.contains(f)) aba.appendChild(f);
  // Blocos do patrimônio que estavam numa folha voltam ao lugar antes de a
  // folha ser trocada (senão sumiriam junto com ela).
  if (typeof _mobPatGuardarBlocos === 'function') _mobPatGuardarBlocos();
  if (typeof _mobCartGuardarBlocos === 'function') _mobCartGuardarBlocos();
  f.classList.remove('mpp-baixa');
  if (typeof _mobPat !== 'undefined') _mobPat.folha = null;
  if (typeof _mobCart !== 'undefined') _mobCart.folha = null;
  f.innerHTML =
    '<button type="button" class="mob-folha-fundo" aria-label="Fechar" onclick="mobFolhaFechar()"></button>' +
    '<div class="mob-folha-painel" role="dialog" aria-modal="true" aria-label="' +
    _mobEsc(rotulo || '') +
    '"><span class="mob-folha-alca" aria-hidden="true"></span>' +
    html +
    '</div>';
  f.hidden = false;
  document.body.classList.add('mob-folha-aberta');
  // O teclado só sobe quando a folha é para digitar (caixa de seleção e
  // campo marcado com data-sem-foco não chamam o teclado).
  const campo = f.querySelector('input:not([type="checkbox"]):not([data-sem-foco])');
  if (campo) setTimeout(() => campo.focus({ preventScroll: true }), 250);
}

function mobFolhaFechar() {
  const f = document.getElementById('mobFolha');
  if (typeof _mobPatGuardarBlocos === 'function') _mobPatGuardarBlocos();
  if (typeof _mobCartGuardarBlocos === 'function') _mobCartGuardarBlocos();
  if (typeof _mobPat !== 'undefined') _mobPat.folha = null;
  if (typeof _mobCart !== 'undefined') {
    _mobCart.folha = null;
    _mobCart.edu = false;
    _mobCart.escolha = null;
    _mobCart.outro = false;
  }
  if (f) {
    f.hidden = true;
    f.innerHTML = '';
    f.classList.remove('mpp-baixa');
  }
  document.body.classList.remove('mob-folha-aberta');
}

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && document.body.classList.contains('mob-folha-aberta')) mobFolhaFechar();
});

// ------------------------------------------------------------
// Saldo que veio do mês anterior
// ------------------------------------------------------------
var MOB_MESES_CURTOS = [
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

function _mobLinhaCarregado(d) {
  const v = Number(d.carregado) || 0;
  if (Math.abs(v) < 0.005 && !d.carregadoManual) return '';
  const ant = MOB_MESES_CURTOS[(d.mes + 11) % 12];
  return (
    '<button type="button" class="mi-carregado" onclick="editarSaldoMesAnterior(' +
    d.mes +
    ',' +
    d.ano +
    ')"><i class="ph ph-arrow-elbow-down-right"></i><span>' +
    (d.carregadoManual
      ? 'Com o saldo de ' + ant + ' ajustado, acumulada '
      : 'Acumulada com o que sobrou até ' + ant + ': ') +
    '<b class="valor-mascarado' +
    ((Number(d.saldoLivre) || 0) < 0 ? ' neg' : '') +
    '">' +
    _mobEsc(_mobDreFmt(Number(d.saldoLivre) || 0)) +
    '</b></span>' +
    (d.carregadoManual
      ? '<span class="mi-carregado-tag">Manual</span>'
      : '<span class="mi-link">Ajustar</span>') +
    '</button>'
  );
}

/** Chamada por editarSaldoMesAnterior no celular. */
function mobAbrirSaldoAnterior(mes, ano) {
  if (typeof obterMapaSaldoCarregado !== 'function') return;
  const reg = obterMapaSaldoCarregado()[chaveMes(mes, ano)];
  const manual = !!(reg && reg.manual);
  // O automático é o fechamento do mês anterior, a mesma conta que
  // obterSaldoCarregadoParaMes faz quando não há ajuste.
  const auto = resultadoAcumuladoAteMes(mes === 0 ? 11 : mes - 1, mes === 0 ? ano - 1 : ano);
  const atual = obterSaldoCarregadoParaMes(mes, ano);
  const ant = MOB_MESES_CURTOS[(mes + 11) % 12];
  const html =
    '<div class="mf-cab"><p class="mf-sobre">Saldo de ' +
    ant +
    '</p><h3 class="mf-tit">O que sobrou em ' +
    ant +
    ' entra em ' +
    MOB_MESES_CURTOS[mes] +
    '</h3><p class="mf-txt">É automático. Se o valor real foi outro, por um gasto que ficou sem lançar, informe aqui.</p></div>' +
    '<div class="mf-opcoes" id="mobSaldoOpcoes" data-modo="' +
    (manual ? 'manual' : 'auto') +
    '">' +
    '<button type="button" class="mf-opcao" data-op="auto" onclick="mobSaldoModo(\'auto\')"><span class="mf-radio"></span><span class="mf-opcao-txt"><b>Fechamento de ' +
    ant +
    '</b><small>calculado pelos lançamentos</small></span><span class="mf-opcao-val valor-mascarado">' +
    _mobEsc(_mobDreFmt(auto)) +
    '</span></button>' +
    '<button type="button" class="mf-opcao" data-op="manual" onclick="mobSaldoModo(\'manual\')"><span class="mf-radio"></span><span class="mf-opcao-txt"><b>Outro valor</b><small>o que de fato sobrou</small></span></button>' +
    '<label class="mf-campo" for="mobSaldoValor">Valor que sobrou em ' +
    ant +
    '<span class="mf-campo-caixa"><span>R$</span><input type="text" inputmode="decimal" data-brl="1" id="mobSaldoValor" value="' +
    _mobEsc(typeof formatarBRLInput === 'function' ? formatarBRLInput(atual) : String(atual)) +
    '" oninput="aplicarMascaraBRL(this)"></span></label></div>' +
    '<button type="button" class="mf-btn1" onclick="mobSaldoSalvar(' +
    mes +
    ',' +
    ano +
    ')">Salvar</button>';
  mobFolhaAbrir(html, 'Saldo de ' + ant);
}

function mobSaldoModo(modo) {
  const op = document.getElementById('mobSaldoOpcoes');
  if (op) op.dataset.modo = modo === 'manual' ? 'manual' : 'auto';
  if (modo === 'manual') {
    const c = document.getElementById('mobSaldoValor');
    if (c) c.focus();
  }
}

/** Grava pelo mesmo mapa e pelas mesmas funções do desktop. */
function mobSaldoSalvar(mes, ano) {
  const op = document.getElementById('mobSaldoOpcoes');
  if (!op) return;
  const reg = obterMapaSaldoCarregado()[chaveMes(mes, ano)];
  if (op.dataset.modo !== 'manual') {
    mobFolhaFechar();
    if (reg && reg.manual) resetarSaldoMesAnterior(mes, ano);
    return;
  }
  const campo = document.getElementById('mobSaldoValor');
  const v = parseBRL(campo ? campo.value : '');
  if (!Number.isFinite(v)) {
    if (typeof mostrarToast === 'function') mostrarToast('Valor inválido.', 'erro');
    return;
  }
  const mapa = obterMapaSaldoCarregado();
  mapa[chaveMes(mes, ano)] = { valor: v, manual: true };
  salvarMapaSaldoCarregado(mapa);
  try {
    if (window.AppliqueiCloudSync && typeof AppliqueiCloudSync.forceFlush === 'function')
      AppliqueiCloudSync.forceFlush();
  } catch (_) {}
  mobFolhaFechar();
  if (typeof mostrarToast === 'function')
    mostrarToast('Saldo do mês anterior ajustado manualmente.', 'sucesso');
  atualizarTelaControle();
}

// ------------------------------------------------------------
// Para onde foi
// ------------------------------------------------------------
// As mesmas barras do gráfico de composição do desktop, como lista do
// maior para o menor. Tocar numa linha abre o extrato já filtrado.
var _mobCompTodas = false;
var MOB_COMP_LIMITE = 5;

function _mobComposicao(c) {
  if (!c || !Array.isArray(c.itens) || !c.itens.length) return '';
  const despesa = c.modo === 'despesa';
  const base = c.itens
    .filter((x) => x.label === 'Receita' || x.label === 'Resgate')
    .reduce((a, x) => a + (Number(x.valor) || 0), 0);
  const linhas = c.itens
    .filter((x) => x.label !== 'Receita' && x.label !== 'Resgate')
    .filter((x) => !(despesa && x.label === 'Sobra'))
    .filter((x) => Math.abs(Number(x.valor) || 0) > 0.005);
  const total = despesa ? linhas.reduce((a, x) => a + x.valor, 0) : base;
  const maior = Math.max(1, ...linhas.map((x) => Math.abs(x.valor)));
  const nomes = {
    Fixa: 'Fixas',
    'Var.': 'Variáveis',
    'Aportes Mês': 'Investido',
    Sobra: 'Sobrou',
  };
  const barra = linhas
    .filter((x) => x.valor > 0)
    .map(
      (x) =>
        '<span style="background:' +
        x.cor +
        ';width:' +
        ((x.valor / (total || 1)) * 100).toFixed(2) +
        '%"></span>'
    )
    .join('');
  const vis = _mobCompTodas ? linhas : linhas.slice(0, MOB_COMP_LIMITE);
  const rows = vis
    .map((x) => {
      const nome = nomes[x.label] || x.label;
      const pct = total ? Math.round((x.valor / total) * 100) + '%' : '';
      const alvo = despesa
        ? x.slug && x.slug !== '__sem_categoria__'
          ? x.slug
          : null
        : x.tipo || null;
      // Categoria com limite: a barra enche até O LIMITE dela (não até a
      // maior categoria), na cor do estado, e a pílula à direita diz quanto do
      // limite foi usado com ✓ / ! / ✕. Antes a barra era relativa à maior
      // categoria: "passou R$ 369" aparecia com a barra pela metade.
      const lim =
        despesa && x.slug && typeof obterLimiteCategoria === 'function'
          ? obterLimiteCategoria(x.slug)
          : 0;
      const temMes = typeof visaoMes !== 'undefined' && typeof visaoAno !== 'undefined';
      const estado =
        lim > 0 && temMes && typeof estadoLimiteCategoria === 'function'
          ? estadoLimiteCategoria(x.slug, visaoMes, visaoAno, x.valor, lim)
          : lim > 0
            ? x.valor > lim
              ? 'passou'
              : 'ok'
            : null;
      const ritmo =
        lim > 0 && temMes && typeof ritmoLimiteCategoria === 'function'
          ? ritmoLimiteCategoria(x.slug, visaoMes, visaoAno)
          : null;
      let limTxt = '';
      if (estado === 'passou') {
        limTxt = 'Passou ' + _mobDreFmt(x.valor - lim) + ' · limite ' + _mobDreFmt(lim);
      } else if (estado === 'ritmo' && ritmo) {
        limTxt = _mobDreFmt(ritmo.acima) + ' acima do ritmo · restam ' + _mobDreFmt(lim - x.valor);
      } else if (estado) {
        limTxt = 'Restam ' + _mobDreFmt(lim - x.valor) + ' de ' + _mobDreFmt(lim);
        if (
          estado === 'ok' &&
          ritmo &&
          ritmo.estado === 'ok' &&
          (typeof ritmoTemFolgaUtil !== 'function' || ritmoTemFolgaUtil(ritmo))
        )
          limTxt +=
            ' · cabe ' +
            _mobDreFmt(ritmo.diasRestantes >= 7 ? ritmo.porSemana : ritmo.porDia) +
            (ritmo.diasRestantes >= 7 ? '/semana' : '/dia');
      } else if (despesa && x.slug && x.slug !== '__sem_categoria__') {
        limTxt = 'sem limite';
      }
      const corBarra = estado ? '' : 'background:' + x.cor + ';';
      const larg = estado
        ? Math.max(2, Math.min(1, x.valor / lim) * 100)
        : Math.max(2, (Math.abs(x.valor) / maior) * 100);
      const icone = { ok: 'ph-check', perto: 'ph-warning', ritmo: 'ph-warning', passou: 'ph-x' };
      const direita = estado
        ? '<span class="mc-pilula ' +
          estado +
          '"><i class="ph-bold ' +
          icone[estado] +
          '" aria-hidden="true"></i>' +
          Math.round((x.valor / lim) * 100) +
          '%</span>'
        : '<span class="mc-pct">' + pct + '</span>';
      const corpo =
        '<span class="mc-dot" style="background:' +
        x.cor +
        '"></span><span class="mc-meio"><span class="mc-lin"><span>' +
        _mobEsc(nome) +
        '</span><b class="valor-mascarado">' +
        _mobEsc(_mobDreFmt(x.valor)) +
        '</b></span><span class="mc-trilho' +
        (estado ? ' lim ' + estado : '') +
        '"><span style="' +
        corBarra +
        'width:' +
        larg.toFixed(1) +
        '%"></span></span>' +
        (limTxt
          ? '<small class="mc-lim' +
            (estado ? ' ' + estado : ' sem') +
            '">' +
            _mobEsc(limTxt) +
            '</small>'
          : '') +
        '</span>' +
        direita;
      const rowCls = 'mc-row' + (estado === 'passou' ? ' lim-passou' : '');
      return alvo
        ? '<button type="button" class="' +
            rowCls +
            '" onclick="mobVerNoExtrato(' +
            (despesa ? "'todos','" + _mobEsc(alvo) + "'" : "'" + alvo + "',''") +
            ')" aria-label="' +
            _mobEsc(nome) +
            ', ver no extrato">' +
            corpo +
            '<i class="ph ph-caret-right mc-seta"></i></button>'
        : '<div class="' + rowCls + '">' + corpo + '<span class="mc-seta"></span></div>';
    })
    .join('');
  const mais =
    linhas.length > MOB_COMP_LIMITE
      ? '<button type="button" class="mc-mais" onclick="mobCompAlternarTodas()">' +
        (_mobCompTodas ? 'Mostrar menos' : 'Ver todas (' + linhas.length + ')') +
        '</button>'
      : '';
  return (
    '<section class="mi-card mc">' +
    '<div class="mi-tit-linha"><h2 class="mi-h2">Para onde foi</h2><span class="mc-total">' +
    (despesa ? 'gasto ' : 'entrou ') +
    '<b class="valor-mascarado">' +
    _mobEsc(_mobDreFmt(total)) +
    '</b></span></div>' +
    '<div class="mc-barra" aria-hidden="true">' +
    barra +
    '</div><div class="mc-lista">' +
    rows +
    '</div>' +
    mais +
    '</section>'
  );
}

function mobCompAlternarTodas() {
  _mobCompTodas = !_mobCompTodas;
  if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
}

/** Abre o extrato filtrado pelo tipo e/ou pela categoria de despesa. */
function mobVerNoExtrato(tipo, slug) {
  const aba = Array.from(document.querySelectorAll('#controle .ext-tab')).find((b) =>
    (b.getAttribute('onclick') || '').includes("'" + (tipo || 'todos') + "'")
  );
  if (aba) aba.click();
  if (
    typeof filtrarExtratoPorCategoria === 'function' &&
    typeof extratoCategoriaAtiva !== 'undefined'
  ) {
    if ((slug || '') !== extratoCategoriaAtiva)
      filtrarExtratoPorCategoria(slug || extratoCategoriaAtiva);
  }
  mobSegControle('extrato');
}

// ------------------------------------------------------------
// Próximos dias
// ------------------------------------------------------------
// Os vencimentos do mês num carrossel, cada estado com a sua cara:
// atrasada, vence hoje, fatura do cartão (abre a fatura agrupada, a mesma
// janela do desktop) e as demais. "Baixar" abre uma folha com o valor
// editável; confirmar é o confirmarPagamento do desktop.

function _mobDiaVenc(data, hojeStr) {
  const [a, m, d] = data.split('-').map(Number);
  const dt = new Date(a, m - 1, d);
  if (data === hojeStr) return { rot: 'HOJE', estado: 'hoje' };
  if (data < hojeStr) {
    const [ha, hm, hd] = hojeStr.split('-').map(Number);
    const dias = Math.round((new Date(ha, hm - 1, hd) - dt) / 86400000);
    return { rot: 'ATRASOU ' + dias + (dias === 1 ? ' DIA' : ' DIAS'), estado: 'atraso' };
  }
  const sem = dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '').toUpperCase();
  return { rot: sem + ' ' + d, estado: 'normal' };
}

// "Precisa de você" mostra as duas primeiras contas; o resto abre e RECOLHE
// pelo mesmo botão. Antes ele só abria (e sumia), sem caminho de volta. A
// escolha vale enquanto o app está aberto: o Resumo é redesenhado a cada
// lançamento, e a lista não deve fechar sozinha no meio do uso.
var _mobPrecisaAberta = false;

function _mobPrecisaRotulo(aberta, n) {
  return aberta
    ? 'Recolher <i class="ph ph-caret-up" aria-hidden="true"></i>'
    : '+ ' + n + ' até o fim do mês <i class="ph ph-caret-down" aria-hidden="true"></i>';
}

function mobPrecisaAlternar(btn) {
  _mobPrecisaAberta = !_mobPrecisaAberta;
  const lista = btn.closest('.mp-lista');
  if (lista) lista.classList.toggle('todos', _mobPrecisaAberta);
  btn.setAttribute('aria-expanded', String(_mobPrecisaAberta));
  btn.innerHTML = _mobPrecisaRotulo(_mobPrecisaAberta, Number(btn.dataset.n) || 0);
  // Ao recolher, a lista encolhe para cima: o título volta à vista.
  if (!_mobPrecisaAberta) {
    const sec = document.getElementById('mobPrecisa');
    if (sec && sec.getBoundingClientRect().top < 0 && typeof sec.scrollIntoView === 'function')
      sec.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

function _mobProximos(itens, hojeStr, extra) {
  // "Precisa de você": as contas a vencer e, embaixo, o que o app notou. Só
  // aparece quando há o que fazer.
  // Os avisos chegam depois (insightsUiRenderizar roda no fim do render): a
  // seção sempre existe, escondida quando vazia, e mobRenderStories preenche
  // o espaço #mobPrecisaNotamos e a mostra.
  const temItens = Array.isArray(itens) && itens.length > 0 && !!hojeStr;
  const slot = '<div id="mobPrecisaNotamos">' + (extra || '') + '</div>';
  if (!temItens) {
    return (
      '<section class="mp mi-precisa" id="mobPrecisa"' +
      (extra ? '' : ' hidden') +
      '><div class="mi-tit-linha"><h2 class="mi-h2">Precisa de você</h2></div>' +
      slot +
      '</section>'
    );
  }
  let total = 0;
  const cards = itens
    .map((it) => {
      const dia = _mobDiaVenc(it.dataVencimento, hojeStr);
      const dd = it.dataVencimento.split('-').reverse().slice(0, 2).join('/');
      if (it.tipo === 'cartao') {
        const g = it.grupo;
        total += Number(g.total) || 0;
        const info = typeof obterCartao === 'function' ? obterCartao(g.cartaoId) : null;
        const nome = 'Fatura ' + (info ? info.nome : 'do cartão');
        const key = (g.cartaoId || 'sem') + '_' + g.dataVencimento;
        const n = g.itens.length;
        return (
          '<article class="mp-card fatura ' +
          dia.estado +
          '" role="button" tabindex="0" aria-label="Ver a fatura" onclick="abrirModalGrupoCartao(\'' +
          _mobEsc(key) +
          '\')"><div class="mp-topo"><span class="mp-dia">' +
          dia.rot +
          '</span><span class="mp-ic"><i class="ph ph-credit-card"></i></span></div><div class="mp-corpo"><b>' +
          _mobEsc(nome) +
          '</b><small>' +
          n +
          (n === 1 ? ' compra' : ' compras') +
          '</small><span class="mp-val valor-mascarado">' +
          _mobEsc(_mobDreFmt(g.total)) +
          '</span></div>' +
          // Pagar direto, como a conta comum tem "Baixar" (antes: Ver fatura →
          // Pagar → confirmar). Tocar no resto do card abre a fatura.
          '<button type="button" class="mp-btn" onclick="event.stopPropagation();baixarGrupoCartao(\'' +
          _mobEsc(key) +
          '\')">Pagar</button></article>'
        );
      }
      const t = it.conta;
      total += Number(t.valor) || 0;
      const meta =
        dia.estado === 'atraso'
          ? 'venceu ' + dd
          : t.obs
            ? t.obs
            : t.categoria === 'despesa_fixa'
              ? 'conta fixa'
              : 'vence ' + dd;
      return (
        '<article class="mp-card ' +
        dia.estado +
        '"><div class="mp-topo"><span class="mp-dia">' +
        dia.rot +
        '</span><span class="mp-ic"><i class="ph ph-receipt"></i></span></div><div class="mp-corpo"><b>' +
        _mobEsc(t.descricao || 'Conta') +
        '</b><small>' +
        _mobEsc(meta) +
        '</small><span class="mp-val valor-mascarado">' +
        _mobEsc(_mobDreFmt(t.valor)) +
        '</span></div><button type="button" class="mp-btn" onclick="mobBaixarConta(\'' +
        _mobEsc(String(t.id)) +
        '\')">Pagar</button></article>'
      );
    })
    .join('');
  return (
    // Lista vertical com os dois próximos (canvas); o resto atrás de "+ N".
    // O carrossel escondia do terceiro em diante.
    '<section class="mp mi-precisa" id="mobPrecisa"><div class="mi-tit-linha"><h2 class="mi-h2">Precisa de você</h2><span class="mc-total">a pagar <b class="valor-mascarado">' +
    _mobEsc(_mobDreFmt(total)) +
    '</b></span></div><div class="mi-card mp-fila mp-lista' +
    (_mobPrecisaAberta ? ' todos' : '') +
    '">' +
    cards +
    (itens.length > 2
      ? '<button type="button" class="mp-mais" data-n="' +
        (itens.length - 2) +
        '" aria-expanded="' +
        _mobPrecisaAberta +
        '" onclick="mobPrecisaAlternar(this)">' +
        _mobPrecisaRotulo(_mobPrecisaAberta, itens.length - 2) +
        '</button>'
      : '') +
    '</div>' +
    slot +
    '</section>'
  );
}

// ------------------------------------------------------------
// Folha do lançamento (toque numa linha do extrato)
// ------------------------------------------------------------
// Tudo o que se faz com UM lançamento num lugar só, na zona do polegar:
// marcar como pago hoje, "paguei outro valor" (só este mês muda), adiar para
// o mês seguinte, editar e excluir — esta perguntando "só este mês" ou "este e
// os próximos" quando é conta fixa ou parcelada. As ações são as do extrato
// (confirmarPagamento, adiarLancamentoUmMes, prepararEdicao, executarDelecao).

var _mobLancMeses = [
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

function _mobLancDdMm(ymd) {
  return ymd && /^\d{4}-\d{2}-\d{2}/.test(ymd) ? ymd.slice(8, 10) + '/' + ymd.slice(5, 7) : '';
}

/** O selo do topo: "A pagar · vence 10/11", "Atrasado · venceu 05/11", "Pago em 03/11". */
function mobLancStatus(t, hojeYmd) {
  const hoje = hojeYmd || (typeof hojeYmdLocal === 'function' ? hojeYmdLocal() : '');
  if (t.categoria === 'receita' || t.categoria === 'dividendo')
    return {
      classe: 'ok',
      txt: 'Entrada' + (t.dataVencimento ? ' · ' + _mobLancDdMm(t.dataVencimento) : ''),
    };
  if (t.pago) {
    const dia = typeof appliqueiDiaDoPagamento === 'function' ? appliqueiDiaDoPagamento(t) : null;
    return { classe: 'ok', txt: 'Pago' + (dia ? ' em ' + _mobLancDdMm(dia) : '') };
  }
  if (t.dataVencimento && t.dataVencimento < hoje)
    return { classe: 'atraso', txt: 'Atrasado · venceu ' + _mobLancDdMm(t.dataVencimento) };
  if (t.dataVencimento === hoje) return { classe: 'atraso', txt: 'A pagar · vence hoje' };
  return {
    classe: 'pendente',
    txt: 'A pagar' + (t.dataVencimento ? ' · vence ' + _mobLancDdMm(t.dataVencimento) : ''),
  };
}

/** "Moradia · sai do Itaú · todo mês" */
function mobLancMeta(t) {
  const partes = [];
  if (t.categoriaDespesa && typeof rotuloCategoriaDespesa === 'function')
    partes.push(rotuloCategoriaDespesa(t.categoriaDespesa));
  const origem = typeof extratoOrigemDe === 'function' ? extratoOrigemDe(t) : null;
  if (origem && origem.chave !== 'sem') {
    const entrada = t.categoria === 'receita' || t.categoria === 'dividendo';
    partes.push(
      (entrada ? 'entra no ' : t.categoria === 'cartao_credito' ? 'no ' : 'sai do ') + origem.rotulo
    );
  }
  const p = String(t.descricao || '').match(/\((\d+)\/(\d+)\)\s*$/);
  if (p) partes.push('parcela ' + p[1] + ' de ' + p[2]);
  else if (t.groupId && t.categoria === 'despesa_fixa') partes.push('todo mês');
  return partes.join(' · ');
}

function _mobLancMesNome(t, mais) {
  const d = new Date(t.ano, t.mes + (mais || 0), 1);
  return _mobLancMeses[d.getMonth()];
}

/** Pode ir para o mês seguinte? Conta a pagar comum; cartão e sonho têm regra própria. */
function mobLancPodeAdiar(t) {
  return (
    !!t &&
    !t.pago &&
    (t.categoria === 'despesa_fixa' || t.categoria === 'despesa_variavel') &&
    !t.sonhoId &&
    !t.compromissoId
  );
}

function mobLancPodePagar(t) {
  return !!t && !t.pago && t.categoria !== 'receita' && t.categoria !== 'dividendo';
}

/** vista: '' (ações), 'valor', 'excluir', 'pago'. */
function mobLancFolha(id, vista) {
  if (typeof transacoes === 'undefined') return;
  const t = transacoes.find((x) => String(x.id) === String(id));
  if (!t) return mobFolhaFechar();
  const idEsc = _mobEsc(String(t.id));
  const st = mobLancStatus(t);
  const meta = mobLancMeta(t);
  const hoje = typeof hojeYmdLocal === 'function' ? hojeYmdLocal() : '';
  const fmt = (v) => (typeof formatarMoeda === 'function' ? formatarMoeda(v) : String(v));
  const mes = _mobLancMesNome(t, 0);
  const prox = _mobLancMesNome(t, 1);
  const serie = !!t.groupId;

  let html =
    '<div class="ml-cab"><div class="ml-cab-txt"><span class="ml-st ' +
    st.classe +
    '">' +
    _mobEsc(st.txt) +
    '</span><h3 class="mf-tit">' +
    _mobEsc(t.descricao || 'Lançamento') +
    '</h3>' +
    (meta ? '<span class="ml-meta">' + _mobEsc(meta) + '</span>' : '') +
    '</div><b class="ml-valor valor-mascarado">' +
    _mobEsc(fmt(t.valor)) +
    '</b></div>';

  const linha = (onclick, txt, extra) =>
    '<button type="button" class="ml-linha' +
    (extra || '') +
    '" onclick="' +
    onclick +
    '"><span>' +
    txt +
    '</span><i class="ph ph-caret-right" aria-hidden="true"></i></button>';

  if (vista === 'valor') {
    html +=
      '<label class="mf-campo" for="input-pago-' +
      idEsc +
      '">Quanto você pagou?<span class="mf-campo-caixa"><span>R$</span><input type="text" inputmode="decimal" id="input-pago-' +
      idEsc +
      '" value="' +
      _mobEsc(
        typeof formatarBRLInput === 'function' ? formatarBRLInput(t.valor) : String(t.valor)
      ) +
      '" oninput="aplicarMascaraBRL(this);mobLancValorAviso(\'' +
      idEsc +
      '\')"></span></label>' +
      '<label class="mf-campo" for="input-pago-dia-' +
      idEsc +
      '">Pago em<span class="mf-campo-caixa ml-dia"><input type="date" id="input-pago-dia-' +
      idEsc +
      '" value="' +
      _mobEsc(hoje) +
      '" max="' +
      _mobEsc(hoje) +
      '"></span></label>' +
      '<div class="mf-info" id="mlValorAviso"><i class="ph ph-info"></i><span>' +
      (serie
        ? 'Só ' +
          _mobEsc(mes) +
          ' muda. ' +
          _mobEsc(prox.charAt(0).toUpperCase() + prox.slice(1)) +
          ' em diante continua ' +
          _mobEsc(fmt(t.valor)) +
          '.'
        : 'O valor do lançamento passa a ser o que você pagou.') +
      '</span></div>' +
      '<button type="button" class="mf-btn1" onclick="mobLancPagar(\'' +
      idEsc +
      '\')">Marcar como pago</button>' +
      '<button type="button" class="mf-btn2" onclick="mobLancFolha(\'' +
      idEsc +
      '\')">Voltar</button>';
  } else if (vista === 'excluir') {
    html +=
      '<b class="ml-perg">Excluir ' +
      _mobEsc(String(t.descricao || 'o lançamento').replace(/\s*\(\d+\/\d+\)\s*$/, '')) +
      ' de quais meses?</b>' +
      '<button type="button" class="ml-escolha" onclick="mobLancExcluir(\'' +
      idEsc +
      "','unica')\"><b>Só " +
      _mobEsc(mes) +
      '</b><span>Some deste mês; ' +
      _mobEsc(prox) +
      ' em diante continua.</span></button>' +
      '<button type="button" class="ml-escolha perigo" onclick="mobLancExcluir(\'' +
      idEsc +
      "','todas')\"><b>" +
      _mobEsc(mes.charAt(0).toUpperCase() + mes.slice(1)) +
      ' e os próximos</b><span>Os meses anteriores ficam no histórico.</span></button>' +
      '<button type="button" class="mf-btn2" onclick="mobLancFolha(\'' +
      idEsc +
      '\')">Voltar</button>';
  } else if (vista === 'pago') {
    const origem = typeof extratoOrigemDe === 'function' ? extratoOrigemDe(t) : null;
    html +=
      '<div class="ml-feito" role="status"><i class="ph-bold ph-check" aria-hidden="true"></i><span>' +
      _mobEsc(String(t.descricao || 'Lançamento').replace(/\s*\(\d+\/\d+\)\s*$/, '')) +
      ' pago' +
      (origem && origem.chave !== 'sem' ? ' · saiu do ' + _mobEsc(origem.rotulo) : '') +
      '</span>' +
      (typeof controlePodeReverterPagamento === 'function' && controlePodeReverterPagamento(t)
        ? '<button type="button" onclick="mobLancDesfazer(\'' + idEsc + '\')">Desfazer</button>'
        : '') +
      '</div><button type="button" class="mf-btn2" onclick="mobFolhaFechar()">Fechar</button>';
  } else {
    if (mobLancPodePagar(t)) {
      // Campos escondidos: confirmarPagamento lê o valor e o dia pelo id.
      html +=
        '<input type="hidden" id="input-pago-' +
        idEsc +
        '" value="' +
        _mobEsc(
          typeof formatarBRLInput === 'function' ? formatarBRLInput(t.valor) : String(t.valor)
        ) +
        '"><input type="hidden" id="input-pago-dia-' +
        idEsc +
        '" value="' +
        _mobEsc(hoje) +
        '">' +
        '<button type="button" class="mf-btn1" onclick="mobLancPagar(\'' +
        idEsc +
        '\')">Marcar como pago hoje</button>';
    }
    html += '<div class="ml-linhas">';
    if (mobLancPodePagar(t))
      html += linha("mobLancFolha('" + idEsc + "','valor')", 'Paguei outro valor');
    if (typeof controlePodePularSonho === 'function' && controlePodePularSonho(t))
      html += linha(
        "mobFolhaFechar();pularParcelaSonho('" + idEsc + "')",
        'Não vou guardar este mês'
      );
    if (mobLancPodeAdiar(t))
      html += linha("mobLancAdiar('" + idEsc + "')", 'Adiar para ' + _mobEsc(prox));
    if (typeof controlePodeReverterPagamento === 'function' && controlePodeReverterPagamento(t))
      html += linha("mobLancDesfazer('" + idEsc + "')", 'Voltar para a pagar');
    html += linha("mobFolhaFechar();prepararEdicao('" + idEsc + "')", 'Editar');
    html += linha(
      serie
        ? "mobLancFolha('" + idEsc + "','excluir')"
        : "mobFolhaFechar();deletarTransacao('" + idEsc + "')",
      'Excluir',
      ' perigo'
    );
    html += '</div>';
  }
  mobFolhaAbrir(html, t.descricao || 'Lançamento');
  // A folha foca o primeiro campo; nas ações não há campo de verdade.
  if (vista !== 'valor') {
    const f = document.getElementById('mobFolha');
    const b = f && f.querySelector('.mf-btn1, .ml-linha');
    if (b) setTimeout(() => b.focus({ preventScroll: true }), 260);
  }
}

/** "Só novembro fica R$ 2.230. Dezembro em diante continua R$ 2.150." */
function mobLancValorAviso(id) {
  const t = transacoes.find((x) => String(x.id) === String(id));
  const el = document.querySelector('#mlValorAviso span');
  const campo = document.getElementById('input-pago-' + id);
  if (!t || !el || !campo || !t.groupId) return;
  const v = typeof parseBRL === 'function' ? parseBRL(campo.value) : NaN;
  if (!Number.isFinite(v)) return;
  const prox = _mobLancMesNome(t, 1);
  el.textContent =
    'Só ' +
    _mobLancMesNome(t, 0) +
    ' fica ' +
    formatarMoeda(v) +
    '. ' +
    prox.charAt(0).toUpperCase() +
    prox.slice(1) +
    ' em diante continua ' +
    formatarMoeda(t.valor) +
    '.';
}

function mobLancPagar(id) {
  const campo = document.getElementById('input-pago-' + id);
  const v = typeof parseBRL === 'function' && campo ? parseBRL(campo.value) : NaN;
  if (!Number.isFinite(v) || v < 0) {
    if (typeof mostrarToast === 'function')
      mostrarToast('Por favor, informe um valor válido.', 'erro');
    return;
  }
  const dia = document.getElementById('input-pago-dia-' + id);
  if (dia && dia.value && typeof hojeYmdLocal === 'function' && dia.value > hojeYmdLocal()) {
    if (typeof mostrarToast === 'function')
      mostrarToast('A data do pagamento não pode ser no futuro.', 'erro');
    return;
  }
  confirmarPagamento(id);
  const t = transacoes.find((x) => String(x.id) === String(id));
  // R$ 0 abre a pergunta "não pagou?" no modal: a folha sai da frente.
  if (t && t.pago) mobLancFolha(id, 'pago');
  else mobFolhaFechar();
}

function mobLancDesfazer(id) {
  mobFolhaFechar();
  if (typeof reverterPagamento === 'function') reverterPagamento(id);
}

function mobLancAdiar(id) {
  mobFolhaFechar();
  if (typeof adiarLancamentoUmMes === 'function') adiarLancamentoUmMes(id);
}

/** Excluir com a escolha já feita na folha — sem o segundo modal. */
function mobLancExcluir(id, modo) {
  const t = transacoes.find((x) => String(x.id) === String(id));
  mobFolhaFechar();
  if (!t) return;
  // Parcela de sonho que ainda existe: exclui pelo sonho (deletarTransacao
  // avisa). A de um sonho que sumiu segue com os meses escolhidos na folha —
  // antes ia para o aviso "abra Meus sonhos", e lá não havia sonho (DIAGNOSTICO-SYNC.md).
  const sonhoVivo =
    typeof parcelaDeSonhoExistente === 'function' ? parcelaDeSonhoExistente(t) : !!t.sonhoId;
  if (sonhoVivo || typeof executarDelecao !== 'function') return deletarTransacao(id);
  itemParaDeletar = t;
  executarDelecao(modo === 'todas' ? 'todas' : 'unica');
}

/** "Baixar": folha com o valor editável e de qual conta o dinheiro sai. */
function mobBaixarConta(id) {
  if (typeof transacoes === 'undefined') return;
  const t = transacoes.find((x) => String(x.id) === String(id));
  if (!t) return;
  const conta = t.contaId && typeof obterConta === 'function' ? obterConta(t.contaId) : null;
  const nomeConta = conta ? conta.nome : t.banco || '';
  const dd = (t.dataVencimento || '').split('-').reverse().slice(0, 2).join('/');
  const idEsc = _mobEsc(String(t.id));
  const hoje = typeof hojeYmdLocal === 'function' ? hojeYmdLocal() : '';
  const html =
    '<div class="mf-cab"><p class="mf-sobre">Vence ' +
    _mobEsc(dd) +
    '</p><h3 class="mf-tit">Pagar ' +
    _mobEsc(t.descricao || 'conta') +
    '</h3><p class="mf-txt">Pagou outro valor, com juros ou desconto? Corrija antes de confirmar.</p></div>' +
    '<label class="mf-campo" for="input-pago-' +
    idEsc +
    '">Valor pago<span class="mf-campo-caixa"><span>R$</span><input type="text" inputmode="decimal" id="input-pago-' +
    idEsc +
    '" value="' +
    _mobEsc(typeof formatarBRLInput === 'function' ? formatarBRLInput(t.valor) : String(t.valor)) +
    '" oninput="aplicarMascaraBRL(this)"></span></label>' +
    // O dia em que foi pago: é quando o dinheiro sai da conta. Hoje por padrão;
    // quem pagou ontem e lança hoje corrige aqui.
    '<label class="mf-campo" for="input-pago-dia-' +
    idEsc +
    '">Pago em<span class="mf-campo-caixa"><input type="date" id="input-pago-dia-' +
    idEsc +
    '" value="' +
    _mobEsc(hoje) +
    '" max="' +
    _mobEsc(hoje) +
    '"></span></label>' +
    (typeof baixaPrecisaDeConta === 'function' && baixaPrecisaDeConta(t)
      ? // Sem conta no lançamento: pergunta de onde sai (já na principal). Sem
        // isto o pagamento ia para "A reconciliar" e o saldo do banco não mudava.
        '<label class="mf-campo" for="input-pago-conta-' +
        idEsc +
        '">' +
        (t.categoria === 'receita' ? 'Entra em' : 'Sai de') +
        '<span class="mf-campo-caixa">' +
        seletorContaBaixaHtml(
          t,
          'input-pago-conta-' + String(t.id),
          'width:100%;border:0;background:transparent;font:inherit;color:inherit;'
        ) +
        '</span></label>'
      : nomeConta
        ? '<div class="mf-info"><i class="ph ph-bank"></i><span>Sai de <b>' +
          _mobEsc(nomeConta) +
          '</b></span></div>'
        : '') +
    '<button type="button" class="mf-btn1" onclick="mobConfirmarBaixa(\'' +
    idEsc +
    '\')">Confirmar pagamento</button>' +
    // Parcela de sonho: não guardou este mês? Pula sem precisar baixar com R$ 0.
    (typeof controlePodePularSonho === 'function' && controlePodePularSonho(t)
      ? '<button type="button" class="mf-btn2" onclick="mobFolhaFechar();pularParcelaSonho(\'' +
        idEsc +
        '\')"><i class="ph ph-skip-forward"></i> Não vou guardar este mês</button>'
      : '') +
    '<button type="button" class="mf-btn2" onclick="mobFolhaFechar()">Cancelar</button>';
  mobFolhaAbrir(html, 'Pagar ' + (t.descricao || 'conta'));
}

function mobConfirmarBaixa(id) {
  const campo = document.getElementById('input-pago-' + id);
  const v = typeof parseBRL === 'function' && campo ? parseBRL(campo.value) : NaN;
  if (!Number.isFinite(v) || v < 0) {
    if (typeof mostrarToast === 'function')
      mostrarToast('Por favor, informe um valor válido.', 'erro');
    return;
  }
  const dia = document.getElementById('input-pago-dia-' + id);
  if (dia && dia.value && typeof hojeYmdLocal === 'function' && dia.value > hojeYmdLocal()) {
    if (typeof mostrarToast === 'function')
      mostrarToast('A data do pagamento não pode ser no futuro.', 'erro');
    return;
  }
  // confirmarPagamento lê os mesmos campos pelo id; a folha fecha depois.
  confirmarPagamento(id);
  mobFolhaFechar();
}

// ------------------------------------------------------------
// Meu patrimônio no celular
// ------------------------------------------------------------
// Uma tela só (Dez/2026 — "ficou muito comprida"): a resposta ("Seu
// patrimônio é de R$ X", o que você tem menos o que deve na mesma frase, sem
// seletor Líquido/Bruto), do que ele é feito e três perguntas. O detalhe
// abre numa folha: Por que mudou? (o gráfico grande e a escada tinha →
// sobrou → rendeu → hoje), O que você deve?, E se eu adiantar?, Aguenta um
// imprevisto? e E daqui a um ano?. Em conta / Investido / Bens abrem folhas
// com os mesmos blocos de sempre (bancos, classes, proventos, contas e bens,
// desenhados por id): nada da página longa se perdeu, só mudou de lugar.
// Os números chegam de renderMeuPatrimonio já calculados; a série mensal vem
// de mpSerieMensalPatrimonio.

var _mobPat = {
  dados: null,
  serie: null,
  periodo: 12,
  aberta: null,
  // A folha aberta ('mudou', 'deve', 'carro', 'lancar', 'reserva', 'ano',
  // 'parte:conta' …): um redesenho do patrimônio repinta a folha junto.
  folha: null,
  carro: { bemId: null, extra: 0, modo: 'prazo', outro: false, contaId: null },
  lancar: { bemId: null },
};
// Os blocos que cada parte (Em conta, Investido, Bens) abre na folha. Eles
// continuam sendo os mesmos elementos de sempre (desenhados por id); só mudam
// de lugar e voltam para antes de #mpMobFim quando a folha fecha.
var MOB_PAT_BLOCOS = {
  conta: ['mpMobCarteiras', 'mpMobContas'],
  inv: ['mpMobClasses', 'mpMobProventos'],
  bens: ['mpMobBens'],
};
var MOB_PAT_CORES = ['#047857', '#1d4ed8', '#6d28d9', '#b45309', '#0e7490', '#be185d'];
var MOB_PAT_PERIODOS = [
  [1, 'Este mês'],
  [12, '12 meses'],
  [0, 'Tudo'],
];
// Meses de custo que a reserva deveria cobrir (a régua de "Aguenta um imprevisto?").
var MOB_PAT_META_RESERVA = 6;
var MOB_PAT_MESES_LONGOS = [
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

function _mobPatFmt(v) {
  return _mobDreFmt(v);
}

/** "R$ 108.760" — sem centavos, para as frases. */
function _mobPatR(v) {
  const n = Math.round(Number(v) || 0);
  return (n < 0 ? '−' : '') + 'R$ ' + Math.abs(n).toLocaleString('pt-BR');
}

/** "+R$ 3.523" / "−R$ 5.759". */
function _mobPatS(v) {
  const n = Math.round(Number(v) || 0);
  return (n > 0 ? '+' : n < 0 ? '−' : '') + 'R$ ' + Math.abs(n).toLocaleString('pt-BR');
}

function _mobPatMeses(m) {
  const t = (Math.round(m * 10) / 10).toFixed(1).replace('.', ',');
  return t + (t === '1,0' ? ' mês' : ' meses');
}

/** "out/28". */
function _mobPatMesCurto(dt) {
  return MOB_MESES_CURTOS[dt.getMonth()] + '/' + String(dt.getFullYear()).slice(2);
}

function _mobPatSerieVisivel() {
  const s = _mobPat.serie || [];
  // N meses = N+1 pontos (o fim do mês de partida e os N seguintes), igual
  // ao web; com um ponto só o 1M não desenharia linha nenhuma.
  return _mobPat.periodo > 0 ? s.slice(-(_mobPat.periodo + 1)) : s;
}

function mobRenderPatrimonio(d) {
  const topo = document.getElementById('mpMob');
  if (!topo || !d || !d.kpis) return;
  _mobPat.dados = d;
  // A série percorre meses de lançamentos e operações: só no celular, que é
  // quem a desenha.
  _mobPat.serie = mobEhCelular() && typeof d.serie === 'function' ? d.serie() : [];
  _mobPatDesenharTopo();
  mobPatrimonioRedesenharCarteiras();
  _mobPatDesenharClasses();
  mobPatDesenharProventos();
  _mobPatRepintarFolha();
}

/** Proventos previstos para 12 meses. Também chamada quando os dividendos chegam. */
function mobPatDesenharProventos() {
  const wrap = document.getElementById('mpMobProventos');
  if (!wrap) return;
  if (typeof projecaoProventos12m !== 'function' || typeof obterResumoCarteira !== 'function') {
    wrap.innerHTML = '';
    return;
  }
  wrap.innerHTML = htmlProjecaoProventos(projecaoProventos12m(obterResumoCarteira()), {
    link: "mobFolhaFechar();mobIrPara('patrimonio');mudarSubAbaPatrimonio('dividendos');document.getElementById('subtabBtnDividendos').scrollIntoView({block:'start'})",
  });
}

/** Redesenha o topo (chamada quando algo de fora muda o que ele mostra). */
function mobPatRedesenharTopo() {
  if (_mobPat.dados) _mobPatDesenharTopo();
}

/** Período do gráfico (Este mês, 12 meses, Tudo): o topo e a folha seguem. */
function mobPatPeriodo(meses) {
  _mobPat.periodo = Number(meses) || 0;
  _mobPatDesenharTopo();
  if (_mobPat.folha === 'mudou') mobPatMudou();
}

// ── Folhas ──────────────────────────────────────────────────

/**
 * Abre (ou repinta, mantendo a rolagem) uma folha do patrimônio. `baixa`:
 * a folha fica abaixo dos modais (as folhas de Em conta / Investido / Bens
 * trazem botões que abrem formulários e faturas por cima dela).
 */
function _mobPatFolhaAbrir(html, rotulo, qual, baixa) {
  const f = document.getElementById('mobFolha');
  let painel = f && !f.hidden ? f.querySelector('.mob-folha-painel') : null;
  if (painel && painel.dataset.mpp === qual) {
    _mobPatGuardarBlocos();
    const rol = painel.scrollTop;
    painel.innerHTML = '<span class="mob-folha-alca" aria-hidden="true"></span>' + html;
    painel.scrollTop = rol;
  } else {
    mobFolhaAbrir(html, rotulo);
    painel = f && f.querySelector('.mob-folha-painel');
    if (painel) painel.dataset.mpp = qual;
  }
  if (f) f.classList.toggle('mpp-baixa', !!baixa);
  _mobPat.folha = qual;
  return painel;
}

function _mobPatRepintarFolha() {
  const q = _mobPat.folha;
  if (!q || !document.body.classList.contains('mob-folha-aberta')) return;
  if (q.indexOf('parte:') === 0) return mobPatAbrirParte(q.slice(6));
  if (q === 'mudou') return mobPatMudou();
  if (q === 'deve') return mobPatDeve();
  if (q === 'reserva') return mobPatReserva();
  if (q === 'ano') return mobPatAno();
  if (q === 'carro') return mobPatCarro(_mobPat.carro.bemId);
  if (q === 'lancar') return mobPatLancarParcela(_mobPat.lancar.bemId);
}

function _mobPatCabFolha(titulo, txt) {
  return (
    '<div class="mf-cab mpp-fcab"><h3 class="mf-tit">' +
    titulo +
    '</h3><button type="button" class="mpp-x" aria-label="Fechar" onclick="mobFolhaFechar()"><i class="ph ph-x" aria-hidden="true"></i></button>' +
    (txt ? '<p class="mf-txt">' + txt + '</p>' : '') +
    '</div>'
  );
}

/** Devolve os blocos ao lugar de origem (logo antes de #mpMobFim), na ordem. */
function _mobPatGuardarBlocos() {
  const fim = document.getElementById('mpMobFim');
  if (!fim || !fim.parentNode) return;
  ['mpMobCarteiras', 'mpMobClasses', 'mpMobProventos', 'mpMobContas', 'mpMobBens'].forEach((id) => {
    const el = document.getElementById(id);
    if (el && el.parentNode !== fim.parentNode) fim.parentNode.insertBefore(el, fim);
  });
}

// ── Topo: a resposta e as três perguntas ───────────────────

function _mobPatRotuloBens(k) {
  const im = Number(k.imoveis) || 0;
  const ve = Number(k.veiculos) || 0;
  if (im > 0.005 && ve > 0.005) return 'Bens';
  if (ve > 0.005) return 'Veículos';
  if (im > 0.005) return 'Imóveis';
  return 'Bens';
}

/** "em 12 meses" / "este mês" / "desde dez/25" — o período do gráfico. */
function _mobPatRotuloPeriodo(serie) {
  const meses = serie.length - 1;
  if (_mobPat.periodo === 1 && meses === 1) return 'este mês';
  if (_mobPat.periodo > 1 && meses === _mobPat.periodo) return 'em ' + meses + ' meses';
  return 'desde ' + _mobPatRotuloMes(serie[0]);
}

/** Conta com saldo que pede conferência (negativo, ou o aviso de conferir). */
function _mobPatAvisoConta(d) {
  if (typeof conferirAviso !== 'function' || typeof obterConta !== 'function') return '';
  const lista = d.instituicoes || [];
  for (let i = 0; i < lista.length; i++) {
    const x = lista[i];
    if (x.reconciliar) continue;
    const c = obterConta(x.key);
    if (!c) continue;
    const av = conferirAviso(c, x.caixa);
    if (!av) continue;
    const neg = x.caixa < -0.005;
    return (
      '<div class="mpp-av" role="status"><i class="ph-fill ph-warning" aria-hidden="true"></i><span><b>' +
      _mobEsc(neg ? x.nome + ' com ' + _mobPatR(x.caixa) + ' no app' : av.titulo) +
      '</b><small>' +
      _mobEsc(neg ? 'Se não for isso no banco, o total muda.' : av.texto) +
      '</small></span><button type="button" class="ln-bt" data-conta="' +
      _mobEsc(c.id) +
      '" onclick="conferirAbrir(this.dataset.conta)">Conferir</button></div>'
    );
  }
  return '';
}

/** O gráfico pequeno do topo: só a linha, sem eixo (o detalhe está na folha). */
function _mobPatMini(serie) {
  const W = 326;
  const H = 64;
  if (serie.length < 2) return '';
  const vals = serie.map((p) => p.total);
  const mx = Math.max(...vals);
  const mn = Math.min(...vals);
  const rng = mx - mn || Math.abs(mx) || 1;
  const pts = vals.map((v, i) => [
    6 + (i / (vals.length - 1)) * (W - 12),
    6 + (1 - (v - mn) / rng) * (H - 12),
  ]);
  const linha = pts
    .map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1))
    .join(' ');
  const ult = pts[pts.length - 1];
  return (
    '<span class="mpp-mini"><svg viewBox="0 0 ' +
    W +
    ' ' +
    H +
    '" preserveAspectRatio="none" aria-hidden="true"><path class="mpp-area" d="' +
    linha +
    ' L' +
    ult[0].toFixed(1) +
    ' ' +
    H +
    ' L' +
    pts[0][0].toFixed(1) +
    ' ' +
    H +
    ' Z"></path><path class="mpp-linha" d="' +
    linha +
    '" vector-effect="non-scaling-stroke"></path></svg><span class="mpp-mini-ponto" style="left:' +
    ((ult[0] / W) * 100).toFixed(2) +
    '%;top:' +
    ((ult[1] / H) * 100).toFixed(2) +
    '%"></span></span><span class="mpp-mini-eixo"><span>' +
    _mobEsc(_mobPatRotuloMes(serie[0])) +
    '</span><span>hoje</span></span>'
  );
}

function _mobPatDesenharTopo() {
  const topo = document.getElementById('mpMob');
  const d = _mobPat.dados;
  if (!topo || !d) return;
  const k = d.kpis;
  const divida = Math.max(0, Number(d.divida) || 0);
  const liquido = k.total - divida;
  const serie = _mobPatSerieVisivel();
  const base = serie.length > 1 ? serie[0] : null;
  const pos = new Date(d.posicaoMs || Date.now());
  const agora = new Date();
  const mesAno =
    MOB_PAT_MESES_LONGOS[pos.getMonth()].replace(/^./, (c) => c.toUpperCase()) +
    ' de ' +
    pos.getFullYear();
  const quando =
    pos.toDateString() === agora.toDateString()
      ? 'posição de hoje'
      : 'posição de ' + pos.toLocaleDateString('pt-BR');

  // A variação é a do que você TEM (o gráfico): não há histórico do saldo
  // devedor, e descontar a dívida de hoje do passado inventaria números. A
  // folha Por que mudou? diz isso com todas as letras.
  const dif = base ? k.total - base.total : 0;
  const mudou = base
    ? '<button type="button" class="mpp-mudou" onclick="mobPatMudou()"><span class="mpp-mudou-lin"><span><b class="valor-mascarado ' +
      (dif > 0.5 ? 'pos' : dif < -0.5 ? 'neg' : 'neu') +
      '">' +
      _mobEsc(_mobPatS(dif)) +
      '</b> ' +
      _mobEsc(_mobPatRotuloPeriodo(serie)) +
      '</span><span class="mpp-link">Por que mudou? <i class="ph-bold ph-caret-right" aria-hidden="true"></i></span></span>' +
      _mobPatMini(serie) +
      '</button>'
    : '';

  // Do que ele é feito: Em conta e Bens sempre (é lá que moram Transferir,
  // Conta e Bem); Investido quando há investimento.
  const bensV = (Number(k.imoveis) || 0) + (Number(k.veiculos) || 0);
  const partes = [
    ['conta', 'Em conta', Number(k.saldo) || 0, 'var(--cor-primaria)'],
    ['inv', 'Investido', Number(k.investido) || 0, 'var(--cor-patrimonio)'],
    ['bens', _mobPatRotuloBens(k), bensV, '#64748b'],
  ].filter((p) => p[0] !== 'inv' || Math.abs(p[2]) > 0.005);
  const soma = partes.reduce((a, p) => a + Math.max(0, p[2]), 0);
  const barra = partes
    .filter((p) => p[2] > 0.005)
    .map(
      (p) =>
        '<span style="background:' +
        p[3] +
        ';width:' +
        ((p[2] / (soma || 1)) * 100).toFixed(2) +
        '%"></span>'
    )
    .join('');
  const tiles = partes
    .map(
      (p) =>
        '<button type="button" class="mpp-tile" data-mpp-parte="' +
        p[0] +
        '" onclick="mobPatAbrirParte(\'' +
        p[0] +
        '\')"><span class="mpp-tile-nm"><span class="mpp-dot" style="background:' +
        p[3] +
        '"></span>' +
        p[1] +
        '</span><b class="valor-mascarado' +
        (p[2] < -0.005 ? ' neg' : '') +
        '">' +
        _mobEsc(_mobPatR(p[2])) +
        '</b></button>'
    )
    .join('');

  topo.innerHTML =
    '<div class="mpp-cab"><p class="mpp-quando">' +
    _mobEsc(mesAno + ' · ' + quando) +
    '</p><button type="button" class="mpm-olho" onclick="toggleValoresOcultos()" aria-label="Esconder ou mostrar valores"><i class="ph ph-eye"></i></button></div>' +
    _mobPatAvisoConta(d) +
    '<section class="mi-card mpp-resp" aria-label="Seu patrimônio"><p class="mpp-frase">Seu patrimônio é de <b class="mpp-valor valor-mascarado' +
    (liquido < 0 ? ' neg' : '') +
    '">' +
    _mobEsc(_mobPatR(liquido)) +
    '</b></p><p class="mpp-conta">' +
    (divida > 0.005
      ? 'São <b class="valor-mascarado">' +
        _mobEsc(_mobPatR(k.total)) +
        '</b> menos <b class="valor-mascarado">' +
        _mobEsc(_mobPatR(divida)) +
        '</b> de dívidas.'
      : 'Sem dívidas: tudo o que você tem é seu.') +
    '</p>' +
    mudou +
    (barra ? '<div class="mc-barra mpp-barra" aria-hidden="true">' + barra + '</div>' : '') +
    '<div class="mpp-tiles" style="--mpp-n:' +
    partes.length +
    '">' +
    tiles +
    '</div></section>' +
    _mobPatPerguntasHtml(d);
}

function _mobPatPergunta(fn, titulo, sub, valor, cls) {
  return (
    '<button type="button" class="mpp-q" onclick="' +
    fn +
    '"><span class="mpp-q-txt"><b>' +
    titulo +
    '</b><small>' +
    sub +
    '</small></span><span class="mpp-q-vl valor-mascarado' +
    (cls ? ' ' + cls : '') +
    '">' +
    _mobEsc(valor) +
    '</span><i class="ph ph-caret-right" aria-hidden="true"></i></button>'
  );
}

function _mobPatPerguntasHtml(d) {
  // Fora do celular o topo não aparece: as contas do ano ficam para quando
  // forem vistas.
  if (!mobEhCelular()) return '';
  const dv = _mobPatDividas();
  let subDeve = 'sem financiamento nem fatura aberta';
  if (dv.bens.length) {
    const b = dv.bens[0];
    const fim = b.fin ? bemQuitacao(b.fin.parcelasRestantes) : null;
    subDeve =
      _mobEsc(b.bem ? b.bem.nome : 'financiamento') + (fim ? ' até ' + _mobPatMesCurto(fim) : '');
  } else if (dv.cartoes.length) {
    subDeve =
      dv.cartoes.length === 1 ? 'fatura em aberto' : dv.cartoes.length + ' faturas em aberto';
  }
  if (dv.avisos)
    subDeve +=
      ' · <span class="mpp-amb">' +
      dv.avisos +
      (dv.avisos === 1 ? ' aviso' : ' avisos') +
      '</span>';

  const f = d.folego || {};
  let valRes = '—';
  let subRes = 'lance seus gastos para calcular';
  if (f.reservaMeses != null) {
    valRes = _mobPatMeses(f.reservaMeses);
    const falta = MOB_PAT_META_RESERVA * f.custoMedio - f.reservaValor;
    subRes =
      falta > 0.5
        ? 'faltam ' + _mobEsc(_mobPatR(falta)) + ' para ' + MOB_PAT_META_RESERVA + ' meses'
        : 'passa de ' + MOB_PAT_META_RESERVA + ' meses do seu custo';
  }

  const a = _mobPatAno();
  const valAno = a ? _mobPatS(a.sobra + a.guardado) : '—';
  const subAno = a
    ? 'sobra e guardado ' + (a.meses >= 12 ? 'em 12 meses' : 'até ' + a.ate)
    : 'lance as contas que se repetem';

  return (
    '<section class="mi-card mpp-qs" aria-label="Perguntas sobre o patrimônio">' +
    _mobPatPergunta(
      'mobPatDeve()',
      'O que você deve?',
      subDeve,
      dv.total > 0.005 ? _mobPatR(dv.total) : 'Nada'
    ) +
    _mobPatPergunta('mobPatReserva()', 'Aguenta um imprevisto?', subRes, valRes) +
    _mobPatPergunta(
      'mobPatAno()',
      'E daqui a um ano?',
      subAno,
      valAno,
      a && a.sobra + a.guardado < -0.5 ? 'neg' : ''
    ) +
    '</section>'
  );
}

// ── Em conta / Investido / Bens ────────────────────────────

/** Abre a folha de uma parte, com os blocos de sempre dentro dela. */
function mobPatAbrirParte(qual) {
  const d = _mobPat.dados;
  if (!d || !MOB_PAT_BLOCOS[qual]) return;
  const k = d.kpis;
  let titulo = 'Em conta';
  let txt = '';
  if (qual === 'conta') {
    const n = (d.instituicoes || []).length;
    txt =
      '<b class="valor-mascarado">' +
      _mobEsc(_mobPatFmt(k.saldo)) +
      '</b>' +
      (n ? ' em ' + n + (n === 1 ? ' banco ou corretora' : ' bancos e corretoras') : '');
  } else if (qual === 'inv') {
    titulo = 'Investido';
    txt = '<b class="valor-mascarado">' + _mobEsc(_mobPatFmt(k.investido)) + '</b> a preço de hoje';
  } else {
    // A lista de bens também traz as faturas em aberto: o título diz isso.
    const dv = Math.max(0, Number(d.divida) || 0);
    titulo = _mobPatRotuloBens(k) + (dv > 0.005 ? ' e dívidas' : '');
    const bensV = (Number(k.imoveis) || 0) + (Number(k.veiculos) || 0);
    txt =
      '<b class="valor-mascarado">' +
      _mobEsc(_mobPatFmt(bensV)) +
      '</b>' +
      (dv > 0.005 ? ' · dívidas ' + _mobEsc(_mobPatR(dv)) : '');
  }
  const painel = _mobPatFolhaAbrir(
    _mobPatCabFolha(titulo, txt) + '<div class="mpp-parte" data-mpp-slot="' + qual + '"></div>',
    titulo,
    'parte:' + qual,
    true
  );
  const slot = painel && painel.querySelector('[data-mpp-slot]');
  if (!slot) return;
  MOB_PAT_BLOCOS[qual].forEach((id) => {
    const el = document.getElementById(id);
    if (el) slot.appendChild(el);
  });
}

// ── Por que mudou? ─────────────────────────────────────────

/** O gráfico da folha: eixo com números redondos e os meses embaixo. */
function _mobPatGraficoGrande(serie) {
  const W = 350;
  const H = 178;
  const topo = 14;
  const chao = 150;
  if (serie.length < 2) return { svg: '', pts: [] };
  const vals = serie.map((p) => p.total);
  const mx = Math.max(...vals);
  const mn = Math.min(...vals);
  const eixo =
    typeof mpEixoRedondo === 'function' ? mpEixoRedondo(mn, mx) : [mn, (mn + mx) / 2, mx];
  const e0 = Math.min(eixo[0], mn);
  const e2 = Math.max(eixo[2], mx);
  const y = (v) => topo + (1 - (v - e0) / (e2 - e0 || 1)) * (chao - topo);
  const x = (i) => 10 + (i / (vals.length - 1)) * (W - 20);
  const pts = vals.map((v, i) => [x(i), y(v)]);
  const linha = pts
    .map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1))
    .join(' ');
  const fmtEixo = (v) =>
    typeof mpFmtCompacto === 'function' ? mpFmtCompacto(v).replace('R$ ', '') : _mobPatR(v);
  const grade = eixo
    .map(
      (v) =>
        '<line class="mpp-grade" x1="0" x2="' +
        W +
        '" y1="' +
        y(v).toFixed(1) +
        '" y2="' +
        y(v).toFixed(1) +
        '"></line><text class="mpp-eixo-txt" x="0" y="' +
        (y(v) - 4).toFixed(1) +
        '">' +
        _mobEsc(fmtEixo(v)) +
        '</text>'
    )
    .join('');
  const meio = Math.floor((serie.length - 1) / 2);
  const rotulos =
    '<text class="mpp-eixo-txt" x="2" y="' +
    (H - 4) +
    '">' +
    _mobEsc(_mobPatRotuloMes(serie[0])) +
    '</text>' +
    (serie.length > 4
      ? '<text class="mpp-eixo-txt" x="' +
        x(meio).toFixed(1) +
        '" y="' +
        (H - 4) +
        '" text-anchor="middle">' +
        _mobEsc(_mobPatRotuloMes(serie[meio])) +
        '</text>'
      : '') +
    '<text class="mpp-eixo-txt" x="' +
    (W - 2) +
    '" y="' +
    (H - 4) +
    '" text-anchor="end">hoje</text>';
  const ult = pts[pts.length - 1];
  const svg =
    '<svg class="mpp-svg" viewBox="0 0 ' +
    W +
    ' ' +
    H +
    '" aria-hidden="true">' +
    grade +
    '<path class="mpp-area" d="' +
    linha +
    ' L' +
    ult[0].toFixed(1) +
    ' ' +
    chao +
    ' L' +
    pts[0][0].toFixed(1) +
    ' ' +
    chao +
    ' Z"></path><path class="mpp-linha" d="' +
    linha +
    '"></path><line class="mpm-cursor" x1="' +
    ult[0] +
    '" x2="' +
    ult[0] +
    '" y1="' +
    topo +
    '" y2="' +
    chao +
    '"></line>' +
    rotulos +
    '</svg><span class="mpm-ponto" style="left:' +
    ((ult[0] / W) * 100).toFixed(2) +
    '%;top:' +
    ((ult[1] / H) * 100).toFixed(2) +
    '%"></span>';
  return { svg, pts, W, H };
}

function _mobPatTitulo(valor, rotulo, delta) {
  const t = document.getElementById('mpmValor');
  const r = document.getElementById('mpmQuando');
  const dl = document.getElementById('mpmDelta');
  if (t) t.textContent = _mobPatFmt(valor);
  if (r) r.textContent = rotulo;
  if (dl) {
    dl.innerHTML = delta ? delta.html : '';
    dl.className = 'mpm-delta' + (delta ? ' ' + delta.cls : '');
  }
}

function _mobPatDelta(atual, base, desde) {
  if (base == null || !isFinite(base)) return null;
  const dif = atual - base;
  if (Math.abs(dif) < 0.005) return { cls: 'neu', html: 'igual a ' + _mobEsc(desde) };
  const pct = base !== 0 ? (dif / Math.abs(base)) * 100 : null;
  return {
    cls: dif > 0 ? 'pos' : 'neg',
    html:
      (dif > 0 ? '↑ ' : '↓ ') +
      '<b class="valor-mascarado">' +
      _mobEsc(_mobPatFmt(Math.abs(dif))) +
      '</b>' +
      (pct != null ? ' (' + _mobPct(Math.abs(pct)) + ')' : '') +
      ' desde ' +
      _mobEsc(desde),
  };
}

function _mobPatRotuloMes(p) {
  return MOB_MESES_CURTOS[p.mes] + '/' + String(p.ano).slice(2);
}

/**
 * O mês corrente ainda não fechou: o ponto de hoje tem as contas já pagas e
 * não tem o salário que entra depois. Sem dizer isso, dezembro aparecia como
 * "caiu R$ 5.759" — que é só o meio do mês (Dez/2026).
 */
function _mobPatMesAbertoHtml() {
  const s = _mobPat.serie || [];
  const m1 = s.length > 1 && typeof mpMudancaDoMes === 'function' ? mpMudancaDoMes(s, 1) : null;
  if (!m1) return '';
  const h = new Date();
  let entra = 0;
  let sai = 0;
  (typeof transacoes !== 'undefined' ? transacoes : []).forEach((t) => {
    if (t.mes !== h.getMonth() || t.ano !== h.getFullYear() || t.pago) return;
    const v = Number(t.valor) || 0;
    if (t.categoria === 'receita') entra += v;
    else if (/^despesa_|^cartao_credito$/.test(t.categoria)) sai += v;
  });
  const mes = MOB_PAT_MESES_LONGOS[h.getMonth()];
  let txt =
    'Só em ' +
    mes +
    ', até hoje: <b class="valor-mascarado ' +
    (m1.total > 0.5 ? 'pos' : m1.total < -0.5 ? 'neg' : 'neu') +
    '">' +
    _mobEsc(_mobPatS(m1.total)) +
    '</b>.';
  if (entra > 0.005 || sai > 0.005) {
    const partes = [];
    if (entra > 0.005)
      partes.push('entrar <b class="valor-mascarado">' + _mobEsc(_mobPatR(entra)) + '</b>');
    if (sai > 0.005)
      partes.push('sair <b class="valor-mascarado">' + _mobEsc(_mobPatR(sai)) + '</b>');
    txt += ' O mês ainda não fechou: falta ' + partes.join(' e ') + ' do que está lançado.';
  }
  return (
    '<div class="mpp-mes"><p>' +
    txt +
    '</p><button type="button" class="mi-link" onclick="mobPatVerMes()">Ver o mês <i class="ph ph-caret-right" aria-hidden="true"></i></button></div>'
  );
}

function mobPatVerMes() {
  mobFolhaFechar();
  mobIrPara('controle');
  if (typeof linIrPara === 'function') linIrPara('extrato');
}

function _mobPatDegrau(sinal, rotulo, valor, cls, forte) {
  return (
    '<div class="mpp-degrau' +
    (forte ? ' forte' : '') +
    '"><span class="mpp-degrau-s" aria-hidden="true">' +
    sinal +
    '</span><span>' +
    rotulo +
    '</span><b class="valor-mascarado' +
    (cls ? ' ' + cls : '') +
    '">' +
    _mobEsc(valor) +
    '</b></div>'
  );
}

/** Folha "Por que mudou?": o gráfico grande, a escada e o mês aberto. */
function mobPatMudou() {
  const serie = _mobPatSerieVisivel();
  const m =
    serie.length > 1 && typeof mpMudancaDoMes === 'function'
      ? mpMudancaDoMes(_mobPat.serie, serie.length - 1)
      : null;
  const seg =
    '<div class="pg-seg mpp-seg" role="group" aria-label="Período">' +
    MOB_PAT_PERIODOS.map(
      (p) =>
        '<button type="button" aria-pressed="' +
        (_mobPat.periodo === p[0]) +
        '" onclick="mobPatPeriodo(' +
        p[0] +
        ')">' +
        p[1] +
        '</button>'
    ).join('') +
    '</div>';
  if (!m) {
    _mobPatFolhaAbrir(
      _mobPatCabFolha('Por que mudou?', 'Ainda não há um mês fechado para comparar.') + seg,
      'Por que mudou?',
      'mudou'
    );
    return;
  }
  const g = _mobPatGraficoGrande(serie);
  const rot = _mobPatRotuloPeriodo(serie);
  const frase =
    rot.charAt(0).toUpperCase() +
    rot.slice(1) +
    ', o que você tem foi de <b class="valor-mascarado">' +
    _mobEsc(_mobPatR(m.de.total)) +
    '</b> para <b class="valor-mascarado">' +
    _mobEsc(_mobPatR(m.ate.total)) +
    '</b>.' +
    (Number(_mobPat.dados && _mobPat.dados.divida) > 0.005
      ? ' É o que você tem, sem tirar as dívidas: o app não guarda quanto você devia em cada mês.'
      : '');
  const sinal = (v) => (v < -0.005 ? '−' : '+');
  const cls = (v) => (v > 0.005 ? 'pos' : v < -0.005 ? 'neg' : '');
  const fmtAbs = (v) => _mobPatFmt(Math.abs(v));
  const degraus =
    _mobPatDegrau('·', 'Em ' + _mobPatRotuloMes(m.de) + ', você tinha', _mobPatFmt(m.de.total)) +
    _mobPatDegrau(
      sinal(m.contas),
      m.contas < -0.005 ? 'saiu das contas mais do que entrou' : 'sobrou nas contas',
      fmtAbs(m.contas),
      cls(m.contas)
    ) +
    _mobPatDegrau(
      sinal(m.valorizacao),
      m.valorizacao < -0.005 ? 'os investimentos perderam' : 'rendeu nos investimentos',
      fmtAbs(m.valorizacao),
      cls(m.valorizacao)
    ) +
    (Math.abs(m.bens) > 0.005
      ? _mobPatDegrau(sinal(m.bens), 'os bens mudaram de valor', fmtAbs(m.bens), cls(m.bens))
      : '') +
    _mobPatDegrau('=', 'hoje', _mobPatFmt(m.ate.total), '', true);
  const html =
    _mobPatCabFolha('Por que mudou?') +
    seg +
    '<p class="mf-txt mpp-mudou-frase">' +
    frase +
    '</p>' +
    (g.svg
      ? '<div class="mpp-graf-caixa"><p class="mpp-leitura" aria-live="polite"><span id="mpmQuando"></span> <b id="mpmValor" class="valor-mascarado"></b> <span id="mpmDelta" class="mpm-delta"></span></p><div class="mpp-graf" id="mpmGraf" role="img" aria-label="Evolução do que você tem: arraste para ver cada mês">' +
        g.svg +
        '</div></div>'
      : '') +
    '<div class="mpp-escada">' +
    degraus +
    '</div>' +
    _mobPatMesAbertoHtml();
  _mobPatFolhaAbrir(html, 'Por que mudou?', 'mudou');
  _mobPatTitulo(m.ate.total, 'Hoje:', null);
  if (g.svg) _mobPatLigarScrub(serie, g, m.ate.total, 'Hoje:', null);
}

/** Arrastar o dedo no gráfico mostra o patrimônio de cada mês acima dele. */
function _mobPatLigarScrub(serie, g, total, quando, delta) {
  const caixa = document.getElementById('mpmGraf');
  if (!caixa) return;
  const cursor = caixa.querySelector('.mpm-cursor');
  const ponto = caixa.querySelector('.mpm-ponto');
  const mover = (ev) => {
    const r = caixa.getBoundingClientRect();
    if (!r.width) return;
    const x = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
    const i = Math.round(x * (serie.length - 1));
    const p = g.pts[i];
    caixa.classList.add('ativo');
    if (cursor) {
      cursor.setAttribute('x1', p[0]);
      cursor.setAttribute('x2', p[0]);
    }
    if (ponto) {
      ponto.style.left = ((p[0] / g.W) * 100).toFixed(2) + '%';
      ponto.style.top = ((p[1] / g.H) * 100).toFixed(2) + '%';
    }
    const ant = i > 0 ? serie[i - 1] : null;
    _mobPatTitulo(
      serie[i].total,
      i === serie.length - 1 ? 'Hoje:' : 'Fim de ' + _mobPatRotuloMes(serie[i]) + ':',
      ant ? _mobPatDelta(serie[i].total, ant.total, _mobPatRotuloMes(ant)) : null
    );
  };
  const soltar = () => {
    caixa.classList.remove('ativo');
    const p = g.pts[g.pts.length - 1];
    if (cursor) {
      cursor.setAttribute('x1', p[0]);
      cursor.setAttribute('x2', p[0]);
    }
    if (ponto) {
      ponto.style.left = ((p[0] / g.W) * 100).toFixed(2) + '%';
      ponto.style.top = ((p[1] / g.H) * 100).toFixed(2) + '%';
    }
    _mobPatTitulo(total, quando, delta);
  };
  caixa.addEventListener('pointerdown', (e) => {
    if (caixa.setPointerCapture) caixa.setPointerCapture(e.pointerId);
    mover(e);
  });
  caixa.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || caixa.classList.contains('ativo')) mover(e);
  });
  caixa.addEventListener('pointerup', soltar);
  caixa.addEventListener('pointercancel', soltar);
  caixa.addEventListener('pointerleave', soltar);
}

// ── O que você deve? ───────────────────────────────────────

/** As dívidas de hoje (mpDividas), com o bem e se a parcela está lançada. */
function _mobPatDividas() {
  const d = _mobPat.dados || {};
  const dv = d.dividas || { bens: [], cartoes: [], total: Number(d.divida) || 0 };
  const bens = (dv.bens || [])
    .map((x) => {
      const b = typeof obterBem === 'function' ? obterBem(x.bemId) : null;
      return Object.assign({}, x, {
        bem: b,
        fin: b && b.financiamento,
        fora: b && typeof bemParcelaFora === 'function' ? bemParcelaFora(b) : null,
      });
    })
    .sort((a, b) => b.valor - a.valor);
  return {
    total: Number(dv.total) || 0,
    bens,
    cartoes: dv.cartoes || [],
    avisos: bens.filter((x) => x.fora).length,
  };
}

function _mobPatTaxa(fin) {
  const i =
    typeof finResolverTaxa === 'function'
      ? finResolverTaxa(fin).taxaMensal
      : Number(fin && fin.taxaMensal) || 0;
  return i > 0 ? (i * 100).toFixed(2).replace('.', ',') + '% ao mês' : '';
}

function mobPatDeve() {
  const dv = _mobPatDividas();
  if (dv.total <= 0.005) {
    _mobPatFolhaAbrir(
      _mobPatCabFolha(
        'O que você deve?',
        'Nada: nenhum financiamento e nenhuma fatura em aberto. Um financiamento entra aqui quando você o informa no cadastro do bem.'
      ) + '<button type="button" class="mf-btn2" onclick="mobFolhaFechar()">Pronto</button>',
      'O que você deve?',
      'deve'
    );
    return;
  }
  const maior = dv.bens[0];
  let frase = '<b class="valor-mascarado">' + _mobEsc(_mobPatR(dv.total)) + '</b>.';
  if (maior && maior.bem) {
    const fim = maior.fin ? bemQuitacao(maior.fin.parcelasRestantes) : null;
    const parte = maior.valor / dv.total;
    if (parte >= 0.5)
      frase +=
        (parte >= 0.8 ? ' Quase tudo é ' : ' A maior parte é ') +
        'o financiamento de ' +
        _mobEsc(maior.bem.nome) +
        (fim ? ', que acaba em ' + _mobPatMesCurto(fim) : '') +
        '.';
  }
  const linhas = dv.bens
    .map((x) => {
      const n = x.fin ? Math.round(Number(x.fin.parcelasRestantes) || 0) : 0;
      const parcela =
        x.fin && typeof bemParcelaDoContrato === 'function' ? bemParcelaDoContrato(x.fin) : 0;
      const sub = [
        n && parcela > 0
          ? n + (n === 1 ? ' parcela de ' : ' parcelas de ') + _mobPatR(parcela)
          : '',
        x.fin ? _mobPatTaxa(x.fin) : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const id = _mobEsc(String(x.bemId));
      return (
        '<button type="button" class="mpp-lin" data-bem="' +
        id +
        '" onclick="mobPatBem(this.dataset.bem)"><span class="mpp-lin-nm"><b>' +
        _mobEsc(x.nome) +
        '</b><small>' +
        _mobEsc(sub) +
        '</small></span><span class="mpp-lin-vl valor-mascarado">' +
        _mobEsc(_mobPatFmt(x.valor)) +
        '</span><i class="ph ph-caret-right" aria-hidden="true"></i></button>' +
        (n > 0
          ? '<button type="button" class="ln-bt mpp-bt-larga" data-bem="' +
            id +
            '" onclick="mobPatCarro(this.dataset.bem)">E se eu adiantar?</button>'
          : '')
      );
    })
    .join('');
  const faturas = dv.cartoes
    .map(
      (c) =>
        '<button type="button" class="mpp-lin" data-cartao="' +
        _mobEsc(String(c.cartaoId)) +
        '" onclick="mobPatFatura(this.dataset.cartao)"><span class="mpp-lin-nm"><b>Fatura · ' +
        _mobEsc(c.nome) +
        '</b><small>em aberto</small></span><span class="mpp-lin-vl valor-mascarado">' +
        _mobEsc(_mobPatFmt(c.valor)) +
        '</span><i class="ph ph-caret-right" aria-hidden="true"></i></button>'
    )
    .join('');
  const avisos = dv.bens
    .filter((x) => x.fora)
    .map(
      (x) =>
        '<div class="mpp-sug"><p><b>A parcela de ' +
        _mobEsc(_mobPatR(x.fora.parcela)) +
        ' de ' +
        _mobEsc(x.bem.nome) +
        ' não está nos lançamentos.</b> Sem ela, Próximos meses mostra sobra a mais.</p><button type="button" class="ln-bt" data-bem="' +
        _mobEsc(String(x.bemId)) +
        '" onclick="mobPatLancarParcela(this.dataset.bem)">Lançar como conta fixa</button></div>'
    )
    .join('');
  _mobPatFolhaAbrir(
    _mobPatCabFolha('O que você deve?', frase) +
      '<div class="mpp-lista">' +
      linhas +
      faturas +
      '</div>' +
      avisos,
    'O que você deve?',
    'deve'
  );
}

function mobPatBem(id) {
  mobFolhaFechar();
  if (typeof bemPainelAbrir === 'function') bemPainelAbrir(id);
}

function mobPatFatura(id) {
  mobFolhaFechar();
  if (typeof abrirFaturas === 'function') abrirFaturas(id, 'atual');
}

// ── E se eu adiantar? ──────────────────────────────────────

/** 2, 5 e 10 mil para uma dívida de 21 mil: valores redondos até ~60% do saldo. */
function _mobPatValoresAntecipar(sd) {
  const base = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000];
  let v = base.filter((x) => x <= sd * 0.6);
  if (v.length > 3) v = v.slice(-3);
  if (!v.length) v = [Math.max(100, Math.round((sd * 0.5) / 100) * 100)];
  return v;
}

function _mobPatCarroAlvo(bemId) {
  const dv = _mobPatDividas();
  const lista = dv.bens.filter((x) => x.fin && Number(x.fin.parcelasRestantes) > 0);
  return bemId ? lista.find((x) => String(x.bemId) === String(bemId)) : lista[0];
}

/** Quanto os investimentos renderam por mês nos últimos 12 meses (ou null). */
function _mobPatRendimentoMensal() {
  const s = _mobPat.serie || [];
  if (s.length < 13 || typeof mpMudancaDoMes !== 'function') return null;
  const m = mpMudancaDoMes(s, 12);
  if (!m) return null;
  const medio = (m.de.investido + m.ate.investido) / 2;
  if (!(medio > 1000)) return null;
  const ano = m.valorizacao / medio;
  if (ano <= -1) return null;
  return Math.pow(1 + ano, 1 / 12) - 1;
}

function _mobPatCarroResHtml(alvo) {
  const c = _mobPat.carro;
  const fin = alvo.fin;
  const sd = Number(fin.saldoDevedor) || 0;
  const n = Math.round(Number(fin.parcelasRestantes) || 0);
  const sim =
    c.extra > 0 && typeof finSimularAmortizacao === 'function'
      ? finSimularAmortizacao(fin, Math.min(c.extra, sd))
      : null;
  if (!sim) return '<p class="mf-txt">Escolha quanto adiantar.</p>';
  const kv = (r, v) => '<div class="mpp-kv"><span>' + r + '</span><span>' + v + '</span></div>';
  const fimAntes = bemQuitacao(n);
  let res = '';
  if (sim.quitou) {
    res =
      kv('Quita o financiamento', '<b>hoje</b>') +
      kv(
        'Juros que deixa de pagar',
        '<b class="pos valor-mascarado">≈ ' + _mobEsc(_mobPatR(sim.jurosAtuais)) + '</b>'
      );
  } else if (c.modo === 'prazo') {
    const fim = bemQuitacao(sim.prazo.parcelas);
    const antes = sim.prazo.parcelasReduzidas;
    res =
      kv(
        'Acaba em',
        '<b>' +
          (fim ? _mobPatMesCurto(fim) : '—') +
          '</b>' +
          (antes > 0 ? ', ' + antes + (antes === 1 ? ' mês antes' : ' meses antes') : '')
      ) +
      kv('Parcelas que faltam', '<b>' + sim.prazo.parcelas + '</b>, eram ' + n) +
      kv(
        'Juros que deixa de pagar',
        '<b class="pos valor-mascarado">≈ ' + _mobEsc(_mobPatR(sim.prazo.economia)) + '</b>'
      );
  } else {
    res =
      kv(
        'Parcela nova',
        '<b class="valor-mascarado">' +
          _mobEsc(_mobPatFmt(sim.parcela.novaParcela)) +
          '</b>, era ' +
          _mobEsc(_mobPatR(bemParcelaDoContrato(fin)))
      ) +
      kv('Acaba em', '<b>' + (fimAntes ? _mobPatMesCurto(fimAntes) : '—') + '</b>, igual') +
      kv(
        'Juros que deixa de pagar',
        '<b class="pos valor-mascarado">≈ ' + _mobEsc(_mobPatR(sim.parcela.economia)) + '</b>'
      );
  }
  // De onde sai e o que isso faz com a reserva.
  let efeito = '';
  const contas = typeof contasComSaldo === 'function' ? contasComSaldo() : [];
  const sel = contas.find((x) => x.conta.id === c.contaId);
  if (sel) {
    efeito =
      'Sai de ' +
      _mobEsc(sel.conta.nome) +
      ', que fica com <b class="valor-mascarado">' +
      _mobEsc(_mobPatR(sel.saldo - Math.min(c.extra, sd))) +
      '</b>.';
    const f = (_mobPat.dados && _mobPat.dados.folego) || {};
    const saldoParte = (f.reservaPartes || []).find((p) => p.chave === 'saldo' && p.conta);
    if (saldoParte && f.custoMedio > 0 && f.reservaMeses != null) {
      const novo =
        (f.reservaValor - Math.min(Math.min(c.extra, sd), saldoParte.valor)) / f.custoMedio;
      efeito +=
        ' A reserva cai de ' +
        _mobPatMeses(f.reservaMeses) +
        ' para ' +
        _mobPatMeses(Math.max(0, novo)) +
        '.';
    }
  }
  const rend = _mobPatRendimentoMensal();
  const i = Number(fin.taxaMensal) || 0;
  const comparar =
    rend != null && i > 0
      ? '<p class="mpp-nota">Para comparar: o financiamento cobra ' +
        (i * 100).toFixed(2).replace('.', ',') +
        '% ao mês; seus investimentos renderam ' +
        (rend * 100).toFixed(2).replace('.', ',') +
        '% ao mês nos últimos 12 meses.</p>'
      : '';
  return (
    '<div class="mpp-res">' +
    res +
    '</div>' +
    (efeito ? '<p class="mf-txt">' + efeito + '</p>' : '') +
    comparar
  );
}

function _mobPatCarroBotao() {
  const c = _mobPat.carro;
  return c.extra > 0 ? 'Registrar antecipação de ' + _mobPatR(c.extra) : 'Registrar antecipação';
}

/** Folha "E se eu adiantar?": a simulação do painel do bem, com o efeito no caixa. */
function mobPatCarro(bemId) {
  const alvo = _mobPatCarroAlvo(bemId);
  if (!alvo) return mobPatDeve();
  const c = _mobPat.carro;
  if (String(c.bemId) !== String(alvo.bemId)) {
    c.bemId = alvo.bemId;
    c.extra = 0;
    c.modo = 'prazo';
    c.outro = false;
    c.contaId = null;
  }
  const fin = alvo.fin;
  const sd = Number(fin.saldoDevedor) || 0;
  const n = Math.round(Number(fin.parcelasRestantes) || 0);
  const vals = _mobPatValoresAntecipar(sd);
  if (!(c.extra > 0) && !c.outro) c.extra = vals[Math.min(1, vals.length - 1)];
  const contas = typeof contasComSaldo === 'function' ? contasComSaldo() : [];
  if (!c.contaId && contas.length) c.contaId = contas[0].conta.id;
  const fim = bemQuitacao(n);
  const parcela = typeof bemParcelaDoContrato === 'function' ? bemParcelaDoContrato(fin) : 0;
  const txt =
    'Você deve <b class="valor-mascarado">' +
    _mobEsc(_mobPatR(sd)) +
    '</b> de ' +
    _mobEsc(alvo.bem ? alvo.bem.nome : 'financiamento') +
    '. Faltam ' +
    n +
    (n === 1 ? ' parcela' : ' parcelas') +
    (parcela > 0 ? ' de ' + _mobEsc(_mobPatR(parcela)) : '') +
    (fim ? ', a última em ' + _mobPatMesCurto(fim) : '') +
    '.';
  const chips =
    '<div class="mpp-vals" role="group" aria-label="Quanto adiantar">' +
    vals
      .map(
        (v) =>
          '<button type="button" aria-pressed="' +
          (!c.outro && c.extra === v) +
          '" onclick="mobPatCarroValor(' +
          v +
          ')">' +
          _mobEsc(_mobPatR(v)) +
          '</button>'
      )
      .join('') +
    '<button type="button" aria-pressed="' +
    c.outro +
    '" onclick="mobPatCarroOutro()">Outro</button></div>';
  const campo = c.outro
    ? '<label class="mf-campo">Quanto<span class="mf-campo-caixa"><span>R$</span><input type="text" inputmode="decimal" id="mppCarroValor" autocomplete="off" value="' +
      (c.extra > 0 ? _mobEsc(c.extra.toLocaleString('pt-BR', { minimumFractionDigits: 2 })) : '') +
      '" oninput="mobPatCarroDigitar(this.value)"></span></label>'
    : '';
  const seg =
    '<div class="pg-seg mpp-seg" role="group" aria-label="O que diminuir"><button type="button" aria-pressed="' +
    (c.modo === 'prazo') +
    '" onclick="mobPatCarroModo(\'prazo\')">Menos parcelas</button><button type="button" aria-pressed="' +
    (c.modo === 'parcela') +
    '" onclick="mobPatCarroModo(\'parcela\')">Parcela menor</button></div>';
  const conta = contas.length
    ? '<label class="mf-campo">Sai de<select onchange="mobPatCarroConta(this.value)">' +
      contas
        .map(
          (x) =>
            '<option value="' +
            _mobEsc(x.conta.id) +
            '"' +
            (x.conta.id === c.contaId ? ' selected' : '') +
            '>' +
            _mobEsc(x.conta.nome + ' · saldo ' + _mobPatFmt(x.saldo)) +
            '</option>'
        )
        .join('') +
      '</select></label>'
    : '';
  const html =
    _mobPatCabFolha('E se eu adiantar?', txt) +
    chips +
    campo +
    seg +
    conta +
    '<div id="mppCarroRes" class="mpp-carro-res">' +
    _mobPatCarroResHtml(alvo) +
    '</div><p class="mpp-nota">Estimativa pela taxa do contrato. O valor exato vem do banco.</p>' +
    '<button type="button" class="mf-btn1" id="mppCarroBtn" onclick="mobPatCarroRegistrar()"' +
    (c.extra > 0 ? '' : ' disabled') +
    '>' +
    _mobEsc(_mobPatCarroBotao()) +
    '</button><button type="button" class="mf-btn2" onclick="mobPatDeve()">Voltar</button>';
  const painel = _mobPatFolhaAbrir(html, 'E se eu adiantar?', 'carro');
  if (c.outro && painel) {
    const inp = painel.querySelector('#mppCarroValor');
    if (inp && document.activeElement !== inp) setTimeout(() => inp.focus(), 60);
  }
}

function mobPatCarroValor(v) {
  _mobPat.carro.extra = Number(v) || 0;
  _mobPat.carro.outro = false;
  mobPatCarro(_mobPat.carro.bemId);
}

function mobPatCarroOutro() {
  _mobPat.carro.outro = true;
  _mobPat.carro.extra = 0;
  mobPatCarro(_mobPat.carro.bemId);
}

function mobPatCarroModo(m) {
  _mobPat.carro.modo = m === 'parcela' ? 'parcela' : 'prazo';
  mobPatCarro(_mobPat.carro.bemId);
}

/** Só o resultado e o botão mudam enquanto se digita (o campo não perde o foco). */
function _mobPatCarroAtualizar() {
  const alvo = _mobPatCarroAlvo(_mobPat.carro.bemId);
  const res = document.getElementById('mppCarroRes');
  const bt = document.getElementById('mppCarroBtn');
  if (alvo && res) res.innerHTML = _mobPatCarroResHtml(alvo);
  if (bt) {
    bt.textContent = _mobPatCarroBotao();
    bt.disabled = !(_mobPat.carro.extra > 0);
  }
}

function mobPatCarroDigitar(txt) {
  const v = typeof parseBRL === 'function' ? parseBRL(txt) : Number(String(txt).replace(',', '.'));
  _mobPat.carro.extra = v > 0 ? v : 0;
  _mobPatCarroAtualizar();
}

function mobPatCarroConta(id) {
  _mobPat.carro.contaId = id || null;
  _mobPatCarroAtualizar();
}

function mobPatCarroRegistrar() {
  const c = _mobPat.carro;
  if (!(c.extra > 0) || typeof bemRegistrarAntecipacao !== 'function') return;
  const id = c.bemId;
  const r = bemRegistrarAntecipacao(id, c.extra, c.modo, c.contaId);
  if (!r) {
    if (typeof mostrarToast === 'function')
      mostrarToast('Não deu para registrar a antecipação.', 'erro');
    return;
  }
  c.extra = 0;
  c.outro = false;
  mobFolhaFechar();
  if (typeof bemAntecipacaoRegistrada === 'function') bemAntecipacaoRegistrada(id, r, null);
}

// ── Lançar a parcela como conta fixa ───────────────────────

function mobPatLancarParcela(bemId) {
  const b = typeof obterBem === 'function' ? obterBem(bemId) : null;
  const fora = b && typeof bemParcelaFora === 'function' ? bemParcelaFora(b) : null;
  if (!fora) return mobPatDeve();
  _mobPat.lancar.bemId = bemId;
  const h = new Date();
  const ini = new Date(h.getFullYear(), h.getMonth() + 1, 1);
  const fim = bemQuitacao(fora.parcelas);
  const contas = typeof contasComSaldo === 'function' ? contasComSaldo() : [];
  const todas = typeof contasAtivas === 'function' ? contasAtivas() : [];
  const padrao = contas.length ? contas[0].conta.id : todas.length ? todas[0].id : '';
  const campoConta = todas.length
    ? '<label class="mf-campo">Sai de<select id="mppLancConta">' +
      todas
        .map(
          (c) =>
            '<option value="' +
            _mobEsc(c.id) +
            '"' +
            (c.id === padrao ? ' selected' : '') +
            '>' +
            _mobEsc(c.nome) +
            '</option>'
        )
        .join('') +
      '</select></label>'
    : '<label class="mf-campo">Banco<input type="text" id="mppLancBanco" data-sem-foco autocomplete="off" placeholder="Ex.: Itaú"></label>';
  const n = fora.parcelas;
  const html =
    _mobPatCabFolha(
      'Lançar a parcela',
      n +
        (n === 1 ? ' parcela' : ' parcelas') +
        ' de <b class="valor-mascarado">' +
        _mobEsc(_mobPatFmt(fora.parcela)) +
        '</b>, uma por mês, de ' +
        _mobPatMesCurto(ini) +
        (fim && n > 1 ? ' a ' + _mobPatMesCurto(fim) : '') +
        '. Entram nas contas fixas e em Próximos meses.'
    ) +
    '<label class="mf-campo">Vence todo dia<input type="number" id="mppLancDia" data-sem-foco min="1" max="31" step="1" inputmode="numeric" value="10"></label>' +
    campoConta +
    '<button type="button" class="mf-btn1" onclick="mobPatLancarParcelaConfirmar()">Lançar ' +
    n +
    (n === 1 ? ' parcela' : ' parcelas') +
    '</button><button type="button" class="mf-btn2" onclick="mobPatDeve()">Voltar</button>';
  _mobPatFolhaAbrir(html, 'Lançar a parcela', 'lancar');
}

function mobPatLancarParcelaConfirmar() {
  const id = _mobPat.lancar.bemId;
  const dia = Number((document.getElementById('mppLancDia') || {}).value) || 10;
  const contaId = (document.getElementById('mppLancConta') || {}).value || '';
  const banco = ((document.getElementById('mppLancBanco') || {}).value || '').trim();
  if (!contaId && !banco) {
    if (typeof mostrarToast === 'function')
      mostrarToast('Diga de qual banco sai a parcela.', 'erro');
    return;
  }
  const r =
    typeof bemLancarParcelas === 'function'
      ? bemLancarParcelas(id, { dia: dia, contaId: contaId, banco: banco })
      : null;
  if (!r) {
    if (typeof mostrarToast === 'function')
      mostrarToast('Não deu para lançar as parcelas.', 'erro');
    return;
  }
  mobFolhaFechar();
  const redesenhar = () => {
    if (typeof renderMeuPatrimonio === 'function') renderMeuPatrimonio(true);
    if (typeof atualizarTelaControle === 'function') atualizarTelaControle();
  };
  redesenhar();
  const msg =
    r.ids.length +
    (r.ids.length === 1 ? ' parcela lançada' : ' parcelas lançadas') +
    ' como conta fixa.';
  const desfazer = () => {
    if (typeof bemDesfazerLancarParcelas === 'function') bemDesfazerLancarParcelas(id, r.grupoId);
    redesenhar();
    if (typeof mostrarToast === 'function') mostrarToast('Parcelas retiradas.', 'sucesso');
  };
  if (typeof mostrarToastDesfazer === 'function') mostrarToastDesfazer(msg, desfazer, 9000);
  else if (typeof mostrarToast === 'function') mostrarToast(msg, 'sucesso');
}

// ── Aguenta um imprevisto? ─────────────────────────────────

/** Mês em que a sobra lançada, somada mês a mês, cobre `falta` (ou null). */
function _mobPatChegaEm(falta) {
  const a = _mobPatAno();
  if (!a) return null;
  let acc = 0;
  for (let i = 0; i < a.serie.length; i++) {
    const x = a.serie[i];
    if (x.vazio) continue;
    acc += x.sobra;
    if (acc >= falta) return _mobPatMesCurto(new Date(x.ano, x.mes, 1));
  }
  return null;
}

function mobPatReserva() {
  const d = _mobPat.dados;
  if (!d) return;
  const f = d.folego || {};
  const negativas = (d.instituicoes || []).filter((x) => !x.reconciliar && x.caixa < -0.005);
  const partes = (f.reservaPartes || []).map((p) =>
    p.chave === 'saldo' && negativas.length
      ? Object.assign({}, p, {
          sub:
            '<span class="mpp-amb">' + _mobEsc(negativas[0].nome) + ' no negativo:</span> confira',
        })
      : p
  );
  const escolha =
    '<h4 class="mpp-h4">O que conta como reserva?</h4>' +
    (typeof mpReservaEscolhaHtml === 'function' ? mpReservaEscolhaHtml(partes, 'mpp-rv') : '');
  const disp =
    f.disponivel != null
      ? '<p class="mpp-nota">Tudo o que sai em até 1 dia soma <b class="valor-mascarado">' +
        _mobEsc(_mobPatR(f.disponivel)) +
        '</b>' +
        (f.pctDisponivel != null ? ' (' + Math.round(f.pctDisponivel) + '% do que você tem)' : '') +
        '.</p>'
      : '';
  if (f.reservaMeses == null) {
    _mobPatFolhaAbrir(
      _mobPatCabFolha(
        'Aguenta um imprevisto?',
        'Lance seus gastos por alguns meses: com eles o app sabe quanto custa o seu mês e diz por quanto tempo a reserva segura.'
      ) +
        escolha +
        disp +
        '<button type="button" class="mf-btn2" onclick="mobFolhaFechar()">Pronto</button>',
      'Aguenta um imprevisto?',
      'reserva'
    );
    return;
  }
  const meta = MOB_PAT_META_RESERVA;
  const falta = Math.max(0, meta * f.custoMedio - f.reservaValor);
  const chega = falta > 0.5 ? _mobPatChegaEm(falta) : null;
  const pct = Math.max(0, Math.min(100, (f.reservaMeses / meta) * 100));
  const html =
    _mobPatCabFolha('Aguenta um imprevisto?') +
    '<p class="mpp-grande">Por <b>' +
    _mobPatMeses(f.reservaMeses) +
    '</b> do seu custo médio, de <span class="valor-mascarado">' +
    _mobEsc(_mobPatR(f.custoMedio)) +
    '</span> por mês.</p>' +
    '<div><div class="mpp-medidor" role="img" aria-label="' +
    _mobPatMeses(f.reservaMeses) +
    ' de ' +
    meta +
    ' meses"><span style="width:' +
    pct.toFixed(1) +
    '%"></span></div><div class="mpp-medidor-eixo"><span>0</span><span>' +
    meta +
    ' meses</span></div></div>' +
    '<p class="mf-txt">' +
    (falta > 0.5
      ? 'Faltam <b class="valor-mascarado">' +
        _mobEsc(_mobPatR(falta)) +
        '</b> para ' +
        meta +
        ' meses.' +
        (chega ? ' Se a sobra dos próximos meses for para a reserva, chega em ' + chega + '.' : '')
      : 'Passa de ' +
        meta +
        ' meses: o que você guardar daqui em diante pode ir para um sonho ou para investimentos.') +
    '</p>' +
    escolha +
    disp +
    (falta > 0.5
      ? '<button type="button" class="mf-btn1" onclick="mobPatReservaSonho()">Guardar como sonho</button>'
      : '') +
    '<button type="button" class="mf-btn2" onclick="mobFolhaFechar()">Pronto</button>';
  _mobPatFolhaAbrir(html, 'Aguenta um imprevisto?', 'reserva');
}

/** "Guardar como sonho": o cadastro de sonho já com o nome, o valor e o prazo. */
function mobPatReservaSonho() {
  const f = (_mobPat.dados && _mobPat.dados.folego) || {};
  const falta = Math.max(0, MOB_PAT_META_RESERVA * (f.custoMedio || 0) - (f.reservaValor || 0));
  if (!(falta > 0) || typeof abrirCadastroSonho !== 'function') return;
  mobFolhaFechar();
  abrirCadastroSonho();
  const nome = document.getElementById('sonhoNome');
  if (nome) nome.value = 'Reserva de emergência';
  const valor = document.getElementById('sonhoValorTotal');
  if (valor && typeof setValorBRLInput === 'function')
    setValorBRLInput(valor, Math.ceil(falta / 100) * 100);
  const cat = document.getElementById('sonhoCategoria');
  if (cat) cat.value = 'reserva';
  if (typeof mobSonhoIrPasso === 'function') mobSonhoIrPasso(1);
}

// ── E daqui a um ano? ──────────────────────────────────────

/**
 * Os 12 meses depois deste, como estão lançados: a sobra de cada um (a mesma
 * conta de Próximos meses — pgProxSerie, com o dia a dia estimado quando ela
 * estima) e o que vai para investimentos e sonhos. Sem rendimento: o que
 * render é promessa, não lançamento. null quando não há nada lançado à frente.
 */
function _mobPatAno() {
  if (typeof calcularResumoMes !== 'function') return null;
  const h = new Date();
  const meses = [];
  for (let k = 0; k <= 12; k++) {
    const dt = new Date(h.getFullYear(), h.getMonth() + k, 1);
    const r = calcularResumoMes(dt.getMonth(), dt.getFullYear());
    meses.push({
      mes: dt.getMonth(),
      ano: dt.getFullYear(),
      receita: r.receita,
      resgate: r.resgate,
      despesas: r.despFixa + r.despVar + r.cartao,
      invFixo: r.invFixo,
      invVar: r.invVar,
      sonho: r.sonho,
    });
  }
  let serie;
  let contouDia = false;
  if (typeof pgProxSerie === 'function' && typeof pgTransacoes === 'function') {
    const normal =
      typeof pgNormal === 'function'
        ? pgNormal(pgTransacoes(), meses[0].mes, meses[0].ano, 6)
        : { qtd: 0, dia: 0 };
    contouDia = typeof pgContarDia === 'function' && pgContarDia() && normal.qtd > 0;
    serie = pgProxSerie(meses, pgTransacoes(), {
      idxHoje: 0,
      contarDia: contouDia,
      normalDia: normal.dia,
    });
  } else {
    serie = meses.map((m, i) => {
      const entra = m.receita + m.resgate;
      const guardar = m.invFixo + m.invVar + m.sonho;
      return {
        mes: m.mes,
        ano: m.ano,
        entra,
        guardar,
        estimado: 0,
        vazio: i > 0 && entra <= 0.005 && m.despesas <= 0.005 && guardar <= 0.005,
        sobra: entra - m.despesas - guardar,
      };
    });
  }
  const futuros = serie.slice(1);
  const cheios = futuros.filter((x) => !x.vazio);
  if (!cheios.length) return null;
  const ult = cheios[cheios.length - 1];
  return {
    serie: futuros,
    meses: cheios.length,
    sobra: cheios.reduce((a, x) => a + x.sobra, 0),
    guardado: cheios.reduce((a, x) => a + x.guardar, 0),
    estimado: cheios.reduce((a, x) => a + (x.estimado || 0), 0),
    contouDia,
    ate: _mobPatMesCurto(new Date(ult.ano, ult.mes, 1)),
    fim: _mobPatMesCurto(
      new Date(futuros[futuros.length - 1].ano, futuros[futuros.length - 1].mes, 1)
    ),
  };
}

function mobPatAno() {
  const a = _mobPatAno();
  const dv = _mobPatDividas();
  const kv = (r, v, cls) =>
    '<div class="mpp-kv"><span>' +
    r +
    '</span><b class="valor-mascarado' +
    (cls ? ' ' + cls : '') +
    '">' +
    v +
    '</b></div>';
  if (!a) {
    _mobPatFolhaAbrir(
      _mobPatCabFolha(
        'E daqui a um ano?',
        'Ainda não há nada lançado para os próximos meses. Lance o salário e as contas que se repetem (com "todo mês") e esta conta aparece.'
      ) + '<button type="button" class="mf-btn2" onclick="mobFolhaFechar()">Pronto</button>',
      'E daqui a um ano?',
      'ano'
    );
    return;
  }
  // A dívida dos financiamentos daqui a 12 meses, pagando as parcelas normais.
  const fin = dv.bens.filter((x) => x.fin);
  const hoje = fin.reduce((s, x) => s + (Number(x.fin.saldoDevedor) || 0), 0);
  const depois =
    typeof finSaldoDepois === 'function'
      ? fin.reduce((s, x) => s + finSaldoDepois(x.fin, 12), 0)
      : null;
  const foraLanc = dv.bens.filter((x) => x.fora).length > 0;
  const linhas =
    kv(
      'Sobra nas contas',
      _mobEsc(_mobPatS(a.sobra)),
      a.sobra > 0.5 ? 'pos' : a.sobra < -0.5 ? 'neg' : ''
    ) +
    kv('Guardado em investimentos e sonhos', _mobEsc(_mobPatS(a.guardado)), 'gua') +
    (hoje > 0.005 && depois != null
      ? kv('Dívida dos financiamentos', _mobEsc(_mobPatR(hoje)) + ' → ' + _mobEsc(_mobPatR(depois)))
      : '');
  const notas = ['Sem contar rendimento'];
  if (a.contouDia && a.estimado > 0.5) notas.push('com o seu dia a dia de costume estimado');
  if (foraLanc) notas.push('e sem a parcela do financiamento, que não está lançada');
  const html =
    _mobPatCabFolha(
      'E daqui a um ano?',
      'Se tudo seguir como está lançado, ' +
        (a.meses >= 12 ? 'em ' + a.fim : 'até ' + a.ate + ' (o que está lançado)') +
        ':'
    ) +
    '<div class="mpp-res">' +
    linhas +
    '</div><p class="mpp-nota">' +
    notas.join(', ').replace(', e sem', ' e sem') +
    '.</p>' +
    '<button type="button" class="ln-bt mpp-bt-larga" onclick="mobPatVerProximos()">Ver Próximos meses</button>';
  _mobPatFolhaAbrir(html, 'E daqui a um ano?', 'ano');
}

function mobPatVerProximos() {
  mobFolhaFechar();
  mobIrPara('controle');
  if (typeof linIrPara === 'function') linIrPara('projecao');
}

/** "Caixa R$ X · Investido R$ Y" — o que antes só aparecia ao abrir o cartão. */
function _mobPatSubInst(x) {
  if (x.reconciliar) return 'sem instituição no lançamento';
  const p = [];
  if (Math.abs(x.caixa) > 0.01) p.push('Caixa ' + _mobPatFmt(x.caixa));
  if (Math.abs(x.investido) > 0.01) p.push('Investido ' + _mobPatFmt(x.investido));
  return p.join(' · ');
}

/** Lista de bancos/corretoras, uma linha cada. Também chamada por mpToggleExtrato. */
function mobPatrimonioRedesenharCarteiras() {
  const wrap = document.getElementById('mpMobCarteiras');
  const d = _mobPat.dados;
  if (!wrap || !d) return;
  const lista = (typeof mpEstado !== 'undefined' && mpEstado._instituicoes) || d.instituicoes || [];
  const cab =
    '<div class="mi-tit-linha"><h2 class="mi-h2">Onde está o dinheiro</h2><span class="mpl-botoes">' +
    '<button type="button" class="mi-link" onclick="abrirTransferenciaModal()"><i class="ph ph-arrows-left-right"></i> Transferir</button>' +
    '<button type="button" class="mi-link" onclick="abrirNovaContaForm()"><i class="ph ph-plus"></i> Conta</button></span></div>';
  if (!lista.length) {
    wrap.innerHTML =
      cab +
      '<p class="mi-vazio">Cadastre suas contas e registre movimentações para ver onde está cada real.</p>';
    return;
  }
  const cards = lista
    .map((x, i) => {
      const aberta = _mobPat.aberta === x.key;
      // Cor pela posição na pilha: cartões vizinhos nunca saem iguais. Tons
      // escuros o bastante para o texto branco.
      const cor = x.reconciliar ? 'var(--cor-erro)' : MOB_PAT_CORES[i % MOB_PAT_CORES.length];
      const conta = !x.reconciliar && typeof obterConta === 'function' ? obterConta(x.key) : null;
      const sigla =
        typeof mpIniciaisInstituicao === 'function' ? mpIniciaisInstituicao(x.nome) : '';
      let corpo = '';
      if (aberta) {
        const partes = [];
        if (Math.abs(x.caixa) > 0.01) partes.push(['Caixa', x.caixa]);
        Object.keys(x.classes || {}).forEach((cl) => {
          if (x.classes[cl] > 0.01)
            partes.push([(typeof MP_LABELS !== 'undefined' && MP_LABELS[cl]) || cl, x.classes[cl]]);
        });
        partes.sort((a, b) => b[1] - a[1]);
        const acoes = [
          ['abrirTransferenciaModal()', 'ph-arrows-left-right', 'Transferir'],
          // O extrato abre no painel da instituição (folha), com filtros e o
          // saldo de cada dia — o mesmo do web.
          ['mpAbrirPainelInst(' + i + ')', 'ph-receipt', 'Extrato'],
        ];
        if (conta)
          acoes.push(["conferirAbrir('" + _mobEsc(conta.id) + "')", 'ph-check-circle', 'Conferir']);
        if (conta)
          acoes.push([
            "editarContaForm('" + _mobEsc(conta.id) + "')",
            'ph-pencil-simple',
            'Editar',
          ]);
        corpo =
          '<div class="mpw-partes">' +
          partes
            .map(
              (p) =>
                '<span><span>' +
                _mobEsc(p[0]) +
                '</span><b class="valor-mascarado">' +
                _mobEsc(_mobPatFmt(p[1])) +
                '</b></span>'
            )
            .join('') +
          '</div><div class="mpw-acoes">' +
          acoes
            .map(
              (a) =>
                '<button type="button" onclick="' +
                a[0] +
                '"><span><i class="ph ' +
                a[1] +
                '"></i></span>' +
                a[2] +
                '</button>'
            )
            .join('') +
          '</div>' +
          (x.reconciliar
            ? '<p class="mpw-aviso">Movimentos sem instituição: informe o banco no lançamento.</p>'
            : '');
      }
      const extrato =
        aberta &&
        mpEstado.extratoAberto &&
        mpEstado.extratoAberto[x.key] &&
        typeof mpRenderExtratoHtml === 'function'
          ? '<div class="mpw-extrato">' +
            mpRenderExtratoHtml(mpExtratoInstituicao(x.key, Date.now())) +
            '</div>'
          : '';
      return (
        '<article class="mpw' +
        (aberta ? ' aberta' : '') +
        '" style="--mpw-cor:' +
        cor +
        '"><button type="button" class="mpw-cab" aria-expanded="' +
        aberta +
        '" onclick="mobPatAbrirCarteira(' +
        i +
        ')"><span class="mpw-logo">' +
        _mobEsc(sigla) +
        '</span><span class="mpw-nome">' +
        _mobEsc(x.nome) +
        '<small>' +
        _mobEsc(_mobPatSubInst(x)) +
        '</small></span><b class="mpw-total valor-mascarado">' +
        _mobEsc(_mobPatFmt(x.total)) +
        '</b></button>' +
        (conta && typeof conferirAvisoHtml === 'function'
          ? conferirAvisoHtml(conta.id, x.caixa)
          : '') +
        corpo +
        '</article>' +
        extrato
      );
    })
    .join('');
  wrap.innerHTML = cab + '<div class="mpw-pilha">' + cards + '</div>';
}

function mobPatAbrirCarteira(i) {
  const lista = (typeof mpEstado !== 'undefined' && mpEstado._instituicoes) || [];
  const x = lista[i];
  if (!x) return;
  _mobPat.aberta = _mobPat.aberta === x.key ? null : x.key;
  mobPatrimonioRedesenharCarteiras();
}

/** Investido por classe: barras simples no lugar do gráfico de canvas. */
function _mobPatDesenharClasses() {
  const wrap = document.getElementById('mpMobClasses');
  const d = _mobPat.dados;
  if (!wrap || !d) return;
  const itens = Object.keys(d.porClasse || {})
    .map((cat) => ({
      cat,
      atual: d.porClasse[cat].atual || 0,
      investido: d.porClasse[cat].investido || 0,
    }))
    .filter((x) => x.atual > 0.01)
    .sort((a, b) => b.atual - a.atual);
  if (!itens.length) {
    wrap.innerHTML = '';
    return;
  }
  const total = itens.reduce((a, x) => a + x.atual, 0);
  const maior = itens[0].atual;
  wrap.innerHTML =
    '<div class="mi-tit-linha"><h2 class="mi-h2">Investido por classe</h2><button type="button" class="mi-link" onclick="mobIrPara(\'patrimonio\')">Ver carteira <i class="ph ph-caret-right"></i></button></div><div class="mi-card mpc">' +
    itens
      .map((x) => {
        const cor =
          typeof mpCorCategoria === 'function' ? mpCorCategoria(x.cat) : 'var(--cor-patrimonio)';
        const rent = x.investido > 0 ? ((x.atual - x.investido) / x.investido) * 100 : null;
        return (
          '<div class="mpc-linha"><div class="mpc-topo"><span>' +
          _mobEsc((typeof MP_LABELS !== 'undefined' && MP_LABELS[x.cat]) || x.cat) +
          '</span><span><b class="valor-mascarado">' +
          _mobEsc(_mobPatFmt(x.atual)) +
          '</b> <small>' +
          Math.round((x.atual / total) * 100) +
          '%</small></span></div><div class="mpc-trilho"><span style="background:' +
          cor +
          ';width:' +
          Math.max(2, (x.atual / maior) * 100).toFixed(1) +
          '%"></span></div>' +
          // "↑ 0%" sem histórico de cotação parecia resultado: só com o que dizer.
          (rent != null && Math.abs(rent) >= 0.05
            ? '<small class="mpc-rent ' +
              (rent >= 0 ? 'pos' : 'neg') +
              '">' +
              (rent >= 0 ? '↑ ' : '↓ ') +
              _mobPct(Math.abs(rent)) +
              ' sobre o que foi aplicado</small>'
            : '') +
          '</div>'
        );
      })
      .join('') +
    '</div>';
}

// ------------------------------------------------------------
// Carteira no celular: o questionário em quatro telas
// ------------------------------------------------------------
// As mesmas perguntas e os mesmos botões do desktop (cartConcluirQuestionario
// lê o que estiver marcado); no celular aparece uma por vez, e tocar numa
// opção já leva à próxima.
var MOB_CART_PASSOS = 4;

function _mobCartPassoAtual() {
  const q = document.getElementById('cartQuestionnaire');
  return q ? Number(q.dataset.mobPassoAtivo) || 1 : 1;
}

function _mobCartRespondido(passo) {
  const q = { 1: 'tolerancia', 2: 'objetivo', 3: 'prazo' }[passo];
  return (
    !q || !!document.querySelector('#cartQuestionnaire .cart-q-opt[data-q="' + q + '"].selected')
  );
}

function mobCartIrPasso(n) {
  const q = document.getElementById('cartQuestionnaire');
  if (!q) return;
  const passo = Math.max(1, Math.min(MOB_CART_PASSOS, Number(n) || 1));
  q.dataset.mobPassoAtivo = String(passo);
  const rot = document.getElementById('mobWizPasso');
  if (rot) rot.textContent = 'Passo ' + passo + ' de ' + MOB_CART_PASSOS;
  const btn = document.getElementById('mobWizContinuar');
  if (btn) btn.disabled = !_mobCartRespondido(passo);
  _mobCartMarcarAporte();
  if (mobEhCelular()) {
    const rol = document.querySelector('.main-content');
    if (rol) rol.scrollTop = 0;
  }
}

function mobCartPasso(delta) {
  const atual = _mobCartPassoAtual();
  if (delta > 0 && !_mobCartRespondido(atual)) return;
  mobCartIrPasso(atual + delta);
}

function mobCartAporte(v) {
  const campo = document.getElementById('cartQCapital');
  if (!campo) return;
  campo.value = Number(v).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  _mobCartMarcarAporte();
}

function _mobCartMarcarAporte() {
  const campo = document.getElementById('cartQCapital');
  const v = campo && typeof parseBRL === 'function' ? parseBRL(campo.value) : NaN;
  document.querySelectorAll('#cartQuestionnaire .mob-wiz-valores button').forEach((b) => {
    const alvo = Number((b.getAttribute('onclick') || '').replace(/\D/g, ''));
    b.setAttribute('aria-pressed', v === alvo ? 'true' : 'false');
  });
}

// Tocar numa opção marca (o handler é o do desktop) e, no celular, avança.
document.addEventListener('click', function (e) {
  const opt = e.target.closest && e.target.closest('#cartQuestionnaire .cart-q-opt');
  if (!opt || !mobEhCelular()) return;
  const atual = _mobCartPassoAtual();
  setTimeout(() => {
    if (_mobCartPassoAtual() === atual && atual < MOB_CART_PASSOS) mobCartIrPasso(atual + 1);
  }, 220);
});
document.addEventListener('input', function (e) {
  if (e.target && e.target.id === 'cartQCapital') _mobCartMarcarAporte();
});

// ------------------------------------------------------------
// Meus sonhos no celular: o topo no padrão do app
// ------------------------------------------------------------
// O mesmo resumo da "Visão geral" (renderResumoSonhos), com o guardado em
// destaque como o total do Meu patrimônio. Os números saem das mesmas
// contas: soma das metas, do guardado e de calcSonhoMensal por sonho.
function mobRenderSonhos() {
  const el = document.getElementById('sonhosMob');
  if (!el) return;
  _mobSonhosSaudeResumo();
  const lista = typeof sonhos !== 'undefined' && Array.isArray(sonhos) ? sonhos : [];
  if (!lista.length) {
    el.innerHTML = '';
    return;
  }
  const meta = lista.reduce((a, s) => a + (Number(s.valorTotal) || 0), 0);
  const guardado = lista.reduce((a, s) => a + (Number(s.valorAtual) || 0), 0);
  const falta = Math.max(0, meta - guardado);
  const mensal = lista.reduce(
    (a, s) =>
      a +
      (typeof calcSonhoMensal === 'function'
        ? calcSonhoMensal(s.valorTotal, s.valorAtual, s.mesesRestantes) || 0
        : 0),
    0
  );
  const pct = meta > 0 ? Math.min(100, (guardado / meta) * 100) : 0;
  const conquistados = lista.filter((s) => s.valorAtual >= s.valorTotal).length;
  const agendados =
    typeof statusSonho === 'function'
      ? lista.filter((s) => statusSonho(s) === 'agendado').length
      : 0;
  const fmt = (v) => _mobEsc(_mobPatFmt(v));
  const extra =
    (conquistados ? ' · ' + conquistados + ' conquistado' + (conquistados === 1 ? '' : 's') : '') +
    (agendados ? ' · ' + agendados + ' agendado' + (agendados === 1 ? '' : 's') : '');
  el.innerHTML =
    '<div class="mpm-cab"><h2 class="mpm-tit">Guardado nos sonhos</h2></div>' +
    '<p class="mpm-valor valor-mascarado">' +
    fmt(guardado) +
    '</p>' +
    '<p class="msn-sub">de <b class="valor-mascarado">' +
    fmt(meta) +
    '</b> · ' +
    pct.toFixed(0) +
    '% do total' +
    extra +
    '</p>' +
    '<div class="msn-barra" role="progressbar" aria-label="Progresso geral" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
    pct.toFixed(0) +
    '"><span style="width:' +
    pct.toFixed(1) +
    '%"></span></div>' +
    '<div class="mpm-chips">' +
    '<div class="mpm-chip"><span class="mpm-chip-dot" style="background:var(--cor-erro)"></span><span class="mpm-chip-txt"><small>Falta</small><b class="valor-mascarado">' +
    fmt(falta) +
    '</b></span></div>' +
    '<div class="mpm-chip"><span class="mpm-chip-dot" style="background:#7c3aed"></span><span class="mpm-chip-txt"><small>Por mês, somando</small><b class="valor-mascarado">' +
    fmt(mensal) +
    '</b></span></div>' +
    '</div>' +
    '<button type="button" class="msn-novo" onclick="abrirCadastroSonho()"><i class="ph-bold ph-plus"></i> Novo sonho</button>';
}

/** A linha da saúde financeira: o nível de hoje e, tocada, o painel inteiro. */
function mobSonhosSaude() {
  const b = document.getElementById('mobSonhosSaude');
  if (!b) return;
  b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
}

function _mobSonhosSaudeResumo() {
  const txt = document.getElementById('mobSonhosSaudeResumo');
  const ic = document.getElementById('mobSonhosSaudeIc');
  if (!txt || typeof analisarSaudeFinanceiraSonhos !== 'function') return;
  let a = null;
  try {
    a = analisarSaudeFinanceiraSonhos();
  } catch (e) {
    a = null;
  }
  if (!a || a.semDados) {
    txt.textContent = 'Ainda sem dados do Controle para analisar';
    if (ic) ic.style.removeProperty('--msn-cor');
    return;
  }
  const nivel = { critico: 'Crítica', frágil: 'Frágil', estável: 'Estável', forte: 'Forte' }[
    a.nivel
  ];
  txt.textContent =
    (nivel || String(a.nivel || '')) +
    ' · recomendado ' +
    _mobPatFmt(a.recomendadoSonhos || 0) +
    '/mês para sonhos';
  if (ic && a.cor) ic.style.setProperty('--msn-cor', a.cor);
}

// ------------------------------------------------------------
// Sonhos no celular: o cadastro em quatro telas
// ------------------------------------------------------------
// Os mesmos campos do desktop, uma pergunta por tela: o sonho, quanto custa,
// para quando, de onde sai o dinheiro. A tela vive em data-sonho-etapa do
// modal; o CSS mostra só os campos dela. Quem valida o conjunto e monta a
// prévia continua sendo irParaPreviaSonho, como no desktop.
var MOB_SONHO_PASSOS = 4;

function _mobSonhoModal() {
  return document.getElementById('modalSonho');
}

function _mobSonhoEtapa() {
  const m = _mobSonhoModal();
  return m ? Number(m.dataset.sonhoEtapa) || 1 : 1;
}

/** O que falta na tela para seguir; null quando está tudo certo. */
function _mobSonhoFalta(passo) {
  const val = (id) => (document.getElementById(id) || {}).value || '';
  if (passo === 1 && !val('sonhoNome').trim()) return 'Dê um nome ao seu sonho!';
  if (passo === 2 && !(parseBRL(val('sonhoValorTotal')) > 0))
    return 'Informe o valor total da meta.';
  if (passo === 3 && !(Number(val('sonhoPrazo')) >= 1)) return 'Escolha um prazo.';
  return null;
}

/** Chamada também por sonhos.js: abrir/editar volta à 1; a prévia marca "previa". */
function mobSonhoIrPasso(n) {
  const m = _mobSonhoModal();
  if (!m) return;
  if (n === 'previa') {
    m.dataset.sonhoEtapa = 'previa';
    return;
  }
  const passo = Math.max(1, Math.min(MOB_SONHO_PASSOS, Number(n) || 1));
  m.dataset.sonhoEtapa = String(passo);
  const rot = document.getElementById('sonhoWizPasso');
  if (rot) rot.textContent = 'Passo ' + passo + ' de ' + MOB_SONHO_PASSOS;
  _mobSonhoDesenharCategorias();
  _mobSonhoMarcarPrazo();
  const card = m.firstElementChild;
  if (card) card.scrollTop = 0;
}

function mobSonhoPasso(delta) {
  const m = _mobSonhoModal();
  if (m && m.dataset.sonhoEtapa === 'previa') return;
  const atual = _mobSonhoEtapa();
  if (delta > 0) {
    const falta = _mobSonhoFalta(atual);
    if (falta) return mostrarToast(falta, 'erro');
  }
  mobSonhoIrPasso(atual + delta);
  if (delta > 0 && mobEhCelular()) {
    // Leva o teclado ao primeiro campo da tela nova, como um app faz.
    const alvo = { 2: 'sonhoValorTotal' }[_mobSonhoEtapa()];
    const el = alvo && document.getElementById(alvo);
    if (el && !el.value) setTimeout(() => el.focus(), 60);
  }
}

/** Categorias em blocos de tocar, montados do próprio select (fonte única). */
function _mobSonhoDesenharCategorias() {
  const box = document.getElementById('sonhoWizCats');
  const sel = document.getElementById('sonhoCategoria');
  if (!box || !sel) return;
  if (!box.childElementCount) {
    box.innerHTML = Array.from(sel.options)
      .map((o) => {
        const txt = o.textContent.trim();
        const i = txt.indexOf(' ');
        const emoji = i > 0 ? txt.slice(0, i) : '';
        const nome = i > 0 ? txt.slice(i + 1) : txt;
        return (
          '<button type="button" data-cat="' +
          o.value +
          '" onclick="mobSonhoCategoria(\'' +
          o.value +
          '\')"><span aria-hidden="true">' +
          emoji +
          '</span>' +
          nome +
          '</button>'
        );
      })
      .join('');
  }
  box.querySelectorAll('button').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.cat === sel.value ? 'true' : 'false');
  });
}

function mobSonhoCategoria(valor) {
  const sel = document.getElementById('sonhoCategoria');
  if (!sel) return;
  sel.value = valor;
  sel.dispatchEvent(new Event('change'));
  _mobSonhoDesenharCategorias();
}

/** Atalho de prazo: escreve no campo de sempre (sonhoPrazo + unidade). */
function mobSonhoPrazo(meses) {
  const prazo = document.getElementById('sonhoPrazo');
  const unidade = document.getElementById('sonhoPrazoUnidade');
  if (!prazo) return;
  const emAnos = meses >= 12 && meses % 12 === 0;
  prazo.value = String(emAnos ? meses / 12 : meses);
  if (unidade) unidade.value = emAnos ? 'anos' : 'meses';
  prazo.dispatchEvent(new Event('input'));
  _mobSonhoMarcarPrazo();
}

function _mobSonhoMarcarPrazo() {
  const prazo = document.getElementById('sonhoPrazo');
  const unidade = document.getElementById('sonhoPrazoUnidade');
  if (!prazo) return;
  const n = Number(prazo.value) || 0;
  const meses = unidade && unidade.value === 'anos' ? n * 12 : n;
  document.querySelectorAll('#sonhoWizPrazos button').forEach((b) => {
    b.setAttribute('aria-pressed', Number(b.dataset.meses) === meses ? 'true' : 'false');
  });
}

document.addEventListener('input', function (e) {
  if (e.target && e.target.id === 'sonhoPrazo') _mobSonhoMarcarPrazo();
});
document.addEventListener('change', function (e) {
  if (e.target && e.target.id === 'sonhoPrazoUnidade') _mobSonhoMarcarPrazo();
});

// ------------------------------------------------------------
// Carteira no celular: uma tela só
// ------------------------------------------------------------
// A resposta do mês (quanto vai para cada classe), as classes contra o alvo
// do perfil e três perguntas. Cada classe, cada ativo e cada pergunta abre
// numa folha. O plano é o mesmo objeto que cartRenderizarMotorPlano desenha em
// colunas no computador; ranking, simulação, critérios, procedência e aviso de
// risco são os blocos do computador, levados para dentro da folha que os abre
// e devolvidos ao lugar quando ela fecha (as funções de sempre continuam
// desenhando neles).
//
// "Registrado" não é uma marca à parte: é a compra registrada de verdade neste
// mês (historicoCompras). "Registrar compra" abre o formulário de operação de
// sempre, já com o ativo e a quantidade sugerida, e quem confirma é a pessoa.
var _mobCart = {
  plano: null,
  folha: null,
  classeAtivo: null,
  edu: false,
  escolha: null,
  outro: false,
};

var MOB_CART_CORES = {
  rf: 'var(--cor-info)',
  acao: 'var(--cor-primaria)',
  fii: 'var(--cor-patrimonio)',
  cripto: 'var(--cor-cartao)',
};
// "este mês vão R$ 1.767, em 6 empresas" / "Sobram R$ 0,45, que não fecham uma ação".
var MOB_CART_COISA = {
  rf: ['título', 'títulos', 'uma fração do título'],
  acao: ['empresa', 'empresas', 'uma ação'],
  fii: ['fundo', 'fundos', 'uma cota'],
  cripto: ['moeda', 'moedas', 'uma fração da moeda'],
};
var MOB_CART_EDU_PERGUNTA = {
  rf: 'O que é renda fixa?',
  acao: 'O que são ações?',
  fii: 'O que são FIIs?',
  cripto: 'O que são criptos?',
};
// As perguntas do questionário, uma por folha. As opções vêm dos botões do
// próprio questionário (.cart-q-opt): uma cópia aqui divergiria na primeira
// mudança de texto.
var MOB_CART_PERGUNTAS = {
  tolerancia: {
    rotulo: 'Num ano ruim, aceita ver cair',
    titulo: 'Quanto você aceita ver cair num ano ruim?',
  },
  objetivo: { rotulo: 'Objetivo', titulo: 'Para que é esse dinheiro?' },
  prazo: { rotulo: 'Prazo', titulo: 'Quando você vai precisar desse dinheiro?' },
  patrimonio: { rotulo: 'Já investido', titulo: 'Quanto você já tem investido?' },
};

function _mobCartClasses() {
  return typeof MOTOR_CLASSES !== 'undefined' ? MOTOR_CLASSES : ['rf', 'acao', 'fii', 'cripto'];
}

function _mobCartNome(k) {
  return (typeof CART_NOMES !== 'undefined' && CART_NOMES[k]) || k;
}

/** "A", "A e B", "A, B e C". */
function _mobCartLista(nomes) {
  if (nomes.length <= 1) return nomes.join('');
  return nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
}

function _mobCartMes() {
  return new Date().toLocaleDateString('pt-BR', { month: 'long' });
}

function _mobCartItens(plano) {
  const lista = [];
  _mobCartClasses().forEach((classe) => {
    const c = plano && plano.classes && plano.classes[classe];
    if (c && Array.isArray(c.itens)) c.itens.forEach((it) => lista.push(it));
  });
  return lista;
}

/** Quanto deste ativo foi comprado (registrado) no mês corrente. */
function _mobCartCompradoNoMes(ticker) {
  if (typeof historicoCompras === 'undefined' || !Array.isArray(historicoCompras) || !ticker)
    return 0;
  const hoje = new Date();
  const alvo = String(ticker).toUpperCase();
  return historicoCompras.reduce((acc, op) => {
    if (!op || String(op.ticker || '').toUpperCase() !== alvo) return acc;
    if ((op.tipo || 'compra') !== 'compra' || !op.data_op) return acc;
    const d = new Date(op.data_op);
    if (d.getMonth() !== hoje.getMonth() || d.getFullYear() !== hoje.getFullYear()) return acc;
    return acc + (Number(op.quantidade) || 0) * (Number(op.preco_op || op.preco_pago) || 0);
  }, 0);
}

/**
 * Como a carteira está hoje, por classe — só quando o motor rebalanceou pela
 * carteira registrada no app. Com o patrimônio digitado no questionário o
 * motor o divide pelo próprio alvo, e mostrar isso como "hoje" seria inventar.
 */
function _mobCartHoje(plano) {
  if (!plano || plano.origemPatrimonio !== 'carteira' || !plano.patrimonioAtual) return null;
  const v = plano.patrimonioAtual;
  let total = 0;
  _mobCartClasses().forEach((k) => {
    total += Math.max(0, Number(v[k]) || 0);
  });
  if (!(total > 0)) return null;
  const pct = {};
  _mobCartClasses().forEach((k) => {
    pct[k] = (Math.max(0, Number(v[k]) || 0) / total) * 100;
  });
  return { total, valores: v, pct };
}

function _mobCartBarra(rotulo, pcts) {
  const ks = _mobCartClasses();
  const aria =
    (rotulo || 'Divisão') +
    ': ' +
    ks.map((k) => _mobCartNome(k) + ' ' + Math.round(pcts[k] || 0) + '%').join(', ');
  const segs = ks
    .filter((k) => (pcts[k] || 0) > 0.05)
    .map(
      (k) =>
        '<span style="width:' +
        Number(pcts[k]).toFixed(2) +
        '%;background:' +
        MOB_CART_CORES[k] +
        '"></span>'
    )
    .join('');
  return (
    '<div class="mct-bar' +
    (rotulo ? '' : ' sem-rot') +
    '">' +
    (rotulo ? '<span class="mct-bar-rot">' + rotulo + '</span>' : '') +
    '<span class="mct-bar-trilho" role="img" aria-label="' +
    _mobEsc(aria) +
    '">' +
    segs +
    '</span></div>'
  );
}

/** Pontuados, total e cobertura média do ranking (por classe, se pedida). */
function _mobCartCobertura(classe) {
  const r = ((typeof cartMotor !== 'undefined' && cartMotor.ranking) || []).filter(
    (a) => !classe || a.classe === classe
  );
  const pontuados = r.filter((a) => a.score !== null && a.score !== undefined).length;
  const cobertura = r.length ? r.reduce((s, a) => s + (Number(a.cobertura) || 0), 0) / r.length : 0;
  return { total: r.length, pontuados, cobertura };
}

/** "hoje, 09:12" / "em 12/12, 18:40". */
function _mobCartQuando(ms) {
  const d = new Date(ms);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const hoje = new Date();
  if (d.toDateString() === hoje.toDateString()) return 'hoje, ' + hora;
  return 'em ' + d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ', ' + hora;
}

/** Classes com dinheiro neste mês que esperam indicadores (valor retido). */
function _mobCartRetidas(plano) {
  const C = (plano && plano.classes) || {};
  return _mobCartClasses().filter(
    (k) => C[k] && C[k].modo === 'aguardando_dados' && Number(C[k].alvo) > 0.5
  );
}

function _mobCartRangeRotulo(range) {
  const m = (typeof CART_RANGE_MESES !== 'undefined' && CART_RANGE_MESES[range]) || 36;
  const a = Math.round(m / 12);
  return a === 1 ? '1 ano' : a + ' anos';
}

function _mobCartPergunta(fn, titulo, sub, valor) {
  return (
    '<button type="button" class="mpp-q" onclick="' +
    fn +
    '"><span class="mpp-q-txt"><b>' +
    titulo +
    '</b><small>' +
    sub +
    '</small></span><span class="mct-q-vl">' +
    _mobEsc(valor) +
    '</span><i class="ph ph-caret-right" aria-hidden="true"></i></button>'
  );
}

// ── A tela ─────────────────────────────────────────────────

function mobRenderCarteiraPlano(plano) {
  const el = document.getElementById('cartMobPlano');
  if (!el || !plano) return;
  _mobCart.plano = plano;
  el.innerHTML = _mobCartTelaHtml(plano);
  _mobCartRepintarFolha();
}

function _mobCartTelaHtml(plano) {
  const ks = _mobCartClasses();
  const C = plano.classes || {};
  const R = _mobPatR;
  const aporte = Number(plano.aporte) || 0;
  const mes = _mobCartMes();
  const hoje = _mobCartHoje(plano);
  const alvoPct = {};
  ks.forEach((k) => {
    alvoPct[k] = C[k] ? Number(C[k].pct) || 0 : 0;
  });
  const recebem = ks
    .filter((k) => C[k] && Number(C[k].alvo) > 0.5)
    .sort((a, b) => Number(C[b].alvo) - Number(C[a].alvo));
  const retidas = _mobCartRetidas(plano);
  // O dinheiro retido não entra na frase: ele espera os indicadores.
  const compram = recebem.filter((k) => retidas.indexOf(k) < 0);
  // Classes do perfil que ficaram sem dinheiro por já estarem acima do alvo.
  const passaram = hoje
    ? ks.filter((k) => alvoPct[k] > 0 && recebem.indexOf(k) < 0 && hoje.valores[k] > 0)
    : [];

  const num = (v) => '<span class="mct-num valor-mascarado">' + R(v) + '</span>';
  let frase;
  if (!recebem.length) frase = 'Nada a aportar este mês';
  else if (!compram.length) frase = 'Esperando os indicadores';
  else if (compram.length === 1)
    frase = num(C[compram[0]].alvo) + ' em ' + _mobCartNome(compram[0]);
  else if (compram.length === 2)
    frase =
      num(C[compram[0]].alvo) +
      ' em ' +
      _mobCartNome(compram[0]) +
      '<br>e ' +
      num(C[compram[1]].alvo) +
      ' em ' +
      _mobCartNome(compram[1]);
  else
    frase =
      num(C[compram[0]].alvo) +
      ' em ' +
      _mobCartNome(compram[0]) +
      '<br>e o resto em ' +
      _mobCartLista(compram.slice(1).map(_mobCartNome));

  const motivos = [];
  if (passaram.length)
    motivos.push(
      _mobCartLista(passaram.map(_mobCartNome)) +
        (passaram.length > 1 ? ' já passaram do alvo.' : ' já passou do alvo.')
    );
  else if (!hoje && plano.origemPatrimonio !== 'carteira')
    motivos.push(
      plano.origemPatrimonio === 'informado'
        ? 'O aporte segue a divisão do perfil.'
        : 'Sem investimentos no app ainda: o aporte segue a divisão do perfil.'
    );
  const sobra = Number(plano.sobra) || 0;
  if (sobra >= 0.01 && !retidas.length)
    motivos.push(
      'Sobram <span class="mct-mono valor-mascarado">' +
        _mobEsc(_mobDreFmt(sobra)) +
        '</span>, que não fecham uma cota.'
    );

  const barras = hoje
    ? _mobCartBarra('Hoje', hoje.pct) + _mobCartBarra('Alvo', alvoPct)
    : _mobCartBarra('Alvo', alvoPct);

  const ordem = recebem.concat(
    ks.filter((k) => recebem.indexOf(k) < 0 && (alvoPct[k] > 0 || (hoje && hoje.pct[k] >= 0.5)))
  );
  const linhas = ordem
    .map((k) => {
      const c = C[k] || {};
      const tem = Number(c.alvo) > 0.5;
      const retido = retidas.indexOf(k) >= 0;
      const sub =
        (hoje ? Math.round(hoje.pct[k]) + '% hoje · ' : '') +
        (alvoPct[k] > 0 ? 'alvo ' + alvoPct[k] + '%' : 'fora do perfil') +
        (retido ? ' · <b>retido</b>' : '');
      return (
        '<button type="button" class="mct-cl" onclick="mobCartClasse(\'' +
        k +
        '\')"><span class="mct-cl-txt"><span class="mct-cl-nm"><span class="mct-dot" style="background:' +
        MOB_CART_CORES[k] +
        '"></span>' +
        _mobEsc(_mobCartNome(k)) +
        '</span><small' +
        (retido ? ' class="mpp-amb"' : '') +
        '>' +
        sub +
        '</small></span><span class="mct-cl-vl valor-mascarado' +
        (tem && !retido ? ' pos' : '') +
        '">' +
        (tem ? (retido ? '' : '+') + R(c.alvo) : 'R$ 0') +
        '</span><i class="ph ph-caret-right" aria-hidden="true"></i></button>'
      );
    })
    .join('');

  let pe = '';
  if (retidas.length) {
    const retido = Number(plano.retido) || 0;
    pe =
      '<div class="mpp-av mct-ret" role="status"><i class="ph-fill ph-warning" aria-hidden="true"></i><span><b>' +
      _mobEsc(_mobCartLista(retidas.map(_mobCartNome))) +
      ' sem indicadores agora.</b><small>' +
      (retido > 0.5
        ? (retidas.length > 1 || retido > 1.5 ? 'Os ' : 'O ') +
          '<span class="valor-mascarado">' +
          R(retido) +
          '</span> ficam retidos até os indicadores chegarem.'
        : 'A classe espera os indicadores para escolher os ativos.') +
      '</small></span><button type="button" class="ln-bt" onclick="cartAtualizarMotor()">Tentar de novo</button></div>';
  } else {
    const itens = _mobCartItens(plano);
    if (itens.length) {
      let valor = 0;
      let n = 0;
      itens.forEach((it) => {
        const v = _mobCartCompradoNoMes(it.ticker);
        if (v > 0.009) {
          valor += v;
          n++;
        }
      });
      const frac = aporte > 0 ? Math.min(1, valor / aporte) : 0;
      pe =
        '<div class="mct-reg"><div class="mct-reg-lin"><span>Registrado em ' +
        mes +
        '</span><span><b class="valor-mascarado">' +
        R(valor) +
        '</b> · ' +
        n +
        ' de ' +
        itens.length +
        (itens.length === 1 ? ' compra' : ' compras') +
        '</span></div><span class="mct-reg-bar" role="img" aria-label="' +
        (n ? Math.round(frac * 100) + '% do aporte registrado' : 'Nada registrado ainda') +
        '"><span style="width:' +
        (frac * 100).toFixed(1) +
        '%"></span></span></div>';
    }
  }

  const resposta =
    '<section class="mi-card mct-resp"><div class="mct-resp-topo"><p class="mct-perg">Onde colocar os <b class="mct-mono valor-mascarado">' +
    R(aporte) +
    '</b> de ' +
    mes +
    '?</p><p class="mct-frase">' +
    frase +
    '</p>' +
    (motivos.length ? '<p class="mct-motivo">' + motivos.join('<br>') + '</p>' : '') +
    '<div class="mct-bars">' +
    barras +
    '</div></div><div class="mct-cls">' +
    linhas +
    '</div>' +
    pe +
    '</section>';

  return resposta + _mobCartPerguntasHtml(plano, retidas);
}

function _mobCartPerguntasHtml(plano, retidas) {
  const lente =
    typeof MOTOR_LENTES !== 'undefined' && typeof cartLenteAtiva === 'function'
      ? MOTOR_LENTES[cartLenteAtiva()]
      : null;
  const nItens = _mobCartItens(plano).length;
  const capital = typeof cartEstado !== 'undefined' ? cartEstado.capital : plano.aporte;
  const range = (typeof cartEstado !== 'undefined' && cartEstado.simRange) || '3y';
  const cob = _mobCartCobertura();
  const m = typeof cartMotor !== 'undefined' ? cartMotor : {};
  let sub;
  if (m.carregando) sub = 'buscando os indicadores…';
  else if (m.exemplo) sub = 'dados de exemplo da demonstração';
  else if (retidas.length)
    sub =
      '<span class="mpp-amb">' +
      _mobEsc(_mobCartLista(retidas.map(_mobCartNome))) +
      ' sem indicadores</span>';
  else if (m.erro) sub = '<span class="mpp-amb">a busca de hoje falhou</span>';
  else if (m.buscadoEm) sub = 'indicadores lidos ' + _mobCartQuando(m.buscadoEm);
  else sub = 'sem dados de mercado agora';
  return (
    '<section class="mi-card mpp-qs mct-qs" aria-label="Perguntas sobre a sugestão">' +
    _mobCartPergunta(
      'mobCartPorque()',
      'Por que esses ativos?',
      (lente ? 'lente ' + _mobEsc(lente.nome) + ' · ' : '') + 'nota em 5 pilares',
      nItens ? nItens + (nItens === 1 ? ' ativo' : ' ativos') : ''
    ) +
    _mobCartPergunta(
      'mobCartHist()',
      'Como teria ido?',
      '<span class="valor-mascarado">' + _mobPatR(capital) + '</span> por mês, contra o CDI',
      _mobCartRangeRotulo(range)
    ) +
    _mobCartPergunta(
      'mobCartDados()',
      'De onde vêm os dados?',
      sub,
      cob.pontuados ? Math.round(cob.cobertura * 100) + '%' : ''
    ) +
    '</section>'
  );
}

/**
 * Cabeçalho: o perfil e o aporte num chip que abre "Seu perfil e o aporte".
 * Antes de o primeiro plano chegar, a resposta mostra que está buscando.
 */
function mobRenderCarteiraCab() {
  const el = document.getElementById('cartMobCab');
  if (!el || typeof cartEstado === 'undefined') return;
  const sec = document.getElementById('carteira');
  const p = cartEstado.perfil;
  if (sec) sec.classList.toggle('mct-on', !!p);
  if (!p) {
    el.innerHTML = '';
    return;
  }
  const ligado = typeof cartCustomAtivo === 'function' && cartCustomAtivo();
  el.innerHTML =
    '<div class="mct-cab"><h1 class="mct-tit">Carteira</h1><button type="button" class="mct-chip" onclick="mobCartPerfil()" aria-label="Seu perfil e o aporte">' +
    _mobEsc(p) +
    ' · <span class="mct-mono valor-mascarado">' +
    _mobPatR(cartEstado.capital || 0) +
    '</span><i class="ph ph-caret-down" aria-hidden="true"></i></button></div><p class="mct-sub">Sugestão para ' +
    _mobCartMes() +
    ' · ' +
    (ligado ? 'personalizada por você' : 'informativa') +
    '</p>';
  const plano = document.getElementById('cartMobPlano');
  if (plano && !_mobCart.plano)
    plano.innerHTML =
      '<section class="mi-card mct-resp"><div class="mct-resp-topo"><p class="mct-perg"><i class="ph ph-circle-notch ph-spin" aria-hidden="true"></i> Buscando os indicadores de hoje…</p></div></section>';
}

// ── Folhas ─────────────────────────────────────────────────

// Blocos do computador que abrem dentro de uma folha. O seletor só vale na
// primeira vez (enquanto o bloco está no lugar); depois fica a referência.
var MOB_CART_BLOCOS = {
  sub: '#cartMotorWrap > .cart-motor-sub',
  ranking: '#cartMotorRanking',
  aviso: '#cartMotorWrap > .cart-sim-disclaimer',
  sim: '#cartSimCard',
  criterios: '#cartCriterios',
  status: '#cartMotorStatus',
  risco: '#cartRiscoBloco',
};
var _mobCartBlocos = {};
var _mobCartMovidos = [];

function _mobCartBloco(nome) {
  const salvo = _mobCartBlocos[nome];
  if (salvo && salvo.isConnected) return salvo;
  const el = document.querySelector(MOB_CART_BLOCOS[nome]);
  if (el) _mobCartBlocos[nome] = el;
  return el;
}

/** Leva os blocos para o espaço .mct-slot da folha, anotando de onde saíram. */
function _mobCartHospedar(painel, nomes) {
  const slot = painel && painel.querySelector('.mct-slot');
  if (!slot) return;
  nomes.forEach((n) => {
    const el = _mobCartBloco(n);
    if (!el || !el.parentNode || slot.contains(el)) return;
    _mobCartMovidos.push({ el, pai: el.parentNode, antes: el.nextSibling });
    slot.appendChild(el);
  });
}

/** Devolve os blocos ao lugar, na ordem inversa em que saíram. */
function _mobCartGuardarBlocos() {
  while (_mobCartMovidos.length) {
    const m = _mobCartMovidos.pop();
    if (m.antes && m.antes.parentNode === m.pai) m.pai.insertBefore(m.el, m.antes);
    else m.pai.appendChild(m.el);
  }
}

/**
 * Abre uma folha da carteira ou, se já houver uma aberta, troca o conteúdo
 * no lugar (ir de Ações para um ativo e voltar não refaz a animação).
 */
function _mobCartFolha(html, rotulo, qual) {
  const f = document.getElementById('mobFolha');
  let painel = f && !f.hidden ? f.querySelector('.mob-folha-painel') : null;
  if (painel && painel.dataset.mct) {
    _mobCartGuardarBlocos();
    const rol = painel.dataset.mct === qual ? painel.scrollTop : 0;
    painel.innerHTML = '<span class="mob-folha-alca" aria-hidden="true"></span>' + html;
    painel.setAttribute('aria-label', rotulo || '');
    painel.scrollTop = rol;
  } else {
    mobFolhaAbrir(html, rotulo);
    painel = f && f.querySelector('.mob-folha-painel');
  }
  if (painel) painel.dataset.mct = qual;
  _mobCart.folha = qual;
  return painel;
}

/** Um redesenho do plano (lente, perfil, troca) repinta a folha aberta. */
function _mobCartRepintarFolha() {
  const q = _mobCart.folha;
  if (!q || !document.body.classList.contains('mob-folha-aberta')) return;
  const i = q.indexOf(':');
  const tipo = i < 0 ? q : q.slice(0, i);
  const arg = i < 0 ? '' : q.slice(i + 1);
  if (tipo === 'classe') return mobCartClasse(arg);
  if (tipo === 'ativo') return mobCartAtivo(arg);
  if (tipo === 'ranking') return mobCartRanking();
  if (tipo === 'porque') return mobCartPorque();
  if (tipo === 'criterios') return mobCartCriterios();
  if (tipo === 'perfil') return mobCartPerfil();
  if (tipo === 'pergunta') return mobCartPergunta(arg);
  if (tipo === 'dados') return mobCartDados();
  // Simulação e aviso de risco se redesenham sozinhos no bloco hospedado.
}

function _mobCartCab(titulo, volta, txt) {
  return (
    '<div class="mf-cab mpp-fcab mct-fcab">' +
    (volta
      ? '<button type="button" class="mct-volta" onclick="' +
        volta[0] +
        '"><i class="ph ph-caret-left" aria-hidden="true"></i>' +
        volta[1] +
        '</button>'
      : '') +
    '<h3 class="mf-tit">' +
    titulo +
    '</h3><button type="button" class="mpp-x" aria-label="Fechar" onclick="mobFolhaFechar()"><i class="ph ph-x" aria-hidden="true"></i></button>' +
    (txt ? '<p class="mf-txt">' + txt + '</p>' : '') +
    '</div>'
  );
}

function _mobCartNota(score) {
  if (score === null || score === undefined) return '<span class="mct-nota sem">—</span>';
  const cor = typeof cartCorScore === 'function' ? cartCorScore(score) : 'var(--cor-primaria)';
  return '<span class="mct-nota" style="background:' + cor + '">' + _mobEsc(score) + '</span>';
}

function _mobCartAtivoRank(ticker) {
  const r = (typeof cartMotor !== 'undefined' && cartMotor.ranking) || [];
  for (let i = 0; i < r.length; i++) if (r[i] && r[i].ticker === ticker) return r[i];
  return null;
}

/** Folha de uma classe: quanto vai, os ativos e o porquê de não ir nada. */
function mobCartClasse(k) {
  const plano = _mobCart.plano;
  if (!plano || !plano.classes || !plano.classes[k]) return;
  const c = plano.classes[k];
  const nome = _mobCartNome(k);
  const coisa = MOB_CART_COISA[k] || ['ativo', 'ativos', 'um ativo'];
  const hoje = _mobCartHoje(plano);
  const R = _mobPatR;
  const itensTodos = _mobCartItens(plano);
  const lista = c.itens || [];
  const retido = c.modo === 'aguardando_dados' && Number(c.alvo) > 0.5;

  let txt = '';
  if (hoje && hoje.valores[k] > 0)
    txt +=
      'Você tem <b class="valor-mascarado">' +
      R(hoje.valores[k]) +
      '</b> em ' +
      nome.toLowerCase() +
      ', ' +
      Math.round(hoje.pct[k]) +
      '% da carteira. ';
  if (Number(c.pct) > 0) txt += 'O alvo do perfil é ' + c.pct + '%';
  else txt += 'O perfil não põe dinheiro aqui';
  if (Number(c.alvo) > 0.5) {
    txt +=
      ': este mês vão <b class="valor-mascarado">' +
      R(c.alvo) +
      '</b>' +
      (lista.length
        ? ', em ' + lista.length + ' ' + (lista.length === 1 ? coisa[0] : coisa[1]) + '.'
        : '.');
  } else txt += '.';

  let corpo = '';
  if (retido) {
    corpo =
      '<div class="mpp-av" role="status"><i class="ph-fill ph-warning" aria-hidden="true"></i><span><b>Sem indicadores agora</b><small>Nenhum ativo desta classe tem indicadores suficientes para pontuar. A sugestão sai dos mais bem pontuados, então o valor fica retido até o dado chegar.</small></span><button type="button" class="ln-bt" onclick="cartAtualizarMotor()">Tentar de novo</button></div>';
  } else if (!lista.length) {
    const motivo =
      (typeof cartMotivoSemAlocacao === 'function' && cartMotivoSemAlocacao(plano, k)) ||
      (Number(c.pct) > 0
        ? 'Este mês o aporte vai para as classes que estão abaixo do alvo.'
        : 'A divisão do seu perfil não inclui esta classe.');
    corpo = '<p class="mct-caixa">' + _mobEsc(motivo) + '</p>';
  } else {
    corpo =
      '<div class="mct-itens">' +
      lista
        .map((it) => {
          const i = itensTodos.indexOf(it);
          const feito = _mobCartCompradoNoMes(it.ticker) > 0.009;
          const rot =
            typeof cartRotuloAtivo === 'function' ? cartRotuloAtivo(it) : { codigo: it.ticker };
          const rk = _mobCartAtivoRank(it.ticker);
          const parcial = rk && rk.confianca === 'media';
          const setor =
            typeof cartLinhaSetor === 'function' ? cartLinhaSetor(it).rotulo : it.nome || '';
          const qtd =
            it.quantidade != null && it.unidade && typeof motorQtdRotulo === 'function'
              ? motorQtdRotulo(it)
              : '';
          const troca = it.trocadoDe
            ? '<div class="mct-troca"><span class="mct-tag">trocada por você no lugar de ' +
              _mobEsc(it.trocadoDe) +
              '</span><button type="button" class="mi-link" onclick="cartDesfazerTroca(\'' +
              _mobEsc(it.ticker) +
              '\')"><i class="ph ph-arrow-counter-clockwise" aria-hidden="true"></i> Desfazer</button></div>'
            : '';
          return (
            '<div class="mct-item' +
            (feito ? ' feito' : '') +
            '"><button type="button" class="mct-item-bt" onclick="mobCartAtivo(' +
            i +
            ')"><span class="mct-chk" role="img" aria-label="' +
            (feito ? 'Compra registrada neste mês' : 'Ainda não comprado') +
            '"><i class="ph-bold ph-check" aria-hidden="true"></i></span><span class="mct-item-txt"><span class="mct-item-tk"><b>' +
            _mobEsc(rot.codigo) +
            '</b>' +
            _mobCartNota(it.score) +
            '</span><small>' +
            _mobEsc(setor) +
            (parcial ? ' · <span class="mpp-amb">parte dos dados</span>' : '') +
            '</small></span><span class="mct-item-vl"><b class="valor-mascarado">' +
            _mobEsc(_mobDreFmt(it.valorInvestido)) +
            '</b>' +
            (qtd ? '<small>' + _mobEsc(qtd) + '</small>' : '') +
            '</span><i class="ph ph-caret-right" aria-hidden="true"></i></button>' +
            troca +
            '</div>'
          );
        })
        .join('') +
      '</div>';
    const sobra = Number(c.sobra) || 0;
    if (sobra >= 0.01)
      corpo +=
        '<p class="mpp-nota">Sobram <span class="valor-mascarado">' +
        _mobEsc(_mobDreFmt(sobra)) +
        '</span>, que não fecham ' +
        coisa[2] +
        '.</p>';
  }

  const edu = typeof CART_EDU !== 'undefined' && CART_EDU[k];
  const eduHtml = edu
    ? '<button type="button" class="mi-link mct-edu-bt" aria-expanded="' +
      !!_mobCart.edu +
      '" onclick="mobCartEdu()">' +
      MOB_CART_EDU_PERGUNTA[k] +
      ' <i class="ph ph-caret-down" aria-hidden="true"></i></button>' +
      (_mobCart.edu ? '<p class="mct-edu">' + edu.corpo + '</p>' : '')
    : '';

  _mobCartFolha(
    _mobCartCab(_mobEsc(nome), null, txt) +
      eduHtml +
      corpo +
      '<button type="button" class="mi-link" onclick="mobCartRanking(\'' +
      k +
      '\')">Ver o ranking de ' +
      _mobEsc(nome) +
      ' <i class="ph ph-caret-right" aria-hidden="true"></i></button>',
    nome,
    'classe:' + k
  );
}

/** "O que são ações?": o texto da classe abre e fecha ali mesmo. */
function mobCartEdu() {
  _mobCart.edu = !_mobCart.edu;
  _mobCartRepintarFolha();
}

/**
 * Folha de um ativo do plano. `ref` é a posição na lista do plano (o toque na
 * linha) ou o ticker (o redesenho, que sobrevive a uma troca de posição).
 */
function mobCartAtivo(ref) {
  const plano = _mobCart.plano;
  if (!plano) return;
  const itens = _mobCartItens(plano);
  let i = typeof ref === 'number' ? ref : -1;
  if (typeof ref === 'string') i = itens.findIndex((x) => x.ticker === ref);
  const it = itens[i];
  if (!it) {
    // O ativo saiu do plano (troca, nova lente): volta para a classe dele.
    if (_mobCart.classeAtivo) return mobCartClasse(_mobCart.classeAtivo);
    return mobFolhaFechar();
  }
  const k = it.classe;
  _mobCart.classeAtivo = k;
  const nome = _mobCartNome(k);
  const rot = typeof cartRotuloAtivo === 'function' ? cartRotuloAtivo(it) : { codigo: it.ticker };
  const rk = _mobCartAtivoRank(it.ticker);
  const setor = typeof cartLinhaSetor === 'function' ? cartLinhaSetor(it).texto : it.nome || '';
  const qtd =
    it.quantidade != null && it.unidade && typeof motorQtdRotulo === 'function'
      ? motorQtdRotulo(it) + ' · '
      : '';
  const feito = _mobCartCompradoNoMes(it.ticker) > 0.009;
  // Com o cartão aberto, a confiança já aparece nele; sem ele, vai na linha.
  const conf =
    rk && typeof cartCardAtivo !== 'function'
      ? '<span class="mct-tag' +
        (rk.confianca === 'alta' ? '' : ' amb') +
        '">' +
        (rk.confianca === 'insuficiente' ? 'dados insuficientes' : 'confiança ' + rk.confianca) +
        '</span>'
      : '';
  // O cartão do ranking, aberto: pilares, justificativa, o que falta, de
  // onde veio cada número e os alertas. O mesmo do computador.
  let card = '';
  if (rk && typeof cartCardAtivo === 'function') {
    card = cartCardAtivo(rk, 0).replace('class="cart-score-card', 'class="cart-score-card aberto');
  } else if (it.justificativa) {
    card = '<p class="mf-txt">' + _mobEsc(it.justificativa) + '</p>';
  }
  _mobCartFolha(
    _mobCartCab(_mobEsc(rot.codigo), ["mobCartClasse('" + k + "')", _mobEsc(nome)]) +
      '<p class="mct-ativo-lin">' +
      _mobEsc(setor) +
      ' ' +
      _mobCartNota(it.score) +
      conf +
      '</p>' +
      '<div class="mpp-kv mct-kv"><span>Sugestão deste mês</span><b class="valor-mascarado">' +
      _mobEsc(qtd + _mobDreFmt(it.valorInvestido)) +
      '</b></div>' +
      (it.preco
        ? '<p class="mpp-nota">a <span class="valor-mascarado">' +
          _mobEsc(_mobDreFmt(it.preco)) +
          '</span>, cotação de hoje</p>'
        : '') +
      (it.trocadoDe
        ? '<p class="mct-troca"><span class="mct-tag">trocada por você no lugar de ' +
          _mobEsc(it.trocadoDe) +
          '</span><button type="button" class="mi-link" onclick="mobCartDesfazerTroca(\'' +
          _mobEsc(it.ticker) +
          '\')">Desfazer</button></p>'
        : '') +
      '<div class="mct-card">' +
      card +
      '</div>' +
      '<div class="mct-bts"><button type="button" class="ln-bt f" onclick="mobCartRegistrarDaFolha(' +
      i +
      ')">' +
      (feito ? 'Registrar outra compra' : 'Registrar compra') +
      '</button><button type="button" class="ln-bt" onclick="mobCartTrocar(\'' +
      _mobEsc(it.ticker) +
      "','" +
      _mobEsc(k) +
      '\')">Trocar</button></div>' +
      '<button type="button" class="mi-link" onclick="mobCartRanking(\'' +
      k +
      '\')">Ver no ranking de ' +
      _mobEsc(nome) +
      ' <i class="ph ph-caret-right" aria-hidden="true"></i></button>',
    String(rot.codigo),
    'ativo:' + it.ticker
  );
}

/** O formulário de operação abre por cima: a folha fecha antes. */
function mobCartRegistrarDaFolha(i) {
  mobFolhaFechar();
  mobCartRegistrar(i);
}

/** Volta ao ativo que o motor escolheu; a folha repinta com o plano novo. */
function mobCartDesfazerTroca(ticker) {
  if (typeof cartDesfazerTroca === 'function') cartDesfazerTroca(ticker);
}

function mobCartTrocar(ticker, classe) {
  mobFolhaFechar();
  if (typeof cartAbrirTroca === 'function') cartAbrirTroca(ticker, classe);
}

/** Ranking: o do computador (busca, classes, ver mais), dentro da folha. */
function mobCartRanking(classe) {
  const painel = _mobCartFolha(
    _mobCartCab('Ranking') + '<div class="mct-slot mct-slot-rank"></div>',
    'Ranking',
    'ranking'
  );
  _mobCartHospedar(painel, ['sub', 'ranking', 'aviso']);
  if (classe && typeof cartTrocarClasseRanking === 'function') cartTrocarClasseRanking(classe);
}

/** Por que esses ativos? A lente (que dá para trocar) e o peso de cada pilar. */
function mobCartPorque() {
  if (typeof MOTOR_LENTES === 'undefined' || typeof cartLenteAtiva !== 'function') return;
  const ativa = cartLenteAtiva();
  const padrao =
    typeof MOTOR_LENTE_POR_OBJETIVO !== 'undefined' && typeof cartEstado !== 'undefined'
      ? MOTOR_LENTE_POR_OBJETIVO[cartEstado.objetivo] || 'equilibrio'
      : 'equilibrio';
  const lentes = Object.keys(MOTOR_LENTES)
    .map((id) => {
      const l = MOTOR_LENTES[id];
      const on = id === ativa;
      return (
        '<button type="button" class="mf-opcao mct-op' +
        (on ? ' on' : '') +
        '" role="radio" aria-checked="' +
        on +
        '" onclick="mobCartLente(\'' +
        id +
        '\')"><span class="mf-radio" aria-hidden="true"></span><span class="mf-opcao-txt"><b>' +
        _mobEsc(l.nome) +
        (id === padrao ? ' <span class="mct-padrao">· padrão do seu objetivo</span>' : '') +
        '</b><small>' +
        _mobEsc(l.resumo) +
        '</small></span></button>'
      );
    })
    .join('');
  const l = MOTOR_LENTES[ativa];
  const pilares = typeof MOTOR_PILARES !== 'undefined' ? MOTOR_PILARES : [];
  const pesos = (l && l.pesos) || {};
  const soma = pilares.reduce((s, p) => s + (Number(pesos[p]) || 0), 0) || 1;
  const nomesP = typeof MOTOR_PILAR_NOMES !== 'undefined' ? MOTOR_PILAR_NOMES : {};
  const pesosHtml = pilares
    .map(
      (p) =>
        '<div class="mpp-kv mct-kv"><span>' +
        _mobEsc(nomesP[p] || p) +
        '</span><b>' +
        Math.round(((Number(pesos[p]) || 0) / soma) * 100) +
        '%</b></div>'
    )
    .join('');
  _mobCartFolha(
    _mobCartCab(
      'Por que esses ativos?',
      null,
      'Cada ativo ganha uma nota de 0 a 100 em cinco pilares. A lente diz quanto cada pilar pesa; os mais bem pontuados de cada classe entram no aporte.'
    ) +
      '<h4 class="mct-h4">Lente</h4><div class="mf-opcoes" role="radiogroup" aria-label="Lente">' +
      lentes +
      '</div><h4 class="mct-h4">Na lente ' +
      _mobEsc(l ? l.nome : '') +
      ', a nota soma</h4><div class="mct-kvs">' +
      pesosHtml +
      '</div><div class="mct-bts mct-bts-2"><button type="button" class="ln-bt" onclick="mobCartRanking()">Ver o ranking</button><button type="button" class="ln-bt n" onclick="mobCartCriterios()">Critérios de cada pilar</button></div>',
    'Por que esses ativos?',
    'porque'
  );
}

/** Trocar a lente rebusca o universo; a folha se repinta quando o plano volta. */
function mobCartLente(id) {
  if (typeof cartTrocarLente !== 'function') return;
  cartTrocarLente(id);
  mobCartPorque();
}

function mobCartCriterios() {
  const painel = _mobCartFolha(
    _mobCartCab('Critérios de cada pilar', ['mobCartPorque()', 'Por que esses ativos?']) +
      '<div class="mct-slot"></div>',
    'Critérios de cada pilar',
    'criterios'
  );
  _mobCartHospedar(painel, ['criterios']);
}

/** Como teria ido? A simulação do computador (histórico e projeção). */
function mobCartHist() {
  const painel = _mobCartFolha(
    _mobCartCab('Como teria ido?') + '<div class="mct-slot mct-slot-sim"></div>',
    'Como teria ido?',
    'hist'
  );
  _mobCartHospedar(painel, ['sim']);
  // O gráfico foi desenhado com o tamanho de onde estava (escondido).
  window.dispatchEvent(new Event('resize'));
}

/** Seu perfil e o aporte: cada resposta, o aporte do mês e a divisão. */
function mobCartPerfil() {
  if (typeof cartEstado === 'undefined' || !cartEstado.perfil) return;
  const e = cartEstado;
  const linha = (q, valor) =>
    '<button type="button" class="mpp-lin mct-resp-lin" onclick="mobCartPergunta(\'' +
    q +
    '\')"><span class="mpp-lin-nm"><small>' +
    MOB_CART_PERGUNTAS[q].rotulo +
    '</small><b>' +
    _mobEsc(valor) +
    '</b></span><span></span><i class="ph ph-caret-right" aria-hidden="true"></i></button>';
  const tol =
    e.tolerancia ||
    (typeof cartToleranciaInferida === 'function' && cartToleranciaInferida(e.perfil));
  const origem =
    _mobCart.plano && _mobCart.plano.origemPatrimonio ? _mobCart.plano.origemPatrimonio : null;
  const linhas =
    linha('tolerancia', _mobCartOpcaoTitulo('tolerancia', tol) || '—') +
    linha('objetivo', _mobCartOpcaoTitulo('objetivo', e.objetivo) || '—') +
    linha('prazo', _mobCartOpcaoTitulo('prazo', e.prazoAnos) || '—') +
    // O valor digitado só conta quando o app não tem investimentos
    // registrados; com eles, a pergunta não muda nada e fica de fora.
    (origem === 'carteira'
      ? ''
      : linha(
          'patrimonio',
          e.patrimonio != null ? _mobPatR(e.patrimonio) : 'o que estiver em Meu patrimônio'
        ));
  const msg =
    (typeof CART_MENSAGENS !== 'undefined' &&
      (CART_MENSAGENS[e.perfil] || CART_MENSAGENS.Moderado)) ||
    {};
  const valores = [500, 1000, 2000, 5000];
  const cap = Number(e.capital) || 0;
  const outroAtivo = _mobCart.outro || valores.indexOf(cap) < 0;
  const vals =
    valores
      .map(
        (v) =>
          '<button type="button" aria-pressed="' +
          (v === cap && !_mobCart.outro) +
          '" onclick="mobCartMudarAporte(' +
          v +
          ')">' +
          v.toLocaleString('pt-BR') +
          '</button>'
      )
      .join('') +
    '<button type="button" aria-pressed="' +
    outroAtivo +
    '" onclick="mobCartAporteOutro()">Outro</button>';
  const campo = outroAtivo
    ? '<div class="mct-outro"><label class="mf-campo-caixa mct-campo"><span>R$</span><input type="text" inputmode="decimal" id="mobCartAporteValor" data-sem-foco="1" value="' +
      cap.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
      '" oninput="if (typeof aplicarMascaraBRL === \'function\') aplicarMascaraBRL(this)" aria-label="Aporte do mês em reais"></label><button type="button" class="ln-bt f" onclick="mobCartAporteUsar()">Usar</button></div>'
    : '';
  const alloc = typeof cartAlocacaoAlvo === 'function' ? cartAlocacaoAlvo() : {};
  const ks = _mobCartClasses();
  const legenda = ks
    .map(
      (k) =>
        '<span class="mct-leg"><span class="mct-dot" style="background:' +
        MOB_CART_CORES[k] +
        '"></span>' +
        _mobEsc(_mobCartNome(k)) +
        '<b>' +
        Math.round(Number(alloc[k]) || 0) +
        '%</b></span>'
    )
    .join('');
  const ligado = typeof cartCustomAtivo === 'function' && cartCustomAtivo();
  _mobCartFolha(
    _mobCartCab('Seu perfil e o aporte') +
      '<div class="mct-resps">' +
      linhas +
      '</div><div class="mct-perfil"><p><b>Perfil ' +
      _mobEsc(e.perfil) +
      '</b></p><p>' +
      (msg.texto || '') +
      '</p></div><h4 class="mct-h4">Aporte deste mês</h4><div class="mpp-vals mct-vals">' +
      vals +
      '</div>' +
      campo +
      '<h4 class="mct-h4">Divisão ' +
      (ligado ? 'que você montou' : 'do perfil') +
      '</h4>' +
      _mobCartBarra('', alloc) +
      '<div class="mct-legs">' +
      legenda +
      '</div>' +
      (ligado
        ? '<p class="mct-custom"><span class="mct-tag">Personalizada por você</span><button type="button" class="mi-link" onclick="cartRestaurarRecomendacao()"><i class="ph ph-arrow-counter-clockwise" aria-hidden="true"></i> Voltar à sugestão padrão</button></p>'
        : '') +
      '<div class="mct-bts"><button type="button" class="ln-bt" onclick="mobCartPersonalizar()">' +
      (ligado ? 'Ajustar a divisão' : 'Personalizar a divisão') +
      '</button><button type="button" class="ln-bt n" onclick="mobFolhaFechar()">Pronto</button></div>' +
      '<button type="button" class="mi-link" onclick="mobCartRefazer()">Refazer as perguntas <i class="ph ph-caret-right" aria-hidden="true"></i></button>',
    'Seu perfil e o aporte',
    'perfil'
  );
}

/** Título da opção marcada, lido do próprio questionário. */
function _mobCartOpcaoTitulo(q, val) {
  if (val == null) return '';
  const b = document.querySelector(
    '.cart-q-opt[data-q="' + q + '"][data-val="' + String(val) + '"] .title'
  );
  return b ? b.textContent : '';
}

function mobCartMudarAporte(v) {
  _mobCart.outro = false;
  if (typeof cartAplicarRespostas === 'function') cartAplicarRespostas({ capital: v });
  mobCartPerfil();
}

function mobCartAporteOutro() {
  _mobCart.outro = true;
  mobCartPerfil();
  const campo = document.getElementById('mobCartAporteValor');
  if (campo) campo.focus({ preventScroll: true });
}

function mobCartAporteUsar() {
  const campo = document.getElementById('mobCartAporteValor');
  const v = campo && typeof parseBRL === 'function' ? parseBRL(campo.value) : 0;
  if (!(v > 0)) {
    if (typeof mostrarToast === 'function') mostrarToast('Digite um valor maior que zero.', 'erro');
    return;
  }
  _mobCart.outro = false;
  if (typeof cartAplicarRespostas === 'function') cartAplicarRespostas({ capital: v });
  mobCartPerfil();
}

function mobCartPersonalizar() {
  mobFolhaFechar();
  if (typeof cartAbrirCustom === 'function') cartAbrirCustom();
}

function mobCartRefazer() {
  mobFolhaFechar();
  if (typeof cartEditarPerfil === 'function') cartEditarPerfil();
}

/** Uma resposta do questionário, com o perfil que ela produz. */
function mobCartPergunta(q) {
  const def = MOB_CART_PERGUNTAS[q];
  if (!def || typeof cartEstado === 'undefined') return;
  const e = cartEstado;
  const volta = ['mobCartPerfilVoltar()', 'Seu perfil'];
  if (q === 'patrimonio') {
    _mobCartFolha(
      _mobCartCab(def.titulo, volta) +
        '<label class="mf-campo">Valor já investido<span class="mf-campo-caixa"><span>R$</span><input type="text" inputmode="decimal" id="mobCartPatrimonio" placeholder="0,00" value="' +
        (e.patrimonio != null
          ? Number(e.patrimonio).toLocaleString('pt-BR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })
          : '') +
        '" oninput="if (typeof aplicarMascaraBRL === \'function\') aplicarMascaraBRL(this)"></span></label>' +
        '<p class="mpp-nota">Só conta enquanto Meu patrimônio não tem investimentos registrados. Em branco, a carteira começa do zero.</p>' +
        '<div class="mct-bts"><button type="button" class="ln-bt f" onclick="mobCartSalvarResposta(\'patrimonio\')">Salvar e refazer a sugestão</button><button type="button" class="ln-bt n" onclick="mobCartPerfilVoltar()">Cancelar</button></div>',
      def.titulo,
      'pergunta:' + q
    );
    return;
  }
  const atual =
    q === 'tolerancia'
      ? e.tolerancia ||
        (typeof cartToleranciaInferida === 'function' ? cartToleranciaInferida(e.perfil) : null)
      : q === 'objetivo'
        ? e.objetivo
        : String(e.prazoAnos);
  const marcada = _mobCart.escolha != null ? _mobCart.escolha : atual;
  const ops = Array.prototype.map.call(
    document.querySelectorAll('.cart-q-opt[data-q="' + q + '"]'),
    (b) => ({
      val: b.dataset.val,
      t: (b.querySelector('.title') || b).textContent,
      s: (b.querySelector('.sub') || { textContent: '' }).textContent,
    })
  );
  const opsHtml = ops
    .map((o) => {
      const on = String(o.val) === String(marcada);
      return (
        '<button type="button" class="mf-opcao mct-op' +
        (on ? ' on' : '') +
        '" role="radio" aria-checked="' +
        on +
        '" onclick="mobCartEscolher(\'' +
        _mobEsc(o.val) +
        '\')"><span class="mf-radio" aria-hidden="true"></span><span class="mf-opcao-txt"><b>' +
        _mobEsc(o.t) +
        '</b><small>' +
        _mobEsc(o.s) +
        '</small></span>' +
        (String(o.val) === String(atual) ? '<span class="mct-tag">resposta atual</span>' : '') +
        '</button>'
      );
    })
    .join('');
  // O perfil que a resposta marcada produz, antes de salvar.
  const tolFinal =
    q === 'tolerancia'
      ? marcada
      : e.tolerancia ||
        (typeof cartToleranciaInferida === 'function' ? cartToleranciaInferida(e.perfil) : null);
  const objFinal = q === 'objetivo' ? marcada : e.objetivo;
  const novo = typeof cartPerfilDe === 'function' ? cartPerfilDe(tolFinal, objFinal) : e.perfil;
  let info =
    novo === e.perfil
      ? 'Com essa resposta o perfil <b>continua ' + _mobEsc(novo) + '</b>'
      : 'Com essa resposta o perfil <b>passa a ser ' + _mobEsc(novo) + '</b>';
  if (q === 'prazo') info += '; a divisão entre as classes se ajusta ao prazo.';
  else if (tolFinal === 'acima_25' && objFinal !== 'aumentar')
    info += ': o Arrojado só vem junto com o objetivo Aumentar patrimônio.';
  else info += '.';
  _mobCartFolha(
    _mobCartCab(def.titulo, volta) +
      '<div class="mf-opcoes" role="radiogroup" aria-label="' +
      _mobEsc(def.titulo) +
      '">' +
      opsHtml +
      '</div><div class="mf-info mct-info"><i class="ph ph-info" aria-hidden="true"></i><span>' +
      info +
      '</span></div><div class="mct-bts"><button type="button" class="ln-bt f" onclick="mobCartSalvarResposta(\'' +
      q +
      '\')">Salvar e refazer a sugestão</button><button type="button" class="ln-bt n" onclick="mobCartPerfilVoltar()">Cancelar</button></div>',
    def.titulo,
    'pergunta:' + q
  );
}

function mobCartEscolher(val) {
  _mobCart.escolha = val;
  _mobCartRepintarFolha();
}

function mobCartPerfilVoltar() {
  _mobCart.escolha = null;
  mobCartPerfil();
}

function mobCartSalvarResposta(q) {
  if (typeof cartAplicarRespostas !== 'function') return;
  if (q === 'patrimonio') {
    const campo = document.getElementById('mobCartPatrimonio');
    const txt = campo ? campo.value.trim() : '';
    const v = txt && typeof parseBRL === 'function' ? parseBRL(txt) : null;
    cartAplicarRespostas({ patrimonio: txt === '' ? null : v || 0 });
  } else if (_mobCart.escolha != null) {
    const val = _mobCart.escolha;
    if (q === 'tolerancia') cartAplicarRespostas({ tolerancia: val });
    else if (q === 'objetivo') cartAplicarRespostas({ objetivo: val });
    else if (q === 'prazo') cartAplicarRespostas({ prazoAnos: parseFloat(val) });
  }
  _mobCart.escolha = null;
  mobCartPerfil();
}

/** De onde vêm os dados? Cobertura por classe, avisos do motor e a procedência. */
function mobCartDados() {
  const plano = _mobCart.plano;
  const m = typeof cartMotor !== 'undefined' ? cartMotor : {};
  const cob = _mobCartCobertura();
  let resumo;
  if (m.exemplo)
    resumo =
      '<b>Dados de exemplo da demonstração</b>: as notas e os preços são inventados, só para mostrar o que a tela faz.';
  else if (cob.total)
    resumo =
      '<b>' +
      cob.pontuados +
      ' de ' +
      cob.total +
      ' ativos</b> com nota, com ' +
      Math.round(cob.cobertura * 100) +
      '% dos indicadores encontrados.' +
      (m.buscadoEm ? ' Lidos ' + _mobCartQuando(m.buscadoEm) + '.' : '');
  else resumo = 'Ainda não há indicadores lidos.';
  if (m.erro) resumo += ' A última busca falhou: ' + _mobEsc(m.erro);
  const retidas = plano ? _mobCartRetidas(plano) : [];
  const porClasse = _mobCartClasses()
    .map((k) => {
      let v;
      if (k === 'rf')
        v =
          m.titulosRf && m.titulosRf.length
            ? '<span class="mct-q-vl">taxas do Tesouro ' +
              (m.exemplo ? 'de exemplo' : 'de hoje') +
              '</span>'
            : '<span class="mpp-amb">sem as taxas do Tesouro agora</span>';
      else {
        const c = _mobCartCobertura(k);
        if (!c.total) return '';
        v =
          '<b' +
          (c.pontuados ? '' : ' class="mpp-amb"') +
          '>' +
          c.pontuados +
          ' de ' +
          c.total +
          '</b>';
      }
      return (
        '<div class="mpp-kv mct-kv"><span>' + _mobEsc(_mobCartNome(k)) + '</span>' + v + '</div>'
      );
    })
    .join('');
  const retidoTotal = plano ? Number(plano.retido) || 0 : 0;
  const avisos = ((plano && plano.avisos) || [])
    .map((a) => {
      const i = String(a).indexOf(':');
      return (
        '<p class="mct-aviso"><i class="ph ph-info" aria-hidden="true"></i><span>' +
        (i > 0 ? '<b>' + _mobEsc(a.slice(0, i)) + ':</b>' + _mobEsc(a.slice(i + 1)) : _mobEsc(a)) +
        '</span></p>'
      );
    })
    .join('');
  const painel = _mobCartFolha(
    _mobCartCab('De onde vêm os dados?', null, resumo) +
      '<div class="mct-kvs">' +
      porClasse +
      (retidas.length && retidoTotal > 0.5
        ? '<div class="mpp-kv mct-kv forte"><span>Retido até os dados chegarem</span><b class="valor-mascarado">' +
          _mobPatR(retidoTotal) +
          '</b></div>'
        : '') +
      '</div>' +
      (avisos ? '<h4 class="mct-h4">Avisos do motor</h4>' + avisos : '') +
      '<h4 class="mct-h4">Em cada ativo, a origem do número</h4><p class="mct-p">Ao abrir um ativo aparecem a fonte e a data de cada indicador. Dado com mais de ' +
      (typeof CART_VALIDADE_DIAS !== 'undefined' ? CART_VALIDADE_DIAS : 45) +
      ' dias aparece marcado como vencido.</p>' +
      '<h4 class="mct-h4">Sem dado não vira nota baixa</h4><p class="mct-p">Com menos de 60% dos indicadores, a nota é puxada para o meio (50); com menos de 30%, o ativo fica sem nota.</p>' +
      '<h4 class="mct-h4">Detalhes do motor</h4><div class="mct-slot mct-slot-status"></div>' +
      '<div class="mct-bts"><button type="button" class="ln-bt" onclick="cartAtualizarMotor()">Atualizar agora</button><button type="button" class="ln-bt n" onclick="mobFolhaFechar()">Pronto</button></div>',
    'De onde vêm os dados?',
    'dados'
  );
  _mobCartHospedar(painel, ['status']);
}

/** O aviso de risco inteiro (a tela mostra só a linha de resumo). */
function mobCartRisco() {
  const painel = _mobCartFolha(
    _mobCartCab('Aviso de risco') + '<div class="mct-slot mct-slot-risco"></div>',
    'Aviso de risco',
    'risco'
  );
  _mobCartHospedar(painel, ['risco']);
}

/**
 * Abre o "Registrar operação" de sempre com o ativo e, quando o plano tem,
 * a quantidade e o preço sugeridos. Nada é gravado aqui: quem confere e
 * salva é a pessoa, no formulário.
 */
function mobCartRegistrar(i) {
  const it = _mobCart.plano ? _mobCartItens(_mobCart.plano)[i] : null;
  if (!it || typeof abrirDrawerOperacao !== 'function') return;
  abrirDrawerOperacao({ semFoco: true });
  const pos = (id, v) => {
    const el = document.getElementById(id);
    if (!el || v == null || v === '') return;
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  pos('compraTicker', it.ticker);
  if (typeof ajustarCamposPorCategoria === 'function') ajustarCamposPorCategoria();
  if (it.quantidade != null && it.preco) {
    pos('compraQtd', String(it.quantidade).replace('.', ','));
    pos(
      'compraPreco',
      typeof formatarBRLInput === 'function' ? formatarBRLInput(it.preco) : String(it.preco)
    );
  }
}

// Quando o formulário de operação fecha (salvou ou desistiu), a lista de
// compras relê o que foi registrado no mês.
document.addEventListener('DOMContentLoaded', function () {
  const drawer = document.getElementById('drawerOperacao');
  if (!drawer || typeof MutationObserver === 'undefined') return;
  let aberto = drawer.classList.contains('aberto');
  new MutationObserver(function () {
    const agora = drawer.classList.contains('aberto');
    if (aberto && !agora && _mobCart.plano) mobRenderCarteiraPlano(_mobCart.plano);
    aberto = agora;
  }).observe(drawer, { attributes: true, attributeFilter: ['class'] });
});

// ------------------------------------------------------------
// Meu patrimônio no celular: contas e bens como listas de app
// ------------------------------------------------------------
// Uma linha por conta ou bem, com o essencial à vista; tocar abre as ações
// logo abaixo (as mesmas funções do desktop). Chamadas pelo render original
// de cada lista, então seguem cada mudança.
var _mobListas = { conta: null, bem: null };

function mobListaAbrir(tipo, id) {
  _mobListas[tipo] = _mobListas[tipo] === id ? null : id;
  if (tipo === 'conta') mobRenderContas();
  else mobRenderBens();
}

/** `abrir` (opcional): o que o toque na linha faz no lugar de mostrar as ações
 *  — o bem abre o painel de detalhe, como no canvas. */
function _mobLinhaLista(tipo, id, icone, cor, nome, sub, valor, acoes, apagada, abrir) {
  const aberta = !abrir && _mobListas[tipo] === id;
  return (
    '<div class="mpl-item' +
    (aberta ? ' aberta' : '') +
    (apagada ? ' apagada' : '') +
    '"><button type="button" class="mpl-cab" aria-expanded="' +
    aberta +
    '" onclick="' +
    (abrir || "mobListaAbrir('" + tipo + "','" + _mobEsc(id) + "')") +
    '"><span class="mpl-ic" style="--mpl-cor:' +
    cor +
    '"><i class="ph ' +
    icone +
    '"></i></span><span class="mpl-txt"><b>' +
    _mobEsc(nome) +
    '</b><small>' +
    sub +
    '</small></span>' +
    (valor ? '<span class="mpl-val valor-mascarado">' + _mobEsc(valor) + '</span>' : '') +
    '<i class="ph ph-caret-down mpl-seta"></i></button>' +
    (aberta
      ? '<div class="mpl-acoes">' +
        acoes
          .map(
            (a) =>
              '<button type="button" class="' +
              (a[3] || '') +
              '" onclick="' +
              a[0] +
              '"><i class="ph ' +
              a[1] +
              '"></i>' +
              a[2] +
              '</button>'
          )
          .join('') +
        '</div>'
      : '') +
    '</div>'
  );
}

function mobRenderContas() {
  const el = document.getElementById('mpMobContas');
  if (!el || typeof contas === 'undefined') return;
  const ativas =
    typeof contasAtivas === 'function' ? contasAtivas() : contas.filter((c) => !c.arquivada);
  const ordem = ativas.concat(contas.filter((c) => c.arquivada));
  const tipos = {};
  (typeof CONTA_TIPOS !== 'undefined' ? CONTA_TIPOS : []).forEach((t) => {
    tipos[t.v] = t.label.replace(/^[^\wÀ-ú]+\s*/, '');
  });
  const icones = { banco: 'ph-bank', corretora: 'ph-chart-line-up', carteira: 'ph-wallet' };
  // As contas já aparecem uma a uma em "Onde está o dinheiro", com saldo e
  // ações. Aqui fica o cadastro (saldo de partida, fundir, arquivar,
  // restaurar), recolhido para não repetir a mesma lista logo abaixo.
  if (!ordem.length) {
    el.innerHTML =
      '<p class="mi-vazio">Nenhuma conta cadastrada. Não é preciso para lançar: o nome do banco no lançamento já basta. Cadastre para informar o saldo que já tem.</p>';
    return;
  }
  const aberto = el.querySelector && el.querySelector('details[open]') ? ' open' : '';
  el.innerHTML =
    '<details class="mpm-gerenciar"' +
    aberto +
    '><summary><i class="ph ph-gear-six"></i> Gerenciar contas (' +
    ordem.length +
    ')</summary>' +
    '<div class="mi-card mpl">' +
    ordem
      .map((c) => {
        const id = String(c.id);
        const saldo = Number(c.saldoInicial) || 0;
        const sub =
          _mobEsc(tipos[c.tipo] || c.tipo || 'Conta') +
          ' · ' +
          (c.arquivada
            ? 'arquivada'
            : c.conferidoEm
              ? 'conferido em ' +
                _mobEsc(new Date(c.conferidoEm).toLocaleDateString('pt-BR').slice(0, 5))
              : saldo
                ? 'saldo inicial ' + _mobEsc(_mobDreFmt(saldo))
                : 'sem saldo inicial');
        const idJs = "'" + _mobEsc(id) + "'";
        const acoes = c.arquivada
          ? [['restaurarContaUI(' + idJs + ')', 'ph-arrow-counter-clockwise', 'Restaurar']]
          : [
              ['editarContaForm(' + idJs + ')', 'ph-pencil-simple', 'Editar'],
              ['fundirContaPrompt(' + idJs + ')', 'ph-arrows-merge', 'Fundir'],
              ['arquivarContaUI(' + idJs + ')', 'ph-archive', 'Arquivar', 'perigo'],
            ];
        return _mobLinhaLista(
          'conta',
          id,
          icones[c.tipo] || 'ph-piggy-bank',
          'var(--cor-info)',
          c.nome,
          sub,
          '',
          acoes,
          c.arquivada
        );
      })
      .join('') +
    '</div></details>';
}

function mobRenderBens() {
  const el = document.getElementById('mpMobBens');
  if (!el || typeof bens === 'undefined') return;
  const ativos = typeof bensAtivos === 'function' ? bensAtivos() : bens.filter((b) => !b.arquivado);
  const todos = ativos.concat(bens.filter((b) => b.arquivado));
  const icones = {};
  (typeof BEM_TIPOS !== 'undefined' ? BEM_TIPOS : []).forEach((t) => {
    icones[t.v] = t.icon;
  });
  const cab =
    '<div class="mi-tit-linha"><h2 class="mi-h2">Bens e dívidas</h2><button type="button" class="mi-link" onclick="abrirNovoBemForm()"><i class="ph ph-plus"></i> Bem</button></div>';
  // Faturas em aberto entram aqui como dívida (as mesmas do balanço do web).
  const faturas =
    typeof mpDividaCartoes === 'function'
      ? mpDividaCartoes(new Date())
          .map(
            (f) =>
              '<button type="button" class="mpl-fatura" data-cartao="' +
              _mobEsc(String(f.cartaoId)) +
              '" onclick="abrirFaturas(this.dataset.cartao, \'atual\')"><span class="mpl-fatura-ic"><i class="ph ph-credit-card"></i></span><span><b>Fatura ' +
              _mobEsc(f.nome) +
              '</b><small>em aberto</small></span><b class="valor-mascarado neg">−' +
              _mobEsc(_mobDreFmt(f.valor)) +
              '</b></button>'
          )
          .join('')
      : '';
  if (!todos.length && !faturas) {
    el.innerHTML =
      cab +
      '<p class="mi-vazio">Nenhum bem cadastrado. Imóveis e veículos entram no seu patrimônio.</p>';
    return;
  }
  el.innerHTML =
    cab +
    '<div class="mi-card mpl">' +
    todos
      .map((b) => {
        const id = String(b.id);
        const idJs = "'" + _mobEsc(id) + "'";
        const fin = b.financiamento;
        const financiado = !b.arquivado && fin && fin.ativo && fin.saldoDevedor > 0;
        const partes = [];
        if (b.arquivado) partes.push('arquivado');
        if (financiado) partes.push('devendo ' + _mobEsc(_mobDreFmt(fin.saldoDevedor)));
        else if (b.tipo === 'imovel' || b.tipo === 'veiculo')
          partes.push(fin && fin.ativo ? 'financiado' : 'quitado');
        if (b.fipe && b.fipe.codigoFipe) partes.push('FIPE ' + _mobEsc(b.fipe.mesReferencia || ''));
        if (
          financiado &&
          typeof finConflitoNaoRevisado === 'function' &&
          finConflitoNaoRevisado(fin)
        )
          partes.push('<span class="mpl-alerta">confira a taxa</span>');
        const acoes = [];
        if (b.arquivado) {
          acoes.push([
            'editarBem(' + idJs + ',{arquivado:false});renderMeusBens();',
            'ph-arrow-counter-clockwise',
            'Restaurar',
          ]);
        } else {
          if (financiado) {
            acoes.push(['abrirModalAmortizacao(' + idJs + ')', 'ph-scissors', 'Antecipar']);
            acoes.push(['abrirAnaliseBem(' + idJs + ')', 'ph-receipt', 'Analisar']);
          }
          if (b.fipe && b.fipe.codigoFipe)
            acoes.push(['bemAtualizarFipe(' + idJs + ')', 'ph-arrows-clockwise', 'FIPE']);
          acoes.push(['editarBemForm(' + idJs + ')', 'ph-pencil-simple', 'Editar']);
          acoes.push(['confirmarExcluirBem(' + idJs + ')', 'ph-trash', 'Excluir', 'perigo']);
        }
        return _mobLinhaLista(
          'bem',
          id,
          icones[b.tipo] || 'ph-package',
          b.tipo === 'imovel' ? 'var(--cor-cartao)' : 'var(--cor-patrimonio)',
          b.nome,
          partes.join(' · ') || ' ',
          b.valorAtual ? _mobDreFmt(b.valorAtual) : '—',
          acoes,
          b.arquivado,
          b.arquivado || typeof bemPainelAbrir !== 'function' ? '' : 'bemPainelAbrir(' + idJs + ')'
        );
      })
      .join('') +
    faturas +
    '</div>';
}

/** Resultado do simulador no celular: Investindo ou INSS, uma aba de cada vez. */
function mobSimComparar(lado) {
  const grade = document.getElementById('simCompGrade');
  if (!grade) return;
  const l = lado === 'inss' ? 'inss' : 'inv';
  grade.dataset.mobLado = l;
  document.querySelectorAll('#simulador .mob-sim-comp button').forEach((b) => {
    b.setAttribute('aria-selected', b.dataset.lado === l ? 'true' : 'false');
  });
}
