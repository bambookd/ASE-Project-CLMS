import { useState, useEffect } from "react";
import { Alert, Child, SafeZone } from "../data/mockData";
import { useChildren } from "../context/ChildrenContext";
import { useSafeZones } from "../context/SafeZonesContext";
import {
  MapPin,
  Shield,
  Bell,
  Clock,
  AlertTriangle,
  History,
  Plus,
  X,
  Smartphone
} from "lucide-react";
import { format } from "date-fns";
import { useAlerts } from "../context/AlertsContext";

export default function Dashboard() {
  const { alerts, getUnreadAlerts, unreadCount } = useAlerts();
  const { children, isLoading, addChild } = useChildren();
  const { safeZones } = useSafeZones();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newChildName, setNewChildName] = useState("");
  const [deviceToken, setDeviceToken] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeAlerts = getUnreadAlerts();
  const activeSafeZones = safeZones.filter((zone) => zone.active);

  const handleAddChild = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const result = await addChild(newChildName, deviceToken);
    setIsSubmitting(false);
    if (result) {
      setIsModalOpen(false);
      setNewChildName("");
      setDeviceToken("");
    } else {
      alert("Failed to add device. Make sure the token is unique.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-3xl font-bold text-gray-900 mb-2">Dashboard</h2>
          <p className="text-gray-600">
            Welcome back! Here's an overview of your children's safety status.
          </p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-medium flex items-center gap-2 transition-colors shadow-sm"
        >
          <Plus className="w-5 h-5" />
          <span>Add Child</span>
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 mb-1">Children Monitored</p>
              <p className="text-3xl font-bold text-gray-900">
                {children.length}
              </p>
            </div>
            <div className="bg-blue-100 p-3 rounded-lg">
              <MapPin className="w-6 h-6 text-blue-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 mb-1">Active Safe Zones</p>
              <p className="text-3xl font-bold text-gray-900">
                {activeSafeZones.length}
              </p>
            </div>
            <div className="bg-green-100 p-3 rounded-lg">
              <Shield className="w-6 h-6 text-green-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 mb-1">Active Alerts</p>
              <p className="text-3xl font-bold text-gray-900">
                {activeAlerts.length}
              </p>
            </div>
            <div className="bg-red-100 p-3 rounded-lg">
              <Bell className="w-6 h-6 text-red-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Active Alerts */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-bold text-gray-900">Active Alerts</h3>
          <span className="text-indigo-600 text-sm font-medium">
            {activeAlerts.length > 0
              ? `${activeAlerts.length} pending`
              : "No active alerts"}
          </span>
        </div>
        {activeAlerts.length > 0 ? (
          <div className="space-y-3">
            {activeAlerts.slice(0, 3).map((alert) => (
              <div
                key={alert.id}
                className="flex items-start gap-4 p-4 rounded-lg border bg-yellow-50 border-yellow-200"
              >
                <div className="p-2 rounded-lg bg-yellow-100">
                  <AlertTriangle className="w-5 h-5 text-yellow-600" />
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{alert.message}</p>
                  <p className="text-sm text-gray-600 mt-1">
                    {format(alert.timestamp, "MMM d, yyyy h:mm a")}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-10 text-center rounded-lg border border-dashed border-gray-200 bg-gray-50">
            <AlertTriangle className="w-8 h-8 text-gray-400 mb-3" />
            <p className="text-gray-900 font-medium">
              There are currently no active alerts
            </p>
            <p className="text-sm text-gray-500 mt-1">
              New geofence alerts will appear here.
            </p>
          </div>
        )}
      </div>

      {/* Children Status */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h3 className="text-xl font-bold text-gray-900 mb-4">
          Children Status
        </h3>
        <div className="space-y-4">
          {children.map((child) => (
            <div
              key={child.id}
              className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center">
                  <span className="text-lg font-bold text-indigo-700">
                    {child.name.charAt(0)}
                  </span>
                </div>
                <div>
                  <p className="font-medium text-gray-900">{child.name}</p>
                  <p className="text-sm text-gray-600">Device {child.deviceId}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-sm text-gray-600">Last seen</p>
                  <p className="text-sm font-medium text-gray-900">
                    {format(new Date(child.currentLocation.timestamp), "h:mm a")}
                  </p>
                </div>
                <div className="px-4 py-2 bg-indigo-100 text-indigo-700 rounded-lg font-medium">
                  Active
                </div>  
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Child Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-indigo-50/50">
              <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-indigo-600" />
                Add New Device
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleAddChild} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Child's Name
                </label>
                <input
                  type="text"
                  required
                  value={newChildName}
                  onChange={(e) => setNewChildName(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                  placeholder="e.g. Bao An"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Device Identifier (Traccar Token)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={deviceToken}
                    onChange={(e) => setDeviceToken(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                    placeholder="e.g. 123456"
                  />
                </div>
                <p className="text-xs text-gray-500 mt-2 italic">
                  * Get this 6-digit code from the Traccar Client app on your phone.
                </p>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? "Adding..." : "Connect Device"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
