"use client";

import { useEffect, useId, useRef, useState } from "react";

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

/** A panel over the dashboard. Escape, the backdrop and the back button close it. */
export function Panel({
  title,
  onClose,
  size = "side",
  children,
}: {
  title: string;
  onClose: () => void;
  size?: "side" | "wide" | "small";
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`panel panel-${size}`}
      aria-labelledby={heading}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="panel-body">
        <header className="panel-head">
          <h2 id={heading}>{title}</h2>
          <button className="quiet" onClick={onClose}>
            Close
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** One line that opens to show its details. Closed until chosen, unless `startOpen`. */
export function Disclosure({
  title,
  summary,
  tag,
  startOpen = false,
  children,
}: {
  title: string;
  summary?: React.ReactNode;
  tag?: React.ReactNode;
  startOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  const region = useId();
  return (
    <section className="disclosure">
      <button
        className="disclosure-head"
        aria-expanded={open}
        aria-controls={region}
        onClick={() => setOpen(!open)}
      >
        <span className="disclosure-title">
          <span>{title}</span>
          {summary && <small>{summary}</small>}
        </span>
        {tag}
        <Chevron open={open} />
      </button>
      <div id={region} hidden={!open} className="disclosure-body stack">
        {open && children}
      </div>
    </section>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg className="chevron" data-open={open} width="12" height="12" viewBox="0 0 12 12" aria-hidden>
      <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

const TAGS = {
  draft: "Draft",
  approved: "Approved",
  active: "Active",
  paused: "Paused",
  done: "Done",
  complete: "Complete",
  skipped: "Skipped",
} as const;

export function Tag({ kind }: { kind: keyof typeof TAGS }) {
  return <span className={`tag tag-${kind}`}>{TAGS[kind]}</span>;
}

/**
 * A text box that saves itself: shortly after typing stops, when it loses focus,
 * and when its panel closes.
 */
export function TextField({
  label,
  value,
  onSave,
  multiline = false,
  hideLabel = false,
  required = false,
  placeholder,
}: {
  label: string;
  value: string;
  onSave: (value: string) => void;
  multiline?: boolean;
  hideLabel?: boolean;
  /** When set, clearing the box keeps the last value. */
  required?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const latest = useRef({ text, value, onSave });
  useEffect(() => {
    latest.current = { text, value, onSave };
  });
  const save = () => {
    const { text: typed, value: saved, onSave: send } = latest.current;
    if (typed === null || typed === saved || (required && !typed.trim())) return;
    send(typed);
  };
  const saveRef = useRef(save);
  useEffect(() => {
    if (text === null) return;
    const timer = setTimeout(saveRef.current, 800);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => {
    const finish = saveRef.current;
    return () => finish();
  }, []);

  const shared = {
    value: text ?? value,
    placeholder,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setText(e.target.value),
    onBlur: () => {
      save();
      setText(null);
    },
  };
  return (
    <label className="field">
      <span className={hideLabel ? "sr-only" : undefined}>{label}</span>
      {multiline ? <textarea rows={3} {...shared} /> : <input type="text" {...shared} />}
    </label>
  );
}

/** A number box. Saves when it holds a number in range. Whole numbers unless `decimals`. */
export function NumberField({
  label,
  value,
  onSave,
  min = 0,
  max,
  suffix,
  decimals = false,
}: {
  label: string;
  value: number;
  onSave: (value: number) => void;
  min?: number;
  max: number;
  suffix?: string;
  /** Allows one decimal place. */
  decimals?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  const read = (typed: string) => {
    const number = Number(typed.replace(/,/g, ""));
    const allowed = Number.isInteger(decimals ? Math.round(number * 1000) / 100 : number);
    return typed.trim() && allowed && number >= min && number <= max
      ? number
      : null;
  };
  const invalid = text !== null && text !== "" && read(text) === null;
  return (
    <label className="field">
      <span>{label}</span>
      <span className="with-suffix">
        <input
          type="text"
          inputMode={decimals ? "decimal" : "numeric"}
          aria-invalid={invalid}
          value={text ?? (value ? value.toLocaleString("en-US") : "")}
          placeholder="0"
          onChange={(e) => {
            setText(e.target.value);
            const number = read(e.target.value);
            if (number !== null) onSave(number);
          }}
          onBlur={() => {
            if (text === "" && min === 0) onSave(0);
            setText(null);
          }}
        />
        {suffix && <span>{suffix}</span>}
      </span>
      {invalid && (
        <small className="warn">
          Enter a {decimals ? "" : "whole "}number from {min.toLocaleString("en-US")} to {max.toLocaleString("en-US")}.
        </small>
      )}
    </label>
  );
}

/** One choice out of a few. */
export function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
  hideLabel = false,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  hideLabel?: boolean;
}) {
  return (
    <div className="field" role="group" aria-label={label}>
      {!hideLabel && <span aria-hidden>{label}</span>}
      <div className="chips">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className="chip"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Any number of choices out of a few. */
export function ChoiceMany<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T[];
  onChange: (value: T[]) => void;
}) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span aria-hidden>{label}</span>
      <div className="chips">
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              className="chip"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Check({
  label,
  checked,
  onChange,
}: {
  label: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

/** A one-line form that adds something to a list. */
export function AddLine({
  label,
  button = "Add",
  onAdd,
}: {
  label: string;
  button?: string;
  onAdd: (text: string) => void;
}) {
  const [text, setText] = useState("");
  return (
    <form
      className="add-line"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text.trim());
        setText("");
      }}
    >
      <input aria-label={label} placeholder={label} value={text} onChange={(e) => setText(e.target.value)} />
      <button type="submit" disabled={!text.trim()}>
        {button}
      </button>
    </form>
  );
}

export function Bar({ percent, label }: { percent: number; label: string }) {
  const value = Math.max(0, Math.min(100, percent));
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${value}%` }} />
    </div>
  );
}

/** A button that asks once more before doing something that removes things. */
export function ConfirmButton({
  children,
  question,
  confirm,
  onConfirm,
}: {
  children: React.ReactNode;
  question: string;
  confirm: string;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="quiet" onClick={() => setAsking(true)}>
        {children}
      </button>
    );
  }
  return (
    <div className="ask" role="alert">
      <p>{question}</p>
      <div className="row">
        <button type="button" onClick={onConfirm}>
          {confirm}
        </button>
        <button type="button" className="quiet" onClick={() => setAsking(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
