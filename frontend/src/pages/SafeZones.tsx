import { useEffect } from "react";
import { useSafeZones, SafeZone } from "../context/SafeZonesContext";
import { useChildren } from "../context/ChildrenContext";
import { useAlerts } from "../context/AlertsContext";
import { Trash2, MapPin, Shield, Info, Loader2 } from "lucide-react";
import { format } from "date-fns";

interface SafeZonesProps {
  onNavigate?: (page: string) => void;
}

export default function SafeZones({ onNavigate }: SafeZonesProps) {
  const { safeZones, deleteSafeZone, fetchSafeZones, loading, deletingZoneId } = useSafeZones();
  const { children } = useChildren();

  useEffect(() => {
    // Fetch safe zones for all children on mount
    children.forEach(child => {
      fetchSafeZones(child.id);
    });
  }, [children.length]);

  const handleDelete = async (childId: string, zoneId: string) => {
    if (!confirm("Are you sure you want to delete this safe zone?")) {
      return;
    }

    try {
      await deleteSafeZone(childId, zoneId);
    } catch (error) {
      console.error("Failed to delete safe zone:", error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-3xl font-bold text-gray-900 mb-2">
            Safe Zones Management
          </h2>
          <p className="text-gray-600">
            Manage and monitor safe zones for your children
          </p>
        </div>
        <button
          onClick={() => onNavigate?.("map")}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors shadow-sm"
        >
          <Shield className="w-4 h-4" />
          Create New Zone
        </button>
      </div>

      {/* Info Banner */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-blue-900 mb-1">
            Create Safe Zones on the Map
          </p>
          <p className="text-sm text-blue-700">
            To create new safe zones, go to the <strong>Map</strong> page and
            use the drawing tools to draw circular or rectangular safe zones
            directly on the map.
          </p>
        </div>
      </div>

      {/* Safe Zones Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {safeZones.map((zone) => {
          const child = children.find((c) => c.id === zone.childId);

          return (
            <div
              key={zone.id}
              className={`bg-white rounded-xl shadow-sm border-2 p-6 transition-all ${
                zone.active ? "border-green-200" : "border-gray-200 opacity-60"
              }`}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2 rounded-lg ${
                      zone.active ? "bg-green-100" : "bg-gray-100"
                    }`}
                  >
                    <Shield
                      className={`w-6 h-6 ${
                        zone.active ? "text-green-600" : "text-gray-400"
                      }`}
                    />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">{zone.name}</h3>
                    <p className="text-sm text-gray-600">{child?.name}</p>
                  </div>
                </div>
                <div
                  className={`px-2 py-1 rounded text-xs font-medium ${
                    zone.active
                      ? "bg-green-100 text-green-700"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {zone.active ? "Active" : "Inactive"}
                </div>
              </div>

              <div className="space-y-2 mb-4">
                <div className="flex items-start gap-2 text-sm">
                  <MapPin className="w-4 h-4 text-gray-400 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-gray-600">
                      {zone.latitude.toFixed(6)}, {zone.longitude.toFixed(6)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <div
                    className={`w-4 h-4 flex items-center justify-center ${
                      zone.shape === "circle"
                        ? "rounded-full border-2 border-gray-400"
                        : "border-2 border-gray-400"
                    }`}
                  >
                    {zone.shape === "polygon" && (
                      <div className="w-2 h-2 bg-gray-400 transform rotate-45"></div>
                    )}
                    {zone.shape === "rectangle" && (
                      <div className="w-2 h-2 border border-gray-400"></div>
                    )}
                  </div>
                  <p className="text-gray-600">
                    {zone.shape === "polygon" && zone.points
                      ? `${zone.points.length} vertices Polygon`
                      : zone.shape === "rectangle" && zone.width && zone.height
                        ? `Size: ${zone.width}m × ${zone.height}m`
                        : `Radius: ${zone.radius}m`}
                  </p>
                </div>
                <p className="text-xs text-gray-500">
                  Created: {format(zone.createdAt, "MMM d, yyyy")}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  disabled={deletingZoneId === zone.id}
                  onClick={() => handleDelete(zone.childId, zone.id)}
                  className="px-3 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors disabled:opacity-60 disabled:cursor-wait"
                >
                  {deletingZoneId === zone.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {safeZones.length === 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12 text-center">
          <Shield className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-gray-900 mb-2">
            No Safe Zones Yet
          </h3>
          <p className="text-gray-600 mb-6">
            Go to the Map page to create your first safe zone
          </p>
        </div>
      )}
    </div>
  );
}
