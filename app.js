
const db = window.supabaseClient;

if (!db) {
  throw new Error("Supabase client is not initialized. Check supabase-client.js.");
}

let currentUser = null;
let currentPage = "assignments";
let state = {
  inventory: [],
  assignments: [],
  employees: []
};

let toastTimer = null;

const $ = (id) => document.getElementById(id);

const canManage = () =>
  currentUser && ["admin", "manager"].includes(currentUser.role);

const isAdmin = () =>
  currentUser && currentUser.role === "admin";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function initials(name = "User") {
  return name.trim().split(/\s+/).map(part => part[0])
    .slice(0, 2).join("").toUpperCase();
}

function showToast(message) {
  const element = $("toast");
  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("show"), 2800);
}

function showLoginError(message) {
  $("loginError").textContent = message;
}

function setHeader(title, crumb) {
  $("pageTitle").textContent = title;
  $("currentCrumb").textContent = crumb.toUpperCase();
}

function pageIntro(title, description, tag = "") {
  return `
    <div class="page-intro">
      <div>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(description)}</p>
      </div>
      ${tag ? `<span class="intro-tag">${escapeHtml(tag)}</span>` : ""}
    </div>`;
}

function statCard(label, value, icon) {
  return `
    <div class="stat-card">
      <div>
        <div class="stat-label">${escapeHtml(label)}</div>
        <div class="stat-value">${escapeHtml(value)}</div>
      </div>
      <div class="stat-icon">${icon}</div>
    </div>`;
}

function statusPill(status) {
  const completed = status === "completed";
  return `<span class="status ${completed ? "completed" : "pending"}">
    ${completed ? "Completed" : "In progress"}
  </span>`;
}

function person(name) {
  return `
    <span class="person-cell">
      <span class="mini-avatar">${escapeHtml(initials(name))}</span>
      ${escapeHtml(name)}
    </span>`;
}

function roleLabel(role) {
  return ({
    admin: "Administrator",
    manager: "Manager",
    employee: "Employee"
  })[role] || role;
}

// --------------------------------------------------
// AUTHENTICATION
// --------------------------------------------------

async function login(event) {
  event.preventDefault();

  const username = $("username").value.trim().toLowerCase();
  const password = $("password").value;

  showLoginError("");

  if (!/^[a-z0-9_]{3,30}$/.test(username)) {
    showLoginError("Enter a valid username.");
    return;
  }

  const button = $("loginForm").querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = "Signing in...";

  try {
    const email = username === "781404"
  ? "gurleen990099@gmail.com"
  : `${username}@employees.jacobs-thompson.internal`;

    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    await openApplication(data.user);
  } catch (error) {
    console.error("Login error:", error);
    showLoginError("The username or password you entered is incorrect.");
  } finally {
    button.disabled = false;
    button.innerHTML = 'Sign in <span>→</span>';
  }
}

async function openApplication(authUser) {
  const { data: profile, error } = await db
    .from("profiles")
    .select("id, full_name, username, role")
    .eq("id", authUser.id)
    .single();

  if (error || !profile) {
    await db.auth.signOut();
    throw new Error("Your account profile could not be loaded.");
  }

  currentUser = {
    id: profile.id,
    name: profile.full_name,
    username: profile.username,
    role: profile.role
  };

  $("loginView").classList.add("hidden");
  $("appView").classList.remove("hidden");

  $("sideUserName").textContent = currentUser.name;
  $("sideUserRole").textContent = roleLabel(currentUser.role);
  $("sideAvatar").textContent = initials(currentUser.name);
  $("topAvatar").textContent = initials(currentUser.name);

  currentPage = "assignments";

  await refreshData();
}

async function logout() {
  const { error } = await db.auth.signOut();

  if (error) {
    showToast("Could not sign out. Please try again.");
    return;
  }

  currentUser = null;
  state = { inventory: [], assignments: [], employees: [] };

  $("appView").classList.add("hidden");
  $("loginView").classList.remove("hidden");
  $("loginForm").reset();
  showLoginError("");
}

