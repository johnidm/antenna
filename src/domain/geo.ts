import type { CountrySummary } from '@/domain/station'

export type GlobeRegionId = 'all' | 'americas' | 'europe' | 'africa' | 'asia' | 'oceania'
type GeoContinent = Exclude<GlobeRegionId, 'all'> | 'antarctica'

export type GlobeRegionDefinition = {
  id: GlobeRegionId
  label: string
  /** Initial center [longitude, latitude] in degrees when focusing this region. */
  center: readonly [number, number]
  /** Relative zoom multiplier applied when jumping to this region. */
  zoom: number
}

export const GLOBE_REGIONS: readonly GlobeRegionDefinition[] = [
  { id: 'all', label: 'World', center: [-15, 18], zoom: 1 },
  { id: 'americas', label: 'Americas', center: [-78, 12], zoom: 1.2 },
  { id: 'europe', label: 'Europe', center: [14, 50], zoom: 2.1 },
  { id: 'africa', label: 'Africa', center: [20, 4], zoom: 1.35 },
  { id: 'asia', label: 'Asia', center: [95, 30], zoom: 1.35 },
  { id: 'oceania', label: 'Oceania', center: [142, -22], zoom: 1.55 },
] as const

export type CountryGeoMeta = {
  /** ISO 3166-1 numeric 3-digit string matching world-atlas/countries-110m.json, or null for small territories. */
  numericId: string | null
  /** Curated mainland/capital longitude in degrees (-180..180). */
  lon: number
  /** Curated mainland/capital latitude in degrees (-90..90). */
  lat: number
  region: GeoContinent
}

/**
 * Curated geographic metadata keyed by ISO 3166-1 alpha-2 code.
 * Covers all 206 active country/territory codes in Antenna's catalog plus
 * standard ISO nations so future catalog additions resolve seamlessly.
 */
