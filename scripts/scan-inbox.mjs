// Run via: ego-browser nodejs -e "await import('file:///d:/antis/scripts/scan-inbox.mjs')"
const fs = await import('node:fs');
const path = await import('node:path');

const ROOT = 'D:/antis';
const INBOX_PATH = path.join(ROOT, 'inbox', 'baozang-links.txt');
const BLOGGERS_DIR = path.join(ROOT, 'src', 'data', 'bloggers');
const OUT_DIR = path.join(ROOT, 'data');
const OUT_JSON = path.join(OUT_DIR, 'inbox-candidates.json');
const OUT_DIGEST = path.join(OUT_DIR, 'inbox-digest.txt');

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

if (!fs.existsSync(INBOX_PATH)) {
  console.log(`INBOX_MISSING: ${INBOX_PATH}`);
  process.exit(0);
}

const rawLines = fs
  .readFileSync(INBOX_PATH, 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'));

if (rawLines.length === 0) {
  fs.writeFileSync(OUT_JSON, JSON.stringify({ entries: [] }, null, 2) + '\n', 'utf8');
  fs.writeFileSync(OUT_DIGEST, 'EMPTY_INBOX\n', 'utf8');
  console.log('EMPTY_INBOX: no non-comment lines in inbox/baozang-links.txt');
  process.exit(0);
}

const knownVideoIds = new Set();
for (const file of fs.readdirSync(BLOGGERS_DIR).filter((f) => f.endsWith('.json'))) {
  const feed = JSON.parse(fs.readFileSync(path.join(BLOGGERS_DIR, file), 'utf8'));
  for (const p of feed.places ?? []) {
    for (const v of p.videos ?? []) {
      const m = String(v.douyinUrl ?? '').match(/\/(?:video|note)\/(\d+)/);
      if (m) knownVideoIds.add(m[1]);
    }
  }
}

function decodeSnowflakeDate(videoId) {
  try {
    const tsMs = Number(BigInt(videoId) >> 32n) * 1000;
    return new Date(tsMs + 8 * 3600 * 1000).toISOString().slice(0, 10);
  } catch {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }
}

function classifyLinkType(canonicalUrl) {
  if (/\/video\/\d+/.test(canonicalUrl)) return 'video';
  if (/\/note\/\d+/.test(canonicalUrl)) return 'note';
  if (/\/(poi|local)\/|poi_id=|amap|life_service/i.test(canonicalUrl)) return 'poi';
  return 'other';
}

const parsedEntries = rawLines.map((line, index) => {
  const urlMatch = line.match(/https?:\/\/[^\s"'<>]+/i);
  const url = urlMatch ? urlMatch[0].replace(/[),.;!?，。；！？]+$/, '') : null;
  const note = url ? line.replace(urlMatch[0], '').replace(/\s+/g, ' ').trim() : line;
  const isDouyin = Boolean(url && /douyin\.com|iesdouyin\.com/i.test(url));
  return { index: index + 1, rawLine: line, url, isDouyin, note };
});

const douyinEntries = parsedEntries.filter((e) => e.isDouyin && e.url);
const nonDouyinEntries = parsedEntries.filter((e) => !e.isDouyin);

const results = {
  scannedAt: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
  blockedByGate: false,
  douyinExtracted: [],
  plainOrExternal: nonDouyinEntries,
};

if (douyinEntries.length > 0) {
  const task = await taskSpace('lvshi-inbox-scan');
  const page = (await task.pages())[0] ?? (await task.adopt((await task.tabs())[0].page));

  for (const item of douyinEntries) {
    await page.goto(item.url);
    await page.waitForTimeout(2200);
    await page.mouse.wheel(0, 600, { label: 'Scroll down to comments and details' });
    await page.waitForTimeout(800);
    await page.mouse.wheel(0, 600, { label: 'Load deeper comments' });
    await page.waitForTimeout(700);

    const canonicalUrl = await page.url();
    const linkType = classifyLinkType(canonicalUrl);
    const idMatch = String(canonicalUrl).match(/\/(?:video|note)\/(\d+)/);
    const videoId = idMatch ? idMatch[1] : null;
    const alreadyExists = Boolean(videoId && knownVideoIds.has(videoId));

    const detail = await page.evaluate(() => {
      const h1 = (document.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim();
      const bodyText = (document.body.innerText || '').replace(/\s+/g, ' ').trim();
      const rawInnerText = document.body.innerText || '';
      const hasCaptcha =
        (/验证码|滑块|安全验证|请完成验证/.test(rawInnerText) && !h1 && rawInnerText.length < 600) ||
        Boolean(document.querySelector('#captcha_container, .captcha_verify_container'));

      const authorLink = document.querySelector(
        '[data-e2e="feed-video-nickname"] a, [data-e2e="user-info"] a[href*="/user/"], [data-e2e="detail-video-info"] a[href*="/user/"], a[href*="douyin.com/user/"]'
      );
      const authorEl =
        authorLink ||
        document.querySelector('[data-e2e="feed-video-nickname"], [data-e2e="user-info"]');
      const authorName = (authorEl?.textContent || '').replace(/\s+/g, ' ').trim();
      const authorHref = authorLink?.getAttribute('href') || '';
      const authorProfileUrl = authorHref
        ? authorHref.startsWith('http')
          ? authorHref
          : `https://www.douyin.com${authorHref}`
        : '';

      const poiAnchors = [...document.querySelectorAll('a[href*="/poi/"]')]
        .map((a) => (a.textContent || '').replace(/\s+/g, ' ').trim())
        .filter(Boolean);

      const entities = [
        ...new Set(
          [...document.querySelectorAll('[data-e2e="comment-list"] a[href*="comment_named_entity_search"]')]
            .map((a) => (a.textContent || '').trim())
            .filter(Boolean)
        ),
      ];
      const aiMatch = rawInnerText.match(/章节要点[\s\S]{0,1400}?内容由AI生成/);
      const searchHintMatch = rawInnerText.match(/大家都在搜[：:]\s*([^\n]+)/);
      const commentRaw = (
        document.querySelector('[data-e2e="comment-list"]')?.innerText || ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 3500);

      const adTerms = ['团购', '同款', '小黄车', '优惠券', '立即抢购', '精选联盟', '推广', '下单'];
      const cleanedBodyForAd = rawInnerText
        .replace(/广告投放[\s\S]{0,200}站点地图/g, '')
        .slice(0, 2200);
      const adSignals = adTerms.filter((t) => `${cleanedBodyForAd} ${h1}`.includes(t));

      return {
        hasCaptcha,
        authorName,
        authorProfileUrl,
        h1,
        bodySnippet: bodyText.slice(0, 1200),
        poiAnchors,
        entities,
        aiSummary: aiMatch ? aiMatch[0].replace(/\s+/g, ' ').trim() : '',
        searchHint: searchHintMatch ? searchHintMatch[1].trim() : '',
        adSignals,
        commentRaw,
      };
    });

    if (detail.hasCaptcha) {
      results.blockedByGate = true;
      console.log(`BLOCKED_BY_DOUYIN_GATE at inbox line ${item.index}: ${item.url}`);
      break;
    }

    results.douyinExtracted.push({
      ...item,
      canonicalUrl,
      linkType,
      videoId,
      publishedAt: videoId
        ? decodeSnowflakeDate(videoId)
        : new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10),
      alreadyExists,
      ...detail,
    });
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2) + '\n', 'utf8');

  if (results.blockedByGate) {
    await task.handOff();
  } else {
    await task.finish({ keep: [] });
  }
} else {
  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2) + '\n', 'utf8');
}

