/**
 * Icon convention (docs/ui-redesign/ICON_USAGE_GUIDELINES.md).
 * One library (lucide-react, outline), one stroke width, four sizes, and one icon per meaning.
 * Import icons through this map so the same idea always looks the same.
 */
import {
  Activity, ArrowDownRight, ArrowLeftRight, ArrowUpDown, ArrowUpRight, BrainCircuit, Check,
  ChevronDown, CircleAlert, CircleCheck, Clock, Database, Download, FlaskConical, History,
  Inbox, Info, LayoutDashboard, Lightbulb, Minus, Play, RefreshCw, ScrollText, Search,
  Settings, ShieldCheck, TriangleAlert, Wallet, X, Zap, type LucideIcon,
} from "lucide-react";

export const ICON_STROKE = 1.75;
export const ICON_SIZE = { inline: 14, button: 16, nav: 18, empty: 20 } as const;

export const ICONS = {
  // navigation (section level only; sub-items have no icons)
  nav: { overview: LayoutDashboard, trading: ArrowLeftRight, ai: BrainCircuit, system: Activity },
  // trading
  trading: {
    signal: Zap, position: Wallet, history: History, long: ArrowUpRight, short: ArrowDownRight,
    noTrade: Minus, replay: Play,
  },
  // AI intelligence (shown in the AI violet)
  ai: {
    learning: BrainCircuit, experiment: FlaskConical, insight: Lightbulb, qualityGate: ShieldCheck,
    pattern: Search,
  },
  // system status (always with a text label)
  status: { ok: CircleCheck, warning: TriangleAlert, error: CircleAlert, scheduled: Clock, data: Database, log: ScrollText },
  // financial metrics: an info hint per metric, no decorative icon tiles
  metric: { info: Info },
  // user actions
  action: {
    retry: RefreshCw, export: Download, close: X, confirm: Check, menu: ChevronDown, sort: ArrowUpDown,
    settings: Settings, run: Play,
  },
  empty: Inbox,
} satisfies Record<string, Record<string, LucideIcon> | LucideIcon>;
