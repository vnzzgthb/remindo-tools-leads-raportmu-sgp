const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

// Prevent a single WhatsApp socket error from crashing the whole multi-user server
process.on('unhandledRejection', (reason) => {
  console.error('⚠️  [unhandledRejection]', reason?.message || reason);
});
process.on('uncaughtException', (err) => {
  console.error('⚠️  [uncaughtException]', err?.message || err);
});
const crypto = require('crypto');
const express = require('express');
const fileUpload = require('express-fileupload');
const cors = require('cors');
const { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, renameSync, readdirSync, unlinkSync } = require('fs');
const { join } = require('path');
const cron = require('node-cron');
const XLSX = require('xlsx');
const { createRequire } = require('module');

// Initialize Express APP FIRST
const app = express();

// Data store (supports optional DATA_DIR env for Docker volumes; defaults to project root)
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : __dirname;
if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
const DATA_FILE = join(DATA_DIR, 'data.json');
const LOGS_FILE = join(DATA_DIR, 'send-logs.json');
const USERS_FILE = join(DATA_DIR, 'users.json');
const DEVICE_LOCKS_FILE = join(DATA_DIR, 'device-locks.json');

// Load templates from file
let customTemplates = {};
let defaultTemplates = { overdue: null, sulit: null, leads: null, jatuhtemro: null, hariini: null, broadcast: null };

const SEED_TEMPLATES = {
  t_overdue_default: {
    name: 'Default Overdue',
    category: 'overdue',
    text: 'Halo {nama},\n\nTagihan pinjaman Anda saat ini sudah melewati jatuh tempo. Mohon segera lakukan pembayaran untuk menghindari denda keterlambatan.\n\nJika sudah membayar, abaikan pesan ini. Terima kasih.\n\n- Tim Koleksi'
  },
  t_sulit_default: {
    name: 'Default Sulit Koleksi',
    category: 'sulit',
    text: 'Halo {nama},\n\nKami dari tim koleksi ingin menawarkan solusi pembayaran tagihan Anda. Silakan hubungi kami untuk diskusi restrukturisasi yang lebih fleksibel.\n\nTerima kasih atas kerja samanya.'
  },
  t_leads_default: {
    name: 'Default Leads',
    category: 'leads',
    text: 'Halo {nama},\n\nKami informasikan produk pinjaman {produk} dengan limit hingga Rp {limit} khusus untuk Anda. Proses cepat & mudah!\n\nMinat konsultasi gratis? Balas pesan ini ya.'
  },
  t_jatuhtemro_default: {
    name: 'Default Jatuh Tempo H+3',
    category: 'jatuhtemro',
    text: 'Halo {nama},\n\nPengingat jatuh tempo angsuran {produk} Anda akan tiba pada tanggal {tgl}. Mohon siapkan pembayaran agar tidak terjadi keterlambatan.\n\nTerima kasih.\n\n- Tim Koleksi'
  },
  t_hariini_default: {
    name: 'Default Jatuh Tempo Hari Ini',
    category: 'hariini',
    text: 'Halo {nama},\n\nPengingat: angsuran {produk} Anda jatuh tempo HARI INI ({tgl}). Mohon segera lakukan pembayaran agar tidak terkena denda keterlambatan.\n\nTerima kasih.\n\n- Tim Koleksi'
  },
  t_broadcast_default: {
    name: 'Default Broadcast Promo',
    category: 'broadcast',
    text: '{Halo|Selamat pagi|Permisi} {nama},\n\nKami ingin menyampaikan informasi penting untuk Anda. Balas pesan ini jika berminat ya.\n\nTerima kasih.'
  }
};

function ensureSeedTemplates() {
  let added = false;
  for (const [id, tmpl] of Object.entries(SEED_TEMPLATES)) {
    if (!customTemplates[id]) {
      customTemplates[id] = { ...tmpl };
      added = true;
    }
  }
  // Set defaults if none set
  if (!defaultTemplates.overdue) defaultTemplates.overdue = 't_overdue_default';
  if (!defaultTemplates.sulit) defaultTemplates.sulit = 't_sulit_default';
  if (!defaultTemplates.leads) defaultTemplates.leads = 't_leads_default';
  if (!defaultTemplates.jatuhtemro) defaultTemplates.jatuhtemro = 't_jatuhtemro_default';
  if (!defaultTemplates.hariini) defaultTemplates.hariini = 't_hariini_default';
  if (!defaultTemplates.broadcast) defaultTemplates.broadcast = 't_broadcast_default';
  if (added) saveTemplates();
}

function loadTemplates() {
  try {
    const data = loadData();
    if (data.templates) {
      customTemplates = data.templates;
    }
    if (data.defaultTemplates) {
      defaultTemplates = { ...defaultTemplates, ...data.defaultTemplates };
    }
    ensureSeedTemplates();
  } catch (e) {
    console.error('Failed to load templates:', e);
  }
}

// Save templates to file
function saveTemplates() {
  try {
    const data = loadData();
    data.templates = customTemplates;
    data.defaultTemplates = defaultTemplates;
    saveData(data);
  } catch (e) {
    console.error('Failed to save templates:', e);
  }
}

// Load settings from file
let settings = {};
function loadSettings() {
  try {
    const data = loadData();
    settings = data.settings || { messageDelay: 1000, retryCount: 3 };
  } catch (e) {
    console.error('Failed to load settings:', e);
    settings = { messageDelay: 1000, retryCount: 3 };
  }
  return settings;
}

// Save settings to file
function saveSettings(settingsData) {
  try {
    const data = loadData();
    data.settings = { ...data.settings, ...settingsData };
    saveData(data);
  } catch (e) {
    console.error('Failed to save settings:', e);
  }
}

function getDefaultData() {
  return {
    debitur: [],
    leads: [],
    customers: [],
    bills: [],
    messages: [],
    templates: {},
    defaultTemplates: { overdue: null, sulit: null, leads: null, jatuhtemro: null, hariini: null, broadcast: null },
    settings: { messageDelay: 3, randomJitter: 0, rowsPerPage: 15, confirmBulk: true, autoRefreshOnTab: false }
  };
}

function loadData() {
  if (existsSync(DATA_FILE)) {
    return JSON.parse(readFileSync(DATA_FILE, 'utf8'));
  }
  return getDefaultData();
}

function atomicWriteJson(filePath, data) {
  const json = JSON.stringify(data, null, 2);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    writeFileSync(tmpPath, json);
    renameSync(tmpPath, filePath);
  } catch (err) {
    try { if (existsSync(tmpPath)) unlinkSync(tmpPath); } catch (_) {}
    writeFileSync(filePath, json);
  }
}

function saveData(data) {
  atomicWriteJson(DATA_FILE, data);
}

function getDataFileForUser(authUser) {
  if (!authUser || authUser.role === 'admin') return DATA_FILE;
  return join(DATA_DIR, `data_${getSessionKey(authUser)}.json`);
}

function loadUserData(authUser) {
  const file = getDataFileForUser(authUser);
  if (file === DATA_FILE) return loadData();
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      return {
        debitur: [],
        leads: [],
        messages: [],
        sendLogs: [],
        templates: {},
        defaultTemplates: { overdue: null, sulit: null, leads: null, jatuhtemro: null, hariini: null, broadcast: null },
        settings: { messageDelay: 3, randomJitter: 2, rowsPerPage: 15, waPollSec: 10, confirmBulk: true, autoRefreshOnTab: false, duplicateGuard: true },
        ...parsed
      };
    } catch (_) {}
  }
  return {
    debitur: [],
    leads: [],
    messages: [],
    sendLogs: [],
    templates: {},
    defaultTemplates: { overdue: null, sulit: null, leads: null, jatuhtemro: null, hariini: null, broadcast: null },
    settings: { messageDelay: 3, randomJitter: 2, rowsPerPage: 15, waPollSec: 10, confirmBulk: true, autoRefreshOnTab: false, duplicateGuard: true }
  };
}

function saveUserData(authUser, data) {
  const file = getDataFileForUser(authUser);
  if (file === DATA_FILE) return saveData(data);
  atomicWriteJson(file, data);
}

function loadUserTemplates(authUser) {
  if (!authUser || authUser.role === 'admin') {
    return { templates: customTemplates || {}, defaultTemplates };
  }
  const data = loadUserData(authUser);
  const templates = { ...(data.templates || {}) };
  const defaults = { overdue: null, sulit: null, leads: null, jatuhtemro: null, hariini: null, broadcast: null, ...(data.defaultTemplates || {}) };
  let seeded = false;
  for (const [id, tmpl] of Object.entries(SEED_TEMPLATES)) {
    if (!templates[id]) { templates[id] = { ...tmpl }; seeded = true; }
  }
  if (!defaults.overdue) defaults.overdue = 't_overdue_default';
  if (!defaults.sulit) defaults.sulit = 't_sulit_default';
  if (!defaults.leads) defaults.leads = 't_leads_default';
  if (!defaults.jatuhtemro) defaults.jatuhtemro = 't_jatuhtemro_default';
  if (!defaults.hariini) defaults.hariini = 't_hariini_default';
  if (!defaults.broadcast) defaults.broadcast = 't_broadcast_default';
  if (seeded) {
    data.templates = templates;
    data.defaultTemplates = defaults;
    saveUserData(authUser, data);
  }
  return { templates, defaultTemplates: defaults };
}

function saveUserTemplates(authUser, templates, defaults) {
  if (!authUser || authUser.role === 'admin') {
    customTemplates = templates;
    defaultTemplates = defaults;
    saveTemplates();
    return;
  }
  const data = loadUserData(authUser);
  data.templates = templates;
  data.defaultTemplates = defaults;
  saveUserData(authUser, data);
}

function loadUserSettings(authUser) {
  if (!authUser || authUser.role === 'admin') return loadSettings();
  const data = loadUserData(authUser);
  return data.settings || { messageDelay: 3, randomJitter: 2, rowsPerPage: 15, waPollSec: 10, confirmBulk: true, autoRefreshOnTab: false, duplicateGuard: true };
}

function saveUserSettings(authUser, patch) {
  if (!authUser || authUser.role === 'admin') {
    saveSettings(patch);
    return loadSettings();
  }
  const data = loadUserData(authUser);
  data.settings = { ...(data.settings || {}), ...patch };
  saveUserData(authUser, data);
  return data.settings;
}

function loadUserLogs(authUser) {
  if (!authUser || authUser.role === 'admin') return loadLogs();
  return loadUserData(authUser).sendLogs || [];
}

