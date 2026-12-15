/**
 * Tiny request/response layer over Foundry's module socket.
 * A request is addressed to one user; that user's client runs the handler and answers.
 */
import { SOCKET_NAME, log } from "./constants.js";

const handlers = new Map();
const pending = new Map();

export function registerHandler(action, fn) {
  handlers.set(action, fn);
}

export function initSocket() {
  game.socket.on(SOCKET_NAME, async (msg) => {
    if (msg?.kind === "broadcast") {
      handlers.get(msg.action)?.(msg.payload, msg.from);
      return;
    }
    if (!msg || msg.to !== game.user.id) return;
    if (msg.kind === "request") {
      const fn = handlers.get(msg.action);
      let response;
      try {
        if (!fn) throw new Error(`Unknown action ${msg.action}`);
        const result = await fn(msg.payload, msg.from);
        response = { ok: true, result };
      } catch (err) {
        console.error(err);
        response = { ok: false, error: String(err?.message ?? err) };
      }
      game.socket.emit(SOCKET_NAME, {
        kind: "response",
        requestId: msg.requestId,
        to: msg.from,
        from: game.user.id,
        ...response,
      });
    } else if (msg.kind === "response") {
      const p = pending.get(msg.requestId);
      if (!p) return;
      pending.delete(msg.requestId);
      clearTimeout(p.timer);
      if (msg.ok) p.resolve(msg.result);
      else p.reject(new Error(msg.error));
    }
  });
  log("socket prêt");
}

/**
 * Run an action on a given user's client (locally if it is us).
 * @returns {Promise<*>}
 */
export async function request(userId, action, payload, timeoutMs = 60000) {
  if (!userId || userId === game.user.id) {
    const fn = handlers.get(action);
    return fn(payload, game.user.id);
  }
  const requestId = foundry.utils.randomID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(requestId);
      reject(new Error("timeout"));
    }, timeoutMs);
    pending.set(requestId, { resolve, reject, timer });
    game.socket.emit(SOCKET_NAME, {
      kind: "request",
      action,
      requestId,
      to: userId,
      from: game.user.id,
      payload,
    });
  });
}

/** Active GM user (or null). */
export function activeGM() {
  return game.users.activeGM ?? game.users.find((u) => u.isGM && u.active) ?? null;
}

/** Run an action on every connected client, including this one (fire and forget). */
export function broadcast(action, payload) {
  handlers.get(action)?.(payload, game.user.id);
  game.socket.emit(SOCKET_NAME, { kind: "broadcast", action, from: game.user.id, payload });
}
