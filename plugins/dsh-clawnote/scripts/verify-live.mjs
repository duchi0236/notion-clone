// Read-only live check against a running ClawNote.
//   node scripts/verify-live.mjs [baseUrl]
import { apply } from "../lib/index.js";

const baseUrl = process.argv[2] || process.env.CLAWNOTE_BASE_URL || "http://127.0.0.1:32182";

const tools = [];
await apply({ tools: { register: (definition) => tools.push(definition) } }, { baseUrl });

const search = tools.find((tool) => tool.name === "clawnote_search");
const read = tools.find((tool) => tool.name === "clawnote_read_document");

try {
  const result = await search.execute({ query: "*", limit: 3 }, {});
  console.log(`ClawNote ${baseUrl}: 找到 ${result.count} 条最近内容`);
  for (const item of result.results) {
    console.log(`- [${item.type}] ${item.title} (${item.id})`);
  }
  if (result.results[0]) {
    const document = await read.execute({ id: result.results[0].id }, {});
    console.log(`读取《${document.document.title}》成功`);
  }
} catch (error) {
  console.error("FAIL", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
