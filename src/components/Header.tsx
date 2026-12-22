import { useEffect, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import { ActiveView } from '../types/rates';

interface HeaderProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  historyCount: number;
}

export const VIEW_HASHES: Record<ActiveView, string> = {
  converter: 'conversor',
  checkout: 'cobro',
  split: 'dividir',
  spread: 'brecha',
  history: 'historial',
};

export function hashToView(hash: string): ActiveView {
  const cleaned = hash.replace(/^#\/?/, '').toLowerCase();
  if (cleaned === 'cobro' || cleaned === 'checkout') return 'checkout';
  if (cleaned === 'dividir' || cleaned === 'split') return 'split';
  if (cleaned === 'brecha' || cleaned === 'spread') return 'spread';
  if (cleaned === 'historial' || cleaned === 'history') return 'history';
  return 'converter';
}

const NAV_ITEMS: Array<{ id: ActiveView; label: string }> = [
  { id: 'converter', label: 'Conversor' },
  { id: 'checkout', label: 'Cobro y vuelto' },
  { id: 'split', label: 'Dividir cuenta' },
  { id: 'spread', label: 'Brecha' },
  { id: 'history', label: 'Historial' },
];

export function Header({
  activeView,
  onChangeView,
  onRefresh,
  isRefreshing,
  historyCount,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#DCE3EC]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        <a
          href={`#${VIEW_HASHES.converter}`}
          onClick={(e) => {
            e.preventDefault();
            onChangeView('converter');
          }}
          className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF] rounded"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          <span className="w-7 h-7 overflow-hidden inline-flex items-center justify-center shrink-0">
            <img
              src="./assets/aistudio/tasaclara_logo.jpeg_ed9aa26a.png"
              alt="Logo TasaClara"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain scale-[1.85] mix-blend-multiply"
            />
          </span>
          <span>TasaClara</span>
        </a>

        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <a
                key={item.id}
                href={`#${VIEW_HASHES[item.id]}`}
                onClick={(e) => {
                  e.preventDefault();
                  onChangeView(item.id);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF] rounded ${
                  isActive
                    ? 'text-[#155EEF]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'history' && historyCount > 0 ? (
                  <span className="ml-1.5 text-xs font-mono tabular-nums text-[#64748B]">
                    ({historyCount})
                  </span>
                ) : null}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#155EEF]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-[#155EEF] hover:bg-[#0E46B8] disabled:opacity-70 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#155EEF] cursor-pointer"
        >
          <RefreshCw
            className={`w-4 h-4 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`}
          />
          <span className="hidden sm:inline">Actualizar tasas</span>
          <span className="sm:hidden">Actualizar</span>
        </button>
      </div>
    </header>
  );
}

export function MobileNav({
  activeView,
  onChangeView,
  historyCount,
}: Pick<HeaderProps, 'activeView' | 'onChangeView' | 'historyCount'>) {
  const activeRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [activeView]);

  return (
    <nav
      aria-label="Navegación móvil"
      className="md:hidden bg-white border-b border-[#DCE3EC] overflow-x-auto"
    >
      <div className="max-w-6xl mx-auto px-3 flex items-center gap-1 py-2">
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <a
              key={item.id}
              ref={isActive ? activeRef : null}
              href={`#${VIEW_HASHES[item.id]}`}
              onClick={(e) => {
                e.preventDefault();
                onChangeView(item.id);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`px-2.5 py-2 min-h-[40px] inline-flex items-center text-[13px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors duration-150 ${
                isActive
                  ? 'bg-[#EBF2FE] text-[#155EEF]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {item.label}
              {item.id === 'history' && historyCount > 0 ? ` (${historyCount})` : ''}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
