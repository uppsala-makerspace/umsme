import { Meteor } from "meteor/meteor";
import crypto from "crypto";
import { createImageStore } from "../imageStore";
import { Routines } from "/imports/common/collections/routines";
import { Tasks } from "/imports/common/collections/tasks";
import { TaskLog } from "/imports/common/collections/taskLog";

/**
 * Images of Att göra: what a routine or a task should look like, and photos
 * of the result in the log. Stored with the "local" backend under
 * `Meteor.settings.private.todoImages.localPath` (ABSOLUTE, shared by admin
 * and the app; include it in the backups).
 *
 * They are for members only, so unlike the workshop images they are served
 * with a signed URL, minted by a method after its own checks, as the receipts
 * are (receiptToken.js): scoped to the stored file and valid a day or two.
 */

export const todoImageStore = createImageStore(
  () => ({ backend: "local", ...(Meteor.settings?.private?.todoImages || {}) }),
  "todoImages",
);

export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/**
 * Store an image given as base64, checked for type and size.
 *
 * @param {{imageBase64: string, mimeType: string}} image
 * @param {string} baseName
 * @returns {Promise<{imageFileId: string, imageMimeType: string}>}
 */
export const storeImage = async ({ imageBase64, mimeType }, baseName) => {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(mimeType)) throw new Meteor.Error("bad-type", "Unsupported image type");
  const buffer = Buffer.from(imageBase64 || "", "base64");
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new Meteor.Error("bad-size", "Image is empty or larger than 10 MB");
  }
  const imageFileId = await todoImageStore.uploadImage({ buffer, baseName, mimeType, date: new Date() });
  return { imageFileId, imageMimeType: mimeType };
};

export const deleteImage = async (fileId) => {
  if (!fileId) return;
  try {
    await todoImageStore.deleteImage(fileId);
  } catch (err) {
    console.error(`[todo/images] could not delete ${fileId}:`, err.message);
  }
};

// --- Signed URLs -------------------------------------------------------------

const DAY_MS = 86_400_000;
const KINDS = { routine: Routines, task: Tasks, log: TaskLog };

let _secret = null;
const secret = () => {
  if (!_secret) {
    const configured = Meteor.settings?.private?.receiptTokenSecret;
    _secret = configured ? `todo:${configured}` : crypto.randomBytes(32).toString("hex");
  }
  return _secret;
};

const sign = (kind, id, fileId, bucket) =>
  crypto.createHmac("sha256", secret()).update(`${kind}:${id}:${fileId}:${bucket}`).digest("base64url");

const verify = (kind, id, fileId, token) => {
  if (!token) return false;
  const today = Math.floor(Date.now() / DAY_MS);
  return [today, today - 1].some((bucket) => {
    const expected = sign(kind, id, fileId, bucket);
    return expected.length === token.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
  });
};

/**
 * The URL of the image of a routine, a task or a log line (`kind`), for one
 * who may see it; null when it has none. A task's inherited image is its
 * routine's: pass the routine.
 */
export const todoImageUrl = (kind, doc) => {
  if (!doc?.imageFileId) return null;
  const token = sign(kind, doc._id, doc.imageFileId, Math.floor(Date.now() / DAY_MS));
  return `/api/todo/${kind}/${encodeURIComponent(doc._id)}/image?v=${encodeURIComponent(doc.imageFileId)}&t=${token}`;
};

/**
 * A WebApp.handlers callback, mounted at /api/todo, that streams an image for
 * a valid token. The file is always the document's own, never the request's.
 */
export const makeTodoImageHandler = () => async (req, res) => {
  const [path, query = ""] = req.url.split("?");
  const match = path.match(/^\/(routine|task|log)\/([^/]+)\/image\/?$/);
  if (!match) {
    res.writeHead(404);
    res.end();
    return;
  }
  if (req.method !== "GET") {
    res.writeHead(405);
    res.end("Only GET is supported");
    return;
  }
  const [, kind] = match;
  const id = decodeURIComponent(match[2]);
  const params = new URLSearchParams(query);
  const doc = await KINDS[kind].findOneAsync(id, { fields: { imageFileId: 1, imageMimeType: 1 } });
  if (!doc?.imageFileId || params.get("v") !== doc.imageFileId || !verify(kind, id, doc.imageFileId, params.get("t") || "")) {
    res.writeHead(403);
    res.end();
    return;
  }
  const etag = `"${doc.imageFileId}"`;
  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304, { ETag: etag, "Cache-Control": "private, max-age=86400" });
    res.end();
    return;
  }
  let buffer;
  try {
    buffer = await todoImageStore.downloadImage(doc.imageFileId);
  } catch (err) {
    console.error(`[todo/images] download failed for ${doc.imageFileId}:`, err.message);
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": doc.imageMimeType || "application/octet-stream",
    "Content-Length": buffer.length,
    "Cache-Control": "private, max-age=86400",
    ETag: etag,
  });
  res.end(buffer);
};
