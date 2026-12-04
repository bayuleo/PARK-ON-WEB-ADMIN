"use client";

import { useMe } from "./queries";
import { can, type Permission } from "./roles";

/** true jika peran pengguna saat ini memenuhi hak akses. */
export function useCan(p: Permission): boolean {
  const me = useMe();
  return can(me.data?.roles, p);
}
