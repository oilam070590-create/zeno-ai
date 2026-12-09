const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = path.join(__dirname, 'database.db');
const db = new DatabaseSync(DB_PATH);

const ADMIN_EMAIL = 'furqatov74@gmail.com';

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'free',
    credits INTEGER NOT NULL DEFAULT 5,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'image',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    enhanced_prompt TEXT,
    image_url TEXT,
    file_url TEXT,
    file_name TEXT,
    file_type TEXT,
    model_used TEXT,
    quality TEXT,
    aspect_ratio TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS plan_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id TEXT NOT NULL,
    amount_uzs INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    price_uzs INTEGER NOT NULL,
    price_label TEXT NOT NULL,
    period TEXT NOT NULL,
    credits INTEGER NOT NULL,
    unlimited INTEGER NOT NULL DEFAULT 0,
    max_resolution INTEGER NOT NULL,
    steps INTEGER NOT NULL,
    quality_label TEXT NOT NULL,
    badge TEXT NOT NULL,
    features_json TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );
`);

// Safe migration if users or messages tables existed before new columns
const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
if (!userCols.includes('role')) {
  db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';");
}
if (!userCols.includes('oauth_provider')) {
  db.exec('ALTER TABLE users ADD COLUMN oauth_provider TEXT;');
  db.exec('ALTER TABLE users ADD COLUMN oauth_id TEXT;');
}
const msgCols = db.prepare('PRAGMA table_info(messages)').all().map((c) => c.name);
if (!msgCols.includes('file_url')) {
  db.exec('ALTER TABLE messages ADD COLUMN file_url TEXT;');
  db.exec('ALTER TABLE messages ADD COLUMN file_name TEXT;');
  db.exec('ALTER TABLE messages ADD COLUMN file_type TEXT;');
}

// Enforce exact admin role rule for furqatov74@gmail.com
db.prepare("UPDATE users SET role = 'admin' WHERE LOWER(email) = ?").run(ADMIN_EMAIL);
db.prepare("UPDATE users SET role = 'user' WHERE LOWER(email) != ? AND role = 'admin'").run(ADMIN_EMAIL);

const DEFAULT_PLANS = [
  {
    id: 'free',
    name: 'Bepul',
    priceUzs: 0,
    priceLabel: "0 so'm",
    period: 'boshlang‘ich',
    credits: 5,
    unlimited: false,
    maxResolution: 768,
    steps: 4,
    qualityLabel: 'HD Sifat (768px)',
    badge: 'Start',
    sortOrder: 0,
    features: [
      '5 ta bepul rasm yaratish',
      'Zeno 3.8 Flash AI suhbat va Gemini Imagen + FLUX',
      'HD 768px tiniq sifat',
      'Chatlar va fayllar bazada saqlanadi'
    ]
  },
  {
    id: 'plus',
    name: 'Plus',
    priceUzs: 49000,
    priceLabel: "49 000 so'm",
    period: 'oyiga',
    credits: 100,
    unlimited: false,
    maxResolution: 1024,
    steps: 4,
    qualityLabel: 'Full HD (1024px)',
    badge: 'Ommabop',
    sortOrder: 1,
    features: [
      '100 ta yuqori sifatli rasm / oy',
      'Zeno 3.8 Flash + Opus 4.5 modellari',
      'Hugging Face + Gemini Imagen kuchaytirilgan rasm',
      'DOCX, PPTX, Excel hujjat yaratish va yuklash'
    ]
  },
  {
    id: 'pro',
    name: 'Pro',
    priceUzs: 129000,
    priceLabel: "129 000 so'm",
    period: 'oyiga',
    credits: 400,
    unlimited: false,
    maxResolution: 1024,
    steps: 6,
    qualityLabel: 'Ultra HD (1024px • 6x)',
    badge: 'Tavsiya',
    sortOrder: 2,
    features: [
      '400 ta Ultra HD rasm / oy',
      'Opus 4.5 Pro + Hugging Face & Gemini Imagen birgalikda',
      '6 bosqichli chuqur render va barcha nisbatlar',
      'Cheksiz DOCX, PPTX, Excel eksport va fayl tahlili'
    ]
  },
  {
    id: 'ultra',
    name: 'Ultra',
    priceUzs: 249000,
    priceLabel: "249 000 so'm",
    period: 'oyiga',
    credits: 999999,
    unlimited: true,
    maxResolution: 1280,
    steps: 8,
    qualityLabel: 'Astra 6 Ultra (1280px • 8x)',
    badge: 'VIP',
    sortOrder: 3,
    features: [
      'Cheksiz rasm va AI suhbat imkoniyati',
      'Eksklyuziv Astra 6 flagman modeli (hamma imkoniyatlar)',
      'Maksimal 1280px + Hugging Face & Gemini Imagen sintezi',
      'Cheksiz DOCX, PPTX, Excel yaratish va VIP navbat'
    ]
  }
];

function formatUzs(amount) {
  return `${Number(amount).toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`;
}

// Seed plans if empty, and upgrade legacy low-step free defaults if untouched
const existingPlansCount = db.prepare('SELECT COUNT(*) AS cnt FROM plans').get().cnt;
if (existingPlansCount === 0) {
  const insertPlan = db.prepare(`
    INSERT INTO plans (id, name, price_uzs, price_label, period, credits, unlimited, max_resolution, steps, quality_label, badge, features_json, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of DEFAULT_PLANS) {
    insertPlan.run(
      p.id,
      p.name,
      p.priceUzs,
      p.priceLabel,
      p.period,
      p.credits,
      p.unlimited ? 1 : 0,
      p.maxResolution,
      p.steps,
      p.qualityLabel,
      p.badge,
      JSON.stringify(p.features),
      p.sortOrder
    );
  }
} else {
  // Upgrade old default 512px/2-step free plan and replace legacy GPT-5 Nano label in feature text
  db.prepare("UPDATE plans SET max_resolution = 768, steps = 4, quality_label = 'HD Sifat (768px)' WHERE id = 'free' AND max_resolution = 512 AND steps = 2").run();
  db.prepare("UPDATE plans SET max_resolution = 1024, quality_label = 'Full HD (1024px)' WHERE id = 'plus' AND max_resolution = 768").run();
  for (const p of DEFAULT_PLANS) {
    const existing = db.prepare('SELECT features_json FROM plans WHERE id = ?').get(p.id);
    if (existing && /GPT-5 Nano|FLUX generatsiya|4K Daraja/i.test(existing.features_json)) {
      db.prepare('UPDATE plans SET features_json = ?, quality_label = ? WHERE id = ?').run(
        JSON.stringify(p.features),
        p.qualityLabel,
        p.id
      );
    }
  }
}

