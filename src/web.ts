// src/web.ts
import { OsamStorageCore, StorageAdapter, OsamStorageConfig } from './core';

const WebAdapter: StorageAdapter = {
  getFileInfo: async (file: any) => {
    if (typeof window === 'undefined') throw new Error("WebAdapter can only be used in a browser environment.");
    if (!(file instanceof File) && !(file instanceof Blob)) {
      throw new Error("Input must be a File or Blob object.");
    }
    
    // 🌟 THE FIX: Only try to read the name if it is specifically a File
    const fileName = file instanceof File ? file.name : "upload.bin";

    return { size: file.size, name: fileName };
  },

  createChunkFormData: async ({ fileInput, start, end, chunkIndex, fileId, size }) => {
    const chunk = fileInput.slice(start, end);
    const formData = new FormData();
    
    formData.append("chunk", chunk, "chunk.bin");
    formData.append("chunkIndex", chunkIndex.toString());
    formData.append("fileId", fileId);
    formData.append("totalFileSize", size.toString());

    return formData;
  }
};

export class OsamStorage extends OsamStorageCore {
  constructor(options: Omit<OsamStorageConfig, 'adapter'>) {
    super({ ...options, adapter: WebAdapter });
  }
}