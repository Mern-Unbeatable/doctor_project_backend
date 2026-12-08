const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const multer = require("multer");
const { env } = require("../config/env");
const { HttpError } = require("./http/errors");

const ROOT = path.join(process.cwd(), "uploads");

const TYPES = {
  "image/jpeg": ".jpg",
  "image/jfif": ".jfif",
  "image/pjpeg": ".jfif",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const IMAGE_MESSAGE = {
  en: "Image must be JPG, JFIF, PNG, WEBP, or GIF.",
  bn: "ছবি JPG, JFIF, PNG, WEBP বা GIF হতে হবে।",
};

function imageExtension(file) {
  const mime = (file.mimetype || "").toLowerCase();
  const name = (file.originalname || "").toLowerCase();
  if (TYPES[mime]) {
    if ((mime === "image/jpeg" || mime === "image/pjpeg") && name.endsWith(".jfif")) return ".jfif";
    return TYPES[mime];
  }
  if (name.endsWith(".jfif") && (mime === "" || mime === "application/octet-stream")) return ".jfif";
  return null;
}

function publicBase(req) {
  if (env.PUBLIC_BASE_URL) return env.PUBLIC_BASE_URL.replace(/\/$/, "");

  const host = ((req && (req.get("x-forwarded-host") || req.get("host"))) || "").split(",")[0].trim();
  if (!host) return "https://doctor-api.maktechgroup.tech";

  const forwarded = req.get("x-forwarded-proto");
  const proto = forwarded ? forwarded.split(",")[0].trim() : req.protocol;
  return `${proto}://${host}`;
}

function storedPath(imageUrl) {
  if (!imageUrl || typeof imageUrl !== "string") return null;

  let pathname = imageUrl;
  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
    try {
      pathname = new URL(imageUrl).pathname;
    } catch {
      return null;
    }
  }

  if (!pathname.startsWith("/uploads/")) return null;
  const relative = pathname.slice("/uploads/".length);
  if (!relative || relative.includes("..") || path.isAbsolute(relative)) return null;

  const full = path.resolve(ROOT, relative);
  if (!full.startsWith(path.resolve(ROOT) + path.sep)) return null;
  return full;
}

function ownImageUrl(imageUrl, baseUrl) {
  const full = storedPath(imageUrl);
  if (!full) return null;
  const relative = path.relative(ROOT, full).split(path.sep).join("/");
  return `${baseUrl}/uploads/${relative}`;
}

async function saveImage(file, folder, baseUrl) {
  const ext = imageExtension(file);
  if (!ext || !file.buffer) {
    throw new HttpError(400, IMAGE_MESSAGE.en);
  }

  const filename = `${crypto.randomUUID()}${ext}`;
  const dir = path.join(ROOT, folder);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, filename), file.buffer);
  return `${baseUrl}/uploads/${folder}/${filename}`;
}

async function removeStoredImage(imageUrl) {
  const full = storedPath(imageUrl);
  if (!full) return;
  await fs.unlink(full).catch(() => {});
}

function uploadParser(parser) {
  return function uploadMiddleware(req, _res, next) {
    const type = req.headers["content-type"] || "";
    if (!type.toLowerCase().includes("multipart/form-data")) {
      next();
      return;
    }

    parser(req, _res, (error) => {
      if (!error) {
        next();
        return;
      }
      if (error instanceof HttpError) {
        next(error);
        return;
      }
      if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
        next(
          new HttpError(
            400,
            req.locale === "bn" ? "ছবি ৫ এমবির বেশি হতে পারবে না।" : "Image must be 5 MB or smaller.",
          ),
        );
        return;
      }
      next(new HttpError(400, req.locale === "bn" ? "ছবি আপলোড করা যায়নি।" : "Image could not be uploaded."));
    });
  };
}

function imageParser(files) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files },
    fileFilter(req, file, callback) {
      if (!imageExtension(file)) {
        callback(new HttpError(400, req.locale === "bn" ? IMAGE_MESSAGE.bn : IMAGE_MESSAGE.en));
        return;
      }
      callback(null, true);
    },
  });
}

const DOCUMENT_TYPES = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const DOCUMENT_LIMIT = 25 * 1024 * 1024;

function documentExtension(file) {
  const mime = (file.mimetype || "").toLowerCase();
  const name = (file.originalname || "").toLowerCase();
  if (DOCUMENT_TYPES[mime]) return DOCUMENT_TYPES[mime];
  if (mime === "" || mime === "application/octet-stream") {
    if (name.endsWith(".pdf")) return ".pdf";
    if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return ".jpg";
    if (name.endsWith(".png")) return ".png";
    if (name.endsWith(".webp")) return ".webp";
  }
  return null;
}

function uploadDocument(fieldName = "file") {
  const parser = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: DOCUMENT_LIMIT, files: 1 },
    fileFilter(req, file, callback) {
      if (!documentExtension(file)) {
        callback(
          new HttpError(
            400,
            req.locale === "bn" ? "ফাইল PDF, JPG, PNG বা WEBP হতে হবে।" : "File must be PDF, JPG, PNG, or WEBP.",
          ),
        );
        return;
      }
      callback(null, true);
    },
  }).single(fieldName);

  return function uploadDocumentMiddleware(req, res, next) {
    const type = req.headers["content-type"] || "";
    if (!type.toLowerCase().includes("multipart/form-data")) {
      next();
      return;
    }
    parser(req, res, (error) => {
      if (!error) {
        next();
        return;
      }
      if (error instanceof HttpError) {
        next(error);
        return;
      }
      if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
        next(
          new HttpError(
            400,
            req.locale === "bn" ? "ফাইল ২৫ এমবির বেশি হতে পারবে না।" : "File must be 25 MB or smaller.",
          ),
        );
        return;
      }
      next(new HttpError(400, req.locale === "bn" ? "ফাইল আপলোড করা যায়নি।" : "File could not be uploaded."));
    });
  };
}

async function saveDocument(file, baseUrl) {
  const ext = documentExtension(file);
  if (!ext || !file.buffer) {
    throw new HttpError(400, "File must be PDF, JPG, PNG, or WEBP.");
  }
  const filename = `${crypto.randomUUID()}${ext}`;
  const dir = path.join(ROOT, "documents");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, filename), file.buffer);
  return `${baseUrl}/uploads/documents/${filename}`;
}

function uploadImage(fieldName = "image") {
  return uploadParser(imageParser(1).single(fieldName));
}

function uploadImages(fieldNames) {
  return uploadParser(imageParser(fieldNames.length).fields(fieldNames.map((name) => ({ name, maxCount: 1 }))));
}

function uploadNamedImages(fields) {
  const total = fields.reduce((sum, field) => sum + field.maxCount, 0);
  return uploadParser(imageParser(total).fields(fields));
}

module.exports = {
  uploadImage,
  uploadImages,
  uploadNamedImages,
  uploadDocument,
  saveImage,
  saveDocument,
  removeStoredImage,
  storedFilePath: storedPath,
  ownImageUrl,
  publicBase,
};
