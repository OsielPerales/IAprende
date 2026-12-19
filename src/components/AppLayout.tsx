import { NavigationGuide } from './NavigationGuide'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
    Library, ClipboardList, LayoutDashboard,
    BookOpen,
    Users,
    LogOut,
    GraduationCap,
    BarChart3,
    FolderOpen,
    UserCog,
    Menu,
    X,
    Play,
    Globe,
} from 'lucide-react'
import { useState, useEffect, useRef } from 'react'
import type { UserRole } from '../types'
import { useStore } from '../store/useStore'
import { NotificationsPanel } from './NotificationsPanel'

interface NavItem {
    label: string
    path: string
    icon: React.ElementType
}

const navByRole: Record<UserRole, NavItem[]> = {
    alumno: [
        { label: 'Inicio', path: '/app', icon: LayoutDashboard },
        { label: 'Mis Cursos', path: '/app/cursos', icon: BookOpen },
        { label: 'Mis Grupos', path: '/app/grupos', icon: Users },
        { label: 'Calificaciones', path: '/app/calificaciones', icon: BarChart3 },
        { label: 'Aprendizaje continuo', path: '/app/continuo', icon: ClipboardList },
    ],
    maestro: [
        { label: 'Inicio', path: '/maestro', icon: LayoutDashboard },
        { label: 'Mis Cursos', path: '/maestro/cursos', icon: FolderOpen },
        { label: 'Impartir Curso', path: '/maestro/impartir', icon: Play },
        { label: 'Mis Grupos', path: '/maestro/grupos', icon: Users },
        { label: 'Calificaciones', path: '/maestro/calificaciones', icon: BarChart3 },
        { label: 'Aprendizaje continuo', path: '/maestro/continuo', icon: ClipboardList },
    ],
    admin: [
        { label: 'Inicio', path: '/admin', icon: LayoutDashboard },
        { label: 'Necesidades', path: '/admin/necesidades', icon: ClipboardList },
        { label: 'Biblioteca', path: '/admin/biblioteca', icon: Library },
        { label: 'Cursos', path: '/admin/cursos', icon: BookOpen },
        { label: 'Calificaciones', path: '/admin/calificaciones', icon: BarChart3 },
        { label: 'Aprendizaje continuo', path: '/admin/continuo', icon: ClipboardList },
        { label: 'Grupos', path: '/admin/grupos', icon: Users },
        { label: 'Usuarios', path: '/admin/usuarios', icon: UserCog },
    ],
}

