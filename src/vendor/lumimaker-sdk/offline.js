import { ERROR, LumiMakerError, MAX_SAVE_BYTES, toLumiMakerError, } from './contract.js';
export const LOCAL_GAME_ID = 'local';
/** 本地固定已登录这一个用户，作者不用处理登录就能测存档。 */
export const LOCAL_USER = {
    username: 'local-user',
    nickname: '本地玩家',
    avatar: '',
};
const SIGNED_QUERY = /[?&]auth_key=/i;
const ROOT_KEY = 'lumimaker-sdk:package-root';
export const SAVE_KEY_PREFIX = 'lumimaker-sdk:save:';
const NAMESPACE = /^[\p{L}\p{N}][\p{L}\p{N}._-]{0,63}$/u;
/** 有命名空间时键是 `lumimaker-sdk:save:{namespace}`，否则用包根地址。非法名字直接拒绝。 */
export function saveStorageKey(packageRoot, namespace) {
    const name = namespace?.trim() ?? '';
    if (!name)
        return `${SAVE_KEY_PREFIX}${packageRoot}`;
    if (!NAMESPACE.test(name)) {
        throw new LumiMakerError(ERROR.FAILED, 'namespace 须为 1–64 位，以字母或数字开头，其余只能是字母、数字、.、_、-');
    }
    return `${SAVE_KEY_PREFIX}${name}`;
}
function decodePath(value) {
    let name = value;
    for (let i = 0; i < 4 && name.includes('%'); i += 1) {
        let decoded;
        try {
            decoded = decodeURIComponent(name);
        }
        catch {
            return null;
        }
        if (decoded === name)
            break;
        name = decoded;
    }
    return name.includes('%') ? null : name;
}
/** 规则与平台一致：包内相对 `.html`，不能是外链、`..`、空白或已经带 `auth_key`。 */
export function resolvePackageHtml(value, packageRoot) {
    const trimmed = value.trim();
    if (!trimmed || /^[a-z][a-z0-9+.-]*:/i.test(trimmed) || trimmed.startsWith('//'))
        return null;
    const hashAt = trimmed.indexOf('#');
    const hash = hashAt >= 0 ? trimmed.slice(hashAt) : '';
    const withoutHash = hashAt >= 0 ? trimmed.slice(0, hashAt) : trimmed;
    const queryAt = withoutHash.indexOf('?');
    const search = queryAt >= 0 ? withoutHash.slice(queryAt) : '';
    if (SIGNED_QUERY.test(search))
        return null;
    const decoded = decodePath(queryAt >= 0 ? withoutHash.slice(0, queryAt) : withoutHash);
    if (decoded == null)
        return null;
    const path = decoded.replace(/\\/g, '/');
    if (!path || /\s/.test(path) || /[:\u0000-\u001f]/.test(path))
        return null;
    const segments = path.replace(/^\/+/, '').split('/').filter((segment) => segment !== '.');
    if (!segments.length || segments.some((segment) => !segment || segment === '..'))
        return null;
    if (!/\.html$/i.test(segments[segments.length - 1]))
        return null;
    try {
        return new URL(`${segments.join('/')}${search}${hash}`, packageRoot).href;
    }
    catch {
        return null;
    }
}
/**
 * 线上包内路径按包根解析。本地没有包根信息，就把这个标签页第一次打开的页面目录当包根（一般是入口 index.html），
 * 记进 sessionStorage，之后换到子目录页面也按它解析。当前页不在记下的目录里时，换成当前页目录。
 */
export function detectPackageRoot(href, session) {
    const current = new URL('./', href);
    current.search = '';
    current.hash = '';
    let remembered = '';
    try {
        remembered = session?.getItem(ROOT_KEY) ?? '';
    }
    catch {
        remembered = '';
    }
    if (remembered.endsWith('/') && remembered.startsWith(`${current.origin}/`) && current.href.startsWith(remembered)) {
        return remembered;
    }
    try {
        session?.setItem(ROOT_KEY, current.href);
    }
    catch {
        // 拿不到 sessionStorage 时每页按自己的目录解析
    }
    return current.href;
}
function wait(ms) {
    return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}
