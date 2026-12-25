import { ERROR, LumiMakerError, toLumiMakerError, } from './contract.js';
const MISSING_PLATFORM = '平台 SDK 未注入';
/** 每次调用时现取 `window.LumiMakerSdk`，平台脚本由服务端以阻塞 script 注入，作者 module 执行时已就绪。 */
export function createOnlineApi(getPlatform) {
    function platform() {
        const api = getPlatform();
        return api && typeof api === 'object' ? api : undefined;
    }
    function method(key) {
        const api = platform();
        if (!api)
            throw new LumiMakerError(ERROR.FAILED, MISSING_PLATFORM);
        const fn = api[key];
        if (typeof fn !== 'function')
            throw new LumiMakerError(ERROR.FAILED, `平台 SDK 版本过旧，不支持 ${key}`);
        return fn.bind(api);
    }
    function callAsync(key, args) {
        try {
            return Promise.resolve(method(key)(...args)).catch((error) => {
                throw toLumiMakerError(error);
            });
        }
        catch (error) {
            return Promise.reject(toLumiMakerError(error));
        }
    }
    function callSync(key, args) {
        try {
            return method(key)(...args);
        }
        catch (error) {
            throw toLumiMakerError(error);
        }
    }
    /** 平台不在时，状态读取给出「未就绪」而不是抛错，和平台握手前的返回一致。 */
    function readState(key, fallback) {
        if (!platform())
            return fallback;
        return callSync(key, []);
    }
    function subscribe(key, fn) {
        if (!platform())
            return () => undefined;
        return callSync(key, [fn]);
    }
    const api = {
        get version() {
            const value = platform()?.version;
            return typeof value === 'string' ? value : '';
        },
        ready: () => callAsync('ready', []),
        isReady: () => readState('isReady', false),
        getError: () => (platform() ? callSync('getError', []) : MISSING_PLATFORM),
        getContext: () => readState('getContext', null),
        getGameId: () => readState('getGameId', ''),
        getUser: () => readState('getUser', null),
        isLoggedIn: () => readState('isLoggedIn', false),
        onChange: (fn) => subscribe('onChange', fn),
        onMuteChange: (fn) => subscribe('onMuteChange', fn),
        isMuted: () => readState('isMuted', false),
        requireLogin: () => callAsync('requireLogin', []),
        queryGame: () => callAsync('queryGame', []),
        queryUser: () => callAsync('queryUser', []),
        navigateHome: () => callSync('navigateHome', []),
        navigateAuthorPage: () => callSync('navigateAuthorPage', []),
        navigateBack: () => callSync('navigateBack', []),
        openPlayHtml: (html) => callAsync('openPlayHtml', [html]),
        openPlayWindow: (html, options) => callAsync('openPlayWindow', options === undefined ? [html] : [html, options]),
        signPlayHtml: (html, done) => {
            const job = callAsync('signPlayHtml', [html]);
            if (typeof done === 'function')
                job.then((url) => done(null, url), (error) => done(toLumiMakerError(error)));
            return job;
        },
        requestFullscreen: () => callAsync('requestFullscreen', []),
        exitFullscreen: () => callAsync('exitFullscreen', []),
        writeSave: (data) => callAsync('writeSave', [data]),
        readSave: () => callAsync('readSave', []),
        getSaveInfo: () => callAsync('getSaveInfo', []),
    };
    return api;
}
