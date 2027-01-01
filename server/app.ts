import {
  readRows,
  writeRows,
  affected,
  withinBudget,
  inventoryLimit,
} from "./inventory.ts";
import Fastify, { type FastifyRequest, type FastifyReply } from "fastify";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rate from "@fastify/rate-limit";
import send from "@fastify/send";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type { PoolClient } from "pg";
import {
  database,
  required,
  token,
  digest,
  matches,
  derive,
  transaction,
  audit,
  verify,
} from "./db.ts";
import { directory, loginUrl, callback, role, type Identity } from "./auth.ts";
import {
  validate,
  schema,
  transition,
  scope,
  type Plan,
  type Segment,
} from "../src/plan.ts";
import { archive } from "./archive.ts";
import { demoAccounts } from "../src/demo-accounts.ts";
class Failure extends Error {
  statusCode: number;
  constructor(code: number) {
    super(String(code));
    this.statusCode = code;
  }
}
const fail = (code: number): never => {
  throw new Failure(code);
};
type User = {
  tenant: string;
  vrf: string;
  id: string;
  label: string;
  role: string;
  provider: string;
  rights: string[];
};
const columns = "a.id,a.label,a.provider,a.role,p.rights,a.tenant,a.vrf";
const binding = {
  tenant: z.string().trim().max(120),
  vrf: z.string().trim().max(120),
};
const visible = (user: User, n: Segment) =>
  user.rights.includes("manage") || scope(user) === scope(n);
function project(user: User, plan: Plan): Plan {
  return { version: 1, nets: plan.nets.filter((n) => visible(user, n)) };
}
const userQuery =
  "SELECT " +
  columns +
  " FROM nk.sessions s JOIN nk.accounts a ON a.id=s.account JOIN nk.permissions p ON p.role=a.role WHERE s.token=$1 AND s.expires>now() AND NOT a.disabled";
