export interface ShelterMatchLocation {
  latitude: number | null;
  longitude: number | null;
  district: string;
}

export interface ShelterMatchCandidate extends ShelterMatchLocation {
  id: string;
  name: string;
  status: string;
  availableSpaces: number;
}

export interface RankedShelter extends ShelterMatchCandidate {
  distanceKm: number | null;
  sameDistrict: boolean;
}

function getValidCoordinates(location: ShelterMatchLocation): { latitude: number; longitude: number } | null {
  const { latitude, longitude } = location;
  if (
    latitude === null ||
    longitude === null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 ||
    (latitude === 0 && longitude === 0)
  ) {
    return null;
  }
  return { latitude, longitude };
}

function hasSameDistrict(first: string, second: string): boolean {
  const normalize = (district: string) =>
    district.trim().replace(/\s+district$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const firstNormalized = normalize(first);
  const secondNormalized = normalize(second);
  if (!firstNormalized || !secondNormalized) return false;
  const containsWholeName = (text: string, name: string) => ` ${text} `.includes(` ${name} `);
  return firstNormalized === secondNormalized ||
    containsWholeName(firstNormalized, secondNormalized) ||
    containsWholeName(secondNormalized, firstNormalized);
}

export function calculateDistanceKm(
  first: ShelterMatchLocation,
  second: ShelterMatchLocation
): number | null {
  const firstCoordinates = getValidCoordinates(first);
  const secondCoordinates = getValidCoordinates(second);
  if (!firstCoordinates || !secondCoordinates) return null;

  const toRadians = (degrees: number) => degrees * Math.PI / 180;
  const latitudeDelta = toRadians(secondCoordinates.latitude - firstCoordinates.latitude);
  const longitudeDelta = toRadians(secondCoordinates.longitude - firstCoordinates.longitude);
  const haversine = Math.min(1,
    Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(toRadians(firstCoordinates.latitude)) *
        Math.cos(toRadians(secondCoordinates.latitude)) *
        Math.sin(longitudeDelta / 2) ** 2
  );
  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

export function rankEligibleShelters(
  request: ShelterMatchLocation,
  shelters: readonly ShelterMatchCandidate[],
  affectedCount: number
): RankedShelter[] {
  return shelters
    .map((shelter, index) => ({
      shelter,
      index,
      distanceKm: calculateDistanceKm(request, shelter),
      sameDistrict: hasSameDistrict(request.district, shelter.district)
    }))
    .filter(({ shelter, distanceKm, sameDistrict }) =>
      shelter.status.trim().toLowerCase() === 'open' &&
      shelter.availableSpaces >= affectedCount &&
      (distanceKm !== null || sameDistrict)
    )
    .sort((first, second) => {
      if (first.distanceKm !== null && second.distanceKm !== null) {
        return first.distanceKm - second.distanceKm || first.index - second.index;
      }
      if (first.distanceKm !== null) return -1;
      if (second.distanceKm !== null) return 1;
      return Number(second.sameDistrict) - Number(first.sameDistrict) || first.index - second.index;
    })
    .map(({ shelter, distanceKm, sameDistrict }) => ({ ...shelter, distanceKm, sameDistrict }));
}

export function rankLocationsByDistance<T extends ShelterMatchLocation>(
  origin: ShelterMatchLocation,
  locations: readonly T[]
): Array<T & { distanceKm: number | null; sameDistrict: boolean }> {
  return locations
    .map((location, index) => ({
      location,
      index,
      distanceKm: calculateDistanceKm(origin, location),
      sameDistrict: hasSameDistrict(origin.district, location.district)
    }))
    .sort((first, second) => {
      if (first.distanceKm !== null && second.distanceKm !== null) {
        return first.distanceKm - second.distanceKm || first.index - second.index;
      }
      if (first.distanceKm !== null) return -1;
      if (second.distanceKm !== null) return 1;
      return Number(second.sameDistrict) - Number(first.sameDistrict) || first.index - second.index;
    })
    .map(({ location, distanceKm, sameDistrict }) => ({ ...location, distanceKm, sameDistrict }));
}
