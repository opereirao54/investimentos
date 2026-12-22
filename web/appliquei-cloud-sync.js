/**
 * Sincronização segura: espelha chaves da app (futurorico_* / appliquei_*)
 * em Firestore em users/{uid}/data/main — só após login Firebase.
 * Requer firestore.rules publicados (ver firestore.rules na raiz do projeto).
 *
 * Schema v2: conflict resolution por chave (last-write-wins por timestamp local).
 *   {
 *     schemaVersion: 2,
 *     keys:    { [k]: stringValue },   // valores correntes; deleções saem via FieldValue.delete()
 *     keyRevs: { [k]: msEpoch },       // rev por chave; sobrevive a tombstones (k presente aqui mesmo após delete)
 *     updatedAt: serverTimestamp
 *   }
 * Compat: docs antigos sem keyRevs usam updatedAt como rev de fallback global.
 *
 * Onda 3 — convertido para ES module. O IIFE e o bloco-com-chaves que
 * embrulhavam o conteúdo foram removidos: o escopo do módulo já isola as
 * `var` do global, e o bloco extra induzia o esbuild minifier a gerar
 * conflito de nome (`w` declarado duas vezes no chunk minificado, ver
 * https://github.com/vitejs/vite/issues — symptom: tela travada em
 * "A preparar autenticação…" porque o chunk inteiro nem chega a parsear).
 * A indentação +2 ficou para minimizar o diff da conversão.
 * `window.AppliqueiCloudSync` continua exposto no final para os
 * consumidores legados (HTML inline).
 */
var DEBOUNCE_MS = 2000;
// Beacon eager: curto, para o fetch (página ativa, sem limite de tamanho)
// partir cedo — antes de o usuário mandar o tab para segundo plano.
var BEACON_DEBOUNCE_MS = 300;
// No mobile, .get({source:'server'}) pode ficar pendurado numa ligação
// meia-aberta (após background / troca de rede) sem resolver nem rejeitar.
// Sem um teto, pullInFlight/initialPullDone ficavam presos para sempre e TODO
// o sync via SDK parava. Ao estourar, caímos para a cópia em cache (ver
// pullAndApply) e destravamos os caminhos de push.
var PULL_SERVER_TIMEOUT_MS = 8000;
var timer = null;
var beaconTimer = null;
var applyingPull = false;
var authHooked = false;
var pullInFlight = false;
// initialPullDone: o boot completou uma tentativa de pull (servidor OU cache).
// Destrava a lógica de visibilidade/re-pull.
var initialPullDone = false;
// serverViewReady: já tivemos uma visão FRESCA do servidor (get server ok ou
// snapshot não-cache). Gateia só o push via SDK set(merge) — que não compara
// rev e poderia clobberar uma key que outro device atualizou. O beacon NÃO
// depende disto: o endpoint /api/sync/push faz LWW por-rev no servidor, então
// é seguro enviar antes mesmo de termos visto o remoto.
var serverViewReady = false;
var unsubscribeSnapshot = null;
var listenerUid = null;
var pendingLocalWrite = false;
// Set in-memory de chaves alteradas localmente aguardando push. Não precisa
// de persistência: em cada pull reconciliamos comparando localRevs vs remoteRevs.
var dirtyKeys = {};

var LAST_UID_KEY = 'appliquei_cloud_last_uid';
var KEY_REVS_LS = 'appliquei_cloud_key_revs';
var DELETIONS_LS = 'appliquei_cloud_deletions';

// ===================================================================
// BASE + MESCLAGEM (21/12/2026 — "sumiram lançamentos que eu tinha feito")
// ===================================================================
// Todas as transações moram numa chave só, e "o rev maior vence a chave
// inteira". O celular que volta do segundo plano com a cópia de ontem, e paga
// uma conta antes de o re-pull chegar, manda um rev NOVO com o array VELHO: o
// que o PC lançou no meio-tempo some e o "pago" que ele marcou volta a "a
// pagar". Medido em test/sync-conflito-aparelhos.test.js com este módulo e o
// /api/sync/push reais, não deduzido.
//
// A BASE de uma chave é a versão do SERVIDOR sobre a qual a cópia local foi
// montada: o rev e, nas chaves de lista/objeto, o conteúdo. Cada envio leva o
// rev da base (`baseRevs`); se o servidor já passou dela, recusa como conflito
// e este aparelho mescla em três vias — base, o que mudou aqui, o que mudou lá
// — lançamento por lançamento e campo por campo, antes de reenviar.
var BASE_REVS_LS = 'appliquei_cloud_base_revs';
var BASE_VAL_PREFIX = 'appliquei_cloud_base::';
// Chave → rev do servidor que recusou o nosso envio. Enquanto a base não
// alcançar esse rev (pull + mesclagem), a chave não é reenviada: sem isto, um
// pull que voltasse do cache reenviaria a mesma base velha em ciclo.
var conflitos = {};
// A cópia da nuvem já foi gravada no localStorage e a página vai recarregar.
// Até lá, as listas EM MEMÓRIA do app (transacoes, sonhos…) são as antigas: se
// o app salvar alguma coisa nessa janela, grava o array velho por cima do que
// acabou de chegar — com base atual, o servidor aceitaria. Por isso as
// gravações de chaves sincronizadas ficam bloqueadas até o reload.
var recarregandoPorPull = false;

function getBaseRevs() {
  return readJsonMap(BASE_REVS_LS);
}

function getBase(k) {
  var revs = getBaseRevs();
  if (!Object.prototype.hasOwnProperty.call(revs, k)) return null;
  var val = null;
  try {
    val = localStorage.getItem(BASE_VAL_PREFIX + k);
  } catch (_) {}
  return { rev: Number(revs[k]) || 0, val: val };
}

// Só lista ou objeto JSON vale guardar inteiro: é o que dá para mesclar. Um
// número ou texto solto segue "o mais recente vence".
function _valorMesclavel(s) {
  if (s == null) return false;
  var c = String(s).charAt(0);
  if (c !== '[' && c !== '{') return false;
  var v = _jsonOu(s, undefined);
  return v !== undefined && v !== null && typeof v === 'object';
}

function setBase(k, rev, val) {
  var m = getBaseRevs();
  m[k] = rev;
  writeJsonMap(BASE_REVS_LS, m);
  try {
    if (_valorMesclavel(val)) localStorage.setItem(BASE_VAL_PREFIX + k, String(val));
    else localStorage.removeItem(BASE_VAL_PREFIX + k);
  } catch (_) {
    // Sem espaço para a cópia da base: a mesclagem cai para união (não perde
    // nada, no pior caso ressuscita um item excluído).
    try {
      localStorage.removeItem(BASE_VAL_PREFIX + k);
    } catch (__) {}
  }
}