const notify = "SELECT pg_notify('netkit_update',$1)";
export async function build(sandbox?: { resetAt: number; release: string }) {
  if (
    sandbox &&
    (process.env.AD_URL ||
      process.env.OIDC_ISSUER ||
      process.env.AUDIT_BUCKET ||
      !/^postgres:\/\/netkit_runtime:[\w-]+@127\.0\.0\.1:5432\/demo_[0-9a-f]{24}$/.test(
        required("DATABASE_URL"),
      ))
  )
    throw Error("Demo requires an isolated disposable database");
  const origin = required("PUBLIC_ORIGIN"),
    secure = origin.startsWith("https:");
  if (
    new URL(origin).origin !== origin ||
    (!secure && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))
  )
    throw Error("Use HTTPS or local origin");
  if (required("AUDIT_KEY").length < 40) throw Error("Short audit key");
  const options = {
    secure,
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
  };
  const sid = sandbox
      ? secure
        ? "__Host-nk-demo"
        : "nk-demo"
      : secure
        ? "__Host-nk"
        : "nk",
    flow = sid + "flow";
  const methods = {
    local: process.env.LOCAL_LOGIN !== "off",
    ad: !!process.env.AD_URL,
    oidc: !!process.env.OIDC_ISSUER,
  };
  const db = database(),
    app = Fastify({
      bodyLimit: 256_000,
      requestTimeout: 30000,
      trustProxy: process.env.TRUSTED_PROXY || false,
    });
  await app.register(cookie);
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: secure ? [] : null,
      },
    },
    referrerPolicy: { policy: "no-referrer" },
  });
  await app.register(rate, { max: sandbox ? 600 : 240, timeWindow: 60000 });
  const loginLimit = { config: { rateLimit: { max: 12, timeWindow: 60000 } } };
  const index = (await readFile("dist/index.html", "utf8")).replace(
    "<head>",
    '<head><meta name="netkit-team" content="1">' +
      (sandbox
        ? '<meta name="team-demo" content="' + sandbox.resetAt + '">'
        : ""),
  );
  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    const code = err instanceof z.ZodError ? 400 : (err.statusCode ?? 500);
    if (code >= 500) console.error("Request failed", req.id, err.name);
    reply.code(code).send({ error: code });
  });
  app.addHook("onRequest", async (req, reply) => {
    if (sandbox && Date.now() >= sandbox.resetAt) fail(503);
    if (req.headers.host !== new URL(origin).host) fail(403);
    if (req.url.startsWith("/api/"))
      reply.header("Cache-Control", "private, no-store");
    if (
      !["GET", "HEAD"].includes(req.method) &&
      (req.headers.origin !== origin ||
        req.headers["x-netkit"] !== "1" ||
        !req.headers["content-type"]?.startsWith("application/json"))
    )
      fail(403);
  });
  app.get("/", async (_, res) =>
    res.type("text/html").header("Cache-Control", "no-store").send(index),
  );
  app.get("/index.html", async (_, res) => res.redirect("/"));
  async function staticFile(
    req: FastifyRequest,
    res: FastifyReply,
    path: string,
  ) {
    const result = await send(req.raw, path, {
      root: resolve("dist"),
      index: false,
    });
    if (result.type !== "file")
      return res
        .code(result.statusCode >= 400 ? result.statusCode : 404)
        .send();
    return res
      .code(result.statusCode)
      .headers(result.headers)
      .send(result.stream);
  }
  app.get("/assets/:name", async (req, res) => {
    const { name } = z
      .object({
        name: z.string().regex(/^[A-Za-z0-9_-]+\.(js|css|woff2|ttf)$/),
      })
      .parse(req.params);
    return staticFile(req, res, "assets/" + name);
  });
  for (const file of [
    "manifest.webmanifest",
    "logo.svg",
    "icon192.png",
    "icon512.png",
    "mask512.png",
    "font-licenses.txt",
    "license.txt",
    "third-party-licenses.txt",
  ])
    app.get("/" + file, async (req, res) => staticFile(req, res, file));
  app.get("/health", async (_, reply) => {
    if (sandbox)
      reply
        .header("Access-Control-Allow-Origin", "https://wm87.github.io")
        .header("Cross-Origin-Resource-Policy", "cross-origin")
        .header("Cache-Control", "no-store");
    await db.query(
      "SELECT revision FROM nk.inventory LEFT JOIN nk.networks ON false",
    );
    return { ready: true, sandbox };
  });
  const hash = (req: FastifyRequest) => digest(req.cookies[sid] || "");
  async function authorized(
    req: FastifyRequest,
    right: string,
    client?: PoolClient,
  ): Promise<User> {
    const user = (
      await (client ?? db).query(
        userQuery + (client ? " FOR SHARE OF a,p" : ""),
        [hash(req)],
      )
    ).rows[0];
    if (!user) fail(401);
    if (right && !user.rights.includes(right)) {
      if (!client)
        await transaction(db, (c) =>
          audit(c, user.id, "access.denied", {
            method: req.method,
            route: req.routeOptions.url,
            right,
          }),
        );
      fail(403);
    }
    return user;
  }
  app.get("/api/session", async (req) => ({
    methods,
    sandbox,
    user: (await db.query(userQuery, [hash(req)])).rows[0] ?? null,
  }));
  async function login(
    identity:
      Identity | { provider: "local"; subject: string; encoded: string },
    req: FastifyRequest,
    res: FastifyReply,
  ) {
    const raw = token();
    await transaction(db, async (c) => {
      const { provider, subject } = identity;
      let account = (
        await c.query(
          "SELECT * FROM nk.accounts WHERE provider=$1 AND subject=$2 FOR UPDATE",
          [provider, subject],
        )
      ).rows[0];
      if (account?.disabled) fail(401);
      if (identity.provider === "local") {
        if (!account || account.password !== identity.encoded) fail(401);
      } else if (!account) {
        account = (
          await c.query(
            "INSERT INTO nk.accounts(provider,subject,label,role) VALUES($1,$2,$3,$4) RETURNING *",
            [provider, subject, identity.label, identity.role],
          )
        ).rows[0];
        await audit(c, account.id, "account.provisioned", {
          provider,
          role: account.role,
          label: account.label,
        });
      } else if (!account.managed && account.role !== identity.role) {
        await c.query("UPDATE nk.accounts SET role=$1 WHERE id=$2", [
          identity.role,
          account.id,
        ]);
        await c.query("DELETE FROM nk.sessions WHERE account=$1", [account.id]);
        await audit(c, account.id, "account.mapped", {
          from: account.role,
          to: identity.role,
        });
      }
      await c.query("DELETE FROM nk.sessions WHERE token=$1", [hash(req)]);
      await c.query(
        "INSERT INTO nk.sessions VALUES($1,$2,now()+interval '1 hour')",
        [digest(raw), account.id],
      );
      await audit(c, account.id, "session.login", {
        provider,
        label: account.label,
      });
    });
    res.setCookie(sid, raw, { ...options, maxAge: 3600 });
  }
  async function denied(provider: string) {
    await transaction(db, (c) =>
      audit(c, "anonymous", "session.denied", { provider }),
    );
    fail(401);
  }
  app.post("/api/login", loginLimit, async (req, res) => {
    const { provider, name, password } = z
      .object({
        provider: z.enum(["ad", "local"]),
        name: z.string().trim().min(1).max(100),
        password: z.string().min(1).max(512),
      })
      .parse(req.body);
    if (!methods[provider]) fail(403);
    try {
      if (provider === "ad")
        await login(await directory(name, password), req, res);
      else {
        const subject = name.toLowerCase();
        const encoded = (
          await db.query(
            "SELECT password FROM nk.accounts WHERE provider='local' AND subject=$1",
            [subject],
          )
        ).rows[0]?.password;
        if (!(await matches(password, encoded))) fail(401);
        await login({ provider, subject, encoded }, req, res);
      }
    } catch {
      return denied(provider);
    }
    return { ok: true };
  });
  app.get("/api/oidc", loginLimit, async (_, res) => {
    if (!methods.oidc) fail(404);
    const result = await loginUrl(db, origin);
    return res
      .setCookie(flow, result.flow, { ...options, maxAge: 300 })
      .redirect(result.url);
  });
  app.get("/api/callback", loginLimit, async (req, res) => {
    if (!methods.oidc) fail(404);
    res.clearCookie(flow, options);
    try {
      await login(
        await callback(db, new URL(origin + req.url), req.cookies[flow] ?? ""),
        req,
        res,
      );
    } catch {
      return denied("oidc");
    }
    return res.redirect("/");
  });
  app.post("/api/logout", async (req, res) => {
    await transaction(db, async (c) => {
      const { rows } = await c.query(
        "DELETE FROM nk.sessions WHERE token=$1 RETURNING account",
        [hash(req)],
      );
      if (rows.length) await audit(c, rows[0].account, "session.logout");
    });
    res.clearCookie(sid, options);
    return { ok: true };
  });
  app.get("/api/networks", async (req) => {
    const actor = await authorized(req, "read");
    const { revision, start, limit, q } = z
      .strictObject({
        revision: z.uuid().optional(),
        start: z.coerce
          .number()
          .int()
          .min(0)
          .max(Number.MAX_SAFE_INTEGER)
          .default(0),
        limit: z.coerce.number().int().min(1).max(500).default(100),
        q: z.string().trim().max(120).default(""),
      })
      .parse(req.query);
    if (start && !revision) fail(400);
    return transaction(db, async (c) => {
      const row = (await c.query("SELECT revision FROM nk.inventory FOR SHARE"))
        .rows[0];
      if (revision && revision !== row.revision) fail(409);
      const domain = actor.rights.includes("manage") ? null : scope(actor);
      const filter =
        "($1::text IS NULL OR domain=$1) AND ($2::text='' OR strpos(lower(concat_ws(' ',data->>'name',data->>'site',data->>'tenant',data->>'vrf',data->>'cidr',vlan)),lower($2))>0)";
      const total = Number(
        (
          await c.query(
            "SELECT count(*) AS total FROM nk.networks WHERE " + filter,
            [domain, q],
          )
        ).rows[0].total,
      );
      const page = await c.query(
        "SELECT data FROM nk.networks WHERE " +
          filter +
          " ORDER BY seq LIMIT $3 OFFSET $4",
        [domain, q, limit, start],
      );
      return {
        revision: row.revision,
        total,
        next: start + limit < total ? start + limit : null,
        nets: page.rows.map((r) => r.data),
      };
    });
  });
  app.get("/api/plan", async (req) => {
    const user = await authorized(req, "read");
    const { known } = z.object({ known: z.uuid().optional() }).parse(req.query);
    return transaction(db, async (c) => {
      const { revision } = (
        await c.query("SELECT revision FROM nk.inventory FOR SHARE")
      ).rows[0];
      return {
        revision,
        plan:
          known === revision
            ? null
            : await readRows(
                c,
                user.rights.includes("manage") ? null : scope(user),
              ),
      };
    });
  });
  app.get("/api/history", async (req) => {
    const actor = await authorized(req, "read");
    const { before } = z
      .object({
        before: z
          .string()
          .regex(/^\d{1,18}$/)
          .optional(),
      })
      .parse(req.query);
    return (
      await db.query(
        "SELECT seq,entry FROM nk.history WHERE ($1::text IS NULL OR domain=$1) AND ($2::bigint IS NULL OR seq<$2) ORDER BY seq DESC LIMIT 100",
        [actor.rights.includes("manage") ? null : scope(actor), before ?? null],
      )
    ).rows;
  });
  const capacity = inventoryLimit(!!sandbox);
  const planLimit = sandbox
    ? 8 * 1024 * 1024
    : Number(process.env.NETKIT_PLAN_BYTES ?? 64 * 1024 * 1024);
  if (!Number.isSafeInteger(planLimit) || planLimit < 1024)
    throw Error("Invalid NETKIT_PLAN_BYTES");
  app.put(
    "/api/plan",
    {
      bodyLimit: planLimit,
      onRequest: async (req) => {
        await authorized(req, "write");
      },
      config: { rateLimit: { max: sandbox ? 30 : 120, timeWindow: 60000 } },
    },
    async (req) => {
      await authorized(req, "write");
      const body = z
        .union([
          z.strictObject({ revision: z.uuid(), plan: z.unknown() }),
          z.strictObject({
            revision: z.uuid(),
            delta: z.strictObject({
              upsert: schema.shape.nets,
              remove: z.array(z.string().min(1).max(120)),
            }),
          }),
        ])
        .parse(req.body);
      return transaction(db, async (c) => {
        const actor = await authorized(req, "write", c);
        const { revision } = (
          await c.query("SELECT revision FROM nk.inventory FOR UPDATE")
        ).rows[0];
        if (revision !== body.revision) fail(409);
        if ("delta" in body) {
          if (body.delta.upsert.some((n) => !visible(actor, n))) fail(403);
          try {
            body.delta.upsert = validate({
              version: 1,
              nets: body.delta.upsert,
            }).nets;
          } catch {
            return fail(422);
          }
        }
        const before = {
          revision,
          plan:
            "delta" in body ? await affected(c, body.delta) : await readRows(c),
        };
        const proposed = (() => {
          try {
            if ("plan" in body) return validate(body.plan);
            const current = project(actor, before.plan);
            const visibleNets = new Map(current.nets.map((n) => [n.id, n]));
            const touched = new Set<string>();
            for (const id of body.delta.remove) {
              if (!visibleNets.delete(id)) return fail(422);
              touched.add(id);
            }
            for (const net of body.delta.upsert) {
              if (touched.has(net.id)) return fail(422);
              touched.add(net.id);
              visibleNets.set(net.id, net);
            }
            return validate({ version: 1, nets: [...visibleNets.values()] });
          } catch {
            return fail(422);
          }
        })();
        if (proposed.nets.some((n) => !visible(actor, n))) fail(403);
        const hidden = (before.plan as Plan).nets.filter(
          (n) => !visible(actor, n),
        );
        const reserved = new Set(hidden.map((n) => n.id));
        if (proposed.nets.some((n) => reserved.has(n.id))) fail(403);
        const updated = (() => {
          try {
            return transition(
              before.plan,
              { version: 1, nets: [...hidden, ...proposed.nets] },
              actor.id,
              actor.rights.includes("manage"),
            );
          } catch {
            return fail(403);
          }
        })();
        const plan: Plan = { version: 1, nets: updated.nets };
        await c.query(
          "INSERT INTO nk.history(domain,entry) SELECT item->>'domain',item FROM jsonb_array_elements($1::jsonb) item",
          [JSON.stringify(updated.changes)],
        );
        const old = new Map((before.plan as Plan).nets.map((n) => [n.id, n]));
        const changed = plan.nets.filter(
          (n) => !isDeepStrictEqual(old.get(n.id), n),
        );
        for (const n of plan.nets) old.delete(n.id);
        await writeRows(c, changed, [...old.keys()]);
        if (!(await withinBudget(c, capacity))) fail(413);
        const { rows } = await c.query(
          "UPDATE nk.inventory SET revision=gen_random_uuid() RETURNING revision",
        );
        await audit(c, actor.id, "inventory.updated", {
          from: before.revision,
          to: rows[0].revision,
          removed: [...old.keys()],
          changed,
        });
        await c.query(notify, ["plan"]);
        if ("delta" in body)
          return {
            revision: rows[0].revision,
            changes: updated.changes
              .filter(
                (h) =>
                  actor.rights.includes("manage") || h.domain === scope(actor),
              )
              .slice(-1),
          };
        return {
          revision: rows[0].revision,
          plan: {
            ...project(actor, plan),
            changes: updated.changes
              .filter(
                (h) =>
                  actor.rights.includes("manage") || h.domain === scope(actor),
              )
              .slice(-1),
          },
        };
      });
    },
  );
  app.get("/api/admin", async (req) => {
    await authorized(req, "manage");
    return {
      users: (
        await db.query(
          "SELECT id,label,role,provider,managed,disabled,tenant,vrf FROM nk.accounts ORDER BY label",
        )
      ).rows,
      roles: (await db.query("SELECT * FROM nk.permissions ORDER BY role"))
        .rows,
    };
  });
  app.post("/api/users", async (req) => {
    await authorized(req, "manage");
    const { name, access, tenant, vrf } = z
      .object({
        tenant: binding.tenant.default(""),
        vrf: binding.vrf.default(""),
        name: z.string().regex(/^[a-zA-Z0-9._-]{2,64}$/),
        access: role,
      })
      .parse(req.body);
    const password = token(),
      encoded = await derive(password);
    return transaction(db, async (c) => {
      const actor = await authorized(req, "manage", c);
      if (sandbox) {
        await c.query("SELECT pg_advisory_xact_lock(71602003)");
        if (
          (await c.query("SELECT count(*)::int AS total FROM nk.accounts"))
            .rows[0].total >= 24
        )
          fail(429);
      }
      const user = (
        await c.query(
          "INSERT INTO nk.accounts(provider,subject,label,role,password,tenant,vrf) VALUES('local',$1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id",
          [name.toLowerCase(), name, access, encoded, tenant, vrf],
        )
      ).rows[0];
      if (!user) fail(409);
      await audit(c, actor.id, "account.created", {
        id: user.id,
        name,
        role: access,
        tenant,
        vrf,
      });
      return { password };
    });
  });
  app.patch("/api/users", async (req) => {
    const data = z
      .object({
        id: z.uuid(),
        access: role,
        disabled: z.boolean(),
        managed: z.boolean(),
        tenant: binding.tenant.optional(),
        vrf: binding.vrf.optional(),
      })
      .parse(req.body);
    return transaction(db, async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(71602003)");
      const actor = await authorized(req, "manage", c);
      if (data.id === actor.id) fail(403);
      if (
        sandbox &&
        (
          await c.query(
            "SELECT 1 FROM nk.accounts WHERE id=$1 AND subject=ANY($2::text[])",
            [data.id, demoAccounts],
          )
        ).rowCount
      )
        fail(403);
      const { rowCount } = await c.query(
        "UPDATE nk.accounts SET role=$1,disabled=$2,managed=$3,tenant=COALESCE($5,tenant),vrf=COALESCE($6,vrf) WHERE id=$4",
        [
          data.access,
          data.disabled,
          data.managed,
          data.id,
          data.tenant,
          data.vrf,
        ],
      );
      if (!rowCount) fail(404);
      await c.query("DELETE FROM nk.sessions WHERE account=$1", [data.id]);
      await audit(c, actor.id, "account.updated", data);
      await c.query(notify, ["auth"]);
      return { ok: true };
    });
  });
  app.put("/api/roles", async (req) => {
    const data = z
      .object({
        name: z.enum(["viewer", "editor", "auditor"]),
        rights: z.array(z.enum(["read", "write", "audit"])).max(3),
      })
      .parse(req.body);
    if (data.rights.includes("write") && !data.rights.includes("read"))
      fail(400);
    return transaction(db, async (c) => {
      const actor = await authorized(req, "manage", c);
      await c.query("UPDATE nk.permissions SET rights=$1 WHERE role=$2", [
        data.rights,
        data.name,
      ]);
      await c.query(
        "DELETE FROM nk.sessions WHERE account IN (SELECT id FROM nk.accounts WHERE role=$1)",
        [data.name],
      );
      await audit(c, actor.id, "role.updated", data);
      await c.query(notify, ["auth"]);
      return { ok: true };
    });
  });
  app.post("/api/password", loginLimit, async (req) => {
    const actor = await authorized(req, "");
    if (sandbox && demoAccounts.some((name) => name === actor.label)) fail(403);
    if (actor.provider !== "local") fail(403);
    const { current, password } = z
      .object({
        current: z.string().max(512),
        password: z.string().min(16).max(512),
      })
      .parse(req.body);
    const encoded = (
      await db.query("SELECT password FROM nk.accounts WHERE id=$1", [actor.id])
    ).rows[0].password;
    if (!(await matches(current, encoded))) fail(403);
    const next = await derive(password);
    return transaction(db, async (c) => {
      const result = await c.query(
        "UPDATE nk.accounts SET password=$1 WHERE id=$2 AND password=$3",
        [next, actor.id, encoded],
      );
      if (!result.rowCount) fail(409);
      await c.query("DELETE FROM nk.sessions WHERE account=$1", [actor.id]);
      await audit(c, actor.id, "password.changed");
      await c.query(notify, ["auth"]);
      return { ok: true };
    });
  });
  app.get("/api/audit", async (req) => {
    const actor = await authorized(req, "audit");
    const { before } = z
      .object({
        before: z
          .string()
          .regex(/^\d{1,18}$/)
          .optional(),
      })
      .parse(req.query);
    const entries = (
      await db.query(
        "SELECT * FROM nk.audit WHERE ($1::bigint IS NULL OR seq<$1) ORDER BY seq DESC LIMIT 50",
        [before ?? null],
      )
    ).rows;
    const pending = (
      await db.query(
        "SELECT count(*) FROM nk.audit a LEFT JOIN nk.archive b USING(seq) WHERE b.seq IS NULL",
      )
    ).rows[0].count;
    if (!actor.rights.includes("manage"))
      for (const item of entries) {
        const { seq, at, action } = JSON.parse(item.body);
        item.body = JSON.stringify({ seq, at, action, redacted: true });
      }
    return { entries, archive: !!process.env.AUDIT_BUCKET, pending };
  });
  app.get(
    "/api/verify",
    { config: { rateLimit: { max: 5, timeWindow: 60000 } } },
    async (req) => {
      await authorized(req, "audit");
      return verify(db);
    },
  );
  const streams = new Set<() => void>();
  app.get("/api/events", async (req, res) => {
    await authorized(req, "");
    res.hijack();
    res.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-store",
      "X-Accel-Buffering": "no",
      Connection: "keep-alive",
    });
    const refresh = () => {
      if (!res.raw.writableEnded && !res.raw.writableNeedDrain)
        res.raw.write("data: refresh\n\n");
    };
    streams.add(refresh);
    refresh();
    const timer = setInterval(async () => {
      try {
        await authorized(req, "");
        refresh();
      } catch {
        res.raw.write("event: expired\ndata: 1\n\n");
        res.raw.end();
      }
    }, 15000);
    res.raw.on("close", () => {
      clearInterval(timer);
      streams.delete(refresh);
    });
  });
  let closing = false;
  async function listen() {
    if (closing) return;
    try {
      const c = await db.connect();
      const receive = () => streams.forEach((f) => f());
      let released = false;
      function release() {
        if (released) return;
        released = true;
        app.server.off("close", release);
        c.off("notification", receive);
        c.off("error", retry);
        c.release(true);
      }
      function retry() {
        if (released) return;
        release();
        if (!closing) setTimeout(listen, 2500).unref();
      }
      c.once("error", retry);
      c.on("notification", receive);
      try {
        await c.query("LISTEN netkit_update");
      } catch {
        retry();
        return;
      }
      if (closing) release();
      else if (!released) app.server.once("close", release);
    } catch {
      if (!closing) setTimeout(listen, 2500).unref();
    }
  }
  await listen();
  let running = false;
  const cleanup = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await db.query("DELETE FROM nk.sessions WHERE expires<=now()");
      await db.query("DELETE FROM nk.flows WHERE expires<=now()");
      if (process.env.AUDIT_BUCKET) await archive(db);
    } catch {
      console.error("Maintenance or archive failed; check pending events");
    } finally {
      running = false;
    }
  }, 10000);
  cleanup.unref();
  app.addHook("preClose", async () => {
    closing = true;
    clearInterval(cleanup);
    app.server.closeAllConnections();
  });
  app.addHook("onClose", async () => {
    await db.end();
  });
  return app;
}
