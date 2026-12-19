/* ===== CONFIG =====
   On GitHub Pages (https://OWNER.github.io/REPO/) owner and repo are detected automatically.
   If you use a custom domain or want to override, fill these in. */
const CONFIG = {
    owner: "",
    repo: "",
    branch: "main",
    file: "data.json"
};

(function detect() {
    if (CONFIG.owner && CONFIG.repo) return;
    const h = location.hostname;
    if (h.endsWith(".github.io")) {
        CONFIG.owner = h.split(".")[0];
        CONFIG.repo = location.pathname.split("/").filter(Boolean)[0] || h;
    }
})();

const API = () => `https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}/contents/${CONFIG.file}`;
const $ = id => document.getElementById(id);
const tokenKey = "create-freq-token";
let state = {
    categories: [],
    items: [],
    sha: null
};
let editingId = null; // frequency being edited
let editingCatId = null; // category being edited

/* ---------- helpers ---------- */
function setStatus(msg, kind = "") {
    const s = $("status");
    s.textContent = msg;
    s.className = "status " + kind;
}
const getToken = () => {
    try {
        return localStorage.getItem(tokenKey) || "";
    } catch {
        return "";
    }
};
const canEdit = () => !!getToken();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
const norm = s => (s || "").trim().toLowerCase().replace(/^minecraft:/, "");

function colorOf(str) {
    let h = 0;
    for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return `hsl(${h%360} 55% 55%)`;
}
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, "")), c => c.charCodeAt(0)));
const catById = id => state.categories.find(c => c.id === id);
/* Slot 1 of an item: the category's shared slot if it has one, else its own. */
const slotA = it => (catById(it.categoryId)?.slot) || it.a || "";
const dataOut = () => JSON.stringify({
    categories: state.categories,
    items: state.items
}, null, 2) + "\n";

function applyData(d, sha) {
    state = {
        categories: d.categories || [],
        items: d.items || [],
        sha
    };
}

/* ---------- GitHub I/O ---------- */
async function load() {
    if (!CONFIG.owner) { // local preview fallback
        try {
            const r = await fetch(CONFIG.file + "?t=" + Date.now());
            applyData(await r.json(), null);
            setStatus("Preview mode (not on GitHub Pages) – read-only.", "");
            refreshAll();
            return;
        } catch (e) {
            setStatus("Could not load data.json: " + e.message, "err");
            return;
        }
    }
    try {
        const headers = {
            "Accept": "application/vnd.github+json"
        };
        if (getToken()) headers.Authorization = "Bearer " + getToken();
        const r = await fetch(`${API()}?ref=${CONFIG.branch}&t=${Date.now()}`, {
            headers
        });
        if (!r.ok) throw new Error(r.status === 404 ? "data.json not found in the repo" : "GitHub API error " + r.status);
        const j = await r.json();
        applyData(JSON.parse(unb64(j.content)), j.sha);
        setStatus(`${state.items.length} frequenc${state.items.length===1?"y":"ies"} in ${state.categories.length} categor${state.categories.length===1?"y":"ies"} · ` +
            (canEdit() ? "edit access on" : "read-only (add a token via “Edit access” to change things)"), canEdit() ? "ok" : "");
    } catch (e) {
        // fall back to the published file so visitors still see something
        try {
            const r = await fetch(CONFIG.file + "?t=" + Date.now());
            applyData(await r.json(), null);
            setStatus("Showing published copy (GitHub API unavailable: " + e.message + "). Editing disabled.", "err");
        } catch {
            setStatus("Failed to load: " + e.message, "err");
        }
    }
    refreshAll();
}

async function save(message) {
    if (!canEdit()) {
        setStatus("Add a token first (Access settings).", "err");
        return false;
    }
    const r = await fetch(API(), {
        method: "PUT",
        headers: {
            "Accept": "application/vnd.github+json",
            "Authorization": "Bearer " + getToken(),
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            message,
            branch: CONFIG.branch,
            sha: state.sha,
            content: b64(dataOut())
        })
    });
    if (r.status === 409 || r.status === 422) {
        setStatus("Someone else changed the list. Reloaded – please redo your change.", "err");
        await load();
        return false;
    }
    if (r.status === 401 || r.status === 403 || r.status === 404) {
        setStatus("Token rejected or lacks write access to this repo.", "err");
        return false;
    }
    if (!r.ok) {
        setStatus("Save failed: GitHub API error " + r.status, "err");
        return false;
    }
    state.sha = (await r.json()).content.sha;
    setStatus("Saved to GitHub ✔", "ok");
    return true;
}

