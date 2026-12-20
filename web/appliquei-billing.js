/**
 * Controlo de acesso (trial + assinatura Asaas).
 * Executa após Firebase Auth: inicializa billing no backend, lê status,
 * mostra gate de pagamento quando trial expira ou assinatura bloqueia.
 *
 * Onda 3 — convertido para ES module. O IIFE e o bloco-com-chaves que
 * embrulhavam o conteúdo foram removidos: o escopo do módulo já isola as
 * `var` do global, e o bloco extra induzia o esbuild minifier a gerar
 * conflito de nome no chunk minificado (ver appliquei-cloud-sync.js).
 * A indentação +2 ficou para minimizar o diff da conversão.
 * `window.AppliqueiBilling` continua exposto no final para os
 * consumidores legados (HTML inline e onClick handlers).
 */
var API = (window.__APPLIQUEI_API_BASE__ || '') + '/api/billing';
var POLL_MS = 30000;
var pollTimer = null;
var lastAccess = null;
var lastBilling = null;

// Reporta ao Sentry erros que antes eram engolidos em silêncio (catch vazio).
// Usado só nos pontos onde o catch esconde uma falha de integridade real —
// rede de billing, estado de acesso e sync de applicash/crédito —, não nos
// best-effort de UI/localStorage (esses falham por design e gerariam ruído).
// Mantém o comportamento original (não relança): o fluxo segue como antes,
// só que agora a divergência fica visível em vez de invisível.
function reportSwallowed(err, where) {
  try {
    var S = window.AppliqueiSentry;
    if (S && typeof S.captureException === 'function') {
      S.captureException(err instanceof Error ? err : new Error(String(err)), {
        level: 'warning',
        tags: { swallowed: 'billing', where: where },
      });
    } else if (typeof console !== 'undefined' && console.debug) {
      console.debug('[billing] erro engolido @' + where, (err && err.message) || err);
    }
  } catch (_) {
    // O reporte nunca pode quebrar o fluxo que originalmente ignorava o erro.
  }
}

function effectivePriceCents() {
  if (!lastBilling) return 1500;
  // Se a subscription já existe, o valor cobrado já está fixado
  if (lastBilling.subscriptionBaseValueCents) return lastBilling.subscriptionBaseValueCents;
  // Caso contrário, calcular a partir do desconto registrado em /init
  var base = lastBilling.monthlyPriceCents || 1500;
  var pct = lastBilling.recurringDiscountPercent || 0;
  return Math.round((base * (100 - pct)) / 100);
}
function priceLabel() {
  // fmtBRL é declarada abaixo (hoisting via var/function); evita uso antes de definição
  return typeof fmtBRL === 'function'
    ? fmtBRL(effectivePriceCents())
    : 'R$ ' + (effectivePriceCents() / 100).toFixed(2).replace('.', ',');
}
function updateGatePrices() {
  var pct = (lastBilling && lastBilling.recurringDiscountPercent) || 0;
  var listCents = (lastBilling && lastBilling.monthlyPriceCents) || 1500;
  var effective = effectivePriceCents();
  var total = $('billingSummaryTotal');
  var label = $('billingSummaryLabel');
  var row = $('billingSummaryRowDiscount');
  var rowVal = $('billingSummaryDiscountValue');
  var isOnce = typeof selectedBillingMode !== 'undefined' && selectedBillingMode === 'one_shot';
  if (total) total.textContent = typeof fmtBRL === 'function' ? fmtBRL(effective) : priceLabel();
  if (label) label.textContent = isOnce ? 'Total (1 mês de acesso)' : 'Total mensal';
  if (row && rowVal) {
    var diff = listCents - effective;
    if (diff > 0 && pct > 0) {
      row.style.display = '';
      rowVal.textContent =
        '− ' +
        (typeof fmtBRL === 'function'
          ? fmtBRL(diff)
          : 'R$ ' + (diff / 100).toFixed(2).replace('.', ','));
      var lbl = document.getElementById('billingSummaryDiscountLabel');
      var promo =
        lastBilling && lastBilling.promo && lastBilling.promo.ativa ? lastBilling.promo : null;
      if (lbl)
        lbl.textContent =
          promo && promo.percent >= pct
            ? 'Cupom ' + promo.codigo + ' (' + pct + '%)'
            : lastBilling && lastBilling.conviteDescontoPercent
              ? 'Desconto de testador ' + pct + '%'
              : 'Cupom ' + pct + '% off';
    } else {
      row.style.display = 'none';
    }
  }
  // Texto do CTA fica em ctaText(); aqui só re-aplica via setMethod (mantém o tab visualmente sincronizado também).
  if (typeof setMethod === 'function' && typeof selectedMethod !== 'undefined')
    setMethod(selectedMethod);
  renderCouponState();
}

function renderCouponState() {
  var section = $('billingCouponSection');
  if (!section) return;
  var b = lastBilling || {};
  // Testador (convite) já tem 50%: o cupom de 10% não somaria nada.
  if (b.conviteDescontoPercent) {
    section.style.display = 'none';
    return;
  }
  section.style.display = '';
  var body = $('billingCouponBody');
  var toggle = $('billingCouponToggle');
  var inputRow = $('billingCouponInputRow');
  var appliedBox = $('billingCouponApplied');
  var msg = $('billingCouponMsg');
  if (msg) {
    msg.style.display = 'none';
    msg.textContent = '';
  }
  var promo = b.promo && b.promo.ativa ? b.promo : null;
  if (promo) {
    if (toggle) toggle.style.display = 'none';
    if (body) body.style.display = 'block';
    if (inputRow) inputRow.style.display = 'none';
    if (appliedBox) {
      appliedBox.style.display = 'flex';
      appliedBox.innerHTML =
        '<i class="ph-fill ph-check-circle"></i><span>Cupom <strong>' +
        escapeHtml(promo.codigo) +
        '</strong> aplicado · ' +
        promoTexto(promo) +
        '</span>';
    }
  } else if (b.referredByCode) {
    // Abre o body e oculta toggle: o cupom já foi aplicado e o usuário
    // deve ver a confirmação proeminente, não um link "Tem cupom?".
    if (toggle) toggle.style.display = 'none';
    if (body) body.style.display = 'block';
    if (inputRow) inputRow.style.display = 'none';
    if (appliedBox) {
      appliedBox.style.display = 'flex';
      appliedBox.innerHTML =
        '<i class="ph-fill ph-check-circle"></i><span>Cupom <strong>' +
        b.referredByCode +
        '</strong> aplicado · ' +
        (b.recurringDiscountPercent || 0) +
        '% off no plano recorrente.</span>';
    }
  } else {
    if (toggle) toggle.style.display = '';
    // Mantém o body com o estado escolhido pelo toggle (não força reabrir).
    if (inputRow) inputRow.style.display = 'flex';
    if (appliedBox) {
      appliedBox.style.display = 'none';
      appliedBox.innerHTML = '';
    }
  }
}

function showCouponMsg(text, ok) {
  var msg = $('billingCouponMsg');
  if (!msg) return;
  msg.textContent = text;
  msg.style.color = ok ? '#059669' : '#7f1d1d';
  msg.style.display = 'block';
}

// "50% de desconto · faltam 2 mensalidades com desconto, depois R$ 15,00/mês".
// Vem do servidor (promo.*): a tela não refaz a conta.
function promoTexto(p) {
  var t = p.percent + '% de desconto';
  if (p.ciclosTotal == null) return t + ' em todas as mensalidades';
  var n = p.ciclosRestantes;
  t += n === 1 ? ' na próxima mensalidade paga' : ' nas próximas ' + n + ' mensalidades pagas';
  if (typeof p.precoDepoisCents === 'number')
    t += ', depois ' + fmtBRL(p.precoDepoisCents) + '/mês';
  return t;
}

// Cupom promocional (campanha, ex.: LANCAMENTO50): POST /api/user?op=cupom.
// Devolve { ok, beneficio } ou { ok:false, msg }.
async function resgatarCupomPromo(codigo) {
  try {
    var r = await authedFetch('/user?op=cupom', {
      method: 'POST',
      apiBase: (window.__APPLIQUEI_API_BASE__ || '') + '/api',
      body: JSON.stringify({ codigo: codigo }),
    });
    lastBilling = Object.assign({}, lastBilling || {}, {
      promo: r.promo,
      recurringDiscountPercent: r.recurringDiscountPercent,
    });
    // Dias grátis liberam o acesso na hora: o gate fecha sozinho.
    if (r.access) applyAccess(r.access, lastBilling);
    return { ok: true, beneficio: r.beneficio, tipo: r.tipo };
  } catch (e) {
    return {
      ok: false,
      msg: (e.detail && e.detail.detail) || 'Não foi possível aplicar o cupom. Tente de novo.',
    };
  }
}

async function applyCoupon() {
  var inp = $('billingCoupon');
  var btn = $('billingCouponApply');
  if (!inp) return;
  var raw = (inp.value || '').trim().toUpperCase();
  if (!raw) {
    showCouponMsg('Informe o código do cupom.', false);
    return;
  }
  // APP-XXXXXX é cupom de INDICAÇÃO (Applicash); qualquer outro formato é
  // cupom promocional de campanha.
  if (!/^APP-[A-Z0-9]{6}$/.test(raw)) {
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Aplicando…';
    }
    var pr = await resgatarCupomPromo(raw);
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Aplicar';
    }
    updateGatePrices();
    if (pr.ok) {
      showCouponMsg('Cupom aplicado: ' + pr.beneficio + '.', true);
      if (pr.tipo === 'dias_gratis' && typeof window.mostrarToast === 'function')
        window.mostrarToast('Cupom aplicado: ' + pr.beneficio + '. Bom proveito!', 'sucesso');
    } else showCouponMsg(pr.msg, false);
    return;
  }
  if (window.APPLICASH_ATIVO !== true) {
    showCouponMsg('Cupons de indicação estão pausados no momento.', false);
    return;
  }
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Aplicando…';
  }
  try {
    var r = await authedFetch('/init', {
      method: 'POST',
      body: JSON.stringify({ referralCode: raw }),
    });
    lastBilling = r.billing || lastBilling;
    lastAccess = r.access || lastAccess;
    updateGatePrices();
    if (lastBilling && lastBilling.referredByCode === raw) {
      showCouponMsg('Cupom aplicado com sucesso.', true);
    } else {
      // Back-end aceitou o /init mas não aplicou o cupom (ex.: já havia
      // referral vinculado ou subscription já criada). renderCouponState
      // reflete o estado real; só sinalizamos a quem ainda vê o input.
      showCouponMsg('Não foi possível aplicar este cupom no estado atual da conta.', false);
    }
  } catch (e) {
    var code = e.detail && e.detail.error;
    var text;
    if (code === 'invalid_referral_code') text = 'Formato inválido. Use APP-XXXXXX.';
    else if (code === 'referral_code_not_found') text = 'Cupom não encontrado.';
    else if (code === 'self_referral_not_allowed')
      text = 'Não é possível usar o seu próprio cupom.';
    else text = e.message || 'Erro ao aplicar o cupom. Tente novamente.';
    showCouponMsg(text, false);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Aplicar';
    }
  }
}

function $(id) {
  return document.getElementById(id);
}

function injectGateStyles() {
  if (document.getElementById('billingGateStyles')) return;
  var st = document.createElement('style');
  st.id = 'billingGateStyles';
  st.textContent = [
    '#billingGate{position:fixed;inset:0;z-index:10060;display:none;padding:32px 16px;overflow-y:auto;box-sizing:border-box;',
    '  background:radial-gradient(1200px 600px at 50% -10%, #1a3a2a 0%, transparent 60%), linear-gradient(180deg,#0a1410 0%,#0d1a14 100%);',
    '  font-family:Figtree,system-ui,-apple-system,Segoe UI,sans-serif;-webkit-font-smoothing:antialiased;}',
    '.bg-card{width:100%;max-width:480px;margin:0 auto;background:#fff;border-radius:20px;box-shadow:0 30px 80px -20px rgba(0,0,0,.5),0 0 0 1px rgba(255,255,255,.04);color:#0f172a;overflow:hidden;}',
    '.bg-inner{padding:28px 26px 24px;}',
    '.bg-eyebrow{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;color:#047857;background:#ecfdf5;padding:5px 10px;border-radius:999px;letter-spacing:.04em;text-transform:uppercase;margin-bottom:14px;}',
    '.bg-h1{font-family:Syne,sans-serif;font-size:24px;font-weight:700;letter-spacing:-.02em;margin:0 0 8px;line-height:1.2;color:#0f172a;}',
    '.bg-sub{font-size:14px;color:#475569;line-height:1.55;margin:0 0 22px;}',
    '.bg-section{margin-bottom:22px;}',
    '.bg-section-title{font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.08em;margin-bottom:10px;display:flex;align-items:center;gap:6px;}',
    '.bg-tiers{display:grid;grid-template-columns:1fr;gap:10px;}',
    '.bg-tier{position:relative;border:1.5px solid #e5e7eb;background:#fff;border-radius:14px;padding:14px 14px 12px;}',
    '.bg-tier-current{border-color:#059669;background:linear-gradient(180deg,#f0fdf4 0%,#ecfdf5 100%);box-shadow:0 0 0 4px rgba(5,150,105,.06);}',
    '.bg-tier-soon{opacity:.85;background:#f8fafc;}',
    '.bg-tier-pill{display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:700;padding:3px 9px;border-radius:999px;letter-spacing:.06em;text-transform:uppercase;}',
    '.bg-tier-pill-current{background:#059669;color:#fff;}',
    '.bg-tier-pill-soon{background:#fef3c7;color:#92400e;}',
    '.bg-tier-title{font-family:Syne,sans-serif;font-weight:700;font-size:18px;color:#0f172a;margin-top:8px;letter-spacing:-.02em;}',
    '.bg-tier-soon .bg-tier-title{color:#64748b;}',
    '.bg-tier-sub{font-size:12.5px;color:#334155;margin-top:4px;line-height:1.45;}',
    '.bg-tier-soon .bg-tier-sub{color:#64748b;}',
    '.bg-modes{display:grid;grid-template-columns:1fr 1fr;gap:10px;}',
    '.bg-mode{position:relative;text-align:left;background:#fff;border:1.5px solid #e5e7eb;border-radius:14px;padding:14px 14px 12px;cursor:pointer;transition:all .15s ease;font-family:inherit;}',
    '.bg-mode:hover{border-color:#cbd5e1;}',
    '.bg-mode[aria-checked="true"]{border-color:#059669;background:#f0fdf4;box-shadow:0 0 0 4px rgba(5,150,105,.08);}',
    '.bg-mode-pill{position:absolute;top:-8px;right:10px;background:#059669;color:#fff;font-size:9.5px;font-weight:700;padding:3px 8px;border-radius:999px;letter-spacing:.06em;text-transform:uppercase;}',
    '.bg-mode-title{display:block;font-family:Syne,sans-serif;font-weight:700;font-size:15px;color:#0f172a;margin-bottom:2px;}',
    '.bg-mode-price{display:flex;align-items:baseline;gap:3px;margin:6px 0 10px;}',
    '.bg-mode-price strong{font-family:Syne,sans-serif;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;}',
    '.bg-mode-price small{font-size:12px;color:#64748b;font-weight:500;}',
    '.bg-mode-feat{display:flex;align-items:center;gap:6px;font-size:12px;color:#475569;line-height:1.5;margin-top:3px;}',
    '.bg-mode-feat i{color:#059669;font-size:13px;flex-shrink:0;}',
    '.bg-segments{display:flex;gap:0;background:#f1f5f9;border-radius:12px;padding:4px;}',
    '.bg-segment{flex:1;border:none;background:transparent;color:#475569;padding:10px 12px;border-radius:9px;font-size:13.5px;font-weight:600;cursor:pointer;transition:all .15s ease;display:inline-flex;align-items:center;justify-content:center;gap:7px;font-family:inherit;}',
    '.bg-segment[aria-checked="true"]{background:#fff;color:#059669;box-shadow:0 1px 3px rgba(15,23,42,.06),0 1px 1px rgba(15,23,42,.04);}',
    '.bg-segment i{font-size:15px;}',
    '.bg-hint{font-size:12px;color:#64748b;margin:8px 0 0;line-height:1.45;}',
    '.bg-parity{display:flex;gap:9px;align-items:flex-start;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:11px;padding:10px 12px;margin-top:10px;font-size:12px;color:#065f46;line-height:1.5;}',
    '.bg-parity i{color:#059669;font-size:16px;flex-shrink:0;margin-top:1px;}',
    '.bg-parity strong{font-weight:700;}',
    '.bg-field{margin-bottom:12px;}',
    '.bg-field label{display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:5px;}',
    '.bg-input{width:100%;padding:11px 13px;font-size:14px;border:1.5px solid #e2e8f0;border-radius:10px;box-sizing:border-box;background:#fff;color:#0f172a;font-family:inherit;transition:border-color .15s ease,box-shadow .15s ease;}',
    '.bg-input::placeholder{color:#94a3b8;}',
    '.bg-input:focus{outline:none;border-color:#059669;box-shadow:0 0 0 3px rgba(5,150,105,.12);}',
    '.bg-field-row{display:flex;gap:10px;}',
    '.bg-field-row .bg-field{flex:1;}',
    '.bg-coupon-toggle{background:none;border:none;font-size:13px;color:#059669;font-weight:600;cursor:pointer;padding:0;display:inline-flex;align-items:center;gap:5px;font-family:inherit;}',
    '.bg-coupon-toggle:hover{text-decoration:underline;}',
    '.bg-coupon-body{margin-top:10px;}',
    '.bg-coupon-row{display:flex;gap:8px;}',
    '.bg-coupon-row .bg-input{flex:1;text-transform:uppercase;}',
    '.bg-coupon-row button{padding:0 16px;border:1.5px solid #059669;background:#fff;color:#059669;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;font-family:inherit;transition:all .15s ease;}',
    '.bg-coupon-row button:hover{background:#ecfdf5;}',
    '.bg-coupon-row button:disabled{opacity:.5;cursor:not-allowed;}',
    '.bg-applied{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;padding:10px 12px;border-radius:10px;font-size:13px;display:flex;align-items:center;gap:8px;line-height:1.4;}',
    '.bg-applied i{flex-shrink:0;color:#059669;font-size:16px;}',
    '.bg-card-fields-head{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.08em;margin:18px 0 10px;}',
    '.bg-card-fields-head i{color:#059669;}',
    '.bg-err{font-size:13px;color:#991b1b;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:10px 12px;margin-bottom:14px;line-height:1.5;display:flex;gap:8px;align-items:flex-start;}',
    '.bg-err i{color:#dc2626;font-size:16px;flex-shrink:0;margin-top:1px;}',
    '.bg-summary{background:linear-gradient(180deg,#f8fafc 0%,#f1f5f9 100%);border-top:1px solid #e2e8f0;padding:18px 26px 20px;}',
    '.bg-summary-row{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;font-size:13px;color:#475569;}',
    '.bg-summary-row.bg-summary-discount{color:#059669;font-weight:600;}',
    '.bg-summary-total{margin-top:8px;padding-top:10px;border-top:1px dashed #cbd5e1;display:flex;justify-content:space-between;align-items:baseline;}',
    '.bg-summary-total span{font-size:13px;color:#334155;font-weight:600;}',
    '.bg-summary-total strong{font-family:Syne,sans-serif;font-size:24px;font-weight:700;color:#0f172a;letter-spacing:-.02em;}',
    '.bg-cta{margin-top:14px;width:100%;border:none;cursor:pointer;padding:14px 16px;border-radius:12px;font-size:14.5px;font-weight:700;background:linear-gradient(180deg,#10b981 0%,#059669 100%);color:#fff;box-shadow:0 4px 12px -2px rgba(5,150,105,.4),inset 0 1px 0 rgba(255,255,255,.2);display:inline-flex;align-items:center;justify-content:center;gap:8px;font-family:inherit;transition:transform .1s ease,box-shadow .15s ease;letter-spacing:.01em;}',
    '.bg-cta:hover{box-shadow:0 6px 16px -2px rgba(5,150,105,.5),inset 0 1px 0 rgba(255,255,255,.2);}',
    '.bg-cta:active{transform:translateY(1px);}',
    '.bg-cta:disabled{opacity:.6;cursor:not-allowed;transform:none;}',
    '.bg-cta i{font-size:15px;}',
    '.bg-trust{display:flex;justify-content:center;align-items:center;gap:14px;margin-top:12px;font-size:11.5px;color:#64748b;}',
    '.bg-trust span{display:inline-flex;align-items:center;gap:4px;}',
    '.bg-trust i{color:#059669;font-size:13px;}',
    '.bg-footer{padding:14px 26px 22px;display:flex;flex-direction:column;gap:8px;align-items:center;background:#fff;border-top:1px solid #f1f5f9;}',
    '.bg-link{background:none;border:none;color:#475569;font-size:12.5px;font-weight:500;cursor:pointer;padding:6px 10px;border-radius:6px;font-family:inherit;transition:background .15s ease;}',
    '.bg-link:hover{background:#f1f5f9;color:#0f172a;}',
    '.bg-link-muted{color:#94a3b8;font-size:11.5px;}',
    '@media (max-width:480px){.bg-modes{grid-template-columns:1fr;}.bg-tiers{grid-template-columns:1fr;}.bg-inner{padding:24px 20px 20px;}.bg-summary{padding:16px 20px 18px;}.bg-footer{padding:12px 20px 18px;}.bg-h1{font-size:21px;}}',
  ].join('\n');
  document.head.appendChild(st);
}

function ensureGate() {
  if ($('billingGate')) return;
  injectGateStyles();
  var div = document.createElement('div');
  div.id = 'billingGate';
  div.innerHTML = [
    '<div class="bg-card" role="dialog" aria-modal="true" aria-labelledby="billingTitle">',
    '  <div class="bg-inner">',
    '    <div class="bg-eyebrow"><i class="ph-fill ph-sparkle"></i> Appliquei Pro</div>',
    '    <h2 id="billingTitle" class="bg-h1">Acesso completo à Appliquei</h2>',
    '    <p id="billingSub" class="bg-sub">Carteira sugerida, controle do mês, relatório e tudo mais. Escolha como prefere pagar.</p>',
    // Um plano só à venda: o "Pro + IA" saiu da grade até existir de fato.
    '    <div class="bg-section">',
    '      <div class="bg-section-title">Plano</div>',
    '      <div class="bg-tiers">',
    '        <div class="bg-tier bg-tier-current">',
    '          <span class="bg-tier-pill bg-tier-pill-current"><i class="ph-fill ph-check-circle"></i> Plano atual</span>',
    '          <div class="bg-tier-title">Pro</div>',
    '          <div class="bg-tier-sub">Todas as abas da Appliquei e suporte.</div>',
    '        </div>',
    '      </div>',
    '    </div>',
    '    <div class="bg-section">',
    '      <div class="bg-section-title">Como deseja pagar</div>',
    '      <div class="bg-modes" role="radiogroup" aria-label="Tipo de cobrança">',
    '        <button id="billingModeSub" type="button" class="bg-mode" aria-checked="true">',
    '          <span class="bg-mode-pill">Recomendado</span>',
    '          <span class="bg-mode-title">Assinatura mensal</span>',
    '          <span class="bg-mode-price"><strong>R$ 15</strong><small>/mês</small></span>',
    '          <span class="bg-mode-feat"><i class="ph-fill ph-check"></i> Cobrança automática mensal</span>',
    '          <span class="bg-mode-feat"><i class="ph-fill ph-check"></i> Cancele a qualquer hora</span>',
    '          <span class="bg-mode-feat"><i class="ph-fill ph-check"></i> Sem se preocupar com renovação</span>',
    '        </button>',
    '        <button id="billingModeOnce" type="button" class="bg-mode" aria-checked="false">',
    '          <span class="bg-mode-title">Pagar 1 mês</span>',
    '          <span class="bg-mode-price"><strong>R$ 15</strong><small>/30 dias</small></span>',
    '          <span class="bg-mode-feat"><i class="ph-fill ph-check"></i> Sem compromisso recorrente</span>',
    '          <span class="bg-mode-feat"><i class="ph-fill ph-check"></i> Avisamos antes do fim</span>',
    '          <span class="bg-mode-feat"><i class="ph-fill ph-check"></i> Renovou antes? Os dias que sobram somam</span>',
    '        </button>',
    '      </div>',
    '      <p id="billingModeHint" class="bg-hint">Renovação automática. Cancele quando quiser.</p>',
    '      <div class="bg-parity" data-applicash><i class="ph-fill ph-gift"></i> <span><strong>Applicash funciona igual nos dois:</strong> entrou com cupom de indicação? Paga 10% menos sempre. Indica alguém? Recebe 10% por cada pagamento dele — assinatura ou avulso.</span></div>',
    '    </div>',
    '    <div class="bg-section">',
    '      <div class="bg-section-title">Forma de pagamento</div>',
    '      <div class="bg-segments" role="radiogroup" aria-label="Método de pagamento">',
    '        <button id="billingTabCard" type="button" class="bg-segment" aria-checked="true"><i class="ph-fill ph-credit-card"></i> Cartão</button>',
    '        <button id="billingTabPix" type="button" class="bg-segment" aria-checked="false"><i class="ph ph-qr-code"></i> PIX / Boleto</button>',
    '      </div>',
    '      <p id="billingMethodLabel" class="bg-hint">Cartão cobrado automaticamente todo mês.</p>',
    '    </div>',
    '    <div class="bg-section">',
    '      <div class="bg-section-title">Seus dados</div>',
    '      <div class="bg-field">',
    '        <label for="billingName">Nome completo</label>',
    '        <input id="billingName" class="bg-input" type="text" autocomplete="name" placeholder="Como aparece no documento">',
    '      </div>',
    '      <div class="bg-field">',
    '        <label for="billingCpfCnpj">CPF ou CNPJ</label>',
    '        <input id="billingCpfCnpj" class="bg-input" type="text" inputmode="numeric" autocomplete="off" placeholder="000.000.000-00">',
    '      </div>',
    '      <div id="billingCouponSection">',
    '        <button id="billingCouponToggle" type="button" class="bg-coupon-toggle"><i class="ph ph-tag"></i> Tem cupom de desconto?</button>',
    '        <div id="billingCouponBody" class="bg-coupon-body" style="display:none;">',
    '          <div id="billingCouponInputRow" class="bg-coupon-row">',
    '            <input id="billingCoupon" class="bg-input" type="text" autocomplete="off" autocapitalize="characters" maxlength="20" placeholder="Código do cupom">',
    '            <button id="billingCouponApply" type="button">Aplicar</button>',
    '          </div>',
    '          <div id="billingCouponApplied" class="bg-applied" style="display:none;margin-top:8px;"></div>',
    '          <div id="billingCouponMsg" style="font-size:12px;margin-top:6px;display:none;"></div>',
    '        </div>',
    '      </div>',
    '    </div>',
    '    <div id="billingCardFields">',
    '      <div class="bg-card-fields-head"><i class="ph-fill ph-credit-card"></i> Dados do cartão</div>',
    '      <div class="bg-field">',
    '        <label for="ccNumber">Número do cartão</label>',
    '        <input id="ccNumber" class="bg-input" type="text" inputmode="numeric" autocomplete="cc-number" placeholder="0000 0000 0000 0000">',
    '      </div>',
    '      <div class="bg-field-row">',
    '        <div class="bg-field"><label for="ccExp">Validade</label><input id="ccExp" class="bg-input" type="text" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/AA"></div>',
    '        <div class="bg-field"><label for="ccCvv">CVV</label><input id="ccCvv" class="bg-input" type="text" inputmode="numeric" autocomplete="cc-csc" placeholder="000"></div>',
    '      </div>',
    '      <div class="bg-field">',
    '        <label for="ccHolder">Nome impresso no cartão</label>',
    '        <input id="ccHolder" class="bg-input" type="text" autocomplete="cc-name" placeholder="Como impresso no cartão">',
    '      </div>',
    '      <div class="bg-field-row">',
    '        <div class="bg-field"><label for="ccZip">CEP</label><input id="ccZip" class="bg-input" type="text" inputmode="numeric" autocomplete="postal-code" placeholder="00000-000"></div>',
    '        <div class="bg-field"><label for="ccAddrNum">Nº endereço</label><input id="ccAddrNum" class="bg-input" type="text" inputmode="numeric" placeholder="123"></div>',
    '      </div>',
    '      <div class="bg-field">',
    '        <label for="ccPhone">Telefone</label>',
    '        <input id="ccPhone" class="bg-input" type="tel" inputmode="tel" autocomplete="tel" placeholder="(00) 00000-0000">',
    '      </div>',
    '    </div>',
    '    <div id="billingErr" class="bg-err" style="display:none;"><i class="ph-fill ph-warning-circle"></i><span></span></div>',
    '  </div>',
    '  <div class="bg-summary">',
    '    <div id="billingSummaryRowDiscount" class="bg-summary-row bg-summary-discount" style="display:none;">',
    '      <span id="billingSummaryDiscountLabel">Cupom de desconto</span>',
    '      <span id="billingSummaryDiscountValue">— R$ 0,00</span>',
    '    </div>',
    '    <div class="bg-summary-total">',
    '      <span id="billingSummaryLabel">Total mensal</span>',
    '      <strong id="billingSummaryTotal">R$ 15,00</strong>',
    '    </div>',
    '    <button id="billingSubscribeBtn" type="button" class="bg-cta"><i class="ph-fill ph-lock-simple"></i> <span>Pagar com segurança</span></button>',
    '    <div class="bg-trust">',
    '      <span><i class="ph-fill ph-shield-check"></i> Pagamento seguro</span>',
    '      <span><i class="ph ph-buildings"></i> Processado pela Asaas</span>',
    '    </div>',
    '  </div>',
    '  <div class="bg-footer">',
    '    <button id="billingRefreshBtn" type="button" class="bg-link">Já paguei — verificar status</button>',
    // Quem desistiu nos 7 dias fica bloqueado, mas precisa acompanhar a
    // devolução (e, no boleto, abrir o link para informar a conta).
    '    <button id="billingRefundBtn" type="button" class="bg-link" style="display:none;">Ver a minha devolução</button>',
    '    <button id="billingLogoutBtn" type="button" class="bg-link bg-link-muted">Sair desta conta</button>',
    '  </div>',
    '</div>',
  ].join('');
  document.body.appendChild(div);
  div.style.display = 'none';

  var couponToggle = $('billingCouponToggle');
  if (couponToggle) {
    couponToggle.addEventListener('click', function () {
      var body = $('billingCouponBody');
      if (!body) return;
      var open = body.style.display !== 'none';
      body.style.display = open ? 'none' : 'block';
      couponToggle.innerHTML = open
        ? '<i class="ph ph-tag"></i> Tem cupom de desconto?'
        : '<i class="ph ph-tag"></i> Ocultar cupom';
      if (!open) {
        try {
          $('billingCoupon').focus();
        } catch (_) {}
      }
    });
  }

  selectedMethod = 'CREDIT_CARD';
  selectedBillingMode = 'subscription';
  $('billingTabCard').addEventListener('click', function () {
    setMethod('CREDIT_CARD');
  });
  $('billingTabPix').addEventListener('click', function () {
    setMethod('UNDEFINED');
  });
  $('billingModeSub').addEventListener('click', function () {
    setBillingMode('subscription');
  });
  $('billingModeOnce').addEventListener('click', function () {
    setBillingMode('one_shot');
  });
  $('billingSubscribeBtn').addEventListener('click', subscribe);
  $('billingCouponApply').addEventListener('click', applyCoupon);
  $('billingCoupon').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyCoupon();
    }
  });
  $('billingRefreshBtn').addEventListener('click', function () {
    refresh(true);
  });
  $('billingRefundBtn').addEventListener('click', function () {
    openMyAccount();
  });
  $('billingLogoutBtn').addEventListener('click', function () {
    try {
      window.AppliqueiFirebase.auth.signOut();
    } catch (_) {}
  });
}

