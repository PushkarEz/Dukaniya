import { Request, Response, NextFunction } from 'express';

interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 10;

export function aiRateLimiter(req: Request, res: Response, next: NextFunction) {
  const userId =
    (req.headers['x-user-id'] as string) ||
    req.ip ||
    req.socket.remoteAddress ||
    'anonymous';

  const now = Date.now();
  const bucket = buckets.get(userId) || { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < WINDOW_MS);

  if (bucket.timestamps.length >= MAX_REQUESTS) {
    const lang = (req.body?.language as string) === 'en' ? 'en' : 'hi';
    return res.status(429).json({
      error:
        lang === 'en'
          ? 'Too many AI requests (limit: 10/minute). Please wait a few seconds and try again.'
          : '1 मिनट में 10 से ज़्यादा AI अनुरोध हो गए हैं। कृपया कुछ सेकंड रुककर फिर कोशिश करें।',
    });
  }

  bucket.timestamps.push(now);
  buckets.set(userId, bucket);
  next();
}