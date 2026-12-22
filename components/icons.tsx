// The house icon family. One stroke weight, 24px grid, currentColor, drawn to sit beside
// the Die (components/plan/Die.tsx). No platform emoji in the interface: they bring
// their own palette.

type IconProps = { size?: number; className?: string };

function Svg({ size = 20, className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {children}
    </svg>
  );
}

/** Kitchen: a skillet with its fried egg. */
export function SkilletIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="10" cy="12" r="6.25" />
      <path d="M16.25 12H22" />
      <circle cx="9.25" cy="11.5" r="1.4" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** Plan: a calendar. */
export function CalendarIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    </Svg>
  );
}

/** Grocery: the market basket. */
export function BasketIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 10h16l-1.6 8.6a2 2 0 0 1-2 1.6H7.6a2 2 0 0 1-2-1.6z" />
      <path d="M8.5 10a3.5 3.5 0 0 1 7 0" />
      <path d="M9.5 13.5v3.5M14.5 13.5v3.5" />
    </Svg>
  );
}

/** Recipes: the open book. */
export function BookIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 6.5C10 5 7.4 4.25 4 4.25V18.5c3.4 0 6 .75 8 2.25 2-1.5 4.6-2.25 8-2.25V4.25c-3.4 0-6 .75-8 2.25z" />
      <path d="M12 6.5v14.25" />
    </Svg>
  );
}

export function PlusIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

/** Wet market. */
export function FishIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5.5 12c2.6-3.6 6-5.25 10.5-5.25 1.1 1.6 1.65 3.35 1.65 5.25s-.55 3.65-1.65 5.25C11.5 17.25 8.1 15.6 5.5 12z" />
      <path d="M5.5 12 2.5 14.5v-5z" />
      <circle cx="14.5" cy="10.75" r="0.9" fill="currentColor" stroke="none" />
      <path d="M17.65 9.5c1.5.5 2.8 1.35 3.85 2.5-1.05 1.15-2.35 2-3.85 2.5" />
    </Svg>
  );
}

/** Supermarket. */
export function CartIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3 4.5h2.2L7.5 15h10.4l1.9-7.5H6" />
      <circle cx="8.75" cy="19" r="1.5" />
      <circle cx="16.75" cy="19" r="1.5" />
    </Svg>
  );
}

/** "Either" shop, misc categories. */
export function SpoonIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <ellipse cx="12" cy="7" rx="3.1" ry="4.25" />
      <path d="M12 11.25V21" />
    </Svg>
  );
}

/** Produce. */
export function LeafIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 19C5 9.5 11.5 4.5 20 4.5c0 8.5-5 14.5-15 14.5z" />
      <path d="M5 19c3.2-5.6 7.2-9.6 11.5-11.5" />
    </Svg>
  );
}

/** Dairy: the milk bottle. */
export function MilkIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M9.25 3h5.5v3l1.75 3.5V19a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V9.5L9.25 6z" />
      <path d="M7.5 13.5h9" />
    </Svg>
  );
}

/** Grain & noodles: the rice bowl. */
export function RiceBowlIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 11.5h16a8 8 0 0 1-16 0z" />
      <path d="M8.5 19.5h7" />
      <path d="M7 8.25c1.5-1 3.2-1.5 5-1.5s3.5.5 5 1.5" />
    </Svg>
  );
}

/** Pantry: the jar. */
export function JarIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M8 8h8v11.5a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 19.5z" />
      <rect x="7.25" y="4" width="9.5" height="2.75" rx="0.75" />
      <path d="M8 13h8" />
    </Svg>
  );
}

/** Spices: the shaker. */
export function ShakerIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M9.5 9h5l1.25 11a1 1 0 0 1-1 1h-5.5a1 1 0 0 1-1-1z" />
      <path d="M10 5.5h4V9h-4z" />
      <path d="M11 3.25h2" />
      <circle cx="11" cy="13" r="0.5" fill="currentColor" stroke="none" />
      <circle cx="13" cy="15.5" r="0.5" fill="currentColor" stroke="none" />
      <circle cx="11.5" cy="18" r="0.5" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** Empty plate — nothing planned. */
export function PlateIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.25" />
    </Svg>
  );
}

/** A steaming one-off bowl. */
export function BowlIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 13h16a8 8 0 0 1-16 0z" />
      <path d="M9.5 4.5c0 1.5 1 1.75 1 3.25M14 4.5c0 1.5 1 1.75 1 3.25" />
    </Svg>
  );
}

/** Rest day. */
export function SunIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
    </Svg>
  );
}

/** Travelling: a suitcase with its handle and two straps. */
export function SuitcaseIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="4" y="7.5" width="16" height="12" rx="2" />
      <path d="M9 7.5V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5v2" />
      <path d="M8.5 7.5v12M15.5 7.5v12" />
    </Svg>
  );
}

/** Money on a receipt: the till slip with its torn foot. */
export function ReceiptIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 3h12v18l-2-1.25L14 21l-2-1.25L10 21l-2-1.25L6 21z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </Svg>
  );
}

