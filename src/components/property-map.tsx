import { divIcon, latLngBounds, type Marker as LeafletMarker } from 'leaflet';
import { useEffect, useMemo } from 'react';
import { Circle, CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { isWithinGoma } from '@/lib/goma-location';

export interface MapCoordinates {
  latitude: number;
  longitude: number;
}

export interface MapProperty extends MapCoordinates {
  id: number;
  title: string;
  neighborhood: string;
  address: string;
}

const gomaCenter: MapCoordinates = { latitude: -1.6792, longitude: 29.2228 };
const propertyIcon = divIcon({
  className: 'property-map-marker',
  html: '<span></span>',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});
function isValidLocation(location: MapCoordinates) {
  return Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude) &&
    location.latitude >= -90 &&
    location.latitude <= 90 &&
    location.longitude >= -180 &&
    location.longitude <= 180;
}

function MapViewport({
  properties,
  center,
  userLocation,
  followUser,
}: {
  properties: MapProperty[];
  center: MapCoordinates;
  userLocation?: MapCoordinates;
  followUser: boolean;
}) {
  const map = useMap();
  const locationsKey = properties
    .map(({ id, latitude, longitude }) => `${id}:${latitude}:${longitude}`)
    .join('|');
  const positions = useMemo(
    () => properties.map(({ latitude, longitude }) => [latitude, longitude] as [number, number]),
    [locationsKey],
  );

  useEffect(() => {
    if (followUser && userLocation) {
      map.setView(
        [userLocation.latitude, userLocation.longitude],
        Math.max(map.getZoom(), 16),
      );
      return;
    }

    if (positions.length > 1) {
      const bounds = latLngBounds(positions);
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 16 });
    } else {
      map.setView([center.latitude, center.longitude], properties.length === 1 ? 18 : 16);
    }
  }, [
    center.latitude,
    center.longitude,
    followUser,
    map,
    positions,
    properties.length,
    userLocation?.latitude,
    userLocation?.longitude,
  ]);

  return null;
}

function MapLocationPicker({
  enabled,
  onLocationChange,
}: {
  enabled: boolean;
  onLocationChange?: (location: MapCoordinates) => void;
}) {
  useMapEvents({
    click(event) {
      if (enabled) {
        onLocationChange?.({
          latitude: event.latlng.lat,
          longitude: event.latlng.lng,
        });
      }
    },
  });

  return null;
}

export function PropertyMap({
  properties,
  center,
  editable = false,
  onLocationChange,
  userLocation,
  userAccuracy,
  locationAccuracy,
  followUser = false,
  height = 360,
}: {
  properties: MapProperty[];
  center?: MapCoordinates;
  editable?: boolean;
  onLocationChange?: (location: MapCoordinates) => void;
  userLocation?: MapCoordinates;
  userAccuracy?: number;
  locationAccuracy?: number;
  followUser?: boolean;
  height?: number;
}) {
  const validProperties = properties.filter((property) =>
    isValidLocation(property) && isWithinGoma(property.latitude, property.longitude),
  );
  const mapCenter = center && isWithinGoma(center.latitude, center.longitude)
    ? center
    : followUser && userLocation && isValidLocation(userLocation)
      ? userLocation
      : validProperties[0] ?? gomaCenter;
  const canEditLocation = editable && Boolean(onLocationChange);

  return (
    <>
      <div className="property-map" style={{ height }} role="region" aria-label="Carte des annonces">
        <MapContainer
          center={[mapCenter.latitude, mapCenter.longitude]}
          zoom={16}
          scrollWheelZoom
          attributionControl
        >
          <MapViewport
            properties={validProperties}
            center={mapCenter}
            userLocation={userLocation}
            followUser={followUser}
          />
          <MapLocationPicker enabled={canEditLocation} onLocationChange={onLocationChange} />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
          {userLocation && isValidLocation(userLocation) && (
            <>
              <Circle
                center={[userLocation.latitude, userLocation.longitude]}
                radius={Math.max(1, userAccuracy ?? 30)}
                pathOptions={{ color: '#2563eb', fillColor: '#3b82f6', fillOpacity: 0.12, weight: 1 }}
              />
              <CircleMarker
                center={[userLocation.latitude, userLocation.longitude]}
                radius={7}
                pathOptions={{ color: '#fff', fillColor: '#2563eb', fillOpacity: 1, weight: 2 }}
              >
                <Popup>Votre position actuelle</Popup>
              </CircleMarker>
            </>
          )}
          {locationAccuracy !== undefined &&
            Number.isFinite(locationAccuracy) &&
            locationAccuracy > 0 &&
            validProperties.length === 1 && (
              <Circle
                center={[validProperties[0].latitude, validProperties[0].longitude]}
                radius={locationAccuracy}
                pathOptions={{ color: '#2563eb', fillColor: '#3b82f6', fillOpacity: 0.12, weight: 1 }}
              />
            )}
          {validProperties.map((property) => (
            <Marker
              key={property.id}
              position={[property.latitude, property.longitude]}
              icon={propertyIcon}
              draggable={canEditLocation}
              eventHandlers={canEditLocation ? {
                dragend: (event) => {
                  const { lat, lng } = (event.target as LeafletMarker).getLatLng();
                  onLocationChange?.({ latitude: lat, longitude: lng });
                },
              } : undefined}
            >
              <Popup>
                <strong>{property.title}</strong>
                <br />
                {property.neighborhood}{property.address ? ` · ${property.address}` : ''}
                {property.id > 0 && (
                  <>
                    <br />
                    <a href={`/annonce/${property.id}`}>Voir l’annonce</a>
                  </>
                )}
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
      {properties.length > validProperties.length && (
        <p className="geo-message" role="status">
          {properties.length - validProperties.length} annonce(s) avec des coordonnées hors de la zone de Goma ne sont pas affichées sur la carte.
        </p>
      )}
    </>
  );
}
