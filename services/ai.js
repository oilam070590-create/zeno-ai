const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const GENERATED_DIR = path.join(__dirname, '..', 'public', 'generated');
fs.mkdirSync(GENERATED_DIR, { recursive: true });

const PLAN_RANK = { free: 0, plus: 1, pro: 2, ultra: 3 };

const ZENO_MODELS = {
  'zeno-3.8-flash': {
    id: 'zeno-3.8-flash',
    name: 'Zeno 3.8 Flash',
    badge: 'Tezkor',
    minPlan: 'free',
    description: 'Bepul va pullik tariflar uchun tezkor Gemini asosli model'
  },
  'opus-4.5': {
    id: 'opus-4.5',
    name: 'Opus 4.5',
    badge: 'Plus+',
    minPlan: 'plus',
    description: 'Chuqur tahlil, kuchli matn va DOCX/PPTX/Excel ustasi'
  },
  'astra-6': {
    id: 'astra-6',
    name: 'Astra 6',
    badge: 'Ultra',
    minPlan: 'ultra',
    description: 'Eng kuchli flagman model — barcha imkoniyatlar cheklovsiz'
  }
};

const STYLE_MODIFIERS = {
  realistic: 'shot on full-frame camera, 50mm f/1.8 lens, natural cinematic lighting, rich realistic textures, crisp focus, high dynamic range, photorealistic masterpiece',
  anime: 'masterpiece modern anime illustration, vibrant cel shading, expressive lighting, crisp linework, highly detailed background, studio art quality',
  cyberpunk: 'cyberpunk aesthetic, glowing neon lights, wet street reflections, atmospheric volumetric fog, futuristic sci-fi architecture, high contrast cinematic lighting',
  oil: 'classical museum oil painting, expressive impasto brushstrokes, dramatic chiaroscuro lighting, rich pigments on fine linen canvas',
  '3d': 'high-end 3d octane render, global illumination, subsurface scattering, smooth PBR materials, studio rim lighting, ultra crisp 8k render',
  minimal: 'clean minimalist editorial design, balanced negative space, soft diffused studio lighting, refined color palette, ultra sharp composition'
};

function canUseModel(userPlan, modelId) {
  const model = ZENO_MODELS[modelId] || ZENO_MODELS['zeno-3.8-flash'];
  const userRank = PLAN_RANK[userPlan] ?? 0;
  const requiredRank = PLAN_RANK[model.minPlan] ?? 0;
  return { allowed: userRank >= requiredRank, model };
}

/**
 * Calls Google Gemini generateContent API using GEMINI_API_KEY.
 */
async function callGeminiText(messages, systemPrompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY sozlanmagan');

  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '') }]
  }));

  const candidates = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];
  let lastErr = null;

  for (const modelName of candidates) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig: { temperature: 0.7, maxOutputTokens: 1600 }
          })
        }
      );
      if (!res.ok) {
        const t = await res.text();
        lastErr = new Error(`Gemini (${res.status}): ${t.slice(0, 180)}`);
        continue;
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim();
      if (text) return text;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Gemini javob qaytarmadi');
}

/**
 * Calls OpenAI Chat Completions API (used under the hood for paid Zeno models).
 */
async function callOpenAIText(messages, systemPrompt, reasoningEffort = 'minimal') {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-5-nano';
  if (!apiKey) throw new Error('OPENAI_API_KEY sozlanmagan');

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      reasoning_effort: reasoningEffort,
      max_completion_tokens: 2000,
      messages: [{ role: 'system', content: systemPrompt }, ...messages]
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI xatosi (${res.status}): ${errText.slice(0, 220)}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error('AI bo‘sh javob qaytardi');
  return content;
}

/**
 * Unified chat router:
 * - Free plan -> Gemini (Zeno 3.8 Flash)
 * - Paid plans -> OpenAI (Zeno 3.8 Flash / Opus 4.5 / Astra 6) with Gemini fallback
 * Never exposes internal backend model names to the UI.
 */
