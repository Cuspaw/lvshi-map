import type {
  AppDataset,
  Blogger,
  BloggerContributor,
  BloggerFeedFile,
  CityPreset,
  Place,
  SyncMeta,
} from '../types';
import contributorsMap from './contributors.json';
import syncState from './syncState.json';
import dageFeed from './bloggers/dage.json';
import pangshiFeed from './bloggers/pangshi.json';
import wulalaFeed from './bloggers/wulala.json';
import xiaozhenFeed from './bloggers/xiaozhen.json';
import caomeixiongFeed from './bloggers/caomeixiong.json';
import dazhuanchuziFeed from './bloggers/dazhuanchuzi.json';
import niangaoFeed from './bloggers/niangao.json';
import dabiaoge995Feed from './bloggers/dabiaoge995.json';
import baozangFeed from './bloggers/baozang.json';
import sanzhanshiFeed from './bloggers/sanzhanshi.json';
import ajiFeed from './bloggers/aji.json';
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
  { name: '苏州', lat: 31.300, lng: 120.619, zoom: 12 },
  { name: '温州', lat: 28.012, lng: 120.658, zoom: 12 },
  { name: '南宁', lat: 22.817, lng: 108.327, zoom: 12 },
  { name: '威海', lat: 37.508, lng: 122.121, zoom: 12 },
  { name: '澳门', lat: 22.198, lng: 113.546, zoom: 13 },
  { name: '珠海', lat: 22.262, lng: 113.553, zoom: 12 },
  { name: '六盘水', lat: 26.592, lng: 104.835, zoom: 12 },
  { name: '长沙', lat: 28.198, lng: 112.982, zoom: 12 },
  { name: '湖州', lat: 30.872, lng: 120.095, zoom: 12 },
  { name: '福州', lat: 26.080, lng: 119.300, zoom: 12 },
  { name: '荆州', lat: 30.308, lng: 112.248, zoom: 12 },
  { name: '防城港', lat: 21.615, lng: 108.352, zoom: 12 },
  { name: '峨眉山', lat: 29.599, lng: 103.486, zoom: 12 },
  { name: '秦皇岛', lat: 39.932, lng: 119.578, zoom: 12 },
  { name: '锦州', lat: 41.111, lng: 121.139, zoom: 12 },
  { name: '常德', lat: 29.026, lng: 111.693, zoom: 12 },
  { name: '高邮', lat: 32.785, lng: 119.439, zoom: 12 },
  { name: '宁波', lat: 29.874, lng: 121.550, zoom: 12 },
  { name: '芜湖', lat: 31.334, lng: 118.384, zoom: 12 },
  { name: '台北', lat: 25.033, lng: 121.530, zoom: 12 },
  { name: '香港', lat: 22.283, lng: 114.128, zoom: 12 },
  { name: '驻马店', lat: 32.980, lng: 114.022, zoom: 12 },
  { name: '洛阳', lat: 34.682, lng: 112.454, zoom: 12 },
  { name: '茂名', lat: 21.507, lng: 111.013, zoom: 11 },
  { name: '化州', lat: 21.662, lng: 110.642, zoom: 12 },
  { name: '台州', lat: 28.676, lng: 121.428, zoom: 11 },
  { name: '合肥', lat: 31.821, lng: 117.227, zoom: 12 },
  { name: '嘉兴', lat: 30.631, lng: 120.564, zoom: 11 },
  { name: '攀枝花', lat: 26.597, lng: 101.769, zoom: 12 },
  { name: '石家庄', lat: 37.768, lng: 114.525, zoom: 11 },
  { name: '淮南', lat: 32.625, lng: 116.863, zoom: 11 },
  { name: '安顺', lat: 26.251, lng: 105.948, zoom: 12 },
];

const CONTRIBUTORS = contributorsMap as Record<string, BloggerContributor>;

const RAW_FEEDS: BloggerFeedFile[] = [
  dageFeed as BloggerFeedFile,
  pangshiFeed as BloggerFeedFile,
  xiaozhenFeed as BloggerFeedFile,
  wulalaFeed as BloggerFeedFile,
  caomeixiongFeed as BloggerFeedFile,
  dazhuanchuziFeed as BloggerFeedFile,
  niangaoFeed as BloggerFeedFile,
  dabiaoge995Feed as BloggerFeedFile,
  baozangFeed as BloggerFeedFile,
  sanzhanshiFeed as BloggerFeedFile,
  ajiFeed as BloggerFeedFile,
];

export const SEED_DATASET: AppDataset = mergeBloggerFeeds(
  RAW_FEEDS.map((feed) => {
    const contributor = CONTRIBUTORS[feed.blogger.id];
    return contributor
      ? { ...feed, blogger: { ...feed.blogger, contributor } }
      : feed;
  }),
  'multi-11feeds-20261220-v1'
);

export const SYNC_META: SyncMeta = {
  lastSyncAt: syncState.lastSyncAt,
  lastSyncAddedPlaces: syncState.lastSyncAddedPlaces ?? 0,
  lastSyncAddedVideos: syncState.lastSyncAddedVideos ?? 0,
};

export const SEED_BLOGGERS: Blogger[] = SEED_DATASET.bloggers;

export const SEED_PLACES: Place[] = SEED_DATASET.places;
