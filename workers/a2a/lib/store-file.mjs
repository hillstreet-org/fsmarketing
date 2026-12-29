// File-backed task store: restart-safe, atomic writes, no dependencies.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export function createFileStore(filePath) {
  const tasks = new Map();
  try {
    const raw = readFileSync(filePath, "utf8");
    for (const task of JSON.parse(raw).tasks || []) tasks.set(task.id, task);
  } catch {
    // first run: empty store
  }

  function persist() {
    mkdirSync(dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp`;
    writeFileSync(tmp, JSON.stringify({ tasks: [...tasks.values()] }, null, 2));
    renameSync(tmp, filePath);
  }

  return {
    async get(id) {
      return tasks.get(id) || null;
    },
    async put(task) {
      tasks.set(task.id, task);
      persist();
      return task;
    },
    async list({ contextId, status, pageSize = 50, pageToken } = {}) {
      let items = [...tasks.values()];
      if (contextId) items = items.filter((task) => task.contextId === contextId);
      if (status) items = items.filter((task) => task.status?.state === status);
      items.sort((a, b) => String(a.metadata?.createdAt || "").localeCompare(String(b.metadata?.createdAt || "")));
      const offset = Number.parseInt(pageToken || "0", 10) || 0;
      const page = items.slice(offset, offset + pageSize);
      const next = offset + page.length < items.length ? String(offset + page.length) : undefined;
      return { tasks: page, nextPageToken: next };
    },
  };
}
