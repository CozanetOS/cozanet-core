import 'dotenv/config';
import express from 'express';
import cors from 'cors';
// ── LLM calls delegated to provider module ────────────────────────────────
import { callLLM } from './LLM/provider';  // streamLLM dynamically imported where needed

const app = express();
const PORT = process.env.PORT || 3001;

// ── In-memory session store (works on Vercel serverless) ──────────────────────
// Each session stores full conversation history
const sessions = new Map<string, Array<{role: string; content: string; timestamp: number}>>();

function getSession(sessionId: string) {
  if (!sessions.has(sessionId)) sessions.set(sessionId, []);
  return sessions.get(sessionId)!;
}

// ── LLM call via Groq ─────────────────────────────────────────────────────────
}

const SYSTEM_PROMPT = `You are CozanetOS — an AI-native operating system assistant. 
You are intelligent, helpful, and concise. You have access to the conversation history and use it to provide contextual, personalized responses.
Keep responses clear and direct.`;

app.use(cors({ origin: process.env.FRONTEND_URL || '*' }));
app.use(express.json());

// ─── Health ──────────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'cozanet-core', timestamp: Date.now(), sessions: sessions.size });
});

// ─── Chat (full response) ────────────────────────────────────────────────────
app.post('/api/chat', async (req, res) => {
  const { message, sessionId } = req.body;
  if (!message || !sessionId) return res.status(400).json({ error: 'message and sessionId required' });

  const history = getSession(sessionId);
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history.map(m => ({ role: m.role, content: m.content })),
    { role: 'user', content: message },
  ];

  try {
        // Use streamLLM from provider for streaming responses
    const { streamLLM } = await import('./LLM/provider');
    let fullReply = '';

    for await (const chunk of streamLLM(messages)) {
      fullReply += chunk;
      res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
    }

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err: any) {
    console.error('[CEO] Stream error:', err);
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    res.end();
  }
});

// ─── History ─────────────────────────────────────────────────────────────────
app.get('/api/history/:sessionId', (req, res) => {
  const history = getSession(req.params.sessionId);
  res.json({ sessionId: req.params.sessionId, messages: history.map((m, i) => ({ id: String(i), ...m })) });
});

app.delete('/api/history/:sessionId', (req, res) => {
  sessions.delete(req.params.sessionId);
  res.json({ success: true });
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 CozanetOS Core API running on port ${PORT}`);
});

export default app;
