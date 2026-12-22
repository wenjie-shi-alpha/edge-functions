const handlers = [];
const testEnv = {
  OPENAI_API_KEY: "test-only",
  PINECONE_API_KEY_US_EAST_1: "test-only",
  PINECONE_INDEX_NAME: "sample",
  OPENSEARCH_DOMAIN: "https://localhost:9200",
  OPENSEARCH_REGION: "us-east-1",
  BIGQUERY_KEY: btoa("{}"),
};
for (const [name, value] of Object.entries(testEnv)) Deno.env.set(name, value);
const original = Deno.serve;
try {
  Deno.serve = (handler) => handlers.push(handler);
  for (const name of ["bigquery_search","edu_search","internal_search","internet_search","kg_generate"]) {
    const before = handlers.length;
    await import("./supabase/functions/" + name + "/index.ts");
    if (handlers.length !== before + 1) throw new Error(name + ": missing handler");
    const handler = handlers.at(-1);
    for (const [method, status] of [["POST", 401], ["OPTIONS", 204], ["GET", 405]]) {
      const response = await handler(new Request("http://localhost", { method }));
      if (response.status !== status) throw new Error(name + ": " + method);
    }
    console.log(name, "OK");
  }
} finally {
  Deno.serve = original;
}
