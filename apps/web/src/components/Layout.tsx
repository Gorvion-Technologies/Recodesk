import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Users, UserSquare, IndianRupee, Target, Wallet, LogOut } from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../auth/AuthContext';
import type { Role } from '../types';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Role[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'SUPERVISOR', 'COLLECTOR'] },
  { to: '/users', label: 'Users', icon: Users, roles: ['ADMIN', 'SUPERVISOR'] },
  { to: '/customers', label: 'Customers', icon: UserSquare, roles: ['ADMIN', 'SUPERVISOR', 'COLLECTOR'] },
  { to: '/collections', label: 'Collections', icon: IndianRupee, roles: ['ADMIN', 'SUPERVISOR', 'COLLECTOR'] },
  { to: '/performance', label: 'Targets', icon: Target, roles: ['ADMIN', 'SUPERVISOR', 'COLLECTOR'] },
  { to: '/remittances', label: 'Handovers', icon: Wallet, roles: ['ADMIN', 'SUPERVISOR', 'COLLECTOR'] },
];

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  const items = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex h-full">
      <aside className="flex w-60 flex-col border-r border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="text-lg font-semibold text-brand-700">RecoDesk</div>
          <div className="text-xs uppercase tracking-wide text-slate-400">Admin Panel</div>
        </div>

        <nav className="flex-1 px-2 py-3">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                clsx(
                  'mb-1 flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )
              }
            >
              <item.icon size={18} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-200 px-3 py-3">
          <div className="px-2 pb-2">
            <div className="text-sm font-medium text-slate-900">{user.fullName}</div>
            <div className="text-xs text-slate-500">
              {user.username} &middot; {user.role}
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
