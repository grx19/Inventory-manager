const STORAGE_KEY = "jt_operations_portal_v1";

// Supabase project credentials
const SUPABASE_URL = "https://ixzdcvmfazkcjbwvzirp.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_nAEZY3ETRl2hZgzoJoj6Jw_5D941QxY";

// Create shared Supabase client
window.supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);

console.log("Supabase client initialized");

const DEMO_USERS = [
  { username: "employee", password: "employee123", name: "employee", role: "employee" },
  { username: "employer", password: "admin123", name: "employer", role: "employer" }
];
const seedData = {
  inventory: [
    { id: 1, material: "Polyurethane Foam", size: "24 × 36 × 2 in", location: "Rack A-03", quantity: 18 },
    { id: 2, material: "Packaging Foam Sheet", size: "48 × 96 × 1 in", location: "Warehouse B", quantity: 32 },
    { id: 3, material: "Custom Foam Insert", size: "12 × 18 × 3 in", location: "Cutting Area", quantity: 7 }
  ],
  assignments: [
    { id: 1, order: "JT-10482", material: "Polyurethane Foam", size: "24 × 36 × 2 in", employee: "employee", status: "pending", created: "2026-12-02" },
    { id: 2, order: "JT-10476", material: "Custom Foam Insert", size: "12 × 18 × 3 in", employee: "employee", status: "completed", created: "2026-12-01" },
    { id: 3, order: "JT-10491", material: "Packaging Foam Sheet", size: "48 × 96 × 1 in", employee: "Sam Patel", status: "pending", created: "2026-12-04" }
  ]
};
let state = loadState();
let currentUser = null;
let currentPage = "assignments";
let toastTimer;

