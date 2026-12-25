import sdk from "./vendor/lumimaker-sdk/index.js";

let readyPromise = null;
let authSubscribed = false;
let inFlight = false;
let pendingOp = null;

function ensureReady() {
  if (!readyPromise) {
    readyPromise = sdk.ready().then((res) => {
      if (!authSubscribed && typeof sdk.onChange === "function") {
        authSubscribed = true;
        try {
          sdk.onChange(() => {
            if (typeof window.__emperorOnCloudSaveAuthChange === "function") {
              window.__emperorOnCloudSaveAuthChange();
            }
          });
        } catch {}
      }
      return res;
    }).catch((err) => {
      console.warn("[EmperorCloudSave] sdk.ready failed:", err);
      return { ready: false, context: null };
    });
  }
  return readyPromise;
}

async function decodeSaveBytes(raw) {
  if (typeof raw === "string") return raw;
  if (typeof Blob !== "undefined" && raw instanceof Blob) return await raw.text();
  return new TextDecoder().decode(raw);
}

async function flushQueue() {
  if (inFlight) return;
  inFlight = true;
  try {
    await ensureReady();
    while (pendingOp) {
      const op = pendingOp;
      pendingOp = null;
      try {
        const text = JSON.stringify(op.payload);
        await sdk.writeSave(text);
        op.resolve(true);
      } catch (err) {
        console.warn("[EmperorCloudSave] writeSave failed:", err?.code || err?.message || err);
        if (op.payload && op.payload.backlog) {
          try {
            const slim = { ...op.payload };
            delete slim.backlog;
            await sdk.writeSave(JSON.stringify(slim));
            op.resolve(true);
            continue;
          } catch (err2) {
            console.warn("[EmperorCloudSave] slim writeSave failed:", err2?.code || err2?.message || err2);
          }
        }
        op.resolve(false);
      }
    }
  } finally {
    inFlight = false;
  }
}

function enqueueWrite(payload) {
  return new Promise((resolve) => {
    if (pendingOp) pendingOp.resolve(false);
    pendingOp = { payload, resolve };
    flushQueue();
  });
}

async function readCloud() {
  if (inFlight) return { ok: false, reason: "BUSY" };
  inFlight = true;
  try {
    const res = await ensureReady();
    if (!res || !res.ready) return { ok: false, reason: "NOT_READY" };
    let bytes;
    try {
      bytes = await sdk.readSave();
    } catch (err) {
      console.warn("[EmperorCloudSave] readSave failed:", err?.code || err?.message || err);
      return { ok: false, reason: err?.code || "FAILED" };
    }
    if (!bytes) return { ok: true, data: null };
    try {
      const text = await decodeSaveBytes(bytes);
      const parsed = JSON.parse(text);
      if (!parsed || parsed.cleared) return { ok: true, data: null };
      return { ok: true, data: parsed };
    } catch (err) {
      console.warn("[EmperorCloudSave] decode/parse failed:", err);
      return { ok: false, reason: "CORRUPT" };
    }
  } finally {
    inFlight = false;
    if (pendingOp) flushQueue();
  }
}

window.EmperorCloudSave = {
  isAsync: true,
  read: readCloud,
  write(payload) {
    return enqueueWrite(payload);
  },
  clear() {
    return enqueueWrite({ v: 1, cleared: true, ts: Date.now() });
  }
};

if (typeof window.__emperorOnCloudSaveReady === "function") {
  window.__emperorOnCloudSaveReady();
}
