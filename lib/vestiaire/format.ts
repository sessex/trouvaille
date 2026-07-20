export const IMG_PREFIX =
  "https://images.vestiairecollective.com/images/resized/w=500,q=75,f=auto";
export const VESTIAIRE_BASE = "https://us.vestiairecollective.com";

export function buildImageUrl(pictureUrl?: string): string | null {
  return pictureUrl ? `${IMG_PREFIX}${pictureUrl}` : null;
}

export function centsToDollars(cents?: number): number | null {
  return cents != null ? cents / 100 : null;
}

export function calcSavingsPct(
  retailPrice: number | undefined,
  priceDollars: number | null
): number | null {
  if (!retailPrice || priceDollars == null || retailPrice <= 0) return null;
  return Math.max(0, ((retailPrice - priceDollars) / retailPrice) * 100);
}
