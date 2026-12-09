require('dotenv').config();

const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const {
  ADMIN_EMAIL,
  getAllPlans,
  getPlanById,
  updatePlanConfig,
  verifyPassword,
  createUser,
  findOrCreateOAuthUser,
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
} = require('./db');
const {
  ZENO_MODELS,
  canUseModel,
  chatWithZenoAI,
  enhanceImagePrompt,
  generateImageCombined
} = require('./services/ai');
const { extractTextFromUpload, generateOfficeDocument } = require('./services/documents');

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE = 'halol_session';
const TELEGRAM_ADMIN = (process.env.TELEGRAM_ADMIN_HANDLE || 'Halol_rich').replace(/^@/, '');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 }
});

app.use(express.json({ limit: '4mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    cookies[key] = val;
  }
  return cookies;
}

function setSessionCookie(res, token) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${14 * 24 * 60 * 60}`
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function authRequired(req, res, next) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  const user = getUserBySession(token);
  if (!user) {
    return res.status(401).json({ error: 'Iltimos, avval tizimga kiring' });
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

function staffRequired(req, res, next) {
  authRequired(req, res, () => {
    if (req.user.role !== 'admin' && req.user.role !== 'moderator') {
      return res.status(403).json({ error: 'Bu bo‘lim faqat Admin va Moderatorlar uchun' });
    }
    next();
  });
}

function adminOnly(req, res, next) {
  authRequired(req, res, () => {
    if (req.user.role !== 'admin' || req.user.email.toLowerCase() !== ADMIN_EMAIL) {
      return res.status(403).json({ error: `Bu amal faqat asosiy Admin (${ADMIN_EMAIL}) uchun` });
    }
    next();
  });
}

function isGmailAdminAlias(email) {
  const normalized = email.trim().toLowerCase();
  if (normalized === ADMIN_EMAIL) return false;
  const [local, domain] = normalized.split('@');
  if (domain !== 'gmail.com' && domain !== 'googlemail.com') return false;
  const canonicalLocal = local.split('+')[0].replace(/\./g, '');
  return canonicalLocal === 'furqatov74';
}

function sanitizeUser(user) {
  const plan = getPlanById(user.plan) || getPlanById('free');
  return {
    ...user,
    isAdmin: user.role === 'admin' && user.email.toLowerCase() === ADMIN_EMAIL,
    isModerator: user.role === 'moderator',
    isStaff: user.role === 'admin' || user.role === 'moderator',
    planDetails: plan
  };
}

// --- Public Config, Plans & Models ---
app.get('/api/plans', (_req, res) => {
  res.json({
    telegramHandle: TELEGRAM_ADMIN,
    plans: getAllPlans(),
    models: Object.values(ZENO_MODELS),
    oauth: {
      googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      githubConfigured: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET)
    }
  });
});

// --- Auth Routes ---
app.post('/api/auth/signup', (req, res) => {
  try {
    const username = String(req.body?.username || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (username.length < 3 || username.length > 30) {
      return res.status(400).json({ error: "Foydalanuvchi nomi 3 dan 30 belgigacha bo'lishi kerak" });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Email manzili noto'g'ri formatda" });
    }
    if (isGmailAdminAlias(email)) {
      return res.status(403).json({ error: "Bu Gmail manzilidan ro'yxatdan o'tish taqiqlangan" });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Parol kamida 6 ta belgidan iborat bo'lishi kerak" });
    }

    const existingEmail = getUserByIdentifier(email);
    if (existingEmail) {
      if (email === ADMIN_EMAIL) {
        return res.status(409).json({ error: `Admin email (${ADMIN_EMAIL}) bilan qayta ro'yxatdan o'tish mumkin emas!` });
      }
      return res.status(409).json({ error: "Bu email bilan allaqachon ro'yxatdan o'tilgan" });
    }

    const user = createUser({ username, email, password });
    const token = createSession(user.id);
    setSessionCookie(res, token);

    createChat(user.id, 'Yangi Zeno AI Studiya', 'image');

    res.status(201).json({ user: sanitizeUser(user) });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: "Bu username yoki email allaqachon band qilingan" });
    }
    res.status(500).json({ error: "Ro'yxatdan o'tishda xatolik yuz berdi" });
  }
});

app.post('/api/auth/login', (req, res) => {
  const identifier = String(req.body?.identifier || '').trim();
  const password = String(req.body?.password || '');

  if (!identifier || !password) {
    return res.status(400).json({ error: 'Login (email/username) va parolni kiriting' });
  }

  const record = getUserByIdentifier(identifier);
  if (!record || !verifyPassword(password, record.password_hash)) {
    return res.status(401).json({ error: "Login yoki parol noto'g'ri" });
  }

  const token = createSession(record.id);
  setSessionCookie(res, token);
  const { password_hash, ...user } = record;
  res.json({ user: sanitizeUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const cookies = parseCookies(req);
  if (cookies[SESSION_COOKIE]) {
    deleteSession(cookies[SESSION_COOKIE]);
  }
  clearSessionCookie(res);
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

// --- Google & GitHub OAuth ---
function getBaseUrl(req) {
  if (process.env.RAILWAY_PUBLIC_DOMAIN) {
    return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  }
  const host = req.get('host') || '';
  if (host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
    return `${req.protocol}://${host}`;
  }
  return (process.env.APP_BASE_URL || `${req.protocol}://${host}`).replace(/\/+$/, '');
}