async function restoreSession() {
  try {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (data.session?.user) {
      await openApplication(data.session.user);
    }
  } catch (error) {
    console.error("Session restoration error:", error);
    showLoginError("Your session could not be restored. Please sign in again.");
  }
}

// --------------------------------------------------
// DATABASE DATA
// --------------------------------------------------

async function refreshData() {
  if (!currentUser) return;

  try {
    await Promise.all([
      loadInventory(),
      loadAssignments(),
      loadEmployees()
    ]);

    renderNav();
    renderPage();
  } catch (error) {
    console.error("Data loading error:", error);
    showToast("Some dashboard data could not be loaded.");
  }
}

async function loadInventory() {
  const { data, error } = await db
    .from("inventory")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;

  state.inventory = (data || []).map(item => ({
    id: item.id,
    material: item.item_name,
    description: item.description || "",
    size: item.size || "",
    location: item.location || "",
    quantity: item.quantity ?? 0,
    created: item.created_at
  }));
}

async function loadAssignments() {
  const { data, error } = await db
    .from("assignments")
    .select(`
      *,
      employee:profiles!assignments_employee_id_fkey(
        id, full_name, username
      )
    `)
    .order("assigned_at", { ascending: false });

  if (error) throw error;

  state.assignments = (data || []).map(item => ({
    id: item.id,
    employeeId: item.employee_id,
    employee: item.employee?.full_name || "Unknown employee",
    username: item.employee?.username || "",
    order: item.order_number || "",
    material: item.material_description || "",
    size: item.size || "",
    quantity: item.quantity,
    status: item.status,
    created: item.assigned_at,
    completedAt: item.completed_at
  }));
}

async function loadEmployees() {
  if (!canManage()) {
    state.employees = [];
    return;
  }

  const { data, error } = await db
    .from("profiles")
    .select("id, full_name, username, role")
    .order("full_name");

  if (error) throw error;

  state.employees = data || [];
}

async function logAction(action, details = {}) {
  if (!currentUser) return;

  const { error } = await db.from("activity_logs").insert({
    user_id: currentUser.id,
    action,
    details
  });

  if (error) {
    console.warn("Activity log could not be saved:", error.message);
  }
}

// --------------------------------------------------
// NAVIGATION
// --------------------------------------------------

function navItems() {
  const items = canManage()
    ? [
        { id: "assignments", icon: "▤", label: "Assignments" },
        { id: "inventory", icon: "▦", label: "Inventory" },
        { id: "orders", icon: "◷", label: "Orders" }
      ]
    : [
        { id: "assignments", icon: "▤", label: "My assignments" },
        { id: "inventory", icon: "▦", label: "Inventory" }
      ];

  if (isAdmin()) {
    items.push({
      id: "employees",
      icon: "♙",
      label: "Employees"
    });
  }

  return items;
}

function renderNav() {
  const nav = $("sideNav");

  nav.innerHTML = navItems().map(item => {
    const pendingCount = state.assignments.filter(
      assignment =>
        assignment.employeeId === currentUser.id &&
        assignment.status !== "completed"
    ).length;

    return `
      <button class="nav-item ${currentPage === item.id ? "active" : ""}"
        data-page="${item.id}">
        <span class="nav-icon">${item.icon}</span>
        ${escapeHtml(item.label)}
        ${item.id === "assignments" && !canManage() && pendingCount
          ? `<span class="nav-count">${pendingCount}</span>`
          : ""}
      </button>`;
  }).join("");

  nav.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => setPage(button.dataset.page));
  });
}

function setPage(page) {
  if (!navItems().some(item => item.id === page)) return;

  currentPage = page;
  $("sidebar").classList.remove("open");
  renderNav();
  renderPage();
}

function renderPage() {
  if (!currentUser) return;

  if (currentPage === "inventory") {
    renderInventory();
  } else if (currentPage === "orders" && canManage()) {
    renderOrders();
  } else if (currentPage === "employees" && isAdmin()) {
    renderEmployees();
  } else {
    renderAssignments();
  }
}

