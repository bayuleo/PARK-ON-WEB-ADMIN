"use client";

import { App, Result } from "antd";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { TariffForm } from "@/components/TariffForm";
import { useCreateTariff } from "@/lib/queries";
import { useCan } from "@/lib/useCan";

export default function NewTariffPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const create = useCreateTariff();
  const canWrite = useCan("masterWrite");

  return (
    <>
      <PageHeader title="Tarif baru" crumbs={[{ title: "Tarif", href: "/tarif" }, { title: "Baru" }]} />
      {canWrite ? (
        <TariffForm
          mode="create"
          submitting={create.isPending}
          onCancel={() => router.push("/tarif")}
          onSubmit={async (input) => {
            const p = await create.mutateAsync(input);
            message.success(`Tarif ${p.code} versi 1 disimpan`);
            router.replace(`/tarif/${encodeURIComponent(p.code!)}`);
          }}
        />
      ) : (
        <Result status="403" title="Tidak ada akses" subTitle="Hanya Admin Tenant yang bisa membuat tarif." />
      )}
    </>
  );
}
