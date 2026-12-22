import {
  AlertTriangle, CircleCheck, CircleDashed, CircleX, Clock, Database, FlaskConical, ShieldAlert, Sparkles, TrendingUp, Zap,
  type LucideIcon,
} from "lucide-react";
import type { ActivityIcon, Tone } from "./describe";

/** Icons and status colours for activity rows (dashboard and audit log). */
export const ACT_ICON: Record<ActivityIcon, LucideIcon> = {
  close: CircleCheck, open: TrendingUp, signal: Zap, blocked: ShieldAlert, experiment: FlaskConical, data: Database, error: AlertTriangle,
};
export const STATUS_ICON: Record<Tone, LucideIcon> = {
  gain: CircleCheck, loss: CircleX, warn: AlertTriangle, muted: CircleDashed, neutral: Clock, ai: Sparkles,
};
export const STATUS_CLS: Record<Tone, string> = { gain: "c-gain", loss: "c-loss", warn: "c-warn", muted: "fx-muted", neutral: "fx-muted-2", ai: "c-ai" };

