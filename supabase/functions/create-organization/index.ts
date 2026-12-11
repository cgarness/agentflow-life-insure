const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve((request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  return Response.json(
    { error: "Standalone organization provisioning is retired." },
    { status: 410, headers: { ...corsHeaders, "Cache-Control": "no-store" } },
  );
});
