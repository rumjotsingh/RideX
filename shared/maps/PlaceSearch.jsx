import { useEffect, useRef, useState } from "react";
import { searchPhotonPlaces } from "./config.js";

export function PlaceSearch({ id, value, onChange, onSelect, bias, placeholder }) {
  const [places, setPlaces] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const selectedAddress = useRef(null);

  useEffect(() => {
    if (selectedAddress.current === value) {
      selectedAddress.current = null;
      return undefined;
    }
    selectedAddress.current = null;

    const query = value.trim();
    if (query.length < 2) {
      setPlaces([]);
      setLoading(false);
      setError("");
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const results = await searchPhotonPlaces(query, bias, controller.signal);
        setPlaces(results);
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setPlaces([]);
          setError(requestError.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, bias?.latitude, bias?.longitude]);

  function choosePlace(place) {
    selectedAddress.current = place.address;
    onSelect(place);
    setPlaces([]);
    setError("");
  }

  return (
    <div className="photon-search">
      <input
        id={id}
        className="text-field"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={places.length > 0}
        aria-controls={`${id}-suggestions`}
      />
      {value && (
        <button
          className="photon-clear"
          type="button"
          aria-label={`Clear ${id} location`}
          onClick={() => {
            onChange("");
            setPlaces([]);
            setError("");
          }}
        >
          ×
        </button>
      )}
      {loading && <span className="photon-search-status" role="status">Searching places…</span>}
      {error && <span className="photon-search-error" role="alert">{error}</span>}
      {places.length > 0 && (
        <div className="photon-suggestions" id={`${id}-suggestions`} role="listbox">
          {places.map((place) => (
            <button
              className="photon-suggestion"
              key={`${place.latitude}:${place.longitude}:${place.address}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choosePlace(place)}
              role="option"
              type="button"
            >
              <strong>{place.name}</strong>
              <small>{place.address}</small>
            </button>
          ))}
          <div className="photon-attribution">Photon · © OpenStreetMap contributors</div>
        </div>
      )}
    </div>
  );
}
