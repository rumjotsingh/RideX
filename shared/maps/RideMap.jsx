import { useEffect, useRef, useState } from "react";
import * as L from "leaflet";
import { MapContainer, Marker, Polyline, useMap, useMapEvents } from "react-leaflet";
import { maplibreGL } from "./openFreeMap.js";
import "leaflet/dist/leaflet.css";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  DEFAULT_MAP_CENTER,
  fetchOsrmRoute,
  MAP_ATTRIBUTION,
  MAP_TILE_URL
} from "./config.js";

const pickupIcon = L.divIcon({
  className: "ridex-div-icon",
  html: '<span class="ridex-map-marker ridex-map-marker-pickup"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12]
});
const destinationIcon = L.divIcon({
  className: "ridex-div-icon",
  html: '<span class="ridex-map-marker ridex-map-marker-destination"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12]
});
const driverIcon = L.divIcon({
  className: "ridex-div-icon",
  html: '<span class="ridex-map-marker ridex-map-marker-driver"></span>',
  iconSize: [26, 26],
  iconAnchor: [13, 13]
});

function toPoint(place) {
  if (!place) return null;
  const latitude = Number(place.latitude ?? place.lat);
  const longitude = Number(place.longitude ?? place.lng);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  return [latitude, longitude];
}

function OpenFreeMapLayer({ onReady, onError }) {
  const map = useMap();
  const callbacks = useRef({ onReady, onError });
  callbacks.current = { onReady, onError };

  useEffect(() => {
    const layer = maplibreGL({ style: MAP_TILE_URL }).addTo(map);
    const maplibreMap = layer.getMaplibreMap();
    const handleLoad = () => callbacks.current.onReady();
    const handleError = (event) => {
      if (event.error) callbacks.current.onError(event.error.message);
    };
    maplibreMap.on("load", handleLoad);
    maplibreMap.on("error", handleError);
    map.attributionControl.addAttribution(MAP_ATTRIBUTION);
    return () => {
      maplibreMap.off("load", handleLoad);
      maplibreMap.off("error", handleError);
      if (map.hasLayer(layer)) map.removeLayer(layer);
      map.attributionControl.removeAttribution(MAP_ATTRIBUTION);
    };
  }, [map]);

  return null;
}

function MapViewport({ pickup, destination, routeFrom, routeTo, driverLocation, currentLocation }) {
  const map = useMap();
  const lastRouteKey = useRef("");
  const pickupPoint = toPoint(pickup);
  const destinationPoint = toPoint(destination);
  const fromPoint = toPoint(routeFrom);
  const toPointValue = toPoint(routeTo);
  const driverPoint = toPoint(driverLocation);
  const currentPoint = toPoint(currentLocation);

  useEffect(() => {
    const routePoints = [fromPoint, toPointValue].filter(Boolean);
    if (routePoints.length === 2) {
      const key = routePoints.flat().join(",");
      if (key !== lastRouteKey.current) {
        const points = [...routePoints, driverPoint].filter(Boolean);
        map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 });
        lastRouteKey.current = key;
      }
      return;
    }

    const center = driverPoint || currentPoint || pickupPoint || destinationPoint;
    if (center) map.setView(center, 15);
  }, [
    map,
    fromPoint?.[0],
    fromPoint?.[1],
    toPointValue?.[0],
    toPointValue?.[1],
    driverPoint?.[0],
    driverPoint?.[1],
    currentPoint?.[0],
    currentPoint?.[1],
    pickupPoint?.[0],
    pickupPoint?.[1],
    destinationPoint?.[0],
    destinationPoint?.[1]
  ]);

  return null;
}

function MapClickHandler({ onMapPick }) {
  useMapEvents({
    click({ latlng }) {
      onMapPick?.({ latitude: latlng.lat, longitude: latlng.lng });
    }
  });
  return null;
}

