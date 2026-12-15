const state = {
  user: null,
  plans: [],
  models: [],
  telegramHandle: 'Halol_rich',
  chats: [],
  activeChatId: null,
  messages: [],
  activeView: 'studio',
  composerAction: 'image',
  selectedModel: 'zeno-3.8-flash',
  uploadedFile: null,
  busy: false
};

const els = {
  sidebar: document.getElementById('sidebar'),
  sidebarBackdrop: document.getElementById('sidebarBackdrop'),
  openSidebarBtn: document.getElementById('openSidebarBtn'),
  closeSidebarBtn: document.getElementById('closeSidebarBtn'),
  navPills: document.querySelectorAll('.nav-pill'),
  views: {
    studio: document.getElementById('studioView'),
    gallery: document.getElementById('galleryView'),
    pricing: document.getElementById('pricingView'),
    admin: document.getElementById('adminView')
  },
  adminNavBtn: document.getElementById('adminNavBtn'),
  adminNavLabel: document.getElementById('adminNavLabel'),
  topAdminBtn: document.getElementById('topAdminBtn'),
  mobNavBtns: document.querySelectorAll('.mob-nav-btn'),
  mobAdminBtn: document.getElementById('mobAdminBtn'),
  adminPanelHeading: document.getElementById('adminPanelHeading'),
  adminPanelSubheading: document.getElementById('adminPanelSubheading'),
  refreshAdminBtn: document.getElementById('refreshAdminBtn'),
  adminStatsGrid: document.getElementById('adminStatsGrid'),
  adminAssignPlanForm: document.getElementById('adminAssignPlanForm'),
  adminPlanIdentifier: document.getElementById('adminPlanIdentifier'),
  adminPlanSelect: document.getElementById('adminPlanSelect'),
  adminPlanCredits: document.getElementById('adminPlanCredits'),
  adminRoleForm: document.getElementById('adminRoleForm'),
  adminRoleIdentifier: document.getElementById('adminRoleIdentifier'),
  adminRoleSelect: document.getElementById('adminRoleSelect'),
  adminRequestsList: document.getElementById('adminRequestsList'),
  adminUsersList: document.getElementById('adminUsersList'),
  adminUserSearch: document.getElementById('adminUserSearch'),
  adminPlansEditorCard: document.getElementById('adminPlansEditorCard'),
  adminPlansEditorGrid: document.getElementById('adminPlansEditorGrid'),
  newImageChatBtn: document.getElementById('newImageChatBtn'),
  newAiChatBtn: document.getElementById('newAiChatBtn'),
  chatList: document.getElementById('chatList'),
  chatCountBadge: document.getElementById('chatCountBadge'),
  userCard: document.getElementById('userCard'),
  userAvatarLetter: document.getElementById('userAvatarLetter'),
  sidebarUsername: document.getElementById('sidebarUsername'),
  sidebarPlanBadge: document.getElementById('sidebarPlanBadge'),
  sidebarCredits: document.getElementById('sidebarCredits'),
  logoutBtn: document.getElementById('logoutBtn'),
  openAuthFromSidebarBtn: document.getElementById('openAuthFromSidebarBtn'),
  topAuthBtn: document.getElementById('topAuthBtn'),
  topUpgradeBtn: document.getElementById('topUpgradeBtn'),
  topCreditsPill: document.getElementById('topCreditsPill'),
  topCreditsText: document.getElementById('topCreditsText'),
  topbarTitle: document.getElementById('topbarTitle'),
  studioWelcome: document.getElementById('studioWelcome'),
  messagesList: document.getElementById('messagesList'),
  messagesContainer: document.getElementById('messagesContainer'),
  composerForm: document.getElementById('composerForm'),
  promptInput: document.getElementById('promptInput'),
  sendBtn: document.getElementById('sendBtn'),
  enhancePromptBtn: document.getElementById('enhancePromptBtn'),
  styleSelect: document.getElementById('styleSelect'),
  aspectSelect: document.getElementById('aspectSelect'),
  autoEnhanceCheck: document.getElementById('autoEnhanceCheck'),
  modelSelect: document.getElementById('modelSelect'),
  imageOptionsBar: document.getElementById('imageOptionsBar'),
  modeBtns: document.querySelectorAll('.mode-btn'),
  plusActionBtn: document.getElementById('plusActionBtn'),
  plusMenu: document.getElementById('plusMenu'),
  triggerFileUploadBtn: document.getElementById('triggerFileUploadBtn'),
  fileUploadInput: document.getElementById('fileUploadInput'),
  attachedFileChip: document.getElementById('attachedFileChip'),
  attachedFileName: document.getElementById('attachedFileName'),
  removeAttachedFileBtn: document.getElementById('removeAttachedFileBtn'),
  galleryGrid: document.getElementById('galleryGrid'),
  refreshGalleryBtn: document.getElementById('refreshGalleryBtn'),
  pricingGrid: document.getElementById('pricingGrid'),
  authModal: document.getElementById('authModal'),
  tabLogin: document.getElementById('tabLogin'),
  tabSignup: document.getElementById('tabSignup'),
  loginForm: document.getElementById('loginForm'),
  signupForm: document.getElementById('signupForm'),
  loginError: document.getElementById('loginError'),
  signupError: document.getElementById('signupError'),
  telegramModal: document.getElementById('telegramModal'),
  tgModalTitle: document.getElementById('tgModalTitle'),
  tgPreviewMessage: document.getElementById('tgPreviewMessage'),
  tgDirectLink: document.getElementById('tgDirectLink'),
  tgCopyBtn: document.getElementById('tgCopyBtn'),
  lightboxModal: document.getElementById('lightboxModal'),
  lightboxImg: document.getElementById('lightboxImg'),
  lightboxCaption: document.getElementById('lightboxCaption'),
  lightboxDownload: document.getElementById('lightboxDownload'),
  toastContainer: document.getElementById('toastContainer')
};

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Server xatosi (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

function showToast(message, icon = 'fa-circle-info') {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<i class="fa-solid ${icon}"></i><span></span>`;
  toast.querySelector('span').textContent = message;
  els.toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3800);
}

function openModal(id) {
  document.getElementById(id)?.classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id)?.classList.add('hidden');
}

function toggleMobileSidebar(open) {
  els.sidebar.classList.toggle('open', open);
  els.sidebarBackdrop.classList.toggle('hidden', !open);
}

function switchView(viewName) {
  state.activeView = viewName;
  els.navPills.forEach((btn) => btn.classList.toggle('active', btn.dataset.view === viewName));
  els.mobNavBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.mobView === viewName));
  els.adminNavBtn?.classList.toggle('active', viewName === 'admin');
  Object.entries(els.views).forEach(([key, el]) => el.classList.toggle('active', key === viewName));

  if (viewName === 'gallery') {
    els.topbarTitle.textContent = 'Mening Galereyam';
    loadGallery();
  } else if (viewName === 'pricing') {
    els.topbarTitle.textContent = "Tariflar (So'mda)";
  } else if (viewName === 'admin') {
    els.topbarTitle.textContent = state.user?.isAdmin ? 'Admin Panel' : 'Moderator Panel';
    loadAdminOverview();
  } else {
    const active = state.chats.find((c) => c.id === state.activeChatId);
    els.topbarTitle.textContent = active ? active.title : 'Zeno AI Studiyasi';
  }
  toggleMobileSidebar(false);
}

function updateUserUI() {
  const u = state.user;
  if (!u) {
    els.userCard.classList.add('hidden');
    els.openAuthFromSidebarBtn.classList.remove('hidden');
    els.topAuthBtn.classList.remove('hidden');
    els.adminNavBtn.classList.add('hidden');
    els.topAdminBtn.classList.add('hidden');
    els.mobAdminBtn?.classList.add('hidden');
    els.topCreditsText.textContent = 'Kirish kerak';
    if (state.activeView === 'admin') switchView('studio');
    return;
  }

  els.userCard.classList.remove('hidden');
  els.openAuthFromSidebarBtn.classList.add('hidden');
  els.topAuthBtn.classList.add('hidden');

  const isStaff = Boolean(u.isStaff);
  els.adminNavBtn.classList.toggle('hidden', !isStaff);
  els.topAdminBtn.classList.toggle('hidden', !isStaff);
  els.mobAdminBtn?.classList.toggle('hidden', !isStaff);
  if (isStaff) {
    const label = u.isAdmin ? 'Admin Panel' : 'Moderator Panel';
    els.adminNavLabel.textContent = label;
    els.topAdminBtn.querySelector('span').textContent = u.isAdmin ? 'Admin' : 'Moder';
    if (els.mobAdminBtn) {
      els.mobAdminBtn.querySelector('span').textContent = u.isAdmin ? 'Admin' : 'Moder';
    }
  } else if (state.activeView === 'admin') {
    switchView('studio');
  }

  const plan = u.planDetails || { id: u.plan, name: u.plan.toUpperCase(), unlimited: false };
  const creditsLabel = plan.unlimited ? 'Cheksiz' : `${u.credits} kredit`;

  els.userAvatarLetter.textContent = u.username.slice(0, 1).toUpperCase();
  els.sidebarUsername.textContent = u.username;
  els.sidebarPlanBadge.textContent = plan.name;
  els.sidebarPlanBadge.className = `plan-badge ${plan.id}`;
  els.sidebarCredits.textContent = creditsLabel;
  els.topCreditsText.textContent = `${plan.name} • ${creditsLabel}`;
}

function renderChats() {
  els.chatCountBadge.textContent = String(state.chats.length);
  if (state.chats.length === 0) {
    els.chatList.innerHTML = `
      <div class="chat-list-empty">
        <i class="fa-regular fa-folder-open"></i>
        <p>${state.user ? 'Hali chatlar yo‘q. Yangi chat boshlang!' : 'Chatlarni saqlash uchun tizimga kiring'}</p>
      </div>
    `;
    return;
  }

  els.chatList.innerHTML = '';
  for (const chat of state.chats) {
    const item = document.createElement('div');
    item.className = `chat-item ${chat.id === state.activeChatId ? 'active' : ''}`;
    item.innerHTML = `
      <div class="chat-item-icon">
        ${chat.last_image_url ? `<img src="${chat.last_image_url}" alt="" />` : `<i class="fa-solid ${chat.mode === 'chat' ? 'fa-comments' : 'fa-wand-magic-sparkles'}"></i>`}
      </div>
      <div class="chat-item-info">
        <div class="chat-item-title"></div>
        <div class="chat-item-meta">${chat.message_count || 0} ta xabar</div>
      </div>
      <button class="chat-delete-btn" title="Chatni o'chirish">
        <i class="fa-regular fa-trash-can"></i>
      </button>
    `;
    item.querySelector('.chat-item-title').textContent = chat.title;
    item.addEventListener('click', (e) => {
      if (e.target.closest('.chat-delete-btn')) return;
      selectChat(chat.id);
      switchView('studio');
    });
    item.querySelector('.chat-delete-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      deleteChat(chat.id);
    });
    els.chatList.appendChild(item);
  }
}

function renderMessages() {
  els.messagesList.innerHTML = '';
  els.studioWelcome.classList.toggle('hidden', state.messages.length > 0);

  for (const msg of state.messages) {
    const row = document.createElement('div');
    row.className = `msg-row ${msg.role}`;

    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    avatar.innerHTML = msg.role === 'user'
      ? '<i class="fa-solid fa-user"></i>'
      : '<i class="fa-solid fa-wand-magic-sparkles"></i>';

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    const textDiv = document.createElement('div');
    textDiv.className = 'msg-text';
    textDiv.textContent = msg.content;
    bubble.appendChild(textDiv);

    if (msg.enhanced_prompt) {
      const enh = document.createElement('div');
      enh.className = 'msg-enhanced-prompt';
      enh.innerHTML = `<i class="fa-solid fa-language"></i> <strong>AI Prompt:</strong> `;
      const span = document.createElement('span');
      span.textContent = msg.enhanced_prompt;
      enh.appendChild(span);
      bubble.appendChild(enh);
    }

    if (msg.image_url) {
      const imgWrap = document.createElement('div');
      imgWrap.className = 'msg-image-wrap';
      imgWrap.innerHTML = `
        <img src="${msg.image_url}" alt="Zeno AI rasm" loading="lazy" />
        <div class="msg-image-actions">
          <span><i class="fa-solid fa-microchip"></i> ${msg.model_used || 'Zeno AI'}</span>
          <a href="${msg.image_url}" download class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-download"></i> Yuklash
          </a>
        </div>
      `;
      imgWrap.querySelector('img').addEventListener('click', () => {
        openLightbox(msg.image_url, msg.enhanced_prompt || msg.content);
      });
      bubble.appendChild(imgWrap);
    }

    if (msg.file_url) {
      const docCard = document.createElement('div');
      docCard.className = 'doc-card';
      const iconInfo =
        msg.file_type === 'docx'
          ? 'fa-file-word text-blue'
          : msg.file_type === 'pptx'
            ? 'fa-file-powerpoint text-orange'
            : 'fa-file-excel text-green';
      docCard.innerHTML = `
        <div class="doc-card-left">
          <div class="doc-card-icon"><i class="fa-solid ${iconInfo}"></i></div>
          <div class="doc-card-meta">
            <div class="doc-card-name"></div>
            <div class="doc-card-sub">${(msg.file_type || 'DOC').toUpperCase()} • ${msg.model_used || 'Zeno AI'}</div>
          </div>
        </div>
        <a href="${msg.file_url}" download="${msg.file_name || ''}" class="btn btn-primary btn-sm">
          <i class="fa-solid fa-download"></i> Yuklab olish
        </a>
      `;
      docCard.querySelector('.doc-card-name').textContent = msg.file_name || 'zeno-hujjat';
      bubble.appendChild(docCard);
    }

    row.appendChild(avatar);
    row.appendChild(bubble);
    els.messagesList.appendChild(row);
  }

  els.messagesContainer.scrollTop = els.messagesContainer.scrollHeight;
}

function appendLoadingBubble(label) {
  els.studioWelcome.classList.add('hidden');
  const row = document.createElement('div');
  row.className = 'msg-row assistant';
  row.id = 'pendingLoadingRow';
  row.innerHTML = `
    <div class="msg-avatar"><i class="fa-solid fa-wand-magic-sparkles"></i></div>
    <div class="msg-bubble">
      <div class="loading-pulse">
        <i class="fa-solid fa-spinner fa-spin"></i>
        <span>${label}</span>
      </div>
    </div>
  `;
  els.messagesList.appendChild(row);
  els.messagesContainer.scrollTop = els.messagesContainer.scrollHeight;
}

function removeLoadingBubble() {
  document.getElementById('pendingLoadingRow')?.remove();
}

function openLightbox(url, caption) {
  els.lightboxImg.src = url;
  els.lightboxCaption.textContent = caption || '';
  els.lightboxDownload.href = url;
  openModal('lightboxModal');
}

async function loadPlans() {
  const data = await api('/api/plans');
  state.plans = data.plans;
  state.models = data.models || [];
  state.telegramHandle = data.telegramHandle || 'Halol_rich';
  renderPlans();
  updateModelSelectorUI();
}

function updateModelSelectorUI() {
  const planRank = { free: 0, plus: 1, pro: 2, ultra: 3 };
  const userRank = planRank[state.user?.plan || 'free'] ?? 0;
  if (!els.modelSelect) return;

  for (const opt of els.modelSelect.options) {
    const reqPlan = opt.value === 'astra-6' ? 'ultra' : opt.value === 'opus-4.5' ? 'plus' : 'free';
    const unlocked = userRank >= planRank[reqPlan];
    if (opt.value === 'zeno-3.8-flash') {
      opt.textContent = 'Zeno 3.8 Flash';
    } else if (opt.value === 'opus-4.5') {
      opt.textContent = unlocked ? 'Opus 4.5' : 'Opus 4.5 (Plus+ 🔒)';
    } else if (opt.value === 'astra-6') {
      opt.textContent = unlocked ? 'Astra 6 Ultra' : 'Astra 6 (Ultra 🔒)';
    }
  }
}

function renderPlans() {
  els.pricingGrid.innerHTML = '';
  for (const plan of state.plans) {
    const isCurrent = state.user?.plan === plan.id;
    const card = document.createElement('div');
    const tierClass = plan.id === 'pro' ? 'popular' : plan.id === 'ultra' ? 'vip' : '';
    card.className = `plan-card ${tierClass}`;

    const badgeClass = `plan-badge ${plan.id}`;
    const featuresHtml = plan.features
      .map((f) => `<li><i class="fa-solid fa-circle-check"></i><span>${f}</span></li>`)
      .join('');

    let actionBtnHtml = '';
    if (plan.id === 'free') {
      actionBtnHtml = `<button class="btn btn-secondary btn-block" disabled>${isCurrent ? 'Joriy tarifingiz' : "Bepul boshlang'ich"}</button>`;
    } else if (isCurrent) {
      actionBtnHtml = `<button class="btn btn-secondary btn-block" disabled><i class="fa-solid fa-check"></i> Faol tarif</button>`;
    } else {
      actionBtnHtml = `
        <button class="btn ${plan.id === 'ultra' ? 'btn-glow' : 'btn-primary'} btn-block activate-plan-btn" data-plan-id="${plan.id}">
          <i class="fa-brands fa-telegram"></i>
          <span>Aktivlashtirish</span>
        </button>
      `;
    }

    card.innerHTML = `
      <div class="plan-top">
        <span class="plan-name">${plan.name}</span>
        <span class="${badgeClass}">${plan.badge}</span>
      </div>
      <div class="plan-price-row">
        <span class="plan-price">${plan.priceLabel}</span>
        <span class="plan-period">/ ${plan.period}</span>
      </div>
      <div class="plan-quality-tag">
        <i class="fa-solid fa-wand-magic-sparkles"></i>
        <span>${plan.qualityLabel}</span>
      </div>
      <ul class="plan-features">${featuresHtml}</ul>
      ${actionBtnHtml}
    `;

    card.querySelector('.activate-plan-btn')?.addEventListener('click', () => activatePlan(plan));
    els.pricingGrid.appendChild(card);
  }
}

async function activatePlan(plan) {
  let telegramUrl = '';
  let messageText = '';

  if (state.user) {
    try {
      const res = await api('/api/plans/request', {
        method: 'POST',
        body: JSON.stringify({ planId: plan.id })
      });
      telegramUrl = res.telegramUrl;
      messageText = res.prefilledMessage;
    } catch {
      // Fallback if request logging fails
    }
  }

  if (!telegramUrl) {
    const userNote = state.user ? ` Login: ${state.user.username} (${state.user.email}).` : '';
    messageText = `Assalomu aleykum, men ${plan.name} tarifini olmoqchiman (${plan.priceLabel}).${userNote} Hozir to'lov chekini tashlayman.`;
    telegramUrl = `https://t.me/${state.telegramHandle}?text=${encodeURIComponent(messageText)}`;
  }

  els.tgModalTitle.textContent = `${plan.name} tarifini faollashtirish`;
  els.tgPreviewMessage.textContent = messageText;
  els.tgDirectLink.href = telegramUrl;

  // Immediately open @Halol_rich DM with pre-filled message
  const opened = window.open(telegramUrl, '_blank', 'noopener');
  if (!opened) {
    openModal('telegramModal');
  } else {
    openModal('telegramModal');
  }
}

