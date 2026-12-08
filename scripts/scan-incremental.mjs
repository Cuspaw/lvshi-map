// Run via: ego-browser nodejs -e "await import('file:///d:/antis/scripts/scan-incremental.mjs')"
const fs = await import('node:fs');
const path = await import('node:path');

const ROOT = 'D:/antis';
const BLOGGERS_DIR = path.join(ROOT, 'src', 'data', 'bloggers');
const SYNC_STATE_PATH = path.join(ROOT, 'src', 'data', 'syncState.json');
const OUT_DIR = path.join(ROOT, 'data');
const OUT_JSON = path.join(OUT_DIR, 'incremental-candidates.json');
const OUT_DIGEST = path.join(OUT_DIR, 'incremental-digest.txt');

const MAX_NEW_VIDEOS_PER_RUN = 24;

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

const syncState = JSON.parse(fs.readFileSync(SYNC_STATE_PATH, 'utf8'));

// Build set of already ingested Douyin video IDs across all feed files
const knownVideoIds = new Set();
for (const file of fs.readdirSync(BLOGGERS_DIR).filter((f) => f.endsWith('.json'))) {
  const feed = JSON.parse(fs.readFileSync(path.join(BLOGGERS_DIR, file), 'utf8'));
  for (const p of feed.places ?? []) {
    for (const v of p.videos ?? []) {
      const m = String(v.douyinUrl ?? '').match(/\/video\/(\d+)/);
      if (m) knownVideoIds.add(m[1]);
    }
  }
}

