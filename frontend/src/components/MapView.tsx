import {
  useEffect,
  useRef,
  useState,
  useImperativeHandle,
  forwardRef,
} from "react";
import Map from "ol/Map";
import View from "ol/View";
import TileLayer from "ol/layer/Tile";
import OSM from "ol/source/OSM";
import { fromLonLat, toLonLat } from "ol/proj";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import Feature from "ol/Feature";
import Point from "ol/geom/Point";
import Circle from "ol/geom/Circle";
import Polygon from "ol/geom/Polygon";
import { Style, Fill, Stroke, Circle as CircleStyle, Text } from "ol/style";
import { Draw } from "ol/interaction";
import Icon from "ol/style/Icon";
import { Child, ChildStatus } from "../data/mockData";
import { useSafeZones, SafeZone } from "../context/SafeZonesContext";
import { useAlerts } from "../context/AlertsContext";
import { format } from "date-fns";
import { MapPin, ZoomIn, ZoomOut, Maximize2, Edit2 } from "lucide-react";
import "ol/ol.css";

interface MapViewProps {
  devices: Child[];
  allChildren: Child[];
  safeZones: SafeZone[];
  center?: [number, number];
  zoom?: number;
  drawingMode?: "circle" | "polygon" | null;
  onDrawingComplete?: () => void;
  onEditZone?: (zone: SafeZone) => void;
}

export interface MapViewRef {
  centerOnLocation: (lat: number, lng: number) => void;
}

