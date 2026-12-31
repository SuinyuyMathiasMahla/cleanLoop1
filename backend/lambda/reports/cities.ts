// The cities the platform serves, from backend/config/cities.json. The app shows their
// names, areas and contacts, and the public feed is kept to one of them.
import config from '../../config/cities.json';
import { haversineKm } from './rules';

export interface City {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  /** How far from the middle the city is served. */
  radiusKm: number;
}

export const servedCities: City[] = config.cities;

/** The city a point is in: the nearest one that reaches it, if any does. */
export function cityAt(cities: City[], lat: unknown, lng: unknown): City | undefined {
  if (lat == null || lng == null || lat === '' || lng === '') return undefined;
  return cities
    .map((city) => ({
      city,
      km: haversineKm(Number(lat), Number(lng), city.latitude, city.longitude),
    }))
    .filter(({ city, km }) => km <= city.radiusKm)
    .sort((a, b) => a.km - b.km)[0]?.city;
}
