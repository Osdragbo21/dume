# AGENTS.md — Convenciones, Reglas de Código y Principios de Diseño

> Este documento define las reglas obligatorias para cualquier agente o desarrollador que contribuya a este repositorio. Antes de implementar cualquier funcionalidad, consulta [PLAN.md](./PLAN.md) para respetar la arquitectura, modelos de datos y el hito activo.

---

## 1. Principios de Ingeniería y Arquitectura

1. **Planificación antes que código:** Trabaja un hito pequeño a la vez según `PLAN.md`. No mezcles refactors grandes con nuevas funcionalidades.
2. **Separación estricta de capas:**
   - `features/` y `components/` **nunca** hacen `fetch` directo ni acceden a `localStorage`/`IndexedDB`.
   - Todo acceso a APIs externas pasa por `src/services/mediaService.ts` y se consume mediante hooks de **TanStack Query**.
   - Toda persistencia del usuario pasa por la interfaz asíncrona `LibraryRepository` (`src/repositories/`) y el store `useLibraryStore`.
3. **Normalización en la frontera:** Las respuestas crudas de AniList (GraphQL), Jikan v4 (REST) y los feeds generales de noticias (`src/services/api/news/`) deben transformarse inmediatamente en sus respectivos `mapper.ts` hacia los tipos de dominio en `src/types/`. Ningún componente de UI puede depender de nombres de campo crudos de las APIs externas.
4. **Local-first preparado para Fase 2:** Toda operación de escritura sobre la biblioteca debe actualizar `updatedAt` (ISO-8601 UTC), respetar borrado lógico (`deletedAt`) cuando corresponda y mantener compatibilidad con `schemaVersion` en los respaldos JSON.
5. **Stack ligero:** No instales librerías nuevas si el problema se resuelve limpiamente con el stack actual. Justifica cualquier nueva dependencia antes de añadirla.

---

## 2. Reglas Obligatorias para APIs y Rate Limits

El cumplimiento de estas reglas es crítico para que la app gratuita no reciba errores `HTTP 429`:

- **Nunca llames a Jikan en listados, grids ni búsquedas.** Jikan es estrictamente para enriquecimiento bajo demanda en `/detalle` (episodios, sinopsis de episodio, noticias por título y respaldo de streaming), protegido con timeout defensivo (~9 s) combinado con `AbortSignal`.
- **Noticias generales (`/noticias`):** Usa el proveedor CORS-safe en `src/services/api/news/` (Ramen Para Dos + Anime News Network) validado con Zod, con sanitización HTML sin `dangerouslySetInnerHTML`, degradación parcial entre fuentes y caché de 1 h en TanStack Query + IndexedDB.
- **Respeta siempre el Rate Limiter (`src/services/api/rateLimiter.ts`):**
  - Toda petición a Jikan debe pasar por su cola (mínimo 450 ms entre envíos, concurrencia <= 2) y limpiar siempre sus timers de timeout.
  - Toda petición a AniList debe inspeccionar headers `X-RateLimit-Remaining` / `Retry-After` y respetar pausas de backoff.
- **Batching en AniList:** Para refrescar múltiples títulos de la biblioteca, usa una sola query GraphQL con `id_in` en lugar de N peticiones individuales.
- **Cancelación y Debounce:** Toda búsqueda reactiva debe tener `debounce >= 350–400 ms` y pasar `signal` (`AbortSignal`) desde TanStack Query a `fetch`.
- **Caché explícito:** Cada `useQuery` debe definir un `staleTime` acorde a la volatilidad del dato (ver tabla en `PLAN.md` §2.3). Nunca dejes queries con `staleTime: 0` salvo casos estrictamente en tiempo real.
- **Degradación elegante:** Asume siempre que `malId` puede ser `null` (muy común en donghua) y que Jikan o AniList pueden fallar temporalmente. La UI nunca debe romperse por una fuente secundaria caída.

---

## 3. Convenciones de Código y Estilo

### 3.1. TypeScript
- Modo `strict: true` obligatorio (`noUncheckedIndexedAccess` recomendado).
- **Prohibido `any`:** Usa `unknown` en fronteras externas y valida con **Zod** o *type guards* explícitos.
- Prefiere `interface` para modelos de dominio y props de componentes; `type` para uniones discriminadas y utilidades.
- Usa `import type` para importaciones solo de tipos.
- Evita *magic strings*: usa los tipos unión definidos en `src/types/` (`MediaCategory`, `TrackStatus`, etc.).