// Aparelho que já sincronizava antes desta versão: a base de cada chave é o
// que ele tem, no rev que ele viu. Roda no attach, antes de qualquer gravação
// desta sessão chegar ao sync.
function semearBaseInicial() {
  var revs = getLocalRevs();
  var bases = getBaseRevs();
  var mudou = false;
  Object.keys(revs).forEach(function (k) {
    if (!shouldSyncKey(k) || Object.prototype.hasOwnProperty.call(bases, k)) return;
    var v = null;
    try {
      v = localStorage.getItem(k);
    } catch (_) {}
    bases[k] = revs[k];
    mudou = true;
    if (_valorMesclavel(v)) {
      try {
        localStorage.setItem(BASE_VAL_PREFIX + k, v);
      } catch (_) {}
    }
  });
  if (mudou) writeJsonMap(BASE_REVS_LS, bases);
}

function _jsonOu(s, padrao) {
  try {
    return JSON.parse(s);
  } catch (_) {
    return padrao;
  }
}

function _ehObjeto(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function _igual(a, b) {
  if (a === b) return true;
  return JSON.stringify(a) === JSON.stringify(b);
}

// Identidade de um item numa lista: o `id` quando existe; senão o próprio
// conteúdo. O sufixo #n separa repetições (dois itens com o mesmo id não
// podem virar um só na mesclagem).
function _chavesDaLista(arr) {
  var cont = {};
  return arr.map(function (it) {
    var id =
      _ehObjeto(it) && (typeof it.id === 'string' || typeof it.id === 'number') && it.id !== ''
        ? 'i:' + String(it.id)
        : 'c:' + JSON.stringify(it);
    cont[id] = (cont[id] || 0) + 1;
    return id + '#' + cont[id];
  });
}

function _mesclarListas(b, l, r) {
  var kb = _chavesDaLista(b);
  var kl = _chavesDaLista(l);
  var kr = _chavesDaLista(r);
  var mb = {};
  var ml = {};
  var mr = {};
  kb.forEach(function (k, i) {
    mb[k] = b[i];
  });
  kl.forEach(function (k, i) {
    ml[k] = l[i];
  });
  kr.forEach(function (k, i) {
    mr[k] = r[i];
  });
  var tem = function (m, k) {
    return Object.prototype.hasOwnProperty.call(m, k);
  };
  var out = [];
  // Na ordem deste aparelho…
  kl.forEach(function (k, i) {
    var li = l[i];
    if (tem(mr, k)) {
      out.push(_mesclar3(tem(mb, k) ? mb[k] : undefined, li, mr[k]));
    } else if (tem(mb, k)) {
      // O outro aparelho excluiu. Se este não mexeu, a exclusão vale; se
      // mexeu, fica — perder uma edição é pior que manter um item.
      if (!_igual(li, mb[k])) out.push(li);
    } else {
      out.push(li); // novo daqui
    }
  });
  // …e depois o que só o outro aparelho tem.
  kr.forEach(function (k, i) {
    if (tem(ml, k)) return;
    var ri = r[i];
    if (tem(mb, k)) {
      // Este aparelho excluiu: vale, a não ser que o outro tenha mexido.
      if (!_igual(ri, mb[k])) out.push(ri);
    } else {
      out.push(ri); // novo de lá
    }
  });
  return out;
}

function _mesclarObjetos(b, l, r) {
  var out = {};
  var tem = function (o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  };
  var chaves = [];
  var visto = {};
  [l, r, b].forEach(function (o) {
    Object.keys(o).forEach(function (k) {
      if (!visto[k]) {
        visto[k] = true;
        chaves.push(k);
      }
    });
  });
  chaves.forEach(function (k) {
    var inL = tem(l, k);
    var inR = tem(r, k);
    var inB = tem(b, k);
    if (inL && inR) out[k] = _mesclar3(inB ? b[k] : undefined, l[k], r[k]);
    else if (inL) {
      if (!(inB && _igual(l[k], b[k]))) out[k] = l[k];
    } else if (inR) {
      if (!(inB && _igual(r[k], b[k]))) out[k] = r[k];
    }
  });
  return out;
}

// Três vias: b = base (undefined = desconhecida → união), l = deste aparelho,
// r = do servidor. Quem não mexeu cede para quem mexeu; os dois mexeram no
// mesmo campo → fica o deste aparelho (a ação mais recente da pessoa aqui).
function _mesclar3(b, l, r) {
  if (_igual(l, r)) return l;
  if (b !== undefined) {
    if (_igual(l, b)) return r;
    if (_igual(r, b)) return l;
  }
  if (Array.isArray(l) && Array.isArray(r) && (b === undefined || Array.isArray(b))) {
    return _mesclarListas(b || [], l, r);
  }
  if (_ehObjeto(l) && _ehObjeto(r) && (b === undefined || _ehObjeto(b))) {
    return _mesclarObjetos(b || {}, l, r);
  }
  return l;
}

// Mescla três textos JSON. Devolve o texto mesclado, ou null quando a chave
// não é lista/objeto (aí quem chama aplica "o mais recente vence").
function mesclarValores(baseStr, localStr, remotoStr) {
  if (!_valorMesclavel(localStr) || !_valorMesclavel(remotoStr)) return null;
  var l = _jsonOu(localStr, undefined);
  var r = _jsonOu(remotoStr, undefined);
  var b = _valorMesclavel(baseStr) ? _jsonOu(baseStr, undefined) : undefined;
  if (Array.isArray(l) !== Array.isArray(r)) return null;
  return JSON.stringify(_mesclar3(b, l, r));
}

function shouldSyncKey(key) {
  if (!key || typeof key !== 'string') return false;
  // Modo demonstração: nenhuma chave sobe — segunda trava, para o caso de o
  // Firebase ter subido mesmo assim (ver appliquei-demo.js).
  if (typeof window !== 'undefined' && window.__APPLIQUEI_DEMO__) return false;
  // Estado do LOGIN neste aparelho (modo convidado, cadastro Google à espera
  // de confirmação): não é dado do usuário — não sobe para a nuvem nem some
  // na troca de conta (clearUserScopedKeys), que roda justamente no meio do
  // login.
  if (key.indexOf('appliquei_auth_') === 0) return false;
  if (key.indexOf('appliquei_cloud_') === 0) return false;
  return key.indexOf('futurorico_') === 0 || key.indexOf('appliquei_') === 0;
}

function storageValuesEqual(cur, next) {
  if (cur === next) return true;
  var a = cur == null ? '' : String(cur);
  var b = next == null ? '' : String(next);
  if (a === b) return true;
  try {
    return JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b));
  } catch (_) {
    return false;
  }
}

function tsMillis(t) {
  if (!t) return null;
  if (typeof t.toMillis === 'function') return t.toMillis();
  if (typeof t.seconds === 'number') return t.seconds * 1000;
  return null;
}

