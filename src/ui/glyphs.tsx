import {
  Activity, Ambulance, ArrowLeftRight, Baby, Banknote, Beer, Bike, Bird, BookOpen, Bone, Briefcase, Building2, Bus, Calendar, Car,
  Cat, ChartLine, ChefHat, CircleDollarSign, CircleHelp, Coffee, Coins, CreditCard, Croissant, Dog, DollarSign, Droplet, Dumbbell,
  FileText, Fish, Flame, Fuel, Gamepad2, Gem, Gift, GraduationCap, Hammer, HandCoins, Handshake, Heart, HeartPulse, Hospital, House,
  Landmark, Laptop, Leaf, LifeBuoy, Lightbulb, Luggage, Microscope, Music, Package, Palette, PartyPopper, PawPrint, Percent, Phone,
  PiggyBank, Pill, Pizza, Plane, Rabbit, Receipt, Scale, Scissors, ShieldPlus, Shirt, ShoppingCart, Smartphone, Sparkles,
  Stethoscope, Syringe, Tag, Target, TestTube, Tractor, TrendingUp, Truck, Tv, Umbrella, User, Utensils, Wallet, Wifi, Wrench, Zap,
  type LucideIcon,
} from 'lucide-react';

/**
 * Íconos de línea (lucide) para categorías, cuentas, plantillas y ámbitos.
 * En la base se guarda la CLAVE (ej. 'shopping-cart'); cada una tiene un color sugerido.
 * Si llega un valor desconocido (un emoji viejo), se muestra un ícono genérico.
 */
interface GlyphDef {
  Icon: LucideIcon;
  label: string;
  color: string;
  group: 'hogar' | 'transporte' | 'salud' | 'ocio' | 'trabajo' | 'dinero' | 'otros';
}

const BLUE = '#3b82f6';
const TEAL = '#14b8a6';
const GREEN = '#22c55e';
const AMBER = '#f59e0b';
const ORANGE = '#f97316';
const RED = '#ef4444';
const PINK = '#ec4899';
const VIOLET = '#8b5cf6';
const SLATE = '#64748b';
const CYAN = '#06b6d4';