function rowToPlan(row) {
  if (!row) return null;
  let features = [];
  try {
    features = JSON.parse(row.features_json || '[]');
  } catch {
    features = [];
  }
  return {
    id: row.id,
    name: row.name,
    priceUzs: row.price_uzs,
    priceLabel: row.price_label,
    period: row.period,
    credits: row.credits,
    unlimited: Boolean(row.unlimited),
    maxResolution: row.max_resolution,
    steps: row.steps,
    qualityLabel: row.quality_label,
    badge: row.badge,
    features,
    sortOrder: row.sort_order
  };
}

function getAllPlans() {
  return db.prepare('SELECT * FROM plans ORDER BY sort_order ASC').all().map(rowToPlan);
}

function getPlanById(planId) {
  const row = db.prepare('SELECT * FROM plans WHERE id = ?').get(planId);
  return rowToPlan(row);
}

function updatePlanConfig(planId, updates) {
  const current = getPlanById(planId);
  if (!current) throw new Error('Tarif topilmadi');

  const priceUzs = updates.priceUzs !== undefined ? Math.max(0, Math.round(Number(updates.priceUzs))) : current.priceUzs;
  const priceLabel = updates.priceUzs !== undefined ? formatUzs(priceUzs) : current.priceLabel;
  const credits = updates.credits !== undefined ? Math.max(0, Math.round(Number(updates.credits))) : current.credits;
  const unlimited = updates.unlimited !== undefined ? (updates.unlimited ? 1 : 0) : (current.unlimited ? 1 : 0);
  const maxResolution = updates.maxResolution !== undefined
    ? Math.max(256, Math.min(2048, Math.round(Number(updates.maxResolution))))
    : current.maxResolution;
  const steps = updates.steps !== undefined
    ? Math.max(1, Math.min(16, Math.round(Number(updates.steps))))
    : current.steps;
  const qualityLabel = updates.qualityLabel ? String(updates.qualityLabel).trim() : current.qualityLabel;
  const features = Array.isArray(updates.features) ? updates.features.filter(Boolean) : current.features;

  db.prepare(`
    UPDATE plans
    SET price_uzs = ?, price_label = ?, credits = ?, unlimited = ?, max_resolution = ?, steps = ?, quality_label = ?, features_json = ?
    WHERE id = ?
  `).run(priceUzs, priceLabel, credits, unlimited, maxResolution, steps, qualityLabel, JSON.stringify(features), planId);

  return getPlanById(planId);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  const [salt, originalHex] = String(stored).split(':');
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function createUser({ username, email, password }) {
  const now = new Date().toISOString();
  const normalizedEmail = email.trim().toLowerCase();
  const role = normalizedEmail === ADMIN_EMAIL ? 'admin' : 'user';
  const freePlan = getPlanById('free');
  const initialCredits = freePlan ? freePlan.credits : 5;
  const passwordHash = hashPassword(password);

  const info = db.prepare(`
    INSERT INTO users (username, email, password_hash, plan, credits, role, created_at)
    VALUES (?, ?, ?, 'free', ?, ?, ?)
  `).run(username.trim(), normalizedEmail, passwordHash, initialCredits, role, now);

  return getUserById(info.lastInsertRowid);
}

function getUserById(id) {
  return db.prepare('SELECT id, username, email, plan, credits, role, created_at FROM users WHERE id = ?').get(id) || null;
}

function getUserByIdentifier(identifier) {
  const normalized = identifier.trim().toLowerCase();
  return db.prepare(`
    SELECT id, username, email, password_hash, plan, credits, role, created_at
    FROM users
    WHERE LOWER(email) = ? OR LOWER(username) = ?
  `).get(normalized, normalized) || null;
}

function findOrCreateOAuthUser({ provider, providerId, email, suggestedUsername }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error('OAuth hisobingizda email manzili topilmadi');
  }

  let existing = db.prepare('SELECT id, username, email, plan, credits, role, created_at FROM users WHERE LOWER(email) = ?').get(normalizedEmail);
  if (existing) {
    if (normalizedEmail === ADMIN_EMAIL && existing.role !== 'admin') {
      db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(existing.id);
      existing.role = 'admin';
    }
    return { user: existing, isNew: false };
  }

  const baseName = String(suggestedUsername || normalizedEmail.split('@')[0])
    .replace(/[^a-zA-Z0-9_.-]/g, '_')
    .slice(0, 22) || 'zeno_user';
  let candidate = baseName.length >= 3 ? baseName : `user_${baseName}`;
  while (db.prepare('SELECT 1 FROM users WHERE LOWER(username) = ?').get(candidate.toLowerCase())) {
    candidate = `${baseName.slice(0, 18)}_${crypto.randomBytes(2).toString('hex')}`;
  }

  const now = new Date().toISOString();
  const role = normalizedEmail === ADMIN_EMAIL ? 'admin' : 'user';
  const freePlan = getPlanById('free');
  const initialCredits = freePlan ? freePlan.credits : 5;
  const unguessableHash = `oauth:${crypto.randomBytes(24).toString('hex')}`;

  const info = db.prepare(`
    INSERT INTO users (username, email, password_hash, plan, credits, role, oauth_provider, oauth_id, created_at)
    VALUES (?, ?, ?, 'free', ?, ?, ?, ?, ?)
  `).run(candidate, normalizedEmail, unguessableHash, initialCredits, role, provider, String(providerId || ''), now);

  return { user: getUserById(info.lastInsertRowid), isNew: true };
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`
    INSERT INTO sessions (token, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(token, userId, expiresAt, now.toISOString());
  return token;
}

function getUserBySession(token) {
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.username, u.email, u.plan, u.credits, u.role, u.created_at, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  const { expires_at, ...user } = row;
  // Ensure strict admin rule on read
  if (user.email.toLowerCase() === ADMIN_EMAIL && user.role !== 'admin') {
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(user.id);
    user.role = 'admin';
  }
  return user;
}

function deleteSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

function listChats(userId) {
  return db.prepare(`
    SELECT c.id, c.title, c.mode, c.created_at, c.updated_at,
      (SELECT COUNT(*) FROM messages m WHERE m.chat_id = c.id) AS message_count,
      (SELECT m.image_url FROM messages m WHERE m.chat_id = c.id AND m.image_url IS NOT NULL ORDER BY m.id DESC LIMIT 1) AS last_image_url
    FROM chats c
    WHERE c.user_id = ?
    ORDER BY c.updated_at DESC, c.id DESC
  `).all(userId);
}

function createChat(userId, title, mode = 'image') {
  const now = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO chats (user_id, title, mode, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, title, mode, now, now);
  return db.prepare('SELECT * FROM chats WHERE id = ?').get(info.lastInsertRowid);
}

function getChatForUser(chatId, userId) {
  return db.prepare('SELECT * FROM chats WHERE id = ? AND user_id = ?').get(chatId, userId) || null;
}

function updateChatTimestamp(chatId, newTitle) {
  const now = new Date().toISOString();
  if (newTitle) {
    db.prepare('UPDATE chats SET title = ?, updated_at = ? WHERE id = ?').run(newTitle, now, chatId);
  } else {
    db.prepare('UPDATE chats SET updated_at = ? WHERE id = ?').run(now, chatId);
  }
}

function deleteChatForUser(chatId, userId) {
  const info = db.prepare('DELETE FROM chats WHERE id = ? AND user_id = ?').run(chatId, userId);
  return info.changes > 0;
}

function getMessages(chatId) {
  return db.prepare(`
    SELECT id, chat_id, role, content, enhanced_prompt, image_url, file_url, file_name, file_type, model_used, quality, aspect_ratio, created_at
    FROM messages
    WHERE chat_id = ?
    ORDER BY id ASC
  `).all(chatId);
}

function addMessage({
  chatId,
  role,
  content,
  enhancedPrompt = null,
  imageUrl = null,
  fileUrl = null,
  fileName = null,
  fileType = null,
  modelUsed = null,
  quality = null,
  aspectRatio = null
}) {
  const now = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO messages (chat_id, role, content, enhanced_prompt, image_url, file_url, file_name, file_type, model_used, quality, aspect_ratio, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(chatId, role, content, enhancedPrompt, imageUrl, fileUrl, fileName, fileType, modelUsed, quality, aspectRatio, now);
  return db.prepare('SELECT * FROM messages WHERE id = ?').get(info.lastInsertRowid);
}

function decrementUserCredit(userId) {
  db.prepare('UPDATE users SET credits = MAX(0, credits - 1) WHERE id = ?').run(userId);
  return getUserById(userId);
}

function createPlanRequest(userId, planId, amountUzs) {
  const now = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO plan_requests (user_id, plan_id, amount_uzs, status, created_at)
    VALUES (?, ?, ?, 'pending', ?)
  `).run(userId, planId, amountUzs, now);
  return db.prepare('SELECT * FROM plan_requests WHERE id = ?').get(info.lastInsertRowid);
}

