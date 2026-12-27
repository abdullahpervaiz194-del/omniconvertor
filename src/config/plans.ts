import { ConverterCategory } from '../types';
import { UserProfile } from '../types/firestore';

export type PlanTier = 'free' | 'pro_monthly' | 'pro_lifetime';

const MB = 1024 * 1024;

export interface PlanEntitlements {
  tier: PlanTier;
  id: PlanTier;
  name: string;
  shortLabel: string;
  price: number;
  period: string;
  badge?: string;
  featured?: boolean;
  /** null means unlimited conversions */
  maxConversions: number | null;
  /** null means does not expire */
  durationDays: number | null;
  maxImageBytes: number;
  maxDocBytes: number;
  maxMediaBytes: number;
  maxSvgResolution: 1024 | 2048 | 4096;
  maxGifWidth: 480 | 640;
  maxGifFps: 15 | 20 | 24;
  allow1080pVideo: boolean;
  /** null means unlimited images per PDF */
  maxBatchImages: number | null;
  cloudHistorySync: boolean;
  commercialLicense: boolean;
  features: string[];
}

export const PLAN_ENTITLEMENTS: Record<PlanTier, PlanEntitlements> = {
  free: {
    tier: 'free',
    id: 'free',
    name: 'Free Tier',
    shortLabel: 'FREE TIER',
    price: 0,
    period: 'forever',
    maxConversions: 10,
    durationDays: null,
    maxImageBytes: 15 * MB,
    maxDocBytes: 25 * MB,
    maxMediaBytes: 50 * MB,
    maxSvgResolution: 1024,
    maxGifWidth: 480,
    maxGifFps: 15,
    allow1080pVideo: false,
    maxBatchImages: 5,
    cloudHistorySync: false,
    commercialLicense: false,
    features: [
      'Up to 10 file conversions per account',
      'Access to all 15 client-side converters',
      'Standard file size limits (15 MB img / 25 MB doc / 50 MB media)',
      'SVG rasterization up to 1024px & GIF up to 480px / 15 FPS',
      'MOV to MP4 up to 720p HD & up to 5 images per PDF',
      '100% browser-local privacy with zero uploads'
    ]
  },
  pro_monthly: {
    tier: 'pro_monthly',
    id: 'pro_monthly',
    name: 'Pro Monthly',
    shortLabel: 'PRO MONTHLY',
    price: 9,
    period: '/month',
    badge: '30-DAY ACCESS',
    featured: false,
    maxConversions: 50,
    durationDays: 30,
    maxImageBytes: 50 * MB,
    maxDocBytes: 75 * MB,
    maxMediaBytes: 150 * MB,
    maxSvgResolution: 2048,
    maxGifWidth: 640,
    maxGifFps: 20,
    allow1080pVideo: true,
    maxBatchImages: 25,
    cloudHistorySync: true,
    commercialLicense: false,
    features: [
      '50 file conversions per 30-day billing cycle',
      '3× larger file limits (50 MB img / 75 MB doc / 150 MB media)',
      'Cloud Firestore conversion history sync across devices',
      '2K (2048px) SVG rasterization & 640px / 20 FPS animated GIFs',
      '1080p Full HD MOV to MP4 & up to 25 images per PDF',
      'Automatic 30-day cycle expiry with easy renewal'
    ]
  },
  pro_lifetime: {
    tier: 'pro_lifetime',
    id: 'pro_lifetime',
    name: 'Pro Lifetime Access',
    shortLabel: 'PRO LIFETIME',
    price: 49,
    period: 'one-time',
    badge: 'BEST VALUE • UNLIMITED',
    featured: true,
    maxConversions: null,
    durationDays: null,
    maxImageBytes: 150 * MB,
    maxDocBytes: 200 * MB,
    maxMediaBytes: 500 * MB,
    maxSvgResolution: 4096,
    maxGifWidth: 640,
    maxGifFps: 24,
    allow1080pVideo: true,
    maxBatchImages: null,
    cloudHistorySync: true,
    commercialLicense: true,
    features: [
      'Unlimited file conversions forever — zero monthly renewals',
      'Maximum file sizes (150 MB img / 200 MB doc / 500 MB media)',
      'Full 4K (4096px) SVG export & 24 FPS / 640px high-motion GIFs',
      '1080p Full HD video transcoding & unlimited images per PDF',
      'Unlimited Cloud Firestore history sync across all devices',
      'Commercial usage license & all future OmniConvertor tools'
    ]
  }
};

