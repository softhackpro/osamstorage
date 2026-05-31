// src/native.ts
import { OsamStorageCore, StorageAdapter, OsamStorageConfig } from './core';

// @ts-ignore
import * as FileSystem from 'expo-file-system/legacy';

const NativeAdapter: StorageAdapter = {
  getFileInfo: async (uri: any) => {
    if (typeof uri !== 'string') throw new Error("Input must be a file URI string.");
    
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) throw new Error("File does not exist at URI.");
    
    const name = uri.split('/').pop() || "upload.bin";
    return { size: info.size, name };
  },

  createChunkFormData: async ({ fileInput: uri, start, end, chunkIndex, fileId, size }) => {
    const length = end - start;

    // 1. Read the specific chunk into memory
    const chunkBase64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
      position: start,
      length: length,
    });

    // 2. Create a temporary hidden file in the phone's cache for this exact chunk
    const tempChunkUri = `${FileSystem.cacheDirectory}chunk_${fileId}_${chunkIndex}.tmp`;

    // 3. Write the memory to the physical disk
    await FileSystem.writeAsStringAsync(tempChunkUri, chunkBase64, {
      encoding: FileSystem.EncodingType.Base64,
    });

    // 4. Send the physical mini-file so your Backend Multer accepts it natively!
    const formData = new FormData();
    
    // @ts-ignore - React Native has a special FormData syntax for files
    formData.append("chunk", {
      uri: tempChunkUri,
      name: `chunk_${chunkIndex}.bin`,
      type: "application/octet-stream",
    });

    formData.append("chunkIndex", chunkIndex.toString());
    formData.append("fileId", fileId);
    formData.append("totalFileSize", size.toString());

    return formData;
  }
};

export class OsamStorage extends OsamStorageCore {
  constructor(options: Omit<OsamStorageConfig, 'adapter'>) {
    super({ ...options, adapter: NativeAdapter });
  }
}