import ContinuousLearning from './pages/ContinuousLearning'
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { RoleGuard } from './components/RoleGuard'
import { AppLayout } from './components/AppLayout'
import { LoginPage, RegisterPage } from './pages/Auth'
import { AlumnoDashboard, MaestroDashboard, AdminDashboard } from './pages/Dashboards'
import { GruposAdmin } from './pages/GruposAdmin'
import { CursosMaestro, CursoEditor } from './pages/CursoEditor'
import { CursosAlumno, CursoViewer } from './pages/CursoViewer'
import { CalificacionesAlumno } from './pages/CalificacionesAlumno'
import { GradebookMaestro } from './pages/GradebookMaestro'
import { GestionUsuarios } from './pages/GestionUsuarios'
import { ImpartirCurso, CursosImpartir } from './pages/ImpartirCurso'
import { GruposAlumno } from './pages/GruposAlumno'
import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { useStore } from './store/useStore'
import './index.css'
import { AcademyInbox } from './components/AcademyAudit'
const Knowledge = lazy(() => import('./pages/Knowledge'))

const CursoIAInteractivoV3Preview = lazy(() => import('./pages/CursoIAInteractivoV3Preview').then(m => ({ default: m.CursoIAInteractivoV3Preview })))

function StoreInitializer({ children }: { children: ReactNode }) {
    const initStoreListeners = useStore(s => s.initStoreListeners)
    const { user, loading } = useAuth()

    useEffect(() => {
        // Solo abrir listeners de Firestore cuando el usuario está autenticado.
        // Esto evita errores permission-denied en páginas públicas y cierra
        // los listeners automáticamente al hacer signOut.
        if (loading || !user) return
        const unsub = initStoreListeners(user)
        return () => unsub()
    }, [user, loading, initStoreListeners])

    return <>{children}</>
}

function RoleRedirect() {
    const { user, loading } = useAuth()
    if (loading) return null
    if (!user) return <Navigate to="/login" replace />
    if (user.rol === 'admin') return <Navigate to="/admin" replace />
    if (user.rol === 'maestro') return <Navigate to="/maestro" replace />
    return <Navigate to="/app" replace />
}

function CursoEditorWrapper() {
    const { id } = useParams<{ id: string }>()
    return id ? <CursoEditor key={id} cursoId={id} /> : <div>Curso no encontrado</div>
}

function CursoViewerWrapper() {
    const { user } = useAuth()
    const { id } = useParams<{ id: string }>()
    return id ? <CursoViewer key={JSON.stringify([user?.id, id])} cursoId={id} /> : <div>Curso no encontrado</div>
}

function ImpartirCursoWrapper() {
    const { id } = useParams<{ id: string }>()
    return id ? <ImpartirCurso cursoId={id} /> : <div>Curso no encontrado</div>
}

