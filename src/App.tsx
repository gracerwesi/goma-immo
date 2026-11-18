import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BedDouble,
  Building2,
  Check,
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
  MapPin,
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
import type { Property, PropertyCategory, PropertyMedia, TransactionType, ValuationInput, ValuationResult } from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { AuthPage } from '@/pages/auth';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, Link, useLocation, useRoute, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();
const categoryLabels: Record<PropertyCategory, string> = {
  house: 'Maison',
  apartment: 'Appartement',
  land: 'Terrain',
  commercial: 'Local commercial',
};
const transactionLabels: Record<TransactionType, string> = { sale: 'À vendre', rent: 'À louer' };
const formatUsd = (value: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-3 no-underline" aria-label="Goma Immo, accueil">
      <span className="brand-mark"><House size={19} strokeWidth={1.8} /></span>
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
              {role === 'admin' && <Link href="/moderation" className={`nav-link ${location === '/moderation' ? 'active' : ''}`}><ShieldCheck size={14} className="inline mr-1" /> Administration</Link>}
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
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [transaction, setTransaction] = useState<'all' | TransactionType>('all');
  const [category, setCategory] = useState<'all' | PropertyCategory>('all');
  const [neighborhood, setNeighborhood] = useState('all');
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [radiusKm, setRadiusKm] = useState(5);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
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
  const neighborhoods = summaryQuery.data?.neighborhoods ?? [];
  const locateNearby = () => {
    if (!navigator.geolocation) {
      setLocationMessage('La géolocalisation n’est pas disponible sur cet appareil.');
      return;
    }
    setLocating(true);
    setLocationMessage('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoordinates({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocating(false);
      },
      (error) => {
        setLocating(false);
        setLocationMessage(
          error.code === error.PERMISSION_DENIED
            ? 'Autorisez la position dans votre navigateur pour trouver les biens proches.'
            : 'Impossible de déterminer votre position. Réessayez ou choisissez un quartier.',
        );
      },
      { enableHighAccuracy: false, maximumAge: 60000, timeout: 12000 },
    );
  };
  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearch(searchDraft.trim());
  };
  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <div className="eyebrow"><Waves size={14} /> L'immobilier à Goma, autrement</div>
          <h1>L’excellence, la serviabilité et la sécurité dans l’immobilier, c’est nous.</h1>
          <p>Maisons, terrains et espaces de vie — trouvez votre prochain lieu, au rythme des quartiers de Goma.</p>
          <form className="hero-search" onSubmit={submitSearch}>
            <Search size={18} className="ml-3 text-black" />
            <input aria-label="Rechercher une annonce ou un quartier" data-testid="input-recherche" value={searchDraft} onChange={e => setSearchDraft(e.target.value)} placeholder="Quartier, adresse, type de bien…" />
            <button className="btn btn-primary" type="submit" data-testid="button-rechercher">Explorer <ArrowRight size={15} /></button>
          </form>
          <div className="summary-strip" data-testid="summary-annonces">
            <div className="summary-item"><strong>{summaryQuery.data?.totalListings ?? '—'}</strong><span>annonces actives</span></div>
            <div className="summary-item"><strong>{summaryQuery.data?.saleListings ?? '—'}</strong><span>à vendre</span></div>
            <div className="summary-item"><strong>{summaryQuery.data?.rentListings ?? '—'}</strong><span>à louer</span></div>
            <div className="summary-item"><strong>{summaryQuery.data?.landListings ?? '—'}</strong><span>terrains</span></div>
          </div>
        </div>
      </section>
      <main className="container-wide main-content">
        <div className="section-head">
          <div><div className="eyebrow text-black">Le marché de proximité</div><h2>Les annonces du moment</h2></div>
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
                onClick={coordinates ? () => { setCoordinates(null); setLocationMessage(''); } : locateNearby}
                disabled={locating}
                aria-label={coordinates ? 'Désactiver la recherche autour de moi' : 'Chercher les biens autour de moi'}
                data-testid="button-autour-de-moi"
              >
                <MapPin size={15} />
                {locating ? 'Localisation…' : coordinates ? 'Position activée' : 'Autour de moi'}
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
              {coordinates && <p className="geo-message" role="status">Annonces dans un rayon de {radiusKm} km de votre position.</p>}
            </div>
          </aside>
          <div className="cards-grid" aria-live="polite">
            {propertiesQuery.isLoading && Array.from({ length: 4 }, (_, i) => <div className="property-card" key={i}><div className="property-image skeleton" /><div className="property-body"><div className="h-5 w-1/3 skeleton rounded" /><div className="h-5 w-3/4 skeleton rounded mt-3" /><div className="h-3 w-1/2 skeleton rounded mt-3" /></div></div>)}
            {propertiesQuery.isError && <div className="empty-state"><CircleAlert size={28} /><h3>Les annonces ne répondent pas</h3><p>Impossible de charger le marché pour le moment.</p><button className="btn btn-light mt-3" onClick={() => propertiesQuery.refetch()} data-testid="button-reessayer">Réessayer</button></div>}
            {!propertiesQuery.isLoading && !propertiesQuery.isError && properties.map((property, i) => <ListingCard key={property.id} property={property} index={i} />)}
            {!propertiesQuery.isLoading && !propertiesQuery.isError && properties.length === 0 && <div className="empty-state"><Compass size={30} /><h3>Aucune annonce dans cette sélection</h3><p>Essayez un autre quartier ou élargissez vos critères.</p><button className="btn btn-light mt-3" onClick={() => { setSearch(''); setSearchDraft(''); setTransaction('all'); setCategory('all'); setNeighborhood('all'); setCoordinates(null); setRadiusKm(5); setLocationMessage(''); }} data-testid="button-effacer-filtres">Effacer les filtres</button></div>}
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
  const propertyId = Number(params?.id);
  const propertyQuery = useGetProperty(propertyId, { query: { enabled: Number.isFinite(propertyId) && propertyId > 0, queryKey: getGetPropertyQueryKey(propertyId) } });
  const inquiry = useCreateInquiry();
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const submitInquiry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    try {
      await inquiry.mutateAsync({ data: { propertyId, name: name.trim(), phone: phone.trim(), message: message.trim() } });
      setSent(true);
    } catch {
      setFormError('Votre demande n’a pas pu être envoyée. Veuillez réessayer.');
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
      <div className="detail-content">
        <section className="detail-description">
          <div className="flex items-end justify-between gap-4"><h2>À propos de ce bien</h2><span className="status-note"><MapPin size={13} /> Goma, RDC</span></div>
          <div className="feature-list">
            <div className="feature">Surface<strong>{property.areaSqm} m²</strong></div>
            <div className="feature">Type de bien<strong>{categoryLabels[property.category]}</strong></div>
            <div className="feature">Chambres<strong>{property.bedrooms ?? 'Non précisé'}</strong></div>
            <div className="feature">Salles de bain<strong>{property.bathrooms ?? 'Non précisé'}</strong></div>
          </div>
          <h2>Description</h2><p>{property.description}</p>
          <div className="notice mt-7"><strong>À savoir</strong><br />Les informations de cette annonce sont fournies par son auteur. Vérifiez les détails, les documents et les conditions sur place avant toute décision.</div>
          {property.isDemo && <p className="status-note mt-5"><ShieldAlert size={15} /> Annonce de démonstration : les informations et coordonnées peuvent être fictives.</p>}
        </section>
        <aside className="contact-card">
          <div className="property-price">{formatUsd(property.priceUsd)} <small>{property.transactionType === 'rent' ? '/ mois' : ''}</small></div>
          <div className="property-location mt-2"><MapPin size={13} /> {property.neighborhood}</div>
          <h3>Contacter l’annonceur</h3><p className="contact-person">Réponse directe auprès de {property.contactName}</p>
           {sent ? <div className="success-box" data-testid="success-demande"><Check size={17} className="inline mr-2" />Votre demande a été enregistrée. La mise en relation automatique n’est pas encore activée.</div> : (
            <form onSubmit={submitInquiry}>
              <div className="field"><label htmlFor="contact-name">Votre nom</label><input id="contact-name" className="field-input" value={name} onChange={e => setName(e.target.value)} required minLength={2} data-testid="input-contact-nom" /></div>
              <div className="field"><label htmlFor="contact-phone">Téléphone</label><input id="contact-phone" className="field-input" type="tel" value={phone} onChange={e => setPhone(e.target.value)} required minLength={7} placeholder="+243…" data-testid="input-contact-telephone" /></div>
              <div className="field"><label htmlFor="contact-message">Votre message</label><textarea id="contact-message" className="field-textarea" value={message} onChange={e => setMessage(e.target.value)} required minLength={5} maxLength={1000} placeholder="Bonjour, je souhaite en savoir plus…" data-testid="input-contact-message" /></div>
              {formError && <p className="error-message" role="alert">{formError}</p>}
              <button className="btn btn-primary" type="submit" disabled={inquiry.isPending} data-testid="button-envoyer-demande">{inquiry.isPending ? 'Envoi en cours…' : 'Envoyer une demande'} <Send size={15} /></button>
            </form>
          )}
          {!property.isDemo && <a className="btn btn-light" href={`tel:${property.contactPhone}`} data-testid="link-appeler">Appeler {property.contactName}</a>}
          {property.isDemo && <p className="status-note mt-3"><ShieldAlert size={14} /> Les demandes et coordonnées de cette annonce sont réservées à la démonstration.</p>}
        </aside>
      </div>
    </main>
  );
}

