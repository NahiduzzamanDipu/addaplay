const TARGET_URL = "https://eksatheaddaplay.onrender.com/api/v1/health";

export default {
  async scheduled(controller, env, ctx) {
    const ping = async () => {
      const started = Date.now();
      try {
        const res = await fetch(TARGET_URL, {
          method: "GET",
          headers: { "User-Agent": "AddaPlay-CF-KeepAlive/1.0" },
          signal: AbortSignal.timeout(25000),
        });
        console.log(
          JSON.stringify({
            event: "keepalive_ping",
            cron: controller.cron,
            target: TARGET_URL,
            status: res.status,
            ok: res.ok,
            duration_ms: Date.now() - started,
          })
        );
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "keepalive_ping_error",
            cron: controller.cron,
            target: TARGET_URL,
            error: String(err),
            duration_ms: Date.now() - started,
          })
        );
      }
    };
    ctx.waitUntil(ping());
  },

  async fetch() {
    return new Response(
      JSON.stringify({
        status: "ok",
        worker: "eksatheaddaplay-keepalive",
        schedule: "*/10 * * * *",
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      }
    );
  },
};
