import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const SESSION_KEY = "slopemate-firebase-session-v1";
const LOCAL_SESSION_KEY = "slopemate-local-preview-v1";
const center = [37.20806, 128.82611];
const GROUP_TTL = 8 * 60 * 60 * 1000;
const LOCATION_TTL = 35 * 1000;
const LOCATION_MAX = 2 * 60 * 60 * 1000;
const statuses = ["🎿 같이 타요", "☕ 쉬는 중", "🚠 리프트 타는 중", "🍜 밥 먹는 중", "🧤 장비 정리 중", "🏁 먼저 내려왔어요", "🏠 오늘은 끝"];
const slopes = [
  {id:"zeus-1",family:"제우스",name:"제우스 01",run:"1",level:"초급",meters:2328,drop:370,width:41.3,grade:9.48,max:13.6},
  {id:"zeus-2",family:"제우스",name:"제우스 02",run:"2",level:"초급",meters:2198,drop:95.61,width:19.9,grade:7.49,max:13.5},
  {id:"zeus-3",family:"제우스",name:"제우스 03",run:"3",level:"초급",meters:1835,drop:273,width:71.2,grade:8.73,max:13.8},
  {id:"zeus-3-1",family:"제우스",name:"제우스 03-1",run:"3-1",level:"초급",meters:1023,drop:121,width:71.2,grade:6.8,max:10.8},
  {id:"victoria-1",family:"빅토리아",name:"빅토리아 01",run:"1",level:"상급",meters:1439,drop:379,width:49.1,grade:15.58,max:27.7},
  {id:"victoria-2",family:"빅토리아",name:"빅토리아 02",run:"2",level:"상급",meters:1382,drop:269,width:36.1,grade:18.72,max:25.8},
  {id:"victoria-3",family:"빅토리아",name:"빅토리아 03",run:"3",level:"최상급",meters:1311,drop:376,width:34.1,grade:17.01,max:35.4},
  {id:"hera-1",family:"헤라",name:"헤라 01",run:"1",level:"중급",meters:1508,drop:197.03,width:39.4,grade:14.86,max:21.8},
  {id:"hera-2",family:"헤라",name:"헤라 02",run:"2",level:"중상급",meters:1301,drop:294.73,width:38.8,grade:17.4,max:24.2},
  {id:"hera-3",family:"헤라",name:"헤라 03",run:"3",level:"상급",meters:1278,drop:262.12,width:36.6,grade:19.75,max:25.8},
  {id:"apollo-1",family:"아폴로",name:"아폴로 01",run:"1",level:"상급",meters:1506,drop:349.48,width:35,grade:11.35,max:25.4},
  {id:"apollo-2",family:"아폴로",name:"아폴로 02",run:"2",level:"상급",meters:863,drop:161,width:33.1,grade:20.32,max:24.2},
  {id:"apollo-3",family:"아폴로",name:"아폴로 03",run:"3",level:"상급",meters:754,drop:121.39,width:33.7,grade:15.85,max:26.3},
  {id:"apollo-4",family:"아폴로",name:"아폴로 04",run:"4",level:"상급",meters:1569,drop:409.63,width:54.7,grade:15.45,max:24.2},
  {id:"apollo-5",family:"아폴로",name:"아폴로 05",run:"5",level:"최상급",meters:1239,drop:266.33,width:40.8,grade:22.13,max:33},
  {id:"apollo-6",family:"아폴로",name:"아폴로 06",run:"6",level:"상급",meters:1543,drop:193.37,width:44.3,grade:18.03,max:24.3},
  {id:"athena-2",family:"아테나",name:"아테나 02",run:"2",level:"중급",meters:1666,drop:312,width:42,grade:10.7,max:15.2},
  {id:"athena-3",family:"아테나",name:"아테나 03",run:"3",level:"초급",meters:1862,drop:228.3,width:19.2,grade:7.28,max:11.3},
  {id:"athena-3-1",family:"아테나",name:"아테나 03-1",run:"3-1",level:"초급",meters:1162,drop:138.3,width:19.2,grade:6.8,max:10}
];
const families = ["제우스", "빅토리아", "헤라", "아폴로", "아테나"];
let app, auth, db, user, session = null, groupState = null, selectedFamily = families[0], fb = {};
let unsubscribeInfo = null, unsubscribeMembers = null, map = null, markers = [], locationWatch = null;
const locationUnsubs = new Map(), locationData = new Map();
let heartbeatTimer = null, shareLimitTimer = null, staleTimer = null, toastTimer = null, lastPosition = null, shareUntil = 0, isSharing = false;
let mapHasFitted = false;