// --------------------------------------------------
// ASSIGNMENTS
// --------------------------------------------------

function renderAssignments() {
  const manager = canManage();

  setHeader(
    manager ? "Assignments" : "My assignments",
    "Assignments"
  );

  const rows = manager
    ? state.assignments
    : state.assignments.filter(item => item.employeeId === currentUser.id);

  const pending = rows.filter(item => item.status !== "completed").length;
  const completed = rows.filter(item => item.status === "completed").length;

  let content = pageIntro(
    manager ? "Assignment management" : "Your assignments",
    manager
      ? "Create and allocate work to keep orders moving."
      : "Review the work assigned to you and update order progress.",
    manager ? "MANAGEMENT WORKSPACE" : "EMPLOYEE WORKSPACE"
  );

  content += `
    <div class="stats-grid">
      ${statCard("TOTAL ASSIGNMENTS", rows.length, "▤")}
      ${statCard("IN PROGRESS", pending, "◷")}
      ${statCard("COMPLETED", completed, "✓")}
    </div>`;

  if (manager) {
    content += `
      <div class="inventory-layout">
        <section class="panel">
          <div class="panel-head">
            <div>
              <div class="panel-title">Create an assignment</div>
              <div class="panel-subtitle">Allocate an order to an employee</div>
            </div>
          </div>

          <form id="assignmentForm" class="form-panel">
            <div class="assign-form-grid">

              <div class="field">
                <label for="orderNumber">Order number</label>
                <input id="orderNumber" required placeholder="e.g. JT-10502">
              </div>

              <div class="field">
                <label for="assignedEmployee">Assign to employee</label>
                <select id="assignedEmployee" required>
                  <option value="">Select an employee</option>
                  ${state.employees.map(employee => `
                    <option value="${employee.id}">
                      ${escapeHtml(employee.full_name)}
                      (${escapeHtml(employee.username)})
                    </option>
                  `).join("")}
                </select>
              </div>

              <div class="field wide">
                <label for="assignmentMaterial">Material description</label>
                <input id="assignmentMaterial" required
                  placeholder="Enter material description">
              </div>

              <div class="field wide">
                <label for="assignmentSize">Size / dimensions</label>
                <input id="assignmentSize" required
                  placeholder="e.g. 24 x 36 x 2 in">
              </div>

              <div class="wide">
                <button class="primary-btn form-submit" type="submit">
                  + Create assignment
                </button>
              </div>

            </div>
          </form>
        </section>

        <section class="panel">
          <div class="panel-head">
            <div>
              <div class="panel-title">Assignment overview</div>
              <div class="panel-subtitle">All work allocated across the team</div>
            </div>
            <span class="intro-tag">${rows.length} records</span>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Material</th>
                  <th>Employee</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${rows.length ? rows.map(item => `
                  <tr>
                    <td class="order-id">${escapeHtml(item.order)}</td>
                    <td>
                      <span class="material-name">${escapeHtml(item.material)}</span>
                      <span class="sub-cell">${escapeHtml(item.size)}</span>
                    </td>
                    <td>${person(item.employee)}</td>
                    <td>${statusPill(item.status)}</td>
                  </tr>
                `).join("") : `
                  <tr><td colspan="4" class="table-empty">
                    No assignments have been created yet.
                  </td></tr>
                `}
              </tbody>
            </table>
          </div>
        </section>
      </div>`;
  } else {
    content += `
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="panel-title">Assigned to me</div>
            <div class="panel-subtitle">Orders allocated to your account</div>
          </div>
          <span class="intro-tag">${rows.length} orders</span>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order number</th>
                <th>Material description</th>
                <th>Size</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? rows.map(item => `
                <tr>
                  <td class="order-id">${escapeHtml(item.order)}</td>
                  <td class="material-name">${escapeHtml(item.material)}</td>
                  <td>${escapeHtml(item.size)}</td>
                  <td>${statusPill(item.status)}</td>
                  <td>
                    ${item.status !== "completed"
                      ? `<button class="action-btn"
                          data-complete="${item.id}">
                          Mark complete ✓
                        </button>`
                      : `<span class="sub-cell">Completed</span>`}
                  </td>
                </tr>
              `).join("") : `
                <tr><td colspan="5" class="table-empty">
                  You don't have any assignments yet.
                </td></tr>
              `}
            </tbody>
          </table>
        </div>
      </section>`;
  }

  $("pageContent").innerHTML = content;

  $("assignmentForm")?.addEventListener("submit", createAssignment);

  document.querySelectorAll("[data-complete]").forEach(button => {
    button.addEventListener("click", () => completeAssignment(button.dataset.complete));
  });
}

