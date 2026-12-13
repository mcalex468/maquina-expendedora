import {
  BadgePercent,
  Check,
  ChevronLeft,
  Download,
  House,
  ImageIcon,
  Images,
  LogOut,
  Menu,
  Monitor,
  Package,
  Palette,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Tags,
  Users,
  type LucideProps, TriangleAlert, ChartColumn, Sparkles } from "lucide-react";

const ICONS = {
  house: House,
  package: Package,
  bag: ShoppingBag,
  tags: Tags,
  receipt: Receipt,
  monitor: Monitor,
  users: Users,
  images: Images,
  palette: Palette,
  logout: LogOut,
  menu: Menu,
  check: Check,
  plus: Plus,
  download: Download,
  search: Search,
  back: ChevronLeft,
  image: ImageIcon,
  offer: BadgePercent,
  alert: TriangleAlert,
  chart: ChartColumn,
  sparkles: Sparkles,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, ...props }: { name: IconName } & LucideProps) {
  const C = ICONS[name];
  return <C size={18} strokeWidth={1.75} aria-hidden {...props} />;
}