function toast(message) { const el = $("toast"); el.textContent = message; el.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 3000); }
function serverState(online, message) { const el = $("serverPill"); el.textContent = message; el.classList.toggle("online", online); }
function cleanName(value) { return String(value || "").normalize("NFKC").replace(/[<>"'\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 16); }
function codeClean(value) { return String(value || "").toUpperCase().replace(/[^2-9A-HJ-NP-Z]/g, "").slice(0, 8); }
function saveSession() { if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session)); else localStorage.removeItem(SESSION_KEY); }
function getSession() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } }
function saveLocalPreview(value) { if (value) localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(value)); else localStorage.removeItem(LOCAL_SESSION_KEY); }
function getLocalPreview() { try { return JSON.parse(localStorage.getItem(LOCAL_SESSION_KEY) || "null"); } catch { return null; } }
function groupBase(code) { return `groups/${code}`; }
function memberPath() { return `${groupBase(session.code)}/members/${user.uid}`; }
function friendlyTime(value) { if (!value) return "방금 연결"; const seconds = Math.max(0, Math.floor((Date.now() - value) / 1000)); return seconds < 10 ? "방금 전" : seconds < 60 ? `${seconds}초 전` : `${Math.floor(seconds / 60)}분 전`; }

function setupCourseGuide() {
  const tabs = $("familyTabs"), numbers = $("slopeList");
  tabs.replaceChildren(); numbers.replaceChildren();
  families.forEach(family => {
    const button = document.createElement("button"); button.type = "button"; button.className = "slope-family-tab" + (selectedFamily === family ? " active" : ""); button.textContent = family;
    button.setAttribute("aria-pressed", String(selectedFamily === family));
    button.addEventListener("click", () => { selectedFamily = family; setupCourseGuide(); $("slopeDetail").hidden = true; }); tabs.appendChild(button);
  });
  slopes.filter(slope => slope.family === selectedFamily).forEach(slope => {
    const button = document.createElement("button"); button.type = "button"; button.className = "slope-number"; button.textContent = slope.run;
    button.setAttribute("aria-label", `${slope.name} 상세 제원 보기`); button.addEventListener("click", () => showSlope(slope)); numbers.appendChild(button);
  });
}
function showSlope(slope) {
  $("detailFamilyCode").textContent = `${slope.family.toUpperCase()} · HIGH1 SLOPE DATA`;
  $("detailName").textContent = slope.name; $("detailDifficulty").textContent = slope.level;
  $("detailDrop").textContent = slope.drop.toLocaleString("ko-KR"); $("detailLength").textContent = slope.meters.toLocaleString("ko-KR");
  $("detailWidth").textContent = slope.width.toLocaleString("ko-KR"); $("detailGrade").textContent = slope.grade.toLocaleString("ko-KR"); $("detailMaxGrade").textContent = slope.max.toLocaleString("ko-KR");
  document.querySelectorAll(".slope-number").forEach(button => button.classList.toggle("active", button.textContent === slope.run));
  $("slopeDetail").hidden = false;
}

