"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const PUBLIC_DIR = path.resolve(__dirname, "public");
const GROUP_TTL_MS = 8 * 60 * 60 * 1000;
const LOCATION_TTL_MS = 35 * 1000;
const LOCATION_MAX_MS = 2 * 60 * 60 * 1000;
const MAX_MEMBERS = 16;
const groups = new Map();
const allowedStatuses = new Set([
  "🎿 같이 타요",
  "☕ 쉬는 중",
  "🚠 리프트 타는 중",
  "🍜 밥 먹는 중",
  "🧤 장비 정리 중",
  "🏁 먼저 내려왔어요",
  "🏠 오늘은 끝"
]);
const allowedCourseIds = new Set([
  "zeus-1", "zeus-2", "zeus-3", "zeus-3-1", "victoria-1", "victoria-2", "victoria-3",
  "hera-1", "hera-2", "hera-3", "apollo-1", "apollo-2", "apollo-3", "apollo-4", "apollo-5", "apollo-6",
  "athena-2", "athena-3", "athena-3-1"
]);

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(JSON.stringify(body));
}

function cleanNickname(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/[<>"'\\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 8192) throw new Error("요청이 너무 커요.");
  }
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("요청 내용을 읽을 수 없어요.");
  }
}

function newCode() {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code = "";
  for (let i = 0; i < 8; i += 1) code += alphabet[crypto.randomInt(alphabet.length)];
  return code;
}

function cleanExpired() {
  const now = Date.now();
  for (const [code, group] of groups) {
    if (group.expiresAt <= now || group.members.size === 0) {
      groups.delete(code);
      continue;
    }
    for (const member of group.members.values()) {
      if (member.shareUntil && member.shareUntil <= now) {
        member.location = null;
        member.shareUntil = 0;
        member.shareBlocked = true;
      } else if (member.location && member.location.updatedAt + LOCATION_TTL_MS < now) {
        member.location = null;
      }
    }
  }
}

function findMember(code, memberId) {
  cleanExpired();
  const group = groups.get(code);
  if (!group) return { error: "모임 코드가 만료됐거나 존재하지 않아요." };
  const member = group.members.get(String(memberId || ""));
  if (!member) return { error: "이 모임에 참여한 기기에서 다시 접속해 주세요." };
  return { group, member };
}

function publicGroup(group) {
  const now = Date.now();
  return {
    code: group.code,
    createdAt: group.createdAt,
    expiresAt: group.expiresAt,
    sharedCourse: group.sharedCourse || null,
    members: Array.from(group.members.values()).map(member => ({
      id: member.id,
      nickname: member.nickname,
      status: member.status,
      statusAt: member.statusAt,
      courseVote: Boolean(member.courseVote),
      location: member.location && member.shareUntil > now
        ? {
            lat: member.location.lat,
            lon: member.location.lon,
            accuracy: member.location.accuracy,
            updatedAt: member.location.updatedAt,
            shareUntil: member.shareUntil
          }
        : null
    }))
  };
}

function mimeType(file) {
  const ext = path.extname(file).toLowerCase();
  return ({
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp"
  })[ext] || "application/octet-stream";
}