const digestBlocks = [];
for (const c of results.douyinExtracted) {
  digestBlocks.push(
    [
      `--- #${c.index} [${c.linkType}] [${c.authorName || '未知作者'}] ${c.videoId || 'NO_ID'} ${c.publishedAt} ${c.alreadyExists ? '[ALREADY_IN_FEED]' : ''} ENT:${c.entities.join(',') || '-'} POI:${c.poiAnchors.join(',') || '-'} AD:${c.adSignals.join(',') || '-'} SH:${c.searchHint || '-'}`,
      `URL: ${c.canonicalUrl}`,
      `PROFILE: ${c.authorProfileUrl || '-'}`,
      `NOTE: ${c.note || '-'}`,
      `H1: ${c.h1 || '-'}`,
      `BODY: ${c.bodySnippet || '-'}`,
      `AI: ${c.aiSummary || '-'}`,
      `CMT: ${c.commentRaw || '-'}`,
    ].join('\n')
  );
}
for (const p of results.plainOrExternal) {
  digestBlocks.push(
    `--- #${p.index} [EXTERNAL_OR_TEXT]\nURL: ${p.url || '-'}\nTEXT: ${p.note || p.rawLine}`
  );
}

fs.writeFileSync(
  OUT_DIGEST,
  digestBlocks.length > 0 ? digestBlocks.join('\n\n') + '\n' : 'EMPTY_INBOX\n',
  'utf8'
);

console.log(
  `Inbox scan done: blocked=${results.blockedByGate}, douyin=${results.douyinExtracted.length}, textOrOther=${results.plainOrExternal.length}`
);
