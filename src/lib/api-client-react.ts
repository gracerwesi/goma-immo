import { useMutation, useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { predictPropertyPrice, selectComparableListings, type MarketListing } from '@/lib/property-price-predictor';

export type PropertyCategory = 'house' | 'apartment' | 'land' | 'commercial';
export type TransactionType = 'sale' | 'rent';
export type PropertyDocumentStatus = 'complete_certified' | 'partially_available';

export interface Property {
  id: number;
  title: string;
  description: string;
  category: PropertyCategory;
  transactionType: TransactionType;
  priceUsd: number;
  neighborhood: string;
  neighborhoodId?: number | null;
  avenueId?: number | null;
  address: string;
  latitude: number;
  longitude: number;
  areaSqm: number;
  bedrooms: number | null;
  bathrooms: number | null;
  imageUrl: string;
  contactName: string;
  contactPhone: string;
  ownerId?: string | null;
  isDemo: boolean;
  documentStatus?: PropertyDocumentStatus | null;
  media?: PropertyMedia[];
}

export interface PropertyMedia {
  id: string;
  url: string;
  mediaType: 'image' | 'video';
  mimeType: string;
  storagePath: string;
}

export interface ValuationInput {
  category: PropertyCategory;
  transactionType: TransactionType;
  neighborhood: string;
  areaSqm: number;
  bedrooms: number | null;
  bathrooms: number | null;
}

export interface ValuationResult {
  estimateLowUsd: number;
  estimateHighUsd: number;
  midpointUsd: number;
  comparableCount: number;
  confidence: 'low' | 'medium' | 'high';
  method: string;
  disclaimer: string;
  aiCommentary?: string;
  aiAdjustmentPercent?: number;
}

interface ListPropertiesParams {
  search?: string;
  transactionType?: TransactionType;
  category?: PropertyCategory;
  neighborhood?: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
}

interface QueryOptions {
  query?: {
    queryKey?: readonly unknown[];
    enabled?: boolean;
    refetchInterval?: number;
  };
}

const propertiesStorageKey = 'goma-immo-demo-properties';
const inquiriesStorageKey = 'goma-immo-demo-inquiries';
const demoImage = '/images/goma-listing-home.jpg';
const groqPricePredictionEnabled = import.meta.env.VITE_PRICE_AI_ENABLED?.trim().toLowerCase() === 'true';

const demoProperties: Property[] = [
  {
    id: 1,
    title: 'Maison lumineuse avec jardin à Himbi',
    description: 'Une maison familiale spacieuse, avec un jardin agréable et un accès facile aux commerces du quartier.',
    category: 'house',
    transactionType: 'sale',
    priceUsd: 68000,
    neighborhood: 'Himbi',
    address: 'À proximité du bord du lac',
    latitude: -1.6792,
    longitude: 29.2228,
    areaSqm: 180,
    bedrooms: 4,
    bathrooms: 2,
    imageUrl: demoImage,
    contactName: 'Équipe Goma Immo',
    contactPhone: '+243000000000',
    isDemo: true,
  },
  {
    id: 2,
    title: 'Appartement confortable à Les Volcans',
    description: 'Appartement fonctionnel dans un quartier central, avec des pièces bien éclairées et un accès pratique.',
    category: 'apartment',
    transactionType: 'rent',
    priceUsd: 550,
    neighborhood: 'Les Volcans',
    address: 'Centre-ville',
    latitude: -1.6745,
    longitude: 29.2281,
    areaSqm: 95,
    bedrooms: 2,
    bathrooms: 1,
    imageUrl: demoImage,
    contactName: 'Équipe Goma Immo',
    contactPhone: '+243000000000',
    isDemo: true,
  },
  {
    id: 3,
    title: 'Terrain accessible à Katindo',
    description: 'Terrain dégagé dans un secteur en développement, adapté à un projet résidentiel.',
    category: 'land',
    transactionType: 'sale',
    priceUsd: 24000,
    neighborhood: 'Katindo',
    address: 'Près de la route principale',
    latitude: -1.6861,
    longitude: 29.2155,
    areaSqm: 420,
    bedrooms: null,
    bathrooms: null,
    imageUrl: demoImage,
    contactName: 'Équipe Goma Immo',
    contactPhone: '+243000000000',
    isDemo: true,
  },
  {
    id: 4,
    title: 'Espace commercial à Kyeshero',
    description: 'Local polyvalent offrant une bonne visibilité pour une activité de proximité.',
    category: 'commercial',
    transactionType: 'rent',
    priceUsd: 800,
    neighborhood: 'Kyeshero',
    address: 'Axe commerçant',
    latitude: -1.6606,
    longitude: 29.2084,
    areaSqm: 120,
    bedrooms: null,
    bathrooms: 1,
    imageUrl: demoImage,
    contactName: 'Équipe Goma Immo',
    contactPhone: '+243000000000',
    isDemo: true,
  },
];

function isProperty(value: unknown): value is Property {
  if (typeof value !== 'object' || value === null) return false;
  const property = value as Record<string, unknown>;
  return (
    typeof property.id === 'number' &&
    typeof property.title === 'string' &&
    typeof property.description === 'string' &&
    ['house', 'apartment', 'land', 'commercial'].includes(String(property.category)) &&
    ['sale', 'rent'].includes(String(property.transactionType)) &&
    typeof property.priceUsd === 'number' &&
    typeof property.neighborhood === 'string' &&
    typeof property.address === 'string' &&
    typeof property.latitude === 'number' &&
    typeof property.longitude === 'number' &&
    typeof property.areaSqm === 'number' &&
    (typeof property.bedrooms === 'number' || property.bedrooms === null) &&
    (typeof property.bathrooms === 'number' || property.bathrooms === null) &&
    typeof property.imageUrl === 'string' &&
    typeof property.contactName === 'string' &&
    typeof property.contactPhone === 'string' &&
    typeof property.isDemo === 'boolean' &&
    (property.documentStatus === undefined ||
      property.documentStatus === null ||
      property.documentStatus === 'complete_certified' ||
      property.documentStatus === 'partially_available')
  );
}

function getProperties(): Property[] {
  const saved = localStorage.getItem(propertiesStorageKey);
  if (saved === null) return [...demoProperties];

  const parsed: unknown = JSON.parse(saved);
  if (!Array.isArray(parsed) || !parsed.every(isProperty)) {
    throw new Error('Les annonces enregistrées localement sont invalides. Effacez les données du site pour réinitialiser la démo.');
  }
  return [...demoProperties, ...parsed];
}

function getDistanceKm(
  latitudeA: number,
  longitudeA: number,
  latitudeB: number,
  longitudeB: number,
): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(latitudeB - latitudeA);
  const longitudeDelta = toRadians(longitudeB - longitudeA);
  const arc =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(latitudeA)) *
      Math.cos(toRadians(latitudeB)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(arc), Math.sqrt(1 - arc));
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase();
}

