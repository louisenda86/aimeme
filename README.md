# aimeme

AI news, ranked by how much of the conversation each story holds.

Aimeme reads 54 AI feeds (lab blogs, newsrooms, analysts), 54 AI accounts on X, Hacker News and Hugging Face's daily papers. It groups coverage of the same event into stories and treats the front page as a probability distribution: each story's share of attention sets its type size, weight and width.

## Run it

```bash
npm run crawl   # fetch every source, write data/latest.json (about 10 seconds)
npm run serve   # http://localhost:4319
```

Node 20 or newer, no dependencies.

## What the page does that Techmeme doesn't

- **Temperature.** A softmax over story scores. Turn it down and only the consensus stories stay. Turn it up and single-source scoops and papers come in. The page keeps every story whose share is at least 3% of the leader's (min-p).
- **Time.** Replays the front page as it stood at any moment in the last 48 hours, rebuilt from what had been published by then. You can watch a story break.
- **Steer.** Type a company, a model or a topic. Matching stories gain weight, the page re-forms around them and the matched words light up.
- **Attention.** Hover or focus a story (j/k). Related stories stay lit, everything else fades, arcs connect them and the words they share are highlighted.
- **Map.** Stories laid out by what they're about, using a force layout over their shared vocabulary. Headlines are the stories in view, dots are the long tail and faint names mark where each company's stories cluster.
- **X posts.** A switch between Steer and List/Map brings in posts from AI labs, founders and researchers on X. Each post joins the story it links to or talks about, shows under that story with its likes, and adds weight to it. Posts nobody else has covered become stories of their own. Switch it off for newsrooms only (`p` toggles it, `?x=0` links to it).
- **Image on hover.** Point at a headline and the story's picture fades in beside the pointer and follows it. Pictures come from the feed, the X post, the paper's thumbnail or the article's own preview image (og:image). They load only on hover, and touch screens don't get them.
- **Primary source.** Each story links the announcement, paper, repo or model card it's about, when one can be found.
- **Spread.** A strip showing when each outlet picked the story up, and who was first.
- **Since your last visit.** New stories get a dot, and stories that gained outlets show how many.

## How ranking works

`assets/rank.js` holds the whole model:

```
score = 1.6·ln(1 + weighted outlets) + 0.45·ln(1 + HN points/40) + 0.35·ln(1 + HF upvotes/25)
      + 0.45·ln(1 + likes on X/2000) + 0.2·[has primary source] + 0.35·ln(1 + outlets in the last 6h)
      − ln(1 + age/12h)
share = softmax(0.9 · (score + steer bias) / temperature)
```

`assets/text.js` holds the tokenizer and entity list. The crawler uses it to cluster and the page uses it to highlight, so they always agree.

## Files

- `crawler/sources.mjs`: every feed and X account, its kind and weight
- `crawler/crawl.mjs`: fetch, dedupe, cluster (TF-IDF plus entities), primary-source detection, neighbours, map layout
- `assets/rank.js`: scores, softmax, min-p
- `assets/app.js`: the page
- `.github/workflows/crawl.yml`: re-crawls every 30 minutes and publishes to GitHub Pages

## Reliability

- A feed or X account that refuses a run keeps the stories it had in the last published snapshot, so one blocked request doesn't wipe a source off the page. The footer marks those sources.
- Feeds that refuse a browser-like client get one retry as a plain feed reader.
- The workflow deploys from its own job after the build, with one retry, because GitHub's artifact service sometimes lags behind the upload.

## Notes

- X posts come from the public FxTwitter API (api.fxtwitter.com), not X's own API, which needs a paid key. If FxTwitter is down, posts fall back to the last snapshot.

- Headlines and excerpts link to their publishers, and excerpts are kept to a couple of lines.
- The Anthropic feed comes from a community mirror, because anthropic.com has no RSS.
- No human editors yet. Clustering sometimes merges neighbouring stories about the same company.
