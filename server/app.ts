import express from 'express';
import cors from 'cors';
import { aiRateLimiter } from './rateLimit';
import { callGeminiStructured, CallGeminiOptions } from './gemini';
import { callGroqStructured } from './groq';
import {
  VOICE_CATALOG_SCHEMA,
  LEDGER_SCHEMA,
  SEARCH_SCHEMA,
  TEXT_GEN_SCHEMA,
  buildVoiceSystemPrompt,
  buildLedgerSystemPrompt,
} from './prompts';

export const app = express();

app.use(cors());
app.use(express.json({ limit: '7mb' }));

const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

function checkBase64Size(base64?: string): boolean {
  if (!base64) return true;
  const approxBytes = Math.ceil((base64.length * 3) / 4);
  return approxBytes <= MAX_MEDIA_BYTES;
}

async function runAiWithFallback<T>(options: CallGeminiOptions): Promise<T> {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasGroq = Boolean(process.env.GROQ_API_KEY);

  if (hasGemini) {
    try {
      return await callGeminiStructured<T>(options);
    } catch (geminiErr: any) {
      if (hasGroq) {
        return await callGroqStructured<T>(
          options.systemInstruction,
          options.parts,
          options.responseSchema
        );
      }
      throw geminiErr;
    }
  }

  if (hasGroq) {
    return await callGroqStructured<T>(
      options.systemInstruction,
      options.parts,
      options.responseSchema
    );
  }

  throw new Error('Neither GEMINI_API_KEY nor GROQ_API_KEY is set on the server.');
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    hasGroqKey: Boolean(process.env.GROQ_API_KEY),
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  });
});

app.post('/api/parse-voice', aiRateLimiter, async (req, res) => {
  try {
    const { audioBase64, mimeType, text, catalog = [], language = 'hi' } = req.body || {};

    if (!audioBase64 && !text) {
      return res.status(400).json({ error: 'Audio or text is required' });
    }
    if (!checkBase64Size(audioBase64)) {
      return res.status(413).json({
        error:
          language === 'en'
            ? 'Audio exceeds 5 MB limit (max 60 seconds).'
            : 'ऑडियो 5 MB की सीमा (अधिकतम 60 सेकंड) से बड़ा है।',
      });
    }

    const parts: any[] = [];
    if (audioBase64) {
      parts.push({
        inlineData: {
          mimeType: (mimeType || 'audio/webm').split(';')[0],
          data: audioBase64,
        },
      });
      parts.push({ text: 'Transcribe this audio and extract all kirana shop catalog actions.' });
    } else {
      parts.push({ text: String(text) });
    }

    const result = await runAiWithFallback({
      systemInstruction: buildVoiceSystemPrompt(language, JSON.stringify(catalog)),
      parts,
      responseSchema: VOICE_CATALOG_SCHEMA,
    });

    res.json(result);
  } catch (err: any) {
    console.error('/api/parse-voice error:', err?.message);
    res.status(502).json({ error: err?.message || 'AI parsing failed. Please try again.' });
  }
});

app.post('/api/parse-ledger', aiRateLimiter, async (req, res) => {
  try {
    const { imageBase64, audioBase64, mimeType, text, language = 'hi' } = req.body || {};

    if (!imageBase64 && !audioBase64 && !text) {
      return res.status(400).json({ error: 'Image, audio, or text is required' });
    }
    if (!checkBase64Size(imageBase64) || !checkBase64Size(audioBase64)) {
      return res.status(413).json({
        error: language === 'en' ? 'File exceeds 5 MB limit.' : 'फ़ाइल 5 MB की सीमा से बड़ी है।',
      });
    }

    const parts: any[] = [];
    if (imageBase64) {
      parts.push({
        inlineData: {
          mimeType: mimeType || 'image/jpeg',
          data: imageBase64,
        },
      });
      parts.push({ text: 'Read all customer credit/payment entries from this handwritten ledger.' });
    } else if (audioBase64) {
      parts.push({
        inlineData: {
          mimeType: (mimeType || 'audio/webm').split(';')[0],
          data: audioBase64,
        },
      });
      parts.push({ text: 'Extract all customer udhaar credit or payment entries from this voice note.' });
    } else {
      parts.push({ text: String(text) });
    }

    const result = await runAiWithFallback({
      systemInstruction: buildLedgerSystemPrompt(language),
      parts,
      responseSchema: LEDGER_SCHEMA,
    });

    res.json(result);
  } catch (err: any) {
    console.error('/api/parse-ledger error:', err?.message);
    res.status(502).json({ error: err?.message || 'Ledger parsing failed. Please try again.' });
  }
});

app.post('/api/voice-search', aiRateLimiter, async (req, res) => {
  try {
    const { audioBase64, mimeType, language = 'hi' } = req.body || {};
    if (!audioBase64) {
      return res.status(400).json({ error: 'Audio is required' });
    }
    if (!checkBase64Size(audioBase64)) {
      return res.status(413).json({ error: 'Audio exceeds 5 MB limit.' });
    }

    const result = await runAiWithFallback({
      systemInstruction: `Convert the customer's spoken grocery search (Hindi, Marathi, or Hinglish) into a short product search keyword (1-3 words, e.g., "Maggi", "Amul दूध", "Parle-G", "नमक") and provide the original transcript. Language UI: ${language}.`,
      parts: [
        {
          inlineData: {
            mimeType: (mimeType || 'audio/webm').split(';')[0],
            data: audioBase64,
          },
        },
        { text: 'Return the short search query string.' },
      ],
      responseSchema: SEARCH_SCHEMA,
    });

    res.json(result);
  } catch (err: any) {
    console.error('/api/voice-search error:', err?.message);
    res.status(502).json({ error: err?.message || 'Voice search failed.' });
  }
});

app.post('/api/generate-text', aiRateLimiter, async (req, res) => {
  try {
    const { context, language = 'hi' } = req.body || {};
    const result = await runAiWithFallback({
      systemInstruction: `Write a polite, concise WhatsApp message for an Indian kirana shop in ${
        language === 'en' ? 'English' : 'Hindi (Devanagari)'
      }. No emojis. Keep it warm and clear.`,
      parts: [{ text: JSON.stringify(context || {}) }],
      responseSchema: TEXT_GEN_SCHEMA,
    });
    res.json(result);
  } catch (err: any) {
    console.error('/api/generate-text error:', err?.message);
    res.status(502).json({ error: err?.message || 'Message generation failed.' });
  }
});

app.get('/api/product-image', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ imageUrl: null });
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
      q
    )}&search_simple=1&action=process&json=1&page_size=3`;
    const r = await fetch(url);
    if (!r.ok) return res.json({ imageUrl: null });
    const data: any = await r.json();
    const img = data?.products?.find((p: any) => p.image_front_small_url)?.image_front_small_url || null;
    res.json({ imageUrl: img });
  } catch {
    res.json({ imageUrl: null });
  }
});