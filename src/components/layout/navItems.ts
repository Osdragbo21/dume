import {
  BookmarkCheck,
  CalendarDays,
  Compass,
  Home,
  Newspaper,
  Settings,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  primaryMobile: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    to: '/',
    label: 'Inicio',
    shortLabel: 'Inicio',
    icon: Home,
    primaryMobile: true,
  },
  {
    to: '/biblioteca',
    label: 'Biblioteca',
    shortLabel: 'Biblioteca',
    icon: BookmarkCheck,
    primaryMobile: true,
  },
  {
    to: '/descubrir',
    label: 'Descubrir',
    shortLabel: 'Descubrir',
    icon: Compass,
    primaryMobile: true,
  },
  {
    to: '/estrenos',
    label: 'Estrenos',
    shortLabel: 'Estrenos',
    icon: CalendarDays,
    primaryMobile: true,
  },
  {
    to: '/recomendaciones',
    label: 'Para ti',
    shortLabel: 'Para ti',
    icon: Sparkles,
    primaryMobile: false,
  },
  {
    to: '/noticias',
    label: 'Noticias',
    shortLabel: 'Noticias',
    icon: Newspaper,
    primaryMobile: false,
  },
  {
    to: '/ajustes',
    label: 'Ajustes',
    shortLabel: 'Ajustes',
    icon: Settings,
    primaryMobile: true,
  },
];

export const MOBILE_PRIMARY_NAV = NAV_ITEMS.filter((item) => item.primaryMobile);
export const MOBILE_SECONDARY_NAV = NAV_ITEMS.filter((item) => !item.primaryMobile);
