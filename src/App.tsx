import { lazy, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import { Layout } from './components/Layout';
import { AdminRoute, RequireAuth } from './components/RouteGuards';
import { HomePage } from './pages/HomePage';

// Route-level code splitting: the home page ships in the initial bundle and
// every other page loads on demand, keeping the first paint small on mobile.
const ServicesPage = lazy(() => import('./pages/ServicesPage').then((m) => ({ default: m.ServicesPage })));
const HowItWorksPage = lazy(() => import('./pages/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage })));
const ImpactPage = lazy(() => import('./pages/ImpactPage').then((m) => ({ default: m.ImpactPage })));
const HelpPage = lazy(() => import('./pages/HelpPage').then((m) => ({ default: m.HelpPage })));
const BookPage = lazy(() => import('./pages/BookPage').then((m) => ({ default: m.BookPage })));
const BookingConfirmedPage = lazy(() =>
  import('./pages/BookingConfirmedPage').then((m) => ({ default: m.BookingConfirmedPage })),
);
const ManageBookingPage = lazy(() =>
  import('./pages/ManageBookingPage').then((m) => ({ default: m.ManageBookingPage })),
);
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const MarketPage = lazy(() => import('./pages/market/MarketPage').then((m) => ({ default: m.MarketPage })));
const ListingPage = lazy(() => import('./pages/market/ListingPage').then((m) => ({ default: m.ListingPage })));
const ListingNewPage = lazy(() =>
  import('./pages/market/ListingNewPage').then((m) => ({ default: m.ListingNewPage })),
);
const ListingEditPage = lazy(() =>
  import('./pages/market/ListingEditPage').then((m) => ({ default: m.ListingEditPage })),
);
const ExchangeLandingPage = lazy(() =>
  import('./pages/exchange/ExchangeLandingPage').then((m) => ({ default: m.ExchangeLandingPage })),
);
const ExchangePartsPage = lazy(() =>
  import('./pages/exchange/ExchangePartsPage').then((m) => ({ default: m.ExchangePartsPage })),
);
const ExchangePartPage = lazy(() =>
  import('./pages/exchange/ExchangePartPage').then((m) => ({ default: m.ExchangePartPage })),
);
const ExchangeNewPage = lazy(() =>
  import('./pages/exchange/ExchangeNewPage').then((m) => ({ default: m.ExchangeNewPage })),
);
const ExchangeRequestPage = lazy(() =>
  import('./pages/exchange/ExchangeRequestPage').then((m) => ({ default: m.ExchangeRequestPage })),
);
const AccountLayout = lazy(() =>
  import('./pages/account/AccountLayout').then((m) => ({ default: m.AccountLayout })),
);
const AccountOverviewPage = lazy(() =>
  import('./pages/account/AccountOverviewPage').then((m) => ({ default: m.AccountOverviewPage })),
);
const AccountExchangesPage = lazy(() =>
  import('./pages/account/AccountExchangesPage').then((m) => ({ default: m.AccountExchangesPage })),
);
const AccountListingsPage = lazy(() =>
  import('./pages/account/AccountListingsPage').then((m) => ({ default: m.AccountListingsPage })),
);
const AccountPurchasesPage = lazy(() =>
  import('./pages/account/AccountPurchasesPage').then((m) => ({ default: m.AccountPurchasesPage })),
);
const AccountSalesPage = lazy(() =>
  import('./pages/account/AccountSalesPage').then((m) => ({ default: m.AccountSalesPage })),
);
const AccountHistoryPage = lazy(() =>
  import('./pages/account/AccountHistoryPage').then((m) => ({ default: m.AccountHistoryPage })),
);
const AccountPaymentsPage = lazy(() =>
  import('./pages/account/AccountPaymentsPage').then((m) => ({ default: m.AccountPaymentsPage })),
);
const AccountNotificationsPage = lazy(() =>
  import('./pages/account/AccountNotificationsPage').then((m) => ({ default: m.AccountNotificationsPage })),
);
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })));
const AdminOverviewPage = lazy(() =>
  import('./pages/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage })),
);
const AdminTradeInsPage = lazy(() =>
  import('./pages/admin/AdminTradeInsPage').then((m) => ({ default: m.AdminTradeInsPage })),
);
const AdminTradeInPage = lazy(() =>
  import('./pages/admin/AdminTradeInPage').then((m) => ({ default: m.AdminTradeInPage })),
);
const AdminListingsPage = lazy(() =>
  import('./pages/admin/AdminListingsPage').then((m) => ({ default: m.AdminListingsPage })),
);
const AdminReportsPage = lazy(() =>
  import('./pages/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage })),
);
const AdminOrdersPage = lazy(() =>
  import('./pages/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage })),
);
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })),
);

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
            <Route path="market" element={<MarketPage />} />
            <Route path="market/new" element={guarded(<ListingNewPage />)} />
            <Route path="market/:id" element={<ListingPage />} />
            <Route path="market/:id/edit" element={guarded(<ListingEditPage />)} />

            <Route path="login" element={<AuthPage key="login" mode="login" />} />
            <Route path="register" element={<AuthPage key="register" mode="register" />} />

            <Route path="account" element={guarded(<AccountLayout />)}>
              <Route index element={<AccountOverviewPage />} />
              <Route path="exchanges" element={<AccountExchangesPage />} />
              <Route path="listings" element={<AccountListingsPage />} />
              <Route path="purchases" element={<AccountPurchasesPage />} />
              <Route path="sales" element={<AccountSalesPage />} />
              <Route path="history" element={<AccountHistoryPage />} />
              <Route path="payments" element={<AccountPaymentsPage />} />
              <Route path="notifications" element={<AccountNotificationsPage />} />
            </Route>
            <Route path="account/exchanges/:id" element={guarded(<ExchangeRequestPage />)} />

            <Route path="admin" element={adminOnly(<AdminLayout />)}>
              <Route index element={<AdminOverviewPage />} />
              <Route path="trade-ins" element={<AdminTradeInsPage />} />
              <Route path="listings" element={<AdminListingsPage />} />
              <Route path="reports" element={<AdminReportsPage />} />
              <Route path="orders" element={<AdminOrdersPage />} />
              <Route path="users" element={<AdminUsersPage />} />
            </Route>
            <Route
              path="admin/trade-ins/:id"
              element={adminOnly(
                <AdminLayout active="trade-ins">
                  <AdminTradeInPage />
                </AdminLayout>,
              )}
            />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
