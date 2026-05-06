from flask import Flask, render_template, request, jsonify
from database import db, init_db, Area, Project, Task, TaskStatus, TaskPriority, ProjectStatus
from datetime import date, timedelta
import os

app = Flask(__name__)
app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///" + os.path.join(os.path.dirname(os.path.abspath(__file__)), "taskflow.db")
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

init_db(app)


@app.route("/")
def inbox():
    return render_template("inbox.html")


@app.route("/hoje")
def hoje():
    return render_template("today.html")


@app.route("/projetos")
def projetos():
    return render_template("projects.html")


@app.route("/semana")
def semana():
    return render_template("week.html")


# ========== API AREAS ==========

@app.route("/api/areas", methods=["GET"])
def get_areas():
    areas = Area.query.order_by(Area.nome).all()
    return jsonify([a.to_dict() for a in areas])


@app.route("/api/areas", methods=["POST"])
def create_area():
    data = request.get_json()
    area = Area(nome=data["nome"], cor=data.get("cor", "#3b82f6"))
    db.session.add(area)
    db.session.commit()
    return jsonify(area.to_dict()), 201


@app.route("/api/areas/<int:id>", methods=["PUT"])
def update_area(id):
    area = Area.query.get_or_404(id)
    data = request.get_json()
    area.nome = data.get("nome", area.nome)
    area.cor = data.get("cor", area.cor)
    db.session.commit()
    return jsonify(area.to_dict())


@app.route("/api/areas/<int:id>", methods=["DELETE"])
def delete_area(id):
    area = Area.query.get_or_404(id)
    db.session.delete(area)
    db.session.commit()
    return jsonify({"message": "Area deleted"})


# ========== API PROJETOS ==========

@app.route("/api/projects", methods=["GET"])
def get_projects():
    status_filter = request.args.get("status")
    query = Project.query
    if status_filter:
        query = query.filter(Project.status == ProjectStatus(status_filter))
    else:
        query = query.filter(Project.status != ProjectStatus.ARQUIVADO)
    projects = query.order_by(Project.nome).all()
    return jsonify([p.to_dict() for p in projects])


@app.route("/api/projects/<int:id>", methods=["GET"])
def get_project(id):
    project = Project.query.get_or_404(id)
    return jsonify(project.to_dict())


@app.route("/api/projects", methods=["POST"])
def create_project():
    data = request.get_json()
    project = Project(
        nome=data["nome"],
        descricao=data.get("descricao"),
        area_id=data.get("area_id"),
        status=ProjectStatus(data.get("status", "ativo")),
        nota=data.get("nota"),
    )
    db.session.add(project)
    db.session.commit()
    return jsonify(project.to_dict()), 201


@app.route("/api/projects/<int:id>", methods=["PUT"])
def update_project(id):
    project = Project.query.get_or_404(id)
    data = request.get_json()
    project.nome = data.get("nome", project.nome)
    project.descricao = data.get("descricao", project.descricao)
    project.area_id = data.get("area_id", project.area_id)
    if "status" in data:
        project.status = ProjectStatus(data["status"])
    project.nota = data.get("nota", project.nota)
    db.session.commit()
    return jsonify(project.to_dict())


@app.route("/api/projects/<int:id>", methods=["DELETE"])
def delete_project(id):
    project = Project.query.get_or_404(id)
    db.session.delete(project)
    db.session.commit()
    return jsonify({"message": "Project deleted"})


# ========== API TAREFAS ==========

@app.route("/api/tasks", methods=["GET"])
def get_tasks():
    status = request.args.get("status")
    project_id = request.args.get("project_id")
    prioridade = request.args.get("prioridade")
    search = request.args.get("q")
    hoje_param = request.args.get("hoje")
    semana_param = request.args.get("semana")
    atrasadas_param = request.args.get("atrasadas")

    query = Task.query

    if status:
        query = query.filter(Task.status == TaskStatus(status))
    if project_id:
        query = query.filter(Task.project_id == project_id)
    if prioridade:
        query = query.filter(Task.prioridade == TaskPriority(prioridade))
    if search:
        query = query.filter(
            db.or_(
                Task.titulo.ilike(f"%{search}%"),
                Task.descricao.ilike(f"%{search}%"),
            )
        )
    if hoje_param:
        hoje = date.today()
        query = query.filter(
            db.or_(
                Task.due_date == hoje,
                Task.status == TaskStatus.EM_ANDAMENTO,
            ),
            Task.status != TaskStatus.CONCLUIDA,
        )
    if atrasadas_param:
        hoje = date.today()
        query = query.filter(Task.due_date < hoje, Task.status != TaskStatus.CONCLUIDA)
    if semana_param:
        hoje = date.today()
        fim_semana = hoje + timedelta(days=7)
        query = query.filter(
            Task.due_date >= hoje,
            Task.due_date <= fim_semana,
            Task.status != TaskStatus.CONCLUIDA,
        )

    tasks = query.order_by(Task.created_at.desc()).all()
    return jsonify([t.to_dict() for t in tasks])