async function loadMe() {
  const data = await api('/api/auth/me');
  state.user = data.user;
  updateUserUI();
  updateModelSelectorUI();
  renderPlans();

  if (state.user) {
    await loadChats();
  } else {
    state.chats = [];
    state.activeChatId = null;
    state.messages = [];
    renderChats();
    renderMessages();
  }
}

async function loadChats() {
  const data = await api('/api/chats');
  state.chats = data.chats;
  renderChats();

  if (state.chats.length > 0 && !state.chats.some((c) => c.id === state.activeChatId)) {
    await selectChat(state.chats[0].id);
  } else if (state.chats.length === 0) {
    state.activeChatId = null;
    state.messages = [];
    renderMessages();
  }
}

async function selectChat(chatId) {
  state.activeChatId = chatId;
  renderChats();
  const data = await api(`/api/chats/${chatId}`);
  state.messages = data.messages;
  if (state.activeView === 'studio') {
    els.topbarTitle.textContent = data.chat.title;
  }
  setComposerAction(data.chat.mode === 'chat' ? 'chat' : 'image');
  renderMessages();
}

async function createNewChat(mode = 'image') {
  if (!state.user) {
    openModal('authModal');
    return null;
  }
  const data = await api('/api/chats', {
    method: 'POST',
    body: JSON.stringify({ mode })
  });
  state.chats.unshift(data.chat);
  state.activeChatId = data.chat.id;
  state.messages = [];
  setComposerAction(mode);
  renderChats();
  renderMessages();
  switchView('studio');
  els.promptInput.focus();
  return data.chat;
}

