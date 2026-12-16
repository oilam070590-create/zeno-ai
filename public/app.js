const state = {
  user: null,
  plans: [],
  chats: [],
  activeChatId: null,
  messages: [],
  activeView: 'studio',
  composerAction: 'general_chat',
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

const MODE_LABELS = {
  general_chat: 'General Chat',
  study_coach: 'Study & Exam Coach',
  scam_guard: 'Scam & Link Guard',
  visual_aid: 'Visual Study Aid',
  docx: 'Word',
  pptx: 'PowerPoint',
  xlsx: 'Excel'
};

function escapeHtml(value) {
  const chars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, (char) => chars[char]);
}

function mediaUrl(value) {
  return /^\/generated\/[\w.-]+\.(webp|png|jpe?g|docx|pptx|xlsx)$/i.test(value) || value === '/demo-water-cycle.webp'
    ? value
    : '#';
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(t(data.error || 'Something went wrong. Please try again.'));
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
  toast.querySelector('span').textContent = t(message);
  els.toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3800);
}

const modalFocus = new Map();

function openModal(id) {
  const dialog = document.getElementById(id);
  if (!dialog?.classList.contains('hidden')) return;
  modalFocus.set(id, document.activeElement);
  dialog.classList.remove('hidden');
  dialog.querySelector('.modal-close')?.focus();
}

function closeModal(id) {
  document.getElementById(id)?.classList.add('hidden');
  modalFocus.get(id)?.focus();
  modalFocus.delete(id);
}

document.addEventListener('keydown', (event) => {
  const dialog = document.querySelector('.modal:not(.hidden)');
  if (!dialog) return;
  if (event.key === 'Escape') closeModal(dialog.id);
  if (event.key !== 'Tab') return;
  const focusable = [...dialog.querySelectorAll('button:not([disabled]), a[href], input, select')]
    .filter((element) => element.getClientRects().length && element.getAttribute('aria-disabled') !== 'true');
  const first = focusable[0];
  const last = focusable.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
});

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
    els.topbarTitle.textContent = t('My gallery');
    loadGallery();
  } else if (viewName === 'pricing') {
    els.topbarTitle.textContent = t('Plans');
  } else if (viewName === 'admin') {
    els.topbarTitle.textContent = t(state.user?.isAdmin ? 'Admin Panel' : 'Moderator Panel');
    loadAdminOverview();
  } else {
    const active = state.chats.find((c) => c.id === state.activeChatId);
    els.topbarTitle.textContent = active ? t(active.title) : 'Zeno AI';
  }
  toggleMobileSidebar(false);
}

function updateUserUI() {
  const u = state.user;
  document.getElementById('heroDemoBtn').classList.toggle('hidden', Boolean(u));
  document.getElementById('authDemoBtn').classList.toggle('hidden', Boolean(u));
  els.topCreditsPill.classList.toggle('hidden', !u);
  if (!u) {
    els.userCard.classList.add('hidden');
    els.openAuthFromSidebarBtn.classList.remove('hidden');
    els.topAuthBtn.classList.remove('hidden');
    els.adminNavBtn.classList.add('hidden');
    els.topAdminBtn.classList.add('hidden');
    els.mobAdminBtn?.classList.add('hidden');
    els.topCreditsText.textContent = t('Sign in required');
    if (state.activeView === 'admin') switchView('studio');
    return;
  }

  els.userCard.classList.remove('hidden');
  els.openAuthFromSidebarBtn.classList.add('hidden');
  els.topAuthBtn.classList.toggle('hidden', !u.isGuest);

  const isStaff = Boolean(u.isStaff);
  els.adminNavBtn.classList.toggle('hidden', !isStaff);
  els.topAdminBtn.classList.toggle('hidden', !isStaff);
  els.mobAdminBtn?.classList.toggle('hidden', !isStaff);
  if (isStaff) {
    const label = t(u.isAdmin ? 'Admin Panel' : 'Moderator Panel');
    els.adminNavLabel.textContent = label;
    els.topAdminBtn.querySelector('span').textContent = t(u.isAdmin ? 'Admin' : 'Moderator');
    if (els.mobAdminBtn) {
      els.mobAdminBtn.querySelector('span').textContent = t(u.isAdmin ? 'Admin' : 'Moderator');
    }
  } else if (state.activeView === 'admin') {
    switchView('studio');
  }

  const plan = u.planDetails || { id: u.plan, name: u.plan.toUpperCase(), unlimited: false };
  const creditsLabel = plan.unlimited ? t('Unlimited') : `${u.credits} ${t('credits')}`;

  els.userAvatarLetter.textContent = u.username.slice(0, 1).toUpperCase();
  els.sidebarUsername.textContent = u.isGuest ? t('Guest') : u.username;
  els.sidebarPlanBadge.textContent = t(plan.name);
  els.sidebarPlanBadge.className = `plan-badge ${plan.id}`;
  els.sidebarCredits.textContent = creditsLabel;
  els.topCreditsText.textContent = `${t(plan.name)} • ${creditsLabel}`;
}

