import type { ThemeConfig } from "antd";
import { BRAND_COLORS } from "./tokens";

// AntD's own semantic tokens (colorWarning/colorSuccess/colorError/colorInfo)
// are deliberately left at their defaults — see tokens.ts for why brand
// yellow doesn't feed any of them.
export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: BRAND_COLORS.navy,
    // AntD's default link blue clashed with the navy/yellow palette (e.g.
    // "Mot de passe oublié ?" on LoginPage) — a safe global rule, unlike
    // heading color (left alone here; scoped per-page for now, see
    // LoginPage.module.css's .title), since no page is likely to want a
    // link that isn't the brand color.
    colorLink: BRAND_COLORS.navy,
    colorLinkHover: BRAND_COLORS.navy,
    // AntD's default (6) reads a little dated next to a deliberately
    // modern layout — a softer, more contemporary corner radius, applied
    // once here so every input/button/card gets it consistently rather
    // than overriding radius per component.
    borderRadius: 10,
  },
};
