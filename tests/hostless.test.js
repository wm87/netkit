import { test } from "node:test";
import assert from "node:assert/strict";
import { rollout, publish, stable } from "../scripts/hostless.js";

const before = { sha: "old", version: "a" },
  next = { sha: "new", version: "b" };
const wait = async () => {};
function setup({
  current = true,
  healthy = true,
  failed = [],
  wrong = [],
} = {}) {
  const commits = [];
  let active;
  const check = async (version) => healthy && !wrong.includes(version);
  const call = async (id, body) => {
    if (!id) {
      active = body.commit;
      commits.push(active);
      return { id: active };
    }
    assert.equal(id, active);
    return {
      gitCommitHash: id,
      status: failed.includes(id) ? "DEPLOYMENT_FAILED" : "DEPLOYED",
    };
  };
  const run = () =>
    rollout(before, next, {
      wait,
      check,
      isCurrent: async () => current,
      deploy: (sha, version) => publish(sha, version, { call, wait, check }),
    });
  return { commits, run };
}
test("Hostless blocks stale revisions and missing rollback baselines", async () => {
  for (const option of [{ current: false }, { healthy: false }]) {
    const { commits, run } = setup(option);
    await assert.rejects(run);
    assert.deepEqual(commits, []);
  }
});
test("Hostless releases only the candidate on success", async () => {
  const { commits, run } = setup();
  await run();
  assert.deepEqual(commits, ["new"]);
});
test("Hostless restores the previous commit for build and live failures", async () => {
  for (const option of [{ failed: ["new"] }, { wrong: ["b"] }]) {
    const { commits, run } = setup(option);
    await assert.rejects(run, /Verified rollback to old/);
    assert.deepEqual(commits, ["new", "old"]);
  }
});
test("Hostless distinguishes a failed recovery", async () => {
  const { run } = setup({ failed: ["new", "old"] });
  await assert.rejects(run, /ROLLBACK UNCONFIRMED/);
});
test("Hostless requires three consecutive healthy results", async () => {
  const values = [true, true, false, true, true, true];
  assert.equal(await stable(async () => values.shift(), wait, 5), false);
});
