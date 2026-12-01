"use client";

import { useState } from "react";
import { ROLE_LABEL, useAuth } from "@/components/auth/AuthProvider";
import { Alert, Button, Card, CardTitle, Field, PageHeader, inputClass } from "@/components/dashboard/ui";
import { api, readApiError } from "@/lib/api";

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  return (
    <div className="space-y-6">
      <PageHeader title="Profile" text="Your account details and password." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>Account</CardTitle>
          {/* Merge: the profile response leaves out session-only fields. */}
          <ProfileForm user={user} onSaved={(u) => setUser((prev) => ({ ...prev, ...u }))} />
        </Card>
        <Card>
          <CardTitle>Change password</CardTitle>
          <PasswordForm />
        </Card>
      </div>
    </div>
  );
}

function ProfileForm({ user, onSaved }) {
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMsg(null);
    try {
      const { data } = await api.patch("/profile", Object.fromEntries(new FormData(e.currentTarget)));
      onSaved(data.user);
      setMsg({ tone: "success", text: data.message });
    } catch (err) {
      const r = readApiError(err);
      setErrors(r.fields);
      if (r.message) setMsg({ tone: "error", text: r.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Field label="Full name" required error={errors.name}>
        <input name="name" defaultValue={user.name} className={inputClass} required />
      </Field>
      <Field label="Department" optional error={errors.department}>
        <input name="department" defaultValue={user.department ?? ""} className={inputClass} />
      </Field>
      {user.role === "student" && (
        <Field label="Batch" required error={errors.batch} hint="e.g. CSE-52. Batchmates see each other's room bookings.">
          <input name="batch" defaultValue={user.batch ?? ""} className={inputClass} required />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" hint="Can't be changed.">
          <input value={user.email} disabled className={inputClass} />
        </Field>
        <Field label={user.role === "student" ? "Student ID" : "Staff ID"} hint={`${ROLE_LABEL[user.role]} account`}>
          <input value={user.university_id ?? ""} disabled className={inputClass} />
        </Field>
      </div>
      <Button type="submit" busy={busy}>
        Save
      </Button>
    </form>
  );
}

function PasswordForm() {
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setErrors({});
    setMsg(null);
    try {
      const { data } = await api.put("/profile/password", Object.fromEntries(new FormData(form)));
      form.reset();
      setMsg({ tone: "success", text: data.message });
    } catch (err) {
      const r = readApiError(err);
      setErrors(r.fields);
      if (r.message) setMsg({ tone: "error", text: r.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Field label="Current password" required error={errors.current_password}>
        <input name="current_password" type="password" autoComplete="current-password" className={inputClass} required />
      </Field>
      <Field label="New password" required error={errors.password} hint="At least 8 characters.">
        <input name="password" type="password" autoComplete="new-password" className={inputClass} required />
      </Field>
      <Field label="Confirm new password" required error={errors.password_confirmation}>
        <input name="password_confirmation" type="password" autoComplete="new-password" className={inputClass} required />
      </Field>
      <Button type="submit" variant="dark" busy={busy}>
        Change password
      </Button>
    </form>
  );
}
