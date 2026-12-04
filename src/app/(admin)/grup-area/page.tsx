"use client";

import { PlusOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Table, Typography } from "antd";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AreaGroupModal } from "@/components/AreaGroupModal";
import { PageHeader } from "@/components/PageHeader";
import { useAreaGroups, useLocations, type AreaGroup } from "@/lib/queries";
import { useCan } from "@/lib/useCan";

export default function AreaGroupsPage() {
  const canWrite = useCan("masterWrite");
  const groups = useAreaGroups();
  const locations = useLocations();
  const [open, setOpen] = useState(false);

  const countByGroup = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of locations.data ?? []) if (l.area_group_id) m.set(l.area_group_id, (m.get(l.area_group_id) ?? 0) + 1);
    return m;
  }, [locations.data]);

  return (
    <>
      <PageHeader
        title="Grup area"
        subtitle="Pengelompokan lokasi per wilayah. Ubah dan hapus grup belum tersedia di backend."
        extra={
          canWrite && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
              Tambah grup
            </Button>
          )
        }
      />
      <Card styles={{ body: { padding: 0 } }}>
        {groups.isError ? (
          <Alert type="error" showIcon style={{ margin: 16 }} message={groups.error.message} />
        ) : (
          <Table<AreaGroup>
            rowKey="id"
            loading={groups.isPending}
            dataSource={groups.data}
            pagination={false}
            locale={{ emptyText: "Belum ada grup area." }}
            columns={[
              {
                title: "Kode",
                dataIndex: "code",
                width: 220,
                sorter: (a, b) => a.code.localeCompare(b.code),
                defaultSortOrder: "ascend",
                render: (v: string) => <span className="mono">{v}</span>,
              },
              { title: "Nama", dataIndex: "name" },
              {
                title: "Lokasi",
                key: "count",
                width: 120,
                align: "right",
                render: (_, g) => {
                  const n = countByGroup.get(g.id!) ?? 0;
                  return n ? (
                    <Link href="/lokasi">{n} lokasi</Link>
                  ) : (
                    <Typography.Text type="secondary">0</Typography.Text>
                  );
                },
              },
            ]}
          />
        )}
      </Card>
      <AreaGroupModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
