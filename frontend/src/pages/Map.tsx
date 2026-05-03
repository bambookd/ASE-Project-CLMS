import { useState, useRef, useEffect, useMemo } from "react";
import { Child } from "../data/mockData";
import { useChildren } from "../context/ChildrenContext";
import { useSafeZones, SafeZone } from "../context/SafeZonesContext";
import MapView, { MapViewRef } from "../components/MapView";
import {
  Square,
  Circle as CircleIcon,
  X,
  Home,
  Shield as ShieldIcon,
  Bell,
  Clock,
  Menu as MenuIcon,
  Edit2,
  MapPin,
  Settings,
  ShieldCheck,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Trash2,
  CheckCircle2,
  Octagon,
  ChevronDown,
} from "lucide-react";
import { useAlerts } from "../context/AlertsContext";

type DrawingMode = "circle" | "polygon" | null;

interface MapProps {
  onNavigate?: (page: string) => void;
}

export default function Map({ onNavigate }: MapProps) {
  const { safeZones, updateSafeZone, fetchSafeZones, deleteSafeZone, toggleZoneStatus } = useSafeZones();
  const { unreadCount } = useAlerts();
  const { children, toggleProtection, updatingProtectionId } = useChildren();
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);

  // Select the first child once, but don't keep re-centering when live data refreshes.
  useEffect(() => {
    if (!selectedChildId && children[0]) {
      setSelectedChildId(children[0].id);
    }
  }, [children, selectedChildId]);

  // Derive activeChild from the explicit selection, with a stable fallback.
  const activeChild = children.find((c) => c.id === selectedChildId) ?? children[0] ?? null;

  useEffect(() => {
    if (activeChild) {
      fetchSafeZones(activeChild.id);
    }
  }, [activeChild?.id]);

  const [drawingMode, setDrawingMode] = useState<DrawingMode>(null);
  const [showNav, setShowNav] = useState(false);
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [showControlPanel, setShowControlPanel] = useState(true);
  const [showZonesList, setShowZonesList] = useState(false);
  const [editingZone, setEditingZone] = useState<SafeZone | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    latitude: "",
    longitude: "",
    radius: "100",
    width: "",
    height: "",
  });
  const mapViewRef = useRef<MapViewRef>(null);

  // Helper to check if point is inside zone
  const isInside = (child: Child, zone: SafeZone) => {
    const { latitude: clat, longitude: clng } = child.currentLocation;
    const { latitude: zlat, longitude: zlng } = zone;

    if (zone.shape === "circle") {
      const dx = (clng - zlng) * 111320 * Math.cos((zlat * Math.PI) / 180);
      const dy = (clat - zlat) * 110540;
      const distance = Math.sqrt(dx * dx + dy * dy);
      return distance <= zone.radius;
    } else if (zone.shape === "polygon" && zone.points) {
      let inside = false;
      for (let i = 0, j = zone.points.length - 1; i < zone.points.length; j = i++) {
        const xi = zone.points[i][1], yi = zone.points[i][0];
        const xj = zone.points[j][1], yj = zone.points[j][0];
        const intersect = ((yi > clat) !== (yj > clat)) &&
          (clng < ((xj - xi) * (clat - yi)) / (yj - yi) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    }
    return true;
  };

  // Memoize zone filtering to avoid jitter
  const allZonesForChild = useMemo(() =>
    activeChild ? safeZones.filter(z => z.childId === activeChild.id) : [],
    [safeZones, activeChild?.id]
  );

  const displaySafeZones = useMemo(() =>
    allZonesForChild.filter(z => z.active),
    [allZonesForChild]
  );

  // Determine actual status based on location check
  const computedStatus = activeChild
    ? displaySafeZones.length > 0
      ? displaySafeZones.some((z) => isInside(activeChild, z))
        ? "safe"
        : "danger"
      : activeChild.status === "danger" ? "danger" : "safe"
    : "safe";

  const displayChildren = activeChild ? [activeChild] : [];
  const monitoringLocked = Boolean(activeChild?.isProtected);
  const isMonitoringUpdating = activeChild ? updatingProtectionId === activeChild.id : false;

  useEffect(() => {
    if (monitoringLocked && drawingMode) {
      setDrawingMode(null);
    }
  }, [monitoringLocked, drawingMode]);

  useEffect(() => {
    if (monitoringLocked && showZonesList) {
      setShowZonesList(false);
    }
  }, [monitoringLocked, showZonesList]);

  const handleDrawingModeChange = (mode: DrawingMode) => {
    if (monitoringLocked) {
      return;
    }

    setDrawingMode(drawingMode === mode ? null : mode);
  };

  const handleChildSelect = (child: Child) => {
    setSelectedChildId(child.id);
    if (mapViewRef.current) {
      mapViewRef.current.centerOnLocation(
        child.currentLocation.latitude,
        child.currentLocation.longitude,
      );
    }
  };

  const handleEditZone = (zone: SafeZone) => {
    setEditingZone(zone);
    setFormData({
      name: zone.name,
      latitude: zone.latitude.toString(),
      longitude: zone.longitude.toString(),
      radius: zone.radius.toString(),
      width: zone.width?.toString() || "",
      height: zone.height?.toString() || "",
    });
  };

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingZone) {
      const updates: Partial<SafeZone> = {
        name: formData.name,
        latitude: parseFloat(formData.latitude),
        longitude: parseFloat(formData.longitude),
        radius: parseInt(formData.radius),
      };
      await updateSafeZone(editingZone.id, updates);
      setEditingZone(null);
    }
  };

  return (
    <div className="fixed inset-0 bg-gray-900 flex flex-col">
      {/* Top Control Bar */}
      <div className="bg-gray-800 border-b border-gray-700 px-4 py-3 flex items-center justify-between gap-4 z-10">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setShowNav(!showNav)}
            className="p-2 rounded-lg bg-gray-700 text-white hover:bg-gray-600 transition-colors"
          >
            <MenuIcon className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-white">Live Monitoring</h2>
        </div>

        <div className="flex items-center gap-6">
          <div className="hidden sm:flex items-center gap-2">
            {children.map((child) => (
              <button
                key={child.id}
                onClick={() => handleChildSelect(child)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border ${activeChild?.id === child.id
                  ? "bg-indigo-600 text-white border-indigo-400 shadow-lg"
                  : "bg-gray-700 text-gray-400 border-transparent hover:bg-gray-650"
                  }`}
              >
                {child.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Navigation Sidebar */}
      {showNav && (
        <>
          <div className="fixed inset-0 bg-black/40 z-20" onClick={() => setShowNav(false)} />
          <div className="fixed left-0 top-0 bottom-0 w-64 bg-gray-800 shadow-2xl z-30 border-r border-gray-700">
            <div className="p-4 border-b border-gray-700 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">CLMS</h2>
              <button onClick={() => setShowNav(false)} className="text-gray-400 hover:text-white"><X /></button>
            </div>
            <nav className="p-2 space-y-1">
              {[
                { id: "dashboard", label: "Dashboard", icon: Home },
                { id: "safe-zones", label: "Safe Zones", icon: ShieldIcon },
                { id: "alerts", label: "Alerts", icon: Bell },
                { id: "history", label: "History", icon: Clock },
              ].map(item => (
                <button
                  key={item.id}
                  onClick={() => onNavigate?.(item.id)}
                  className="flex items-center gap-3 px-4 py-3 rounded-lg text-gray-300 hover:bg-gray-700 w-full text-left"
                >
                  <item.icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </div>
        </>
      )}

      {/* Main Map Area */}
      <div className="flex-1 relative min-h-0">
        <MapView
          ref={mapViewRef}
          devices={displayChildren}
          allChildren={children}
          safeZones={displaySafeZones}
          drawingMode={drawingMode}
          onDrawingComplete={() => setDrawingMode(null)}
          onEditZone={handleEditZone}
        />

        {/* Right Sidebar - Status & Drawing Tools */}
        <div
          className={`absolute right-4 top-4 bottom-4 bg-gray-800/95 backdrop-blur-md border border-gray-700 rounded-2xl shadow-2xl transition-all duration-300 flex flex-col z-20 ${showControlPanel ? "w-80" : "w-0 overflow-hidden"}`}
        >
          <button
            onClick={() => setShowControlPanel(!showControlPanel)}
            className="absolute -left-10 top-1/2 -translate-y-1/2 bg-gray-800 border border-gray-700 p-2 rounded-full text-gray-400 hover:text-white z-30 shadow-xl"
          >
            {showControlPanel ? <ChevronRight /> : <ChevronLeft />}
          </button>

          {showControlPanel && activeChild && (
            <div className="p-5 space-y-6 flex-1 overflow-y-auto scrollbar-hide">
              {/* Header */}
              <div className="flex items-center gap-4 p-4 bg-gray-700/50 rounded-2xl border border-gray-600">
                <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-indigo-500 shadow-inner">
                  <img src={activeChild.avatar} className="w-full h-full object-cover" />
                </div>
                <div>
                  <h3 className="text-white font-bold text-lg">{activeChild.name}</h3>
                  <div className={`text-xs font-bold px-2 py-0.5 rounded-full inline-block ${computedStatus === 'safe' ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-500"}`}>
                    {computedStatus.toUpperCase()}
                  </div>
                </div>
              </div>

              {/* Quick Actions (Drawing) */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest">Draw New Area</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    disabled={monitoringLocked}
                    onClick={() => handleDrawingModeChange("circle")}
                    className={`relative flex flex-col items-center p-3 rounded-xl border-2 transition-all ${drawingMode === "circle" ? "bg-green-600/20 border-green-500" : "bg-gray-700 border-transparent text-gray-400"} ${monitoringLocked ? "opacity-55 cursor-not-allowed" : ""}`}
                  >
                    <CircleIcon className="w-6 h-6 mb-1" />
                    <span className={`text-xs ${monitoringLocked ? "line-through" : ""}`}>Circle</span>
                    {monitoringLocked && <span className="absolute inset-x-3 top-1/2 h-0.5 bg-red-400 rotate-[-12deg]" />}
                  </button>
                  <button
                    disabled={monitoringLocked}
                    onClick={() => handleDrawingModeChange("polygon")}
                    className={`relative flex flex-col items-center p-3 rounded-xl border-2 transition-all ${drawingMode === "polygon" ? "bg-indigo-600/20 border-indigo-500" : "bg-gray-700 border-transparent text-gray-400"} ${monitoringLocked ? "opacity-55 cursor-not-allowed" : ""}`}
                  >
                    <Square className="w-6 h-6 mb-1" />
                    <span className={`text-xs ${monitoringLocked ? "line-through" : ""}`}>Polygon</span>
                    {monitoringLocked && <span className="absolute inset-x-3 top-1/2 h-0.5 bg-red-400 rotate-[-12deg]" />}
                  </button>
                </div>
                {monitoringLocked && (
                  <p className="text-[10px] text-red-300">
                    Turn monitoring off to create new safe zones.
                  </p>
                )}
              </div>

              {/* Area Selector Dropdown */}
              <div className="space-y-2 relative">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest px-1">Selected Focus Area</p>

                {/* The Dropdown Trigger Box */}
                <button
                  disabled={monitoringLocked}
                  onClick={() => {
                    if (monitoringLocked) {
                      return;
                    }
                    setShowZonesList(!showZonesList);
                  }}
                  className={`relative w-full flex items-center justify-between p-3 rounded-xl border transition-all ${displaySafeZones[0]
                    ? "bg-indigo-600 border-indigo-400 text-white shadow-lg"
                    : "bg-gray-700 border-gray-600 text-gray-400 hover:bg-gray-650"
                    } ${monitoringLocked ? "opacity-55 cursor-not-allowed" : ""}`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-1.5 rounded-lg ${displaySafeZones[0] ? "bg-indigo-700" : "bg-gray-600"}`}>
                      {displaySafeZones[0]?.shape === 'polygon' ? <Octagon className="w-4 h-4" /> : <CircleIcon className="w-4 h-4" />}
                    </div>
                    <div className="text-left">
                      <p className={`text-sm font-bold truncate max-w-[140px] ${monitoringLocked ? "line-through" : ""}`}>
                        {displaySafeZones[0]?.name || "Select Area..."}
                      </p>
                      {displaySafeZones[0] && (
                        <p className="text-[10px] text-indigo-200">Currently Monitored</p>
                      )}
                    </div>
                  </div>
                  <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${showZonesList ? "rotate-180" : "rotate-0"}`} />
                  {monitoringLocked && <span className="absolute inset-x-3 top-1/2 h-0.5 bg-red-400 rotate-[-10deg]" />}
                </button>

                {monitoringLocked && (
                  <p className="text-[10px] text-red-300 px-1">
                    Turn monitoring off to change the focus area.
                  </p>
                )}

                {/* Floating Dropdown Menu */}
                {showZonesList && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-gray-800 border border-gray-600 rounded-xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                    <div className="max-h-60 overflow-y-auto py-1 scrollbar-hide">
                      {allZonesForChild.length > 0 ? (
                        allZonesForChild.map(zone => (
                          <button
                            key={zone.id}
                            onClick={() => {
                              toggleZoneStatus(activeChild.id, zone.id);
                              setShowZonesList(false);
                            }}
                            className={`w-full flex items-center justify-between px-4 py-3 hover:bg-gray-700 transition-colors text-left ${zone.active ? "bg-indigo-600/10 text-indigo-400" : "text-gray-300"
                              }`}
                          >
                            <div className="flex items-center gap-3">
                              {zone.shape === 'polygon' ? <Octagon className="w-4 h-4 opacity-70" /> : <CircleIcon className="w-4 h-4 opacity-70" />}
                              <span className="text-sm font-medium">{zone.name}</span>
                            </div>
                            {zone.active && <CheckCircle2 className="w-4 h-4" />}
                          </button>
                        ))
                      ) : (
                        <div className="px-4 py-6 text-center">
                          <p className="text-xs text-gray-500 italic">No zones saved. Use tools above to draw.</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Protection Toggle */}
              <div className={`p-4 rounded-2xl border-2 transition-all ${activeChild.isProtected ? "bg-indigo-600/10 border-indigo-500/50" : "bg-gray-700/50 border-gray-600"}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm text-white">Monitoring</span>
                  <button
                    disabled={isMonitoringUpdating}
                    onClick={() => toggleProtection(activeChild.id, !activeChild.isProtected)}
                    className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors ${activeChild.isProtected ? "bg-indigo-500" : "bg-gray-600"} ${isMonitoringUpdating ? "opacity-70 cursor-wait" : ""}`}
                  >
                    {isMonitoringUpdating ? (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="h-2.5 w-2.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                      </span>
                    ) : (
                      <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${activeChild.isProtected ? "translate-x-6" : "translate-x-1"}`} />
                    )}
                  </button>
                </div>
                <p className="text-[10px] text-gray-400">
                  {isMonitoringUpdating
                    ? "Updating monitoring mode..."
                    : "Enable real-time geofence alerts for the active area."}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Global Nav Float Button */}
        <button
          onClick={() => setShowSafeZones(!showSafeZones)}
          className="absolute top-4 left-4 p-3 rounded-full bg-gray-800 text-white hover:bg-gray-700 shadow-xl border border-gray-700 z-10"
        >
          <ShieldIcon className="w-5 h-5" />
        </button>
      </div>

      {/* Floating Drawing Instructions Overlay */}
      {drawingMode && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-top duration-300">
          <div className="bg-white/95 backdrop-blur-sm rounded-2xl shadow-2xl px-6 py-3 border-2 border-indigo-600 flex items-center gap-4">
            <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center text-xl">
              {drawingMode === "circle" ? "🎯" : "📐"}
            </div>
            <div>
              <p className="text-sm font-black text-gray-900">Drawing Active</p>
              <p className="text-[10px] text-gray-600">
                {drawingMode === "circle" ? "Click center, drag to set radius" : "Click to add points, double-click to finish"}
              </p>
            </div>
            <button onClick={() => setDrawingMode(null)} className="ml-2 text-xs font-bold text-indigo-600 hover:text-indigo-800">CANCEL</button>
          </div>
        </div>
      )}
    </div>
  );
}