function loadState() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || structuredClone(seedData); }
  catch { return JSON.parse(JSON.stringify(seedData)); }
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function initials(name) { return name.split(/\s+/).map(x => x[0]).slice(0,2).join("").toUpperCase(); }
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}
function showToast(message) {
  const el = document.getElementById("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}
function setPage(page) {
  currentPage = page;
  document.getElementById("sidebar").classList.remove("open");
  renderNav(); renderPage();
}
function login(event) {
  event.preventDefault();
  const username = document.getElementById("username").value.trim().toLowerCase();
  const password = document.getElementById("password").value;
  const user = DEMO_USERS.find(u => u.username === username && u.password === password);
  const error = document.getElementById("loginError");
  if (!user) { error.textContent = "The username or password you entered is incorrect."; return; }
  currentUser = user; error.textContent = "";
  document.getElementById("loginView").classList.add("hidden");
  document.getElementById("appView").classList.remove("hidden");
  currentPage = user.role === "employee" ? "assignments" : "assignments";
  document.getElementById("sideUserName").textContent = user.name;
  document.getElementById("sideUserRole").textContent = user.role === "employer" ? "Employer / Admin" : "Employee";
  document.getElementById("sideAvatar").textContent = initials(user.name);
  document.getElementById("topAvatar").textContent = initials(user.name);
  renderNav(); renderPage();
}
function logout() {
  currentUser = null;
  document.getElementById("appView").classList.add("hidden");
  document.getElementById("loginView").classList.remove("hidden");
  document.getElementById("loginForm").reset();
}
function navItems() {
  return currentUser.role === "employer"
    ? [{id:"assignments",icon:"▤",label:"Assignments"},{id:"inventory",icon:"▦",label:"Inventory"},{id:"orders",icon:"◷",label:"Orders"}]
    : [{id:"assignments",icon:"▤",label:"My assignments"},{id:"inventory",icon:"▦",label:"Inventory"}];
}
function renderNav() {
  const nav = document.getElementById("sideNav");
  nav.innerHTML = navItems().map(item => `<button class="nav-item ${currentPage===item.id?"active":""}" data-page="${item.id}"><span class="nav-icon">${item.icon}</span>${item.label}${item.id==="assignments" && currentUser.role==="employee" ? `<span class="nav-count">${state.assignments.filter(a=>a.employee===currentUser.name && a.status==="pending").length}</span>`:""}</button>`).join("");
  nav.querySelectorAll("[data-page]").forEach(btn => btn.addEventListener("click", () => setPage(btn.dataset.page)));
}
function setHeader(title, crumb) {
  document.getElementById("pageTitle").textContent = title;
  document.getElementById("currentCrumb").textContent = crumb.toUpperCase();
}
function pageIntro(title, description, tag="") {
  return `<div class="page-intro"><div><h2>${title}</h2><p>${description}</p></div>${tag?`<span class="intro-tag">${tag}</span>`:""}</div>`;
}
function statCard(label, value, icon) {
  return `<div class="stat-card"><div><div class="stat-label">${label}</div><div class="stat-value">${value}</div></div><div class="stat-icon">${icon}</div></div>`;
}
function statusPill(status) {
  const label = status === "completed" ? "Completed" : status === "pending" ? "In progress" : "Unassigned";
  return `<span class="status ${status}">${label}</span>`;
}
function person(name) {
  return `<span class="person-cell"><span class="mini-avatar">${initials(name)}</span>${escapeHtml(name)}</span>`;
}
function renderPage() {
  if (!currentUser) return;
  if (currentPage === "inventory") renderInventory();
  else if (currentPage === "orders" && currentUser.role === "employer") renderOrders();
  else renderAssignments();
}
function renderAssignments() {
  const employer = currentUser.role === "employer";
  setHeader(employer ? "Assignments" : "My assignments", "Assignments");
  const rows = employer ? state.assignments : state.assignments.filter(a => a.employee === currentUser.name);
  const pending = rows.filter(a=>a.status==="pending").length;
  const completed = rows.filter(a=>a.status==="completed").length;
  const intro = pageIntro(employer ? "Assignment management" : "Your assignments", employer ? "Create and allocate work to keep orders moving." : "Review the work assigned to you and update order progress.", employer ? "EMPLOYER WORKSPACE" : "EMPLOYEE WORKSPACE");
  let content = `${intro}<div class="stats-grid">${statCard("TOTAL ASSIGNMENTS",rows.length,"▤")}${statCard("IN PROGRESS",pending,"◷")}${statCard("COMPLETED",completed,"✓")}</div>`;
  if (employer) {
    content += `<div class="inventory-layout"><section class="panel"><div class="panel-head"><div><div class="panel-title">Create an assignment</div><div class="panel-subtitle">Allocate an order to an employee</div></div></div><form id="assignmentForm" class="form-panel"><div class="assign-form-grid">
      <div class="field"><label for="orderNumber">Order number</label><input id="orderNumber" required placeholder="e.g. JT-10502"></div>
      <div class="field"><label for="assignedEmployee">Assign to employee</label><input id="assignedEmployee" required placeholder="Employee name"></div>
      <div class="field wide"><label for="assignmentMaterial">Material description</label><input id="assignmentMaterial" required placeholder="Enter material description"></div>
      <div class="field wide"><label for="assignmentSize">Size / dimensions</label><input id="assignmentSize" required placeholder="e.g. 24 × 36 × 2 in"></div>
      <div class="wide"><button class="primary-btn form-submit" type="submit">＋ Create assignment</button></div>
    </div></form></section>
    <section class="panel"><div class="panel-head"><div><div class="panel-title">Assignment overview</div><div class="panel-subtitle">All work allocated across the team</div></div><span class="intro-tag">${rows.length} records</span></div>
    <div class="table-wrap"><table><thead><tr><th>Order</th><th>Material</th><th>Employee</th><th>Status</th></tr></thead><tbody>${rows.length?rows.slice().reverse().map(a=>`<tr><td class="order-id">${escapeHtml(a.order)}</td><td><span class="material-name">${escapeHtml(a.material)}</span><span class="sub-cell">${escapeHtml(a.size)}</span></td><td>${person(a.employee)}</td><td>${statusPill(a.status)}</td></tr>`).join(""):`<tr><td colspan="4" class="table-empty">No assignments have been created yet.</td></tr>`}</tbody></table></div></section></div>`;
  } else {
    content += `<section class="panel"><div class="panel-head"><div><div class="panel-title">Assigned to me</div><div class="panel-subtitle">Orders currently allocated to your account</div></div><span class="intro-tag">${rows.length} orders</span></div><div class="table-wrap"><table><thead><tr><th>Order number</th><th>Material description</th><th>Size</th><th>Employee</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows.length?rows.slice().reverse().map(a=>`<tr><td class="order-id">${escapeHtml(a.order)}</td><td class="material-name">${escapeHtml(a.material)}</td><td>${escapeHtml(a.size)}</td><td>${person(a.employee)}</td><td>${statusPill(a.status)}</td><td>${a.status==="pending"?`<button class="action-btn" data-complete="${a.id}">Mark complete ✓</button>`:`<span class="sub-cell">Completed</span>`}</td></tr>`).join(""):`<tr><td colspan="6" class="table-empty">You don't have any assignments yet.</td></tr>`}</tbody></table></div></section>`;
  }
  document.getElementById("pageContent").innerHTML = content;
  document.getElementById("assignmentForm")?.addEventListener("submit", createAssignment);
  document.querySelectorAll("[data-complete]").forEach(btn=>btn.addEventListener("click",()=>completeAssignment(Number(btn.dataset.complete))));
}
function createAssignment(event) {
  event.preventDefault();
  const order = document.getElementById("orderNumber").value.trim();
  const employee = document.getElementById("assignedEmployee").value.trim();
  const material = document.getElementById("assignmentMaterial").value.trim();
  const size = document.getElementById("assignmentSize").value.trim();
  if (state.assignments.some(a=>a.order.toLowerCase()===order.toLowerCase())) { showToast("That order number already exists."); return; }
  state.assignments.push({id:Date.now(),order,employee,material,size,status:"pending",created:new Date().toISOString().slice(0,10)});
  saveState(); renderNav(); renderAssignments(); showToast("Assignment created and added to the employee view.");
}
function completeAssignment(id) {
  const assignment = state.assignments.find(a=>a.id===id);
  if (!assignment || assignment.status==="completed") return;
  assignment.status="completed"; assignment.completedAt=new Date().toISOString().slice(0,10);
  saveState(); renderNav(); renderAssignments(); showToast("Order marked as completed.");
}
function renderInventory() {
  setHeader("Inventory", "Inventory");
  const items = state.inventory;
  const totalUnits = items.reduce((sum,item)=>sum+Number(item.quantity||0),0);
  const intro = pageIntro("Inventory management","View available materials and keep storage information up to date.",currentUser.role==="employer"?"SHARED INVENTORY":"READ & ADD INVENTORY");
  document.getElementById("pageContent").innerHTML = `${intro}<div class="stats-grid">${statCard("MATERIAL TYPES",items.length,"▦")}${statCard("TOTAL UNITS",totalUnits,"▤")}${statCard("LOCATIONS",new Set(items.map(i=>i.location)).size,"⌖")}</div><div class="inventory-layout">
    <section class="panel"><div class="panel-head"><div><div class="panel-title">Add material</div><div class="panel-subtitle">Record a material and its storage location</div></div></div><form id="inventoryForm" class="form-panel"><h3>New inventory entry</h3><p>Enter the material details below. Changes are shared across the employee and employer views in this demo.</p>
    <div class="field"><label for="materialName">Material description</label><input id="materialName" required placeholder="e.g. Polyurethane Foam"></div>
    <div class="field"><label for="materialSize">Size / dimensions</label><input id="materialSize" required placeholder="e.g. 24 × 36 × 2 in"></div>
    <div class="field"><label for="materialLocation">Storage location</label><input id="materialLocation" required placeholder="e.g. Rack A-03"></div>
    <div class="field"><label for="materialQuantity">Quantity</label><input id="materialQuantity" type="number" min="1" value="1" required></div>
    <button class="primary-btn form-submit" type="submit">＋ Add to inventory</button></form></section>
    <section class="panel"><div class="panel-head"><div><div class="panel-title">Material inventory</div><div class="panel-subtitle">Current materials and storage locations</div></div><div class="toolbar"><input id="inventorySearch" class="search-box" placeholder="Search materials..."></div></div><div class="table-wrap"><table><thead><tr><th>Material description</th><th>Size</th><th>Location</th><th>Quantity</th><th>Added</th><th>Action</th></tr></thead><tbody id="inventoryRows">${inventoryRows(items)}</tbody></table></div></section></div>`;
  document.getElementById("inventoryForm").addEventListener("submit", addInventory);
  document.getElementById("inventorySearch").addEventListener("input", e=>{
    const q=e.target.value.toLowerCase();
    document.getElementById("inventoryRows").innerHTML=inventoryRows(state.inventory.filter(i=>[i.material,i.size,i.location].some(v=>v.toLowerCase().includes(q))));
    bindInventoryDelete();
  });
  bindInventoryDelete();
}
function inventoryRows(items) {
  return items.length ? items.map(i=>`<tr>
    <td class="material-name">${escapeHtml(i.material)}</td>
    <td>${escapeHtml(i.size)}</td>
    <td>${escapeHtml(i.location)}</td>
    <td><div class="quantity-control">
      <button class="quantity-btn" type="button" data-quantity-decrease="${i.id}" aria-label="Decrease ${escapeHtml(i.material)} quantity" ${Number(i.quantity)<=0?"disabled":""}>−</button>
      <strong class="quantity-value">${escapeHtml(i.quantity)}</strong>
      <button class="quantity-btn" type="button" data-quantity-increase="${i.id}" aria-label="Increase ${escapeHtml(i.material)} quantity">＋</button>
    </div></td>
    <td><span class="sub-cell">In stock</span></td>
    <td><button class="action-btn delete-btn" data-delete-inventory="${i.id}">Delete</button></td>
  </tr>`).join("") : `<tr><td colspan="6" class="table-empty">No matching inventory records found.</td></tr>`;
}
function bindInventoryDelete() {
  document.querySelectorAll("[data-delete-inventory]").forEach(btn => btn.addEventListener("click", () => {
    const id = Number(btn.dataset.deleteInventory);
    const item = state.inventory.find(entry => entry.id === id);
    if (!item) return;
    if (!window.confirm(`Delete "${item.material}" from inventory?`)) return;
    state.inventory = state.inventory.filter(entry => entry.id !== id);
    saveState();
    renderInventory();
    showToast("Material deleted from inventory.");
  }));

  document.querySelectorAll("[data-quantity-increase], [data-quantity-decrease]").forEach(btn => btn.addEventListener("click", () => {
    const id = Number(btn.dataset.quantityIncrease || btn.dataset.quantityDecrease);
    const item = state.inventory.find(entry => entry.id === id);
    if (!item) return;
    const change = btn.hasAttribute("data-quantity-increase") ? 1 : -1;
    item.quantity = Math.max(0, Number(item.quantity || 0) + change);
    saveState();
    const search = document.getElementById("inventorySearch")?.value || "";
    renderInventory();
    const searchInput = document.getElementById("inventorySearch");
    if (searchInput) {
      searchInput.value = search;
      if (search) {
        const q = search.toLowerCase();
        document.getElementById("inventoryRows").innerHTML = inventoryRows(state.inventory.filter(i=>[i.material,i.size,i.location].some(v=>v.toLowerCase().includes(q))));
        bindInventoryDelete();
      }
    }
    showToast(`${item.material}: quantity ${item.quantity}.`);
  }));
}
function addInventory(event) {
  event.preventDefault();
  const item={id:Date.now(),material:document.getElementById("materialName").value.trim(),size:document.getElementById("materialSize").value.trim(),location:document.getElementById("materialLocation").value.trim(),quantity:Number(document.getElementById("materialQuantity").value)};
  state.inventory.push(item); saveState(); renderInventory(); showToast("Material added to shared inventory.");
}
function renderOrders() {
  setHeader("Orders", "Orders");
  const all=state.assignments, completed=all.filter(a=>a.status==="completed"), pending=all.filter(a=>a.status==="pending");
  const intro=pageIntro("Order tracking","A consolidated view of order progress and completed work.","EMPLOYER WORKSPACE");
  document.getElementById("pageContent").innerHTML=`${intro}<div class="stats-grid">${statCard("TOTAL ORDERS",all.length,"▤")}${statCard("IN PROGRESS",pending.length,"◷")}${statCard("COMPLETED",completed.length,"✓")}</div><section class="panel"><div class="panel-head"><div><div class="panel-title">Order status</div><div class="panel-subtitle">Completion updates are reflected here as employees finish their assignments</div></div><div class="section-tabs"><button class="section-tab active" data-filter="all">All</button><button class="section-tab" data-filter="pending">In progress</button><button class="section-tab" data-filter="completed">Completed</button></div></div><div class="table-wrap"><table><thead><tr><th>Order number</th><th>Material description</th><th>Size</th><th>Assigned employee</th><th>Status</th><th>Updated</th></tr></thead><tbody id="ordersRows">${orderRows(all)}</tbody></table></div></section>`;
  document.querySelectorAll("[data-filter]").forEach(btn=>btn.addEventListener("click",()=>{
    document.querySelectorAll("[data-filter]").forEach(b=>b.classList.toggle("active",b===btn));
    document.getElementById("ordersRows").innerHTML=orderRows(btn.dataset.filter==="all"?state.assignments:state.assignments.filter(a=>a.status===btn.dataset.filter));
  }));
}
function orderRows(items) {
  return items.length?items.slice().reverse().map(a=>`<tr><td class="order-id">${escapeHtml(a.order)}</td><td class="material-name">${escapeHtml(a.material)}</td><td>${escapeHtml(a.size)}</td><td>${person(a.employee)}</td><td>${statusPill(a.status)}</td><td>${escapeHtml(a.completedAt||a.created||"—")}</td></tr>`).join(""):`<tr><td colspan="6" class="table-empty">No orders in this view.</td></tr>`;
}
document.getElementById("loginForm").addEventListener("submit",login);
document.getElementById("togglePassword").addEventListener("click",()=>{
  const input=document.getElementById("password"); const show=input.type==="password"; input.type=show?"text":"password"; document.getElementById("togglePassword").textContent=show?"HIDE":"SHOW";
});
document.getElementById("logoutBtn").addEventListener("click",logout);
document.getElementById("mobileMenu").addEventListener("click",()=>document.getElementById("sidebar").classList.toggle("open"));
document.getElementById("year").textContent=new Date().getFullYear();
document.getElementById("footerYear").textContent=new Date().getFullYear();
document.getElementById("todayText").textContent=new Intl.DateTimeFormat("en-CA",{weekday:"short",month:"short",day:"numeric",year:"numeric"}).format(new Date());
