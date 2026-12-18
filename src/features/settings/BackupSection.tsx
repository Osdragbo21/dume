import { AlertTriangle, CheckCircle2, Download, Shield, Upload } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { parseBackupJson } from '@/repositories/backupSchema';
import type { ImportStrategy } from '@/repositories/types';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';

type FeedbackState =
  { kind: 'success'; message: string } | { kind: 'error'; message: string; issues: string[] };

function formatLocalDateStamp(date = new Date()): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Response(file).text();
}

export function BackupSection() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [strategy, setStrategy] = useState<ImportStrategy>('merge');
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const activeCount = useLibraryStore((state) => Object.keys(state.entries).length);
  const exportLibraryBackup = useLibraryStore((state) => state.exportLibraryBackup);
  const importLibraryBackup = useLibraryStore((state) => state.importLibraryBackup);

  const theme = usePreferencesStore((state) => state.theme);
  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);
  const hideEpisodeSpoilers = usePreferencesStore((state) => state.hideEpisodeSpoilers);
  const defaultLibraryView = usePreferencesStore((state) => state.defaultLibraryView);
  const autoTranslateSynopsis = usePreferencesStore((state) => state.autoTranslateSynopsis);
  const applyPreferences = usePreferencesStore((state) => state.applyPreferences);

  const handleExport = async () => {
    setIsExporting(true);
    setFeedback(null);

    try {
      const payload = await exportLibraryBackup({
        theme,
        titleLanguage,
        hideEpisodeSpoilers,
        defaultLibraryView,
        autoTranslateSynopsis,
      });

      const filename = `dume-backup-${formatLocalDateStamp()}.json`;
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);

      try {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        URL.revokeObjectURL(url);
      }

      const collectionsCount = payload.collections?.length ?? 0;
      setFeedback({
        kind: 'success',
        message: `Respaldo exportado (${filename}) con ${payload.entries.length} título(s), ${collectionsCount} colección(es) y tus preferencias.`,
      });
    } catch (error) {
      setFeedback({
        kind: 'error',
        message:
          error instanceof Error && error.message
            ? error.message
            : 'No se pudo generar el archivo de respaldo.',
        issues: [],
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleTriggerImport = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    setIsImporting(true);
    setFeedback(null);

    try {
      const rawText = await readFileAsText(file);
      const validation = parseBackupJson(rawText);

      if (!validation.ok) {
        setFeedback({
          kind: 'error',
          message: validation.error,
          issues: validation.issues.slice(0, 3),
        });
        return;
      }

      const result = await importLibraryBackup(validation.data, { strategy });
      applyPreferences(result.preferences);

      const collectionSummary =
        (result.collectionsImported ?? 0) > 0 || (result.collectionsUpdated ?? 0) > 0
          ? ` Colecciones: ${result.collectionsImported ?? 0} nueva(s), ${result.collectionsUpdated ?? 0} actualizada(s).`
          : '';
      setFeedback({
        kind: 'success',
        message: `Respaldo importado: ${result.imported} nuevo(s), ${result.updated} actualizado(s), ${result.skipped} omitido(s). Total activo: ${result.totalActive} título(s).${collectionSummary}`,
      });
    } catch (error) {
      setFeedback({
        kind: 'error',
        message:
          error instanceof Error && error.message
            ? error.message
            : 'Ocurrió un error al importar el archivo de respaldo.',
        issues: [],
      });
    } finally {
      input.value = '';
      setIsImporting(false);
    }
  };

  return (
    <section className="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-elevated text-accent">
            <Shield className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-ink">Respaldo y portabilidad JSON</h2>
            <p className="text-xs leading-relaxed text-ink-secondary">
              Exporta o restaura tu biblioteca local de IndexedDB y preferencias con validación Zod
              (<code>schemaVersion: 1</code>).
            </p>
          </div>
        </div>
        <Badge variant="accent">{activeCount} en biblioteca</Badge>
      </div>

      <div className="space-y-3 rounded-xl border border-line bg-elevated/60 p-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-ink">Estrategia al importar</p>
          <p className="text-xs text-ink-secondary">
            Elige cómo combinar los títulos del respaldo con los guardados en este dispositivo.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={strategy === 'merge' ? 'primary' : 'secondary'}
            aria-pressed={strategy === 'merge'}
            onClick={() => setStrategy('merge')}
          >
            Fusionar (más reciente)
          </Button>
          <Button
            size="sm"
            variant={strategy === 'replace' ? 'primary' : 'secondary'}
            aria-pressed={strategy === 'replace'}
            onClick={() => setStrategy('replace')}
          >
            Reemplazar todo
          </Button>
        </div>

        {strategy === 'replace' ? (
          <div
            role="note"
            className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-xs text-ink"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            <p>
              <strong>Advertencia:</strong> al usar <em>Reemplazar todo</em>, se eliminará tu
              biblioteca local actual antes de restaurar únicamente las entradas del respaldo.
            </p>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          leftIcon={<Download className="size-4" aria-hidden="true" />}
          isLoading={isExporting}
          onClick={handleExport}
        >
          Exportar respaldo JSON
        </Button>

        <Button
          variant="secondary"
          leftIcon={<Upload className="size-4" aria-hidden="true" />}
          isLoading={isImporting}
          onClick={handleTriggerImport}
        >
          Importar respaldo JSON
        </Button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          aria-label="Seleccionar archivo de respaldo JSON"
          className="sr-only"
          onChange={handleFileChange}
        />
      </div>

      {feedback ? (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm',
            feedback.kind === 'success'
              ? 'border-success/40 bg-success-soft text-ink'
              : 'border-danger/40 bg-danger-soft text-ink',
          )}
        >
          {feedback.kind === 'success' ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
          )}
          <div className="space-y-1">
            <p className="font-medium">{feedback.message}</p>
            {feedback.kind === 'error' && feedback.issues.length > 0 ? (
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-ink-secondary">
                {feedback.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
