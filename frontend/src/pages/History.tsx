import { useState } from "react";
import { useChildren } from "../context/ChildrenContext";
import { Clock, MapPin, AlertTriangle, Calendar } from "lucide-react";
import { format } from "date-fns";
import { useAlerts } from "../context/AlertsContext";

export default function History() {
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"locations" | "alerts">(
    "locations",
  );
  const { alerts } = useAlerts();
  const { children } = useChildren();

  const locationHistory = selectedChildId
    ? children
        .filter((child) => child.id === selectedChildId)
        .map((child) => child.currentLocation)
    : children.map((child) => child.currentLocation);

  const alertHistory = selectedChildId
    ? alerts.filter((alert) => alert.childId === selectedChildId)
    : alerts;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">History</h2>
        <p className="text-gray-600">
          View location and alert history for your children
        </p>
      </div>

      {/* Child Filter */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
        <p className="text-sm font-medium text-gray-700 mb-3">
          Filter by child:
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSelectedChildId(null)}
            className={`px-4 py-2 rounded-lg transition-colors ${
              !selectedChildId
                ? "bg-indigo-600 text-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            All Children
          </button>
          {children.map((child) => (
            <button
              key={child.id}
              onClick={() => setSelectedChildId(child.id)}
              className={`px-4 py-2 rounded-lg transition-colors ${
                selectedChildId === child.id
                  ? "bg-indigo-600 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {child.name}
            </button>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setActiveTab("locations")}
            className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
              activeTab === "locations"
                ? "text-indigo-600 border-b-2 border-indigo-600"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <MapPin className="w-5 h-5" />
            Location History ({locationHistory.length})
          </button>
          <button
            onClick={() => setActiveTab("alerts")}
            className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
              activeTab === "alerts"
                ? "text-indigo-600 border-b-2 border-indigo-600"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
            Alert History ({alertHistory.length})
          </button>
        </div>

        <div className="p-6">
          {activeTab === "locations" && (
            <div className="space-y-4">
              {locationHistory.length === 0 ? (
                <div className="text-center py-12">
                  <MapPin className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-xl font-bold text-gray-900 mb-2">
                    No Location History
                  </h3>
                  <p className="text-gray-600">No location records found</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {locationHistory.map((location) => {
                    const child = children.find(
                      (c) => c.id === location.childId,
                    );

                    return (
                      <div
                        key={location.id}
                        className="flex items-start gap-4 p-4 bg-gray-50 rounded-lg border border-gray-200"
                      >
                        <div className="bg-blue-100 p-2 rounded-lg">
                          <MapPin className="w-5 h-5 text-blue-600" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-medium text-gray-900">
                              {child?.name}
                            </h4>
                            <span className="text-sm text-gray-600">
                              {format(new Date(location.timestamp), "MMM d, h:mm a")}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-gray-600">
                            <div>
                              <span className="font-medium">Location:</span>{" "}
                              {location.latitude.toFixed(6)},{" "}
                              {location.longitude.toFixed(6)}
                            </div>
                            <div>
                              <span className="font-medium">Accuracy:</span> ±
                              {location.accuracy}m
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === "alerts" && (
            <div className="space-y-4">
              {alertHistory.length === 0 ? (
                <div className="text-center py-12">
                  <AlertTriangle className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-xl font-bold text-gray-900 mb-2">
                    No Alert History
                  </h3>
                  <p className="text-gray-600">No alert records found</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {alertHistory.map((alert) => {
                    const child = children.find((c) => c.id === alert.childId);

                    return (
                      <div
                        key={alert.id}
                        className={`flex items-start gap-4 p-4 rounded-lg border ${
                          alert.type === "sos"
                            ? "bg-red-50 border-red-200"
                            : "bg-yellow-50 border-yellow-200"
                        }`}
                      >
                        <div
                          className={`p-2 rounded-lg ${
                            alert.type === "sos"
                              ? "bg-red-100"
                              : "bg-yellow-100"
                          }`}
                        >
                          <AlertTriangle
                            className={`w-5 h-5 ${
                              alert.type === "sos"
                                ? "text-red-600"
                                : "text-yellow-600"
                            }`}
                          />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <h4 className="font-medium text-gray-900">
                                {child?.name}
                              </h4>
                              <span
                                className={`px-2 py-1 rounded text-xs font-medium ${
                                  alert.type === "sos"
                                    ? "bg-red-100 text-red-700"
                                    : "bg-yellow-100 text-yellow-700"
                                }`}
                              >
                                {alert.type.toUpperCase()}
                              </span>
                              {alert.acknowledged && (
                                <span className="px-2 py-1 rounded text-xs font-medium bg-green-100 text-green-700">
                                  Acknowledged
                                </span>
                              )}
                            </div>
                            <span className="text-sm text-gray-600">
                              {format(new Date(alert.timestamp), "MMM d, h:mm a")}
                            </span>
                          </div>
                          <p className="text-gray-700 mb-2">{alert.message}</p>
                          <div className="text-sm text-gray-600">
                            <span className="font-medium">Location:</span>{" "}
                            {alert.location.latitude.toFixed(6)},{" "}
                            {alert.location.longitude.toFixed(6)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <Calendar className="w-5 h-5 text-indigo-600" />
            <h3 className="font-medium text-gray-900">Date Range</h3>
          </div>
          <p className="text-sm text-gray-600">
            Showing records from the last 30 days
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <MapPin className="w-5 h-5 text-blue-600" />
            <h3 className="font-medium text-gray-900">Total Locations</h3>
          </div>
          <p className="text-2xl font-bold text-gray-900">
            {locationHistory.length}
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <h3 className="font-medium text-gray-900">Total Alerts</h3>
          </div>
          <p className="text-2xl font-bold text-gray-900">
            {alertHistory.length}
          </p>
        </div>
      </div>
    </div>
  );
}
