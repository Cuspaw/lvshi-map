import type { MapTileProvider, Place } from '../types';

const PI = Math.PI;
const A = 6378245.0;
const EE = 0.00669342162296594323;

/**
 * Rough bounding box check for mainland China / nearby regions where GCJ-02 applies.
 * Outside China (e.g., Tokyo, Bangkok, Paris), WGS-84 is used directly.
 */
export function isOutOfChina(lat: number, lng: number): boolean {
  if (lng < 72.004 || lng > 137.8347) return true;
  if (lat < 0.8293 || lat > 55.8271) return true;
  return false;
}

function transformLat(x: number, y: number): number {
  let ret =
    -100.0 +
    2.0 * x +
    3.0 * y +
    0.2 * y * y +
    0.1 * x * y +
    0.2 * Math.sqrt(Math.abs(x));
  ret +=
    ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) /
    3.0;
  ret +=
    ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
  ret +=
    ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) *
      2.0) /
    3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret =
    300.0 +
    x +
    2.0 * y +
    0.1 * x * x +
    0.1 * x * y +
    0.1 * Math.sqrt(Math.abs(x));
  ret +=
    ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) /
    3.0;
  ret +=
    ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
  ret +=
    ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) *
      2.0) /
    3.0;
  return ret;
}

export function wgs84ToGcj02(lat: number, lng: number): [number, number] {
  if (isOutOfChina(lat, lng)) {
    return [lat, lng];
  }
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLng = transformLng(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI);
  dLng = (dLng * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI);
  return [lat + dLat, lng + dLng];
}

export function gcj02ToWgs84(lat: number, lng: number): [number, number] {
  if (isOutOfChina(lat, lng)) {
    return [lat, lng];
  }
  const [gLat, gLng] = wgs84ToGcj02(lat, lng);
  return [lat * 2 - gLat, lng * 2 - gLng];
}

/**
 * Convert stored WGS-84 coordinates into the active tile provider's coordinate space.
 */
export function toMapCoords(
  lat: number,
  lng: number,
  provider: MapTileProvider
): [number, number] {
  if (provider === 'amap_dark' || provider === 'amap_light') {
    return wgs84ToGcj02(lat, lng);
  }
  return [lat, lng];
}

/**
 * Convert clicked coordinates from the active tile provider back into WGS-84 for storage.
 */
export function fromMapCoords(
  lat: number,
  lng: number,
  provider: MapTileProvider
): [number, number] {
  if (provider === 'amap_dark' || provider === 'amap_light') {
    return gcj02ToWgs84(lat, lng);
  }
  return [lat, lng];
}

export function getAmapNavUrl(place: Pick<Place, 'lat' | 'lng' | 'name'>): string {
  const [gLat, gLng] = wgs84ToGcj02(place.lat, place.lng);
  return `https://uri.amap.com/marker?position=${gLng.toFixed(6)},${gLat.toFixed(6)}&name=${encodeURIComponent(place.name)}`;
}

export function getGoogleMapsNavUrl(
  place: Pick<Place, 'lat' | 'lng' | 'name'>
): string {
  return `https://www.google.com/maps/search/?api=1&query=${place.lat.toFixed(6)},${place.lng.toFixed(6)}`;
}
