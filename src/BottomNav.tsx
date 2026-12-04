import { LayoutDashboard, Home, CalendarPlus, Plug, Shield } from 'lucide-react';
import type { Tab } from '@/lib/types';

interface BottomNavProps {
  active: Tab;
  onChange: (tab: Tab) => void;
  isAdmin?: boolean;
}

const baseItems: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'accueil', label: 'Accueil', icon: <LayoutDashboard size={22} /> },
  { id: 'villas', label: 'Mes Logements', icon: <Home size={22} /> },
  { id: 'reservations', label: 'Réservations', icon: <CalendarPlus size={22} /> },
  { id: 'services', label: 'Électricité', icon: <Plug size={22} /> },
];

export function BottomNav({ active, onChange, isAdmin = false }: BottomNavProps) {
  const items = isAdmin
    ? [...baseItems, { id: 'admin' as Tab, label: 'Admin', icon: <Shield size={22} /> }]
    : baseItems;

  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-lg border-t border-slate-100 safe-bottom">
      <div className="max-w-md mx-auto flex items-stretch px-1">
        {items.map((item) => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onChange(item.id)}
              className="flex-1 flex flex-col items-center justify-center gap-1 py-2.5 transition group"
            >
              <span
                className={`relative flex items-center justify-center w-12 h-7 rounded-full transition-all ${
                  isActive
                    ? item.id === 'admin'
                      ? 'bg-brand-700 text-white'
                      : 'bg-brand-50 text-brand-700'
                    : 'text-slate-400 group-active:scale-90'
                }`}
              >
                {item.icon}
              </span>
              <span
                className={`text-[10px] font-semibold tracking-tight transition ${
                  isActive ? (item.id === 'admin' ? 'text-brand-700' : 'text-brand-700') : 'text-slate-400'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
