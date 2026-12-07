import type { Blogger } from '../types';

export interface ParsedDouyinDraft {
  douyinUrl?: string;
  title?: string;
  hashtags: string[];
  detectedCity?: string;
  detectedPrice?: number;
  matchedBloggerId?: string;
  rawText: string;
}

export type DouyinParseAdapter = (
  rawText: string,
  existingBloggers: Blogger[]
) => Promise<ParsedDouyinDraft> | ParsedDouyinDraft;

const KNOWN_CITIES = [
  '成都',
  '顺德',
  '广州',
  '上海',
  '重庆',
  '厦门',
  '北京',
  '杭州',
  '长沙',
  '西安',
  '南京',
  '苏州',
  '潮汕',
  '汕头',
  '泉州',
  '昆明',
  '大理',
  '丽江',
  '武汉',
  '南京',
  '东京',
  '京都',
  '大阪',
  '曼谷',
  '清迈',
  '首尔',
  '新加坡',
  '香港',
  '台北',
];

const URL_REGEX = /https?:\/\/(?:v\.douyin\.com|www\.douyin\.com|m\.douyin\.com)\/[^\s，。！？\]】]+/i;
const GENERIC_URL_REGEX = /https?:\/\/[^\s，。！？\]】]+/i;
const HASHTAG_REGEX = /#([^\s#@，。！？]+)/g;

let customParseAdapter: DouyinParseAdapter | null = null;

/**
 * Plug-in hook for future local browser sync scripts or backend Douyin APIs.
 * Registered adapters override the built-in heuristic share-text parser.
 */
export function registerDouyinParser(adapter: DouyinParseAdapter | null): void {
  customParseAdapter = adapter;
}

export async function parseDouyinShareTextAsync(
  rawText: string,
  existingBloggers: Blogger[]
): Promise<ParsedDouyinDraft> {
  if (customParseAdapter) {
    return await customParseAdapter(rawText, existingBloggers);
  }
  return parseDouyinShareText(rawText, existingBloggers);
}

/**
 * Default client-side parser for Douyin share copy, e.g.:
 * "4.89 复制打开抖音，看看【阿强寻味记的作品】成都玉林必吃老火锅... #成都美食 #火锅 https://v.douyin.com/iRNBxyz/"
 */
export function parseDouyinShareText(
  rawText: string,
  existingBloggers: Blogger[]
): ParsedDouyinDraft {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { hashtags: [], rawText };
  }

  const urlMatch = trimmed.match(URL_REGEX) ?? trimmed.match(GENERIC_URL_REGEX);
  const douyinUrl = urlMatch ? urlMatch[0].replace(/[)\]】>]+$/, '') : undefined;

  const hashtags: string[] = [];
  let tagMatch: RegExpExecArray | null;
  const tagRe = new RegExp(HASHTAG_REGEX.source, 'g');
  while ((tagMatch = tagRe.exec(trimmed)) !== null) {
    if (!hashtags.includes(tagMatch[1])) {
      hashtags.push(tagMatch[1]);
    }
  }

  // Try extracting blogger from "【XXX的作品】" or matching known names/handles
  let matchedBloggerId: string | undefined;
  const authorBracket = trimmed.match(/【([^】]+?)的作品】/);
  if (authorBracket) {
    const candidate = authorBracket[1].trim();
    const hit = existingBloggers.find(
      (b) =>
        b.name.includes(candidate) ||
        candidate.includes(b.name) ||
        b.handle.replace(/^@/, '').toLowerCase() === candidate.toLowerCase()
    );
    if (hit) matchedBloggerId = hit.id;
  }
  if (!matchedBloggerId) {
    const hit = existingBloggers.find(
      (b) =>
        trimmed.includes(b.name) ||
        trimmed.toLowerCase().includes(b.handle.toLowerCase())
    );
    if (hit) matchedBloggerId = hit.id;
  }

  // Detect city mention
  let detectedCity: string | undefined;
  for (const city of KNOWN_CITIES) {
    if (trimmed.includes(city)) {
      detectedCity = city === '顺德' || city === '广州' ? '顺德/广州' : city;
      break;
    }
  }

  // Detect price mention (e.g., 人均80 / 人均 120元 / ¥65)
  let detectedPrice: number | undefined;
  const priceMatch = trimmed.match(/(?:人均|约|¥|￥)\s*(\d{2,4})/);
  if (priceMatch) {
    const n = Number(priceMatch[1]);
    if (Number.isFinite(n) && n >= 5 && n <= 10000) {
      detectedPrice = n;
    }
  }

  // Clean boilerplate to derive a neat video title
  let cleaned = trimmed;
  if (douyinUrl) {
    cleaned = cleaned.replace(douyinUrl, ' ');
  }
  cleaned = cleaned
    .replace(/^\d+\.\d+\s*/, '')
    .replace(/^[A-Za-z0-9]{2,4}:\/\s*/, '')
    .replace(/复制此链接[，,]?\s*打开(?:Dou音|抖音)搜索[，,]?\s*直接观看视频[！!]?/gi, ' ')
    .replace(/复制打开抖音[，,]?\s*(?:看看)?/gi, ' ')
    .replace(/【[^】]+的作品】/g, ' ')
    .replace(/@[\w\u4e00-\u9fa5_-]+/g, ' ')
    .replace(/#[^\s#@，。！？]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    douyinUrl,
    title: cleaned || undefined,
    hashtags,
    detectedCity,
    detectedPrice,
    matchedBloggerId,
    rawText,
  };
}
