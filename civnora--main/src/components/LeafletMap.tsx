import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { CivicIssue } from '../types';
import { TranslationDict } from '../i18n/translations';

interface Props {
  issues: CivicIssue[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  pickMode?: boolean;
  pickedCoords?: { lat: number; lng: number };
  userLocation?: { lat: number; lng: number; accuracy?: number } | null;
  recenterKey?: number;
  t: TranslationDict;
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
  onSelectIssue?: (issue: CivicIssue) => void;
}

function getMarkerHex(issue: CivicIssue): string {
  if (issue.status === 'Resolved' || issue.status === 'Closed') return '#16A34A'; // Green
  if (issue.severity === 'Critical' || issue.isEmergency) return '#DC2626'; // Red
  if (issue.status === 'Work in Progress' || issue.status === 'Assigned') return '#EA580C'; // Orange
  if (issue.status === 'Under Review' || issue.status === 'Verified') return '#2563EB'; // Blue
  return '#D97706'; // Yellow/Amber pending
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function LeafletMap({
  issues,
  center = [18.5204, 73.8567],
  zoom = 13,
  heightClass = 'h-[520px]',
  pickMode = false,
  pickedCoords,
  userLocation,
  recenterKey = 0,
  t,
  onPickCoords,
  onSelectIssue,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pickMarkerRef = useRef<L.Marker | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const userCircleRef = useRef<L.Circle | null>(null);
  const [currentZoom, setCurrentZoom] = useState(zoom);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    layerGroupRef.current = group;
    mapRef.current = map;

    map.on('zoomend', () => {
      setCurrentZoom(map.getZoom());
    });

    if (pickMode && onPickCoords) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onPickCoords({ lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)) });
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      pickMarkerRef.current = null;
      userMarkerRef.current = null;
      userCircleRef.current = null;
    };
  }, []);

  // Render live user GPS position marker + accuracy circle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!userLocation) {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      if (userCircleRef.current) {
        userCircleRef.current.remove();
        userCircleRef.current = null;
      }
      return;
    }

    const latLng: [number, number] = [userLocation.lat, userLocation.lng];
    const radius = Math.min(Math.max(userLocation.accuracy || 40, 15), 2500);

    if (!userCircleRef.current) {
      userCircleRef.current = L.circle(latLng, {
        radius,
        color: '#2563EB',
        weight: 1.5,
        opacity: 0.45,
        fillColor: '#2563EB',
        fillOpacity: 0.1,
      }).addTo(map);
    } else {
      userCircleRef.current.setLatLng(latLng);
      userCircleRef.current.setRadius(radius);
    }

    if (!userMarkerRef.current) {
      const gpsIcon = L.divIcon({
        className: '',
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#2563EB;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(37,99,235,0.28),0 2px 8px rgba(20,43,74,0.35);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      userMarkerRef.current = L.marker(latLng, { icon: gpsIcon, zIndexOffset: 1000 })
        .addTo(map)
        .bindPopup(
          `<div style="font-family:DM Sans,sans-serif;font-size:12px;color:#142B4A;">
            <strong>Your live location</strong>
            <div style="font-family:JetBrains Mono,monospace;font-size:11px;color:#475569;margin-top:2px;">
              ${userLocation.lat.toFixed(5)}, ${userLocation.lng.toFixed(5)}
            </div>
            ${userLocation.accuracy ? `<div style="font-size:11px;color:#64748B;">Accuracy ±${Math.round(userLocation.accuracy)} m</div>` : ''}
          </div>`,
        );
    } else {
      userMarkerRef.current.setLatLng(latLng);
    }
  }, [userLocation?.lat, userLocation?.lng, userLocation?.accuracy]);

  // Smoothly center on user's live location when explicitly requested or when first acquired
  const lastRecenterKeyRef = useRef<number>(0);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation || recenterKey === 0) return;
    if (recenterKey === lastRecenterKeyRef.current) return;
    lastRecenterKeyRef.current = recenterKey;
    map.flyTo([userLocation.lat, userLocation.lng], Math.max(map.getZoom(), 15), { duration: 0.8 });
  }, [recenterKey, userLocation?.lat, userLocation?.lng]);

  // Re-center smoothly when center prop changes significantly
  useEffect(() => {
    if (!mapRef.current || !pickedCoords) return;
    if (pickMode) {
      mapRef.current.setView([pickedCoords.lat, pickedCoords.lng], Math.max(mapRef.current.getZoom(), 14));
      if (!pickMarkerRef.current) {
        const pinIcon = L.divIcon({
          className: '',
          html: `<div style="width:22px;height:22px;border-radius:9999px;background:#2563EB;border:3px solid #fff;box-shadow:0 4px 12px rgba(20,43,74,0.35);"></div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
        pickMarkerRef.current = L.marker([pickedCoords.lat, pickedCoords.lng], {
          icon: pinIcon,
          draggable: true,
        }).addTo(mapRef.current);
        pickMarkerRef.current.on('dragend', () => {
          const pos = pickMarkerRef.current?.getLatLng();
          if (pos && onPickCoords) {
            onPickCoords({ lat: Number(pos.lat.toFixed(6)), lng: Number(pos.lng.toFixed(6)) });
          }
        });
      } else {
        pickMarkerRef.current.setLatLng([pickedCoords.lat, pickedCoords.lng]);
      }
    }
  }, [pickedCoords?.lat, pickedCoords?.lng, pickMode]);

  // Render clustered or individual color-coded markers
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (!pickMode && currentZoom <= 11 && issues.length > 2) {
      // Lightweight spatial grid clustering at wide zoom levels
      const buckets = new Map<string, CivicIssue[]>();
      const cell = 0.03;
      issues.forEach((issue) => {
        const key = `${Math.round(issue.latitude / cell)}_${Math.round(issue.longitude / cell)}`;
        const arr = buckets.get(key) || [];
        arr.push(issue);
        buckets.set(key, arr);
      });

      buckets.forEach((items) => {
        const avgLat = items.reduce((s, i) => s + i.latitude, 0) / items.length;
        const avgLng = items.reduce((s, i) => s + i.longitude, 0) / items.length;
        if (items.length > 1) {
          const hasCritical = items.some((i) => i.severity === 'Critical' || i.isEmergency);
          const color = hasCritical ? '#DC2626' : '#142B4A';
          const icon = L.divIcon({
            className: '',
            html: `<div style="width:36px;height:36px;border-radius:9999px;background:${color};color:#fff;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 4px 12px rgba(20,43,74,0.3);font-family:JetBrains Mono,monospace;">${items.length}</div>`,
            iconSize: [36, 36],
            iconAnchor: [18, 18],
          });
          const m = L.marker([avgLat, avgLng], { icon }).addTo(group);
          m.on('click', () => map.setView([avgLat, avgLng], currentZoom + 2));
        } else {
          addSingleMarker(items[0], group);
        }
      });
    } else {
      issues.forEach((issue) => addSingleMarker(issue, group));
    }

    function addSingleMarker(issue: CivicIssue, targetGroup: L.LayerGroup) {
      const color = getMarkerHex(issue);
      const size = issue.isEmergency || issue.severity === 'Critical' ? 20 : 16;
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid #fff;box-shadow:0 3px 10px rgba(20,43,74,0.35);"></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });
      const marker = L.marker([issue.latitude, issue.longitude], { icon }).addTo(targetGroup);

      const safeTitle = escapeHtml(issue.title);
      const safeAddr = escapeHtml(`${issue.address}, ${issue.city}`);
      const safeStatus = escapeHtml(t.statuses[issue.status] || issue.status);
      const safeSev = escapeHtml(t.severities[issue.severity] || issue.severity);
      const safeCat = escapeHtml(t.categories[issue.category] || issue.category);
      const btnId = `map-open-${escapeHtml(issue.issueId)}`;

      marker.bindPopup(
        `<div style="font-family:DM Sans,sans-serif;color:#142B4A;">
          <div style="font-size:11px;color:#64748B;margin-bottom:4px;">${safeCat} · <strong style="color:${color};">${safeStatus}</strong> · ${safeSev}</div>
          <div style="font-family:Plus Jakarta Sans,sans-serif;font-weight:700;font-size:13px;line-height:1.3;margin-bottom:6px;">${safeTitle}</div>
          <div style="font-size:11px;color:#475569;margin-bottom:8px;">${safeAddr}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;">
            <span style="font-family:JetBrains Mono,monospace;color:#0D9488;font-weight:600;">${issue.likeCount} supports</span>
            ${onSelectIssue ? `<button id="${btnId}" style="background:#2563EB;color:#fff;border:none;border-radius:6px;padding:5px 10px;font-size:11px;font-weight:600;cursor:pointer;">${escapeHtml(t.actions.viewDetails)}</button>` : ''}
          </div>
        </div>`,
      );

      if (onSelectIssue) {
        marker.on('popupopen', () => {
          const el = document.getElementById(btnId);
          if (el) {
            el.onclick = () => onSelectIssue(issue);
          }
        });
      }
    }
  }, [issues, currentZoom, pickMode, t]);

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 bg-slate-100`}>
      <div ref={containerRef} className="w-full h-full" />
      {!pickMode && (
        <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-2 flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#142B4A]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" /> Resolved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" /> Under Review
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EA580C]" /> In Progress
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" /> Critical
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" /> Pending
          </span>
          {userLocation && (
            <span className="inline-flex items-center gap-1.5 pl-2 border-l border-slate-200 text-[#2563EB] font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] ring-2 ring-blue-200" /> You (Live)
            </span>
          )}
        </div>
      )}
    </div>
  );
}
