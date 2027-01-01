-- Where a new learner came from: "google", "tiktok", "friend", or "link:ana" for a creator's own link.
-- One row per account, written once, just after signing up (src/app/api/source/route.ts). Only the name of the
-- place is kept, never the address of the page. Accounts without a row are shown as "Not known" in the console.
create table if not exists "signupSource" (
  "userId" text not null primary key references "user" ("id") on delete cascade,
  "source" text not null,
  "createdAt" timestamptz default CURRENT_TIMESTAMP not null
);