async function deleteChat(chatId) {
  await api(`/api/chats/${chatId}`, { method: 'DELETE' });
  state.chats = state.chats.filter((c) => c.id !== chatId);
  if (state.activeChatId === chatId) {
    state.activeChatId = null;
    state.messages = [];
  }
  renderChats();
  if (state.chats.length > 0 && !state.activeChatId) {
    await selectChat(state.chats[0].id);
  } else {
    renderMessages();
  }
  showToast("Chat o'chirildi", 'fa-trash');
}

async function loadGallery() {
  if (!state.user) {
    els.galleryGrid.innerHTML = `
      <div class="chat-list-empty" style="grid-column: 1 / -1;">
        <i class="fa-solid fa-lock"></i>
        <p>Galereyani ko'rish uchun tizimga kiring</p>
      </div>
    `;
    return;
  }
  const data = await api('/api/gallery');
  if (!data.images.length) {
    els.galleryGrid.innerHTML = `
      <div class="chat-list-empty" style="grid-column: 1 / -1;">
        <i class="fa-regular fa-images"></i>
        <p>Hali birorta ham rasm yaratilmagan. Studiyada ilk rasmingizni yarating!</p>
      </div>
    `;
    return;
  }

  els.galleryGrid.innerHTML = '';
  for (const img of data.images) {
    const card = document.createElement('div');
    card.className = 'gallery-card';
    card.innerHTML = `
      <img src="${img.image_url}" alt="AI rasm" loading="lazy" />
      <div class="gallery-card-body">
        <div class="gallery-card-prompt"></div>
        <div class="gallery-card-footer">
          <span>${img.quality || 'HD'}</span>
          <a href="${img.image_url}" download class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-download"></i>
          </a>
        </div>
      </div>
    `;
    card.querySelector('.gallery-card-prompt').textContent = img.enhanced_prompt || img.content;
    card.querySelector('img').addEventListener('click', () => {
      openLightbox(img.image_url, img.enhanced_prompt || img.content);
    });
    els.galleryGrid.appendChild(card);
  }
}

