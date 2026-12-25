export const MODE_QUERY_KEY = 'lumimaker_sdk';
const PLAY_HOST = /^(.+)-v(\d+)-(test-lumimaker|debug-lumimaker|lumimaker)\.66rpg\.com$/i;
export function isPlayHost(hostname) {
    return PLAY_HOST.test(hostname.trim().toLowerCase());
}
function modeFromQuery(search) {
    let value = null;
    try {
        value = new URLSearchParams(search).get(MODE_QUERY_KEY);
    }
    catch {
        return undefined;
    }
    return value === 'local' || value === 'mock' ? value : undefined;
}
/** 作品域名和官方 App 里一律 online，配置和 URL 参数都改不了，玩家切不到本地实现。其余默认 local。 */
export function detectMode(input) {
    if (isPlayHost(input.hostname) || input.hasOrgBox)
        return 'online';
    return input.configured ?? modeFromQuery(input.search) ?? 'local';
}
function browserGlobal() {
    return typeof window === 'undefined' ? undefined : window;
}
export function platformSdk() {
    const api = browserGlobal()?.LumiMakerSdk;
    return api && typeof api === 'object' ? api : undefined;
}
export function detectCurrentMode(configured) {
    const win = browserGlobal();
    return detectMode({
        hostname: win?.location?.hostname ?? '',
        search: win?.location?.search ?? '',
        hasOrgBox: Boolean(win?.org_box && typeof win.org_box === 'object'),
        configured,
    });
}