function App() {
    return (
        <BrowserRouter>
            <AuthProvider>
                <StoreInitializer>
                    <Routes>
                        {/* Public */}
                        <Route path="/login" element={<LoginPage />} />
                        <Route path="/registro" element={<RegisterPage />} />
                        <Route path="/" element={<RoleRedirect />} />

                    {/* ── Alumno ── */}
                    <Route path="/app" element={<RoleGuard allowedRoles={['alumno']}><AppLayout><AlumnoDashboard /></AppLayout></RoleGuard>} />
                    <Route path="/app/cursos" element={<RoleGuard allowedRoles={['alumno']}><AppLayout><CursosAlumno /></AppLayout></RoleGuard>} />
                    <Route path="/app/curso/:id" element={<RoleGuard allowedRoles={['alumno']}><AppLayout><CursoViewerWrapper /></AppLayout></RoleGuard>} />
                    <Route path="/app/grupos" element={<RoleGuard allowedRoles={['alumno']}><AppLayout><GruposAlumno /></AppLayout></RoleGuard>} />
                    <Route path="/app/continuo" element={<RoleGuard allowedRoles={['alumno']}><AppLayout><ContinuousLearning /></AppLayout></RoleGuard>} />
                    <Route path="/app/calificaciones" element={<RoleGuard allowedRoles={['alumno']}><AppLayout><CalificacionesAlumno /></AppLayout></RoleGuard>} />

                    {/* ── Maestro ── */}
                    <Route path="/maestro" element={<RoleGuard allowedRoles={['maestro']}><AppLayout><MaestroDashboard /></AppLayout></RoleGuard>} />
                    <Route path="/maestro/curso-ia-v3/preview" element={<RoleGuard allowedRoles={['maestro']}><AppLayout><Suspense fallback={<div className="p-6 text-graphite/60">Cargando vista previa…</div>}><CursoIAInteractivoV3Preview /></Suspense></AppLayout></RoleGuard>} />
                    <Route path="/maestro/cursos" element={<RoleGuard allowedRoles={['maestro']}><AppLayout><CursosMaestro /></AppLayout></RoleGuard>} />
                    <Route path="/maestro/curso/:id/editar" element={<RoleGuard allowedRoles={['maestro']}><AppLayout><CursoEditorWrapper /></AppLayout></RoleGuard>} />
                    <Route path="/maestro/grupos" element={<RoleGuard allowedRoles={['maestro']}><AppLayout><GruposAdmin /></AppLayout></RoleGuard>} />
                    <Route path="/maestro/continuo" element={<RoleGuard allowedRoles={['maestro']}><AppLayout><ContinuousLearning /></AppLayout></RoleGuard>} />
                    <Route path="/maestro/calificaciones" element={<RoleGuard allowedRoles={['maestro']}><AppLayout><GradebookMaestro /></AppLayout></RoleGuard>} />
                    <Route path="/maestro/impartir" element={<RoleGuard allowedRoles={['maestro']}><AppLayout><CursosImpartir /></AppLayout></RoleGuard>} />
                    <Route path="/maestro/curso/:id/impartir" element={<RoleGuard allowedRoles={['maestro']}><ImpartirCursoWrapper /></RoleGuard>} />

                    {/* ── Admin ── */}
                    <Route path="/admin" element={<RoleGuard allowedRoles={['admin']}><AppLayout><AdminDashboard /></AppLayout></RoleGuard>} />
                    <Route path="/admin/biblioteca" element={<RoleGuard allowedRoles={['admin']}><AppLayout><Suspense fallback={<p>Cargando biblioteca…</p>}><Knowledge /></Suspense></AppLayout></RoleGuard>} />
                    <Route path="/admin/necesidades" element={<RoleGuard allowedRoles={['admin']}><AppLayout><AcademyInbox /></AppLayout></RoleGuard>} />
                    <Route path="/admin/usuarios" element={<RoleGuard allowedRoles={['admin']}><AppLayout><GestionUsuarios /></AppLayout></RoleGuard>} />
                    <Route path="/admin/grupos" element={<RoleGuard allowedRoles={['admin']}><AppLayout><GruposAdmin /></AppLayout></RoleGuard>} />
                    <Route path="/admin/curso-ia-v3/preview" element={<RoleGuard allowedRoles={['admin']}><AppLayout><Suspense fallback={<div className="p-6 text-graphite/60">Cargando vista previa…</div>}><CursoIAInteractivoV3Preview /></Suspense></AppLayout></RoleGuard>} />
                    <Route path="/admin/cursos" element={<RoleGuard allowedRoles={['admin']}><AppLayout><CursosMaestro /></AppLayout></RoleGuard>} />
                    <Route path="/admin/curso/:id/editar" element={<RoleGuard allowedRoles={['admin']}><AppLayout><CursoEditorWrapper /></AppLayout></RoleGuard>} />
                    <Route path="/admin/continuo" element={<RoleGuard allowedRoles={['admin']}><AppLayout><ContinuousLearning /></AppLayout></RoleGuard>} />
                    <Route path="/admin/calificaciones" element={<RoleGuard allowedRoles={['admin']}><AppLayout><GradebookMaestro /></AppLayout></RoleGuard>} />
                    <Route path="/admin/config" element={<RoleGuard allowedRoles={['admin']}><AppLayout><div className="text-graphite/40 font-mono text-sm">Configuración — Próximamente</div></AppLayout></RoleGuard>} />

                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
                </StoreInitializer>
            </AuthProvider>
        </BrowserRouter>
    )
}

export default App
