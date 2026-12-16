const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { GENERATED_DIR } = require('./storage');

const ZENO_MODELS = {
  auto: { id: 'auto', name: 'Auto (Recommended)' },
  'zeno-flash': { id: 'zeno-flash', name: 'Zeno Flash' },
  'zeno-nano': { id: 'zeno-nano', name: 'Zeno Nano' },
  compare: { id: 'compare', name: 'Compare Zeno models' }
};
const PROVIDER_MODEL = {
  'zeno-flash': 'gemini-2.5-flash',
  'zeno-nano': 'gpt-5-nano',
  'gemini-2.5-flash': 'gemini-2.5-flash',
  'gpt-5-nano': 'gpt-5-nano',
  compare: 'compare'
};

function zenoModelName(label) {
  if (['Demo sample', 'Zeno Flash', 'Zeno Nano', 'Zeno Visual', 'Compare Zeno models'].includes(label)) return label;
  if (label === 'Compare' || /Gemini.*GPT/i.test(label)) return 'Compare Zeno models';
  if (/^(?:Gemini|Zeno .*Flash)/i.test(label)) return 'Zeno Flash';
  if (/^(?:GPT-5|OpenAI)/i.test(label)) return 'Zeno Nano';
  if (/^(?:Hugging Face|Zeno Imagen|Zeno Face|FLUX)/i.test(label)) return 'Zeno Visual';
  return label ? 'Zeno (Historical)' : null;
}

const STYLE_MODIFIERS = {
  realistic: 'realistic lighting and natural textures',
  anime: 'anime illustration with clean linework',
  cyberpunk: 'cyberpunk palette and cinematic lighting',
  oil: 'classical oil painting with rich pigments',
  '3d': '3D illustration with softly lit materials',
  minimal: 'clean educational diagram with balanced layout'
};

class AIServiceError extends Error {
  constructor(message) {
    super(message);
    this.code = 'AI_UNAVAILABLE';
  }
}

async function callInternal(endpoint, body) {
  let response;
  try {
    response = await fetch(`http://127.0.0.1:${process.env.AI_PORT || 8787}/${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': process.env.AI_INTERNAL_TOKEN || ''
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(145000)
    });
  } catch {
    throw new AIServiceError('The AI service is temporarily unavailable. Try again later.');
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const message = response.status === 503 && typeof body.detail === 'string' ? body.detail : null;
    throw new AIServiceError(message || 'The AI service is temporarily unavailable. Try again later.');
  }
  return response.json();
}

function chatWithZenoAI({ messages, modelId = 'auto', mode = 'general_chat', systemPrompt, allowDemo = false, language = 'en', demoFormat }) {
  const model = Object.hasOwn(PROVIDER_MODEL, modelId) ? PROVIDER_MODEL[modelId] : 'auto';
  return callInternal('chat', {
    messages,
    model: systemPrompt && model === 'compare' ? 'auto' : model,
    mode,
    system_prompt: systemPrompt,
    allow_demo: allowDemo,
    demo_format: demoFormat,
    language
  });
}

async function enhanceImagePrompt(prompt, style) {
  const direction = Object.hasOwn(STYLE_MODIFIERS, style) ? STYLE_MODIFIERS[style] : STYLE_MODIFIERS.realistic;
  const input = `${prompt}, ${direction}`;
  try {
    const reply = await chatWithZenoAI({
      messages: [{ role: 'user', content: input }],
      systemPrompt: 'Write a concise English art prompt for an age-appropriate educational illustration. Preserve the requested subject and style. Return the art prompt only.'
    });
    return reply.content || input;
  } catch (error) {
    if (error instanceof AIServiceError) return input;
    throw error;
  }
}

function dimensions(aspectRatio, maxResolution) {
  const [horizontal, vertical] = aspectRatio.split(':').map(Number);
  const scale = maxResolution / Math.max(horizontal, vertical);
  const round = (size) => Math.max(256, Math.round(size * scale / 32) * 32);
  return { width: round(horizontal), height: round(vertical) };
}

async function generateImageCombined({ prompt, aspectRatio, maxResolution, steps, allowDemo }) {
  const result = await callInternal('image', {
    prompt,
    ...dimensions(aspectRatio, maxResolution),
    steps,
    allow_demo: allowDemo
  });
  if (result.demo) {
    return { ...result, localUrl: '/demo-water-cycle.webp', width: 1120, height: 720 };
  }
  const fileName = `${crypto.randomUUID()}.webp`;
  await fs.writeFile(path.join(GENERATED_DIR, fileName), Buffer.from(result.image, 'base64'), { flag: 'wx' });
  const { image, ...metadata } = result;
  return { ...metadata, localUrl: `/generated/${fileName}` };
}

module.exports = { ZENO_MODELS, AIServiceError, zenoModelName, chatWithZenoAI, enhanceImagePrompt, generateImageCombined };
