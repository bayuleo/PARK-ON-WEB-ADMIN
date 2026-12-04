"use client";

import { DownloadOutlined, LeftOutlined, ReloadOutlined, RightOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Col, DatePicker, Flex, Row, Statistic, Table, Tag, Tooltip, Typography } from "antd";
import type { TableColumnsType } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import Link from "next/link";
import { useMemo, useState } from "react";
import { NoAccess } from "@/components/NoAccess";
import { PageHeader } from "@/components/PageHeader";
import { downloadCsv } from "@/lib/csv";
import {
  useAttendance,
  useEmployees,
  useLocations,
  usePlacements,
  type AttendanceRow,
  type Placement,
} from "@/lib/queries";
import { placementActiveOn, shiftLabel } from "@/lib/staff";
import { useCan } from "@/lib/useCan";

const hm = (s?: string | null) => (s ? dayjs(s).format("HH:mm") : "—");

function durationText(a: AttendanceRow, now: Dayjs): string {
  const end = a.clock_out_at ? dayjs(a.clock_out_at) : now;
  const min = Math.max(end.diff(dayjs(a.clock_in_at), "minute"), 0);
  return `${Math.floor(min / 60)} j ${min % 60} m`;
}

export default function AttendancePage() {
  const canRead = useCan("attendanceRead");
  // Daftar "belum presensi" butuh data pegawai + penempatan, yang tidak boleh dibaca Keuangan.
  const canStaff = useCan("staffRead");
  const [date, setDate] = useState<Dayjs>(dayjs());
  const d = date.format("YYYY-MM-DD");
  const isFuture = date.isAfter(dayjs(), "day");
  const attendance = useAttendance(d);
  const locations = useLocations();
  const placements = usePlacements(undefined, canStaff);
  const employees = useEmployees(canStaff);
  const locById = useMemo(() => new Map((locations.data ?? []).map((l) => [l.id, l])), [locations.data]);
  const empById = useMemo(() => new Map((employees.data ?? []).map((e) => [e.id, e])), [employees.data]);

  const rows = useMemo(() => attendance.data ?? [], [attendance.data]);
  const now = dayjs();
  const onDuty = rows.filter((a) => !a.clock_out_at).length;
  const autoClosed = rows.filter((a) => a.auto_closed).length;
  const outside = rows.filter((a) => !a.within_radius).length;

  // Penempatan petugas lapangan pada tanggal ini tanpa catatan presensi di lokasi itu.
  const absent = useMemo(() => {
    if (!canStaff || !placements.data || isFuture) return [];
    const present = new Set(rows.map((a) => `${a.employee_id}|${a.location_id}`));
    return placements.data.filter((p) => {
      const e = empById.get(p.employee_id);
      return (
        placementActiveOn(p, d) &&
        e?.status === "active" &&
        (e.position === "jukir" || e.position === "valet") &&
        !present.has(`${p.employee_id}|${p.location_id}`)
      );
    });
  }, [canStaff, placements.data, isFuture, rows, empById, d]);

  if (!canRead) return <NoAccess what="rekap presensi" />;

  const locLabel = (id?: string) => {
    const l = id ? locById.get(id) : undefined;
    return l ? <Link href={`/lokasi/${l.id}`}>{l.name}</Link> : "…";
  };

  const columns: TableColumnsType<AttendanceRow> = [
    {
      title: "Petugas",
      dataIndex: "employee_name",
      sorter: (a, b) => a.employee_name!.localeCompare(b.employee_name!),
      render: (n: string, a) => (canStaff ? <Link href={`/pegawai/${a.employee_id}`}>{n}</Link> : n),
    },
    { title: "Lokasi", dataIndex: "location_id", render: locLabel },
    { title: "Masuk", dataIndex: "clock_in_at", width: 90, sorter: (a, b) => a.clock_in_at!.localeCompare(b.clock_in_at!), defaultSortOrder: "ascend", render: hm },
    {
      title: "Keluar",
      dataIndex: "clock_out_at",
      width: 130,
      render: (v: string | null, a) =>
        v ? (
          <span>
            {hm(v)}
            {!dayjs(v).isSame(dayjs(a.clock_in_at), "day") && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {" "}
                (+1)
              </Typography.Text>
            )}
          </span>
        ) : (
          <Tag color="processing">Bertugas</Tag>
        ),
    },
    { title: "Durasi", key: "dur", width: 100, render: (_, a) => durationText(a, now) },
    {
      title: "Jarak masuk",
      dataIndex: "distance_m",
      width: 120,
      responsive: ["md"],
      render: (m: number | null, a) => {
        const r = locById.get(a.location_id)?.geofence_m;
        return m == null ? "—" : (
          <Tooltip title={r ? `Radius lokasi ${r} m` : undefined}>
            <span>{m} m</span>
          </Tooltip>
        );
      },
    },
    {
      title: "Catatan",
      key: "notes",
      width: 200,
      render: (_, a) => (
        <>
          {!a.within_radius && <Tag color="orange">Masuk di luar radius</Tag>}
          {a.auto_closed && (
            <Tooltip title="Petugas lupa clock-out; ditutup sistem">
              <Tag color="red">Ditutup otomatis</Tag>
            </Tooltip>
          )}
        </>
      ),
    },
  ];

  const exportCsv = () =>
    downloadCsv(
      `presensi-${d}.csv`,
      ["Tanggal", "Petugas", "Kode lokasi", "Lokasi", "Masuk", "Keluar", "Jarak masuk (m)", "Di dalam radius", "Ditutup otomatis"],
      rows.map((a) => {
        const l = locById.get(a.location_id);
        return [
          d,
          a.employee_name,
          l?.code,
          l?.name,
          a.clock_in_at ? dayjs(a.clock_in_at).format("YYYY-MM-DD HH:mm") : "",
          a.clock_out_at ? dayjs(a.clock_out_at).format("YYYY-MM-DD HH:mm") : "",
          a.distance_m,
          a.within_radius ? "ya" : "tidak",
          a.auto_closed ? "ya" : "tidak",
        ];
      }),
    );

  return (
    <>
      <PageHeader
        title="Presensi"
        subtitle="Rekap clock-in jukir per tanggal (zona waktu tenant). Diperbarui otomatis tiap menit."
        extra={
          <Button icon={<DownloadOutlined />} onClick={exportCsv} disabled={!rows.length}>
            Unduh CSV
          </Button>
        }
      />
      <Flex gap={8} align="center" style={{ marginBottom: 16 }}>
        <Button icon={<LeftOutlined />} aria-label="Hari sebelumnya" onClick={() => setDate(date.subtract(1, "day"))} />
        <DatePicker value={date} onChange={(x) => x && setDate(x)} format="dddd, D MMM YYYY" allowClear={false} />
        <Button
          icon={<RightOutlined />}
          aria-label="Hari berikutnya"
          disabled={!date.isBefore(dayjs(), "day")}
          onClick={() => setDate(date.add(1, "day"))}
        />
        {!date.isSame(dayjs(), "day") && <Button onClick={() => setDate(dayjs())}>Hari ini</Button>}
        <div style={{ flex: 1 }} />
        <Tooltip title="Muat ulang">
          <Button icon={<ReloadOutlined />} onClick={() => attendance.refetch()} loading={attendance.isFetching} />
        </Tooltip>
      </Flex>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}>
          <Card loading={attendance.isPending}>
            <Statistic title="Hadir" value={new Set(rows.map((a) => a.employee_id)).size} suffix="petugas" />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card loading={attendance.isPending}>
            <Statistic title="Masih bertugas" value={onDuty} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card loading={attendance.isPending || (canStaff && placements.isPending)}>
            <Statistic
              title="Belum presensi"
              value={canStaff ? absent.length : "—"}
              valueStyle={absent.length ? { color: "#d48806" } : undefined}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card loading={attendance.isPending}>
            <Statistic
              title="Ditutup otomatis / luar radius"
              value={`${autoClosed} / ${outside}`}
              valueStyle={autoClosed || outside ? { color: "#cf1322" } : undefined}
            />
          </Card>
        </Col>
      </Row>

      <Card title="Catatan presensi" styles={{ body: { padding: 0 } }} style={{ marginBottom: 20 }}>
        {attendance.isError ? (
          <Alert type="error" showIcon style={{ margin: 16 }} message={attendance.error.message} />
        ) : (
          <Table<AttendanceRow>
            rowKey="id"
            columns={columns}
            dataSource={rows}
            loading={attendance.isPending}
            scroll={{ x: 820 }}
            pagination={{ pageSize: 50, hideOnSinglePage: true }}
            locale={{ emptyText: isFuture ? "Tanggal ini belum terjadi." : "Belum ada presensi pada tanggal ini." }}
          />
        )}
      </Card>

      {canStaff && !isFuture && (
        <Card
          title="Ditempatkan tetapi belum presensi"
          styles={{ body: { padding: 0 } }}
          extra={
            date.isSame(dayjs(), "day") && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Termasuk shift yang belum dimulai
              </Typography.Text>
            )
          }
        >
          <Table<Placement>
            rowKey="id"
            size="small"
            dataSource={absent}
            loading={placements.isPending || employees.isPending}
            pagination={{ pageSize: 20, hideOnSinglePage: true }}
            locale={{ emptyText: "Semua petugas yang ditempatkan sudah presensi." }}
            columns={[
              {
                title: "Petugas",
                key: "emp",
                render: (_, p) => <Link href={`/pegawai/${p.employee_id}`}>{empById.get(p.employee_id)?.full_name}</Link>,
              },
              { title: "Lokasi", dataIndex: "location_id", render: locLabel },
              { title: "Shift", key: "shift", width: 170, render: (_, p) => shiftLabel(p) },
            ]}
          />
        </Card>
      )}
    </>
  );
}
