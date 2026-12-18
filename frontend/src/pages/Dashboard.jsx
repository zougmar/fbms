import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck, Ban, CalendarDays, Clock3, Megaphone, PackageCheck, Percent,
  Receipt, RotateCcw, ShoppingBag, TrendingUp, Truck, Undo2, Wallet, MapPin
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../services/api';
import { useLiveReload } from '../live';
import { useApp } from '../context';
import { latestProductImage } from '../components/ProductImage';
import { WarningAlert } from '../notifications/alerts';
import { allowsPage } from '../utils';

const PRESETS = [
  { id: '7', days: 7, fr: '7 jours', ar: '7 أيام' },
  { id: '30', days: 30, fr: 'Derniers 30 jours', ar: 'آخر 30 يوما' },
  { id: '90', days: 90, fr: '3 mois', ar: '3 أشهر' },
  { id: '365', days: 365, fr: '1 an', ar: 'سنة' }
];

const STATUS_GROUPS = [
  { key: 'delivered', fr: 'Livrées', ar: 'مسلّمة', color: '#22c55e', statuses: ['Livrée'] },
  { key: 'open', fr: 'En cours', ar: 'قيد المعالجة', color: '#f59e0b', statuses: ['À confirmer', 'Confirmée', 'En préparation', 'Expédiée'] },
  { key: 'returned', fr: 'Retours', ar: 'مرتجعة', color: '#fb7185', statuses: ['Retour'] },
  { key: 'cancelled', fr: 'Annulées', ar: 'ملغاة', color: '#94a3b8', statuses: ['Annulée'] }
];

function iso(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function presetRange(days) {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - (days - 1));
  return { from: iso(from), to: iso(to) };
}

function previousWindow(from, to) {
  if (!from || !to) return null;
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return null;
  const length = Math.round((end - start) / 86400000) + 1;
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (length - 1));
  return { from: iso(prevStart), to: iso(prevEnd) };
}

function count(value) {
  return new Intl.NumberFormat('fr-FR').format(Number(value) || 0);
}

