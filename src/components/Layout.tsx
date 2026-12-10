import { NavLink, Outlet } from 'react-router-dom';
import HelpPanel from './HelpPanel';
import type { AppData } from '../types';
import type { CloudStatus, CloudSync } from '../lib/useCloudSync';

const linkBase =
  'px-3 py-2 rounded-lg text-sm font-semibold uppercase tracking-wide transition-colors whitespace-nowrap';
const linkInactive = 'text-ash-500 hover:text-ash-800 hover:bg-ash-100';
const linkActive = 'bg-ember-600 text-ash-100 shadow-[0_0_12px_rgba(242,84,31,0.35)]';

interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}

// Le menu est découpé en sections : un titre regroupe visuellement ses liens
// dans un encadré (saisie des données d'un côté, analyse de l'autre).
const navSections: { title?: string; items: NavItem[] }[] = [
  { items: [{ to: '/', label: 'Accueil', end: true }] },
  {
    title: 'Saisie',
    items: [
      { to: '/programmes', label: 'Programmes' },
      { to: '/musculation', label: 'Séances' },
    ],
  },
  {
    title: 'Analyse',
    items: [
      { to: '/progression', label: 'Progression' },
      { to: '/records', label: 'Records' },
    ],
  },
  { items: [{ to: '/aide', label: 'Aide' }] },
];

function NavItemLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) => `${linkBase} ${isActive ? linkActive : linkInactive}`}
    >
      {item.label}
    </NavLink>
  );
}

const CLOUD_LABELS: Record<Exclude<CloudStatus, 'local'>, { text: string; title: string; className: string }> = {
  connecting: { text: 'Connexion…', title: 'Récupération des données en ligne', className: 'text-ash-500' },
  synced: {
    text: 'Synchronisé',
    title: 'Données enregistrées en ligne : tu les retrouves sur tes autres appareils',
    className: 'text-emerald-700',
  },
  saving: { text: 'Enregistrement…', title: 'Envoi des modifications en ligne', className: 'text-ash-500' },
  offline: {
    text: 'Hors ligne',
    title: 'Stockage en ligne injoignable : les données restent dans ce navigateur',
    className: 'text-amber-700',
  },
  error: {
    text: 'Non synchronisé',
    title: "Des modifications n'ont pas pu être enregistrées en ligne (elles restent dans ce navigateur)",
    className: 'text-red-700',
  },
};

function CloudBadge({ cloud }: { cloud: CloudSync }) {
  if (cloud.status === 'local') return null;
  const label = CLOUD_LABELS[cloud.status];
  return (
    <span role="status" title={label.title} className={`flex items-center gap-1 text-xs font-medium ${label.className}`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18Z" />
      </svg>
      {label.text}
      {cloud.status === 'error' && (
        <button type="button" onClick={cloud.retry} className="underline hover:no-underline">
          Réessayer
        </button>
      )}
    </span>
  );
}

export default function Layout({
  data,
  saveFailed = false,
  cloud,
}: {
  data: AppData;
  saveFailed?: boolean;
  cloud?: CloudSync;
}) {
  return (
    <div className="min-h-svh bg-ash-100 text-ash-800">
      <header className="sticky top-0 z-10 relative overflow-hidden bg-white">
        <svg
          className="absolute inset-0 w-full h-full opacity-10 pointer-events-none"
          preserveAspectRatio="none"
          viewBox="0 0 800 100"
        >
          <defs>
            <radialGradient id="glow1" cx="50%" cy="0%" r="80%">
              <stop offset="0%" stopColor="#f2541f" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#f2541f" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="800" height="100" fill="url(#glow1)" />
        </svg>
        <div className="max-w-7xl mx-auto px-4 py-3 relative space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-black uppercase flame-text flex items-center gap-2">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="shrink-0">
                <path
                  d="M12 2c1 3-2 4-2 7a3 3 0 0 0 6 0c1.5 1.5 2 3.5 2 5a6 6 0 1 1-12 0c0-4 3-5 3-8 0-1.5-1-2.5 3-4Z"
                  fill="url(#flameGrad)"
                />
                <defs>
                  <linearGradient id="flameGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ffb347" />
                    <stop offset="60%" stopColor="#f2541f" />
                    <stop offset="100%" stopColor="#8f240f" />
                  </linearGradient>
                </defs>
              </svg>
              Training Tracker
            </h1>
            <div className="flex items-center gap-3">
              {cloud && <CloudBadge cloud={cloud} />}
              <HelpPanel data={data} />
            </div>
          </div>
          <nav className="flex flex-wrap items-end gap-x-2 gap-y-3 pt-2">
            {navSections.map((section, i) =>
              section.title ? (
                <div
                  key={section.title}
                  role="group"
                  aria-label={section.title}
                  className="relative flex gap-1 rounded-xl border border-ash-200 bg-ash-50/70 p-1"
                >
                  <span className="absolute -top-2 left-2.5 px-1 bg-white rounded text-[10px] leading-none font-semibold text-ash-400">
                    {section.title}
                  </span>
                  {section.items.map((item) => (
                    <NavItemLink key={item.to} item={item} />
                  ))}
                </div>
              ) : (
                <div key={i} className="flex gap-1 p-1">
                  {section.items.map((item) => (
                    <NavItemLink key={item.to} item={item} />
                  ))}
                </div>
              ),
            )}
          </nav>
        </div>
        <div className="chrome-rule" />
      </header>
      {saveFailed && (
        <div role="alert" className="bg-red-50 border-b border-red-200 text-red-800 text-sm">
          <p className="max-w-7xl mx-auto px-4 py-2">
            ⚠️ Le navigateur refuse d'enregistrer les données (stockage plein ou bloqué). Tes dernières
            modifications seront perdues en fermant la page : exporte tes données depuis l'Accueil.
          </p>
        </div>
      )}
      <main className="max-w-7xl mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
