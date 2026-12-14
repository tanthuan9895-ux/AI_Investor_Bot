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
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        surface: "var(--surface)",
        "surface-elevated": "var(--surface-elevated)",
        border: "var(--border)",
        input: "var(--input)",
        ring: "var(--ring)",
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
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
        destructive: {
          DEFAULT: "var(--destructive)",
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
        ai: {
          DEFAULT: "var(--ai-accent)",
          foreground: "var(--ai-accent-foreground)",
        },
        success: {
          DEFAULT: "var(--success)",
          foreground: "var(--success-foreground)",
        },
        danger: {
          DEFAULT: "var(--danger)",
          foreground: "var(--danger-foreground)",
        },
        warning: {
          DEFAULT: "var(--warning)",
          foreground: "var(--warning-foreground)",
        },
      },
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
      fontSize: {
        /* Display — page titles, hero numbers */
        display: [
          "2rem",
          { lineHeight: "2.5rem", fontWeight: "600", letterSpacing: "-0.025em" },
        ],
        /* Page title — section-level headings */
        "page-title": [
          "1.25rem",
          { lineHeight: "1.75rem", fontWeight: "600", letterSpacing: "-0.015em" },
        ],
        /* Section title — card headers, panel titles */
        "section-title": [
          "1.125rem",
          { lineHeight: "1.5rem", fontWeight: "500", letterSpacing: "-0.01em" },
        ],
        /* Body — standard reading text (13px base) */
        body: ["1rem", { lineHeight: "1.5rem" }],
        /* Body small — dense UI elements */
        "body-sm": ["0.875rem", { lineHeight: "1.25rem" }],
        /* Caption — metadata, timestamps, secondary info */
        caption: ["0.846rem", { lineHeight: "1.125rem" }],
        /* Metadata — smallest readable text, labels */
        metadata: ["0.692rem", { lineHeight: "1rem", letterSpacing: "0.025em" }],
        /* Financial value — large numeric displays */
        "fin-value": [
          "1.5rem",
          {
            lineHeight: "2rem",
            fontWeight: "600",
            letterSpacing: "-0.02em",
          },
        ],
      },
      spacing: {
        "sidebar-width": "248px",
        "sidebar-collapsed": "56px",
        "header-height": "48px",
      },
      borderRadius: {
        lg: "0.5rem",
        md: "var(--radius)",
        sm: "0.25rem",
      },
      boxShadow: {
        /* Very subtle shadows for dark mode */
        "card": "0 1px 2px rgba(0, 0, 0, 0.3)",
        "card-hover": "0 2px 8px rgba(0, 0, 0, 0.4)",
        "elevated": "0 4px 12px rgba(0, 0, 0, 0.5)",
        "glow-primary": "0 0 12px rgba(37, 99, 235, 0.15)",
        "glow-success": "0 0 12px rgba(5, 150, 105, 0.15)",
        "glow-danger": "0 0 12px rgba(220, 38, 38, 0.15)",
        "inner-border": "inset 0 0 0 1px rgba(30, 41, 59, 0.3)",
      },
      keyframes: {
        fadeIn: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        slideUp: {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        pulse: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.5" },
        },
      },
      animation: {
        fadeIn: "fadeIn 0.2s ease-out",
        slideUp: "slideUp 0.25s ease-out",
        shimmer: "shimmer 2s linear infinite",
        "pulse-slow": "pulse 3s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
