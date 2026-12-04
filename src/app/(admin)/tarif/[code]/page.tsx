"use client";

import { PlusOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Result, Skeleton, Space, Table, Tag, Typography } from "antd";
import dayjs from "dayjs";
import Link from "next/link";
import { use } from "react";
import { ApiError } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { TariffDetails } from "@/components/TariffDetails";
import { useTariffVersions } from "@/lib/queries";
import {
  SCHEME_META,
  VEHICLE_LABEL,
  VERSION_STATUS,
  tariffSummary,
  versionStatus,
  type TariffPlan,
} from "@/lib/tariff";
import { useCan } from "@/lib/useCan";

const dt = (s?: string | null) => (s ? dayjs(s).format("D MMM YYYY HH:mm") : "—");

export default function TariffDetailPage({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent(use(params).code);
  const versions = useTariffVersions(code);
  const canWrite = useCan("masterWrite");

  if (versions.isPending) return <Skeleton active paragraph={{ rows: 10 }} />;
  if (versions.isError) {
    const notFound = versions.error instanceof ApiError && versions.error.status === 404;
    return notFound ? (
      <Result
        status="404"
        title={`Tarif ${code} tidak ditemukan`}
        extra={
          <Link href="/tarif">
            <Button type="primary">Kembali ke daftar</Button>
          </Link>
        }
      />
    ) : (
      <Alert type="error" showIcon message={versions.error.message} />
    );
  }

  const list = versions.data;
  const latest = list[0];
  const active = list.find((v) => versionStatus(v) === "active");
  const scheduled = list.filter((v) => versionStatus(v) === "scheduled");

  return (
    <>
      <PageHeader
        title={(active ?? latest).name}
        subtitle={
          <Space size={8}>
            <span className="mono">{latest.code}</span>·<span>{VEHICLE_LABEL[latest.vehicle_type]}</span>·
            <span>{list.length} versi</span>
          </Space>
        }
        crumbs={[{ title: "Tarif", href: "/tarif" }, { title: code }]}
        extra={
          canWrite && (
            <Link href={`/tarif/${encodeURIComponent(code)}/versi-baru`}>
              <Button type="primary" icon={<PlusOutlined />}>
                Versi baru
              </Button>
            </Link>
          )
        }
      />

      {scheduled.length > 0 && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={scheduled
            .slice()
            .reverse()
            .map((s) => `Versi ${s.version} terjadwal mulai ${dt(s.valid_from)}.`)
            .join(" ")}
        />
      )}

      <Card
        title={active ? `Berlaku sekarang: versi ${active.version}` : "Belum ada versi yang berlaku sekarang"}
        style={{ marginBottom: 20 }}
      >
        {active ? (
          <TariffDetails plan={active} />
        ) : (
          <Typography.Text type="secondary">Versi pertama baru berlaku {dt(list[list.length - 1].valid_from)}.</Typography.Text>
        )}
      </Card>

      <Card title="Riwayat versi" styles={{ body: { padding: 0 } }}>
        <Table<TariffPlan>
          rowKey="id"
          dataSource={list}
          pagination={false}
          scroll={{ x: 700 }}
          expandable={{
            expandedRowRender: (p) => <TariffDetails plan={p} column={3} />,
            expandRowByClick: true,
          }}
          columns={[
            { title: "Versi", dataIndex: "version", width: 80, render: (v: number) => <b>v{v}</b> },
            {
              title: "Status",
              key: "status",
              width: 110,
              render: (_, p) => {
                const st = VERSION_STATUS[versionStatus(p)];
                return <Tag color={st.color}>{st.label}</Tag>;
              },
            },
            {
              title: "Tarif",
              key: "summary",
              render: (_, p) => (
                <div>
                  {SCHEME_META[p.scheme].label}
                  <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                    {tariffSummary(p)}
                  </Typography.Text>
                </div>
              ),
            },
            { title: "Mulai", dataIndex: "valid_from", width: 170, render: dt },
            { title: "Berakhir", dataIndex: "valid_to", width: 170, render: dt },
          ]}
        />
      </Card>
    </>
  );
}