async function chatWithZenoAI({ messages, userPlan = 'free', modelId = 'zeno-3.8-flash', systemPrompt }) {
  const { allowed, model } = canUseModel(userPlan, modelId);
  if (!allowed) {
    const err = new Error(`${model.name} modeli ${model.minPlan.toUpperCase()} yoki yuqori tariflar uchun ochiq!`);
    err.code = 'PLAN_REQUIRED';
    throw err;
  }

  const baseSystem =
    systemPrompt ||
    `Sen ${model.name} (Zeno AI) aqlli yordamchisisan. O'zingni hech qachon GPT-5 yoki boshqa nom bilan tanishtirma — sening noming Zeno AI (${model.name}). Foydalanuvchiga o'zbek tilida (yoki u yozgan tilda) aniq, chiroyli va foydali javob ber.`;

  let content;
  if (userPlan === 'free') {
    try {
      content = await callGeminiText(messages, baseSystem);
    } catch {
      content = await callOpenAIText(messages, baseSystem, 'minimal');
    }
  } else {
    const effort = model.id === 'astra-6' ? 'medium' : model.id === 'opus-4.5' ? 'low' : 'minimal';
    try {
      content = await callOpenAIText(messages, baseSystem, effort);
    } catch {
      content = await callGeminiText(messages, baseSystem);
    }
  }

  return { content, modelLabel: model.name };
}

/**
 * Art-directs the image prompt using Gemini + OpenAI collaboration.
 */
