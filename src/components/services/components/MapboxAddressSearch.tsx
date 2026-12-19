import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MAPBOX_ACCESS_TOKEN, isMapboxConfigured } from '../../../config/mapbox';

const SUGGEST_URL = 'https://api.mapbox.com/search/searchbox/v1/suggest';
const RETRIEVE_URL = 'https://api.mapbox.com/search/searchbox/v1/retrieve';

export interface MapboxAddressResult {
  formattedAddress: string;
  lat: number;
  lng: number;
}

interface Suggestion {
  mapboxId: string;
  name: string;
  fullAddress: string;
}

interface MapboxAddressSearchProps {
  onSelect: (result: MapboxAddressResult) => void;
  placeholder?: string;
  disabled?: boolean;
}

function createSessionToken(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function MapboxAddressSearch({ onSelect, placeholder, disabled }: MapboxAddressSearchProps) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sessionTokenRef = useRef(createSessionToken());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const runSuggest = useCallback((text: string) => {
    if (!isMapboxConfigured()) {
      setError('Mapbox is not configured (missing VITE_MAPBOX_ACCESS_TOKEN).');
      return;
    }
    if (!text || text.trim().length < 3) {
      setSuggestions([]);
      setOpen(false);
      return;
    }

    setLoading(true);
    setError(null);

    const url = new URL(SUGGEST_URL);
    url.searchParams.set('q', text);
    url.searchParams.set('access_token', MAPBOX_ACCESS_TOKEN);
    url.searchParams.set('session_token', sessionTokenRef.current);
    url.searchParams.set('limit', '5');
    url.searchParams.set('country', 'us');
    url.searchParams.set('types', 'address,place,street');

    fetch(url.toString())
      .then(res => {
        if (!res.ok) throw new Error(`Mapbox suggest failed (${res.status})`);
        return res.json();
      })
      .then(data => {
        const results: Suggestion[] = (data?.suggestions || []).map((s: any) => ({
          mapboxId: s.mapbox_id,
          name: s.name || '',
          fullAddress: s.full_address || s.place_formatted || s.name || '',
        }));
        setSuggestions(results);
        setOpen(results.length > 0);
      })
      .catch(err => {
        console.error('[MapboxAddressSearch] suggest error:', err);
        setError('Could not look up addresses right now. Please try again.');
        setSuggestions([]);
        setOpen(false);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runSuggest(text), 300);
  };

  const handleSelect = (suggestion: Suggestion) => {
    setOpen(false);
    setLoading(true);
    setError(null);

    const url = new URL(`${RETRIEVE_URL}/${encodeURIComponent(suggestion.mapboxId)}`);
    url.searchParams.set('access_token', MAPBOX_ACCESS_TOKEN);
    url.searchParams.set('session_token', sessionTokenRef.current);

    fetch(url.toString())
      .then(res => {
        if (!res.ok) throw new Error(`Mapbox retrieve failed (${res.status})`);
        return res.json();
      })
      .then(data => {
        const feature = data?.features?.[0];
        const coords = feature?.geometry?.coordinates;
        const formattedAddress = feature?.properties?.full_address || suggestion.fullAddress;

        if (!feature || !Array.isArray(coords) || coords.length < 2) {
          throw new Error('Mapbox did not return valid coordinates for this address');
        }

        const [lng, lat] = coords;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          throw new Error('Mapbox returned invalid coordinates for this address');
        }

        setQuery(formattedAddress);
        sessionTokenRef.current = createSessionToken();
        onSelect({ formattedAddress, lat, lng });
      })
      .catch(err => {
        console.error('[MapboxAddressSearch] retrieve error:', err);
        setError('Could not retrieve that address. Please pick another suggestion.');
      })
      .finally(() => setLoading(false));
  };

  return (
    <div className="mapbox-address-search">
      <input
        type="text"
        className="mapbox-address-search__input"
        value={query}
        onChange={handleChange}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder || 'Search for the company address…'}
        disabled={disabled}
        autoComplete="off"
      />
      {loading && <span className="mapbox-address-search__status">Searching…</span>}
      {error && <div className="mapbox-address-search__error">{error}</div>}
      {open && suggestions.length > 0 && (
        <ul className="mapbox-address-search__dropdown">
          {suggestions.map(s => (
            <li
              key={s.mapboxId}
              className="mapbox-address-search__option"
              onMouseDown={() => handleSelect(s)}
            >
              <span className="mapbox-address-search__option-name">{s.name}</span>
              <span className="mapbox-address-search__option-address">{s.fullAddress}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default MapboxAddressSearch;
