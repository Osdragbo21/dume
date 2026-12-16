# PLAN.md — Arquitectura, Estrategia de APIs y Roadmap

> **Proyecto:** **Dume** — Aplicación web responsive de seguimiento personal de **Anime, Manga y Donghua**.
> **Objetivo:** Ofrecer una experiencia visualmente cuidada y fluida para registrar progreso, descubrir dónde ver/leer cada título, consultar estrenos semanales, leer resúmenes de episodios, explorar recomendaciones y seguir noticias, usando APIs gratuitas sin sufrir bloqueos por *rate limit*.

---

## 1. Alcance Funcional

1. **Biblioteca personal unificada** con tres categorías de primer nivel:
   - **Anime** (`type: ANIME`, origen `JP` y otros no-`CN`).
   - **Donghua** (`type: ANIME`, `countryOfOrigin: "CN"`).
   - **Manga** (`type: MANGA`, incluyendo filtros opcionales por origen: Manga `JP`, Manhwa `KR`, Manhua `CN`).
2. **Seguimiento de progreso rápido**:
   - Estados: *Viendo/Leyendo*, *Planificado*, *Completado*, *En pausa*, *Abandonado*.
   - Incremento rápido (`+1` episodio/capítulo), fecha de inicio/fin, puntuación personal, notas y marca de favorito.
   - Progreso por episodio individual (opcional) y soporte de volumen/capítulo en manga.
3. **Dónde ver / leer**:
   - Enlaces directos a plataformas oficiales (Crunchyroll, Netflix, Prime Video, Disney+, Bilibili, YouTube, HiDive, MANGA Plus, etc.) y enlaces por episodio cuando estén disponibles.
4. **Estrenos de la semana (Calendario)**:
   - Agenda semanal (Lunes–Domingo) en zona horaria local del usuario, con cuenta regresiva al próximo episodio y filtro para mostrar *Todos*, *Solo mi biblioteca*, *Anime* o *Donghua*.