var selectedMethod = 'CREDIT_CARD';
var selectedBillingMode = 'subscription'; // 'subscription' | 'one_shot'

function ctaText() {
  var p = priceLabel();
  if (selectedBillingMode === 'one_shot') {
    return selectedMethod === 'CREDIT_CARD'
      ? 'Pagar ' + p + ' • 30 dias'
      : 'Gerar fatura única • ' + p;
  }
  return selectedMethod === 'CREDIT_CARD'
    ? 'Assinar por ' + p + '/mês'
    : 'Gerar fatura • ' + p + '/mês';
}

function methodHintText() {
  if (selectedBillingMode === 'one_shot') {
    return selectedMethod === 'CREDIT_CARD'
      ? 'Cobrança única no cartão. Sem renovação automática.'
      : 'PIX ou boleto avulso — válido por 30 dias.';
  }
  return selectedMethod === 'CREDIT_CARD'
    ? 'Cartão cobrado automaticamente todo mês.'
    : 'PIX ou boleto — fatura nova todo mês.';
}

function setMethod(m) {
  selectedMethod = m;
  var card = $('billingTabCard');
  var pix = $('billingTabPix');
  var fields = $('billingCardFields');
  var label = $('billingMethodLabel');
  var btn = $('billingSubscribeBtn');
  var btnLabel = btn && btn.querySelector('span');
  if (card) card.setAttribute('aria-checked', m === 'CREDIT_CARD' ? 'true' : 'false');
  if (pix) pix.setAttribute('aria-checked', m === 'CREDIT_CARD' ? 'false' : 'true');
  if (fields) fields.style.display = m === 'CREDIT_CARD' ? '' : 'none';
  if (label) label.textContent = methodHintText();
  if (btnLabel) btnLabel.textContent = ctaText();
  else if (btn) btn.textContent = ctaText();
}

function setBillingMode(mode) {
  selectedBillingMode = mode;
  var sub = $('billingModeSub');
  var once = $('billingModeOnce');
  var hint = $('billingModeHint');
  var label = $('billingMethodLabel');
  var btn = $('billingSubscribeBtn');
  var btnLabel = btn && btn.querySelector('span');
  if (sub) sub.setAttribute('aria-checked', mode === 'subscription' ? 'true' : 'false');
  if (once) once.setAttribute('aria-checked', mode === 'subscription' ? 'false' : 'true');
  if (hint)
    hint.textContent =
      mode === 'subscription'
        ? 'Renovação automática. Cancele quando quiser.'
        : 'Pagamento único de 30 dias. Avisamos antes do vencimento.';
  if (label) label.textContent = methodHintText();
  if (btnLabel) btnLabel.textContent = ctaText();
  else if (btn) btn.textContent = ctaText();
  // Atualiza o card de resumo (label "Total mensal" vs "Total (1 mês)").
  if (typeof updateGatePrices === 'function') {
    // Evita recursão infinita: updateGatePrices chama setMethod, que NÃO
    // chama updateGatePrices. setBillingMode pode chamar com segurança.
    try {
      updateGatePrices();
    } catch (_) {}
  }
}

// Estado do gate observado por gateGuard(). Quando true, o
// MutationObserver re-aplica display:block / re-insere o elemento se
// o cliente tentar removê-lo via DevTools / userscript.
var gateLocked = false;
var gateUpdating = false;
var gateObserver = null;

function showGate(title, sub) {
  ensureGate();
  $('billingTitle').textContent = title;
  $('billingSub').textContent = sub;
  $('billingErr').style.display = 'none';
  gateUpdating = true;
  $('billingGate').style.display = 'block';
  document.body.style.overflow = 'hidden';
  gateUpdating = false;
  gateLocked = true;
  startGateGuard();
  // Sincroniza preço/desconto com lastBilling sempre que o gate aparece.
  // Sem isto, entradas que pulam o updateGatePrices em applyAccess (trial
  // banner → openSubscribeForm) mostravam o R$ 15,00 estático do template
  // ignorando o cupom já aplicado.
  updateGatePrices();
}
function hideGate() {
  gateLocked = false;
  stopGateGuard();
  var g = $('billingGate');
  if (!g) return;
  gateUpdating = true;
  g.style.display = 'none';
  document.body.style.overflow = '';
  gateUpdating = false;
}

// Defesa em profundidade: se algum script externo (extensão, console,
// userscript) remover o elemento ou setar display:none enquanto o gate
// deveria estar ativo, restauramos. Não impede um atacante determinado
// — toda defesa client-side é contornável — mas eleva o esforço acima
// do "uma linha no console". A barreira real é firestore.rules e o
// /api/sync/push rejeitarem dados de conta bloqueada.
function startGateGuard() {
  if (gateObserver || typeof MutationObserver !== 'function') return;
  try {
    gateObserver = new MutationObserver(function (mutations) {
      if (!gateLocked || gateUpdating) return;
      var g = $('billingGate');
      // Removido do DOM → re-injeta e re-aplica os textos atuais.
      if (!g) {
        var title = (lastAccess && titleForAccess(lastAccess)) || 'Assinatura necessária';
        var sub =
          (lastAccess && subForAccess(lastAccess)) ||
          'O acesso à plataforma requer uma assinatura ativa.';
        ensureGate();
        $('billingTitle').textContent = title;
        $('billingSub').textContent = sub;
        gateUpdating = true;
        $('billingGate').style.display = 'block';
        document.body.style.overflow = 'hidden';
        gateUpdating = false;
        return;
      }
      // Display foi forçado para none / hidden — restaura.
      if (g.style.display !== 'block') {
        gateUpdating = true;
        g.style.display = 'block';
        gateUpdating = false;
      }
      if (document.body.style.overflow !== 'hidden') {
        gateUpdating = true;
        document.body.style.overflow = 'hidden';
        gateUpdating = false;
      }
    });
    gateObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style'],
    });
  } catch (_) {
    gateObserver = null;
  }
}
function stopGateGuard() {
  if (gateObserver) {
    try {
      gateObserver.disconnect();
    } catch (_) {}
    gateObserver = null;
  }
}
// Textos canônicos por reason — duplica o switch de applyAccess para
// que o guard possa reaplicar sem reentrar em applyAccess (que faria
// efeitos colaterais de polling/banners).
function titleForAccess(a) {
  if (a.status === 'pending_payment')
    return a.reason === 'risk_analysis'
      ? 'Cartão em análise'
      : 'Aguardando confirmação de pagamento';
  if (a.reason === 'overdue') return 'Assinatura em atraso';
  if (a.reason === 'card_reproved') return 'Cartão recusado';
  if (a.reason === 'chargeback') return 'Chargeback em curso';
  if (a.reason === 'cancelled') return 'Assinatura cancelada';
  if (a.reason === 'refunded') return 'Pagamento devolvido';
  if (a.reason === 'trial_expired') return 'Avaliação gratuita terminou';
  return 'Assinatura necessária';
}
// Desistência nos 7 dias pedida pelo app (api/_lib/arrependimento.js).
function pedidoDeDevolucao(me) {
  return (me && me.arrependimento && me.arrependimento.pedido) || null;
}
function subForAccess(a) {
  if (a.status === 'pending_payment') {
    return a.reason === 'risk_analysis'
      ? 'A Asaas está verificando este pagamento. Aguarde alguns minutos — atualizamos automaticamente.'
      : 'A sua assinatura está ativa. Estamos aguardando a confirmação do pagamento pela Asaas.';
  }
  if (a.reason === 'overdue')
    return 'Identificamos um pagamento em atraso. Troque o método de pagamento ou pague a fatura pendente.';
  if (a.reason === 'card_reproved')
    return 'A Asaas recusou a cobrança no cartão. Tente outro cartão ou outra forma de pagamento.';
  if (a.reason === 'chargeback')
    return 'Há um chargeback em curso para esta assinatura. Fale com o suporte para regularizar.';
  if (a.reason === 'cancelled')
    return 'A sua assinatura foi cancelada. Para voltar a usar a plataforma, crie uma nova assinatura.';
  if (a.reason === 'refunded')
    return pedidoDeDevolucao(lastBilling)
      ? 'Você desistiu da assinatura e o dinheiro está voltando pelo mesmo meio do pagamento. Seus dados continuam guardados: para usar de novo, é só assinar.'
      : 'O pagamento foi devolvido e o acesso pago terminou. Seus dados continuam guardados: para usar de novo, é só assinar.';
  if (a.reason === 'trial_expired')
    return 'Os seus 7 dias gratuitos terminaram. Assine para continuar usando.';
  return 'O acesso à plataforma requer uma assinatura ativa.';
}
function showErr(msg) {
  ensureGate();
  var e = $('billingErr');
  if (!e) return;
  var span = e.querySelector('span');
  if (span) span.textContent = msg;
  else e.textContent = msg;
  e.style.display = 'flex';
}

function syncTrialBannerOffset(b) {
  if (!b) return;
  var apply = function () {
    var h = b.offsetHeight || 40;
    var body = document.body;
    if (!body) return;
    body.style.setProperty('position', 'absolute', 'important');
    body.style.setProperty('top', h + 'px', 'important');
    body.style.setProperty('left', '0', 'important');
    body.style.setProperty('right', '0', 'important');
    body.style.setProperty('bottom', '0', 'important');
    body.style.setProperty('height', 'auto', 'important');
    body.style.setProperty('width', 'auto', 'important');
    body.style.setProperty('margin', '0', 'important');
  };
  apply();
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply);
}
function clearTrialBannerOffset() {
  var body = document.body;
  if (!body) return;
  ['position', 'top', 'left', 'right', 'bottom', 'height', 'width', 'margin'].forEach(function (k) {
    body.style.removeProperty(k);
  });
}
// Banner pró-ativo de verificação de e-mail. Mostra ANTES de
// EMAIL_VERIFY_ENFORCE estar ligado, dando ao usuário tempo de
// verificar voluntariamente. Tem prioridade sobre o trial banner
// (verificação é mais urgente).
function ensureVerifyBanner(show) {
  var b = $('verifyBanner');
  if (!show) {
    if (b) {
      b.remove();
    }
    return;
  }
  if (!b) {
    b = document.createElement('div');
    b.id = 'verifyBanner';
    b.style.cssText =
      'position:fixed;top:0;left:0;right:0;z-index:9001;background:#f59e0b;color:#1f2937;font-family:Figtree,sans-serif;font-size:13px;padding:8px 14px;display:flex;align-items:center;justify-content:center;gap:12px;box-shadow:0 2px 6px rgba(0,0,0,.18);flex-wrap:wrap;';
    b.innerHTML =
      '<span style="display:flex;align-items:center;gap:6px;"><i class="ph-fill ph-envelope-simple" style="font-size:16px;"></i> <strong>Verifique seu e-mail</strong> para garantir o acesso. <span style="opacity:.85;font-weight:500;">Confira também a pasta de spam.</span></span>' +
      '<button type="button" id="verifyBannerBtn" style="background:#1f2937;color:#fff;border:none;border-radius:6px;padding:5px 12px;font-weight:600;font-size:12px;cursor:pointer;">Reenviar e-mail</button>' +
      '<button type="button" id="verifyBannerCheckBtn" style="background:transparent;color:#1f2937;border:1px solid #1f2937;border-radius:6px;padding:4px 10px;font-weight:600;font-size:12px;cursor:pointer;">Já verifiquei</button>';
    document.body.appendChild(b);
    $('verifyBannerBtn').addEventListener('click', resendVerification);
    $('verifyBannerCheckBtn').addEventListener('click', recheckVerification);
    if (typeof ResizeObserver === 'function') {
      try {
        new ResizeObserver(function () {
          syncTrialBannerOffset(b);
        }).observe(b);
      } catch (_) {}
    }
    window.addEventListener('resize', function () {
      syncTrialBannerOffset(b);
    });
  }
  syncTrialBannerOffset(b);
}

async function resendVerification() {
  var btn = $('verifyBannerBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Enviando…';
  }
  try {
    var fb = window.AppliqueiFirebase;
    var u = fb && fb.auth && fb.auth.currentUser;
    if (!u) throw new Error('not_authenticated');
    // Caminho principal: cliente Firebase dispara o e-mail nativo do
    // template padrão. continueUrl aponta para /app (e não para "/",
    // que agora é a landing) — após verificar, usuário volta ao app.
    await u.sendEmailVerification({ url: location.origin + '/app' });
    // Caminho secundário (best-effort): bate no servidor pra rate-limit/log.
    // Ignora falha — o e-mail primário já foi. A rota mudou para
    // /api/user?op=resend-verification (teto de 12 functions no Vercel Hobby);
    // o caminho antigo segue vivo por rewrite em vercel.json.
    try {
      await authedFetch('/../user?op=resend-verification', { method: 'POST' });
    } catch (_) {}
    // Aviso ao usuário sobre spam (sender padrão noreply@*.firebaseapp.com
    // ainda cai como suspeito em vários provedores).
    try {
      if (typeof window.mostrarToast === 'function') {
        window.mostrarToast('E-mail reenviado. Confira também a caixa de spam.', 'sucesso', 8000);
      }
    } catch (_) {}
    // Cooldown 60s — Firebase Auth throttle server-side é ~1/min por user.
    // Antes ficava 4s e o usuário re-clicava esperando novo envio.
    startResendCooldown(btn, 60);
  } catch (e) {
    console.warn('[verify] resend failed', e && e.code, e && e.message);
    if (btn) {
      var msg = e && e.code === 'auth/too-many-requests' ? 'Aguarde — limite atingido.' : 'Erro';
      btn.textContent = msg;
      setTimeout(function () {
        btn.disabled = false;
        btn.textContent = 'Reenviar e-mail';
      }, 4000);
    }
  }
}

function startResendCooldown(btn, secs) {
  if (!btn) return;
  btn.disabled = true;
  var tick = function () {
    btn.textContent = 'Aguarde ' + secs + 's';
    if (secs <= 0) {
      btn.disabled = false;
      btn.textContent = 'Reenviar e-mail';
      return;
    }
    secs--;
    setTimeout(tick, 1000);
  };
  tick();
}

async function recheckVerification() {
  var btn = $('verifyBannerCheckBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Verificando…';
  }
  try {
    var fb = window.AppliqueiFirebase;
    var u = fb && fb.auth && fb.auth.currentUser;
    if (!u) throw new Error('not_authenticated');
    await u.reload();
    if (u.emailVerified) {
      ensureVerifyBanner(false);
      try {
        await u.getIdToken(true);
      } catch (_) {} // força refresh do token
      await refresh(false);
    } else if (btn) {
      btn.textContent = 'Ainda não verificado';
      setTimeout(function () {
        btn.disabled = false;
        btn.textContent = 'Já verifiquei';
      }, 3000);
    }
  } catch (e) {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Já verifiquei';
    }
  }
}

function needsEmailVerification() {
  var fb = window.AppliqueiFirebase;
  var u = fb && fb.auth && fb.auth.currentUser;
  if (!u || !u.email) return false;
  // Só mostra para quem entrou via e-mail/senha — provedores OAuth
  // (Google) sempre vêm com emailVerified=true.
  var hasPasswordProvider =
    Array.isArray(u.providerData) &&
    u.providerData.some(function (p) {
      return p.providerId === 'password';
    });
  return hasPasswordProvider && !u.emailVerified;
}

function ensureTrialBanner(daysLeft) {
  var b = $('trialBanner');
  if (daysLeft <= 0) {
    if (b) b.remove();
    clearTrialBannerOffset();
    return;
  }
  if (!b) {
    b = document.createElement('div');
    b.id = 'trialBanner';
    b.style.cssText =
      'position:fixed;top:0;left:0;right:0;z-index:9000;background:#059669;color:#fff;font-family:Figtree,sans-serif;font-size:13px;padding:8px 14px;display:flex;align-items:center;justify-content:center;gap:12px;box-shadow:0 2px 6px rgba(0,0,0,.12);';
    b.innerHTML =
      '<span id="trialBannerText"></span><button type="button" id="trialBannerBtn" style="background:#fff;color:#059669;border:none;border-radius:6px;padding:5px 10px;font-weight:600;font-size:12px;cursor:pointer;">Assinar agora</button>';
    document.body.appendChild(b);
    $('trialBannerBtn').addEventListener('click', openSubscribeForm);
    if (typeof ResizeObserver === 'function') {
      try {
        new ResizeObserver(function () {
          syncTrialBannerOffset(b);
        }).observe(b);
      } catch (_) {}
    }
    window.addEventListener('resize', function () {
      syncTrialBannerOffset(b);
    });
  }
  var txt =
    daysLeft === 1
      ? 'Último dia da avaliação gratuita.'
      : 'Avaliação gratuita: ' + daysLeft + ' dias restantes.';
  $('trialBannerText').textContent = txt;
  syncTrialBannerOffset(b);
}

async function authedFetch(path, opts) {
  var fb = window.AppliqueiFirebase;
  var u = fb && fb.auth && fb.auth.currentUser;
  if (!u) throw new Error('not_authenticated');
  var token = await u.getIdToken();
  // `apiBase` troca o prefixo: o resgate de cupom mora em /api/user (teto de
  // 12 funções da Vercel), não em /api/billing.
  var base = opts && opts.apiBase != null ? opts.apiBase : API;
  var r = await fetch(
    base + path,
    Object.assign({}, opts, {
      headers: Object.assign(
        {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
        },
        (opts && opts.headers) || {}
      ),
    })
  );
  var text = await r.text();
  var data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch (parseErr) {
    // Resposta não-JSON (ex.: 404 do Vercel devolve HTML "The page
    // could not be found"). Erro genérico estruturado em vez do
    // críptico "Unexpected token 'T'" — mensagem útil pro usuário.
    var pe = new Error(
      r.status === 404
        ? 'Recurso indisponível no momento. Tente novamente em instantes.'
        : 'Resposta inválida do servidor. Atualize a página e tente outra vez.'
    );
    pe.detail = { error: 'invalid_response', status: r.status, body: text.slice(0, 200) };
    pe.code = 'invalid_response';
    throw pe;
  }
  if (!r.ok) {
    // Email não verificado: backend responde 403 email_not_verified quando
    // EMAIL_VERIFY_ENFORCE=true. Front delega o gate visual ao
    // onAuthStateChanged (que já força reload em emailVerified), aqui só
    // sinaliza o estado para quem chamou.
    if (r.status === 403 && data.error === 'email_not_verified') {
      try {
        await u.reload();
      } catch (_) {}
      // Se ainda não está verificado, lança erro estruturado.
      if (!u.emailVerified) {
        var ev = new Error('email_not_verified');
        ev.detail = data;
        ev.code = 'email_not_verified';
        throw ev;
      }
      // Caso raro: usuário verificou no meio do fetch. Retry com token fresh.
      var t2 = await u.getIdToken(true);
      var r2 = await fetch(
        base + path,
        Object.assign({}, opts, {
          headers: Object.assign(
            {
              Authorization: 'Bearer ' + t2,
              'Content-Type': 'application/json',
            },
            (opts && opts.headers) || {}
          ),
        })
      );
      var t2text = await r2.text();
      var t2data;
      try {
        t2data = t2text ? JSON.parse(t2text) : {};
      } catch (_) {
        t2data = { error: 'invalid_response' };
      }
      if (!r2.ok) {
        var e2 = new Error(t2data.error || 'http_' + r2.status);
        e2.detail = t2data;
        throw e2;
      }
      return t2data;
    }
    // Limite de tentativas de pagamento (api/_lib/limite-pagamento.js): a
    // mensagem do servidor já é a frase para o usuário.
    if (r.status === 429 && data.error === 'rate_limited') {
      var lim = new Error(data.detail || 'Muitas tentativas. Espere um pouco e tente de novo.');
      lim.detail = data;
      lim.code = 'rate_limited';
      throw lim;
    }
    if (r.status === 429 && data.error === 'too_many_trials') {
      var rl = new Error('too_many_trials');
      rl.detail = data;
      rl.code = 'too_many_trials';
      throw rl;
    }
    var msg = data.error || 'http_' + r.status;
    if (data.code) msg += ' (' + data.code + ')';
    if (data.detail) msg += ': ' + data.detail;
    if (data.asaasErrors) {
      try {
        msg += ' — Asaas: ' + JSON.stringify(data.asaasErrors);
      } catch (_) {}
    }
    var err = new Error(msg);
    err.detail = data;
    throw err;
  }
  return data;
}

// Reasons "duras" que indicam ausência de direito de uso. Acionam o
// purge do cache local para que remover o modal via DevTools não dê
// acesso ao que foi sincronizado antes do bloqueio. NÃO inclui
// pending_payment (usuário acabou de assinar, está aguardando webhook).
var HARD_BLOCK_REASONS = {
  trial_expired: 1,
  overdue: 1,
  card_reproved: 1,
  chargeback: 1,
  cancelled: 1,
  refunded: 1,
  no_billing: 1,
};
function purgeLocalCacheIfBlocked(access) {
  if (!access || access.status !== 'blocked') return;
  if (!HARD_BLOCK_REASONS[access.reason]) return;
  try {
    if (
      window.AppliqueiCloudSync &&
      typeof window.AppliqueiCloudSync.purgeLocalCache === 'function'
    ) {
      window.AppliqueiCloudSync.purgeLocalCache();
    }
  } catch (_) {}
}

