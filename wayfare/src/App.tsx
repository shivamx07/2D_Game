import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { SearchResultsPage } from './pages/SearchResultsPage';
import { AuthPage } from './pages/AuthPage';
import { SeatSelectionPage } from './pages/SeatSelectionPage';
import { TicketPage } from './pages/TicketPage';
import { MyTravelsPage } from './pages/MyTravelsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

function AppShell() {
  const { user } = useAuth();
  const [locationUrl, setLocationUrl] = useState(() => ({
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  }));

  useEffect(() => {
    const handlePop = () => {
      setLocationUrl({
        pathname: window.location.pathname || '/',
        search: window.location.search || '',
      });
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const navigate = useCallback((to: string) => {
    const url = new URL(to, window.location.origin);
    window.history.pushState({}, '', `${url.pathname}${url.search}`);
    setLocationUrl({ pathname: url.pathname, search: url.search });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const { pathname, search } = locationUrl;
  const isAdminConsoleActive = pathname.startsWith('/admin') && user?.role === 'admin';

  if (isAdminConsoleActive) {
    return <AdminDashboardPage onNavigate={navigate} />;
  }

  let content: React.ReactNode;
  if (pathname === '/' || pathname === '') {
    content = <HomePage onNavigate={navigate} />;
  } else if (pathname === '/search') {
    content = <SearchResultsPage queryString={search} onNavigate={navigate} />;
  } else if (pathname === '/login') {
    content = <AuthPage mode="login" queryString={search} onNavigate={navigate} />;
  } else if (pathname === '/register') {
    content = <AuthPage mode="register" queryString={search} onNavigate={navigate} />;
  } else if (pathname.startsWith('/seats/')) {
    const busId = Number(pathname.slice('/seats/'.length).split('/')[0]);
    content = <SeatSelectionPage busId={busId} queryString={search} onNavigate={navigate} />;
  } else if (pathname.startsWith('/ticket/')) {
    const ref = decodeURIComponent(pathname.slice('/ticket/'.length).split('/')[0] || '');
    content = <TicketPage reference={ref} onNavigate={navigate} />;
  } else if (pathname === '/my-travels') {
    content = <MyTravelsPage onNavigate={navigate} />;
  } else if (pathname.startsWith('/admin')) {
    content = <AdminDashboardPage onNavigate={navigate} />;
  } else {
    content = <HomePage onNavigate={navigate} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5F0] text-[#172238]">
      <Navbar currentPath={pathname} onNavigate={navigate} />
      <main className="flex-1">{content}</main>
      <Footer onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
