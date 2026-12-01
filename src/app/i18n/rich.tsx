import { Fragment, type ReactNode } from "react";

/** Like `format`, but placeholders can be elements: rich("Te tocan {amount}", { amount: <strong>…</strong> }). */
export function rich(template: string, params: Record<string, ReactNode>): ReactNode[] {
  return template.split(/(\{\w+\})/).map((part, i) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1];
    return key && key in params ? <Fragment key={i}>{params[key]}</Fragment> : part;
  });
}