function setComposerAction(action) {
  const allowed = ['image', 'chat', 'docx', 'pptx', 'xlsx'];
  state.composerAction = allowed.includes(action) ? action : 'image';
  els.modeBtns.forEach((b) => b.classList.toggle('active', b.dataset.action === state.composerAction));
  els.imageOptionsBar.classList.toggle('hidden', state.composerAction !== 'image');

  const placeholders = {
    image: "Rasm tavsifini yozing (masalan: Tungi tog'lar ustida oy nuri)...",
    chat: "Zeno AI ga savol bering yoki yuklangan faylni tahlil qiling...",
    docx: "Word (.docx) hujjat mavzusini yozing (masalan: Sun'iy intellekt haqida referat)...",
    pptx: "PowerPoint (.pptx) taqdimot mavzusini yozing (masalan: Biznes reja 7 slayd)...",
    xlsx: "Excel (.xlsx) jadval mavzusini yozing (masalan: Oylik daromad va xarajatlar)..."
  };
  const labels = {
    image: 'Yaratish',
    chat: 'Yuborish',
    docx: 'DOCX tuzish',
    pptx: 'PPTX tuzish',
    xlsx: 'Excel tuzish'
  };
  els.promptInput.placeholder = placeholders[state.composerAction];
  els.sendBtn.querySelector('span').textContent = labels[state.composerAction];
}

