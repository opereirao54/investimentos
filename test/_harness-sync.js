'use strict';

// Dois (ou mais) aparelhos sincronizando contra o servidor DE VERDADE.
//
// Cada aparelho carrega o módulo real web/appliquei-cloud-sync.js numa sandbox
// vm com o seu próprio localStorage. O "servidor" é o handler real de
// api/sync/push.js rodando sobre o Firestore em memória de
// scripts/lib/mock-billing.js — o mesmo que os testes de cobrança usam. A
// leitura (get/onSnapshot) devolve o documento users/{uid}/data/main desse
// mesmo armazenamento.
//
// Por que existe: "sumiram lançamentos que eu tinha feito" (21/12/2026) não
// aparece em teste de um aparelho só. O defeito mora na CONVERSA entre dois:
// um com cópia velha grava antes de puxar e a cópia dele substitui a nuvem.
// Só com os dois lados reais, e com o servidor que decide quem vence, dá para
// provar que isso acontece — e que deixou de acontecer.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const M = require(path.join(ROOT, 'scripts/lib/mock-billing'));
M.setup();
const push = require(path.join(ROOT, 'api/sync/push'));

const SOURCE = fs.readFileSync(path.join(ROOT, 'web/appliquei-cloud-sync.js'), 'utf8');
const UID = 'u_aparelhos';
const TOKEN = 'fake:' + UID + ':aparelhos@test.com';
const MAIN = 'users/' + UID + '/data/main';

function resetServidor(keys, keyRevs) {
  M.store.docs.clear();
  M.store.docs.set('users/' + UID + '/billing/account', {
    subscriptionStatus: 'ACTIVE',
    lastPaymentStatus: 'CONFIRMED',
    lastPaidAt: Date.now(),
  });
  if (keys) {
    M.store.docs.set(MAIN, { schemaVersion: 2, keys: { ...keys }, keyRevs: { ...keyRevs } });
  }
}

function docServidor() {
  return M.store.docs.get(MAIN) || null;
}

function makeStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
    key: (i) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
}

function snapshotDoServidor() {
  const data = docServidor();
  return {
    exists: !!data,
    data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined),
    metadata: { fromCache: false, hasPendingWrites: false },
  };
}

async function esperar(n) {
  for (let i = 0; i < (n || 30); i++) {
    await new Promise((r) => setImmediate(r));
  }
}

/**
 * Um aparelho. `opts.seed` é o localStorage dele ao abrir o app;
 * `opts.segurarPull` deixa o get do servidor pendente (rede lenta do celular)
 * até o teste chamar `soltarPull()`.
 */
