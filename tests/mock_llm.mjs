// Mock OpenAI-compatible chat endpoint for tests (stands in for Groq/Gemini). Port 9911.
import http from 'node:http';
http.createServer(async (req, res) => {
  let b = ''; for await (const c of req) b += c;
  const body = JSON.parse(b || '{}');
  const last = body.messages?.at(-1)?.content ?? '';
  if (/FAILNOW/.test(last)) { res.writeHead(500); return res.end('{}'); }
  const ctx = JSON.parse((last.match(/CONTEXT:\n([\s\S]*?)\n\nUSER:/) || [])[1] || '{}');
  const ids = (ctx.restaurants || []).slice(0, 2).map((r) => r.id);
  const reply = { reply: `MOCK-LLM: I looked at ${ctx.restaurants?.length ?? 0} restaurants. Try ${ctx.restaurants?.[0]?.name ?? '—'}.`, restaurantIds: ids, intentPatch: { party: 4 }, action: { type: 'none' } };
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '```json\n' + JSON.stringify(reply) + '\n```' } }] }));
}).listen(9911, () => console.log('mock llm on 9911'));