function applyAccess(access, billing) {
  lastAccess = access;
  if (billing !== undefined && billing !== null) lastBilling = billing;
  if (!access) return;
  purgeLocalCacheIfBlocked(access);
  // Verify banner tem prioridade sobre o trial. Quando os dois deveriam
  // aparecer ao mesmo tempo, mostra só o verify (mais urgente) e o usuário
  // ainda vê a info do trial dentro do modal Minha assinatura.
  var needVerify = needsEmailVerification();
  if (access.status === 'active') {
    hideGate();
    if (needVerify) {
      ensureTrialBanner(0);
      ensureVerifyBanner(true);
    } else {
      ensureVerifyBanner(false);
      ensureTrialBanner(0);
    }
    stopPolling();
    return;
  }
  if (access.status === 'trial') {
    hideGate();
    // U2: se o usuário já assinou (subscriptionId existe e não é
    // INACTIVE) mas a primeira fatura ainda está PENDING, o backend
    // devolve trial — a cascata "active" do computeAccess exige
    // lastPaymentStatus pago. Mostrar "Assinar agora" aqui é enganoso:
    // a assinatura já está criada, só falta o webhook confirmar.
    // O hero de Minha assinatura já trata este caso ("Pagamento já em
    // curso · estamos confirmando"); aqui apenas escondemos o banner.
    var hasPendingSub =
      lastBilling &&
      lastBilling.subscriptionId &&
      lastBilling.subscriptionStatus &&
      lastBilling.subscriptionStatus !== 'INACTIVE';
    if (hasPendingSub) {
      ensureTrialBanner(0);
      if (needVerify) ensureVerifyBanner(true);
      else ensureVerifyBanner(false);
      stopPolling();
      return;
    }
    if (needVerify) {
      ensureTrialBanner(0);
      ensureVerifyBanner(true);
    } else {
      ensureVerifyBanner(false);
      ensureTrialBanner(access.trialDaysLeft || 0);
    }
    stopPolling();
    return;
  }
  ensureVerifyBanner(false);
  ensureTrialBanner(0);
  if (access.status === 'pending_payment') {
    if (access.reason === 'risk_analysis') {
      showGate(
        'Cartão em análise',
        'A Asaas está verificando este pagamento. Aguarde alguns minutos — atualizamos automaticamente.'
      );
    } else {
      showGate(
        'Aguardando confirmação de pagamento',
        'A sua assinatura está ativa. Estamos aguardando a confirmação do pagamento pela Asaas.'
      );
    }
  } else if (access.reason === 'overdue') {
    showGate(
      'Assinatura em atraso',
      'Identificamos um pagamento em atraso. Troque o método de pagamento ou pague a fatura pendente.'
    );
  } else if (access.reason === 'card_reproved') {
    showGate(
      'Cartão recusado',
      'A Asaas recusou a cobrança no cartão. Tente outro cartão ou outra forma de pagamento.'
    );
  } else if (access.reason === 'chargeback') {
    showGate(
      'Chargeback em curso',
      'Há um chargeback em curso para esta assinatura. Fale com o suporte para regularizar.'
    );
  } else if (access.reason === 'cancelled') {
    showGate(
      'Assinatura cancelada',
      'A sua assinatura foi cancelada. Para voltar a usar a plataforma, crie uma nova assinatura.'
    );
  } else if (access.reason === 'refunded') {
    showGate(titleForAccess(access), subForAccess(access));
  } else if (access.reason === 'trial_expired') {
    showGate(
      'Avaliação gratuita terminou',
      'Os seus 7 dias gratuitos terminaram. Assine para continuar usando.'
    );
  } else {
    showGate('Assinatura necessária', 'O acesso à plataforma requer uma assinatura ativa.');
  }
  var refundBtn = $('billingRefundBtn');
  if (refundBtn) {
    refundBtn.style.display =
      access.reason === 'refunded' && pedidoDeDevolucao(lastBilling) ? '' : 'none';
  }
  updateGatePrices();
  startPolling();
}

function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(function () {
    refresh(false);
  }, POLL_MS);
}
function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

// ═══ CONVITE (fase de testes) ═══
//
// Com o cadastro fechado (api/_lib/convites.js), uma conta nova só ganha
// acesso se o /init receber um código de convite. O código chega por três
// caminhos: o link do convite (?convite=BETA-...), o campo da aba "Criar
// conta" (appliquei-auth-gate.js) ou a tela abaixo, que aparece quando o
// servidor pede o código — o caso de quem entrou pelo Google sem o link.
//
// localStorage e não sessionStorage: no cadastro por e-mail a pessoa
// confirma o endereço clicando no link do e-mail, que abre OUTRA aba — o
// código precisa estar lá quando o /init finalmente rodar.
var CONVITE_KEY = 'appliquei_pending_convite';
var ERROS_CONVITE = {
  convite_obrigatorio: 1,
  convite_invalido: 1,
  convite_usado: 1,
  convite_cancelado: 1,
};
function lerConvitePendente() {
  try {
    return localStorage.getItem(CONVITE_KEY) || '';
  } catch (_) {
    return '';
  }
}
function guardarConvitePendente(c) {
  try {
    if (c) localStorage.setItem(CONVITE_KEY, c);
    else localStorage.removeItem(CONVITE_KEY);
  } catch (_) {}
}
(function capturarConviteDaUrl() {
  try {
    var c = new URLSearchParams(location.search).get('convite');
    if (c) guardarConvitePendente(String(c).trim().slice(0, 40));
  } catch (_) {}
})();

function esconderPedidoConvite() {
  var el = document.getElementById('conviteGate');
  if (el) el.remove();
  document.body.style.overflow = '';
}
function mostrarPedidoConvite(erro, detalhe) {
  var el = document.getElementById('conviteGate');
  if (!el) {
    el = document.createElement('div');
    el.id = 'conviteGate';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'conviteGateTitulo');
    el.style.cssText =
      'position:fixed;inset:0;z-index:100000;background:var(--cor-fundo,#f4f6f5);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto;';
    el.innerHTML =
      '<div style="width:100%;max-width:400px;background:var(--cor-superficie,#fff);border:1px solid var(--cor-borda,#d4dad7);border-radius:16px;padding:28px 24px;box-shadow:0 10px 30px rgba(0,0,0,.08);">' +
      '<div style="font-size:30px;line-height:1;margin-bottom:10px;" aria-hidden="true">🎟️</div>' +
      '<h2 id="conviteGateTitulo" style="font-size:20px;margin:0 0 6px;color:var(--cor-texto-principal,#1c2b24);">Acesso por convite</h2>' +
      '<p style="font-size:13.5px;line-height:1.55;color:var(--cor-texto-secundario,#4b5c54);margin:0 0 18px;">O Appliquei está em fase de testes fechados. Digite o código de convite que você recebeu para liberar sua conta.</p>' +
      '<label for="conviteGateCodigo" style="display:block;font-size:12.5px;font-weight:600;margin-bottom:6px;color:var(--cor-texto-principal,#1c2b24);">Código de convite</label>' +
      '<input id="conviteGateCodigo" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" placeholder="BETA-XXXX-XXXX" style="width:100%;box-sizing:border-box;padding:12px 14px;font-size:16px;letter-spacing:1px;text-transform:uppercase;border:1px solid var(--cor-borda,#d4dad7);border-radius:10px;background:var(--cor-branco,#fff);color:var(--cor-texto-principal,#1c2b24);">' +
      '<div id="conviteGateErro" role="alert" style="display:none;margin-top:10px;font-size:13px;color:var(--cor-erro,#c0392b);"></div>' +
      '<button type="button" id="conviteGateOk" style="width:100%;margin-top:16px;padding:12px;border:0;border-radius:10px;background:var(--cor-primaria,#1f7a52);color:#fff;font-size:15px;font-weight:600;cursor:pointer;">Liberar acesso</button>' +
      '<button type="button" id="conviteGateSair" style="width:100%;margin-top:8px;padding:10px;border:0;background:transparent;color:var(--cor-texto-secundario,#4b5c54);font-size:13px;cursor:pointer;">Sair e entrar com outra conta</button>' +
      '</div>';
    document.body.appendChild(el);
    var enviar = function () {
      var inp = document.getElementById('conviteGateCodigo');
      var cod = ((inp && inp.value) || '').trim();
      if (!cod) {
        mostrarErroConvite('Digite o código de convite.');
        return;
      }
      var btn = document.getElementById('conviteGateOk');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Verificando…';
      }
      guardarConvitePendente(cod);
      initBilling().finally(function () {
        var b = document.getElementById('conviteGateOk');
        if (b) {
          b.disabled = false;
          b.textContent = 'Liberar acesso';
        }
      });
    };
    document.getElementById('conviteGateOk').addEventListener('click', enviar);
    document.getElementById('conviteGateCodigo').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') enviar();
    });
    document.getElementById('conviteGateSair').addEventListener('click', function () {
      guardarConvitePendente('');
      esconderPedidoConvite();
      try {
        window.AppliqueiFirebase.auth.signOut();
      } catch (_) {}
    });
  }
  document.body.style.overflow = 'hidden';
  // O primeiro pedido (convite_obrigatorio) não é erro: é a explicação.
  if (erro && erro !== 'convite_obrigatorio') mostrarErroConvite(detalhe || erro);
  var campo = document.getElementById('conviteGateCodigo');
  if (campo && document.activeElement !== campo) {
    try {
      campo.focus();
    } catch (_) {}
  }
}
function mostrarErroConvite(msg) {
  var e = document.getElementById('conviteGateErro');
  if (!e) return;
  e.textContent = msg;
  e.style.display = msg ? 'block' : 'none';
}

async function initBilling() {
  var pending = '';
  // Applicash desligado: nenhum cupom vai para o /init (o servidor também
  // ignora, com APPLICASH_ENABLED desligado).
  try {
    if (window.APPLICASH_ATIVO === true)
      pending = sessionStorage.getItem('appliquei_pending_referral') || '';
  } catch (_) {}
  var convite = lerConvitePendente();
  var bodyObj = pending ? { referralCode: pending } : {};
  if (convite) bodyObj.convite = convite;
  try {
    var r = await authedFetch('/init', { method: 'POST', body: JSON.stringify(bodyObj) });
    try {
      sessionStorage.removeItem('appliquei_pending_referral');
    } catch (_) {}
    guardarConvitePendente('');
    esconderPedidoConvite();
    applyAccess(r.access, r.billing);
    // Conta que já existia: o convite não serviu, mas o acesso dela segue.
    if (r.avisoConvite && typeof window.mostrarToast === 'function') {
      window.mostrarToast(
        r.avisoConvite.detail || 'O código de convite não pôde ser usado.',
        'aviso'
      );
    } else if (
      r.access &&
      r.access.reason === 'courtesy' &&
      convite &&
      typeof window.mostrarToast === 'function'
    ) {
      window.mostrarToast(
        'Convite aceito — bem-vindo(a) ao grupo de testadores do Appliquei!',
        'sucesso'
      );
    }
  } catch (e) {
    console.warn('[billing] init', e);
    if (e.detail && ERROS_CONVITE[e.detail.error]) {
      // Código ruim não fica guardado para a próxima tentativa automática
      // (a cada 5 min / ao voltar para a aba) repetir o mesmo erro.
      if (e.detail.error !== 'convite_obrigatorio') guardarConvitePendente('');
      mostrarPedidoConvite(e.detail.error, e.detail.detail);
      return;
    }
    var refErr =
      e.detail &&
      (e.detail.error === 'invalid_referral_code' ||
        e.detail.error === 'referral_code_not_found' ||
        e.detail.error === 'self_referral_not_allowed');
    if (refErr && pending) {
      try {
        sessionStorage.removeItem('appliquei_pending_referral');
      } catch (_) {}
      try {
        var r2 = await authedFetch('/init', {
          method: 'POST',
          body: JSON.stringify(convite ? { convite: convite } : {}),
        });
        guardarConvitePendente('');
        applyAccess(r2.access, r2.billing);
        var msg =
          e.detail.error === 'self_referral_not_allowed'
            ? 'Não é possível usar o seu próprio cupom — a conta foi criada sem cupom.'
            : 'O cupom informado não foi encontrado — a conta foi criada sem cupom.';
        showErr(msg);
        // showErr escreve DENTRO do portão de pagamento, que fica escondido
        // durante o trial: sem o toast, quem errou o cupom nunca sabia.
        if (typeof window.mostrarToast === 'function') window.mostrarToast(msg, 'aviso');
        return;
      } catch (e2) {
        console.warn('[billing] init retry', e2);
        showGate(
          'Não foi possível verificar a sua assinatura',
          'Tente novamente. Se persistir, fale com o suporte.'
        );
        showErr(e2.message || 'Erro de rede.');
        return;
      }
    }
    if (e.detail && e.detail.error === 'self_referral_not_allowed') {
      showGate('Cupom inválido', 'Não é possível usar o seu próprio cupom.');
    } else if (
      e.detail &&
      (e.detail.error === 'invalid_referral_code' || e.detail.error === 'referral_code_not_found')
    ) {
      showGate(
        'Cupom inválido',
        'O cupom informado não foi encontrado. Crie a conta sem cupom ou peça outro.'
      );
    } else {
      showGate(
        'Não foi possível verificar a sua assinatura',
        'Tente novamente. Se persistir, fale com o suporte.'
      );
    }
    showErr(e.message || 'Erro de rede.');
  }
}

async function fetchMe() {
  return authedFetch('/me', { method: 'GET' });
}

function fmtBRL(cents) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// Validação CPF/CNPJ com dígito verificador. Espelha api/_lib/cpf-cnpj.js
// para falhar cedo no cliente antes de chegar ao Asaas.
function isValidCpf(c) {
  c = String(c || '').replace(/\D+/g, '');
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  var s = 0,
    i;
  for (i = 0; i < 9; i++) s += parseInt(c[i], 10) * (10 - i);
  var d1 = (s * 10) % 11;
  if (d1 === 10) d1 = 0;
  if (d1 !== parseInt(c[9], 10)) return false;
  s = 0;
  for (i = 0; i < 10; i++) s += parseInt(c[i], 10) * (11 - i);
  var d2 = (s * 10) % 11;
  if (d2 === 10) d2 = 0;
  return d2 === parseInt(c[10], 10);
}
function isValidCnpj(c) {
  c = String(c || '').replace(/\D+/g, '');
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  var w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  var w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  var s = 0,
    i;
  for (i = 0; i < 12; i++) s += parseInt(c[i], 10) * w1[i];
  var d1 = s % 11;
  d1 = d1 < 2 ? 0 : 11 - d1;
  if (d1 !== parseInt(c[12], 10)) return false;
  s = 0;
  for (i = 0; i < 13; i++) s += parseInt(c[i], 10) * w2[i];
  var d2 = s % 11;
  d2 = d2 < 2 ? 0 : 11 - d2;
  return d2 === parseInt(c[13], 10);
}
function isValidCpfCnpj(v) {
  var c = String(v || '').replace(/\D+/g, '');
  if (c.length === 11) return isValidCpf(c);
  if (c.length === 14) return isValidCnpj(c);
  return false;
}