function aparelho(nome, opts) {
  opts = opts || {};
  const listeners = [];
  const docListeners = {};
  const winListeners = {};
  const envios = [];
  const toasts = [];
  let recarregou = 0;
  let soltar = null;

  const dataDoc = {
    get: (o) => {
      if (o && o.source === 'cache') return Promise.resolve({ exists: false });
      if (opts.segurarPull) {
        opts.segurarPull = false;
        return new Promise((res) => {
          soltar = () => res(snapshotDoServidor());
        });
      }
      return Promise.resolve(snapshotDoServidor());
    },
    // O push via SDK grava direto no documento, sem passar pelo servidor.
    set: (payload, o) => {
      const atual = docServidor() || {};
      const prox = JSON.parse(JSON.stringify(atual));
      prox.keys = prox.keys || {};
      prox.keyRevs = prox.keyRevs || {};
      Object.keys(payload.keys || {}).forEach((k) => {
        if (payload.keys[k] === '__DEL__') delete prox.keys[k];
        else prox.keys[k] = payload.keys[k];
      });
      Object.assign(prox.keyRevs, payload.keyRevs || {});
      prox.schemaVersion = 2;
      if (!(o && o.merge)) throw new Error('push via SDK sem merge');
      M.store.docs.set(MAIN, prox);
      return Promise.resolve();
    },
    onSnapshot: (cb) => {
      listeners.push(cb);
      return function unsub() {
        const i = listeners.indexOf(cb);
        if (i > -1) listeners.splice(i, 1);
      };
    },
  };
  const db = {
    collection: () => ({ doc: () => ({ collection: () => ({ doc: () => dataDoc }) }) }),
  };
  const user = { uid: UID, getIdToken: () => Promise.resolve(TOKEN) };
  let authCb = null;
  const auth = {
    currentUser: user,
    onAuthStateChanged: (cb) => {
      authCb = cb;
    },
    onIdTokenChanged: () => {},
  };

  // Relógio do aparelho. `opts.agora` fixa o milissegundo — para provar o
  // empate de rev entre dois aparelhos que gravam no mesmo instante.
  class Relogio extends Date {
    static now() {
      return opts.agora ? opts.agora() : Date.now();
    }
  }

  const win = {
    AppliqueiFirebase: { ready: true, app: {}, auth, db },
    firebase: {
      firestore: { FieldValue: { delete: () => '__DEL__', serverTimestamp: () => '__TS__' } },
    },
    localStorage: makeStorage(opts.seed),
    navigator: { sendBeacon: () => false },
    fetch: (url, init) => {
      const body = JSON.parse(init.body);
      envios.push({ url, body });
      // Conexão meia-aberta: o request sai e nunca volta.
      if (opts.pendurarFetch > 0) {
        opts.pendurarFetch--;
        return new Promise(() => {});
      }
      return M.call(push, { method: 'POST', body }).then((r) => ({
        ok: r.status >= 200 && r.status < 300,
        status: r.status,
        json: async () => r.body,
        text: async () => JSON.stringify(r.body),
      }));
    },
    location: {
      reload: () => {
        recarregou++;
      },
    },
    document: {
      visibilityState: 'visible',
      addEventListener: (ev, cb) => {
        docListeners[ev] = cb;
      },
      removeEventListener: () => {},
      getElementById: () => null,
    },
    addEventListener: (ev, cb) => {
      winListeners[ev] = cb;
    },
    removeEventListener: () => {},
    mostrarToast: (msg) => toasts.push(msg),
    setTimeout: (fn, ms) => {
      const t = setTimeout(fn, ms);
      if (t && t.unref) t.unref();
      return t;
    },
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Date: Relogio,
    Math,
    Promise,
    Set,
    Map,
    Blob: class Blob {},
  };
  win.window = win;
  win.globalThis = win;
  win.self = win;

  const ctx = vm.createContext(win);
  vm.runInContext(SOURCE, ctx, { filename: nome + ':appliquei-cloud-sync.js' });
  const api = win.AppliqueiCloudSync;

  return {
    nome,
    win,
    api,
    envios,
    toasts,
    get recarregou() {
      return recarregou;
    },
    ls: (k) => win.localStorage.getItem(k),
    lista: (k) => JSON.parse(win.localStorage.getItem(k) || '[]'),
    /** Login: dispara o pull inicial. */
    async entrar() {
      if (authCb) authCb(user);
      await esperar();
    },
    soltarPull: async () => {
      if (soltar) soltar();
      soltar = null;
      await esperar();
    },
    /** O app grava uma chave (o interceptador de setItem avisa o sync). */
    gravar(k, v) {
      const s = typeof v === 'string' ? v : JSON.stringify(v);
      win.localStorage.setItem(k, s);
      api.onLocalWrite(k);
    },
    /** Força a saída do que está sujo pelo endpoint (o beacon) e espera a resposta. */
    async enviar() {
      api.beaconNow();
      await esperar();
    },
    /** O tempo-real entrega o documento atual do servidor a este aparelho. */
    async receberTempoReal() {
      listeners.slice().forEach((cb) => cb(snapshotDoServidor()));
      await esperar();
    },
    /** Vai para o segundo plano (bloqueou a tela, trocou de app). */
    async esconder() {
      win.document.visibilityState = 'hidden';
      if (docListeners.visibilitychange) docListeners.visibilitychange();
      await esperar();
    },
    /** Na volta, o re-pull fica pendurado até soltarPull(). */
    segurarProximoPull() {
      opts.segurarPull = true;
    },
    /** Volta do segundo plano. */
    async voltar() {
      win.document.visibilityState = 'visible';
      if (docListeners.visibilitychange) docListeners.visibilitychange();
      await esperar();
    },
  };
}

/** localStorage de um aparelho que já sincronizou: o conteúdo e o rev que viu do servidor. */
function semeado(keys, keyRevs) {
  return Object.assign({}, keys, {
    appliquei_cloud_key_revs: JSON.stringify(keyRevs),
    appliquei_cloud_last_uid: UID,
  });
}

module.exports = { aparelho, resetServidor, docServidor, semeado, esperar, UID, MAIN };