app.get('/api/auth/google', (req, res) => {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return res.redirect('/?auth_error=' + encodeURIComponent("Google OAuth Client Secret (.env da GOOGLE_CLIENT_SECRET) hali kiritilmagan!"));
  }

  const state = crypto.randomBytes(16).toString('hex');
  res.setHeader('Set-Cookie', `zeno_oauth_state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`);
  const redirectUri = `${getBaseUrl(req)}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
    state
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

app.get('/api/auth/google/callback', async (req, res) => {
  try {
    const cookies = parseCookies(req);
    const { code, state, error } = req.query;
    if (error) {
      return res.redirect('/?auth_error=' + encodeURIComponent(`Google kirish bekor qilindi: ${error}`));
    }
    if (!code || !state || state !== cookies.zeno_oauth_state) {
      return res.redirect('/?auth_error=' + encodeURIComponent("Google OAuth xavfsizlik tekshiruvi (state) mos kelmadi"));
    }

    const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    const redirectUri = `${getBaseUrl(req)}/api/auth/google/callback`;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.redirect('/?auth_error=' + encodeURIComponent(tokenData.error_description || 'Google token olishda xato'));
    }

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const profile = await profileRes.json();
    if (!profile.email) {
      return res.redirect('/?auth_error=' + encodeURIComponent('Google hisobingizdan email olib bo‘lmadi'));
    }

    const { user, isNew } = findOrCreateOAuthUser({
      provider: 'google',
      providerId: profile.id,
      email: profile.email,
      suggestedUsername: profile.name || profile.email.split('@')[0]
    });
    if (isNew) {
      createChat(user.id, 'Yangi Zeno AI Studiya', 'image');
    }
    const sessionToken = createSession(user.id);
    setSessionCookie(res, sessionToken);
    res.redirect('/');
  } catch (err) {
    res.redirect('/?auth_error=' + encodeURIComponent(err.message || 'Google bilan kirishda xato'));
  }
});

app.get('/api/auth/github', (req, res) => {
  const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return res.redirect('/?auth_error=' + encodeURIComponent("GitHub OAuth Client ID / Secret hali kiritilmagan!"));
  }

  const state = crypto.randomBytes(16).toString('hex');
  res.setHeader('Set-Cookie', `zeno_oauth_state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`);
  const redirectUri = `${getBaseUrl(req)}/api/auth/github/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'read:user user:email',
    state
  });
  res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
});

