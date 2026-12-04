"use client";

import { Alert, App, Button, Result, Skeleton, Tag } from "antd";
import Link from "next/link";
import { use } from "react";
import { ApiError } from "@/api/client";
import { LocationForm } from "@/components/LocationForm";
import { PageHeader } from "@/components/PageHeader";
import { STATUS_META } from "@/lib/location";
import { useLocation, useUpdateLocation } from "@/lib/queries";
import { useCan } from "@/lib/useCan";

export default function LocationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { message } = App.useApp();
  const loc = useLocation(id);
  const update = useUpdateLocation(id);
  const canWrite = useCan("masterWrite");

  if (loc.isPending) return <Skeleton active paragraph={{ rows: 10 }} />;
  if (loc.isError) {
    const notFound = loc.error instanceof ApiError && loc.error.status === 404;
    return notFound ? (
      <Result
        status="404"
        title="Lokasi tidak ditemukan"
        extra={
          <Link href="/lokasi">
            <Button type="primary">Kembali ke daftar</Button>
          </Link>
        }
      />
    ) : (
      <Alert type="error" showIcon message={loc.error.message} />
    );
  }

  const l = loc.data;
  return (
    <>
      <PageHeader
        title={
          <>
            {l.name} <Tag color={STATUS_META[l.status].color}>{STATUS_META[l.status].label}</Tag>
          </>
        }
        subtitle={<span className="mono">{l.code}</span>}
        crumbs={[{ title: "Lokasi", href: "/lokasi" }, { title: l.code }]}
      />
      {!canWrite && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Mode baca. Hanya Admin Tenant yang bisa mengubah lokasi."
        />
      )}
      <LocationForm
        // key: form diisi ulang dari data server setelah simpan.
        key={JSON.stringify(l)}
        initial={l}
        submitLabel="Simpan perubahan"
        submitting={update.isPending}
        onSubmit={async (body) => {
          await update.mutateAsync(body);
          message.success("Perubahan disimpan");
        }}
      />
    </>
  );
}
