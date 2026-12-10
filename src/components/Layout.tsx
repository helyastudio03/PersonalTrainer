import type { ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import HelpPanel from './HelpPanel';
import Assistant from './Assistant';
import type { SessionDraftStore } from '../lib/useSessionDraft';
import type { AppData } from '../types';
import type { CloudStatus, CloudSync } from '../lib/useCloudSync';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

const icon = (d: string) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

// Barre d'onglets en bas de l'écran (usage au téléphone, à portée de pouce),
// découpée en sections : saisie des données d'un côté, analyse de l'autre.
const navSections: { title?: string; items: NavItem[] }[] = [
  { items: [{ to: '/', label: 'Accueil', end: true, icon: icon('M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5') }] },
  {
    title: 'Saisie',
    items: [
      { to: '/programmes', label: 'Programmes', icon: icon('M9 4h6v3H9zM7 5.5H5V21h14V5.5h-2M8.5 12h7M8.5 16h5') },
      { to: '/musculation', label: 'Séances', icon: icon('M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10') },
    ],
  },
  {
    title: 'Analyse',
    items: [
      { to: '/progression', label: 'Progression', icon: icon('M4 19h16M5 15l4-4 3 3 6-7M14 7h4v4') },
      { to: '/records', label: 'Records', icon: icon('M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6') },
    ],
  },
];

function TabLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        `flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
          isActive ? 'text-ember-600 bg-ember-50' : 'text-ash-500 active:bg-ash-100'
        }`
      }
    >
      {item.icon}
      <span className="truncate max-w-full">{item.label}</span>
    </NavLink>
  );
}

function BottomNav() {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-ash-200"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="max-w-xl mx-auto flex items-stretch gap-1 px-1.5 pt-2.5 pb-1.5">
        {navSections.map((section, i) =>
          section.title ? (
            <div
              key={section.title}
              role="group"
              aria-label={section.title}
              className="relative flex-[2] flex gap-0.5 rounded-2xl border border-ash-200 p-0.5"
            >
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-1 bg-white text-[9px] leading-none font-semibold uppercase tracking-wide text-ash-400">
                {section.title}
              </span>
              {section.items.map((item) => (
                <TabLink key={item.to} item={item} />
              ))}
            </div>
          ) : (
            <div key={i} className="flex-1 flex p-0.5">
              {section.items.map((item) => (
                <TabLink key={item.to} item={item} />
              ))}
            </div>
          ),
        )}
      </div>
    </nav>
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
  // Pour gagner de la place, seul un problème est écrit en toutes lettres ;
  // sinon le nuage coloré suffit (le texte reste lu par les lecteurs d'écran).
  const showText = cloud.status === 'offline';
  return (
    <span
      role="status"
      title={label.title}
      className={`shrink-0 flex items-center gap-1 text-xs font-medium whitespace-nowrap ${label.className}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18Z" />
        {cloud.status === 'synced' && <path d="m9.5 13.5 2 2 3.5-4" />}
      </svg>
      <span className={showText ? '' : 'sr-only'}>{label.text}</span>
      {cloud.status === 'error' && (
        <button type="button" onClick={cloud.retry} className="underline min-h-9 px-1">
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
  draftStore,
}: {
  data: AppData;
  saveFailed?: boolean;
  cloud?: CloudSync;
  draftStore?: SessionDraftStore;
}) {
  return (
    <div className="min-h-svh bg-ash-100 text-ash-800">
      <header className="bg-white border-b border-ash-200">
        <div className="max-w-xl mx-auto px-4 h-12 flex items-center justify-between gap-2">
          <h1 className="min-w-0 text-base font-black uppercase flame-text flex items-center gap-1.5 whitespace-nowrap">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="shrink-0" aria-hidden>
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
            <span className="truncate">Training Tracker</span>
          </h1>
          <div className="shrink-0 flex items-center gap-1">
            {cloud && <CloudBadge cloud={cloud} />}
            {draftStore && <Assistant data={data} draftStore={draftStore} />}
            <NavLink
              to="/aide"
              className={({ isActive }) =>
                `h-9 px-2 rounded-full flex items-center text-xs font-semibold ${isActive ? 'text-ember-600' : 'text-ash-500'}`
              }
            >
              Aide
            </NavLink>
            <HelpPanel data={data} />
          </div>
        </div>
      </header>
      {saveFailed && (
        <div role="alert" className="bg-red-50 border-b border-red-200 text-red-800 text-sm">
          <p className="max-w-xl mx-auto px-4 py-2">
            ⚠️ Le navigateur refuse d'enregistrer les données (stockage plein ou bloqué). Tes dernières
            modifications seront perdues en fermant la page : exporte tes données depuis l'Accueil.
          </p>
        </div>
      )}
      <main className="max-w-xl mx-auto px-3 pt-4 pb-28">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
