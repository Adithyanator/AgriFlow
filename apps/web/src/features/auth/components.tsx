import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { loginSchema, type LoginInput } from "@agriflow/shared";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms";
import { login } from "./api";
import { useLanguage } from "@/lib/i18n";
export function LoginForm() {
  const cache = useQueryClient();
  const { t } = useLanguage();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });
  const [show, set] = useState(false);
  const submit = handleSubmit(async (input) => {
    try {
      const account = await login(input);
      cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "session" });
      cache.setQueryData(["session"], account);
    } catch (error) {
      setError("root", {
        message: error instanceof Error ? error.message : "Sign in failed.",
      });
    }
  });
  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <FormField label={t("Email address")} error={errors.email?.message}>
        <input
          type="email"
          autoComplete="username"
          placeholder="name@example.com"
          {...register("email")}
        />
      </FormField>
      <FormField label={t("Password")} error={errors.password?.message}>
        <span className="relative">
          <input
            className="w-full pr-12!"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            {...register("password")}
          />
          <button
            type="button"
            className="absolute right-3 top-3 text-secondary"
            aria-label={show ? "Hide password" : "Show password"}
            onClick={() => set(!show)}
          >
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </span>
      </FormField>
      {errors.root && (
        <p role="alert" className="text-danger">
          {errors.root.message}
        </p>
      )}
      <Button size="lg" disabled={isSubmitting}>
        {isSubmitting ? t("Signing in…") : t("Sign in")}
        <ArrowRight />
      </Button>
    </form>
  );
}
