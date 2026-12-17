import { NavLink } from 'react-router-dom'
import {
  DashboardIcon,
  UploadIcon,
  OverviewIcon,
  CopyIcon,
  GhostIcon,
  WeightIcon,
  ClockIcon,
  StackIcon,
  LinkIcon,
  StorageIcon,
  TrashIcon,
  HistoryIcon,
  ReportsIcon,
} from './icons.jsx'

const primaryNav = [
  { to: '/', label: 'Dashboard', icon: DashboardIcon, end: true },
  { to: '/upload', label: 'Import project', icon: UploadIcon },
]

const findingsNav = [
  { to: '/overview', label: 'Project Overview', icon: OverviewIcon },
  { to: '/duplicates', label: 'Duplicates', icon: CopyIcon, badge: 7 },
  { to: '/unused', label: 'Potentially Unused', icon: GhostIcon },
  { to: '/large-files', label: 'Large Files', icon: WeightIcon, badge: 4 },
  { to: '/temporary-files', label: 'Temporary Files', icon: ClockIcon, badge: 8 },
  { to: '/build-artifacts', label: 'Build Artifacts', icon: StackIcon, badge: 2 },
  { to: '/backup-files', label: 'Backup Files', icon: CopyIcon },
  { to: '/references', label: 'References', icon: LinkIcon },
]

const systemNav = [
  { to: '/storage', label: 'Storage', icon: StorageIcon },
  { to: '/safe-trash', label: 'Safe Trash', icon: TrashIcon },
  { to: '/history', label: 'History', icon: HistoryIcon },
  { to: '/reports', label: 'Reports', icon: ReportsIcon },
]

function NavItem({ to, label, icon: Icon, end, badge }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => [
        'group relative flex items-center gap-3 rounded-xl px-3 py-[10px] text-[13px] font-medium transition-all duration-150 focus-ring',
        isActive
          ? 'bg-mint-dim text-mint shadow-sm'
          : 'text-muted hover:bg-surface-alt hover:text-ink',
      ].join(' ')}
    >
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-mint" />}
          <Icon className={`ml-0.5 h-[17px] w-[17px] shrink-0 ${isActive ? 'text-mint' : 'text-faint group-hover:text-ink'}`} />
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {typeof badge === 'number' && badge > 0 && (
            <span className={`rounded-lg px-1.5 py-0.5 text-[10px] font-bold tabular ${isActive ? 'bg-surface/70 text-mint' : 'bg-surface-raised text-faint'}`}>
              {badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  )
}

function SectionLabel({ children }) {
  return (
    <div className="px-3 pb-2 pt-6 text-[10px] font-bold uppercase tracking-[.12em] text-faint">
      {children}
    </div>
  )
}

export default function Sidebar({ open, onClose }) {
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[2px] lg:hidden" onClick={onClose} aria-hidden="true" />
      )}
      <aside className={[
        'fixed inset-y-0 left-0 z-40 flex w-[258px] flex-col border-r border-stroke bg-surface transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full',
      ].join(' ')}>
        <div className="flex h-[68px] shrink-0 items-center gap-3 border-b border-stroke px-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-mint text-white shadow-sm">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 17 17 4" /><path d="M4 17h4l9-9-4-4-9 9Z" /><path d="M4 20h16" />
            </svg>
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-[16px] font-extrabold tracking-tight text-ink">CodeSweep<span className="text-mint">.</span></div>
            <div className="mt-1 text-[10px] font-medium tracking-wide text-faint">CODE HEALTH WORKSPACE</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-5">
          <SectionLabel>Workspace</SectionLabel>
          <div className="space-y-1">{primaryNav.map((item) => <NavItem key={item.to} {...item} />)}</div>

          <SectionLabel>Code analysis</SectionLabel>
          <div className="space-y-1">{findingsNav.map((item) => <NavItem key={item.to} {...item} />)}</div>

          <SectionLabel>Management</SectionLabel>
          <div className="space-y-1">{systemNav.map((item) => <NavItem key={item.to} {...item} />)}</div>
        </nav>

        <div className="shrink-0 border-t border-stroke p-4">
          <div className="rounded-xl border border-stroke-soft bg-surface-alt p-3">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-[11px] font-semibold text-ink">Workspace ready</span>
            </div>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-faint">Your projects and analysis tools are in one place.</p>
          </div>
          <div className="mt-3 px-1 text-[10px] text-faint">CodeSweep · Project Health Scanner</div>
        </div>
      </aside>
    </>
  )
}
