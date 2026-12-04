const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = process.env.PORT || 3000;
const rooms = new Map();
app.use(express.static(path.join(__dirname, "../public")));
app.get("/health", (_, res) => res.json({ ok: true, game: "Hide and Seek Online" }));
function code() { return Math.random().toString(36).slice(2, 7).toUpperCase(); }
function cleanRoom(room) {
  if (!room || room.players.size === 0) { if (room) rooms.delete(room.code); return; }
  const players = [...room.players.values()];
  if (!players.some(p => p.role === "seeker")) players[0].role = "seeker";
  io.to(room.code).emit("room-state", { code: room.code, status: room.status, players, hostId: room.hostId });
}
io.on("connection", socket => {
  socket.on("create-room", ({ name }, cb = () => {}) => {
    let id = code(); while (rooms.has(id)) id = code();
    const player = { id: socket.id, name: String(name || "Player").slice(0, 16), role: "seeker", x: 0, z: 0, found: false };
    const room = { code: id, hostId: socket.id, status: "waiting", players: new Map([[socket.id, player]]) };
    rooms.set(id, room); socket.join(id); socket.data.room = id;
    cb({ ok: true, code: id, playerId: socket.id }); cleanRoom(room);
  });
  socket.on("join-room", ({ code: raw, name }, cb = () => {}) => {
    const id = String(raw || "").trim().toUpperCase(), room = rooms.get(id);
    if (!room) return cb({ ok: false, error: "Room topilmadi. Kodni tekshiring." });
    if (room.players.size >= 50) return cb({ ok: false, error: "Xona to‘la (50/50)." });
    if (room.status === "playing") return cb({ ok: false, error: "O‘yin boshlangan. Yangi xona oching." });
    const player = { id: socket.id, name: String(name || "Player").slice(0, 16), role: "hider", x: Math.random()*8-4, z: Math.random()*8-4, found: false };
    room.players.set(socket.id, player); socket.join(id); socket.data.room = id;
    cb({ ok: true, code: id, playerId: socket.id }); cleanRoom(room);
  });
  socket.on("start-game", cb => {
    const room = rooms.get(socket.data.room);
    if (!room || room.hostId !== socket.id) return cb?.({ ok:false, error:"Faqat xona egasi boshlashi mumkin." });
    if (room.players.size < 2) return cb?.({ ok:false, error:"Kamida 2 o‘yinchi kerak." });
    room.status = "playing"; room.players.forEach(p => { p.found = false; });
    cleanRoom(room); io.to(room.code).emit("game-started"); cb?.({ok:true});
  });
  socket.on("move", ({ x, z }) => {
    const room = rooms.get(socket.data.room), p = room?.players.get(socket.id);
    if (!p || room.status !== "playing") return;
    p.x = Math.max(-18, Math.min(18, Number(x) || 0));
    p.z = Math.max(-18, Math.min(18, Number(z) || 0));
    socket.to(room.code).emit("player-moved", { id: socket.id, x:p.x, z:p.z });
  });
  socket.on("tag-player", ({ targetId }, cb = () => {}) => {
    const room = rooms.get(socket.data.room), seeker = room?.players.get(socket.id), target = room?.players.get(targetId);
    if (!room || room.status !== "playing" || seeker?.role !== "seeker" || !target || target.role !== "hider") return cb({ok:false});
    const d = Math.hypot(seeker.x-target.x, seeker.z-target.z);
    if (d > 2.2) return cb({ok:false, error:"Yaqinroq boring!"});
    target.found = true; target.role = "caught";
    io.to(room.code).emit("player-caught", { id:target.id, name:target.name });
    const remaining = [...room.players.values()].filter(p => p.role === "hider" && !p.found);
    if (!remaining.length) { room.status = "finished"; io.to(room.code).emit("game-over", { winner:"seeker" }); }
    cleanRoom(room); cb({ok:true});
  });
  socket.on("leave-room", () => leave(socket));
  socket.on("disconnect", () => leave(socket));
});
function leave(socket) {
  const id = socket.data.room, room = rooms.get(id);
  if (!room) return;
  room.players.delete(socket.id); socket.leave(id);
  if (room.hostId === socket.id) room.hostId = room.players.keys().next().value || null;
  cleanRoom(room); socket.data.room = null;
}
server.listen(PORT, () => console.log("Hide and Seek server on " + PORT));