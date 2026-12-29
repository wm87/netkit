import * as oidc from "openid-client";
import { Client } from "ldapts";
import { required, digest, token, type DB } from "./db.ts";
import { readFileSync } from "node:fs";
import { z } from "zod";
export const role = z.enum(["viewer", "editor", "auditor", "admin"]);
export type Role = z.infer<typeof role>;
export type Identity = {
  provider: "ad" | "oidc";
  subject: string;
  label: string;
  role: Role;
};
export function mapGroups(provider: "AD" | "OIDC", groups: unknown) {
  const rules = z
    .record(z.string(), role)
    .parse(JSON.parse(required(provider + "_GROUPS")));
  const names = new Set(
    Array.isArray(groups)
      ? groups.filter((g) => typeof g === "string")
      : [groups],
  );
  const roles = Object.entries(rules)
    .filter(([g]) => names.has(g))
    .map(([, v]) => v);
  const granted = (["admin", "editor", "auditor", "viewer"] as const).find(
    (v) => roles.includes(v),
  );
  if (!granted) throw Error("Missing entitlement");
  return granted;
}
export async function directory(
  name: string,
  password: string,
): Promise<Identity> {
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(name) || !password)
    throw Error("Invalid credentials");
  const url = required("AD_URL");
  if (new URL(url).protocol !== "ldaps:") throw Error("LDAPS required");
  const client = new Client({
    url,
    connectTimeout: 4000,
    timeout: 6000,
    tlsOptions: {
      minVersion: "TLSv1.2",
      rejectUnauthorized: true,
      ca: process.env.AD_CA ? readFileSync(process.env.AD_CA) : undefined,
    },
  });
  try {
    const upn = name + "@" + required("AD_DOMAIN");
    if (!/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(upn))
      throw Error("Invalid UPN");
    await client.bind(upn, password);
    const { searchEntries } = await client.search(required("AD_BASE"), {
      scope: "sub",
      filter:
        "(&(objectCategory=person)(objectClass=user)(userPrincipalName=" +
        upn +
        ")(sAMAccountName=" +
        name +
        "))",
      sizeLimit: 2,
      attributes: ["objectGUID", "memberOf", "displayName"],
      explicitBufferAttributes: ["objectGUID"],
    });
    const user = searchEntries[0];
    if (
      searchEntries.length !== 1 ||
      !Buffer.isBuffer(user.objectGUID) ||
      user.objectGUID.length !== 16
    )
      throw Error("Invalid directory entry");
    return {
      provider: "ad",
      subject: user.objectGUID.toString("hex"),
      label: String(user.displayName || upn),
      role: mapGroups("AD", user.memberOf),
    };
  } finally {
    await client.unbind().catch(() => {});
  }
}
let config: oidc.Configuration | undefined;
async function provider() {
  if (!config) {
    const issuer = new URL(required("OIDC_ISSUER"));
    if (issuer.protocol !== "https:") throw Error("HTTPS required");
    config = await oidc.discovery(
      issuer,
      required("OIDC_CLIENT_ID"),
      required("OIDC_SECRET"),
    );
    oidc.enableNonRepudiationChecks(config);
  }
  return config;
}
export async function loginUrl(pool: DB, origin: string) {
  const client = await provider(),
    state = oidc.randomState(),
    nonce = oidc.randomNonce(),
    verifier = oidc.randomPKCECodeVerifier(),
    flow = token();
  await pool.query(
    "INSERT INTO nk.flows VALUES ($1,$2,now()+interval '5 minutes')",
    [digest(flow), { state, nonce, verifier }],
  );
  const url = oidc.buildAuthorizationUrl(client, {
    redirect_uri: origin + "/api/callback",
    scope: process.env.OIDC_SCOPE || "openid profile",
    state,
    nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: "S256",
  });
  return { flow, url: url.href };
}
export async function callback(
  pool: DB,
  url: URL,
  flow: string,
): Promise<Identity> {
  const data = (
    await pool.query(
      "DELETE FROM nk.flows WHERE token=$1 AND expires>now() RETURNING data",
      [digest(flow)],
    )
  ).rows[0]?.data;
  if (!data) throw Error("Flow expired");
  const client = await provider();
  const result = await oidc.authorizationCodeGrant(client, url, {
    pkceCodeVerifier: data.verifier,
    expectedNonce: data.nonce,
    expectedState: data.state,
    idTokenExpected: true,
  });
  const claims = result.claims();
  if (!claims?.sub) throw Error("Missing identity");
  return {
    provider: "oidc",
    subject: JSON.stringify([claims.iss, claims.sub]),
    label: String(claims.name || claims.preferred_username || claims.sub),
    role: mapGroups("OIDC", claims[process.env.OIDC_GROUP_CLAIM || "groups"]),
  };
}
