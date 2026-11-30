"use client";

import { useEffect, useState } from "react";
import { RoleGate } from "@/components/dashboard/DashboardShell";
import { Reliability } from "@/components/dashboard/ImpactPanel";
import { Alert, Button, Card, Empty, PageHeader, Spinner, Tabs, inputClass } from "@/components/dashboard/ui";
import { api, readApiError } from "@/lib/api";
import { fmtDate } from "@/lib/time";
import { useLoad } from "@/lib/useLoad";

const ROLE_TABS = [
  { value: "", label: "Everyone" },
  { value: "student", label: "Students" },
  { value: "teacher", label: "Teachers" },
  { value: "admin", label: "Admins" },
];

export default function UsersPage() {
  return (
    <RoleGate roles={["admin"]}>
      <Users />
    </RoleGate>
  );
}

function Users() {
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const { data, error, loading, reload } = useLoad("/admin/users", { role: role || undefined, q: search || undefined });
  const users = data?.data ?? [];
  const [flash, setFlash] = useState(null);
  const [resetting, setResetting] = useState(null);

  // Anti-proxy: a student account is bound to one device. Reset it when they change phones.
  async function resetDevice(u) {
    setResetting(u.id);
    try {
      const { data: res } = await api.post(`/admin/users/${u.id}/reset-device`);
      setFlash({ tone: "success", text: res.message });
      reload();
    } catch (err) {
      setFlash({ tone: "error", text: readApiError(err).message ?? "Could not reset the device." });
    } finally {
      setResetting(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Users" text="Everyone with an account. Students and teachers sign up themselves; passwords are stored only as secure hashes." />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={role} onChange={setRole} options={ROLE_TABS} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or ID…" className={`${inputClass} max-w-xs`} aria-label="Search users" />
      </div>
      {error && <Alert>{error}</Alert>}
      {flash && <Alert tone={flash.tone}>{flash.text}</Alert>}
      {loading && !data ? (
        <Spinner />
      ) : users.length === 0 ? (
        <Empty icon="users" title="No users found" />
      ) : (
        <Card className="overflow-x-auto p-0 sm:p-0">
          <table className="w-full min-w-[54rem] text-left text-sm">
            <thead className="border-b border-navy-100 bg-navy-50/60 text-xs font-bold tracking-wide text-navy-500 uppercase">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">ID</th>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3 text-right">Bookings</th>
                <th className="px-5 py-3">Joined</th>
                <th className="px-5 py-3">Reliability</th>
                <th className="px-5 py-3">Device</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-navy-50/50">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-navy-900">{u.name}</p>
                    <p className="text-navy-500">{u.email}</p>
                  </td>
                  <td className="px-5 py-3 capitalize text-navy-700">{u.role}</td>
                  <td className="px-5 py-3 font-mono text-navy-700">{u.university_id}</td>
                  <td className="px-5 py-3 text-navy-600">{u.department || "–"}</td>
                  <td className="px-5 py-3 text-right font-semibold text-navy-900 tabular-nums">{u.bookings_count}</td>
                  <td className="px-5 py-3 text-navy-500">{fmtDate(u.created_at)}</td>
                  <td className="px-5 py-3">
                    {u.role === "admin" ? (
                      <span className="text-navy-400">–</span>
                    ) : (
                      <div className="flex flex-col items-start gap-1">
                        <Reliability score={u.reliability ?? 100} />
                        {(u.over_declared > 0 || u.no_shows > 0) && (
                          <span className="text-xs text-navy-500">
                            {u.over_declared} over-declared · {u.no_shows} no-show{u.no_shows === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    {u.role !== "student" ? (
                      <span className="text-navy-400">–</span>
                    ) : u.device_bound ? (
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Bound</span>
                        <Button variant="ghost" className="px-2 py-1 text-xs" icon="refresh" busy={resetting === u.id} onClick={() => resetDevice(u)}>
                          Reset
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-navy-400">Not bound yet</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
