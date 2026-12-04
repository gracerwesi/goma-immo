import type { PropertyCategory, TransactionType, ValuationInput, ValuationResult } from '@/lib/api-client-react';

export interface MarketListing {
  category: PropertyCategory;
  transactionType: TransactionType;
  priceUsd: number;
  neighborhood: string;
  areaSqm: number;
  bedrooms: number | null;
  bathrooms: number | null;
  isDemo: boolean;
}

export class InsufficientComparableDataError extends Error {
  constructor() {
    super('Il faut au moins trois annonces réelles comparables pour calculer une estimation.');
    this.name = 'InsufficientComparableDataError';
  }
}

const MAX_COMPARABLES = 8;
const MIN_COMPARABLES = 3;

interface ComparableCandidate {
  listing: MarketListing;
  distance: number;
  sameNeighborhood: boolean;
}

function normalizeNeighborhood(value: string): string {
  return value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
}

function getDistance(input: ValuationInput, listing: MarketListing): number {
  const sameNeighborhood =
    normalizeNeighborhood(input.neighborhood) === normalizeNeighborhood(listing.neighborhood);
  const areaDistance = Math.abs(Math.log(listing.areaSqm / input.areaSqm));
  const bedroomDistance =
    input.bedrooms === null || listing.bedrooms === null
      ? 0
      : Math.abs(input.bedrooms - listing.bedrooms) / 2;
  const bathroomDistance =
    input.bathrooms === null || listing.bathrooms === null
      ? 0
      : Math.abs(input.bathrooms - listing.bathrooms) / 2;

  return (sameNeighborhood ? 0 : 1.5) + areaDistance + bedroomDistance * 0.35 + bathroomDistance * 0.2;
}

function weightedQuantile(
  values: Array<{ value: number; weight: number }>,
  quantile: number,
): number {
  const sorted = [...values].sort((a, b) => a.value - b.value);
  const totalWeight = sorted.reduce((total, item) => total + item.weight, 0);
  const targetWeight = totalWeight * quantile;
  let accumulatedWeight = 0;

  for (const item of sorted) {
    accumulatedWeight += item.weight;
    if (accumulatedWeight >= targetWeight) return item.value;
  }

  return sorted[sorted.length - 1].value;
}

function getComparableCandidates(
  input: ValuationInput,
  listings: MarketListing[],
): ComparableCandidate[] {
  return listings
    .filter(
      (listing) =>
        !listing.isDemo &&
        listing.category === input.category &&
        listing.transactionType === input.transactionType &&
        Number.isFinite(listing.priceUsd) &&
        listing.priceUsd > 0 &&
        Number.isFinite(listing.areaSqm) &&
        listing.areaSqm > 0,
    )
    .map((listing) => ({
      listing,
      distance: getDistance(input, listing),
      sameNeighborhood:
        normalizeNeighborhood(input.neighborhood) === normalizeNeighborhood(listing.neighborhood),
    }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, MAX_COMPARABLES);
}

export function selectComparableListings(
  input: ValuationInput,
  listings: MarketListing[],
): MarketListing[] {
  return getComparableCandidates(input, listings).map(({ listing }) => listing);
}

export function predictPropertyPrice(
  input: ValuationInput,
  listings: MarketListing[],
): ValuationResult {
  const candidates = getComparableCandidates(input, listings);
  if (candidates.length < MIN_COMPARABLES) {
    throw new InsufficientComparableDataError();
  }

  const estimates = candidates.map(({ listing, distance }) => ({
    value: (listing.priceUsd / listing.areaSqm) * input.areaSqm,
    weight: 1 / (0.1 + distance) ** 2,
  }));
  const midpointUsd = Math.round(weightedQuantile(estimates, 0.5));
  const estimateLowUsd = Math.round(weightedQuantile(estimates, 0.2));
  const estimateHighUsd = Math.round(weightedQuantile(estimates, 0.8));
  const localComparableCount = candidates.filter((candidate) => candidate.sameNeighborhood).length;
  const confidence =
    candidates.length >= 8 && localComparableCount >= 4
      ? 'high'
      : candidates.length >= 5 && localComparableCount >= 2
        ? 'medium'
        : 'low';

  return {
    estimateLowUsd: Math.min(estimateLowUsd, midpointUsd),
    estimateHighUsd: Math.max(estimateHighUsd, midpointUsd),
    midpointUsd,
    comparableCount: candidates.length,
    confidence,
    method: `Régression KNN pondérée sur ${candidates.length} annonces comparables, selon le quartier, la surface et les pièces.`,
    disclaimer:
      'Estimation basée sur les prix affichés des annonces Goma Immo, et non sur les prix de vente conclus ni sur des données d’agences externes. À vérifier auprès d’un professionnel local.',
  };
}