function compactMoney(value) {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(value) || 0)} MAD`;
}

function delta(current, previous, mode) {
  const next = Number(current) || 0;
  const prev = Number(previous) || 0;
  if (mode === 'points') return next - prev;
  if (!prev) return next ? 100 : 0;
  return ((next - prev) / Math.abs(prev)) * 100;
}

function formatDelta(value) {
  if (value == null || !Number.isFinite(value)) return null;
  const rounded = Math.round(value * 10) / 10;
  const text = `${rounded > 0 ? '+' : ''}${rounded.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}%`;
  return { text, up: rounded >= 0 };
}

function shortDate(value) {
  const [y, m, d] = String(value || '').split('-');
  if (!d) return value || '';
  return `${d}/${m}`;
}

function monthLabel(value) {
  const [y, m] = String(value || '').split('-');
  if (!m) return value || '';
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
}

function Spark({ points, color }) {
  const values = (points.length ? points : [0, 0]).map((item) => Number(item) || 0);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const width = 120;
  const height = 36;
  const coords = values.map((value, index) => {
    const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width;
    const y = height - 3 - ((value - min) / (max - min || 1)) * (height - 8);
    return [x, y];
  });
  const line = coords.map(([x, y]) => `${x},${y}`).join(' ');
  const fill = `0,${height} ${line} ${width},${height}`;
  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <polygon points={fill} fill={color} opacity="0.16" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Gauge({ value }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <svg className="gauge" viewBox="0 0 140 140" aria-hidden="true">
      <circle cx="70" cy="70" r={radius} className="gauge-track" />
      <circle
        cx="70"
        cy="70"
        r={radius}
        className="gauge-value"
        strokeDasharray={circumference}
        strokeDashoffset={circumference - (pct / 100) * circumference}
      />
      <text x="70" y="66" textAnchor="middle" className="gauge-number">{pct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}%</text>
      <text x="70" y="86" textAnchor="middle" className="gauge-caption">OK</text>
    </svg>
  );
}

function SalesTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <strong>{label}</strong>
      {payload.map((item) => (
        <p key={item.dataKey}>{item.name}: {item.dataKey === 'revenue' ? compactMoney(item.value) : count(item.value)}</p>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { user, tx, fail, allowed } = useApp();
  const initial = presetRange(30);
  const [filters, setFilters] = useState({ ...initial, city: '', product: '', status: '', preset: '30' });
  const [cities, setCities] = useState([]);
  const [products, setProducts] = useState([]);
  const [data, setData] = useState(null);
  const [previous, setPrevious] = useState(null);
  const [lowStock, setLowStock] = useState([]);

  useEffect(() => {
    api.get('/cities', { params: { active: true } }).then((res) => setCities(res.data.items)).catch(fail);
    api.get('/products', { params: { limit: 200 } }).then((res) => setProducts(res.data.items)).catch(fail);
  }, []);

  const loadDashboard = () => {
    const params = Object.fromEntries(Object.entries({
      from: filters.from, to: filters.to, city: filters.city, product: filters.product, status: filters.status
    }).filter(([, value]) => value));
    api.get('/dashboard', { params }).then((res) => setData(res.data)).catch(fail);
    const before = previousWindow(filters.from, filters.to);
    if (before) {
      api.get('/dashboard', { params: { ...params, ...before } }).then((res) => setPrevious(res.data.kpis || null)).catch(() => setPrevious(null));
    } else {
      setPrevious(null);
    }
    api.get('/products/low-stock').then((res) => setLowStock(res.data.items || [])).catch(() => {});
  };
  useEffect(() => { loadDashboard(); }, [filters]);
  useLiveReload(['orders', 'products', 'finances', 'campaigns'], loadDashboard);

  const kpis = data?.kpis || {};
  const seeMoney = kpis.totalRevenue !== undefined;
  const ordersSeries = (data?.sales || []).map((row) => row.orders);
  const revenueSeries = (data?.sales || []).map((row) => row.revenue);
  const sales = (data?.sales || []).map((row) => ({ ...row, label: shortDate(row.date) }));
  const imageByName = useMemo(() => new Map(products.map((product) => [product.name, latestProductImage(product.images)])), [products]);

  const applyPreset = (id) => {
    const preset = PRESETS.find((item) => item.id === id);
    if (!preset) {
      setFilters((current) => ({ ...current, preset: 'custom' }));
      return;
    }
    setFilters((current) => ({ ...current, ...presetRange(preset.days), preset: id }));
  };

  const change = (key, mode = 'ratio') => {
    if (!previous) return null;
    const current = Number(kpis[key]) || 0;
    const before = Number(previous[key]) || 0;
    if (!before) return null;
    return formatDelta(delta(current, before, mode));
  };

  const countCards = [
    ['totalOrders', tx('Commandes', 'الطلبات'), ShoppingBag, 'teal', ordersSeries],
    ['confirmedOrders', tx('Confirmés', 'المؤكدة'), BadgeCheck, 'blue', ordersSeries],
    ['pendingOrders', tx('À confirmer', 'بانتظار التأكيد'), Clock3, 'amber', ordersSeries],
    ['shippedOrders', tx('Expédiés', 'المشحونة'), Truck, 'violet', ordersSeries],
    ['deliveredOrders', tx('Livrées', 'المسلّمة'), PackageCheck, 'green', ordersSeries],
    ['returnedOrders', tx('Retours', 'المرتجعة'), Undo2, 'red', ordersSeries],
    ['cancelledOrders', tx('Annulées', 'الملغاة'), Ban, 'slate', ordersSeries]
  ];
  const moneyCards = [
    ['totalRevenue', tx('Chiffre d\'affaires', 'رقم المعاملات'), Wallet, 'teal', true, revenueSeries],
    ['netProfit', tx('Bénéfice net', 'الربح الصافي'), TrendingUp, 'green', true, revenueSeries],
    ['deliverySuccessRate', tx('Taux de livraison', 'نسبة التسليم'), Percent, 'blue', false, ordersSeries, 'points'],
    ['returnRate', tx('Taux de retour', 'نسبة الإرجاع'), RotateCcw, 'red', false, ordersSeries, 'points'],
    ['advertisingExpenses', tx('Publicité', 'الإعلانات'), Megaphone, 'violet', true, revenueSeries],
    ['averageOrderValue', tx('Panier moyen', 'متوسط الطلب'), Receipt, 'amber', true, revenueSeries]
  ].filter(([key]) => kpis[key] !== undefined);

  const statusSlices = STATUS_GROUPS.map((group) => ({
    ...group,
    name: tx(group.fr, group.ar),
    value: (data?.ordersByStatus || []).filter((item) => group.statuses.includes(item.status)).reduce((sum, item) => sum + item.value, 0)
  })).filter((item) => item.value > 0);
  const statusTotal = statusSlices.reduce((sum, item) => sum + item.value, 0) || kpis.totalOrders || 0;
  const cityRows = (data?.ordersByCity || []).slice(0, 5);
  const cityTotal = kpis.totalOrders || cityRows.reduce((sum, item) => sum + item.orders, 0) || 1;
  const productRows = (data?.topProducts || []).slice(0, 5);
  const productTotal = productRows.reduce((sum, item) => sum + item.quantity, 0) || 1;
  const margin = kpis.totalRevenue ? (kpis.netProfit / kpis.totalRevenue) * 100 : 0;
  const canOpen = (path, perm) => allowsPage(user, allowed, path, perm);

  return (
    <div className="dash">
      <div className="dash-head">
        <div>
          <h1>{tx('Tableau de bord', 'لوحة التحكم')}</h1>
          <p>{tx('Vue d\'ensemble de votre activité commerciale', 'نظرة عامة على نشاطك التجاري')}</p>
        </div>
        <label className="range-picker">
          <CalendarDays size={16} />
          <select value={filters.preset} onChange={(event) => applyPreset(event.target.value)}>
            {PRESETS.map((item) => <option key={item.id} value={item.id}>{tx(item.fr, item.ar)}</option>)}
            <option value="custom">{tx('Personnalisé', 'مخصص')}</option>
          </select>
        </label>
      </div>

      {filters.preset === 'custom' && (
        <div className="dash-filters">
          <input className="field" type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value, preset: 'custom' })} />
          <input className="field" type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value, preset: 'custom' })} />
        </div>
      )}
      <div className="dash-filters">
        <select className="select" value={filters.city} onChange={(event) => setFilters({ ...filters, city: event.target.value })}>
          <option value="">{tx('Toutes les villes', 'كل المدن')}</option>
          {cities.map((city) => <option key={city._id} value={city._id}>{city.name}</option>)}
        </select>
        <select className="select" value={filters.product} onChange={(event) => setFilters({ ...filters, product: event.target.value })}>
          <option value="">{tx('Tous les produits', 'كل المنتجات')}</option>
          {products.map((product) => <option key={product._id} value={product._id}>{product.name}</option>)}
        </select>
        <select className="select" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
          <option value="">{tx('Tous les statuts', 'كل الحالات')}</option>
          {['À confirmer', 'Confirmée', 'En préparation', 'Expédiée', 'Livrée', 'Retour', 'Annulée'].map((status) => <option key={status}>{status}</option>)}
        </select>
      </div>

      {lowStock.length > 0 && (
        <WarningAlert
          title={tx('Stock faible', 'مخزون منخفض')}
          message={lowStock.map((item) => `${item.name} (${item.stock})`).join(' · ')}
        />
      )}

      <section className="dash-kpis">
        {countCards.map(([key, label, Icon, tone, series]) => {
          const trend = change(key);
          return (
            <article key={key} className={`stat-card tone-${tone}`}>
              <div className="stat-top">
                <span className="stat-icon"><Icon size={16} strokeWidth={2.3} /></span>
                <p>{label}</p>
              </div>
              <strong>{count(kpis[key])}</strong>
              {trend && <span className={trend.up ? 'delta up' : 'delta down'}>{trend.text}</span>}
              <Spark points={series} color="var(--tone)" />
            </article>
          );
        })}
      </section>

      {moneyCards.length > 0 && (
        <section className="dash-metrics">
          {moneyCards.map(([key, label, Icon, tone, isMoney, series, mode]) => {
            const trend = change(key, mode);
            const value = isMoney ? compactMoney(kpis[key]) : `${Number(kpis[key] || 0).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}%`;
            return (
              <article key={key} className={`metric-card tone-${tone}`}>
                <div>
                  <div className="stat-top">
                    <span className="stat-icon"><Icon size={16} strokeWidth={2.3} /></span>
                    <p>{label}</p>
                  </div>
                  <strong>{value}</strong>
                  {trend && <span className={trend.up ? 'delta up' : 'delta down'}>{trend.text}</span>}
                </div>
                <Spark points={series} color="var(--tone)" />
              </article>
            );
          })}
        </section>
      )}

      <section className="dash-main">
        <article className="panel">
          <header className="panel-head">
            <div>
              <h2>{tx('Performance des ventes', 'أداء المبيعات')}</h2>
              <div className="legend">
                {seeMoney && <span><i className="swatch sales" />{tx('Ventes', 'المبيعات')}</span>}
                <span><i className="swatch orders" />{tx('Commandes', 'الطلبات')}</span>
              </div>
            </div>
            <div className="tabs">
              {PRESETS.map((item) => (
                <button key={item.id} type="button" className={filters.preset === item.id ? 'active' : ''} onClick={() => applyPreset(item.id)}>
                  {tx(item.fr === 'Derniers 30 jours' ? '30 jours' : item.fr, item.ar)}
                </button>
              ))}
            </div>
          </header>
          <div className="chart-box">
            <ResponsiveContainer>
              <AreaChart data={sales} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="ordersFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22c55e" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="orders" tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} width={36} />
                <YAxis yAxisId="revenue" orientation="right" hide />
                <Tooltip content={<SalesTip />} />
                <Area yAxisId="orders" type="monotone" dataKey="orders" name={tx('Commandes', 'الطلبات')} stroke="#3b82f6" fill="url(#ordersFill)" strokeWidth={2.5} />
                {seeMoney && <Area yAxisId="revenue" type="monotone" dataKey="revenue" name={tx('Ventes', 'المبيعات')} stroke="#22c55e" fill="url(#salesFill)" strokeWidth={2.5} />}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="panel">
          <header className="panel-head">
            <h2>{tx('Commandes par statut', 'الطلبات حسب الحالة')}</h2>
          </header>
          <div className="status-body">
            <div className="donut-wrap">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={statusSlices} dataKey="value" nameKey="name" innerRadius={58} outerRadius={80} paddingAngle={3} stroke="none">
                    {statusSlices.map((slice) => <Cell key={slice.key} fill={slice.color} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="donut-center">
                <strong>{count(statusTotal)}</strong>
                <span>Total</span>
              </div>
            </div>
            <ul className="status-legend">
              {statusSlices.map((slice) => (
                <li key={slice.key}>
                  <i style={{ background: slice.color }} />
                  <span>{slice.name}</span>
                  <b>{statusTotal ? Math.round((slice.value / statusTotal) * 100) : 0}%</b>
                  <em>{count(slice.value)}</em>
                </li>
              ))}
              {statusSlices.length === 0 && <li className="muted">{tx('Aucune commande sur cette période.', 'لا توجد طلبات في هذه الفترة.')}</li>}
            </ul>
          </div>
        </article>
      </section>

      <section className="dash-bottom">
        <article className="panel">
          <header className="panel-head">
            <h2>{tx('Commandes par ville', 'الطلبات حسب المدينة')}</h2>
            {canOpen('/cities', ['cities', 'view']) && <Link to="/cities">{tx('Voir tout', 'عرض الكل')}</Link>}
          </header>
          <ul className="rank-list">
            {cityRows.map((row) => (
              <li key={row.city}>
                <span className="pin"><MapPin size={14} /></span>
                <div>
                  <strong>{row.city || '—'}</strong>
                  <small>{Math.round((row.orders / cityTotal) * 1000) / 10}%</small>
                </div>
                <b>{count(row.orders)}</b>
              </li>
            ))}
            {cityRows.length === 0 && <li className="muted">{tx('Aucune ville.', 'لا توجد مدن.')}</li>}
          </ul>
        </article>

        <article className="panel">
          <header className="panel-head">
            <h2>{tx('Produits les plus vendus', 'المنتجات الأكثر مبيعا')}</h2>
            {canOpen('/products', ['products', 'view']) && <Link to="/products">{tx('Voir tout', 'عرض الكل')}</Link>}
          </header>
          <ul className="rank-list">
            {productRows.map((row, index) => {
              const src = imageByName.get(row.product);
              return (
                <li key={row.product}>
                  <span className="rank">{index + 1}</span>
                  {src ? <img src={src} alt="" /> : <span className="letter">{(row.product || '?').charAt(0)}</span>}
                  <div>
                    <strong>{row.product}</strong>
                    <small>{count(row.quantity)} {tx('vendus', 'مبيعة')}</small>
                  </div>
                  <b>{Math.round((row.quantity / productTotal) * 100)}%</b>
                </li>
              );
            })}
            {productRows.length === 0 && <li className="muted">{tx('Aucun produit.', 'لا توجد منتجات.')}</li>}
          </ul>
        </article>

        <article className="panel center-card">
          <header className="panel-head"><h2>{tx('Livraison', 'التوصيل')}</h2></header>
          <Gauge value={kpis.deliverySuccessRate} />
          <p className="gauge-label">{tx('Livraison réussie', 'تسليم ناجح')}</p>
          {change('deliverySuccessRate', 'points') && <span className={change('deliverySuccessRate', 'points').up ? 'delta up' : 'delta down'}>{change('deliverySuccessRate', 'points').text}</span>}
        </article>

        {seeMoney && (
          <article className="panel">
            <header className="panel-head">
              <div>
                <h2>{tx('Analyse du bénéfice', 'تحليل الربح')}</h2>
                <p className="panel-note">{margin.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}% {tx('de marge', 'هامش')}</p>
              </div>
              {canOpen('/finances', ['finances', 'view']) && <Link to="/finances">{tx('Voir tout', 'عرض الكل')}</Link>}
            </header>
            <div className="chart-box short">
              <ResponsiveContainer>
                <AreaChart data={(data?.profitByMonth || []).map((row) => ({ ...row, label: monthLabel(row.month) }))} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#14b8a6" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} width={36} />
                  <Tooltip formatter={(value) => compactMoney(value)} />
                  <Area type="monotone" dataKey="profit" name={tx('Bénéfice', 'الربح')} stroke="#14b8a6" fill="url(#profitFill)" strokeWidth={2.4} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </article>
        )}
      </section>

      {canOpen('/advertising', ['advertising', 'view']) && (
        <section className="promo-banner">
          <div className="banner-icon"><Megaphone size={22} /></div>
          <div>
            <h2>{tx('Publicité & Marketing', 'الإعلانات والتسويق')}</h2>
            <p>{tx('Optimisez vos campagnes pour augmenter vos ventes.', 'حسّن حملاتك لزيادة المبيعات.')}</p>
          </div>
          <Link to="/advertising">{tx('Voir les détails', 'عرض التفاصيل')}</Link>
        </section>
      )}
    </div>
  );
}