function renderChats() {
  els.chatCountBadge.textContent = String(state.chats.length);
  if (state.chats.length === 0) {
    els.chatList.innerHTML = `
      <div class="chat-list-empty">
        <i class="fa-regular fa-folder-open"></i>
        <p>${state.user ? 'Start a new conversation.' : 'Sign in to save chats.'}</p>
      </div>
    `;
    localize(els.chatList);
    return;
  }

  els.chatList.innerHTML = '';
  for (const chat of state.chats) {
    const item = document.createElement('div');
    item.className = `chat-item ${chat.id === state.activeChatId ? 'active' : ''}`;
    item.innerHTML = `
      <div class="chat-item-icon">
        ${chat.last_image_url ? `<img src="${mediaUrl(chat.last_image_url)}" alt="" />` : `<i class="fa-solid ${chat.mode === 'chat' ? 'fa-comments' : 'fa-wand-magic-sparkles'}"></i>`}
      </div>
      <div class="chat-item-info">
        <div class="chat-item-title"></div>
        <div class="chat-item-meta">${chat.message_count || 0} ${t('messages')}</div>
      </div>
      <button class="chat-delete-btn" title="Delete chat">
        <i class="fa-regular fa-trash-can"></i>
      </button>
    `;
    item.querySelector('.chat-item-title').textContent = t(chat.title);
    item.addEventListener('click', (e) => {
      if (e.target.closest('.chat-delete-btn')) return;
      selectChat(chat.id);
      switchView('studio');
    });
    item.querySelector('.chat-delete-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      deleteChat(chat.id);
    });
    localize(item);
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

    if (msg.role === 'assistant') {
      const meta = document.createElement('div');
      meta.className = 'message-meta';
      meta.textContent = [t(MODE_LABELS[msg.mode] || 'General Chat'), t(msg.model_used || 'Zeno AI')].join(' · ');
      bubble.appendChild(meta);
    }

    const details = readReplyDetails(msg.reply_json);
    if (details.comparison) {
      const comparison = document.createElement('div');
      comparison.className = 'comparison-grid';
      for (const reply of details.comparison) {
        const card = document.createElement('section');
        card.className = 'comparison-card';
        const heading = document.createElement('h3');
        heading.textContent = reply.modelLabel;
        card.appendChild(heading);
        appendAnswer(card, reply);
        comparison.appendChild(card);
      }
      bubble.appendChild(comparison);
    }
    if (!details.comparison || details.demo) {
      appendAnswer(bubble, { risk: details.risk, content: details.example || msg.content });
    }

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
        <img src="${mediaUrl(msg.image_url)}" alt="Zeno AI study visual" loading="lazy" />
        <div class="msg-image-actions">
          <span><i class="fa-solid fa-microchip"></i> ${escapeHtml(t(msg.model_used || 'Zeno AI'))}</span>
          <a href="${mediaUrl(msg.image_url)}" download class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-download"></i> Download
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
            <div class="doc-card-sub">${escapeHtml((msg.file_type || 'DOC').toUpperCase())} • ${escapeHtml(t(msg.model_used || 'Zeno AI'))}</div>
          </div>
        </div>
        <a href="${mediaUrl(msg.file_url)}" download="${escapeHtml(msg.file_name)}" class="btn btn-primary btn-sm">
          <i class="fa-solid fa-download"></i> Download
        </a>
      `;
      docCard.querySelector('.doc-card-name').textContent = msg.file_name || 'zeno-document';
      bubble.appendChild(docCard);
    }

    row.appendChild(avatar);
    row.appendChild(bubble);
    localize(row);
    els.messagesList.appendChild(row);
  }

  els.messagesContainer.scrollTop = els.messagesContainer.scrollHeight;
}

function readReplyDetails(raw) {
  try {
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

function appendAnswer(container, reply) {
  if (!reply.risk) {
    const text = document.createElement('div');
    text.className = 'msg-text';
    text.textContent = reply.unavailable ? t('Unavailable right now.') : reply.content;
    container.appendChild(text);
    return;
  }

  const { riskScore, redFlags, nextStep } = reply.risk;
  const card = document.createElement('div');
  card.className = 'risk-card';
  card.dataset.level = riskScore >= 65 ? 'high' : riskScore >= 30 ? 'medium' : 'low';
  const heading = document.createElement('div');
  heading.className = 'risk-heading';
  heading.textContent = `${t('Risk Score')} · ${riskScore}%`;
  const meter = document.createElement('meter');
  meter.max = 100;
  meter.value = riskScore;
  meter.setAttribute('aria-label', t('Risk Score'));
  const flags = document.createElement('ul');
  for (const redFlag of redFlags) {
    const item = document.createElement('li');
    item.textContent = redFlag;
    flags.appendChild(item);
  }
  const advice = document.createElement('p');
  advice.textContent = nextStep;
  const scope = document.createElement('small');
  scope.textContent = t('Estimate based on visible signs. A low score does not establish safety.');
  card.append(heading, meter, flags, advice, scope);
  container.appendChild(card);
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
  localize(row);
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
  const telegram = document.getElementById('openTelegramBtn');
  if (data.telegramBotUrl) {
    telegram.href = data.telegramBotUrl;
    telegram.removeAttribute('aria-disabled');
  } else {
    telegram.removeAttribute('href');
    telegram.setAttribute('aria-disabled', 'true');
    telegram.title = t('The Telegram bot is not configured.');
    telegram.addEventListener('click', showTelegramStatus);
  }
  for (const [id, enabled] of [['googleLoginBtn', data.oauth.googleConfigured], ['githubLoginBtn', data.oauth.githubConfigured]]) {
    const link = document.getElementById(id);
    link.title = enabled ? '' : t('This sign-in provider is not configured.');
  }
  renderPlans();
}

function showTelegramStatus(event) {
  event.preventDefault();
  showToast('The Telegram bot is not configured.');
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
      .map((f) => `<li><i class="fa-solid fa-circle-check"></i><span>${escapeHtml(t(f))}</span></li>`)
      .join('');

    let actionBtnHtml = '';
    if (plan.id === 'free') {
      actionBtnHtml = `<button class="btn btn-secondary btn-block" disabled>${isCurrent ? 'Your plan' : "Free plan"}</button>`;
    } else if (isCurrent) {
      actionBtnHtml = `<button class="btn btn-secondary btn-block" disabled><i class="fa-solid fa-check"></i> Active plan</button>`;
    } else {
      actionBtnHtml = `
        <button class="btn ${plan.id === 'ultra' ? 'btn-glow' : 'btn-primary'} btn-block activate-plan-btn" data-plan-id="${plan.id}">
          <i class="fa-brands fa-telegram"></i>
          <span>Activate</span>
        </button>
      `;
    }

    card.innerHTML = `
      <div class="plan-top">
        <span class="plan-name">${escapeHtml(t(plan.name))}</span>
        <span class="${badgeClass}">${escapeHtml(t(plan.badge))}</span>
      </div>
      <div class="plan-price-row">
        <span class="plan-price">${plan.priceLabel}</span>
        <span class="plan-period">/ ${escapeHtml(t(plan.period))}</span>
      </div>
      <div class="plan-quality-tag">
        <i class="fa-solid fa-wand-magic-sparkles"></i>
        <span>${escapeHtml(t(plan.qualityLabel))}</span>
      </div>
      <ul class="plan-features">${featuresHtml}</ul>
      ${actionBtnHtml}
    `;

    card.querySelector('.activate-plan-btn')?.addEventListener('click', () => activatePlan(plan));
    localize(card);
    els.pricingGrid.appendChild(card);
  }
}

async function activatePlan(plan) {
  if (!state.user) return openModal('authModal');
  try {
    const { telegramUrl, prefilledMessage } = await api('/api/plans/request', {
      method: 'POST',
      body: JSON.stringify({ planId: plan.id })
    });
    els.tgModalTitle.textContent = `${t('Activate plan')} · ${plan.name}`;
    els.tgPreviewMessage.textContent = prefilledMessage;
    els.tgDirectLink.href = telegramUrl;
    openModal('telegramModal');
  } catch (error) {
    showToast(error.message, 'fa-triangle-exclamation');
  }
}

async function loadMe() {
  const data = await api('/api/auth/me');
  state.user = data.user;
  updateUserUI();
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
  if (state.activeChatId !== chatId) return;
  state.messages = data.messages;
  if (state.activeView === 'studio') {
    els.topbarTitle.textContent = t(data.chat.title);
  }
  const lastMode = data.messages.at(-1)?.mode || data.chat.mode;
  setComposerAction(({ chat: 'general_chat', image: 'visual_aid' })[lastMode] || lastMode);
  renderMessages();
}

async function createNewChat(mode = 'general_chat') {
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
  showToast("Chat deleted.", 'fa-trash');
}

async function loadGallery() {
  if (!state.user) {
    els.galleryGrid.innerHTML = `
      <div class="chat-list-empty" style="grid-column: 1 / -1;">
        <i class="fa-solid fa-lock"></i>
        <p>Sign in to view your gallery.</p>
      </div>
    `;
    localize(els.galleryGrid);
    return;
  }
  const data = await api('/api/gallery');
  if (!data.images.length) {
    els.galleryGrid.innerHTML = `
      <div class="chat-list-empty" style="grid-column: 1 / -1;">
        <i class="fa-regular fa-images"></i>
        <p>Your study visuals will appear here.</p>
      </div>
    `;
    localize(els.galleryGrid);
    return;
  }

  els.galleryGrid.innerHTML = '';
  for (const img of data.images) {
    const card = document.createElement('div');
    card.className = 'gallery-card';
    card.innerHTML = `
      <img src="${mediaUrl(img.image_url)}" alt="AI study visual" loading="lazy" />
      <div class="gallery-card-body">
        <div class="gallery-card-prompt"></div>
        <div class="gallery-card-footer">
          <span>${escapeHtml(t(img.quality || 'Demo sample'))}</span>
          <a href="${mediaUrl(img.image_url)}" download class="btn btn-secondary btn-sm">
            <i class="fa-solid fa-download"></i>
          </a>
        </div>
      </div>
    `;
    card.querySelector('.gallery-card-prompt').textContent = img.enhanced_prompt || img.content;
    card.querySelector('img').addEventListener('click', () => {
      openLightbox(img.image_url, img.enhanced_prompt || img.content);
    });
    localize(card);
    els.galleryGrid.appendChild(card);
  }
}

function setComposerAction(action) {
  state.composerAction = Object.hasOwn(MODE_LABELS, action) ? action : 'general_chat';
  const mode = state.composerAction;
  const visual = mode === 'visual_aid';
  for (const button of els.modeBtns) {
    const selected = button.dataset.action === mode;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', selected);
  }
  els.imageOptionsBar.classList.toggle('hidden', !visual);
  document.getElementById('modelPicker').classList.toggle('hidden', visual);
  els.enhancePromptBtn.classList.toggle('hidden', !visual);
  const placeholders = {
    general_chat: 'Ask Zeno AI a question…',
    study_coach: 'Enter a topic for a lesson and a three-question quiz…',
    scam_guard: 'Paste a suspicious message or link…',
    visual_aid: 'Describe a diagram or illustration for your lesson…',
    docx: 'Enter a topic for a Word document…',
    pptx: 'Enter a topic for a PowerPoint presentation…',
    xlsx: 'Enter a topic for an Excel spreadsheet…'
  };
  els.promptInput.placeholder = t(placeholders[mode]);
  const labels = { visual_aid: 'Generate', docx: 'Create DOCX', pptx: 'Create PPTX', xlsx: 'Create Excel' };
  els.sendBtn.querySelector('span').textContent = t(labels[mode] || 'Send');
  els.sendBtn.setAttribute('aria-label', t(labels[mode] || 'Send'));
  updateModeHint();
}

function updateModeHint() {
  const mode = state.composerAction;
  const model = els.modelSelect.value;
  const hint = document.getElementById('modeHint');
  const provider = mode === 'scam_guard' ? 'Zeno Nano' : 'Zeno Flash';
  hint.textContent = mode === 'visual_aid' ? 'Zeno Visual' : (model === 'auto' ? provider : '');
  hint.classList.toggle('hidden', !hint.textContent);
}

async function handleSend(event) {
  event.preventDefault();
  if (state.busy) return;
  if (!state.user) {
    openModal('authModal');
    return;
  }
  const prompt = els.promptInput.value.trim();
  const attached = state.uploadedFile;
  if (!prompt && !attached) return;

  const mode = state.composerAction;
  const modelId = els.modelSelect.value;
  state.busy = true;
  els.sendBtn.disabled = true;

  try {
    if (!state.activeChatId) await createNewChat(mode);
    const chatId = state.activeChatId;
    appendLoadingBubble(t(mode === 'visual_aid' ? 'Creating your visual…' : 'Preparing your reply…'));
    const response = await api(`/api/chats/${chatId}/message`, {
      method: 'POST',
      body: JSON.stringify({
        prompt, mode, modelId, language: locale,
        style: els.styleSelect.value,
        aspectRatio: els.aspectSelect.value,
        autoEnhance: els.autoEnhanceCheck.checked,
        uploadedContext: attached?.extractedText || '',
        uploadedFileName: attached?.fileName || ''
      })
    });

    state.user = response.user;
    if (state.activeChatId === chatId) {
      if (els.promptInput.value.trim() === prompt) {
        els.promptInput.value = '';
        autoResizeTextarea();
      }
      if (state.uploadedFile === attached) clearAttachedFile();
      state.messages.push(response.userMessage, response.assistantMessage);
      renderMessages();
    }
    updateUserUI();
    await loadChats();
    if (state.activeView === 'studio') {
      const active = state.chats.find((chat) => chat.id === state.activeChatId);
      els.topbarTitle.textContent = active ? t(active.title) : t('Zeno AI');
    }
  } catch (error) {
    showToast(error.message, 'fa-triangle-exclamation');
  } finally {
    removeLoadingBubble();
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
  showToast('Uploading file…', 'fa-spinner');

  try {
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to upload the file.');

    state.uploadedFile = { fileName: data.fileName, extractedText: data.extractedText };
    els.attachedFileName.textContent = `${data.fileName} (${Math.max(1, Math.round(data.size / 1024))} KB)`;
    els.attachedFileChip.classList.remove('hidden');

    if (state.composerAction === 'image') {
      setComposerAction('chat');
    }
    showToast('File uploaded.', 'fa-circle-check');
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
    showToast('Enter an image description first.', 'fa-pen');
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
    showToast('Image prompt updated.', 'fa-wand-magic-sparkles');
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

    els.adminPanelHeading.textContent = t(isAdmin ? 'Admin Panel' : 'Moderator Panel');
    els.adminPanelSubheading.textContent = isAdmin
      ? t("Manage plans, users, and moderators.")
      : t("Review activation requests and assign plans.");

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
  const cards = [
    ['Total users', stats.totalUsers, 'fa-users'],
    ['Total requests', stats.totalRequests, 'fa-comments'],
    ['Most used mode', t(MODE_LABELS[stats.mostUsedMode] || 'No requests yet'), 'fa-chart-simple'],
    ['Demo requests', stats.demoRequests, 'fa-flask']
  ];
  els.adminStatsGrid.innerHTML = cards.map(([label, value, icon]) => `
    <div class="stat-card">
      <div class="stat-icon"><i class="fa-solid ${icon}" aria-hidden="true"></i></div>
      <div><div class="stat-value">${escapeHtml(value)}</div><div class="stat-label">${escapeHtml(t(label))}</div></div>
    </div>
  `).join('');

  const counts = new Map(stats.modeBreakdown.map(({ mode, cnt }) => [mode, cnt]));
  const orderedModes = Object.keys(MODE_LABELS).filter((mode) => !['docx', 'pptx', 'xlsx'].includes(mode) || counts.has(mode));
  document.getElementById('modeBreakdown').innerHTML = orderedModes.map((mode) =>
    `<div><span>${escapeHtml(t(MODE_LABELS[mode]))}</span><strong>${counts.get(mode) || 0}</strong></div>`
  ).join('');

  document.getElementById('modelBreakdown').innerHTML = stats.modelBreakdown.length
    ? stats.modelBreakdown.map(({ model, count, percent }) =>
        `<div><span>${escapeHtml(model)}</span><strong>${percent}% · ${count}</strong></div>`
      ).join('')
    : `<p>${escapeHtml(t('No live model usage yet.'))}</p>`;
}

function renderAdminRequests(requests) {
  if (!requests.length) {
    els.adminRequestsList.innerHTML = `<div class="chat-list-empty"><p>No activation requests yet.</p></div>`;
    localize(els.adminRequestsList);
    return;
  }
  els.adminRequestsList.innerHTML = '';
  for (const r of requests) {
    const row = document.createElement('div');
    row.className = 'admin-row';
    const statusText = r.status === 'approved' ? 'Approved' : r.status === 'rejected' ? 'Rejected' : 'Pending';
    row.innerHTML = `
      <div class="admin-row-info">
        <div class="admin-row-title">
          <span class="req-user"></span>
          <span class="plan-badge ${r.plan_id}">${r.plan_id.toUpperCase()}</span>
          <span class="status-badge ${r.status}">${statusText}</span>
        </div>
        <div class="admin-row-sub">${escapeHtml(r.email)} • ${Number(r.amount_uzs).toLocaleString(locale)} UZS</div>
      </div>
      <div class="admin-row-controls">
        ${
          r.status === 'pending'
            ? `<button class="btn btn-primary btn-sm approve-req-btn"><i class="fa-solid fa-check"></i> Approve</button>
               <button class="btn btn-secondary btn-sm reject-req-btn"><i class="fa-solid fa-xmark"></i> Reject</button>`
            : `<button class="btn btn-secondary btn-sm approve-req-btn"><i class="fa-solid fa-rotate"></i> Reactivate</button>`
        }
      </div>
    `;
    row.querySelector('.req-user').textContent = r.username;
    row.querySelector('.approve-req-btn')?.addEventListener('click', async () => {
      await api(`/api/admin/requests/${r.id}`, { method: 'POST', body: JSON.stringify({ status: 'approved' }) });
      showToast('Plan activated.', 'fa-circle-check');
      await loadAdminOverview();
      if (state.user.email === r.email) await loadMe();
    });
    row.querySelector('.reject-req-btn')?.addEventListener('click', async () => {
      await api(`/api/admin/requests/${r.id}`, { method: 'POST', body: JSON.stringify({ status: 'rejected' }) });
      showToast("Request rejected.", 'fa-ban');
      await loadAdminOverview();
    });
    localize(row);
    els.adminRequestsList.appendChild(row);
  }
}

function renderAdminUsers(users, isAdmin) {
  if (!users.length) {
    els.adminUsersList.innerHTML = `<div class="chat-list-empty"><p>User not found</p></div>`;
    localize(els.adminUsersList);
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
        <div class="admin-row-sub">${escapeHtml(u.email)} • Credits <strong>${u.credits >= 999999 ? 'Unlimited' : u.credits}</strong></div>
      </div>
      <div class="admin-row-controls">
        <select class="u-plan-select">
          <option value="free" ${u.plan === 'free' ? 'selected' : ''}>Free</option>
          <option value="plus" ${u.plan === 'plus' ? 'selected' : ''}>Plus</option>
          <option value="pro" ${u.plan === 'pro' ? 'selected' : ''}>Pro</option>
          <option value="ultra" ${u.plan === 'ultra' ? 'selected' : ''}>Ultra</option>
        </select>
        <button class="btn btn-primary btn-sm u-save-plan-btn">Assign plan</button>
        ${
          isAdmin && u.role !== 'admin'
            ? `<button class="btn ${u.role === 'moderator' ? 'btn-secondary' : 'btn-glow'} btn-sm u-toggle-mod-btn">
                 <i class="fa-solid fa-user-shield"></i>
                 ${u.role === 'moderator' ? 'Remove moderator role' : 'Make moderator'}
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
      showToast('Plan saved.', 'fa-check');
      await loadAdminOverview();
      if (state.user.email === u.email) await loadMe();
    });

    row.querySelector('.u-toggle-mod-btn')?.addEventListener('click', async () => {
      const nextRole = u.role === 'moderator' ? 'user' : 'moderator';
      await api('/api/admin/users/role', {
        method: 'POST',
        body: JSON.stringify({ identifier: u.email, role: nextRole })
      });
      showToast('Role updated.', 'fa-user-shield');
      await loadAdminOverview();
    });

    localize(row);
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
        <strong>${escapeHtml(t(p.name))} (${p.id.toUpperCase()})</strong>
        <span class="plan-badge ${p.id}">${escapeHtml(t(p.badge))}</span>
      </div>
      <label>Price (UZS)
        <input type="number" name="priceUzs" min="0" value="${p.priceUzs}" required />
      </label>
      <label>Number of credits
        <input type="number" name="credits" min="0" value="${p.credits}" required />
      </label>
      <label>Maximum size (256–2048 px)
        <input type="number" name="maxResolution" min="256" max="2048" step="64" value="${p.maxResolution}" required />
      </label>
      <label>Generation steps (1–16)
        <input type="number" name="steps" min="1" max="16" value="${p.steps}" required />
      </label>
      <label>Quality label
        <input type="text" name="qualityLabel" value="${escapeHtml(p.qualityLabel)}" required />
      </label>
      <button type="submit" class="btn btn-primary btn-sm btn-block">
        <i class="fa-solid fa-floppy-disk"></i> Update plan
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
      showToast('Plan updated.', 'fa-circle-check');
      await loadPlans();
      await loadAdminOverview();
    });
    localize(form);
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
    showToast('Plan assigned.', 'fa-circle-check');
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
    showToast('Role updated.', 'fa-user-shield');
    els.adminRoleForm.reset();
    await loadAdminOverview();
  } catch (err) {
    showToast(err.message, 'fa-triangle-exclamation');
  }
});