async function serveStatic(urlPath, res) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    sendJson(res, 400, { error: "주소를 확인해 주세요." });
    return;
  }
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const filename = path.resolve(PUBLIC_DIR, relative);
  if (filename !== PUBLIC_DIR && !filename.startsWith(PUBLIC_DIR + path.sep)) {
    sendJson(res, 403, { error: "접근할 수 없는 파일이에요." });
    return;
  }
  fs.readFile(filename, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("페이지를 찾을 수 없어요.");
      return;
    }
    res.writeHead(200, {
      "Content-Type": mimeType(filename),
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "geolocation=(self)",
      "Content-Security-Policy": "default-src 'self'; img-src 'self' data: https://images.unsplash.com https://*.tile.openstreetmap.org; style-src 'self' 'unsafe-inline' https://unpkg.com; script-src 'self' https://unpkg.com https://www.gstatic.com; connect-src 'self' https://api.open-meteo.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.firebaseio.com https://*.firebasedatabase.app wss://*.firebaseio.com wss://*.firebasedatabase.app; frame-src https://*.firebaseapp.com; font-src 'self' data:"
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const parts = url.pathname.split("/").filter(Boolean);

  try {
    if (url.pathname === "/api/health" && req.method === "GET") {
      return sendJson(res, 200, { ok: true, service: "slopemate", time: Date.now() });
    }

    if (url.pathname === "/api/groups" && req.method === "POST") {
      const body = await readJson(req);
      const nickname = cleanNickname(body.nickname);
      if (nickname.length < 1) return sendJson(res, 400, { error: "닉네임을 한 글자 이상 입력해 주세요." });
      let code = newCode();
      while (groups.has(code)) code = newCode();
      const now = Date.now();
      const member = {
        id: crypto.randomUUID(),
        nickname,
        status: "🎿 같이 타요",
        statusAt: now,
        courseVote: false,
        location: null,
        shareUntil: 0,
        shareStartedAt: 0,
        shareBlocked: false
      };
      const group = {
        code,
        createdAt: now,
        expiresAt: now + GROUP_TTL_MS,
        sharedCourse: null,
        members: new Map([[member.id, member]])
      };
      groups.set(code, group);
      return sendJson(res, 201, { code, memberId: member.id, nickname, expiresAt: group.expiresAt });
    }

    if (url.pathname === "/api/groups/join" && req.method === "POST") {
      const body = await readJson(req);
      const code = String(body.code || "").toUpperCase().replace(/[^2-9A-HJ-NP-Z]/g, "").slice(0, 8);
      const nickname = cleanNickname(body.nickname);
      if (code.length !== 8) return sendJson(res, 400, { error: "8자리 초대 코드를 확인해 주세요." });
      if (nickname.length < 1) return sendJson(res, 400, { error: "닉네임을 한 글자 이상 입력해 주세요." });
      cleanExpired();
      const group = groups.get(code);
      if (!group) return sendJson(res, 404, { error: "모임을 찾지 못했어요. 초대 링크가 맞는지 확인해 주세요." });
      if (group.members.size >= MAX_MEMBERS) return sendJson(res, 409, { error: "모임 인원이 가득 찼어요." });
      const member = {
        id: crypto.randomUUID(),
        nickname,
        status: "🎿 같이 타요",
        statusAt: Date.now(),
        courseVote: false,
        location: null,
        shareUntil: 0,
        shareStartedAt: 0,
        shareBlocked: false
      };
      group.members.set(member.id, member);
      return sendJson(res, 201, { code, memberId: member.id, nickname, expiresAt: group.expiresAt });
    }

    if (parts[0] === "api" && parts[1] === "groups" && parts[2] && req.method === "GET" && parts.length === 3) {
      const code = parts[2].toUpperCase();
      const found = findMember(code, url.searchParams.get("memberId"));
      if (found.error) return sendJson(res, 404, { error: found.error });
      return sendJson(res, 200, publicGroup(found.group));
    }

    if (parts[0] === "api" && parts[1] === "groups" && parts[2] && parts[3] && req.method === "POST") {
      const code = parts[2].toUpperCase();
      const body = await readJson(req);
      const found = findMember(code, body.memberId);
      if (found.error) return sendJson(res, 404, { error: found.error });
      const { group, member } = found;

      if (parts[3] === "status") {
        const status = String(body.status || "");
        if (!allowedStatuses.has(status)) return sendJson(res, 400, { error: "목록에 있는 상태를 골라 주세요." });
        member.status = status;
        member.statusAt = Date.now();
        return sendJson(res, 200, publicGroup(group));
      }

      if (parts[3] === "course") {
        if (body.courseId !== undefined) {
          const courseId = String(body.courseId || "");
          if (!allowedCourseIds.has(courseId)) return sendJson(res, 400, { error: "목록에서 코스를 선택해 주세요." });
          const now = Date.now();
          group.sharedCourse = { courseId, proposedBy: member.nickname, updatedAt: now };
          for (const teammate of group.members.values()) teammate.courseVote = false;
          member.courseVote = true;
          return sendJson(res, 200, publicGroup(group));
        }
        if (typeof body.vote !== "boolean") return sendJson(res, 400, { error: "함께 탈지 선택해 주세요." });
        if (!group.sharedCourse) return sendJson(res, 409, { error: "먼저 친구가 오늘 탈 코스를 공유해 주세요." });
        member.courseVote = body.vote;
        return sendJson(res, 200, publicGroup(group));
      }

      if (parts[3] === "location") {
        if (body.enabled === false) {
          member.location = null;
          member.shareUntil = 0;
          member.shareStartedAt = 0;
          member.shareBlocked = false;
          return sendJson(res, 200, publicGroup(group));
        }
        const lat = Number(body.lat);
        const lon = Number(body.lon);
        const accuracy = Number(body.accuracy);
        if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
          return sendJson(res, 400, { error: "위치 정보를 읽지 못했어요." });
        }
        const now = Date.now();
        if (member.shareBlocked) return sendJson(res, 410, { error: "위치 공유 시간이 끝났어요. 다시 켜려면 공유를 껐다가 켜 주세요." });
        if (!member.shareStartedAt) {
          if (body.start !== true) return sendJson(res, 409, { error: "위치 공유를 먼저 켜 주세요." });
          member.shareStartedAt = now;
          member.shareUntil = now + LOCATION_MAX_MS;
        }
        if (member.shareUntil <= now) {
          member.location = null;
          member.shareBlocked = true;
          return sendJson(res, 410, { error: "위치 공유 시간이 끝났어요. 다시 켜려면 공유를 껐다가 켜 주세요." });
        }
        member.location = {
          lat: Number(lat.toFixed(5)),
          lon: Number(lon.toFixed(5)),
          accuracy: Number.isFinite(accuracy) ? Math.min(Math.max(Math.round(accuracy), 0), 5000) : null,
          updatedAt: now
        };
        return sendJson(res, 200, publicGroup(group));
      }

      if (parts[3] === "leave") {
        group.members.delete(member.id);
        if (!group.members.size) groups.delete(code);
        return sendJson(res, 200, { ok: true });
      }
    }

    if (url.pathname.startsWith("/api/")) return sendJson(res, 404, { error: "요청한 기능을 찾을 수 없어요." });
    return serveStatic(url.pathname, res);
  } catch (error) {
    return sendJson(res, 400, { error: error.message || "요청을 처리하지 못했어요." });
  }
});

server.listen(PORT, HOST, () => {
  console.log("슬로프메이트가 http://localhost:" + PORT + " 에서 실행 중이에요.");
  console.log("친구가 함께 쓰려면 같은 웹 주소로 접속해야 해요. 실시간 위치는 HTTPS 배포 환경에서만 사용할 수 있어요.");
});

setInterval(cleanExpired, 30 * 1000).unref();
