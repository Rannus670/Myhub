import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";
import "./logic.js"; // sama fail mis public/logic.js

const { remind } = (globalThis as any).LOGIC;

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

    const todos = items.map((r: any) => r.data).filter((t: any) => t?.title && t.freq);
    const open: string[] = remind(todos, today).map((t: any) => t.title);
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
