-- ES/EN: each device's notices are written in the language the app had when it turned on
-- "Avisos" (and follow later changes of the language selector). Existing devices stay in Spanish.
alter table public.push_subscriptions
  add column locale text not null default 'es' check (locale in ('es', 'en'));
