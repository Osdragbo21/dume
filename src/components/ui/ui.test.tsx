import { fireEvent, render, screen } from '@testing-library/react';
import { Sparkles } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { Badge, CategoryBadge } from './Badge';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Tabs, type TabItem } from './Tabs';

describe('Base UI components', () => {
  it('renders Button and handles click and loading state', () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Guardar</Button>);

    const btn = screen.getByRole('button', { name: 'Guardar' });
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button isLoading onClick={onClick}>
        Guardar
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  it('renders Badge and CategoryBadge labels', () => {
    render(
      <div>
        <Badge variant="accent">Nuevo</Badge>
        <CategoryBadge category="ANIME" />
        <CategoryBadge category="DONGHUA" />
        <CategoryBadge category="MANGA" />
      </div>,
    );

    expect(screen.getByText('Nuevo')).toBeInTheDocument();
    expect(screen.getByText('Anime')).toBeInTheDocument();
    expect(screen.getByText('Donghua')).toBeInTheDocument();
    expect(screen.getByText('Manga')).toBeInTheDocument();
  });

  it('renders Tabs with aria-selected and invokes onChange', () => {
    const items: readonly TabItem<'A' | 'B'>[] = [
      { value: 'A', label: 'Anime' },
      { value: 'B', label: 'Donghua' },
    ];
    const onChange = vi.fn();

    render(
      <Tabs items={items} value="A" onChange={onChange} layoutId="test-tabs" ariaLabel="Categorías" />,
    );

    const animeTab = screen.getByRole('tab', { name: 'Anime' });
    const donghuaTab = screen.getByRole('tab', { name: 'Donghua' });

    expect(animeTab).toHaveAttribute('aria-selected', 'true');
    expect(donghuaTab).toHaveAttribute('aria-selected', 'false');

    fireEvent.click(donghuaTab);
    expect(onChange).toHaveBeenCalledWith('B');
  });

  it('renders EmptyState and triggers action callback', () => {
    const onAction = vi.fn();
    render(
      <EmptyState
        icon={<Sparkles />}
        title="Sin resultados"
        description="Prueba otra categoría."
        actionLabel="Explorar"
        onAction={onAction}
      />,
    );

    expect(screen.getByText('Sin resultados')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Explorar' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