function setupMap() {
  if (!window.L) { $("map").innerHTML = '<div class="map-fallback"><div><strong>지도를 불러오지 못했어요</strong>인터넷 연결을 확인한 뒤 새로고침해 주세요.</div></div>'; return; }
  $("map").replaceChildren();
  map = L.map("map", { scrollWheelZoom: false }).setView(center, 14);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(map);
  const icon = L.divIcon({ className: "", html: '<div class="resort-dot"></div>', iconSize: [14, 14], iconAnchor: [7, 7] });
  L.marker(center, { icon, keyboard: false }).addTo(map).bindTooltip("하이원리조트");
  setTimeout(() => map.invalidateSize(), 200);
}
function statusEmoji(status) { return String(status || "🎿").split(" ")[0]; }
function freshLocation(location) { return location && location.shareUntil > Date.now() && Date.now() - location.updatedAt < LOCATION_TTL; }
function drawMembers(members) {
  if (!map) return; markers.forEach(marker => map.removeLayer(marker)); markers = [];
  const active = members.filter(member => freshLocation(member.location));
  active.forEach(member => {
    const bubble = document.createElement("div"); bubble.className = "crew-marker"; const emoji = document.createElement("span"); emoji.textContent = statusEmoji(member.status); bubble.appendChild(emoji);
    const icon = L.divIcon({ className: "", html: bubble.outerHTML, iconSize: [36, 36], iconAnchor: [18, 34] });
    const marker = L.marker([member.location.lat, member.location.lon], { icon }).addTo(map);
    marker.bindTooltip(`${member.nickname}${member.id === user.uid ? " · 나" : ""} · ${member.status}`); markers.push(marker);
  });
  if (active.length && !mapHasFitted) { map.fitBounds(L.latLngBounds([center, ...active.map(member => [member.location.lat, member.location.lon])]).pad(.18), { maxZoom: 15 }); mapHasFitted = true; }
  $("mapLive").textContent = active.length ? `위치 공유 중 ${active.length}명` : session ? "친구 위치 대기 중" : "모임 연결 전";
}
function renderMembers(members) {
  const other = members.filter(member => member.id !== user.uid); $("memberCount").textContent = `친구 ${other.length}명`; $("emptyFriends").hidden = other.length > 0; $("liveMembers").replaceChildren();
  members.forEach(member => {
    const row = document.createElement("div"); row.className = "member-row";
    const avatar = document.createElement("div"); avatar.className = "member-avatar"; avatar.textContent = member.id === user.uid ? "🧤" : "⛷️";
    const main = document.createElement("div"); main.className = "member-main"; const name = document.createElement("strong"); name.textContent = member.nickname + (member.id === user.uid ? " · 나" : "");
    const detail = document.createElement("small"); detail.textContent = freshLocation(member.location) ? `위치 공유 중 · ${friendlyTime(member.location.updatedAt)}` : `위치 비공개 · ${friendlyTime(member.statusAt)}`;
    main.append(name, detail); const badge = document.createElement("span"); badge.className = "member-status"; badge.textContent = member.status || statuses[0]; row.append(avatar, main, badge); $("liveMembers").appendChild(row);
  });
  const mine = members.find(member => member.id === user.uid); if (mine) $("myStatus").value = mine.status || statuses[0];
  drawMembers(members);
}
function renderGroup(info, memberData) {
  if (!session || !info) return;
  if (info.expiresAt <= Date.now()) { expireGroup(info); return; }
  const members = Object.entries(memberData || {}).map(([id, member]) => ({ id, ...member, location: locationData.get(id) || null }));
  if (!members.some(member => member.id === user.uid)) return;
  groupState = { info, members, memberData }; $("emptyState").hidden = true; $("activeGroup").classList.add("visible");
  $("connectionNote").textContent = "같은 초대 코드로 참여한 친구와 실시간 연결 중이에요."; $("inviteCode").textContent = session.code;
  $("groupName").textContent = `${session.nickname}의 하이원 모임`;
  $("groupExpiry").textContent = `오늘 ${new Date(info.expiresAt).toLocaleTimeString("ko-KR", {hour:"2-digit", minute:"2-digit"})}까지 사용할 수 있어요.`;
  renderMembers(members); serverState(true, "실시간 연결됨");
}
function setupLocalPreview(local) {
  user = { uid: local.uid };
  session = { ...local, mode: "local" }; saveSession();
  const info = { ownerId: local.uid, createdAt: Date.now(), expiresAt: Date.now() + GROUP_TTL };
  const member = { nickname: local.nickname, status: statuses[0], statusAt: Date.now(), joinedAt: Date.now() };
  groupState = { info, members: [{ id: local.uid, ...member }], memberData: { [local.uid]: member } };
  $("emptyState").hidden = true; $("activeGroup").classList.add("visible"); $("connectionNote").textContent = "미리보기 모임이에요. Firebase를 연결하면 친구 휴대폰과 실제로 공유할 수 있어요.";
  $("inviteCode").textContent = local.code; $("groupName").textContent = `${local.nickname}의 미리보기 모임`; $("groupExpiry").textContent = "Firebase 연결 전까지 이 기기에서만 표시돼요.";
  renderMembers(groupState.members); serverState(true, "미리보기 모드");
}
function createLocalPreviewGroup(nickname) {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; let code = "";
  const bytes = crypto.getRandomValues(new Uint8Array(8)); for (const byte of bytes) code += alphabet[byte % alphabet.length];
  const local = { code, uid: `local-${crypto.randomUUID()}`, nickname };
  saveLocalPreview(local); setupLocalPreview(local); history.replaceState(null, "", location.pathname + location.hash); toast("미리보기 코드를 만들었어요. 실제 친구 연결은 Firebase 설정 후 가능해요.");
}
function listenToGroup() {
  if (unsubscribeInfo) unsubscribeInfo(); if (unsubscribeMembers) unsubscribeMembers();
  locationUnsubs.forEach(unsubscribe => unsubscribe()); locationUnsubs.clear(); locationData.clear();
  mapHasFitted = false; let info = null, members = null;
  const render = () => { if (info && members) renderGroup(info, members); };
  unsubscribeInfo = fb.onValue(fb.ref(db, `${groupBase(session.code)}/info`), snapshot => { info = snapshot.val(); render(); }, error => {
    if (info?.expiresAt && info.expiresAt <= Date.now()) expireGroup(info); else handleGroupError(error);
  });
  unsubscribeMembers = fb.onValue(fb.ref(db, `${groupBase(session.code)}/members`), snapshot => {
    members = snapshot.val();
    const memberIds = new Set(Object.keys(members || {}));
    for (const [id, unsubscribe] of locationUnsubs) if (!memberIds.has(id)) { unsubscribe(); locationUnsubs.delete(id); locationData.delete(id); }
    for (const id of memberIds) if (!locationUnsubs.has(id)) {
      const unsubscribe = fb.onValue(fb.ref(db, `${groupBase(session.code)}/locations/${id}`), snapshot => {
        locationData.set(id, snapshot.val());
        if (groupState?.memberData) { groupState.members = Object.entries(groupState.memberData).map(([memberId, member]) => ({ id: memberId, ...member, location: locationData.get(memberId) || null })); renderMembers(groupState.members); }
      }, () => {
        locationData.set(id, null); locationUnsubs.get(id)?.(); locationUnsubs.delete(id);
        if (groupState?.memberData) { groupState.members = Object.entries(groupState.memberData).map(([memberId, member]) => ({ id: memberId, ...member, location: locationData.get(memberId) || null })); renderMembers(groupState.members); }
      });
      locationUnsubs.set(id, unsubscribe);
    }
    render();
  }, error => {
    if (info?.expiresAt && info.expiresAt <= Date.now()) expireGroup(info); else handleGroupError(error);
  });
  if (staleTimer) clearInterval(staleTimer); staleTimer = setInterval(() => {
    if (groupState?.info?.expiresAt <= Date.now()) expireGroup(groupState.info);
    else if (groupState) renderMembers(groupState.members);
  }, 5000);
}
function handleGroupError(error) { serverState(false, "모임 연결 오류"); $("connectionNote").textContent = error.code === "PERMISSION_DENIED" ? "초대 코드가 만료됐거나 모임 권한을 확인할 수 없어요." : "인터넷 연결을 확인하고 다시 시도해 주세요."; }
function disconnectGroup() {
  if (unsubscribeInfo) unsubscribeInfo(); if (unsubscribeMembers) unsubscribeMembers(); unsubscribeInfo = unsubscribeMembers = null;
  locationUnsubs.forEach(unsubscribe => unsubscribe()); locationUnsubs.clear(); locationData.clear();
  if (staleTimer) clearInterval(staleTimer); staleTimer = null; groupState = null;
}
async function expireGroup(infoHint = null) {
  if (!session) return;
  const old = { ...session }, info = infoHint || groupState?.info, others = (groupState?.members || []).filter(member => member.id !== user.uid);
  await stopLocation(true); disconnectGroup();
  try {
    await fb.remove(fb.ref(db, `${groupBase(old.code)}/members/${user.uid}`));
    if (info?.ownerId === user.uid && others.length === 0) await fb.remove(fb.ref(db, `${groupBase(old.code)}/info`));
  } catch { /* expired membership may already be cleared */ }
  session = null; saveSession(); groupState = null;
  $("activeGroup").classList.remove("visible"); $("emptyState").hidden = false; $("memberCount").textContent = "친구 0명";
  $("mapLive").textContent = "모임 연결 전"; $("liveMembers").replaceChildren(); $("emptyFriends").hidden = true; drawMembers([]);
  $("connectionNote").textContent = "모임 코드가 만료됐어요. 새 모임을 만들거나 새 초대를 받아 주세요.";
}