/* Apply a mutation, save it, roll back if saving fails. */
async function commit(message, mutate) {
    const snapshot = {
        categories: state.categories,
        items: state.items
    };
    mutate();
    const ok = await save(message);
    if (!ok) {
        state.categories = snapshot.categories;
        state.items = snapshot.items;
    }
    refreshAll();
    return ok;
}

/* ---------- render ---------- */
function slotEl(label, item) {
    const n = document.createElement("div");
    n.className = "slot";
    const l = document.createElement("span");
    l.textContent = label;
    const b = document.createElement("b");
    const sw = document.createElement("i");
    sw.className = "sw";
    sw.style.background = colorOf(norm(item));
    b.append(sw, document.createTextNode(item));
    n.append(l, b);
    return n;
}

function cardEl(it) {
    const c = document.createElement("div");
    c.className = "card";
    const h = document.createElement("h3");
    h.textContent = it.name;
    const shared = !!catById(it.categoryId);
    const slots = document.createElement("div");
    slots.className = "slots";
    slots.append(slotEl(shared ? "Slot 1 (shared)" : "Slot 1", slotA(it)), slotEl("Slot 2", it.b));
    const meta = document.createElement("div");
    meta.className = "meta";
    for (const t of [it.dimension, it.owner && "by " + it.owner])
        if (t) {
            const g = document.createElement("span");
            g.className = "tag";
            g.textContent = t;
            meta.append(g);
        }
    c.append(h, slots, meta);
    if (it.notes) {
        const n = document.createElement("div");
        n.className = "notes";
        n.textContent = it.notes;
        c.append(n);
    }
    const act = document.createElement("div");
    act.className = "actions";
    const be = document.createElement("button");
    be.textContent = "Edit";
    be.disabled = !canEdit();
    be.onclick = () => openEdit(it.id);
    const bd = document.createElement("button");
    bd.textContent = "Delete";
    bd.className = "danger";
    bd.disabled = !canEdit();
    bd.onclick = () => del(it.id);
    act.append(be, bd);
    c.append(act);
    return c;
}

const openGroups = new Set(); // group keys the user has expanded (everything else is folded)

function groupEl(key, title, slot, items, emptyText, forceOpen) {
    const g = document.createElement("details");
    g.className = "group";
    g.open = forceOpen || openGroups.has(key);
    g.addEventListener("toggle", () => {
        if (forceOpen) return; // auto-opened by a search; don't remember it
        g.open ? openGroups.add(key) : openGroups.delete(key);
    });
    const head = document.createElement("summary");
    head.className = "group-head";
    const h = document.createElement("h2");
    h.textContent = title;
    const cnt = document.createElement("span");
    cnt.className = "count";
    cnt.textContent = `${items.length} frequenc${items.length===1?"y":"ies"}`;
    head.append(h, cnt);
    if (slot) {
        const s = document.createElement("span");
        s.className = "shared";
        const sw = document.createElement("i");
        sw.className = "sw";
        sw.style.background = colorOf(norm(slot));
        s.append("Shared slot 1:", sw, document.createTextNode(slot));
        head.append(s);
    }
    g.append(head);
    if (!items.length) {
        const e = document.createElement("div");
        e.className = "empty";
        e.textContent = emptyText;
        g.append(e);
        return g;
    }
    const grid = document.createElement("div");
    grid.className = "grid";
    items.forEach(it => grid.append(cardEl(it)));
    g.append(grid);
    return g;
}

function renderList() {
    const q = $("search").value.trim().toLowerCase();
    const filter = $("catFilter").value; // "all" | "none" | category id
    const sort = $("sort").value;
    const match = it => !q || [it.name, slotA(it), it.b, it.notes, it.owner, it.dimension, catById(it.categoryId)?.name].join(" ").toLowerCase().includes(q);
    const cmp = (x, y) => sort === "newest" ? (y.created || "").localeCompare(x.created || "") :
        sort === "dimension" ? (x.dimension || "").localeCompare(y.dimension || "") || x.name.localeCompare(y.name) :
        x.name.localeCompare(y.name);
    const list = $("list");
    list.replaceChildren();
    let shown = 0;
    const cats = [...state.categories].sort((a, b) => a.name.localeCompare(b.name));
    for (const c of cats) {
        if (filter !== "all" && filter !== c.id) continue;
        const items = state.items.filter(i => i.categoryId === c.id && match(i)).sort(cmp);
        if (q && !items.length) continue;
        list.append(groupEl(c.id, c.name, c.slot, items, "No frequencies in this category yet.", !!q));
        shown++;
    }
    if (filter === "all" || filter === "none") {
        const orphans = state.items.filter(i => !catById(i.categoryId) && match(i)).sort(cmp);
        if (orphans.length || (!state.categories.length && !q)) {
            list.append(groupEl("none", state.categories.length ? "Uncategorized" : "All frequencies", null, orphans, "No frequencies yet.", !!q));
            shown++;
        }
    }
    if (!shown) {
        const e = document.createElement("div");
        e.className = "empty";
        e.textContent = "No matches.";
        list.append(e);
    }
    $("btnNew").disabled = !canEdit();
    $("btnCats").disabled = false;
}

