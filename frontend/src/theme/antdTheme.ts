import type { ThemeConfig } from "antd";
import { BORDER_RADIUS, BRAND_COLORS, FONT_FAMILY, NEUTRAL_COLORS, ON_DARK_COLORS } from "./tokens";

// AntD's own semantic tokens (colorWarning/colorSuccess/colorError/colorInfo)
// are deliberately left at their defaults — see tokens.ts for why brand
// yellow doesn't feed any of them.
export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: BRAND_COLORS.navy,
    // AntD's default link blue clashed with the navy/yellow palette — a safe global rule, unlike
    // heading color (left alone here, scoped per-page for now), since no page is likely to want
    // a link that isn't the brand color.
    colorLink: BRAND_COLORS.navy,
    colorLinkHover: BRAND_COLORS.navy,
    // AntD's default (6) reads a little dated next to a deliberately modern layout — a softer,
    // more contemporary corner radius, applied once here so every input/button/card gets it
    // consistently.
    borderRadius: BORDER_RADIUS,
    fontFamily: FONT_FAMILY,
    // AntD's own neutral tokens picked up from theme/tokens.ts's derived scale, so Table/Menu/
    // Card/etc. use the same "app background vs. card white" language as this app's own CSS
    // Modules, instead of AntD's flat-white default everywhere.
    colorBgLayout: NEUTRAL_COLORS.surfacePage,
    colorBorderSecondary: NEUTRAL_COLORS.borderSubtle,
    colorTextSecondary: NEUTRAL_COLORS.textSecondary,
    colorTextTertiary: NEUTRAL_COLORS.textMuted,
  },
  components: {
    // Only AppSidebar's Menu ever sets theme="dark" — this just makes that
    // dark mode use the app's own navy/on-dark palette instead of AntD's
    // default near-black dark theme.
    Menu: {
      darkItemBg: BRAND_COLORS.navy,
      darkItemColor: ON_DARK_COLORS.textMuted,
      darkItemHoverColor: ON_DARK_COLORS.text,
      darkItemHoverBg: ON_DARK_COLORS.hoverBg,
      darkItemSelectedColor: ON_DARK_COLORS.text,
      darkItemSelectedBg: ON_DARK_COLORS.activeBg,
    },
    // AppSidebar sets its own background via CSS Module, but Layout.Sider paints its own default
    // background *underneath* on mount before that CSS is guaranteed to win the cascade —
    // setting siderBg here through AntD's own generated theme CSS avoids that race entirely.
    Layout: {
      siderBg: BRAND_COLORS.navy,
    },
    // Header/row-hover treatment via AntD's own Table tokens instead of
    // hand-fighting its internal CSS in a .module.css — UsersListPage's
    // Table (and any future one) picks this up automatically.
    Table: {
      headerBg: NEUTRAL_COLORS.surfacePage,
      headerColor: NEUTRAL_COLORS.textSecondary,
      rowHoverBg: NEUTRAL_COLORS.hoverTint,
    },
  },
};
