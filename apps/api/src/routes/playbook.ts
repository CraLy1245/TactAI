import { Hono } from "hono";
import { z } from "zod";
import { prisma } from "../db.js";

const playbookRoutes = new Hono();

const playbookCreateSchema = z.object({
  tag: z.string().min(1).max(30),
  title: z.string().min(1).max(80),
  content: z.string().min(1).max(1500),
  scenarioNote: z.string().max(300).default(""),
  source: z.enum(["preset", "custom", "review", "screenshot"]).default("custom"),
});

const playbookUpdateSchema = z.object({
  tag: z.string().min(1).max(30).optional(),
  title: z.string().min(1).max(80).optional(),
  content: z.string().min(1).max(1500).optional(),
  scenarioNote: z.string().max(300).optional(),
});

playbookRoutes.get("/", async (c) => {
  const tag = c.req.query("tag");
  const items = await prisma.playbookItem.findMany({
    where: tag && tag !== "全部" ? { tag } : undefined,
    orderBy: [{ createdAt: "desc" }],
  });

  return c.json({
    items: items.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    })),
  });
});

playbookRoutes.post("/", async (c) => {
  const body = await c.req.json();
  const parsed = playbookCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "参数校验失败", details: parsed.error.flatten() }, 400);
  }

  const created = await prisma.playbookItem.create({
    data: {
      tag: parsed.data.tag.trim(),
      title: parsed.data.title.trim(),
      content: parsed.data.content.trim(),
      scenarioNote: parsed.data.scenarioNote.trim(),
      source: parsed.data.source,
    },
  });

  return c.json(
    {
      item: {
        ...created,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      },
    },
    201
  );
});

playbookRoutes.put("/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const parsed = playbookUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "参数校验失败", details: parsed.error.flatten() }, 400);
  }

  const exists = await prisma.playbookItem.findUnique({ where: { id } });
  if (!exists) {
    return c.json({ error: "话术不存在" }, 404);
  }

  const updated = await prisma.playbookItem.update({
    where: { id },
    data: {
      ...(parsed.data.tag !== undefined ? { tag: parsed.data.tag.trim() } : {}),
      ...(parsed.data.title !== undefined ? { title: parsed.data.title.trim() } : {}),
      ...(parsed.data.content !== undefined ? { content: parsed.data.content.trim() } : {}),
      ...(parsed.data.scenarioNote !== undefined
        ? { scenarioNote: parsed.data.scenarioNote.trim() }
        : {}),
    },
  });

  return c.json({
    item: {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    },
  });
});

playbookRoutes.delete("/:id", async (c) => {
  const id = c.req.param("id");
  const exists = await prisma.playbookItem.findUnique({ where: { id } });
  if (!exists) {
    return c.json({ error: "话术不存在" }, 404);
  }

  await prisma.playbookItem.delete({ where: { id } });
  return c.json({ ok: true, id });
});

export default playbookRoutes;
