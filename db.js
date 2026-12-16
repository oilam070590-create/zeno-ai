const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { DATA_DIR } = require('./services/storage');

const DB_PATH = path.join(DATA_DIR, 'database.db');
const db = new DatabaseSync(DB_PATH);

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();

db.exec('PRAGMA busy_timeout = 5000;');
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

  CREATE TABLE IF NOT EXISTS ai_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mode TEXT NOT NULL,
    models_json TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    legacy_message_id INTEGER UNIQUE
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

function transaction(work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function addColumns(table, columns) {
  const existing = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name));
  for (const [name, type] of Object.entries(columns)) {
    if (!existing.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
  }
  return existing;
}

transaction(() => {
  addColumns('users', {
    role: "TEXT NOT NULL DEFAULT 'user'",
    oauth_provider: 'TEXT',
    oauth_id: 'TEXT',
    mode: "TEXT NOT NULL DEFAULT 'general_chat'",
    model_used: 'TEXT'
  });
  const old = addColumns('messages', {
    file_url: 'TEXT',
    file_name: 'TEXT',
    file_type: 'TEXT',
    mode: "TEXT NOT NULL DEFAULT 'general_chat'",
    model_used: 'TEXT',
    reply_json: 'TEXT'
  });
  if (!old.has('mode')) {
    db.exec(`
      UPDATE messages AS m
      SET mode = CASE
        WHEN m.image_url IS NOT NULL THEN 'visual_aid'
        WHEN m.file_type IN ('docx','pptx','xlsx') THEN m.file_type
        WHEN m.role = 'user' AND m.content LIKE '[Create DOCX]%' THEN 'docx'
        WHEN m.role = 'user' AND m.content LIKE '[Create PPTX]%' THEN 'pptx'
        WHEN m.role = 'user' AND m.content LIKE '[Create XLSX]%' THEN 'xlsx'
        ELSE COALESCE((
          SELECT CASE c.mode WHEN 'image' THEN 'visual_aid' WHEN 'chat' THEN 'general_chat' ELSE c.mode END
          FROM chats c WHERE c.id = m.chat_id
        ), 'general_chat')
      END
    `);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_migrations (name TEXT PRIMARY KEY);
    INSERT OR IGNORE INTO ai_usage (mode, models_json, legacy_message_id)
    SELECT mode, CASE
      WHEN model_used = 'Gemini 2.5 Flash vs GPT-5 nano' THEN json_array('Gemini 2.5 Flash', 'GPT-5 nano')
      WHEN NULLIF(model_used, '') IS NOT NULL THEN json_array(model_used)
      ELSE '[]' END, id
    FROM messages
    WHERE role = 'assistant' AND NOT EXISTS (
      SELECT 1 FROM app_migrations WHERE name = 'ai_usage_v1'
    );
    INSERT OR IGNORE INTO app_migrations VALUES ('ai_usage_v1');
  `);
  if (ADMIN_EMAIL) {
    db.prepare("UPDATE users SET role = 'admin' WHERE LOWER(email) = ? AND COALESCE(oauth_provider, '') != 'demo'").run(ADMIN_EMAIL);
  }
  db.prepare("UPDATE users SET role = 'user' WHERE LOWER(email) != ? AND role = 'admin'").run(ADMIN_EMAIL);
});

const DEFAULT_PLANS = [
  {
    id: 'free',
    name: 'Free',
    priceUzs: 0,
    priceLabel: '0 UZS',
    period: 'starter',
    credits: 10,
    unlimited: false,
    maxResolution: 768,
    steps: 4,
    qualityLabel: 'HD Quality (768px)',
    badge: 'Start',
    sortOrder: 0,
    features: [
      '10 free AI study visuals',
      'General Chat, Study Coach & Scam Guard modes',
      'Zeno Flash and Zeno Nano model selection',
      'Saved SQLite chat history & visual gallery'
    ]
  },
  {
    id: 'plus',
    name: 'Plus',
    priceUzs: 49000,
    priceLabel: '49,000 UZS',
    period: 'month',
    credits: 100,
    unlimited: false,
    maxResolution: 1024,
    steps: 4,
    qualityLabel: 'Full HD (1024px)',
    badge: 'Popular',
    sortOrder: 1,
    features: [
      '100 Full HD visuals / month',
      'Zeno Visual image generation',
      'Compare Zeno Flash and Zeno Nano',
      'DOCX, PPTX & Excel study document export'
    ]
  },
  {
    id: 'pro',
    name: 'Pro',
    priceUzs: 129000,
    priceLabel: '129,000 UZS',
    period: 'month',
    credits: 400,
    unlimited: false,
    maxResolution: 1024,
    steps: 6,
    qualityLabel: 'Ultra HD (1024px • 6x)',
    badge: 'Best Value',
    sortOrder: 2,
    features: [
      '400 Ultra HD study visuals / month',
      'Zeno Visual study illustrations',
      '6-step deep render & all aspect ratios',
      'Unlimited DOCX, PPTX & Excel exports + file analysis'
    ]
  },
  {
    id: 'ultra',
    name: 'Ultra',
    priceUzs: 249000,
    priceLabel: '249,000 UZS',
    period: 'month',
    credits: 999999,
    unlimited: true,
    maxResolution: 1280,
    steps: 8,
    qualityLabel: 'Ultra HD (1280px)',
    badge: 'VIP',
    sortOrder: 3,
    features: [
      'Unlimited visuals & AI coaching',
      'Zeno Flash and Zeno Nano comparison',
      'Zeno Visual images up to 1280px',
      'Word, PowerPoint and Excel exports'
    ]
  }
];

function formatUzs(amount) {
  return `${Number(amount).toLocaleString('en-US')} UZS`;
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
  for (const plan of DEFAULT_PLANS) {
    const existing = db.prepare('SELECT name, features_json, quality_label FROM plans WHERE id = ?').get(plan.id);
    if (existing && /Astra 6|Opus 4.5|Zeno Imagen|Zeno Face|FLUX|rasm|bepul|oyiga|cheksiz/i.test(Object.values(existing).join(' '))) {
      db.prepare('UPDATE plans SET name = ?, period = ?, features_json = ?, quality_label = ? WHERE id = ?').run(
        plan.name, plan.period, JSON.stringify(plan.features), plan.qualityLabel, plan.id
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
    priceLabel: formatUzs(row.price_uzs),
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
  if (!current) throw new Error('Plan not found');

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
  return db.prepare('SELECT id, username, email, plan, credits, role, mode, model_used, oauth_provider, created_at FROM users WHERE id = ?').get(id) || null;
}

function createDemoUser() {
  const now = new Date().toISOString();
  const suffix = crypto.randomBytes(8).toString('hex');
  const username = `guest_${suffix}`;
  const email = `${username}@demo.zeno.ai`;
  const unguessableHash = `demo:${crypto.randomBytes(24).toString('hex')}`;
  const info = db.prepare(`
    INSERT INTO users (username, email, password_hash, plan, credits, role, mode, oauth_provider, created_at)
    VALUES (?, ?, ?, 'free', 15, 'user', 'study_coach', 'demo', ?)
  `).run(username, email, unguessableHash, now);
  return getUserById(info.lastInsertRowid);
}

function getUserByIdentifier(identifier) {
  const normalized = identifier.trim().toLowerCase();
  return db.prepare(`
    SELECT id, username, email, password_hash, plan, credits, role, mode, model_used, oauth_provider, created_at
    FROM users
    WHERE LOWER(email) = ? OR LOWER(username) = ?
  `).get(normalized, normalized) || null;
}

function findOrCreateOAuthUser({ provider, providerId, email, suggestedUsername }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error('This account has no verified email address');
  }

  const known = db.prepare('SELECT id FROM users WHERE oauth_provider = ? AND oauth_id = ?').get(provider, String(providerId));
  if (known) return { user: getUserById(known.id), isNew: false };
  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(normalizedEmail);
  if (existing) {
    const record = getUserById(existing.id);
    if (!record.oauth_provider) {
      db.prepare('UPDATE users SET oauth_provider = ?, oauth_id = ? WHERE id = ?').run(provider, String(providerId), record.id);
    } else if (record.oauth_provider === provider || record.oauth_provider === 'demo') {
      throw new Error('This account is linked to a different identity.');
    }
    return { user: getUserById(record.id), isNew: false };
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
    SELECT u.id, u.username, u.email, u.plan, u.credits, u.role, u.mode, u.model_used, u.oauth_provider, u.created_at, s.expires_at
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
    SELECT id, chat_id, role, content, enhanced_prompt, image_url, file_url, file_name, file_type, mode, model_used, quality, aspect_ratio, reply_json, created_at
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
  mode = 'general_chat',
  modelUsed = null,
  quality = null,
  aspectRatio = null,
  details = null
}) {
  const now = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO messages (chat_id, role, content, enhanced_prompt, image_url, file_url, file_name, file_type, mode, model_used, quality, aspect_ratio, reply_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(chatId, role, content, enhancedPrompt, imageUrl, fileUrl, fileName, fileType, mode, modelUsed, quality, aspectRatio, details ? JSON.stringify(details) : null, now);
  return db.prepare('SELECT * FROM messages WHERE id = ?').get(info.lastInsertRowid);
}

function reserveVisualCredit(userId) {
  return db.prepare('UPDATE users SET credits = credits - 1 WHERE id = ? AND credits > 0').run(userId).changes > 0;
}

function restoreVisualCredit(userId) {
  db.prepare('UPDATE users SET credits = credits + 1 WHERE id = ?').run(userId);
}

function recordUsage(mode, models, demo) {
  db.prepare('INSERT INTO ai_usage (mode, models_json, is_demo) VALUES (?, ?, ?)').run(mode, JSON.stringify(models), demo ? 1 : 0);
}

function saveExchange({ chatId, userId, title, userMessage, assistantMessage, models, demo }) {
  return transaction(() => {
    const userReply = addMessage({ ...userMessage, chatId, role: 'user' });
    const assistantReply = addMessage({ ...assistantMessage, chatId, role: 'assistant' });
    const { mode, modelUsed } = assistantMessage;
    db.prepare('UPDATE users SET mode = ?, model_used = ? WHERE id = ?').run(mode, modelUsed, userId);
    recordUsage(mode, models, demo);
    updateChatTimestamp(chatId, title);
    return { userMessage: userReply, assistantMessage: assistantReply, user: getUserById(userId) };
  });
}

function ownsGeneratedFile(userId, url) {
  return Boolean(db.prepare(`
    SELECT 1 FROM messages m JOIN chats c ON m.chat_id = c.id
    WHERE c.user_id = ? AND (m.image_url = ? OR m.file_url = ?)
  `).get(userId, url, url));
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
  if (!plan) throw new Error(`Unknown plan.`);
  const user = getUserByIdentifier(identifier);
  if (!user) throw new Error(`User not found: ${identifier}`);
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
    throw new Error("Choose User or Moderator.");
  }
  const user = getUserByIdentifier(identifier);
  if (!user) throw new Error(`User not found: ${identifier}`);
  if (user.email.toLowerCase() === ADMIN_EMAIL) {
    throw new Error("The administrator role cannot be changed.");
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
    SELECT id, username, email, plan, credits, role, mode, model_used, oauth_provider, created_at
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
  if (!reqRow) throw new Error("Request not found");
  if (!['approved', 'rejected', 'pending'].includes(status)) {
    throw new Error("Invalid request status.");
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
  const totalRequests = db.prepare("SELECT COUNT(*) AS cnt FROM ai_usage").get().cnt;
  const demoRequests = db.prepare("SELECT COUNT(*) AS cnt FROM ai_usage WHERE is_demo = 1").get().cnt;
  const totalImages = db.prepare('SELECT COUNT(*) AS cnt FROM messages WHERE image_url IS NOT NULL').get().cnt;
  const pendingRequests = db.prepare("SELECT COUNT(*) AS cnt FROM plan_requests WHERE status = 'pending'").get().cnt;
  const modeBreakdown = db.prepare(`
    SELECT mode, COUNT(*) AS cnt FROM ai_usage GROUP BY mode ORDER BY cnt DESC, mode
  `).all();
  const modelRows = db.prepare(`
    SELECT model.value AS model, COUNT(*) AS cnt
    FROM ai_usage, json_each(ai_usage.models_json) AS model
    GROUP BY model.value ORDER BY cnt DESC, model.value
  `).all();
  const totalModelCalls = modelRows.reduce((sum, row) => sum + row.cnt, 0);
  return {
    totalUsers, totalModerators, totalRequests, demoRequests, totalImages, pendingRequests,
    mostUsedMode: modeBreakdown[0]?.mode || null,
    modeBreakdown,
    modelBreakdown: modelRows.map(({ model, cnt }) => ({
      model, count: cnt, percent: Math.round(cnt / totalModelCalls * 1000) / 10
    }))
  };
}

module.exports = {
  db,
  ADMIN_EMAIL,
  getAllPlans,
  getPlanById,
  updatePlanConfig,
  verifyPassword,
  createUser,
  createDemoUser,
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
  reserveVisualCredit,
  restoreVisualCredit,
  recordUsage,
  saveExchange,
  ownsGeneratedFile,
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