function ensureMyAccountStyles() {
  if ($('appliqueiMyAccountStyles')) return;
  var s = document.createElement('style');
  s.id = 'appliqueiMyAccountStyles';
  s.textContent = [
    // Tokens locais do modal. Antes eram ~100 hex de tema claro cravados: no modo
    // escuro do app o painel de assinatura abria como um cartão BRANCO em tela
    // cheia — o único módulo que ignorava a preferência do usuário, e logo o que
    // cobra dele. As cores SEMÂNTICAS (verde do plano, vermelho do bloqueio,
    // âmbar da pendência) continuam fixas: comunicam estado e vivem sobre fundo
    // próprio. O que virou token foi a estrutura: superfície, linha e texto.
    '#myAccountModal{--ma-superficie:#ffffff;--ma-fundo:#fafbfc;--ma-recuo:#f8fafc;' +
      '--ma-linha:#f1f5f9;--ma-borda:#e5e7eb;--ma-borda2:#cbd5e1;' +
      '--ma-tx:#0f172a;--ma-corpo:#334155;--ma-mudo:#5b6b7c;}',
    // #5b6b7c no lugar de #64748b: o original dava 4,3:1 sobre o fundo do corpo
    // e reprovava AA nos rótulos de 10–12px.
    'body.dark #myAccountModal{--ma-superficie:#141f16;--ma-fundo:#0e1611;--ma-recuo:#1a2b1d;' +
      '--ma-linha:#213029;--ma-borda:#213029;--ma-borda2:#2c4435;' +
      '--ma-tx:#e4f0e7;--ma-corpo:#c3d8c8;--ma-mudo:#8fae97;}',
    // Backdrop em vidro: blur + tint escuro com gradiente sutil radial
    // (mesmo idiom da tela de pagamento) — sensação de overlay premium.
    '#myAccountModal{backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);background:radial-gradient(1200px 600px at 50% -10%, rgba(26,58,42,.45) 0%, transparent 60%), rgba(15,23,42,.62);}',
    // Shell: cantos amplos, sombra ampla com tint colorida, divisão clara entre head/body/foot.
    '#myAccountModal .ma-shell{width:100%;max-width:760px;background:var(--ma-superficie);border-radius:22px;box-shadow:0 30px 80px -20px rgba(0,0,0,.45),0 0 0 1px rgba(255,255,255,.04);color:var(--ma-tx);font-family:Figtree,system-ui,-apple-system,Segoe UI,sans-serif;overflow:hidden;display:flex;flex-direction:column;max-height:calc(100vh - 48px);-webkit-font-smoothing:antialiased;}',
    '#myAccountModal .ma-head{display:flex;align-items:center;justify-content:space-between;padding:20px 26px;border-bottom:1px solid var(--ma-linha);background:var(--ma-superficie);}',
    '#myAccountModal .ma-head h2{font-family:Syne,sans-serif;font-size:1.3rem;margin:0;letter-spacing:-.02em;font-weight:700;color:var(--ma-tx);}',
    '#myAccountModal .ma-head .ma-close{border:none;background:transparent;cursor:pointer;width:34px;height:34px;line-height:1;color:var(--ma-mudo);border-radius:10px;display:inline-flex;align-items:center;justify-content:center;font-size:22px;transition:background .15s ease,color .15s ease;}',
    '#myAccountModal .ma-head .ma-close:hover{background:var(--ma-linha);color:var(--ma-tx);}',
    '#myAccountModal .ma-body{overflow-y:auto;padding:22px 26px 26px;background:var(--ma-fundo);}',
    // Hero: gradients refinados com sombras tonais; cantos 16px; tipografia maior.
    '#myAccountModal .ma-hero{position:relative;padding:20px 22px;border-radius:16px;background:linear-gradient(135deg,#047857 0%,#059669 50%,#10b981 100%);color:#fff;box-shadow:0 12px 32px -8px rgba(5,150,105,.45),0 0 0 1px rgba(255,255,255,.06) inset;overflow:hidden;}',
    '#myAccountModal .ma-hero::after{content:"";position:absolute;inset:0;background:radial-gradient(600px 200px at 100% 0%, rgba(255,255,255,.12), transparent 60%);pointer-events:none;}',
    '#myAccountModal .ma-hero.is-trial{background:linear-gradient(135deg,#0369a1 0%,#0891b2 50%,#06b6d4 100%);box-shadow:0 12px 32px -8px rgba(8,145,178,.45),0 0 0 1px rgba(255,255,255,.06) inset;}',
    '#myAccountModal .ma-hero.is-blocked{background:linear-gradient(135deg,#b91c1c 0%,#dc2626 50%,#ef4444 100%);box-shadow:0 12px 32px -8px rgba(220,38,38,.45),0 0 0 1px rgba(255,255,255,.06) inset;}',
    '#myAccountModal .ma-hero.is-pending{background:linear-gradient(135deg,#a16207 0%,#ca8a04 50%,#eab308 100%);box-shadow:0 12px 32px -8px rgba(202,138,4,.45),0 0 0 1px rgba(255,255,255,.06) inset;}',
    '#myAccountModal .ma-hero.is-inactive{background:linear-gradient(135deg,var(--ma-corpo) 0%,var(--ma-corpo) 50%,var(--ma-mudo) 100%);box-shadow:0 12px 32px -8px rgba(71,85,105,.45),0 0 0 1px rgba(255,255,255,.06) inset;}',
    '#myAccountModal .ma-hero.is-courtesy{background:linear-gradient(135deg,#065f46 0%,#047857 45%,#0d9488 100%);box-shadow:0 12px 32px -8px rgba(13,148,136,.45),0 0 0 1px rgba(255,255,255,.06) inset;}',
    '#myAccountModal .ma-hero.is-courtesy .ma-hero-cta{color:#065f46;}',
    '#myAccountModal .ma-hero.is-oneshot{background:linear-gradient(135deg,#5b21b6 0%,#7c3aed 50%,#8b5cf6 100%);box-shadow:0 12px 32px -8px rgba(124,58,237,.45),0 0 0 1px rgba(255,255,255,.06) inset;}',
    '#myAccountModal .ma-hero > *{position:relative;z-index:1;}',
    '#myAccountModal .ma-hero-eyebrow{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:5px 11px;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.22);border-radius:999px;backdrop-filter:blur(4px);}',
    '#myAccountModal .ma-hero-title{font-family:Syne,sans-serif;font-size:1.6rem;font-weight:700;margin:12px 0 5px;letter-spacing:-.02em;line-height:1.15;}',
    '#myAccountModal .ma-hero-sub{font-size:13.5px;line-height:1.55;color:rgba(255,255,255,.94);margin:0;}',
    '#myAccountModal .ma-hero-cta{display:inline-flex;align-items:center;justify-content:center;gap:7px;margin-top:16px;padding:11px 18px;background:#fff;color:#065f46;border:none;border-radius:11px;font-size:13.5px;font-weight:700;cursor:pointer;font-family:inherit;letter-spacing:.01em;box-shadow:0 4px 12px -2px rgba(0,0,0,.18);transition:transform .1s ease,box-shadow .15s ease;}',
    '#myAccountModal .ma-hero-cta:hover{box-shadow:0 6px 16px -2px rgba(0,0,0,.22);}',
    '#myAccountModal .ma-hero-cta:active{transform:translateY(1px);}',
    '#myAccountModal .ma-hero.is-trial .ma-hero-cta{color:#0369a1;}',
    '#myAccountModal .ma-hero.is-blocked .ma-hero-cta{color:#b91c1c;}',
    '#myAccountModal .ma-hero.is-pending .ma-hero-cta{color:#a16207;}',
    '#myAccountModal .ma-hero.is-inactive .ma-hero-cta{color:var(--ma-corpo);}',
    '#myAccountModal .ma-hero.is-oneshot .ma-hero-cta{color:#5b21b6;}',
    '#myAccountModal .ma-hero-bar{margin-top:16px;background:rgba(255,255,255,.2);border-radius:999px;height:8px;overflow:hidden;box-shadow:inset 0 1px 2px rgba(0,0,0,.1);}',
    '#myAccountModal .ma-hero-bar > span{display:block;height:100%;background:#fff;border-radius:999px;transition:width .6s ease;box-shadow:0 1px 2px rgba(0,0,0,.08);}',
    '#myAccountModal .ma-hero-meta{display:flex;justify-content:space-between;font-size:11.5px;color:rgba(255,255,255,.9);margin-top:7px;letter-spacing:.02em;font-weight:500;}',
    // Section spacing maior; título com letter-spacing maior — visual mais arejado.
    '#myAccountModal .ma-section{margin-top:24px;}',
    '#myAccountModal .ma-section-title{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--ma-mudo);margin:0 0 10px;display:flex;align-items:center;gap:7px;}',
    '#myAccountModal .ma-section-title i{color:#059669;font-size:13px;}',
    '#myAccountModal .ma-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;}',
    '#myAccountModal .ma-grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}',
    // Cards: padding maior, border slate-200, hover lift sutil. Valores grandes em Syne.
    '#myAccountModal .ma-card{background:var(--ma-superficie);border:1px solid var(--ma-borda);border-radius:14px;padding:14px 16px;transition:border-color .15s ease,box-shadow .15s ease;}',
    '#myAccountModal .ma-card:hover{border-color:var(--ma-borda2);box-shadow:0 2px 6px rgba(15,23,42,.04);}',
    '#myAccountModal .ma-card-label{font-size:10.5px;font-weight:700;color:var(--ma-mudo);text-transform:uppercase;letter-spacing:.08em;}',
    '#myAccountModal .ma-card-value{font-family:Syne,sans-serif;font-size:20px;font-weight:700;color:var(--ma-tx);margin-top:4px;line-height:1.2;letter-spacing:-.02em;}',
    '#myAccountModal .ma-card-foot{font-size:11.5px;color:var(--ma-mudo);margin-top:5px;line-height:1.4;}',
    '#myAccountModal .ma-badge{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.01em;}',
    '#myAccountModal .ma-badge.ok{background:#ecfdf5;color:#065f46;}',
    '#myAccountModal .ma-badge.warn{background:#fef3c7;color:#92400e;}',
    '#myAccountModal .ma-badge.bad{background:#fee2e2;color:#991b1b;}',
    '#myAccountModal .ma-badge.muted{background:var(--ma-linha);color:var(--ma-corpo);}',
    'body.dark #myAccountModal .ma-badge.ok{background:#052e1a;color:#6ee7b7;}',
    'body.dark #myAccountModal .ma-badge.warn{background:#2d1a00;color:#fcd34d;}',
    'body.dark #myAccountModal .ma-badge.bad{background:#2d0a0a;color:#fca5a5;}',
    // Rows: padding maior, ícone com leve sombra interna, hover state.
    '#myAccountModal .ma-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;background:var(--ma-superficie);border:1px solid var(--ma-borda);border-radius:12px;transition:border-color .15s ease;}',
    '#myAccountModal .ma-row:hover{border-color:var(--ma-borda2);}',
    '#myAccountModal .ma-row + .ma-row{margin-top:8px;}',
    '#myAccountModal .ma-row-main{display:flex;align-items:center;gap:11px;min-width:0;flex:1;}',
    '#myAccountModal .ma-row-icon{flex:0 0 36px;height:36px;border-radius:10px;background:#ecfdf5;color:#065f46;display:flex;align-items:center;justify-content:center;font-size:17px;box-shadow:inset 0 0 0 1px rgba(5,150,105,.1);}',
    // Ícones de linha: os fundos pastel são de tema claro. No escuro viravam
    // quadradinhos brancos. Os dois inline (cupom, documento) vêm do render e
    // ganham override por atributo.
    'body.dark #myAccountModal .ma-row-icon{background:#052e1a;color:#6ee7b7;box-shadow:inset 0 0 0 1px rgba(110,231,183,.16);}',
    'body.dark #myAccountModal .ma-row-icon[style*="fef3c7"]{background:#2d1a00 !important;color:#fcd34d !important;}',
    'body.dark #myAccountModal .ma-row-icon[style*="f1f5f9"]{background:#1a2b1d !important;color:#c3d8c8 !important;box-shadow:inset 0 0 0 1px rgba(195,216,200,.14) !important;}',
    '#myAccountModal .ma-row-text{font-size:13.5px;color:var(--ma-tx);min-width:0;font-weight:600;line-height:1.35;}',
    '#myAccountModal .ma-row-text small{display:block;font-size:12px;color:var(--ma-mudo);margin-top:2px;font-weight:500;}',
    '#myAccountModal .ma-row-action{flex:0 0 auto;}',
    // Buttons: ghost padrão; primary com gradient verde (alinhado com .bg-cta).
    '#myAccountModal .ma-btn{border:1.5px solid var(--ma-borda);background:var(--ma-superficie);cursor:pointer;padding:8px 14px;border-radius:10px;font-size:12.5px;color:var(--ma-corpo);font-weight:600;font-family:inherit;transition:all .15s ease;display:inline-flex;align-items:center;justify-content:center;gap:5px;letter-spacing:.01em;}',
    '#myAccountModal .ma-btn:hover{background:var(--ma-recuo);border-color:var(--ma-borda2);color:var(--ma-tx);}',
    '#myAccountModal .ma-btn:active{transform:translateY(1px);}',
    '#myAccountModal .ma-btn-primary{border:none;background:linear-gradient(180deg,#10b981 0%,#059669 100%);color:#fff;box-shadow:0 2px 8px -1px rgba(5,150,105,.35),inset 0 1px 0 rgba(255,255,255,.18);padding:9px 16px;}',
    '#myAccountModal .ma-btn-primary:hover{background:linear-gradient(180deg,#10b981 0%,#047857 100%);color:#fff;border:none;box-shadow:0 4px 12px -2px rgba(5,150,105,.45),inset 0 1px 0 rgba(255,255,255,.18);}',
    '#myAccountModal .ma-btn-danger{border:none;background:var(--ma-superficie);color:#991b1b;text-decoration:none;padding:8px 14px;border-radius:10px;font-weight:600;font-size:12.5px;}',
    '#myAccountModal .ma-btn-danger:hover{background:#fef2f2;color:#7f1d1d;}',
    // #991b1b é vermelho de tema claro: sobre a superfície escura dava 2,04:1.
    'body.dark #myAccountModal .ma-btn-danger{color:#fca5a5;}',
    'body.dark #myAccountModal .ma-btn-danger:hover{background:#2d0a0a;color:#fecaca;}',
    // ---- Bloco de cobrança: uma decisão, uma ação ----------------------
    // O tamanho do valor e a largura do botão são a hierarquia: o cliente
    // precisa ver QUANTO e clicar em UM lugar, sem comparar linhas.
    '#myAccountModal .ma-cobranca{border-radius:16px;padding:18px 18px 16px;border:1px solid var(--ma-borda);background:var(--ma-superficie);}',
    '#myAccountModal .ma-cobranca.bad{border-color:#fecaca;background:linear-gradient(180deg,#fef2f2 0%,var(--ma-superficie) 62%);}',
    '#myAccountModal .ma-cobranca.warn{border-color:#fde68a;background:linear-gradient(180deg,#fffbeb 0%,var(--ma-superficie) 62%);}',
    '#myAccountModal .ma-cobranca.ok{border-color:#a7f3d0;background:linear-gradient(180deg,#ecfdf5 0%,var(--ma-superficie) 62%);}',
    'body.dark #myAccountModal .ma-cobranca.bad{border-color:#7f1d1d;background:linear-gradient(180deg,#2d0a0a 0%,var(--ma-superficie) 62%);}',
    'body.dark #myAccountModal .ma-cobranca.warn{border-color:#854f0b;background:linear-gradient(180deg,#2d1a00 0%,var(--ma-superficie) 62%);}',
    'body.dark #myAccountModal .ma-cobranca.ok{border-color:#065f3a;background:linear-gradient(180deg,#052e1a 0%,var(--ma-superficie) 62%);}',
    '#myAccountModal .ma-cob-selo{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;}',
    '#myAccountModal .ma-cob-selo.bad{color:#b91c1c;}',
    '#myAccountModal .ma-cob-selo.warn{color:#a16207;}',
    '#myAccountModal .ma-cob-selo.ok{color:#047857;}',
    'body.dark #myAccountModal .ma-cob-selo.bad{color:#fca5a5;}',
    'body.dark #myAccountModal .ma-cob-selo.warn{color:#fcd34d;}',
    'body.dark #myAccountModal .ma-cob-selo.ok{color:#6ee7b7;}',
    '#myAccountModal .ma-cob-valorao{font-family:"DM Mono",ui-monospace,monospace;font-size:34px;font-weight:500;letter-spacing:-.03em;color:var(--ma-tx);margin:10px 0 2px;font-variant-numeric:tabular-nums;line-height:1.05;}',
    '#myAccountModal .ma-cob-venc{font-size:13px;color:var(--ma-corpo);margin-bottom:15px;}',
    '#myAccountModal .ma-cob-total{font-weight:700;color:var(--ma-tx);}',
    // A ação primária ocupa a largura inteira: não há segunda opção com que comparar.
    '#myAccountModal .ma-cob-cta{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;box-sizing:border-box;padding:14px 18px;border-radius:12px;background:linear-gradient(135deg,#047857,#059669);color:#fff;font-size:15px;font-weight:700;text-decoration:none;border:none;cursor:pointer;font-family:inherit;box-shadow:0 8px 18px -8px rgba(5,150,105,.55);transition:transform .12s ease,box-shadow .15s ease;}',
    '#myAccountModal .ma-cob-cta:hover{box-shadow:0 10px 22px -8px rgba(5,150,105,.65);}',
    '#myAccountModal .ma-cob-cta:active{transform:scale(.985);}',
    '#myAccountModal .ma-cob-cta:focus-visible{outline:2px solid #059669;outline-offset:3px;}',
    '#myAccountModal .ma-cob-indisp{padding:12px 14px;border-radius:11px;background:var(--ma-recuo);color:var(--ma-corpo);font-size:12.5px;line-height:1.5;}',
    '#myAccountModal .ma-cob-nota{margin:11px 0 0;font-size:12.5px;line-height:1.55;color:var(--ma-mudo);}',
    '#myAccountModal .ma-cob-nota strong{color:var(--ma-corpo);}',
    '#myAccountModal .ma-cob-alt{display:inline-flex;align-items:center;min-height:40px;margin-top:4px;font-size:12.5px;font-weight:600;color:#047857;text-decoration:underline;text-underline-offset:3px;}',
    'body.dark #myAccountModal .ma-cob-alt{color:#6ee7b7;}',
    // Faturas seguintes: informam, não competem. Sem botão, de propósito.
    '#myAccountModal .ma-cob-depois{margin-top:14px;border:1px solid var(--ma-borda);border-radius:13px;overflow:hidden;background:var(--ma-superficie);}',
    '#myAccountModal .ma-cob-depois-tit{padding:10px 14px;background:var(--ma-recuo);font-size:10.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--ma-mudo);}',
    '#myAccountModal .ma-cob-linha{display:flex;align-items:center;gap:10px;padding:11px 14px;border-top:1px solid var(--ma-linha);font-size:13px;color:var(--ma-corpo);}',
    '#myAccountModal .ma-cob-depois .ma-cob-linha:first-of-type{border-top:none;}',
    '#myAccountModal .ma-cob-data{font-variant-numeric:tabular-nums;}',
    '#myAccountModal .ma-cob-valor{margin-left:auto;font-family:"DM Mono",ui-monospace,monospace;font-weight:600;color:var(--ma-tx);font-variant-numeric:tabular-nums;}',
    '#myAccountModal .ma-cob-linha .ma-badge{flex-shrink:0;}',
    // Previsões recolhidas: não são dívida e não devem parecer uma.
    '#myAccountModal .ma-cob-previstas{margin-top:12px;border:1px solid var(--ma-borda);border-radius:13px;background:var(--ma-superficie);overflow:hidden;}',
    '#myAccountModal .ma-cob-previstas summary{padding:12px 14px;cursor:pointer;font-size:12.5px;font-weight:700;color:var(--ma-mudo);list-style:none;display:flex;align-items:center;gap:7px;}',
    '#myAccountModal .ma-cob-previstas summary::-webkit-details-marker{display:none;}',
    '#myAccountModal .ma-cob-previstas summary::after{content:"\\25BE";margin-left:auto;font-size:11px;transition:transform .18s ease;}',
    '#myAccountModal .ma-cob-previstas[open] summary::after{transform:rotate(180deg);}',
    '#myAccountModal .ma-cob-previstas summary:focus-visible{outline:2px solid #059669;outline-offset:-2px;}',
    '#myAccountModal .ma-cob-previstas-corpo{padding:0 14px 12px;}',
    '#myAccountModal .ma-cob-previstas-corpo .ma-cob-linha{padding-left:0;padding-right:0;}',
    '@media (prefers-reduced-motion:reduce){#myAccountModal .ma-cob-cta,#myAccountModal .ma-cob-previstas summary::after{transition:none;}}',
    // ---- Grade de planos ------------------------------------------------
    '#myAccountModal .ma-planos{display:grid;grid-template-columns:1fr;gap:12px;}',
    '@media (max-width:460px){#myAccountModal .ma-planos{grid-template-columns:1fr;}}',
    '#myAccountModal .ma-plano{position:relative;border:1px solid var(--ma-borda);background:var(--ma-superficie);border-radius:14px;padding:16px;}',
    '#myAccountModal .ma-plano.atual{border:1.5px solid #059669;background:linear-gradient(180deg,#f0fdf4 0%,#ecfdf5 100%);box-shadow:0 0 0 4px rgba(5,150,105,.06);}',
    'body.dark #myAccountModal .ma-plano.atual{border-color:#065f3a;background:linear-gradient(180deg,#052e1a 0%,var(--ma-superficie) 100%);box-shadow:0 0 0 4px rgba(52,211,153,.08);}',
    '#myAccountModal .ma-plano.breve{background:var(--ma-recuo);}',
    '#myAccountModal .ma-plano-selo{position:absolute;top:-9px;right:14px;background:#059669;color:#fff;font-size:9.5px;font-weight:700;padding:3px 9px;border-radius:999px;letter-spacing:.06em;text-transform:uppercase;}',
    'body.dark #myAccountModal .ma-plano-selo{background:#34d399;color:#052e1a;}',
    '#myAccountModal .ma-plano-eyebrow{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;color:#047857;text-transform:uppercase;letter-spacing:.08em;}',
    'body.dark #myAccountModal .ma-plano-eyebrow{color:#6ee7b7;}',
    '#myAccountModal .ma-plano-eyebrow.em-obra{color:#92400e;}',
    'body.dark #myAccountModal .ma-plano-eyebrow.em-obra{color:#fcd34d;}',
    '#myAccountModal .ma-plano-titulo{font-family:Syne,sans-serif;font-weight:700;font-size:20px;margin-top:6px;letter-spacing:-.02em;color:var(--ma-tx);}',
    '#myAccountModal .ma-plano.breve .ma-plano-titulo{color:var(--ma-corpo);}',
    '#myAccountModal .ma-plano-desc{font-size:12.5px;color:var(--ma-corpo);margin:6px 0 12px;line-height:1.5;}',
    '#myAccountModal .ma-plano.breve .ma-plano-desc{color:var(--ma-mudo);}',
    '#myAccountModal .ma-plano-preco{display:flex;align-items:baseline;gap:4px;}',
    '#myAccountModal .ma-plano-valor{font-family:Syne,sans-serif;font-weight:700;font-size:26px;letter-spacing:-.02em;color:var(--ma-tx);}',
    '#myAccountModal .ma-plano-ciclo{font-size:12px;font-weight:500;color:var(--ma-mudo);}',
    // No card atual o fundo é o gradiente verde, mais claro que a superfície:
    // o tom "mudo" caía para 3,57:1 ali.
    '#myAccountModal .ma-plano.atual .ma-plano-ciclo{color:var(--ma-corpo);}',
    // #64748b inline no card de valor base: 3,57:1 sobre a superfície escura.
    '#myAccountModal .ma-card-sufixo{font-family:Figtree,sans-serif;font-size:12px;font-weight:500;color:var(--ma-mudo);letter-spacing:0;}',
    '#myAccountModal .ma-hist-wrap{padding:0 !important;}',
    '#myAccountModal .ma-hist{list-style:none;margin:0;padding:0;}',
    '#myAccountModal .ma-hist-item{display:flex;align-items:center;gap:10px;padding:12px 16px;border-top:1px solid var(--ma-linha);}',
    '#myAccountModal .ma-hist-item:first-child{border-top:none;}',
    '#myAccountModal .ma-hist-main{flex:1;min-width:0;}',
    '#myAccountModal .ma-hist-data{font-size:13.5px;font-weight:600;color:var(--ma-tx);font-variant-numeric:tabular-nums;}',
    '#myAccountModal .ma-hist-main small{display:block;font-size:12px;color:var(--ma-mudo);margin-top:2px;}',
    '#myAccountModal .ma-hist-valor{text-align:right;font-family:"DM Mono",ui-monospace,monospace;font-weight:600;font-size:13.5px;color:var(--ma-tx);font-variant-numeric:tabular-nums;}',
    '#myAccountModal .ma-hist-ref{display:block;font-family:Figtree,sans-serif;font-size:11px;font-weight:600;color:#059669;}',
    'body.dark #myAccountModal .ma-hist-ref{color:#6ee7b7;}',
    '#myAccountModal .ma-hist-link{flex:0 0 40px;height:40px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;color:var(--ma-corpo);border:1px solid var(--ma-borda);font-size:17px;text-decoration:none;}',
    '#myAccountModal .ma-hist-link:hover{background:var(--ma-recuo);color:var(--ma-tx);}',
    '#myAccountModal .ma-empty{padding:18px;text-align:center;color:var(--ma-mudo);font-size:13px;background:var(--ma-superficie);border:1.5px dashed var(--ma-borda);border-radius:12px;line-height:1.5;}',
    // Collapsible: visual mais limpo, chevron animado.
    '#myAccountModal .ma-collapsible{border:1px solid var(--ma-borda);border-radius:14px;overflow:hidden;background:var(--ma-superficie);transition:border-color .15s ease;}',
    '#myAccountModal .ma-collapsible:hover{border-color:var(--ma-borda2);}',
    '#myAccountModal .ma-collapsible > summary{cursor:pointer;list-style:none;padding:14px 16px;font-size:13px;font-weight:600;color:var(--ma-tx);display:flex;align-items:center;justify-content:space-between;}',
    '#myAccountModal .ma-collapsible > summary::-webkit-details-marker{display:none;}',
    '#myAccountModal .ma-collapsible > summary::after{content:"\\25BE";color:#94a3b8;transition:transform .2s ease;font-size:14px;}',
    '#myAccountModal .ma-collapsible[open] > summary{border-bottom:1px solid var(--ma-linha);}',
    '#myAccountModal .ma-collapsible[open] > summary::after{transform:rotate(180deg);color:#059669;}',
    '#myAccountModal .ma-collapsible > div{padding:14px 16px;}',
    // Alerts: borda mais marcada, ícone, fundo suave.
    '#myAccountModal .ma-alert{margin-top:16px;background:#fffbeb;border:1px solid #fde68a;color:#854d0e;border-radius:12px;padding:13px 15px;font-size:13px;line-height:1.5;display:flex;gap:9px;align-items:flex-start;}',
    '#myAccountModal .ma-alert.bad{background:#fef2f2;border-color:#fecaca;color:#991b1b;}',
    '#myAccountModal .ma-alert i{flex-shrink:0;font-size:17px;margin-top:1px;}',
    // Foot mais limpo (sem fundo cinza, alinhado com o ma-body).
    '#myAccountModal .ma-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:16px 26px;border-top:1px solid var(--ma-linha);background:var(--ma-superficie);}',
    '#myAccountModal .ma-foot-link{font-size:12px;color:var(--ma-mudo);display:inline-flex;align-items:center;gap:6px;}',
    '#myAccountModal .ma-foot-link i{color:#059669;}',
    // ---- Desistência nos 7 dias: o pedido e o andamento por cobrança ----
    '#myAccountModal .ma-arrep-box{background:var(--ma-superficie);border:1px solid var(--ma-borda);border-radius:14px;padding:14px 16px;}',
    '#myAccountModal .ma-arrep-box.bad{border-color:#fecaca;}',
    'body.dark #myAccountModal .ma-arrep-box.bad{border-color:#7f1d1d;}',
    '#myAccountModal .ma-arrep-topo{display:flex;align-items:baseline;justify-content:space-between;gap:4px 10px;flex-wrap:wrap;}',
    '#myAccountModal .ma-arrep-valor{font-family:Syne,sans-serif;font-size:19px;font-weight:700;color:var(--ma-tx);letter-spacing:-.02em;line-height:1.25;}',
    '#myAccountModal .ma-arrep-quando{font-size:12px;color:var(--ma-mudo);white-space:nowrap;}',
    '#myAccountModal .ma-arrep-msg{font-size:13px;color:var(--ma-corpo);margin:6px 0 0;line-height:1.5;}',
    '#myAccountModal .ma-arrep-itens{list-style:none;margin:12px 0 0;padding:0;}',
    '#myAccountModal .ma-arrep-item{padding:10px 0 2px;border-top:1px solid var(--ma-linha);}',
    '#myAccountModal .ma-arrep-item-linha{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13.5px;font-weight:600;color:var(--ma-tx);}',
    '#myAccountModal .ma-arrep-item small{display:block;font-size:12px;color:var(--ma-mudo);margin-top:3px;line-height:1.45;font-weight:500;}',
    '#myAccountModal .ma-arrep-acoes{margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;}',
    '#myAccountModal .ma-arrep-box .ma-alert{margin-top:10px;}',
    '#myAccountModal a.ma-btn{text-decoration:none;}',
    // ---- Celular: folha que sobe de baixo, no padrão das outras telas ----
    // Mesmo gesto dos modais do app (Appliquei_v13.0.html, "modais viram
    // folhas"): presa ao pé, com puxador, cantos só em cima, respeitando a
    // área segura do iPhone. A janela centralizada com margem parecia site.
    '@media (max-width:768px){',
    '  #myAccountModal,#subModal{align-items:flex-end !important;padding:0 !important;overflow:hidden !important;}',
    '  #myAccountModal .ma-shell{max-width:100%;max-height:94vh;max-height:94dvh;border-radius:22px 22px 0 0;animation:maFolhaSobe .26s cubic-bezier(.22,1,.36,1);}',
    '  #myAccountModal .ma-head{position:relative;padding:22px 16px 12px;}',
    '  #myAccountModal .ma-head::before{content:"";position:absolute;top:8px;left:50%;width:42px;height:5px;margin-left:-21px;border-radius:99px;background:var(--ma-borda2);}',
    '  #myAccountModal .ma-head h2{font-size:1.15rem;}',
    '  #myAccountModal .ma-head .ma-close{width:44px;height:44px;margin-right:-8px;}',
    '  #myAccountModal .ma-body{padding:14px 16px 20px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;}',
    '  #myAccountModal .ma-foot{padding:10px 16px calc(10px + env(safe-area-inset-bottom));}',
    '  #myAccountModal .ma-foot .ma-btn{min-height:44px;}',
    '  #myAccountModal .ma-section{margin-top:18px;}',
    // Hero mais baixo: o que importa (cobrança) tem de aparecer sem rolar.
    '  #myAccountModal .ma-hero{padding:16px;border-radius:16px;}',
    '  #myAccountModal .ma-hero-title{font-size:1.3rem;margin:10px 0 4px;}',
    '  #myAccountModal .ma-hero-sub{font-size:13px;}',
    '  #myAccountModal .ma-hero-cta{width:100%;min-height:48px;}',
    '  #myAccountModal .ma-cobranca{padding:16px 15px 14px;}',
    '  #myAccountModal .ma-cob-valorao{font-size:30px;}',
    '  #myAccountModal .ma-cob-cta{min-height:52px;}',
    '  #myAccountModal .ma-cob-linha{padding:12px 14px;}',
    '  #myAccountModal .ma-cob-previstas summary{min-height:48px;box-sizing:border-box;}',
    // Cards de 3 colunas viram uma lista "rótulo · valor", como os extratos
    // do app — três caixas empilhadas ocupavam a tela inteira.
    '  #myAccountModal .ma-grid-2,#myAccountModal .ma-grid-3{grid-template-columns:1fr;gap:0;border:1px solid var(--ma-borda);border-radius:14px;overflow:hidden;background:var(--ma-superficie);}',
    '  #myAccountModal .ma-grid-2 > .ma-card,#myAccountModal .ma-grid-3 > .ma-card{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"l v" "f v";column-gap:12px;align-items:center;border:0;border-radius:0;border-top:1px solid var(--ma-linha);padding:12px 14px;}',
    '  #myAccountModal .ma-grid-2 > .ma-card:first-child,#myAccountModal .ma-grid-3 > .ma-card:first-child{border-top:0;}',
    '  #myAccountModal .ma-grid-2 > .ma-card .ma-card-label,#myAccountModal .ma-grid-3 > .ma-card .ma-card-label{grid-area:l;}',
    '  #myAccountModal .ma-grid-2 > .ma-card .ma-card-value,#myAccountModal .ma-grid-3 > .ma-card .ma-card-value{grid-area:v;margin:0;font-size:17px;text-align:right;}',
    '  #myAccountModal .ma-grid-2 > .ma-card .ma-card-foot,#myAccountModal .ma-grid-3 > .ma-card .ma-card-foot{grid-area:f;margin-top:2px;}',
    '  #myAccountModal .ma-card-label{font-size:11px;}',
    '  #myAccountModal .ma-row{flex-wrap:wrap;}',
    '  #myAccountModal .ma-row-action{width:100%;}',
    '  #myAccountModal .ma-row-action .ma-btn{width:100%;min-height:44px;}',
    '  #myAccountModal .ma-collapsible > summary{min-height:52px;box-sizing:border-box;}',
    '  #myAccountModal .ma-hist-item{padding:12px 14px;flex-wrap:wrap;}',
    '  #myAccountModal .ma-btn-danger{min-height:44px;}',
    '  #myAccountModal .ma-arrep-acoes .ma-btn{width:100%;min-height:44px;}',
    // Formulários (trocar cartão, editar dados) também viram folha; 16px nos
    // campos impede o zoom automático do iOS ao tocar.
    '  #subModalCard{max-width:100% !important;border-radius:22px 22px 0 0 !important;max-height:92vh;max-height:92dvh;overflow-y:auto;padding:26px 18px calc(20px + env(safe-area-inset-bottom)) !important;box-sizing:border-box;animation:maFolhaSobe .26s cubic-bezier(.22,1,.36,1);position:relative;}',
    '  #subModalCard::before{content:"";position:absolute;top:8px;left:50%;width:42px;height:5px;margin-left:-21px;border-radius:99px;background:#cbd5e1;}',
    '  #subModalCard input,#subModalCard select{font-size:16px !important;min-height:44px;}',
    '  #subModalCard button{min-height:44px;}',
    '  #subModalClose{width:44px;height:44px;}',
    '}',
    '@keyframes maFolhaSobe{from{transform:translateY(40%);opacity:.4;}}',
    '@media (prefers-reduced-motion:reduce){#myAccountModal .ma-shell,#subModalCard{animation:none !important;}}',
    // Fundo da página não rola por baixo da folha aberta.
    'body.ma-aberto{overflow:hidden;}',
  ].join('');
  document.head.appendChild(s);
}

function ensureMyAccountModal() {
  ensureMyAccountStyles();
  if ($('myAccountModal')) return;
  var div = document.createElement('div');
  div.id = 'myAccountModal';
  div.style.cssText =
    'position:fixed;inset:0;z-index:10070;display:none;align-items:center;justify-content:center;padding:24px 16px;background:rgba(15,23,42,.6);overflow-y:auto;';
  div.innerHTML =
    '\
      <div class="ma-shell" role="dialog" aria-modal="true" aria-labelledby="myAccountTitle">\
        <div class="ma-head">\
          <h2 id="myAccountTitle">Minha assinatura</h2>\
          <button type="button" id="myAccountClose" class="ma-close" aria-label="Fechar">&times;</button>\
        </div>\
        <div id="myAccountBody" class="ma-body">Carregando…</div>\
        <div class="ma-foot">\
          <span class="ma-foot-link"><i class="ph-fill ph-shield-check"></i> Cobranças processadas pela Asaas</span>\
          <button type="button" id="myAccountReload" class="ma-btn"><i class="ph ph-arrow-clockwise"></i> Atualizar</button>\
        </div>\
      </div>';
  document.body.appendChild(div);
  div.addEventListener('click', function (e) {
    if (e.target === div) closeMyAccount();
  });
  $('myAccountClose').addEventListener('click', closeMyAccount);
  $('myAccountReload').addEventListener('click', async function () {
    var btn = $('myAccountReload');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Atualizando…';
    }
    try {
      var me = await fetchMe();
      renderMyAccount(me);
    } catch (e) {
      reportSwallowed(e, 'myAccountReload.fetchMe');
    }
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Atualizar';
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('myAccountModal') && $('myAccountModal').style.display === 'flex')
      closeMyAccount();
  });
}
function closeMyAccount() {
  var m = $('myAccountModal');
  if (m) m.style.display = 'none';
  document.body.classList.remove('ma-aberto');
}
async function openMyAccount() {
  ensureMyAccountModal();
  $('myAccountModal').style.display = 'flex';
  document.body.classList.add('ma-aberto');
  // Stale-while-revalidate: se já carregamos a tela alguma vez, mostramos
  // o último snapshot imediatamente e atualizamos em background. Evita o
  // "Carregando…" branco em ~todos os reopens.
  var hadCache = !!lastMe;
  if (hadCache) {
    renderMyAccount(lastMe);
    var reloadBtn = $('myAccountReload');
    if (reloadBtn) {
      reloadBtn.disabled = true;
      reloadBtn.textContent = 'Atualizando…';
    }
  } else {
    $('myAccountBody').innerHTML = '<div class="ma-empty">Carregando…</div>';
  }
  try {
    var me = await fetchMe();
    renderMyAccount(me);
    // U2: re-sincroniza o estado global do banner. /me devolve access
    // e billing fresh; sem isto, abrir Minha assinatura nunca corrige
    // um lastAccess perdido pelo race do kickstart (signup Google novo
    // em que onAuthStateChanged disparou com signupBlocked=true e
    // nenhuma das retries chegou a popular o banner).
    try {
      applyAccess(me.access, me);
    } catch (_) {
      reportSwallowed(_, 'openMyAccount.applyAccess');
    }
  } catch (e) {
    if (!hadCache) $('myAccountBody').textContent = 'Erro: ' + (e.message || 'tente mais tarde');
  } finally {
    var rb = $('myAccountReload');
    if (rb) {
      rb.disabled = false;
      rb.textContent = 'Atualizar';
    }
  }
}
function statusLabel(s) {
  if (!s) return 'Sem assinatura';
  if (s === 'ACTIVE') return 'Ativa';
  if (s === 'OVERDUE') return 'Em atraso';
  if (s === 'INACTIVE') return 'Cancelada';
  return s;
}
function statusColor(s) {
  if (s === 'ACTIVE') return '#059669';
  if (s === 'OVERDUE') return '#a16207';
  if (s === 'INACTIVE') return '#7f1d1d';
  return '#6b7d75';
}
function fmtDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('pt-BR');
  } catch (_) {
    return iso;
  }
}
function paymentStatusLabel(s) {
  var map = {
    // "Confirmado" × "Recebido" é distinção do Asaas (cartão × Pix/boleto);
    // para quem paga, os dois são a mesma coisa.
    CONFIRMED: 'Pago',
    RECEIVED: 'Pago',
    RECEIVED_IN_CASH: 'Pago',
    PENDING: 'Pendente',
    OVERDUE: 'Atrasado',
    REFUNDED: 'Devolvido',
    DELETED: 'Cancelado',
    AWAITING_RISK_ANALYSIS: 'Em análise',
    APPROVED_BY_RISK_ANALYSIS: 'Aprovado',
    REPROVED_BY_RISK_ANALYSIS: 'Recusado',
    AUTHORIZED: 'Autorizado',
    CHARGEBACK_REQUESTED: 'Chargeback',
    CHARGEBACK_DISPUTE: 'Chargeback (em disputa)',
    REFUND_IN_PROGRESS: 'Reembolso em curso',
  };
  return map[s] || s || '—';
}
function statusBadge(status) {
  var cls = 'muted';
  if (
    status === 'CONFIRMED' ||
    status === 'RECEIVED' ||
    status === 'RECEIVED_IN_CASH' ||
    status === 'APPROVED_BY_RISK_ANALYSIS'
  )
    cls = 'ok';
  else if (status === 'PENDING' || status === 'AUTHORIZED' || status === 'AWAITING_RISK_ANALYSIS')
    cls = 'warn';
  else if (
    status === 'OVERDUE' ||
    status === 'REPROVED_BY_RISK_ANALYSIS' ||
    status === 'CHARGEBACK_REQUESTED' ||
    status === 'CHARGEBACK_DISPUTE'
  )
    cls = 'bad';
  return '<span class="ma-badge ' + cls + '">' + paymentStatusLabel(status) + '</span>';
}
function eventNote(p) {
  if (!p.event) return '';
  if (p.event === 'PAYMENT_DUNNING_REQUESTED' || p.event === 'PAYMENT_DUNNING_RECEIVED')
    return 'Re-cobrança automática';
  if (p.event === 'PAYMENT_REPROVED_BY_RISK_ANALYSIS') return 'Reprovado pela análise de risco';
  if (p.event === 'PAYMENT_AWAITING_RISK_ANALYSIS') return 'Aguardando análise de risco';
  if (p.event === 'PAYMENT_CHARGEBACK_REQUESTED') return 'Chargeback aberto';
  if (p.event === 'SYNC_CONFIRMED' || p.event === 'SYNC_RECEIVED') return 'Confirmado via sync';
  return '';
}
function cardBrandLabel(b) {
  if (!b) return '';
  var map = {
    VISA: 'Visa',
    MASTERCARD: 'Mastercard',
    AMEX: 'Amex',
    ELO: 'Elo',
    HIPERCARD: 'Hipercard',
    DINERS: 'Diners',
    DISCOVER: 'Discover',
  };
  return map[b] || b;
}
function paymentMethodLabel(m, brand, last4) {
  if (m === 'CREDIT_CARD') {
    var parts = ['Cartão recorrente'];
    if (brand) parts.push(cardBrandLabel(brand));
    if (last4) parts.push('•••• ' + last4);
    return parts.join(' · ');
  }
  if (m === 'UNDEFINED' || !m) return 'PIX ou boleto (fatura mensal)';
  return m;
}
function failureReasonLabel(r) {
  if (!r) return null;
  var map = {
    risk_analysis_reproved: 'Análise de risco reprovou o cartão',
    chargeback: 'Chargeback registrado',
    card_reproved: 'Cartão recusado',
  };
  return map[r] || r;
}

