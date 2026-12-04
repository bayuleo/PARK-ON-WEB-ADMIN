"use client";

import { App, Result } from "antd";
import { useRouter } from "next/navigation";
import { LocationForm } from "@/components/LocationForm";
import { PageHeader } from "@/components/PageHeader";
import { useCreateLocation } from "@/lib/queries";
import { useCan } from "@/lib/useCan";

export default function NewLocationPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const create = useCreateLocation();
  const canWrite = useCan("masterWrite");

  return (
    <>
      <PageHeader
        title="Tambah lokasi"
        crumbs={[{ title: "Lokasi", href: "/lokasi" }, { title: "Tambah" }]}
      />
      {canWrite ? (
        <LocationForm
          submitLabel="Simpan lokasi"
          submitting={create.isPending}
          onCancel={() => router.push("/lokasi")}
          onSubmit={async (l) => {
            const saved = await create.mutateAsync(l);
            message.success(`Lokasi ${saved.code} disimpan`);
            router.replace(`/lokasi/${saved.id}`);
          }}
        />
      ) : (
        <Result status="403" title="Tidak ada akses" subTitle="Hanya Admin Tenant yang bisa menambah lokasi." />
      )}
    </>
  );
}