5. **Resúmenes de episodios**:
   - Listado de episodios con fecha de emisión, indicador de *filler*/*recap* y sinopsis individual bajo demanda (protegida contra spoilers si el usuario no ha llegado a ese episodio).
6. **Recomendaciones**:
   - Recomendaciones por título y recomendaciones personalizadas generadas a partir de los títulos mejor puntuados y géneros frecuentes en la biblioteca del usuario.
7. **Noticias**:
   - Noticias por título dentro de su ficha de detalle (Jikan bajo demanda) y una sección global de **Noticias** (`/noticias`) con actualidad general del mundo del anime, donghua y manga en español e inglés.

---

## 2. Estrategia de APIs: AniList (GraphQL) + Jikan v4 (REST)

Ninguna de las dos APIs gratuitas cubre por sí sola el 100 % de los requisitos con igual calidad. La solución óptima es un modelo **Primaria + Enriquecimiento Bajo Demanda** enlazado mediante el identificador compartido `idMal`.

### 2.1. Matriz de Responsabilidades

| Capacidad | Fuente Primaria | Fuente Secundaria / Fallback | Justificación |
| :--- | :--- | :--- | :--- |
| Búsqueda, catálogo y tendencias | **AniList** | — | GraphQL permite pedir solo los campos necesarios; soporta filtros ricos y paginación en 1 petición. |
| **Donghua** (`countryOfOrigin: "CN"`) | **AniList** | — | Soporte nativo y limpio mediante `countryOfOrigin: "CN"`. Jikan no ofrece un filtro equivalente fiable. |
| Detalle del título (sinopsis, géneros, relaciones, staff, portadas HD, color acento) | **AniList** | Jikan (solo si se requiere dato faltante) | Portadas `extraLarge`, banners y `coverImage.color` ideales para un diseño visual cuidado. |
| **Calendario semanal / Estrenos** | **AniList** (`airingSchedules`) | — | Timestamps Unix exactos (`airingAt`) para cuenta regresiva en hora local, incluyendo donghua. |
| **Dónde ver / leer** | **AniList** (`externalLinks` + `streamingEpisodes`) | **Jikan** (`GET /anime/{id}/streaming`) | AniList entrega iconos, colores y enlaces por episodio; Jikan complementa plataformas faltantes. |
| **Lista y resúmenes de episodios** | **Jikan v4** (`GET /anime/{id}/episodes` y `/episodes/{ep}`) | AniList (`streamingEpisodes`) | AniList no provee sinopsis de episodios ni flags `filler`/`recap`. Jikan sí. |
| **Recomendaciones** | **AniList** (`recommendations`) | **Jikan** (`/recommendations`) | AniList las incluye dentro de la misma query de detalle sin coste extra de peticiones. |
| **Noticias por título** (`/detalle`) | **Jikan v4** (`GET /anime/{id}/news`, `/manga/{id}/news`) | — | Enriquecimiento bajo demanda por obra con `idMal`, protegido con timeout defensivo de 9 s. |
| **Noticias generales** (`/noticias`) | **Ramen Para Dos** (`wp-json` v2) + **Anime News Network** (`rss2json`) | Degradación parcial automática | Feed CORS-safe bilingüe (español + internacional) con validación Zod, sanitización HTML y caché de 1 h. |

### 2.2. Manejo Especial de Donghua

- En AniList, un donghua es un `Media` con `type: ANIME` y `countryOfOrigin: "CN"`. En nuestra capa de normalización se mapea a la categoría de dominio `category: 'DONGHUA'`.
- **Casos sin `idMal`:** Algunos donghua recientes o exclusivos de plataformas chinas (Bilibili, Tencent, iQIYI) existen en AniList pero aún no tienen `idMal` en MyAnimeList.
  - En ese caso, la aplicación **no consulta Jikan**, degrada elegantemente la pestaña de episodios usando `streamingEpisodes` + contador de episodios de AniList, y muestra un aviso discreto indicando que las sinopsis detalladas y noticias externas no están disponibles para ese título.

### 2.3. Estrategia Anti-Rate-Limit

**Límites reales a respetar:**
- **AniList GraphQL:** Nominalmente 90 req/min, pero en operación real suele limitarse de forma degradada a **30 req/min por IP** (expuesto en headers `X-RateLimit-Limit` y `X-RateLimit-Remaining`; superar el límite bloquea ~60 s con `HTTP 429`).
- **Jikan v4 REST:** **3 req/segundo** y **60 req/minuto** (sin límite diario estricto; Jikan cachea ~24 h en su servidor).

**Defensas en 5 capas:**

1. **Caché agresivo por TTL (TanStack Query + persistencia en IndexedDB):**
   - Metadata base de títulos: `staleTime` de **12 h** (24 h si `status === 'FINISHED'`).
   - Lista de episodios y sinopsis de episodios: **24 h** (7 días si la serie está finalizada).
   - Recomendaciones: **24 h**.
   - Noticias generales (`/noticias`): **1 h**.
   - Noticias por título (`/detalle`, Jikan): **3 h**.
   - Calendario semanal (`airingSchedules`): **30 min**.
   - Búsquedas: **10 min**.
   - `refetchOnWindowFocus: false` por defecto para evitar ráfagas al cambiar de pestaña.
2. **Cola cliente con Rate Limiter por proveedor (`src/services/api/rateLimiter.ts`):**
   - **Cola Jikan:** Máximo 2 peticiones concurrentes y mínimo **450 ms** entre envíos (~2.2 req/s, dejando margen seguro bajo el límite de 3 req/s).
   - **Cola AniList:** Lectura de headers `X-RateLimit-Remaining` y `Retry-After`. Si `Remaining <= 3`, aplica pausa preventiva; ante `429`, pausa la cola con *backoff* exponencial.
3. **Batching GraphQL en AniList:**
   - Para actualizar el estado de emisión o próximos episodios de toda la biblioteca del usuario, se realiza **una sola query** usando `media(id_in: [...ids])` en bloques de hasta 50 títulos, nunca 1 petición por título.
4. **Enriquecimiento perezoso (*Lazy Enrichment*) para Jikan y resiliencia de red:**
   - **Regla estricta:** Jikan **nunca** se invoca en listados, grids ni resultados de búsqueda.
   - `/episodes` y `/news` de Jikan solo se cargan cuando el usuario abre la ficha del título (`/detalle`) y entra en la pestaña correspondiente, con un **timeout defensivo de 9 s** combinado con `AbortSignal` para evitar bloqueos prolongados si Jikan no responde.
   - `/episodes/{ep}` (sinopsis individual) solo se solicita al expandir un episodio específico.
   - La vista global `/noticias` consume fuentes editoriales CORS-safe (**Ramen Para Dos** vía WordPress REST API v2 y **Anime News Network** vía adaptador JSON `rss2json`) con degradación parcial automática y caché persistente de **1 h**, evitando saturar Jikan `/news`.
5. **Debounce y cancelación:**
   - Búsquedas con `debounce` de **400 ms** y cancelación automática de requests anteriores vía `AbortSignal`.

### 2.4. Flujo de Datos

```mermaid
flowchart LR
  UI["Componentes React"] --> RQ["TanStack Query (Caché en memoria + IDB)"]
  RQ --> Mapper["Normalizadores (MediaMapper)"]
  Mapper --> ALQ["Cola AniList (GraphQL Batch + Header Aware)"]
  Mapper --> JKQ["Cola Jikan (Throttle ~450ms + Lazy)"]
  ALQ --> AL["AniList API"]
  JKQ --> JK["Jikan v4 API"]
  UI --> Store["Zustand + Hooks de Biblioteca"]
  Store --> Repo["Interfaz LibraryRepository (Async)"]
  Repo --> F1["Fase 1: IndexedDB (idb)"]
  Repo -.-> F2["Fase 2: Backend / Sync Engine"]
```

---

## 3. Stack Tecnológico Propuesto

Stack moderno, ligero, con excelente soporte de TypeScript y cero dependencias pesadas innecesarias:

| Capa | Tecnología | Motivo |
| :--- | :--- | :--- |
| **Framework UI** | React 19 + TypeScript (`strict`) | Ecosistema maduro, tipado fuerte y alto rendimiento. |
| **Build Tool** | Vite 6 | Arranque instantáneo, HMR veloz y bundles optimizados con tree-shaking. |
| **Estilos** | Tailwind CSS v4 + `clsx` + `tailwind-merge` | Ligero, diseño custom sin pelear con librerías rígidas, tokens CSS nativos para tema oscuro/claro. |
| **Animaciones** | Framer Motion (`LazyMotion` + `domAnimation`) | Animaciones fluidas, transiciones de layout, microinteracciones y soporte nativo de `prefers-reduced-motion`. |
| **Routing** | React Router v7 (modo SPA ligero) | Rutas declarativas, carga diferida (`lazy`) por página y manejo limpio de query params. |
| **Server State (APIs)** | TanStack Query v5 + Persister IDB | Deduplicación automática, reintentos inteligentes, caché persistente y control fino de `staleTime`. |
| **Client State** | Zustand | ~1 kB, ideal para estado de UI (filtros, modales) y estado reactivo de la biblioteca local. |
| **Persistencia Local** | `idb` (wrapper minimalista de IndexedDB) | ~1.5 kB, asíncrono, gran capacidad de almacenamiento y transacciones seguras. |
| **Validación** | Zod | Valida import/export JSON, migraciones de datos locales y contratos externos en tiempo de ejecución. |
| **Iconos** | `lucide-react` | Iconografía limpia, consistente y 100 % tree-shakeable. |
| **Calidad y Tests** | Vitest + Testing Library + ESLint + Prettier | Pruebas unitarias rápidas para mappers, rate limiters, repositorios y flujos críticos. |

---

## 4. Estrategia de Persistencia: Fase 1 (Local) → Fase 2 (Backend)

El principio rector es **desacoplar por completo el almacenamiento de la interfaz** mediante un **Repository Pattern asíncrono**.

### 4.1. Fase 1 — Local-First (Sin Backend)

- **Interfaz única (`LibraryRepository`):** Todos los métodos devuelven `Promise` (`listEntries`, `getEntry`, `upsertEntry`, `deleteEntry`, `bulkUpsert`, `exportBackup`, `importBackup`).
- **Almacenamiento en IndexedDB (vía `idb`) con 3 *object stores*:**
  1. `library_entries`: Progreso personal del usuario, estados, puntuaciones, notas y episodios vistos.
  2. `media_snapshots`: Copia ligera de los metadatos de los títulos en la biblioteca (título, portada, total de episodios, categoría) para que "Mi Biblioteca" cargue **en 0 ms y funcione offline**, incluso si AniList está caído.
  3. `query_cache`: Caché persistente de TanStack Query para no repetir llamadas entre recargas del navegador.
- **`localStorage` reservado solo a preferencias instantáneas:** Tema (`dark`/`light`/`system`), idioma de títulos (`romaji`/`english`/`native`) y vista (`grid`/`list`) para evitar parpadeos (*FOUC*) antes de hidratar IndexedDB.
- **Portabilidad obligatoria:** Exportación e importación en archivo JSON versionado (`schemaVersion: 1`) validado con Zod, para respaldo manual y migración entre navegadores.

### 4.2. Preparación para Fase 2 — Escalado a Backend

Sin reescribir componentes ni lógica de dominio, cada entidad persistida en Fase 1 nace lista para sincronización distribuida:

- **Clave determinista:** `id = "${category}:${anilistId}"` (evita duplicados al fusionar dispositivos).
- **Metadatos de sincronización incluidos desde el día 1:** `createdAt`, `updatedAt` (ISO-8601 UTC), `deletedAt` (*soft delete* para propagar borrados), y `syncStatus` (`'local' | 'synced' | 'pending'`).
- **Transición en Fase 2:**
  1. Incorporar backend con **Firebase Auth + Cloud Firestore** (con reglas de seguridad por usuario).
  2. Implementar `RemoteLibraryRepository` y un `HybridSyncRepository` (escritura optimista local en IndexedDB + sincronización en segundo plano con resolución *Last-Write-Wins* usando `updatedAt`).
  3. Desplegar el frontend SPA + PWA mediante **Firebase Hosting** (`firebase.json`) y evaluar un **Edge Cache Proxy** (ej. Cloud Functions / Cloudflare Workers) si el volumen de tráfico compartiera límites de AniList/Jikan.

---

## 5. Arquitectura de Carpetas

Estructura modular orientada a *features*, fácil de navegar y escalar:

```text
dume/
├── PLAN.md
├── AGENTS.md
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── public/
│   └── icons/                     # Favicons y assets PWA
└── src/
    ├── main.tsx                   # Punto de entrada + providers
    ├── App.tsx                    # Router + Layout global + MotionConfig
    ├── styles/
    │   └── index.css              # Tailwind v4 + tokens de tema y tipografía
    ├── types/                     # Modelos de dominio normalizados (agnósticos de API)
    │   ├── media.ts               # MediaItem, MediaCategory, StreamingLink, etc.
    │   ├── library.ts             # LibraryEntry, TrackStatus, BackupPayload
    │   ├── episode.ts             # EpisodeSummary, EpisodeDetail
    │   ├── schedule.ts            # AiringScheduleItem
    │   └── news.ts                # NewsItem
    ├── lib/                       # Utilidades transversales sin estado de negocio
    │   ├── cn.ts                  # Helper clsx + tailwind-merge
    │   ├── date.ts                # Formateo de fechas, zonas horarias y countdowns
    │   ├── queryClient.ts         # Configuración TanStack Query + persistencia IDB
    │   └── motion.ts              # Presets de variantes y transiciones Framer Motion
    ├── services/
    │   ├── api/
    │   │   ├── rateLimiter.ts     # Colas por proveedor, throttle y backoff 429
    │   │   ├── anilist/
    │   │   │   ├── client.ts      # Cliente GraphQL + manejo de headers/AbortSignal
    │   │   │   ├── queries.ts     # Queries GraphQL modulares y fragmentadas
    │   │   │   └── mapper.ts      # AniList DTO -> tipos de dominio
    │   │   ├── jikan/
    │   │   │   ├── client.ts      # Cliente REST Jikan v4 con throttle y timeout 9 s
    │   │   │   └── mapper.ts      # Jikan DTO -> tipos de dominio
    │   │   └── news/
    │   │       ├── client.ts      # Feed general CORS-safe (Ramen Para Dos + ANN)
    │   │       └── mapper.ts      # Normalización UTC, Zod y sanitización HTML
    │   └── mediaService.ts        # Fachada unificada que combina AniList, Jikan y Noticias
    ├── repositories/              # Capa de persistencia (Fase 1 -> Fase 2)
    │   ├── types.ts               # Interfaz LibraryRepository
    │   ├── indexedDb.ts           # Esquema y apertura de IndexedDB (idb)
    │   ├── localLibraryRepo.ts    # Implementación Fase 1
    │   └── backupSchema.ts        # Esquemas Zod para export/import JSON
    ├── stores/                    # Estado cliente ligero (Zustand)
    │   ├── useLibraryStore.ts     # Estado reactivo sincronizado con LibraryRepository
    │   └── usePreferencesStore.ts # Tema, idioma de títulos, filtro de spoilers
    ├── components/                # Componentes UI reutilizables y diseño base
    │   ├── layout/                # AppShell, TopNavbar, DumeMark, MobileBottomNav, PageHeader
    │   ├── ui/                    # Button, Badge, Tabs, Modal, Skeleton, Toast, EmptyState
    │   └── media/                 # HeroSpotlight, MediaCarousel, PosterCard, ContinueCard, SplitMediaCard, MediaListRow, EpisodeCard
    └── features/                  # Vistas y lógica específica por módulo funcional
        ├── dashboard/             # Inicio: HeroSpotlight, "Seguir viendo", carruseles y estrenos
        ├── library/               # Mi Biblioteca (tabs Anime/Donghua/Manga, grid/lista, orden)
        ├── discover/              # Búsqueda global, tendencias y vistas Pósters/Temporada/Ranking
        ├── detail/                # Ficha completa: info, dónde ver, episodios, recs, noticias
        ├── schedule/              # Calendario semanal interactivo con countdowns
        ├── recommendations/       # Recomendaciones personalizadas basadas en biblioteca
        ├── news/                  # Feed agregado de noticias de títulos seguidos
        └── settings/              # Preferencias, exportación/importación JSON, caché
```

---

## 6. Modelos de Datos (Contratos de Dominio)

La aplicación **nunca** pasa respuestas crudas de AniList o Jikan a la UI. Todo se transforma en estos modelos normalizados:

```ts
// src/types/media.ts
export type MediaCategory = 'ANIME' | 'DONGHUA' | 'MANGA';

export type MediaFormat =
  | 'TV'
  | 'TV_SHORT'
  | 'MOVIE'
  | 'OVA'
  | 'ONA'
  | 'SPECIAL'
  | 'MANGA'
  | 'ONE_SHOT'
  | 'NOVEL'
  | 'UNKNOWN';

export type MediaReleaseStatus =
  | 'RELEASING'
  | 'FINISHED'
  | 'NOT_YET_RELEASED'
  | 'CANCELLED'
  | 'HIATUS';

export interface MediaTitles {
  romaji: string;
  english: string | null;
  native: string | null;
}

export interface StreamingLink {
  site: string;
  url: string;
  icon: string | null;
  color: string | null;
  isOfficial: boolean;
  source: 'ANILIST' | 'JIKAN';
}

export interface NextAiringInfo {
  episode: number;
  airingAt: number; // Unix timestamp en segundos
}

export interface MediaItem {
  key: string; // Clave determinista: `${category}:${anilistId}`
  anilistId: number;
  malId: number | null;
  category: MediaCategory;
  countryOfOrigin: string | null; // 'JP' | 'CN' | 'KR' | ...
  format: MediaFormat;
  releaseStatus: MediaReleaseStatus;
  titles: MediaTitles;
  synopsis: string | null; // Texto sanitizado
  coverImage: {
    large: string;
    extraLarge: string;
    accentColor: string | null;
  };
  bannerImage: string | null;
  genres: string[];
  averageScore: number | null; // Escala 0-100
  season: string | null;
  seasonYear: number | null;
  totalEpisodes: number | null; // Anime / Donghua
  totalChapters: number | null; // Manga
  totalVolumes: number | null; // Manga
  nextAiring: NextAiringInfo | null;
  streamingLinks: StreamingLink[];
  relations?: MediaRelation[];
  recommendations?: MediaSummary[];
}

export type MediaSummary = Pick<
  MediaItem,
  | 'key'
  | 'anilistId'
  | 'malId'
  | 'category'
  | 'format'
  | 'releaseStatus'
  | 'titles'
  | 'coverImage'
  | 'genres'
  | 'averageScore'
  | 'totalEpisodes'
  | 'totalChapters'
  | 'nextAiring'
>;

export interface MediaRelation {
  relationType: string; // PREQUEL, SEQUEL, ADAPTATION, SIDE_STORY...
  media: MediaSummary;
}
```

```ts
// src/types/library.ts
export type TrackStatus =
  | 'ACTIVE'      // Viendo (Anime/Donghua) o Leyendo (Manga)
  | 'PLANNED'     // Pendiente
  | 'COMPLETED'   // Completado
  | 'PAUSED'      // En pausa
  | 'DROPPED';    // Abandonado

export type SyncStatus = 'local' | 'pending' | 'synced';

export interface LibraryEntry {
  id: string; // Mismo valor que MediaItem.key (`${category}:${anilistId}`)
  anilistId: number;
  malId: number | null;
  category: MediaCategory;
  status: TrackStatus;
  progress: number; // Episodio actual (Anime/Donghua) o Capítulo actual (Manga)
  progressVolumes: number | null; // Solo Manga
  watchedEpisodes: number[]; // Opcional: control granular por episodio
  score: number | null; // 1-10 (pasos de 0.5)
  isFavorite: boolean;
  preferredPlatform: string | null; // Donde el usuario lo está viendo/leyendo
  notes: string;
  startedAt: string | null; // ISO-8601
  completedAt: string | null; // ISO-8601
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601 (clave para sync en Fase 2)
  deletedAt: string | null; // Soft delete para Fase 2
  syncStatus: SyncStatus;
  snapshot: MediaSummary; // Copia local para carga instantánea y modo offline
}

export interface BackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  entries: LibraryEntry[];
  preferences: UserPreferences;
}
```

```ts
// src/types/episode.ts & src/types/schedule.ts & src/types/news.ts
export interface EpisodeSummary {
  number: number;
  title: string;
  airedAt: string | null;
  isFiller: boolean;
  isRecap: boolean;
  thumbnail: string | null;
  streamUrl: string | null;
  hasDetailedSynopsis: boolean; // True si malId permite consultar detalle en Jikan
}

export interface EpisodeDetail extends EpisodeSummary {
  synopsis: string | null;
  durationSeconds: number | null;
}

export interface AiringScheduleItem {
  scheduleId: number;
  episode: number;
  airingAt: number; // Unix timestamp en segundos
  media: MediaSummary;
}

export type NewsLanguage = 'es' | 'en';
export type NewsSourceId = 'ramenparados' | 'ann';

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  date: string; // ISO-8601 UTC
  author: string | null;
  excerpt: string;
  imageUrl: string | null;
  relatedMediaKey?: string;
  relatedMediaTitle?: string;
  sourceId?: NewsSourceId;
  sourceName?: string;
  language?: NewsLanguage;
  categories?: string[];
}

export interface GeneralNewsItem extends NewsItem {
  sourceId: NewsSourceId;
  sourceName: string;
  language: NewsLanguage;
  categories: string[];
}

export interface UserPreferences {
  theme: 'dark' | 'light' | 'system';
  titleLanguage: 'romaji' | 'english' | 'native';
  hideEpisodeSpoilers: boolean;
  defaultLibraryView: 'grid' | 'list';
}
```

---

## 7. Roadmap Dividido en Hitos Pequeños

Cada hito produce un incremento funcional, visualmente pulido y verificable.

### Hito 0 — Scaffolding y Fundamentos del Sistema de Diseño
- Inicializar proyecto con Vite + React + TypeScript (`strict`), Tailwind CSS v4, Framer Motion, React Router, TanStack Query, Zustand, Zod y Vitest.
- Definir tokens visuales (*Fantasía Cristalina* en azules cielo/glaciar y verde jade/esmeralda para modo oscuro y claro) y presets de animación respetando `prefers-reduced-motion`.
- Construir `AppShell` inmersivo con `TopNavbar` translúcido en desktop + bottom navigation en móvil, componentes UI base (`Button`, `Badge`, `Skeleton`, `EmptyState`, `Tabs`) y componentes estructurales de catálogo (`HeroSpotlight`, `MediaCarousel`, `PosterCard`, `ContinueCard`, `SplitMediaCard`, `MediaListRow`, `EpisodeCard`).
- **Criterio de aceptación:** Navegación responsive fluida entre rutas con tema oscuro/claro operativo, inicio estilo catálogo/streaming sin KPIs vacíos y `build`/`lint`/`typecheck` limpios.

### Hito 1 — Capa de APIs, Rate Limiter y Normalizadores
- Implementar `rateLimiter.ts` (cola AniList consciente de headers + cola Jikan con throttle de 450 ms y backoff `429`).
- Implementar cliente GraphQL de AniList (búsqueda, tendencias, detalle, calendario, batch por `id_in`) y cliente REST de Jikan v4 (episodios, detalle de episodio, noticias, streaming).
- Escribir mappers con pruebas unitarias en Vitest (incluyendo clasificación de **Donghua** y manejo de `malId: null`).
- Configurar `TanStack Query` con persistencia en IndexedDB.
- **Criterio de aceptación:** Tests unitarios en verde para mappers y rate limiter; consultas reales verificadas sin errores de rate limit.

### Hito 2 — Persistencia Local (Fase 1) y Portabilidad
- Implementar `indexedDb.ts`, `LocalLibraryRepository` y `useLibraryStore`.
- Implementar vista de **Ajustes** con preferencias (`theme`, `titleLanguage`, `hideEpisodeSpoilers`) y **Exportar / Importar JSON** validado con Zod.
- **Criterio de aceptación:** Agregar, editar y eliminar entradas persiste tras recargar el navegador; exportar e importar restaura el estado exacto sin pérdida.

### Hito 3 — Descubrir y Búsqueda Unificada (Anime, Donghua y Manga)
- Construir vista **Descubrir** con buscador con debounce (400 ms), filtro rápido por categoría (*Todos*, *Anime*, *Donghua*, *Manga*), género, estado de emisión y selector de vista (`PosterCard`, `SplitMediaCard`, `MediaListRow`).
- Tarjetas visuales ricas (`PosterCard`, `SplitMediaCard`) con portada HD, badge de categoría, estado en biblioteca y botón de "Añadir rápido".
- **Criterio de aceptación:** El usuario puede buscar anime, donghua y manga, filtrar sin saturar la API y añadir títulos a su biblioteca con feedback animado inmediato.

### Hito 4 — Mi Biblioteca y Inicio de Seguimiento
- Construir **Mi Biblioteca** con pestañas por categoría y estado, búsqueda local instantánea, vista cuadrícula (`PosterCard`) / lista (`MediaListRow`) y control rápido `+1` episodio/capítulo con animación de progreso y autocompletado al llegar al total.
- Conectar **Inicio** (`HeroSpotlight` + carruseles `ContinueCard`, tendencias y estrenos de tus series seguidas) con datos reales.
- Implementar actualización en lote (*batch*) de metadatos de títulos en emisión al iniciar sesión (1 sola query GraphQL).
- **Criterio de aceptación:** La biblioteca abre instantáneamente desde IndexedDB incluso sin conexión; el `+1` actualiza progreso, estado y fecha sin fricción.

### Hito 5 — Ficha de Detalle, Dónde Ver y Resúmenes de Episodios
- Construir vista de **Detalle** con cabecera cinematográfica a ancho completo (banner + acento dinámico del `coverImage.color`), control de seguimiento integrado y enlaces **Dónde ver / leer** combinando AniList + Jikan.
- Implementar pestaña **Episodios** con `EpisodeCard` interactivo paginado, etiquetas *Filler*/*Recap*, carga perezosa de sinopsis al expandir/revelar y **protección anti-spoilers** (oculta resúmenes de episodios superiores al progreso del usuario hasta que pulse "Revelar sinopsis").
- **Criterio de aceptación:** Ficha completa y fluida tanto para títulos con `malId` como para donghua sin `malId` (degradación limpia).