async function createGroup() {
  const nickname = cleanName($("nickname").value); $("formError").textContent = "";
  if (!nickname) { $("formError").textContent = "닉네임을 입력해 주세요."; return; }
  if (!db || !user) { if (!isFirebaseConfigured) { createLocalPreviewGroup(nickname); return; } $("formError").textContent = "Firebase 연결을 확인해 주세요. 익명 로그인과 데이터베이스 설정이 필요해요."; return; }
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; let code = ""; const bytes = crypto.getRandomValues(new Uint8Array(8));
  for (const byte of bytes) code += alphabet[byte % alphabet.length];
  const now = Date.now();
  try {
    await fb.set(fb.ref(db, `${groupBase(code)}/info`), { ownerId: user.uid, createdAt: fb.serverTimestamp(), expiresAt: now + GROUP_TTL });
    await fb.set(fb.ref(db, `${groupBase(code)}/members/${user.uid}`), { nickname, status: statuses[0], statusAt: fb.serverTimestamp(), joinedAt: fb.serverTimestamp() });
    session = { code, uid: user.uid, nickname }; saveSession(); listenToGroup(); history.replaceState(null, "", location.pathname + location.hash); toast("모임을 만들었어요. 초대 링크를 친구에게 보내세요.");
  } catch (error) { $("formError").textContent = "모임을 만들지 못했어요. Firebase 데이터베이스와 보안 규칙 설정을 확인해 주세요."; console.error(error); }
}
async function joinGroup(value) {
  const nickname = cleanName($("nickname").value), code = codeClean(value); $("formError").textContent = "";
  if (!nickname) { $("formError").textContent = "닉네임을 입력해 주세요."; return; }
  if (code.length !== 8) { $("formError").textContent = "초대 코드는 8자리예요."; return; }
  if (!db || !user) { $("formError").textContent = "지금은 미리보기 모드라 다른 휴대폰에 참여시킬 수 없어요. Firebase 설정 후 같은 코드로 참여해 주세요."; return; }
  try {
    await fb.set(fb.ref(db, `${groupBase(code)}/members/${user.uid}`), { nickname, status: statuses[0], statusAt: fb.serverTimestamp(), joinedAt: fb.serverTimestamp() });
    session = { code, uid: user.uid, nickname }; saveSession(); listenToGroup(); history.replaceState(null, "", location.pathname + location.hash); toast("친구 모임에 참여했어요.");
  } catch (error) { $("formError").textContent = "모임을 찾지 못했어요. 코드가 맞는지, 모임이 만료되지 않았는지 확인해 주세요."; console.error(error); }
}
async function updateStatus(status) {
  if (!session) return;
  if (session.mode === "local") { const mine = groupState?.members?.find(member => member.id === user.uid); if (mine) { mine.status = status; mine.statusAt = Date.now(); renderMembers(groupState.members); } return; }
  try { await fb.update(fb.ref(db, memberPath()), { status, statusAt: fb.serverTimestamp() }); } catch { toast("상태를 바꾸지 못했어요. 연결을 확인해 주세요."); }
}
async function leaveGroup() {
  if (!session) return; const old = { ...session }, info = groupState?.info, others = (groupState?.members || []).filter(member => member.id !== user.uid); await stopLocation(true); disconnectGroup();
  try {
    await fb.remove(fb.ref(db, `${groupBase(old.code)}/members/${user.uid}`));
    if (info?.ownerId === user.uid && others.length === 0) await fb.remove(fb.ref(db, `${groupBase(old.code)}/info`));
  } catch { /* local session still clears */ }
  if (old.mode === "local") saveLocalPreview(null);
  session = null; saveSession(); $("activeGroup").classList.remove("visible"); $("emptyState").hidden = false;
  $("memberCount").textContent = "친구 0명"; $("mapLive").textContent = "모임 연결 전"; $("liveMembers").replaceChildren(); $("emptyFriends").hidden = true; drawMembers([]); toast("모임에서 나왔어요.");
}
function scrollToCrew() { $("friends").scrollIntoView({ behavior: "smooth" }); if (!session) setTimeout(() => $("nickname").focus(), 400); }
async function copyText(text) { try { await navigator.clipboard.writeText(text); } catch { const input = document.createElement("textarea"); input.value = text; document.body.appendChild(input); input.select(); document.execCommand("copy"); input.remove(); } }
function setupGroupControls() {
  $("createGroup").addEventListener("click", createGroup);
  $("joinForm").addEventListener("submit", event => { event.preventDefault(); joinGroup($("joinCode").value); });
  $("joinFromEmpty").addEventListener("click", () => { const code = $("joinCode").value; if (code) joinGroup(code); else $("joinCode").focus(); });
  $("joinCode").addEventListener("input", event => { event.target.value = codeClean(event.target.value); });
  $("topCreate").addEventListener("click", scrollToCrew); $("heroCreate").addEventListener("click", scrollToCrew);
  $("copyInvite").addEventListener("click", async () => { if (!session) return; const invite = new URL(location.href); invite.search = ""; invite.searchParams.set("join", session.code); invite.hash = "#friends"; await copyText(invite.toString()); toast("친구에게 초대 링크를 보냈어요."); });
  $("copyCodeOnly").addEventListener("click", async () => { if (session) { await copyText(session.code); toast(`초대 코드 ${session.code}를 복사했어요.`); } });
  $("leaveGroup").addEventListener("click", leaveGroup);
  $("myStatus").addEventListener("change", event => updateStatus(event.target.value));
  $("detailClose").addEventListener("click", () => { $("slopeDetail").hidden = true; document.querySelectorAll(".slope-number").forEach(button => button.classList.remove("active")); });
}