function getSelectedModelLabel() {
  const val = els.modelSelect?.value || 'zeno-3.8-flash';
  if (val === 'astra-6') return 'Astra 6';
  if (val === 'opus-4.5') return 'Opus 4.5';
  return 'Zeno 3.8 Flash';
}

async function handleSend(e) {
  e.preventDefault();
  if (state.busy) return;

  if (!state.user) {
    openModal('authModal');
    showToast("Davom etish uchun tizimga kiring", 'fa-user-lock');
    return;
  }

  const prompt = els.promptInput.value.trim();
  if (!prompt && !state.uploadedFile) return;

  if (!state.activeChatId) {
    await createNewChat(state.composerAction === 'chat' ? 'chat' : 'image');
  }

  const modelId = els.modelSelect?.value || 'zeno-3.8-flash';
  const modelName = getSelectedModelLabel();
  const attached = state.uploadedFile;

  state.busy = true;
  els.sendBtn.disabled = true;
  els.promptInput.value = '';
  els.promptInput.style.height = 'auto';

  const loadingLabels = {
    image: `${modelName} (Gemini Imagen + HF) rasm yaratmoqda...`,
    chat: `${modelName} javob yozmoqda...`,
    docx: `${modelName} Word (.docx) hujjatini tayyorlamoqda...`,
    pptx: `${modelName} PowerPoint (.pptx) slaydlarini tuzmoqda...`,
    xlsx: `${modelName} Excel (.xlsx) jadvalini yaratmoqda...`
  };
  appendLoadingBubble(loadingLabels[state.composerAction]);

  try {
    const res = await api(`/api/chats/${state.activeChatId}/message`, {
      method: 'POST',
      body: JSON.stringify({
        prompt,
        action: state.composerAction,
        modelId,
        style: els.styleSelect.value,
        aspectRatio: els.aspectSelect.value,
        autoEnhance: els.autoEnhanceCheck.checked,
        uploadedContext: attached?.extractedText || '',
        uploadedFileName: attached?.fileName || ''
      })
    });

    removeLoadingBubble();
    state.messages.push(res.userMessage, res.assistantMessage);
    state.user = res.user;
    clearAttachedFile();
    updateUserUI();
    renderMessages();
    await loadChats();
  } catch (err) {
    removeLoadingBubble();
    showToast(err.message, 'fa-triangle-exclamation');
    if (err.code === 'NO_CREDITS' || err.code === 'PLAN_REQUIRED') {
      switchView('pricing');
    }
  } finally {
    state.busy = false;
    els.sendBtn.disabled = false;
  }
}

function clearAttachedFile() {
  state.uploadedFile = null;
  els.fileUploadInput.value = '';
  els.attachedFileChip.classList.add('hidden');
  els.attachedFileName.textContent = '';
}

async function handleFileUploadChange(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  if (!state.user) {
    openModal('authModal');
    els.fileUploadInput.value = '';
    return;
  }

  const formData = new FormData();
  formData.append('file', file);
  showToast('Fayl yuklanmoqda...', 'fa-spinner');

  try {
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Fayl yuklash xatosi');

    state.uploadedFile = { fileName: data.fileName, extractedText: data.extractedText };
    els.attachedFileName.textContent = `${data.fileName} (${Math.max(1, Math.round(data.size / 1024))} KB)`;
    els.attachedFileChip.classList.remove('hidden');

    if (state.composerAction === 'image') {
      setComposerAction('chat');
    }
    showToast(`${data.fileName} yuklandi! Savol yozing yoki DOCX/PPTX/Excel yarating.`, 'fa-circle-check');
  } catch (err) {
    showToast(err.message, 'fa-triangle-exclamation');
    clearAttachedFile();
  }
}

async function handleEnhancePrompt() {
  if (!state.user) {
    openModal('authModal');
    return;
  }
  const prompt = els.promptInput.value.trim();
  if (!prompt) {
    showToast('Avval qisqa tavsif yozing', 'fa-pen');
    return;
  }
  els.enhancePromptBtn.disabled = true;
  try {
    const data = await api('/api/prompt/enhance', {
      method: 'POST',
      body: JSON.stringify({ prompt, style: els.styleSelect.value })
    });
    els.promptInput.value = data.enhanced;
    autoResizeTextarea();
    showToast('Prompt Zeno AI bilan kuchaytirildi!', 'fa-wand-magic-sparkles');
  } catch (err) {
    showToast(err.message, 'fa-triangle-exclamation');
  } finally {
    els.enhancePromptBtn.disabled = false;
  }
}

function autoResizeTextarea() {
  els.promptInput.style.height = 'auto';
  els.promptInput.style.height = `${Math.min(els.promptInput.scrollHeight, 140)}px`;
}

