import { SearchIcon, BellIcon } from './icons.jsx'

export default function Header({ onMenuClick, theme = 'light', onToggleTheme }) {
  const isDark = theme === 'dark'

  return (
    <header className="sticky top-0 z-20 flex h-[68px] items-center gap-3 border-b border-stroke bg-surface/90 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <button
        onClick={onMenuClick}
        className="flex h-10 w-10 items-center justify-center rounded-xl border border-stroke bg-surface text-muted transition hover:bg-surface-alt hover:text-ink lg:hidden focus-ring"
        aria-label="Toggle navigation"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>

      <div className="hidden min-w-0 max-w-lg flex-1 items-center gap-2.5 rounded-xl border border-stroke bg-surface-alt/70 px-3.5 py-2.5 text-muted sm:flex">
        <SearchIcon className="h-4 w-4 shrink-0 text-faint" />
        <input
          type="text"
          placeholder="Search projects, files and findings…"
          className="w-full border-0 bg-transparent text-[13px] text-ink placeholder:text-faint focus:outline-none focus:ring-0"
          aria-label="Search CodeSweep"
        />
        <kbd className="hidden rounded-md border border-stroke bg-surface px-1.5 py-0.5 text-[10px] text-faint md:inline">⌘ K</kbd>
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <span className="hidden items-center gap-2 rounded-full border border-stroke-soft bg-surface-alt px-3 py-1.5 text-[11px] font-semibold text-muted md:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Workspace
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-stroke bg-surface px-3 text-[12px] font-semibold text-muted shadow-sm transition hover:border-mint hover:bg-surface-alt hover:text-ink focus-ring"
          aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
          title={`Switch to ${isDark ? 'light' : 'dark'} mode`}
        >
          {isDark ? (
            <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] text-amber" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] text-violet" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20.2 15.2A8.5 8.5 0 0 1 8.8 3.8 8.6 8.6 0 1 0 20.2 15.2Z" />
            </svg>
          )}
          <span className="hidden sm:inline">{isDark ? 'Light mode' : 'Dark mode'}</span>
        </button>

        <button
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-stroke bg-surface text-muted transition hover:bg-surface-alt hover:text-ink focus-ring"
          aria-label="Notifications"
          type="button"
        >
          <BellIcon className="h-[18px] w-[18px]" />
        </button>

        <div className="hidden items-center gap-2.5 border-l border-stroke pl-3 sm:flex">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-dim text-[12px] font-bold text-violet">CS</div>
          <div className="hidden leading-tight md:block">
            <div className="max-w-[150px] truncate text-[12.5px] font-semibold text-ink">CodeSweep Workspace</div>
            <div className="mt-0.5 text-[10.5px] text-faint">Current workspace</div>
          </div>
        </div>
      </div>
    </header>
  )
}
