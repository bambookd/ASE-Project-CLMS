import { SafeZone, Child } from "../data/mockData";

/**
 * Calculate distance between two coordinates using Haversine formula
 * Returns distance in meters
 */
function getDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * Check if a child is inside a safe zone
 */
export function isChildInSafeZone(child: Child, zone: SafeZone): boolean {
  if (!zone.active) return false;

  const childLat = child.currentLocation.latitude;
  const childLon = child.currentLocation.longitude;

  if (zone.shape === "rectangle" && zone.width && zone.height) {
    // Rectangle zone - check if point is within bounds
    const metersPerDegree = 111000;
    const halfWidth = zone.width / 2;
    const halfHeight = zone.height / 2;

    const widthDeg = halfWidth / metersPerDegree;
    const heightDeg =
      halfHeight /
      (metersPerDegree * Math.cos((zone.latitude * Math.PI) / 180));

    const minLon = zone.longitude - widthDeg;
    const maxLon = zone.longitude + widthDeg;
    const minLat = zone.latitude - heightDeg;
    const maxLat = zone.latitude + heightDeg;

    return (
      childLon >= minLon &&
      childLon <= maxLon &&
      childLat >= minLat &&
      childLat <= maxLat
    );
  } else {
    // Circle zone - check distance from center
    const distance = getDistance(
      childLat,
      childLon,
      zone.latitude,
      zone.longitude,
    );
    return distance <= zone.radius;
  }
}

/**
 * Check if a child is inside any of their active safe zones
 */
export function isChildInAnySafeZone(child: Child, zones: SafeZone[]): boolean {
  const childZones = zones.filter(
    (zone) => zone.childId === child.id && zone.active,
  );
  return childZones.some((zone) => isChildInSafeZone(child, zone));
}

/**
 * Get all safe zones that contain a child
 */
export function getSafeZonesContainingChild(
  child: Child,
  zones: SafeZone[],
): SafeZone[] {
  return zones.filter(
    (zone) =>
      zone.childId === child.id &&
      zone.active &&
      isChildInSafeZone(child, zone),
  );
}