function tokenizeSearchText(value: string): string[] {
  return normalizeSearchText(value)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function isWithinEditDistance(left: string, right: string, maxDistance: number): boolean {
  if (Math.abs(left.length - right.length) > maxDistance) return false;
  if (Math.max(left.length, right.length) > 40) return false;

  let previousRow = Array.from({ length: right.length + 1 }, (_, index) => index);
  let previousPreviousRow: number[] | undefined;
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const currentRow = [leftIndex];
    let rowMinimum = leftIndex;
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      let distance = Math.min(
        currentRow[rightIndex - 1] + 1,
        previousRow[rightIndex] + 1,
        previousRow[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
      if (
        previousPreviousRow &&
        leftIndex > 1 &&
        rightIndex > 1 &&
        left[leftIndex - 1] === right[rightIndex - 2] &&
        left[leftIndex - 2] === right[rightIndex - 1]
      ) {
        distance = Math.min(distance, previousPreviousRow[rightIndex - 2] + 1);
      }
      currentRow.push(distance);
      rowMinimum = Math.min(rowMinimum, distance);
    }
    if (rowMinimum > maxDistance) return false;
    previousPreviousRow = previousRow;
    previousRow = currentRow;
  }

  return previousRow[right.length] <= maxDistance;
}

function searchTokenMatches(queryToken: string, propertyToken: string): boolean {
  if (propertyToken.includes(queryToken)) return true;
  if (queryToken.length < 4 || propertyToken.length < 4) return false;
  const maxDistance = queryToken.length >= 8 ? 2 : 1;
  return isWithinEditDistance(queryToken, propertyToken, maxDistance);
}

function filterProperties(properties: Property[], params: ListPropertiesParams = {}): Property[] {
  const search = params.search?.trim() ?? '';
  const searchTerms = tokenizeSearchText(search);
  if (search && searchTerms.length === 0) return [];

  return properties.filter((property) => {
    if (params.transactionType && property.transactionType !== params.transactionType) return false;
    if (params.category && property.category !== params.category) return false;
    if (
      params.neighborhood &&
      normalizeNeighborhoodName(property.neighborhood) !== normalizeNeighborhoodName(params.neighborhood)
    ) return false;
    const neighborhood = normalizeNeighborhoodName(property.neighborhood);
    const searchableTokens = tokenizeSearchText(
      `${property.title} ${property.description} ${property.neighborhood} ${neighborhood} ${property.address}`,
    );
    if (searchTerms.some((term) => {
      const canonicalTerm = normalizeSearchText(normalizeNeighborhoodName(term));
      const termVariants = canonicalTerm === term ? [term] : [term, ...tokenizeSearchText(canonicalTerm)];
      return !termVariants.some((variant) =>
        searchableTokens.some((token) => searchTokenMatches(variant, token)),
      );
    })) {
      return false;
    }
    if (
      params.latitude !== undefined &&
      params.longitude !== undefined &&
      params.radiusKm !== undefined &&
      getDistanceKm(params.latitude, params.longitude, property.latitude, property.longitude) > params.radiusKm
    ) {
      return false;
    }
    return true;
  });
}

async function loadSupabaseProperties(id?: number): Promise<Property[]> {
  if (!supabase) return [];
  let query = supabase.from('properties').select('*');
  if (id !== undefined) query = query.eq('id', id);
  else query = query.eq('status', 'published').eq('moderation_status', 'approved');

  const { data, error } = await query;
  if (error) throw error;
  const rows = data ?? [];
  if (rows.length === 0) return [];

  const { data: mediaRows, error: mediaError } = await supabase
    .from('property_media')
    .select('id, property_id, storage_path, media_type, mime_type')
    .in('property_id', rows.map((row) => row.id))
    .order('created_at');
  if (mediaError) throw mediaError;

  const mediaByProperty = new Map<number, PropertyMedia[]>();
  for (const media of mediaRows ?? []) {
    const { data: signedFile, error: signedFileError } = await supabase.storage
      .from('property-media')
      .createSignedUrl(media.storage_path, 3600);
    if (signedFileError) throw signedFileError;
    const propertyMedia: PropertyMedia = {
      id: media.id,
      url: signedFile.signedUrl,
      mediaType: media.media_type,
      mimeType: media.mime_type,
      storagePath: media.storage_path,
    };
    const propertyId = Number(media.property_id);
    mediaByProperty.set(propertyId, [...(mediaByProperty.get(propertyId) ?? []), propertyMedia]);
  }

  return rows.map((row) => {
    const media = mediaByProperty.get(Number(row.id)) ?? [];
    return {
      id: Number(row.id),
      title: row.title,
      description: row.description,
      category: row.category,
      transactionType: row.transaction_type,
      priceUsd: Number(row.price_usd),
      neighborhood: row.neighborhood,
      neighborhoodId: row.neighborhood_id == null ? null : Number(row.neighborhood_id),
      avenueId: row.avenue_id == null ? null : Number(row.avenue_id),
      address: row.address ?? '',
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      areaSqm: Number(row.area_sqm),
      bedrooms: row.bedrooms == null ? null : Number(row.bedrooms),
      bathrooms: row.bathrooms == null ? null : Number(row.bathrooms),
      imageUrl: media.find((item) => item.mediaType === 'image')?.url ?? row.image_url ?? '',
      contactName: row.contact_name,
      contactPhone: row.contact_phone,
      ownerId: row.owner_id ?? null,
      isDemo: Boolean(row.is_demo),
      documentStatus: row.document_status === 'complete_certified' || row.document_status === 'partially_available'
        ? row.document_status
        : null,
      media,
    };
  });
}

const neighborhoodsByCommune: Record<string, string[]> = {
  Goma: ['Himbi', 'Katindo', 'Keshero', 'Les Volcans', 'Lac-Vert', 'Mapendo', 'Mikeno'],
  Karisimbi: [
    'Bujovu',
    'Kahembe',
    'Kasika',
    'Katoyi',
    'Mabanga-Nord',
    'Mabanga-Sud',
    'Majengo',
    'Mugunga',
    'Murara',
    'Ndosho',
    'Virunga',
  ],
};

const officialNeighborhoods = Object.entries(neighborhoodsByCommune).flatMap(([commune, names]) =>
  names.map((name) => ({ name, commune })),
);
const canonicalNeighborhoodNames = new Map(
  officialNeighborhoods.map(({ name }) => [name.toLocaleLowerCase(), name]),
);
canonicalNeighborhoodNames.set('kyeshero', 'Keshero');
canonicalNeighborhoodNames.set('lac vert', 'Lac-Vert');

function normalizeNeighborhoodName(name: string): string {
  const trimmedName = name.trim();
  return canonicalNeighborhoodNames.get(trimmedName.toLocaleLowerCase()) ?? trimmedName;
}

function getDashboardSummary() {
  const properties = getProperties();
  const neighborhoods = new Map<string, number>(
    officialNeighborhoods.map(({ name }) => [name, 0]),
  );
  for (const property of properties) {
    const name = normalizeNeighborhoodName(property.neighborhood);
    neighborhoods.set(name, (neighborhoods.get(name) ?? 0) + 1);
  }

  return {
    totalListings: properties.length,
    saleListings: properties.filter((property) => property.transactionType === 'sale').length,
    rentListings: properties.filter((property) => property.transactionType === 'rent').length,
    landListings: properties.filter((property) => property.category === 'land').length,
    neighborhoods: Array.from(neighborhoods, ([name, count]) => ({
      name,
      count,
      commune: officialNeighborhoods.find((item) => item.name === name)?.commune ?? 'Autres',
    })).sort((a, b) => a.commune.localeCompare(b.commune) || a.name.localeCompare(b.name)),
  };
}

function queryOptions(options?: QueryOptions, fallbackKey: readonly unknown[] = []) {
  return {
    queryKey: options?.query?.queryKey ?? fallbackKey,
    enabled: options?.query?.enabled,
    refetchInterval: options?.query?.refetchInterval,
  };
}

export const getListPropertiesQueryKey = (params?: ListPropertiesParams) =>
  params ? ['listProperties', params] : ['listProperties'];
export const getGetDashboardSummaryQueryKey = () => ['getDashboardSummary'];
export const getGetPropertyQueryKey = (id: number) => ['getProperty', id];
export const getHealthCheckQueryKey = () => ['healthCheck'];

export function useListProperties(params: ListPropertiesParams = {}, options?: QueryOptions) {
  return useQuery({
    ...queryOptions(options, getListPropertiesQueryKey(params)),
    queryFn: async () => filterProperties(
      supabase ? await loadSupabaseProperties() : getProperties(),
      params,
    ),
  });
}

export function useGetDashboardSummary(options?: QueryOptions) {
  return useQuery({
    ...queryOptions(options, getGetDashboardSummaryQueryKey()),
    queryFn: async () => {
      if (!supabase) return getDashboardSummary();
      const properties = await loadSupabaseProperties();
      const neighborhoods = new Map<string, number>(
        officialNeighborhoods.map(({ name }) => [name, 0]),
      );
      for (const property of properties) {
        const name = normalizeNeighborhoodName(property.neighborhood);
        neighborhoods.set(name, (neighborhoods.get(name) ?? 0) + 1);
      }
      return {
        totalListings: properties.length,
        saleListings: properties.filter((property) => property.transactionType === 'sale').length,
        rentListings: properties.filter((property) => property.transactionType === 'rent').length,
        landListings: properties.filter((property) => property.category === 'land').length,
        neighborhoods: Array.from(neighborhoods, ([name, count]) => ({
          name,
          count,
          commune: officialNeighborhoods.find((item) => item.name === name)?.commune ?? 'Autres',
        })).sort((a, b) => a.commune.localeCompare(b.commune) || a.name.localeCompare(b.name)),
      };
    },
  });
}

export function useGetProperty(id: number, options?: QueryOptions) {
  return useQuery({
    ...queryOptions(options, getGetPropertyQueryKey(id)),
    queryFn: async () => {
      if (supabase) {
        const property = (await loadSupabaseProperties(id))[0];
        if (!property) throw new Error(`Annonce ${id} introuvable.`);
        return property;
      }
      const property = getProperties().find((item) => item.id === id);
      if (!property) throw new Error(`Annonce ${id} introuvable.`);
      return property;
    },
  });
}

export function useHealthCheck(options?: QueryOptions) {
  return useQuery({
    ...queryOptions(options, getHealthCheckQueryKey()),
    queryFn: async () => ({ status: 'Mode démo local' }),
  });
}

export function useCreateProperty() {
  return useMutation({
    mutationFn: async ({ data }: { data: Omit<Property, 'id' | 'isDemo'> }) => {
      const properties = getProperties();
      const property: Property = {
        ...data,
        id: Math.max(0, ...properties.map((item) => item.id)) + 1,
        isDemo: false,
      };
      const saved = localStorage.getItem(propertiesStorageKey);
      const parsed: unknown = saved === null ? [] : JSON.parse(saved);
      if (!Array.isArray(parsed) || !parsed.every(isProperty)) {
        throw new Error('Les annonces enregistrées localement sont invalides. Effacez les données du site pour réinitialiser la démo.');
      }
      localStorage.setItem(propertiesStorageKey, JSON.stringify([...parsed, property]));
      return property;
    },
  });
}

export function useCreateInquiry() {
  return useMutation({
    mutationFn: async ({
      data,
    }: {
      data: { propertyId: number; name: string; phone: string; message: string };
    }) => {
      const saved = localStorage.getItem(inquiriesStorageKey);
      const previous: unknown = saved === null ? [] : JSON.parse(saved);
      if (!Array.isArray(previous)) {
        throw new Error('Les demandes enregistrées localement sont invalides.');
      }
      localStorage.setItem(
        inquiriesStorageKey,
        JSON.stringify([...previous, { ...data, createdAt: new Date().toISOString() }]),
      );
      return { success: true };
    },
  });
}

export function useEstimatePropertyValue() {
  return useMutation({
    mutationFn: async ({ data }: { data: ValuationInput }): Promise<ValuationResult> => {
      let listings: MarketListing[];
      if (supabase) {
        const { data: rows, error } = await supabase
          .from('properties')
          .select('category, transaction_type, price_usd, neighborhood, area_sqm, bedrooms, bathrooms, is_demo')
          .eq('status', 'published')
          .eq('moderation_status', 'approved')
          .eq('is_demo', false);
        if (error) throw error;

        listings = (rows ?? []).map((row) => ({
          category: row.category,
          transactionType: row.transaction_type,
          priceUsd: Number(row.price_usd),
          neighborhood: row.neighborhood,
          areaSqm: Number(row.area_sqm),
          bedrooms: row.bedrooms == null ? null : Number(row.bedrooms),
          bathrooms: row.bathrooms == null ? null : Number(row.bathrooms),
          isDemo: Boolean(row.is_demo),
        }));
      } else {
        listings = getProperties().map((property) => ({
          category: property.category,
          transactionType: property.transactionType,
          priceUsd: property.priceUsd,
          neighborhood: property.neighborhood,
          areaSqm: property.areaSqm,
          bedrooms: property.bedrooms,
          bathrooms: property.bathrooms,
          isDemo: property.isDemo,
        }));
      }

      const baseline = predictPropertyPrice(data, listings);
      if (!groqPricePredictionEnabled) return baseline;
      if (!supabase) {
        throw new Error('La prédiction Groq nécessite une connexion à Supabase.');
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) {
        return {
          ...baseline,
          method: `${baseline.method} La couche IA Groq est disponible après connexion à un compte.`,
        };
      }

      const comparableListings = selectComparableListings(data, listings);
      const { data: adjustment, error: functionError } = await supabase.functions.invoke<{
        adjustmentPercent: number;
        commentary: string;
      }>('predict-property-price', {
        body: { input: data, baseline, comparableListings },
      });
      if (functionError) {
        throw new Error(`L’analyse Groq a échoué. Vérifiez la configuration de la fonction Supabase. ${functionError.message}`);
      }
      if (
        !adjustment ||
        !Number.isFinite(adjustment.adjustmentPercent) ||
        adjustment.adjustmentPercent < -10 ||
        adjustment.adjustmentPercent > 10 ||
        typeof adjustment.commentary !== 'string' ||
        adjustment.commentary.trim().length === 0
      ) {
        throw new Error('La réponse de l’IA Groq est invalide. Réessayez plus tard.');
      }

      const factor = 1 + adjustment.adjustmentPercent / 100;
      const midpointUsd = Math.round(baseline.midpointUsd * factor);
      return {
        ...baseline,
        estimateLowUsd: Math.min(Math.round(baseline.estimateLowUsd * factor), midpointUsd),
        estimateHighUsd: Math.max(Math.round(baseline.estimateHighUsd * factor), midpointUsd),
        midpointUsd,
        method: `${baseline.method} Ajustement Groq de ${adjustment.adjustmentPercent.toFixed(1)} %, limité à ±10 %.`,
        aiCommentary: adjustment.commentary.trim(),
        aiAdjustmentPercent: adjustment.adjustmentPercent,
      };
    },
  });
}