/** Cash: two coins. */
export function CoinsIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <ellipse cx="9" cy="7" rx="5.5" ry="3" />
      <path d="M3.5 7v4c0 1.66 2.46 3 5.5 3s5.5-1.34 5.5-3V7" />
      <path d="M14.5 10.4c2.4.35 4 1.4 4 2.6v4c0 1.66-2.46 3-5.5 3-2.2 0-4.1-.7-5-1.7" />
    </Svg>
  );
}

/** Snap the receipt. */
export function CameraIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3.5 8.5h3l1.5-2.5h8l1.5 2.5h3v10a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z" />
      <circle cx="12" cy="13.5" r="3.5" />
    </Svg>
  );
}

/** Swap / substitute. */
export function SwapIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 8h13l-3.25-3.25M20 16H7l3.25 3.25" />
    </Svg>
  );
}

const icon = (d: React.ReactNode) =>
  function Icon(p: IconProps) {
    return <Svg {...p}>{d}</Svg>;
  };

export const XIcon = icon(<path d="M6 6l12 12M18 6 6 18" />);
export const SearchIcon = icon(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>);
export const SlidersIcon = icon(<><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.75" /><circle cx="8" cy="17" r="2.75" /></>);
export const PinIcon = icon(<><path d="M9 3.5h6l-.75 6.5 3.25 3.5H6.5l3.25-3.5z" /><path d="M12 13.5V21" /></>);
export const ClockIcon = icon(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5.25l3.5 2" /></>);
export const HeartIcon = icon(<path d="M12 20S3.75 15 3.75 9.25A4.5 4.5 0 0 1 12 6.75a4.5 4.5 0 0 1 8.25 2.5C20.25 15 12 20 12 20z" />);
export const ChevronRightIcon = icon(<path d="m9 5 7 7-7 7" />);
export const ChevronLeftIcon = icon(<path d="m15 5-7 7 7 7" />);
export const ChevronDownIcon = icon(<path d="m5 9 7 7 7-7" />);
export const CheckIcon = icon(<path d="m4.5 12.5 5 5 10-11" />);
export const DotsIcon = icon(<><circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none" /></>);
export const NoteIcon = icon(<><path d="M4 5.5h16v11h-8l-4.5 4v-4H4z" /><path d="M8 9.5h8M8 12.75h5" /></>);
export const EyeIcon = icon(<><path d="M2.75 12S6 5.75 12 5.75 21.25 12 21.25 12 18 18.25 12 18.25 2.75 12 2.75 12z" /><circle cx="12" cy="12" r="2.75" /></>);
export const ShareIcon = icon(<><path d="M12 15V3.5M7.75 7.5 12 3.25l4.25 4.25" /><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" /></>);
export const TrashIcon = icon(<><path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l.9 13.5h9.2l.9-13.5" /><path d="M10.25 10.5v6M13.75 10.5v6" /></>);
export const PlayIcon = icon(<path d="M7.5 4.75v14.5L19 12z" fill="currentColor" />);
export const UndoIcon = icon(<><path d="M8.5 4.5 4 9l4.5 4.5" /><path d="M4 9h9.5a5.5 5.5 0 0 1 0 11H9" /></>);
export const LinkIcon = icon(<><path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5" /><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5" /></>);
export const CopyIcon = icon(<><rect x="8.5" y="8.5" width="12" height="12" rx="2.5" /><path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5" /></>);
export const PrinterIcon = icon(<><path d="M7 8.5V3.5h10v5M7 17H4.5v-6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2V17H17" /><path d="M7 14h10v6.5H7z" /></>);
export const CardsIcon = icon(<><rect x="3" y="6" width="18" height="12.5" rx="2.5" /><path d="M3 10.5h18M7 15h4" /></>);

/** A star that can be full, half or empty. */
export function StarIcon({ size = 20, fill = 1, className }: IconProps & { fill?: 0 | 0.5 | 1 }) {
  const d = "m12 3 2.75 5.75 6.25.85-4.55 4.4 1.1 6.25L12 17.25 6.45 20.25l1.1-6.25L3 9.6l6.25-.85z";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={className} strokeLinejoin="round">
      <path d={d} fill={fill === 1 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" />
      {fill === 0.5 && <path d="M12 3 9.25 8.75 3 9.6 7.55 14l-1.1 6.25L12 17.25z" fill="currentColor" />}
    </svg>
  );
}

const CATEGORY_ICON: Record<string, (p: IconProps) => React.ReactNode> = {
  produce: LeafIcon,
  protein: FishIcon,
  dairy: MilkIcon,
  grain: RiceBowlIcon,
  pantry: JarIcon,
  spice: ShakerIcon,
  other: SpoonIcon,
};

export function CategoryIcon({ category, ...p }: IconProps & { category: string }) {
  const C = CATEGORY_ICON[category] ?? SpoonIcon;
  return <>{C(p)}</>;
}

const SHOP_ICON: Record<string, (p: IconProps) => React.ReactNode> = {
  wet_market: FishIcon,
  supermarket: CartIcon,
  either: BasketIcon,
};

export function ShopIcon({ shop, ...p }: IconProps & { shop: string }) {
  const S = SHOP_ICON[shop] ?? BasketIcon;
  return <>{S(p)}</>;
}
