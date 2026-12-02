import { GeminiPart } from './gemini';

export async function transcribeAudioWithGroq(audioBase64: string, mimeType: string): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY is missing');

  const bytes = Buffer.from(audioBase64, 'base64');
  const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
  const FormDataCtor = (globalThis as any).FormData;
  const BlobCtor = (globalThis as any).Blob;

  const form = new FormDataCtor();
  form.append('file', new BlobCtor([bytes], { type: mimeType }), `audio.${ext}`);
  form.append('model', 'whisper-large-v3-turbo');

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

  const model = imagePart
    ? 'meta-llama/llama-4-scout-17b-16e-instruct'
    : 'llama-3.3-70b-versatile';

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

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `${systemInstruction}\n\nRespond ONLY with valid JSON matching this schema:\n${JSON.stringify(
            schemaHint
          )}`,
        },
        { role: 'user', content },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Groq (${res.status}): ${err.slice(0, 180)}`);
  }

  const json: any = await res.json();
  const raw = json?.choices?.[0]?.message?.content;
  if (!raw) throw new Error('Empty response from Groq');
  return JSON.parse(raw) as T;
}