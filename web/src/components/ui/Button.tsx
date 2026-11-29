import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "dashed";
export type ButtonSize = "lg" | "md" | "sm";

const SIZES: Record<ButtonSize, string> = {
  lg: "h-16 rounded-[20px] px-6 text-2xl",
  md: "h-13 rounded-[18px] px-5 text-xl",
  sm: "h-10 rounded-[14px] px-3 text-base",
};

/** Classes for a button-looking element, for the rare case that is not a `Button` (for example a label). */
export function buttonClass({
  variant = "primary",
  size = "lg",
  block = false,
  disabledLook = false,
  className = "",
}: { variant?: ButtonVariant; size?: ButtonSize; block?: boolean; disabledLook?: boolean; className?: string }): string {
  return [
    "btn-3d inline-flex shrink-0 select-none items-center justify-center gap-3 font-black uppercase tracking-wide",
    `btn-${variant}`,
    disabledLook ? "btn-disabled" : "",
    SIZES[size],
    block ? "w-full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

interface Common {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  /** Looks disabled but still takes taps (for example "NAJPRV DOKONČI VŠETKY KROKY" leads to the path). */
  disabledLook?: boolean;
  icon?: ReactNode;
  children?: ReactNode;
  className?: string;
}

type AsButton = Common & Omit<ComponentProps<"button">, "className" | "children"> & { href?: undefined };
type AsLink = Common & Omit<ComponentProps<typeof Link>, "className" | "children"> & { href: string };

/** The one button of the app: `primary` (3D green), `secondary`, `dashed`; a real `disabled` state or a disabled look. */
export function Button(props: AsButton | AsLink) {
  const { variant, size, block, disabledLook, icon, children, className, ...rest } = props;
  const cls = buttonClass({ variant, size, block, disabledLook, className });
  const inner = (
    <>
      {icon}
      {children}
    </>
  );
  if (rest.href !== undefined) {
    return (
      <Link {...(rest as Omit<AsLink, keyof Common>)} className={cls}>
        {inner}
      </Link>
    );
  }
  const { type = "button", ...buttonRest } = rest as Omit<AsButton, keyof Common>;
  return (
    <button type={type} {...buttonRest} className={cls}>
      {inner}
    </button>
  );
}