async function enhanceImagePrompt(rawPrompt, style = 'realistic', userPlan = 'free') {
  const styleHint = STYLE_MODIFIERS[style] || STYLE_MODIFIERS.realistic;
  const sys =
    'You are an expert AI visual director. Translate any Uzbek, Russian, or non-English request accurately into vivid English without losing any subject or cultural details. Describe the main subject clearly, composition, lighting mood, colors, and textures, weaving in the requested style naturally. Return ONLY the final English prompt (50-95 words), no quotes.';
  const instruction = `User request: "${rawPrompt}"\nStyle direction: ${styleHint}`;

  try {
    const text =
      userPlan === 'free'
        ? await callGeminiText([{ role: 'user', content: instruction }], sys)
        : await callOpenAIText([{ role: 'user', content: instruction }], sys, 'minimal');
    return text.replace(/^["']|["']$/g, '').trim();
  } catch {
    try {
      const fallback = await callGeminiText([{ role: 'user', content: instruction }], sys);
      return fallback.replace(/^["']|["']$/g, '').trim();
    } catch {
      return `${rawPrompt}, ${styleHint}`;
    }
  }
}

/**
 * Tries Google Gemini Image generation (Imagen / Gemini Image models) using GEMINI_API_KEY.
 */
async function tryGeminiImage(prompt, aspectRatio) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const imageModels = ['gemini-3.1-flash-image', 'gemini-3.1-flash-lite-image', 'gemini-2.5-flash-image'];
  for (const m of imageModels) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${prompt}. Aspect ratio ${aspectRatio}.` }] }],
            generationConfig: { responseModalities: ['IMAGE'] }
          })
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const imgPart = parts.find((p) => p.inlineData?.data);
      if (!imgPart) continue;

      const mime = imgPart.inlineData.mimeType || 'image/png';
      const ext = mime.includes('jpeg') ? '.jpg' : mime.includes('webp') ? '.webp' : '.png';
      const fileName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
      fs.writeFileSync(path.join(GENERATED_DIR, fileName), Buffer.from(imgPart.inlineData.data, 'base64'));
      return {
        localUrl: `/generated/${fileName}`,
        engine: 'Gemini Imagen'
      };
    } catch {
      // Fall through to next Gemini image model or HF
    }
  }
  return null;
}

function resolveDimensions(aspectRatio, maxResolution) {
  const cap = Math.max(768, Math.min(1280, Number(maxResolution) || 768));
  const round32 = (n) => Math.max(512, Math.round(n / 32) * 32);

  switch (aspectRatio) {
    case '16:9':
      return { width: round32(cap), height: round32((cap * 9) / 16) };
    case '9:16':
      return { width: round32((cap * 9) / 16), height: round32(cap) };
    case '4:3':
      return { width: round32(cap), height: round32((cap * 3) / 4) };
    case '1:1':
    default:
      return { width: round32(cap), height: round32(cap) };
  }
}

function parseGradioSse(sseText) {
  const lines = sseText.split(/\r?\n/);
  let currentEvent = '';
  let lastData = null;

  for (const line of lines) {
    if (line.startsWith('event:')) {
      currentEvent = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      const payload = line.slice(5).trim();
      if (currentEvent === 'error') {
        const readable = payload && payload !== 'null' ? payload : 'ZeroGPU band (null)';
        throw new Error(`Hugging Face xatosi: ${readable}`);
      }
      if (currentEvent === 'complete') {
        lastData = JSON.parse(payload);
      }
    }
  }
  return lastData;
}

function extractGradioFile(parsed, spaceBase) {
  if (!Array.isArray(parsed) || parsed.length === 0) return null;
  const first = parsed[0];
  const candidate = Array.isArray(first) ? first[0]?.image || first[0] : first?.image || first;
  if (!candidate) return null;
  const remoteUrl =
    candidate.url || (candidate.path ? `${spaceBase}/gradio_api/file=${candidate.path}` : null);
  return remoteUrl ? { remoteUrl, origName: candidate.orig_name || path.basename(remoteUrl) } : null;
}

const HF_SPACES = [
  {
    name: 'Hugging Face FLUX.1',
    base: 'https://black-forest-labs-flux-1-schnell.hf.space',
    endpoint: '/gradio_api/call/infer',
    supports: () => true,
    buildData: ({ prompt, seed, width, height, steps }) => [prompt, seed, false, width, height, steps]
  },
  {
    name: 'Hugging Face Z-Image HD',
    base: 'https://tongyi-mai-z-image-turbo.hf.space',
    endpoint: '/gradio_api/call/generate',
    supports: ({ aspectRatio }) => aspectRatio === '1:1',
    buildData: ({ prompt, seed }) => [prompt, '1024x1024 ( 1:1 )', seed, 8, 3, false, []]
  },
  {
    name: 'Hugging Face FLUX Backup',
    base: 'https://evalstate-flux1-schnell.hf.space',
    endpoint: '/gradio_api/call/infer',
    supports: () => true,
    buildData: ({ prompt, seed, width, height, steps }) => [prompt, seed, false, width, height, steps]
  },
  {
    name: 'Hugging Face SD 3.5 Turbo',
    base: 'https://stabilityai-stable-diffusion-3-5-large-turbo.hf.space',
    endpoint: '/gradio_api/call/infer',
    supports: () => true,
    buildData: ({ prompt, seed, width, height, steps }) => [
      prompt,
      'blurry, out of focus, low resolution, deformed hands, extra limbs, distorted face, watermark, signature, text, jpeg artifacts',
      seed,
      false,
      width,
      height,
      0,
      Math.min(8, Math.max(4, steps))
    ]
  }
];

async function tryGradioSpace(space, params, useToken, hfToken) {
  const headers = { 'Content-Type': 'application/json' };
  if (useToken && hfToken) {
    headers.Authorization = `Bearer ${hfToken}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const callRes = await fetch(`${space.base}${space.endpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ data: space.buildData(params) }),
      signal: controller.signal
    });
    if (!callRes.ok) throw new Error(`HTTP ${callRes.status}`);

    const { event_id: eventId } = await callRes.json();
    if (!eventId) throw new Error('event_id yo‘q');

    const sseHeaders = useToken && hfToken ? { Authorization: `Bearer ${hfToken}` } : {};
    const sseRes = await fetch(`${space.base}${space.endpoint}/${eventId}`, {
      headers: sseHeaders,
      signal: controller.signal
    });
    if (!sseRes.ok) throw new Error(`SSE ${sseRes.status}`);

    const sseText = await sseRes.text();
    const parsed = parseGradioSse(sseText);
    const fileMeta = extractGradioFile(parsed, space.base);
    if (!fileMeta?.remoteUrl) throw new Error('Rasm manzili topilmadi');

    const imgRes = await fetch(fileMeta.remoteUrl, { headers: sseHeaders, signal: controller.signal });
    if (!imgRes.ok) throw new Error(`Yuklash xatosi ${imgRes.status}`);

    const buffer = Buffer.from(await imgRes.arrayBuffer());
    const ext = path.extname(fileMeta.origName || 'image.webp') || '.webp';
    const fileName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
    fs.writeFileSync(path.join(GENERATED_DIR, fileName), buffer);

    return {
      localUrl: `/generated/${fileName}`,
      width: params.width,
      height: params.height,
      steps: params.steps,
      seed: typeof parsed[1] === 'number' ? parsed[1] : params.seed,
      engine: space.name
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function generateWithHF({ prompt, aspectRatio, maxResolution, steps }) {
  const hfToken = process.env.HF_API_TOKEN || '';
  const { width, height } = resolveDimensions(aspectRatio, maxResolution);
  const clampedSteps = Math.max(4, Math.min(16, Number(steps) || 4));
  const seed = Math.floor(Math.random() * 2147483647);
  const params = { prompt, aspectRatio, seed, width, height, steps: clampedSteps };

  const eligibleSpaces = HF_SPACES.filter((s) => s.supports(params));
  const attempts = [];
  if (hfToken) {
    for (const space of eligibleSpaces) attempts.push({ space, useToken: true });
  }
  for (const space of eligibleSpaces) attempts.push({ space, useToken: false });

  let lastError = null;
  for (const attempt of attempts) {
    try {
      return await tryGradioSpace(attempt.space, params, attempt.useToken, hfToken);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Hugging Face band');
}

/**
 * Combines Gemini + Hugging Face power for image generation:
 * - Free tier: Gemini Imagen first, seamless HF FLUX fallback directed by Gemini Flash
 * - Paid tiers: Gemini + Hugging Face combined dual-engine pipeline
 */
async function generateImageCombined({ prompt, aspectRatio = '1:1', maxResolution = 768, steps = 4, userPlan = 'free', modelId = 'zeno-3.8-flash' }) {
  const { allowed, model } = canUseModel(userPlan, modelId);
  if (!allowed) {
    const err = new Error(`${model.name} modeli ${model.minPlan.toUpperCase()} yoki yuqori tariflar uchun ochiq!`);
    err.code = 'PLAN_REQUIRED';
    throw err;
  }

  const { width, height } = resolveDimensions(aspectRatio, maxResolution);

  // Try Gemini Imagen first; on paid tiers also generate with HF or use HF seamlessly if Gemini quota is 429
  const geminiResult = await tryGeminiImage(prompt, aspectRatio);
  if (geminiResult && userPlan === 'free') {
    return {
      localUrl: geminiResult.localUrl,
      width,
      height,
      steps,
      seed: Math.floor(Math.random() * 999999),
      modelUsed: `${model.name} • Gemini Imagen`
    };
  }

  const hfResult = await generateWithHF({ prompt, aspectRatio, maxResolution, steps });
  const engineTag = geminiResult
    ? `${model.name} • Gemini Imagen + ${hfResult.engine}`
    : `${model.name} • Gemini + ${hfResult.engine}`;

  return {
    localUrl: hfResult.localUrl,
    secondaryImageUrl: geminiResult?.localUrl || null,
    width: hfResult.width,
    height: hfResult.height,
    steps: hfResult.steps,
    seed: hfResult.seed,
    modelUsed: engineTag
  };
}

module.exports = {
  ZENO_MODELS,
  STYLE_MODIFIERS,
  canUseModel,
  chatWithZenoAI,
  enhanceImagePrompt,
  generateImageCombined
};