els.newImageChatBtn.addEventListener('click', () => createNewChat('visual_aid'));
els.newAiChatBtn.addEventListener('click', () => createNewChat('general_chat'));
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
    setComposerAction(chip.dataset.action);
    els.promptInput.value = t(chip.dataset.prompt);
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

els.modelSelect.addEventListener('change', updateModeHint);

let startingGuest = false;
async function tryDemo() {
  if (startingGuest || state.user) return;
  startingGuest = true;
  const buttons = [document.getElementById('heroDemoBtn'), document.getElementById('authDemoBtn')];
  buttons.forEach((button) => { button.disabled = true; });
  const selectedMode = state.composerAction;
  try {
    await api('/api/auth/demo', { method: 'POST' });
    closeModal('authModal');
    await loadMe();
    setComposerAction(selectedMode);
    switchView('studio');
    els.promptInput.focus();
    showToast('You are in demo mode.', 'fa-circle-check');
  } catch (error) {
    showToast(error.message, 'fa-triangle-exclamation');
  } finally {
    startingGuest = false;
    buttons.forEach((button) => { button.disabled = false; });
  }
}

document.getElementById('heroDemoBtn').addEventListener('click', tryDemo);
document.getElementById('authDemoBtn').addEventListener('click', tryDemo);
document.getElementById('settingsBtn').addEventListener('click', () => openModal('settingsModal'));