function readJsonMap(lsKey) {
  try {
    var raw = localStorage.getItem(lsKey);
    if (!raw) return {};
    var v = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch (_) {
    return {};
  }
}

function writeJsonMap(lsKey, m) {
  try {
    localStorage.setItem(lsKey, JSON.stringify(m || {}));
  } catch (_) {}
}

function getLocalRevs() {
  return readJsonMap(KEY_REVS_LS);
}
function getLocalDeletions() {
  return readJsonMap(DELETIONS_LS);
}

function setLocalRev(k, t) {
  var m = getLocalRevs();
  m[k] = t;
  writeJsonMap(KEY_REVS_LS, m);
}

// Rev monotónico (Lamport-style). O LWW por-rev do servidor decide quem ganha
// comparando revs; se usássemos só Date.now(), um device com o relógio
// atrasado perderia SEMPRE — o seu write seria descartado em silêncio (curRev
// >= rev). Causa real de "lancei no celular e não gravou" quando o celular
// está alguns segundos atrás do relógio que escreveu por último.
//
// Garantia: o novo rev é estritamente maior que (a) o rev que já vimos para
// esta key (que, após um pull, é o rev remoto) e (b) qualquer rev emitido
// nesta sessão. Assim, um write feito DEPOIS de ler o valor da web ganha
// sempre, independentemente de desvio de relógio. Continua a usar Date.now()
// como base para manter ordenação temporal entre devices saudáveis.
var lastRevIssued = 0;
function nextRev(key) {
  var seen = getLocalRevs()[key] || 0;
  var rev = Date.now();
  if (rev <= seen) rev = seen + 1;
  if (rev <= lastRevIssued) rev = lastRevIssued + 1;
  lastRevIssued = rev;
  return rev;
}

function setLocalDeletion(k, t) {
  var d = getLocalDeletions();
  d[k] = t;
  writeJsonMap(DELETIONS_LS, d);
}

function removeLocalDeletion(k) {
  var d = getLocalDeletions();
  if (k in d) {
    delete d[k];
    writeJsonMap(DELETIONS_LS, d);
  }
}

function mainRef(uid) {
  var db = window.AppliqueiFirebase && AppliqueiFirebase.db;
  if (!db) throw new Error('Firestore não inicializado');
  return db.collection('users').doc(uid).collection('data').doc('main');
}

// Envio pelo debounce. Antes era um set(merge) direto no documento pelo SDK do
// Firestore — e ele NÃO compara rev nem base: com a persistência offline ligada
// (appliquei-firebase-init.js), uma gravação feita sem sinal ficava na fila do
// SDK e era reenviada às cegas quando a rede voltava, sobrescrevendo o que outro
// aparelho tinha gravado depois (inclusive o rev, que andava para trás). Agora
// todo envio passa por /api/sync/push, o único lugar que decide quem vence.
function flushPush() {
  timer = null;
  pendingLocalWrite = false;
  if (conflitoSemMesclar()) pedirPull();
  // Pull em curso: o settle dele reagenda o envio já com a base nova.
  if (pullInFlight) return;
  beaconFlushNow('debounce', false);
}

// Envio imediato pedido pelo app depois de um salvamento importante
// (salvarTransacoes({flush:true}) e afins).
function forceFlushNow() {
  cancelarDebounce();
  beaconFlushNow('force', false);
}

function cancelarDebounce() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  pendingLocalWrite = false;
}

// Alguma chave recusada por conflito cuja base ainda não alcançou o servidor?
function conflitoSemMesclar() {
  var revs = getBaseRevs();
  return Object.keys(conflitos).some(function (k) {
    return (Number(revs[k]) || 0) < conflitos[k];
  });
}

function pedirPull() {
  var fb = window.AppliqueiFirebase;
  var u = fb && fb.auth && fb.auth.currentUser;
  if (!u || pullInFlight) return;
  try {
    pullAndApply(u.uid, function () {});
  } catch (_) {}
}

// -------------------------------------------------------------------
// Beacon path: garante entrega quando o tab é morto pelo OS no mobile.
// O Firestore SDK enfileira a escrita em IndexedDB e tenta enviar via
// WebSocket interna — mas o iOS pode suspender o processo antes da
// transmissão real. navigator.sendBeacon é desenhado precisamente
// para sobreviver ao unload, então duplicamos o envio para /api/sync/push,
// que valida o token e faz merge transacional com LWW por-rev.
// O endpoint é idempotente, portanto este duplo-envio é seguro.
// -------------------------------------------------------------------
var cachedIdToken = null;
function refreshIdTokenCache(fb) {
  try {
    var u = fb && fb.auth && fb.auth.currentUser;
    if (!u) {
      cachedIdToken = null;
      return;
    }
    u.getIdToken()
      .then(function (t) {
        cachedIdToken = t;
      })
      .catch(function () {});
  } catch (_) {}
}

function startIdTokenCache(fb) {
  if (!fb || !fb.auth) return;
  // Warm imediato: se já existe currentUser no attach, garante token cacheado
  // antes do primeiro beacon disparar.
  refreshIdTokenCache(fb);
  if (typeof fb.auth.onIdTokenChanged !== 'function') return;
  try {
    fb.auth.onIdTokenChanged(function (user) {
      if (!user) {
        cachedIdToken = null;
        return;
      }
      try {
        user
          .getIdToken()
          .then(function (t) {
            cachedIdToken = t;
          })
          .catch(function () {});
      } catch (_) {}
    });
  } catch (_) {}
}

function buildBeaconPayload() {
  var dirty = Object.keys(dirtyKeys);
  var deletions = getLocalDeletions();
  if (dirty.length === 0 && Object.keys(deletions).length === 0) return null;

  var localRevs = getLocalRevs();
  var bases = getBaseRevs();
  var keysOut = {};
  var revsOut = {};
  var baseOut = {};

  dirty.forEach(function (k) {
    if (!shouldSyncKey(k)) return;
    var base = Number(bases[k]) || 0;
    // Recusada por conflito e ainda não mesclada: reenviar agora seria mandar
    // de novo a mesma base velha.
    if (conflitos[k] && base < conflitos[k]) return;
    var v;
    try {
      v = localStorage.getItem(k);
    } catch (_) {
      v = null;
    }
    if (v === null) return;
    keysOut[k] = v;
    revsOut[k] = localRevs[k] || Date.now();
    // Sem base = este aparelho nunca viu a chave no servidor (aparelho novo, ou
    // que lançou antes do primeiro pull). 0 faz o servidor recusar se a chave
    // já existir lá — em vez de trocar a conta inteira pelo que tem aqui.
    baseOut[k] = base;
  });

  Object.keys(deletions).forEach(function (k) {
    if (!shouldSyncKey(k)) return;
    // null no JSON é convertido em FieldValue.delete() pelo endpoint.
    // Exclusão da chave inteira ("Recomeçar do zero") segue sem base: é a
    // vontade explícita de apagar e vale a mais recente.
    keysOut[k] = null;
    revsOut[k] = deletions[k];
  });

  if (Object.keys(keysOut).length === 0) return null;
  return { keys: keysOut, keyRevs: revsOut, baseRevs: baseOut };
}

