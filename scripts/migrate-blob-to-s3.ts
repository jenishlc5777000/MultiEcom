/**
 * Move every image from Vercel Blob to the S3 bucket saved in Admin → Integrations,
 * then point the live database at the S3 copies and switch storage to S3.
 *
 *   npx tsx scripts/migrate-blob-to-s3.ts           copy files + report (no database writes)
 *   npx tsx scripts/migrate-blob-to-s3.ts --apply   copy files, back up, rewrite the database, use S3
 *
 * Reads MONGODB_URI, AUTH_SECRET and BLOB_READ_WRITE_TOKEN from .env.deploy.local (the live
 * settings). S3 keys come from the database (encrypted with AUTH_SECRET). Files keep their path
 * (nibbea/products/…), so a re-run is safe. Blob files are not deleted.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { AwsClient } from "aws4fetch";
import { list } from "@vercel/blob";
import { BSON, MongoClient, type Document } from "mongodb";

const { EJSON } = BSON;

const APPLY = process.argv.includes("--apply");

function readEnv(key: string) {
  const line = fs.readFileSync(".env.deploy.local", "utf8").split(/\r?\n/).find((l) => l.startsWith(`${key}=`));
  return line?.slice(key.length + 1).trim().replace(/^["']|["']$/g, "") || "";
}

/** Same as src/lib/secrets.ts (that file is server-only). */
function decrypt(stored: unknown, authSecret: string) {
  if (typeof stored !== "string" || !stored.startsWith("enc:v1:")) return "";
  const key = crypto.createHash("sha256").update(`${authSecret}:store-integrations`).digest();
  const [iv, tag, data] = stored.slice(7).split(":").map((p) => Buffer.from(p, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", key, iv!);
  d.setAuthTag(tag!);
  return Buffer.concat([d.update(data!), d.final()]).toString("utf8");
}

const BLOB_HOST = /https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//gi;

async function main() {
  const uri = readEnv("MONGODB_URI");
  const authSecret = readEnv("AUTH_SECRET");
  if (!uri || !authSecret) throw new Error("MONGODB_URI / AUTH_SECRET missing in .env.deploy.local");
  const client = await MongoClient.connect(uri);
  const db = client.db();
  const settings = await db.collection("settings").findOne({ key: "store" });
  const st = (settings?.integrations?.storage ?? {}) as Record<string, string>;

  const bucket = st.s3Bucket;
  const region = st.s3Region && st.s3Region !== "auto" ? st.s3Region : "us-east-1";
  const keyId = st.s3KeyId;
  const secret = decrypt(st.s3Secret, authSecret);
  if (!bucket || !keyId || !secret) throw new Error("S3 bucket/keys not saved in Admin → Integrations (or AUTH_SECRET differs).");
  if (st.s3Endpoint) throw new Error("This script is for Amazon S3 (empty endpoint).");
  const blobToken = decrypt(st.blobToken, authSecret) || readEnv("BLOB_READ_WRITE_TOKEN");
  if (!blobToken) throw new Error("No Vercel Blob token found.");

  const objectBase = `https://${bucket}.s3.${region}.amazonaws.com`;
  const publicBase = (st.s3PublicUrl || objectBase).replace(/\/+$/, "");
  const aws = new AwsClient({ accessKeyId: keyId, secretAccessKey: secret, service: "s3", region });
  console.log(`From Vercel Blob → s3://${bucket} (${region})\nPublic address: ${publicBase}\n`);

  // 1. Copy every Blob file to the same path in S3.
  const blobs: { url: string; pathname: string }[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ token: blobToken, cursor, limit: 1000 });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  console.log(`Blob files: ${blobs.length}`);

  const failed: string[] = [];
  let done = 0;
  const queue = [...blobs];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let b = queue.shift(); b; b = queue.shift()) {
        const target = `${objectBase}/${b.pathname.split("/").map(encodeURIComponent).join("/")}`;
        let lastErr = "";
        for (let attempt = 1; attempt <= 4; attempt++) {
          try {
            // Already copied by an earlier run?
            const head = await aws.fetch(target, { method: "HEAD" });
            if (head.ok) break;
            const src = await fetch(b.url);
            if (!src.ok) throw new Error(`download ${src.status}`);
            const body = new Uint8Array(await src.arrayBuffer());
            const type = src.headers.get("content-type") || "application/octet-stream";
            const signed = await aws.sign(target, { method: "PUT", body, headers: { "content-type": type, "cache-control": "public, max-age=31536000, immutable" } });
            const res = await fetch(signed.url, { method: "PUT", headers: signed.headers, body });
            if (!res.ok) throw new Error(`upload ${res.status} ${(await res.text()).match(/<Code>([^<]+)/)?.[1] ?? ""}`);
            lastErr = "";
            break;
          } catch (e) {
            lastErr = (e as Error).message;
            await new Promise((r) => setTimeout(r, 1500 * attempt));
          }
        }
        if (lastErr) failed.push(`${b.pathname}: ${lastErr}`);
        else if (++done % 25 === 0) console.log(`  copied ${done}/${blobs.length}`);
      }
    }),
  );
  console.log(`Copied ${done}/${blobs.length}${failed.length ? `, FAILED ${failed.length}:\n  ${failed.join("\n  ")}` : ""}`);
  if (failed.length) throw new Error("Some files failed to copy; the database was not changed. Fix and re-run.");

  // Check one copy is publicly readable before pointing the site at S3.
  if (blobs[0]) {
    const probe = await fetch(`${publicBase}/${blobs[0].pathname.split("/").map(encodeURIComponent).join("/")}`);
    if (!probe.ok) throw new Error(`Copies are in S3 but not publicly readable (${probe.status}). Add the public-read bucket policy, then re-run.`);
    console.log("Public read check: OK");
  }

  // 2. Rewrite references in every collection.
  const rewrite = (v: unknown): unknown => {
    if (typeof v === "string") {
      if (/^blob:https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//i.test(v)) {
        return `s3:${decodeURIComponent(new URL(v.slice(5)).pathname.slice(1))}`;
      }
      return v.replace(BLOB_HOST, `${publicBase}/`);
    }
    if (Array.isArray(v)) return v.map(rewrite);
    if (v && typeof v === "object" && v.constructor === Object) {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rewrite(x)]));
    }
    return v;
  };

  const backup: Record<string, Document[]> = {};
  const changes: { coll: string; doc: Document; next: Document }[] = [];
  for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
    if (name.startsWith("system.")) continue;
    for await (const doc of db.collection(name).find({})) {
      const next = rewrite(doc) as Document;
      if (JSON.stringify(EJSON.serialize(next)) !== JSON.stringify(EJSON.serialize(doc))) {
        changes.push({ coll: name, doc, next });
        (backup[name] ??= []).push(doc);
      }
    }
  }
  const per = changes.reduce<Record<string, number>>((a, c) => ((a[c.coll] = (a[c.coll] ?? 0) + 1), a), {});
  console.log(`Documents with Blob image addresses: ${changes.length}`, per);

  if (!APPLY) {
    console.log("\nDry run: files copied, database NOT changed. Re-run with --apply to switch the site to S3.");
    return client.close();
  }

  fs.mkdirSync(".data", { recursive: true }); // git- and Vercel-ignored
  const file = `.data/blob-to-s3-backup-${Date.now()}.json`;
  fs.writeFileSync(file, EJSON.stringify(backup, undefined, 0, { relaxed: false }));
  console.log(`Backup of original documents: ${file}`);
  for (const c of changes) await db.collection(c.coll).replaceOne({ _id: c.doc._id }, c.next);
  await db.collection("settings").updateOne({ key: "store" }, { $set: { "integrations.storage.provider": "s3" } });
  console.log(`Updated ${changes.length} documents. Storage provider set to S3.`);
  await client.close();
}

main().catch((e) => {
  console.error(`\n${(e as Error).message}`);
  process.exit(1);
});