function daysBetween(isoOrTs, now) {
  if (!isoOrTs) return null;
  var t;
  try {
    t = new Date(isoOrTs).getTime();
  } catch (_) {
    return null;
  }
  if (!t || isNaN(t)) return null;
  var diff = t - (now || Date.now());
  return Math.ceil(diff / 86400000);
}
function pluralDays(n) {
  return Math.abs(n) === 1 ? 'dia' : 'dias';
}
function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function renderHeroBlock(me) {
  var access = me.access || {};
  var subStatus = me.subscriptionStatus;
  var hasSub = !!me.subscriptionId;
  var isInactive = subStatus === 'INACTIVE';
  var inTrial = access.status === 'trial';
  var trialEndsAt = me.trialEndsAt;
  var baseCents = me.subscriptionBaseValueCents || me.monthlyPriceCents || 1500;

  // Cortesia (liberada pelo admin): vem antes de tudo, porque é ela que dá
  // o acesso. Sem este ramo, a conta liberada caía no hero de "Assinatura
  // ativa · próxima cobrança" ou de "Aguardando pagamento" — dizendo a quem
  // não paga nada que havia algo a pagar.
  var court = me.courtesy && me.courtesy.active ? me.courtesy : null;
  if (court && access.status === 'active') {
    var liveSub = hasSub && !isInactive;
    var cTitle = court.permanent
      ? 'Acesso Pro liberado'
      : 'Pro liberado até ' + fmtDate(court.until);
    var cSub = court.permanent
      ? 'Sua conta tem acesso completo, sem prazo e sem cobrança.'
      : 'Acesso completo de cortesia por mais ' +
        (court.daysLeft || 0) +
        ' ' +
        pluralDays(court.daysLeft || 0) +
        '. Para continuar depois disso, é só assinar — os dias que restarem não se perdem.';
    cSub += liveSub
      ? ' Sua assinatura mensal continua ativa e segue cobrando normalmente — se não quiser mais, cancele no fim desta tela.'
      : ' Não há nada para pagar agora.';
    var cBar = '';
    if (!court.permanent && court.daysLeft != null) {
      var cPct = clamp(100 - (court.daysLeft / 30) * 100, 0, 100);
      cBar =
        '<div class="ma-hero-bar"><span style="width:' +
        cPct.toFixed(1) +
        '%;"></span></div>' +
        '<div class="ma-hero-meta"><span>Cortesia</span><span>Termina ' +
        fmtDate(court.until) +
        '</span></div>';
    }
    return (
      '<div class="ma-hero is-courtesy">' +
      '<span class="ma-hero-eyebrow"><i class="ph-fill ph-gift"></i> Cortesia Appliquei</span>' +
      '<div class="ma-hero-title">' +
      cTitle +
      '</div>' +
      '<p class="ma-hero-sub">' +
      cSub +
      '</p>' +
      cBar +
      (!court.permanent && !liveSub
        ? '<button type="button" class="ma-hero-cta" data-act="subscribe-now"><i class="ph-fill ph-rocket-launch"></i> Assinar · ' +
          fmtBRL(baseCents) +
          '/mês</button>'
        : '') +
      '</div>'
    );
  }

  if (inTrial) {
    var totalDays = 7;
    var left = clamp(access.trialDaysLeft || daysBetween(trialEndsAt) || 0, 0, totalDays);
    var pct = clamp(((totalDays - left) / totalDays) * 100, 0, 100);
    var titleTxt =
      left <= 1
        ? 'Último dia da avaliação gratuita'
        : left + ' ' + pluralDays(left) + ' restantes na avaliação';
    var subTxt =
      'Sua avaliação gratuita termina em ' +
      fmtDate(trialEndsAt) +
      '. Garanta acesso contínuo assinando antes.';
    // "Pagamento em curso" só vale quando a sub realmente está aguardando
    // confirmação. Se a sub foi cancelada (INACTIVE) durante o trial,
    // mostrar isso seria mentir — oferecemos reativar.
    var cta;
    if (hasSub && !isInactive) {
      cta = 'Pagamento já em curso · estamos confirmando';
    } else if (isInactive) {
      cta =
        '<button type="button" class="ma-hero-cta" data-act="reactivate"><i class="ph-fill ph-arrow-clockwise"></i> Assinatura cancelada · reative · ' +
        fmtBRL(baseCents) +
        '/mês</button>';
    } else {
      cta =
        '<button type="button" class="ma-hero-cta" data-act="subscribe-now"><i class="ph-fill ph-rocket-launch"></i> Assinar agora · ' +
        fmtBRL(baseCents) +
        '/mês</button>';
    }
    return (
      '<div class="ma-hero is-trial">' +
      '<span class="ma-hero-eyebrow"><i class="ph-fill ph-sparkle"></i> Avaliação gratuita</span>' +
      '<div class="ma-hero-title">' +
      titleTxt +
      '</div>' +
      '<p class="ma-hero-sub">' +
      subTxt +
      '</p>' +
      '<div class="ma-hero-bar"><span style="width:' +
      pct.toFixed(1) +
      '%;"></span></div>' +
      '<div class="ma-hero-meta"><span>Dia ' +
      (totalDays - left) +
      ' de ' +
      totalDays +
      '</span><span>Termina ' +
      fmtDate(trialEndsAt) +
      '</span></div>' +
      cta +
      '</div>'
    );
  }

  // Sub cancelada precisa cair no banner "Cancelada" mesmo quando o
  // backend devolve access.status='active' por causa do paid_period
  // (Fix 3). Caso contrário renderizaríamos "Renovação automática"
  // para alguém que acabou de cancelar.
  if (isInactive && access.status === 'active') {
    // A data vem do servidor (me.accessExpiresAt): é a MESMA janela que o
    // gate honra. Recalcular lastPaidAt+30 aqui no cliente dava uma data
    // diferente sempre que o usuário antecipou um pagamento e o ciclo foi
    // acumulado — a tela prometia menos dias do que ele tinha comprado.
    var paidUntilTxt = '';
    if (isPaidWindow(access) && me.accessExpiresAt) {
      paidUntilTxt = ' Acesso garantido até ' + fmtDate(me.accessExpiresAt) + '.';
    }
    var cancelledTxt = me.cancelledAt
      ? 'Cancelada em ' +
        fmtDate(me.cancelledAt) +
        '.' +
        (paidUntilTxt || ' O acesso fica disponível até o fim do ciclo já pago.')
      : 'A sua assinatura está inativa.' + paidUntilTxt;
    return (
      '<div class="ma-hero is-inactive">' +
      '<span class="ma-hero-eyebrow"><i class="ph-fill ph-prohibit-inset"></i> Assinatura cancelada</span>' +
      '<div class="ma-hero-title">Reative quando quiser</div>' +
      '<p class="ma-hero-sub">' +
      cancelledTxt +
      ' Pode voltar a assinar nas mesmas condições.</p>' +
      '<button type="button" class="ma-hero-cta" data-act="reactivate"><i class="ph-fill ph-rocket-launch"></i> Reativar assinatura · ' +
      fmtBRL(baseCents) +
      '/mês</button>' +
      '</div>'
    );
  }

  if (access.status === 'active') {
    // Avulso (one_shot): hero específico — sem "renovação automática".
    // Mostra a janela de 30 dias pagos como progress bar (dias decorridos).
    if (me.paymentMode === 'one_shot') {
      var daysLeftOnce =
        me.accessExpiresInDays != null ? me.accessExpiresInDays : daysBetween(me.accessExpiresAt);
      var dpctOnce =
        daysLeftOnce != null ? clamp(((30 - clamp(daysLeftOnce, 0, 30)) / 30) * 100, 0, 100) : 0;
      var expiresFmt = me.accessExpiresAt ? fmtDate(me.accessExpiresAt) : '—';
      var dleftLabel =
        daysLeftOnce != null
          ? daysLeftOnce <= 0
            ? 'expirou'
            : daysLeftOnce + ' ' + pluralDays(daysLeftOnce) + ' restantes'
          : '—';
      return (
        '<div class="ma-hero is-oneshot">' +
        '<span class="ma-hero-eyebrow"><i class="ph-fill ph-ticket"></i> Acesso avulso</span>' +
        '<div class="ma-hero-title">Acesso até ' +
        expiresFmt +
        '</div>' +
        '<p class="ma-hero-sub">Pagamento único de ' +
        fmtBRL(baseCents) +
        ' · sem renovação automática. Avisamos quando estiver próximo do fim — e se renovar antes, os dias restantes somam ao novo ciclo.</p>' +
        '<div class="ma-hero-bar"><span style="width:' +
        dpctOnce.toFixed(1) +
        '%;"></span></div>' +
        '<div class="ma-hero-meta"><span>Janela de 30 dias</span><span>' +
        dleftLabel +
        '</span></div>' +
        '</div>'
      );
    }

    var nextCharge = (me.upcomingCharges && me.upcomingCharges[0]) || null;
    var nextDate = nextCharge ? nextCharge.date : me.nextDueDate;
    var dleft = daysBetween(nextDate);
    var dleftTxt =
      dleft != null ? (dleft <= 0 ? 'hoje' : 'em ' + dleft + ' ' + pluralDays(dleft)) : '—';
    var dpct = dleft != null ? clamp(((30 - clamp(dleft, 0, 30)) / 30) * 100, 0, 100) : 0;
    return (
      '<div class="ma-hero">' +
      '<span class="ma-hero-eyebrow"><i class="ph-fill ph-check-circle"></i> Assinatura ativa</span>' +
      '<div class="ma-hero-title">Appliquei Mensal · ' +
      fmtBRL(baseCents) +
      '<span style="font-size:.7em;font-weight:500;color:rgba(255,255,255,.85);">/mês</span></div>' +
      '<p class="ma-hero-sub">Próxima cobrança ' +
      dleftTxt +
      (nextDate ? ' (' + fmtDate(nextDate) + ')' : '') +
      '. Renovação automática.</p>' +
      '<div class="ma-hero-bar"><span style="width:' +
      dpct.toFixed(1) +
      '%;"></span></div>' +
      '<div class="ma-hero-meta"><span>Ciclo atual</span><span>' +
      (nextDate ? 'Renova ' + fmtDate(nextDate) : 'Renova mensalmente') +
      '</span></div>' +
      '</div>'
    );
  }

  if (access.status === 'pending_payment') {
    var pendTitle =
      access.reason === 'risk_analysis'
        ? 'Cartão em análise de risco'
        : 'Aguardando confirmação do pagamento';
    var pendSub =
      access.reason === 'risk_analysis'
        ? 'A Asaas está validando a operação. Esta análise costuma demorar até alguns minutos — atualizamos sozinhos.'
        : 'Recebemos a sua assinatura. Estamos aguardando a confirmação do pagamento pela Asaas.';
    return (
      '<div class="ma-hero is-pending">' +
      '<span class="ma-hero-eyebrow"><i class="ph-fill ph-clock-countdown"></i> Pagamento em processamento</span>' +
      '<div class="ma-hero-title">' +
      pendTitle +
      '</div>' +
      '<p class="ma-hero-sub">' +
      pendSub +
      '</p>' +
      '<button type="button" class="ma-hero-cta" data-act="reload-status"><i class="ph ph-arrow-clockwise"></i> Verificar status agora</button>' +
      '</div>'
    );
  }

  // Estorno com a assinatura parada (desistência nos 7 dias, ou devolução
  // feita no Asaas) não é "cancelada com acesso até o fim do ciclo": o
  // dinheiro voltou e o acesso pago acabou. Vai para o hero do bloqueio.
  if (isInactive && access.reason !== 'refunded') {
    // Sub cancelada mas ainda dentro do ciclo pago (30 dias após
    // lastPaidAt). Mostra a data exata até quando o acesso vale.
    // A data vem do servidor (me.accessExpiresAt): é a MESMA janela que o
    // gate honra. Recalcular lastPaidAt+30 aqui no cliente dava uma data
    // diferente sempre que o usuário antecipou um pagamento e o ciclo foi
    // acumulado — a tela prometia menos dias do que ele tinha comprado.
    var paidUntilTxt = '';
    if (isPaidWindow(access) && me.accessExpiresAt) {
      paidUntilTxt = ' Acesso garantido até ' + fmtDate(me.accessExpiresAt) + '.';
    }
    var cancelledTxt = me.cancelledAt
      ? 'Cancelada em ' +
        fmtDate(me.cancelledAt) +
        '.' +
        (paidUntilTxt || ' O acesso fica disponível até o fim do ciclo já pago.')
      : 'A sua assinatura está inativa.' + paidUntilTxt;
    return (
      '<div class="ma-hero is-inactive">' +
      '<span class="ma-hero-eyebrow"><i class="ph-fill ph-prohibit-inset"></i> Assinatura cancelada</span>' +
      '<div class="ma-hero-title">Reative quando quiser</div>' +
      '<p class="ma-hero-sub">' +
      cancelledTxt +
      ' Pode voltar a assinar nas mesmas condições.</p>' +
      '<button type="button" class="ma-hero-cta" data-act="reactivate"><i class="ph-fill ph-rocket-launch"></i> Reativar assinatura · ' +
      fmtBRL(baseCents) +
      '/mês</button>' +
      '</div>'
    );
  }

  // blocked / overdue / chargeback / card_reproved
  var bTitle = 'Acesso bloqueado';
  var bSub = 'A sua assinatura precisa de regularização para continuar.';
  if (access.reason === 'overdue') {
    bTitle = 'Pagamento em atraso';
    bSub =
      'Identificamos uma fatura vencida. Troque o método de pagamento ou liquide a fatura pendente.';
  } else if (access.reason === 'card_reproved') {
    bTitle = 'Cartão recusado';
    bSub = 'A Asaas recusou a cobrança no cartão. Atualize os dados para retomar o acesso.';
  } else if (access.reason === 'chargeback') {
    bTitle = 'Chargeback em curso';
    bSub = 'Fale com o suporte para regularizar antes de criar uma nova cobrança.';
  } else if (access.reason === 'refunded') {
    if (pedidoDeDevolucao(me)) {
      bTitle = 'Você desistiu da assinatura';
      bSub =
        'O dinheiro está voltando pelo mesmo meio do pagamento (o andamento está logo abaixo). Seus dados continuam guardados: para usar de novo, é só assinar.';
    } else {
      bTitle = 'Pagamento devolvido';
      bSub =
        'O pagamento foi devolvido e o acesso pago terminou. Seus dados continuam guardados: para usar de novo, é só assinar.';
    }
  } else if (access.reason === 'trial_expired') {
    bTitle = 'Avaliação gratuita terminou';
    bSub = 'Os 7 dias gratuitos terminaram. Assine para continuar usando a Appliquei.';
  }
  return (
    '<div class="ma-hero is-blocked">' +
    '<span class="ma-hero-eyebrow"><i class="ph-fill ph-warning"></i> ' +
    bTitle +
    '</span>' +
    '<div class="ma-hero-title">' +
    bTitle +
    '</div>' +
    '<p class="ma-hero-sub">' +
    bSub +
    '</p>' +
    (access.reason === 'overdue' || access.reason === 'card_reproved'
      ? '<button type="button" class="ma-hero-cta" data-act="change-card"><i class="ph-fill ph-credit-card"></i> Atualizar pagamento</button>'
      : access.reason === 'refunded'
        ? '<button type="button" class="ma-hero-cta" data-act="reactivate"><i class="ph-fill ph-arrow-clockwise"></i> Assinar de novo</button>'
        : '<button type="button" class="ma-hero-cta" data-act="reactivate"><i class="ph-fill ph-arrow-clockwise"></i> Regularizar agora</button>') +
    '</div>'
  );
}

function renderPlanInfoBlock(me) {
  var baseCents = me.subscriptionBaseValueCents || me.monthlyPriceCents || 1500;
  var listCents = me.monthlyPriceCents || 1500;
  var pct = me.recurringDiscountPercent || 0;
  var nextCents = me.projectedNextBillCents || baseCents;
  var nextCharge = (me.upcomingCharges && me.upcomingCharges[0]) || null;
  var nextDate = nextCharge ? nextCharge.date : me.nextDueDate;

  // Distinguir fatura ATUAL em aberto (PENDING/OVERDUE com cobrança real)
  // de uma simples previsão (FORECAST). O usuário confunde "Próxima
  // fatura: 14/07" com "estou pago até 14/07", mesmo quando a fatura
  // corrente continua em aberto.
  var isOpenInvoice =
    nextCharge &&
    nextCharge.source === 'invoice' &&
    (nextCharge.status === 'PENDING' ||
      nextCharge.status === 'OVERDUE' ||
      nextCharge.status === 'AWAITING_RISK_ANALYSIS');
  var openCents = isOpenInvoice && nextCharge.amountCents ? nextCharge.amountCents : nextCents;
  // Só o atraso ganha selo aqui. "Em aberto" para uma fatura no prazo
  // contradizia o bloco de cobrança logo acima ("Cobrança automática" no
  // cartão, "Fatura disponível" no Pix) — duas mensagens para o mesmo fato.
  var label =
    isOpenInvoice && nextCharge.status === 'OVERDUE' ? 'Fatura em atraso' : 'Próxima cobrança';
  var foot = '';
  if (isOpenInvoice) {
    foot =
      (nextCharge.status === 'OVERDUE'
        ? '<span class="ma-badge bad">' +
          paymentStatusLabel(nextCharge.status) +
          '</span> · Venceu '
        : 'Vence ') + (nextDate ? fmtDate(nextDate) : '—');
  } else {
    foot =
      (nextDate ? fmtDate(nextDate) : '—') +
      (nextCents < baseCents && window.APPLICASH_ATIVO === true ? ' · com Applicash' : '');
  }
  // Este card INFORMA o valor e o vencimento; não carrega botão. Antes havia um
  // "Pagar agora" aqui, outro no hero e um por linha da tabela — quatro caminhos
  // para a mesma ação, e nenhuma pista de qual era o certo. A ação passou a
  // existir num lugar só: o bloco de cobrança, logo no topo.
  var payLink = '';

  var isOneShot = me.paymentMode === 'one_shot';
  var court = me.courtesy && me.courtesy.active ? me.courtesy : null;
  var liveSub = !!me.subscriptionId && me.subscriptionStatus !== 'INACTIVE';
  var rows = '';
  if (court && !liveSub) {
    rows +=
      '<div class="ma-card"><div class="ma-card-label">Plano ativo</div><div class="ma-card-value">Pro</div><div class="ma-card-foot">Cortesia Appliquei</div></div>';
    rows +=
      '<div class="ma-card"><div class="ma-card-label">Valor</div><div class="ma-card-value">' +
      fmtBRL(0) +
      '</div><div class="ma-card-foot">Sem cobrança</div></div>';
    rows +=
      '<div class="ma-card"><div class="ma-card-label">Acesso até</div><div class="ma-card-value">' +
      (court.permanent ? 'Sem prazo' : fmtDate(court.until)) +
      '</div><div class="ma-card-foot">' +
      (court.permanent
        ? 'Liberado pela equipe'
        : 'Faltam ' + (court.daysLeft || 0) + ' ' + pluralDays(court.daysLeft || 0)) +
      '</div></div>';
  } else if (isOneShot) {
    var expiresFmt = me.accessExpiresAt ? fmtDate(me.accessExpiresAt) : '—';
    var daysLeft = me.accessExpiresInDays != null ? me.accessExpiresInDays : null;
    var daysFoot =
      daysLeft == null ? '' : daysLeft > 0 ? 'Faltam ' + daysLeft + ' dia(s)' : 'Expirado';
    rows +=
      '<div class="ma-card"><div class="ma-card-label">Plano ativo</div><div class="ma-card-value">Avulso</div><div class="ma-card-foot">Pagamento único de 30 dias</div></div>';
    rows +=
      '<div class="ma-card"><div class="ma-card-label">Valor pago</div><div class="ma-card-value">' +
      fmtBRL(baseCents) +
      '</div>' +
      (pct > 0
        ? '<div class="ma-card-foot"><span class="ma-badge ok">' +
          pct +
          '% off</span> de ' +
          fmtBRL(listCents) +
          '</div>'
        : '<div class="ma-card-foot">Sem desconto recorrente</div>') +
      '</div>';
    rows +=
      '<div class="ma-card"><div class="ma-card-label">Acesso até</div><div class="ma-card-value">' +
      expiresFmt +
      '</div><div class="ma-card-foot">' +
      daysFoot +
      '</div></div>';
  } else if (me.subscriptionId && me.subscriptionStatus === 'INACTIVE') {
    // Assinatura cancelada: nada se renova e nada mais é cobrado. Mostrar
    // "Renovação automática" e "Próxima cobrança" aqui contradizia o
    // cancelamento (e, depois de uma desistência, a devolução).
    rows +=
      '<div class="ma-card"><div class="ma-card-label">Plano</div><div class="ma-card-value">Mensal</div><div class="ma-card-foot">Cancelada</div></div>';
    rows +=
      '<div class="ma-card"><div class="ma-card-label">Valor base</div><div class="ma-card-value">' +
      fmtBRL(baseCents) +
      '<span class="ma-card-sufixo"> /mês</span></div><div class="ma-card-foot">Se assinar de novo</div></div>';
    rows +=
      '<div class="ma-card"><div class="ma-card-label">Próxima cobrança</div><div class="ma-card-value">Nenhuma</div><div class="ma-card-foot">' +
      (isPaidWindow(me.access) && me.accessExpiresAt
        ? 'Acesso até ' + fmtDate(me.accessExpiresAt)
        : 'Assinatura cancelada') +
      '</div></div>';
  } else {
    rows +=
      '<div class="ma-card"><div class="ma-card-label">Plano ativo</div><div class="ma-card-value">Mensal</div><div class="ma-card-foot">Renovação automática</div></div>';
    rows +=
      '<div class="ma-card"><div class="ma-card-label">Valor base</div><div class="ma-card-value">' +
      fmtBRL(baseCents) +
      '<span class="ma-card-sufixo"> /mês</span></div>' +
      (pct > 0
        ? '<div class="ma-card-foot"><span class="ma-badge ok">' +
          pct +
          '% off</span> de ' +
          fmtBRL(listCents) +
          '</div>'
        : '<div class="ma-card-foot">Sem desconto recorrente</div>') +
      '</div>';
    rows +=
      '<div class="ma-card"><div class="ma-card-label">' +
      label +
      '</div><div class="ma-card-value">' +
      fmtBRL(openCents) +
      '</div><div class="ma-card-foot">' +
      foot +
      '</div>' +
      payLink +
      '</div>';
  }

  return (
    '<div class="ma-section">' +
    '<div class="ma-section-title"><i class="ph ph-receipt"></i> Plano</div>' +
    '<div class="ma-grid-3">' +
    rows +
    '</div>' +
    '</div>'
  );
}

// Cupom promocional: o que está valendo e até quando, e o campo para usar um
// (assinante também pode, quando a campanha é para todos).
function renderPromoBlock(me) {
  var p = me.promo && me.promo.ativa ? me.promo : null;
  if (p) {
    return (
      '<div class="ma-section">' +
      '<div class="ma-section-title"><i class="ph ph-tag"></i> Cupom</div>' +
      '<div class="ma-card"><div class="ma-card-label">Cupom ' +
      escapeHtml(p.codigo) +
      '</div><div class="ma-card-value">' +
      fmtBRL(p.precoCents) +
      '<span class="ma-card-sufixo"> /mês</span></div><div class="ma-card-foot">' +
      escapeHtml(promoTexto(p)) +
      '</div></div></div>'
    );
  }
  return (
    '<div class="ma-section">' +
    '<div class="ma-section-title"><i class="ph ph-tag"></i> Cupom</div>' +
    '<div class="bg-coupon-row">' +
    '<input id="maPromoCodigo" class="bg-input" type="text" autocomplete="off" autocapitalize="characters" maxlength="20" placeholder="Tem um cupom? Digite aqui">' +
    '<button type="button" class="ma-btn" data-act="apply-promo">Aplicar</button>' +
    '</div>' +
    '<div id="maPromoMsg" role="status" style="font-size:12.5px;margin-top:6px;"></div>' +
    '</div>'
  );
}

