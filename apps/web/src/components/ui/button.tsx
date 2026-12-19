import type { ComponentProps } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 font-semibold rounded-lg transition-colors disabled:opacity-55 disabled:cursor-not-allowed shrink-0 [&_svg]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-white hover:bg-deep shadow-xs",
        outline:
          "border border-border bg-white text-foreground hover:bg-tint/60",
        ghost: "hover:bg-muted text-secondary hover:text-foreground",
        destructive: "bg-danger text-white hover:bg-red-800 shadow-xs",
      },
      size: {
        default: "min-h-11 px-4 py-2.5",
        icon: "size-11",
        lg: "min-h-12 px-6 text-base",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);
export function Button({
  asChild,
  className,
  variant,
  size,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
