export function isWithinGoma(latitude: number, longitude: number) {
  return Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
  latitude >= -1.8 &&
  latitude <= -1.5 &&
  longitude >= 29.05 &&
  longitude <= 29.35;
}
