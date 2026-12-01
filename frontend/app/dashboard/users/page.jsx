"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RoleGate } from "@/components/dashboard/DashboardShell";
import { Reliability } from "@/components/dashboard/ImpactPanel";
import { Alert, Button, Card, Empty, Field, Modal, PageHeader, Spinner, Tabs, inputClass } from "@/components/dashboard/ui";
import { api, readApiError } from "@/lib/api";
import { fmtDate } from "@/lib/time";
import { useLoad } from "@/lib/useLoad";

const ROLE_TABS = [
  { value: "", label: "Everyone" },
  { value: "student", label: "Students" },
  { value: "teacher", label: "Teachers" },
  { value: "admin", label: "Admins" },
];

const APPROVAL = {
  pending: { label: "Waiting for approval", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  rejected: { label: "Rejected", className: "bg-red-50 text-red-700 ring-red-200" },
};

export default function UsersPage() {
  return (
    <RoleGate roles={["admin"]}>
      <UsersWithQuery />
    </RoleGate>
  );
}

// Re-mount when the query changes (e.g. the "new sign-up" notification while already on this page).
function UsersWithQuery() {
  const params = useSearchParams();
  return <Users key={params.toString()} />;
}

function Users() {
  const params = useSearchParams();
  const [approval, setApprovalRaw] = useState(() => (["pending", "rejected"].includes(params.get("approval")) ? params.get("approval") : ""));
  const [role, setRoleRaw] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  // Any filter change starts again from page 1.
  const setApproval = (v) => {
    setApprovalRaw(v);
    setPage(1);
  };
  const setRole = (v) => {
    setRoleRaw(v);
    setPage(1);
  };
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const { data, error, loading, reload } = useLoad("/admin/users", { role: role || undefined, q: search || undefined, approval: approval || undefined, page });
  const meta = data?.meta;
  const pendingCount = useLoad("/admin/users", { approval: "pending" });
  const waiting = pendingCount.data?.meta?.total ?? 0;
  const users = data?.data ?? [];
  const [flash, setFlash] = useState(null);
  const [working, setWorking] = useState(null); // user id with a request in flight
  const [rejecting, setRejecting] = useState(null);

  const refresh = () => {
    reload();
    pendingCount.reload();
  };

  async function act(u, url, fallback) {
    setWorking(u.id);
    try {
      const { data: res } = await api.post(url);
      setFlash({ tone: "success", text: res.message });
      refresh();
    } catch (err) {
      setFlash({ tone: "error", text: readApiError(err).message ?? fallback });
    } finally {
      setWorking(null);
    }
  }

  const approvalTabs = [
    { value: "", label: "All accounts" },
    { value: "pending", label: "Waiting for approval", count: waiting },
    { value: "rejected", label: "Rejected" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        text="Students and teachers sign up themselves, then wait for you to approve them before they can sign in and book rooms. Passwords are stored only as secure hashes."
      />
      {waiting > 0 && approval !== "pending" && (
        <Alert tone="warning">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold">
              {waiting} new {waiting === 1 ? "account is" : "accounts are"} waiting for approval.
            </span>
            <Button variant="dark" onClick={() => setApproval("pending")}>
              Review now
            </Button>
          </div>
        </Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Tabs value={approval} onChange={setApproval} options={approvalTabs} />
          <Tabs value={role} onChange={setRole} options={ROLE_TABS} />
        </div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or ID…" className={`${inputClass} max-w-xs`} aria-label="Search users" />
      </div>
      {error && <Alert>{error}</Alert>}
      {flash && <Alert tone={flash.tone}>{flash.text}</Alert>}
      {loading && !data ? (
        <Spinner />
      ) : users.length === 0 ? (
        <Empty icon="users" title={approval === "pending" ? "Nobody is waiting for approval" : "No users found"} />
      ) : (
        <Card className="overflow-x-auto p-0 sm:p-0">
          <table className="w-full min-w-[60rem] text-left text-sm">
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
              {users.map((u) => {
                const status = APPROVAL[u.approval_status];
                return (
                  <tr key={u.id} className={status ? "bg-amber-50/30" : "hover:bg-navy-50/50"}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-navy-900">{u.name}</p>
                      <p className="text-navy-500">{u.email}</p>
                      {status && (
                        <div className="mt-2 space-y-2">
                          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${status.className}`}>{status.label}</span>
                          {u.approval_status === "rejected" && u.rejection_reason && (
                            <p className="text-xs text-navy-500">Reason: {u.rejection_reason}</p>
                          )}
                          <div className="flex flex-wrap gap-2">
                            <Button className="px-3 py-1.5 text-xs" icon="check" busy={working === u.id} onClick={() => act(u, `/admin/users/${u.id}/approve`, "Could not approve.")}>
                              Approve
                            </Button>
                            {u.approval_status === "pending" && (
                              <Button variant="danger" className="px-3 py-1.5 text-xs" onClick={() => setRejecting(u)}>
                                Reject
                              </Button>
                            )}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3 capitalize text-navy-700">{u.role}</td>
                    <td className="px-5 py-3 font-mono text-navy-700">{u.university_id}</td>
                    <td className="px-5 py-3 text-navy-600">
                      {u.department || "–"}
                      {u.batch && <span className="block text-xs text-navy-400">Batch {u.batch}</span>}
                    </td>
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
                          <Button variant="ghost" className="px-2 py-1 text-xs" icon="refresh" busy={working === u.id} onClick={() => act(u, `/admin/users/${u.id}/reset-device`, "Could not reset the device.")}>
                            Reset
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-navy-400">Not bound yet</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {meta && meta.last_page > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-navy-500 tabular-nums">
            Page {meta.current_page} of {meta.last_page}
          </span>
          <Button variant="outline" disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}

      <RejectModal
        key={rejecting?.id}
        user={rejecting}
        onClose={() => setRejecting(null)}
        onDone={(msg) => {
          setRejecting(null);
          setFlash({ tone: "success", text: msg });
          refresh();
        }}
      />
    </div>
  );
}

function RejectModal({ user, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post(`/admin/users/${user.id}/reject`, { reason: reason.trim() });
      onDone(data.message);
    } catch (err) {
      const { message, fields } = readApiError(err);
      setError(fields.reason || message);
      setBusy(false);
    }
  }

  return (
    <Modal open={Boolean(user)} onClose={onClose} title={`Reject ${user?.name ?? "account"}?`}>
      {user && (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-navy-600">
            {user.email} · {user.role} · {user.university_id}. They won&apos;t be able to sign in, and they see your reason when they try.
          </p>
          <Field label="Reason" required error={error}>
            <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Student ID not found in the registry" className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Back
            </Button>
            <Button type="submit" variant="danger" busy={busy}>
              Reject account
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
