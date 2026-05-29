# ReefFlow Hub 🌊

ReefFlow Hub is an innovative, local-first developer productivity workspace and AI agent copilot. It leverages the **Coral** SQL query engine to unify and query your daily tools—Notion Tasks, Google Calendar, GitHub repository issues, and Gmail—all correlated using standard SQL.

To provide a fully functional environment immediately without requiring live API credentials, the project includes seeded local datasets and file-backed source specs.

---

## Architecture Overview

```mermaid
graph TD
    UI[React + Vite Frontend] <-->|JSON API| Server[Node.js Express Backend]
    Server <-->|execFile CLI| Coral[Coral SQL Engine]
    Coral <-->|Reads| Specs[Coral Source Specs]
    Specs <-->|Queries| Data[JSON Datasets: Tasks, Mail, Events, Repos]
```

1. **Vite + React Frontend**: A dark-themed, glassmorphic dashboard featuring a workspace agenda panel, a SQL Console, an interactive AI Agent Chat, and a Schema Explorer.
2. **Express Backend**: Exposes endpoints to execute SQL queries via the Coral CLI (`coral sql --format json`), fetch metadata schemas, and manage configurations.
3. **AI Copilot**:
   - **Offline Mode**: Uses a semantic rule router to parse and execute queries for standard prompts.
   - **AI Mode (Gemini)**: If a Gemini API key is configured, the backend dynamically grounds your prompt with Coral's tables and columns, translates it to SQL, runs it, and summarizes the result conversationally.

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) installed on your machine.
- `coral` CLI installed and available in your shell path (verified on system).

### Installation

1. Install backend and frontend dependencies:
   ```bash
   npm install --legacy-peer-deps
   ```
   *(Note: The `--legacy-peer-deps` flag is required to resolve peer conflicts with React 19).*

### Running the App Locally

The application consists of two servers running concurrently:

1. **Start the Express API Server** (running on port `5000`):
   ```bash
   node server.js
   ```

2. **Start the Vite Frontend Client** (running on port `5173`):
   ```bash
   node node_modules/vite/bin/vite.js
   ```

3. Open your browser to [http://localhost:5173](http://localhost:5173) to view the workspace dashboard.

---

## File Structure

- [`workspace_data/`](workspace_data/) - Local mock datasets for Calendar, Tasks, GitHub issues, and Gmail.
- [`workspace_sources/coral_sources.yaml`](workspace_sources/coral_sources.yaml) - Coral spec manifest mapping JSON formats to SQL schemas and column types.
- [`server.js`](server.js) - Node Express bridge.
- [`src/App.jsx`](src/App.jsx) - Main React application component.
- [`src/index.css`](src/index.css) - Premium styling styles.

---

## Features

### 💻 Workspace Agenda & Dashboard
Visual cards summarizing today's standups, high-priority backlog tasks, open PRs, and unread mail. Each card runs a background Coral SQL query to load data dynamically.

### 💬 AI Copilot Workspace Agent
Ask questions like *"What should I work on today?"* or *"Do I have any unread emails from maintainers?"*. The agent translates your question into a Coral SQL statement, queries the tables, displaying the SQL query, tabular records, and a text summary.

### ⚡ Interactive SQL Console
Execute arbitrary SQL queries against the `local_hub` tables. The Console maintains a history list of recent queries and measures execution times.

### 🔍 Source Schema Explorer
View registered schemas, tables, and column metadata queried directly from Coral system tables (`coral.tables` and `coral.columns`).

### 🌓 Persistent Light/Dark Theme
A smooth-transition, gorgeous theme toggle system that persists your visual preference (Light or Dark Mode) across sessions and page reloads via `localStorage`.

### 🌀 Concentric Entrance Splash Screen
A sleek, modern loading overlay featuring concentric double-spinning circles that visually reports connection diagnostics for both the local Express backend server and the local Coral SQL engine.

### ✅ Live Task Checkbox Syncing
Clickable checkboxes on the Tasks agenda widget that immediately trigger status updates on the server. The backend updates the underlying JSON dataset file on disk in real-time, syncing the state perfectly across the UI and persistent storage.

### ⚙️ Source Inputs & Secrets Configurator
An integrated dashboard panel in the Source Explorer that reads and displays the system parameters, environment variables, credentials, and authentication file structures needed by the Coral registry.

### 🎯 Native Driver Filter Constraints Inspector
A metadata analyzer that maps and displays optimized table filters. Queries targeting these fields are translated directly to native index filters for maximized database efficiency.

---

Made with ❤️ by Aditya Mahajan.
