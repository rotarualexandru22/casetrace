"use client";

import { loginRequestSchema, USER_ROLES, type UserRole } from "@casetrace/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { EyeClosedIcon, EyeIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/Input";
import { Notice } from "@/components/ui/Notice";
import { SESSION_KEY } from "@/hooks/use-session";
import { useSlow } from "@/hooks/use-slow";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import { ROLE_LABELS, ROLE_SUMMARIES } from "@/lib/roles";
import { ANALYST_HOME_PATH, HOME_PATH, QA_HOME_PATH, safeReturnPath } from "@/lib/safe-path";

type FieldErrors = { email?: string; password?: string };

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const client = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const next = params.get("next");
  // Without a return path, analysts start at their backlog, QA at its queue and admins at alerts.
  const destinationFor = useCallback(
    (role: UserRole) => {
      if (next) return safeReturnPath(next);
      return { analyst: ANALYST_HOME_PATH, qa: QA_HOME_PATH, admin: HOME_PATH }[role];
    },
    [next],
  );

  // A visitor who is still signed in goes straight on; this also wakes a sleeping server early.
  const existing = useQuery({
    queryKey: SESSION_KEY,
    queryFn: async () => (await api.me()).user,
    enabled: !params.has("signedOut") && !params.has("next"),
    retry: false,
  });
  useEffect(() => {
    if (existing.data) router.replace(destinationFor(existing.data.role));
  }, [existing.data, destinationFor, router]);

  const login = useMutation({
    mutationFn: api.login,
    onSuccess: ({ user }) => {
      client.clear();
      client.setQueryData(SESSION_KEY, user);
      router.replace(destinationFor(user.role));
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) setPassword("");
      form.current?.querySelector<HTMLInputElement>("#password")?.focus();
    },
  });
  const slow = useSlow(login.isPending);

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = loginRequestSchema.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "email") next.email = "Enter a valid email address.";
        if (issue.path[0] === "password") next.password = "Enter your password.";
      }
      setErrors(next);
      form.current?.querySelector<HTMLInputElement>(next.email ? "#email" : "#password")?.focus();
      return;
    }
    setErrors({});
    login.mutate(parsed.data);
  }

  return (
    <div className="flex flex-col gap-4">
      <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-3">
        <Input
          id="email"
          label="Email"
          type="email"
          autoComplete="username"
          autoFocus
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
        />
        <Input
          id="password"
          label="Password"
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
          inset={
            <Button
              variant="ghost"
              size="iconSm"
              onClick={() => setVisible((value) => !value)}
              aria-label="Show password"
              aria-pressed={visible}
              title={visible ? "Hide password" : "Show password"}
              className="text-ink-secondary hover:text-ink"
            >
              {visible ? <EyeIcon /> : <EyeClosedIcon />}
            </Button>
          }
        />
        {login.error && <Notice tone="error">{login.error.message}</Notice>}
        {slow && <ServerNotice />}
        <Button type="submit" variant="primary" busy={login.isPending}>
          Sign in
        </Button>
      </form>
      <section aria-labelledby="roles-heading" className="border-t border-rule-hair pt-4">
        <h2 id="roles-heading" className="mb-2 text-sm font-semibold">
          Demo roles
        </h2>
        <dl className="flex flex-col gap-2">
          {USER_ROLES.map((role) => (
            <div key={role}>
              <dt className="font-semibold">{ROLE_LABELS[role]}</dt>
              <dd className="text-ink-secondary">{ROLE_SUMMARIES[role]}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
