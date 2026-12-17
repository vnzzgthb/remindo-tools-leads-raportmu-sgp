const { join, resolve } = require('path');
const { rmSync, existsSync, readdirSync, readFileSync, mkdirSync } = require('fs');
const pino = require('pino');

const AUTH_BASE_DIR = process.env.AUTH_DIR ? resolve(process.env.AUTH_DIR) : join(__dirname, 'auth_info_baileys');
const IDLE_TTL_MS = Math.max(5, parseInt(process.env.WA_IDLE_MINUTES || '30', 10) || 30) * 60 * 1000;
const logger = pino({ level: 'warn' });

// Per-user isolated WhatsApp sessions: sessionKey -> state
const sessions = new Map();

function safeKey(sessionKey) {
  const clean = String(sessionKey || 'admin').replace(/[^a-zA-Z0-9_-]/g, '_');
  return clean || 'admin';
}

function getSessionDir(sessionKey) {
  return join(AUTH_BASE_DIR, safeKey(sessionKey));
}

function hasSavedCreds(sessionKey) {
  return existsSync(join(getSessionDir(sessionKey), 'creds.json'));
}

function getOrCreateState(sessionKey) {
  const key = safeKey(sessionKey);
  if (!sessions.has(key)) {
    sessions.set(key, {
      key,
      sock: null,
      qrCode: null,
      connectionStatus: 'disconnected',
      conflictMessage: null,
      isInitializing: false,
      reconnectTimer: null,
      destroyed: false,
      lastActivity: Date.now()
    });
  }
  const st = sessions.get(key);
  st.lastActivity = Date.now();
  return st;
}

function touchSession(sessionKey) {
  const st = sessions.get(safeKey(sessionKey));
  if (st) st.lastActivity = Date.now();
}

function sleepSession(sessionKey) {
  const key = safeKey(sessionKey);
  const st = sessions.get(key);
  if (!st) return false;
  st.destroyed = true;
  if (st.reconnectTimer) {
    clearTimeout(st.reconnectTimer);
    st.reconnectTimer = null;
  }
  if (st.sock) {
    const s = st.sock;
    st.sock = null;
    try { s.end(); } catch (_) {}
  }
  sessions.delete(key);
  console.log(`💤 [${key}] WhatsApp idle >${Math.round(IDLE_TTL_MS / 60000)}m — socket ditutup untuk hemat RAM (auth tetap aman).`);
  return true;
}

// Sweep idle WhatsApp sockets every 5 minutes to keep RAM lightweight with many users
setInterval(() => {
  const now = Date.now();
  for (const [key, st] of sessions.entries()) {
    if (now - (st.lastActivity || 0) > IDLE_TTL_MS) {
      sleepSession(key);
    }
  }
}, 5 * 60 * 1000).unref();

function clearAuthDir(sessionKey) {
  const dir = getSessionDir(sessionKey);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    return;
  }
  // Remove contents inside dir (never rmdir AUTH_BASE_DIR — avoids EBUSY on Docker bind mounts)
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function formatPhone(phone) {
  let clean = String(phone || '').replace(/\D/g, '');
  if (!clean) return '';
  if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  else if (clean.startsWith('8')) clean = '62' + clean;
  return clean;
}

function extractWaNum(jidOrId) {
  return String(jidOrId || '').split(':')[0].split('@')[0].replace(/\D/g, '');
}

// Strict 1-WhatsApp-1-Account guard: check if another account already owns this WhatsApp number
function findOwnerOfWaNumber(waNum, excludeKey) {
  if (!waNum) return null;
  const ex = safeKey(excludeKey);
  // 1. Check active in-memory sessions
  for (const [k, s] of sessions.entries()) {
    if (k === ex) continue;
    const otherNum = extractWaNum(s?.sock?.user?.id);
    if (otherNum && otherNum === waNum && s.connectionStatus === 'connected') return k;
  }
  // 2. Check sleeping/saved sessions on disk
  try {
    if (existsSync(AUTH_BASE_DIR)) {
      for (const entry of readdirSync(AUTH_BASE_DIR)) {
        if (entry === ex) continue;
        const credsPath = join(AUTH_BASE_DIR, entry, 'creds.json');
        if (!existsSync(credsPath)) continue;
        try {
          const parsed = JSON.parse(readFileSync(credsPath, 'utf8'));
          const savedNum = extractWaNum(parsed?.me?.id);
          if (savedNum && savedNum === waNum) return entry;
        } catch (_) {}
      }
    }
  } catch (_) {}
  return null;
}

