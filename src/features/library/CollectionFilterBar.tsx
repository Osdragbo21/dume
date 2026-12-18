import { FolderPlus, Layers, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import type { CustomCollection, LibraryEntry } from '@/types/library';
import { getCollectionAccentTheme } from './collectionAccent';
import { countActiveCollectionItems } from './libraryFilters';

export interface CollectionFilterBarProps {
  collections: readonly CustomCollection[];
  entriesById: Record<string, LibraryEntry>;
  selectedCollectionId: string | null;
  onSelectCollection: (collectionId: string | null) => void;
  onCreateCollection: () => void;
  onEditCollection: (collection: CustomCollection) => void;
  onDeleteCollection: (collection: CustomCollection) => void;
}

export function CollectionFilterBar({
  collections,
  entriesById,
  selectedCollectionId,
  onSelectCollection,
  onCreateCollection,
  onEditCollection,
  onDeleteCollection,
}: CollectionFilterBarProps) {
  const selectedCollection =
    selectedCollectionId !== null
      ? (collections.find((collection) => collection.id === selectedCollectionId) ?? null)
      : null;

  return (
    <section
      aria-label="Colecciones personalizadas"
      className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface/75 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0">
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-ink-muted">
          <Layers className="size-3.5 text-accent" aria-hidden="true" />
          <span>Colecciones</span>
        </span>

        <button
          type="button"
          aria-pressed={selectedCollection === null}
          onClick={() => onSelectCollection(null)}
          className={cn(
            'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            selectedCollection === null
              ? 'border-accent/50 bg-accent-soft text-accent'
              : 'border-line bg-elevated/60 text-ink-secondary hover:border-line-strong hover:text-ink',
          )}
        >
          Todas
        </button>

        {collections.map((collection) => {
          const isSelected = selectedCollection?.id === collection.id;
          const theme = getCollectionAccentTheme(collection.accent);
          const count = countActiveCollectionItems(collection, entriesById);

          return (
            <button
              key={collection.id}
              type="button"
              aria-pressed={isSelected}
              title={collection.description || collection.name}
              onClick={() => onSelectCollection(isSelected ? null : collection.id)}
              className={cn(
                'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                isSelected
                  ? theme.chipSelectedClass
                  : 'border-line bg-elevated/60 text-ink-secondary hover:border-line-strong hover:text-ink',
              )}
            >
              <span
                className={cn('size-2 shrink-0 rounded-full', theme.dotClass)}
                aria-hidden="true"
              />
              <span className="max-w-[11rem] truncate">{collection.name}</span>
              <span className="rounded-full bg-surface/80 px-1.5 py-0.2 text-[11px] tabular-nums text-ink-muted">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {selectedCollection ? (
          <>
            <button
              type="button"
              aria-label={`Editar colección ${selectedCollection.name}`}
              onClick={() => onEditCollection(selectedCollection)}
              className="inline-flex size-9 items-center justify-center rounded-xl border border-line bg-elevated text-ink-secondary hover:border-line-strong hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={`Eliminar colección ${selectedCollection.name}`}
              onClick={() => onDeleteCollection(selectedCollection)}
              className="inline-flex size-9 items-center justify-center rounded-xl border border-line bg-elevated text-danger hover:border-danger/40 hover:bg-danger-soft cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </button>
          </>
        ) : null}

        <Button
          size="sm"
          variant="secondary"
          leftIcon={<FolderPlus className="size-3.5" aria-hidden="true" />}
          onClick={onCreateCollection}
        >
          Nueva
        </Button>
      </div>
    </section>
  );
}
