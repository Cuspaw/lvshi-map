import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BLOGGERS_DIR = path.join(ROOT, 'src', 'data', 'bloggers');
const SYNC_STATE_PATH = path.join(ROOT, 'src', 'data', 'syncState.json');

function getTodayCST() {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  return now.toISOString().slice(0, 10);
}

function parseArgInt(name) {
  const arg = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!arg) return undefined;
  const val = Number(arg.split('=')[1]);
  return Number.isFinite(val) ? val : undefined;
}

function parseArgStr(name) {
  const arg = process.argv.find((a) => a.startsWith(`--${name}=`));
  return arg ? arg.slice(name.length + 3) : undefined;
}

let prevState = {
  lastSyncAt: getTodayCST(),
  lastSyncAddedPlaces: 0,
  lastSyncAddedVideos: 0,
  bloggers: {},
};

if (fs.existsSync(SYNC_STATE_PATH)) {
  try {
    prevState = JSON.parse(fs.readFileSync(SYNC_STATE_PATH, 'utf8'));
  } catch {
    // ignore corrupt previous state
  }
}

const files = fs
  .readdirSync(BLOGGERS_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort();

const bloggersState = {};

for (const file of files) {
  const slug = path.basename(file, '.json');
  const feed = JSON.parse(
    fs.readFileSync(path.join(BLOGGERS_DIR, file), 'utf8')
  );
  const b = feed.blogger;
  const prevBlogger = prevState.bloggers?.[b.id] ?? {};

  const videos = (feed.places ?? []).flatMap((p) => p.videos ?? []);
  let maxId = null;
  let maxDate = '';

  for (const v of videos) {
    const match = String(v.douyinUrl ?? '').match(/\/video\/(\d+)/);
    if (match) {
      const id = match[1];
      if (!maxId || BigInt(id) > BigInt(maxId)) {
        maxId = id;
        maxDate = v.publishedAt || maxDate;
      }
    }
    if (v.publishedAt && (!maxDate || v.publishedAt > maxDate)) {
      maxDate = v.publishedAt;
    }
  }

  bloggersState[b.id] = {
    slug,
    name: b.name,
    profileUrl: b.profileUrl || prevBlogger.profileUrl || '',
    lastVideoId: maxId || prevBlogger.lastVideoId || '0',
    lastPublishedAt: maxDate || prevBlogger.lastPublishedAt || '',
    skippedVideoIds: Array.isArray(prevBlogger.skippedVideoIds)
      ? Array.from(new Set(prevBlogger.skippedVideoIds))
      : [],
  };
}

const addedPlacesArg = parseArgInt('added-places');
const addedVideosArg = parseArgInt('added-videos');
const dateArg = parseArgStr('date');

const nextState = {
  lastSyncAt: dateArg || prevState.lastSyncAt || getTodayCST(),
  lastSyncAddedPlaces:
    addedPlacesArg !== undefined
      ? addedPlacesArg
      : (prevState.lastSyncAddedPlaces ?? 0),
  lastSyncAddedVideos:
    addedVideosArg !== undefined
      ? addedVideosArg
      : (prevState.lastSyncAddedVideos ?? 0),
  bloggers: bloggersState,
};

fs.writeFileSync(SYNC_STATE_PATH, JSON.stringify(nextState, null, 2) + '\n', 'utf8');
console.log(
  `Wrote ${SYNC_STATE_PATH} (${Object.keys(bloggersState).length} bloggers, lastSyncAt=${nextState.lastSyncAt})`
);
