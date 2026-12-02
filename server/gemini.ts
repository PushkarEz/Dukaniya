const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface CallGeminiOptions {
  systemInstruction: string;
  parts: GeminiPart[];
  responseSchema: object;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function callGeminiStructured<T>(options: CallGeminiOptions): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent?key=${apiKey}`;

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
      if (!rawText) {
        throw new Error('Empty response from Gemini');
      }
      return JSON.parse(rawText) as T;
    }

    const errBody = await res.text();
    lastError = new Error(`Gemini error ${res.status}: ${errBody}`);

    if ((res.status === 429 || res.status === 503) && attempt === 0) {
      await sleep(1200);
      continue;
    }
    break;
  }

  throw lastError || new Error('Gemini request failed');
}