function listPlanRequests(userId) {
  return db.prepare(`
    SELECT id, plan_id, amount_uzs, status, created_at
    FROM plan_requests
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 10
  `).all(userId);
}

function listUserGallery(userId) {
  return db.prepare(`
    SELECT m.id, m.chat_id, m.content, m.enhanced_prompt, m.image_url, m.quality, m.aspect_ratio, m.created_at
    FROM messages m
    JOIN chats c ON c.id = m.chat_id
    WHERE c.user_id = ? AND m.image_url IS NOT NULL
    ORDER BY m.id DESC
    LIMIT 48
  `).all(userId);
}

function setUserPlan(identifier, planId, customCredits) {
  const plan = getPlanById(planId);
  if (!plan) throw new Error(`Noma'lum tarif: ${planId}`);
  const user = getUserByIdentifier(identifier);
  if (!user) throw new Error(`Foydalanuvchi topilmadi: ${identifier}`);
  const creditsToSet = customCredits !== undefined && customCredits !== null && customCredits !== ''
    ? Math.max(0, Math.round(Number(customCredits)))
    : plan.credits;
  db.prepare('UPDATE users SET plan = ?, credits = ? WHERE id = ?').run(plan.id, creditsToSet, user.id);
  db.prepare(`
    UPDATE plan_requests
    SET status = 'approved'
    WHERE user_id = ? AND plan_id = ? AND status = 'pending'
  `).run(user.id, plan.id);
  return getUserById(user.id);
}

