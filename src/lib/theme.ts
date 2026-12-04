import type { ThemeConfig } from "antd";

/**
 * Tema sementara. Desain visual resmi web admin belum diputuskan (lihat brief, TODO);
 * semua warna diambil dari sini supaya mudah diganti.
 */
export const theme: ThemeConfig = {
  token: {
    colorPrimary: "#0b6e4f",
    borderRadius: 6,
    fontFamily:
      "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  },
  components: {
    Layout: { siderBg: "#0d2b22", headerBg: "#ffffff", bodyBg: "#f4f6f5" },
    Menu: {
      darkItemBg: "#0d2b22",
      darkSubMenuItemBg: "#0a231c",
      darkItemSelectedBg: "#0b6e4f",
    },
  },
};
