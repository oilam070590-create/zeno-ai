require('dotenv').config();

const path = require('node:path');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { GENERATED_DIR, LEGACY_GENERATED_DIR } = require('./services/storage');
const express = require('express');
const multer = require('multer');
const {
  ADMIN_EMAIL,
  getAllPlans,
  getPlanById,
  updatePlanConfig,
  verifyPassword,
  createUser,
  createDemoUser,
  findOrCreateOAuthUser,
  getUserByIdentifier,
  createSession,
  getUserBySession,
  deleteSession,
  listChats,
  createChat,
  getChatForUser,
  deleteChatForUser,
  getMessages,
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
} = require('./db');
const {
  ZENO_MODELS,
  AIServiceError,
  zenoModelName,
  chatWithZenoAI,
  enhanceImagePrompt,
  generateImageCombined
} = require('./services/ai');
const { extractTextFromUpload, generateOfficeDocument } = require('./services/documents');

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE = 'halol_session';
const TELEGRAM_ADMIN = (process.env.TELEGRAM_ADMIN_HANDLE || '').replace(/^@/, '');
const botUsername = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '');
const botUrl = process.env.TELEGRAM_BOT_URL || (botUsername ? `https://t.me/${botUsername}` : '');
const TELEGRAM_BOT_URL = /^https:\/\/t\.me\/[A-Za-z0-9_]+\/?$/.test(botUrl) ? botUrl : null;
const TEXT_MODES = ['general_chat', 'study_coach', 'scam_guard'];
const DOCUMENT_MODES = ['docx', 'pptx', 'xlsx'];
const ALL_MODES = [...TEXT_MODES, 'visual_aid', ...DOCUMENT_MODES];
const LANGUAGE_CODES = ['en', 'uz', 'ru'];
const allowDemo = process.env.DEMO_SAMPLE_RESPONSES !== 'false';
const requestsInFlight = new Set();

function normalizeMode(input) {
  if (input === 'image') return 'visual_aid';
  if (input === 'chat') return 'general_chat';
  return ALL_MODES.includes(input) ? input : 'general_chat';
}

function throttle(limit, windowMs, identify) {
  const windows = new Map();
  let nextSweep = Date.now() + windowMs;
  return (req, res, next) => {
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [key, entry] of windows) {
        if (entry.expires <= now) windows.delete(key);
      }
      nextSweep = now + windowMs;
    }
    const key = identify(req);
    let entry = windows.get(key);
    if (!entry || entry.expires <= now) {
      entry = { count: 0, expires: now + windowMs };
      windows.set(key, entry);
    }
    if (entry.count >= limit) {
      res.setHeader('Retry-After', Math.ceil((entry.expires - now) / 1000));
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    entry.count++;
    next();
  };
}

const limitLogins = throttle(12, 60_000, (req) => req.ip);
const limitMessages = throttle(15, 60_000, (req) => req.user.oauth_provider === 'demo' ? req.ip : req.user.id);
const limitBot = throttle(60, 60_000, () => 'bot');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 }
});

app.use(express.json({ limit: '4mb' }));
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = Object.create(null);
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    try {
      cookies[key] = decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      // Ignore malformed cookies.
    }
  }
  return cookies;
}

function cookieOptions(req) {
  return { httpOnly: true, sameSite: 'lax', secure: req.secure || process.env.NODE_ENV === 'production' };
}

function setSessionCookie(req, res, token) {
  const old = parseCookies(req)[SESSION_COOKIE];
  if (old && old !== token) deleteSession(old);
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(req), maxAge: 14 * 86400 * 1000 });
}

function clearSessionCookie(req, res) {
  res.clearCookie(SESSION_COOKIE, cookieOptions(req));
}

