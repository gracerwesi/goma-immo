import { useMutation, useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export type PropertyCategory = 'house' | 'apartment' | 'land' | 'commercial';
export type TransactionType = 'sale' | 'rent';

export interface Property {
  id: number;
  title: string;
  description: string;
  category: PropertyCategory;
  transactionType: TransactionType;
  priceUsd: number;
  neighborhood: string;
  address: string;
  latitude: number;
  longitude: number;
  areaSqm: number;
  bedrooms: number | null;
  bathrooms: number | null;
  imageUrl: string;
  contactName: string;
  contactPhone: string;
  isDemo: boolean;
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
  latitude: number;
  longitude: number;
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
    typeof property.isDemo === 'boolean'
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

function filterProperties(properties: Property[], params: ListPropertiesParams = {}): Property[] {
  const search = params.search?.trim().toLocaleLowerCase();
  return properties.filter((property) => {
    if (params.transactionType && property.transactionType !== params.transactionType) return false;
    if (params.category && property.category !== params.category) return false;
    if (
      params.neighborhood &&
      normalizeNeighborhoodName(property.neighborhood) !== normalizeNeighborhoodName(params.neighborhood)
    ) return false;
    if (
      search &&
      !`${property.title} ${property.description} ${property.neighborhood} ${property.address}`
        .toLocaleLowerCase()
        .includes(search)
    ) {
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
      address: row.address ?? '',
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      areaSqm: Number(row.area_sqm),
      bedrooms: row.bedrooms == null ? null : Number(row.bedrooms),
      bathrooms: row.bathrooms == null ? null : Number(row.bathrooms),
      imageUrl: media.find((item) => item.mediaType === 'image')?.url ?? row.image_url ?? '',
      contactName: row.contact_name,
      contactPhone: row.contact_phone,
      isDemo: Boolean(row.is_demo),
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
      const saleRates: Record<PropertyCategory, number> = {
        house: 360,
        apartment: 420,
        land: 90,
        commercial: 500,
      };
      const rentRates: Record<PropertyCategory, number> = {
        house: 3.5,
        apartment: 5,
        land: 0.5,
        commercial: 7,
      };
      const neighborhoodMultipliers: Record<string, number> = {
        'Les Volcans': 1.25,
        Himbi: 1.2,
        Kyeshero: 1.05,
        Katindo: 0.9,
      };
      const rate =
        data.transactionType === 'sale' ? saleRates[data.category] : rentRates[data.category];
      const midpointUsd = Math.round(
        data.areaSqm * rate * (neighborhoodMultipliers[data.neighborhood] ?? 1),
      );
      const comparableCount = getProperties().filter(
        (property) =>
          property.category === data.category &&
          property.neighborhood.toLocaleLowerCase() === data.neighborhood.toLocaleLowerCase(),
      ).length;

      return {
        estimateLowUsd: Math.round(midpointUsd * 0.8),
        estimateHighUsd: Math.round(midpointUsd * 1.2),
        midpointUsd,
        comparableCount,
        confidence: 'low',
        method: 'Calcul indicatif du prototype à partir de la surface et de coefficients fixes par type de bien et quartier.',
        disclaimer:
          'Cette estimation est calculée localement à titre de démonstration ; elle ne repose pas sur des transactions réelles ni sur une expertise.',
      };
    },
  });
}