async function createAssignment(event) {
  event.preventDefault();

  const order = $("orderNumber").value.trim();
  const employeeId = $("assignedEmployee").value;
  const material = $("assignmentMaterial").value.trim();
  const size = $("assignmentSize").value.trim();

  if (!employeeId) {
    showToast("Please select an employee.");
    return;
  }

  const duplicate = state.assignments.some(
    item => item.order.toLowerCase() === order.toLowerCase()
  );

  if (duplicate) {
    showToast("That order number already exists.");
    return;
  }

  const button = event.submitter;
  button.disabled = true;
  button.textContent = "Creating...";

  try {
    const { error } = await db.from("assignments").insert({
      employee_id: employeeId,
      order_number: order,
      material_description: material,
      size,
      quantity: 1,
      status: "pending"
    });

    if (error) throw error;

    await logAction("assignment_created", {
      order_number: order,
      employee_id: employeeId,
      material
    });

    await refreshData();
    showToast("Assignment created successfully.");
  } catch (error) {
    console.error(error);
    showToast(error.message || "Could not create assignment.");
  } finally {
    button.disabled = false;
    button.textContent = "+ Create assignment";
  }
}

async function completeAssignment(id) {
  try {
    const { error } = await db.rpc("complete_assignment", {
      assignment_id: id
    });

    if (error) throw error;

    await logAction("assignment_completed", {
      assignment_id: id
    });

    await refreshData();
    showToast("Assignment marked as completed.");
  } catch (error) {
    console.error(error);
    showToast(error.message || "Could not complete assignment.");
  }
}

// --------------------------------------------------
// INVENTORY
// --------------------------------------------------

function renderInventory() {
  setHeader("Inventory", "Inventory");

  const items = state.inventory;
  const totalUnits = items.reduce(
    (sum, item) => sum + Number(item.quantity || 0), 0
  );

  const locations = new Set(
    items.map(item => item.location).filter(Boolean)
  ).size;

  let content = pageIntro(
    "Inventory management",
    "View available materials and keep storage information up to date.",
    canManage() ? "SHARED INVENTORY" : "READ ONLY"
  );

  content += `
    <div class="stats-grid">
      ${statCard("MATERIAL TYPES", items.length, "▦")}
      ${statCard("TOTAL UNITS", totalUnits, "▤")}
      ${statCard("LOCATIONS", locations, "⌖")}
    </div>

    <div class="inventory-layout">`;

  if (canManage()) {
    content += `
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="panel-title">Add material</div>
            <div class="panel-subtitle">Record a material and its storage location</div>
          </div>
        </div>

        <form id="inventoryForm" class="form-panel">
          <h3>New inventory entry</h3>
          <p>Enter the material details below.</p>

          <div class="field">
            <label for="materialName">Material description</label>
            <input id="materialName" required placeholder="e.g. Polyurethane Foam">
          </div>

          <div class="field">
            <label for="materialSize">Size / dimensions</label>
            <input id="materialSize" required placeholder="e.g. 24 x 36 x 2 in">
          </div>

          <div class="field">
            <label for="materialLocation">Storage location</label>
            <input id="materialLocation" required placeholder="e.g. Rack A-03">
          </div>

          <div class="field">
            <label for="materialQuantity">Quantity</label>
            <input id="materialQuantity" type="number" min="0" value="1" required>
          </div>

          <button class="primary-btn form-submit" type="submit">
            + Add to inventory
          </button>
        </form>
      </section>`;
  }

  content += `
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="panel-title">Material inventory</div>
            <div class="panel-subtitle">Current materials and storage locations</div>
          </div>
          <div class="toolbar">
            <input id="inventorySearch" class="search-box"
              placeholder="Search materials...">
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Material description</th>
                <th>Size</th>
                <th>Location</th>
                <th>Quantity</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody id="inventoryRows">${inventoryRows(items)}</tbody>
          </table>
        </div>
      </section>
    </div>`;

  $("pageContent").innerHTML = content;

  $("inventoryForm")?.addEventListener("submit", addInventory);

  $("inventorySearch").addEventListener("input", event => {
    const query = event.target.value.toLowerCase();

    const filtered = state.inventory.filter(item =>
      [item.material, item.size, item.location]
        .some(value => String(value).toLowerCase().includes(query))
    );

    $("inventoryRows").innerHTML = inventoryRows(filtered);
    bindInventoryActions();
  });

  bindInventoryActions();
}