function authRequired(req, res, next) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  const user = getUserBySession(token);
  if (!user) {
    return res.status(401).json({ error: 'Please sign in first.' });
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

function staffRequired(req, res, next) {
  authRequired(req, res, () => {
    if (req.user.role !== 'admin' && req.user.role !== 'moderator') {
      return res.status(403).json({ error: 'Only administrators and moderators can access this page.' });
    }
    next();
  });
}

function adminOnly(req, res, next) {
  authRequired(req, res, () => {
    if (req.user.role !== 'admin' || req.user.email.toLowerCase() !== ADMIN_EMAIL) {
      return res.status(403).json({ error: 'Only the administrator can perform this action.' });
    }
    next();
  });
}

function isReservedAdminAddress(email) {
  if (!ADMIN_EMAIL) return false;
  if (email === ADMIN_EMAIL) return true;
  function gmailAddress(value) {
    const [local, domain] = value.split('@');
    if (!['gmail.com', 'googlemail.com'].includes(domain)) return null;
    return local.split('+')[0].replace(/\./g, '');
  }
  const admin = gmailAddress(ADMIN_EMAIL);
  return Boolean(admin) && gmailAddress(email) === admin;
}

function presentPlan(plan) {
  const replaceModelNames = (label) => label
    .replace(/Gemini 2\.5 Flash/gi, 'Zeno Flash')
    .replace(/GPT-5 nano/gi, 'Zeno Nano')
    .replace(/Hugging Face/gi, 'Zeno Visual');
  return {
    ...plan,
    qualityLabel: replaceModelNames(plan.qualityLabel),
    features: plan.features.map((feature) => replaceModelNames(String(feature)))
  };
}

function presentMessage(message) {
  const result = { ...message, model_used: zenoModelName(message.model_used) };
  if (message.reply_json) {
    const details = JSON.parse(message.reply_json);
    if (details.comparison) {
      details.comparison = details.comparison.map((reply) => ({ ...reply, modelLabel: zenoModelName(reply.modelLabel) }));
      result.reply_json = JSON.stringify(details);
    }
  }
  return result;
}

function presentStats(stats) {
  const counts = new Map();
  let total = 0;
  for (const { model, count } of stats.modelBreakdown) {
    const name = zenoModelName(model);
    counts.set(name, (counts.get(name) || 0) + count);
    total += count;
  }
  return {
    ...stats,
    modelBreakdown: [...counts].map(([model, count]) => ({
      model, count, percent: Math.round(1000 * count / total) / 10
    })).sort((first, second) => second.count - first.count)
  };
}

function sanitizeUser(user) {
  const plan = getPlanById(user.plan) || getPlanById('free');
  const { oauth_provider, ...publicUser } = user;
  return {
    ...publicUser,
    model_used: zenoModelName(user.model_used),
    isGuest: oauth_provider === 'demo',
    isAdmin: user.role === 'admin' && user.email.toLowerCase() === ADMIN_EMAIL,
    isModerator: user.role === 'moderator',
    isStaff: user.role === 'admin' || user.role === 'moderator',
    planDetails: presentPlan(plan)
  };
}

app.get('/healthz', (_req, res) => res.json({ ok: true }));

app.get('/generated/:file', authRequired, (req, res) => {
  const file = req.params.file;
  if (!/^[\w.-]+\.(webp|png|jpe?g|docx|pptx|xlsx)$/i.test(file) || !ownsGeneratedFile(req.user.id, `/generated/${file}`)) {
    return res.sendStatus(404);
  }
  const location = fs.existsSync(path.join(GENERATED_DIR, file)) ? GENERATED_DIR : LEGACY_GENERATED_DIR;
  res.sendFile(file, { root: location, cacheControl: false, headers: { 'Cache-Control': 'private, no-store' } });
});

app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  const origin = req.get('origin');
  if (req.method !== 'GET' && origin && origin !== getBaseUrl(req) && origin !== `${req.protocol}://${req.get('host')}`) {
    return res.status(403).json({ error: 'This request came from a different website.' });
  }
  next();
});

