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

// ── Email management (proxy → n8n webhook → Google Sheets) ──────────────────
const PROXY_BASE = 'http://localhost:5678/webhook';

async function callProxy(path, body = {}) {
  const r = await fetch(`${PROXY_BASE}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  try { return { ok: r.ok, data: JSON.parse(text) }; }
  catch { return { ok: false, data: { error: text } }; }
}

app.get('/api/emails', async (_req, res) => {
  try {
    const { ok, data } = await callProxy('ebs-read-emails');
    if (!ok) return res.status(502).json({ error: 'Proxy lỗi', detail: data });
    // n8n trả về mảng items; chuẩn hóa về [{email, is_active}, ...]
    const rows = Array.isArray(data) ? data.map(i => i.json || i) : (data.data || [data]);
    res.json(rows.filter(r => r.email));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/emails', async (req, res) => {
  const { email } = req.body || {};
  if (!email || !email.includes('@')) return res.status(400).json({ error: 'Email không hợp lệ' });
  try {
    const { ok, data } = await callProxy('ebs-add-email', { email });
    res.status(ok ? 200 : 502).json(ok ? { success: true } : { error: data });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/emails/:email', async (req, res) => {
  const { is_active } = req.body || {};
  try {
    const { ok, data } = await callProxy('ebs-toggle-email', {
      email: req.params.email, is_active,
    });
    res.status(ok ? 200 : 502).json(ok ? { success: true } : { error: data });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/emails/:email', async (req, res) => {
  try {
    const { ok, data } = await callProxy('ebs-delete-email', { email: req.params.email });
    res.status(ok ? 200 : 502).json(ok ? { success: true } : { error: data });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Feed/Config management ────────────────────────────────────────────────────
app.get('/api/feeds', async (_req, res) => {
  try {
    const { ok, data } = await callProxy('ebs-read-config');
    if (!ok) return res.status(502).json({ error: 'Proxy lỗi', detail: data });
    const rows = Array.isArray(data) ? data.map(i => i.json || i) : (data.data || [data]);
    res.json(rows.filter(r => r.rss_url));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/feeds', async (req, res) => {
  const { dashboard_name, rss_url } = req.body || {};
  if (!dashboard_name || !rss_url) return res.status(400).json({ error: 'Thiếu dashboard_name hoặc rss_url' });
  try {
    const { ok, data } = await callProxy('ebs-add-config', { dashboard_name, rss_url });
    res.status(ok ? 200 : 502).json(ok ? { success: true } : { error: data });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/feeds', async (req, res) => {
  const { rss_url, is_active } = req.body || {};
  if (!rss_url) return res.status(400).json({ error: 'Thiếu rss_url' });
  try {
    const { ok, data } = await callProxy('ebs-toggle-config', { rss_url, is_active });
    res.status(ok ? 200 : 502).json(ok ? { success: true } : { error: data });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/feeds', async (req, res) => {
  const { rss_url } = req.body || {};
  if (!rss_url) return res.status(400).json({ error: 'Thiếu rss_url' });
  try {
    const { ok, data } = await callProxy('ebs-delete-config', { rss_url });
    res.status(ok ? 200 : 502).json(ok ? { success: true } : { error: data });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/stats — KPI tổng hợp (feeds active, emails active, lần chạy cuối)
app.get('/api/stats', async (req, res) => {
  const apiKey = req.headers['x-n8n-api-key'] || '';
  try {
    const [emailsR, feedsR] = await Promise.all([
      callProxy('ebs-read-emails'),
      callProxy('ebs-read-config'),
    ]);

    const norm = (r) => r.ok && Array.isArray(r.data) ? r.data.map(i => i.json || i) : [];
    const emailRows = norm(emailsR);
    const feedRows  = norm(feedsR);

    const activeEmails = emailRows.filter(r => String(r.is_active).toUpperCase() === 'TRUE').length;
    const totalEmails  = emailRows.length;
    const activeFeeds  = feedRows.filter(r => String(r.is_active).toUpperCase() === 'TRUE').length;
    const totalFeeds   = feedRows.length;

    let lastRun = null;
    if (apiKey) {
      try {
        const execR = await fetch('http://localhost:5678/api/v1/executions?limit=10', {
          headers: { 'X-N8N-API-KEY': apiKey },
        });
        const execBody = await execR.json();
        const execs = (execBody.data || []).filter(e => e.status !== 'running');
        if (execs.length) {
          lastRun = {
            startedAt: execs[0].startedAt,
            status: execs[0].status,
            workflowName: execs[0].workflowData?.name || '',
          };
        }
      } catch {}
    }

    res.json({ activeEmails, totalEmails, activeFeeds, totalFeeds, lastRun });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/stats/articles — số bài báo mỗi ngày trong tháng hiện tại
app.get('/api/stats/articles', async (_req, res) => {
  try {
    const now = new Date();
    const tab = `EIOSraw_${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}`;
    const { ok, data } = await callProxy('ebs-get-tab', { tab });
    if (!ok) return res.status(502).json({ error: 'Proxy lỗi', detail: data });
    const rows = Array.isArray(data) ? data.map(i => i.json || i) : [];

    const counts = {};
    for (const row of rows) {
      const pub = row.pubDate || row.pub_date || row['Pub Date'] || row.publishDate
                || row.published || row.date || row.Date || '';
      if (!pub) continue;
      const d = new Date(pub);
      if (isNaN(d.getTime())) continue;
      const key = d.toISOString().slice(0, 10);
      counts[key] = (counts[key] || 0) + 1;
    }
    res.json({ tab, total: rows.length, byDay: counts });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/stats/ebs — số sự kiện EBS mỗi tháng (6 tháng gần nhất)
app.get('/api/stats/ebs', async (_req, res) => {
  try {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      return { label: `${mm}/${d.getFullYear()}`, tab: `Checked_${d.getFullYear()}_${mm}` };
    }).reverse();

    const results = await Promise.all(months.map(async m => {
      try {
        const { ok, data } = await callProxy('ebs-get-tab', { tab: m.tab });
        const rows = ok && Array.isArray(data) ? data.map(i => i.json || i) : [];
        return { label: m.label, count: rows.length };
      } catch { return { label: m.label, count: 0 }; }
    }));
    res.json(results);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/search — tìm kiếm bài báo theo từ khóa trong EIOSraw
app.get('/api/search', async (req, res) => {
  const { q, month } = req.query;
  if (!q || q.trim().length < 2)
    return res.status(400).json({ error: 'Từ khóa phải có ít nhất 2 ký tự' });
  try {
    const now = new Date();
    const tabMonth = month || `${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}`;
    const tab = `EIOSraw_${tabMonth}`;
    const { ok, data } = await callProxy('ebs-get-tab', { tab });
    if (!ok) return res.status(502).json({ error: 'Proxy lỗi', detail: data });
    const rows = Array.isArray(data) ? data.map(i => i.json || i) : [];
    const keyword = q.toLowerCase().trim();
    const results = rows
      .filter(row => Object.values(row).some(v => String(v).toLowerCase().includes(keyword)))
      .slice(0, 100);
    res.json({ tab, total: rows.length, found: results.length, results });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/executions — lịch sử chạy từ n8n
app.get('/api/executions', async (req, res) => {
  const apiKey = req.headers['x-n8n-api-key'];
  if (!apiKey) return res.status(400).json({ error: 'Missing X-N8N-API-KEY header' });
  try {
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    const status = req.query.status ? `&status=${req.query.status}` : '';
    const r = await fetch(`http://localhost:5678/api/v1/executions?limit=${limit}${status}`, {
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
