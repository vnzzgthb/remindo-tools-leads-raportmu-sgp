import { makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, Browsers } from 'baileys';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import pino from 'pino';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const AUTH_DIR = join(__dirname, 'auth_info_baileys');

let sock = null;
let qrCode = null;
let connectionStatus = 'disconnected';

const logger = pino({ level: 'silent' });

export async function initWhatsApp() {
  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    const { version } = await fetchLatestBaileysVersion();

    sock = makeWASocket({
      version,
      logger,
      auth: state,
      browser: Browsers.ubuntu('Chrome'),
      syncFullHistory: false
    });

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        qrCode = qr;
        connectionStatus = 'qr_ready';
        console.log('📱 QR Code generated. Scan untuk login WhatsApp.');
      }

      if (connection === 'connecting') {
        connectionStatus = 'connecting';
        console.log('🔄 Connecting...');
      }

      if (connection === 'open') {
        connectionStatus = 'connected';
        console.log('✅ WhatsApp Connected');
      }

      if (connection === 'close') {
        connectionStatus = 'disconnected';
        const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
        if (shouldReconnect) {
          console.log('🔁 Reconnecting...');
          setTimeout(() => initWhatsApp(), 3000);
        } else {
          console.log('❌ Connection closed. Session ended.');
        }
      }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async (msg) => {
      console.log('📨 New message received');
    });

    return sock;
  } catch (err) {
    console.error('❌ Error initializing WhatsApp:', err.message);
    connectionStatus = 'error';
    return null;
  }
}

export function getQRCode() {
  return qrCode;
}

export function getConnectionStatus() {
  return connectionStatus;
}

export async function sendMessage(phone, message) {
  if (!sock || connectionStatus !== 'connected') {
    throw new Error(`WhatsApp not connected. Status: ${connectionStatus}`);
  }

  try {
    const jid = phone.includes('@') ? phone : `${phone}@s.whatsapp.net`;
    
    await sock.sendMessage(jid, { text: message });
    console.log(`✅ Message sent to ${phone}`);
    return true;
  } catch (err) {
    console.error(`❌ Failed to send message to ${phone}:`, err.message);
    throw err;
  }
}

export function isConnected() {
  return connectionStatus === 'connected';
}
