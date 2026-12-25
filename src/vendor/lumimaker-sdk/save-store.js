import { ERROR, LumiMakerError } from './contract.js';
export function createMemorySaveStore() {
    const records = new Map();
    return {
        get: async (key) => records.get(key) ?? null,
        set: async (key, record) => {
            records.set(key, record);
        },
        remove: async (key) => {
            records.delete(key);
        },
    };
}
const CHUNK = 0x8000;
function toBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
    }
    return btoa(binary);
}
function fromBase64(text) {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1)
        bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
}
function isQuotaError(error) {
    const name = error && typeof error === 'object' ? error.name : '';
    return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
}
function parseStored(raw) {
    if (!raw)
        return null;
    try {
        const value = JSON.parse(raw);
        if (typeof value.data !== 'string' || typeof value.savedAt !== 'number')
            return null;
        return { bytes: fromBase64(value.data), savedAt: value.savedAt };
    }
    catch {
        return null;
    }
}
/**
 * 存在本机浏览器的 localStorage，按 base64 存，不会同步到线上。
 * localStorage 不可用（如被浏览器禁用）时退回内存，只提示一次。
 */
export function createBrowserSaveStore(storage = defaultStorage()) {
    if (!storage) {
        console.warn('[lumimaker-sdk] localStorage 不可用，本地存档只保存在内存里，刷新后丢失');
        return createMemorySaveStore();
    }
    return {
        get: async (key) => parseStored(storage.getItem(key)),
        set: async (key, record) => {
            const value = { data: toBase64(new Uint8Array(record.bytes)), savedAt: record.savedAt };
            try {
                storage.setItem(key, JSON.stringify(value));
            }
            catch (error) {
                if (isQuotaError(error)) {
                    throw new LumiMakerError(ERROR.FAILED, '本地存储空间不足（本地上限约 5MB，线上为 10MB）');
                }
                throw error;
            }
        },
        remove: async (key) => {
            storage.removeItem(key);
        },
    };
}
function defaultStorage() {
    try {
        const storage = globalThis.localStorage;
        if (!storage)
            return null;
        const probe = '__lumimaker_sdk_probe__';
        storage.setItem(probe, '1');
        storage.removeItem(probe);
        return storage;
    }
    catch {
        return null;
    }
}
