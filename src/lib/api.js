// Network calls. Ported from platen-tp13_1.html.
//  - callClaude: verbatim (still reads the Anthropic key internally, throws
//    NO_ANTHROPIC_KEY, retries on network + transient HTTP, parses usage).
//  - callOpenAIText: OpenAI Responses API text generation + optional web search.
//  - ttsGenerate: the exact OpenAI TTS fetch that was inlined at four call
//    sites, factored into one function with zero observable change. The
//    `errorPrefix` keeps each caller's precise fallback message (generation
//    paths use "API error N"; the voice preview uses "Preview failed: N").
//  - splitIntoChunks / splitForStreaming: verbatim text splitters.
import { getAnthropicKey, getOpenAIKey } from './keys.js';

function collectClaudeSources(content = []) {
  const sources = [];
  const add = source => {
    if (!source?.url || sources.some(existing => existing.url === source.url)) return;
    sources.push({ url: source.url, title: source.title || source.url });
  };
  for (const block of content) {
    if (block.type === 'text') {
      for (const citation of block.citations || []) add(citation);
    }
    if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
      for (const result of block.content) add(result);
    }
  }
  return sources;
}

export async function callClaude({ model, system, messages, maxTokens, tools }) {
  const key = getAnthropicKey();
  if (!key) throw new Error('NO_ANTHROPIC_KEY');
  const body = {
    model,
    max_tokens: maxTokens || 4096,
    system: system || undefined,
    messages,
  };
  if (tools?.length) body.tools = tools;
  const payload = JSON.stringify(body);
  const doFetch = () => fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true', // required for browser CORS
      'content-type': 'application/json',
    },
    body: payload,
  });

  let res;
  try {
    res = await doFetch();
  } catch (netErr) {
    // transient network failure → single retry
    await new Promise(r => setTimeout(r, 800));
    res = await doFetch();
  }
  // retry once on transient HTTP (429 / 5xx)
  if (!res.ok && (res.status === 429 || res.status >= 500)) {
    await new Promise(r => setTimeout(r, 1000));
    res = await doFetch();
  }
  if (!res.ok) {
    let msg = `Claude API error ${res.status}`;
    try { const err = await res.json(); msg = err?.error?.message || msg; } catch {}
    throw new Error(msg);
  }
  const data = await res.json();
  const content = data.content || [];
  let lastSearchResult = -1;
  content.forEach((block, index) => {
    if (block.type === 'web_search_tool_result') lastSearchResult = index;
  });
  let finalTextBlocks = content
    .slice(lastSearchResult + 1)
    .filter(b => b.type === 'text')
  if (!finalTextBlocks.length) finalTextBlocks = content.filter(b => b.type === 'text');
  const text = finalTextBlocks.map(b => b.text).join('');
  const usage = {
    input_tokens: data.usage?.input_tokens || 0,
    output_tokens: data.usage?.output_tokens || 0,
    web_search_requests: data.usage?.server_tool_use?.web_search_requests || 0,
  };
  return {
    text,
    usage,
    sources: collectClaudeSources(content),
    stopReason: data.stop_reason || null,
  };
}

function collectOpenAISources(output = []) {
  const sources = [];
  const add = source => {
    const url = source?.url || source?.source_website_url;
    if (!url || sources.some(existing => existing.url === url)) return;
    sources.push({ url, title: source.title || source.name || url });
  };
  for (const item of output) {
    if (item.type === 'message') {
      for (const block of item.content || []) {
        for (const annotation of block.annotations || []) {
          if (annotation.type === 'url_citation') add(annotation);
          if (annotation.url_citation) add(annotation.url_citation);
        }
      }
    }
    if (item.type === 'web_search_call') {
      for (const source of item.action?.sources || []) add(source);
    }
  }
  return sources;
}