async function initWhatsApp(sessionKey = 'admin') {
  const st = getOrCreateState(sessionKey);
  if (st.isInitializing) return st.sock;
  if (st.sock && (st.connectionStatus === 'connected' || st.connectionStatus === 'connecting' || st.connectionStatus === 'qr_ready')) {
    return st.sock;
  }
  st.isInitializing = true;
  st.destroyed = false;
  st.conflictMessage = null;

  try {
    console.log(`🔄 [${st.key}] Initializing WhatsApp connection...`);
    const {
      default: makeWASocket,
      useMultiFileAuthState,
      makeCacheableSignalKeyStore,
      fetchLatestBaileysVersion,
      DisconnectReason,
      Browsers
    } = await import('baileys');

    const dir = getSessionDir(st.key);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(dir);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      version,
      logger,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore ? makeCacheableSignalKeyStore(state.keys, logger) : state.keys
      },
      browser: Browsers.ubuntu('Chrome'),
      syncFullHistory: false,
      markOnlineOnConnect: true,
      generateHighQualityLinkPreview: false
    });
    st.sock = sock;

    sock.ev.on('connection.update', async (update) => {
      if (st.destroyed || st.sock !== sock) return;
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        st.qrCode = qr;
        st.connectionStatus = 'qr_ready';
        console.log(`📱 [${st.key}] QR Code ready.`);
      }

      if (connection === 'connecting') {
        st.connectionStatus = 'connecting';
      }

      if (connection === 'open') {
        const myNum = extractWaNum(sock.user?.id);
        const existingOwner = findOwnerOfWaNumber(myNum, st.key);
        if (existingOwner) {
          console.warn(`⛔ [${st.key}] WA number ${myNum} already bound to [${existingOwner}] — disconnecting duplicate!`);
          st.destroyed = true;
          st.connectionStatus = 'number_conflict';
          st.conflictMessage = `Nomor WhatsApp (${myNum}) sudah terhubung di akun lain. Gunakan nomor WhatsApp berbeda (1 akun = 1 WhatsApp).`;
          st.qrCode = null;
          st.sock = null;
          try { await Promise.race([sock.logout(), new Promise(r => setTimeout(r, 2000))]); } catch (_) {}
          try { sock.end(); } catch (_) {}
          try { clearAuthDir(st.key); } catch (_) {}
          return;
        }
        st.connectionStatus = 'connected';
        st.conflictMessage = null;
        st.qrCode = null;
        console.log(`✅ [${st.key}] WhatsApp Connected (${myNum})`);
      }

      if (connection === 'close') {
        st.connectionStatus = 'disconnected';
        st.qrCode = null;
        st.sock = null;
        if (st.destroyed) return;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
        if (shouldReconnect) {
          st.reconnectTimer = setTimeout(() => {
            if (!st.destroyed) initWhatsApp(st.key);
          }, 3000);
        } else {
          console.log(`❌ [${st.key}] Logged out. Clearing auth...`);
          try { clearAuthDir(st.key); } catch (e) { console.error(`[${st.key}] Error clearing auth:`, e.message); }
          st.reconnectTimer = setTimeout(() => {
            if (!st.destroyed) initWhatsApp(st.key);
          }, 2000);
        }
      }
    });

    sock.ev.on('creds.update', saveCreds);

    return sock;
  } catch (err) {
    console.error(`❌ [${st.key}] Error initializing WhatsApp:`, err.message);
    st.connectionStatus = 'error';
    return null;
  } finally {
    st.isInitializing = false;
  }
}

async function disconnectAndClearSession(sessionKey = 'admin') {
  const key = safeKey(sessionKey);
  const st = sessions.get(key);
  if (st) {
    st.destroyed = true;
    if (st.reconnectTimer) {
      clearTimeout(st.reconnectTimer);
      st.reconnectTimer = null;
    }
    if (st.sock) {
      const s = st.sock;
      const wasConnected = st.connectionStatus === 'connected';
      st.sock = null;
      if (wasConnected) {
        try {
          await Promise.race([
            s.logout(),
            new Promise(resolve => setTimeout(resolve, 2000))
          ]);
        } catch (_) {}
      }
      try { s.end(); } catch (_) {}
    }
    st.qrCode = null;
    st.connectionStatus = 'disconnected';
    sessions.delete(key);
  }
  try {
    clearAuthDir(key);
  } catch (err) {
    console.error(`[${key}] Clear auth dir error:`, err.message);
  }
  console.log(`🔒 [${key}] WhatsApp session disconnected & cleared.`);
  return true;
}

async function resetWhatsApp(sessionKey = 'admin') {
  try {
    await disconnectAndClearSession(sessionKey);
    await initWhatsApp(sessionKey);
    return true;
  } catch (err) {
    console.error(`[${safeKey(sessionKey)}] Reset WA error:`, err.message);
    return false;
  }
}

function getQRCode(sessionKey = 'admin') {
  touchSession(sessionKey);
  return sessions.get(safeKey(sessionKey))?.qrCode || null;
}

function getConnectionStatus(sessionKey = 'admin') {
  touchSession(sessionKey);
  return sessions.get(safeKey(sessionKey))?.connectionStatus || 'disconnected';
}

function getConflictMessage(sessionKey = 'admin') {
  return sessions.get(safeKey(sessionKey))?.conflictMessage || null;
}

function getMyNumber(sessionKey = 'admin') {
  touchSession(sessionKey);
  const st = sessions.get(safeKey(sessionKey));
  return st?.sock?.user?.id || null;
}

