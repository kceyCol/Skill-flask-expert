const API = {
    async get(url) {
        const r = await fetch(url);
        if (!r.ok) throw new Error(await r.text());
        return r.json();
    },
    async post(url, data) {
        const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
        if (!r.ok) throw new Error(await r.text());
        return r.json();
    },
    async put(url, data) {
        const r = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
        if (!r.ok) throw new Error(await r.text());
        return r.json();
    },
    async del(url) {
        const r = await fetch(url, { method: "DELETE" });
        if (!r.ok) throw new Error(await r.text());
        return r.json();
    }
};

function fmtDate(d) {
    if (!d) return "";
    const date = new Date(d);
    return date.toLocaleDateString("pt-BR");
}

function badgePrioridade(p) {
    const map = { baixa: "Baixa", media: "Média", alta: "Alta", urgente: "Urgente" };
    return `<span class="badge badge-prioridade-${p}">${map[p] || p}</span>`;
}

function badgeStatus(s) {
    const map = { inbox: "Inbox", proxima: "Próxima", em_andamento: "Em Andamento", aguardando: "Aguardando", concluida: "Concluída" };
    return `<span class="badge badge-status-${s}">${map[s] || s}</span>`;
}

function renderTaskItem(task, opts = {}) {
    const completed = task.status === "concluida";
    return `
    <div class="task-item ${completed ? "completed" : ""}" data-id="${task.id}">
        <div class="check" onclick="event.stopPropagation(); toggleTaskStatus(${task.id}, '${completed ? "em_andamento" : "concluida"}')"></div>
        <div class="task-info" onclick="openTaskModal(${task.id})">
            <div class="task-title">${escapeHtml(task.titulo)}</div>
            <div class="task-meta">
                ${task.due_date ? `<span>📅 ${fmtDate(task.due_date)}</span>` : ""}
                ${badgePrioridade(task.prioridade)}
                ${opts.showStatus ? badgeStatus(task.status) : ""}
                ${task.project_id ? `<span>📁 Projeto #${task.project_id}</span>` : ""}
            </div>
        </div>
    </div>`;
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

// ========== INBOX ==========
async function initInbox() {
    const input = document.getElementById("quick-task-input");
    const btn = document.getElementById("quick-task-btn");
    const search = document.getElementById("search-input");

    async function load() {
        const q = search ? search.value : "";
        const tasks = await API.get(`/api/tasks?status=inbox${q ? "&q=" + encodeURIComponent(q) : ""}`);
        const list = document.getElementById("inbox-list");
        if (!tasks.length) {
            list.innerHTML = `<p class="empty-state">Nenhuma tarefa na Inbox</p>`;
            return;
        }
        list.innerHTML = tasks.map(t => renderTaskItem(t, { showStatus: true })).join("");
    }

    async function add() {
        const titulo = input.value.trim();
        if (!titulo) return;
        await API.post("/api/tasks", { titulo, status: "inbox" });
        input.value = "";
        await load();
    }

    btn.addEventListener("click", add);
    input.addEventListener("keydown", e => { if (e.key === "Enter") add(); });
    if (search) search.addEventListener("input", debounce(load, 300));
    await load();
}

// ========== TODAY ==========
async function initToday() {
    const data = await API.get("/api/today");
    renderTaskList("list-atrasadas", data.atrasadas, { showStatus: true });
    renderTaskList("list-hoje", data.vencem_hoje, { showStatus: true });
    renderTaskList("list-andamento", data.em_andamento, { showStatus: true });
}

function renderTaskList(id, tasks, opts) {
    const el = document.getElementById(id);
    if (!el) return;
    if (!tasks.length) {
        el.innerHTML = `<p class="empty-state">Nenhuma tarefa</p>`;
        return;
    }
    el.innerHTML = tasks.map(t => renderTaskItem(t, opts)).join("");
}

// ========== PROJECTS ==========
async function initProjects() {
    const showArchived = document.getElementById("show-archived");
    const newBtn = document.getElementById("new-project-btn");

    async function load() {
        const url = showArchived && showArchived.checked ? "/api/projects?status=arquivado" : "/api/projects";
        const projects = await API.get(url);
        const list = document.getElementById("projects-list");
        if (!projects.length) {
            list.innerHTML = `<p class="empty-state">Nenhum projeto</p>`;
            return;
        }
        list.innerHTML = projects.map(p => `
            <div class="project-card" onclick="openProjectDetail(${p.id})">
                <h4>${escapeHtml(p.nome)}</h4>
                <p>${escapeHtml(p.descricao || "")}</p>
                <div class="project-meta">${p.tarefas_abertas} tarefa(s) aberta(s)</div>
            </div>
        `).join("");
    }

    if (showArchived) showArchived.addEventListener("change", load);
    if (newBtn) newBtn.addEventListener("click", () => openProjectModal());
    await load();
}

// ========== WEEK ==========
async function initWeek() {
    const data = await API.get("/api/week");

    // Renderiza atrasadas
    const atrasadasEl = document.getElementById("week-atrasadas-list");
    const atrasadasSec = document.getElementById("week-atrasadas");
    if (data.atrasadas && data.atrasadas.length) {
        atrasadasEl.innerHTML = data.atrasadas.map(t => renderTaskItem(t, { showStatus: true })).join("");
        atrasadasSec.style.display = "block";
    } else {
        atrasadasSec.style.display = "none";
    }

    // Renderiza dias
    const container = document.getElementById("week-container");
    const diasSemana = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
    const hojeStr = new Date().toISOString().split("T")[0];

    let html = "";
    for (const dia of data.dias) {
        const dateObj = new Date(dia.data + "T00:00:00");
        const nomeDia = diasSemana[dateObj.getDay()];
        const isHoje = dia.data === hojeStr;
        const dataFmt = dateObj.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
        html += `
        <div class="week-day">
            <h4 style="${isHoje ? "color:#0071e3;" : ""}">${nomeDia} <span style="font-weight:400;color:#86868b;font-size:12px;">${dataFmt}</span>${isHoje ? " <span style='font-size:11px;'>(hoje)</span>" : ""}</h4>
            ${dia.tarefas.length ? dia.tarefas.map(t => renderTaskItem(t, { showStatus: true })).join("") : `<p class="empty-state" style="padding:10px;font-size:12px;">Nenhuma tarefa</p>`}
        </div>`;
    }
    container.innerHTML = html;
}

// ========== TASK MODAL ==========
async function openTaskModal(taskId) {
    const modal = document.getElementById("task-modal");
    const projects = await API.get("/api/projects");
    const select = document.getElementById("task-projeto");
    select.innerHTML = `<option value="">Sem projeto</option>` + projects.map(p => `<option value="${p.id}">${escapeHtml(p.nome)}</option>`).join("");

    if (taskId) {
        const task = await API.get(`/api/tasks/${taskId}`);
        document.getElementById("task-id").value = task.id;
        document.getElementById("task-titulo").value = task.titulo;
        document.getElementById("task-descricao").value = task.descricao || "";
        document.getElementById("task-projeto").value = task.project_id || "";
        document.getElementById("task-status").value = task.status;
        document.getElementById("task-prioridade").value = task.prioridade;
        document.getElementById("task-due").value = task.due_date || "";
    } else {
        document.getElementById("task-id").value = "";
        document.getElementById("task-titulo").value = "";
        document.getElementById("task-descricao").value = "";
        document.getElementById("task-projeto").value = "";
        document.getElementById("task-status").value = "inbox";
        document.getElementById("task-prioridade").value = "media";
        document.getElementById("task-due").value = "";
    }
    modal.classList.remove("hidden");
}

async function saveTask() {
    const id = document.getElementById("task-id").value;
    const data = {
        titulo: document.getElementById("task-titulo").value,
        descricao: document.getElementById("task-descricao").value,
        project_id: document.getElementById("task-projeto").value || null,
        status: document.getElementById("task-status").value,
        prioridade: document.getElementById("task-prioridade").value,
        due_date: document.getElementById("task-due").value || null,
    };
    if (id) {
        await API.put(`/api/tasks/${id}`, data);
    } else {
        await API.post("/api/tasks", data);
    }
    closeTaskModal();
    refreshCurrentPage();
}

async function deleteTask() {
    const id = document.getElementById("task-id").value;
    if (!id) return;
    if (!confirm("Excluir tarefa?")) return;
    await API.del(`/api/tasks/${id}`);
    closeTaskModal();
    refreshCurrentPage();
}

function closeTaskModal() {
    document.getElementById("task-modal").classList.add("hidden");
}

async function toggleTaskStatus(id, status) {
    await API.put(`/api/tasks/${id}`, { status });
    refreshCurrentPage();
}

// ========== PROJECT MODAL ==========
async function openProjectModal(projectId) {
    const modal = document.getElementById("project-modal");
    const areas = await API.get("/api/areas");
    const select = document.getElementById("project-area");
    select.innerHTML = `<option value="">Sem área</option>` + areas.map(a => `<option value="${a.id}">${escapeHtml(a.nome)}</option>`).join("");

    if (projectId) {
        const p = await API.get(`/api/projects/${projectId}`);
        document.getElementById("project-modal-title").textContent = "Editar Projeto";
        document.getElementById("project-id").value = p.id;
        document.getElementById("project-nome").value = p.nome;
        document.getElementById("project-descricao").value = p.descricao || "";
        document.getElementById("project-area").value = p.area_id || "";
        document.getElementById("project-status").value = p.status;
        document.getElementById("project-nota").value = p.nota || "";
    } else {
        document.getElementById("project-modal-title").textContent = "Novo Projeto";
        document.getElementById("project-id").value = "";
        document.getElementById("project-nome").value = "";
        document.getElementById("project-descricao").value = "";
        document.getElementById("project-area").value = "";
        document.getElementById("project-status").value = "ativo";
        document.getElementById("project-nota").value = "";
    }
    modal.classList.remove("hidden");
}

async function saveProject() {
    const id = document.getElementById("project-id").value;
    const data = {
        nome: document.getElementById("project-nome").value,
        descricao: document.getElementById("project-descricao").value,
        area_id: document.getElementById("project-area").value || null,
        status: document.getElementById("project-status").value,
        nota: document.getElementById("project-nota").value,
    };
    if (id) {
        await API.put(`/api/projects/${id}`, data);
    } else {
        await API.post("/api/projects", data);
    }
    closeProjectModal();
    refreshCurrentPage();
}

async function deleteProject() {
    const id = document.getElementById("project-id").value;
    if (!id) return;
    if (!confirm("Excluir projeto?")) return;
    await API.del(`/api/projects/${id}`);
    closeProjectModal();
    refreshCurrentPage();
}

function closeProjectModal() {
    document.getElementById("project-modal").classList.add("hidden");
}

// ========== PROJECT DETAIL ==========
async function openProjectDetail(projectId) {
    const modal = document.getElementById("project-detail-modal");
    const project = await API.get(`/api/projects/${projectId}`);
    document.getElementById("detail-title").textContent = project.nome;
    document.getElementById("detail-descricao").textContent = project.descricao || "";
    document.getElementById("detail-nota").value = project.nota || "";
    document.getElementById("detail-nota").dataset.projectId = projectId;

    const tasks = await API.get(`/api/tasks?project_id=${projectId}`);
    const list = document.getElementById("detail-tasks");
    if (!tasks.length) {
        list.innerHTML = `<p class="empty-state">Nenhuma tarefa neste projeto</p>`;
    } else {
        list.innerHTML = tasks.map(t => renderTaskItem(t, { showStatus: true })).join("");
    }
    modal.classList.remove("hidden");
}

async function saveDetailNota() {
    const projectId = document.getElementById("detail-nota").dataset.projectId;
    const nota = document.getElementById("detail-nota").value;
    await API.put(`/api/projects/${projectId}`, { nota });
    closeDetailModal();
}

async function deleteProjectDetail() {
    const projectId = document.getElementById("detail-nota").dataset.projectId;
    if (!projectId) return;
    if (!confirm("Tem certeza? Isso excluirá o projeto e TODAS as suas tarefas.")) return;
    await API.del(`/api/projects/${projectId}`);
    closeDetailModal();
    refreshCurrentPage();
}

function closeDetailModal() {
    document.getElementById("project-detail-modal").classList.add("hidden");
}

// ========== UTILS ==========
function debounce(fn, ms) {
    let t;
    return (...args) => {
        clearTimeout(t);
        t = setTimeout(() => fn(...args), ms);
    };
}

function refreshCurrentPage() {
    const path = window.location.pathname;
    if (path === "/") initInbox();
    else if (path === "/hoje") initToday();
    else if (path === "/projetos") initProjects();
    else if (path === "/semana") initWeek();
}

// ========== EVENT BINDINGS ==========
document.addEventListener("DOMContentLoaded", () => {
    const path = window.location.pathname;
    if (path === "/") initInbox();
    else if (path === "/hoje") initToday();
    else if (path === "/projetos") initProjects();
    else if (path === "/semana") initWeek();

    // Task modal events
    const saveTaskBtn = document.getElementById("save-task");
    if (saveTaskBtn) saveTaskBtn.addEventListener("click", saveTask);
    const closeTaskBtn = document.getElementById("close-modal");
    if (closeTaskBtn) closeTaskBtn.addEventListener("click", closeTaskModal);
    const delTaskBtn = document.getElementById("delete-task");
    if (delTaskBtn) delTaskBtn.addEventListener("click", deleteTask);

    // Project modal events
    const saveProjBtn = document.getElementById("save-project");
    if (saveProjBtn) saveProjBtn.addEventListener("click", saveProject);
    const closeProjBtn = document.getElementById("close-project-modal");
    if (closeProjBtn) closeProjBtn.addEventListener("click", closeProjectModal);
    const delProjBtn = document.getElementById("delete-project");
    if (delProjBtn) delProjBtn.addEventListener("click", deleteProject);

    // Detail modal events
    const saveDetailBtn = document.getElementById("save-detail-nota");
    if (saveDetailBtn) saveDetailBtn.addEventListener("click", saveDetailNota);
    const closeDetailBtn = document.getElementById("close-detail-modal");
    if (closeDetailBtn) closeDetailBtn.addEventListener("click", closeDetailModal);
    const delDetailProjBtn = document.getElementById("delete-detail-project");
    if (delDetailProjBtn) delDetailProjBtn.addEventListener("click", deleteProjectDetail);

    // Close modals on outside click
    document.querySelectorAll(".modal").forEach(m => {
        m.addEventListener("click", e => { if (e.target === m) m.classList.add("hidden"); });
    });
});