const languageSelect = document.getElementById('languageSelect');
const themeSelect = document.getElementById('themeSelect');
languageSelect.value = locale;
themeSelect.value = document.documentElement.dataset.theme;
languageSelect.addEventListener('change', () => {
  setPreference('zeno-language', languageSelect.value);
  location.reload();
});
themeSelect.addEventListener('change', () => {
  setPreference('zeno-theme', themeSelect.value);
  applyTheme(themeSelect.value);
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
    showToast('Welcome back!', 'fa-circle-check');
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
    showToast("Your account is ready.", 'fa-wand-magic-sparkles');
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
  showToast('Signed out.', 'fa-right-from-bracket');
});

els.tgCopyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(els.tgPreviewMessage.textContent);
    showToast('Message copied.', 'fa-check');
  } catch {
    showToast('Unable to copy the message.', 'fa-circle-exclamation');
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
  localize(document.body);
  setComposerAction('general_chat');
  setupMobileViewport();
  try {
    const params = new URLSearchParams(window.location.search);
    const authError = params.get('auth_error');
    if (authError) {
      const errBox = document.getElementById('oauthError');
      if (errBox) {
        errBox.textContent = t(authError);
        errBox.classList.remove('hidden');
      }
      history.replaceState({}, '', window.location.pathname);
    }

    await loadPlans();
    await loadMe();

    if (authError) {
      openModal('authModal');
    }
  } catch (err) {
    showToast(err.message, 'fa-triangle-exclamation');
  }
})();