function setUserRole(identifier, role) {
  if (!['user', 'moderator'].includes(role)) {
    throw new Error("Rol faqat 'user' yoki 'moderator' bo'lishi mumkin");
  }
  const user = getUserByIdentifier(identifier);
  if (!user) throw new Error(`Foydalanuvchi topilmadi: ${identifier}`);
  if (user.email.toLowerCase() === ADMIN_EMAIL) {
    throw new Error("Asosiy admin rolini o'zgartirib bo'lmaydi");
  }
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, user.id);
  return getUserById(user.id);
}

function listAllUsers(search = '') {
  const q = `%${search.trim().toLowerCase()}%`;
  if (search.trim()) {
    return db.prepare(`
      SELECT id, username, email, plan, credits, role, created_at
      FROM users
      WHERE LOWER(username) LIKE ? OR LOWER(email) LIKE ?
      ORDER BY id DESC
    `).all(q, q);
  }
  return db.prepare(`
    SELECT id, username, email, plan, credits, role, created_at
    FROM users
    ORDER BY id DESC
  `).all();
}

function listAllPlanRequests() {
  return db.prepare(`
    SELECT pr.id, pr.user_id, pr.plan_id, pr.amount_uzs, pr.status, pr.created_at,
           u.username, u.email, u.plan AS current_plan
    FROM plan_requests pr
    JOIN users u ON u.id = pr.user_id
    ORDER BY CASE WHEN pr.status = 'pending' THEN 0 ELSE 1 END, pr.id DESC
    LIMIT 60
  `).all();
}

