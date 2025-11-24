// ---------- Firebase config ----------
const firebaseConfig = {
  apiKey: "AIzaSyBl0PIm4lvZea96Bte3KaKQJvurGE1P8Es",
  authDomain: "post-c7e41.firebaseapp.com",
  projectId: "post-c7e41",
  storageBucket: "post-c7e41.appspot.com",
  messagingSenderId: "758133068153",
  appId: "1:758133068153:web:28ef27e45d8037e0d49fa8"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// ---------- Utils ----------
async function sha256Hex(str) {
  const enc = new TextEncoder();
  const data = enc.encode(str);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map(b=>b.toString(16).padStart(2,'0')).join('');
}
const PW_KEY = 'wr_admin_pw_hash_v2';

// Default password
(async function ensureDefaultPassword(){
  if (!localStorage.getItem(PW_KEY)){
    const h = await sha256Hex('admin123');
    localStorage.setItem(PW_KEY, h);
  }
})();

const $ = id => document.getElementById(id);
function show(id){
  document.querySelectorAll('[id^="view-"]').forEach(n=>n.style.display='none');
  $(id).style.display='block';
}

// ---------- Login ----------
$('btnLogin').addEventListener('click', async ()=>{
  const pw = $('adminPwdInput').value.trim();
  const hash = await sha256Hex(pw);
  if(hash === localStorage.getItem(PW_KEY)) loginSuccess();
  else $('loginMsg').innerText = "Invalid password.";
});

$('btnResetDefault').addEventListener('click', async ()=>{
  if(!confirm("Restore default password to admin123 ?")) return;
  const h = await sha256Hex("admin123");
  localStorage.setItem(PW_KEY, h);
  alert("Default password restored.");
});

function loginSuccess(){
  $('loginCard').style.display='none';
  $('app').style.display='block';
  loadSummary();
  loadRecent();
}

$('logoutBtn').addEventListener('click', ()=>{
  $('app').style.display='none';
  $('loginCard').style.display='block';
});

// Navigation
$('nav-dashboard').addEventListener('click', ()=>{ setActiveNav('nav-dashboard'); show('view-dashboard'); loadRecent(); });
$('nav-registrations').addEventListener('click', ()=>{ setActiveNav('nav-registrations'); show('view-registrations'); loadAllRegistrations(); });
$('nav-settings').addEventListener('click', ()=>{ setActiveNav('nav-settings'); show('view-settings'); });

function setActiveNav(id){
  document.querySelectorAll('.nav button').forEach(b=>b.classList.remove('active'));
  $(id).classList.add('active');
}

// ---------- Dashboard Summary ----------
async function loadSummary(){
  const snap = await db.collection("registrations").get();
  const data = snap.docs.map(d=>({id:d.id, ...d.data()}));

  const total = data.length;
  const approved = data.filter(r=>r.status==="approved").length;
  const rejected = data.filter(r=>r.status==="rejected").length;
  const pending = data.filter(r=>!r.status || r.status==="pending").length;

  $('summary').innerHTML = `
    <div class="pill">Total: ${total}</div>
    <div class="pill">Pending: ${pending}</div>
    <div class="pill">Approved: ${approved}</div>
    <div class="pill">Rejected: ${rejected}</div>
  `;
}

// ---------- Recent ----------
async function loadRecent(){
  const snap = await db.collection("registrations")
      .orderBy("time","desc")
      .limit(50)
      .get();
  renderTable(snap.docs.map(d=>({id:d.id,...d.data()})), 'tableWrap');
}

// ---------- All Registrations ----------
async function loadAllRegistrations(){
  const snap = await db.collection("registrations").orderBy("time","desc").get();
  const list = snap.docs.map(d=>({id:d.id, ...d.data()}));

  const pending = list.filter(a=>!a.status || a.status==="pending");
  const approved = list.filter(a=>a.status==="approved");
  const rejected = list.filter(a=>a.status==="rejected");

  $('regPending').innerHTML = pending.length ? renderTableHtml(pending) : "No Pending";
  $('regApproved').innerHTML = approved.length ? renderTableHtml(approved) : "No Approved";
  $('regRejected').innerHTML = rejected.length ? renderTableHtml(rejected) : "No Rejected";

  attachTableEvents();
}

// ---------- Table Renderer ----------
function renderTable(rows,targetId){
  $(targetId).innerHTML = renderTableHtml(rows);
  attachTableEvents();
}

function renderTableHtml(rows){
  const head = `
    <table class="list-table">
    <thead>
      <tr>
        <th>Logo</th><th>Team</th><th>Captain</th><th>Phone</th>
        <th>Players</th><th>Status</th><th>Time</th><th>Actions</th>
      </tr>
    </thead>
  `;

  const body = rows.map(r=>{
    const players = r.players
      ? Object.values(r.players).filter(Boolean).map(p=>{
          const name = p.name || p.ign || "Player";
          const uid = p.uid || "—";
          return `${escapeHtml(name)}<br><small>UID: ${escapeHtml(uid)}</small>`;
        }).join("<br><br>")
      : "";

    return `
      <tr data-id="${r.id}">
        <td>${r.teamLogo ? `<img src="${r.teamLogo}" class="img-thumb-small">` : "—"}</td>
        <td>${escapeHtml(r.teamName||"—")}</td>
        <td>${escapeHtml(r.captainReal||"—")}</td>
        <td>${escapeHtml(r.captainPhone||"—")}</td>
        <td>${players}</td>
        <td><span class="pill ${r.status||'pending'}">${r.status||'pending'}</span></td>
        <td>${r.time ? new Date(r.time).toLocaleString() : "—"}</td>
        <td>
          <button data-action="view" class="btn">View</button>
          <button data-action="approve" class="btn ghost">Approve</button>
          <button data-action="reject" class="btn ghost">Reject</button>
          <button data-action="delete" class="btn red">Delete</button>
        </td>
      </tr>
    `;
  }).join("");

  return head + "<tbody>" + body + "</tbody></table>";
}

// ---------- Table Events ----------
function attachTableEvents(){
  document.querySelectorAll("[data-action]").forEach(btn=>{
    btn.onclick = async ()=>{
      const action = btn.getAttribute("data-action");
      const id = btn.closest("tr").dataset.id;

      if(action==="view") return openModalFor(id);
      if(action==="approve") return updateStatus(id, "approved");
      if(action==="reject") return updateStatus(id, "rejected");

      if(action==="delete"){
        if(confirm("Delete?")) {
          await db.collection("registrations").doc(id).delete();
          location.reload();
        }
      }
    };
  });
}

// ---------- Update Status ----------
async function updateStatus(id,status){
  await db.collection("registrations").doc(id).update({
    status: status,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  });
  location.reload();
}

// ---------- Modal ----------
async function openModalFor(id){
  const doc = await db.collection("registrations").doc(id).get();
  if(!doc.exists) return;

  const data = doc.data();
  const modalRoot = $('modalRoot');
  modalRoot.style.display = "flex";

  const playersHtml = data.players
    ? Object.values(data.players).filter(Boolean).map((p,idx)=>{
        const name = p.name || p.ign || ("Player "+(idx+1));
        const uid = p.uid || "—";
        return `${escapeHtml(name)}<br><small>UID: ${escapeHtml(uid)}</small>`;
      }).join("<br><br>")
    : "No Players";

  const screenshots = `
    ${data.yt_ss ? `<a download href="${data.yt_ss}"><img class="modal-img" src="${data.yt_ss}"></a>` : ""}
    ${data.fb_ss ? `<a download href="${data.fb_ss}"><img class="modal-img" src="${data.fb_ss}"></a>` : ""}
  `;

  modalRoot.innerHTML = `
    <div class="modal-back">
      <div class="modal card">
        <button id="mClose" class="btn ghost">Close</button>

        ${data.teamLogo ? `<a download href="${data.teamLogo}">
          <img class="modal-img-large" src="${data.teamLogo}">
        </a>` : "No Logo"}

        <h2>${escapeHtml(data.teamName || "—")}</h2>

        <p><b>Captain:</b> ${escapeHtml(data.captainReal||"—")}</p>
        <p><b>Phone:</b> ${escapeHtml(data.captainPhone||"—")}</p>

        <p><b>Players:</b><br>${playersHtml}</p>

        <p><b>Status:</b> ${escapeHtml(data.status||"pending")}</p>
        <p><b>Submitted:</b> ${new Date(data.time).toLocaleString()}</p>

        <div style="margin-top:12px">${screenshots}</div>

        <div style="margin-top:12px; display:flex; gap:8px;">
          <button class="btn" onclick="updateStatus('${id}', 'approved')">Approve</button>
          <button class="btn ghost" onclick="updateStatus('${id}', 'rejected')">Reject</button>
          <button class="btn red" onclick="deleteReg('${id}')">Delete</button>
        </div>
      </div>
    </div>
  `;

  $('mClose').onclick = ()=>{
    modalRoot.style.display="none";
    modalRoot.innerHTML="";
  };
}

// ---------- Delete ----------
async function deleteReg(id){
  if(!confirm("Delete?")) return;
  await db.collection("registrations").doc(id).delete();
  location.reload();
}
function approveTeam(teamId, btn) {
  if (!confirm("Are you sure you want to approve this team?")) return;

  db.collection("teams").doc(teamId).update({
    approved: true
  }).then(() => {
    btn.style.display = "none";   // ⬅ APPROVE BUTTON HIDE
    alert("Team Approved!");
  });
}

// ---------- Helpers ----------
function escapeHtml(s){
  if(!s) return "";
  return s.toString().replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

// Load Initial
loadSummary();
loadRecent();