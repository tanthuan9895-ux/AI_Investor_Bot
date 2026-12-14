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
        /* Backgrounds */
        background: "var(--background)",
        foreground: "var(--foreground)",
        "bg-deepest": "var(--bg-deepest)",
        "bg-base": "var(--bg-base)",
        "bg-raised": "var(--bg-raised)",
        "bg-elevated": "var(--bg-elevated)",

        /* Glass */
        "glass-bg": "var(--glass-bg)",
        "glass-bg-strong": "var(--glass-bg-strong)",
        "glass-border": "var(--glass-border)",
        "glass-border-hover": "var(--glass-border-hover)",

        /* Borders */
        border: "var(--border)",
        "border-subtle": "var(--border-subtle)",
        "border-default": "var(--border-default)",
        "border-strong": "var(--border-strong)",
        "border-glow": "var(--border-glow)",
        input: "var(--input)",
        ring: "var(--ring)",

        /* Text hierarchy — usable as text-tp, text-ts, text-tt, text-tm */
        tp: "var(--text-primary)",
        ts: "var(--text-secondary)",
        tt: "var(--text-tertiary)",
        tm: "var(--text-muted)",

        /* Brand / AI accent */
        "accent-violet": {
          DEFAULT: "var(--accent-violet)",
          bright: "var(--accent-violet-bright)",
          muted: "var(--accent-violet-muted)",
          glow: "var(--accent-violet-glow)",
        },
        "accent-blue": {
          DEFAULT: "var(--accent-blue)",
          muted: "var(--accent-blue-muted)",
        },
        "accent-cyan": {
          DEFAULT: "var(--accent-cyan)",
          muted: "var(--accent-cyan-muted)",
        },
        "accent-teal": "var(--accent-teal)",

        /* Financial */
        profit: {
          DEFAULT: "var(--profit)",
          muted: "var(--profit-muted)",
        },
        loss: {
          DEFAULT: "var(--loss)",
          muted: "var(--loss-muted)",
        },
        caution: {
          DEFAULT: "var(--caution)",
          muted: "var(--caution-muted)",
        },
        neutral: "var(--neutral)",

        /* Primary (shadcn) */
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },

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
          violet: "var(--chart-violet)",
          blue: "var(--chart-blue)",
          cyan: "var(--chart-cyan)",
          teal: "var(--chart-teal)",
          profit: "var(--chart-profit)",
          loss: "var(--chart-loss)",
          amber: "var(--chart-amber)",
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

      /* ══ Font Sizes (professional scale) ══ */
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
        /* Body — standard reading text (at 14px base) */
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
        "sidebar-collapsed": "56px",
        "header-height": "56px",
      },

      /* ══ Border Radius ══ */
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
      },

      /* ══ Shadows ══ */
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
        glass: "var(--glass-shadow)",
        "glow-violet": "var(--shadow-glow-violet)",
        "glow-blue": "var(--shadow-glow-blue)",
        "glow-profit": "var(--shadow-glow-profit)",
      },

      /* ══ Keyframes ══ */
      keyframes: {
        fadeIn: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        slideUp: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        slideDown: {
          from: { opacity: "0", transform: "translateY(-8px)" },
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
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-4px)" },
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
        float: "float 3s ease-in-out infinite",
      },

      /* ══ Transition Durations ══ */
      transitionDuration: {
        fast: "100ms",
        default: "200ms",
        slow: "300ms",
      },
    },
  },
  plugins: [],
};

export default config;