export const GLYPHS: Record<string, GlyphDef> = {
  'shopping-cart': { Icon: ShoppingCart, label: 'Supermercado', color: GREEN, group: 'hogar' },
  utensils: { Icon: Utensils, label: 'Comida', color: ORANGE, group: 'hogar' },
  pizza: { Icon: Pizza, label: 'Delivery', color: ORANGE, group: 'hogar' },
  coffee: { Icon: Coffee, label: 'Café', color: AMBER, group: 'hogar' },
  croissant: { Icon: Croissant, label: 'Panadería', color: AMBER, group: 'hogar' },
  'chef-hat': { Icon: ChefHat, label: 'Cocina', color: ORANGE, group: 'hogar' },
  house: { Icon: House, label: 'Vivienda', color: BLUE, group: 'hogar' },
  lightbulb: { Icon: Lightbulb, label: 'Luz', color: AMBER, group: 'hogar' },
  flame: { Icon: Flame, label: 'Gas', color: ORANGE, group: 'hogar' },
  droplet: { Icon: Droplet, label: 'Agua', color: CYAN, group: 'hogar' },
  wifi: { Icon: Wifi, label: 'Internet', color: BLUE, group: 'hogar' },
  smartphone: { Icon: Smartphone, label: 'Celular', color: SLATE, group: 'hogar' },
  phone: { Icon: Phone, label: 'Teléfono', color: SLATE, group: 'hogar' },
  shirt: { Icon: Shirt, label: 'Ropa', color: PINK, group: 'hogar' },
  scissors: { Icon: Scissors, label: 'Peluquería', color: PINK, group: 'hogar' },
  baby: { Icon: Baby, label: 'Hijos', color: PINK, group: 'hogar' },
  hammer: { Icon: Hammer, label: 'Arreglos', color: SLATE, group: 'hogar' },
  leaf: { Icon: Leaf, label: 'Jardín', color: GREEN, group: 'hogar' },

  fuel: { Icon: Fuel, label: 'Combustible', color: ORANGE, group: 'transporte' },
  car: { Icon: Car, label: 'Auto', color: BLUE, group: 'transporte' },
  bus: { Icon: Bus, label: 'Transporte', color: CYAN, group: 'transporte' },
  truck: { Icon: Truck, label: 'Camioneta', color: ORANGE, group: 'transporte' },
  bike: { Icon: Bike, label: 'Bici', color: GREEN, group: 'transporte' },
  plane: { Icon: Plane, label: 'Viajes', color: CYAN, group: 'transporte' },
  luggage: { Icon: Luggage, label: 'Viáticos', color: TEAL, group: 'transporte' },

  stethoscope: { Icon: Stethoscope, label: 'Salud', color: RED, group: 'salud' },
  pill: { Icon: Pill, label: 'Farmacia', color: RED, group: 'salud' },
  hospital: { Icon: Hospital, label: 'Clínica', color: RED, group: 'salud' },
  'shield-plus': { Icon: ShieldPlus, label: 'Prepaga', color: RED, group: 'salud' },
  dumbbell: { Icon: Dumbbell, label: 'Gimnasio', color: VIOLET, group: 'salud' },
  heart: { Icon: Heart, label: 'Bienestar', color: PINK, group: 'salud' },

  tv: { Icon: Tv, label: 'Suscripciones', color: VIOLET, group: 'ocio' },
  'party-popper': { Icon: PartyPopper, label: 'Salidas', color: VIOLET, group: 'ocio' },
  beer: { Icon: Beer, label: 'Bar', color: AMBER, group: 'ocio' },
  music: { Icon: Music, label: 'Música', color: VIOLET, group: 'ocio' },
  gamepad: { Icon: Gamepad2, label: 'Juegos', color: VIOLET, group: 'ocio' },
  gift: { Icon: Gift, label: 'Regalos', color: PINK, group: 'ocio' },
  'book-open': { Icon: BookOpen, label: 'Educación', color: BLUE, group: 'ocio' },
  'graduation-cap': { Icon: GraduationCap, label: 'Cursos', color: BLUE, group: 'ocio' },
  palette: { Icon: Palette, label: 'Hobbies', color: PINK, group: 'ocio' },
  umbrella: { Icon: Umbrella, label: 'Vacaciones', color: CYAN, group: 'ocio' },
  sparkles: { Icon: Sparkles, label: 'Gustos', color: VIOLET, group: 'ocio' },

  'heart-pulse': { Icon: HeartPulse, label: 'Ecografías', color: TEAL, group: 'trabajo' },
  activity: { Icon: Activity, label: 'Ecógrafo', color: TEAL, group: 'trabajo' },
  'paw-print': { Icon: PawPrint, label: 'Clínica vet', color: TEAL, group: 'trabajo' },
  dog: { Icon: Dog, label: 'Perros', color: TEAL, group: 'trabajo' },
  cat: { Icon: Cat, label: 'Gatos', color: TEAL, group: 'trabajo' },
  bird: { Icon: Bird, label: 'Aves', color: TEAL, group: 'trabajo' },
  rabbit: { Icon: Rabbit, label: 'Exóticos', color: TEAL, group: 'trabajo' },
  bone: { Icon: Bone, label: 'Alimento mascotas', color: AMBER, group: 'trabajo' },
  tractor: { Icon: Tractor, label: 'Campo', color: GREEN, group: 'trabajo' },
  syringe: { Icon: Syringe, label: 'Insumos', color: TEAL, group: 'trabajo' },
  microscope: { Icon: Microscope, label: 'Laboratorio', color: TEAL, group: 'trabajo' },
  'test-tube': { Icon: TestTube, label: 'Análisis', color: TEAL, group: 'trabajo' },
  ambulance: { Icon: Ambulance, label: 'Urgencias', color: RED, group: 'trabajo' },
  wrench: { Icon: Wrench, label: 'Mantenimiento', color: SLATE, group: 'trabajo' },
  laptop: { Icon: Laptop, label: 'Software', color: BLUE, group: 'trabajo' },
  briefcase: { Icon: Briefcase, label: 'Trabajo', color: SLATE, group: 'trabajo' },
  handshake: { Icon: Handshake, label: 'Clientes', color: TEAL, group: 'trabajo' },
  building: { Icon: Building2, label: 'Empresa', color: SLATE, group: 'trabajo' },
  fish: { Icon: Fish, label: 'Pesca', color: CYAN, group: 'trabajo' },

  banknote: { Icon: Banknote, label: 'Efectivo', color: GREEN, group: 'dinero' },
  'dollar-sign': { Icon: DollarSign, label: 'Dólares', color: GREEN, group: 'dinero' },
  'circle-dollar': { Icon: CircleDollarSign, label: 'Ingresos', color: GREEN, group: 'dinero' },
  'hand-coins': { Icon: HandCoins, label: 'Cobros', color: GREEN, group: 'dinero' },
  coins: { Icon: Coins, label: 'Otros ingresos', color: GREEN, group: 'dinero' },
  wallet: { Icon: Wallet, label: 'Billetera', color: CYAN, group: 'dinero' },
  'credit-card': { Icon: CreditCard, label: 'Tarjeta', color: VIOLET, group: 'dinero' },
  landmark: { Icon: Landmark, label: 'Banco', color: BLUE, group: 'dinero' },
  'piggy-bank': { Icon: PiggyBank, label: 'Ahorro', color: PINK, group: 'dinero' },
  'trending-up': { Icon: TrendingUp, label: 'Inversiones', color: AMBER, group: 'dinero' },
  'chart-line': { Icon: ChartLine, label: 'Rendimientos', color: AMBER, group: 'dinero' },
  percent: { Icon: Percent, label: 'Intereses', color: AMBER, group: 'dinero' },
  receipt: { Icon: Receipt, label: 'Impuestos', color: SLATE, group: 'dinero' },
  scale: { Icon: Scale, label: 'Monotributo', color: SLATE, group: 'dinero' },
  'file-text': { Icon: FileText, label: 'Trámites', color: SLATE, group: 'dinero' },
  gem: { Icon: Gem, label: 'Lujos', color: VIOLET, group: 'dinero' },
  'life-buoy': { Icon: LifeBuoy, label: 'Emergencia', color: RED, group: 'dinero' },
  target: { Icon: Target, label: 'Objetivo', color: BLUE, group: 'dinero' },

  package: { Icon: Package, label: 'Varios', color: SLATE, group: 'otros' },
  tag: { Icon: Tag, label: 'Etiqueta', color: SLATE, group: 'otros' },
  user: { Icon: User, label: 'Personal', color: BLUE, group: 'otros' },
  calendar: { Icon: Calendar, label: 'Fecha', color: SLATE, group: 'otros' },
  zap: { Icon: Zap, label: 'Rápido', color: AMBER, group: 'otros' },
  transfer: { Icon: ArrowLeftRight, label: 'Transferencia', color: BLUE, group: 'otros' },
  help: { Icon: CircleHelp, label: 'Sin categoría', color: SLATE, group: 'otros' },
};

