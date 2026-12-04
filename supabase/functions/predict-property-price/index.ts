const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const categories = new Set(['house', 'apartment', 'land', 'commercial']);
const transactionTypes = new Set(['sale', 'rent']);

interface ValuationInput {
  category: string;
  transactionType: string;
  neighborhood: string;
  areaSqm: number;
  bedrooms: number | null;
  bathrooms: number | null;
}

interface ComparableListing {
  category: string;
  transactionType: string;
  priceUsd: number;
  neighborhood: string;
  areaSqm: number;
  bedrooms: number | null;
  bathrooms: number | null;
  isDemo: boolean;
}

interface PriceRequest {
  input: ValuationInput;
  baseline: {
    estimateLowUsd: number;
    estimateHighUsd: number;
    midpointUsd: number;
    comparableCount: number;
  };
  comparableListings: ComparableListing[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionalRoomCount(value: unknown): value is number | null {
  return value === null || (Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 100);
}

function parsePriceRequest(value: unknown): PriceRequest | null {
  if (!isRecord(value) || !isRecord(value.input) || !isRecord(value.baseline) || !Array.isArray(value.comparableListings)) {
    return null;
  }

  const input = value.input;
  const baseline = value.baseline;
  if (
    typeof input.category !== 'string' ||
    !categories.has(input.category) ||
    typeof input.transactionType !== 'string' ||
    !transactionTypes.has(input.transactionType) ||
    typeof input.neighborhood !== 'string' ||
    input.neighborhood.trim().length < 2 ||
    input.neighborhood.length > 100 ||
    typeof input.areaSqm !== 'number' ||
    !Number.isFinite(input.areaSqm) ||
    input.areaSqm <= 0 ||
    input.areaSqm > 100000 ||
    !isOptionalRoomCount(input.bedrooms) ||
    !isOptionalRoomCount(input.bathrooms)
  ) {
    return null;
  }

  const comparables = value.comparableListings;
  if (comparables.length < 3 || comparables.length > 8) return null;
  const comparableListings: ComparableListing[] = [];
  for (const comparable of comparables) {
    if (
      !isRecord(comparable) ||
      comparable.category !== input.category ||
      comparable.transactionType !== input.transactionType ||
      typeof comparable.neighborhood !== 'string' ||
      comparable.neighborhood.length > 100 ||
      typeof comparable.priceUsd !== 'number' ||
      !Number.isFinite(comparable.priceUsd) ||
      comparable.priceUsd <= 0 ||
      comparable.priceUsd > 1000000000 ||
      typeof comparable.areaSqm !== 'number' ||
      !Number.isFinite(comparable.areaSqm) ||
      comparable.areaSqm <= 0 ||
      comparable.areaSqm > 100000 ||
      !isOptionalRoomCount(comparable.bedrooms) ||
      !isOptionalRoomCount(comparable.bathrooms) ||
      comparable.isDemo !== false
    ) {
      return null;
    }

    comparableListings.push({
      category: input.category,
      transactionType: input.transactionType,
      priceUsd: comparable.priceUsd,
      neighborhood: comparable.neighborhood,
      areaSqm: comparable.areaSqm,
      bedrooms: comparable.bedrooms,
      bathrooms: comparable.bathrooms,
      isDemo: false,
    });
  }

  const low = baseline.estimateLowUsd;
  const midpoint = baseline.midpointUsd;
  const high = baseline.estimateHighUsd;
  if (
    typeof low !== 'number' ||
    !Number.isFinite(low) ||
    low <= 0 ||
    low > 1000000000 ||
    typeof midpoint !== 'number' ||
    !Number.isFinite(midpoint) ||
    midpoint < low ||
    midpoint > 1000000000 ||
    typeof high !== 'number' ||
    !Number.isFinite(high) ||
    high < midpoint ||
    high > 1000000000 ||
    typeof baseline.comparableCount !== 'number' ||
    baseline.comparableCount !== comparableListings.length
  ) {
    return null;
  }

  return {
    input: {
      category: input.category,
      transactionType: input.transactionType,
      neighborhood: input.neighborhood,
      areaSqm: input.areaSqm,
      bedrooms: input.bedrooms,
      bathrooms: input.bathrooms,
    },
    baseline: {
      estimateLowUsd: low,
      midpointUsd: midpoint,
      estimateHighUsd: high,
      comparableCount: comparableListings.length,
    },
    comparableListings,
  };
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Méthode non autorisée.' }, 405);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse({ error: 'Corps JSON invalide.' }, 400);
  }

  const body = parsePriceRequest(rawBody);
  if (!body) {
    return jsonResponse({ error: 'Les données de l’estimation sont invalides.' }, 400);
  }

  const apiKey = Deno.env.get('GROQ_API_KEY');
  if (!apiKey) {
    return jsonResponse({ error: 'La clé GROQ_API_KEY n’est pas configurée dans les secrets Supabase.' }, 503);
  }

  let groqResponse: Response;
  try {
    groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: Deno.env.get('GROQ_MODEL')?.trim() || 'openai/gpt-oss-20b',
        temperature: 0.1,
        max_completion_tokens: 400,
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'price_adjustment',
            strict: true,
            schema: {
              type: 'object',
              properties: {
                adjustmentPercent: { type: 'number' },
                commentary: { type: 'string' },
              },
              required: ['adjustmentPercent', 'commentary'],
              additionalProperties: false,
            },
          },
        },
        messages: [
          {
            role: 'system',
            content: [
              'Tu aides à estimer un prix immobilier à Goma, en RDC.',
              'La fourchette KNN et les annonces comparables fournies sont la source de vérité.',
              'Ne crée jamais de données, de prix de vente conclus ou de comparables externes.',
              'Propose uniquement un ajustement de -10 à +10 pour cent par rapport au milieu KNN.',
              'Si les comparables ne justifient pas un ajustement, renvoie 0.',
              'Écris un commentaire bref en français, fondé uniquement sur les données reçues.',
            ].join(' '),
          },
          {
            role: 'user',
            content: JSON.stringify(body),
          },
        ],
      }),
    });
  } catch (error) {
    console.error('Échec réseau lors de l’appel à Groq.', error);
    return jsonResponse({ error: 'Le service Groq est momentanément inaccessible.' }, 502);
  }

  if (!groqResponse.ok) {
    console.error('Groq a refusé la requête.', groqResponse.status);
    return jsonResponse({ error: 'Groq n’a pas pu produire l’analyse demandée.' }, 502);
  }

  let completion: unknown;
  try {
    completion = await groqResponse.json();
  } catch {
    return jsonResponse({ error: 'La réponse de Groq n’est pas un JSON valide.' }, 502);
  }

  if (!isRecord(completion) || !Array.isArray(completion.choices) || !isRecord(completion.choices[0])) {
    return jsonResponse({ error: 'La réponse de Groq ne contient aucun résultat exploitable.' }, 502);
  }
  const message = completion.choices[0].message;
  if (!isRecord(message) || typeof message.content !== 'string') {
    return jsonResponse({ error: 'Groq a renvoyé un résultat vide.' }, 502);
  }

  let result: unknown;
  try {
    result = JSON.parse(message.content);
  } catch {
    return jsonResponse({ error: 'Groq a renvoyé une analyse structurée invalide.' }, 502);
  }
  if (
    !isRecord(result) ||
    typeof result.adjustmentPercent !== 'number' ||
    !Number.isFinite(result.adjustmentPercent) ||
    result.adjustmentPercent < -10 ||
    result.adjustmentPercent > 10 ||
    typeof result.commentary !== 'string' ||
    result.commentary.trim().length === 0 ||
    result.commentary.length > 500
  ) {
    return jsonResponse({ error: 'La réponse de Groq ne respecte pas le format attendu.' }, 502);
  }

  return jsonResponse({
    adjustmentPercent: result.adjustmentPercent,
    commentary: result.commentary.trim(),
  });
});