const defaultCoord = { latitude: -1.6792, longitude: 29.2228 };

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
      latitude: Number(form.get('latitude') || defaultCoord.latitude),
      longitude: Number(form.get('longitude') || defaultCoord.longitude),
      bedrooms: form.get('bedrooms') ? Number(form.get('bedrooms')) : null,
      bathrooms: form.get('bathrooms') ? Number(form.get('bathrooms')) : null,
    };
    try { setResult(await estimate.mutateAsync({ data: input })); }
    catch { setError('L’estimation est momentanément indisponible. Vérifiez les informations puis réessayez.'); }
  };
  return (
    <main className="container-wide">
      <section className="page-intro">
        <div className="eyebrow"><Sparkles size={14} /> Repère indicatif</div>
        <h1>Une première fourchette.<br />Pas une promesse.</h1>
        <p>Renseignez les caractéristiques du bien pour obtenir une indication de prix en USD. Le résultat est expérimental et ne constitue pas une expertise immobilière.</p>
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
            <details className="mb-5">
              <summary className="cursor-pointer text-[12px] font-semibold text-black">Préciser la position (facultatif)</summary>
              <div className="form-grid mt-4">
                <div className="field"><label htmlFor="val-lat">Latitude</label><input id="val-lat" name="latitude" className="field-input" type="number" step="any" placeholder="-1.6792" /></div>
                <div className="field"><label htmlFor="val-lng">Longitude</label><input id="val-lng" name="longitude" className="field-input" type="number" step="any" placeholder="29.2228" /></div>
              </div>
            </details>
            <button type="submit" className="btn btn-primary" disabled={estimate.isPending} data-testid="button-calculer-estimation">{estimate.isPending ? 'Calcul en cours…' : 'Afficher la fourchette'} <ArrowRight size={15} /></button>
            {error && <p className="error-message" role="alert">{error}</p>}
          </form>
          {result && <div className="estimate-result" aria-live="polite" data-testid="resultat-estimation">
            <div className="eyebrow text-black">Indication de prix · USD</div>
            <strong>{formatUsd(result.midpointUsd)}</strong>
            <div className="range"><span>Bas : {formatUsd(result.estimateLowUsd)}</span><span>Haut : {formatUsd(result.estimateHighUsd)}</span></div>
            <p>Fourchette indicative : {formatUsd(result.estimateLowUsd)} à {formatUsd(result.estimateHighUsd)}. Comparables : {result.comparableCount}. Niveau : {result.confidence === 'low' ? 'faible' : 'indicatif'}.</p>
            <p><strong className="text-black">Méthode :</strong> {result.method}</p>
            <p className="mb-0"><strong className="text-black">Limites :</strong> {result.disclaimer}</p>
          </div>}
        </section>
        <aside className="form-aside">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-[#e5e5e5] text-black"><ShieldAlert size={19} /></div>
          <h3>Un repère, jamais une valeur certifiée.</h3>
          <p>Cette estimation est un prototype exploratoire. Elle ne provient pas d’un modèle d’apprentissage automatique validé ni d’une expertise du bien.</p>
          <ul><li>Les données disponibles peuvent être limitées ou incomplètes.</li><li>L’état, les titres, l’accès et la négociation ne sont pas évalués.</li><li>Faites vérifier le bien localement avant toute décision.</li></ul>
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
      const path = `${userId}/${propertyId}/${crypto.randomUUID()}-${safeName}`;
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

function PublishPage() {
  const createProperty = useCreateProperty();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const { user, loading: authLoading } = useAuth();
  const [editing, editParams] = useRoute('/modifier/:id');
  const editId = Number(editParams?.id);
  const propertyQuery = useGetProperty(editId, {
    query: { enabled: Boolean(editing && Number.isFinite(editId) && editId > 0) },
  });
  const existingProperty = editing ? propertyQuery.data : undefined;
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [removedMediaIds, setRemovedMediaIds] = useState<string[]>([]);
  const retainedMedia = (existingProperty?.media ?? []).filter((item) => !removedMediaIds.includes(item.id));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    const bedrooms = form.get('bedrooms');
    const bathrooms = form.get('bathrooms');
    const data = {
      title: String(form.get('title')).trim(),
      description: String(form.get('description')).trim(),
      category: form.get('category') as PropertyCategory,
      transactionType: form.get('transactionType') as TransactionType,
      priceUsd: Number(form.get('priceUsd')),
      neighborhood: String(form.get('neighborhood')).trim(),
      address: String(form.get('address') || '').trim(),
      latitude: Number(form.get('latitude') || defaultCoord.latitude),
      longitude: Number(form.get('longitude') || defaultCoord.longitude),
      areaSqm: Number(form.get('areaSqm')),
      bedrooms: bedrooms ? Number(bedrooms) : null,
      bathrooms: bathrooms ? Number(bathrooms) : null,
      imageUrl: String(form.get('imageUrl') || '').trim(),
      contactName: String(form.get('contactName')).trim(),
      contactPhone: String(form.get('contactPhone')).trim(),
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
              address: data.address,
              latitude: data.latitude,
              longitude: data.longitude,
              area_sqm: data.areaSqm,
              bedrooms: data.bedrooms,
              bathrooms: data.bathrooms,
              contact_name: data.contactName,
              contact_phone: data.contactPhone,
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
              address: data.address,
              latitude: data.latitude,
              longitude: data.longitude,
              area_sqm: data.areaSqm,
              bedrooms: data.bedrooms,
              bathrooms: data.bathrooms,
              image_url: '',
              contact_name: data.contactName,
              contact_phone: data.contactPhone,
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

        await uploadPropertyMedia(propertyId, user.id, selectedFiles);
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
            <div className="field"><label htmlFor="pub-description">Description</label><textarea id="pub-description" className="field-textarea" name="description" required minLength={10} maxLength={2000} defaultValue={existingProperty?.description} placeholder="Décrivez le bien, ses pièces et ses atouts…" data-testid="input-annonce-description" /></div>
            <div className="form-grid">
              <div className="field"><label htmlFor="pub-category">Type de bien</label><select id="pub-category" className="field-select" name="category" defaultValue={existingProperty?.category ?? 'house'}><option value="house">Maison</option><option value="apartment">Appartement</option><option value="land">Terrain</option><option value="commercial">Local commercial</option></select></div>
              <div className="field"><label htmlFor="pub-transaction">Transaction</label><select id="pub-transaction" className="field-select" name="transactionType" defaultValue={existingProperty?.transactionType ?? 'sale'}><option value="sale">Vente</option><option value="rent">Location</option></select></div>
              <div className="field"><label htmlFor="pub-price">Prix demandé (USD)</label><input id="pub-price" className="field-input" name="priceUsd" type="number" min="1" step="any" required defaultValue={existingProperty?.priceUsd} placeholder="Ex. 48000" data-testid="input-annonce-prix" /></div>
              <div className="field"><label htmlFor="pub-area">Surface (m²)</label><input id="pub-area" className="field-input" name="areaSqm" type="number" min="1" step="any" required defaultValue={existingProperty?.areaSqm} placeholder="Ex. 140" /></div>
              <div className="field"><label htmlFor="pub-neighborhood">Quartier</label><input id="pub-neighborhood" className="field-input" name="neighborhood" required minLength={2} defaultValue={existingProperty?.neighborhood} placeholder="Ex. Himbi" data-testid="input-annonce-quartier" /></div>
              <div className="field"><label htmlFor="pub-address">Adresse ou repère</label><input id="pub-address" className="field-input" name="address" defaultValue={existingProperty?.address} placeholder="Ex. près du rond-point" /></div>
              <div className="field"><label htmlFor="pub-bedrooms">Chambres</label><input id="pub-bedrooms" className="field-input" name="bedrooms" type="number" min="0" defaultValue={existingProperty?.bedrooms ?? ''} placeholder="Facultatif" /></div>
              <div className="field"><label htmlFor="pub-bathrooms">Salles de bain</label><input id="pub-bathrooms" className="field-input" name="bathrooms" type="number" min="0" defaultValue={existingProperty?.bathrooms ?? ''} placeholder="Facultatif" /></div>
            </div>
            <details className="mb-5">
              <summary className="cursor-pointer text-[12px] font-semibold text-black">Coordonnées géographiques (facultatif)</summary>
              <div className="form-grid mt-4">
                <div className="field"><label htmlFor="pub-lat">Latitude</label><input id="pub-lat" name="latitude" className="field-input" type="number" step="any" defaultValue={existingProperty?.latitude} placeholder="-1.6792" /></div>
                <div className="field"><label htmlFor="pub-lng">Longitude</label><input id="pub-lng" name="longitude" className="field-input" type="number" step="any" defaultValue={existingProperty?.longitude} placeholder="29.2228" /></div>
              </div>
            </details>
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
  if (!user || role !== 'admin') return <main className="container-wide py-24"><div className="empty-state"><ShieldAlert size={28} /><h3>Accès réservé</h3><p>Seuls les administrateurs peuvent modérer les annonces.</p><Link href="/" className="btn btn-light mt-3">Retour aux annonces</Link></div></main>;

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
          <Route path="/annonce/:id" component={DetailRoute} />
          <Route path="/estimation" component={EstimationPage} />
          <Route path="/publier" component={PublishPage} />
          <Route path="/modifier/:id" component={PublishPage} />
          <Route path="/mes-annonces" component={MyListingsPage} />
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
