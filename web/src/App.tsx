import { QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { createQueryClient } from './api/queryClient'
import { AuthProvider } from './auth/AuthProvider'
import { RequireAuth } from './auth/RequireAuth'
import { RootRedirect } from './auth/RootRedirect'
import { ClosedRepairsPage } from './features/repairs/ClosedRepairsPage'
import { RepairBoardPage } from './features/repairs/RepairBoardPage'
import { RepairDetailPage } from './features/repairs/RepairDetailPage'
import { RepairDonePage } from './features/repairs/RepairDonePage'
import { RepairNewPage } from './features/repairs/RepairNewPage'
import { PurchasesPage } from './features/purchases/PurchasesPage'
import { AppShell } from './components/layout/AppShell'
import { RoomPageNotFound } from './components/states/RoomPageNotFound'
import { ToastProvider } from './components/ui/Toast'
import { JoinPage } from './features/auth/JoinPage'
import { LoginPage } from './features/auth/LoginPage'
import { ReceiptPage } from './features/attachments/ReceiptPage'
import { PaymentFormPage } from './features/payments/PaymentFormPage'
import { PaymentSubmittedPage } from './features/payments/PaymentSubmittedPage'
import { ExpenseDetailPage } from './features/expenses/ExpenseDetailPage'
import { ExpenseCreatedPage } from './features/expenses/ExpenseCreatedPage'
import { ExpenseFormPage } from './features/expenses/ExpenseFormPage'
import { LedgerPage } from './features/expenses/LedgerPage'
import { AccountPage } from './features/account/AccountPage'
import { ChangePasswordPage } from './features/account/ChangePasswordPage'
import { MembersPage } from './features/members/MembersPage'
import { OverviewPage } from './features/overview/OverviewPage'

const queryClient = createQueryClient()
// Development-only preview route; `import.meta.env.DEV` is a build-time constant, so this is dropped from production.
const StatesGallery = import.meta.env.DEV ? lazy(() => import('./dev/StatesGallery')) : null

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/join" element={<JoinPage />} />
              {StatesGallery && (
                <Route
                  path="/dev/states"
                  element={
                    <Suspense>
                      <StatesGallery />
                    </Suspense>
                  }
                />
              )}
              <Route element={<RequireAuth />}>
                <Route path="/change-password" element={<ChangePasswordPage />} />
                <Route path="/rooms/:roomId" element={<AppShell />}>
                  <Route index element={<OverviewPage />} />
                  <Route path="expenses" element={<LedgerPage />} />
                  {/* Specific routes stay above `expenses/:id` so `new` is never read as an id. */}
                  <Route path="expenses/new" element={<ExpenseFormPage mode="create" />} />
                  <Route path="expenses/:id/edit" element={<ExpenseFormPage mode="edit" />} />
                  <Route path="expenses/:id/created" element={<ExpenseCreatedPage />} />
                  <Route path="expenses/:id/pay" element={<PaymentFormPage />} />
                  <Route path="expenses/:id/paid" element={<PaymentSubmittedPage />} />
                  <Route path="attachments/:attachmentId" element={<ReceiptPage />} />
                  <Route path="expenses/:id" element={<ExpenseDetailPage />} />
                  <Route path="purchases" element={<PurchasesPage />} />
                  <Route path="repairs" element={<RepairBoardPage />} />
                  {/* `new` and `closed` stay above `repairs/:id` so they are never read as an id. */}
                  <Route path="repairs/new" element={<RepairNewPage />} />
                  <Route path="repairs/closed" element={<ClosedRepairsPage />} />
                  <Route path="repairs/:id/done" element={<RepairDonePage />} />
                  <Route path="repairs/:id" element={<RepairDetailPage />} />
                  <Route path="members" element={<MembersPage />} />
                  <Route path="account" element={<AccountPage />} />
                  <Route path="*" element={<RoomPageNotFound />} />
                </Route>
              </Route>
              <Route path="*" element={<RootRedirect />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
