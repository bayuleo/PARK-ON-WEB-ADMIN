"use client";

import { InputNumber, type InputNumberProps } from "antd";

const fmt = (v: string | number | undefined) =>
  v === undefined || v === "" ? "" : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const parse = (v: string | undefined) => Number((v ?? "").replace(/\D/g, "")) as unknown as number;

/** Input rupiah integer dengan pemisah ribuan titik: "Rp 25.000". */
export function RupiahInput(props: InputNumberProps<number>) {
  return (
    <InputNumber<number>
      min={0}
      max={100_000_000}
      precision={0}
      step={500}
      prefix="Rp"
      formatter={fmt}
      parser={parse}
      style={{ width: "100%" }}
      {...props}
    />
  );
}