// Transmissão de fato do beacon. Separada para podermos chamá-la tanto com o
// token em cache (síncrono) como após resolver getIdToken() (assíncrono).
// 1) fetch+keepalive: caminho preferencial — logamos status/erro e sobrevive
//    ao unload. 2) sendBeacon: fallback se fetch keepalive não existir.
// O endpoint /api/sync/push é idempotente e faz LWW por-rev, por isso reenviar
// o mesmo payload (eager + visibility + pagehide) é seguro.
// /api/sync/push responde 200 mesmo quando recusa chaves. Antes isso era
// invisível: o app seguia exibindo "Salvo às HH:MM" para writes que o servidor
// tinha jogado fora, e o bug sobreviveu a quatro tentativas de correção porque
// nada em lugar nenhum indicava a perda. Qualquer recusa agora vira erro no
// console E no rótulo de status.
function reportSyncFailure(msg) {
  try {
    window.AppliqueiCloudSync = window.AppliqueiCloudSync || {};
    window.AppliqueiCloudSync.lastError = { msg: msg, at: Date.now() };
  } catch (_) {}
  try {
    var el = document.getElementById('ultimoSalvoTxt');
    if (el) {
      el.textContent = 'Não sincronizado';
      el.title = msg;
      el.style.color = '#dc2626';
    }
  } catch (_) {}
}

function clearSyncFailure() {
  try {
    if (window.AppliqueiCloudSync) window.AppliqueiCloudSync.lastError = null;
  } catch (_) {}
  try {
    var el = document.getElementById('ultimoSalvoTxt');
    if (el && el.style.color) {
      el.style.color = '';
      el.title = '';
    }
  } catch (_) {}
}

// Um envio de página ativa por vez. Duas gravações seguidas com a resposta
// da primeira ainda no ar mandariam a segunda com a base antiga — e o servidor
// a recusaria como conflito com a própria gravação deste aparelho (resolve,
// mas custa um pull inteiro). O envio de saída (keepalive) não espera: a aba
// pode morrer.
var envioNoAr = false;
var envioNoArDesde = 0;
// Conexão meia-aberta (comum no celular): o fetch nem resolve nem rejeita.
// Passado este tempo, o envio pendurado é dado como perdido e a fila anda —
// senão o sync ficaria parado até recarregar a página.
var ENVIO_TETO_MS = 20000;
var reenviarAoVoltar = false;
var timerReenvio = null;

function agendarReenvio(ms) {
  if (timerReenvio) return;
  timerReenvio = setTimeout(function () {
    timerReenvio = null;
    beaconFlushNow('retry', false);
  }, ms || 15000);
}

function postBeacon(token, payload, reason, viaUnload) {
  if (!viaUnload) {
    if (envioNoAr && Date.now() - envioNoArDesde < ENVIO_TETO_MS) {
      reenviarAoVoltar = true;
      agendarReenvio(ENVIO_TETO_MS);
      return;
    }
    envioNoAr = true;
    envioNoArDesde = Date.now();
  }
  var body = JSON.stringify({
    idToken: token,
    keys: payload.keys,
    keyRevs: payload.keyRevs,
    baseRevs: payload.baseRevs || {},
  });

  // CAUSA RAIZ do "grava na web mas não no celular": fetch({keepalive:true}) e
  // navigator.sendBeacon têm limite de ~64KB de corpo no browser — ACIMA disso
  // o request falha em SILÊNCIO. futurorico_transacoes (todas as transações num
  // único JSON) passa disso facilmente. Em página ATIVA não usamos keepalive (um
  // fetch normal não tem limite e segue mesmo que a aba vá para segundo plano).
  // Só no unload (visibility-hidden/pagehide) é que keepalive faz falta — e aí,
  // se o corpo for grande, não o forçamos (cairia); o eager já terá enviado.
  var KEEPALIVE_MAX = 50 * 1024;
  var tooBigForKeepalive = body.length > KEEPALIVE_MAX;
  var useKeepalive = !!viaUnload && !tooBigForKeepalive;

  var meuInicio = envioNoArDesde;
  function fimDoEnvio() {
    if (viaUnload) return;
    // Um envio dado como perdido que resolve tarde não solta a vez de outro.
    if (envioNoArDesde !== meuInicio) return;
    envioNoAr = false;
    if (reenviarAoVoltar) {
      reenviarAoVoltar = false;
      beaconFlushNow('fila', false);
    }
  }

  var sent = false;
  try {
    if (typeof window.fetch === 'function') {
      sent = true;
      var opts = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body,
        credentials: 'same-origin',
      };
      if (useKeepalive) opts.keepalive = true;
      window
        .fetch('/api/sync/push', opts)
        .then(function (r) {
          if (!r.ok) {
            console.warn('[AppliqueiCloudSync] push HTTP', r.status, reason || '');
            try {
              r.text().then(function (t) {
                console.warn('[AppliqueiCloudSync] push body', t);
              });
            } catch (_) {}
            if (r.status === 401) refreshIdTokenCache(window.AppliqueiFirebase);
            reportSyncFailure('O servidor respondeu ' + r.status + '. Tentando de novo.');
            agendarReenvio();
            return;
          }
          // O endpoint responde 200 mesmo quando não grava nada: quem decide é o
          // corpo (acceptedKeys / conflicts / rejected / staleKeys).
          return r.json().then(function (j) {
            tratarRespostaPush(j || {}, payload, reason, body.length, useKeepalive);
          });
        })
        .catch(function (e) {
          console.warn('[AppliqueiCloudSync] push fetch', reason || '', e && (e.message || e));
          // Sem rede: fica sujo e tenta de novo (e no evento 'online').
          agendarReenvio();
        })
        .then(fimDoEnvio, fimDoEnvio);
    }
  } catch (e) {
    sent = false;
    console.warn('[AppliqueiCloudSync] push fetch threw', e && (e.message || e));
    fimDoEnvio();
  }

  // Fallback sendBeacon: só quando o fetch não pôde ser usado E o corpo cabe no
  // limite (senão sendBeacon também rejeita silenciosamente).
  if (
    !sent &&
    !tooBigForKeepalive &&
    typeof navigator !== 'undefined' &&
    typeof navigator.sendBeacon === 'function'
  ) {
    try {
      var blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/api/sync/push', blob);
    } catch (e) {
      console.warn('[AppliqueiCloudSync] sendBeacon', e && (e.message || e));
    }
  }
}

