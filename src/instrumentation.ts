export async function register() {
  // Run background auto-sync strictly on the live Node.js server runtime (never during build/Edge)
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production" && process.env.ENABLE_AUTO_SYNC !== "true") return;
  if (globalThis.__hcZohoAutoSyncActive) return;

  const intervalMinutes = Math.max(
    5,
    Number(process.env.AUTO_SYNC_INTERVAL_MINUTES || 15)
  );
  const intervalMs = intervalMinutes * 60 * 1000;

  globalThis.__hcZohoAutoSyncActive = true;
  globalThis.__hcZohoAutoSyncIntervalMin = intervalMinutes;

  const tick = async (reason: string) => {
    try {
      const [{ readDb }, { runZohoSync }] = await Promise.all([
        import("@/lib/db/store"),
        import("@/lib/zoho-sync-service"),
      ]);
      const db = await readDb();
      if (!db.zoho.refreshToken || !db.zoho.clientId || !db.zoho.clientSecret) {
        return;
      }
      const res = await runZohoSync({
        userId: null,
        userName: `Auto-Sync (${intervalMinutes}m · ${reason})`,
      });
      if (res.ok) {
        console.log(
          `[HC Auto-Sync] OK (${reason}): fetched=${res.run.recordsFetched}, inserted=${res.run.recordsInserted}, skipped=${res.run.recordsSkipped}`
        );
      } else {
        console.warn(`[HC Auto-Sync] Skipped/Failed (${reason}): ${res.error}`);
      }
    } catch (err) {
      console.error("[HC Auto-Sync] Unexpected error:", err);
    } finally {
      globalThis.__hcZohoAutoSyncNextRunAt = new Date(Date.now() + intervalMs).toISOString();
    }
  };

  // First sync 45 seconds after server startup so Postgres & Next.js are fully warm
  globalThis.__hcZohoAutoSyncNextRunAt = new Date(Date.now() + 45_000).toISOString();
  const bootTimer = setTimeout(() => {
    void tick("startup");
    const recurring = setInterval(() => {
      void tick("interval");
    }, intervalMs);
    recurring.unref?.();
  }, 45_000);
  bootTimer.unref?.();

  console.log(`[HC Auto-Sync] Background Zoho scheduler enabled (every ${intervalMinutes} minutes)`);
}