export const COUNTRY_GEO_META: Readonly<Record<string, CountryGeoMeta>> = {
  AD: { numericId: null, lon: 1.52, lat: 42.51, region: 'europe' },
  AE: { numericId: '784', lon: 54.37, lat: 24.45, region: 'asia' },
  AF: { numericId: '004', lon: 66.0, lat: 33.93, region: 'asia' },
  AG: { numericId: null, lon: -61.8, lat: 17.06, region: 'americas' },
  AI: { numericId: null, lon: -63.06, lat: 18.22, region: 'americas' },
  AL: { numericId: '008', lon: 20.17, lat: 41.15, region: 'europe' },
  AM: { numericId: '051', lon: 44.51, lat: 40.18, region: 'asia' },
  AO: { numericId: '024', lon: 17.87, lat: -11.2, region: 'africa' },
  AQ: { numericId: '010', lon: 0.0, lat: -78.0, region: 'antarctica' },
  AR: { numericId: '032', lon: -63.62, lat: -38.42, region: 'americas' },
  AS: { numericId: null, lon: -170.7, lat: -14.27, region: 'oceania' },
  AT: { numericId: '040', lon: 14.55, lat: 47.52, region: 'europe' },
  AU: { numericId: '036', lon: 133.78, lat: -25.27, region: 'oceania' },
  AW: { numericId: null, lon: -69.97, lat: 12.52, region: 'americas' },
  AX: { numericId: null, lon: 19.92, lat: 60.18, region: 'europe' },
  AZ: { numericId: '031', lon: 47.58, lat: 40.14, region: 'asia' },
  BA: { numericId: '070', lon: 17.68, lat: 43.92, region: 'europe' },
  BB: { numericId: null, lon: -59.54, lat: 13.19, region: 'americas' },
  BD: { numericId: '050', lon: 90.36, lat: 23.68, region: 'asia' },
  BE: { numericId: '056', lon: 4.47, lat: 50.5, region: 'europe' },
  BF: { numericId: '854', lon: -1.56, lat: 12.24, region: 'africa' },
  BG: { numericId: '100', lon: 25.49, lat: 42.73, region: 'europe' },
  BH: { numericId: null, lon: 50.55, lat: 26.07, region: 'asia' },
  BI: { numericId: '108', lon: 29.92, lat: -3.37, region: 'africa' },
  BJ: { numericId: '204', lon: 2.32, lat: 9.31, region: 'africa' },
  BM: { numericId: null, lon: -64.75, lat: 32.31, region: 'americas' },
  BN: { numericId: '096', lon: 114.73, lat: 4.54, region: 'asia' },
  BO: { numericId: '068', lon: -63.59, lat: -16.29, region: 'americas' },
  BQ: { numericId: null, lon: -68.26, lat: 12.18, region: 'americas' },
  BR: { numericId: '076', lon: -51.93, lat: -14.24, region: 'americas' },
  BS: { numericId: '044', lon: -77.4, lat: 25.03, region: 'americas' },
  BT: { numericId: '064', lon: 90.43, lat: 27.51, region: 'asia' },
  BW: { numericId: '072', lon: 24.68, lat: -22.33, region: 'africa' },
  BY: { numericId: '112', lon: 27.95, lat: 53.71, region: 'europe' },
  BZ: { numericId: '084', lon: -88.5, lat: 17.19, region: 'americas' },
  CA: { numericId: '124', lon: -96.8, lat: 56.13, region: 'americas' },
  CC: { numericId: null, lon: 96.83, lat: -12.17, region: 'oceania' },
  CD: { numericId: '180', lon: 21.76, lat: -4.04, region: 'africa' },
  CF: { numericId: '140', lon: 20.94, lat: 6.61, region: 'africa' },
  CG: { numericId: '178', lon: 15.83, lat: -0.23, region: 'africa' },
  CH: { numericId: '756', lon: 8.23, lat: 46.82, region: 'europe' },
  CI: { numericId: '384', lon: -5.55, lat: 7.54, region: 'africa' },
  CL: { numericId: '152', lon: -71.54, lat: -35.68, region: 'americas' },
  CM: { numericId: '120', lon: 12.35, lat: 7.37, region: 'africa' },
  CN: { numericId: '156', lon: 104.2, lat: 35.86, region: 'asia' },
  CO: { numericId: '170', lon: -74.3, lat: 4.57, region: 'americas' },
  CR: { numericId: '188', lon: -83.75, lat: 9.75, region: 'americas' },
  CU: { numericId: '192', lon: -77.78, lat: 21.52, region: 'americas' },
  CV: { numericId: null, lon: -23.62, lat: 15.12, region: 'africa' },
  CW: { numericId: null, lon: -68.99, lat: 12.17, region: 'americas' },
  CX: { numericId: null, lon: 105.69, lat: -10.45, region: 'oceania' },
  CY: { numericId: '196', lon: 33.43, lat: 35.13, region: 'europe' },
  CZ: { numericId: '203', lon: 15.47, lat: 49.82, region: 'europe' },
  DE: { numericId: '276', lon: 10.45, lat: 51.17, region: 'europe' },
  DJ: { numericId: '262', lon: 42.59, lat: 11.83, region: 'africa' },
  DK: { numericId: '208', lon: 9.5, lat: 56.26, region: 'europe' },
  DM: { numericId: null, lon: -61.37, lat: 15.41, region: 'americas' },
  DO: { numericId: '214', lon: -70.16, lat: 18.74, region: 'americas' },
  DZ: { numericId: '012', lon: 1.66, lat: 28.03, region: 'africa' },
  EC: { numericId: '218', lon: -78.18, lat: -1.83, region: 'americas' },
  EE: { numericId: '233', lon: 25.01, lat: 58.6, region: 'europe' },
  EG: { numericId: '818', lon: 30.8, lat: 26.82, region: 'africa' },
  EH: { numericId: '732', lon: -12.89, lat: 24.22, region: 'africa' },
  ER: { numericId: '232', lon: 39.78, lat: 15.18, region: 'africa' },
  ES: { numericId: '724', lon: -3.75, lat: 40.46, region: 'europe' },
  ET: { numericId: '231', lon: 40.49, lat: 9.15, region: 'africa' },
  FI: { numericId: '246', lon: 25.75, lat: 61.92, region: 'europe' },
  FJ: { numericId: '242', lon: 178.07, lat: -17.71, region: 'oceania' },
  FK: { numericId: '238', lon: -59.52, lat: -51.8, region: 'americas' },
  FO: { numericId: null, lon: -6.91, lat: 61.89, region: 'europe' },
  FR: { numericId: '250', lon: 2.21, lat: 46.23, region: 'europe' },
  GA: { numericId: '266', lon: 11.61, lat: -0.8, region: 'africa' },
  GB: { numericId: '826', lon: -2.43, lat: 54.5, region: 'europe' },
  GD: { numericId: null, lon: -61.68, lat: 12.12, region: 'americas' },
  GE: { numericId: '268', lon: 43.36, lat: 42.32, region: 'asia' },
  GF: { numericId: null, lon: -53.13, lat: 3.93, region: 'americas' },
  GG: { numericId: null, lon: -2.58, lat: 49.46, region: 'europe' },
  GH: { numericId: '288', lon: -1.02, lat: 7.95, region: 'africa' },
  GI: { numericId: null, lon: -5.35, lat: 36.14, region: 'europe' },
  GL: { numericId: '304', lon: -42.6, lat: 71.71, region: 'americas' },
  GM: { numericId: '270', lon: -15.31, lat: 13.44, region: 'africa' },
  GN: { numericId: '324', lon: -9.7, lat: 9.95, region: 'africa' },
  GP: { numericId: null, lon: -61.55, lat: 16.27, region: 'americas' },
  GQ: { numericId: '226', lon: 10.27, lat: 1.65, region: 'africa' },
  GR: { numericId: '300', lon: 21.82, lat: 39.07, region: 'europe' },
  GT: { numericId: '320', lon: -90.23, lat: 15.78, region: 'americas' },
  GU: { numericId: null, lon: 144.79, lat: 13.44, region: 'oceania' },
  GW: { numericId: '624', lon: -15.18, lat: 11.8, region: 'africa' },
  GY: { numericId: '328', lon: -58.93, lat: 4.86, region: 'americas' },
  HK: { numericId: null, lon: 114.17, lat: 22.32, region: 'asia' },
  HN: { numericId: '340', lon: -86.24, lat: 15.2, region: 'americas' },
  HR: { numericId: '191', lon: 15.98, lat: 45.1, region: 'europe' },
  HT: { numericId: '332', lon: -72.29, lat: 18.97, region: 'americas' },
  HU: { numericId: '348', lon: 19.5, lat: 47.16, region: 'europe' },
  ID: { numericId: '360', lon: 113.92, lat: -0.79, region: 'asia' },
  IE: { numericId: '372', lon: -8.24, lat: 53.41, region: 'europe' },
  IL: { numericId: '376', lon: 34.85, lat: 31.05, region: 'asia' },
  IM: { numericId: null, lon: -4.55, lat: 54.24, region: 'europe' },
  IN: { numericId: '356', lon: 78.96, lat: 20.59, region: 'asia' },
  IO: { numericId: null, lon: 71.88, lat: -6.34, region: 'asia' },
  IQ: { numericId: '368', lon: 43.68, lat: 33.22, region: 'asia' },
  IR: { numericId: '364', lon: 53.69, lat: 32.43, region: 'asia' },
  IS: { numericId: '352', lon: -19.02, lat: 64.96, region: 'europe' },
  IT: { numericId: '380', lon: 12.57, lat: 41.87, region: 'europe' },
  JM: { numericId: '388', lon: -77.3, lat: 18.11, region: 'americas' },
  JO: { numericId: '400', lon: 36.24, lat: 30.59, region: 'asia' },
  JP: { numericId: '392', lon: 138.25, lat: 36.2, region: 'asia' },
  KE: { numericId: '404', lon: 37.91, lat: -0.02, region: 'africa' },
  KG: { numericId: '417', lon: 74.77, lat: 41.2, region: 'asia' },
  KH: { numericId: '116', lon: 104.99, lat: 12.57, region: 'asia' },
  KN: { numericId: null, lon: -62.78, lat: 17.36, region: 'americas' },
  KP: { numericId: '408', lon: 127.51, lat: 40.34, region: 'asia' },
  KR: { numericId: '410', lon: 127.77, lat: 35.91, region: 'asia' },
  KW: { numericId: '414', lon: 47.48, lat: 29.31, region: 'asia' },
  KY: { numericId: null, lon: -81.25, lat: 19.31, region: 'americas' },
  KZ: { numericId: '398', lon: 66.92, lat: 48.02, region: 'asia' },
  LA: { numericId: '418', lon: 102.5, lat: 19.86, region: 'asia' },
  LB: { numericId: '422', lon: 35.86, lat: 33.85, region: 'asia' },
  LC: { numericId: null, lon: -60.98, lat: 13.91, region: 'americas' },
  LI: { numericId: null, lon: 9.56, lat: 47.17, region: 'europe' },
  LK: { numericId: '144', lon: 80.77, lat: 7.87, region: 'asia' },
  LR: { numericId: '430', lon: -9.43, lat: 6.43, region: 'africa' },
  LS: { numericId: '426', lon: 28.23, lat: -29.61, region: 'africa' },
  LT: { numericId: '440', lon: 23.88, lat: 55.17, region: 'europe' },
  LU: { numericId: '442', lon: 6.13, lat: 49.82, region: 'europe' },
  LV: { numericId: '428', lon: 24.6, lat: 56.88, region: 'europe' },
  LY: { numericId: '434', lon: 17.23, lat: 26.34, region: 'africa' },
  MA: { numericId: '504', lon: -7.09, lat: 31.79, region: 'africa' },
  MC: { numericId: null, lon: 7.42, lat: 43.73, region: 'europe' },
  MD: { numericId: '498', lon: 28.37, lat: 47.41, region: 'europe' },
  ME: { numericId: '499', lon: 19.37, lat: 42.71, region: 'europe' },
  MG: { numericId: '450', lon: 46.87, lat: -18.77, region: 'africa' },
  MK: { numericId: '807', lon: 21.75, lat: 41.61, region: 'europe' },
  ML: { numericId: '466', lon: -4.0, lat: 17.57, region: 'africa' },
  MM: { numericId: '104', lon: 95.96, lat: 21.92, region: 'asia' },
  MN: { numericId: '496', lon: 103.85, lat: 46.86, region: 'asia' },
  MO: { numericId: null, lon: 113.54, lat: 22.2, region: 'asia' },
  MQ: { numericId: null, lon: -61.02, lat: 14.64, region: 'americas' },
  MR: { numericId: '478', lon: -10.94, lat: 21.01, region: 'africa' },
  MS: { numericId: null, lon: -62.19, lat: 16.74, region: 'americas' },
  MT: { numericId: null, lon: 14.38, lat: 35.94, region: 'europe' },
  MU: { numericId: null, lon: 57.55, lat: -20.35, region: 'africa' },
  MV: { numericId: null, lon: 73.22, lat: 3.2, region: 'asia' },
  MW: { numericId: '454', lon: 34.3, lat: -13.25, region: 'africa' },
  MX: { numericId: '484', lon: -102.55, lat: 23.63, region: 'americas' },
  MY: { numericId: '458', lon: 101.98, lat: 4.21, region: 'asia' },
  MZ: { numericId: '508', lon: 35.53, lat: -18.67, region: 'africa' },
  NA: { numericId: '516', lon: 18.49, lat: -22.96, region: 'africa' },
  NC: { numericId: '540', lon: 165.62, lat: -20.9, region: 'oceania' },
  NE: { numericId: '562', lon: 8.08, lat: 17.61, region: 'africa' },
  NG: { numericId: '566', lon: 8.68, lat: 9.08, region: 'africa' },
  NI: { numericId: '558', lon: -85.21, lat: 12.87, region: 'americas' },
  NL: { numericId: '528', lon: 5.29, lat: 52.13, region: 'europe' },
  NO: { numericId: '578', lon: 8.47, lat: 60.47, region: 'europe' },
  NP: { numericId: '524', lon: 84.12, lat: 28.39, region: 'asia' },
  NU: { numericId: null, lon: -169.87, lat: -19.05, region: 'oceania' },
  NZ: { numericId: '554', lon: 174.89, lat: -40.9, region: 'oceania' },
  OM: { numericId: '512', lon: 55.98, lat: 21.47, region: 'asia' },
  PA: { numericId: '591', lon: -80.78, lat: 8.54, region: 'americas' },
  PE: { numericId: '604', lon: -75.02, lat: -9.19, region: 'americas' },
  PF: { numericId: null, lon: -149.41, lat: -17.68, region: 'oceania' },
  PG: { numericId: '598', lon: 143.96, lat: -6.31, region: 'oceania' },
  PH: { numericId: '608', lon: 121.77, lat: 12.88, region: 'asia' },
  PK: { numericId: '586', lon: 69.35, lat: 30.38, region: 'asia' },
  PL: { numericId: '616', lon: 19.15, lat: 51.92, region: 'europe' },
  PM: { numericId: null, lon: -56.27, lat: 46.89, region: 'americas' },
  PR: { numericId: '630', lon: -66.59, lat: 18.22, region: 'americas' },
  PS: { numericId: '275', lon: 35.23, lat: 31.95, region: 'asia' },
  PT: { numericId: '620', lon: -8.22, lat: 39.4, region: 'europe' },
  PY: { numericId: '600', lon: -58.44, lat: -23.44, region: 'americas' },
  QA: { numericId: '634', lon: 51.18, lat: 25.35, region: 'asia' },
  RE: { numericId: null, lon: 55.54, lat: -21.12, region: 'africa' },
  RO: { numericId: '642', lon: 24.97, lat: 45.94, region: 'europe' },
  RS: { numericId: '688', lon: 21.01, lat: 44.02, region: 'europe' },
  RU: { numericId: '643', lon: 65.0, lat: 60.0, region: 'europe' },
  RW: { numericId: '646', lon: 29.87, lat: -1.94, region: 'africa' },
  SA: { numericId: '682', lon: 45.08, lat: 23.89, region: 'asia' },
  SB: { numericId: '090', lon: 160.16, lat: -9.65, region: 'oceania' },
  SD: { numericId: '729', lon: 30.22, lat: 12.86, region: 'africa' },
  SE: { numericId: '752', lon: 18.64, lat: 60.13, region: 'europe' },
  SG: { numericId: null, lon: 103.82, lat: 1.35, region: 'asia' },
  SH: { numericId: null, lon: -5.71, lat: -15.96, region: 'africa' },
  SI: { numericId: '705', lon: 14.99, lat: 46.15, region: 'europe' },
  SK: { numericId: '703', lon: 19.7, lat: 48.67, region: 'europe' },
  SL: { numericId: '694', lon: -11.78, lat: 8.46, region: 'africa' },
  SM: { numericId: null, lon: 12.46, lat: 43.94, region: 'europe' },
  SN: { numericId: '686', lon: -14.45, lat: 14.5, region: 'africa' },
  SO: { numericId: '706', lon: 46.2, lat: 5.15, region: 'africa' },
  SR: { numericId: '740', lon: -56.03, lat: 3.92, region: 'americas' },
  SS: { numericId: '728', lon: 31.31, lat: 6.88, region: 'africa' },
  SV: { numericId: '222', lon: -88.9, lat: 13.79, region: 'americas' },
  SY: { numericId: '760', lon: 38.99, lat: 34.8, region: 'asia' },
  SZ: { numericId: '748', lon: 31.47, lat: -26.52, region: 'africa' },
  TD: { numericId: '148', lon: 18.73, lat: 15.45, region: 'africa' },
  TF: { numericId: '260', lon: 69.35, lat: -49.28, region: 'antarctica' },
  TG: { numericId: '768', lon: 0.82, lat: 8.62, region: 'africa' },
  TH: { numericId: '764', lon: 100.99, lat: 15.87, region: 'asia' },
  TJ: { numericId: '762', lon: 71.28, lat: 38.86, region: 'asia' },
  TL: { numericId: '626', lon: 125.73, lat: -8.87, region: 'asia' },
  TM: { numericId: '795', lon: 59.56, lat: 38.97, region: 'asia' },
  TN: { numericId: '788', lon: 9.54, lat: 33.89, region: 'africa' },
  TR: { numericId: '792', lon: 35.24, lat: 38.96, region: 'asia' },
  TT: { numericId: '780', lon: -61.22, lat: 10.69, region: 'americas' },
  TW: { numericId: '158', lon: 120.96, lat: 23.7, region: 'asia' },
  TZ: { numericId: '834', lon: 34.89, lat: -6.37, region: 'africa' },
  UA: { numericId: '804', lon: 31.17, lat: 48.38, region: 'europe' },
  UG: { numericId: '800', lon: 32.29, lat: 1.37, region: 'africa' },
  UM: { numericId: null, lon: -169.53, lat: 19.28, region: 'oceania' },
  US: { numericId: '840', lon: -98.58, lat: 39.83, region: 'americas' },
  UY: { numericId: '858', lon: -55.77, lat: -32.52, region: 'americas' },
  UZ: { numericId: '860', lon: 64.59, lat: 41.38, region: 'asia' },
  VA: { numericId: null, lon: 12.45, lat: 41.9, region: 'europe' },
  VC: { numericId: null, lon: -61.2, lat: 13.25, region: 'americas' },
  VE: { numericId: '862', lon: -66.59, lat: 6.42, region: 'americas' },
  VG: { numericId: null, lon: -64.64, lat: 18.42, region: 'americas' },
  VI: { numericId: null, lon: -64.89, lat: 18.34, region: 'americas' },
  VN: { numericId: '704', lon: 108.28, lat: 14.06, region: 'asia' },
  VU: { numericId: '548', lon: 166.96, lat: -15.38, region: 'oceania' },
  WF: { numericId: null, lon: -176.2, lat: -13.77, region: 'oceania' },
  XK: { numericId: null, lon: 20.9, lat: 42.6, region: 'europe' },
  YE: { numericId: '887', lon: 48.52, lat: 15.55, region: 'asia' },
  YT: { numericId: null, lon: 45.17, lat: -12.83, region: 'africa' },
  ZA: { numericId: '710', lon: 22.94, lat: -30.56, region: 'africa' },
  ZM: { numericId: '894', lon: 27.85, lat: -13.13, region: 'africa' },
  ZW: { numericId: '716', lon: 29.15, lat: -19.02, region: 'africa' },
}