function inventoryRows(items) {
  if (!items.length) {
    return `<tr><td colspan="5" class="table-empty">
      No inventory records found.
    </td></tr>`;
  }

  return items.map(item => `
    <tr>
      <td class="material-name">${escapeHtml(item.material)}</td>
      <td>${escapeHtml(item.size)}</td>
      <td>${escapeHtml(item.location)}</td>
      <td>
        ${canManage() ? `
          <div class="quantity-control">
            <button class="quantity-btn" data-decrease="${item.id}"
              ${item.quantity <= 0 ? "disabled" : ""}>−</button>
            <strong class="quantity-value">${item.quantity}</strong>
            <button class="quantity-btn" data-increase="${item.id}">+</button>
          </div>
        ` : `<strong>${escapeHtml(item.quantity)}</strong>`}
      </td>
      <td>
        ${canManage()
          ? `<button class="action-btn delete-btn"
              data-delete="${item.id}">Delete</button>`
          : `<span class="sub-cell">View only</span>`}
      </td>
    </tr>
  `).join("");
}

function bindInventoryActions() {
  document.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", () => deleteInventory(button.dataset.delete));
  });

  document.querySelectorAll("[data-increase]").forEach(button => {
    button.addEventListener("click", () => changeQuantity(button.dataset.increase, 1));
  });

  document.querySelectorAll("[data-decrease]").forEach(button => {
    button.addEventListener("click", () => changeQuantity(button.dataset.decrease, -1));
  });
}

async function addInventory(event) {
  event.preventDefault();

  const item = {
    item_name: $("materialName").value.trim(),
    size: $("materialSize").value.trim(),
    location: $("materialLocation").value.trim(),
    quantity: Number($("materialQuantity").value)
  };

  if (!item.item_name || !item.size || !item.location ||
      !Number.isInteger(item.quantity) || item.quantity < 0) {
    showToast("Please enter valid inventory details.");
    return;
  }

  try {
    const { error } = await db.from("inventory").insert(item);
    if (error) throw error;

    await logAction("inventory_added", item);
    await refreshData();
    showToast("Material added to inventory.");
  } catch (error) {
    console.error(error);
    showToast(error.message || "Could not add material.");
  }
}

async function changeQuantity(id, change) {
  const item = state.inventory.find(entry => entry.id === id);
  if (!item) return;

  const quantity = Math.max(0, Number(item.quantity) + change);

  try {
    const { error } = await db.from("inventory")
      .update({
        quantity,
        updated_at: new Date().toISOString()
      })
      .eq("id", id);

    if (error) throw error;

    await logAction("inventory_quantity_changed", {
      inventory_id: id,
      quantity
    });

    await refreshData();
    showToast(`${item.material}: quantity ${quantity}.`);
  } catch (error) {
    console.error(error);
    showToast(error.message || "Could not update quantity.");
  }
}