app.get('/api/auth/github/callback', async (req, res) => {
  try {
    const cookies = parseCookies(req);
    const { code, state, error } = req.query;
    if (error) {
      return res.redirect('/?auth_error=' + encodeURIComponent(`GitHub kirish bekor qilindi: ${error}`));
    }
    if (!code || !state || state !== cookies.zeno_oauth_state) {
      return res.redirect('/?auth_error=' + encodeURIComponent("GitHub OAuth xavfsizlik tekshiruvi (state) mos kelmadi"));
    }

    const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
    const redirectUri = `${getBaseUrl(req)}/api/auth/github/callback`;

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code: String(code),
        redirect_uri: redirectUri
      })
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.redirect('/?auth_error=' + encodeURIComponent(tokenData.error_description || 'GitHub token olishda xato'));
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenData.access_token}`,
      'User-Agent': 'Zeno-AI-Studio'
    };
    const profile = await (await fetch('https://api.github.com/user', { headers: ghHeaders })).json();
    let email = profile.email;
    if (!email) {
      const emailsRes = await fetch('https://api.github.com/user/emails', { headers: ghHeaders });
      if (emailsRes.ok) {
        const emails = await emailsRes.json();
        const primary = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified) || emails[0];
        email = primary?.email;
      }
    }
    if (!email) {
      email = `${profile.login || 'gh_user'}@users.noreply.github.com`;
    }

    const { user, isNew } = findOrCreateOAuthUser({
      provider: 'github',
      providerId: profile.id,
      email,
      suggestedUsername: profile.login || profile.name
    });
    if (isNew) {
      createChat(user.id, 'Yangi Zeno AI Studiya', 'image');
    }
    const sessionToken = createSession(user.id);
    setSessionCookie(res, sessionToken);
    res.redirect('/');
  } catch (err) {
    res.redirect('/?auth_error=' + encodeURIComponent(err.message || 'GitHub bilan kirishda xato'));
  }
});

// --- Chat & History Routes ---
app.get('/api/chats', authRequired, (req, res) => {
  const chats = listChats(req.user.id);
  res.json({ chats });
});

app.post('/api/chats', authRequired, (req, res) => {
  const mode = req.body?.mode === 'chat' ? 'chat' : 'image';
  const defaultTitle = mode === 'chat' ? 'Yangi Zeno Suhbat' : 'Yangi Zeno Studiya';
  const title = String(req.body?.title || defaultTitle).trim().slice(0, 60) || defaultTitle;
  const chat = createChat(req.user.id, title, mode);
  res.status(201).json({ chat });
});

app.get('/api/chats/:id', authRequired, (req, res) => {
  const chatId = Number(req.params.id);
  const chat = getChatForUser(chatId, req.user.id);
  if (!chat) {
    return res.status(404).json({ error: 'Chat topilmadi' });
  }
  const messages = getMessages(chatId);
  res.json({ chat, messages });
});

app.delete('/api/chats/:id', authRequired, (req, res) => {
  const chatId = Number(req.params.id);
  const deleted = deleteChatForUser(chatId, req.user.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Chat topilmadi' });
  }
  res.json({ ok: true });
});

// --- File Upload Parsing (DOCX, PPTX, XLSX, TXT, CSV) ---
app.post('/api/upload', authRequired, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Fayl tanlanmadi' });
    }
    const extractedText = await extractTextFromUpload(req.file);
    res.json({
      fileName: req.file.originalname,
      size: req.file.size,
      extractedText
    });
  } catch (err) {
    res.status(500).json({ error: `Faylni o'qishda xato: ${err.message}` });
  }
});

// --- Prompt Enhancement ---
app.post('/api/prompt/enhance', authRequired, async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || '').trim();
    const style = String(req.body?.style || 'realistic');
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt matnini kiriting' });
    }
    const enhanced = await enhanceImagePrompt(prompt, style, req.user.plan);
    res.json({ enhanced });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Send Message / Generate Image / Generate DOCX, PPTX, XLSX ---
