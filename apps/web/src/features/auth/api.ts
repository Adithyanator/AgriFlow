import type { Account, LoginInput } from "@agriflow/shared";
import { api, ApiError } from "@/lib/api";
export const login = async (input: LoginInput) =>
  (await api<Account>("auth/login", input)).data;
export const logout = () => api<null>("auth/logout", {});
export async function current() {
  try {
    return (await api<Account>("auth/me")).data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}