const MapView = forwardRef<MapViewRef, MapViewProps>(
  (
    {
      devices,
      allChildren,
      safeZones,
      center,
      zoom: initialZoom = 13,
      drawingMode = null,
      onDrawingComplete,
      onEditZone,
    },
    ref,
  ) => {
    const { addSafeZone } = useSafeZones();
    const mapRef = useRef<HTMLDivElement>(null);
    const mapInstanceRef = useRef<Map | null>(null);
    const vectorSourceRef = useRef<VectorSource>(new VectorSource());
    const drawInteractionRef = useRef<Draw | null>(null);
    const [selectedItem, setSelectedItem] = useState<string | null>(null);
    const [showNameDialog, setShowNameDialog] = useState(false);
    const [zoneName, setZoneName] = useState("");
    const [selectedChildForZone, setSelectedChildForZone] = useState(devices[0]?.id || "");
    const [pendingZone, setPendingZone] = useState<any>(null);

    const getChildStatusColor = (status: ChildStatus) => {
      switch (status) {
        case "safe":
          return "#22c55e";
        case "danger":
          return "#ef4444";
        default:
          return "#3b82f6";
      }
    };

    useEffect(() => {
      if (devices[0]?.id && !selectedChildForZone) {
        setSelectedChildForZone(devices[0].id);
      }
    }, [devices]);

    const applyChildAvatarStyle = (
      feature: Feature,
      child: Child,
    ) => {
      const markerUrl = "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png";

      feature.setStyle(
        new Style({
          image: new Icon({
            src: markerUrl,
            scale: 0.5, // 2x icon needs to be scaled down for standard size
            anchor: [0.5, 1],
            anchorXUnits: "fraction",
            anchorYUnits: "fraction",
          }),
          text: new Text({
            text: child.name,
            offsetY: -65,
            fill: new Fill({ color: "#1e293b" }),
            stroke: new Stroke({ color: "#ffffff", width: 3 }),
            font: "bold 13px Inter, sans-serif",
          }),
        }),
      );
    };

    // Expose centerOnLocation to parent
    useImperativeHandle(ref, () => ({
      centerOnLocation: (lat: number, lng: number) => {
        if (mapInstanceRef.current) {
          const view = mapInstanceRef.current.getView();
          view.animate({
            center: fromLonLat([lng, lat]),
            duration: 500,
            zoom: 18,
          });
        }
      },
    }));

    // Initialize map
    useEffect(() => {
      if (!mapRef.current) return;

      // Ho Chi Minh City center coordinates
      const hcmcCenter = fromLonLat([106.6297, 10.8231]);

      const map = new Map({
        target: mapRef.current,
        layers: [
          new TileLayer({
            source: new OSM(),
          }),
          new VectorLayer({
            source: vectorSourceRef.current,
          }),
        ],
        view: new View({
          center: center ? fromLonLat([center[1], center[0]]) : hcmcCenter,
          zoom: initialZoom,
        }),
      });

      mapInstanceRef.current = map;

      // Ensure map fits its container after layout
      setTimeout(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.updateSize();
        }
      }, 500);

      // Click handler for features
      map.on("click", (evt) => {
        const feature = map.forEachFeatureAtPixel(evt.pixel, (feat) => feat);
        if (feature) {
          const featureId = feature.get("id");
          if (featureId) {
            setSelectedItem(featureId);
          }
        } else {
          setSelectedItem(null);
        }
      });

      // Pointer cursor on hover
      map.on("pointermove", (evt) => {
        if (evt.dragging) return;
        const pixel = map.getEventPixel(evt.originalEvent);
        const hit = map.hasFeatureAtPixel(pixel);
        map.getTargetElement().style.cursor = hit ? "pointer" : "";
      });

      return () => {
        map.setTarget(undefined);
      };
    }, []);

    // Update view when center or zoom changes
    useEffect(() => {
      if (mapInstanceRef.current && center) {
        const view = mapInstanceRef.current.getView();
        view.animate({
          center: fromLonLat([center[1], center[0]]),
          duration: 300,
        });
      }
    }, [center]);

    // Update features when children or safe zones change
    useEffect(() => {
      const source = vectorSourceRef.current;
      source.clear();

      // Add children markers
      devices.forEach((child) => {
        const marker = new Feature({
          geometry: new Point(
            fromLonLat([
              child.currentLocation.longitude,
              child.currentLocation.latitude,
            ]),
          ),
          id: `child-${child.id}`,
          type: "child",
          data: child,
        });

        applyChildAvatarStyle(marker, child);
        source.addFeature(marker);
      });

      // Add safe zones
      safeZones.forEach((zone) => {
        // Skip inactive zones to ensure only the selected "Focus" zone appears
        if (!zone.active) return;

        const lng = zone.longitude || 0;
        const lat = zone.latitude || 0;
        const center = fromLonLat([lng, lat]);
        let geometry;

        if (zone.shape === "circle") {
          geometry = new Circle(center, zone.radius);
        } else if (zone.shape === "polygon" && zone.points) {
          const coordinates = zone.points.map(p => fromLonLat([p[1], p[0]]));
          if (coordinates.length > 0 &&
            (coordinates[0][0] !== coordinates[coordinates.length - 1][0] ||
              coordinates[0][1] !== coordinates[coordinates.length - 1][1])) {
            coordinates.push(coordinates[0]);
          }
          geometry = new Polygon([coordinates]);
        } else {
          return; // Skip invalid shapes
        }

        const zoneFeature = new Feature({
          geometry,
          id: `zone-${zone.id}`,
          type: "zone",
          data: zone,
        });

        zoneFeature.setStyle(
          new Style({
            fill: new Fill({ color: "rgba(79, 70, 229, 0.2)" }),
            stroke: new Stroke({ color: "#4f46e5", width: 2.5 }),
          }),
        );

        source.addFeature(zoneFeature);

        const centerMarker = new Feature({
          geometry: new Point(center),
          id: `zone-center-${zone.id}`,
          type: "zone-center",
          data: zone,
        });

        centerMarker.setStyle(
          new Style({
            image: new CircleStyle({
              radius: 6,
              fill: new Fill({ color: "#10b981" }),
              stroke: new Stroke({ color: "white", width: 2 }),
            }),
          }),
        );

        source.addFeature(centerMarker);
      });
    }, [devices, safeZones]);

    // Handle drawing mode
    useEffect(() => {
      if (!mapInstanceRef.current) {
        return;
      }

      // Remove existing draw interaction
      if (drawInteractionRef.current) {
        mapInstanceRef.current.removeInteraction(drawInteractionRef.current);
        drawInteractionRef.current = null;
      }

      if (!drawingMode) return;

      const source = new VectorSource();
      const drawLayer = new VectorLayer({
        source: source,
        style: new Style({
          fill: new Fill({ color: "rgba(79, 70, 229, 0.4)" }),
          stroke: new Stroke({ color: "#4f46e5", width: 4, lineDash: [10, 5] }),
          image: new CircleStyle({
            radius: 7,
            fill: new Fill({ color: "#4f46e5" }),
          }),
        }),
      });

      mapInstanceRef.current.addLayer(drawLayer);

      const draw = new Draw({
        source: source,
        type: drawingMode === "circle" ? "Circle" : "Polygon",
      });

      draw.on("drawend", (event) => {
        const feature = event.feature;
        const geometry = feature.getGeometry();

        if (geometry) {
          if (drawingMode === "circle" && geometry.getType() === "Circle") {
            const circle = geometry as Circle;
            const centerCoords = circle.getCenter();
            const radius = circle.getRadius();
            const [lng, lat] = toLonLat(centerCoords);

            setPendingZone({
              type: "circle",
              latitude: lat,
              longitude: lng,
              radius: Math.round(radius),
              shape: "circle",
            });
            setSelectedChildForZone(devices[0]?.id || "");
            setShowNameDialog(true);
          } else if (
            drawingMode === "polygon" &&
            geometry.getType() === "Polygon"
          ) {
            const polygon = geometry as Polygon;
            const ring = polygon.getLinearRing(0);
            if (ring) {
              const coords = ring.getCoordinates();
              // Convert to Lat/Lng
              const points = coords.map(c => {
                const [lng, lat] = toLonLat(c);
                return [lat, lng] as [number, number];
              });

              // Bounding box center for the database standard lat/lng
              const extent = polygon.getExtent();
              const centerCoords = [
                (extent[0] + extent[2]) / 2,
                (extent[1] + extent[3]) / 2,
              ];
              const [lng, lat] = toLonLat(centerCoords);

              setPendingZone({
                type: "polygon",
                latitude: lat,
                longitude: lng,
                points: points,
                shape: "polygon",
                radius: 0,
              });
              setSelectedChildForZone(devices[0]?.id || "");
              setShowNameDialog(true);
            }
          }
        }

        // Clean up
        mapInstanceRef.current?.removeLayer(drawLayer);
        source.clear();
      });

      mapInstanceRef.current.addInteraction(draw);
      drawInteractionRef.current = draw;

      return () => {
        if (mapInstanceRef.current && drawInteractionRef.current) {
          mapInstanceRef.current.removeInteraction(drawInteractionRef.current);
        }
        if (mapInstanceRef.current) {
          mapInstanceRef.current
            .getLayers()
            .getArray()
            .forEach((layer) => {
              if (layer === drawLayer) {
                mapInstanceRef.current?.removeLayer(layer);
              }
            });
        }
      };
    }, [drawingMode, allChildren]);

    const handleSaveZone = async () => {
      console.log(`[SAFE ZONE ACTION] Attempting to create safe zone: "${zoneName}" for child ID: ${selectedChildForZone}`);
      if (!pendingZone || !zoneName) {
        return;
      }

      const zoneData = {
        name: zoneName,
        childId: selectedChildForZone,
        latitude: pendingZone.latitude,
        longitude: pendingZone.longitude,
        radius: pendingZone.radius,
        shape: pendingZone.shape as "circle" | "polygon",
        points: pendingZone.points,
        active: true,
      };

      try {
        await addSafeZone(zoneData);
        console.log(`[SAFE ZONE SUCCESS] Safe zone "${zoneName}" saved successfully.`);
        setShowNameDialog(false);
        setZoneName("");
        setPendingZone(null);
        onDrawingComplete?.();
      } catch (error: any) {
        console.error("MapView: Error saving safe zone:", error);
        alert("Failed to save safe zone: " + (error.response?.data?.message || error.message));
      }
    };

    const handleZoomIn = () => {
      if (mapInstanceRef.current) {
        const view = mapInstanceRef.current.getView();
        view.animate({ zoom: view.getZoom()! + 1, duration: 250 });
      }
    };

    const handleZoomOut = () => {
      if (mapInstanceRef.current) {
        const view = mapInstanceRef.current.getView();
        view.animate({ zoom: view.getZoom()! - 1, duration: 250 });
      }
    };

    const handleResetView = () => {
      if (mapInstanceRef.current) {
        const view = mapInstanceRef.current.getView();
        view.animate({
          center: fromLonLat([106.6297, 10.8231]),
          zoom: 13,
          duration: 500,
        });
      }
    };

    return (
      <div className="w-full h-full relative bg-slate-900 overflow-hidden">
        {/* Zoom Controls */}
        <div className="absolute top-4 right-4 z-10 flex flex-col gap-2">
          <button
            onClick={handleZoomIn}
            className="p-3 bg-white rounded-lg shadow-lg hover:bg-gray-100 transition-colors border border-gray-200"
            title="Zoom In"
          >
            <ZoomIn className="w-5 h-5 text-gray-700" />
          </button>
          <button
            onClick={handleZoomOut}
            className="p-3 bg-white rounded-lg shadow-lg hover:bg-gray-100 transition-colors border border-gray-200"
            title="Zoom Out"
          >
            <ZoomOut className="w-5 h-5 text-gray-700" />
          </button>
          <button
            onClick={handleResetView}
            className="p-3 bg-white rounded-lg shadow-lg hover:bg-gray-100 transition-colors border border-gray-200"
            title="Reset View"
          >
            <Maximize2 className="w-5 h-5 text-gray-700" />
          </button>
        </div>

        {/* Map Container */}
        <div ref={mapRef} className="absolute inset-0 z-0" />

        {/* Selected Item Details */}
        {selectedItem && !drawingMode && (
          <div className="absolute bottom-10 right-10 w-96 pointer-events-none z-40">
            <div className="bg-white rounded-2xl shadow-2xl p-6 border border-gray-100 pointer-events-auto ml-auto">
              {selectedItem.startsWith("child-") &&
                (() => {
                  const childId = selectedItem.replace("child-", "");
                  const child = devices.find((c) => c.id === childId);
                  if (!child) return null;

                  return (
                    <div>
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-gray-200">
                          <img
                            src={child.avatar}
                            alt={child.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-lg font-bold text-gray-900">
                            {child.name}
                          </h3>
                        </div>
                      </div>
                      <div className="space-y-3 text-sm mb-4">
                        <div className="flex justify-between py-2 border-b border-gray-100">
                          <span className="text-gray-600">Status:</span>
                          <span
                            className={`font-medium ${child.status === "safe"
                              ? "text-green-600"
                              : "text-red-600"
                              }`}
                          >
                            {child.status?.toUpperCase() || "UNKNOWN"}
                          </span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-gray-100">
                          <span className="text-gray-600">Battery:</span>
                          <span className="font-medium">{child.battery}%</span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-gray-100">
                          <span className="text-gray-600">Last Updated:</span>
                          <span className="font-medium">
                            {child.lastUpdate}
                          </span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-gray-100">
                          <span className="text-gray-600">Location:</span>
                          <span className="font-medium font-mono text-xs">
                            {child.currentLocation?.latitude?.toFixed(6) ||
                              "0.000000"}
                            ,{" "}
                            {child.currentLocation?.longitude?.toFixed(6) ||
                              "0.000000"}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => setSelectedItem(null)}
                        className="w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium"
                      >
                        Close
                      </button>
                    </div>
                  );
                })()}

              {(selectedItem.startsWith("zone-") ||
                selectedItem.startsWith("zone-center-")) &&
                (() => {
                  const zoneId = selectedItem
                    .replace("zone-", "")
                    .replace("center-", "");
                  const zone = safeZones.find((z) => z.id === zoneId);
                  if (!zone) return null;

                  const child = allChildren.find((c) => c.id === zone.childId);

                  return (
                    <div>
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center">
                          <MapPin className="w-7 h-7 text-green-700" />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-lg font-bold text-gray-900">
                            {zone.name}
                          </h3>
                          <p className="text-sm text-gray-600">{child?.name}</p>
                        </div>
                        {onEditZone && (
                          <button
                            onClick={() => {
                              onEditZone(zone);
                              setSelectedItem(null);
                            }}
                            className="p-2.5 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors"
                            title="Edit Zone"
                          >
                            <Edit2 className="w-5 h-5" />
                          </button>
                        )}
                      </div>
                      <div className="space-y-3 text-sm mb-4">
                        <div className="flex justify-between py-2 border-b border-gray-100">
                          <span className="text-gray-600">Type:</span>
                          <span className="font-medium capitalize">
                            {zone.shape || "circle"}
                          </span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-gray-100">
                          <span className="text-gray-600">Status:</span>
                          <span
                            className={`font-medium ${zone.active ? "text-green-600" : "text-gray-600"}`}
                          >
                            {zone.active ? "Active" : "Inactive"}
                          </span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-gray-100">
                          <span className="text-gray-600">Center:</span>
                          <span className="font-medium font-mono text-xs">
                            {zone.latitude?.toFixed(6) || "0.000000"},{" "}
                            {zone.longitude?.toFixed(6) || "0.000000"}
                          </span>
                        </div>
                        {zone.shape === "polygon" ? (
                          <div className="flex justify-between py-2 border-b border-gray-100">
                            <span className="text-gray-600">Vertices:</span>
                            <span className="font-medium">
                              {zone.points?.length || 0}
                            </span>
                          </div>
                        ) : (
                          <div className="flex justify-between py-2 border-b border-gray-100">
                            <span className="text-gray-600">Radius:</span>
                            <span className="font-medium">{zone.radius}m</span>
                          </div>
                        )}
                        <div className="flex justify-between py-2 border-b border-gray-100">
                          <span className="text-gray-600">Created:</span>
                          <span className="font-medium">
                            {format(new Date(zone.createdAt), "MMM d, yyyy")}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => setSelectedItem(null)}
                        className="w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium"
                      >
                        Close
                      </button>
                    </div>
                  );
                })()}
            </div>
          </div>
        )}

        {/* Name Dialog */}
        {showNameDialog && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[100] backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
              <h3 className="text-2xl font-bold text-gray-900 mb-6">
                Name Your Safe Zone
              </h3>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Zone Name
                  </label>
                  <input
                    type="text"
                    value={zoneName}
                    onChange={(e) => setZoneName(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-green-500 placeholder-gray-400"
                    placeholder="e.g., Home, School, Park"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Child
                  </label>
                  <select
                    value={selectedChildForZone}
                    onChange={(e) => setSelectedChildForZone(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  >
                    {allChildren.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.name}
                      </option>
                    ))}
                  </select>
                </div>

                {pendingZone && (
                  <div className="bg-gray-50 rounded-lg p-3 text-sm">
                    <p className="font-medium text-gray-700 mb-1">
                      Zone Details:
                    </p>
                    <p className="text-gray-600">
                      Type:{" "}
                      <span className="font-medium capitalize">
                        {pendingZone.type}
                      </span>
                    </p>
                    {pendingZone.type === "circle" ? (
                      <p className="text-gray-600">
                        Radius:{" "}
                        <span className="font-medium">
                          {pendingZone.radius}m
                        </span>
                      </p>
                    ) : (
                      <p className="text-gray-600">
                        Points:{" "}
                        <span className="font-medium">
                          {pendingZone.points?.length || 0} vertices
                        </span>
                      </p>
                    )}
                  </div>
                )}

                <div className="flex gap-3 pt-4">
                  <button
                    onClick={() => {
                      setShowNameDialog(false);
                      setZoneName("");
                      setPendingZone(null);
                    }}
                    className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveZone}
                    disabled={!zoneName}
                    className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Create Zone
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  },
);

MapView.displayName = "MapView";

export default MapView;