### Hito 6 — Estrenos de la Semana (Calendario)
- Construir **Calendario Semanal** (Lunes–Domingo en hora local) usando `airingSchedules` de AniList y `SplitMediaCard`.
- Añadir filtros (*Solo mi biblioteca*, *Anime*, *Donghua*), indicador de día actual, cuenta regresiva en vivo y acceso directo a la ficha o plataforma.
- **Criterio de aceptación:** Los horarios se ajustan exactamente a la zona horaria del usuario y distinguen visualmente anime y donghua.

### Hito 7 — Recomendaciones y Noticias
- En la ficha de detalle: pestañas de **Recomendaciones** (AniList + relaciones precuela/secuela) y **Noticias** (Jikan bajo demanda con timeout defensivo de 9 s).
- Vista dedicada de **Recomendaciones para ti** calculada a partir de los títulos favoritos/mejor puntuados del usuario (deduplicando los ya presentes en la biblioteca).
- Vista global de **Noticias** (`/noticias`) alimentada por el proveedor CORS-safe bilingüe (**Ramen Para Dos** + **Anime News Network**), con filtros por idioma/medio, buscador local instantáneo, degradación parcial automática y caché de 1 h en IndexedDB.
- **Criterio de aceptación:** Navegación de recomendaciones sin duplicados ni bucles de peticiones; feed general de noticias resiliente en español e inglés con sanitización HTML y caché persistente.

### Hito 8 — Pulido Visual, Rendimiento, Accesibilidad y PWA
- Auditoría de animaciones (60 fps, `prefers-reduced-motion`, transiciones de vista y microinteracciones).
- Optimización de imágenes (lazy loading, aspect-ratio estable sin CLS), code-splitting por ruta, soporte PWA instalable para experiencia tipo app en móvil y configuración de despliegue oficial en **Firebase Hosting** (`firebase.json`).
- Auditoría de accesibilidad (navegación por teclado, contraste AA, etiquetas ARIA).
- **Criterio de aceptación:** Lighthouse alto en Performance/Accessibility/Best Practices y experiencia responsive impecable en móvil y desktop.

### Hito 9 (Fase 2) — Backend, Autenticación y Sincronización Multi-dispositivo
- Conectar **Firebase Auth + Cloud Firestore** implementando `RemoteLibraryRepository` + `HybridSyncRepository`.
- Sincronización bidireccional basada en `updatedAt` y `deletedAt`, manteniendo el modo *local-first* offline.
- Evaluar incorporación de Edge Cache Proxy para consultas compartidas de AniList/Jikan.
