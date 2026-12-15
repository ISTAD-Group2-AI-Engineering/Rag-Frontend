import type { UploadFileEntry } from "@/lib/types";

interface FsEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
}

interface FsFileEntry extends FsEntry {
  file: (cb: (file: File) => void, err?: (e: unknown) => void) => void;
}

interface FsDirReader {
  readEntries: (cb: (entries: FsEntry[]) => void, err?: (e: unknown) => void) => void;
}

interface FsDirEntry extends FsEntry {
  createReader: () => FsDirReader;
}

async function readAllDirectoryEntries(reader: FsDirReader): Promise<FsEntry[]> {
  const results: FsEntry[] = [];
  while (true) {
    const batch = await new Promise<FsEntry[]>((resolve) => {
      reader.readEntries(
        (entries) => resolve(entries),
        () => resolve([]),
      );
    });
    if (batch.length === 0) break;
    results.push(...batch);
  }
  return results;
}

async function collectEntriesFromFs(
  entry: FsEntry,
  folderPrefix: string,
): Promise<UploadFileEntry[]> {
  if (entry.isFile) {
    const file = await new Promise<File | null>((resolve) => {
      (entry as FsFileEntry).file(
        (f) => resolve(f),
        () => resolve(null),
      );
    });
    if (!file) return [];
    return [{ file, folderName: folderPrefix }];
  }

  if (entry.isDirectory) {
    const dirEntry = entry as FsDirEntry;
    const nextFolder = folderPrefix ? `${folderPrefix}/${entry.name}` : entry.name;
    const children = await readAllDirectoryEntries(dirEntry.createReader());
    const collected: UploadFileEntry[] = [];
    for (const child of children) {
      const sub = await collectEntriesFromFs(child, nextFolder);
      collected.push(...sub);
    }
    return collected;
  }

  return [];
}

export async function extractDropEntries(dataTransfer: DataTransfer): Promise<{
  entries: UploadFileEntry[];
  includedFolder: boolean;
}> {
  const items = Array.from(dataTransfer.items || []);
  const fsEntries: FsEntry[] = [];
  let includedFolder = false;

  for (const item of items) {
    const getter = (item as DataTransferItem & { webkitGetAsEntry?: () => FsEntry | null })
      .webkitGetAsEntry;
    if (typeof getter === "function") {
      const entry = getter.call(item);
      if (entry) {
        if (entry.isDirectory) includedFolder = true;
        fsEntries.push(entry);
      }
    }
  }

  if (fsEntries.length > 0) {
    const all: UploadFileEntry[] = [];
    for (const entry of fsEntries) {
      const collected = await collectEntriesFromFs(entry, "");
      all.push(...collected);
    }
    return { entries: all, includedFolder };
  }

  const fallbackFiles = Array.from(dataTransfer.files || []).map((file) => ({
    file,
    folderName: "",
  }));
  return { entries: fallbackFiles, includedFolder: false };
}

export function folderFromRelativePath(file: File): string {
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || "";
  if (!rel.includes("/")) return "";
  const parts = rel.split("/");
  parts.pop();
  return parts.join("/");
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
