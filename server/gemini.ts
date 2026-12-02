const PRIMARY_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const FALLBACK_MODEL = 'gemini-2.0-flash';

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface CallGeminiOptions {
  systemInstruction: string;
  parts: GeminiPart[];
  responseSchema: object;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function requestGeminiModel<T>(model: string, apiKey: string, options: CallGeminiOptions): Promise<T> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const payload = {
    systemInstruction: {
      parts: [{ text: options.systemInstruction }],
    },
    contents: [
      {
        role: 'user',
        parts: options.parts,
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: options.responseSchema,
    },
  };

  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const json: any = await res.json();
      const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Empty response from Gemini');
      return JSON.parse(rawText) as T;
    }

    const errBody = await res.text();
    lastError = new Error(`Gemini ${model} (${res.status}): ${errBody.slice(0, 180)}`);

    if ((res.status === 429 || res.status === 503) && attempt === 0) {
      await sleep(1000);
      continue;
    }
    break;
  }

  throw lastError || new Error('Gemini request failed');
}

export async function callGeminiStructured<T>(options: CallGeminiOptions): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing in environment variables.');
  }

  try {
    return await requestGeminiModel<T>(PRIMARY_MODEL, apiKey, options);
  } catch (firstErr: any) {
    if (PRIMARY_MODEL !== FALLBACK_MODEL) {
      try {
        return await requestGeminiModel<T>(FALLBACK_MODEL, apiKey, options);
      } catch {
        throw firstErr;
      }
    }
    throw firstErr;
  }
}