import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";

type ClassNameValue = false | null | string | undefined;

export function classNames(...values: readonly ClassNameValue[]): string {
  return values.filter(Boolean).join(" ");
}

type ContainerProps = Readonly<{
  children: ReactNode;
  className?: string;
}>;

export function Container({ children, className }: ContainerProps) {
  return <div className={classNames("container", className)}>{children}</div>;
}

type SectionProps = ContainerProps &
  Readonly<{
    id?: string;
  }>;

export function Section({ children, className, id }: SectionProps) {
  return (
    <section className={classNames("section", className)} id={id}>
      {children}
    </section>
  );
}

type HeadingProps = Readonly<{
  as?: "h1" | "h2" | "h3";
  children: ReactNode;
  className?: string;
}>;

export function Heading({
  as: HeadingElement = "h2",
  children,
  className,
}: HeadingProps) {
  return (
    <HeadingElement className={classNames("heading", className)}>
      {children}
    </HeadingElement>
  );
}

export function Text({ children, className }: ContainerProps) {
  return <p className={classNames("body-copy", className)}>{children}</p>;
}

export function Eyebrow({ children, className }: ContainerProps) {
  return <p className={classNames("eyebrow", className)}>{children}</p>;
}

type BadgeProps = ContainerProps &
  Readonly<{
    tone?: "accent" | "neutral";
  }>;

export function Badge({
  children,
  className,
  tone = "neutral",
}: BadgeProps) {
  return (
    <span className={classNames("badge", `badge--${tone}`, className)}>
      {children}
    </span>
  );
}

type CardProps = ContainerProps &
  Readonly<{
    as?: "article" | "div";
  }>;

export function Card({
  as: CardElement = "div",
  children,
  className,
}: CardProps) {
  return (
    <CardElement className={classNames("card", className)}>
      {children}
    </CardElement>
  );
}

type ButtonVariant = "primary" | "secondary" | "text";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  Readonly<{
    variant?: ButtonVariant;
  }>;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { className, type = "button", variant = "primary", ...props },
    ref,
  ) {
    return (
      <button
        {...props}
        className={classNames("button", `button--${variant}`, className)}
        ref={ref}
        type={type}
      />
    );
  },
);

type ButtonLinkProps = Readonly<{
  children: ReactNode;
  className?: string;
  href: string;
  variant?: ButtonVariant;
}>;

export function ButtonLink({
  children,
  className,
  href,
  variant = "primary",
}: ButtonLinkProps) {
  return (
    <a
      className={classNames("button", `button--${variant}`, className)}
      href={href}
    >
      {children}
    </a>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> &
  Readonly<{
    invalid?: boolean;
  }>;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid = false, ...props },
  ref,
) {
  return (
    <input
      {...props}
      aria-invalid={invalid || undefined}
      className={classNames("input", className)}
      ref={ref}
    />
  );
});

type FormFieldProps = Readonly<{
  children: ReactNode;
  error?: string;
  hint?: string;
  inputId: string;
  label: string;
}>;

export function FormField({
  children,
  error,
  hint,
  inputId,
  label,
}: FormFieldProps) {
  return (
    <div className="form-field">
      <label className="form-label" htmlFor={inputId}>
        {label}
      </label>
      {children}
      {error === undefined ? null : (
        <p className="form-message form-message--error" role="alert">
          {error}
        </p>
      )}
      {error === undefined && hint !== undefined ? (
        <p className="form-message">{hint}</p>
      ) : null}
    </div>
  );
}