// --- Admin & Moderator Panel ---
async function loadAdminOverview() {
  if (!state.user?.isStaff) return;
  try {
    const q = els.adminUserSearch.value.trim();
    const data = await api(`/api/admin/overview${q ? `?search=${encodeURIComponent(q)}` : ''}`);
    const isAdmin = Boolean(data.isAdmin);

    els.adminPanelHeading.textContent = isAdmin ? 'Admin Panel' : 'Moderator Panel';
    els.adminPanelSubheading.textContent = isAdmin
      ? "Tariflar, foydalanuvchilar va moderatorlarni to'liq boshqarish markazi"
      : "Tarif so'rovlarini tasdiqlash va foydalanuvchilarga tarif biriktirish";

    els.adminRoleForm.classList.toggle('hidden', !isAdmin);
    els.adminPlansEditorCard.classList.toggle('hidden', !isAdmin);

    renderAdminStats(data.stats);
    renderAdminRequests(data.planRequests);
    renderAdminUsers(data.users, isAdmin);
    if (isAdmin) {
      renderAdminPlansEditor(data.plans);
    }
  } catch (err) {
    showToast(err.message, 'fa-triangle-exclamation');
  }
}

function renderAdminStats(stats) {
  els.adminStatsGrid.innerHTML = `
    <div class="stat-card">
      <div class="stat-icon"><i class="fa-solid fa-users"></i></div>
      <div><div class="stat-value">${stats.totalUsers}</div><div class="stat-label">Foydalanuvchilar</div></div>
    </div>
    <div class="stat-card">
      <div class="stat-icon"><i class="fa-solid fa-user-shield"></i></div>
      <div><div class="stat-value">${stats.totalModerators}</div><div class="stat-label">Moderatorlar</div></div>
    </div>
    <div class="stat-card">
      <div class="stat-icon"><i class="fa-solid fa-images"></i></div>
      <div><div class="stat-value">${stats.totalImages}</div><div class="stat-label">Yaratilgan rasmlar</div></div>
    </div>
    <div class="stat-card">
      <div class="stat-icon"><i class="fa-solid fa-clock"></i></div>
      <div><div class="stat-value">${stats.pendingRequests}</div><div class="stat-label">Kutilayotgan so'rovlar</div></div>
    </div>
  `;
}

function renderAdminRequests(requests) {
  if (!requests.length) {
    els.adminRequestsList.innerHTML = `<div class="chat-list-empty"><p>Hozircha tarif so'rovlari yo'q</p></div>`;
    return;
  }
  els.adminRequestsList.innerHTML = '';
  for (const r of requests) {
    const row = document.createElement('div');
    row.className = 'admin-row';
    const statusText = r.status === 'approved' ? 'Tasdiqlangan' : r.status === 'rejected' ? 'Rad etilgan' : 'Kutilmoqda';
    row.innerHTML = `
      <div class="admin-row-info">
        <div class="admin-row-title">
          <span class="req-user"></span>
          <span class="plan-badge ${r.plan_id}">${r.plan_id.toUpperCase()}</span>
          <span class="status-badge ${r.status}">${statusText}</span>
        </div>
        <div class="admin-row-sub">${r.email} • ${Number(r.amount_uzs).toLocaleString('ru-RU')} so'm</div>
      </div>
      <div class="admin-row-controls">
        ${
          r.status === 'pending'
            ? `<button class="btn btn-primary btn-sm approve-req-btn"><i class="fa-solid fa-check"></i> Tasdiqlash</button>
               <button class="btn btn-secondary btn-sm reject-req-btn"><i class="fa-solid fa-xmark"></i> Rad etish</button>`
            : `<button class="btn btn-secondary btn-sm approve-req-btn"><i class="fa-solid fa-rotate"></i> Qayta faollashtirish</button>`
        }
      </div>
    `;
    row.querySelector('.req-user').textContent = r.username;
    row.querySelector('.approve-req-btn')?.addEventListener('click', async () => {
      await api(`/api/admin/requests/${r.id}`, { method: 'POST', body: JSON.stringify({ status: 'approved' }) });
      showToast(`${r.username} uchun ${r.plan_id.toUpperCase()} faollashtirildi!`, 'fa-circle-check');
      await loadAdminOverview();
      if (state.user.email === r.email) await loadMe();
    });
    row.querySelector('.reject-req-btn')?.addEventListener('click', async () => {
      await api(`/api/admin/requests/${r.id}`, { method: 'POST', body: JSON.stringify({ status: 'rejected' }) });
      showToast("So'rov rad etildi", 'fa-ban');
      await loadAdminOverview();
    });
    els.adminRequestsList.appendChild(row);
  }
}

