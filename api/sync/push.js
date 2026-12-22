// Endpoint de ingestão para writes que precisam sobreviver ao freeze
// do tab no mobile. Chamado via navigator.sendBeacon a partir de
// visibilitychange→hidden / pagehide. O Firestore SDK do cliente
// resolve set() rapidamente contra a IndexedDB local, mas a transmissão
// real para o servidor pode não acontecer antes do iOS suspender o
// processo — daí a necessidade deste caminho independente.
//
// Como sendBeacon não permite headers customizados, o ID token vai no
// corpo. Verifica-se via Admin SDK (mesma assinatura do requireUser,
// só que pegando do body em vez do header).
//
// Schema v2 LWW por-chave: aceita um payload {keys, keyRevs} e faz
// merge transacional — só sobrescreve uma key se o rev recebido for
// estritamente maior que o atual no servidor.
//
// CONFLITO (21/12/2026 — "sumiram lançamentos que eu tinha feito"): rev maior
// não prova que o aparelho viu a versão atual. Todas as transações moram numa
// chave só; o celular que volta do segundo plano com a cópia de ontem e paga
// uma conta manda um rev NOVO com o array VELHO — e o que o PC lançou no
// meio-tempo some. Por isso o cliente manda também `baseRevs`: o rev do
// servidor sobre o qual montou a cópia. Se o servidor já passou dessa base, a
// gravação é recusada como `conflicts` (nada é escrito) e o aparelho mescla
// item a item com a versão atual antes de reenviar (web/appliquei-cloud-sync.js).
// Sem `baseRevs` (app antigo em cache), vale a regra antiga.

const { db, auth: adminAuth, fieldValue } = require('../_lib/firebase-admin');
const { handler } = require('../_lib/handler');
const { syncPushBody } = require('../_lib/schemas');
const { computeAccess } = require('../_lib/access');

const MAX_KEYS_PER_PUSH = 200;

// Teto por chave. O documento do Firestore tem limite RÍGIDO de 1 MiB, então
// nenhuma chave sozinha pode chegar perto disso.
//
// Este teto era 200KB e foi a causa raiz confirmada de "grava no PC mas não no
// celular" (ver DIAGNOSTICO-SYNC.md). futurorico_transacoes guarda TODAS as
// transações num único JSON e chega a 354KB numa carteira de uso normal. O
// `return` que aplicava o teto ficava dentro do forEach: a chave era descartada
// em SILÊNCIO, não entrava em `accepted`, não gerava erro, e o endpoint
// respondia HTTP 200. O cliente exibia "Salvo às HH:MM" para um write que nunca
// existiu. No PC o push via SDK (sem este teto) tinha tempo de completar; no
// celular o tab congela antes e só resta o beacon — que morria aqui.
//
// Duas mudanças: o teto passou a ser compatível com o limite real do Firestore,
// e NENHUMA rejeição é mais silenciosa (ver `rejected[]` abaixo).
const MAX_VALUE_BYTES = 800 * 1024;

// Teto do documento inteiro, com folga sobre o 1 MiB do Firestore — que conta
// nomes de campo e overhead de serialização, não só os valores. Sem esta
// checagem, estourar o limite viraria uma exceção opaca na transação.
const MAX_DOC_BYTES = 900 * 1024;

function byteLen(s) {
  return Buffer.byteLength(String(s == null ? '' : s), 'utf8');
}

function isSyncKey(k) {
  if (!k || typeof k !== 'string') return false;
  if (k === 'appliquei_auth_guest') return false;
  if (k.indexOf('appliquei_cloud_') === 0) return false;
  return k.indexOf('futurorico_') === 0 || k.indexOf('appliquei_') === 0;
}

