export interface DetectedLocation {
  lat: number;
  lng: number;
  accuracy: number;
  usedFallback: boolean;
}

export interface GeoDetectError {
  code: 'UNSUPPORTED' | 'PERMISSION_DENIED' | 'POSITION_UNAVAILABLE' | 'TIMEOUT' | 'UNKNOWN';
  message: string;
}

/**
 * Two-stage browser geolocation:
 * 1) High-accuracy GPS fix (10s timeout)
 * 2) Automatic fallback to network/Wi-Fi accuracy (12s timeout, cached up to 60s)
 *    for indoor laptops, desktops, and preview iframes where hardware GPS times out.
 * Never attempts to bypass PERMISSION_DENIED.
 */
export function detectBrowserLocation(): Promise<DetectedLocation> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject({
        code: 'UNSUPPORTED',
        message: 'Location detection is not supported in this browser. Search or click on the map to pin your location.',
      } satisfies GeoDetectError);
      return;
    }

    const toResult = (pos: GeolocationPosition, usedFallback: boolean): DetectedLocation => ({
      lat: Number(pos.coords.latitude.toFixed(6)),
      lng: Number(pos.coords.longitude.toFixed(6)),
      accuracy: Math.max(0, Math.round(pos.coords.accuracy || 0)),
      usedFallback,
    });

    const handleFailure = (err: GeolocationPositionError) => {
      if (err.code === err.PERMISSION_DENIED) {
        reject({
          code: 'PERMISSION_DENIED',
          message:
            'Location permission is blocked. Click the lock/location icon in your browser address bar to allow location access, then tap Retry.',
        } satisfies GeoDetectError);
        return;
      }
      if (err.code === err.TIMEOUT) {
        reject({
          code: 'TIMEOUT',
          message:
            'Location request timed out. Check that device location services are turned on, or search/click directly on the map.',
        } satisfies GeoDetectError);
        return;
      }
      if (err.code === err.POSITION_UNAVAILABLE) {
        reject({
          code: 'POSITION_UNAVAILABLE',
          message:
            'Your device could not determine its position right now. Search an address or click directly on the map to drop your pin.',
        } satisfies GeoDetectError);
        return;
      }
      reject({
        code: 'UNKNOWN',
        message: 'Unable to read your live location. You can still search or click on the map to set the exact spot.',
      } satisfies GeoDetectError);
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(toResult(pos, false)),
      (err) => {
        // Respect explicit permission denial immediately
        if (err.code === err.PERMISSION_DENIED) {
          handleFailure(err);
          return;
        }
        // Otherwise retry with network/Wi-Fi accuracy (fast and reliable indoors)
        navigator.geolocation.getCurrentPosition(
          (fallbackPos) => resolve(toResult(fallbackPos, true)),
          (fallbackErr) => handleFailure(fallbackErr),
          {
            enableHighAccuracy: false,
            timeout: 12000,
            maximumAge: 60000,
          },
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 5000,
      },
    );
  });
}
