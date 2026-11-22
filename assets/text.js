// Shared text model for Aimeme. Imported by the crawler (Node) and the page (browser),
// so the words the crawler clusters on are exactly the words the page highlights.

export const STOP = new Set((
  'a about above after again against all almost also am an and any are around as at be because been before being ' +
  'below between both but by can cannot could did do does doing down during each either else even ever every few ' +
  'for from further get gets getting go goes going got had has have having he her here hers him his how i if in ' +
  'into is it its itself just less let like may me might more most much must my near need needs no nor not now of ' +
  'off often on once one only or other our out over own per put rather same she should since so some still such ' +
  'than that the their them then there these they this those though through thus to too toward under until up upon ' +
  'us very via was way we well were what when where whether which while who whom whose why will with within without ' +
  'would yet you your yours ' +
  // newsroom filler
  'say says said saying tell tells told new news report reports reported reportedly according today tonight ' +
  'yesterday tomorrow week weeks year years month months day days hour hours ago latest update updates first last ' +
  'next big top best biggest make makes made making use uses used using want wants wanted look looks looking ' +
  'people thing things lot lots back here inside behind amid ahead really actually two three four five six ten ' +
  'million billion trillion percent inc corp ltd co plus via vs versus way ways time times part says ' +
  'announce announces announced announcing introduce introduces introducing introduced unveil unveils unveiled ' +
  'launch launches launched launching release releases released releasing available now soon early late ' +
  'help helps helping work works working show shows showing take takes taking find finds found keep keeps ' +
  'start starts started call calls called come comes coming give gives open opens ' +
  'company companies firm firms startup startups ' +
  // the whole site is about these
  'ai a.i artificial intelligence model models tool tools tech technology system systems'
).split(/\s+/));

