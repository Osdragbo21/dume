import { AnimatePresence, m } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { cn } from '@/lib/cn';
import { MOTION_DURATION, easeOutCurve } from '@/lib/motion';
import { findDuplicateCollection } from '@/stores/useLibraryStore';
import {
  COLLECTION_DESCRIPTION_MAX_LENGTH,
  COLLECTION_NAME_MAX_LENGTH,
  type CollectionAccent,
  type CustomCollection,
} from '@/types/library';
import { COLLECTION_ACCENT_OPTIONS, COLLECTION_ACCENT_THEMES } from './collectionAccent';

export type CollectionModalState =
  | { mode: 'create' }
  | { mode: 'edit'; collection: CustomCollection }
  | { mode: 'delete'; collection: CustomCollection };

export interface CollectionFormModalProps {
  modalState: CollectionModalState | null;
  collections: Record<string, CustomCollection>;
  onClose: () => void;
  onCreate: (input: {
    name: string;
    description?: string;
    accent: CollectionAccent;
  }) => Promise<void>;
  onUpdate: (
    id: string,
    patch: { name: string; description?: string; accent: CollectionAccent },
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function CollectionFormDialog({
  modalState,
  collections,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: Omit<CollectionFormModalProps, 'modalState'> & { modalState: CollectionModalState }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const initialCollection = modalState.mode === 'create' ? null : modalState.collection;

  const [name, setName] = useState(initialCollection?.name ?? '');
  const [description, setDescription] = useState(initialCollection?.description ?? '');
  const [accent, setAccent] = useState<CollectionAccent>(initialCollection?.accent ?? 'accent');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useFocusTrap(dialogRef, true);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (modalState.mode === 'delete') {
      return;
    }

    const trimmed = name.trim();
    if (!trimmed) {
      setError('Escribe un nombre para la colección.');
      return;
    }
    if (trimmed.length > COLLECTION_NAME_MAX_LENGTH) {
      setError(`El nombre no puede superar ${COLLECTION_NAME_MAX_LENGTH} caracteres.`);
      return;
    }
    if (findDuplicateCollection(collections, trimmed, initialCollection?.id)) {
      setError('Ya existe otra colección con ese nombre.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const cleanDesc = description.trim() || undefined;
      if (modalState.mode === 'create') {
        await onCreate({ name: trimmed, description: cleanDesc, accent });
      } else {
        await onUpdate(modalState.collection.id, { name: trimmed, description: cleanDesc, accent });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'No se pudo guardar.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (modalState.mode !== 'delete') {
      return;
    }
    setIsSubmitting(true);
    try {
      await onDelete(modalState.collection.id);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const titleText =
    modalState.mode === 'create'
      ? 'Nueva colección'
      : modalState.mode === 'edit'
        ? 'Editar colección'
        : 'Eliminar colección';

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: MOTION_DURATION.fast, ease: easeOutCurve }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <m.div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="collection-modal-title"
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: MOTION_DURATION.fast, ease: easeOutCurve }}
        className="w-full max-w-md rounded-2xl border border-line-strong bg-surface p-5 shadow-elevated focus:outline-none sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3.5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Colecciones personales
            </p>
            <h2 id="collection-modal-title" className="text-lg font-bold text-ink">
              {titleText}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar diálogo de colección"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {modalState.mode === 'delete' ? (
          <div className="mt-4 space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-danger/35 bg-danger-soft p-3.5 text-sm text-ink">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
              <p>
                ¿Seguro que quieres eliminar la colección{' '}
                <strong>«{modalState.collection.name}»</strong>? Tus obras seguirán intactas en tu
                biblioteca.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                isLoading={isSubmitting}
                onClick={() => void handleConfirmDelete()}
              >
                Confirmar eliminación
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <label className="block space-y-1.5 text-xs font-medium text-ink-secondary">
              <span>
                Nombre ({name.trim().length}/{COLLECTION_NAME_MAX_LENGTH})
              </span>
              <input
                type="text"
                maxLength={COLLECTION_NAME_MAX_LENGTH}
                aria-label="Nombre de la colección"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (error) setError(null);
                }}
                placeholder="Ej. Favoritos de invierno"
                className="min-h-11 w-full rounded-xl border border-line bg-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </label>

            <label className="block space-y-1.5 text-xs font-medium text-ink-secondary">
              <span>Descripción opcional</span>
              <input
                type="text"
                maxLength={COLLECTION_DESCRIPTION_MAX_LENGTH}
                aria-label="Descripción de la colección"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Para maratonear el fin de semana..."
                className="min-h-10 w-full rounded-xl border border-line bg-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </label>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-ink-secondary">Color distintivo</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Color de la colección">
                {COLLECTION_ACCENT_OPTIONS.map((option) => {
                  const theme = COLLECTION_ACCENT_THEMES[option];
                  const selected = accent === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setAccent(option)}
                      className={cn(
                        'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                        selected
                          ? theme.chipSelectedClass
                          : 'border-line bg-elevated text-ink-secondary hover:text-ink',
                      )}
                    >
                      <span className={cn('size-2.5 rounded-full', theme.dotClass)} />
                      <span>{theme.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error ? (
              <p role="alert" className="text-xs font-medium text-danger">
                {error}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
                {modalState.mode === 'create' ? 'Crear colección' : 'Guardar cambios'}
              </Button>
            </div>
          </form>
        )}
      </m.div>
    </m.div>
  );
}

export function CollectionFormModal(props: CollectionFormModalProps) {
  return (
    <AnimatePresence>
      {props.modalState ? (
        <CollectionFormDialog
          key={
            props.modalState.mode === 'create'
              ? 'create'
              : `${props.modalState.mode}-${props.modalState.collection.id}`
          }
          {...props}
          modalState={props.modalState}
        />
      ) : null}
    </AnimatePresence>
  );
}