async function deleteInventory(id) {
  const item = state.inventory.find(entry => entry.id === id);
  if (!item) return;

  if (!window.confirm(`Delete "${item.material}" from inventory?`)) return;

  try {
    const { error } = await db.from("inventory")
      .delete()
      .eq("id", id);

    if (error) throw error;

    await logAction("inventory_deleted", {
      inventory_id: id,
      material: item.material
    });

    await refreshData();
    showToast("Material deleted.");
  } catch (error) {
    console.error(error);
    showToast(error.message ||
      "Could not delete material. Check whether it is linked to an assignment.");
  }
}

// --------------------------------------------------
// ORDERS
// --------------------------------------------------

function renderOrders() {
  setHeader("Orders", "Orders");

  const all = state.assignments;
  const completed = all.filter(item => item.status === "completed");
  const pending = all.filter(item => item.status !== "completed");

  const intro = pageIntro(
    "Order tracking",
    "A consolidated view of order progress and completed work.",
    "MANAGEMENT WORKSPACE"
  );

  $("pageContent").innerHTML = `
    ${intro}

    <div class="stats-grid">
      ${statCard("TOTAL ORDERS", all.length, "▤")}
      ${statCard("IN PROGRESS", pending.length, "◷")}
      ${statCard("COMPLETED", completed.length, "✓")}
    </div>

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="panel-title">Order status</div>
          <div class="panel-subtitle">
            Completion updates are reflected here as employees finish assignments.
          </div>
        </div>

        <div class="section-tabs">
          <button class="section-tab active" data-filter="all">All</button>
          <button class="section-tab" data-filter="pending">In progress</button>
          <button class="section-tab" data-filter="completed">Completed</button>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order number</th>
              <th>Material description</th>
              <th>Size</th>
              <th>Assigned employee</th>
              <th>Status</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody id="ordersRows">${orderRows(all)}</tbody>
        </table>
      </div>
    </section>`;

  document.querySelectorAll("[data-filter]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-filter]").forEach(item =>
        item.classList.toggle("active", item === button)
      );

      const filtered = button.dataset.filter === "all"
        ? state.assignments
        : state.assignments.filter(item =>
            item.status === button.dataset.filter
          );

      $("ordersRows").innerHTML = orderRows(filtered);
    });
  });
}

function orderRows(items) {
  if (!items.length) {
    return `<tr><td colspan="6" class="table-empty">
      No orders in this view.
    </td></tr>`;
  }

  return items.map(item => `
    <tr>
      <td class="order-id">${escapeHtml(item.order)}</td>
      <td class="material-name">${escapeHtml(item.material)}</td>
      <td>${escapeHtml(item.size)}</td>
      <td>${person(item.employee)}</td>
      <td>${statusPill(item.status)}</td>
      <td>${escapeHtml(
        item.completedAt
          ? new Date(item.completedAt).toLocaleDateString()
          : item.created
            ? new Date(item.created).toLocaleDateString()
            : "—"
      )}</td>
    </tr>
  `).join("");
}

// --------------------------------------------------
// EMPLOYEE MANAGEMENT - ADMIN ONLY
// --------------------------------------------------

