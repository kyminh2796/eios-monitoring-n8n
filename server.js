const express = require('express');
const net = require('net');
const { Ollama } = require('ollama');

const app = express();
const ollama = new Ollama({ host: 'http://localhost:11434' });
const MODEL = 'qwen2.5:7b';

app.use(express.json());
app.use(express.static(__dirname + '/public'));

function checkPort(port) {
  return new Promise((resolve) => {
    const s = new net.Socket();
    s.setTimeout(2000);
    s.on('connect', () => { s.destroy(); resolve(true); });
    s.on('error', () => resolve(false));
    s.on('timeout', () => { s.destroy(); resolve(false); });
    s.connect(port, 'localhost');
  });
}

// POST /summarize — tóm tắt văn bản
app.post('/summarize', async (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: 'Missing field: text' });

  const response = await ollama.chat({
    model: MODEL,
    messages: [
      {
        role: 'system',
        content: 'Bạn là trợ lý tóm tắt văn bản. Trả về bản tóm tắt ngắn gọn, súc tích bằng cùng ngôn ngữ với văn bản đầu vào.',
      },
      { role: 'user', content: `Tóm tắt văn bản sau:\n\n${text}` },
    ],
  });

  res.json({ summary: response.message.content });
});

// POST /classify — phân loại văn bản
app.post('/classify', async (req, res) => {
  const { text, categories } = req.body;
  if (!text || !categories?.length)
    return res.status(400).json({ error: 'Missing fields: text, categories (array)' });

  const catList = categories.join(', ');
  const response = await ollama.chat({
    model: MODEL,
    messages: [
      {
        role: 'system',
        content: `Bạn là trợ lý phân loại văn bản. Chỉ trả về đúng một nhãn trong danh sách: ${catList}. Không giải thích thêm.`,
      },
      { role: 'user', content: `Phân loại văn bản sau:\n\n${text}` },
    ],
  });

  res.json({ category: response.message.content.trim() });
});

// GET /health — kiểm tra trạng thái
app.get('/health', (_req, res) => res.json({ status: 'ok', model: MODEL }));

// GET /api/status — trạng thái tất cả dịch vụ
app.get('/api/status', async (_req, res) => {
  const [ollamaUp, n8nUp] = await Promise.all([checkPort(11434), checkPort(5678)]);
  res.json({ ollama: ollamaUp, slmBridge: true, n8n: n8nUp });
});

// GET /api/workflows — danh sách workflow từ n8n
app.get('/api/workflows', async (req, res) => {
  const apiKey = req.headers['x-n8n-api-key'];
  if (!apiKey) return res.status(400).json({ error: 'Missing X-N8N-API-KEY header' });
  try {
    const r = await fetch('http://localhost:5678/api/v1/workflows', {
      headers: { 'X-N8N-API-KEY': apiKey },
    });
    res.status(r.status).json(await r.json());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/workflows/:id/run — trigger workflow
app.post('/api/workflows/:id/run', async (req, res) => {
  const apiKey = req.headers['x-n8n-api-key'];
  if (!apiKey) return res.status(400).json({ error: 'Missing X-N8N-API-KEY header' });
  try {
    const r = await fetch(`http://localhost:5678/api/v1/workflows/${req.params.id}/run`, {
      method: 'POST',
      headers: { 'X-N8N-API-KEY': apiKey, 'Content-Type': 'application/json' },
      body: '{}',
    });
    res.status(r.status).json(await r.json());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 3456;
app.listen(PORT, () => console.log(`SLM bridge running on http://localhost:${PORT}`));
