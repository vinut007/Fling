import { api } from "./api";
import { deriveKey } from "./crypto";
import type { CreateTransferResponse } from "../../shared/types";

export interface FileMeta {
  name: string;
  size: number;
  type: string;
}

export type UploadPhase = "signing" | "uploading" | "verifying" | "done";

export interface UploadState {
  phase: UploadPhase;
  fileName: string;
  fileIndex: number;
  overallLoaded: number;
  overallTotal: number;
  percent: number;
}

/** PUT a file straight into R2 via a presigned URL (bytes never hit the Worker). */
function putFile(
  url: string,
  file: File,
  onChunk: (loaded: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onChunk(e.loaded);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Upload failed (HTTP ${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error("Network error during upload — check your connection."));
    xhr.onabort = () => reject(new Error("Upload cancelled."));
    xhr.send(file);
  });
}

export interface DispatchOptions {
  message?: string;
  password?: string;
}

export interface DispatchResult {
  id: string;
  url: string;
  expiresAt: number;
}

/**
 * Full cloud flow: create transfer -> PUT files to R2 -> verify -> get link.
 */
export async function dispatch(
  files: File[],
  opts: DispatchOptions,
  onState: (s: UploadState) => void,
): Promise<DispatchResult> {
  const total = files.reduce((n, f) => n + f.size, 0);
  let loaded = 0;

  const report = (
    phase: UploadPhase,
    fileIndex: number,
    fileName: string,
    fileLoaded = 0,
  ) =>
    onState({
      phase,
      fileName,
      fileIndex,
      overallLoaded: loaded + fileLoaded,
      overallTotal: total,
      percent: Math.min(100, Math.round(((loaded + fileLoaded) / total) * 100)),
    });

  report("signing", 0, files[0]?.name ?? "");

  const passwordKey = opts.password ? await deriveKey(opts.password, "dl") : undefined;

  const created = await api<CreateTransferResponse>("/api/transfers", {
    method: "POST",
    body: JSON.stringify({
      files: files.map((f) => ({ name: f.name, size: f.size, type: f.type })),
      message: opts.message || undefined,
      passwordKey,
    }),
  });

  const byIndex = new Map(created.uploadUrls.map((u) => [u.index, u.url]));
  const failed: number[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const url = byIndex.get(i);
    if (!url) {
      failed.push(i);
      continue;
    }
    report("uploading", i, file.name, 0);
    try {
      await putFile(url, file, (chunk) => report("uploading", i, file.name, chunk));
      loaded += file.size;
      report("uploading", i, file.name, 0);
    } catch (e) {
      failed.push(i);
      if (failed.length === files.length) throw e; // total failure — surface it
    }
  }

  report("verifying", files.length - 1, files[files.length - 1]?.name ?? "");
  try {
    await api<{ ok: boolean; url: string }>(`/api/transfers/${created.id}/complete`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  } catch (e) {
    const detail = (e as { payload?: { missing?: number[] } }).payload;
    const missing = detail?.missing ?? failed;
    if (missing.length) {
      throw new Error(
        `Upload incomplete for ${missing.length} file(s) — a slow connection may have dropped. Please retry those files.`,
      );
    }
    throw e;
  }

  report("done", 0, "");
  return { id: created.id, url: `/d/${created.id}`, expiresAt: created.expiresAt };
}