function renderAdminUsers(users, isAdmin) {
  if (!users.length) {
    els.adminUsersList.innerHTML = `<div class="chat-list-empty"><p>Foydalanuvchi topilmadi</p></div>`;
    return;
  }
  els.adminUsersList.innerHTML = '';
  for (const u of users) {
    const row = document.createElement('div');
    row.className = 'admin-row';
    const roleLabel = u.role === 'admin' ? 'Admin' : u.role === 'moderator' ? 'Moderator' : 'User';
    row.innerHTML = `
      <div class="admin-row-info">
        <div class="admin-row-title">
          <span class="u-name"></span>
          <span class="role-badge ${u.role}">${roleLabel}</span>
          <span class="plan-badge ${u.plan}">${u.plan.toUpperCase()}</span>
        </div>
        <div class="admin-row-sub">${u.email} • Kredit: <strong>${u.credits >= 999999 ? 'Cheksiz' : u.credits}</strong></div>
      </div>
      <div class="admin-row-controls">
        <select class="u-plan-select">
          <option value="free" ${u.plan === 'free' ? 'selected' : ''}>Bepul</option>
          <option value="plus" ${u.plan === 'plus' ? 'selected' : ''}>Plus</option>
          <option value="pro" ${u.plan === 'pro' ? 'selected' : ''}>Pro</option>
          <option value="ultra" ${u.plan === 'ultra' ? 'selected' : ''}>Ultra</option>
        </select>
        <button class="btn btn-primary btn-sm u-save-plan-btn">Tarif berish</button>
        ${
          isAdmin && u.role !== 'admin'
            ? `<button class="btn ${u.role === 'moderator' ? 'btn-secondary' : 'btn-glow'} btn-sm u-toggle-mod-btn">
                 <i class="fa-solid fa-user-shield"></i>
                 ${u.role === 'moderator' ? 'Moddan olish' : 'Moderator qilish'}
               </button>`
            : ''
        }
      </div>
    `;
    row.querySelector('.u-name').textContent = u.username;
    row.querySelector('.u-save-plan-btn').addEventListener('click', async () => {
      const planId = row.querySelector('.u-plan-select').value;
      await api('/api/admin/users/plan', {
        method: 'POST',
        body: JSON.stringify({ identifier: u.email, planId })
      });
      showToast(`${u.username} -> ${planId.toUpperCase()} tarifi saqlandi`, 'fa-check');
      await loadAdminOverview();
      if (state.user.email === u.email) await loadMe();
    });

    row.querySelector('.u-toggle-mod-btn')?.addEventListener('click', async () => {
      const nextRole = u.role === 'moderator' ? 'user' : 'moderator';
      await api('/api/admin/users/role', {
        method: 'POST',
        body: JSON.stringify({ identifier: u.email, role: nextRole })
      });
      showToast(`${u.username} -> ${nextRole === 'moderator' ? 'Moderator tayinlandi' : 'Oddiy foydalanuvchiga tushirildi'}`, 'fa-user-shield');
      await loadAdminOverview();
    });

    els.adminUsersList.appendChild(row);
  }
}

