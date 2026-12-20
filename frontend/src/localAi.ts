export type LocalAiState =
  | 'unsupported'
  | 'available'
  | 'cached'
  | 'loading'
  | 'ready'
  | 'error';

export interface LocalAiCapabilities {
  state: LocalAiState;
  webgpu: boolean;
  storage: boolean;
  estimatedQuotaMb: number | null;
  modelCacheKey: string;
  message: string;
}

/**
 * Browser-local AI is an enhancement, never a requirement for studying.
 * The model runtime is deliberately injected by the app build when a tested
 * LFM3-Omni WebGPU bundle is available. This module owns capability checks and
 * cache policy so low-end devices keep using the deterministic lesson engine.
 */
export const LOCAL_AI_MODEL = 'LiquidAI/LFM3-Omni-2B-GGUF';
export const LOCAL_AI_CACHE = 'gramshiksha-local-ai-v1';
export const LOCAL_AI_ESTIMATED_MODEL_MB = 1650;

function hasWebGpu(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

async function hasPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persisted();
  } catch {
    return false;
  }
}

async function estimateQuotaMb(): Promise<number | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  try {
    const estimate = await navigator.storage.estimate();
    return typeof estimate.quota === 'number' ? Math.round(estimate.quota / 1024 / 1024) : null;
  } catch {
    return null;
  }
}

export async function inspectLocalAi(): Promise<LocalAiCapabilities> {
  const webgpu = hasWebGpu();
  const storage = typeof navigator !== 'undefined' && Boolean(navigator.storage);
  const quota = await estimateQuotaMb();
  const persisted = await hasPersistentStorage();
  const cache = typeof caches !== 'undefined' ? await caches.open(LOCAL_AI_CACHE) : null;
  const cached = Boolean(cache && (await cache.match('/__gramshiksha_lfm3_manifest__')));

  if (!webgpu || !storage) {
    return {
      state: 'unsupported', webgpu, storage, estimatedQuotaMb: quota,
      modelCacheKey: LOCAL_AI_CACHE,
      message: 'This device will use GramShiksha’s lightweight offline learning tools.',
    };
  }
  if (cached) {
    return {
      state: 'cached', webgpu, storage, estimatedQuotaMb: quota,
      modelCacheKey: LOCAL_AI_CACHE,
      message: 'The local learning model is cached on this device.',
    };
  }
  const enoughSpace = quota === null || quota >= LOCAL_AI_ESTIMATED_MODEL_MB + 256;
  return {
    state: 'available', webgpu, storage, estimatedQuotaMb: quota,
    modelCacheKey: LOCAL_AI_CACHE,
      message: enoughSpace
      ? `Optional on-device AI is available. It needs about ${LOCAL_AI_ESTIMATED_MODEL_MB} MB${persisted ? ' and will use durable storage when permitted' : ''}.`
      : 'On-device AI needs more free storage; the lightweight learning tools remain available.',
  };
}

/** Ask the browser for durable storage before a large model is downloaded. */
export async function requestLocalAiStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/**
 * The runtime calls this after the model has loaded. We leave a manifest marker
 * rather than storing model bytes here; the tested WebGPU runtime owns its own
 * weight cache and can be swapped without changing the GramShiksha UI.
 */
export async function markLocalAiCached(version: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(LOCAL_AI_CACHE);
  await cache.put('/__gramshiksha_lfm3_manifest__', new Response(JSON.stringify({
    model: LOCAL_AI_MODEL, version, cached_at: new Date().toISOString(),
  }), { headers: { 'content-type': 'application/json' } }));
}

export function localAiPrompt(context: {
  title: string;
  body: string;
  language: 'en' | 'hi' | 'mr';
  goal: 'simplify' | 'practice' | 'revise';
}): string {
  return [
    'You are GramShiksha’s on-device study coach.',
    'Use only the supplied lesson context. Do not invent textbook facts.',
    `Language: ${context.language}. Goal: ${context.goal}.`,
    `Lesson: ${context.title}`,
    `Context:\n${context.body}`,
    'Return concise, age-appropriate guidance with one example and one check-for-understanding question.',
  ].join('\n\n');
}
