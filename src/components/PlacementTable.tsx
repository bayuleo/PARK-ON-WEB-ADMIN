"use client";

import { Table, Tag, Typography } from "antd";
import type { TableColumnsType } from "antd";
import Link from "next/link";
import { useMemo } from "react";
import { useEmployees, useLocations, type Placement } from "@/lib/queries";
import { PLACEMENT_STATE, periodLabel, placementState, shiftLabel } from "@/lib/staff";

/** Tabel penempatan. Kolom petugas/lokasi bisa disembunyikan saat sudah jelas dari halaman. */
export function PlacementTable({
  data,
  loading,
  hideEmployee,
  hideLocation,
}: {
  data: Placement[];
  loading?: boolean;
  hideEmployee?: boolean;
  hideLocation?: boolean;
}) {
  const employees = useEmployees(!hideEmployee);
  const locations = useLocations();
  const empById = useMemo(() => new Map((employees.data ?? []).map((e) => [e.id, e])), [employees.data]);
  const locById = useMemo(() => new Map((locations.data ?? []).map((l) => [l.id, l])), [locations.data]);

  const columns: TableColumnsType<Placement> = [
    ...(!hideEmployee
      ? [
          {
            title: "Petugas",
            key: "employee",
            sorter: (a: Placement, b: Placement) =>
              (empById.get(a.employee_id)?.full_name ?? "").localeCompare(empById.get(b.employee_id)?.full_name ?? ""),
            render: (_: unknown, p: Placement) => (
              <Link href={`/pegawai/${p.employee_id}`}>{empById.get(p.employee_id)?.full_name ?? "…"}</Link>
            ),
          },
        ]
      : []),
    ...(!hideLocation
      ? [
          {
            title: "Lokasi",
            key: "location",
            render: (_: unknown, p: Placement) => {
              const l = locById.get(p.location_id);
              return l ? (
                <Link href={`/lokasi/${l.id}`}>
                  {l.name}{" "}
                  <Typography.Text type="secondary" className="mono" style={{ fontSize: 12 }}>
                    {l.code}
                  </Typography.Text>
                </Link>
              ) : (
                "…"
              );
            },
          },
        ]
      : []),
    { title: "Shift", key: "shift", width: 170, render: (_, p) => shiftLabel(p) },
    { title: "Periode", key: "period", width: 240, render: (_, p) => periodLabel(p) },
    {
      title: "Status",
      key: "state",
      width: 120,
      render: (_, p) => {
        const s = PLACEMENT_STATE[placementState(p)];
        return <Tag color={s.color}>{s.label}</Tag>;
      },
    },
  ];

  return (
    <Table<Placement>
      rowKey="id"
      size="middle"
      columns={columns}
      dataSource={data}
      loading={loading}
      scroll={{ x: 640 }}
      pagination={{ pageSize: 20, hideOnSinglePage: true, showTotal: (t) => `${t} penempatan` }}
      locale={{ emptyText: "Belum ada penempatan." }}
    />
  );
}
