"use client";

import { EnvironmentOutlined, PlusOutlined, ReloadOutlined, WarningOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Flex, Input, Select, Table, Tag, Tooltip, Typography } from "antd";
import type { TableColumnsType } from "antd";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { hasCoordinates, KIND_SHORT, STATUS_META } from "@/lib/location";
import { useAreaGroups, useLocations, type Location } from "@/lib/queries";
import { useCan } from "@/lib/useCan";

type Filter = { q: string; status?: Location["status"]; kind?: Location["kind"]; group?: string; noCoord: boolean };

export default function LocationsPage() {
  const router = useRouter();
  const canWrite = useCan("masterWrite");
  const locations = useLocations();
  const groups = useAreaGroups();
  const [f, setF] = useState<Filter>({ q: "", noCoord: false });

  const groupById = useMemo(
    () => new Map((groups.data ?? []).map((g) => [g.id, g])),
    [groups.data],
  );

  const all = useMemo(() => locations.data ?? [], [locations.data]);
  const missingCoords = all.filter((l) => !hasCoordinates(l)).length;

  const rows = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return all.filter(
      (l) =>
        (!q || l.code.toLowerCase().includes(q) || l.name.toLowerCase().includes(q)) &&
        (!f.status || l.status === f.status) &&
        (!f.kind || l.kind === f.kind) &&
        (!f.group || (f.group === "__none" ? !l.area_group_id : l.area_group_id === f.group)) &&
        (!f.noCoord || !hasCoordinates(l)),
    );
  }, [all, f]);

  const columns: TableColumnsType<Location> = [
    {
      title: "Kode",
      dataIndex: "code",
      width: 170,
      sorter: (a, b) => a.code.localeCompare(b.code),
      render: (v: string, l) => (
        <Link href={`/lokasi/${l.id}`} className="mono">
          {v}
        </Link>
      ),
    },
    {
      title: "Nama",
      dataIndex: "name",
      sorter: (a, b) => a.name.localeCompare(b.name),
      defaultSortOrder: "ascend",
    },
    {
      title: "Jenis",
      dataIndex: "kind",
      width: 100,
      render: (k: Location["kind"]) => KIND_SHORT[k],
    },
    {
      title: "Grup area",
      dataIndex: "area_group_id",
      width: 160,
      responsive: ["lg"],
      render: (id: string | null) => {
        const g = id ? groupById.get(id) : undefined;
        return g ? <Tooltip title={g.name}>{g.code}</Tooltip> : <Typography.Text type="secondary">—</Typography.Text>;
      },
    },
    {
      title: "Kapasitas",
      key: "cap",
      width: 140,
      responsive: ["md"],
      render: (_, l) => (
        <Typography.Text>
          {l.capacity_2w ?? 0} motor · {l.capacity_4w ?? 0} mobil
        </Typography.Text>
      ),
    },
    {
      title: "Titik",
      key: "coord",
      width: 120,
      render: (_, l) =>
        hasCoordinates(l) ? (
          <Tooltip title={`${l.lat}, ${l.lng}`}>
            <Tag icon={<EnvironmentOutlined />} color="green" bordered={false}>
              {l.geofence_m} m
            </Tag>
          </Tooltip>
        ) : (
          <Tooltip title="Presensi jukir ditolak sampai titik diisi">
            <Tag icon={<WarningOutlined />} color="warning" bordered={false}>
              Belum ada
            </Tag>
          </Tooltip>
        ),
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 110,
      render: (s: Location["status"]) => <Tag color={STATUS_META[s].color}>{STATUS_META[s].label}</Tag>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Lokasi parkir"
        subtitle="Titik parkir tepi jalan, kantong, dan gedung yang dikelola tenant."
        extra={
          canWrite && (
            <Link href="/lokasi/baru">
              <Button type="primary" icon={<PlusOutlined />}>
                Tambah lokasi
              </Button>
            </Link>
          )
        }
      />

      {missingCoords > 0 && !f.noCoord && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={`${missingCoords} lokasi belum punya titik koordinat, jadi jukir tidak bisa presensi di sana.`}
          action={
            <Button size="small" onClick={() => setF({ ...f, noCoord: true })}>
              Tampilkan
            </Button>
          }
        />
      )}

      <Card styles={{ body: { padding: 0 } }}>
        <Flex gap={8} wrap style={{ padding: 16 }}>
          <Input.Search
            placeholder="Cari kode atau nama"
            allowClear
            style={{ width: 260 }}
            value={f.q}
            onChange={(e) => setF({ ...f, q: e.target.value })}
          />
          <Select
            allowClear
            placeholder="Semua jenis"
            style={{ width: 140 }}
            value={f.kind}
            onChange={(kind) => setF({ ...f, kind })}
            options={(Object.keys(KIND_SHORT) as Location["kind"][]).map((k) => ({ value: k, label: KIND_SHORT[k] }))}
          />
          <Select
            allowClear
            placeholder="Semua grup"
            style={{ width: 180 }}
            value={f.group}
            onChange={(group) => setF({ ...f, group })}
            options={[
              { value: "__none", label: "Tanpa grup" },
              ...(groups.data ?? []).map((g) => ({ value: g.id!, label: g.code })),
            ]}
          />
          <Select
            allowClear
            placeholder="Semua status"
            style={{ width: 140 }}
            value={f.status}
            onChange={(status) => setF({ ...f, status })}
            options={(Object.keys(STATUS_META) as Location["status"][]).map((s) => ({
              value: s,
              label: STATUS_META[s].label,
            }))}
          />
          {f.noCoord && (
            <Tag closable color="warning" onClose={() => setF({ ...f, noCoord: false })} style={{ alignSelf: "center" }}>
              Hanya tanpa titik
            </Tag>
          )}
          <div style={{ flex: 1 }} />
          <Tooltip title="Muat ulang">
            <Button icon={<ReloadOutlined />} onClick={() => locations.refetch()} loading={locations.isFetching} />
          </Tooltip>
        </Flex>

        {locations.isError ? (
          <Alert type="error" showIcon style={{ margin: 16 }} message={locations.error.message} />
        ) : (
          <Table<Location>
            rowKey="id"
            columns={columns}
            dataSource={rows}
            loading={locations.isPending}
            size="middle"
            scroll={{ x: 760 }}
            pagination={{ pageSize: 20, showSizeChanger: true, showTotal: (t) => `${t} lokasi` }}
            onRow={(l) => ({ onClick: () => router.push(`/lokasi/${l.id}`), style: { cursor: "pointer" } })}
            locale={{
              emptyText:
                all.length === 0 && !locations.isPending
                  ? "Belum ada lokasi. Tambahkan lokasi pertama."
                  : "Tidak ada lokasi yang cocok dengan filter.",
            }}
          />
        )}
      </Card>
    </>
  );
}