// id, label, aliases. Multi-word aliases are matched as phrases.
export const ENTITIES = [
  ['openai', 'OpenAI', ['openai', 'open ai']],
  ['chatgpt', 'ChatGPT', ['chatgpt']],
  ['gpt', 'GPT', ['gpt']],
  ['sora', 'Sora', ['sora']],
  ['codex', 'Codex', ['codex']],
  ['anthropic', 'Anthropic', ['anthropic']],
  ['claude', 'Claude', ['claude']],
  ['google', 'Google', ['google', 'alphabet']],
  ['deepmind', 'Google DeepMind', ['deepmind', 'google deepmind']],
  ['gemini', 'Gemini', ['gemini']],
  ['gemma', 'Gemma', ['gemma']],
  ['veo', 'Veo', ['veo']],
  ['meta', 'Meta', ['meta', 'meta ai', 'facebook', 'instagram', 'whatsapp']],
  ['llama', 'Llama', ['llama']],
  ['microsoft', 'Microsoft', ['microsoft']],
  ['copilot', 'Copilot', ['copilot']],
  ['github', 'GitHub', ['github']],
  ['apple', 'Apple', ['apple', 'apple intelligence']],
  ['siri', 'Siri', ['siri']],
  ['amazon', 'Amazon', ['amazon', 'aws', 'amazon web services']],
  ['alexa', 'Alexa', ['alexa']],
  ['nvidia', 'Nvidia', ['nvidia']],
  ['amd', 'AMD', ['amd']],
  ['intel', 'Intel', ['intel']],
  ['tsmc', 'TSMC', ['tsmc']],
  ['broadcom', 'Broadcom', ['broadcom']],
  ['qualcomm', 'Qualcomm', ['qualcomm']],
  ['micron', 'Micron', ['micron']],
  ['skhynix', 'SK Hynix', ['sk hynix', 'hynix']],
  ['samsung', 'Samsung', ['samsung']],
  ['oracle', 'Oracle', ['oracle']],
  ['softbank', 'SoftBank', ['softbank']],
  ['coreweave', 'CoreWeave', ['coreweave']],
  ['xai', 'xAI', ['xai', 'x.ai']],
  ['grok', 'Grok', ['grok']],
  ['tesla', 'Tesla', ['tesla']],
  ['mistral', 'Mistral', ['mistral']],
  ['cohere', 'Cohere', ['cohere']],
  ['huggingface', 'Hugging Face', ['hugging face', 'huggingface']],
  ['perplexity', 'Perplexity', ['perplexity']],
  ['deepseek', 'DeepSeek', ['deepseek']],
  ['alibaba', 'Alibaba', ['alibaba']],
  ['qwen', 'Qwen', ['qwen']],
  ['baidu', 'Baidu', ['baidu']],
  ['tencent', 'Tencent', ['tencent']],
  ['bytedance', 'ByteDance', ['bytedance', 'tiktok']],
  ['huawei', 'Huawei', ['huawei']],
  ['moonshot', 'Moonshot', ['moonshot', 'kimi']],
  ['zhipu', 'Zhipu', ['zhipu', 'z.ai', 'glm']],
  ['minimax', 'MiniMax', ['minimax']],
  ['ibm', 'IBM', ['ibm']],
  ['salesforce', 'Salesforce', ['salesforce']],
  ['databricks', 'Databricks', ['databricks']],
  ['snowflake', 'Snowflake', ['snowflake']],
  ['palantir', 'Palantir', ['palantir']],
  ['scaleai', 'Scale AI', ['scale ai']],
  ['stability', 'Stability AI', ['stability ai']],
  ['midjourney', 'Midjourney', ['midjourney']],
  ['runway', 'Runway', ['runway']],
  ['elevenlabs', 'ElevenLabs', ['elevenlabs']],
  ['cursor', 'Cursor', ['cursor', 'anysphere']],
  ['cognition', 'Cognition', ['cognition', 'devin', 'windsurf']],
  ['replit', 'Replit', ['replit']],
  ['adobe', 'Adobe', ['adobe']],
  ['characterai', 'Character.AI', ['character.ai', 'character ai']],
  ['ssi', 'Safe Superintelligence', ['safe superintelligence']],
  ['thinkingmachines', 'Thinking Machines', ['thinking machines']],
  ['altman', 'Sam Altman', ['sam altman', 'altman']],
  ['amodei', 'Dario Amodei', ['dario amodei', 'amodei']],
  ['musk', 'Elon Musk', ['elon musk', 'musk']],
  ['zuckerberg', 'Mark Zuckerberg', ['mark zuckerberg', 'zuckerberg']],
  ['huang', 'Jensen Huang', ['jensen huang']],
  ['nadella', 'Satya Nadella', ['satya nadella', 'nadella']],
  ['pichai', 'Sundar Pichai', ['sundar pichai', 'pichai']],
  ['hassabis', 'Demis Hassabis', ['demis hassabis', 'hassabis']],
  ['murati', 'Mira Murati', ['mira murati', 'murati']],
  ['sutskever', 'Ilya Sutskever', ['ilya sutskever', 'sutskever']],
  ['karpathy', 'Andrej Karpathy', ['andrej karpathy', 'karpathy']],
  ['lecun', 'Yann LeCun', ['yann lecun', 'lecun']],
  ['trump', 'Trump administration', ['trump', 'donald trump', 'white house']],
  ['eu', 'European Union', ['european union', 'european commission', 'brussels', 'eu']],
  ['aiact', 'EU AI Act', ['ai act', 'eu ai act']],
  ['ftc', 'FTC', ['ftc', 'federal trade commission']],
  ['congress', 'Congress', ['congress', 'senate', 'senator', 'lawmakers']],
  ['china', 'China', ['china', 'chinese', 'beijing']],
];

// Model-family prefixes: "gpt-5.1" also means GPT, "claude-opus-4" also means Claude.
const PREFIX = [[/^gpt[-\d]/, 'gpt'], [/^claude-/, 'claude'], [/^gemini-/, 'gemini'], [/^gemma-?\d/, 'gemma'],
  [/^llama-?\d/, 'llama'], [/^qwen/, 'qwen'], [/^grok-?\d/, 'grok'], [/^deepseek-/, 'deepseek'], [/^veo-?\d/, 'veo'],
  [/^sora-?\d/, 'sora'], [/^glm-/, 'zhipu'], [/^kimi-/, 'moonshot']];

