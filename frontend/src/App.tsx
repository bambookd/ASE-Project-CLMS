import React, { useState, useEffect } from "react";
import { Shield, Menu, X, LogOut } from "lucide-react";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Map from "./pages/Map";
import SafeZones from "./pages/SafeZones";
import Alerts from "./pages/Alerts";
import History from "./pages/History";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { SafeZonesProvider } from "./context/SafeZonesContext";
import { ChildrenProvider } from "./context/ChildrenContext";
import { AlertsProvider, useAlerts } from "./context/AlertsContext";
import { Toaster } from "sonner";

type Page = "login" | "dashboard" | "map" | "safe-zones" | "alerts" | "history";

export function AppContent() {
  const { user, logout, isAuthenticated } = useAuth();
  const { unreadCount } = useAlerts();

  // Persist current page on reload
  const [currentPage, setCurrentPage] = useState<Page>(() => {
    const isAuth = !!localStorage.getItem("clms_token");
    const savedPage = localStorage.getItem("clms_page") as Page;

    if (isAuth) {
      return savedPage && savedPage !== "login" ? savedPage : "dashboard";
    }
    return "login";
  });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sync current page to localStorage
  useEffect(() => {
    localStorage.setItem("clms_page", currentPage);
  }, [currentPage]);

  const handleLogout = () => {
    logout();
    setCurrentPage("login");
    localStorage.removeItem("clms_page");
  };

  const handleLogin = () => {
    setCurrentPage("dashboard");
  };

  const navItems = [
    { id: "dashboard" as Page, label: "Dashboard", icon: Shield },
    { id: "map" as Page, label: "Map View", icon: Menu },
    { id: "safe-zones" as Page, label: "Safe Zones", icon: Shield },
    { id: "alerts" as Page, label: "Alerts", icon: Shield },
    { id: "history" as Page, label: "History", icon: Shield },
  ];

  if (!isAuthenticated || currentPage === "login") {
    return <Login onLoginSuccess={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Toast Notifications */}
      <Toaster position="top-right" expand={true} richColors closeButton />

      {/* Header */}
      {currentPage !== "map" && (
        <header className="bg-white shadow-sm border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center h-16">
              <div className="flex items-center gap-3">
                <Shield className="w-8 h-8 text-indigo-600" />
                <div>
                  <h1 className="text-xl font-bold text-gray-900">CLMS</h1>
                  <p className="text-xs text-gray-500">
                    Child Location Monitoring
                  </p>
                </div>
              </div>

              {/* Desktop Navigation */}
              <nav className="hidden md:flex items-center gap-6">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setCurrentPage(item.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-colors relative ${currentPage === item.id
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-gray-600 hover:bg-gray-50"
                      }`}
                  >
                    <span>{item.label}</span>
                    {item.id === "alerts" && unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[20px] h-5 px-1.5 bg-red-600 text-white text-xs font-bold rounded-full animate-pulse">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </button>
                ))}
              </nav>

              <div className="flex items-center gap-4">
                <div className="hidden md:block text-right">
                  <p className="text-sm font-medium text-gray-900">
                    {user?.name}
                  </p>
                  <p className="text-xs text-gray-500">{user?.email}</p>
                </div>
                <button
                  onClick={handleLogout}
                  className="hidden md:flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <LogOut className="w-5 h-5" />
                  <span>Logout</span>
                </button>

                {/* Mobile menu button */}
                <button
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  className="md:hidden p-2 rounded-lg hover:bg-gray-100"
                >
                  {mobileMenuOpen ? (
                    <X className="w-6 h-6" />
                  ) : (
                    <Menu className="w-6 h-6" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Navigation */}
          {mobileMenuOpen && (
            <div className="md:hidden border-t border-gray-200 bg-white">
              <nav className="px-4 py-3 space-y-2">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setCurrentPage(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors w-full text-left ${currentPage === item.id
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-gray-600 hover:bg-gray-50"
                      }`}
                  >
                    <span>{item.label}</span>
                    {item.id === "alerts" && unreadCount > 0 && (
                      <span className="flex items-center justify-center min-w-[24px] h-6 px-2 bg-red-600 text-white text-xs font-bold rounded-full">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </button>
                ))}
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="flex items-center gap-3 px-3 py-2 text-gray-600 hover:bg-gray-50 rounded-lg w-full transition-colors"
                >
                  <LogOut className="w-5 h-5" />
                  <span>Logout</span>
                </button>
              </nav>
            </div>
          )}
        </header>
      )}

      {/* Main Content */}
      <main
        className={
          currentPage === "map"
            ? ""
            : "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8"
        }
      >
        {currentPage === "dashboard" && <Dashboard />}
        {currentPage === "map" && (
          <Map onNavigate={(page) => setCurrentPage(page as Page)} />
        )}
        {currentPage === "safe-zones" && (
          <SafeZones onNavigate={(page) => setCurrentPage(page as Page)} />
        )}
        {currentPage === "alerts" && <Alerts />}
        {currentPage === "history" && <History />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ChildrenProvider>
        <AlertsProvider>
          <SafeZonesProvider>
            <AppContent />
          </SafeZonesProvider>
        </AlertsProvider>
      </ChildrenProvider>
    </AuthProvider>
  );
}
