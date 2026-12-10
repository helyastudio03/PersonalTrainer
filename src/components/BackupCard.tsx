import { useRef, useState } from 'react';
import { parseAppData } from '../lib/storage';
import type { UseAppData } from '../lib/useAppData';
import type { AppData } from '../types';
import { Button, Card } from './ui';

/** Export / import des données (copie de sauvegarde hors de l'application). */
export function BackupCard({ appData }: { appData: UseAppData }) {
  const { data, replaceData } = appData;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<AppData | null>(null);
  const [importError, setImportError] = useState('');
  const [exportJson, setExportJson] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  // Le téléchargement direct (lien <a download>) est bloqué dans certains
  // contextes restreints (ex: iframe sandboxée d'un artefact publié), sans
  // erreur visible : on affiche donc le JSON dans une popup copiable plutôt
  // que de dépendre du téléchargement.
  function handleExport() {
    setExportJson(JSON.stringify(data, null, 2));
    setCopyStatus('idle');
  }

  async function copyExportJson() {
    if (!exportJson) return;
    try {
      await navigator.clipboard.writeText(exportJson);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    try {
      const raw = JSON.parse(await file.text());
      const parsed = parseAppData(raw);
      // Un export contient toujours les deux listes : on refuse un fichier qui n'en a pas.
      if (!parsed || !Array.isArray(raw.programs) || !Array.isArray(raw.strengthSessions)) {
        throw new Error('Format invalide');
      }
      setPendingImport(parsed);
    } catch {
      setImportError("Fichier invalide : impossible d'importer ces données.");
    }
  }

  function confirmImport() {
    if (pendingImport) replaceData(pendingImport);
    setPendingImport(null);
  }

  return (
    <>
      <Card>
        <h2 className="font-semibold mb-2">Sauvegarde</h2>
        <p className="text-xs text-ash-600 mb-2">
          Exporte tes données (programmes, séances) dans un fichier pour les sauvegarder ailleurs,
          ou importe un fichier exporté précédemment.
        </p>
        <div className="flex flex-wrap gap-2 items-center">
          <Button variant="secondary" onClick={handleExport}>
            ⬇️ Exporter
          </Button>
          <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
            ⬆️ Importer
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
        {importError && <p className="text-xs text-red-600 mt-2">{importError}</p>}
        {pendingImport && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-ash-600">
              Remplacer toutes les données actuelles par ce fichier ({pendingImport.programs.length}{' '}
              programme{pendingImport.programs.length > 1 ? 's' : ''},{' '}
              {pendingImport.strengthSessions.length} séance
              {pendingImport.strengthSessions.length > 1 ? 's' : ''}) ?
            </span>
            <Button variant="danger" onClick={confirmImport}>
              Confirmer
            </Button>
            <Button variant="secondary" onClick={() => setPendingImport(null)}>
              Annuler
            </Button>
          </div>
        )}
      </Card>

      {exportJson !== null && (
        <div
          className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4"
          onClick={() => setExportJson(null)}
        >
          <div
            className="bg-white rounded-lg p-4 max-w-lg w-full shadow-lg space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-sm">Exporter les données</h3>
              <button
                type="button"
                onClick={() => setExportJson(null)}
                className="text-ash-500 hover:text-ash-700 text-sm"
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-ash-600">
              Copie ce texte (bouton ou sélection manuelle), colle-le dans un nouveau fichier texte, et
              enregistre-le avec l'extension .json pour le conserver.
            </p>
            <textarea
              readOnly
              value={exportJson}
              onFocus={(e) => e.target.select()}
              className="w-full h-48 text-xs font-mono border border-ash-300 rounded p-2 bg-ash-50 resize-none"
            />
            <div className="flex flex-wrap gap-2">
              <Button onClick={copyExportJson}>
                {copyStatus === 'copied'
                  ? '✓ Copié'
                  : copyStatus === 'error'
                    ? 'Échec — sélectionne le texte et copie-le manuellement'
                    : '📋 Copier'}
              </Button>
              <Button variant="secondary" onClick={() => setExportJson(null)}>
                Fermer
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
