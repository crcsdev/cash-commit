// Ajuste automatico da foto de perfil (pedido do Caio em
// 19/12/2026, issue #51): o usuario escolhe qualquer foto, sem
// limite visivel. Se ela passar do teto que o servidor aceita
// (256 KB, foto guardada em base64 no banco e baixada em varias
// telas), ela e redimensionada para no maximo 512px no maior
// lado e recomprimida em JPEG com qualidade caindo ate caber --
// o mesmo que o app STOIC ja fazia no ProfilePage. O teto do
// servidor continua como seguranca; quem some e a recusa na tela.
import * as ImageManipulator from "expo-image-manipulator";
import { File, Paths } from "expo-file-system";
import { Image, Platform } from "react-native";

export const MAX_AVATAR_BYTES = 256 * 1024;
const MAX_DIMENSION = 512;
const QUALITIES = [0.85, 0.65, 0.45, 0.3];

export type PickedAvatar = {
  bytes: Uint8Array;
  mimeType: string;
  uri?: string;
};

/** Devolve a foto pronta para enviar (<= 256 KB) ou null se nem
 *  comprimindo coube (praticamente so imagem corrompida). */
export async function fitAvatarImage(
  picked: PickedAvatar,
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  if (picked.bytes.byteLength <= MAX_AVATAR_BYTES) {
    return { bytes: picked.bytes, mimeType: picked.mimeType };
  }
  return Platform.OS === "web" ? fitOnWeb(picked) : fitOnNative(picked);
}

async function fitOnWeb(
  picked: PickedAvatar,
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const blob = new Blob([picked.bytes as BlobPart], { type: picked.mimeType });
  const bitmap = await loadBitmap(blob);
  if (!bitmap) return null;
  try {
    for (const maxDimension of [MAX_DIMENSION, 320, 256]) {
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.drawImage(bitmap.source, 0, 0, width, height);
      for (const quality of QUALITIES) {
        const out = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", quality),
        );
        if (out && out.size <= MAX_AVATAR_BYTES) {
          return {
            bytes: new Uint8Array(await out.arrayBuffer()),
            mimeType: "image/jpeg",
          };
        }
      }
    }
    return null;
  } finally {
    bitmap.close?.();
  }
}

async function loadBitmap(blob: Blob): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  close?: () => void;
} | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Cai para o <img> abaixo (formato que o bitmap recusou).
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new window.Image();
      element.onload = () => resolve(element);
      element.onerror = reject;
      element.src = url;
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return null;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

async function fitOnNative(
  picked: PickedAvatar,
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  let uri = picked.uri;
  if (!uri) {
    const file = new File(Paths.cache, "stoic-avatar-origem");
    file.create({ overwrite: true });
    await file.write(picked.bytes);
    uri = file.uri;
  }
  const size = await new Promise<{ width: number; height: number } | null>(
    (resolve) =>
      Image.getSize(
        uri as string,
        (width, height) => resolve({ width, height }),
        () => resolve(null),
      ),
  );
  for (const maxDimension of [MAX_DIMENSION, 320, 256]) {
    const resize = size
      ? size.width >= size.height
        ? { width: Math.min(size.width, maxDimension) }
        : { height: Math.min(size.height, maxDimension) }
      : { width: maxDimension };
    for (const quality of QUALITIES) {
      const out = await ImageManipulator.manipulateAsync(uri, [{ resize }], {
        compress: quality,
        format: ImageManipulator.SaveFormat.JPEG,
      });
      const candidate = new Uint8Array(
        await (await fetch(out.uri)).arrayBuffer(),
      );
      if (candidate.byteLength <= MAX_AVATAR_BYTES) {
        return { bytes: candidate, mimeType: "image/jpeg" };
      }
    }
  }
  return null;
}
