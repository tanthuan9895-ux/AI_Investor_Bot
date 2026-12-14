import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      /* ══ Colors ══ */
      colors: {
        /* Surfaces */
        background: "var(--background)",
        foreground: "var(--foreground)",
        "surface-ground": "var(--surface-ground)",
        "surface-1": "var(--surface-1)",
        "surface-2": "var(--surface-2)",
        "surface-3": "var(--surface-3)",

        /* Borders */
        border: "var(--border)",
        "border-subtle": "var(--border-subtle)",
        "border-default": "var(--border-default)",
        "border-strong": "var(--border-strong)",
        "border-focus": "var(--border-focus)",
        input: "var(--input)",
        ring: "var(--ring)",

        /* Text hierarchy — usable as text-tp, text-ts, text-tt, text-tm */
        tp: "var(--text-primary)",
        ts: "var(--text-secondary)",
        tt: "var(--text-tertiary)",
        tm: "var(--text-muted)",

        /* Brand */
        primary: {
          DEFAULT: "var(--primary)",
          hover: "var(--primary-hover)",
          muted: "var(--primary-muted)",
          foreground: "var(--primary-foreground)",
        },

        /* AI accent */
        ai: {
          DEFAULT: "var(--accent-ai)",
          muted: "var(--accent-ai-muted)",
        },

        /* Semantic */
        positive: {
          DEFAULT: "var(--positive)",
          muted: "var(--positive-muted)",
        },
        negative: {
          DEFAULT: "var(--negative)",
          muted: "var(--negative-muted)",
        },
        caution: {
          DEFAULT: "var(--caution)",
          muted: "var(--caution-muted)",
        },
        neutral: "var(--neutral)",

        /* Destructive (shadcn) */
        destructive: {
          DEFAULT: "var(--destructive)",
        },

        /* shadcn compatibility */
        secondary: {
          DEFAULT: "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          foreground: "var(--accent-foreground)",
        },
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        popover: {
          DEFAULT: "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
        sidebar: {
          DEFAULT: "var(--sidebar)",
          foreground: "var(--sidebar-foreground)",
          primary: "var(--sidebar-primary)",
          "primary-foreground": "var(--sidebar-primary-foreground)",
          accent: "var(--sidebar-accent)",
          "accent-foreground": "var(--sidebar-accent-foreground)",
          border: "var(--sidebar-border)",
          ring: "var(--sidebar-ring)",
        },

        /* Chart colors */
        chart: {
          blue: "var(--chart-blue)",
          violet: "var(--chart-violet)",
          emerald: "var(--chart-emerald)",
          amber: "var(--chart-amber)",
          rose: "var(--chart-rose)",
          cyan: "var(--chart-cyan)",
          "candle-up": "var(--chart-candle-up)",
          "candle-down": "var(--chart-candle-down)",
          volume: "var(--chart-volume)",
          grid: "var(--chart-grid)",
        },
      },

      /* ══ Font Families ══ */
      fontFamily: {
        sans: ["var(--font-sans)", "Inter", "system-ui", "sans-serif"],
        mono: [
          "var(--font-mono)",
          "JetBrains Mono",
          "Fira Code",
          "ui-monospace",
          "monospace",
        ],
      },

      /* ══ Font Sizes (8-step scale) ══ */
      fontSize: {
        /* Display — hero numbers, page titles */
        display: [
          "2rem",
          { lineHeight: "2.5rem", fontWeight: "600", letterSpacing: "-0.025em" },
        ],
        /* Page title — section-level headings */
        "page-title": [
          "1.25rem",
          { lineHeight: "1.75rem", fontWeight: "600", letterSpacing: "-0.015em" },
        ],
        /* Section title — card headers */
        "section-title": [
          "1.125rem",
          { lineHeight: "1.5rem", fontWeight: "500", letterSpacing: "-0.01em" },
        ],
        /* Body — standard reading text (at 13px base) */
        body: ["1rem", { lineHeight: "1.5rem" }],
        /* Body small — dense UI */
        "body-sm": ["0.875rem", { lineHeight: "1.25rem" }],
        /* Caption — metadata, timestamps */
        caption: ["0.846rem", { lineHeight: "1.125rem" }],
        /* Metadata — smallest readable */
        metadata: [
          "0.692rem",
          { lineHeight: "1rem", letterSpacing: "0.025em" },
        ],
        /* Financial value — large numeric displays */
        "fin-value": [
          "1.5rem",
          { lineHeight: "2rem", fontWeight: "600", letterSpacing: "-0.02em" },
        ],
      },

      /* ══ Spacing ══ */
      spacing: {
        "sidebar-width": "240px",
        "sidebar-collapsed": "52px",
        "header-height": "48px",
      },

      /* ══ Border Radius ══ */
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
      },

      /* ══ Shadows ══ */
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
        "glow-blue": "var(--shadow-glow-blue)",
        "glow-violet": "var(--shadow-glow-violet)",
        "glow-positive": "0 0 20px rgba(16, 185, 129, 0.15)",
        "glow-negative": "0 0 20px rgba(239, 68, 68, 0.15)",
      },

      /* ══ Keyframes ══ */
      keyframes: {
        fadeIn: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        slideUp: {
          from: { opacity: "0", transform: "translateY(6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        slideDown: {
          from: { opacity: "0", transform: "translateY(-6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.6" },
        },
        scaleIn: {
          from: { opacity: "0", transform: "scale(0.95)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
      },

      /* ══ Animations ══ */
      animation: {
        fadeIn: "fadeIn 200ms ease-out",
        slideUp: "slideUp 250ms ease-out",
        slideDown: "slideDown 250ms ease-out",
        shimmer: "shimmer 2s linear infinite",
        "pulse-soft": "pulse-soft 3s ease-in-out infinite",
        scaleIn: "scaleIn 200ms ease-out",
      },

      /* ══ Transition Durations ══ */
      transitionDuration: {
        fast: "100ms",
        default: "150ms",
        slow: "250ms",
      },
    },
  },
  plugins: [],
};

export default config;