function saveUserLogs(authUser, logs) {
  if (!authUser || authUser.role === 'admin') return saveLogs(logs);
  const data = loadUserData(authUser);
  data.sendLogs = (logs || []).slice(-500);
  saveUserData(authUser, data);
}

function addUserLog(authUser, text, type = 'info', detail = '') {
  if (!authUser || authUser.role === 'admin') return addLog(text, type, detail);
  const log = { id: Date.now(), timestamp: new Date().toISOString(), type, text, detail };
  const logs = loadUserLogs(authUser);
  logs.push(log);
  saveUserLogs(authUser, logs);
  console.log(`[${authUser.username}:${type.toUpperCase()}] ${text}${detail ? ' - ' + detail : ''}`);
  return log;
}

function loadLogs() {
  if (existsSync(LOGS_FILE)) {
    return JSON.parse(readFileSync(LOGS_FILE, 'utf8'));
  }
  return [];
}

function saveLogs(logs) {
  atomicWriteJson(LOGS_FILE, logs.slice(-500));
}

function addLog(text, type = 'info', detail = '') {
  const log = {
    id: Date.now(),
    timestamp: new Date().toISOString(),
    type, // 'info', 'success', 'warning', 'error'
    text,
    detail
  };
  const logs = loadLogs();
  logs.push(log);
  saveLogs(logs);
  console.log(`[${type.toUpperCase()}] ${text}${detail ? ' - ' + detail : ''}`);
  return log;
}

// Initialize data
if (!existsSync(DATA_FILE)) {
  saveData(getDefaultData());
}

// Follow-up logs for success metrics
const followUpLogs = [];

// WhatsApp service
const waService = require('./wa-service.cjs');

// Initialize Express middleware (Cloudflare, Docker & Reverse Proxy ready)
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.path.startsWith('/api/') || req.path === '/' || req.path === '/index.html') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Vary', 'Cookie');
  }
  next();
});
if (process.env.CORS_ORIGIN) {
  app.use(cors({ origin: process.env.CORS_ORIGIN.split(',').map(s => s.trim()), credentials: true }));
}
app.use(express.json({ limit: '10mb' }));
app.use(fileUpload({ limits: { fileSize: 15 * 1024 * 1024 }, abortOnLimit: true }));

// Healthcheck endpoint (for Cloudflare Tunnel / Docker / monitoring)
app.get('/api/health', (req, res) => {
  res.json({ ok: true, uptime: Math.floor(process.uptime()), timestamp: new Date().toISOString() });
});

