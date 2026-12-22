import { credentials, InputError, partition, searchParams } from "./supabase/functions/_shared/request.ts";
import { validateGraph } from "./supabase/functions/_shared/graph.ts";

function check(value: unknown) {
  if (!value) throw new Error("unexpected result");
}

function invalid(fn: () => unknown, input = true) {
  try {
    fn();
  } catch (error) {
    if (input && !(error instanceof InputError)) throw error;
    return;
  }
  throw new Error("bad value accepted");
}

Deno.test("decode UTF-8 credentials without mixing header formats", () => {
  const pair = { email: "reader@example.org", password: "密码" };
  const bytes = new TextEncoder().encode(JSON.stringify(pair));
  const headers = new Headers({ "x-api-key": btoa(String.fromCharCode(...bytes)) });
  check(credentials(headers).password === pair.password);
  headers.set("email", pair.email);
  invalid(() => credentials(headers));
  invalid(() => credentials(new Headers()));
});

Deno.test("UTC date partitions reject invalid leap days", () => {
  check(partition("2024-02-29") === "2024-02-29");
  invalid(() => partition("2023-02-29"));
  invalid(() => partition("2024-04-31"));
});

Deno.test("search defaults, bounded windows and deduplicated filters", () => {
  const p = searchParams({ query: " test ", filter: { course: ["LCA", "LCA"] } });
  check(p.query === "test" && p.topK === 5 && p.extK === 0 && p.filter?.course.length === 1);
  invalid(() => searchParams({ query: " " }));
  invalid(() => searchParams({ query: "terms", extK: -1 }));
  invalid(() => searchParams({ query: "terms", topK: 1.5 }));
  invalid(() => searchParams({ query: "terms", filter: { course: [] } }));
});

Deno.test("graph requires distinct nodes and valid relation endpoints", () => {
  const child = { name: "leaf", node_id: "b", children: [] };
  const link = { source_node_id: "a", target_node_id: "b", relation_name: "contains" };
  const root = { name: "root", node_id: "a", children: [child], relations: [link] };
  check(validateGraph(root) === root);
  invalid(() => validateGraph({ ...root, children: [] }), false);
  invalid(() => validateGraph({ ...root, children: [child, child] }), false);
  invalid(() => validateGraph({ ...root, relations: [link, link] }), false);
});
