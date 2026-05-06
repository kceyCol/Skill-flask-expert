import sys
sys.path.insert(0, '/Users/alekcey/Documents/app/ToDoK/taskflow')

from app import app
from database import db, Project, Task, TaskStatus
from datetime import date, timedelta

with app.app_context():
    db.create_all()
    
    # Cria projeto
    p = Project(nome="Site Cliente", descricao="Projeto de teste")
    db.session.add(p)
    db.session.commit()
    
    hoje = date.today()
    ontem = hoje - timedelta(days=1)
    amanha = hoje + timedelta(days=1)
    
    # Tarefa atrasada
    t1 = Task(titulo="Tarefa atrasada", project_id=p.id, due_date=ontem, status=TaskStatus.EM_ANDAMENTO)
    db.session.add(t1)
    
    # Tarefa hoje
    t2 = Task(titulo="Tarefa hoje", project_id=p.id, due_date=hoje, status=TaskStatus.PROXIMA)
    db.session.add(t2)
    
    # Tarefa amanhã
    t3 = Task(titulo="Tarefa amanhã", project_id=p.id, due_date=amanha, status=TaskStatus.EM_ANDAMENTO)
    db.session.add(t3)
    
    db.session.commit()
    print("Banco populado com sucesso!")
    print(f"Projeto: {p.id}")
    print(f"Tarefas: {Task.query.count()}")