const NUMERIC_TO_ALPHA2 = new Map<string, string>(
  Object.entries(COUNTRY_GEO_META)
    .filter((entry): entry is [string, CountryGeoMeta & { numericId: string }] =>
      Boolean(entry[1].numericId),
    )
    .map(([code, meta]) => [meta.numericId, code]),
)

/** Disputed or special polygons in world-atlas 110m that carry a name instead of an ISO numeric id. */
const FEATURE_NAME_TO_ALPHA2: Readonly<Record<string, string>> = {
  Kosovo: 'XK',
}

export function resolveAlpha2FromTopologyFeature(
  numericId: string | number | undefined,
  featureName: string | undefined,
): string | null {
  if (numericId !== undefined && numericId !== null) {
    const normalized = String(numericId).padStart(3, '0')
    const mapped = NUMERIC_TO_ALPHA2.get(normalized)
    if (mapped) return mapped
  }
  if (featureName && featureName in FEATURE_NAME_TO_ALPHA2) {
    return FEATURE_NAME_TO_ALPHA2[featureName]
  }
  return null
}

const MOJIBAKE_PATTERN = /[ÃÂ][\u0080-\u00BF]/

function hasMojibake(value: string): boolean {
  return MOJIBAKE_PATTERN.test(value)
}

export type GlobeCountry = {
  /** ISO 3166-1 alpha-2 code (uppercase). */
  code: string
  /** Clean display name shown in UI (e.g. 'Türkiye'). */
  name: string
  /** Primary database `country` string used when deep-linking to `/` explorer. */
  primaryDbCountry: string
  /** True when multiple DB `country` strings share this ISO code (e.g. TR). */
  useCountryCodeQuery: boolean
  stationCount: number
  numericId: string | null
  lon: number
  lat: number
  region: GeoContinent
}

