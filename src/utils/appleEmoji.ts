const APPLE_EMOJI_MAP: Record<string, string> = {
  '🧭': '1f9ed.png',
  '🌍': '1f30d.png',
  '📍': '1f4cd.png',
  '🗺': '1f5fa-fe0f.png',
  '🔎': '1f50e.png',
  '⚙': '2699-fe0f.png',
  '➕': '2795.png',
  '🥢': '1f962.png',
  '🌶': '1f336-fe0f.png',
  '🍡': '1f361.png',
  '🧄': '1f9c4.png',
  '🍜': '1f35c.png',
  '🍲': '1f372.png',
  '🥟': '1f95f.png',
  '🍢': '1f362.png',
  '🍖': '1f356.png',
  '🦐': '1f990.png',
  '🦀': '1f980.png',
  '🍣': '1f363.png',
  '🍽': '1f37d-fe0f.png',
  '☕': '2615.png',
  '🍸': '1f378.png',
  '🧋': '1f9cb.png',
  '🏮': '1f3ee.png',
  '🍺': '1f37a.png',
  '🍚': '1f35a.png',
  '🥐': '1f950.png',
  '🍰': '1f370.png',
  '🧁': '1f9c1.png',
  '📸': '1f4f8.png',
  '🔥': '1f525.png',
  '💣': '1f4a3.png',
  '⚠': '26a0-fe0f.png',
  '💖': '1f496.png',
  '❤': '2764-fe0f.png',
  '✅': '2705.png',
  '🏆': '1f3c6.png',
  '⚡': '26a1.png',
  '⭐': '2b50.png',
  '📤': '1f4e4.png',
  '💰': '1f4b0.png',
  '🕒': '1f552.png',
  '🍓': '1f353.png',
  '✨': '2728.png',
  '🎁': '1f381.png',
  '🫶': '1faf6.png',
  '💎': '1f48e.png',
  '🌟': '1f31f.png',
  '🎀': '1f380.png',
  '🦊': '1f98a.png',
  '🐱': '1f431.png',
  '🍳': '1f373.png',
  '🧊': '1f9ca.png',
  '🐹': '1f439.png',
};

function normalizeEmojiKey(emoji: string): string {
  return emoji.replace(/\uFE0F/g, '').trim();
}

export function getAppleEmojiUrl(emoji: string): string | null {
  const file = APPLE_EMOJI_MAP[normalizeEmojiKey(emoji)];
  return file ? `${import.meta.env.BASE_URL}apple-emoji/${file}` : null;
}

export function renderAppleEmojiHtml(
  emoji: string,
  sizePx: number,
  extraStyle = ''
): string {
  const url = getAppleEmojiUrl(emoji);
  const safeAlt = emoji.replace(/"/g, '&quot;');
  if (!url) {
    return `<span style="font-size:${Math.round(sizePx * 0.9)}px;line-height:1;display:inline-flex;align-items:center;justify-content:center;${extraStyle}">${safeAlt}</span>`;
  }
  return `<img src="${url}" alt="${safeAlt}" width="${sizePx}" height="${sizePx}" draggable="false" style="width:${sizePx}px;height:${sizePx}px;object-fit:contain;display:block;pointer-events:none;user-select:none;${extraStyle}" />`;
}
