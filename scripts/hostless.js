import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const site = "https://wm87-netkit-team.hostless.app";
const api = "https://api.hostless.cloud/v1/apps/wm87-netkit-team/deployments";
const github = "https://api.github.com/repos/wm87/netkit";
const shaPattern = /^[a-f0-9]{40}$/;
// Healthy migration baseline, before GitHub tracked the hostless-team environment.
const baseline = "354f863383403d4f1c839f209947f06a90c97225";

async function request(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw Error(new URL(url).hostname + " HTTP " + res.status);
  return res;
}
async function gh(path) {
  return (
    await request(github + path, {
      headers: { Authorization: "Bearer " + process.env.GH_TOKEN },
    })
  ).json();
}
async function previousCommit() {
  for (let page = 1; page <= 10; page++) {
    const deployments = await gh(
      "/deployments?environment=hostless-team&per_page=30&page=" + page,
    );
    for (const d of deployments) {
      if (!Number.isSafeInteger(d.id) || !shaPattern.test(d.sha))
        throw Error("Invalid deployment record");
      const statuses = await gh("/deployments/" + d.id + "/statuses");
      if (statuses.some((s) => s.state === "success")) return d.sha;
    }
    if (deployments.length < 30) return baseline;
  }
  throw Error("No verified rollback point found");
}

function version(sha) {
  if (!shaPattern.test(sha)) throw Error("Invalid revision");
  const cwd = mkdtempSync(join(tmpdir(), "netkit-release-"));
  const env = { PATH: process.env.PATH };
  try {
    const archive = execFileSync("git", ["archive", sha], {
      maxBuffer: 64 * 1024 * 1024,
      env,
    });
    execFileSync("tar", ["-xf", "-"], { input: archive, cwd, env });
    return execFileSync(
      process.execPath,
      [resolve("scripts/demo-version.js")],
      { cwd, env, encoding: "utf8" },
    ).trim();
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

async function probe(expected) {
  try {
    const query = "?check=" + Date.now();
    const [health, html, session] = await Promise.all([
      request(site + "/health" + query).then((r) => r.json()),
      request(site + "/" + query).then((r) => r.text()),
      request(site + "/api/session" + query).then((r) => r.json()),
    ]);
    return (
      health.ready === true &&
      health.sandbox?.release === expected &&
      html.includes('name="team-demo"') &&
      session.methods?.local === true &&
      session.user === null &&
      session.sandbox?.release === expected
    );
  } catch {
    return false;
  }
}

async function hostless(id = "", body) {
  if (id && !/^[a-zA-Z0-9_-]+$/.test(id))
    throw Error("Invalid Hostless deployment ID");
  const res = await request(api + (id ? "/" + id : ""), {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: process.env.HOSTLESS_TOKEN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const result = await res.json();
  const data = result.data ?? result;
  return data.deployment ?? data;
}
export async function stable(check, wait, attempts = 8) {
  let consecutive = 0;
  for (let i = 0; i < attempts; i++) {
    consecutive = (await check()) ? consecutive + 1 : 0;
    if (consecutive === 3) return true;
    if (i + 1 < attempts) await wait(5000);
  }
  return false;
}

export async function publish(
  sha,
  expected,
  { call = hostless, check = probe, wait = sleep } = {},
) {
  const deployment = await call("", { commit: sha });
  const id = deployment.id ?? deployment._id;
  if (!id) throw Error("Hostless returned no deployment ID");
  const deadline = Date.now() + 15 * 60 * 1000;
  let last = "";
  while (Date.now() < deadline) {
    let current;
    try {
      current = await call(id);
    } catch (e) {
      console.warn("Status unavailable", e.message);
      await wait(12000);
      continue;
    }
    const status = String(current.status ?? "").toUpperCase();
    if (status !== last) {
      console.log("Hostless", id, status);
      last = status;
    }
    if (current.gitCommitHash && current.gitCommitHash !== sha)
      throw Error("Unexpected Hostless commit");
    if (/FAILED|FAILURE|CANCEL|CRASHED|SUPERSEDED|ERROR/.test(status))
      throw Error("Release failed: " + status);
    if (
      /(^|_)(DEPLOYED|SUCCESS|SUCCESSFUL|SUCCEEDED|LIVE|RUNNING|COMPLETED)$/.test(
        status,
      )
    ) {
      if (await stable(() => check(expected), wait, 14)) return;
      throw Error("Release failed HTTPS verification");
    }
    await wait(12000);
  }
  throw Error("Hostless deployment timed out");
}

export async function rollout(
  previous,
  candidate,
  { deploy = publish, check = probe, wait = sleep, isCurrent },
) {
  if (!(await stable(() => check(previous.version), wait)))
    throw Error("No healthy rollback baseline. Deployment blocked.");
  if (!(await isCurrent())) throw Error("Newer main revision found");
  if (previous.sha === candidate.sha) return;
  console.log("Verified fallback", previous.sha, "Deploying", candidate.sha);
  try {
    await deploy(candidate.sha, candidate.version);
    console.log("Verified release", candidate.sha);
  } catch (error) {
    console.error("Candidate failed:", error.message);
    console.log("Restoring tested commit", previous.sha);
    try {
      await deploy(previous.sha, previous.version);
    } catch (recovery) {
      throw Error("ROLLBACK UNCONFIRMED: " + recovery.message, {
        cause: recovery,
      });
    }
    throw Error("Deployment failed. Verified rollback to " + previous.sha, {
      cause: error,
    });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const sha = process.env.GITHUB_SHA;
  if (
    !process.env.HOSTLESS_TOKEN ||
    !process.env.GH_TOKEN ||
    !shaPattern.test(sha)
  )
    throw Error("Missing deployment inputs");
  const prior = await previousCommit();
  await rollout(
    { sha: prior, version: version(prior) },
    { sha, version: version(sha) },
    {
      isCurrent: async () => (await gh("/commits/main")).sha === sha,
    },
  );
}