function renderEmployees() {
  if (!isAdmin()) return;

  setHeader("Employees", "Employee management");

  $("pageContent").innerHTML = `
    ${pageIntro(
      "Employee management",
      "Create and manage accounts for people who need access to the portal.",
      "ADMINISTRATOR ONLY"
    )}

    <div class="inventory-layout">
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="panel-title">Create an account</div>
            <div class="panel-subtitle">
              New users can sign in immediately with their assigned credentials.
            </div>
          </div>
        </div>

        <form id="employeeForm" class="form-panel">
          <div class="field">
            <label for="employeeFullName">Full name</label>
            <input id="employeeFullName" required
              placeholder="Employee full name">
          </div>

          <div class="field">
            <label for="employeeUsername">Username</label>
            <input id="employeeUsername" required minlength="3"
              maxlength="30" pattern="[A-Za-z0-9_]+"
              placeholder="e.g. sam123">
          </div>

          <div class="field">
            <label for="employeePassword">Temporary password</label>
            <input id="employeePassword" type="password"
              required minlength="12" autocomplete="new-password"
              placeholder="At least 12 characters">
          </div>

          <div class="field">
            <label for="employeeRole">Account role</label>
            <select id="employeeRole" required>
              <option value="employee">Employee</option>
              <option value="manager">Manager</option>
            </select>
          </div>

          <button class="primary-btn form-submit" type="submit">
            Create account
          </button>
        </form>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="panel-title">Registered accounts</div>
            <div class="panel-subtitle">
              Users who currently have access to the portal
            </div>
          </div>
          <span class="intro-tag">${state.employees.length} accounts</span>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Username</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              ${state.employees.map(employee => `
                <tr>
                  <td>${person(employee.full_name)}</td>
                  <td>${escapeHtml(employee.username)}</td>
                  <td>${escapeHtml(roleLabel(employee.role))}</td>
                </tr>
              `).join("")}
              ${!state.employees.length ? `
                <tr><td colspan="3" class="table-empty">
                  No accounts found.
                </td></tr>
              ` : ""}
            </tbody>
          </table>
        </div>
      </section>
    </div>`;

  $("employeeForm").addEventListener("submit", createEmployee);
}

async function createEmployee(event) {
  event.preventDefault();

  if (!isAdmin()) {
    showToast("Only administrators can create accounts.");
    return;
  }

  const full_name = $("employeeFullName").value.trim();
  const username = $("employeeUsername").value.trim().toLowerCase();
  const password = $("employeePassword").value;
  const role = $("employeeRole").value;

  if (!/^[a-z0-9_]{3,30}$/.test(username)) {
    showToast("Username must contain 3–30 letters, numbers or underscores.");
    return;
  }

  if (password.length < 12) {
    showToast("Password must contain at least 12 characters.");
    return;
  }

  const button = event.submitter;
  button.disabled = true;
  button.textContent = "Creating account...";

  try {
    const { data, error } = await db.functions.invoke("create-employee", {
      body: {
        full_name,
        username,
        password,
        role
      }
    });

    if (error) {
      let message = error.message;

      try {
        const response = await error.context.json();
        message = response.error || response.message || message;
      } catch {}

      throw new Error(message);
    }

    if (data?.error) throw new Error(data.error);

    await logAction("employee_created", {
      username,
      role
    });

    $("employeeForm").reset();

    await refreshData();
    currentPage = "employees";
    renderNav();
    renderEmployees();

    showToast("Account created successfully.");
  } catch (error) {
    console.error("Employee creation error:", error);
    showToast(error.message || "Could not create account.");
  } finally {
    button.disabled = false;
    button.textContent = "Create account";
  }
}

// --------------------------------------------------
// EVENT LISTENERS AND STARTUP
// --------------------------------------------------

$("loginForm").addEventListener("submit", login);

$("togglePassword").addEventListener("click", () => {
  const input = $("password");
  const show = input.type === "password";

  input.type = show ? "text" : "password";
  $("togglePassword").textContent = show ? "HIDE" : "SHOW";
});

$("logoutBtn").addEventListener("click", logout);

$("mobileMenu").addEventListener("click", () => {
  $("sidebar").classList.toggle("open");
});

$("year").textContent = new Date().getFullYear();
$("footerYear").textContent = new Date().getFullYear();

$("todayText").textContent = new Intl.DateTimeFormat("en-CA", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric"
}).format(new Date());

// If Supabase reports a sign-out in another tab, return to login.
db.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") {
    currentUser = null;
    $("appView").classList.add("hidden");
    $("loginView").classList.remove("hidden");
  }
});

restoreSession();