function RoutePolyline({ route }) {
  const map = useMap();

  useEffect(() => {
    if (route?.positions?.length > 1) {
      map.fitBounds(L.latLngBounds(route.positions), { padding: [40, 40], maxZoom: 15 });
    }
  }, [map, route]);

  if (!route?.positions?.length) return null;
  return (
    <Polyline
      positions={route.positions}
      pathOptions={{ color: "#3158e8", weight: 6, opacity: 0.88 }}
    />
  );
}

function useRoute(from, to) {
  const [route, setRoute] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const fromPoint = toPoint(from);
  const toPointValue = toPoint(to);

  useEffect(() => {
    if (!fromPoint || !toPointValue) {
      setRoute(null);
      setLoading(false);
      setError("");
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchOsrmRoute(
      { latitude: fromPoint[0], longitude: fromPoint[1] },
      { latitude: toPointValue[0], longitude: toPointValue[1] },
      controller.signal
    )
      .then(setRoute)
      .catch((requestError) => {
        if (requestError.name !== "AbortError") {
          setRoute(null);
          setError(requestError.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [fromPoint?.[0], fromPoint?.[1], toPointValue?.[0], toPointValue?.[1]]);

  return { route, loading, error };
}

export function RideMap({
  className = "",
  pickup,
  destination,
  driverLocation,
  currentLocation,
  routeFrom = pickup,
  routeTo = destination,
  onMapPick
}) {
  const { route, loading, error } = useRoute(routeFrom, routeTo);
  const [tilesReady, setTilesReady] = useState(false);
  const [tileError, setTileError] = useState("");
  const pickupPoint = toPoint(pickup);
  const destinationPoint = toPoint(destination);
  const driverPoint = toPoint(driverLocation);
  const currentPoint = toPoint(currentLocation);
  const routeNeedsCoordinates = Boolean(
    routeFrom &&
    routeTo &&
    (!toPoint(routeFrom) || !toPoint(routeTo))
  );
  const initialCenter = pickupPoint || currentPoint || driverPoint || DEFAULT_MAP_CENTER;

  return (
    <div className={`ridex-map ${className}`}>
      <MapContainer
        center={initialCenter}
        zoom={13}
        minZoom={2}
        zoomControl
        scrollWheelZoom={false}
        className="ridex-map-canvas"
      >
        <OpenFreeMapLayer
          onReady={() => {
            setTilesReady(true);
            setTileError("");
          }}
          onError={setTileError}
        />
        <MapViewport
          pickup={pickup}
          destination={destination}
          routeFrom={routeFrom}
          routeTo={routeTo}
          driverLocation={driverLocation}
          currentLocation={currentLocation}
        />
        <MapClickHandler onMapPick={onMapPick} />
        {pickupPoint && <Marker position={pickupPoint} icon={pickupIcon} title="Pickup" />}
        {destinationPoint && <Marker position={destinationPoint} icon={destinationIcon} title="Destination" />}
        {driverPoint && <Marker position={driverPoint} icon={driverIcon} title="Driver location" />}
        {!driverPoint && currentPoint && <Marker position={currentPoint} icon={driverIcon} title="Your location" />}
        <RoutePolyline route={route} />
      </MapContainer>
      {!tilesReady && !tileError && <div className="ridex-map-loading" role="status">Loading OpenFreeMap…</div>}
      {tileError && <div className="ridex-map-error" role="alert">Map tiles failed to load: {tileError}</div>}
      {(loading || error || route) && (
        <div className={`ridex-route-summary ${error ? "ridex-route-error" : ""}`} role={error ? "alert" : "status"}>
          {loading && "Calculating route…"}
          {!loading && error && error}
          {!loading && !error && route && `${route.distanceKm.toFixed(1)} km · ${route.durationMinutes} min`}
        </div>
      )}
      {!loading && !error && !route && routeNeedsCoordinates && (
        <div className="ridex-route-summary" role="status">
          Select both locations from search or the map to calculate a route.
        </div>
      )}
      {onMapPick && <span className="ridex-map-hint">Tap the map to set the selected location</span>}
    </div>
  );
}