app.post('/api/chats/:id/message', authRequired, async (req, res) => {
  try {
    const chatId = Number(req.params.id);
    const chat = getChatForUser(chatId, req.user.id);
    if (!chat) {
      return res.status(404).json({ error: 'Chat topilmadi' });
    }

    const prompt = String(req.body?.prompt || '').trim();
    const action = ['image', 'chat', 'docx', 'pptx', 'xlsx'].includes(req.body?.action)
      ? req.body.action
      : 'image';
    const modelId = String(req.body?.modelId || 'zeno-3.8-flash');
    const style = String(req.body?.style || 'realistic');
    const aspectRatio = ['1:1', '16:9', '9:16', '4:3'].includes(req.body?.aspectRatio)
      ? req.body.aspectRatio
      : '1:1';
    const autoEnhance = req.body?.autoEnhance !== false;
    const uploadedContext = String(req.body?.uploadedContext || '').trim();
    const uploadedFileName = String(req.body?.uploadedFileName || '').trim();

    if (!prompt && !uploadedContext) {
      return res.status(400).json({ error: "Xabar yoki tavsif bo'sh bo'lmasligi kerak" });
    }

    // Validate model access against user's plan
    const modelCheck = canUseModel(req.user.plan, modelId);
    if (!modelCheck.allowed) {
      return res.status(403).json({
        error: `${modelCheck.model.name} modeli ${modelCheck.model.minPlan.toUpperCase()} yoki yuqori tariflar uchun! Tariflarni ko'ring.`,
        code: 'PLAN_REQUIRED'
      });
    }

    const plan = getPlanById(req.user.plan) || getPlanById('free');
    const existingMessages = getMessages(chatId);
    const shouldRename = existingMessages.length === 0;
    const baseLabel = prompt || uploadedFileName;
    const shortTitle = baseLabel.length > 36 ? `${baseLabel.slice(0, 36)}...` : baseLabel;

    // 1. Office Document Creation (DOCX / PPTX / XLSX)
    if (['docx', 'pptx', 'xlsx'].includes(action)) {
      const userContent = uploadedFileName
        ? `[${action.toUpperCase()} yaratish] ${prompt} (Ilova: ${uploadedFileName})`
        : `[${action.toUpperCase()} yaratish] ${prompt}`;

      const userMsg = addMessage({
        chatId,
        role: 'user',
        content: userContent
      });

      const docResult = await generateOfficeDocument({
        format: action,
        topic: prompt || uploadedFileName,
        uploadedContext,
        userPlan: req.user.plan,
        modelId
      });

      const assistantMsg = addMessage({
        chatId,
        role: 'assistant',
        content: docResult.summary,
        fileUrl: docResult.fileUrl,
        fileName: docResult.fileName,
        fileType: docResult.fileType,
        modelUsed: docResult.modelLabel
      });

      updateChatTimestamp(chatId, shouldRename ? shortTitle : null);
      return res.json({
        userMessage: userMsg,
        assistantMessage: assistantMsg,
        user: sanitizeUser(req.user)
      });
    }

    // 2. Zeno AI Chat
    if (action === 'chat') {
      const userDisplay = uploadedFileName ? `${prompt}\n📎 Fayl: ${uploadedFileName}` : prompt;
      const userMsg = addMessage({
        chatId,
        role: 'user',
        content: userDisplay
      });

      const history = existingMessages.slice(-10).map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.image_url ? `[Rasm yaratildi: ${m.content}]` : m.content
      }));

      const fullPrompt = uploadedContext
        ? `${prompt}\n\n[Yuklangan fayl "${uploadedFileName}" matni]:\n${uploadedContext.slice(0, 8000)}`
        : prompt;
      history.push({ role: 'user', content: fullPrompt });

      const aiReply = await chatWithZenoAI({
        messages: history,
        userPlan: req.user.plan,
        modelId
      });

      const assistantMsg = addMessage({
        chatId,
        role: 'assistant',
        content: aiReply.content,
        modelUsed: aiReply.modelLabel
      });

      updateChatTimestamp(chatId, shouldRename ? shortTitle : null);
      return res.json({
        userMessage: userMsg,
        assistantMessage: assistantMsg,
        user: sanitizeUser(req.user)
      });
    }

    // 3. Image Generation (Gemini Imagen + Hugging Face combined)
    if (!plan.unlimited && req.user.credits <= 0) {
      return res.status(402).json({
        error: "Bepul limitlaringiz tugadi. Yuqori sifatli cheksiz rasmlar uchun Plus, Pro yoki Ultra tarifini faollashtiring!",
        code: 'NO_CREDITS'
      });
    }

    const userMsg = addMessage({
      chatId,
      role: 'user',
      content: prompt,
      aspectRatio
    });

    const finalPrompt = autoEnhance ? await enhanceImagePrompt(prompt, style, req.user.plan) : prompt;
    const generated = await generateImageCombined({
      prompt: finalPrompt,
      aspectRatio,
      maxResolution: plan.maxResolution,
      steps: plan.steps,
      userPlan: req.user.plan,
      modelId
    });

    const assistantMsg = addMessage({
      chatId,
      role: 'assistant',
      content: `${plan.qualityLabel} • ${generated.width}×${generated.height} • Seed: ${generated.seed}`,
      enhancedPrompt: finalPrompt,
      imageUrl: generated.localUrl,
      modelUsed: generated.modelUsed,
      quality: plan.qualityLabel,
      aspectRatio
    });

    const updatedUser = plan.unlimited ? req.user : decrementUserCredit(req.user.id);
    updateChatTimestamp(chatId, shouldRename ? shortTitle : null);

    res.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      user: sanitizeUser(updatedUser)
    });
  } catch (err) {
    const status = err.code === 'PLAN_REQUIRED' ? 403 : 500;
    res.status(status).json({ error: err.message || 'Generatsiya jarayonida xatolik yuz berdi', code: err.code });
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
    return res.status(400).json({ error: "Noto'g'ri tarif tanlandi" });
  }

  const requestRecord = createPlanRequest(req.user.id, plan.id, plan.priceUzs);
  const text = `Assalomu aleykum, men ${plan.name} tarifini olmoqchiman (${plan.priceLabel}). Login: ${req.user.username} (${req.user.email}). Hozir to'lov chekini tashlayman.`;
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
    stats: getAdminStats(),
    plans: getAllPlans(),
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
      return res.status(400).json({ error: 'Email/username va tarifni kiriting' });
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
      return res.status(400).json({ error: 'Email/username va rolni kiriting' });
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

// Fallback for SPA paths
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Zeno AI server running on http://localhost:${PORT}`);
});
