export type VerificationStatus = 'verified' | 'partial' | 'draft';

export type RouteTag = '中转' | 'BGP' | '直连' | 'IPLC' | 'IEPL' | '三网优化';
export type ProtocolTag = 'SS' | 'SSR' | 'V2Ray' | 'Trojan' | 'sing-box' | 'Hysteria2';
export type PlatformTag = 'Windows' | 'Mac' | 'Android' | 'iOS' | 'Linux';
export type IpTypeTag = '机房IP' | '原生IP' | '家宽IP' | '住宅IP' | '静态IP';

export interface BrandPlan {
  planName: string;
  billingCycle: 'monthly' | 'quarterly' | 'semi-annual' | 'annual' | 'one-time' | 'unconfigured';
  priceCny: number | null;
  trafficGb: number | null;
  deviceLimit: string;
  speedLimit: string;
  notes: string;
}

export interface SourceRecord {
  sourceType: 'official' | 'independent-test' | 'historical-log' | 'user-submitted' | 'pending';
  label: string;
  url?: string;
  recordedAt: string;
  note: string;
}

export interface BrandPerformance {
  peakStability: string;
  latencySummary: string;
  packetLossSummary: string;
  lastTestedAt: string | null;
  testEnvironmentNote: string;
}

export interface BrandRecord {
  brandId: string;
  brandName: string;
  slug: string;
  aliases: string[];
  description: string;
  brandPosition: string;
  commercialPriority: number;
  featuredOnHome?: boolean;
  plans: BrandPlan[];
  monthlyPrice: number | null;
  annualPrice: number | null;
  traffic: string;
  trafficCycle: string;
  routes: RouteTag[];
  protocols: ProtocolTag[];
  nodeRegions: string[];
  platforms: PlatformTag[];
  ipTypes: IpTypeTag[];
  streamingSupport: string[];
  aiCompatibility: string[];
  performance: BrandPerformance;
  affiliateUrl: string | null;
  officialWebsite: string | null;
  couponCode?: string | null;
  recommendedPlan?: string | null;
  reviewSlug?: string | null;
  rankingReason?: string;
  sourceRecords: SourceRecord[];
  verificationStatus: VerificationStatus;
  lastUpdated: string;
  historicalNotes?: { date: string; summary: string }[];
}
