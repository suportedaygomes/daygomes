import sharp, { type Metadata } from "sharp";
import { MAX_SUBMISSION_UPLOAD_BYTES } from "@/lib/files/submission-upload-limits";

const MAX_IMAGE_EDGE = 2400;
const IMAGE_WEBP_QUALITY = 92;

export type CompressedFile = {
  buffer: Buffer;
  mimeType: string;
  extension: string;
};

export async function compressSubmissionFile(
  file: File,
): Promise<CompressedFile | { error: string }> {
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = file.type || "application/octet-stream";

  if (!bytes.length) {
    return { error: "O arquivo enviado está vazio. Escolha outra foto ou PDF." };
  }

  if (mime.startsWith("image/")) {
    return compressImage(bytes, mime);
  }

  if (bytes.length > MAX_SUBMISSION_UPLOAD_BYTES) {
    return {
      error:
        "Arquivo muito grande para enviar pela plataforma. Use até 4 MB (PDF/Word) ou envie uma foto que será compactada automaticamente.",
    };
  }

  const extension = extensionFromName(file.name) ?? "bin";
  return { buffer: bytes, mimeType: mime, extension };
}

type ResizeOptions = {
  width?: number;
  height?: number;
  fit: "inside";
  withoutEnlargement: true;
};

function buildResizeOptions(metadata: Metadata): ResizeOptions {
  return {
    width: metadata.width && metadata.width > MAX_IMAGE_EDGE ? MAX_IMAGE_EDGE : undefined,
    height: metadata.height && metadata.height > MAX_IMAGE_EDGE ? MAX_IMAGE_EDGE : undefined,
    fit: "inside",
    withoutEnlargement: true,
  };
}

function encodeImage(input: Buffer, resize: ResizeOptions, format: "webp" | "png" | "jpeg") {
  let chain = sharp(input, { failOn: "none" }).rotate().resize(resize);
  if (format === "webp") {
    chain = chain.webp({ quality: IMAGE_WEBP_QUALITY, effort: 4 });
  } else if (format === "png") {
    chain = chain.png({ compressionLevel: 9, palette: false });
  } else {
    chain = chain.jpeg({ quality: 92, mozjpeg: true });
  }
  return chain.toBuffer();
}

function fallbackOriginal(input: Buffer, mime: string): CompressedFile | { error: string } {
  if (input.length > MAX_SUBMISSION_UPLOAD_BYTES) {
    return {
      error:
        "Imagem grande demais e não pôde ser compactada. Envie em PDF ou uma foto menor.",
    };
  }
  const extension =
    mime === "image/png"
      ? "png"
      : mime === "image/jpeg" || mime === "image/jpg"
        ? "jpg"
        : mime === "image/webp"
          ? "webp"
          : "jpg";
  return { buffer: input, mimeType: mime || "image/jpeg", extension };
}

async function compressImage(
  input: Buffer,
  mime: string,
): Promise<CompressedFile | { error: string }> {
  if (!input.length) {
    return { error: "Imagem vazia ou inválida." };
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(input, { failOn: "none" }).rotate().metadata();
  } catch {
    return { error: "Não foi possível ler esta imagem. Tente JPG, PNG ou PDF." };
  }

  const resize = buildResizeOptions(metadata);

  try {
    const webp = await encodeImage(input, resize, "webp");
    if (!webp.length) {
      return fallbackOriginal(input, mime);
    }

    if (mime === "image/png" && webp.length > input.length * 0.95) {
      const png = await encodeImage(input, resize, "png");
      if (png.length > 0 && png.length <= webp.length) {
        return { buffer: png, mimeType: "image/png", extension: "png" };
      }
    }

    if (mime === "image/jpeg" || mime === "image/jpg") {
      const jpeg = await encodeImage(input, resize, "jpeg");
      if (jpeg.length > 0 && jpeg.length <= webp.length * 1.08) {
        return { buffer: jpeg, mimeType: "image/jpeg", extension: "jpg" };
      }
    }

    return { buffer: webp, mimeType: "image/webp", extension: "webp" };
  } catch {
    const original = fallbackOriginal(input, mime);
    if ("error" in original) return original;
    if (!original.buffer.length) {
      return { error: "Não foi possível processar esta imagem. Tente outra foto ou PDF." };
    }
    return original;
  }
}

function extensionFromName(filename: string) {
  const parts = filename.split(".");
  if (parts.length < 2) return null;
  return parts.pop()?.toLowerCase() ?? null;
}