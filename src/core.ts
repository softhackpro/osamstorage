// src/core.ts

// 1. Define the Adapter structure so TS knows what methods are available
export interface StorageAdapter {
  getFileInfo: (fileInput: any) => Promise<{ size: number; name: string }>;
  createChunkFormData: (params: {
    fileInput: any;
    start: number;
    end: number;
    chunkIndex: number;
    fileId: string;
    name: string;
    size: number;
  }) => Promise<FormData>;
  cleanup?: () => Promise<void>;
}

// 2. Define what options the user can pass into the upload method
export interface UploadOptions {
  onProgress?: (percent: number) => void;
  onSuccess?: (data: any) => void;
  onError?: (error: any) => void;
  userAuthHeader?: string;
}

// 3. Define the constructor arguments
export interface OsamStorageConfig {
  getToken: () => Promise<string> | string;
  adapter: StorageAdapter;
  baseUrl?: string;
  chunkSize?: number;
}

export class OsamStorageCore {
  // Tell TS about the class properties
  getToken: () => Promise<string> | string;
  adapter: StorageAdapter;
  baseUrl: string;
  chunkSize: number;

  constructor({ getToken, adapter, baseUrl = "https://storage.osamtech.com", chunkSize = 5 * 1024 * 1024 }: OsamStorageConfig) {
    if (typeof getToken !== 'function') throw new Error("getToken function is required.");
    if (!adapter) throw new Error("An environment adapter is required.");
    
    this.getToken = getToken;
    this.adapter = adapter;
    this.baseUrl = baseUrl;
    this.chunkSize = chunkSize;
  }

  _generateFileId(): string {
    return Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
  }

  async upload(fileInput: any, options: UploadOptions = {}): Promise<any> {
    const { onProgress, onSuccess, onError, userAuthHeader } = options;
    const fileId = this._generateFileId();

    try {
      // 1. Get File Info via Adapter
      const { size, name } = await this.adapter.getFileInfo(fileInput);
      const totalChunks = Math.ceil(size / this.chunkSize);

      // 2. Get Temp Token
      const tempToken = await this.getToken();
      if (!tempToken) throw new Error("Failed to retrieve temporary token.");

      // 3. Upload Chunks Iteratively
      for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
        const start = chunkIndex * this.chunkSize;
        const end = Math.min(start + this.chunkSize, size);

        const formData = await this.adapter.createChunkFormData({
          fileInput, start, end, chunkIndex, fileId, name, size
        });

        const uploadUrl = `${this.baseUrl}/api/media/upload-chunk?token=${tempToken}`;
        
        const response = await fetch(uploadUrl, {
          method: "POST",
          headers: { 
            // TS prefers ternary operators for dynamic object keys over &&
            ...(userAuthHeader ? { "Authorization": userAuthHeader } : {}) 
          },
          body: formData,
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.message || `Chunk ${chunkIndex} failed.`);
        }

        if (onProgress) {
          onProgress(Math.round(((chunkIndex + 1) / totalChunks) * 100));
        }
      }

      // 4. Merge Chunks
      const mergeUrl = `${this.baseUrl}/api/media/merge-chunks?token=${tempToken}`;
      const mergeResponse = await fetch(mergeUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(userAuthHeader ? { "Authorization": userAuthHeader } : {})
        },
        body: JSON.stringify({ fileId, fileName: name, totalChunks }),
      });

      const finalData = await mergeResponse.json();
      if (!mergeResponse.ok) throw new Error(finalData.message || "Merge failed.");

      if (this.adapter.cleanup) await this.adapter.cleanup();
      if (onSuccess) onSuccess(finalData);
      
      return finalData;
    } catch (error: any) {
      if (this.adapter.cleanup) await this.adapter.cleanup();
      if (onError) onError(error);
      throw error;
    }
  }
}