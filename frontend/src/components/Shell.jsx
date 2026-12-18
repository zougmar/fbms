import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard, ClipboardList, Package, Truck, MapPin, Megaphone, Wallet,
  BarChart3, FileText, ListChecks, Users, LineChart, Settings, Sun, Moon, LogOut, Menu, UserPlus,
  Search, ChevronDown, ShoppingBag
} from 'lucide-react';
import { useApp } from '../context';
import { allowsPage, roleLabel } from '../utils';
import api from '../services/api';
import Avatar from './Avatar';
import { NotificationCenter } from '../notifications/ToastProvider';

const NAV = [
  { to: '/', icon: LayoutDashboard, fr: 'Tableau de bord', ar: 'لوحة التحكم', perm: ['dashboard', 'view'] },
  { to: '/orders', icon: ClipboardList, fr: 'Commandes', ar: 'الطلبات', perm: ['orders', 'view'] },
  { to: '/products', icon: Package, fr: 'Produits', ar: 'المنتجات', perm: ['products', 'view'] },
  { to: '/delivery', icon: Truck, fr: 'Livraison', ar: 'التوصيل', perm: ['delivery', 'view'] },
  { to: '/tasks', icon: ListChecks, fr: 'Tâches', ar: 'المهام', perm: ['tasks', 'view'] },
  { to: '/cities', icon: MapPin, fr: 'Villes & tarifs', ar: 'المدن والأسعار', perm: ['cities', 'view'] },
  { to: '/advertising', icon: Megaphone, fr: 'Publicité', ar: 'الإعلانات', perm: ['advertising', 'view'] },
  { to: '/finances', icon: Wallet, fr: 'Finances', ar: 'المالية', perm: ['finances', 'view'] },
  { to: '/reports', icon: BarChart3, fr: 'Rapports', ar: 'التقارير', perm: ['reports', 'view'] },
  { to: '/documents', icon: FileText, fr: 'Centre documents', ar: 'مركز الوثائق', perm: ['documents', 'view'] },
  { to: '/users', icon: Users, fr: 'Utilisateurs', ar: 'المستخدمون', perm: ['users', 'view'] },
  { to: '/users/performance', icon: LineChart, fr: 'Performance', ar: 'الأداء', perm: ['users', 'view'] },
  { to: '/settings', icon: Settings, fr: 'Paramètres', ar: 'الإعدادات', perm: ['settings', 'view'] }
];

export default function Shell() {
  const { user, tx, allowed, logout, lang, setLang, theme, setTheme } = useApp();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState(0);
  const navigate = useNavigate();
  const items = NAV.filter((item) => allowsPage(user, allowed, item.to, item.perm));
  const canSearch = allowsPage(user, allowed, '/orders', ['orders', 'view']);

  useEffect(() => {
    if (!user || !canSearch) return undefined;
    let stop = false;
    const pull = () => {
      api.get('/orders', { params: { status: 'À confirmer', limit: 1, page: 1 } })
        .then((res) => { if (!stop) setPending(res.data.total || 0); })
        .catch(() => {});
    };
    pull();
    const onSync = (event) => {
      if (event.detail?.changed?.includes('orders')) pull();
    };
    window.addEventListener('fbms:sync', onSync);
    return () => {
      stop = true;
      window.removeEventListener('fbms:sync', onSync);
    };
  }, [user, canSearch]);

  return (
    <div className="app-shell min-h-screen md:grid md:grid-cols-[252px_1fr]">
      <aside className={`sidebar fixed inset-y-0 z-40 flex w-[252px] flex-col p-4 transition md:sticky md:top-0 md:h-screen ${open ? 'translate-x-0' : '-translate-x-full md:translate-x-0'} ${document.dir === 'rtl' ? 'right-0' : 'left-0'}`}>
        <div className="brand">
          <div className="brand-mark"><ShoppingBag size={18} /></div>
          <div>
            <div className="brand-name">FBMS</div>
            <div className="brand-sub">Full Business Management System</div>
          </div>
        </div>
        <nav className="nav-list">
          {items.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/' || item.to === '/users'} className="nav-link" onClick={() => setOpen(false)}>
              <item.icon size={18} />
              <span>{tx(item.fr, item.ar)}</span>
              {item.to === '/orders' && pending > 0 && <em className="nav-badge">{pending > 99 ? '99+' : pending}</em>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-promo">
          <div className="promo-bars" aria-hidden="true"><span /><span /><span /><span /><span /></div>
          <p>{tx('Votre boutique grandit avec FBMS', 'متجرك ينمو مع FBMS')}</p>
          <NavLink to={allowsPage(user, allowed, '/reports', ['reports', 'view']) ? '/reports' : '/'} onClick={() => setOpen(false)}>
            {tx('Voir plus', 'عرض المزيد')} →
          </NavLink>
        </div>
      </aside>
      {open && <button className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} aria-label="Close" />}
      <div className="min-w-0">
        <header className="topbar">
          <button className="top-icon md:hidden" onClick={() => setOpen(true)} aria-label="Menu"><Menu size={18} /></button>
          {canSearch && (
            <form className="top-search" onSubmit={(event) => { event.preventDefault(); navigate(`/orders?search=${encodeURIComponent(query.trim())}`); }}>
              <Search size={16} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tx('Rechercher une commande, un produit...', 'ابحث عن طلب أو منتج...')} />
            </form>
          )}
          <div className="top-actions">
            <button className="lang-pill" type="button" onClick={() => setLang(lang === 'fr' ? 'ar' : 'fr')}>
              <span aria-hidden="true">{lang === 'fr' ? '🇫🇷' : '🇲🇦'}</span>
              {lang === 'fr' ? 'Français' : 'العربية'}
              <ChevronDown size={14} />
            </button>
            <NotificationCenter />
            <button className="top-icon" type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={tx('Thème', 'المظهر')}>
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button className="user-chip" type="button" onClick={() => navigate('/profile')}>
              <Avatar user={user} size={34} />
              <span>
                <strong>{user?.name}</strong>
                <small>{roleLabel(user?.role, tx)}</small>
              </span>
            </button>
            <button className="top-icon" type="button" title={tx('Autre compte', 'حساب آخر')} onClick={() => window.open('/login?switch=1', '_blank')}><UserPlus size={16} /></button>
            <button className="top-icon" type="button" title={tx('Déconnexion', 'تسجيل الخروج')} onClick={async () => { await logout(); navigate('/login'); }}><LogOut size={16} /></button>
          </div>
        </header>
        <main className="app-main"><Outlet /></main>
      </div>
    </div>
  );
}
