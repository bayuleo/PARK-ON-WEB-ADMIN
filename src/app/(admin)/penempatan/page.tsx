"use client";

import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Alert, Button, Card, DatePicker, Flex, Segmented, Select, Tooltip, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useMemo, useState } from "react";
import { NoAccess } from "@/components/NoAccess";
import { PageHeader } from "@/components/PageHeader";
import { PlacementModal } from "@/components/PlacementModal";
import { PlacementTable } from "@/components/PlacementTable";
import { useEmployees, useLocations, usePlacements } from "@/lib/queries";
import { placementActiveOn, placementState } from "@/lib/staff";
import { useCan } from "@/lib/useCan";

type View = "on" | "upcoming" | "all";

export default function PlacementsPage() {
  const canRead = useCan("staffRead");
  const canWrite = useCan("staffWrite");
  const placements = usePlacements(undefined, canRead);
  const employees = useEmployees(canRead);
  const locations = useLocations();
  const [view, setView] = useState<View>("on");
  const [date, setDate] = useState<Dayjs>(dayjs());
  const [loc, setLoc] = useState<string>();
  const [emp, setEmp] = useState<string>();
  const [open, setOpen] = useState(false);

  const rows = useMemo(() => {
    const d = date.format("YYYY-MM-DD");
    return (placements.data ?? []).filter(
      (p) =>
        (view === "all" ||
          (view === "on" && placementActiveOn(p, d)) ||
          (view === "upcoming" && placementState(p) === "upcoming")) &&
        (!loc || p.location_id === loc) &&
        (!emp || p.employee_id === emp),
    );
  }, [placements.data, view, date, loc, emp]);

  // Lokasi aktif yang tidak punya petugas pada tanggal terpilih.
  const unstaffed = useMemo(() => {
    if (view !== "on" || !placements.data || !locations.data) return [];
    const d = date.format("YYYY-MM-DD");
    const staffed = new Set(placements.data.filter((p) => placementActiveOn(p, d)).map((p) => p.location_id));
    return locations.data.filter((l) => l.status === "active" && !staffed.has(l.id!));
  }, [view, date, placements.data, locations.data]);

  if (!canRead) return <NoAccess what="penempatan" />;

  return (
    <>
      <PageHeader
        title="Penempatan"
        subtitle="Petugas di lokasi dan jam shift. Presensi jukir hanya diterima di lokasi tempat ia ditempatkan."
        extra={
          canWrite && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
              Tempatkan petugas
            </Button>
          )
        }
      />
      {unstaffed.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={`${unstaffed.length} lokasi aktif belum punya petugas pada ${date.format("D MMM YYYY")}`}
          description={
            <Typography.Text type="secondary">
              {unstaffed
                .slice(0, 6)
                .map((l) => l.name)
                .join(", ")}
              {unstaffed.length > 6 ? `, dan ${unstaffed.length - 6} lainnya` : ""}
            </Typography.Text>
          }
        />
      )}
      <Card styles={{ body: { padding: 0 } }}>
        <Flex gap={8} wrap align="center" style={{ padding: 16 }}>
          <Segmented<View>
            value={view}
            onChange={setView}
            options={[
              { value: "on", label: "Berlaku pada" },
              { value: "upcoming", label: "Akan datang" },
              { value: "all", label: "Semua" },
            ]}
          />
          {view === "on" && (
            <DatePicker value={date} onChange={(d) => d && setDate(d)} format="D MMM YYYY" allowClear={false} />
          )}
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Semua lokasi"
            style={{ width: 220 }}
            value={loc}
            onChange={setLoc}
            options={(locations.data ?? []).map((l) => ({ value: l.id!, label: `${l.code} — ${l.name}` }))}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Semua petugas"
            style={{ width: 200 }}
            value={emp}
            onChange={setEmp}
            options={(employees.data ?? []).map((e) => ({ value: e.id!, label: e.full_name! }))}
          />
          <div style={{ flex: 1 }} />
          <Tooltip title="Muat ulang">
            <Button icon={<ReloadOutlined />} onClick={() => placements.refetch()} loading={placements.isFetching} />
          </Tooltip>
        </Flex>
        {placements.isError ? (
          <Alert type="error" showIcon style={{ margin: 16 }} message={placements.error.message} />
        ) : (
          <PlacementTable data={rows} loading={placements.isPending} />
        )}
      </Card>
      <PlacementModal open={open} onClose={() => setOpen(false)} locationId={loc} employeeId={emp} />
    </>
  );
}