// --- Public Config, Plans & Models ---
app.get('/api/plans', (_req, res) => {
  res.json({
    telegramHandle: TELEGRAM_ADMIN,
    telegramBotUrl: TELEGRAM_BOT_URL,
    demoSamples: allowDemo,
    plans: getAllPlans().map(presentPlan),
    models: Object.values(ZENO_MODELS),
    oauth: {
      googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      githubConfigured: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET)
    }
  });
});

// --- 1-Click Guest / Demo Login (for judges & instant tryout) ---
app.post('/api/auth/demo', limitLogins, (req, res) => {
  try {
    const user = createDemoUser();
    const token = createSession(user.id);
    setSessionCookie(req, res, token);
    createChat(user.id, 'New conversation', 'general_chat');
    res.status(201).json({ user: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ error: 'Unable to start demo session' });
  }
});

// --- Auth Routes ---
app.post('/api/auth/signup', limitLogins, (req, res) => {
  try {
    const username = String(req.body?.username || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (username.length < 3 || username.length > 30) {
      return res.status(400).json({ error: 'Username must be between 3 and 30 characters' });
    }
    if (!/^[A-Za-z0-9_.-]+$/.test(username)) {
      return res.status(400).json({ error: 'Use letters, numbers, dots, underscores, or hyphens in your username.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Invalid email address format' });
    }
    if (isReservedAdminAddress(email) || email.endsWith('@demo.zeno.ai')) {
      return res.status(403).json({ error: 'This address is reserved. Sign in with a supported provider.' });
    }
    if (password.length < 6 || password.length > 256) {
      return res.status(400).json({ error: 'Password must be between 6 and 256 characters.' });
    }

    const existingEmail = getUserByIdentifier(email);
    if (existingEmail) {
      return res.status(409).json({ error: 'This email is already registered' });
    }

    const user = createUser({ username, email, password });
    const token = createSession(user.id);
    setSessionCookie(req, res, token);

    createChat(user.id, 'New conversation', 'general_chat');

    res.status(201).json({ user: sanitizeUser(user) });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'This username or email is already taken' });
    }
    res.status(500).json({ error: 'Sign up failed. Please try again.' });
  }
});