@app.route("/api/tasks/<int:id>", methods=["GET"])
def get_task(id):
    task = Task.query.get_or_404(id)
    return jsonify(task.to_dict())


@app.route("/api/tasks", methods=["POST"])
def create_task():
    data = request.get_json()
    task = Task(
        titulo=data["titulo"],
        descricao=data.get("descricao"),
        project_id=data.get("project_id"),
        status=TaskStatus(data.get("status", "inbox")),
        prioridade=TaskPriority(data.get("prioridade", "media")),
    )
    if "due_date" in data and data["due_date"]:
        task.due_date = date.fromisoformat(data["due_date"])
    db.session.add(task)
    db.session.commit()
    return jsonify(task.to_dict()), 201


@app.route("/api/tasks/<int:id>", methods=["PUT"])
def update_task(id):
    task = Task.query.get_or_404(id)
    data = request.get_json()
    task.titulo = data.get("titulo", task.titulo)
    task.descricao = data.get("descricao", task.descricao)
    task.project_id = data.get("project_id", task.project_id)
    if "status" in data:
        task.status = TaskStatus(data["status"])
        if task.status == TaskStatus.CONCLUIDA and not task.completed_at:
            task.completed_at = db.func.now()
        elif task.status != TaskStatus.CONCLUIDA:
            task.completed_at = None
    if "prioridade" in data:
        task.prioridade = TaskPriority(data["prioridade"])
    if "due_date" in data:
        task.due_date = date.fromisoformat(data["due_date"]) if data["due_date"] else None
    db.session.commit()
    return jsonify(task.to_dict())


@app.route("/api/tasks/<int:id>", methods=["DELETE"])
def delete_task(id):
    task = Task.query.get_or_404(id)
    db.session.delete(task)
    db.session.commit()
    return jsonify({"message": "Task deleted"})


# ========== API DASHBOARD / TODAY ==========

@app.route("/api/today", methods=["GET"])
def get_today():
    hoje = date.today()
    atrasadas = Task.query.filter(
        Task.due_date < hoje,
        Task.status != TaskStatus.CONCLUIDA,
    ).order_by(Task.due_date).all()
    vencem_hoje = Task.query.filter(
        Task.due_date == hoje,
        Task.status != TaskStatus.CONCLUIDA,
    ).order_by(Task.prioridade).all()
    em_andamento = Task.query.filter(
        Task.status == TaskStatus.EM_ANDAMENTO,
    ).order_by(Task.created_at.desc()).all()
    return jsonify({
        "atrasadas": [t.to_dict() for t in atrasadas],
        "vencem_hoje": [t.to_dict() for t in vencem_hoje],
        "em_andamento": [t.to_dict() for t in em_andamento],
    })


# ========== API WEEK ==========

@app.route("/api/week", methods=["GET"])
def get_week():
    hoje = date.today()
    dias = []
    for i in range(7):
        dia = hoje + timedelta(days=i)
        tarefas = Task.query.filter(
            Task.due_date == dia,
            Task.status != TaskStatus.CONCLUIDA,
        ).order_by(Task.prioridade).all()
        dias.append({
            "data": dia.isoformat(),
            "dia_semana": dia.strftime("%A"),
            "tarefas": [t.to_dict() for t in tarefas],
        })
    atrasadas = Task.query.filter(
        Task.due_date < hoje,
        Task.status != TaskStatus.CONCLUIDA,
    ).order_by(Task.due_date).all()
    return jsonify({
        "dias": dias,
        "atrasadas": [t.to_dict() for t in atrasadas],
    })


if __name__ == "__main__":
    app.run(debug=True, port=5001)