export const GLYPH_GROUPS: { id: GlyphDef['group']; label: string }[] = [
  { id: 'hogar', label: 'Hogar y comida' },
  { id: 'transporte', label: 'Transporte' },
  { id: 'salud', label: 'Salud y deporte' },
  { id: 'ocio', label: 'Ocio y educación' },
  { id: 'trabajo', label: 'Veterinaria y trabajo' },
  { id: 'dinero', label: 'Dinero' },
  { id: 'otros', label: 'Otros' },
];

/** Emojis viejos → clave de ícono (para migrar datos existentes). */
export const EMOJI_TO_GLYPH: Record<string, string> = {
  '🛒': 'shopping-cart', '🍔': 'utensils', '⛽': 'fuel', '🚌': 'bus', '🏠': 'house', '💡': 'lightbulb', '🔥': 'flame',
  '🚰': 'droplet', '🌐': 'wifi', '📱': 'smartphone', '🩺': 'stethoscope', '🏋️': 'dumbbell', '🏋': 'dumbbell', '👕': 'shirt',
  '📺': 'tv', '🎉': 'party-popper', '🎁': 'gift', '📚': 'book-open', '🧾': 'receipt', '📦': 'package', '💉': 'syringe',
  '🛻': 'truck', '🩻': 'activity', '🏛️': 'scale', '🏛': 'scale', '🎓': 'graduation-cap', '💻': 'laptop', '🧳': 'luggage',
  '🐄': 'tractor', '🐾': 'paw-print', '🚚': 'truck', '📈': 'trending-up', '💰': 'coins', '💊': 'pill', '☕': 'coffee',
  '🍺': 'beer', '✈️': 'plane', '✈': 'plane', '🚗': 'car', '🔧': 'wrench', '🐶': 'dog', '🐕': 'dog', '🐈': 'cat',
  '💵': 'banknote', '💲': 'dollar-sign', '🏦': 'landmark', '📲': 'wallet', '💳': 'credit-card', '🐷': 'piggy-bank',
  '🪙': 'coins', '🏧': 'landmark', '🙂': 'user', '⚡': 'zap', '🎯': 'target', '🛟': 'life-buoy', '👪': 'user',
  '💼': 'briefcase', '✳️': 'tag', '📊': 'chart-line', '🗓️': 'calendar',
};

