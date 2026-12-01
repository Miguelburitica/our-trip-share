"use client";

import { useActionState } from "react";
import { useI18n } from "@/app/i18n/client";
import { ui } from "@/app/ui/styles";
import { createTripAction } from "./actions";

const CURRENCIES = ["COP", "USD", "EUR", "MXN", "BRL", "PEN", "DOP"] as const;

export function CreateTripForm() {
  const { t } = useI18n();
  const copy = t.entry.newTrip;
  const [state, action, pending] = useActionState(createTripAction, null);
  return (
    <form action={action} className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="name" className={ui.label}>
          {copy.where}
        </label>
        <input id="name" name="name" required maxLength={80} placeholder={copy.wherePlaceholder} className={ui.input} />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="displayName" className={ui.label}>
          {copy.yourName}
        </label>
        <input
          id="displayName"
          name="displayName"
          required
          maxLength={60}
          autoComplete="given-name"
          placeholder={copy.yourNamePlaceholder}
          className={ui.input}
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="people" className={ui.label}>
          {copy.who}
        </label>
        <textarea
          id="people"
          name="people"
          rows={3}
          placeholder={copy.whoPlaceholder}
          className={`${ui.input} h-auto resize-none py-3.5 leading-snug`}
        />
        <p className={ui.hint}>{copy.whoHint}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <label htmlFor="startDate" className={ui.label}>
            {copy.from}
          </label>
          <input id="startDate" name="startDate" type="date" className={ui.input} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="endDate" className={ui.label}>
            {copy.to}
          </label>
          <input id="endDate" name="endDate" type="date" className={ui.input} />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="currency" className={ui.label}>
          {copy.currency}
        </label>
        <select id="currency" name="currency" defaultValue="COP" className={`${ui.input} appearance-none`}>
          {CURRENCIES.map((code) => (
            <option key={code} value={code}>
              {code} · {t.common.currencies[code]}
            </option>
          ))}
        </select>
        <p className={ui.hint}>{copy.currencyHint}</p>
      </div>
      {state && <p className={ui.error}>{state.message}</p>}
      <button type="submit" disabled={pending} className={`${ui.primary} mt-2`}>
        {pending ? copy.creating : copy.create}
      </button>
    </form>
  );
}