async function aplicarPromoMinhaConta(btn) {
  var inp = $('maPromoCodigo');
  var msg = $('maPromoMsg');
  var cod = ((inp && inp.value) || '').trim().toUpperCase();
  if (!cod) {
    if (msg) msg.textContent = 'Digite o código do cupom.';
    return;
  }
  if (/^APP-/.test(cod)) {
    if (msg) msg.textContent = 'Cupom de indicação só vale antes da primeira assinatura.';
    return;
  }
  btn.disabled = true;
  var r = await resgatarCupomPromo(cod);
  btn.disabled = false;
  if (!r.ok) {
    if (msg) {
      msg.style.color = '#7f1d1d';
      msg.textContent = r.msg;
    }
    return;
  }
  if (typeof window.mostrarToast === 'function')
    window.mostrarToast('Cupom aplicado: ' + r.beneficio + '.', 'sucesso');
  reloadAccountStatus(null);
}

function renderPlansBlock(me) {
  // Um plano só à venda (Pro). O card "Pro + IA — em construção" saiu até o
  // plano existir; a landing mostra o mesmo.
  // Era tudo estilo inline com hex de tema claro: no modo escuro os cards
  // ficavam brancos no meio do painel. Agora usa classe e token.
  return (
    '<div class="ma-section">' +
    '<div class="ma-section-title"><i class="ph ph-stack"></i> Plano</div>' +
    '<div class="ma-planos">' +
    '<div class="ma-plano atual">' +
    '<span class="ma-plano-selo">Atual</span>' +
    '<div class="ma-plano-eyebrow"><i class="ph-fill ph-check-circle"></i> Pro</div>' +
    '<div class="ma-plano-titulo">Acesso completo</div>' +
    '<p class="ma-plano-desc">Todas as abas da Appliquei e suporte.</p>' +
    '<div class="ma-plano-preco"><span class="ma-plano-valor">R$ 15</span><span class="ma-plano-ciclo">/mês</span></div>' +
    '</div>' +
    '</div>' +
    '</div>'
  );
}

function renderPaymentMethodBlock(me) {
  var hasSub = !!me.subscriptionId;
  var isInactive = me.subscriptionStatus === 'INACTIVE';
  if (!hasSub || isInactive) return '';
  var label = paymentMethodLabel(me.paymentMethod, me.cardBrand, me.cardLast4);
  var holder = me.cardHolderName
    ? '<small>Titular: ' + escapeHtml(me.cardHolderName) + '</small>'
    : '';
  var icon = me.paymentMethod === 'CREDIT_CARD' ? 'ph-fill ph-credit-card' : 'ph ph-qr-code';
  var btnTxt = me.paymentMethod === 'CREDIT_CARD' ? 'Trocar cartão' : 'Pagar com cartão';
  return (
    '<div class="ma-section">' +
    '<div class="ma-section-title"><i class="ph ph-wallet"></i> Método de pagamento</div>' +
    '<div class="ma-row">' +
    '<div class="ma-row-main">' +
    '<div class="ma-row-icon"><i class="' +
    icon +
    '"></i></div>' +
    '<div class="ma-row-text">' +
    label +
    holder +
    '</div>' +
    '</div>' +
    '<div class="ma-row-action"><button type="button" class="ma-btn" data-act="change-card">' +
    btnTxt +
    '</button></div>' +
    '</div>' +
    '</div>'
  );
}

function renderApplicashBlock(me) {
  // Applicash fora do ar (ver APPLICASH_ATIVO no <head> do app).
  if (window.APPLICASH_ATIVO !== true) return '';
  var pending = me.pendingDiscountCents || 0;
  var earned = me.totalReferralEarningsCents || 0;
  var active = me.activeReferrals || 0;
  var total = me.totalReferrals || 0;
  var nextCents =
    me.projectedNextBillCents || me.subscriptionBaseValueCents || me.monthlyPriceCents || 1500;
  var baseCents = me.subscriptionBaseValueCents || me.monthlyPriceCents || 1500;
  var coverage = baseCents > 0 ? clamp((pending / baseCents) * 100, 0, 100) : 0;
  var code = me.referralCode || '—';

  var statCards =
    '<div class="ma-card"><div class="ma-card-label">Indicados ativos</div><div class="ma-card-value">' +
    active +
    '<span class="ma-card-sufixo"> / ' +
    total +
    '</span></div><div class="ma-card-foot">Pagantes neste momento</div></div>' +
    '<div class="ma-card"><div class="ma-card-label">Saldo a abater</div><div class="ma-card-value" style="color:#059669;">' +
    fmtBRL(pending) +
    '</div><div class="ma-card-foot">Aplicado na próxima fatura</div></div>' +
    '<div class="ma-card"><div class="ma-card-label">Ganhos totais</div><div class="ma-card-value">' +
    fmtBRL(earned) +
    '</div><div class="ma-card-foot">Acumulado desde o início</div></div>';

  var coverageBlock =
    pending > 0
      ? '<div class="ma-card" style="margin-top:10px;">' +
        '<div class="ma-card-label">Próxima fatura com Applicash</div>' +
        '<div style="display:flex;align-items:baseline;gap:6px;margin-top:4px;"><div class="ma-card-value">' +
        fmtBRL(nextCents) +
        '</div>' +
        '<div style="text-decoration:line-through;color:#9ca3af;font-size:12px;">' +
        fmtBRL(baseCents) +
        '</div></div>' +
        '<div style="margin-top:8px;background:#ecfdf5;border-radius:999px;height:8px;overflow:hidden;"><div style="width:' +
        coverage.toFixed(1) +
        '%;height:100%;background:linear-gradient(90deg,#059669,#10b981);"></div></div>' +
        '<div class="ma-card-foot" style="margin-top:6px;">Applicash cobre ' +
        coverage.toFixed(0) +
        '% da sua próxima cobrança</div>' +
        '</div>'
      : '';

  var codeRow =
    '<div class="ma-row" style="margin-top:10px;">' +
    '<div class="ma-row-main">' +
    '<div class="ma-row-icon" style="background:#fef3c7;color:#854d0e;"><i class="ph-fill ph-ticket"></i></div>' +
    '<div class="ma-row-text">Seu cupom <strong>' +
    escapeHtml(code) +
    '</strong><small>Cada indicado paga 10% menos · você recebe 10% do que ele paga, todo mês.</small></div>' +
    '</div>' +
    '<div class="ma-row-action"><button type="button" class="ma-btn" data-act="open-applicash">Ver Applicash</button></div>' +
    '</div>';

  return (
    '<div class="ma-section">' +
    '<div class="ma-section-title"><i class="ph-fill ph-currency-dollar"></i> Applicash · cashback</div>' +
    '<div class="ma-grid-3">' +
    statCards +
    '</div>' +
    coverageBlock +
    codeRow +
    '</div>'
  );
}

// Texto da janela de acesso: "seu acesso está garantido até DD/MM". A data é
// a do servidor (accessExpiresAt) — a mesma que o gate honra.
function acessoGarantidoTxt(me) {
  var a = me.access || {};
  if (a.status !== 'active') return '';
  if (me.courtesy && me.courtesy.active) return '';
  if (me.accessExpiresAt && me.accessExpiresInDays != null && me.accessExpiresInDays > 0) {
    return (
      'Seu acesso está garantido até <strong>' +
      escapeHtml(fmtDate(me.accessExpiresAt)) +
      '</strong>.'
    );
  }
  return 'Seu acesso continua normal.';
}

// Bloco de cobranças. A pergunta que ele responde é UMA: "preciso pagar alguma
// coisa agora, e qual?". Cada estado tem uma resposta só:
//   · nada em aberto            → "Tudo em dia", sem botão
//   · fatura no CARTÃO          → "Cobrança automática", sem botão: o Asaas
//                                 debita sozinho; um "Pagar" aqui fazia gente
//                                 pagar por Pix o que o cartão já ia cobrar
//   · Pix/boleto a vencer       → "Fatura disponível" + o botão, dizendo que
//                                 o acesso continua normal até o vencimento
//   · atrasada                  → a MAIS ANTIGA ganha o único botão (a régua
//                                 do Asaas processa em ordem)
//   · Pix/boleto avulso gerado  → o link para concluir aquele pagamento
// As demais faturas viram lista sem ação; as previstas ficam recolhidas.
function renderUpcomingBlock(me) {
  var hasSub = !!me.subscriptionId;
  var isInactive = me.subscriptionStatus === 'INACTIVE';
  var liveSub = hasSub && !isInactive;
  var charges = (me.upcomingCharges || []).slice();

  // ---- Sem assinatura: só o Pix/boleto avulso que o usuário gerou ----
  if (!liveSub) {
    var avulso = charges.filter(function (u) {
      return u.oneShot && u.status === 'PENDING';
    })[0];
    if (!avulso) return '';
    return (
      '<div class="ma-section">' +
      '<div class="ma-cobranca warn">' +
      '<div class="ma-cob-selo warn"><i class="ph-fill ph-hourglass-medium"></i> Pagamento gerado</div>' +
      '<div class="ma-cob-valorao">' +
      escapeHtml(fmtBRL(avulso.amountCents)) +
      '</div>' +
      '<div class="ma-cob-venc">Válido até ' +
      escapeHtml(fmtDate(avulso.date)) +
      ' · 30 dias de acesso</div>' +
      (avulso.invoiceUrl
        ? '<a class="ma-cob-cta" href="' +
          escapeHtml(avulso.invoiceUrl) +
          '" target="_blank" rel="noopener"><i class="ph-fill ph-arrow-square-out"></i> Concluir pagamento</a>'
        : '<div class="ma-cob-indisp">O link ainda não foi gerado. Toque em <strong>Atualizar</strong> em alguns instantes.</div>') +
      '<p class="ma-cob-nota">Pix compensa na hora; boleto, em até 3 dias úteis. Assim que compensar, somamos 30 dias ao seu acesso — os dias que você ainda tem não se perdem.</p>' +
      '</div>' +
      '</div>'
    );
  }
  if (!charges.length) return '';

  var ts = function (u) {
    var t = new Date(u && u.date).getTime();
    return isFinite(t) ? t : Infinity;
  };
  charges.sort(function (a, b) {
    return ts(a) - ts(b);
  });

  // "Em aberto" = existe fatura emitida esperando pagamento. Previsão (forecast)
  // é projeção do plano: ainda não foi emitida, não tem como pagar.
  var abertas = charges.filter(function (u) {
    return u.source !== 'forecast' && (u.status === 'OVERDUE' || u.status === 'PENDING');
  });
  var previstas = charges.filter(function (u) {
    return abertas.indexOf(u) === -1;
  });

  // Cortesia + assinatura viva: o acesso não depende da fatura, mas a fatura
  // é real. Dizer as duas coisas evita tanto o "pago à toa" quanto o "fui
  // cobrado sem saber".
  var notaCortesia =
    me.courtesy && me.courtesy.active
      ? '<p class="ma-cob-nota"><strong>Seu acesso Pro é cortesia</strong> e não depende desta fatura — mas ela é real e a Asaas continua cobrando. Se não quiser pagar, cancele a assinatura no fim desta tela.</p>'
      : '';

  // ---- Tudo em dia: o estado que merece a menor caixa da tela ----
  if (!abertas.length) {
    var prox = previstas[0];
    var auto = me.paymentMethod === 'CREDIT_CARD';
    return (
      '<div class="ma-section">' +
      '<div class="ma-cobranca ok">' +
      '<div class="ma-cob-selo ok"><i class="ph-fill ph-check-circle"></i> Tudo em dia</div>' +
      '<p class="ma-cob-nota">' +
      (prox
        ? 'Nenhuma fatura em aberto. A próxima é em <strong>' +
          escapeHtml(fmtDate(prox.date)) +
          '</strong>, de ' +
          escapeHtml(fmtBRL(prox.amountCents)) +
          (auto ? ', debitada no cartão automaticamente.' : '.')
        : 'Nenhuma fatura em aberto.') +
      '</p>' +
      notaCortesia +
      '</div>' +
      renderPrevistas(previstas.slice(prox ? 1 : 0)) +
      '</div>'
    );
  }

  // ---- Há fatura em aberto: uma decisão, uma ação ----
  var alvo = abertas[0];
  var atrasada = alvo.status === 'OVERDUE';
  var restantes = abertas.slice(1);
  var totalCents = abertas.reduce(function (acc, u) {
    return acc + (Number(u.amountCents) || 0);
  }, 0);
  // Cartão + fatura ainda no prazo: o débito é automático. Não é pendência
  // do usuário, então não ganha tom de alerta nem botão de pagar.
  var automatica = !atrasada && me.paymentMethod === 'CREDIT_CARD';
  var tom = atrasada ? 'bad' : automatica ? 'ok' : 'warn';

  var selo = atrasada
    ? '<div class="ma-cob-selo bad"><i class="ph-fill ph-warning-circle"></i> Fatura atrasada</div>'
    : automatica
      ? '<div class="ma-cob-selo ok"><i class="ph-fill ph-credit-card"></i> Cobrança automática</div>'
      : '<div class="ma-cob-selo warn"><i class="ph-fill ph-receipt"></i> Fatura disponível</div>';

  var linkPagar = alvo.invoiceUrl
    ? '<a class="ma-cob-cta" href="' +
      escapeHtml(alvo.invoiceUrl) +
      '" target="_blank" rel="noopener">' +
      '<i class="ph-fill ph-arrow-square-out"></i> Pagar ' +
      escapeHtml(fmtBRL(alvo.amountCents)) +
      '</a>'
    : '<div class="ma-cob-indisp">O link desta fatura ainda não foi gerado. Toque em ' +
      '<strong>Atualizar</strong>, no rodapé, em alguns instantes.</div>';
  var botao = automatica ? '' : linkPagar;

  var garantido = acessoGarantidoTxt(me);
  var nota;
  if (automatica) {
    nota =
      '<p class="ma-cob-nota">Vamos debitar no ' +
      escapeHtml(paymentMethodLabel(me.paymentMethod, me.cardBrand, me.cardLast4)) +
      ' no vencimento. <strong>Você não precisa fazer nada.</strong></p>';
  } else if (atrasada) {
    nota =
      '<p class="ma-cob-nota">' +
      (garantido
        ? garantido + ' Pague esta fatura antes disso para não ter o acesso interrompido.'
        : 'Assim que a Asaas confirmar o pagamento, o acesso volta na hora (boleto pode levar até 3 dias úteis).') +
      (restantes.length ? ' Esta é a mais antiga em aberto — pague ela primeiro.' : '') +
      '</p>';
  } else {
    nota =
      '<p class="ma-cob-nota">' +
      (garantido ? garantido + ' ' : '') +
      'Pague até o vencimento para não interromper. Pix compensa na hora; boleto, em até 3 dias úteis.</p>';
  }

  var listaRestantes = restantes.length
    ? '<div class="ma-cob-depois">' +
      '<div class="ma-cob-depois-tit">Depois desta · ' +
      restantes.length +
      (restantes.length === 1 ? ' fatura' : ' faturas') +
      '</div>' +
      restantes
        .map(function (u) {
          return (
            '<div class="ma-cob-linha">' +
            '<span class="ma-cob-data">' +
            escapeHtml(fmtDate(u.date)) +
            '</span>' +
            '<span class="ma-cob-valor">' +
            escapeHtml(fmtBRL(u.amountCents)) +
            '</span>' +
            '<span class="ma-badge ' +
            (u.status === 'OVERDUE' ? 'bad' : 'warn') +
            '">' +
            escapeHtml(paymentStatusLabel(u.status)) +
            '</span>' +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    : '';

  return (
    '<div class="ma-section">' +
    '<div class="ma-cobranca ' +
    tom +
    '">' +
    selo +
    '<div class="ma-cob-valorao">' +
    escapeHtml(fmtBRL(alvo.amountCents)) +
    '</div>' +
    '<div class="ma-cob-venc">' +
    (atrasada ? 'Venceu em ' : 'Vence em ') +
    escapeHtml(fmtDate(alvo.date)) +
    (abertas.length > 1
      ? ' · <span class="ma-cob-total">' +
        escapeHtml(fmtBRL(totalCents)) +
        ' em ' +
        abertas.length +
        ' faturas</span>'
      : '') +
    '</div>' +
    botao +
    nota +
    notaCortesia +
    (automatica && alvo.invoiceUrl
      ? '<a class="ma-cob-alt" href="' +
        escapeHtml(alvo.invoiceUrl) +
        '" target="_blank" rel="noopener">Prefere pagar agora por Pix? Abrir fatura</a>'
      : '') +
    '</div>' +
    listaRestantes +
    renderPrevistas(previstas) +
    '</div>'
  );
}

// Previsões do plano: não são faturas, não têm o que pagar. Ficam recolhidas
// para não parecerem dívida — era parte da confusão de "um monte de fatura
// aberta" quando na verdade só uma ou duas estavam.
function renderPrevistas(lista) {
  if (!lista || !lista.length) return '';
  return (
    '<details class="ma-cob-previstas">' +
    '<summary>Programadas · ' +
    lista.length +
    (lista.length === 1 ? ' cobrança futura' : ' cobranças futuras') +
    '</summary>' +
    '<div class="ma-cob-previstas-corpo">' +
    '<p class="ma-cob-nota" style="margin:0 0 8px;">Ainda não foram emitidas — não há nada a pagar agora.</p>' +
    lista
      .map(function (u) {
        return (
          '<div class="ma-cob-linha">' +
          '<span class="ma-cob-data">' +
          escapeHtml(fmtDate(u.date)) +
          '</span>' +
          '<span class="ma-cob-valor">' +
          escapeHtml(fmtBRL(u.amountCents)) +
          '</span>' +
          '<span class="ma-badge muted">Prevista</span>' +
          '</div>'
        );
      })
      .join('') +
    '</div>' +
    '</details>'
  );
}

// Banner proativo de renovação para usuários avulsos (one_shot).
// Visual em "callout card" com ícone à esquerda e CTAs à direita.
// Critério: paymentMode 'one_shot' + ≤ 7 dias para expirar. Acima
// disso, o hero da Minha Conta já comunica a janela de 30 dias.
function renderRenewBanner(me) {
  if (me.paymentMode !== 'one_shot') return '';
  var days = me.accessExpiresInDays;
  if (days == null || days > 7) return '';
  var expiresFmt = me.accessExpiresAt ? fmtDate(me.accessExpiresAt) : '—';
  var title, sub, tone;
  if (days <= 0) {
    title = 'Seu acesso terminou';
    sub =
      'O pagamento de 30 dias venceu em ' + expiresFmt + '. Renove para voltar a usar a Appliquei.';
    tone = 'bad';
  } else if (days <= 3) {
    title = 'Faltam ' + days + ' ' + pluralDays(days) + ' para expirar';
    sub =
      'Renove agora para não perder o acesso em ' +
      expiresFmt +
      '. Os ' +
      days +
      ' ' +
      pluralDays(days) +
      ' que faltam entram no próximo ciclo. Você também pode trocar para assinatura mensal.';
    tone = 'urgent';
  } else {
    title = days + ' dias até o fim do ciclo';
    sub =
      'Seu acesso avulso expira em ' +
      expiresFmt +
      '. Pode renovar quando quiser: os dias que ainda restam somam ao novo ciclo, você não perde nada por antecipar.';
    tone = 'warn';
  }
  var palette =
    tone === 'bad'
      ? {
          bg: 'linear-gradient(180deg,#fef2f2 0%,#fee2e2 100%)',
          border: '#fecaca',
          fg: '#991b1b',
          accent: '#dc2626',
          icon: 'ph-fill ph-warning-octagon',
        }
      : tone === 'urgent'
        ? {
            bg: 'linear-gradient(180deg,#fff7ed 0%,#ffedd5 100%)',
            border: '#fed7aa',
            fg: '#9a3412',
            accent: '#ea580c',
            icon: 'ph-fill ph-clock-countdown',
          }
        : {
            bg: 'linear-gradient(180deg,#fffbeb 0%,#fef3c7 100%)',
            border: '#fde68a',
            fg: '#92400e',
            accent: '#d97706',
            icon: 'ph-fill ph-clock',
          };
  var style =
    'margin-top:18px;padding:16px 18px;border-radius:16px;background:' +
    palette.bg +
    ';border:1px solid ' +
    palette.border +
    ';display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap;';
  return (
    '<div style="' +
    style +
    '">' +
    '<div style="flex:0 0 44px;height:44px;border-radius:12px;background:' +
    palette.accent +
    ';color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;box-shadow:0 4px 10px -2px rgba(0,0,0,.15);">' +
    '<i class="' +
    palette.icon +
    '"></i></div>' +
    '<div style="flex:1;min-width:200px;">' +
    '<div style="font-family:Syne,sans-serif;font-weight:700;font-size:15px;color:' +
    palette.fg +
    ';letter-spacing:-.01em;">' +
    title +
    '</div>' +
    '<p style="font-size:12.5px;margin:4px 0 0;color:' +
    palette.fg +
    ';opacity:.85;line-height:1.5;">' +
    sub +
    '</p>' +
    '</div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;flex:1 1 100%;margin-top:4px;">' +
    '<button type="button" class="ma-btn ma-btn-primary" data-act="renew-month">' +
    '<i class="ph-fill ph-arrow-clockwise"></i> Renovar 1 mês</button>' +
    '<button type="button" class="ma-btn" data-act="switch-to-subscription">' +
    '<i class="ph ph-arrows-clockwise"></i> Ativar renovação automática</button>' +
    '</div>' +
    '</div>'
  );
}

function renderAlertsBlock(me) {
  var failure = failureReasonLabel(me.lastFailureReason);
  var dunning = me.dunningRetryCount && me.dunningRetryCount > 0 ? me.dunningRetryCount : 0;
  if (!failure && !dunning) return '';
  var parts = [];
  if (failure) parts.push(failure);
  if (dunning) parts.push(dunning + ' tentativa(s) de re-cobrança automática');
  var cls = me.access && me.access.status === 'blocked' ? 'bad' : '';
  return (
    '<div class="ma-alert ' +
    cls +
    '"><strong><i class="ph-fill ph-warning"></i> Atenção:</strong> ' +
    parts.join(' · ') +
    '</div>'
  );
}

function renderCustomerBlock(me) {
  var c = me.customer || {};
  var lines = [];
  if (c.name) lines.push('<strong>' + escapeHtml(c.name) + '</strong>');
  if (c.cpfCnpj) lines.push(fmtCpfCnpj(c.cpfCnpj));
  if (c.email) lines.push(escapeHtml(c.email));
  if (c.phone) lines.push(fmtPhone(c.phone));
  if (c.address) {
    var addr = escapeHtml(c.address) + (c.addressNumber ? ', ' + escapeHtml(c.addressNumber) : '');
    if (c.city) addr += ' · ' + escapeHtml(c.city);
    if (c.state) addr += '/' + escapeHtml(c.state);
    lines.push('<span style="color:#64748b;font-size:12.5px;font-weight:500;">' + addr + '</span>');
  }
  var body = lines.length
    ? lines.join('<br>')
    : '<em style="color:#64748b;font-style:normal;">Sem dados — adicione para emitir faturas corretamente.</em>';
  return (
    '<div class="ma-section">' +
    '<div class="ma-section-title"><i class="ph ph-user-circle"></i> Dados de cobrança</div>' +
    '<div class="ma-row">' +
    '<div class="ma-row-main"><div class="ma-row-icon" style="background:#f1f5f9;color:#334155;box-shadow:inset 0 0 0 1px rgba(51,65,85,.1);"><i class="ph ph-identification-card"></i></div>' +
    '<div class="ma-row-text" style="line-height:1.55;">' +
    body +
    '</div></div>' +
    '<div class="ma-row-action"><button type="button" class="ma-btn" data-act="edit-customer"><i class="ph ph-pencil-simple"></i> Editar</button></div>' +
    '</div>' +
    '</div>'
  );
}

// Forma de pagamento em português — o código cru (CREDIT_CARD, BOLETO) vazava
// para a tela.
function billingTypeLabel(t) {
  var map = { CREDIT_CARD: 'Cartão', PIX: 'Pix', BOLETO: 'Boleto', UNDEFINED: 'Pix ou boleto' };
  return map[t] || (t ? String(t) : '');
}

// Histórico = o que JÁ ACONTECEU com dinheiro: pagos, estornados, contestados.
// Antes listava também as faturas em aberto (cada uma com "Pagar") e as
// canceladas pelo Asaas ao trocar/cancelar assinatura — era daí que vinha o
// "monte de fatura" sem saber qual pagar. O que está em aberto vive num lugar
// só: o bloco de cobrança, lá em cima.
var HISTORY_HIDDEN = {
  PENDING: 1,
  OVERDUE: 1,
  AWAITING_RISK_ANALYSIS: 1,
  AUTHORIZED: 1,
  DELETED: 1,
};
function renderHistoryBlock(me) {
  var payments = (me.payments || []).filter(function (p) {
    return !HISTORY_HIDDEN[p.status];
  });
  if (!payments.length) {
    return (
      '<div class="ma-section">' +
      '<div class="ma-section-title"><i class="ph ph-clock-counter-clockwise"></i> Pagamentos realizados</div>' +
      '<div class="ma-empty">Nenhum pagamento realizado até agora.</div>' +
      '</div>'
    );
  }
  var rows = payments
    .map(function (p) {
      var paid =
        p.status === 'CONFIRMED' || p.status === 'RECEIVED' || p.status === 'RECEIVED_IN_CASH';
      var note = eventNote(p);
      var sub = [billingTypeLabel(p.billingType), note].filter(Boolean).join(' · ');
      var refLine =
        p.referralAppliedCents && p.referralAppliedCents > 0
          ? '<small class="ma-hist-ref">−' + fmtBRL(p.referralAppliedCents) + ' Applicash</small>'
          : '';
      // Pago: comprovante (fallback: fatura). Estornado/contestado: a fatura.
      var linkUrl = paid ? p.transactionReceiptUrl || p.invoiceUrl : p.invoiceUrl;
      var link = linkUrl
        ? '<a class="ma-hist-link" href="' +
          escapeHtml(linkUrl) +
          '" target="_blank" rel="noopener" aria-label="' +
          (paid ? 'Ver comprovante' : 'Ver fatura') +
          '"><i class="ph ph-receipt"></i></a>'
        : '';
      return (
        '<li class="ma-hist-item">' +
        '<div class="ma-hist-main">' +
        '<div class="ma-hist-data">' +
        escapeHtml(fmtDate(p.paymentDate || p.dueDate || p.receivedAt)) +
        '</div>' +
        '<small>' +
        escapeHtml(sub || '—') +
        '</small>' +
        '</div>' +
        '<div class="ma-hist-valor">' +
        '<span>' +
        fmtBRL(Math.round((p.value || 0) * 100)) +
        '</span>' +
        refLine +
        '</div>' +
        statusBadge(p.status) +
        link +
        '</li>'
      );
    })
    .join('');
  return (
    '<div class="ma-section">' +
    '<details class="ma-collapsible"' +
    (payments.length <= 3 ? ' open' : '') +
    '>' +
    '<summary><span><i class="ph ph-clock-counter-clockwise"></i> Pagamentos realizados (' +
    payments.length +
    ')</span></summary>' +
    '<div class="ma-hist-wrap"><ul class="ma-hist">' +
    rows +
    '</ul></div>' +
    '</details>' +
    '</div>'
  );
}

function renderActionsBlock(me) {
  var hasSub = !!me.subscriptionId;
  var isInactive = me.subscriptionStatus === 'INACTIVE';
  if (isInactive) return '';
  if (!hasSub) return '';
  return (
    '<div class="ma-section" style="display:flex;justify-content:flex-end;padding-top:8px;border-top:1px solid #e5e7eb;margin-top:24px;">' +
    '<button type="button" class="ma-btn ma-btn-danger" data-act="cancel-sub"><i class="ph ph-x-circle"></i> Cancelar assinatura</button>' +
    '</div>'
  );
}

// ═══ DESISTÊNCIA NOS 7 DIAS (CDC art. 49) ═══
//
// Os Termos prometem: desistir em até 7 dias do primeiro pagamento e receber
// de volta o valor integral, pelo mesmo meio. O servidor diz se ainda dá, até
// quando e quanto volta (me.arrependimento); a tela só mostra e pede. Nenhuma
// data ou valor é recalculado aqui.
function arrepDia(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
    });
  } catch (_) {
    return fmtDate(iso);
  }
}
function arrepMeioNome(meio) {
  if (meio === 'CREDIT_CARD') return 'Cartão';
  if (meio === 'PIX') return 'Pix';
  if (meio === 'BOLETO') return 'Boleto';
  return 'Pix ou boleto';
}
// Como o dinheiro volta em cada meio — dito ANTES de a pessoa confirmar.
function arrepComoVolta(meio) {
  if (meio === 'CREDIT_CARD')
    return 'No cartão, o estorno pode levar até 10 dias úteis para aparecer na fatura.';
  if (meio === 'PIX') return 'No Pix, o dinheiro volta para a conta que fez o pagamento.';
  if (meio === 'BOLETO')
    return 'No boleto, você recebe um link para dizer em qual conta quer receber.';
  return 'O dinheiro volta pelo mesmo meio do pagamento (no boleto, você informa a conta num link).';
}
function arrepItemTexto(it) {
  var meio = it.meio;
  if (it.estado === 'devolvido')
    return meio === 'CREDIT_CARD'
      ? 'Estornado no cartão. Pode levar até 10 dias úteis para aparecer na fatura.'
      : meio === 'PIX'
        ? 'Devolvido para a conta que fez o Pix.'
        : 'Devolvido.';
  if (it.estado === 'em_andamento')
    return meio === 'CREDIT_CARD'
      ? 'Estorno pedido ao cartão. Pode levar até 10 dias úteis para aparecer na fatura.'
      : 'O banco está processando a devolução.';
  if (it.estado === 'aguardando_conta')
    return 'Falta você dizer em qual conta quer receber. Abra o link e preencha os dados bancários.';
  if (it.estado === 'negado')
    return 'O banco recusou a devolução (os dados da conta não conferiram). Peça de novo abaixo.';
  if (it.estado === 'sem_cobranca') return 'Esta cobrança já não estava paga.';
  return 'A Asaas não aceitou o estorno desta cobrança agora.';
}
function arrepItemSelo(estado) {
  if (estado === 'devolvido') return '<span class="ma-badge ok">Devolvido</span>';
  if (estado === 'em_andamento') return '<span class="ma-badge ok">A caminho</span>';
  if (estado === 'aguardando_conta') return '<span class="ma-badge warn">Falta a conta</span>';
  if (estado === 'sem_cobranca') return '<span class="ma-badge muted">Sem cobrança</span>';
  if (estado === 'negado') return '<span class="ma-badge bad">Recusado</span>';
  return '<span class="ma-badge bad">Não foi</span>';
}
function arrepLinkSeguro(url) {
  return typeof url === 'string' && /^https:\/\//i.test(url) ? url : null;
}