function isConnected(sessionKey = 'admin') {
  const st = sessions.get(safeKey(sessionKey));
  return Boolean(st && st.connectionStatus === 'connected' && st.sock);
}

function getSessionSummary(sessionKey = 'admin') {
  const key = safeKey(sessionKey);
  const st = sessions.get(key);
  if (st && st.connectionStatus === 'connected' && st.sock) return 'connected';
  if (st && st.connectionStatus === 'qr_ready') return 'qr_ready';
  if (st && st.connectionStatus === 'connecting') return 'connecting';
  if (hasSavedCreds(key)) return 'sleeping';
  return 'disconnected';
}

function getActiveSessionCount() {
  return sessions.size;
}

async function checkNumberActive(sessionKey = 'admin', phone) {
  const st = sessions.get(safeKey(sessionKey));
  if (!st || !st.sock || st.connectionStatus !== 'connected') {
    throw new Error(`WhatsApp tidak terhubung. Status: ${st?.connectionStatus || 'disconnected'}`);
  }
  const clean = formatPhone(phone);
  if (!clean || clean.length < 9) {
    return { exists: false, clean, reason: 'Nomor HP kosong atau tidak valid' };
  }
  const jidQuery = `${clean}@s.whatsapp.net`;
  try {
    const results = await st.sock.onWhatsApp(jidQuery);
    if (results && results[0] && results[0].exists) {
      const rawJid = results[0].jid || jidQuery;
      const safeJid = rawJid.endsWith('@s.whatsapp.net') ? rawJid.replace(/:\d+@/, '@') : jidQuery;
      return { exists: true, clean, jid: safeJid };
    }
    return { exists: false, clean, reason: 'Nomor tidak aktif / tidak terdaftar di WhatsApp' };
  } catch (err) {
    console.warn(`⚠️ [${safeKey(sessionKey)}] onWhatsApp fallback (${clean}):`, err.message);
    return { exists: true, clean, jid: jidQuery, unverified: true };
  }
}

async function sendMessage(sessionKey = 'admin', phone, message, media = null, prechecked = null) {
  const key = safeKey(sessionKey);
  touchSession(key);
  const st = sessions.get(key);
  if (!st || !st.sock || st.connectionStatus !== 'connected') {
    throw new Error(`WhatsApp tidak terhubung. Status: ${st?.connectionStatus || 'disconnected'}`);
  }

  try {
    const check = prechecked || await checkNumberActive(key, phone);
    if (!check.exists) {
      console.log(`⏭️ [${key}] Skip ${phone}: ${check.reason}`);
      return {
        success: false,
        notRegistered: true,
        phone: check.clean,
        error: check.reason || 'Nomor tidak aktif / tidak terdaftar di WhatsApp'
      };
    }

    const myNum = st.sock.user?.id?.split(':')[0] || 'unknown';
    const fallbackJid = `${check.clean}@s.whatsapp.net`;
    const jid = (check.jid && check.jid.endsWith('@s.whatsapp.net')) ? check.jid.replace(/:\d+@/, '@') : fallbackJid;
    const textMsg = String(message || '');

    console.log(`📱 [${key}:${myNum}] 📤 Sending${media?.buffer ? ' image' : ''} to: ${jid}`);

    const payload = media && media.buffer
      ? { image: media.buffer, mimetype: media.mimetype || 'image/jpeg', caption: textMsg }
      : { text: textMsg };

    let result;
    try {
      result = await st.sock.sendMessage(jid, payload);
    } catch (sendErr) {
      if (/bad[- ]request/i.test(sendErr?.message || '')) {
        // Fallback 1: try LID mapping (Baileys v7) if available
        let altJid = null;
        try {
          altJid = await st.sock.signalRepository?.lidMapping?.getLIDForPN?.(jid);
        } catch (_) {}
        if (altJid && altJid !== jid) {
          console.warn(`⚠️ [${key}] Retrying sendMessage with LID: ${altJid}`);
          result = await st.sock.sendMessage(altJid, payload);
        } else if (jid !== fallbackJid) {
          result = await st.sock.sendMessage(fallbackJid, payload);
        } else {
          throw sendErr;
        }
      } else {
        throw sendErr;
      }
    }

    return { success: true, jid, messageId: result.key.id, myNumber: myNum };
  } catch (err) {
    const detail = err?.message || err?.output?.payload?.message || String(err);
    console.error(`❌ [${key}] Failed to send message to ${phone}:`, detail, {
      statusCode: err?.output?.statusCode,
      data: err?.data,
      stack: err?.stack?.split('\n').slice(0, 4).join(' | ')
    });
    throw new Error(String(detail));
  }
}

module.exports = {
  initWhatsApp,
  resetWhatsApp,
  disconnectAndClearSession,
  sleepSession,
  hasSavedCreds,
  formatPhone,
  checkNumberActive,
  getQRCode,
  getConnectionStatus,
  getConflictMessage,
  getSessionSummary,
  getActiveSessionCount,
  getMyNumber,
  sendMessage,
  isConnected
};
