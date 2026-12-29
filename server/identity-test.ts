import assert from "node:assert/strict";
import { mock } from "node:test";
import { generateKeyPairSync, sign, createHash } from "node:crypto";
import { Client } from "ldapts";
import { loginUrl, callback, directory } from "./auth.ts";
import type { DB } from "./db.ts";

export async function identityCheck(db: DB) {
  const issuer = "https://identity.example.test";
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  process.env.OIDC_ISSUER = issuer;
  process.env.OIDC_CLIENT_ID = "netkit-test";
  process.env.OIDC_SECRET = "fixture";
  process.env.OIDC_GROUP_CLAIM = "groups";
  process.env.AD_URL = "ldaps://directory.example.test";
  process.env.AD_DOMAIN = "example.test";
  process.env.AD_BASE = "DC=example,DC=test";
  process.env.AD_GROUPS = JSON.stringify({
    "CN=Readers,DC=example,DC=test": "viewer",
  });
  let auth = new URL(issuer);
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const fake = mock.method(
    globalThis,
    "fetch",
    async (input: string, options: RequestInit) => {
      const u = new URL(input);
      assert.equal(u.origin, issuer);
      if (u.pathname === "/.well-known/openid-configuration")
        return Response.json({
          issuer,
          authorization_endpoint: issuer + "/authorize",
          token_endpoint: issuer + "/token",
          jwks_uri: issuer + "/keys",
          id_token_signing_alg_values_supported: ["RS256"],
          response_types_supported: ["code"],
          subject_types_supported: ["public"],
        });
      if (u.pathname === "/keys")
        return Response.json({
          keys: [
            {
              ...publicKey.export({ format: "jwk" }),
              kid: "fixture",
              alg: "RS256",
              use: "sig",
            },
          ],
        });
      assert.equal(u.pathname, "/token");
      const body = new URLSearchParams(String(options.body));
      assert.equal(
        createHash("sha256")
          .update(body.get("code_verifier")!)
          .digest("base64url"),
        auth.searchParams.get("code_challenge"),
      );
      const now = Math.floor(Date.now() / 1000);
      const claims = {
        iss: issuer,
        sub: "sample-user",
        iat: now,
        exp: now + 60,
        aud: "netkit-test",
        nonce: auth.searchParams.get("nonce"),
        groups: ["network"],
      };
      const data =
        encode({ alg: "RS256", kid: "fixture" }) + "." + encode(claims);
      return Response.json({
        token_type: "Bearer",
        access_token: "fixture",
        id_token:
          data +
          "." +
          sign("sha256", Buffer.from(data), privateKey).toString("base64url"),
      });
    },
  );
  const bind = mock.method(Client.prototype, "bind", async (upn: string) => {
    assert.equal(upn, "alex@example.test");
  });
  const search = mock.method(Client.prototype, "search", async () => ({
    searchEntries: [
      {
        objectGUID: Buffer.alloc(16, 1),
        displayName: "Alex",
        memberOf: ["CN=Readers,DC=example,DC=test"],
      },
    ],
  }));
  const unbind = mock.method(Client.prototype, "unbind", async () => {});
  try {
    const origin = "https://network.example.test";
    const result = await loginUrl(db, origin);
    auth = new URL(result.url);
    const redirect = new URL(origin + "/api/callback");
    redirect.searchParams.set("state", auth.searchParams.get("state")!);
    redirect.searchParams.set("code", "sample");
    assert.equal((await callback(db, redirect, result.flow)).role, "editor");
    await assert.rejects(callback(db, redirect, result.flow));
    assert.equal((await directory("alex", "fixture")).role, "viewer");
    assert.equal(bind.mock.callCount(), 1);
    assert.equal(unbind.mock.callCount(), 1);
  } finally {
    fake.mock.restore();
    bind.mock.restore();
    search.mock.restore();
    unbind.mock.restore();
  }
}
