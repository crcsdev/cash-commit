// Guardar/importar arquivos pelo aparelho, sem depender de
// expo-document-picker: usa o expo-file-system (File.pickFileAsync),
// que os apps já têm. Web: download/upload pelo navegador.
// Nativo: compartilhar / seletor de arquivos do sistema.
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { parseKeyFile } from "./client";
import type { StoicKeyFile } from "./types";

function downloadOnWeb(content: string, fileName: string): void {
  const url = URL.createObjectURL(
    new Blob([content], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Guarda o arquivo de chave. Devolve false se o compartilhamento não
 *  estiver disponível no aparelho (aí a tela avisa o usuário). */
export async function saveKeyFile(keyFile: StoicKeyFile): Promise<boolean> {
  const content = JSON.stringify(keyFile, null, 2);
  const fileName = `stoic-key-${keyFile.username}.json`;
  if (Platform.OS === "web") {
    downloadOnWeb(content, fileName);
    return true;
  }
  if (!(await Sharing.isAvailableAsync())) return false;
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(content);
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    dialogTitle: fileName,
  });
  return true;
}

function pickFileOnWeb(accept: string): Promise<File | null> {
  // Na web o expo-file-system não abre seletor; usa o input do navegador.
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0];
      resolve(file ? (file as unknown as File) : null);
    };
    input.oncancel = () => resolve(null);
    input.onerror = () => reject(new Error("Nao foi possivel abrir o seletor de arquivos."));
    input.click();
  });
}

type PickedFile = {
  text: () => Promise<string>;
  arrayBuffer: () => Promise<ArrayBuffer>;
  type?: string;
  name?: string;
  uri?: string;
};

async function pickFile(accept: string, mimeTypes: string): Promise<PickedFile | null> {
  if (Platform.OS === "web") {
    return (await pickFileOnWeb(accept)) as PickedFile | null;
  }
  const picked = await File.pickFileAsync({ mimeTypes });
  if (picked.canceled) return null;
  return picked.result as unknown as PickedFile;
}

/** Abre o seletor e lê o arquivo de chave (null se o usuário cancelar). */
export async function pickKeyFile(): Promise<StoicKeyFile | null> {
  const file = await pickFile(".json,application/json", "*/*");
  if (!file) return null;
  return parseKeyFile(await file.text());
}

/** Abre o seletor de imagem e devolve os bytes (para a foto do perfil). */
export async function pickImageFile(): Promise<{
  bytes: Uint8Array;
  mimeType: string;
  uri?: string;
} | null> {
  const file = await pickFile("image/*", "image/*");
  if (!file) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { bytes, mimeType: file.type || "image/jpeg", uri: file.uri };
}

/** Seletor de qualquer arquivo (anexo do chat): web devolve o Blob
 *  sem ler; nativo devolve uri/nome/tamanho do arquivo escolhido. */
export async function pickAnyFile(): Promise<{
  name: string;
  size: number;
  mimeType: string | null;
  blob?: Blob;
  uri?: string;
} | null> {
  if (Platform.OS === "web") {
    const file = (await pickFileOnWeb("*/*")) as unknown as
      (Blob & { name: string; type: string }) | null;
    if (!file) return null;
    return {
      name: file.name, size: file.size,
      mimeType: file.type || null, blob: file,
    };
  }
  const picked = await File.pickFileAsync({ mimeTypes: "*/*" });
  if (picked.canceled) return null;
  const file = picked.result as unknown as {
    uri: string; name?: string; size?: number; type?: string;
  };
  return {
    name: file.name || "arquivo",
    size: file.size ?? 0,
    mimeType: file.type || null,
    uri: file.uri,
  };
}

/** Guarda um arquivo baixado (ex.: anexo do chat). Web: download do
 *  navegador. Nativo: grava no cache e abre a folha de
 *  compartilhar/salvar do sistema. false = compartilhar indisponivel. */
export async function saveDownloadedFile(
  blob: Blob,
  fileName: string,
  mimeType?: string | null,
): Promise<boolean> {
  const safeName = fileName.replace(/[\\/]/g, "_") || "arquivo";
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = safeName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  }
  if (!(await Sharing.isAvailableAsync())) return false;
  const file = new File(Paths.cache, safeName);
  file.create({ overwrite: true });
  await file.write(new Uint8Array(await blob.arrayBuffer()));
  await Sharing.shareAsync(file.uri, {
    mimeType: mimeType || blob.type || undefined,
    dialogTitle: safeName,
  });
  return true;
}