app.post('/api/auth/login', limitLogins, (req, res) => {
  const identifier = String(req.body?.identifier || '').trim();
  const password = String(req.body?.password || '');

  if (!identifier || !password || password.length > 256) {
    return res.status(400).json({ error: 'Please enter your email/username and password' });
  }

  const record = getUserByIdentifier(identifier);
  if (!record || !verifyPassword(password, record.password_hash)) {
    return res.status(401).json({ error: 'Invalid login or password' });
  }

  const token = createSession(record.id);
  setSessionCookie(req, res, token);
  const { password_hash, ...user } = record;
  res.json({ user: sanitizeUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const cookies = parseCookies(req);
  if (cookies[SESSION_COOKIE]) {
    deleteSession(cookies[SESSION_COOKIE]);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const cookies = parseCookies(req);
  const user = getUserBySession(cookies[SESSION_COOKIE]);
  if (!user) {
    return res.status(200).json({ user: null });
  }
  const requests = listPlanRequests(user.id);
  res.json({ user: sanitizeUser(user), planRequests: requests });
});

// OAuth callback URLs use the configured public origin when available.
function getBaseUrl(req) {
  return (process.env.APP_BASE_URL
    || (process.env.RAILWAY_PUBLIC_DOMAIN && `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`)
    || process.env.RENDER_EXTERNAL_URL
    || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
}

const OAUTH_PROVIDERS = {
  google: {
    name: 'Google',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile'
  },
  github: {
    name: 'GitHub',
    authorize: 'https://github.com/login/oauth/authorize',
    token: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email'
  }
};

function authError(res, message) {
  res.redirect('/?auth_error=' + encodeURIComponent(message));
}

async function fetchJson(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('OAuth provider request failed');
  return response.json();
}

async function verifiedProfile(provider, accessToken) {
  const headers = { Authorization: `Bearer ${accessToken}`, 'User-Agent': 'Zeno-AI' };
  if (provider === 'google') {
    const profile = await fetchJson('https://openidconnect.googleapis.com/v1/userinfo', { headers });
    return { id: profile.sub, email: profile.email_verified === true ? profile.email : null, username: profile.name };
  }

  const [profile, emails] = await Promise.all([
    fetchJson('https://api.github.com/user', { headers }),
    fetchJson('https://api.github.com/user/emails', { headers })
  ]);
  const email = emails.find((item) => item.primary && item.verified) || emails.find((item) => item.verified);
  return { id: profile.id, email: email?.email, username: profile.login };
}

for (const [provider, config] of Object.entries(OAUTH_PROVIDERS)) {
  const callbackPath = `/api/auth/${provider}/callback`;
  const keyName = provider.toUpperCase();
  const stateCookie = `zeno_oauth_${provider}`;

  app.get(`/api/auth/${provider}`, limitLogins, (req, res) => {
    const id = process.env[`${keyName}_CLIENT_ID`];
    const secret = process.env[`${keyName}_CLIENT_SECRET`];
    if (!id || !secret) return authError(res, `${config.name} sign-in is not configured.`);

    const state = crypto.randomBytes(32).toString('hex');
    res.cookie(stateCookie, state, { ...cookieOptions(req), path: callbackPath, maxAge: 600_000 });
    const params = new URLSearchParams({
      client_id: id,
      redirect_uri: getBaseUrl(req) + callbackPath,
      response_type: 'code',
      scope: config.scope,
      state
    });
    res.redirect(`${config.authorize}?${params}`);
  });

  app.get(callbackPath, limitLogins, async (req, res) => {
    const { code, state, error } = req.query;
    const cookie = parseCookies(req)[stateCookie];
    res.clearCookie(stateCookie, { ...cookieOptions(req), path: callbackPath });
    if (error) return authError(res, `${config.name} sign-in was canceled.`);
    if (typeof code !== 'string' || !code || typeof state !== 'string' || !state || state !== cookie) {
      return authError(res, 'The sign-in session expired. Please try again.');
    }

    try {
      const tokens = await fetchJson(config.token, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new URLSearchParams({
          code,
          client_id: process.env[`${keyName}_CLIENT_ID`] || '',
          client_secret: process.env[`${keyName}_CLIENT_SECRET`] || '',
          redirect_uri: getBaseUrl(req) + callbackPath,
          grant_type: 'authorization_code'
        })
      });
      if (!tokens.access_token) throw new Error('Missing OAuth token');
      const profile = await verifiedProfile(provider, tokens.access_token);
      if (!profile.id || !profile.email || profile.email.toLowerCase().endsWith('@demo.zeno.ai')) {
        return authError(res, `A verified ${config.name} email address is required.`);
      }
      const { user, isNew } = findOrCreateOAuthUser({
        provider, providerId: profile.id, email: profile.email, suggestedUsername: profile.username
      });
      if (isNew) createChat(user.id, 'New conversation', 'general_chat');
      setSessionCookie(req, res, createSession(user.id));
      res.redirect('/');
    } catch {
      authError(res, `${config.name} sign-in failed. Please try again.`);
    }
  });
}

// --- Chat & History Routes ---
app.get('/api/chats', authRequired, (req, res) => {
  const chats = listChats(req.user.id);
  res.json({ chats });
});

app.post('/api/chats', authRequired, (req, res) => {
  const mode = normalizeMode(req.body?.mode);
  const defaultTitle = mode === 'visual_aid' ? 'New visual session' : 'New conversation';
  const title = String(req.body?.title || defaultTitle).trim().slice(0, 60) || defaultTitle;
  const chat = createChat(req.user.id, title, mode);
  res.status(201).json({ chat });
});

app.get('/api/chats/:id', authRequired, (req, res) => {
  const chatId = Number(req.params.id);
  const chat = getChatForUser(chatId, req.user.id);
  if (!chat) {
    return res.status(404).json({ error: 'Chat not found' });
  }
  const messages = getMessages(chatId).map(presentMessage);
  res.json({ chat, messages });
});

app.delete('/api/chats/:id', authRequired, (req, res) => {
  const chatId = Number(req.params.id);
  const deleted = deleteChatForUser(chatId, req.user.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Chat not found' });
  }
  res.json({ ok: true });
});

// --- File Upload Parsing (DOCX, PPTX, XLSX, TXT, CSV) ---
app.post('/api/upload', authRequired, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Choose a file to upload.' });
    }
    const extractedText = await extractTextFromUpload(req.file);
    res.json({
      fileName: req.file.originalname,
      size: req.file.size,
      extractedText
    });
  } catch (err) {
    res.status(500).json({ error: 'Unable to read this file.' });
  }
});

