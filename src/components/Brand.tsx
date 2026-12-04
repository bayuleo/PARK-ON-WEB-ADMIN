import { CarOutlined } from "@ant-design/icons";

/** Logo sementara: ikon + nama produk. Ganti dengan logo resmi bila sudah ada. */
export function Brand({ dark = true, collapsed = false }: { dark?: boolean; collapsed?: boolean }) {
  const color = dark ? "#fff" : "#0d2b22";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, color }}>
      <span
        style={{
          display: "grid",
          placeItems: "center",
          width: 32,
          height: 32,
          borderRadius: 8,
          background: "#0b6e4f",
          color: "#fff",
          fontSize: 18,
          flex: "none",
        }}
      >
        <CarOutlined />
      </span>
      {!collapsed && (
        <span style={{ fontWeight: 700, fontSize: 18, letterSpacing: 0.2 }}>
          Park-On <span style={{ fontWeight: 400, opacity: 0.7 }}>Admin</span>
        </span>
      )}
    </div>
  );
}