export async function callOpenAIText({ model, system, messages, maxTokens, webSearch = false }) {
  const key = getOpenAIKey();
  if (!key) throw new Error('NO_OPENAI_KEY');
  const body = {
    model,
    instructions: system || undefined,
    input: messages,
    max_output_tokens: maxTokens || 4096,
    reasoning: { effort: 'low' },
  };
  if (webSearch) {
    body.tools = [{ type: 'web_search' }];
    body.tool_choice = 'auto';
    body.include = ['web_search_call.action.sources'];
  }
  const payload = JSON.stringify(body);
  const doFetch = () => fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${key}`,
    },
    body: payload,
  });

  let res;
  try {
    res = await doFetch();
  } catch {
    await new Promise(resolve => setTimeout(resolve, 800));
    res = await doFetch();
  }
  if (!res.ok && (res.status === 429 || res.status >= 500)) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    res = await doFetch();
  }
  if (!res.ok) {
    let msg = `OpenAI API error ${res.status}`;
    try { const err = await res.json(); msg = err?.error?.message || msg; } catch {}
    throw new Error(msg);
  }

  const data = await res.json();
  const output = data.output || [];
  const text = output
    .filter(item => item.type === 'message')
    .flatMap(item => item.content || [])
    .filter(block => block.type === 'output_text')
    .map(block => block.text || '')
    .join('');
  return {
    text,
    usage: {
      input_tokens: data.usage?.input_tokens || 0,
      output_tokens: data.usage?.output_tokens || 0,
      web_search_requests: output.filter(item => item.type === 'web_search_call').length,
    },
    sources: collectOpenAISources(output),
    stopReason: data.status || null,
  };
}

// OpenAI TTS. Returns an ArrayBuffer (callers blob/concat as needed).
export async function ttsGenerate({ apiKey, model, voice, input, speed, instructions, errorPrefix = 'API error ' }) {
  const body = {
    model, voice, input,
    speed, response_format: 'mp3',
  };
  if (model === 'gpt-4o-mini-tts' && instructions) {
    body.instructions = instructions;
  }
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let msg = `${errorPrefix}${res.status}`;
    try { const err = await res.json(); msg = err?.error?.message || msg; } catch {}
    throw new Error(msg);
  }
  return res.arrayBuffer();
}

export function splitIntoChunks(text, maxLen) {
  if (text.length <= maxLen) return [text];
  const chunks = [];
  let remaining = text.trim();
  while (remaining.length > 0) {
    if (remaining.length <= maxLen) { chunks.push(remaining); break; }
    let splitAt = remaining.lastIndexOf('. ', maxLen);
    if (splitAt < maxLen / 2) splitAt = remaining.lastIndexOf('\n', maxLen);
    if (splitAt < maxLen / 2) splitAt = remaining.lastIndexOf(' ', maxLen);
    if (splitAt === -1) splitAt = maxLen;
    else if (remaining[splitAt] === '.') splitAt += 1;
    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }
  return chunks;
}

// Stream-friendly splitter — small first chunk (~600 chars) so the user hears
// audio fast, then ~3500-char follow-ups for throughput.
export function splitForStreaming(text) {
  text = text.trim();
  if (text.length <= 600) return [text]; // too short to bother
  // Find a sentence-ish break in range 500-700 for chunk 1
  let breakPoint = -1;
  const upper = Math.min(700, text.length);
  for (let i = 500; i <= upper; i++) {
    if ('.!?'.includes(text[i]) && (text[i+1] === ' ' || i+1 === text.length)) {
      breakPoint = i + 1;
      break;
    }
  }
  // Fall back to word break if no sentence break found
  if (breakPoint === -1) {
    for (let i = 600; i >= 500; i--) {
      if (text[i] === ' ') { breakPoint = i; break; }
    }
  }
  if (breakPoint === -1) breakPoint = 600;
  const firstChunk = text.slice(0, breakPoint).trim();
  const rest = text.slice(breakPoint).trim();
  if (!rest) return [firstChunk];
  const restChunks = splitIntoChunks(rest, 3500);
  return [firstChunk, ...restChunks];
}
