import { act, fireEvent, render, screen } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from './AppShell';
import { AppStatusBanner } from './AppStatusBanner';

function renderAppShell(initialEntry = '/') {
  return render(
    <LazyMotion features={domMax} strict>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<h1>Contenido Principal</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </LazyMotion>,
  );
}

describe('AppShell & AppStatusBanner', () => {
  const originalNavigatorOnLine = Object.getOwnPropertyDescriptor(window.navigator, 'onLine');

  afterEach(() => {
    if (originalNavigatorOnLine) {
      Object.defineProperty(window.navigator, 'onLine', originalNavigatorOnLine);
    }
    vi.restoreAllMocks();
  });

  it('incluye enlace accesible Saltar al contenido principal apuntando a #main-content', () => {
    renderAppShell();

    const skipLink = screen.getByRole('link', { name: 'Saltar al contenido principal' });
    const main = screen.getByRole('main');

    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(main).toHaveAttribute('id', 'main-content');
    expect(main).toHaveAttribute('tabindex', '-1');
  });

  it('muestra y oculta el aviso discreto sin conexión ante eventos offline/online', () => {
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      get: () => true,
    });

    renderAppShell();

    expect(
      screen.queryByText(/Sin conexión · Mi Biblioteca sigue disponible offline/i),
    ).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });

    expect(
      screen.getByText('Sin conexión · Mi Biblioteca sigue disponible offline'),
    ).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    expect(
      screen.queryByText(/Sin conexión · Mi Biblioteca sigue disponible offline/i),
    ).not.toBeInTheDocument();
  });

  it('muestra aviso de actualización PWA y ejecuta el callback al pulsar Actualizar', async () => {
    const onApplyUpdate = vi.fn().mockResolvedValue(undefined);

    render(<AppStatusBanner initialNeedRefresh onApplyUpdate={onApplyUpdate} />);

    expect(screen.getByText('Nueva versión de Dume disponible')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(onApplyUpdate).toHaveBeenCalledTimes(1);
  });
});
