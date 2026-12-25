import { API_KEYS, ERROR, LumiMakerError } from './contract.js';
import { detectCurrentMode, platformSdk } from './detect.js';
import { createOfflineSdk, detectPackageRoot } from './offline.js';
import { createOnlineApi } from './online.js';
import { createBrowserSaveStore, createMemorySaveStore } from './save-store.js';
export { ERROR, LumiMakerError, MAX_SAVE_BYTES } from './contract.js';
export { MODE_QUERY_KEY } from './detect.js';
let options = {};
let runtime = null;
let browserStore = null;
const mockStore = createMemorySaveStore();
// 下一行的字符串紧挨 sessionStorage，发布检查据此认出包自己的包根记录。中间不要插注释。
function sessionStore() {
    try {
        const storage = globalThis.sessionStorage;
        if (storage?.getItem('__lumimaker_sdk_session__') === '\0')
            return undefined;
        return storage;
    }
    catch {
        return undefined;
    }
}
function createRuntime() {
    const mode = detectCurrentMode(options.mode);
    if (mode === 'online')
        return { mode, api: createOnlineApi(platformSdk) };
    const href = typeof location !== 'undefined' ? location.href : 'http://localhost/';
    const store = mode === 'local' ? (browserStore ?? (browserStore = createBrowserSaveStore())) : mockStore;
    const offline = createOfflineSdk(mode, { packageRoot: detectPackageRoot(href, sessionStore()), store, namespace: options.namespace }, options);
    console.info(`[lumimaker-sdk] ${mode} 模式：数据只在本机，不连接幻光平台`);
    return { mode, api: offline.api, offline };
}
function current() {
    runtime ?? (runtime = createRuntime());
    return runtime;
}
/** 本地一般不用调用。要给本工程的存档单独命名，或要测异常时，在首次调用 SDK 之前调用。 */
export function configure(next = {}) {
    options = { ...next };
    runtime = null;
}
export function getMode() {
    return current().mode;
}
function mockRuntime() {
    const active = current();
    if (active.mode !== 'mock' || !active.offline) {
        throw new LumiMakerError(ERROR.FAILED, 'mock 工具只能在 mock 模式下使用');
    }
    return active.offline;
}
/** 只在 mock 模式下可用，测试时驱动状态。 */
export const mock = {
    setUser(user) {
        mockRuntime().setUser(user);
    },
    setMuted(muted) {
        mockRuntime().setMuted(muted);
    },
    /** 清空 mock 存档，并按 `configure` 的配置恢复用户和静音状态。 */
    async reset() {
        await mockRuntime().resetSave();
        runtime = null;
    },
};
function createForwarder() {
    const target = {};
    for (const key of API_KEYS) {
        if (key === 'version') {
            Object.defineProperty(target, key, { enumerable: true, get: () => current().api.version });
            continue;
        }
        target[key] = (...args) => current().api[key](...args);
    }
    return Object.freeze(target);
}
export const sdk = createForwarder();
export default sdk;