// --- Prompt Enhancement ---
app.post('/api/prompt/enhance', authRequired, limitMessages, async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || '').trim();
    const style = String(req.body?.style || 'realistic');
    if (!prompt) {
      return res.status(400).json({ error: 'Enter a prompt.' });
    }
    const enhanced = await enhanceImagePrompt(prompt.slice(0, 2000), style);
    res.json({ enhanced });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function riskSummary(risk) {
  return `Risk Score: ${risk.riskScore}%\n\nRed flags\n${risk.redFlags.map((flag) => `• ${flag}`).join('\n')}\n\nWhat to do\n${risk.nextStep}`;
}

function replyText(reply) {
  if (reply.risk) return riskSummary(reply.risk);
  if (reply.content) return reply.content;
  return (reply.comparison || []).map((entry) =>
    `${zenoModelName(entry.modelLabel)}\n${entry.unavailable ? 'Unavailable right now.' : replyText(entry)}`
  ).join('\n\n');
}

app.post('/api/chats/:id/message', authRequired, limitMessages, async (req, res) => {
  const chatId = Number(req.params.id);
  const userId = req.user.id;
  if (!getChatForUser(chatId, userId)) return res.status(404).json({ error: 'Chat not found' });
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const mode = normalizeMode(req.body?.mode || req.body?.action);
  const uploadedContext = String(req.body?.uploadedContext || '').trim().slice(0, 8000);
  const uploadedFileName = String(req.body?.uploadedFileName || '').trim().slice(0, 200);
  const modelId = String(req.body?.modelId || 'auto');
  const language = LANGUAGE_CODES.includes(req.body?.language) ? req.body.language : 'en';
  const samples = allowDemo && req.user.oauth_provider === 'demo';
  if ((!prompt && !uploadedContext) || (mode === 'visual_aid' && !prompt)) {
    return res.status(400).json({ error: 'Please enter a message or prompt' });
  }
  if (prompt.length > 8000) return res.status(400).json({ error: 'Your message is too long.' });
  if (requestsInFlight.has(userId)) {
    return res.status(409).json({ error: 'Please wait for the current reply.' });
  }

  requestsInFlight.add(userId);
  let reserved = false;
  try {
    const existing = getMessages(chatId);
    const title = (prompt || uploadedFileName || 'Attachment').slice(0, 60);
    const userContent = uploadedFileName ? `${prompt}\nFile: ${uploadedFileName}`.trim() : (prompt || 'Attachment');
    let assistant;
    let models;
    let demo;
    let userMessage = { content: userContent, mode };

    if (DOCUMENT_MODES.includes(mode)) {
      const doc = await generateOfficeDocument({
        format: mode,
        topic: prompt || uploadedFileName || 'Study notes',
        uploadedContext,
        modelId,
        language,
        allowDemo: samples
      });
      assistant = {
        content: doc.summary,
        fileUrl: doc.fileUrl,
        fileName: doc.fileName,
        fileType: doc.fileType,
        modelUsed: doc.modelLabel,
        details: { demo: doc.demo }
      };
      demo = doc.demo;
      models = doc.models;
    } else if (mode === 'visual_aid') {
      const plan = getPlanById(req.user.plan) || getPlanById('free');
      const aspectRatio = ['1:1', '16:9', '9:16', '4:3'].includes(req.body?.aspectRatio) ? req.body.aspectRatio : '1:1';
      if (!plan.unlimited) {
        reserved = reserveVisualCredit(userId);
        if (!reserved) {
          return res.status(402).json({ error: 'You have used all of your visual credits.', code: 'NO_CREDITS' });
        }
      }
      const finalPrompt = req.body?.autoEnhance !== false
        ? await enhanceImagePrompt(prompt, req.body?.style)
        : prompt;
      const generated = await generateImageCombined({
        prompt: finalPrompt, aspectRatio, maxResolution: plan.maxResolution, steps: plan.steps, allowDemo: samples
      });
      demo = Boolean(generated.demo);
      models = demo ? [] : [generated.modelLabel];
      if (demo && reserved) {
        restoreVisualCredit(userId);
        reserved = false;
      }
      userMessage.aspectRatio = aspectRatio;
      assistant = {
        content: demo ? 'Water cycle · Example illustration' : `${generated.width} × ${generated.height}`,
        enhancedPrompt: demo ? null : finalPrompt,
        imageUrl: generated.localUrl,
        modelUsed: generated.modelLabel,
        quality: demo ? null : plan.qualityLabel,
        aspectRatio,
        details: { demo }
      };
    } else {
      // Keep each mode's conversation context separate. Each safety check is independent.
      const history = mode === 'scam_guard' ? [] : existing
        .filter((message) => message.mode === mode)
        .slice(-8)
        .map((message) => ({ role: message.role, content: message.content.slice(0, 12000) }));
      if (history[0]?.role === 'assistant') history.shift();
      const context = uploadedContext ? `${prompt}\n\nUploaded file content:\n${uploadedContext}` : prompt;
      history.push({ role: 'user', content: context.trim() });
      const reply = await chatWithZenoAI({ messages: history, modelId, mode, language, allowDemo: samples });
      demo = Boolean(reply.demo);
      models = reply.models;
      assistant = {
        content: replyText(reply),
        modelUsed: reply.modelLabel,
        details: { demo, risk: reply.risk, comparison: reply.comparison, example: demo ? reply.content : null }
      };
    }

    const exchange = saveExchange({
      chatId, userId, title: existing.length ? null : title,
      userMessage, assistantMessage: { ...assistant, mode }, models, demo
    });
    reserved = false;
    return res.json({
      userMessage: presentMessage(exchange.userMessage),
      assistantMessage: presentMessage(exchange.assistantMessage),
      user: sanitizeUser(exchange.user)
    });
  } catch (err) {
    if (reserved) restoreVisualCredit(userId);
    if (err instanceof AIServiceError) return res.status(503).json({ error: err.message, code: err.code });
    return res.status(500).json({ error: 'Zeno AI could not finish this request. Try again.' });
  } finally {
    requestsInFlight.delete(userId);
  }
});