module.exports = handler({
  method: 'POST',
  // Token vem no body (sendBeacon não permite headers); verificação manual
  // após Zod confirmar estrutura.
  auth: 'none',
  bodySchema: syncPushBody,
  handle: async ({ res, body }) => {
    const { idToken, keys, keyRevs } = body;
    const baseRevs = body.baseRevs || null;

    let decoded;
    try {
      decoded = await adminAuth().verifyIdToken(idToken);
    } catch (_e) {
      return res.status(401).json({ error: 'invalid_token' });
    }
    if (!decoded || !decoded.uid) return res.status(401).json({ error: 'invalid_token' });
    if (decoded.email_verified !== true) {
      return res.status(403).json({ error: 'email_not_verified' });
    }

    const D = db();
    const userRef = D.collection('users').doc(decoded.uid);
    const billingRef = userRef.collection('billing').doc('account');
    const billingSnap = await billingRef.get();
    const access = computeAccess(billingSnap.exists ? billingSnap.data() : null);
    if (access.status === 'blocked') {
      return res.status(403).json({ error: 'access_blocked', reason: access.reason });
    }

    const dataRef = userRef.collection('data').doc('main');
    const FV = fieldValue();

    const result = await D.runTransaction(async (tx) => {
      const snap = await tx.get(dataRef);
      const exists = snap.exists;
      const cur = exists ? snap.data() || {} : {};
      const curRevs = cur.keyRevs || {};
      const curKeys = cur.keys || {};

      // Constrói update incremental respeitando LWW por-rev.
      const updateFields = {};
      const initKeys = {};
      const initRevs = {};
      // Toda chave recusada entra aqui com o motivo. É o que impede este
      // endpoint de voltar a mentir sucesso: o cliente lê `rejected` e mostra
      // erro em vez de "Salvo".
      const rejected = [];
      // Chaves descartadas pelo LWW, COM os dois revs que motivaram a decisão.
      // Só a contagem não bastava: "stale: 1" diz que a escrita foi jogada
      // fora e esconde o porquê, que é exatamente o vício que fez este bug
      // durar. Com sentRev e serverRev dá para ver na hora se o problema é
      // relógio atrasado, pull que não chegou, ou rev preso.
      const staleKeys = [];
      // Gravações montadas sobre uma versão que o servidor já passou (ver o
      // cabeçalho). Vão com os dois revs: o aparelho precisa do serverRev para
      // saber quando a mesclagem alcançou o servidor.
      const conflicts = [];
      // Quais chaves ESTE envio gravou — o cliente atualiza a base de cada uma.
      const acceptedKeys = [];
      let accepted = 0;
      let count = 0;

      // Base do documento projetado: as chaves que este push NÃO toca. As que
      // ele toca entram abaixo, já com o tamanho novo.
      const incoming = Object.keys(keys);
      const touched = new Set(incoming);
      let projected = 0;
      Object.keys(curKeys).forEach((k) => {
        if (touched.has(k)) return;
        projected += byteLen(k) + byteLen(curKeys[k]);
      });

      incoming.forEach((k) => {
        if (count >= MAX_KEYS_PER_PUSH) {
          rejected.push({ key: k, reason: 'too_many_keys', limit: MAX_KEYS_PER_PUSH });
          return;
        }
        count++;
        if (!isSyncKey(k)) {
          rejected.push({ key: k, reason: 'not_syncable' });
          return;
        }
        const rev = Number(keyRevs[k] || 0);
        if (!rev || !isFinite(rev)) {
          rejected.push({ key: k, reason: 'bad_rev' });
          return;
        }
        const curRev = Number(curRevs[k] || 0);
        // Rev não-maior é o LWW funcionando, não falha — mas há DOIS casos por
        // baixo, com significados opostos, e tratá-los como um só produz alarme
        // falso:
        //
        //   curRev === rev  → 'duplicate': este mesmo write JÁ está gravado.
        //     onLocalWrite dispara dois caminhos com o mesmo rev (SDK em 2s e
        //     beacon em 300ms); quem chega depois cai aqui. É o desenho
        //     funcionando — o dado está salvo. Reportar isso como perda faria
        //     o app acusar erro justamente quando deu certo.
        //
        //   curRev  >  rev  → 'superseded': outro device gravou algo mais novo.
        //     Aí o write DESTE aparelho foi realmente descartado, e quem salvou
        //     precisa saber.
        //
        // 'duplicate' exige o MESMO conteúdo, não só o mesmo rev: o rev é o
        // relógio do aparelho em milissegundos, e dois aparelhos gravando no
        // mesmo milissegundo empatam. Com rev igual e conteúdo diferente, era
        // a gravação do outro aparelho que estava lá — e o cliente, lendo
        // 'duplicate', dava a sua por salva (pego pelo teste de conflito).
        const mesmoConteudo =
          curRev === rev && (keys[k] == null ? !(k in curKeys) : curKeys[k] === keys[k]);
        if (mesmoConteudo) {
          staleKeys.push({ key: k, sentRev: rev, serverRev: curRev, kind: 'duplicate' });
          return;
        }
        const temBase = !!baseRevs && Object.prototype.hasOwnProperty.call(baseRevs, k);
        if (temBase && curRev > Number(baseRevs[k])) {
          conflicts.push({ key: k, baseRev: Number(baseRevs[k]), serverRev: curRev, sentRev: rev });
          return;
        }
        if (curRev >= rev) {
          staleKeys.push({ key: k, sentRev: rev, serverRev: curRev, kind: 'superseded' });
          return;
        }

        const v = keys[k];
        const isDelete = v === null || v === undefined;
        if (!isDelete && typeof v !== 'string') {
          rejected.push({ key: k, reason: 'bad_value' });
          return;
        }

        const bytes = isDelete ? 0 : byteLen(v);
        if (bytes > MAX_VALUE_BYTES) {
          rejected.push({ key: k, reason: 'too_large', bytes, limit: MAX_VALUE_BYTES });
          return;
        }
        if (projected + byteLen(k) + bytes > MAX_DOC_BYTES) {
          rejected.push({
            key: k,
            reason: 'doc_full',
            bytes,
            docBytes: projected,
            limit: MAX_DOC_BYTES,
          });
          return;
        }
        projected += byteLen(k) + bytes;

        if (exists) {
          updateFields['keys.' + k] = isDelete ? FV.delete() : v;
          updateFields['keyRevs.' + k] = rev;
        } else {
          if (!isDelete) initKeys[k] = v;
          initRevs[k] = rev;
        }
        accepted++;
        acceptedKeys.push(k);
      });

      if (accepted === 0)
        return {
          accepted: 0,
          acceptedKeys,
          rejected,
          stale: staleKeys.length,
          staleKeys,
          conflicts,
          docBytes: projected,
        };

      if (exists) {
        updateFields.schemaVersion = 2;
        updateFields.updatedAt = FV.serverTimestamp();
        tx.update(dataRef, updateFields);
      } else {
        tx.set(dataRef, {
          schemaVersion: 2,
          keys: initKeys,
          keyRevs: initRevs,
          updatedAt: FV.serverTimestamp(),
        });
      }
      return {
        accepted,
        acceptedKeys,
        rejected,
        stale: staleKeys.length,
        staleKeys,
        conflicts,
        docBytes: projected,
      };
    });

    return res.status(200).json({
      ok: true,
      accepted: result.accepted,
      acceptedKeys: result.acceptedKeys,
      conflicts: result.conflicts,
      stale: result.stale,
      staleKeys: result.staleKeys,
      docBytes: result.docBytes,
      rejected: result.rejected,
    });
  },
});
