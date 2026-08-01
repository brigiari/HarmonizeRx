"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { Route } from "next";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-accent text-white border border-accent hover:bg-accent-strong hover:border-accent-strong",
  secondary: "bg-card text-ink border border-line-strong hover:bg-card-sunken",
  ghost: "bg-transparent text-ink-2 border border-transparent hover:bg-card-sunken hover:text-ink",
  danger:
    "bg-card text-[var(--color-status-rejected)] border border-line-strong hover:bg-[#faf0ef] hover:border-[var(--color-status-rejected)]",
};

const SIZES: Record<Size, string> = {
  sm: "text-[13px] px-2.5 py-1.5 gap-1.5",
  md: "text-sm px-3.5 py-2 gap-2",
};

const BASE =
  "inline-flex items-center justify-center rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
}

export function Button({ variant = "secondary", size = "md", className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={cn(BASE, VARIANTS[variant], SIZES[size], className)} {...rest}>
      {children}
    </button>
  );
}

interface ButtonLinkProps {
  href: Route;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}

/** Visually identical to `Button` but renders a real link for navigation. */
export function ButtonLink({ href, variant = "secondary", size = "md", className, children }: ButtonLinkProps) {
  return (
    <Link href={href} className={cn(BASE, VARIANTS[variant], SIZES[size], className)}>
      {children}
    </Link>
  );
}
