"use client";

import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Flex, Input, Select, Table, Tag, Tooltip, Typography } from "antd";
import type { TableColumnsType } from "antd";
import dayjs from "dayjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { useTariffs } from "@/lib/queries";
import {
  MOMENT_LABEL,
  SCHEME_META,
  SCHEMES,
  VEHICLE_LABEL,
  VEHICLE_TYPES,
  VERSION_STATUS,
  tariffSummary,
  versionStatus,
  type Scheme,
  type TariffPlan,
  type VehicleType,
} from "@/lib/tariff";
import { useCan } from "@/lib/useCan";

export default function TariffsPage() {
  const router = useRouter();
  const canWrite = useCan("masterWrite");
  const tariffs = useTariffs();
  const [q, setQ] = useState("");
  const [vehicle, setVehicle] = useState<VehicleType>();
  const [scheme, setScheme] = useState<Scheme>();

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (tariffs.data ?? []).filter(
      (t) =>
        (!s || t.code!.toLowerCase().includes(s) || t.name.toLowerCase().includes(s)) &&
        (!vehicle || t.vehicle_type === vehicle) &&
        (!scheme || t.scheme === scheme),
    );
  }, [tariffs.data, q, vehicle, scheme]);

  const columns: TableColumnsType<TariffPlan> = [
    {
      title: "Kode",
      dataIndex: "code",
      width: 170,
      sorter: (a, b) => a.code!.localeCompare(b.code!),
      defaultSortOrder: "ascend",
      render: (c: string) => (
        <Link href={`/tarif/${encodeURIComponent(c)}`} className="mono">
          {c}
        </Link>
      ),
    },
    { title: "Nama", dataIndex: "name" },
    { title: "Kendaraan", dataIndex: "vehicle_type", width: 100, render: (v: VehicleType) => VEHICLE_LABEL[v] },
    {
      title: "Skema dan nominal",
      key: "summary",
      render: (_, t) => (
        <div>
          <Typography.Text>{SCHEME_META[t.scheme].label}</Typography.Text>
          <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>
            {tariffSummary(t)}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: "Dipotong",
      dataIndex: "charge_moment",
      width: 130,
      responsive: ["lg"],
      render: (m: keyof typeof MOMENT_LABEL) => MOMENT_LABEL[m],
    },
    {
      title: "Versi terbaru",
      key: "version",
      width: 190,
      render: (_, t) => {
        const st = VERSION_STATUS[versionStatus(t)];
        return (
          <div>
            <span>v{t.version}</span> <Tag color={st.color}>{st.label}</Tag>
            <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>
              {versionStatus(t) === "scheduled" ? "mulai " : "sejak "}
              {dayjs(t.valid_from).format("D MMM YYYY HH:mm")}
            </Typography.Text>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Tarif"
        subtitle="Tarif berversi: perubahan dibuat sebagai versi baru, versi lama tetap tersimpan untuk sesi yang sudah terjadi."
        extra={
          canWrite && (
            <Link href="/tarif/baru">
              <Button type="primary" icon={<PlusOutlined />}>
                Tarif baru
              </Button>
            </Link>
          )
        }
      />
      <Card styles={{ body: { padding: 0 } }}>
        <Flex gap={8} wrap style={{ padding: 16 }}>
          <Input.Search
            placeholder="Cari kode atau nama"
            allowClear
            style={{ width: 260 }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select
            allowClear
            placeholder="Semua kendaraan"
            style={{ width: 160 }}
            value={vehicle}
            onChange={setVehicle}
            options={VEHICLE_TYPES.map((t) => ({ value: t, label: VEHICLE_LABEL[t] }))}
          />
          <Select
            allowClear
            placeholder="Semua skema"
            style={{ width: 190 }}
            value={scheme}
            onChange={setScheme}
            options={SCHEMES.map((s) => ({ value: s, label: SCHEME_META[s].label }))}
          />
          <div style={{ flex: 1 }} />
          <Tooltip title="Muat ulang">
            <Button icon={<ReloadOutlined />} onClick={() => tariffs.refetch()} loading={tariffs.isFetching} />
          </Tooltip>
        </Flex>
        {tariffs.isError ? (
          <Alert type="error" showIcon style={{ margin: 16 }} message={tariffs.error.message} />
        ) : (
          <Table<TariffPlan>
            rowKey="code"
            columns={columns}
            dataSource={rows}
            loading={tariffs.isPending}
            scroll={{ x: 820 }}
            pagination={{ pageSize: 20, showTotal: (t) => `${t} tarif` }}
            onRow={(t) => ({
              onClick: () => router.push(`/tarif/${encodeURIComponent(t.code!)}`),
              style: { cursor: "pointer" },
            })}
            locale={{ emptyText: tariffs.data?.length ? "Tidak ada tarif yang cocok." : "Belum ada tarif." }}
          />
        )}
      </Card>
    </>
  );
}