/** Clave para un valor guardado (clave nueva, emoji viejo o desconocido). */
export function glyphKey(icon: string | null | undefined): string {
  if (!icon) return 'help';
  if (GLYPHS[icon]) return icon;
  return EMOJI_TO_GLYPH[icon] ?? EMOJI_TO_GLYPH[icon.replace(/️/g, '')] ?? 'tag';
}

/** Colores viejos "por defecto" (todas las categorías de gasto rojas, ingreso verdes): se reemplazan por el del ícono. */
export const LEGACY_DEFAULT_COLORS = new Set(['#f87171', '#34d399']);

/**
 * Ícono en un cuadrado con fondo tenue del mismo color (opción "línea con color").
 * `size`: lado del cuadrado en px.
 */
export function Glyph({ icon, color, size = 40, className = '' }: { icon: string | null | undefined; color?: string | null; size?: number; className?: string }) {
  const key = glyphKey(icon);
  const def = GLYPHS[key]!;
  const c = color && !LEGACY_DEFAULT_COLORS.has(color) ? color : def.color;
  const Icon = def.Icon;
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-xl ${className}`}
      style={{ width: size, height: size, color: c, background: `color-mix(in srgb, ${c} 16%, transparent)` }}
    >
      <Icon size={Math.round(size * 0.52)} strokeWidth={1.9} />
    </span>
  );
}

/** Solo el trazo, sin fondo (para filas compactas). */
export function GlyphInline({ icon, color, size = 18 }: { icon: string | null | undefined; color?: string | null; size?: number }) {
  const def = GLYPHS[glyphKey(icon)]!;
  const c = color && !LEGACY_DEFAULT_COLORS.has(color) ? color : def.color;
  const Icon = def.Icon;
  return <Icon aria-hidden="true" size={size} strokeWidth={1.9} color={c} className="shrink-0" />;
}

/** Selector de ícono agrupado. */
export function GlyphPicker({ value, color, onChange }: { value: string; color?: string | null; onChange: (key: string, color: string) => void }) {
  const current = glyphKey(value);
  return (
    <div className="space-y-2">
      {GLYPH_GROUPS.map((g) => (
        <div key={g.id}>
          <p className="mb-1 text-xs text-muted">{g.label}</p>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(GLYPHS)
              .filter(([k, d]) => d.group === g.id && k !== 'help' && k !== 'transfer')
              .map(([k, d]) => (
                <button
                  key={k}
                  type="button"
                  title={d.label}
                  aria-label={d.label}
                  aria-pressed={current === k}
                  onClick={() => onChange(k, d.color)}
                  className={`rounded-xl ${current === k ? 'ring-2 ring-brand ring-offset-2 ring-offset-[var(--surface)]' : ''}`}
                >
                  <Glyph icon={k} color={current === k ? color : d.color} size={40} />
                </button>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export const ICON_COLORS = [BLUE, CYAN, TEAL, GREEN, AMBER, ORANGE, RED, PINK, VIOLET, SLATE];

/** Elegir color (los mismos tonos que usan los íconos). */
export function ColorPicker({ value, onChange }: { value: string | null | undefined; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Color">
      {ICON_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={`Color ${c}`}
          onClick={() => onChange(c)}
          className={`h-9 w-9 rounded-full ${value === c ? 'ring-2 ring-offset-2 ring-offset-[var(--surface)]' : ''}`}
          style={{ background: c, ['--tw-ring-color' as string]: c }}
        />
      ))}
    </div>
  );
}

/** Ícono + color juntos, con vista previa; el selector se despliega al tocar. */
export function GlyphField({
  icon,
  color,
  onChange,
}: {
  icon: string;
  color: string | null | undefined;
  onChange: (icon: string, color: string) => void;
}) {
  const key = glyphKey(icon);
  const c = color && !LEGACY_DEFAULT_COLORS.has(color) ? color : GLYPHS[key]!.color;
  return (
    <details className="group rounded-xl bg-surface-2 p-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3">
        <Glyph icon={key} color={c} size={40} />
        <span className="flex-1 text-sm">Ícono y color</span>
        <span className="text-xs text-brand group-open:hidden">Cambiar</span>
        <span className="hidden text-xs text-muted group-open:inline">Listo</span>
      </summary>
      <div className="space-y-3 pt-3">
        <ColorPicker value={c} onChange={(nc) => onChange(key, nc)} />
        <GlyphPicker value={key} color={c} onChange={(k) => onChange(k, c)} />
      </div>
    </details>
  );
}
