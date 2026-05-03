export type ChildStatus = "safe" | "danger";

export interface Child {
  id: string;
  name: string;
  deviceId: string;
  avatar: string;
  status: ChildStatus;
  battery: number;
  isProtected?: boolean;
  lastUpdate: string;
  currentLocation: Location;
}

export interface Location {
  id: string;
  childId: string;
  latitude: number;
  longitude: number;
  timestamp: Date;
  accuracy: number;
}

export interface SafeZone {
  id: string;
  childId: string;
  name: string;
  latitude: number;
  longitude: number;
  radius: number; // in meters
  shape?: "circle" | "rectangle" | "polygon"; // shape type
  width?: number; // for rectangle - in meters
  height?: number; // for rectangle - in meters
  points?: [number, number][]; // for polygon - array of [lat, lng]
  active: boolean;
  createdAt: Date;
}

export interface Alert {
  id: string;
  childId: string;
  type: "geofence" | "sos"; // Skip the sos type
  message: string;
  location: {
    latitude: number;
    longitude: number;
  };
  timestamp: Date;
  acknowledged: boolean;
}

// Mock children data
export const mockChildren: Child[] = [
  {
    id: "1",
    name: "Emma Johnson",
    deviceId: "DEVICE-001",
    avatar: "https://i.pravatar.cc/150?img=32",
    status: "safe",
    battery: 87,
    lastUpdate: "2 mins ago",
    currentLocation: {
      id: "loc-1",
      childId: "1",
      latitude: 10.8231,
      longitude: 106.6297,
      timestamp: new Date(),
      accuracy: 10,
    },
  },
  {
    id: "2",
    name: "Liam Johnson",
    deviceId: "DEVICE-002",
    avatar: "https://i.pravatar.cc/150?img=12",
    status: "safe",
    battery: 42,
    lastUpdate: "5 mins ago",
    currentLocation: {
      id: "loc-2",
      childId: "2",
      latitude: 10.7769,
      longitude: 106.7009,
      timestamp: new Date(),
      accuracy: 15,
    },
  },
  {
    id: "3",
    name: "Sophie Johnson",
    deviceId: "DEVICE-003",
    avatar: "https://i.pravatar.cc/150?img=47",
    status: "danger",
    battery: 18,
    lastUpdate: "1 min ago",
    currentLocation: {
      id: "loc-3",
      childId: "3",
      latitude: 10.7626,
      longitude: 106.6602,
      timestamp: new Date(),
      accuracy: 8,
    },
  },
];

// Mock safe zones
export const mockSafeZones: SafeZone[] = [
  {
    id: "sz-1",
    childId: "1",
    name: "Home",
    latitude: 10.8231,
    longitude: 106.6297,
    radius: 100,
    shape: "circle",
    active: true,
    createdAt: new Date(Date.now() - 7 * 24 * 60 * 60000),
  },
  {
    id: "sz-2",
    childId: "1",
    name: "School",
    latitude: 10.818,
    longitude: 106.635,
    radius: 0,
    shape: "rectangle",
    width: 300,
    height: 200,
    active: true,
    createdAt: new Date(Date.now() - 7 * 24 * 60 * 60000),
  },
  {
    id: "sz-3",
    childId: "2",
    name: "Home",
    latitude: 10.7769,
    longitude: 106.7009,
    radius: 100,
    shape: "circle",
    active: true,
    createdAt: new Date(Date.now() - 7 * 24 * 60 * 60000),
  },
  {
    id: "sz-4",
    childId: "2",
    name: "Kindergarten",
    latitude: 10.7785,
    longitude: 106.6985,
    radius: 0,
    shape: "rectangle",
    width: 250,
    height: 180,
    active: true,
    createdAt: new Date(Date.now() - 5 * 24 * 60 * 60000),
  },
];

// Mock alerts
export const mockAlerts: Alert[] = [
  {
    id: "alert-1",
    childId: "1",
    type: "geofence",
    message: "Emma Johnson left the safe zone: School",
    location: {
      latitude: 10.82,
      longitude: 106.638,
    },
    timestamp: new Date(Date.now() - 2 * 60 * 60000),
    acknowledged: false,
  },
  {
    id: "alert-2",
    childId: "2",
    type: "sos",
    message: "SOS alert from Liam Johnson",
    location: {
      latitude: 10.7769,
      longitude: 106.7009,
    },
    timestamp: new Date(Date.now() - 4 * 60 * 60000),
    acknowledged: true,
  },
  {
    id: "alert-3",
    childId: "1",
    type: "geofence",
    message: "Emma Johnson left the safe zone: Home",
    location: {
      latitude: 10.825,
      longitude: 106.631,
    },
    timestamp: new Date(Date.now() - 24 * 60 * 60000),
    acknowledged: true,
  },
];