// O que a resposta do servidor muda aqui:
//  - gravada (acceptedKeys, ou 'duplicate' = o mesmo write já estava lá): a
//    base passa a ser o que foi enviado; a chave deixa de estar suja se
//    nada mais foi gravado depois;
//  - conflito (montada sobre base velha) ou 'superseded' (outro aparelho
//    gravou rev maior): nada foi escrito — puxa, mescla e reenvia;
//  - recusada com motivo (tamanho, chave inválida): perda de dado, grita.
function tratarRespostaPush(j, payload, reason, bytes, keepalive) {
  var enviadas = Object.keys(payload.keys);
  var gravadas = {};
  (j.acceptedKeys || []).forEach(function (k) {
    gravadas[k] = true;
  });
  var stale = j.staleKeys || [];
  stale.forEach(function (s) {
    if (s.kind === 'duplicate') gravadas[s.key] = true;
  });
  // Servidor anterior a acceptedKeys: aceitou tudo o que não recusou.
  if (!j.acceptedKeys && j.accepted === enviadas.length) {
    enviadas.forEach(function (k) {
      gravadas[k] = true;
    });
  }

  var localRevs = getLocalRevs();
  var deletions = getLocalDeletions();
  var bases = getBaseRevs();
  Object.keys(gravadas).forEach(function (k) {
    var rev = payload.keyRevs[k];
    var v = payload.keys[k];
    if (v === null || v === undefined) {
      if (deletions[k] && deletions[k] <= rev) removeLocalDeletion(k);
    }
    // Resposta atrasada: um pull pode já ter trazido versão mais nova do
    // servidor como base. Não a faz andar para trás.
    if ((Number(bases[k]) || 0) < rev) setBase(k, rev, v === undefined ? null : v);
    if (conflitos[k] && conflitos[k] <= rev) delete conflitos[k];
    if ((Number(localRevs[k]) || 0) <= rev) delete dirtyKeys[k];
  });

  var precisaMesclar = false;
  (j.conflicts || []).forEach(function (c) {
    conflitos[c.key] = Math.max(conflitos[c.key] || 0, Number(c.serverRev) || 0);
    precisaMesclar = true;
  });
  stale.forEach(function (s) {
    if (s.kind !== 'superseded') return;
    conflitos[s.key] = Math.max(conflitos[s.key] || 0, Number(s.serverRev) || 0);
    precisaMesclar = true;
  });

  var rej = j.rejected || [];
  if (rej.length) {
    // O servidor recusou chaves nomeando o motivo. Isso é perda de dado, não
    // um detalhe de log — precisa gritar.
    var detalhe = rej
      .map(function (item) {
        return (
          item.key +
          ' (' +
          item.reason +
          (item.bytes ? ', ' + Math.round(item.bytes / 1024) + 'KB' : '') +
          ')'
        );
      })
      .join(', ');
    console.error(
      '[AppliqueiCloudSync] SERVIDOR RECUSOU',
      rej.length,
      'de',
      enviadas.length,
      'keys —',
      detalhe
    );
    reportSyncFailure('Servidor recusou: ' + detalhe);
  } else if (precisaMesclar) {
    console.log(
      '[AppliqueiCloudSync] outro aparelho gravou antes — mesclando',
      Object.keys(conflitos).join(', ')
    );
  } else if (Object.keys(gravadas).length === 0 && enviadas.length > 0) {
    // Nada gravado, sem recusa e sem conflito: não tem explicação conhecida —
    // não atribua a causa aqui (um palpite errado neste ponto mascarou o teto
    // de tamanho do servidor por quatro tentativas de correção).
    console.error(
      '[AppliqueiCloudSync] push aceitou 0 de',
      enviadas.length,
      'keys sem motivo. reason:',
      reason || ''
    );
    reportSyncFailure('Nenhuma alteração foi aceita pelo servidor.');
  } else {
    clearSyncFailure();
    console.log(
      '[AppliqueiCloudSync] push ok',
      reason || '',
      Object.keys(gravadas).length,
      'de',
      enviadas.length,
      '(' + bytes + 'B, keepalive=' + keepalive + ')'
    );
  }

  if (precisaMesclar) pedirPull();
}

// Caminho rápido para iOS: dispara um POST que sobrevive ao kill do tab.
//
// CRÍTICO: deliberadamente NÃO gateamos em initialPullDone. Esta era a causa
// raiz do "lancei no celular e não gravou": no mobile o tab congela/morre
// durante o pull inicial (.get source:'server' pode demorar/pendurar), e o
// beacon — o ÚNICO caminho desenhado para sobreviver ao freeze — nunca
// disparava nessa janela porque esperava o pull terminar. Como o endpoint
// /api/sync/push faz LWW por-rev no servidor (só sobrescreve uma key se o rev
// recebido for estritamente maior), enviar antes do pull é seguro: nunca
// clobbera um write mais novo de outro device.
function beaconFlushNow(reason, viaUnload) {
  var fb = window.AppliqueiFirebase;
  if (!fb || !fb.auth || !fb.auth.currentUser) return;

  var payload = buildBeaconPayload();
  if (!payload) return;

  if (cachedIdToken) {
    postBeacon(cachedIdToken, payload, reason, viaUnload);
    return;
  }

  // Token ainda não cacheado (ex.: write logo após o login, antes de
  // onIdTokenChanged disparar). Antes, isto fazia o beacon desistir em silêncio
  // e delegar ao SDK — que também estava gateado. Agora obtemos o token do SDK
  // (normalmente em memória, resolve no mesmo tick) e enviamos via fetch+
  // keepalive, que sobrevive ao unload. Reconstruímos o payload porque
  // dirtyKeys pode ter mudado no intervalo.
  try {
    fb.auth.currentUser
      .getIdToken()
      .then(function (t) {
        cachedIdToken = t;
        var fresh = buildBeaconPayload();
        if (fresh) postBeacon(t, fresh, reason, viaUnload);
      })
      .catch(function () {
        refreshIdTokenCache(fb);
      });
  } catch (_) {
    refreshIdTokenCache(fb);
  }
}

function scheduleBeacon(reason) {
  if (beaconTimer) clearTimeout(beaconTimer);
  beaconTimer = setTimeout(function () {
    beaconTimer = null;
    // Eager = página ativa → sem keepalive (fetch normal, sem limite de 64KB).
    beaconFlushNow(reason || 'debounced', false);
  }, BEACON_DEBOUNCE_MS);
}

function schedulePush() {
  if (!window.AppliqueiFirebase || !AppliqueiFirebase.ready || !AppliqueiFirebase.auth.currentUser)
    return;
  pendingLocalWrite = true;
  if (timer) clearTimeout(timer);
  timer = setTimeout(flushPush, DEBOUNCE_MS);
}