function setLocationUi(sharing, message) {
  isSharing = sharing; $("locationToggle").classList.toggle("on", sharing); $("locationToggle").setAttribute("aria-pressed", String(sharing));
  $("locationToggleText").textContent = sharing ? "위치 공유 끄기" : "위치 공유 시작"; $("locationLine").textContent = message;
}
async function stopLocation(sendOff = true) {
  if (locationWatch !== null && navigator.geolocation) navigator.geolocation.clearWatch(locationWatch);
  if (heartbeatTimer) clearInterval(heartbeatTimer); if (shareLimitTimer) clearTimeout(shareLimitTimer);
  locationWatch = heartbeatTimer = shareLimitTimer = null; lastPosition = null; shareUntil = 0; setLocationUi(false, "위치는 공유하지 않는 상태예요.");
  if (sendOff && session && db) { try { await fb.remove(fb.ref(db, `${groupBase(session.code)}/locations/${user.uid}`)); } catch { /* connection may already be gone */ } }
}
async function sendPosition(position) {
  if (!session || !isSharing || !db) return;
  const location = { lat: position.coords.latitude, lon: position.coords.longitude, accuracy: Math.min(Math.round(position.coords.accuracy || 0), 5000), updatedAt: fb.serverTimestamp(), shareUntil };
  lastPosition = location;
  try { const locationRef = fb.ref(db, `${groupBase(session.code)}/locations/${user.uid}`); await fb.onDisconnect(locationRef).remove(); await fb.set(locationRef, location); $("locationLine").textContent = `모임 친구에게 위치 공유 중 · ${friendlyTime(Date.now())}`; }
  catch (error) { setLocationUi(false, "위치를 공유하지 못했어요. 데이터베이스 규칙을 확인해 주세요."); await stopLocation(true); console.error(error); }
}
function startLocation() {
  if (!session) { toast("위치 공유 전에 모임에 참여해 주세요."); scrollToCrew(); return; }
  if (!window.isSecureContext) { toast("위치 공유는 HTTPS 주소에서 사용할 수 있어요. GitHub Pages 주소를 열어 주세요."); return; }
  if (!navigator.geolocation) { toast("이 브라우저에서 위치 기능을 사용할 수 없어요."); return; }
  isSharing = true; shareUntil = Date.now() + LOCATION_MAX; setLocationUi(true, "휴대폰 위치 권한을 확인하고 있어요.");
  locationWatch = navigator.geolocation.watchPosition(sendPosition, async error => { await stopLocation(true); toast(error.code === 1 ? "브라우저의 위치 권한을 허용해야 공유할 수 있어요." : "현재 위치를 확인하지 못했어요."); }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  heartbeatTimer = setInterval(() => { if (lastPosition) sendPosition({ coords: { latitude: lastPosition.lat, longitude: lastPosition.lon, accuracy: lastPosition.accuracy } }); }, 12000);
  shareLimitTimer = setTimeout(() => { stopLocation(true); toast("2시간이 지나 위치 공유를 자동으로 껐어요."); }, LOCATION_MAX);
}
function setupLocationControls() {
  const dialog = $("locationDialog"), consent = $("locationConsent"), confirm = $("confirmLocation"), toggle = $("locationToggle");
  toggle.addEventListener("click", () => { if (isSharing) { stopLocation(true); return; } if (!session) { toast("먼저 모임에 참여해 주세요."); return; } if (session.mode === "local") { toast("미리보기에서는 위치를 공유할 수 없어요. Firebase 연결 후 이용해 주세요."); return; } consent.checked = false; confirm.disabled = true; dialog.showModal(); });
  consent.addEventListener("change", () => { confirm.disabled = !consent.checked; });
  confirm.addEventListener("click", () => { dialog.close(); startLocation(); });
  document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => button.closest("dialog").close()));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (groupState?.info?.expiresAt <= Date.now()) expireGroup(groupState.info);
    else if (isSharing && shareUntil && shareUntil <= Date.now()) { stopLocation(true); toast("위치 공유 시간이 끝나 자동으로 껐어요."); }
  });
}

