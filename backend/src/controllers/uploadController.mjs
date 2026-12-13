import { saveUploadedFile } from "../config/storage.mjs";
import { requireAdmin } from "../middleware/auth.mjs";
import { sendJson } from "../middleware/errorHandler.mjs";
import { HttpError } from "../utils/httpError.mjs";
import { parseMultipartBody } from "../utils/multipart.mjs";

export async function handleAdminUpload(req, res) {
  requireAdmin(req);
  const { fields, files } = await parseMultipartBody(req);
  if (!files.length) {
    throw new HttpError(400, "No asset file received in upload request.");
  }

  const file = files[0];
  const requestedKind = String(fields.kind || "image").toLowerCase();
  const kind =
    requestedKind === "model"
      ? "model"
      : requestedKind === "model-resource"
        ? "model-resource"
        : "image";

  const saved = saveUploadedFile({
    filename: file.filename,
    buffer: file.buffer,
    kind,
  });

  sendJson(res, 201, saved);
}
