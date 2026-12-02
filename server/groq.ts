import { GeminiPart } from './gemini';

let cachedModels: { ids: string[]; fetchedAt: number } | null = null;

async function getAvailableGroqModels(apiKey: string): Promise<string[]> {
  if (cachedModels && Date.now() - cachedModels.fetchedAt < 5 * 60_000) {
    return cachedModels.ids;
  }

  const res = await fetch('https://api.groq.com/openai/v1/models', {
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  if (!res.ok) {
    return ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
  }

  const json: any = await res.json();
  const ids = (json?.data || [])
    .filter((m: any) => m?.id && m?.active !== false)
    .map((m: any) => String(m.id));

  if (ids.length > 0) {
    cachedModels = { ids, fetchedAt: Date.now() };
  }
  return ids;
}

function rankModels(models: string[], preferredPatterns: RegExp[]): string[] {
  const scored = models.map((id) => {
    const idx = preferredPatterns.findIndex((re) => re.test(id));
    return { id, score: idx === -1 ? 999 : idx };
  });
  scored.sort((a, b) => a.score - b.score);
  return scored.map((s) => s.id);
}

function extractJson(raw: string): any {
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('AI returned invalid JSON');
  }
}

export async function transcribeAudioWithGroq(audioBase64: string, mimeType: string): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY is missing');

  const allModels = await getAvailableGroqModels(apiKey);
  const whisperCandidates = rankModels(
    allModels.filter((id) => /whisper/i.test(id)),
    [/whisper-large-v3-turbo/i, /whisper-large-v3/i, /whisper/i]
  );
  const whisperModel = whisperCandidates[0] || 'whisper-large-v3-turbo';

  const bytes = Buffer.from(audioBase64, 'base64');
  const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
  const FormDataCtor = (globalThis as any).FormData;
  const BlobCtor = (globalThis as any).Blob;

  const form = new FormDataCtor();
  form.append('file', new BlobCtor([bytes], { type: mimeType }), `audio.${ext}`);
  form.append('model', whisperModel);

  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Groq Whisper (${res.status}): ${err.slice(0, 150)}`);
  }

  const data: any = await res.json();
  return data.text || '';
}

export async function callGroqStructured<T>(
  systemInstruction: string,
  parts: GeminiPart[],
  schemaHint: object
): Promise<T> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY is missing in environment variables.');

  const allModels = await getAvailableGroqModels(apiKey);
  const imagePart = parts.find((p) => p.inlineData?.mimeType.startsWith('image/'));
  const audioPart = parts.find((p) => p.inlineData?.mimeType.startsWith('audio/'));

  let userText = parts
    .filter((p) => p.text)
    .map((p) => p.text)
    .join('\n');

  if (audioPart?.inlineData) {
    const transcript = await transcribeAudioWithGroq(
      audioPart.inlineData.data,
      audioPart.inlineData.mimeType
    );
    userText = `Spoken audio transcript: "${transcript}"\n${userText}`;
  }

  const chatPool = allModels.filter(
    (id) => !/whisper|tts|guard|orpheus|safeguard|embed/i.test(id)
  );

  let candidates: string[];
  if (imagePart) {
    const visionPool = chatPool.filter((id) => /llama-4|vision/i.test(id));
    if (visionPool.length === 0) {
      throw new Error('Photo ledger parsing needs GEMINI_API_KEY. Voice and text work with Groq!');
    }
    candidates = rankModels(visionPool, [/llama-4-scout/i, /llama-4-maverick/i, /vision/i]);
  } else {
    candidates = rankModels(chatPool, [
      /gpt-oss-120b/i,
      /qwen/i,
      /gpt-oss-20b/i,
      /llama/i,
    ]);
  }

  if (process.env.GROQ_MODEL) {
    candidates = [process.env.GROQ_MODEL, ...candidates.filter((c) => c !== process.env.GROQ_MODEL)];
  }
  if (candidates.length === 0) {
    candidates = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
  }

  const content: any = imagePart?.inlineData
    ? [
        { type: 'text', text: userText },
        {
          type: 'image_url',
          image_url: {
            url: `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`,
          },
        },
      ]
    : userText;

  const messages = [
    {
      role: 'system',
      content: `${systemInstruction}\n\nRespond ONLY with a single valid JSON object matching this schema (no markdown, no explanation):\n${JSON.stringify(
        schemaHint
      )}`,
    },
    { role: 'user', content },
  ];

  let lastErr = 'Groq request failed';

  for (const model of candidates.slice(0, 4)) {
    for (const useJsonFormat of [true, false]) {
      const body: any = {
        model,
        temperature: 0.1,
        messages,
      };
      if (useJsonFormat) {
        body.response_format = { type: 'json_object' };
      }

      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        const json: any = await res.json();
        const raw = json?.choices?.[0]?.message?.content;
        if (raw) {
          return extractJson(raw) as T;
        }
      }

      const errText = await res.text();
      lastErr = `Groq ${model} (${res.status}): ${errText.slice(0, 180)}`;

      if (useJsonFormat && res.status === 400 && /response_format|json/i.test(errText)) {
        continue;
      }
      break;
    }
  }

  throw new Error(lastErr);
}