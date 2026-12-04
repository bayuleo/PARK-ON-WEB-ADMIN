import type { FormProps } from "antd";

/** Penanda field opsional berbahasa Indonesia (locale id_ID antd masih "(optional)"). */
export const optionalMark: FormProps["requiredMark"] = (label, { required }) => (
  <>
    {label}
    {!required && <span style={{ color: "rgba(0,0,0,.45)", marginInlineStart: 4, fontWeight: 400 }}>(opsional)</span>}
  </>
);
