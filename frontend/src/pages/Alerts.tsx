import { useState } from "react";
import { Alert } from "../data/mockData";
import { useAlerts } from "../context/AlertsContext";
import { useChildren } from "../context/ChildrenContext";
import { AlertTriangle, Bell, CheckCircle, MapPin } from "lucide-react";
import { format } from "date-fns";

export default function Alerts() {
  const { alerts, acknowledgeAlert } = useAlerts();
  const { children } = useChildren();
  const [filter, setFilter] = useState<"all" | "active" | "acknowledged">(
    "all",
  );

  const handleAcknowledge = (alertId: string) => {
    acknowledgeAlert(alertId);
  };

  const filteredAlerts = alerts.filter((alert) => {
    if (filter === "active") return !alert.acknowledged;
    if (filter === "acknowledged") return alert.acknowledged;
    return true;
  });

  const activeCount = alerts.filter((a) => !a.acknowledged).length;
  const sosCount = alerts.filter(
    (a) => a.type === "sos" && !a.acknowledged,
  ).length;
  const geofenceCount = alerts.filter(
    (a) => a.type === "geofence" && !a.acknowledged,
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">Safety Alerts</h2>
        <p className="text-gray-600">Monitor and respond to safety alerts</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 mb-1">Active Alerts</p>
              <p className="text-3xl font-bold text-gray-900">{activeCount}</p>
            </div>
            <div className="bg-red-100 p-3 rounded-lg">
              <Bell className="w-6 h-6 text-red-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 mb-1">SOS Alerts</p>
              <p className="text-3xl font-bold text-gray-900">{sosCount}</p>
            </div>
            <div className="bg-red-100 p-3 rounded-lg">
              <AlertTriangle className="w-6 h-6 text-red-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 mb-1">Geofence Alerts</p>
              <p className="text-3xl font-bold text-gray-900">
                {geofenceCount}
              </p>
            </div>
            <div className="bg-yellow-100 p-3 rounded-lg">
              <MapPin className="w-6 h-6 text-yellow-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
        <div className="flex gap-2">
          <button
            onClick={() => setFilter("all")}
            className={`px-4 py-2 rounded-lg transition-colors ${filter === "all"
                ? "bg-indigo-600 text-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
          >
            All Alerts ({alerts.length})
          </button>
          <button
            onClick={() => setFilter("active")}
            className={`px-4 py-2 rounded-lg transition-colors ${filter === "active"
                ? "bg-indigo-600 text-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
          >
            Active ({activeCount})
          </button>
          <button
            onClick={() => setFilter("acknowledged")}
            className={`px-4 py-2 rounded-lg transition-colors ${filter === "acknowledged"
                ? "bg-indigo-600 text-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
          >
            Acknowledged ({alerts.length - activeCount})
          </button>
        </div>
      </div>

      {/* Alerts List */}
      <div className="space-y-4">
        {filteredAlerts.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12 text-center">
            <Bell className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-gray-900 mb-2">No Alerts</h3>
            <p className="text-gray-600">
              {filter === "active"
                ? "No active alerts at the moment"
                : "No alerts to display"}
            </p>
          </div>
        ) : (
          filteredAlerts.map((alert) => {
            const child = children.find((c) => c.id === alert.childId);

            return (
              <div
                key={alert.id}
                className={`bg-white rounded-xl shadow-sm border-2 p-6 ${alert.acknowledged
                    ? "border-gray-200"
                    : alert.type === "sos"
                      ? "border-red-200 bg-red-50"
                      : "border-yellow-200 bg-yellow-50"
                  }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`p-3 rounded-lg ${alert.acknowledged
                        ? "bg-gray-100"
                        : alert.type === "sos"
                          ? "bg-red-100"
                          : "bg-yellow-100"
                      }`}
                  >
                    {alert.type === "sos" ? (
                      <AlertTriangle
                        className={`w-6 h-6 ${alert.acknowledged ? "text-gray-400" : "text-red-600"
                          }`}
                      />
                    ) : (
                      <MapPin
                        className={`w-6 h-6 ${alert.acknowledged
                            ? "text-gray-400"
                            : "text-yellow-600"
                          }`}
                      />
                    )}
                  </div>

                  <div className="flex-1">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-bold text-gray-900">
                            {child?.name}
                          </h3>
                          <span
                            className={`px-2 py-1 rounded text-xs font-medium ${alert.type === "sos"
                                ? "bg-red-100 text-red-700"
                                : "bg-yellow-100 text-yellow-700"
                              }`}
                          >
                            {alert.type.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-gray-700">{alert.message}</p>
                      </div>
                      {alert.acknowledged && (
                        <CheckCircle className="w-6 h-6 text-green-600" />
                      )}
                    </div>

                    <div className="flex items-center gap-4 text-sm text-gray-600 mb-4">
                      <div className="flex items-center gap-1">
                        <MapPin className="w-4 h-4" />
                        <span>
                          {alert.location.latitude.toFixed(6)},{" "}
                          {alert.location.longitude.toFixed(6)}
                        </span>
                      </div>
                      <div>{format(alert.timestamp, "MMM d, yyyy h:mm a")}</div>
                    </div>

                    {!alert.acknowledged && (
                      <button
                        onClick={() => handleAcknowledge(alert.id)}
                        className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
                      >
                        Acknowledge Alert
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
