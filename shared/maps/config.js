const environment = import.meta.env;

export const MAP_TILE_URL =
  environment.VITE_MAP_TILE_URL || "https://tiles.openfreemap.org/styles/liberty";
export const PHOTON_URL =
  environment.VITE_PHOTON_URL || "https://photon.komoot.io/api/";
export const OSRM_URL =
  (environment.VITE_OSRM_URL || "https://router.project-osrm.org/route/v1/driving").replace(/\/+$/, "");
export const MAP_ATTRIBUTION =
  '© <a href="https://www.openfreemap.org/">OpenFreeMap</a> · © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
export const DEFAULT_MAP_CENTER = [28.4595, 77.0266];

function photonFeatureToPlace(feature) {
  const [longitude, latitude] = feature.geometry?.coordinates || [];
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  const properties = feature.properties || {};
  const street = [properties.housenumber, properties.street].filter(Boolean).join(" ");
  const locality = properties.city || properties.locality || properties.district;
  const parts = [
    properties.name,
    street,
    locality,
    properties.state,
    properties.postcode,
    properties.country
  ].filter((part) => typeof part === "string" && part.trim());
  const uniqueParts = parts.filter((part, index) =>
    parts.findIndex((candidate) => candidate.toLowerCase() === part.toLowerCase()) === index
  );
  const address = uniqueParts.join(", ") || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;

  return {
    address,
    name: properties.name || address,
    latitude,
    longitude
  };
}

export async function searchPhotonPlaces(query, bias, signal) {
  const url = new URL(PHOTON_URL);
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "6");
  if (Number.isFinite(bias?.latitude) && Number.isFinite(bias?.longitude)) {
    url.searchParams.set("lat", String(bias.latitude));
    url.searchParams.set("lon", String(bias.longitude));
  }

  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Place search failed (${response.status}).`);
  const result = await response.json();
  return (result.features || []).map(photonFeatureToPlace).filter(Boolean);
}

export async function reverseGeocodePhoton(latitude, longitude, signal) {
  const reverseUrl = new URL("/reverse", new URL(PHOTON_URL).origin);
  reverseUrl.searchParams.set("lat", String(latitude));
  reverseUrl.searchParams.set("lon", String(longitude));

  const response = await fetch(reverseUrl, { signal });
  if (!response.ok) throw new Error(`Address lookup failed (${response.status}).`);
  const result = await response.json();
  return result.features?.map(photonFeatureToPlace).find(Boolean) || null;
}

export async function fetchOsrmRoute(from, to, signal) {
  const coordinates = `${from.longitude},${from.latitude};${to.longitude},${to.latitude}`;
  const url = `${OSRM_URL}/${coordinates}?overview=full&geometries=geojson&steps=false`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Route request failed (${response.status}).`);

  const result = await response.json();
  const route = result.routes?.[0];
  if (result.code !== "Ok" || !route?.geometry?.coordinates?.length) {
    throw new Error(result.message || "No route is available for these locations.");
  }

  return {
    positions: route.geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude]),
    distanceKm: route.distance / 1000,
    durationMinutes: Math.max(1, Math.ceil(route.duration / 60))
  };
}