// Aplica snapshot do Firestore no localStorage usando LWW por-chave.
// Diferenças do schema v1 (sem keyRevs):
//   - rev por chave em vez de global → preserva writes locais durante boot.
//   - tombstones (k em keyRevs sem entry em keys) propagam deleções.
function applyRemoteSnapshot(snap, opts) {
  if (!snap || !snap.exists) return 0;
  var data = snap.data() || {};
  var remoteKeys = data.keys || {};
  var remoteRevs = data.keyRevs || {};
  var fallbackRev = tsMillis(data.updatedAt) || 0;
  var localRevs = getLocalRevs();
  var localDeletions = getLocalDeletions();
  var changed = 0;
  var revsTouched = false;

  var allRemoteKeys = {};
  Object.keys(remoteKeys).forEach(function (k) {
    allRemoteKeys[k] = true;
  });
  Object.keys(remoteRevs).forEach(function (k) {
    allRemoteKeys[k] = true;
  });

  var mesclou = false;
  applyingPull = true;
  try {
    Object.keys(allRemoteKeys).forEach(function (k) {
      if (!shouldSyncKey(k)) return;
      var rRev = remoteRevs[k] || fallbackRev;
      var base = getBase(k);
      var baseRev = base ? base.rev : 0;
      // Esta versão do servidor (ou uma mais nova) já está incorporada aqui.
      // Antes a comparação era com o rev LOCAL ("empate vai para o local"):
      // qualquer gravação local, mesmo feita sobre a cópia de ontem, carimbava
      // um rev novo e passava a ignorar a versão do servidor — que era então
      // sobrescrita no push seguinte. É o defeito de 21/12/2026.
      if (rRev <= baseRev) return;

      var lRev = localRevs[k] || 0;
      var isTombstone = !(k in remoteKeys) || remoteKeys[k] === undefined || remoteKeys[k] === null;
      var remoto = isTombstone ? null : String(remoteKeys[k]);
      var cur = null;
      try {
        cur = localStorage.getItem(k);
      } catch (_) {}
      // Mudou aqui desde a base? (gravação ou exclusão local ainda não enviada)
      var mudouAqui = lRev > baseRev || (localDeletions[k] || 0) > baseRev;

      try {
        if (!mudouAqui) {
          // Nada pendente aqui: a versão do servidor entra como está.
          if (isTombstone) {
            if (cur !== null) {
              localStorage.removeItem(k);
              changed++;
            }
          } else if (!storageValuesEqual(cur, remoto)) {
            localStorage.setItem(k, remoto);
            changed++;
          }
          localRevs[k] = rRev;
          revsTouched = true;
          setBase(k, rRev, remoto);
          if (localDeletions[k] && localDeletions[k] < rRev) removeLocalDeletion(k);
          return;
        }

        // Os dois lados mudaram desde a base.
        var mesclado =
          !isTombstone && cur !== null ? mesclarValores(base && base.val, cur, remoto) : null;
        if (mesclado === null) {
          // Exclusão da chave inteira, ou valor solto (número, texto): vale o
          // mais recente, como sempre foi.
          var localVence = lRev >= rRev || (localDeletions[k] || 0) >= rRev;
          if (!localVence) {
            if (isTombstone) {
              if (cur !== null) {
                localStorage.removeItem(k);
                changed++;
              }
            } else if (!storageValuesEqual(cur, remoto)) {
              localStorage.setItem(k, remoto);
              changed++;
            }
            localRevs[k] = rRev;
            revsTouched = true;
            if (localDeletions[k]) removeLocalDeletion(k);
            setBase(k, rRev, remoto);
            return;
          }
          // O local fica e é reenviado sobre a base nova.
          setBase(k, rRev, remoto);
          if (cur !== null) {
            if (lRev <= rRev) {
              localRevs[k] = Math.max(nextRev(k), rRev + 1);
              revsTouched = true;
            }
            dirtyKeys[k] = true;
            mesclou = true;
          }
          return;
        }

        // Lista/objeto: mescla item a item, campo a campo.
        setBase(k, rRev, remoto);
        if (storageValuesEqual(mesclado, remoto)) {
          // O que havia aqui já está todo lá: nada a reenviar.
          if (!storageValuesEqual(cur, remoto)) {
            localStorage.setItem(k, remoto);
            changed++;
          }
          localRevs[k] = rRev;
          revsTouched = true;
          delete dirtyKeys[k];
          return;
        }
        if (!storageValuesEqual(cur, mesclado)) {
          localStorage.setItem(k, mesclado);
          changed++;
        }
        localRevs[k] = Math.max(nextRev(k), rRev + 1);
        revsTouched = true;
        dirtyKeys[k] = true;
        mesclou = true;
        console.log('[AppliqueiCloudSync] mesclado com o outro aparelho:', k);
      } catch (e) {
        console.warn('[AppliqueiCloudSync] apply key', k, e);
      }
    });
  } finally {
    applyingPull = false;
  }

  // Seed dirty para chaves só-locais (presentes no localStorage mas não
  // no remoto). Cobre a migração v1→v2: usuários existentes têm
  // localStorage populado mas KEY_REVS_LS vazio.
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var lk = localStorage.key(i);
      if (!shouldSyncKey(lk)) continue;
      if (lk in allRemoteKeys) continue;
      if (!(lk in localRevs)) {
        localRevs[lk] = Date.now();
        revsTouched = true;
      }
      dirtyKeys[lk] = true;
    }
  } catch (_) {}

  if (revsTouched) writeJsonMap(KEY_REVS_LS, localRevs);

  // Reconciliação: keys locais que ficaram mais recentes que o remoto
  // (ex.: escritas durante o pull) entram em dirty para o próximo push.
  var hasLocalNewer = Object.keys(dirtyKeys).length > 0;
  Object.keys(localRevs).forEach(function (k) {
    if (!shouldSyncKey(k)) return;
    var rRev = remoteRevs[k] || fallbackRev;
    if (localRevs[k] > rRev) {
      try {
        if (localStorage.getItem(k) !== null) {
          dirtyKeys[k] = true;
          hasLocalNewer = true;
        }
      } catch (_) {}
    }
  });
  if (hasLocalNewer || Object.keys(getLocalDeletions()).length > 0) {
    schedulePush();
  }
  // A mesclagem precisa chegar ao servidor antes do reload (1,5 s): o envio
  // do debounce (2 s) chegaria tarde. Se não der tempo, o boot seguinte
  // reenvia (o rev local ficou acima da base).
  if (mesclou) scheduleBeacon('mesclagem');

  if (changed > 0) {
    // Daqui ao reload, as listas em memória do app são as antigas: bloqueia
    // gravações nas chaves sincronizadas (ver recarregandoPorPull).
    recarregandoPorPull = true;
    var msg =
      (opts && opts.reloadMessage) || 'Dados atualizados em outro dispositivo. Recarregando…';
    if (typeof window.mostrarToast === 'function') {
      window.mostrarToast(msg, 'sucesso');
    }
    setTimeout(function () {
      try {
        window.location.reload();
      } catch (_) {}
    }, 1500);
    // A trava de gravação só se desfaz com o reload. Se ele não aconteceu
    // (webview que ignora a chamada), tenta de novo em vez de destravar com as
    // listas velhas ainda em memória.
    setTimeout(function () {
      try {
        window.location.reload();
      } catch (_) {}
    }, 10000);
  }
  return changed;
}

