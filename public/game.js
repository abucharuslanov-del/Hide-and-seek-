(() => {
const $ = id => document.getElementById(id);
const socket = io(window.GAME_SERVER_URL, { transports:["websocket","polling"] });
let roomCode="", myId="", players=[], role="", scene, camera, renderer, me, others=new Map(), keys={}, running=false, lastMove=0;
function msg(t){$("lobbyMsg").textContent=t||"";$("toast").textContent=t||"";setTimeout(()=>{if($("toast").textContent===t)$("toast").textContent=""},2500)}
function show(id){["lobby","waiting","game"].forEach(x=>$(x).classList.toggle("hidden",x!==id))}
function name(){return $("playerName").value.trim()||"Player"}
socket.on("connect",()=>msg("Serverga ulandi."));
socket.on("connect_error",()=>msg("Server hali ishga tushmagan yoki internet yo‘q."));
$("createBtn").onclick=()=>socket.emit("create-room",{name:name()},joined);
$("joinBtn").onclick=()=>socket.emit("join-room",{name:name(),code:$("roomCode").value},joined);
function joined(r){if(!r.ok)return msg(r.error);roomCode=r.code;myId=r.playerId;$("codeDisplay").textContent=roomCode;show("waiting");}
$("copyBtn").onclick=()=>navigator.clipboard?.writeText(roomCode).then(()=>msg("Xona kodi nusxalandi!"));
$("startBtn").onclick=()=>socket.emit("start-game",r=>{if(!r?.ok)msg(r?.error||"Boshlanmadi");});
$("leaveBtn").onclick=$("exitGame").onclick=()=>{socket.emit("leave-room");location.reload()};
socket.on("room-state",state=>{players=state.players;roomCode=state.code;$("codeDisplay").textContent=roomCode;$("roomHud").textContent="XONA "+roomCode;$("players").innerHTML=players.map(p=>'<div class="player">'+escapeHtml(p.name)+(p.role==="seeker"?" · QIDIRUVCHI":p.role==="caught"?" · TOPILDI":" · YASHIRIN")+'</div>').join("");$("startBtn").classList.toggle("hidden",state.hostId!==myId);$("waitMsg").textContent=players.length+"/50 o‘yinchi";if(state.status==="playing"||state.status==="finished"){show("game");updateHud();}else if(!$("waiting").classList.contains("hidden"))show("waiting");if(running)syncPlayers();});
socket.on("game-started",()=>{show("game");start3D();});
socket.on("player-moved",p=>{let o=others.get(p.id);if(o){o.position.x=p.x;o.position.z=p.z;}});
socket.on("player-caught",p=>{msg(p.name+" topildi!");});
socket.on("game-over",()=>msg("QIDIRUVCHI G‘ALABA QOZONDI!"));
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function updateHud(){let meData=players.find(p=>p.id===myId);role=meData?.role||"hider";$("role").textContent=role==="seeker"?"ROL: QIDIRUVCHI":role==="caught"?"ROL: TOPILDI":"ROL: YASHIRIN";$("tagBtn").classList.toggle("hidden",role!=="seeker");$("score").textContent="O‘yinchilar: "+players.length+"/50";}
function start3D(){if(running)return;running=true;updateHud();const host=$("scene");scene=new THREE.Scene();scene.background=new THREE.Color(0x91b7d4);scene.fog=new THREE.Fog(0x91b7d4,24,65);camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,.1,100);renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));host.appendChild(renderer.domElement);scene.add(new THREE.HemisphereLight(0xffffff,0x526044,2));const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(8,15,7);scene.add(sun);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(45,45),new THREE.MeshStandardMaterial({color:0x638b54}));ground.rotation.x=-Math.PI/2;scene.add(ground);
for(let i=0;i<22;i++){const x=(Math.random()-.5)*34,z=(Math.random()-.5)*34;const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.25,1.5,7),new THREE.MeshStandardMaterial({color:0x75502e}));trunk.position.set(x,.75,z);scene.add(trunk);const crown=new THREE.Mesh(new THREE.SphereGeometry(1.05,8,7),new THREE.MeshStandardMaterial({color:0x236b43}));crown.position.set(x,2,z);scene.add(crown);}
for(let i=0;i<9;i++){const b=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),new THREE.MeshStandardMaterial({color:0x8796a9}));b.position.set((i%3-1)*8,1,Math.floor(i/3)*8-7);scene.add(b);}
me=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(.38,.8,4,8),new THREE.MeshStandardMaterial({color:0x22c8d8}));body.position.y=.85;me.add(body);scene.add(me);camera.position.set(0,7,9);camera.lookAt(0,0,0);
syncPlayers();function loop(t){if(!running)return;requestAnimationFrame(loop);const speed=.12;let dx=0,dz=0;if(keys.forward)dz-=speed;if(keys.back)dz+=speed;if(keys.left)dx-=speed;if(keys.right)dx+=speed;me.position.x=Math.max(-18,Math.min(18,me.position.x+dx));me.position.z=Math.max(-18,Math.min(18,me.position.z+dz));camera.position.x=me.position.x;camera.position.z=me.position.z+9;camera.lookAt(me.position.x,0,me.position.z);if(t-lastMove>90&&(dx||dz)){socket.emit("move",{x:me.position.x,z:me.position.z});lastMove=t;}renderer.render(scene,camera);}requestAnimationFrame(loop);}
function syncPlayers(){if(!scene)return;players.filter(p=>p.id!==myId).forEach(p=>{if(!others.has(p.id)){const g=new THREE.Group();const m=new THREE.Mesh(new THREE.CapsuleGeometry(.38,.8,4,8),new THREE.MeshStandardMaterial({color:p.role==="seeker"?0xff6a62:0xffd166}));m.position.y=.85;g.add(m);scene.add(g);others.set(p.id,g);}const o=others.get(p.id);o.position.set(p.x||0,0,p.z||0);});for(const [id,o] of others)if(!players.some(p=>p.id===id)){scene.remove(o);others.delete(id);}updateHud();}
document.querySelectorAll("[data-move]").forEach(b=>{const k=b.dataset.move;b.addEventListener("touchstart",e=>{e.preventDefault();keys[k]=true});["touchend","touchcancel","mouseup","mouseleave"].forEach(ev=>b.addEventListener(ev,()=>keys[k]=false));b.addEventListener("mousedown",()=>keys[k]=true);});
$("tagBtn").onclick=()=>{let target=players.filter(p=>p.role==="hider").sort((a,b)=>Math.hypot(a.x-me.position.x,a.z-me.position.z)-Math.hypot(b.x-me.position.x,b.z-me.position.z))[0];if(target)socket.emit("tag-player",{targetId:target.id},r=>msg(r.error|| (r.ok?"Ushlandi!":"Yaqinroq boring!")));};
addEventListener("resize",()=>{if(camera&&renderer){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}});
})();
})();