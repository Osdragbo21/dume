import { Check, FolderPlus, Layers } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { findDuplicateCollection, useLibraryStore } from '@/stores/useLibraryStore';
import { COLLECTION_NAME_MAX_LENGTH } from '@/types/library';
import { getCollectionAccentTheme } from './collectionAccent';

export interface CollectionPickerProps {
  mediaKey: string;
}

export function CollectionPicker({ mediaKey }: CollectionPickerProps) {
  const collectionsMap = useLibraryStore((state) => state.collections);
  const toggleMediaInCollection = useLibraryStore((state) => state.toggleMediaInCollection);
  const createCollection = useLibraryStore((state) => state.createCollection);

  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const collections = useMemo(
    () =>
      Object.values(collectionsMap)
        .filter((col) => col.deletedAt === null)
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [collectionsMap],
  );

  const handleQuickCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      setError('Escribe un nombre para la colección.');
      return;
    }
    if (trimmed.length > COLLECTION_NAME_MAX_LENGTH) {
      setError(`Máximo ${COLLECTION_NAME_MAX_LENGTH} caracteres.`);
      return;
    }
    if (findDuplicateCollection(collectionsMap, trimmed)) {
      setError('Ya existe una colección con ese nombre.');
      return;
    }

    setError(null);
    setIsCreating(true);
    try {
      await createCollection({ name: trimmed, mediaKeys: [mediaKey] });
      setNewName('');
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'No se pudo crear.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-line bg-elevated/45 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
          <Layers className="size-3.5 text-accent" aria-hidden="true" />
          <span>Colecciones</span>
        </span>
        <span className="text-[11px] text-ink-muted">
          {collections.filter((col) => col.mediaKeys.includes(mediaKey)).length} asignada(s)
        </span>
      </div>

      {collections.length > 0 ? (
        <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-0.5">
          {collections.map((collection) => {
            const checked = collection.mediaKeys.includes(mediaKey);
            const theme = getCollectionAccentTheme(collection.accent);
            return (
              <label
                key={collection.id}
                className={cn(
                  'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors',
                  'focus-within:ring-2 focus-within:ring-accent',
                  checked
                    ? theme.chipSelectedClass
                    : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink',
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => void toggleMediaInCollection(collection.id, mediaKey)}
                  className="sr-only"
                />
                <span className={cn('size-2 rounded-full', theme.dotClass)} aria-hidden="true" />
                <span className="max-w-[9.5rem] truncate">{collection.name}</span>
                {checked ? <Check className="size-3 shrink-0" aria-hidden="true" /> : null}
              </label>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-ink-muted">
          Aún no tienes colecciones. Crea una abajo para asignarla al vuelo.
        </p>
      )}

      <div className="flex items-center gap-1.5">
        <input
          type="text"
          maxLength={COLLECTION_NAME_MAX_LENGTH}
          aria-label="Nueva colección rápida"
          value={newName}
          onChange={(event) => {
            setNewName(event.target.value);
            if (error) setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void handleQuickCreate();
            }
          }}
          placeholder="+ Nueva colección…"
          className="min-h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          isLoading={isCreating}
          aria-label="Crear colección rápida"
          leftIcon={<FolderPlus className="size-3.5" aria-hidden="true" />}
          onClick={() => void handleQuickCreate()}
        >
          Añadir
        </Button>
      </div>

      {error ? (
        <p role="alert" className="text-[11px] font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