function startSnapshotListener(uid) {
  if (!uid) return;
  if (unsubscribeSnapshot && listenerUid === uid) return;
  stopSnapshotListener();
  var fb = window.AppliqueiFirebase;
  if (!fb || !fb.db) return;
  try {
    listenerUid = uid;
    unsubscribeSnapshot = mainRef(uid).onSnapshot(
      function (snap) {
        if (snap && snap.metadata && snap.metadata.fromCache) return;
        if (snap && snap.metadata && snap.metadata.hasPendingWrites) return;
        // Visão fresca do servidor chegou pelo tempo-real: destrava o push via
        // SDK mesmo que o .get inicial tenha estourado/falhado (caiu p/ cache).
        serverViewReady = true;
        applyRemoteSnapshot(snap);
      },
      function (err) {
        console.warn('[AppliqueiCloudSync] snapshot', err);
        if (err && (err.code === 'permission-denied' || err.code === 'unauthenticated')) return;
      }
    );
  } catch (e) {
    console.warn('[AppliqueiCloudSync] startSnapshotListener', e);
    listenerUid = null;
  }
}

function stopSnapshotListener() {
  if (unsubscribeSnapshot) {
    try {
      unsubscribeSnapshot();
    } catch (_) {}
  }
  unsubscribeSnapshot = null;
  listenerUid = null;
}

function reconcileAgainstEmptyRemote() {
  // Doc não existe (usuário novo OU nunca sincronizou neste schema).
  // Tudo o que estiver com localRev > 0 conta como dirty para semear o doc.
  var localRevs = getLocalRevs();
  Object.keys(localRevs).forEach(function (k) {
    if (!shouldSyncKey(k)) return;
    if ((localRevs[k] || 0) > 0) {
      try {
        if (localStorage.getItem(k) !== null) dirtyKeys[k] = true;
      } catch (_) {}
    }
  });
  // Se temos chaves locais mas ainda sem rev (ex.: dados criados antes
  // do upgrade do schema), atribui um rev agora para que o push as suba.
  try {
    var now = Date.now();
    var bumped = false;
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!shouldSyncKey(k)) continue;
      if (!(k in localRevs)) {
        localRevs[k] = now;
        dirtyKeys[k] = true;
        bumped = true;
      }
    }
    if (bumped) writeJsonMap(KEY_REVS_LS, localRevs);
  } catch (_) {}
}

function pullAndApply(uid, done) {
  if (pullInFlight) {
    if (done) done(false);
    return;
  }
  pullInFlight = true;
  var settled = false;
  var timeoutId = null;

  function clearPullTimeout() {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  }

  // Conclui o pull aplicando um snapshot (ou semeando contra remoto vazio).
  // fromServer=true marca serverViewReady → destrava o push via SDK. O caminho
  // de cache (fallback do timeout) passa fromServer=false: destrava a boot mas
  // mantém o SDK push à espera de uma visão real do servidor; entretanto o
  // beacon (rev-safe) já cobre o egress.
  function settle(snap, fromServer) {
    if (settled) return;
    settled = true;
    clearPullTimeout();
    var changed = 0;
    if (!snap || !snap.exists) {
      reconcileAgainstEmptyRemote();
    } else {
      changed = applyRemoteSnapshot(snap, {
        reloadMessage:
          'Dados da nuvem restaurados! Atualizando a página para carregar as informações...',
      });
    }
    initialPullDone = true;
    if (fromServer) serverViewReady = true;
    pullInFlight = false;
    if (Object.keys(dirtyKeys).length > 0 || Object.keys(getLocalDeletions()).length > 0) {
      schedulePush();
    }
    startSnapshotListener(uid);
    if (done) done(changed > 0);
  }

  function fail(err) {
    if (settled) return;
    settled = true;
    clearPullTimeout();
    console.warn('[AppliqueiCloudSync] pull', err);
    initialPullDone = true;
    pullInFlight = false;
    if (err && (err.code === 'permission-denied' || err.code === 'unauthenticated')) {
      if (done) done(false);
      return;
    }
    // Erro transitório de rede: mantém o tempo-real vivo — quando a ligação
    // voltar, o snapshot reconcilia e marca serverViewReady. O beacon rev-safe
    // cobre o egress entretanto.
    startSnapshotListener(uid);
    if (typeof window.mostrarToast === 'function') {
      window.mostrarToast(
        'Não foi possível ler os dados na nuvem. Verifique a sua conexão com a internet.',
        'erro'
      );
    }
    if (done) done(false);
  }

  // Teto defensivo: se o get do servidor não resolver nem rejeitar a tempo
  // (ligação meia-aberta típica de mobile), cai para a cópia em cache
  // (última vista do servidor, persistida em IndexedDB). applyRemoteSnapshot
  // usa LWW por-rev, então isto nunca sobrescreve um write local mais novo.
  timeoutId = setTimeout(function () {
    if (settled) return;
    mainRef(uid)
      .get({ source: 'cache' })
      .then(function (snap) {
        settle(snap, false);
      })
      .catch(function () {
        // Sem cache utilizável: trata como remoto vazio para destravar a boot.
        settle(null, false);
      });
  }, PULL_SERVER_TIMEOUT_MS);

  mainRef(uid)
    .get({ source: 'server' })
    .then(function (snap) {
      settle(snap, true);
    })
    .catch(function (err) {
      fail(err);
    });
}

function onUser(user) {
  if (!user) {
    var prevUid = lastSeenUid();
    if (timer) clearTimeout(timer);
    timer = null;
    stopSnapshotListener();
    clearUserScopedKeys();
    initialPullDone = false;
    serverViewReady = false;
    dirtyKeys = {};
    try {
      localStorage.removeItem(LAST_UID_KEY);
    } catch (_) {}
    if (prevUid) {
      setTimeout(function () {
        try {
          location.reload();
        } catch (_) {}
      }, 300);
    }
    return;
  }
  var last = lastSeenUid();
  if (last && last !== user.uid) {
    stopSnapshotListener();
    clearUserScopedKeys();
    initialPullDone = false;
    serverViewReady = false;
    dirtyKeys = {};
    try {
      localStorage.setItem(LAST_UID_KEY, user.uid);
    } catch (_) {}
    try {
      if (typeof window.mostrarToast === 'function') {
        window.mostrarToast('Trocando de conta — recarregando…', 'sucesso');
      }
    } catch (_) {}
    setTimeout(function () {
      try {
        location.reload();
      } catch (_) {}
    }, 400);
    return;
  }
  try {
    localStorage.setItem(LAST_UID_KEY, user.uid);
  } catch (_) {}
  pullAndApply(user.uid, function () {});
}

