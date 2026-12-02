import 'dotenv/config';
import path from 'path';
import express from 'express';
import { app } from './app';

const PORT = Number(process.env.PORT) || 8080;
const distPath = path.resolve(process.cwd(), 'dist');

app.use(express.static(distPath));

app.get('*', (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Voice-to-Shop server running on http://localhost:${PORT}`);
});