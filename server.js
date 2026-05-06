const express = require('express');
const { Ollama } = require('ollama');

const app = express();
const ollama = new Ollama({ host: 'http://localhost:11434' });
const MODEL = 'qwen2.5:7b';

app.use(express.json());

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

const PORT = process.env.PORT || 3456;
app.listen(PORT, () => console.log(`SLM bridge running on http://localhost:${PORT}`));