function decodeSnowflakeDate(videoId) {
  const tsMs = Number(BigInt(videoId) >> 32n) * 1000;
  return new Date(tsMs + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

const task = await taskSpace('lvshi-incremental-sync');
const page = (await task.pages())[0] ?? (await task.adopt((await task.tabs())[0].page));

const results = {
  scannedAt: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
  blockedByGate: false,
  blockedBlogger: null,
  bloggersChecked: 0,
  candidates: [],
};

const candidatesToFetch = [];

for (const [bloggerId, meta] of Object.entries(syncState.bloggers ?? {})) {
  if (!meta.profileUrl) continue;
  results.bloggersChecked += 1;

  const skippedSet = new Set(meta.skippedVideoIds ?? []);
  const watermark = BigInt(meta.lastVideoId || '0');

  await page.goto(meta.profileUrl);
  await page.waitForTimeout(2000);

  // Gentle scroll twice to load top unpinned feed posts
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => {
      const last = [...document.querySelectorAll('[data-e2e="user-post-list"] a[href*="/video/"]')].at(-1);
      last?.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await page.waitForTimeout(900);
  }

  const probe = await page.evaluate(() => {
    const bodyText = document.body.innerText || '';
    const hasCaptcha =
      /验证码|滑块|安全验证|请完成验证/.test(bodyText) &&
      document.querySelectorAll('[data-e2e="user-post-list"] a[href*="/video/"]').length === 0;
    const links = [...document.querySelectorAll('[data-e2e="user-post-list"] a[href*="/video/"]')];
    const items = [];
    const seen = new Set();
    for (const a of links) {
      const href = a.getAttribute('href') || '';
      const m = href.match(/\/video\/(\d+)/);
      if (!m || seen.has(m[1])) continue;
      seen.add(m[1]);
      const cardText = (a.innerText || a.textContent || '').replace(/\s+/g, ' ').trim();
      const isPinned = /^置顶/.test(cardText);
      items.push({ videoId: m[1], cardText, isPinned });
    }
    return {
      hasCaptcha,
      listCount: items.length,
      items: items.slice(0, 18),
    };
  });

  if (probe.hasCaptcha) {
    results.blockedByGate = true;
    results.blockedBlogger = meta.name;
    console.log(`BLOCKED_BY_DOUYIN_GATE while checking ${meta.name}`);
    break;
  }

  const newForBlogger = [];
  for (const item of probe.items) {
    if (knownVideoIds.has(item.videoId) || skippedSet.has(item.videoId)) continue;
    if (BigInt(item.videoId) <= watermark) continue;
    const publishedAt = decodeSnowflakeDate(item.videoId);
    newForBlogger.push({
      bloggerId,
      slug: meta.slug,
      bloggerName: meta.name,
      videoId: item.videoId,
      publishedAt,
      douyinUrl: `https://www.douyin.com/video/${item.videoId}`,
      cardText: item.cardText,
    });
  }

  console.log(
    `[profile] ${meta.name}: loaded=${probe.listCount}, watermark=${meta.lastPublishedAt} (${meta.lastVideoId}), new=${newForBlogger.length}`
  );
  candidatesToFetch.push(...newForBlogger);
}

if (results.blockedByGate) {
  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2) + '\n', 'utf8');
  fs.writeFileSync(
    OUT_DIGEST,
    `BLOCKED_BY_DOUYIN_GATE at blogger: ${results.blockedBlogger}\n`,
    'utf8'
  );
  await task.handOff();
} else {
  const queue = candidatesToFetch.slice(0, MAX_NEW_VIDEOS_PER_RUN);
  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    await page.goto(item.douyinUrl);
    await page.waitForTimeout(1900);
    await page.mouse.wheel(0, 480, { label: 'Scroll to load video comments' });
    await page.waitForTimeout(800);

    const detail = await page.evaluate(() => {
      const h1 = (document.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim();
      const bodyText = document.body.innerText || '';
      const hasCaptcha = /验证码|滑块|安全验证/.test(bodyText) && !h1;
      const entities = [
        ...new Set(
          [...document.querySelectorAll('[data-e2e="comment-list"] a[href*="comment_named_entity_search"]')]
            .map((a) => (a.textContent || '').trim())
            .filter(Boolean)
        ),
      ];
      const aiMatch = bodyText.match(/章节要点[\s\S]{0,1200}?内容由AI生成/);
      const searchHintMatch = bodyText.match(/大家都在搜[：:]\s*([^\n]+)/);
      const commentRaw = (
        document.querySelector('[data-e2e="comment-list"]')?.innerText || ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1800);
      return {
        hasCaptcha,
        h1,
        entities,
        aiSummary: aiMatch ? aiMatch[0].replace(/\s+/g, ' ').trim() : '',
        searchHint: searchHintMatch ? searchHintMatch[1].trim() : '',
        commentRaw,
      };
    });

    if (detail.hasCaptcha) {
      results.blockedByGate = true;
      results.blockedBlogger = `${item.bloggerName} (video ${item.videoId})`;
      console.log(`BLOCKED_BY_DOUYIN_GATE while extracting video ${item.videoId}`);
      break;
    }

    results.candidates.push({ ...item, ...detail });
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2) + '\n', 'utf8');

  const digestLines = results.candidates.map((c) => [
    `--- [${c.bloggerName} (${c.slug})] ${c.videoId} ${c.publishedAt} ENT:${c.entities.join(',') || '-'} SH:${c.searchHint || '-'}`,
    `CARD: ${c.cardText}`,
    `H1: ${c.h1 || '-'}`,
    `AI: ${c.aiSummary || '-'}`,
    `CMT: ${c.commentRaw || '-'}`,
  ].join('\n'));

  fs.writeFileSync(
    OUT_DIGEST,
    digestLines.length > 0
      ? digestLines.join('\n\n') + '\n'
      : `NO_NEW_VIDEOS (checked ${results.bloggersChecked} bloggers at ${results.scannedAt})\n`,
    'utf8'
  );

  if (results.blockedByGate) {
    await task.handOff();
  } else {
    await task.finish({ keep: [] });
  }
}

console.log(
  `Incremental scan finished: blocked=${results.blockedByGate}, bloggersChecked=${results.bloggersChecked}, extracted=${results.candidates.length}`
);
