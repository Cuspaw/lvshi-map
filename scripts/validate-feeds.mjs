import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BLOGGERS_DIR = path.join(ROOT, 'src', 'data', 'bloggers');
const SYNC_STATE_PATH = path.join(ROOT, 'src', 'data', 'syncState.json');

const errors = [];
const placeIds = new Set();
const videoIds = new Set();

const files = fs
  .readdirSync(BLOGGERS_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort();

if (files.length === 0) {
  errors.push('No blogger feed JSON files found in src/data/bloggers');
}

const bloggerIds = new Set();

for (const file of files) {
  const fullPath = path.join(BLOGGERS_DIR, file);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (err) {
    errors.push(`${file}: invalid JSON (${err.message})`);
    continue;
  }

  const b = data.blogger;
  if (!b || !b.id || !b.name) {
    errors.push(`${file}: missing blogger.id or blogger.name`);
    continue;
  }
  bloggerIds.add(b.id);

  const isCuratedCollection =
    b.id === 'blogger-baozang-xiaodian' || !b.profileUrl;
  if (
    !isCuratedCollection &&
    (!b.profileUrl || !b.profileUrl.includes('douyin.com/user/'))
  ) {
    errors.push(`${file}: invalid or missing profileUrl for ${b.name}`);
  }

  for (const p of data.places ?? []) {
    if (!p.id) {
      errors.push(`${file}: place missing id (${p.name})`);
    } else if (placeIds.has(p.id)) {
      errors.push(`${file}: duplicate place.id "${p.id}"`);
    } else {
      placeIds.add(p.id);
    }

    if (
      typeof p.lat !== 'number' ||
      typeof p.lng !== 'number' ||
      p.lat < 18 ||
      p.lat > 54 ||
      p.lng < 73 ||
      p.lng > 136
    ) {
      errors.push(`${file}: invalid China coords (${p.lat}, ${p.lng}) for ${p.name}`);
    }

    if (!Array.isArray(p.videos) || p.videos.length === 0) {
      errors.push(`${file}: place "${p.name}" has zero videos`);
    }

    for (const v of p.videos ?? []) {
      if (!v.id) {
        errors.push(`${file}: video missing id in "${p.name}"`);
      } else if (videoIds.has(v.id)) {
        errors.push(`${file}: duplicate video.id "${v.id}"`);
      } else {
        videoIds.add(v.id);
      }

      for (const dim of ['overall', 'dishes', 'value', 'experience']) {
        const s = v.ratings?.[dim]?.score;
        if (s !== null && s !== undefined) {
          if (typeof s !== 'number' || s < 0.5 || s > 5 || Math.round(s * 2) !== s * 2) {
            errors.push(`${file}: invalid ${dim}.score=${s} on video ${v.id}`);
          }
        }
      }
    }
  }
}

if (!fs.existsSync(SYNC_STATE_PATH)) {
  errors.push('Missing src/data/syncState.json');
} else {
  try {
    const syncState = JSON.parse(fs.readFileSync(SYNC_STATE_PATH, 'utf8'));
    if (!syncState.lastSyncAt || !syncState.bloggers) {
      errors.push('syncState.json missing lastSyncAt or bloggers');
    } else {
      for (const bid of bloggerIds) {
        if (!syncState.bloggers[bid]) {
          errors.push(`syncState.json missing entry for blogger ${bid}`);
        }
      }
    }
  } catch (err) {
    errors.push(`syncState.json invalid JSON (${err.message})`);
  }
}

if (errors.length > 0) {
  console.error('Feed validation FAILED:\n' + errors.map((e) => ' - ' + e).join('\n'));
  process.exit(1);
}

console.log(
  `Feed validation OK: ${files.length} bloggers, ${placeIds.size} feed places, ${videoIds.size} videos.`
);
