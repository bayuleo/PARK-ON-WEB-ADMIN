"use client";

import { Alert, Table, Tag, Typography } from "antd";
import { durationLabel, rupiah, type Scheme } from "@/lib/tariff";
import { previewFee, type PreviewRules } from "@/lib/tariff-preview";

const SAMPLES = [3, 15, 60, 61, 150, 300, 720, 1500];

/** Contoh biaya untuk beberapa durasi, dihitung di browser dari isi form. */
export function TariffPreview({ rules, periodMinutes }: { rules: PreviewRules; periodMinutes?: number | null }) {
  const scheme = rules.scheme as Scheme;
  if (scheme === "progressive" && rules.next_hour_amount == null) {
    return <Alert type="info" showIcon message="Isi tarif per jam berikutnya untuk melihat contoh biaya." />;
  }
  if (scheme === "lost_ticket") {
    return (
      <Typography.Paragraph>
        Denda dikenakan <b>{rupiah(rules.base_amount)}</b> saat karcis hilang, tanpa melihat durasi.
      </Typography.Paragraph>
    );
  }

  const rows = SAMPLES.filter((m) => scheme === "progressive" || m <= 300).map((m) => ({
    minutes: m,
    q: previewFee(rules, m)!,
  }));

  return (
    <>
      {(scheme === "period" || scheme === "ticket_qr") && (
        <Typography.Paragraph type="secondary">
          Sekali bayar {rupiah(rules.base_amount)}, berlaku {durationLabel(periodMinutes)} sejak pembayaran
          {scheme === "period" ? ", termasuk di lokasi lain" : ""}.
        </Typography.Paragraph>
      )}
      <Table
        size="small"
        pagination={false}
        rowKey="minutes"
        dataSource={rows}
        columns={[
          { title: "Lama parkir", dataIndex: "minutes", render: (m: number) => durationLabel(m) },
          {
            title: "Biaya",
            key: "amount",
            align: "right",
            render: (_, r) => (
              <span>
                {r.q.graceApplied && (
                  <Tag color="green" bordered={false}>
                    toleransi
                  </Tag>
                )}
                {r.q.capped && (
                  <Tag color="orange" bordered={false}>
                    batas harian
                  </Tag>
                )}
                <b>{rupiah(r.q.amount)}</b>
              </span>
            ),
          },
        ]}
      />
      <Typography.Text type="secondary" style={{ fontSize: 12, display: "block", marginTop: 8 }}>
        Pratinjau. Biaya resmi dihitung server; cek lewat simulasi di halaman lokasi.
      </Typography.Text>
    </>
  );
}
