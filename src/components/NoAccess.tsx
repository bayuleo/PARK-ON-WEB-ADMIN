import { Result } from "antd";

/** Halaman yang tidak boleh dibuka peran ini (backend juga menolak dengan 403). */
export function NoAccess({ what }: { what: string }) {
  return <Result status="403" title="Tidak ada akses" subTitle={`Peran Anda tidak bisa membuka ${what}.`} />;
}