function lastSeenUid() {
  try {
    return localStorage.getItem(LAST_UID_KEY) || '';
  } catch (_) {
    return '';
  }
}

function clearUserScopedKeys() {
  try {
    var toRemove = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && shouldSyncKey(k)) toRemove.push(k);
    }
    toRemove.forEach(function (k) {
      try {
        localStorage.removeItem(k);
      } catch (_) {}
    });
    // Limpa metadata de sync também — outro user vai recriar via pull.
    localStorage.removeItem('appliquei_cloud_applied_rev'); // legado v1
    localStorage.removeItem(KEY_REVS_LS);
    localStorage.removeItem(DELETIONS_LS);
    // Base da mesclagem: é do usuário anterior.
    var baseKeys = [];
    for (var j = 0; j < localStorage.length; j++) {
      var bk = localStorage.key(j);
      if (bk && bk.indexOf(BASE_VAL_PREFIX) === 0) baseKeys.push(bk);
    }
    baseKeys.forEach(function (bk) {
      localStorage.removeItem(bk);
    });
    localStorage.removeItem(BASE_REVS_LS);
    conflitos = {};
  } catch (_) {}
}

function attach() {
  // Modo demonstração: nunca ligar o sync (ver appliquei-demo.js).
  if (window.__APPLIQUEI_DEMO__) return;
  var fb = window.AppliqueiFirebase;
  if (!fb || !fb.ready || !fb.auth) return;
  if (authHooked) return;
  authHooked = true;
  try {
    semearBaseInicial();
  } catch (_) {}
  fb.auth.onAuthStateChanged(onUser);
  startIdTokenCache(fb);
}

var attachAttempts = 0;
function attachWhenReady() {
  attachAttempts++;
  if (attachAttempts > 60) return;
  if (window.AppliqueiFirebase && AppliqueiFirebase.ready && AppliqueiFirebase.auth) {
    attach();
    return;
  }
  setTimeout(attachWhenReady, 250);
}
attachWhenReady();

// ===================================================================
// MOBILE FIX: visibilitychange + pagehide
// No mobile, o browser congela/mata o tab antes do debounce de 2s.
//   hidden  → flush imediato (dados vão pro Firestore antes do freeze)
//   visible → pull forçado  (busca dados frescos que outro device enviou)
// ===================================================================
function onVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    // Dispara agora o request HTTP que sobrevive ao kill do tab. Ele leva
    // tudo o que está sujo, então o envio do debounce fica sem objeto.
    if (beaconTimer) {
      clearTimeout(beaconTimer);
      beaconTimer = null;
    }
    cancelarDebounce();
    // O que este aparelho viu do servidor envelhece a partir de agora: na
    // volta, só o re-pull (ou o tempo-real) torna a visão fresca de novo. Quem
    // grava sozinho a partir dela (caixa do Telegram) espera por isso.
    serverViewReady = false;
    // Unload → keepalive (sobrevive ao kill do tab; limitado a ~64KB).
    beaconFlushNow('visibility-hidden', true);
  } else if (document.visibilityState === 'visible') {
    var u =
      window.AppliqueiFirebase && AppliqueiFirebase.auth && AppliqueiFirebase.auth.currentUser;
    if (u && initialPullDone) {
      pullAndApply(u.uid, function () {});
      startSnapshotListener(u.uid);
    }
  }
}

function onPageHide() {
  if (beaconTimer) {
    clearTimeout(beaconTimer);
    beaconTimer = null;
  }
  cancelarDebounce();
  beaconFlushNow('pagehide', true);
}

try {
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onPageHide);
} catch (_) {}

window.AppliqueiCloudSync = {
  onLocalWrite: function (key) {
    if (applyingPull) return;
    if (!shouldSyncKey(key)) return;
    setLocalRev(key, nextRev(key));
    dirtyKeys[key] = true;
    removeLocalDeletion(key);
    schedulePush();
    // Beacon eager: garante entrega antes de o iOS suspender o processo.
    // Esperar pelo visibilitychange é arriscado porque iOS dispara esse
    // evento depois do freeze em alguns cenários (lock screen rápido).
    scheduleBeacon('write:' + key);
  },
  onLocalDelete: function (key) {
    if (applyingPull) return;
    if (!shouldSyncKey(key)) return;
    var rev = nextRev(key);
    setLocalRev(key, rev);
    setLocalDeletion(key, rev);
    delete dirtyKeys[key];
    schedulePush();
    scheduleBeacon('delete:' + key);
  },
  flushNow: flushPush,
  forceFlush: forceFlushNow,
  beaconNow: function () {
    beaconFlushNow('manual', false);
  },
  pullNow: function (cb) {
    var u =
      window.AppliqueiFirebase && AppliqueiFirebase.auth && AppliqueiFirebase.auth.currentUser;
    if (u) pullAndApply(u.uid, cb || function () {});
  },
  // O primeiro pull já respondeu (com dados, vazio, cache ou erro)?
  //
  // Quem decide alguma coisa a partir de "o localStorage está vazio" precisa
  // saber disto: entre o boot e a resposta do Firestore, o aparelho novo de um
  // usuário ANTIGO é indistinguível de um usuário novo — e o pull termina com
  // um reload, então quem se apressar mostra algo que some sozinho a seguir.
  // É o que o guia de primeiros passos espera antes de aparecer.
  pullInicialConcluido: function () {
    return initialPullDone === true;
  },
  // Já tivemos uma visão do SERVIDOR (não do cache), não há pull em curso e a
  // página não está prestes a recarregar? Quem vai gravar a partir do que tem
  // em memória sem a pessoa pedir — a caixa do Telegram — espera por isto:
  // aplicar sobre a cópia de ontem é o que apagava lançamentos.
  visaoDoServidorFresca: function () {
    return serverViewReady === true && !pullInFlight && !recarregandoPorPull;
  },
  // O interceptador de setItem (appliquei-utils.js) pergunta antes de gravar.
  // Verdadeiro na janela entre aplicar a versão da nuvem e o reload: as listas
  // em memória do app ainda são as antigas e gravariam por cima.
  escritaBloqueada: function (key) {
    return recarregandoPorPull === true && !applyingPull && shouldSyncKey(key);
  },
  // Para os testes de mesclagem.
  _mesclarValores: mesclarValores,
  // Limpa todas as chaves sincronizáveis do localStorage. Chamado pelo
  // gate de billing quando o backend reporta access.status === 'blocked'
  // para que remover o modal via DevTools não dê acesso ao cache local.
  // Idempotente; deixa intactas chaves não-sincronizáveis (preferências
  // de UI puramente locais).
  purgeLocalCache: function () {
    stopSnapshotListener();
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (beaconTimer) {
      clearTimeout(beaconTimer);
      beaconTimer = null;
    }
    dirtyKeys = {};
    initialPullDone = false;
    serverViewReady = false;
    clearUserScopedKeys();
  },
};
