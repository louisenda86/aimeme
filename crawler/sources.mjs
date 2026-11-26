// Every source Aimeme reads. kind decides how a source counts:
//   lab       official announcements (also count as primary sources)
//   press     newsrooms
//   analysis  newsletters and expert blogs
//   paper     research venues
// w is how much one appearance moves a story. filter: true means the feed covers more than AI,
// so only AI items are kept. roundup: true means one post covers many stories, so only its
// title is used for clustering.

export const SOURCES = [
  // labs
  { id: 'openai', name: 'OpenAI', kind: 'lab', w: 0.9, url: 'https://openai.com/news/rss.xml', home: 'openai.com' },
  { id: 'anthropic', name: 'Anthropic', kind: 'lab', w: 0.9, url: 'https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_news.xml', home: 'anthropic.com' },
  { id: 'deepmind', name: 'Google DeepMind', kind: 'lab', w: 0.9, url: 'https://deepmind.google/blog/rss.xml', home: 'deepmind.google' },
  { id: 'googleai', name: 'Google', kind: 'lab', w: 0.8, url: 'https://blog.google/technology/ai/rss/', home: 'blog.google' },
  { id: 'gresearch', name: 'Google Research', kind: 'lab', w: 0.7, url: 'https://research.google/blog/rss/', home: 'research.google' },
  { id: 'msr', name: 'Microsoft Research', kind: 'lab', w: 0.7, url: 'https://www.microsoft.com/en-us/research/feed/', home: 'microsoft.com' },
  { id: 'hf', name: 'Hugging Face', kind: 'lab', w: 0.7, url: 'https://huggingface.co/blog/feed.xml', home: 'huggingface.co' },
  { id: 'nvidia', name: 'Nvidia', kind: 'lab', w: 0.7, url: 'https://blogs.nvidia.com/feed/', home: 'nvidia.com', filter: true },
  { id: 'aws', name: 'AWS', kind: 'lab', w: 0.4, url: 'https://aws.amazon.com/blogs/machine-learning/feed/', home: 'aws.amazon.com' },
  { id: 'appleml', name: 'Apple Machine Learning', kind: 'lab', w: 0.7, url: 'https://machinelearning.apple.com/rss.xml', home: 'machinelearning.apple.com' },
  { id: 'ai2', name: 'Ai2', kind: 'lab', w: 0.6, url: 'https://allenai.org/rss.xml', home: 'allenai.org' },
  { id: 'ollama', name: 'Ollama', kind: 'lab', w: 0.5, url: 'https://ollama.com/blog/rss.xml', home: 'ollama.com' },
  { id: 'ghblog', name: 'GitHub', kind: 'lab', w: 0.5, url: 'https://github.blog/ai-and-ml/feed/', home: 'github.blog' },

  // press
  { id: 'bloomberg', name: 'Bloomberg', kind: 'press', w: 1.2, url: 'https://feeds.bloomberg.com/technology/news.rss', home: 'bloomberg.com', filter: true },
  { id: 'ft', name: 'Financial Times', kind: 'press', w: 1.2, url: 'https://www.ft.com/artificial-intelligence?format=rss', home: 'ft.com' },
  { id: 'nyt', name: 'The New York Times', kind: 'press', w: 1.2, url: 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml', home: 'nytimes.com', filter: true },
  { id: 'wsj', name: 'The Wall Street Journal', kind: 'press', w: 1.2, url: 'https://feeds.a.dj.com/rss/RSSWSJD.xml', home: 'wsj.com', filter: true },
  { id: 'information', name: 'The Information', kind: 'press', w: 1.15, url: 'https://www.theinformation.com/feed', home: 'theinformation.com', filter: true },
  { id: 'verge', name: 'The Verge', kind: 'press', w: 1.1, url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', home: 'theverge.com' },
  { id: 'techcrunch', name: 'TechCrunch', kind: 'press', w: 1.1, url: 'https://techcrunch.com/category/artificial-intelligence/feed/', home: 'techcrunch.com' },
  { id: 'ars', name: 'Ars Technica', kind: 'press', w: 1.05, url: 'https://arstechnica.com/ai/feed/', home: 'arstechnica.com' },
  { id: 'wired', name: 'Wired', kind: 'press', w: 1.05, url: 'https://www.wired.com/feed/tag/ai/latest/rss', home: 'wired.com' },
  { id: 'mittr', name: 'MIT Technology Review', kind: 'press', w: 1.05, url: 'https://www.technologyreview.com/topic/artificial-intelligence/feed', home: 'technologyreview.com' },
  { id: 'axios', name: 'Axios', kind: 'press', w: 1.0, url: 'https://api.axios.com/feed/', home: 'axios.com', filter: true },
  { id: 'cnbc', name: 'CNBC', kind: 'press', w: 1.0, url: 'https://www.cnbc.com/id/19854910/device/rss/rss.html', home: 'cnbc.com', filter: true },
  { id: 'guardian', name: 'The Guardian', kind: 'press', w: 1.0, url: 'https://www.theguardian.com/technology/artificialintelligenceai/rss', home: 'theguardian.com' },
  { id: 'bbc', name: 'BBC', kind: 'press', w: 1.0, url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', home: 'bbc.co.uk', filter: true },
  { id: 'bi', name: 'Business Insider', kind: 'press', w: 0.9, url: 'https://feeds.businessinsider.com/custom/all', home: 'businessinsider.com', filter: true },
  { id: 'f404', name: '404 Media', kind: 'press', w: 0.9, url: 'https://www.404media.co/rss/', home: '404media.co', filter: true },
  { id: 'atlantic', name: 'The Atlantic', kind: 'press', w: 0.9, url: 'https://www.theatlantic.com/feed/channel/technology/', home: 'theatlantic.com', filter: true },
  { id: 'decoder', name: 'The Decoder', kind: 'press', w: 0.85, url: 'https://the-decoder.com/feed/', home: 'the-decoder.com' },
  { id: 'ieee', name: 'IEEE Spectrum', kind: 'press', w: 0.85, url: 'https://spectrum.ieee.org/feeds/topic/artificial-intelligence.rss', home: 'spectrum.ieee.org' },
  { id: 'fastco', name: 'Fast Company', kind: 'press', w: 0.8, url: 'https://www.fastcompany.com/section/artificial-intelligence/rss', home: 'fastcompany.com' },
  { id: 'siliconangle', name: 'SiliconANGLE', kind: 'press', w: 0.75, url: 'https://siliconangle.com/category/ai/feed/', home: 'siliconangle.com' },
  { id: 'zdnet', name: 'ZDNET', kind: 'press', w: 0.75, url: 'https://www.zdnet.com/topic/artificial-intelligence/rss.xml', home: 'zdnet.com' },
  { id: 'register', name: 'The Register', kind: 'press', w: 0.8, url: 'https://www.theregister.com/software/ai_ml/headlines.atom', home: 'theregister.com' },
  { id: 'gizmodo', name: 'Gizmodo', kind: 'press', w: 0.75, url: 'https://gizmodo.com/tag/artificial-intelligence/rss', home: 'gizmodo.com' },
  { id: 'engadget', name: 'Engadget', kind: 'press', w: 0.8, url: 'https://www.engadget.com/rss.xml', home: 'engadget.com', filter: true },

  // analysis
  { id: 'simonw', name: 'Simon Willison', kind: 'analysis', w: 0.85, url: 'https://simonwillison.net/atom/everything/', home: 'simonwillison.net' },
  { id: 'platformer', name: 'Platformer', kind: 'analysis', w: 0.85, url: 'https://www.platformer.news/rss/', home: 'platformer.news', filter: true },
  { id: 'latent', name: 'Latent Space', kind: 'analysis', w: 0.7, url: 'https://www.latent.space/feed', home: 'latent.space', roundup: true },
  { id: 'interconnects', name: 'Interconnects', kind: 'analysis', w: 0.75, url: 'https://www.interconnects.ai/feed', home: 'interconnects.ai' },
  { id: 'importai', name: 'Import AI', kind: 'analysis', w: 0.6, url: 'https://importai.substack.com/feed', home: 'importai.substack.com', roundup: true },
  { id: 'oneuseful', name: 'One Useful Thing', kind: 'analysis', w: 0.7, url: 'https://www.oneusefulthing.org/feed', home: 'oneusefulthing.org' },
  { id: 'marcus', name: 'Gary Marcus', kind: 'analysis', w: 0.6, url: 'https://garymarcus.substack.com/feed', home: 'garymarcus.substack.com' },
  { id: 'snakeoil', name: 'AI as Normal Technology', kind: 'analysis', w: 0.7, url: 'https://www.aisnakeoil.com/feed', home: 'aisnakeoil.com' },
  { id: 'bensbites', name: "Ben's Bites", kind: 'analysis', w: 0.45, url: 'https://www.bensbites.com/feed', home: 'bensbites.com', roundup: true },
  { id: 'lastweek', name: 'Last Week in AI', kind: 'analysis', w: 0.45, url: 'https://lastweekin.ai/feed', home: 'lastweekin.ai', roundup: true },
  { id: 'aisupremacy', name: 'AI Supremacy', kind: 'analysis', w: 0.45, url: 'https://www.ai-supremacy.com/feed', home: 'ai-supremacy.com' },
  { id: 'lesswrong', name: 'LessWrong', kind: 'analysis', w: 0.5, url: 'https://www.lesswrong.com/feed.xml?view=curated-rss', home: 'lesswrong.com', filter: true },
  { id: 'alignment', name: 'Alignment Forum', kind: 'analysis', w: 0.5, url: 'https://www.alignmentforum.org/feed.xml', home: 'alignmentforum.org' },
  { id: 'aiweirdness', name: 'AI Weirdness', kind: 'analysis', w: 0.5, url: 'https://www.aiweirdness.com/rss/', home: 'aiweirdness.com' },
  { id: 'lobsters', name: 'Lobsters', kind: 'analysis', w: 0.4, url: 'https://lobste.rs/t/ai.rss', home: 'lobste.rs', linkOut: true },

  // research
  { id: 'natureml', name: 'Nature', kind: 'press', w: 0.85, url: 'https://www.nature.com/subjects/machine-learning.rss', home: 'nature.com' },
];

// Names for domains that show up through Hacker News links.
export const DOMAIN_NAMES = {
  'arxiv.org': 'arXiv', 'github.com': 'GitHub', 'huggingface.co': 'Hugging Face', 'youtube.com': 'YouTube',
  'x.com': 'X', 'twitter.com': 'X', 'medium.com': 'Medium', 'reuters.com': 'Reuters', 'apnews.com': 'AP',
  'washingtonpost.com': 'The Washington Post', 'economist.com': 'The Economist', 'semafor.com': 'Semafor',
  'theinformation.com': 'The Information', 'npr.org': 'NPR', 'politico.com': 'Politico', 'cnn.com': 'CNN',
  'forbes.com': 'Forbes', 'fortune.com': 'Fortune', 'vox.com': 'Vox', 'newyorker.com': 'The New Yorker',
  'nature.com': 'Nature', 'science.org': 'Science', 'quantamagazine.org': 'Quanta', 'mistral.ai': 'Mistral',
  'x.ai': 'xAI', 'ai.meta.com': 'Meta AI', 'qwenlm.github.io': 'Qwen', 'deepseek.com': 'DeepSeek',
  'news.ycombinator.com': 'Hacker News', 'stratechery.com': 'Stratechery', 'semianalysis.com': 'SemiAnalysis',
  'theregister.com': 'The Register', 'tomshardware.com': "Tom's Hardware", 'phoronix.com': 'Phoronix',
  'lwn.net': 'LWN', 'blog.cloudflare.com': 'Cloudflare', 'cursor.com': 'Cursor', 'perplexity.ai': 'Perplexity',
};

// Domains whose pages are a story's source of record.
export const PRIMARY_HOSTS = [
  [/^arxiv\.org$/, 'arXiv', 'paper'],
  [/^github\.com$/, 'GitHub', 'repo'],
  [/^huggingface\.co$/, 'Hugging Face', 'model card'],
  [/(^|\.)openai\.com$/, 'OpenAI', 'announcement'],
  [/(^|\.)anthropic\.com$/, 'Anthropic', 'announcement'],
  [/(^|\.)deepmind\.google$/, 'Google DeepMind', 'announcement'],
  [/^blog\.google$/, 'Google', 'announcement'],
  [/^(aistudio|ai|developers|cloud|docs\.cloud|labs)\.google(\.com)?$|^developers\.googleblog\.com$/, 'Google', 'announcement'],
  [/^research\.google$/, 'Google Research', 'post'],
  [/^ai\.meta\.com$/, 'Meta AI', 'announcement'],
  [/^about\.fb\.com$/, 'Meta', 'announcement'],
  [/(^|\.)mistral\.ai$/, 'Mistral', 'announcement'],
  [/^x\.ai$/, 'xAI', 'announcement'],
  [/^(nvidianews|blogs)\.nvidia\.com$/, 'Nvidia', 'announcement'],
  [/^machinelearning\.apple\.com$/, 'Apple', 'post'],
  [/(^|\.)deepseek\.com$/, 'DeepSeek', 'announcement'],
  [/^qwenlm\.github\.io$/, 'Qwen', 'announcement'],
  [/^allenai\.org$/, 'Ai2', 'announcement'],
  [/^ollama\.com$/, 'Ollama', 'post'],
  [/^(www\.)?nature\.com$/, 'Nature', 'paper', /\/articles\/s\d/],
  [/^(www\.)?science\.org$/, 'Science', 'paper', /\/doi\/(abs\/)?10\.1126\/sci/],
];

export const AI_RE = /\b(AI|A\.I\.|AGI)\b|artificial intelligence|machine learning|neural net|\bLLMs?\b|large language|chatbots?|chatgpt|openai|anthropic|claude|gemini|deepmind|copilot|\bgpt|generative|genai|deepseek|nvidia|\bgpus?\b|data cent(er|re)s?|agentic|\bai agents?\b|humanoid|robotaxi|transformer model|diffusion model|\bsora\b|midjourney|\bllama\b|mistral|\bgrok\b|\bxai\b|qwen|hugging ?face|perplexity|altman|amodei|hassabis|deep learning|inference|superintelligence|\bTPUs?\b/i;

// Accounts on X, read through the public FxTwitter API (api.fxtwitter.com).
// w is how much one post moves a story when X posts are switched on.
// filter: true means the account posts about more than AI, so only AI posts are kept.
export const X_ACCOUNTS = [
  // labs and products
  { h: 'OpenAI', w: 0.6 }, { h: 'OpenAIDevs', w: 0.45 }, { h: 'ChatGPTapp', w: 0.4 },
  { h: 'AnthropicAI', w: 0.6 }, { h: 'claudeai', w: 0.45 },
  { h: 'GoogleDeepMind', w: 0.6 }, { h: 'GoogleAI', w: 0.45 }, { h: 'GeminiApp', w: 0.4 },
  { h: 'AIatMeta', w: 0.55 }, { h: 'MistralAI', w: 0.5 }, { h: 'xai', w: 0.5 },
  { h: 'deepseek_ai', w: 0.55 }, { h: 'Alibaba_Qwen', w: 0.5 }, { h: 'Kimi_Moonshot', w: 0.45 },
  { h: 'nvidia', w: 0.45, filter: true }, { h: 'NVIDIAAI', w: 0.45 }, { h: 'huggingface', w: 0.45 },
  { h: 'perplexity_ai', w: 0.4 }, { h: 'cursor_ai', w: 0.4 }, { h: 'MSFTResearch', w: 0.4 },
  { h: 'allen_ai', w: 0.4 }, { h: 'ollama', w: 0.35 }, { h: 'runwayml', w: 0.35 },
  { h: 'elevenlabsio', w: 0.35 }, { h: 'cohere', w: 0.35 },
  // people
  { h: 'sama', w: 0.55 }, { h: 'gdb', w: 0.45 }, { h: 'demishassabis', w: 0.5 },
  { h: 'sundarpichai', w: 0.45, filter: true }, { h: 'satyanadella', w: 0.45, filter: true },
  { h: 'karpathy', w: 0.5 }, { h: 'ylecun', w: 0.45, filter: true },
  { h: 'AndrewYNg', w: 0.4 }, { h: 'fchollet', w: 0.4 }, { h: 'JeffDean', w: 0.45 }, { h: 'DrJimFan', w: 0.4 },
  { h: 'simonw', w: 0.4 }, { h: 'emollick', w: 0.4 }, { h: 'natolambert', w: 0.35 }, { h: 'swyx', w: 0.35 },
  { h: 'jackclarkSF', w: 0.4 }, { h: 'GaryMarcus', w: 0.35 }, { h: 'mustafasuleyman', w: 0.4 },
  { h: 'alexandr_wang', w: 0.4 }, { h: 'AravSrinivas', w: 0.4 }, { h: 'polynoamial', w: 0.35 },
  { h: 'OfficialLoganK', w: 0.4 }, { h: 'mikeyk', w: 0.35 }, { h: 'janleike', w: 0.35 },
  { h: 'ilyasut', w: 0.45 }, { h: 'miramurati', w: 0.4 },
  // reporters and trackers
  { h: 'testingcatalog', w: 0.35 }, { h: 'btibor91', w: 0.3 }, { h: 'rowancheung', w: 0.3 },
];
