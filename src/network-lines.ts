import { validate, type Segment } from "./plan.ts";

// Limit the unfinished record even on malformed, newline-free input.
export async function* networks(chunks: AsyncIterable<Uint8Array>) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let tail = "",
    line = 0;
  function parse(raw: string): Segment {
    line++;
    try {
      return validate({ version: 1, nets: [JSON.parse(raw)] }).nets[0];
    } catch {
      throw Error("NDJSON · " + line);
    }
  }
  for await (const chunk of chunks) {
    const parts = decoder.decode(chunk, { stream: true }).split("\n");
    parts[0] = tail + parts[0];
    tail = parts.pop()!;
    for (const part of parts) {
      if (part.length > 4194304) throw Error("NDJSON > 4 Mi · " + (line + 1));
      yield parse(part);
    }
    if (tail.length > 4194304) throw Error("NDJSON > 4 Mi · " + (line + 1));
  }
  tail += decoder.decode();
  if (tail) yield parse(tail);
  if (!line) throw Error("NDJSON · 0");
}
export async function* slices(file: Blob, signal: AbortSignal) {
  for (let i = 0; i < file.size; i += 65536) {
    signal.throwIfAborted();
    yield new Uint8Array(await file.slice(i, i + 65536).arrayBuffer());
  }
}