export type GlobeCatalogIndex = {
  countries: GlobeCountry[]
  byCode: ReadonlyMap<string, GlobeCountry>
  byNameLower: ReadonlyMap<string, GlobeCountry>
  maxStationCount: number
  totalStations: number
}

/**
 * Enriches `CountrySummary[]` with coordinates/regions and merges duplicate ISO-2
 * rows (such as encoding variants of Türkiye under `TR`) into one canonical entry.
 */
export function buildGlobeCatalog(summaries: readonly CountrySummary[]): GlobeCatalogIndex {
  const grouped = new Map<
    string,
    {
      code: string
      names: { name: string; count: number }[]
      stationCount: number
      meta: CountryGeoMeta
    }
  >()

  for (const summary of summaries) {
    const code = summary.code?.trim().toUpperCase()
    if (!code) continue
    const meta = COUNTRY_GEO_META[code]
    if (!meta) continue

    const existing = grouped.get(code)
    if (existing) {
      existing.stationCount += summary.stationCount
      existing.names.push({ name: summary.name, count: summary.stationCount })
    } else {
      grouped.set(code, {
        code,
        names: [{ name: summary.name, count: summary.stationCount }],
        stationCount: summary.stationCount,
        meta,
      })
    }
  }

  const countries: GlobeCountry[] = []
  const byCode = new Map<string, GlobeCountry>()
  const byNameLower = new Map<string, GlobeCountry>()
  let maxStationCount = 0
  let totalStations = 0

  for (const entry of grouped.values()) {
    const sortedNames = [...entry.names].sort((a, b) => {
      const aCorrupt = hasMojibake(a.name)
      const bCorrupt = hasMojibake(b.name)
      if (aCorrupt !== bCorrupt) return aCorrupt ? 1 : -1
      return b.count - a.count
    })

    const primaryName = sortedNames[0].name
    const country: GlobeCountry = {
      code: entry.code,
      name: primaryName,
      primaryDbCountry: primaryName,
      useCountryCodeQuery: entry.names.length > 1,
      stationCount: entry.stationCount,
      numericId: entry.meta.numericId,
      lon: entry.meta.lon,
      lat: entry.meta.lat,
      region: entry.meta.region,
    }

    countries.push(country)
    byCode.set(country.code, country)
    for (const raw of entry.names) {
      byNameLower.set(raw.name.toLowerCase(), country)
    }

    if (country.stationCount > maxStationCount) {
      maxStationCount = country.stationCount
    }
    totalStations += country.stationCount
  }

  countries.sort((a, b) => {
    if (b.stationCount !== a.stationCount) return b.stationCount - a.stationCount
    return a.name.localeCompare(b.name)
  })

  return {
    countries,
    byCode,
    byNameLower,
    maxStationCount,
    totalStations,
  }
}

