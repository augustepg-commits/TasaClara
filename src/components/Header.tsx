import { RefreshCw } from 'lucide-react';
import { ActiveView } from '../types/rates';

interface HeaderProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  historyCount: number;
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
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#DDE2DF]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        <button
          type="button"
          onClick={() => onChangeView('converter')}
          className="text-lg font-bold tracking-tight text-[#111B18] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B4D] rounded"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          TasaClara
        </button>

        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B4D] rounded ${
                  isActive
                    ? 'text-[#0F6B4D]'
                    : 'text-[#50605A] hover:text-[#111B18]'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'history' && historyCount > 0 ? (
                  <span className="ml-1.5 text-xs font-mono tabular-nums text-[#6E7E78]">
                    ({historyCount})
                  </span>
                ) : null}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#0F6B4D]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-[#0F6B4D] hover:bg-[#0B523B] disabled:opacity-70 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F6B4D] cursor-pointer"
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
  return (
    <nav
      aria-label="Navegación móvil"
      className="md:hidden bg-white border-b border-[#DDE2DF] overflow-x-auto"
    >
      <div className="max-w-6xl mx-auto px-4 flex items-center gap-1 py-2">
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`px-3 py-2 min-h-[40px] text-sm font-medium rounded-md whitespace-nowrap shrink-0 transition-colors duration-150 ${
                isActive
                  ? 'bg-[#E9F3EF] text-[#0F6B4D]'
                  : 'text-[#50605A] hover:text-[#111B18]'
              }`}
            >
              {item.label}
              {item.id === 'history' && historyCount > 0 ? ` (${historyCount})` : ''}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