app.post('/api/bot/ask', limitBot, async (req, res) => {
  const secret = process.env.BOT_API_SECRET;
  if (!secret) return res.status(503).json({ error: 'The Telegram bot is not configured.' });
  const digest = (value) => crypto.createHash('sha256').update(value).digest();
  if (!crypto.timingSafeEqual(digest(secret), digest(req.get('x-bot-secret') || ''))) {
    return res.status(401).json({ error: 'Unauthorized bot client.' });
  }
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt || prompt.length > 8000) return res.status(400).json({ error: 'Enter a message of 1–8,000 characters.' });
  const mode = TEXT_MODES.includes(req.body?.mode) ? req.body.mode : 'general_chat';
  try {
    const reply = await chatWithZenoAI({ messages: [{ role: 'user', content: prompt }], mode, allowDemo });
    recordUsage(mode, reply.models, reply.demo);
    const prefix = reply.demo ? 'Demo sample\n\n' : '';
    res.json({ reply: prefix + replyText(reply), modelLabel: zenoModelName(reply.modelLabel), mode });
  } catch (err) {
    res.status(err instanceof AIServiceError ? 503 : 500).json({ error: 'The AI service is temporarily unavailable.' });
  }
});

// --- Gallery ---
app.get('/api/gallery', authRequired, (req, res) => {
  const images = listUserGallery(req.user.id);
  res.json({ images });
});

