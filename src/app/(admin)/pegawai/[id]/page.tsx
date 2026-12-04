"use client";

import { PlusOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Descriptions, Result, Skeleton, Tag } from "antd";
import dayjs from "dayjs";
import Link from "next/link";
import { use, useState } from "react";
import { NoAccess } from "@/components/NoAccess";
import { PageHeader } from "@/components/PageHeader";
import { PlacementModal } from "@/components/PlacementModal";
import { PlacementTable } from "@/components/PlacementTable";
import { formatPhone } from "@/lib/phone";
import { useEmployees, usePlacements } from "@/lib/queries";
import { EMPLOYEE_STATUS, POSITION_LABEL, POSITION_LOGIN } from "@/lib/staff";
import { useCan } from "@/lib/useCan";

export default function EmployeeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const canRead = useCan("staffRead");
  const canWrite = useCan("staffWrite");
  // Backend belum punya GET /employees/{id}; ambil dari daftar (di-cache).
  const employees = useEmployees(canRead);
  const placements = usePlacements(id, canRead);
  const [open, setOpen] = useState(false);

  if (!canRead) return <NoAccess what="data pegawai" />;
  if (employees.isPending) return <Skeleton active paragraph={{ rows: 8 }} />;
  if (employees.isError) return <Alert type="error" showIcon message={employees.error.message} />;

  const e = employees.data.find((x) => x.id === id);
  if (!e) {
    return (
      <Result
        status="404"
        title="Pegawai tidak ditemukan"
        extra={
          <Link href="/pegawai">
            <Button type="primary">Kembali ke daftar</Button>
          </Link>
        }
      />
    );
  }
  const st = EMPLOYEE_STATUS[e.status!];

  return (
    <>
      <PageHeader
        title={
          <>
            {e.full_name} <Tag color={st.color}>{st.label}</Tag>
          </>
        }
        subtitle={POSITION_LABEL[e.position!]}
        crumbs={[{ title: "Pegawai", href: "/pegawai" }, { title: e.full_name! }]}
      />
      <Card title="Data pegawai" style={{ marginBottom: 20 }}>
        <Descriptions
          column={{ xs: 1, md: 2 }}
          items={[
            { key: "pos", label: "Jabatan", children: POSITION_LABEL[e.position!] },
            { key: "phone", label: "Nomor HP", children: formatPhone(e.phone) },
            { key: "joined", label: "Bergabung", children: e.joined_on ? dayjs(e.joined_on).format("D MMMM YYYY") : "—" },
            {
              key: "login",
              label: "Akun login",
              children: e.has_login ? `Ada (${POSITION_LOGIN[e.position!]})` : "Tidak ada",
            },
          ]}
        />
        <Alert
          type="info"
          showIcon
          style={{ marginTop: 12 }}
          message="Ubah data, ganti status, dan reset password pegawai belum tersedia di backend."
        />
      </Card>
      <Card
        title="Penempatan"
        styles={{ body: { padding: 0 } }}
        extra={
          canWrite && (
            <Button icon={<PlusOutlined />} onClick={() => setOpen(true)}>
              Tempatkan
            </Button>
          )
        }
      >
        {placements.isError ? (
          <Alert type="error" showIcon style={{ margin: 16 }} message={placements.error.message} />
        ) : (
          <PlacementTable data={placements.data ?? []} loading={placements.isPending} hideEmployee />
        )}
      </Card>
      <PlacementModal open={open} onClose={() => setOpen(false)} employeeId={id} />
    </>
  );
}
