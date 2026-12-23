import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import { Layout } from './components/Layout';
import { AdminRoute, RequireAuth } from './components/RouteGuards';
import { HomePage } from './pages/HomePage';
import { ServicesPage } from './pages/ServicesPage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { ImpactPage } from './pages/ImpactPage';
import { HelpPage } from './pages/HelpPage';
import { BookPage } from './pages/BookPage';
import { BookingConfirmedPage } from './pages/BookingConfirmedPage';
import { ManageBookingPage } from './pages/ManageBookingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { AuthPage } from './pages/AuthPage';
import { MarketPage } from './pages/market/MarketPage';
import { ExchangeLandingPage } from './pages/exchange/ExchangeLandingPage';
import { ExchangePartsPage } from './pages/exchange/ExchangePartsPage';
import { ExchangePartPage } from './pages/exchange/ExchangePartPage';
import { ExchangeNewPage } from './pages/exchange/ExchangeNewPage';
import { ExchangeRequestPage } from './pages/exchange/ExchangeRequestPage';

const PlaceholderPage = lazy(() => import('./pages/PlaceholderPage'));

function RouteFallback() {
  return (
    <div className="container section section--tight" role="status" aria-live="polite">
      <p className="muted">Loading…</p>
    </div>
  );
}

function page(title: string, description: string) {
  return <PlaceholderPage title={title} description={description} />;
}

function guarded(children: ReactNode) {
  return <RequireAuth>{children}</RequireAuth>;
}

function adminOnly(children: ReactNode) {
  return <AdminRoute>{children}</AdminRoute>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="services" element={<ServicesPage />} />
              <Route path="how-it-works" element={<HowItWorksPage />} />
              <Route path="impact" element={<ImpactPage />} />
              <Route path="help" element={<HelpPage />} />
              <Route path="book" element={<BookPage />} />
              <Route path="booking/:reference" element={<BookingConfirmedPage />} />
              <Route path="manage" element={<ManageBookingPage />} />

              <Route path="exchange" element={<ExchangeLandingPage />} />
              <Route path="exchange/parts" element={<ExchangePartsPage />} />
              <Route path="exchange/parts/:slug" element={<ExchangePartPage />} />
              <Route path="exchange/new" element={guarded(<ExchangeNewPage />)} />
              <Route
                path="market"
                element={<MarketPage />}
              />
              <Route
                path="market/new"
                element={guarded(page('List a used part', 'Sell an old or unused part with your own photos, price and condition.'))}
              />
              <Route
                path="market/:id"
                element={page('Listing', 'Real photos, condition, disclosed defects and seller details.')}
              />
              <Route
                path="market/:id/edit"
                element={guarded(page('Edit listing', 'Update the details of your used-part listing.'))}
              />

              <Route path="login" element={<AuthPage key="login" mode="login" />} />
              <Route path="register" element={<AuthPage key="register" mode="register" />} />

              <Route path="account" element={guarded(page('Account dashboard', 'Your exchanges, listings, purchases, sales and notifications.'))} />
              <Route path="account/exchanges" element={guarded(page('My exchange requests', 'Track every trade-in request and its status.'))} />
              <Route path="account/exchanges/:id" element={guarded(<ExchangeRequestPage />)} />
              <Route path="account/listings" element={guarded(page('My used parts listings', 'Manage your listings, prices and status.'))} />
              <Route path="account/purchases" element={guarded(page('My purchases', 'Orders you have placed as a buyer.'))} />
              <Route path="account/sales" element={guarded(page('My sales', 'Orders for your listings and their payout state.'))} />
              <Route path="account/history" element={guarded(page('Exchange history', 'Completed and rejected exchange requests.'))} />
              <Route path="account/payments" element={guarded(page('Payment history', 'Payment ledger entries for your account.'))} />
              <Route path="account/notifications" element={guarded(page('Notifications', 'Updates about your exchanges, listings and orders.'))} />

              <Route path="admin" element={adminOnly(page('Admin console', 'Overview of exchange requests, listings, reports and orders.'))} />
              <Route path="admin/trade-ins" element={adminOnly(page('Trade-in assessment queue', 'Review and assess exchange requests.'))} />
              <Route path="admin/trade-ins/:id" element={adminOnly(page('Assess exchange request', 'Review photos, assign a value and approve or reject.'))} />
              <Route path="admin/listings" element={adminOnly(page('Listing moderation', 'Remove or restore marketplace listings.'))} />
              <Route path="admin/reports" element={adminOnly(page('Reports', 'Review reported listings and users.'))} />
              <Route path="admin/orders" element={adminOnly(page('Orders', 'Monitor order payment and payout state.'))} />

              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