// O pedido feito: logo abaixo do hero, porque é o estado da conta agora.
function renderArrependimentoPedido(me) {
  var a = me.arrependimento;
  var ped = pedidoDeDevolucao(me);
  if (!a || !ped) return '';
  var falhou = ped.estado === 'falhou';
  var podeTentar = a.podePedir && (ped.estado === 'falhou' || ped.estado === 'parcial');
  var topo;
  if (falhou) {
    topo =
      '<div class="ma-arrep-topo"><span class="ma-arrep-valor">A devolução não foi feita</span></div>' +
      '<p class="ma-arrep-msg">A Asaas não aceitou o estorno agora. O seu pedido ficou registrado dentro do prazo, então você pode tentar de novo mesmo depois dos 7 dias.' +
      (me.accessExpiresAt && me.access && me.access.status === 'active'
        ? ' Enquanto isso, o acesso continua até ' + fmtDate(me.accessExpiresAt) + '.'
        : '') +
      '</p>';
  } else {
    topo =
      '<div class="ma-arrep-topo"><span class="ma-arrep-valor">' +
      fmtBRL(ped.valorCents || 0) +
      ' voltando para você</span><span class="ma-arrep-quando">pedido em ' +
      arrepDia(ped.pedidoEm) +
      '</span></div>';
  }
  var itens = (ped.itens || [])
    .map(function (it) {
      var link = it.estado === 'aguardando_conta' ? arrepLinkSeguro(it.link) : null;
      return (
        '<li class="ma-arrep-item"><div class="ma-arrep-item-linha"><span>' +
        arrepMeioNome(it.meio) +
        ' · ' +
        fmtBRL(it.valorCents || 0) +
        '</span>' +
        arrepItemSelo(it.estado) +
        '</div><small>' +
        arrepItemTexto(it) +
        '</small>' +
        (link
          ? '<div class="ma-arrep-acoes"><a class="ma-btn ma-btn-primary" href="' +
            escapeHtml(link) +
            '" target="_blank" rel="noopener noreferrer"><i class="ph ph-bank"></i> Informar a conta</a></div>'
          : '') +
        '</li>'
      );
    })
    .join('');
  return (
    '<div class="ma-section">' +
    '<div class="ma-section-title"><i class="ph ph-arrow-u-up-left"></i> Sua devolução</div>' +
    '<div class="ma-arrep-box' +
    (falhou ? ' bad' : '') +
    '">' +
    topo +
    (itens ? '<ul class="ma-arrep-itens">' + itens + '</ul>' : '') +
    (podeTentar
      ? '<div id="arrepInlineErr" class="ma-alert bad" style="display:none;"></div>' +
        '<div class="ma-arrep-acoes"><button type="button" class="ma-btn ma-btn-primary" data-act="arrependimento-retry"><i class="ph ph-arrow-clockwise"></i> Tentar de novo</button></div>'
      : '') +
    '</div></div>'
  );
}

// A oferta: perto do "Cancelar assinatura", onde quem quer sair procura.
function renderArrependimentoOferta(me) {
  var a = me.arrependimento;
  if (!a || !a.podePedir || pedidoDeDevolucao(me)) return '';
  return (
    '<div class="ma-section">' +
    '<div class="ma-section-title"><i class="ph ph-arrow-u-up-left"></i> Desistência em 7 dias</div>' +
    '<div class="ma-row">' +
    '<div class="ma-row-main"><div class="ma-row-icon"><i class="ph ph-hand-coins"></i></div>' +
    '<div class="ma-row-text">Pode desistir até ' +
    arrepDia(a.ate) +
    ' e receber ' +
    fmtBRL(a.valorCents || 0) +
    ' de volta' +
    '<small>É o seu direito de arrependimento (Código de Defesa do Consumidor, art. 49): devolvemos tudo o que você pagou, pelo mesmo meio.</small></div></div>' +
    '<div class="ma-row-action"><button type="button" class="ma-btn" data-act="arrependimento">Desistir</button></div>' +
    '</div></div>'
  );
}

function arrepErroMsg(e) {
  var d = (e && e.detail) || {};
  var a = d.arrependimento || {};
  switch (d.error) {
    case 'fora_do_prazo':
      return (
        'O prazo de 7 dias terminou em ' +
        arrepDia(a.ate) +
        '. Você ainda pode cancelar: o acesso continua até o fim do que já pagou.'
      );
    case 'sem_pagamento':
      return 'Não há pagamento para devolver nesta conta.';
    case 'ja_pedido':
      return 'A devolução já foi pedida. O andamento está nesta tela.';
    case 'em_andamento':
      return 'O seu pedido já está sendo processado. Atualize em um minuto.';
    case 'cancelamento_falhou':
      return 'Não conseguimos falar com a Asaas para parar a assinatura. Nada mudou: tente de novo em alguns minutos.';
    case 'estorno_falhou':
      return 'A Asaas não aceitou o estorno agora. O seu pedido ficou registrado dentro do prazo: tente de novo em alguns minutos.';
    default:
      return 'Não deu para pedir a devolução agora. Verifique a internet e tente de novo.';
  }
}

function confirmArrependimento() {
  var a = (lastMe && lastMe.arrependimento) || null;
  if (!a || !a.podePedir) return;
  var liveSub = !!(lastMe.subscriptionId && lastMe.subscriptionStatus !== 'INACTIVE');
  var meios = a.meios && a.meios.length ? a.meios : ['UNDEFINED'];
  var li = function (txt) {
    return '<li style="margin:0 0 7px;">' + txt + '</li>';
  };
  var lista =
    li(
      a.avaliacaoAte
        ? 'O acesso pago termina agora e você volta para a avaliação grátis até ' +
            arrepDia(a.avaliacaoAte) +
            '.'
        : 'O acesso pago termina agora.'
    ) +
    (liveSub ? li('A assinatura é cancelada: nenhuma cobrança nova.') : '') +
    meios
      .map(function (m) {
        return li(arrepComoVolta(m));
      })
      .join('') +
    li('Seus dados continuam guardados na sua conta. Se assinar de novo, está tudo lá.');
  var html =
    '<div style="text-align:center;margin:2px 0 14px;">' +
    '<div style="font-size:12.5px;color:#64748b;">Volta para você</div>' +
    '<div style="font-family:Syne,sans-serif;font-weight:700;font-size:30px;letter-spacing:-.02em;color:#0b1410;line-height:1.15;">' +
    fmtBRL(a.valorCents || 0) +
    '</div>' +
    '<div style="font-size:12px;color:#64748b;margin-top:2px;">tudo o que você pagou · prazo até ' +
    arrepDia(a.ate) +
    '</div>' +
    '</div>' +
    '<ul style="margin:0 0 12px;padding-left:18px;font-size:13px;color:#334155;line-height:1.5;">' +
    lista +
    '</ul>' +
    '<p style="margin:0 0 14px;font-size:12px;color:#64748b;line-height:1.5;">Depois de pedir, não dá para desfazer. Para continuar usando, você assina de novo.</p>' +
    '<div id="arrepErr" style="display:none;font-size:12.5px;color:#991b1b;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:10px 12px;margin-bottom:10px;"></div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
    '<button id="arrepKeep" type="button" style="flex:1 1 140px;border:1.5px solid #e2e8f0;background:#fff;cursor:pointer;padding:11px 14px;border-radius:11px;font-size:13.5px;font-weight:600;color:#334155;font-family:inherit;">Manter assinatura</button>' +
    '<button id="arrepConfirm" type="button" style="flex:1 1 180px;border:none;cursor:pointer;padding:11px 14px;border-radius:11px;font-size:13.5px;font-weight:700;background:linear-gradient(180deg,#dc2626 0%,#b91c1c 100%);color:#fff;font-family:inherit;">Desistir e receber de volta</button>' +
    '</div>';
  openSubModal('Desistir da assinatura?', html);
  $('arrepKeep').addEventListener('click', closeSubModal);
  $('arrepConfirm').addEventListener('click', function () {
    doArrependimento($('arrepConfirm'), 'arrepErr');
  });
}

async function doArrependimento(btn, errId) {
  var prev = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Pedindo a devolução…';
  }
  // O acesso cai assim que o pedido passa e o app limpa o que guardou no
  // aparelho: manda antes o que ainda não subiu para a nuvem.
  try {
    if (window.AppliqueiCloudSync && typeof window.AppliqueiCloudSync.forceFlush === 'function')
      window.AppliqueiCloudSync.forceFlush();
  } catch (_) {}
  try {
    await authedFetch('/cancel', {
      method: 'POST',
      body: JSON.stringify({ op: 'arrependimento' }),
    });
    closeSubModal();
    var me = await fetchMe();
    renderMyAccount(me);
    // O resultado (a devolução) fica logo abaixo do topo: volta para lá.
    var corpo = document.querySelector('#myAccountModal .ma-body');
    if (corpo) corpo.scrollTop = 0;
    refresh(false);
  } catch (e) {
    console.warn('[billing] arrependimento', e, e && e.detail);
    var msg = arrepErroMsg(e);
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = prev;
    }
    // O servidor pode ter gravado o pedido (falhou/parcial): a tela passa a
    // mostrar o estado novo, com o botão de tentar de novo.
    var primeiraVez = errId === 'arrepErr';
    if (e && e.detail && e.detail.arrependimento) {
      try {
        closeSubModal();
        renderMyAccount(await fetchMe());
        refresh(false);
        errId = 'arrepInlineErr';
      } catch (_) {}
    }
    var box = $(errId);
    if (box) {
      // Na primeira falha o bloco "A devolução não foi feita" já explica; o
      // aviso extra só aparece quando a nova tentativa também não passa.
      if (!(primeiraVez && e.detail.error === 'estorno_falhou')) showSubModalErr(errId, msg);
      try {
        box.closest('.ma-section').scrollIntoView({ block: 'start' });
      } catch (_) {}
    } else {
      openSubModal(
        'Devolução não pedida',
        '<p style="margin:0;font-size:13px;color:#334155;line-height:1.5;">' +
          escapeHtml(msg) +
          '</p>'
      );
    }
  }
}

function renderMyAccount(me) {
  lastMe = me;
  // Considera "billing inicializado" qualquer um destes: assinatura,
  // pagamento avulso registrado, ou estado conhecido (trial/blocked/active
  // via paid_period). Sem isto, usuário one_shot ativo via paid_period
  // ficava na tela de "A inicializar…" mesmo com acesso liberado.
  var initialized =
    me &&
    (me.subscriptionId ||
      me.paymentMode === 'one_shot' ||
      me.lastPaidAt ||
      (me.access && me.access.status && me.access.status !== 'blocked' ? true : false) ||
      (me.access && (me.access.status === 'trial' || me.access.status === 'blocked')));
  if (!initialized) {
    $('myAccountBody').innerHTML =
      '<div class="ma-empty">Inicializando a sua conta… Atualize em instantes.</div>';
    return;
  }
  // Ordem por urgência. Antes a fatura a pagar era o SÉTIMO bloco — abaixo do
  // detalhe do plano, da grade de planos e do cashback. Quem abre esta tela com
  // uma fatura aberta vem resolver isso, não comparar plano: cobrança e forma de
  // pagamento sobem para logo depois do aviso; o resto continua abaixo, na
  // ordem de quem já está em dia.
  var html =
    renderHeroBlock(me) +
    renderArrependimentoPedido(me) +
    renderRenewBanner(me) +
    renderAlertsBlock(me) +
    renderUpcomingBlock(me) +
    renderPaymentMethodBlock(me) +
    renderPlanInfoBlock(me) +
    renderPromoBlock(me) +
    renderPlansBlock(me) +
    renderApplicashBlock(me) +
    renderCustomerBlock(me) +
    renderHistoryBlock(me) +
    renderArrependimentoOferta(me) +
    renderActionsBlock(me);
  $('myAccountBody').innerHTML = html;
  bindMyAccountActions();
}

var lastMe = null;
function bindMyAccountActions() {
  var body = $('myAccountBody');
  if (!body) return;
  var btns = body.querySelectorAll('[data-act]');
  for (var i = 0; i < btns.length; i++) {
    (function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.getAttribute('data-act');
        if (act === 'change-card') openChangeCardModal();
        else if (act === 'edit-customer') openEditCustomerModal();
        else if (act === 'cancel-sub') confirmCancelSubscription();
        else if (act === 'arrependimento') confirmArrependimento();
        else if (act === 'arrependimento-retry') doArrependimento(btn, 'arrepInlineErr');
        else if (act === 'apply-promo') aplicarPromoMinhaConta(btn);
        else if (act === 'subscribe-now') {
          closeMyAccount();
          openSubscribeForm();
        } else if (act === 'reactivate') {
          closeMyAccount();
          openSubscribeForm();
        } else if (act === 'renew-month') {
          closeMyAccount();
          openSubscribeForm('one_shot');
        } else if (act === 'switch-to-subscription') {
          closeMyAccount();
          openSubscribeForm('subscription');
        } else if (act === 'reload-status') reloadAccountStatus(btn);
        else if (act === 'open-applicash') {
          closeMyAccount();
          try {
            if (typeof window.mudarAba === 'function')
              window.mudarAba(new Event('click'), 'applicash');
          } catch (_) {}
        }
      });
    })(btns[i]);
  }
}

async function reloadAccountStatus(btn) {
  if (btn) {
    btn.disabled = true;
    var prev = btn.innerHTML;
    btn.innerHTML = 'Verificando…';
  }
  try {
    await refresh(false);
    var me = await fetchMe();
    renderMyAccount(me);
  } catch (e) {
    reportSwallowed(e, 'reloadAccountStatus.refresh');
  }
  if (btn) {
    btn.disabled = false;
    btn.innerHTML = prev || 'Verificar status agora';
  }
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function fmtCpfCnpj(d) {
  d = String(d || '').replace(/\D+/g, '');
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return d;
}
function fmtPhone(d) {
  d = String(d || '').replace(/\D+/g, '');
  if (d.length === 11) return d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  if (d.length === 10) return d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
  return d;
}

// -------- Modais de gestão --------

function ensureSubModal() {
  if ($('subModal')) return;
  var div = document.createElement('div');
  div.id = 'subModal';
  div.style.cssText =
    'position:fixed;inset:0;z-index:10080;display:none;align-items:center;justify-content:center;padding:24px 16px;background:rgba(15,23,42,.6);overflow-y:auto;';
  div.innerHTML =
    '<div id="subModalCard" style="width:100%;max-width:460px;background:#fff;border-radius:14px;box-shadow:0 12px 36px rgba(0,0,0,.3);padding:24px;color:#0b1410;font-family:Figtree,sans-serif;">' +
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">' +
    '<h3 id="subModalTitle" style="font-family:Syne,sans-serif;font-size:1.1rem;margin:0;"></h3>' +
    '<button type="button" id="subModalClose" style="border:none;background:none;cursor:pointer;font-size:22px;color:#6b7d75;">&times;</button>' +
    '</div>' +
    '<div id="subModalBody" style="font-size:13.5px;color:#1d2a23;"></div>' +
    '</div>';
  document.body.appendChild(div);
  div.addEventListener('click', function (e) {
    if (e.target === div) closeSubModal();
  });
  $('subModalClose').addEventListener('click', closeSubModal);
}
function openSubModal(title, body) {
  ensureSubModal();
  $('subModalTitle').textContent = title;
  $('subModalBody').innerHTML = body;
  $('subModal').style.display = 'flex';
}
function closeSubModal() {
  var m = $('subModal');
  if (m) m.style.display = 'none';
}

function fld() {
  return 'width:100%;padding:9px 12px;font-size:13.5px;border:1px solid #d4dad7;border-radius:8px;box-sizing:border-box;';
}
function lbl() {
  return 'display:block;font-size:11.5px;font-weight:600;color:#384a42;margin-bottom:3px;';
}

function openChangeCardModal() {
  var f = fld(),
    l = lbl();
  var html =
    '<div style="margin-bottom:10px;"><label style="' +
    l +
    '">Número do cartão</label><input id="mcNumber" inputmode="numeric" autocomplete="cc-number" placeholder="0000 0000 0000 0000" style="' +
    f +
    '"></div>' +
    '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
    '<div style="flex:1;"><label style="' +
    l +
    '">Validade</label><input id="mcExp" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/AA" style="' +
    f +
    '"></div>' +
    '<div style="flex:1;"><label style="' +
    l +
    '">CVV</label><input id="mcCvv" inputmode="numeric" autocomplete="cc-csc" placeholder="000" style="' +
    f +
    '"></div>' +
    '</div>' +
    '<div style="margin-bottom:10px;"><label style="' +
    l +
    '">Nome impresso</label><input id="mcHolder" autocomplete="cc-name" style="' +
    f +
    '"></div>' +
    '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
    '<div style="flex:1;"><label style="' +
    l +
    '">CEP</label><input id="mcZip" inputmode="numeric" autocomplete="postal-code" style="' +
    f +
    '"></div>' +
    '<div style="flex:1;"><label style="' +
    l +
    '">Nº endereço</label><input id="mcAddrNum" inputmode="numeric" style="' +
    f +
    '"></div>' +
    '</div>' +
    '<div style="margin-bottom:10px;"><label style="' +
    l +
    '">Telefone</label><input id="mcPhone" type="tel" inputmode="tel" style="' +
    f +
    '"></div>' +
    '<div id="mcErr" style="display:none;font-size:12px;color:#7f1d1d;background:#fee2e2;border:1px solid #fecaca;border-radius:8px;padding:8px 10px;margin-bottom:10px;"></div>' +
    '<button id="mcSubmit" type="button" style="width:100%;border:none;cursor:pointer;padding:11px 14px;border-radius:10px;font-size:13.5px;font-weight:600;background:#059669;color:#fff;">Confirmar novo cartão</button>' +
    '<p style="margin:10px 0 0;font-size:11.5px;color:#6b7d75;">As faturas pendentes serão re-cobradas no novo cartão imediatamente.</p>';
  openSubModal('Trocar cartão', html);
  $('mcSubmit').addEventListener('click', submitChangeCard);
}

function showSubModalErr(id, msg) {
  var e = $(id);
  if (!e) return;
  e.textContent = msg;
  e.style.display = 'block';
}

async function submitChangeCard() {
  var num = ($('mcNumber') || {}).value || '';
  var exp = parseExpiry(($('mcExp') || {}).value);
  var cvv = (($('mcCvv') || {}).value || '').replace(/\D+/g, '');
  var holder = (($('mcHolder') || {}).value || '').trim();
  var zip = (($('mcZip') || {}).value || '').replace(/\D+/g, '');
  var addrNum = (($('mcAddrNum') || {}).value || '').replace(/\D+/g, '');
  var phone = (($('mcPhone') || {}).value || '').replace(/\D+/g, '');
  var digits = num.replace(/\D+/g, '');
  if (digits.length < 13 || digits.length > 19)
    return showSubModalErr('mcErr', 'Número do cartão inválido.');
  if (!exp) return showSubModalErr('mcErr', 'Validade inválida (MM/AA).');
  if (exp.expired)
    return showSubModalErr('mcErr', 'Este cartão já está expirado. Use um cartão válido.');
  if (cvv.length < 3) return showSubModalErr('mcErr', 'CVV inválido.');
  if (holder.length < 3) return showSubModalErr('mcErr', 'Nome impresso obrigatório.');
  if (zip.length !== 8) return showSubModalErr('mcErr', 'CEP inválido.');
  if (!addrNum) return showSubModalErr('mcErr', 'Número do endereço obrigatório.');
  if (phone.length < 10) return showSubModalErr('mcErr', 'Telefone inválido.');

  var btn = $('mcSubmit');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Enviando…';
  }
  try {
    var c = (lastMe && lastMe.customer) || {};
    var cpfCnpj = (c.cpfCnpj || '').replace(/\D+/g, '');
    if (cpfCnpj.length !== 11 && cpfCnpj.length !== 14) {
      showSubModalErr('mcErr', 'CPF/CNPJ ausente nos dados de cobrança. Edite os dados primeiro.');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Confirmar novo cartão';
      }
      return;
    }
    if (!isValidCpfCnpj(cpfCnpj)) {
      showSubModalErr('mcErr', 'CPF/CNPJ inválido nos dados de cobrança. Edite os dados primeiro.');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Confirmar novo cartão';
      }
      return;
    }
    var fb = window.AppliqueiFirebase;
    var userEmail =
      (fb && fb.auth && fb.auth.currentUser && fb.auth.currentUser.email) || c.email || null;
    await authedFetch('/card', {
      method: 'POST',
      body: JSON.stringify({
        creditCard: {
          holderName: holder,
          number: digits,
          expiryMonth: exp.expiryMonth,
          expiryYear: exp.expiryYear,
          ccv: cvv,
        },
        creditCardHolderInfo: {
          name: c.name || holder,
          email: userEmail,
          cpfCnpj: cpfCnpj,
          postalCode: zip,
          addressNumber: addrNum,
          phone: phone,
        },
      }),
    });
    closeSubModal();
    var me = await fetchMe();
    renderMyAccount(me);
    refresh(false);
  } catch (e) {
    console.warn('[billing] change card', e, e.detail);
    showSubModalErr('mcErr', e.message || 'Falha ao atualizar o cartão.');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Confirmar novo cartão';
    }
  }
}

function openEditCustomerModal() {
  var c = (lastMe && lastMe.customer) || {};
  var f = fld(),
    l = lbl();
  var html =
    '<div style="margin-bottom:10px;"><label style="' +
    l +
    '">Nome completo</label><input id="ecName" autocomplete="name" value="' +
    escapeHtml(c.name || '') +
    '" style="' +
    f +
    '"></div>' +
    '<div style="margin-bottom:10px;"><label style="' +
    l +
    '">E-mail</label><input id="ecEmail" type="email" autocomplete="email" value="' +
    escapeHtml(c.email || '') +
    '" style="' +
    f +
    '"></div>' +
    '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
    '<div style="flex:2;"><label style="' +
    l +
    '">CPF / CNPJ</label><input id="ecCpf" inputmode="numeric" value="' +
    escapeHtml(c.cpfCnpj || '') +
    '" style="' +
    f +
    '"></div>' +
    '<div style="flex:2;"><label style="' +
    l +
    '">Telefone</label><input id="ecPhone" type="tel" inputmode="tel" value="' +
    escapeHtml(c.phone || '') +
    '" style="' +
    f +
    '"></div>' +
    '</div>' +
    '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
    '<div style="flex:1;"><label style="' +
    l +
    '">CEP</label><input id="ecZip" inputmode="numeric" value="' +
    escapeHtml(c.postalCode || '') +
    '" style="' +
    f +
    '"></div>' +
    '<div style="flex:2;"><label style="' +
    l +
    '">Endereço</label><input id="ecAddr" value="' +
    escapeHtml(c.address || '') +
    '" style="' +
    f +
    '"></div>' +
    '<div style="flex:1;"><label style="' +
    l +
    '">Nº</label><input id="ecNum" inputmode="numeric" value="' +
    escapeHtml(c.addressNumber || '') +
    '" style="' +
    f +
    '"></div>' +
    '</div>' +
    '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
    '<div style="flex:1;"><label style="' +
    l +
    '">Complemento</label><input id="ecCompl" value="' +
    escapeHtml(c.complement || '') +
    '" style="' +
    f +
    '"></div>' +
    '<div style="flex:1;"><label style="' +
    l +
    '">Bairro</label><input id="ecProv" value="' +
    escapeHtml(c.province || '') +
    '" style="' +
    f +
    '"></div>' +
    '</div>' +
    '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
    '<div style="flex:2;"><label style="' +
    l +
    '">Cidade</label><input id="ecCity" value="' +
    escapeHtml(c.city || '') +
    '" style="' +
    f +
    '"></div>' +
    '<div style="flex:1;"><label style="' +
    l +
    '">UF</label><input id="ecState" maxlength="2" value="' +
    escapeHtml(c.state || '') +
    '" style="' +
    f +
    '"></div>' +
    '</div>' +
    '<div id="ecErr" style="display:none;font-size:12px;color:#7f1d1d;background:#fee2e2;border:1px solid #fecaca;border-radius:8px;padding:8px 10px;margin-bottom:10px;"></div>' +
    '<button id="ecSubmit" type="button" style="width:100%;border:none;cursor:pointer;padding:11px 14px;border-radius:10px;font-size:13.5px;font-weight:600;background:#059669;color:#fff;">Salvar alterações</button>';
  openSubModal('Editar dados de cobrança', html);
  $('ecSubmit').addEventListener('click', submitEditCustomer);
}

