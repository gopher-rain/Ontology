# Ontology — 本体管理系统

基于知识图谱的本体建模与管理工具，支持类、关系、属性、推理规则及实例的可视化编辑与探索。

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | React 19 + Vite + TypeScript + Tailwind CSS v4 + shadcn/ui |
| 后端 | FastAPI + SQLAlchemy (async) + Pydantic |
| 数据库 | PostgreSQL 16 |
| 图可视化 | Cytoscape.js / ReactFlow |

## 项目结构

```
Ontology/
├── frontend/          # React 前端
│   └── src/
│       ├── components/  # 通用组件（布局、图表、UI）
│       ├── pages/       # 页面组件
│       ├── store/       # Zustand 状态管理
│       ├── lib/         # API 客户端、工具函数
│       └── types/       # TypeScript 类型定义
├── backend/           # FastAPI 后端
│   └── app/
│       ├── models/      # SQLAlchemy 数据模型
│       ├── routers/     # API 路由
│       ├── schemas/     # Pydantic 校验模型
│       └── services/    # 业务逻辑（OWL 导入/导出）
├── docs/              # 设计文档、操作手册
└── docker-compose.yml # PostgreSQL 容器
```

## 快速启动

### 1. 启动数据库

```bash
docker compose up -d
```

启动 PostgreSQL 16 容器，自动创建 `ontology` 数据库。

### 2. 安装依赖

```bash
# 后端
cd backend
conda activate ontology
pip install -r requirements.txt

# 前端
cd ../frontend
npm install
```

### 3. 导入种子数据（可选）

```bash
cd backend
conda activate ontology
python seed.py
```

### 4. 启动服务

```bash
# 终端 1 — 后端（默认端口 8000）
cd backend
conda activate ontology
uvicorn app.main:app --reload --port 8000

# 终端 2 — 前端（默认端口 5173）
cd frontend
npm run dev
```

### 5. 访问

- 前端页面：http://localhost:5173
- 后端 API 文档：http://localhost:8000/docs
- 健康检查：http://localhost:8000/api/health

## 环境变量

后端支持 `.env` 文件配置，默认值如下：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `DATABASE_URL` | `postgresql+asyncpg://deerflow:deerflow123@localhost:5432/ontology` | 数据库连接串 |
