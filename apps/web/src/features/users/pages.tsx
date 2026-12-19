import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import type { Role } from "@agriflow/shared";
import { PageHeader, StatusBadge } from "@/components/shared/display";
import { FormField } from "@/components/forms";
import { FormDialog } from "@/components/shared/dialogs";
import { ErrorState, LoadingSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { FeaturePage } from "./types";

type UserItem = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: string;
  operatorId: string | null;
  hourlyWage: string | null;
};

const ROLES: Role[] = ["OWNER", "DISPATCHER", "OPERATOR", "MECHANIC", "FARMER"];

export function Page({ page }: { page: FeaturePage }) {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("DISPATCHER");
  const [hourlyWage, setHourlyWage] = useState("120.00");

  const users = useQuery({
    queryKey: ["users-directory"],
    queryFn: async () => (await api<UserItem[]>("users/directory")).data,
  });

  const create = useMutation({
    mutationFn: () =>
      api("users", {
        name,
        email,
        password,
        role,
        ...(role === "OPERATOR" ? { hourlyWage } : {}),
      }),
    onSuccess: () => {
      toast.success("User account created");
      setOpen(false);
      setName("");
      setEmail("");
      setPassword("");
      void cache.invalidateQueries({ queryKey: ["users-directory"] });
    },
  });

  const toggle = useMutation({
    mutationFn: (vars: { id: string; active: boolean }) =>
      api(
        `users/${vars.id}`,
        {
          active: vars.active,
          reason: vars.active
            ? "Account re-enabled by owner"
            : "Account disabled by owner",
        },
        "PATCH",
      ),
    onSuccess: () => {
      toast.success("User access updated");
      void cache.invalidateQueries({ queryKey: ["users-directory"] });
    },
  });

  if (users.isPending) return <LoadingSkeleton />;
  if (users.error)
    return (
      <ErrorState error={users.error} retry={() => void users.refetch()} />
    );

  return (
    <div className="grid gap-5">
      <PageHeader page={page}>
        <Button onClick={() => setOpen(true)}>
          <UserPlus size={15} /> Create user
        </Button>
      </PageHeader>
      <div className="panel overflow-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Access</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {users.data.map((u) => (
              <tr key={u.id}>
                <td className="font-semibold">{u.name}</td>
                <td>{u.email}</td>
                <td>
                  <StatusBadge status={u.role} />
                </td>
                <td>
                  <StatusBadge status={u.active ? "AVAILABLE" : "CANCELLED"} />
                </td>
                <td>
                  <Button
                    variant="outline"
                    disabled={toggle.isPending}
                    onClick={() =>
                      toggle.mutate({ id: u.id, active: !u.active })
                    }
                  >
                    {u.active ? "Disable" : "Enable"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && (
        <FormDialog
          title="Create User Account"
          onClose={() => setOpen(false)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <FormField label="Full name">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </FormField>
            <FormField label="Email">
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </FormField>
            <FormField label="Password (min 8 chars)">
              <input
                required
                minLength={8}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </FormField>
            <FormField label="Role">
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </FormField>
            {role === "OPERATOR" && (
              <FormField label="Hourly wage (INR)">
                <input
                  value={hourlyWage}
                  onChange={(e) => setHourlyWage(e.target.value)}
                />
              </FormField>
            )}
            {create.error && (
              <p role="alert" className="text-danger">
                {create.error.message}
              </p>
            )}
            <Button disabled={create.isPending}>Create account</Button>
          </form>
        </FormDialog>
      )}
    </div>
  );
}
