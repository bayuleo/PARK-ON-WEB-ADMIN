"use client";

import { KeyOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Flex, Input, Select, Table, Tag, Tooltip, Typography } from "antd";
import type { TableColumnsType } from "antd";
import dayjs from "dayjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { EmployeeModal } from "@/components/EmployeeModal";
import { NoAccess } from "@/components/NoAccess";
import { PageHeader } from "@/components/PageHeader";
import { formatPhone } from "@/lib/phone";
import { useEmployees, usePlacements, type Employee } from "@/lib/queries";
import { EMPLOYEE_STATUS, POSITION_LABEL, POSITIONS, placementActiveOn, today, type Position } from "@/lib/staff";
import { useCan } from "@/lib/useCan";

export default function EmployeesPage() {
  const router = useRouter();
  const canRead = useCan("staffRead");
  const canWrite = useCan("staffWrite");
  const employees = useEmployees(canRead);
  const placements = usePlacements(undefined, canRead);
  const [q, setQ] = useState("");
  const [position, setPosition] = useState<Position>();
  const [status, setStatus] = useState<string>();
  const [open, setOpen] = useState(false);

  // Jumlah penempatan yang berlaku hari ini per pegawai.
  const placedToday = useMemo(() => {
    const d = today();
    const m = new Map<string, number>();
    for (const p of placements.data ?? []) if (placementActiveOn(p, d)) m.set(p.employee_id, (m.get(p.employee_id) ?? 0) + 1);
    return m;
  }, [placements.data]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const digits = s.replace(/\D/g, "").replace(/^0/, "");
    return (employees.data ?? []).filter(
      (e) =>
        (!s ||
          e.full_name!.toLowerCase().includes(s) ||
          (digits.length >= 3 && (e.phone ?? "").includes(digits))) &&
        (!position || e.position === position) &&
        (!status || e.status === status),
    );
  }, [employees.data, q, position, status]);

  if (!canRead) return <NoAccess what="data pegawai" />;

  const columns: TableColumnsType<Employee> = [
    {
      title: "Nama",
      dataIndex: "full_name",
      sorter: (a, b) => a.full_name!.localeCompare(b.full_name!),
      defaultSortOrder: "ascend",
      render: (v: string, e) => <Link href={`/pegawai/${e.id}`}>{v}</Link>,
    },
    { title: "Jabatan", dataIndex: "position", width: 170, render: (p: Position) => POSITION_LABEL[p] },
    { title: "Nomor HP", dataIndex: "phone", width: 160, render: (p: string | null) => formatPhone(p) },
    {
      title: "Akun",
      dataIndex: "has_login",
      width: 90,
      align: "center",
      render: (v: boolean) =>
        v ? (
          <Tooltip title="Punya akun login">
            <KeyOutlined style={{ color: "#0b6e4f" }} />
          </Tooltip>
        ) : (
          <Typography.Text type="secondary">—</Typography.Text>
        ),
    },
    {
      title: "Ditempatkan hari ini",
      key: "placed",
      width: 170,
      responsive: ["md"],
      render: (_, e) => {
        const n = placedToday.get(e.id!) ?? 0;
        if (e.position === "manager_ops") return <Typography.Text type="secondary">—</Typography.Text>;
        return n ? `${n} lokasi` : <Typography.Text type="warning">Belum</Typography.Text>;
      },
    },
    {
      title: "Bergabung",
      dataIndex: "joined_on",
      width: 130,
      responsive: ["lg"],
      render: (d: string | null) => (d ? dayjs(d).format("D MMM YYYY") : "—"),
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 100,
      render: (s: keyof typeof EMPLOYEE_STATUS) => <Tag color={EMPLOYEE_STATUS[s].color}>{EMPLOYEE_STATUS[s].label}</Tag>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Pegawai"
        subtitle="Petugas lapangan dan staf operasional."
        extra={
          canWrite && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
              Tambah pegawai
            </Button>
          )
        }
      />
      <Card styles={{ body: { padding: 0 } }}>
        <Flex gap={8} wrap style={{ padding: 16 }}>
          <Input.Search
            placeholder="Cari nama atau nomor HP"
            allowClear
            style={{ width: 260 }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select
            allowClear
            placeholder="Semua jabatan"
            style={{ width: 190 }}
            value={position}
            onChange={setPosition}
            options={POSITIONS.map((p) => ({ value: p, label: POSITION_LABEL[p] }))}
          />
          <Select
            allowClear
            placeholder="Semua status"
            style={{ width: 140 }}
            value={status}
            onChange={setStatus}
            options={Object.entries(EMPLOYEE_STATUS).map(([k, v]) => ({ value: k, label: v.label }))}
          />
          <div style={{ flex: 1 }} />
          <Tooltip title="Muat ulang">
            <Button icon={<ReloadOutlined />} onClick={() => employees.refetch()} loading={employees.isFetching} />
          </Tooltip>
        </Flex>
        {employees.isError ? (
          <Alert type="error" showIcon style={{ margin: 16 }} message={employees.error.message} />
        ) : (
          <Table<Employee>
            rowKey="id"
            columns={columns}
            dataSource={rows}
            loading={employees.isPending}
            scroll={{ x: 760 }}
            pagination={{ pageSize: 20, showSizeChanger: true, showTotal: (t) => `${t} pegawai` }}
            onRow={(e) => ({ onClick: () => router.push(`/pegawai/${e.id}`), style: { cursor: "pointer" } })}
            locale={{ emptyText: employees.data?.length ? "Tidak ada pegawai yang cocok." : "Belum ada pegawai." }}
          />
        )}
      </Card>
      <EmployeeModal open={open} onClose={() => setOpen(false)} onCreated={(e) => router.push(`/pegawai/${e.id}`)} />
    </>
  );
}
