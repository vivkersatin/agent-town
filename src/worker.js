// Agent Town placeholder worker. Production town code lands after Space gameplay verification.
export default {
  async fetch() {
    return new Response(JSON.stringify({ ok: true, app: "agent-town", status: "scaffold" }), {
      headers: { "content-type": "application/json" },
    });
  },
};
