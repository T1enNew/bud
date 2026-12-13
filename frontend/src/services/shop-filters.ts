export type AgeBand = 'all' | '4-6' | '6-9' | '9-12';
export type BadgeFilter = 'all' | 'hot' | 'new' | 'sale';

const BAND_RANGE: Record<Exclude<AgeBand, 'all'>, [number, number]> = {
  '4-6': [4, 6],
  '6-9': [6, 9],
  '9-12': [9, 12],
};

/**
 * Parses a Vietnamese/ASCII age label such as "4–10 tuổi", "6-9", "8+", or "5 tuổi"
 * into an inclusive numeric range [min, max]. Returns null if no age numbers appear.
 */
export function parseAgeRange(label: string | null | undefined): [number, number] | null {
  if (!label) return null;
  const nums = label.match(/\d+/g)?.map(Number).filter(Number.isFinite);
  if (!nums || nums.length === 0) return null;
  if (nums.length === 1) {
    const n = nums[0];
    return /\+/.test(label) ? [n, 99] : [n, n];
  }
  return [Math.min(nums[0], nums[1]), Math.max(nums[0], nums[1])];
}

/** True when a product's age range overlaps the selected age band. */
export function matchesAgeBand(ageLabel: string | null | undefined, band: AgeBand): boolean {
  if (band === 'all') return true;
  const range = parseAgeRange(ageLabel);
  if (!range) return false;
  const [bMin, bMax] = BAND_RANGE[band];
  return range[0] <= bMax && range[1] >= bMin;
}

/**
 * True when a product matches the selected badge filter.
 * "sale" (Giảm giá) matches products tagged `sale` OR any product with an active
 * price discount (`old > price`), even when its primary badge is `hot` or `new`.
 */
export function matchesBadgeFilter(
  product: { badge?: string | null; price: number; old?: number | null },
  filter: BadgeFilter,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'sale') {
    return product.badge === 'sale' || (typeof product.old === 'number' && product.old > product.price);
  }
  return product.badge === filter;
}
