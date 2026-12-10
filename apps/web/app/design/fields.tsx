import type { ReactNode } from "react";

interface ControlProps {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby": string;
}

/** A label, a control, and the control's error. `children` receives the id and aria props to spread on it. */
export function Field({ id, label, error, note, children }: { id: string; label: string; error?: string | undefined; note?: string; children: (props: ControlProps) => ReactNode }) {
  const describedBy = [note && `${id}-note`, `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": describedBy })}
      {note && (
        <p id={`${id}-note`} className="note">
          {note}
        </p>
      )}
      <p id={`${id}-error`} className="field-error" aria-live="polite">
        {error}
      </p>
    </div>
  );
}