export function AppLayout({ children }: { children: React.ReactNode }) {
    const { user, signOut } = useAuth()
    const location = useLocation()
    const navigate = useNavigate()
    const [sidebarOpen, setSidebarOpen] = useState(false)
    const { notificaciones, markNotificationRead, markAllNotificationsRead } = useStore()

    const misNotificaciones = user
        ? notificaciones.filter(n => n.destinatario_id === user.id)
        : []

    const menuButton = useRef<HTMLButtonElement>(null)
    const closeButton = useRef<HTMLButtonElement>(null)

    useEffect(() => {
        window.scrollTo(0, 0)
    }, [location.pathname])

    useEffect(() => {
        if (!sidebarOpen) return
        closeButton.current?.focus()
        const screen = window.matchMedia('(min-width: 1024px)')
        const dismiss = () => setSidebarOpen(false)
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') dismiss() }
        const trigger = menuButton.current
        document.addEventListener('keydown', onKey)
        screen.addEventListener('change', dismiss)
        return () => {
            document.removeEventListener('keydown', onKey)
            screen.removeEventListener('change', dismiss)
            trigger?.focus({ preventScroll: true })
        }
    }, [sidebarOpen])

    if (!user) return null
    const navItems = navByRole[user.rol]

    const handleSignOut = async () => {
        await signOut()
        navigate('/login')
    }

    const initials = `${user.nombre?.[0] ?? ''}${user.apellido?.[0] ?? ''}`.toUpperCase() || user.email[0].toUpperCase()

    return (
        <div className="min-h-screen flex bg-cream">
            {/* Sidebar */}
            <aside id="menu-principal"
                className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-graphite/8 flex flex-col transition-transform duration-300
                    lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full invisible lg:visible'}
                `}
            >
                {/* Logo */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-graphite/8">
                    <Link to="/" className="flex items-center gap-2.5">
                        <div className="w-9 h-9 bg-orange rounded-xl flex items-center justify-center">
                            <GraduationCap className="w-5 h-5 text-white" />
                        </div>
                        <div>
                            <span className="font-serif text-lg text-graphite leading-none block">iAprende</span>
                            <span className="text-[10px] text-graphite/40 font-mono uppercase tracking-wider">
                                {user.rol === 'admin' ? 'Administración' : user.rol === 'maestro' ? 'Docente' : 'Estudiante'}
                            </span>
                        </div>
                    </Link>
                    <button ref={closeButton} aria-label="Cerrar menú" onClick={() => setSidebarOpen(false)}
                        className="lg:hidden grid place-items-center w-11 h-11 rounded-xl hover:bg-graphite/5">
                        <X size={20} />
                    </button>
                </div>

                {/* Nav items */}
                <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
                    {navItems.map((item) => {
                        const isActive = location.pathname === item.path ||
                            (item.path.endsWith('/cursos') && location.pathname.startsWith(item.path.slice(0,-1) + '/'))
                        return (
                            <Link
                                key={item.path}
                                to={item.path} aria-current={isActive ? "page" : undefined}
                                onClick={() => setSidebarOpen(false)}
                                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${isActive
                                    ? 'bg-cobalt/10 text-cobalt font-medium'
                                    : 'text-graphite/80 hover:bg-graphite/5 hover:text-graphite'
                                    }`}
                            >
                                <item.icon className="w-[18px] h-[18px]" />
                                {item.label}
                            </Link>
                        )
                    })}
                </nav>

                {/* User info */}
                <div className="p-3 border-t border-graphite/8">
                    <div className="flex items-center gap-3 px-3 py-2">
                        <div className="w-9 h-9 bg-cobalt/10 rounded-full flex items-center justify-center text-cobalt text-xs font-bold">
                            {initials}
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-graphite truncate">{user.nombre} {user.apellido}</div>
                            <div className="text-xs text-graphite/40 truncate">{user.email}</div>
                        </div>
                    </div>
                    <button
                        onClick={handleSignOut}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-red-500/70 hover:bg-red-50 hover:text-red-600 transition-all mt-1"
                    >
                        <LogOut className="w-[18px] h-[18px]" />
                        Cerrar sesión
                    </button>
                    <a
                        href={import.meta.env.VITE_MAIN_APP_URL || 'https://desarrolloselaborados.com'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-graphite/50 hover:bg-graphite/5 hover:text-graphite transition-all mt-1"
                    >
                        <Globe className="w-[18px] h-[18px]" />
                        Sitio principal
                    </a>
                </div>
            </aside>

            {/* Overlay for mobile */}
            {sidebarOpen && (
                <div
                    className="fixed inset-0 bg-graphite/20 backdrop-blur-sm z-30 lg:hidden transition-opacity"
                    onClick={() => setSidebarOpen(false)}
                />
            )}

            {/* Main content */}
            <div inert={sidebarOpen} className="flex-1 min-w-0 w-full lg:ml-64 flex flex-col min-h-screen">
                {/* Top bar */}
                <header className="sticky top-0 z-20 bg-cream/80 backdrop-blur-md border-b border-graphite/5">
                    <div className="flex items-center justify-between h-14 px-4 lg:px-8">
                        <button
                            ref={menuButton} aria-controls="menu-principal" aria-expanded={sidebarOpen}
                            onClick={() => setSidebarOpen(true)}
                            className="lg:hidden p-2.5 rounded-lg hover:bg-graphite/5 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                            aria-label="Abrir menú"
                        >
                            <Menu className="w-5 h-5 text-graphite" />
                        </button>
                        <div className="text-xs text-graphite/40 font-mono hidden lg:block">
                            Plataforma iAprende · Desarrollos Elaborados
                        </div>
                        <div className="min-w-0 flex items-center gap-1 sm:gap-3">
                            <NavigationGuide key={location.pathname} role={user.rol} path={location.pathname}/>
                            {/* Avisos de aprendizaje continuo para alumnos y personal. */}
                            <NotificationsPanel
                                notificaciones={misNotificaciones}
                                onMarkRead={markNotificationRead}
                                onMarkAllRead={() => markAllNotificationsRead(user.id)}
                            />
                            <span className="text-xs text-graphite/70 truncate">
                                {user.nombre} · <span className="capitalize text-orange">{user.rol}</span>
                            </span>
                        </div>
                    </div>
                </header>

                {/* Page content */}
                <main className="p-4 md:p-6 lg:p-8">
                    {children}
                </main>
            </div>
        </div>
    )
}
