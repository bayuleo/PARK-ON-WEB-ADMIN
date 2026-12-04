"use client";

import { ArrowRightOutlined, EnvironmentOutlined, WarningOutlined } from "@ant-design/icons";
import { Alert, Card, Col, List, Row, Statistic, Typography } from "antd";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { hasCoordinates } from "@/lib/location";
import { useAreaGroups, useLocations } from "@/lib/queries";

/**
 * Beranda hanya menampilkan data yang sudah ada di backend (master lokasi).
 * Ringkasan pendapatan, parkir aktif, dan setoran menyusul setelah endpoint-nya ada.
 */
export default function HomePage() {
  const locations = useLocations();
  const groups = useAreaGroups();
  const all = locations.data ?? [];
  const active = all.filter((l) => l.status === "active");
  const noCoord = all.filter((l) => !hasCoordinates(l));
  const cap2 = active.reduce((s, l) => s + (l.capacity_2w ?? 0), 0);
  const cap4 = active.reduce((s, l) => s + (l.capacity_4w ?? 0), 0);

  return (
    <>
      <PageHeader title="Beranda" subtitle="Ringkasan master data tenant." />
      {locations.isError && <Alert type="error" showIcon message={locations.error.message} style={{ marginBottom: 16 }} />}
      <Row gutter={[16, 16]}>
        <Col xs={12} lg={6}>
          <Card loading={locations.isPending}>
            <Statistic title="Lokasi aktif" value={active.length} suffix={`/ ${all.length}`} />
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card loading={groups.isPending}>
            <Statistic title="Grup area" value={groups.data?.length ?? 0} />
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card loading={locations.isPending}>
            <Statistic title="Kapasitas motor (aktif)" value={cap2} groupSeparator="." />
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card loading={locations.isPending}>
            <Statistic title="Kapasitas mobil (aktif)" value={cap4} groupSeparator="." />
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card
            title={
              <span>
                <WarningOutlined style={{ color: "#d48806", marginInlineEnd: 8 }} />
                Lokasi tanpa titik koordinat
              </span>
            }
            loading={locations.isPending}
          >
            {noCoord.length === 0 ? (
              <Typography.Text type="secondary">Semua lokasi sudah punya titik. Presensi bisa berjalan.</Typography.Text>
            ) : (
              <List
                size="small"
                dataSource={noCoord.slice(0, 8)}
                footer={
                  noCoord.length > 8 ? (
                    <Typography.Text type="secondary">dan {noCoord.length - 8} lainnya</Typography.Text>
                  ) : undefined
                }
                renderItem={(l) => (
                  <List.Item actions={[<Link key="set" href={`/lokasi/${l.id}`}>Isi titik <ArrowRightOutlined /></Link>]}>
                    <List.Item.Meta
                      avatar={<EnvironmentOutlined />}
                      title={l.name}
                      description={<span className="mono">{l.code}</span>}
                    />
                  </List.Item>
                )}
              />
            )}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="Menyusul">
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
              Pegawai, penempatan, presensi, perangkat jukir, dan tarif sudah ada di backend dan akan
              ditambahkan berikutnya. Pendapatan, parkir aktif, kartu, dan setoran menunggu endpoint backend.
            </Typography.Paragraph>
          </Card>
        </Col>
      </Row>
    </>
  );
}
