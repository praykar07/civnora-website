import { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, Loader2, LocateFixed, MapPin, Search } from 'lucide-react';
import { CivicIssue } from '../types';

export interface PickedPlaceDetails {
  lat: number;
  lng: number;
  formattedAddress?: string;
  city?: string;
  state?: string;
  pinCode?: string;
}

interface Props {
  coords: { lat: number; lng: number };
  accuracyMeters?: number | null;
  recenterKey?: number;
  locating?: boolean;
  nearbyIssues?: CivicIssue[];
  heightClass?: string;
  onPickCoords: (coords: { lat: number; lng: number }) => void;
  onPlaceSelected?: (details: PickedPlaceDetails) => void;
  onRequestLiveLocation?: () => void;
}

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

function AccuracyCircle({
  center,
  radiusMeters,
}: {
  center: { lat: number; lng: number };
  radiusMeters: number | null | undefined;
}) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map) return;
    if (!radiusMeters || radiusMeters <= 0) {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
      return;
    }

    if (!circleRef.current) {
      circleRef.current = new google.maps.Circle({
        map,
        center,
        radius: Math.min(radiusMeters, 5000),
        fillColor: '#2563EB',
        fillOpacity: 0.14,
        strokeColor: '#2563EB',
        strokeOpacity: 0.45,
        strokeWeight: 1.5,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter(center);
      circleRef.current.setRadius(Math.min(radiusMeters, 5000));
      circleRef.current.setMap(map);
    }
  }, [map, center.lat, center.lng, radiusMeters]);

  useEffect(() => {
    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, []);

  return null;
}

function MapCameraSync({
  center,
  accuracyMeters,
  recenterKey,
}: {
  center: { lat: number; lng: number };
  accuracyMeters?: number | null;
  recenterKey?: number;
}) {
  const map = useMap();
  const lastSyncedKeyRef = useRef<number>(0);

  useEffect(() => {
    if (!map || !recenterKey || recenterKey === lastSyncedKeyRef.current) return;
    lastSyncedKeyRef.current = recenterKey;

    if (accuracyMeters && accuracyMeters > 250) {
      // Fit the coarse accuracy radius cleanly so user sees their neighborhood context
      const deltaLat = Math.min(accuracyMeters / 111320, 0.08);
      const cosLat = Math.max(0.2, Math.cos((center.lat * Math.PI) / 180));
      const deltaLng = Math.min(accuracyMeters / (111320 * cosLat), 0.08);
      map.fitBounds({
        north: center.lat + deltaLat * 1.4,
        south: center.lat - deltaLat * 1.4,
        east: center.lng + deltaLng * 1.4,
        west: center.lng - deltaLng * 1.4,
      });
    } else {
      map.setCenter(center);
      const currentZoom = map.getZoom() ?? 14;
      map.setZoom(Math.max(currentZoom, 17));
    }
  }, [map, recenterKey, center.lat, center.lng, accuracyMeters]);

  return null;
}

interface LocationSuggestion {
  id: string;
  primaryText: string;
  secondaryText: string;
  placePrediction?: google.maps.places.PlacePrediction;
  geocoded?: PickedPlaceDetails;
}