function fillCatSelect(sel, withAll) {
    const prev = sel.value;
    sel.replaceChildren();
    const add = (v, t) => {
        const o = document.createElement("option");
        o.value = v;
        o.textContent = t;
        sel.append(o);
    };
    if (withAll) {
        add("all", "All categories");
        add("none", "Uncategorized");
    } else add("", "No category");
    [...state.categories].sort((a, b) => a.name.localeCompare(b.name)).forEach(c => add(c.id, c.name));
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
}

function refreshAll() {
    fillCatSelect($("catFilter"), true);
    renderList();
    if ($("dlgCats").open) renderCatList();
}

/* ---------- frequencies: create / edit / delete ---------- */
function syncSlotA() {
    const c = catById($("fCat").value);
    $("fA").disabled = !!c;
    if (c) $("fA").value = c.slot;
    $("slotHint").textContent = c ?
        `Slot 1 is shared by everything in “${c.name}”. Change it under Categories.` :
        "Order matters in Create: (A, B) and (B, A) are different frequencies.";
}

function dupCheck() {
    const a = norm($("fA").value),
        b = norm($("fB").value);
    const clash = a && b && state.items.find(i => i.id !== editingId && norm(slotA(i)) === a && norm(i.b) === b);
    $("dupWarn").textContent = clash ? `⚠ Already used by “${clash.name}” – those two frequencies would be linked together.` : "";
}

function openEdit(id, presetCat) {
    editingId = id || null;
    const it = state.items.find(i => i.id === id) || {};
    fillCatSelect($("fCat"), false);
    $("editTitle").textContent = id ? "Edit frequency" : "New frequency";
    $("fName").value = it.name || "";
    $("fCat").value = catById(it.categoryId) ? it.categoryId : (presetCat || "");
    $("fA").value = it.a || "";
    $("fB").value = it.b || "";
    $("fDim").value = it.dimension || "Overworld";
    $("fOwner").value = it.owner || "";
    $("fNotes").value = it.notes || "";
    syncSlotA();
    dupCheck();
    $("dlgEdit").showModal();
}
async function del(id) {
    const it = state.items.find(i => i.id === id);
    if (!it) return;
    if (!confirm(`Delete “${it.name}”? This is committed to the public repo history.`)) return;
    await commit(`Delete frequency: ${it.name}`, () => {
        state.items = state.items.filter(i => i.id !== id);
    });
}
$("formEdit").addEventListener("submit", async e => {
    e.preventDefault();
    const catId = $("fCat").value || null;
    const rec = {
        id: editingId || uid(),
        name: $("fName").value.trim(),
        categoryId: catId,
        a: catId ? "" : $("fA").value.trim(),
        b: $("fB").value.trim(),
        dimension: $("fDim").value,
        owner: $("fOwner").value.trim(),
        notes: $("fNotes").value.trim()
    };
    if (!catId) delete rec.categoryId;
    const old = state.items.find(i => i.id === rec.id);
    rec.created = old?.created || new Date().toISOString();
    $("editSave").disabled = true;
    openGroups.add(catId || "none"); // reveal the saved frequency
    const ok = await commit(`${old ? "Update" : "Add"} frequency: ${rec.name}`, () => {
        state.items = old ? state.items.map(i => i.id === rec.id ? rec : i) : [...state.items, rec];
    });
    $("editSave").disabled = false;
    if (ok) $("dlgEdit").close();
});
$("fCat").addEventListener("change", () => {
    if (!catById($("fCat").value)) $("fA").value = "";
    syncSlotA();
    dupCheck();
});
$("fA").addEventListener("input", dupCheck);
$("fB").addEventListener("input", dupCheck);
$("editCancel").onclick = () => $("dlgEdit").close();
$("btnNew").onclick = () => {
    const f = $("catFilter").value;
    openEdit(null, catById(f) ? f : "");
};

