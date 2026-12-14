// Hourly trigger: asks the hub to pull the last complete hour from every vendor connection.
export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil((async () => {
      const res = await env.HUB.fetch("https://amplab.radiostar11.workers.dev/api/cron/pull", {
        headers: { authorization: `Bearer ${env.CRON_SECRET}` },
      });
      console.log("cron pull", res.status, (await res.text()).slice(0, 300));
    })());
  },
};