export function filterGlobeCountriesByRegion(
  countries: readonly GlobeCountry[],
  region: GlobeRegionId,
): GlobeCountry[] {
  if (region === 'all') return [...countries]
  return countries.filter((country) => country.region === region)
}

export function getGlobeRegion(region: GlobeRegionId): GlobeRegionDefinition {
  return GLOBE_REGIONS.find((item) => item.id === region) ?? GLOBE_REGIONS[0]
}

export function isGlobeRegionId(value: unknown): value is Exclude<GlobeRegionId, 'all'> {
  return (
    value === 'americas' ||
    value === 'europe' ||
    value === 'africa' ||
    value === 'asia' ||
    value === 'oceania'
  )
}

export function formatCoordinates(lon: number, lat: number): string {
  const clampedLat = Math.max(-90, Math.min(90, lat))
  const wrappedLon = ((((lon + 180) % 360) + 360) % 360) - 180
  const latDir = clampedLat >= 0 ? 'N' : 'S'
  const lonDir = wrappedLon >= 0 ? 'E' : 'W'
  return `${Math.abs(clampedLat).toFixed(1)}°${latDir} · ${Math.abs(wrappedLon).toFixed(1)}°${lonDir}`
}

const EARTH_RADIUS_KM = 6371
const DEG_TO_RAD = Math.PI / 180

/**
 * Computes the great-circle distance in kilometers between two ISO-2 country centroids.
 * Returns null if either code is unknown or both codes represent the same country.
 */
export function calculateCountryDistanceKm(
  fromCode: string | null | undefined,
  toCode: string | null | undefined,
): number | null {
  if (!fromCode || !toCode) return null
  const from = COUNTRY_GEO_META[fromCode.trim().toUpperCase()]
  const to = COUNTRY_GEO_META[toCode.trim().toUpperCase()]
  if (!from || !to) return null
  if (fromCode.trim().toUpperCase() === toCode.trim().toUpperCase()) return null

  const dLat = (to.lat - from.lat) * DEG_TO_RAD
  const dLon = (to.lon - from.lon) * DEG_TO_RAD
  const lat1 = from.lat * DEG_TO_RAD
  const lat2 = to.lat * DEG_TO_RAD

  const sinLat = Math.sin(dLat / 2)
  const sinLon = Math.sin(dLon / 2)
  const a = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)))
  return Math.round(EARTH_RADIUS_KM * c)
}

export function formatDistanceKm(km: number): string {
  return `${Math.round(km).toLocaleString('en-US')} km`
}