export function PlacesSearchBar({
  onSelect,
}: {
  onSelect: (details: PickedPlaceDetails) => void;
}) {
  const map = useMap();
  const placesLibrary = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const onSelectRef = useRef(onSelect);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedQueryRef = useRef<string>('');
  const skipNextDebounceRef = useRef(false);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Close dropdown on outside click
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const searchViaServerGeocode = async (text: string): Promise<LocationSuggestion[]> => {
    const resp = await fetch(`/api/maps/search-location?q=${encodeURIComponent(text)}`);
    if (resp.status === 429) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      throw new Error('Google Maps quota reached. Click on the map to pin manually.');
    }
    const data = (await resp.json()) as {
      error?: string;
      results?: Array<{
        placeId: string;
        formattedAddress: string;
        city: string;
        state: string;
        pinCode: string;
        lat: number;
        lng: number;
      }>;
    };
    if (!resp.ok) {
      throw new Error(data.error || 'Unable to find matching locations.');
    }
    return (data.results || []).map((r, idx) => {
      const parts = r.formattedAddress.split(',');
      const primaryText = parts[0]?.trim() || r.formattedAddress;
      const secondaryText = parts.slice(1).join(',').trim() || [r.city, r.state, r.pinCode].filter(Boolean).join(', ');
      return {
        id: r.placeId || `geo-${idx}-${r.lat}-${r.lng}`,
        primaryText,
        secondaryText,
        geocoded: {
          lat: r.lat,
          lng: r.lng,
          formattedAddress: r.formattedAddress,
          city: r.city,
          state: r.state,
          pinCode: r.pinCode,
        },
      };
    });
  };

  const runSearch = async (rawText: string, cancelledRef?: { current: boolean }) => {
    const text = rawText.trim();
    if (text.length < 2) {
      setSuggestions([]);
      setOpen(false);
      setSearchError('');
      return;
    }

    lastFetchedQueryRef.current = text;
    setLoading(true);
    setSearchError('');

    try {
      let items: LocationSuggestion[] = [];

      // 1) Try modern Places API (New) AutocompleteSuggestion if loaded
      if (placesLibrary?.AutocompleteSuggestion) {
        try {
          if (!sessionTokenRef.current && placesLibrary.AutocompleteSessionToken) {
            sessionTokenRef.current = new placesLibrary.AutocompleteSessionToken();
          }
          const req: google.maps.places.AutocompleteRequest = {
            input: text,
            ...(sessionTokenRef.current ? { sessionToken: sessionTokenRef.current } : {}),
          };
          const { suggestions: rawSuggestions } =
            await placesLibrary.AutocompleteSuggestion.fetchAutocompleteSuggestions(req);

          items = (rawSuggestions || [])
            .map((s, idx) => {
              const pred = s.placePrediction;
              if (!pred) return null;
              return {
                id: pred.placeId || `pred-${idx}`,
                primaryText: pred.mainText?.text || pred.text?.text || text,
                secondaryText: pred.secondaryText?.text || '',
                placePrediction: pred,
              } as LocationSuggestion;
            })
            .filter((x): x is LocationSuggestion => x !== null);
        } catch (err: unknown) {
          const msg = String(err || '');
          if (msg.includes('OVER_QUERY_LIMIT') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            if (!cancelledRef?.current) {
              setSearchError('Google Maps quota reached. Click on the map to pin manually.');
              setSuggestions([]);
              setOpen(false);
            }
            return;
          }
          // Fall through cleanly to server-side Geocoding proxy
        }
      }

      // 2) Fallback to server-side Google Geocoding proxy if Places returned nothing
      if (items.length === 0) {
        items = await searchViaServerGeocode(text);
      }

      if (cancelledRef?.current) return;
      setSuggestions(items);
      setOpen(true);
      if (items.length === 0) {
        setSearchError('No matching locations found. Try adding a city or landmark name.');
      }
    } catch (err) {
      if (cancelledRef?.current) return;
      setSuggestions([]);
      setSearchError(err instanceof Error ? err.message : 'Unable to search locations right now.');
    } finally {
      if (!cancelledRef?.current) setLoading(false);
    }
  };

  // Debounced live autocomplete suggestions (primitive dependency `query` only)
  useEffect(() => {
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setOpen(false);
      setSearchError('');
      return;
    }
    if (trimmed === lastFetchedQueryRef.current) return;

    const cancelledRef = { current: false };
    const timer = setTimeout(() => {
      void runSearch(trimmed, cancelledRef);
    }, 350);

    return () => {
      cancelledRef.current = true;
      clearTimeout(timer);
    };
  }, [query]);

  const handleChooseSuggestion = async (item: LocationSuggestion) => {
    setOpen(false);
    setSearchError('');
    skipNextDebounceRef.current = true;
    const label = item.secondaryText ? `${item.primaryText}, ${item.secondaryText}` : item.primaryText;
    setQuery(label);
    lastFetchedQueryRef.current = label;

    if (item.geocoded) {
      if (map) {
        map.setCenter({ lat: item.geocoded.lat, lng: item.geocoded.lng });
        map.setZoom(17);
      }
      onSelectRef.current(item.geocoded);
      return;
    }

    if (item.placePrediction) {
      setLoading(true);
      try {
        const place = item.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['location', 'viewport', 'displayName', 'formattedAddress', 'addressComponents'],
        });
        // Reset session token after billable Place Details fetch completes
        sessionTokenRef.current = null;

        const loc = place.location;
        if (!loc) return;
        const lat = Number(loc.lat().toFixed(6));
        const lng = Number(loc.lng().toFixed(6));

        if (map) {
          if (place.viewport) {
            map.fitBounds(place.viewport);
          } else {
            map.setCenter({ lat, lng });
            map.setZoom(17);
          }
        }

        const comps = place.addressComponents || [];
        const pick = (types: string[]) =>
          comps.find((c) => types.some((t) => c.types.includes(t)))?.longText || '';

        const formatted = place.formattedAddress || place.displayName || label;
        setQuery(formatted);
        onSelectRef.current({
          lat,
          lng,
          formattedAddress: formatted,
          city:
            pick(['locality']) ||
            pick(['sublocality_level_1', 'sublocality']) ||
            pick(['administrative_area_level_2']),
          state: pick(['administrative_area_level_1']),
          pinCode: pick(['postal_code']),
        });
      } catch (err: unknown) {
        const msg = String(err || '');
        if (msg.includes('OVER_QUERY_LIMIT') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSearchError('Could not load details for that place. Try pressing Find or clicking on the map.');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div ref={wrapperRef} className="relative space-y-1">
      <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-[#2563EB] focus-within:border-[#2563EB]">
        <Search className="w-4 h-4 text-[#2563EB] shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void runSearch(query);
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          placeholder="Type street, area, landmark, or PIN code..."
          className="flex-1 min-w-0 text-sm text-[#142B4A] bg-transparent placeholder:text-slate-400 focus:outline-none"
          aria-label="Search issue location"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSuggestions([]);
              setOpen(false);
              setSearchError('');
              lastFetchedQueryRef.current = '';
            }}
            className="text-xs text-slate-400 hover:text-slate-700 px-1"
            aria-label="Clear search"
          >
            ✕
          </button>
        )}
        <button
          type="button"
          disabled={loading || query.trim().length < 2}
          onClick={() => void runSearch(query)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Find'}
        </button>
      </div>

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100"
        >
          {suggestions.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => void handleChooseSuggestion(item)}
                className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50 transition-colors flex items-start gap-2.5"
              >
                <MapPin className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-[#142B4A] truncate">{item.primaryText}</span>
                  {item.secondaryText && (
                    <span className="block text-xs text-slate-500 truncate">{item.secondaryText}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {searchError && (
        <p className="text-[11px] text-[#D97706] px-1">{searchError}</p>
      )}
    </div>
  );
}

export function GoogleLocationPicker({
  coords,
  accuracyMeters,
  recenterKey,
  locating = false,
  nearbyIssues = [],
  heightClass = 'h-[300px]',
  onPickCoords,
  onPlaceSelected,
  onRequestLiveLocation,
}: Props) {
  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className={`w-full ${heightClass} rounded-xl border border-amber-200 bg-amber-50 flex flex-col items-center justify-center p-5 text-center gap-2`}>
        <AlertTriangle className="w-6 h-6 text-amber-600" />
        <p className="text-xs font-semibold text-amber-900">Google Maps API key not configured</p>
        <p className="text-xs text-amber-800 max-w-xs">
          Enable Google Maps in project settings to display the interactive map pin picker.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="IN">
      <div className="space-y-2.5">
        <PlacesSearchBar
          onSelect={(details) => {
            onPickCoords({ lat: details.lat, lng: details.lng });
            onPlaceSelected?.(details);
          }}
        />

        <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 bg-slate-100`}>
          <GoogleMap
            defaultCenter={coords}
            defaultZoom={15}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={true}
            fullscreenControl={true}
            onClick={(ev) => {
              const latLng = ev.detail?.latLng;
              if (!latLng || !Number.isFinite(latLng.lat) || !Number.isFinite(latLng.lng)) return;
              onPickCoords({
                lat: Number(latLng.lat.toFixed(6)),
                lng: Number(latLng.lng.toFixed(6)),
              });
            }}
          >
            <MapCameraSync center={coords} accuracyMeters={accuracyMeters} recenterKey={recenterKey} />
            <AccuracyCircle center={coords} radiusMeters={accuracyMeters} />

            {/* Existing nearby issues for duplicate awareness */}
            {nearbyIssues.map((issue) => (
              <AdvancedMarker
                key={issue.issueId}
                position={{ lat: issue.latitude, lng: issue.longitude }}
                title={`${issue.title} (${issue.severity})`}
              >
                <Pin
                  background={issue.severity === 'Critical' || issue.isEmergency ? '#DC2626' : '#D97706'}
                  borderColor="#FFFFFF"
                  glyphColor="#FFFFFF"
                  scale={0.78}
                />
              </AdvancedMarker>
            ))}

            {/* Selected live / draggable issue pin */}
            <AdvancedMarker
              position={coords}
              draggable
              title="Drag to refine exact issue location"
              onDragEnd={(ev) => {
                if (!ev.latLng) return;
                onPickCoords({
                  lat: Number(ev.latLng.lat().toFixed(6)),
                  lng: Number(ev.latLng.lng().toFixed(6)),
                });
              }}
            >
              <Pin
                background="#2563EB"
                borderColor="#1E3A8A"
                glyphColor="#FFFFFF"
                scale={1.15}
              />
            </AdvancedMarker>
          </GoogleMap>

          {onRequestLiveLocation && (
            <button
              type="button"
              onClick={onRequestLiveLocation}
              disabled={locating}
              title="Center on my live GPS location"
              aria-label="Center on my live GPS location"
              className="absolute bottom-14 right-2.5 z-10 w-10 h-10 rounded-full bg-white hover:bg-slate-50 border border-slate-200 shadow-md flex items-center justify-center text-[#2563EB] disabled:opacity-60 transition-colors"
            >
              {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />}
            </button>
          )}

          <div className="pointer-events-none absolute bottom-2 left-2 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-md px-2.5 py-1 text-[11px] font-medium text-[#142B4A] flex items-center gap-1.5 shadow-sm">
            <MapPin className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Click map or drag blue pin for exact spot</span>
          </div>
        </div>
      </div>
    </APIProvider>
  );
}
