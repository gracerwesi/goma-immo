import { lazy, Suspense, type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BedDouble,
  Building2,
  Clock,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleX,
  Compass,
  House,
  LandPlot,
  LogIn,
  LogOut,
  LocateFixed,
  MapPin,
  MessageCircle,
  Phone,
  ImagePlus,
  Pencil,
  Search,
  Send,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus,
  Waves,
} from 'lucide-react';
import {
  getGetDashboardSummaryQueryKey,
  getGetPropertyQueryKey,
  getHealthCheckQueryKey,
  getListPropertiesQueryKey,
  useCreateInquiry,
  useCreateProperty,
  useEstimatePropertyValue,
  useGetDashboardSummary,
  useGetProperty,
  useHealthCheck,
  useListProperties,
} from '@workspace/api-client-react';
import type { Property, PropertyCategory, PropertyDocumentStatus, PropertyMedia, TransactionType, ValuationInput, ValuationResult } from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import type { MapProperty } from '@/components/property-map';
import { isWithinGoma } from '@/lib/goma-location';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { InsufficientComparableDataError } from '@/lib/property-price-predictor';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { createUuid } from '@/lib/uuid';
import { AuthPage, PasswordRecoveryPage, PasswordResetPage } from '@/pages/auth';
import { ProfilePage } from '@/pages/profile';
import { MessageNavigation, MessagesPage } from '@/pages/messages';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, Link, useLocation, useRoute, Router as WouterRouter } from 'wouter';
import 'leaflet/dist/leaflet.css';

const PropertyMap = lazy(() =>
  import('@/components/property-map').then(({ PropertyMap: map }) => ({ default: map })),
);
const queryClient = new QueryClient();
const categoryLabels: Record<PropertyCategory, string> = {
  house: 'Maison',
  apartment: 'Appartement',
  land: 'Terrain',
  commercial: 'Local commercial',
};
const transactionLabels: Record<TransactionType, string> = { sale: 'À vendre', rent: 'À louer' };
const documentStatusLabels: Record<PropertyDocumentStatus, string> = {
  complete_certified: 'Tous les documents disponibles et certifiés',
  partially_available: 'Documents disponibles, mais partiellement',
};
const formatUsd = (value: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
const getWhatsAppNumber = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('243')) return digits;
  if (digits.startsWith('0')) return `243${digits.slice(1)}`;
  return `243${digits}`;
};
const homeHeroImages = [
  '/images/Goma, Democratic Republic of Congo 🇨🇩.jpg',
  '/images/Goma SERENA.jpg',
  '/images/Goma.jpg',
  '/images/860469072546038809.jpg',
  '/images/Terrain à vendre.jpg',
  '/images/939774647258470075.jpg',
  '/images/834432637209903764.jpg',
  '/images/778489485638387221.jpg',
  '/images/721701909013684000.jpg',
  '/images/434738170292908283.jpg',
];

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-3 no-underline" aria-label="Goma Immo, accueil">
      <img className="brand-mark" src="/logo-goma-immo-mark.svg" alt="" />
      <span className="font-display text-[18px] font-extrabold tracking-[-.055em] text-black">goma<span className="text-[#c96d4b]">.</span>immo</span>
    </Link>
  );
}

function Header() {
  const [location] = useLocation();
  const { user, role, loading: authLoading } = useAuth();
  const [signOutError, setSignOutError] = useState('');
  const health = useHealthCheck({ query: { queryKey: getHealthCheckQueryKey(), refetchInterval: 60000 } });
  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setSignOutError('La déconnexion a échoué. Veuillez réessayer.');
  };
  return (
    <header className="topbar">
      <div className="container-wide flex items-center justify-between gap-5">
        <Brand />
        <nav className="flex items-center gap-5 max-sm:gap-2" aria-label="Navigation principale">
          <Link href="/" className={`nav-link ${location === '/' ? 'active' : ''}`}>Explorer</Link>
          <Link href="/estimation" className={`nav-link ${location === '/estimation' ? 'active' : ''}`}>Estimer un bien</Link>
          <Link href="/publier" className="btn btn-primary max-sm:min-h-[38px] max-sm:px-3" data-testid="link-publier"><span className="max-sm:hidden">Publier un bien</span><span className="sm:hidden">Publier</span><ArrowRight size={15} /></Link>
          {!authLoading && (user ? (
            <div className="auth-header-actions">
              <Link href="/mes-annonces" className={`nav-link ${location === '/mes-annonces' ? 'active' : ''}`}>Mes annonces</Link>
              <Link href="/profil" className={`nav-link ${location === '/profil' ? 'active' : ''}`}>Mon profil</Link>
              <MessageNavigation />
              {role === 'admin' && <Link href="/admin" className={`nav-link ${location === '/admin' || location === '/moderation' ? 'active' : ''}`}><ShieldCheck size={14} className="inline mr-1" /> Administration</Link>}
              <span className="auth-header-email" title={user.email}>{user.email}</span>
              <button className="btn btn-light auth-header-button" type="button" onClick={signOut} aria-label="Se déconnecter" title="Se déconnecter">
                <LogOut size={15} /><span className="max-sm:hidden">Déconnexion</span>
              </button>
            </div>
          ) : (
            <>
              <Link href="/connexion" className="btn btn-light auth-header-button" aria-label="Connexion">
                <LogIn size={15} /><span className="max-sm:hidden">Connexion</span>
              </Link>
              <Link href="/inscription" className="btn btn-primary auth-header-button" aria-label="Créer un compte">
                <UserPlus size={15} /><span className="max-sm:hidden">Créer un compte</span>
              </Link>
            </>
          ))}
        </nav>
      </div>
      {signOutError && <span className="sr-only" role="alert">{signOutError}</span>}
      <span className="sr-only" data-testid="status-api">{health.isError ? 'Service indisponible' : health.data?.status || 'Vérification du service'}</span>
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container-wide footer-inner">
        <div><Brand /><p>Un marché immobilier plus lisible, quartier par quartier.</p></div>
        <div className="flex items-center gap-6">
          <Link href="/estimation">Estimation indicative</Link>
          <Link href="/publier">Publier une annonce</Link>
        </div>
        <p className="mono">GOMA · NORD-KIVU · RDC</p>
      </div>
    </footer>
  );
}