export const ENTITY_LABEL = Object.fromEntries(ENTITIES.map(([id, label]) => [id, label]));
const SINGLE = new Map();
const PHRASES = [];
for (const [id, , aliases] of ENTITIES) {
  for (const a of aliases) (a.includes(' ') ? PHRASES.push([a, id]) : SINGLE.set(a, id));
}
PHRASES.sort((a, b) => b[0].length - a[0].length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PHRASE_RE = new RegExp('(?<![a-z0-9])(' + PHRASES.map(([a]) => esc(a)).join('|') + ')(?![a-z0-9])', 'g');
const PHRASE_ID = new Map(PHRASES);

export const WORD_RE = /[A-Za-z0-9]+(?:[.\-'’][A-Za-z0-9]+)*/g;

export function norm(s) {
  return String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"');
}

export function stem(w) {
  w = w.replace(/'s$/, '').replace(/'/g, '');
  if (/\d/.test(w)) return w;
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && /(ss|x|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

// Entity id for a single lower-cased word, or null.
export function entityOfWord(w) {
  if (SINGLE.has(w)) return SINGLE.get(w);
  const s = w.replace(/'s$/, '');
  if (SINGLE.has(s)) return SINGLE.get(s);
  for (const [re, id] of PREFIX) if (re.test(s)) return id;
  return null;
}

// Key a word contributes to the vector space / highlighter, or null if it carries no meaning.
export function keyOfWord(raw) {
  const w = norm(raw);
  const e = entityOfWord(w);
  if (e) return 'e:' + e;
  if (/^\d+(\.\d+)?$/.test(w)) return null; // bare numbers
  const s = stem(w);
  if (s.length < 3 && !/\d/.test(s)) return null;
  if (STOP.has(w) || STOP.has(s)) return null;
  return s;
}

// Bag of keys for clustering. Returns [{key, n}] keyed counts (entities + stemmed terms).
export function keysOf(text) {
  const out = [];
  let t = norm(text);
  t = t.replace(PHRASE_RE, (m) => { out.push('e:' + PHRASE_ID.get(m)); return ' '; });
  for (const m of t.matchAll(WORD_RE)) {
    const k = keyOfWord(m[0]);
    if (!k) continue;
    out.push(k);
    // model ids like gpt-5.1 add both the specific token and the family entity
    if (!k.startsWith('e:')) continue;
    const w = m[0].toLowerCase();
    if (/\d/.test(w) && w.length > 3) out.push(stem(w));
  }
  return out;
}

// Split a headline into display segments that keep the original text.
// Each segment: {t: text, k: key|null}. Phrases ("Sam Altman") become one segment.
export function segments(title) {
  const src = String(title || '');
  const low = norm(src);
  const ranges = [];
  for (const m of low.matchAll(PHRASE_RE)) ranges.push([m.index, m.index + m[0].length, 'e:' + PHRASE_ID.get(m[0])]);
  const segs = [];
  let i = 0;
  const pushWords = (a, b) => {
    const chunk = src.slice(a, b);
    let j = 0;
    for (const m of chunk.matchAll(WORD_RE)) {
      if (m.index > j) segs.push({ t: chunk.slice(j, m.index), k: null });
      segs.push({ t: m[0], k: keyOfWord(m[0]) });
      j = m.index + m[0].length;
    }
    if (j < chunk.length) segs.push({ t: chunk.slice(j), k: null });
  };
  for (const [a, b, k] of ranges) {
    if (a < i) continue;
    pushWords(i, a);
    segs.push({ t: src.slice(a, b), k });
    i = b;
  }
  pushWords(i, src.length);
  return segs;
}

// Keys for a steering query typed by the reader.
export function queryKeys(q) {
  return [...new Set(keysOf(q))];
}

export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h >>> 0;
}