function describeWeather(code) { if (code === 0) return "맑음"; if (code <= 2) return "구름 조금"; if (code === 3) return "흐림"; if (code === 45 || code === 48) return "안개"; if (code >= 51 && code <= 67) return "비"; if (code >= 71 && code <= 77 || code >= 85 && code <= 86) return "눈"; if (code >= 80 && code <= 82) return "소나기"; if (code >= 95) return "뇌우"; return "날씨 확인"; }
async function loadWeather() {
  try {
    const response = await fetch("https://api.open-meteo.com/v1/forecast?latitude=37.20806&longitude=128.82611&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=snowfall_sum&timezone=Asia%2FSeoul&forecast_days=1");
    if (!response.ok) throw new Error(); const data = await response.json(), now = data.current, snow = Number(data.daily.snowfall_sum[0] || 0);
    $("tempNow").textContent = `${Math.round(now.temperature_2m)}°`; $("weatherNow").textContent = `${describeWeather(Number(now.weather_code))} · 주변 예보`;
    $("snowNow").textContent = `${snow.toFixed(snow < 1 ? 1 : 0)} cm`; $("windNow").textContent = `${Math.round(now.wind_speed_10m)} km/h`; $("feelsNow").textContent = `체감 ${Math.round(now.apparent_temperature)}°`;
  } catch { $("weatherNow").textContent = "예보를 불러오지 못했어요"; }
}
async function init() {
  setupCourseGuide(); setupGroupControls(); setupLocationControls(); setupMap(); loadWeather();
  const joinCode = new URLSearchParams(location.search).get("join"); if (joinCode) { $("joinCode").value = codeClean(joinCode); $("connectionNote").textContent = "친구 초대 링크예요. 닉네임을 입력하고 참여해 주세요."; }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register(new URL("./sw.js", import.meta.url)).catch(() => {});
  if (!isFirebaseConfigured) {
    const local = getLocalPreview();
    serverState(true, "페이지 연결됨");
    $("connectionNote").textContent = "코스와 날씨는 바로 사용할 수 있어요. 친구 코드는 미리보기로 만들 수 있고, 다른 휴대폰 연결은 Firebase 설정 후 가능해요.";
    if (local) setupLocalPreview(local);
    return;
  }
  try {
    const [appSdk, authSdk, databaseSdk] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js")
    ]);
    fb = { ...appSdk, ...authSdk, ...databaseSdk };
    app = fb.initializeApp(firebaseConfig); auth = fb.getAuth(app); db = fb.getDatabase(app); await fb.setPersistence(auth, fb.browserLocalPersistence); user = (await fb.signInAnonymously(auth)).user;
    const saved = getSession(); if (saved && saved.uid === user.uid) { session = saved; listenToGroup(); } else if (saved) localStorage.removeItem(SESSION_KEY);
    serverState(true, "친구 연결 준비됨");
  } catch (error) { serverState(false, "연결 설정 확인"); $("connectionNote").textContent = "Firebase 연결이 안 됐어요. 익명 로그인, 데이터베이스 주소, 보안 규칙을 확인해 주세요."; console.error(error); }
}
init();
