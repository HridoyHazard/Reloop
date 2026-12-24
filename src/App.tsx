import type { ReactNode } from 'react';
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
import { ListingPage } from './pages/market/ListingPage';
import { ListingNewPage } from './pages/market/ListingNewPage';
import { ListingEditPage } from './pages/market/ListingEditPage';
import { ExchangeLandingPage } from './pages/exchange/ExchangeLandingPage';
import { ExchangePartsPage } from './pages/exchange/ExchangePartsPage';
import { ExchangePartPage } from './pages/exchange/ExchangePartPage';
import { ExchangeNewPage } from './pages/exchange/ExchangeNewPage';
import { ExchangeRequestPage } from './pages/exchange/ExchangeRequestPage';
import { AccountLayout } from './pages/account/AccountLayout';
import { AccountOverviewPage } from './pages/account/AccountOverviewPage';
import { AccountExchangesPage } from './pages/account/AccountExchangesPage';
import { AccountListingsPage } from './pages/account/AccountListingsPage';
import { AccountPurchasesPage } from './pages/account/AccountPurchasesPage';
import { AccountSalesPage } from './pages/account/AccountSalesPage';
import { AccountHistoryPage } from './pages/account/AccountHistoryPage';
import { AccountPaymentsPage } from './pages/account/AccountPaymentsPage';
import { AccountNotificationsPage } from './pages/account/AccountNotificationsPage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { AdminTradeInsPage } from './pages/admin/AdminTradeInsPage';
import { AdminTradeInPage } from './pages/admin/AdminTradeInPage';
import { AdminListingsPage } from './pages/admin/AdminListingsPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';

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