// ============================================================================
// AUTHENTICATION (Custom Login Page + Signed HttpOnly Cookie + Basic Auth)
// Atur di file .env: APP_USER, APP_PASS, AUTH_ENABLED (default: true)
// ============================================================================
const AUTH_ENABLED = String(process.env.AUTH_ENABLED ?? 'true').trim().toLowerCase() !== 'false';
const APP_USER = String(process.env.APP_USER || 'admin').trim();
const APP_PASS = String(process.env.APP_PASS || 'remindo123').trim();
const SESSION_TTL_MIN = Math.max(1, parseInt(process.env.SESSION_TTL_MINUTES || '60', 10) || 60);
const SESSION_TTL_MS = SESSION_TTL_MIN * 60 * 1000;
function loadOrCreateSessionSecret() {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret) return envSecret;
  const secretFile = join(DATA_DIR, '.session_secret');
  try {
    if (existsSync(secretFile)) {
      const saved = readFileSync(secretFile, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    writeFileSync(secretFile, generated, { mode: 0o600 });
    return generated;
  } catch (_) {
    return crypto.randomBytes(32).toString('hex');
  }
}
const SESSION_SECRET = loadOrCreateSessionSecret();
const COOKIE_NAME = 'remindo_session';
const DEVICE_COOKIE = 'remindo_dev';
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCK_MS = 5 * 60 * 1000; // 5 menit per (username + IP)
const LOGIN_SPRAY_MAX = 25;
const LOGIN_SPRAY_MS = 10 * 60 * 1000; // 10 menit anti-spray per IP
const loginAttempts = new Map(); // lockKey -> { count, resetAt }
const revokedTokens = new Map(); // tokenSha256 -> expMs

function hashToken(tok) {
  return crypto.createHash('sha256').update(String(tok || '')).digest('hex');
}

function revokeToken(tok) {
  if (!tok) return;
  const now = Date.now();
  if (revokedTokens.size > 2000) {
    for (const [k, exp] of revokedTokens) if (now > exp) revokedTokens.delete(k);
  }
  revokedTokens.set(hashToken(tok), now + SESSION_TTL_MS);
}

function isTokenRevoked(tok) {
  if (!tok) return false;
  const exp = revokedTokens.get(hashToken(tok));
  if (!exp) return false;
  if (Date.now() > exp) {
    revokedTokens.delete(hashToken(tok));
    return false;
  }
  return true;
}

function getPasswordVersion(role, passwordHashOrEmpty) {
  const src = role === 'admin' ? APP_PASS : String(passwordHashOrEmpty || '');
  return crypto.createHash('sha256').update(src).digest('hex').slice(0, 12);
}

function getSessionKey(authUser) {
  if (!authUser || authUser.role === 'admin') return 'admin';
  const raw = String(authUser.id || authUser.username || 'op').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `op_${raw}`;
}

function loadDeviceLocks() {
  try {
    if (existsSync(DEVICE_LOCKS_FILE)) {
      const parsed = JSON.parse(readFileSync(DEVICE_LOCKS_FILE, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : {};
    }
  } catch (_) {}
  return {};
}

function saveDeviceLocks(locks) {
  atomicWriteJson(DEVICE_LOCKS_FILE, locks);
}

function safeEq(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(pw, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(String(pw), salt, 32).toString('hex');
  return safeEq(derived, hash);
}

function loadUsers() {
  try {
    if (existsSync(USERS_FILE)) {
      const parsed = JSON.parse(readFileSync(USERS_FILE, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    console.error('Failed to load users:', e.message);
  }
  return [];
}

function saveUsers(users) {
  atomicWriteJson(USERS_FILE, users);
}

function computeExpiry(durationDays) {
  if (durationDays === 'lifetime' || durationDays === null || durationDays === '' || durationDays === undefined || Number(durationDays) <= 0) {
    return { expiresAt: null, durationLabel: 'Lifetime' };
  }
  const d = Math.max(1, Math.min(3650, parseInt(durationDays, 10) || 1));
  return {
    expiresAt: new Date(Date.now() + d * 86400000).toISOString(),
    durationLabel: `${d} Hari`
  };
}

function isUserExpired(u) {
  return Boolean(u && u.expiresAt && Date.now() > new Date(u.expiresAt).getTime());
}

function randomPass(len = 8) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function sanitizeUsername(raw) {
  return String(raw || '').trim().toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '');
}

function adminProfile() {
  return { username: APP_USER, name: 'Admin Utama', role: 'admin', pengelola: '', accessLevel: 'full', expiresAt: null, durationLabel: 'Lifetime' };
}

function normAccessLevel(raw) {
  const v = String(raw || 'full').trim().toLowerCase();
  return ['full', 'collection', 'broadcast'].includes(v) ? v : 'full';
}

function makeSessionToken(userObj, deviceId = '', pwVer = '') {
  const now = Date.now();
  const v = pwVer || getPasswordVersion(userObj.role, userObj._pwHash);
  const payload = Buffer.from(JSON.stringify({ u: userObj.username, r: userObj.role, dev: deviceId, v, iat: now, exp: now + SESSION_TTL_MS })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || !token.includes('.')) return null;
  if (isTokenRevoked(token)) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEq(sig, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || !data.exp || Date.now() > data.exp) return null;
    let profile = null;
    let expectedPwVer = '';
    if (data.r === 'admin') {
      if (safeEq(data.u, APP_USER)) {
        profile = adminProfile();
        expectedPwVer = getPasswordVersion('admin');
      }
    } else if (data.r === 'operator') {
      const op = loadUsers().find(u => safeEq(u.username.toLowerCase(), String(data.u || '').toLowerCase()));
      if (op && op.active && !isUserExpired(op)) {
        profile = {
          id: op.id,
          username: op.username,
          name: op.name,
          role: 'operator',
          pengelola: op.pengelola || '',
          accessLevel: normAccessLevel(op.accessLevel),
          expiresAt: op.expiresAt || null,
          durationLabel: op.durationLabel || 'Lifetime'
        };
        expectedPwVer = getPasswordVersion('operator', op.passwordHash);
      }
    }
    if (!profile) return null;
    // Invalidate old tokens immediately if password was changed
    if (data.v && !safeEq(data.v, expectedPwVer)) return null;
    // Enforce single active device per account: if logged in from another device, invalidate old session
    const locks = loadDeviceLocks();
    const lock = locks[getSessionKey(profile)];
    if (lock && lock.deviceId && !safeEq(data.dev || '', lock.deviceId)) {
      return null;
    }
    return profile;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  raw.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  });
  return out;
}

function getAuthUser(req) {
  if (!AUTH_ENABLED) return adminProfile();
  const hdrToken = String(req.headers['x-session-token'] || '').trim();
  if (hdrToken) {
    return verifySessionToken(hdrToken);
  }
  const cookies = parseCookies(req);
  const fromCookie = verifySessionToken(cookies[COOKIE_NAME]);
  if (fromCookie) return fromCookie;
  const hdr = req.headers.authorization || '';
  if (hdr.startsWith('Basic ')) {
    const decoded = Buffer.from(hdr.slice(6), 'base64').toString('utf8');
    const idx = decoded.indexOf(':');
    const user = idx >= 0 ? decoded.slice(0, idx).trim() : '';
    const pass = idx >= 0 ? decoded.slice(idx + 1) : '';
    if (safeEq(user, APP_USER) && safeEq(pass, APP_PASS)) return adminProfile();
    const op = loadUsers().find(u => safeEq(u.username.toLowerCase(), user.toLowerCase()));
    if (op && op.active && !isUserExpired(op) && verifyPassword(pass, op.passwordHash)) {
      return {
        id: op.id,
        username: op.username,
        name: op.name,
        role: 'operator',
        pengelola: op.pengelola || '',
        accessLevel: normAccessLevel(op.accessLevel),
        expiresAt: op.expiresAt || null,
        durationLabel: op.durationLabel || 'Lifetime'
      };
    }
  }
  return null;
}

function requireAdmin(req, res, next) {
  if (!AUTH_ENABLED) return next();
  if (req.authUser && req.authUser.role === 'admin') return next();
  return res.status(403).json({ error: 'Akses khusus Admin Utama' });
}

function scopeDataForUser(dataStore, authUser) {
  const debitur = dataStore.debitur || [];
  const leads = dataStore.leads || [];
  if (!authUser || authUser.role !== 'operator' || !String(authUser.pengelola || '').trim()) {
    return { debitur, leads };
  }
  const scope = String(authUser.pengelola).trim().toLowerCase();
  const mksByPhone = {};
  const mksByName = {};
  debitur.forEach(d => {
    const hp = String(d.CU_HPNO || '').trim();
    const nm = String(d.nama || '').trim().toUpperCase();
    const mks = String(d.nama_mks || '').trim();
    if (hp && mks) mksByPhone[hp] = mks;
    if (nm && mks && !mksByName[nm]) mksByName[nm] = mks;
  });
  return {
    debitur: debitur.filter(d => String(d.nama_mks || '').trim().toLowerCase() === scope),
    leads: leads.filter(l => {
      const hp = String(l['No HP'] || '').trim();
      const nm = String(l['Nama Debitur'] || '').trim().toUpperCase();
      const eff = l['PENGELOLA'] || mksByPhone[hp] || mksByName[nm] || l.nama_mks || '';
      return String(eff).trim().toLowerCase() === scope;
    })
  };
}

app.get('/api/auth/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const u = getAuthUser(req);
  const hdrToken = String(req.headers['x-session-token'] || '').trim();
  const hasHdr = Boolean(hdrToken);
  const cookies = parseCookies(req);
  // If this tab has a valid X-Session-Token but browser cookie was cleared by another tab's logout,
  // re-sync the cookie so navigating to "/" never loops back to /login.html
  if (u && hasHdr && !verifySessionToken(cookies[COOKIE_NAME])) {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const secureAttr = isHttps ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(hdrToken)}; HttpOnly; SameSite=Lax; Path=/${secureAttr}`);
  }
  res.json({
    enabled: AUTH_ENABLED,
    authenticated: Boolean(u),
    user: u?.username || null,
    name: u?.name || null,
    role: u?.role || null,
    pengelola: u?.pengelola || '',
    accessLevel: u?.role === 'operator' ? normAccessLevel(u?.accessLevel) : 'full',
    expiresAt: u?.expiresAt || null,
    durationLabel: u?.durationLabel || null,
    ttlMinutes: SESSION_TTL_MIN,
    tabToken: (u && !hasHdr && cookies[COOKIE_NAME]) ? cookies[COOKIE_NAME] : undefined
  });
});

app.post('/api/auth/login', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { username, password } = req.body || {};
  const uname = String(username || '').trim();
  const pass = String(password || '');
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = String(req.headers['cf-connecting-ip'] || xff || req.ip || 'unknown').trim();
  // Tier 1: per (username + IP) lockout — max 5 fails locks ONLY that user on that IP
  // Tier 2: anti-spray per IP — max 25 fails across any usernames blocks brute-force bots
  const lockKey = uname ? `u:${uname.toLowerCase()}|ip:${ip}` : `ip:${ip}`;
  const sprayKey = `spray:${ip}`;
  const now = Date.now();
  const rec = loginAttempts.get(lockKey);
  if (rec && now < rec.resetAt && rec.count >= LOGIN_MAX_FAILS) {
    const waitSec = Math.ceil((rec.resetAt - now) / 1000);
    return res.status(429).json({ error: `Terlalu banyak percobaan gagal (${LOGIN_MAX_FAILS}x). Coba lagi dalam ${waitSec} detik.` });
  }
  if (rec && now >= rec.resetAt) loginAttempts.delete(lockKey);

  const sprayRec = loginAttempts.get(sprayKey);
  if (sprayRec && now < sprayRec.resetAt && sprayRec.count >= LOGIN_SPRAY_MAX) {
    const waitSec = Math.ceil((sprayRec.resetAt - now) / 1000);
    return res.status(429).json({ error: `Terlalu banyak percobaan gagal dari perangkat ini. Coba lagi dalam ${waitSec} detik.` });
  }
  if (sprayRec && now >= sprayRec.resetAt) loginAttempts.delete(sprayKey);

  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const cookies = parseCookies(req);
  const existingDev = /^[a-f0-9]{32}$/.test(cookies[DEVICE_COOKIE] || '') ? cookies[DEVICE_COOKIE] : '';
  const deviceId = existingDev || crypto.randomBytes(16).toString('hex');

  const finalizeLogin = async (userObj) => {
    const sk = getSessionKey(userObj);
    const locks = loadDeviceLocks();
    const prev = locks[sk];
    let deviceChanged = false;
    if (prev && prev.deviceId && !safeEq(prev.deviceId, deviceId)) {
      // Different device detected: auto-logout & wipe WhatsApp session for this account
      deviceChanged = true;
      await waService.disconnectAndClearSession(sk);
      addLog(`🔒 Login perangkat baru (${userObj.username}) — sesi WhatsApp otomatis keluar`, 'warning');
    }
    locks[sk] = {
      deviceId,
      ua: String(req.headers['user-agent'] || '').slice(0, 120),
      updatedAt: new Date().toISOString()
    };
    saveDeviceLocks(locks);

    const token = makeSessionToken(userObj, deviceId);
    const secureAttr = isHttps ? '; Secure' : '';
    // Session-only auth cookie + persistent device ID cookie (1 year)
    const sessionCookie = `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/${secureAttr}`;
    const devCookie = `${DEVICE_COOKIE}=${deviceId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000${secureAttr}`;
    res.setHeader('Set-Cookie', [sessionCookie, devCookie]);
    return { deviceChanged, token };
  };

  if (safeEq(uname, APP_USER) && safeEq(pass, APP_PASS)) {
    loginAttempts.delete(lockKey);
    const admin = adminProfile();
    const { deviceChanged, token } = await finalizeLogin(admin);
    return res.json({ success: true, user: admin.username, role: 'admin', name: admin.name, expiresAt: null, deviceChanged, token });
  }

  const op = loadUsers().find(u => safeEq(u.username.toLowerCase(), uname.toLowerCase()));
  if (op && verifyPassword(pass, op.passwordHash)) {
    if (!op.active) {
      return res.status(403).json({ error: 'Akun operator dinonaktifkan oleh Admin.' });
    }
    if (isUserExpired(op)) {
      return res.status(403).json({ error: 'Masa aktif akun operator sudah berakhir. Hubungi Admin untuk perpanjangan.' });
    }
    loginAttempts.delete(lockKey);
    const allUsers = loadUsers();
    const opIdx = allUsers.findIndex(u => u.id === op.id);
    if (opIdx >= 0) {
      allUsers[opIdx].lastLoginAt = new Date().toISOString();
      saveUsers(allUsers);
    }
    const opProfile = { id: op.id, username: op.username, name: op.name, role: 'operator', pengelola: op.pengelola || '', accessLevel: normAccessLevel(op.accessLevel), expiresAt: op.expiresAt || null, _pwHash: op.passwordHash };
    const { deviceChanged, token } = await finalizeLogin(opProfile);
    return res.json({ success: true, user: op.username, role: 'operator', name: op.name, accessLevel: opProfile.accessLevel, expiresAt: op.expiresAt || null, deviceChanged, token });
  }

  const nextCount = (rec && now < rec.resetAt ? rec.count : 0) + 1;
  const nextSpray = (sprayRec && now < sprayRec.resetAt ? sprayRec.count : 0) + 1;
  if (loginAttempts.size > 1000) {
    for (const [k, v] of loginAttempts) if (now >= v.resetAt) loginAttempts.delete(k);
  }
  loginAttempts.set(lockKey, { count: nextCount, resetAt: now + LOGIN_LOCK_MS });
  loginAttempts.set(sprayKey, { count: nextSpray, resetAt: now + LOGIN_SPRAY_MS });
  const remaining = Math.max(0, LOGIN_MAX_FAILS - nextCount);
  if (remaining === 0) {
    return res.status(429).json({ error: `Salah password ${LOGIN_MAX_FAILS}x. Akun ini dikunci sementara selama ${Math.round(LOGIN_LOCK_MS / 60000)} menit.` });
  }
  return res.status(401).json({ error: `Username atau password salah (sisa ${remaining} percobaan)` });
});

app.post('/api/auth/logout', (req, res) => {
  const hdrToken = String(req.headers['x-session-token'] || '').trim();
  const cookies = parseCookies(req);
  if (hdrToken) revokeToken(hdrToken);
  else if (cookies[COOKIE_NAME]) revokeToken(cookies[COOKIE_NAME]);
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const secureAttr = isHttps ? '; Secure' : '';
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureAttr}`);
  res.json({ success: true });
});

app.post('/api/auth/change-password', (req, res) => {
  const u = getAuthUser(req);
  if (!u) return res.status(401).json({ error: 'Silakan login terlebih dahulu' });
  if (u.role !== 'operator') {
    return res.status(400).json({ error: 'Password Admin Utama diubah melalui file .env (APP_PASS).' });
  }
  const { currentPassword, newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'Password baru minimal 6 karakter' });
  }
  const users = loadUsers();
  const idx = users.findIndex(x => x.id === u.id);
  if (idx < 0) return res.status(404).json({ error: 'Akun tidak ditemukan' });
  if (!verifyPassword(String(currentPassword || ''), users[idx].passwordHash)) {
    return res.status(400).json({ error: 'Password lama salah' });
  }
  const newHash = hashPassword(String(newPassword));
  users[idx].passwordHash = newHash;
  saveUsers(users);
  // Issue fresh token for THIS tab while immediately invalidating all other old tokens/devices
  const locks = loadDeviceLocks();
  const devId = locks[getSessionKey(u)]?.deviceId || '';
  const newToken = makeSessionToken({ ...u, _pwHash: newHash }, devId);
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const secureAttr = isHttps ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(newToken)}; HttpOnly; SameSite=Lax; Path=/${secureAttr}`);
  res.json({ success: true, message: 'Password berhasil diperbarui', token: newToken });
});

app.get('/login', (req, res) => {
  if (!AUTH_ENABLED) return res.redirect('/');
  res.sendFile(join(__dirname, 'public', 'login.html'));
});

if (AUTH_ENABLED) {
  app.use((req, res, next) => {
    const p = req.path;
    if (p === '/login.html' || p === '/login' || p === '/styles.css' || p === '/logo.svg' || p === '/favicon.ico' || p === '/api/health' || p === '/api/auth/login' || p === '/api/auth/status') {
      return next();
    }
    const u = getAuthUser(req);
    if (u) {
      req.authUser = u;
      return next();
    }
    if (p.startsWith('/api/')) {
      return res.status(401).json({ error: 'Silakan login terlebih dahulu' });
    }
    return res.redirect('/login.html');
  });
} else {
  app.use((req, res, next) => {
    req.authUser = adminProfile();
    next();
  });
}

function countSentTodayForUser(authUser) {
  const todayKey = new Date().toLocaleDateString('en-CA');
  const msgs = loadUserData(authUser).messages || [];
  return msgs.filter(m => m.status === 'sent' && m.sentAt && new Date(m.sentAt).toLocaleDateString('en-CA') === todayKey).length;
}

// Operator Account Management (Admin Only)
app.get('/api/users', requireAdmin, (req, res) => {
  const users = loadUsers().map(u => {
    const profile = { id: u.id, username: u.username, role: 'operator' };
    const sk = getSessionKey(profile);
    return {
      id: u.id,
      username: u.username,
      name: u.name,
      pengelola: u.pengelola || '',
      accessLevel: normAccessLevel(u.accessLevel),
      active: u.active !== false,
      durationLabel: u.durationLabel || 'Lifetime',
      expiresAt: u.expiresAt || null,
      isExpired: isUserExpired(u),
      dailyQuota: Math.max(0, parseInt(u.dailyQuota, 10) || 0),
      sentToday: countSentTodayForUser(profile),
      waStatus: waService.getSessionSummary(sk),
      lastLoginAt: u.lastLoginAt || null,
      createdAt: u.createdAt
    };
  });
  res.json(users);
});

app.post('/api/users', requireAdmin, (req, res) => {
  try {
    const { username, name, password, accessLevel, durationDays, dailyQuota } = req.body || {};
    const uname = sanitizeUsername(username);
    if (!uname || !/^[a-z0-9._-]{3,32}$/.test(uname)) {
      return res.status(400).json({ error: 'Username harus 3–32 karakter (huruf, angka, titik, _, -)' });
    }
    if (uname === APP_USER.toLowerCase()) {
      return res.status(400).json({ error: 'Username tidak boleh sama dengan Admin Utama' });
    }
    if (!password || String(password).length < 4) {
      return res.status(400).json({ error: 'Password minimal 4 karakter' });
    }
    const users = loadUsers();
    if (users.some(u => u.username.toLowerCase() === uname)) {
      return res.status(400).json({ error: `Username "${uname}" sudah terdaftar` });
    }
    const { expiresAt, durationLabel } = computeExpiry(durationDays);
    const quota = Math.max(0, Math.min(100000, parseInt(dailyQuota, 10) || 0));
    const accLvl = normAccessLevel(accessLevel);
    const created = {
      id: `op_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      username: uname,
      name: String(name || uname).trim(),
      passwordHash: hashPassword(password),
      pengelola: '',
      accessLevel: accLvl,
      active: true,
      durationLabel,
      expiresAt,
      dailyQuota: quota,
      lastLoginAt: null,
      createdAt: new Date().toISOString()
    };
    users.push(created);
    saveUsers(users);
    res.json({ success: true, user: { id: created.id, username: created.username, name: created.name, accessLevel: accLvl, active: true, durationLabel, expiresAt, dailyQuota: quota } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users/bulk', requireAdmin, (req, res) => {
  try {
    const { mode = 'prefix', prefix = 'op', count = 5, startNumber = 1, lines = '', passwordMode = 'random', fixedPassword = '', accessLevel = 'full', durationDays = 30, dailyQuota = 0 } = req.body || {};
    if (passwordMode === 'fixed' && (!fixedPassword || String(fixedPassword).length < 4)) {
      return res.status(400).json({ error: 'Password tetap minimal 4 karakter' });
    }
    const users = loadUsers();
    const existing = new Set([APP_USER.toLowerCase(), ...users.map(u => u.username.toLowerCase())]);
    const { expiresAt, durationLabel } = computeExpiry(durationDays);
    const quota = Math.max(0, Math.min(100000, parseInt(dailyQuota, 10) || 0));
    const defAccLvl = normAccessLevel(accessLevel);
    const created = [];
    const skipped = [];

    const addOperator = (rawUser, rawName, rawAccess) => {
      const uname = sanitizeUsername(rawUser);
      if (!uname || uname.length < 3 || uname.length > 32) {
        skipped.push({ input: rawUser, reason: 'Username tidak valid (min 3 karakter)' });
        return false;
      }
      if (existing.has(uname)) {
        skipped.push({ input: uname, reason: 'Sudah terdaftar' });
        return false;
      }
      const plainPw = passwordMode === 'fixed' ? String(fixedPassword) : randomPass(8);
      const lvl = normAccessLevel(rawAccess || defAccLvl);
      const rec = {
        id: `op_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        username: uname,
        name: String(rawName || uname).trim(),
        passwordHash: hashPassword(plainPw),
        pengelola: '',
        accessLevel: lvl,
        active: true,
        durationLabel,
        expiresAt,
        dailyQuota: quota,
        lastLoginAt: null,
        createdAt: new Date().toISOString()
      };
      users.push(rec);
      existing.add(uname);
      created.push({ username: rec.username, name: rec.name, password: plainPw, accessLevel: lvl, durationLabel, expiresAt, dailyQuota: quota });
      return true;
    };

    if (mode === 'list') {
      const rows = String(lines || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (!rows.length) return res.status(400).json({ error: 'Daftar akun masih kosong' });
      if (rows.length > 200) return res.status(400).json({ error: 'Maksimal 200 akun per generate' });
      rows.forEach(line => {
        const parts = line.split(/[,\t;]+/).map(s => s.trim()).filter(Boolean);
        if (parts.length === 1) {
          addOperator(parts[0], parts[0], defAccLvl);
        } else {
          addOperator(parts[0], parts[1] || parts[0], parts[2] || defAccLvl);
        }
      });
    } else {
      const total = Math.max(1, Math.min(100, parseInt(count, 10) || 1));
      const base = sanitizeUsername(prefix) || 'op';
      let num = Math.max(1, parseInt(startNumber, 10) || 1);
      let guard = 0;
      while (created.length < total && guard < total + 500) {
        const candidate = `${base}${num}`;
        if (!existing.has(candidate)) {
          addOperator(candidate, `${prefix.trim() || 'Operator'} ${num}`, defAccLvl);
        }
        num++;
        guard++;
      }
    }

    if (created.length) saveUsers(users);
    res.json({ success: true, created, skipped });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/users/:id', requireAdmin, (req, res) => {
  try {
    const users = loadUsers();
    const idx = users.findIndex(u => u.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: 'Akun tidak ditemukan' });
    const u = users[idx];
    const { name, accessLevel, active, durationDays, password, dailyQuota } = req.body || {};
    if (name !== undefined) u.name = String(name).trim() || u.username;
    if (accessLevel !== undefined) { u.accessLevel = normAccessLevel(accessLevel); u.pengelola = ''; }
    if (active !== undefined) u.active = Boolean(active);
    if (dailyQuota !== undefined) u.dailyQuota = Math.max(0, Math.min(100000, parseInt(dailyQuota, 10) || 0));
    if (durationDays !== undefined) {
      const { expiresAt, durationLabel } = computeExpiry(durationDays);
      u.expiresAt = expiresAt;
      u.durationLabel = durationLabel;
    }
    if (password && String(password).length >= 4) {
      u.passwordHash = hashPassword(password);
    } else if (password && String(password).length > 0) {
      return res.status(400).json({ error: 'Password minimal 4 karakter' });
    }
    saveUsers(users);
    if (active === false) {
      waService.disconnectAndClearSession(`op_${String(u.id).replace(/[^a-zA-Z0-9_-]/g, '_')}`).catch(() => {});
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin Full Backup & Restore (all operator accounts, operator workspaces, admin data, templates, settings, device locks)
app.get('/api/admin/backup', requireAdmin, (req, res) => {
  try {
    const operatorData = {};
    for (const file of readdirSync(DATA_DIR)) {
      const m = file.match(/^data_(op_[a-zA-Z0-9_-]+)\.json$/);
      if (m) {
        try {
          operatorData[m[1]] = JSON.parse(readFileSync(join(DATA_DIR, file), 'utf8'));
        } catch (_) {}
      }
    }
    const backup = {
      version: 1,
      app: 'Remindo Tools',
      exportedAt: new Date().toISOString(),
      users: loadUsers(),
      adminData: loadData(),
      operatorData,
      deviceLocks: loadDeviceLocks(),
      sendLogs: loadLogs()
    };
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="remindo-backup-${stamp}.json"`);
    res.send(JSON.stringify(backup, null, 2));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/restore', requireAdmin, (req, res) => {
  try {
    let payload = null;
    if (req.files && req.files.file) {
      payload = JSON.parse(req.files.file.data.toString('utf8'));
    } else if (req.body && typeof req.body === 'object' && req.body.version) {
      payload = req.body;
    }
    if (!payload || payload.version !== 1 || !Array.isArray(payload.users) || typeof payload.adminData !== 'object') {
      return res.status(400).json({ error: 'Format file backup tidak valid' });
    }
    saveUsers(payload.users);
    saveData({ ...getDefaultData(), ...payload.adminData });
    let restoredOperators = 0;
    if (payload.operatorData && typeof payload.operatorData === 'object') {
      for (const [key, val] of Object.entries(payload.operatorData)) {
        if (/^op_[a-zA-Z0-9_-]+$/.test(key) && val && typeof val === 'object') {
          atomicWriteJson(join(DATA_DIR, `data_${key}.json`), val);
          restoredOperators++;
        }
      }
    }
    if (payload.deviceLocks && typeof payload.deviceLocks === 'object') {
      saveDeviceLocks(payload.deviceLocks);
    }
    if (Array.isArray(payload.sendLogs)) {
      saveLogs(payload.sendLogs);
    }
    loadTemplates();
    loadSettings();
    addLog(`♻️ Restore backup berhasil (${payload.users.length} akun operator, ${restoredOperators} data ruang kerja)`, 'success');
    res.json({
      success: true,
      restoredUsers: payload.users.length,
      restoredOperators,
      message: `Restore berhasil: ${payload.users.length} akun operator & seluruh data dipulihkan`
    });
  } catch (err) {
    res.status(400).json({ error: 'Gagal membaca file backup: ' + err.message });
  }
});

app.delete('/api/users/:id', requireAdmin, async (req, res) => {
  try {
    const users = loadUsers();
    const next = users.filter(u => u.id !== req.params.id);
    if (next.length === users.length) return res.status(404).json({ error: 'Akun tidak ditemukan' });
    saveUsers(next);
    const sk = `op_${String(req.params.id).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    await waService.disconnectAndClearSession(sk).catch(() => {});
    const opDataFile = join(DATA_DIR, `data_${sk}.json`);
    if (existsSync(opDataFile)) { try { require('fs').unlinkSync(opDataFile); } catch (_) {} }
    const locks = loadDeviceLocks();
    if (locks[sk]) { delete locks[sk]; saveDeviceLocks(locks); }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Clear / empty database (isolated per account: admin clears main DB, operator clears only own DB)
app.post('/api/clear-database', (req, res) => {
  try {
    const data = loadUserData(req.authUser);
    data.debitur = [];
    data.leads = [];
    saveUserData(req.authUser, data);
    addLog(`Database dikosongkan (${req.authUser?.username || 'admin'})`, 'warning');
    res.json({ success: true, message: 'Database berhasil dikosongkan' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.use(express.static(join(__dirname, 'public')));

// Cron job for overdue bill checks
async function checkOverdueBills() {
  const data = loadData();
  const now = new Date();

  for (const bill of data.bills) {
    if (!bill.active) continue;

    const customer = data.customers.find(c => c.id === bill.customerId);
    if (!customer) continue;

    const dueDate = new Date(bill.dueDate);
    const daysDiff = Math.floor((dueDate - now) / (1000 * 60 * 60 * 24));

    // Send reminder if within +/-3 days and not already sent
    if (bill.status !== 'sent' && daysDiff >= -3 && daysDiff <= 3) {
      try {
        const message = `Halo ${customer.name}, tagihan Anda sebesar Rp ${customer.amount} jatuh tempo pada ${bill.dueDate}. Mohon segera lakukan pembayaran.`;
        await waService.sendMessage('admin', customer.phone, message);

        // Update bill status
        bill.status = 'sent';
        bill.sentAt = new Date().toISOString();
        saveData(data);

        // Log reminder
        followUpLogs.push({
          customerId: customer.id,
          customerName: customer.name,
          amName: customer.name_mks,
          phone: customer.phone,
          message: message,
          status: 'sent',
          timestamp: new Date().toISOString(),
          success: true
        });

        console.log(`✅ Tagihan kirim ke ${customer.name} (${customer.phone})`);
      } catch (err) {
        console.error(`❌ Gagal kirim tagihan ke ${customer.name}: ${err.message}`);
      }
    }
  }
}

// Initialize WhatsApp service
let whatsappClient = null;

async function initializeWhatsApp() {
  try {
    // Only auto-reconnect admin session if already paired; all user sessions initialize lazily per-user
    if (waService.hasSavedCreds('admin')) {
      whatsappClient = await waService.initWhatsApp('admin');
      console.log('✅ Admin WhatsApp session restored');
    }
    return true;
  } catch (err) {
    console.error('❌ Failed to initialize WhatsApp:', err.message);
    return false;
  }
}

// Routes
app.get('/api/status', (req, res) => {
  const sk = getSessionKey(req.authUser);
  res.json({ 
    status: 'running', 
    timestamp: new Date(),
    whatsapp: waService.isConnected(sk)
  });
});

// Upload Excel data
app.post('/api/upload-excel', requireAdmin, (req, res) => {
  try {
    if (!req.files || !req.files.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const file = req.files.file;
    const workbook = XLSX.read(file.data, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(sheet);

    const customers = data.map((row, idx) => ({
      id: idx + 1,
      name: row.Nama || row.nama || '',
      phone: String(row.Nomor || row.nomor || row.Phone || '').replace(/\D/g, ''),
      amount: row.Nominal || row.nominal || 0,
      dueDate: row['Jatuh Tempo'] || row['jatuh tempo'] || row.DueDate || '',
      status: 'pending',
      createdAt: new Date().toISOString()
    })).filter(c => c.phone && c.name);

    const data_store = loadData();
    data_store.customers = customers;
    saveData(data_store);

    res.json({ 
      success: true, 
      count: customers.length,
      customers 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get customers (isolated per account)
app.get('/api/customers', (req, res) => {
  const data = loadUserData(req.authUser);
  res.json(data.customers || []);
});

// Send manual message (isolated per account)
app.post('/api/send-message', async (req, res) => {
  try {
    const { customerId, message } = req.body;
    const data = loadUserData(req.authUser);
    const customer = (data.customers || []).find(c => c.id == customerId);

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    let sendResult = 'queued';
    let success = false;

    const sk = getSessionKey(req.authUser);
    // Auto-wake idle-sleeping WhatsApp session seamlessly if saved creds exist
    if (!waService.isConnected(sk) && waService.hasSavedCreds(sk)) {
      waService.initWhatsApp(sk).catch(() => {});
      for (let w = 0; w < 8 && !waService.isConnected(sk); w++) {
        await new Promise(r => setTimeout(r, 500));
      }
    }
    if (waService.isConnected(sk)) {
      try {
        success = await waService.sendMessage(sk, customer.phone, message);
        sendResult = success ? 'sent' : 'failed';
      } catch (e) {
        sendResult = 'failed: ' + e.message;
      }
    }

    // Log message
    data.messages = data.messages || [];
    data.messages.push({
      id: Date.now(),
      customerId,
      customerName: customer.name,
      phone: customer.phone,
      message,
      status: sendResult,
      sentAt: new Date().toISOString()
    });
    saveUserData(req.authUser, data);

    // Log to followUpLogs
    followUpLogs.push({
      customerId: customer.id,
      customerName: customer.name,
      amName: customer.name_mks,
      phone: customer.phone,
      message: message,
      status: sendResult,
      timestamp: new Date().toISOString(),
      success: success
    });

    res.json({ 
      success: Boolean(success), 
      message: `Message status: ${sendResult}`,
      phone: customer.phone
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send bulk messages (isolated per account)
app.post('/api/send-bulk', async (req, res) => {
  try {
    const { template, customerIds } = req.body;
    const data = loadUserData(req.authUser);

    const results = [];
    for (const id of (customerIds || [])) {
      const customer = (data.customers || []).find(c => c.id == id);
      if (!customer) continue;

      let success = false;
      let sendResult = 'queued';

      const sk = getSessionKey(req.authUser);
      if (waService.isConnected(sk)) {
        try {
          success = await waService.sendMessage(sk, customer.phone, template);
          sendResult = success ? 'sent' : 'failed';
        } catch (e) {
          sendResult = 'failed: ' + e.message;
        }
      }

      // Log each message
      followUpLogs.push({
        customerId: customer.id,
        customerName: customer.name,
        amName: customer.name_mks,
        phone: customer.phone,
        message: template,
        status: sendResult,
        timestamp: new Date().toISOString(),
        success: success
      });

      results.push({
        customerId: id,
        customerName: customer.name,
        success: Boolean(success),
        message: template,
        phone: customer.phone,
        timestamp: new Date().toISOString()
      });
    }

    saveUserData(req.authUser, data);

    res.json({ 
      success: true, 
      count: results.length,
      messages: results
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get messages (isolated per account)
app.get('/api/messages', (req, res) => {
  const data = loadUserData(req.authUser);
  const msgs = data.messages || [];
  res.json(msgs.slice(-100));
});

// Delete specific messages by ids (isolated per account)
app.post('/api/messages/delete', (req, res) => {
  try {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || !ids.length) {
      return res.status(400).json({ error: 'ids array wajib diisi' });
    }
    const idSet = new Set(ids.map(String));
    const data = loadUserData(req.authUser);
    data.messages = data.messages || [];
    const before = data.messages.length;
    data.messages = data.messages.filter(m => !idSet.has(String(m.id)));
    const removed = before - data.messages.length;
    saveUserData(req.authUser, data);
    // Also remove from user send-logs
    try {
      const logs = loadUserLogs(req.authUser);
      saveUserLogs(req.authUser, logs.filter(l => !idSet.has(String(l.id))));
    } catch (e) {}
    res.json({ success: true, removed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Schedule bill reminder (isolated per account)
app.post('/api/schedule-bill', (req, res) => {
  try {
    const { customerId, template } = req.body;
    const data = loadUserData(req.authUser);
    const customer = (data.customers || []).find(c => c.id == customerId);

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    data.bills = data.bills || [];
    data.bills.push({
      id: Date.now(),
      customerId,
      customerName: customer.name,
      phone: customer.phone,
      dueDate: customer.dueDate,
      template: template || 'Halo {nama}, tagihan Anda sebesar Rp {nominal} jatuh tempo pada {jatuh_tempo}. Mohon segera lakukan pembayaran.',
      active: true,
      status: 'pending',
      createdAt: new Date().toISOString()
    });
    saveUserData(req.authUser, data);

    res.json({ success: true, bill: data.bills[data.bills.length - 1] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get bills (isolated per account)
app.get('/api/bills', (req, res) => {
  const data = loadUserData(req.authUser);
  res.json(data.bills || []);
});

// API endpoint to get QR code (isolated per logged-in user)
app.get('/api/qr-code', (req, res) => {
  const sk = getSessionKey(req.authUser);
  if (waService.getConnectionStatus(sk) === 'disconnected') {
    waService.initWhatsApp(sk).catch(() => {});
  }
  const qr = waService.getQRCode(sk);
  if (qr) {
    res.json({ qrText: qr });
  } else {
    res.json({ qrText: null, status: waService.isConnected(sk) ? 'connected' : 'waiting' });
  }
});

// Hourly cron job for bill check
cron.schedule('0 * * * *', async () => {
  console.log('⏰ Running automated due date check...');
  await checkOverdueBills();
}, {
  timezone: "Asia/Jakarta"
});

function ensureSampleDatabase() {
  try {
    const dbDir = join(__dirname, 'Database');
    if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
    const target = join(dbDir, 'Database.xlsx');
    if (!existsSync(target)) {
      const candidates = [
        join(dbDir, 'Database.example.xlsx'),
        join(__dirname, 'defaults', 'Database.example.xlsx')
      ];
      for (const src of candidates) {
        if (existsSync(src)) {
          copyFileSync(src, target);
          console.log('📄 Sample database disalin ke Database/Database.xlsx');
          break;
        }
      }
    }
  } catch (err) {
    console.warn('⚠️ Gagal menyiapkan sample database:', err.message);
  }
}

console.log('Server starting...');
ensureSampleDatabase();
loadTemplates();
loadSettings();

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
  if (!AUTH_ENABLED) {
    console.warn('⚠️  [SECURITY] AUTH_ENABLED=false! Jangan ekspos ke internet publik tanpa proteksi login.');
  } else if (APP_PASS === 'remindo123') {
    console.warn('⚠️  [SECURITY] Password admin masih default (remindo123). Segera ubah APP_PASS di .env sebelum online!');
  }
});

// Initialize WhatsApp in background so HTTP server & healthcheck are ready immediately
initializeWhatsApp()
  .then(() => console.log('WhatsApp service ready'))
  .catch(err => console.error('WhatsApp init error:', err.message));

// Follow-up stats route
function getFollowUpStats() {
  const stats = {};
  followUpLogs.forEach(log => {
    const am = log.amName;
    if (!stats[am]) {
      stats[am] = { total: 0, success: 0 };
    }
    stats[am].total++;
    if (log.success) {
      stats[am].success++;
    }
  });

  return Object.entries(stats).map(([am, data]) => ({
    am,
    total: data.total,
    successRate: (data.success / data.total * 100).toFixed(2)
  }));
}

app.get('/api/followup-stats', (req, res) => {
  try {
    const dataStore = loadUserData(req.authUser);
    const msgs = dataStore.messages || [];
    const mksByPhone = {};
    (dataStore.debitur || []).forEach(d => {
      const hp = waService.formatPhone(d.CU_HPNO || '');
      const mks = String(d.nama_mks || '').trim();
      if (hp && mks) mksByPhone[hp] = mks;
    });
    (dataStore.leads || []).forEach(l => {
      const hp = waService.formatPhone(l['No HP'] || '');
      const mks = String(l['PENGELOLA'] || l['sgp_nama'] || '').trim();
      if (hp && mks && !mksByPhone[hp]) mksByPhone[hp] = mks;
    });
    const stats = {};
    msgs.forEach(m => {
      const hp = waService.formatPhone(m.phone || '');
      const am = mksByPhone[hp] || m.sentBy || 'Umum';
      if (!stats[am]) stats[am] = { total: 0, success: 0 };
      stats[am].total++;
      if (m.status === 'sent') stats[am].success++;
    });
    res.json(Object.entries(stats).map(([am, d]) => ({
      am,
      total: d.total,
      successRate: d.total ? (d.success / d.total * 100).toFixed(1) : '0.0'
    })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function isLikelyPhone(val) {
  const s = String(val ?? '').trim();
  if (/[a-zA-Z]/.test(s)) return false;
  const d = s.replace(/\D/g, '');
  return d.length >= 9 && d.length <= 15 && /^(0|62)?8[1-9]\d{7,12}$/.test(d);
}

function parseWorkbookData(workbook) {
  const dataSheet = workbook.Sheets['Data'] || workbook.Sheets[workbook.SheetNames[0]];
  const leadsSheet = workbook.Sheets['Leads'] || workbook.Sheets[workbook.SheetNames[1]];

  const rawDebitur = dataSheet ? XLSX.utils.sheet_to_json(dataSheet) : [];
  const unitByCif = {};
  const debitur = rawDebitur.map((d, idx) => {
    const namaMks = String(d.nama_mks || '').trim();
    const cif = String(d.CIF || d.cifno || '').trim();
    if (cif) unitByCif[cif] = { kocab: String(d.kocab || '').trim(), mbu: String(d.mbu || '').trim() };
    return {
      ...d,
      _id: idx,
      nama: String(d.nama || '').trim(),
      nama_mks: namaMks,
      hr_tgg: Number(d['Hari Tertanggung'] ?? d.hr_tgg ?? 0) || 0,
      CU_HPNO: waService.formatPhone(d.CU_HPNO || d['No HP'] || d.nomor || ''),
      total_tgg: Number(d.total_tgg ?? d.tunggakan ?? d['Total Tunggakan'] ?? 0) || 0,
      Easy_Coll: d.Easy_Coll || d.easy_coll || 'Ya'
    };
  });

  const enrichedLeads = [];
  if (leadsSheet) {
    const matrix = XLSX.utils.sheet_to_json(leadsSheet, { header: 1, defval: '' });
    if (matrix.length > 1) {
      const headers = matrix[0].map(h => String(h ?? '').trim());
      const h0 = headers[0].toLowerCase();
      const hasUnitCols = h0.includes('kode') || h0.includes('unit') || h0 === 'kocab';

      for (let r = 1; r < matrix.length; r++) {
        const rawRow = matrix[r];
        if (!Array.isArray(rawRow) || rawRow.every(c => String(c ?? '').trim() === '')) continue;

        let row = rawRow;
        let extraKodeUnit = '';
        let extraNamaUnit = '';

        // Auto-heal rows shifted +2 columns right (e.g. prepended Kode Unit & Nama Unit when header starts at cifno)
        if (!hasUnitCols && rawRow.length >= 6 && isLikelyPhone(rawRow[4]) && (!isLikelyPhone(rawRow[2]) || /[a-zA-Z]/.test(String(rawRow[0] ?? '')))) {
          extraKodeUnit = String(rawRow[0] ?? '').trim();
          extraNamaUnit = String(rawRow[1] ?? '').trim();
          row = rawRow.slice(2);
        } else if (hasUnitCols && rawRow.length >= 4 && !isLikelyPhone(rawRow[4]) && isLikelyPhone(rawRow[2])) {
          // Reverse case: header has Kode Unit + Nama Unit, but row starts directly at cifno
          row = ['', '', ...rawRow];
        }

        const obj = {};
        for (let c = 0; c < headers.length; c++) {
          const key = headers[c];
          if (!key) continue;
          const val = row[c] ?? '';
          // Keep first non-empty value if header name is duplicated (e.g. "Tindakan, Tindakan")
          if (!(key in obj) || String(obj[key]).trim() === '') {
            obj[key] = val;
          }
        }

        // Auto-align Consent & Tindakan from tail if column count varied by 1 (3x NO vs 4x NO)
        const consentIdx = row.findIndex((v, i) => i >= Math.max(0, headers.length - 8) && /^(ada consent|belum ada consent)$/i.test(String(v ?? '').trim()));
        if (consentIdx >= 0) {
          obj['Consent'] = String(row[consentIdx]).trim();
          if (row[consentIdx + 1] !== undefined && String(row[consentIdx + 1]).trim() !== '') {
            obj['Tindakan'] = String(row[consentIdx + 1]).trim();
          }
        }

        const cif = String(obj['cifno'] || obj['CIF'] || '').trim();
        const fallbackUnit = unitByCif[cif] || {};
        const kodeUnit = extraKodeUnit || String(obj['Kode Unit'] || fallbackUnit.kocab || '').trim();
        const namaUnit = extraNamaUnit || String(obj['Nama Unit'] || fallbackUnit.mbu || '').trim();
        const pengelola = String(obj['PENGELOLA'] || obj['sgp_nama'] || obj['Pengelola'] || obj.nama_mks || '').trim();

        enrichedLeads.push({
          ...obj,
          _id: enrichedLeads.length,
          'Kode Unit': kodeUnit,
          'Nama Unit': namaUnit,
          'Nama Debitur': String(obj['Nama Debitur'] || obj['nama'] || '').trim(),
          'No HP': waService.formatPhone(obj['No HP'] || obj['Nomor HP'] || obj.nomor || ''),
          'PENGELOLA': pengelola,
          'Eligible_1': String(obj['Eligible_1'] || '').trim(),
          'prod_1': String(obj['prod_1'] || '').trim(),
          'Leads Group': String(obj['Leads Group'] || '').trim(),
          'Max Limit Eligible_1': parseInt(String(obj['Max Limit Eligible_1'] ?? 0).replace(/[^\d-]/g, ''), 10) || 0,
          'Consent': String(obj['Consent'] || '').trim(),
          'Tindakan': String(obj['Tindakan'] || '').trim()
        });
      }
    }
  }

  return { debitur, leads: enrichedLeads };
}

// Auto-load database dari folder Database (Database/Database.xlsx)
app.post('/api/upload-database-auto', requireAdmin, (req, res) => {
  try {
    const dbPath = join(__dirname, 'Database', 'Database.xlsx');
    
    if (!existsSync(dbPath)) {
      return res.status(404).json({ error: 'File Database.xlsx tidak ditemukan di folder Database' });
    }
    
    const workbook = XLSX.readFile(dbPath);
    const { debitur, leads: enrichedLeads } = parseWorkbookData(workbook);
    
    // Store in data.json
    const dataStore = loadData();
    dataStore.debitur = debitur;
    dataStore.leads = enrichedLeads;
    saveData(dataStore);
    
    res.json({
      success: true,
      data: {
        debitur: debitur,
        leads: enrichedLeads
      },
      message: `Loaded ${debitur.length} debitur & ${enrichedLeads.length} leads`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manual upload Excel (isolated per account: admin updates main DB, operator updates only own DB)
app.post('/api/upload-excel-manual', (req, res) => {
  try {
    if (!req.files || !req.files.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const file = req.files.file;
    const workbook = XLSX.read(file.data, { type: 'buffer' });
    const { debitur, leads: enrichedLeads } = parseWorkbookData(workbook);
    
    const dataStore = loadUserData(req.authUser);
    dataStore.debitur = debitur;
    dataStore.leads = enrichedLeads;
    saveUserData(req.authUser, dataStore);
    
    res.json({
      success: true,
      data: { debitur, leads: enrichedLeads },
      message: `Uploaded ${debitur.length} debitur & ${enrichedLeads.length} leads`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get send logs (isolated per account)
app.get('/api/send-logs', (req, res) => {
  try {
    const logs = loadUserLogs(req.authUser);
    res.json({ logs: logs.slice(-100) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Broadcast Excel - extract phone numbers from uploaded Excel file
app.post('/api/broadcast-excel', (req, res) => {
  try {
    if (!req.files || !req.files.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const file = req.files.file;
    const workbook = XLSX.read(file.data, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    const nums = [];
    rows.forEach((r, i) => {
      // check first 3 columns for a phone-like value
      for (let c = 0; c < Math.min(3, r.length); c++) {
        let v = String(r[c] || '').trim();
        if (!v) continue;
        const digits = v.replace(/\D/g, '');
        if (digits.length >= 9 && digits.length <= 15) {
          nums.push(waService.formatPhone(v));
          break;
        }
      }
    });
    res.json({ success: true, numbers: nums, count: nums.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get template list (isolated per account)
app.get('/api/templates', (req, res) => {
  try {
    const { templates, defaultTemplates: defs } = loadUserTemplates(req.authUser);
    res.json({ templates, defaultTemplates: defs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Set default template per category (isolated per account)
app.post('/api/templates/default', (req, res) => {
  try {
    const { category, id } = req.body;
    if (!category || !id) {
      return res.status(400).json({ error: 'Category dan id template wajib diisi' });
    }
    if (!['overdue', 'sulit', 'leads', 'broadcast', 'jatuhtemro', 'hariini'].includes(category)) {
      return res.status(400).json({ error: 'Category tidak valid' });
    }
    const { templates, defaultTemplates: defs } = loadUserTemplates(req.authUser);
    if (!templates[id]) {
      return res.status(404).json({ error: 'Template tidak ditemukan' });
    }
    if (templates[id].category !== category) {
      return res.status(400).json({ error: `Template bukan kategori ${category}` });
    }
    defs[category] = id;
    saveUserTemplates(req.authUser, templates, defs);
    res.json({ success: true, defaultTemplates: defs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Save template (isolated per account)
app.post('/api/templates', (req, res) => {
  try {
    const { name, category, text } = req.body;
    if (!name || !text) {
      return res.status(400).json({ error: 'Nama dan teks template wajib diisi' });
    }
    const { templates, defaultTemplates: defs } = loadUserTemplates(req.authUser);
    const id = Date.now().toString();
    templates[id] = { name, category, text };
    saveUserTemplates(req.authUser, templates, defs);
    res.json({ success: true, id, message: `Template "${name}" tersimpan` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete template (isolated per account)
app.delete('/api/templates/:id', (req, res) => {
  try {
    const id = req.params.id;
    const { templates, defaultTemplates: defs } = loadUserTemplates(req.authUser);
    if (templates[id]) {
      delete templates[id];
      saveUserTemplates(req.authUser, templates, defs);
      res.json({ success: true });
    } else {
      res.status(404).json({ error: 'Template tidak ditemukan' });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update template (isolated per account)
app.put('/api/templates/:id', (req, res) => {
  try {
    const id = req.params.id;
    const { name, text } = req.body;
    if (!name || !text) {
      return res.status(400).json({ error: 'Nama dan teks template wajib diisi' });
    }
    const { templates, defaultTemplates: defs } = loadUserTemplates(req.authUser);
    templates[id] = { ...templates[id], name, text };
    saveUserTemplates(req.authUser, templates, defs);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get settings (isolated per account)
app.get('/api/settings', (req, res) => {
  try {
    const data = loadUserSettings(req.authUser);
    res.json({
      messageDelay: data.messageDelay || 3,
      randomJitter: data.randomJitter ?? 2,
      rowsPerPage: data.rowsPerPage || 15,
      waPollSec: data.waPollSec || 10,
      confirmBulk: data.confirmBulk !== false,
      autoRefreshOnTab: data.autoRefreshOnTab === true,
      duplicateGuard: data.duplicateGuard !== false
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Save settings (isolated per account)
app.post('/api/settings', (req, res) => {
  try {
    const { messageDelay, randomJitter, rowsPerPage, waPollSec, confirmBulk, autoRefreshOnTab, duplicateGuard } = req.body;
    if (messageDelay !== undefined && (typeof messageDelay !== 'number' || messageDelay < 1)) {
      return res.status(400).json({ error: 'Message delay harus berupa angka positif (>= 1)' });
    }
    const patch = {};
    if (messageDelay !== undefined) patch.messageDelay = messageDelay;
    if (randomJitter !== undefined) patch.randomJitter = Math.max(0, Number(randomJitter) || 0);
    if (rowsPerPage !== undefined) patch.rowsPerPage = Math.max(10, Math.min(200, Number(rowsPerPage) || 15));
    if (waPollSec !== undefined) patch.waPollSec = Math.max(3, Math.min(120, Number(waPollSec) || 10));
    if (confirmBulk !== undefined) patch.confirmBulk = Boolean(confirmBulk);
    if (autoRefreshOnTab !== undefined) patch.autoRefreshOnTab = Boolean(autoRefreshOnTab);
    if (duplicateGuard !== undefined) patch.duplicateGuard = Boolean(duplicateGuard);
    const saved = saveUserSettings(req.authUser, patch);
    res.json({ success: true, settings: saved });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get bot account info (isolated per logged-in user)
app.get('/api/bot-info', (req, res) => {
  try {
    const sk = getSessionKey(req.authUser);
    const wantStart = String(req.query.start || '') === '1';
    if (waService.getConnectionStatus(sk) === 'disconnected' && (wantStart || waService.hasSavedCreds(sk))) {
      waService.initWhatsApp(sk).catch(() => {});
    }
    const myNumber = waService.getMyNumber(sk);
    const status = waService.getConnectionStatus(sk);
    const isConnected = waService.isConnected(sk);
    res.json({
      botNumber: myNumber || 'Belum login',
      status,
      isConnected,
      conflictMessage: waService.getConflictMessage(sk),
      sessionOwner: req.authUser?.username || 'admin',
      sessionRole: req.authUser?.role || 'admin',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Clear logs & message history (isolated per account)
app.post('/api/clear-logs', (req, res) => {
  try {
    saveUserLogs(req.authUser, []);
    const dataStore = loadUserData(req.authUser);
    dataStore.messages = [];
    saveUserData(req.authUser, dataStore);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/clear-messages', (req, res) => {
  try {
    const dataStore = loadUserData(req.authUser);
    dataStore.messages = [];
    saveUserData(req.authUser, dataStore);
    saveUserLogs(req.authUser, []);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send message directly (supports optional image attachment & Duplicate Guard)
app.post('/api/send-message-direct', async (req, res) => {
  try {
    const { phone, message, name, imageBase64, imageMime, imageName, allowDuplicate } = req.body || {};
    
    if (!phone || (!message && !imageBase64)) {
      addUserLog(req.authUser, 'Validasi gagal', 'error', `Phone: ${phone}, Message: ${message ? 'ada' : 'kosong'}`);
      return res.status(400).json({ error: 'Phone and message/image required', success: false });
    }

    // Enforce per-operator daily message quota (0 = unlimited)
    if (req.authUser && req.authUser.role === 'operator') {
      const opRec = loadUsers().find(u => u.id === req.authUser.id);
      const quota = Math.max(0, parseInt(opRec?.dailyQuota, 10) || 0);
      if (quota > 0) {
        const sentToday = countSentTodayForUser(req.authUser);
        if (sentToday >= quota) {
          addUserLog(req.authUser, `⛔ Kuota harian tercapai (${sentToday}/${quota})`, 'warning');
          return res.status(429).json({
            success: false,
            status: 'quota_exceeded',
            error: `Kuota kirim harian tercapai (${sentToday}/${quota} pesan)`
          });
        }
      }
    }

    const cleanPhone = waService.formatPhone(phone);
    const curSettings = loadUserSettings(req.authUser);
    const guardOn = curSettings.duplicateGuard !== false && !allowDuplicate;
    if (guardOn && cleanPhone) {
      const dataCheck = loadUserData(req.authUser);
      const todayKey = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD local
      const alreadySent = (dataCheck.messages || []).some(m =>
        m.status === 'sent' &&
        waService.formatPhone(m.phone) === cleanPhone &&
        m.sentAt && new Date(m.sentAt).toLocaleDateString('en-CA') === todayKey
      );
      if (alreadySent) {
        addUserLog(req.authUser, `⏭️ SKIP Duplicate Guard: ${name || cleanPhone}`, 'warning', 'Sudah dikirimi pesan hari ini');
        return res.json({
          success: false,
          duplicate: true,
          status: 'duplicate',
          phone: cleanPhone,
          error: 'Sudah dikirimi pesan hari ini (Anti-Kirim Dobel)'
        });
      }
    }

    let media = null;
    if (imageBase64) {
      const base64Data = String(imageBase64).replace(/^data:[^;]+;base64,/, '');
      const buf = Buffer.from(base64Data, 'base64');
      if (buf.length > 6 * 1024 * 1024) {
        return res.status(400).json({ error: 'Ukuran gambar maksimal 6 MB', success: false });
      }
      media = { buffer: buf, mimetype: imageMime || 'image/jpeg', filename: imageName || 'brosur.jpg' };
    }
    
    addUserLog(req.authUser, `Memulai kirim${media ? ' gambar' : ''} ke ${name || phone}`, 'info', 'WhatsApp');
    
    let success = false;
    let status = 'queued';
    let errorMsg = '';
    let notRegistered = false;
    
    const sk = getSessionKey(req.authUser);
    // Auto-wake idle-sleeping WhatsApp session seamlessly if saved creds exist
    if (!waService.isConnected(sk) && waService.hasSavedCreds(sk)) {
      waService.initWhatsApp(sk).catch(() => {});
      for (let w = 0; w < 8 && !waService.isConnected(sk); w++) {
        await new Promise(r => setTimeout(r, 500));
      }
    }
    if (waService.isConnected(sk)) {
      try {
        addUserLog(req.authUser, `Cek keaktifan nomor ${phone}...`, 'info', name);
        const checkResult = await waService.checkNumberActive(sk, phone);
        
        if (!checkResult.exists) {
          notRegistered = true;
          status = 'not_registered';
          errorMsg = checkResult.reason || 'Nomor tidak terdaftar di WhatsApp';
          addUserLog(req.authUser, `⏭️ SKIP: Nomor tidak aktif`, 'warning', `${name} (${phone}) - ${errorMsg}`);
        } else {
          const result = await waService.sendMessage(sk, phone, message || '', media, checkResult);
          success = result.success;
          status = success ? 'sent' : 'failed';
          errorMsg = result.error || '';
          
          if (success) {
            addUserLog(req.authUser, `✅ Terkirim${media ? ' (+Gambar)' : ''} ke ${name || checkResult.clean}`, 'success', (message || imageName || '').substring(0, 50));
          } else {
            addUserLog(req.authUser, `❌ Gagal ke ${name || checkResult.clean}`, 'error', errorMsg);
          }
        }
      } catch (e) {
        status = 'failed';
        errorMsg = e.message;
        addUserLog(req.authUser, `❌ Error kirim ke ${name || phone}`, 'error', e.message);
      }
    } else {
      status = 'disconnected';
      errorMsg = 'WhatsApp not connected';
      addUserLog(req.authUser, `❌ WhatsApp tidak terhubung`, 'warning', 'Status: ' + waService.getConnectionStatus(sk));
    }
    
    // Log message (isolated per account)
    const dataStore = loadUserData(req.authUser);
    dataStore.messages = dataStore.messages || [];
    const loggedMsg = media ? `[Gambar: ${media.filename}]${message ? '\n' + message : ''}` : message;
    dataStore.messages.push({
      id: Date.now(),
      phone: cleanPhone || phone,
      name: name || 'Unknown',
      message: loggedMsg,
      hasImage: Boolean(media),
      sentBy: req.authUser?.username || 'admin',
      status,
      error: errorMsg,
      notRegistered,
      sentAt: new Date().toISOString()
    });
    
    if (dataStore.messages.length > 500) {
      dataStore.messages = dataStore.messages.slice(-500);
    }
    
    saveUserData(req.authUser, dataStore);
    
    res.json({ success, status, phone: cleanPhone || phone, error: errorMsg, notRegistered });
  } catch (err) {
    addLog(`❌ Server error`, 'error', err.message);
    res.status(500).json({ error: err.message, success: false });
  }
});

// Export report to Excel (.xlsx)
app.get('/api/export-excel', (req, res) => {
  try {
    const tab = String(req.query.tab || 'all').toLowerCase();
    const dataStore = loadUserData(req.authUser);
    const scoped = scopeDataForUser(dataStore, req.authUser);
    const debitur = scoped.debitur;
    const leads = scoped.leads;
    let messages = dataStore.messages || [];
    if (req.authUser && req.authUser.role === 'operator') {
      messages = messages.filter(m => !m.sentBy || m.sentBy === req.authUser.username);
    }

    const now = new Date();
    const today = now.getDate();
    const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const dayDiff = jt => { let df = jt - today; if (df < -(dim / 2)) df += dim; return df; };

    const mapDebitur = rows => rows.map((d, i) => ({
      No: i + 1,
      Nama: d.nama || '-',
      'No HP': d.CU_HPNO || d.nomor || '-',
      Rekening: d.acctno || '-',
      Produk: d.produk || '-',
      Angsuran: Number(d.angsuran || 0),
      'Total Tunggakan': Number(d.total_tgg || 0),
      'Hari Tunggak': Number(d.hr_tgg || 0),
      KOL: d.kol_Is || '-',
      'Tgl JT': d.tgl_jt_angs || '-',
      'Saldo AGF': Number(d.Saldo_AGF1 || 0),
      'Kecukupan Saldo': d.Kecukupan_Saldo || '-',
      'Easy Coll': d.Easy_Coll || '-',
      Pengelola: d.nama_mks || '-'
    }));

    const mapLeads = rows => rows.map((l, i) => ({
      No: i + 1,
      'Nama Debitur': l['Nama Debitur'] || '-',
      'No HP': l['No HP'] || '-',
      'Kode Unit': l['Kode Unit'] || '-',
      'Nama Unit': l['Nama Unit'] || '-',
      Produk: l['prod_1'] || l['Leads Group'] || '-',
      Eligible: l['Eligible_1'] || '-',
      'Max Limit': Number(l['Max Limit Eligible_1'] || 0),
      Pengelola: l['PENGELOLA'] || l.nama_mks || '-',
      Tindakan: l['Tindakan'] || '-'
    }));

    const mapRiwayat = rows => rows.slice().reverse().map((m, i) => ({
      No: i + 1,
      Waktu: m.sentAt ? new Date(m.sentAt).toLocaleString('id-ID') : '-',
      Nama: m.name || '-',
      'No HP': m.phone || '-',
      Status: m.status === 'sent' ? 'Terkirim' : m.status === 'not_registered' ? 'Tidak Aktif' : m.status || '-',
      Pesan: m.message || ''
    }));

    const wb = XLSX.utils.book_new();
    const addSheet = (rows, sheetName) => {
      const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Tidak ada data' }]);
      XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    };

    if (tab === 'hariini') {
      addSheet(mapDebitur(debitur.filter(d => parseInt(d.tgl_jt_angs) === today)), 'JT Hari Ini');
    } else if (tab === 'jatuhtemro') {
      addSheet(mapDebitur(debitur.filter(d => { const df = dayDiff(parseInt(d.tgl_jt_angs)); return df >= 1 && df <= 3; })), 'JT H+3');
    } else if (tab === 'overdue') {
      addSheet(mapDebitur(debitur.filter(d => (parseInt(d.hr_tgg) || 0) > 0)), 'Overdue');
    } else if (tab === 'sulit') {
      addSheet(mapDebitur(debitur.filter(d => d.Kecukupan_Saldo === 'Saldo Kurang')), 'Sulit Koleksi');
    } else if (tab === 'leads') {
      addSheet(mapLeads(leads), 'Leads');
    } else if (tab === 'riwayat') {
      addSheet(mapRiwayat(messages), 'Riwayat Pesan');
    } else {
      addSheet(mapDebitur(debitur), 'Semua Debitur');
      addSheet(mapDebitur(debitur.filter(d => parseInt(d.tgl_jt_angs) === today)), 'JT Hari Ini');
      addSheet(mapDebitur(debitur.filter(d => (parseInt(d.hr_tgg) || 0) > 0)), 'Overdue');
      addSheet(mapDebitur(debitur.filter(d => d.Kecukupan_Saldo === 'Saldo Kurang')), 'Sulit Koleksi');
      addSheet(mapLeads(leads), 'Leads');
      addSheet(mapRiwayat(messages), 'Riwayat Pesan');
    }

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const dateStr = now.toISOString().slice(0, 10);
    const filename = `Remindo_${tab}_${dateStr}.xlsx`;
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get stored debitur + leads (isolated per account)
app.get('/api/database', (req, res) => {
  try {
    const dataStore = loadUserData(req.authUser);
    const scoped = scopeDataForUser(dataStore, req.authUser);
    res.json({
      debitur: scoped.debitur,
      leads: scoped.leads
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reset WhatsApp connection (isolated: resets ONLY current logged-in user's WhatsApp)
app.post('/api/reset-whatsapp', async (req, res) => {
  try {
    const sk = getSessionKey(req.authUser);
    const success = await waService.resetWhatsApp(sk);
    res.json({ success, message: success ? 'WhatsApp reset & generating new QR' : 'Reset failed' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get current database stats (isolated per account)
app.get('/api/database-stats', (req, res) => {
  try {
    const dataStore = loadUserData(req.authUser);
    const { debitur, leads } = scopeDataForUser(dataStore, req.authUser);
    
    const overdue = debitur.filter(d => parseInt(d.hr_tgg) > 0).length;
    const sulit = debitur.filter(d => d.Kecukupan_Saldo === 'Saldo Kurang').length;
    const leadsNoConsent = leads.filter(l => !l.Consent || l.Consent.includes('Belum')).length;
    
    res.json({
      totalDebitur: debitur.length,
      totalLeads: leads.length,
      overdue,
      sulitKoleksi: sulit,
      leadsNoConsent
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Parse Excel/CSV for Broadcast (auto-detects structured columns like Nama/Tagihan/Custom + plain number lists)
app.post('/api/parse-broadcast-excel', (req, res) => {
  try {
    if (!req.files || !req.files.file) {
      return res.status(400).json({ error: 'File Excel tidak ditemukan' });
    }
    const wb = XLSX.read(req.files.file.data, { type: 'buffer' });
    const seen = new Set();
    const phones = [];
    const parsedRows = [];
    let columns = [];
    let allColumns = [];
    let detectedPhoneCol = '';
    const rawRows = [];

    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const matrix = firstSheet ? XLSX.utils.sheet_to_json(firstSheet, { header: 1, raw: false, defval: '' }) : [];

    // Try structured table detection (row 0 = text headers, row 1+ = data)
    let structured = false;
    if (matrix.length >= 2 && Array.isArray(matrix[0])) {
      const hdrs = matrix[0].map(c => String(c ?? '').trim());
      const headerLooksText = hdrs.some(h => h && !isLikelyPhone(h) && /[a-zA-Z]/.test(h));
      if (headerLooksText) {
        allColumns = hdrs.filter(Boolean);
        for (let r = 1; r < matrix.length; r++) {
          const row = matrix[r];
          if (!Array.isArray(row) || row.every(c => String(c ?? '').trim() === '')) continue;
          const obj = {};
          for (let c = 0; c < hdrs.length; c++) {
            if (hdrs[c]) obj[hdrs[c]] = String(row[c] ?? '').trim();
          }
          rawRows.push(obj);
        }

        // Find phone column by header name or data match
        let phoneCol = hdrs.findIndex(h => /\b(no\s*hp|hp|wa|whatsapp|telp|telepon|phone|nomor|no_hp)\b/i.test(h));
        if (phoneCol < 0) {
          const sample = matrix.slice(1, Math.min(matrix.length, 21));
          let bestScore = 0;
          for (let c = 0; c < hdrs.length; c++) {
            const score = sample.filter(r => isLikelyPhone(r[c])).length;
            if (score > bestScore) { bestScore = score; phoneCol = c; }
          }
          if (bestScore === 0) phoneCol = -1;
        }
        if (phoneCol >= 0) {
          structured = true;
          detectedPhoneCol = hdrs[phoneCol] || '';
          columns = hdrs.map((h, i) => ({ h, i })).filter(x => x.i !== phoneCol && x.h).map(x => x.h);
          for (let r = 1; r < matrix.length; r++) {
            const row = matrix[r];
            if (!Array.isArray(row)) continue;
            const phone = waService.formatPhone(row[phoneCol]);
            if (!phone || phone.length < 9 || phone.length > 15) continue;
            const data = {};
            for (let c = 0; c < hdrs.length; c++) {
              if (c !== phoneCol && hdrs[c]) data[hdrs[c]] = String(row[c] ?? '').trim();
            }
            if (!seen.has(phone)) {
              seen.add(phone);
              phones.push(phone);
              parsedRows.push({ phone, data });
            }
          }
        }
      }
    }

    // Fallback: plain list of numbers (downward or comma-separated across all sheets)
    if (!structured || !phones.length) {
      for (const sheetName of wb.SheetNames) {
        const ws = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
        for (const row of rows) {
          if (!Array.isArray(row)) continue;
          for (const cell of row) {
            const parts = String(cell ?? '').split(/[\n,;|\s]+/);
            for (const part of parts) {
              let digits = part.replace(/\D/g, '');
              if (digits.length < 9 || digits.length > 15) continue;
              if (digits.startsWith('0')) digits = '62' + digits.slice(1);
              else if (digits.startsWith('8')) digits = '62' + digits;
              if (!seen.has(digits)) {
                seen.add(digits);
                phones.push(digits);
              }
            }
          }
        }
      }
    }

    res.json({ success: true, phones, count: phones.length, columns, rows: parsedRows, allColumns, detectedPhoneCol, rawRows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});