### 3.2. React y Estructura de Archivos
- Componentes funcionales pequeños, enfocados y fáciles de leer (si un componente supera ~200 líneas, divídelo en subcomponentes o extrae la lógica a un custom hook).
- **Nombrado consistente:**
  - Componentes React: `PascalCase.tsx` (ej. `MediaCard.tsx`).
  - Hooks: `useCamelCase.ts` (ej. `useWeeklySchedule.ts`).
  - Utilidades, servicios y repositorios: `camelCase.ts` (ej. `rateLimiter.ts`).
  - Tests junto al archivo o en `__tests__/`: `*.test.ts` / `*.test.tsx`.
- **Exportaciones:** Prefiere *named exports* (`export function MediaCard`) para mejorar el autocompletado y el refactoring. Reserva `export default` únicamente para páginas cargadas con `React.lazy`.
- **Sin lógica de negocio en JSX:** Extrae formateos, cálculos de progreso y handlers complejos fuera del `return`.
- **Limpieza de HTML externo:** Las sinopsis de AniList pueden contener etiquetas HTML simples (`<br>`, `<i>`). Sanitízalas o renderízalas de forma segura sin usar `dangerouslySetInnerHTML` sin sanitizador verificado.

### 3.3. Estilos (Tailwind CSS v4)
- Usa siempre el helper `cn()` (`clsx` + `tailwind-merge`) para combinar clases condicionales.
- Define colores semánticos, superficies y tipografía mediante tokens CSS en `src/styles/index.css` (evita hexadecimales sueltos repetidos en componentes).
- Diseño **mobile-first**: escribe primero clases base para móvil y escala con `sm:`, `md:`, `lg:`, `xl:`.

---

## 4. Principios de Diseño Visual, UX y Animaciones

La aplicación debe sentirse como un producto editorial moderno y pulido, no como una tabla genérica de CRUD.

### 4.1. Dirección Estética (Fantasía Cristalina — Catálogo/Streaming Inmersivo)
- **Atmósfera Fantasía Cristalina (Dark-First con modo claro luminoso):** Evita la estética de dashboard SaaS genérico (tarjetas de KPIs vacíos) o clones negro/naranja. El modo oscuro usa profundidades de bosque nocturno y abismo marino (`#071117` / `#0D1B23`), acento primario en azul cielo cristalino (`#38BDF8`), acento secundario y de progreso en verde jade/esmeralda (`#2DD4A7`) y un micro-acento dorado champán (`#EAB656`) reservado a puntuaciones y favoritos; el modo claro replica la misma atmósfera en cielos luminosos y porcelana (`#F1F8FA`, acentos `#0374B5` y `#0D856A`).
- **Jerarquía visual tipo streaming:** Hero spotlight a ancho completo detrás de la barra superior translúcida, pósters `aspect-[2/3]` limpios sin bordes pesados y carruseles horizontales donde las portadas son protagonistas.
- **Acento dinámico sutil:** En la ficha de detalle se puede usar `coverImage.accentColor` de AniList para un brillo ambiental suave o acento de barra, garantizando siempre contraste suficiente sobre texto.
- **Identidad clara por categoría:** Distingue visualmente **Anime** (azul cielo cristalino), **Donghua** (verde jade/esmeralda) y **Manga** (dorado cálido) mediante badges sobrios y coherentes, sin sobrecargar las tarjetas.
- **Idioma de la interfaz:** UI en español natural y conciso. Los títulos de las obras respetan la preferencia del usuario (`romaji`, `english`, `native`) con fallback automático si falta el idioma elegido.

### 4.2. Experiencia de Usuario (UX) y Patrones de Catálogo
- **Patrones estructurales obligatorios:**
  - `HeroSpotlight`: banner principal a ancho completo en Inicio con degradados legibles, sinopsis acotada, CTA directo e indicadores de slide.
  - `MediaCarousel`: carruseles horizontales con scroll suave y enlace `Ver todo >`.
  - `PosterCard`: tarjetas de póster `2:3` limpias para tendencias y catálogo; `ContinueCard` (`16:9` con barra de progreso en verde jade) para retomar progreso.
  - `SplitMediaCard`: tarjeta dividida (póster izquierdo + cuenta regresiva, puntuación, géneros y sinopsis a la derecha) para temporada y estrenos.
  - `MediaListRow`: vista de lista/ranking compacta para comparativas y biblioteca en modo lista.
  - `EpisodeCard`: tarjeta `16:9` interactiva que muestra metadatos básicos en reposo y revela fecha/sinopsis al interactuar, respetando el escudo anti-spoilers.