async function submitEditCustomer() {
  var name = (($('ecName') || {}).value || '').trim();
  var email = (($('ecEmail') || {}).value || '').trim();
  var cpf = (($('ecCpf') || {}).value || '').replace(/\D+/g, '');
  var phone = (($('ecPhone') || {}).value || '').replace(/\D+/g, '');
  var zip = (($('ecZip') || {}).value || '').replace(/\D+/g, '');
  var addr = (($('ecAddr') || {}).value || '').trim();
  var num = (($('ecNum') || {}).value || '').trim();
  var compl = (($('ecCompl') || {}).value || '').trim();
  var prov = (($('ecProv') || {}).value || '').trim();
  var city = (($('ecCity') || {}).value || '').trim();
  var state = (($('ecState') || {}).value || '').trim().toUpperCase();

  if (name && name.length < 3) return showSubModalErr('ecErr', 'Nome muito curto.');
  if (cpf && cpf.length !== 11 && cpf.length !== 14)
    return showSubModalErr('ecErr', 'CPF (11) ou CNPJ (14 dígitos).');
  if (cpf && !isValidCpfCnpj(cpf))
    return showSubModalErr('ecErr', 'CPF/CNPJ inválido — verifique os dígitos.');
  if (zip && zip.length !== 8) return showSubModalErr('ecErr', 'CEP precisa ter 8 dígitos.');

  var btn = $('ecSubmit');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Salvando…';
  }
  try {
    await authedFetch('/customer', {
      method: 'POST',
      body: JSON.stringify({
        name: name || undefined,
        email: email || undefined,
        cpfCnpj: cpf || undefined,
        mobilePhone: phone || undefined,
        postalCode: zip || undefined,
        address: addr || undefined,
        addressNumber: num || undefined,
        complement: compl || undefined,
        province: prov || undefined,
        city: city || undefined,
        state: state || undefined,
      }),
    });
    closeSubModal();
    var me = await fetchMe();
    renderMyAccount(me);
  } catch (e) {
    console.warn('[billing] edit customer', e, e.detail);
    showSubModalErr('ecErr', e.message || 'Falha ao salvar os dados.');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Salvar alterações';
    }
  }
}

function confirmCancelSubscription() {
  var html =
    '<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:14px 16px;margin-bottom:14px;display:flex;gap:11px;align-items:flex-start;">' +
    '<div style="flex:0 0 36px;height:36px;border-radius:10px;background:#dc2626;color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;"><i class="ph-fill ph-warning"></i></div>' +
    '<div>' +
    '<div style="font-family:Syne,sans-serif;font-weight:700;font-size:14px;color:#991b1b;letter-spacing:-.01em;">Tem certeza?</div>' +
    '<p style="margin:4px 0 0;font-size:12.5px;color:#7f1d1d;line-height:1.5;opacity:.9;">O acesso fica disponível até o fim do ciclo já pago. Nenhuma cobrança futura é emitida.</p>' +
    '</div>' +
    '</div>' +
    '<p style="margin:0 0 14px;font-size:12.5px;color:#64748b;line-height:1.5;">Pode voltar a assinar a qualquer momento, nas mesmas condições.</p>' +
    arrepLembreteNoCancelar() +
    '<div id="cancelErr" style="display:none;font-size:12.5px;color:#991b1b;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:10px 12px;margin-bottom:10px;"></div>' +
    '<div style="display:flex;gap:8px;">' +
    '<button id="cancelKeep" type="button" style="flex:1;border:1.5px solid #e2e8f0;background:#fff;cursor:pointer;padding:11px 14px;border-radius:11px;font-size:13.5px;font-weight:600;color:#334155;font-family:inherit;">Manter assinatura</button>' +
    '<button id="cancelConfirm" type="button" style="flex:1;border:none;cursor:pointer;padding:11px 14px;border-radius:11px;font-size:13.5px;font-weight:700;background:linear-gradient(180deg,#dc2626 0%,#b91c1c 100%);color:#fff;box-shadow:0 2px 8px -1px rgba(220,38,38,.4),inset 0 1px 0 rgba(255,255,255,.18);font-family:inherit;">Confirmar cancelamento</button>' +
    '</div>';
  openSubModal('Cancelar assinatura?', html);
  $('cancelKeep').addEventListener('click', closeSubModal);
  $('cancelConfirm').addEventListener('click', doCancelSubscription);
  var querDeVolta = $('cancelQuerDeVolta');
  if (querDeVolta) querDeVolta.addEventListener('click', confirmArrependimento);
}

// Quem vai cancelar nos 7 dias talvez nem saiba que pode receber de volta.
function arrepLembreteNoCancelar() {
  var a = lastMe && lastMe.arrependimento;
  if (!a || !a.podePedir || pedidoDeDevolucao(lastMe)) return '';
  return (
    '<div style="border:1px solid #e2e8f0;border-radius:12px;padding:11px 13px;margin:0 0 14px;font-size:12.5px;color:#334155;line-height:1.5;">' +
    'Ainda está nos 7 dias: em vez de só cancelar, você pode desistir e receber ' +
    fmtBRL(a.valorCents || 0) +
    ' de volta (até ' +
    arrepDia(a.ate) +
    ').' +
    '<button id="cancelQuerDeVolta" type="button" style="display:block;margin-top:8px;border:none;background:none;padding:0;color:#047857;font-weight:700;font-size:12.5px;cursor:pointer;font-family:inherit;text-decoration:underline;">Quero o dinheiro de volta</button>' +
    '</div>'
  );
}

async function doCancelSubscription() {
  var btn = $('cancelConfirm');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Cancelando…';
  }
  try {
    await authedFetch('/cancel', { method: 'POST' });
    closeSubModal();
    var me = await fetchMe();
    renderMyAccount(me);
    refresh(false);
  } catch (e) {
    console.warn('[billing] cancel', e, e.detail);
    showSubModalErr('cancelErr', e.message || 'Falha ao cancelar.');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Confirmar cancelamento';
    }
  }
}

// Motivos de acesso que significam "dentro de um ciclo já pago". Espelha
// api/_lib/access.js — o paid_period_overdue_next é o caso de quem pagou
// boleto/PIX no dia do vencimento e ainda está a compensar: já tem o mês,
// só a fatura SEGUINTE é que venceu.
function isPaidWindow(access) {
  if (!access) return false;
  return access.reason === 'paid_period' || access.reason === 'paid_period_overdue_next';
}

async function syncApplicashFromServer() {
  try {
    var me = await fetchMe();
    if (me.referralCode) {
      try {
        localStorage.setItem('appliquei_cupom_codigo', me.referralCode);
      } catch (_) {}
    }
    var assin = {
      plano: 'Mensal',
      valorMensal: (me.subscriptionBaseValueCents || me.monthlyPriceCents || 1500) / 100,
      proximaCobranca: (me.projectedNextBillCents || 0) / 100,
      status: me.subscriptionStatus || null,
      descontoPct: me.recurringDiscountPercent || 0,
    };
    try {
      localStorage.setItem('appliquei_applicash_assinatura', JSON.stringify(assin));
    } catch (_) {}

    var indicacoes = (me.referrals || []).map(function (r) {
      return {
        nome: r.email || 'Indicado',
        plano: 'Mensal',
        valorPago: (r.baseValueCents || 0) / 100,
        periodicidade: 'mensal',
        // r.active vem do servidor e usa computeAccess — inclui o indicado
        // que pagou avulso (sem subscriptionStatus). Antes, esse indicado
        // gerava crédito e ainda aparecia como "Inativo" na tela.
        status: r.active ? 'ativo' : 'inativo',
        dataAdesao: r.referralUsedAt || null,
      };
    });
    try {
      localStorage.setItem('appliquei_applicash_indicacoes', JSON.stringify(indicacoes));
    } catch (_) {}

    try {
      var creditsLog = (me.credits || []).map(function (c) {
        return {
          id: c.id,
          fromEmail: c.fromEmail,
          amountCents: c.amountCents,
          appliedAt: c.appliedAt,
          createdAt: c.createdAt,
        };
      });
      localStorage.setItem('appliquei_applicash_creditos', JSON.stringify(creditsLog));
      localStorage.setItem(
        'appliquei_applicash_resumo',
        JSON.stringify({
          activeReferrals: me.activeReferrals,
          totalReferrals: me.totalReferrals,
          pendingDiscountCents: me.pendingDiscountCents,
          totalReferralEarningsCents: me.totalReferralEarningsCents,
          projectedNextBillCents: me.projectedNextBillCents,
        })
      );
    } catch (_) {}

    return me;
  } catch (e) {
    console.warn('[billing] syncApplicash', e);
    reportSwallowed(e, 'syncApplicashFromServer');
    return null;
  }
}
function statCard(label, value) {
  return (
    '<div style="background:#fff;border:1px solid #e4ebe7;border-radius:10px;padding:10px 12px;">' +
    '<div style="font-size:11px;color:#6b7d75;text-transform:uppercase;letter-spacing:.4px;">' +
    label +
    '</div>' +
    '<div style="font-size:15px;font-weight:700;color:#0b1410;margin-top:2px;">' +
    value +
    '</div>' +
    '</div>'
  );
}

async function refresh(verbose) {
  try {
    // /me devolve access + billing + tudo da conta. Não há endpoint
    // /status — usar /me garante uma fonte única de verdade para
    // estado de acesso (caso contrário polling silencioso quebra e
    // o gate só atualiza ao abrir Minha assinatura, deixando user
    // bloqueado usando a app por inércia até clicar lá).
    var r = await authedFetch('/me', { method: 'GET' });
    applyAccess(r.access, r);
    if (verbose && r.access && r.access.status !== 'active') {
      showErr(
        'Ainda não recebemos a confirmação do pagamento. Aguarde alguns instantes e tente novamente — confirmações por PIX/boleto podem levar até 3 horas.'
      );
    }
  } catch (e) {
    if (verbose)
      showErr(e.message || 'Não foi possível verificar agora. Tente novamente em instantes.');
  }
}

function writePopupMessage(popup, title, body) {
  if (!popup || popup.closed) return;
  try {
    popup.document.open();
    popup.document.write(
      '<!doctype html><meta charset="utf-8"><title>' +
        title +
        '</title>' +
        '<body style="font-family:system-ui,sans-serif;padding:32px;max-width:560px;margin:auto;color:#0b1410;">' +
        '<h2 style="margin:0 0 8px;">' +
        title +
        '</h2>' +
        '<pre style="white-space:pre-wrap;background:#f1f5f3;padding:12px;border-radius:8px;font-size:13px;">' +
        body.replace(/[<>&]/g, function (c) {
          return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c];
        }) +
        '</pre><p style="font-size:13px;color:#4a5b53;">Pode fechar esta aba.</p>'
    );
    popup.document.close();
  } catch (_) {}
}

function openSubscribeForm(mode) {
  var title = mode === 'one_shot' ? 'Renovar 1 mês' : 'Assine para continuar';
  var sub =
    mode === 'one_shot'
      ? 'Pagamento único de 30 dias. Você decide quando renovar.'
      : 'Preencha os dados para emitir a fatura.';
  showGate(title, sub);
  if (mode === 'one_shot' || mode === 'subscription') {
    // Pré-seleciona o tab pedido pelo banner. Os botões só existem após
    // o ensureGate() ter sido feito (showGate o chama), então o timeout
    // já garante DOM montado.
    setTimeout(function () {
      try {
        setBillingMode(mode);
      } catch (_) {}
    }, 0);
  }
  setTimeout(function () {
    var el = $('billingCpfCnpj');
    if (el) el.focus();
  }, 50);
}

function parseExpiry(v) {
  var d = String(v || '').replace(/\D+/g, '');
  if (d.length < 3) return null;
  var mm = d.slice(0, 2);
  var yy = d.slice(2);
  if (yy.length === 2) yy = '20' + yy;
  if (yy.length !== 4) return null;
  var m = parseInt(mm, 10);
  if (m < 1 || m > 12) return null;
  var y = parseInt(yy, 10);
  var now = new Date();
  var curY = now.getFullYear();
  var curM = now.getMonth() + 1;
  if (y < curY || (y === curY && m < curM)) return { expired: true };
  return { expiryMonth: mm, expiryYear: yy };
}

function collectCardPayload() {
  var num = ($('ccNumber') || {}).value || '';
  var exp = parseExpiry(($('ccExp') || {}).value);
  var cvv = (($('ccCvv') || {}).value || '').replace(/\D+/g, '');
  var holder = (($('ccHolder') || {}).value || '').trim();
  var zip = (($('ccZip') || {}).value || '').replace(/\D+/g, '');
  var addrNum = (($('ccAddrNum') || {}).value || '').replace(/\D+/g, '');
  var phone = (($('ccPhone') || {}).value || '').replace(/\D+/g, '');
  var digits = num.replace(/\D+/g, '');
  if (digits.length < 13 || digits.length > 19) return { error: 'Número do cartão inválido.' };
  if (!exp) return { error: 'Validade do cartão inválida (MM/AA).' };
  if (exp.expired) return { error: 'Este cartão já está expirado. Use um cartão válido.' };
  if (cvv.length < 3) return { error: 'CVV inválido.' };
  if (holder.length < 3) return { error: 'Informe o nome impresso no cartão.' };
  if (zip.length !== 8) return { error: 'CEP inválido (8 dígitos).' };
  if (!addrNum) return { error: 'Informe o número do endereço.' };
  if (phone.length < 10) return { error: 'Telefone inválido.' };
  return {
    creditCard: {
      holderName: holder,
      number: digits,
      expiryMonth: exp.expiryMonth,
      expiryYear: exp.expiryYear,
      ccv: cvv,
    },
    holder: { zip: zip, addrNum: addrNum, phone: phone },
  };
}

async function subscribe() {
  var btn = $('billingSubscribeBtn');
  var nameEl = $('billingName');
  var cpfEl = $('billingCpfCnpj');
  var cpfRaw = cpfEl ? cpfEl.value : '';
  var cpfDigits = (cpfRaw || '').replace(/\D+/g, '');
  var nameVal = nameEl ? nameEl.value.trim() : '';

  if (cpfEl && cpfDigits.length !== 11 && cpfDigits.length !== 14) {
    showErr('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).');
    return;
  }
  if (cpfEl && !isValidCpfCnpj(cpfDigits)) {
    showErr('CPF/CNPJ inválido — verifique os dígitos.');
    return;
  }
  if (nameEl && nameVal.length < 3) {
    showErr('Informe o seu nome completo.');
    return;
  }

  var payload = { cpfCnpj: cpfDigits, name: nameVal };
  var fb = window.AppliqueiFirebase;
  var userEmail = (fb && fb.auth && fb.auth.currentUser && fb.auth.currentUser.email) || null;

  if (selectedMethod === 'CREDIT_CARD') {
    var card = collectCardPayload();
    if (card.error) {
      showErr(card.error);
      return;
    }
    payload.creditCard = card.creditCard;
    payload.creditCardHolderInfo = {
      name: nameVal,
      email: userEmail,
      cpfCnpj: cpfDigits,
      postalCode: card.holder.zip,
      addressNumber: card.holder.addrNum,
      phone: card.holder.phone,
    };
  }

  if (btn) btn.disabled = true;
  var popup = selectedMethod === 'CREDIT_CARD' ? null : window.open('about:blank', '_blank');
  if (popup) {
    var popupMsg =
      selectedBillingMode === 'one_shot' ? 'Gerando a fatura única…' : 'Criando a assinatura…';
    writePopupMessage(
      popup,
      popupMsg,
      'Falando com a Asaas. Esta aba abrirá a fatura em instantes.'
    );
  }
  // /subscribe lida com os dois modos via flag `mode`. Foi fundido com
  // o antigo /pay-month para caber no limite de 12 functions do Vercel.
  payload.mode = selectedBillingMode;
  try {
    var r = await authedFetch('/subscribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    console.log('[billing] subscribe response', r);

    if (r.paymentMethod === 'CREDIT_CARD') {
      showGate(
        'Processando o pagamento',
        'Cobrança em curso no cartão terminado em ' +
          (r.cardLast4 || '••••') +
          '. Vamos confirmar em instantes.'
      );
      await waitForActive(20);
      return;
    }

    if (r.invoiceUrl) {
      if (popup && !popup.closed) {
        popup.location.href = r.invoiceUrl;
        showGate(
          'Conclua o pagamento',
          'Abrimos a fatura em uma nova aba. Depois de pagar, toque em “Já paguei” para verificar.'
        );
        startActivePolling();
      } else {
        // Popup bloqueado: oferece link explícito em vez de redirect destruir a sessão.
        showGate(
          'Conclua o pagamento',
          'Abra a fatura no link abaixo. Depois de pagar, volte aqui e toque em "Já paguei — verificar status".'
        );
        var err = $('billingErr');
        if (err) {
          err.innerHTML =
            'O seu navegador bloqueou o popup. <a href="' +
            r.invoiceUrl +
            '" target="_blank" rel="noopener" style="color:#059669;text-decoration:underline;font-weight:600;">Abrir fatura</a>';
          err.style.background = '#ecfdf5';
          err.style.borderColor = '#a7f3d0';
          err.style.color = '#065f46';
          err.style.display = 'block';
        }
        startActivePolling();
      }
    } else if (r.alreadyActive) {
      writePopupMessage(
        popup,
        'Já tem assinatura ativa',
        'A sua assinatura (id: ' +
          (r.subscriptionId || '?') +
          ') já existe, mas não há fatura pendente. Verifique no painel Asaas. Resposta:\n\n' +
          JSON.stringify(r, null, 2)
      );
      await refresh(false);
    } else {
      writePopupMessage(
        popup,
        'Sem link de pagamento',
        'O backend respondeu mas não devolveu invoiceUrl. Resposta:\n\n' +
          JSON.stringify(r, null, 2)
      );
      showErr('Não foi possível obter o link de pagamento.');
    }
  } catch (e) {
    console.warn('[billing] subscribe', e, e.detail);
    if (popup)
      writePopupMessage(
        popup,
        'Erro ao criar assinatura',
        (e.message || 'erro') + '\n\n' + JSON.stringify(e.detail || {}, null, 2)
      );
    showErr(e.message || 'Falha ao criar assinatura.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function waitForActive(maxAttempts) {
  var attempts = 0;
  while (attempts < maxAttempts) {
    await new Promise(function (r) {
      setTimeout(r, 2500);
    });
    attempts++;
    try {
      var s = await authedFetch('/me', { method: 'GET' });
      if (s.access && s.access.status === 'active') {
        applyAccess(s.access, s);
        try {
          await syncApplicashFromServer();
        } catch (_) {
          reportSwallowed(_, 'waitForActive.syncApplicash');
        }
        return true;
      }
    } catch (_) {}
  }
  showErr('Não recebemos confirmação ainda. Use "Já paguei — verificar status".');
  return false;
}

function startActivePolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  // Polling rápido (5s) por 5 minutos. Depois cai para o ritmo normal (30s)
  // para não desperdiçar requests se o usuário deixar a aba aberta.
  var ticks = 0;
  var FAST_MAX_TICKS = 60; // 60 × 5s = 5min
  pollTimer = setInterval(function () {
    ticks++;
    refresh(false);
    if (ticks >= FAST_MAX_TICKS) {
      clearInterval(pollTimer);
      pollTimer = setInterval(function () {
        refresh(false);
      }, POLL_MS);
    }
  }, 5000);
}

// Bloqueio temporário durante verificação de signup Google na aba
// "Entrar" (evita criar customer no Asaas se o user será rejeitado).
// Antes vivia em window.__appliqueiBlockBilling — global público que
// qualquer script no console podia setar para impedir o gate. Agora é
// closure exposta só via AppliqueiBilling.setSignupBlock(boolean).
// Continua "bypassável" via DevTools (toda lógica client é), mas remove
// o atalho de uma palavra no console.
var signupBlocked = false;
// Usuário cujo onUser foi ADIADO pelo bloqueio. A cada abertura do app o
// auth-gate liga o bloqueio enquanto confere getRedirectResult(); quando a
// sessão restaurava nesse meio-tempo, onUser desistia e, ao soltar o
// bloqueio, ninguém o chamava de novo: o app abria sem portão para quem não
// tem assinatura (lançava, o servidor recusava a gravação e tudo sumia ao
// reabrir) até alguém abrir "Minha assinatura". Agora soltar o bloqueio
// retoma a verificação adiada.
var deferredUser = null;
var initInFlightUid = null;
function setSignupBlock(v) {
  signupBlocked = !!v;
  if (signupBlocked || !deferredUser) return;
  var pend = deferredUser;
  deferredUser = null;
  // Só retoma se o MESMO usuário continua logado: no signup Google
  // rejeitado o auth-gate faz signOut antes de soltar o bloqueio, e aí não
  // pode nascer billing nenhum.
  try {
    var fb = window.AppliqueiFirebase;
    var u = fb && fb.auth && fb.auth.currentUser;
    if (u && u.uid === pend.uid && !lastAccess) onUser(u);
  } catch (_) {}
}

function onUser(user) {
  if (!user) {
    hideGate();
    ensureTrialBanner(0);
    ensureVerifyBanner(false);
    stopPolling();
    lastAccess = null;
    return;
  }
  if (signupBlocked) {
    deferredUser = user;
    return;
  }
  deferredUser = null;
  // Uma verificação por vez. No cadastro Google o auth-gate solta o
  // bloqueio (que retoma o onUser adiado) e chama kickstart() logo em
  // seguida: sem isto saíam dois /init juntos, e na conta nova o segundo
  // batia na trava init_in_progress (409) e piscava "Não foi possível
  // verificar a sua assinatura".
  if (initInFlightUid === user.uid) return;
  initInFlightUid = user.uid;
  initBilling()
    .finally(function () {
      initInFlightUid = null;
    })
    .then(function () {
      syncApplicashFromServer().then(function () {
        if (typeof window.atualizarTelaApplicash === 'function') {
          try {
            var sec = document.getElementById('applicash');
            if (sec && sec.classList && sec.classList.contains('ativa'))
              window.atualizarTelaApplicash();
          } catch (_) {}
        }
      });
    });
}

var attempts = 0;
function attach() {
  if (window.__APPLIQUEI_DEMO__) return; // demonstração: sem conta, sem cobrança
  attempts++;
  var fb = window.AppliqueiFirebase;
  if (fb && fb.ready && fb.auth) {
    fb.auth.onAuthStateChanged(onUser);
    return;
  }
  if (attempts > 80) return;
  setTimeout(attach, 250);
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', attach);
} else {
  attach();
}

// Defesa em profundidade contra acesso indevido:
//   1) Re-checa o status ao voltar para a aba — pega trial que expirou
//      enquanto o user estava noutra aba, ou conta que foi bloqueada
//      server-side por chargeback/refund sem o front saber.
//   2) Se o app subiu sem nunca ter aplicado access (race de auth,
//      /init que falhou silenciosamente, etc.), força uma tentativa.
//   3) Sanity check a cada 5 min mesmo com a aba aberta — captura
//      mudanças server-side dentro de uma sessão longa.
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState !== 'visible') return;
  var fb = window.AppliqueiFirebase;
  var u = fb && fb.auth && fb.auth.currentUser;
  if (!u) return;
  if (lastAccess == null) {
    // Nunca aplicou: re-inicia a partir do zero.
    try {
      initBilling();
    } catch (_) {}
  } else {
    // Já aplicou: revalida o estado atual.
    try {
      refresh(false);
    } catch (_) {}
  }
});
setInterval(
  function () {
    if (document.visibilityState !== 'visible') return;
    var fb = window.AppliqueiFirebase;
    if (!fb || !fb.auth || !fb.auth.currentUser) return;
    if (lastAccess) {
      try {
        refresh(false);
      } catch (_) {}
    } else if (!signupBlocked) {
      // Logado e nunca verificado: era exatamente o buraco por onde a conta
      // sem assinatura passava a sessão inteira sem portão.
      try {
        initBilling();
      } catch (_) {}
    }
  },
  5 * 60 * 1000
);

window.AppliqueiBilling = {
  // Tela do convite (fase de testes) — exposta para o teste de tela.
  pedirConvite: mostrarPedidoConvite,
  refresh: function () {
    return refresh(true);
  },
  subscribe: subscribe,
  getAccess: function () {
    return lastAccess;
  },
  getBilling: function () {
    return lastBilling;
  },
  openSubscribeForm: openSubscribeForm,
  openMyAccount: openMyAccount,
  closeMyAccount: closeMyAccount,
  fetchMe: fetchMe,
  syncApplicash: syncApplicashFromServer,
  // Dispara onUser manualmente para o user logado atual. Usado após
  // o block ser liberado (Google login validado) para iniciar billing.
  // Repete em 1.5s/4s para cobrir o caso em que onAuthStateChanged
  // disparou enquanto signupBlocked=true (race no signup Google novo):
  // sem isto o trial banner só apareceria depois do próximo refresh
  // manual, pois nenhum re-trigger de onUser aconteceria.
  kickstart: function () {
    var fb = window.AppliqueiFirebase;
    var attempt = function () {
      try {
        var u = fb && fb.ready && fb.auth && fb.auth.currentUser;
        if (u && !signupBlocked) onUser(u);
      } catch (_) {}
    };
    attempt();
    // Retry curto só se o primeiro /init ainda não populou lastAccess.
    // Cobre o race do signup Google novo, em que onAuthStateChanged
    // disparou enquanto signupBlocked=true e o trial banner ficava sem
    // aparecer até refresh manual.
    setTimeout(function () {
      if (!lastAccess) attempt();
    }, 1500);
    setTimeout(function () {
      if (!lastAccess) attempt();
    }, 4500);
  },
  setSignupBlock: setSignupBlock,
};
