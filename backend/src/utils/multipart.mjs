import { HttpError } from "./httpError.mjs";

export async function readRawBody(req, maxBytes = 40 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new HttpError(413, "Request payload too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", (err) => reject(err));
  });
}

export async function parseJsonBody(req) {
  const buf = await readRawBody(req, 2 * 1024 * 1024);
  if (buf.length === 0) return {};
  try {
    return JSON.parse(buf.toString("utf8"));
  } catch {
    throw new HttpError(400, "Malformed JSON payload.");
  }
}

export async function parseMultipartBody(req) {
  const contentType = String(req.headers["content-type"] || "");
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!boundaryMatch) {
    throw new HttpError(400, "Expected multipart/form-data with boundary.");
  }

  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const raw = await readRawBody(req, 40 * 1024 * 1024);
  const boundaryBuf = Buffer.from(`--${boundary}`);

  const fields = {};
  const files = [];

  let start = raw.indexOf(boundaryBuf);
  if (start === -1) return { fields, files };

  while (start !== -1) {
    start += boundaryBuf.length;
    if (raw[start] === 0x2d && raw[start + 1] === 0x2d) break; // -- closing boundary
    if (raw[start] === 0x0d && raw[start + 1] === 0x0a) start += 2;

    const next = raw.indexOf(boundaryBuf, start);
    if (next === -1) break;

    // Strip trailing \r\n before next boundary
    let partEnd = next;
    if (raw[partEnd - 2] === 0x0d && raw[partEnd - 1] === 0x0a) partEnd -= 2;

    const headerEnd = raw.indexOf("\r\n\r\n", start);
    if (headerEnd === -1 || headerEnd >= partEnd) {
      start = next;
      continue;
    }

    const headerText = raw.subarray(start, headerEnd).toString("utf8");
    const bodyBuf = raw.subarray(headerEnd + 4, partEnd);

    const dispMatch = headerText.match(/content-disposition:\s*form-data;\s*([^;\r\n]+(?:;\s*[^;\r\n]+)*)/i);
    if (dispMatch) {
      const nameMatch = headerText.match(/name="([^"]+)"/i);
      const fileMatch = headerText.match(/filename="([^"]*)"/i);
      const mimeMatch = headerText.match(/content-type:\s*([^\r\n]+)/i);
      const fieldName = nameMatch ? nameMatch[1] : "field";

      if (fileMatch && fileMatch[1]) {
        files.push({
          fieldName,
          filename: fileMatch[1],
          mimeType: mimeMatch ? mimeMatch[1].trim() : "application/octet-stream",
          buffer: Buffer.from(bodyBuf),
        });
      } else {
        fields[fieldName] = bodyBuf.toString("utf8");
      }
    }

    start = next;
  }

  return { fields, files };
}
