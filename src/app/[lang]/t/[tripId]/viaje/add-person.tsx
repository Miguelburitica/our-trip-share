"use client";

import { useRef, useState, useTransition } from "react";
import { useI18n } from "@/app/i18n/client";
import { addSeatAction } from "../actions";

/**
 * "+ Agregar persona" under the people list: someone who joins the trip after it started. They show
 * up as "Aún no entra" with their own "Invitar" button, and new expenses include them.
 */
export function AddPerson({ tripId }: { tripId: string }) {
  const { t, f } = useI18n();
  const copy = t.settings.addPerson;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const r = await addSeatAction(tripId, name);
      if (!r.ok) return setError(r.message);
      setAdded(name.trim());
      setName("");
      input.current?.focus();
    });

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="self-start px-1 text-[15px] font-semibold text-accent-text">
        {copy.cta}
      </button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-2.5 rounded-3xl bg-surface p-4 shadow-card"
    >
      <label htmlFor="add-person" className="px-1 text-[15px] font-semibold">
        {copy.label}
      </label>
      <div className="flex gap-2">
        <input
          id="add-person"
          ref={input}
          autoFocus
          value={name}
          maxLength={40}
          autoComplete="off"
          placeholder={copy.placeholder}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
            setAdded(null);
          }}
          className="h-12 min-w-0 flex-1 rounded-2xl bg-tint px-4 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        />
        <button
          type="submit"
          disabled={pending || !name.trim()}
          className="h-12 flex-none rounded-full bg-ink px-5 text-[15px] font-semibold text-bg disabled:opacity-40"
        >
          {pending ? "…" : copy.add}
        </button>
      </div>
      <p className={`px-1 text-[13px] ${error ? "text-accent-text" : "text-muted"}`} aria-live="polite">
        {error ?? (added ? f(copy.added, { name: added }) : copy.hint)}
      </p>
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          setError(null);
          setAdded(null);
        }}
        className="self-start px-1 text-[14px] font-semibold text-muted"
      >
        {added ? t.common.close : t.common.cancel}
      </button>
    </form>
  );
}