// --- Plan Activation Request -> Telegram @Halol_rich Auto Message ---
app.post('/api/plans/request', authRequired, (req, res) => {
  const planId = String(req.body?.planId || '').toLowerCase();
  const plan = getPlanById(planId);
  if (!plan || plan.id === 'free') {
    return res.status(400).json({ error: 'Choose a valid paid plan.' });
  }

  if (!/^[A-Za-z0-9_]+$/.test(TELEGRAM_ADMIN)) return res.status(503).json({ error: 'Plan activation is not configured.' });
  const requestRecord = createPlanRequest(req.user.id, plan.id, plan.priceUzs);
  const text = `Hello, I would like to activate the ${plan.name} plan (${plan.priceLabel}) for ${req.user.username}. I can provide a payment receipt.`;
  const telegramUrl = `https://t.me/${TELEGRAM_ADMIN}?text=${encodeURIComponent(text)}`;

  res.status(201).json({
    request: requestRecord,
    telegramHandle: `@${TELEGRAM_ADMIN}`,
    prefilledMessage: text,
    telegramUrl
  });
});

// --- Admin & Moderator Routes ---
app.get('/api/admin/overview', staffRequired, (req, res) => {
  const search = String(req.query.search || '');
  const isAdmin = req.user.role === 'admin' && req.user.email.toLowerCase() === ADMIN_EMAIL;
  res.json({
    stats: presentStats(getAdminStats()),
    plans: getAllPlans().map(presentPlan),
    planRequests: listAllPlanRequests(),
    users: listAllUsers(search),
    isAdmin
  });
});

app.post('/api/admin/users/plan', staffRequired, (req, res) => {
  try {
    const identifier = String(req.body?.identifier || '').trim();
    const planId = String(req.body?.planId || '').trim().toLowerCase();
    const credits = req.body?.credits;
    if (!identifier || !planId) {
      return res.status(400).json({ error: 'Enter an email or username and a plan.' });
    }
    const updated = setUserPlan(identifier, planId, credits);
    res.json({ user: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/requests/:id', staffRequired, (req, res) => {
  try {
    const requestId = Number(req.params.id);
    const status = String(req.body?.status || '');
    const updated = updatePlanRequestStatus(requestId, status);
    res.json({ request: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/users/role', adminOnly, (req, res) => {
  try {
    const identifier = String(req.body?.identifier || '').trim();
    const role = String(req.body?.role || '').trim().toLowerCase();
    if (!identifier || !role) {
      return res.status(400).json({ error: 'Enter an email or username and a role.' });
    }
    const updated = setUserRole(identifier, role);
    res.json({ user: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/admin/plans/:id', adminOnly, (req, res) => {
  try {
    const planId = String(req.params.id || '').trim().toLowerCase();
    const updated = updatePlanConfig(planId, req.body || {});
    res.json({ plan: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }));
app.use(express.static(path.join(__dirname, 'public'), { index: false }));
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.use((err, _req, res, _next) => {
  if (err.code === 'LIMIT_FILE_SIZE' || err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'The upload is too large.' });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request data.' });
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Zeno AI is listening on port ${PORT}`);
});
