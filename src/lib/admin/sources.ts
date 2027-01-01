import { pool } from "@/lib/db";

export type SourceRow = {
  /** Null: not known. */
  source: string | null;
  learners: number;
  /** Finished a lesson, in any course. */
  finished: number;
  /** Signed up 7 or more days ago. */
  week: number;
  /** Of those, practised 7 or more days after signing up. */
  stayed: number;
};

/** Learners who signed up in the last `days` days, by where they came from. */
export async function getSources(days: number): Promise<SourceRow[]> {
  const { rows } = await pool.query<SourceRow>(
    `with new as (
       select u."id", u."createdAt"::date as joined, s."source", p."data",
         current_date - u."createdAt"::date >= 7 as week,
         coalesce(p."data"->'lessonsOn', '{}'::jsonb) <> '{}'::jsonb or exists (
           select 1 from "learnerData" l where l."userId" = u."id" and l."namespace" like 'progress:%' and coalesce(l."data"->'lessonsOn', '{}'::jsonb) <> '{}'::jsonb
         ) as finished
       from "user" u left join "signupSource" s on s."userId" = u."id" left join "progress" p on p."userId" = u."id"
       where u."createdAt" >= current_date - $1::int + 1)
     select "source", count(*)::int learners, count(*) filter (where finished)::int finished, count(*) filter (where week)::int week,
       count(*) filter (where week and exists (
         select 1 from jsonb_object_keys(coalesce("data"->'days', '{}'::jsonb)) d where d ~ '^\\d{4}-\\d{2}-\\d{2}$' and d::date >= joined + 7
       ))::int stayed
     from new group by "source" order by learners desc, "source" nulls last`, [Math.floor(days)]);
  return rows;
}