function renderAdminPlansEditor(plans) {
  els.adminPlansEditorGrid.innerHTML = '';
  for (const p of plans) {
    const form = document.createElement('form');
    form.className = 'admin-plan-editor';
    form.innerHTML = `
      <div class="plan-top">
        <strong>${p.name} (${p.id.toUpperCase()})</strong>
        <span class="plan-badge ${p.id}">${p.badge}</span>
      </div>
      <label>Narxi (so'm)
        <input type="number" name="priceUzs" min="0" value="${p.priceUzs}" required />
      </label>
      <label>Kreditlar soni
        <input type="number" name="credits" min="0" value="${p.credits}" required />
      </label>
      <label>Maksimal o'lcham (px: 256-2048)
        <input type="number" name="maxResolution" min="256" max="2048" step="64" value="${p.maxResolution}" required />
      </label>
      <label>Sifat qadamlari (steps: 1-16)
        <input type="number" name="steps" min="1" max="16" value="${p.steps}" required />
      </label>
      <label>Sifat yorlig'i
        <input type="text" name="qualityLabel" value="${p.qualityLabel}" required />
      </label>
      <button type="submit" class="btn btn-primary btn-sm btn-block">
        <i class="fa-solid fa-floppy-disk"></i> Tarifni yangilash
      </button>
    `;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      await api(`/api/admin/plans/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          priceUzs: Number(fd.get('priceUzs')),
          credits: Number(fd.get('credits')),
          maxResolution: Number(fd.get('maxResolution')),
          steps: Number(fd.get('steps')),
          qualityLabel: String(fd.get('qualityLabel')).trim()
        })
      });
      showToast(`${p.name} tarifi yangilandi!`, 'fa-circle-check');
      await loadPlans();
      await loadAdminOverview();
    });
    els.adminPlansEditorGrid.appendChild(form);
  }
}

// Event Listeners
els.openSidebarBtn.addEventListener('click', () => toggleMobileSidebar(true));
els.closeSidebarBtn.addEventListener('click', () => toggleMobileSidebar(false));
els.sidebarBackdrop.addEventListener('click', () => toggleMobileSidebar(false));

els.navPills.forEach((pill) => {
  pill.addEventListener('click', () => switchView(pill.dataset.view));
});
els.adminNavBtn?.addEventListener('click', () => switchView('admin'));
els.topAdminBtn?.addEventListener('click', () => switchView('admin'));
els.refreshAdminBtn?.addEventListener('click', loadAdminOverview);
els.adminUserSearch?.addEventListener('input', () => loadAdminOverview());

els.adminAssignPlanForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const identifier = els.adminPlanIdentifier.value.trim();
    const planId = els.adminPlanSelect.value;
    const credits = els.adminPlanCredits.value.trim();
    const res = await api('/api/admin/users/plan', {
      method: 'POST',
      body: JSON.stringify({ identifier, planId, credits })
    });
    showToast(`${res.user.username} -> ${planId.toUpperCase()} tarifi berildi!`, 'fa-circle-check');
    els.adminAssignPlanForm.reset();
    await loadAdminOverview();
    if (state.user?.email === res.user.email) await loadMe();
  } catch (err) {
    showToast(err.message, 'fa-triangle-exclamation');
  }
});

els.adminRoleForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const identifier = els.adminRoleIdentifier.value.trim();
    const role = els.adminRoleSelect.value;
    const res = await api('/api/admin/users/role', {
      method: 'POST',
      body: JSON.stringify({ identifier, role })
    });
    showToast(`${res.user.username} (${res.user.email}) -> ${role === 'moderator' ? 'Moderator tayinlandi' : 'Oddiy foydalanuvchi'}`, 'fa-user-shield');
    els.adminRoleForm.reset();
    await loadAdminOverview();
  } catch (err) {
    showToast(err.message, 'fa-triangle-exclamation');
  }
});

els.newImageChatBtn.addEventListener('click', () => createNewChat('image'));
els.newAiChatBtn.addEventListener('click', () => createNewChat('chat'));
els.refreshGalleryBtn.addEventListener('click', loadGallery);

els.openAuthFromSidebarBtn.addEventListener('click', () => openModal('authModal'));
els.topAuthBtn.addEventListener('click', () => openModal('authModal'));
els.topUpgradeBtn.addEventListener('click', () => switchView('pricing'));
els.topCreditsPill.addEventListener('click', () => {
  if (!state.user) openModal('authModal');
  else switchView('pricing');
});

els.modeBtns.forEach((btn) => {
  btn.addEventListener('click', () => setComposerAction(btn.dataset.action));
});

document.querySelectorAll('.quick-prompt-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    setComposerAction(chip.dataset.action || 'image');
    els.promptInput.value = chip.dataset.prompt;
    autoResizeTextarea();
    els.promptInput.focus();
  });
});

// + Menu & File Upload Listeners
els.plusActionBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  els.plusMenu.classList.toggle('hidden');
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.plus-menu-wrap')) {
    els.plusMenu?.classList.add('hidden');
  }
});

els.triggerFileUploadBtn?.addEventListener('click', () => {
  els.plusMenu.classList.add('hidden');
  els.fileUploadInput.click();
});

document.querySelectorAll('[data-pick-action]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setComposerAction(btn.dataset.pickAction);
    els.plusMenu.classList.add('hidden');
    els.promptInput.focus();
  });
});

els.fileUploadInput?.addEventListener('change', handleFileUploadChange);
els.removeAttachedFileBtn?.addEventListener('click', clearAttachedFile);

els.modelSelect?.addEventListener('change', () => {
  const planRank = { free: 0, plus: 1, pro: 2, ultra: 3 };
  const userRank = planRank[state.user?.plan || 'free'] ?? 0;
  const val = els.modelSelect.value;
  const reqPlan = val === 'astra-6' ? 'ultra' : val === 'opus-4.5' ? 'plus' : 'free';
  if (userRank < planRank[reqPlan]) {
    showToast(`${getSelectedModelLabel()} modeli ${reqPlan.toUpperCase()} tarifidan boshlab ishlaydi!`, 'fa-crown');
  }
});

els.promptInput.addEventListener('input', autoResizeTextarea);
els.promptInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    els.composerForm.requestSubmit();
  }
});
els.composerForm.addEventListener('submit', handleSend);
els.enhancePromptBtn.addEventListener('click', handleEnhancePrompt);

// Auth Modal Tabs & Forms
els.tabLogin.addEventListener('click', () => {
  els.tabLogin.classList.add('active');
  els.tabSignup.classList.remove('active');
  els.loginForm.classList.remove('hidden');
  els.signupForm.classList.add('hidden');
});

els.tabSignup.addEventListener('click', () => {
  els.tabSignup.classList.add('active');
  els.tabLogin.classList.remove('active');
  els.signupForm.classList.remove('hidden');
  els.loginForm.classList.add('hidden');
});

els.loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  els.loginError.classList.add('hidden');
  try {
    const identifier = document.getElementById('loginIdentifier').value.trim();
    const password = document.getElementById('loginPassword').value;
    await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password })
    });
    closeModal('authModal');
    await loadMe();
    showToast('Xush kelibsiz!', 'fa-circle-check');
  } catch (err) {
    els.loginError.textContent = err.message;
    els.loginError.classList.remove('hidden');
  }
});

els.signupForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  els.signupError.classList.add('hidden');
  try {
    const username = document.getElementById('signupUsername').value.trim();
    const email = document.getElementById('signupEmail').value.trim();
    const password = document.getElementById('signupPassword').value;
    await api('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ username, email, password })
    });
    closeModal('authModal');
    await loadMe();
    showToast("Hisobingiz yaratildi! 5 ta bepul kredit berildi.", 'fa-wand-magic-sparkles');
  } catch (err) {
    els.signupError.textContent = err.message;
    els.signupError.classList.remove('hidden');
  }
});

els.logoutBtn.addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' });
  state.user = null;
  state.chats = [];
  state.activeChatId = null;
  state.messages = [];
  updateUserUI();
  renderChats();
  renderMessages();
  renderPlans();
  showToast('Tizimdan chiqdingiz', 'fa-right-from-bracket');
});

els.tgCopyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(els.tgPreviewMessage.textContent);
    showToast('Xabar nusxalandi!', 'fa-check');
  } catch {
    showToast('Nusxalash imkoni bo‘lmadi', 'fa-circle-exclamation');
  }
});

document.querySelectorAll('[data-close-modal]').forEach((el) => {
  el.addEventListener('click', () => closeModal(el.dataset.closeModal));
});

els.mobNavBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.mobView;
    if (target === 'chats') {
      toggleMobileSidebar(true);
      return;
    }
    switchView(target);
  });
});

// Android & iOS soft-keyboard & visualViewport height sync
function setupMobileViewport() {
  const updateHeight = () => {
    const vv = window.visualViewport;
    if (vv) {
      document.documentElement.style.setProperty('--app-height', `${vv.height}px`);
      const keyboardOpen = window.innerHeight - vv.height > 120;
      document.body.classList.toggle('keyboard-open', keyboardOpen);
      if (keyboardOpen) {
        els.messagesContainer.scrollTop = els.messagesContainer.scrollHeight;
      }
    }
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateHeight);
    window.visualViewport.addEventListener('scroll', updateHeight);
    updateHeight();
  }
  els.promptInput?.addEventListener('focus', () => {
    setTimeout(() => {
      els.messagesContainer.scrollTop = els.messagesContainer.scrollHeight;
    }, 260);
  });
}

// Boot
(async function init() {
  setupMobileViewport();
  try {
    const params = new URLSearchParams(window.location.search);
    const authError = params.get('auth_error');
    if (authError) {
      const errBox = document.getElementById('oauthError');
      if (errBox) {
        errBox.textContent = authError;
        errBox.classList.remove('hidden');
      }
      history.replaceState({}, '', window.location.pathname);
    }

    await loadPlans();
    await loadMe();

    if (!state.user || authError) {
      openModal('authModal');
    }
  } catch (err) {
    showToast(err.message, 'fa-triangle-exclamation');
  }
})();