/* ---------- categories ---------- */
function resetCatForm() {
    editingCatId = null;
    $("catFormTitle").textContent = "New category";
    $("cName").value = "";
    $("cSlot").value = "";
    $("catWarn").textContent = "";
}

function renderCatList() {
    const list = $("catList");
    list.replaceChildren();
    if (!state.categories.length) {
        const e = document.createElement("div");
        e.className = "empty";
        e.textContent = "No categories yet.";
        list.append(e);
        return;
    }
    [...state.categories].sort((a, b) => a.name.localeCompare(b.name)).forEach(c => {
        const n = state.items.filter(i => i.categoryId === c.id).length;
        const row = document.createElement("div");
        row.className = "cat-row";
        const info = document.createElement("div");
        info.className = "info";
        const t = document.createElement("div");
        t.textContent = c.name;
        const s = document.createElement("small");
        s.textContent = `Slot 1: ${c.slot} · ${n} frequenc${n===1?"y":"ies"}`;
        info.append(t, s);
        const be = document.createElement("button");
        be.textContent = "Edit";
        be.disabled = !canEdit();
        be.onclick = () => {
            editingCatId = c.id;
            $("catFormTitle").textContent = "Edit category";
            $("cName").value = c.name;
            $("cSlot").value = c.slot;
        };
        const bd = document.createElement("button");
        bd.textContent = "Delete";
        bd.className = "danger";
        bd.disabled = !canEdit();
        bd.onclick = () => delCat(c.id);
        row.append(info, be, bd);
        list.append(row);
    });
}
async function delCat(id) {
    const c = catById(id);
    if (!c) return;
    const n = state.items.filter(i => i.categoryId === id).length;
    if (!confirm(`Delete category “${c.name}”?` + (n ? ` Its ${n} frequenc${n===1?"y":"ies"} will be kept as uncategorized with slot 1 = ${c.slot}.` : ""))) return;
    await commit(`Delete category: ${c.name}`, () => {
        state.items = state.items.map(i => {
            if (i.categoryId !== id) return i;
            const {
                categoryId,
                ...rest
            } = i;
            return {
                ...rest,
                a: c.slot
            };
        });
        state.categories = state.categories.filter(x => x.id !== id);
    });
    if (editingCatId === id) resetCatForm();
}
$("formCat").addEventListener("submit", async e => {
    e.preventDefault();
    if (!canEdit()) {
        $("catWarn").textContent = "Add a token first (Access settings).";
        return;
    }
    const name = $("cName").value.trim(),
        slot = $("cSlot").value.trim();
    if (state.categories.some(c => c.id !== editingCatId && c.name.toLowerCase() === name.toLowerCase())) {
        $("catWarn").textContent = "A category with that name already exists.";
        return;
    }
    const slotClash = state.categories.find(c => c.id !== editingCatId && norm(c.slot) === norm(slot));
    if (slotClash && !confirm(`“${slotClash.name}” already uses that slot 1 item. Use it for two categories anyway?`)) return;
    const rec = {
        id: editingCatId || uid(),
        name,
        slot
    };
    const old = catById(rec.id);
    $("catSave").disabled = true;
    const ok = await commit(`${old ? "Update" : "Add"} category: ${name}`, () => {
        state.categories = old ? state.categories.map(c => c.id === rec.id ? rec : c) : [...state.categories, rec];
    });
    $("catSave").disabled = false;
    if (ok) resetCatForm();
});
$("btnCats").onclick = () => {
    resetCatForm();
    renderCatList();
    $("dlgCats").showModal();
};
$("catReset").onclick = resetCatForm;
$("catClose").onclick = () => $("dlgCats").close();

/* ---------- token ---------- */
$("btnToken").onclick = () => {
    $("fToken").value = getToken();
    $("dlgToken").showModal();
};
$("tokenCancel").onclick = () => $("dlgToken").close();
$("tokenClear").onclick = () => {
    try {
        localStorage.removeItem(tokenKey);
    } catch {}
    $("dlgToken").close();
    load();
};
$("formToken").addEventListener("submit", () => {
    try {
        localStorage.setItem(tokenKey, $("fToken").value.trim());
    } catch {}
    load();
});

$("search").addEventListener("input", renderList);
$("catFilter").addEventListener("change", renderList);
$("sort").addEventListener("change", renderList);
load();
