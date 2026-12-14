const { join } = require('path');
const { rmSync, existsSync, readdirSync, mkdirSync } = require('fs');
const pino = require('pino');

const AUTH_DIR = join(__dirname, 'auth_info_baileys');

function clearAuthDir() {
  if (!existsSync(AUTH_DIR)) {
    mkdirSync(AUTH_DIR, { recursive: true });
    return;
  }
  // Remove contents inside AUTH_DIR (never rmdir AUTH_DIR itself — avoids EBUSY on Docker bind mounts)
  for (const entry of readdirSync(AUTH_DIR)) {
    rmSync(join(AUTH_DIR, entry), { recursive: true, force: true });
  }
}

let sock = null;
let qrCode = null;
let connectionStatus = 'disconnected';
let isInitializing = false;

const logger = pino({ level: 'silent' });

function formatPhone(phone) {
  let clean = String(phone || '').replace(/\D/g, '');
  if (!clean) return '';
  if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  else if (clean.startsWith('8')) clean = '62' + clean;
  return clean;
}

async function initWhatsApp() {
  if (isInitializing) return sock;
  isInitializing = true;
  
  try {
    console.log('🔄 Initializing WhatsApp connection...');
    
    // Dynamic import untuk Baileys ES module
    const { default: makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, Browsers } = await import('baileys');
    
    if (!existsSync(AUTH_DIR)) mkdirSync(AUTH_DIR, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    const { version, isLatest } = await fetchLatestBaileysVersion();

    console.log(`Using Baileys version:`, version, isLatest ? '(latest)' : '(outdated)');

    sock = makeWASocket({
      version,
      logger,
      auth: state,
      browser: Browsers.ubuntu('Chrome'),
      syncFullHistory: false,
      markOnlineOnConnect: true,
      generateHighQualityLinkPreview: true
    });

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        qrCode = qr;
        connectionStatus = 'qr_ready';
        console.log('📱 QR Code ready. Scan untuk login WhatsApp.');
      }

      if (connection === 'connecting') {
        connectionStatus = 'connecting';
        console.log('🔄 WhatsApp connecting...');
      }

      if (connection === 'open') {
        connectionStatus = 'connected';
        qrCode = null;
        console.log('✅ WhatsApp Connected Successfully');
      }

      if (connection === 'close') {
        connectionStatus = 'disconnected';
        qrCode = null;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
        if (shouldReconnect) {
          console.log('🔁 Reconnecting in 3 seconds...');
          setTimeout(() => initWhatsApp(), 3000);
        } else {
          console.log('❌ Logged out. Clearing auth & regenerating QR...');
          try {
            clearAuthDir();
          } catch (e) {
            console.error('Error clearing auth:', e.message);
          }
          setTimeout(() => initWhatsApp(), 2000);
        }
      }
    });

    sock.ev.on('creds.update', saveCreds);
    
    sock.ev.on('messages.upsert', ({ messages }) => {
      messages.forEach(msg => {
        if (msg.message && msg.key.remoteJid) {
          console.log(`📨 Received from ${msg.key.remoteJid}`);
        }
      });
    });

    return sock;
  } catch (err) {
    console.error('❌ Error initializing WhatsApp:', err.message);
    connectionStatus = 'error';
    return null;
  } finally {
    isInitializing = false;
  }
}

async function resetWhatsApp() {
  try {
    if (sock) {
      try { sock.end(); } catch (e) {}
      sock = null;
    }
    qrCode = null;
    connectionStatus = 'disconnected';
    clearAuthDir();
    console.log('✅ WhatsApp session cleared. Reinitializing...');
    await initWhatsApp();
    return true;
  } catch (err) {
    console.error('Reset WA error:', err.message);
    return false;
  }
}

function getQRCode() {
  return qrCode;
}

function getConnectionStatus() {
  return connectionStatus;
}

function getMyNumber() {
  if (sock && sock.user) {
    return sock.user.id;
  }
  return null;
}

async function checkNumberActive(phone) {
  if (!sock || connectionStatus !== 'connected') {
    throw new Error(`WhatsApp not connected. Status: ${connectionStatus}`);
  }
  const clean = formatPhone(phone);
  if (!clean || clean.length < 9) {
    return { exists: false, clean, reason: 'Nomor HP kosong atau tidak valid' };
  }
  try {
    const results = await sock.onWhatsApp(clean);
    if (results && results[0] && results[0].exists) {
      return { exists: true, clean, jid: results[0].jid };
    }
    return { exists: false, clean, reason: 'Nomor tidak aktif / tidak terdaftar di WhatsApp' };
  } catch (err) {
    return { exists: false, clean, reason: err.message };
  }
}

async function sendMessage(phone, message, media = null) {
  if (!sock) {
    throw new Error(`Socket not initialized. Status: ${connectionStatus}`);
  }
  
  if (connectionStatus !== 'connected') {
    throw new Error(`WhatsApp not connected. Status: ${connectionStatus}`);
  }

  try {
    const check = await checkNumberActive(phone);
    if (!check.exists) {
      console.log(`⏭️ Skip ${phone}: ${check.reason}`);
      return {
        success: false,
        notRegistered: true,
        phone: check.clean,
        error: check.reason || 'Nomor tidak aktif / tidak terdaftar di WhatsApp'
      };
    }

    const myNum = sock.user?.id?.split(':')[0] || 'unknown';
    const jid = check.jid || `${check.clean}@s.whatsapp.net`;
    
    console.log(`📱 Logged in as: ${myNum} | 📤 Sending${media?.buffer ? ' image' : ''} to: ${jid}`);
    
    const payload = media && media.buffer
      ? { image: media.buffer, mimetype: media.mimetype || 'image/jpeg', caption: message || '' }
      : { text: message };
    const result = await sock.sendMessage(jid, payload);
    
    console.log(`✅ Message sent to ${check.clean}`, result.key);
    return { success: true, jid, messageId: result.key.id, myNumber: myNum };
    
  } catch (err) {
    const errMsg = err.message || String(err);
    console.error(`❌ Failed to send message to ${phone}:`, errMsg);
    throw err;
  }
}

function isConnected() {
  return connectionStatus === 'connected' && sock !== null;
}

module.exports = {
  initWhatsApp,
  resetWhatsApp,
  formatPhone,
  checkNumberActive,
  getQRCode,
  getConnectionStatus,
  getMyNumber,
  sendMessage,
  isConnected
};
