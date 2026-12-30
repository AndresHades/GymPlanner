import { useLiveQuery } from 'dexie-react-hooks'
import { ChartColumn, ClipboardList, Dumbbell, Settings } from 'lucide-react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { ErrorBoundary } from './components/ErrorBoundary'
import { RestBar, RestProvider } from './components/rest'
import { UiProvider } from './components/ui'
import { getProfile } from './db/db'
import { ExerciseEdit } from './pages/ExerciseEdit'
import { Home } from './pages/Home'
import { Logger } from './pages/Logger'
import { Onboarding } from './pages/Onboarding'
import { Options } from './pages/Options'
import { RoutineEdit, SessionEdit } from './pages/RoutineEdit'
import { Routines } from './pages/Routines'
import { Stats } from './pages/Stats'
import { WorkoutDetail } from './pages/WorkoutDetail'
import { WorkoutPage } from './pages/WorkoutPage'

const NAV = [
  { to: '/', label: 'Entrenar', icon: Dumbbell },
  { to: '/rutinas', label: 'Rutinas', icon: ClipboardList },
  { to: '/stats', label: 'Estadísticas', icon: ChartColumn },
  { to: '/opciones', label: 'Opciones', icon: Settings },
]

/** Registra el service worker (uso sin conexión) y avisa de versiones nuevas. Debe estar montado siempre. */
function UpdateNotice() {
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW()
  if (!needRefresh) return null
  return (
    <div className="foot row between">
      <span>Hay una versión nueva.</span>
      <button className="btn solid" onClick={() => void updateServiceWorker(true)}>Actualizar</button>
    </div>
  )
}

function Shell() {
  const profile = useLiveQuery(getProfile)
  const { pathname } = useLocation()
  if (!profile) return <div className="app" />
  if (!profile.onboarded) return <div className="app"><Onboarding /><UpdateNotice /></div>
  // Apuntando series no hay menú: ese sitio es para los controles.
  const logging = /^\/entreno\/./.test(pathname)
  return (
    <div className="app">
      <Routes key={pathname}>
        <Route path="/" element={<Home profile={profile} />} />
        <Route path="/entreno" element={<WorkoutPage profile={profile} />} />
        <Route path="/entreno/:itemId" element={<Logger profile={profile} />} />
        <Route path="/historial/:id" element={<WorkoutDetail />} />
        <Route path="/rutinas" element={<Routines tab="rutinas" />} />
        <Route path="/ejercicios" element={<Routines tab="ejercicios" />} />
        <Route path="/ejercicios/:id" element={<ExerciseEdit />} />
        <Route path="/rutinas/:id" element={<RoutineEdit />} />
        <Route path="/rutinas/:id/:sessionId" element={<SessionEdit />} />
        <Route path="/stats" element={<Stats tab="semana" />} />
        <Route path="/stats/ejercicio/:id?" element={<Stats tab="ejercicio" />} />
        <Route path="/stats/historial" element={<Stats tab="historial" />} />
        <Route path="/opciones" element={<Options tab="config" profile={profile} />} />
        <Route path="/opciones/perfil" element={<Options tab="perfil" profile={profile} />} />
        <Route path="*" element={<Home profile={profile} />} />
      </Routes>
      {!logging && <RestBar />}
      <UpdateNotice />
      {!logging && (
        <nav className="nav" aria-label="Principal">
          {NAV.map(({ to, label, icon: Icon }) => {
            const on = to === '/' ? /^\/(entreno)?$/.test(pathname)
              : to === '/rutinas' ? /^\/(rutinas|ejercicios)/.test(pathname)
              : to === '/stats' ? /^\/(stats|historial)/.test(pathname) : pathname.startsWith(to)
            return (
              <NavLink key={to} to={to} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}>
                <Icon size={24} strokeWidth={on ? 2.4 : 1.9} aria-hidden="true" />{label}
              </NavLink>
            )
          })}
        </nav>
      )}
    </div>
  )
}

export const App = () => (
  <ErrorBoundary>
    <HashRouter>
      <UiProvider>
        <RestProvider><Shell /></RestProvider>
      </UiProvider>
    </HashRouter>
  </ErrorBoundary>
)