export const DISPLAY_PLANS: PlanEntitlements[] = [
  PLAN_ENTITLEMENTS.free,
  PLAN_ENTITLEMENTS.pro_monthly,
  PLAN_ENTITLEMENTS.pro_lifetime
];

export const PAID_PLANS: PlanEntitlements[] = [
  PLAN_ENTITLEMENTS.pro_monthly,
  PLAN_ENTITLEMENTS.pro_lifetime
];

export function inferTierFromPlan(planId?: string | null, planName?: string | null): PlanTier {
  const id = (planId || '').toLowerCase();
  const name = (planName || '').toLowerCase();

  if (
    id === 'pro_lifetime' ||
    name.includes('lifetime') ||
    name.includes('unlimited') ||
    name.includes('annual')
  ) {
    return 'pro_lifetime';
  }
  if (id === 'pro_monthly' || name.includes('monthly') || name.includes('pro')) {
    return 'pro_monthly';
  }
  return 'free';
}

export function computeExpiryIso(tier: PlanTier, fromDate: Date = new Date()): string | null {
  const days = PLAN_ENTITLEMENTS[tier].durationDays;
  if (!days) return null;
  const expires = new Date(fromDate.getTime() + days * 24 * 60 * 60 * 1000);
  return expires.toISOString();
}

export interface ResolvedPlanState {
  tier: PlanTier;
  entitlements: PlanEntitlements;
  isExpired: boolean;
  expiresAt: Date | null;
  daysLeft: number | null;
}

export function resolveEffectivePlan(
  profile: UserProfile | null,
  isAdmin: boolean
): ResolvedPlanState {
  if (isAdmin) {
    return {
      tier: 'pro_lifetime',
      entitlements: PLAN_ENTITLEMENTS.pro_lifetime,
      isExpired: false,
      expiresAt: null,
      daysLeft: null
    };
  }

  if (!profile || !profile.isPro) {
    return {
      tier: 'free',
      entitlements: PLAN_ENTITLEMENTS.free,
      isExpired: false,
      expiresAt: null,
      daysLeft: null
    };
  }

  const rawTier: PlanTier = profile.proTier
    ? profile.proTier
    : inferTierFromPlan(undefined, profile.proPlan);

  if (rawTier === 'pro_lifetime') {
    return {
      tier: 'pro_lifetime',
      entitlements: PLAN_ENTITLEMENTS.pro_lifetime,
      isExpired: false,
      expiresAt: null,
      daysLeft: null
    };
  }

  if (rawTier === 'pro_monthly') {
    if (profile.proExpiresAt) {
      const exp = new Date(profile.proExpiresAt);
      if (!Number.isNaN(exp.getTime())) {
        const diffMs = exp.getTime() - Date.now();
        if (diffMs <= 0) {
          return {
            tier: 'free',
            entitlements: PLAN_ENTITLEMENTS.free,
            isExpired: true,
            expiresAt: exp,
            daysLeft: 0
          };
        }
        return {
          tier: 'pro_monthly',
          entitlements: PLAN_ENTITLEMENTS.pro_monthly,
          isExpired: false,
          expiresAt: exp,
          daysLeft: Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)))
        };
      }
    }
    return {
      tier: 'pro_monthly',
      entitlements: PLAN_ENTITLEMENTS.pro_monthly,
      isExpired: false,
      expiresAt: null,
      daysLeft: 30
    };
  }

  return {
    tier: 'free',
    entitlements: PLAN_ENTITLEMENTS.free,
    isExpired: false,
    expiresAt: null,
    daysLeft: null
  };
}

export function getMaxBytesForCategory(
  entitlements: PlanEntitlements,
  category: ConverterCategory
): number {
  if (category === 'image') return entitlements.maxImageBytes;
  if (category === 'document') return entitlements.maxDocBytes;
  return entitlements.maxMediaBytes;
}

export function formatShortDate(date: Date | string | null | undefined): string {
  if (!date) return 'Never';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
