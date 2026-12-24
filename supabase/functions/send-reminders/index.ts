import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY")!;
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY")!;
const CRON_SECRET = Deno.env.get("CRON_SECRET")!;

webpush.setVapidDetails("mailto:rannussan@gmail.com", VAPID_PUBLIC, VAPID_PRIVATE);

const sb = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

function todayEstonia(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Tallinn",
    year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const m: Record<string, string> = {};
  for (const p of parts) m[p.type] = p.value;
  return `${m.year}-${m.month}-${m.day}`;
}

function addDays(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}
const dateOf = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const monIdx = (y: number, m: number) => y * 12 + m;
const wd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
};
const monthDue = (t: any, y: number, m: number) => {
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return dateOf(y, m, Math.min(t.dom || 1, last));
};
const isDueMonth = (t: any, y: number, m: number) => {
  if (t.freq !== "quarterly") return true;
  const [sy, sm] = t.since.split("-").map(Number);
  return (monIdx(y, m) - monIdx(sy, sm - 1)) % 3 === 0;
};
function hit(t: any, s: string): boolean {
  if (t.freq === "daily") return true;
  if (t.freq === "weekly") return (t.days || []).includes(wd(s));
  if (t.freq === "once") return t.date === s;
  const [y, m, d] = s.split("-").map(Number);
  return isDueMonth(t, y, m - 1) && monthDue(t, y, m - 1) === s;
}
const due = (t: any, s: string) => !!t.done?.[s] || (hit(t, s) && (t.freq === "once" || s >= t.since));
const carry = (t: any) => t.freq === "once" || t.freq === "monthly" || t.freq === "quarterly" ||
  (t.freq === "weekly" && t.days?.length === 1);
function lateKey(t: any, now: string): string | null {
  if (!carry(t)) return null;
  if (t.freq === "once") return t.date < now && !t.done?.[t.date] ? t.date : null;
  const span = t.freq === "quarterly" ? 97 : 32;
  let s = now;
  for (let i = 1; i < span; i++) {
    s = addDays(s, -1);
    if (s < t.since) return null;
    if (hit(t, s)) return t.done?.[s] ? null : s;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.headers.get("Authorization") !== `Bearer ${CRON_SECRET}`) {
    return new Response("unauthorized", { status: 401 });
  }

  const today = todayEstonia();

  const { data: subs } = await sb.from("push_subscriptions").select("*");
  if (!subs?.length) return new Response("no subscriptions", { status: 200 });

  const userIds = [...new Set(subs.map((s: any) => s.user_id))];
  let sent = 0;

  for (const userId of userIds) {
    const { data: items } = await sb
      .from("items")
      .select("data")
      .eq("user_id", userId)
      .eq("col", "todos")
      .eq("deleted", false);
    if (!items?.length) continue;

    const open: string[] = [];
    for (const row of items) {
      const t = row.data;
      if (!t?.title || !t.freq) continue;
      if (due(t, today) && !t.done?.[today]) open.push(t.title);
      else if (carry(t)) { const k = lateKey(t, today); if (k) open.push(t.title); }
    }
    if (!open.length) continue;

    const body = open.length <= 3
      ? open.join(", ")
      : `${open.slice(0, 3).join(", ")} ja veel ${open.length - 3}`;
    const payload = JSON.stringify({
      title: open.length === 1 ? "1 ülesanne ootab" : `${open.length} ülesannet ootab`,
      body,
    });

    const mySubs = subs.filter((s: any) => s.user_id === userId);
    for (const s of mySubs) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
        );
        sent++;
      } catch (e) {
        if (e?.statusCode === 404 || e?.statusCode === 410) {
          await sb.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        }
      }
    }
  }

  return new Response(JSON.stringify({ sent }), { headers: { "Content-Type": "application/json" } });
});
