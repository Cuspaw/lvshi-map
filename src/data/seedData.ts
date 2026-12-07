import type {
  AppDataset,
  Blogger,
  BloggerContributor,
  BloggerFeedFile,
  CityPreset,
  Place,
} from '../types';
import contributorsMap from './contributors.json';
import dageFeed from './bloggers/dage.json';
import pangshiFeed from './bloggers/pangshi.json';
import wulalaFeed from './bloggers/wulala.json';
import xiaozhenFeed from './bloggers/xiaozhen.json';
import caomeixiongFeed from './bloggers/caomeixiong.json';
import { mergeBloggerFeeds } from './mergeBloggers';

export const CITY_PRESETS: CityPreset[] = [
  { name: '全部', lat: 31.8, lng: 115.5, zoom: 5 },
  { name: '上海', lat: 31.238, lng: 121.476, zoom: 12 },
  { name: '重庆', lat: 29.605, lng: 106.621, zoom: 12 },
  { name: '成都', lat: 30.644, lng: 104.076, zoom: 12 },
  { name: '广州', lat: 23.036, lng: 113.307, zoom: 12 },
  { name: '贵阳', lat: 26.576, lng: 106.701, zoom: 12 },
  { name: '佛山', lat: 22.868, lng: 113.224, zoom: 11 },
  { name: '南京', lat: 32.051, lng: 118.793, zoom: 12 },
  { name: '深圳', lat: 22.559, lng: 114.039, zoom: 12 },
  { name: '杭州', lat: 30.241, lng: 120.188, zoom: 12 },
  { name: '潮州', lat: 23.622, lng: 116.718, zoom: 11 },
  { name: '昆明', lat: 25.164, lng: 102.659, zoom: 11 },
  { name: '西安', lat: 34.262, lng: 108.873, zoom: 12 },
  { name: '乌鲁木齐', lat: 43.818, lng: 87.594, zoom: 11 },
  { name: '中山', lat: 22.556, lng: 113.378, zoom: 11 },
  { name: '湛江', lat: 21.040, lng: 110.286, zoom: 10 },
  { name: '无锡', lat: 31.574, lng: 120.292, zoom: 12 },
  { name: '亳州', lat: 33.859, lng: 115.773, zoom: 11 },
  { name: '烟台', lat: 37.497, lng: 121.428, zoom: 11 },
  { name: '北京', lat: 39.926, lng: 116.410, zoom: 12 },
  { name: '徐州', lat: 34.258, lng: 117.188, zoom: 12 },
  { name: '天津', lat: 39.116, lng: 117.188, zoom: 12 },
  { name: '东莞', lat: 22.953, lng: 113.950, zoom: 11 },
  { name: '汕头', lat: 23.391, lng: 116.737, zoom: 12 },
  { name: '青岛', lat: 36.104, lng: 120.371, zoom: 12 },
  { name: '武汉', lat: 30.585, lng: 114.274, zoom: 12 },
  { name: '沈阳', lat: 41.798, lng: 123.424, zoom: 12 },
  { name: '哈尔滨', lat: 45.764, lng: 126.625, zoom: 12 },
  { name: '济南', lat: 36.665, lng: 117.015, zoom: 12 },
  { name: '大连', lat: 38.918, lng: 121.625, zoom: 12 },
  { name: '长春', lat: 43.866, lng: 125.320, zoom: 12 },
];

const CONTRIBUTORS = contributorsMap as Record<string, BloggerContributor>;

const RAW_FEEDS: BloggerFeedFile[] = [
  dageFeed as BloggerFeedFile,
  pangshiFeed as BloggerFeedFile,
  xiaozhenFeed as BloggerFeedFile,
  wulalaFeed as BloggerFeedFile,
  caomeixiongFeed as BloggerFeedFile,
];

export const SEED_DATASET: AppDataset = mergeBloggerFeeds(
  RAW_FEEDS.map((feed) => {
    const contributor = CONTRIBUTORS[feed.blogger.id];
    return contributor
      ? { ...feed, blogger: { ...feed.blogger, contributor } }
      : feed;
  }),
  'multi-5bloggers-20261207-strict'
);

export const SEED_BLOGGERS: Blogger[] = SEED_DATASET.bloggers;

export const SEED_PLACES: Place[] = SEED_DATASET.places;
