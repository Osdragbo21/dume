import { Info } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

const POPOVER_ID = 'external-source-modes-info';

export function ExternalSourceInfoPopover() {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        aria-label="Información sobre los modos"
        aria-expanded={isOpen}
        aria-controls={POPOVER_ID}
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'inline-flex size-8 items-center justify-center rounded-full border border-line bg-elevated text-ink-secondary cursor-pointer transition-colors',
          'hover:border-accent/50 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          isOpen && 'border-accent bg-accent-soft text-accent',
        )}
      >
        <Info className="size-4" aria-hidden="true" />
      </button>

      {isOpen ? (
        <div
          id={POPOVER_ID}
          role="region"
          aria-label="Comparativa de modos de reproducción"
          className="absolute left-0 top-full z-30 mt-2 w-72 max-w-[calc(100vw-3rem)] space-y-2.5 rounded-2xl border border-line bg-surface p-4 text-xs text-ink-secondary shadow-elevated sm:w-80"
        >
          <div>
            <p className="font-semibold text-ink">Modo Completo (Múltiples canales)</p>
            <p className="mt-0.5 leading-relaxed">
              Ofrece múltiples canales (incluyendo doblaje Latino y Donghua) y respuesta inmediata,
              pero solo funciona mientras el equipo anfitrión esté encendido.
            </p>
          </div>
          <div className="border-t border-line pt-2.5">
            <p className="font-semibold text-ink">Modo Nube (Disponible 24/7)</p>
            <p className="mt-0.5 leading-relaxed">
              Funciona a cualquier hora sin depender de otro equipo, pero tiene un tiempo de espera
              inicial tras inactividad y menos canales disponibles.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