function updatePlanRequestStatus(requestId, status) {
  const reqRow = db.prepare('SELECT * FROM plan_requests WHERE id = ?').get(requestId);
  if (!reqRow) throw new Error("So'rov topilmadi");
  if (!['approved', 'rejected', 'pending'].includes(status)) {
    throw new Error("Noto'g'ri holat");
  }
  db.prepare('UPDATE plan_requests SET status = ? WHERE id = ?').run(status, requestId);
  if (status === 'approved') {
    const plan = getPlanById(reqRow.plan_id);
    if (plan) {
      db.prepare('UPDATE users SET plan = ?, credits = ? WHERE id = ?').run(plan.id, plan.credits, reqRow.user_id);
    }
  }
  return db.prepare('SELECT * FROM plan_requests WHERE id = ?').get(requestId);
}

function getAdminStats() {
  const totalUsers = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  const totalModerators = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'moderator'").get().cnt;
  const totalImages = db.prepare('SELECT COUNT(*) AS cnt FROM messages WHERE image_url IS NOT NULL').get().cnt;
  const pendingRequests = db.prepare("SELECT COUNT(*) AS cnt FROM plan_requests WHERE status = 'pending'").get().cnt;
  return { totalUsers, totalModerators, totalImages, pendingRequests };
}

module.exports = {
  db,
  ADMIN_EMAIL,
  getAllPlans,
  getPlanById,
  updatePlanConfig,
  verifyPassword,
  createUser,
  findOrCreateOAuthUser,
  getUserById,
  getUserByIdentifier,
  createSession,
  getUserBySession,
  deleteSession,
  listChats,
  createChat,
  getChatForUser,
  updateChatTimestamp,
  deleteChatForUser,
  getMessages,
  addMessage,
  decrementUserCredit,
  createPlanRequest,
  listPlanRequests,
  listUserGallery,
  setUserPlan,
  setUserRole,
  listAllUsers,
  listAllPlanRequests,
  updatePlanRequestStatus,
  getAdminStats
};
