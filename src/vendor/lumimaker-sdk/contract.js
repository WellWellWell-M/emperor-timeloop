/** 与平台 SDK（`sdk/game/sdk.ts`）对外的字段和语义保持一致。平台加接口时这里同步加。 */
export const ERROR = {
    NOT_LOGGED_IN: 'NOT_LOGGED_IN',
    LOGIN_CANCELLED: 'LOGIN_CANCELLED',
    TIMEOUT: 'TIMEOUT',
    FULLSCREEN_DENIED: 'FULLSCREEN_DENIED',
    UNTRUSTED_SHELL: 'UNTRUSTED_SHELL',
    FAILED: 'FAILED',
};
export class LumiMakerError extends Error {
    constructor(code, message) {
        super(message ?? code);
        this.name = 'LumiMakerError';
        this.code = code;
    }
}
const ERROR_CODES = new Set(Object.values(ERROR));
/** 平台 SDK 抛出的错误来自另一份 `LumiMakerError` 类，按 `code` 换成本包的类。 */
export function toLumiMakerError(error) {
    if (error instanceof LumiMakerError)
        return error;
    const rec = error && typeof error === 'object' ? error : null;
    const code = typeof rec?.code === 'string' && ERROR_CODES.has(rec.code) ? rec.code : ERROR.FAILED;
    const message = typeof rec?.message === 'string' && rec.message ? rec.message : undefined;
    return new LumiMakerError(code, message);
}
/** 与 `sdk/scripts/build.mjs` 的 `PUBLIC_API_KEYS` 一一对应，测试里会比对。 */
export const API_KEYS = [
    'version',
    'ready',
    'isReady',
    'getError',
    'getContext',
    'getGameId',
    'getUser',
    'isLoggedIn',
    'onChange',
    'onMuteChange',
    'isMuted',
    'requireLogin',
    'queryGame',
    'queryUser',
    'navigateHome',
    'navigateAuthorPage',
    'navigateBack',
    'openPlayHtml',
    'openPlayWindow',
    'signPlayHtml',
    'requestFullscreen',
    'exitFullscreen',
    'writeSave',
    'readSave',
    'getSaveInfo',
];
export const ASYNC_KEYS = [
    'ready',
    'requireLogin',
    'queryGame',
    'queryUser',
    'openPlayHtml',
    'openPlayWindow',
    'signPlayHtml',
    'requestFullscreen',
    'exitFullscreen',
    'writeSave',
    'readSave',
    'getSaveInfo',
];
/** 与线上云存档同一上限。 */
export const MAX_SAVE_BYTES = 10 * 1024 * 1024;