function ImageView({ src, title, mediaType = 'image', controls = false }: {
  src?: string;
  title: string;
  mediaType?: 'image' | 'video';
  controls?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? (
    mediaType === 'video' ? (
      <video src={src} aria-label={title} controls={controls} muted={!controls} playsInline onError={() => setFailed(true)} />
    ) : (
      <img src={src} alt={title} onError={() => setFailed(true)} />
    )
  ) : (
    <div className="image-placeholder" aria-label={`Illustration de ${title}`}><Building2 size={52} strokeWidth={1.1} /></div>
  );
}

function ListingCard({ property, index = 0 }: { property: Property; index?: number }) {
  return (
    <article className="property-card fade-in" style={{ animationDelay: `${index * 65}ms` }} data-testid={`card-annonce-${property.id}`}>
      <Link href={`/annonce/${property.id}`} className="property-image" aria-label={`Voir ${property.title}`}>
        <ImageView
          src={property.media?.[0]?.url ?? property.imageUrl}
          title={property.title}
          mediaType={property.media?.[0]?.mediaType}
        />
        <span className="image-chip">{transactionLabels[property.transactionType]}</span>
        {property.isDemo && <span className="demo-chip">Annonce démo</span>}
      </Link>
      <div className="property-body">
        <div className="property-price">{formatUsd(property.priceUsd)} <small>{property.transactionType === 'rent' ? '/ mois' : ''}</small></div>
        <Link href={`/annonce/${property.id}`} className="property-title">{property.title}</Link>
        <div className="property-location"><MapPin size={13} /> {property.neighborhood}{property.address ? ` · ${property.address}` : ''}</div>
        <div className="property-meta">
          <span><LandPlot size={14} /> {property.areaSqm} m²</span>
          {property.bedrooms != null && <span><BedDouble size={14} /> {property.bedrooms} ch.</span>}
          <span>{categoryLabels[property.category]}</span>
        </div>
      </div>
    </article>
  );
}

function HomePage() {
  const [heroSlide, setHeroSlide] = useState<{ current: number; previous: number | null }>({
    current: 0,
    previous: null,
  });
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [transaction, setTransaction] = useState<'all' | TransactionType>('all');
  const [category, setCategory] = useState<'all' | PropertyCategory>('all');
  const [neighborhood, setNeighborhood] = useState('all');
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [positionAccuracy, setPositionAccuracy] = useState<number | null>(null);
  const [radiusKm, setRadiusKm] = useState(5);
  const [locating, setLocating] = useState(false);
  const [followingLocation, setFollowingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const positionWatchId = useRef<number | null>(null);
  const bestPositionRef = useRef<{ latitude: number; longitude: number; accuracy: number } | null>(null);
  const params = useMemo(() => ({
    search: search || undefined,
    transactionType: transaction === 'all' ? undefined : transaction,
    category: category === 'all' ? undefined : category,
    neighborhood: neighborhood === 'all' ? undefined : neighborhood,
    latitude: coordinates?.latitude,
    longitude: coordinates?.longitude,
    radiusKm: coordinates ? radiusKm : undefined,
  }), [search, transaction, category, neighborhood, coordinates, radiusKm]);
  const propertiesQuery = useListProperties(params, { query: { queryKey: getListPropertiesQueryKey(params) } });
  const summaryQuery = useGetDashboardSummary({ query: { queryKey: getGetDashboardSummaryQueryKey() } });
  const properties = propertiesQuery.data ?? [];
  const mapProperties: MapProperty[] = properties.map(({ id, title, neighborhood, address, latitude, longitude }) => ({
    id,
    title,
    neighborhood,
    address,
    latitude,
    longitude,
  }));
  const neighborhoods = summaryQuery.data?.neighborhoods ?? [];
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const intervalId = window.setInterval(() => {
      setHeroSlide(({ current }) => ({
        current: (current + 1) % homeHeroImages.length,
        previous: current,
      }));
    }, 6500);
    return () => window.clearInterval(intervalId);
  }, []);
  useEffect(() => {
    if (heroSlide.previous === null) return;
    const timeoutId = window.setTimeout(() => {
      setHeroSlide(current => ({ ...current, previous: null }));
    }, 1400);
    return () => window.clearTimeout(timeoutId);
  }, [heroSlide.current, heroSlide.previous]);
  useEffect(() => () => {
    if (positionWatchId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(positionWatchId.current);
    }
  }, []);
  const stopFollowingLocation = () => {
    if (positionWatchId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(positionWatchId.current);
      positionWatchId.current = null;
    }
    setFollowingLocation(false);
    setLocating(false);
    setCoordinates(null);
    setPositionAccuracy(null);
    bestPositionRef.current = null;
    setLocationMessage('Suivi de la position arrêté.');
  };
  const locateNearby = () => {
    if (!navigator.geolocation) {
      setLocationMessage('La géolocalisation n’est pas disponible sur cet appareil.');
      return;
    }
    setLocating(true);
    setLocationMessage('Recherche du meilleur signal GPS…');
    bestPositionRef.current = null;
    positionWatchId.current = navigator.geolocation.watchPosition(
      (position) => {
        const accuracy = Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : 1000;
        const currentBest = bestPositionRef.current;
        if (currentBest && accuracy >= currentBest.accuracy) return;

        const nextPosition = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy,
        };
        bestPositionRef.current = nextPosition;
        setCoordinates({ latitude: nextPosition.latitude, longitude: nextPosition.longitude });
        setPositionAccuracy(accuracy);
        setLocating(false);
        setFollowingLocation(true);
        setLocationMessage(accuracy <= 50
          ? 'Position GPS précise obtenue.'
          : accuracy <= 150
            ? 'Position améliorée, précision moyenne.'
            : 'Position approximative. Déplacez-vous à l’extérieur pour améliorer le GPS.');
      },
      (error) => {
        if (positionWatchId.current !== null) {
          navigator.geolocation.clearWatch(positionWatchId.current);
          positionWatchId.current = null;
        }
        setLocating(false);
        setFollowingLocation(false);
        setCoordinates(null);
        setPositionAccuracy(null);
        bestPositionRef.current = null;
        setLocationMessage(
          error.code === error.PERMISSION_DENIED
            ? 'Autorisez la position dans votre navigateur pour trouver les biens proches.'
            : 'Impossible de déterminer votre position. Réessayez ou choisissez un quartier.',
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  };
  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearch(searchDraft.trim());
  };
  return (
    <>
      <section className="hero app-home-hero">
        <div className="hero-background" aria-hidden="true">
          {heroSlide.previous !== null && (
            <img className="hero-background-image" src={homeHeroImages[heroSlide.previous]} alt="" />
          )}
          <img className="hero-background-image is-visible" src={homeHeroImages[heroSlide.current]} alt="" />
        </div>
        <div className="hero-inner">
          <h1>Découvrez des biens sûrs et à un bon prix</h1>
          <p>Explorez des maisons, appartements et terrains à Goma.</p>
          <form className="hero-search" onSubmit={submitSearch}>
            <Search size={18} className="ml-3 text-black" />
            <input aria-label="Rechercher une annonce ou un quartier" data-testid="input-recherche" value={searchDraft} onChange={e => setSearchDraft(e.target.value)} placeholder="Quartier, adresse, type de bien…" />
            <button className="btn btn-primary" type="submit" data-testid="button-rechercher">Rechercher <ArrowRight size={15} /></button>
          </form>
          <div className="home-categories" aria-label="Catégories de biens">
            {([
              ['all', 'Tout', Compass],
              ['house', 'Maison', House],
              ['apartment', 'Appartement', Building2],
              ['land', 'Terrain', LandPlot],
              ['commercial', 'Local', Building2],
            ] as const).map(([value, label, Icon]) => (
              <button
                className={`home-category ${category === value ? 'active' : ''}`}
                key={value}
                type="button"
                aria-pressed={category === value}
                onClick={() => setCategory(value)}
              >
                <span><Icon size={19} strokeWidth={1.8} /></span>
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>
      <main className="container-wide main-content app-home-content">
        <div className="section-head">
          <div><div className="eyebrow text-black">Sélection pour vous</div><h2>Biens recommandés</h2></div>
          <span className="status-note"><span className="status-dot" /> {propertiesQuery.isLoading ? 'Mise à jour des annonces…' : `${properties.length} résultat${properties.length > 1 ? 's' : ''}`}</span>
        </div>
        <div className="listing-layout">
          <aside className="filters" aria-label="Filtres des annonces">
            <div className="filter-group">
              <div className="filter-title">Transaction</div>
              {([['all', 'Tout voir'], ['sale', 'À vendre'], ['rent', 'À louer']] as const).map(([value, label]) => (
                <label className="filter-option" key={value}><input type="radio" name="transaction" checked={transaction === value} onChange={() => setTransaction(value)} data-testid={`filter-transaction-${value}`} />{label}</label>
              ))}
            </div>
            <div className="filter-group">
              <div className="filter-title">Type de bien</div>
              <select className="filter-select" value={category} onChange={e => setCategory(e.target.value as typeof category)} aria-label="Filtrer par type" data-testid="filter-category">
                <option value="all">Tous les types</option>
                <option value="house">Maison</option><option value="apartment">Appartement</option><option value="land">Terrain</option><option value="commercial">Local commercial</option>
              </select>
            </div>
            <div className="filter-group">
              <div className="filter-title">Quartier</div>
              <select className="filter-select" value={neighborhood} onChange={e => setNeighborhood(e.target.value)} aria-label="Filtrer par quartier" data-testid="filter-neighborhood">
                <option value="all">Tous les quartiers</option>
                {['Goma', 'Karisimbi', 'Autres'].map(commune => {
                  const options = neighborhoods.filter(item => item.commune === commune);
                  return options.length > 0 ? (
                    <optgroup label={commune === 'Autres' ? 'Autres quartiers' : `Commune de ${commune}`} key={commune}>
                      {options.map(item => <option value={item.name} key={item.name}>{item.name} ({item.count})</option>)}
                    </optgroup>
                  ) : null;
                })}
              </select>
            </div>
            <div className="filter-group">
              <div className="filter-title">Recherche géolocalisée</div>
              <button
                type="button"
                className="btn btn-light location-button"
                onClick={followingLocation || coordinates ? stopFollowingLocation : locateNearby}
                disabled={locating}
                aria-label={followingLocation || coordinates ? 'Arrêter le suivi de ma position' : 'Suivre ma position et chercher les biens proches'}
                data-testid="button-autour-de-moi"
              >
                <LocateFixed size={15} />
                {locating ? 'Localisation…' : followingLocation ? 'Arrêter le suivi' : coordinates ? 'Suivre à nouveau' : 'Suivre ma position'}
              </button>
              {coordinates && (
                <label className="geo-radius-label">
                  Rayon de recherche
                  <select className="filter-select" value={radiusKm} onChange={e => setRadiusKm(Number(e.target.value))} aria-label="Rayon autour de ma position">
                    <option value={1}>1 km</option>
                    <option value={5}>5 km</option>
                    <option value={10}>10 km</option>
                    <option value={20}>20 km</option>
                  </select>
                </label>
              )}
              {locationMessage && <p className="geo-message" role="status">{locationMessage}</p>}
              {coordinates && (
                <p className="geo-message" role="status">
                  Position suivie · précision estimée ±{Math.round(positionAccuracy ?? 0)} m
                  {(positionAccuracy ?? 0) <= 50 ? ' · haute précision' : (positionAccuracy ?? 0) <= 150 ? ' · précision moyenne' : ' · faible précision'}
                  {' · annonces dans un rayon de '}{radiusKm} km.
                </p>
              )}
            </div>
          </aside>
          <div className="listing-results">
            <div className="cards-grid" aria-live="polite">
              {propertiesQuery.isLoading && Array.from({ length: 4 }, (_, i) => <div className="property-card" key={i}><div className="property-image skeleton" /><div className="property-body"><div className="h-5 w-1/3 skeleton rounded" /><div className="h-5 w-3/4 skeleton rounded mt-3" /><div className="h-3 w-1/2 skeleton rounded mt-3" /></div></div>)}
              {propertiesQuery.isError && <div className="empty-state"><CircleAlert size={28} /><h3>Les annonces ne répondent pas</h3><p>Impossible de charger le marché pour le moment.</p><button className="btn btn-light mt-3" onClick={() => propertiesQuery.refetch()} data-testid="button-reessayer">Réessayer</button></div>}
              {!propertiesQuery.isLoading && !propertiesQuery.isError && properties.map((property, i) => <ListingCard key={property.id} property={property} index={i} />)}
              {!propertiesQuery.isLoading && !propertiesQuery.isError && properties.length === 0 && <div className="empty-state"><Compass size={30} /><h3>Aucune annonce dans cette sélection</h3><p>Essayez un autre quartier ou élargissez vos critères.</p><button className="btn btn-light mt-3" onClick={() => { setSearch(''); setSearchDraft(''); setTransaction('all'); setCategory('all'); setNeighborhood('all'); stopFollowingLocation(); setRadiusKm(5); setLocationMessage(''); }} data-testid="button-effacer-filtres">Effacer les filtres</button></div>}
            </div>
            {properties.length > 0 && (
              <section className="listing-map-section" aria-label="Localisation des annonces">
                <div className="listing-map-heading">
                  <div><h3>Localisation des biens</h3><p>Consultez les annonces et votre position directement sur la carte.</p></div>
                </div>
                <Suspense fallback={<div className="property-map map-loading" role="status">Chargement de la carte…</div>}>
                  <PropertyMap
                    properties={mapProperties}
                    userLocation={coordinates ?? undefined}
                    userAccuracy={positionAccuracy ?? undefined}
                    followUser={followingLocation}
                    height={390}
                  />
                </Suspense>
              </section>
            )}
          </div>
        </div>
        <section className="promo-band">
          <div><h3>Une idée du prix, avant de visiter.</h3><p>Obtenez une fourchette indicative à partir des caractéristiques du bien. Ce prototype ne remplace ni une expertise, ni une négociation locale.</p></div>
          <Link href="/estimation" className="btn btn-primary">Estimer un bien <ArrowRight size={15} /></Link>
        </section>
      </main>
    </>
  );
}

function DetailRoute() {
  const [, params] = useRoute('/annonce/:id');
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const propertyId = Number(params?.id);
  const propertyQuery = useGetProperty(propertyId, { query: { enabled: Number.isFinite(propertyId) && propertyId > 0, queryKey: getGetPropertyQueryKey(propertyId) } });
  const inquiry = useCreateInquiry();
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const submitInquiry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    if (property?.isDemo) {
      try {
        await inquiry.mutateAsync({
          data: { propertyId, name: name.trim(), phone: phone.trim(), message: message.trim() },
        });
        setSent(true);
      } catch (sendError) {
        console.error('La demande de démonstration a échoué.', sendError);
        setFormError(`Votre demande n’a pas pu être enregistrée. ${sendError instanceof Error ? sendError.message : 'Veuillez réessayer.'}`);
      }
      return;
    }
    if (!user) {
      navigate('/connexion');
      return;
    }
    if (!supabase) {
      setFormError('La messagerie nécessite une connexion à Supabase.');
      return;
    }
    if (property?.isDemo) {
      setFormError('Cette annonce de démonstration ne permet pas de démarrer une conversation.');
      return;
    }
    if (property?.ownerId === user.id) {
      setFormError('Vous ne pouvez pas démarrer une conversation avec vous-même.');
      return;
    }
    setSending(true);
    try {
      const { data, error } = await supabase.rpc('create_property_conversation', {
        p_property_id: propertyId,
        p_message: message.trim(),
      });
      if (error) throw error;
      const conversationId = Number(data);
      if (!Number.isSafeInteger(conversationId) || conversationId < 1) {
        throw new Error('La conversation a été créée sans identifiant valide.');
      }
      navigate(`/messagerie/${conversationId}`);
    } catch (sendError) {
      console.error('La demande de mise en relation a échoué.', sendError);
      setFormError(`Votre demande n’a pas pu être envoyée. ${sendError instanceof Error ? sendError.message : 'Veuillez réessayer.'}`);
    } finally {
      setSending(false);
    }
  };
  const property = propertyQuery.data;
  if (propertyQuery.isLoading) return <main className="container-wide py-20"><div className="h-8 w-2/3 skeleton rounded" /><div className="h-[350px] skeleton rounded mt-8" /><div className="loading-row">Chargement de l’annonce…</div></main>;
  if (propertyQuery.isError || !property) return <main className="container-wide py-24"><div className="empty-state"><CircleAlert size={28} /><h3>Cette annonce est introuvable</h3><p>Elle a peut-être été retirée ou le lien est incomplet.</p><Link href="/" className="btn btn-primary mt-4"><ArrowLeft size={15} /> Retour aux annonces</Link></div></main>;
  return (
    <main className="container-wide">
      <div className="detail-head">
        <div className="breadcrumb"><Link href="/">Annonces</Link><ChevronRight size={13} />{property.neighborhood}</div>
        <div className="eyebrow text-black">{transactionLabels[property.transactionType]} · {categoryLabels[property.category]} {property.isDemo && <span className="demo-chip !static">Annonce démo</span>}</div>
        <h1>{property.title}</h1><div className="property-location"><MapPin size={14} /> {property.neighborhood}{property.address ? ` · ${property.address}` : ''}</div>
      </div>
      <div className="detail-hero">
        <ImageView
          src={property.media?.[0]?.url ?? property.imageUrl}
          title={property.title}
          mediaType={property.media?.[0]?.mediaType}
          controls={property.media?.[0]?.mediaType === 'video'}
        />
        <div className="detail-side-visual">
          {property.media?.[1] ? (
            <ImageView src={property.media[1].url} title={property.title} mediaType={property.media[1].mediaType} controls={property.media[1].mediaType === 'video'} />
          ) : <div className="image-placeholder"><Building2 size={38} /></div>}
          {property.media?.[2] ? (
            <ImageView src={property.media[2].url} title={property.title} mediaType={property.media[2].mediaType} controls={property.media[2].mediaType === 'video'} />
          ) : <div className="image-placeholder"><Waves size={38} /></div>}
        </div>
      </div>
      <section className="detail-map-section" aria-labelledby="detail-map-title">
        <div className="detail-map-heading">
          <div>
            <div className="eyebrow text-black">Carte interactive</div>
            <h2 id="detail-map-title">Localisation du bien</h2>
            <p>{property.neighborhood}{property.address ? ` · ${property.address}` : ''}</p>
            {isWithinGoma(property.latitude, property.longitude)
              ? <p>Coordonnées : {property.latitude.toFixed(6)}, {property.longitude.toFixed(6)}</p>
              : (
                <p className="error-message" role="alert">
                  Les coordonnées enregistrées sont hors de la zone de Goma. Le repère est masqué jusqu’à correction de l’annonce.
                  {property.ownerId === user?.id && <> <Link href={`/modifier/${property.id}`} className="inline-link">Corriger le repère</Link></>}
                </p>
              )}
          </div>
        </div>
        <Suspense fallback={<div className="property-map map-loading" role="status">Chargement de la carte…</div>}>
          <PropertyMap
            properties={[{
              id: property.id,
              title: property.title,
              neighborhood: property.neighborhood,
              address: property.address,
              latitude: property.latitude,
              longitude: property.longitude,
            }]}
            center={{ latitude: property.latitude, longitude: property.longitude }}
            height={360}
          />
        </Suspense>
      </section>
      <div className="detail-content">
        <section className="detail-description">
          <div className="flex items-end justify-between gap-4"><h2>À propos de ce bien</h2><span className="status-note"><MapPin size={13} /> Goma, RDC</span></div>
          <div className="feature-list">
            <div className="feature">Surface<strong>{property.areaSqm} m²</strong></div>
            <div className="feature">Type de bien<strong>{categoryLabels[property.category]}</strong></div>
            <div className="feature">Chambres<strong>{property.bedrooms ?? 'Non précisé'}</strong></div>
            <div className="feature">Salles de bain<strong>{property.bathrooms ?? 'Non précisé'}</strong></div>
          </div>
          <div className="document-status-note" data-testid="annonce-statut-documents">
            <BadgeCheck size={17} />
            <span>Documents du bien<strong>{property.documentStatus ? documentStatusLabels[property.documentStatus] : 'Statut non renseigné'}</strong><small>Statut déclaré par l’annonceur, non vérifié par Goma Immo.</small></span>
          </div>
          <h2>Description</h2><p>{property.description}</p>
          <div className="notice mt-7"><strong>À savoir</strong><br />Les informations de cette annonce sont fournies par son auteur. Vérifiez les détails, les documents et les conditions sur place avant toute décision.</div>
          {property.isDemo && <p className="status-note mt-5"><ShieldAlert size={15} /> Annonce de démonstration : les informations et coordonnées peuvent être fictives.</p>}
        </section>
        <aside className="contact-card">
          <div className="property-price">{formatUsd(property.priceUsd)} <small>{property.transactionType === 'rent' ? '/ mois' : ''}</small></div>
          <div className="property-location mt-2"><MapPin size={13} /> {property.neighborhood}</div>
          <h3>{property.transactionType === 'sale' ? 'Vous souhaitez acheter ce bien ?' : 'Vous souhaitez louer ce bien ?'}</h3>
          <p className="contact-person">Échangez directement avec {property.contactName} au sujet de cette annonce.</p>
          {property.isDemo && sent ? (
            <div className="success-box" data-testid="success-demande"><ShieldAlert size={16} className="inline mr-2" />Demande enregistrée pour la démonstration locale ; elle n’est pas transmise à un propriétaire.</div>
          ) : property.isDemo ? (
            <form onSubmit={submitInquiry}>
              <div className="field"><label htmlFor="contact-name">Votre nom</label><input id="contact-name" className="field-input" value={name} onChange={e => setName(e.target.value)} required minLength={2} data-testid="input-contact-nom" /></div>
              <div className="field"><label htmlFor="contact-phone">Téléphone</label><input id="contact-phone" className="field-input" type="tel" value={phone} onChange={e => setPhone(e.target.value)} required minLength={7} placeholder="+243…" data-testid="input-contact-telephone" /></div>
              <div className="field"><label htmlFor="contact-message">Votre message</label><textarea id="contact-message" className="field-textarea" value={message} onChange={e => setMessage(e.target.value)} required minLength={5} maxLength={1000} placeholder="Bonjour, je souhaite en savoir plus…" data-testid="input-contact-message" /></div>
              {formError && <p className="error-message" role="alert">{formError}</p>}
              <button className="btn btn-primary" type="submit" disabled={inquiry.isPending} data-testid="button-envoyer-demande">{inquiry.isPending ? 'Enregistrement…' : `${property.transactionType === 'sale' ? 'Acheter' : 'Louer'} ce bien`} <Send size={15} /></button>
            </form>
          ) : !user ? (
            <Link href="/connexion" className="btn btn-primary" data-testid="button-envoyer-demande">
              Se connecter pour {property.transactionType === 'sale' ? 'acheter' : 'louer'} <ArrowRight size={15} />
            </Link>
          ) : !supabase ? (
            <p className="notice" role="status">La messagerie nécessite une connexion à Supabase.</p>
          ) : !property.ownerId ? (
            <p className="notice" role="status">Cette annonce historique n’est pas associée à un compte propriétaire dans la messagerie. Utilisez les coordonnées affichées pour contacter l’annonceur.</p>
          ) : property.ownerId === user.id ? (
            <p className="notice" role="status">Vous êtes propriétaire de cette annonce.</p>
          ) : (
            <form onSubmit={submitInquiry}>
              <div className="field">
                <label htmlFor="contact-message">Votre message à l’annonceur</label>
                <textarea id="contact-message" className="field-textarea" value={message} onChange={e => setMessage(e.target.value)} required minLength={1} maxLength={2000} placeholder={property.transactionType === 'sale' ? 'Bonjour, je souhaite acheter ce bien…' : 'Bonjour, je souhaite louer ce bien…'} data-testid="input-contact-message" />
              </div>
              {formError && <p className="error-message" role="alert">{formError}</p>}
              <button className="btn btn-primary" type="submit" disabled={sending} data-testid="button-envoyer-demande">
                {sending ? 'Envoi en cours…' : property.transactionType === 'sale' ? 'Contacter pour acheter' : 'Contacter pour louer'} <Send size={15} />
              </button>
            </form>
          )}
          {!property.isDemo && !user && <p className="status-note mt-3">Connectez-vous pour contacter l’annonceur dans la messagerie sécurisée.</p>}
          {!property.isDemo && property.contactPhone && (
            <div className="contact-options">
              <div className="contact-phone"><span>Téléphone</span><strong>{property.contactPhone}</strong></div>
              <div className="contact-actions">
                <a className="btn btn-light" href={`tel:${property.contactPhone}`} data-testid="link-appeler"><Phone size={15} /> Appeler</a>
                <a
                  className="btn btn-primary"
                  href={`https://wa.me/${getWhatsAppNumber(property.contactPhone)}?text=${encodeURIComponent(`Bonjour ${property.contactName}, je suis intéressé(e) par votre annonce « ${property.title} ».`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="link-whatsapp"
                ><MessageCircle size={15} /> WhatsApp</a>
              </div>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}

function EstimationPage() {
  const estimate = useEstimatePropertyValue();
  const [result, setResult] = useState<ValuationResult | null>(null);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    const input: ValuationInput = {
      category: form.get('category') as PropertyCategory,
      transactionType: form.get('transactionType') as TransactionType,
      neighborhood: String(form.get('neighborhood')).trim(),
      areaSqm: Number(form.get('areaSqm')),
      bedrooms: form.get('bedrooms') ? Number(form.get('bedrooms')) : null,
      bathrooms: form.get('bathrooms') ? Number(form.get('bathrooms')) : null,
    };
    try { setResult(await estimate.mutateAsync({ data: input })); }
    catch (caught) {
      setError(caught instanceof InsufficientComparableDataError
        ? caught.message
        : caught instanceof Error
          ? caught.message
          : 'L’estimation est momentanément indisponible. Vérifiez les informations puis réessayez.');
    }
  };
  return (
    <main className="container-wide">
      <section className="page-intro">
        <div className="eyebrow"><Sparkles size={14} /> Repère indicatif</div>
        <h1>Une première fourchette.<br />Pas une promesse.</h1>
        <p>Renseignez les caractéristiques du bien pour obtenir une fourchette calculée à partir des annonces comparables publiées et approuvées sur Goma Immo. Le résultat ne constitue pas une expertise immobilière.</p>
      </section>
      <div className="form-layout">
        <section className="form-panel">
          <h2>Décrivez le bien</h2>
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field"><label htmlFor="val-category">Type de bien</label><select id="val-category" className="field-select" name="category" required defaultValue="house" data-testid="input-estimation-type"><option value="house">Maison</option><option value="apartment">Appartement</option><option value="land">Terrain</option><option value="commercial">Local commercial</option></select></div>
              <div className="field"><label htmlFor="val-transaction">Votre projet</label><select id="val-transaction" className="field-select" name="transactionType" required defaultValue="sale"><option value="sale">Achat / vente</option><option value="rent">Location</option></select></div>
              <div className="field"><label htmlFor="val-neighborhood">Quartier à Goma</label><input id="val-neighborhood" className="field-input" name="neighborhood" required minLength={2} placeholder="Ex. Himbi" data-testid="input-estimation-quartier" /></div>
              <div className="field"><label htmlFor="val-area">Surface (m²)</label><input id="val-area" className="field-input" name="areaSqm" type="number" min="1" step="any" required placeholder="Ex. 120" data-testid="input-estimation-surface" /></div>
              <div className="field"><label htmlFor="val-bedrooms">Chambres</label><input id="val-bedrooms" className="field-input" name="bedrooms" type="number" min="0" placeholder="Facultatif" /></div>
              <div className="field"><label htmlFor="val-bathrooms">Salles de bain</label><input id="val-bathrooms" className="field-input" name="bathrooms" type="number" min="0" placeholder="Facultatif" /></div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={estimate.isPending} data-testid="button-calculer-estimation">{estimate.isPending ? 'Calcul en cours…' : 'Afficher la fourchette'} <ArrowRight size={15} /></button>
            {error && <p className="error-message" role="alert">{error}</p>}
          </form>
          {result && <div className="estimate-result" aria-live="polite" data-testid="resultat-estimation">
            <div className="eyebrow text-black">Indication de prix · USD</div>
            <strong>{formatUsd(result.midpointUsd)}</strong>
            <div className="range"><span>Bas : {formatUsd(result.estimateLowUsd)}</span><span>Haut : {formatUsd(result.estimateHighUsd)}</span></div>
            <p>Fourchette indicative : {formatUsd(result.estimateLowUsd)} à {formatUsd(result.estimateHighUsd)}. Comparables : {result.comparableCount}. Niveau : {result.confidence === 'low' ? 'faible' : result.confidence === 'medium' ? 'moyen' : 'élevé'}.</p>
            <p><strong className="text-black">Méthode :</strong> {result.method}</p>
            {result.aiCommentary && <p><strong className="text-black">Analyse IA Groq :</strong> {result.aiCommentary}</p>}
            <p className="mb-0"><strong className="text-black">Limites :</strong> {result.disclaimer}</p>
          </div>}
        </section>
        <aside className="form-aside">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-[#e5e5e5] text-black"><ShieldAlert size={19} /></div>
          <h3>Un repère, jamais une valeur certifiée.</h3>
          <p>La base KNN compare le bien aux annonces publiées et approuvées. Si Groq est activé pour un compte connecté, son ajustement reste limité à ±10 % de cette base; l’IA n’invente pas de comparables.</p>
          <ul><li>La fiabilité dépend du nombre et de la qualité des annonces comparables.</li><li>L’état, les titres, l’accès et la négociation ne sont pas évalués.</li><li>Faites vérifier le bien localement avant toute décision.</li></ul>
          <div className="notice mt-5">La fourchette est affichée en dollars américains (USD) et ne garantit pas le prix de vente ou de location.</div>
        </aside>
      </div>
    </main>
  );
}

const acceptedMediaTypes = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime',
]);

type ManagedProperty = Property & {
  moderationStatus: 'pending' | 'approved' | 'rejected';
  moderationNote: string | null;
  listingStatus: 'draft' | 'published' | 'paused' | 'closed';
  ownerId: string | null;
  createdAt: string;
};

function getMediaValidationError(files: File[], existingCount: number) {
  if (existingCount + files.length > 10) return 'Une annonce peut contenir au maximum 10 photos ou vidéos.';
  for (const file of files) {
    if (!acceptedMediaTypes.has(file.type)) return `Le format « ${file.name} » n’est pas accepté.`;
    const maxSize = file.type.startsWith('video/') ? 100 : 15;
    if (file.size > maxSize * 1024 * 1024) return `« ${file.name} » dépasse la limite de ${maxSize} Mo.`;
  }
  return '';
}

async function loadSignedMedia(propertyIds: number[]) {
  if (!supabase || propertyIds.length === 0) return new Map<number, PropertyMedia[]>();
  const { data, error } = await supabase
    .from('property_media')
    .select('id, property_id, storage_path, media_type, mime_type')
    .in('property_id', propertyIds)
    .order('created_at');
  if (error) throw error;

  const byProperty = new Map<number, PropertyMedia[]>();
  for (const item of data ?? []) {
    const { data: signed, error: signedError } = await supabase.storage
      .from('property-media')
      .createSignedUrl(item.storage_path, 3600);
    if (signedError) throw signedError;
    const propertyId = Number(item.property_id);
    const media: PropertyMedia = {
      id: item.id,
      url: signed.signedUrl,
      mediaType: item.media_type,
      mimeType: item.mime_type,
      storagePath: item.storage_path,
    };
    byProperty.set(propertyId, [...(byProperty.get(propertyId) ?? []), media]);
  }
  return byProperty;
}

function mapManagedProperty(row: Record<string, unknown>, media: PropertyMedia[]): ManagedProperty {
  return {
    id: Number(row.id),
    title: String(row.title),
    description: String(row.description),
    category: row.category as PropertyCategory,
    transactionType: row.transaction_type as TransactionType,
    priceUsd: Number(row.price_usd),
    neighborhood: String(row.neighborhood),
    address: String(row.address ?? ''),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    areaSqm: Number(row.area_sqm),
    bedrooms: row.bedrooms == null ? null : Number(row.bedrooms),
    bathrooms: row.bathrooms == null ? null : Number(row.bathrooms),
    imageUrl: media.find((item) => item.mediaType === 'image')?.url ?? String(row.image_url ?? ''),
    contactName: String(row.contact_name),
    contactPhone: String(row.contact_phone),
    isDemo: Boolean(row.is_demo),
    documentStatus: row.document_status === 'complete_certified' || row.document_status === 'partially_available'
      ? row.document_status
      : null,
    media,
    moderationStatus: row.moderation_status as ManagedProperty['moderationStatus'],
    moderationNote: typeof row.moderation_note === 'string' ? row.moderation_note : null,
    listingStatus: row.status as ManagedProperty['listingStatus'],
    ownerId: typeof row.owner_id === 'string' ? row.owner_id : null,
    createdAt: String(row.created_at ?? ''),
  };
}

async function fetchManagedProperties(ownerId?: string, pendingOnly = false) {
  if (!supabase) return [];
  let query = supabase.from('properties').select('*').order('created_at', { ascending: false });
  if (ownerId) query = query.eq('owner_id', ownerId);
  if (pendingOnly) query = query.eq('moderation_status', 'pending');
  const { data, error } = await query;
  if (error) throw error;
  const rows = data ?? [];
  const mediaByProperty = await loadSignedMedia(rows.map((row) => Number(row.id)));
  return rows.map((row) => mapManagedProperty(row, mediaByProperty.get(Number(row.id)) ?? []));
}

async function uploadPropertyMedia(propertyId: number, userId: string, files: File[]) {
  if (!supabase) throw new Error('Supabase n’est pas configuré.');
  const uploadedPaths: string[] = [];
  try {
    for (const file of files) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${userId}/${propertyId}/${createUuid()}-${safeName}`;
      const { error } = await supabase.storage
        .from('property-media')
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      uploadedPaths.push(path);
    }

    if (uploadedPaths.length > 0) {
      const records = files.map((file, index) => ({
        property_id: propertyId,
        storage_path: uploadedPaths[index],
        media_type: file.type.startsWith('video/') ? 'video' : 'image',
        mime_type: file.type,
      }));
      const { error } = await supabase.from('property_media').insert(records);
      if (error) throw error;
    }
  } catch (uploadError) {
    if (uploadedPaths.length > 0) {
      const { error: cleanupError } = await supabase.storage.from('property-media').remove(uploadedPaths);
      if (cleanupError) console.error('Le nettoyage des fichiers téléversés a échoué.', cleanupError);
    }
    throw uploadError;
  }
}

async function deletePropertyMedia(propertyId: number, media: PropertyMedia[]) {
  if (!supabase || media.length === 0) return;
  const { error: storageError } = await supabase.storage
    .from('property-media')
    .remove(media.map((item) => item.storagePath));
  if (storageError) throw storageError;
  const { error } = await supabase
    .from('property_media')
    .delete()
    .eq('property_id', propertyId)
    .in('id', media.map((item) => item.id));
  if (error) throw error;
}

interface NeighborhoodOption {
  id: number;
  name: string;
  communeId: number;
  commune: string;
}

interface AvenueOption {
  id: number;
  name: string;
  neighborhoodId: number;
}

interface GeocodedLocation {
  latitude: number;
  longitude: number;
  label: string;
  approximate: boolean;
  manuallySelected?: boolean;
  deviceLocation?: boolean;
  accuracy?: number;
}

const pendingGeocodes = new Map<string, Promise<GeocodedLocation>>();

class LocationNotFoundError extends Error {}

function buildPropertyLocationQuery(
  address: string,
  avenue: string,
  neighborhood: string,
  commune: string,
) {
  return [
    address.trim(),
    avenue ? `Avenue ${avenue}` : '',
    neighborhood.trim(),
    commune.trim(),
    'Goma',
    'Nord-Kivu',
    'République démocratique du Congo',
  ].filter(Boolean).join(', ');
}

function buildNeighborhoodLocationQuery(neighborhood: string, commune: string) {
  return [neighborhood.trim(), commune.trim(), 'Goma', 'Nord-Kivu', 'République démocratique du Congo']
    .filter(Boolean)
    .join(', ');
}

function buildDescriptionLocationQuery(
  description: string,
  avenue: string,
  neighborhood: string,
  commune: string,
) {
  const locationClue = description
    .split(/[;,\n.!?]/)
    .map((part) => part.trim())
    .find((part) => /avenue|route|rue|boulevard|quartier|près|proche|côté|cote|face|derrière|derriere|croisement|intersection|rond[- ]point|marché|marche|école|ecole|église|eglise|hôpital|hopital|station|université|universite|port|lac/i.test(part))
    ?.slice(0, 160);
  if (!locationClue) return '';

  return [
    locationClue,
    avenue ? `Avenue ${avenue}` : '',
    neighborhood.trim(),
    commune.trim(),
    'Goma',
    'Nord-Kivu',
    'République démocratique du Congo',
  ].filter(Boolean).join(', ');
}

function geocodePropertyLocation(
  query: string,
  neighborhoodQuery: string,
  descriptionQuery: string,
): Promise<GeocodedLocation> {
  const cacheKey = `${query}\n${descriptionQuery}\n${neighborhoodQuery}`;
  const pendingRequest = pendingGeocodes.get(cacheKey);
  if (pendingRequest) return pendingRequest;

  const findLocation = async (locationQuery: string): Promise<GeocodedLocation> => {
    const parameters = new URLSearchParams({
      format: 'jsonv2',
      limit: '5',
      addressdetails: '1',
      countrycodes: 'cd',
      viewbox: '29.05,-1.5,29.35,-1.8',
      bounded: '1',
      'accept-language': 'fr',
      q: locationQuery,
    });
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${parameters}`);
    if (!response.ok) {
      throw new Error(`Le service cartographique a répondu avec le statut ${response.status}.`);
    }
    const results: unknown = await response.json();
    if (!Array.isArray(results) || results.length === 0) {
      throw new LocationNotFoundError('Aucun emplacement n’a été trouvé.');
    }
    const matches = results
      .filter((match): match is Record<string, unknown> => typeof match === 'object' && match !== null)
      .map((match) => ({
        record: match,
        latitude: Number(match.lat),
        longitude: Number(match.lon),
      }))
      .filter(({ latitude, longitude }) => isWithinGoma(latitude, longitude));
    if (matches.length === 0) {
      throw new Error('L’emplacement trouvé ne se situe pas dans la région de Goma.');
    }
    const preciseAddressTypes = new Set(['house', 'house_number', 'building', 'entrance']);
    const preciseMatch = matches.find(({ record }) =>
      typeof record.addresstype === 'string' && preciseAddressTypes.has(record.addresstype),
    );
    const match = preciseMatch ?? matches[0];
    return {
      latitude: match.latitude,
      longitude: match.longitude,
      label: typeof match.record.display_name === 'string' ? match.record.display_name : locationQuery,
      approximate: !preciseMatch,
    };
  };
  const request = (async () => {
    let addressResult: GeocodedLocation | null = null;
    try {
      addressResult = await findLocation(query);
    } catch (error) {
      if (!(error instanceof LocationNotFoundError)) {
        throw error;
      }
    }

    if (addressResult && !addressResult.approximate) return addressResult;

    if (descriptionQuery && descriptionQuery !== query) {
      await new Promise((resolve) => window.setTimeout(resolve, 1100));
      try {
        const descriptionResult = await findLocation(descriptionQuery);
        if (!descriptionResult.approximate) return descriptionResult;
        addressResult = descriptionResult;
      } catch (error) {
        if (!(error instanceof LocationNotFoundError)) throw error;
      }
    }

    if (addressResult) return addressResult;
    if (neighborhoodQuery === query || neighborhoodQuery === descriptionQuery) {
      throw new LocationNotFoundError('Aucun emplacement n’a été trouvé.');
    }
    await new Promise((resolve) => window.setTimeout(resolve, 1100));
    const neighborhoodLocation = await findLocation(neighborhoodQuery);
    return { ...neighborhoodLocation, approximate: true };
  })().finally(() => pendingGeocodes.delete(cacheKey));
  pendingGeocodes.set(cacheKey, request);
  return request;
}

function PublishPage() {
  const createProperty = useCreateProperty();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const { user, loading: authLoading, role, roleLoading } = useAuth();
  const [editing, editParams] = useRoute('/modifier/:id');
  const editId = Number(editParams?.id);
  const propertyQuery = useGetProperty(editId, {
    query: { enabled: Boolean(editing && Number.isFinite(editId) && editId > 0) },
  });
  const existingProperty = editing ? propertyQuery.data : undefined;
  const neighborhoodsQuery = useQuery({
    queryKey: ['gomaNeighborhoods'],
    enabled: Boolean(supabase),
    queryFn: async (): Promise<NeighborhoodOption[]> => {
      const client = supabase;
      if (!client) return [];
      const [neighborhoodsResult, communesResult] = await Promise.all([
        client.from('neighborhoods').select('id, name, commune_id').order('sort_order'),
        client.from('communes').select('id, name').order('name'),
      ]);
      if (neighborhoodsResult.error) throw neighborhoodsResult.error;
      if (communesResult.error) throw communesResult.error;
      const communeNames = new Map(
        (communesResult.data ?? []).map((commune) => [Number(commune.id), commune.name]),
      );
      return (neighborhoodsResult.data ?? []).map((neighborhood) => ({
        id: Number(neighborhood.id),
        name: neighborhood.name,
        communeId: Number(neighborhood.commune_id),
        commune: communeNames.get(Number(neighborhood.commune_id)) ?? 'Goma',
      }));
    },
  });
  const neighborhoods = neighborhoodsQuery.data ?? [];
  const [neighborhood, setNeighborhood] = useState('');
  const [neighborhoodId, setNeighborhoodId] = useState<number | null>(null);
  const [avenueId, setAvenueId] = useState<number | null>(null);
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const selectedNeighborhood = neighborhoods.find((item) => item.id === neighborhoodId);
  const avenuesQuery = useQuery({
    queryKey: ['gomaAvenues', neighborhoodId],
    enabled: Boolean(supabase && neighborhoodId),
    queryFn: async (): Promise<AvenueOption[]> => {
      const client = supabase;
      if (!client || neighborhoodId === null) return [];
      const { data, error: avenuesError } = await client
        .from('avenues')
        .select('id, name, neighborhood_id')
        .eq('neighborhood_id', neighborhoodId)
        .order('name');
      if (avenuesError) throw avenuesError;
      return (data ?? []).map((avenue) => ({
        id: Number(avenue.id),
        name: avenue.name,
        neighborhoodId: Number(avenue.neighborhood_id),
      }));
    },
  });
  const avenues = avenuesQuery.data ?? [];
  const selectedAvenue = avenues.find((item) => item.id === avenueId);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [documentStatus, setDocumentStatus] = useState<PropertyDocumentStatus | null>(null);
  const [removedMediaIds, setRemovedMediaIds] = useState<string[]>([]);
  const [geocodedLocation, setGeocodedLocation] = useState<{ query: string; result: GeocodedLocation } | null>(null);
  const manualSelectionQuery = useRef<string | null>(null);
  const phonePositionWatchId = useRef<number | null>(null);
  const phonePositionTimerId = useRef<number | null>(null);
  const bestPhonePositionRef = useRef<{ latitude: number; longitude: number; accuracy: number } | null>(null);
  const [locationError, setLocationError] = useState('');
  const [locating, setLocating] = useState(false);
  const [deviceLocating, setDeviceLocating] = useState(false);
  const locationQuery = useMemo(() => {
    const neighborhoodName = selectedNeighborhood?.name ?? neighborhood;
    return neighborhoodName.trim()
      ? buildPropertyLocationQuery(address, selectedAvenue?.name ?? '', neighborhoodName, selectedNeighborhood?.commune ?? '')
      : '';
  }, [address, neighborhood, selectedAvenue?.name, selectedNeighborhood?.commune, selectedNeighborhood?.name]);
  const neighborhoodFallbackQuery = useMemo(
    () => buildNeighborhoodLocationQuery(
      selectedNeighborhood?.name ?? neighborhood,
      selectedNeighborhood?.commune ?? '',
    ),
    [neighborhood, selectedNeighborhood?.commune, selectedNeighborhood?.name],
  );
  const descriptionLocationQuery = useMemo(
    () => buildDescriptionLocationQuery(
      description,
      selectedAvenue?.name ?? '',
      selectedNeighborhood?.name ?? neighborhood,
      selectedNeighborhood?.commune ?? '',
    ),
    [description, neighborhood, selectedAvenue?.name, selectedNeighborhood?.commune, selectedNeighborhood?.name],
  );
  const locationSearchKey = `${locationQuery}\n${descriptionLocationQuery}`;
  const selectedCoordinates = geocodedLocation?.query === locationSearchKey
    ? { latitude: geocodedLocation.result.latitude, longitude: geocodedLocation.result.longitude }
    : null;
  const retainedMedia = (existingProperty?.media ?? []).filter((item) => !removedMediaIds.includes(item.id));
  const locatePropertyWithPhone = () => {
    setLocationError('');
    if (!window.isSecureContext) {
      setLocationError('La localisation du téléphone exige un site sécurisé en HTTPS.');
      return;
    }
    if (!navigator.geolocation) {
      setLocationError('La géolocalisation n’est pas disponible sur cet appareil.');
      return;
    }

    if (phonePositionWatchId.current !== null) navigator.geolocation.clearWatch(phonePositionWatchId.current);
    if (phonePositionTimerId.current !== null) window.clearTimeout(phonePositionTimerId.current);

    setDeviceLocating(true);
    setLocationError('Recherche du meilleur signal GPS du téléphone…');
    bestPhonePositionRef.current = null;

    phonePositionWatchId.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const accuracy = Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : 1000;
        if (!isWithinGoma(latitude, longitude)) {
          setLocationError('Le GPS indique une position hors de la zone de Goma. Placez-vous sur le bien ou choisissez son point sur la carte.');
          return;
        }

        const currentBest = bestPhonePositionRef.current;
        if (currentBest && accuracy >= currentBest.accuracy) return;

        bestPhonePositionRef.current = { latitude, longitude, accuracy };
        manualSelectionQuery.current = locationSearchKey;
        setGeocodedLocation({
          query: locationSearchKey,
          result: {
            latitude,
            longitude,
            label: 'Position GPS du téléphone',
            approximate: accuracy > 50,
            deviceLocation: true,
            accuracy,
          },
        });
        setLocationError(accuracy <= 50
          ? `Position GPS précise obtenue, précision estimée ±${Math.round(accuracy)} m.`
          : accuracy <= 150
            ? `Position améliorée, précision estimée ±${Math.round(accuracy)} m.`
            : `Position approximative, précision estimée ±${Math.round(accuracy)} m. Déplacez-vous à l’extérieur pour améliorer le GPS.`);
      },
      (error) => {
        if (phonePositionWatchId.current !== null) {
          navigator.geolocation.clearWatch(phonePositionWatchId.current);
          phonePositionWatchId.current = null;
        }
        setDeviceLocating(false);
        setLocationError(
          error.code === error.PERMISSION_DENIED
            ? 'Autorisez la localisation dans les réglages du navigateur pour utiliser le GPS.'
            : error.code === error.POSITION_UNAVAILABLE
              ? 'Le téléphone ne fournit pas de position GPS. Réessayez dehors ou choisissez le point sur la carte.'
              : 'La recherche GPS a expiré. Réessayez ou choisissez le point sur la carte.',
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
    );

    phonePositionTimerId.current = window.setTimeout(() => {
      if (phonePositionWatchId.current !== null) {
        navigator.geolocation.clearWatch(phonePositionWatchId.current);
        phonePositionWatchId.current = null;
      }
      phonePositionTimerId.current = null;
      setDeviceLocating(false);
      if (!bestPhonePositionRef.current) {
        setLocationError('Aucune position GPS fiable n’a été obtenue. Réessayez à l’extérieur ou choisissez le point sur la carte.');
      }
    }, 15000);
  };

  useEffect(() => {
    if (!existingProperty) return;
    setNeighborhood(existingProperty.neighborhood);
    setAddress(existingProperty.address);
    setDescription(existingProperty.description);
    setDocumentStatus(existingProperty.documentStatus ?? null);
    setNeighborhoodId(existingProperty.neighborhoodId ?? null);
    setAvenueId(existingProperty.avenueId ?? null);
  }, [existingProperty]);

  useEffect(() => {
    if (!existingProperty || neighborhoods.length === 0 || existingProperty.neighborhoodId) return;
    const matchedNeighborhood = neighborhoods.find(
      (item) => item.name.localeCompare(existingProperty.neighborhood, undefined, { sensitivity: 'base' }) === 0,
    );
    if (matchedNeighborhood) {
      setNeighborhood(matchedNeighborhood.name);
      setNeighborhoodId(matchedNeighborhood.id);
    }
  }, [existingProperty, neighborhoods]);

  useEffect(() => {
    let active = true;
    setLocating(false);
    if (!locationQuery.trim()) {
      setLocationError('');
      return () => { active = false; };
    }
    const timer = window.setTimeout(() => {
      setLocating(true);
      setLocationError('');
      void geocodePropertyLocation(locationQuery, neighborhoodFallbackQuery, descriptionLocationQuery)
        .then((result) => {
          if (active && manualSelectionQuery.current !== locationSearchKey) {
            setGeocodedLocation({ query: locationSearchKey, result });
          }
        })
        .catch((geocodeError: unknown) => {
          if (active && manualSelectionQuery.current !== locationSearchKey) {
            setLocationError(geocodeError instanceof Error ? geocodeError.message : 'La position n’a pas pu être déterminée.');
          }
        })
        .finally(() => {
          if (active) setLocating(false);
        });
    }, 1200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [descriptionLocationQuery, locationQuery, locationSearchKey, neighborhoodFallbackQuery]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocationError('');
    setError('');
    const form = new FormData(event.currentTarget);
    const bedrooms = form.get('bedrooms');
    const bathrooms = form.get('bathrooms');
    const submittedDocumentStatus = form.get('documentStatus');
    if (submittedDocumentStatus !== 'complete_certified' && submittedDocumentStatus !== 'partially_available') {
      setError('Indiquez le statut des documents du bien.');
      return;
    }
    const selectedDocumentStatus: PropertyDocumentStatus = submittedDocumentStatus === 'complete_certified'
      ? 'complete_certified'
      : 'partially_available';
    const neighborhoodName = selectedNeighborhood?.name ?? neighborhood.trim();
    if (!neighborhoodName) {
      setError('Sélectionnez un quartier répertorié pour localiser le bien.');
      return;
    }
    const query = buildPropertyLocationQuery(
      address,
      selectedAvenue?.name ?? '',
      neighborhoodName,
      selectedNeighborhood?.commune ?? '',
    );
    const descriptionQuery = buildDescriptionLocationQuery(
      description,
      selectedAvenue?.name ?? '',
      neighborhoodName,
      selectedNeighborhood?.commune ?? '',
    );
    const searchKey = `${query}\n${descriptionQuery}`;
    const neighborhoodQuery = buildNeighborhoodLocationQuery(
      neighborhoodName,
      selectedNeighborhood?.commune ?? '',
    );
    if (!query.trim()) {
      setError('Ajoutez un quartier et un repère pour localiser le bien.');
      return;
    }
    let location: GeocodedLocation;
    setLocating(true);
    try {
      location = geocodedLocation?.query === searchKey
        ? geocodedLocation.result
        : await geocodePropertyLocation(query, neighborhoodQuery, descriptionQuery);
      setGeocodedLocation({ query: searchKey, result: location });
    } catch (geocodeError) {
      const message = geocodeError instanceof Error ? geocodeError.message : 'La position n’a pas pu être déterminée.';
      setLocationError(message);
      setError(`L’annonce n’a pas été enregistrée. ${message}`);
      setLocating(false);
      return;
    }
    setLocating(false);
    const data = {
      title: String(form.get('title')).trim(),
      description: String(form.get('description')).trim(),
      category: form.get('category') as PropertyCategory,
      transactionType: form.get('transactionType') as TransactionType,
      priceUsd: Number(form.get('priceUsd')),
      neighborhood: neighborhoodName,
      neighborhoodId: selectedNeighborhood?.id ?? null,
      avenueId: selectedAvenue?.id ?? null,
      address: address.trim(),
      latitude: location.latitude,
      longitude: location.longitude,
      areaSqm: Number(form.get('areaSqm')),
      bedrooms: bedrooms ? Number(bedrooms) : null,
      bathrooms: bathrooms ? Number(bathrooms) : null,
      imageUrl: String(form.get('imageUrl') || '').trim(),
      contactName: String(form.get('contactName')).trim(),
      contactPhone: String(form.get('contactPhone')).trim(),
      documentStatus: selectedDocumentStatus,
    };

    const mediaError = getMediaValidationError(selectedFiles, retainedMedia.length);
    if (isSupabaseConfigured && selectedFiles.length + retainedMedia.length === 0) {
      setError('Ajoutez au moins une photo ou une vidéo à votre annonce.');
      return;
    }
    if (mediaError) {
      setError(mediaError);
      return;
    }

    if (supabase && user) {
      setSaving(true);
      try {
        let propertyId: number;
        if (editing) {
          if (!existingProperty) throw new Error('Cette annonce n’est pas disponible pour votre compte.');
          const { data: updated, error: updateError } = await supabase
            .from('properties')
            .update({
              title: data.title,
              description: data.description,
              category: data.category,
              transaction_type: data.transactionType,
              price_usd: data.priceUsd,
              neighborhood: data.neighborhood,
              neighborhood_id: data.neighborhoodId,
              avenue_id: data.avenueId,
              address: data.address,
              latitude: data.latitude,
              longitude: data.longitude,
              area_sqm: data.areaSqm,
              bedrooms: data.bedrooms,
              bathrooms: data.bathrooms,
              contact_name: data.contactName,
              contact_phone: data.contactPhone,
              document_status: data.documentStatus,
              moderation_status: 'pending',
              moderation_note: null,
              status: 'published',
            })
            .eq('id', editId)
            .eq('owner_id', user.id)
            .select('id')
            .single();
          if (updateError) throw updateError;
          propertyId = Number(updated.id);

          const removals = existingProperty.media?.filter((item) => removedMediaIds.includes(item.id)) ?? [];
          await deletePropertyMedia(propertyId, removals);
        } else {
          const { data: inserted, error: insertError } = await supabase
            .from('properties')
            .insert({
              title: data.title,
              description: data.description,
              category: data.category,
              transaction_type: data.transactionType,
              price_usd: data.priceUsd,
              neighborhood: data.neighborhood,
              neighborhood_id: data.neighborhoodId,
              avenue_id: data.avenueId,
              address: data.address,
              latitude: data.latitude,
              longitude: data.longitude,
              area_sqm: data.areaSqm,
              bedrooms: data.bedrooms,
              bathrooms: data.bathrooms,
              image_url: '',
              contact_name: data.contactName,
              contact_phone: data.contactPhone,
              document_status: data.documentStatus,
              owner_id: user.id,
              moderation_status: 'pending',
              status: 'published',
              is_demo: false,
            })
            .select('id')
            .single();
          if (insertError) throw insertError;
          propertyId = Number(inserted.id);
        }

        try {
          await uploadPropertyMedia(propertyId, user.id, selectedFiles);
        } catch (mediaError) {
          if (!editing) {
            const { data: deleted, error: deleteError } = await supabase
              .from('properties')
              .delete()
              .eq('id', propertyId)
              .eq('owner_id', user.id)
              .select('id')
              .maybeSingle();
            if (deleteError || !deleted) {
              const cleanupMessage = deleteError?.message ?? 'L’annonce n’a pas été supprimée.';
              throw new Error(`L’envoi des médias a échoué et l’annonce créée n’a pas pu être supprimée automatiquement (${cleanupMessage}).`);
            }
          }
          throw mediaError;
        }
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: getListPropertiesQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getGetPropertyQueryKey(propertyId) }),
          queryClient.invalidateQueries({ queryKey: ['myProperties', user.id] }),
        ]);
        setLocation('/mes-annonces');
      } catch (submitError) {
        console.error('La sauvegarde de l’annonce a échoué.', submitError);
        setError(`L’annonce n’a pas pu être enregistrée ou ses médias n’ont pas pu être mis à jour. ${submitError instanceof Error ? submitError.message : 'Veuillez réessayer.'}`);
      } finally {
        setSaving(false);
      }
      return;
    }

    if (editing) {
      setError('Connectez-vous au compte propriétaire pour modifier cette annonce.');
      return;
    }
    try {
      const property = await createProperty.mutateAsync({ data });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListPropertiesQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }),
      ]);
      setLocation(`/annonce/${property.id}`);
    } catch (submitError) {
      console.error('La publication locale a échoué.', submitError);
      setError('La publication n’a pas abouti. Vérifiez les champs et réessayez.');
    }
  };

  if (authLoading || (editing && propertyQuery.isLoading)) {
    return <main className="container-wide py-20"><p className="loading-row">Chargement de l’annonce…</p></main>;
  }

  if (isSupabaseConfigured && !user) {
    return (
      <main className="container-wide auth-page">
        <section className="form-panel auth-panel">
          <div className="eyebrow"><ShieldAlert size={14} /> Compte nécessaire</div>
          <h1>{editing ? 'Connectez-vous pour modifier' : 'Connectez-vous pour publier'}</h1>
          <p className="auth-description">Les annonces et les médias sont associés à un compte. Connectez-vous ou créez un compte client ou commissionnaire.</p>
          <Link href="/connexion" className="btn btn-primary">Se connecter <ArrowRight size={15} /></Link>
          <Link href="/inscription" className="btn btn-light mt-3">Créer un compte <UserPlus size={15} /></Link>
        </section>
      </main>
    );
  }

  if (editing && (propertyQuery.isError || !existingProperty || existingProperty.isDemo)) {
    return <main className="container-wide py-24"><div className="empty-state"><CircleAlert size={28} /><h3>Annonce inaccessible</h3><p>Connectez-vous au compte qui a créé cette annonce pour la modifier.</p><Link href="/mes-annonces" className="btn btn-light mt-4">Mes annonces</Link></div></main>;
  }

  return (
    <main className="container-wide">
      <section className="page-intro">
        <div className="eyebrow"><Building2 size={14} /> Donnez de la visibilité à votre bien</div>
        <h1>{editing ? <>Modifier votre annonce<br />à Goma.</> : <>Publier une annonce<br />à Goma.</>}</h1>
        <p>Partagez les informations essentielles pour aider les personnes à trouver le bon bien et le bon quartier.</p>
      </section>
      <div className="form-layout">
        <section className="form-panel">
          <h2>Informations sur le bien</h2>
          <form onSubmit={submit}>
            <div className="field"><label htmlFor="pub-title">Titre de l’annonce</label><input id="pub-title" className="field-input" name="title" required minLength={5} maxLength={120} defaultValue={existingProperty?.title} placeholder="Ex. Maison familiale avec cour à Himbi" data-testid="input-annonce-titre" /></div>
            <div className="field"><label htmlFor="pub-description">Description</label><textarea id="pub-description" className="field-textarea" name="description" required minLength={10} maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Décrivez le bien, ses pièces et ses atouts…" data-testid="input-annonce-description" /></div>
            <div className="form-grid">
              <div className="field"><label htmlFor="pub-category">Type de bien</label><select id="pub-category" className="field-select" name="category" defaultValue={existingProperty?.category ?? 'house'}><option value="house">Maison</option><option value="apartment">Appartement</option><option value="land">Terrain</option><option value="commercial">Local commercial</option></select></div>
              <div className="field"><label htmlFor="pub-transaction">Transaction</label><select id="pub-transaction" className="field-select" name="transactionType" defaultValue={existingProperty?.transactionType ?? 'sale'}><option value="sale">Vendre</option><option value="rent">Louer</option></select></div>
              <div className="field"><label htmlFor="pub-price">Prix demandé (USD)</label><input id="pub-price" className="field-input" name="priceUsd" type="number" min="1" step="any" required defaultValue={existingProperty?.priceUsd} placeholder="Ex. 48000" data-testid="input-annonce-prix" /></div>
              <div className="field"><label htmlFor="pub-area">Surface (m²)</label><input id="pub-area" className="field-input" name="areaSqm" type="number" min="1" step="any" required defaultValue={existingProperty?.areaSqm} placeholder="Ex. 140" /></div>
              <div className="field">
                <label htmlFor="pub-neighborhood">Quartier</label>
                {supabase && !neighborhoodsQuery.isError ? (
                  <select
                    id="pub-neighborhood"
                    className="field-select"
                    value={neighborhoodId ?? ''}
                    required
                    disabled={neighborhoodsQuery.isLoading}
                    onChange={(event) => {
                      const selected = neighborhoods.find((item) => item.id === Number(event.target.value));
                      setNeighborhoodId(selected?.id ?? null);
                      setNeighborhood(selected?.name ?? '');
                      setAvenueId(null);
                    }}
                    data-testid="input-annonce-quartier"
                  >
                    <option value="">Choisir un quartier répertorié</option>
                    {Array.from(new Set(neighborhoods.map((item) => item.commune))).map((commune) => (
                      <optgroup label={`Commune de ${commune}`} key={commune}>
                        {neighborhoods.filter((item) => item.commune === commune).map((item) => (
                          <option value={item.id} key={item.id}>{item.name}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                ) : (
                  <input
                    id="pub-neighborhood"
                    className="field-input"
                    name="neighborhood"
                    value={neighborhood}
                    onChange={(event) => setNeighborhood(event.target.value)}
                    required
                    minLength={2}
                    placeholder="Ex. Himbi"
                    data-testid="input-annonce-quartier"
                  />
                )}
                {neighborhoodsQuery.isError && <p className="error-message" role="alert">Impossible de charger les quartiers depuis Supabase. {neighborhoodsQuery.error.message} <button type="button" className="inline-link" onClick={() => void neighborhoodsQuery.refetch()}>Réessayer</button></p>}
              </div>
              {supabase && neighborhoodId !== null && (
                <div className="field">
                  <label htmlFor="pub-avenue">Avenue répertoriée (facultatif)</label>
                  <select
                    id="pub-avenue"
                    className="field-select"
                    value={avenueId ?? ''}
                    disabled={avenuesQuery.isLoading || avenuesQuery.isError}
                    onChange={(event) => setAvenueId(event.target.value ? Number(event.target.value) : null)}
                  >
                    <option value="">Sélectionner une avenue (facultatif)</option>
                    {avenues.map((avenue) => <option value={avenue.id} key={avenue.id}>{avenue.name}</option>)}
                  </select>
                  {avenuesQuery.isError && <p className="error-message" role="alert">Impossible de charger les avenues de ce quartier. {avenuesQuery.error.message} <button type="button" className="inline-link" onClick={() => void avenuesQuery.refetch()}>Réessayer</button></p>}
                </div>
              )}
              <div className="field">
                <label htmlFor="pub-address">Avenue, adresse ou repère</label>
                <input
                  id="pub-address"
                  className="field-input"
                  name="address"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="Ex. près du rond-point, avenue Walikale"
                />
                <small>Indiquez une adresse détaillée ou un repère proche. Les indications de lieu dans la description servent aussi à la recherche.</small>
              </div>
              <div className="field"><label htmlFor="pub-bedrooms">Chambres</label><input id="pub-bedrooms" className="field-input" name="bedrooms" type="number" min="0" defaultValue={existingProperty?.bedrooms ?? ''} placeholder="Facultatif" /></div>
              <div className="field"><label htmlFor="pub-bathrooms">Salles de bain</label><input id="pub-bathrooms" className="field-input" name="bathrooms" type="number" min="0" defaultValue={existingProperty?.bathrooms ?? ''} placeholder="Facultatif" /></div>
            </div>
            <fieldset className="field document-status-field">
              <legend>Documents du bien</legend>
              <small>Déclarez l’état des documents disponibles pour ce bien. Goma Immo ne les certifie pas.</small>
              <label className="document-status-option">
                <input
                  type="radio"
                  name="documentStatus"
                  value="complete_certified"
                  checked={documentStatus === 'complete_certified'}
                  onChange={() => setDocumentStatus('complete_certified')}
                  required
                  data-testid="radio-documents-complets"
                />
                <span>Tous les documents sont disponibles et certifiés</span>
              </label>
              <label className="document-status-option">
                <input
                  type="radio"
                  name="documentStatus"
                  value="partially_available"
                  checked={documentStatus === 'partially_available'}
                  onChange={() => setDocumentStatus('partially_available')}
                  required
                  data-testid="radio-documents-partiels"
                />
                <span>Les documents sont disponibles, mais partiellement</span>
              </label>
            </fieldset>
            <section className="location-picker-section" aria-labelledby="pub-location-title">
              <div className="location-picker-heading">
                <div><h3 id="pub-location-title">Ajuster le point sur la carte</h3><p>La recherche utilise l’adresse, les repères de la description et le quartier. Cliquez sur la carte ou déplacez le marqueur pour choisir le point exact.</p></div>
                {!roleLoading && (role === 'client' || role === 'commissioner') && (
                  <button
                    className="btn btn-light"
                    type="button"
                    onClick={locatePropertyWithPhone}
                    disabled={deviceLocating}
                    data-testid="button-localiser-bien-telephone"
                  >
                    <LocateFixed size={15} />
                    {deviceLocating ? 'Recherche GPS…' : 'Localiser avec mon téléphone'}
                  </button>
                )}
              </div>
              <p className="geo-message">Le téléphone doit se trouver sur le bien. Le navigateur vous demandera l’autorisation d’utiliser sa position.</p>
              <Suspense fallback={<div className="property-map map-loading" role="status">Chargement de la carte…</div>}>
                <PropertyMap
                  properties={selectedCoordinates ? [{
                    id: existingProperty?.id ?? 0,
                    title: 'Emplacement de l’annonce',
                    neighborhood: selectedNeighborhood?.name ?? neighborhood,
                    address,
                    latitude: selectedCoordinates.latitude,
                    longitude: selectedCoordinates.longitude,
                  }] : []}
                  center={selectedCoordinates ?? { latitude: -1.6792, longitude: 29.2228 }}
                  locationAccuracy={
                    geocodedLocation?.query === locationSearchKey && geocodedLocation.result.deviceLocation
                      ? geocodedLocation.result.accuracy
                      : undefined
                  }
                  editable
                  onLocationChange={(location) => {
                    if (!isWithinGoma(location.latitude, location.longitude)) {
                      setLocationError('Choisissez un point situé dans la zone de Goma.');
                      return;
                    }
                    setLocationError('');
                    manualSelectionQuery.current = locationSearchKey;
                    setGeocodedLocation({
                      query: locationSearchKey,
                      result: {
                        ...location,
                        label: 'Point choisi sur la carte',
                        approximate: false,
                        manuallySelected: true,
                      },
                    });
                  }}
                  height={360}
                />
              </Suspense>
              {deviceLocating && <p className="geo-message" role="status">Recherche de la position GPS du téléphone…</p>}
              {locating && <p className="geo-message" role="status">Recherche automatique de l’emplacement sur la carte…</p>}
              {selectedCoordinates && geocodedLocation?.query === locationSearchKey && (
                <p className="geo-message" role="status">
                  {geocodedLocation.result.deviceLocation
                    ? `Position du téléphone · précision GPS ±${Math.round(geocodedLocation.result.accuracy ?? 0)} m${geocodedLocation.result.approximate ? ' — signal imprécis, ajustez le marqueur' : ''}`
                    : geocodedLocation.result.manuallySelected
                      ? 'Point choisi sur la carte'
                      : geocodedLocation.result.approximate
                        ? 'Résultat cartographique approximatif — ajustez le marqueur si nécessaire'
                        : 'Adresse trouvée'}
                  {' · '}
                  {selectedCoordinates.latitude.toFixed(6)}, {selectedCoordinates.longitude.toFixed(6)}
                </p>
              )}
              {!locating && !selectedCoordinates && !locationError && <p className="geo-message" role="status">Choisissez un quartier, puis indiquez une adresse ou un repère. Vous pourrez corriger le point directement sur la carte.</p>}
              {locationError && <p className="error-message" role="alert">{locationError}</p>}
              <p className="geo-message">La recherche cartographique utilise OpenStreetMap ; la précision dépend des adresses répertoriées dans cette région.</p>
            </section>
            {isSupabaseConfigured ? (
              <>
                <div className="field">
                  <label htmlFor="pub-media">Photos et vidéos</label>
                  <input
                    id="pub-media"
                    className="field-input"
                    name="media"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                    multiple
                    onChange={(event) => {
                      const files = Array.from(event.currentTarget.files ?? []);
                      setSelectedFiles(files);
                      setError(getMediaValidationError(files, retainedMedia.length));
                    }}
                  />
                  <small>Jusqu’à 10 fichiers au total : photos (15 Mo max.) et vidéos (100 Mo max.).</small>
                </div>
                {retainedMedia.length > 0 && (
                  <div className="media-grid">
                    {retainedMedia.map((media) => (
                      <div className="media-preview" key={media.id}>
                        <ImageView src={media.url} title="Média existant" mediaType={media.mediaType} controls={media.mediaType === 'video'} />
                        <button className="btn btn-light media-remove" type="button" onClick={() => setRemovedMediaIds((ids) => [...ids, media.id])} aria-label="Retirer ce média"><Trash2 size={14} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="field"><label htmlFor="pub-image">Lien vers une photo (mode démo)</label><input id="pub-image" className="field-input" name="imageUrl" type="url" placeholder="https://…" /><small>Le téléversement sécurisé de fichiers nécessite une configuration Supabase.</small></div>
            )}
            <h2 className="mt-8">Vos coordonnées</h2>
            <div className="form-grid">
              <div className="field"><label htmlFor="pub-contact">Nom de contact</label><input id="pub-contact" className="field-input" name="contactName" required minLength={2} defaultValue={existingProperty?.contactName} placeholder="Nom affiché aux intéressés" /></div>
              <div className="field"><label htmlFor="pub-phone">Téléphone</label><input id="pub-phone" className="field-input" name="contactPhone" type="tel" required minLength={7} defaultValue={existingProperty?.contactPhone} placeholder="+243…" data-testid="input-annonce-telephone" /></div>
            </div>
            {error && <p className="error-message" role="alert">{error}</p>}
            <button className="btn btn-primary" type="submit" disabled={saving || createProperty.isPending} data-testid="button-publier-annonce">
              {saving || createProperty.isPending ? 'Enregistrement…' : editing ? 'Enregistrer et soumettre à validation' : 'Soumettre à validation'} <ArrowRight size={15} />
            </button>
          </form>
        </section>
        <aside className="form-aside">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-[#e5e5e5] text-black"><BadgeCheck size={19} /></div>
          <h3>Une annonce claire inspire confiance.</h3>
          <p>Ajoutez des informations exactes et un repère reconnaissable pour faciliter les échanges.</p>
          <ul><li>Indiquez le prix demandé en USD.</li><li>Précisez le quartier et la surface.</li><li>Ne partagez que les coordonnées nécessaires.</li></ul>
          <div className="notice mt-5">Toute nouvelle annonce ou modification est vérifiée par un administrateur avant sa mise en ligne. Goma Immo ne vérifie pas les titres de propriété.</div>
        </aside>
      </div>
    </main>
  );
}

function MyListingsPage() {
  const { user, loading, roleLoading } = useAuth();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState('');
  const propertiesQuery = useQuery({
    queryKey: ['myProperties', user?.id],
    enabled: Boolean(supabase && user),
    queryFn: () => fetchManagedProperties(user?.id),
  });

  const deleteListing = async (property: ManagedProperty) => {
    if (!supabase || !user || !window.confirm(`Supprimer « ${property.title} » et tous ses médias ?`)) return;
    setActionError('');
    try {
      await deletePropertyMedia(property.id, property.media ?? []);
      const { error } = await supabase
        .from('properties')
        .delete()
        .eq('id', property.id)
        .eq('owner_id', user.id);
      if (error) throw error;
      await Promise.all([
        propertiesQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: getListPropertiesQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }),
      ]);
    } catch (deleteError) {
      console.error('La suppression de l’annonce a échoué.', deleteError);
      setActionError(`La suppression a échoué. ${deleteError instanceof Error ? deleteError.message : 'Veuillez réessayer.'}`);
    }
  };

  if (loading || roleLoading) return <main className="container-wide py-20"><p className="loading-row">Chargement du compte…</p></main>;
  if (!user || !supabase) return <main className="container-wide auth-page"><section className="form-panel auth-panel"><h1>Connectez-vous</h1><p className="auth-description">Connectez-vous pour consulter et gérer vos annonces.</p><Link href="/connexion" className="btn btn-primary">Se connecter</Link></section></main>;

  return (
    <main className="container-wide main-content">
      <div className="section-head"><div><div className="eyebrow"><Building2 size={14} /> Espace membre</div><h2>Mes annonces</h2></div><Link href="/publier" className="btn btn-primary"><ImagePlus size={15} /> Ajouter une annonce</Link></div>
      {actionError && <p className="error-message" role="alert">{actionError}</p>}
      {propertiesQuery.isLoading && <p className="loading-row">Chargement de vos annonces…</p>}
      {propertiesQuery.isError && <div className="empty-state"><CircleAlert size={28} /><h3>Impossible de charger vos annonces</h3><p>{propertiesQuery.error.message}</p><button className="btn btn-light mt-3" onClick={() => propertiesQuery.refetch()}>Réessayer</button></div>}
      {!propertiesQuery.isLoading && !propertiesQuery.isError && propertiesQuery.data?.length === 0 && <div className="empty-state"><Building2 size={28} /><h3>Vous n’avez pas encore d’annonce</h3><p>Ajoutez une annonce pour la soumettre à l’équipe de modération.</p><Link href="/publier" className="btn btn-primary mt-3">Publier une annonce</Link></div>}
      <div className="managed-list">
        {propertiesQuery.data?.map((property) => (
          <article className="managed-card" key={property.id}>
            <ImageView src={property.media?.[0]?.url ?? property.imageUrl} title={property.title} mediaType={property.media?.[0]?.mediaType} />
            <div className="managed-card-body">
              <div className={`moderation-state moderation-${property.moderationStatus}`}>
                {property.moderationStatus === 'approved' ? <CircleCheck size={15} /> : property.moderationStatus === 'rejected' ? <CircleX size={15} /> : <Clock size={15} />}
                {property.moderationStatus === 'approved' ? 'Validée et en ligne' : property.moderationStatus === 'rejected' ? 'Refusée' : 'En attente de validation'}
              </div>
              <h3>{property.title}</h3>
              <p>{property.neighborhood} · {formatUsd(property.priceUsd)}</p>
              <p className="status-note mt-2"><BadgeCheck size={14} /> Documents : {property.documentStatus ? documentStatusLabels[property.documentStatus] : 'statut non renseigné'}</p>
              {property.moderationNote && <div className="notice mt-3">Retour de l’administrateur : {property.moderationNote}</div>}
              <div className="managed-actions">
                <Link href={`/modifier/${property.id}`} className="btn btn-light"><Pencil size={14} /> Modifier</Link>
                <button className="btn btn-light" type="button" onClick={() => deleteListing(property)}><Trash2 size={14} /> Supprimer</button>
                {property.moderationStatus === 'approved' && <Link href={`/annonce/${property.id}`} className="inline-link">Voir l’annonce</Link>}
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}

function ModerationPage() {
  const { user, loading, role, roleLoading } = useAuth();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState('');
  const [actingId, setActingId] = useState<number | null>(null);
  const [section, setSection] = useState<'overview' | 'pending' | 'all'>('overview');
  const [statusFilter, setStatusFilter] = useState<'all' | ManagedProperty['moderationStatus']>('all');
  const [search, setSearch] = useState('');
  const adminPropertiesQuery = useQuery({
    queryKey: ['adminProperties'],
    enabled: Boolean(supabase && user && role === 'admin'),
    queryFn: () => fetchManagedProperties(),
  });
  const profilesQuery = useQuery({
    queryKey: ['adminProfiles'],
    enabled: Boolean(supabase && user && role === 'admin'),
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase.from('profiles').select('id, role');
      if (error) throw error;
      return data ?? [];
    },
  });
  const properties = adminPropertiesQuery.data ?? [];
  const profileRoles = new Map((profilesQuery.data ?? []).map((profile) => [profile.id, profile.role]));
  const pending = properties.filter((property) => property.moderationStatus === 'pending');
  const approved = properties.filter((property) => property.moderationStatus === 'approved');
  const rejected = properties.filter((property) => property.moderationStatus === 'rejected');
  const visibleProperties = properties.filter((property) => {
    if (section === 'pending' && property.moderationStatus !== 'pending') return false;
    if (section === 'all' && statusFilter !== 'all' && property.moderationStatus !== statusFilter) return false;
    const searchText = search.trim().toLocaleLowerCase();
    return !searchText || [
      property.title,
      property.neighborhood,
      property.address,
      property.contactName,
      property.contactPhone,
      property.ownerId ?? '',
    ].some((value) => value.toLocaleLowerCase().includes(searchText));
  });

  const refreshAdminData = async (propertyId?: number) => {
    await Promise.all([
      adminPropertiesQuery.refetch(),
      queryClient.invalidateQueries({ queryKey: getListPropertiesQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }),
      ...(propertyId ? [queryClient.invalidateQueries({ queryKey: getGetPropertyQueryKey(propertyId) })] : []),
    ]);
  };

  const moderate = async (property: ManagedProperty, decision: 'approved' | 'rejected', form?: HTMLFormElement) => {
    if (!supabase) return;
    setActionError('');
    setActingId(property.id);
    const note = form ? String(new FormData(form).get('note') ?? '').trim() : '';
    if (decision === 'rejected' && note.length < 5) {
      setActionError('Indiquez un motif de refus d’au moins 5 caractères.');
      setActingId(null);
      return;
    }
    try {
      const { error } = await supabase
        .from('properties')
        .update({
          moderation_status: decision,
          moderation_note: decision === 'rejected' ? note : null,
          status: decision === 'approved' ? 'published' : 'paused',
          ...(decision === 'approved' ? { published_at: new Date().toISOString() } : {}),
        })
        .eq('id', property.id)
        .eq('moderation_status', 'pending');
      if (error) throw error;
      await refreshAdminData(property.id);
    } catch (moderationError) {
      console.error('La décision de modération a échoué.', moderationError);
      setActionError(`La décision n’a pas été enregistrée. ${moderationError instanceof Error ? moderationError.message : 'Veuillez réessayer.'}`);
    } finally {
      setActingId(null);
    }
  };

  const changeListingState = async (property: ManagedProperty, action: 'pause' | 'publish' | 'review' | 'delete') => {
    if (!supabase) return;
    const actionLabels = {
      pause: 'suspendre',
      publish: 'remettre en ligne',
      review: 'renvoyer en modération',
      delete: 'supprimer définitivement',
    };
    if (!window.confirm(`Voulez-vous ${actionLabels[action]} « ${property.title} » ?`)) return;
    setActionError('');
    setActingId(property.id);
    try {
      if (action === 'delete') {
        await deletePropertyMedia(property.id, property.media ?? []);
        const { error } = await supabase.from('properties').delete().eq('id', property.id);
        if (error) throw error;
      } else {
        const changes = action === 'pause'
          ? { status: 'paused' }
          : action === 'publish'
            ? { status: 'published', published_at: new Date().toISOString() }
            : { status: 'published', moderation_status: 'pending', moderation_note: null };
        const { error } = await supabase.from('properties').update(changes).eq('id', property.id);
        if (error) throw error;
      }
      await refreshAdminData(property.id);
    } catch (operationError) {
      console.error(`L’action « ${actionLabels[action]} » a échoué.`, operationError);
      setActionError(`L’action n’a pas été enregistrée. ${operationError instanceof Error ? operationError.message : 'Veuillez réessayer.'}`);
    } finally {
      setActingId(null);
    }
  };

  const removeMedia = async (property: ManagedProperty, media: PropertyMedia) => {
    if (!window.confirm(`Retirer ce média de « ${property.title} » ?`)) return;
    setActionError('');
    setActingId(property.id);
    try {
      await deletePropertyMedia(property.id, [media]);
      await refreshAdminData(property.id);
    } catch (mediaError) {
      console.error('La suppression du média a échoué.', mediaError);
      setActionError(`Le média n’a pas pu être supprimé. ${mediaError instanceof Error ? mediaError.message : 'Veuillez réessayer.'}`);
    } finally {
      setActingId(null);
    }
  };

  if (loading || roleLoading) return <main className="container-wide py-20"><p className="loading-row">Vérification des droits…</p></main>;
  if (!user) return <AuthPage mode="sign-in" redirectTo="/admin" />;
  if (role !== 'admin') return <main className="container-wide py-24"><div className="empty-state"><ShieldAlert size={28} /><h3>Accès réservé</h3><p>Ce compte n’a pas le rôle administrateur. Demandez à un administrateur du projet Supabase de vous l’attribuer.</p><Link href="/" className="btn btn-light mt-3">Retour aux annonces</Link></div></main>;

  return (
    <main className="container-wide admin-page">
      <header className="admin-header">
        <div><div className="eyebrow"><ShieldCheck size={14} /> Espace sécurisé</div><h1>Administration</h1><p>Gérez les annonces et examinez les contenus soumis avant leur publication.</p></div>
        <button className="btn btn-light" type="button" onClick={() => void refreshAdminData()} disabled={adminPropertiesQuery.isFetching}><ArrowRight size={15} /> Actualiser</button>
      </header>
      {actionError && <p className="error-message" role="alert">{actionError}</p>}
      {adminPropertiesQuery.isLoading && <p className="loading-row">Chargement du tableau de bord…</p>}
      {adminPropertiesQuery.isError && <div className="empty-state"><CircleAlert size={28} /><h3>Impossible de charger les annonces</h3><p>{adminPropertiesQuery.error.message}</p><button className="btn btn-light mt-3" onClick={() => adminPropertiesQuery.refetch()}>Réessayer</button></div>}

      {!adminPropertiesQuery.isLoading && !adminPropertiesQuery.isError && (
        <>
          <section className="admin-stats" aria-label="Résumé des annonces">
            <button type="button" className={`admin-stat ${section === 'all' ? 'admin-stat-active' : ''}`} onClick={() => setSection('all')}><span>Total des annonces</span><strong>{properties.length}</strong><small>Voir toutes les annonces</small></button>
            <button type="button" className={`admin-stat admin-stat-pending ${section === 'pending' ? 'admin-stat-active' : ''}`} onClick={() => setSection('pending')}><span>À valider</span><strong>{pending.length}</strong><small>Soumissions en attente</small></button>
            <div className="admin-stat"><span>En ligne</span><strong>{approved.filter((property) => property.listingStatus === 'published').length}</strong><small>{approved.length} approuvée(s)</small></div>
            <div className="admin-stat"><span>Refusées</span><strong>{rejected.length}</strong><small>Avec motif de refus</small></div>
          </section>

          <nav className="admin-tabs" aria-label="Sections d’administration">
            <button type="button" className={section === 'overview' ? 'admin-tab active' : 'admin-tab'} onClick={() => setSection('overview')}>Vue d’ensemble</button>
            <button type="button" className={section === 'pending' ? 'admin-tab active' : 'admin-tab'} onClick={() => setSection('pending')}>À examiner <span>{pending.length}</span></button>
            <button type="button" className={section === 'all' ? 'admin-tab active' : 'admin-tab'} onClick={() => setSection('all')}>Toutes les annonces</button>
          </nav>

          {profilesQuery.isError && <p className="error-message" role="alert">Les rôles des comptes n’ont pas pu être chargés : {profilesQuery.error.message}</p>}
          {section !== 'overview' && (
            <div className="admin-toolbar">
              <label className="admin-search"><Search size={16} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher par titre, quartier, auteur…" aria-label="Rechercher une annonce" /></label>
              {section === 'all' && <label className="admin-filter-label">Statut
                <select className="field-select admin-status-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
                  <option value="all">Tous</option><option value="pending">En attente</option><option value="approved">Approuvées</option><option value="rejected">Refusées</option>
                </select>
              </label>}
              <span className="status-note">{visibleProperties.length} résultat(s)</span>
            </div>
          )}

          {section === 'overview' && (
            <section className="admin-overview">
              <div className="admin-section-heading"><div><div className="eyebrow">Action requise</div><h2>Dernières soumissions</h2></div><button className="inline-link admin-link-button" type="button" onClick={() => setSection('pending')}>Voir la file complète <ArrowRight size={14} /></button></div>
              {pending.length === 0 ? <div className="admin-empty"><CircleCheck size={22} /><div><strong>Tout est à jour</strong><p>Aucune annonce n’attend votre validation.</p></div></div> : (
                <div className="managed-list">
                  {pending.slice(0, 3).map((property) => (
                    <AdminPropertyCard key={property.id} property={property} ownerRole={profileRoles.get(property.ownerId ?? '')} acting={actingId === property.id} onModerate={moderate} onChangeState={changeListingState} onRemoveMedia={removeMedia} showDecisions />
                  ))}
                </div>
              )}
              <div className="admin-section-heading admin-latest-heading"><div><div className="eyebrow">Activité récente</div><h2>Annonces récemment ajoutées</h2></div></div>
              <div className="admin-recent-list">
                {properties.slice(0, 5).map((property) => <button key={property.id} type="button" className="admin-recent-row" onClick={() => { setSection('all'); setSearch(property.title); }}>
                  <span className={`moderation-state moderation-${property.moderationStatus}`}>{property.moderationStatus === 'pending' ? 'En attente' : property.moderationStatus === 'approved' ? 'Approuvée' : 'Refusée'}</span><strong>{property.title}</strong><span>{property.neighborhood}</span>
                </button>)}
              </div>
            </section>
          )}

          {section !== 'overview' && visibleProperties.length === 0 && (
            <div className="empty-state"><CircleAlert size={26} /><h3>Aucune annonce correspondante</h3><p>Modifiez votre recherche ou vos filtres.</p></div>
          )}
          {section !== 'overview' && (
            <div className="managed-list">
              {visibleProperties.map((property) => (
                <AdminPropertyCard key={property.id} property={property} ownerRole={profileRoles.get(property.ownerId ?? '')} acting={actingId === property.id} onModerate={moderate} onChangeState={changeListingState} onRemoveMedia={removeMedia} showDecisions={property.moderationStatus === 'pending'} />
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}

function AdminPropertyCard({
  property,
  ownerRole,
  acting,
  onModerate,
  onChangeState,
  onRemoveMedia,
  showDecisions,
}: {
  property: ManagedProperty;
  ownerRole?: string;
  acting: boolean;
  onModerate: (property: ManagedProperty, decision: 'approved' | 'rejected', form?: HTMLFormElement) => Promise<void>;
  onChangeState: (property: ManagedProperty, action: 'pause' | 'publish' | 'review' | 'delete') => Promise<void>;
  onRemoveMedia: (property: ManagedProperty, media: PropertyMedia) => Promise<void>;
  showDecisions: boolean;
}) {
  const statusLabel = property.moderationStatus === 'pending'
    ? 'À examiner'
    : property.moderationStatus === 'rejected'
      ? 'Refusée'
      : property.listingStatus === 'published'
        ? 'En ligne'
        : property.listingStatus === 'closed'
          ? 'Clôturée'
          : 'Suspendue';
  return (
    <article className="moderation-card admin-property-card">
      <div className="moderation-card-heading">
        <div>
          <span className={`moderation-state moderation-${property.moderationStatus}`}><Clock size={14} /> {statusLabel}</span>
          <h3>{property.title}</h3>
          <p>{property.neighborhood} · {formatUsd(property.priceUsd)} · {property.media?.length ?? 0} média(s)</p>
        </div>
        <Link href={`/annonce/${property.id}`} className="inline-link">Aperçu</Link>
      </div>
      <div className="admin-property-meta">
        <span>Annonceur : <strong>{property.contactName}</strong></span>
        <span>Compte : <strong>{ownerRole === 'commissioner' ? 'Commissionnaire' : ownerRole === 'client' ? 'Client' : property.ownerId ? 'Compte non identifié' : 'Annonce historique'}</strong></span>
        <span>Ajoutée le : <strong>{property.createdAt ? new Date(property.createdAt).toLocaleDateString('fr-FR') : '—'}</strong></span>
        {property.ownerId && <span className="admin-owner-id" title={property.ownerId}>ID : {property.ownerId.slice(0, 8)}…</span>}
      </div>
      <p className="moderation-description">{property.description}</p>
      <p className="status-note mb-4"><BadgeCheck size={14} /> Documents : {property.documentStatus ? documentStatusLabels[property.documentStatus] : 'statut non renseigné'}</p>
      {property.moderationNote && <div className="notice mb-4">Motif de refus : {property.moderationNote}</div>}
      {property.media?.length ? <div className="media-grid">{property.media.map((media) => <div className="media-preview" key={media.id}><ImageView src={media.url} title={property.title} mediaType={media.mediaType} controls={media.mediaType === 'video'} /><button className="btn btn-light media-remove" type="button" disabled={acting} onClick={() => void onRemoveMedia(property, media)} aria-label="Supprimer ce média"><Trash2 size={14} /></button></div>)}</div> : <div className="notice mb-4">Aucun média n’a été joint.</div>}
      {showDecisions ? (
        <div className="moderation-decisions">
          <form onSubmit={(event) => {
            event.preventDefault();
            void onModerate(property, 'rejected', event.currentTarget);
          }}>
            <label htmlFor={`moderation-note-${property.id}`}>Motif obligatoire en cas de refus</label>
            <textarea id={`moderation-note-${property.id}`} name="note" className="field-textarea" minLength={5} maxLength={500} required placeholder="Expliquez les corrections à apporter…" />
            <button className="btn btn-light" type="submit" disabled={acting}><CircleX size={15} /> Refuser</button>
          </form>
          <button className="btn btn-primary" type="button" disabled={acting} onClick={() => void onModerate(property, 'approved')}><CircleCheck size={15} /> Valider et publier</button>
        </div>
      ) : (
        <div className="managed-actions admin-property-actions">
          {property.moderationStatus === 'approved' && property.listingStatus === 'published' && <button className="btn btn-light" type="button" disabled={acting} onClick={() => void onChangeState(property, 'pause')}><CircleX size={14} /> Suspendre</button>}
          {property.moderationStatus === 'approved' && property.listingStatus !== 'published' && <button className="btn btn-light" type="button" disabled={acting} onClick={() => void onChangeState(property, 'publish')}><CircleCheck size={14} /> Remettre en ligne</button>}
          {property.moderationStatus === 'rejected' && <button className="btn btn-light" type="button" disabled={acting} onClick={() => void onChangeState(property, 'review')}><Clock size={14} /> Renvoyer en modération</button>}
          <button className="btn btn-light admin-delete-button" type="button" disabled={acting} onClick={() => void onChangeState(property, 'delete')}><Trash2 size={14} /> Supprimer définitivement</button>
        </div>
      )}
    </article>
  );
}

function NotFoundPage() {
  return <main className="container-wide py-24"><div className="empty-state"><Compass size={30} /><h3>Cette page n’existe pas</h3><p>Retrouvez les biens disponibles à Goma.</p><Link href="/" className="btn btn-primary mt-3">Retour à l’accueil <ArrowRight size={15} /></Link></div></main>;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <div className="site-shell">
        <Header />
        <Switch>
          <Route path="/" component={HomePage} />
          <Route path="/connexion"><AuthPage mode="sign-in" /></Route>
          <Route path="/inscription"><AuthPage mode="sign-up" /></Route>
          <Route path="/mot-de-passe-oublie" component={PasswordRecoveryPage} />
          <Route path="/reinitialiser-mot-de-passe" component={PasswordResetPage} />
          <Route path="/profil" component={ProfilePage} />
          <Route path="/messagerie" component={MessagesPage} />
          <Route path="/messagerie/:id" component={MessagesPage} />
          <Route path="/annonce/:id" component={DetailRoute} />
          <Route path="/estimation" component={EstimationPage} />
          <Route path="/publier" component={PublishPage} />
          <Route path="/modifier/:id" component={PublishPage} />
          <Route path="/mes-annonces" component={MyListingsPage} />
          <Route path="/admin" component={ModerationPage} />
          <Route path="/moderation" component={ModerationPage} />
          <Route component={NotFoundPage} />
        </Switch>
        <Footer />
      </div>
    </RoutedErrorBoundary>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Router />
          </WouterRouter>
        </AuthProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