- **Fricción mínima al registrar progreso:** El botón `+1` episodio/capítulo debe estar accesible en 1 toque desde el Inicio (`ContinueCard`) y la Biblioteca, con actualización optimista inmediata y opción de deshacer (*toast*) si se completa accidentalmente.
- **Protección contra spoilers:** En la lista de episodios, los resúmenes de episodios con `number > entry.progress` deben aparecer difuminados o colapsados por defecto cuando `hideEpisodeSpoilers` esté activo, con botón explícito para revelar.
- **Cuatro estados obligatorios en toda vista con datos:**
  1. **Cargando:** *Skeleton loaders* con la misma geometría que el contenido final (evitar spinners centrados bloqueando toda la pantalla y evitar saltos de layout / CLS).
  2. **Vacío (*Empty state*):** Ilustración/icono limpio, explicación clara y acción directa (ej. "Explorar tendencias").
  3. **Error:** Mensaje comprensible + botón de "Reintentar" (indicando si fue pausa temporal por límite de API).
  4. **Contenido:** Datos completos con carga diferida (`loading="lazy"`) de imágenes.

### 4.3. Animaciones Fluidas (Framer Motion)
- **Con propósito, nunca decorativas en exceso:** Usa animaciones para comunicar cambios de estado (añadir a biblioteca, incremento `+1`, cambio de pestañas con `layoutId`, apertura de modales/drawers y entrada escalonada sutil de grids).
- **Rápidas y orgánicas:** Duración de **150 ms a 280 ms** con curvas suaves (`easeOut` o springs amortiguados sin rebote exagerado). Centraliza los presets en `src/lib/motion.ts`.
- **Rendimiento (60 fps):** Anima únicamente propiedades compuestas por GPU (`transform`, `opacity`). Evita animar `width`, `height`, `top`, `left` o `box-shadow` pesados en listas grandes.
- **Accesibilidad de movimiento:** Envuelve la app en `<MotionConfig reducedMotion="user">` y `<LazyMotion features={domAnimation}>`.
- **Sin listas gigantes animadas cuadro a cuadro:** En grids largos, limita el *stagger* a los primeros ítems visibles para que la interfaz se sienta instantánea.

### 4.4. Responsive y Accesibilidad (A11y)
- **Navegación adaptativa:** Navbar superior translúcido (`TopNavbar`, efecto cristal sobre el hero al hacer scroll) en pantallas `lg+` y barra inferior fija en móvil (hasta 5 destinos principales + accesos secundarios en cabecera móvil).
- **Objetivos táctiles:** Botones y controles interactivos de al menos `44x44px` en móvil.
- **Accesibilidad básica obligatoria:** HTML semántico (`main`, `nav`, `article`, `button`), contraste mínimo WCAG AA, foco visible (`focus-visible:ring-2`) y `aria-label` en todo botón que solo muestre un icono.

---

## 5. Flujo de Trabajo y Verificación para Agentes

Antes de dar por finalizada cualquier tarea o hito:

1. **Verifica contratos y tipos:** Ejecuta comprobación de TypeScript (`tsc --noEmit`).
2. **Verifica formato y lint:** Ejecuta ESLint / Prettier sin warnings nuevos.
3. **Verifica pruebas y compilación:** Ejecuta Vitest (añadiendo tests unitarios para mappers, utilidades, validaciones y lógica de repositorio) y comprueba que `vite build` termina sin errores.
4. **Revisa el impacto en APIs:** Comprueba que ningún componente nuevo dispare peticiones redundantes ni omita `staleTime` o el rate limiter.
5. **Mantén la documentación viva:** Si una decisión técnica modifica el esquema de datos, la arquitectura o un hito, actualiza `PLAN.md` o `AGENTS.md` en el mismo cambio.
6. **Commits limpios (cuando el usuario los solicite):** Usa mensajes claros estilo *Conventional Commits* (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`).
