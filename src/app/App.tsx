import { UpdateBar } from '../components/UpdateBar'
import { Suspense, lazy, useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { BottomNav } from './AppShell'
import { ErrorBoundary } from './ErrorBoundary'
import { useAppStore } from '../store/useAppStore'
import { Skeleton } from '../components/ui'

import Dashboard from '../features/dashboard/DashboardScreen'
import Onboarding from '../features/onboarding/OnboardingScreen'
import Assistant from '../features/assistant/AssistantScreen'

// Selten geöffnete Bereiche werden erst bei Bedarf geladen – das hält den Start schnell
const Vehicle = lazy(() => import('../features/vehicle/VehicleScreen'))
const VehicleForm = lazy(() => import('../features/vehicle/VehicleFormScreen'))
const Diagnosis = lazy(() => import('../features/diagnosis/DiagnosisScreen'))
const Maintenance = lazy(() => import('../features/maintenance/MaintenanceScreen'))
const Manual = lazy(() => import('../features/manual/ManualScreen'))
const Guides = lazy(() => import('../features/guides/GuidesScreen'))
const GuideDetail = lazy(() => import('../features/guides/GuideDetailScreen'))
const Value = lazy(() => import('../features/value/ValueScreen'))
const Parts = lazy(() => import('../features/parts/PartsScreen'))
const RepairCosts = lazy(() => import('../features/repair/RepairCostScreen'))
const Documents = lazy(() => import('../features/documents/DocumentsScreen'))
const Scan = lazy(() => import('../features/scan/ScanScreen'))
const Invoice = lazy(() => import('../features/invoice/InvoiceScreen'))
const Workshops = lazy(() => import('../features/workshops/WorkshopsScreen'))
const More = lazy(() => import('../features/more/MoreScreen'))
const Settings = lazy(() => import('../features/settings/SettingsScreen'))
const PartFinder = lazy(() => import('../features/partfinder/PartFinderScreen'))
const Lookup = lazy(() => import('../features/lookup/LookupScreen'))
const Costs = lazy(() => import('../features/costs/CostsScreen'))
const QuoteBuilder = lazy(() => import('../features/quote/QuoteScreen'))
const Reminders = lazy(() => import('../features/reminders/RemindersScreen'))
const Compare = lazy(() => import('../features/compare/CompareScreen'))
const History = lazy(() => import('../features/history/HistoryScreen'))
const Fuel = lazy(() => import('../features/fuel/FuelScreen'))
const Backup = lazy(() => import('../features/settings/BackupScreen'))
const Mechanic = lazy(() => import('../features/mechanic/MechanicScreen'))
const FuelAdvice = lazy(() => import('../features/fuel/FuelAdviceScreen'))
const Week = lazy(() => import('../features/week/WeekScreen'))
const Travel = lazy(() => import('../features/travel/TravelScreen'))
const RoutePage = lazy(() => import('../features/travel/RouteScreen'))
const Discover = lazy(() => import('../features/discover/DiscoverScreen'))
const Notices = lazy(() => import('../features/notices/NoticesScreen'))
const Ecosystem = lazy(() => import('../features/ecosystem/EcosystemScreen'))
const Quiz = lazy(() => import('../features/quiz/QuizScreen'))
const Sale = lazy(() => import('../features/sale/SaleScreen'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function LoadingPage() {
  return (
    <div className="mx-auto w-full max-w-[520px] space-y-3 px-4 pt-20">
      <Skeleton className="h-11 w-2/3" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}

function RequireOnboarding({ children }: { children: React.ReactNode }) {
  const done = useAppStore((s) => s.settings.onboardingDone)
  if (!done) return <Navigate to="/onboarding" replace />
  return <>{children}</>
}

export function App() {
  return (
    <HashRouter>
      <ScrollToTop />
      <UpdateBar />
      <ErrorBoundary>
      <Suspense fallback={<LoadingPage />}>
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route
            path="*"
            element={
              <RequireOnboarding>
                <>
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/vehicle" element={<Vehicle />} />
                    <Route path="/vehicle/new" element={<VehicleForm />} />
                    <Route path="/vehicle/:id/edit" element={<VehicleForm />} />
                    <Route path="/diagnosis" element={<Diagnosis />} />
                    <Route path="/maintenance" element={<Maintenance />} />
                    <Route path="/manual" element={<Manual />} />
                    <Route path="/part-finder" element={<PartFinder />} />
                    <Route path="/lookup" element={<Lookup />} />
                    <Route path="/costs" element={<Costs />} />
                    <Route path="/quote" element={<QuoteBuilder />} />
                    <Route path="/guides" element={<Guides />} />
                    <Route path="/guides/:id" element={<GuideDetail />} />
                    <Route path="/value" element={<Value />} />
                    <Route path="/parts" element={<Parts />} />
                    <Route path="/repair-costs" element={<RepairCosts />} />
                    <Route path="/documents" element={<Documents />} />
                    <Route path="/scan" element={<Scan />} />
                    <Route path="/invoice" element={<Invoice />} />
                    <Route path="/reminders" element={<Reminders />} />
                    <Route path="/compare" element={<Compare />} />
                    <Route path="/history" element={<History />} />
                    <Route path="/sale" element={<Sale />} />
                    <Route path="/fuel" element={<Fuel />} />
                    <Route path="/backup" element={<Backup />} />
                    <Route path="/mechanic" element={<Mechanic />} />
                    <Route path="/refuel" element={<FuelAdvice />} />
                    <Route path="/week" element={<Week />} />
                    <Route path="/travel" element={<Travel />} />
                    <Route path="/route" element={<RoutePage />} />
                    <Route path="/discover" element={<Discover />} />
                    <Route path="/notifications" element={<Notices />} />
                    <Route path="/ecosystem" element={<Ecosystem />} />
                    <Route path="/quiz" element={<Quiz />} />
                    <Route path="/workshops" element={<Workshops />} />
                    <Route path="/more" element={<More />} />
                    <Route path="/assistant" element={<Assistant />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                  <BottomNav />
                </>
              </RequireOnboarding>
            }
          />
        </Routes>
      </Suspense>
      </ErrorBoundary>
    </HashRouter>
  )
}
