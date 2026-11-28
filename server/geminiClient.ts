import { GoogleGenAI, ThinkingLevel, type ContentListUnion, type Schema } from '@google/genai';

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const DEFAULT_TIMEOUT_MS = 15_000;

const DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

export type AiFallbackCode =
  | 'API_KEY_NOT_CONFIGURED'
  | 'MODEL_TIMEOUT'
  | 'INVALID_MODEL_RESPONSE'
  | 'UPSTREAM_ERROR'
  | 'INVALID_INPUT';

export class AiFallbackError extends Error {
  public readonly code: AiFallbackCode;
  public readonly userMessage: string;

  constructor(code: AiFallbackCode, userMessage: string, cause?: unknown) {
    super(userMessage);
    this.name = 'AiFallbackError';
    this.code = code;
    this.userMessage = userMessage;
    if (cause !== undefined) {
      (this as { cause?: unknown }).cause = cause;
    }
  }
}

export function getConfiguredModel(): string {
  const raw = (process.env.GEMINI_MODEL || '').trim();
  if (!raw || DEPRECATED_MODELS.has(raw.toLowerCase())) {
    return DEFAULT_GEMINI_MODEL;
  }
  return raw;
}

export function isAiConfigured(): boolean {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

let cachedClient: GoogleGenAI | null = null;
let cachedKeyFingerprint = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AiFallbackError(
      'API_KEY_NOT_CONFIGURED',
      '服务端未配置 GEMINI_API_KEY，已自动切换至本地确定性规则引擎兜底。'
    );
  }
  const fingerprint = `${apiKey.length}:${apiKey.slice(0, 4)}:${apiKey.slice(-4)}`;
  if (!cachedClient || cachedKeyFingerprint !== fingerprint) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKeyFingerprint = fingerprint;
  }
  return cachedClient;
}

export interface StructuredJsonCallOptions {
  systemInstruction: string;
  contents: ContentListUnion;
  responseSchema: Schema;
  timeoutMs?: number;
}

export interface StructuredJsonCallResult<T> {
  data: T;
  model: string;
  latencyMs: number;
}

export async function generateStructuredJson<T>(
  options: StructuredJsonCallOptions
): Promise<StructuredJsonCallResult<T>> {
  const startedAt = Date.now();
  const model = getConfiguredModel();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const ai = getGeminiClient();

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const requestPromise = ai.models.generateContent({
      model,
      contents: options.contents,
      config: {
        abortSignal: controller.signal,
        systemInstruction: options.systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: options.responseSchema,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(
          new AiFallbackError(
            'MODEL_TIMEOUT',
            `大模型调用超过 ${Math.round(timeoutMs / 1000)} 秒超时，已自动回退本地确定性引擎。`
          )
        );
      }, timeoutMs);
    });

    const response = await Promise.race([requestPromise, timeoutPromise]);
    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new AiFallbackError(
        'INVALID_MODEL_RESPONSE',
        '大模型返回空内容，已自动回退本地确定性引擎。'
      );
    }

    let parsed: unknown;
    try {
      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      throw new AiFallbackError(
        'INVALID_MODEL_RESPONSE',
        '大模型返回的 JSON 格式校验失败，已自动回退本地确定性引擎。',
        parseErr
      );
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new AiFallbackError(
        'INVALID_MODEL_RESPONSE',
        '大模型返回结构不符合契约，已自动回退本地确定性引擎。'
      );
    }

    return {
      data: parsed as T,
      model,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    if (err instanceof AiFallbackError) {
      throw err;
    }
    const rawMsg = err instanceof Error ? err.message : String(err);
    // Avoid exposing sensitive details or raw stack traces to clients
    const sanitized = rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')
      ? '实时模型配额暂时受限，已自动切换至本地确定性规则引擎兜底。'
      : rawMsg.includes('403') || rawMsg.includes('API_KEY')
      ? '实时模型鉴权未通过，已自动切换至本地确定性规则引擎兜底。'
      : '实时模型暂不可用，已自动切换至本地确定性规则引擎兜底。';
    throw new AiFallbackError('UPSTREAM_ERROR', sanitized, err);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
