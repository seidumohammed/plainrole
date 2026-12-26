"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import type { FormState } from "@/app/company/actions";
import type { Option } from "@/lib/places";

export const noErrors: FormState = { errors: {} };

type Action = (state: FormState, form: FormData) => Promise<FormState>;

/**
 * A form that keeps what was typed when the server finds a mistake. React
 * empties a form after its action, so the action is started by hand. Without
 * scripts, or before they load, the form is still sent in the usual way.
 */
export function ActionForm({
  action,
  children,
  className,
}: {
  action: Action;
  children: (state: FormState, busy: boolean) => ReactNode;
  className?: string;
}) {
  const [state, run, busy] = useActionState(action, noErrors);
  const top = useRef<HTMLDivElement>(null);
  const names = Object.keys(state.errors);
  useEffect(() => {
    if (Object.keys(state.errors).length > 0 || state.message)
      top.current?.focus();
  }, [state]);
  return (
    <form
      className={className}
      action={run}
      noValidate
      aria-busy={busy}
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        const button = (event.nativeEvent as SubmitEvent).submitter;
        const form = new FormData(event.currentTarget, button);
        startTransition(() => run(form));
      }}
    >
      <div ref={top} tabIndex={-1} className="form-result">
        {names.length > 0 && (
          <div className="problem" role="alert">
            <p>
              {names.length === 1
                ? "Please correct 1 answer:"
                : `Please correct ${names.length} answers:`}
            </p>
            <ul>
              {names.map((name) => (
                <li key={name}>
                  <a href={`#${name}`}>{state.errors[name]}</a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {state.message && (
          <p className="message" role="status">
            {state.message}
          </p>
        )}
      </div>
      {children(state, busy)}
    </form>
  );
}

type FieldProps = {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  value?: string | null;
};

/** What ties a field to its hint and its error for a screen reader. */
const described = ({ name, hint, error }: FieldProps) => ({
  id: name,
  name,
  "aria-invalid": error ? true : undefined,
  "aria-describedby":
    [hint && `${name}-hint`, error && `${name}-error`]
      .filter(Boolean)
      .join(" ") || undefined,
});

function Wrapped({ children, ...field }: FieldProps & { children: ReactNode }) {
  return (
    <div className="entry">
      <label htmlFor={field.name}>{field.label}</label>
      {field.hint && (
        <p className="hint quiet" id={`${field.name}-hint`}>
          {field.hint}
        </p>
      )}
      {children}
      {field.error && (
        <p className="error" id={`${field.name}-error`}>
          {field.error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  type = "text",
  maxLength,
  autoComplete = "off",
  inputMode,
  readOnly,
  ...field
}: FieldProps & {
  type?: "text" | "email" | "password" | "date" | "time" | "tel";
  maxLength?: number;
  autoComplete?: string;
  inputMode?: "decimal";
  readOnly?: boolean;
}) {
  return (
    <Wrapped {...field}>
      <input
        {...described(field)}
        {...{ type, maxLength, autoComplete, inputMode, readOnly }}
        defaultValue={field.value ?? ""}
      />
    </Wrapped>
  );
}

export function FileField({
  accept,
  ...field
}: FieldProps & { accept: string }) {
  return (
    <Wrapped {...field}>
      <input {...described(field)} type="file" accept={accept} />
    </Wrapped>
  );
}

export function LongField({ rows, ...field }: FieldProps & { rows: number }) {
  return (
    <Wrapped {...field}>
      <textarea
        {...described(field)}
        rows={rows}
        defaultValue={field.value ?? ""}
      />
    </Wrapped>
  );
}

export function SelectField({
  options,
  empty,
  ...field
}: FieldProps & { options: Option[]; empty?: string }) {
  return (
    <Wrapped {...field}>
      <select {...described(field)} defaultValue={field.value ?? ""}>
        {empty && <option value="">{empty}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Wrapped>
  );
}