/** 调用时就拷下字节，之后改原缓冲不影响这次写入。Blob 本身不可变，可以稍后再读。 */
function saveBytes(data) {
    if (typeof data === 'string')
        return new TextEncoder().encode(data).buffer;
    if (data instanceof ArrayBuffer)
        return data.slice(0);
    if (data instanceof Uint8Array)
        return data.slice().buffer;
    if (typeof Blob !== 'undefined' && data instanceof Blob)
        return blobBytes(data);
    throw new LumiMakerError(ERROR.FAILED, '存档数据只支持文本或字节');
}
/** Safari 14 以下的 Blob 没有 arrayBuffer()。 */
function blobBytes(blob) {
    if (typeof blob.arrayBuffer === 'function')
        return blob.arrayBuffer();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(blob);
    });
}
/** local 与 mock 共用。语义按线上平台 SDK：存档同一时间只有一次、10MB 上限、无存档读出 `null`。 */
export function createOfflineSdk(label, env, mockOptions = {}) {
    const options = label === 'mock' ? mockOptions : {};
    const errors = options.errors ?? {};
    const latencyMs = options.latencyMs ?? 0;
    const saveKey = saveStorageKey(env.packageRoot, env.namespace);
    let user = options.user === undefined ? { ...LOCAL_USER } : options.user && { ...options.user };
    let muted = false;
    let readyState = true;
    let lastError = '';
    let saveBusy = false;
    const listeners = new Set();
    const muteListeners = new Set();
    function context() {
        return {
            gameId: LOCAL_GAME_ID,
            lang: (typeof navigator !== 'undefined' && navigator.language) || 'zh',
            user: user ? { ...user } : null,
            variant: 1,
            parentOrigin: '',
        };
    }
    /** 先等延迟，再按配置注入错误，最后才执行。 */
    async function step(key) {
        await wait(latencyMs);
        const code = errors[key];
        if (code)
            throw new LumiMakerError(code, `${label}: ${key} 模拟失败`);
    }
    function run(key, task) {
        return step(key).then(task).catch((error) => {
            throw toLumiMakerError(error);
        });
    }
    function requireUser() {
        if (!user)
            throw new LumiMakerError(ERROR.NOT_LOGGED_IN);
    }
    function beginSave(key, task) {
        if (saveBusy)
            return Promise.reject(new LumiMakerError(ERROR.FAILED, '已有存档请求未完成'));
        saveBusy = true;
        return run(key, task).finally(() => {
            saveBusy = false;
        });
    }
    function writeSave(data) {
        let bytes;
        try {
            bytes = saveBytes(data);
        }
        catch (error) {
            return Promise.reject(toLumiMakerError(error));
        }
        // 存档忙时这次直接拒绝，Blob 读取的 Promise 没人 await，避免它失败时报未处理拒绝。
        if (bytes instanceof Promise)
            bytes.catch(() => undefined);
        return beginSave('writeSave', async () => {
            requireUser();
            const copy = await bytes;
            if (copy.byteLength > MAX_SAVE_BYTES)
                throw new LumiMakerError(ERROR.FAILED, '存档超过大小限制');
            await env.store.set(saveKey, { bytes: copy, savedAt: Math.floor(Date.now() / 1000) });
        });
    }
    function readSave() {
        return beginSave('readSave', async () => {
            requireUser();
            const record = await env.store.get(saveKey);
            return record ? record.bytes.slice(0) : null;
        });
    }
    function getSaveInfo() {
        return beginSave('getSaveInfo', async () => {
            requireUser();
            const record = await env.store.get(saveKey);
            return record
                ? { exists: true, byteSize: record.bytes.byteLength, savedAt: record.savedAt }
                : { exists: false, byteSize: 0, savedAt: 0 };
        });
    }
    function packageHtml(html) {
        const url = resolvePackageHtml(html, env.packageRoot);
        if (!url)
            throw new LumiMakerError(ERROR.FAILED, '非法的玩法页');
        return url;
    }
    function log(action) {
        console.info(`[lumimaker-sdk] ${label}: ${action}`);
    }
    function setUser(next) {
        user = next && { ...next };
        const ctx = context();
        for (const fn of listeners)
            fn(ctx);
    }
    function setMuted(next) {
        if (muted === next)
            return;
        muted = next;
        for (const fn of muteListeners)
            fn(muted);
    }
    function signPlayHtml(html, done) {
        const job = run('signPlayHtml', () => packageHtml(html));
        if (typeof done === 'function')
            job.then((url) => done(null, url), (error) => done(toLumiMakerError(error)));
        return job;
    }
    const api = {
        get version() {
            return label;
        },
        ready: async () => {
            await wait(latencyMs);
            const code = errors.ready;
            readyState = !code;
            lastError = code ?? '';
            return code ? { ready: false, context: null, error: code } : { ready: true, context: context() };
        },
        isReady: () => readyState,
        getError: () => lastError,
        getContext: () => (readyState ? context() : null),
        getGameId: () => LOCAL_GAME_ID,
        getUser: () => (user ? { ...user } : null),
        isLoggedIn: () => Boolean(user),
        onChange: (fn) => {
            listeners.add(fn);
            return () => {
                listeners.delete(fn);
            };
        },
        onMuteChange: (fn) => {
            muteListeners.add(fn);
            return () => {
                muteListeners.delete(fn);
            };
        },
        isMuted: () => muted,
        requireLogin: () => run('requireLogin', () => {
            if (!user)
                setUser({ ...LOCAL_USER });
        }),
        queryGame: () => run('queryGame', () => ({
            game_id: LOCAL_GAME_ID,
            owner: '',
            name: typeof document !== 'undefined' ? document.title : '',
            summary: '',
            cover_url: '',
            variant: 1,
            parent_game_id: '',
            price_flower: 0,
            price_cny: 0,
            price_usd: 0,
            latest_version_no: 0,
            play_url: typeof location !== 'undefined' ? location.href : '',
            status: 1,
            purchased: true,
            can_play: true,
        })),
        queryUser: () => run('queryUser', () => {
            requireUser();
            return { ...user };
        }),
        navigateHome: () => log('navigateHome'),
        navigateAuthorPage: () => log('navigateAuthorPage'),
        navigateBack: () => {
            log('navigateBack');
            if (typeof history !== 'undefined')
                history.back();
        },
        openPlayHtml: (html) => run('openPlayHtml', () => {
            location.assign(packageHtml(html));
        }),
        openPlayWindow: (html, windowOptions) => run('openPlayWindow', () => {
            window.open(packageHtml(html), windowOptions?.target ?? '_blank', windowOptions?.features ?? '');
        }),
        signPlayHtml,
        requestFullscreen: () => run('requestFullscreen', async () => {
            const root = typeof document !== 'undefined' ? document.documentElement : null;
            if (!root?.requestFullscreen)
                throw new LumiMakerError(ERROR.FULLSCREEN_DENIED);
            await root.requestFullscreen().catch(() => {
                throw new LumiMakerError(ERROR.FULLSCREEN_DENIED);
            });
        }),
        exitFullscreen: () => run('exitFullscreen', async () => {
            if (typeof document === 'undefined' || !document.fullscreenElement)
                return;
            await document.exitFullscreen().catch(() => {
                throw new LumiMakerError(ERROR.FULLSCREEN_DENIED);
            });
        }),
        writeSave,
        readSave,
        getSaveInfo,
    };
    return { api, setUser, setMuted, resetSave: () => env.store.remove(saveKey) };
}
