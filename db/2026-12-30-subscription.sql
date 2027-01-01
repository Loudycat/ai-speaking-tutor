-- A learner's Premium subscription, as Polar last described it (src/lib/billing.ts writes it). One row per learner,
-- kept after it ends, so nobody gets a second free trial. Who may use Premium right now is still "entitlement".
create table if not exists "subscription" (
  "userId" text not null primary key references "user" ("id") on delete cascade,
  "plan" text not null check ("plan" in ('monthly', 'yearly')),
  "status" text not null check ("status" in ('trialing', 'active', 'ended')),
  "cancels" boolean not null default false,
  "date" timestamptz not null,
  "until" timestamptz not null,
  "trialed" boolean not null default false,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
comment on column "subscription"."date" is 'The next payment, or the last day when it was cancelled or has ended';
comment on column "subscription"."until" is 'Access lasts until here: "date", and a little longer while it renews';
